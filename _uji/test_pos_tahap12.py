"""Tahap 12: target omzet per hari dalam seminggu, pemasok bahan di daftar belanja."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci
from test_pos_stok import Stok


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def test_target_per_hari(db):
    laci = Laci(db)
    dow = int(db.sql("select extract(isodow from (now() at time zone 'Asia/Makassar')::date)::int")[0][0])
    t = [None] * 7
    t[dow - 1] = 200000
    arr = "array[" + ",".join("null" if x is None else str(x) for x in t) + "]::int[]"
    db.sql("select pos_settings_save('{\"daily_target\": 100000}')", sebagai=laci.pemilik)
    db.sql(f"select pos_weekday_targets_set({arr})", sebagai=laci.pemilik)
    s = laci.buka(laci.a, 0)
    laci.jual(laci.a, s["id"], 50000)
    assert j(db, "select pos_me('dev1')", laci.a)["target_pct"] is None  # 16 Des: tidak dikirim ke kasir
    assert j(db, "select pos_report()", laci.pemilik)["target"] == 200000
    db.sql("select pos_weekday_targets_set(null)", sebagai=laci.pemilik)
    assert j(db, "select pos_report()", laci.pemilik)["target"] == 100000
    with pytest.raises(SqlError, match="7 target"):
        db.sql("select pos_weekday_targets_set(array[1,2]::int[])", sebagai=laci.pemilik)


def test_pemasok(db):
    s = Stok(db)
    skm = s.bahan("SKM Tiga Sapi")
    db.sql(f"select pos_supplier_set({skm}, 'Toko Sinar', '0812-3456-7890')", sebagai=s.pemilik)
    db.sql(f"update pos_ingredients set min_qty = 500 where id = {skm}")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({skm}, 'masuk', 100)")
    b = {x["name"]: x for x in j(db, "select pos_report()", s.pemilik)["shopping"]}
    assert b["SKM Tiga Sapi"]["supplier"] == "Toko Sinar" and b["SKM Tiga Sapi"]["supplier_wa"] == "6281234567890"
    with pytest.raises(SqlError, match="tidak valid"):
        db.sql(f"select pos_supplier_set({skm}, 'X', '123')", sebagai=s.pemilik)
