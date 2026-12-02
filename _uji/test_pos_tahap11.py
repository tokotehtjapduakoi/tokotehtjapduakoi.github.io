"""Tahap 11: pesan dari meja (tanpa login), absen jauh dari caravan, rapor 7 hari."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko
from test_pos_shift import Laci

ANON = {"role": "anon"}


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def test_pesan_dari_meja(db):
    t = Toko(db)
    menu = j(db, "select pos_public_order_menu()", ANON)
    vid = menu[0]["variants"][0]["id"]
    hp = "'hp-uji-0123456789ab'"
    r = j(db, f"select pos_preorder_create('[{{\"variant_id\": {vid}, \"qty\": 2}}]', 'Rina', '3', {hp}, gen_random_uuid()::text)", ANON)
    assert len(r["code"]) == 4 and r["total"] == 30000
    with pytest.raises(SqlError, match="tidak valid"):
        db.sql(f"select pos_preorder_create('[{{\"variant_id\": 999999, \"qty\": 1}}]', 'Rina', '', {hp}, gen_random_uuid()::text)", sebagai=ANON)
    with pytest.raises(SqlError, match="1 sampai 10"):
        db.sql(f"select pos_preorder_create('[]', 'Rina', '', {hp}, gen_random_uuid()::text)", sebagai=ANON)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select pos_preorder_list(2)", sebagai=ANON)
    db.sql(f"select pos_preorder_paid('{r['code']}', {hp})", sebagai=ANON)
    L = j(db, "select pos_preorder_list(2)", t.kasir)
    assert [(p["name"], p["lines"]) for p in L] == [("Rina", [{"variant_id": vid, "qty": 2}])]
    assert j(db, f"select pos_preorder_take({L[0]['id']}, 2)", t.kasir)["name"] == "Rina"
    with pytest.raises(SqlError, match="sudah diterima"):
        db.sql(f"select pos_preorder_take({L[0]['id']}, 2)", sebagai=t.kasir)
    # sudah diterima tapi belum ada nota: tetap tampil sebagai "diterima tapi belum lunas" (taken_at terisi)
    assert [bool(p["taken_at"]) for p in j(db, "select pos_preorder_list(2)", t.kasir)] == [True]


def test_absen_jauh_dan_rapor(db):
    laci = Laci(db)
    db.sql("select pos_site_set(-0.5, 117.15, 200)", sebagai=laci.pemilik)
    for lat, nama in ((-0.5, "dekat"), (-0.6, "jauh")):  # 0,1 derajat ≈ 11 km
        f = laci.foto(laci.a, nama)
        kind = "masuk" if nama == "dekat" else "pulang"
        db.sql(f"select pos_attend('{kind}', '{f}', {lat}, 117.15, 'dev1')", sebagai=laci.a)
    assert db.sql("select kind, far from pos_attendance order by id") == [("masuk", "f"), ("pulang", "t")]
    r = j(db, "select pos_weekly_report()", laci.pemilik)
    a = next(x for x in r if x["name"] == "a@x.id")
    assert a["far"] == 1
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_weekly_report()", sebagai=laci.a)
