// Paket Sambutan + perk mingguan + poster QR (kolam/sambutan.sql). Tangkapan layar pratinjau ke _uji/layar/.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, pakaiNomor, SANDI, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });
const HP = { width: 390, height: 844 }, LAPTOP = { width: 1280, height: 800 };

async function lingkungan(isi) {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try { await isi({ server, browser, sql }); }
  finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
}
// Nyalakan seperti di database asli (templat uji mematikannya); perk hari ini = jenis pilihan.
async function nyalakan(sql, jenisHariIni = "tarikan_ekstra") {
  await sql.query("update kk_program set value = 20991231 where key = 'sambutan_sampai'");
  await sql.query("update kk_perk_daftar set aktif = true");
  const kini = "extract(isodow from now() at time zone 'Asia/Makassar')::int";
  await sql.query(`update kk_perk_daftar set dihapus = now() where ${kini} = any(hari)`);
  await sql.query(`insert into kk_perk_daftar(hari, jenis, judul, detail) values (array[${kini}], $1, 'Perk hari ini', 'Contoh perk hari ini')`,
    [jenisHariIni === "upsize" ? "kasir" : jenisHariIni]);
}
async function masukAdmin(page, email) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(SANDI);
  await page.locator("#ab").click();
}

test("daftar dari poster: nama + WA + PIN, Paket Sambutan masuk sekali, perk minggu ini tampil", () => lingkungan(async ({ server, browser, sql }) => {
  await nyalakan(sql);
  const { context, page } = await bukaHalaman(browser, server);
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  page.on("request", (r) => { if (/supabase\.co/.test(r.url())) galat.push("uji menyentuh Supabase asli: " + r.url()); });
  await page.setViewportSize(HP);
  await page.goto(server.url + "/kolam/?daftar=1");
  await page.getByText(/Hadiah gabung/).waitFor();
  // dari poster: form Gabung di atas gambar koi (tanpa menggulir)
  await pakaiNomor(page);
  assert.ok(await page.evaluate(() => document.querySelector("#af").getBoundingClientRect().top < document.querySelector(".hero").getBoundingClientRect().top));
  assert.match(await page.locator(".sambut-banner").innerText(), /10 poin.*1 tarikan gacha gratis.*kartu Kohaku/);
  assert.equal(await page.getByLabel(/PIN/).count(), 0, "daftar tanpa PIN");
  await page.screenshot({ path: path.join(LAYAR, "s1-daftar-hp.png"), fullPage: true });
  await page.getByLabel("Nama panggilan").fill("Rina");
  await page.getByLabel("Nomor HP").fill("081234567890");
  const kirim = page.getByRole("button", { name: "Buat akun" });
  await kirim.dblclick(); // kirim 2x: tetap satu akun, satu paket
  await page.getByRole("heading", { name: "Paket Sambutan masuk" }).waitFor();
  await page.getByRole("heading", { name: "Perk minggu ini" }).waitFor();
  await page.locator('ol.perk li[aria-current="date"]').getByText("Perk hari ini", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Tarik kartu bonus" }).waitFor();
  const { rows } = await sql.query("select bank, bonus_pulls from kk_members");
  assert.deepEqual(rows, [{ bank: 10, bonus_pulls: 1 }]);
  await page.screenshot({ path: path.join(LAYAR, "s2-sambutan-hp.png"), fullPage: true });
  await page.setViewportSize(LAPTOP);
  await page.screenshot({ path: path.join(LAYAR, "s3-sambutan-laptop.png"), fullPage: true });
  await page.getByRole("button", { name: "Siap", exact: true }).click();
  await page.getByRole("heading", { name: "Paket Sambutan masuk" }).waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: "Perk minggu ini" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Paket Sambutan masuk" }).count(), 0, "kartu sambutan sekali saja");
  // layar 280 px tanpa geser ke samping
  await page.setViewportSize({ width: 280, height: 653 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 281));
  // login member lama (PIN) tetap jalan: buat PIN, keluar, masuk lagi dengan nomor + PIN
  await page.setViewportSize(HP);
  await page.locator('nav button[data-k="akun"]').click();
  await page.getByLabel("PIN baru (6 angka)").fill("582947");
  await page.getByLabel("Ulangi PIN baru").fill("582947");
  await page.getByRole("button", { name: "Simpan PIN" }).click();
  await page.getByText("PIN tersimpan").waitFor();
  await page.getByRole("button", { name: "Keluar" }).click();
  await pakaiNomor(page);
  await page.getByLabel("Nomor HP").fill("081234567890");
  await page.getByLabel("PIN 6 angka").fill("582947");
  await page.locator("#ab").click();
  await page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  // daftar ganda nomor yang sama ditolak dengan pesan jelas
  await page.locator('nav button[data-k="akun"]').click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await page.getByRole("button", { name: "Daftar baru" }).click();
  await pakaiNomor(page);
  await page.getByLabel("Nama panggilan").fill("Rina 2");
  await page.getByLabel("Nomor HP").fill("081234567890");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.getByText(/sudah terdaftar/).waitFor();
  assert.equal((await sql.query("select count(*)::int n from kk_members")).rows[0].n, 1);
  // HP kecil + teks besar: seperti uji lain di repo, teks besar = layar sempit (250 px ~ HP 320 px dengan teks 130%)
  await page.setViewportSize({ width: 250, height: 540 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), "teks besar tidak melebar");
  await page.getByRole("button", { name: "Buat akun" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(LAYAR, "s7-daftar-teks-besar.png"), fullPage: true });
  assert.deepEqual(galat, []);
  await context.close();
}));

test("kasir menandai upsize; pemilik mengubah program; poster QR", () => lingkungan(async ({ server, browser, sql }) => {
  await nyalakan(sql, "upsize");
  await sql.query("insert into auth.users(email, raw_user_meta_data) values ('6281234567890@member.tjapduakoi.id', '{\"nickname\":\"Rina\"}')");
  // kasir
  const k = await bukaHalaman(browser, server);
  await k.page.setViewportSize(HP);
  await k.page.goto(server.url + "/kolam/admin/");
  await masukAdmin(k.page, "ocha@uji.id");
  await k.page.locator("#tabs").getByRole("button", { name: "Member" }).click();
  await k.page.getByLabel("Nomor HP").fill("0812 3456 7890");
  await k.page.getByRole("button", { name: "Cari" }).click();
  const tandai = k.page.getByRole("button", { name: "Tandai sudah diberi" });
  await tandai.click();
  await k.page.getByRole("button", { name: "Yakin? Ketuk lagi" }).click();
  await k.page.getByText(/Sudah dipakai/).waitFor();
  assert.equal((await sql.query("select count(*)::int n from kk_perk_log where jenis = 'kasir'")).rows[0].n, 1);
  await k.page.screenshot({ path: path.join(LAYAR, "s4-kasir-upsize.png"), fullPage: true });
  await k.context.close();
  // pemilik
  const p = await bukaHalaman(browser, server);
  await p.page.setViewportSize(HP);
  await p.page.goto(server.url + "/kolam/admin/");
  await masukAdmin(p.page, "pemilik@uji.id");
  await p.page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();
  await p.page.locator(".pil-kolam").getByRole("link", { name: "Member" }).click();
  await p.page.getByRole("heading", { name: "Program member" }).waitFor();
  await p.page.getByLabel("Poin awal").fill("8");
  await p.page.screenshot({ path: path.join(LAYAR, "s5-program-pemilik.png"), fullPage: true });
  await p.page.getByRole("button", { name: "Simpan program" }).click();
  await p.page.locator("#toast").getByText("Program member tersimpan.").waitFor();
  assert.equal((await sql.query("select value from kk_program where key = 'sambutan_poin'")).rows[0].value, 8);
  // perk sendiri lewat layar, sampai ke database
  await p.page.getByRole("button", { name: "Tambah perk" }).click();
  await p.page.getByLabel("Nama perk").fill("Gratis topping");
  await p.page.getByLabel("Keterangan untuk member").fill("1 topping untuk 1 minuman");
  for (const h of ["Selasa", "Jumat"]) await p.page.locator(".pkm-pilih label", { hasText: h }).click();
  await p.page.getByLabel(/Batas per bulan/).fill("5");
  await p.page.getByRole("button", { name: "Simpan perk" }).click();
  await p.page.locator("#toast").getByText("Perk tersimpan.").waitFor();
  const baru = p.page.locator(".pkm-kupon", { hasText: "Gratis topping" });
  await baru.getByText("Dipakai 0 dari 5 bulan ini").waitFor();
  const baris = async () => (await sql.query("select hari, jenis, kuota, aktif, dihapus is not null hapus from kk_perk_daftar where judul = 'Gratis topping'")).rows;
  assert.deepEqual(await baris(), [{ hari: [2, 5], jenis: "kasir", kuota: 5, aktif: true, hapus: false }]);
  await p.page.screenshot({ path: path.join(LAYAR, "s5b-perk-pemilik.png"), fullPage: true });
  await baru.click();
  await p.page.getByRole("button", { name: "Hapus perk ini" }).click();
  await p.page.getByRole("button", { name: /Yakin\? Ketuk lagi untuk menghapus/ }).click();
  await baru.waitFor({ state: "detached" });
  assert.equal((await baris())[0].hapus, true);
  // poster
  await p.page.setViewportSize({ width: 500, height: 900 });
  await p.page.goto(server.url + "/kolam/poster.html");
  await p.page.getByText(/8 poin \+ 1 tarikan gacha \+ kartu Kohaku · daftar sebelum/).waitFor();
  assert.equal(await p.page.locator("#qr svg").count(), 1);
  // semua isi poster muat di kertas A6 (tidak terpotong)
  assert.ok(await p.page.evaluate(() => { const a = document.querySelector(".a6").getBoundingClientRect();
    return [...document.querySelectorAll(".a6 > *")].every((e) => e.hidden || e.getBoundingClientRect().bottom <= a.bottom + 0.5); }), "poster terpotong");
  await p.page.getByText(/Senin perk|Senin upsize/i).waitFor();
  await p.page.screenshot({ path: path.join(LAYAR, "s6-poster-a6.png"), fullPage: true });
  await p.context.close();
}));
