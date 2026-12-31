import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, pakaiNomor, SANDI, siapkanDb } from "./bantu.mjs";

async function lingkungan(isi) {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try { await isi({ db, server, browser, sql }); }
  finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
}
const KODE = "ABCDE-23456";

/** Nota berkode seperti yang dibuat kasir (hanya hash kode yang tersimpan). */
async function buatNota(sql, { kode = KODE, total = 45000, terikat = null, nota = "POS-UJI-1", kasir = "ocha@uji.id" } = {}) {
  const k = kode.replace(/-/g, "");
  await sql.query(
    `insert into kk_receipts(nota, total, created_by, code_hash, bound_phone, expires_at)
     values ($1, $2, (select id from auth.users where email = $3), encode(extensions.digest($4, 'sha256'), 'hex'), $5, now() + interval '2 hours')`,
    [nota, total, kasir, k, terikat]);
}
async function daftarMember(page, hp, nama = "Rina") {
  await page.getByRole("button", { name: "Daftar baru" }).click();
  await pakaiNomor(page);
  await page.getByLabel("Nomor HP").fill(hp);
  await page.getByLabel("Nama panggilan").fill(nama);
  await page.getByRole("button", { name: "Buat akun" }).click(); // daftar: nama + WA saja, tanpa PIN
}
async function masuk(page, email) { // admin punya dua tombol "Masuk" (pilihan + kirim)
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(SANDI);
  await page.locator("#ab").click();
}
const buka = (h, server, jalur) => h.page.goto(server.url + jalur);

test("klaim dari link WA", () => lingkungan(async ({ server, browser, sql }) => {
  await buatNota(sql);
  const h = await bukaHalaman(browser, server);
  await buka(h, server, `/kolam/?kode=${KODE}`);
  await h.page.getByText("Notamu menunggu").waitFor(); // pelanggan baru dari struk: langsung tab Daftar
  // kode langsung dibuang dari URL, tetapi tidak hilang
  assert.doesNotMatch(h.page.url(), /kode/);
  await daftarMember(h.page, "081234567890");
  await h.page.getByRole("dialog", { name: "Hasil tarikan" }).waitFor(); // animasi tarikan
  const r = (await sql.query("select claimed_by, claimed_at from kk_receipts where nota = 'POS-UJI-1'")).rows[0];
  assert.ok(r.claimed_by && r.claimed_at, "nota terklaim");
  assert.equal((await sql.query("select count(*)::int n from kk_pulls")).rows[0].n, 2);
  assert.doesNotMatch(h.page.url(), /kode/);
  assert.equal(await h.page.evaluate(() => localStorage.getItem("kolamkoi-kode")), null);
  // sesudah semua kartu dibuka: jalan kembali ke nota yang sama (ulasan dan kartu Story ada di sana)
  for (let i = 0; i < 2; i++) {
    const kartu = h.page.getByRole("dialog", { name: "Hasil tarikan" });
    await kartu.locator(".flip").click();
    await kartu.getByRole("button", { name: i ? "Selesai" : "Tarik berikutnya", exact: true }).click();
  }
  assert.equal(await h.page.getByRole("link", { name: "Kembali ke notamu" }).getAttribute("href"), `../nota/?kode=${KODE}`);
  await h.context.close();
}));

test("klaim lewat isian kode + kode salah masuk daftar tunggu", () => lingkungan(async ({ server, browser, sql }) => {
  await buatNota(sql);
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/");
  await daftarMember(h.page, "081234567890");
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  assert.equal(await h.page.getByLabel("Kode", { exact: true }).getAttribute("autocapitalize"), "characters");
  await h.page.getByLabel("Kode", { exact: true }).fill("zzzzz22222");
  assert.equal(await h.page.getByLabel("Kode", { exact: true }).inputValue(), "ZZZZZ-22222");
  await h.page.getByRole("button", { name: "Cek kode & tarik" }).click();
  await h.page.getByText(/Kode belum dikenali/).waitFor();
  await h.page.getByRole("heading", { name: "Belum bisa dipakai" }).waitFor();
  await h.page.getByLabel("Kode", { exact: true }).fill(KODE.toLowerCase());
  await h.page.getByRole("button", { name: "Cek kode & tarik" }).click();
  await h.page.getByRole("dialog", { name: "Hasil tarikan" }).waitFor();
  await h.context.close();
}));

