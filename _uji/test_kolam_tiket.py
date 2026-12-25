"""Tiket Main (kolam/tiket-main.sql): kode sekali pakai, 24 jam, hanya pemilik 2 langkah yang membuat, tanpa cap dan Skor Juara."""
import json

import pytest

from db import SqlError, aal2


def j(db, q, sebagai=None):
    return json.loads(db.sql(q, sebagai=sebagai)[0][0])


def buat(db, n=1, jenis="hadiah"):
    o = aal2(db.user("pemilik@x.id", peran="pemilik"))
    return o, j(db, f"select kk_tiket_buat({n}, '{jenis}', 'uji')", o)


def tukar(db, m, k):
    return j(db, f"select kk_tiket_tukar('{k}')", m)


def test_tukar_sekali_24_jam(db):
    _, (k,) = buat(db)
    m, lain = db.member("6281200000001"), db.member("6281200000002")
    a = tukar(db, m, f"{k[:4].lower()}-{k[4:]} ")
    assert a["ok"] and "ulang" not in a
    assert db.sql("select kk_tiket_saya() between now() + interval '23 hours 59 minutes' and now() + interval '24 hours'", sebagai=m) == [("t",)]
    assert tukar(db, m, k)["ulang"] is True  # kiriman ulang orang yang sama: tidak menambah waktu
    assert db.sql("select kk_tiket_saya() <= now() + interval '24 hours'", sebagai=m) == [("t",)]
    assert tukar(db, lain, k) == {"ok": False, "alasan": "kode"}


def test_tiket_kedua_dan_nota_disambung(db):
    _, k = buat(db, 2)
    m = db.member("6281200000001")
    tukar(db, m, k[0])
    tukar(db, m, k[1])
    assert db.sql("select kk_tiket_saya() > now() + interval '47 hours'", sebagai=m) == [("t",)]


def test_batal_hangus_dan_asal_ditolak(db):
    o, k = buat(db, 2)
    m = db.member("6281200000001")
    assert db.sql(f"select kk_tiket_batal('{k[0]}')", sebagai=o) == [("t",)]
    db.sql(f"update kk_tiket_main set hangus_at = now() - interval '1 minute' where kode = '{k[1]}'")
    for x in (k[0], k[1], "AAAA2222", "", "' or 1=1 --"):
        assert tukar(db, m, x.replace("'", "''")) == {"ok": False, "alasan": "kode"}
    assert db.sql("select kk_tiket_saya() is null", sebagai=m) == [("t",)]


def test_tebak_tebakan_ditahan(db):
    _, (k,) = buat(db)
    m = db.member("6281200000001")
    for _i in range(10):
        assert tukar(db, m, "AAAA2222")["alasan"] == "kode"
    assert tukar(db, m, k) == {"ok": False, "alasan": "tunggu"}
    assert tukar(db, db.member("6281200000002"), k)["ok"]  # akun lain tidak ikut tertahan


def test_tiket_dipakai_tidak_bisa_dibatalkan(db):
    o, (k,) = buat(db)
    tukar(db, db.member("6281200000001"), k)
    assert db.sql(f"select kk_tiket_batal('{k}')", sebagai=o) == [("f",)]


def test_hanya_pemilik_dua_langkah(db):
    pemilik = db.user("p2@x.id", peran="pemilik")
    for siapa in (pemilik, aal2(db.user("kasir@x.id", peran="kasir")), aal2(db.user("admin@x.id", peran="admin")), aal2(db.member("6281200000001"))):
        for q in ("select kk_tiket_buat(1, 'hadiah', '')", "select kk_tiket_daftar()", "select kk_tiket_batal('ABCD2345')"):
            with pytest.raises(SqlError):
                db.sql(q, sebagai=siapa)


def test_tabel_tertutup_dan_isian_dibatasi(db):
    o, _ = buat(db)
    m = db.member("6281200000001")
    for t in ("kk_tiket_main", "kk_tiket_coba"):
        with pytest.raises(SqlError):
            db.sql(f"select * from {t}", sebagai=m)
    for q in ("0, 'hadiah', ''", "51, 'jual', ''", "null, 'jual', ''", "1, 'lain', ''", "1, 'jual', repeat('x', 61)"):
        with pytest.raises(SqlError):
            db.sql(f"select kk_tiket_buat({q})", sebagai=o)


def test_tidak_memberi_cap_dan_daftar_terhitung(db):
    o, k = buat(db, 3, "jual")
    m = db.member("6281200000001")
    tukar(db, m, k[0])
    assert db.sql(f"select count(*) from kk_cap_log where member_id = '{m['sub']}'") == [("0",)]
    d = j(db, "select kk_tiket_daftar()", o)
    assert d["rekap"]["jual"] == {"dibuat": 3, "dipakai": 1, "sisa": 2} and len(d["daftar"]) == 3
