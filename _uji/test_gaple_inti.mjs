// Gaple: aturan (inti.js) dan tata letak rangkaian (tata.js). Jalankan: node --test _uji/test_gaple_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
const req = createRequire(import.meta.url), I = req("../kolam/gaple/inti.js"), T = req("../kolam/gaple/tata.js");
const b = (a, c) => I.balok(a, c), A = (x) => ({ ...I.CONFIG, ...x });
// Keadaan buatan: tangan dan rantai ditentukan sendiri, sisanya di tumpukan sisa.
function atur(tangan, rantai, x = {}) {
  const s = I.bagi(1, tangan.length, { batas: x.batas ?? 0, aturan: A(x.aturan) });
  s.tangan = tangan.map((t) => t.map(([p, q]) => b(p, q)));
  s.rantai = rantai.map(([p, q]) => ({ c: b(p, q), a: p, b: q, p: 0 }));
  s.ujung = rantai.length ? [rantai[0][0], rantai.at(-1)[1]] : null;
  const pakai = new Set([...s.tangan.flat(), ...s.rantai.map((r) => r.c)]);
  s.keluar = [...Array(28).keys()].filter((c) => !pakai.has(c));
  s.giliran = x.giliran ?? 0; s.wajib = -1; s.harusKembar = false;
  return s;
}
function mainkan(s, tingkat = () => "sedang") {
  for (let i = 0; !s.tamat; i++) {
    assert.ok(i < 3000, "permainan harus selesai"); assert.ok(I.utuh(s), "28 balok selalu utuh");
    if (s.hasil) { s = I.lanjut(s); continue; }
    s = I.jalan(s, s.giliran, I.pikir(I.pandangan(s, s.giliran), tingkat(s.giliran))).s;
  }
  return s;
}

