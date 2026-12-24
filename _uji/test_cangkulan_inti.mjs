// Aturan & lawan komputer Cangkulan (kolam/cangkulan/inti.js). Jalankan: node --test _uji/test_cangkulan_inti.mjs
// Sumber aturan: pagat.com/inflation/cangkul.html, gamerules.com/rules/cangkul. Tebakan = nilai CONFIG, tiap tebakan diuji untuk kedua nilainya.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const C = createRequire(import.meta.url)("../kolam/cangkulan/inti.js");
const HURUF = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], GAMBAR = "shkw"; // sekop hati keriting wajik
const k = (t) => t.trim().split(/\s+/).filter(Boolean).map((x) => (x[0] === "*" ? 51 + +x[1] : C.kartu(GAMBAR.indexOf(x.at(-1)), HURUF.indexOf(x.slice(0, -1))))); // *1 *2 = joker
const KW = (aturan) => Object.assign({}, C.CONFIG, aturan);
// Keadaan buatan: tangan + tumpukan ditentukan, sisanya dianggap sudah dibuang. Meja kosong, pemain o.giliran memimpin.
function meja(tangan, o = {}) {
  const s = C.bagi(1, tangan.length, KW(o.aturan)), n = tangan.length;
  s.tangan = tangan.map(k); s.tumpuk = k(o.tumpuk || ""); s.meja = []; s.gambar = -1; s.awal = o.giliran || 0;
  const ada = new Set([...s.tangan.flat(), ...s.tumpuk]);
  s.buang = Array.from({ length: 52 + s.aturan.joker }, (_, c) => c).filter((c) => !ada.has(c));
  const arah = s.aturan.arah === "kiri" ? -1 : 1;
  s.antre = Array.from({ length: n }, (_, i) => (((s.awal + arah * i) % n) + n) % n); s.giliran = s.antre[0];
  return s;
}
const jalan = (s, p, t) => { const h = C.main(s, p, k(t)[0]); assert.ok(h.ok, t + " ditolak: " + h.alasan); return h; };
const gali = (s, p) => { const h = C.cangkul(s, p); assert.ok(h.ok, h.alasan); return h; };
const ISI = "2s 3s 4s";

/* ---------- kartu dan pembagian ---------- */
test("hadiah mati", () => assert.equal(C.CONFIG.hadiah, false));
test("nama gambar mengikuti pemilik: keriting = daun, sekop = sekop", () => assert.deepEqual([0, 1, 2, 3].map(C.namaGambar), ["sekop", "hati", "daun", "wajik"]));
test("bagi: 7 kartu tiap orang, 1 pembuka di meja, sisanya tumpukan; 52 kartu utuh", () => {
  for (const n of [2, 3, 4]) for (let b = 0; b < 40; b++) {
    const s = C.bagi(b, n); assert.deepEqual(s.tangan.map((t) => t.length), Array(n).fill(7)); assert.equal(s.meja.length, 1); assert.equal(s.meja[0].p, -1);
    assert.equal(s.gambar, C.gambar(s.meja[0].c)); assert.equal(s.tumpuk.length, 52 - 7 * n - 1); assert.ok(C.utuh(s)); assert.equal(s.antre.length, n); assert.equal(s.giliran, s.antre[0]);
  }
});
test("bagi: benih sama = kartu sama, benih lain = lain; hanya 2 sampai 4 orang", () => {
  assert.deepEqual(C.bagi(7, 4), C.bagi(7, 4)); assert.notDeepEqual(C.bagi(8, 4).tangan, C.bagi(7, 4).tangan);
  for (const n of [1, 5, 2.5, "3", null]) assert.equal(C.bagi(1, n), null);
});
test("CONFIG.kartuAwal: 7 atau 5", () => { assert.equal(C.bagi(1, 4).tangan[0].length, 7); assert.equal(C.bagi(1, 4, KW({ kartuAwal: 5 })).tangan[0].length, 5); });
test("CONFIG.pembuka: tumpukan = kartu dibuka; bebas = pemain pertama memulai kartu apa saja", () => {
  const s = C.bagi(3, 4, KW({ pembuka: "bebas" })); assert.equal(s.meja.length, 0); assert.equal(s.gambar, -1); assert.equal(C.semuaLangkah(s, s.giliran).length, 7); assert.ok(C.utuh(s));
});
test("CONFIG.mulai: acak = semua kursi pernah mulai; tuan = kursi 0 selalu mulai", () => {
  const a = new Set(), b = new Set();
  for (let i = 0; i < 80; i++) { a.add(C.bagi(i, 4).giliran); b.add(C.bagi(i, 4, KW({ mulai: "tuan" })).giliran); }
  assert.equal(a.size, 4); assert.deepEqual([...b], [0]);
});
test("CONFIG.arah: kanan = berlawanan jarum jam (p + 1), kiri = sebaliknya", () => {
  assert.deepEqual(C.bagi(1, 4, KW({ mulai: "tuan" })).antre, [0, 1, 2, 3]); assert.deepEqual(C.bagi(1, 4, KW({ mulai: "tuan", arah: "kiri" })).antre, [0, 3, 2, 1]);
});

