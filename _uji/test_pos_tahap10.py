"""Tahap 10: minta foto mendadak, mode libur, kedaluwarsa bahan."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci, ditolak
from test_pos_stok import Stok


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def test_foto_mendadak(db):
    s = Stok(db)
    r = j(db, "select pos_photo_request(3)", s.pemilik)
    p = j(db, "select pos_spot_pending()", s.kasir)
    assert p["id"] == r["id"] and p["items"] is None
    foto = s.foto_baru(s.kasir, "laci")
    assert j(db, f"select pos_spot_submit({r['id']}, '[]'::jsonb, '{foto}')", s.kasir)["ok"] is True
    L = j(db, "select pos_spot_list()", s.pemilik)
    assert L[0]["photo_path"] == foto and L[0]["results"] is None


def test_mode_libur(db):
    laci = Laci(db)
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    db.sql(f"select pos_holiday_set('{hari}')", sebagai=laci.pemilik)
    ditolak(db, "select pos_shift_open('dev1', 0)", "sedang libur", laci.a)
    db.sql("select pos_holiday_set(null)", sebagai=laci.pemilik)
    assert laci.buka(laci.a, 0)["cash_start"] == 0
    ditolak(db, "select pos_holiday_set(null)", "Khusus pemilik", laci.a)


def test_kedaluwarsa(db):
    s = Stok(db)
    susu = s.bahan("Rich milk Diamond")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({susu}, 'masuk', 1000)")
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date + 2")[0][0]
    db.sql(f"select pos_expiry_set({susu}, '{hari}')", sebagai=s.pemilik)
    k = j(db, "select pos_expiry_status()", s.pemilik)
    assert [(x["name"], x["days"]) for x in k["soon"]] == [("Rich milk Diamond", 2)]
    db.sql(f"select pos_expiry_set({susu}, null)", sebagai={"role": "service_role"})
    assert j(db, "select pos_expiry_status()", s.pemilik)["soon"] == []
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_expiry_set({susu}, null)", sebagai=s.kasir)
