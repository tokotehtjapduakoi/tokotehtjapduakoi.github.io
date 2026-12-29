"""Stok gelombang (g): tiga sakelar pemilik untuk laporan bahan kru: buka, tengah shift, tutup."""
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
    admin = {**t.db.user("admin-g@x.id", peran="admin"), "aal": "aal2"}
    with pytest.raises(SqlError, match="Khusus pemilik"):
        setel(t, {"laporan_buka": False}, admin)
    with pytest.raises(SqlError, match="nyala atau mati"):
        setel(t, {"laporan_buka": None})
    assert setel(t, {})["laporan_buka"] is True


def test_sakelar_tengah_shift(t):
    t.db.sql("delete from pos_spot_checks")
    t.db.sql(f"update pos_shifts set opened_at = now() - interval '5 hours' where id = {t.shift}")
    setel(t, {"laporan_tengah": False})
    assert t.db.sql("select pos_stok_tengah()", sebagai=t.kasir)[0][0] in (None, "")
    assert t.db.sql("select count(*) from pos_spot_checks") == [("0",)]
    setel(t, {"laporan_tengah": True})
    assert t.j("select pos_stok_tengah()", t.kasir)["items"]


def test_sakelar_tutup_toko(t):
    wajib = lambda: t.db.sql("select pos__stock_required()")[0][0]
    awal = wajib()
    assert setel(t, {"laporan_tutup": False})["laporan_buka"] is True  # sakelar lain tidak ikut berubah
    assert wajib() != awal
    setel(t, {"laporan_tutup": True})
    assert wajib() == awal
