"""Pesanan online (/menu/): atas nama, WAJIB bayar QRIS dulu (Saya sudah bayar -> kasir cek -> Terima/Tolak),
kedaluwarsa 15 menit bila belum bayar, batas per HP & per IP, idempoten, stok habis, kode, catatan anon diabaikan,
kasir versi lama diminta memuat ulang. Sebagian diambil dari audit QR 2 Des 2026 (proyek/uji_qr)."""
import hashlib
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


def header(h):
    """Prefiks SQL: header HTTP seperti diisi PostgREST (request.headers)."""
    return f"do $h$ begin perform set_config('request.headers', $v${json.dumps(h)}$v$, false); end $h$;\n" if h else ""


def pesan(db, lines, nama="Rina", hp=None, cid=None, siapa=ANON, meja="3", h=None):
    """hp kosong = token HP acak (batas per HP tidak ikut teruji)."""
    cid = cid or str(uuid.uuid4())
    hp = hp or "hp" + uuid.uuid4().hex
    q = f"select pos_preorder_create($j${json.dumps(lines)}$j$::jsonb, {lit(nama)}, {lit(meja)}, {lit(hp)}, {lit(cid)})"
    return json.loads(db.sql(header(h) + q, sebagai=siapa)[-1][0])


def sudah(db, kode, hp):
    db.sql(f"select pos_preorder_paid({lit(kode)}, {lit(hp)})", sebagai=ANON)


def pesan_bayar(db, lines, **kw):
    """Pesan lalu ketuk "Saya sudah bayar"; mengembalikan kode."""
    hp = kw.pop("hp", None) or "hp" + uuid.uuid4().hex
    k = pesan(db, lines, hp=hp, **kw)["code"]
    sudah(db, k, hp)
    return k


def gagal(db, lines, pola, **kw):
    with pytest.raises(SqlError, match=pola):
        pesan(db, lines, **kw)


def daftar(db, t):
    return j(db, "select pos_preorder_list(2)", t.kasir)


def terima(db, t, pid):
    return j(db, f"select pos_preorder_take({pid}, 2)", t.kasir)


def status(db, kode):
    return j(db, f"select pos_preorder_status({lit(kode)})", ANON)


def opsi(db, nama):
    return int(db.sql(f"select id from pos_options where name = '{nama}'")[0][0])


@pytest.fixture
def t(db):
    return Toko(db)


@pytest.fixture
def satu(t):
    return [{"variant_id": t.vid, "qty": 1}]


@pytest.fixture
def pilihan(db, t):
    db.sql(f"update pos_items set has_options = true where id = (select item_id from pos_variants where id = {t.vid})")
    return {n: opsi(db, n) for n in ("Less sugar", "Tanpa gula", "Less ice", "Extra shot")}


# ---------- Alur bayar dulu ----------
def test_alur_bayar_dulu(db, t, satu):
    k = pesan(db, satu, hp=HP)["code"]
    assert status(db, k) == {"status": "menunggu_bayar", "reason": None}
    L = daftar(db, t)
    assert L[0]["paid_at"] is None                                # tampil samar di kasir
    with pytest.raises(SqlError, match="belum menandai sudah bayar"):
        terima(db, t, L[0]["id"])
    with pytest.raises(SqlError, match="kedaluwarsa atau diproses"):
        sudah(db, k, "hpLainBBBBBBBBBBBBBBBBBB")                  # HP lain tidak bisa menandai
    sudah(db, k, HP)
    (t1,) = db.sql("select paid_claimed_at from pos_preorders")[0]
    sudah(db, k, HP)                                              # ketuk ulang: tidak apa-apa, tercatat sekali
    assert db.sql("select paid_claimed_at from pos_preorders")[0][0] == t1
    assert status(db, k)["status"] == "menunggu_cek"
    assert daftar(db, t)[0]["paid_at"] is not None
    r = terima(db, t, L[0]["id"])
    assert r["code"] == k and r["name"] == "Rina"
    assert status(db, k)["status"] == "diterima"
    with pytest.raises(SqlError, match="kedaluwarsa atau diproses"):
        sudah(db, k, HP)


def test_urutan_daftar_kasir(db, t, satu):
    a = pesan(db, satu, nama="Belum")["code"]
    b = pesan_bayar(db, satu, nama="Sudah")
    assert [p["code"] for p in daftar(db, t)] == [b, a]           # yang sudah bayar di atas


