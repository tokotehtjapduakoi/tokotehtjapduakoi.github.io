// Alat bantu uji e2e: database contoh, server tiruan, browser, login.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Playwright sudah terpasang global di /opt/node-tools (jangan npm install browser).
const require = createRequire("/opt/node-tools/node_modules/");
export const { chromium } = require("playwright");

const UJI = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const AKAR = path.dirname(UJI);
export const SANDI = "rahasia1";

// Tunggu baris stdout pertama yang cocok; gagal bila proses keluar duluan.
function tungguBaris(proc, pola) {
  return new Promise((ok, gagal) => {
    const rl = readline.createInterface({ input: proc.stdout });
    rl.on("line", (b) => { if (pola.test(b)) { rl.close(); ok(b); } });
    proc.once("exit", (kode) => gagal(new Error(`proses keluar (${kode}) sebelum siap`)));
  });
}

function berhenti(proc) {
  return new Promise((ok) => { if (proc.exitCode !== null) return ok(); proc.once("exit", () => ok()); });
}

/** Cluster + database berisi data contoh (python3 _uji/db.py --buat). tutup() menutup stdin → cluster dihapus. */
export async function siapkanDb() {
  const p = spawn("python3", [path.join(UJI, "db.py"), "--buat"], { stdio: ["pipe", "pipe", "inherit"] });
  const { conninfo } = JSON.parse(await tungguBaris(p, /^\{/));
  return { conninfo, tutup: () => { p.stdin.end(); return berhenti(p); } };
}

/** Server tiruan di port acak; menyajikan repo sebagai web statis. */
export async function jalankanServer(conninfo) {
  const p = spawn("node", [path.join(UJI, "server_tiruan.mjs"), "--db", conninfo, "--port", "0", "--web", AKAR],
    { stdio: ["ignore", "pipe", "inherit"] });
  const url = (await tungguBaris(p, /^siap /)).slice(5).trim();
  return { url, conninfo, tutup: () => { p.kill(); return berhenti(p); } };
}

/** Konteks + halaman baru (localStorage kosong = HP baru) dengan config.js diarahkan ke server tiruan.
 *  Rute dipasang di konteks (bukan halaman) supaya permintaan dari service worker juga kena. */
// Diagnosa: bila waitFor/click gagal, pesan galat diawali teks layar saat itu (anotasi CI tanpa tangkapan layar).
let lokatorDipasang = false;
function pasangDiagnosaLokator(page) {
  if (lokatorDipasang) return;
  lokatorDipasang = true;
  const proto = Object.getPrototypeOf(page.locator("body"));
  for (const nama of ["waitFor", "click"]) {
    const asli = proto[nama];
    proto[nama] = async function (...a) {
      try { return await asli.apply(this, a); } catch (e) {
        const teks = await this.page().evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 400)).catch(() => "?");
        e.message = `LAYAR[${teks}] ` + e.message;
        throw e;
      }
    };
  }
  // Playwright 1.49.1: bila elemen diganti render tepat saat memilih, selectOption mengembalikan [] tanpa memilih dan tanpa galat
  // (_selectOption membuang 'error:notconnected'). Ulangi sampai benar-benar memilih; tetap gagal bila tidak pernah bisa.
  const pilih = proto.selectOption;
  proto.selectOption = async function (...a) {
    for (const akhir = Date.now() + 15000; Date.now() < akhir;) {
      const hasil = await pilih.apply(this, a);
      if (hasil.length) return hasil;
    }
    throw new Error("selectOption: tidak ada pilihan yang terpilih selama 15 detik");
  };
}

export async function bukaHalaman(browser, server) {
  const context = await browser.newContext();
  await context.route(/^https:\/\/fonts\./, (r) => r.abort()); // uji tidak butuh font dari internet
  const page = await context.newPage();
  pasangDiagnosaLokator(page);
  await context.route("**/kasir/config.js", (r) => r.fulfill({
    contentType: "application/javascript",
    body: `window.KASIR_CONFIG=${JSON.stringify({ supabaseUrl: server.url, supabaseKey: "uji-anon",
      kolamUrl: "https://koi.dkandco.id/kolam/", waNomor: "6285609299888" })};`,
  }));
  await context.route(/\/kolam\/config\.js(\?.*)?$/, (r) => r.fulfill({
    contentType: "application/javascript",
    body: `window.KOLAM_CONFIG=${JSON.stringify({ supabaseUrl: server.url, supabaseKey: "uji-anon", waNomor: "6285609299888" })};`,
  }));
  return { context, page, buka: () => page.goto(server.url + "/kasir/") };
}

