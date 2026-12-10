"""Penghitung sumber kunjungan (kolam/sumber.sql): ?dari=cup dicatat tanpa data pribadi, 1x per perangkat/hari, khusus pemilik untuk membaca."""
import json

import pytest

from db import SqlError, aal2

ANON = {"role": "anon"}
HP1 = "0f3c2a9b8d7e6f5a4b3c2d1e0f9a8b7c"
HP2 = "aa11bb22cc33dd44ee55ff6677889900"


def catat(db, sumber, perangkat=HP1, halaman="beranda"):
    db.sql(f"select kk_catat_sumber($s${sumber}$s$, $p${perangkat}$p$, $h${halaman}$h$)", sebagai=ANON)


def ringkas(db, owner):
    return {r["kode"]: r for r in json.loads(db.sql("select kk_sumber_ringkas()", sebagai=owner)[0][0])}


def test_scan_dihitung_sekali_per_perangkat_per_hari(db):
    owner = aal2(db.user("pemilik@x.id", peran="pemilik"))
    catat(db, "cup")
    catat(db, "cup")            # refresh / buka ulang: tidak menambah
    catat(db, "cup", HP2)       # perangkat lain: dihitung
    catat(db, "cup", HP1, "kolam")  # halaman lain dari perangkat sama: dihitung terpisah
    r = ringkas(db, owner)
    assert (r["cup"]["hari_ini"], r["cup"]["h7"], r["cup"]["h30"]) == (3, 3, 3)
    assert r["poster"]["h30"] == 0


def test_sumber_asing_jadi_lain_dan_id_aneh_diabaikan(db):
    owner = aal2(db.user("pemilik@x.id", peran="pemilik"))
    catat(db, "<script>alert(1)</script>")
    catat(db, "flyer-baru-belum-terdaftar", HP2)
    catat(db, "cup", "bukan-id-valid!!")   # diabaikan diam-diam
    catat(db, "CUP", "1234")               # terlalu pendek: diabaikan
    r = ringkas(db, owner)
    assert r["lain"]["hari_ini"] == 2 and r["cup"]["hari_ini"] == 0
    # id perangkat tidak disimpan mentah
    assert db.sql(f"select count(*) from kk_sumber_log where perangkat = '{HP1}'") == [("0",)]


def test_pengunjung_tidak_bisa_baca_atau_tulis_tabel(db):
    catat(db, "cup")
    with pytest.raises(SqlError):
        db.sql("select * from kk_sumber_log", sebagai=ANON)
    with pytest.raises(SqlError):
        db.sql("insert into kk_sumber_log(sumber, hari, perangkat) values ('cup', current_date, 'x')", sebagai=ANON)
    with pytest.raises(SqlError):
        db.sql("insert into kk_sumber_daftar(kode, nama) values ('palsu', 'Palsu')", sebagai=ANON)


def test_ringkasan_khusus_pemilik_dengan_login_2_langkah(db):
    kasir = db.user("kasir@x.id", peran="kasir")
    owner_aal1 = db.user("pemilik@x.id", peran="pemilik")
    member = db.member("6281200000001")
    for siapa in (ANON, kasir, owner_aal1, member):
        with pytest.raises(SqlError):
            db.sql("select kk_sumber_ringkas()", sebagai=siapa)
