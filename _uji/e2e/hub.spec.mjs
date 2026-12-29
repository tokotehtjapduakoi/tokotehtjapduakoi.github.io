// Admin Kolam Koi = pintu pemilik: Beranda, modul dengan bilah bersama, peran admin, satu faktor TOTP.
// Tangkapan layar untuk laporan pemilik disimpan di _uji/layar/ (diunggah CI sebagai artefak "layar").
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, SANDI, siapkanDb } from "./bantu.mjs";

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
async function halaman(browser, server, { aal2 = false } = {}) {
  const h = await bukaHalaman(browser, server);
  await h.page.setViewportSize(HP);
  await h.context.route(/\/booth\/config\.js(\?.*)?$/, (r) => r.fulfill({ contentType: "application/javascript",
    body: `window.BOOTH_CONFIG=${JSON.stringify({ supabaseUrl: server.url, supabaseKey: "uji-anon", memoriUrl: server.url + "/booth/m/" })};` }));
  // akun selain pemilik* = aal1 di server tiruan; header ini meniru "sudah memasukkan kode 2 langkah"
  if (aal2) await h.context.route("**/auth/v1/token**", (r) => r.continue({ headers: { ...r.request().headers(), "x-uji-aal2": "1" } }));
  const galat = [];
  h.page.on("pageerror", (e) => galat.push(e.message));
  return { ...h, galat };
}
async function masuk(page, email) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(SANDI);
  await page.locator("#ab").click();
}

