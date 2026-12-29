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


def test_pasang_ulang_dan_batal_bersih(db):
    baca_file = lambda n: (AKAR / "kolam" / n).read_text(encoding="utf-8")
    db._psql(db.nama, baca_file("kontrol-uang.sql"))   # aman diulang
    db._psql(db.nama, baca_file("batal-kontrol-uang.sql"))
    assert db.sql("select (select count(*) from pg_proc where proname ~ '^keu__?kontrol|^keu_laporan_(atur|ambil|hasil)|^keu__laporan_isi'), "
                  "(select count(*) from pg_class where relname in ('keu_laporan_email', 'keu_laporan_antre'))") == [("0", "0")]
