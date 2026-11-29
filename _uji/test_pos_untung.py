"""HPP, margin, saran harga, dan untung per menu (pemilik / kunci service)."""
import json
import math
from decimal import Decimal

import pytest

from db import SqlError
from test_pos_stok import Stok


@pytest.fixture
def stok(db):
    return Stok(db)


def test_hpp_dan_untung(db, stok):
    stok.template(stok.vid, "14")
    hpp = Decimal(db.sql(f"select sum(r.qty * g.cost_per_unit) from pos_recipes r join pos_ingredients g "
                         f"on g.id = r.ingredient_id where r.variant_id = {stok.vid}")[0][0])
    stok.jual(stok.vid, 2)
    rows = {x["variant_id"]: x for x in json.loads(db.sql("select pos_menu_margin(30)", sebagai=stok.pemilik)[0][0])}
    x = rows[stok.vid]
    assert x["has_recipe"] is True and x["hpp"] == round(hpp) and x["sold"] == 2 and x["omzet"] == 30000
    assert x["untung"] == round(30000 - 2 * hpp)
    assert x["saran_harga"] == math.ceil(hpp / Decimal("0.35") / 1000) * 1000
    assert rows[stok.bagel]["has_recipe"] is False and rows[stok.bagel]["untung"] is None
    assert json.loads(db.sql("select pos_menu_margin()", sebagai={"role": "service_role"})[0][0])


def test_hanya_pemilik(db, stok):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_menu_margin(30)", sebagai=stok.kasir)
    with pytest.raises(SqlError, match="1 sampai 366"):
        db.sql("select pos_menu_margin(0)", sebagai=stok.pemilik)


def test_jam_ramai(db, stok):
    stok.jual(stok.vid, 1)
    stok.jual(stok.vid, 1)
    lap = json.loads(db.sql("select pos_report()", sebagai=stok.pemilik)[0][0])
    jam = int(db.sql("select extract(hour from now() at time zone 'Asia/Makassar')::int")[0][0])
    assert lap["by_hour"] == [{"hour": jam, "count": 2, "total": 30000}]


def test_stok_menipis_di_laporan(db, stok):
    skm = stok.bahan("SKM Tiga Sapi")
    db.sql(f"update pos_ingredients set min_qty = 500 where id = {skm}")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({skm}, 'masuk', 200)")
    lap = json.loads(db.sql("select pos_report()", sebagai=stok.pemilik)[0][0])
    assert [x["name"] for x in lap["low_stock"]] == ["SKM Tiga Sapi"]


def test_prediksi_dan_belanja(db, stok):
    stok.template(stok.vid, "14")
    skm = stok.bahan("SKM Tiga Sapi")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty, at) values ({skm}, 'masuk', 100, now() - interval '1 day')")
    db.sql(f"update pos_ingredients set min_qty = 50 where id = {skm}")
    stok.jual(stok.vid, 2)  # 60 g SKM keluar -> 40 g sisa (di bawah batas 50)
    lap = json.loads(db.sql("select pos_report()", sebagai=stok.pemilik)[0][0])
    b = {x["name"]: x for x in lap["shopping"]}
    assert "SKM Tiga Sapi" in b and b["SKM Tiga Sapi"]["buy"] >= 1 and b["SKM Tiga Sapi"]["buy_unit"] == "kaleng"
    assert lap["db_mb"] > 0
    # minggu lalu hari yang sama dengan besok ada penjualan -> ada perkiraan
    db.sql("begin; set local session_replication_role = replica; "
           "update pos_notas set client_at = now() - interval '6 days'; commit")
    assert json.loads(db.sql("select pos_report()", sebagai=stok.pemilik)[0][0])["forecast"] == 30000
