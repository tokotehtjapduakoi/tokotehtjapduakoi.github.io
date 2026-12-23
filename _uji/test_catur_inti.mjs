// Aturan & lawan komputer Catur Kopitiam (kolam/catur/inti.js). Jalankan: node --test _uji/test_catur_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const C = createRequire(import.meta.url)("../kolam/catur/inti.js");
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const q = (nama) => (8 - +nama[1]) * 8 + (nama.charCodeAt(0) - 97);          // "e4" -> nomor petak
// main("e2e4 e7e5 e7e8n"): jalankan langkah berurutan; huruf kelima = promosi
const PROMO = { n: 2, b: 3, r: 4, q: 5 };
const main = (s, teks) => { let h; for (const m of teks.split(" ")) { h = C.jalan(s, q(m.slice(0, 2)), q(m.slice(2, 4)), PROMO[m[4]]); assert.ok(h.ok, "langkah ditolak: " + m); } return h; };
const bisa = (s, dari, ke) => C.langkahSah(s).some((m) => m.dari === q(dari) && m.ke === q(ke));
const KIWIPETE = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";

test("hadiah mati", () => assert.equal(C.CONFIG.hadiah, false));
test("posisi awal: Putih di bawah dan jalan dulu, 20 langkah sah", () => {
  const s = C.baru();
  assert.equal(s.giliran, 1); assert.equal(s.papan[q("e1")], 6); assert.equal(s.papan[q("d8")], 8 + 5); assert.equal(s.papan[q("a2")], 1);
  assert.equal(C.langkahSah(s).length, 20);
});
// angka perft = angka baku yang dipakai semua mesin catur untuk membuktikan pembangkit langkah
test("perft posisi awal: 20, 400, 8902", () => {
  const s = C.baru();
  assert.equal(C.perft(s, 1), 20); assert.equal(C.perft(s, 2), 400); assert.equal(C.perft(s, 3), 8902);
});
test("perft posisi awal kedalaman 4: 197281", () => assert.equal(C.perft(C.baru(), 4), 197281));
test("perft Kiwipete: 48, 2039, 97862", () => {
  const s = C.dariFEN(KIWIPETE);
  assert.equal(C.perft(s, 1), 48); assert.equal(C.perft(s, 2), 2039); assert.equal(C.perft(s, 3), 97862);
});
test("perft posisi promosi dan posisi akhir (en passant terjepit): angka baku", () => {
  assert.equal(C.perft(C.dariFEN("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"), 4), 43238);
  assert.equal(C.perft(C.dariFEN("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1"), 3), 9467);
  assert.equal(C.perft(C.dariFEN("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8"), 3), 62379);
});
test("perft tidak mengubah posisi", () => {
  const s = C.dariFEN(KIWIPETE), sebelum = JSON.stringify(s);
  C.perft(s, 3); assert.equal(JSON.stringify(s), sebelum);
});

test("pion: maju satu, maju dua dari tempat awal, makan serong; tidak bisa makan lurus", () => {
  const s = C.baru();
  assert.ok(bisa(s, "e2", "e3")); assert.ok(bisa(s, "e2", "e4")); assert.ok(!bisa(s, "e2", "e5")); assert.ok(!bisa(s, "e2", "d3"));
  main(s, "e2e4 d7d5");
  assert.ok(bisa(s, "e4", "d5")); assert.ok(bisa(s, "e4", "e5"));
  const h = main(s, "e4d5"); assert.equal(h.makan, 8 + 1); assert.deepEqual(s.dimakan[1], [9]);
  const t = C.dariFEN("4k3/8/8/8/3p4/3P4/8/4K3 w - - 0 1");
  assert.ok(!bisa(t, "d3", "d4"));
});
test("kuda melompati bidak; gajah, benteng, menteri terhalang bidak", () => {
  const s = C.baru();
  assert.ok(bisa(s, "g1", "f3")); assert.ok(bisa(s, "b1", "a3")); assert.ok(!bisa(s, "f1", "c4")); assert.ok(!bisa(s, "a1", "a3")); assert.ok(!bisa(s, "d1", "d3"));
  main(s, "e2e4 e7e5");
  assert.ok(bisa(s, "f1", "c4")); assert.ok(bisa(s, "d1", "h5")); assert.ok(!bisa(s, "d1", "d3"));
});
test("langkah yang membuat raja sendiri terserang ditolak (bidak terikat)", () => {
  const s = C.dariFEN("4k3/8/8/8/4r3/8/4N3/4K3 w - - 0 1");
  assert.ok(!bisa(s, "e2", "c3")); assert.equal(C.jalan(s, q("e2"), q("c3")).ok, false); assert.ok(bisa(s, "e1", "d1"));
});
test("skak: hanya langkah yang menyelamatkan raja yang sah", () => {
  const s = C.dariFEN("4k3/8/8/8/8/8/3P4/r3K3 w - - 0 1");
  assert.equal(s.skak, true);
  assert.deepEqual(C.langkahSah(s).map((m) => m.ke).sort(), [q("e2"), q("f2")].sort());
});

