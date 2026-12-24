// Uji aturan Penyusup di Kedai (kolam/penyusup/inti.js).  node --test _uji/test_penyusup_inti.mjs   SIMULASI=20000 = permainan per jumlah orang
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
const I = createRequire(import.meta.url)("../kolam/penyusup/inti.js");
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { PENYUSUP: P, PENCICIP: C, PENJAGA: J, PENYAMAR: S, GOSIP: G, RONDA: R, KUNCI: K, RACIK: B, KUCING: M, KASIR: U, PEMILIK: O, KEMBAR: W, TAMU: T } = I;
const meja = (peran, fase = "malam", hari = 2) => { const s = I.buat(peran); s.fase = fase; s.hari = hari; return s; };
const semua = (s, t) => t.forEach((x, i) => { if (x !== undefined) assert.equal(I.ketuk(s, i, x), null, `ketukan ${i} -> ${x}`); });
const main = (peran, t, hari) => { const s = meja(peran, "malam", hari); semua(s, t); return I.tutup(s); };
const _ = undefined, LEWAT = -1;

test("susunan: jumlah kursi pas, tidak ada peran kosong, jenis peran tidak pernah berkurang, semua 13 peran terpakai", () => {
  let jenis = 0; const pernah = new Set();
  for (let n = 5; n <= 15; n++) {
    const a = I.ATURAN[n].susunan, h = (x) => a.filter((y) => y === x).length, j = new Set(a).size; assert.equal(a.length, n); a.forEach((x) => { assert.ok(x >= 1 && x <= 13); pernah.add(x); });
    assert.ok(j >= jenis, n + " orang"); jenis = j; assert.ok([0, 2].includes(h(W)), "kembar selalu berdua"); for (const x of [C, J, S, G, R, K, B, M, U, O, T]) assert.ok(h(x) <= 1); assert.ok(h(P) >= 1);
    for (let i = 0; i < 20; i++) assert.deepEqual(I.bagi(n, acak(i)).sort(), [...a].sort());
  }
  assert.equal(pernah.size, 13);
});
test("sasaran yang ditolak: diri sendiri, yang sudah pulang, teman satu kubu, orang yang sama dua malam, ketukan kedua; Lewati boleh untuk semua peran", () => {
  const s = meja([P, S, G, C, J, U, O]); s.hidup[6] = false;
  for (const t of [0, 6, 9]) assert.equal(I.boleh(s, 0, t), "sasaran");
  for (const [p, t] of [[0, 1], [1, 2], [2, 0]]) assert.equal(I.boleh(s, p, t), "teman"); assert.equal(I.boleh(s, 3, 1), null);
  for (let p = 0; p < 7; p++) assert.equal(I.boleh(s, p, LEWAT), null, "Lewati kursi " + p);
  assert.equal(I.ketuk(s, 0, 4), null); assert.equal(I.ketuk(s, 0, 5), "sudah");
  assert.equal(I.boleh(s, 6, 0), null, "yang sudah pulang menebak"); s.fase = "pilih"; assert.equal(I.boleh(s, 6, 0), "pulang"); assert.equal(I.boleh(s, 0, 1), "sudah"); assert.equal(I.boleh(s, 1, 0), null, "saat memilih boleh menunjuk teman");
  s.fase = "debat"; assert.equal(I.boleh(s, 2, 0), "fase");
  const x = main([P, C, J, U, O, B], [3, _, 4]); x.fase = "malam"; assert.equal(I.boleh(x, 2, 4), "jaga"); assert.equal(I.boleh(x, 2, 5), null);
});
test("serangan: sasaran pulang, kecuali dijaga atau dikunci; Lewati = penyusup diam", () => {
  let s = main([P, C, J, U, O, K], [3, 0, 4]); assert.deepEqual([s.fase, s.hidup[3], s.riwayat[0].korban, s.riwayat[0].cicip], ["pagi", false, [3], { kursi: 0, penyusup: true }]);
  s = main([P, C, J, U, O, K], [3, 4, 3]); assert.ok(s.hidup.every(Boolean)); assert.equal(s.riwayat[0].cicip.penyusup, false);
  s = main([P, C, J, U, O, K], [3, _, _, _, _, 3]); assert.ok(s.hidup.every(Boolean), "yang dikunci aman");
  s = main([P, C, J, U, O, K], [LEWAT]); assert.deepEqual([s.riwayat[0].sasaran, s.riwayat[0].korban], [null, []]);
  s = main([P, S, G, C, J, U, O, B], [5, 6, 6]); assert.deepEqual(s.riwayat[0].korban, [6], "terbanyak");
  s = main([P, S, G, C, J, U, O, K], [5, 6, 6, _, _, _, _, 2]); assert.equal(s.riwayat[0].korban.length, 1, "suara penyusup yang dikunci hilang, sisanya seri");
  const kena = new Set(); for (let i = 0; i < 40; i++) { s = meja([P, S, C, J, U, O, B]); semua(s, [4, 5]); I.tutup(s, acak(i)); kena.add(s.riwayat[0].korban[0]); } assert.deepEqual([...kena].sort(), [4, 5]);
});
test("malam pertama: ukuran tenang belum ada yang pulang, ukuran tanpa cicip belum ada hasil, teh pahit belum bisa dipakai", () => {
  for (let n = 5; n <= 15; n++) {
    const a = I.ATURAN[n], s = meja(a.susunan, "malam", 1), k = (r) => s.peran.indexOf(r), korban = k(J); s.peran.forEach((r, i) => { if (I.jahat(r)) s.pilih[i] = korban; });
    if (k(C) >= 0) s.pilih[k(C)] = 0; if (k(B) >= 0) s.pilih[k(B)] = k(C); I.tutup(s); const h = s.riwayat[0];
    assert.deepEqual([h.korban, h.cicip !== null, h.pahit], [a.tenang ? [] : [korban], a.cicip, null], n + " orang");
  }
});
test("Tukang Kunci: semua aksi orang yang dikunci batal", () => {
  const peran = [P, G, C, J, R, B, M, K, U], t = [8, 3, 0, 8, 0, 8, 0, LEWAT];
  for (const [r, apa] of [[C, "cicip"], [J, "jaga"], [R, "ronda"], [B, "pahit"], [M, "cakar"]]) { const u = [...t], s0 = main(peran, u); assert.notEqual(s0.riwayat[0][apa], null); u[7] = peran.indexOf(r); assert.equal(main(peran, u).riwayat[0][apa], null, apa); }
  const s = main([P, C, K, U, O, B], [3, _, 0]); assert.deepEqual([s.riwayat[0].kunci, s.riwayat[0].sasaran, s.riwayat[0].korban], [0, null, []], "penyusup tunggal dikunci: malam tenang");
  assert.equal(I.tampil(s, 0, []).rahasia.terkunci, true); assert.equal(I.tampil(s, 1, []).rahasia.terkunci, false);
});
test("Tukang Kunci diserang pada malam yang sama: kuncinya tetap berlaku", () => {
  const s = main([P, C, K, U, O, B], [2, _, 5, _, _, 3]); assert.deepEqual([s.riwayat[0].korban, s.riwayat[0].pahit], [[2], null]);
});
test("Penjaga Teko yang dikunci tidak menjaga, jadi besoknya boleh menjaga orang yang sama", () => {
  const s = main([P, C, J, K, U, O, B], [4, _, 4, 2]); assert.deepEqual(s.riwayat[0].korban, [4]); s.fase = "malam"; s.hidup[4] = true; assert.equal(I.boleh(s, 2, 4), null);
});
test("Juru Racik: sekali saja, Lewati menyimpan, terbuang bila sasarannya aman, tetap berlaku walau ia diserang", () => {
  let s = main([P, C, J, B, U, O, W, W], [6, _, _, LEWAT]); assert.equal(s.riwayat[0].pahit, null);
  s.fase = "malam"; s.hari = 3; semua(s, [3, _, _, 4]); I.tutup(s); assert.deepEqual([s.riwayat[1].pahit, s.riwayat[1].korban], [4, [3, 4]]);
  s = main([P, C, J, B, U, O, W, W], [6, _, 4, 4]); assert.deepEqual([s.riwayat[0].pahit, s.riwayat[0].korban], [4, [6]]); assert.equal(I.tampil(s, 3, []).rahasia.pahit, 4);
  s.fase = "malam"; s.hari = 3; semua(s, [_, _, _, 5]); I.tutup(s); assert.deepEqual([s.riwayat[1].pahit, s.riwayat[1].korban], [null, []], "botolnya cuma satu");
});
test("Pencicip: Penyamar bersih, Tukang Gosip penyusup, yang digosipkan penyusup, Tamu Iseng bersih; Gosip yang dikunci tidak berpengaruh", () => {
  const p = [P, S, G, C, K, U, T, O, J], hasil = (t, gosip, kunci = LEWAT) => main(p, [7, 7, gosip, t, kunci, _, _, _, 7]).riwayat[0].cicip.penyusup;
  assert.equal(hasil(0, 7), true); assert.equal(hasil(1, 7), false); assert.equal(hasil(2, 7), true); assert.equal(hasil(6, 7), false); assert.equal(hasil(5, 5), true); assert.equal(hasil(5, 5, 2), false);
});
test("yang pulang karena serangan atau teh pahit tidak mendapat hasil cicip dan ronda; yang terbawa Kucing sudah sempat", () => {
  let s = main([P, C, R, B, M, U, O], [1, 0, 0, 2]); assert.deepEqual([s.riwayat[0].cicip, s.riwayat[0].ronda], [null, null]);
  s = main([P, C, R, B, M, U, O], [4, 0, _, _, 1]); assert.deepEqual([s.riwayat[0].korban, s.riwayat[0].cicip.penyusup], [[1, 4], true]);
});
test("Tukang Ronda: melihat ketukan orang yang diikuti; yang dikunci, melewati, atau diam = tidak ke mana-mana", () => {
  const p = [P, C, R, K, U, O, W, W], ke = (t, ronda) => main(p, t).riwayat[0].ronda;
  assert.deepEqual(ke([4, _, 0]), { kursi: 0, ke: 4 }); assert.deepEqual(ke([4, _, 0, 0]), { kursi: 0, ke: null }); assert.deepEqual(ke([4, _, 5, _, _, LEWAT]), { kursi: 5, ke: null }); assert.deepEqual(ke([4, _, 5]), { kursi: 5, ke: null });
  assert.deepEqual(ke([4, 2, 1]), { kursi: 1, ke: 2 }, "bisa saja mendatangi Tukang Ronda sendiri"); assert.deepEqual(I.tampil(main(p, [4, _, 0]), 2, []).rahasia.ronda, [{ hari: 2, kursi: 0, ke: 4 }]);
});
test("Kucing Kedai malam hari: yang ditandai ikut pulang, tanda lama tetap berlaku, orang yang aman tidak terbawa", () => {
  const p = [P, C, J, B, M, K, U, O, W, W];
  assert.deepEqual(main(p, [4, _, _, _, 6]).riwayat[0].korban, [4, 6]); assert.deepEqual(main(p, [4, _, 6, _, 6]).riwayat[0].korban, [4]); assert.deepEqual(main(p, [4, _, _, _, 6, 6]).riwayat[0].korban, [4]);
  let s = main(p, [6, _, _, _, 7]); s.fase = "malam"; s.hari = 3; semua(s, [4, _, _, _, LEWAT]); I.tutup(s); assert.deepEqual(s.riwayat[1].korban, [4, 7], "Lewati tidak menghapus tanda");
  s = main(p, [6, _, _, _, 6]); s.fase = "malam"; s.hari = 3; semua(s, [4]); I.tutup(s); assert.deepEqual(s.riwayat[1].korban, [4], "yang ditandai sudah pulang duluan");
  assert.deepEqual(main(p, [4, _, _, _, 4 + 3]).riwayat[0].korban, [4, 7], "Pemilik Kedai tidak kebal di malam hari");
});
test("Kucing dan Juru Racik saling memulangkan: keduanya pulang", () => {
  const s = main([P, C, J, B, M, K, U, O], [LEWAT, _, _, 4, 3]); assert.deepEqual(s.riwayat[0].korban, [3, 4]);
});
test("suara: terbanyak pulang; seri atau kalah dari Lewati = tidak ada; suara Kasir dua", () => {
  let s = meja([U, P, C, J, O, B], "pilih"); semua(s, [1, 0, 1, _, 0]); I.tutup(s); assert.deepEqual([s.riwayat[0].pulang, s.menang, s.fase], [1, "kedai", "tamat"], "Kasir memecah seri 2 lawan 2");
  s = meja([U, P, C, J, O, B], "pilih"); semua(s, [1, 0, _, _, 0]); I.tutup(s); assert.equal(s.riwayat[0].pulang, null, "suara Kasir membuat seri"); assert.equal(s.fase, "putusan");
  s = meja([U, P, C, J, O, B], "pilih"); semua(s, [-1, 0, 0]); I.tutup(s); assert.ok(s.hidup.every(Boolean)); s = meja([U, P, C, J, O, B], "pilih"); semua(s, [_, 2]); I.tutup(s); assert.equal(s.hidup[2], false, "yang diam tidak dihitung");
});
test("Pemilik Kedai: suara pertama batal dan ia ketahuan, kedua kalinya pulang", () => {
  const s = meja([O, P, C, J, U, B, R], "pilih"); semua(s, [_, 0, 0]); I.tutup(s); assert.deepEqual([s.hidup[0], s.riwayat[0].batal, s.riwayat[0].pulang], [true, 0, null]); assert.equal(I.tampil(s, 1, []).main.kabar[0].batal, 0);
  s.fase = "pilih"; s.riwayat.push({ ...s.riwayat[0], batal: null }); semua(s, [_, 0, 0]); I.tutup(s); assert.deepEqual([s.hidup[0], s.riwayat[1].batal, s.riwayat[1].pulang], [false, null, 0]);
});
test("Kucing pulang karena suara membawa orang yang ditandainya; Tamu Iseng yang ikut terbawa tidak menang, yang dipilih menang", () => {
  const p = [P, C, M, T, U, O, B, J], s = main(p, [LEWAT, _, 3]); s.fase = "pilih"; semua(s, [2, 2]); I.tutup(s); assert.deepEqual([s.riwayat[0].pulang, s.riwayat[0].ikut, s.hidup[3], I.iseng(s)], [2, 3, false, null]);
  const t = meja(p, "pilih"); semua(t, [3, 3]); I.tutup(t); assert.deepEqual([I.iseng(t), t.menang, t.fase], [3, null, "putusan"], "permainan lanjut");
  assert.equal(I.iseng(main(p, [3])), null, "pulang malam hari tidak dihitung");
});
test("menang: kubu penyusup habis = kedai, juga bila semua habis; menyamai yang lain (Tamu Iseng termasuk yang lain) = penyusup; lewat hari ke-10 = penyusup", () => {
  let s = meja([P, C, M, T], "malam"); s.hidup[1] = false; semua(s, [2, _, 0]); I.tutup(s); assert.deepEqual([s.riwayat[0].korban, s.menang], [[0, 2], "kedai"], "Kucing membawa penyusup terakhir");
  s = meja([P, M], "malam"); semua(s, [1, 0]); I.tutup(s); assert.deepEqual([s.hidup, s.menang], [[false, false], "kedai"]);
  s = meja([P, S, C, T, U], "pilih"); semua(s, [2, 2]); I.tutup(s); assert.equal(s.menang, "penyusup"); s = meja([P, C, T, U], "pilih"); semua(s, [1, _, 1]); I.tutup(s); assert.equal(s.menang, null, "1 lawan 2, Tamu Iseng dihitung");
  s = meja([P, C, J, U, O], "pilih", I.HARI_AKHIR); I.tutup(s); assert.equal(s.menang, "penyusup");
});
test("sasaran yang sudah keluar di tengah fase tidak dihitung", () => {
  let s = meja([P, C, J, U, O, B, W, W]); semua(s, [3, 3, 3]); s.hidup[3] = false; s.pilih[3] = null; I.tutup(s); const h = s.riwayat[0]; assert.deepEqual([h.sasaran, h.jaga, h.cicip, h.korban], [null, null, null, []]);
  s = meja([P, C, J, U, T, B, W, W], "pilih"); semua(s, [4, 4, 0]); s.hidup[4] = false; s.pilih[4] = null; I.tutup(s); assert.deepEqual([s.riwayat[0].pulang, I.iseng(s)], [0, null]);
});
test("urutan fase", () => {
  const s = I.buat([P, C, J, U, O]); const f = [s.fase]; for (let i = 0; i < 6; i++) { I.tutup(s); f.push(s.fase); }
  assert.deepEqual(f, ["peran", "malam", "pagi", "debat", "pilih", "putusan", "malam"]); assert.equal(s.hari, 2);
});
test("tampilan latihan: hanya rahasia sendiri sebelum tamat", () => {
  const s = main([P, S, G, C, J, R, K, B, M, W, W, U], [11, 11, 4, 0, 5, 0, 1, 2, 3, 0, 0, 0]), r = (i) => I.tampil(s, i, []).rahasia, dasar = { teman: [], cicip: [], ronda: [], jaga: null, pahit: null, cakar: null, terkunci: false };
  assert.equal(I.tampil(s, 0, []).buka, undefined); assert.deepEqual(r(0).teman, [1, 2]); assert.deepEqual(r(1), { ...dasar, peran: S, teman: [0, 2], terkunci: true }); assert.deepEqual(r(9), { ...dasar, peran: W, teman: [10] });
  assert.deepEqual(r(4), { ...dasar, peran: J, jaga: 5 }); assert.deepEqual(r(7), { ...dasar, peran: B, pahit: 2 }); assert.deepEqual(r(8), { ...dasar, peran: M, cakar: 3 }); assert.deepEqual(r(11), { ...dasar, peran: U });
  assert.deepEqual(Object.keys(I.tampil(s, 11, []).main.kabar[0]).sort(), ["batal", "hari", "ikut", "korban", "pulang", "suara"]);
});
test("mata jeli: hanya peran tanpa aksi malam dan yang sudah pulang, Lewati tidak dihitung", () => {
  const s = main([U, P, C, J, O, T, B], [1, 4, 1, 5, 1, LEWAT, LEWAT]); assert.deepEqual(I.jeli(s), [[1, 1], [0, 0], [0, 0], [0, 0], [1, 1], [0, 0], [0, 0]]);
  s.fase = "malam"; s.hari = 3; semua(s, [_, _, _, _, 1]); I.tutup(s); assert.deepEqual(I.jeli(s)[4], [2, 2]);
});
test("simulasi bot: tiap jumlah orang, kubu kedai menang 43 sampai 57 persen (perkiraan, bukan permainan orang)", () => {
  const N = +(process.env.SIMULASI || 1500), hasil = {}, longgar = 150 / Math.sqrt(N); // 3 simpangan baku
  for (let n = 5; n <= 15; n++) { let k = 0, hari = 0, z = 0; for (let i = 0; i < N; i++) { const s = I.simulasi(n, acak(i * 7 + n)); assert.ok(s.menang); k += s.menang === "kedai"; hari += s.hari; z += I.iseng(s) !== null; } hasil[n] = [+(k / N * 100).toFixed(1), +(hari / N).toFixed(1), +(z / N * 100).toFixed(1)]; }
  console.log("kedai menang %, rata-rata hari, Tamu Iseng menang %:", JSON.stringify(hasil));
  for (const [n, [k]] of Object.entries(hasil)) assert.ok(k > 43 - longgar && k < 57 + longgar, `${n} orang: kedai ${k}%`);
});
