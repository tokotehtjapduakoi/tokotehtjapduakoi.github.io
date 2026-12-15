"""Keuangan gelombang (d) + saran 47 (kolam/keuangan-d.sql): cocok uang masuk, analisa, simulasi harga."""
import json

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko

HARI = "(now() at time zone 'Asia/Makassar')::date"
FUNGSI = ["keu_cocok_hari()", "keu_cocok_catat(current_date, 'tunai', 1)", "keu_analisa()", "keu_simulasi()",
          "keu_perkiraan_set(false)"]


def j(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


@pytest.fixture
def toko(db):
    return Toko(db)


def test_hanya_pemilik(db, toko):
    admin = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['booth','cek'] where user_id = '{admin['sub']}'")
    for siapa in (toko.kasir, admin, {**toko.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        for f in FUNGSI:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {f}", sebagai=siapa)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select * from keu_cocok", sebagai=toko.kasir)


def test_cocok_uang_masuk_hari_ini(db, toko):
    p = toko.pemilik
    toko.checkout(toko.payload())                                                   # tunai 30.000
    toko.checkout(toko.payload(code="AAAAA55555", method_id=toko.qris, cash_received=None))  # QRIS 30.000
    r = j(db, f"keu_cocok_hari({HARI})", p)
    k = {b["metode"]: b for b in r["baris"]}
    assert k["tunai"]["kasir"] == 30000 and k["qris"]["kasir"] == 30000 and k["qris"]["masuk"] is None
    r = j(db, f"keu_cocok_catat({HARI}, 'qris', 29800, 'cair Midtrans')", p)
    k = {b["metode"]: b for b in r["baris"]}
    assert k["qris"]["selisih"] == -200
    r = j(db, f"keu_cocok_catat({HARI}, 'qris', 30000)", p)       # ulang = ganti
    assert {b["metode"]: b for b in r["baris"]}["qris"]["selisih"] == 0
    with pytest.raises(SqlError, match="Tanggal tidak sah"):
        db.sql(f"select keu_cocok_catat({HARI} + 1, 'qris', 1)", sebagai=p)


def test_analisa_dan_simulasi(db, toko):
    p = toko.pemilik
    toko.checkout(toko.payload())
    a = j(db, "keu_analisa(30)", p)
    assert a["omzet"] == 30000 and a["per_jam"][0]["omzet"] == 30000
    assert a["perkiraan"]["kurang_data"] is True and a["hari_data"] == 1
    with pytest.raises(SqlError, match="7 sampai 180"):
        db.sql("select keu_analisa(3)", sebagai=p)
    sim = j(db, f"keu_simulasi({toko.vid}, 18000, 10)", p)
    assert sim[0]["harga"] == 15000 and sim[0]["harga_baru"] == 18000 and sim[0]["terjual_30"] == 2
    assert sim[0]["untung_bulan_baru"] == round(2 * (18000 - sim[0]["hpp"] * 1.1))
    j(db, "keu_perkiraan_set(false)", p)
    assert j(db, "keu_analisa(30)", p)["perkiraan"] is None
