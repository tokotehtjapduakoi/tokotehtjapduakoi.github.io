import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { ambilFoto, bukaHalaman, buatFoto, chromium, isiKeranjang, jalankanServer, masuk, rpcSebagai, siapJual, siapkanDb } from "./bantu.mjs";

async function lingkungan(isi) {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  const foto = buatFoto();
  try { await isi({ db, server, browser, sql, foto }); }
  finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
}
const tab = (page, nama) => page.locator("#tab").getByRole("button", { name: nama, exact: true });
const varian = async (sql, item, nama) =>
  (await sql.query("select x.id from pos_variants x join pos_items i on i.id = x.item_id where i.name = $1 and x.name = $2", [item, nama])).rows[0].id;
const bahan = async (sql, nama) => (await sql.query("select id from pos_ingredients where name = $1", [nama])).rows[0].id;
const sisa = async (sql, nama) => Number((await sql.query(
  "select coalesce(sum(m.qty), 0) as n from pos_stock_moves m join pos_ingredients i on i.id = m.ingredient_id where i.name = $1", [nama])).rows[0].n);
async function pilihFoto(page, tombol, foto, alt) {
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: tombol }).click()]);
  await fc.setFiles(foto);
  await page.getByAltText(alt).waitFor();
}
const lanjut = (page) => page.getByRole("button", { name: "Lanjut", exact: true }).click();
const FOTO_LANGKAH = "Foto yang kamu ambil";
async function jualTunai(page, foto) {
  await isiKeranjang(page, 1);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "Tunai" }).click();
  await page.getByRole("button", { name: "Uang pas" }).click();
  await ambilFoto(page, foto);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai .kode").first().waitFor();
}

test("Bayar: petunjuk foto bukti sesuai metode", () => lingkungan(async ({ server, browser }) => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server);
  await isiKeranjang(page, 1);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  for (const [m, t] of [["Tunai", "Foto uang + pesanan di meja"], ["QRIS", "Foto layar pembayaran berhasil"],
    ["Transfer bank", "Foto bukti transfer"]]) {
    await page.locator(".metode").getByRole("button", { name: m, exact: true }).click();
    await page.locator("#foto-petunjuk", { hasText: t }).waitFor();
  }
  await context.close();
}));

