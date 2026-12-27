// E2E pesanan online (wajib bayar QRIS dulu): pelanggan (/menu/) pesan -> QRIS + total -> "Saya sudah bayar"
// -> kasir (kartu, bunyi hanya yang sudah bayar, Terima dengan QRIS terkunci, Tolak + alasan) -> status di HP pelanggan.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { ambilFoto, bukaHalaman, buatFoto, chromium, jalankanServer, siapJual, siapkanDb } from "./bantu.mjs";

let db, server, browser, sql, foto;
before(async () => {
  db = await siapkanDb(); server = await jalankanServer(db.conninfo); browser = await chromium.launch();
  sql = new pg.Client({ connectionString: db.conninfo }); await sql.connect(); foto = buatFoto();
  // Teh Tarik memakai pilihan (gula/es/extra); Milo Tarik stok habis (bahan tercatat < 1 porsi).
  await sql.query("update pos_items set has_options = true where name = 'Teh Tarik'");
  await sql.query(`with g as (insert into pos_ingredients(name, unit) values ('Bubuk Milo uji', 'g') returning id),
    r as (insert into pos_recipes select v.id, g.id, 30 from g, pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Milo Tarik')
    insert into pos_stock_moves(ingredient_id, kind, qty) select id, 'masuk', 10 from g`);
});
after(async () => { await sql?.end(); await browser?.close(); await server?.tutup(); await db?.tutup(); });

const XSS = `<img src=x onerror="window.__xss=1">`;
// PNG 1x1 pengganti gambar QRIS toko (gambar asli belum ada di repo).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function bukaMenu(qris = true) {
  const h = await bukaHalaman(browser, server);
  await h.context.route(/\/menu\/qris\.(png|jpg)(\?.*)?$/, (r) => qris && /png/.test(r.request().url())
    ? r.fulfill({ contentType: "image/png", body: PNG }) : r.fulfill({ status: 404, body: "" }));
  await h.page.goto(server.url + "/menu/");
  if (qris) await h.page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).waitFor();
  return h;
}

async function pesanTeh(page, nama, opsi = [], ukuran = "14 oz") {
  await page.getByRole("button", { name: `Tambah Teh Tarik ${ukuran}` }).click();
  for (const o of opsi) await page.getByRole("button", { name: o }).click();
  await page.getByRole("button", { name: /^Masukkan/ }).click();
  await page.getByLabel("Nama pemesan").fill(nama);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  const kartu = page.locator(".kartu-pesanan").first();
  await kartu.getByText("Menunggu bayar").waitFor();
  const kode = await kartu.locator(".kode").innerText();
  assert.match(kode, /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/);
  return kode;
}

// Ketuk "Sudah bayar, kirim bukti ke WA": WhatsApp toko dibuka (dicegat, tidak benar-benar ke wa.me), lalu kembali ke menu.
async function bayarKirim(h, kode, nama, total) {
  await h.context.route(/^https:\/\/wa\.me\//, (r) => r.fulfill({ contentType: "text/html", body: "<p>WA tiruan</p>" }));
  const tombol = h.page.getByRole("button", { name: "Sudah bayar, kirim bukti ke WA" });
  await tombol.click();
  await h.page.waitForURL(/^https:\/\/wa\.me\//).catch(async (e) => {
    const galat = await h.page.locator(".kartu-pesanan .galat").allInnerTexts().catch(() => []);
    throw new Error(`WA tidak terbuka; galat di kartu: ${JSON.stringify(galat)} (${e.message.split("\n")[0]})`);
  });
  const u = new URL(h.page.url());
  assert.equal(u.origin + u.pathname, "https://wa.me/6285609299888");
  assert.equal(u.searchParams.get("text"), `Bukti bayar pesanan ${kode} a.n. ${nama}, total ${total}, (lampirkan screenshot bukti bayar)`);
  await h.page.goBack();
  await h.page.getByText("Sudah bayar · menunggu dicek kasir").waitFor();
  const ulang = await h.page.getByRole("link", { name: "Kirim ulang bukti ke WA" }).getAttribute("href");
  assert.equal(ulang, u.href);
}

