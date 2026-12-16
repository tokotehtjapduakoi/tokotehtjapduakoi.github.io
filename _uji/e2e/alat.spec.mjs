import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { bukaHalaman, buatFoto, chromium, jalankanServer, masuk, siapkanDb } from "./bantu.mjs";

const hitung = async (sql, q) => Number((await sql.query(q)).rows[0].n);

test("operasional g1: kru centang tugas buka + suhu di luar batas, lapor rusak dengan foto, tanpa sinyal terkirim sekali", async () => {
  const db = await siapkanDb();
  const server = await jalankanServer(db.conninfo);
  const browser = await chromium.launch();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  try {
    const { context, page, buka } = await bukaHalaman(browser, server);
    await buka();
    await masuk(page, "ocha@uji.id");
    await page.getByText("Menunggu persetujuan pemilik").waitFor();

    // dipasang mati: kru hanya melihat pesan
    await page.goto(server.url + "/kasir/alat/#buka");
    await page.getByText("belum dinyalakan pemilik").waitFor();
    await sql.query("update op_setelan set aktif = true; insert into op_alat(nama, tempat) values ('Kulkas kaca', 'Karavan')");

    await page.reload();
    await page.getByRole("heading", { name: "Tugas buka" }).waitFor();
    await page.getByText("Gas & kompor aman").click();
    await page.getByLabel("Suhu kulkas (lihat termometer)").fill("9");
    await page.getByRole("alert").filter({ hasText: "Di luar batas" }).waitFor();
    await page.getByRole("button", { name: "Simpan yang sudah dikerjakan" }).click();
    await page.getByText("Gas & kompor aman").waitFor({ state: "detached" });
    assert.equal(await hitung(sql, "select count(*) n from op_catat where jenis = 'tugas'"), 2);
    assert.equal(await hitung(sql, "select count(*) n from op_catat where luar_batas"), 1);

    // lapor rusak
    await page.getByRole("tab", { name: "Lapor rusak" }).click();
    await page.getByRole("radio", { name: /Kulkas kaca/ }).click();
    await page.getByRole("button", { name: "Bocor" }).click();
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Foto kerusakan" }).click()]);
    await fc.setFiles(buatFoto());
    await page.getByAltText("Foto kerusakan").waitFor();
    await page.getByRole("button", { name: "Kirim ke pemilik" }).click();
    await page.getByText("terkirim ke pemilik").waitFor();
    const r = (await sql.query("select teks, foto, (select metadata->>'size' from storage.objects o where o.name = c.foto)::int as ukuran from op_catat c where jenis = 'rusak'")).rows;
    assert.equal(r.length, 1);
    assert.match(r[0].teks, /^Bocor/);
    assert.ok(r[0].ukuran <= 150 * 1024, `foto ${r[0].ukuran} byte`);

    // tanpa sinyal: tersimpan di HP, terkirim sekali saat sinyal kembali
    await page.getByRole("tab", { name: "Tutup" }).click();
    await page.getByRole("heading", { name: "Tugas tutup" }).waitFor();
    await context.setOffline(true);
    await page.getByText("Sampah dibuang").click();
    await page.getByRole("button", { name: "Simpan yang sudah dikerjakan" }).click();
    await page.getByText("menunggu sinyal").waitFor();
    assert.equal(await hitung(sql, "select count(*) n from op_catat c join op_tugas t on t.id = c.tugas_id where t.judul = 'Sampah dibuang'"), 0);
    await context.setOffline(false);
    await page.getByText("Tugas terkirim").waitFor();
    assert.equal(await hitung(sql, "select count(*) n from op_catat c join op_tugas t on t.id = c.tugas_id where t.judul = 'Sampah dibuang'"), 1);
    await context.close();
  } finally { await sql.end(); await browser.close(); await server.tutup(); await db.tutup(); }
});