test("kode nomor lain: wrong_phone", () => lingkungan(async ({ server, browser, sql }) => {
  await buatNota(sql, { terikat: "6281999999999" });
  const h = await bukaHalaman(browser, server);
  await buka(h, server, `/kolam/?kode=${KODE}`);
  await daftarMember(h.page, "081234567890");
  await h.page.getByText("Kode ini untuk akun member lain. Masuk dengan email atau nomor HP yang kamu sebut ke kasir").waitFor();
  assert.equal(await h.page.getByRole("dialog").count(), 0);
  assert.equal((await sql.query("select claimed_by from kk_receipts")).rows[0].claimed_by, null);
  await h.context.close();
}));

test("pesan status lain: kedaluwarsa, dibatalkan, diperiksa toko", () => lingkungan(async ({ server, browser, sql }) => {
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/");
  await daftarMember(h.page, "081234567890");
  const coba = async (kode, teks) => {
    await h.page.getByLabel("Kode", { exact: true }).fill(kode);
    await h.page.getByRole("button", { name: "Cek kode & tarik" }).click();
    await h.page.getByText(teks).waitFor();
  };
  await buatNota(sql, { kode: "KKKKK-22222", nota: "P-EXP" });
  await sql.query("update kk_receipts set expires_at = now() - interval '1 minute' where nota = 'P-EXP'");
  await coba("KKKKK-22222", "Kode sudah kedaluwarsa");
  await buatNota(sql, { kode: "MMMMM-22222", nota: "P-VOID" });
  await sql.query("update kk_receipts set voided_at = now() where nota = 'P-VOID'");
  await coba("MMMMM-22222", "Nota ini dibatalkan");
  await buatNota(sql, { kode: "NNNNN-22222", nota: "P-HELD" });
  await sql.query("update kk_receipts set held = true where nota = 'P-HELD'");
  await coba("NNNNN-22222", "Nota sedang diperiksa toko. Coba lagi nanti");
  await h.page.getByRole("heading", { name: "Belum bisa dipakai" }).waitFor();
  await h.context.close();
}));

test("klaim lama: tautan kecil hanya bila sakelar menyala", () => lingkungan(async ({ server, browser, sql }) => {
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/");
  await daftarMember(h.page, "081234567890");
  const tautan = h.page.getByRole("link", { name: /Punya nota lama/ });
  await tautan.waitFor();
  assert.equal(await h.page.getByLabel("Nomor nota").isVisible(), false);
  await tautan.click();
  await h.page.getByLabel("Nomor nota").waitFor();
  await h.page.getByLabel(/Total belanja/).waitFor();
  await sql.query("update kk_settings set legacy_nota_claim = false");
  await h.page.reload();
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  assert.equal(await h.page.getByRole("link", { name: /Punya nota lama/ }).count(), 0);
  await h.context.close();
}));

