// Aturan Tebak Huruf Koi (kolam/tebak-huruf/inti.js). Jalankan: node --test _uji/test_tebak-huruf_inti.mjs
// API: CONFIG, KATEGORI, BANK[{w,k}], tingkatKata(w), daftar(tingkat), pilih(tingkat,benih,lewati)->[i,i,i],
// baru(tingkat,benih,lewati)->s, kata(s), kategori(s), terbuka(s), sisa(s), tebak(s,huruf), petunjuk(s), bintang(salah,petunjuk),
// lanjut(s), skor(s), simpanan(s), dariSimpanan(d)->s|null, riwayat(lewati,kata).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const T = createRequire(import.meta.url)("../kolam/tebak-huruf/inti.js");
const huruf = (w) => [...new Set(w.replace(/ /g, ""))];
const salahUntuk = (w) => [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter((h) => !w.includes(h));
// tebak semua huruf kata yang sedang dimainkan
const menangkan = (s) => { let h; for (const x of huruf(T.kata(s))) h = T.tebak(s, x); return h; };
const kalahkan = (s) => { let h; for (const x of salahUntuk(T.kata(s)).slice(0, 6)) h = T.tebak(s, x); return h; };

test("hadiah mati, 6 kesempatan, 3 kata per permainan", () => {
  assert.equal(T.CONFIG.hadiah, false);
  assert.equal(T.CONFIG.nyawa, 6);
  assert.equal(T.CONFIG.rangkaian, 3);
});

test("bank kata: minimal 150, bersih, tiap tingkat dan kategori cukup isi", () => {
  assert.ok(T.BANK.length >= 150, "jumlah " + T.BANK.length);
  assert.equal(T.KATEGORI.length, 5);
  const lihat = new Set();
  for (const { w, k } of T.BANK) {
    assert.match(w, /^[A-Z]+( [A-Z]+)?$/, w);
    assert.ok(!lihat.has(w), "dobel " + w); lihat.add(w);
    assert.ok(T.KATEGORI[k], "kategori " + w);
    assert.ok(T.tingkatKata(w), "panjang tidak masuk tingkat mana pun: " + w);
    assert.ok(w.split(" ").every((x) => x.length <= 11) && w.length <= 16, "terlalu panjang untuk layar 320: " + w);
    assert.ok(!/\bOZ\b/.test(w), w);
  }
  for (const t of ["mudah", "sedang", "sulit"]) assert.ok(T.daftar(t).length >= 40, t + " " + T.daftar(t).length);
  for (let k = 0; k < 5; k++) assert.ok(T.BANK.filter((x) => x.k === k).length >= 20, T.KATEGORI[k]);
});

test("tingkat dari panjang: 4-6 mudah, 7-9 sedang, 10+ atau dua kata sulit", () => {
  assert.equal(T.tingkatKata("KOPI"), "mudah");
  assert.equal(T.tingkatKata("CINCAU"), "mudah");
  assert.equal(T.tingkatKata("COKELAT"), "sedang");
  assert.equal(T.tingkatKata("TEMULAWAK"), "sedang");
  assert.equal(T.tingkatKata("KALIMANTAN"), "sulit");
  assert.equal(T.tingkatKata("TEH TARIK"), "sulit");
  assert.equal(T.tingkatKata("TEH"), null);
});

test("pilih: tiga kata berbeda dari tingkatnya, sama untuk benih yang sama, tidak mengulang yang dilewati", () => {
  const a = T.pilih("mudah", 12345, []);
  assert.equal(a.length, 3); assert.equal(new Set(a).size, 3);
  for (const i of a) assert.equal(T.tingkatKata(T.BANK[i].w), "mudah");
  assert.deepEqual(T.pilih("mudah", 12345, []), a);
  assert.notDeepEqual(T.pilih("mudah", 54321, []), a);
  for (let b = 1; b < 300; b++) {
    const lewati = T.pilih("sedang", b, []).concat(T.pilih("sedang", b + 1000, [])).slice(0, 10);
    for (const i of T.pilih("sedang", b, lewati)) assert.ok(!lewati.includes(i));
  }
});

test("riwayat: menyimpan 10 kata terakhir saja", () => {
  let r = [];
  for (let b = 0; b < 6; b++) r = T.riwayat(r, T.pilih("sulit", b, r));
  assert.equal(r.length, 10);
  assert.equal(new Set(r).size, 10);
});

test("awal: spasi sudah terbuka, huruf tertutup, air penuh", () => {
  const s = T.baru("sulit", 7, []);
  const w = T.kata(s), buka = T.terbuka(s);
  assert.equal(buka.length, w.length);
  [...w].forEach((c, i) => assert.equal(buka[i], c === " " ? " " : null));
  assert.equal(T.sisa(s), 6);
  assert.equal(typeof T.kategori(s), "string");
});

test("tebak benar membuka semua posisi huruf itu, air tetap", () => {
  const s = T.baru("mudah", 1, []), w = T.kata(s), h = T.tebak(s, w[0]);
  assert.equal(h.ok, true); assert.equal(h.benar, true);
  assert.deepEqual(h.posisi, [...w].map((c, i) => (c === w[0] ? i : -1)).filter((i) => i >= 0));
  assert.equal(T.sisa(s), 6);
  assert.equal(T.terbuka(s)[0], w[0]);
});

test("tebak salah menurunkan air satu tingkat; huruf yang sama, bukan huruf, atau huruf kecil ditolak atau disamakan", () => {
  const s = T.baru("mudah", 1, []), x = salahUntuk(T.kata(s))[0];
  const h = T.tebak(s, x);
  assert.equal(h.benar, false); assert.equal(T.sisa(s), 5);
  assert.equal(T.tebak(s, x).ok, false); assert.equal(T.sisa(s), 5);
  assert.equal(T.tebak(s, "1").ok, false);
  assert.equal(T.tebak(s, "AB").ok, false);
  assert.equal(T.tebak(s, T.kata(s)[0].toLowerCase()).benar, true);
});

test("semua huruf terbuka = menang, bintang dari sisa air", () => {
  const s = T.baru("mudah", 3, []);
  const h = menangkan(s);
  assert.equal(h.menang, true);
  assert.deepEqual(s.akhir, { menang: true, bintang: 3 });
  assert.equal(T.tebak(s, salahUntuk(T.kata(s))[0]).ok, false, "sesudah selesai tidak bisa menebak");
});

test("bintang: salah 0-1 = 3, 2-3 = 2, 4-5 = 1; petunjuk mengurangi 1, paling sedikit 1", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => T.bintang(n, 0)), [3, 3, 2, 2, 1, 1]);
  assert.deepEqual([0, 2, 5].map((n) => T.bintang(n, 1)), [2, 1, 1]);
});

