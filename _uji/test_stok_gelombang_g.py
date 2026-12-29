"""Stok gelombang (g): satu sakelar pemilik untuk laporan bahan saat buka. Mati = daftar kru kosong, jadi Jual langsung terbuka."""
import pytest

from db import SqlError
from test_stok_gelombang_c import T, js
from test_stok_gelombang_f import daftar


@pytest.fixture
def t(db):
    return T(db)


def setel(t, p, siapa=None):
    return t.j(f"select pos_stok_setelan_hitung({js(p)})", siapa or t.pemilik)


def test_sakelar_laporan_buka(t):
    assert setel(t, {})["laporan_buka"] is True and daftar(t)["items"]  # bawaan: tetap wajib seperti sekarang
    assert setel(t, {"laporan_buka": False})["laporan_buka"] is False
    assert daftar(t)["items"] == []
    # HP kru yang daftarnya sudah terbuka sebelum dimatikan tetap bisa mengirim, tidak tertahan
    t.db.sql(f"update pos_ingredients set kunci = (id = {t.teh})")
    assert t.j(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}])})", t.kasir) == {"ok": True}
    # centang per bahan tidak ikut hilang
    assert setel(t, {"laporan_buka": True})["laporan_buka"] is True
    assert [x["id"] for x in daftar(t)["items"]] == [t.teh]


def test_sakelar_hanya_pemilik_dan_isian_sah(t):
    for siapa in (t.kasir, {**t.pemilik, "aal": "aal1"}):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            setel(t, {"laporan_buka": False}, siapa)
    with pytest.raises(SqlError, match="nyala atau mati"):
        setel(t, {"laporan_buka": None})
    assert setel(t, {})["laporan_buka"] is True