test("kasir: tab Nota selama masa transisi ESB, hilang setelah nota manual dimatikan", () => lingkungan(async ({ server, browser, sql }) => {
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/admin/");
  await masuk(h.page, "ocha@uji.id");
  await h.page.locator("#tabs").getByRole("button", { name: "Nota" }).waitFor();
  assert.deepEqual(await h.page.locator("#tabs button").allTextContents(), ["Nota", "Voucher", "Member"]);
  assert.equal(await h.page.getByRole("heading", { name: "Verifikasi 2 langkah" }).count(), 0);
  // sakelar hanya untuk pemilik
  assert.equal(await h.page.getByLabel("Klaim nota ESB").count(), 0);
  assert.equal(await h.page.getByLabel("Nota manual oleh kasir").count(), 0);
  await h.page.getByLabel("Nomor nota").fill("esb-0001");
  await h.page.getByLabel("Total belanja (Rp)").fill("45000");
  await h.page.getByRole("button", { name: "Daftarkan" }).click();
  await h.page.getByText("Terdaftar: ESB-0001").waitFor();
  const r = (await sql.query("select r.total, u.email from kk_receipts r join auth.users u on u.id = r.created_by")).rows;
  assert.deepEqual(r, [{ total: 45000, email: "ocha@uji.id" }]);
  const hapus = h.page.getByRole("button", { name: "Hapus nota ESB-0001" });
  await hapus.click();
  await h.page.getByText("Yakin?").waitFor();
  await hapus.click();
  await h.page.getByText("Nota dihapus.").waitFor();
  assert.equal((await sql.query("select count(*)::int n from kk_receipts")).rows[0].n, 0);
  await h.context.close();

  await sql.query("update kk_settings set kasir_nota_manual = false");
  const h2 = await bukaHalaman(browser, server);
  await buka(h2, server, "/kolam/admin/");
  await masuk(h2.page, "ocha@uji.id");
  await h2.page.locator("#tabs").getByRole("button", { name: "Voucher" }).waitFor();
  assert.deepEqual(await h2.page.locator("#tabs button").allTextContents(), ["Voucher", "Member"]);
  await h2.context.close();
}));

test("pemilik (aal2): tab Nota, sakelar klaim lama, staf dengan nomor HP", () => lingkungan(async ({ server, browser, sql }) => {
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/admin/");
  await masuk(h.page, "pemilik@uji.id");
  await h.page.locator("#tabs").getByRole("button", { name: "Kolam" }).waitFor();
  // pintu pemilik: Beranda dulu; Karyawan, Game, Booth dibuka dari Menu
  assert.deepEqual(await h.page.locator("#tabs > *").allTextContents(), ["Beranda", "Kolam", "Kasir", "Keuangan", "Menu"]);
  await h.page.locator(".bsl-utama").waitFor();
  await h.page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();
  await h.page.locator(".pil-kolam").waitFor();
  assert.deepEqual(await h.page.locator(".pil-kolam a").allTextContents(), ["Nota", "Voucher", "Posting", "Member", "Pelanggan"]);
  const lg = h.page.getByLabel("Klaim nota ESB");
  await lg.waitFor();
  assert.equal(await lg.isChecked(), true);
  await lg.uncheck();
  await h.page.getByText("Klaim nomor nota lama dimatikan").waitFor();
  assert.equal((await sql.query("select legacy_nota_claim from kk_settings")).rows[0].legacy_nota_claim, false);
  const nm = h.page.getByLabel("Nota manual oleh kasir");
  assert.equal(await nm.isChecked(), true);
  await nm.uncheck();
  await h.page.getByText("Nota manual oleh kasir dimatikan").waitFor();
  assert.equal((await sql.query("select kasir_nota_manual from kk_settings")).rows[0].kasir_nota_manual, false);
  // pemilik 2 langkah tetap melihat tab Nota
  assert.deepEqual(await h.page.locator(".pil-kolam a").allTextContents(), ["Nota", "Voucher", "Posting", "Member", "Pelanggan"]);
  await h.page.locator("#tabs").getByRole("button", { name: "Menu" }).click();
  await h.page.getByRole("link", { name: /Booth foto/ }).waitFor();
  assert.equal(await h.page.getByRole("link", { name: /Booth foto/ }).getAttribute("href"), "../../booth/pemilik/");
  await h.page.getByRole("link", { name: /^Karyawan/ }).click();
  await h.page.getByText("Tambah karyawan", { exact: true }).click();   // isiannya dilipat, daftar karyawan tampil dulu
  await h.page.getByLabel("Email kasir").fill("budi@uji.id");
  await h.page.getByLabel("Nama", { exact: true }).fill("Budi");
  await h.page.getByLabel(/Nomor HP/).fill("0812 5550 1234");
  await h.page.getByRole("button", { name: "Simpan karyawan" }).click();
  await h.page.getByText("Karyawan disimpan.").waitFor();
  assert.equal((await sql.query("select phone from kk_staff where name = 'Budi'")).rows[0].phone, "6281255501234");
  await h.context.close();
}));

