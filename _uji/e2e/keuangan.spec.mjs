// Keuangan pemilik (kolam/admin/keuangan.js + kolam/keuangan.sql): buka dari Beranda, laba rugi, kas di tangan, atur.
// Tangkapan layar ke _uji/layar/keu-*.png (artefak CI "layar") untuk pratinjau pemilik.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, SANDI, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });

test("pemilik: Keuangan dari Beranda, catat kas di tangan, atur, laba rugi", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  try {
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();

    await page.getByRole("heading", { name: /^DK & Co/ }).waitFor();   // Keuangan dibuka di "Dua usaha"
    await page.getByRole("button", { name: "Laba rugi", exact: true }).click();
    await page.getByRole("heading", { name: "Laba rugi" }).waitFor();
    await page.getByRole("heading", { name: "Minggu ini" }).waitFor();
    await page.getByText("Untung bersih", { exact: true }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(LAYAR, "keu-laba-rugi.png"), fullPage: true });

    // biaya bulanan
    await page.locator("#kb-jml").fill("3.000.000");
    await page.getByRole("button", { name: "Tambah biaya" }).click();
    await page.getByText("Biaya dicatat.").waitFor();
    await page.locator(".keu-baris", { hasText: "Sewa tempat" }).first().waitFor();

    // kas di tangan: mulai dari 500.000 lalu belanja kecil es batu 20.000
    await page.getByRole("button", { name: "Atur", exact: true }).click();
    await page.getByLabel("Uang di tangan sekarang (Rp)").fill("500000");
    await page.getByRole("button", { name: "Mulai dari jumlah ini" }).click();
    await page.getByText(/mulai dihitung dari Rp500\.000/).waitFor();
    await page.getByRole("button", { name: "Kas di tangan", exact: true }).click();
    await page.locator(".keu-kantong", { hasText: "Rp500.000" }).waitFor();
    await page.getByRole("button", { name: "Es batu" }).click();
    await page.locator("#kk-jml").fill("20000");
    await page.getByRole("button", { name: "Catat", exact: true }).click();
    await page.locator(".keu-kantong", { hasText: "Rp480.000" }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(LAYAR, "keu-kas-di-tangan.png"), fullPage: true });

    // layar sempit 280 px: tidak ada geser ke samping
    await page.setViewportSize({ width: 280, height: 700 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 280 px");
    assert.deepEqual(galat, []);
  } finally { await browser.close(); await server.tutup(); await db.tutup(); }
});

test("pemilik: Rencana (tagihan rutin, anggaran, cadangan, arus kas) + saran di Beranda", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  try {
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();
    await page.getByRole("button", { name: "Rencana", exact: true }).click();
    await page.getByRole("heading", { name: "Tagihan rutin" }).waitFor();

    const hari = String(Math.min(new Date(Date.now() + 8 * 36e5).getUTCDate(), 28));
    await page.getByLabel("Nama tagihan").fill("Sewa karavan");
    await page.locator("#kr-jml").fill("3.000.000");
    await page.getByLabel("Tanggal tiap bulan (1–28)").fill(hari);
    await page.getByRole("button", { name: "Tambah tagihan rutin" }).click();
    await page.getByText("Tagihan rutin ditambah.").waitFor();

    await page.locator("#ks-jml").fill("10000000");
    await page.getByRole("button", { name: "Simpan saldo" }).click();
    await page.getByText("Saldo usaha disimpan.").waitFor();
    await page.getByText(/Saldo terendah/).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(LAYAR, "keu-rencana.png"), fullPage: true });

    // tagihan jatuh tempo hari ini/lewat → muncul di "Saran hari ini" di Beranda
    await page.locator("#tabs").getByRole("button", { name: "Beranda" }).click();
    await page.getByRole("button", { name: "Muat ulang ringkasan" }).click();   // ringkasan disimpan 5 menit
    await page.getByRole("heading", { name: "Saran hari ini" }).waitFor();
    await page.getByText(/Sewa karavan Rp3\.000\.000/).waitFor();
    await page.screenshot({ path: path.join(LAYAR, "keu-saran-beranda.png"), fullPage: false });

    // bayar → hilang dari saran, masuk laba rugi
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();
    await page.getByRole("button", { name: "Rencana", exact: true }).click();
    await page.getByRole("button", { name: "Dibayar" }).click();
    await page.getByText("Ditandai dibayar, masuk laba rugi.").waitFor();
    await page.getByRole("button", { name: "Laba rugi", exact: true }).click();
    await page.locator(".keu-baris", { hasText: "Sewa karavan" }).waitFor();
    assert.deepEqual(galat, []);
  } finally { await browser.close(); await server.tutup(); await db.tutup(); }
});

