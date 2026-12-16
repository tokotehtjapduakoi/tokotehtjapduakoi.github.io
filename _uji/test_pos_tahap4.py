"""Tahap 4: target omzet, batas laci, catatan hari, log masuk, pajak & laba kasar di laporan rentang."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci


@pytest.fixture
def laci(db):
    return Laci(db)


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def atur(db, laci, **p):
    return j(db, f"select pos_settings_save('{json.dumps(p)}')", laci.pemilik)


def test_target_dan_batas_laci(db, laci):
    atur(db, laci, daily_target=100000, drawer_limit=50000)
    s = laci.buka(laci.a, 40000)
    laci.jual(laci.a, s["id"], 25000)
    assert j(db, "select pos_me('dev1')", laci.a)["target_pct"] is None  # 16 Des: tidak dikirim ke kasir
    lap = j(db, "select pos_report()", laci.pemilik)
    assert lap["target"] == 100000 and lap["drawer_over"] == 65000
    atur(db, laci, daily_target=None, drawer_limit=None)
    assert j(db, "select pos_me('dev1')", laci.a)["target_pct"] is None
    assert j(db, "select pos_report()", laci.pemilik)["drawer_over"] is None
    with pytest.raises(SqlError, match="harus angka"):
        atur(db, laci, daily_target=-5)


def test_catatan_hari_dan_log_masuk(db, laci):
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    db.sql(f"select pos_day_note_save('{hari}', 'Hujan sore')", sebagai=laci.pemilik)
    assert j(db, "select pos_report()", laci.pemilik)["day_note"] == "Hujan sore"
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_day_note_save('{hari}', 'x')", sebagai=laci.a)
    db.sql(f"select pos_day_note_save('{hari}', '')", sebagai=laci.pemilik)
    assert j(db, "select pos_report()", laci.pemilik)["day_note"] is None
    j(db, "select pos_me('dev1')", laci.a)
    j(db, "select pos_me('dev1')", laci.a)  # sekali per hari
    log = j(db, "select pos_login_log()", laci.pemilik)
    assert [(x["name"], x["device"]) for x in log] == [("a@x.id", "HP Kasir")]


def test_rentang_pajak_laba(db, laci):
    s = laci.buka(laci.a, 0)
    laci.jual(laci.a, s["id"], 200000)
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    r = j(db, f"select pos_report_range('{hari}', '{hari}')", laci.pemilik)
    assert r["pajak_umkm"] == 1000 and r["hpp_total"] == 0 and r["pengeluaran"] == 0