/* ---------- mengikuti gambar ---------- */
test("pemimpin putaran bebas, berikutnya wajib gambar yang sama", () => {
  let s = meja(["5h 9k " + ISI, "7h 9w", "2h 3h"]); assert.equal(C.semuaLangkah(s, 0).length, 5);
  s = jalan(s, 0, "5h").s; assert.equal(s.giliran, 1); assert.deepEqual(C.semuaLangkah(s, 1), k("7h")); assert.equal(C.sah(s, 1, k("9w")[0]).alasan, "gambar");
});
test("sah menolak: bukan giliran, bukan kartunya, masukan aneh", () => {
  const s = meja(["5h 9k", "7h 9w"]);
  assert.equal(C.sah(s, 1, k("7h")[0]).alasan, "giliran"); assert.equal(C.sah(s, 0, k("7h")[0]).alasan, "tangan");
  for (const c of [null, undefined, "5", 99, -1, 1.5, [18]]) assert.equal(C.sah(s, 0, c).ok, false);
  for (const p of [-1, 9, "0", null]) { assert.equal(C.sah(s, p, k("5h")[0]).ok, false); assert.equal(C.cangkul(s, p).ok, false); }
});
test("main tidak mengubah keadaan lama", () => { const s = meja(["5h 9k", "7h 9w"]), t = JSON.stringify(s); C.main(s, 0, k("5h")[0]); C.cangkul(s, 0); assert.equal(JSON.stringify(s), t); });
test("kartu tertinggi pada gambar itu menang, memimpin berikutnya, kartu meja dibuang", () => {
  let s = meja(["5h " + ISI, "Kh 5s", "9h 6s"]); s = jalan(s, 0, "5h").s; s = jalan(s, 1, "Kh").s; const h = jalan(s, 2, "9h");
  assert.equal(h.pemenang, 1); assert.equal(h.s.giliran, 1); assert.deepEqual(h.s.antre, [1, 2, 0]); assert.equal(h.s.meja.length, 0); assert.equal(h.s.gambar, -1); assert.ok(C.utuh(h.s));
});
test("CONFIG.asTinggi: As mengalahkan Raja, atau paling rendah", () => {
  const pemenang = (as) => { let s = meja(["Ah " + ISI, "Kh 5s"], { aturan: { asTinggi: as } }); s = jalan(s, 0, "Ah").s; return jalan(s, 1, "Kh").pemenang; };
  assert.equal(C.CONFIG.asTinggi, true); assert.equal(pemenang(true), 0); assert.equal(pemenang(false), 1);
});
test("kartu pembuka dari tumpukan bukan milik siapa pun: pemenangnya pemain dengan kartu tertinggi", () => {
  let s = meja(["5h " + ISI, "9h 5s"]); s.buang = s.buang.filter((c) => c !== k("Ah")[0]); s.meja = [{ p: -1, c: k("Ah")[0] }]; s.gambar = 1;
  s = jalan(s, 0, "5h").s; assert.equal(jalan(s, 1, "9h").pemenang, 1);
});

