// Beranda satu layar (kolam/admin/beranda.js): uang hari ini, perlu tindakan, putar ulang per jam, belanja besok, langkah kru.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ambilFoto, bukaHalaman, buatFoto, chromium, isiKeranjang, jalankanServer, rpcSebagai, SANDI, siapJual, siapkanDb } from "./bantu.mjs";

const LAYAR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "layar");
mkdirSync(LAYAR, { recursive: true });

test("pemilik: Beranda satu layar dari data Kasir", { timeout: 180000 }, async () => {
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
      update pos_notas p set client_at = (pos__hari(now()) + case when n.r = 1 then time '19:10' else time '20:25' end) at time zone 'Asia/Makassar'
      from n where n.id = p.id`);
    await sql.query("set session_replication_role = origin");
    await rpcSebagai(server, "budi@uji.id", "pos_device_request", { p_device: "hpbudi01", p_label: "HP Budi" });
    // stok contoh: teh pakai 240 g/hari sisa 420 g (kemasan 500 g); evaporasi habis
    await sql.query(`with b as (insert into pos_ingredients(name, unit, buy_unit, buy_qty) values ('Teh hitam uji', 'g', 'bungkus', 500), ('Evaporasi uji', 'pcs', 'dus', 12) returning id, name)
      insert into pos_stock_moves(ingredient_id, kind, qty) select id, 'masuk', case when name like 'Teh%' then 3780 else 28 end from b
      union all select id, 'jual', case when name like 'Teh%' then -3360 else -28 end from b`);
    await sql.query(`insert into pos_spot_checks(requested_at, ingredient_ids, due_at, done_at, done_by, results)
      select s.opened_at + interval '1 second', '{}', now() + interval '1 hour', now(), s.cashier, '[]' from pos_shifts s limit 1`);

    // kontrol uang: tiga nota batal, dua struk dicetak ulang
    await sql.query(`insert into pos_notas(id, no, cashier, device, shift_id, client_at, subtotal, total, server_total, method_id, photo_path, status, voided_at)
      select gen_random_uuid(), 'BTL' || g, n.cashier, n.device, n.shift_id, n.client_at, 20000, 20000, 20000, n.method_id, 'btl' || g, 'batal', now() from generate_series(1, 3) g, (select * from pos_notas limit 1) n`);
    await sql.query(`insert into pos_cetak_ulang(nota_id, by_user) select n.id, n.cashier from generate_series(1, 2), (select * from pos_notas where status = 'lunas' limit 1) n`);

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
    await bsl.locator("[data-bsl-hari='7']").click();
    assert.match(await teh.locator(".beli").innerText(), /^3\s*bungkus$/); // 1.260 g
    const kon = bsl.locator("#bsl-kon");
    assert.match(await kon.innerText(), /1 hal di luar kebiasaan[\s\S]*Nota dibatalkan[\s\S]*Ocha 3 · Rp60\.000[\s\S]*3 nota[\s\S]*perlu dicek[\s\S]*Struk dicetak ulang[\s\S]*Ocha 2/);
    await bsl.getByRole("button", { name: "Hari ini", exact: true }).click();
    await page.locator("#bsl-kon:not([aria-busy])").waitFor();
    assert.match(await kon.innerText(), /3 nota/);
    // laporan email: bawaannya mati, tersimpan untuk akun ini saja
    await bsl.getByText("Kirim laporan ke emailku").click();
    assert.equal(await page.locator("[data-bsl-surat]:checked").count(), 0);
    await page.getByLabel("Begitu toko tutup").check();
    await bsl.getByText("Menyala.").waitFor();
    assert.deepEqual((await sql.query("select tutup, harian, bulanan from keu_laporan_email")).rows, [{ tutup: true, harian: false, bulanan: false }]);
    // jam dan penerima: alamat lain baru dipakai sesudah kodenya diketik
    await page.getByLabel("Jam kirim pagi").selectOption("9");
    await bsl.getByText("Dikirim jam 09.00.").waitFor();
    await page.getByLabel("Ganti penerima").fill("istri@contoh.id");
    await page.getByRole("button", { name: "Kirim kode ke alamat itu" }).click();
    await bsl.getByText("Kode dikirim, paling lama 5 menit.").waitFor();
    await page.getByLabel(/Kode 6 angka/).fill((await sql.query("select kode from keu_laporan_email")).rows[0].kode);
    await page.getByRole("button", { name: "Pakai alamat ini" }).click();
    await bsl.getByText("Penerima diganti.").waitFor();
    assert.deepEqual((await sql.query("select jam, tujuan, calon, tutup from keu_laporan_email")).rows, [{ jam: 9, tujuan: "istri@contoh.id", calon: null, tutup: true }]);
    // batas: 3 nota batal tidak lagi ditandai sesudah batasnya 5, lalu dikembalikan
    await bsl.getByText("Atur batas dan sakelar").click();
    await page.locator("#bsl-b-batal_n").fill("5");
    await page.getByRole("button", { name: "Simpan batas" }).click();
    await bsl.getByText("Batas disimpan.").waitFor();
    await kon.getByText("Semua wajar").waitFor();
    await page.getByRole("button", { name: "Kembalikan yang tadi" }).click();
    await kon.getByText("1 hal di luar kebiasaan").waitFor();
    await page.getByLabel("Kontrol uang menyala").uncheck();
    await kon.getByText("Dimatikan. Nyalakan lagi di bawah.").waitFor();
    // Semua sakelar: keadaan cocok, sekali ketuk sampai ke tombolnya
    await sql.query("update pos_settings set online_tutup = true, laporan_tengah = false; update kk_program set value = 0 where key = 'antrean_cetak'");
    // SQL booth yang dipasang terpisah di database asli (urutan test_booth_sakelar.mjs)
    for (const f of ["perbaikan-keamanan", "cetak-foto", "tv", "hapus-otomatis", "r2", "cetakan-hidup", "email-kenangan", "email-tamu", "email-status", "gif", "terang", "ultah", "sakelar"])
      try { await sql.query(readFileSync(new URL(`../../booth/${f}.sql`, import.meta.url), "utf8")); } catch (e) { await sql.query("rollback"); if (!/cron|pg_net|vault/.test(e.message)) throw new Error(`${f}: ${e.message}`); }
    await sql.query(`update booth_settings set saklar = '{"tv": false, "bingkai": ["ab"]}', mirror = false; update cb_setelan set nyala = false`);
    await page.locator("#tabs").getByRole("button", { name: "Menu" }).click();
    await page.locator('[data-modul="sakelar"]').click();
    await page.locator(".skl").first().waitFor();
    assert.match(await page.locator('[data-skl="kontrol"]').innerText(), /Mati/);
    assert.match(await page.locator('[data-skl="lap_tutup"]').innerText(), /Menyala/);
    assert.match(await page.locator('[data-skl="web:online"]').innerText(), /Kasir, Atur, Jam buka dan libur[\s\S]*Ditutup/);
    assert.match(await page.locator('[data-skl="web:antrean_minuman"]').innerText(), /Kasir, Atur, Antrean[\s\S]*Menyala/);
    assert.match(await page.locator('[data-skl="web:antrean_cetak"]').innerText(), /Mati/);
    assert.match(await page.locator('[data-skl="booth_ultah"]').innerText(), /Booth, Hadiah ulang tahun/);
    for (const [k, isi] of [["web:b_tv", /Booth, Sakelar[\s\S]*Mati/], ["web:b_mirror", /Mati/], ["web:b_email", /Menyala/], ["web:b_bingkai", /Ada yang mati/], ["web:cek_barang", /Cek Barang, Jadwal[\s\S]*Mati/], ["web:laporan_buka", /Kasir, Stok, Hitung[\s\S]*Menyala/], ["web:laporan_tengah", /Mati/]])
      assert.match(await page.locator(`[data-skl="${k}"]`).innerText(), isi, k);
    assert.deepEqual(await page.locator(".skl .ragu").evaluateAll((l) => l.map((x) => x.dataset.skl)), [], "semua sakelar terbaca");
    const luar = await page.locator('.skl a:not([href^="#"])').evaluateAll((l) => [...new Set(l.map((x) => new URL(x.href).pathname))]);
    assert.deepEqual(luar.sort(), ["/booth/pemilik/", "/kasir/", "/kasir/cek-barang/pemilik.html"]);
    const dalam = await page.locator('.skl a[href*=":"][href^="#"]').evaluateAll((l) => l.map((x) => x.dataset.skl));
    for (const k of dalam) { // tiap baris Admin harus sampai ke tombol yang benar-benar ada
      if (!(await page.locator(".skl").count())) { await page.evaluate(() => { location.hash = "#sakelar"; }); await page.locator(".skl").first().waitFor(); }
      const id = (await page.locator(`[data-skl="${k}"]`).getAttribute("href")).split(":")[1];
      await page.locator(`[data-skl="${k}"]`).click();
      await page.locator(`#${id}`).waitFor({ timeout: 15000 }).catch(() => assert.fail(`${k}: tombol #${id} tidak ada`));
      assert.ok(await page.locator(`#${id}`).isVisible(), k);
    }
    // Isi Website dengan SQL aslinya: tutup satu game, kembalikan lewat Riwayat, terbitkan pengumuman
    const publik = async (q) => (await sql.query(`select ${q} as v`)).rows[0].v;
    await page.locator('[data-skl="web:game"]').count() || await page.evaluate(() => { location.hash = "#sakelar"; });
    await page.locator('[data-skl="web:game"]').click();
    await page.locator('[data-game="ludo"]').click();
    await page.locator("#isw-pesan").fill("Dadunya hilang.");
    await page.getByRole("button", { name: "Matikan", exact: true }).click();
    await page.locator('[data-game="ludo"][aria-checked="false"]').waitFor();
    assert.deepEqual((await publik("game_tutup_baca()")).map((x) => [x.id, x.pesan]), [["ludo", "Dadunya hilang."]]);
    await page.evaluate(() => { location.hash = "#isi"; });
    await page.locator("#isw-ke-riwayat").click();
    await page.locator("[data-kembalikan]").first().click();
    await page.locator("dialog button[type=submit]").click();
    await page.locator("#isw-ke-pengumuman").waitFor();
    assert.deepEqual(await publik("game_tutup_baca()"), []);
    await page.locator("#isw-ke-pengumuman").click();
    await page.locator("#isw-nyala").click();
    await page.locator("#isw-judul").fill("Hari ini kami tutup");
    await page.locator("#isw-terbit").click();
    await page.locator("dialog button[type=submit]").click();
    await page.locator("#isw-terbit", { hasText: "Sudah terbit" }).waitFor();
    const terbit = (await publik("isi_baca('koi')")).isi.pengumuman;
    assert.deepEqual([terbit.nyala, terbit.judul], [true, "Hari ini kami tutup"]);
    await page.evaluate(() => { location.hash = "#sakelar"; });
    await page.locator('[data-skl="web:pengumuman"].nyala').waitFor();
    await page.evaluate(() => { location.hash = "#sakelar"; });
    await page.locator(".skl").first().waitFor();
    await page.screenshot({ path: path.join(LAYAR, "semua-sakelar.png"), fullPage: true });
    await page.locator('[data-skl="kontrol"]').click();
    await page.getByLabel("Kontrol uang menyala").check();
    await kon.getByText("1 hal di luar kebiasaan").waitFor();
    // putar ulang: geser ke 19.30 → hanya nota jam 19
    await page.locator("#bsl-geser").evaluate((g) => { g.value = 210; g.dispatchEvent(new Event("input")); });
    assert.equal(await page.locator("#bsl-nota").innerText(), "1");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "muat di 393 px");
    await page.setViewportSize({ width: 280, height: 700 });
    assert.ok(await page.evaluate(() => document.querySelector(".bsl").scrollWidth <= document.querySelector(".bsl").clientWidth + 1), "kartu muat di 280 px");
    await page.setViewportSize({ width: 393, height: 852 });
    assert.deepEqual(galat, []);
    await page.locator("#bsl-geser").evaluate((g) => { g.value = 480; g.dispatchEvent(new Event("input")); });
    await page.screenshot({ path: path.join(LAYAR, "beranda-satu-layar.png"), fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(LAYAR, "beranda-satu-layar-gelap.png"), fullPage: true });
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