def test_kedaluwarsa_15_menit(db, t, satu):
    a = pesan(db, satu, hp=HP)["code"]
    b = pesan_bayar(db, satu)
    db.sql("update pos_preorders set created_at = now() - interval '16 minutes'")
    assert status(db, a)["status"] == "kedaluwarsa"
    assert status(db, b)["status"] == "menunggu_cek"              # sudah bayar: 2 jam sejak ditandai
    assert [p["code"] for p in daftar(db, t)] == [b]
    db.sql(f"update pos_preorders set paid_claimed_at = now() - interval '121 minutes' where code = '{b}'")
    assert status(db, b)["status"] == "kedaluwarsa" and daftar(db, t) == []
    pid = db.sql(f"select id from pos_preorders where code = '{b}'")[0][0]
    with pytest.raises(SqlError, match="kedaluwarsa"):
        terima(db, t, pid)
    assert status(db, "ZZZZ")["status"] == "kedaluwarsa" and status(db, "<x>")["status"] == "kedaluwarsa"


def test_kelonggaran_bayar_20_menit(db, t, satu):
    """Tampilan & daftar kasir tetap 15 menit, tapi tombol bayar masih diterima sampai 20 menit (bayar di detik terakhir)."""
    a = pesan(db, satu, hp=HP)["code"]
    c = pesan(db, satu, hp="hpLainBBBBBBBBBBBBBBBBBB")["code"]
    db.sql("update pos_preorders set created_at = now() - interval '16 minutes'")
    assert status(db, a)["status"] == "kedaluwarsa" and daftar(db, t) == []
    sudah(db, a, HP)                                              # masih dalam kelonggaran
    assert status(db, a)["status"] == "menunggu_cek" and [p["code"] for p in daftar(db, t)] == [a]
    db.sql(f"update pos_preorders set created_at = now() - interval '21 minutes' where code = '{c}'")
    with pytest.raises(SqlError, match="kedaluwarsa atau diproses"):
        sudah(db, c, "hpLainBBBBBBBBBBBBBBBBBB")
    assert status(db, c)["status"] == "kedaluwarsa"


# ---------- Nama ----------
@pytest.mark.parametrize("nama", ["", "  ", "A", " B ", "x" * 31, None, "​​A‮", "⁦⁩"])
def test_nama_wajib(db, t, satu, nama):
    gagal(db, satu, "Isi nama 2 sampai 30", nama=nama)


def test_nama_dirapikan_meja_diabaikan(db, t, satu):
    pesan_bayar(db, satu, nama="  Budi \n\t Santoso ", meja="<b>99</b>")
    pesan_bayar(db, satu, nama="x" * 30)
    pesan_bayar(db, satu, nama="Ri​na‮⁦­" + "y" * 26)   # 30 huruf setelah dibersihkan
    L = daftar(db, t)
    assert [p["name"] for p in L] == ["Budi Santoso", "x" * 30, "Rina" + "y" * 26]
    assert "table" not in L[0]
    assert db.sql("select count(*) from pos_preorders where table_no <> ''") == [("0",)]


# ---------- Pilihan; catatan dari pelanggan diabaikan ----------
def test_catatan_anon_diabaikan(db, t):
    pesan_bayar(db, [{"variant_id": t.vid, "qty": 1, "note": "<b>jangan panas</b>" * 10}])
    assert daftar(db, t)[0]["lines"] == [{"variant_id": t.vid, "qty": 1}]
    assert db.sql("select count(*) from pos_preorders where lines::text like '%note%'") == [("0",)]


def test_pilihan_dibawa_harga_dihitung_ulang(db, t, pilihan):
    p = pilihan
    r = pesan(db, [{"variant_id": t.vid, "qty": 2, "options": [p["Extra shot"], p["Less sugar"]], "price": 1},
                   {"variant_id": t.vid, "qty": 1}], hp=HP)
    assert r["total"] == 2 * 18000 + 15000
    sudah(db, r["code"], HP)
    L = daftar(db, t)
    assert L[0]["lines"] == [{"variant_id": t.vid, "qty": 2, "options": [p["Less sugar"], p["Extra shot"]]},
                             {"variant_id": t.vid, "qty": 1}]
    lines = terima(db, t, L[0]["id"])["lines"]
    with pytest.raises(SqlError, match="Harga berubah"):
        t.checkout(t.payload(lines=lines, total=30000))
    n = t.checkout(t.payload(lines=lines, total=51000, method_id=t.qris, cash_received=None))
    assert n["total"] == 51000
    assert db.sql("select '[' || options || ']' from pos_nota_lines order by id") == [("[Less sugar, Extra shot]",), ("[]",)]


