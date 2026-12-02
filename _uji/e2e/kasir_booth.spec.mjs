// Kasir Koi → Booth: cek bukti bayar QRIS iPadBooth (dulu /booth/kasir/). Daftar + foto, terima, tolak dengan alasan,
// badge di tombol Booth, dan tautan lama /booth/kasir/ yang mengalihkan ke /kasir/#booth.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import pg from "pg";
import { after, before, test } from "node:test";
import { SANDI, bukaHalaman, chromium, jalankanServer, rpcSebagai, siapJual, siapkanDb, tungguHalaman } from "./bantu.mjs";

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
async function buktiMember(nama) {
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
  return rpcSebagai(server, EMAIL_MEMBER, "booth_buy_qris", { p_proof: path });
}

test("Booth di kasir: badge, foto bukti, terima, tolak dengan alasan, tautan lama", { timeout: 90000 }, async () => {
  await sql.query("update booth_settings set pay_enabled = true, pay_qris = true, price_rupiah = 25000");
  const { rows: [m] } = await sql.query(
    "insert into auth.users(email, raw_user_meta_data, encrypted_password) values ($1, $3::jsonb, extensions.crypt($2, extensions.gen_salt('bf'))) returning id",
    [EMAIL_MEMBER, SANDI, JSON.stringify({ nickname: "Sari" })]);
  await sql.query("insert into kk_members(user_id, phone, nickname) values ($1, '6281200000050', 'Sari') on conflict (user_id) do nothing", [m.id]);
  const t1 = await buktiMember("11111111-2222-3333-4444-555555555555");
  const t2 = await buktiMember("22222222-2222-3333-4444-555555555555");
  assert.equal(t1.status, "menunggu");

  const { context, page, buka } = await bukaHalaman(browser, server);
  const galat = [];
  page.on("pageerror", (e) => galat.push(e.message));
  await siapJual(page, buka, server);
  // Badge jumlah bukti menunggu di tombol Booth (kepala kasir), tanpa membuka tab baru
  await page.locator("#ke-booth .badge").getByText("2").waitFor();
  assert.equal(await page.locator('a[href*="booth/kasir"]').count(), 0);
  await page.getByRole("button", { name: /^Booth/ }).click();
  await page.getByRole("heading", { name: "Booth · menunggu (2)" }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/kasir/");
  await tungguHalaman(page, () => [...document.querySelectorAll(".bukti img")].filter((i) => i.naturalWidth > 0).length === 2);
  assert.match(await page.locator(".bukti").first().innerText(), /Rp\s?25\.000[\s\S]*Sari · HP …0050/);
  // bukti baru tidak berbunyi dua kali: id yang sudah dilihat disimpan di HP
  assert.deepEqual((await page.evaluate(() => JSON.parse(localStorage.getItem("kasir.booth.dilihat")))).sort(), [t1.id, t2.id].sort());

  // Terima (konfirmasi "uang sudah masuk")
  page.once("dialog", (d) => d.accept());
  await page.locator(`[data-bukti="${t1.id}"]`).getByRole("button", { name: "Uang masuk, terima" }).click();
  await page.locator("#toast").getByText(/Diterima: tiket aktif/).waitFor();
  await page.getByRole("heading", { name: "Booth · menunggu (1)" }).waitFor();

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
    [[t1.id, "siap", "", "Ocha"], [t2.id, "ditolak", "nominal kurang", "Ocha"]]);
  const riwayat = await page.locator("section", { hasText: "24 jam terakhir" }).innerText();
  assert.match(riwayat, /oleh Ocha · nominal kurang/);
  assert.match(riwayat, /diterima/);
  assert.equal(await page.locator("#ke-booth .badge").count(), 0);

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
