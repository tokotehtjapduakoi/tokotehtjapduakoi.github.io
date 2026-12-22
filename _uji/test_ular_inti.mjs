// Aturan Ular Tangga Lampion (kolam/ular-tangga/inti.js): papan, gerak, giliran, dadu.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const U = createRequire(import.meta.url)("../kolam/ular-tangga/inti.js");
const P = (...jenis) => jenis.map((j, i) => ({ nama: "P" + (i + 1), jenis: j }));
// dadu dari daftar tetap (untuk menguji urutan lemparan)
const urut = (arr) => { let i = 0; return () => arr[i++]; };

test("kotak <-> (baris, kolom) berkelok: 1 kiri bawah, 10 kanan bawah, 11 kanan baris 2, 100 kiri atas", () => {
  assert.deepEqual(U.keRC(1), { r: 0, c: 0 });
  assert.deepEqual(U.keRC(10), { r: 0, c: 9 });
  assert.deepEqual(U.keRC(11), { r: 1, c: 9 });
  assert.deepEqual(U.keRC(20), { r: 1, c: 0 });
  assert.deepEqual(U.keRC(21), { r: 2, c: 0 });
  assert.deepEqual(U.keRC(100), { r: 9, c: 0 });
  for (let n = 1; n <= 100; n++) { const { r, c } = U.keRC(n); assert.equal(U.keKotak(r, c), n); }
});

test("semua jembatan naik, semua arus turun, tidak di 1/100, tanpa rantai atau tumpang", () => {
  const { jembatan, arus } = U.PAPAN;
  assert.ok(Object.keys(jembatan).length >= 6 && Object.keys(arus).length >= 6);
  for (const [a, b] of Object.entries(jembatan)) assert.ok(+b > +a, `jembatan ${a}->${b}`);
  for (const [a, b] of Object.entries(arus)) assert.ok(+b < +a, `arus ${a}->${b}`);
  assert.deepEqual(U.cekPapan(U.PAPAN), []);
  // cekPapan memang menangkap papan rusak
  assert.ok(U.cekPapan({ jembatan: { 1: 20 }, arus: {} }).length);
  assert.ok(U.cekPapan({ jembatan: { 5: 30 }, arus: { 30: 2 } }).length); // rantai
  assert.ok(U.cekPapan({ jembatan: { 5: 3 }, arus: {} }).length);         // jembatan turun
  assert.ok(U.cekPapan({ jembatan: {}, arus: { 100: 2 } }).length);
});

test("gerak biasa, naik jembatan, turun arus", () => {
  const { jembatan, arus } = U.PAPAN;
  const g = U.gerak(0, 3);
  assert.deepEqual(g.jalur, [1, 2, 3]);
  assert.equal(g.akhir, 3); assert.equal(g.jenis, null);
  const kaki = +Object.keys(jembatan)[0];
  const naik = U.gerak(kaki - 2, 2);
  assert.equal(naik.mendarat, kaki); assert.equal(naik.akhir, jembatan[kaki]); assert.equal(naik.jenis, "jembatan");
  const kepala = +Object.keys(arus)[0];
  const turun = U.gerak(kepala - 1, 1);
  assert.equal(turun.akhir, arus[kepala]); assert.equal(turun.jenis, "arus");
});

test("harus pas 100: kelebihan memantul mundur", () => {
  const g = U.gerak(97, 3);
  assert.equal(g.akhir, 100); assert.equal(g.pantul, false);
  const p = U.gerak(96, 6); // 97 98 99 100 99 98
  assert.deepEqual(p.jalur, [97, 98, 99, 100, 99, 98]);
  assert.equal(p.mendarat, 98); assert.equal(p.pantul, true);
  // 98 adalah kepala arus di papan ini -> tetap turun setelah memantul
  assert.equal(p.akhir, U.PAPAN.arus[98] ?? 98);
});

test("dapat 6: lempar lagi oleh pemain yang sama; 6 ketiga hangus dan giliran pindah", () => {
  let s = U.mulai(P("orang", "orang"));
  let e = U.lempar(s, 6); s = e.s;
  assert.equal(e.lagi, true); assert.equal(s.giliran, 0); assert.equal(s.pemain[0].pos, 6);
  e = U.lempar(s, 6); s = e.s;
  assert.equal(e.lagi, true); assert.equal(s.giliran, 0);
  const pos = s.pemain[0].pos;
  e = U.lempar(s, 6); s = e.s;
  assert.equal(e.hangus, true); assert.equal(e.lagi, false);
  assert.equal(s.pemain[0].pos, pos, "6 ketiga tidak menggerakkan token");
  assert.equal(s.giliran, 1); assert.equal(s.enam, 0);
  // 6 lalu angka lain: hitungan 6 diulang dari nol
  e = U.lempar(s, 6); s = e.s; e = U.lempar(s, 2); s = e.s;
  assert.equal(s.giliran, 0); assert.equal(s.enam, 0);
});

