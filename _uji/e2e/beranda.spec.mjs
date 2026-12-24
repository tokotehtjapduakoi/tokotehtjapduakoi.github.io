// Beranda satu layar (kolam/admin/beranda.js): uang hari ini, perlu tindakan, putar ulang per jam, belanja besok, langkah kru.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ambilFoto, bukaHalaman, buatFoto, chromium, isiKeranjang, jalankanServer, rpcSebagai, SANDI, siapJual, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });

test("pemilik: Beranda satu layar dari data Kasir", { timeout: 120000 }, async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  const foto = buatFoto();
  try {
    const k = await bukaHalaman(browser, server);
    await siapJual(k.page, k.buka, server);
    for (const qty of [1, 2]) {
      await isiKeranjang(k.page, qty);
      await k.page.getByRole("button", { name: "Bayar", exact: true }).click();
      await k.page.getByRole("button", { name: "Tunai" }).click();
      await k.page.getByRole("button", { name: "Uang pas" }).click();
      await ambilFoto(k.page, foto);
      await k.page.getByRole("button", { name: "Lunas" }).click();
      await k.page.locator(".selesai .kode", { hasText: /^K\d{6}-\d{3}$/ }).waitFor();
      await k.page.getByRole("button", { name: "Nota baru" }).click();
    }
    await k.context.close();
    // geser jam nota ke 19.10 dan 20.25 WITA hari ini supaya grafik 16–24 terisi
    // nota terkunci oleh trigger; hanya di DB uji sekali pakai trigger dilewati untuk mengubah jam
    await sql.query("set session_replication_role = replica");
    await sql.query(`with n as (select id, row_number() over (order by client_at) r from pos_notas)
      update pos_notas p set client_at = ((now() at time zone 'Asia/Makassar')::date + case when n.r = 1 then time '19:10' else time '20:25' end) at time zone 'Asia/Makassar'
      from n where n.id = p.id`);
    await sql.query("set session_replication_role = origin");
    await rpcSebagai(server, "budi@uji.id", "pos_device_request", { p_device: "hpbudi01", p_label: "HP Budi" });
    // stok contoh: teh pakai 240 g/hari sisa 420 g (kemasan 500 g); evaporasi habis
    await sql.query(`with b as (insert into pos_ingredients(name, unit, buy_unit, buy_qty) values ('Teh hitam uji', 'g', 'bungkus', 500), ('Evaporasi uji', 'pcs', 'dus', 12) returning id, name)
      insert into pos_stock_moves(ingredient_id, kind, qty) select id, 'masuk', case when name like 'Teh%' then 3780 else 28 end from b
      union all select id, 'jual', case when name like 'Teh%' then -3360 else -28 end from b`);
    await sql.query(`insert into pos_spot_checks(requested_at, ingredient_ids, due_at, done_at, done_by, results)
      select s.opened_at + interval '1 second', '{}', now() + interval '1 hour', now(), s.cashier, '[]' from pos_shifts s limit 1`);

    const { page } = await bukaHalaman(browser, server);
    await page.setViewportSize({ width: 393, height: 852 });
    const galat = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.goto(server.url + "/kolam/admin/");
    await page.getByLabel("Email").fill("pemilik@uji.id");
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.locator("#ab").click();
    const bsl = page.locator(".bsl");
    await bsl.getByRole("heading", { name: /^Hari ini/ }).waitFor();
    await bsl.getByText("Rp45.000").first().waitFor(); // 3 × Teh Tarik Rp15.000
    await bsl.getByRole("link", { name: /HP baru minta izin/ }).waitFor();
    const tinggi = await page.locator("#bsl-batang i").evaluateAll((l) => l.map((i) => i.style.height));
    assert.deepEqual(tinggi.map((h) => h !== "0%"), [false, false, false, true, true, false, false, false], "jam 19 dan 20 terisi");
    await bsl.getByText(/Tengah shift .*Ocha/).waitFor();
    assert.match(await bsl.locator(".bsl-rinci").innerText(), /1\. Teh Tarik[\s\S]*3 porsi[\s\S]*Tunai · 2 nota[\s\S]*Rp45\.000/i);
    const teh = bsl.locator("#bsl-daftar li", { hasText: "Teh hitam uji" });
    assert.match(await teh.locator(".beli").innerText(), /^2\s*bungkus$/); // 240×4−420 = 540 g
    assert.match(await bsl.locator("#bsl-daftar li", { hasText: "Evaporasi uji" }).innerText(), /habis/); // stok nol tetap dihitung
    await bsl.getByRole("button", { name: "7 hari" }).click();
    assert.match(await teh.locator(".beli").innerText(), /^3\s*bungkus$/); // 1.260 g
    // putar ulang: geser ke 19.30 → hanya nota jam 19
    await page.locator("#bsl-geser").evaluate((g) => { g.value = 210; g.dispatchEvent(new Event("input")); });
    assert.equal(await page.locator("#bsl-nota").innerText(), "1");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 393 px");
    assert.deepEqual(galat, []);
    await page.locator("#bsl-geser").evaluate((g) => { g.value = 480; g.dispatchEvent(new Event("input")); });
    await page.screenshot({ path: path.join(LAYAR, "beranda-satu-layar.png"), fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "beranda-satu-layar-gelap.png"), fullPage: true });
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
