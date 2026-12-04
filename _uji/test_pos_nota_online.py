"""Nota online (pos_nota_publik): hanya pemegang kode klaim yang melihat notanya; tidak bocor ke nota lain."""
import json

from test_pos_checkout import KODE, toko  # noqa: F401  (fixture)


def nota(db, kode, siapa=None):
    (b,) = db.sql(f"select pos_nota_publik($k${kode}$k$)", sebagai=siapa or {"role": "anon"})
    return json.loads(b[0]) if b[0] else None


def test_nota_online_dengan_kode_saja(db, toko):
    toko.checkout(toko.payload())
    d = nota(db, KODE.lower()[:5] + "-" + KODE[5:])  # format tampil / huruf kecil tetap cocok
    assert d["total"] == 30000 and d["subtotal"] == 30000 and d["tunai"] == 50000 and d["kembali"] == 20000
    assert d["klaim"] == "siap" and d["status"] == "lunas"
    assert [(x["item"], x["variant"], x["qty"], x["price"]) for x in d["lines"]] == [("Teh Tarik", "14 oz", 2, 15000)]
    assert not ({"cashier", "customer_phone", "customer_name", "photo_path", "device"} & set(d))
    # kode salah / format salah / kosong: tidak ada apa-apa
    for k in ("ABCDE23457", "abc", "", "'; select 1; --"):
        assert nota(db, k) is None
    # kode nota lain tidak membuka nota ini
    toko.checkout(toko.payload(code="ZZZZZ23456", total=15000, lines=[{"variant_id": toko.vid, "qty": 1}], cash_received=20000))
    assert nota(db, "ZZZZZ23456")["total"] == 15000 and nota(db, KODE)["total"] == 30000


def test_nota_online_status_klaim_dan_hak(db, toko):
    toko.checkout(toko.payload())
    db.sql("update kk_receipts set held = true")
    assert nota(db, KODE)["klaim"] == "ditahan"
    db.sql("update kk_receipts set held = false, voided_at = now()")
    assert nota(db, KODE)["klaim"] == "batal"
    assert db.sql("select has_function_privilege('anon', 'public.pos_nota_publik(text)', 'execute')") == [("t",)]
