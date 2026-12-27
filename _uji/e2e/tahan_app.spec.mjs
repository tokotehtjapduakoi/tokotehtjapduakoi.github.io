// E2E "tahan banting" untuk menu online & Kolam Koi: ketuk dobel, sinyal lambat/putus, draf setelah refresh,
// tombol Back, nama panjang & berisi skrip, huruf besar (layar sempit), layar mendatar.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, pakaiNomor, siapkanDb } from "./bantu.mjs";

let db, server, browser, sql;
before(async () => {
  db = await siapkanDb(); server = await jalankanServer(db.conninfo); browser = await chromium.launch();
  sql = new pg.Client({ connectionString: db.conninfo }); await sql.connect();
  await sql.query("update pos_items set has_options = true where name = 'Teh Tarik'");
});
after(async () => { await sql?.end(); await browser?.close(); await server?.tutup(); await db?.tutup(); });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const XSS = `"><img src=x onerror=f()>`;

async function bukaMenu() {
  const h = await bukaHalaman(browser, server);
  await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  await h.context.addInitScript(() => { window.f = () => { window.__xss = 1; }; });
  await h.page.goto(server.url + "/menu/");
  await h.page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).waitFor();
  return h;
}
async function tambahTeh(page) {
  await page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).click();
  await page.getByRole("button", { name: /^Masukkan/ }).click();
}
/** Lebar isi tidak melebihi layar (tidak ada geser ke samping). */
async function tanpaGeserSamping(page, pesan) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.ok(sw <= cw + 1, `${pesan}: lebar isi ${sw} > layar ${cw}`);
}
const jumlahPesanan = async () => (await sql.query("select count(*)::int n from pos_preorders")).rows[0].n;

test("menu: ketuk dobel + sinyal lambat = satu pesanan; tombol terkunci selama proses", async () => {
  const { context, page } = await bukaMenu();
  const awal = await jumlahPesanan();
  // sinyal lambat: pembuatan pesanan ditahan 1,2 detik
  await context.route(/\/rpc\/pos_preorder_create$/, async (r) => { await new Promise((t) => setTimeout(t, 1200)); await r.continue(); });
  await tambahTeh(page);
  await page.getByLabel("Nama pemesan").fill("Dobel");
  const kirim = page.locator("#kirim");
  await kirim.dblclick();
  await page.waitForTimeout(100);
  assert.equal(await kirim.isDisabled(), true, "terkunci selama mengirim");
  assert.equal(await kirim.getAttribute("aria-busy"), "true");
  await kirim.click({ force: true }).catch(() => {});                       // ketuk ketiga saat masih sibuk
  await page.locator(".kartu-pesanan").first().getByText("Menunggu bayar").waitFor();
  await page.waitForTimeout(600);
  assert.equal(await jumlahPesanan(), awal + 1);
  // "Saya sudah bayar" ketuk dobel: satu panggilan saja
  let dibayar = 0;
  await context.route(/\/rpc\/pos_preorder_paid$/, async (r) => { dibayar++; await new Promise((t) => setTimeout(t, 800)); await r.continue(); });
  await context.route(/^https:\/\/wa\.me\//, (r) => r.fulfill({ contentType: "text/html", body: "<p>WA tiruan</p>" }));
  await page.getByRole("button", { name: "Sudah bayar, kirim bukti ke WA" }).dblclick();
  await page.waitForURL(/^https:\/\/wa\.me\//);
  assert.equal(dibayar, 1);
  await context.close();
});

test("menu: keranjang, nama & id kirim bertahan setelah refresh; Back menutup pilihan", async () => {
  const { context, page } = await bukaMenu();
  await tambahTeh(page);
  await page.getByLabel("Nama pemesan").fill("Sari");
  await page.reload();
  await page.getByRole("button", { name: /Kirim pesanan \(1 item · Rp15\.000\)/ }).waitFor();
  assert.equal(await page.getByLabel("Nama pemesan").inputValue(), "Sari");
  // pilihan (gula/es) terbuka -> Back HP menutup pilihan, tetap di menu, keranjang utuh
  await page.getByRole("button", { name: "Tambah Teh Tarik 22 oz" }).click();
  await page.getByRole("button", { name: /^Masukkan/ }).waitFor();
  await page.goBack();
  await page.getByRole("button", { name: /^Masukkan/ }).waitFor({ state: "detached" });
  assert.match(page.url(), /\/menu\/$/);
  await page.getByRole("button", { name: /Kirim pesanan \(1 item/ }).waitFor();
  // draf rusak/berbahaya di localStorage diabaikan dengan aman
  await page.evaluate(() => localStorage.setItem("menu.draf", JSON.stringify({ L: [{ vid: "<b>", qty: 99, opts: "x" }], nama: 5, at: Date.now() })));
  await page.reload();
  await page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).waitFor();
  assert.equal(await page.locator("#bar").isHidden(), true);
  await context.close();
});

test("menu: sinyal lemah = pesan jelas + Coba lagi (tidak memuat tanpa akhir); penanda offline", async () => {
  const h = await bukaHalaman(browser, server);
  await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  let gantung = true;
  await h.context.route(/\/rpc\/pos_public_order_menu$/, async (r) => { if (gantung) return; await r.continue(); }); // tidak dijawab
  await h.page.goto(server.url + "/menu/");
  await h.page.getByText("Sinyal lemah, coba lagi").waitFor({ timeout: 25000 });
  gantung = false;
  await h.page.getByRole("button", { name: "Coba lagi" }).click();
  await h.page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).waitFor();
  await h.context.setOffline(true);
  await h.page.getByText("Offline · tidak ada sinyal").waitFor();
  await h.context.setOffline(false);
  await h.page.getByText("Offline · tidak ada sinyal").waitFor({ state: "hidden" });
  await h.context.close();
});

test("menu: gagal karena sinyal lalu internet kembali = menu muncul sendiri", async () => {
  const h = await bukaHalaman(browser, server);
  await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  let putus = true;
  await h.context.route(/\/rpc\/pos_public_order_menu$/, (r) => (putus ? r.abort() : r.continue()));
  await h.page.goto(server.url + "/menu/");
  await h.page.getByText("Belum tersambung ke toko, coba lagi sebentar").waitFor(); // internet HP menyala, server tidak terjangkau
  putus = false;
  await h.context.setOffline(true);
  await h.context.setOffline(false);
  await h.page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).waitFor();
  await h.context.close();
});

