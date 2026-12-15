"""Gacha per Rp10.000 (kolam/gacha-per10rb.sql): tiap Rp10.000 = 1 tarikan, +1 tiap kelipatan Rp100.000, maks 33; peluang & jaminan dari kk_program."""
from test_kolam_cap import klaim, nota


def aturan_baru(db):
    db.sql("update kk_program set value = case key when 'gacha_ur_permil' then 10 when 'gacha_sr_permil' then 60 "
           "when 'gacha_pity_sr' then 25 else 100 end "
           "where key in ('gacha_ur_permil','gacha_sr_permil','gacha_pity_sr','gacha_pity_ur')")
    db.sql("select kk__susun_tiers()")


def tarikan(db, total):
    r = db.sql(f"select pulls from kk_tiers where min_total <= {total} order by min_total desc limit 1")
    return int(r[0][0]) if r else 0


def test_tiap_10rb_satu_tarikan_bonus_100rb_maks_33(db):
    aturan_baru(db)
    hasil = {t: tarikan(db, t) for t in (9000, 10000, 19999, 45000, 99000, 100000, 120000, 200000, 300000, 500000)}
    assert hasil == {9000: 0, 10000: 1, 19999: 1, 45000: 4, 99000: 9, 100000: 11, 120000: 13, 200000: 22, 300000: 33, 500000: 33}


def test_klaim_nota_memakai_aturan_baru(db):
    aturan_baru(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0, total=100000)
    assert klaim(db, m, 0) == "ok"
    assert db.sql(f"select count(*) from kk_pulls where member_id = '{m['sub']}'") == [("11",)]


def test_jaminan_dan_peluang_dibaca_dari_program(db):
    aturan_baru(db)
    db.sql("update kk_program set value = 0 where key in ('gacha_ur_permil','gacha_sr_permil')")
    db.sql("update kk_program set value = 3 where key = 'gacha_pity_sr'")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0, total=60000)   # 6 tarikan
    klaim(db, m, 0)
    tier = [r[0] for r in db.sql(f"select tier from kk_pulls where member_id = '{m['sub']}' order by id")]
    assert tier == ["R", "R", "SR", "R", "R", "SR"]


def test_peluang_ur_penuh(db):
    aturan_baru(db)
    db.sql("update kk_program set value = 1000 where key = 'gacha_ur_permil'")
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0, total=30000)
    klaim(db, m, 0)
    assert db.sql(f"select distinct tier from kk_pulls where member_id = '{m['sub']}'") == [("UR",)]


def test_member_tidak_bisa_menyusun_tarikan(db):
    import pytest
    from db import SqlError
    m = db.member("6281200000001")
    with pytest.raises(SqlError):
        db.sql("select kk__susun_tiers()", sebagai=m)
    try:
        db.sql("update kk_program set value = 1000 where key = 'gacha_ur_permil'", sebagai=m)
    except SqlError:
        pass
    assert db.sql("select value from kk_program where key = 'gacha_ur_permil'") == [("30",)]


def test_nota_10rb_dapat_tarikan_tapi_tidak_dapat_cap(db):
    aturan_baru(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0, total=15000)
    assert klaim(db, m, 0) == "ok"
    assert db.sql(f"select count(*) from kk_pulls where member_id = '{m['sub']}'") == [("1",)]
    assert db.sql(f"select cap from kk_members where user_id = '{m['sub']}'") == [("5",)]
