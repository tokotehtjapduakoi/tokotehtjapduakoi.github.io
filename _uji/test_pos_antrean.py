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
    assert q[0]["lines"] == [{"qty": 2, "item": "Teh Tarik", "variant": "14 oz", "options": "", "note": "", "recipe": None}]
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


def test_jejak_keranjang_dan_laporan(db, toko):
    db.sql("select pos_cart_event('hapus', 'Teh Tarik 14 oz', 2, 30000, 'dev1')", sebagai=toko.kasir)
    db.sql("select pos_cart_event('kurang', 'Teh Tarik 14 oz', 1, 15000, 'dev1')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="tidak valid"):
        db.sql("select pos_cart_event('x', '', 1, 0, 'dev1')", sebagai=toko.kasir)
    r = toko.checkout(toko.payload())
    db.sql(f"select pos_queue_mark('{r['id']}', 'siap')", sebagai=toko.kasir)
    x = json.loads(db.sql("select pos_report_extra()", sebagai=toko.pemilik)[0][0])
    assert x["cart"] == [{"cashier": "kasir@x.id", "count": 2, "amount": 45000}]
    assert x["prep_avg_min"] is not None and x["outside_hours"] is None
    jam = int(db.sql("select extract(hour from now() at time zone 'Asia/Makassar')::int")[0][0])
    db.sql(f"select pos_settings_save('{{\"open_from\": {(jam + 2) % 24}, \"open_to\": {(jam + 3) % 24}}}')", sebagai=toko.pemilik)
    assert json.loads(db.sql("select pos_report_extra()", sebagai=toko.pemilik)[0][0])["outside_hours"] == 1
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_report_extra()", sebagai=toko.kasir)


def test_skema_dua_hp_dan_diskon(db, toko):
    me = json.loads(db.sql("select pos_me('dev1')", sebagai=toko.kasir)[0][0])
    import re, pathlib
    js = (pathlib.Path(__file__).resolve().parent.parent / "kasir" / "kasir.js").read_text(encoding="utf-8")
    assert me["schema"] == int(re.search(r"const SKEMA=(\d+);", js).group(1))  # aplikasi & database sepakat
    db.sql("select pos_me('dev2')", sebagai=toko.kasir)
    did = int(db.sql("select pos_discount_save('{\"name\":\"Teman\",\"kind\":\"rupiah\",\"value\":5000}')", sebagai=toko.pemilik)[0][0])
    toko.checkout(toko.payload(discount_id=did, total=25000))
    x = json.loads(db.sql("select pos_report_extra()", sebagai=toko.pemilik)[0][0])
    assert x["multi_device"] == [{"name": "kasir@x.id", "devices": 2}]
    assert x["disc_by_cashier"] == [{"cashier": "kasir@x.id", "count": 1, "amount": 5000}]
