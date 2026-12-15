"""Mesin promo (kolam/promo.sql): syarat, kelipatan, kode, sasaran, kuota, anggaran, favorit untuk Kasir."""
import json

import pytest

from db import SqlError, aal2

JAM = "(now() at time zone 'Asia/Makassar')"


def pemilik(db):
    return aal2(db.user("pemilik@x.id", peran="pemilik"))


def simpan(db, p, **k):
    dasar = {"nama": "Promo uji", "aktif": True, "hadiah_jenis": "rupiah", "hadiah_nilai": 4000, "kuota_bulan": 10}
    dasar.update(k)
    return int(db.sql(f"select kk_promo_simpan($j${json.dumps(dasar)}$j$::jsonb)", sebagai=p)[0][0])


def berlaku(db, member, total, kode=None):
    m = f"'{member['sub']}'" if member else "null"
    k = f"'{kode}'" if kode else "null"
    return json.loads(db.sql(f"select kk_promo_berlaku({m}, {total}, now(), {k})")[0][0])


def nyala(db):
    db.sql("update kk_program set value = 1 where key = 'promo_aktif'")


def test_mati_secara_bawaan_dan_saklar_mesin(db):
    p = pemilik(db)
    simpan(db, p)
    assert berlaku(db, None, 50000) == []          # mesin mati
    nyala(db)
    assert [x["diskon"] for x in berlaku(db, None, 50000)] == [4000]
    simpan(db, p, nama="Tanpa kuota", kuota_bulan=0)
    assert len(berlaku(db, None, 50000)) == 1      # kuota 0 = belum siap


def test_min_belanja_kelipatan_dan_persen_dibatasi(db):
    nyala(db)
    p = pemilik(db)
    simpan(db, p, nama="Kelipatan", kelipatan=50000, hadiah_nilai=5000)
    simpan(db, p, nama="Persen", hadiah_jenis="persen", hadiah_nilai=10, maks_diskon=7000, min_belanja=30000)
    assert berlaku(db, None, 20000) == []
    d = {x["nama"]: x["diskon"] for x in berlaku(db, None, 120000)}
    assert d == {"Kelipatan": 10000, "Persen": 7000}


def test_hari_dan_jam(db):
    nyala(db)
    p = pemilik(db)
    jam = int(db.sql(f"select extract(hour from {JAM})::int")[0][0])
    hari = int(db.sql(f"select extract(isodow from {JAM})::int")[0][0])
    simpan(db, p, nama="Sekarang", hari=[hari], jam_dari=jam, jam_sampai=(jam + 1) % 24 or 24)
    simpan(db, p, nama="Besok", hari=[hari % 7 + 1])
    assert [x["nama"] for x in berlaku(db, None, 30000)] == ["Sekarang"]


def test_kode_sasaran_member_dan_kuota_per_member(db):
    nyala(db)
    p = pemilik(db)
    i = simpan(db, p, nama="Kode IG", kode="KOIIG", hadiah_jenis="produk", hadiah_produk="Roti setengah harga", per_member_bulan=1)
    m = db.member("6281600000001")
    assert berlaku(db, m, 30000) == []
    assert berlaku(db, None, 30000, "KOIIG") == []      # kode butuh member
    assert berlaku(db, m, 30000, "koiig")[0]["produk"] == "Roti setengah harga"
    assert json.loads(db.sql(f"select kk_promo_pakai({i}, '{m['sub']}', 'POS-1', 30000, 'KOIIG')")[0][0])["id"] == i
    assert berlaku(db, m, 30000, "KOIIG") == []          # 1x per member per bulan
    assert db.sql(f"select kk_promo_pakai({i}, '{m['sub']}', 'POS-2', 30000, 'KOIIG')") == [(None,)]


def test_tarikan_masuk_dan_kuota_bulan_habis(db):
    nyala(db)
    p = pemilik(db)
    i = simpan(db, p, nama="Bonus tarikan", hadiah_jenis="tarikan", hadiah_nilai=2, kuota_bulan=1)
    m = db.member("6281600000001")
    db.sql(f"select kk_promo_pakai({i}, '{m['sub']}', 'POS-1', 50000)")
    assert db.sql(f"select bonus_pulls from kk_members where user_id = '{m['sub']}'") == [("2",)]
    assert berlaku(db, None, 50000) == []


def test_berhenti_sendiri_saat_anggaran_habis(db):
    nyala(db)
    p = pemilik(db)
    i = simpan(db, p, biaya_per_pakai=6000)
    db.sql("select kk_anggaran_promo_set(10000)", sebagai=p)
    db.sql(f"select kk_promo_pakai({i}, null, 'POS-1', 30000)")
    assert len(berlaku(db, None, 30000)) == 1           # 6rb < 10rb
    db.sql(f"select kk_promo_pakai({i}, null, 'POS-2', 30000)")
    assert berlaku(db, None, 30000) == []               # 12rb >= 10rb


def test_sasaran_kelompok_mati_sampai_dinyalakan(db):
    nyala(db)
    p = pemilik(db)
    simpan(db, p, nama="Harga Sahabat", sasaran="kelompok")
    m = db.member("6281600000001")
    db.sql(f"update kk_members set sahabat_sampai = current_date + 10 where user_id = '{m['sub']}'")
    assert berlaku(db, m, 30000) == []
    db.sql("update kk_program set value = 1 where key = 'harga_kelompok_aktif'")
    assert len(berlaku(db, m, 30000)) == 1


def test_member_cek_kode_dibatasi_dan_tidak_bisa_kelola(db):
    nyala(db)
    p = pemilik(db)
    simpan(db, p, kode="KOITT")
    m = db.member("6281600000001")
    assert json.loads(db.sql("select kk_promo_kode_cek('koi tt')", sebagai=m)[0][0])["ok"] is True
    for _ in range(9):
        db.sql("select kk_promo_kode_cek('SALAH1')", sebagai=m)
    with pytest.raises(SqlError, match="Terlalu banyak"):
        db.sql("select kk_promo_kode_cek('KOITT')", sebagai=m)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("""select kk_promo_simpan('{"nama":"x","hadiah_jenis":"rupiah"}'::jsonb)""", sebagai=m)
    with pytest.raises(SqlError):
        db.sql("select kk_promo_berlaku(null, 1, now(), null)", sebagai=m)
    assert "KOITT" not in db.sql("select kk_promo_saya()::text", sebagai=m)[0][0]


def test_favorit_dan_catatan_untuk_kru(db):
    m = db.member("6281600000001")
    db.sql("select kk_catatan_set('  gula   setengah,  es sedikit ')", sebagai=m)
    kasir = db.user("kasir@x.id", peran="kasir")
    f = json.loads(db.sql("select kk_favorit_member('6281600000001')", sebagai=kasir)[0][0])
    assert (f["catatan"], f["favorit"]) == ("gula setengah, es sedikit", [])
    with pytest.raises(SqlError, match="Khusus kru"):
        db.sql("select kk_favorit_member('6281600000001')", sebagai=m)
