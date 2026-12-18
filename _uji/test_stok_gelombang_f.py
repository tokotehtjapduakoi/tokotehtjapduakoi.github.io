"""Stok gelombang (f): laporan bahan buka = semua bahan aktif (pemilik bisa matikan), lewati dengan alasan tercatat,
Mode uji tidak menyentuh stok asli. Kru tidak menerima angka apa pun."""
import json

import pytest

from db import SqlError
from test_stok_gelombang_c import T, js


@pytest.fixture
def t(db):
    return T(db)


def daftar(t):
    return t.j("select pos_stok_buka_list()", t.kasir)


def test_semua_bahan_aktif_ikut_dan_pemilik_bisa_mematikan(t):
    aktif = int(t.db.sql("select count(*) from pos_ingredients where active")[0][0])
    L = daftar(t)
    assert len(L["items"]) == aktif > 5 and not any(k in json.dumps(L) for k in ("level", "expected", "cost"))
    jenis = [x["jenis"] for x in L["items"]]
    assert jenis == sorted(jenis, key=lambda j: {"kemasan": 0, "cadangan": 1}.get(j, 2))  # kemasan & cadangan dulu
    baru = int(t.db.sql("insert into pos_ingredients(name, unit) values ('Bahan baru', 'g') returning id")[0][0])
    assert baru in [x["id"] for x in daftar(t)["items"]]  # bahan baru otomatis ikut
    t.j(f"select pos_stok_setelan_hitung({js({'bahan': {'id': t.teh, 'kunci': False}})})", t.pemilik)
    assert t.teh not in [x["id"] for x in daftar(t)["items"]]


def test_lewati_dengan_alasan_tercatat_dan_tidak_mengubah_stok(t):
    t.db.sql(f"update pos_ingredients set kunci = (id in ({t.teh}, {t.skm}))")
    t.gerak(t.skm, 500)
    with pytest.raises(SqlError, match="alasan"):
        t.db.sql(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}, {'ingredient_id': t.skm, 'lewati': 'malas'}])})", sebagai=t.kasir)
    with pytest.raises(SqlError, match="alasan"):
        t.db.sql(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}, {'ingredient_id': t.skm, 'lewati': 'lainnya'}])})", sebagai=t.kasir)
    with pytest.raises(SqlError, match="semua bahan"):
        t.db.sql(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}])})", sebagai=t.kasir)
    r = t.j(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}, {'ingredient_id': t.skm, 'lewati': 'timbangan rusak'}])})", t.kasir)
    assert r == {"ok": True}
    assert t.sisa(t.teh) == 800 and t.sisa(t.skm) == 500  # bahan dilewati: stok tidak disentuh
    assert daftar(t)["sudah"] is True
    L = t.j("select pos_stok_lewati(14)", t.pemilik)
    assert [(x["bahan"], x["alasan"]) for x in L] == [("SKM Tiga Sapi", "timbangan rusak")]
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_lewati(14)", sebagai=t.kasir)  # daftar lewati khusus pemilik/Claude


def test_mode_uji_tidak_masuk_stok_asli(t):
    t.db.sql(f"update pos_ingredients set kunci = (id = {t.teh})")
    t.db.sql("update pos_devices set test_from = now(), test_until = now() + interval '30 minutes'")
    r = t.j(f"select pos_stok_hitung_buka({js([{'ingredient_id': t.teh, 'counted': '800'}])})", t.kasir)
    assert r == {"ok": True, "uji": True}
    assert t.sisa(t.teh) == 0
    assert t.db.sql("select count(*) from pos_stock_counts where kind = 'buka'") == [("0",)]