test("tutup toko: hitung stok buta dulu (foto rak wajib), lalu tutup; pemilik melihat selisih", () => lingkungan(async ({ server, browser, sql, foto }) => {
  const v14 = await varian(sql, "Teh Tarik", "14 oz");
  await rpcSebagai(server, "pemilik@uji.id", "pos_recipe_template_c", { p_variant: v14, p_size: "14", p_powder: null });
  // stok awal: SKM 980 g, bahan resep lain 1000
  for (const [n, q] of [["SKM Tiga Sapi", 980], ["Konsentrat teh", 1000], ["Evaporasi Tiga Sapi", 1000], ["Rich milk Diamond", 1000],
    ["Gula cair", 1000], ["Cup 14 oz set", 1000], ["Es batu 14 oz", 1000]]) {
    await rpcSebagai(server, "pemilik@uji.id", "pos_stock_in", { p_ingredient: await bahan(sql, n), p_qty: q, p_cost: null, p_note: null, p_photo_path: null });
  }

  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server);
  await jualTunai(page, foto);
  assert.equal(await sisa(sql, "SKM Tiga Sapi"), 950);
  await page.getByRole("button", { name: "Nota baru" }).click();
  await tab(page, "Kas").click();
  // serah terima tidak wajib hitung stok
  await page.locator("#m-serah").click();
  await page.getByLabel("Uang di laci (Rp)").waitFor();
  await page.getByRole("button", { name: "Tidak jadi" }).click();
  await page.locator("#m-tutup").click();
  await page.getByRole("button", { name: "Isi semua sekaligus" }).click();
  await page.getByRole("heading", { name: "Timbang semua bahan" }).waitFor();
  const isian = page.locator("#hitung-stok input[inputmode=decimal]");
  await isian.first().waitFor();
  assert.equal(await isian.count(), 7);
  assert.equal(await page.getByLabel("Uang di laci (Rp)").count(), 0, "form tutup laci belum tampil");
  // buta: tidak ada angka stok seharusnya di layar
  const teks = await page.locator("#app").innerText();
  assert.doesNotMatch(teks, /950|980/);
  await page.getByLabel(/^SKM Tiga Sapi/).pressSequentially("900.5");
  assert.equal(await page.getByLabel(/^SKM Tiga Sapi/).inputValue(), "900,5", "titik jadi koma");
  // bahan lain cocok dengan rak (1 cup terjual): tidak ada selisih
  for (const [n, q] of [["Konsentrat teh", "900"], ["Evaporasi Tiga Sapi", "980"], ["Rich milk Diamond", "979"], ["Gula cair", "985"],
    ["Cup 14 oz set", "999"], ["Es batu 14 oz", "999"]]) await page.getByLabel(new RegExp("^" + n)).fill(q);
  const kirim = page.getByRole("button", { name: "Simpan, lanjut ke kas" });
  assert.equal(await kirim.isDisabled(), true, "foto rak wajib");
  await pilihFoto(page, "Ambil foto rak", foto, "Pratinjau foto rak");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: process.env.STOK_SHOT_KASIR || "/dev/null", fullPage: true }).catch(() => {});
  const kirimReq = page.waitForRequest((r) => r.url().includes("/rpc/pos_stock_count_submit"));
  await kirim.click();
  await lanjut(page); // beres-beres
  const isiKirim = JSON.parse((await kirimReq).postData());
  assert.ok(isiKirim.p_items.every((x) => typeof x.at === "string" && !Number.isNaN(Date.parse(x.at))), "jam hitung per bahan ikut dikirim");
  await page.getByLabel("Uang di laci (Rp)").waitFor();
  assert.doesNotMatch(await page.locator("#app").innerText(), /−49,5|49,5/);
  const { rows: [c] } = await sql.query("select kind, photo_path from pos_stock_counts where kind <> 'buka'");
  assert.equal(c.kind, "tutup");
  assert.match(c.photo_path, /^[0-9a-f-]{36}\/rak-\d+-[0-9a-f]{8}\.jpg$/);
  assert.equal(await sisa(sql, "SKM Tiga Sapi"), 900.5);
  // Render ulang di latar saat kasir sedang mengetik (dulu fokus hilang, ketikan lenyap, tombol tutup tetap mati: uji flaky).
  await page.getByLabel("Uang di laci (Rp)").focus();
  await page.evaluate(() => document.getElementById("pec-buka").click()); // klik lewat skrip: fokus tidak pindah, render() jalan
  await page.locator("#pecahan").waitFor();
  await page.keyboard.insertText("115000");
  assert.equal(await page.getByLabel("Uang di laci (Rp)").inputValue(), "115000", "ketikan tidak hilang setelah render ulang");
  await lanjut(page);
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Ambil foto laci" }).click()]);
  await fc.setFiles(foto);
  await page.getByAltText(FOTO_LANGKAH).waitFor();
  await lanjut(page);
  await page.getByRole("button", { name: "Tutup toko sekarang" }).click();
  await page.getByRole("heading", { name: "Toko ditutup" }).waitFor();
  assert.deepEqual((await sql.query("select handover from pos_shifts")).rows, [{ handover: false }]);
  await context.close();

  // pemilik: laporan harian memuat blok stok, tab Stok → Selisih menunjukkan kurang 49,5 g ≈ 1,7 cup
  const p = await bukaHalaman(browser, server);
  await p.buka();
  await masuk(p.page, "pemilik@uji.id");
  await tab(p.page, "Laporan").click();
  await p.page.locator("#lap-stok", { hasText: "SKM Tiga Sapi −49,5 g" }).waitFor();
  assert.match(await p.page.locator("#lap-stok").innerText(), /≈ −1,7 cup/);
  await p.page.locator(".peringatan", { hasText: /Selisih stok tak terjelaskan [\d.,]+% dari pemakaian \(−Rp1\.604\), di atas batas 5%/ }).waitFor();
  await tab(p.page, "Stok").click();
  await p.page.getByRole("group", { name: "Bagian stok" }).getByRole("button", { name: "Selisih" }).click();
  await p.page.locator("#sel-peringatan", { hasText: /SKM Tiga Sapi kurang 49,5 g tanpa catatan waste \([\d.,]+% dari pemakaian\), ≈ 1,7 cup 14 oz, senilai Rp1\.604/ }).waitFor();
  await p.page.locator("#sel-tabel tr", { hasText: "SKM Tiga Sapi" }).getByText("−Rp1.604").waitFor();
  await p.page.locator("#sel-ringkas", { hasText: "2 kali hitung stok" }).waitFor(); // timbang buka + hitung tutup
  await p.context.close();
}));

