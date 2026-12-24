// Aturan & lawan komputer Dam Koi (kolam/dam/inti.js). Jalankan: node --test _uji/test_dam_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const D = createRequire(import.meta.url)("../kolam/dam/inti.js");
const q = (r, c) => r * 8 + c;
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
// papan buatan: daftar [baris, kolom, isi]
const atur = (isi, giliran = 1) => { const s = D.baru(); s.papan.fill(0); for (const [r, c, v] of isi) s.papan[q(r, c)] = v; s.giliran = giliran; return s; };

test("hadiah mati", () => assert.equal(D.CONFIG.hadiah, false));
test("awal: 12 bidak per pemain di petak gelap, pemain 1 di bawah dan jalan duluan", () => {
  const s = D.baru();
  assert.deepEqual(D.hitung(s.papan), [0, 12, 12]);
  s.papan.forEach((v, i) => { if (v) assert.equal(((i >> 3) + (i & 7)) & 1, 1); });
  assert.equal(s.papan[q(7, 0)], 1); assert.equal(s.papan[q(0, 1)], 2); assert.equal(s.giliran, 1);
  assert.equal(D.langkahSah(s).length, 7);
});
test("bidak biasa hanya maju serong satu petak; mundur dan lurus ditolak", () => {
  const s = D.baru();
  assert.equal(D.jalan(s, q(5, 0), q(3, 2)).ok, false);
  assert.equal(D.jalan(s, q(5, 0), q(4, 0)).ok, false);
  assert.equal(D.jalan(s, q(5, 0), q(4, 1)).ok, true);
  assert.equal(s.giliran, 2);
  assert.equal(D.jalan(s, q(2, 1), q(1, 0)).ok, false); // pemain 2 maju = ke bawah
  assert.equal(D.jalan(s, q(2, 1), q(3, 0)).ok, true);
  const t = atur([[4, 3, 1], [0, 1, 2]]);
  assert.deepEqual(D.langkahSah(t).map((m) => m.ke).sort(), [q(3, 2), q(3, 4)]);
});
test("makan: melompati lawan, lawan hilang", () => {
  const s = atur([[4, 3, 1], [3, 4, 2], [0, 1, 2]]);
  const h = D.jalan(s, q(4, 3), q(2, 5));
  assert.equal(h.ok, true); assert.equal(h.makan, q(3, 4));
  assert.equal(s.papan[q(3, 4)], 0); assert.equal(s.papan[q(2, 5)], 1); assert.deepEqual(D.hitung(s.papan), [0, 1, 1]);
});
test("makan wajib: langkah biasa ditolak, hanya bidak yang bisa makan yang boleh jalan", () => {
  const s = atur([[4, 3, 1], [6, 1, 1], [3, 4, 2], [0, 1, 2]]);
  assert.ok(D.langkahSah(s).every((m) => m.makan >= 0 && m.dari === q(4, 3)));
  assert.equal(D.jalan(s, q(6, 1), q(5, 0)).ok, false);
  assert.equal(D.jalan(s, q(4, 3), q(3, 2)).ok, false);
});
test("bidak biasa tidak makan mundur; tidak melompati kawan atau ke petak terisi", () => {
  assert.ok(D.langkahSah(atur([[3, 2, 1], [4, 3, 2], [0, 7, 2]])).every((m) => m.makan < 0));
  assert.ok(D.langkahSah(atur([[4, 3, 1], [3, 4, 1], [0, 1, 2]])).every((m) => m.makan < 0));
  assert.ok(D.langkahSah(atur([[4, 3, 1], [3, 4, 2], [2, 5, 2]])).every((m) => m.makan < 0));
});
test("makan beruntun: giliran tidak pindah, hanya bidak yang sama yang boleh lanjut", () => {
  const s = atur([[6, 1, 1], [6, 5, 1], [5, 2, 2], [3, 4, 2], [0, 1, 2]]);
  const h = D.jalan(s, q(6, 1), q(4, 3));
  assert.equal(h.lagi, true); assert.equal(s.giliran, 1); assert.equal(s.rantai, q(4, 3));
  assert.equal(D.jalan(s, q(6, 5), q(5, 4)).ok, false);
  assert.deepEqual(D.langkahSah(s).map((m) => [m.dari, m.ke]), [[q(4, 3), q(2, 5)]]);
  const h2 = D.jalan(s, q(4, 3), q(2, 5));
  assert.equal(h2.lagi, false); assert.equal(s.giliran, 2); assert.equal(s.rantai, -1);
  assert.deepEqual(s.oleh, [1, 1]);
});
test("sampai baris ujung jadi Raja; Raja jalan dan makan mundur, tetap satu petak", () => {
  const s = atur([[1, 2, 1], [7, 0, 2], [7, 6, 2]]);
  const h = D.jalan(s, q(1, 2), q(0, 3));
  assert.equal(h.naik, true); assert.equal(s.papan[q(0, 3)], 3);
  const t = atur([[2, 3, 3], [3, 4, 2], [0, 7, 2]]);
  assert.deepEqual(D.langkahSah(t).map((m) => m.ke), [q(4, 5)]); // makan mundur
  const u = atur([[4, 3, 3], [0, 1, 2]]);
  assert.deepEqual(D.langkahSah(u).map((m) => m.ke).sort((a, b) => a - b), [q(3, 2), q(3, 4), q(5, 2), q(5, 4)]);
  const v = atur([[5, 2, 2], [6, 3, 4], [0, 1, 1]], 2); // pemain 2 naik Raja di baris 7
  v.papan[q(6, 3)] = 2; assert.equal(D.jalan(v, q(6, 3), q(7, 4)).naik, true); assert.equal(v.papan[q(7, 4)], 4);
});
test("bidak yang naik Raja saat makan berhenti di situ (tidak lanjut makan)", () => {
  const s = atur([[2, 1, 1], [1, 2, 2], [1, 4, 2], [5, 0, 2]]);
  const h = D.jalan(s, q(2, 1), q(0, 3));
  assert.equal(h.naik, true); assert.equal(h.lagi, false); assert.equal(s.giliran, 2);
});
test("kalah bila bidak habis", () => {
  const s = atur([[4, 3, 1], [3, 4, 2]]);
  const h = D.jalan(s, q(4, 3), q(2, 5));
  assert.equal(h.selesai, true); assert.equal(s.pemenang, 1); assert.equal(s.sebab, "habis");
  assert.equal(D.jalan(s, q(2, 5), q(1, 4)).ok, false);
});
test("kalah bila tidak bisa jalan", () => {
  // bidak 2 di (3,0) terkunci: (4,1) terisi dan petak lompatan (5,2) juga terisi
  const s = atur([[3, 0, 2], [4, 1, 1], [5, 2, 1], [7, 6, 1]]);
  const h = D.jalan(s, q(7, 6), q(6, 7));
  assert.equal(h.selesai, true); assert.equal(s.pemenang, 1); assert.equal(s.sebab, "buntu");
});
test("seri: 40 langkah berturut tanpa makan dan tanpa bidak biasa maju; bidak biasa maju mengulang hitungan", () => {
  const s = atur([[7, 0, 3], [0, 7, 4], [5, 6, 1]]);
  const bolak = [[q(7, 0), q(6, 1)], [q(0, 7), q(1, 6)], [q(6, 1), q(7, 0)], [q(1, 6), q(0, 7)]];
  for (let i = 0; i < 10; i++) assert.equal(D.jalan(s, ...bolak[i % 4]).ok, true);
  assert.equal(s.sepi, 10);
  D.jalan(s, q(6, 1), q(7, 0)); D.jalan(s, q(1, 6), q(0, 7)); // kembali ke pojok (12 langkah Raja)
  assert.equal(D.jalan(s, q(5, 6), q(4, 7)).ok, true); assert.equal(s.sepi, 0); // bidak biasa maju
  D.jalan(s, q(0, 7), q(1, 6));
  const bolak2 = [[q(7, 0), q(6, 1)], [q(1, 6), q(0, 7)], [q(6, 1), q(7, 0)], [q(0, 7), q(1, 6)]];
  for (let i = 0; i < 38; i++) { assert.equal(D.jalan(s, ...bolak2[i % 4]).ok, true); assert.equal(s.selesai, false); }
  assert.equal(D.jalan(s, ...bolak2[38 % 4]).selesai, true);
  assert.equal(s.pemenang, 0); assert.equal(s.sebab, "seri");
});
test("dariLangkah membangun ulang papan yang sama; daftar rusak = null", () => {
  const s = D.baru(), acak = rng(7);
  for (let i = 0; i < 60 && !s.selesai; i++) { const m = D.langkahKomputer(s, "mudah", acak); D.jalan(s, m.dari, m.ke); }
  const t = D.dariLangkah(s.langkah);
  assert.deepEqual(t.papan, s.papan); assert.equal(t.giliran, s.giliran); assert.equal(t.rantai, s.rantai); assert.equal(t.sepi, s.sepi);
  assert.equal(D.dariLangkah([q(5, 0) * 64 + q(3, 2)]), null);
  assert.equal(D.dariLangkah([1.5]), null); assert.equal(D.dariLangkah([-1]), null); assert.equal(D.dariLangkah([99999]), null);
  assert.equal(D.dariLangkah("abc"), null); assert.equal(D.dariLangkah(null), null);
  assert.equal(D.dariLangkah(new Array(5000).fill(0)), null);
});
test("urungkan: kembali ke giliranku (balasan lawan ikut batal), makan beruntun batal utuh", () => {
  const s = D.baru();
  D.jalan(s, q(5, 0), q(4, 1)); D.jalan(s, q(2, 1), q(3, 0));
  const t = D.urungkan(s, 1);
  assert.equal(t.langkah.length, 0); assert.equal(t.giliran, 1);
  assert.equal(D.urungkan(D.baru(), 1), null);
  const u = D.baru(); D.jalan(u, q(5, 0), q(4, 1));
  assert.equal(D.urungkan(u, 0).langkah.length, 0); // berdua: satu giliran terakhir
  // makan beruntun (dua langkah berturut oleh pemain yang sama) batal utuh
  let ketemu = false;
  for (let seed = 1; seed < 40 && !ketemu; seed++) {
    const x = D.baru(), acak = rng(seed);
    while (!x.selesai) {
      const m = D.langkahKomputer(x, "mudah", acak); D.jalan(x, m.dari, m.ke);
      const n = x.oleh.length;
      if (n > 2 && x.rantai < 0 && x.oleh[n - 1] === x.oleh[n - 2] && x.oleh[n - 3] !== x.oleh[n - 1]) {
        const y = D.urungkan(x, 0);
        assert.equal(y.langkah.length, n - 2); assert.equal(y.giliran, x.oleh[n - 1]); assert.equal(y.rantai, -1);
        ketemu = true; break;
      }
    }
  }
  assert.ok(ketemu);
});
test("komputer selalu memilih langkah sah dan patuh makan wajib (Mudah dan Sedang), permainan selalu berakhir", () => {
  for (const [a, b, seed] of [["mudah", "mudah", 1], ["sedang", "mudah", 2], ["mudah", "sedang", 3]]) {
    const s = D.baru(), acak = rng(seed); let n = 0;
    while (!s.selesai) {
      const sah = D.langkahSah(s), m = D.langkahKomputer(s, s.giliran === 1 ? a : b, acak);
      assert.ok(sah.some((x) => x.dari === m.dari && x.ke === m.ke));
      if (sah[0].makan >= 0) assert.ok(m.makan >= 0);
      assert.equal(D.jalan(s, m.dari, m.ke).ok, true);
      assert.ok(++n < 4000);
    }
    assert.ok(["habis", "buntu", "seri"].includes(s.sebab));
  }
});
test("Sedang mengambil makan beruntun yang lebih untung dan tidak menyodorkan bidak gratis", () => {
  // dua pilihan makan: kiri dapat 1, kanan dapat 2 (beruntun)
  const s = atur([[6, 3, 1], [5, 2, 2], [5, 4, 2], [3, 6, 2], [0, 1, 2]]);
  assert.equal(D.langkahKomputer(s, "sedang", rng(1)).ke, q(4, 5));
  // maju ke (4,3) akan dimakan (3,4); Sedang memilih yang lain
  const t = atur([[5, 2, 1], [7, 0, 1], [3, 4, 2], [0, 1, 2], [0, 5, 2]]);
  for (let i = 1; i < 6; i++) assert.notEqual(D.langkahKomputer(t, "sedang", rng(i)).ke, q(4, 3));
});
test("Sedang jauh lebih kuat dari Mudah dan tiap langkah di bawah 300 ms", () => {
  let menang = 0, terlama = 0;
  for (let g = 0; g < 10; g++) {
    const s = D.baru(), acak = rng(100 + g); const sedang = g % 2 ? 1 : 2;
    while (!s.selesai) {
      let m;
      if (s.giliran === sedang) { const t0 = performance.now(); m = D.langkahKomputer(s, "sedang", acak); terlama = Math.max(terlama, performance.now() - t0); }
      else m = D.langkahKomputer(s, "mudah", acak);
      D.jalan(s, m.dari, m.ke);
    }
    if (s.pemenang === sedang) menang++;
  }
  assert.ok(menang >= 9, "Sedang menang " + menang + " dari 10");
  assert.ok(terlama < 300, "langkah terlama " + terlama.toFixed(1) + " ms");
  console.log("  Sedang menang " + menang + "/10 lawan Mudah, langkah terlama " + terlama.toFixed(1) + " ms");
});

