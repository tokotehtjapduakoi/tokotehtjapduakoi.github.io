"""Perpanjang malam ini (kasir/perpanjang-shift.sql): shift 16.00-24.00 diperpanjang mendadak 01.00, 02.00, 04.00.
Jam buatan: fungsi kasir membaca uji.now(), jadi malam 31 Januari ke 1 Februari 2027 diuji apa adanya."""
import json

import pytest

from db import AKAR, Db, SqlError
from test_pos_shift import Laci

MALAM, BESOK = "2027-01-31", "2027-02-01"
SQL = AKAR / "kasir" / "perpanjang-shift.sql"

JAM = """
create schema if not exists uji; grant usage on schema uji to public;
create table if not exists uji.jam(t timestamptz); grant select on uji.jam to public;
create or replace function uji.now() returns timestamptz language sql stable as $$ select t from uji.jam $$;
do $$ declare r record; begin
  for r in select p.oid::regprocedure f, c from pg_proc p, unnest(p.proconfig) c
            where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname ~ '^(pos_|keu_)' and c like 'search_path=%' loop
    execute format('alter function %s set search_path = uji, pg_catalog, public, extensions', r.f);
  end loop; end $$;
"""


class Malam:
    def __init__(self, db):
        self.db, self.laci = db, Laci(db)
        self.a, self.b, self.pemilik = self.laci.a, self.laci.b, self.laci.pemilik
        db.sql("create or replace function public.pos__jam_ganti() returns interval language sql immutable as $$ select interval '6 hours' $$")
        db.sql("update pos_settings set auto_close_hour = 0, lembur_rate = 5000, lembur_jam_normal = 8 where id = 1")
        db.sql(JAM)
        for k in (self.a, self.b):
            db.sql(f"insert into pos_schedule(day, user_id, start_time, end_time) values ('{MALAM}', '{k['sub']}', '16:00', '00:00')")

    def jam(self, t):
        """'23:50' = malam itu; '00:30' = sesudah tengah malam (1 Februari)."""
        hari = t if " " in t else f"{BESOK if t < '12:00' else MALAM} {t}"
        self.db.sql(f"delete from uji.jam; insert into uji.jam values ('{hari}+08')")

    def absen(self, siapa, kind, t):
        self.jam(t)
        self.db.sql(f"insert into pos_attendance(user_id, kind, at, photo_path) select '{siapa['sub']}', '{kind}', t, gen_random_uuid()::text from uji.jam")

    def rpc(self, fn, siapa=None):
        r = self.db.sql(f"select {fn}", sebagai=siapa or self.pemilik)
        return json.loads(r[0][0]) if r and r[0][0] else None

    def panjang(self, sampai, *siapa, oleh=None):
        orang = "null" if not siapa else "array[" + ",".join(f"'{s['sub']}'" for s in siapa) + "]::uuid[]"
        kapan = "null" if sampai is None else f"'{BESOK if sampai < '12:00' else MALAM} {sampai}+08'"
        return self.rpc(f"pos_perpanjang_set({orang}, {kapan})", oleh)

    def gaji(self, siapa, dari=MALAM, sampai=MALAM):
        return next(s for s in self.rpc(f"pos_payroll('{dari}', '{sampai}')")["staff"] if s["user_id"] == siapa["sub"])

    def buka(self, siapa, t):
        s = self.laci.buka(siapa, 0)
        self.db.sql(f"update pos_shifts set opened_at = '{MALAM} {t}+08' where id = {s['id']}")
        return s["id"]

    def nota(self, shift, siapa, t, total=10000):
        hari = BESOK if t < "12:00" else MALAM
        self.db.sql("insert into pos_notas(id, no, cashier, shift_id, client_at, subtotal, total, server_total, status, device, method_id, photo_path) values "
                    f"(gen_random_uuid(), 'K' || floor(random() * 1e9), '{siapa['sub']}', {shift}, '{hari} {t}+08', {total}, {total}, {total}, 'lunas', 'dev1', {self.laci.tunai}, gen_random_uuid()::text)")


