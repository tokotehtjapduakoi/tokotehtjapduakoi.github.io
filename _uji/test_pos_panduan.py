"""kasir/panduan.sql: hanya akun Kasir, satu langkah per panggilan, batas per jam, sakelar dan isian pemilik. Isi karangan."""
import json

import pytest

from db import AKAR, SqlError, aal2

FOTO = "data:image/jpeg;base64,/9j/AA=="


@pytest.fixture
def k(db):
    db.sql("insert into pos_panduan(hal, langkah, isi, sebelum_absen) values ('buka', 1, 'A', true), ('jual', 0, 'J', false);"
           "insert into pos_panduan(hal, langkah, isi) select 'jual', n, 'L' || n from generate_series(1, 20) n")
    return {"rina": db.user("rina@x.id", peran="kasir"), "budi": db.user("budi@x.id", peran="kasir"),
            "bos": aal2(db.user("bos@x.id", peran="pemilik")), "luar": db.user("luar@x.id")}


def j(db, q, siapa):
    r = db.sql(f"select {q}", sebagai=siapa)
    return json.loads(r[0][0]) if r and r[0][0] else None


def tolak(db, q, pesan, siapa):
    with pytest.raises(SqlError, match=pesan):
        db.sql(f"select {q}", sebagai=siapa)


def test_siapa_boleh(db, k):
    r = j(db, "pos_panduan_buka('jual', 1)", k["rina"])           # sakelar bawaan nyala, HP tidak perlu disetujui
    assert r["isi"] == "L1" and r["nama"] == "rina@x.id" and "pemilik" not in r
    tolak(db, "pos_panduan_buka('jual', 1)", "Khusus karyawan", k["luar"])
    tolak(db, "pos_panduan_buka('jual', 1)", "permission denied", {"role": "anon"})
    db.sql(f"delete from kk_staff where user_id = '{k['budi']['sub']}'")
    tolak(db, "pos_panduan_buka('jual', 1)", "Khusus karyawan", k["budi"])
    for t in ("pos_panduan", "pos_panduan_baca", "pos_panduan_setelan"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=k["rina"])


def test_hanya_pemilik_mengatur(db, k):
    biasa = {**k["bos"], "aal": "aal1"}
    for q in ("pos_panduan_atur(false)", "pos_panduan_kembalikan()", "pos_panduan_ubah('jual', 1, 'x', null, null)", "pos_panduan_balik('jual', 1)"):
        for s in (k["rina"], biasa, k["luar"]):
            tolak(db, q, "Khusus pemilik", s)


def test_sakelar_dan_kembalikan(db, k):
    assert j(db, "pos_panduan_atur(false, true, 50)", k["bos"])["nyala"] is False
    tolak(db, "pos_panduan_buka('jual', 0)", "sedang ditutup", k["rina"])
    j(db, "pos_panduan_atur()", k["bos"])                          # hanya melihat: tidak menimpa setelan sebelumnya
    r = j(db, "pos_panduan_kembalikan()", k["bos"])
    assert (r["nyala"], r["saat_masuk"], r["batas_jam"]) == (True, False, 40)
    tolak(db, "pos_panduan_atur(null, null, 5)", "batas_jam", k["bos"])


def test_saat_masuk(db, k):
    j(db, "pos_panduan_atur(null, true)", k["bos"])
    tolak(db, "pos_panduan_buka('jual', 1)", "Absen masuk", k["rina"])
    assert j(db, "pos_panduan_buka('buka', 1)", k["rina"])["isi"] == "A"


def test_batas_per_jam(db, k):
    j(db, "pos_panduan_atur(null, null, 10)", k["bos"])
    for n in range(1, 11):
        j(db, f"pos_panduan_buka('jual', {n})", k["rina"])
    tolak(db, "pos_panduan_buka('jual', 11)", "Terlalu banyak", k["rina"])
    assert j(db, "pos_panduan_buka('jual', 3)", k["rina"])["isi"] == "L3"   # yang sudah dibuka boleh diulang
    assert j(db, "pos_panduan_atur()", k["bos"])["baca"][0]["langkah"] == 10


def test_ubah_isi(db, k):
    db.sql(f"select pos_panduan_ubah('jual', 1, ' Judul baru ', '', '{FOTO}')", sebagai=k["bos"])
    r = j(db, "pos_panduan_buka('jual', 1)", k["rina"])
    assert r["isi"] == "L1" and r["ubah"] == {"judul": "Judul baru", "gambar": FOTO}
    db.sql("select pos_panduan_balik('jual', 1)", sebagai=k["bos"])
    assert j(db, "pos_panduan_buka('jual', 1)", k["rina"])["ubah"] is None
    db.sql("select pos_panduan_balik('jual', 1)", sebagai=k["bos"])
    assert j(db, "pos_panduan_buka('jual', 1)", k["bos"])["ubah"]["judul"] == "Judul baru"
    for g in ("https://x.id/a.jpg", "data:image/svg+xml;base64,AA==", "data:text/html;base64,AA=="):
        tolak(db, f"pos_panduan_ubah('jual', 1, 'x', null, '{g}')", "Gambarnya", k["bos"])
    tolak(db, "pos_panduan_ubah('jual', 1, repeat('x', 121), null, null)", "terlalu panjang", k["bos"])
    tolak(db, "pos_panduan_ubah('jual', 0, 'x', null, null)", "tidak ada", k["bos"])


def test_ulang_dan_batal(db, k):
    db.sql((AKAR / "kasir" / "panduan.sql").read_text(encoding="utf-8"))
    assert db.sql("select count(*) from pos_panduan")[0][0] == "22"
    db.sql((AKAR / "kasir" / "batal-panduan.sql").read_text(encoding="utf-8"))
    assert db.sql("select count(*) from pg_proc where proname like 'pos_panduan%'")[0][0] == "0"