test("menu: jarak bawah mengikuti bilah pesanan (tidak kosong panjang, isi terbawah tidak tertutup)", async () => {
  const h = await bukaHalaman(browser, server);
  await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  await h.page.goto(server.url + "/menu/");
  const tambah = h.page.getByRole("button", { name: "Tambah iPadBooth Struk Kenangan 58 mm", exact: true });
  const v = [{ id: 901, name: "Struk Kenangan 58 mm", price: 8000, sold_out: false }];
  await h.context.route(/\/rpc\/pos_public_order_menu$/, (r) => r.fulfill({ json: [{ name: "iPadBooth", category: "Booth", options: [], variants: v }] }));
  await h.page.reload();
  await tambah.waitFor();
  // jarak antara tulisan terbawah dan tepi atas bilah (atau tepi layar) saat digulir sampai habis
  const jarak = () => h.page.waitForFunction(() => {
    scrollTo(0, 1e6);
    const b = document.getElementById("bar"), k = document.querySelector(".kaki").getBoundingClientRect().bottom;
    const s = (b.hidden ? innerHeight : b.getBoundingClientRect().top) - k;
    return s >= 15 && s <= 60;
  }, null, { timeout: 8000 });
  await jarak();
  await tambah.click();
  await h.page.getByRole("button", { name: /Kirim pesanan/ }).waitFor();
  await jarak();
  await h.page.getByRole("button", { name: "Kurangi baris 1" }).click();
  await h.page.locator("#bar").waitFor({ state: "hidden" });
  await jarak();
  await h.context.close();
});

