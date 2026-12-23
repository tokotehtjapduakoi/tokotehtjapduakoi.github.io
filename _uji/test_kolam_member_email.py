"""Tahap 36: member Kolam Koi pakai email (nomor HP jalan kedua).

Temuan keamanan wajib (SERAH-TERIMA 22 Des):
 1. kode terikat nomor tidak boleh lolos untuk member tanpa nomor (NULL <> x = NULL).
 2. "staff_own" juga berlaku untuk staf yang jadi member lewat email / nomor WA.
 3. member email hanya dari jalur terverifikasi: akun disiapkan Edge Function kode-email (service role,
    raw_app_meta_data.daftar = 'email') DAN sesi dibuat lewat kode email (amr otp) sesudah kode diminta.
"""
import json
import time

import pytest

from db import AKAR, SqlError
from test_kolam_kode import KODE, klaim, siapkan, status
from test_pos_checkout import Toko
from test_pos_wa_nota import atur

LAYANAN = {"role": "service_role"}
ANON = {"role": "anon"}


def akun_email(db, email, *, daftar=True, daftar_at=None):
    """auth.users seperti hasil Edge kode-email (daftar=True) atau signUp biasa (daftar=False)."""
    app = {"provider": "email"}
    if daftar:
        app.update(daftar="email", daftar_at=daftar_at or int(time.time()) - 5)
    (uid,) = db.sql(f"insert into auth.users(email, raw_app_meta_data, email_confirmed_at) "
                    f"values ($e${email}$e$, $a${json.dumps(app)}$a$::jsonb, now()) returning id")[0]
    return {"sub": uid, "role": "authenticated", "aal": "aal1", "email": email,
            "amr": [{"method": "otp", "timestamp": int(time.time())}]}


def daftar(db, siapa, **p):
    p.setdefault("nama_lengkap", "Rina Putri Lestari")
    return json.loads(db.sql(f"select kk_daftar_email($j${json.dumps(p)}$j$::jsonb)", sebagai=siapa)[0][0])


def member_email(db, email="rina@gmail.com", **p):
    u = akun_email(db, email)
    daftar(db, u, **p)
    return u


# ---------- 3. member email hanya dari jalur terverifikasi ----------
def test_daftar_email_membuat_member_tanpa_nomor(db):
    u = akun_email(db, "Rina.P@Gmail.com")
    daftar(db, u, nama_lengkap="  Rina   Putri Lestari ", wa="0812-3456-7890")
    assert db.sql("select phone, email, nama_lengkap, nickname, wa from kk_members") == \
        [(None, "rina.p@gmail.com", "Rina Putri Lestari", "Rina", "6281234567890")]


def test_daftar_email_panggilan_bisa_diubah_dan_satu_kata_boleh(db):
    daftar(db, akun_email(db, "a@gmail.com"), nama_lengkap="Sutrisno")
    daftar(db, akun_email(db, "b@gmail.com"), nama_lengkap="Rina Putri", panggilan="Puput")
    assert db.sql("select nickname, nama_lengkap from kk_members order by email") == \
        [("Sutrisno", "Sutrisno"), ("Puput", "Rina Putri")]


def test_trigger_tidak_membuat_member_dari_signup_email_biasa(db):
    akun_email(db, "rina@gmail.com", daftar=False)
    db.user("budi@gmail.com")
    assert db.sql("select count(*) from kk_members") == [("0",)]


def test_signup_biasa_tidak_bisa_jadi_member_email(db):
    u = akun_email(db, "korban@gmail.com", daftar=False)
    with pytest.raises(SqlError, match="Minta kode"):
        daftar(db, u)
    assert db.sql("select count(*) from kk_members") == [("0",)]


def test_sesi_sandi_lama_tidak_bisa_daftar_setelah_kode_diminta(db):
    # penyerang signUp pakai email korban (sesi sandi), lalu korban minta kode -> Edge menandai daftar=email
    u = akun_email(db, "korban@gmail.com")
    lama = {**u, "amr": [{"method": "password", "timestamp": int(time.time())}]}
    with pytest.raises(SqlError, match="Minta kode"):
        daftar(db, lama)
    basi = {**u, "amr": [{"method": "otp", "timestamp": int(time.time()) - 3600}]}
    with pytest.raises(SqlError, match="Minta kode"):
        daftar(db, basi)
    assert db.sql("select count(*) from kk_members") == [("0",)]


def test_email_member_dari_server_bukan_dari_klien(db):
    u = akun_email(db, "rina@gmail.com")
    daftar(db, u, email="orang.lain@gmail.com")
    assert db.sql("select email from kk_members") == [("rina@gmail.com",)]