def test_pilihan_tidak_valid(db, t, pilihan):
    p = pilihan
    base = {"variant_id": t.vid, "qty": 1}
    for o in ([999999], ["1"], [p["Less sugar"], p["Less sugar"]], "x", [1.5]):
        gagal(db, [{**base, "options": o}], "Pilihan tidak valid")
    gagal(db, [{**base, "options": [p["Less sugar"], p["Tanpa gula"]]}], "satu saja per grup")
    db.sql(f"update pos_options set active = false where id = {p['Less ice']}")
    gagal(db, [{**base, "options": [p["Less ice"]]}], "Pilihan tidak valid")
    db.sql("update pos_items set has_options = false")
    gagal(db, [{**base, "options": [p["Less sugar"]]}], "Pilihan tidak valid")
    pesan(db, [{**base, "options": []}])
    pesan(db, [{**base, "options": None}])


def test_menu_publik(db, t, pilihan):
    menu = j(db, "select pos_public_order_menu()", ANON)
    teh = next(i for i in menu if i["name"] == "Teh Tarik")
    assert {o["name"] for o in teh["options"]} >= {"Less sugar", "Extra shot"}
    assert set(teh["options"][0]) == {"id", "grp", "name", "price", "single"}
    assert teh["variants"][0]["sold_out"] is False
    db.sql("update pos_options set active = false")             # live: semua pilihan dimatikan pemilik
    assert next(i for i in j(db, "select pos_public_order_menu()", ANON) if i["name"] == "Teh Tarik")["options"] == []


# ---------- Tolak & status ----------
def test_tolak_dan_status(db, t, satu):
    a, b = pesan_bayar(db, satu), pesan_bayar(db, satu)
    ida, idb = [p["id"] for p in daftar(db, t)]
    with pytest.raises(SqlError, match="Pilih alasan"):
        db.sql(f"select pos_preorder_reject({ida}, 'bosan')", sebagai=t.kasir)
    with pytest.raises(SqlError, match="permission denied"):
        db.sql(f"select pos_preorder_reject({ida}, 'iseng')", sebagai=ANON)
    with pytest.raises(SqlError, match="Khusus kasir"):
        db.sql(f"select pos_preorder_reject({ida}, 'iseng')", sebagai=db.member("6281200000009"))
    db.sql(f"select pos_preorder_reject({ida}, 'tidak_dibayar')", sebagai=t.kasir)
    assert [p["id"] for p in daftar(db, t)] == [idb]
    assert status(db, a) == {"status": "ditolak", "reason": "tidak_dibayar"}
    assert db.sql("select action, new->>'reason', old->>'code', by_user from pos_audit where tbl = 'pos_preorders'") \
        == [("tolak", "tidak_dibayar", a, t.kasir["sub"])]
    with pytest.raises(SqlError, match="sudah diterima atau ditolak"):
        terima(db, t, ida)
    terima(db, t, idb)
    with pytest.raises(SqlError, match="sudah diterima atau ditolak"):
        db.sql(f"select pos_preorder_reject({idb}, 'habis_refund')", sebagai=t.kasir)
    c = pesan(db, satu)["code"]                                  # belum bayar pun bisa ditolak (spam)
    db.sql(f"select pos_preorder_reject({daftar(db, t)[0]['id']}, 'habis_refund')", sebagai=t.kasir)
    assert status(db, c) == {"status": "ditolak", "reason": "habis_refund"}


# ---------- Kasir versi lama (kasir-v42) ----------
def test_kasir_lama_diminta_muat_ulang(db, t, satu):
    assert j(db, "select pos_preorder_list()", t.kasir) == []
    pesan(db, satu)                                              # belum bayar: belum perlu pengingat
    assert j(db, "select pos_preorder_list()", t.kasir) == []
    pesan_bayar(db, satu)
    assert [p["name"] for p in j(db, "select pos_preorder_list()", t.kasir)] == ["Muat ulang aplikasi kasir"]
    pid = daftar(db, t)[0]["id"]
    for q in (f"select pos_preorder_take({pid})", f"select pos_preorder_take({pid}, 1)", "select pos_preorder_list(1)"):
        with pytest.raises(SqlError, match="Muat ulang aplikasi kasir"):
            db.sql(q, sebagai=t.kasir)
    assert db.sql(f"select count(*) from pos_preorders where taken_at is not null") == [("0",)]


