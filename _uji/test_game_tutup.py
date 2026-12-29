"""Sakelar tutup game (isi/game-tutup.sql)."""
import json

import pytest

from db import AKAR, SqlError, aal2

BUKAN_GAME = {"admin", "game-bersama", "vendor"}


@pytest.fixture
def bos(db):
    return aal2(db.user("bos@x.id", peran="pemilik"))


def p(db, siapa, q):
    return json.loads(db.sql("select " + q, sebagai=siapa)[0][0])


def baca(db):
    return p(db, {"role": "anon"}, "game_tutup_baca()")


def test_selain_pemilik_ditolak(db, bos):
    admin = db.user("adm@x.id", peran="kasir")
    db.sql(f"select kk_set_peran('{admin['sub']}', 'admin', '[\"booth\",\"cek\"]')", sebagai=bos)
    semua = ("select game_tutup_atur('ludo', true)", "select game_tutup_riwayat()")
    for siapa in (aal2(db.user("tamu@x.id")), aal2(db.user("kasir@x.id", peran="kasir")), aal2(admin), {**bos, "aal": "aal1"}):
        for q in semua:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(q, sebagai=siapa)
    for q in (*semua, "select * from game_tutup", "select * from game_tutup_log"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(q, sebagai={"role": "anon"})
    assert baca(db) == []


def test_tutup_satu_game_lalu_buka(db, bos):
    assert p(db, bos, "game_tutup_atur('ludo', true, ' Dadunya macet, sebentar ya. ')") == {"baru": True}
    assert p(db, bos, "game_tutup_atur('ludo', true, 'Dadunya macet, sebentar ya.')") == {"baru": False}
    assert baca(db) == [{"id": "ludo", "pesan": "Dadunya macet, sebentar ya."}]
    p(db, bos, "game_tutup_atur('ludo', false)")
    assert baca(db) == []
    r = p(db, bos, "game_tutup_riwayat()")
    assert len(r) == 2 and r[0]["oleh"] and r[0]["perubahan"] == [
        {"kunci": "ludo", "nama": "Ludo Karavan", "sebelum": {"tutup": True, "pesan": "Dadunya macet, sebentar ya."}, "sesudah": {"tutup": False, "pesan": ""},
         "sekarang": {"tutup": False, "pesan": ""}}]


@pytest.mark.parametrize("arg, pesan", [("'poker', true", "tidak dikenal"), ("null, true", "tidak dikenal"), ("'ludo', null", "Pilih buka"),
                                        ("'ludo', true, repeat('x', 81)", "80 huruf"), ("'ludo', true, '<b>x</b>'", "tidak bisa dipakai")])
def test_isian_salah_ditolak(db, bos, arg, pesan):
    with pytest.raises(SqlError, match=pesan):
        db.sql(f"select game_tutup_atur({arg})", sebagai=bos)


def test_daftar_sama_dengan_folder_game(db):
    folder = {f.parent.name for f in (AKAR / "kolam").glob("*/index.html")} - BUKAN_GAME
    assert {r[0] for r in db.sql("select id from game_tutup")} == folder


def test_pasang_ulang_dan_batal(db, bos):
    p(db, bos, "game_tutup_atur('ludo', true)")
    setup, batal = ((AKAR / "isi" / f).read_text(encoding="utf-8") for f in ("game-tutup.sql", "batal-game-tutup.sql"))
    db.sql(setup)
    db.sql(batal)
    db.sql(batal)
    db.sql(setup)
    assert baca(db) == [{"id": "ludo", "pesan": ""}]
