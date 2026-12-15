"""Keuangan gelombang (e) + saran 69 (kolam/keuangan-e.sql): titip catat lewat Claude, pinjam antar kantong, ringkasan Claude."""
import json

import pytest

from db import SqlError
from test_pos_checkout import Toko


def j(db, q, siapa=None):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


@pytest.fixture
def toko(db):
    return Toko(db)


def test_jalur_claude_tertutup_untuk_hp(db, toko):
    for siapa in (toko.kasir, toko.pemilik, db.member("6281200000009")):
        for f in ("keu_draf_tambah('setor', 1000)", "keu_ringkas_claude()"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(f"select {f}", sebagai=siapa)
    for f in ("keu_draf_daftar()", "keu_draf_putus(1, true)", "keu_pinjam_daftar()", "keu_pinjam_catat('ke_pribadi', 1)"):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql(f"select {f}", sebagai=toko.kasir)


def test_draf_baru_masuk_buku_setelah_disetujui(db, toko):
    p = toko.pemilik
    a = int(db.sql("select keu_draf_tambah('belanja_kecil', 12000, null, 'es batu (titip)', null, null, 'pusat')")[0][0])
    b = int(db.sql("select keu_draf_tambah('biaya', 3000000, 'sewa', 'sewa Desember')")[0][0])
    c = int(db.sql("select keu_draf_tambah('setor', 500000)")[0][0])
    assert j(db, "keu_kas_status()", p)["riwayat"] == []                 # belum mengubah buku
    assert len(j(db, "keu_draf_daftar()", p)) == 3
    j(db, f"keu_draf_putus({a}, true)", p)
    j(db, f"keu_draf_putus({b}, true)", p)
    sisa = j(db, f"keu_draf_putus({c}, false)", p)
    assert sisa == []
    assert [r["jenis"] for r in j(db, "keu_kas_status()", p)["riwayat"]] == ["belanja_kecil"]
    assert j(db, "keu_laba_rugi()", p)["biaya"] == {"sewa": 3000000}
    with pytest.raises(SqlError, match="sudah diputuskan"):
        db.sql(f"select keu_draf_putus({a}, true)", sebagai=p)
    with pytest.raises(SqlError, match="pos biaya"):
        db.sql("select keu_draf_tambah('biaya', 1000)")
    with pytest.raises(SqlError, match="bukti"):
        db.sql("select keu_draf_tambah('setor', 1000, null, '', null, 'tidak/ada.jpg')")
    # cadangan_pakai lebih dari saldo → ditolak saat disetujui
    d = int(db.sql("select keu_draf_tambah('cadangan_pakai', 5000)")[0][0])
    with pytest.raises(SqlError, match="tidak cukup"):
        db.sql(f"select keu_draf_putus({d}, true)", sebagai=p)


def test_pinjam_antar_kantong(db, toko):
    p = toko.pemilik
    j(db, "keu_pinjam_catat('ke_pribadi', 300000, 'bayar listrik rumah')", p)
    r = j(db, "keu_pinjam_catat('ke_usaha', 100000, 'talangi gas')", p)
    assert r["usaha_ke_pribadi"] == 300000 and r["pribadi_ke_usaha"] == 100000
    pid = r["terbuka"][0]["id"]
    r = j(db, f"keu_pinjam_selesai({pid}, 'diakui')", p)
    assert r["usaha_ke_pribadi"] == 0
    assert db.sql(f"select selesai from keu_pinjam where id = {pid}") == [("jadi_bagian_pemilik",)]


def test_ringkas_claude(db, toko):
    toko.checkout(toko.payload())
    r = j(db, "keu_ringkas_claude()")
    assert r["omzet"] == 30000 and r["nota"] == 1 and "pribadi" in r["catatan"]
