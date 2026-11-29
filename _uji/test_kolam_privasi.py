"""Audit 29 Nov: kasir tidak bisa membaca semua kode voucher (kk_exchanges) dan semua nomor HP member (kk_members)."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko, voucher


@pytest.fixture
def toko(db):
    return Toko(db)


def test_kasir_tidak_bisa_baca_semua_member_dan_voucher(db, toko):
    kode = voucher(db)  # member 6281200000002 + voucher TK-ABCDE
    m = db.sql("select user_id from kk_members where phone = '6281200000002'")[0][0]
    member = {"sub": m, "role": "authenticated"}
    assert db.sql("select count(*) from kk_members", sebagai=toko.kasir) == [("0",)]
    assert db.sql("select count(*) from kk_exchanges", sebagai=toko.kasir) == [("0",)]
    # pemilik dan member itu sendiri tetap bisa
    assert db.sql("select count(*) from kk_members", sebagai=toko.pemilik) == [("1",)]
    assert db.sql("select code from kk_exchanges", sebagai=toko.pemilik) == [(kode,)]
    assert db.sql("select phone from kk_members", sebagai=member) == [("6281200000002",)]
    assert db.sql("select code from kk_exchanges", sebagai=member) == [(kode,)]
    # kasir tetap bisa cek satu voucher dan cari satu member dengan nomor lengkap
    assert json.loads(db.sql(f"select kk_check_voucher('{kode}')", sebagai=toko.kasir)[0][0])["code"] == kode
    r = json.loads(db.sql("select kk_member_lookup('0812-0000-0002')", sebagai=toko.kasir)[0][0])
    assert r["phone"] == "6281200000002"
    assert db.sql("select kk_member_lookup('081299999999')", sebagai=toko.kasir) == [(None,)]
    with pytest.raises(SqlError, match="Nomor HP tidak valid"):
        db.sql("select kk_member_lookup('62812')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="Khusus staf"):
        db.sql("select kk_member_lookup('081200000002')", sebagai=member)
