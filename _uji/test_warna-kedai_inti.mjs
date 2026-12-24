// Aturan & lawan komputer Warna Kedai (kolam/warna-kedai/inti.js). Jalankan: node --test _uji/test_warna-kedai_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const W = createRequire(import.meta.url)("../kolam/warna-kedai/inti.js");
// Kode kartu: rasa m/h/j/t + angka 1-9 atau T (Traktir), E (Es Tumpah), M (Tukar Meja); R = Racikan Koki. Kartu kembar diambil bergantian.
const JENIS = { T: "traktir", E: "es", M: "tukar", R: "racikan" };
function pengambil() {
  const dek = W.dek();
  return (t) => t.trim().split(/\s+/).filter(Boolean).map((x) => {
    const i = dek.findIndex((c) => x === "R" ? W.jenis(c) === "racikan" : W.rasa(c) === "mhjt".indexOf(x[0]) && (JENIS[x[1]] ? W.jenis(c) === JENIS[x[1]] : W.angka(c) === +x[1]));
    assert.ok(i >= 0, "kartu habis: " + x); return dek.splice(i, 1)[0];
  });
}
// Keadaan buatan: kartu di luar tangan dan puncak ada di tumpukan ambil (atas = paling belakang).
function meja(tangan, puncak, o = {}) {
  const k = pengambil(), s = W.bagi(1, tangan.length);
  s.buang = k(puncak); s.tangan = tangan.map(k); const atas = k(o.atas || "");
  const pakai = new Set([...s.buang, ...s.tangan.flat(), ...atas]);
  s.tumpukan = W.dek().filter((c) => !pakai.has(c)).concat(atas.reverse());
  s.rasa = o.rasa ?? W.rasa(s.buang.at(-1)); s.giliran = o.giliran || 0; s.tumpah = o.tumpah || 0;
  assert.ok(W.utuh(s)); return s;
}
const ISI = "m4 h6 j3", LAIN = "t4 t6 h8";
const ok = (h) => { assert.ok(h.ok, "ditolak: " + h.alasan); assert.ok(W.utuh(h.s), "kartu tidak utuh"); return h; };
const tolak = (h, alasan) => { assert.equal(h.ok, false); assert.equal(h.alasan, alasan); };
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- dek dan pembagian ---------- */
test("hadiah mati", () => assert.equal(W.CONFIG.hadiah, false));
test("dek: 72 kartu angka (4 rasa, 1-9, dua set) ditambah kartu aksi sesuai CONFIG", () => {
  const d = W.dek(), n = (j) => d.filter((c) => W.jenis(c) === j).length;
  assert.equal(n("angka"), 72); assert.equal(new Set(d).size, d.length);
  for (const j of ["traktir", "es", "tukar"]) assert.equal(n(j), 4 * W.CONFIG.aksiPerRasa[j]);
  assert.equal(n("racikan"), W.CONFIG.racikan);
  assert.ok(d.filter((c) => W.jenis(c) === "racikan").every((c) => W.rasa(c) === -1));
});
test("bagi: 3 atau 4 orang, benih sama = kartu sama, kartu pembuka selalu kartu angka", () => {
  assert.equal(W.bagi(1, 1), null); assert.equal(W.bagi(1, 5), null);
  assert.deepEqual(W.bagi(9, 4), W.bagi(9, 4)); assert.notDeepEqual(W.bagi(9, 4).tangan, W.bagi(10, 4).tangan);
  const mulai = new Set();
  for (let b = 1; b < 200; b++) for (const n of [3, 4]) {
    const s = W.bagi(b, n); assert.deepEqual(s.tangan.map((t) => t.length), Array(n).fill(W.CONFIG.kartuAwal));
    assert.equal(W.jenis(s.buang[0]), "angka"); assert.equal(s.rasa, W.rasa(s.buang[0])); assert.ok(W.utuh(s)); mulai.add(s.giliran);
  }
  assert.equal(mulai.size, 4);
});

