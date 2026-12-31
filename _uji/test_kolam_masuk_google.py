"""Tahap 40: member lewat Google. Bukti = sesi oauth + identitas google terverifikasi untuk email akun itu."""
import json
import time

import pytest

from db import AKAR, SqlError
from test_kolam_member_email import akun_email, daftar, member_email


def google(db, email, *, uid=None, verified=True, amr="oauth", sub=None):
    """Sesi sesudah masuk Google. uid = akun lama yang disambungkan otomatis oleh Supabase (email sama)."""
    if uid is None:
        uid = db.sql(f"insert into auth.users(email, raw_app_meta_data, email_confirmed_at) values ($e${email}$e$, '{{\"provider\":\"google\"}}', now()) returning id")[0][0]
    data = json.dumps({"email": email, "email_verified": verified})
    db.sql(f"insert into auth.identities(provider_id, user_id, provider, identity_data) values ($s${sub or email}$s$, '{uid}', 'google', $d${data}$d$)")
    return {"sub": uid, "role": "authenticated", "aal": "aal1", "email": email, "amr": [{"method": amr, "timestamp": int(time.time())}]}


def tolak(db, q, pesan, siapa):
    with pytest.raises(SqlError, match=pesan):
        db.sql(q, sebagai=siapa)


def sambung(db, lama, g):
    t = db.sql("select kk_sambung_mulai()", sebagai=lama)[0][0]
    return json.loads(db.sql(f"select kk_sambung_selesai('{t}')", sebagai=g)[0][0])


def test_daftar_lewat_google(db):
    daftar(db, google(db, "rina@gmail.com"), panggilan="Rin")
    assert db.sql("select phone, email, nickname from kk_members") == [(None, "rina@gmail.com", "Rin")]


def test_google_palsu_ditolak(db):
    for i, u in enumerate((google(db, "a@gmail.com", verified=False), google(db, "b@gmail.com", amr="password"))):
        with pytest.raises(SqlError, match="Minta kode"):
            daftar(db, u)
    u = google(db, "c@gmail.com")   # identitas Google untuk email LAIN dari email akun
    db.sql(f"update auth.users set email = 'korban@gmail.com' where id = '{u['sub']}'")
    with pytest.raises(SqlError, match="Minta kode"):
        daftar(db, u)
    biasa = akun_email(db, "d@gmail.com", daftar=False)   # klaim oauth tanpa identitas google
    with pytest.raises(SqlError, match="Minta kode"):
        daftar(db, {**biasa, "amr": [{"method": "oauth", "timestamp": int(time.time())}]})


def test_akun_yang_dibajak_lebih_dulu_kehilangan_sandi_dan_sesi(db):
    """Penyerang mendaftarkan email korban dengan sandi sendiri; korban lalu masuk lewat Google."""
    u = akun_email(db, "korban@gmail.com", daftar=False)
    db.sql(f"update auth.users set encrypted_password = 'sandi-penyerang' where id = '{u['sub']}'")
    db.sql(f"insert into auth.sessions(user_id) values ('{u['sub']}')")
    sah = db.sql(f"insert into auth.sessions(user_id) values ('{u['sub']}') returning id")[0][0]
    daftar(db, {**google(db, "korban@gmail.com", uid=u["sub"]), "session_id": sah})
    assert db.sql(f"select encrypted_password from auth.users where id = '{u['sub']}'") == [(None,)]
    assert db.sql("select id from auth.sessions") == [(sah,)]


def test_sandi_staf_tidak_disentuh(db):
    s = db.user("kasir@gmail.com", peran="kasir", sandi="rahasia1")
    daftar(db, google(db, "kasir@gmail.com", uid=s["sub"]))
    assert db.sql(f"select encrypted_password is not null from auth.users where id = '{s['sub']}'") == [("t",)]


def test_member_email_lama_satu_akun(db):
    m = member_email(db, "rina@gmail.com")
    g = google(db, "rina@gmail.com", uid=m["sub"])
    with pytest.raises(SqlError, match="sudah terdaftar"):
        daftar(db, g)
    assert db.sql("select count(*) from kk_members") == [("1",)]


