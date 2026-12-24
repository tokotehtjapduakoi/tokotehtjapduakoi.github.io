// Aturan Ranjau Kolam (kolam/ranjau-kolam/inti.js). Jalankan: node --test _uji/test_ranjau-kolam_inti.mjs
// API: CONFIG, baru(tingkat, benih), buka(s,i), tandai(s,i), bukaSekitar(s,i), sisaKail(s), petunjuk(s),
// ulang(s), simpanan(s), dariSimpanan(d), tetangga(k,b,i).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const I = createRequire(import.meta.url)("../kolam/ranjau-kolam/inti.js");
const T = I.CONFIG.tingkat;
const jumlah = (a) => a.reduce((x, y) => x + y, 0);
// papan buatan tangan: kail di daftar indeks, ketukan pertama dianggap sudah terjadi
function buatan(k, b, kail, awal) {
  const s = I.baru("mudah", 1); s.k = k; s.b = b; s.n = kail.length;
  I._pasang(s, kail, awal); return s;
}

test("hadiah mati dan tiga tingkat muat di lebar 320", () => {
  assert.equal(I.CONFIG.hadiah, false);
  assert.deepEqual([T.mudah, T.sedang, T.sulit].map((t) => [t.k, t.b, t.n]), [[8, 8, 8], [9, 11, 16], [10, 14, 28]]);
});

test("papan baru: belum ada kail sebelum ketukan pertama", () => {
  const s = I.baru("sedang", 7);
  assert.equal(s.kail, null); assert.equal(s.awal, -1); assert.equal(I.sisaKail(s), 16);
  assert.equal(I.tandai(s, 3).ok, false, "menandai sebelum ketukan pertama ditolak");
});

test("ketukan pertama selalu aman dan membuka wilayah, di semua tingkat dan banyak benih", () => {
  for (const t of Object.keys(T)) for (let benih = 1; benih <= 150; benih++) {
    const s = I.baru(t, benih * 7919), n = s.k * s.b, awal = (benih * 31) % n;
    const h = I.buka(s, awal);
    assert.equal(h.ok, true); assert.equal(h.kalah, false);
    assert.equal(jumlah(s.kail), T[t].n, "jumlah kail pas");
    assert.equal(s.kail[awal], 0);
    for (const j of I.tetangga(s.k, s.b, awal)) assert.equal(s.kail[j], 0, "sekeliling ketukan pertama bebas kail");
    assert.ok(h.terbuka.length >= 4, "wilayah terbuka, bukan satu petak");
    assert.equal(h.terbuka[0].i, awal); assert.equal(h.terbuka[0].jarak, 0);
  }
});

test("kail ditentukan benih + ketukan pertama (bisa dihitung ulang)", () => {
  const a = I.baru("sulit", 12345), b = I.baru("sulit", 12345), c = I.baru("sulit", 12346);
  I.buka(a, 40); I.buka(b, 40); I.buka(c, 40);
  assert.deepEqual(a.kail, b.kail); assert.notDeepEqual(a.kail, c.kail);
});

test("angka = jumlah kail di delapan petak sekeliling; nol membuka sekitarnya berantai dengan jarak", () => {
  // 4x4, kail di pojok kanan bawah (15). Ketuk 0: semua kecuali 15 terbuka.
  const s = buatan(4, 4, [15], 0);
  const h = I.buka(s, 0);
  assert.equal(h.terbuka.length, 15); assert.equal(h.menang, true); assert.equal(s.selesai, "menang");
  assert.equal(s.angka[10], 1); assert.equal(s.angka[11], 1); assert.equal(s.angka[14], 1); assert.equal(s.angka[0], 0);
  const jarak = Object.fromEntries(h.terbuka.map((x) => [x.i, x.jarak]));
  assert.equal(jarak[5], 1); assert.equal(jarak[10], 2); assert.ok(jarak[3] === 3);
});

test("kena kail = kalah; sesudah itu tidak bisa membuka lagi", () => {
  const s = buatan(4, 4, [5, 15], 0);
  I.buka(s, 0);
  const h = I.buka(s, 5);
  assert.equal(h.kalah, true); assert.equal(s.selesai, "kalah"); assert.equal(s.kena, 5);
  assert.equal(I.buka(s, 3).ok, false);
});