const anon = (f, b) => fetch(server.url + "/rest/v1/rpc/" + f,
  { method: "POST", headers: { apikey: "uji-anon", "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());

test("tanpa gambar QRIS: pesan online mati, menu tetap tampil", async () => {
  const { context, page } = await bukaMenu(false);
  await page.getByText("Pesan online belum tersedia").waitFor();
  await page.getByText("Teh Tarik").first().waitFor();
  assert.equal(await page.getByRole("button", { name: /^Tambah / }).count(), 0);
  assert.equal(await page.locator("#bar").isHidden(), true);
  await context.close();
});

let A, B, C, kodeA, kodeB, kodeC;
test("pelanggan A: tanpa meja & catatan, nama wajib, habis, offline, QRIS + total, WA bukti, belum bayar", async () => {
  A = await bukaMenu();
  const { context, page } = A;
  assert.equal(await page.getByLabel("Nomor meja").count(), 0, "kolom meja sudah dihapus");
  await page.getByLabel("Milo Tarik 14 oz habis").waitFor();
  assert.equal(await page.getByRole("button", { name: "Tambah Milo Tarik 14 oz" }).count(), 0);
  await page.getByRole("button", { name: "Tambah Teh Tarik 14 oz" }).click();
  assert.equal(await page.getByLabel(/Catatan/).count(), 0, "catatan pelanggan dimatikan");
  await page.getByRole("button", { name: "Less sugar" }).click();
  await page.getByRole("button", { name: "Tanpa gula" }).click();            // satu per grup
  assert.equal(await page.getByRole("button", { name: "Less sugar" }).getAttribute("aria-pressed"), "false");
  await page.getByRole("button", { name: "Extra shot +Rp3.000" }).click();
  await page.getByRole("button", { name: "Masukkan · Rp18.000" }).click();
  await page.getByRole("button", { name: /Kirim pesanan \(1 item · Rp18\.000\)/ }).click();
  await page.getByText("Isi nama 2 sampai 30 huruf.").waitFor();
  await page.getByLabel("Nama pemesan").fill(XSS);
  await context.setOffline(true);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  await page.locator("#pesan", { hasText: "Tidak ada internet, coba lagi" }).waitFor();
  assert.equal(await page.getByRole("button", { name: /Kirim pesanan/ }).isEnabled(), true);
  await context.setOffline(false);
  await page.getByRole("button", { name: /Kirim pesanan/ }).click();
  const kartu = page.locator(".kartu-pesanan").first();
  await kartu.getByText("Menunggu bayar").waitFor();
  kodeA = await kartu.locator(".kode").innerText();
  await kartu.getByAltText("QRIS Tjap Dua Koi").waitFor();
  assert.ok((await kartu.locator(".qris").innerText()).includes("tepat Rp18.000"));
  await kartu.getByText("Kirim ke WA toko").waitFor();
  await kartu.getByLabel("Penjelasan cara bayar").click(); // "?" = penjelasan panjang
  await kartu.getByText("Lampirkan screenshot bukti bayar, lalu Kirim.").waitFor();
  assert.match(await kartu.locator(".hitung").innerText(), /^1[45]:\d\d$/, "hitung mundur 15 menit");
  await kartu.getByRole("button", { name: "Sudah bayar, kirim bukti ke WA" }).waitFor();
  assert.equal(await kartu.getByRole("link", { name: /WA/ }).count(), 0, "tidak ada tombol WA lain di alur normal");
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  const r = await sql.query("select name, lines, est_total, paid_claimed_at from pos_preorders");
  assert.equal(r.rowCount, 1);
  assert.equal(r.rows[0].name, XSS.slice(0, 30));
  assert.equal(r.rows[0].est_total, 18000);
  assert.equal(r.rows[0].paid_claimed_at, null);
  assert.equal(JSON.stringify(r.rows[0].lines).includes("note"), false);
});

test("pelanggan B & C: Saya sudah bayar -> menunggu dicek kasir; beberapa pesanan tersimpan di HP", async () => {
  B = await bukaMenu();
  kodeB = await pesanTeh(B.page, "Rina", ["Less ice"]);
  // Bug nyata 23 Des: cekStatus (tiap 10 dtk) menggambar ulang kartu walau status sama, sehingga ketukan yang jatuh
  // tepat saat itu hilang. Tombol yang sama harus tetap terpasang melewati satu putaran cek status.
  const tb = await B.page.getByRole("button", { name: "Sudah bayar, kirim bukti ke WA" }).elementHandle();
  await B.page.waitForTimeout(11500);
  assert.equal(await tb.evaluate((el) => el.isConnected), true, "tombol WA tidak diganti saat status tidak berubah");
  await bayarKirim(B, kodeB, "Rina", "Rp15.000");
  assert.equal(await B.page.getByAltText("QRIS Tjap Dua Koi").count(), 0);
  C = await bukaMenu();
  kodeC = await pesanTeh(C.page, "Iseng");
  await bayarKirim(C, kodeC, "Iseng", "Rp15.000");
  await pesanTeh(C.page, "Iseng", [], "22 oz");                             // pesanan kedua dari HP yang sama
  assert.equal(await C.page.locator(".kartu-pesanan").count(), 2);
  await C.page.reload();
  await C.page.locator(".kartu-pesanan").nth(1).waitFor();                 // tersimpan setelah muat ulang
});

test("kasir: yang sudah bayar di atas + bunyi/badge, yang belum samar; Tolak; Terima mengunci QRIS", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server);
  await page.locator("#pesanan-meja").waitFor({ timeout: 15000 });
  await page.getByText("Pesanan online (2 sudah bayar · 2 menunggu bayar)").waitFor();
  assert.equal(await page.locator("#pesanan-meja img").count(), 0, "tidak ada <img> tersisip");
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  const kode = await page.locator(".po-kode").allInnerTexts();
  assert.deepEqual(kode.slice(0, 2).sort(), [kodeB, kodeC].sort(), "yang sudah bayar di atas");
  const kartuA = page.locator(".po", { hasText: kodeA });
  assert.equal(await kartuA.getAttribute("class"), "po samar");
  await kartuA.getByText("menunggu bayar").waitFor();
  assert.equal(await kartuA.getByRole("button", { name: "Terima" }).count(), 0);
  await page.locator('#tab [data-tab="jual"] .badge', { hasText: "2" }).waitFor();
  const banner = await page.locator(".po-baru").innerText();
  assert.ok(banner.includes(kodeB) && banner.includes(kodeC) && !banner.includes(kodeA), "bunyi/banner hanya yang sudah bayar");
  const izin = await page.evaluate(() => Notification.permission);
  assert.equal(await page.getByRole("button", { name: "Aktifkan notifikasi" }).count(), izin === "default" ? 1 : 0);
  await page.getByRole("button", { name: "Suara nyala" }).click();
  await page.getByRole("button", { name: "Suara mati" }).waitFor();
  const kartuB = page.locator(".po", { hasText: kodeB });
  await kartuB.getByText("QRIS — cocokkan dengan bunyi speaker / akun merchant").waitFor();
  await kartuB.getByText(/Total Rp15\.000/).waitFor();

  // Tolak C (dua ketuk + alasan)
  const kartuC = page.locator(".po", { hasText: kodeC });
  await kartuC.getByRole("button", { name: "Tolak" }).click();
  await kartuC.getByRole("button", { name: "Menu habis — uang dikembalikan" }).waitFor();
  await kartuC.getByRole("button", { name: "Pembayaran tidak ditemukan" }).click();
  await page.getByText("Pesanan online (1 sudah bayar · 2 menunggu bayar)").waitFor();
  const a = await sql.query("select action, new->>'reason' as r from pos_audit where tbl = 'pos_preorders'");
  assert.deepEqual(a.rows, [{ action: "tolak", r: "tidak_dibayar" }]);

  // Pesanan baru dibayar saat kasir di layar Jual: tampil <= ~8 detik + banner
  const { rows: [{ id: vid }] } = await sql.query("select v.id from pos_variants v join pos_items i on i.id = v.item_id where i.name = 'Teh Tarik' and v.name = '22 oz'");
  const hp = "hpDewiDDDDDDDDDDDDDDDDDD";
  const d = await anon("pos_preorder_create", { p_lines: [{ variant_id: vid, qty: 1 }], p_name: "Dewi", p_device: hp, p_client_id: crypto.randomUUID() });
  const t0 = Date.now();
  await anon("pos_preorder_paid", { p_code: d.code, p_device: hp });
  await page.locator(".po-baru", { hasText: "Dewi" }).waitFor({ timeout: 12000 });
  console.log("DETIK_SAMPAI_TAMPIL", ((Date.now() - t0) / 1000).toFixed(1));
  assert.ok(Date.now() - t0 < 11000);

  // Terima B: pilihan ikut, metode QRIS terkunci, foto wajib, Lunas
  await kartuB.getByRole("button", { name: "Terima" }).click();
  await page.getByText("Rp15.000 × 1 = Rp15.000").waitFor();
  await page.getByText("Less ice").waitFor();
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "QRIS" }).getAttribute("aria-pressed"), "true");
  assert.equal(await page.getByRole("button", { name: "Tunai" }).isDisabled(), true);
  await page.getByText(`Pesanan online ${kodeB}: pastikan uang QRIS sudah masuk sebelum Lunas`).waitFor();
  assert.equal(await page.locator("#nama-gelas").inputValue(), "Rina");
  assert.equal(await page.getByRole("button", { name: "Lunas" }).isDisabled(), true, "foto bukti tetap wajib");
  await ambilFoto(page, foto);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").waitFor();
  const n = await sql.query(`select m.kind, l.options from pos_notas n join pos_pay_methods m on m.id = n.method_id
    join pos_nota_lines l on l.nota_id = n.id where n.status = 'lunas'`);
  assert.deepEqual(n.rows, [{ kind: "qris", options: "Less ice" }]);

  // Nota berikutnya: kunci QRIS tidak terbawa
  await page.getByRole("button", { name: "Nota baru" }).click();
  // Terima Dewi lalu kosongkan keranjang: kunci QRIS ikut lepas
  await page.locator(".po", { hasText: d.code }).getByRole("button", { name: "Terima" }).click();
  await page.getByText("Rp22.000 × 1 = Rp22.000").waitFor();
  await page.getByRole("button", { name: "Hapus" }).click();
  await page.getByRole("button", { name: "Teh Tarik" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /14 oz/ }).click();
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Tunai" }).isDisabled(), false);
  assert.equal(await page.getByRole("button", { name: "QRIS" }).getAttribute("aria-pressed"), "false");
  assert.equal(await page.getByText(/Pesanan online .*pastikan uang QRIS sudah masuk/).count(), 0);

  // Dewi sudah diterima tapi belum lunas -> bagian "Diterima tapi belum lunas" -> Muat lagi (QRIS terkunci lagi) -> Lunas
  await page.getByRole("button", { name: "← Keranjang" }).click();
  const gantung = page.locator("#pesanan-gantung");
  await gantung.getByText("Dewi").waitFor({ timeout: 15000 });
  await gantung.getByText("Diterima tapi belum lunas (1)").waitFor();
  await gantung.getByRole("button", { name: "Muat lagi" }).click();
  await page.getByText("Rp22.000 × 1 = Rp22.000").waitFor();
  assert.equal(await page.locator("#pesanan-gantung").count(), 0, "yang sedang di keranjang tidak tampil di bagian itu");
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "QRIS" }).getAttribute("aria-pressed"), "true");
  assert.equal(await page.getByRole("button", { name: "Tunai" }).isDisabled(), true);
  await page.getByText(`Pesanan online ${d.code}: pastikan uang QRIS sudah masuk sebelum Lunas`).waitFor();
  await ambilFoto(page, foto);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").waitFor();
  const dn = await sql.query("select p.nota_id is not null as ada, m.kind from pos_preorders p join pos_notas n on n.id = p.nota_id join pos_pay_methods m on m.id = n.method_id where p.code = $1", [d.code]);
  assert.deepEqual(dn.rows, [{ ada: true, kind: "qris" }]);
  const au = await sql.query("select action from pos_audit where tbl = 'pos_preorders' order by id");
  assert.deepEqual(au.rows.map((r) => r.action), ["tolak", "terima", "terima", "muat_lagi"]);
  await context.close();
});

