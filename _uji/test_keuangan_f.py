"""Keuangan gelombang (f) + 44, 45, 46, 75 (kolam/keuangan-f.sql): hak keuangan admin, Kenari acara, modal/utang, pajak, neraca."""
import json

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko

TULIS = ["keu_hak_daftar()", "keu_acara_daftar()", "keu_acara_simpan('{}')", "keu_modal_daftar()", "keu_modal_tambah('Kulkas', 1)",
         "keu_utang_tambah('Toko', 1)", "keu_utang_bayar(1, 1)", "keu_pajak()", "keu_gabungan()", "keu_neraca()", "keu_sakelar_set('aset', true)"]


def j(db, q, siapa=None):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


@pytest.fixture
def toko(db):
    return Toko(db)


def admin(db):
    a = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['booth','cek'] where user_id = '{a['sub']}'")
    return a


def test_hanya_pemilik_menulis(db, toko):
    a = admin(db)
    db.sql(f"update kk_staff set keu_tingkat = 3, keu_sampai = now() + interval '1 day' where user_id = '{a['sub']}'")
    for siapa in (toko.kasir, a, {**toko.pemilik, "aal": "aal1"}):
        for f in TULIS:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {f}", sebagai=siapa)


def test_hak_keuangan_bertingkat_berbatas_waktu_dan_dicatat(db, toko):
    p, a = toko.pemilik, admin(db)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select keu_laporan_baca()", sebagai=a)                           # bawaan: mati
    lalu = "(date_trunc('month', current_date) - interval '1 month')::date"
    j(db, "keu_settings_set('{\"gaji_pemilik\": 5000}')", p)
    j(db, f"keu_tutup_buku({lalu})", p)
    j(db, f"keu_hak_set('{a['sub']}', 1, 7)", p)
    r = j(db, "keu_laporan_baca()", a)
    assert "untung_bersih" in r and "bagian_pemilik" not in r and r["kas_di_tangan"] is None and r["modal"] is None
    j(db, f"keu_hak_set('{a['sub']}', 3, 7)", p)
    r = j(db, "keu_laporan_baca()", a)
    assert r["bagian_pemilik"] == 5000 and r["modal"] == 0
    assert j(db, "keu_hak_daftar()", p)["log"][0]["apa"].startswith("laporan ")
    with pytest.raises(SqlError, match="Khusus pemilik"):                       # tanpa kode 2 langkah
        db.sql("select keu_laporan_baca()", sebagai={**a, "aal": "aal1"})
    db.sql(f"update kk_staff set keu_sampai = now() - interval '1 minute' where user_id = '{a['sub']}'")
    with pytest.raises(SqlError, match="Khusus pemilik"):                       # lewat waktu: tertutup sendiri
        db.sql("select keu_laporan_baca()", sebagai=a)
    with pytest.raises(SqlError, match="hanya untuk admin"):
        db.sql(f"select keu_hak_set('{toko.kasir['sub']}', 1)", sebagai=p)
    with pytest.raises(SqlError, match="1 sampai 90"):
        db.sql(f"select keu_hak_set('{a['sub']}', 1, 365)", sebagai=p)


def test_kenari_acara_dan_gabungan(db, toko):
    p = toko.pemilik
    toko.checkout(toko.payload())
    isi = {"nama": "Nikah Rina & Bayu", "tanggal": "2026-12-20", "nilai": 5000000, "dp": 1500000,
           "honor_kru": 800000, "bahan": 300000, "transport": 100000}
    r = j(db, f"keu_acara_simpan($j${json.dumps(isi)}$j$)", p)
    a = r["acara"][0]
    assert a["status"] == "dp" and a["sisa"] == 3500000 and a["untung"] == 3800000 and r["piutang"] == 3500000
    with pytest.raises(SqlError, match="melebihi nilai"):
        db.sql(f"select keu_acara_simpan($j${json.dumps({**isi, 'lunas': 4000000})}$j$)", sebagai=p)
    g = j(db, "keu_gabungan('2026-12-01')", p)
    assert g["kenari"]["acara"] == 1 and g["kenari"]["untung"] == 3800000


def test_modal_utang_aset_neraca_pajak(db, toko):
    p = toko.pemilik
    j(db, "keu_modal_tambah('Karavan', 24000000, 'koi', 48)", p)
    m = j(db, "keu_utang_tambah('Toko alat', 2000000, null)", p)
    assert m["total_modal"] == 24000000 and m["total_utang"] == 2000000 and m["modal"][0]["susut_bulan"] is None   # aset MATI
    m = j(db, f"keu_utang_bayar({m['utang'][0]['id']}, 500000)", p)
    assert m["total_utang"] == 1500000
    with pytest.raises(SqlError, match="melebihi sisa"):
        db.sql(f"select keu_utang_bayar({m['utang'][0]['id']}, 9999999)", sebagai=p)
    j(db, "keu_sakelar_set('aset', true)", p)
    assert j(db, "keu_modal_daftar()", p)["modal"][0]["susut_bulan"] == 500000
    assert j(db, "keu_neraca()", p) == {"nyala": False}                          # neraca MATI
    j(db, "keu_sakelar_set('neraca', true)", p)
    n = j(db, "keu_neraca()", p)
    assert n["kewajiban"]["utang_usaha"] == 1500000 and n["ekuitas"] == n["total_aset"] - 1500000
    assert j(db, "keu_settings_get()", p)["api_nyala"] is False
    toko.checkout(toko.payload())
    t = j(db, "keu_pajak()", p)
    assert t["omzet_setahun"] == 30000 and t["bulan"][0]["pph_05"] == 150
