"""Tahap 16: hadiah ulang tahun member (mati sampai pemilik mengisi kk_program 'ultah_tarikan')."""
import pytest

from db import AKAR, Db, SqlError

HARI_INI = "(now() at time zone 'Asia/Makassar')::date"


def siap(db, m, *, lahir_hari_ini=True, trx=1, umur_hari=60):
    lahir = f"({HARI_INI} - interval '25 years')::date" if lahir_hari_ini else f"(({HARI_INI} - interval '25 years')::date + 20)"
    db.sql(f"update kk_members set trx = {trx}, created_at = now() - interval '{umur_hari} days' where user_id = '{m['sub']}'")
    db.sql(f"select kk_ultah_set({lahir})", sebagai=m)


def nyalakan(db, n=2):
    db.sql(f"update kk_program set value = {n} where key = 'ultah_tarikan'")


def bonus(db, m):
    return db.sql(f"select bonus_pulls from kk_members where user_id = '{m['sub']}'")[0][0]


def test_mati_secara_bawaan(db):
    m = db.member("6281300000001")
    siap(db, m)
    assert db.sql("select kk_ultah()->>'can_claim'", sebagai=m) == [("false",)]
    with pytest.raises(SqlError, match="belum aktif"):
        db.sql("select kk_ultah_claim()", sebagai=m)


def test_klaim_sekali_setahun(db):
    m = db.member("6281300000002")
    siap(db, m)
    nyalakan(db)
    assert db.sql("select kk_ultah()->>'can_claim'", sebagai=m) == [("true",)]
    assert db.sql("select kk_ultah_claim()", sebagai=m) == [("2",)]
    assert bonus(db, m) == "2"
    with pytest.raises(SqlError, match="sudah diambil"):
        db.sql("select kk_ultah_claim()", sebagai=m)
    assert bonus(db, m) == "2"


def test_tanggal_lahir_sekali_saja(db):
    m = db.member("6281300000003")
    siap(db, m)
    with pytest.raises(SqlError, match="sudah diisi"):
        db.sql("select kk_ultah_set('2000-01-01')", sebagai=m)


@pytest.mark.parametrize("kasus", ["akun_baru", "belum_belanja", "bukan_hari_ultah"])
def test_anti_curang(db, kasus):
    m = db.member("6281300000004")
    siap(db, m, umur_hari=5 if kasus == "akun_baru" else 60, trx=0 if kasus == "belum_belanja" else 1,
         lahir_hari_ini=kasus != "bukan_hari_ultah")
    nyalakan(db)
    with pytest.raises(SqlError):
        db.sql("select kk_ultah_claim()", sebagai=m)
    assert bonus(db, m) == "0"


def test_anon_tidak_bisa_dan_batal(db):
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select kk_ultah()", sebagai={"role": "anon"})
    Db._psql(db.nama, (AKAR / "kasir/batal-tahap16.sql").read_text())
    assert db.sql("select count(*) from information_schema.columns where table_name = 'kk_members' and column_name = 'birthday'") == [("0",)]