/** Pengganti page.waitForFunction: fungsi itu memakai eval di halaman dan diblok CSP script-src 'self'.
 *  page.evaluate (lewat CDP) tidak terkena CSP, jadi kondisi dicek berulang dari sisi uji. */
export async function tungguHalaman(page, fn, arg, ms = 15000) {
  const akhir = Date.now() + ms;
  for (;;) {
    if (await page.evaluate(fn, arg).catch(() => false)) return;
    if (Date.now() > akhir) throw new Error("tungguHalaman: waktu habis " + String(fn).slice(0, 80));
    await new Promise((r) => setTimeout(r, 100));
  }
}

export async function masuk(page, email, sandi = SANDI) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(sandi);
  await page.getByRole("button", { name: "Masuk" }).click();
}

/** Panggil RPC lewat server tiruan sebagai user tertentu (email diawali "pemilik" → aal2). */
export async function rpcSebagai(server, email, fn, args = {}) {
  const t = await fetch(`${server.url}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: SANDI }),
  });
  const { access_token } = await t.json();
  const r = await fetch(`${server.url}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${access_token}` },
    body: JSON.stringify(args),
  });
  const isi = await r.json();
  if (!r.ok) throw new Error(isi.message);
  return isi;
}

/** Gambar uji 3000x2000 yang cukup "ramai" (plasma) supaya pengecilan foto benar-benar diuji. */
export function buatFoto() {
  const f = path.join(mkdtempSync(path.join(tmpdir(), "foto-")), "uji.jpg");
  execFileSync("convert", ["-size", "3000x2000", "plasma:fractal", "-quality", "95", f]);
  return f;
}

/** Kasir (bawaan Ocha) masuk: HP disetujui, shift terbuka (hanya satu shift boleh terbuka, galat "masih ada" diabaikan). */
export async function siapJual(page, buka, server, email = "ocha@uji.id", timbangBuka = true) {
  await buka();
  await masuk(page, email);
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  const device = await page.evaluate(() => localStorage.getItem("kasir.device"));
  await rpcSebagai(server, "pemilik@uji.id", "pos_device_decide", { p_device: device, p_approve: true });
  await rpcSebagai(server, email, "pos_shift_open", { p_device: device, p_cash_start: 100000 })
    .catch((e) => { if (!/Masih ada shift terbuka/.test(e.message)) throw e; });
  // Timbang bahan kunci saat buka (stok c) diisi lewat server supaya uji lain langsung ke layar jual.
  // Tanda "sudah timbang" langsung di DB (tanpa gerak stok) supaya angka stok uji lain tidak berubah.
  if (timbangBuka && server.conninfo) {
    const c = new pg.Client({ connectionString: server.conninfo });
    await c.connect();
    try {
      await c.query(`insert into pos_stock_counts(shift_id, by_user, kind) select s.id, s.cashier, 'buka' from pos_shifts s
        join auth.users u on u.id = s.cashier where u.email = $1 and s.closed_at is null`, [email]);
    } catch (e) { /* SQL stok belum ada: tidak ada langkah buka */ } finally { await c.end(); }
  }
  await page.getByRole("button", { name: "Cek lagi" }).click();
  await page.locator(timbangBuka ? "button:has-text('Teh Tarik')" : "#timbang-buka").first().waitFor();
}
export async function isiKeranjang(page, qty = 1) {
  await page.getByRole("button", { name: "Teh Tarik" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /14 oz/ }).click();
  for (let i = 1; i < qty; i++) await page.getByRole("button", { name: "Tambah satu" }).click();
}
export async function ambilFoto(page, foto) {
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Ambil foto bukti" }).click()]);
  await fc.setFiles(foto);
  await page.getByAltText("Pratinjau foto bukti").waitFor();
  // Tahap 34: email pelanggan wajib sebelum Lunas (nota asli). Mode uji / sudah terisi / jalur lain: dilewati.
  const em = page.locator("#email-bayar");
  if (await em.count() && !(await em.inputValue())) await em.fill("pembeli@uji.id");
}

/** Kolam Koi Tahap 36: daftar/masuk utama pakai email; uji lama memakai jalan kedua (nomor HP + PIN). */
export async function pakaiNomor(page) {
  await page.locator("#ef, #af").first().waitFor();
  const b = page.getByRole("button", { name: /pakai nomor/i });
  if (await b.count()) await b.first().click();
}
