"""Tahap 14: kode undangan karyawan baru, keluarkan karyawan, status keamanan (Atur -> Staf)."""
import json

import pytest

from db import SqlError
from test_pos_shift import Laci, ditolak


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def test_undang_gabung_keluarkan(db):
    laci = Laci(db)
    baru = db.user("baru@x.id")
    pemilik1 = {**laci.pemilik, "aal": "aal1"}
    # hanya pemilik dengan 2 langkah yang boleh mengundang / membaca status
    ditolak(db, "select pos_staff_invite_create('X')", "Khusus pemilik", laci.a)
    ditolak(db, "select pos_staff_invite_create('X')", "Khusus pemilik", pemilik1)
    ditolak(db, "select pos_security_status()", "Khusus pemilik", laci.a)
    und = j(db, "select pos_staff_invite_create('Budi')", laci.pemilik)
    kode = und["code"]
    assert len(kode) == 8 and kode.isdigit() and und["name"] == "Budi"
    # kode tidak disimpan apa adanya
    assert db.sql(f"select count(*) from pos_staff_invites where code_hash = '{kode}'") == [("0",)]
    lain_hp = db.user("hp@x.id")
    salah = "00000000" if kode != "00000000" else "11111111"
    assert db.sql(f"select pos_staff_join('{salah}', '', '081234567890')", sebagai=baru) == [("salah",)]
    assert db.sql(f"select pos_staff_join('{kode[:4]} {kode[4:]}', '', '081234567890')", sebagai=baru) == [("ok",)]
    assert db.sql(f"select role, name, phone from kk_staff where user_id = '{baru['sub']}'") == [("kasir", "Budi", "6281234567890")]
    assert db.sql(f"select pos_staff_join('{kode}', '', '123')", sebagai=lain_hp) == [("hp",)]  # nomor HP wajib benar
    assert db.sql(f"select pos_staff_join('{kode}', '', '081234567890')", sebagai=baru) == [("sudah",)]
    # kode sekali pakai: akun lain tidak bisa memakainya lagi
    lain = db.user("lain@x.id")
    assert db.sql(f"select pos_staff_join('{kode}', '', '081234567890')", sebagai=lain) == [("salah",)]
    # kasir baru memakai HP sendiri dan membuka shift
    db.sql("select pos_device_request('devbaru','HP Budi')", sebagai=baru)
    db.sql("select pos_device_decide('devbaru', true)", sebagai=laci.pemilik)
    s = laci.buka(baru, 50000, device="devbaru")
    st = j(db, "select pos_security_status()", laci.pemilik)
    assert st["kasir_count"] == 3 and st["owner_open_shift"] is False and st["invites"] == []
    orang = {x["name"]: x for x in st["staff"]}
    assert orang["Budi"]["open_shift"] is True and orang["Budi"]["role"] == "kasir"
    assert set(st["missing"]) == {"jam_buka", "lokasi", "batas_laci", "target"}
    # kasir tidak bisa mengeluarkan orang; pemilik tidak bisa mengeluarkan dirinya atau pemilik lain
    ditolak(db, f"select pos_staff_remove('{laci.a['sub']}', 'x')", "Khusus pemilik", baru)
    ditolak(db, f"select pos_staff_remove('{laci.pemilik['sub']}', 'x')", "diri sendiri", laci.pemilik)
    pem2 = db.user("pemilik2@x.id", peran="pemilik")
    ditolak(db, f"select pos_staff_remove('{pem2['sub']}', 'x')", "Pemilik lain", laci.pemilik)
    hasil = j(db, f"select pos_staff_remove('{baru['sub']}', 'berhenti')", laci.pemilik)
    assert hasil == {"name": "Budi", "shifts": 1, "devices": 1}
    assert db.sql(f"select count(*) from kk_staff where user_id = '{baru['sub']}'") == [("0",)]
    assert db.sql(f"select closed_at is not null, forced_reason from pos_shifts where id = {s['id']}") == [
        ("t", "Karyawan dikeluarkan: berhenti")]
    assert db.sql("select revoked_at is not null from pos_devices where id = 'devbaru'") == [("t",)]
    # HP bersama (dev1, didaftarkan kasir a) tidak ikut diblokir
    assert db.sql("select revoked_at is null from pos_devices where id = 'dev1'") == [("t",)]
    # mantan kasir: tidak bisa apa-apa lagi
    ditolak(db, "select pos_me('devbaru')", "Khusus kasir", baru)
    ditolak(db, f"select pos_staff_remove('{baru['sub']}', 'x')", "Staf tidak ada", laci.pemilik)
    assert db.sql("select count(*) from pos_audit where tbl = 'kk_staff' and action in ('undang','gabung','keluarkan')") == [("3",)]


def test_keluarkan_tanpa_blokir_hp(db):
    laci = Laci(db)  # dev1 didaftarkan kasir a
    hasil = j(db, f"select pos_staff_remove('{laci.a['sub']}', '', false)", laci.pemilik)
    assert hasil["devices"] == 0
    assert db.sql("select revoked_at is null from pos_devices where id = 'dev1'") == [("t",)]


def test_hp_yang_sedang_dipakai_kasir_lain_tidak_diblokir(db):
    laci = Laci(db)
    laci.buka(laci.b, 0)  # b berjualan di dev1 yang didaftarkan a
    hasil = j(db, f"select pos_staff_remove('{laci.a['sub']}', 'x')", laci.pemilik)
    assert hasil["devices"] == 0


def test_batas_percobaan_dan_kedaluwarsa(db):
    laci = Laci(db)
    tamu = db.user("tamu@x.id")
    kode = j(db, "select pos_staff_invite_create('')", laci.pemilik)["code"]
    db.sql("update pos_staff_invites set expires_at = now() - interval '1 minute'")
    assert db.sql(f"select pos_staff_join('{kode}', 'Tamu', '081234567890')", sebagai=tamu) == [("salah",)]
    for _ in range(4):
        db.sql("select pos_staff_join('12345678', '', '081234567890')", sebagai=tamu)
    assert db.sql("select pos_staff_join('12345678', '', '081234567890')", sebagai=tamu) == [("tunggu",)]
    # setelah satu jam boleh mencoba lagi
    db.sql("update pos_staff_join_tries set at = at - interval '2 hours'")
    kode2 = j(db, "select pos_staff_invite_create('')", laci.pemilik)["code"]
    assert db.sql(f"select pos_staff_join('{kode2}', 'Tamu', '081234567890')", sebagai=tamu) == [("ok",)]
    assert db.sql(f"select name from kk_staff where user_id = '{tamu['sub']}'") == [("Tamu",)]


def test_status_akun_pemilik_dipakai_jualan(db):
    laci = Laci(db)
    s = laci.buka(laci.pemilik, 0)
    laci.jual(laci.pemilik, s["id"], 15000)
    st = j(db, "select pos_security_status()", laci.pemilik)
    assert st["owner_open_shift"] is True and st["owner_notas_7d"] == 1