@pytest.fixture
def m(db):
    return Malam(db)


def tarif(db, siapa, per_jam=0, bulanan='null'):
    db.sql(f"insert into pos_pay_rates(user_id, hourly, monthly) values ('{siapa['sub']}', {per_jam}, {bulanan}) "
           "on conflict (user_id) do update set hourly = excluded.hourly, monthly = excluded.monthly")


def test_diperpanjang_berkali_kali_lembur_dibayar_sendiri(db, m):
    tarif(db, m.a, per_jam=10000)
    tarif(db, m.b, bulanan=3100000)
    for k in (m.a, m.b):
        m.absen(k, "masuk", "15:55")
    m.jam("23:30")
    m.panjang("01:00")
    m.jam("00:40")
    m.panjang("02:00")
    m.jam("01:50")
    r = m.panjang("04:00")
    assert {o["sampai"][:16] for o in r["orang"]} == {"2027-01-31T20:00"}  # 04.00 WITA
    for k in (m.a, m.b):
        m.absen(k, "pulang", "04:00")
    g = m.gaji(m.a)
    assert (g["hours"], g["ot_hours"], g["ot_pay"], g["gross"]) == (8, 4, 20000, 100000)
    b = m.gaji(m.b)
    assert (b["ot_hours"], b["ot_pay"], b["gross"]) == (4, 20000, 120000)  # 100.000 sehari + 4 jam lembur
    m.jam("2027-02-01 12:00")
    assert m.rpc("pos_overtime_pending()") == []  # tidak minta disetujui dua kali (5 menit datang awal < 15)
    # jadwal asli tidak berubah, setiap perubahan tercatat
    assert db.sql(f"select distinct end_time from pos_schedule where day = '{MALAM}'") == [("00:00:00",)]
    assert db.sql("select count(*) from pos_audit where tbl = 'pos_perpanjang'")[0][0] == "6"


def test_pulang_sebelum_izin_dibayar_sampai_absen_pulang(db, m):
    tarif(db, m.a, per_jam=10000)
    m.absen(m.a, "masuk", "16:00")
    m.jam("23:30")
    m.panjang("02:00", m.a)
    m.absen(m.a, "pulang", "01:15")
    assert m.gaji(m.a)["ot_hours"] == 1.25


def test_lewat_dari_izin_hanya_dibayar_sampai_izin(db, m):
    tarif(db, m.a, per_jam=10000)
    m.absen(m.a, "masuk", "16:00")
    m.jam("23:30")
    m.panjang("01:00", m.a)
    m.absen(m.a, "pulang", "02:30")
    assert m.gaji(m.a)["ot_hours"] == 1
    m.jam("2027-02-01 12:00")
    sisa = m.rpc("pos_overtime_pending()")
    assert [x["out_min"] for x in sisa] == [90]  # 01.00-02.30 menunggu pemilik
    m.rpc(f"pos_overtime_decide('{m.a['sub']}', '{MALAM}', true)")
    assert m.gaji(m.a)["ot_hours"] == 2.5
    assert m.rpc("pos_overtime_pending()") == []


def test_ditolak_sisanya_izin_tetap_dibayar(db, m):
    m.absen(m.a, "masuk", "16:00")
    m.jam("23:30")
    m.panjang("01:00", m.a)
    m.absen(m.a, "pulang", "02:30")
    m.jam("2027-02-01 12:00")
    m.rpc(f"pos_overtime_decide('{m.a['sub']}', '{MALAM}', false)")
    assert m.gaji(m.a)["ot_hours"] == 1


