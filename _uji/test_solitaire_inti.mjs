// Aturan Solitaire Kopitiam (kolam/solitaire/inti.js). Jalankan: node --test _uji/test_solitaire_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const S = createRequire(import.meta.url)("../kolam/solitaire/inti.js");
const { BUANG, FONDASI } = S;
const K = (jenis, nilai) => jenis * 13 + nilai; // jenis 0 sekop, 1 hati, 2 keriting, 3 wajik; nilai 0 = As
// keadaan buatan tangan: lajur = daftar [kartu...], semua terbuka kecuali disebut di tutup
const meja = (lajur, o = {}) => ({ benih: 1, buka: o.buka || 1, lajur: [...lajur, ...Array(7 - lajur.length).fill(0).map(() => [])].map((l) => l.slice()),
  tutup: o.tutup || [0, 0, 0, 0, 0, 0, 0], sisa: o.sisa || [], buang: o.buang || [], fondasi: o.fondasi || [0, 0, 0, 0], langkah: [], selesai: false });
const semua = (s) => [...s.lajur.flat(), ...s.sisa, ...s.buang, ...s.fondasi.flatMap((n, f) => Array.from({ length: n }, (_, i) => f * 13 + i))];
const ikutiPetunjuk = (s, batas = 3000) => { let m, i = 0; while ((m = S.petunjuk(s)) && i++ < batas) assert.ok(S.lakukan(s, m).ok); return s; };

test("hadiah mati", () => { assert.equal(S.CONFIG.hadiah, false); });

test("bagi kartu: 7 lajur berisi 1..7, teratas terbuka, sisa 24, 52 kartu berbeda", () => {
  const s = S.baru(7, 1);
  s.lajur.forEach((l, i) => { assert.equal(l.length, i + 1); assert.equal(s.tutup[i], i); });
  assert.equal(s.sisa.length, 24); assert.equal(s.buang.length, 0); assert.deepEqual(s.fondasi, [0, 0, 0, 0]);
  assert.equal(new Set(semua(s)).size, 52);
});

test("kocokan dari benih: sama benih sama susunan, beda benih beda susunan, benih tidak sah ditolak", () => {
  assert.deepEqual(S.kocok(123), S.kocok(123));
  assert.notDeepEqual(S.kocok(123), S.kocok(124));
  assert.deepEqual(S.kocok(5).slice().sort((a, b) => a - b), Array.from({ length: 52 }, (_, i) => i));
  for (const b of [-1, 1.5, "7", null, 2 ** 32]) assert.throws(() => S.baru(b, 1));
  assert.throws(() => S.baru(1, 2));
});

test("lajur: susun turun berselang warna, selain itu ditolak", () => {
  const s = meja([[K(0, 7)], [K(1, 6)], [K(2, 6)], [K(3, 5)], [K(1, 7)]]); // 8 sekop | 7 hati | 7 keriting | 6 wajik | 8 hati
  assert.ok(S.bisa(s, 1, 0, 1), "7 merah ke 8 hitam");
  assert.ok(!S.bisa(s, 2, 0, 1), "7 hitam ke 8 hitam ditolak");
  assert.ok(!S.bisa(s, 3, 0, 1), "6 ke 8 ditolak (harus tepat satu di bawah)");
  assert.ok(!S.bisa(s, 1, 4, 1), "7 merah ke 8 merah ditolak");
  assert.ok(!S.bisa(s, 0, 0, 1) && !S.bisa(s, 0, 9.5, 1) && !S.bisa(s, 0, 99, 1) && !S.bisa(s, 0, 1, 0));
  assert.ok(S.pindah(s, 1, 0, 1).ok); assert.deepEqual(s.lajur[0], [K(0, 7), K(1, 6)]); assert.deepEqual(s.lajur[1], []);
});