test("pemilik tab Stok: 6 tab muat di 390 px, resep versi C, belanja masuk, produksi, hitung", () => lingkungan(async ({ server, browser, sql, foto }) => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.setViewportSize({ width: 390, height: 844 });
  await buka();
  await masuk(page, "pemilik@uji.id");
  await tab(page, "Stok").click();
  assert.deepEqual((await page.locator("#tab button").allInnerTexts()).map((t) => t.replace(/\d+$/, "")),
    ["Jual", "Laporan", "Setujui", "Stok", "Atur", "Booth"]);
  await page.locator("#stok-sisa", { hasText: "SKM Tiga Sapi" }).waitFor();
  await page.getByText("Belum ada resep.").waitFor();
  // Ukur semua tab dalam satu evaluate: bilah tab digambar ulang saat data dimuat, jadi handle per tombol bisa terlepas.
  const kotak = await page.locator("#tab").evaluate((t) => [...t.querySelectorAll("button")].map((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, w: r.width, muat: e.scrollWidth <= e.clientWidth };
  }));
  assert.equal(kotak.length, 6);
  for (const k of kotak) {
    assert.ok(k.x >= 0 && k.x + k.w <= 390.5, "tab muat di layar");
    assert.equal(k.muat, true, "label tab tidak terpotong");
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  const seksi = (n) => page.getByRole("group", { name: "Bagian stok" }).getByRole("button", { name: n, exact: true });

  // Resep: pilih menu, isi versi C 22 oz
  await seksi("Resep").click();
  const v22 = await varian(sql, "Teh Tarik", "22 oz");
  await page.getByLabel("Menu dan ukuran").selectOption(String(v22));
  await page.getByText("Belum ada resep untuk Teh Tarik · 22 oz").waitFor();
  await page.getByRole("button", { name: "Isi resep versi C 22 oz" }).click();
  await page.locator("#stok-hasil", { hasText: "Resep versi C 22 oz terisi." }).waitFor();
  await page.locator("#stok-resep", { hasText: "Cup 22 oz set" }).waitFor();
  assert.equal(await page.getByLabel(/Jumlah Rich milk Diamond/).inputValue(), "33,6");
  assert.equal((await sql.query("select count(*)::int n from pos_recipes where variant_id = $1", [v22])).rows[0].n, 7);
  // ubah satu jumlah lalu simpan; isi ulang dengan Milo butuh dua ketukan
  await page.getByLabel(/Jumlah Gula cair/).fill("12");
  await page.getByRole("button", { name: "Simpan resep" }).click();
  await page.locator("#stok-hasil", { hasText: "Resep tersimpan." }).waitFor();
  assert.equal(Number((await sql.query("select r.qty from pos_recipes r join pos_ingredients i on i.id = r.ingredient_id where variant_id = $1 and i.name = 'Gula cair'", [v22])).rows[0].qty), 12);
  await page.getByLabel("Rasa tambahan").selectOption("milo");
  await page.getByRole("button", { name: "Isi resep versi C 22 oz" }).click();
  await page.getByRole("button", { name: "Ganti resep? Ketuk lagi" }).click();
  await page.locator("#stok-resep", { hasText: "Milo" }).waitFor();
  assert.equal(await page.getByLabel(/Jumlah Milo/).inputValue(), "16");

  // Belanja masuk: 2 kaleng SKM = 980 g, harga, foto nota
  await seksi("Belanja masuk").click();
  await page.locator("#bm-bahan").selectOption({ label: "SKM Tiga Sapi (g)" });
  await page.getByLabel(/^Jumlah/).fill("2");
  await page.locator("#bm-konversi", { hasText: "= 980 g · sisa jadi 980 g" }).waitFor();
  await page.getByLabel(/Harga dibayar/).pressSequentially("27400");
  assert.equal(await page.getByLabel(/Harga dibayar/).inputValue(), "27.400");
  await pilihFoto(page, "Foto nota belanja (opsional)", foto, "Pratinjau foto nota belanja");
  await page.getByRole("button", { name: "Catat belanja" }).click();
  await page.locator("#stok-hasil", { hasText: "SKM Tiga Sapi +980 g tercatat. Sisa sekarang 980 g." }).waitFor();
  const { rows: [m] } = await sql.query("select kind, qty, cost, source, photo_path from pos_stock_moves where kind = 'masuk'");
  assert.equal(m.kind, "masuk"); assert.equal(Number(m.qty), 980); assert.equal(Number(m.cost), 27400); assert.equal(m.source, "app");
  assert.match(m.photo_path, /\/belanja-[0-9a-f]{16}\.jpg$/);
  // bahan kedua dari nota belanja yang sama memakai foto yang sama
  await page.locator("#bm-bahan").selectOption({ label: "Milo (g)" });
  await page.getByRole("button", { name: "g", exact: true }).click();
  await page.getByLabel(/^Jumlah/).fill("495,5");
  await page.getByRole("button", { name: "Catat belanja" }).click();
  await page.locator("#stok-hasil", { hasText: "Milo +495,5 g" }).waitFor();
  assert.equal((await sql.query("select count(distinct photo_path)::int n from pos_stock_moves where kind = 'masuk'")).rows[0].n, 1);

  // Produksi konsentrat dari contoh
  await seksi("Produksi").click();
  await page.getByRole("group", { name: "Contoh produksi" }).getByRole("button", { name: "Konsentrat teh" }).click();
  await page.getByLabel(/Jumlah hasil/).fill("9000");
  await page.getByLabel(/Jumlah bahan mentah 1/).fill("500");
  await page.getByLabel(/Jumlah bahan mentah 2/).fill("10000");
  await page.getByRole("button", { name: "Catat produksi" }).click();
  await page.locator("#stok-hasil", { hasText: "Produksi Konsentrat teh +9.000 ml tercatat" }).waitFor();
  assert.deepEqual([await sisa(sql, "Konsentrat teh"), await sisa(sql, "Teh daun"), await sisa(sql, "Air konsentrat")], [9000, -500, -10000]);

  // Sisa stok: batas menipis -> peringatan marun
  await seksi("Sisa stok").click();
  await page.getByRole("button", { name: "Atur SKM Tiga Sapi" }).click();
  // riwayat dimuat async lalu layar digambar ulang (isian ed-min tertimpa); tunggu dulu supaya tidak balapan
  await page.getByText("Riwayat gerak").waitFor();
  await page.getByLabel(/Batas menipis/).fill("1000");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await page.locator("#stok-tipis", { hasText: "SKM Tiga Sapi: sisa 980 g (batas 1.000)" }).waitFor();
  assert.equal(await page.locator(".stok-baris.tipis", { hasText: "SKM Tiga Sapi" }).count(), 1);

  // Hitung pemilik: hanya bahan yang diisi; pemilik melihat seharusnya + selisih
  await seksi("Hitung").click();
  await page.getByLabel(/^SKM Tiga Sapi/).fill("970");
  await page.getByRole("button", { name: "Simpan hitungan" }).click();
  await page.locator("#hp-hasil", { hasText: "seharusnya 980, hitung 970" }).getByText("−10 g").waitFor();
  assert.deepEqual((await sql.query("select kind, source from pos_stock_counts where kind <> 'buka'")).rows, [{ kind: "pemilik", source: "app" }]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await seksi("Selisih").click();
  await page.locator("#sel-tabel tr", { hasText: "SKM Tiga Sapi" }).getByText("−10").first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: process.env.STOK_SHOT_PEMILIK || "/dev/null", fullPage: true }).catch(() => {});
  await context.close();
}));

