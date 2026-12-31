// Hitungan main per game: kolam/main-hitung.sql di PGlite, pengirimnya di jatah.js, dan tampilannya di admin/main.js. Tanpa database asli.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, before } from "node:test";
import assert from "node:assert/strict";
const rq = createRequire(import.meta.url), J = rq("../kolam/game-bersama/jatah.js"), A = rq("../kolam/admin/main.js");
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
let db, M = [];
const isi = async () => (await db.query("select game, online, n from kk_main_hitung order by 1, 2")).rows.map((r) => `${r.game}${r.online ? "*" : ""}=${r.n}`).join(" ");
const sebagai = (peran, m, sql, ...p) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(m ? { sub: m, role: peran } : { role: peran })]);
  await tx.exec("set local role " + peran); return Object.values((await tx.query(sql, p)).rows[0] ?? {})[0];
});
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "kasir/setup.sql", "mahjong/setup.sql", "kolam/jendral/online.sql", "kolam/game-bersama/ruang-kartu.sql", "kolam/main-hitung.sql", "kolam/main-hitung.sql"]) await db.exec(baca(f));
  for (let i = 0; i < 3; i++) M.push((await db.query("insert into auth.users(email, raw_user_meta_data) values ($1, $2) returning id", [`62812000007${i}@member.tjapduakoi.id`, { phone: "62812000007" + i }])).rows[0].id);
});
test("tamu dan member dihitung, nama game asal diabaikan, ada batas harian", async () => {
  await sebagai("anon", null, "select kk_main_catat('sudoku')"); await sebagai("authenticated", M[0], "select kk_main_catat('sudoku')");
  for (const x of ["", "bukan-game", "'; drop table kk_main_hitung; --", null]) await sebagai("anon", null, "select kk_main_catat($1)", x);
  assert.equal(await isi(), "sudoku=2");
  await db.exec("update kk_main_hitung set n = 20000"); await sebagai("anon", null, "select kk_main_catat('sudoku')"); assert.equal(await isi(), "sudoku=20000");
  await db.exec("delete from kk_main_hitung");
});
test("ruang online dihitung sekali saat dikocok, dan sekali lagi saat main lagi", async () => {
  const v = await sebagai("authenticated", M[0], "select jr_ruang_buat(3)"); for (const m of M.slice(1)) await sebagai("authenticated", m, "select jr_ruang_masuk($1)", v.ruang.kode);
  assert.equal(await isi(), ""); await sebagai("authenticated", M[0], "select jr_ruang_mulai($1)", v.ruang.id); assert.equal(await isi(), "jendral*=1");
  await db.exec("update jr_rooms set versi = versi + 1"); assert.equal(await isi(), "jendral*=1");
  await db.exec("update jr_rooms set status = 'selesai'; update jr_rooms set status = 'main'"); assert.equal(await isi(), "jendral*=2"); await db.exec("delete from jr_rooms");
  const g = await sebagai("authenticated", M[1], "select mk_ruang_buat('gaple', 2, true)"); await sebagai("authenticated", M[2], "select mk_ruang_masuk('gaple', $1)", g.ruang.kode);
  await sebagai("authenticated", M[1], "select mk_ruang_mulai($1)", g.ruang.id); assert.equal(await isi(), "gaple*=1 jendral*=2");
});
test("hitungan rusak tidak menggagalkan permainan", async () => {
  await db.exec("alter table kk_main_hitung rename to x_hitung"); await db.exec("update mk_rooms set status = 'selesai'; update mk_rooms set status = 'main'");
  assert.equal((await db.query("select status from mk_rooms")).rows[0].status, "main"); await db.exec("alter table x_hitung rename to kk_main_hitung");
});
test("laporan hanya untuk pemilik 2 langkah; tabel dan fungsi dalam tertutup", async () => {
  for (const [p, m] of [["anon", null], ["authenticated", M[0]]]) for (const q of ["select kk_main_laporan()", "select * from kk_main_hitung", "select kk__main_tambah('sudoku', true)", "insert into kk_main_hitung values (current_date, 'x', true, 1)"]) await assert.rejects(sebagai(p, m, q), q);
  await db.exec("delete from kk_main_hitung; insert into kk_main_hitung select (now() at time zone 'Asia/Makassar')::date - d, 'gaple', o, 2 from unnest('{0,6,7,29,30}'::int[]) d, unnest('{true,false}'::bool[]) o");
  const asal = (await db.query("select pg_get_functiondef('public.kk_owner_mfa()'::regprocedure) d")).rows[0].d;
  await db.exec("create or replace function public.kk_owner_mfa() returns boolean language sql stable as 'select true'");
  const l = await sebagai("authenticated", M[0], "select kk_main_laporan()"); await db.exec(asal);
  assert.deepEqual(l.game, { gaple: { hari_ini: 4, minggu: 8, bulan: 16, online: 8 } });
});
test("Admin: game sepi tetap terlihat, isi asing tidak digambar", () => {
  const h = A.html({ sejak: "2026-12-27", game: { gaple: { hari_ini: 1, minggu: 2, bulan: 9, online: 3 }, "<img>": { bulan: 99 }, sudoku: { bulan: "<b>7" } } });
  assert.ok(h.indexOf("Gaple") < h.indexOf("Sudoku Teh") && h.includes("3 main online") && h.includes("27/12/2026") && !h.includes("<img>") && !h.includes("<b>7"));
  for (const d of [null, "x", {}, { game: 1 }]) assert.equal(A.html(d), "");
  const rak = [...baca("kolam/rak-game.js").split("var MAHJONG")[0].matchAll(/^ {4}\["([a-z-]+)", "([^"]+)"/gm)].map((m) => [m[1], m[2]]); assert.deepEqual(Object.fromEntries(rak), A.NAMA, "daftar game di Admin harus sama dengan rak");
});
test("jatah.js mengirim nama game saja, dan gagal kirim tidak mengganggu", async () => {
  const k = []; await J.catat("gaple", { klien: { rpc: (n, i) => { k.push([n, i]); return Promise.resolve({}); } } }); await J.catat("asal", { klien: { rpc: () => k.push(1) } });
  assert.deepEqual(k, [["kk_main_catat", { p_game: "gaple" }]]);
  await J.catat("gaple", { klien: { rpc: () => Promise.reject(new Error("putus")) } }); await J.catat("gaple", { klien: { rpc: () => { throw new Error("x"); } } });
});
test("nama game di SQL sama dengan jatah.js", () => {
  const s = baca("kolam/main-hitung.sql").match(/any\('\{([^}]+)\}'/)[1].split(","), j = baca("kolam/game-bersama/jatah.js").match(/var GAME = (\[[^\]]+\])/)[1]; assert.deepEqual(s, JSON.parse(j));
});
test("pembatal membersihkan semuanya dan game online tetap jalan", async () => {
  await db.exec(baca("kolam/batal-main-hitung.sql")); await db.exec("update mk_rooms set status = 'selesai'; update mk_rooms set status = 'main'");
  assert.equal((await db.query("select count(*)::int n from pg_proc where proname like 'kk\\_%main\\_%' and proname <> 'x' and proname in ('kk_main_catat','kk_main_laporan','kk__main_tambah','kk__main_ruang')")).rows[0].n, 0);
});