test("pemilik tanpa 2 langkah di admin: daftar TOTP lewat KoiMfa, lalu tab Nota terbuka", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update auth.users set email = 'bos@uji.id' where email = 'pemilik@uji.id'"); // bukan pemilik* = aal1 di server tiruan
  await sql.query("update kk_settings set kasir_nota_manual = false"); // sesudah masa transisi
  const h = await bukaHalaman(browser, server);
  const { context, page } = h;
  let terverifikasi = false;
  const json = (r, o) => r.fulfill({ contentType: "application/json", body: JSON.stringify(o) });
  await context.route("**/auth/v1/factors", (r) => json(r, { id: "f1", type: "totp", friendly_name: "x",
    totp: { qr_code: "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>", secret: "JBSWY3DPEHPK3PXP", uri: "otpauth://totp/x" } }));
  await context.route("**/auth/v1/factors/f1/challenge", (r) => json(r, { id: "c1", type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 }));
  await context.route("**/auth/v1/factors/f1/verify", async (r) => {
    const kode = JSON.parse(r.request().postData()).code;
    if (kode !== "123456") return r.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ code: 422, error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" }) });
    terverifikasi = true;
    const t = await fetch(`${server.url}/auth/v1/token?grant_type=password`, { method: "POST",
      headers: { "content-type": "application/json", "x-uji-aal2": "1" }, body: JSON.stringify({ email: "bos@uji.id", password: "rahasia1" }) });
    json(r, await t.json());
  });
  await context.route("**/auth/v1/token?grant_type=refresh_token", (r) =>
    r.continue({ headers: { ...r.request().headers(), ...(terverifikasi ? { "x-uji-aal2": "1" } : {}) } }));
  await buka(h, server, "/kolam/admin/");
  await masuk(page, "bos@uji.id");
  await page.getByRole("heading", { name: "Verifikasi 2 langkah" }).waitFor();
  // tanpa kode 2 langkah: di dalam Kolam belum ada Nota dan Pelanggan
  assert.deepEqual(await page.locator("#tabs > *").allTextContents(), ["Beranda", "Kolam", "Kasir", "Keuangan", "Menu"]);
  await page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();
  await page.locator(".pil-kolam").waitFor();
  assert.deepEqual(await page.locator(".pil-kolam a").allTextContents(), ["Voucher", "Posting", "Member"]);
  await page.locator("#tabs").getByRole("button", { name: "Beranda" }).click();
  await page.getByRole("button", { name: "Pasang verifikasi 2 langkah" }).click();
  await page.getByAltText("QR verifikasi 2 langkah").waitFor();
  assert.equal(await page.locator("#mfa-rahasia").innerText(), "JBSWY3DPEHPK3PXP");
  await page.getByLabel(/Kode 6 angka/).fill("000000");
  await page.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await page.getByText(/Kode salah/).waitFor();
  await page.getByLabel(/Kode 6 angka/).fill("123456");
  await page.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await page.locator(".bsl-utama").waitFor();
  // Beranda bisa muncul sedikit sebelum layar verifikasi digambar ulang: tunggu judulnya hilang.
  await page.getByRole("heading", { name: "Verifikasi 2 langkah" }).waitFor({ state: "detached", timeout: 5000 });
  await page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();
  await page.locator(".pil-kolam").getByRole("link", { name: "Nota" }).waitFor();
  await context.close();
}));

