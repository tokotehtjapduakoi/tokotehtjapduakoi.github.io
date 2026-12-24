// Aturan & lawan komputer Juragan Mahakam (kolam/juragan-mahakam/inti.js). Jalankan: node --test _uji/test_juragan-mahakam_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const J = createRequire(import.meta.url)("../kolam/juragan-mahakam/inti.js");
const C = J.CONFIG;

// Keadaan buatan: giliran pemain 0, fase tertentu, isi lain ditimpa.
function siap(ubah, n = 3) {
  const s = J.mulai(7, n, 6);
  s.awal = 0; s.giliran = 0;
  s.pemain.forEach((p) => { p.keping = 200; p.pos = 0; });
  if (ubah) ubah(s);
  return s;
}
// pemain 0 mendarat di perhentian t memakai dadu pertama
function mendarat(t, ubah, n) {
  return J.jalankan(siap((s) => { s.pemain[0].pos = (t + 24 - 2) % 24; s.fase = "pilih"; s.dadu = [2, 5]; if (ubah) ubah(s); }, n), J.L.DADU_A);
}
const usahaDi = (k) => J.TEMPAT.map((t, i) => (t.jenis === "usaha" && t.kawasan === k ? i : -1)).filter((i) => i >= 0);
const jenisEv = (h) => h.ev.map((e) => e.jenis);
function tamatkan(s, tingkat = "sedang") { let k = 0; while (!s.tamat) { assert.ok(k++ < 3000, "tidak selesai"); s = J.jalankan(s, J.pikir(s, tingkat)).s; } return s; }

test("papan: 24 perhentian, 4 kawasan berisi 3 usaha, 2 dermaga, 1 kabar; nama tidak kembar", () => {
  assert.equal(J.TEMPAT.length, 24); assert.equal(J.KAWASAN.length, 4);
  for (let k = 0; k < 4; k++) {
    const j = J.TEMPAT.filter((t) => t.kawasan === k).map((t) => t.jenis);
    assert.deepEqual([j.filter((x) => x === "usaha").length, j.filter((x) => x === "dermaga").length, j.filter((x) => x === "kabar").length], [3, 2, 1]);
  }
  assert.equal(new Set(J.TEMPAT.filter((t) => t.jenis !== "kabar").map((t) => t.nama)).size, 20);
});

test("mulai: benih sama = permainan sama; tiap juragan berangkat dari kawasan berbeda; juragan pertama diacak", () => {
  assert.deepEqual(J.mulai(5, 4, 6), J.mulai(5, 4, 6));
  const s = J.mulai(5, 4, 6); assert.equal(new Set(s.pemain.map((p) => J.TEMPAT[p.pos].kawasan)).size, 4);
  const awal = new Set(); for (let b = 0; b < 60; b++) awal.add(J.mulai(b, 4, 6).giliran);
  assert.equal(awal.size, 4);
  assert.throws(() => J.mulai(1, 5, 6)); assert.throws(() => J.mulai(1, 2, 7));
});

test("harga kawasan: tidak ada kawasan yang mencari hasilnya sendiri, dan keempat muatan selalu ada yang mencari", () => {
  for (let b = 0; b < 200; b++) {
    const c = J.mulai(b, 3, 6).cari;
    assert.deepEqual(c.map((x) => x.barang).sort(), [0, 1, 2, 3]);
    c.forEach((x, k) => { assert.notEqual(x.barang, J.KAWASAN[k].hasil); assert.ok(x.harga > C.beli && x.harga <= C.cariMaks); });
  }
  assert.ok(C.biasa < C.beli, "jual di tempat asal harus rugi");
});

