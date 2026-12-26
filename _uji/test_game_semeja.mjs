// Uji kolam/game-bersama/semeja.sql + batal-semeja.sql di PGlite, tanpa database asli.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const SEMEJA = "kolam/game-bersama/semeja.sql";
let db, M;
const nilai = async (sql, ...p) => Object.values((await db.query(sql, p)).rows[0] ?? {})[0];
const sebagai = (peran, m, sql, ...p) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(m ? { sub: m, role: peran } : { role: peran })]);
  await tx.exec("set local role " + peran); return Object.values((await tx.query(sql, p)).rows[0])[0];
});
const semeja = (m, kode, game = "jendral") => sebagai("authenticated", m, "select public.kk_semeja($1, $2)", game, kode);
const nota = (m, lalu = "1 hour") => db.query("insert into kk_cap_log(member_id, hari, nota, at) values ($1, current_date, 'N-1', now() - $2::interval) on conflict (member_id, hari) do update set at = excluded.at", [m, lalu]);
const member = async (i) => nilai("insert into auth.users(email, raw_user_meta_data) values ($1, $2) returning id", `62812000004${i}@member.tjapduakoi.id`, { phone: "62812000004" + i });
// Ruang Jendral lewat fungsi aslinya: orang = berapa member, sisanya komputer.
async function ruang(orang, n = 3, mulai = true) {
  const v = await sebagai("authenticated", M[0], "select jr_ruang_buat($1)", n);
  for (let i = 1; i < orang; i++) await sebagai("authenticated", M[i], "select jr_ruang_masuk($1)", v.ruang.kode);
  for (let i = orang; i < n; i++) await sebagai("authenticated", M[0], "select jr_ruang_komputer($1, true)", v.ruang.id);
  if (mulai) await sebagai("authenticated", M[0], "select jr_ruang_mulai($1)", v.ruang.id);
  return v.ruang.kode;
}
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "kasir/setup.sql", "mahjong/setup.sql", "kolam/cap.sql", "kolam/jendral/online.sql", "kolam/game-bersama/ruang-kartu.sql"]) await db.exec(baca(f));
  await db.exec(baca(SEMEJA)); await db.exec(baca(SEMEJA)); // boleh diulang, dan jalan walau tabel Warna Kedai belum ada
  M = []; for (let i = 0; i < 5; i++) M.push(await member(i));
});
beforeEach(() => db.exec("delete from jr_rooms; delete from kk_cap_log"));

