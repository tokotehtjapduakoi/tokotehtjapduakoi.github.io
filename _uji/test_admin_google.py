"""Admin lewat Google (kolam/admin-google.sql): hanya sesi Google pemilik yang baru dan dicatat; tindakan peka tetap butuh kode."""
import json
import time

import pytest

from db import AKAR, SqlError, aal2

HARIAN = ("select kk_promo_daftar()", "select pos_devices_list()")
PEKA = ("select kk_set_staff('baru@x.id','kasir','Budi')", "select pos_staff_invite_create('X')", "select pos_backup()",
        "select booth_settings_save('{}'::jsonb)")
KODE = "Butuh kode Authenticator"


@pytest.fixture
def g(db):
    p = db.user("bos@gmail.com", peran="pemilik")
    tambah_google(db, p, "sub-bos")
    db._psql(db.nama, (AKAR / "kolam/admin-google.sql").read_text(encoding="utf-8"))
    return db, p


def tambah_google(db, u, sub):
    db.sql(f"insert into auth.identities(provider_id, user_id, provider, identity_data) values ('{sub}', '{u['sub']}', 'google', '{{\"email_verified\": true}}')")


def sesi(db, u, *cara, umur=0):
    s = db.sql(f"insert into auth.sessions(user_id) values ('{u['sub']}') returning id")[0][0]
    return {**u, "session_id": s, "amr": [{"method": c, "timestamp": int(time.time()) - umur} for c in cara]}


def catat(db, s):
    return db.sql("select kk_sesi_catat()", sebagai=s)[0][0]


def mfa(db, s):
    r = json.loads(db.sql("select kk_admin_summary()", sebagai=s)[0][0])
    assert json.loads(db.sql("select kk_peran_saya()", sebagai=s)[0][0])["mfa"] == r["mfa"] == json.loads(db.sql("select pos_me(null)", sebagai=s)[0][0])["mfa"]
    return r["mfa"], r["kode"]


def tolak(db, q, s, pesan="Khusus pemilik"):
    with pytest.raises(SqlError, match=pesan):
        db.sql(q, sebagai=s)


def test_google_membuka_harian_bukan_yang_peka(g):
    db, p = g
    s = sesi(db, p, "oauth")
    assert mfa(db, s) == (False, False)
    for q in HARIAN + PEKA:  # sesi Google Kolam yang belum dicatat bukan kunci admin
        tolak(db, q, s)
    assert catat(db, s) == "ok" and mfa(db, s) == (True, False)
    for q in HARIAN + ("select kk_peran_log()",):
        db.sql(q, sebagai=s)
    assert json.loads(db.sql("select keu_hak_saya()", sebagai=s)[0][0])["tingkat"] == 9
    org = db.user("budi@x.id", peran="kasir")["sub"]
    for q in PEKA + (f"select kk_set_peran('{org}', 'admin')", f"select kk_set_jabatan('{org}', 'supervisor')",
                     f"select pos_staff_remove('{org}', 'x')", f"select keu_hak_set('{org}', 1, 1)",
                     f"select pos_staff_cabang_set('{org}', null, true)", "select pos_uji_hapus(1)", f"select kk_pemilik_keluarkan('{p['sub']}')"):
        tolak(db, q, s, KODE)
    kode = aal2(s)
    assert mfa(db, kode) == (True, True)
    db.sql(f"select kk_set_jabatan('{org}', 'supervisor')", sebagai=kode)
    db.sql("select pos_backup()", sebagai=kode)


def test_yang_ditolak(g):
    db, p = g
    for s in (sesi(db, p, "password"), sesi(db, p, "otp"), sesi(db, p, "oauth", umur=400), sesi(db, p, "oauth", umur=-400), sesi(db, p)):
        assert catat(db, s) == "ulang" and mfa(db, s)[0] is False
    s = sesi(db, p, "oauth")
    assert catat(db, {**s, "session_id": "bukan"}) == "ulang"
    for peran in ("admin", "kasir", None):
        u = db.user(f"{peran}@gmail.com", peran=peran)
        tambah_google(db, u, f"sub-{peran}")
        x = sesi(db, u, "oauth")
        assert catat(db, x) == "bukan"
        tolak(db, "select kk_promo_daftar()", x)
    # sesi orang lain tidak bisa dipinjam
    assert catat(db, s) == "ok"
    q = db.user("dua@gmail.com", peran="pemilik")
    tolak(db, "select kk_promo_daftar()", {**q, "session_id": s["session_id"]})
    for peran in ("anon",):
        tolak(db, "select kk_sesi_catat()", {"role": peran}, "permission denied")
    for t in ("kk_sesi_pemilik", "kk_pemilik_google"):
        tolak(db, f"select * from {t}", s, "permission denied")
    for f in ("kk__kuat()", "kk__kode()"):
        tolak(db, f"select {f}", s, "permission denied")