test("deret terbuka pindah bersama; kartu tertutup tidak bisa ikut", () => {
  const s = meja([[K(3, 2), K(0, 7), K(1, 6), K(2, 5)], [K(3, 8)], [K(1, 8)]], { tutup: [1, 0, 0, 0, 0, 0, 0] }); // tertutup 3 wajik; 8 sekop, 7 hati, 6 keriting | 9 wajik | 9 hati
  assert.ok(!S.bisa(s, 0, 1, 4), "kartu tertutup tidak ikut");
  assert.ok(S.bisa(s, 0, 1, 3) && S.bisa(s, 0, 2, 3));
  assert.ok(!S.bisa(s, 0, 1, 2), "7 hati tidak bisa ke 9 wajik");
  const h = S.pindah(s, 0, 1, 3);
  assert.ok(h.ok); assert.deepEqual(h.kartu, [K(0, 7), K(1, 6), K(2, 5)]);
  assert.equal(h.balik, K(3, 2), "kartu tertutup paling atas dibuka sendiri"); assert.equal(s.tutup[0], 0);
  assert.deepEqual(s.lajur[1], [K(3, 8), K(0, 7), K(1, 6), K(2, 5)]);
});

test("lajur kosong hanya untuk Raja (sendiri atau bersama deretnya)", () => {
  const s = meja([[K(0, 4), K(1, 12), K(2, 11)], [], [K(3, 11)]], { tutup: [1, 0, 0, 0, 0, 0, 0] });
  assert.ok(!S.bisa(s, 2, 1, 1), "Ratu ke lajur kosong ditolak");
  assert.ok(!S.bisa(s, 0, 1, 1), "Ratu di atas Raja: sendirian ke lajur kosong ditolak");
  assert.ok(S.pindah(s, 0, 1, 2).ok); assert.deepEqual(s.lajur[1], [K(1, 12), K(2, 11)]);
});

test("fondasi: mulai dari As, berurutan per jenis, satu kartu, boleh turun lagi ke lajur", () => {
  const s = meja([[K(0, 1)], [K(0, 0)], [K(1, 1)], [K(3, 2), K(2, 1)]]); // 2 sekop | As sekop | 2 hati | 3 wajik, 2 keriting
  assert.ok(!S.bisa(s, 0, FONDASI, 1), "2 sebelum As ditolak");
  assert.ok(!S.bisa(s, 1, FONDASI + 1, 1), "As sekop ke fondasi hati ditolak");
  assert.ok(S.pindah(s, 1, FONDASI, 1).ok); assert.ok(S.pindah(s, 0, FONDASI, 1).ok); assert.deepEqual(s.fondasi, [2, 0, 0, 0]);
  assert.ok(!S.bisa(s, 2, FONDASI, 1), "2 hati ke fondasi sekop ditolak");
  assert.ok(!S.bisa(s, 3, FONDASI + 3, 2), "dua kartu sekaligus ke fondasi ditolak");
  assert.ok(!S.bisa(s, FONDASI, FONDASI + 1, 1), "fondasi ke fondasi ditolak");
  const s2 = meja([[K(3, 2)]], { fondasi: [2, 0, 0, 0] });
  assert.ok(S.pindah(s2, FONDASI, 0, 1).ok, "2 sekop turun ke 3 wajik"); assert.deepEqual(s2.fondasi, [1, 0, 0, 0]); assert.deepEqual(s2.lajur[0], [K(3, 2), K(0, 1)]);
});

test("buka 1 kartu: satu per satu, sisa habis lalu buangan diputar ulang dengan urutan sama", () => {
  const s = S.baru(11, 1), urut = [];
  for (let i = 0; i < 24; i++) { const h = S.tarik(s); assert.ok(h.ok && h.kartu.length === 1); urut.push(h.kartu[0]); assert.equal(s.buang[s.buang.length - 1], h.kartu[0]); }
  assert.equal(s.sisa.length, 0);
  const p = S.tarik(s); assert.ok(p.ok && p.putar); assert.equal(s.sisa.length, 24); assert.equal(s.buang.length, 0);
  for (let i = 0; i < 24; i++) assert.equal(S.tarik(s).kartu[0], urut[i]);
  assert.equal(s.langkah.length, 49); assert.equal(new Set(semua(s)).size, 52);
});

