// Aturan Geser Kolam (kolam/geser-kolam/inti.js). Jalankan: node --test _uji/test_geser-kolam_inti.mjs
// API: baru(tingkat, benih), bisa(s,i), geser(s,i)->{ok,pindah,selesai}, urungkan(s), ulang(s), selesai(s), pas(s,i),
// bisaSelesai(papan,n), rencana(papan,n)->[ketukan], petunjuk(s)->i, bintang(s), simpanan(s), dariSimpanan(d), CONFIG.hadiah.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const G = createRequire(import.meta.url)("../kolam/geser-kolam/inti.js");
const TINGKAT = { mudah: 3, sedang: 4, sulit: 5 };
const rapi = (n) => Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n));
// papan buatan tangan: mulai dari rapi lalu lubang ditukar dengan petak di sebelahnya (selalu sah, jadi selalu bisa diselesaikan)
function dari(tingkat, tukar) {
  const s = G.baru(tingkat, 1); s.papan = rapi(s.n);
  for (const i of tukar) { const h = s.papan.indexOf(0); assert.ok(Math.abs(h - i) === 1 || Math.abs(h - i) === s.n, "petak " + i + " di sebelah lubang"); s.papan[h] = s.papan[i]; s.papan[i] = 0; }
  return s;
}

test("hadiah mati", () => assert.equal(G.CONFIG.hadiah, false));

test("baru: ukuran per tingkat, isi lengkap, belum selesai, benih sama = acakan sama", () => {
  for (const [t, n] of Object.entries(TINGKAT)) {
    const a = G.baru(t, 12345), b = G.baru(t, 12345), c = G.baru(t, 54321);
    assert.equal(a.n, n);
    assert.deepEqual([...a.papan].sort((x, y) => x - y), Array.from({ length: n * n }, (_, i) => i));
    assert.deepEqual(a.papan, b.papan);
    assert.notDeepEqual(a.papan, c.papan);
    assert.equal(G.selesai(a), false);
    assert.equal(a.langkah, 0);
  }
  assert.equal(G.baru("ngawur", 1), null);
});

test("bisaSelesai: papan rapi ya, dua keping ditukar tidak", () => {
  for (const n of [3, 4, 5]) {
    const p = rapi(n); assert.equal(G.bisaSelesai(p, n), true);
    [p[0], p[1]] = [p[1], p[0]]; assert.equal(G.bisaSelesai(p, n), false);
  }
});

test("setiap acakan bisa diselesaikan: rencana dijalankan sampai gambar utuh (300 benih per tingkat)", () => {
  for (const [t, n] of Object.entries(TINGKAT)) {
    let terpanjang = 0;
    for (let benih = 1; benih <= 300; benih++) {
      const s = G.baru(t, benih * 2654435761 >>> 0);
      assert.equal(G.bisaSelesai(s.papan, n), true, t + " benih " + benih + " paritas");
      const r = G.rencana(s.papan, n);
      assert.ok(Array.isArray(r) && r.length > 0, t + " benih " + benih + " punya rencana");
      for (const i of r) assert.ok(G.geser(s, i).ok, t + " benih " + benih + " ketukan sah");
      assert.equal(G.selesai(s), true, t + " benih " + benih + " selesai");
      terpanjang = Math.max(terpanjang, r.length);
    }
    assert.ok(terpanjang < n * n * n * 6, t + " rencana terpanjang wajar: " + terpanjang);
  }
});

test("rencana 3x3 adalah jalan terpendek", () => {
  // lubang digeser 2 kali dari rapi: terpendek = 2
  const s = dari("mudah", [7, 6]);
  assert.equal(G.rencana(s.papan, 3).length, 2);
  // posisi terkenal 31 langkah (terjauh di 3x3): 8 6 7 / 2 5 4 / 3 . 1
  assert.equal(G.rencana([8, 6, 7, 2, 5, 4, 3, 0, 1], 3).length, 31);
});

test("rencana cukup cepat untuk HP (3x3 terjauh dan 5x5 di bawah 300 ms di laptop)", () => {
  let t = performance.now(); G.rencana([8, 6, 7, 2, 5, 4, 3, 0, 1], 3); assert.ok(performance.now() - t < 300, "3x3 " + (performance.now() - t));
  t = performance.now(); G.rencana(G.baru("sulit", 77).papan, 5); assert.ok(performance.now() - t < 300, "5x5 " + (performance.now() - t));
});

test("geser: hanya keping sebaris atau sekolom dengan lubang; satu deret ikut bergeser", () => {
  const s = dari("sedang", [14]); // baris bawah: 13 14 . 15
  assert.equal(G.bisa(s, 14), false); assert.equal(G.bisa(s, 0), false); assert.equal(G.bisa(s, 9), false);
  assert.equal(G.geser(s, 9).ok, false); assert.equal(s.langkah, 0);
  assert.equal(G.bisa(s, 12), true); assert.equal(G.bisa(s, 2), true);
  const h = G.geser(s, 12); // 13 14 . 15 -> . 13 14 15
  assert.equal(h.ok, true); assert.deepEqual(h.pindah.sort((a, b) => a - b), [13, 14]);
  assert.deepEqual(s.papan.slice(12), [0, 13, 14, 15]);
  assert.equal(s.langkah, 2, "tiap keping yang bergeser dihitung satu langkah");
  G.geser(s, 0); // kolom kiri turun
  assert.deepEqual([s.papan[0], s.papan[4], s.papan[8], s.papan[12]], [0, 1, 5, 9]);
  assert.equal(s.langkah, 5);
  assert.equal(G.geser(s, -1).ok, false); assert.equal(G.geser(s, 16).ok, false); assert.equal(G.geser(s, 1.5).ok, false);
});

