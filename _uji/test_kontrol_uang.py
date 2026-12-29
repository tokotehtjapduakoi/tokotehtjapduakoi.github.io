"""kolam/kontrol-uang.sql: kontrol uang per kru dan laporan email. Uang hanya untuk pemilik 2 langkah; email bawaannya mati."""
import json

import pytest

from db import AKAR, SqlError
from test_pos_shift import Laci, ditolak

LAYAN = {"role": "service_role"}


@pytest.fixture
def laci(db):
    return Laci(db)


def baca(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def kontrol(db, laci, r="minggu"):
    return baca(db, f"select keu_kontrol('{r}')", laci.pemilik)


def atur(db, laci, **p):
    return baca(db, f"select keu_laporan_atur('{json.dumps(p)}')", laci.pemilik)


def ambil(db):
    return baca(db, "select keu_laporan_ambil(5)", LAYAN)


def geser(db, q):
    """Nota terkunci oleh trigger; hanya di DB uji trigger dilewati untuk menggeser jam."""
    db.sql("set session_replication_role = replica; " + q)


def konfirmasi(db):
    db.sql("update auth.users set email_confirmed_at = now()")


def test_hanya_pemilik_dua_langkah(db, laci):
    lemah = {**laci.pemilik, "aal": "aal1"}
    for siapa in (laci.a, lemah):
        ditolak(db, "select keu_kontrol('minggu')", "Khusus pemilik", siapa)
        ditolak(db, "select keu_laporan_atur_baca()", "Khusus pemilik", siapa)
        ditolak(db, "select keu_laporan_atur('{\"tutup\":true}')", "Khusus pemilik", siapa)
    for q in ("select keu_kontrol('minggu')", "select keu_laporan_atur('{}')"):
        ditolak(db, q, "permission denied", {"role": "anon"})
    for q in ("select keu__kontrol(current_date, current_date)", "select keu__laporan_isi('harian', current_date)", "select keu_laporan_ambil(5)",
              "select keu_laporan_hasil(gen_random_uuid(), true)", "select * from keu_laporan_email", "select * from keu_laporan_antre"):
        ditolak(db, q, "permission denied", laci.pemilik)


def test_kontrol_menyebut_siapa_dan_menandai(db, laci):
    sh = laci.buka(laci.a, 100000)["id"]
    for _ in range(4):
        laci.jual(laci.a, sh, 20000)
    db.sql("update pos_notas set status='batal', voided_at=now() where no in ('T1','T2')")
    laci.tutup(laci.a, 128000, False)  # seharusnya 140.000
    k = kontrol(db, laci, "hari")
    assert (k["batal"]["n"], k["batal"]["rp"], k["batal"]["tanda"], k["batal"]["biasa"]) == (2, 40000, True, None)
    assert k["batal"]["per"][0]["n"] == 2
    assert (k["laci"]["n"], k["laci"]["rp"], k["laci"]["tanda"]) == (1, 12000, True)
    assert k["ulang"]["n"] == 0 and k["tanda"] == 2
    assert kontrol(db, laci, "bulan")["laci"]["n"] == 1
    assert db.sql("select keu_kontrol('ngawur') is null", sebagai=laci.pemilik) == [("t",)]


def test_kebiasaan_lama_membuat_angka_wajar(db, laci):
    sh = laci.buka(laci.a, 0)["id"]
    for i in range(40):
        laci.jual(laci.a, sh, 10000)
    # 10 hari jualan sebelum minggu ini, tiap hari 1 batal; minggu ini 2 batal dalam 2 hari jualan = kebiasaannya
    geser(db, "update pos_notas set client_at = now() - make_interval(days => 8 + (substr(no, 2)::int % 10)), "
           "status = case when substr(no, 2)::int <= 10 then 'batal' else 'lunas' end, "
           "voided_at = case when substr(no, 2)::int <= 10 then now() - make_interval(days => 8 + (substr(no, 2)::int % 10)) end")
    for _ in range(4):
        laci.jual(laci.a, sh, 10000)
    geser(db, "update pos_notas set client_at = now() - interval '1 day' where no = 'T41'")
    db.sql("update pos_notas set status='batal', voided_at=now() where no in ('T42','T43')")
    k = kontrol(db, laci)["batal"]
    assert (k["n"], k["biasa"], k["tanda"]) == (2, 2, False)


def test_sakelar_bawaan_mati_dan_isian_diperiksa(db, laci):
    konfirmasi(db)
    awal = baca(db, "select keu_laporan_atur_baca()", laci.pemilik)
    assert (awal["tutup"], awal["harian"], awal["bulanan"]) == (False, False, False) and awal["email"] == "pemilik@x.id"
    for p in ('{"email":"maling@x.id"}', '{"user_id":"x"}', '{"tutup":"ya"}', '[]'):
        ditolak(db, f"select keu_laporan_atur('{p}')", "Isian tidak valid", laci.pemilik)
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    laci.tutup(laci.a, 20000, False)
    db.sql("update pos_shifts set closed_at = now() - interval '5 minutes'")
    assert ambil(db) == []


def test_laporan_tutup_sekali_saja(db, laci):
    konfirmasi(db)
    assert atur(db, laci, tutup=True)["tutup"] is True
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    geser(db, "update pos_notas set client_at = (select opened_at from pos_shifts)")
    assert ambil(db) == []  # masih buka
    laci.tutup(laci.a, 20000, False)
    assert ambil(db) == []  # baru saja tutup: tunggu 3 menit
    db.sql("update pos_shifts set closed_at = now() - interval '5 minutes', opened_at = now() - interval '6 minutes'")
    geser(db, "update pos_notas set client_at = now() - interval '6 minutes'")
    (s,) = ambil(db)
    assert s["email"] == "pemilik@x.id" and s["jenis"] == "tutup"
    assert (s["isi"]["omzet"], s["isi"]["notas"]) == (20000, 1) and s["isi"]["tutup"]["at"]
    assert ambil(db) == []  # sedang dikirim
    db.sql(f"select keu_laporan_hasil('{s['id']}', false)", sebagai=LAYAN)
    db.sql("update keu_laporan_antre set ambil_at = now() - interval '11 minutes'")
    assert ambil(db)[0]["id"] == s["id"]  # gagal: diulang
    db.sql(f"select keu_laporan_hasil('{s['id']}', true)", sebagai=LAYAN)
    db.sql("update keu_laporan_antre set ambil_at = now() - interval '11 minutes'")
    assert ambil(db) == []


def test_serah_terima_bukan_tutup_toko(db, laci):
    konfirmasi(db)
    atur(db, laci, tutup=True)
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    laci.tutup(laci.a, 20000, True)
    db.sql("update pos_shifts set closed_at = now() - interval '5 minutes'")
    assert ambil(db) == []


def test_bukan_pemilik_lagi_tidak_dikirimi(db, laci):
    konfirmasi(db)
    atur(db, laci, tutup=True)
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    laci.tutup(laci.a, 20000, False)
    db.sql("update pos_shifts set closed_at = now() - interval '5 minutes', opened_at = now() - interval '6 minutes'")
    geser(db, "update pos_notas set client_at = now() - interval '6 minutes'")
    db.sql(f"update kk_staff set role = 'kasir' where user_id = '{laci.pemilik['sub']}'")
    assert ambil(db) == []


def test_isi_harian_dan_bulanan(db, laci):
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    x = json.loads(db.sql("select keu__laporan_isi('harian', pos__hari(now()))")[0][0])
    assert x["omzet"] == 20000 and x["kontrol"]["tanda"] == 0 and isinstance(x["belanja"], list)
    y = json.loads(db.sql("select keu__laporan_isi('bulanan', date_trunc('month', pos__hari(now()))::date)")[0][0])
    assert y["omzet"] == 20000 and y["tutup"] is None and y["belanja"] == []


def batas(db, laci, **p):
    return baca(db, f"select keu_kontrol_atur('{json.dumps(p)}')", laci.pemilik)


def test_batas_hanya_pemilik_dan_diperiksa(db, laci):
    lemah = {**laci.pemilik, "aal": "aal1"}
    for q in ("select keu_kontrol_atur_baca()", "select keu_kontrol_atur('{\"batal_n\":5}')", "select keu_laporan_tujuan('a@b.id')", "select keu_laporan_tujuan_sah('123456')"):
        for siapa in (laci.a, lemah):
            ditolak(db, q, "Khusus pemilik", siapa)
        ditolak(db, q, "permission denied", {"role": "anon"})
    ditolak(db, "select * from keu_kontrol_batas", "permission denied", laci.pemilik)
    for p in ('{"batal_n":0}', '{"batal_n":1.5}', '{"batal_n":"5"}', '{"kali":11}', '{"gratis_rp":-1}', '{"nyala":1}', '{"asing":1}', '[]', '{}', '{"kembali":false}'):
        ditolak(db, f"select keu_kontrol_atur('{p}')", "Isian tidak valid", laci.pemilik)


def test_batas_mengubah_tanda_dan_bisa_kembali(db, laci):
    awal = baca(db, "select keu_kontrol_atur_baca()", laci.pemilik)
    assert awal["isi"] == awal["bawaan"] == {"nyala": True, "kali": 2, "batal_n": 2, "laci_n": 1, "laci_rp": 5000, "ulang_n": 3, "gratis_rp": 50000, "diskon_rp": 50000}
    assert awal["bisa_kembali"] is False
    sh = laci.buka(laci.a, 100000)["id"]
    for _ in range(4):
        laci.jual(laci.a, sh, 20000)
    db.sql("update pos_notas set status='batal', voided_at=now() where no in ('T1','T2')")
    laci.tutup(laci.a, 128000, False)  # kurang 12.000
    assert kontrol(db, laci)["tanda"] == 2
    b = batas(db, laci, batal_n=3, laci_rp=15000)
    assert (b["isi"]["batal_n"], b["isi"]["laci_rp"], b["isi"]["ulang_n"], b["bisa_kembali"]) == (3, 15000, 3, True)
    assert kontrol(db, laci)["tanda"] == 0
    assert batas(db, laci, kembali=True)["isi"] == awal["isi"] and kontrol(db, laci)["tanda"] == 2
    assert batas(db, laci, kembali=True)["isi"]["batal_n"] == 3  # kembali dua kali = maju lagi


def test_kontrol_dimatikan(db, laci):
    batas(db, laci, nyala=False)
    assert db.sql("select keu_kontrol('minggu') is null", sebagai=laci.pemilik) == [("t",)]
    assert json.loads(db.sql("select keu__laporan_isi('harian', pos__hari(now()))")[0][0])["kontrol"] is None
    batas(db, laci, nyala=True)
    assert kontrol(db, laci)["tanda"] == 0


def test_jam_laporan_pagi(db, laci):
    konfirmasi(db)
    assert baca(db, "select keu_laporan_atur_baca()", laci.pemilik)["jam"] == 7
    for p in ('{"jam":4}', '{"jam":21}', '{"jam":"8"}', '{"jam":7.5}'):
        ditolak(db, f"select keu_laporan_atur('{p}')", "Isian tidak valid", laci.pemilik)
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    geser(db, "update pos_notas set client_at = pos__awal_hari((now() at time zone 'Asia/Makassar')::date - 1) + interval '10 hours'")
    jam = int(db.sql("select extract(hour from now() at time zone 'Asia/Makassar')::int")[0][0])
    boleh = [j for j in range(5, 21) if j <= jam <= j + 4]
    tunggu = [j for j in range(5, 21) if j > jam]
    atur(db, laci, harian=True)
    for j in tunggu[:1]:
        assert atur(db, laci, jam=j)["harian"] is True
        assert ambil(db) == []
    for j in boleh[-1:]:
        atur(db, laci, jam=j)
        assert [s["jenis"] for s in ambil(db)] == ["harian"]


def test_penerima_lain_harus_dibuktikan(db, laci):
    konfirmasi(db)
    for e in ("bukan email", "a@b.id\r\nBcc: x@y.id", "a@b", "x" * 300 + "@b.id"):
        with pytest.raises(SqlError, match="Email tidak valid"):
            db.sql("select keu_laporan_tujuan($t$" + e + "$t$)", sebagai=laci.pemilik)
    atur(db, laci, tutup=True)
    r = baca(db, "select keu_laporan_tujuan(' Istri@Contoh.ID ')", laci.pemilik)
    assert (r["email"], r["calon"], r["lain"]) == ("pemilik@x.id", "istri@contoh.id", False)
    ditolak(db, "select keu_laporan_tujuan('b@c.id')", "Tunggu", laci.pemilik)
    (s,) = ambil(db)
    assert (s["jenis"], s["email"]) == ("kode", "istri@contoh.id") and set(s["isi"]) == {"kode"} and len(s["isi"]["kode"]) == 6
    assert s["isi"]["kode"] not in json.dumps(baca(db, "select keu_laporan_atur_baca()", laci.pemilik))
    salah = "000000" if s["isi"]["kode"] != "000000" else "111111"
    assert baca(db, f"select keu_laporan_tujuan_sah('{salah}')", laci.pemilik)["salah"] is True
    r = baca(db, f"select keu_laporan_tujuan_sah('{s['isi']['kode']}')", laci.pemilik)
    assert (r["email"], r["calon"], r["lain"]) == ("istri@contoh.id", None, True)
    sh = laci.buka(laci.a, 0)["id"]
    laci.jual(laci.a, sh, 20000)
    laci.tutup(laci.a, 20000, False)
    db.sql("update pos_shifts set closed_at = now() - interval '5 minutes', opened_at = now() - interval '6 minutes'")
    geser(db, "update pos_notas set client_at = now() - interval '6 minutes'")
    assert [x["email"] for x in ambil(db)] == ["istri@contoh.id"]
    assert baca(db, "select keu_laporan_tujuan(null)", laci.pemilik)["email"] == "pemilik@x.id"


def test_kode_penerima_lima_kali_salah_atau_basi(db, laci):
    konfirmasi(db)
    baca(db, "select keu_laporan_tujuan('istri@contoh.id')", laci.pemilik)
    kode = ambil(db)[0]["isi"]["kode"]
    salah = "000000" if kode != "000000" else "111111"
    for _ in range(5):
        r = baca(db, f"select keu_laporan_tujuan_sah('{salah}')", laci.pemilik)
    assert r["calon"] is None
    assert baca(db, f"select keu_laporan_tujuan_sah('{kode}')", laci.pemilik)["email"] == "pemilik@x.id"
    db.sql("update keu_laporan_email set kode_at = now() - interval '10 minutes'")
    baca(db, "select keu_laporan_tujuan('istri@contoh.id')", laci.pemilik)
    kode = ambil(db)[0]["isi"]["kode"]
    db.sql("update keu_laporan_email set kode_at = now() - interval '31 minutes'")
    assert baca(db, f"select keu_laporan_tujuan_sah('{kode}')", laci.pemilik)["email"] == "pemilik@x.id"


def test_pasang_di_atas_versi_live(db, laci):
    """Versi 29 Des pagi sudah terpasang: kolom baru ditambahkan, sakelar yang sudah menyala tetap."""
    konfirmasi(db)
    atur(db, laci, tutup=True)
    db.sql("alter table keu_laporan_email drop column jam, drop column tujuan, drop column calon, drop column kode, drop column kode_at, drop column kode_salah; drop table keu_kontrol_batas; "
           "alter table keu_laporan_antre drop constraint keu_laporan_antre_jenis_check; alter table keu_laporan_antre add constraint keu_laporan_antre_jenis_check check (jenis in ('tutup','harian','bulanan'))")
    db._psql(db.nama, (AKAR / "kolam" / "kontrol-uang.sql").read_text(encoding="utf-8"))
    r = baca(db, "select keu_laporan_atur_baca()", laci.pemilik)
    assert (r["tutup"], r["jam"], r["lain"]) == (True, 7, False)
    baca(db, "select keu_laporan_tujuan('istri@contoh.id')", laci.pemilik)
    assert ambil(db)[0]["jenis"] == "kode"


def test_pasang_ulang_dan_batal_bersih(db):
    baca_file = lambda n: (AKAR / "kolam" / n).read_text(encoding="utf-8")
    db._psql(db.nama, baca_file("kontrol-uang.sql"))   # aman diulang
    db._psql(db.nama, baca_file("batal-kontrol-uang.sql"))
    assert db.sql("select (select count(*) from pg_proc where proname ~ '^keu__?kontrol|^keu_laporan_(atur|ambil|hasil|tujuan)|^keu__laporan_isi'), "
                  "(select count(*) from pg_class where relname in ('keu_laporan_email', 'keu_laporan_antre', 'keu_kontrol_batas'))") == [("0", "0")]
