"""Tahap 31: nomor WA pesanan online (hanya 628..., tidak pernah keluar lewat fungsi tanpa login), setuju promo,
kasir mengambil nomor setelah Lunas, status 'uji' untuk nota latihan, nomor tanpa promo dikosongkan setelah 30 hari."""
import json
import uuid

import pytest

from db import AKAR, Db, SqlError
from test_pos_pesan_online import ANON, bayar_qris, daftar, j, lit, sudah, t, terima  # noqa: F401  (fixture t)

HP = "hpwaAAAAAAAAAAAAAAAAAAAA"


def pesan_wa(db, t, phone=None, promo=None, hp=HP, nama="Rina"):
    lines = json.dumps([{"variant_id": t.vid, "qty": 2}])
    extra = "" if phone is None and promo is None else f", p_phone => {lit(phone)}, p_promo_ok => {lit(promo) if promo is not None else 'false'}"
    q = (f"select pos_preorder_create($j${lines}$j$::jsonb, {lit(nama)}, null, {lit(hp)}, {lit(str(uuid.uuid4()))}{extra})")
    return json.loads(db.sql(q, sebagai=ANON)[-1][0])["code"]


def baris(db, kode):
    return db.sql(f"select phone, promo_ok from pos_preorders where code = {lit(kode)}")[0]


def lunas(db, t, kode, **ubah):
    sudah(db, kode, HP)
    pid = [p for p in daftar(db, t) if p["code"] == kode][0]["id"]
    r = terima(db, t, pid)
    t.checkout(bayar_qris(t, r, **ubah))
    return pid


def status(db, kode, hp=HP):
    return j(db, f"select pos_preorder_status({lit(kode)}, {lit(hp)})", ANON)


@pytest.mark.parametrize("masuk,simpan,promo", [
    ("6281234567890", "6281234567890", "t"),
    ("62812345678", "62812345678", "t"),          # 7 digit setelah 628
    ("0812345678901", None, "f"),                 # harus sudah 62
    ("+6281234567890", None, "f"),                # digit saja
    ("62 812 3456 7890", None, "f"),
    ("6221234567", None, "f"),                    # bukan nomor HP (628)
    ("6281234567890123", None, "f"),              # terlalu panjang
    ("", None, "f"),
])
def test_nomor_divalidasi_ulang_dan_promo(db, t, masuk, simpan, promo):
    k = pesan_wa(db, t, phone=masuk, promo=True, hp="hp" + uuid.uuid4().hex)
    assert baris(db, k) == (simpan, promo)


def test_tanpa_nomor_sama_seperti_dulu(db, t):
    k = pesan_wa(db, t)
    assert baris(db, k) == (None, "f")
    k2 = pesan_wa(db, t, phone="6281234567890", promo=False, hp="hp" + uuid.uuid4().hex)
    assert baris(db, k2) == ("6281234567890", "f")
    assert db.sql("select count(*) from pg_proc where proname = 'pos_preorder_create'") == [("1",)]


def test_nomor_tidak_bocor_ke_anon_dan_kasir_dapat_setelah_lunas(db, t):
    k = pesan_wa(db, t, phone="6281234567890", promo=True)
    pid = db.sql(f"select id from pos_preorders where code = {lit(k)}")[0][0]
    # sebelum lunas: kasir belum dapat
    assert db.sql(f"select pos_preorder_phone({pid})", sebagai=t.kasir) == [(None,)]
    lunas(db, t, k)
    assert db.sql(f"select pos_preorder_phone({pid})", sebagai=t.kasir) == [("6281234567890",)]
    kasir2 = db.user("kasir2@x.id", peran="kasir")  # staf lain (bukan yang melunasi): tidak dapat
    assert db.sql(f"select pos_preorder_phone({pid})", sebagai=kasir2) == [(None,)]
    with pytest.raises(SqlError, match="permission denied"):
        db.sql(f"select pos_preorder_phone({pid})", sebagai=ANON)
    # semua fungsi yang bisa dipanggil anon: tidak satu pun mengembalikan nomor
    assert "6281234567890" not in json.dumps(status(db, k)) + json.dumps(status(db, k, None))
    assert "6281234567890" not in json.dumps(daftar(db, t))
    with pytest.raises(SqlError, match="permission denied"):
        db.sql("select phone from pos_preorders", sebagai=ANON)
    # pesanan lama (> 3 jam sejak diterima): tidak dibuka lagi
    db.sql(f"update pos_preorders set taken_at = now() - interval '4 hours' where id = {pid}")
    assert db.sql(f"select pos_preorder_phone({pid})", sebagai=t.kasir) == [(None,)]


