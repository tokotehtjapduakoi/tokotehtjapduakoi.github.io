import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { ambilFoto as ambilFotoUji, bukaHalaman, buatFoto, chromium, isiKeranjang, jalankanServer, rpcSebagai, siapJual, siapkanDb } from "./bantu.mjs";

let db, server, browser, foto, sql;
before(async () => {
  db = await siapkanDb();
  server = await jalankanServer(db.conninfo);
  browser = await chromium.launch();
  sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  foto = buatFoto();
});
after(async () => {
  await sql?.end();
  await browser?.close();
  await server?.tutup();
  await db?.tutup();
});

const siap = (page, buka) => siapJual(page, buka, server);
const ambilFoto = (page) => ambilFotoUji(page, foto);

test("total dan Bayar terlihat di atas tab bawah tanpa menggulir", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page, 2);
  await page.evaluate(() => scrollTo(0, 0));
  const bayar = page.getByRole("button", { name: "Bayar", exact: true });
  const kena = await bayar.evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
  assert.equal(kena, true);
  await page.locator(".kaki", { hasText: "Total (2)" }).getByText("Rp30.000").waitFor();
  await context.close();
});

test("jual tunai lengkap", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page, 2);
  await page.getByText("Rp15.000 × 2 = Rp30.000").waitFor();
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "Tunai" }).click();
  await page.getByLabel("Uang diterima").fill("50000");
  await page.getByText("Kembalian Rp20.000").waitFor();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".kembali.besar", { hasText: "Kembalian Rp20.000" }).waitFor();
  assert.match(await page.locator(".selesai .kode").first().innerText(), /^K\d{6}-001$/);
  assert.equal(await page.locator(".qr svg").count(), 1);
  assert.equal(await page.getByRole("link", { name: "Kirim WA" }).count(), 0, "tidak ada tombol Kirim WA");
  assert.equal(await page.getByLabel(/Nomor HP pelanggan/).count(), 0);
  const n = await sql.query("select count(*)::int as n, sum(total)::int as total from pos_notas");
  assert.deepEqual(n.rows[0], { n: 1, total: 30000 });
  const o = await sql.query("select (metadata->>'size')::int as ukuran, name from storage.objects where bucket_id = 'bukti'");
  assert.equal(o.rowCount, 1);
  assert.ok(o.rows[0].ukuran > 1000 && o.rows[0].ukuran <= 40 * 1024, `ukuran foto ${o.rows[0].ukuran}`);
  assert.match(o.rows[0].name, /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/);
  // isi berkas yang disimpan server memang JPEG
  const lihat = await page.evaluate(async (nama) => {
    const t = await (await fetch("/__uji/berkas?path=" + encodeURIComponent("bukti/" + nama))).arrayBuffer();
    return Array.from(new Uint8Array(t).slice(0, 3));
  }, o.rows[0].name);
  assert.deepEqual(lihat, [0xff, 0xd8, 0xff]);
  await context.close();
});

test("lunas nonaktif tanpa foto", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  assert.equal(await page.getByRole("button", { name: "Lunas" }).isDisabled(), true);
  await ambilFoto(page);
  assert.equal(await page.getByRole("button", { name: "Lunas" }).isDisabled(), false);
  await context.close();
});

