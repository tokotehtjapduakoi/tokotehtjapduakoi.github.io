// Aturan & lawan komputer Empat Sejajar Teh (kolam/empat-sejajar/inti.js). Jalankan: node --test _uji/test_empat_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const E = createRequire(import.meta.url)("../kolam/empat-sejajar/inti.js");
const main = (langkah, pertama = 1) => { const s = E.baru(pertama); let h; for (const c of langkah) h = E.jatuh(s, c); return { s, h }; };
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ulang = (c, n) => new Array(n).fill(c);
// 42 langkah tanpa empat sejajar: warna petak = (floor(kolom/2) + baris) genap/ganjil
const SERI = [...ulang(0, 6), ...ulang(1, 6), 4, ...ulang(2, 6), ...ulang(3, 6), ...ulang(6, 6), ...ulang(4, 5), ...ulang(5, 6)];

test("hadiah mati; papan 7 x 6 kosong; 69 jendela empat petak", () => {
  assert.equal(E.CONFIG.hadiah, false);
  const s = E.baru();
  assert.equal(s.papan.length, 42); assert.equal(s.giliran, 1); assert.equal(E.JENDELA.length, 69);
  assert.equal(E.baru(2).giliran, 2); assert.equal(E.baru(9).giliran, 1);
});
test("cup jatuh ke tempat kosong paling bawah, menumpuk, giliran bergantian", () => {
  const s = E.baru(), a = E.jatuh(s, 3);
  assert.deepEqual([a.ok, a.pemain, a.baris, a.petak], [true, 1, 5, 38]);
  const b = E.jatuh(s, 3);
  assert.deepEqual([b.pemain, b.baris, b.petak], [2, 4, 31]);
  assert.equal(s.giliran, 1); assert.deepEqual(s.langkah, [3, 3]); assert.equal(s.tinggi[3], 2);
});
test("kolom penuh dan kolom tidak sah ditolak tanpa mengubah papan", () => {
  const { s } = main(ulang(2, 6));
  for (const c of [2, -1, 7, 1.5, "3", null]) assert.equal(E.jatuh(s, c).ok, false);
  assert.equal(s.langkah.length, 6); assert.equal(s.giliran, 1);
});
test("menang mendatar", () => {
  const { s, h } = main([0, 0, 1, 1, 2, 2, 3]);
  assert.equal(s.pemenang, 1); assert.equal(s.selesai, true); assert.deepEqual(h.garis, [35, 36, 37, 38]);
});
test("menang tegak (pemain kedua)", () => {
  const { s, h } = main([0, 6, 1, 6, 0, 6, 1, 6]);
  assert.equal(s.pemenang, 2); assert.deepEqual(h.garis, [20, 27, 34, 41]);
});
test("menang miring naik ke kanan dan naik ke kiri", () => {
  let r = main([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
  assert.equal(r.s.pemenang, 1); assert.deepEqual(r.h.garis, [17, 23, 29, 35]);
  r = main([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]);
  assert.equal(r.s.pemenang, 1); assert.deepEqual(r.h.garis, [17, 25, 33, 41]);
});
test("mengisi celah jadi lima sejajar: kelimanya menyala", () => {
  const { h } = main([0, 0, 1, 1, 3, 3, 4, 4, 2]);
  assert.deepEqual(h.garis, [35, 36, 37, 38, 39]);
});
test("sesudah ada pemenang, langkah berikutnya ditolak", () => {
  const { s } = main([0, 0, 1, 1, 2, 2, 3]);
  assert.equal(E.jatuh(s, 5).ok, false); assert.equal(s.langkah.length, 7);
});
test("nampan penuh tanpa empat sejajar = seri", () => {
  const s = E.baru();
  SERI.forEach((c, n) => { const h = E.jatuh(s, c); assert.equal(h.ok, true, "langkah " + n); assert.equal(h.selesai, n === 41); });
  assert.equal(s.selesai, true); assert.equal(s.pemenang, 0); assert.deepEqual(s.garis, []);
  assert.equal(E.langkahKomputer(s, "sedang"), -1);
});
test("dariLangkah membangun ulang keadaan yang sama", () => {
  const L = [3, 3, 2, 4, 1, 0, 5], { s } = main(L, 2), t = E.dariLangkah(2, L);
  assert.deepEqual(t, s);
});
test("simpanan rusak ditolak (null)", () => {
  assert.equal(E.dariLangkah(1, "3,3"), null);
  assert.equal(E.dariLangkah(1, [3, 7]), null);
  assert.equal(E.dariLangkah(1, [3, "2"]), null);
  assert.equal(E.dariLangkah(1, ulang(2, 7)), null);
  assert.equal(E.dariLangkah(3, [1]), null);
  assert.equal(E.dariLangkah(1, [0, 0, 1, 1, 2, 2, 3, 5]), null); // langkah sesudah menang
  assert.equal(E.dariLangkah(1, new Array(43).fill(0)), null);
});
test("urungkan: berdua satu langkah; lawan komputer kembali ke giliranku", () => {
  const { s } = main([3, 2, 4, 1]);
  assert.deepEqual(E.urungkan(s, 0).langkah, [3, 2, 4]);
  assert.deepEqual(E.urungkan(s, 1).langkah, [3, 2]);         // buang balasan komputer + langkahku
  const t = main([3, 2, 4]).s;
  assert.deepEqual(E.urungkan(t, 1).langkah, [3, 2]);         // giliran komputer: buang langkahku saja
  assert.equal(E.urungkan(main([3], 2).s, 1), null);          // komputer jalan duluan, aku belum jalan
  assert.equal(E.urungkan(E.baru(), 0), null);
});
test("semua tingkat mengambil kemenangan langsung", () => {
  const { s } = main([0, 6, 1, 6, 2, 5]); // pemain 1 tinggal kolom 3
  for (const t of ["mudah", "sedang"]) for (let k = 1; k < 20; k++) assert.equal(E.langkahKomputer(s, t, rng(k)), 3);
});
test("semua tingkat menutup kemenangan langsung lawan", () => {
  const { s } = main([0, 6, 0, 6, 0]); // pemain 1 mengancam tegak di kolom 0
  for (const t of ["mudah", "sedang"]) for (let k = 1; k < 20; k++) assert.equal(E.langkahKomputer(s, t, rng(k)), 0);
});
test("Sedang tidak menaruh cup yang memberi lawan kemenangan di atasnya", () => {
  // pemain 1 punya tiga mendatar di baris kedua (kolom 1-3); dasar kolom 0 dan 4 kosong: siapa menaruh di sana, lawannya menang di atasnya
  const { s } = main([2, 1, 1, 3, 3, 6, 2]);
  for (let k = 1; k < 30; k++) {
    const c = E.langkahKomputer(s, "sedang", rng(k));
    assert.ok(c !== 0 && c !== 4, "kolom " + c);
    assert.ok(E.dariLangkah(1, [...s.langkah, c]), "langkah sah");
  }
});
test("Sedang lawan Mudah: 40 permainan, langkah selalu sah, Sedang menang minimal 34, tiap langkah di bawah 300 ms", () => {
  let menang = 0, lama = 0;
  for (let g = 0; g < 40; g++) {
    const acak = rng(g + 1), sedang = 1 + (g % 2), s = E.baru(1 + (g >> 1) % 2);
    while (!s.selesai) {
      const t0 = performance.now(), c = E.langkahKomputer(s, s.giliran === sedang ? "sedang" : "mudah", acak);
      if (s.giliran === sedang) lama = Math.max(lama, performance.now() - t0);
      assert.equal(E.jatuh(s, c).ok, true);
    }
    if (s.pemenang === sedang) menang++;
  }
  assert.ok(menang >= 34, "Sedang menang " + menang + " dari 40");
  assert.ok(lama < 300, "langkah terlama " + lama.toFixed(1) + " ms");
  console.log("  Sedang menang " + menang + "/40, langkah terlama " + lama.toFixed(1) + " ms");
});
test("langkahKomputer tidak mengubah keadaan", () => {
  const { s } = main([3, 3, 2]), salinan = JSON.stringify(s);
  E.langkahKomputer(s, "sedang", rng(5)); E.langkahKomputer(s, "mudah", rng(5));
  assert.equal(JSON.stringify(s), salinan);
});
