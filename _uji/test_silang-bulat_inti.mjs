// Aturan & lawan komputer Silang Bulat Koi (kolam/silang-bulat/inti.js). Jalankan: node --test _uji/test_silang-bulat_inti.mjs
// API: baru(n, mulai), taruh(s,i)->{ok,menang:{pemain,garis}|null,seri}, urungkan(s,k)->jumlah, dariLangkah(n,langkah,mulai)->s|null,
// langkahKomputer(s,"mudah"|"sedang"|"sulit",acak)->i, tandingBaru(), catatRonde(t,s), hasilTanding(t), tandingSah(t), CONFIG.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const S = createRequire(import.meta.url)("../kolam/silang-bulat/inti.js");
const main = (n, langkah, mulai = 1) => { const s = S.baru(n, mulai); for (const i of langkah) assert.ok(S.taruh(s, i).ok, "langkah " + i); return s; };

test("hadiah mati, ukuran papan 3 dan 4, lima ronde", () => {
  assert.equal(S.CONFIG.hadiah, false);
  assert.deepEqual(S.CONFIG.ukuran, [3, 4]);
  assert.equal(S.CONFIG.ronde, 5);
});

test("papan baru kosong; pemain pembuka bisa dipilih", () => {
  const s = S.baru(3);
  assert.equal(s.papan.length, 9); assert.equal(s.giliran, 1); assert.equal(s.selesai, null);
  assert.equal(S.baru(4, 2).giliran, 2); assert.equal(S.baru(4).papan.length, 16);
});

test("taruh bergantian; kotak terisi, di luar papan, bukan bilangan ditolak", () => {
  const s = S.baru(3);
  assert.deepEqual(S.taruh(s, 4), { ok: true, menang: null, seri: false });
  assert.equal(s.papan[4], 1); assert.equal(s.giliran, 2);
  for (const i of [4, -1, 9, 1.5, "0", null]) assert.equal(S.taruh(s, i).ok, false);
  assert.equal(s.giliran, 2); assert.deepEqual(s.langkah, [4]);
});

test("tiga sejajar menang: datar, tegak, dua miring", () => {
  for (const [a, b, garis] of [[[0, 1, 2], [3, 4], [0, 1, 2]], [[1, 4, 7], [0, 2], [1, 4, 7]], [[0, 4, 8], [1, 2], [0, 4, 8]], [[2, 4, 6], [0, 1], [2, 4, 6]]]) {
    const s = S.baru(3); let h;
    for (let k = 0; k < 3; k++) { h = S.taruh(s, a[k]); if (k < 2) S.taruh(s, b[k]); }
    assert.equal(h.menang.pemain, 1); assert.deepEqual(h.menang.garis, garis);
    assert.equal(S.taruh(s, s.papan.indexOf(0)).ok, false, "setelah selesai papan terkunci");
  }
});

test("pemain 2 juga bisa menang", () => {
  const s = main(3, [0, 3, 1, 4, 8]);
  assert.equal(S.taruh(s, 5).menang.pemain, 2);
});

test("papan penuh tanpa garis = seri", () => {
  const s = main(3, [0, 1, 2, 4, 3, 5, 7, 6]);
  const h = S.taruh(s, 8);
  assert.equal(h.menang, null); assert.equal(h.seri, true); assert.deepEqual(s.selesai, { seri: true });
});

test("papan 4x4: tiga sejajar belum menang, empat sejajar menang", () => {
  const s = main(4, [0, 4, 1, 5, 2, 6]);
  assert.equal(s.selesai, null);
  const h = S.taruh(s, 3);
  assert.deepEqual(h.menang.garis, [0, 1, 2, 3]);
  const m = main(4, [0, 1, 5, 2, 10, 3]);
  assert.deepEqual(S.taruh(m, 15).menang.garis, [0, 5, 10, 15]);
});

test("urungkan mengembalikan papan, giliran, dan membuka permainan yang sudah selesai", () => {
  const s = main(3, [0, 3, 1, 4, 2]);
  assert.ok(s.selesai);
  assert.equal(S.urungkan(s, 2), 2);
  assert.equal(s.selesai, null); assert.equal(s.giliran, 2); assert.deepEqual(s.langkah, [0, 3, 1]); assert.equal(s.papan[2], 0);
  assert.equal(S.urungkan(s, 9), 3); assert.equal(s.giliran, 1);
  assert.equal(S.urungkan(s, 1), 0);
});

