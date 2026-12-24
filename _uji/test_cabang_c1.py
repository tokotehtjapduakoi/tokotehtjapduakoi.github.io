"""Banyak cabang C1 (RANCANGAN/koi/banyak-cabang/KONTRAK.md): toko sekarang = cabang 1, HP terikat cabang,
kru terdaftar per cabang, fungsi pemilik 2 langkah. Selama cabang aktif hanya satu tidak ada yang berubah."""
import json
import pathlib

import pytest

from db import SqlError, aal2

AKAR = pathlib.Path(__file__).resolve().parent.parent


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def js(x):
    return "$j$" + json.dumps(x) + "$j$::jsonb"


@pytest.fixture
def t(db):
    class T:
        pass
    t = T()
    t.db = db
    t.kasir = db.user("kasir@x.id", peran="kasir")
    t.kasir2 = db.user("kasir2@x.id", peran="kasir")
    t.pemilik = aal2(db.user("pemilik@x.id", peran="pemilik"))
    t.pemilik1 = {**t.pemilik, "aal": "aal1"}
    db.sql("select pos_device_request('dev1','HP Kasir')", sebagai=t.kasir)
    db.sql("select pos_device_decide('dev1', true)", sebagai=t.pemilik)
    return t


def saya(t, siapa=None, dev="dev1"):
    return j(t.db, f"select pos_cabang_saya('{dev}')", siapa or t.kasir)


def tambah(t, **p):
    return int(t.db.sql(f"select pos_cabang_save({js({'nama': 'Cabang Dua', 'kode': 'K2', 'aktif': True, **p})})", sebagai=t.pemilik)[0][0])


def test_toko_sekarang_cabang_1_dan_hp_lama_ikut(t):
    rows = t.db.sql("select id, kode, aktif from pos_cabang order by id")
    assert rows == [("1", "K", "t")]
    assert saya(t) == {"id": 1, "kode": "K", "nama": "Caravan", "banyak": False}
    assert t.db.sql("select cabang_id from pos_devices where id = 'dev1'") == [("1",)]
    # kru tanpa baris kk_staff_cabang tetap boleh selama cabang aktif hanya satu
    assert t.db.sql("select count(*) from kk_staff_cabang") == [("0",)]


def test_hp_belum_disetujui_atau_dicabut_ditolak(t):
    t.db.sql("select pos_device_request('dev2','HP Baru')", sebagai=t.kasir)
    with pytest.raises(SqlError, match="belum disetujui"):
        saya(t, dev="dev2")
    with pytest.raises(SqlError, match="belum disetujui"):
        saya(t, dev="tidak-ada")
    t.db.sql("update pos_devices set revoked_at = now() where id = 'dev1'")
    with pytest.raises(SqlError, match="belum disetujui"):
        saya(t)


def test_bukan_staf_ditolak(t):
    tamu = t.db.user("tamu@x.id")
    with pytest.raises(SqlError, match="Khusus kasir"):
        saya(t, tamu)
    with pytest.raises(SqlError):
        t.db.sql("select pos_cabang_saya('dev1')", sebagai={"role": "anon"})


