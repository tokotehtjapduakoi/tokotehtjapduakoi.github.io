// Atur → Gaji dengan database sungguhan: kru tanpa akun, lembur untuk dua orang, tip, uang muka, tandai dibayar. Data karangan.
import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, masuk, siapkanDb } from "./bantu.mjs";

test("pemilik mencatat gaji sebulan lalu menandai dibayar", { timeout: 120000 }, async () => {
  const db = await siapkanDb(), server = await jalankanServer(db.conninfo), browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo }); await sql.connect();
  try {
    const { page, buka, context } = await bukaHalaman(browser, server);
    page.on("dialog", (d) => d.accept());
    await buka(); await masuk(page, "pemilik@uji.id");
    await page.locator("#tab").getByRole("button", { name: "Atur", exact: true }).click();
    await page.locator('[data-seksi="gaji"]').click();
    await page.getByText("Belum ada kru untuk bulan ini").waitFor();
    for (const [n, nama] of ["Contoh Andi", "Contoh Bela"].entries()) {
      if (n) await page.locator("#gaji-tambah summary").first().click();
      await page.locator("#go-nama-baru").fill(nama);
      await page.locator("#go-gaji-baru").fill("2.000.000");
      await page.locator('[data-go-simpan="baru"]').click();
      await page.locator(".gj-orang h2", { hasText: nama }).waitFor();
    }
    const catat = async (jenis, isi, siapa) => {
      await page.locator(`[data-gj-jenis="${jenis}"]`).click();
      for (const s of siapa) await page.locator("#gaji-catat").getByLabel(s).check();
      for (const [k, v] of Object.entries(isi)) await page.locator("#gj-" + k).fill(v);
      const n = Number((await sql.query("select count(*) from pos_gaji_catatan")).rows[0].count);
      await page.locator("#gj-simpan").click();
      for (let i = 0; i < 60 && Number((await sql.query("select count(*) from pos_gaji_catatan")).rows[0].count) === n; i++) await page.waitForTimeout(100);
      await page.locator("#gj-simpan:not([disabled])").waitFor();
    };
    await catat("lembur", { jam: "1,5" }, ["Contoh Andi", "Contoh Bela"]);
    await catat("tip", { jumlah: "1500" }, ["Contoh Andi"]);
    await catat("ambil", { jumlah: "150.000" }, ["Contoh Andi"]);
    const andi = page.locator(".gj-orang", { hasText: "Contoh Andi" });
    await andi.locator(".total b", { hasText: "Rp1.859.000" }).waitFor(); // 2.000.000 + 7.500 + 1.500 - 150.000
    await page.locator(".gj-orang", { hasText: "Contoh Bela" }).locator(".total b", { hasText: "Rp2.007.500" }).waitFor();
    // slip bergambar: satu orang per gambar, bertanda contoh sampai ditandai dibayar, dibagikan sebagai berkas PNG
    await page.evaluate(() => { window.__bagi = []; window.__tulis = []; const f = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__tulis.push(String(t)); return f.call(this, t, ...a); };
      navigator.canShare = (d) => d.files?.[0]?.type === "image/png"; navigator.share = async (d) => { window.__bagi.push([d.files.length, d.files[0].name, d.files[0].size]); }; });
    const slip = async (nama) => {
      const o = page.locator(".gj-orang", { hasText: nama }); await page.evaluate(() => { window.__tulis = []; });
      if (!(await o.locator("[data-gj-slip]").isVisible())) await o.locator("summary", { hasText: "Slip bergambar" }).click();
      await o.locator("[data-gj-slip]").click(); await o.locator("img.gj-slip").waitFor();
      assert.equal(await page.locator("img.gj-slip").count(), 1, "hanya satu slip di layar");
      return { berkas: await o.locator("a[download]").getAttribute("download"), teks: await page.evaluate(() => window.__tulis) };
    };
    await andi.locator("summary", { hasText: "Slip bergambar" }).click();
    await andi.locator("[data-gj-surat]").fill("Makasih sudah sigap, Andi.");
    let s = await slip("Contoh Andi");
    assert.match(s.berkas, /^CONTOH-Gaji-.*-Contoh-Andi\.png$/);
    for (const t of ["Untuk Contoh Andi", "Makasih sudah sigap, Andi.", "Lembur 1,5 jam", "Rp7.500", "Rp2.009.000", "-Rp150.000", "Rp1.859.000", "+1,5 jam", "CONTOH, ANGKA BELUM FINAL"]) assert.ok(s.teks.includes(t), `slip Andi memuat "${t}"`);
    assert.ok(!s.teks.some((t) => t.includes("Bela")), "slip Andi tidak menyebut kru lain");
    await andi.locator("[data-gj-bagi]").click(); await page.waitForFunction(() => window.__bagi.length === 1);
    const [n, nama, besar] = await page.evaluate(() => window.__bagi[0]);
    assert.deepEqual([n, nama], [1, s.berkas]); assert.ok(besar > 50000);
    s = await slip("Contoh Bela");
    assert.ok(s.teks.includes("Untuk Contoh Bela") && s.teks.includes("Rp2.007.500") && !s.teks.some((t) => /Andi|1\.859\.000/.test(t)));
    await andi.getByRole("button", { name: "Sudah dibayar" }).click();
    await andi.locator(".lencana", { hasText: "dibayar" }).waitFor();
    assert.equal(await andi.locator("[data-gj-hapus]").count(), 0, "bulan yang dibayar terkunci");
    assert.equal(await page.locator("#gaji-catat").getByLabel("Contoh Andi").count(), 0);
    assert.equal(await page.locator("img.gj-slip").count(), 0, "slip lama dibuang sesudah angka berubah");
    s = await slip("Contoh Andi");
    assert.match(s.berkas, /^Gaji-/); assert.ok(!s.teks.some((t) => t.includes("CONTOH, ANGKA")) && s.teks.some((t) => t.startsWith("Dibayar ")));
    await page.locator("#gaji-ringkas .total b", { hasText: "Rp2.007.500" }).waitFor();
    await andi.getByRole("button", { name: "Batalkan tanda" }).click();
    await andi.locator(".lencana", { hasText: "sementara" }).waitFor();
    // tombol bonus membuka setelannya; kembali ke Gaji lewat menu harus menampilkan keadaan terbaru, bukan yang lama
    await page.locator("#gj-bonus").click();
    const saklar = page.locator("#sdm-bonus_on"), nyala = !(await saklar.isChecked());
    await saklar.setChecked(nyala);
    await page.locator("#sdm-simpan").click();
    for (let i = 0; i < 60 && (await sql.query("select bonus_on from pos_settings where id = 1")).rows[0].bonus_on !== nyala; i++) await page.waitForTimeout(100);
    await page.locator("#tab").getByRole("button", { name: "Atur", exact: true }).click();
    await page.locator('[data-seksi="gaji"]').click();
    await page.locator("#gaji-ringkas", { hasText: nyala ? "menyala, ikut dihitung" : "mati, tidak dihitung" }).waitFor();
    await context.close();
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
