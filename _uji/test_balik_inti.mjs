// Aturan & lawan komputer Balik Kartu Koi (kolam/balik-kartu/inti.js). Jalankan: node --test _uji/test_balik_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const B = createRequire(import.meta.url)("../kolam/balik-kartu/inti.js");
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
// papan buatan: { nomorSel: pemain }
const susun = (isi, giliran = 1) => { const s = B.baru(); s.papan.fill(0); for (const k in isi) s.papan[k] = isi[k]; s.giliran = giliran; return s; };
const mainAcak = (seed, tk1 = "mudah", tk2 = "mudah") => {
  const acak = rng(seed), s = B.baru(); let n = 0;
  while (!s.selesai) { assert.ok(B.sah(s).length > 0, "yang giliran selalu punya langkah"); assert.ok(B.taruh(s, B.langkahKomputer(s, s.giliran === 1 ? tk1 : tk2, acak)).ok); assert.ok(++n <= 60); }
  return s;
};

test("hadiah mati", () => { assert.equal(B.CONFIG.hadiah, false); });
test("papan awal: 4 kartu di tengah, merah jalan duluan, skor 2 lawan 2", () => {
  const s = B.baru();
  assert.equal(s.papan.length, 64);
  assert.deepEqual([s.papan[27], s.papan[28], s.papan[35], s.papan[36]], [2, 1, 1, 2]);
  assert.equal(s.papan.filter(Boolean).length, 4);
  assert.equal(s.giliran, 1); assert.equal(s.selesai, false);
  assert.deepEqual(B.skor(s), [0, 2, 2]);
});
test("langkah sah pembuka merah ada empat", () => { assert.deepEqual(B.sah(B.baru()), [19, 26, 37, 44]); });
test("menaruh kartu membalik yang terjepit dan giliran pindah", () => {
  const s = B.baru(), h = B.taruh(s, 19);
  assert.deepEqual({ ok: h.ok, pemain: h.pemain, balik: h.balik, lewat: h.lewat, selesai: h.selesai }, { ok: true, pemain: 1, balik: [27], lewat: false, selesai: false });
  assert.equal(s.papan[19], 1); assert.equal(s.papan[27], 1);
  assert.equal(s.giliran, 2); assert.deepEqual(B.skor(s), [0, 4, 1]);
});
test("langkah tidak sah ditolak dan papan tidak berubah", () => {
  const s = B.baru(), awal = JSON.stringify(s);
  for (const i of [27, 0, 20, -1, 64, 1.5, "19", null, undefined]) assert.equal(B.taruh(s, i).ok, false, String(i));
  assert.equal(JSON.stringify(s), awal);
});
test("menjepit ke beberapa arah sekaligus, termasuk serong", () => {
  // merah di 0 (serong), 3 (tegak), 24 (mendatar); emas di 9 18, 11 19, 25 26; merah menaruh di 27
  const s = susun({ 0: 1, 9: 2, 18: 2, 3: 1, 11: 2, 19: 2, 24: 1, 25: 2, 26: 2 });
  assert.deepEqual(B.balikan(s, 27, 1).slice().sort((a, b) => a - b), [9, 11, 18, 19, 25, 26]);
  B.taruh(s, 27);
  assert.deepEqual(B.skor(s), [0, 10, 0]);
});
test("yang dibalik diurutkan dari yang terdekat dengan kartu yang ditaruh", () => {
  const s = susun({ 0: 1, 9: 2, 18: 2, 3: 1, 11: 2, 19: 2 });
  assert.deepEqual(B.balikan(s, 27, 1), [18, 19, 9, 11]);
});
test("tidak membalik kalau ujungnya kosong, tepi papan, atau ada celah", () => {
  assert.deepEqual(B.balikan(susun({ 1: 2, 2: 2 }), 0, 1), []);             // ujung kosong
  assert.deepEqual(B.balikan(susun({ 6: 2, 7: 2 }), 5, 1), []);             // ujung = tepi papan
  assert.deepEqual(B.balikan(susun({ 6: 2, 7: 2, 8: 1 }), 5, 1), []);       // tidak menyambung ke baris berikutnya
  assert.deepEqual(B.balikan(susun({ 1: 2, 3: 2, 4: 1 }), 0, 1), []);       // ada celah
  assert.deepEqual(B.balikan(susun({ 1: 2, 2: 1 }), 1, 1), []);             // sel sudah terisi
});
test("lawan tidak punya langkah: giliran dilewati, pemain yang sama jalan lagi", () => {
  const s = susun({ 6: 2, 7: 1, 56: 1, 57: 2 });
  const h = B.taruh(s, 58);
  assert.equal(h.lewat, true); assert.equal(h.selesai, false); assert.equal(s.giliran, 1);
  assert.deepEqual(B.sah(s), [5]);
});
test("dua-duanya tidak bisa jalan: selesai walau papan belum penuh, terbanyak menang", () => {
  const s = susun({ 6: 2, 7: 1, 56: 1, 57: 2 });
  B.taruh(s, 58); const h = B.taruh(s, 5);
  assert.equal(h.selesai, true); assert.equal(h.lewat, false); assert.equal(s.selesai, true);
  assert.equal(B.pemenang(s), 1);
  assert.equal(B.taruh(s, 20).ok, false);
  assert.equal(B.langkahKomputer(s, "sedang"), -1);
});
test("pemenang: terbanyak; sama banyak = seri", () => {
  assert.equal(B.pemenang(susun({ 0: 2, 1: 2, 2: 1 })), 2);
  assert.equal(B.pemenang(susun({ 0: 2, 1: 1 })), 0);
});
test("permainan acak selalu selesai, jumlah kartu cocok dengan jumlah langkah", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const s = mainAcak(seed), k = B.skor(s);
    assert.equal(k[1] + k[2], 4 + s.langkah.length);
    assert.equal(B.sah(s).length, 0);
  }
});
test("dariLangkah membangun ulang permainan yang sama", () => {
  const s = mainAcak(7), t = B.dariLangkah(s.langkah);
  assert.deepEqual(t.papan, s.papan); assert.equal(t.selesai, true); assert.deepEqual(t.oleh, s.oleh);
  const u = B.dariLangkah(s.langkah.slice(0, 9));
  assert.equal(u.langkah.length, 9); assert.equal(u.selesai, false);
});
test("dariLangkah menolak daftar rusak", () => {
  assert.equal(B.dariLangkah([19, 19]), null);
  assert.equal(B.dariLangkah([0]), null);
  assert.equal(B.dariLangkah("19"), null);
  assert.equal(B.dariLangkah(null), null);
  assert.equal(B.dariLangkah(new Array(61).fill(19)), null);
  assert.equal(B.dariLangkah([19, "18"]), null);
});
test("urungkan: satu langkah (berdua) atau sampai sebelum langkah terakhirku (lawan komputer)", () => {
  const s = B.dariLangkah([19, 18, 17]);
  assert.deepEqual(B.urungkan(s, 0).langkah, [19, 18]);
  const t = B.dariLangkah([19, 18]);            // merah, emas; sekarang giliran merah
  const u = B.urungkan(t, 1);
  assert.deepEqual(u.langkah, []); assert.equal(u.giliran, 1);
  assert.equal(B.urungkan(B.baru(), 0), null);
  assert.equal(B.urungkan(B.baru(), 1), null);
});
test("komputer Mudah selalu memilih langkah sah", () => {
  const acak = rng(3), s = B.baru();
  for (let i = 0; i < 12; i++) { const e = B.langkahKomputer(s, "mudah", acak); assert.ok(B.sah(s).includes(e)); B.taruh(s, e); }
});
test("komputer Sedang hampir selalu mengambil sudut bila bisa (posisi dari permainan acak)", () => {
  const SUDUT = [0, 7, 56, 63]; let ada = 0, ambil = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const acak = rng(seed), s = B.baru();
    while (!s.selesai) {
      const L = B.sah(s);
      if (L.length > 1 && L.some((i) => SUDUT.includes(i)) && s.langkah.length < 50) { ada++; if (SUDUT.includes(B.langkahKomputer(s, "sedang", acak))) ambil++; }
      B.taruh(s, B.langkahKomputer(s, "mudah", acak));
    }
  }
  assert.ok(ada >= 30, "posisi dengan sudut terbuka: " + ada);
  assert.ok(ambil / ada >= 0.85, "sudut diambil " + ambil + " dari " + ada);
});
test("komputer Sedang tidak menaruh di sebelah sudut kalau ada pilihan lain", () => {
  // merah bisa ke 9 (serong sudut 0, buruk) atau ke tempat lain
  const t = susun({ 18: 2, 27: 1, 28: 2, 29: 1, 36: 2, 44: 1, 35: 2, 34: 1 }, 1);
  assert.ok(B.sah(t).includes(9)); assert.ok(B.sah(t).length > 1);
  assert.notEqual(B.langkahKomputer(t, "sedang", rng(1)), 9);
});
test("Sedang menang lebih sering daripada Mudah, dan tiap langkah di bawah 300 ms", () => {
  let menang = 0, terlama = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const acak = rng(seed), s = B.baru(), sedang = seed % 2 ? 1 : 2;
    while (!s.selesai) {
      const t0 = performance.now(), e = B.langkahKomputer(s, s.giliran === sedang ? "sedang" : "mudah", acak);
      if (s.giliran === sedang) terlama = Math.max(terlama, performance.now() - t0);
      B.taruh(s, e);
    }
    if (B.pemenang(s) === sedang) menang++;
  }
  assert.ok(menang >= 16, "Sedang menang " + menang + " dari 20");
  assert.ok(terlama < 300, "langkah terlama " + terlama.toFixed(1) + " ms");
});
