// Aturan Sudoku Teh (kolam/sudoku/inti.js). Jalankan: node --test _uji/test_sudoku_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const S = createRequire(import.meta.url)("../kolam/sudoku/inti.js");
const sah = (g) => [0, 1, 2].every((j) => [...Array(9).keys()].every((k) => S.unit(j, k).map((i) => g[i]).sort().join("") === "123456789"));
const kosongPertama = (s) => s.isi.findIndex((v) => !v);
const bukan = (v) => (v % 9) + 1;

test("hadiah mati; tiga tingkat dengan jumlah angka bawaan menurun", () => {
  assert.equal(S.CONFIG.hadiah, false);
  const t = S.CONFIG.tingkat; assert.ok(t.mudah > t.sedang && t.sedang > t.sulit && t.sulit >= 17);
});
test("unit dan teman: 9 kotak per unit, 20 teman per kotak", () => {
  for (let j = 0; j < 3; j++) for (let k = 0; k < 9; k++) assert.equal(new Set(S.unit(j, k)).size, 9);
  assert.deepEqual(S.unit(2, 4), [30, 31, 32, 39, 40, 41, 48, 49, 50]);
  for (let i = 0; i < 81; i++) { assert.equal(S.TEMAN[i].length, 20); assert.ok(!S.TEMAN[i].includes(i)); }
});
test("benih sama = teka-teki sama; benih lain = berbeda", () => {
  const a = S.buat("sedang", 7), b = S.buat("sedang", 7), c = S.buat("sedang", 8);
  assert.deepEqual(a, b); assert.notDeepEqual(a.awal, c.awal);
});
test("tiap teka-teki: jawaban sah, tunggal, cocok dengan angka bawaan, jumlah bawaan sesuai tingkat", () => {
  for (const benih of [1, 2, 3, 99, 12345, 4294967295]) {
    const jumlah = {};
    for (const t of ["mudah", "sedang", "sulit"]) {
      const p = S.buat(t, benih);
      assert.ok(sah(p.solusi), `jawaban sah (${t}, ${benih})`);
      p.awal.forEach((v, i) => assert.ok(v === 0 || v === p.solusi[i]));
      const h = S.pecahkan(p.awal, 2);
      assert.equal(h.n, 1, `jawaban tunggal (${t}, ${benih})`); assert.deepEqual(h.solusi, p.solusi);
      jumlah[t] = p.awal.filter(Boolean).length;
    }
    assert.equal(jumlah.mudah, 40); assert.equal(jumlah.sedang, 32);
    assert.ok(jumlah.sulit < jumlah.sedang && jumlah.sulit <= 29, `sulit ${jumlah.sulit} angka (benih ${benih})`);
  }
});
test("pemeriksa keunikan: papan kosong punya lebih dari satu jawaban, papan kembar tidak punya", () => {
  assert.equal(S.pecahkan(new Array(81).fill(0), 2).n, 2);
  const g = new Array(81).fill(0); g[0] = 5; g[8] = 5;
  assert.equal(S.pecahkan(g, 2).n, 0);
  // papan penuh tanpa semua angka 1 dan 2: keduanya bisa ditukar, jadi jawabannya ganda
  const p = S.buat("mudah", 5);
  assert.equal(S.pecahkan(p.solusi, 2).n, 1);
  assert.equal(S.pecahkan(p.solusi.map((v) => (v <= 2 ? 0 : v)), 2).n, 2);
});
test("membuat teka-teki Sulit cepat (di bawah 2 detik di laptop uji)", () => {
  const t = Date.now(); for (let b = 20; b < 25; b++) S.buat("sulit", b);
  assert.ok(Date.now() - t < 2000 * 5);
});
test("isi benar dan salah: salah dihitung, angka bawaan tidak bisa diubah, masukan aneh ditolak", () => {
  const s = S.baru("mudah", 11), i = kosongPertama(s), bawaan = s.awal.findIndex(Boolean);
  let h = S.isi(s, i, bukan(s.solusi[i]));
  assert.deepEqual([h.ok, h.benar, s.salah], [true, false, 1]);
  h = S.isi(s, i, s.solusi[i]); assert.deepEqual([h.ok, h.benar, s.salah, h.selesai], [true, true, 1, false]);
  assert.equal(S.isi(s, i, s.solusi[i]).ok, false, "angka yang sama lagi");
  assert.equal(S.isi(s, bawaan, bukan(s.awal[bawaan])).ok, false);
  for (const [k, v] of [[-1, 1], [81, 1], [1.5, 1], [i, 0], [i, 10], [i, "3"], ["x", 3]]) assert.equal(S.isi(s, k, v).ok, false);
  assert.equal(s.isi[bawaan], s.awal[bawaan]);
});
test("catatan: muncul, hilang saat diketuk lagi, tidak bisa di kotak terisi, dicoret otomatis saat angka benar dipasang", () => {
  const s = S.baru("mudah", 12), i = kosongPertama(s), v = s.solusi[i];
  const j = S.TEMAN[i].find((x) => !s.isi[x]), jauh = s.isi.findIndex((x, k) => !x && k !== i && !S.TEMAN[i].includes(k));
  assert.ok(S.catat(s, j, v)); assert.ok(S.catat(s, j, bukan(v))); assert.ok(S.catat(s, jauh, v));
  assert.ok(S.catat(s, i, 1)); assert.ok(S.catat(s, i, 1)); assert.equal(s.catatan[i], 0);
  S.isi(s, i, v);
  assert.equal(s.catatan[j], 1 << (bukan(v) - 1), "teman: angka v dicoret, catatan lain tetap");
  assert.equal(s.catatan[jauh], 1 << (v - 1), "bukan teman: tetap");
  assert.equal(S.catat(s, i, 2), false);
  assert.equal(S.catat(s, s.awal.findIndex(Boolean), 2), false);
});
test("hapus dan urungkan mengembalikan isi dan catatan, termasuk catatan teman", () => {
  const s = S.baru("mudah", 13), i = kosongPertama(s), v = s.solusi[i], j = S.TEMAN[i].find((x) => !s.isi[x]);
  assert.equal(S.urungkan(s), -1);
  S.catat(s, j, v); S.catat(s, i, 3); S.isi(s, i, v);
  assert.equal(S.urungkan(s), i); assert.deepEqual([s.isi[i], s.catatan[i], s.catatan[j]], [0, 1 << 2, 1 << (v - 1)]);
  S.isi(s, i, bukan(v)); assert.ok(S.hapus(s, i)); assert.equal(s.isi[i], 0); assert.equal(S.hapus(s, i), false);
  S.urungkan(s); assert.equal(s.isi[i], bukan(v));
  assert.equal(s.salah, 1, "hitungan salah tidak turun saat diurungkan");
  assert.equal(S.hapus(s, s.awal.findIndex(Boolean)), false);
});
test("petunjuk mengisi kotak terpilih (atau kotak pertama yang belum benar), dihitung, tidak menambah salah", () => {
  const s = S.baru("sedang", 14), i = s.isi.lastIndexOf(0);
  let h = S.petunjuk(s, i); assert.deepEqual([h.ok, h.i, s.isi[i], s.petunjuk, s.salah], [true, i, s.solusi[i], 1, 0]);
  const pertama = kosongPertama(s); S.isi(s, pertama, bukan(s.solusi[pertama]));
  h = S.petunjuk(s, i); assert.equal(h.i, pertama, "kotak terpilih sudah benar: pindah ke kotak salah pertama");
  assert.equal(s.isi[pertama], s.solusi[pertama]); assert.equal(s.petunjuk, 2);
});
test("bentrok: angka kembar di baris, kolom, atau kotak besar ditandai dua-duanya", () => {
  const g = new Array(81).fill(0); g[0] = 4; g[5] = 4; g[40] = 7; g[76] = 7; g[60] = 2; g[70] = 2; g[80] = 9; g[1] = 9;
  assert.deepEqual([...S.bentrok(g)].sort((a, b) => a - b), [0, 5, 40, 60, 70, 76]);
});
test("main sampai selesai: unit lengkap dilaporkan, selesai hanya saat semua benar, lalu papan terkunci", () => {
  const s = S.baru("sulit", 15); let kilau = 0, h;
  assert.equal(S.kosong(s), 81 - s.awal.filter(Boolean).length);
  for (let i = 0; i < 81; i++) {
    if (s.isi[i]) continue;
    assert.equal(S.selesai(s), false);
    h = S.isi(s, i, s.solusi[i]); assert.ok(h.ok && h.benar); kilau += h.lengkap.length;
  }
  assert.ok(h.selesai && S.selesai(s)); assert.equal(S.kosong(s), 0);
  assert.equal(h.lengkap.length, 3, "kotak terakhir melengkapi baris, kolom, dan kotak besarnya");
  assert.equal(kilau, 27, "27 unit berkilau sepanjang permainan");
  assert.deepEqual(S.terpasang(s).slice(1), new Array(9).fill(9));
  assert.equal(S.hapus(s, 80), false); assert.equal(S.urungkan(s), -1); assert.equal(S.petunjuk(s, 0).ok, false);
});
test("ulang: papan yang sama, isian dan hitungan kembali kosong", () => {
  const s = S.baru("mudah", 16), i = kosongPertama(s); S.isi(s, i, bukan(s.solusi[i])); s.detik = 50;
  const u = S.ulang(s); assert.deepEqual(u.awal, s.awal); assert.deepEqual(u.isi, s.awal); assert.deepEqual([u.salah, u.detik, u.riwayat.length], [0, 0, 0]);
});
test("simpanan: bolak-balik utuh (jawaban dihitung ulang), yang rusak atau diubah ditolak", () => {
  const s = S.baru("sedang", 17), i = kosongPertama(s), j = s.isi.lastIndexOf(0);
  S.isi(s, i, bukan(s.solusi[i])); S.catat(s, j, 4); S.petunjuk(s, s.isi.indexOf(0, i + 1)); s.detik = 75;
  const d = JSON.parse(JSON.stringify(S.simpanan(s))), m = S.dariSimpanan(d);
  assert.deepEqual(m.solusi, s.solusi); assert.deepEqual(m.isi, s.isi); assert.deepEqual(m.catatan, s.catatan);
  assert.deepEqual([m.salah, m.petunjuk, m.detik, m.tingkat, m.riwayat.length], [1, 1, 75, "sedang", 0]);
  assert.equal(d.solusi, undefined, "jawaban tidak ikut disimpan");
  const rusak = (ubah) => { const x = JSON.parse(JSON.stringify(d)); ubah(x); return S.dariSimpanan(x); };
  const bawaan = s.awal.findIndex(Boolean), ganti = (t, k, c) => t.slice(0, k) + c + t.slice(k + 1);
  assert.equal(S.dariSimpanan(null), null); assert.equal(S.dariSimpanan("x"), null); assert.equal(S.dariSimpanan({}), null);
  assert.equal(rusak((x) => { x.v = 2; }), null);
  assert.equal(rusak((x) => { x.tingkat = "dewa"; }), null);
  assert.equal(rusak((x) => { x.tingkat = "constructor"; }), null);
  assert.equal(rusak((x) => { x.awal = x.awal.slice(1); }), null);
  assert.equal(rusak((x) => { x.awal = ganti(x.awal, 0, "a"); }), null);
  assert.equal(rusak((x) => { x.awal = "0".repeat(81); x.isi = "0".repeat(81); }), null, "papan kosong: jawaban tidak tunggal");
  assert.equal(rusak((x) => { x.isi = ganti(x.isi, bawaan, String(bukan(s.awal[bawaan]))); }), null, "angka bawaan diubah");
  assert.equal(rusak((x) => { x.awal = ganti(x.awal, bawaan, String(bukan(s.awal[bawaan]))); x.isi = ganti(x.isi, bawaan, String(bukan(s.awal[bawaan]))); }), null, "bawaan diganti: tidak ada jawaban");
  assert.equal(rusak((x) => { x.catatan[j] = 512; }), null);
  assert.equal(rusak((x) => { x.catatan = x.catatan.slice(1); }), null);
  assert.equal(rusak((x) => { x.catatan[bawaan] = 1; }), null, "catatan di kotak terisi");
  assert.equal(rusak((x) => { x.salah = -1; }), null);
  assert.equal(rusak((x) => { x.detik = 1.5; }), null);
  assert.equal(rusak((x) => { x.petunjuk = "2"; }), null);
});
