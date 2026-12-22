// Aturan Pasangan Koi (kolam/pasangan/inti.js): dek, kocok adil, buka kartu, giliran, menang, bintang, ingatan komputer.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const P = createRequire(import.meta.url)("../kolam/pasangan/inti.js");

// RNG bisa diulang untuk uji: rand() -> [0,1)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const hitung = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});
// buka dua kartu; bila salah, tutup lagi (seperti UI sesudah jeda)
function coba(s, a, b) { const r1 = P.balik(s, a), r2 = P.balik(s, b); if (r2.hasil === "salah") P.tutup(s); return [r1, r2]; }
// cari pasangan dari isi kartu (uji boleh mengintip)
function pasanganDari(s) {
  const by = {};
  s.kartu.forEach((k, i) => { if (!k.ambil) (by[k.id] = by[k.id] || []).push(i); });
  return Object.values(by);
}
const bedaPasang = (s) => { const p = pasanganDari(s); return [p[0][0], p[1][0]]; };

test("level: Mudah 6, Sedang 8, Sulit 12 pasang; kolom x baris cocok", () => {
  for (const [lv, n] of [["mudah", 6], ["sedang", 8], ["sulit", 12]]) {
    const L = P.LEVEL[lv];
    assert.equal(L.pasang, n);
    assert.equal(L.kol * L.bar, n * 2);
  }
  assert.ok(P.LEVEL.mudah.intip >= 1500);
});

test("dek: tepat dua kartu tiap koi, jumlah sesuai level", () => {
  for (const lv of ["mudah", "sedang", "sulit"]) {
    const s = P.baru({ level: lv, mode: "sendiri", rand: rng(5) });
    const c = hitung(s.kartu.map((k) => k.id));
    assert.equal(s.kartu.length, P.LEVEL[lv].pasang * 2);
    assert.equal(Object.keys(c).length, P.LEVEL[lv].pasang);
    for (const v of Object.values(c)) assert.equal(v, 2);
    for (const id of Object.keys(c)) assert.ok(P.KOI.some((k) => k.id === id), id);
  }
});

test("kocok: hasilnya permutasi dari masukan", () => {
  const a = Array.from({ length: 24 }, (_, i) => i), b = P.kocok(a.slice(), rng(9));
  assert.deepEqual(b.slice().sort((x, y) => x - y), a);
});

test("kocok: kira-kira merata (tiap angka sama sering di tiap posisi)", () => {
  const n = 6, kali = 60000, rand = rng(1234), tabel = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let t = 0; t < kali; t++) P.kocok([0, 1, 2, 3, 4, 5], rand).forEach((v, pos) => tabel[v][pos]++);
  const harap = kali / n;
  let chi = 0;
  for (const baris of tabel) for (const o of baris) chi += (o - harap) ** 2 / harap;
  // 25 derajat bebas: batas p=0.001 sekitar 52.6
  assert.ok(chi < 52.6, "chi-kuadrat terlalu besar: " + chi.toFixed(1));
  // semua 720 urutan muncul
  const urut = new Set();
  for (let t = 0; t < 20000; t++) urut.add(P.kocok([0, 1, 2, 3, 4, 5], rand).join(""));
  assert.equal(urut.size, 720);
});

test("acakAngka bawaan (crypto) di rentang dan merata", () => {
  const c = new Array(5).fill(0);
  for (let i = 0; i < 20000; i++) { const v = P.acakAngka(5); assert.ok(v >= 0 && v < 5 && Number.isInteger(v)); c[v]++; }
  for (const v of c) assert.ok(Math.abs(v - 4000) < 400, "tidak merata: " + c);
});

test("buka kartu: maksimal dua terbuka, kartu terbuka/terambil ditolak", () => {
  const s = P.baru({ level: "mudah", mode: "sendiri", rand: rng(2) });
  const [a, b] = bedaPasang(s);
  assert.equal(P.balik(s, a).hasil, "satu");
  assert.equal(P.balik(s, a).hasil, "ditolak", "kartu yang sudah terbuka tidak bisa dibuka lagi");
  assert.equal(P.balik(s, b).hasil, "salah");
  assert.equal(s.kunci, true);
  const c = s.kartu.findIndex((k, i) => i !== a && i !== b);
  assert.equal(P.balik(s, c).hasil, "ditolak", "masih terkunci saat dua kartu salah terbuka");
  P.tutup(s);
  assert.equal(s.kunci, false);
  assert.ok(!s.kartu[a].buka && !s.kartu[b].buka);
  assert.equal(P.balik(s, 999).hasil, "ditolak");
  assert.equal(P.balik(s, -1).hasil, "ditolak");
});