/* ---------- cocok ---------- */
test("cocok bila rasa sama atau angka sama; selain itu ditolak", () => {
  const s = meja(["m1 j7 h2 t9", ISI, LAIN], "j3"), [m1, j7, h2] = s.tangan[0];
  ok(W.sah(s, 0, [j7]) && W.main(s, 0, [j7])); tolak(W.main(s, 0, [m1]), "beda"); tolak(W.main(s, 0, [h2]), "beda");
  const a = meja(["m3 h2 t9", ISI, LAIN], "j3"), h = ok(W.main(a, 0, [a.tangan[0][0]]));
  assert.equal(h.s.rasa, 0); assert.equal(h.s.giliran, 1); assert.equal(h.s.buang.at(-1), a.tangan[0][0]);
});
test("kartu aksi cocok lewat rasa atau jenis yang sama", () => {
  const s = meja(["mE hE m1 t2", ISI, LAIN], "mT"); ok(W.main(s, 0, [s.tangan[0][0]])); tolak(W.main(s, 0, [s.tangan[0][1]]), "beda");
  const e = meja(["mE hE m1 t2", ISI, LAIN], "jE"); ok(W.main(e, 0, [e.tangan[0][1]]));
});
test("bukan giliran, tidak memilih, kartu bukan milik sendiri, kartu kembar: ditolak", () => {
  const s = meja(["j7 j8", ISI, LAIN], "j3"), j7 = s.tangan[0][0];
  tolak(W.main(s, 1, [s.tangan[1][2]]), "giliran"); tolak(W.main(s, 0, []), "kosong"); tolak(W.main(s, 0, [s.tangan[1][0]]), "milik"); tolak(W.main(s, 0, [j7, j7]), "milik");
  for (const x of [null, "j7", 5, [1.5], ["0"], [NaN]]) assert.equal(W.main(s, 0, x).ok, false);
});
test("fungsi tidak mengubah keadaan lama", () => {
  const s = meja(["j7 j8 mT", ISI, LAIN], "j3"), b = JSON.stringify(s); W.main(s, 0, [s.tangan[0][0]]); W.ambil(s, 0); W.bel(s, 0); W.pandangan(s, 0); assert.equal(JSON.stringify(s), b);
});

/* ---------- Pesanan Ganda ---------- */
test("Pesanan Ganda: angka sama sekaligus asal satu cocok, yang terakhir menentukan rasa", () => {
  const s = meja(["m7 h7 j7 t7 m1 m2", ISI, LAIN], "j3"), [m, hh, j, t] = s.tangan[0];
  const h = ok(W.main(s, 0, [m, j, t, hh])); assert.equal(h.s.rasa, 1); assert.equal(h.s.tangan[0].length, 2); assert.equal(h.s.buang.at(-1), hh); assert.equal(h.s.buang.length, 5);
  tolak(W.main(s, 0, [m, hh]), "beda");
});
test("Pesanan Ganda hanya untuk kartu berangka sama", () => {
  const s = meja(["j7 j8 jE hE m1", ISI, LAIN], "j3"), a = s.tangan[0]; tolak(W.main(s, 0, [a[0], a[1]]), "ganda"); tolak(W.main(s, 0, [a[2], a[3]]), "ganda"); tolak(W.main(s, 0, [a[0], a[2]]), "ganda");
});