def test_akun_google_lain_ditolak(g):
    db, p = g
    tambah_google(db, p, "sub-penyerang")   # disambungkan diam-diam ke akun pemilik
    assert catat(db, sesi(db, p, "oauth")) == "ulang"
    db.sql("delete from auth.identities where provider_id = 'sub-bos'")
    assert catat(db, sesi(db, p, "oauth")) == "ulang"


def test_sesi_mati_ikut_mati(g):
    db, p = g
    for matikan in ("update kk_sesi_pemilik set habis = now()", "delete from auth.sessions", "update kk_staff set role = 'kasir'"):
        s = sesi(db, p, "oauth")
        assert catat(db, s) == "ok"
        db.sql("select kk_promo_daftar()", sebagai=s)
        db.sql(matikan)
        tolak(db, "select kk_promo_daftar()", s)


def test_keluarkan_semua_dan_kunci_google_lagi(g):
    db, p = g
    dua = db.user("dua@gmail.com", peran="pemilik")   # pemilik kedua: sandi + kode
    maling = sesi(db, p, "oauth")
    assert catat(db, maling) == "ok"
    bos2 = aal2(sesi(db, dua, "password", "totp"))
    d = {x["nama"]: x for x in json.loads(db.sql("select kk_keamanan_pemilik()", sebagai=bos2)[0][0])}
    assert d["bos@gmail.com"]["google"] and d["bos@gmail.com"]["sesi"] == 1 and d["dua@gmail.com"]["saya"]
    kasir = db.user("k@x.id", peran="kasir")
    tolak(db, f"select kk_pemilik_keluarkan('{kasir['sub']}')", bos2, "Bukan pemilik")
    db.sql(f"select kk_pemilik_keluarkan('{p['sub']}')", sebagai=bos2)
    tolak(db, "select kk_promo_daftar()", maling)
    assert db.sql(f"select count(*) from auth.sessions where user_id = '{p['sub']}'")[0][0] == "0"
    lagi = sesi(db, p, "oauth")
    assert catat(db, lagi) == "kode"        # Google saja tidak cukup sesudah dikeluarkan
    assert catat(db, aal2(lagi)) == "ok"    # dikunci lagi dengan kode
    assert catat(db, sesi(db, p, "oauth")) == "ok"


def test_jalan_lama_dan_batal(g):
    db, p = g
    lama = aal2(p)      # sandi + kode: persis seperti sebelumnya
    assert mfa(db, lama) == (True, True)
    for q in HARIAN + PEKA[1:]:
        db.sql(q, sebagai=lama)
    db.sql("select pos_backup()", sebagai={"role": "service_role"})
    adm = db.user("adm@x.id", peran="admin")
    assert mfa(db, aal2(adm))[0] is True and mfa(db, adm)[0] is False
    sql = (AKAR / "kolam/admin-google.sql").read_text(encoding="utf-8")
    db._psql(db.nama, sql)   # aman diulang
    s = sesi(db, p, "oauth")
    assert catat(db, s) == "ok"
    db._psql(db.nama, (AKAR / "kolam" / "batal-sakelar-semua.sql").read_text(encoding="utf-8"))
    db._psql(db.nama, (AKAR / "kolam" / "batal-kontrol-uang.sql").read_text(encoding="utf-8"))   # memakai fungsi fitur ini: dibatalkan lebih dulu
    db._psql(db.nama, (AKAR / "kolam/batal-admin-google.sql").read_text(encoding="utf-8"))
    tolak(db, "select kk_promo_daftar()", s)
    for q in HARIAN + PEKA[1:]:
        db.sql(q, sebagai=lama)
    assert db.sql("select count(*) from pg_proc where prosrc ~ 'kk__kuat|kk__kode\\('") == [("0",)]