test("pelampung: pasang, lepas, menahan buka, dan mengurangi hitungan kail", () => {
  const s = buatan(4, 4, [5, 15], 0);
  I.buka(s, 0);
  assert.equal(I.sisaKail(s), 2);
  assert.deepEqual(I.tandai(s, 5), { ok: true, tanda: true }); assert.equal(I.sisaKail(s), 1);
  assert.equal(I.buka(s, 5).ok, false, "petak berpelampung tidak bisa dibuka");
  assert.deepEqual(I.tandai(s, 5), { ok: true, tanda: false });
  assert.equal(I.tandai(s, 0).ok, false, "petak terbuka tidak bisa ditandai");
});

test("ketuk angka: pelampung pas = buka sekeliling; belum pas = ditolak; pelampung keliru = kena kail", () => {
  // 3x3, kail di 0 dan 2. Buka 7 (baris bawah): angka 4 = 2.
  let s = buatan(3, 3, [0, 2], 7);
  I.buka(s, 7);
  assert.equal(s.angka[4], 2); assert.equal(s.buka[1], 0);
  assert.equal(I.bukaSekitar(s, 4).ok, false, "pelampung belum pas");
  I.tandai(s, 0); I.tandai(s, 2);
  const h = I.bukaSekitar(s, 4);
  assert.equal(h.ok, true); assert.deepEqual(h.terbuka.map((x) => x.i), [1]); assert.equal(h.menang, true);
  s = buatan(3, 3, [0, 2], 7); I.buka(s, 7); I.tandai(s, 0); I.tandai(s, 1); // 1 keliru, kail 2 terbuka
  const k = I.bukaSekitar(s, 4);
  assert.equal(k.kalah, true); assert.equal(s.kena, 2);
});

test("petunjuk sebelum ketukan pertama: pasti aman", () => {
  const h = I.petunjuk(I.baru("mudah", 3));
  assert.equal(h.pasti, true); assert.ok(h.i >= 0 && h.i < 64);
});

test("papan dengan satu kail di pojok: satu ketukan di pojok seberang langsung menang", () => {
  const s = buatan(3, 3, [0], 8);
  I.buka(s, 8);
  assert.equal(s.selesai, "menang");
});

test("petunjuk 'pasti' tidak pernah menunjuk kail; mengikuti petunjuk sering sampai menang", () => {
  let menang = 0, pasti = 0, tebak = 0;
  for (let benih = 1; benih <= 120; benih++) {
    const t = ["mudah", "sedang", "sulit"][benih % 3], s = I.baru(t, benih * 104729);
    I.buka(s, Math.floor(s.k * s.b / 2));
    for (let aman = 0; !s.selesai && aman < 400; aman++) {
      const h = I.petunjuk(s);
      assert.ok(h.i >= 0 && !s.buka[h.i], "petunjuk menunjuk petak tertutup");
      if (h.pasti) { pasti++; assert.equal(s.kail[h.i], 0, "petunjuk pasti menunjuk kail (benih " + benih + ")"); } else tebak++;
      if (s.tanda[h.i]) I.tandai(s, h.i);
      I.buka(s, h.i);
    }
    assert.ok(s.selesai, "permainan berakhir");
    if (s.selesai === "menang") menang++;
  }
  assert.ok(pasti > tebak * 5, "kebanyakan petunjuk pasti: " + pasti + " vs tebak " + tebak);
  assert.ok(menang >= 60, "menang " + menang + " dari 120");
});

test("petunjuk mengabaikan pelampung keliru pemain dan memberi tahu bila petak aman itu berpelampung", () => {
  const s = buatan(3, 3, [0, 2], 7);
  I.buka(s, 7); // terbuka 3..8; tertutup 0,1,2; angka 3=1, 4=2, 5=1 -> 0 dan 2 kail, 1 aman
  I.tandai(s, 1);
  const h = I.petunjuk(s);
  assert.deepEqual([h.i, h.pasti, h.berpelampung], [1, true, true]);
});

