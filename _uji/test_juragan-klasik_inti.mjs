// Aturan & lawan komputer Juragan Mahakam Klasik (kolam/juragan-mahakam/inti-klasik.js). Jalankan: node --test _uji/test_juragan-klasik_inti.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
const K = createRequire(import.meta.url)("../kolam/juragan-mahakam/inti-klasik.js");
const C = K.CONFIG, L = K.L, P = K.PETAK;

// Keadaan buatan: papan kosong, giliran pemain 0, semua di Berangkat.
function siap(ubah, n = 3, mode) {
  const s = K.mulai(7, n, mode); s.awal = 0; s.giliran = 0; s.milik.fill(null);
  s.pemain.forEach((p) => { p.keping = 300; p.pos = 0; });
  if (ubah) ubah(s);
  return s;
}
// pemain 0 mendarat di petak t memakai dadu pertama (2)
function mendarat(t, ubah, n) { return K.jalankan(siap((s) => { s.pemain[0].pos = (t + 40 - 2) % 40; s.fase = "pilih"; s.dadu = [2, 5]; if (ubah) ubah(s); }, n), L.DADU_A); }
const jenisEv = (h) => h.ev.map((e) => e.jenis);
const punya = (s, t, p, tingkat = 0, g = false) => { s.milik[t] = { p, t: tingkat, g }; };
function tamatkan(s, tingkat = "sedang") { let k = 0; while (!s.tamat) { assert.ok(k++ < 20000, "tidak selesai"); s = K.jalankan(s, K.pikir(s, tingkat)).s; } return s; }