test("dariLangkah membangun ulang; daftar rusak = null", () => {
  const s = S.dariLangkah(3, [4, 0, 8], 2);
  assert.deepEqual(s.papan, [1, 0, 0, 0, 2, 0, 0, 0, 2]); assert.equal(s.giliran, 1);
  for (const [n, l, m] of [[3, [4, 4], 1], [3, [9], 1], [5, [], 1], [3, "x", 1], [3, [0], 3], [3, [0, 3, 1, 4, 2, 5], 1], [3, new Array(10).fill(0), 1]])
    assert.equal(S.dariLangkah(n, l, m), null, JSON.stringify([n, l, m]));
});

/* ---------- pertandingan terbaik dari lima ronde ---------- */
const ronde = (t, pemenang) => { // pemenang 1|2|0 (seri), dimainkan sungguhan dari pembuka t.mulai
  const a = t.mulai, b = 3 - a;
  const urut = pemenang === 0 ? [0, 1, 2, 4, 3, 5, 7, 6, 8] : pemenang === a ? [0, 3, 1, 4, 2] : [0, 3, 1, 4, 8, 5];
  const s = main(3, urut, a); S.catatRonde(t, s); return t;
};

test("tanding baru: 0-0, ronde 0, pemain 1 membuka", () => {
  assert.deepEqual(S.tandingBaru(), { skor: [0, 0], ronde: 0, mulai: 1 });
});

test("yang kalah ronde jalan duluan; seri = pembuka bergantian", () => {
  const t = S.tandingBaru();
  ronde(t, 1); assert.deepEqual(t, { skor: [1, 0], ronde: 1, mulai: 2 });
  ronde(t, 1); assert.equal(t.mulai, 2);
  ronde(t, 2); assert.equal(t.mulai, 1); assert.deepEqual(t.skor, [2, 1]);
  ronde(t, 0); assert.equal(t.mulai, 2); assert.deepEqual(t.skor, [2, 1]); assert.equal(t.ronde, 4);
});

test("ronde yang belum selesai tidak dicatat", () => {
  const t = S.tandingBaru(); S.catatRonde(t, main(3, [0, 1]));
  assert.deepEqual(t, { skor: [0, 0], ronde: 0, mulai: 1 });
});

test("pertandingan selesai begitu tidak terkejar atau lima ronde habis", () => {
  let t = S.tandingBaru(); ronde(t, 1); ronde(t, 1);
  assert.equal(S.hasilTanding(t), null);
  ronde(t, 1); assert.deepEqual(S.hasilTanding(t), { menang: 1 });          // 3-0
  t = S.tandingBaru(); for (const p of [2, 0, 2, 0]) ronde(t, p);
  assert.deepEqual(S.hasilTanding(t), { menang: 2 });                        // 0-2, sisa 1 ronde: tidak terkejar
  t = S.tandingBaru(); for (const p of [1, 2, 0, 0]) ronde(t, p);
  assert.equal(S.hasilTanding(t), null);                                      // 1-1 setelah 4 ronde
  ronde(t, 0); assert.deepEqual(S.hasilTanding(t), { seri: true });
  t = S.tandingBaru(); for (const p of [1, 2, 1, 2, 2]) ronde(t, p);
  assert.deepEqual(S.hasilTanding(t), { menang: 2 });                        // 2-3
});

test("tandingSah: bentuk dan isi simpanan diperiksa; yang sudah selesai ditolak", () => {
  assert.equal(S.tandingSah({ skor: [1, 1], ronde: 3, mulai: 2 }), true);
  for (const t of [null, {}, { skor: [1], ronde: 1, mulai: 1 }, { skor: [2, 2], ronde: 3, mulai: 1 }, { skor: [-1, 0], ronde: 0, mulai: 1 },
    { skor: [0, 0], ronde: 5, mulai: 1 }, { skor: [3, 0], ronde: 3, mulai: 1 }, { skor: [0, 0], ronde: 0, mulai: 3 }, { skor: [0.5, 0], ronde: 1, mulai: 1 }, { skor: "10", ronde: 1, mulai: 1 }])
    assert.equal(S.tandingSah(t), false, JSON.stringify(t));
});

/* ---------- lawan komputer ---------- */
test("sedang dan sulit: ambil kemenangan, kalau tidak ada tutup ancaman", () => {
  for (const lv of ["sedang", "sulit"]) {
    assert.equal(S.langkahKomputer(main(3, [0, 3, 1, 4]), lv), 2, lv + " menang");
    assert.equal(S.langkahKomputer(main(3, [0, 8, 1]), lv), 2, lv + " menutup");
    assert.equal(S.langkahKomputer(main(4, [0, 4, 1, 5, 2]), lv), 3, lv + " menutup 4x4");
  }
});

