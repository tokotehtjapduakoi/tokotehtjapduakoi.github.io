"""Rekap gaji: isian manual pemilik, sambung ke akun kru tanpa hitung dobel, tanda dibayar. Semua nama dan angka karangan."""
import pytest

from db import SqlError
from test_pos_sdm import absen, jadwal, toko  # noqa: F401  (fixture)
from test_pos_stok import j

B = "date '2026-05-01'"  # bulan lewat, 31 hari


def q(x):
    return "null" if x is None else f"'{x}'"


def orang(db, toko, nama="Contoh Satu", gaji=3100000, jatah=None, masuk=None, user=None, id_=None, aktif=True):
    return db.sql(f"select pos_gaji_orang_simpan({q(id_)}, {q(nama)}, {q(gaji)}, {q(jatah)}, {q(masuk)}, {q(user)}, {aktif})", sebagai=toko.pemilik)[0][0]


def catat(db, toko, siapa, hari, jenis, jam=None, rp=None, kali=None, dari=None, id_=None, oleh=None):
    siapa = [siapa] if isinstance(siapa, str) else siapa
    larik = "array[" + ",".join(q(x) for x in siapa) + "]::uuid[]"
    return db.sql(f"select pos_gaji_catat({q(id_)}, {larik}, '2026-05-{hari:02d}', {q(jenis)}, {q(jam)}, {q(rp)}, {q(kali)}, {q(dari)}, 'uji')", sebagai=oleh or toko.pemilik)


def rekap(db, toko, bulan=B):
    return {x["nama"]: x for x in j(db, f"select pos_gaji_rekap({bulan})", toko.pemilik)["kru"]}


def test_hitungan_lengkap(db, toko):
    a, b = orang(db, toko), orang(db, toko, "Contoh Dua", masuk="2026-05-11")
    catat(db, toko, [a, b], 12, "lembur", jam=2)
    catat(db, toko, a, 13, "lembur", jam=1.5)
    catat(db, toko, a, 13, "tip", rp=700)
    catat(db, toko, a, 14, "ambil", rp=250000)
    catat(db, toko, b, 20, "tambahan", rp=90000, kali=2, dari=9)
    for h in (4, 11, 18, 25, 26):
        catat(db, toko, a, h, "libur")
    catat(db, toko, a, 27, "libur_raya")
    r = rekap(db, toko)
    x, y = r["Contoh Satu"], r["Contoh Dua"]
    potong = round(3100000 / 27 / 1000) * 1000
    assert (x["pokok"], x["lembur_jam"], x["lembur"], x["tip"], x["ambil"]) == (3100000, 3.5, 17500, 700, 250000)
    assert (len(x["libur"]), x["jatah"], x["libur_lebih"], x["potong"]) == (5, 4, 1, potong)
    assert x["total"] == 3100000 + 17500 + 700 - potong and x["sisa"] == x["total"] - 250000
    assert x["bayar"] == round(x["sisa"] / 1000) * 1000
    assert (y["hari_kerja"], y["pokok"], y["tambahan"], y["total"]) == (21, 2100000, 20000, 2100000 + 10000 + 20000)


def test_jatah_khusus_satu_bulan_tidak_mengubah_potongan_per_hari(db, toko):
    a = orang(db, toko)
    for h in (4, 11, 18, 25):
        catat(db, toko, a, h, "libur")
    assert rekap(db, toko)["Contoh Satu"]["potong"] == 0
    db.sql(f"select pos_gaji_jatah_bulan('{a}', {B}, 3)", sebagai=toko.pemilik)
    x = rekap(db, toko)["Contoh Satu"]
    assert (x["jatah"], x["libur_lebih"], x["potong"]) == (3, 1, round(3100000 / 27 / 1000) * 1000)
    assert rekap(db, toko, "date '2026-06-01'")["Contoh Satu"]["jatah"] == 4


def test_absen_dan_catatan_manual_tidak_dobel(db, toko):
    u = toko.kasir["sub"]
    a = orang(db, toko, user=u)
    assert rekap(db, toko)["Contoh Satu"]["pokok"] == 3100000
    catat(db, toko, a, 12, "lembur", jam=2)
    catat(db, toko, a, 18, "libur")
    awal = rekap(db, toko)["Contoh Satu"]
    assert (awal["lembur"], len(awal["libur"])) == (10000, 1)
    jadwal(db, toko, toko.kasir, "date '2026-05-12'", "16:00", "23:00")
    absen(db, toko.kasir, "date '2026-05-12'", "16:00", "23:45")
    db.sql(f"select pos_overtime_decide('{u}', '2026-05-12', true)", sebagai=toko.pemilik)
    db.sql(f"insert into pos_leave(user_id, day, kind, reason, status) values ('{u}', '2026-05-18', 'libur', 'uji uji', 'ok')")
    x = rekap(db, toko)["Contoh Satu"]
    assert (x["lembur_jam"], x["lembur"]) == (0.75, 3750)  # dari absen; 2 jam manual tidak ikut
    assert len(x["libur"]) == 1
    assert {c["jenis"]: c["absen"] for c in x["catatan"]} == {"lembur": True, "libur": True}
    # tanggal lain yang belum ada di absen tetap dihitung
    catat(db, toko, a, 13, "lembur", jam=1)
    assert rekap(db, toko)["Contoh Satu"]["lembur"] == 8750
    # sama dengan gaji di layar Karyawan ditambah catatan manual itu
    p = {s["user_id"]: s for s in j(db, f"select pos_payroll({B}, date '2026-05-31')", toko.pemilik)["staff"]}[u]
    assert rekap(db, toko)["Contoh Satu"]["total"] == p["gross"] + 5000