test("cocok: pasangan diambil, tidak bisa dibuka lagi, kombo naik; salah memutus kombo", () => {
  const s = P.baru({ level: "mudah", mode: "sendiri", rand: rng(3) });
  const ps = pasanganDari(s);
  const [, r] = coba(s, ps[0][0], ps[0][1]);
  assert.equal(r.hasil, "cocok");
  assert.ok(s.kartu[ps[0][0]].ambil && s.kartu[ps[0][1]].ambil);
  assert.equal(P.balik(s, ps[0][0]).hasil, "ditolak");
  coba(s, ps[1][0], ps[1][1]);
  assert.equal(s.kombo, 2);
  coba(s, ps[2][0], ps[3][0]);
  assert.equal(s.kombo, 0);
  assert.equal(s.komboMaks, 2);
  assert.equal(s.langkah, 3);
});

test("berdua: salah = ganti giliran, cocok = main lagi, skor per pemain", () => {
  const s = P.baru({ level: "mudah", mode: "berdua", rand: rng(4) });
  const ps = pasanganDari(s);
  assert.equal(s.giliran, 0);
  coba(s, ps[0][0], ps[0][1]);
  assert.equal(s.giliran, 0, "cocok: tetap giliran pemain 1");
  coba(s, ps[1][0], ps[2][0]);
  assert.equal(s.giliran, 1, "salah: pindah ke pemain 2");
  coba(s, ps[1][0], ps[1][1]);
  assert.deepEqual(s.skor, [1, 1]);
  assert.equal(s.kartu[ps[1][0]].oleh, 1);
});

test("sendiri: giliran tidak pernah pindah", () => {
  const s = P.baru({ level: "mudah", mode: "sendiri", rand: rng(4) });
  const [a, b] = bedaPasang(s);
  coba(s, a, b);
  assert.equal(s.giliran, 0);
});

test("menang: selesai saat semua pasang diambil; pemenang skor terbanyak; seri", () => {
  const s = P.baru({ level: "mudah", mode: "berdua", rand: rng(6) });
  const ps = pasanganDari(s);
  for (const [a, b] of ps.slice(0, 5)) { assert.equal(s.selesai, false); coba(s, a, b); }
  assert.equal(s.selesai, false);
  coba(s, ps[5][0], ps[5][1]);
  assert.equal(s.selesai, true);
  assert.equal(P.pemenang(s), 0);
  assert.equal(P.balik(s, 0).hasil, "ditolak", "permainan selesai");
  const t = P.baru({ level: "mudah", mode: "berdua", rand: rng(6) });
  t.skor = [3, 3]; assert.equal(P.pemenang(t), -1);
  t.skor = [2, 4]; assert.equal(P.pemenang(t), 1);
});

test("bintang dari jumlah langkah; petunjuk mengurangi satu bintang (minimal 1)", () => {
  // Mudah 6 pasang: <=9 langkah 3 bintang, <=14 dua, selebihnya satu
  assert.equal(P.bintang("mudah", 6, 0), 3);
  assert.equal(P.bintang("mudah", 9, 0), 3);
  assert.equal(P.bintang("mudah", 10, 0), 2);
  assert.equal(P.bintang("mudah", 14, 0), 2);
  assert.equal(P.bintang("mudah", 15, 0), 1);
  assert.equal(P.bintang("sulit", 18, 0), 3);
  assert.equal(P.bintang("sulit", 19, 0), 2);
  assert.equal(P.bintang("mudah", 6, 1), 2);
  assert.equal(P.bintang("mudah", 40, 3), 1);
});

test("petunjuk: memilih pasangan yang sudah pernah terlihat bila ada, dan dihitung", () => {
  const s = P.baru({ level: "sedang", mode: "sendiri", rand: rng(8) });
  const ps = pasanganDari(s);
  coba(s, ps[3][0], ps[4][0]);
  coba(s, ps[3][1], ps[5][0]);
  const h = P.petunjuk(s);
  assert.deepEqual(h.slice().sort((x, y) => x - y), ps[3].slice().sort((x, y) => x - y));
  assert.equal(s.petunjuk, 1);
  const t = P.baru({ level: "mudah", mode: "sendiri", rand: rng(8) });
  const [a, b] = P.petunjuk(t);
  assert.equal(t.kartu[a].id, t.kartu[b].id, "tanpa kartu terlihat: tetap pasangan yang benar");
});