test("hitung stok: daftar bahan berubah saat mengisi -> daftar dimuat ulang, isian lama tetap", () => lingkungan(async ({ server, browser, sql, foto }) => {
  await rpcSebagai(server, "pemilik@uji.id", "pos_recipe_template_c", { p_variant: await varian(sql, "Teh Tarik", "14 oz"), p_size: "14", p_powder: null });
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server);
  await tab(page, "Kas").click();
  await page.locator("#m-tutup").click();
  const isian = page.locator("#hitung-stok input[inputmode=decimal]");
  await page.getByText("1 dari 8").waitFor(); // satu bahan per layar + foto rak
  for (let i = 0; i < 7; i++) {
    await page.getByText(`${i + 1} dari 8`).waitFor();
    assert.equal(await isian.count(), 1);
    await isian.fill("5");
    await lanjut(page);
  }
  await pilihFoto(page, "Ambil foto rak", foto, FOTO_LANGKAH);
  // pemilik menambah resep 22 oz: cup & es 22 oz ikut dihitung
  await rpcSebagai(server, "pemilik@uji.id", "pos_recipe_template_c", { p_variant: await varian(sql, "Teh Tarik", "22 oz"), p_size: "22", p_powder: null });
  await page.getByRole("button", { name: "Simpan, lanjut ke kas" }).click();
  await page.locator("#hs-pesan", { hasText: "Daftar bahan berubah" }).waitFor();
  await page.getByRole("button", { name: "Isi semua sekaligus" }).click();
  assert.equal(await isian.count(), 9);
  assert.equal(await page.getByLabel(/^SKM Tiga Sapi/).inputValue(), "5");
  assert.equal(await page.getByRole("button", { name: "Simpan, lanjut ke kas" }).isDisabled(), true);
  await page.getByLabel(/^Cup 22 oz set/).fill("3");
  await page.getByLabel(/^Es batu 22 oz/).fill("3");
  await page.getByRole("button", { name: "Simpan, lanjut ke kas" }).click();
  await page.getByRole("heading", { name: "Sudah beres semua?" }).waitFor();
  assert.equal((await sql.query("select count(*)::int n from pos_stock_moves where kind = 'hitung'")).rows[0].n, 9);
  await context.close();
}));

