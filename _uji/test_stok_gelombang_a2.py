"""Stok gelombang (a2): pesanan ke pemasok -> tiba -> setujui, utang ke pemasok, retur."""
from decimal import Decimal

import pytest

from db import SqlError
from test_stok_gelombang_a import LAYANAN, Toko, baris_teh, js


@pytest.fixture
def t(db):
    return Toko(db)


def po(t, sebagai=LAYANAN, **lain):
    p = {"toko": "Toko A", "tanggal": "2026-12-14", "baris": baris_teh(t), "perkiraan_tiba": "2026-12-17", **lain}
    return t.j(f"select pos_stok_po_buat({js(p)})", sebagai)


def test_pesanan_tidak_mengubah_stok_sampai_disetujui(t):
    d = po(t)
    assert d["status"] == "dipesan" and t.sisa(t.teh) == 0
    daftar = t.j("select pos_stok_draf_list()", t.pemilik)["draf"]
    assert daftar[0]["status"] == "dipesan" and daftar[0]["perkiraan_tiba"] == "2026-12-17"
    t.db.sql(f"select pos_stok_po_tiba({d['id']})", sebagai=LAYANAN)
    with pytest.raises(SqlError, match="sudah tiba"):
        t.db.sql(f"select pos_stok_po_tiba({d['id']})", sebagai=LAYANAN)
    t.setujui(d["id"])
    assert t.sisa(t.teh) == 2000
    with pytest.raises(SqlError):
        po(t, sebagai=t.kasir)


def test_utang_dan_lunas_hanya_pemilik(t):
    d = po(t, bayar="utang", jatuh_tempo="2026-12-28")
    t.setujui(d["id"])
    u = t.j("select pos_stok_utang_list()", t.pemilik)
    assert u["total"] == 100000 and u["per_toko"] == {"Toko A": 100000} and u["baris"][0]["jatuh_tempo"] == "2026-12-28"
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_utang_list()", sebagai=t.kasir)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql(f"select pos_stok_utang_lunas({d['id']})", sebagai=LAYANAN)
    t.db.sql(f"select pos_stok_utang_lunas({d['id']})", sebagai=t.pemilik)
    assert t.j("select pos_stok_utang_list()", t.pemilik)["total"] == 0
    with pytest.raises(SqlError, match="Jatuh tempo hanya untuk utang"):
        po(t, jatuh_tempo="2026-12-28")


def test_retur_mengurangi_stok_dan_utang(t):
    d = po(t, bayar="utang")
    t.setujui(d["id"])
    cpu = t.cpu(t.teh)
    r = f"select pos_stok_retur({d['id']}, {js([{'bahan_id': t.teh, 'qty': 500}])}, 25000, 'basah kena hujan')"
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql(r, sebagai=LAYANAN)
    t.db.sql(r, sebagai=t.pemilik)
    assert t.sisa(t.teh) == 1500 and t.cpu(t.teh) == cpu
    assert t.j("select pos_stok_utang_list()", t.pemilik)["total"] == 75000
    lebih = f"select pos_stok_retur({d['id']}, {js([{'bahan_id': t.teh, 'qty': 1501}])}, 0, 'coba lebih')"
    with pytest.raises(SqlError, match="melebihi"):
        t.db.sql(lebih, sebagai=t.pemilik)
    skm = int(t.db.sql("select id from pos_ingredients where name = 'SKM Tiga Sapi'")[0][0])
    lain = f"select pos_stok_retur({d['id']}, {js([{'bahan_id': skm, 'qty': 1}])}, 0, 'bahan lain')"
    with pytest.raises(SqlError, match="tidak ada di belanja"):
        t.db.sql(lain, sebagai=t.pemilik)
    with pytest.raises(SqlError, match="Nilai retur"):
        t.db.sql(f"select pos_stok_retur({d['id']}, {js([{'bahan_id': t.teh, 'qty': 1}])}, 999999, 'kebanyakan')", sebagai=t.pemilik)


def test_retur_belum_disetujui_ditolak(t):
    d = po(t)
    with pytest.raises(SqlError, match="sudah disetujui"):
        t.db.sql(f"select pos_stok_retur({d['id']}, {js([{'bahan_id': t.teh, 'qty': 1}])}, 0, 'belum')", sebagai=t.pemilik)


def test_ubah_cara_bayar_sebelum_disetujui(t):
    d = t.draf(baris_teh(t))
    t.db.sql(f"select pos_stok_draf_bayar({d['id']}, 'utang', '2026-12-30')", sebagai=LAYANAN)
    t.setujui(d["id"])
    assert t.j("select pos_stok_utang_list()", t.pemilik)["total"] == 100000
    with pytest.raises(SqlError, match="sudah diputus"):
        t.db.sql(f"select pos_stok_draf_bayar({d['id']}, 'lunas', null)", sebagai=LAYANAN)
