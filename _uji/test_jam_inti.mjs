// Jam main (kolam/game-bersama/jam.js, bagian tanpa layar) + aturan waktu habis catur. Jalankan: node --test _uji/test_jam_inti.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const muat = createRequire(import.meta.url), J = muat("../kolam/game-bersama/jam.js"), C = muat("../kolam/catur/inti.js"), GD = muat("../kolam/game-bersama/daring.js");
// waktu tiruan: perf = jam yang tidak bisa diubah pemakai, tgl = jam HP
function hp() { const h = { p: 0, d: 1e12 }; h.w = J.pengukur(() => h.p, () => h.d); h.maju = (ms) => { h.p += ms; h.d += ms; h.w.kini(); }; return h; }
const kabar = (i, lain) => JSON.parse(JSON.stringify({ n: i.n, g: i.jalan, s: i.sisa, e: i.lewat(), r: i.ragu, ...lain }));

test("pilihan waktu: hanya yang ditawarkan yang diterima", () => {
  for (const a of [[0, 0], [300, 0], [300, 3], [600, 5], [-1, 0]]) assert.deepEqual(J.aturSah(a), a);
  for (const a of [null, "300", [300], [300, 4], [1, 0], [9999, 0], [300, 3, 1], ["300", 3], [NaN, 0]]) assert.equal(J.aturSah(a), null);
  assert.deepEqual([[300, 0], [300, 3], [600, 0], [600, 5], [-1, 0]].map(J.tenggang), [30000, 42000, 60000, 80000, 60000]);
});

test("jam catur: hanya yang jalan berkurang, tambahan detik masuk sesudah langkah", () => {
  const h = hp(), i = J.inti([300, 3], h.w);
  i.pindah(1, 0); h.maju(10000); assert.equal(i.kini(1), 290000); assert.equal(i.kini(2), 300000);
  i.pindah(2, 1); assert.equal(i.sisa[1], 293000);
  h.maju(5000); i.pindah(1, 2); assert.equal(i.sisa[2], 298000);
  h.maju(1000); i.pindah(2, 1); assert.equal(i.sisa[1], 292000); // urungkan (langkah berkurang): tidak dapat tambahan
  h.maju(300000); assert.ok(i.kini(2) <= 0);
});

test("batas giliran: jatah dulu, cadangan sesudahnya, jatah penuh lagi di giliran berikut", () => {
  const h = hp(), i = J.inti([-1, 0], h.w);
  i.pindah(1, 0); h.maju(40000); assert.equal(i.pakai(1), 5000); assert.equal(i.kini(1), 95000);
  i.pindah(2, 1); assert.equal(i.sisa[1], 90000);            // di bawah 45 detik: cadangan utuh
  h.maju(65000); i.pindah(1, 2); assert.equal(i.sisa[2], 70000); // 20 detik dari cadangan
  h.maju(135000); assert.equal(i.kini(1), 0);
  i.pindah(2, 3); assert.equal(i.sisa[1], 0); i.pindah(1, 4); assert.equal(i.kini(1), 45000);
  const k = J.inti([-1, 0], h.w); k.pindah(1, 1, 120000); h.maju(100000); k.pindah(1, 2); assert.equal(k.pakai(1), 45000); assert.equal(k.sisa[1], 90000); // menata lalu menembak: jatah tidak terbawa
});

test("jam HP digeser tidak mengubah hitungan; layar terkunci tetap terhitung dan ditandai ragu", () => {
  const h = hp(); h.maju(1000); h.d += 3600e3; assert.equal(h.w.kini(), 1000); h.d -= 7200e3; assert.equal(h.w.kini(), 1000); assert.equal(h.w.ragu, false);
  h.w.sembunyi(true); h.d += 40000; h.w.sembunyi(false); assert.equal(h.w.kini(), 41000); assert.equal(h.w.ragu, true);
  const s = hp(); s.w.sembunyi(true, true); s.p += 60000; s.d += 60000; assert.equal(s.w.kini(), 0); s.w.sembunyi(false); s.maju(500); assert.equal(s.w.kini(), 500); // satu HP: jam berhenti
});

