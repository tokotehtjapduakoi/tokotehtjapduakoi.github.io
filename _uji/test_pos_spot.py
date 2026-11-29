"""Hitung stok mendadak: pemilik minta, kasir hitung buta + foto, hasil & keterlambatan tercatat."""
import json

import pytest

from db import SqlError
from test_pos_stok import Stok


@pytest.fixture
def stok(db):
    return Stok(db)


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def test_minta_dan_hitung(db, stok):
    stok.template(stok.vid, "14")
    skm = stok.bahan("SKM Tiga Sapi")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({skm}, 'masuk', 490)")
    r = j(db, f"select pos_spot_request(array[{skm}]::bigint[], 5)", stok.pemilik)
    assert r["names"] == ["SKM Tiga Sapi"]
    with pytest.raises(SqlError, match="belum dijawab"):
        db.sql("select pos_spot_request(null, 5)", sebagai=stok.pemilik)
    p = j(db, "select pos_spot_pending()", stok.kasir)
    assert p["id"] == r["id"] and [i["name"] for i in p["items"]] == ["SKM Tiga Sapi"] and "expected" not in json.dumps(p)
    foto = stok.foto_baru(stok.kasir, "cek")
    with pytest.raises(SqlError, match="semua bahan"):
        db.sql(f"select pos_spot_submit({r['id']}, '[]'::jsonb, '{foto}')", sebagai=stok.kasir)
    out = j(db, f"select pos_spot_submit({r['id']}, '[{{\"ingredient_id\": {skm}, \"counted\": \"450\"}}]'::jsonb, '{foto}')",
            stok.kasir)
    assert out == {"ok": True, "late": False}
    assert db.sql("select pos_spot_pending()", sebagai=stok.kasir) == [(None,)]
    L = j(db, "select pos_spot_list()", stok.pemilik)
    x = L[0]["results"][0]
    assert x["name"] == "SKM Tiga Sapi" and float(x["selisih"]) == -40 and L[0]["by"] == "kasir@x.id"
    assert db.sql("select sum(qty) from pos_stock_moves where ingredient_id = %d" % skm) == [("490",)]  # stok tidak dikoreksi


def test_acak_dan_hak(db, stok):
    stok.template(stok.vid, "14")
    r = j(db, "select pos_spot_request(null, 5)", stok.pemilik)
    assert len(r["names"]) == 3
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_spot_request(null, 5)", sebagai=stok.kasir)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_spot_list()", sebagai=stok.kasir)
