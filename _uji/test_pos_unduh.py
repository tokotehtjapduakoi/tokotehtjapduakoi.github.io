"""Unduh daftar nota (CSV/Excel) per rentang: hanya pemilik, maks 366 hari, nota uji tidak ikut."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def unduh(db, toko, dari="2000-01-01", sampai=None, siapa=None):
    sampai = sampai or db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    if dari == "hari":
        dari = sampai
    return json.loads(db.sql(f"select pos_export_notas('{dari}', '{sampai}')", sebagai=siapa or toko.pemilik)[0][0])


def test_unduh_isi(db, toko):
    toko.checkout(toko.payload())
    rows = unduh(db, toko, "hari")
    assert len(rows) == 1
    r = rows[0]
    assert r["item"] == "2x Teh Tarik 14 oz" and r["total"] == 30000 and r["status"] == "lunas"
    assert r["no"].startswith("K") and r["kasir"] == "kasir@x.id" and r["offline"] is False


def test_unduh_batas(db, toko):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        unduh(db, toko, "hari", siapa=toko.kasir)
    with pytest.raises(SqlError, match="366 hari"):
        db.sql("select pos_export_notas('2020-01-01', '2021-12-31')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="sebelum tanggal awal"):
        db.sql("select pos_export_notas('2021-01-02', '2021-01-01')", sebagai=toko.pemilik)
