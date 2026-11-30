"""Shift latihan: selisih kas hasil coba-coba pemilik tidak dihitung di laporan."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci
from test_pos_tutup_paksa import laporan, paksa


def test_tandai_latihan(db):
    laci = Laci(db)
    s = laci.buka(laci.a, 100000)
    laci.jual(laci.a, s["id"], 15000)
    paksa(db, laci.pemilik, s["id"])
    laci.terima(laci.b, 0)  # uang laci diambil saat mencoba: selisih -115000
    x = laporan(db, laci.pemilik)["shifts"][0]
    assert x["selisih"] == -115000 and x["practice"] is False and x["id"] == s["id"]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql(f"select pos_shift_practice({s['id']}, true)", sebagai=laci.a)
    db.sql(f"select pos_shift_practice({s['id']}, true)", sebagai=laci.pemilik)
    lap = laporan(db, laci.pemilik)
    assert lap["shifts"][0]["selisih"] is None and lap["shifts"][0]["practice"] is True
    # nota shift latihan dibatalkan (void beralasan 'Shift latihan'), tidak masuk omzet
    assert db.sql("select n.status, q.reason, q.approved from pos_notas n join pos_void_requests q on q.nota_id = n.id") == [("batal", "Shift latihan", "t")]
    assert lap["omzet"] == 0
    db.sql(f"select pos_shift_practice({s['id']}, false)", sebagai=laci.pemilik)
    # satu arah: nota tetap latihan; seharusnya = modal 100000, hitungan 0
    assert laporan(db, laci.pemilik)["shifts"][0]["selisih"] == -100000
    assert db.sql("select status from pos_notas") == [("batal",)]
    (s2,) = db.sql("select id from pos_shifts where closed_at is null")[0]  # shift penerima (b) masih berjalan
    with pytest.raises(SqlError, match="masih berjalan"):
        db.sql(f"select pos_shift_practice({s2}, true)", sebagai=laci.pemilik)
    with pytest.raises(SqlError, match="Shift tidak ada"):
        db.sql("select pos_shift_practice(999999, true)", sebagai=laci.pemilik)