test("lempar: angka dadu dari benih, langkah 1..36, lalu pilih dadu", () => {
  const s = siap(), l = J.lemparan(s), h = J.jalankan(s, l);
  assert.ok(l >= 1 && l <= 36); assert.equal(h.s.fase, "pilih"); assert.equal((h.s.dadu[0] - 1) * 6 + h.s.dadu[1], l);
  assert.equal(s.fase, "lempar", "keadaan lama tidak berubah");
  assert.throws(() => J.jalankan(h.s, l)); assert.throws(() => J.jalankan(s, 37)); assert.throws(() => J.jalankan(s, 1.5));
});

test("arus: dadu pertama, dadu kedua, atau jumlahnya; dadu kembar hanya dua pilihan", () => {
  const s = siap((x) => { x.fase = "pilih"; x.dadu = [2, 5]; });
  assert.deepEqual(J.sah(s), [J.L.DADU_A, J.L.DADU_B, J.L.JUMLAH]);
  assert.deepEqual([J.L.DADU_A, J.L.DADU_B, J.L.JUMLAH].map((l) => J.jalankan(s, l).ev[0].ke), [2, 5, 7]);
  s.dadu = [3, 3]; assert.deepEqual(J.sah(s), [J.L.DADU_A, J.L.JUMLAH]);
  s.dadu = [4, 2]; s.pemain[0].kabut = true; assert.deepEqual(J.sah(s), [J.L.DADU_B], "kabut: hanya dadu kecil");
});

test("membuka lapak lalu menaikkannya dua tingkat", () => {
  const t = usahaDi(0)[0], h = mendarat(t); assert.equal(h.s.fase, "usaha");
  assert.deepEqual(J.sah(h.s), [J.L.LEWAT, J.L.BUKA]);
  let s = J.jalankan(h.s, J.L.BUKA).s;
  assert.deepEqual(s.lapak[t], { p: 0, t: 1, g: false }); assert.equal(s.pemain[0].keping, 200 - J.harga(t, 1)); assert.equal(s.giliran, 1);
  for (const naik of [2, 3]) {
    const b = mendarat(t, (x) => { x.lapak[t] = { p: 0, t: naik - 1, g: false }; }); assert.deepEqual(J.sah(b.s), [J.L.LEWAT, J.L.NAIK]);
    assert.equal(J.jalankan(b.s, J.L.NAIK).s.lapak[t].t, naik);
  }
  assert.equal(mendarat(t, (x) => { x.lapak[t] = { p: 0, t: 3, g: false }; }).s.giliran, 1, "sudah paling besar: giliran langsung lanjut");
});

test("keping tidak cukup: tidak ditawari membuka, giliran lanjut", () => {
  const t = usahaDi(1)[0], h = mendarat(t, (x) => { x.pemain[0].keping = 5; });
  assert.equal(h.s.giliran, 1); assert.equal(h.s.lapak[t], null); assert.ok(jenisEv(h).includes("belum-cukup"));
});

test("jajan: pindah dari yang mampir ke pemilik; kawasan ramai menaikkan jajan", () => {
  const [a, b, c] = usahaDi(2), satu = (x) => { x.lapak[a] = { p: 1, t: 2, g: false }; };
  const h = mendarat(a, satu), j = J.jajan(h.s, a);
  assert.equal(h.s.pemain[0].keping, 200 - j); assert.equal(h.s.pemain[1].keping, 200 + j);
  const r = siap((x) => { satu(x); x.lapak[b] = { p: 1, t: 1, g: false }; x.lapak[c] = { p: 1, t: 1, g: false }; });
  assert.ok(J.ramai(r, 2)); assert.equal(J.jajan(r, a), Math.round(j * C.ramai));
  r.lapak[c].g = true; assert.ok(!J.ramai(r, 2)); assert.equal(J.jajan(r, c), 0, "lapak digadaikan tidak menerima jajan");
});

