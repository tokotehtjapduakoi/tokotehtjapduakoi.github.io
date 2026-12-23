// Aturan Congklak Koi (kolam/congklak/inti.js). Jalankan: node --test _uji/test_congklak_inti.mjs
// Indeks papan: 0..6 lubang pemain 0, 7 lumbung pemain 0, 8..14 lubang pemain 1, 15 lumbung pemain 1.
// Arah tabur: indeks naik (berlawanan jarum jam), lubang seberang i = 14 - i.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const C = createRequire(import.meta.url)("../kolam/congklak/inti.js");
const jumlah = (s) => s.lubang.reduce((a, b) => a + b, 0);
const papan = (lubang, giliran = 0) => ({ lubang: lubang.slice(), giliran, selesai: false });
const kosong = () => Array(16).fill(0);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test("papan awal: 7 biji di 14 lubang, lumbung kosong, 98 biji", () => {
  const s = C.awal();
  assert.equal(s.lubang.length, 16);
  for (let i = 0; i < 16; i++) assert.equal(s.lubang[i], i === 7 || i === 15 ? 0 : 7);
  assert.equal(jumlah(s), 98);
  assert.equal(s.giliran, 0);
});

test("langkah sah hanya lubang sendiri yang berisi", () => {
  const l = kosong(); l[2] = 3; l[5] = 1; l[9] = 4;
  assert.deepEqual(C.langkahSah(papan(l, 0)), [2, 5]);
  assert.deepEqual(C.langkahSah(papan(l, 1)), [9]);
  assert.throws(() => C.main(papan(l, 0), 3));
  assert.throws(() => C.main(papan(l, 0), 9));
});

test("tabur satu-satu ke lubang berikutnya; biji terakhir di lumbung sendiri = main lagi", () => {
  const l = kosong(); l[4] = 3; l[10] = 1;
  const r = C.main(papan(l, 0), 4);
  assert.deepEqual(r.state.lubang.slice(0, 8), [0, 0, 0, 0, 0, 1, 1, 1]);
  assert.equal(r.hasil, "lagi");
  assert.equal(r.state.giliran, 0);
});

test("melewati lumbung lawan", () => {
  const l = kosong(); l[14] = 3; l[3] = 1; // pemain 1 dari lubang 14: 15 (lumbung sendiri), 0, 1
  let r = C.main(papan(l, 1), 14);
  assert.equal(r.state.lubang[15], 1);
  assert.equal(r.state.lubang[0], 1);
  const l3 = kosong(); l3[13] = 3; l3[2] = 1; // pemain 1 dari 13: 14, 15, 0
  r = C.main(papan(l3, 1), 13);
  assert.equal(r.state.lubang[7], 0, "lumbung lawan tidak diisi");
  // pemain 0 dengan banyak biji: lumbung 15 dilewati
  const l4 = kosong(); l4[6] = 10; l4[12] = 1;
  r = C.main(papan(l4, 0), 6);
  assert.equal(r.state.lubang[15], 0);
  assert.equal(jumlah(r.state), 11);
});

test("jalan terus: biji terakhir jatuh di lubang berisi -> ambil semua dan lanjut", () => {
  const l = kosong(); l[0] = 2; l[2] = 3; l[12] = 1;
  // dari 0: taruh di 1, 2 (jadi 4) -> ambil 4: 3,4,5,6 -> 6 kosong di sisi sendiri -> tembak seberang 8 (0) -> 1 biji ke lumbung
  const r = C.main(papan(l, 0), 0);
  assert.ok(r.jejak.some((e) => e.jenis === "ambil" && e.dari === 2 && e.n === 4));
  assert.equal(r.state.lubang[2], 0);
  assert.equal(jumlah(r.state), 6);
});

test("tembak: biji terakhir di lubang kosong sendiri -> biji itu + isi seberang masuk lumbung", () => {
  const l = kosong(); l[1] = 2; l[11] = 5; l[12] = 1; // seberang 3 = 11
  const r = C.main(papan(l, 0), 1);
  assert.equal(r.hasil, "tembak");
  assert.equal(r.state.lubang[3], 0);
  assert.equal(r.state.lubang[11], 0);
  assert.equal(r.state.lubang[7], 6);
  assert.equal(r.state.giliran, 1);
});

test("tembak ke seberang kosong: tetap satu biji masuk lumbung", () => {
  const l = kosong(); l[1] = 2; l[9] = 2;
  const r = C.main(papan(l, 0), 1);
  assert.equal(r.hasil, "tembak");
  assert.equal(r.state.lubang[7], 1);
  assert.equal(r.state.lubang[3], 0);
});