/* ---------- mencangkul ---------- */
test("tidak punya gambarnya: mencangkul sampai dapat, lalu kartu itu yang keluar", () => {
  let s = meja(["5h " + ISI, "9w 9k"], { tumpuk: "Kh 7h 2w 3w 4k" }); s = jalan(s, 0, "5h").s; // tumpukan diambil dari ujung kanan (atas)
  assert.deepEqual(C.semuaLangkah(s, 1), []); const h = gali(s, 1);
  assert.deepEqual(h.ambil, k("4k 3w 2w 7h")); assert.equal(h.dapat, k("7h")[0]); assert.equal(h.lewat, false); assert.equal(h.s.giliran, 1);
  assert.deepEqual(C.semuaLangkah(h.s, 1), k("7h")); assert.equal(h.s.tangan[1].length, 6); assert.ok(C.utuh(h.s));
  assert.equal(C.cangkul(h.s, 1).alasan, "punya"); assert.equal(jalan(h.s, 1, "7h").pemenang, 1);
});
test("masih punya gambarnya atau sedang memimpin: tidak boleh mencangkul", () => {
  let s = meja(["5h 9k", "7h 9w"], { tumpuk: "2h" }); assert.equal(C.cangkul(s, 0).alasan, "punya"); s = jalan(s, 0, "5h").s; assert.equal(C.cangkul(s, 1).alasan, "punya"); assert.equal(C.cangkul(s, 0).alasan, "giliran");
});
test("CONFIG.habisTumpukan lewat: yang tidak punya dilewati, kartu meja dibuang", () => {
  let s = meja(["5h " + ISI, "9w 9k", "7h 5s"], { tumpuk: "2k", aturan: { habisTumpukan: "lewat" } }); s = jalan(s, 0, "5h").s; const h = gali(s, 1);
  assert.deepEqual([h.ambil, h.dapat, h.lewat], [k("2k"), -1, true]); assert.equal(h.s.giliran, 2); const z = jalan(h.s, 2, "7h");
  assert.equal(z.pemenang, 2); assert.deepEqual(z.pungut, []); assert.equal(z.s.tangan[1].length, 3); assert.ok(C.utuh(z.s));
});
test("CONFIG.habisTumpukan ambil: yang tidak punya memungut kartu di meja, pemenang tetap memimpin", () => {
  let s = meja(["5h " + ISI, "9w 9k", "7h 5s"], { aturan: { habisTumpukan: "ambil" } }); s = jalan(s, 0, "5h").s; s = gali(s, 1).s; const z = jalan(s, 2, "7h");
  assert.equal(z.pemenang, 2); assert.equal(z.s.giliran, 2); assert.deepEqual(z.pungut, [{ p: 1, c: k("5h")[0] }, { p: 1, c: k("7h")[0] }]); assert.equal(z.s.tangan[1].length, 4); assert.ok(C.utuh(z.s));
});
test("ambil: dua orang tidak punya = kartu meja dibagi bergantian mulai yang lewat duluan", () => {
  let s = meja(["5h " + ISI, "9w 9k", "7h 5s", "3w 4w"], { aturan: { habisTumpukan: "ambil" } });
  s = jalan(s, 0, "5h").s; s = gali(s, 1).s; s = jalan(s, 2, "7h").s; const z = gali(s, 3);
  assert.deepEqual(z.pungut.map((x) => x.p), [1, 3]); assert.equal(z.pemenang, 2); assert.ok(C.utuh(z.s));
});
test("semua lewat pada kartu pembuka: pemimpin yang sama memulai lagi", () => {
  let s = meja(["5s 6s", "9w 9k"]); s.buang = s.buang.filter((c) => c !== k("Ah")[0]); s.meja = [{ p: -1, c: k("Ah")[0] }]; s.gambar = 1;
  s = gali(s, 0).s; const h = gali(s, 1); assert.equal(h.pemenang, 0); assert.equal(h.s.giliran, 0); assert.ok(C.utuh(h.s));
});

