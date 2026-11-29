"""Tanda "stok habis" di katalog: hanya bahan yang pernah dibeli/dihitung dan kini kurang dari satu porsi."""
import json

import pytest

from test_pos_stok import Stok


@pytest.fixture
def stok(db):
    return Stok(db)


def habis(db, stok):
    return json.loads(db.sql("select pos_catalog()", sebagai=stok.kasir)[0][0])["sold_out"]


def test_tanda_habis(db, stok):
    stok.template(stok.vid, "14")
    v1 = json.loads(db.sql("select pos_catalog()", sebagai=stok.kasir)[0][0])["version"]
    assert habis(db, stok) == []  # stok belum pernah dicatat: tidak ditandai
    skm = stok.bahan("SKM Tiga Sapi")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({skm}, 'masuk', 10)")  # < 30 g per porsi
    assert habis(db, stok) == [stok.vid]
    assert json.loads(db.sql("select pos_catalog()", sebagai=stok.kasir)[0][0])["version"] == v1
    stok.jual(stok.vid)  # tetap bisa dijual
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({skm}, 'masuk', 1000)")
    assert habis(db, stok) == []


def test_menu_terlaris(db, stok):
    stok.jual(stok.milo, 3, harga=18000)
    stok.jual(stok.vid, 1)
    cat = json.loads(db.sql("select pos_catalog()", sebagai=stok.kasir)[0][0])
    milo_item = int(db.sql(f"select item_id from pos_variants where id = {stok.milo}")[0][0])
    assert cat["popular"] == [milo_item, stok.item]


def test_menu_publik_tanpa_login(db, stok):
    m = json.loads(db.sql("select pos_public_menu()", sebagai={"role": "anon"})[0][0])
    nama = [i["name"] for i in m["items"]]
    assert "Teh Tarik" in nama and "Bagel" in nama
    teh = next(i for i in m["items"] if i["name"] == "Teh Tarik")
    assert {v["name"]: v["price"] for v in teh["variants"]} == {"14 oz": 15000, "22 oz": 22000}
    assert "pemilik" not in json.dumps(m) and "photo" not in json.dumps(m)
