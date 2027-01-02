// Pantauan pemilik (kolam/pantauan-pemilik.sql + keuangan.js "Dua usaha" + admin.js "Lihat sebagai").
// Tangkapan layar ke _uji/layar/pantauan-*.png (artefak CI "layar") untuk pratinjau pemilik.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, SANDI, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });

async function masukPemilik(page, server) {
  await page.goto(server.url + "/kolam/admin/");
  await page.getByLabel("Email").fill("pemilik@uji.id");
  await page.getByLabel("Kata sandi").fill(SANDI);
  await page.locator("#ab").click();
  await page.locator(".bsl-utama").waitFor();
}

test("pemilik: Dua usaha (Koi + Kenari otomatis dari pesanan) dan Lihat sebagai", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  const browser = await chromium.launch();
  try {
    // Kenari: satu pesanan bulan ini, DP Rp3.000.000 cocok, satu bukti transfer menunggu, satu tagihan lewat tempo.
    await sql.query(`with p as (insert into kenari.pesanan(klien_nama, tanggal_acara, total, status)
                                values ('Bu Sari', (now() at time zone 'Asia/Makassar')::date, 10000000, 'terkunci') returning id),
      dp as (insert into kenari.tagihan(pesanan_id, jenis, jumlah, jatuh_tempo) select id, 'dp', 3000000, '2026-01-01' from p returning id),
      lun as (insert into kenari.tagihan(pesanan_id, jenis, jumlah, jatuh_tempo) select id, 'pelunasan', 7000000, '2026-01-02' from p returning id)
      insert into kenari.pembayaran(tagihan_id, jumlah, status) select id, 3000000, 'cocok' from dp
      union all select id, 2000000, 'menunggu' from lun`);
    await sql.query(`update kk_staff set role = 'admin', modules = array['booth'], jabatan = 'admin_booth' where name = 'Ocha'`);

    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 390, height: 844 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await masukPemilik(page, server);
    await page.locator("#tabs").getByRole("button", { name: "Keuangan" }).click();

    await page.getByRole("heading", { name: /^DK & Co/ }).waitFor();
    const kenari = page.locator(".keu-dua .card", { hasText: "Atelier Dua Kenari" });
    await kenari.getByText("Rp3.000.000").first().waitFor();
    await kenari.getByText("dari Pesanan & Uang Kenari").waitFor();
    await page.getByText(/tagihan klien Kenari lewat tempo/).waitFor();
    await page.getByText(/bukti transfer klien Kenari menunggu dicek/).waitFor();
    assert.equal(await kenari.getByRole("link", { name: "Tindak lanjut di dasbor Kenari" }).getAttribute("href"),
      "https://kenari.dkandco.id/produk/pemilik/");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 390 px");
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(LAYAR, "pantauan-dua-usaha.png"), fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "pantauan-dua-usaha-gelap.png"), fullPage: true });
    await page.emulateMedia({ colorScheme: "light" });
    // Bulan lalu: angka bulan lalu, tombol tetap bisa kembali
    await page.getByRole("button", { name: "Bulan lalu" }).click();
    await page.locator('[data-dua-bulan="lalu"][aria-pressed="true"]').waitFor();
    await page.getByRole("button", { name: "Bulan ini" }).click();
    await page.locator('[data-dua-bulan="ini"][aria-pressed="true"]').waitFor();

    // "Rincian Koi" pindah ke Laba rugi
    await page.getByRole("button", { name: "Rincian Koi" }).click();
    await page.getByRole("heading", { name: "Laba rugi" }).waitFor();

    // Lihat sebagai Admin booth: menu admin saja, pita, Keuangan & Staf hilang, simpan ditolak di browser
    await page.locator("#tabs").getByRole("button", { name: "Menu" }).click();
    await page.locator(".pintu-grid").getByRole("link", { name: /^Karyawan/ }).click();
    await page.getByRole("heading", { name: "Lihat sebagai" }).waitFor();
    const rpcSebelum = [];
    page.on("request", (r) => { if (r.url().includes("/rpc/")) rpcSebelum.push(r.url().split("/rpc/")[1]); });
    await page.locator("[data-lihat-j='admin_booth']").click();
    await page.getByRole("status").filter({ hasText: "Kamu melihat sebagai Admin booth" }).waitFor();
    await page.locator("#tabs").getByRole("button", { name: "Menu" }).click();
    await page.locator(".pintu-grid").waitFor();
    assert.equal(await page.locator(".pintu-grid").getByRole("link", { name: /^Keuangan/ }).count(), 0, "Keuangan tersembunyi");
    assert.equal(await page.locator(".pintu-grid").getByRole("link", { name: /^Karyawan/ }).count(), 0, "Staf tersembunyi");
    assert.equal(await page.locator("#tabs").getByRole("button", { name: /Kolam|Voucher|Keuangan/ }).count(), 0, "admin booth tanpa modul kolam");
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(LAYAR, "pantauan-lihat-sebagai.png"), fullPage: true });
    const tulis = rpcSebelum.filter((f) => /_(set|simpan|tambah|hapus|catat|bayar|lunas|selesai)$|^kk_set_/.test(f));
    assert.deepEqual(tulis, [], "tidak ada fungsi tulis selama pratinjau");

    // Lihat sebagai orang (Ocha = admin booth) lalu Kembali → menu pemilik pulih
    await page.getByRole("button", { name: "Kembali" }).click();
    await page.getByRole("heading", { name: "Lihat sebagai" }).waitFor();
    await page.locator("[data-lihat-u]", { hasText: "Ocha" }).click();
    await page.getByRole("status").filter({ hasText: "Ocha" }).waitFor();
    await page.getByRole("button", { name: "Kembali" }).click();
    await page.getByRole("heading", { name: "Lihat sebagai" }).waitFor();
    assert.equal(await page.locator(".lihat-pita").count(), 0);
    assert.deepEqual(galat, []);
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
