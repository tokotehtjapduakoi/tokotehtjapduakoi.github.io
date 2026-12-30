// Uji kasir/menu-mandiri.sql di PGlite (tanpa database asli): tutup online, habis hari ini, sakelar antrean, menu dari HP, dan izinnya.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
// urutan pasang diambil dari db.py (dipakai CI) supaya hanya ada satu daftar
const DASAR = [...baca("_uji/db.py").match(/for f in \(AKAR[\s\S]*?\):/)[0].matchAll(/AKAR((?: \/ "[^"]+")+)/g)].map((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).join("/"))
  .filter((f) => f !== "kasir/menu-mandiri.sql").concat("booth/antrean-cetak.sql", "booth/antrean-printer.sql");
const BARU = "kasir/menu-mandiri.sql", FOTO = "0123456789abcdef0123456789abcdef.jpg", FOTO2 = "f".repeat(32) + ".jpg";
let db, P, K, T;
const isi = (sql, p) => db.query(sql, p).then((r) => Object.values(r.rows[0] ?? {})[0]);
const orang = async (email, role, aal = "aal1") => {
  const id = await isi("insert into auth.users(email) values ($1) returning id", [email]);
  if (role) await db.query("insert into kk_staff(user_id, role, name) values ($1, $2, $3)", [id, role, email]);
  return { sub: id, role: "authenticated", aal, email };
};
const jadi = (siapa, sql, p = []) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(siapa ?? { role: "anon" })]);
  await tx.exec("set local role " + (siapa ? "authenticated" : "anon"));
  return Object.values((await tx.query(sql, p)).rows[0] ?? {})[0];
});
const tolak = (j, pola) => assert.rejects(j, (e) => (assert.match(e.message, pola), true));
const online = () => jadi(null, "select pos_pesan_online() x"), menu = () => jadi(null, "select pos_public_order_menu() x");
const pesan = () => db.query("insert into pos_preorders(code, name, lines, device) values ('A' || floor(random() * 1e6)::text, 'Rina', '[]', 'hpujiAAAAAAAAAAAAAAAAAAA')");
const tambah = (x = {}) => jadi(P, "select pos_menu_tambah($1) x", [JSON.stringify({ name: "Kopi Tarik", category: "Minuman", variants: [{ name: "SIZE M", price: 1000 }, { name: "SIZE L", price: 2000 }], ...x })]);
const simpan = (x) => jadi(P, "select pos_item_save($1) x", [JSON.stringify(x)]);

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of [...DASAR, BARU, BARU]) await db.exec(baca(f)); // dua kali = aman diulang
  await db.exec("update pos_masuk_setelan set nyala = false"); // persetujuan masuk diuji di test_kasir_masuk.mjs
  await db.exec("create or replace function public.pos__shift_jalan() returns boolean language sql stable as $$ select true $$; create or replace function public.pos__pesan_ditutup() returns boolean language sql stable as $$ select false $$");
  P = await orang("pemilik@uji.id", "pemilik", "aal2"); K = await orang("kru@uji.id", "kasir"); T = await orang("tamu@uji.id");
});
beforeEach(async () => {
  await db.exec(`delete from pos_audit; delete from pos_preorders; delete from pos_price_history; delete from pos_recipes; delete from pos_variants; delete from pos_items; delete from storage.objects;
    update pos_settings set online_tutup = false, online_tutup_sampai = null, online_tutup_pesan = null, closed_until = null; update kk_program set value = 1 where key in ('antrean_minuman','antrean_cetak');
    update kk_program set value = 0 where key = 'antrean_online'`);
});

