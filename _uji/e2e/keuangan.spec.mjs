// Keuangan pemilik (kolam/admin/keuangan.js + kolam/keuangan.sql): buka dari Beranda, laba rugi, kas di tangan, atur.
// Tangkapan layar ke _uji/layar/keu-*.png (artefak CI "layar") untuk pratinjau pemilik.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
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
    await page.getByRole("link", { name: /^Keuangan/ }).click();

    await page.getByRole("heading", { name: "Laba rugi" }).waitFor();
    await page.getByRole("heading", { name: "Minggu ini" }).waitFor();
    await page.getByText("Untung bersih", { exact: true }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(LAYAR, "keu-laba-rugi.png"), fullPage: true });

    // biaya bulanan
    await page.getByLabel("Jumlah (Rp)").fill("3.000.000");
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
    await page.getByLabel("Jumlah (Rp)").fill("20000");
    await page.getByRole("button", { name: "Catat" }).click();
    await page.locator(".keu-kantong", { hasText: "Rp480.000" }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(LAYAR, "keu-kas-di-tangan.png"), fullPage: true });

    // layar sempit 280 px: tidak ada geser ke samping
    await page.setViewportSize({ width: 280, height: 700 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 280 px");
    assert.deepEqual(galat, []);
  } finally { await browser.close(); await server.tutup(); await db.tutup(); }
});