/* ---------- habis dan kalah ---------- */
test("kartu habis duluan menang, permainan lanjut sampai tinggal satu orang, dia yang kalah", () => {
  let s = meja(["5h", "7h 5s 6s", "9h 8s"]); let h = jalan(s, 0, "5h"); assert.equal(h.habis, true); assert.deepEqual(h.s.selesai, [0]); assert.equal(h.s.tamat, false);
  s = jalan(h.s, 1, "7h").s; h = jalan(s, 2, "9h"); assert.equal(h.pemenang, 2); h = jalan(h.s, 2, "8s"); assert.equal(h.s.tamat, true); assert.deepEqual(h.s.selesai, [0, 2, 1]);
  assert.equal(C.semuaLangkah(h.s, 1).length, 0); assert.equal(C.cangkul(h.s, 1).ok, false);
});
test("CONFIG.sampaiSatu false: berhenti begitu ada yang habis, sisanya diurut dari kartu paling sedikit", () => {
  const h = jalan(meja(["5h", "7h 5s 6s", "9h 8s"], { aturan: { sampaiSatu: false } }), 0, "5h"); assert.equal(h.s.tamat, true); assert.deepEqual(h.s.selesai, [0, 2, 1]);
});
test("CONFIG.penerus: pemenang putaran yang kartunya habis diganti orang sesudahnya, atau pemilik kartu tertinggi berikutnya", () => {
  const w = (penerus) => { let s = meja(["Ah", "3h 5s", "9h 8s"], { aturan: { penerus } }); s = jalan(s, 0, "Ah").s; s = jalan(s, 1, "3h").s; const h = jalan(s, 2, "9h"); assert.equal(h.pemenang, 0); return h.s.giliran; };
  assert.equal(w("berikut"), 1); assert.equal(w("tertinggi"), 2);
});

/* ---------- joker ---------- */
test("CONFIG.joker: 0 = 52 kartu, 1 atau 2 = ikut dikocok dan tidak pernah jadi pembuka", () => {
  for (const joker of [0, 1, 2]) for (let b = 0; b < 120; b++) { const s = C.bagi(b, 3, KW({ joker })); assert.equal([...s.tangan.flat(), ...s.tumpuk, ...s.meja.map((x) => x.c)].length, 52 + joker); assert.ok(C.utuh(s)); assert.ok(s.gambar < 4 && s.gambar >= 0); }
});
test("joker boleh menggantikan gambar apa pun dan selalu menang; dipimpin joker = orang berikutnya menentukan gambar", () => {
  const aturan = { joker: 2 };
  let s = meja(["5h " + ISI, "*1 9w", "Ah 8s"], { aturan }); s = jalan(s, 0, "5h").s; assert.deepEqual(C.semuaLangkah(s, 1), k("*1")); s = jalan(s, 1, "*1").s; assert.equal(jalan(s, 2, "Ah").pemenang, 1);
  s = meja(["*1 " + ISI, "9w 9k", "Ah 8w"], { aturan }); s = jalan(s, 0, "*1").s; assert.equal(C.semuaLangkah(s, 1).length, 2); s = jalan(s, 1, "9w").s; assert.equal(s.gambar, 3); assert.deepEqual(C.semuaLangkah(s, 2), k("8w")); assert.equal(jalan(s, 2, "8w").pemenang, 0);
});