def test_disetujui_dulu_lalu_diberi_izin_tidak_dibayar_dua_kali(db, m):
    m.absen(m.a, "masuk", "16:00")
    m.absen(m.a, "pulang", "01:00")
    m.jam("01:10")
    m.rpc(f"pos_overtime_decide('{m.a['sub']}', '{MALAM}', true)")
    m.panjang("01:00", m.a)
    assert m.gaji(m.a)["ot_hours"] == 1


def test_lupa_absen_pulang_lalu_diisi_pemilik(db, m):
    tarif(db, m.a, per_jam=10000)
    m.absen(m.a, "masuk", "16:00")
    m.jam("23:30")
    m.panjang("02:00", m.a)
    m.jam("2027-02-01 12:00")
    assert (m.gaji(m.a)["ot_hours"], m.gaji(m.a)["hours"]) == (0, 0)
    m.rpc(f"pos_absen_isi('{m.a['sub']}', 'pulang', '{BESOK} 02:00+08', 'lupa absen')")
    assert (m.gaji(m.a)["ot_hours"], m.gaji(m.a)["hours"]) == (2, 8)


def test_dibatalkan_lembur_kembali_menunggu_pemilik(db, m):
    m.absen(m.a, "masuk", "16:00")
    m.jam("23:30")
    m.panjang("02:00", m.a)
    m.panjang(None, m.a)
    m.absen(m.a, "pulang", "01:00")
    assert m.gaji(m.a)["ot_hours"] == 0
    m.jam("2027-02-01 12:00")
    assert [x["out_min"] for x in m.rpc("pos_overtime_pending()")] == [60]


def test_tanpa_izin_aturan_lama_tetap(db, m):
    m.absen(m.a, "masuk", "16:00")
    m.absen(m.a, "pulang", "01:00")
    assert m.gaji(m.a)["ot_hours"] == 0
    assert m.gaji(m.a)["ot_pending"] == 0  # malam itu belum selesai
    m.jam("2027-02-01 12:00")
    assert m.gaji(m.a)["ot_pending"] == 1


def test_laci_tidak_ditutup_paksa_selama_izin(db, m):
    m.jam("16:00")
    s = m.buka(m.a, "16:00")
    m.jam("23:30")
    m.panjang("02:00", m.a)
    for t in ("00:01", "01:59", "02:30", "03:59"):
        m.jam(t)
        assert m.rpc("pos_me('dev1')", m.a)["shift"]["id"] == s, t
    m.jam("04:01")  # dua jam sesudah izin habis dan laci masih terbuka = lupa ditutup
    assert m.rpc("pos_me('dev1')", m.a)["shift"] is None


@pytest.mark.parametrize("izin,masih,tutup", [(None, "05:59", "06:01"), ("04:00", "05:59", "06:01"), ("05:00", "06:59", "07:01")])
def test_laci_dengan_jam_tutup_otomatis_enam(db, m, izin, masih, tutup):
    """Setelan toko sejak 26 Des 2026: tutup otomatis jam 6."""
    db.sql("update pos_settings set auto_close_hour = 6 where id = 1")
    m.jam("16:00")
    s = m.buka(m.a, "16:00")
    m.jam("23:30")
    if izin:
        m.panjang(izin, m.a)
    for t in ("00:01", "02:30", masih):
        m.jam(t)
        assert m.rpc("pos_me('dev1')", m.a)["shift"]["id"] == s, t
    m.jam(tutup)
    assert m.rpc("pos_me('dev1')", m.a)["shift"] is None


def test_laci_jadwal_sampai_tengah_malam_sempat_menghitung_uang(db, m):
    """Tanpa perpanjangan pun, jam tutup otomatis 0 tidak boleh memotong 30 menit waktu hitung."""
    m.jam("16:00")
    s = m.buka(m.a, "16:00")
    m.jam("00:20")
    assert m.rpc("pos_me('dev1')", m.a)["shift"]["id"] == s
    m.jam("02:01")
    assert m.rpc("pos_me('dev1')", m.a)["shift"] is None


