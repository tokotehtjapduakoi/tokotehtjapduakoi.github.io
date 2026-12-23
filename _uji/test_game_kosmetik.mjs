// Hak set kosmetik: selalu dari jumlah cap, tidak pernah dari yang tersimpan di HP.
import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../kolam/game-bersama/kosmetik.js");
const D = [{ id: "polos", butuh: 0 }, { id: "koi", butuh: 3 }, { id: "pernis", butuh: 30 }];
test("tanpa akun (cap null): pilihan tersimpan apa pun kembali ke bawaan", () => { assert.equal(K.pilih(D, "pernis", null).id, "polos"); assert.equal(K.pilih(D, "koi", null).id, "polos"); });
test("cap cukup: pilihan tersimpan dipakai", () => { assert.equal(K.pilih(D, "koi", 3).id, "koi"); assert.equal(K.pilih(D, "pernis", 30).id, "pernis"); });
test("cap kurang satu: tetap terkunci", () => { assert.equal(K.pilih(D, "koi", 2).id, "polos"); assert.equal(K.pilih(D, "pernis", 29).id, "polos"); });
test("id asing atau rusak: bawaan", () => { for (const x of ["hack", null, 7, {}, "__proto__"]) assert.equal(K.pilih(D, x, 999).id, "polos"); });
test("terbuka: bawaan selalu, lainnya butuh angka", () => { assert.equal(K.terbuka(D[0], null), true); assert.equal(K.terbuka(D[1], null), false); assert.equal(K.terbuka(D[1], "99"), false); assert.equal(K.terbuka(D[1], 3), true); });
