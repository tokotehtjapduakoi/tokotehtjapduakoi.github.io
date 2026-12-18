"""Tahap 34: nomor WA wajib. pos_checkout_wa = pos_checkout + langkah WA dalam satu transaksi: nomor -> antrean,
tanpa nomor -> pos_wa_lewat (kasir, alasan), pesanan online -> dari pesanan, uji -> tidak apa-apa; WA tak pernah
menggagalkan Lunas; kiriman ulang idempoten; laporan pemilik memuat nota tanpa WA; batal-tahap34."""
import json

import pytest

from db import AKAR, SqlError
from test_pos_pesan_online import ANON, t  # noqa: F401  (fixture t)
from test_pos_preorder_wa import bayar_qris, daftar, pesan_wa, sudah, terima, HP
from test_pos_wa_nota import HP_WA, antrean, atur


def jual(db, t, p, kasir=None):
    if p["client_at"] == "now":
        p = {**p, "client_at": db.sql("select now()")[0][0]}
    return json.loads(db.sql(f"select pos_checkout_wa($j${json.dumps(p)}$j$::jsonb)", sebagai=kasir or t.kasir)[0][0])


def lewat(db):
    return db.sql("select alasan, catatan, cashier::text from pos_wa_lewat order by at")


def test_nomor_masuk_antrean_dan_kiriman_ulang_idempoten(db, t):
    atur(db, t, wa_auto=True)
    p = t.payload(code="KKKKK23456", wa_phone="0812-3456-7890")
    r = jual(db, t, p)
    assert r["wa"] == "antre" and r["no"].startswith("K")
    assert antrean(db) == [(HP_WA, "7890", "KKKKK23456", "kasir", "antre")]
    assert jual(db, t, p)["wa"] == "sudah"           # HP mengirim ulang (sinyal putus): tidak dobel
    assert len(antrean(db)) == 1 and lewat(db) == []


def test_sakelar_mati_nomor_tetap_wajib_tapi_tidak_antre(db, t):
    r = jual(db, t, t.payload(code="KKKKK23456", wa_phone="081234567890"))
    assert r["wa"] == "mati" and antrean(db) == [] and lewat(db) == []


def test_tanpa_nomor_alasan_tercatat_atas_nama_kasir(db, t):
    atur(db, t, wa_auto=True)
    r = jual(db, t, t.payload(code="KKKKK23456", wa_lewat="lainnya", wa_catatan="  HP   pelanggan mati  "))
    assert r["wa"] == "lewat" and antrean(db) == []
    assert lewat(db) == [("lainnya", "HP pelanggan mati", t.kasir["sub"])]
    jual(db, t, t.payload(code="QQQQQ23456", wa_lewat="ngawur"))      # alasan tidak dikenal / kosong -> 'kosong'
    jual(db, t, t.payload(code="RRRRR23456"))
    assert [x[0] for x in lewat(db)] == ["lainnya", "kosong", "kosong"]


def test_nomor_salah_tanpa_alasan_tetap_lunas(db, t):
    atur(db, t, wa_auto=True)
    r = jual(db, t, t.payload(code="KKKKK23456", wa_phone="0812"))
    assert r["wa"] == "lewat" and r["no"].startswith("K")  # HP sudah menolak nomor salah; server tidak menahan Lunas
    assert lewat(db)[0][0] == "kosong"


def test_nota_uji_tidak_antre_tidak_tercatat(db, t):
    atur(db, t, wa_auto=True)
    db.sql("select pos_test_mode('dev1', 120)", sebagai=t.pemilik)
    r = jual(db, t, t.payload(code="KKKKK23456", test=True, wa_phone=HP_WA))
    assert r["wa"] == "uji" and antrean(db) == [] and lewat(db) == []


def test_pesanan_online_tanpa_nomor_kasir_bukan_lewat(db, t):
    atur(db, t, wa_auto=True)
    k = pesan_wa(db, t, phone=HP_WA, promo=False)
    sudah(db, k, HP)
    pid = [p for p in daftar(db, t) if p["code"] == k][0]["id"]
    r = jual(db, t, bayar_qris(t, terima(db, t, pid)))
    assert r["wa"] == "online" and lewat(db) == []
    assert [x[3] for x in antrean(db)] == ["online"]          # pemicu Tahap 32 dari nomor pesanan


def test_galat_checkout_tetap_galat(db, t):
    with pytest.raises(SqlError, match="permission denied|Khusus kasir"):
        jual(db, t, t.payload(code="KKKKK23456", wa_phone=HP_WA), kasir=ANON)
    assert db.sql("select count(*) from pos_notas") == [("0",)]


def test_hanya_service_role_membaca_catatan_lewat(db, t):
    jual(db, t, t.payload(code="KKKKK23456", wa_lewat="menolak"))
    for siapa in (t.kasir, t.pemilik):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select * from pos_wa_lewat", sebagai=siapa)


def test_laporan_pemilik_memuat_nota_tanpa_wa(db, t):
    jual(db, t, t.payload(code="KKKKK23456", wa_lewat="tidak_punya"))
    jual(db, t, t.payload(code="QQQQQ23456", wa_phone=HP_WA))
    d = json.loads(db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0])
    assert d["lewat"] == 1 and len(d["lewat_kasir"]) == 1 and d["lewat_kasir"][0]["n"] == 1
    assert d["lewat_terakhir"][0]["alasan"] == "tidak_punya" and d["lewat_terakhir"][0]["no"].startswith("K")
    assert "phone" not in json.dumps(d)
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_wa_laporan()", sebagai=t.kasir)


def test_batal_tahap34(db, t):
    jual(db, t, t.payload(code="KKKKK23456", wa_lewat="menolak"))
    db.sql((AKAR / "kasir" / "batal-tahap34.sql").read_text(encoding="utf-8"))
    assert db.sql("select to_regclass('public.pos_wa_lewat'), to_regprocedure('public.pos_checkout_wa(jsonb)')") == [(None, None)]
    d = json.loads(db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0])
    assert "lewat" not in d and "terkirim" in d
    assert t.checkout(t.payload(code="QQQQQ23456"))["no"].startswith("K")