@pytest.mark.parametrize("t,tanda", [("23:20", "awal"), ("00:20", None), ("01:10", None), ("02:25", None), ("02:35", "lewat")])
def test_tanda_tutup_ikut_jam_baru(db, m, t, tanda):
    m.jam("16:00")
    m.buka(m.a, "16:00")
    m.jam("23:10")
    m.panjang("02:00", m.a)
    m.jam(t)
    assert m.laci.tutup(m.a, 0, True)["flag"] == tanda
    db.sql("update pos_shifts set closed_at = (select t from uji.jam) where closed_at is not null")
    janggal = m.rpc(f"pos_tutup_janggal('{MALAM}')")
    assert [x["flag"] for x in janggal] == ([tanda] if tanda else [])
    if tanda == "lewat":
        assert janggal[0]["menit"] == 35


def test_nota_setengah_satu_masuk_laporan_malam_itu(db, m):
    m.jam("16:00")
    s = m.buka(m.a, "16:00")
    for t in ("23:00", "00:30", "05:59", "06:00"):
        m.nota(s, m.a, t)
    m.jam("00:40")
    assert m.rpc("pos_report()")["day"] == MALAM  # "hari ini" masih malam itu
    m.jam("2027-02-01 12:00")
    assert m.rpc("pos_report()")["day"] == BESOK
    assert m.rpc(f"pos_report('{MALAM}')")["omzet"] == 30000
    assert m.rpc(f"pos_report('{BESOK}')")["omzet"] == 10000
    r = m.rpc(f"pos_report_range('2027-01-01', '{MALAM}')")  # bulan Januari utuh
    assert r["omzet"] == 30000 and r["best_day"] == {"day": MALAM, "omzet": 30000}
    assert sum(x["omzet"] for x in r["series"]) == 30000 and r["days"][-1]["omzet"] == 30000
    assert json.loads(db.sql(f"select pos__bonus_day('{MALAM}')")[0][0])["omzet"] == 30000
    assert len(m.rpc(f"pos_export_notas('{MALAM}', '{MALAM}')")) == 3
    k = m.rpc("keu_laba_rugi('2027-01-01')")
    assert k["omzet"] == 30000  # laba rugi Januari sama dengan laporan kasir


def test_buku_bulan_lalu_baru_bisa_ditutup_sesudah_malamnya_selesai(db, m):
    m.jam("02:00")  # 1 Februari dini hari: malam 31 Januari masih jalan
    with pytest.raises(SqlError, match="Hanya bulan yang sudah lewat"):
        m.rpc("keu_tutup_buku('2027-01-01')")
    m.jam("06:00")
    m.rpc("keu_tutup_buku('2027-01-01')")


def test_pesanan_online_ikut_jam_baru(db, m):
    db.sql("update pos_settings set open_from = 16, open_to = 0, pesan_terakhir_menit = 15 where id = 1")

    def boleh(t):
        m.jam(t)
        return db.sql("select pos__pesan_ditutup()")[0][0] == "f"
    assert [boleh(t) for t in ("23:40", "23:50", "00:10", "05:00", "2027-02-01 16:30")] == [True, False, False, False, True]
    m.jam("23:40")
    m.panjang("02:00", m.a)
    assert [boleh(t) for t in ("23:50", "00:30", "01:40", "01:50", "02:10")] == [True, True, True, False, False]


def test_jendela_hitung_stok_ikut_jam_baru(db, m):
    db.sql("update pos_settings set open_from = 16, open_to = 0 where id = 1")
    m.jam("23:20")
    m.panjang("02:00", m.a)
    m.jam("23:45")
    assert m.rpc("pos_stok_jendela()", m.a)["buka"] is False
    m.jam("01:45")
    w = m.rpc("pos_stok_jendela()", m.a)
    assert (w["buka"], w["lewat"]) == (True, False)
    m.jam("02:35")
    assert m.rpc("pos_stok_jendela()", m.a)["lewat"] is True


