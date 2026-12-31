"""Hadiah Ajak Teman diatur pemilik (kolam/ajak-hadiah.sql): hak, pemeriksaan, versi sebelumnya, bacaan publik, batal."""
import json

import pytest

from db import AKAR, SqlError, aal2

SIMPAN = "select kk_ajak_hadiah_simpan($a${}$a$, $a${}$a$, {})"


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def kini(db):
    return db.sql("select ajak_hadiah_teman, ajak_hadiah_pengajak from kk_settings where id = 1")[0]


@pytest.fixture
def pemilik(db):
    db.sql("update kk_settings set ajak_hadiah_teman = 'Es teh gratis', ajak_hadiah_pengajak = 'Struk Kenangan (photo receipt) gratis' where id = 1")
    return aal2(db.user("pemilik@x.id", peran="pemilik"))


def test_hanya_pemilik_dua_langkah(db):
    awal = kini(db)
    orang = [db.member("6281200000001"), db.user("kasir@x.id", peran="kasir"), aal2(db.user("admin@x.id", peran="admin")), db.user("pemilik@x.id", peran="pemilik")]
    for siapa in orang:
        for q in ("select kk_ajak_hadiah_baca()", SIMPAN.format("Es teh gratis", "Roti gratis", "true")):
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=siapa)
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select kk__ajak_hadiah()", sebagai=siapa)
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("update kk_settings set ajak_hadiah_teman = 'x' where id = 1", sebagai=siapa)
    for q in ("select kk_ajak_hadiah_baca()", SIMPAN.format("Es teh gratis", "Roti gratis", "true")):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(q, sebagai={"role": "anon"})
    assert kini(db) == awal


def test_memasang_tidak_mengubah_hadiah(db, pemilik):
    db.sql((AKAR / "kolam/ajak-hadiah.sql").read_text(encoding="utf-8"))
    assert kini(db) == ("Es teh gratis", "Struk Kenangan (photo receipt) gratis")
    d = j(db, "select kk_ajak_hadiah_baca()", pemilik)
    assert (d["jenis_teman"], d["jenis_pengajak"], d["lama"], d["min"], d["maks"]) == ("minuman", "booth", None, 20000, 15)


def test_simpan_lalu_kembalikan(db, pemilik):
    d = j(db, SIMPAN.format("  Roti beef gratis ", "Es teh gratis", "false"), pemilik)
    assert (d["teman"], d["pengajak"], d["jenis_teman"]) == ("Roti beef gratis", "Es teh gratis", "roti")
    assert d["lama"] == {"teman": "Es teh gratis", "pengajak": "Struk Kenangan (photo receipt) gratis"}
    # disimpan ulang tanpa perubahan: versi sebelumnya tidak tertimpa
    assert j(db, SIMPAN.format("Roti beef gratis", "Es teh gratis", "false"), pemilik)["lama"] == d["lama"]
    j(db, SIMPAN.format(d["lama"]["teman"], d["lama"]["pengajak"], "false"), pemilik)
    assert kini(db) == ("Es teh gratis", "Struk Kenangan (photo receipt) gratis")


def test_nama_yang_tidak_dikenal_kasir_minta_kepastian(db, pemilik):
    awal = kini(db)
    assert j(db, SIMPAN.format("Gantungan kunci", awal[1], "false"), pemilik) == {"tanya": ["Gantungan kunci"]}
    assert j(db, SIMPAN.format("Gantungan kunci", awal[1], "null"), pemilik) == {"tanya": ["Gantungan kunci"]}
    assert kini(db) == awal
    assert j(db, SIMPAN.format("Gantungan kunci", awal[1], "true"), pemilik)["jenis_teman"] == "bebas"
    # yang sudah pernah disetujui tidak ditanya lagi saat hadiah lain diganti
    assert j(db, SIMPAN.format("Gantungan kunci", "Es teh gratis", "false"), pemilik)["pengajak"] == "Es teh gratis"


def test_isi_ditolak(db, pemilik):
    awal = kini(db)
    for t, a in (("ab", "Es teh gratis"), ("Es teh gratis", ""), ("Es teh gratis", "  "), ("x" * 61, "Es teh gratis"), ("Es teh gratis", "<b>teh</b>"), ("Es teh\ngratis", "Es teh gratis")):
        with pytest.raises(SqlError, match="3 sampai 60 huruf|tidak bisa dipakai"):
            db.sql(SIMPAN.format(t, a, "true"), sebagai=pemilik)
    assert kini(db) == awal


def test_bacaan_publik_hanya_hadiah_dan_minimal(db, pemilik):
    anon = {"role": "anon"}
    assert j(db, "select kk_ajak_publik()", anon) == {"teman": "Es teh gratis", "min": 20000}
    assert j(db, SIMPAN.format("", "Es teh gratis", "false"), pemilik)["teman"] == ""
    assert j(db, "select kk_ajak_publik()", anon) == {"teman": "", "min": 20000}
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select * from kk_settings", sebagai=anon)


def test_batal_dan_pasang_ulang(db, pemilik):
    j(db, SIMPAN.format("Roti beef gratis", "Es teh gratis", "false"), pemilik)
    db.sql((AKAR / "kolam/batal-ajak-hadiah.sql").read_text(encoding="utf-8"))
    assert kini(db) == ("Roti beef gratis", "Es teh gratis")
    assert db.sql("select count(*) from pg_proc where proname in ('kk_ajak_publik', 'kk_ajak_hadiah_simpan', 'kk_ajak_hadiah_baca', 'kk__ajak_hadiah')") == [("0",)]
    for _ in range(2):
        db.sql((AKAR / "kolam/ajak-hadiah.sql").read_text(encoding="utf-8"))
    assert j(db, "select kk_ajak_publik()", {"role": "anon"})["teman"] == "Roti beef gratis"