test("kasir catat waste: menu (resep × gelas) dan bahan, foto wajib, stok ikut berkurang", () => lingkungan(async ({ server, browser, sql, foto }) => {
  const v14 = await varian(sql, "Teh Tarik", "14 oz");
  await rpcSebagai(server, "pemilik@uji.id", "pos_recipe_template_c", { p_variant: v14, p_size: "14", p_powder: null });
  await rpcSebagai(server, "pemilik@uji.id", "pos_stock_in", { p_ingredient: await bahan(sql, "SKM Tiga Sapi"), p_qty: 980, p_cost: null, p_note: null, p_photo_path: null });
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.setViewportSize({ width: 390, height: 844 });
  await siapJual(page, buka, server);
  await tab(page, "Kas").click();
  // tunggu daftar bahan selesai dimuat (render async) sebelum mengisi form
  await Promise.all([page.waitForResponse(r => r.url().includes("pos_stock_count_list")), page.locator("#m-waste").click()]);
  await page.locator("#w-id").selectOption({ label: "Teh Tarik 14 oz" });
  assert.notEqual(await page.locator("#w-id").inputValue(), "");
  await lanjut(page);
  await page.getByLabel("Jumlah (gelas)").fill("2");
  await lanjut(page);
  await page.getByRole("button", { name: "Tumpah", exact: true }).click();
  await page.getByRole("heading", { name: "Foto dulu, baru buang" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Lanjut", exact: true }).count(), 0, "foto wajib");
  await pilihFoto(page, "Ambil foto", foto, FOTO_LANGKAH);
  await lanjut(page);
  const simpan = page.getByRole("button", { name: "Kirim ke pemilik" });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await simpan.click();
  await page.locator("#kas-langkah").waitFor({ state: "detached" });
  assert.equal(await sisa(sql, "SKM Tiga Sapi"), 920); // 2 gelas × 30 g
  // bahan, alasan Lainnya: catatan wajib
  await page.locator("#m-waste").click();
  await page.getByRole("button", { name: "Bahan", exact: true }).click();
  await page.locator("#w-id").selectOption({ label: "SKM Tiga Sapi" });
  await lanjut(page);
  await page.getByLabel(/^Jumlah/).fill("1.000");
  await lanjut(page);
  await page.getByRole("button", { name: "Lainnya", exact: true }).click();
  await lanjut(page);
  await page.locator("#pesan", { hasText: "Tulis dulu alasannya." }).waitFor(); // Lainnya butuh catatan
  await page.getByLabel("Ceritakan sedikit").fill("Kaleng penyok");
  await lanjut(page);
  await pilihFoto(page, "Ambil foto", foto, FOTO_LANGKAH);
  await lanjut(page);
  await simpan.click();
  await page.locator("#kas-langkah").waitFor({ state: "detached" });
  assert.equal(await sisa(sql, "SKM Tiga Sapi"), -80); // "1.000" = seribu gram (titik ribuan)
  const { rows } = await sql.query("select reason, count(distinct photo_path)::int as foto from pos_stock_moves where kind = 'waste' group by reason order by reason");
  assert.deepEqual(rows, [{ reason: "lainnya", foto: 1 }, { reason: "tumpah", foto: 1 }]);
  await context.close();
}));

test("catat waste sinyal lambat: formulir Minuman tidak diganti saat daftar bahan baru datang; mode Bahan tetap terisi", () => lingkungan(async ({ server, browser, sql }) => {
  await rpcSebagai(server, "pemilik@uji.id", "pos_recipe_template_c", { p_variant: await varian(sql, "Teh Tarik", "14 oz"), p_size: "14", p_powder: null });
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.setViewportSize({ width: 390, height: 844 });
  await siapJual(page, buka, server);
  await tab(page, "Kas").click();
  let lepas;
  const tahan = new Promise((r) => { lepas = r; });
  await context.route(/pos_stock_count_list/, async (r) => { await tahan; await r.continue(); });
  await page.locator("#m-waste").click();
  await page.locator("#w-id").selectOption({ label: "Teh Tarik 14 oz" });
  await page.waitForTimeout(800); // render latar lain (menu, stok) selesai dulu
  await page.evaluate(() => { window.pilihanTerbuka = document.querySelector("#w-id"); });
  await Promise.all([page.waitForResponse((r) => r.url().includes("pos_stock_count_list")), lepas()]);
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.pilihanTerbuka.isConnected), true, "daftar menu yang sedang dibuka tidak boleh diganti");
  assert.notEqual(await page.locator("#w-id").inputValue(), "");
  await page.getByRole("button", { name: "Bahan", exact: true }).click();
  await page.locator("#w-id").selectOption({ label: "SKM Tiga Sapi" });
  await context.close();
}));

