"""Pesanan online (/menu/): atas nama, pilihan & catatan, tolak, status, batas per HP, idempoten, stok habis, kode.
Sebagian diambil dari audit QR 2 Des 2026 (proyek/uji_qr), disesuaikan dengan keputusan pemilik."""
import json
import uuid

import pytest

from db import SqlError
from test_pos_checkout import Toko

ANON = {"role": "anon"}
HP = "hpujiAAAAAAAAAAAAAAAAAAA"
ALFABET = set("ABCDEFGHJKMNPQRSTUVWXYZ23456789")


def j(db, q, siapa):
    return json.loads(db.sql(q, sebagai=siapa)[0][0])


def lit(x):
    return "null" if x is None else f"$q${x}$q$"


def pesan(db, lines, nama="Rina", hp=None, cid=None, siapa=ANON, meja="3"):
    """hp kosong = token HP acak (batas per HP tidak ikut teruji)."""
    cid = cid or str(uuid.uuid4())
    hp = hp or "hp" + uuid.uuid4().hex
    return j(db, f"select pos_preorder_create($j${json.dumps(lines)}$j$::jsonb, {lit(nama)}, {lit(meja)}, {lit(hp)}, {lit(cid)})", siapa)


def gagal(db, lines, pola, **kw):
    with pytest.raises(SqlError, match=pola):
        pesan(db, lines, **kw)


def daftar(db, t):
    return j(db, "select pos_preorder_list()", t.kasir)


def opsi(db, nama):
    return int(db.sql(f"select id from pos_options where name = '{nama}'")[0][0])


@pytest.fixture
def t(db):
    return Toko(db)


@pytest.fixture
def pilihan(db, t):
    db.sql(f"update pos_items set has_options = true where id = (select item_id from pos_variants where id = {t.vid})")
    return {n: opsi(db, n) for n in ("Less sugar", "Tanpa gula", "Less ice", "Extra shot")}


# 1. Atas nama; meja diabaikan
@pytest.mark.parametrize("nama", ["", "  ", "A", " B ", "x" * 31, None])
def test_nama_wajib(db, t, nama):
    gagal(db, [{"variant_id": t.vid, "qty": 1}], "Isi nama 2 sampai 30", nama=nama)


def test_nama_dirapikan_meja_diabaikan(db, t):
    pesan(db, [{"variant_id": t.vid, "qty": 1}], nama="  Budi \n\t Santoso ", meja="<b>99</b>")
    pesan(db, [{"variant_id": t.vid, "qty": 1}], nama="x" * 30)
    L = daftar(db, t)
    assert [p["name"] for p in L] == ["Budi Santoso", "x" * 30]
    assert "table" not in L[0]
    assert db.sql("select count(*) from pos_preorders where table_no <> ''") == [("0",)]


# 2. Pilihan & catatan dibawa; divalidasi server; harga dihitung ulang saat checkout
def test_pilihan_dan_catatan(db, t, pilihan):
    p = pilihan
    r = pesan(db, [{"variant_id": t.vid, "qty": 2, "options": [p["Extra shot"], p["Less sugar"]], "note": "  jangan   panas ",
                    "price": 1}, {"variant_id": t.vid, "qty": 1}])
    assert r["total"] == 2 * 18000 + 15000
    L = daftar(db, t)
    assert L[0]["lines"] == [{"variant_id": t.vid, "qty": 2, "options": [p["Less sugar"], p["Extra shot"]], "note": "jangan panas"},
                             {"variant_id": t.vid, "qty": 1}]
    got = j(db, f"select pos_preorder_take({L[0]['id']})", t.kasir)
    lines = got["lines"]
    with pytest.raises(SqlError, match="Harga berubah"):
        t.checkout(t.payload(lines=lines, total=30000))
    n = t.checkout(t.payload(lines=lines, total=51000, cash_received=60000))
    assert n["total"] == 51000
    assert db.sql("select options, note from pos_nota_lines order by id") == [("Less sugar, Extra shot", "jangan panas"), ("", "")]


