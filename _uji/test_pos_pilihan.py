"""Pilihan pesanan (less sugar, extra shot): harga dari server, satu per grup, stok bahan extra ikut keluar."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    t = Toko(db)
    item = db.sql(f"select item_id from pos_variants where id = {t.vid}")[0][0]
    t.item = int(item)
    db.sql(f"select pos_item_save('{{\"id\":{item},\"has_options\":true}}')", sebagai=t.pemilik)
    t.opsi = {n: int(i) for i, n in db.sql("select id, name from pos_options")}
    return t


def test_pilihan_awal_dan_katalog(db, toko):
    assert set(toko.opsi) == {"Less sugar", "Tanpa gula", "Less ice", "Tanpa es", "Extra shot"}
    cat = json.loads(db.sql("select pos_catalog()", sebagai=toko.kasir)[0][0])
    assert cat["items"][0]["has_options"] is True
    assert [o["name"] for o in cat["options"]] == ["Less sugar", "Tanpa gula", "Less ice", "Tanpa es", "Extra shot"]


def test_harga_pilihan_dari_server(db, toko):
    o = toko.opsi
    p = toko.payload(lines=[{"variant_id": toko.vid, "qty": 2, "options": [o["Extra shot"], o["Less sugar"]]}],
                     total=36000, cash_received=50000)
    r = toko.checkout(p)
    assert r["total"] == 36000
    assert db.sql("select price, options from pos_nota_lines") == [("18000", "Less sugar, Extra shot")]
    # total salah (tanpa harga extra) ditolak
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": [o["Extra shot"]]}],
                              total=15000, code="ABCDE23457"), "Harga berubah")


def test_satu_per_grup_dan_validasi(db, toko):
    o = toko.opsi
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": [o["Less sugar"], o["Tanpa gula"]]}],
                              total=15000), "satu saja per grup")
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": [o["Less ice"], o["Less ice"]]}],
                              total=15000), "tidak valid")
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": ["1"]}], total=15000), "tidak valid")
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": [99999]}], total=15000),
                 "sudah tidak ada")
    db.sql(f"select pos_option_save('{{\"id\":{o['Less ice']},\"active\":false}}')", sebagai=toko.pemilik)
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": [o["Less ice"]]}], total=15000),
                 "sudah tidak ada")
    db.sql(f"select pos_item_save('{{\"id\":{toko.item},\"has_options\":false}}')", sebagai=toko.pemilik)
    toko.ditolak(toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "options": [o["Tanpa es"]]}], total=15000),
                 "tanpa pilihan pesanan")
    # tanpa pilihan tetap bisa
    assert toko.checkout(toko.payload())["total"] == 30000


def test_extra_memotong_stok(db, toko):
    teh = int(db.sql("select id from pos_ingredients where name = 'Konsentrat teh'")[0][0])
    db.sql(f"select pos_option_save('{{\"id\":{toko.opsi['Extra shot']},\"ingredient_id\":{teh},\"ingredient_qty\":30}}')",
           sebagai=toko.pemilik)
    toko.checkout(toko.payload(lines=[{"variant_id": toko.vid, "qty": 2, "options": [toko.opsi["Extra shot"]]}],
                               total=36000))
    assert db.sql(f"select kind, qty from pos_stock_moves where ingredient_id = {teh}") == [("jual", "-60")]


def test_pilihan_hanya_pemilik_dan_validasi(db, toko):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_option_save('{\"grp\":\"Topping\",\"name\":\"Boba\"}')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="sudah ada"):
        db.sql("select pos_option_save('{\"grp\":\"Gula\",\"name\":\"Less sugar\"}')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="harus angka"):
        db.sql("select pos_option_save('{\"grp\":\"Topping\",\"name\":\"Boba\",\"price\":\"-1\"}')", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="jumlah bahan"):
        db.sql("select pos_option_save('{\"grp\":\"Topping\",\"name\":\"Boba\",\"ingredient_id\":1}')", sebagai=toko.pemilik)
    oid = int(db.sql("select pos_option_save('{\"grp\":\"Topping\",\"name\":\"Boba\",\"price\":4000,\"single\":false}')",
                     sebagai=toko.pemilik)[0][0])
    assert db.sql(f"select price, single, active from pos_options where id = {oid}") == [("4000", "f", "t")]
    assert db.sql("select action from pos_audit where tbl = 'pos_options'") == [("tambah",)]


def test_catatan_per_item(db, toko):
    p = toko.payload(lines=[{"variant_id": toko.vid, "qty": 1, "note": "  Budi   (meja 3) "},
                            {"variant_id": toko.vid, "qty": 1, "note": "x" * 70}], total=30000)
    toko.checkout(p)
    assert db.sql("select note from pos_nota_lines order by id") == [("Budi (meja 3)",), ("x" * 60,)]
    assert db.sql("select price from pos_nota_lines order by id") == [("15000",), ("15000",)]
