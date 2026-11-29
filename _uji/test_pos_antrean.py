"""Antrean pesanan: nota Lunas masuk antrean dengan nama di gelas; SIAP / DIAMBIL / kembalikan; semua staf bisa lihat."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def antre(db, siapa):
    return json.loads(db.sql("select pos_queue()", sebagai=siapa)[0][0])


def test_antrean(db, toko):
    r = toko.checkout(toko.payload(customer_name="  Budi   Santoso "))
    lain = db.user("lain@x.id", peran="kasir")  # kasir lain tanpa shift (HP pembuat minuman)
    q = antre(db, lain)
    assert [(o["no"], o["name"], o["state"]) for o in q] == [(r["no"], "Budi Santoso", "antre")]
    assert q[0]["lines"] == [{"qty": 2, "item": "Teh Tarik", "variant": "14 oz", "options": "", "note": ""}]
    db.sql(f"select pos_queue_mark('{r['id']}', 'siap')", sebagai=lain)
    assert antre(db, toko.kasir)[0]["state"] == "siap"
    db.sql(f"select pos_queue_mark('{r['id']}', 'antre')", sebagai=lain)
    assert antre(db, toko.kasir)[0]["state"] == "antre"
    db.sql(f"select pos_queue_mark('{r['id']}', 'diambil')", sebagai=toko.kasir)
    assert antre(db, toko.kasir) == []
    with pytest.raises(SqlError, match="tidak valid"):
        db.sql(f"select pos_queue_mark('{r['id']}', 'x')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="permission denied"):  # anon tidak punya hak fungsi sama sekali
        db.sql("select pos_queue()", sebagai={"role": "anon"})


def test_nama_panjang_dipotong(db, toko):
    toko.checkout(toko.payload(customer_name="x" * 50))
    assert db.sql("select customer_name from pos_notas") == [("x" * 30,)]