def test_pilihan_tidak_valid(db, t, pilihan):
    p = pilihan
    base = {"variant_id": t.vid, "qty": 1}
    for o in ([999999], ["1"], [p["Less sugar"], p["Less sugar"]], "x", [1.5]):
        gagal(db, [{**base, "options": o}], "Pilihan tidak valid")
    gagal(db, [{**base, "options": [p["Less sugar"], p["Tanpa gula"]]}], "satu saja per grup")
    db.sql(f"update pos_options set active = false where id = {p['Less ice']}")
    gagal(db, [{**base, "options": [p["Less ice"]]}], "Pilihan tidak valid")
    # menu tanpa pilihan
    db.sql("update pos_items set has_options = false")
    gagal(db, [{**base, "options": [p["Less sugar"]]}], "Pilihan tidak valid")
    pesan(db, [{**base, "options": []}])
    pesan(db, [{**base, "options": None}])


def test_catatan_maks_60(db, t):
    pesan(db, [{"variant_id": t.vid, "qty": 1, "note": "x" * 60}])
    gagal(db, [{"variant_id": t.vid, "qty": 1, "note": "x" * 61}], "Catatan maksimal 60")
    assert daftar(db, t)[0]["lines"][0]["note"] == "x" * 60


def test_menu_publik_pilihan(db, t, pilihan):
    menu = j(db, "select pos_public_order_menu()", ANON)
    teh = next(i for i in menu if i["name"] == "Teh Tarik")
    assert {o["name"] for o in teh["options"]} >= {"Less sugar", "Extra shot"}
    assert set(teh["options"][0]) == {"id", "grp", "name", "price", "single"}
    assert teh["variants"][0]["sold_out"] is False


# 3. Tolak oleh kasir + status untuk pelanggan
def test_tolak_dan_status(db, t):
    a = pesan(db, [{"variant_id": t.vid, "qty": 1}])["code"]
    b = pesan(db, [{"variant_id": t.vid, "qty": 1}])["code"]
    st = lambda k: db.sql(f"select pos_preorder_status('{k}')", sebagai=ANON)[0][0]
    assert st(a) == "menunggu" and st(a.lower()) == "menunggu"
    ida, idb = [p["id"] for p in daftar(db, t)]
    with pytest.raises(SqlError, match="Pilih alasan"):
        db.sql(f"select pos_preorder_reject({ida}, 'bosan')", sebagai=t.kasir)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql(f"select pos_preorder_reject({ida}, 'iseng')", sebagai=ANON)
    with pytest.raises(SqlError, match="Khusus kasir"):
        db.sql(f"select pos_preorder_reject({ida}, 'iseng')", sebagai=db.member("6281200000009"))
    db.sql(f"select pos_preorder_reject({ida}, 'iseng')", sebagai=t.kasir)
    assert [p["id"] for p in daftar(db, t)] == [idb]
    assert st(a) == "ditolak"
    assert db.sql("select action, new->>'reason', old->>'code', by_user from pos_audit where tbl = 'pos_preorders'") \
        == [("tolak", "iseng", a, t.kasir["sub"])]
    with pytest.raises(SqlError, match="sudah dimuat atau ditolak"):
        db.sql(f"select pos_preorder_take({ida})", sebagai=t.kasir)
    j(db, f"select pos_preorder_take({idb})", t.kasir)
    assert st(b) == "dimuat"
    with pytest.raises(SqlError, match="sudah dimuat atau ditolak"):
        db.sql(f"select pos_preorder_reject({idb}, 'habis')", sebagai=t.kasir)
    c = pesan(db, [{"variant_id": t.vid, "qty": 1}])["code"]
    db.sql("update pos_preorders set created_at = now() - interval '121 minutes' where taken_at is null and rejected_at is null")
    assert st(c) == "kedaluwarsa" and st("ZZZZ") == "kedaluwarsa" and st("<x>") == "kedaluwarsa"
    assert daftar(db, t) == []


# 4. Anti-spam per HP + global; idempoten
def test_batas_per_hp(db, t):
    satu = [{"variant_id": t.vid, "qty": 1}]
    for _ in range(3):
        pesan(db, satu, hp=HP)
    gagal(db, satu, hp=HP, pola="Masih ada 3 pesanan menunggu")
    pesan(db, satu, hp="hpLainBBBBBBBBBBBBBBBBBB")              # HP lain tidak terkena
    j(db, f"select pos_preorder_take({daftar(db, t)[0]['id']})", t.kasir)
    pesan(db, satu, hp=HP)                                              # satu sudah dimuat -> boleh lagi
    for p in daftar(db, t):                                      # ditolak tidak lagi dihitung "menunggu"
        db.sql(f"select pos_preorder_reject({p['id']}, 'iseng')", sebagai=t.kasir)
    pesan(db, satu, hp=HP)
    pesan(db, satu, hp=HP)                                       # 6 dalam satu jam
    gagal(db, satu, hp=HP, pola="Terlalu banyak pesanan dari HP ini")
    db.sql("update pos_preorders set created_at = now() - interval '61 minutes'")
    pesan(db, satu, hp=HP)