test("papan: 40 petak, 22 lapak dalam 8 kelompok (2,3,3,3,3,3,3,2), 4 dermaga, 2 usaha, 2 iuran, 6 kartu, 4 sudut", () => {
  assert.equal(P.length, 40);
  const jml = (j) => P.filter((p) => p.jenis === j).length;
  assert.deepEqual([jml("lapak"), jml("dermaga"), jml("usaha"), jml("iuran"), jml("kabar"), jml("titipan")], [22, 4, 2, 2, 3, 3]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => P.filter((p) => p.k === k).length), [2, 3, 3, 3, 3, 3, 3, 2]);
  assert.deepEqual([0, 10, 20, 30].map((t) => P[t].jenis), ["mulai", "singgah", "istirahat", "kabut"]);
  const nama = P.filter((p) => p.jenis === "lapak" || p.jenis === "dermaga" || p.jenis === "usaha").map((p) => p.nama); assert.equal(new Set(nama).size, nama.length);
  assert.equal(P[39].nama, "Lampion Garden"); assert.equal(Math.max(...P.map((p) => p.harga || 0)), P[39].harga); assert.equal(P[28].nama, "Karavan Teh");
});
test("kartu: kalimat tanpa emoji dan tanpa tanda pisah panjang", () => {
  [...K.KABAR, ...K.TITIPAN].forEach((k) => { assert.ok(k.judul && k.teks); assert.doesNotMatch(k.judul + k.teks, /[\u2013\u2014\u{1F300}-\u{1FAFF}]/u); });
  assert.ok(K.TITIPAN.length >= 8);
});
test("mulai: tiap juragan punya 3 lapak (murah, sedang, mahal), modal 300, benih yang sama = permainan yang sama", () => {
  for (const n of [2, 3, 4]) {
    const s = K.mulai(123, n);
    for (let i = 0; i < n; i++) { const k = s.milik.map((m, t) => (m && m.p === i ? P[t].k : -1)).filter((x) => x >= 0).sort((a, b) => a - b); assert.equal(k.length, 3); assert.ok(k[0] <= 2 && k[1] >= 3 && k[1] <= 5 && k[2] >= 6); }
    assert.ok(s.pemain.every((p) => p.keping === C.modal && p.pos === 0)); assert.equal(s.maks, n === 2 ? 20 : 15);
  }
  assert.deepEqual(K.mulai(5, 4), K.mulai(5, 4)); assert.notDeepEqual(K.mulai(5, 4).milik, K.mulai(6, 4).milik);
  assert.throws(() => K.mulai(1, 5)); assert.throws(() => K.mulai(-1, 3)); assert.throws(() => K.mulai(1, 3, "lain"));
});
test("bergerak: pilih dadu satu, dua, atau jumlah; dadu kembar hanya dua pilihan; lewat Berangkat dapat upah", () => {
  let s = K.jalankan(siap(), 8).s; assert.deepEqual(s.dadu, [2, 2]); assert.deepEqual(K.sah(s), [L.DADU_A, L.JUMLAH]);
  s = K.jalankan(siap(), 11).s; assert.deepEqual(s.dadu, [2, 5]); assert.deepEqual(K.sah(s), [L.DADU_A, L.DADU_B, L.JUMLAH]);
  assert.equal(K.jalankan(s, L.JUMLAH).ev[0].ke, 7); assert.equal(K.jalankan(s, L.DADU_B).s.pemain[0].pos, 5);
  const h = K.jalankan(siap((x) => { x.pemain[0].pos = 39; x.fase = "pilih"; x.dadu = [1, 4]; }), L.DADU_B);
  assert.equal(h.s.pemain[0].pos, 3); assert.ok(jenisEv(h).includes("upah")); assert.equal(h.s.pemain[0].keping, 300 + C.upah);
  assert.throws(() => K.jalankan(siap(), L.BELI));
});
test("beli: petak kosong boleh dibeli atau dilewati; keping kurang langsung lewat", () => {
  let h = mendarat(1); assert.equal(h.s.fase, "beli"); assert.deepEqual(K.sah(h.s), [L.LEWAT, L.BELI]);
  const b = K.jalankan(h.s, L.BELI); assert.deepEqual(b.s.milik[1], { p: 0, t: 0, g: false }); assert.equal(b.s.pemain[0].keping, 300 + C.upah - 15); assert.equal(b.s.giliran, 1);
  assert.equal(K.jalankan(h.s, L.LEWAT).s.milik[1], null);
  h = mendarat(39, (s) => { s.pemain[0].keping = 50; }); assert.ok(jenisEv(h).includes("belum-cukup")); assert.equal(h.s.giliran, 1);
});
test("sewa per tingkat, satu warna lengkap menggandakan sewa tanah, tergadai gratis", () => {
  assert.deepEqual([0, 1, 2, 3].map((t) => K.sewaLapak(39, t, false)), [20, 100, 200, 350]); assert.equal(K.sewaLapak(39, 0, true), 40); assert.equal(K.sewaLapak(39, 1, true), 100);
  let h = mendarat(3, (s) => punya(s, 3, 1, 2)); assert.equal(h.s.pemain[0].keping, 300 - 40); assert.equal(h.s.pemain[1].keping, 340);
  h = mendarat(3, (s) => { punya(s, 3, 1); punya(s, 1, 1); }); assert.equal(h.s.pemain[0].keping, 300 - 8);
  h = mendarat(3, (s) => { punya(s, 3, 1); punya(s, 1, 2); }); assert.equal(h.s.pemain[0].keping, 300 - 4);
  h = mendarat(3, (s) => { punya(s, 3, 1); punya(s, 1, 1, 0, true); }); assert.equal(h.s.pemain[0].keping, 300 - 4);
  h = mendarat(3, (s) => punya(s, 3, 1, 3, true)); assert.equal(h.s.pemain[0].keping, 300); assert.ok(jenisEv(h).includes("gratis"));
});
test("dermaga dan usaha: sewa menurut jumlah yang dimiliki dan jumlah dadu", () => {
  let h = mendarat(5, (s) => punya(s, 5, 1)); assert.equal(h.s.pemain[0].keping, 290);
  h = mendarat(5, (s) => [5, 15, 25, 35].forEach((t) => punya(s, t, 1))); assert.equal(h.s.pemain[0].keping, 200);
  h = mendarat(12, (s) => punya(s, 12, 2)); assert.equal(h.s.pemain[0].keping, 300 - 3 * 7);
  h = mendarat(12, (s) => { punya(s, 12, 2); punya(s, 28, 2); }); assert.equal(h.s.pemain[0].keping, 300 - 6 * 7);
});
test("bangun: lapak sendiri naik satu tingkat sampai kedai besar, tanpa menunggu warna lengkap", () => {
  let h = mendarat(6, (s) => punya(s, 6, 0)); assert.equal(h.s.fase, "milik"); assert.deepEqual(K.sah(h.s), [L.LEWAT, L.NAIK]);
  const n = K.jalankan(h.s, L.NAIK); assert.equal(n.s.milik[6].t, 1); assert.equal(n.s.pemain[0].keping, 300 - K.biayaBangun(6));
  h = mendarat(6, (s) => punya(s, 6, 0, 3)); assert.ok(jenisEv(h).includes("rumah")); assert.equal(h.s.giliran, 1);
  h = mendarat(5, (s) => punya(s, 5, 0)); assert.ok(jenisEv(h).includes("rumah"));
});
test("keping kurang: jual bangunan dulu, lalu gadai, atau utang sekali; tebus saat singgah di lapak sendiri", () => {
  let h = mendarat(39, (s) => { punya(s, 39, 1, 3); punya(s, 6, 0, 1); punya(s, 8, 0); s.pemain[0].keping = 100; });
  assert.equal(h.s.fase, "kurang"); assert.deepEqual(K.sah(h.s), [L.JUAL + 6, L.GADAI + 8, L.UTANG]);
  let x = K.jalankan(h.s, L.JUAL + 6); assert.equal(x.s.milik[6].t, 0); assert.equal(x.s.pemain[0].keping, 100 + K.uangJual(6)); assert.equal(x.s.fase, "kurang");
  x = K.jalankan(x.s, L.GADAI + 6); assert.ok(x.s.milik[6].g); x = K.jalankan(x.s, L.GADAI + 8); x = K.jalankan(x.s, L.UTANG);
  assert.equal(x.s.pemain[0].utang, C.utangBalik); assert.ok(x.s.pemain[0].pernahUtang);
  h = mendarat(8, (s) => punya(s, 8, 0, 0, true)); assert.deepEqual(K.sah(h.s), [L.LEWAT, L.TEBUS]);
  const t = K.jalankan(h.s, L.TEBUS); assert.equal(t.s.milik[8].g, false); assert.equal(t.s.pemain[0].keping, 300 - K.tebusan(8));
});
test("bangkrut: semua habis, sisa keping ke penagih, petaknya kosong lagi, permainan lanjut atau tamat", () => {
  let h = mendarat(39, (s) => { punya(s, 39, 1, 3); s.pemain[0].keping = 30; s.pemain[0].pernahUtang = true; punya(s, 1, 0, 0, true); });
  assert.ok(jenisEv(h).includes("bangkrut")); assert.ok(h.s.pemain[0].keluar); assert.equal(h.s.pemain[1].keping, 330); assert.equal(h.s.milik[1], null); assert.ok(!h.s.tamat); assert.equal(h.s.giliran, 1);
  assert.equal(K.peringkat(h.s)[2], 0);
  h = mendarat(39, (s) => { punya(s, 39, 1, 3); s.pemain[0].keping = 30; s.pemain[0].pernahUtang = true; }, 2); assert.ok(h.s.tamat); assert.equal(K.peringkat(h.s)[0], 1);
  const s = siap((x) => { x.pemain[1].keluar = true; x.fase = "pilih"; x.dadu = [2, 5]; x.pemain[0].pos = 18; }); assert.equal(K.jalankan(s, L.DADU_A).s.giliran, 2);
});
test("iuran dan sudut: Iuran Kampung 20, Sewa Tambat 30, Warung Teh dan Air Surut biasa tidak terjadi apa-apa", () => {
  assert.equal(mendarat(4).s.pemain[0].keping, 280); assert.equal(mendarat(38).s.pemain[0].keping, 270);
  for (const t of [10, 20]) { const h = mendarat(t); assert.equal(h.s.pemain[0].keping, 300); assert.equal(h.s.pemain[0].tahan, 0); assert.equal(h.s.giliran, 1); }
});
test("Air Surut: Kabut Tebal menahan; keluar dengan bayar, kartu, atau kembar; giliran ketiga wajib bayar", () => {
  const h = mendarat(30); assert.equal(h.s.pemain[0].pos, 10); assert.equal(h.s.pemain[0].tahan, 1); assert.equal(h.s.pemain[0].keping, 300);
  const t = (ubah) => siap((s) => { s.pemain[0].pos = 10; s.pemain[0].tahan = 1; if (ubah) ubah(s); });
  assert.ok(K.sah(t()).includes(L.BAYAR_TAHAN) && !K.sah(t()).includes(L.KARTU_TAHAN) && K.sah(t()).includes(1));
  let x = K.jalankan(t(), L.BAYAR_TAHAN); assert.equal(x.s.pemain[0].keping, 285); assert.equal(x.s.pemain[0].tahan, 0); assert.equal(x.s.fase, "lempar"); assert.equal(x.s.giliran, 0);
  x = K.jalankan(t((s) => { s.pemain[0].bebas = 1; }), L.KARTU_TAHAN); assert.equal(x.s.pemain[0].bebas, 0); assert.equal(x.s.pemain[0].tahan, 0);
  x = K.jalankan(t(), 15); assert.equal(x.s.pemain[0].pos, 16); assert.equal(x.s.pemain[0].tahan, 0);
  x = K.jalankan(t(), 2); assert.equal(x.s.pemain[0].pos, 10); assert.equal(x.s.pemain[0].tahan, 2); assert.equal(x.s.giliran, 1);
  assert.deepEqual(K.sah(t((s) => { s.pemain[0].tahan = 3; })), [L.BAYAR_TAHAN]);
  x = K.jalankan(t((s) => { s.pemain[0].tahan = 3; s.pemain[0].keping = 5; }), 2); assert.equal(x.s.fase, "kurang"); x = K.jalankan(x.s, L.UTANG); assert.equal(x.s.pemain[0].pos, 13); assert.equal(x.s.pemain[0].tahan, 0);
  x = K.jalankan(siap((s) => { s.pemain[1].tahan = 1; s.pemain[1].pos = 10; punya(s, 3, 1, 1); s.pemain[0].pos = 1; s.fase = "pilih"; s.dadu = [2, 5]; }), L.DADU_A); assert.equal(x.s.pemain[1].keping, 320);
});
test("kartu: tiap kartu dari dua tumpukan bisa dibuka tanpa galat dan keping tidak pernah minus", () => {
  const lihat = new Set();
  for (let b = 1; b < 400; b++) for (const t of [2, 7]) {
    const h = K.jalankan(siap((s) => { s.acak = b * 7919; s.pemain[0].pos = t - 2; s.fase = "pilih"; s.dadu = [2, 5]; punya(s, 1, 0, 1); }), L.DADU_A), e = h.ev.find((x) => x.jenis === "kartu");
    lihat.add(e.tumpukan + e.no); assert.ok(h.s.pemain.every((p) => p.keping >= 0));
  }
  assert.equal(lihat.size, K.KABAR.length + K.TITIPAN.length);
});
test("putaran: 15 putaran (20 untuk dua pemain) lalu tamat; pemenang = harta terbanyak", () => {
  for (const n of [2, 3, 4]) {
    const s = tamatkan(K.mulai(11, n)), r = K.peringkat(s); assert.equal(s.putaran, n === 2 ? 20 : 15); assert.ok(s.urut <= n * s.maks);
    const k = r.map((i) => K.kekayaan(s, i).total); assert.deepEqual(k, [...k].sort((a, b) => b - a));
  }
  const s = siap((x) => { punya(x, 39, 0, 2); punya(x, 1, 0, 0, true); x.pemain[0].utang = 70; });
  assert.equal(K.kekayaan(s, 0).total, 300 + 100 + 2 * 60 + 15 - K.tebusan(1) - 70);
});
test("mode sampai bangkrut: selesai dengan satu juragan tersisa atau batas pengaman", () => {
  const s = tamatkan(K.mulai(3, 3, "bangkrut"), "sulit"); assert.ok(s.tamat); assert.ok(K.aktif(s) === 1 || s.putaran === C.batasBangkrut);
});
test("lawan komputer: tiga tingkat selalu memilih langkah sah sampai tamat, di 2 sampai 4 pemain", () => {
  for (const g of ["mudah", "sedang", "sulit"]) for (const n of [2, 3, 4]) for (let b = 1; b <= 8; b++) {
    let s = K.mulai(b * 31, n), k = 0;
    while (!s.tamat) { const l = K.pikir(s, g); assert.ok(K.sah(s).includes(l), g + " " + s.fase + " " + l); s = K.jalankan(s, l).s; assert.ok(s.pemain.every((p) => p.keping >= 0)); assert.ok(k++ < 5000); }
  }
});
test("lawan komputer: sulit lebih sering menang daripada mudah", () => {
  let menang = 0; const N = 120;
  for (let b = 1; b <= N; b++) { let s = K.mulai(b * 97, 2); const kursi = b % 2; while (!s.tamat) s = K.jalankan(s, K.pikir(s, s.giliran === kursi ? "sulit" : "mudah")).s; if (K.peringkat(s)[0] === kursi) menang++; }
  assert.ok(menang > N * .6, "sulit menang " + menang + " dari " + N);
});
test("simpan dan lanjut: benih + langkah menghasilkan keadaan yang sama; simpanan rusak atau dadu palsu ditolak", () => {
  let s = K.mulai(99, 4); for (let i = 0; i < 150 && !s.tamat; i++) s = K.jalankan(s, K.pikir(s, "sedang")).s;
  const d = JSON.parse(JSON.stringify(K.keSimpanan(s))); assert.deepEqual(K.dariSimpanan(d), s);
  const palsu = { ...d, langkah: d.langkah.slice() }; palsu.langkah[0] = palsu.langkah[0] % 36 + 1; assert.equal(K.dariSimpanan(palsu), null);
  assert.equal(K.dariSimpanan({ ...d, langkah: [L.BELI] }), null); assert.equal(K.dariSimpanan(null), null); assert.equal(K.dariSimpanan({ ...d, klasik: 0 }), null);
});
test("keadaan lama tidak berubah saat melangkah", () => { const s = K.mulai(4, 3), a = JSON.stringify(s); K.jalankan(s, K.lemparan(s)); assert.equal(JSON.stringify(s), a); });
test("online: bentuk aturan untuk ruang banyak HP; niat palsu ditolak; yang diam digantikan langkah otomatis", () => {
  const D = K.daring(); let s = D.mulai(3); assert.equal(D.niat(s, "lempar"), null); const benih = D.niat(s, "mulai"); assert.ok(Number.isInteger(benih));
  s = D.langkah(s, benih); assert.equal(s.fase, "lempar"); assert.equal(D.niat(s, 7), null); assert.equal(D.niat(s, L.BELI), null);
  const d = D.niat(s, "lempar"); assert.ok(d >= 1 && d <= 36); s = D.langkah(s, d); assert.equal(D.niat(s, L.JUMLAH), L.JUMLAH); assert.ok(D.jeda() > 0);
  let k = 0; while (!s.tamat) { s = D.langkah(s, D.otomatis(s)); assert.ok(k++ < 5000); } assert.equal(D.giliran(s), -1);
});

test("lama main: panjang = dua kali putaran, ikut tersimpan", () => {
  assert.equal(K.mulai(7, 3).maks, 15); assert.equal(K.mulai(7, 3, "putaran", true).maks, 30);
  assert.equal(K.mulai(7, 2).maks, 20); assert.equal(K.mulai(7, 2, "putaran", true).maks, 40);
  const s = K.mulai(7, 3, "putaran", true), d = JSON.parse(JSON.stringify(K.keSimpanan(s)));
  assert.equal(d.panjang, 1); assert.equal(K.dariSimpanan(d).maks, 30);
  /* simpanan lama tanpa keterangan lama main tetap 15 putaran */
  delete d.panjang; assert.equal(K.dariSimpanan(d).maks, 15);
  /* urutan dadu dan lapak awal tidak berubah karena lama main */
  assert.deepEqual(K.mulai(7, 3, "putaran", true).milik, K.mulai(7, 3).milik);
});
