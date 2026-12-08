"""Hadiah ulang tahun v2 (kolam/ultah.sql): tahun opsional, jendela H-7..H+6, upsize, label ULTAH, daftar pemilik."""
import json

import pytest

from db import AKAR, Db, SqlError, aal2

HARI = "(now() at time zone 'Asia/Makassar')::date"


def member_siap(db, phone="6281300000001", geser=0, trx=1, umur=60):
    """Member lama yang sudah belanja; ulang tahun = hari ini + geser hari (tanpa tahun)."""
    m = db.member(phone)
    db.sql(f"update kk_members set trx = {trx}, created_at = now() - interval '{umur} days' where user_id = '{m['sub']}'")
    d = db.sql(f"select extract(day from {HARI} + {geser})::int, extract(month from {HARI} + {geser})::int")[0]
    db.sql(f"select kk_ultah_set({d[0]}, {d[1]})", sebagai=m)
    return m


def nyalakan(db, tarikan=1, upsize=1):
    db.sql(f"update kk_program set value = {tarikan} where key = 'ultah_tarikan'")
    db.sql(f"update kk_program set value = {upsize} where key = 'ultah_upsize'")


def ultah(db, m):
    return json.loads(db.sql("select kk_ultah()", sebagai=m)[0][0])


def test_tahun_opsional_dan_sekali_isi(db):
    m = member_siap(db)
    assert db.sql(f"select birthday_tahun from kk_members where user_id = '{m['sub']}'") == [("f",)]
    with pytest.raises(SqlError, match="sudah diisi"):
        db.sql("select kk_ultah_set(1, 1, 1995)", sebagai=m)
    m2 = db.member("6281300000002")
    with pytest.raises(SqlError, match="tidak valid"):
        db.sql("select kk_ultah_set(31, 2)", sebagai=m2)
    db.sql("select kk_ultah_set(29, 2)", sebagai=m2)  # 29 Feb boleh


@pytest.mark.parametrize("geser,boleh", [(7, True), (0, True), (-6, True), (8, False), (-7, False)])
def test_jendela_h_min_7_sampai_h_plus_6(db, geser, boleh):
    m = member_siap(db, geser=geser)
    nyalakan(db)
    assert ultah(db, m)["can_claim"] is boleh


def test_pergantian_tahun(db):
    assert db.sql("select kk__ultah_hari('2000-01-03', '2026-12-28')") == [("2027-01-03",)]
    assert db.sql("select kk__ultah_hari('2000-12-30', '2027-01-04')") == [("2026-12-30",)]
    assert db.sql("select kk__ultah_hari('2000-02-29', '2027-02-20')") == [("2027-02-28",)]


def test_klaim_tarikan_upsize_sekali_dan_label(db):
    m = member_siap(db, geser=3)
    nyalakan(db, tarikan=1, upsize=1)
    assert db.sql("select kk_ultah_claim()", sebagai=m) == [("1",)]
    assert db.sql(f"select item from kk_exchanges where member_id = '{m['sub']}' and kind = 'bonus'") == [("Upsize 14 oz jadi 22 oz · hadiah ulang tahun",)]
    with pytest.raises(SqlError, match="sudah diambil"):
        db.sql("select kk_ultah_claim()", sebagai=m)
    db.sql("select kk_pull_bonus()", sebagai=m)
    assert db.sql("select nota from kk_pulls") == [("ULTAH",)]
    assert ultah(db, m)["claimed_this_year"] is True


def test_mati_dan_anti_curang(db):
    m = member_siap(db)
    with pytest.raises(SqlError, match="belum aktif"):
        db.sql("select kk_ultah_claim()", sebagai=m)
    nyalakan(db)
    baru = member_siap(db, "6281300000003", umur=5)
    with pytest.raises(SqlError, match="30 hari"):
        db.sql("select kk_ultah_claim()", sebagai=baru)
    assert ultah(db, baru)["syarat"] is False


def test_sambutan_dan_ultah_label_terpisah(db):
    db.sql("update kk_program set value = 20991231 where key = 'sambutan_sampai'")
    m = member_siap(db)
    nyalakan(db, tarikan=2, upsize=0)
    db.sql("select kk_ultah_claim()", sebagai=m)
    for _ in range(3):
        db.sql("select kk_pull_bonus()", sebagai=m)
    assert db.sql("select nota from kk_pulls order by id") == [("SAMBUTAN",), ("ULTAH",), ("ULTAH",)]


def test_daftar_ultah_minggu_khusus_pemilik(db):
    bos = aal2(db.user("bos@x.id", peran="pemilik"))
    kasir = aal2(db.user("kasir@x.id", peran="kasir"))
    member_siap(db, geser=2)
    member_siap(db, "6281300000009", geser=40)
    r = json.loads(db.sql("select kk_ultah_minggu()", sebagai=bos)[0][0])
    assert [x["phone"] for x in r] == ["6281300000001"]
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select kk_ultah_minggu()", sebagai=kasir)
    db.sql("select kk_program_set('ultah_tarikan', 1)", sebagai=bos)
    with pytest.raises(SqlError, match="tidak wajar"):
        db.sql("select kk_program_set('ultah_upsize', 2)", sebagai=bos)


def test_batal(db):
    Db._psql(db.nama, (AKAR / "kolam/batal-ultah.sql").read_text())
    assert db.sql("select count(*) from pg_proc where proname in ('kk_ultah_minggu', 'kk__ultah_hari')") == [("0",)]
    m = db.member("6281300000004")
    db.sql("select kk_ultah_set('2000-05-05')", sebagai=m)
