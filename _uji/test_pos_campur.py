"""Bayar campur: sebagian tunai + sisanya QRIS/transfer. Bagian tunai masuk hitungan laci dan laporan Tunai."""
import json

import pytest

from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def test_campur_qris_dan_tunai(db, toko):
    r = toko.checkout(toko.payload(method_id=toko.qris, cash_received=None, cash_part=10000))
    assert r["cash_part"] == 10000 and r["total"] == 30000 and r["change"] is None
    sid = db.sql("select id from pos_shifts where closed_at is null")[0][0]
    assert db.sql(f"select pos_shift_expected({sid})") == [("10000",)]
    lap = json.loads(db.sql("select pos_report()", sebagai=toko.pemilik)[0][0])
    per = {m["name"]: m["total"] for m in lap["by_method"]}
    tunai = db.sql("select name from pos_pay_methods where kind='tunai' order by sort, id limit 1")[0][0]
    qris = db.sql(f"select name from pos_pay_methods where id={toko.qris}")[0][0]
    assert per == {tunai: 10000, qris: 20000} and lap["omzet"] == 30000


def test_campur_validasi(db, toko):
    toko.ditolak(toko.payload(cash_part=5000), "pilih QRIS atau transfer")  # metode tunai
    toko.ditolak(toko.payload(method_id=toko.qris, cash_received=None, cash_part=30000), "lebih kecil dari total")
    toko.ditolak(toko.payload(method_id=toko.qris, cash_received=None, cash_part=-1), "tidak valid")
    # tanpa campur tetap seperti biasa
    r = toko.checkout(toko.payload(method_id=toko.qris, cash_received=None))
    assert r["cash_part"] == 0
