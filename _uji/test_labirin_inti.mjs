// Aturan Labirin Lampion (kolam/labirin/inti.js). Jalankan: node --test _uji/test_labirin_inti.mjs
// API: TINGKAT, buat(kol,bar,benih)->{kol,bar,buka[]}, baru(tingkat,benih)->s, geser(s,arah)->{ok,jalur,ambil,sampai},
// petunjuk(s)->[sel], jalan(m,dari,ke)->[sel], bintang(s), simpanan(s), dariSimpanan(d)->s|null, CONFIG.hadiah.
// Arah: 1 atas, 2 kanan, 4 bawah, 8 kiri (bit di buka[i]).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const L = createRequire(import.meta.url)("../kolam/labirin/inti.js");
const D = { 1: [0, -1], 2: [1, 0], 4: [0, 1], 8: [-1, 0] }, BALIK = { 1: 4, 2: 8, 4: 1, 8: 2 };
const TINGKAT = ["mudah", "sedang", "sulit"];

// BFS milik uji sendiri (tidak memakai kode inti) supaya bukti terhubung tidak bergantung pada yang diuji.
function jangkau(m) {
  const lihat = new Set([0]), antre = [0];
  while (antre.length) {
    const i = antre.pop(), x = i % m.kol, y = Math.floor(i / m.kol);
    for (const a of [1, 2, 4, 8]) {
      if (!(m.buka[i] & a)) continue;
      const nx = x + D[a][0], ny = y + D[a][1];
      assert.ok(nx >= 0 && ny >= 0 && nx < m.kol && ny < m.bar, "pintu keluar papan di sel " + i);
      const j = ny * m.kol + nx;
      assert.ok(m.buka[j] & BALIK[a], "pintu satu arah antara " + i + " dan " + j);
      if (!lihat.has(j)) { lihat.add(j); antre.push(j); }
    }
  }
  return lihat.size;
}
const pintu = (m) => m.buka.reduce((n, b) => n + [1, 2, 4, 8].filter((a) => b & a).length, 0) / 2;

test("hadiah mati", () => assert.equal(L.CONFIG.hadiah, false));

test("ukuran tiap tingkat: 8x10, 11x14, 14x18", () => {
  assert.deepEqual(TINGKAT.map((t) => [L.TINGKAT[t].kol, L.TINGKAT[t].bar]), [[8, 10], [11, 14], [14, 18]]);
});

test("semua petak terhubung dan tepat satu jalan (pohon), 150 benih per tingkat", () => {
  for (const t of TINGKAT) for (let b = 0; b < 150; b++) {
    const { kol, bar } = L.TINGKAT[t], m = L.buat(kol, bar, b * 7919 + 1);
    assert.equal(m.buka.length, kol * bar);
    assert.equal(jangkau(m), kol * bar, t + " benih " + b + ": ada petak terputus");
    assert.equal(pintu(m), kol * bar - 1, t + " benih " + b + ": ada putaran, jalan tidak tunggal");
  }
});

test("benih sama = labirin sama, benih beda = labirin beda", () => {
  assert.deepEqual(L.buat(11, 14, 42).buka, L.buat(11, 14, 42).buka);
  assert.notDeepEqual(L.buat(11, 14, 42).buka, L.buat(11, 14, 43).buka);
});

test("mulai di pojok kiri atas, cup teh di pojok kanan bawah", () => {
  const s = L.baru("mudah", 5);
  assert.equal(s.pos, 0); assert.equal(s.tujuan, 79); assert.equal(s.langkah, 0); assert.equal(s.selesai, false);
});

test("mudah tanpa lampion; sedang dan sulit punya 3 lampion di jalan buntu yang berbeda", () => {
  assert.deepEqual(L.baru("mudah", 9).lampion, []);
  for (const t of ["sedang", "sulit"]) for (let b = 1; b <= 150; b++) {
    const s = L.baru(t, b * 104729);
    assert.equal(new Set(s.lampion).size, 3, t + " benih " + b);
    for (const i of s.lampion) {
      assert.ok(i !== 0 && i !== s.tujuan);
      assert.equal([1, 2, 4, 8].filter((a) => s.buka[i] & a).length, 1, "lampion harus di jalan buntu");
      assert.ok(!L.jalan(s, 0, i).includes(s.tujuan), t + " benih " + b + ": lampion di balik cup teh tidak bisa diambil");
    }
  }
});

test("geser ke tembok ditolak dan tidak menghitung langkah", () => {
  const s = L.baru("mudah", 3);
  const h = L.geser(s, 1); // di atas baris pertama selalu tembok
  assert.equal(h.ok, false); assert.equal(s.langkah, 0); assert.equal(s.pos, 0);
});

test("geser meluncur lurus lalu berhenti di simpang, belokan, lampion, atau tujuan", () => {
  for (let b = 1; b <= 60; b++) {
    const s = L.baru("sedang", b);
    for (const a of [1, 2, 4, 8]) {
      const t = L.baru("sedang", b), h = L.geser(t, a);
      if (!h.ok) continue;
      assert.equal(t.langkah, h.jalur.length); assert.equal(t.pos, h.jalur[h.jalur.length - 1]);
      h.jalur.forEach((i, k) => { // tiap petak bertetangga lurus dengan petak sebelumnya
        const dari = k ? h.jalur[k - 1] : 0;
        assert.ok(s.buka[dari] & a); assert.equal(i, dari + D[a][0] + D[a][1] * s.kol);
      });
      h.jalur.slice(0, -1).forEach((i) => { // petak yang dilewati: lorong lurus tanpa cabang, tanpa lampion
        assert.equal(s.buka[i], a | BALIK[a]); assert.ok(!s.lampion.includes(i));
      });
    }
  }
});

