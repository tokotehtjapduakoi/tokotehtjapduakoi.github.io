"""Laporan harian: 7 hari vs 7 hari sebelumnya, dan kasir dengan kas kurang berulang."""
import json

import pytest

from test_pos_shift import Laci


@pytest.fixture
def laci(db):
    return Laci(db)


def lap(db, laci):
    return json.loads(db.sql("select pos_report()", sebagai=laci.pemilik)[0][0])


def test_minggu(db, laci):
    s = laci.buka(laci.a, 0)
    laci.jual(laci.a, s["id"], 20000)
    laci.jual(laci.a, s["id"], 10000)
    db.sql("begin; set local session_replication_role = replica; "
           "update pos_notas set client_at = now() - interval '9 days' where total = 10000; commit")
    w = lap(db, laci)["week"]
    assert w == {"omzet": 20000, "notas": 1, "omzet_prev": 10000, "notas_prev": 1}


def test_selisih_berulang(db, laci):
    for _ in range(3):
        laci.buka(laci.a, 10000)
        laci.tutup(laci.a, 9000, False)  # kurang 1.000
    x = lap(db, laci)["selisih_berulang"]
    assert x == [{"cashier": "a@x.id", "shifts": 3, "total": -3000}]
