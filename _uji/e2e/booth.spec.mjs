// iPadBooth e2e: kiosk (kamera palsu Chromium) → unggah → QR → halaman memori → kedaluwarsa → pemilik.
import assert from "node:assert/strict";
import pg from "pg";
import { after, before, test } from "node:test";
import { chromium, jalankanServer, masuk, rpcSebagai, siapkanDb, tungguHalaman } from "./bantu.mjs";

let db, server, browser, sql;
before(async () => {
  db = await siapkanDb();
  server = await jalankanServer(db.conninfo);
  sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
});
after(async () => {
  await browser?.close();
  await sql?.end();
  await server?.tutup();
  await db?.tutup();
});

// Galat diberi nama langkah + keadaan layar kiosk supaya anotasi CI langsung menunjuk penyebabnya.
async function langkah(page, nama, fn) {
  try { return await fn(); } catch (e) {
    const s = await page.evaluate(() => { const S = window.BoothApp && window.BoothApp.S;
      return S ? { layar: S.screen, galat: S.galat } : null; }).catch(() => null);
    throw new Error(`LANGKAH GAGAL [${nama}] ${JSON.stringify(s)} :: ${e.message.split("\n")[0]}`);
  }
}

async function konteks() {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, permissions: ["camera"] });
  await context.route(/^https:\/\/fonts\./, (r) => r.abort());
  await context.route(/\/booth\/config\.js(\?.*)?$/, (r) => r.fulfill({
    contentType: "application/javascript",
    body: `window.BOOTH_CONFIG=${JSON.stringify({ supabaseUrl: server.url, supabaseKey: "uji-anon", memoriUrl: server.url + "/booth/m/" })};`,
  }));
  const page = await context.newPage();
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  return { context, page, galat };
}

