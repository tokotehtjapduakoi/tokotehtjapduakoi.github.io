// Kasir Koi tahan banting: sinyal lemah, teks besar, isian tidak hilang, mode gelap, ketuk dobel, tombol Kembali,
// nama panjang, layar diputar, dan teks berisi script.
import assert from "node:assert/strict";
import pg from "pg";
import { after, before, test } from "node:test";
import { ambilFoto, buatFoto, bukaHalaman, chromium, isiKeranjang, jalankanServer, siapJual, siapkanDb, tungguHalaman } from "./bantu.mjs";

let db, server, browser, sql, foto;
before(async () => {
  db = await siapkanDb();
  server = await jalankanServer(db.conninfo);
  sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  browser = await chromium.launch();
  foto = buatFoto();
});
after(async () => {
  await browser?.close();
  await sql?.end();
  await server?.tutup();
  await db?.tutup();
});

const uji = (p, b) => fetch(server.url + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const jumlahNota = async () => (await sql.query("select count(*)::int as n from pos_notas")).rows[0].n;
/** Halaman kasir dengan opsi konteks (viewport, mode gelap, ...). */
const halaman = (opsi = {}) => bukaHalaman({ newContext: () => browser.newContext(opsi) }, server);
/** Tidak ada geser ke samping: isi halaman tidak lebih lebar dari layar. */
const lebarPas = (page) => page.evaluate(() => {
  const d = document.documentElement;
  const lebar = [...document.querySelectorAll("#app *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
    .map((e) => e.tagName + "." + e.className + ":" + Math.round(e.getBoundingClientRect().right)).slice(0, 5);
  return { ok: d.scrollWidth <= d.clientWidth + 1 && !lebar.length, lebar, sw: d.scrollWidth, cw: d.clientWidth };
});
/** Tombol yang terlihat tidak saling menumpuk. Bilah Bayar yang menempel dikecualikan: isi memang lewat di belakangnya saat digulir (lihat terhalang). */
const tumpuk = (page) => page.evaluate(() => {
  const r = [...document.querySelectorAll("#app button, #app a.btn")].filter((b) => b.offsetParent && !b.closest(".kaki.lekat"))
    .map((b) => ({ t: b.textContent.trim().slice(0, 20), r: b.getBoundingClientRect() })).filter((x) => x.r.width && x.r.height);
  const hasil = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    const a = r[i].r, b = r[j].r;
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hasil.push(r[i].t + " × " + r[j].t);
  }
  return hasil;
});
/** Menu yang tidak bisa digulir ke tempat bebas untuk diketuk (selalu tertutup bilah Bayar / tab bawah). */
const terhalang = (page) => page.evaluate(() => [...document.querySelectorAll("[data-item]")].filter((e) => {
  e.scrollIntoView({ block: "center" });
  const r = e.getBoundingClientRect();
  return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
}).map((e) => e.textContent.trim().slice(0, 20)));
async function keBayar(page) {
  await isiKeranjang(page);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByRole("button", { name: "QRIS", exact: true }).click();
}

test("1. sinyal lemah: RPC dibatasi waktu + pesan jelas; indikator offline", { timeout: 90000 }, async () => {
  const { context, page, buka } = await halaman();
  await siapJual(page, buka, server);
  await uji("/__uji/lambat", { fn: "booth_qris_list", ms: 22000, kali: 1 });
  const mulai = Date.now();
  await page.getByRole("button", { name: /^Booth/ }).click();
  await page.locator(".g-pemuat").first().waitFor(); // memuat = pemuat "Tehnya lagi ditarik", bukan layar kosong
  await page.getByText("Sinyal lemah atau internet putus. Coba lagi.").waitFor({ timeout: 20000 });
  assert.ok(Date.now() - mulai < 19000, "tidak memuat tanpa akhir");
  await context.setOffline(true);
  await page.locator("#bilah").getByText("Offline").waitFor();
  await context.setOffline(false);
  await page.locator("#bilah").getByText("Online").waitFor();
  await context.close();
});

test("2. teks besar (zoom 160%): tidak geser ke samping, tombol tidak menumpuk", { timeout: 60000 }, async () => {
  const { context, page, buka } = await halaman({ viewport: { width: 360, height: 740 } });
  await siapJual(page, buka, server);
  await page.addStyleTag({ content: "html{zoom:1.6}" });
  await isiKeranjang(page);
  for (const layar of ["menu", "bayar", "kas", "booth"]) {
    if (layar === "bayar") await page.getByRole("button", { name: "Bayar", exact: true }).click();
    if (layar === "kas") { await page.locator("#tab").getByRole("button", { name: "Kas" }).click(); await page.locator("#m-keluar").click(); }
    if (layar === "booth") await page.getByRole("button", { name: /^Booth/ }).click();
    await page.waitForTimeout(250);
    const l = await lebarPas(page);
    assert.ok(l.ok, `${layar}: lebih lebar dari layar ${JSON.stringify(l)}`);
    assert.deepEqual(await tumpuk(page), [], `${layar}: tombol menumpuk`);
    if (layar === "menu") assert.deepEqual(await terhalang(page), [], "menu tertutup bilah Bayar");
  }
  await context.close();
});

test("3. isian tidak hilang: keranjang + Bayar dan form pengeluaran kembali setelah refresh", { timeout: 60000 }, async () => {
  const { context, page, buka } = await halaman();
  await siapJual(page, buka, server);
  await isiKeranjang(page, 2);
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByLabel("Nama di gelas (untuk antrean)").fill("Budi");
  await page.reload();
  await page.getByText("Keranjang terakhir dipulihkan.").waitFor();
  assert.equal(await page.getByLabel("Nama di gelas (untuk antrean)").inputValue(), "Budi");
  await page.getByRole("button", { name: "← Keranjang" }).click();
  await page.getByText("Rp15.000 × 2 = Rp30.000").waitFor();
  // form pengeluaran kecil (Kas)
  await page.locator("#tab").getByRole("button", { name: "Kas" }).click();
  await page.locator("#m-keluar").click();
  await page.getByLabel(/Jumlah \(Rp/).fill("15000");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page.getByLabel("Lainnya").fill("Es batu 2 kantong");
  await page.reload();
  await page.locator("#tab").getByRole("button", { name: "Kas" }).click();
  await page.locator("#m-keluar").click();
  assert.equal(await page.getByLabel(/Jumlah \(Rp/).inputValue(), "15000");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  assert.equal(await page.getByLabel("Lainnya").inputValue(), "Es batu 2 kantong");
  // Tidak jadi = draf dibuang
  await page.getByRole("button", { name: "Kembali", exact: true }).click();
  await page.getByRole("button", { name: "Tidak jadi" }).click();
  await page.locator("#m-keluar").click();
  assert.equal(await page.getByLabel(/Jumlah \(Rp/).inputValue(), "");
  await context.close();
});

test("4. mode gelap: semua teks terbaca (kontras >= 3)", { timeout: 60000 }, async () => {
  const { context, page, buka } = await halaman({ colorScheme: "dark" });
  await siapJual(page, buka, server);
  const kontras = () => page.evaluate(() => {
    const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const latar = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length && (c[3] ?? 1) > 0.5) return c; } return [255, 255, 255]; };
    const buruk = [];
    for (const e of document.querySelectorAll("body *")) {
      if (!e.offsetParent || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const cs = getComputedStyle(e); if (cs.opacity === "0") continue;
      const a = lum(rgb(cs.color)), b = lum(latar(e)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (k < 3) buruk.push(`${e.tagName}.${e.className} "${e.textContent.trim().slice(0, 20)}" ${k.toFixed(2)}`);
    }
    return buruk;
  });
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(16, 21, 18)");
  assert.deepEqual(await kontras(), []);
  await keBayar(page);
  assert.deepEqual(await kontras(), []);
  await page.locator("#tab").getByRole("button", { name: "Kas" }).click();
  assert.deepEqual(await kontras(), []);
  await context.close();
});

test("5. ketuk dobel Lunas: hanya satu nota", { timeout: 60000 }, async () => {
  const { context, page, buka } = await halaman();
  await siapJual(page, buka, server);
  const sebelum = await jumlahNota();
  await keBayar(page);
  await ambilFoto(page, foto);
  await page.getByRole("button", { name: "Lunas" }).dblclick();
  await page.locator(".selesai .kode").first().waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await jumlahNota(), sebelum + 1);
  await context.close();
});

test("6. tombol Kembali: mundur di dalam kasir, keranjang tidak hilang", { timeout: 60000 }, async () => {
  const { context, page, buka } = await halaman();
  await siapJual(page, buka, server);
  await keBayar(page);
  const kembali = () => page.evaluate(() => history.back());
  await kembali();
  await page.getByRole("button", { name: "Bayar", exact: true }).waitFor();
  await page.getByText("Rp15.000 × 1 = Rp15.000").waitFor();
  await kembali(); // keranjang terisi: diminta tekan sekali lagi, tetap di kasir
  await page.getByText("Tekan Kembali sekali lagi untuk keluar").waitFor();
  assert.equal(new URL(page.url()).pathname, "/kasir/");
  await page.getByText("Rp15.000 × 1 = Rp15.000").waitFor();
  await page.locator("#tab").getByRole("button", { name: "Nota" }).click();
  await page.getByRole("heading", { name: "Nota shift ini" }).waitFor();
  await page.waitForTimeout(3200);
  await kembali(); // tab lain -> Jual
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();
  assert.equal(await page.locator("#tab [aria-current=page]").innerText(), "Jual");
  await context.close();
});

test("7+9. nama panjang & teks berisi script: rapi dan tidak dijalankan", { timeout: 90000 }, async () => {
  const panjang = "TehTarikGulaArenSpesialPakaiSusuEvaporasiDanKrimerTanpaSpasiSamaSekali".repeat(2);
  const xss = `<img src=x onerror=alert(1)>`;
  await sql.query(`with t as (insert into pos_items(name, category, sort) values ($1, 'Uji', 9) returning id)
    insert into pos_variants(item_id, name, price) select id, $2, 9000 from t`, [panjang, `"><script>alert(2)</script>`]);
  await sql.query(`with t as (insert into pos_items(name, category, sort) values ($1, 'Uji', 10) returning id)
    insert into pos_variants(item_id, name, price) select id, '14 oz', 8000 from t`, [xss]);
  await sql.query("update kk_staff set name = $1 where name = 'Ocha'", ["Ocha" + "Santoso".repeat(12) + xss]);
  const { context, page, buka } = await halaman({ viewport: { width: 360, height: 740 } });
  const dialog = [];
  page.on("dialog", (d) => { dialog.push(d.type()); d.type() === "prompt" ? d.accept(xss) : d.accept(); });
  await siapJual(page, buka, server);
  await page.getByRole("button", { name: panjang }).click();
  await page.getByRole("dialog").getByRole("button", { name: /alert\(2\)/ }).click();
  await page.getByRole("button", { name: xss }).click();
  await page.getByRole("dialog").getByRole("button", { name: /14 oz/ }).click();
  await page.getByRole("button", { name: "Catatan" }).first().click(); // catatan per item = teks script
  await page.getByText(`“${xss}”`).first().waitFor();
  let l = await lebarPas(page);
  assert.ok(l.ok, "menu/keranjang: " + JSON.stringify(l));
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  await page.getByLabel("Nama di gelas (untuk antrean)").fill(xss.slice(0, 30));
  await page.getByRole("button", { name: "QRIS", exact: true }).click();
  await ambilFoto(page, foto);
  await page.getByRole("button", { name: "Lunas" }).click();
  await page.locator(".selesai").waitFor();
  l = await lebarPas(page);
  assert.ok(l.ok, "lunas: " + JSON.stringify(l));
  await page.locator("#tab").getByRole("button", { name: "Antrean" }).click();
  await page.locator(".antrean-kartu").first().waitFor();
  l = await lebarPas(page);
  assert.ok(l.ok, "antrean: " + JSON.stringify(l));
  assert.match(await page.locator("#app").innerText(), /<IMG SRC=X ONERROR=ALERT\(1\)>|<img src=x onerror=alert\(1\)>/);
  assert.equal(await page.locator('img[src="x"], script:not([src])').count(), 0);
  assert.deepEqual(dialog.filter((t) => t === "alert"), []);
  await context.close();
});

test("8. layar diputar: landscape rapi, rotasi tidak mengosongkan keranjang", { timeout: 60000 }, async () => {
  const { context, page, buka } = await halaman({ viewport: { width: 844, height: 390 } });
  await siapJual(page, buka, server);
  await page.getByRole("button", { name: "Teh Tarik" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /22 oz/ }).click(); // tombol terbawah lembar pilihan tetap terjangkau
  await page.getByText("Rp22.000 × 1 = Rp22.000").waitFor();
  assert.ok((await lebarPas(page)).ok);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Rp22.000 × 1 = Rp22.000").waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole("button", { name: "Bayar", exact: true }).click();
  assert.ok((await lebarPas(page)).ok);
  assert.deepEqual(await tumpuk(page), []);
  await tungguHalaman(page, () => document.getElementById("lunas") !== null);
  await context.close();
});