test("pemilik: Beranda, modul Booth dengan bilah, beri peran admin; admin hanya melihat modulnya", () => lingkungan(async ({ server, browser, sql }) => {
  const { context, page, galat } = await halaman(browser, server);
  await page.goto(server.url + "/kolam/admin/");
  await masuk(page, "pemilik@uji.id");
  await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
  await page.getByText("omzet kemarin").waitFor();
  await page.getByText(/stok (aman|kritis)/).waitFor();
  for (const n of ["Kolam Koi", "Booth foto", "Kasir", "Keuangan", "Musik", "Cek Barang", "Mahjong", "Karyawan & peran admin"])
    await page.getByRole("link", { name: new RegExp("^" + n) }).first().waitFor();
  assert.equal(await page.locator(".pintu-grid").getByRole("link", { name: /^Kasir/ }).getAttribute("href"), "../../kasir/?dari=admin#setujui");
  assert.equal(await page.locator(".lencana-peran").textContent(), "Pemilik");
  assert.equal(await page.locator(".terkunci").count(), 0, "pemilik tidak melihat gembok");
  // bilah pindah modul yang sama juga ada di Admin Kolam Koi (dulu hanya di Kasir/Booth/Cek Barang)
  const bilahAdmin = page.getByRole("navigation", { name: "Modul pemilik" });
  assert.deepEqual(await bilahAdmin.getByRole("link").allTextContents(), ["Admin", "Kolam Koi", "Booth", "Kasir", "Cek Barang", "Musik", "Keuangan", "Mahjong"]);
  assert.equal(await bilahAdmin.getByRole("link", { name: "Admin" }).getAttribute("aria-current"), "page");
  await bilahAdmin.getByRole("link", { name: "Kolam Koi" }).click();
  await page.locator('#tabs [data-k="member"][aria-current="page"]').waitFor();
  assert.equal(await bilahAdmin.getByRole("link", { name: "Kolam Koi" }).getAttribute("aria-current"), "page");
  await page.screenshot({ path: path.join(LAYAR, "5-bilah-admin.png") });
  await bilahAdmin.getByRole("link", { name: "Admin" }).click();
  await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
  await page.screenshot({ path: path.join(LAYAR, "1-beranda.png"), fullPage: true });

  // ukuran HP biasa: tombol "Keluar dari admin" tidak menjorok keluar layar
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "kepala Admin muat di layar HP");
  // layar sempit 280 px: tidak ada geser ke samping
  await page.setViewportSize({ width: 280, height: 653 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 281), "Beranda muat di 280 px");
  await page.setViewportSize(HP);

  // Staf & peran admin: Ocha jadi admin Booth + Cek Barang (tanpa laporan keuangan)
  await page.getByRole("link", { name: /Karyawan & peran admin/ }).click();
  const baris = page.locator(".orang", { hasText: "Ocha" });
  await baris.getByRole("button", { name: "Atur peran" }).click();
  await baris.getByRole("button", { name: /^Supervisor/ }).waitFor();          // jabatan siap pakai (kolam/jabatan.sql)
  await baris.getByText("Atur sendiri (centang modul)").click();
  await baris.getByLabel(/Booth foto/).check();
  await baris.getByLabel(/Cek Barang/).check();
  await baris.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(LAYAR, "3-beri-peran-admin.png"), fullPage: true });
  await baris.getByRole("button", { name: "Jadikan admin" }).click();
  await page.locator("#toast").getByText("Peran admin disimpan.").waitFor();
  const { rows: [o] } = await sql.query("select s.role, s.modules from kk_staff s join auth.users u on u.id = s.user_id where u.email = 'ocha@uji.id'");
  assert.deepEqual(o, { role: "admin", modules: ["booth", "cek"] });
  await page.getByRole("heading", { name: "Riwayat peran" }).waitFor();
  await page.getByText(/admin: Booth foto, Cek Barang/).first().waitFor();
  assert.equal((await sql.query("select count(*)::int n from pos_audit where tbl = 'kk_staff' and action = 'peran'")).rows[0].n, 1);

  // Jabatan: turunkan ke Admin booth (minta yakin), lalu naikkan ke Supervisor (= Booth + Cek Barang lagi)
  const baris2 = page.locator(".orang", { hasText: "Ocha" });
  await baris2.getByRole("button", { name: "Atur peran" }).click();
  await baris2.getByRole("button", { name: /^Admin booth/ }).click();
  await baris2.getByRole("button", { name: /Yakin turunkan hak/ }).click();
  await page.locator("#toast").getByText(/jadi Admin booth\./).waitFor();
  const baris3 = page.locator(".orang", { hasText: "Ocha" });
  await baris3.getByText(/Admin booth · admin · Booth foto/).waitFor();
  await baris3.getByRole("button", { name: "Atur peran" }).click();
  await baris3.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(LAYAR, "3b-pilih-jabatan.png"), fullPage: true });
  await baris3.getByRole("button", { name: /^Supervisor/ }).click();
  await page.locator("#toast").getByText(/jadi Supervisor\./).waitFor();
  await page.getByText("jadi Supervisor").first().waitFor();
  const { rows: [o2] } = await sql.query("select s.role, s.modules, s.jabatan from kk_staff s join auth.users u on u.id = s.user_id where u.email = 'ocha@uji.id'");
  assert.deepEqual(o2, { role: "admin", modules: ["booth", "cek"], jabatan: "supervisor" });
  await page.setViewportSize({ width: 280, height: 653 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 281), "Staf & jabatan muat di 280 px");
  await page.setViewportSize(HP);

  // Modul Booth: satu login (tanpa masuk lagi), bilah bersama di atas
  await page.goto(server.url + "/kolam/admin/#beranda");
  await page.getByRole("link", { name: /^Booth foto/ }).click();
  await page.waitForURL(/\/booth\/pemilik\/$/);
  await page.getByRole("heading", { name: "Ringkasan" }).waitFor();
  const bilah = page.getByRole("navigation", { name: "Modul pemilik" });
  assert.equal(await bilah.getByRole("link", { name: "Booth" }).getAttribute("aria-current"), "page");
  await page.screenshot({ path: path.join(LAYAR, "2-modul-booth.png") });
  await bilah.getByRole("link", { name: "Admin" }).click();
  await page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();

  // Kasir dari Admin: login yang sama, langsung ke Laporan
  await page.goto(server.url + "/kasir/?dari=admin#laporan");
  await page.getByRole("navigation", { name: "Modul pemilik" }).waitFor();
  await page.locator("#lap-omzet").waitFor();
  assert.deepEqual(galat, []);
  await context.close();

  // Ocha (admin, sudah memasukkan kode 2 langkah): hanya Booth dan Cek Barang
  const a = await halaman(browser, server, { aal2: true });
  await a.page.goto(server.url + "/kolam/admin/");
  await masuk(a.page, "ocha@uji.id");
  await a.page.getByRole("heading", { name: "Ringkasan pagi" }).waitFor();
  await a.page.getByRole("link", { name: /^Booth foto/ }).waitFor();
  await a.page.locator(".pintu-grid").getByRole("link", { name: /^Cek Barang/ }).waitFor();
  // bilah admin: hanya modul yang dicentang pemilik (tanpa Kasir/Keuangan), juga di halaman Booth
  assert.deepEqual(await a.page.getByRole("navigation", { name: "Modul pemilik" }).getByRole("link").allTextContents(), ["Admin", "Booth", "Cek Barang"]);
  for (const n of [/^Kasir/, /^Keuangan/, /^Mahjong/, /^Karyawan/, /^Kolam Koi/])
    assert.equal(await a.page.getByRole("link", { name: n }).count(), 0, String(n));
  assert.equal(await a.page.getByText("omzet kemarin").count(), 0, "angka keuangan tidak tampil");
  // fitur khusus pemilik tampil terkunci (gembok), bukan tautan; label peran di kepala
  for (const k of ["kasir", "keuangan", "staf"])
    await a.page.locator(`.pintu.terkunci[data-modul="${k}"]`).getByText("khusus pemilik").waitFor();
  assert.equal(await a.page.locator(".lencana-peran").textContent(), "Admin");
  await a.page.getByText(/cek barang/).first().waitFor();
  await a.page.screenshot({ path: path.join(LAYAR, "4-beranda-admin.png"), fullPage: true });
  // server: Booth boleh, laporan uang ditolak
  const r = await a.page.evaluate(async (url) => {
    const t = JSON.parse(localStorage.getItem("kolamkoi-admin-auth")).access_token;
    const h = { apikey: "uji-anon", authorization: "Bearer " + t, "content-type": "application/json" };
    const ok = await fetch(url + "/rest/v1/rpc/booth_admin_overview", { method: "POST", headers: h, body: JSON.stringify({ p_days: 1 }) });
    const tolak = await fetch(url + "/rest/v1/rpc/pos_report", { method: "POST", headers: h, body: "{}" });
    return [ok.status, tolak.status, (await tolak.json()).message];
  }, server.url);
  assert.deepEqual(r, [200, 400, "Khusus pemilik"]);
  await a.context.close();
}));