test("balok: 28 nomor unik, titik bisa dibaca balik, urutan angka tidak penting", () => {
  const x = new Set(); for (let i = 0; i < 7; i++) for (let j = i; j < 7; j++) { x.add(b(i, j)); assert.deepEqual(I.titik(b(j, i)), [i, j]); }
  assert.equal(x.size, 28); assert.equal(I.CONFIG.hadiah, false);
});
test("aturan pemilik: dibagi rata sampai habis; bertiga 1 balok acak dikeluarkan tertutup; benih sama = kocokan sama", () => {
  for (const [n, per, keluar] of [[2, 14, 0], [3, 9, 1], [4, 7, 0]]) {
    const s = I.bagi(77, n); assert.deepEqual(s.tangan.map((t) => t.length), Array(n).fill(per)); assert.equal(s.keluar.length, keluar); assert.ok(I.utuh(s));
    assert.deepEqual(I.bagi(77, n), s); assert.notDeepEqual(I.bagi(78, n).tangan, s.tangan);
  }
  const yang = new Set(); for (let k = 0; k < 400; k++) yang.add(I.bagi(k, 3).keluar[0]); assert.equal(yang.size, 28);
  assert.equal(I.bagi(1, 5), null); assert.equal(I.bagi(1, 1), null);
});
test("bagianBerdua tujuh: 7 balok per orang, 14 dikeluarkan", () => {
  const s = I.bagi(77, 2, { aturan: A({ bagianBerdua: "tujuh" }) }); assert.deepEqual(s.tangan.map((t) => t.length), [7, 7]); assert.equal(s.keluar.length, 14); assert.ok(I.utuh(s)); assert.equal(I.bagi(77, 3, { aturan: A({ bagianBerdua: "tujuh" }) }).tangan[0].length, 9);
});
test("aturan pemilik: ronde pertama dibuka pemegang 0-0; tidak ada di tangan = kembar terkecil berikutnya", () => {
  let tanpa = 0;
  for (let k = 1; k < 200; k++) for (const n of [2, 3, 4]) {
    const s = I.bagi(k, n), semua = s.tangan.flat(), d = [0, 1, 2, 3, 4, 5, 6].map((i) => b(i, i)).find((c) => semua.includes(c));
    tanpa += s.keluar.includes(b(0, 0));
    assert.equal(s.wajib, d); assert.ok(s.tangan[s.giliran].includes(d));
    const lain = s.tangan[s.giliran].find((c) => c !== d); assert.equal(I.sah(s, s.giliran, lain, 1).alasan, "wajib"); assert.ok(I.sah(s, s.giliran, d, 1).ok);
    assert.equal(d, s.keluar.includes(b(0, 0)) ? b(1, 1) : b(0, 0));
  }
  assert.ok(tanpa > 0, "0-0 dikeluarkan harus ikut teruji");
});
test("pembukaWajib false: pemegang 0-0 membuka, tapi boleh dengan balok lain", () => {
  const w = I.bagi(3, 4), s = I.bagi(3, 4, { aturan: A({ pembukaWajib: false }) }); assert.equal(s.giliran, w.giliran); assert.equal(s.wajib, -1); assert.equal(I.semuaLangkah(s, s.giliran).length, 7);
});
test("mulaiPertama balak6: pemegang 6-6; acak: bebas balok apa saja", () => {
  const s = I.bagi(5, 4, { aturan: A({ mulaiPertama: "balak6" }) }); assert.equal(s.wajib, b(6, 6)); assert.ok(s.tangan[s.giliran].includes(b(6, 6)));
  const giliran = new Set(); for (let k = 1; k < 60; k++) { const r = I.bagi(k, 4, { aturan: A({ mulaiPertama: "acak" }) }); assert.equal(r.wajib, -1); giliran.add(r.giliran); assert.equal(I.semuaLangkah(r, r.giliran).length, 7); }
  assert.equal(giliran.size, 4);
});
test("kocokUlangKembar: terlalu banyak kembar di satu tangan dikocok ulang; 0 = tidak pernah", () => {
  const banyak = (s) => Math.max(...s.tangan.map((t) => t.filter((c) => I.kembar(c)).length)); let ulang = 0;
  for (let k = 1; k < 400; k++) { const s = I.bagi(k, 4, { aturan: A({ kocokUlangKembar: 4 }) }); assert.ok(banyak(s) < 4); ulang += s.kocokUlang; }
  assert.ok(ulang > 0); let ada = 0;
  for (let k = 1; k < 400; k++) { const s = I.bagi(k, 4, { aturan: A({ kocokUlangKembar: 0 }) }); assert.equal(s.kocokUlang, 0); ada += banyak(s) >= 4; }
  assert.ok(ada > 0);
});
test("arah: kursi di layar dari kiri ke kanan mengikuti arah putar", () => {
  assert.deepEqual(I.tempat(4, "lawanJarum"), [3, 2, 1]); assert.deepEqual(I.tempat(4, "jarum"), [1, 2, 3]);
  assert.deepEqual(I.tempat(3, "lawanJarum"), [2, 1]); assert.deepEqual(I.tempat(2, "jarum"), [1]);
});
test("sah: angka harus sama dengan ujung yang dipilih, alasan jelas", () => {
  const s = atur([[[3, 4], [5, 5], [1, 2]], [[0, 0]]], [[3, 6], [6, 5]]);
  assert.ok(I.sah(s, 0, b(3, 4), 0).ok); assert.equal(I.sah(s, 0, b(3, 4), 1).alasan, "ujung"); assert.ok(I.sah(s, 0, b(5, 5), 1).ok);
  assert.equal(I.sah(s, 0, b(1, 2), 0).alasan, "beda"); assert.equal(I.sah(s, 0, b(0, 0), 0).alasan, "tangan"); assert.equal(I.sah(s, 1, b(0, 0), 0).alasan, "giliran");
  for (const x of [null, "1", 1.5, 99, -1, undefined, {}]) assert.equal(I.sah(s, 0, x, 0).ok, false);
  assert.equal(I.sah(s, 0, b(3, 4), 2).ok, false); assert.equal(I.sah(s, 9, b(3, 4), 0).ok, false);
});
test("semuaLangkah: bisa di dua ujung = dua pilihan; dua ujung kembar angkanya = satu", () => {
  const s = atur([[[3, 5], [1, 1]], [[0, 0]]], [[3, 6], [6, 5]]);
  assert.deepEqual(I.semuaLangkah(s, 0), [{ c: b(3, 5), sisi: 0 }, { c: b(3, 5), sisi: 1 }]);
  s.ujung = [3, 3]; assert.deepEqual(I.semuaLangkah(s, 0), [{ c: b(3, 5), sisi: 1 }]);
});
test("main: balok berputar supaya angkanya bertemu, ujung berganti, giliran pindah, keadaan lama utuh", () => {
  const s = atur([[[3, 4], [5, 1], [2, 2]], [[4, 6], [0, 0]]], [[3, 6], [6, 5]]), lama = JSON.stringify(s);
  const k = I.main(s, 0, b(3, 4), 0); assert.ok(k.ok); assert.deepEqual(k.s.ujung, [4, 5]); assert.deepEqual([k.s.rantai[0].a, k.s.rantai[0].b], [4, 3]); assert.equal(k.s.giliran, 1);
  const r = I.main(s, 0, b(1, 5), 1); assert.deepEqual(r.s.ujung, [3, 1]); assert.deepEqual([r.s.rantai.at(-1).a, r.s.rantai.at(-1).b], [5, 1]);
  assert.equal(JSON.stringify(s), lama); assert.equal(I.main(s, 0, b(2, 2), 0).ok, false);
});
test("pertama: balok pembuka tetap diingat sesudah kiri dan kanan bertambah; batas mengikuti jumlah pemain", () => {
  let s = I.bagi(8, 4); const c = s.wajib; for (let i = 0; i < 9 && !s.hasil; i++) { s = I.jalan(s, s.giliran, I.pikir(I.pandangan(s, s.giliran), "sedang")).s; assert.equal(s.pertama, c); }
  for (const n of [2, 3, 4]) assert.equal(I.bagi(8, n).batas, I.CONFIG.batas[n]); assert.equal(I.bagi(8, 4, { batas: 0 }).batas, 0);
});
test("lewat: hanya bila tidak punya; angkanya dicatat; lewatSengaja membolehkan", () => {
  const s = atur([[[3, 4]], [[4, 6]]], [[3, 6], [6, 5]]); assert.equal(I.lewat(s, 0).alasan, "punya");
  const t = atur([[[1, 4], [0, 0]], [[3, 6], [1, 1]]], [[3, 6], [6, 5]]), h = I.lewat(t, 0); assert.ok(h.ok); assert.equal(h.s.giliran, 1); assert.deepEqual(h.s.kosong[0].slice().sort(), [3, 5]);
  const u = atur([[[3, 4], [0, 0]], [[4, 6]]], [[3, 6], [6, 5]], { aturan: { lewatSengaja: true } }), v = I.lewat(u, 0); assert.ok(v.ok); assert.deepEqual(v.s.kosong[0], []);
});
test("tidakBisa buang: satu balok ditutup dan titiknya tetap dihitung", () => {
  const s = atur([[[1, 4], [0, 0]], [[3, 3], [1, 1]]], [[3, 6], [6, 5]], { aturan: { tidakBisa: "buang" } }); assert.equal(I.lewat(s, 0).alasan, "buang");
  const h = I.buang(s, 0, b(1, 4)); assert.ok(h.ok); assert.deepEqual(h.s.buang[0], [b(1, 4)]); assert.equal(h.s.giliran, 1);
  let r = I.main(h.s, 1, b(3, 3), 0).s; r = r.hasil ? r : I.buang(r, 0, b(0, 0)).s; assert.ok(r.hasil); assert.equal(r.hasil.titik[0], 5);
  const t = atur([[[1, 4], [0, 0]], [[3, 6], [1, 1]]], [[3, 6], [6, 5]]); assert.equal(I.buang(t, 0, b(1, 4)).ok, false);
});
test("balok habis duluan menang; yang lain menanggung titik sisanya", () => {
  const s = atur([[[3, 4]], [[4, 6], [1, 1]], [[0, 0]]], [[3, 6], [6, 5]]), h = I.main(s, 0, b(3, 4), 0);
  assert.equal(h.s.hasil.jenis, "habis"); assert.deepEqual(h.s.hasil.pemenang, [0]); assert.deepEqual(h.s.hasil.tambah, [0, 12, 0]); assert.ok(h.s.tamat); assert.deepEqual(h.s.juara, [0]);
  assert.equal(I.main(h.s, 1, b(4, 6), 0).ok, false);
});
test("gaple: tidak ada yang bisa jalan = ronde langsung selesai, titik terkecil menang", () => {
  const isi = [[[3, 4], [6, 6]], [[1, 1], [0, 2]], [[2, 2], [5, 6]]], meja = [[3, 0], [0, 4]]; // 3-4 di kiri: kedua ujung jadi 4
  const h = I.main(atur(isi, meja), 0, b(3, 4), 0);
  assert.equal(h.s.hasil.jenis, "macet"); assert.deepEqual(h.s.hasil.titik, [12, 4, 15]); assert.deepEqual(h.s.hasil.pemenang, [1]); assert.deepEqual(h.s.hasil.tambah, [12, 0, 15]);
  assert.deepEqual(I.main(atur(isi, meja, { aturan: { macetPemenangNol: false } }), 0, b(3, 4), 0).s.hasil.tambah, [12, 4, 15]);
});
test("aturan pemilik: urutan lengkap, pemenang di atas, titik terbanyak paling bawah dan ditandai", () => {
  const habis = I.main(atur([[[3, 4]], [[4, 6], [1, 1]], [[0, 0]], [[6, 6], [2, 5]]], [[3, 6], [6, 5]]), 0, b(3, 4), 0).s.hasil;
  assert.deepEqual(habis.urutan, [0, 2, 1, 3]); assert.deepEqual(habis.kalah, [3]);
  const macet = I.main(atur([[[3, 4], [6, 6]], [[1, 1], [0, 2]], [[2, 2], [5, 6]]], [[3, 0], [0, 4]]), 0, b(3, 4), 0).s.hasil;
  assert.deepEqual(macet.urutan, [1, 0, 2]); assert.deepEqual(macet.kalah, [2]);
  // yang habis duluan tetap di atas walau lawannya bertitik 0; titik terbanyak yang seri ditandai semuanya
  const seri = I.main(atur([[[3, 4]], [[0, 0]], [[5, 6]], [[5, 6]]], [[3, 6], [6, 5]]), 0, b(3, 4), 0).s.hasil; assert.deepEqual(seri.urutan.slice(0, 2), [0, 1]); assert.deepEqual(seri.kalah, [2, 3]);
});
test("nilai seri saat gaple: balok terkecil menang, atau menang bersama", () => {
  const isi = [[[3, 4], [6, 6]], [[1, 1], [0, 3]], [[0, 0], [2, 3]]], meja = [[3, 0], [0, 4]];
  assert.deepEqual(I.main(atur(isi, meja), 0, b(3, 4), 0).s.hasil.pemenang, [2]);
  const h = I.main(atur(isi, meja, { aturan: { seriMacet: "bersama" } }), 0, b(3, 4), 0).s; assert.deepEqual(h.hasil.pemenang, [1, 2]); assert.deepEqual(h.hasil.tambah, [12, 0, 0]); assert.deepEqual(h.juara, [1, 2]);
  // balok terkecil sama titiknya: sisi terkecil yang menentukan (0-2 mengalahkan 1-1)
  assert.deepEqual(I.main(atur([[[3, 4], [6, 6]], [[1, 1], [5, 5]], [[0, 2], [5, 5]]], meja), 0, b(3, 4), 0).s.hasil.pemenang, [2]);
});
test("nilaiKosong: 0-0 bernilai 0, atau 25 bila tidak ada kosong lain di tangan", () => {
  const isi = [[[3, 4]], [[0, 0], [1, 1]], [[0, 5], [6, 6]]], meja = [[3, 6], [6, 5]], x = { aturan: { nilaiKosong: 25 } };
  assert.deepEqual(I.main(atur(isi, meja), 0, b(3, 4), 0).s.hasil.titik, [0, 2, 17]);
  assert.deepEqual(I.main(atur(isi, meja, x), 0, b(3, 4), 0).s.hasil.titik, [0, 27, 17]);
  assert.deepEqual(I.main(atur([[[3, 4]], [[0, 0], [0, 1]]], meja, x), 0, b(3, 4), 0).s.hasil.titik, [0, 1]);
});
test("antar ronde: titik dijumlah, batas tercapai = titik terkecil juara", () => {
  let s = atur([[[3, 4]], [[4, 6], [1, 1]]], [[3, 6], [6, 5]], { batas: 30 }); s = I.main(s, 0, b(3, 4), 0).s; assert.deepEqual(s.skor, [0, 12]); assert.equal(s.tamat, false);
  const r2 = I.lanjut(s); assert.equal(r2.ronde, 2); assert.equal(r2.hasil, null); assert.deepEqual(r2.skor, [0, 12]); assert.ok(I.utuh(r2)); assert.equal(I.lanjut(r2), null);
  let t = atur([[[3, 4]], [[4, 6], [1, 1]]], [[3, 6], [6, 5]], { batas: 30 }); t.skor = [29, 20]; t = I.main(t, 0, b(3, 4), 0).s; assert.ok(t.tamat); assert.deepEqual(t.juara, [0]); assert.equal(I.lanjut(t), null);
});
test("seriAkhir: ronde tambahan, atau juara bersama", () => {
  for (const [nilai, tamat] of [["ronde", false], ["bersama", true]]) {
    let t = atur([[[3, 4]], [[4, 6], [1, 1]], [[6, 6]]], [[3, 6], [6, 5]], { batas: 30, aturan: { seriAkhir: nilai } }); t.skor = [22, 10, 25]; t = I.main(t, 0, b(3, 4), 0).s;
    assert.deepEqual(t.skor, [22, 22, 37]); assert.equal(t.tamat, tamat); if (tamat) assert.deepEqual(t.juara, [0, 1]);
  }
});
test("aturan pemilik: ronde berikutnya dibuka pemenang ronde sebelumnya, balok bebas", () => {
  for (let k = 1; k < 80; k++) for (const n of [2, 3, 4]) {
    let s = I.bagi(k, n, { batas: 500 }); while (!s.hasil) s = I.jalan(s, s.giliran, I.pikir(I.pandangan(s, s.giliran), "mudah")).s;
    const r = I.lanjut(s); assert.equal(r.giliran, s.hasil.pemenang[0]); assert.equal(I.semuaLangkah(r, r.giliran).length, r.tangan[0].length);
  }
});
test("mulaiBerikut gilir / balak dan pembukaKembar", () => {
  for (let k = 1; k < 60; k++) for (const nilai of ["pemenang", "gilir", "balak"]) for (const wajibKembar of [true, false]) {
    let s = I.bagi(k, 4, { batas: 500, aturan: A({ mulaiBerikut: nilai, pembukaKembar: wajibKembar }) }); const awal = s.pembuka;
    while (!s.hasil) s = I.jalan(s, s.giliran, I.pikir(I.pandangan(s, s.giliran), "mudah")).s;
    const w = s.hasil.pemenang[0], r = I.lanjut(s), punya = (p) => r.tangan[p].some(I.kembar);
    if (nilai === "balak") { assert.ok(r.tangan[r.giliran].includes(b(0, 0))); assert.equal(r.wajib, b(0, 0)); continue; }
    let harap = nilai === "pemenang" ? w : (awal + 1) % 4; if (wajibKembar) while (!punya(harap)) harap = (harap + 1) % 4;
    assert.equal(r.giliran, harap); assert.equal(r.harusKembar, wajibKembar);
    const biasa = r.tangan[r.giliran].find((c) => !I.kembar(c)); if (biasa !== undefined) assert.equal(I.sah(r, r.giliran, biasa, 1).ok, !wajibKembar);
  }
});
test("pandangan: tanpa balok lawan, tanpa balok yang dikeluarkan, tanpa benih, tanpa langkah", () => {
  const s = I.bagi(9, 3, { batas: 50 }), v = I.pandangan(s, 1); assert.deepEqual(v.tangan, [null, s.tangan[1], null]); assert.deepEqual(v.jumlah, [9, 9, 9]);
  for (const k of ["benih", "langkah", "kocokUlang", "keluar"]) assert.equal(k in v, false);
  v.tangan[1].push(99); assert.equal(s.tangan[1].length, 9);
  const t = I.bagi(9, 3, { aturan: A({ tidakBisa: "buang" }) }); t.buang[0] = [t.tangan[0].pop()]; assert.deepEqual(I.pandangan(t, 1).buang, [1, 0, 0]);
});
test("komputer: selalu sah di semua gabungan aturan, dan permainan selesai", () => {
  const K = ["mudah", "sedang", "sulit"];
  for (const x of [{}, { bagianBerdua: "tujuh", kocokUlangKembar: 5 }, { tidakBisa: "buang" }, { lewatSengaja: true }, { mulaiPertama: "balak6", mulaiBerikut: "gilir", pembukaKembar: true }, { seriMacet: "bersama", seriAkhir: "bersama", nilaiKosong: 25, macetPemenangNol: false }, { mulaiPertama: "acak", mulaiBerikut: "balak", pembukaWajib: false }])
    for (const n of [2, 3, 4]) for (let k = 1; k < 5; k++) { const s = mainkan(I.bagi(k * 31, n, { batas: k % 2 ? 40 : 0, aturan: A(x) }), (p) => K[(p + k) % 3]); assert.ok(s.juara.length); }
});
test("Sulit membaca angka yang membuat lawan lewat", () => {
  // Lawan sudah ketahuan tidak punya 5 dan 0. Ujung 5 dan 5 menutup jalannya.
  const s = atur([[[3, 5], [3, 4], [0, 1]], [[4, 4], [2, 6], [1, 6]]], [[3, 6], [6, 5]]); s.kosong[1] = [5, 0];
  assert.deepEqual(I.pikir(I.pandangan(s, 0), "sulit"), { c: b(3, 5), sisi: 0 });
});
test("tingkat: Sulit > Sedang > Mudah, dan cukup cepat", () => {
  const menang = (aku, lawan, N) => { let m = 0; for (let k = 1; k <= N; k++) { const s = mainkan(I.bagi(k * 977, 4, { batas: 0 }), (p) => (p === k % 4 ? aku : lawan)); m += s.juara[0] === k % 4; } return m / N; };
  const sd = menang("sedang", "mudah", 500), sl = menang("sulit", "mudah", 300), ss = menang("sulit", "sedang", 300);
  assert.ok(sd > .27, "sedang lawan mudah " + sd); assert.ok(sl > sd, `sulit ${sl} harus di atas sedang ${sd}`); assert.ok(ss > .27, "sulit lawan sedang " + ss);
  // berdua semua balok lawan bisa dihitung: Sulit harus lebih kuat, tapi tetap bisa dikalahkan
  let d = 0; for (let k = 1; k <= 600; k++) d += mainkan(I.bagi(k * 977, 2, { batas: 0 }), (p) => (p === k % 2 ? "sulit" : "sedang")).juara[0] === k % 2; assert.ok(d / 600 > .53 && d / 600 < .78, "berdua sulit lawan sedang " + d / 600);
  let maks = 0; for (let k = 1; k < 30; k++) { const s = I.bagi(k, 4, { aturan: A({ mulaiPertama: "acak" }) }), t = performance.now(); I.pikir(I.pandangan(s, s.giliran), "sulit"); maks = Math.max(maks, performance.now() - t); }
  assert.ok(maks < 150, "paling lama " + maks);
});
test("simpanan: diputar ulang dari kocokan; rusak atau diubah = null", () => {
  let s = I.bagi(4242, 3, { batas: 500 }); for (let i = 0; i < 45; i++) s = s.hasil ? I.lanjut(s) : I.jalan(s, s.giliran, I.pikir(I.pandangan(s, s.giliran), "sedang")).s;
  const d = JSON.parse(JSON.stringify(I.keSimpanan(s))); assert.deepEqual(I.dariSimpanan(d), s);
  for (const x of [null, 3, "x", [], {}, { ...d, v: 9 }, { ...d, n: 7 }, { ...d, benih: "1" }, { ...d, benih: -4 }, { ...d, batas: 33.3 }, { ...d, batas: 1e9 }, { ...d, langkah: "a" }, { ...d, langkah: [...d.langkah, 999] }, { ...d, langkah: [null] }, { ...d, langkah: d.langkah.slice(1) }, { ...d, langkah: Array(9999).fill(-1) }]) assert.equal(I.dariSimpanan(x), null);
});