test("kiosk: kru masuk, iPad disetujui, pelanggan foto struk, QR membuka kenangan", { timeout: 120000 }, async () => {
  const { context, page, galat } = await konteks();
  await page.goto(server.url + "/booth/");
  await langkah(page, "masuk", async () => {
    await masuk(page, "ocha@uji.id");
    await page.getByText("Menunggu persetujuan pemilik").waitFor({ timeout: 15000 });
  });
  const device = await page.evaluate(() => localStorage.getItem("booth.device"));
  assert.match(device, /^[0-9a-f]{32}$/);
  await rpcSebagai(server, "pemilik@uji.id", "booth_device_decide", { p_device: device, p_approve: true });
  await page.getByRole("button", { name: "Cek lagi" }).click();

  await langkah(page, "sambut-bentuk-frame", async () => {
    await page.getByRole("button", { name: "Sentuh untuk mulai" }).click({ timeout: 10000 });
    const lanjut = page.getByRole("button", { name: "Lanjut" });
    assert.equal(await lanjut.isDisabled(), true); // persetujuan wajib
    await page.locator("#ok").check();
    await lanjut.click();
    await page.getByRole("button", { name: "Memanjang ke bawah" }).click({ timeout: 10000 });
    await page.locator('[data-jepret="2"]').click();
    assert.equal(await page.getByRole("button", { name: "Strip 2 Foto" }).count(), 0); // gaya lama dihapus (pemilik 23 Des)
    await page.getByRole("button", { name: /Papan Kopitiam/ }).click({ timeout: 10000 });
    await page.getByRole("button", { name: "Pakai yang ini" }).click();
  });
  await langkah(page, "kamera", async () => {
    await page.getByRole("button", { name: "Ambil foto" }).click({ timeout: 15000 });
    // Sesudah tiap jepretan: Ulang / Udah puas (pemilik 23 Des). Foto 1 diulang sekali dulu.
    await page.getByRole("button", { name: "Ulang", exact: true }).click({ timeout: 20000 });
    await page.getByRole("button", { name: "Ulang", exact: true }).waitFor({ state: "detached" });
    for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: "Udah puas" }).click({ timeout: 20000 }); } // isi 2 = jepret 4, lalu pilih
    await page.locator('[data-calon="0"]').click({ timeout: 20000 }); await page.locator('[data-calon="2"]').click();
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByRole("heading", { name: "Cek hasilnya" }).waitFor({ timeout: 30000 });
  });
  await langkah(page, "kembali saat mengulang: foto lama tetap ada", async () => {
    await page.getByRole("button", { name: "Foto ulang semua" }).click();
    await page.getByRole("button", { name: "Ambil foto" }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Kembali" }).click();
    await page.getByRole("heading", { name: "Cek hasilnya" }).waitFor();
    assert.equal(await page.locator("[data-ulang]").count(), 2);
    await page.getByRole("button", { name: "Keluar" }).click();
    await page.getByRole("button", { name: "Tidak jadi" }).click();
  });
  await langkah(page, "simpan", async () => {
    await page.getByText("Tambah tulisan & tanggal").click();
    await page.getByLabel("Tulisan di foto (boleh kosong)").fill("Uji Booth");
    await page.getByRole("button", { name: "Lanjut menghias" }).click();
    assert.equal(await page.locator("[data-filter]").count(), 5); // Asli, Hitam putih, Hangat, Dingin, Film (pemilik 29 Des)
    await page.getByRole("radio", { name: "Hitam putih" }).click();
    await page.locator("[data-stiker]").first().click();
    await page.getByRole("button", { name: "Jadikan kenangan" }).click();
    await page.getByRole("heading", { name: "Kenangan kalian siap" }).waitFor({ timeout: 100000 });
  });
  await page.locator("#qr svg").waitFor({ timeout: 60000 }); // foto dikirim di belakang layar hasil, QR menyusul
  assert.equal(await page.locator("#qr svg").count(), 1);
  const { token, motion, ukuran } = await page.evaluate(() => { const S = window.BoothApp.S;
    return { token: S.hasil.token, motion: !!S.motion, ukuran: [S.cv.width, S.cv.height] }; });
  assert.match(token, /^[0-9a-f]{32}$/);

  const { rows: [m] } = await sql.query("select photo_path, motion_path, layout from booth_memories");
  assert.equal(m.layout, "receipt");
  assert.equal(Boolean(m.motion_path), motion);
  const f = await fetch(`${server.url}/__uji/berkas?path=${encodeURIComponent("booth/" + m.photo_path)}`);
  const b = Buffer.from(await f.arrayBuffer());
  assert.equal(f.headers.get("content-type"), "image/jpeg");
  assert.equal(b[0], 0xff); assert.equal(b[1], 0xd8);
  const { rows: [s] } = await sql.query("select status, shots from booth_sessions");
  assert.deepEqual(s, { status: "done", shots: 1 });

  // Halaman QR di HP pelanggan (tanpa login)
  // Halaman QR memilih bahasa dari HP (navigator.language); HP uji berbahasa Indonesia.
  const hp = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "id-ID" });
  await hp.route(/^https:\/\/fonts\./, (r) => r.abort());
  await hp.route(/\/booth\/config\.js(\?.*)?$/, (r) => r.fulfill({ contentType: "application/javascript",
    body: `window.BOOTH_CONFIG=${JSON.stringify({ supabaseUrl: server.url, supabaseKey: "uji-anon" })};` }));
  // Sinyal putus sekali saat memuat foto: halaman harus mencoba lagi sendiri.
  let putus = true;
  await hp.route(/photo\.jpg/, (r) => { if (putus && r.request().resourceType() === "image") { putus = false; return r.abort(); } return r.continue(); });
  const p2 = await hp.newPage();
  await p2.goto(server.url + "/booth/m/#" + token);
  await langkah(p2, "halaman-qr", async () => {
    await p2.getByRole("link", { name: "Unduh foto" }).waitFor({ timeout: 15000 });
    await tungguHalaman(p2, () => document.getElementById("img").naturalWidth > 0);
  });
  assert.deepEqual(await p2.evaluate(() => [document.getElementById("img").naturalWidth, document.getElementById("img").naturalHeight]), ukuran);
  assert.equal(putus, false);
  if (motion) await p2.locator("video").waitFor();

  await sql.query("update booth_memories set expires_at = now() - interval '1 minute'");
  await p2.reload();
  await p2.getByText("Kenangan ini sudah kedaluwarsa").waitFor();
  await p2.goto(server.url + "/booth/m/#bukan-token");
  await p2.getByText("Kenangan tidak ditemukan").waitFor();
  await hp.close();

  // Selesai -> kembali ke layar sambut, kamera dilepas
  await page.getByRole("button", { name: /Selesai/ }).click();
  await page.getByText("Sentuh untuk mulai").waitFor();
  assert.deepEqual(galat, []);
  await context.close();
});