/* ---------- ambil dan lewat ---------- */
test("ambil satu: tidak cocok = giliran lewat", () => {
  const s = meja(["m1 h2", ISI, LAIN], "j3", { atas: "t9" }), h = ok(W.ambil(s, 0)); assert.equal(h.kartu.length, 1); assert.equal(h.s.tangan[0].length, 3); assert.equal(h.s.giliran, 1);
});
test("ambil satu: cocok = boleh dikeluarkan (hanya kartu itu, boleh sebagai Pesanan Ganda) atau disimpan", () => {
  const s = meja(["m1 h9 j5", ISI, LAIN], "j3", { atas: "j9" }), h = ok(W.ambil(s, 0)), c = h.kartu[0]; assert.equal(h.s.giliran, 0); assert.equal(h.s.diambil, c);
  tolak(W.main(h.s, 0, [s.tangan[0][2]]), "diambil"); tolak(W.ambil(h.s, 0), "sudah");
  assert.equal(ok(W.main(h.s, 0, [c, s.tangan[0][1]])).s.rasa, 1);
  const l = ok(W.lewat(h.s, 0)); assert.equal(l.s.giliran, 1); assert.equal(l.s.diambil, -1); tolak(W.lewat(s, 0), "lewat");
});
test("tumpukan habis: buangan dikocok lagi, kartu teratas tetap di meja", () => {
  const s = meja(["m1 h2", ISI, LAIN], "j3"); s.buang = s.tumpukan.concat(s.buang); s.tumpukan = []; const atas = s.buang.at(-1), n = s.buang.length;
  const h = ok(W.ambil(s, 0)); assert.equal(h.kocok, true); assert.deepEqual(h.s.buang, [atas]); assert.equal(h.s.tumpukan.length, n - 2); assert.notDeepEqual(h.s.tumpukan, s.buang.slice(0, n - 2));
});
test("tumpukan dan buangan sama-sama habis: giliran tetap jalan tanpa kartu baru", () => {
  const s = meja(["m1 h2", ISI, LAIN], "j3"); s.tangan[1] = s.tangan[1].concat(s.tumpukan); s.tumpukan = []; const h = ok(W.ambil(s, 0)); assert.equal(h.kartu.length, 0); assert.equal(h.s.giliran, 1);
});

/* ---------- Es Tumpah ---------- */
test("Es Tumpah: pemain berikut mengambil 2, lalu gilirannya sesuai CONFIG.esLewat", () => {
  const s = meja(["jE m1 h2", ISI, LAIN], "j3"), h = ok(W.main(s, 0, [s.tangan[0][0]])); assert.equal(h.s.tumpah, 2);
  tolak(W.main(h.s, 1, [h.s.tangan[1][2]]), "es"); const a = ok(W.ambil(h.s, 1)); assert.equal(a.kartu.length, 2); assert.equal(a.s.tangan[1].length, 5); assert.equal(a.s.tumpah, 0);
  assert.equal(a.s.giliran, W.CONFIG.esLewat ? 2 : 1);
  if (!W.CONFIG.esLewat) ok(W.main(a.s, 1, [a.s.tangan[1][2]]));
});
test("Es Tumpah dibalas Es Tumpah rasa apa pun: hitungan diteruskan; Racikan tidak bisa membalas", () => {
  const s = meja([ISI, "hE R m1", "tE m2 m3"], "jE", { tumpah: 2, giliran: 1 }); tolak(W.main(s, 1, [s.tangan[1][1]], { rasa: 0 }), "es");
  let h = ok(W.main(s, 1, [s.tangan[1][0]])); assert.equal(h.s.tumpah, 4); h = ok(W.main(h.s, 2, [h.s.tangan[2][0]])); assert.equal(h.s.tumpah, 6); assert.equal(h.s.rasa, 3);
  assert.equal(ok(W.ambil(h.s, 0)).s.tangan[0].length, 9);
});