test("kru ajukan libur dari HP, pemilik melihat tanda terlambat lalu menyetujui; hari itu jadi libur", () => lingkungan(async ({ server, browser, sql }) => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.setViewportSize({ width: 390, height: 844 });
  await siapJual(page, buka, server);
  await tab(page, "Kas").click();
  await page.getByRole("button", { name: "Ajukan libur / sakit" }).click();
  const besok = (await sql.query("select to_char((now() at time zone 'Asia/Makassar')::date + 1, 'YYYY-MM-DD') as d")).rows[0].d;
  await page.getByLabel("Tanggal").fill(besok);
  await page.getByText(/tetap bisa dikirim, ditandai terlambat/).waitFor();
  await page.getByText(/^Libur .+: 0 dari 4$/).waitFor(); // jatah libur bulan itu (Tahap 22)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.getByRole("button", { name: "Kirim pengajuan" }).click();
  await page.getByText(/Pengajuan terkirim \(ditandai terlambat\)/).first().waitFor();
  await page.locator("#libur-saya").getByText("menunggu pemilik").waitFor();
  await page.locator("#libur-jatah").getByText(/dari 4/).waitFor();
  await context.close();

  const p = await bukaHalaman(browser, server);
  await p.buka();
  await masuk(p.page, "pemilik@uji.id");
  await tab(p.page, "Setujui").click();
  const kartu = p.page.locator(".kartu-libur");
  await kartu.getByText("terlambat").waitFor();
  await kartu.getByText(/libur ke-1 dari jatah 4 bulan itu/).waitFor();
  await kartu.getByRole("button", { name: "Setujui", exact: true }).click();
  await kartu.getByRole("button", { name: /Yakin setujui/ }).click();
  await p.page.getByText(/disetujui\./).first().waitFor();
  assert.deepEqual((await sql.query("select off from pos_schedule where day = $1::date", [besok])).rows, [{ off: true }]);
  await p.context.close();
}));