test("QR Selesai: nota online (rincian + tarik kartu koi) dan Kirim nota ke WA pelanggan", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page, 2);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".qr").waitFor();
  await page.getByText("Kak, scan QR-nya ya. Poinnya bisa ditukar minuman gratis.", { exact: false }).waitFor();
  const no = (await page.locator(".selesai .kode").first().innerText()).trim();
  assert.match(no, /^K\d{6}-\d{3}$/);
  const kode = (await page.locator("#kode-klaim").innerText()).trim();
  assert.match(kode, /^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
  assert.equal(await page.locator(".qr").getAttribute("data-link"), `https://koi.dkandco.id/nota/?kode=${kode}`);
  // Tahap 34: email diisi di Bayar; email otomatis mati (bawaan) = layar meminta pembeli scan QR. WA HP kasir tetap ada.
  await page.locator("#wa-status", { hasText: "Email otomatis sedang tidak jalan" }).waitFor();
  assert.ok((await page.locator("#kirim-wa").getAttribute("href")).startsWith("https://wa.me/?text="));
  await page.getByLabel(/No. WhatsApp pelanggan/).fill("0812-3456-7890");
  const wa = await page.locator("#kirim-wa").getAttribute("href");
  assert.ok(wa.startsWith("https://wa.me/6281234567890?text="), wa);
  assert.ok(decodeURIComponent(wa).includes("Total: *Rp30.000* (lunas)") && decodeURIComponent(wa).includes(`/nota/?kode=${kode}`), wa);
  // Halaman nota online (anon): rincian nota ini + tombol tarik kartu koi; kode salah = tidak ditemukan
  const p2 = await context.newPage();
  await p2.goto(`${server.url}/nota/?kode=${kode}`);
  await p2.getByRole("heading", { name: `Nota ${no}` }).waitFor();
  await p2.getByText("2× Teh Tarik 14 oz").waitFor();
  assert.equal(await p2.getByRole("link", { name: "Tarik kartu koi" }).getAttribute("href"), `../kolam/?kode=${kode}`);
  await p2.goto(`${server.url}/nota/?kode=AAAAA-BBBBB`);
  await p2.getByText("Notanya tidak ketemu").waitFor();
  const r = await sql.query("select bound_phone, expires_at - now() > interval '23 hours' as sehari from kk_receipts order by created_at desc limit 1");
  assert.deepEqual(r.rows[0], { bound_phone: null, sehari: true });
  const n = await sql.query("select customer_phone from pos_notas order by received_at desc limit 1");
  assert.equal(n.rows[0].customer_phone, null);
  await context.close();
});

test("Selesai: total Rp0 tanpa kode = tanpa QR nota online", async () => {
  const m = await sql.query(`insert into auth.users(email, raw_user_meta_data) values ('6281200000098@member.tjapduakoi.id', '{"phone":"6281200000098"}') returning id`);
  await sql.query("insert into kk_members(user_id, phone, nickname) values ($1, '6281200000098', 'Uji0') on conflict do nothing", [m.rows[0].id]);
  await sql.query("insert into kk_exchanges(member_id, kind, item, points, code) values ($1, 'hadiah', '1 minuman gratis', 30, 'TK-UJI00')", [m.rows[0].id]);
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await page.getByLabel("Voucher TK- (opsional)").fill("tk-uji00");
  await page.locator("#ringkas .total").getByText("Rp0").waitFor();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.getByText("Total Rp0: tidak ada kartu koi untuk nota ini.").waitFor();
  assert.equal(await page.locator(".qr").count(), 0);
  assert.equal(await page.locator("#kirim-wa").count(), 0);
  await context.close();
});

test("tidak ada tombol ubah setelah lunas", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").waitFor();
  const kontrol = await page.locator("#app").locator("button, a, input, select, textarea").evaluateAll((els) => els.map((e) => (e.textContent || e.id).trim()));
  assert.deepEqual(kontrol.sort(), ["Panduan", "Huruf besar", "Tanpa animasi", "Bunyi", "Tema: Auto", "Keluar", "Bagikan tautan nota", "Cetak nota", "Kirim lewat email", "Kirim nota ke WA", "Nota baru", "wa-pelanggan"].sort()); // enam pertama = isi tombol Lainnya di kepala (tidak mengubah nota). Booth pindah ke tab bawah (badge bukti QRIS iPadBooth di ikonnya)
  // Cetak nota (cara Print): isi nota 58 mm masuk ke jendela cetak, QR klaim ikut. window.print diganti supaya uji tidak membuka dialog.
  await page.evaluate(() => { localStorage.setItem("kasir.cetak", JSON.stringify({ mm: 58, cara: "browser" })); window.print = () => { window.__struk = [...document.querySelectorAll("#struk-cetak pre")].map((p) => p.textContent).join(String.fromCharCode(10)); window.__qr = !!document.querySelector("#struk-cetak img"); }; });
  await page.getByRole("button", { name: "Cetak nota" }).click();
  await page.waitForFunction(() => window.__struk);
  const struk = await page.evaluate(() => window.__struk);
  assert.ok(/Teh Tarik Tjap Dua Koi/.test(struk) && /TOTAL/.test(struk) && /QRIS/.test(struk), struk);
  assert.ok(struk.split(String.fromCharCode(10)).every((b) => b.length <= 32), "58 mm = 32 kolom");
  assert.equal(await page.evaluate(() => window.__qr), true, "QR klaim tercetak");
  // Printer Bluetooth tidak ada: pesan jelas, layar Lunas tetap, kasir bisa lanjut
  await page.evaluate(() => localStorage.setItem("kasir.cetak", JSON.stringify({ mm: 80, cara: "bt" })));
  await page.getByRole("button", { name: "Cetak nota" }).click();
  await page.getByText(/Nota tidak tercetak/).waitFor();
  assert.equal(await page.getByRole("button", { name: "Coba cetak lagi" }).isEnabled(), true, "bisa langsung dicoba lagi");
  await page.locator(".selesai").waitFor();
  // Nota baru: keranjang bersih, tidak ada sisa nota sebelumnya
  await page.getByRole("button", { name: "Nota baru" }).click();
  await page.getByText("Keranjang kosong").waitFor();
  await context.close();
});