test("kiriman waktu palsu: lawan hanya bisa menambah sebatas jatah jeda sinyal", () => {
  const h = hp(), a = J.inti([300, 0], h.w); let n = 0, curi = 0;
  a.pindah(2, n);
  for (let k = 0; k < 20; k++) { // lawan berpikir 10 detik tiap langkah tetapi selalu mengaku waktunya masih penuh
    h.maju(10000); a.pindah(1, ++n); const benar = a.sisa[2];
    for (let u = 0; u < 5; u++) a.cocokkan(1, kabar(a, { s: [0, a.sisa[1], 1e9] }), 0); // kabar yang sama diulang tidak menambah lagi
    curi += a.sisa[2] - benar; a.pindah(2, ++n);
  }
  assert.ok(curi <= 3000 + 20 * 1000, "tercuri " + curi); assert.ok(a.sisa[2] < 300000 - 200000 + 23001);
  for (const s of [null, [0, 1], [0, "x", 5], [0, NaN, 5], { 1: 1, 2: 2 }]) assert.equal(a.cocokkan(1, kabar(a, { s }), 0), -1);
  assert.equal(a.cocokkan(1, kabar(a, { n: a.n + 1 }), 0), -1); assert.equal(a.cocokkan(1, kabar(a, { e: Infinity }), 0), -1);
});

test("lawan tidak bisa memotong waktuku kalau aku selalu terdengar", () => {
  const h = hp(), a = J.inti([300, 3], h.w); a.pindah(1, 0); h.maju(4000);
  a.cocokkan(1, kabar(a, { s: [0, 1000, 300000], e: 290000 }), 0);
  assert.equal(a.kini(1), 296000);
  a.cocokkan(1, kabar(a, { s: [0, 1000, 300000], e: 290000 }), 7000); // sengaja diam 7 detik di tengah giliranku lalu mengaku lagi
  assert.equal(a.kini(1), 296000);
  a.pindah(2, 1); a.pindah(1, 2); const awal = a.kini(1);
  for (let k = 0; k < 5; k++) a.cocokkan(1, kabar(a, { e: 290000 }), 7000); // sinyal hilang sebelum giliranku diketahui: sekali saja, sebatas lamanya
  assert.equal(a.kini(1), awal - 7000);
  const b = J.inti([300, 0], h.w); b.pindah(2, 1); assert.equal(b.cocokkan(1, kabar(b), 20000), 20000); b.pindah(1, 2); // kabar langkah sebelumnya tidak menghabiskan catatan
  b.cocokkan(1, kabar(b, { e: 0 }), 20000); b.cocokkan(1, kabar(b, { e: 9000 }), 20000); // kabar lama yang tertahan datang duluan, lalu yang baru
  assert.equal(b.kini(1), 291000);
});

test("muat ulang: jam yang dipulihkan memakai hitungan lawan yang tidak terputus", () => {
  const h = hp(), a = J.inti([300, 3], h.w); a.ragu = a.bolong = true; a.jalan = 2; a.mulai = -90000; // sesudah muat ulang dengan jam HP maju, lawan terlihat sudah 90 detik
  a.cocokkan(1, { n: 0, g: 2, s: [0, 300000, 280000], e: 12000, r: false }, 90000);
  assert.equal(a.kini(2), 268000); assert.equal(a.ragu, false);
  for (const [e, sisa] of [[24000, 276000], [200000, 270000]]) { // jam HP mundur: lama pergi terhitung nol, lawan membetulkan paling banyak 30 detik
    const b = J.inti([300, 3], h.w); b.pindah(1, 2); b.bolong = b.ragu = true; b.cocokkan(1, kabar(b, { e, r: false }), 0); assert.equal(b.kini(1), sisa);
    b.cocokkan(1, kabar(b, { e: 290000, r: false }), 0); assert.equal(b.kini(1), sisa);
  }
});