test("laporan bahan buka: tab sendiri, Jual terkunci, lewati wajib alasan, isian tahan muat ulang", () => lingkungan(async ({ server, browser, sql }) => {
  await rpcSebagai(server, "pemilik@uji.id", "pos_recipe_template_c", { p_variant: await varian(sql, "Teh Tarik", "14 oz"), p_size: "14", p_powder: null });
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server, "ocha@uji.id", false);
  await page.getByRole("heading", { name: "Laporan bahan" }).waitFor();
  assert.equal(await tab(page, "Laporan bahan").getAttribute("aria-current"), "page", "tab Laporan bahan terbuka otomatis");
  const jual = page.locator('#tab [data-tab="jual"]');
  assert.equal(await jual.getAttribute("aria-disabled"), "true");
  await jual.click({ force: true }); // aria-disabled: Playwright menganggap tidak aktif, kru tetap bisa mengetuk
  await page.getByText("Isi laporan bahan dulu.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Teh Tarik" }).count(), 0, "Jual terkunci sebelum laporan");
  const aktif = (await sql.query("select count(*)::int n from pos_ingredients where active")).rows[0].n;
  const isian = page.locator("#timbang-buka input[data-bk]");
  await isian.first().waitFor();
  assert.equal(await isian.count(), aktif, "semua bahan aktif ikut (stok f)");
  assert.doesNotMatch(await page.locator("#timbang-buka").innerText(), /seharusnya|kemarin|Rp/);
  const selesai = page.getByRole("button", { name: "Selesai, buka kasir" });
  assert.equal(await selesai.isDisabled(), true);
  // Lewati bahan pertama: "lainnya" wajib catatan.
  await page.getByRole("button", { name: "Tidak bisa ditimbang" }).first().click();
  await page.getByRole("button", { name: "Lainnya" }).click();
  await page.getByText("Dilewati: lainnya").waitFor();
  const n = await isian.count();
  assert.equal(n, aktif - 1);
  await isian.nth(0).fill("250");
  // Muat ulang di tengah isian: angka & lewati kembali.
  await page.reload();
  await page.getByText("Dilewati: lainnya").waitFor();
  assert.equal(await isian.nth(0).inputValue(), "250");
  for (let i = 1; i < n; i++) await isian.nth(i).fill("100");
  await page.locator("#bk-hitung").getByText(`${aktif - 1} dari ${aktif} terisi`).waitFor();
  assert.equal(await selesai.isDisabled(), true, "lainnya tanpa catatan belum boleh");
  await page.getByLabel("Tulis singkat kenapa (wajib)").fill("botol pecah");
  assert.equal(await selesai.isDisabled(), false);
  const req = page.waitForRequest((r) => r.url().includes("/rpc/pos_stok_hitung_buka"));
  await selesai.click();
  const items = JSON.parse((await req).postData()).p_items;
  assert.deepEqual(items.filter((x) => x.lewati).map((x) => [x.lewati, x.catatan]), [["lainnya", "botol pecah"]]);
  assert.ok(items.filter((x) => !x.lewati).every((x) => typeof x.at === "string" && x.counted));
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();
  assert.equal(await tab(page, "Laporan bahan").count(), 0, "tab hilang setelah selesai");
  assert.equal(await jual.getAttribute("aria-disabled"), null);
  assert.equal((await sql.query("select count(*)::int n from pos_stock_counts where kind = 'buka'")).rows[0].n, 1);
  assert.equal((await sql.query("select alasan from pos_stock_skips")).rows[0].alasan, "lainnya");
  await page.reload();
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();
  assert.equal(await page.locator("#timbang-buka").count(), 0, "sekali per shift");
  await context.close();
}));