def test_cabang_kedua_aktif_kru_tanpa_daftar_ditolak_sampai_dicentang(t):
    c2 = tambah(t, aktif=False)
    assert saya(t)["banyak"] is False  # cabang mati tidak dihitung
    t.db.sql(f"select pos_cabang_save({js({'id': c2, 'aktif': True})})", sebagai=t.pemilik)
    with pytest.raises(SqlError, match="belum terdaftar"):
        saya(t)
    t.db.sql(f"select pos_staff_cabang_set('{t.kasir['sub']}', array[1])", sebagai=t.pemilik)
    assert saya(t)["banyak"] is True and saya(t)["id"] == 1
    # HP pindah ke cabang 2: kru yang hanya terdaftar di cabang 1 ditolak
    t.db.sql(f"select pos_device_cabang_set('dev1', {c2})", sebagai=t.pemilik)
    with pytest.raises(SqlError, match="belum terdaftar"):
        saya(t)
    t.db.sql(f"select pos_staff_cabang_set('{t.kasir['sub']}', array[1, {c2}])", sebagai=t.pemilik)
    assert saya(t)["kode"] == "K2"
    # pemilik boleh di semua cabang tanpa didaftarkan
    assert saya(t, t.pemilik)["id"] == c2
    # kru lain tanpa daftar tetap ditolak
    with pytest.raises(SqlError, match="belum terdaftar"):
        saya(t, t.kasir2)
    # kru keliling: semua cabang, termasuk cabang yang dibuat nanti
    t.db.sql(f"select pos_staff_cabang_set('{t.kasir2['sub']}', '{{}}', true)", sebagai=t.pemilik)
    assert saya(t, t.kasir2)["id"] == c2
    c3 = tambah(t, nama="Cabang Tiga", kode="K3")
    t.db.sql(f"select pos_device_cabang_set('dev1', {c3})", sebagai=t.pemilik)
    assert saya(t, t.kasir2)["id"] == c3
    with pytest.raises(SqlError, match="belum terdaftar"):
        saya(t)  # kasir hanya cabang 1 & 2
    L = j(t.db, "select pos_cabang_list()", t.pemilik)
    assert [x["semua"] for x in L[2]["staf"]] == [True]


def test_cabang_mati_ditolak_dan_cabang_terakhir_tidak_bisa_dimatikan(t):
    c2 = tambah(t)
    t.db.sql(f"select pos_device_cabang_set('dev1', {c2})", sebagai=t.pemilik)
    t.db.sql(f"select pos_cabang_save({js({'id': c2, 'aktif': False})})", sebagai=t.pemilik)
    with pytest.raises(SqlError, match="tutup"):
        saya(t, t.pemilik)
    with pytest.raises(SqlError, match="terakhir"):
        t.db.sql(f"select pos_cabang_save({js({'id': 1, 'aktif': False})})", sebagai=t.pemilik)


def test_fungsi_pemilik_wajib_2_langkah_dan_isian_dicek(t):
    for siapa in (t.kasir, t.pemilik1):
        for q in ("select pos_cabang_list()", f"select pos_cabang_save({js({'nama': 'X', 'kode': 'X'})})",
                  "select pos_device_cabang_set('dev1', 1)", f"select pos_staff_cabang_set('{t.kasir['sub']}', array[1])"):
            with pytest.raises(SqlError, match="Khusus pemilik"):
                t.db.sql(q, sebagai=siapa)
    for p, pesan in (({"nama": "X", "kode": "K"}, "dipakai"), ({"nama": "X", "kode": "k-2"}, "Kode"),
                     ({"nama": "", "kode": "Z"}, "Nama"), ({"nama": "X", "kode": "Z", "cabang_id": 3}, "tidak dikenal"),
                     ({"nama": "X", "kode": "Z", "jam_buka": 25}, "Jam"), ({"nama": "X", "kode": "Z", "radius_m": -1}, "Radius"),
                     ({"id": 99, "nama": "X"}, "tidak ada")):
        with pytest.raises(SqlError, match=pesan):
            t.db.sql(f"select pos_cabang_save({js(p)})", sebagai=t.pemilik)
    with pytest.raises(SqlError, match="tidak ada"):
        t.db.sql("select pos_device_cabang_set('dev1', 99)", sebagai=t.pemilik)
    with pytest.raises(SqlError, match="tidak ada"):
        t.db.sql("select pos_device_cabang_set('tidak-ada', 1)", sebagai=t.pemilik)
    tamu = t.db.user("tamu@x.id")
    with pytest.raises(SqlError, match="bukan staf"):
        t.db.sql(f"select pos_staff_cabang_set('{tamu['sub']}', array[1])", sebagai=t.pemilik)
    with pytest.raises(SqlError, match="tidak ada"):
        t.db.sql(f"select pos_staff_cabang_set('{t.kasir['sub']}', array[99])", sebagai=t.pemilik)


