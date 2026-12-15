"""Tahap 25: kode klaim kartu koi tampil di HP pemesan online, hanya untuk HP yang memesan dan hanya setelah diterima."""

import pytest

from db import AKAR, Db
from test_pos_checkout import KODE
from test_pos_pesan_online import ANON, bayar_qris, daftar, j, lit, pesan, sudah, t, terima  # noqa: F401  (fixture t)

HP, HP_LAIN = "hpklaimAAAAAAAAAAAAAAAAA", "hpklaimBBBBBBBBBBBBBBBBB"


def status(db, kode, hp="tanpa"):
    arg = "" if hp == "tanpa" else f", {lit(hp)}"
    return j(db, f"select pos_preorder_status({lit(kode)}{arg})", ANON)


def pesan_hp(db, t, nama="Rina"):
    k = pesan(db, [{"variant_id": t.vid, "qty": 2}], nama=nama, hp=HP)["code"]
    sudah(db, k, HP)
    return k


def test_kode_hanya_untuk_hp_pemesan_setelah_lunas(db, t):
    k = pesan_hp(db, t)
    assert status(db, k, HP) == {"status": "menunggu_cek", "reason": None}  # belum diterima
    pid = [p for p in daftar(db, t) if p["code"] == k][0]["id"]
    r = terima(db, t, pid)
    assert "claim_code" not in status(db, k, HP)  # diterima tapi belum lunas: belum ada nota
    t.checkout(bayar_qris(t, r))
    assert status(db, k, HP) == {"status": "diterima", "reason": None, "claim_code": KODE}
    beda, tanpa = status(db, k, HP_LAIN), status(db, k)
    assert beda == tanpa == {"status": "diterima", "reason": None}  # jawaban sama persis, tidak membocorkan apa pun
    assert status(db, k, None) == tanpa


def test_pesanan_ditolak_tanpa_kode(db, t):
    k = pesan_hp(db, t, nama="Budi")
    pid = [p for p in daftar(db, t) if p["code"] == k][0]["id"]
    db.sql(f"select pos_preorder_reject({pid}, 'iseng')", sebagai=t.kasir)
    db.sql(f"update pos_preorders set claim_code = 'ZZZZZZZZZZ' where id = {pid}")  # meski kolom terisi
    assert "claim_code" not in status(db, k, HP)


def test_batal_lalu_jalankan_ulang(db, t):
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap25.sql").read_text())
    assert status(db, "TIDAKADA") == {"status": "kedaluwarsa", "reason": None}
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    n = db.sql("select count(*) from pg_proc where proname = 'pos_preorder_status'")[0][0]
    assert n == "1"
    assert status(db, "TIDAKADA", HP) == {"status": "kedaluwarsa", "reason": None}
