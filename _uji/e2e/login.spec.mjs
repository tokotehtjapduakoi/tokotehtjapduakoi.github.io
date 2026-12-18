import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import pg from "pg";
import { bukaHalaman, chromium, jalankanServer, masuk, rpcSebagai, siapkanDb } from "./bantu.mjs";

let db, server, browser;
before(async () => {
  db = await siapkanDb();
  server = await jalankanServer(db.conninfo);
  browser = await chromium.launch();
});
afterEach(() => fetch(server.url + "/__uji/offline", { method: "POST", body: JSON.stringify({ on: false }) }));
after(async () => {
  await browser?.close();
  await server?.tutup();
  await db?.tutup();
});

const formLogin = (page) => page.getByRole("button", { name: "Masuk" });

test("kasir baru menunggu persetujuan", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await buka();
  await masuk(page, "ocha@uji.id");
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  await context.close();
});

test("setelah disetujui masuk layar jual", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await buka();
  await page.getByLabel("Nama HP ini (opsional)").fill("HP kasir depan");
  await masuk(page, "budi@uji.id");
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  const device = await page.evaluate(() => localStorage.getItem("kasir.device"));
  assert.match(device, /^[0-9a-f]{32}$/);
  const daftar = await rpcSebagai(server, "pemilik@uji.id", "pos_devices_list");
  assert.match(daftar.find((d) => d.id === device).label, /^HP kasir depan · /);
  await rpcSebagai(server, "pemilik@uji.id", "pos_device_decide", { p_device: device, p_approve: true });
  await page.getByRole("button", { name: "Cek lagi" }).click();
  await page.getByRole("heading", { name: "Buka toko" }).waitFor(); // disetujui, tapi shift belum dibuka
  await rpcSebagai(server, "budi@uji.id", "pos_shift_open", { p_device: device, p_cash_start: 0 });
  // Stok f: semua bahan aktif wajib ditimbang saat buka. Uji ini tentang login: tandai sudah timbang (seperti siapJual),
  // kalau tidak menu hanya sekilas tampil sebelum layar timbang menutupinya (uji flaky).
  const c = new pg.Client({ connectionString: db.conninfo });
  await c.connect();
  try {
    await c.query(`insert into pos_stock_counts(shift_id, by_user, kind) select s.id, s.cashier, 'buka' from pos_shifts s
      join auth.users u on u.id = s.cashier where u.email = 'budi@uji.id' and s.closed_at is null`);
  } finally { await c.end(); }
  await page.getByRole("button", { name: "Cek lagi" }).click();
  // Laporan bahan buka (stok f) mengunci Jual; uji ini tentang login, jadi tandai "sudah lapor" lewat DB.
  await page.getByRole("heading", { name: "Laporan bahan" }).waitFor();
  const sql = new pg.Client({ connectionString: db.conninfo });
  await sql.connect();
  await sql.query("insert into pos_stock_counts(shift_id, by_user, kind) select id, cashier, 'buka' from pos_shifts where device = $1 and closed_at is null", [device]);
  await sql.end();
  await page.reload();
  await page.getByRole("button", { name: "Teh Tarik" }).waitFor();
  await context.close();
});

test("logout otomatis setelah diam 30 menit", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.clock.install();
  await buka();
  await masuk(page, "ocha@uji.id");
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  await page.clock.fastForward("29:00");
  await page.clock.fastForward("00:30");
  await page.waitForTimeout(300); // beri waktu bila logout (async) keliru terpicu
  assert.equal(await formLogin(page).count(), 0, "belum 30 menit: masih masuk");
  await page.clock.fastForward("01:30");
  await formLogin(page).waitFor();
  await context.close();
});

test("tidak logout otomatis selama antrean belum kosong", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.clock.install();
  await buka();
  await masuk(page, "ocha@uji.id");
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  // satu nota kasir ini di antrean asli; server tak terjangkau, jadi nota tetap menunggu
  await fetch(server.url + "/__uji/offline", { method: "POST", body: JSON.stringify({ on: true }) });
  await page.evaluate(() => {
    const uid = JSON.parse(localStorage.getItem("kasir-auth")).user.id, id = crypto.randomUUID();
    return Antrean.simpan({ id, uid, payload: { id }, foto: new Blob(["x"]), fotoPath: `${uid}/${id}.jpg`, dibuat: Date.now() });
  });
  assert.equal(await page.evaluate(() => Antrean.jumlah()), 1);
  await page.clock.fastForward("31:00");
  await page.clock.fastForward("00:30");
  await page.waitForTimeout(300);
  assert.equal(await formLogin(page).count(), 0);
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  assert.equal(await page.evaluate(() => Antrean.jumlah()), 1);
  await fetch(server.url + "/__uji/offline", { method: "POST", body: JSON.stringify({ on: false }) });
  await context.close();
});

test("sentuhan layar mengulang hitungan diam", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await page.clock.install();
  await buka();
  await masuk(page, "ocha@uji.id");
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  await page.clock.fastForward("20:00");
  await page.mouse.click(10, 10); // pointerdown
  await page.clock.fastForward("20:00");
  await page.clock.fastForward("00:30");
  await page.waitForTimeout(300);
  assert.equal(await formLogin(page).count(), 0, "40 menit sejak masuk tetapi 20 menit sejak sentuhan: masih masuk");
  await page.getByText("Menunggu persetujuan pemilik").waitFor();
  await page.clock.fastForward("11:00");
  await formLogin(page).waitFor();
  await context.close();
});

test("bukan staf ditolak", async () => {
  const { context, page, buka } = await bukaHalaman(browser, server);
  await buka();
  await masuk(page, "tamu@uji.id");
  await page.getByText("Akun ini bukan staf toko").waitFor();
  await formLogin(page).waitFor();
  await context.close();
});
