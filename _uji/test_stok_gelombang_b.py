"""Stok gelombang (b): gudang + pindah, hitung karavan tanpa gudang, jenis barang, daftar belanja per toko, riwayat harga."""
from decimal import Decimal

import pytest

from db import SqlError
from test_stok_gelombang_a import LAYANAN, Toko, baris_teh, js


@pytest.fixture
def t(db):
    return Toko(db)


def lokasi(t, ing):
    return next(x for x in t.j("select pos_stok_lokasi()", t.pemilik) if x["id"] == ing)


def test_pindah_gudang_dan_hitung_karavan(t):
    t.setujui(t.draf(baris_teh(t))["id"])  # 2.000 g masuk karavan
    t.j(f"select pos_stok_pindah({t.teh}, 1500, 'karavan', 'gudang')", LAYANAN)
    l = lokasi(t, t.teh)
    assert (Decimal(str(l["karavan"])), Decimal(str(l["gudang"]))) == (500, 1500) and t.sisa(t.teh) == 2000
    with pytest.raises(SqlError, match="hanya"):
        t.db.sql(f"select pos_stok_pindah({t.teh}, 600, 'karavan', 'gudang')", sebagai=LAYANAN)
    with pytest.raises(SqlError):
        t.db.sql(f"select pos_stok_pindah({t.teh}, 1, 'gudang', 'karavan')", sebagai=t.kasir)
    # kru menghitung rak karavan 480 g: selisih -20 terhadap karavan, gudang tidak ikut
    hasil = t.j(f"select pos__stock_count_apply(null, {js([{'ingredient_id': t.teh, 'counted': '480'}])}, array[{t.teh}]::bigint[], 'app', null)", None)
    assert Decimal(str(hasil[0]["expected"])) == 500 and Decimal(str(hasil[0]["selisih"])) == -20
    assert t.sisa(t.teh) == 1980
    t.j(f"select pos_stok_hitung_gudang({js([{'ingredient_id': t.teh, 'counted': '1400'}])})", t.pemilik)
    assert Decimal(str(lokasi(t, t.teh)["gudang"])) == 1400 and t.sisa(t.teh) == 1880


def test_jenis_barang_hanya_pemilik(t):
    t.db.sql(f"select pos_stok_jenis_set({t.teh}, 'hadiah', true)", sebagai=t.pemilik)
    l = lokasi(t, t.teh)
    assert (l["jenis"], l["etalase"]) == ("hadiah", True)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql(f"select pos_stok_jenis_set({t.teh}, 'bahan', false)", sebagai=LAYANAN)
    with pytest.raises(SqlError, match="Jenis"):
        t.db.sql(f"select pos_stok_jenis_set({t.teh}, 'mainan', false)", sebagai=t.pemilik)


def test_daftar_belanja_per_toko_dan_pesanan_dikurangkan(t):
    t.db.sql(f"update pos_ingredients set min_qty = 1000, supplier_name = 'Toko A', buy_unit = 'kg', buy_qty = 1000 where id = {t.teh}")
    b = t.j("select pos_stok_belanja()", LAYANAN)
    teh = next(x for g in b for x in g["barang"] if x["id"] == t.teh)
    assert next(g for g in b if any(x["id"] == t.teh for x in g["barang"]))["toko"] == "Toko A"
    assert teh["beli"] == 2 and teh["kemasan"] == "kg"  # sampai 2× minimum = 2.000 g = 2 kg
    p = {"toko": "Toko A", "tanggal": "2026-12-14", "baris": baris_teh(t, jumlah_kemasan=1)}
    t.j(f"select pos_stok_po_buat({js(p)})", LAYANAN)
    teh = next(x for g in t.j("select pos_stok_belanja()", LAYANAN) for x in g["barang"] if x["id"] == t.teh)
    assert teh["beli"] == 1 and Decimal(str(teh["dipesan"])) == 1000
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_belanja()", sebagai=t.kasir)


def test_riwayat_harga_per_toko(t):
    t.setujui(t.draf(baris_teh(t))["id"])
    t.setujui(t.draf(baris_teh(t, harga_total=110000), toko="Toko B", tanggal="2026-12-15")["id"])
    r = t.j(f"select pos_stok_harga_riwayat({t.teh})", LAYANAN)
    assert [(x["toko"], Decimal(str(x["per_satuan"]))) for x in r] == [("Toko B", Decimal("55")), ("Toko A", Decimal("50"))]
    with pytest.raises(SqlError):
        t.db.sql(f"select pos_stok_harga_riwayat({t.teh})", sebagai=t.kasir)


def test_biaya_promo_hanya_pemilik(t):
    assert t.j("select pos_stok_biaya_promo('2026-12-01', '2026-12-31')", t.pemilik) == {"porsi": 0, "nilai": 0}
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql("select pos_stok_biaya_promo('2026-12-01', '2026-12-31')", sebagai=LAYANAN)
