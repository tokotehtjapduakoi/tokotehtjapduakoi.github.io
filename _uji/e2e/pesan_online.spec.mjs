// E2E pesanan online: pelanggan (/menu/, atas nama, pilihan & catatan, habis, offline, QRIS) -> kasir (kartu, notifikasi,
// Muat dengan pilihan, Tolak) -> pelanggan melihat status. Sebagian dari audit QR 2 Des 2026.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { ambilFoto, bukaHalaman, buatFoto, chromium, jalankanServer, siapJual, siapkanDb } from "./bantu.mjs";

let db, server, browser, sql, foto;
before(async () => {
  db = await siapkanDb(); server = await jalankanServer(db.conninfo); browser = await chromium.launch();
  sql = new pg.Client({ connectionString: db.conninfo }); await sql.connect(); foto = buatFoto();
  // Teh Tarik memakai pilihan (gula/es/extra); Milo Tarik stok habis (bahan tercatat < 1 porsi).
  await sql.query("update pos_items set has_options = true where name = 'Teh Tarik'");
  await sql.query(`with g as (insert into pos_ingredients(name, unit) values ('Bubuk Milo uji', 'g') returning id),
    r as (insert into pos_recipes select v.id, g.id, 30 from g, pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Milo Tarik')
    insert into pos_stock_moves(ingredient_id, kind, qty) select id, 'masuk', 10 from g`);
});
after(async () => { await sql?.end(); await browser?.close(); await server?.tutup(); await db?.tutup(); });

const XSS = `<img src=x onerror="window.__xss=1">`;
// PNG 1x1 untuk menguji pilihan QRIS (gambar QRIS asli belum ada di repo).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function bukaMenu(qris = false) {
  const h = await bukaHalaman(browser, server);
  if (qris) await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  await h.page.goto(server.url + "/menu/");
  await h.page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).waitFor();
  return h;
}

async function pesanTeh(page, nama, { opsi = [], catatan = "" } = {}) {
  await page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).click();
  for (const o of opsi) await page.getByRole("button", { name: o }).click();
  if (catatan) await page.getByLabel(/Catatan/).fill(catatan);
  await page.getByRole("button", { name: /^Masukkan/ }).click();
  await page.getByLabel("Nama pemesan").fill(nama);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  const kode = await page.locator("#kartu-pesanan .kode").innerText();
  assert.match(kode, /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/);
  return kode;
}

let kodeA, kodeB, kodeC;

test("pelanggan: tanpa meja, nama wajib, habis, pilihan & catatan, offline", async () => {
  const { context, page } = await bukaMenu();
  assert.equal(await page.getByLabel("Nomor meja").count(), 0, "kolom meja sudah dihapus");
  // Milo habis: tidak bisa ditambah
  await page.getByLabel("Milo Tarik 14 oz habis").waitFor();
  assert.equal(await page.getByRole("button", { name: "Tambah Milo Tarik 14 oz" }).count(), 0);
  // QRIS tidak ada gambarnya -> pilihan disembunyikan
  await page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).click();
  await page.getByRole("button", { name: "Less sugar" }).click();
  await page.getByRole("button", { name: "Tanpa gula" }).click();            // satu per grup
  assert.equal(await page.getByRole("button", { name: "Less sugar" }).getAttribute("aria-pressed"), "false");
  await page.getByRole("button", { name: "Extra shot +Rp3.000" }).click();
  await page.getByLabel(/Catatan/).fill("x".repeat(80));
  assert.equal((await page.getByLabel(/Catatan/).inputValue()).length, 60);
  await page.getByLabel(/Catatan/).fill("jangan <b>panas</b>");
  await page.getByRole("button", { name: "Masukkan · Rp18.000" }).click();
  await page.getByRole("button", { name: /Kirim pesanan \(1 item · Rp18\.000\)/ }).click();
  await page.getByText("Isi nama 2 sampai 30 huruf.").waitFor();
  // offline: pesan berbahasa Indonesia, tombol tetap bisa ditekan
  await page.getByLabel("Nama pemesan").fill(XSS);
  await context.setOffline(true);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  await page.locator("#pesan", { hasText: "Tidak ada internet, coba lagi" }).waitFor();
  assert.equal(await page.getByRole("button", { name: /Kirim pesanan/ }).isEnabled(), true);
  await context.setOffline(false);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  kodeA = await page.locator("#kartu-pesanan .kode").innerText();
  await page.getByText("Menunggu kasir").waitFor();
  assert.equal(await page.getByRole("button", { name: "Bayar QRIS sekarang" }).count(), 0, "tanpa gambar QRIS, pilihan disembunyikan");
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  const r = await sql.query("select name, table_no, lines, est_total from pos_preorders");
  assert.equal(r.rowCount, 1);
  assert.equal(r.rows[0].name, XSS.slice(0, 30));
  assert.equal(r.rows[0].est_total, 18000);
  assert.deepEqual(r.rows[0].lines[0].note, "jangan <b>panas</b>");
  assert.equal(r.rows[0].lines[0].options.length, 2);
  await context.close();
});

test("pelanggan QRIS: pilih bayar QRIS (gambar ada) -> total & kode tampil", async () => {
  const { context, page } = await bukaMenu(true);
  kodeB = await pesanTeh(page, "Rina", { opsi: ["Less ice"] });
  await page.getByRole("button", { name: "Bayar QRIS sekarang" }).click();
  await page.getByAltText("QRIS Tjap Dua Koi").waitFor();
  await page.getByText("tunjukkan layar bukti bayar ke kasir saat ambil").waitFor();
  assert.ok((await page.locator(".qris").innerText()).includes("Rp15.000"));
  const r = await sql.query("select pay_pref from pos_preorders where code = $1", [kodeB]);
  assert.equal(r.rows[0].pay_pref, "qris");
  await context.close();
});