# ---------- Anti-spam: per HP, per IP, global; idempoten ----------
def test_batas_per_hp(db, t, satu):
    for _ in range(3):
        pesan(db, satu, hp=HP)
    gagal(db, satu, hp=HP, pola="Masih ada 3 pesanan menunggu dari HP ini")
    pesan(db, satu, hp="hpLainBBBBBBBBBBBBBBBBBB")              # HP lain tidak terkena
    for p in daftar(db, t):
        db.sql(f"select pos_preorder_reject({p['id']}, 'iseng')", sebagai=t.kasir)
    pesan(db, satu, hp=HP)
    pesan(db, satu, hp=HP)                                       # 5 dalam satu jam
    db.sql("update pos_preorders set created_at = now() - interval '16 minutes' where rejected_at is null")
    pesan(db, satu, hp=HP)                                       # yang belum bayar sudah kedaluwarsa -> tidak dihitung menunggu
    gagal(db, satu, hp=HP, pola="Terlalu banyak pesanan dari HP ini")
    db.sql("update pos_preorders set created_at = now() - interval '61 minutes'")
    pesan(db, satu, hp=HP)


def test_batas_per_ip(db, t, satu):
    """Hanya cf-connecting-ip (diisi Cloudflare); x-forwarded-for bisa dipalsukan pelanggan -> diabaikan."""
    cf = {"cf-connecting-ip": "203.0.113.7"}
    for _ in range(5):
        pesan(db, satu, h=cf)       # HP berbeda, IP sama
    gagal(db, satu, h=cf, pola="Masih ada 5 pesanan belum dibayar dari jaringan ini")
    gagal(db, satu, h={**cf, "x-forwarded-for": "1.1.1.1"}, pola="dari jaringan ini")
    pesan(db, satu, h={"cf-connecting-ip": "198.51.100.1"})      # IP lain tidak terkena
    pesan(db, satu, h={"x-forwarded-for": "203.0.113.7"})        # tanpa cf-connecting-ip: batas IP dilewati
    pesan(db, satu)
    hs = {r[0] for r in db.sql("select ip_hash from pos_preorders where ip_hash is not null")}
    assert hs == {hashlib.sha256(b"203.0.113.7").hexdigest(), hashlib.sha256(b"198.51.100.1").hexdigest()}
    assert db.sql("select count(*) from pos_preorders where ip_hash is null")[0][0] == "2"
    # yang sudah ditandai bayar tidak dihitung "belum dibayar" dan tidak dihitung "batal"
    for (kode,) in db.sql(f"select code from pos_preorders where ip_hash = '{hashlib.sha256(b'203.0.113.7').hexdigest()}'"):
        db.sql(f"update pos_preorders set paid_claimed_at = now() where code = '{kode}'")
    for _ in range(5):
        pesan(db, satu, h=cf)
    # 5 belum bayar itu kedaluwarsa = batal; 1 lagi ditolak -> 6 batal dalam satu jam
    db.sql("update pos_preorders set created_at = now() - interval '16 minutes' where paid_claimed_at is null")
    p = pesan(db, satu, h=cf)
    pid = db.sql(f"select id from pos_preorders where code = '{p['code']}'")[0][0]
    db.sql(f"select pos_preorder_reject({pid}, 'iseng')", sebagai=t.kasir)
    gagal(db, satu, h=cf, pola="Terlalu banyak pesanan batal dari jaringan ini")
    pesan(db, satu, h={"cf-connecting-ip": "198.51.100.1"})
    db.sql("update pos_preorders set created_at = now() - interval '61 minutes'")
    pesan(db, satu, h=cf)


def test_batas_global_60(db, t, satu):
    for _ in range(60):
        pesan(db, satu)
    gagal(db, satu, pola="Sedang ramai")
    # yang ditolak kasir tidak ikut dihitung
    db.sql("update pos_preorders set rejected_at = now() where id in (select id from pos_preorders limit 5)")
    pesan(db, satu)
    db.sql("update pos_preorders set created_at = now() - interval '11 minutes'")
    pesan(db, satu)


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


def test_bersih_lebih_3_hari(db, t, satu):
    pesan(db, satu)
    db.sql("insert into pos_preorders(code, name, lines, created_at) select 'OLD' || g, 'x', '[]', now() - interval '4 days' "
           "from generate_series(1, 30) g")
    pesan(db, satu)                                              # paling banyak 20 per pesanan baru
    assert db.sql("select count(*) from pos_preorders where created_at < now() - interval '3 days'") == [("10",)]
    pesan(db, satu)
    assert db.sql("select count(*) from pos_preorders") == [("3",)]