test("tutup online: pelanggan tahu sebabnya, pesanan baru ditolak, buka lagi berjalan", async () => {
  assert.equal((await online()).buka, true); await pesan();
  const r = await jadi(P, "select pos_online_tutup_set(true, null, '  Hujan   deras ') x");
  assert.equal(r.online.ditutup, true);
  const o = await online(); assert.deepEqual([o.buka, o.sebab, o.pesan, o.buka_lagi], [false, "ditutup", "Hujan deras", null]);
  await tolak(pesan(), /sedang ditutup/);
  await jadi(P, "select pos_online_tutup_set(false) x"); assert.equal((await online()).buka, true); await pesan();
});
test("tutup online sampai jam tertentu: buka sendiri", async () => {
  await jadi(P, "select pos_online_tutup_set(true, now() + interval '1 hour') x"); assert.ok((await online()).buka_lagi);
  await db.exec("update pos_settings set online_tutup_sampai = now() - interval '1 second'");
  assert.equal((await online()).buka, true); await pesan();
  await tolak(jadi(P, "select pos_online_tutup_set(true, now() - interval '1 hour') x"), /belum lewat/);
  await tolak(jadi(P, "select pos_online_tutup_set(true, null, repeat('a', 81)) x"), /80 huruf/);
});
test("habis: ditandai kru, terlihat di menu, besok hilang sendiri", async () => {
  await tambah(); const v = await isi("select id from pos_variants order by id");
  const r = await jadi(K, "select pos_habis_set($1, true) x", [v]); assert.deepEqual(r.habis, [Number(v)]);
  assert.deepEqual((await menu())[0].variants.map((x) => x.sold_out), [true, false]);
  assert.ok((await isi("select pos__sold_out() x")).map(Number).includes(Number(v)));
  await db.exec("update pos_variants set habis_hari = habis_hari - 1 where habis_hari is not null");
  assert.equal((await menu())[0].variants[0].sold_out, false);
  await jadi(K, "select pos_habis_set($1, true) x", [v]); await jadi(K, "select pos_habis_set($1, false) x", [v]);
  assert.equal((await menu())[0].variants[0].sold_out, false);
  assert.equal(Number(await isi("select count(*) from pos_audit where action in ('habis','ada_lagi')")), 3);
  await tolak(jadi(K, "select pos_habis_set(999999, true) x"), /Ukuran tidak ada/);
});
test("sakelar antrean: minuman hilang dari TV, cetak menolak yang baru saja", async () => {
  await db.exec("set session_replication_role = replica");
  await db.exec("insert into pos_notas(id, no, cashier, device, shift_id, client_at, subtotal, total, server_total, method_id, photo_path, status) values (gen_random_uuid(), 'K261229-012', gen_random_uuid(), 'hp', 1, now(), 1, 1, 1, 1, 'a.jpg', 'lunas')");
  await db.exec("set session_replication_role = origin");
  const tv = () => jadi(null, "select pos_antrean_tv() x");
  assert.deepEqual((await tv()).dibuat, [12]);
  const s = await jadi(P, "select pos_sakelar_set('antrean_minuman', false) x"); assert.equal(s.antrean.antrean_minuman, false);
  assert.deepEqual((await tv()).dibuat, []);
  await jadi(P, "select pos_sakelar_set('antrean_online', true) x"); assert.equal(await isi("select value from kk_program where key = 'antrean_online'"), 1);
  await jadi(P, "select pos_sakelar_set('antrean_cetak', false) x");
  await tolak(db.query("insert into booth_antre default values"), /Antrean cetak sedang dimatikan/);
  await jadi(P, "select pos_sakelar_set('antrean_cetak', true) x");
  await assert.rejects(db.query("insert into booth_antre default values"), (e) => !/dimatikan/.test(e.message));
  await tolak(jadi(P, "select pos_sakelar_set('gacha_ur_permil', true) x"), /tidak dikenal/);
});
test("tambah menu lengkap: langsung tampil di paling bawah kategorinya, sebelum Booth", async () => {
  await db.exec("insert into pos_items(name, category, sort) values ('Teh', 'Minuman', 4), ('iPadBooth', 'Booth', 900)");
  await db.query("insert into storage.objects(bucket_id, name) values ('menu-foto', $1)", [FOTO]);
  await tambah({ foto: FOTO, description: "Kopi susu ditarik" });
  await tambah({ name: "Roti", category: "Makanan" }); await tambah({ name: "Dimsum", category: " makanan " });
  await db.exec("insert into pos_variants(item_id, name, price) select id, 'x', 1 from pos_items where name in ('Teh', 'iPadBooth')");
  const m = await menu(); assert.deepEqual(m.map((x) => x.name), ["Teh", "Kopi Tarik", "Roti", "Dimsum", "iPadBooth"]);
  assert.equal(m[1].foto, FOTO); assert.equal(m[3].category, "Makanan"); assert.deepEqual(m[1].variants.map((x) => x.price), [1000, 2000]);
});
test("tambah menu: yang salah ditolak utuh, tidak ada sisa setengah jadi", async () => {
  await tolak(tambah({ variants: [] }), /1 sampai 8/); await tolak(tambah({ variants: "x" }), /minimal satu/); await tolak(tambah({ name: " " }), /Nama menu/);
  await tolak(tambah({ category: "" }), /kategori/i); await tolak(tambah({ category: "hadiah" }), /dipakai sistem/);
  await tolak(tambah({ variants: [{ name: "SIZE M", price: 1 }, { name: "size m", price: 2 }] }), /kosong atau sama/);
  await tolak(tambah({ variants: [{ name: "SIZE M", price: 1 }, { name: "SIZE L", price: "abc" }] }), /angka/);
  await tolak(tambah({ foto: FOTO2 }), /belum terunggah/); await tolak(tambah({ foto: "../../x.svg" }), /belum terunggah/);
  assert.equal(Number(await isi("select count(*) from pos_items")), 0);
  await tambah(); await tolak(tambah({ name: "kopi  tarik" }), /sudah ada/); assert.equal(Number(await isi("select count(*) from pos_items")), 1);
});
test("urutan: tersimpan, dan daftar lama dari HP lain ditolak", async () => {
  const a = Number(await tambah()), b = Number(await tambah({ name: "Milo" }));
  await jadi(P, "select pos_menu_urut($1) x", [[b, a]]); assert.deepEqual((await menu()).map((x) => x.name), ["Milo", "Kopi Tarik"]);
  await tambah({ name: "Baru" }); await tolak(jadi(P, "select pos_menu_urut($1) x", [[a, b]]), /Muat ulang/);
  assert.deepEqual((await menu()).map((x) => x.name), ["Milo", "Kopi Tarik", "Baru"]);
});
test("riwayat dan kembalikan: hanya kolom yang dipilih, perubahan sesudahnya tetap", async () => {
  await db.query("insert into storage.objects(bucket_id, name) values ('menu-foto', $1), ('menu-foto', $2)", [FOTO, FOTO2]);
  const a = Number(await tambah({ foto: FOTO }));
  await simpan({ id: a, foto: FOTO2 }); await simpan({ id: a, name: "Kopi Baru" });
  const v = Number(await isi("select id from pos_variants order by id")); await jadi(P, "select pos_variant_save($1) x", [JSON.stringify({ id: v, price: 9000 })]);
  const riwayat = () => jadi(P, "select pos_menu_riwayat($1) x", [a]), kembali = (id) => jadi(P, "select pos_menu_kembalikan($1) x", [id]);
  const r = await riwayat(); assert.deepEqual(r.map((x) => x.perubahan[0].nama), ["Harga SIZE M", "Nama", "Foto", "Tampil di menu"]);
  assert.deepEqual(r[0].perubahan, [{ kunci: "price", nama: "Harga SIZE M", sebelum: 1000, sesudah: 9000, sekarang: 9000 }]); assert.equal(r[0].oleh, "pemilik@uji.id"); assert.equal(r[3].tambah, true);
  assert.equal((await kembali(r[2].id)).baru, true); let m = (await menu())[0]; assert.deepEqual([m.name, m.foto], ["Kopi Baru", FOTO]);
  await kembali(r[0].id); m = (await menu())[0]; assert.equal(m.variants[0].price, 1000);
  // ketukan kedua tidak membuat baris; baris baru menunjuk asalnya
  assert.deepEqual(await kembali(r[0].id), { baru: false }); const r2 = await riwayat(); assert.equal(r2.length, 6); assert.equal(r2[0].dikembalikan_dari, r[0].id); assert.equal(r2.find((x) => x.id === r[0].id).perubahan[0].sekarang, 1000);
  // batal tambah menu = sembunyi, bukan hapus
  await kembali(r[3].id); assert.equal(await isi("select active from pos_items where id = $1", [a]), false); assert.equal(Number(await isi("select count(*) from pos_items where id = $1", [a])), 1); await simpan({ id: a, active: true });
  await tolak(jadi(P, "select pos_menu_kembalikan(999999) x"), /tidak ada/);
  await simpan({ id: a, foto: null }); assert.equal((await menu())[0].foto, null); // hapus foto = gambar bawaan
});
test("ukuran: tambah, ganti nama, harga; dua HP bersamaan tidak saling menimpa", async () => {
  const a = Number(await tambah()), uk = (x) => jadi(P, "select pos_menu_ukuran($1) x", [JSON.stringify(x)]);
  const v = Number(await uk({ item_id: a, name: "Botol", price: 5000 })); await uk({ id: v, name: "Botol 1 L", price: 6000, lama: { name: "Botol", price: 5000 } });
  await tolak(uk({ id: v, price: 7000, lama: { price: 5000 } }), /HP lain/); await uk({ id: v, price: 7000, lama: { name: "Botol" } }); // kolom yang tidak diubah tidak ikut dicek
  await tolak(uk({ id: v, name: "size m" }), /kosong atau sama/); await tolak(uk({ id: v, price: -1 }), /angka/); await tolak(uk({ item_id: a, name: "X" }), /angka/); await tolak(uk({ item_id: 999, name: "X", price: 1 }), /Menu tidak ada/);
  assert.deepEqual((await menu())[0].variants.map((x) => [x.name, x.price]), [["SIZE M", 1000], ["SIZE L", 2000], ["Botol 1 L", 7000]]);
  await simpan({ id: a, name: "Kopi A", lama: { name: "Kopi Tarik" } }); await tolak(simpan({ id: a, name: "Kopi B", lama: { name: "Kopi Tarik" } }), /HP lain/);
  await uk({ id: v, active: false }); assert.equal((await menu())[0].variants.length, 2);
});
test("izin: pengunjung, akun biasa, kru, dan pemilik tanpa langkah kedua", async () => {
  await tambah(); const v = Number(await isi("select id from pos_variants")), PEMILIK = ["pos_online_tutup_set(true)", "pos_sakelar()", "pos_sakelar_set('antrean_cetak', false)", "pos_menu_tambah('{}')", "pos_menu_ukuran('{}')", "pos_menu_urut('{1}')", "pos_menu_riwayat(1)", "pos_menu_kembalikan(1)", "pos_item_save('{\"name\":\"x\"}')", "pos_catalog_all()"];
  for (const f of PEMILIK) {
    await tolak(jadi(null, `select ${f} x`), /permission denied/);
    for (const s of [T, K, { ...P, aal: "aal1" }]) await tolak(jadi(s, `select ${f} x`), /Khusus pemilik/);
  }
  for (const f of [`pos_habis_set(${v}, true)`, "pos_habis_kini()"]) { await tolak(jadi(null, `select ${f} x`), /permission denied/); await tolak(jadi(T, `select ${f} x`), /Khusus kasir/); }
  for (const f of ["pos__sold_out()", "pos__habis_kini()", "pos__online_ditutup()", "pos__kategori_rapi('a')"]) for (const s of [null, K, P]) await tolak(jadi(s, `select ${f} x`), /permission denied/);
  for (const s of [null, T, K]) assert.ok((await jadi(s, "update pos_items set name = 'dibajak' returning 1").catch(() => "ditolak")) !== 1);
  assert.equal(await isi("select name from pos_items"), "Kopi Tarik");
});
test("unggah foto: hanya pemilik langkah kedua, nama acak .jpg saja, tidak bisa ditimpa", async () => {
  const up = (s, n) => jadi(s, "insert into storage.objects(bucket_id, name) values ('menu-foto', $1) returning 1", [n]);
  for (const s of [null, T, K, { ...P, aal: "aal1" }]) await tolak(up(s, FOTO), /row-level security/);
  for (const n of ["a.jpg", "x/" + FOTO, FOTO.replace("jpg", "svg")]) await tolak(up(P, n), /row-level security/);
  assert.equal(await up(P, FOTO), 1);
  assert.notEqual(await jadi(P, "update storage.objects set name = $1 where bucket_id = 'menu-foto' returning 1", [FOTO2]).catch(() => 0), 1);
});
test("pembatal: menu, TV, dan pesanan kembali seperti sebelumnya", async () => {
  const d = new PGlite({ extensions: { pgcrypto } }); for (const f of DASAR) await d.exec(baca(f));
  await d.exec("insert into pos_items(name, category) values ('Teh', 'Minuman'); insert into pos_variants(item_id, name, price) select id, 'SIZE M', 1 from pos_items");
  const foto = async () => JSON.stringify([(await d.query("select pos_pesan_online() a, pos__sold_out() c, pos_antrean_tv() - 'now' d")).rows, (await d.query("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace")).rows, (await d.query("select count(*)::int n from information_schema.columns where table_schema = 'public'")).rows]);
  const awal = await foto(); await d.exec(baca(BARU)); assert.notEqual(await foto(), awal); await d.exec(baca("kasir/batal-menu-mandiri.sql")); assert.equal(await foto(), awal);
  assert.equal((await d.query("select pos_public_order_menu() m")).rows[0].m[0].name, "Teh"); await d.close();
});