test("rokade sisi raja dan sisi menteri: raja pindah dua petak, benteng melompat ke sebelahnya", () => {
  const s = C.dariFEN("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const h = C.jalan(s, q("e1"), q("g1"));
  assert.deepEqual(h.benteng, [q("h1"), q("f1")]); assert.equal(s.papan[q("g1")], 6); assert.equal(s.papan[q("f1")], 4); assert.equal(s.papan[q("h1")], 0);
  const h2 = C.jalan(s, q("e8"), q("c8"));
  assert.deepEqual(h2.benteng, [q("a8"), q("d8")]); assert.equal(s.papan[q("c8")], 14); assert.equal(s.papan[q("d8")], 12); assert.equal(s.papan[q("a8")], 0);
});
test("rokade ditolak: raja diskak, melewati petak terserang, mendarat di petak terserang, ada bidak di antara", () => {
  assert.ok(!bisa(C.dariFEN("4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1"), "e1", "g1"), "sedang diskak");
  const lewat = C.dariFEN("4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1");
  assert.ok(!bisa(lewat, "e1", "g1"), "f1 terserang"); assert.ok(bisa(lewat, "e1", "c1"), "sisi menteri tetap boleh");
  assert.ok(!bisa(C.dariFEN("4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1"), "e1", "g1"), "g1 terserang");
  assert.ok(!bisa(C.baru(), "e1", "g1"), "ada bidak di antara");
  // b1 terserang tidak menghalangi rokade sisi menteri (raja tidak lewat b1)
  assert.ok(bisa(C.dariFEN("4k3/8/8/8/1r6/8/8/R3K2R w KQ - 0 1"), "e1", "c1"));
});
test("hak rokade hilang setelah raja atau benteng bergerak, walau sudah kembali; juga bila benteng dimakan", () => {
  const s = C.dariFEN("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  main(s, "h1h2 a8a7 h2h1 a7a8");
  assert.ok(!bisa(s, "e1", "g1")); assert.ok(bisa(s, "e1", "c1"));
  main(s, "e1e2 e8e7 e2e1 e7e8");
  assert.ok(!bisa(s, "e1", "c1"));
  const t = C.dariFEN("r3k2r/8/8/8/8/8/6B1/4K3 w kq - 0 1");
  main(t, "g2a8"); assert.ok(!bisa(t, "e8", "c8")); assert.ok(bisa(t, "e8", "g8"));
});
test("en passant: hanya tepat setelah pion lawan maju dua; pion yang dimakan hilang dari petaknya", () => {
  const s = C.baru();
  main(s, "e2e4 a7a6 e4e5 d7d5");
  assert.ok(bisa(s, "e5", "d6"));
  const h = C.jalan(s, q("e5"), q("d6"));
  assert.equal(h.makanDi, q("d5")); assert.equal(h.makan, 9); assert.equal(s.papan[q("d5")], 0); assert.equal(s.papan[q("d6")], 1);
  const t = C.baru();
  main(t, "e2e4 a7a6 e4e5 d7d5 h2h3 h7h6");
  assert.ok(!bisa(t, "e5", "d6"), "kesempatan hangus setelah satu giliran");
  const u = C.baru();
  main(u, "e2e4 d7d6 e4e5 d6d5");
  assert.ok(!bisa(u, "e5", "d6"), "pion yang maju satu-satu tidak bisa dimakan sambil lewat");
});
test("promosi: bawaan Menteri, boleh pilih Benteng, Gajah, Kuda; promosi sambil makan", () => {
  const fen = "1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1";
  let s = C.dariFEN(fen);
  assert.equal(C.langkahSah(s).filter((m) => m.dari === q("a7")).length, 8);
  let h = C.jalan(s, q("a7"), q("a8")); assert.equal(h.promo, 5); assert.equal(s.papan[q("a8")], 5);
  for (const [huruf, t] of [["r", 4], ["b", 3], ["n", 2]]) { s = C.dariFEN(fen); main(s, "a7a8" + huruf); assert.equal(s.papan[q("a8")], t); }
  s = C.dariFEN(fen); h = main(s, "a7b8n"); assert.equal(s.papan[q("b8")], 2); assert.equal(h.makan, 10);
  s = C.dariFEN("4k3/8/8/8/8/8/p7/4K3 b - - 0 1"); main(s, "a2a1"); assert.equal(s.papan[q("a1")], 13);
});

test("skakmat: skakmat tercepat (dua langkah) dan skakmat empat langkah", () => {
  const s = C.baru();
  const h = main(s, "f2f3 e7e5 g2g4 d8h4");
  assert.ok(h.selesai && h.skak); assert.equal(s.pemenang, 2); assert.equal(s.sebab, "skakmat"); assert.equal(C.langkahSah(s).length, 0);
  assert.equal(C.jalan(s, q("a2"), q("a3")).ok, false);
  const t = C.baru();
  main(t, "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7");
  assert.equal(t.pemenang, 1); assert.equal(t.sebab, "skakmat");
});
test("remis pat: tidak diskak tapi tidak ada langkah sah", () => {
  const s = C.dariFEN("7k/8/5K2/6Q1/8/8/8/8 w - - 0 1");
  const h = main(s, "g5g6");
  assert.ok(h.selesai && !h.skak); assert.equal(s.pemenang, 0); assert.equal(s.sebab, "pat");
});
test("remis bahan tidak cukup: raja lawan raja, satu Kuda, satu Gajah, Gajah sewarna; Gajah beda warna dan pion belum remis", () => {
  assert.ok(C.bahanKurang(C.dariFEN("4k3/8/8/8/8/8/8/4K3 w - - 0 1").papan));
  assert.ok(C.bahanKurang(C.dariFEN("4k3/8/8/8/8/8/8/4KN2 w - - 0 1").papan));
  assert.ok(C.bahanKurang(C.dariFEN("4k3/8/8/8/8/8/8/4KB2 w - - 0 1").papan));
  assert.ok(C.bahanKurang(C.dariFEN("2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1").papan), "c8 dan f1 sama-sama petak terang");
  assert.ok(!C.bahanKurang(C.dariFEN("3bk3/8/8/8/8/8/8/4KB2 w - - 0 1").papan));
  assert.ok(!C.bahanKurang(C.dariFEN("4k3/8/8/8/8/8/P7/4K3 w - - 0 1").papan));
  assert.ok(!C.bahanKurang(C.dariFEN("4k3/8/8/8/8/8/8/4KNN1 w - - 0 1").papan));
  const s = C.dariFEN("4k3/8/8/8/8/8/1p6/K7 w - - 0 1");
  main(s, "a1b2"); assert.ok(s.selesai); assert.equal(s.sebab, "bahan"); assert.equal(s.pemenang, 0);
});
test("remis 50 langkah: 100 setengah-langkah tanpa makan dan tanpa pion bergerak", () => {
  const s = C.dariFEN("4k3/8/8/8/8/8/8/R3K3 w - - 98 80");
  let h = main(s, "a1a2"); assert.ok(!h.selesai);
  h = main(s, "e8d8"); assert.ok(h.selesai); assert.equal(s.sebab, "50");
  const t = C.dariFEN("4k3/8/8/8/8/8/P7/R3K3 w - - 99 80");
  assert.ok(!main(t, "a2a3").selesai, "pion bergerak: hitungan mulai lagi"); assert.equal(t.sepi, 0);
});
test("remis tiga kali posisi berulang", () => {
  const s = C.baru();
  let h = main(s, "g1f3 g8f6 f3g1 f6g8"); assert.ok(!h.selesai, "baru dua kali");
  h = main(s, "g1f3 g8f6 f3g1"); assert.ok(!h.selesai);
  h = main(s, "f6g8"); assert.ok(h.selesai); assert.equal(s.sebab, "ulang"); assert.equal(s.pemenang, 0);
});
test("menyerah: lawan menang, permainan berhenti", () => {
  const s = C.baru(); main(s, "e2e4");
  assert.ok(C.menyerah(s, 2)); assert.equal(s.pemenang, 1); assert.equal(s.sebab, "menyerah"); assert.equal(C.langkahSah(s).length, 0); assert.ok(!C.menyerah(s, 1));
});

test("simpanan = daftar kode langkah: putar ulang memberi posisi yang sama, termasuk rokade, en passant, promosi", () => {
  const s = C.baru();
  main(s, "e2e4 a7a6 e4e5 d7d5 e5d6 b8c6 d6c7 g8f6 g1f3 e7e6 f1e2 f8e7 e1g1 e8g8 c7d8n");
  const t = C.dariLangkah(JSON.parse(JSON.stringify(s.langkah)));
  assert.deepEqual(t.papan, s.papan); assert.equal(t.giliran, s.giliran); assert.equal(t.rokade, s.rokade); assert.deepEqual(t.dimakan, s.dimakan);
  assert.equal(t.papan[q("d8")], 2); assert.equal(t.papan[q("g1")], 6); assert.equal(t.papan[q("f8")], 12);
});
test("simpanan rusak ditolak: bukan daftar, langkah tidak sah, kode promosi palsu, angka aneh", () => {
  const e4 = q("e2") | q("e4") << 6;
  assert.ok(C.dariLangkah([e4]));
  assert.equal(C.dariLangkah("abc"), null); assert.equal(C.dariLangkah([e4, e4]), null); assert.equal(C.dariLangkah([q("e2") | q("e5") << 6]), null);
  assert.equal(C.dariLangkah([e4 | 5 << 12]), null, "promosi di langkah biasa"); assert.equal(C.dariLangkah([1.5]), null); assert.equal(C.dariLangkah([-1]), null); assert.equal(C.dariLangkah([99999]), null);
  assert.equal(C.dariLangkah(new Array(1300).fill(e4)), null);
});
test("urungkan: lawan komputer mundur sampai giliranku; berdua mundur satu langkah", () => {
  const s = C.baru(); main(s, "e2e4 e7e5 g1f3 b8c6");
  assert.equal(C.urungkan(s, 1).langkah.length, 2); assert.equal(C.urungkan(s, 0).langkah.length, 3);
  const t = C.baru(); main(t, "e2e4 e7e5 g1f3");
  assert.equal(C.urungkan(t, 1).langkah.length, 2, "komputer belum membalas: cukup satu"); assert.equal(C.urungkan(t, 2).langkah.length, 1);
  assert.equal(C.urungkan(C.baru(), 1), null);
});

test("komputer selalu memilih langkah sah dan tidak mengubah posisi (100 posisi acak, dua tingkat)", () => {
  const acak = rng(7);
  for (let g = 0; g < 4; g++) {
    const s = C.baru();
    for (let i = 0; i < 25 && !s.selesai; i++) {
      const sebelum = JSON.stringify(s), m = C.langkahKomputer(s, i % 2 ? "mudah" : "sedang", acak, 60);
      assert.equal(JSON.stringify(s), sebelum);
      assert.ok(C.langkahSah(s).some((x) => x.kode === m.kode));
      assert.ok(C.jalan(s, m.dari, m.ke, m.promo).ok);
    }
  }
});
test("Sedang mengambil skakmat satu langkah dan memakan Menteri yang tidak dijaga", () => {
  const s = C.baru(); main(s, "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6");
  assert.equal(C.langkahKomputer(s, "sedang", rng(1)).kode, q("h5") | q("f7") << 6);
  const t = C.dariFEN("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1");
  const m = C.langkahKomputer(t, "sedang", rng(2)); assert.equal(m.dari, q("d1")); assert.equal(m.ke, q("d5")); assert.equal(m.makan, true);
});
test("Sedang tidak menaruh Menteri di petak yang dijaga pion, dan menyelesaikan skakmat Raja + Menteri lawan Raja", () => {
  const s = C.dariFEN("4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1"); // pion d5 dijaga pion c6
  for (let i = 0; i < 5; i++) assert.notEqual(C.langkahKomputer(s, "sedang", rng(i + 3)).ke, q("d5"));
  const t = C.dariFEN("8/8/8/4k3/8/8/3Q4/4K3 w - - 0 1"), acak = rng(5);
  for (let i = 0; i < 60 && !t.selesai; i++) { const m = C.langkahKomputer(t, "sedang", acak, 300); C.jalan(t, m.dari, m.ke, m.promo); if (t.selesai) break; const l = C.langkahKomputer(t, "mudah", acak); C.jalan(t, l.dari, l.ke, l.promo); }
  assert.equal(t.sebab, "skakmat"); assert.equal(t.pemenang, 1);
});
test("Sedang menang telak lawan Mudah (6 permainan, bergantian warna), satu langkah di bawah 600 ms", () => {
  const acak = rng(11); let menang = 0, lama = 0;
  for (let g = 0; g < 6; g++) {
    const s = C.baru(), sedang = (g % 2) + 1;
    for (let i = 0; i < 300 && !s.selesai; i++) {
      const t0 = Date.now(), m = C.langkahKomputer(s, s.giliran === sedang ? "sedang" : "mudah", acak, 150);
      if (s.giliran === sedang) lama = Math.max(lama, Date.now() - t0);
      C.jalan(s, m.dari, m.ke, m.promo);
    }
    if (s.pemenang === sedang) menang++;
  }
  assert.ok(menang >= 5, "Sedang menang " + menang + " dari 6"); assert.ok(lama < 600, "paling lama " + lama + " ms");
});
