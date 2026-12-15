"""Stok gelombang (e): acara luar, batch kedaluwarsa, perkiraan, peringatan harga & margin, nilai stok, uji resep,
tren waste, rekap belanja, faktor akhir pekan. Rupiah hanya pemilik."""
from decimal import Decimal

import pytest

from db import SqlError
from test_stok_gelombang_a import LAYANAN, Toko, baris_teh, js


@pytest.fixture
def t(db):
    return Toko(db)


def test_acara_luar_pindah_dan_kembali(t):
    t.setujui(t.draf(baris_teh(t))["id"])
    r = t.j(f"select pos_stok_pindah({t.teh}, 300, 'karavan', 'acara')", LAYANAN)
    assert Decimal(str(r["acara"])) == 300 and Decimal(str(r["karavan"])) == 1700
    r = t.j(f"select pos_stok_pindah({t.teh}, 100, 'acara', 'karavan')", LAYANAN)
    assert Decimal(str(r["acara"])) == 200 and t.sisa(t.teh) == 2000


def test_batch_kedaluwarsa_fifo(t):
    b1 = t.db.sql(f"select pos_stok_batch_tambah({t.teh}, 500, current_date - 3, current_date + 1, 'konsentrat pagi')", sebagai=LAYANAN)[0][0]
    t.db.sql(f"select pos_stok_batch_tambah({t.teh}, 500, current_date, current_date + 5, null)", sebagai=LAYANAN)
    L = t.j("select pos_stok_batch_list()", t.pemilik)
    assert [x["segera"] for x in L] == [True, False] and str(L[0]["id"]) == b1
    t.db.sql(f"select pos_stok_batch_habis({b1})", sebagai=t.pemilik)
    assert len(t.j("select pos_stok_batch_list()", t.pemilik)) == 1
    with pytest.raises(SqlError, match="Tanggal"):
        t.db.sql(f"select pos_stok_batch_tambah({t.teh}, 1, current_date, current_date - 1, null)", sebagai=LAYANAN)
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_batch_list()", sebagai=t.kasir)


def test_perkiraan_dan_uji_resep(t):
    t.setujui(t.draf(baris_teh(t))["id"])
    t.db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty, at) values ({t.teh}, 'jual', -140, now() - interval '1 day')")
    p = next(x for x in t.j("select pos_stok_perkiraan()", LAYANAN) if x["id"] == t.teh)
    assert Decimal(str(p["per_hari"])) == 10 and Decimal(str(p["butuh_7_hari"])) == 70
    t.j(f"select pos_stok_uji({js([{'ingredient_id': t.teh, 'qty': '50'}])}, 'teh tarik pandan')", t.pemilik)
    assert t.sisa(t.teh) == 2000 - 140 - 50
    tren = t.j("select pos_stok_tren_waste(3)", t.pemilik)
    assert tren[-1]["uji"] == round(50 * 54)
    with pytest.raises(SqlError, match="resep yang diuji"):
        t.j(f"select pos_stok_uji({js([{'ingredient_id': t.teh, 'qty': '1'}])}, '')", t.pemilik)


def test_peringatan_harga_naik_dan_margin(t):
    t.setujui(t.draf(baris_teh(t))["id"])                                   # 50/g
    t.setujui(t.draf(baris_teh(t, harga_total=120000), tanggal="2026-12-15")["id"])  # 60/g = +20%
    w = t.j("select pos_stok_peringatan_harga()", t.pemilik)
    naik = next(x for x in w["harga_naik"] if x["id"] == t.teh)
    assert Decimal(str(naik["naik_persen"])) == 20
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql("select pos_stok_peringatan_harga()", sebagai=LAYANAN)


def test_nilai_stok_dan_rekap_belanja_hanya_pemilik(t):
    t.setujui(t.draf(baris_teh(t))["id"])
    n = t.j("select pos_stok_nilai()", t.pemilik)
    assert n["per_tempat"]["karavan"] == 108000 and n["total"] >= 108000
    r = t.j("select pos_stok_rekap_belanja('2026-12-01')", t.pemilik)
    assert r["per_toko"] == {"Toko A": 100000} and r["per_jenis"] == {"bahan": 100000}
    for q in ("select pos_stok_nilai()", "select pos_stok_rekap_belanja('2026-12-01')"):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            t.db.sql(q, sebagai=t.kasir)


def test_faktor_akhir_pekan(t):
    assert t.db.sql("select pos_stok_faktor_set(1.5)", sebagai=t.pemilik) == [("1.50",)]
    assert t.db.sql("select pos_stok_faktor()", sebagai=LAYANAN) == [("1.50",)]
    with pytest.raises(SqlError, match="Faktor"):
        t.db.sql("select pos_stok_faktor_set(5)", sebagai=t.pemilik)
    t.db.sql(f"update pos_ingredients set min_qty = 1000 where id = {t.teh}")
    hari = int(t.db.sql("select extract(dow from now() at time zone 'Asia/Makassar')")[0][0])
    teh = next(x for g in t.j("select pos_stok_belanja()", LAYANAN) for x in g["barang"] if x["id"] == t.teh)
    assert teh["beli"] == (3 if hari in (4, 5, 6) else 2)  # kemasan kg (1.000 g): 2× minimum, × 1,5 Kamis–Sabtu


def test_kru_besok_beli_hanya_nama(t):
    t.db.sql(f"update pos_ingredients set min_qty = 1000 where id = {t.teh}")
    assert "Teh daun" in t.j("select pos_stok_besok_beli()", t.kasir)
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_besok_beli()", sebagai={"role": "anon"})