test("harga berubah: menu dimuat ulang, total dihitung ulang", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await ambilFoto(page);
  await sql.query("update pos_variants set price = 16000 where name = '14 oz' and item_id = (select id from pos_items where name = 'Teh Tarik')");
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.getByText(/Harga menu berubah/).waitFor();
  // foto sudah terunggah: terkunci supaya percobaan ulang tidak menyimpan foto lain
  const kunci = page.getByRole("button", { name: "Foto terkunci" });
  assert.equal(await kunci.isDisabled(), true);
  await page.getByText(/tidak bisa diganti/).waitFor();
  assert.equal(await page.getByRole("button", { name: "Ganti foto bukti" }).count(), 0);
  await page.locator("#ringkas").getByText("Rp16.000").waitFor();
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").getByText("Rp16.000").waitFor();
  await context.close();
});

test("kode bentrok diulang otomatis dengan kode baru", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  const kode = [];
  await page.route("**/rest/v1/rpc/pos_checkout_kirim", async (route) => {
    kode.push(route.request().postDataJSON().p.code);
    if (kode.length === 1) return route.fulfill({ status: 400, contentType: "application/json",
      body: JSON.stringify({ message: "Kode bentrok, coba lagi" }) });
    return route.continue();
  });
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".qr svg").waitFor();
  assert.equal(kode.length, 2);
  assert.notEqual(kode[0], kode[1]);
  assert.equal((await page.locator("#kode-klaim").innerText()).replace("-", ""), kode[1]);
  await context.close();
});

// Jawaban hilang setelah tersimpan: lihat offline.spec.mjs "kirim ulang tidak dobel" (nota masuk antrean, dikirim ulang).

test("diskon persen yang tidak habis dibagi: total di layar = total server", async () => {
  await sql.query("update pos_variants set price = 17555 where item_id = (select id from pos_items where name = 'Milo Tarik')");
  const d = await rpcSebagai(server, "pemilik@uji.id", "pos_discount_save", { p: { name: "Teman 15", kind: "persen", value: 15 } });
  assert.ok(d);
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await page.getByRole("button", { name: "Milo Tarik" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /14 oz/ }).click();
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await page.getByLabel("Diskon (opsional)").selectOption({ label: "Teman 15 (15%)" });
  await page.locator("#ringkas .total").getByText("Rp14.922").waitFor(); // 17555 - floor(2633,25)
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai .total").getByText("Rp14.922").waitFor();
  const r = await sql.query("select total, discount_amt, server_total, price_mismatch from pos_notas order by received_at desc limit 1");
  assert.deepEqual(r.rows[0], { total: 14922, discount_amt: 2633, server_total: 14922, price_mismatch: false });
  await context.close();
});

