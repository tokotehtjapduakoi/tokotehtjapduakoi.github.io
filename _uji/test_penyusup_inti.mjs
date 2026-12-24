// Uji aturan Penyusup di Kedai (kolam/penyusup/inti.js).  node --test _uji/test_penyusup_inti.mjs   SIMULASI=20000 = permainan per jumlah orang
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
const I = createRequire(import.meta.url)("../kolam/penyusup/inti.js");
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const K = 0, P = 1, C = 2, J = 3;
const meja = (peran, fase = "malam") => { const s = I.buat(peran); s.fase = fase; s.hari = 2; return s; };
const semua = (s, t) => t.forEach((x, i) => { if (x !== undefined) assert.equal(I.ketuk(s, i, x), null, `ketukan ${i} -> ${x}`); });

test("peran: 1 penyusup untuk 5 orang, 2 untuk 6-8, 3 untuk 9-10; selalu satu Pencicip dan satu Penjaga", () => {
  for (let n = 5; n <= 10; n++) for (let i = 0; i < 50; i++) {
    const p = I.bagi(n, acak(i)), h = (x) => p.filter((y) => y === x).length;
    assert.deepEqual([p.length, h(P), h(C), h(J)], [n, [1, 2, 2, 2, 3, 3][n - 5], 1, 1]);
  }
});
test("sasaran yang ditolak: diri sendiri, yang sudah pulang, teman sesama penyusup, orang yang sama dua malam, ketukan kedua", () => {
  const s = meja([P, P, C, J, K, K, K]); s.hidup[6] = false;
  assert.equal(I.boleh(s, 0, 0), "sasaran"); assert.equal(I.boleh(s, 0, 6), "sasaran"); assert.equal(I.boleh(s, 0, 9), "sasaran"); assert.equal(I.boleh(s, 0, -1), "sasaran", "malam tidak bisa dilewati lewat angka");
  assert.equal(I.boleh(s, 0, 1), "teman"); assert.equal(I.boleh(s, 2, 1), null);
  s.jagaLalu = 4; assert.equal(I.boleh(s, 3, 4), "jaga"); assert.equal(I.boleh(s, 3, 5), null);
  assert.equal(I.ketuk(s, 0, 4), null); assert.equal(I.ketuk(s, 0, 5), "sudah");
  assert.equal(I.boleh(s, 6, 0), null, "yang sudah pulang menebak penyusup"); s.fase = "pilih"; assert.equal(I.boleh(s, 6, 0), "pulang");
  s.fase = "debat"; assert.equal(I.boleh(s, 2, 0), "fase");
});
test("malam: sasaran sakit perut, kecuali dijaga; hasil cicipan tercatat", () => {
  let s = meja([P, C, J, K, K, K]); semua(s, [3, 0, 4, 0, 0, 0]); assert.equal(I.lengkap(s), true); I.tutup(s);
  assert.equal(s.fase, "pagi"); assert.equal(s.hidup[3], false); assert.deepEqual(s.cicip, [{ kursi: 0, penyusup: true }]); assert.equal(s.jagaLalu, 4);
  s = meja([P, C, J, K, K, K]); semua(s, [3, 4, 3, 0, 0, 0]); I.tutup(s); assert.ok(s.hidup.every(Boolean)); assert.deepEqual(s.cicip, [{ kursi: 4, penyusup: false }]);
  s = meja([P, C, J, K, K, K]); I.tutup(s); assert.ok(s.hidup.every(Boolean), "tidak ada ketukan = tidak ada kejadian"); assert.equal(s.jagaLalu, null);
});
test("malam pertama: 6, 7, 9, dan 10 orang belum ada yang sakit; 5, 7, dan 8 orang Pencicip belum mendapat hasil", () => {
  const isi = { 5: [P, C, J, K, K], 6: [P, P, C, J, K, K], 7: [P, P, C, J, K, K, K], 8: [P, P, C, J, K, K, K, K], 9: [P, P, P, C, J, K, K, K, K], 10: [P, P, P, C, J, K, K, K, K, K] };
  for (const [n, peran] of Object.entries(isi)) { const s = meja(peran); s.hari = 1; s.pilih[0] = n - 1; s.pilih[peran.indexOf(C)] = 0; I.tutup(s); assert.deepEqual([s.hidup[n - 1], s.cicip.length], [n != 5 && n != 8, n == 5 || n == 7 || n == 8 ? 0 : 1], n + " orang"); }
});
test("dua penyusup beda pilihan: terbanyak menang, seri diundi di antara pilihan mereka", () => {
  let s = meja([P, P, P, C, J, K, K, K, K]); semua(s, [5, 6, 6]); I.tutup(s); assert.equal(s.hidup[6], false);
  const kena = new Set(); for (let i = 0; i < 40; i++) { s = meja([P, P, C, J, K, K, K]); semua(s, [4, 5]); I.tutup(s, acak(i)); kena.add(s.hidup.indexOf(false)); }
  assert.deepEqual([...kena].sort(), [4, 5]);
});
test("Pencicip yang sakit perut malam itu tidak sempat mendapat hasil", () => {
  const s = meja([P, C, J, K, K]); semua(s, [1, 0]); I.tutup(s); assert.deepEqual(s.cicip, []);
});
test("suara: terbanyak pulang; seri, atau kalah banyak dari Lewati = tidak ada yang pulang", () => {
  let s = meja([K, P, C, J, K, K], "pilih"); semua(s, [1, 0, 1, 1, 0, -1]); I.tutup(s); assert.equal(s.hidup[1], false); assert.equal(s.menang, "kru"); assert.equal(s.fase, "tamat");
  s = meja([K, P, C, J, K, K], "pilih"); semua(s, [1, 0, 1, 0, -1, -1]); I.tutup(s); assert.ok(s.hidup.every(Boolean)); assert.equal(s.fase, "putusan");
  s = meja([K, P, C, J, K, K], "pilih"); semua(s, [1, -1, -1, -1]); I.tutup(s); assert.ok(s.hidup.every(Boolean));
  s = meja([K, P, C, J, K, K], "pilih"); semua(s, [undefined, 0]); I.tutup(s); assert.equal(s.hidup[0], false, "yang diam tidak dihitung");
});
test("menang: penyusup habis = kru; penyusup menyamai kru = penyusup; hari ke-10 lewat = penyusup", () => {
  let s = meja([P, C, J, K, K], "pilih"); s.hidup[3] = false; semua(s, [1, 0, 1]); I.tutup(s); assert.equal(s.menang, null); assert.equal(s.hidup[1], false);
  s = meja([P, C, J, K, K]); s.hidup[3] = s.hidup[4] = false; semua(s, [1]); I.tutup(s); assert.equal(s.menang, "penyusup"); assert.equal(s.fase, "tamat");
  s = meja([P, C, J, K, K], "pilih"); s.hari = I.HARI_AKHIR; I.tutup(s); assert.equal(s.menang, "penyusup");
});
test("urutan fase", () => {
  const s = I.buat([P, C, J, K, K]); const f = [s.fase]; for (let i = 0; i < 6; i++) { I.tutup(s); f.push(s.fase); }
  assert.deepEqual(f, ["peran", "malam", "pagi", "debat", "pilih", "putusan", "malam"]); assert.equal(s.hari, 2);
});
test("tampilan latihan tidak memuat peran orang lain sebelum tamat", () => {
  const s = meja([K, P, C, J, K, K]); const v = I.tampil(s, 0, ["a", "b", "c", "d", "e", "f"]);
  assert.equal(v.buka, undefined); assert.deepEqual(v.rahasia, { peran: 0, teman: [], cicip: [], jaga: null });
  assert.deepEqual(I.tampil(s, 2, []).rahasia.peran, 2);
});
test("ringkasan latihan sesudah tamat lengkap: korban, sasaran, suara, yang pulang, peran", () => {
  const s = meja([K, P, C, J, K, K], "malam"); semua(s, [1, 4, 1, 5, 1, 1]); I.tutup(s); s.fase = "pilih"; semua(s, [1, 0, 1, 1, undefined, 1]); I.tutup(s); const v = I.tampil(s, 0, []);
  assert.deepEqual([v.buka.riwayat[0].korban, v.buka.riwayat[0].sasaran, v.buka.riwayat[0].pulang, v.buka.riwayat[0].suara[0]], [4, 4, 1, 1]); assert.deepEqual(I.jeli(s)[0], [1, 1]);
});
test("simulasi: tiap jumlah orang, kedua pihak menang 45 sampai 55 persen", () => {
  const N = +(process.env.SIMULASI || 4000), hasil = {}, longgar = 150 / Math.sqrt(N); // 3 simpangan baku
  for (let n = 5; n <= 10; n++) { let kru = 0, hari = 0; for (let i = 0; i < N; i++) { const s = I.simulasi(n, acak(i * 7 + n)); assert.ok(s.menang); kru += s.menang === "kru"; hari += s.hari; } hasil[n] = [+(kru / N * 100).toFixed(1), +(hari / N).toFixed(1)]; }
  console.log("menang kru % dan rata-rata hari:", JSON.stringify(hasil));
  for (const [n, [k]] of Object.entries(hasil)) assert.ok(k > 45 - longgar && k < 55 + longgar, `${n} orang: kru ${k}%`);
});
