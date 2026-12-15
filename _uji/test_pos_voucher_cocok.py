"""Tahap 23: voucher TK- harus cocok dengan barang di baris pertama; voucher Upgrade hanya menggratiskan selisih SIZE L - SIZE M."""
import pytest

from db import SqlError
from test_pos_promo import stok, voucher  # noqa: F401  (fixture)
from test_pos_stok import j, kode_acak


def varian(db, item, nama, harga, kategori="Minuman"):
    i = db.sql(f"select id from pos_items where name = $n${item}$n$")
    if not i:
        i = db.sql(f"insert into pos_items(name, category, sort, active) values ($n${item}$n$, '{kategori}', 50, true) returning id")
    return int(db.sql(f"insert into pos_variants(item_id, name, price, active) values ({i[0][0]}, '{nama}', {harga}, true) returning id")[0][0])


def roti(db):
    return int(db.sql("select v.id from pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Roti (hadiah)' and v.name = 'Beef'")[0][0])


def jual(stok, lines, total, kode):
    return stok.checkout(stok.payload(lines=lines, total=total, cash_received=total, code=kode_acak(), voucher_code=kode))


def test_voucher_roti_dan_booth_tidak_bisa_menggratiskan_teh(db, stok):
    k = voucher(db, stok, "Roti beef/ayam gratis · kartu pertama")
    with pytest.raises(SqlError, match="untuk roti"):
        jual(stok, [{"variant_id": stok.vid, "qty": 1}], 0, k)
    n = jual(stok, [{"variant_id": roti(db), "qty": 1}, {"variant_id": stok.vid, "qty": 1}], 15000, k)
    assert n["total"] == 15000
    b = voucher(db, stok, "Struk Kenangan (photo receipt) gratis · ajak Budi")
    with pytest.raises(SqlError, match="Struk Kenangan"):
        jual(stok, [{"variant_id": stok.vid, "qty": 1}], 0, b)


def test_voucher_minuman_tidak_untuk_size_l(db, stok):
    m = varian(db, "Milo uji", "SIZE M", 18000)
    l = varian(db, "Milo uji", "SIZE L", 23000)
    k = voucher(db, stok, "1 minuman SIZE M gratis", kind="hadiah")
    with pytest.raises(SqlError, match="1 minuman SIZE M"):
        jual(stok, [{"variant_id": l, "qty": 1}], 0, k)
    assert jual(stok, [{"variant_id": m, "qty": 1}], 0, k)["total"] == 0


def test_voucher_upgrade_hanya_selisih(db, stok):
    m = varian(db, "Matcha uji", "SIZE M", 18000)
    l = varian(db, "Matcha uji", "SIZE L", 23000)
    k = voucher(db, stok, "Upgrade ke SIZE L", kind="hadiah")
    with pytest.raises(SqlError, match="SIZE L paling dulu"):
        jual(stok, [{"variant_id": m, "qty": 1}], 18000, k)
    n = jual(stok, [{"variant_id": l, "qty": 1}], 18000, k)
    assert n["total"] == 18000
    baris = db.sql(f"select variant_name, price, free from pos_nota_lines where nota_id = '{n['id']}'")
    assert baris == [("SIZE L (upgrade voucher)", "18000", "f")]


def test_voucher_lain_tetap_bebas(db, stok):
    k = voucher(db, stok, "Paket Teman Tarik", kind="hadiah")
    assert jual(stok, [{"variant_id": stok.vid, "qty": 2}], 15000, k)["total"] == 15000


def test_roti_hadiah_tidak_bisa_dijual_tanpa_voucher(db, stok):
    with pytest.raises(SqlError, match="hanya untuk voucher"):
        stok.checkout(stok.payload(lines=[{"variant_id": roti(db), "qty": 1}], total=15000, cash_received=15000, code=kode_acak()))
