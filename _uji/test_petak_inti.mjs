// Aturan & lawan komputer Petak Kolam (kolam/petak-kolam/inti.js). Jalankan: node --test _uji/test_petak_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const P = createRequire(import.meta.url)("../kolam/petak-kolam/inti.js");
const [ATAS, BAWAH, KIRI, KANAN] = [0, 1, 2, 3];
const main = (n, garis) => { const s = P.baru(n); let h; for (const e of garis) h = P.tarik(s, e); return { s, h }; };
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

test("papan n petak punya 2n(n+1) garis; petak pojok dan tengah punya 4 sisi berbeda", () => {
  for (const n of [3, 4, 5]) {
    const s = P.baru(n);
    assert.equal(s.garis.length, 2 * n * (n + 1));
    for (let k = 0; k < n * n; k++) assert.equal(new Set(P.sisi(n, k)).size, 4);
  }
  assert.throws(() => P.baru(1)); assert.throws(() => P.baru(9));
});
test("garis tepi menempel 1 petak, garis dalam 2 petak, dan cocok dengan sisi()", () => {
  const n = 3;
  for (let e = 0; e < 24; e++) {
    const ks = P.kotakDi(n, e);
    assert.ok(ks.length === 1 || ks.length === 2);
    for (const k of ks) assert.ok(P.sisi(n, k).includes(e));
  }
  const semua = []; for (let k = 0; k < 9; k++) semua.push(...P.sisi(n, k));
  assert.equal(new Set(semua).size, 24);
});
test("garis biasa: giliran pindah; garis yang sama ditolak", () => {
  const s = P.baru(3), a = P.tarik(s, 0);
  assert.equal(a.ok, true); assert.equal(a.lagi, false); assert.equal(s.giliran, 2);
  assert.equal(P.tarik(s, 0).ok, false); assert.equal(s.giliran, 2); assert.equal(s.langkah.length, 1);
  assert.equal(P.tarik(s, 99).ok, false); assert.equal(P.tarik(s, -1).ok, false); assert.equal(P.tarik(s, 1.5).ok, false);
});
test("menutup sisi keempat: dapat petak dan jalan lagi", () => {
  const [a, b, c, d] = P.sisi(3, 0);
  const { s, h } = main(3, [a, b, c, d]); // 1,2,1,2 -> pemain 2 menutup
  assert.deepEqual(h.kotak, [0]); assert.equal(h.pemain, 2); assert.equal(h.lagi, true);
  assert.equal(s.kotak[0], 2); assert.equal(s.skor[2], 1); assert.equal(s.giliran, 2);
});
test("satu garis menutup dua petak sekaligus", () => {
  const n = 3, k0 = P.sisi(n, 0), k1 = P.sisi(n, 1), tengah = k0[KANAN];
  assert.equal(tengah, k1[KIRI]);
  const lain = [k0[ATAS], k0[BAWAH], k0[KIRI], k1[ATAS], k1[BAWAH], k1[KANAN]];
  const { s, h } = main(n, [...lain, tengah]); // 6 garis bergantian, garis ke-7 oleh pemain 1
  assert.deepEqual([...h.kotak].sort(), [0, 1]); assert.equal(h.pemain, 1); assert.equal(s.skor[1], 2); assert.equal(s.giliran, 1);
});
test("semua garis terisi = selesai, jumlah skor = jumlah petak, tidak bisa menarik lagi", () => {
  const s = P.baru(3); let h;
  for (let e = 0; e < 24; e++) h = P.tarik(s, e);
  assert.equal(h.selesai, true); assert.equal(h.lagi, false); assert.equal(s.skor[1] + s.skor[2], 9);
  assert.ok(s.kotak.every((x) => x === 1 || x === 2));
  assert.equal(P.tarik(s, 0).ok, false);
  assert.equal(P.pemenang(s), s.skor[1] > s.skor[2] ? 1 : 2);
});
test("pemenang: seri bila skor sama", () => {
  const s = P.baru(4); s.skor = [0, 8, 8];
  assert.equal(P.pemenang(s), 0);
});
test("bangun ulang dari daftar garis; daftar rusak ditolak", () => {
  const { s } = main(4, [0, 5, 9, 22, 30]);
  const t = P.dariLangkah(4, s.langkah);
  assert.deepEqual(t, s);
  assert.equal(P.dariLangkah(4, [0, 0]), null);
  assert.equal(P.dariLangkah(4, [40]), null);
  assert.equal(P.dariLangkah(4, "x"), null);
  assert.equal(P.dariLangkah(99, []), null);
});
test("urungkan satu langkah (berdua) dan urungkan sampai giliranku (lawan komputer)", () => {
  const [a, b, c, d] = P.sisi(3, 0);
  const { s } = main(3, [a, b, c, d, 20]); // 1,2,1,2(tutup),2
  assert.deepEqual(s.oleh, [1, 2, 1, 2, 2]);
  assert.deepEqual(P.urungkan(s).langkah, [a, b, c, d]);
  const t = P.urungkan(s, 1); // buang dua langkah pemain 2, lalu satu langkah pemain 1
  assert.deepEqual(t.langkah, [a, b]); assert.equal(t.giliran, 1); assert.equal(t.skor[2], 0);
  assert.equal(P.urungkan(P.baru(3)), null);
  assert.equal(P.urungkan(main(3, [5]).s, 2), null); // pemain 2 belum pernah jalan
});
for (const lv of ["mudah", "sedang"]) {
  test(`${lv}: komputer selalu menutup petak yang tinggal satu sisi`, () => {
    for (let i = 0; i < 20; i++) {
      const [a, b, c, d] = P.sisi(4, 5);
      const { s } = main(4, [a, 0, b, 1, c]); // petak 5 bersisi tiga, giliran pemain 2
      assert.equal(P.langkahKomputer(s, lv, rng(i + 1)), d);
    }
  });
}
test("sedang: selama ada garis aman, tidak pernah memberi sisi ketiga", () => {
  for (let seed = 1; seed <= 15; seed++) {
    const s = P.baru(4), acak = rng(seed);
    for (;;) {
      const adaAman = s.garis.some((g, e) => !g && P.kotakDi(4, e).every((k) => P.terisi(s, k) < 2));
      const adaTutup = s.garis.some((g, e) => !g && P.kotakDi(4, e).some((k) => P.terisi(s, k) === 3));
      if (!adaAman || adaTutup) break;
      const e = P.langkahKomputer(s, "sedang", acak);
      assert.ok(P.kotakDi(4, e).every((k) => P.terisi(s, k) < 2), "memberi sisi ketiga padahal ada garis aman");
      P.tarik(s, e);
    }
  }
});
test("sedang: kalau terpaksa, melepas rantai terpendek", () => {
  const rugi = (s, e) => { const t = JSON.parse(JSON.stringify(s)); P.tarik(t, e); let r = 0;
    for (;;) { const x = t.garis.findIndex((g, i) => !g && P.kotakDi(t.n, i).some((k) => P.terisi(t, k) === 3)); if (x < 0) return r; r += P.tarik(t, x).kotak.length; } };
  let diuji = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = P.baru(4), acak = rng(seed);
    // main aman sampai tidak ada lagi garis aman dan tidak ada petak yang bisa ditutup
    while (s.garis.some((g, e) => !g && P.kotakDi(4, e).every((k) => P.terisi(s, k) < 2))) P.tarik(s, P.langkahKomputer(s, "sedang", acak));
    if (s.selesai || s.garis.some((g, e) => !g && P.kotakDi(4, e).some((k) => P.terisi(s, k) === 3))) continue;
    const e = P.langkahKomputer(s, "sedang", acak), min = Math.min(...s.garis.map((g, i) => (g ? Infinity : rugi(s, i))));
    assert.equal(rugi(s, e), min); diuji++;
  }
  assert.ok(diuji >= 8, "posisi terpaksa yang teruji hanya " + diuji);
});
test("komputer lawan komputer: selalu selesai, garis tidak pernah dobel, di bawah 50 ms per langkah (5x5)", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = P.baru(5), acak = rng(seed);
    let jaga = 0;
    while (!s.selesai) {
      const t0 = performance.now(), e = P.langkahKomputer(s, s.giliran === 1 ? "sedang" : "mudah", acak);
      assert.ok(performance.now() - t0 < 50, "terlalu lama");
      assert.equal(s.garis[e], 0); assert.equal(P.tarik(s, e).ok, true);
      assert.ok(++jaga <= 60);
    }
    assert.equal(s.skor[1] + s.skor[2], 25);
    assert.equal(P.langkahKomputer(s, "sedang"), -1);
  }
});
test("sedang lebih sering menang daripada mudah", () => {
  let menang = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = P.baru(4), acak = rng(seed * 7), sedang = seed % 2 ? 1 : 2;
    while (!s.selesai) P.tarik(s, P.langkahKomputer(s, s.giliran === sedang ? "sedang" : "mudah", acak));
    if (P.pemenang(s) === sedang) menang++;
  }
  assert.ok(menang >= 22, "sedang hanya menang " + menang + " dari 30");
});
test("config hadiah mati", () => { assert.equal(P.CONFIG.hadiah, false); });