test("pelanggan: Ditolak dengan alasan, Diterima, Kedaluwarsa 15 menit", async () => {
  await C.page.getByText("Pesanan ditolak: pembayaran tidak ditemukan").waitFor({ timeout: 20000 });
  await B.page.getByText("Diterima kasir").waitFor({ timeout: 20000 });
  await sql.query("update pos_preorders set created_at = now() - interval '16 minutes' where code = $1", [kodeA]);
  await A.page.getByText("Waktu bayar habis, pesanan batal").waitFor({ timeout: 20000 });
  await A.page.locator('.kabar img[src$="kucing-jam.svg"]').waitFor();
  await C.page.locator('.kabar img[src$="kucing-nota.svg"]').waitFor();
  assert.equal(await A.page.getByRole("button", { name: /Sudah bayar, kirim bukti/ }).count(), 0);
  await A.page.getByText("Terlanjur bayar? Tunjukkan buktinya ke kasir.").waitFor();
  const waA = new URL(await A.page.getByRole("link", { name: "Hubungi toko lewat WA" }).getAttribute("href"));
  assert.equal(waA.pathname, "/6285609299888");
  assert.ok(waA.searchParams.get("text").includes(kodeA));
  const waC = new URL(await C.page.locator(".kartu-pesanan", { hasText: kodeC }).getByRole("link", { name: "Hubungi toko lewat WA" }).getAttribute("href"));
  assert.ok(waC.searchParams.get("text").includes(kodeC));
  assert.equal(await B.page.locator(".kartu-pesanan").getByRole("link", { name: /WA/ }).count(), 0, "diterima: tanpa tombol WA");
  for (const h of [A, B, C]) await h.context.close();
});

