// Uji main jarak jauh (kolam/game-bersama/daring.js) dengan saluran tiruan di memori. Tidak menyentuh Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const D = createRequire(import.meta.url)("../kolam/game-bersama/daring.js");

// bus tiruan: pesan sampai ke semua peserta lain, serentak
function bus() {
  const peserta = [];
  return (nama, terima, keadaan) => {
    const aku = { terima, hidup: true };
    peserta.push(aku);
    queueMicrotask(() => keadaan(true));
    return {
      kirim: (m) => { const salin = JSON.parse(JSON.stringify(m)); peserta.forEach((p) => p !== aku && p.hidup && aku.hidup && p.terima(salin)); },
      tutup: () => { aku.hidup = false; },
    };
  };
}
// pemain tiruan: langkah sah = angka berikutnya (0,1,2,...)
function pemain(sambung, tuan, awal, cepat) {
  const p = { l: (awal || []).slice(), status: [] };
  p.r = D.ruang({ ...(cepat || {}), game: "uji", kode: "ABCDE", tuan, sambung, ambil: () => p.l, status: (s) => p.status.push(s),
    terima: (d) => { if (d.every((x, i) => x === i)) { p.l = d.slice(); return true; } return false; },
    jalan: (x) => { if (x === p.l.length) { p.l.push(x); return true; } return false; } });
  p.main = () => { p.l.push(p.l.length); p.r.kirimJalan(p.l[p.l.length - 1]); };
  return p;
}
const tunggu = () => new Promise((r) => setTimeout(r, 5));

test("kode ruang: 5 tanda dari abjad tanpa I dan O", () => {
  for (let i = 0; i < 200; i++) assert.match(D.kode(), /^[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(D.rapikan(" ab-c1o2de3 "), "ABC2D");
});

test("dua pemain saling melihat dan bertukar langkah", async () => {
  const s = bus(), a = pemain(s, true), b = pemain(s, false);
  await tunggu();
  assert.ok(a.status.includes("lawan-ada") && b.status.includes("lawan-ada"));
  a.main(); b.main(); a.main();
  assert.deepEqual(a.l, [0, 1, 2]); assert.deepEqual(b.l, [0, 1, 2]);
  a.r.tutup(); b.r.tutup();
});

test("pemain yang masuk lagi menerima daftar langkah lengkap", async () => {
  const s = bus(), a = pemain(s, true, [0, 1, 2, 3]);
  await tunggu();
  const b = pemain(s, false, [0, 1]);
  await tunggu();
  assert.deepEqual(b.l, [0, 1, 2, 3]);
  a.r.tutup(); b.r.tutup();
});

test("langkah tidak sah dari lawan ditolak dan tidak mengubah papan", async () => {
  const s = bus(), a = pemain(s, true), b = pemain(s, false);
  await tunggu();
  b.r.kirimJalan(7); // b mengaku langkah ke-(-1): diabaikan
  b.l.push(99); b.r.kirimJalan(99); // n cocok (0) tetapi isinya tidak sah
  assert.deepEqual(a.l, []);
  a.r.tutup(); b.r.tutup();
});

test("orang ketiga diberi tahu ruang penuh dan tidak ikut main", async () => {
  const s = bus(), a = pemain(s, true), b = pemain(s, false);
  await tunggu();
  const c = pemain(s, false);
  await tunggu();
  assert.ok(c.status.includes("penuh"));
  a.main();
  assert.deepEqual(c.l, []); assert.deepEqual(b.l, [0]);
  a.r.tutup(); b.r.tutup(); c.r.tutup();
});

test("tanpa saluran: status tidak-bisa", () => {
  const st = [];
  assert.equal(D.ruang({ game: "uji", kode: "ABCDE", sambung: () => null, ambil: () => [], status: (x) => st.push(x) }), null);
  assert.deepEqual(st, ["tidak-bisa"]);
});

test("lawan diam: sinyal lemah dulu, baru dianggap pergi; kembali = lawan-ada lagi", async () => {
  const s = bus(), cepat = { detak: 10, batasLemah: 40, batasPergi: 120 };
  const a = pemain(s, true, [], cepat), b = pemain(s, false, [], { ...cepat, id: "HPB" });
  await tunggu();
  b.r.tutup();
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(a.status.includes("lawan-lemah") && !a.status.includes("lawan-pergi"));
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(a.status.at(-1), "lawan-pergi");
  const b2 = pemain(s, false, [], { ...cepat, id: "HPB" }); // HP yang sama masuk lagi
  await tunggu();
  assert.equal(a.status.at(-1), "lawan-ada");
  a.r.tutup(); b2.r.tutup();
});

test("lawan menekan Keluar: langsung lawan-keluar", async () => {
  const s = bus(), a = pemain(s, true), b = pemain(s, false);
  await tunggu();
  b.r.pamit();
  assert.equal(a.status.at(-1), "lawan-keluar");
  a.r.tutup(); b.r.tutup();
});

test("langkah terakhir hilang di jalan: detak berikutnya menyusulkan (dua arah)", async () => {
  const s = bus(); let hilang = false; // hilang = pesan "jalan" ditelan sinyal
  const bolong = (n, t, k) => { const c = s(n, t, k); return { ...c, kirim: (m) => { if (!(hilang && m.t === "jalan")) c.kirim(m); } }; };
  const a = pemain(bolong, true, [], { detak: 10 }), b = pemain(bolong, false, [], { detak: 10 });
  await tunggu();
  hilang = true; a.main(); hilang = false;
  assert.deepEqual(b.l, []);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(b.l, [0]);
  hilang = true; b.main(); hilang = false;
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(a.l, [0, 1]);
  a.r.tutup(); b.r.tutup();
});