test("pemilik tanpa 2 langkah: gagal memeriksa faktor tidak mengulang terus, Coba lagi jalan", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update auth.users set email = 'bos@uji.id' where email = 'pemilik@uji.id'");
  const h = await bukaHalaman(browser, server);
  const { context, page } = h;
  let gagal = 0, panggilan = 0, aktif = false;
  await context.route("**/auth/v1/user", (r) => {
    if (!aktif) return r.continue();
    panggilan++;
    if (gagal < 1) { gagal++; return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "galat uji" }) }); }
    return r.continue();
  });
  await buka(h, server, "/kolam/admin/");
  aktif = true;
  await masuk(page, "bos@uji.id");
  const ulang = page.getByRole("button", { name: "Periksa verifikasi lagi" });
  await ulang.waitFor();
  await page.waitForTimeout(1500);
  assert.equal(panggilan, 1, "tidak mengulang sendiri");
  await ulang.click();
  await page.getByRole("button", { name: "Pasang verifikasi 2 langkah" }).waitFor();
  assert.equal(panggilan, 2);
  await context.close();
}));

test("kode dari link: jaringan putus -> daftar tunggu -> Cek lagi berhasil, dan tidak diklaim dua kali", () => lingkungan(async ({ server, browser, sql }) => {
  await buatNota(sql);
  const h = await bukaHalaman(browser, server);
  let putus = true;
  await h.context.route("**/rest/v1/rpc/kk_claim_code", (r) => { if (putus) { putus = false; return r.abort(); } return r.continue(); });
  await buka(h, server, `/kolam/?kode=${KODE}`);
  await daftarMember(h.page, "081234567890");
  await h.page.getByRole("heading", { name: "Belum bisa dipakai" }).waitFor();
  await h.page.getByText(KODE).waitFor();
  assert.equal((await sql.query("select count(*)::int n from kk_pulls")).rows[0].n, 0);
  await h.page.getByRole("button", { name: "Cek lagi" }).click();
  await h.page.getByRole("dialog", { name: "Hasil tarikan" }).waitFor();
  const n = (await sql.query("select count(*)::int n from kk_pulls")).rows[0].n;
  assert.equal(n, 2);
  await h.page.reload();
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  await h.page.waitForTimeout(1000);
  assert.equal((await sql.query("select count(*)::int n from kk_pulls")).rows[0].n, n, "tidak diklaim ulang");
  assert.equal(await h.page.getByRole("dialog").count(), 0);
  await h.context.close();
}));

test("klaim lama mati: tidak ada tautan dan baris tunggu bergaya nota disembunyikan", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("update kk_settings set legacy_nota_claim = false");
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/");
  await daftarMember(h.page, "081234567890");
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  await h.page.evaluate(() => localStorage.setItem("kolamkoi-v1-6281234567890", JSON.stringify({ wait: [{ nota: "NOTA-LAMA", total: 30000 }] })));
  await h.page.reload();
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  assert.equal(await h.page.getByRole("link", { name: /Punya nota lama/ }).count(), 0);
  assert.equal(await h.page.getByLabel("Nomor nota").count(), 0);
  assert.equal(await h.page.getByText("NOTA-LAMA").count(), 0);
  await h.context.close();
}));

test("admin: baris kk_settings tidak ada = sakelar klaim lama mati", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("delete from kk_settings");
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/admin/");
  await masuk(h.page, "pemilik@uji.id");
  await h.page.locator("#tabs").getByRole("button", { name: "Kolam" }).click();
  const lg = h.page.getByLabel("Klaim nota ESB");
  await lg.waitFor();
  assert.equal(await lg.isChecked(), false);
  await h.context.close();
}));

test("halaman salin SQL: kolam (bawaan) dan kasir (?f=kasir)", () => lingkungan(async ({ server, browser }) => {
  const fs = await import("node:fs");
  const akar = new URL("../../", import.meta.url);
  const h = await bukaHalaman(browser, server);
  for (const [jalur, berkas, nama] of [["/kolam/admin/sql.html", "kolam/setup.sql", "Kolam Koi"],
                                       ["/kolam/admin/sql.html?f=kasir", "kasir/setup.sql", "Kasir Koi"]]) {
    await buka(h, server, jalur);
    await h.page.getByRole("button", { name: `Salin semua SQL ${nama}` }).waitFor();
    assert.equal(await h.page.locator("#judul").innerText(), `Salin SQL ${nama}`);
    assert.equal(await h.page.locator("#t").inputValue(), fs.readFileSync(new URL(berkas, akar), "utf8"));
    assert.equal(await h.page.locator("nav a[aria-current]").innerText(), nama === "Kolam Koi" ? "1. Kolam Koi" : "2. Kasir Koi");
  }
  await h.context.close();
}));