test("voucher TK- pada baris qty 2: 1 porsi gratis, teks QR, voucher terpakai", async () => {
  const m = await sql.query(`insert into auth.users(email, raw_user_meta_data) values ('6281200000099@member.tjapduakoi.id', '{"phone":"6281200000099"}') returning id`);
  await sql.query("insert into kk_members(user_id, phone, nickname) values ($1, '6281200000099', 'Uji') on conflict do nothing", [m.rows[0].id]);
  await sql.query("insert into kk_exchanges(member_id, kind, item, points, code) values ($1, 'hadiah', '1 minuman gratis', 30, 'TK-UJI01')", [m.rows[0].id]);
  await sql.query("update pos_variants set price = 16000 where name = '14 oz' and item_id = (select id from pos_items where name = 'Teh Tarik')");
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page, 2);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await page.getByLabel("Voucher TK- (opsional)").fill("tk-uji01");
  await page.locator("#ringkas .total").getByText("Rp16.000").waitFor();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".qr").waitFor();
  const v = await sql.query("select used_at is not null as dipakai from kk_exchanges where code = 'TK-UJI01'");
  assert.equal(v.rows[0].dipakai, true);
  const n = await sql.query("select total, voucher_code from pos_notas order by received_at desc limit 1");
  assert.deepEqual(n.rows[0], { total: 16000, voucher_code: "TK-UJI01" });
  await context.close();
});

test("cetak nota di Bluefy tiruan: bawaan Bluetooth, printer dipilih saat ketukan masih aktif, data ESC/POS lewat 18f0/2af1", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await context.addInitScript(() => {
    // Bluefy: ada navigator.bluetooth, tidak ada Bagikan file
    try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch (e) {}
    window.__bt = { panggil: [], byte: [] };
    const tulis = { uuid: "2af1", properties: { writeWithoutResponse: true, write: true },
      writeValueWithoutResponse: async (p) => { window.__bt.byte.push(...new Uint8Array(p.buffer || p)); },
      writeValueWithResponse: async (p) => { window.__bt.byte.push(...new Uint8Array(p.buffer || p)); } };
    const srv = { getPrimaryService: async (s) => { if (s !== "000018f0-0000-1000-8000-00805f9b34fb") throw new Error("NotFound"); return { uuid: "18f0", getCharacteristic: async (c) => { if (c !== "00002af1-0000-1000-8000-00805f9b34fb") throw new Error("NotFound"); return tulis; } }; },
      getPrimaryServices: async () => [] };
    const alat = { id: "p1", name: "Printer001", addEventListener() {}, gatt: { connect: async () => srv } };
    Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: (o) => {
      // Bluefy asli menolak seketika (nilai 2) bila ada UUID berupa angka
      if (/(^|[\[,:])\d+([,\]}])/.test(JSON.stringify([o.optionalServices || [], (o.filters || []).map(f => f.services || [])]))) return Promise.reject(2);
      window.__bt.panggil.push({ aktif: navigator.userActivation ? navigator.userActivation.isActive : true, saring: !!o.filters });
      return Promise.resolve(alat); } } });
  });
  await siap(page, buka);
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  await ambilFoto(page);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").waitFor();
  await page.getByText(/Bluetooth/).first().waitFor(); // ringkasan printer: bawaan Bluetooth
  await page.getByRole("button", { name: "Cetak nota" }).click();
  for (let i = 0; i < 60 && (await page.evaluate(() => window.__bt.byte.length)) <= 500; i++) await page.waitForTimeout(250);
  const bt = await page.evaluate(() => ({ panggil: window.__bt.panggil, awal: window.__bt.byte.slice(0, 2) }));
  assert.deepEqual(bt.panggil, [{ aktif: true, saring: true }], "requestDevice sekali, saat ketukan masih aktif, dengan saringan");
  assert.deepEqual(bt.awal, [0x1b, 0x40]);
  assert.equal(await page.getByText(/Nota tidak tercetak/).count(), 0);
  await context.close();
});