test("simpanan: tanpa posisi kail mentah, pulih sama persis", () => {
  const s = I.baru("sedang", 999);
  I.buka(s, 50); const kail = s.kail.indexOf(1); I.tandai(s, kail); s.detik = 77; s.petunjuk = 2;
  const d = JSON.parse(JSON.stringify(I.simpanan(s)));
  assert.equal("kail" in d, false); assert.equal(JSON.stringify(d).includes('"angka"'), false);
  assert.deepEqual([d.k, d.b, d.benih, d.awal], [9, 11, 999, 50]);
  const p = I.dariSimpanan(d);
  assert.deepEqual(p.kail, s.kail); assert.deepEqual(p.buka, s.buka); assert.deepEqual(p.tanda, s.tanda);
  assert.deepEqual([p.detik, p.petunjuk, p.ulang, p.selesai], [77, 2, false, null]);
  const q = I.dariSimpanan(I.simpanan(I.baru("mudah", 5)));
  assert.equal(q.awal, -1); assert.equal(q.kail, null);
});

test("simpanan rusak ditolak", () => {
  const s = I.baru("mudah", 42); I.buka(s, 0);
  const baik = () => JSON.parse(JSON.stringify(I.simpanan(s)));
  const kail = s.kail.indexOf(1), tutup = s.buka.indexOf(0);
  const rusak = [null, 5, "x", [], {}, { ...baik(), v: 2 }, { ...baik(), tingkat: "dewa" }, { ...baik(), tingkat: "__proto__" }, { ...baik(), k: 99 },
    { ...baik(), benih: -1 }, { ...baik(), benih: 1.5 }, { ...baik(), benih: "1" }, { ...baik(), awal: 64 }, { ...baik(), awal: 1.2 },
    { ...baik(), buka: "semua" }, { ...baik(), buka: [0, 0] }, { ...baik(), buka: [999] }, { ...baik(), buka: baik().buka.concat([kail]) },
    { ...baik(), buka: baik().buka.slice(1) }, { ...baik(), buka: [] }, { ...baik(), tanda: [0] }, { ...baik(), tanda: [tutup, tutup] }, { ...baik(), tanda: ["<img>"] },
    { ...baik(), detik: -1 }, { ...baik(), detik: "9" }, { ...baik(), petunjuk: 1e9 }, { ...baik(), ulang: "ya" },
    { ...baik(), awal: -1 }, { ...I.simpanan(I.baru("mudah", 5)), buka: [3] }];
  rusak.forEach((d, x) => assert.equal(I.dariSimpanan(d), null, "rusak ke-" + x));
  assert.ok(I.dariSimpanan(baik()));
  // petak nol yang tetangganya belum terbuka = bukan keadaan yang mungkin
  const nol = s.angka.findIndex((v, i) => v === 0 && s.buka[i] && !s.kail[i]);
  const t = I.tetangga(s.k, s.b, nol)[0];
  assert.equal(I.dariSimpanan({ ...baik(), buka: baik().buka.filter((i) => i !== t) }), null);
});

test("coba lagi papan ini: kail sama, wilayah awal terbuka lagi, ditandai ulang (tanpa Skor Juara)", () => {
  const s = I.baru("mudah", 2024); I.buka(s, 27);
  const kail = s.kail.slice(), k = kail.indexOf(1);
  I.buka(s, k); assert.equal(s.selesai, "kalah");
  const u = I.ulang(s);
  assert.deepEqual(u.kail, kail); assert.equal(u.ulang, true); assert.equal(u.selesai, null); assert.equal(u.buka[27], 1); assert.equal(u.detik, 0);
  assert.equal(I.dariSimpanan(I.simpanan(u)).ulang, true);
});

test("menang = semua petak air terbuka; pelampung tidak wajib", () => {
  const s = I.baru("mudah", 77); I.buka(s, 0);
  for (let i = 0; i < 64 && !s.selesai; i++) if (!s.kail[i] && !s.buka[i]) I.buka(s, i);
  assert.equal(s.selesai, "menang"); assert.equal(I.tertutup(s), 8);
});