# ---------- Jumlah & bentuk ----------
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


def test_menu_nonaktif(db, t, satu):
    db.sql(f"update pos_variants set active=false where id={t.vid}")
    gagal(db, satu, "Menu tidak valid")
    assert j(db, "select pos_public_order_menu()", ANON) == []


# ---------- Stok habis: aturan sama dengan kasir ----------
def test_stok_habis(db, t, satu):
    ing = db.sql("insert into pos_ingredients(name, unit) values ('Susu', 'ml') returning id")[0][0]
    db.sql(f"insert into pos_recipes values ({t.vid}, {ing}, 100)")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({ing}, 'masuk', 50)")  # < 1 porsi
    assert j(db, "select pos_catalog()", t.kasir)["sold_out"] == [t.vid]
    menu = j(db, "select pos_public_order_menu()", ANON)
    assert [v["sold_out"] for i in menu for v in i["variants"] if v["id"] == t.vid] == [True]
    gagal(db, satu, "Teh Tarik 14 oz sedang habis")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({ing}, 'masuk', 500)")
    assert j(db, "select pos_catalog()", t.kasir)["sold_out"] == []
    pesan(db, satu)


# ---------- Kode: 4 huruf tanpa I/L/O/0/1, unik di antara semua pesanan 24 jam ----------
def test_kode_pesanan(db, t, satu):
    kode = []
    for i in range(300):
        kode.append(pesan(db, satu)["code"])
        if i % 50 == 49:   # lewati batas global; yang lama ditolak/kedaluwarsa tetap tidak boleh berbagi kode
            db.sql("update pos_preorders set created_at = created_at - interval '11 minutes', rejected_at = now()")
    assert all(len(k) == 4 and set(k) <= ALFABET for k in kode)
    assert len(set(kode)) == len(kode)
    assert len({c for k in kode for c in k}) >= 28


# ---------- Hak akses ----------
def test_hak_akses(db, t, satu):
    member = db.member("6281200000001")
    pesan(db, satu, siapa=member)
    for siapa, pola in ((ANON, "permission denied"), (member, "Khusus kasir")):
        for q in ("select pos_preorder_list(2)", "select pos_preorder_take(1, 2)", "select pos_preorder_list()",
                  "select pos_preorder_take(1)"):
            with pytest.raises(SqlError, match=pola):
                db.sql(q, sebagai=siapa)
    for q in ("select count(*) from pos_preorders", "select pos__sold_out()", "select pos_checkout('{}'::jsonb)", "select pos_catalog()"):
        with pytest.raises(SqlError, match="permission denied"):
            db.sql(q, sebagai=ANON)


def test_terima_sekali(db, t, satu):
    budi = db.user("budi@x.id", peran="kasir")
    pesan_bayar(db, satu)
    pid = daftar(db, t)[0]["id"]
    terima(db, t, pid)
    with pytest.raises(SqlError, match="sudah diterima"):
        db.sql(f"select pos_preorder_take({pid}, 2)", sebagai=budi)


def test_alur_penuh(db, t):
    ing = db.sql("insert into pos_ingredients(name, unit) values ('Teh', 'g') returning id")[0][0]
    db.sql(f"insert into pos_recipes values ({t.vid}, {ing}, 10)")
    db.sql(f"insert into pos_stock_moves(ingredient_id, kind, qty) values ({ing}, 'masuk', 1000)")
    pesan_bayar(db, [{"variant_id": t.vid, "qty": 2}])
    r = terima(db, t, daftar(db, t)[0]["id"])
    p = t.payload(lines=r["lines"], total=30000, customer_name=r["name"], method_id=t.qris, cash_received=None)
    a, b = t.checkout(p), t.checkout(p)
    assert a["no"] == b["no"] and db.sql("select count(*) from pos_notas")[0][0] == "1"
    assert db.sql(f"select sum(qty) from pos_stock_moves where ingredient_id={ing} and kind='jual'")[0][0] == "-20"


# ---------- Nota untuk pesanan online (pos_checkout preorder_id) ----------
def diterima(db, t, nama="Rina"):
    pesan_bayar(db, [{"variant_id": t.vid, "qty": 2}], nama=nama)
    pid = [p for p in daftar(db, t) if p["name"] == nama and not p.get("taken_at")][0]["id"]
    return terima(db, t, pid)


def bayar_qris(t, r, **ubah):
    return t.payload(**{"lines": r["lines"], "total": 30000, "customer_name": r["name"], "method_id": t.qris,
                        "cash_received": None, "preorder_id": r["id"], **ubah})


