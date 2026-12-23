"""Tahap 34: nota ke email (utama) / WA (cadangan) / alasan. pos_checkout_kirim = pos_checkout + langkah kirim dalam satu
transaksi; antrean email & catatan hanya service_role; email dibuang setelah selesai; laporan & sakelar pemilik; batal."""
import json

import pytest

from db import AKAR, SqlError
from test_pos_pesan_online import ANON, t  # noqa: F401  (fixture t)
from test_pos_preorder_wa import bayar_qris, daftar, pesan_wa, sudah, terima, HP
from test_pos_wa_nota import HP_WA, antrean, atur

LAYANAN = {"role": "service_role"}


def jual(db, t, p, kasir=None):
    if p["client_at"] == "now":
        p = {**p, "client_at": db.sql("select now()")[0][0]}
    return json.loads(db.sql(f"select pos_checkout_kirim($j${json.dumps(p)}$j$::jsonb)", sebagai=kasir or t.kasir)[0][0])


def lewat(db):
    return db.sql("select alasan, catatan, cashier::text from pos_nota_lewat order by at")


def surel(db):
    return db.sql("select email, email_samar, kode, status from pos_email_queue order by id")


def ambil(db, n=20):
    return json.loads(db.sql(f"select pos_email_ambil({n})", sebagai=LAYANAN)[0][0])


def test_email_masuk_antrean_idempoten_dan_diutamakan(db, t):
    atur(db, t, email_auto=True, wa_auto=True)
    p = t.payload(code="KKKKK23456", email="  Rina.P@Gmail.COM ", wa_phone=HP_WA)
    r = jual(db, t, p)
    assert r["kirim"] == "email:antre" and r["no"].startswith("K")
    assert surel(db) == [("rina.p@gmail.com", "r***@gmail.com", "KKKKK23456", "antre")]
    assert antrean(db) == []                                     # email diutamakan, WA tidak ikut
    assert jual(db, t, p)["kirim"] == "email:sudah" and len(surel(db)) == 1


def test_email_salah_tanpa_wa_tercatat_lewat(db, t):
    atur(db, t, email_auto=True)
    r = jual(db, t, t.payload(code="KKKKK23456", email="x@y.id\nBcc: z@w.id"))
    assert r["kirim"] == "lewat" and surel(db) == []


def test_wa_cadangan(db, t):
    atur(db, t, wa_auto=True)
    r = jual(db, t, t.payload(code="KKKKK23456", wa_phone="0812-3456-7890"))
    assert r["kirim"] == "wa:antre"
    assert antrean(db) == [(HP_WA, "7890", "KKKKK23456", "kasir", "antre")]


def test_sakelar_mati(db, t):
    assert jual(db, t, t.payload(code="KKKKK23456", email="rina@gmail.com"))["kirim"] == "email:mati"
    assert jual(db, t, t.payload(code="QQQQQ23456", wa_phone=HP_WA))["kirim"] == "wa:mati"
    assert surel(db) == [] and antrean(db) == [] and lewat(db) == []


def test_tanpa_email_wa_alasan_tercatat_atas_nama_kasir(db, t):
    r = jual(db, t, t.payload(code="KKKKK23456", kirim_lewat="lainnya", kirim_catatan="  HP   pelanggan mati  "))
    assert r["kirim"] == "lewat"
    assert lewat(db) == [("lainnya", "HP pelanggan mati", t.kasir["sub"])]
    jual(db, t, t.payload(code="QQQQQ23456", kirim_lewat="ngawur"))
    jual(db, t, t.payload(code="RRRRR23456"))
    assert [x[0] for x in lewat(db)] == ["lainnya", "kosong", "kosong"]


def test_nota_uji_tidak_dikirim(db, t):
    atur(db, t, email_auto=True)
    db.sql("select pos_test_mode('dev1', 120)", sebagai=t.pemilik)
    r = jual(db, t, t.payload(code="KKKKK23456", test=True, email="rina@gmail.com"))
    assert r["kirim"] == "uji" and surel(db) == [] and lewat(db) == []


def test_pesanan_online_tanpa_isian_kasir_bukan_lewat(db, t):
    atur(db, t, wa_auto=True)
    k = pesan_wa(db, t, phone=HP_WA, promo=False)
    sudah(db, k, HP)
    pid = [p for p in daftar(db, t) if p["code"] == k][0]["id"]
    r = jual(db, t, bayar_qris(t, terima(db, t, pid)))
    assert r["kirim"] == "online" and lewat(db) == []
    assert [x[3] for x in antrean(db)] == ["online"]


def test_galat_checkout_tetap_galat_dan_anon_ditolak(db, t):
    with pytest.raises(SqlError, match="permission denied|Khusus kasir"):
        jual(db, t, t.payload(code="KKKKK23456", email="rina@gmail.com"), kasir=ANON)
    assert db.sql("select count(*) from pos_notas") == [("0",)]


