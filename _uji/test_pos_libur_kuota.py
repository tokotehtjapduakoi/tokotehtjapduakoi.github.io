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
    assert me["kuota"]["maks"] == 4 and me["kuota"]["bulan"][bln] == 4


def test_ditolak_tidak_dihitung(db, toko):
    ids = [ajukan(db, toko.kasir, hari(n))["id"] for n in (1, 2, 3, 4)]
    db.sql(f"select pos_leave_decide({ids[0]}, false)", sebagai=toko.pemilik)
    assert ajukan(db, toko.kasir, hari(5))["id"]


def test_sakit_dihitung_hanya_bila_disetel(db, toko):
    db.sql("select pos_sdm_set('{\"libur_bulan\": 1}')", sebagai=toko.pemilik)
    db.sql(f"insert into pos_leave(user_id, day, kind, reason, status) values ('{toko.kasir['sub']}', {hari(9)}, 'sakit', 'Demam tinggi sekali', 'ok')")
    ajukan(db, toko.kasir, hari(1))  # sakit tidak dihitung (bawaan)
    db.sql("select pos_leave_decide(id, false) from pos_leave where kind = 'libur'", sebagai=toko.pemilik)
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


def test_batal_lalu_jalankan_ulang(db, toko):
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap22.sql").read_text())
    for n in (1, 2, 3, 4, 5):
        ajukan(db, toko.kasir, hari(n))  # tanpa batas
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    with pytest.raises(SqlError, match="sudah 5 dari 4"):
        ajukan(db, toko.kasir, hari(6))