test("riwayat tarikan per nota, lalu ganti PIN sendiri (PIN lama dicek)", () => lingkungan(async ({ server, browser, sql }) => {
  await buatNota(sql);
  const h = await bukaHalaman(browser, server);
  await buka(h, server, `/kolam/?kode=${KODE}`);
  await daftarMember(h.page, "081234567890");
  const dlg = h.page.getByRole("dialog", { name: "Hasil tarikan" });
  for (let i = 0; i < 2; i++) { // 2 tarikan dari Rp45.000
    await dlg.locator(".flip").click();
    if (i === 0) { // tanpa navigator.share (headless): gambar Story diunduh sebagai PNG
      const [unduh] = await Promise.all([h.page.waitForEvent("download"), dlg.getByRole("button", { name: "Bagikan ke Story" }).click()]);
      assert.match(unduh.suggestedFilename(), /^kolam-koi-.+\.png$/);
    }
    await dlg.locator("button.gold").click();
  }
  await h.page.locator('nav button[data-k="kolam"]').click();
  await h.page.getByRole("button", { name: "Lihat 50 tarikan terakhir" }).click();
  await h.page.locator("#hist").getByText("POS-UJI-1").waitFor();

  await h.page.locator('nav button[data-k="akun"]').click();
  // lokasi dari ../config.js + tombol minta hapus akun
  await h.page.getByRole("heading", { name: "Lokasi toko" }).waitFor();
  await h.page.getByRole("link", { name: "Buka di Google Maps" }).waitFor();
  const hapus = await h.page.getByRole("link", { name: "Minta hapus akun lewat WhatsApp" }).getAttribute("href");
  if (!/^https:\/\/wa\.me\/\d+\?text=.*HAPUS/.test(hapus)) throw new Error("link hapus akun salah: " + hapus);
  // gabung tanpa PIN -> buat PIN (opsional) -> lalu kartu berubah jadi Ganti PIN
  await h.page.getByLabel("PIN baru (6 angka)").fill("582947");
  await h.page.getByLabel("Ulangi PIN baru").fill("582947");
  await h.page.getByRole("button", { name: "Simpan PIN" }).click();
  await h.page.getByText("PIN tersimpan").waitFor();
  await h.page.getByLabel("PIN lama").fill("111222");
  await h.page.getByLabel("PIN baru (6 angka)").fill("693281");
  await h.page.getByLabel("Ulangi PIN baru").fill("693281");
  await h.page.getByRole("button", { name: "Ganti PIN" }).click();
  await h.page.getByText("PIN lama salah.").waitFor();

  await h.page.getByRole("button", { name: "Keluar" }).click();
  await pakaiNomor(h.page);
  await h.page.getByLabel("Nomor HP").fill("081234567890");
  await h.page.getByLabel("PIN 6 angka").fill("582947");
  await h.page.locator("#ab").click();
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  await h.context.close();
}));

test("mahjong 4: kode akses + pilihan room tidak hilang saat tombol ditekan", () => lingkungan(async ({ server, browser, sql }) => {
  await sql.query("insert into mj_codes(code, game) values ('MJ-C0B31B08', 'mahjong4')");
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/");
  await daftarMember(h.page, "081234567891");
  await h.page.locator('nav button[data-k="game"]').click();
  assert.equal(await h.page.getByRole("link", { name: /^Mahjong Koi/ }).getAttribute("href"), "mahjong/"); // dua kartu: main sendiri dan berempat
  assert.equal(await h.page.getByRole("link", { name: /^Mahjong 4 Pemain/ }).getAttribute("href"), "mahjong4/");
  await h.page.locator('nav button[data-k="foto"]').click();
  await h.page.getByRole("heading", { name: "Foto di iPadBooth" }).waitFor(); // booth di tab Foto
  await buka(h, server, "/kolam/mahjong4/");
  await h.page.locator("#kode").fill("mj-c0b31b08");
  await h.page.getByRole("button", { name: "Pakai kode" }).click();
  await h.page.locator("#toast").getByText("Kode diterima").waitFor();
  await h.page.locator("#tangan").selectOption("8");
  await h.page.locator("#faan").selectOption("1");
  await h.page.getByRole("button", { name: "Buat room" }).click();
  await h.page.getByRole("heading", { name: "Undang teman", exact: true }).waitFor();
  const { rows: [r] } = await sql.query("select max_hands, min_faan from mh_rooms");
  assert.deepEqual(r, { max_hands: 8, min_faan: 1 });
  await h.context.close();
}));