test("ambil alih: gerobak orang boleh diambil alih, uangnya untuk pemilik lama; kedai aman", () => {
  const t = usahaDi(0)[0], isi = (x) => (s) => { s.lapak[t] = { p: 1, t: x, g: false }; }, h = mendarat(t, isi(1)), j = J.jajan(siap(isi(1)), t);
  assert.equal(h.s.fase, "tawar"); assert.deepEqual(J.sah(h.s), [J.L.LEWAT, J.L.AMBIL]);
  const a = J.jalankan(h.s, J.L.AMBIL).s, b = J.hargaAmbil(t); assert.deepEqual(a.lapak[t], { p: 0, t: 1, g: false });
  assert.equal(a.pemain[0].keping, 200 - j - b); assert.equal(a.pemain[1].keping, 200 + j + b); assert.equal(a.giliran, 1);
  assert.equal(mendarat(t, isi(2)).s.giliran, 1, "kedai tidak bisa diambil alih");
});

test("kejadian menyala saat lapak ketiga membuat kawasan ramai", () => {
  const [a, b, c] = usahaDi(3), h = mendarat(c, (x) => { x.lapak[a] = { p: 0, t: 1, g: false }; x.lapak[b] = { p: 0, t: 1, g: false }; });
  assert.ok(jenisEv(J.jalankan(h.s, J.L.BUKA)).includes("ramai"));
});

const dermagaDi = (k) => J.TEMPAT.findIndex((t) => t.jenis === "dermaga" && t.kawasan === k);
test("dermaga: beli sampai 3 muatan, jual barang yang dicari dengan harga kawasan", () => {
  const h = mendarat(dermagaDi(0)); assert.equal(h.s.fase, "dermaga");
  const b = J.jalankan(h.s, J.L.BELI + 3); assert.deepEqual(b.s.pemain[0].muatan, [3, 0, 0, 0]); assert.equal(b.s.pemain[0].keping, 200 - 3 * C.beli);
  assert.equal(b.s.giliran, 1, "perahu penuh dan tidak ada yang lain: giliran lanjut");
  assert.throws(() => J.jalankan(h.s, J.L.BELI + 4));
  const k = [1, 2, 3].find((x) => h.s.cari[x].barang === 0);
  const m = mendarat(dermagaDi(k), (x) => { x.pemain[0].muatan = [2, 0, 0, 0]; }), harga = m.s.cari[k].harga;
  assert.equal(J.hargaJual(m.s, k, 0), harga);
  const u = J.jalankan(m.s, J.L.JUAL + 0); assert.equal(u.s.pemain[0].keping, 200 + 2 * harga); assert.equal(u.s.pemain[0].muatan[0], 0);
  assert.equal(u.s.fase, "dermaga", "sesudah menjual masih boleh membeli");
  assert.equal(J.jalankan(u.s, J.L.LEWAT).s.giliran, 1);
});

test("kurang keping: gadai lapak atau utang sekali ke Kas Kampung, tidak ada yang tersingkir", () => {
  const [a, b] = usahaDi(1), milik = usahaDi(0)[0];
  const h = mendarat(a, (x) => { x.pemain[0].keping = 3; x.lapak[a] = { p: 1, t: 3, g: false }; x.lapak[milik] = { p: 0, t: 1, g: false }; });
  assert.equal(h.s.fase, "kurang"); assert.equal(h.s.giliran, 0); assert.deepEqual(J.sah(h.s), [J.L.GADAI + milik, J.L.UTANG]);
  const u = J.jalankan(h.s, J.L.UTANG); assert.equal(u.s.pemain[0].utang, C.utangBalik);
  const g = J.jalankan(h.s, J.L.GADAI + milik); assert.equal(g.s.lapak[milik].g, true);
  // tidak punya apa-apa lagi: bayar seadanya, sisanya diikhlaskan, permainan lanjut
  const x = mendarat(a, (y) => { y.pemain[0].keping = 3; y.pemain[0].pernahUtang = true; y.lapak[a] = { p: 1, t: 3, g: false }; });
  assert.equal(x.s.pemain[0].keping, 0); assert.equal(x.s.pemain[1].keping, 203); assert.equal(x.s.giliran, 1); assert.ok(jenisEv(x).includes("ikhlas"));
  assert.ok(b);
});

