// Uji kolam/game-bersama/cap.js dengan klien tiruan. Tidak menyentuh Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../kolam/game-bersama/cap.js");

function tiruan({ sesi = { user: { id: "u1" } }, total = 0, bulan = 0, galat = false }) {
  const panggil = [];
  return { panggil, auth: { getSession: async () => ({ data: { session: sesi || null } }) },
    from(tabel) { const q = { tabel, saring: [] }; panggil.push(q);
      const r = { select(k, o) { q.pilih = [k, o]; return r; }, eq(a, b) { q.saring.push(["eq", a, b]); return r; }, gte(a, b) { q.saring.push(["gte", a, b]); return r; },
        then(f) { return Promise.resolve(galat ? { error: {}, count: null } : { error: null, count: q.saring.some((s) => s[0] === "gte") ? bulan : total }).then(f); } };
      return r; } };
}

test("belum masuk akun: null, tanpa membaca tabel", async () => {
  const k = tiruan({ sesi: false });
  assert.equal(await C.belanja({ klien: k, ulang: true }), null); assert.equal(k.panggil.length, 0);
});
test("masuk akun: hitung hanya baris kk_cap_log yang dihitung, tanpa mengambil isi baris", async () => {
  const k = tiruan({ total: 12, bulan: 3 });
  assert.deepEqual(await C.belanja({ klien: k, ulang: true }), { total: 12, bulanIni: 3 });
  for (const q of k.panggil) { assert.equal(q.tabel, "kk_cap_log"); assert.deepEqual(q.pilih[1], { count: "exact", head: true }); assert.deepEqual(q.saring[0], ["eq", "dihitung", true]); assert.deepEqual(q.saring[1], ["eq", "member_id", "u1"]); }
  assert.match(k.panggil[1].saring[2][2], /^\d{4}-\d{2}-01$/);
});
test("sesi tanpa tanda pengenal akun: null, tanpa membaca tabel", async () => {
  const k = tiruan({ sesi: {} });
  assert.equal(await C.belanja({ klien: k, ulang: true }), null); assert.equal(k.panggil.length, 0);
});
test("galat dari server: null (kosmetik tetap terkunci)", async () => {
  assert.equal(await C.belanja({ klien: tiruan({ galat: true }), ulang: true }), null);
});
test("tanpa klien: null", async () => { assert.equal(await C.belanja({ ulang: true }), null); });