def test_daftar_pemilik_dan_publik(t):
    c2 = tambah(t, alamat="Jl. Contoh", lat=-0.5, lng=117.1, jam_buka=10, jam_tutup=22)
    t.db.sql(f"select pos_staff_cabang_set('{t.kasir['sub']}', array[{c2}])", sebagai=t.pemilik)
    L = j(t.db, "select pos_cabang_list()", t.pemilik)
    assert [c["id"] for c in L] == [1, c2]
    assert L[0]["perangkat"] == [{"id": "dev1", "label": "HP Kasir"}] and L[1]["staf"][0]["user_id"] == t.kasir["sub"]
    t.db.sql(f"select pos_cabang_save({js({'nama': 'Mati', 'kode': 'K3', 'aktif': False})})", sebagai=t.pemilik)
    P = j(t.db, "select pos_cabang_publik()", {"role": "anon"})
    assert [c["kode"] for c in P] == ["K", "K2"]
    teks = json.dumps(P)
    assert not any(k in teks for k in ("lat", "lng", "radius", "perangkat", "staf", "dev1"))
    assert P[1]["jam_buka"] == 10 and P[1]["alamat"] == "Jl. Contoh" and P[1]["nama_cetak"] == "Cabang Dua"
    assert P[0]["nama"] == "Caravan" and P[0]["nama_cetak"] == "Caravan Mahakam Lampion Garden"
    t.db.sql(f"select pos_cabang_save({js({'id': 1, 'nama_cetak': ''})})", sebagai=t.pemilik)
    assert j(t.db, "select pos_cabang_publik()", {"role": "anon"})[0]["nama_cetak"] == "Caravan"
    with pytest.raises(SqlError, match="tidak dikenal"):
        t.db.sql(f"select pos_cabang_save({js({'id': 1, 'mitra_id': t.kasir['sub']})})", sebagai=t.pemilik)  # lapis mitra mati


def test_boleh_di_cabang_tanpa_perangkat_untuk_berkas_booth(t):
    c2 = tambah(t)
    t.db.sql(f"select pos_staff_cabang_set('{t.kasir['sub']}', array[1])", sebagai=t.pemilik)
    b = lambda siapa, c: t.db.sql(f"select pos_cabang_boleh({c})", sebagai=siapa)[0][0]
    assert (b(t.kasir, 1), b(t.kasir, c2), b(t.kasir2, 1), b(t.pemilik1, c2)) == ("t", "f", "f", "t")
    assert b(t.db.user("tamu@x.id"), 1) == "f"
    with pytest.raises(SqlError, match="permission denied"):
        t.db.sql("select pos_cabang_boleh(1)", sebagai={"role": "anon"})
    # mitra cabang (data saja, belum ada layar): hanya cabangnya
    mitra = t.db.user("mitra@x.id")
    t.db.sql(f"update pos_cabang set mitra_id = '{mitra['sub']}' where id = {c2}")
    assert (b(mitra, c2), b(mitra, 1)) == ("t", "f")


def test_booth_ikut_cabang_1(t):
    assert t.db.sql("select column_default from information_schema.columns where table_name = 'booth_devices' "
                    "and column_name = 'cabang_id'") == [("1",)]


def test_tabel_tidak_bisa_dibaca_langsung_dan_fungsi_dalam_tertutup(t):
    for tbl in ("pos_cabang", "kk_staff_cabang"):
        with pytest.raises(SqlError, match="permission denied"):
            t.db.sql(f"select * from {tbl}", sebagai=t.kasir)
    with pytest.raises(SqlError, match="permission denied"):
        t.db.sql("select pos__cabang_saya('dev1')", sebagai=t.kasir)


def test_batal_mengembalikan_keadaan(t):
    t.db.sql((AKAR / "kasir" / "batal-cabang-c2.sql").read_text(encoding="utf-8"))  # C2 dibatalkan dulu (bergantung pada C1)
    t.db.sql((AKAR / "kasir" / "batal-cabang-c1.sql").read_text(encoding="utf-8"))
    assert t.db.sql("select to_regclass('public.pos_cabang'), to_regclass('public.kk_staff_cabang')") == [(None, None)]
    assert t.db.sql("select count(*) from information_schema.columns where table_name in ('pos_devices', 'booth_devices') "
                    "and column_name = 'cabang_id'") == [("0",)]
    assert t.db.sql("select count(*) from pg_proc where proname like 'pos%cabang%'") == [("0",)]
    # HP tetap disetujui dan shift tetap bisa dibuka
    t.db.sql("select pos_shift_open('dev1', 0)", sebagai=t.kasir)