test("buka 3 kartu: tiga sekaligus, sisa kurang dari tiga dibuka seadanya, hanya kartu teratas buangan yang bisa dipakai", () => {
  const s = meja([[K(1, 5)]], { buka: 3, sisa: [K(0, 4), K(2, 9), K(3, 9), K(1, 9), K(0, 9)] }); // teratas sisa = unsur terakhir
  let h = S.tarik(s); assert.deepEqual(h.kartu, [K(0, 9), K(1, 9), K(3, 9)]); assert.deepEqual(s.buang, [K(0, 9), K(1, 9), K(3, 9)]);
  h = S.tarik(s); assert.deepEqual(h.kartu, [K(2, 9), K(0, 4)]); assert.equal(s.sisa.length, 0);
  assert.deepEqual(S.kartuDari(s, BUANG, 1), [K(0, 4)]); assert.equal(S.kartuDari(s, BUANG, 2), null);
  assert.ok(S.pindah(s, BUANG, 0, 1).ok, "5 sekop ke 6 hati"); assert.equal(s.buang.length, 4);
  const kosong = meja([[K(1, 5)]], { buka: 3 }); assert.equal(S.tarik(kosong).ok, false, "sisa dan buangan kosong: tidak ada yang dibuka"); assert.equal(kosong.langkah.length, 0);
});

test("tujuan ketukan: fondasi dulu lalu lajur; lajur kosong sekali saja; Raja di dasar lajur tidak ditawari pindah", () => {
  const s = meja([[K(0, 0)], [K(1, 1)], [K(3, 1)], [K(2, 0)]], { fondasi: [0, 0, 0, 0] });
  assert.deepEqual(S.tujuan(s, 0, 1), [FONDASI, 1, 2], "As sekop: fondasi, lalu dua lajur berisi 2 merah");
  const r = meja([[K(0, 3), K(1, 12)], [K(0, 12)]], { tutup: [1, 0, 0, 0, 0, 0, 0] });
  assert.deepEqual(S.tujuan(r, 0, 1), [2], "lima lajur kosong dihitung satu");
  assert.deepEqual(S.tujuan(r, 1, 1), [], "Raja yang sudah di dasar lajur tidak perlu pindah");
  assert.deepEqual(S.tujuan(r, 3, 1), [], "lajur kosong tidak punya kartu");
});

test("urungkan mengembalikan keadaan persis, termasuk kartu yang tadi terbuka sendiri", () => {
  const s = S.baru(6, 1), potret = [];
  for (let i = 0; i < 40; i++) { potret.push(JSON.stringify(s)); assert.ok(S.lakukan(s, S.petunjuk(s)).ok); }
  let t = s;
  for (let i = 39; i >= 0; i--) { t = S.urungkan(t); assert.equal(JSON.stringify(t), potret[i]); }
  assert.equal(S.urungkan(t), null, "tidak ada langkah untuk diurungkan");
});

test("dariLangkah: simpanan sah dibangun ulang, simpanan rusak ditolak", () => {
  const s = ikutiPetunjuk(S.baru(6, 1), 30);
  assert.deepEqual(S.dariLangkah(6, 1, s.langkah), s);
  assert.equal(S.dariLangkah(6, 1, [S.kode(0, 1, 13)]), null, "langkah tidak sah");
  assert.equal(S.dariLangkah(6, 1, [0, -1]), null); assert.equal(S.dariLangkah(6, 1, [0.5]), null); assert.equal(S.dariLangkah(6, 1, ["0"]), null);
  assert.equal(S.dariLangkah(6, 1, [99999]), null); assert.equal(S.dariLangkah(6, 1, "0,0"), null); assert.equal(S.dariLangkah(6, 2, []), null);
  assert.equal(S.dariLangkah(-3, 1, []), null); assert.equal(S.dariLangkah(6, 1, new Array(S.CONFIG.maksLangkah + 1).fill(0)), null);
  assert.equal(S.dariLangkah(7, 1, s.langkah), null, "langkah milik kocokan lain");
  for (const [d, k, n] of [[0, 1, 1], [7, 11, 1], [11, 6, 1], [6, 0, 13]]) assert.deepEqual(S.urai(S.kode(d, k, n)), { dari: d, ke: k, n });
});

test("menang saat keempat fondasi penuh; sesudahnya tidak ada langkah lagi", () => {
  const s = meja([[K(3, 12)]], { fondasi: [13, 13, 13, 12] });
  const h = S.pindah(s, 0, FONDASI + 3, 1);
  assert.ok(h.ok && h.selesai && s.selesai);
  assert.equal(S.tarik(s).ok, false); assert.equal(S.bisa(s, FONDASI, 0, 1), false); assert.equal(S.petunjuk(s), null);
});

