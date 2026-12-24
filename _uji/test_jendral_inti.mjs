// Aturan & lawan komputer Jendral (kolam/jendral/inti.js). Jalankan: node --test _uji/test_jendral_inti.mjs
// Sumber aturan: RANCANGAN/koi/game/jendral/ATURAN.md. Tebakan = nilai CONFIG, tiap tebakan diuji untuk kedua nilainya.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const J = createRequire(import.meta.url)("../kolam/jendral/inti.js");
const HURUF = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"], GAMBAR = "shkw"; // sekop hati keriting wajik
const k = (t) => t.trim().split(/\s+/).filter(Boolean).map((x) => J.kartu(GAMBAR.indexOf(x.at(-1)), HURUF.indexOf(x.slice(0, -1))));
const KW = (aturan) => Object.assign({}, J.CONFIG, aturan);
// Keadaan buatan: tangan ditentukan, kartu lain dianggap sudah keluar. Bawaan: bukan putaran pertama lagi (wajib = -1).
function meja(tangan, o = {}) {
  const s = J.bagi(1, tangan.length, o.aturan);
  s.tangan = tangan.map(k); const ada = new Set(s.tangan.flat());
  s.sisa = []; s.buang = Array.from({ length: 52 }, (_, c) => c).filter((c) => !ada.has(c));
  s.giliran = o.giliran || 0; s.wajib = o.wajib ? k(o.wajib)[0] : -1;
  return s;
}
const jalan = (s, p, t) => { const h = J.main(s, p, k(t)); assert.ok(h.ok, t + " ditolak: " + h.alasan); return h.s; };
const tolak = (s, p, t, alasan) => { const h = J.sah(s, p, k(t)); assert.equal(h.ok, false, t + " seharusnya ditolak"); if (alasan) assert.equal(h.alasan, alasan); };
const boleh = (s, p, t) => { const h = J.sah(s, p, k(t)); assert.ok(h.ok, t + " ditolak: " + h.alasan); };
const lewat = (s, p) => { const h = J.lewat(s, p); assert.ok(h.ok, h.alasan); return h; };
const ISI = "3h 4h 6h 9h"; // kartu pengisi supaya tangan tidak langsung habis