def test_daftar_malam_ini(db, m):
    m.absen(m.a, "masuk", "15:55")
    m.jam("23:00")
    r = m.rpc("pos_malam_ini()")
    nama = {o["user_id"]: o for o in r["orang"]}
    assert nama[m.a["sub"]]["status"] == "masuk" and nama[m.b["sub"]]["status"] == "jadwal"
    m.absen(m.a, "pulang", "23:30")
    r = m.panjang("01:00")  # "semua" melewati yang sudah pulang
    nama = {o["user_id"]: o for o in r["orang"]}
    assert nama[m.a["sub"]]["status"] == "pulang" and nama[m.a["sub"]]["sampai"] is None
    assert nama[m.b["sub"]]["sampai"] is not None
    # kru hanya melihat jamnya sendiri, tanpa daftar orang lain
    assert m.rpc("pos_malam_ini()", m.b).keys() == {"sampai"} and m.rpc("pos_malam_ini()", m.b)["sampai"]
    assert m.rpc("pos_malam_ini()", m.a) == {"sampai": None}
    m.jam("2027-02-01 12:00")
    assert m.rpc("pos_malam_ini()", m.b) == {"sampai": None}


def test_penjaga(db, m):
    m.absen(m.a, "masuk", "16:00")
    m.jam("23:30")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        m.panjang("02:00", m.a, oleh=m.a)
    with pytest.raises(SqlError, match="Khusus pemilik"):  # pemilik tanpa verifikasi 2 langkah
        m.panjang("02:00", m.a, oleh={k: v for k, v in m.pemilik.items() if k != "aal"})
    with pytest.raises(SqlError, match="sesudah jam selesai jadwal"):
        m.panjang("23:45", m.a)
    with pytest.raises(SqlError, match="paling lambat 05.00"):
        m.panjang("05:30", m.a)
    with pytest.raises(SqlError, match="tidak ada di daftar"):
        m.panjang("01:00", {"sub": "00000000-0000-0000-0000-000000000009"})
    for q in ("select * from pos_perpanjang", "select pos__akhir_kru(auth.uid(), current_date)"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(q, sebagai=m.a)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select pos_malam_ini()", sebagai={"role": "anon"})


def test_pasang_dua_kali_lalu_batal_kembali_persis(db):
    isi = "select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::regprocedure::text)) from pg_proc p where pronamespace = 'public'::regnamespace and prokind = 'f'"
    awal = db.sql(isi)
    Db._psql(db.nama, SQL.read_text(encoding="utf-8"))
    db.sql("create or replace function public.pos__jam_ganti() returns interval language sql immutable as $$ select interval '0 hours' $$")
    assert db.sql(isi) == awal
    Db._psql(db.nama, (AKAR / "kasir" / "batal-menu-mandiri.sql").read_text(encoding="utf-8"))
    Db._psql(db.nama, (AKAR / "kolam" / "batal-sakelar-semua.sql").read_text(encoding="utf-8"))
    Db._psql(db.nama, (AKAR / "kolam" / "batal-kontrol-uang.sql").read_text(encoding="utf-8"))   # memakai fungsi fitur ini: dibatalkan lebih dulu
    Db._psql(db.nama, (AKAR / "kasir" / "batal-masuk-acc.sql").read_text(encoding="utf-8"))   # memakai fungsi fitur ini juga
    Db._psql(db.nama, (AKAR / "kasir" / "batal-perpanjang-shift.sql").read_text(encoding="utf-8"))
    assert db.sql("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' "
                  "and prosrc ~ '(pos__hari|pos__awal_hari|pos__izin_min|pos__lembur_min|pos__lanjut|pos__malam_jalan|pos__akhir_kru|pos__pesan_ditutup)[(]'")[0][0] == "0"
    Db._psql(db.nama, SQL.read_text(encoding="utf-8"))