test("pemilik: ringkasan, tema, perangkat; kru biasa ditolak", { timeout: 60000 }, async () => {
  const { context, page, galat } = await konteks();
  await page.goto(server.url + "/booth/pemilik/");
  await masuk(page, "budi@uji.id");
  await page.getByRole("heading", { name: "Khusus pemilik" }).waitFor();
  await page.getByRole("button", { name: "Keluar" }).click();
  await masuk(page, "pemilik@uji.id");
  await page.getByRole("heading", { name: "Ringkasan" }).waitFor();
  await page.getByRole("button", { name: /^Tema bingkai/ }).click();
  await page.getByText("Koi Klasik").waitFor();
  await page.getByRole("button", { name: "+ Tema baru" }).click();
  await page.getByLabel("Kode (huruf kecil, minus)").fill("natal-uji");
  await page.getByLabel("Nama", { exact: true }).fill("Natal Uji");
  await page.getByLabel("Kategori").selectOption("seasonal");
  assert.equal(await page.locator("#pv canvas").count(), 3); // pratinjau pemilik
  await page.getByRole("button", { name: "Simpan tema" }).click();
  await page.locator("#toast").getByText("Tema tersimpan").waitFor();
  const { rows: [t] } = await sql.query("select category, active from booth_themes where id = 'natal-uji'");
  assert.deepEqual(t, { category: "seasonal", active: true });
  // Panah kembali: daftar tema → menu, tidak keluar dari halaman
  while (await page.locator("#balik").count()) { const j = await page.locator("h1").innerText(); await page.locator("#balik").click(); await page.waitForTimeout(150); if (!/pemilik booth/i.test(await page.locator("h1").innerText())) assert.match(j, /tema/i); }
  await page.getByRole("button", { name: /^Perangkat iPad/ }).click();
  await page.getByText(/iPadBooth/).first().waitFor();
  await page.goBack();
  await page.getByRole("button", { name: /^Harga dan pengaturan/ }).click();
  await page.locator("[data-lipat=layar] > summary").click();
  await page.getByLabel("Simpan hasil (hari)").fill("7");
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
  await page.locator("#toast").getByText("Pengaturan tersimpan").waitFor();
  assert.equal((await sql.query("select retention_days from booth_settings")).rows[0].retention_days, 7);
  assert.deepEqual(galat, []);
  await context.close();
});

// Persetujuan masuk (kasir/masuk-acc.sql) memakai pos_masuk yang asli, bukan tiruan.
test("booth: karyawan menunggu disetujui, terbuka sendiri, tertutup lagi saat dikeluarkan", { timeout: 90000 }, async () => {
  await sql.query("update pos_masuk_setelan set nyala = true");
  const { context, page, galat } = await konteks();
  const daftar = async () => (await sql.query("select id, setuju, akhir from pos_masuk order by diminta desc limit 1")).rows[0];
  try {
    await page.goto(server.url + "/booth/");
    await langkah(page, "tunggu", async () => { await masuk(page, "ocha@uji.id"); await page.getByText("Tunggu pemilik menyetujui").waitFor({ timeout: 15000 }); });
    const device = await page.evaluate(() => localStorage.getItem("booth.device"));
    await rpcSebagai(server, "pemilik@uji.id", "pos_masuk_putus", { p_id: (await daftar()).id, p_ok: true });
    await langkah(page, "terbuka sendiri", () => page.getByText("Menunggu persetujuan pemilik").waitFor({ timeout: 20000 })); // iPad baru: izin orang dan izin alat terpisah
    await rpcSebagai(server, "pemilik@uji.id", "booth_device_decide", { p_device: device, p_approve: true });
    await page.getByRole("button", { name: "Cek lagi" }).click();
    await langkah(page, "sambut", () => page.getByRole("button", { name: "Sentuh untuk mulai" }).waitFor({ timeout: 10000 }));
    await rpcSebagai(server, "pemilik@uji.id", "pos_masuk_keluarkan", { p_id: (await daftar()).id });
    await page.reload();
    await langkah(page, "tertutup lagi", () => page.locator("#izin-lagi, #izin-cek").first().waitFor({ timeout: 15000 }));
    assert.deepEqual(galat, []);
  } finally { await sql.query("update pos_masuk_setelan set nyala = false; delete from pos_masuk"); await context.close(); }
});
