"""Keuangan gelombang (g) (kolam/keuangan-g.sql): kartu skor, catat cepat + tanda dobel, gudang dokumen, sakelar."""
import json

import pytest

from db import SqlError, aal2
from test_pos_checkout import Toko

FUNGSI = ["keu_skor()", "keu_kas_cepat('es 20')", "keu_dokumen_daftar()", "keu_dokumen_simpan('{\"nama\":\"Sewa\"}')",
          "keu_dokumen_hapus(1)", "keu_sakelar_set('skor', true)"]


def j(db, q, siapa):
    return json.loads(db.sql(f"select {q}", sebagai=siapa)[0][0])


def nyala(db, p, *nama):
    for n in nama:
        j(db, f"keu_sakelar_set('{n}', true)", p)


@pytest.fixture
def toko(db):
    return Toko(db)


def test_hanya_pemilik(db, toko):
    admin = aal2(db.user("admin@x.id", peran="kasir"))
    db.sql(f"update kk_staff set role = 'admin', modules = array['booth','cek'] where user_id = '{admin['sub']}'")
    for siapa in (toko.kasir, admin, {**toko.pemilik, "aal": "aal1"}, db.member("6281200000009")):
        for f in FUNGSI:
            with pytest.raises(SqlError, match="Khusus pemilik"):
                db.sql(f"select {f}", sebagai=siapa)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select * from keu_dokumen", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select keu__baca_cepat('es 20')", sebagai=toko.pemilik)


def test_bawaan_mati(db, toko):
    p = toko.pemilik
    s = j(db, "keu_settings_get()", p)
    assert not any(s[k] for k in ("skor_nyala", "samar_nyala", "cepat_nyala", "dokumen_nyala"))
    with pytest.raises(SqlError, match="Kartu skor belum dinyalakan"):
        db.sql("select keu_skor()", sebagai=p)
    with pytest.raises(SqlError, match="Catat cepat belum dinyalakan"):
        db.sql("select keu_kas_cepat('es 20')", sebagai=p)
    with pytest.raises(SqlError, match="Sakelar tidak dikenal"):
        db.sql("select keu_sakelar_set('apa', true)", sebagai=p)
    assert j(db, "keu_sakelar_set('neraca', true)", p)["neraca_nyala"] is True   # sakelar lama tetap jalan


def test_baca_cepat(db, toko):
    p = toko.pemilik
    nyala(db, p, "cepat")
    r = j(db, "keu_kas_cepat('es batu 20, gas 22rb; parkir 2.000\nplastik rp 1.5k, galon 1.500.000, ongkos x')", p)
    b = r["baris"]
    assert [(x.get("ket"), x.get("jumlah")) for x in b[:5]] == [
        ("Es Batu", 20000), ("Gas", 22000), ("Parkir", 2000), ("Plastik", 1500), ("Galon", 1500000)]
    assert "galat" in b[5] and r["galat"] == 1 and r["total"] == 1545500
    with pytest.raises(SqlError, match="belum terbaca"):
        db.sql("select keu_kas_cepat('es 20, ongkos x', true)", sebagai=p)
    with pytest.raises(SqlError, match="Belum ada yang ditulis"):
        db.sql("select keu_kas_cepat(' , ')", sebagai=p)
    with pytest.raises(SqlError, match="Paling banyak 20"):
        db.sql("select keu_kas_cepat('" + ", ".join(["es 1"] * 21) + "')", sebagai=p)


def test_simpan_dan_tanda_dobel(db, toko):
    p = toko.pemilik
    nyala(db, p, "cepat")
    awal = j(db, "keu_kas_status()", p)["saldo"]
    r = j(db, "keu_kas_cepat('es batu 20, gas 22', true)", p)
    assert r["dicatat"] == 2 and r["saldo"] == awal - 42000
    cek = j(db, "keu_kas_cepat('Es batu 20, gas 23')", p)["baris"]
    assert cek[0]["dobel"] is True and cek[1]["dobel"] is False      # gas beda jumlah → bukan dobel


def test_dokumen(db, toko):
    p = toko.pemilik
    d = j(db, """keu_dokumen_simpan('{"nama":"Surat sewa Lampion","jenis":"sewa","berlaku_sampai":"2020-01-31","disimpan_di":"map merah"}')""", p)
    assert d[0]["nama"] == "Surat sewa Lampion" and d[0]["sisa_hari"] < 0
    d = j(db, f"""keu_dokumen_simpan('{{"id":{d[0]["id"]},"nama":"Surat sewa Lampion","jenis":"sewa","berlaku_sampai":"2099-01-31"}}')""", p)
    assert len(d) == 1 and d[0]["sisa_hari"] > 0 and d[0]["disimpan_di"] == ""
    for salah, pesan in (('{"nama":"x"}', "2 sampai 80"), ('{"nama":"Izin","jenis":"apa"}', "Jenis dokumen"),
                         ('{"nama":"Izin","berlaku_sampai":"1990-01-01"}', "Tanggal tidak wajar")):
        with pytest.raises(SqlError, match=pesan):
            db.sql(f"select keu_dokumen_simpan('{salah}')", sebagai=p)
    assert j(db, f"keu_dokumen_hapus({d[0]['id']})", p) == []
    with pytest.raises(SqlError, match="tidak ditemukan"):
        db.sql(f"select keu_dokumen_hapus({d[0]['id']})", sebagai=p)


def test_kartu_skor(db, toko):
    p = toko.pemilik
    nyala(db, p, "skor")
    s = {x["kunci"]: x for x in j(db, "keu_skor()", p)["indikator"]}
    assert set(s) == {"bertahan", "tagihan", "utang", "bahan", "kas"}
    assert s["bertahan"]["warna"] == "abu" and s["bahan"]["warna"] == "abu"   # belum ada saldo/tagihan, belum ada data Kasir
    # biaya tetap 3 jt/bulan (sewa), saldo 4,5 jt → 45 hari → kuning
    j(db, """keu_rutin_simpan('{"nama":"Sewa","pos":"sewa","jumlah":3000000,"hari":28}')""", p)
    j(db, "keu_saldo_usaha_set(4500000)", p)
    j(db, "keu_utang_tambah('Toko es', 100000, current_date - 1)", p)
    toko.checkout(toko.payload())
    s = {x["kunci"]: x for x in j(db, "keu_skor()", p)["indikator"]}
    assert s["bertahan"]["nilai"] == 45 and s["bertahan"]["warna"] == "kuning"
    assert s["utang"]["warna"] == "merah" and s["bahan"]["warna"] != "abu"
    nyala(db, p, "dokumen")
    j(db, """keu_dokumen_simpan('{"nama":"Izin usaha","berlaku_sampai":"2020-01-01"}')""", p)
    r = j(db, "keu_skor()", p)
    assert {x["kunci"]: x for x in r["indikator"]}["dokumen"]["warna"] == "merah" and r["merah"] >= 2