test("menu: pesan online tutup = kartu sebab, tanpa tombol pesan; pesanan lama tetap ada; buka lagi = keranjang kembali", async () => {
  const h = await bukaHalaman(browser, server);
  await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  let jawab = { buka: true, sebab: null, libur_sampai: null };
  await h.context.route(/\/rpc\/pos_pesan_online$/, (r) => (jawab ? r.fulfill({ json: jawab }) : r.fulfill({ status: 404, json: { code: "PGRST202", message: "tidak ada" } })));
  await h.context.route(/\/rpc\/pos_public_order_menu$/, (r) => r.fulfill({ json: [{ name: "Es Teh", category: "Minuman", options: [], variants: [{ id: 901, name: "SIZE M", price: 8000, sold_out: false }] }] }));
  await h.page.goto(server.url + "/menu/");
  const tambah = h.page.getByRole("button", { name: "Tambah Es Teh SIZE M", exact: true }), kartu = h.page.locator("#tutup-online");
  const kembali = () => h.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await tambah.first().click();
  await h.page.getByRole("button", { name: /Kirim pesanan/ }).waitFor();
  await h.page.evaluate(() => localStorage.setItem("menu.pesanan", JSON.stringify([{ code: "K7QP", nama: "Rina", total: 8000, at: Date.now(), status: "kedaluwarsa" }])));
  jawab = { buka: false, sebab: "belum_buka", libur_sampai: null };
  await kembali();
  await kartu.getByText("Pesan online sedang tutup").waitFor();
  await kartu.getByText("Pilihanmu tetap tersimpan").waitFor();
  await h.page.locator("#bar").waitFor({ state: "hidden" });
  assert.equal(await tambah.count(), 0);
  assert.equal(await h.page.getByText("Es Teh").first().isVisible(), true);
  await h.page.reload();
  await h.page.getByText("K7QP").waitFor();
  jawab = { buka: false, sebab: "libur", libur_sampai: "2027-01-03" };
  await kembali();
  await kartu.getByText("Kami libur sampai 3 Januari").waitFor();
  jawab = { buka: true, sebab: null, libur_sampai: null };
  await kembali();
  await kartu.waitFor({ state: "hidden" });
  await h.page.getByRole("button", { name: /Kirim pesanan/ }).waitFor();
  jawab = null; // SQL belum dipasang: tetap bisa memesan
  await h.page.reload();
  await h.page.getByRole("button", { name: /Kirim pesanan/ }).waitFor();
  assert.equal(await kartu.isVisible(), false);
  await h.context.close();
});