test("geser terakhir melaporkan selesai; sesudah selesai tidak bisa digeser", () => {
  const s = dari("mudah", [7]);
  const h = G.geser(s, 8);
  assert.equal(h.selesai, true); assert.equal(G.selesai(s), true);
  assert.equal(G.geser(s, 7).ok, false);
});

test("pas: keping di tempatnya", () => {
  const s = dari("mudah", [7]);
  assert.equal(G.pas(s, 0), true); assert.equal(G.pas(s, 8), false); assert.equal(G.pas(s, 7), false);
});

test("urungkan mengembalikan papan dan hitungan langkah", () => {
  const s = G.baru("sedang", 99), awal = [...s.papan];
  const bisa = [...Array(16).keys()].filter((i) => G.bisa(s, i));
  G.geser(s, bisa[0]); G.geser(s, [...Array(16).keys()].filter((i) => G.bisa(s, i))[1]);
  assert.equal(G.urungkan(s), true); assert.equal(G.urungkan(s), true);
  assert.deepEqual(s.papan, awal); assert.equal(s.langkah, 0);
  assert.equal(G.urungkan(s), false);
});

test("ulang: acakan yang sama, hitungan kembali nol", () => {
  const s = G.baru("sulit", 7), awal = [...s.papan];
  G.geser(s, [...Array(25).keys()].find((i) => G.bisa(s, i))); s.detik = 50; G.petunjuk(s);
  const u = G.ulang(s);
  assert.deepEqual(u.papan, awal); assert.equal(u.langkah, 0); assert.equal(u.detik, 0); assert.equal(u.petunjuk, 0); assert.equal(u.benih, 7);
});

test("petunjuk: diikuti terus pasti selesai, dan dihitung", () => {
  for (const t of Object.keys(TINGKAT)) {
    const s = G.baru(t, 2024); let jaga = 0;
    while (!G.selesai(s)) { const i = G.petunjuk(s); assert.ok(G.geser(s, i).ok); assert.ok(++jaga < 2000, t); }
    assert.equal(s.petunjuk, jaga);
  }
});

test("petunjuk tetap benar sesudah pemain melangkah sendiri", () => {
  const s = G.baru("sedang", 5);
  G.petunjuk(s);
  G.geser(s, [...Array(16).keys()].filter((i) => G.bisa(s, i)).pop()); // langkah sendiri, mungkin bukan saran
  let jaga = 0;
  while (!G.selesai(s)) { assert.ok(G.geser(s, G.petunjuk(s)).ok); assert.ok(++jaga < 2000); }
  assert.equal(G.petunjuk(s), -1, "sudah selesai: tidak ada petunjuk");
});

test("bintang: dari jumlah langkah; memakai petunjuk paling banyak dua", () => {
  for (const t of Object.keys(TINGKAT)) {
    const s = G.baru(t, 3), [b3, b2] = G.BATAS[t];
    assert.ok(b3 < b2);
    s.langkah = b3; assert.equal(G.bintang(s), 3);
    s.langkah = b3 + 1; assert.equal(G.bintang(s), 2);
    s.langkah = b2 + 1; assert.equal(G.bintang(s), 1);
    s.langkah = 1; s.petunjuk = 1; assert.equal(G.bintang(s), 2);
  }
});

test("simpanan bolak-balik utuh", () => {
  const s = G.baru("sedang", 4242);
  G.geser(s, [...Array(16).keys()].find((i) => G.bisa(s, i))); s.detik = 33; G.petunjuk(s);
  const d = G.dariSimpanan(JSON.parse(JSON.stringify(G.simpanan(s))));
  assert.deepEqual(d.papan, s.papan); assert.equal(d.langkah, s.langkah); assert.equal(d.detik, 33); assert.equal(d.petunjuk, 1);
  assert.equal(d.benih, 4242); assert.equal(d.tingkat, "sedang");
  assert.equal(G.urungkan(d), true); assert.deepEqual(d.papan, G.baru("sedang", 4242).papan);
});

test("simpanan rusak atau diubah ditolak", () => {
  const baik = () => JSON.parse(JSON.stringify(G.simpanan(G.baru("mudah", 11))));
  assert.ok(G.dariSimpanan(baik()));
  const rusak = [null, 5, "x", [], {}, { ...baik(), v: 2 }, { ...baik(), tingkat: "<img>" }, { ...baik(), tingkat: "sulit" },
    { ...baik(), benih: -1 }, { ...baik(), benih: "1" }, { ...baik(), papan: "123456780" }, { ...baik(), papan: [1, 2, 3] },
    { ...baik(), papan: [1, 1, 2, 3, 4, 5, 6, 7, 0] }, { ...baik(), papan: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { ...baik(), papan: [1, 2, 3, 4, 5, 6, 7, "8", 0] },
    { ...baik(), papan: [2, 1, 3, 4, 5, 6, 7, 8, 0] }, // tidak bisa diselesaikan
    { ...baik(), langkah: -1 }, { ...baik(), langkah: 1.5 }, { ...baik(), detik: "9" }, { ...baik(), detik: 1e9 }, { ...baik(), petunjuk: null }, { ...baik(), riwayat: "x" }];
  for (const d of rusak) assert.equal(G.dariSimpanan(d), null, JSON.stringify(d));
  // riwayat ngawur dibuang, permainannya tetap dipakai
  const d = G.dariSimpanan({ ...baik(), riwayat: [99, "a", -3] });
  assert.ok(d); assert.deepEqual(d.riwayat, []);
});
