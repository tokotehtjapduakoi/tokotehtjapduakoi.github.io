"""Tahap 18: batas waste wajar (bawaan 5% kuning, 8% merah) di laporan selisih stok dan laporan pemilik."""
import json
from decimal import Decimal

import pytest

from db import AKAR, Db, SqlError
from test_pos_stok import H, Stok, j
from test_pos_void import ajukan, putuskan


@pytest.fixture
def stok(db):
    return Stok(db)


def jual_dan_hitung(db, stok):
    """2 cup terjual (3 lagi dibatalkan), SKM kurang 20 g di rak."""
    stok.template(stok.vid, "14")
    skm = stok.bahan("SKM Tiga Sapi")
    db.sql(f"select pos_stock_in({skm}, 980, 27400, null, null)", sebagai=stok.pemilik)
    for b in stok.daftar():
        if b["id"] != skm:
            db.sql(f"select pos_stock_in({b['id']}, 1000, null, null, null)", sebagai=stok.pemilik)
    n = stok.jual(stok.vid, 3)
    stok.jual(stok.vid, 2)
    putuskan(db, stok, ajukan(db, stok, n["id"]), True)
    stok.hitung({"SKM Tiga Sapi": "900"})
    return skm


def test_bawaan_5_dan_8_dan_nilai_pemakaian(db, stok):
    skm = jual_dan_hitung(db, stok)
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    assert (Decimal(str(r["waste_warn"])), Decimal(str(r["waste_max"]))) == (5, 8)
    # pemakaian seharusnya = Rp dari bahan yang dihitung: tiap bahan (terjual − batal + produksi keluar) × harga per satuan
    harap = sum(max(0, -(x["jual"] + x["batal"])) * Decimal(str(x["cost_per_unit"] or 0)) for x in r["rows"] if x["counts"] > 0)
    assert r["pakai_value"] == round(harap) and r["pakai_value"] > 0
    s = next(x for x in r["rows"] if x["ingredient_id"] == skm)
    assert (s["jual"] + s["batal"], s["selisih"]) == (-60, -20)  # waste SKM = 20 / 60 = 33% -> merah di layar
    for q in ("select pos_report()", f"select pos_report_range({H}, {H})"):
        st = j(db, q, stok.pemilik)["stock"]
        assert st["pakai_value"] == r["pakai_value"] and Decimal(str(st["waste_max"])) == 8


def test_pemilik_ubah_batas_dan_dicatat(db, stok):
    assert j(db, "select pos_waste_set(4.5, 10)", stok.pemilik) == {"waste_warn": 4.5, "waste_max": 10}
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    assert (Decimal(str(r["waste_warn"])), Decimal(str(r["waste_max"]))) == (Decimal("4.5"), 10)
    assert db.sql("select count(*) from pos_audit where tbl = 'pos_settings' and action = 'batas_waste'") == [("1",)]


@pytest.mark.parametrize("warn,mx", [(0, 8), (8, 5), (5, 5), (5, 60), ("null", 8)])
def test_batas_tidak_masuk_akal_ditolak(db, stok, warn, mx):
    with pytest.raises(SqlError, match="Batas kuning"):
        db.sql(f"select pos_waste_set({warn}, {mx})", sebagai=stok.pemilik)


def test_kasir_tidak_bisa_ubah_batas(db, stok):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_waste_set(5, 8)", sebagai=stok.kasir)


def test_batal_lalu_jalankan_ulang(db, stok):
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap18.sql").read_text())
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    assert "waste_max" not in r and "pakai_value" not in r
    assert "waste_max" not in j(db, "select pos_report()", stok.pemilik)["stock"]
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())  # aman dijalankan ulang, kembali ke bawaan
    assert Decimal(str(j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)["waste_max"])) == 8
