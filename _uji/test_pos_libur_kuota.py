"""Tahap 22: batas libur per kru per bulan (bawaan 4) + rekap libur untuk pemilik."""
import pytest

from db import AKAR, Db, SqlError
from test_pos_sdm import ajukan, toko  # noqa: F401  (fixture)
from test_pos_stok import H, j

B = f"(date_trunc('month', {H}) + interval '2 month')::date"  # tanggal 1, dua bulan lagi (jauh dari H-7)


def hari(n, bulan=B):
    return f"({bulan} + {n - 1})"


def test_libur_kelima_ditolak_bulan_lain_dan_kru_lain_aman(db, toko):
    for n in (1, 2, 3, 4):
        ajukan(db, toko.kasir, hari(n))
    with pytest.raises(SqlError, match="sudah 4 dari 4"):
        ajukan(db, toko.kasir, hari(5))
    ajukan(db, toko.kasir, hari(1, f"({B} + interval '1 month')::date"))  # bulan berikutnya: hitungan baru
    ajukan(db, toko.budi, hari(5))  # kru lain punya jatah sendiri
    me = j(db, "select pos_my_work()", toko.kasir)
    bln = db.sql(f"select to_char({B}, 'YYYY-MM')")[0][0]
    assert me["kuota"]["bulan"][bln] == {"pakai": 4, "maks": 4, "potong": 0}


def test_ditolak_tidak_dihitung(db, toko):
    ids = [ajukan(db, toko.kasir, hari(n))["id"] for n in (1, 2, 3, 4)]
    db.sql(f"select pos_leave_decide({ids[0]}, false)", sebagai=toko.pemilik)
    assert ajukan(db, toko.kasir, hari(5))["id"]


def test_sakit_dihitung_hanya_bila_disetel(db, toko):
    db.sql("select pos_sdm_set('{\"libur_bulan\": 1}')", sebagai=toko.pemilik)
    db.sql(f"insert into pos_leave(user_id, day, kind, reason, status) values ('{toko.kasir['sub']}', {hari(9)}, 'sakit', 'Demam tinggi sekali', 'ok')")
    a = ajukan(db, toko.kasir, hari(1))  # sakit tidak dihitung (bawaan)
    db.sql(f"select pos_leave_decide({a['id']}, false)", sebagai=toko.pemilik)
    db.sql("select pos_sdm_set('{\"libur_bulan_sakit\": true}')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="sudah 1 dari 1"):
        ajukan(db, toko.kasir, hari(2))
    db.sql("select pos_sdm_set('{\"libur_bulan\": 0}')", sebagai=toko.pemilik)  # 0 = tanpa batas
    assert ajukan(db, toko.kasir, hari(2))["id"]


def test_rekap_pemilik_per_kru(db, toko):
    a = ajukan(db, toko.kasir, hari(1))
    ajukan(db, toko.kasir, hari(2))
    db.sql(f"select pos_leave_decide({a['id']}, true)", sebagai=toko.pemilik)
    r = j(db, f"select pos_leave_rekap({B})", toko.pemilik)
    k = {x["name"]: x for x in r["staff"]}
    assert r["maks"] == 4
    assert (k["kasir@x.id"]["terpakai"], k["kasir@x.id"]["ok"], k["kasir@x.id"]["menunggu"], k["kasir@x.id"]["sisa"]) == (2, 1, 1, 2)
    assert len(k["kasir@x.id"]["hari"]) == 2 and k["budi@x.id"]["terpakai"] == 0
    lst = j(db, "select pos_leave_list()", toko.pemilik)
    assert {x["terpakai"] for x in lst} == {2}
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_leave_rekap({B})", sebagai=toko.kasir)


def test_jatah_per_orang_dan_sisa_dibawa(db, toko):
    db.sql(f"select pos_libur_jatah_set('{toko.budi['sub']}', 1)", sebagai=toko.pemilik)
    ajukan(db, toko.budi, hari(1))
    with pytest.raises(SqlError, match="sudah 1 dari 1"):
        ajukan(db, toko.budi, hari(2))
    ajukan(db, toko.kasir, hari(2))  # kasir tetap jatah umum 4
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_libur_jatah_set('{toko.kasir['sub']}', 9)", sebagai=toko.kasir)
    # sisa dibawa: budi pakai 1 dari 1 bulan B, kasir pakai 1 dari 4 -> bulan berikutnya kasir dapat 4 + 3
    berikut = f"({B} + interval '1 month')::date"
    db.sql("select pos_sdm_set('{\"libur_bawa_sisa\": true}')", sebagai=toko.pemilik)
    r = {x["name"]: x for x in j(db, f"select pos_leave_rekap({berikut})", toko.pemilik)["staff"]}
    assert (r["kasir@x.id"]["jatah"], r["budi@x.id"]["jatah"], r["budi@x.id"]["jatah_khusus"]) == (7, 1, 1)
    db.sql(f"select pos_libur_jatah_set('{toko.budi['sub']}', null)", sebagai=toko.pemilik)
    r = {x["name"]: x for x in j(db, f"select pos_leave_rekap({B})", toko.pemilik)["staff"]}
    assert r["budi@x.id"]["jatah_khusus"] is None


def test_libur_lebih_dipotong_gaji_bila_potongan_disetel(db, toko):
    db.sql("select pos_sdm_set('{\"libur_bulan\": 1, \"libur_potong\": 25000}')", sebagai=toko.pemilik)
    a = ajukan(db, toko.kasir, hari(1))
    b = ajukan(db, toko.kasir, hari(2))
    assert (a["lebih"], b["lebih"], b["potong"]) == (False, True, 25000)
    me = j(db, "select pos_my_work()", toko.kasir)
    assert me["kuota"]["potong"] == 25000  # aturan terlihat kru sebelum mengajukan
    for x in (a, b):
        db.sql(f"select pos_leave_decide({x['id']}, true)", sebagai=toko.pemilik)
    g = {x["name"]: x for x in j(db, f"select pos_payroll({B}, {B} + 27)", toko.pemilik)["staff"]}
    k = g["kasir@x.id"]
    assert (k["potong_libur"], len(k["libur_lebih"]), k["gross"]) == (25000, 1, -25000)
    assert g["budi@x.id"]["potong_libur"] == 0
    rk = {x["name"]: x for x in j(db, f"select pos_leave_rekap({B})", toko.pemilik)["staff"]}
    assert rk["kasir@x.id"]["lebih"] == 1


def test_libur_lebih_tidak_dihitung_bila_libur_lain_ditolak(db, toko):
    db.sql("select pos_sdm_set('{\"libur_bulan\": 1, \"libur_potong\": 25000}')", sebagai=toko.pemilik)
    a = ajukan(db, toko.kasir, hari(1))
    b = ajukan(db, toko.kasir, hari(2))
    db.sql(f"select pos_leave_decide({a['id']}, false)", sebagai=toko.pemilik)
    db.sql(f"select pos_leave_decide({b['id']}, true)", sebagai=toko.pemilik)
    g = {x["name"]: x for x in j(db, f"select pos_payroll({B}, {B} + 27)", toko.pemilik)["staff"]}
    assert g["kasir@x.id"]["potong_libur"] == 0


def test_batal_lalu_jalankan_ulang(db, toko):
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap22.sql").read_text())
    for n in (1, 2, 3, 4, 5):
        ajukan(db, toko.kasir, hari(n))  # tanpa batas
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    with pytest.raises(SqlError, match="sudah 5 dari 4"):
        ajukan(db, toko.kasir, hari(6))