def test_dibayar_mengunci_dan_bisa_dibatalkan(db, toko):
    a = orang(db, toko)
    catat(db, toko, a, 12, "tip", rp=700)
    with pytest.raises(SqlError, match="baru saja berubah"):
        db.sql(f"select pos_gaji_bayar('{a}', {B}, true, 1)", sebagai=toko.pemilik)
    db.sql(f"select pos_gaji_bayar('{a}', {B}, true, 3100700)", sebagai=toko.pemilik)
    for salah in (lambda: catat(db, toko, a, 13, "tip", rp=1), lambda: db.sql(f"select pos_gaji_jatah_bulan('{a}', {B}, 1)", sebagai=toko.pemilik),
                  lambda: db.sql(f"select pos_gaji_catat_hapus({db.sql('select max(id) from pos_gaji_catatan')[0][0]})", sebagai=toko.pemilik),
                  lambda: db.sql(f"select pos_gaji_bayar('{a}', {B}, true, 3100700)", sebagai=toko.pemilik)):
        with pytest.raises(SqlError, match="sudah ditandai dibayar"):
            salah()
    orang(db, toko, gaji=6200000, id_=a, aktif=False)  # gaji naik dan kru berhenti: bulan yang sudah dibayar tetap
    x = rekap(db, toko)["Contoh Satu"]
    assert x["total"] == 3100700 and x["dibayar_at"]
    db.sql(f"select pos_gaji_bayar('{a}', {B}, false, null)", sebagai=toko.pemilik)
    assert rekap(db, toko)["Contoh Satu"]["dibayar_at"] is None


def test_ketuk_dua_kali_dan_ubah_catatan(db, toko):
    a, b = orang(db, toko), orang(db, toko, "Contoh Dua")
    catat(db, toko, a, 12, "lembur", jam=2)
    with pytest.raises(SqlError, match="sudah ada catatan lembur"):
        catat(db, toko, [a, b], 12, "lembur", jam=2)
    assert rekap(db, toko)["Contoh Dua"]["lembur"] == 0  # gagal satu = tidak ada yang tersimpan
    id_ = db.sql("select max(id) from pos_gaji_catatan")[0][0]
    catat(db, toko, a, 12, "lembur", jam=3, id_=id_)
    assert rekap(db, toko)["Contoh Satu"]["lembur"] == 15000
    for salah in ({"jenis": "lembur"}, {"jenis": "tip"}, {"jenis": "tambahan", "rp": 9, "kali": 3, "dari": 2}, {"jenis": "bonus", "rp": 9}):
        with pytest.raises(SqlError):
            catat(db, toko, a, 15, **salah)


def test_khusus_pemilik(db, toko):
    a = orang(db, toko)
    tanpa_kode = {**toko.pemilik, "aal": "aal1"}
    panggil = [f"select pos_gaji_rekap({B})", f"select pos_gaji_orang_simpan(null, 'Xxx', null, null, null, null, true)",
               f"select pos_gaji_jatah_bulan('{a}', {B}, 1)", f"select pos_gaji_catat(null, array['{a}']::uuid[], {B}, 'tip', null, 5, null, null, '')",
               "select pos_gaji_catat_hapus(1)", f"select pos_gaji_bayar('{a}', {B}, true, 0)"]
    for siapa in (toko.kasir, toko.budi, tanpa_kode):
        for s in panggil:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(s, sebagai=siapa)
        for s in ("select * from pos_gaji_orang", "select * from pos_gaji_catatan", "select * from pos_gaji_bulan",
                  f"select pos__gaji_hitung('{a}', {B}, null)"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(s, sebagai=siapa)
    assert "gaji" not in str(j(db, "select pos_my_work()", toko.kasir)).lower()


def test_bonus_ikut_malam_toko_dan_bisa_mati(db, toko):
    """Penjualan 00.30 dan 05.59 milik malam sebelumnya, 06.00 milik hari baru; mati = tidak masuk gaji."""
    u, h = toko.kasir["sub"], "date '2026-05-12'"
    orang(db, toko, user=u)
    jadwal(db, toko, toko.kasir, h, "16:00", "23:00")
    absen(db, toko.kasir, h, "16:00", "23:00")
    for tgl, jam in ((12, "20:00"), (13, "00:30"), (13, "05:59"), (13, "06:00")):
        toko.checkout(toko.payload())
        db.sql(f"""update pos_notas set total = 700000, client_at = '2026-05-{tgl} {jam}'::timestamp at time zone 'Asia/Makassar'
                   where id = (select max(id::text) from pos_notas where total <> 700000)::{db.sql("select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'pos_notas'::regclass and attname = 'id'")[0][0]}""")
    hari = {b["day"]: b["omzet"] for b in j(db, f"select pos_payroll({h}, {h} + 1)", toko.pemilik)["bonus_days"]}
    assert (hari["2026-05-12"], hari["2026-05-13"]) == (2100000, 700000)
    assert rekap(db, toko)["Contoh Satu"]["bonus"] > 0
    db.sql("select pos_sdm_set('{\"bonus_on\": false}')", sebagai=toko.pemilik)
    x = rekap(db, toko)["Contoh Satu"]
    assert (x["bonus"], x["total"]) == (0, 3100000)
    assert j(db, f"select pos_gaji_rekap({B})", toko.pemilik)["bonus_on"] is False
