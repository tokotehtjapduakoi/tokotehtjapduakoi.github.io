"""Keuangan gelombang (c) + saran 73 (kolam/keuangan-c.sql): tagihan rutin, anggaran, cadangan, arus kas, ringkasan pagi."""
import json

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko
from test_pos_shift import Laci

FUNGSI = ["keu_rencana()", "keu_pagi()", "keu_rutin_simpan('{}')", "keu_rutin_hapus(1)", "keu_rutin_bayar(1)",
          "keu_anggaran_set('bahan', 30)", "keu_cadangan_catat('sisih', 1)", "keu_saldo_usaha_set(1)"]


def j(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


def rutin(db, p, nama="Sewa karavan", pos="sewa", jumlah=3000, hari=5):
    return j(db, f"keu_rutin_simpan($j${json.dumps({'nama': nama, 'pos': pos, 'jumlah': jumlah, 'hari': hari})}$j$)", p)


@pytest.fixture
def laci(db):
    return Laci(db)


def test_hanya_pemilik(db, laci):
    admin = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['booth','cek'] where user_id = '{admin['sub']}'")
    for siapa in (laci.a, admin, {**laci.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        for f in FUNGSI:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {f}", sebagai=siapa)
    for t in ("keu_rutin", "keu_rutin_bayar", "keu_anggaran", "keu_cadangan"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(f"select * from {t}", sebagai=laci.a)


def test_tagihan_rutin_dibayar_masuk_laba_rugi(db, laci):
    p = laci.pemilik
    r = rutin(db, p)
    t = r["tagihan"][0]
    assert t["nama"] == "Sewa karavan" and t["dibayar"] is False and r["biaya_tetap"] == 3000
    r = j(db, f"keu_rutin_bayar({t['id']})", p)
    assert r["tagihan"][0]["dibayar"] is True
    assert j(db, "keu_laba_rugi()", p)["biaya"] == {"sewa": 3000}
    with pytest.raises(SqlError, match="Sudah ditandai"):
        db.sql(f"select keu_rutin_bayar({t['id']})", sebagai=p)
    for isi, pesan in (({"nama": "x", "pos": "sewa", "jumlah": 1, "hari": 5}, "2-60"),
                       ({"nama": "Sewa", "pos": "sewa", "jumlah": 1, "hari": 31}, "1-28"),
                       ({"nama": "Sewa", "pos": "sewa", "jumlah": "satu", "hari": 1}, "angka")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select keu_rutin_simpan($j${json.dumps(isi)}$j$)", sebagai=p)


def test_anggaran_status_dan_ringkasan_pagi(db):
    t = Toko(db)
    p = t.pemilik
    t.checkout(t.payload())                                     # omzet 30.000
    j(db, "keu_biaya_tambah(current_date, 'promo', 9000, 'brosur')", p)
    r = j(db, "keu_anggaran_set('promo', null, 10000)", p)
    a = {x["pos"]: x for x in r["anggaran"]}
    assert a["promo"]["pakai"] >= 9000 and a["promo"]["status"] in ("dekat", "lewat")
    assert a["bahan"]["batas"] == 10500                         # bawaan 35% omzet
    with pytest.raises(SqlError, match="bukan dua-duanya"):
        db.sql("select keu_anggaran_set('sewa', 10, 1000)", sebagai=p)
    saran = j(db, "keu_pagi()", p)["saran"]
    assert any("Anggaran promo" in s["teks"] for s in saran)
    # hapus anggaran
    assert "promo" not in {x["pos"] for x in j(db, "keu_anggaran_set('promo')", p)["anggaran"]}


def test_cadangan_dan_arus_kas(db, laci):
    p = laci.pemilik
    rutin(db, p, jumlah=4000, hari=1)
    r = j(db, "keu_saldo_usaha_set(10000, 2)", p)
    assert r["cadangan"]["target"] == 8000 and r["cadangan"]["target_bulan"] == 2
    ak = r["arus_kas"]
    assert ak["saldo_awal"] == 10000 and ak["terendah"] <= 6000 and ak["kurang"] is False
    j(db, "keu_cadangan_catat('sisih', 5000, 'dari untung November')", p)
    r = j(db, "keu_cadangan_catat('pakai', 2000, 'servis kulkas')", p)
    assert r["cadangan"]["saldo"] == 3000 and len(r["cadangan"]["riwayat"]) == 2
    with pytest.raises(SqlError, match="tidak cukup"):
        db.sql("select keu_cadangan_catat('pakai', 999999)", sebagai=p)
    # saldo kecil + tagihan besar → arus kas minus → saran di ringkasan pagi
    rutin(db, p, nama="Cicilan alat", pos="lain", jumlah=50000, hari=2)
    r = j(db, "keu_saldo_usaha_set(1000)", p)
    assert r["arus_kas"]["kurang"] is True
    assert any("minus" in s["teks"] for s in j(db, "keu_pagi()", p)["saran"])


def test_hapus_tagihan_biaya_tetap_tetap_ada(db, laci):
    p = laci.pemilik
    rid = rutin(db, p)["tagihan"][0]["id"]
    j(db, f"keu_rutin_bayar({rid})", p)
    r = j(db, f"keu_rutin_hapus({rid})", p)
    assert r["tagihan"] == [] and j(db, "keu_laba_rugi()", p)["biaya"] == {"sewa": 3000}


def test_arus_kas_hitung_tagihan_jatuh_tempo_hari_ini(db, laci):
    p = laci.pemilik
    hari = int(db.sql("select least(extract(day from (now() at time zone 'Asia/Makassar'))::int, 28)")[0][0])
    rutin(db, p, jumlah=3000, hari=hari)
    r = j(db, "keu_saldo_usaha_set(10000)", p)
    assert r["arus_kas"]["terendah"] <= 7000
