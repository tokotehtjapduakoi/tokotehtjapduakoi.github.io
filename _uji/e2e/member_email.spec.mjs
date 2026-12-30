// Tahap 36: daftar member Kolam Koi pakai email + kode 6 angka; nomor HP jalan kedua; Kasir melihat "Member: nama".
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import pg from "pg";
import { bukaHalaman, chromium, isiKeranjang, jalankanServer, siapJual, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
const HP = { width: 360, height: 780 };

async function lingkungan(isi) {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try { await isi({ server, browser, sql }); }
  finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
}
const kodeDari = async (server, email) =>
  (await (await fetch(`${server.url}/__uji/kode-email?email=${encodeURIComponent(email)}`)).json()).kode;

test("daftar pakai email: akhiran, nama lengkap, kode 6 angka, member tanpa nomor; masuk lagi pakai kode", () => lingkungan(async ({ server, browser, sql }) => {
  for (const tema of ["light", "dark"]) {
    const { context, page } = await bukaHalaman(browser, server);
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize(HP);
    await page.goto(server.url + "/kolam/?daftar=1");
    const email = tema === "light" ? "rina.putri@gmail.com" : "budi.santoso@yahoo.com";
    const em = page.getByLabel("Email kamu");
    await em.fill(email.split("@")[0]);
    await page.getByRole("button", { name: "@" + email.split("@")[1] }).click();
    assert.equal(await em.inputValue(), email);
    await page.getByLabel("Nama lengkap").fill(tema === "light" ? "Rina Putri Lestari" : "Budi");
    await page.locator("#pg-teks").getByText(tema === "light" ? "Rina" : "Budi").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 361), "360 px tanpa geser samping");
    await page.screenshot({ path: path.join(LAYAR, `me1-daftar-email-${tema}.png`), fullPage: true });
    await page.getByRole("button", { name: "Kirim kode ke email" }).click();
    await page.getByRole("heading", { name: "Cek emailmu" }).waitFor();
    await page.getByLabel("Kode dari email").fill("000000");
    await page.getByRole("button", { name: "Masuk & tarik kartu" }).click();
    await page.getByText(/Kode salah atau sudah kedaluwarsa/).waitFor();
    await page.getByLabel("Kode dari email").fill("");
    await page.screenshot({ path: path.join(LAYAR, `me2-cek-email-${tema}.png`), fullPage: true });
    await page.getByLabel("Kode dari email").fill(await kodeDari(server, email));
    await page.getByRole("button", { name: "Masuk & tarik kartu" }).click();
    await page.locator("#tabs").waitFor();
    const { rows } = await sql.query("select phone, nama_lengkap, nickname from kk_members where email = $1", [email]);
    assert.deepEqual(rows, [{ phone: null, nama_lengkap: tema === "light" ? "Rina Putri Lestari" : "Budi", nickname: tema === "light" ? "Rina" : "Budi" }]);
    await page.locator('nav button[data-k="akun"]').click();
    await page.getByText("Ubah nama dan akun").click(); // email member ada di balik lipatan ini
    await page.getByText(email).waitFor();
    assert.equal(await page.getByRole("heading", { name: /PIN/ }).count(), 0, "member email tanpa PIN");
    if (tema === "light") { // masuk lagi dari HP lain = minta kode lagi
      await page.getByRole("button", { name: "Keluar" }).click();
      await page.getByLabel("Email kamu").fill(email);
      await page.getByRole("button", { name: "Kirim kode ke email" }).click();
      await page.getByRole("heading", { name: "Cek emailmu" }).waitFor();
      await page.getByLabel("Kode dari email").fill(await kodeDari(server, email));
      await page.getByRole("button", { name: "Masuk ke kolam" }).click();
      await page.locator("#tabs").waitFor();
      assert.equal((await sql.query("select count(*)::int n from kk_members")).rows[0].n, 1);
    }
    assert.deepEqual(galat, []);
    await context.close();
  }
}));

test("tidak punya email: tombol jelas ke daftar nomor HP (cara lama)", () => lingkungan(async ({ server, browser, sql }) => {
  const { context, page } = await bukaHalaman(browser, server);
  await page.setViewportSize(HP);
  await page.goto(server.url + "/kolam/?daftar=1");
  await page.getByRole("button", { name: "Tidak punya email? Daftar pakai nomor HP" }).click();
  await page.getByLabel("Nama panggilan").fill("Sri");
  await page.getByLabel("Nomor HP").fill("081234567890");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.locator("#tabs").waitFor();
  assert.deepEqual((await sql.query("select phone, email from kk_members")).rows, [{ phone: "6281234567890", email: null }]);
  await context.close();
}));

test("Kasir: email member di Bayar menampilkan Member: nama lengkap (tanpa email/nomor)", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query(`insert into auth.users(email, raw_app_meta_data) values ('rina@gmail.com', '{"daftar":"email"}')`);
  await sql.query(`insert into kk_members(user_id, nickname, email, nama_lengkap)
    select id, 'Rina', 'rina@gmail.com', 'Rina Putri Lestari' from auth.users where email = 'rina@gmail.com'`);
  for (const tema of ["light", "dark"]) {
    const { context, page, buka } = await bukaHalaman(browser, server);
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize(HP);
    await siapJual(page, buka, server);
    await isiKeranjang(page);
    await page.getByRole("button", { name: "Bayar", exact: true }).click();
    await page.getByRole("button", { name: "QRIS" }).click();
    await page.getByLabel("Email pelanggan").fill("rina");
    await page.getByRole("button", { name: "@gmail.com" }).click();
    await page.getByText("Member: Rina Putri Lestari").waitFor();
    await page.locator("#wa-wajib").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(LAYAR, `me3-kasir-member-${tema}.png`) });
    await page.getByLabel("Email pelanggan").fill("orang@gmail.com");
    await page.getByText("Cek ejaannya bersama pembeli").waitFor();
    await context.close();
  }
}));