def test_antrean_dan_catatan_hanya_service_role(db, t):
    atur(db, t, email_auto=True)
    jual(db, t, t.payload(code="KKKKK23456", email="rina@gmail.com"))
    jual(db, t, t.payload(code="QQQQQ23456", kirim_lewat="menolak"))
    for siapa in (t.kasir, t.pemilik):
        for tabel in ("pos_email_queue", "pos_nota_lewat"):
            with pytest.raises(SqlError, match="permission denied"):
                db.sql(f"select * from {tabel}", sebagai=siapa)
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select pos_email_ambil(5)", sebagai=siapa)


def test_ambil_hasil_dan_alamat_dibuang(db, t):
    atur(db, t, email_auto=True, email_daily_limit=1)
    assert jual(db, t, t.payload(code="KKKKK23456", email="rina@gmail.com"))["kirim"] == "email:antre"
    # Tahap 38 (pemilik 25 Des): kuota harian habis = nota TETAP antre, terkirim besok (dulu 'penuh' = hilang)
    assert jual(db, t, t.payload(code="QQQQQ23456", email="budi@gmail.com"))["kirim"] == "email:besok"
    a = ambil(db)
    assert len(a["rows"]) == 1 and a["rows"][0]["email"] == "rina@gmail.com" and a["rows"][0]["baris"][0]["qty"] == 2
    i = a["rows"][0]["id"]
    assert db.sql(f"select pos_email_hasil({i}, true, 'msg_1')", sebagai=LAYANAN) == [("terkirim",)]
    assert surel(db)[0] == (None, "r***@gmail.com", None, "terkirim")
    assert ambil(db) == {"rows": [], "alasan": "batas_harian"}
    # besoknya: kuota baru, nota yang menunggu terkirim
    db.sql("update pos_email_queue set sent_at = sent_at - interval '1 day', created_at = created_at - interval '1 day'")
    b = ambil(db)
    assert [r["email"] for r in b["rows"]] == ["budi@gmail.com"]
    atur(db, t, email_auto=False)
    assert ambil(db) == {"rows": [], "alasan": "mati"}


def test_laporan_dan_sakelar_pemilik(db, t):
    d = atur(db, t, email_auto=True, email_daily_limit=80)
    assert d["email"]["aktif"] is True and d["email"]["batas_harian"] == 80
    jual(db, t, t.payload(code="KKKKK23456", kirim_lewat="tidak_punya"))
    jual(db, t, t.payload(code="QQQQQ23456", email="rina@gmail.com"))
    d = json.loads(db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0])
    assert d["lewat"] == 1 and d["lewat_kasir"][0]["n"] == 1 and d["lewat_terakhir"][0]["alasan"] == "tidak_punya"
    assert d["email"]["antre"] == 1 and "rina" not in json.dumps(d)
    with pytest.raises(SqlError, match="email_check"):
        atur(db, t, email_daily_limit=551)                       # Gmail ±450 + Resend 100
    with pytest.raises(SqlError, match="tidak dikenal"):
        atur(db, t, email_from="x@y.id")
    with pytest.raises(SqlError, match="Khusus pemilik"):
        db.sql("select pos_wa_laporan()", sebagai=t.kasir)


def test_batal_tahap34(db, t):
    atur(db, t, email_auto=True)
    jual(db, t, t.payload(code="KKKKK23456", email="rina@gmail.com"))
    db.sql((AKAR / "kasir" / "batal-tahap34.sql").read_text(encoding="utf-8"))
    assert db.sql("select to_regclass('public.pos_email_queue'), to_regclass('public.pos_nota_lewat'), "
                  "to_regprocedure('public.pos_checkout_kirim(jsonb)')") == [(None, None, None)]
    d = json.loads(db.sql("select pos_wa_laporan()", sebagai=t.pemilik)[0][0])
    assert "email" not in d and "terkirim" in d
    assert t.checkout(t.payload(code="QQQQQ23456"))["no"].startswith("K")


def test_tahap35_kartu_hadiah_cap_dan_batal(db, t):
    atur(db, t, email_auto=True)
    db.sql("insert into kk_program(key, value) values ('cap_aktif', 1), ('cap_min', 20000) on conflict (key) do update set value = excluded.value")
    db.sql("delete from kk_rewards; insert into kk_rewards(points, name, detail) values (30, '1 minuman SIZE M gratis', ''), (12, 'Upgrade ke SIZE L', '')")
    n = jual(db, t, t.payload(code="KKKKK23456", email="rina@gmail.com"))
    b = ambil(db)["rows"][0]
    assert b["tarikan"] == n["pulls"] > 0 and b["sampai"] == n["expires_at"]
    assert b["hadiah"] == {"poin": 30, "nama": "1 minuman SIZE M gratis"} and b["cap"] is True
    db.sql("update pos_email_queue set taken_at = null; update kk_program set value = 0 where key = 'cap_aktif'; update kk_receipts set held = true")
    b = ambil(db)["rows"][0]
    assert b["cap"] is False and b["tarikan"] == 0                    # cap mati / kode ditahan: tidak dijanjikan di email
    for siapa in (t.kasir, t.pemilik, ANON):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql("select pos_email_ambil(5)", sebagai=siapa)
    db.sql("update pos_email_queue set taken_at = null")
    db.sql((AKAR / "kasir" / "batal-tahap35.sql").read_text(encoding="utf-8"))
    assert "tarikan" not in ambil(db)["rows"][0]