test("antrean pesanan online: nomor sama dengan nota & TV, siap, diambil; HP lain tidak melihat apa-apa", async () => {
  await sql.query("update kk_program set value = 1 where key = 'antrean_online'");
  const h = await bukaMenu();
  const kode = await pesanTeh(h.page, "Sari");
  const hp = await h.page.evaluate(() => JSON.parse(localStorage.getItem("menu.hp")));
  await anon("pos_preorder_paid", { p_code: kode, p_device: hp });
  const segar = () => h.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await sql.query("update pos_preorders set taken_at = now() where code = $1", [kode]);
  await segar();
  await h.page.getByText("Nomor antreanmu segera muncul").waitFor();
  // nota asli dari kasir (uji sebelumnya) dipakai sebagai nota pesanan ini: format nomor sungguhan
  const { rows: [n] } = await sql.query("select n.id, n.no from pos_notas n join pos_preorders p on p.nota_id = n.id where n.status = 'lunas' order by n.client_at desc limit 1");
  const nomor = parseInt(n.no.split("-")[1], 10);
  await sql.query("update pos_preorders set nota_id = $2 where code = $1", [kode, n.id]);
  await segar();
  const kartu = h.page.locator(".kartu-pesanan", { hasText: kode });
  await kartu.getByText(/^Sedang dibuat/).waitFor();
  assert.equal(await kartu.locator(".karcis b").innerText(), String(nomor));
  assert.ok((await anon("pos_antrean_tv", {})).dibuat.includes(nomor), "nomor sama dengan TV");
  assert.equal(await anon("pos_preorder_antrean", { p_code: kode, p_device: "hpLAINBBBBBBBBBBBBBBBBBB" }), null);
  await sql.query("insert into pos_order_states(nota_id, state) values ($1, 'siap')", [n.id]);
  await segar();
  await kartu.getByText("Siap diambil!").waitFor();
  await sql.query("update pos_order_states set state = 'diambil' where nota_id = $1", [n.id]);
  await segar();
  await kartu.getByText("Sudah diambil. Selamat menikmati!").waitFor();
  await sql.query("update kk_program set value = 0 where key = 'antrean_online'");
  await h.context.close();
});
