"""Tahap 39 (anti-curang, audit 24 Des): nota offline lebih murah, akun pemilik tanpa 2 langkah, cetak ulang tercatat."""
import json

import pytest

from db import SqlError, aal2
from test_pos_shift import Laci, ditolak


@pytest.fixture
def laci(db):
    return Laci(db)


def nota(db, kasir, shift, total, server_total, mismatch):
    mid = db.sql("select id from pos_pay_methods where kind='tunai' limit 1")[0][0]
    (nid,) = db.sql(
        "insert into pos_notas(id, no, cashier, device, shift_id, client_at, offline, subtotal, total, server_total, "
        f"price_mismatch, method_id, photo_path) values (gen_random_uuid(), 'X'||floor(random()*1e6)::text, "
        f"'{kasir['sub']}', 'dev1', {shift}, now(), true, {total}, {total}, {server_total}, {str(mismatch).lower()}, "
        f"{mid}, 'f'||random()::text) returning id")[0]
    return nid


def test_nota_offline_lebih_murah_dihitung_harga_server(db, laci):
    sh = laci.buka(laci.a, 100000)["id"]
    nota(db, laci.a, sh, 10000, 25000, True)   # HP mengirim Rp10rb, server menghitung Rp25rb
    nota(db, laci.a, sh, 30000, 25000, True)   # lebih mahal dari server: tetap pakai yang diterima
    nota(db, laci.a, sh, 15000, 15000, False)
    assert db.sql(f"select pos_shift_expected({sh})")[0][0] == str(100000 + 25000 + 30000 + 15000)


def test_pemilik_tanpa_2_langkah_tidak_bisa_buka_toko(db, laci):
    p1 = {**laci.pemilik, "aal": "aal1"}
    ditolak(db, "select pos_shift_open('dev1', 0)", "verifikasi 2 langkah", p1)
    assert laci.buka(laci.pemilik, 0)["id"]  # dengan 2 langkah: boleh


def test_pemilik_tanpa_2_langkah_tidak_bisa_terima_serah(db, laci):
    sh = laci.buka(laci.a, 50000)["id"]
    laci.tutup(laci.a, 50000, True)
    ditolak(db, "select pos_shift_receive('dev1', 50000)", "verifikasi 2 langkah", {**laci.pemilik, "aal": "aal1"})
    assert laci.terima(laci.b, 50000)["shift"]["cash_start"] == 50000  # kasir biasa tidak berubah


def test_kasir_biasa_tetap_bisa_buka_toko(db, laci):
    assert laci.buka(laci.a, 0)["id"]


def test_cetak_ulang_tercatat_dan_laporan_khusus_pemilik(db, laci):
    sh = laci.buka(laci.a, 0)["id"]
    nid = nota(db, laci.a, sh, 15000, 15000, False)
    for _ in range(2):
        db.sql(f"select pos_cetak_ulang_catat('{nid}', 'dev1')", sebagai=laci.a)
    db.sql(f"select pos_cetak_ulang_catat('{nid}', 'dev1')", sebagai=laci.b)
    r = json.loads(db.sql("select pos_cetak_ulang_laporan(null)", sebagai=laci.pemilik)[0][0])
    per = {x["kasir"]: x["jumlah"] for x in r["per_kasir"]}
    assert per == {"a@x.id": 2, "b@x.id": 1}
    assert len(r["daftar"]) == 3
    ditolak(db, "select pos_cetak_ulang_laporan(null)", "Khusus pemilik", laci.a)
    ditolak(db, "select pos_cetak_ulang_laporan(null)", "Khusus pemilik", {**laci.pemilik, "aal": "aal1"})


def test_cetak_ulang_ditolak_untuk_bukan_staf_dan_nota_palsu(db, laci):
    tamu = db.user("tamu@x.id")
    sh = laci.buka(laci.a, 0)["id"]
    nid = nota(db, laci.a, sh, 15000, 15000, False)
    ditolak(db, f"select pos_cetak_ulang_catat('{nid}', 'dev1')", "Khusus kasir", tamu)
    ditolak(db, "select pos_cetak_ulang_catat(gen_random_uuid(), 'dev1')", "Nota tidak ada", laci.a)
    ditolak(db, f"select pos_cetak_ulang_catat('{nid}', repeat('x', 65))", "Perangkat tidak valid", laci.a)


def test_tabel_cetak_ulang_tertutup(db, laci):
    with pytest.raises(SqlError):
        db.sql("select * from pos_cetak_ulang", sebagai=laci.a)
