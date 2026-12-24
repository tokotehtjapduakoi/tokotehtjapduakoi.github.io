// Tahap 40: "Lanjutkan dengan Google" di Kolam Koi, ukuran HP. Google ditiru; server memeriksa nonce & Client ID seperti Supabase.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

async function lingkungan(isi) {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try { await isi({ server, browser, sql }); }
  finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
}
// Google tiruan: akun.batal = pelanggan menekan Batal; akun.kali = berapa kali halaman Google dibuka
async function hp(browser, server, akun, { ua, klien = "uji-google" } = {}) {
  const { context, page } = await bukaHalaman(browser, server);
  if (ua) await context.addInitScript((x) => Object.defineProperty(navigator, "userAgent", { get: () => x }), ua);
  await context.route(/\/kolam\/config\.js(\?.*)?$/, (r) => r.fulfill({ contentType: "application/javascript",
    body: `window.KOLAM_CONFIG=${JSON.stringify({ supabaseUrl: server.url, supabaseKey: "uji-anon", waNomor: "6285609299888", googleClientId: klien })};` }));
  await context.route("https://accounts.google.com/**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    akun.kali = (akun.kali || 0) + 1;
    const hash = akun.batal ? new URLSearchParams({ error: "access_denied", state: q.get("state") })
      : new URLSearchParams({ state: q.get("state"), id_token: `x.${b64({ aud: q.get("client_id"), sub: akun.sub, email: akun.email, email_verified: true, name: akun.nama, nonce: q.get("nonce") })}.x` });
    return r.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(q.get("redirect_uri") + "#" + hash)})</script>` });
  });
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  await page.setViewportSize({ width: 360, height: 780 });
  return { context, page, galat };
}
const google = (page) => page.getByRole("button", { name: "Lanjutkan dengan Google" });
const potret = (page, nama) => page.screenshot({ path: path.join(LAYAR, `google-${nama}.png`), fullPage: true });
const muat = (page) => page.evaluate(() => document.documentElement.scrollWidth <= 361);

test("daftar lewat Google dari game: batal dulu, ketuk dua kali, nama panggilan ditanya, kembali ke game; HP lain langsung masuk", () => lingkungan(async ({ server, browser, sql }) => {
  const rina = { sub: "g-rina", email: "rina.putri@gmail.com", nama: "Rina Putri Lestari", batal: true };
  const { context, page, galat } = await hp(browser, server, rina);
  await page.goto(server.url + "/kolam/mahjong/");
  await page.getByRole("link", { name: "Daftar gratis" }).click();
  await google(page).waitFor();
  assert.equal(new URL(page.url()).search, "?daftar=1");
  assert.ok(await muat(page), "360 px tanpa geser samping");
  await potret(page, "1-daftar");
  await google(page).click();
  await page.getByText(/Masuk dengan Google dibatalkan/).waitFor();
  assert.equal(new URL(page.url()).hash, "");
  rina.batal = false; rina.kali = 0;
  await google(page).dblclick();
  await page.getByRole("heading", { name: "Satu langkah lagi" }).waitFor();
  assert.equal(rina.kali, 1, "ketuk dua kali hanya sekali ke Google");
  assert.equal((await sql.query("select count(*)::int n from kk_members")).rows[0].n, 0, "member belum dibuat sebelum nama diisi");
  assert.equal(await page.getByLabel("Nama lengkap").inputValue(), "Rina Putri Lestari");
  assert.ok(await muat(page));
  await potret(page, "2-nama");
  await page.getByLabel("Nama panggilan").fill("Rin");
  await page.getByRole("button", { name: "Simpan & masuk" }).click();
  await page.waitForURL("**/kolam/mahjong/");
  assert.deepEqual((await sql.query("select phone, email, nickname from kk_members")).rows, [{ phone: null, email: "rina.putri@gmail.com", nickname: "Rin" }]);
  assert.deepEqual(galat, []);
  await context.close();
  const lain = await hp(browser, server, rina);
  await lain.page.goto(server.url + "/kolam/");
  await google(lain.page).click();
  await lain.page.getByText(/Selamat datang lagi, Rin/).waitFor();
  assert.equal((await sql.query("select count(*)::int n from kk_members")).rows[0].n, 1);
  assert.deepEqual(lain.galat, []);
  await lain.context.close();
}));

test("member nomor HP menyambungkan Google di tab Akun; sesudah itu Google membuka akun lama", () => lingkungan(async ({ server, browser, sql }) => {
  const budi = { sub: "g-budi", email: "budi@gmail.com", nama: "Budi", batal: true };
  const { context, page, galat } = await hp(browser, server, budi);
  await page.goto(server.url + "/kolam/?daftar=1");
  await page.getByRole("button", { name: /Daftar pakai nomor HP/ }).click();
  await page.getByLabel("Nama panggilan").fill("Budi");
  await page.getByLabel(/Nomor HP/).fill("081234567890");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.locator('nav button[data-k="akun"]').click();
  const s = page.getByRole("button", { name: "Sambungkan dengan Google" });
  await s.scrollIntoViewIfNeeded();
  await potret(page, "3-sambungkan");
  await s.click();
  await page.getByText(/Masuk dengan Google dibatalkan/).waitFor();
  await page.locator('nav button[data-k="akun"]').click();
  budi.batal = false;
  await s.click();
  await page.getByRole("heading", { name: "Google tersambung" }).waitFor();
  assert.deepEqual((await sql.query("select phone, email, nickname from kk_members")).rows, [{ phone: "6281234567890", email: "budi@gmail.com", nickname: "Budi" }]);
  assert.deepEqual(galat, []);
  await context.close();
  const lain = await hp(browser, server, budi);
  await lain.page.goto(server.url + "/kolam/");
  await google(lain.page).click();
  await lain.page.getByText(/Selamat datang lagi, Budi/).waitFor();
  assert.equal((await sql.query("select count(*)::int n from auth.users where email = 'budi@gmail.com'")).rows[0].n, 0, "akun Google kosong sudah dilebur");
  await lain.context.close();
}));

test("browser Instagram: tombol diganti petunjuk, kode email tetap ada; tanpa Client ID tombol tidak tampil", () => lingkungan(async ({ server, browser }) => {
  const ig = await hp(browser, server, {}, { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/22A Instagram 350.0" });
  await ig.page.goto(server.url + "/kolam/?daftar=1");
  await ig.page.getByText(/Buka di browser/).waitFor();
  assert.equal(await google(ig.page).count(), 0);
  await ig.page.getByRole("button", { name: "Kirim kode ke email" }).waitFor();
  await potret(ig.page, "4-instagram");
  await ig.context.close();
  const mati = await hp(browser, server, {}, { klien: "" });
  await mati.page.goto(server.url + "/kolam/");
  await mati.page.getByRole("button", { name: "Kirim kode ke email" }).waitFor();
  assert.equal(await google(mati.page).count(), 0);
  await mati.context.close();
}));

test("tautan berisi sesi atau jawaban Google buatan orang lain tidak membuat siapa pun masuk", () => lingkungan(async ({ server, browser }) => {
  const { context, page } = await hp(browser, server, {});
  for (const h of ["#state=palsu&id_token=x.e30.x", "#access_token=x.e30.x&refresh_token=y&expires_in=3600&token_type=bearer"]) {
    await page.goto("about:blank");
    await page.goto(server.url + "/kolam/" + h);
    await google(page).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("kolamkoi-auth")), null);
  }
  await context.close();
}));