test("pemilik: Analisa (cocok uang masuk, promo vs hasil, simulasi harga, perkiraan)", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  try {
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();
    await page.getByRole("button", { name: "Analisa", exact: true }).click();
    await page.getByRole("heading", { name: "Cocokkan uang masuk" }).waitFor();
    await page.getByRole("heading", { name: "Promo vs hasil (30 hari)" }).waitFor();
    await page.getByText(/Butuh minimal 28 hari|Hari paling sepi|7 hari ke depan/).first().waitFor();
    await page.getByRole("button", { name: "Hitung" }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(LAYAR, "keu-analisa.png"), fullPage: true });
    await page.setViewportSize({ width: 280, height: 700 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 280 px");
    assert.deepEqual(galat, []);
  } finally { await browser.close(); await server.tutup(); await db.tutup(); }
});

test("pemilik: titipan catat dari Claude disetujui dari tab Kas", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try {
    await sql.query("select keu_draf_tambah('belanja_kecil', 12000, null, 'es batu (titip)', null, null, 'pusat')");
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();
    await page.getByRole("button", { name: "Kas di tangan", exact: true }).click();
    await page.getByRole("heading", { name: /Titipan catat dari Claude/ }).waitFor();
    await page.screenshot({ path: path.join(LAYAR, "keu-titipan-claude.png"), fullPage: true });
    await page.getByRole("button", { name: "Setujui" }).click();
    await page.getByText("Disetujui, masuk buku.").waitFor();
    await page.locator(".keu-kantong", { hasText: "−Rp12.000" }).or(page.locator(".keu-baris", { hasText: "es batu" })).first().waitFor();
    assert.equal((await sql.query("select status from keu_draf")).rows[0].status, "setuju");
    assert.deepEqual(galat, []);
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});

