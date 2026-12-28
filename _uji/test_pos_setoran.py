"""Setoran laci: uang tinggal diatur pemilik, sisanya diserahkan kru saat tutup toko, diterima pemilik."""
import json

import pytest

from db import AKAR, Db
from test_pos_shift import Laci, ditolak


@pytest.fixture
def laci(db):
    return Laci(db)


def rpc(db, q, siapa):
    r = db.sql(f"select {q}", sebagai=siapa)[0][0]
    return json.loads(r) if r else None


def atur(db, laci, n):
    return rpc(db, f"pos_setoran_atur({n})", laci.pemilik)


def mismatch(db, laci):
    return [s["start_mismatch"] for s in rpc(db, "pos_report()", laci.pemilik)["shifts"]]


def test_mati_sebelum_diatur(db, laci):
    laci.buka(laci.a, 100000)
    laci.tutup(laci.a, 900000, False)
    assert rpc(db, "pos_setoran_saya()", laci.a) is None
    assert rpc(db, "pos_setoran()", laci.pemilik) == {"tinggal": None, "kurang": 0, "menunggu": []}


def test_serah_terima_lalu_modal_besok_cocok(db, laci):
    assert atur(db, laci, 300000)["tinggal"] == 300000
    s = laci.buka(laci.a, 300000)
    laci.tutup(laci.a, 900000, False)
    assert rpc(db, "pos_setoran_saya()", laci.a) == {"serah": 600000, "tinggal": 300000, "diterima": False}
    assert rpc(db, "pos_setoran_saya()", laci.b) is None
    (m,) = rpc(db, "pos_setoran()", laci.pemilik)["menunggu"]
    assert (m["shift_id"], m["jumlah"], m["kasir"]) == (s["id"], 600000, "a@x.id")
    # pemilik baru sempat menekan sesudah toko dibuka lagi
    laci.buka(laci.b, 300000)
    assert mismatch(db, laci) == [False, True]
    assert rpc(db, f"pos_setoran_terima({s['id']}, 600000)", laci.pemilik) == {"diterima": 600000, "selisih": 0}
    assert mismatch(db, laci) == [False, False]
    assert db.sql("select kind, amount, after_close, reason, photo_path is not null from pos_cash_moves") == [
        ("ambil", "600000", "t", "Setoran tutup toko", "t")]
    assert rpc(db, "pos_setoran()", laci.pemilik)["menunggu"] == []
    ditolak(db, f"select pos_setoran_terima({s['id']}, 600000)", "sudah diterima", laci.pemilik)


def test_diterima_kurang_hanya_pemilik_yang_tahu(db, laci):
    atur(db, laci, 300000)
    s = laci.buka(laci.a, 300000)
    laci.tutup(laci.a, 900000, False)
    assert rpc(db, f"pos_setoran_terima({s['id']}, 550000)", laci.pemilik)["selisih"] == -50000
    assert rpc(db, "pos_setoran_saya()", laci.a) == {"serah": 0, "tinggal": 300000, "diterima": True}


def test_laci_kurang_dari_uang_tinggal(db, laci):
    atur(db, laci, 300000)
    laci.buka(laci.a, 200000)
    laci.tutup(laci.a, 240000, False)
    assert rpc(db, "pos_setoran_saya()", laci.a) == {"serah": 0, "tinggal": 240000, "diterima": False}
    assert rpc(db, "pos_setoran()", laci.pemilik) == {"tinggal": 300000, "kurang": 60000, "menunggu": []}


def test_ambil_kas_manual_mengurangi_setoran(db, laci):
    atur(db, laci, 300000)
    s = laci.buka(laci.a, 300000)
    laci.tutup(laci.a, 900000, False)
    f = laci.foto(laci.pemilik)
    rpc(db, f"pos_cash_move('ambil', 200000, 'Ambil pribadi', '{f}')", laci.pemilik)
    assert rpc(db, "pos_setoran()", laci.pemilik)["menunggu"][0]["jumlah"] == 400000
    ditolak(db, f"select pos_setoran_terima({s['id']}, 700001)", "Lebih besar", laci.pemilik)


def test_toko_dibuka_lagi_dengan_semua_uang(db, laci):
    atur(db, laci, 300000)
    s = laci.buka(laci.a, 300000)
    laci.tutup(laci.a, 900000, False)
    laci.buka(laci.a, 900000)
    assert rpc(db, "pos_setoran()", laci.pemilik)["menunggu"] == []
    ditolak(db, f"select pos_setoran_terima({s['id']}, 600000)", "tidak menunggu", laci.pemilik)
    assert rpc(db, "pos_setoran_saya()", laci.a) is None


def test_ganti_kasir_tanpa_setoran(db, laci):
    atur(db, laci, 300000)
    laci.buka(laci.a, 300000)
    laci.tutup(laci.a, 900000, True)
    assert rpc(db, "pos_setoran_saya()", laci.a) is None
    assert rpc(db, "pos_setoran()", laci.pemilik)["menunggu"] == []


def test_izin(db, laci):
    for q in ("pos_setoran()", "pos_setoran_atur(1)", "pos_setoran_terima(1, 1)"):
        ditolak(db, f"select {q}", "Khusus pemilik", laci.a)
        ditolak(db, f"select {q}", "Khusus pemilik", {**laci.pemilik, "aal": "aal1"})
        ditolak(db, f"select {q}", "permission denied", {"role": "anon"})
    ditolak(db, "select pos_setoran_atur(-1)", "tidak valid", laci.pemilik)
    ditolak(db, "select pos_setoran_terima(999, 1)", "tidak ada", laci.pemilik)
    ditolak(db, "select pos_setoran_saya()", "Khusus kasir", db.user("tamu@x.id"))
    assert atur(db, laci, "null")["tinggal"] is None


def test_pasang_dua_kali_dan_batal_tidak_mengganggu_tambalan_lain(db):
    isi = "select prosrc from pg_proc where proname = 'pos_shift_close'"
    pasang = (AKAR / "kasir" / "setoran-laci.sql").read_text(encoding="utf-8")
    awal = db.sql(isi)[0][0]
    assert "pos__lanjut" in awal and "laci_tinggal" in awal
    Db._psql(db.nama, pasang)
    assert db.sql(isi)[0][0] == awal
    Db._psql(db.nama, (AKAR / "kasir" / "batal-setoran-laci.sql").read_text(encoding="utf-8"))
    batal = db.sql(isi)[0][0]
    assert "pos__lanjut" in batal and "laci_tinggal" not in batal
    Db._psql(db.nama, pasang)
    assert db.sql(isi)[0][0] == awal
