"""Tahap 18: waste tercatat (kasir/pemilik, foto wajib, stok ikut berkurang, tidak jadi selisih)
dan batas selisih tak terjelaskan (bawaan 3% kuning, 5% merah)."""
from decimal import Decimal

import pytest

from db import AKAR, Db, SqlError
from test_pos_stok import H, Stok, j


@pytest.fixture
def stok(db):
    s = Stok(db)
    s.template(s.vid, "14")
    for b in s.daftar():
        db.sql(f"select pos_stock_in({b['id']}, 1000, 30000, null, null)", sebagai=s.pemilik)
    return s


def harga(db, nama):
    return Decimal(db.sql(f"select coalesce(cost_per_unit, 0) from pos_ingredients where name = $n${nama}$n$")[0][0])


def waste(db, stok, variant="null", bahan="null", qty=1, alasan="tumpah", catatan="null", siapa=None, foto=None):
    siapa = siapa or stok.kasir
    foto = foto or stok.foto_baru(siapa, "waste")
    return j(db, f"select pos_waste_record({variant}, {bahan}, {qty}, '{alasan}', {catatan}, $f${foto}$f$)", siapa)


def rak_sesuai_stok(stok):
    return {b["name"]: str(stok.sisa(b["name"])) for b in stok.daftar()}


def test_waste_menu_mengurangi_stok_dan_bukan_selisih(db, stok):
    resep = stok.resep(stok.vid)
    sebelum = stok.sisa("SKM Tiga Sapi")
    r = waste(db, stok, variant=stok.vid, qty=2)
    assert r["ok"] and r["n"] == len(resep)
    assert stok.sisa("SKM Tiga Sapi") == sebelum - 2 * resep["SKM Tiga Sapi"]
    assert "value" not in r  # kasir tidak menerima nilai rupiah
    nilai = round(sum(2 * q * harga(db, n) for n, q in resep.items()))
    assert nilai > 0
    stok.hitung(rak_sesuai_stok(stok))  # rak = stok setelah waste: tidak ada bahan hilang
    rep = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    s = next(x for x in rep["rows"] if x["name"] == "SKM Tiga Sapi")
    assert (Decimal(str(s["waste"])), s["selisih"]) == (-2 * resep["SKM Tiga Sapi"], 0)
    assert rep["waste_value"] == nilai and rep["selisih_minus"] == 0
    assert rep["waste_by_reason"] == [{"reason": "tumpah", "n": 1, "value": nilai}]
    assert [(x["n"], x["top_reason"]) for x in rep["waste_by_cashier"]] == [(1, "tumpah")]
    assert rep["waste_list"][0]["note"].startswith("Teh Tarik 14 oz × 2") and len(rep["waste_list"][0]["items"]) == len(resep)
    assert j(db, "select pos_report()", stok.pemilik)["stock"]["waste_value"] == nilai


def test_selisih_tak_terjelaskan_setelah_waste_dan_batas_bawaan(db, stok):
    skm = stok.bahan("SKM Tiga Sapi")
    for _ in range(4):
        stok.jual(stok.vid, 1)  # 4 cup × 30 g SKM = 120 g pemakaian
    waste(db, stok, bahan=skm, qty=10, alasan="basi")  # 10 g tercatat
    rak = rak_sesuai_stok(stok)
    rak["SKM Tiga Sapi"] = str(stok.sisa("SKM Tiga Sapi") - 6)  # 6 g hilang tanpa catatan = 5% dari 120
    stok.hitung(rak)
    rep = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    s = next(x for x in rep["rows"] if x["ingredient_id"] == skm)
    assert (s["jual"], s["waste"], s["selisih"]) == (-120, -10, -6)
    assert (Decimal(str(rep["selisih_warn"])), Decimal(str(rep["selisih_max"]))) == (3, 5)
    c = harga(db, "SKM Tiga Sapi")
    assert rep["selisih_minus"] == round(-6 * c) and rep["waste_value"] == round(10 * c)
    assert rep["pakai_hitung_value"] >= round(120 * c)


def test_kasir_dan_pemilik_tanpa_shift(db, stok):
    skm = stok.bahan("SKM Tiga Sapi")
    db.sql("update pos_shifts set closed_at = now(), handover = false where closed_at is null")
    with pytest.raises(SqlError, match="Buka shift dulu"):
        waste(db, stok, bahan=skm)
    assert waste(db, stok, bahan=skm, alasan="tester", siapa=stok.pemilik)["ok"]  # pemilik boleh tanpa shift


@pytest.mark.parametrize("ubah,pesan", [
    ({"variant": "null", "bahan": "null"}, "Pilih satu"),
    ({"alasan": "hilang"}, "Pilih alasan"),
    ({"alasan": "lainnya"}, "Tulis alasannya"),
    ({"qty": 0}, "Jumlah tidak valid"),
    ({"qty": "1.5"}, "Jumlah gelas"),
    ({"qty": 51}, "Jumlah gelas"),
])
def test_isian_salah_ditolak(db, stok, ubah, pesan):
    isi = {"variant": stok.vid} | ubah
    with pytest.raises(SqlError, match=pesan):
        waste(db, stok, **isi)


def test_foto_wajib_dan_tidak_boleh_dipakai_ulang(db, stok):
    with pytest.raises(SqlError, match="Foto bukti tidak ditemukan"):
        waste(db, stok, variant=stok.vid, foto="bukan/ada.jpg")
    foto = stok.foto_baru(stok.kasir, "waste")
    waste(db, stok, variant=stok.vid, foto=foto)
    with pytest.raises(SqlError, match="Foto bukti sudah dipakai"):
        waste(db, stok, variant=stok.vid, foto=foto)


def test_menu_tanpa_resep_ditolak(db, stok):
    with pytest.raises(SqlError, match="belum punya resep"):
        waste(db, stok, variant=stok.bagel)


def test_pemilik_ubah_batas_selisih(db, stok):
    assert j(db, "select pos_selisih_batas_set(2.5, 6)", stok.pemilik) == {"selisih_warn": 2.5, "selisih_max": 6}
    rep = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    assert (Decimal(str(rep["selisih_warn"])), Decimal(str(rep["selisih_max"]))) == (Decimal("2.5"), 6)
    assert db.sql("select count(*) from pos_audit where tbl = 'pos_settings' and action = 'batas_selisih'") == [("1",)]
    for w, m in ((0, 5), (5, 3), (5, 5), (5, 60)):
        with pytest.raises(SqlError, match="Batas kuning"):
            db.sql(f"select pos_selisih_batas_set({w}, {m})", sebagai=stok.pemilik)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_selisih_batas_set(3, 5)", sebagai=stok.kasir)


def test_batal_lalu_jalankan_ulang(db, stok):
    waste(db, stok, variant=stok.vid, qty=1)
    sisa = stok.sisa("SKM Tiga Sapi")
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap18.sql").read_text())
    assert stok.sisa("SKM Tiga Sapi") == sisa  # waste jadi koreksi, stok tidak berubah
    assert db.sql("select count(*) from pos_stock_moves where kind = 'koreksi' and note like 'waste tumpah%'")[0][0] != "0"
    r = j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)
    assert "selisih_max" not in r and "waste_value" not in r
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())  # aman dijalankan ulang
    assert Decimal(str(j(db, f"select pos_stock_report({H}, {H})", stok.pemilik)["selisih_max"])) == 5


def test_rupiah_waste_hanya_untuk_pemilik(db, stok):
    assert waste(db, stok, variant=stok.vid, qty=1, siapa=stok.pemilik)["value"] > 0
    assert "value" not in waste(db, stok, variant=stok.vid, qty=1)
