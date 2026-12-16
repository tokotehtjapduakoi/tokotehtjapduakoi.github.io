"""Tahap 27: promo otomatis Kolam di nota Kasir + cek member di layar bayar. Semua mati bawaan."""
import json

import pytest

from db import SqlError
from test_kolam_promo import nyala, simpan
from test_pos_checkout import toko  # noqa: F401  (fixture)


def member_nyala(db):
    db.sql("update pos_settings set member_di_kasir = true where id = 1")


def cek(db, toko, hp="", kode=None, total=30000):
    k = f"$k${kode}$k$" if kode else "null"
    r = db.sql(f"select pos_promo_cek($h${hp}$h$, {k}, {total})", sebagai=toko.kasir)[0][0]
    return json.loads(r) if r else None


def nota(db, r, kolom="total, discount_amt, promo_diskon, promo->'uang'->>'nama'"):
    return db.sql(f"select {kolom} from pos_notas where id = '{r['id']}'")[0]


def test_sakelar_mati_perilaku_sama(db, toko):
    nyala(db)
    simpan(db, toko.pemilik, hadiah_nilai=4000)
    assert cek(db, toko) is None
    r = toko.checkout(toko.payload(promo=True))  # HP meminta promo, tapi sakelar member_di_kasir mati
    assert nota(db, r) == ("30000", "0", "0", None)
    assert db.sql("select count(*) from kk_promo_pakai") == [("0",)]


def test_klien_lama_tanpa_kunci_promo_tetap_jalan(db, toko):
    nyala(db)
    member_nyala(db)
    simpan(db, toko.pemilik, hadiah_nilai=4000)
    r = toko.checkout(toko.payload())
    assert nota(db, r) == ("30000", "0", "0", None)


def test_promo_menang_dari_diskon_manual(db, toko):
    nyala(db)
    member_nyala(db)
    simpan(db, toko.pemilik, nama="Sore Santai", hadiah_nilai=4000)
    d = int(db.sql("select pos_discount_save('{\"name\":\"Teman\",\"kind\":\"persen\",\"value\":10}')",
                   sebagai=toko.pemilik)[0][0])  # 10% x 30.000 = 3.000 < 4.000
    c = cek(db, toko)
    assert c["member"] is None and c["terdaftar"] is False
    assert c["promo"]["uang"]["nama"] == "Sore Santai" and c["promo"]["uang"]["diskon"] == 4000
    toko.ditolak(toko.payload(promo=True, discount_id=d, total=27000), "Harga berubah")  # tidak digabung, tidak pakai diskon manual
    r = toko.checkout(toko.payload(promo=True, discount_id=d, total=26000))
    assert nota(db, r, "total, discount_id, discount_amt, promo_diskon, server_total") == ("26000", None, "0", "4000", "26000")
    assert db.sql("select nota from kk_promo_pakai") == [(r["no"],)]
    assert db.sql(f"select total from kk_receipts where pos_nota_id = '{r['id']}'") == [("26000",)]  # tarikan dari total setelah diskon


def test_diskon_manual_lebih_besar_promo_tidak_dipakai(db, toko):
    nyala(db)
    member_nyala(db)
    simpan(db, toko.pemilik, hadiah_nilai=2000)
    d = int(db.sql("select pos_discount_save('{\"name\":\"Teman\",\"kind\":\"persen\",\"value\":15}')",
                   sebagai=toko.pemilik)[0][0])  # 4.500 > 2.000
    r = toko.checkout(toko.payload(promo=True, discount_id=d, total=25500))
    assert nota(db, r) == ("25500", "4500", "0", None)
    assert db.sql("select count(*) from kk_promo_pakai") == [("0",)]


def test_kuota_habis_dan_offline_tetap_sah(db, toko):
    nyala(db)
    member_nyala(db)
    simpan(db, toko.pemilik, hadiah_nilai=4000, kuota_bulan=1)
    toko.checkout(toko.payload(promo=True, total=26000, code="BBBBB23456"))
    assert cek(db, toko)["promo"]["uang"] is None  # kuota bulan ini habis
    r = toko.checkout(toko.payload(promo=True, code="CCCCC23456"))
    assert nota(db, r) == ("30000", "0", "0", None)
    # nota offline yang dihitung dengan promo saat kuota sudah habis: tetap diterima, ditandai beda harga
    r = toko.checkout(toko.payload(promo=True, offline=True, total=26000, cash_received=26000, code="DDDDD23456"))
    assert nota(db, r, "total, server_total, price_mismatch, promo_diskon") == ("26000", "30000", "t", "0")


def test_member_hadiah_tarikan_kode_dan_privasi(db, toko):
    nyala(db)
    member_nyala(db)
    simpan(db, toko.pemilik, nama="Bonus tarikan", hadiah_jenis="tarikan", hadiah_nilai=2)
    simpan(db, toko.pemilik, nama="Kode IG", hadiah_nilai=5000, kode="KOIIG")
    m = db.member("6281600000001")
    db.sql(f"update kk_members set nickname = 'Rina', catatan = 'Kurang manis' where user_id = '{m['sub']}'")
    assert cek(db, toko)["promo"]["hadiah"] == []  # tarikan butuh member
    c = cek(db, toko, "0816-0000-0001", "koi ig")
    assert c["terdaftar"] is True
    assert c["member"]["nama"] == "Rina" and c["member"]["catatan"] == "Kurang manis" and c["member"]["sahabat"] is False
    assert "kunjungan" not in c["member"] and "6281600000001" not in json.dumps(c)
    assert [h["nama"] for h in c["promo"]["hadiah"]] == ["Bonus tarikan"]
    assert c["promo"]["uang"]["nama"] == "Kode IG"
    r = toko.checkout(toko.payload(promo=True, promo_kode="koi ig", customer_phone="081600000001", total=25000))
    assert nota(db, r) == ("25000", "0", "5000", "Kode IG")
    assert db.sql(f"select bonus_pulls from kk_members where user_id = '{m['sub']}'") == [("2",)]
    assert db.sql("select count(*) from kk_promo_pakai") == [("2",)]
    toko.ditolak(toko.payload(promo=True, promo_kode="ab"), "Kode promo tidak valid")


def test_nota_uji_tanpa_promo(db, toko):
    nyala(db)
    member_nyala(db)
    simpan(db, toko.pemilik, hadiah_nilai=4000)
    db.sql("update pos_devices set test_from = now() - interval '1 hour', test_until = now() + interval '1 hour' where id = 'dev1'")
    r = toko.checkout(toko.payload(promo=True, test=True))
    assert nota(db, r) == ("30000", "0", "0", None)


def test_sakelar_hanya_pemilik(db, toko):
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_aturan_tutup('{\"member_di_kasir\": true}')", sebagai=toko.kasir)
    with pytest.raises(SqlError, match="Isi ya atau tidak"):
        db.sql("select pos_aturan_tutup('{\"member_di_kasir\": \"ya\"}')", sebagai=toko.pemilik)
    r = json.loads(db.sql("select pos_aturan_tutup('{\"member_di_kasir\": true}')", sebagai=toko.pemilik)[0][0])
    assert r["member_di_kasir"] is True
    assert json.loads(db.sql("select pos_aturan_tutup()", sebagai=toko.kasir)[0][0])["member_di_kasir"] is True
    tamu = db.user("tamu@x.id")
    with pytest.raises(SqlError, match="Khusus kasir"):
        db.sql("select pos_promo_cek('0816', null, 30000)", sebagai=tamu)