/* ---------- tata letak ---------- */
// Rangkaian terpanjang: 28 balok sekaligus, jalur Euler graf 0..6 ditambah semua kembar.
function rantaiPenuh(acak) {
  const sisa = new Map(); for (let i = 0; i < 7; i++) sisa.set(i, [0, 1, 2, 3, 4, 5, 6].filter((j) => j !== i).sort(() => acak() - .5));
  const tumpuk = [0], jalur = []; while (tumpuk.length) { const v = tumpuk.at(-1), l = sisa.get(v); if (l.length) { const u = l.pop(); sisa.get(u).splice(sisa.get(u).indexOf(v), 1); tumpuk.push(u); } else jalur.push(tumpuk.pop()); }
  const r = [], sudah = new Set(); jalur.forEach((x, i) => { if (!sudah.has(x)) { sudah.add(x); r.push({ c: b(x, x), a: x, b: x }); } if (i + 1 < jalur.length) r.push({ c: b(x, jalur[i + 1]), a: x, b: jalur[i + 1] }); }); return r;
}
const kotak = (t) => (t.putar % 180 === 0 ? [t.x - .5, t.y - 1, t.x + .5, t.y + 1] : [t.x - 1, t.y - .5, t.x + 1, t.y + .5]);
function periksa(r, awal, W, H, ket) {
  const h = T.susun(r, awal, W, H), K = h.balok.map(kotak), E = 1e-6; assert.equal(h.balok.length, r.length);
  K.forEach((k, i) => {
    assert.ok(k[0] * h.u >= -E && k[1] * h.u >= -E && k[2] * h.u <= W + E && k[3] * h.u <= H + E, ket + " keluar meja, balok " + i);
    for (let j = 0; j < i; j++) assert.ok(Math.min(k[2], K[j][2]) - Math.max(k[0], K[j][0]) < E || Math.min(k[3], K[j][3]) - Math.max(k[1], K[j][1]) < E, ket + " bertumpuk " + i + "," + j);
  });
  // tetangga: separuh balok yang angkanya sama harus berdekatan (putar 0 = separuh a di atas)
  const paruh = (t, akhir) => { const s = akhir ? .5 : -.5, a = t.putar * Math.PI / 180; return [t.x - Math.sin(a) * s, t.y + Math.cos(a) * s]; };
  for (let i = 1; i < r.length; i++) { const p = paruh(h.balok[i - 1], true), q = paruh(h.balok[i], false), d = Math.hypot(p[0] - q[0], p[1] - q[1]); assert.ok(d <= 1.6, ket + " putus di " + i + " jarak " + d); }
  return h;
}
test("tata: 28 balok selalu muat, tidak bertumpuk, tidak putus, di semua ukuran meja dan titik awal", () => {
  let x = 7; const acak = () => (x = (x * 16807) % 2147483647) / 2147483647, kecil = {};
  for (let k = 0; k < 60; k++) { const r = rantaiPenuh(acak); assert.equal(r.length, 28);
    for (const [W, H] of [[284, 168], [354, 250], [340, 190], [330, 150]]) for (const awal of [0, 6, 13, 20, 27]) { const h = periksa(r, awal, W, H, W + "x" + H + " awal " + awal); kecil[W + "x" + H] = Math.min(kecil[W + "x" + H] ?? 99, h.u); } }
  for (const w in kecil) assert.ok(kecil[w] >= 12, "terlalu kecil di " + w + ": " + kecil[w]);
  console.log("      setengah balok terkecil (px):", JSON.stringify(kecil));
});
test("tata: tumbuh satu per satu; ukuran tidak pernah membesar lagi; dua ujung ditunjuk", () => {
  let x = 99; const acak = () => (x = (x * 16807) % 2147483647) / 2147483647, r = rantaiPenuh(acak); let u = 99, i = 14, j = 15;
  while (i > 0 || j < 28) { const h = periksa(r.slice(i, j), 14 - i, 354, 250, "tumbuh"); assert.ok(h.u <= u + 1e-9); u = h.u; assert.equal(h.ujung.length, 2); if (i > 0 && (j === 28 || acak() < .5)) i--; else j++; }
  assert.deepEqual(T.susun([], 0, 300, 200).balok, []);
});