def test_status_uji_dan_nota_terhapus(db, t):
    k = pesan_wa(db, t)
    db.sql("select pos_test_mode('dev1', 120)", sebagai=t.pemilik)
    lunas(db, t, k, test=True)
    s = status(db, k)
    assert s["status"] == "diterima" and s["uji"] is True
    assert "uji" not in status(db, k, "hpLAINBBBBBBBBBBBBBBBBBB") and "uji" not in status(db, k, None)
    # nota uji dihapus pemilik: nota_id menunjuk nota yang sudah tidak ada -> tanpa galat, tanpa 'uji'
    db.sql("select pos_uji_hapus(1)", sebagai=t.pemilik)
    s = status(db, k)
    assert s["status"] == "diterima" and "uji" not in s


def test_nota_asli_tanpa_uji(db, t):
    k = pesan_wa(db, t)
    lunas(db, t, k)
    assert "uji" not in status(db, k) and "claim_code" in status(db, k)


def test_nomor_tanpa_promo_dikosongkan_setelah_30_hari(db, t):
    a = pesan_wa(db, t, phone="6281111111111", promo=False, hp="hp" + uuid.uuid4().hex)
    b = pesan_wa(db, t, phone="6282222222222", promo=True, hp="hp" + uuid.uuid4().hex)
    # pesanan > 3 hari dihapus 20 per pesanan baru (terlama dulu); 25 pesanan lebih tua membuat a & b masih tersisa,
    # jadi yang diuji di sini jaring 30 hari untuk nomornya
    db.sql("insert into pos_preorders(code, name, lines, created_at) "
           "select 'OLD' || g, 'x', '[]', now() - interval '40 days' from generate_series(1, 25) g")
    db.sql(f"update pos_preorders set created_at = now() - interval '31 days' where code in ({lit(a)}, {lit(b)})")
    pesan_wa(db, t, hp="hp" + uuid.uuid4().hex)
    assert baris(db, a) == (None, "f")
    assert baris(db, b) == ("6282222222222", "t")


def test_batal_lalu_jalankan_ulang(db, t):
    k = pesan_wa(db, t, phone="6281234567890", promo=True)
    Db._psql(db.nama, (AKAR / "kasir" / "batal-tahap31.sql").read_text())
    assert db.sql("select count(*) from information_schema.columns where table_name = 'pos_preorders' "
                  "and column_name in ('phone', 'promo_ok')") == [("0",)]
    assert db.sql("select pg_get_function_identity_arguments(oid) from pg_proc where proname = 'pos_preorder_create'") == [
        ("p_lines jsonb, p_name text, p_table text, p_device text, p_client_id text",)]
    pesan_wa(db, t, hp="hp" + uuid.uuid4().hex)  # pesan tanpa nomor tetap jalan
    with pytest.raises(SqlError, match="pos_preorder_phone"):
        db.sql("select pos_preorder_phone(1)", sebagai=t.kasir)
    Db._psql(db.nama, (AKAR / "kasir" / "setup.sql").read_text())
    assert db.sql("select count(*) from pg_proc where proname in ('pos_preorder_create', 'pos_preorder_status')") == [("2",)]
    k2 = pesan_wa(db, t, phone="6281234567890", promo=True, hp="hp" + uuid.uuid4().hex)
    assert baris(db, k2) == ("6281234567890", "t") and status(db, k)["status"] in ("menunggu_bayar", "kedaluwarsa")
