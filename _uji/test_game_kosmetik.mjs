// Hak set kosmetik: selalu dari jumlah cap, tidak pernah dari yang tersimpan di HP.
import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../kolam/game-bersama/kosmetik.js");
const D = [{ id: "polos", butuh: 0 }, { id: "koi", butuh: 3 }, { id: "pernis", butuh: 30 }];
test("tanpa akun (cap null): pilihan tersimpan apa pun kembali ke bawaan", () => { assert.equal(K.pilih(D, "pernis", null).id, "polos"); assert.equal(K.pilih(D, "koi", null).id, "polos"); });
test("cap cukup: pilihan tersimpan dipakai", () => { assert.equal(K.pilih(D, "koi", 3).id, "koi"); assert.equal(K.pilih(D, "pernis", 30).id, "pernis"); });
test("cap kurang satu: tetap terkunci", () => { assert.equal(K.pilih(D, "koi", 2).id, "polos"); assert.equal(K.pilih(D, "pernis", 29).id, "polos"); });
test("id asing atau rusak: bawaan", () => { for (const x of ["hack", null, 7, {}, "__proto__"]) assert.equal(K.pilih(D, x, 999).id, "polos"); });
test("terbuka: bawaan selalu, lainnya butuh angka", () => { assert.equal(K.terbuka(D[0], null), true); assert.equal(K.terbuka(D[1], null), false); assert.equal(K.terbuka(D[1], "99"), false); assert.equal(K.terbuka(D[1], 3), true); });
const E = [{ id: "a", butuh: 3 }, { id: "b", butuh: 12 }];
test("efek: hanya yang capnya cukup, dan sakelar mati mematikan semua", () => {
  assert.deepEqual(K.efekAktif(E, true, 5).map(e => e.id), ["a"]); assert.deepEqual(K.efekAktif(E, true, 12).map(e => e.id), ["a", "b"]);
  assert.deepEqual(K.efekAktif(E, false, 99), []); assert.deepEqual(K.efekAktif(E, true, null), []); assert.deepEqual(K.efekAktif(E, true, "99"), []);
});
test("arena bersama: bawaan gratis di urutan pertama, sisanya butuh cap", () => { assert.equal(K.ARENA[0].butuh, 0); assert.ok(K.ARENA.slice(1).every(a => a.butuh > 0)); assert.equal(K.pilih(K.ARENA, "emas", 99).id, "asli"); assert.equal(K.pilih(K.ARENA, "emas", 100).id, "emas"); });
