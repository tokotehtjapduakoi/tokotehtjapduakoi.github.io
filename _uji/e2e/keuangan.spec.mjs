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
    await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
    await page.locator(".pintu-grid").getByRole("link", { name: /^Keuangan/ }).click();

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
    await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
    await page.locator(".pintu-grid").getByRole("link", { name: /^Keuangan/ }).click();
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
    await page.getByRole("link", { name: "Beranda" }).first().click();
    await page.getByRole("button", { name: "Muat ulang ringkasan" }).click();   // ringkasan disimpan 5 menit
    await page.getByRole("heading", { name: "Saran hari ini" }).waitFor();
    await page.getByText(/Sewa karavan Rp3\.000\.000/).waitFor();
    await page.screenshot({ path: path.join(LAYAR, "keu-saran-beranda.png"), fullPage: false });

    // bayar → hilang dari saran, masuk laba rugi
    await page.locator(".pintu-grid").getByRole("link", { name: /^Keuangan/ }).click();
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
    await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
    await page.locator(".pintu-grid").getByRole("link", { name: /^Keuangan/ }).click();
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
    await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
    await page.locator(".pintu-grid").getByRole("link", { name: /^Keuangan/ }).click();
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
