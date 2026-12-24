// Aturan & lawan komputer Mancala Dua Baris (kolam/mancala/inti.js). Jalankan: node --test _uji/test_mancala_inti.mjs
// Papan 14 kotak: 0..5 lubang pemain 0, 6 lumbung pemain 0, 7..12 lubang pemain 1, 13 lumbung pemain 1. Seberang i = 12 - i.
// API: awal(), langkahSah(s), main(s,i)->{state,jejak,hasil:"lagi"|"tangkap"|"ganti"}, pemenang(s), cekState(s),
// pilihKomputer(s,"mudah"|"sedang"|"sulit",acak), petunjuk(s), CONFIG.hadiah.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const M = createRequire(import.meta.url)("../kolam/mancala/inti.js");
const st = (lubang, giliran = 0) => ({ lubang, giliran, selesai: false });
const jumlah = (s) => s.lubang.reduce((a, b) => a + b, 0);
function acakBerbenih(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("awal: 2 x 6 lubang berisi 4, lumbung kosong, 48 biji, hadiah mati", () => {
  const s = M.awal();
  assert.deepEqual(s.lubang, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(s.giliran, 0); assert.equal(s.selesai, false);
  assert.deepEqual(M.langkahSah(s), [0, 1, 2, 3, 4, 5]);
  assert.equal(M.CONFIG.hadiah, false);
});

test("tabur satu putaran saja: biji terakhir di lubang berisi TIDAK jalan terus", () => {
  const h = M.main(M.awal(), 0);
  assert.deepEqual(h.state.lubang, [0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(h.hasil, "ganti"); assert.equal(h.state.giliran, 1);
  assert.deepEqual(h.jejak.map((j) => j.jenis), ["ambil", "taruh", "taruh", "taruh", "taruh"]);
});

test("biji terakhir di lumbung sendiri: main lagi", () => {
  const h = M.main(M.awal(), 2);
  assert.equal(h.state.lubang[6], 1); assert.equal(h.hasil, "lagi"); assert.equal(h.state.giliran, 0);
  const h1 = M.main(st([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], 1), 9);
  assert.equal(h1.state.lubang[13], 1); assert.equal(h1.hasil, "lagi"); assert.equal(h1.state.giliran, 1);
});

test("lumbung lawan dilewati saat menabur", () => {
  const h = M.main(st([1, 1, 1, 1, 1, 10, 0, 5, 5, 5, 5, 5, 5, 3]), 5);
  assert.equal(h.state.lubang[13], 3);
  assert.deepEqual(h.state.lubang, [2, 2, 2, 1, 1, 0, 1, 6, 6, 6, 6, 6, 6, 3]);
  const h1 = M.main(st([5, 5, 5, 5, 5, 5, 2, 1, 1, 1, 1, 1, 9, 0], 1), 12);
  assert.equal(h1.state.lubang[6], 2); assert.equal(h1.state.lubang[13], 1); assert.equal(h1.state.lubang[8], 2);
});

test("biji terakhir di lubang sendiri yang kosong dan seberangnya berisi: ambil keduanya", () => {
  const h = M.main(st([1, 0, 3, 3, 3, 3, 2, 3, 3, 3, 3, 7, 3, 0]), 0);
  assert.equal(h.hasil, "tangkap");
  assert.equal(h.state.lubang[1], 0); assert.equal(h.state.lubang[11], 0); assert.equal(h.state.lubang[6], 10);
  assert.deepEqual(h.jejak[h.jejak.length - 1], { jenis: "tangkap", ke: 1, lawan: 11, n: 8 });
  assert.equal(h.state.giliran, 1); assert.equal(jumlah(h.state), 37);
});

test("seberang kosong: tidak ada tangkapan, biji tinggal di lubang", () => {
  const h = M.main(st([1, 0, 3, 3, 3, 3, 2, 3, 3, 3, 3, 0, 3, 0]), 0);
  assert.equal(h.hasil, "ganti"); assert.equal(h.state.lubang[1], 1); assert.equal(h.state.lubang[6], 2);
});

test("biji terakhir di lubang kosong LAWAN: tidak ada tangkapan", () => {
  const h = M.main(st([3, 3, 3, 3, 3, 2, 0, 0, 3, 3, 3, 3, 3, 0]), 5);
  assert.equal(h.hasil, "ganti"); assert.equal(h.state.lubang[7], 1); assert.equal(h.state.lubang[6], 1);
});

test("13 biji berputar penuh kembali ke lubang asal yang kosong: menangkap", () => {
  const h = M.main(st([13, 1, 1, 1, 1, 1, 0, 5, 5, 5, 5, 5, 5, 0]), 0);
  assert.equal(h.hasil, "tangkap"); assert.equal(h.state.lubang[0], 0); assert.equal(h.state.lubang[12], 0);
  assert.equal(h.state.lubang[6], 1 + 1 + 6);
});

test("satu sisi habis: sisa biji masuk lumbung pemilik sisi, permainan selesai", () => {
  const h = M.main(st([0, 0, 0, 0, 0, 1, 20, 2, 0, 3, 0, 0, 1, 21]), 5);
  assert.equal(h.state.selesai, true);
  assert.deepEqual(h.state.lubang, [0, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 0, 0, 27]);
  const sapu = h.jejak[h.jejak.length - 1];
  assert.equal(sapu.jenis, "sapu"); assert.equal(sapu.p, 1); assert.equal(sapu.n, 6);
  assert.deepEqual(sapu.dari, [{ i: 7, n: 2 }, { i: 9, n: 3 }, { i: 12, n: 1 }]);
  assert.equal(M.pemenang(h.state), 1);
  assert.deepEqual(M.langkahSah(h.state), []);
});

test("sisi LAWAN habis sesudah tangkapan: sisa milikku masuk lumbungku", () => {
  const h = M.main(st([1, 0, 2, 0, 0, 0, 20, 0, 0, 0, 0, 4, 0, 21]), 0);
  assert.equal(h.hasil, "tangkap"); assert.equal(h.state.selesai, true);
  assert.deepEqual(h.state.lubang, [0, 0, 0, 0, 0, 0, 27, 0, 0, 0, 0, 0, 0, 21]);
  assert.equal(M.pemenang(h.state), 0);
});

test("pemenang: seri = -1", () => {
  assert.equal(M.pemenang({ lubang: [0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 24], giliran: 0, selesai: true }), -1);
});

test("langkah tidak sah ditolak", () => {
  const s = M.awal();
  assert.throws(() => M.main(s, 7)); assert.throws(() => M.main(s, 6)); assert.throws(() => M.main(s, -1)); assert.throws(() => M.main(s, 2.5));
  assert.throws(() => M.main(st([0, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 8, 0]), 0));
  assert.throws(() => M.main({ lubang: [0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 24], giliran: 0, selesai: true }, 0));
});

test("main tidak mengubah state asal", () => {
  const s = M.awal(), salinan = JSON.stringify(s); M.main(s, 3);
  assert.equal(JSON.stringify(s), salinan);
});

test("cekState: menerima papan sah, menolak bentuk atau isi yang rusak", () => {
  assert.equal(M.cekState(M.awal()), true);
  assert.equal(M.cekState(M.main(M.awal(), 2).state), true);
  const rusak = [null, 5, "x", {}, { lubang: [4, 4], giliran: 0, selesai: false },
    st([5, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]), st([-1, 5, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 4]),
    st([3.5, 4.5, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]), st(["4", 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]),
    st([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], 2), st([0, 0, 0, 0, 0, 0, 24, 4, 4, 4, 4, 4, 4, 0]),
    { lubang: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], giliran: 0, selesai: true }];
  for (const r of rusak) assert.equal(M.cekState(r), false, JSON.stringify(r));
});

test("permainan acak selalu selesai dengan 48 biji dan giliran yang punya langkah", () => {
  const acak = acakBerbenih(7);
  for (let g = 0; g < 300; g++) {
    let s = M.awal(), n = 0;
    while (!s.selesai) {
      const sah = M.langkahSah(s); assert.ok(sah.length > 0);
      s = M.main(s, sah[Math.floor(acak() * sah.length)]).state;
      assert.equal(jumlah(s), 48); assert.ok(++n < 400);
    }
    assert.equal(s.lubang[6] + s.lubang[13], 48);
  }
});

test("komputer semua tingkat selalu memilih langkah sah", () => {
  const acak = acakBerbenih(3);
  for (const level of ["mudah", "sedang", "sulit"]) {
    let s = M.awal();
    for (let n = 0; n < 12 && !s.selesai; n++) {
      const i = M.pilihKomputer(s, level, acak);
      assert.ok(M.langkahSah(s).includes(i), level + " memilih " + i);
      s = M.main(s, i).state;
    }
  }
  assert.ok(M.langkahSah(M.awal()).includes(M.petunjuk(M.awal())));
  assert.equal(M.petunjuk({ lubang: [0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 24], giliran: 0, selesai: true }), null);
});

test("Sedang dan Sulit mengambil tangkapan besar yang tersedia", () => {
  const s = st([1, 0, 0, 1, 0, 0, 10, 0, 2, 2, 2, 12, 2, 16]);
  assert.equal(M.pilihKomputer(s, "sedang", acakBerbenih(1)), 0);
  assert.equal(M.pilihKomputer(s, "sulit", acakBerbenih(1)), 0);
  assert.equal(M.petunjuk(s), 0);
});

test("Mudah: acak yang condong ke langkah bagus (tidak selalu sama, paling sering yang terbaik)", () => {
  const s = st([1, 0, 0, 1, 0, 0, 10, 0, 2, 2, 2, 12, 2, 16]), acak = acakBerbenih(11), hitung = { 0: 0, 3: 0 };
  for (let k = 0; k < 400; k++) hitung[M.pilihKomputer(s, "mudah", acak)]++;
  assert.ok(hitung[0] > hitung[3], JSON.stringify(hitung)); assert.ok(hitung[3] > 20, JSON.stringify(hitung));
});

function tanding(a, b, benih) {
  const acak = acakBerbenih(benih); let s = M.awal();
  while (!s.selesai) s = M.main(s, M.pilihKomputer(s, s.giliran === 0 ? a : b, acak)).state;
  return M.pemenang(s);
}
test("Sulit mengalahkan Mudah, Sedang mengalahkan Mudah (20 tanding, gantian jalan dulu)", () => {
  let sulit = 0, sedang = 0;
  for (let k = 0; k < 10; k++) {
    if (tanding("sulit", "mudah", k + 1) === 0) sulit++; if (tanding("mudah", "sulit", k + 50) === 1) sulit++;
    if (tanding("sedang", "mudah", k + 100) === 0) sedang++; if (tanding("mudah", "sedang", k + 150) === 1) sedang++;
  }
  console.log("Sulit menang " + sulit + "/20, Sedang menang " + sedang + "/20 lawan Mudah");
  assert.ok(sulit >= 17, "sulit " + sulit); assert.ok(sedang >= 14, "sedang " + sedang);
});

test("Sulit (8 lapis) di bawah 300 ms per langkah sepanjang permainan", () => {
  let terlama = 0, total = 0, n = 0;
  for (let g = 0; g < 6; g++) {
    const acak = acakBerbenih(g + 21); let s = M.awal();
    while (!s.selesai) {
      const t = performance.now(), i = M.pilihKomputer(s, "sulit", acak), d = performance.now() - t;
      terlama = Math.max(terlama, d); total += d; n++;
      s = M.main(s, s.giliran === 0 ? i : M.pilihKomputer(s, "mudah", acak)).state;
    }
  }
  console.log("Sulit: terlama " + terlama.toFixed(1) + " ms, rata-rata " + (total / n).toFixed(1) + " ms dari " + n + " langkah");
  assert.ok(terlama < 300, "terlama " + terlama);
});