def test_batas_global_60(db, t):
    satu = [{"variant_id": t.vid, "qty": 1}]
    for i in range(60):
        pesan(db, satu, hp=f"hpSpam{i:018d}")
    gagal(db, satu, "Sedang ramai", hp="hpAsliCCCCCCCCCCCCCCCCCC")
    db.sql("update pos_preorders set created_at = now() - interval '11 minutes'")
    pesan(db, satu, hp="hpAsliCCCCCCCCCCCCCCCCCC")


@pytest.mark.parametrize("hp,cid", [(None, "u"), ("pendek", "u"), ("hp dengan spasi!!!!!!!!!", "u"), (HP, "bukan-uuid"), (HP, ""), (HP, None)])
def test_token_hp_dan_id_wajib(db, t, hp, cid):
    cid = str(uuid.uuid4()) if cid == "u" else cid
    with pytest.raises(SqlError, match="dimuat ulang"):
        db.sql(f"select pos_preorder_create('[{{\"variant_id\": {t.vid}, \"qty\": 1}}]', 'Rina', null, {lit(hp)}, {lit(cid)})", sebagai=ANON)


def test_idempoten(db, t):
    cid = str(uuid.uuid4())
    a = pesan(db, [{"variant_id": t.vid, "qty": 2}], cid=cid)
    b = pesan(db, [{"variant_id": t.vid, "qty": 2}], cid=cid)
    assert a == b and len(daftar(db, t)) == 1
    c = pesan(db, [{"variant_id": t.vid, "qty": 2}])
    assert c["code"] != a["code"] and len(daftar(db, t)) == 2


# 5. Jumlah
@pytest.mark.parametrize("qty", [0, -1, 21, 99, 1.5, "1e1", "abc", None, "01x"])
def test_qty_tidak_valid(db, t, qty):
    gagal(db, [{"variant_id": t.vid, "qty": qty}], "Menu tidak valid")


def test_batas_baris_dan_total(db, t):
    pesan(db, [{"variant_id": t.vid, "qty": 20}])
    pesan(db, [{"variant_id": t.vid, "qty": "07"}])
    pesan(db, [{"variant_id": t.vid, "qty": 2}] * 10)
    gagal(db, [{"variant_id": t.vid, "qty": 1}] * 11, "1 sampai 10")
    gagal(db, [{"variant_id": t.vid, "qty": 20}, {"variant_id": t.vid, "qty": 1}], "Maksimal 20 item")
    gagal(db, [{"variant_id": t.vid, "qty": 3}] * 7, "Maksimal 20 item")


@pytest.mark.parametrize("lines", ['{"variant_id":1,"qty":1}', '"x"', 'null', '[1,2]', '[{"variant_id":"1;drop","qty":1}]'])
def test_bentuk_tidak_valid(db, t, lines):
    with pytest.raises(SqlError):
        db.sql(f"select pos_preorder_create($j${lines}$j$::jsonb, 'Rina', '', '{HP}', gen_random_uuid()::text)", sebagai=ANON)


def test_menu_nonaktif(db, t):
    db.sql(f"update pos_variants set active=false where id={t.vid}")
    gagal(db, [{"variant_id": t.vid, "qty": 1}], "Menu tidak valid")
    assert j(db, "select pos_public_order_menu()", ANON) == []


# 6. Stok habis: aturan sama dengan kasir
def test_stok_habis(db, t):
    ing = db.sql("insert into pos_ingredients(name, unit) values ('Susu', 'ml') returning id")[0][0]
    db.sql(f"insert into pos_recipes values ({t.vid}, {ing}, 100)")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({ing}, 'masuk', 50)")  # < 1 porsi
    assert j(db, "select pos_catalog()", t.kasir)["sold_out"] == [t.vid]
    menu = j(db, "select pos_public_order_menu()", ANON)
    assert [v["sold_out"] for i in menu for v in i["variants"] if v["id"] == t.vid] == [True]
    gagal(db, [{"variant_id": t.vid, "qty": 1}], "Teh Tarik 14 oz sedang habis")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({ing}, 'masuk', 500)")
    assert j(db, "select pos_catalog()", t.kasir)["sold_out"] == []
    pesan(db, [{"variant_id": t.vid, "qty": 1}])