test("enam salah = air habis, kalah dengan 0 bintang", () => {
  const s = T.baru("sedang", 9, []);
  const h = kalahkan(s);
  assert.equal(h.kalah, true); assert.equal(T.sisa(s), 0);
  assert.deepEqual(s.akhir, { menang: false, bintang: 0 });
});

test("petunjuk: membuka satu huruf yang belum terbuka, hanya sekali per kata", () => {
  const s = T.baru("sedang", 11, []), w = T.kata(s);
  const p = T.petunjuk(s);
  assert.equal(p.ok, true); assert.ok(w.includes(p.huruf));
  assert.ok(p.posisi.length >= 1 && p.posisi.every((i) => w[i] === p.huruf));
  assert.equal(T.sisa(s), 6);
  assert.equal(T.petunjuk(s).ok, false);
  assert.equal(T.tebak(s, p.huruf).ok, false, "huruf petunjuk sudah terpakai");
  menangkan(s);
  assert.equal(s.akhir.bintang, 2);
});

test("rangkaian: tiga kata, skor = jumlah yang tertebak, petunjuk terisi lagi di kata berikutnya", () => {
  const s = T.baru("mudah", 21, []);
  assert.equal(T.lanjut(s), false, "kata belum selesai, tidak bisa lanjut");
  T.petunjuk(s); menangkan(s);
  assert.equal(T.lanjut(s), true); assert.equal(s.ke, 1); assert.equal(T.sisa(s), 6);
  assert.equal(T.petunjuk(s).ok, true);
  kalahkan(s); T.lanjut(s);
  menangkan(s); T.lanjut(s);
  assert.equal(s.selesai, true);
  assert.equal(T.skor(s), 2);
  assert.deepEqual(s.hasil, [2, 0, 3]);
});