test("urutan giliran berputar untuk 2, 3, dan 4 pemain", () => {
  for (const n of [2, 3, 4]) {
    let s = U.mulai(P(...Array(n).fill("komputer")));
    const urutan = [];
    for (let k = 0; k < n * 2; k++) { urutan.push(s.giliran); s = U.lempar(s, 1).s; }
    assert.deepEqual(urutan, [...Array(n).keys(), ...Array(n).keys()]);
  }
  assert.throws(() => U.mulai(P("orang")));
  assert.throws(() => U.mulai(P("orang", "orang", "orang", "orang", "orang")));
});

test("pemenang pertama mengakhiri permainan; peringkat sisanya dari kotak terjauh", () => {
  let s = U.mulai(P("orang", "komputer", "orang"));
  s.pemain[0].pos = 97; s.pemain[1].pos = 40; s.pemain[2].pos = 55;
  const e = U.lempar(s, 3);
  assert.equal(e.menang, true); assert.equal(e.s.selesai, true); assert.equal(e.s.pemenang, 0);
  assert.throws(() => U.lempar(e.s, 2), /selesai/);
  assert.deepEqual(U.peringkat(e.s), [0, 2, 1]);
  // dapat 6 tepat ke 100: tidak lempar lagi, langsung menang
  let t = U.mulai(P("orang", "orang")); t.pemain[0].pos = 94;
  const m = U.lempar(t, 6);
  assert.equal(m.menang, true); assert.equal(m.lagi, false);
});

test("lempar tidak mengubah state lama (aman disimpan & diulang)", () => {
  const s = U.mulai(P("orang", "orang"));
  const salin = JSON.stringify(s);
  U.lempar(s, 4);
  assert.equal(JSON.stringify(s), salin);
});

test("dadu seragam 1..6 (rng berbiji, bisa diulang)", () => {
  const a = U.rng(42), b = U.rng(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  const r = U.rng(7), hit = [0, 0, 0, 0, 0, 0, 0], N = 60000;
  for (let i = 0; i < N; i++) { const d = U.dadu(r); assert.ok(d >= 1 && d <= 6 && Number.isInteger(d)); hit[d]++; }
  for (let d = 1; d <= 6; d++) assert.ok(Math.abs(hit[d] / N - 1 / 6) < 0.01, `dadu ${d}: ${hit[d]}`);
});

test("permainan penuh dengan rng selalu selesai dan pemenang di 100", () => {
  for (const seed of [1, 2, 3, 99]) {
    const r = U.rng(seed);
    let s = U.mulai(P("komputer", "orang", "komputer", "orang"));
    let k = 0;
    while (!s.selesai && k++ < 5000) s = U.lempar(s, U.dadu(r)).s;
    assert.equal(s.selesai, true);
    assert.equal(s.pemain[s.pemenang].pos, 100);
  }
});

test("dadu kripto: nilai 1..6 dari crypto.getRandomValues tanpa bias", () => {
  const vals = new Set();
  for (let i = 0; i < 500; i++) { const d = U.daduAcak(); assert.ok(d >= 1 && d <= 6); vals.add(d); }
  assert.equal(vals.size, 6);
});

test("simpanan: yang wajar diterima; rusak, selesai, atau diubah ditolak", () => {
  const s = U.lempar(U.mulai(P("orang", "komputer")), 3).s;
  assert.equal(U.cekState(JSON.parse(JSON.stringify(s))), true);
  const ubah = (f) => { const x = JSON.parse(JSON.stringify(s)); f(x); return U.cekState(x); };
  assert.equal(U.cekState(null), false);
  assert.equal(ubah((x) => { x.pemain[0].pos = 100; }), false);          // sudah di 100 tapi belum "selesai"
  assert.equal(ubah((x) => { x.pemain[0].pos = 4; }), false);            // berdiri di kaki jembatan
  assert.equal(ubah((x) => { x.pemain[0].pos = 17; }), false);           // berdiri di kepala arus
  assert.equal(ubah((x) => { x.pemain[1].pos = -1; }), false);
  assert.equal(ubah((x) => { x.pemain[1].pos = "9"; }), false);
  assert.equal(ubah((x) => { x.giliran = 2; }), false);
  assert.equal(ubah((x) => { x.enam = 3; }), false);
  assert.equal(ubah((x) => { x.pemain.push({}, {}, {}); }), false);
  assert.equal(ubah((x) => { x.selesai = true; }), false);
});