def test_daftar_email_sekali_dan_anon_ditolak(db):
    u = member_email(db)
    with pytest.raises(SqlError, match="sudah terdaftar"):
        daftar(db, u)
    with pytest.raises(SqlError, match="permission denied"):
        daftar(db, ANON)


def test_nama_lengkap_wajib_dan_wa_salah_ditolak(db):
    u = akun_email(db, "rina@gmail.com")
    with pytest.raises(SqlError, match="Nama"):
        daftar(db, u, nama_lengkap="   ")
    with pytest.raises(SqlError, match="WhatsApp"):
        daftar(db, u, wa="12345")


def test_email_member_unik_dan_kontak_wajib(db):
    member_email(db, "rina@gmail.com")
    lain = db.user("x@y.id")
    with pytest.raises(SqlError, match="unique|duplicate"):
        db.sql(f"insert into kk_members(user_id, nickname, email) values ('{lain['sub']}', 'X', 'rina@gmail.com')")
    with pytest.raises(SqlError, match="kontak"):
        db.sql(f"insert into kk_members(user_id, nickname) values ('{lain['sub']}', 'X')")


def test_member_nomor_lama_tetap_jalan(db):
    m = db.member("6281200000001")
    siapkan(db)
    assert status(db, m) == "ok"
    assert db.sql("select phone, email from kk_members") == [("6281200000001", None)]


def test_ajak_teman_dari_daftar_email(db):
    pengajak = db.member("6281200000001")
    kode = db.sql(f"select ref_code from kk_members where user_id = '{pengajak['sub']}'")[0][0]
    u = akun_email(db, "rina@gmail.com")
    daftar(db, u, ref=kode.lower())
    assert db.sql(f"select referred_by::text from kk_members where user_id = '{u['sub']}'") == [(pengajak["sub"],)]


# ---------- Edge kode-email: batas laju + keadaan akun (service role saja) ----------
def catat(db, email, ip="1.2.3.4"):
    return json.loads(db.sql(f"select kk_kode_email_catat($e${email}$e$, $i${ip}$i$)", sebagai=LAYANAN)[0][0])


def test_batas_kode_per_email_dan_per_ip(db):
    assert [catat(db, "rina@gmail.com")["boleh"] for _ in range(4)] == [True, True, True, False]
    assert catat(db, "RINA@gmail.com ", ip="9.9.9.9")["boleh"] is False       # per email, IP lain pun
    assert [catat(db, f"t{i}@gmail.com", ip="5.5.5.5")["boleh"] for i in range(11)] == [True] * 10 + [False]
    assert db.sql("select count(*) from kk_kode_email_log where email_hash like '%@%' or ip_hash like '%.%'") == [("0",)]


def test_catat_mengabarkan_keadaan_akun(db):
    assert catat(db, "baru@gmail.com") == {"boleh": True, "uid": None, "member": False, "staf": False, "dari_kode": False}
    u = member_email(db, "rina@gmail.com")
    assert catat(db, "rina@gmail.com") == {"boleh": True, "uid": u["sub"], "member": True, "staf": False, "dari_kode": True}
    # akun lain di project yang sama (mis. pemilik/klien Kenari): bukan buatan alur kode -> Edge tidak boleh menghapusnya
    k = akun_email(db, "klien.kenari@gmail.com", daftar=False)
    assert catat(db, "klien.kenari@gmail.com") == {"boleh": True, "uid": k["sub"], "member": False, "staf": False, "dari_kode": False}
    s = db.user("ocha@gmail.com", peran="kasir")
    assert catat(db, "ocha@gmail.com")["staf"] is True and catat(db, "ocha@gmail.com")["uid"] == s["sub"]
    assert catat(db, "bukan email")["boleh"] is False


def test_catat_hanya_service_role(db):
    for siapa in (ANON, db.user("x@y.id")):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select kk_kode_email_catat('a@b.id', '1.1.1.1')", sebagai=siapa)


# ---------- 1. kode terikat nomor vs member tanpa nomor ----------
def test_kode_terikat_nomor_tidak_bisa_diklaim_member_email(db):
    siapkan(db, kolom="bound_phone", nilai="'6281200000009'")
    m = member_email(db)
    assert status(db, m) == "wrong_phone"
    assert db.sql("select claimed_by from kk_receipts") == [(None,)]


def test_kode_terikat_email(db):
    siapkan(db, kolom="bound_email", nilai="'rina@gmail.com'")
    salah, hp = member_email(db, "budi@gmail.com"), db.member("6281200000001")
    assert status(db, salah) == "wrong_phone" and status(db, hp) == "wrong_phone"
    assert status(db, member_email(db, "rina@gmail.com")) == "ok"