test("tab Tukar: tukar kartu + saldo jadi tiket iPadBooth (booth_buy_points), kode tampil besar", () => lingkungan(async ({ server, browser, sql }) => {
  // Booth berbayar, tukar poin aktif. Produk termurah dibuat 12 poin supaya "Pilih 12 R" pas.
  await sql.query("update pos_items set active = true where id = (select kasir_item_id from booth_settings)");
  await sql.query("update booth_settings set pay_enabled = true, pay_points = true, price_points = 30");
  await sql.query(`update booth_settings set variant_points = (select jsonb_object_agg(k, 12) from jsonb_object_keys(kasir_variants) k)`);
  const h = await bukaHalaman(browser, server);
  await buka(h, server, "/kolam/");
  await daftarMember(h.page, "081234567892");
  await h.page.getByRole("heading", { name: "Masukkan kode" }).waitFor();
  const { rows: [m] } = await sql.query("select user_id from kk_members where nickname = 'Rina'");
  await sql.query("insert into kk_inventory(member_id, card_id, qty) values ($1, 'kohaku', 14)", [m.user_id]);
  await sql.query("update kk_members set bank = 0 where user_id = $1", [m.user_id]);

  // Kartu di tab Foto mengarah ke tab Tukar.
  await h.page.reload();
  await h.page.locator('nav button[data-k="foto"]').click();
  await h.page.getByRole("button", { name: "Tukar poin jadi tiket" }).click();
  const bagian = h.page.locator("#booth-tukar");
  await bagian.getByRole("heading", { name: "Tiket iPadBooth" }).waitFor();
  const tombol = bagian.getByRole("button", { name: "Tukar jadi tiket" });
  assert.equal(await tombol.isDisabled(), true, "belum ada kartu dipilih");

  await h.page.getByRole("button", { name: "Pilih 12 R" }).click();
  await bagian.getByText(/Poin dipilih 12, cukup/).waitFor();
  await tombol.click();
  await bagian.getByRole("button", { name: "Ketuk lagi untuk yakin" }).click(); // konfirmasi dua ketuk
  const kode = bagian.locator(".kode-booth");
  await kode.waitFor();
  await bagian.getByText("Ketik kode ini di iPad booth.").first().waitFor();

  const { rows: [t] } = await sql.query("select code, method, status, points from booth_tickets where member_id = $1", [m.user_id]);
  assert.deepEqual({ method: t.method, status: t.status, points: t.points }, { method: "poin", status: "siap", points: 12 });
  assert.equal((await kode.first().textContent()).trim(), t.code);
  const { rows: [inv] } = await sql.query("select qty from kk_inventory where member_id = $1 and card_id = 'kohaku'", [m.user_id]);
  assert.equal(inv.qty, 2);

  // Tukar poin booth ditutup: keterangan jelas, tombol mati.
  await sql.query("update booth_settings set pay_points = false");
  await h.page.locator('nav button[data-k="tarik"]').click();
  await h.page.locator('nav button[data-k="tukar"]').click();
  await bagian.getByText("Tukar poin untuk booth sedang ditutup.").waitFor();
  assert.equal(await bagian.getByRole("button", { name: "Tukar jadi tiket" }).isDisabled(), true);
  await h.context.close();
}));
