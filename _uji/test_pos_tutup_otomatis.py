"""Tutup shift otomatis: shift yang masih terbuka melewati jam tutup otomatis ditutup seperti tutup paksa."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci


@pytest.fixture
def laci(db):
    return Laci(db)


def me(db, siapa):
    return json.loads(db.sql("select pos_me('dev1')", sebagai=siapa)[0][0])


def test_shift_lama_ditutup_otomatis(db, laci):
    s = laci.buka(laci.a, 50000)
    db.sql(f"update pos_shifts set opened_at = now() - interval '2 days' where id = {s['id']}")
    assert me(db, laci.a)["shift"] is not None  # mati (bawaan uji)
    db.sql("select pos_settings_save('{\"auto_close_hour\": 3}')", sebagai=laci.pemilik)
    m = me(db, laci.a)
    assert m["shift"] is None and m["forced_close"]["reason"] == "Otomatis: shift masih terbuka jam 03.00"
    assert m["handover_waiting"]["forced"] is True
    assert db.sql("select action from pos_audit where tbl = 'pos_shifts'") == [("tutup_otomatis",)]
    # laci dihitung kasir berikutnya (boleh kasir yang sama)
    r = laci.terima(laci.a, 50000)
    assert r["forced"] is True and r["cocok"] is True


def test_shift_baru_tidak_ditutup(db, laci):
    db.sql("select pos_settings_save('{\"auto_close_hour\": 3}')", sebagai=laci.pemilik)
    laci.buka(laci.a, 0)
    assert me(db, laci.a)["shift"] is not None


def test_pengaturan_hanya_pemilik(db, laci):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_settings_save('{\"auto_close_hour\": 3}')", sebagai=laci.a)
    with pytest.raises(SqlError, match="0 sampai 23"):
        db.sql("select pos_settings_save('{\"auto_close_hour\": 24}')", sebagai=laci.pemilik)
    r = json.loads(db.sql("select pos_settings_save('{\"auto_close_hour\": null}')", sebagai=laci.pemilik)[0][0])
    assert r["auto_close_hour"] is None
