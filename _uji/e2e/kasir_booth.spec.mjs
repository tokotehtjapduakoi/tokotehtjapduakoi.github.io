// Kasir Koi → Booth: cek bukti bayar QRIS iPadBooth (dulu /booth/kasir/). Daftar + foto, terima, tolak dengan alasan,
// badge di tab Booth, dan tautan lama /booth/kasir/ yang mengalihkan ke /kasir/#booth.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { after, before, test } from "node:test";
import { SANDI, bukaHalaman, chromium, jalankanServer, rpcSebagai, siapJual, siapkanDb, tungguHalaman } from "./bantu.mjs";

const LAYAR = join(dirname(dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });
let db, server, browser, sql;
before(async () => {
  db = await siapkanDb();
  server = await jalankanServer(db.conninfo);
  sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await sql?.end();
  await server?.tutup();
  await db?.tutup();
});

const EMAIL_MEMBER = "6281200000050@member.tjapduakoi.id";

/** Member Kolam Koi mengunggah foto bukti (bucket privat booth-bukti) lalu membeli tiket QRIS → status menunggu. */
async function buktiMember(nama, varian) {
  const t = await fetch(`${server.url}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: EMAIL_MEMBER, password: SANDI }),
  });
  const { access_token, user } = await t.json();
  const path = `${user.id}/${nama}.jpg`;
  const jpg = execFileSync("convert", ["-size", "60x90", "xc:#2e9d5b", "jpg:-"]);
  const r = await fetch(`${server.url}/storage/v1/object/booth-bukti/${path}`, {
    method: "POST", headers: { "content-type": "image/jpeg", authorization: `Bearer ${access_token}` }, body: jpg,
  });
  assert.equal(r.status, 200, await r.text());
  return rpcSebagai(server, EMAIL_MEMBER, "booth_buy_qris", varian ? { p_proof: path, p_variant: varian } : { p_proof: path });
}

test("Booth di kasir: badge, foto bukti, terima, tolak dengan alasan, tautan lama", { timeout: 90000 }, async () => {
  await sql.query("update booth_settings set pay_enabled = true, pay_qris = true, price_rupiah = 25000");
  const { rows: [m] } = await sql.query(
    "insert into auth.users(email, raw_user_meta_data, encrypted_password) values ($1, $3::jsonb, extensions.crypt($2, extensions.gen_salt('bf'))) returning id",
    [EMAIL_MEMBER, SANDI, JSON.stringify({ nickname: "Sari" })]);
  await sql.query("insert into kk_members(user_id, phone, nickname) values ($1, '6281200000050', 'Sari') on conflict (user_id) do nothing", [m.id]);
  // t2: tiket lama tanpa produk (dibuat saat item booth belum aktif), hanya ditolak di bawah
  const t2 = await buktiMember("22222222-2222-3333-4444-555555555555");
  await sql.query("update pos_items set active = true where id = (select kasir_item_id from booth_settings)");
  const { rows: [sv] } = await sql.query(
    "select id, price from pos_variants where item_id = (select kasir_item_id from booth_settings) and name = 'Strip Foto'");
  // t1: member bayar QRIS produk Strip Foto. Produk aktif = member wajib pilih produk, kasir terima dengan foto bukti.
  const t1 = await buktiMember("11111111-2222-3333-4444-555555555555", sv.id);
  assert.equal(t1.status, "menunggu");
  // QRIS dibayar di iPad (produk Strip Foto): terima wajib foto bukti kasir + jadi nota lunas
  const { rows: [ti] } = await sql.query(
    "insert into booth_tickets(code, method, status, amount, kiosk_device, note, variant_id) values (booth__ticket_code(), 'qris', 'menunggu', $1, 'ipad-uji', 'Strip Foto', $2) returning id, code",
    [sv.price, sv.id]);
  const FOTO = join(mkdtempSync(join(tmpdir(), "booth-")), "uang-masuk.jpg");
  writeFileSync(FOTO, execFileSync("convert", ["-size", "60x90", "xc:#ee4d2d", "jpg:-"]));

  const { context, page, buka } = await bukaHalaman(browser, server);
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  await siapJual(page, buka, server);
  // Badge jumlah bukti menunggu di tab Booth (menu bawah), tanpa membuka tab itu
  await page.locator('.tab [data-tab="booth"] .badge').getByText("3").waitFor();
  assert.equal(await page.locator('a[href*="booth/kasir"]').count(), 0);
  await page.getByRole("button", { name: /^Booth/ }).click();
  await page.getByRole("heading", { name: "Booth · menunggu (3)" }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/kasir/");
  await tungguHalaman(page, () => [...document.querySelectorAll(".bukti img")].filter((i) => i.naturalWidth > 0).length === 2);
  assert.match(await page.locator(`[data-bukti="${t1.id}"]`).innerText(), /Rp\s?15\.000[\s\S]*Sari · HP …0050/);
  // bukti baru tidak berbunyi dua kali: id yang sudah dilihat disimpan di HP
  assert.deepEqual((await page.evaluate(() => JSON.parse(localStorage.getItem("kasir.booth.dilihat")))).sort(), [t1.id, t2.id, ti.id].sort());

  // Terima QRIS member: tombol meminta foto layar uang masuk (tanpa foto tidak bisa, lihat booth_qris_decide)
  assert.equal(await page.locator(`[data-bukti="${t1.id}"]`).getByRole("button", { name: "Uang masuk, terima" }).count(), 0);
  page.once("dialog", (d) => d.accept());
  const [fm] = await Promise.all([page.waitForEvent("filechooser"),
    page.locator(`[data-bukti="${t1.id}"]`).getByRole("button", { name: "Uang masuk, foto bukti" }).click()]);
  await fm.setFiles(FOTO);
  await page.locator("#toast").getByText(/lunas QRIS/).waitFor();
  await page.getByRole("heading", { name: "Booth · menunggu (2)" }).waitFor();

  // QRIS iPad: tombol meminta foto layar uang masuk, lalu nota LUNAS QRIS tercatat dan tiket yang sama aktif
  const kartuIpad = page.locator(`[data-bukti="${ti.id}"]`);
  const isiIpad = await kartuIpad.innerText();
  assert.ok(isiIpad.includes("Strip Foto") && isiIpad.includes(ti.code), isiIpad);
  page.once("dialog", (d) => d.accept());
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), kartuIpad.getByRole("button", { name: "Uang masuk, foto bukti" }).click()]);
  await fc.setFiles(FOTO);
  await page.locator("#toast").getByText(/nota K\d{6}-\d+ lunas QRIS/).waitFor();
  await page.getByRole("heading", { name: "Booth · menunggu (1)" }).waitFor();
  const { rows: nota } = await sql.query(
    "select n.status, n.total, m.kind, l.variant_id, t.status as tiket from booth_tickets t join pos_notas n on n.id = t.nota_id join pos_pay_methods m on m.id = n.method_id join pos_nota_lines l on l.nota_id = n.id where t.id = $1",
    [ti.id]);
  assert.deepEqual(nota.map((x) => [x.status, x.total, x.kind, String(x.variant_id), x.tiket]), [["lunas", sv.price, "qris", String(sv.id), "siap"]]);
  assert.equal((await sql.query("select count(*)::int as n from booth_tickets where method = 'kasir'")).rows[0].n, 0);

  // Tolak: alasan wajib
  const kartu = page.locator(`[data-bukti="${t2.id}"]`);
  await kartu.getByRole("button", { name: "Tolak", exact: true }).click();
  await kartu.getByRole("button", { name: "Tolak bukti" }).click();
  await kartu.getByText("Tulis alasan penolakan").waitFor();
  assert.equal((await sql.query("select status from booth_tickets where id = $1", [t2.id])).rows[0].status, "menunggu");
  await kartu.getByLabel("Alasan tolak (wajib)").fill("nominal kurang");
  await kartu.getByRole("button", { name: "Tolak bukti" }).click();
  await page.locator("#toast").getByText("Bukti ditolak").waitFor();
  await page.getByRole("heading", { name: "Booth · menunggu (0)" }).waitFor();
  await page.getByText("Tidak ada bukti yang menunggu.").waitFor();

  const { rows } = await sql.query(
    "select t.id, t.status, t.note, s.name from booth_tickets t join kk_staff s on s.user_id = t.decided_by order by t.created_at");
  assert.deepEqual(rows.map((r) => [r.id, r.status, r.note, r.name]),
    [[t2.id, "ditolak", "nominal kurang", "Ocha"], [t1.id, "siap", "Strip Foto", "Ocha"], [ti.id, "siap", "Strip Foto", "Ocha"]]); // t2 dibuat lebih dulu
  const riwayat = await page.locator("section", { hasText: "24 jam terakhir" }).innerText();
  assert.match(riwayat, /oleh Ocha · nominal kurang/);
  assert.match(riwayat, /diterima/);
  assert.equal(await page.locator('.tab [data-tab="booth"] .badge').count(), 0);

  // Kembali ke Jual
  await page.getByRole("button", { name: "← Kembali" }).click();
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();

  // Tautan lama /booth/kasir/ → Kasir Koi bagian Booth
  await page.goto(server.url + "/booth/kasir/");
  await page.getByRole("heading", { name: "Booth · menunggu (0)" }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/kasir/");
  assert.equal(new URL(page.url()).hash, "");
  assert.deepEqual(galat, []);
  await context.close();
});

test("tiket booth dijual dari grid Jual (kategori Booth paling bawah), satu keranjang dengan minuman", { timeout: 60000 }, async () => {
  await sql.query("update pos_items set active = true where id = (select kasir_item_id from booth_settings)");
  const { context, page, buka } = await bukaHalaman(browser, server);
  await siapJual(page, buka, server);
  const menu = page.locator("section.card", { has: page.getByRole("heading", { name: "Menu" }) });
  await menu.getByRole("heading", { name: "Menu" }).waitFor();
  const judul = await menu.locator("h3").allTextContents();
  assert.equal(judul.at(-1).trim().toLowerCase(), "booth", "kategori Booth paling bawah: " + judul.join(","));
  await page.setViewportSize({ width: 390, height: 844 });
  await menu.getByRole("heading", { name: /^booth$/i }).evaluate((e) => e.scrollIntoView({ block: "center" })); // sekali jalan: scrollIntoViewIfNeeded gagal bila layar digambar ulang di tengahnya
  await page.screenshot({ path: join(LAYAR, "booth-di-jual-1-grid.png") });
  await menu.getByRole("button", { name: /^iPadBooth/ }).click();
  await page.getByRole("dialog", { name: /Pilih produk iPadBooth/ }).waitFor();
  await page.screenshot({ path: join(LAYAR, "booth-di-jual-2-pilih.png") });
  await page.getByRole("dialog", { name: /Pilih produk iPadBooth/ }).getByRole("button", { name: /Strip Foto/ }).click();
  await menu.getByRole("button", { name: /^Teh Tarik/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^14 oz/ }).click();
  const kj = page.locator("section.card", { has: page.getByRole("heading", { name: "Keranjang" }) });
  await kj.getByText(/Strip Foto/).first().waitFor();
  await kj.getByText(/Teh Tarik/).first().waitFor();
  await kj.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: join(LAYAR, "booth-di-jual-3-keranjang.png") });
  await page.locator("#tab").getByRole("button", { name: /^Booth/ }).click();
  assert.equal(await page.locator("#jual-booth").count(), 0, "tab Booth tidak lagi menjual tiket");
  await context.close();
});