let ditolak; // halaman pelanggan C dibiarkan terbuka untuk melihat status "ditolak"
test("pelanggan C menunggu", async () => {
  ditolak = await bukaMenu();
  kodeC = await pesanTeh(ditolak.page, "Iseng");
});

test("kasir: kartu nama+kode, badge, Muat membawa pilihan & catatan, QRIS terpilih, Tolak dengan alasan", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server);
  await page.locator("#pesanan-meja").waitFor({ timeout: 15000 });
  await page.getByText("Pesanan online (3)").waitFor();
  assert.equal(await page.locator("#pesanan-meja img").count(), 0, "tidak ada <img> tersisip");
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  for (const k of [kodeA, kodeB, kodeC]) await page.locator(".po-kode", { hasText: k }).waitFor();
  assert.equal(await page.locator(".po-nama").first().innerText(), XSS.slice(0, 30));
  await page.locator('#tab [data-tab="jual"] .badge', { hasText: "3" }).waitFor();
  await page.locator(".po-baru").waitFor();                                   // banner pesanan baru
  // tombol izin notifikasi hanya bila izin belum pernah ditanya (headless: "denied")
  const izin = await page.evaluate(() => Notification.permission);
  assert.equal(await page.getByRole("button", { name: "Aktifkan notifikasi" }).count(), izin === "default" ? 1 : 0);
  await page.getByRole("button", { name: "Suara nyala" }).click();
  await page.getByRole("button", { name: "Suara mati" }).waitFor();
  const kartuB = page.locator(".po", { hasText: kodeB });
  await kartuB.getByText("QRIS — cek mutasi masuk dulu").waitFor();
  await kartuB.getByText("Total Rp15.000").waitFor();
  const kartuA = page.locator(".po", { hasText: kodeA });
  await kartuA.getByText("Total Rp18.000").waitFor();
  assert.ok((await kartuA.innerText()).includes("Tanpa gula, Extra shot"));

  // Tolak C: dua ketuk (Tolak -> alasan)
  const kartuC = page.locator(".po", { hasText: kodeC });
  await kartuC.getByRole("button", { name: "Tolak" }).click();
  await kartuC.getByRole("button", { name: "Iseng/salah" }).click();
  await page.getByText("Pesanan online (2)").waitFor();
  const a = await sql.query("select action, new->>'reason' as r from pos_audit where tbl = 'pos_preorders'");
  assert.deepEqual(a.rows, [{ action: "tolak", r: "iseng" }]);

  // Pesanan baru saat kasir sudah di layar Jual: tampil <= ~8 detik + banner
  const { rows: [{ id: vid }] } = await sql.query("select v.id from pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Teh Tarik' and v.name = '22 oz'");
  const t0 = Date.now();
  const res = await fetch(server.url + "/rest/v1/rpc/pos_preorder_create", { method: "POST", headers: { apikey: "uji-anon", "content-type": "application/json" },
    body: JSON.stringify({ p_lines: [{ variant_id: vid, qty: 1 }], p_name: "Dewi", p_device: "hpDewiDDDDDDDDDDDDDDDDDD", p_client_id: crypto.randomUUID() }) });
  assert.equal(res.status, 200);
  await page.locator(".po-nama", { hasText: "Dewi" }).waitFor({ timeout: 12000 });
  console.log("DETIK_SAMPAI_TAMPIL", ((Date.now() - t0) / 1000).toFixed(1));
  assert.ok(Date.now() - t0 < 11000);
  await page.locator(".po-baru", { hasText: "Dewi" }).waitFor();
  await page.getByText("Pesanan online (3)").waitFor();

  // Muat A: pilihan & catatan ikut ke keranjang, harga termasuk extra shot
  await kartuA.getByRole("button", { name: "Muat" }).click();
  await page.getByText("Rp18.000 × 1 = Rp18.000").waitFor();
  await page.getByText("Tanpa gula, Extra shot").waitFor();
  await page.getByText("“jangan <b>panas</b>”").waitFor();
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  assert.equal(await page.locator("#nama-gelas").inputValue(), XSS.slice(0, 30));
  await page.getByRole("button", { name: "Tunai" }).click();
  await page.getByLabel("Uang diterima").fill("20000");
  await ambilFoto(page, foto);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").waitFor();
  const n = await sql.query("select l.options, l.note, l.price from pos_nota_lines l join pos_notas n on n.id = l.nota_id where n.status = 'lunas'");
  assert.deepEqual(n.rows, [{ options: "Tanpa gula, Extra shot", note: "jangan <b>panas</b>", price: 18000 }]);

  // Muat B (QRIS): metode QRIS langsung terpilih
  await page.getByRole("button", { name: "Nota baru" }).click();
  await page.locator(".po", { hasText: kodeB }).getByRole("button", { name: "Muat" }).click();
  await page.getByText("Less ice").waitFor();
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "QRIS" }).getAttribute("aria-pressed"), "true");
  await context.close();
});

test("pelanggan C melihat Pesanan ditolak", async () => {
  await ditolak.page.getByText("Pesanan ditolak").waitFor({ timeout: 20000 });
  await ditolak.context.close();
});