test("laporan bahan buka di Mode uji: Jual terbuka, stok asli tidak berubah", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update pos_ingredients set kunci = (name = 'SKM Tiga Sapi')");
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server, "ocha@uji.id", false);
  await sql.query("update pos_devices set test_from = now(), test_until = now() + interval '30 minutes'");
  const awal = await sisa(sql, "SKM Tiga Sapi");
  await page.locator("#timbang-buka input[data-bk]").fill("400");
  await page.getByRole("button", { name: "Selesai, buka kasir" }).click();
  await page.getByText("Mode uji: laporan tidak masuk stok.").waitFor();
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();
  assert.equal(await sisa(sql, "SKM Tiga Sapi"), awal);
  assert.equal((await sql.query("select count(*)::int n from pos_stock_counts where kind = 'buka'")).rows[0].n, 0);
  await page.reload();
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor(); // selesai diingat di HP ini
  await context.close();
}));

test("HP dalam Mode uji: laporan bahan buka tidak perlu, Jual langsung terbuka", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update pos_ingredients set kunci = (name = 'SKM Tiga Sapi')");
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server, "ocha@uji.id", false);
  await sql.query("update pos_devices set test_from = now(), test_until = now() + interval '30 minutes'");
  await page.reload();
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();
  await page.getByText("Laporan bahan tidak perlu.").waitFor();
  assert.equal(await page.locator("#timbang-buka").count(), 0);
  assert.equal(await page.locator('[data-tab="bahan"]').count(), 0);
  assert.equal((await sql.query("select count(*)::int n from pos_stock_counts where kind = 'buka'")).rows[0].n, 0);
  await context.close();
}));

test("atur bahan: riwayat datang terlambat, isian Batas menipis yang sedang diketik tidak hilang", () => lingkungan(async ({ server, browser }) => {
  const { page, buka } = await bukaHalaman(browser, server);
  let lepas;
  const tahan = new Promise((r) => { lepas = r; });
  await page.route("**/rpc/pos_stok_riwayat", async (r) => { await tahan; await r.continue(); });
  await buka();
  await masuk(page, "pemilik@uji.id");
  await tab(page, "Stok").click();
  await page.getByRole("button", { name: "Atur SKM Tiga Sapi" }).click();
  const min = page.locator("#ed-min");
  await min.fill("1234");
  await min.focus();
  const tiba = page.waitForResponse("**/rpc/pos_stok_riwayat");
  lepas();
  await tiba;
  await page.getByText("Riwayat gerak").waitFor();
  assert.equal(await page.locator("#ed-min").inputValue(), "1234");
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), "ed-min");
}));

test("pemilik mandiri: ganti nama bahan dan matikan laporan bahan buka", () => lingkungan(async ({ server, browser, sql }) => {
  const { page, buka } = await bukaHalaman(browser, server);
  await buka();
  await masuk(page, "pemilik@uji.id");
  await tab(page, "Stok").click();
  await page.getByRole("button", { name: "Atur SKM Tiga Sapi" }).click();
  await page.getByText("Riwayat gerak").waitFor();
  await page.locator("#ed-nama").fill("SKM Tiga Sapi 490 g");
  await page.locator("#ed-simpan").click();
  await page.getByRole("button", { name: "Atur SKM Tiga Sapi 490 g" }).waitFor();
  await page.getByRole("group", { name: "Bagian stok" }).getByRole("button", { name: "Hitung", exact: true }).click();
  const s = page.getByLabel("Wajib laporan bahan saat buka");
  assert.equal(await s.isChecked(), true);
  await s.click();
  await page.getByText("Kru langsung bisa jualan.").waitFor();
  assert.equal(await s.isChecked(), false);
  assert.equal((await sql.query("select laporan_buka from pos_settings")).rows[0].laporan_buka, false);
}));
