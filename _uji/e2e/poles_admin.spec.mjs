// Poles Admin (audit 24 Des): sakelar sebaris, lompat ke bagian, keluar bertanya, bilah bawah jujur, muat ulang tetap di halaman.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { bukaHalaman, chromium, jalankanServer, SANDI, siapkanDb, tungguHalaman } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });

test("poles Admin pemilik", { timeout: 120000 }, async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  try {
    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const potret = async (n) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(LAYAR, `poles-${n}.png`) }); };
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    await page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();

    // 1. kotak centang sebaris dengan tulisannya, baris >= 44 px
    await page.locator(".pil-kolam").getByRole("link", { name: "Pelanggan" }).click();
    await page.getByRole("heading", { name: "Sakelar pelanggan" }).waitFor();
    const baris = await page.locator("label:has(input[data-pl-sakelar])").evaluateAll((l) => l.map((x) => {
      const a = x.querySelector("input").getBoundingClientRect(), b = x.querySelector("span").getBoundingClientRect();
      return { sebaris: a.bottom > b.top && a.top < b.bottom && (a.right <= b.left || a.left >= b.right), tinggi: x.getBoundingClientRect().height };
    }));
    assert.ok(baris.length >= 5 && baris.every((b) => b.sebaris && b.tinggi >= 43.9), JSON.stringify(baris));
    await potret("pelanggan");

    // 2. lompat ke bagian: Hadiah tukar poin langsung terlihat
    await page.locator(".lompat select").selectOption({ label: "Hadiah tukar poin" });
    await tungguHalaman(page, () => { const h = [...document.querySelectorAll("h2")].find((x) => x.textContent === "Hadiah tukar poin").getBoundingClientRect(); return h.top > 40 && h.top < 300; });
    await potret("lompat");

    // 2b. antrean pesanan online: bawaan mati, angka dijaga, tersimpan sesudah muat ulang
    assert.equal(await page.locator("#ao-aktif").isChecked(), false);
    await page.locator("#ao-aktif").check();
    await page.locator("#ao-menit").fill("3");
    await page.locator("#ao-simpan").click();
    await page.getByText("Isi 5 sampai 120 menit.").waitFor();
    await page.locator("#ao-menit").fill("45");
    await page.locator("#ao-simpan").click();
    await page.getByText("Tersimpan. Status antrean tampil.").waitFor();
    await page.locator("#antre-online").scrollIntoViewIfNeeded();
    await potret("antrean-online");
    await page.reload();
    await page.locator("#ao-aktif").waitFor();
    assert.deepEqual([await page.locator("#ao-aktif").isChecked(), await page.locator("#ao-menit").inputValue()], [true, "45"]);

    // 4 + 5. Keuangan: bilah bawah menandai Keuangan saja; muat ulang tetap di Keuangan; Back kembali ke Pelanggan
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();
    await page.getByRole("heading", { name: /^DK & Co/ }).waitFor();
    assert.deepEqual(await page.locator("#tabs [aria-current]").allTextContents(), ["Keuangan"]);
    assert.equal(await page.locator(".koi-bilah").count(), 0, "hanya satu menu");
    await potret("keuangan");
    await page.reload();
    await page.getByRole("heading", { name: /^DK & Co/ }).waitFor();
    await page.goBack();
    await page.getByRole("heading", { name: "Sakelar pelanggan" }).waitFor();

    // 3. Keluar bertanya dulu: batal = tetap masuk, ya = keluar
    const tanya = [];
    await page.locator(".kepala-akun").click();
    await page.locator("#out").waitFor();
    page.once("dialog", (d) => { tanya.push(d.message()); d.dismiss(); });
    await page.locator("#out").click();
    assert.match(tanya[0], /Keluar dari Admin\?/);
    assert.ok(await page.locator("#out").isVisible());
    page.once("dialog", (d) => d.accept());
    await page.locator("#out").click();
    await page.getByLabel("Kata sandi").waitFor();
  } finally { await browser.close(); await server.tutup(); await db.tutup(); }
});