test("TOTP: layar 'Pasang' yang basi tidak mendaftarkan faktor kedua bila faktor terbukti sudah ada", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update auth.users set email = 'bos@uji.id' where email = 'pemilik@uji.id'"); // aal1: kartu MFA tampil
  const { context, page } = await halaman(browser, server);
  let daftar = 0, adaFaktor = false;
  await context.route("**/auth/v1/factors", (r) => { daftar++; return r.abort(); });
  await context.route("**/auth/v1/user", async (r) => {
    const res = await r.fetch();
    const u = await res.json();
    if (adaFaktor) u.factors = [{ id: "f-admin", factor_type: "totp", status: "verified", friendly_name: "Admin Kolam", created_at: "", updated_at: "" }];
    return r.fulfill({ response: res, json: u });
  });
  await page.goto(server.url + "/kolam/admin/");
  await masuk(page, "bos@uji.id");
  const pasang = page.getByRole("button", { name: "Pasang verifikasi 2 langkah" });
  await pasang.waitFor();
  adaFaktor = true; // faktor dipasang di HP/halaman lain selagi layar ini terbuka
  await pasang.click();
  await page.getByText(/sudah terpasang/).waitFor();
  await page.getByLabel(/Kode 6 angka/).waitFor();
  assert.equal(daftar, 0, "tidak ada pendaftaran faktor baru");
  await context.close();
}));

test("Atur ulang authenticator (sesi aal2): semua faktor lama dihapus, lalu QR baru", () => lingkungan(async ({ server, browser }) => {
  const { context, page } = await halaman(browser, server);
  let hapus = 0, daftar = 0;
  const json = (r, o) => r.fulfill({ contentType: "application/json", body: JSON.stringify(o) });
  await context.route("**/auth/v1/user", async (r) => {
    const res = await r.fetch();
    const u = await res.json();
    if (hapus < 2) u.factors = ["f-kasir", "f-admin"].map((id) => ({ id, factor_type: "totp", status: "verified", friendly_name: id, created_at: "", updated_at: "" }));
    return r.fulfill({ response: res, json: u });
  });
  await context.route("**/auth/v1/factors/*", (r) => {
    if (r.request().method() !== "DELETE") return r.continue();
    hapus++;
    return json(r, { id: r.request().url().split("/").pop() });
  });
  await context.route("**/auth/v1/factors", (r) => { daftar++; return json(r, { id: "f-baru", type: "totp", friendly_name: "x",
    totp: { qr_code: "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>", secret: "JBSWY3DPEHPK3PXP", uri: "otpauth://totp/x" } }); });
  page.on("dialog", (d) => d.accept());
  await page.goto(server.url + "/kolam/admin/");
  await masuk(page, "pemilik@uji.id");
  await page.getByRole("button", { name: "Atur ulang authenticator" }).click();
  await page.getByAltText("QR verifikasi 2 langkah").waitFor();
  assert.equal(hapus, 2, "dua faktor lama dihapus");
  assert.equal(daftar, 1, "satu faktor baru");
  assert.equal(await page.locator("#mfa-rahasia").innerText(), "JBSWY3DPEHPK3PXP");
  await context.close();
}));