/* ---------- Traktir ---------- */
test("Traktir: beri satu kartu pilihan ke pemain mana pun", () => {
  const s = meja(["jT m1 h2 t5", ISI, LAIN], "j3"), [T, m1] = s.tangan[0], h = ok(W.main(s, 0, [T], { sasaran: 2, beri: m1 }));
  assert.ok(h.s.tangan[2].includes(m1)); assert.equal(h.s.tangan[0].length, 2); assert.equal(h.s.giliran, 1);
  tolak(W.main(s, 0, [T], { sasaran: 0, beri: m1 }), "sasaran"); tolak(W.main(s, 0, [T], { sasaran: 3, beri: m1 }), "sasaran"); tolak(W.main(s, 0, [T], { sasaran: 1, beri: T }), "beri"); tolak(W.main(s, 0, [T], { sasaran: 1 }), "beri"); tolak(W.main(s, 0, [T]), "sasaran");
});
test("Traktir sebagai kartu terakhir langsung menang tanpa memberi; memberi kartu terakhir sesuai CONFIG.traktirMenang", () => {
  const s = meja(["jT", ISI, LAIN], "j3"); assert.equal(ok(W.main(s, 0, [s.tangan[0][0]])).s.pemenang, 0);
  const d = meja(["jT m1", ISI, LAIN], "j3"), h = W.main(d, 0, [d.tangan[0][0]], { sasaran: 1, beri: d.tangan[0][1] });
  if (W.CONFIG.traktirMenang) assert.equal(ok(h).s.pemenang, 0); else tolak(h, "traktir-akhir");
});

/* ---------- Tukar Meja ---------- */
test("Tukar Meja: seluruh tangan ditukar dengan pemain pilihan, tidak boleh jadi kartu terakhir", () => {
  const s = meja(["jM m1 h2 t5", "m9", ISI], "j3"), h = ok(W.main(s, 0, [s.tangan[0][0]], { sasaran: 1 }));
  assert.deepEqual(h.s.tangan[0], s.tangan[1]); assert.deepEqual(h.s.tangan[1], s.tangan[0].slice(1)); assert.equal(h.s.lupa, 0); tolak(W.main(s, 0, [s.tangan[0][0]]), "sasaran");
  const a = meja(["jM", ISI, LAIN], "j3"); tolak(W.main(a, 0, [a.tangan[0][0]], { sasaran: 1 }), "tukar-akhir"); assert.deepEqual(W.semuaLangkah(a, 0), []);
});

/* ---------- Racikan Koki ---------- */
test("Racikan Koki cocok dengan apa saja dan memilih rasa berikutnya", () => {
  const s = meja(["R m1 h2", "h5 m2 t9", ISI], "j3"), R = s.tangan[0][0], h = ok(W.main(s, 0, [R], { rasa: 1 })); assert.equal(h.s.rasa, 1);
  ok(W.main(h.s, 1, [h.s.tangan[1][0]])); tolak(W.main(h.s, 1, [h.s.tangan[1][1]]), "beda");
  for (const r of [undefined, 4, -1, "1", 1.5]) tolak(W.main(s, 0, [R], { rasa: r }), "rasa");
  const a = meja(["R", ISI, LAIN], "j3"); assert.equal(ok(W.main(a, 0, [a.tangan[0][0]])).s.pemenang, 0);
});

