"""Kabar ke member yang setuju (kolam/kabar.sql): izin, kelompok, batas 2 per 7 hari, nomor HP khusus pemilik."""
import json

import pytest

from db import SqlError, aal2


def pemilik(db):
    return aal2(db.user("pemilik@x.id", peran="pemilik"))


def kunjungan(db, m, hari_lalu):
    db.sql(f"insert into kk_receipts(nota, total, claimed_by, claimed_at) values "
           f"('K-{m['sub'][:6]}-{hari_lalu}', 25000, '{m['sub']}', now() - interval '{hari_lalu} days')")


def kelompok(db, p, k):
    return json.loads(db.sql(f"select kk_kabar_kelompok('{k}')", sebagai=p)[0][0])


def test_hanya_yang_setuju_dan_batas_dua_per_minggu(db):
    p = pemilik(db)
    setuju, diam, tolak = db.member("6281500000001"), db.member("6281500000002"), db.member("6281500000003")
    for m in (setuju, diam, tolak):
        kunjungan(db, m, 20)
    db.sql("select kk_kabar_set(true)", sebagai=setuju)
    db.sql("select kk_kabar_set(false)", sebagai=tolak)
    L = kelompok(db, p, "lama")
    assert [x["phone"] for x in L] == ["6281500000001"]
    db.sql(f"select kk_kabar_catat('{setuju['sub']}', 'lama')", sebagai=p)
    db.sql(f"select kk_kabar_catat('{setuju['sub']}', 'lama')", sebagai=p)
    assert kelompok(db, p, "lama") == []
    with pytest.raises(SqlError, match="tidak bisa dikabari"):
        db.sql(f"select kk_kabar_catat('{setuju['sub']}', 'lama')", sebagai=p)
    with pytest.raises(SqlError, match="tidak bisa dikabari"):
        db.sql(f"select kk_kabar_catat('{diam['sub']}', 'lama')", sebagai=p)


def test_kelompok_cap_hampir_dan_hadiah_belum_diambil(db):
    p = pemilik(db)
    m = db.member("6281500000001")
    db.sql("select kk_kabar_set(true)", sebagai=m)
    db.sql(f"update kk_members set cap = 8 where user_id = '{m['sub']}'")
    (x,) = kelompok(db, p, "cap_hampir")
    assert x["sisa"] == 2
    assert kelompok(db, p, "hadiah") == []
    db.sql(f"insert into kk_exchanges(member_id, kind, item, points, code, created_at) values "
           f"('{m['sub']}', 'bonus', 'Es teh gratis', 0, 'TK-CCCCC', now() - interval '20 days')")
    assert len(kelompok(db, p, "hadiah")) == 1
    r = json.loads(db.sql("select kk_kabar_ringkas()", sebagai=p)[0][0])
    assert (r["setuju"], r["kelompok"]["cap_hampir"], r["kelompok"]["hadiah"]) == (1, 1, 1)


def test_member_dan_admin_tidak_bisa_melihat_nomor(db):
    m = db.member("6281500000001")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select kk_kabar_kelompok('lama')", sebagai=m)
    with pytest.raises(SqlError, match="tidak dikenal"):
        db.sql("select kk_kabar_kelompok('semua')", sebagai=pemilik(db))
    with pytest.raises(SqlError):
        db.sql("select * from kk_kabar_log", sebagai=m)


def test_cabut_izin(db):
    p = pemilik(db)
    m = db.member("6281500000001")
    kunjungan(db, m, 20)
    db.sql("select kk_kabar_set(true)", sebagai=m)
    assert json.loads(db.sql("select kk_kabar_saya()", sebagai=m)[0][0]) == {"aktif": False, "izin": True}
    db.sql(f"select kk_kabar_cabut('{m['sub']}')", sebagai=p)
    assert kelompok(db, p, "lama") == []


def test_kelompok_baru_sekali_dan_hanya_satu_kunjungan(db):
    """kolam/kabar-sambutan.sql: daftar 3-21 hari lalu + baru datang sekali; setelah dikabari tidak muncul lagi."""
    p = pemilik(db)
    baru, dua_kali, terlalu_baru = db.member("6281500000001"), db.member("6281500000002"), db.member("6281500000003")
    for m in (baru, dua_kali, terlalu_baru):
        db.sql("select kk_kabar_set(true)", sebagai=m)
    db.sql(f"update kk_members set created_at = now() - interval '10 days' where user_id in ('{baru['sub']}', '{dua_kali['sub']}')")
    kunjungan(db, baru, 10)
    kunjungan(db, dua_kali, 10)
    kunjungan(db, dua_kali, 5)
    assert [x["phone"] for x in kelompok(db, p, "baru")] == ["6281500000001"]
    db.sql(f"select kk_kabar_catat('{baru['sub']}', 'baru')", sebagai=p)
    assert kelompok(db, p, "baru") == []


def test_kelompok_hari_jadi(db):
    p = pemilik(db)
    lama, belum_setahun = db.member("6281500000001"), db.member("6281500000002")
    for m in (lama, belum_setahun):
        db.sql("select kk_kabar_set(true)", sebagai=m)
    db.sql(f"update kk_members set created_at = now() - interval '1 year' + interval '2 days' where user_id = '{lama['sub']}'")
    db.sql(f"update kk_members set created_at = now() - interval '200 days' where user_id = '{belum_setahun['sub']}'")
    assert [x["phone"] for x in kelompok(db, p, "hari_jadi")] == []  # 1 tahun kurang 2 hari: belum >= 365 hari
    db.sql(f"update kk_members set created_at = now() - interval '2 years' + interval '2 days' where user_id = '{lama['sub']}'")
    assert [x["phone"] for x in kelompok(db, p, "hari_jadi")] == ["6281500000001"]
    db.sql(f"select kk_kabar_catat('{lama['sub']}', 'hari_jadi')", sebagai=p)
    assert kelompok(db, p, "hari_jadi") == []
    r = json.loads(db.sql("select kk_kabar_ringkas()", sebagai=p)[0][0])
    assert set(r["kelompok"]) == {"lama", "cap_hampir", "hadiah", "sahabat", "baru", "hari_jadi"}