test("semua orang punya nota 24 jam terakhir: ya, sama untuk setiap pemain", async () => {
  const k = await ruang(3); for (const i of [0, 1, 2]) await nota(M[i]);
  for (const i of [0, 1, 2]) assert.equal(await semeja(M[i], k), true);
});
test("satu orang tanpa nota: tidak, dan yang punya maupun yang tidak punya mendapat jawaban yang sama persis", async () => {
  const k = await ruang(3); await nota(M[0]); await nota(M[1]);
  for (const i of [0, 1, 2]) assert.strictEqual(await semeja(M[i], k), false);
});
test("batas 24 jam: tepat 24 jam sudah tidak berlaku", async () => {
  const k = await ruang(2); await nota(M[0]);
  await nota(M[1], "23 hours 59 minutes"); assert.equal(await semeja(M[0], k), true);
  await nota(M[1], "24 hours"); assert.equal(await semeja(M[0], k), false);
});
test("nota dibatalkan (barisnya dihapus server): tidak", async () => {
  const k = await ruang(2); await nota(M[0]); await nota(M[1]); await db.query("delete from kk_cap_log where member_id = $1", [M[1]]); assert.equal(await semeja(M[0], k), false);
});
test("kursi komputer diabaikan, tetapi sendirian dengan komputer bukan semeja", async () => {
  await nota(M[0]); await nota(M[1]); assert.equal(await semeja(M[0], await ruang(2, 4)), true);
  await db.exec("delete from jr_rooms"); assert.equal(await semeja(M[0], await ruang(1, 3)), false);
});
test("akun terhapus menjadi kursi komputer: yang tersisa tetap dihitung, dan minimal 2 orang", async () => {
  const x = await member(8), y = await member(9), a = M[2]; M[2] = x; const k = await ruang(3); M[2] = a;
  await nota(M[0]); await nota(M[1]); assert.equal(await semeja(M[0], k), false);
  await db.query("delete from auth.users where id = $1", [x]); assert.equal(await semeja(M[0], k), true);
  await db.exec("delete from jr_rooms"); const b = M[1]; M[1] = y; const k2 = await ruang(2); M[1] = b;
  await nota(y); await db.query("delete from auth.users where id = $1", [y]); assert.equal(await semeja(M[0], k2), false);
});
test("ruang tunggu: selalu tidak, supaya orang tidak bisa diperiksa dengan diajak masuk", async () => {
  await nota(M[0]); await nota(M[1]); await nota(M[2]); assert.equal(await semeja(M[0], await ruang(3, 3, false)), false);
});
test("orang luar, kode salah, game asing, ruang lama: galat yang sama persis, tanpa petunjuk", async () => {
  const k = await ruang(2); await nota(M[0]); await nota(M[1]); await nota(M[4]);
  const galat = async (...a) => { try { await semeja(...a); } catch (e) { return e.message; } return "LOLOS"; };
  const semua = [await galat(M[4], k), await galat(M[0], "ZZZZZ"), await galat(M[0], null), await galat(M[0], k, "ludo"), await galat(M[0], k, null), await galat(null, k), await galat(M[0], "' or true --")];
  await db.exec("update jr_rooms set updated_at = now() - interval '3 hours'"); semua.push(await galat(M[0], k));
  assert.deepEqual([...new Set(semua)], ["Ruang tidak ditemukan"]);
});
test("anon ditolak; tabel tetap tertutup untuk member", async () => {
  const k = await ruang(2);
  await assert.rejects(sebagai("anon", null, "select public.kk_semeja('jendral', $1)", k), /permission denied/);
  await nota(M[1]); assert.equal(await sebagai("authenticated", M[0], "select count(*)::int from kk_cap_log"), 0);
  await assert.rejects(sebagai("authenticated", M[0], "select count(*) from jr_seats"), /permission denied/);
});
test("Warna Kedai: aturan yang sama sesudah online.sql-nya dipasang", async () => {
  await db.exec(baca("kolam/warna-kedai/online.sql"));
  const v = await sebagai("authenticated", M[0], "select wk_ruang_buat(2)"), k = v.ruang.kode; await sebagai("authenticated", M[1], "select wk_ruang_masuk($1)", k); await sebagai("authenticated", M[0], "select wk_ruang_mulai($1)", v.ruang.id);
  await nota(M[0]); assert.equal(await semeja(M[0], k, "warna-kedai"), false); await nota(M[1]); assert.equal(await semeja(M[1], k, "warna-kedai"), true);
  await assert.rejects(semeja(M[4], k, "warna-kedai"), /Ruang tidak ditemukan/); await assert.rejects(semeja(M[0], k, "jendral"), /Ruang tidak ditemukan/);
});
test("pembatal: fungsi hilang, boleh diulang, tabel dan data tidak disentuh", async () => {
  await nota(M[0]); for (let i = 0; i < 2; i++) await db.exec(baca("kolam/game-bersama/batal-semeja.sql"));
  assert.equal(await nilai("select count(*)::int from pg_proc where proname = 'kk_semeja'"), 0); assert.equal(await nilai("select count(*)::int from kk_cap_log"), 1);
  await db.exec(baca(SEMEJA));
});
test("Gaple dan Cangkulan: semua punya nota = ya, satu tidak = tidak, bukan pemain ruang itu = tidak", async () => {
  for (const g of ["gaple", "cangkulan"]) {
    await db.exec("delete from mk_rooms; delete from kk_cap_log");
    const v = await sebagai("authenticated", M[0], "select mk_ruang_buat($1, 3, true)", g); await sebagai("authenticated", M[1], "select mk_ruang_masuk($1, $2)", g, v.ruang.kode);
    await sebagai("authenticated", M[0], "select mk_ruang_komputer($1, true)", v.ruang.id); await sebagai("authenticated", M[0], "select mk_ruang_mulai($1)", v.ruang.id);
    await nota(M[0]); assert.strictEqual(await semeja(M[0], v.ruang.kode, g), false); await nota(M[1]);
    for (const i of [0, 1]) assert.strictEqual(await semeja(M[i], v.ruang.kode, g), true, g);
    await assert.rejects(semeja(M[2], v.ruang.kode, g), /Ruang tidak ditemukan/);
  }
});