def test_member_nomor_menyambungkan_google(db):
    lama = db.member("6281234567890")
    db.sql(f"update kk_members set trx = 7, spent = 90000 where user_id = '{lama['sub']}'")
    g = google(db, "rina@gmail.com", sub="g-1")
    assert sambung(db, lama, g)["email"] == "rina@gmail.com"
    assert db.sql("select user_id, phone, email, trx from kk_members") == [(lama["sub"], "6281234567890", "rina@gmail.com", "7")]
    assert db.sql("select user_id from auth.identities where provider_id = 'g-1'") == [(lama["sub"],)]
    assert db.sql(f"select count(*) from auth.users where id = '{g['sub']}'") == [("0",)]
    tolak(db, "select kk_sambung_mulai()", "sudah tersambung", lama)


def test_satu_akun_satu_google(db):
    lama = db.member("6281234567890")
    t = db.sql("select kk_sambung_mulai()", sebagai=lama)[0][0]
    google(db, "rina@gmail.com", uid=lama["sub"], sub="g-1")
    tolak(db, f"select kk_sambung_selesai('{t}')", "sudah tersambung", google(db, "lain@gmail.com", sub="g-2"))
    assert db.sql(f"select provider_id from auth.identities where user_id = '{lama['sub']}'") == [("g-1",)]


def test_tiket_sekali_pakai_kedaluwarsa_dan_tebakan(db):
    lama, g = db.member("6281234567890"), google(db, "rina@gmail.com")
    tolak(db, "select kk_sambung_selesai('abc')", "Waktunya habis", g)
    tolak(db, "select kk_sambung_selesai(null)", "Waktunya habis", g)
    t = db.sql("select kk_sambung_mulai()", sebagai=lama)[0][0]
    assert db.sql("select count(*) from kk_sambung where token_hash = $t$" + t + "$t$") == [("0",)]   # hanya hash
    db.sql("update kk_sambung set dibuat = now() - interval '6 minutes'")
    tolak(db, f"select kk_sambung_selesai('{t}')", "Waktunya habis", g)
    t1 = db.sql("select kk_sambung_mulai()", sebagai=lama)[0][0]
    t2 = db.sql("select kk_sambung_mulai()", sebagai=lama)[0][0]
    tolak(db, f"select kk_sambung_selesai('{t1}')", "Waktunya habis", g)   # hanya tiket terakhir
    db.sql(f"select kk_sambung_selesai('{t2}')", sebagai=g)


def test_google_milik_akun_lain_tidak_dilebur(db):
    lama = db.member("6281234567890")
    m = member_email(db, "rina@gmail.com")
    staf = db.user("kasir@gmail.com", peran="kasir", sandi="rahasia1")
    berisi = akun_email(db, "isi@gmail.com", daftar=False)
    for email, uid in (("rina@gmail.com", m["sub"]), ("kasir@gmail.com", staf["sub"]), ("isi@gmail.com", berisi["sub"])):
        g = google(db, email, uid=uid)
        with pytest.raises(SqlError, match="sudah dipakai akun lain"):
            sambung(db, lama, g)
    assert db.sql("select count(*) from kk_members") == [("2",)]
    assert db.sql("select count(*) from kk_staff") == [("1",)]


def test_hak_akses(db):
    lama = db.member("6281234567890")
    tamu = google(db, "x@gmail.com")
    tolak(db, "select kk_sambung_mulai()", "Masuk sebagai member", tamu)
    tolak(db, "select kk_sambung_selesai('x')", "Masuk dengan Google", lama)
    for q in ("select kk_sambung_mulai()", "select kk_sambung_selesai('x')", "select * from kk_sambung"):
        tolak(db, q, "permission denied", {"role": "anon"})
    tolak(db, "select * from kk_sambung", "permission denied", lama)
    tolak(db, "select kk__sesi_google()", "permission denied", lama)


def test_batal_tahap40(db):
    db.sql((AKAR / "kasir" / "batal-tahap40.sql").read_text(encoding="utf-8"))
    assert db.sql("select to_regprocedure('public.kk__sesi_google()'), to_regprocedure('public.kk_sambung_mulai()'), to_regclass('public.kk_sambung')") == [(None, None, None)]
    member_email(db, "rina@gmail.com")   # jalur kode email tetap jalan
    with pytest.raises(SqlError, match="Minta kode"):
        daftar(db, google(db, "budi@gmail.com"))
