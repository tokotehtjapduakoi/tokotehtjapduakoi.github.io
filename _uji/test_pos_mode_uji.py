"""Mode uji: nota latihan (status 'uji') tidak masuk omzet, kas, stok, atau kartu Kolam Koi."""
import json
import re

import pytest

from test_pos_checkout import Toko


@pytest.fixture
def toko(db):
    return Toko(db)


def uji(db, toko, menit=120):
    return json.loads(db.sql(f"select pos_test_mode('dev1', {menit})", sebagai=toko.pemilik)[0][0])


def test_tanpa_mode_uji_ditolak(db, toko):
    toko.ditolak(toko.payload(test=True), "Mode uji sudah berakhir")


def test_hanya_pemilik_dan_batas(db, toko):
    from db import SqlError
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_test_mode('dev1', 60)", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="0 sampai 240"):
        db.sql("select pos_test_mode('dev1', 241)", sebagai=toko.pemilik)
    with pytest.raises(SqlError, match="Perangkat tidak ada"):
        db.sql("select pos_test_mode('devX', 60)", sebagai=toko.pemilik)


def test_nota_uji_tidak_dihitung(db, toko):
    r0 = uji(db, toko)
    assert r0["test_until"]
    me = json.loads(db.sql("select pos_me('dev1')", sebagai=toko.kasir)[0][0])
    assert me["test_until"] is not None
    r = toko.checkout(toko.payload(test=True))
    assert re.match(r"^U\d{6}-[0-9A-F]{6}$", r["no"]) and r["code_status"] == "tidak_ada"
    assert db.sql("select status from pos_notas") == [("uji",)]
    assert db.sql("select count(*) from kk_receipts") == [("0",)]
    assert db.sql("select count(*) from pos_stock_moves") == [("0",)]
    assert db.sql("select count(*) from pos_counters") == [("0",)]  # urutan nota asli tidak loncat
    sid = db.sql("select id from pos_shifts where closed_at is null")[0][0]
    assert db.sql(f"select pos_shift_expected({sid})") == [("0",)]  # uang uji tidak masuk hitungan laci
    lap = json.loads(db.sql("select pos_report()", sebagai=toko.pemilik)[0][0])
    assert lap["test_notas"] == {"count": 1, "total": 30000}
    # nota asli setelahnya tetap K...-001
    uji(db, toko, 0)
    assert json.loads(db.sql("select pos_me('dev1')", sebagai=toko.kasir)[0][0])["test_until"] is None
    r2 = toko.checkout(toko.payload(code="ABCDE23457"))
    assert re.match(r"^K\d{6}-001$", r2["no"])
    toko.ditolak(toko.payload(test=True), "Mode uji sudah berakhir")
    assert db.sql("select action from pos_audit where tbl='pos_devices' and action like 'uji%' order by id") == [
        ("uji_nyala",), ("uji_mati",)]


def test_nota_uji_tanpa_voucher_dan_tanpa_batal(db, toko):
    uji(db, toko)
    toko.ditolak(toko.payload(test=True, voucher_code="TK-ABC"), "Voucher tidak bisa dipakai di mode uji")
    r = toko.checkout(toko.payload(test=True))
    from db import SqlError
    with pytest.raises(SqlError, match="Nota uji tidak perlu dibatalkan"):
        db.sql(f"select pos_void_request('{r['id']}', 'salah ketik menu')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="Nota terkunci"):
        db.sql(f"update pos_notas set status = 'lunas' where id = '{r['id']}'")
