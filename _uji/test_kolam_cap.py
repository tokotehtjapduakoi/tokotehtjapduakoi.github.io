"""Kartu Tjap Kunjungan (kolam/cap.sql): 5 cap awal, 1 cap/hari dari nota >= Rp20.000, 10 cap = voucher + kartu baru dari 0."""
import json

KODE = ["ABCDE23456", "FGHJK23456", "MNPQR23456"]


def nota(db, kasir, i, total=45000):
    db.sql("insert into kk_receipts(nota, total, created_by, code_hash, expires_at) values ("
           f"'POS-{i}', {total}, '{kasir['sub']}', encode(extensions.digest('{KODE[i]}','sha256'),'hex'), now() + interval '2 hours')")


def klaim(db, m, i):
    return db.sql(f"select kk_claim_code('{KODE[i]}')->>'status'", sebagai=m)[0][0]


def cap(db, m):
    return json.loads(db.sql("select kk_cap_saya()", sebagai=m)[0][0])


def test_member_baru_mulai_5_cap(db):
    m = db.member("6281200000001")
    c = cap(db, m)
    assert (c["cap"], c["target"], c["kartu"], c["hari_ini"], c["aktif"]) == (5, 10, 0, False, True)


def test_satu_cap_per_hari_dan_gacha_tetap_jalan(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0)
    nota(db, kasir, 1)
    assert klaim(db, m, 0) == "ok"
    assert klaim(db, m, 1) == "ok"  # nota kedua hari ini: tarikan tetap, cap tidak
    c = cap(db, m)
    assert (c["cap"], c["hari_ini"]) == (6, True)
    assert db.sql(f"select count(*) from kk_pulls where member_id = '{m['sub']}'") == [("4",)]  # 2 + 2 tarikan


def test_nota_kecil_tidak_dapat_cap(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0, total=15000)
    klaim(db, m, 0)
    assert cap(db, m)["cap"] == 5


def test_penuh_jadi_voucher_lalu_kartu_baru_dari_nol(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    db.sql(f"update kk_members set cap = 9 where user_id = '{m['sub']}'")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    c = cap(db, m)
    assert (c["cap"], c["kartu"]) == (0, 1)
    assert db.sql(f"select kind, item from kk_exchanges where member_id = '{m['sub']}'") == \
        [("bonus", "Teh Tarik Tjap Dua Koi SIZE M gratis · kartu cap")]
    # besok: cap berikutnya masuk kartu baru
    db.sql(f"update kk_cap_log set hari = hari - 1 where member_id = '{m['sub']}'")
    nota(db, kasir, 1)
    klaim(db, m, 1)
    assert cap(db, m)["cap"] == 1


def test_nota_divoid_cap_dicabut(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert cap(db, m)["cap"] == 6
    db.sql("update kk_receipts set voided_at = now() where nota = 'POS-0'")
    c = cap(db, m)
    assert (c["cap"], c["hari_ini"]) == (5, False)


def test_dimatikan_pemilik_tidak_memberi(db):
    db.sql("update kk_program set value = 0 where key = 'cap_aktif'")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert cap(db, m)["cap"] == 5


def test_member_tidak_bisa_menulis_cap_sendiri(db):
    m = db.member("6281200000001")
    import pytest
    from db import SqlError
    with pytest.raises(SqlError):
        db.sql(f"insert into kk_cap_log(member_id, hari, nota) values ('{m['sub']}', current_date, 'X')", sebagai=m)
    with pytest.raises(SqlError):
        db.sql("select kk__cap_klaim()", sebagai=m)


def test_kelas_baru_tidak_menyembunyikan_cap():
    """25 Des: aturan .baru milik label gacha pernah membuat cap baru tak terlihat (opacity 0)."""
    import pathlib
    import re
    css = (pathlib.Path(__file__).parents[1] / "kolam" / "kolam.css").read_text(encoding="utf-8")
    assert not re.search(r"(^|[,}])\s*\.baru\s*[{,]", css, re.M)