/* ---------- Bel Kedai ---------- */
test("bel: ditekan sebelum mengeluarkan kartu kedua terakhir = aman", () => {
  const s = meja(["j7 m1", ISI, LAIN], "j3"), b = ok(W.bel(s, 0)); assert.equal(b.jenis, "siap"); const h = ok(W.main(b.s, 0, [s.tangan[0][0]])); assert.equal(h.s.lupa, -1); tolak(W.bel(h.s, 1), "bel");
});
test("bel: lupa, lalu dipencet sendiri sebelum ketahuan = aman", () => {
  const s = meja(["j7 m1", ISI, LAIN], "j3"), h = ok(W.main(s, 0, [s.tangan[0][0]])); assert.equal(h.s.lupa, 0); const b = ok(W.bel(h.s, 0)); assert.equal(b.jenis, "aman"); assert.equal(b.s.lupa, -1); assert.equal(b.s.tangan[0].length, 1);
});
test("bel: lupa dan ketahuan pemain lain = ambil 1", () => {
  const s = meja(["j7 m1", ISI, LAIN], "j3"), h = ok(W.main(s, 0, [s.tangan[0][0]])), b = ok(W.bel(h.s, 2)); assert.equal(b.jenis, "tegur"); assert.equal(b.sasaran, 0); assert.equal(b.s.tangan[0].length, 2); assert.equal(b.s.lupa, -1); assert.equal(b.s.giliran, 1);
});
test("bel: lewat satu giliran penuh = tidak bisa ditegur lagi", () => {
  const s = meja(["j7 m1", ISI, LAIN], "j3"), h = ok(W.main(s, 0, [s.tangan[0][0]])), l = ok(W.main(h.s, 1, [h.s.tangan[1][2]])); assert.equal(l.s.lupa, -1); tolak(W.bel(l.s, 2), "bel");
});
test("bel: tidak berlaku bila kartu masih banyak atau bukan giliranmu", () => {
  const s = meja(["j7 m1 m2 h4", "j5 m3", ISI], "j3"); tolak(W.bel(s, 0), "bel"); tolak(W.bel(s, 1), "bel"); tolak(W.bel(s, 9), "bel");
});
test("bel: Tukar Meja membuka bel hanya bila ada lawan yang kartunya tinggal satu", () => {
  tolak(W.bel(meja(["jM m1 m2 h4", ISI, LAIN], "j3"), 0), "bel"); ok(W.bel(meja(["jM m1 m2 h4", ISI, "t4"], "j3"), 0));
});
test("bel: bisa dipencet sebelum Pesanan Ganda yang menyisakan satu kartu", () => {
  const s = meja(["j7 m7 h7 m1", ISI, LAIN], "j3"), b = ok(W.bel(s, 0)); assert.equal(ok(W.main(b.s, 0, s.tangan[0].slice(0, 3))).s.lupa, -1);
});

/* ---------- akhir ---------- */
test("kartu habis duluan menang; sisanya urut menurut nilai kartu tersisa", () => {
  const s = meja(["j7", "R jE", "m9 h9", "m1 h2 j3"], "j3"), h = ok(W.main(s, 0, [s.tangan[0][0]])); assert.equal(h.s.tamat, true); assert.equal(h.s.pemenang, 0);
  assert.deepEqual(W.urutan(h.s).map((x) => x.p), [0, 3, 2, 1]); assert.deepEqual(W.urutan(h.s)[1], { p: 3, nilai: 6, sisa: 3 }); tolak(W.main(h.s, 1, [h.s.tangan[1][0]], { rasa: 1 }), "tamat"); tolak(W.ambil(h.s, 1), "tamat");
});

/* ---------- pandangan ---------- */
test("pandangan: tanpa tangan lawan, urutan tumpukan, benih, atau catatan langkah", () => {
  const s = ok(W.ambil(meja(["m1 h9 j5", "m2 h4 t6", "m4 h5 t8"], "j3", { atas: "j9" }), 0)).s, v = W.pandangan(s, 1);
  assert.deepEqual(v.tangan, s.tangan[1]); assert.deepEqual(v.jumlah, [4, 3, 3]); assert.equal(v.tumpukan, s.tumpukan.length);
  assert.equal(v.diambil, -1, "kartu yang baru diambil lawan rahasia"); for (const x of ["benih", "langkah", "kocok"]) assert.equal(x in v, false);
  const isi = JSON.stringify([v.tangan, v.buang]); for (const c of [...s.tangan[0], ...s.tangan[2]]) assert.equal(JSON.parse(isi).flat().includes(c), false);
  v.tangan.push(1); v.buang.push(1); assert.equal(s.tangan[1].length, 3); assert.equal(s.buang.length, 1);
});