# ---------- 2. staf mengklaim nota buatannya sendiri ----------
def test_staf_boleh_jadi_member_email_tapi_tidak_klaim_nota_buatannya(db):
    # pemilik 22 Des: staf juga boleh daftar member supaya dapat poin saat belanja
    kasir = siapkan(db)
    db.sql(f"update auth.users set raw_app_meta_data = jsonb_build_object('daftar', 'email', 'daftar_at', "
           f"extract(epoch from now())::bigint - 5) where id = '{kasir['sub']}'")
    s = {**kasir, "amr": [{"method": "otp", "timestamp": int(time.time())}]}
    daftar(db, s, nama_lengkap="Kasir Satu")
    assert db.sql(f"select email, phone from kk_members where user_id = '{kasir['sub']}'") == [("kasir@x.id", None)]
    assert status(db, s) == "staff_own"                       # nota yang dia buat sendiri: tidak bisa
    lain = db.user("budi@x.id", peran="kasir")
    db.sql(f"insert into kk_receipts(nota, total, created_by, code_hash, expires_at) values ('POS-2', 45000, "
           f"'{lain['sub']}', encode(extensions.digest('QQQQQ23456','sha256'),'hex'), now() + interval '2 hours')")
    assert status(db, s, "QQQQQ-23456") == "ok"               # dibuatkan kasir lain: dapat kartu


def test_staf_jadi_member_email_dengan_nomor_wa_staf_ditolak(db):
    siapkan(db, kasir_phone="6281200000005")
    m = member_email(db, "pribadi@gmail.com", wa="081200000005")
    assert status(db, m) == "staff_own"


# ---------- Kasir: email di Bayar cocok dengan member ----------
def test_kasir_lihat_nama_member_dari_email(db):
    t = Toko(db)
    member_email(db, "rina@gmail.com", nama_lengkap="Rina Putri Lestari")
    cek = lambda e, s=t.kasir: json.loads(db.sql(f"select pos_member_email($e${e}$e$)", sebagai=s)[0][0] or "null")
    assert cek(" RINA@gmail.com") == {"nama": "Rina Putri Lestari"}
    assert cek("bukan@gmail.com") is None
    for siapa in (ANON, db.user("tamu@y.id")):
        with pytest.raises(SqlError, match="permission denied|Khusus"):
            cek("rina@gmail.com", siapa)


def test_kasir_cek_member_dibatasi(db):
    t = Toko(db)
    for i in range(60):
        db.sql(f"select pos_member_email('x{i}@gmail.com')", sebagai=t.kasir)
    with pytest.raises(SqlError, match="Terlalu banyak"):
        db.sql("select pos_member_email('y@gmail.com')", sebagai=t.kasir)


def test_nota_email_member_terikat_dan_masuk_kartu_saat_klaim(db):
    t = Toko(db)
    atur(db, t, email_auto=True)
    m = member_email(db, "rina@gmail.com")
    p = t.payload(code="KKKKK23456", email="Rina@Gmail.com")
    if p["client_at"] == "now":
        p["client_at"] = db.sql("select now()")[0][0]
    r = json.loads(db.sql(f"select pos_checkout_kirim($j${json.dumps(p)}$j$::jsonb)", sebagai=t.kasir)[0][0])
    assert r["kirim"] == "email:antre" and r.get("member") == "Rina Putri Lestari"
    assert db.sql("select bound_email, expires_at > now() + interval '6 days' from kk_receipts") == [("rina@gmail.com", "t")]
    assert db.sql("select claimed_by from kk_receipts") == [(None,)]            # tidak menempel tanpa klaim
    lain = member_email(db, "budi@gmail.com")
    assert status(db, lain, "KKKKK-23456") == "wrong_phone"
    assert status(db, m, "KKKKK-23456") == "ok"


def test_nota_email_bukan_member_tidak_terikat(db):
    t = Toko(db)
    atur(db, t, email_auto=True)
    p = t.payload(code="KKKKK23456", email="orang@gmail.com")
    p["client_at"] = db.sql("select now()")[0][0]
    r = json.loads(db.sql(f"select pos_checkout_kirim($j${json.dumps(p)}$j$::jsonb)", sebagai=t.kasir)[0][0])
    assert "member" not in r and db.sql("select bound_email from kk_receipts") == [(None,)]


