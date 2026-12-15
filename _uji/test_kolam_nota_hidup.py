"""Nota hidup + langganan notif (kolam/nota-hidup.sql): status pesanan sendiri, lewat kode, langganan push per member."""
import json
import uuid

import pytest

from db import SqlError

KODE = "ABCDE23456"


def nota(db, m=None, phone=None, jam_lalu=0, kode=None):
    pos = str(uuid.uuid4())
    hash_ = f"encode(extensions.digest('{kode}','sha256'),'hex')" if kode else "null"
    db.sql("alter table pos_order_states drop constraint if exists pos_order_states_nota_id_fkey")  # uji tanpa membuat nota POS lengkap
    db.sql("insert into kk_receipts(nota, total, code_hash, pos_nota_id, bound_phone, claimed_by, created_at) values ("
           f"'POS-{pos[:6]}', 25000, {hash_}, '{pos}', "
           f"{repr(phone) if phone else 'null'}, {repr(m['sub']) if m else 'null'}, now() - interval '{jam_lalu} hours')")
    return pos


def siap(db, pos, state="siap"):
    db.sql(f"insert into pos_order_states(nota_id, state) values ('{pos}', '{state}') on conflict (nota_id) do update set state = excluded.state")


def test_pesanan_saya_dari_nomor_terikat_dan_klaim(db):
    m, lain = db.member("6281700000001"), db.member("6281700000002")
    a = nota(db, phone="6281700000001")
    nota(db, m=lain)
    nota(db, phone="6281700000001", jam_lalu=5)  # lewat 4 jam
    L = json.loads(db.sql("select kk_pesanan_saya()", sebagai=m)[0][0])
    assert [x["state"] for x in L] == ["antre"]
    siap(db, a)
    assert json.loads(db.sql("select kk_pesanan_saya()", sebagai=m)[0][0])[0]["state"] == "siap"


def test_status_lewat_kode_untuk_yang_login_saja(db):
    pos = nota(db, kode=KODE)
    siap(db, pos, "diambil")
    m = db.member("6281700000003")
    assert json.loads(db.sql("select kk_nota_status('abcde-23456')", sebagai=m)[0][0]) == {"state": "diambil"}
    assert db.sql("select kk_nota_status('ZZZZZ99999')", sebagai=m) == [(None,)]
    with pytest.raises(SqlError):
        db.sql("select kk_nota_status('abcde-23456')", sebagai={"role": "anon"})


def test_langganan_milik_sendiri_dan_tujuan_hanya_service_role(db):
    m, lain = db.member("6281700000001"), db.member("6281700000002")
    db.sql("select kk_push_simpan('https://push.contoh/a', 'k1', 'a1')", sebagai=m)
    db.sql("select kk_push_hapus('https://push.contoh/a')", sebagai=lain)  # bukan miliknya: tidak terhapus
    assert db.sql("select count(*) from kk_push_langganan") == [("1",)]
    with pytest.raises(SqlError):
        db.sql("select * from kk_push_langganan", sebagai=m)
    pos = nota(db, phone="6281700000001")
    with pytest.raises(SqlError):
        db.sql(f"select kk_push_tujuan('{pos}')", sebagai=m)
    (t,) = json.loads(db.sql(f"select kk_push_tujuan('{pos}')", sebagai={"role": "service_role"})[0][0])
    assert t["endpoint"] == "https://push.contoh/a"
    with pytest.raises(SqlError):
        db.sql("select kk_push_simpan('http://tidak-aman/a', 'k', 'a')", sebagai=m)