# 7. Kode: 4 huruf dari alfabet tanpa I/L/O/0/1, unik di antara pesanan menunggu
def test_kode_pesanan(db, t):
    kode = []
    for i in range(300):
        kode.append(pesan(db, [{"variant_id": t.vid, "qty": 1}], hp=f"hpKode{i:018d}")["code"])
        if i % 50 == 49:
            db.sql("update pos_preorders set created_at = created_at - interval '11 minutes'")
    assert all(len(k) == 4 and set(k) <= ALFABET for k in kode)
    assert len(set(kode)) == len(kode)
    huruf = {c for k in kode for c in k}
    assert len(huruf) >= 28                                     # memakai hampir seluruh alfabet (tidak bias ke sebagian)


# QRIS: pilihan bayar pelanggan, terikat kode + token HP, hanya selama menunggu
def test_pilihan_bayar(db, t):
    k = pesan(db, [{"variant_id": t.vid, "qty": 1}], hp=HP)["code"]
    assert daftar(db, t)[0]["pay"] == "kasir"
    with pytest.raises(SqlError, match="sudah diproses"):
        db.sql(f"select pos_preorder_pay('{k}', 'hpLainBBBBBBBBBBBBBBBBBB', 'qris')", sebagai=ANON)
    with pytest.raises(SqlError, match="tidak valid"):
        db.sql(f"select pos_preorder_pay('{k}', '{HP}', 'gratis')", sebagai=ANON)
    db.sql(f"select pos_preorder_pay('{k}', '{HP}', 'qris')", sebagai=ANON)
    pid = daftar(db, t)[0]["id"]
    assert daftar(db, t)[0]["pay"] == "qris"
    assert j(db, f"select pos_preorder_take({pid})", t.kasir)["pay"] == "qris"
    with pytest.raises(SqlError, match="sudah diproses"):
        db.sql(f"select pos_preorder_pay('{k}', '{HP}', 'kasir')", sebagai=ANON)


# Hak akses (dari audit)
def test_hak_akses(db, t):
    member = db.member("6281200000001")
    pesan(db, [{"variant_id": t.vid, "qty": 1}], siapa=member)
    for siapa, pola in ((ANON, "permission denied"), (member, "Khusus kasir")):
        with pytest.raises(SqlError, match=pola):
            db.sql("select pos_preorder_list()", sebagai=siapa)
        with pytest.raises(SqlError, match=pola):
            db.sql("select pos_preorder_take(1)", sebagai=siapa)
    for q in ("select count(*) from pos_preorders", "select pos__sold_out()", "select pos_checkout('{}'::jsonb)", "select pos_catalog()"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(q, sebagai=ANON)


def test_take_sekali(db, t):
    budi = db.user("budi@x.id", peran="kasir")
    pesan(db, [{"variant_id": t.vid, "qty": 1}])
    pid = daftar(db, t)[0]["id"]
    j(db, f"select pos_preorder_take({pid})", t.kasir)
    with pytest.raises(SqlError, match="sudah dimuat"):
        db.sql(f"select pos_preorder_take({pid})", sebagai=budi)


def test_alur_penuh(db, t):
    ing = db.sql("insert into pos_ingredients(name, unit) values ('Teh', 'g') returning id")[0][0]
    db.sql(f"insert into pos_recipes values ({t.vid}, {ing}, 10)")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({ing}, 'masuk', 1000)")
    pesan(db, [{"variant_id": t.vid, "qty": 2}])
    r = j(db, f"select pos_preorder_take({daftar(db, t)[0]['id']})", t.kasir)
    p = t.payload(lines=r["lines"], total=30000, customer_name=r["name"])
    a, b = t.checkout(p), t.checkout(p)
    assert a["no"] == b["no"] and db.sql("select count(*) from pos_notas")[0][0] == "1"
    assert db.sql(f"select sum(qty) from pos_stock_moves where ingredient_id={ing} and kind='jual'")[0][0] == "-20"