test("waktu habis hanya bila batas waktu dipakai", () => {
  assert.equal(P.waktuHabis({ level: "mudah", batas: true }, P.LEVEL.mudah.waktu), true);
  assert.equal(P.waktuHabis({ level: "mudah", batas: true }, P.LEVEL.mudah.waktu - 1), false);
  assert.equal(P.waktuHabis({ level: "mudah", batas: false }, 9999), false);
});

test("komputer: ingat sempurna (Sulit, peluang 1) langsung mengambil pasangan yang sudah terlihat", () => {
  const s = P.baru({ level: "sulit", mode: "komputer", rand: rng(10) });
  const ps = pasanganDari(s);
  coba(s, ps[0][0], ps[1][0]);          // pemain 1 salah -> giliran komputer
  assert.equal(s.giliran, 1);
  coba(s, ps[2][0], ps[0][1]);          // komputer salah (diatur uji) -> giliran pemain
  coba(s, ps[3][0], ps[4][0]);          // pemain salah -> komputer
  const yakin = () => 0;                // rand selalu 0: selalu ingat
  const a = P.pilihKomputer(s, yakin);
  P.balik(s, a);
  const b = P.pilihKomputer(s, yakin);
  assert.equal(s.kartu[a].id, s.kartu[b].id, "komputer memilih pasangan yang diingatnya");
  assert.equal(P.balik(s, b).hasil, "cocok");
});

test("komputer: kartu kedua cocok dengan kartu pertama bila pernah terlihat", () => {
  const s = P.baru({ level: "sedang", mode: "komputer", rand: rng(12) });
  const ps = pasanganDari(s);
  coba(s, ps[0][0], ps[1][0]);          // pemain salah -> komputer
  P.balik(s, ps[0][1]);                  // komputer membuka pasangan kartu ps[0][0]
  assert.equal(P.pilihKomputer(s, () => 0), ps[0][0]);
});

test("komputer: tidak pernah memilih kartu terbuka/terambil, utamakan kartu yang belum pernah dilihat", () => {
  const s = P.baru({ level: "mudah", mode: "komputer", rand: rng(14) });
  const ps = pasanganDari(s);
  coba(s, ps[0][0], ps[0][1]);
  coba(s, ps[1][0], ps[2][0]);          // giliran komputer
  for (let t = 0; t < 50; t++) {
    const i = P.pilihKomputer(s, rng(t));
    assert.ok(!s.kartu[i].ambil && !s.kartu[i].buka);
  }
  for (const r of [() => 0, () => 0.3, () => 0.0001]) {   // rand kecil: ingat semua (tidak ada pasangan diingat)
    const i = P.pilihKomputer(s, r);
    assert.ok(![ps[1][0], ps[2][0]].includes(i), "kartu yang sudah dilihat bukan pilihan pertama saat tidak ada pasangan diingat");
  }
});

test("komputer: Mudah sering lupa, Sulit jarang lupa", () => {
  function peluangKetemu(lv) {
    let ketemu = 0;
    const rand = rng(77);
    for (let t = 0; t < 1500; t++) {
      const s = P.baru({ level: lv, mode: "komputer", rand });
      const ps = pasanganDari(s);
      coba(s, ps[0][0], ps[1][0]);       // komputer melihat ps[0][0] & ps[1][0]
      P.balik(s, ps[0][1]);              // giliran komputer: kartu pertama pasangan ps[0][0]
      if (P.pilihKomputer(s, rand) === ps[0][0]) ketemu++;
    }
    return ketemu / 1500;
  }
  const m = peluangKetemu("mudah"), h = peluangKetemu("sulit");
  assert.ok(m > 0.35 && m < 0.7, "mudah " + m);
  assert.ok(h > 0.85, "sulit " + h);
});

test("status bisa disimpan sebagai JSON dan dilanjutkan", () => {
  const s = P.baru({ level: "mudah", mode: "berdua", rand: rng(15) });
  const ps = pasanganDari(s);
  coba(s, ps[0][0], ps[0][1]);
  const t = JSON.parse(JSON.stringify(s));
  assert.equal(P.balik(t, ps[0][0]).hasil, "ditolak");
  assert.equal(P.balik(t, ps[1][0]).hasil, "satu");
  assert.equal(P.balik(t, ps[1][1]).hasil, "cocok");
  assert.deepEqual(t.skor, [2, 0]);
});