# ---------- fungsi lain yang membaca nomor member ----------
def test_kontak_tersamar(db):
    assert db.sql("select kk__kontak('6281234566571', null), kk__kontak(null, 'rina@gmail.com'), "
                  "kk__kontak('6281234566571', 'rina@gmail.com'), kk__kontak(null, null)") == \
        [("••••6571", "r•••@gmail.com", "••••6571", "")]


def test_pesanan_saya_dan_kabar_untuk_member_email(db):
    m = member_email(db, "rina@gmail.com", wa="081234567890")
    db.sql(f"update kk_members set izin_kabar = true, sahabat_sampai = current_date + 30 where user_id = '{m['sub']}'")
    assert db.sql("select phone from kk__kabar_calon('sahabat')") == [("6281234567890",)]
    tanpa_wa = member_email(db, "budi@gmail.com")
    db.sql(f"update kk_members set izin_kabar = true, sahabat_sampai = current_date + 30 where user_id = '{tanpa_wa['sub']}'")
    assert len(db.sql("select 1 from kk__kabar_calon('sahabat')")) == 1          # tanpa nomor WA: tidak ada tujuan WA


def test_saya_mengembalikan_email_dan_nama_lengkap(db):
    m = member_email(db, "rina@gmail.com", wa="081234567890")
    d = json.loads(db.sql("select kk_kontak_saya()", sebagai=m)[0][0])
    assert d == {"email": "rina@gmail.com", "phone": None, "wa": "6281234567890", "nama_lengkap": "Rina Putri Lestari"}


# ---------- batal ----------
def test_batal_tahap36(db):
    db.member("6281200000001")
    db.sql((AKAR / "kasir" / "batal-tahap36.sql").read_text(encoding="utf-8"))
    assert db.sql("select to_regprocedure('public.kk_daftar_email(jsonb)'), to_regprocedure('public.pos_member_email(text)'), "
                  "to_regclass('public.kk_kode_email_log')") == [(None, None, None)]
    assert db.sql("select is_nullable from information_schema.columns where table_name = 'kk_members' "
                  "and column_name = 'phone'") == [("NO",)]
    siapkan(db)
    assert status(db, db.member("6281200000002")) == "ok"
    assert KODE


# ---------- Nota yang dibuat staf untuk dirinya sendiri (pemilik 22 Des) ----------
# "boleh asal bayarnya qris ... dan transfer boleh tapi kek di highlight": QRIS/transfer = boleh, ditandai untuk pemilik;
# tunai atau bayar campur (ada bagian tunai) = tetap ditolak (tidak ada bukti uang masuk).
def kasir_jadi_member(db, t):
    db.sql(f"update auth.users set raw_app_meta_data = jsonb_build_object('daftar', 'email', 'daftar_at', "
           f"extract(epoch from now())::bigint - 5) where id = '{t.kasir['sub']}'")
    s = {**t.kasir, "amr": [{"method": "otp", "timestamp": int(time.time())}]}
    daftar(db, s, nama_lengkap="Kasir Satu")
    return s


def test_staf_klaim_nota_sendiri_qris_transfer_boleh_ditandai_tunai_campur_ditolak(db):
    t = Toko(db)
    s = kasir_jadi_member(db, t)
    transfer = int(db.sql("select id from pos_pay_methods where kind = 'transfer' order by sort, id limit 1")[0][0])
    t.checkout(t.payload(code="KKKKK23456", method_id=t.qris, cash_received=None))
    t.checkout(t.payload(code="QQQQQ23456", method_id=transfer, cash_received=None))
    t.checkout(t.payload(code="WWWWW23456"))                                                  # tunai
    t.checkout(t.payload(code="XXXXX23456", method_id=t.qris, cash_received=None, cash_part=10000))  # campur
    assert status(db, s, "KKKKK-23456") == "ok"
    assert status(db, s, "QQQQQ-23456") == "ok"
    assert status(db, s, "WWWWW-23456") == "staff_own"
    assert status(db, s, "XXXXX-23456") == "staff_own"
    assert db.sql("select count(*) from kk_receipts where klaim_staf") == [("2",)]
    hari = db.sql("select (now() at time zone 'Asia/Makassar')::date")[0][0]
    d = json.loads(db.sql(f"select pos_klaim_kasir('{hari}', '{hari}')", sebagai=t.pemilik)[0][0])
    nama = {r[0] for r in db.sql(f"select name from pos_pay_methods where id in ({t.qris}, {transfer})")}
    assert len(d["staf_sendiri"]) == 2 and {x["metode"] for x in d["staf_sendiri"]} == nama
    assert all(x["total"] == 30000 and x["no"].startswith("K") and x["cashier"] for x in d["staf_sendiri"])
