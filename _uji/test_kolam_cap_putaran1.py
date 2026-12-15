"""Kartu Tjap putaran pertama (kolam/cap-putaran1.sql): hadiah tambahan di cap 6, 8, 10 HANYA di kartu pertama, sekali per member."""
from test_kolam_cap import cap, klaim, nota


def nyalakan(db):
    db.sql("update kk_program set value = 1 where key = 'cap1_aktif'")


def voucher(db, m):
    return [r[0] for r in db.sql(f"select item from kk_exchanges where member_id = '{m['sub']}' and kind = 'bonus' order by id")]


def besok(db, m):
    db.sql(f"update kk_cap_log set hari = hari - 1 where member_id = '{m['sub']}'")


def test_kunjungan_pertama_sesudah_daftar_dapat_es_teh(db):
    nyalakan(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    c = cap(db, m)
    assert [(x["cap"], x["sudah"]) for x in c["putaran1"]] == [(6, False), (8, False), (10, False)]
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert voucher(db, m) == ["Es teh gratis · kartu pertama"]
    assert cap(db, m)["putaran1"][0]["sudah"] is True


def test_cap_8_struk_dan_cap_10_teh_tarik_plus_roti(db):
    nyalakan(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    db.sql(f"update kk_members set cap = 7 where user_id = '{m['sub']}'")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert voucher(db, m) == ["Struk Kenangan (photo receipt) gratis · kartu pertama"]
    besok(db, m)
    db.sql(f"update kk_members set cap = 9 where user_id = '{m['sub']}'")
    nota(db, kasir, 1)
    klaim(db, m, 1)
    assert voucher(db, m)[1:] == ["Teh Tarik Tjap Dua Koi SIZE M gratis · kartu cap", "Roti beef/ayam gratis · kartu pertama"]
    c = cap(db, m)
    assert (c["cap"], c["kartu"], c["awal"], "putaran1" in c) == (3, 1, 3, False)   # kartu kedua mulai 3 cap


def test_kartu_kedua_tanpa_hadiah_tambahan(db):
    nyalakan(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    db.sql(f"update kk_members set cap = 5, cap_kartu = 1 where user_id = '{m['sub']}'")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert voucher(db, m) == []


def test_hadiah_hanya_sekali_walau_cap_turun_lalu_naik_lagi(db):
    nyalakan(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    db.sql("update kk_receipts set voided_at = now() where nota = 'POS-0'")   # cap 6 -> 5, voucher tetap
    assert cap(db, m)["cap"] == 5
    nota(db, kasir, 1)
    klaim(db, m, 1)                                                           # cap 6 lagi
    assert voucher(db, m) == ["Es teh gratis · kartu pertama"]


def test_dimatikan_pemilik(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert voucher(db, m) == []
    assert "putaran1" not in cap(db, m)


def test_member_tidak_bisa_memberi_hadiah_sendiri(db):
    import pytest
    from db import SqlError
    nyalakan(db)
    m = db.member("6281200000001")
    with pytest.raises(SqlError):
        db.sql(f"select kk__cap1_hadiah('{m['sub']}', 6)", sebagai=m)
    with pytest.raises(SqlError):
        db.sql(f"insert into kk_cap1_log(member_id, tahap, voucher) values ('{m['sub']}', 6, 'X')", sebagai=m)


def test_kartu_ketiga_mulai_dari_nol(db):
    nyalakan(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    m = db.member("6281200000001")
    db.sql(f"update kk_members set cap = 9, cap_kartu = 1 where user_id = '{m['sub']}'")
    nota(db, kasir, 0)
    klaim(db, m, 0)
    c = cap(db, m)
    assert (c["cap"], c["kartu"], c["awal"]) == (0, 2, 0)
    assert voucher(db, m) == ["Teh Tarik Tjap Dua Koi SIZE M gratis · kartu cap"]


def test_member_ajakan_teman_cap6_dapat_struk_kenangan(db):
    nyalakan(db)
    kasir = db.user("kasir@x.id", peran="kasir")
    teman = db.member("6281200000002")
    m = db.member("6281200000001")
    db.sql(f"update kk_members set referred_by = '{teman['sub']}', ref_done_at = now() where user_id = '{m['sub']}'")
    assert cap(db, m)["putaran1"][0]["hadiah"] == "Struk Kenangan (photo receipt) gratis"
    nota(db, kasir, 0)
    klaim(db, m, 0)
    assert voucher(db, m) == ["Struk Kenangan (photo receipt) gratis · kartu pertama"]