test("menebus gadai saat singgah di lapak sendiri", () => {
  const t = usahaDi(0)[1], h = mendarat(t, (x) => { x.lapak[t] = { p: 0, t: 2, g: true }; });
  assert.deepEqual(J.sah(h.s), [J.L.LEWAT, J.L.TEBUS]); const s = J.jalankan(h.s, J.L.TEBUS).s;
  assert.equal(s.lapak[t].g, false); assert.equal(s.pemain[0].keping, 200 - J.tebusan(h.s, t));
});

test("Kabar Sungai: minimal 14 kabar, semuanya berjalan tanpa macet dan keping tidak pernah minus", () => {
  assert.ok(J.KABAR.length >= 14); const muncul = new Set(), t = J.TEMPAT.findIndex((x) => x.jenis === "kabar");
  for (let b = 0; b < 600; b++) {
    const h = mendarat(t, (s) => { s.acak = b * 7919; s.pemain[0].keping = b % 3 ? 90 : 2; if (b % 2) { s.lapak[usahaDi(0)[0]] = { p: 0, t: 1, g: false }; s.lapak[usahaDi(2)[0]] = { p: 1, t: 3, g: false }; } });
    h.ev.filter((e) => e.jenis === "kabar").forEach((e) => muncul.add(e.no)); h.s.pemain.forEach((p) => assert.ok(p.keping >= 0 && Number.isInteger(p.keping)));
  }
  assert.equal(muncul.size, J.KABAR.length);
});

test("kabar kawasan berlaku sampai putaran berganti", () => {
  const t = usahaDi(3)[0], s = siap((x) => { x.lapak[t] = { p: 1, t: 1, g: false }; }), biasa = J.jajan(s, t);
  s.efek = [{ jenis: "ramai-tamu", kawasan: 3 }]; assert.equal(J.jajan(s, t), biasa * 2);
  s.efek = [{ jenis: "tutup", kawasan: 3 }]; assert.equal(J.jajan(s, t), 0);
  s.urut = s.n * s.per - 1; s.fase = "kabar-uji"; const h = J.uji.akhirGiliran(s); assert.deepEqual(h.s.efek, []); assert.equal(h.s.putaran, 2); assert.ok(jenisEv(h).includes("hari-pasar"));
});

test("Hari Pasar: semua mendapat keping, harga kawasan berubah, utang dicicil", () => {
  const s = siap((x) => { x.pemain[1].utang = 50; x.urut = x.n * x.per - 1; }), lama = JSON.stringify(s.cari), h = J.uji.akhirGiliran(s);
  assert.equal(h.s.pemain[0].keping, 200 + C.upah); assert.equal(h.s.pemain[1].utang, 50 - C.cicil); assert.equal(h.s.pemain[1].keping, 200 + C.upah - C.cicil); assert.notEqual(JSON.stringify(h.s.cari), lama);
});

test("permainan selalu selesai: giliran tiap juragan sama banyak, panjang tetap, juara = terkaya", () => {
  for (const n of [2, 3, 4]) for (const maks of [6, 10]) for (let b = 0; b < 25; b++) {
    let s = J.mulai(b * 31 + n, n, maks), giliran = Array(n).fill(0), k = 0;
    while (!s.tamat) {
      assert.ok(k++ < 3000); if (s.fase === "lempar") giliran[s.giliran]++;
      const sah = J.sah(s), l = b % 2 ? sah[(b * 13 + k * 7) % sah.length] : J.pikir(s, "sulit"); assert.ok(sah.includes(l)); s = J.jalankan(s, l).s;
      s.pemain.forEach((p) => assert.ok(p.keping >= 0 && p.muatan.reduce((x, y) => x + y) <= C.palka));
    }
    assert.ok(giliran.every((g) => g === J.PER[n] * maks)); assert.equal(J.daring.giliran(s), -1);
    const u = J.peringkat(s), total = u.map((p) => J.kekayaan(s, p).total); assert.deepEqual(total, total.slice().sort((x, y) => y - x));
    assert.throws(() => J.jalankan(s, 1));
  }
});