test("mengikuti jalan sampai cup: selesai, dan geser sesudah selesai ditolak", () => {
  const s = L.baru("mudah", 77);
  let aman = 0, sampai = false;
  while (!s.selesai && aman++ < 500) {
    const j = L.jalan(s, s.pos, s.tujuan), dx = j[0] - s.pos;
    const a = dx === 1 ? 2 : dx === -1 ? 8 : dx > 0 ? 4 : 1;
    sampai = L.geser(s, a).sampai;
  }
  assert.equal(s.selesai, true); assert.equal(sampai, true); assert.equal(s.pos, s.tujuan);
  assert.equal(L.geser(s, 8).ok, false);
});

test("jalan terpendek: bersambung dari asal sampai tujuan, tanpa petak ganda", () => {
  const s = L.baru("sulit", 11), j = L.jalan(s, 0, s.tujuan);
  assert.equal(j[j.length - 1], s.tujuan); assert.equal(new Set(j).size, j.length);
  let dari = 0;
  for (const i of j) { const a = [1, 2, 4, 8].find((x) => dari + D[x][0] + D[x][1] * s.kol === i && (s.buka[dari] & x)); assert.ok(a, "putus di " + i); dari = i; }
});

test("petunjuk: paling banyak 6 petak ke arah cup, dan dicatat", () => {
  const s = L.baru("sedang", 8), p = L.petunjuk(s);
  assert.deepEqual(p, L.jalan(s, 0, s.tujuan).slice(0, 6)); assert.equal(p.length, 6); assert.equal(s.petunjuk, 1);
});

test("mengambil lampion: sekali saja, lalu bintang ikut jumlah lampion", () => {
  const s = L.baru("sedang", 21), lamp = s.lampion[0];
  let ambil = -1, aman = 0;
  while (s.pos !== lamp && aman++ < 500) {
    const j = L.jalan(s, s.pos, lamp), dx = j[0] - s.pos;
    ambil = L.geser(s, dx === 1 ? 2 : dx === -1 ? 8 : dx > 0 ? 4 : 1).ambil;
  }
  assert.equal(ambil, 0); assert.deepEqual(s.ambil, [1, 0, 0]);
  const keluar = [1, 2, 4, 8].find((a) => s.buka[lamp] & a);
  L.geser(s, keluar); L.geser(s, BALIK[keluar]);
  assert.deepEqual(s.ambil, [1, 0, 0]);
});

test("bintang: mudah 3; sedang/sulit = lampion (paling sedikit 1); petunjuk mengurangi 1 sekali saja", () => {
  const m = L.baru("mudah", 1); assert.equal(L.bintang(m), 3);
  L.petunjuk(m); L.petunjuk(m); assert.equal(L.bintang(m), 2);
  const s = L.baru("sulit", 1); assert.equal(L.bintang(s), 1);
  s.ambil = [1, 1, 0]; assert.equal(L.bintang(s), 2);
  s.ambil = [1, 1, 1]; assert.equal(L.bintang(s), 3);
  L.petunjuk(s); assert.equal(L.bintang(s), 2);
  s.ambil = [0, 0, 0]; assert.equal(L.bintang(s), 1);
});

test("simpanan bolak-balik: posisi, langkah, waktu, lampion, petunjuk kembali sama", () => {
  const s = L.baru("sedang", 99);
  for (const a of [4, 2, 4, 2, 1, 8]) L.geser(s, a);
  s.detik = 37; L.petunjuk(s);
  const t = L.dariSimpanan(JSON.parse(JSON.stringify(L.simpanan(s))));
  for (const k of ["tingkat", "benih", "pos", "langkah", "detik", "petunjuk", "ambil", "lampion", "buka"]) assert.deepEqual(t[k], s[k], k);
});

test("simpanan rusak atau diubah: ditolak", () => {
  const baik = () => { const s = L.baru("sedang", 99); L.geser(s, 4); L.geser(s, 2); return L.simpanan(s); };
  assert.ok(L.dariSimpanan(baik()));
  const rusak = [null, 7, "x", [], {}, { ...baik(), v: 2 }, { ...baik(), tingkat: "dewa" }, { ...baik(), tingkat: "__proto__" }, { ...baik(), benih: -1 }, { ...baik(), benih: 1.5 },
    { ...baik(), benih: "<img>" }, { ...baik(), pos: 9999 }, { ...baik(), pos: -1 }, { ...baik(), pos: 1.2 }, { ...baik(), langkah: -3 }, { ...baik(), langkah: 1e9 },
    { ...baik(), detik: "lama" }, { ...baik(), detik: -1 }, { ...baik(), ambil: [1, 1] }, { ...baik(), ambil: [2, 0, 0] }, { ...baik(), ambil: "111" }, { ...baik(), petunjuk: -1 }];
  rusak.forEach((d, i) => assert.equal(L.dariSimpanan(d), null, "contoh rusak ke-" + i));
  // langkah lebih sedikit daripada jarak ke posisi itu: mustahil
  const s = L.baru("sedang", 99), jauh = L.jalan(s, 0, s.tujuan);
  assert.equal(L.dariSimpanan({ ...baik(), pos: jauh[jauh.length - 2], langkah: 2 }), null);
  // sudah di cup = permainan selesai, tidak dilanjutkan
  assert.equal(L.dariSimpanan({ ...baik(), pos: s.tujuan, langkah: 9999 }), null);
  // mengaku memegang lampion padahal langkahnya tidak cukup untuk sampai ke sana
  assert.equal(L.dariSimpanan({ ...baik(), ambil: [1, 1, 1] }), null);
  // tingkat mudah tidak punya lampion
  const m = L.simpanan(L.baru("mudah", 4)); assert.equal(L.dariSimpanan({ ...m, ambil: [1, 0, 0] }), null);
});