test("biji terakhir di lubang kosong lawan -> giliran pindah", () => {
  const l = kosong(); l[5] = 4; l[13] = 1; // 6, 7, 8, 9 -> 9 kosong milik lawan
  const r = C.main(papan(l, 0), 5);
  assert.equal(r.hasil, "ganti");
  assert.equal(r.state.lubang[9], 1);
  assert.equal(r.state.giliran, 1);
});

test("lawan tidak punya langkah -> giliran dilewati, kembali ke pemain", () => {
  const l = kosong(); l[2] = 1; l[5] = 2; // pemain 1 kosong
  const r = C.main(papan(l, 0), 5); // 6, 7 -> main lagi
  assert.equal(r.state.giliran, 0);
  const l2 = kosong(); l2[0] = 1; l2[5] = 1; l2[7] = 3;
  const r2 = C.main(papan(l2, 0), 0); // 1 kosong sendiri, seberang 13 kosong -> tembak 1 biji -> lawan kosong -> lewat
  assert.equal(r2.lewat, true);
  assert.equal(r2.state.giliran, 0);
  assert.equal(r2.state.selesai, false);
});

test("permainan selesai saat semua lubang kosong; pemenang = lumbung terbanyak", () => {
  const l = kosong(); l[6] = 1; l[7] = 50; l[15] = 47;
  const r = C.main(papan(l, 0), 6);
  assert.equal(r.state.selesai, true);
  assert.equal(r.hasil, "selesai");
  assert.equal(C.pemenang(r.state), 0);
  const s = papan(kosong()); s.lubang[7] = 49; s.lubang[15] = 49; s.selesai = true;
  assert.equal(C.pemenang(s), -1);
  s.lubang[7] = 40; s.lubang[15] = 58;
  assert.equal(C.pemenang(s), 1);
});

test("main() tidak mengubah papan asli", () => {
  const s = C.awal(); const salin = s.lubang.slice();
  C.main(s, 3);
  assert.deepEqual(s.lubang, salin);
});

test("100 permainan acak: biji selalu 98 dan selalu tamat", () => {
  for (let g = 0; g < 100; g++) {
    const acak = rng(g + 1);
    let s = C.awal(), langkah = 0;
    while (!s.selesai) {
      const sah = C.langkahSah(s);
      assert.ok(sah.length > 0, "pemain giliran harus punya langkah");
      s = C.main(s, sah[Math.floor(acak() * sah.length)]).state;
      assert.equal(jumlah(s), 98);
      assert.ok(++langkah < 2000, "permainan harus tamat");
    }
    assert.equal(s.lubang[7] + s.lubang[15], 98);
  }
});

test("komputer selalu memilih langkah sah dan Sedang mengambil tembakan besar", () => {
  const s = C.awal();
  for (const lv of ["mudah", "sedang"]) assert.ok(C.langkahSah(s).includes(C.pilihKomputer(s, lv, rng(3))));
  const l = kosong(); l[1] = 2; l[11] = 9; l[0] = 1; l[8] = 1; l[13] = 1; // 1 -> tembak 10 biji
  assert.equal(C.pilihKomputer(papan(l, 0), "sedang", rng(1)), 1);
  assert.equal(C.petunjuk(papan(l, 0)), 1);
});

test("Sedang menang lebih sering dari langkah acak", () => {
  let menang = 0;
  for (let g = 0; g < 40; g++) {
    const acak = rng(100 + g);
    let s = C.awal(); s.giliran = g % 2;
    while (!s.selesai) {
      const sah = C.langkahSah(s);
      const i = s.giliran === 1 ? C.pilihKomputer(s, "sedang", acak) : sah[Math.floor(acak() * sah.length)];
      s = C.main(s, i).state;
    }
    if (C.pemenang(s) === 1) menang++;
  }
  assert.ok(menang >= 30, "menang " + menang + "/40");
});

test("Sulit: langkah sah, cepat (< 1,5 dtk di papan awal), dan tidak kalah telak dari Mudah", () => {
  const t0 = Date.now();
  assert.ok(C.langkahSah(C.awal()).includes(C.pilihKomputer(C.awal(), "sulit", () => 0)));
  assert.ok(Date.now() - t0 < 1500, "terlalu lambat: " + (Date.now() - t0) + " ms");
  let seed = 7; const acak = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let menang = 0;
  for (let g = 0; g < 6; g++) {
    let s = C.awal(), n = 0;
    while (!s.selesai && n++ < 400) s = C.main(s, C.pilihKomputer(s, s.giliran === 0 ? "sulit" : "mudah", acak)).state;
    if (C.pemenang(s) === 0) menang++;
  }
  assert.ok(menang >= 4, "Sulit hanya menang " + menang + " dari 6");
});