/* ---------- komputer ---------- */
// Satu permainan penuh. Komputer hanya diberi pandangan; tiap langkah diperiksa utuh.
function mainkan(benih, tingkat, cek) {
  const r = acak(benih * 77 + 5), s0 = W.bagi(benih, tingkat.length); let s = s0, n = 0, h;
  while (!s.tamat) {
    assert.ok(n++ < 3000, "macet pada benih " + benih); const p = s.giliran, v = W.pandangan(s, p), a = W.pikir(v, tingkat[p], r);
    if (a.jenis === "main" && a.bel) { h = W.bel(s, p); if (h.ok) s = h.s; }
    h = W.jalankan(s, p, a); assert.ok(h.ok, JSON.stringify(a) + " ditolak: " + h.alasan); s = h.s;
    if (cek) assert.ok(W.utuh(s));
    if (s.lupa >= 0) for (let q = 0; q < s.n; q++) if (q !== s.lupa && s.lupa >= 0 && r() < W.CONFIG.tegur[tingkat[q]]) { s = W.bel(s, q).s; }
  }
  return s;
}
test("400 permainan acak selesai, kartu selalu utuh, semua tingkat dan jumlah pemain", () => {
  const T = ["mudah", "sedang", "sulit"];
  for (let b = 1; b <= 400; b++) { const s = mainkan(b, Array.from({ length: 3 + b % 2 }, (_, i) => T[(b + i) % 3]), true); assert.ok(s.pemenang >= 0); }
});
test("300 permainan dengan langkah sembarang juga tidak macet", () => {
  for (let b = 1; b <= 300; b++) {
    const r = acak(b); let s = W.bagi(b, 3 + b % 2), n = 0;
    while (!s.tamat) { assert.ok(n++ < 5000); const l = W.semuaLangkah(s, s.giliran), h = l.length ? W.jalankan(s, s.giliran, l[Math.floor(r() * l.length)]) : s.diambil >= 0 ? W.lewat(s, s.giliran) : W.ambil(s, s.giliran); s = ok(h).s; }
  }
});
test("semuaLangkah: semua sah, dan kosong berarti memang tidak ada kartu yang bisa keluar", () => {
  for (let b = 1; b <= 150; b++) {
    const s = W.bagi(b, 4), p = s.giliran, l = W.semuaLangkah(s, p); l.forEach((a) => ok(W.jalankan(s, p, a)));
    const bisa = W.bisa(s, p); s.tangan[p].forEach((c) => { if (W.main(s, p, [c], { sasaran: (p + 1) % 4, beri: s.tangan[p].find((x) => x !== c), rasa: 0 }).ok) assert.ok(bisa.includes(c)); });
  }
});
test("tingkat lebih tinggi lebih sering menang; pemain sedang melawan 3 komputer wajar", () => {
  const menang = (aku, lawan) => { let m = 0; for (let b = 1; b <= 1500; b++) if (mainkan(b, [aku, lawan, lawan, lawan]).pemenang === 0) m++; return m / 1500; };
  const a = menang("sedang", "mudah"), b = menang("sulit", "sedang"); assert.ok(a > .3, "sedang vs mudah " + a); assert.ok(b > .29, "sulit vs sedang " + b);
});
test("satu langkah komputer jauh di bawah 300 ms", () => {
  const s = W.bagi(3, 4); s.tangan[0] = s.tangan[0].concat(s.tumpukan.splice(0, 30)); s.giliran = 0; const t = performance.now(); W.pikir(W.pandangan(s, 0), "sulit", acak(1)); assert.ok(performance.now() - t < 300);
});

/* ---------- simpanan ---------- */
test("simpanan: diputar ulang persis sama, termasuk bel dan kocok ulang", () => {
  for (let b = 1; b < 30; b++) { const s = mainkan(b, ["mudah", "sedang", "sulit"]); assert.deepEqual(W.dariSimpanan(JSON.parse(JSON.stringify(W.keSimpanan(s)))), s); }
});
test("simpanan rusak = null", () => {
  const d = W.keSimpanan(mainkan(3, ["mudah", "mudah", "mudah"])), ubah = (o) => Object.assign(JSON.parse(JSON.stringify(d)), o);
  for (const x of [null, 5, "x", [], {}, ubah({ v: 2 }), ubah({ n: 7 }), ubah({ benih: "1" }), ubah({ benih: 1.5 }), ubah({ langkah: "a" }), ubah({ langkah: [["m", [999]]] }), ubah({ langkah: [["z"]] }), ubah({ langkah: [null] }), ubah({ langkah: [["m", null, null]] }), ubah({ langkah: Array(5000).fill(["a"]) }), ubah({ langkah: d.langkah.concat([["a"]]) })]) assert.equal(W.dariSimpanan(x), null, JSON.stringify(x)?.slice(0, 80));
});