test("menu: varian booth dikelompokkan, Jendela Tangan satu tombol, varian baru tidak merusak kelompok", async () => {
  const h = await bukaHalaman(browser, server);
  const v = [["Tambah cetak 58 mm", 3000], ["Struk Kenangan 58 mm", 8000], ["Struk Kenangan 80 mm", 10000], ["Struk Kenangan 58 mm + Jendela Tangan", 13000], ["Struk Kenangan 80 mm + Jendela Tangan", 15000],
    ["Strip Foto", 18000], ["Strip Foto Kembar", 28000], ["Foto 4R", 28000], ["Paket Baru", 99000]].map(([name, price], i) => ({ id: 900 + i, name, price, sold_out: false }));
  await h.context.route(/\/menu\/qris\.png$/, (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  await h.context.route(/\/rpc\/pos_public_order_menu$/, (r) => r.fulfill({ json: [{ name: "iPadBooth", category: "Booth", options: [], variants: v }] }));
  await h.page.goto(server.url + "/menu/");
  await h.page.getByRole("heading", { name: "Struk Kenangan" }).waitFor();
  assert.deepEqual(await h.page.locator(".booth h3").allInnerTexts().then((t) => t.map((x) => x.toLowerCase())), ["struk kenangan", "strip foto", "foto 4r"]);
  assert.equal(await h.page.getByRole("button", { name: /Tambah cetak/ }).count(), 0, "cetak lagi dibayar di layar booth");
  await h.page.getByRole("button", { name: "Tambah iPadBooth Paket Baru" }).waitFor();
  const jendela = h.page.getByRole("button", { name: "Jendela Tangan untuk Struk Kenangan" });
  assert.ok((await jendela.innerText()).includes("+Rp5.000"));
  await jendela.click();
  await h.page.getByRole("button", { name: "Tambah iPadBooth Struk Kenangan 58 mm + Jendela Tangan" }).click();
  await h.page.getByRole("button", { name: "Kirim pesanan (1 item · Rp13.000)" }).waitFor();
  await jendela.click();
  await h.page.getByRole("button", { name: "Kurangi iPadBooth Struk Kenangan 58 mm + Jendela Tangan" }).waitFor(); // yang sudah dipilih tidak hilang
  await h.page.getByRole("button", { name: "Tambah iPadBooth Struk Kenangan 58 mm", exact: true }).waitFor();
  await tanpaGeserSamping(h.page, "menu booth");
  await h.context.close();
});

test("menu: nama menu sangat panjang & nama berisi skrip; huruf besar (layar sempit) & mendatar tetap rapi", async () => {
  await sql.query("insert into pos_items(name, category, sort) values ($1, 'Minuman', 9)", ["TehTarikSuperPanjangTanpaSpasiSamaSekaliUntukUjiTampilan" + "X".repeat(40)]);
  await sql.query("insert into pos_variants(item_id, name, price) select id, 'UkuranJumboRaksasaTanpaSpasi', 30000 from pos_items where sort = 9");
  const { context, page } = await bukaMenu();
  await tambahTeh(page);
  await page.getByLabel("Nama pemesan").fill(XSS);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  await page.locator(".kartu-pesanan").first().getByText("Menunggu bayar").waitFor();
  assert.ok((await page.locator(".kartu-pesanan").first().innerText()).includes(XSS.slice(0, 30)));
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  await tambahTeh(page);
  for (const [w, hgt] of [[390, 780], [260, 700], [195, 640], [780, 360]]) {
    await page.setViewportSize({ width: w, height: hgt });
    await page.waitForTimeout(50);
    await tanpaGeserSamping(page, `menu ${w}x${hgt}`);
  }
  await context.close();
});

/* ---------- Kolam Koi ---------- */
async function daftar(page, hp, nama) {
  await page.getByRole("button", { name: "Daftar baru" }).click();
  await pakaiNomor(page);
  await page.getByLabel("Nomor HP").fill(hp);
  await page.getByLabel("Nama panggilan").fill(nama);
  await page.getByRole("button", { name: "Buat akun" }).click(); // daftar: nama + WA saja, tanpa PIN
}

test("kolam: nama berisi skrip tampil sebagai teks; Back kembali ke tab sebelumnya; layar sempit & mendatar rapi", async () => {
  const h = await bukaHalaman(browser, server);
  await h.context.addInitScript(() => { window.f = () => { window.__xss = 1; }; });
  await h.page.goto(server.url + "/kolam/");
  const nama = "<img src=x onerror=f()>";
  await daftar(h.page, "081299990001", nama);
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  await h.page.locator(".hi b").getByText(nama).waitFor();
  const tab = (n) => h.page.locator("#tabs").getByRole("button", { name: n });
  await tab("Juara").click();
  await h.page.locator(".lb.me").waitFor();
  assert.equal(await h.page.evaluate(() => window.__xss), undefined);
  await tab("Tukar").click();
  await h.page.goBack();
  assert.equal(await tab("Juara").getAttribute("aria-current"), "page");
  assert.match(h.page.url(), /\/kolam\/$/);
  // buka halaman lain (game) lalu Back HP: pulang ke tab yang ditinggalkan, bukan ke Tarik
  await h.page.goto(new URL("../privasi/", h.page.url()).href);
  await h.page.goBack();
  await h.page.locator(".lb.me").waitFor();
  assert.equal(await tab("Juara").getAttribute("aria-current"), "page");
  for (const [w, hgt] of [[320, 640], [260, 600], [780, 360]]) {
    await h.page.setViewportSize({ width: w, height: hgt });
    for (const n of ["Tarik", "Tukar", "Akun"]) { await tab(n).click(); await h.page.waitForTimeout(60); await tanpaGeserSamping(h.page, `kolam ${n} ${w}`); }
  }
  // draf kode bertahan setelah refresh
  await tab("Tarik").click();
  await h.page.getByLabel("Kode", { exact: true }).fill("ABCDE");
  await h.page.reload();
  assert.equal(await h.page.getByLabel("Kode", { exact: true }).inputValue(), "ABCDE");
  await h.context.close();
});

test("kolam: ketuk dobel 'Cek kode & tarik' = satu klaim", async () => {
  const k = "PQRST23456";
  await sql.query(`insert into kk_receipts(nota, total, created_by, code_hash, expires_at)
    values ('POS-DOBEL', 45000, (select id from auth.users where email = 'ocha@uji.id'), encode(extensions.digest($1, 'sha256'), 'hex'), now() + interval '2 hours')`, [k]);
  const h = await bukaHalaman(browser, server);
  await h.page.goto(server.url + "/kolam/");
  await daftar(h.page, "081299990002", "Dobel");
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  let klaim = 0;
  await h.context.route(/\/rpc\/kk_claim_code$/, async (r) => { klaim++; await new Promise((t) => setTimeout(t, 700)); await r.continue(); });
  await h.page.getByLabel("Kode", { exact: true }).fill("PQRST-23456");
  await h.page.getByRole("button", { name: "Cek kode & tarik" }).dblclick();
  await h.page.getByRole("dialog", { name: "Hasil tarikan" }).waitFor();
  assert.equal(klaim, 1);
  const n = (await sql.query("select count(*)::int n from kk_pulls p join kk_members m on m.user_id = p.member_id where m.nickname = 'Dobel'")).rows[0].n;
  assert.equal(n, 2, "45rb = 2 tarikan, tidak dobel");
  await h.context.close();
});