test("Tahap 34: email wajib, WA cadangan, tanpa keduanya hanya dengan alasan yang tercatat", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  const keBayar = async () => {
    await isiKeranjang(page);
    await page.getByRole("button", { name: "Bayar", exact: true }).click();
    await page.getByRole("button", { name: "QRIS" }).click();
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Ambil foto bukti" }).click()]);
    await fc.setFiles(foto);
    await page.getByAltText("Pratinjau foto bukti").waitFor();
  };
  await keBayar();
  const lunas = page.getByRole("button", { name: "Lunas" });
  assert.ok(await lunas.isDisabled(), "tanpa email: Lunas mati");
  await page.getByLabel("Email pelanggan").fill("rina@gmail");
  await page.getByText("Email belum benar").waitFor();
  assert.ok(await lunas.isDisabled());
  await page.getByRole("button", { name: "WA", exact: true }).click();
  assert.ok(await lunas.isDisabled(), "jalur WA tanpa nomor: Lunas mati");
  await page.getByLabel("No. WhatsApp pelanggan").fill("0812");
  await page.getByText("Nomor WA belum benar").waitFor();
  await page.getByRole("button", { name: "Tidak bisa semuanya" }).click();
  assert.ok(await lunas.isDisabled(), "belum pilih alasan: Lunas mati");
  await page.getByRole("button", { name: "Lainnya" }).click();
  assert.ok(await lunas.isDisabled(), "Lainnya tanpa alasan singkat: Lunas mati");
  await page.getByLabel("Alasan singkat (wajib)").fill("HP mati");
  await lunas.click();
  await page.locator("#wa-status", { hasText: "Tanpa email/WA (Lainnya), sudah tercatat" }).waitFor();
  const no = (await page.locator(".selesai .kode").first().innerText()).trim();
  const { rows } = await sql.query("select l.alasan, l.catatan from pos_nota_lewat l join pos_notas n on n.id = l.nota_id where n.no = $1", [no]);
  assert.deepEqual(rows, [{ alasan: "lainnya", catatan: "HP mati" }]);
  // email otomatis menyala: nota email masuk antrean, layar Lunas menyebutnya
  await sql.query("update pos_settings set email_auto = true where id = 1");
  await page.getByRole("button", { name: "Nota baru" }).click();
  await keBayar();
  await page.getByLabel("Email pelanggan").fill("  Rina@Gmail.com ");
  await lunas.click();
  await page.locator("#wa-status", { hasText: "Nota dikirim otomatis ke email pelanggan" }).waitFor();
  const q = await sql.query("select email, email_samar, status from pos_email_queue order by id desc limit 1");
  assert.deepEqual(q.rows, [{ email: "rina@gmail.com", email_samar: "r***@gmail.com", status: "antre" }]);
  await sql.query("update pos_settings set email_auto = false where id = 1");
  // Scan saja: satu ketukan, Lunas langsung bisa, tercatat sebagai pilihan pembeli (bukan "menolak")
  await page.getByRole("button", { name: "Nota baru" }).click();
  await keBayar();
  assert.deepEqual(await page.getByRole("group", { name: "Cara kirim nota" }).getByRole("button").allTextContents(), ["Email", "Scan saja", "WA"]); // email ditawarkan lebih dulu (pemilik 31 Des 2026)
  await page.getByRole("button", { name: "Scan saja" }).click();
  await lunas.click();
  await page.locator("#wa-status", { hasText: "Minta pembeli scan QR di atas" }).waitFor();
  const sc = await sql.query("select alasan, catatan from pos_nota_lewat order by at desc limit 1");
  assert.deepEqual(sc.rows, [{ alasan: "lainnya", catatan: "Scan QR sendiri" }]);
  await context.close();
});

test("Isi email cepat: akhiran sekali ketuk, tebakan salah ketik hanya saran", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siap(page, buka);
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS" }).click();
  const em = page.getByLabel("Email pelanggan");
  await em.fill("rina.putri");
  await page.getByRole("button", { name: "@gmail.com" }).click();
  assert.equal(await em.inputValue(), "rina.putri@gmail.com");
  assert.equal(await page.locator("#email-bantu button[data-akhir]").count(), 0, "domain lengkap: tombol akhiran hilang");
  assert.equal(await page.evaluate(() => document.activeElement.id), "email-bayar", "fokus kembali ke kolom");
  await em.fill("rina.putri@gmial.com");
  await page.getByText("Maksudnya rina.putri@gmail.com?").waitFor();
  assert.equal(await em.inputValue(), "rina.putri@gmial.com", "tidak diganti diam-diam");
  await page.getByRole("button", { name: "Ya, ganti" }).click();
  assert.equal(await em.inputValue(), "rina.putri@gmail.com");
  await em.fill("budi@proton.me");
  assert.equal(await page.locator("#email-bantu .tebak").count(), 0);
  await em.fill("budi@gmail.co");
  await page.getByRole("button", { name: "Sudah benar" }).click();
  assert.equal(await page.locator("#email-bantu .tebak").count(), 0, "tebakan ditutup");
  assert.equal(await em.inputValue(), "budi@gmail.co");
  await context.close();
});