/* ---------- main jarak jauh: kabar dari HP teman (langkah atau daftar langkah) selalu diperiksa di sini ---------- */
test("langkahTeman: hanya bilangan langkah sah saat giliran teman", () => {
  const s = D.baru(), maju = q(5, 0) * 64 + q(4, 1);
  assert.deepEqual(D.langkahTeman(s, maju, 2), { dari: q(5, 0), ke: q(4, 1), makan: -1 });
  assert.equal(D.langkahTeman(s, maju, 1), null); // ini giliranku sendiri
  assert.equal(D.langkahTeman(s, q(5, 0) * 64 + q(3, 2), 2), null);
  for (const x of [null, undefined, "2592", 1.5, -1, 4096 + maju, NaN, {}, [maju], { d: 40, k: 33 }]) assert.equal(D.langkahTeman(s, x, 2), null);
  assert.equal(s.langkah.length, 0);
  // di tengah makan beruntun teman, hanya bidak yang sama yang boleh lanjut
  const r = atur([[6, 1, 1], [6, 5, 1], [5, 2, 2], [3, 4, 2], [0, 1, 2]]); D.jalan(r, q(6, 1), q(4, 3));
  assert.equal(D.langkahTeman(r, q(6, 5) * 64 + q(5, 4), 2), null);
  assert.equal(D.langkahTeman(r, q(4, 3) * 64 + q(2, 5), 2).ke, q(2, 5));
});
test("teruskan: daftar teman hanya diterima kalau sah, lebih panjang, dan awalnya sama dengan daftarku", () => {
  const s = D.baru(); D.jalan(s, q(5, 0), q(4, 1));
  const t = D.dariLangkah(s.langkah); D.jalan(t, q(2, 1), q(3, 0));
  assert.deepEqual(D.teruskan(s, t.langkah).papan, t.papan);
  assert.equal(D.teruskan(t, t.langkah), null); // sama panjang
  assert.equal(D.teruskan(t, s.langkah), null); // lebih pendek
  const lain = D.baru(); D.jalan(lain, q(5, 2), q(4, 1)); D.jalan(lain, q(2, 1), q(3, 0));
  assert.equal(D.teruskan(s, lain.langkah), null); // mengubah langkah yang sudah terjadi
  assert.equal(D.teruskan(s, s.langkah.concat(1)), null); assert.equal(D.teruskan(s, null), null); assert.equal(D.teruskan(s, "abc"), null);
  assert.equal(s.langkah.length, 1);
});
