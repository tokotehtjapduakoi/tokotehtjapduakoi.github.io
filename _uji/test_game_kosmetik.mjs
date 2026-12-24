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
// Set kartu remi bersama: satu daftar dan satu kunci simpanan untuk Cangkulan, Jendral, Solitaire.
const S = createRequire(import.meta.url)("../kolam/game-bersama/set-kartu.js"); const { readFileSync } = await import("node:fs"); const baca = f => readFileSync(new URL("../kolam/" + f, import.meta.url), "utf8");
test("set kartu: syarat 0 / 3 / 30 cap, set terkunci kembali ke Dua Koi", () => {
  assert.deepEqual(S.DAFTAR.map(d => d.butuh), [0, 3, 30]); for (const [id, cap, jadi] of [["pernis", 29, "koi"], ["pernis", 30, "pernis"], ["karavan", 2, "koi"], ["karavan", 3, "karavan"], ["pernis", null, "koi"]]) assert.equal(K.pilih(S.DAFTAR, id, cap).id, jadi);
});
test("ketiga game kartu memuat berkas set yang sama sebelum skripnya, dan memakai grup yang sama", () => {
  const v = ["cangkulan", "jendral", "solitaire"].map(n => { const h = baca(n + "/index.html"), i = h.indexOf("game-bersama/set-kartu.js"); assert.ok(i > h.indexOf("game-bersama/kosmetik.js") && i < h.indexOf('src="' + n + ".js"), n); assert.ok(baca(n + "/" + n + ".js").includes("GSK.GRUP"), n); return h.match(/set-kartu\.js\?v=\d+/)[0]; });
  assert.equal(new Set(v).size, 1);
});
test("set balok Gaple: syarat 0 / 3 / 30 cap", () => { assert.deepEqual([...baca("gaple/gaple.js").split('kunci: "gp-balok"')[1].split("contoh:")[0].matchAll(/butuh: (\d+)/g)].map(m => +m[1]), [0, 3, 30]); });
