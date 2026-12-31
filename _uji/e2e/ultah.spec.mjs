// Hadiah ulang tahun v2 (kolam/ultah.sql). Tangkapan layar pratinjau ke _uji/layar/.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, pakaiNomor, SANDI, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });
const HP = { width: 390, height: 844 };

async function lingkungan(isi) {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try { await isi({ server, browser, sql }); }
  finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
}

test("ulang tahun: isi saat Gabung (tanpa tahun), hadiah H-7 di tab Tarik, sekali ambil; pemilik lihat daftar + WA", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update kk_program set value = 1 where key = 'ultah_voucher'"); // keputusan pemilik: voucher Teh Tarik, tanpa tarikan
  const { context, page } = await bukaHalaman(browser, server);
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  await page.setViewportSize(HP);
  await page.goto(server.url + "/kolam/?daftar=1");
  await pakaiNomor(page);
  await page.getByLabel("Nama panggilan").fill("Rina");
  await page.getByLabel("Nomor HP").fill("081234567890");
  // form daftar: hanya 2 isian (nama + WA), WA pakai keyboard angka
  assert.equal(await page.locator("#af input:visible, #af select:visible").count(), 2);
  assert.equal(await page.getByLabel("Nomor HP").getAttribute("inputmode"), "tel");
  await page.screenshot({ path: path.join(LAYAR, "u1-gabung-ultah.png"), fullPage: true });
  await page.getByRole("button", { name: "Buat akun" }).click();
  // sesudah daftar: kartu kecil tanya ulang tahun (1 langkah). Ulang tahun 3 hari lagi (WITA).
  await page.getByRole("heading", { name: "Kapan ulang tahunmu?" }).waitFor();
  await page.getByText(/Teh Tarik Tjap Dua Koi SIZE M gratis/).first().waitFor();
  const besok3 = new Date(Date.now() + 8 * 36e5 + 3 * 864e5);
  await page.locator("#ul-t").selectOption(String(besok3.getUTCDate()));
  await page.locator("#ul-b").selectOption(String(besok3.getUTCMonth() + 1));
  await page.screenshot({ path: path.join(LAYAR, "u0-tanya-ultah.png"), fullPage: true });
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await page.getByRole("heading", { name: "Kapan ulang tahunmu?" }).waitFor({ state: "detached" });
  const { rows: [m] } = await sql.query("select birthday_tahun, extract(month from birthday)::int b, extract(day from birthday)::int t from kk_members");
  assert.deepEqual(m, { birthday_tahun: false, b: besok3.getUTCMonth() + 1, t: besok3.getUTCDate() });
  // member baru belum memenuhi syarat (belanja + 30 hari): belum ada kartu hadiah
  assert.equal(await page.getByRole("heading", { name: "Hadiah ulang tahun" }).count(), 0);
  await sql.query("update kk_members set trx = 1, created_at = now() - interval '60 days'");
  await page.reload();
  await page.getByRole("heading", { name: "Hadiah ulang tahun" }).waitFor();
  await page.screenshot({ path: path.join(LAYAR, "u2-hadiah-ultah-hp.png"), fullPage: true });
  await page.getByRole("button", { name: "Ambil hadiah" }).click();
  await page.locator("#toast").getByText(/Hadiah ulang tahun masuk: voucher di Hadiahku/).waitFor();
  const { rows: [h] } = await sql.query("select bonus_pulls, (select item from kk_exchanges where kind = 'bonus') v from kk_members");
  assert.deepEqual(h, { bonus_pulls: 0, v: "Teh Tarik Tjap Dua Koi SIZE M gratis · ulang tahun" });
  assert.equal(await page.getByRole("button", { name: "Ambil hadiah" }).count(), 0, "sekali ambil");
  await page.locator('nav button[data-k="akun"]').click();
  await page.getByText(/Hadiah tahun ini sudah diambil/).waitFor();
  await page.setViewportSize({ width: 280, height: 653 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 281));
  assert.deepEqual(galat, []);
  await context.close();
  // pemilik
  const p = await bukaHalaman(browser, server);
  await p.page.setViewportSize(HP);
  await p.page.goto(server.url + "/kolam/admin/");
  await p.page.getByLabel("Email").fill("pemilik@uji.id");
  await p.page.getByLabel("Kata sandi").fill(SANDI);
  await p.page.locator("#ab").click();
  await p.page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();
  await p.page.locator(".pil-kolam").getByRole("link", { name: "Member" }).click();
  await p.page.getByRole("heading", { name: "Ulang tahun minggu ini (1)" }).waitFor();
  await p.page.getByText(/hadiah sudah diambil/).waitFor();
  await sql.query("update kk_members set ultah_year = null");
  await p.page.locator(".pil-kolam").getByRole("link", { name: "Voucher" }).click();
  await p.page.locator('.pil-kolam [aria-current="page"]', { hasText: "Voucher" }).waitFor();
  await p.page.locator(".pil-kolam").getByRole("link", { name: "Member" }).click();
  const wa = await p.page.getByRole("link", { name: "Kirim ucapan WhatsApp ke Rina" }).getAttribute("href");
  assert.match(wa, /^https:\/\/wa\.me\/6281234567890\?text=Halo%20Rina/);
  await p.page.getByRole("heading", { name: "Hadiah ulang tahun" }).waitFor();
  await p.page.waitForTimeout(800); // tunggu animasi pindah tab selesai supaya tangkapan layar tidak pudar
  await p.page.screenshot({ path: path.join(LAYAR, "u3-pemilik-ultah.png"), fullPage: true });
  await p.context.close();
}));

