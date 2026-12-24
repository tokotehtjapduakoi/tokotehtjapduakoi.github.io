"""Cari member lewat nomor HP, email, atau WA (kolam/cari-member.sql): member Google/email ikut ketemu, kru tidak melihat kontak utuh."""
import json

import pytest

from db import AKAR, SqlError, aal2
from test_kolam_member_email import member_email
from test_kolam_sambutan import perk_hari_ini


@pytest.fixture
def t(db):
    class T:
        kasir = db.user("kasir@x.id", peran="kasir")
        pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
        rina = member_email(db, "rina@gmail.com", wa="081277778888")
        budi = db.member("6281200000002")
    return T


def cari(db, siapa, q):
    r = db.sql(f"select kk_member_lookup($q${q}$q$)", sebagai=siapa)[0][0]
    return r and json.loads(r)


def test_ketemu_lewat_email_wa_nomor_dan_kunci(db, t):
    for q in ("rina@gmail.com", "  RINA@Gmail.com ", "0812-7777-8888"):
        assert cari(db, t.kasir, q)["nickname"] == "Rina"
    r = cari(db, t.kasir, "0812 0000 0002")
    assert r["phone"] == "6281200000002" and r["kunci"] == t.budi["sub"]
    assert cari(db, t.kasir, "tidak@ada.com") is None and cari(db, t.kasir, "bukan@@email") is None
    assert db.sql(f"select kk__cari_member('{t.rina['sub']}')") == [(t.rina["sub"],)]


def test_kru_tidak_melihat_email_dan_wa_utuh(db, t):
    teks = json.dumps(cari(db, t.kasir, "rina@gmail.com"), ensure_ascii=False)
    assert "rina@gmail.com" not in teks and "6281277778888" not in teks and "Putri" not in teks
    assert "r•••@gmail.com" in teks


def test_wa_dipakai_dua_member_tidak_menebak_dan_nomor_login_menang(db, t):
    member_email(db, "palsu@gmail.com", wa="081277778888")
    assert cari(db, t.kasir, "081277778888") is None
    member_email(db, "iseng@gmail.com", wa="081200000002")   # WA milik Budi diisi orang lain
    assert cari(db, t.kasir, "081200000002")["kunci"] == t.budi["sub"]


def test_perk_dan_bonus_posting_untuk_member_email(db, t):
    perk_hari_ini(db, "upsize")
    kunci = cari(db, t.kasir, "rina@gmail.com")["kunci"]
    assert json.loads(db.sql(f"select kk_perk_status('{kunci}')", sebagai=t.kasir)[0][0])["dipakai"] is False
    db.sql(f"select kk_perk_pakai('{kunci}')", sebagai=t.kasir)
    assert json.loads(db.sql("select kk_perk_status('rina@gmail.com')", sebagai=t.kasir)[0][0])["dipakai"] is True
    p = json.loads(db.sql("select kk_posting_status('rina@gmail.com')", sebagai=t.pemilik)[0][0])
    assert p["kunci"] == t.rina["sub"] and p["phone"] is None and p["kontak"] == "r•••@gmail.com"
    assert json.loads(db.sql("select kk_posting_status('6281200000002')", sebagai=t.pemilik)[0][0])["phone"] == "6281200000002"


def test_hak_akses(db, t):
    for siapa, q, pesan in ((t.rina, "select kk_member_lookup('6281200000002')", "Khusus staf"), ({"role": "anon"}, "select kk_member_lookup('x@y.id')", "permission denied"),
                            (t.kasir, "select kk__cari_member('rina@gmail.com')", "permission denied"), (t.kasir, "select kk_posting_status('rina@gmail.com')", "Khusus pemilik"),
                            (t.kasir, "select kk_member_lookup('62812')", "Nomor HP tidak valid")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(q, sebagai=siapa)


def test_batal(db, t):
    db.sql((AKAR / "kolam" / "batal-cari-member.sql").read_text(encoding="utf-8"))
    assert db.sql("select to_regprocedure('public.kk__cari_member(text)')") == [(None,)]
    assert cari(db, t.kasir, "081200000002")["phone"] == "6281200000002"
    assert db.sql("select kk_perk_status('6281200000002') is not null", sebagai=t.kasir) == [("t",)]