test("sedang tanpa ancaman: acak di kotak kosong", () => {
  const s = main(3, [4]);
  assert.equal(S.langkahKomputer(s, "sedang", () => 0), 0);
  assert.equal(S.langkahKomputer(s, "sedang", () => 0.999), 8);
});

test("mudah sering salah: melewatkan ancaman bila undiannya jelek, tapi selalu kotak kosong", () => {
  const s = main(3, [0, 8, 1]); // kotak 2 harus ditutup
  let i = 0; const urut = [0.1, 0.5];            // undian pertama < 0.6 = asal pilih; kedua memilih kotak
  assert.notEqual(S.langkahKomputer(s, "mudah", () => urut[i++]), 2);
  assert.equal(S.langkahKomputer(s, "mudah", () => 0.9), 2); // undian bagus = main seperti sedang
  for (let k = 0; k < 200; k++) assert.equal(s.papan[S.langkahKomputer(s, "mudah")], 0);
});

// Semua cabang langkah manusia dijelajahi; komputer sulit tidak boleh kalah satu kali pun.
function jelajah(s, komputer, acak) {
  if (s.selesai) { assert.ok(!s.selesai.menang || s.selesai.menang.pemain === komputer, "sulit kalah: " + s.langkah.join(",")); return 1; }
  if (s.giliran === komputer) { const i = S.langkahKomputer(s, "sulit", acak); S.taruh(s, i); const n = jelajah(s, komputer, acak); S.urungkan(s, 1); return n; }
  let n = 0;
  for (let i = 0; i < s.papan.length; i++) if (!s.papan[i]) { S.taruh(s, i); n += jelajah(s, komputer, acak); S.urungkan(s, 1); }
  return n;
}
test("sulit 3x3 tidak terkalahkan (semua cabang, jalan pertama maupun kedua)", () => {
  for (const acak of [() => 0, () => 0.999]) {
    assert.ok(jelajah(S.baru(3, 1), 2, acak) > 50);
    assert.ok(jelajah(S.baru(3, 2), 2, acak) > 10);
  }
});

test("sulit menghukum kesalahan: lawan yang asal main di 3x3 pasti pernah kalah", () => {
  let menang = 0, r = 7; const acak = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let g = 0; g < 60; g++) {
    const s = S.baru(3, 1 + (g % 2));
    while (!s.selesai) { const kosong = s.papan.map((v, i) => v ? -1 : i).filter((i) => i >= 0); S.taruh(s, s.giliran === 2 ? S.langkahKomputer(s, "sulit", acak) : kosong[Math.floor(acak() * kosong.length)]); }
    assert.ok(!s.selesai.menang || s.selesai.menang.pemain === 2);
    if (s.selesai.menang) menang++;
  }
  assert.ok(menang > 30, "menang " + menang);
});

test("sulit 4x4: tidak kalah dari lawan acak maupun lawan sedang (120 permainan), tiap langkah di bawah 1 detik", () => {
  let r = 11, lama = 0; const acak = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let g = 0; g < 120; g++) {
    const s = S.baru(4, 1 + (g % 2));
    while (!s.selesai) {
      if (s.giliran === 2) { const t = performance.now(); const i = S.langkahKomputer(s, "sulit", acak); lama = Math.max(lama, performance.now() - t); S.taruh(s, i); }
      else S.taruh(s, S.langkahKomputer(s, g % 4 < 2 ? "sedang" : "mudah", acak));
    }
    assert.ok(!s.selesai.menang || s.selesai.menang.pemain === 2, "kalah: " + s.langkah.join(","));
  }
  assert.ok(lama < 1000, "langkah terlama (biasanya di bawah 150 ms; batas longgar karena laptop uji dipakai bersama) " + lama.toFixed(0) + " ms");
});

test("sulit lawan sulit selalu seri (3x3 dan 4x4)", () => {
  for (const n of [3, 4]) {
    const s = S.baru(n);
    while (!s.selesai) S.taruh(s, S.langkahKomputer(s, "sulit", () => 0.5));
    assert.deepEqual(s.selesai, { seri: true });
  }
});

test("langkahKomputer tidak mengubah papan", () => {
  const s = main(4, [5, 6, 9]); const salinan = JSON.stringify(s);
  for (const lv of ["mudah", "sedang", "sulit"]) S.langkahKomputer(s, lv);
  assert.equal(JSON.stringify(s), salinan);
});
