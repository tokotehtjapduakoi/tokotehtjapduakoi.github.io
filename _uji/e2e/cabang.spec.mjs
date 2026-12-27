// Atur → Cabang (kasir/pemilik.js, banyak cabang C1): satu cabang = layar lama tidak berubah; cabang baru lahir tutup;
// pilihan cabang di Perangkat, Setujui, dan Staf baru muncul kalau cabang lebih dari satu.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, masuk, rpcSebagai, siapkanDb, tungguHalaman } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });
const tab = (page, nama) => page.locator("#tab").getByRole("button", { name: nama, exact: true });
const SEKSI = { Cabang: "cabang", Perangkat: "perangkat", Karyawan: "karyawan" };
// Ketuk tab Atur (pulang ke halaman depannya), lalu pilih bagian. orang = langsung ke Jabatan dan nomor HP satu orang.
const seksi = (page, nama, orang) => ({ click: async () => {
  await tab(page, "Atur").click();
  await page.locator(`[data-seksi="${SEKSI[nama]}"]`).click();
  if (!orang) return;
  await page.locator("#staf-daftar [data-orang]", { hasText: orang }).click();
  await page.getByRole("button", { name: /^Jabatan dan nomor HP/ }).click();
} });
const toast = (page, teks) => tungguHalaman(page, t => document.querySelector("#toast").textContent === t, teks);
async function potret(page, nama) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(LAYAR, nama + ".png"), fullPage: true });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({ path: path.join(LAYAR, nama + "-gelap.png"), fullPage: true });
  await page.emulateMedia({ colorScheme: "light" });
}

test("cabang: satu cabang tanpa perubahan, tambah cabang tutup, pindah HP, centang kru, buka", { timeout: 120000 }, async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try {
    await rpcSebagai(server, "ocha@uji.id", "pos_device_request", { p_device: "hpocha01", p_label: "HP Ocha" });
    await rpcSebagai(server, "pemilik@uji.id", "pos_device_decide", { p_device: "hpocha01", p_approve: true });
    await rpcSebagai(server, "budi@uji.id", "pos_device_request", { p_device: "hpbudi01", p_label: "HP Budi" });
    const h = await bukaHalaman(browser, server);
    await h.buka();
    await masuk(h.page, "pemilik@uji.id");
    const page = h.page;
    await page.setViewportSize({ width: 390, height: 844 });
    await tab(page, "Atur").click();
    await seksi(page, "Cabang").click();
    const k1 = page.locator('.kartu-cabang[data-cabang="1"]');
    await k1.locator(".lencana", { hasText: "Buka" }).waitFor();
    await k1.getByText("Satu-satunya cabang yang buka").waitFor();
    await potret(page, "cabang-satu");

    // satu cabang: Perangkat, Staf, dan Setujui tidak berubah
    await seksi(page, "Perangkat").click();
    await page.getByRole("button", { name: /^Cabut perangkat HP Ocha/ }).waitFor();
    assert.equal(await page.locator("select[id^='hc-']").count(), 0);
    await seksi(page, "Karyawan", "Ocha").click();
    await page.locator("[data-kartu-orang]").waitFor();
    assert.equal(await page.locator(".cabang-kru").count(), 0);
    await tab(page, "Setujui").click();
    await page.getByRole("button", { name: "Setujui perangkat HP Budi" }).waitFor();
    assert.equal(await page.locator("select[id^='sc-']").count(), 0);

    // tambah cabang: kode huruf kecil diubah jadi besar, lahir tutup
    await tab(page, "Atur").click();
    await seksi(page, "Cabang").click();
    await page.getByRole("button", { name: "Tambah cabang" }).click();
    await page.getByRole("button", { name: "Buat cabang (masih tutup)" }).click();
    await page.locator(".err", { hasText: "Isi nama cabang." }).waitFor();
    await page.getByLabel("Nama cabang").fill("Caravan Taman Samarendah");
    await page.getByLabel(/^Kode/).fill("k2");
    await page.getByLabel("Jam buka").fill("15");
    await page.getByLabel("Jam tutup").fill("23");
    await page.getByRole("button", { name: "Buat cabang (masih tutup)" }).click();
    await toast(page, "Cabang dibuat dalam keadaan tutup.");
    const baru = (await sql.query("select id, kode, aktif, jam_buka from pos_cabang where id <> 1")).rows;
    assert.deepEqual(baru.map(r => [r.kode, r.aktif, r.jam_buka]), [["K2", false, 15]]);
    const id2 = String(baru[0].id);
    const k2 = page.locator(".kartu-cabang", { hasText: "Caravan Taman Samarendah" });
    await k2.locator(".lencana", { hasText: "Tutup" }).waitFor();

    // pindahkan HP Ocha ke cabang 2
    await seksi(page, "Perangkat").click();
    await page.getByLabel("Cabang untuk HP Ocha").selectOption(id2);
    await toast(page, "HP dipindah ke Caravan Taman Samarendah.");
    assert.equal((await sql.query("select cabang_id from pos_devices where id = 'hpocha01'")).rows[0].cabang_id, Number(id2));

    // HP baru langsung dipilihkan cabangnya saat disetujui
    await tab(page, "Setujui").click();
    await page.getByLabel("Cabang untuk HP Budi").selectOption(id2);
    await page.getByRole("button", { name: "Setujui perangkat HP Budi" }).click();
    await page.getByRole("button", { name: "Setujui perangkat HP Budi" }).waitFor({ state: "detached" });
    assert.equal((await sql.query("select cabang_id from pos_devices where id = 'hpbudi01'")).rows[0].cabang_id, Number(id2));

    // centang cabang Ocha; Budi dibiarkan untuk peringatan
    await tab(page, "Atur").click();
    await seksi(page, "Karyawan", "Ocha").click();
    const ocha = page.locator("[data-kartu-orang]");
    await ocha.getByText(/Belum dicentang/).waitFor();
    await ocha.getByLabel(/Caravan Taman Samarendah/).check();
    await ocha.getByRole("button", { name: "Simpan cabang" }).click();
    await toast(page, "Cabang kru disimpan.");
    const kc = (await sql.query("select c.cabang_id from kk_staff_cabang c join kk_staff s using (user_id) where s.name = 'Ocha'")).rows;
    assert.deepEqual(kc.map(r => r.cabang_id), [Number(id2)]);
    await ocha.getByText(/Belum dicentang/).waitFor({ state: "detached" });
    await potret(page, "cabang-staf");

    // buka cabang 2: ketuk pertama memperingatkan (Budi belum dicentang), ketuk kedua membuka
    await seksi(page, "Cabang").click();
    await k2.getByRole("button", { name: "Buka cabang" }).click();
    await k2.getByText(/ditolak di semua cabang: Budi/).waitFor();
    assert.equal((await sql.query(`select aktif from pos_cabang where id = ${id2}`)).rows[0].aktif, false);
    await potret(page, "cabang-yakin-buka");
    await k2.getByRole("button", { name: "Yakin buka? Ketuk lagi" }).click();
    await toast(page, "Cabang dibuka.");
    assert.equal((await sql.query(`select aktif from pos_cabang where id = ${id2}`)).rows[0].aktif, true);
    await k1.getByRole("button", { name: "Tutup cabang" }).waitFor();
    await potret(page, "cabang-dua");
    await h.context.close();
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