def test_checkout_pesanan_online(db, t):
    r = diterima(db, t)
    t.ditolak(bayar_qris(t, r, method_id=t.tunai, cash_received=50000), "pilih metode QRIS")
    t.ditolak(bayar_qris(t, r, cash_part=10000, cash_received=10000), "QRIS")
    t.ditolak(bayar_qris(t, r, preorder_id="1;x"), "Pesanan online tidak valid")
    p = bayar_qris(t, r)
    a, b = t.checkout(p), t.checkout(p)                          # kirim ulang (idempoten)
    assert a["no"] == b["no"] and db.sql("select count(*) from pos_notas")[0][0] == "1"
    assert db.sql(f"select nota_id from pos_preorders where id = {r['id']}")[0][0] == a["id"]
    assert daftar(db, t) == []                                   # sudah lunas: hilang dari "diterima belum lunas"
    with pytest.raises(SqlError, match="sudah lunas"):
        db.sql(f"select pos_preorder_reload({r['id']}, 2)", sebagai=t.kasir)


def test_checkout_pesanan_belum_diterima_atau_ditolak(db, t):
    pesan_bayar(db, [{"variant_id": t.vid, "qty": 2}])
    pid = daftar(db, t)[0]["id"]
    p = t.payload(lines=[{"variant_id": t.vid, "qty": 2}], total=30000, method_id=t.qris, cash_received=None, preorder_id=pid)
    t.ditolak(p, "belum diterima kasir")
    t.ditolak({**p, "id": str(uuid.uuid4()), "preorder_id": 999999}, "belum diterima kasir")
    # tanpa preorder_id (kasir lama / nota biasa) tetap jalan
    assert t.checkout(t.payload())["no"]


def test_checkout_pesanan_online_offline(db, t):
    """Nota dari antrean offline (HP putus sinyal) membawa preorder_id yang sama."""
    r = diterima(db, t)
    dulu = db.sql("select (now() - interval '10 minutes')::text")[0][0]
    a = t.checkout(bayar_qris(t, r, offline=True, client_at=dulu))
    assert db.sql(f"select nota_id from pos_preorders where id = {r['id']}")[0][0] == a["id"]
    # pisah bill: nota kedua untuk pesanan yang sama boleh, tautan tetap ke nota pertama
    b = t.checkout(bayar_qris(t, r, code="ABCDE23457"))
    assert b["id"] != a["id"] and db.sql(f"select nota_id from pos_preorders where id = {r['id']}")[0][0] == a["id"]


def test_diterima_belum_lunas_dan_muat_lagi(db, t):
    r = diterima(db, t, "Dewi")
    L = daftar(db, t)
    assert [(p["name"], bool(p["taken_at"])) for p in L] == [("Dewi", True)]
    assert db.sql(f"select action from pos_audit where tbl = 'pos_preorders' and row_id = '{r['id']}'") == [("terima",)]
    m = j(db, f"select pos_preorder_reload({r['id']}, 2)", t.kasir)
    assert m == {"id": r["id"], "name": "Dewi", "lines": r["lines"], "code": r["code"]}
    assert ("muat_lagi",) in db.sql(f"select action from pos_audit where tbl = 'pos_preorders' and row_id = '{r['id']}'")
    with pytest.raises(SqlError, match="Muat ulang aplikasi kasir"):
        db.sql(f"select pos_preorder_reload({r['id']}, 1)", sebagai=t.kasir)
    member = db.member("6281200000001")
    for siapa, pola in ((ANON, "permission denied"), (member, "Khusus kasir")):
        with pytest.raises(SqlError, match=pola):
            db.sql(f"select pos_preorder_reload({r['id']}, 2)", sebagai=siapa)
    # lebih dari 2 jam: tidak tampil & tidak bisa dimuat
    db.sql("update pos_preorders set taken_at = now() - interval '121 minutes'")
    assert daftar(db, t) == []
    with pytest.raises(SqlError, match="tidak bisa dimuat lagi"):
        db.sql(f"select pos_preorder_reload({r['id']}, 2)", sebagai=t.kasir)
    pesan_bayar(db, [{"variant_id": t.vid, "qty": 1}], nama="Belum")
    pid = daftar(db, t)[0]["id"]
    with pytest.raises(SqlError, match="tidak bisa dimuat lagi"):
        db.sql(f"select pos_preorder_reload({pid}, 2)", sebagai=t.kasir)