/* ---------- kartu dan pembagian ---------- */
test("hadiah mati", () => assert.equal(J.CONFIG.hadiah, false));
test("urutan kartu 3 paling kecil sampai 2 paling besar, 52 kartu tanpa joker", () => {
  assert.deepEqual(HURUF.map((_, i) => J.angka(J.kartu(2, i))), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(new Set(Array.from({ length: 52 }, (_, c) => J.gambar(c) + "-" + J.angka(c))).size, 52);
});
test("bagi berempat: 13 kartu tiap orang, tidak ada sisa, benih sama = kartu sama", () => {
  const s = J.bagi(7, 4); assert.deepEqual(s.tangan.map((t) => t.length), [13, 13, 13, 13]); assert.deepEqual(s.sisa, []);
  assert.deepEqual(J.bagi(7, 4), s); assert.notDeepEqual(J.bagi(8, 4).tangan, s.tangan); assert.ok(J.utuh(s));
});
test("bagi: hanya 3 atau 4 orang", () => { assert.equal(J.bagi(1, 2), null); assert.equal(J.bagi(1, 5), null); });
test("bertiga: 17 kartu, 1 kartu acak dibuang tertutup dan tidak terlihat siapa pun (pemilik 24 Des)", () => {
  const buang = new Set();
  for (let b = 1; b < 300; b++) { const s = J.bagi(b, 3); buang.add(s.sisa[0]); for (const p of [0, 1, 2]) assert.deepEqual(J.pandangan(s, p).sisa, []); }
  assert.ok(buang.size > 45, "kartu yang dibuang harus acak");
  assert.deepEqual(J.pandangan(J.bagi(5, 3, KW({ sisaBertiga: "terbuka" })), 0).sisa.length, 1);
});
test("CONFIG.sisaBertiga: bertiga 17 kartu + 1 sisa", () => {
  for (let b = 1; b < 60; b++) { const s = J.bagi(b, 3); assert.deepEqual(s.tangan.map((t) => t.length), [17, 17, 17]); assert.equal(s.sisa.length, 1); assert.ok(J.utuh(s)); }
});
test("CONFIG.sisaBertiga: diambil = pemegang daun terkecil mendapat kartu ke-18", () => {
  for (let b = 1; b < 200; b++) {
    const s = J.bagi(b, 3, KW({ sisaBertiga: "diambil" })); assert.equal(s.sisa.length, 0); assert.equal(s.tangan[s.giliran].length, 18);
    assert.ok(s.tangan[s.giliran].includes(s.wajib)); assert.equal(s.wajib, k("3k")[0]); assert.ok(J.utuh(s));
  }
});
test("bertiga dan sisanya 3 daun: pemegang daun terkecil yang mulai dengan kartu itu", () => {
  let ketemu = 0;
  for (let b = 1; b < 600; b++) {
    const s = J.bagi(b, 3); if (s.sisa[0] !== k("3k")[0]) continue; ketemu++;
    const daun = s.tangan.flat().filter((c) => J.gambar(c) === 2), min = Math.min(...daun);
    assert.equal(s.wajib, min); assert.ok(s.tangan[s.giliran].includes(min));
  }
  assert.ok(ketemu > 0);
});

test("kocok ulang: tidak ada tangan tanpa J, Q, atau K (pemilik 24 Des)", () => {
  let ulang = 0; const gambarOrang = (c) => J.angka(c) >= 8 && J.angka(c) <= 10;
  for (const n of [3, 4]) for (let b = 1; b <= 1500; b++) {
    const s = J.bagi(b, n); s.tangan.forEach((t) => assert.ok(t.some(gambarOrang), "benih " + b)); assert.ok(J.utuh(s)); ulang += s.kocokUlang;
    if (s.kocokUlang) assert.deepEqual(J.bagi(b, n), s);
  }
  assert.ok(ulang > 0);
});

/* ---------- pembuka ---------- */
test("pemegang 3 daun jalan duluan dan wajib mengeluarkannya", () => {
  for (let b = 1; b < 40; b++) {
    const s = J.bagi(b, 4), p = s.giliran, d3 = k("3k")[0]; assert.ok(s.tangan[p].includes(d3));
    assert.deepEqual(J.semuaLangkah(s, p), [[d3]]);
    assert.equal(J.sah(s, p, [s.tangan[p].find((c) => c !== d3)]).alasan, "wajib");
    assert.equal(J.lewat(s, p).ok, false); assert.equal(J.main(s, (p + 1) % 4, [d3]).alasan, "giliran");
  }
});
test("CONFIG.daun: sekop atau keriting menentukan 3 daun", () => {
  assert.equal(J.bagi(3, 4, KW({ daun: "sekop" })).wajib, k("3s")[0]);
  const s = J.bagi(3, 4, KW({ daun: "keriting" })); assert.equal(s.wajib, k("3k")[0]); assert.ok(s.tangan[s.giliran].includes(k("3k")[0]));
  assert.equal(J.namaGambar(0, KW({ daun: "sekop" })), "daun"); assert.equal(J.namaGambar(2, KW({ daun: "sekop" })), "keriting");
  assert.equal(J.namaGambar(2, KW({ daun: "keriting" })), "daun"); assert.equal(J.namaGambar(0, KW({ daun: "keriting" })), "sekop");
});
test("CONFIG.awalSatuan: pembuka 3 daun sendirian, atau boleh di dalam kombinasi", () => {
  const t = ["3s 3h 3k 4s 5s 9h", ISI, "8h 8k", "Qh Kk"];
  const a = meja(t, { wajib: "3s" }); boleh(a, 0, "3s"); tolak(a, 0, "3s 4s 5s", "wajib"); tolak(a, 0, "3s 3h 3k", "wajib");
  const b = meja(t, { wajib: "3s", aturan: KW({ awalSatuan: false }) }); boleh(b, 0, "3s 4s 5s"); boleh(b, 0, "3s 3h 3k"); tolak(b, 0, "9h", "wajib");
});

/* ---------- satuan ---------- */
test("contoh pemilik: 3 daun -> 5 daun -> 10 daun, giliran ke kanan (0,1,2,3), yang keempat harus di atas 10 daun", () => {
  let s = meja(["3s Kh 9h", "5s 6h 7h", "10s 5h 4h", "9s Ah Js 2h"], { wajib: "3s" });
  s = jalan(s, 0, "3s"); assert.equal(s.giliran, 1); assert.equal(s.wajib, -1);
  s = jalan(s, 1, "5s"); assert.equal(s.giliran, 2);
  s = jalan(s, 2, "10s"); assert.equal(s.giliran, 3);
  tolak(s, 3, "9s", "rendah"); tolak(s, 3, "Ah", "gambar"); tolak(s, 3, "2h", "gambar"); boleh(s, 3, "Js");
});
test("satuan hanya dilawan satuan", () => {
  let s = meja(["4s 9h", "9s 9h 9k 5s 6s 7s", ISI, ISI]); s = jalan(s, 0, "4s");
  tolak(s, 1, "9s 9h 9k", "bentuk-beda"); tolak(s, 1, "5s 6s 7s", "bentuk-beda"); boleh(s, 1, "5s");
});
test("sekali lewat tidak ikut lagi sampai putaran habis, lalu ikut lagi", () => {
  let s = meja(["4s 8s 5h", "Ks 6h 7k", "6s 9s 9h", ISI]);
  s = jalan(s, 0, "4s"); s = lewat(s, 1).s; s = jalan(s, 2, "6s"); s = lewat(s, 3).s;
  s = jalan(s, 0, "8s"); assert.equal(s.giliran, 2, "pemain 1 dilompati"); assert.equal(J.sah(s, 1, k("Ks")).alasan, "lewat");
  s = jalan(s, 2, "9s"); const h = lewat(s, 0); s = h.s;
  assert.equal(h.pemenang, 2); assert.equal(s.meja, null); assert.equal(s.giliran, 2); assert.deepEqual(s.lewat, [0, 0, 0, 0]);
});
test("pemenang putaran wajib memulai, tidak boleh lewat", () => assert.equal(J.lewat(meja(["4s", ISI, ISI]), 0).alasan, "mulai"));

/* ---------- memulai ---------- */
test("pemenang putaran bebas memulai: satuan, tiga sama, gandeng, urut", () => {
  const s = meja(["7s 7h 7k 4s 4h 6s 8s 9h", ISI, "5h", "Jh"]);
  boleh(s, 0, "9h"); boleh(s, 0, "7s 7h 7k"); boleh(s, 0, "7s 7h 7k 4s 4h"); boleh(s, 0, "6s 7s 8s");
  tolak(s, 0, "4s 9h", "bentuk"); tolak(s, 0, "7s 7h 7k 4s", "bentuk"); tolak(s, 0, "", "kosong"); tolak(s, 0, "2h", "tangan"); tolak(s, 0, "9h 9h", "tangan");
});
test("CONFIG.sepasangSendiri: sepasang tidak boleh sendiri, atau boleh dan dilawan sepasang lebih tinggi", () => {
  const t = ["7s 7h 9k", "8s 8h 5k", "6s 6h Jk"];
  tolak(meja(t), 0, "7s 7h", "sepasang");
  let s = meja(t, { aturan: KW({ sepasangSendiri: true }) }); s = jalan(s, 0, "7s 7h"); boleh(s, 1, "8s 8h"); s = lewat(s, 1).s; tolak(s, 2, "6s 6h", "rendah");
});
test("CONFIG.empatMulai: empat sama tidak untuk memulai, atau boleh", () => {
  const t = ["7s 7h 7k 7w 9k", "8s 8h 8k 8w 5k", "6s 6h Jk"];
  tolak(meja(t), 0, "7s 7h 7k 7w", "empat");
  let s = meja(t, { aturan: KW({ empatMulai: true }) }); s = jalan(s, 0, "7s 7h 7k 7w"); boleh(s, 1, "8s 8h 8k 8w"); tolak(s, 1, "5k", "bentuk-beda");
});

/* ---------- tiga sama dan gandeng ---------- */
test("tiga sama dilawan tiga sama yang lebih tinggi", () => {
  let s = meja(["7s 7h 7k 9h", "6s 6h 6k 8s 8h 8k 4h 4s 2s", ISI, ISI]); s = jalan(s, 0, "7s 7h 7k");
  tolak(s, 1, "6s 6h 6k", "rendah"); boleh(s, 1, "8s 8h 8k"); tolak(s, 1, "8s 8h 8k 4h 4s", "bentuk-beda"); tolak(s, 1, "2s", "bentuk-beda");
});
test("gandeng: 777+44 sah, 777+KK tidak, 333+KK sah", () => {
  const s = meja(["7s 7h 7k 4s 4h Ks Kh 3s 3h 3k", ISI, "5h"]);
  boleh(s, 0, "7s 7h 7k 4s 4h"); tolak(s, 0, "7s 7h 7k Ks Kh", "gandeng"); boleh(s, 0, "3s 3h 3k Ks Kh"); boleh(s, 0, "7s 7h 7k 3s 3h");
});
test("888+44 mengalahkan 777+55, dan 333+AA tidak", () => {
  let s = meja(["7s 7h 7k 5s 5h 9h", "8s 8h 8k 4s 4h 3s 3h 3k As Ah", ISI]); s = jalan(s, 0, "7s 7h 7k 5s 5h");
  boleh(s, 1, "8s 8h 8k 4s 4h"); tolak(s, 1, "3s 3h 3k As Ah", "rendah"); tolak(s, 1, "8s 8h 8k", "bentuk-beda");
});

/* ---------- urut ---------- */
test("urut: 6-7-8 satu gambar sah, campur gambar atau hanya dua tidak, 6-7-8-9-10 sah", () => {
  const s = meja(["6s 7s 8s 9s 10s 7h Js 2h", ISI, "5h"]);
  boleh(s, 0, "6s 7s 8s"); boleh(s, 0, "8s 6s 7s"); boleh(s, 0, "6s 7s 8s 9s 10s");
  tolak(s, 0, "6s 7h 8s", "urut-gambar"); tolak(s, 0, "6s 7s", "bentuk"); tolak(s, 0, "6s 7s 9s", "bentuk");
});
test("K-A-2 sah", () => boleh(meja(["Kh Ah 2h 4s", ISI, "5h"]), 0, "Kh Ah 2h"));
test("CONFIG.urutBerputar: A-2-3 tidak sah, atau sah sebagai urut kecil", () => {
  const t = ["Ah 2h 3h 4h 9s", "4s 5s 6s 9k", "Kh Qh"];
  tolak(meja(t), 0, "Ah 2h 3h", "bentuk"); tolak(meja(t), 0, "2h 3h 4h", "bentuk");
  let s = meja(t, { aturan: KW({ urutBerputar: true, urutSamaGambar: false }) }); boleh(s, 0, "2h 3h 4h"); s = jalan(s, 0, "Ah 2h 3h"); boleh(s, 1, "4s 5s 6s");
  boleh(meja(["Kh Ah 2h 4s", ISI, "5h"], { aturan: KW({ urutBerputar: true }) }), 0, "Kh Ah 2h");
});
test("CONFIG.urutSamaGambar: melawan urut harus gambar sama, atau boleh gambar lain", () => {
  const t = ["6s 7s 8s 4h", "9s 10s Js 9h 10h Jh 5s", ISI];
  let s = jalan(meja(t, { aturan: KW({ urutSamaGambar: true }) }), 0, "6s 7s 8s"); boleh(s, 1, "9s 10s Js"); tolak(s, 1, "9h 10h Jh", "gambar");
  s = jalan(meja(t), 0, "6s 7s 8s"); boleh(s, 1, "9h 10h Jh");
  s = jalan(meja(["6s 7s 8s 4h", "7h 8h 9h 6k 7k 8k", ISI]), 0, "6s 7s 8s"); boleh(s, 1, "7h 8h 9h"); tolak(s, 1, "6k 7k 8k", "rendah"); // contoh pemilik: minimal 7-8-9
});
test("CONFIG.urutSamaPanjang: harus sama panjang, atau boleh lebih panjang; lebih rendah selalu ditolak", () => {
  const t = ["6s 7s 8s 4h", "9s 10s Js Qs 3h", "3s 4s 5s 9h"];
  let s = jalan(meja(t, { aturan: KW({ urutSamaPanjang: true }) }), 0, "6s 7s 8s"); tolak(s, 1, "9s 10s Js Qs", "panjang"); s = lewat(s, 1).s; tolak(s, 2, "3s 4s 5s", "rendah");
  s = jalan(meja(t), 0, "6s 7s 8s"); boleh(s, 1, "9s 10s Js Qs"); boleh(s, 1, "9s 10s Js");
  s = jalan(meja(["6s 7s 8s 9s 4h", "10s Js Qs 7h 8h 9h 10h", ISI]), 0, "6s 7s 8s 9s"); tolak(s, 1, "10s Js Qs", "panjang"); boleh(s, 1, "7h 8h 9h 10h"); // contoh pemilik: urut 4 dilawan 4 atau lebih
});

/* ---------- kartu 2 dan nembak (pemilik 24 Des) ---------- */
const DUA4 = ["2k Ks 4h", "2w 9h 9k", "2h 8h 8k", "2s 7h 7k"];
test("2 ditinggikan 2 bergambar lebih tinggi: keriting < wajik < hati < sekop", () => {
  let s = jalan(meja(DUA4), 0, "2k"); tolak(s, 1, "9k", "rendah-2"); s = jalan(jalan(jalan(s, 1, "2w"), 2, "2h"), 3, "2s");
  assert.equal(s.giliran, 0); assert.equal(s.meja.pemain, 3);
  s = jalan(meja(["2s 4h", "2k 2w 2h 9h", ISI]), 0, "2s"); ["2k", "2w", "2h"].forEach((x) => tolak(s, 1, x, "rendah-2"));
  tolak(jalan(meja(["Kk 4h", "2w 9h", ISI]), 0, "Kk"), 1, "2w", "gambar"); // selain 2 tetap harus segambar
});
test("nembak baru boleh sesudah tidak ada lagi yang meninggikan 2, juga oleh yang tadi sudah lewat", () => {
  const E = "5s 5h 5k 5w", t = ["2k Ks 4h", E + " 9h", "2h 8h 8k", "4s 4k 4w 8w"];
  let s = jalan(meja(t), 0, "2k"); tolak(s, 1, E, "tembak-nanti"); s = lewat(s, 1).s; s = jalan(s, 2, "2h");
  s = lewat(s, 3).s; assert.equal(s.tembak, false); const h = lewat(s, 0); s = h.s;
  assert.equal(h.pemenang, -1); assert.equal(s.tembak, true); assert.equal(s.giliran, 1); assert.equal(s.meja.pemain, 2);
  assert.equal(J.pandangan(s, 1).tembak, true); tolak(s, 1, "9h", "tembak-empat"); assert.deepEqual(J.semuaLangkah(s, 1), [k(E).sort((a, b) => a - b)]);
  const m = J.main(s, 1, k(E)); assert.equal(m.ok, true); assert.equal(m.kombo.jenis, "tembak");
  assert.equal(m.s.tamat, true); assert.deepEqual(J.urutanSelesai(m.s), [1, 0, 3, 2]); assert.ok(J.utuh(m.s)); // penembak Jendral, pemilik 2 terakhir paling bawah
});
test("pemegang empat sama boleh tidak menembak: pemilik 2 terakhir menang putaran", () => {
  let s = jalan(meja(["2s Ks 4h", "5s 5h 5k 5w 9h", ISI]), 0, "2s"); s = lewat(lewat(s, 1).s, 2).s; assert.equal(s.giliran, 1); assert.equal(s.tembak, true);
  const h = lewat(s, 1); assert.equal(h.pemenang, 0); assert.equal(h.s.giliran, 0); assert.equal(h.s.tembak, false); assert.deepEqual(h.s.lewat, [0, 0, 0]);
});
test("dua orang pegang empat sama: ditanya bergiliran dari kanan pemilik 2, penembak pertama yang menang", () => {
  const t = ["2s Ks 4h", "6s 6h 6k 6w 9h", "5s 5h 5k 5w 9k"]; let s = lewat(lewat(jalan(meja(t), 0, "2s"), 1).s, 2).s;
  assert.equal(s.giliran, 1); assert.equal(J.main(s, 1, k("6s 6h 6k 6w")).s.selesai[0], 1);
  s = lewat(s, 1).s; assert.equal(s.giliran, 2); assert.deepEqual(J.main(s, 2, k("5s 5h 5k 5w")).s.selesai, [2, 1, 0]);
});
test("menghabiskan kartu dengan 2 lalu ditembak: turun ke urutan paling bawah; tidak ditembak: tetap Jendral", () => {
  const E = "5s 5h 5k 5w"; let s = jalan(meja(["2s", E + " 9h", "4h 6h"]), 0, "2s"); assert.deepEqual(s.selesai, [0]); s = lewat(lewat(s, 1).s, 2).s; assert.equal(s.tembak, true);
  assert.deepEqual(J.main(s, 1, k(E)).s.selesai, [1, 2, 0]); s = lewat(s, 1).s; assert.deepEqual(s.selesai, [0]); assert.equal(s.tamat, false); assert.equal(s.giliran, 1);
});
test("tinggal berdua, kartu terakhir 2: lawannya tetap dapat kesempatan nembak", () => {
  const E = "5s 5h 5k 5w"; let s = meja(["2s", E + " 9h", "9k"]); s.giliran = 2; s = lewat(lewat(jalan(s, 2, "9k"), 0).s, 1).s; assert.deepEqual(s.selesai, [2]);
  s.giliran = 0; s = jalan(s, 0, "2s"); assert.equal(s.tamat, false); s = lewat(s, 1).s; assert.equal(s.tembak, true);
  assert.deepEqual(J.main(s, 1, k(E)).s.selesai, [2, 1, 0]); const h = lewat(s, 1); assert.equal(h.s.tamat, true); assert.deepEqual(h.s.selesai, [2, 0, 1]);
});
test("tidak ada yang pegang empat sama: putaran langsung habis", () => {
  const h = lewat(lewat(jalan(meja(["2s Ks 4h", "9h 9k", ISI]), 0, "2s"), 1).s, 2); assert.equal(h.pemenang, 0); assert.equal(h.s.tembak, false);
});
test("empat sama tidak bisa untuk selain satuan 2", () => {
  const E = "5s 5h 5k 5w"; tolak(jalan(meja(["Ks 4h", E + " 9h", ISI]), 0, "Ks"), 1, E, "tembak");
  const s = jalan(meja(["2s 2h 2k 4h", E + " 9h", ISI]), 0, "2s 2h 2k"); tolak(s, 1, E, "tembak"); assert.equal(lewat(lewat(s, 1).s, 2).pemenang, 0);
});

/* ---------- habis dan urutan selesai ---------- */
test("kartu habis duluan = Jendral, sisanya lanjut sampai tinggal satu orang", () => {
  let s = meja(["9s", "10s 4h", "5h 6h", "Js 7h"]); s = jalan(s, 0, "9s"); assert.deepEqual(J.urutanSelesai(s), [0]); assert.equal(s.tamat, false);
  s = jalan(s, 1, "10s"); s = lewat(s, 2).s; s = jalan(s, 3, "Js"); const h = lewat(s, 1); s = h.s; assert.equal(s.giliran, 3);
  s = jalan(s, 3, "7h"); s = lewat(s, 1).s; assert.equal(s.giliran, 2); s = lewat(s, 2).s; assert.equal(s.giliran, 1);
  assert.deepEqual(J.urutanSelesai(s), [0, 3]); s = jalan(s, 1, "4h"); assert.equal(s.tamat, true); assert.deepEqual(J.urutanSelesai(s), [0, 3, 1, 2]);
  assert.equal(J.sah(s, 2, k("5h")).ok, false); assert.equal(J.lewat(s, 2).ok, false); assert.deepEqual(J.semuaLangkah(s, 2), []);
});
test("CONFIG.lanjutSampaiSatu: berhenti begitu ada Jendral, sisanya diurut dari jumlah kartu", () => {
  const s = jalan(meja(["9s", "10s 4h Kh", "5h 6h", "Js 7h Jh Qh"], { aturan: KW({ lanjutSampaiSatu: false }) }), 0, "9s");
  assert.equal(s.tamat, true); assert.deepEqual(J.urutanSelesai(s), [0, 2, 1, 3]);
});
test("CONFIG.penerus: pemenang putaran yang habis diganti pemain di kanannya, atau pelawan terakhir", () => {
  const t = ["4s 9h", "Ks", "5s 8h", "6s 8k"];
  const habis = (s) => { s = jalan(s, 2, "5s"); s = jalan(s, 3, "6s"); s = lewat(s, 0).s; s = jalan(s, 1, "Ks"); s = lewat(s, 2).s; return lewat(s, 3); };
  let h = habis(meja(t, { giliran: 2 })); assert.equal(h.pemenang, 1); assert.equal(h.s.giliran, 2);
  h = habis(meja(t, { giliran: 2, aturan: KW({ penerus: "pelawan" }) })); assert.equal(h.pemenang, 1); assert.equal(h.s.giliran, 3);
});

/* ---------- sifat umum ---------- */
test("main dan lewat tidak mengubah keadaan lama; kartu tidak hilang", () => {
  const s = J.bagi(5, 4), lama = JSON.stringify(s), h = J.main(s, s.giliran, [s.wajib]); assert.equal(JSON.stringify(s), lama); assert.ok(J.utuh(h.s));
  const l = JSON.stringify(h.s); J.lewat(h.s, h.s.giliran); assert.equal(JSON.stringify(h.s), l); assert.equal(J.utuh(Object.assign({}, h.s, { buang: [] })), false);
});
test("masukan aneh ditolak tanpa galat", () => {
  const s = J.bagi(5, 4), p = s.giliran; for (const x of [null, "3s", [1.5], [-1], [99], ["0"], {}, [null]]) assert.equal(J.sah(s, p, x).ok, false);
  for (const x of [-1, 9, "0", null]) { assert.equal(J.sah(s, x, [0]).ok, false); assert.equal(J.lewat(s, x).ok, false); }
});
test("semuaLangkah sama dengan mencoba semua himpunan kartu satu per satu", () => {
  const semua = (s, p) => { const t = s.tangan[p], a = []; for (let m = 1; m < 1 << t.length; m++) { const x = t.filter((_, i) => m >> i & 1); if (J.sah(s, p, x).ok) a.push(x); } return a; };
  const rapi = (a) => a.map((x) => [...x].sort((x, y) => x - y).join()).sort();
  for (const aturan of [{}, { urutBerputar: true, empatMulai: true, sepasangSendiri: true }]) {
    const s = meja(["3s 4s 5s 6s 7s 7h 7k 7w 4h 2s As Ks", "Qs 2h 5h 5k 5w 8s", ISI], { aturan: KW(aturan) });
    assert.deepEqual(rapi(J.semuaLangkah(s, 0)), rapi(semua(s, 0)));
    for (const t of ["7s 7h 7k 4s 4h", "3s 4s 5s", "2s", "7s 7h 7k", "3s"]) { const b = jalan(s, 0, t); assert.deepEqual(rapi(J.semuaLangkah(b, 1)), rapi(semua(b, 1)), t); }
  }
});
function acak(b) { return () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function mainkan(s, pilih, tiap) {
  let n = 0;
  while (!s.tamat) {
    assert.ok(++n < 600, "macet"); const p = s.giliran, x = pilih(s, p), h = x ? J.main(s, p, x) : J.lewat(s, p);
    assert.ok(h.ok, h.alasan); s = h.s; assert.ok(J.utuh(s)); if (tiap) tiap(s);
  }
  assert.deepEqual([...J.urutanSelesai(s)].sort(), s.tangan.map((_, i) => i)); return s;
}
test("400 permainan acak, semua gabungan aturan: selalu selesai, 52 kartu selalu utuh", () => {
  const PILIHAN = { daun: ["sekop", "keriting"], urutSamaGambar: [true, false], urutSamaPanjang: [true, false], sepasangSendiri: [false, true], sisaBertiga: ["tertutup", "diambil"],
    empatMulai: [false, true], urutBerputar: [false, true], penerus: ["kanan", "pelawan"], lanjutSampaiSatu: [true, false], awalSatuan: [true, false] };
  for (let b = 1; b <= 400; b++) {
    const r = acak(b), aturan = b <= 200 ? undefined : KW(Object.fromEntries(Object.entries(PILIHAN).map(([a, v]) => [a, v[r() < 0.5 ? 0 : 1]])));
    mainkan(J.bagi(b, 3 + (b % 2), aturan), (s, p) => { const a = J.semuaLangkah(s, p); return s.meja && (!a.length || r() < 0.25) ? null : a[Math.floor(r() * a.length)]; });
  }
});

/* ---------- komputer ---------- */
const TINGKAT = ["mudah", "sedang", "sulit"];
test("komputer hanya menerima kartunya sendiri dan yang sudah terbuka", () => {
  const s = J.bagi(11, 4), t = jalan(s, s.giliran, HURUF[0] + "k"), p = t.giliran, v = J.pandangan(t, p);
  assert.deepEqual(v.tangan[p], t.tangan[p]); v.tangan.forEach((x, i) => { if (i !== p) assert.equal(x, null); });
  assert.deepEqual(v.jumlah, t.tangan.map((x) => x.length)); assert.equal("benih" in v, false, "benih membocorkan semua kartu"); assert.equal("langkah" in v, false);
  const angka = JSON.stringify([v.sisa, v.buang, v.meja, v.tumpukan]); assert.equal(angka, JSON.stringify([t.sisa, t.buang, t.meja, t.tumpukan]));
});
test("menukar kartu antar lawan tidak mengubah keputusan komputer", () => {
  const r = acak(77);
  for (let b = 1; b <= 40; b++) mainkan(J.bagi(b, 4), (s, p) => {
    const x = J.pikir(J.pandangan(s, p), TINGKAT[b % 3]), l = [0, 1, 2, 3].filter((i) => i !== p), semua = l.flatMap((i) => s.tangan[i]).sort(() => r() - 0.5), t = JSON.parse(JSON.stringify(s));
    l.forEach((i) => { t.tangan[i] = semua.splice(0, s.tangan[i].length); });
    assert.deepEqual(J.pikir(J.pandangan(t, p), TINGKAT[b % 3]), x); return x;
  });
});
test("komputer selalu memilih langkah sah, 3 dan 4 orang, semua tingkat, di bawah 300 ms", () => {
  let lama = 0;
  for (let b = 1; b <= 120; b++) mainkan(J.bagi(b, 3 + (b % 2)), (s, p) => { const a = performance.now(), x = J.pikir(J.pandangan(s, p), TINGKAT[(b + p) % 3]); lama = Math.max(lama, performance.now() - a); return x; });
  assert.ok(lama < 300, "terlama " + lama);
});
test("Mudah mengeluarkan kartu sah terendah", () => {
  const s = jalan(meja(["4s 9h", "8s 6s 2s Kh", ISI]), 0, "4s"); assert.deepEqual(J.pikir(J.pandangan(s, 1), "mudah"), k("6s"));
});
test("Sedang menyimpan 2 dan kombinasi, tapi tetap memakai 2 untuk menghabiskan kartu", () => {
  let s = jalan(meja(["4s 9h 9k", "2s 5h 6h 7h 8k 10k 4w 9w Jk", ISI + " Jh Qh Kh"]), 0, "4s"); assert.equal(J.pikir(J.pandangan(s, 1), "sedang"), null);
  s = jalan(meja(["4s 9h 9k", "9s 9w 10h 5h 6k 7s 7h 7k", ISI + " Jh Qh Kh"]), 0, "4s"); assert.notDeepEqual(J.pikir(J.pandangan(s, 1), "sedang"), k("7s"));
  s = jalan(meja(["4s 9h 9k", "2s", ISI]), 0, "4s"); assert.deepEqual(J.pikir(J.pandangan(s, 1), "sedang"), k("2s"));
});
test("Sulit menghitung kartu keluar: mendahulukan kartu yang tidak terkalahkan saat hampir habis", () => {
  // Semua sekop di atas 9 sudah keluar, jadi 9 sekop pasti menang; 4 hati masih bisa dilawan.
  const s = meja(["9s 4h", "5h 6h Kk", "Jh Qh 8k"]); assert.deepEqual(J.pikir(J.pandangan(s, 0), "sulit"), k("9s"));
});
test("melawan Mudah, Sedang lebih sering jadi Jendral dan Sulit lebih sering lagi (adil = 25%)", () => {
  const adu = (a, b) => { let m = 0; for (let i = 1; i <= 600; i++) { const kursi = i % 4, s = mainkan(J.bagi(i, 4), (s, p) => J.pikir(J.pandangan(s, p), p === kursi ? a : b)); if (J.urutanSelesai(s)[0] === kursi) m++; } return m / 600; };
  const x = adu("sedang", "mudah"), z = adu("sulit", "mudah"); console.log("# menang lawan Mudah: Sedang", x, "Sulit", z);
  assert.ok(x > 0.29); assert.ok(z > x + 0.02);
});

/* ---------- simpanan ---------- */
test("simpanan: benih + langkah diputar ulang jadi keadaan yang sama; yang rusak ditolak", () => {
  let s = J.bagi(21, 3); for (let i = 0; i < 12; i++) { const p = s.giliran, x = J.pikir(J.pandangan(s, p), "mudah"); s = (x ? J.main(s, p, x) : J.lewat(s, p)).s; }
  const d = JSON.parse(JSON.stringify(J.keSimpanan(s))); assert.deepEqual(J.dariSimpanan(d), s);
  for (const x of [null, 5, {}, { ...d, benih: "x" }, { ...d, benih: -1 }, { ...d, n: 7 }, { ...d, langkah: 3 }, { ...d, langkah: [[99]] }, { ...d, langkah: [[d.langkah[0][0]], [d.langkah[0][0]]] }, { ...d, langkah: [0] }, { ...d, langkah: Array(5000).fill(0) }]) assert.equal(J.dariSimpanan(x), null);
});