test("pemilik: gelombang g (samarkan angka, catat cepat + tanda dobel, kartu skor, dokumen)", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try {
    await sql.query("update keu_settings set skor_nyala = true, samar_nyala = true, cepat_nyala = true, dokumen_nyala = true, kas_awal = 300000, kas_mulai = now() - interval '1 minute'");
    await sql.query("insert into keu_kas(jenis, jumlah, ket) values ('belanja_kecil', 22000, 'Gas')");
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();

    // samarkan angka: bawaan tersamar saat sakelar nyala, ketuk untuk menampilkan
    const tombol = page.getByRole("button", { name: "Tampilkan angka" });
    await tombol.waitFor();
    assert.equal(await page.locator(".keu-isi.keu-samar").count(), 1);
    // angka terbesar di "Dua usaha" ikut disamarkan (30 Des 2026: dulu untung dan omzet tetap terbaca)
    assert.deepEqual(await page.locator(".keu-dua-angka b").evaluateAll((l) => [l.length > 0, l.filter((x) => !getComputedStyle(x).filter.includes("blur")).map((x) => x.textContent)]), [true, []]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-g-samar.png"), fullPage: true });
    await tombol.click();
    await page.getByRole("button", { name: "Samarkan angka" }).waitFor();
    assert.equal(await page.locator(".keu-isi.keu-samar").count(), 0);

    // catat cepat + tanda dobel
    await page.getByRole("button", { name: "Kas di tangan", exact: true }).click();
    await page.locator("#kc-teks").fill("es batu 20, gas 22, parkir 2");
    await page.getByRole("button", { name: "Periksa dulu" }).click();
    await page.getByText("mungkin sudah dicatat").waitFor();
    await page.locator(".keu-baris.total", { hasText: "Rp44.000" }).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-g-catat-cepat.png"), fullPage: true });
    await page.getByRole("button", { name: "Catat 3 belanja kecil" }).click();
    await page.getByText("3 belanja kecil dicatat.").waitFor();
    await page.locator(".keu-kantong", { hasText: "Rp234.000" }).waitFor();

    // kartu skor di Rencana
    await page.getByRole("button", { name: "Rencana", exact: true }).click();
    await page.getByRole("heading", { name: "Kesehatan keuangan" }).waitFor();
    await page.getByText(/Menunggu data Kasir Koi/).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-g-skor.png"), fullPage: true });

    // dokumen penting di Usaha
    await page.getByRole("button", { name: "Usaha", exact: true }).click();
    await page.getByRole("heading", { name: "Dokumen penting" }).waitFor();
    await page.locator("#kd-nama").fill("Surat sewa Lampion Garden");
    await page.locator("#kd-jenis").selectOption("sewa");
    await page.locator("#kd-tgl").fill("2027-01-10");
    await page.locator("#kd-simpan").fill("map merah di rumah");
    await page.getByRole("button", { name: "Simpan dokumen" }).click();
    await page.getByText("Dokumen disimpan.").waitFor();
    await page.locator(".keu-baris", { hasText: "Surat sewa Lampion Garden" }).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-g-dokumen.png"), fullPage: true });
    // kotak tanggal tidak menjorok keluar kartu
    assert.ok(await page.evaluate(() => { const i = document.querySelector("#kd-tgl"), c = i.closest(".card"); return i.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1; }), "tanggal dokumen di dalam kartu");

    await page.setViewportSize({ width: 280, height: 700 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 280 px");
    assert.equal((await sql.query("select count(*)::int n from keu_kas where jenis = 'belanja_kecil'")).rows[0].n, 4);
    assert.deepEqual(galat, []);
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});

test("pemilik: gelombang h (perlu dilihat, pisah belanja, penjelas selisih, janji, papan tagihan, omzet Kenari)", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try {
    await sql.query("update keu_settings set papan_nyala = true, pisah_nyala = true, janji_nyala = true, selisih_nyala = true, kas_awal = 400000, kas_mulai = now() - interval '1 minute'");
    await sql.query("insert into keu_utang(pihak, jumlah, jatuh_tempo) values ('Toko es Sumber', 120000, current_date - 2), ('Gas Pak Udin', 60000, current_date + 20)");
    await sql.query("insert into keu_janji(nama, jumlah, tanggal, ket) values ('Bu Sari', 750000, current_date - 1, 'DP tenda')");
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();

    // Perlu dilihat di Laba rugi
    await page.getByRole("heading", { name: "Perlu dilihat" }).waitFor();
    await page.getByText(/janji uang masuk lewat tanggal/).waitFor();
    await page.getByText(/tagihan pemasok lewat tempo/).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-h-perlu-dilihat.png"), fullPage: true });

    // pisah belanja
    await page.getByRole("button", { name: "Kas di tangan", exact: true }).click();
    await page.locator("#kps-ket").fill("Pasar pagi");
    await page.locator("#kps-total").fill("300.000");
    const jml = page.locator("[data-kps-jml]");
    await jml.nth(0).fill("150.000");
    await jml.nth(1).fill("100.000");
    await page.getByText("Kurang Rp50.000 dari total nota.").waitFor();
    await jml.nth(2).fill("50.000");
    await page.getByText("Pas dengan total nota.").waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-h-pisah.png"), fullPage: true });
    await page.getByRole("button", { name: "Simpan pisah belanja" }).click();
    await page.getByText("Belanja dipisah dan dicatat.").waitFor();
    await page.locator(".keu-kantong", { hasText: "Rp100.000" }).waitFor();

    // penjelas selisih
    await page.locator("#kh-jml").fill("90.000");
    await page.getByRole("button", { name: "Simpan hasil hitung" }).click();
    await page.getByText("Kira-kira karena apa?").waitFor();
    // Sinyal lambat: setelah alasan dicatat, layar memuat ulang data beberapa detik. Pemilik sudah mengetik janji
    // selagi memuat; isiannya tidak boleh terhapus saat layar digambar ulang (bug nyata, 23 Des).
    const lambat = async (r) => { await new Promise((t) => setTimeout(t, 2500)); await r.continue().catch(() => {}); };
    await page.route(/\/rest\/v1\/rpc\//, lambat);
    const dataKas = page.waitForResponse(/\/rpc\/keu_kas_status/, { timeout: 30000 });   // muat ulang layar Kas sesudah alasan
    await page.getByRole("button", { name: "Belanja kecil lupa dicatat" }).click();
    await page.getByText("Alasan dicatat.").waitFor();

    // janji uang masuk: diketik SELAGI layar memuat ulang
    await page.getByRole("heading", { name: "Janji uang masuk" }).waitFor();
    await page.getByRole("button", { name: "Salin teks WA" }).waitFor();
    for (const [id, v] of [["#kj-nama", "Pak Budi"], ["#kj-jml", "200.000"], ["#kj-tgl", "2099-01-10"]]) {
      await page.locator(id).fill(v);
    }
    await dataKas;                                                     // data datang, layar digambar ulang
    await page.unroute(/\/rest\/v1\/rpc\//, lambat);
    await page.waitForFunction(() => !document.querySelector(".sibuk, [aria-busy=true]"), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#kj-nama").inputValue(), "Pak Budi", "isian janji tidak terhapus render ulang");
    assert.equal(await page.locator("#kj-jml").inputValue(), "200.000");
    await page.getByRole("button", { name: "Catat janji" }).click();
    await page.getByText("Janji dicatat.").waitFor();
    await page.locator(".keu-baris", { hasText: "Pak Budi" }).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-h-janji.png"), fullPage: true });

    // papan tagihan + omzet Kenari di Usaha
    await page.getByRole("button", { name: "Usaha", exact: true }).click();
    await page.getByRole("heading", { name: "Papan tagihan pemasok" }).waitFor();
    await page.getByRole("heading", { name: "Lewat tempo (1)" }).waitFor();
    const lunas = page.getByRole("button", { name: "Tandai lunas Toko es Sumber" });
    await lunas.click();
    await page.getByRole("button", { name: "Yakin lunas?" }).click();
    await page.getByText("Ditandai lunas.").waitFor();
    await page.getByRole("heading", { name: "Lewat tempo (0)" }).waitFor();
    await page.locator("#kn-jml").fill("3.500.000");
    await page.getByRole("button", { name: "Simpan omzet bulan ini" }).click();
    await page.getByText(/Omzet Kenari .* disimpan\./).waitFor();
    await page.locator(".keu-baris", { hasText: "Rp3.500.000" }).first().waitFor();   // layar sudah memuat ulang
    await page.locator(".keu-baris", { hasText: "belum diisi" }).waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "keu-h-usaha.png"), fullPage: true });

    await page.setViewportSize({ width: 280, height: 700 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 280 px");
    assert.equal((await sql.query("select count(*)::int n from keu_kas where jenis = 'keluar_lain'")).rows[0].n, 2);
    assert.match((await sql.query("select ket from keu_kas where jenis = 'hitung' order by id desc limit 1")).rows[0].ket, /lupa dicatat$/);
    assert.equal((await sql.query("select count(*)::int n from keu_kenari_omzet")).rows[0].n, 1);
    assert.deepEqual(galat, []);
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