test("kekayaan = keping + nilai lapak + muatan - utang", () => {
  const t = usahaDi(1)[0], s = siap((x) => { x.lapak[t] = { p: 0, t: 2, g: false }; x.pemain[0].muatan = [1, 0, 1, 0]; x.pemain[0].utang = 30; }), k = J.kekayaan(s, 0);
  assert.equal(k.muatan, 2 * C.biasa); assert.equal(k.lapak, J.nilaiLapak(s, t)); assert.equal(k.total, 200 + k.lapak + k.muatan - 30);
  s.lapak[t].g = true; assert.ok(J.kekayaan(s, 0).lapak < k.lapak);
});

test("simpanan: diputar ulang persis; rusak, diubah, atau dadu palsu = null", () => {
  let s = J.mulai(99, 3, 6); for (let i = 0; i < 60; i++) s = J.jalankan(s, J.pikir(s, "sulit")).s;
  const d = JSON.parse(JSON.stringify(J.keSimpanan(s))); assert.deepEqual(J.dariSimpanan(d), s);
  for (const x of [null, 3, "x", {}, [], { ...d, n: 9 }, { ...d, maks: 7 }, { ...d, benih: -1 }, { ...d, langkah: "a" }, { ...d, langkah: [...d.langkah, 999] }, { ...d, langkah: [null] }, { ...d, langkah: [d.langkah[0] === 1 ? 2 : 1] }, { ...d, langkah: Array(9999).fill(1) }, { ...d, benih: d.benih + 1 }]) assert.equal(J.dariSimpanan(x), null);
});

test("aturan ruang daring: langkah bernomor kecil, niat diperiksa, bisa diputar ulang", () => {
  const D = J.daring; let s = D.mulai(4), a = []; let k = 0;
  while (D.giliran(s) >= 0 && k++ < 3000) { const l = s.fase === "lempar" ? D.niat(s, "lempar") : D.otomatis(s); assert.ok(Number.isInteger(l) && l > 0 && l < 200); assert.equal(D.niat(s, 777), null); if (s.fase !== "lempar") assert.equal(D.niat(s, "lempar"), null); s = D.langkah(s, l); a.push(l); assert.ok(D.jeda(l) > 0); }
  assert.ok(s.tamat); assert.deepEqual(a.reduce((x, l) => D.langkah(x, l), D.mulai(4)), s);
});

test("komputer: Sulit mengalahkan Mudah, dan berpikir di bawah 300 ms", () => {
  let menang = 0, lama = 0; const N = 200;
  for (let b = 0; b < N; b++) { let s = J.mulai(b, 2, 6); while (!s.tamat) { const t = performance.now(), l = J.pikir(s, s.giliran === b % 2 ? "sulit" : "mudah"); lama = Math.max(lama, performance.now() - t); s = J.jalankan(s, l).s; } if (J.peringkat(s)[0] === b % 2) menang++; }
  assert.ok(menang > N * .7, "menang " + menang); assert.ok(lama < 300, "lama " + lama);
});

test("terdaftar di jatah dan Papan Juara; tidak memakai istilah papan dagang bermerek", () => {
  const baca = (f) => readFileSync(new URL("../kolam/" + f, import.meta.url), "utf8");
  assert.equal(C.hadiah, false);
  for (const f of ["index.html", "inti.js", "juragan.js", "juragan.css"]) assert.doesNotMatch(baca("juragan-mahakam/" + f), /monopol|penjara|dana umum|kesempatan|parkir bebas|hotel|bangkrut/i, f);
  assert.match(baca("game-bersama/jatah.js"), /"juragan-mahakam"/); assert.match(baca("juara.sql"), /'juragan-mahakam'/); assert.match(baca("rak-game.js"), /"juragan-mahakam"/);
});
