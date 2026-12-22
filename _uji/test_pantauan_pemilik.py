"""Pantauan pemilik dua usaha (kolam/pantauan-pemilik.sql): hanya pemilik + 2 langkah, omzet Kenari otomatis dari
Pesanan & Uang Kenari (tiruan: _uji/kenari_tiruan.sql), ketikan pemilik menimpa, maks 3 peringatan, batal bersih."""
import json
from pathlib import Path

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko


def j(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


@pytest.fixture
def toko(db):
    return Toko(db)


def pesanan(db, tgl, total, status="terkunci"):
    return db.sql(f"insert into kenari.pesanan(klien_nama, tanggal_acara, total, status) "
                  f"values ('Bu A', '{tgl}', {total}, '{status}') returning id")[0][0]


def tagihan(db, pid, jenis, jumlah, tempo):
    return db.sql(f"insert into kenari.tagihan(pesanan_id, jenis, jumlah, jatuh_tempo) "
                  f"values ('{pid}', '{jenis}', {jumlah}, '{tempo}') returning id")[0][0]


def bayar(db, tid, jumlah, status="cocok", waktu="2026-11-10 10:00+08"):
    db.sql(f"insert into kenari.pembayaran(tagihan_id, jumlah, status, dibuat) values ('{tid}', {jumlah}, '{status}', '{waktu}')")


def test_hanya_pemilik(db, toko):
    admin = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['booth','cek'] where user_id = '{admin['sub']}'")
    kenari_saja = aal2(db.user("kenari@x.id"))                       # pemilik Kenari tanpa peran pemilik Koi
    db.sql(f"insert into kenari.pemilik(user_id) values ('{kenari_saja['sub']}')")
    for siapa in (toko.kasir, admin, kenari_saja, {**toko.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        with pytest.raises(SqlError, match="Khusus pemilik"):
            db.sql("select keu_dua_usaha()", sebagai=siapa)
    for siapa in (toko.kasir, admin, toko.pemilik):                    # pembantu dalam tidak bisa dipanggil langsung
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select keu__kenari(current_date)", sebagai=siapa)
    with pytest.raises(SqlError, match="permission denied"):            # admin Koi tidak membaca tabel Kenari
        db.sql("select * from kenari.pembayaran", sebagai=admin)


def test_kenari_otomatis_dan_koreksi(db, toko):
    p = toko.pemilik
    pid = pesanan(db, "2026-11-20", 10_000_000)
    dp = tagihan(db, pid, "dp", 3_000_000, "2026-11-05")
    lunas = tagihan(db, pid, "pelunasan", 7_000_000, "2026-11-18")
    jam = tagihan(db, pid, "jaminan", 500_000, "2026-11-18")
    bayar(db, dp, 3_000_000)
    bayar(db, jam, 500_000)                                            # jaminan bukan omzet
    bayar(db, lunas, 2_000_000, status="menunggu")                     # belum dicek → bukan omzet
    bayar(db, lunas, 1_000_000, status="ditolak")
    bayar(db, dp, 999, waktu="2026-10-31 23:30+08")                    # bulan lalu (WITA)
    j(db, """keu_acara_simpan('{"nama":"Nikah A","tanggal":"2026-11-20","honor_kru":500000,"bahan":200000}')""", p)
    d = j(db, "keu_dua_usaha('2026-11-01')", p)
    k = d["kenari"]
    assert (k["masuk"], k["omzet"], k["sumber"], k["omzet_kosong"]) == (3_000_000, 3_000_000, "dari pesanan", False)
    assert (k["biaya"], k["untung"], k["acara"], k["nilai_pesanan"]) == (700_000, 2_300_000, 1, 10_000_000)
    assert k["omzet_lalu"] == 999 and k["menunggu"] == 1 and k["piutang"] == 7_000_000
    g = j(db, "keu_gabungan('2026-11-01')", p)                          # Usaha memakai angka yang sama
    assert g["kenari"]["omzet"] == 3_000_000 and g["kenari"]["sumber"] == "dari pesanan"
    j(db, "keu_kenari_omzet_set('2026-11-01', 3_200_000)", p)          # ketikan = koreksi, menimpa
    k = j(db, "keu_dua_usaha('2026-11-01')", p)["kenari"]
    assert (k["omzet"], k["sumber"], k["masuk"]) == (3_200_000, "diketik", 3_000_000)
    assert j(db, "keu_dua_usaha('2026-11-01')", p)["total"]["untung"] == k["untung"] + j(db, "keu_laba_rugi('2026-11-01')", p)["untung_bersih"]


def test_batal_pesanan_tidak_dihitung(db, toko):
    pid = pesanan(db, "2026-11-20", 5_000_000, status="batal")
    tagihan(db, pid, "dp", 1_000_000, "2000-01-01")
    k = j(db, "keu_dua_usaha('2026-11-01')", toko.pemilik)["kenari"]
    assert (k["acara"], k["piutang"], k["lewat"]) == (0, 0, 0)


def test_peringatan_maks_tiga_merah_dulu(db, toko):
    p = toko.pemilik
    for n in ("papan", "janji"):
        j(db, f"keu_sakelar_set('{n}', true)", p)
    j(db, "keu_janji_simpan('Bu X', 100000, '2021-01-02')", p)          # kuning
    pid = pesanan(db, "2099-01-01", 2_000_000)
    t = tagihan(db, pid, "dp", 1_000_000, "2000-01-01")                 # merah: tagihan klien lewat
    bayar(db, t, 100_000, status="menunggu")                            # kuning: bukti menunggu
    db.sql("insert into keu_utang(pihak, usaha, jumlah, jatuh_tempo) values ('Pemasok', 'koi', 50000, '2000-01-01')")  # merah
    d = j(db, "keu_dua_usaha()", p)
    assert d["awas_semua"] == 4 and len(d["awas"]) == 3
    assert [x["warna"] for x in d["awas"]] == ["merah", "merah", "kuning"]
    assert any("Kenari lewat tempo" in x["teks"] for x in d["awas"])


def test_tanpa_skema_kenari_tetap_jalan(db, toko):
    db.sql("drop schema kenari cascade")
    k = j(db, "keu_dua_usaha()", toko.pemilik)["kenari"]
    assert k["ada"] is False and k["omzet_kosong"] is True and k["masuk"] == 0


def test_batal_bersih(db, toko):
    p = toko.pemilik
    db.sql((Path(__file__).parent.parent / "kolam" / "batal-pantauan-pemilik.sql").read_text(encoding="utf-8"))
    with pytest.raises(SqlError, match="does not exist"):
        db.sql("select keu_dua_usaha()", sebagai=p)
    assert j(db, "keu_gabungan()", p)["kenari"]["sumber"] == "Pesanan & Uang Kenari"   # versi h kembali
    assert j(db, "keu_awas()", p) == []