test("simpanan: tidak memuat kata jawaban, dan memulihkan keadaan yang sama", () => {
  const s = T.baru("sulit", 77, [1, 2, 3]);
  menangkan(s); T.lanjut(s);
  const w = T.kata(s), x = salahUntuk(w);
  T.tebak(s, x[0]); T.petunjuk(s); T.tebak(s, x[1]);
  const d = JSON.parse(JSON.stringify(T.simpanan(s))), teks = JSON.stringify(d);
  for (const i of s.kata) assert.ok(!teks.includes(T.BANK[i].w), "kata mentah di simpanan");
  const s2 = T.dariSimpanan(d);
  assert.equal(T.kata(s2), w);
  assert.deepEqual(T.terbuka(s2), T.terbuka(s));
  assert.equal(T.sisa(s2), 4);
  assert.deepEqual(s2.hasil, s.hasil);
  assert.equal(T.petunjuk(s2).ok, false);
});

test("simpanan kata yang baru selesai pulih sebagai selesai (kartu hasil tampil lagi)", () => {
  const s = T.baru("mudah", 5, []);
  T.tebak(s, salahUntuk(T.kata(s))[0]); menangkan(s);
  const s2 = T.dariSimpanan(T.simpanan(s));
  assert.deepEqual(s2.akhir, s.akhir);
  const k = T.baru("mudah", 5, []); kalahkan(k);
  assert.deepEqual(T.dariSimpanan(T.simpanan(k)).akhir, { menang: false, bintang: 0 });
});

test("simpanan rusak atau diubah = null", () => {
  const s = T.baru("mudah", 5, []), w = T.kata(s), x = salahUntuk(w);
  T.tebak(s, x[0]);
  const d = T.simpanan(s), ubah = (o) => T.dariSimpanan(Object.assign({}, d, o));
  assert.ok(T.dariSimpanan(d));
  for (const buruk of [null, 5, "x", [], {}, { v: 2 }]) assert.equal(T.dariSimpanan(buruk), null);
  assert.equal(ubah({ t: "dewa" }), null);
  assert.equal(ubah({ b: -1 }), null);
  assert.equal(ubah({ b: 1.5 }), null);
  assert.equal(ubah({ ke: 3 }), null);
  assert.equal(ubah({ ke: 1 }), null, "hasil harus sepanjang ke");
  assert.equal(ubah({ ke: 1, h: [9] }), null);
  assert.equal(ubah({ g: "AA" }), null, "huruf dobel");
  assert.equal(ubah({ g: "a<" }), null);
  assert.equal(ubah({ g: x.slice(0, 7).join("") }), null, "lebih dari enam salah");
  assert.equal(ubah({ g: x.slice(0, 6).join("") + w[0] }), null, "menebak sesudah air habis");
  assert.equal(ubah({ p: x[1] }), null, "petunjuk harus huruf dari kata");
  assert.equal(ubah({ g: w[0], p: w[0] }), null, "petunjuk tidak boleh huruf yang sudah ditebak");
  assert.equal(ubah({ l: [1, 2, "x"] }), null);
  assert.equal(ubah({ l: new Array(11).fill(1) }), null);
  assert.equal(ubah({ l: [99999] }), null);
});