test("dua HP lewat daring.js: sinyal putus di giliranku tidak menghentikan jamku, dan keluar-masuk tidak menambah waktu", async () => {
  const jaringan = []; let putus = false;
  const sambung = (nama, terima, keadaan) => { const aku = { terima }; jaringan.push(aku); queueMicrotask(() => keadaan(true)); return { kirim: (m) => { if (!putus) { const s = JSON.parse(JSON.stringify(m)); jaringan.forEach((x) => x !== aku && x.terima(s)); } }, tutup() {} }; };
  const h = [hp(), hp()], maju = (ms) => h.forEach((x) => x.maju(ms));
  const p = [1, 2].map((aku) => { const o = { l: [], i: J.inti([300, 0], h[aku - 1].w), dengar: 0 };
    o.r = GD.ruang({ game: "u", kode: "ABCDE", tuan: aku === 1, id: "HP" + aku, sambung, status() {}, ambil: () => o.l, terima: (d) => { o.l = d.slice(); o.i.pindah(1 + (o.l.length & 1), o.l.length); return true; }, jalan: (x) => { o.l.push(x); o.i.pindah(1 + (o.l.length & 1), o.l.length); return true; },
      titip: () => kabar(o.i), titipan: (j, sesudah) => { const t = h[aku - 1].w.kini(); if (!sesudah) { o.gap = Math.max(o.gap || 0, t - o.dengar > 6000 ? t - o.dengar : 0); o.dengar = t; } else { const s = o.i.cocokkan(aku, j, o.gap); if (s >= 0) o.gap = s; } } });
    o.main = () => { o.l.push(0); o.i.pindah(1 + (o.l.length & 1), o.l.length); o.r.kirimJalan(0); }; return o; });
  await new Promise((r) => setTimeout(r, 5));
  p.forEach((o) => o.i.pindah(1, 0));
  for (let k = 0; k < 6; k++) { putus = true; maju(20000); putus = false; p[0].r.kabar(); p[1].r.kabar(); } // enam kali putus 20 detik di giliran pemain 1
  assert.equal(p[0].i.kini(1), 180000); assert.equal(p[1].i.kini(1), 180000);
  p[0].main(); assert.equal(p[1].l.length, 1); maju(3000);
  putus = true; p[1].main(); maju(15000); putus = false; p[0].r.kabar(); // langkah pemain 2 hilang di jalan, menyusul 15 detik kemudian
  assert.equal(p[0].l.length, 2); p[0].r.kabar(); p[1].r.kabar(); p[0].r.kabar();
  const beda = Math.abs(p[0].i.kini(2) - p[1].i.kini(2)); assert.ok(beda <= 1000, "selisih " + beda);
  p.forEach((o) => o.r.tutup());
});

test("catur, waktu habis: kalah, kecuali lawan tidak mungkin mematikan", () => {
  const hasil = (fen, p) => { const s = C.dariFEN(fen); assert.equal(C.waktuHabis(s, p), true); assert.equal(C.waktuHabis(s, p), false); assert.equal(s.sebab, "waktu"); return s.pemenang; };
  assert.equal(hasil(C.AWAL, 1), 2); assert.equal(hasil(C.AWAL, 2), 1);
  assert.equal(hasil("4k3/8/8/8/8/8/8/QQ2K3 w - - 0 1", 1), 0);       // lawan tinggal Raja
  assert.equal(hasil("4k3/7p/8/8/8/8/8/4K3 w - - 0 1", 1), 2);        // satu Pion bisa naik pangkat
  assert.equal(hasil("4k1n1/8/8/8/8/8/8/4K3 w - - 0 1", 1), 0);       // Kuda sendirian lawan Raja polos
  assert.equal(hasil("4k1n1/8/8/8/8/8/P7/4K3 w - - 0 1", 1), 2);      // Kuda bisa mematikan kalau ada bidak yang menghalangi
  assert.equal(hasil("4k1n1/8/8/8/8/8/8/3QK3 w - - 0 1", 1), 0);
  assert.equal(hasil("4kb2/8/8/8/8/8/8/R3K3 w - - 0 1", 1), 0); assert.equal(hasil("4kb2/8/8/8/8/8/P7/4K3 w - - 0 1", 1), 2);
  assert.equal(hasil("4kbn1/8/8/8/8/8/8/4K3 w - - 0 1", 1), 2); assert.equal(hasil("4k1nn/8/8/8/8/8/8/4K3 w - - 0 1", 1), 2);
});