/* ---------- pandangan, simpanan ---------- */
test("pandangan: tanpa tangan lawan, tanpa isi tumpukan, tanpa benih dan langkah", () => {
  const s = C.bagi(12345, 4), v = C.pandangan(s, 2), rahasia = new Set([...s.tumpuk, ...s.tangan[0], ...s.tangan[1], ...s.tangan[3]]);
  assert.deepEqual(v.tangan, [null, null, s.tangan[2], null]); assert.equal(v.tumpuk, undefined); assert.equal(v.benih, undefined); assert.equal(v.langkah, undefined); assert.equal(v.sisa, s.tumpuk.length); assert.deepEqual(v.jumlah, [7, 7, 7, 7]);
  const angka = []; JSON.stringify([v.tangan, v.buang, v.meja.map((x) => x.c)], (_, x) => { if (typeof x === "number") angka.push(x); return x; });
  assert.ok(!angka.some((c) => rahasia.has(c))); assert.deepEqual(C.semuaLangkah(v, s.giliran), s.giliran === 2 ? C.semuaLangkah(s, 2) : []);
});
test("ingatan umum: yang mencangkul hati tidak punya hati, sampai mencangkul gambar lain lagi", () => {
  let s = meja(["5h 6w " + ISI, "9k 9s"], { tumpuk: "8k 2h 3w 7h 2k" }); s = jalan(s, 0, "5h").s; s = gali(s, 1).s; s = jalan(s, 1, "7h").s;
  assert.equal(s.kosong[1][1], true); assert.equal(s.kosong[1][0], false); s = jalan(s, 1, "9s").s; s = jalan(s, 0, "2s").s; s = jalan(s, 1, "2k").s; s = gali(s, 0).s; assert.equal(s.kosong[0][2], false); // dapat daun, belum dikeluarkan
  s = jalan(s, 0, "8k").s; assert.equal(s.kosong[0][2], true);
});
test("ingatan umum tidak pernah salah di permainan sungguhan", () => {
  for (const habisTumpukan of ["lewat", "ambil"]) for (let b = 0; b < 60; b++) {
    let s = C.bagi(b, 4, KW({ habisTumpukan })); while (!s.tamat) { s = langkahKomputer(s, "sedang"); s.kosong.forEach((x, p) => x.forEach((y, g) => { if (y) assert.ok(!s.tangan[p].some((c) => C.gambar(c) === g)); })); }
  }
});
test("simpanan: diputar ulang sama persis; rusak = null", () => {
  let s = C.bagi(99, 3); for (let i = 0; i < 14; i++) s = langkahKomputer(s, "sedang");
  const d = JSON.parse(JSON.stringify(C.keSimpanan(s))); assert.deepEqual(C.dariSimpanan(d), s);
  for (const x of [null, 5, "x", {}, { ...d, benih: "1" }, { ...d, benih: -1 }, { ...d, n: 9 }, { ...d, langkah: "a" }, { ...d, langkah: [99] }, { ...d, langkah: [["<img>"]] }, { ...d, langkah: Array(5000).fill(-1) }]) assert.equal(C.dariSimpanan(x), null);
});

/* ---------- komputer dan panjang permainan ---------- */
function langkahKomputer(s, tingkat) {
  const p = s.giliran, c = C.pikir(C.pandangan(s, p), tingkat), h = c === null ? C.cangkul(s, p) : C.main(s, p, c);
  assert.ok(h.ok, "langkah komputer ditolak: " + h.alasan); return h.s;
}
test("semua tingkat selalu memilih langkah sah dan permainan selalu selesai, kartu selalu utuh, di semua CONFIG", () => {
  const beda = [{}, { habisTumpukan: "lewat" }, { habisTumpukan: "ambil" }, { joker: 2 }, { asTinggi: false }, { pembuka: "bebas" }, { arah: "kiri" }, { kartuAwal: 5 }, { sampaiSatu: false }, { penerus: "tertinggi" }, { habisTumpukan: "ambil", joker: 1 }];
  for (const a of beda) for (const n of [2, 3, 4]) for (const t of ["mudah", "sedang", "sulit"]) for (let b = 0; b < (t === "sulit" ? 3 : 15); b++) {
    let s = C.bagi(b * 31 + n, n, KW(a)), i = 0; while (!s.tamat) { s = langkahKomputer(s, t); assert.ok(++i < 1500); if (i % 9 === 0) assert.ok(C.utuh(s)); }
    assert.equal(new Set(s.selesai).size, n); assert.ok(C.utuh(s));
  }
});
test("batas aman: sampai batasPutaran permainan ditutup, urut dari kartu paling sedikit", () => {
  let s = C.bagi(5, 4, KW({ batasPutaran: 2 })); while (!s.tamat) s = langkahKomputer(s, "sedang");
  assert.equal(s.putaran, 2); assert.equal(s.batas, true); const j = s.selesai.map((p) => s.tangan[p].length); assert.deepEqual(j, j.slice().sort((a, b) => a - b));
});