test("Nanti saja: kartu ulang tahun hilang dan tidak muncul lagi di HP ini; tetap bisa diisi di Akun", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update kk_program set value = 1 where key = 'ultah_voucher'");
  const { context, page } = await bukaHalaman(browser, server);
  await page.setViewportSize(HP);
  await page.goto(server.url + "/kolam/?daftar=1");
  await pakaiNomor(page);
  await page.getByLabel("Nama panggilan").fill("Budi");
  await page.getByLabel("Nomor HP").fill("081234567891");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.getByRole("button", { name: "Nanti saja" }).click();
  await page.getByRole("heading", { name: "Kapan ulang tahunmu?" }).waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Kapan ulang tahunmu?" }).count(), 0);
  await page.locator('nav button[data-k="akun"]').click();
  await page.getByRole("button", { name: "Simpan ulang tahun" }).waitFor();
  await context.close();
}));

test("hadiah ulang tahun booth (booth/ultah.sql asli): janji di Akun, kode di hari-H, sesudah kasir mengaktifkan, dimatikan", () => lingkungan(async ({ server, browser, sql }) => {
  for (const f of ["voucher-jenis.sql", "ultah.sql"]) await sql.query(readFileSync(new URL("../../booth/" + f, import.meta.url), "utf8"));
  await sql.query("update booth_ultah_atur set aktif = true, min_belanja = 27500; update kk_program set value = 0 where key = 'ultah_voucher'");
  const { context, page } = await bukaHalaman(browser, server);
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  await page.setViewportSize(HP);
  await page.goto(server.url + "/kolam/?daftar=1");
  await pakaiNomor(page);
  await page.getByLabel("Nama panggilan").fill("Sari");
  await page.getByLabel("Nomor HP").fill("081234567892");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.locator(".tanya-ultah").getByText(/Struk foto \+ Es teh SIZE M/).waitFor();
  await sql.query("update kk_members set created_at = now() - interval '60 days', birthday = booth__ultah_kini(), birthday_tahun = false");
  await page.reload();
  await page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  await page.locator('nav button[data-k="akun"]').click();
  await page.getByText(/Kodenya datang di hari ulang tahunmu/).waitFor();
  const { rows: [{ n }] } = await sql.query("select booth__ultah_harian() n");
  assert.equal(n, 1);
  const { rows: [{ code }] } = await sql.query("select t.code from booth_ultah u join booth_tickets t on t.id = u.ticket_id");
  await page.reload();
  const kartu = page.locator(".ultah-booth");
  await kartu.getByText(code).waitFor();
  await kartu.getByText(/Belanja minimal Rp\s?27\.500/).waitFor();
  await sql.query("update booth_tickets set status = 'siap' where code = $1", [code]);
  await page.reload();
  await kartu.getByText("Ketik kodenya di iPad booth.").waitFor();
  await sql.query("update booth_ultah_atur set aktif = false");
  await page.reload();
  await kartu.getByText("Ketik kodenya di iPad booth.").waitFor(); // sudah diaktifkan kasir = tetap berlaku walau hadiah dimatikan
  await sql.query("update booth_tickets set status = 'dipakai' where code = $1", [code]);
  await page.reload();
  await page.getByRole("heading", { name: "Akunku" }).waitFor();
  assert.equal(await kartu.count(), 0);
  assert.deepEqual(galat, []);
  await context.close();
}));
