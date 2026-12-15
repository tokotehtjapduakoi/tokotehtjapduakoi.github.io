"""pos_stok_untuk_kasir: menu menipis (< ambang porsi) + takaran resep untuk layar kasir; tanpa rupiah, khusus staf."""
import json

import pytest

from db import SqlError
from test_stok_gelombang_c import T


@pytest.fixture
def t(db):
    return T(db)  # resep Teh Tarik 14 oz: Teh daun 5 g, SKM 30 g; stok awal 0


def k(t):
    return json.loads(t.db.sql("select pos_stok_untuk_kasir()", sebagai=t.kasir)[0][0])


def test_menipis_dan_resep(t):
    r = k(t)
    assert r["threshold"] == 5 and t.vid in r["low_stock"]
    assert {x["name"] for x in r["recipes"][str(t.vid)]} == {"Teh daun", "SKM Tiga Sapi"}
    teks = json.dumps(r)
    for kata in ("cost", "harga", "value", "level", "lvl"):
        assert kata not in teks
    t.gerak(t.teh, 50)    # 10 porsi
    t.gerak(t.skm, 300)   # 10 porsi
    assert t.vid not in k(t)["low_stock"]
    t.db.sql("select pos_stok_porsi_menipis_set(20)", sebagai=t.pemilik)
    assert t.vid in k(t)["low_stock"] and k(t)["threshold"] == 20


def test_hak_akses(t):
    with pytest.raises(SqlError):
        t.db.sql("select pos_stok_untuk_kasir()", sebagai={"role": "anon"})
    with pytest.raises(SqlError, match="Khusus pemilik"):
        t.db.sql("select pos_stok_porsi_menipis_set(3)", sebagai=t.kasir)