/* ---------- karya sendiri + sambungan ---------- */
test("tidak memakai kata milik game bermerek, dan id terdaftar di jatah.js dan juara.sql", () => {
  for (const f of ["index.html", "inti.js", "kedai.js", "kedai.css"]) assert.doesNotMatch(readFileSync(new URL("../kolam/warna-kedai/" + f, import.meta.url), "utf8"), /\buno\b|mattel|skip|reverse|wild|draw (two|four)/i, f);
  assert.match(readFileSync(new URL("../kolam/game-bersama/jatah.js", import.meta.url), "utf8"), /"warna-kedai"/);
  assert.match(readFileSync(new URL("../kolam/juara.sql", import.meta.url), "utf8"), /'warna-kedai'/);
});

/* ---------- mode Santai dan ronde belajar ---------- */
const S0 = (o) => Object.assign(W.bagi(3, 4, "santai"), o);
test("Santai: 104 kartu, 7 per orang, id lama tidak bergeser, tanpa Traktir dan Tukar Meja, pembuka selalu angka", () => {
  const d = W.dek("santai"), n = (j) => d.filter((c) => W.jenis(c) === j).length; assert.equal(d.length, 104); assert.deepEqual(["angka", "es", "hujan", "lewati", "balik", "racikan", "traktir", "tukar"].map(n), [72, 8, 4, 8, 8, 4, 0, 0]);
  assert.equal(W.dek().length, 100); assert.ok(W.dek().every((c) => c < 128)); assert.ok(d.filter((c) => c > 135).every((c) => W.rasa(c) >= 0 && W.rasa(c) < 4)); assert.deepEqual([128, 135].map(W.rasa), [-1, -1]);
  for (let b = 1; b < 300; b++) { const s = W.bagi(b, 2 + b % 3, "santai"); assert.ok(W.utuh(s)); assert.ok(s.tangan.every((t) => t.length === 7)); assert.equal(W.jenis(s.buang.at(-1)), "angka"); }
  assert.equal(W.bagi(1, 4, "ngawur"), null);
});
test("Santai: +2 dibalas +2 atau +4, +4 hanya +4, jumlahnya menumpuk, yang kena mengambil semua dan kehilangan giliran", () => {
  let s = S0({ giliran: 0, tangan: [[72 + 4, 0, 1], [72 + 16, 128, 20], [129, 72 + 28, 21], [72 + 40, 22, 23]], buang: [2], rasa: 0 }), h;
  h = W.main(s, 0, [76]); assert.equal(h.s.tumpah, 2); assert.equal(h.s.giliran, 1); h = W.main(h.s, 1, [128], { rasa: 2 }); assert.equal(h.s.tumpah, 6); assert.equal(h.s.rasa, 2);
  assert.equal(W.main(h.s, 2, [100]).alasan, "es"); h = W.main(h.s, 2, [129], { rasa: 3 }); assert.equal(h.s.tumpah, 10); assert.equal(W.main(h.s, 3, [112]).alasan, "es");
  h = W.ambil(h.s, 3); assert.equal(h.kartu.length, 10); assert.equal(h.lanjut, false); assert.equal(h.s.giliran, 0); assert.equal(h.s.tumpah, 0); assert.equal(W.main(s, 0, [76, 0]).ok, false);
});
test("Santai: Antre Dulu melewati, Aduk Balik membalik arah (berdua = lewati), kartu terakhir boleh apa pun", () => {
  const t = [[136, 152, 0, 1], [140, 20, 21], [22, 23, 24], [25, 26, 27]]; let h = W.main(S0({ giliran: 0, tangan: t, buang: [2], rasa: 0 }), 0, [136]); assert.equal(h.s.giliran, 2);
  h = W.main(S0({ giliran: 0, tangan: t, buang: [2], rasa: 0 }), 0, [152]); assert.equal(h.s.arah, -1); assert.equal(h.s.giliran, 3); h = W.ambil(h.s, 3); if (h.lanjut) h = W.lewat(h.s, 3); assert.equal(h.s.giliran, 2);
  h = W.main(Object.assign(W.bagi(3, 2, "santai"), { giliran: 0, tangan: [[152, 0, 1], [20, 21]], buang: [2], rasa: 0 }), 0, [152]); assert.equal(h.s.giliran, 0);
  for (const c of [76, 120, 128, 136, 152]) { h = W.main(S0({ giliran: 0, tangan: [[c], [20], [21], [22]], buang: [2], rasa: 0 }), 0, [c]); assert.ok(h.ok && h.s.tamat && h.s.pemenang === 0, W.jenis(c)); }
});
test("Santai: Pesanan Ganda tidak ada; Lengkap tetap punya", () => {
  const o = { giliran: 0, tangan: [[4, 22, 1], [20], [21], [23]], buang: [2], rasa: 0 }; assert.equal(W.main(S0(o), 0, [4, 22]).alasan, "ganda"); assert.ok(W.main(Object.assign(W.bagi(3, 4), o), 0, [4, 22]).ok); assert.ok(W.semuaLangkah(S0(o), 0).every((a) => a.kk.length === 1));
});
test("Santai: 600 permainan tidak macet, kartu utuh, simpanan diputar ulang sama", () => {
  let jumlah = 0; for (let b = 1; b <= 600; b++) {
    const n = 2 + b % 3; let x = b, s = W.bagi(b, n, "santai"), k = 0; const r = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
    while (!s.tamat) { assert.ok(++k < 800, "macet " + b); const a = W.pikir(W.pandangan(s, s.giliran), ["mudah", "sedang", "sulit"][b % 3], r); if (a.bel) { const h = W.bel(s, s.giliran); if (h.ok) s = h.s; } const h = W.jalankan(s, s.giliran, a); assert.ok(h.ok, h.alasan); s = h.s; if (s.lupa >= 0 && r() < .4) s = W.bel(s, (s.lupa + 1) % n).s; }
    assert.ok(W.utuh(s)); jumlah += k; if (b % 20 === 0) assert.deepEqual(W.dariSimpanan(JSON.parse(JSON.stringify(W.keSimpanan(s)))), s);
  } console.log("rata-rata langkah Santai:", (jumlah / 600).toFixed(1));
});
test("simpanan lama tanpa mode tetap terbuka sebagai Lengkap", () => {
  const d = W.keSimpanan(W.bagi(9, 4)); delete d.mode; const s = W.dariSimpanan(d); assert.equal(s.mode, "lengkap"); assert.ok(s.tangan.every((t) => t.length === 12)); assert.equal(W.dariSimpanan({ ...d, mode: "x" }), null);
});
test("ronde belajar: aturan mesin yang sama, tiap langkah sah, kartu utuh, pemain menang", () => {
  let s = W.belajar(); assert.ok(W.utuh(s));
  for (const a of W.NASKAH) { assert.equal(s.giliran, a.p); if (a.jenis === "ambil" && !a.p) assert.equal(W.bisa(s, 0).length, 0, "memang tidak ada yang cocok"); const h = a.jenis === "bel" ? W.bel(s, a.p) : W.jalankan(s, a.p, a); assert.ok(h.ok, a.jenis + " " + h.alasan); s = h.s; assert.equal(s.lupa, -1); }
  assert.ok(s.tamat && s.pemenang === 0 && W.utuh(s));
});