test("petunjuk: fondasi dulu, lalu membuka kartu tertutup, lalu kartu buangan, lalu buka sisa; buntu = null", () => {
  const a = meja([[K(0, 0)], [K(1, 5), K(2, 4)], [K(3, 5)]], { tutup: [0, 1, 0, 0, 0, 0, 0] });
  assert.deepEqual(S.petunjuk(a), { dari: 0, ke: FONDASI, n: 1 });
  const b = meja([[K(1, 5), K(2, 4)], [K(3, 5)], [K(0, 5)]], { tutup: [1, 0, 0, 0, 0, 0, 0], buang: [K(0, 4)] });
  assert.deepEqual(S.petunjuk(b), { dari: 0, ke: 1, n: 1 }, "5 keriting ke 6 wajik membuka kartu tertutup");
  const c = meja([[K(3, 5)]], { buang: [K(0, 4)] });
  assert.deepEqual(S.petunjuk(c), { dari: BUANG, ke: 0, n: 1 });
  const d = meja([[K(3, 5)]], { sisa: [K(0, 4), K(1, 9)] });
  assert.deepEqual(S.petunjuk(d), { tarik: true }, "kartu yang berguna masih ada di sisa");
  const e = meja([[K(3, 5)]], { sisa: [K(1, 9)], buang: [K(2, 9)] });
  assert.equal(S.petunjuk(e), null, "memutar sisa pun tidak menolong");
  const h = meja([[K(0, 2), K(3, 1)], [K(2, 2)]], { fondasi: [2, 0, 0, 0] }); // 3 sekop tertindih 2 wajik; 3 keriting bisa menerima 2 wajik
  assert.deepEqual(S.petunjuk(h), { dari: 0, ke: 1, n: 1 }, "pecah deret supaya 3 sekop bisa naik");
});

test("selesaikan otomatis: hanya bila semua kartu lajur terbuka, dan berakhir menang", () => {
  const s = meja([[K(0, 12), K(1, 11)], [K(1, 12), K(0, 11)], [K(2, 12)], [K(3, 12)]], { fondasi: [11, 11, 12, 12], sisa: [] });
  assert.ok(S.bisaOtomatis(s));
  let m, n = 0; while ((m = S.langkahOtomatis(s))) { assert.ok(S.lakukan(s, m).ok); n++; }
  assert.ok(s.selesai); assert.equal(n, 6);
  const t = meja([[K(0, 12), K(1, 11)]], { tutup: [1, 0, 0, 0, 0, 0, 0] });
  assert.equal(S.bisaOtomatis(t), false); assert.equal(S.langkahOtomatis(t), null);
  const u = meja([[K(1, 1)]], { fondasi: [13, 0, 13, 13], sisa: [K(1, 0)] }); // As hati masih di sisa: otomatis membuka sisa dulu
  assert.deepEqual(S.langkahOtomatis(u), { tarik: true });
});

test("benih uji layar: kocokan 6 (buka 1) dan 66 (buka 3) menang dengan mengikuti Petunjuk; jumlah kartu selalu 52", () => {
  for (const [benih, buka] of [[6, 1], [66, 3]]) {
    const s = S.baru(benih, buka); let m, i = 0, oto = -1;
    while ((m = S.petunjuk(s)) && i++ < 3000) {
      assert.ok(S.lakukan(s, m).ok); assert.equal(new Set(semua(s)).size, 52);
      s.lajur.forEach((l, k) => assert.ok(l.length === 0 ? s.tutup[k] === 0 : s.tutup[k] < l.length, "kartu teratas lajur selalu terbuka"));
      if (oto < 0 && S.bisaOtomatis(s)) oto = i;
    }
    assert.ok(s.selesai, "benih " + benih + " menang"); assert.ok(oto > 0, "selesaikan otomatis sempat tersedia");
    assert.deepEqual(S.dariLangkah(benih, buka, s.langkah).fondasi, [13, 13, 13, 13]);
  }
});

test("mengikuti Petunjuk tidak pernah berputar tanpa akhir (200 kocokan, tiap pilihan buka)", () => {
  for (const buka of [1, 3]) for (let b = 1000; b < 1100; b++) {
    const s = S.baru(b, buka); let m, i = 0;
    while ((m = S.petunjuk(s))) { assert.ok(S.lakukan(s, m).ok); assert.ok(++i < 2000, "benih " + b + " berputar"); }
  }
});
