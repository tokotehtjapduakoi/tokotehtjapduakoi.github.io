// Main jarak jauh Dam Koi: dua pemain tiruan memakai daring.js + DamInti asli, pesan "jalan" kadang hilang. Tidak menyentuh Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const muat = createRequire(import.meta.url), GD = muat("../kolam/game-bersama/daring.js"), D = muat("../kolam/dam/inti.js");
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function meja(acak, hilang) {
  const peserta = [], hitung = { hilang: 0, tengah: 0 };
  const sambung = (nama, terima, keadaan) => {
    const aku = { terima, hidup: true }; peserta.push(aku); queueMicrotask(() => keadaan(true));
    return { tutup: () => { aku.hidup = false; }, kirim: (m) => {
      if (m.t === "jalan" && acak() < hilang) { hitung.hilang++; if (aku.p.s.rantai >= 0 || aku.p.beruntun) hitung.tengah++; return; }
      const x = JSON.stringify(m); peserta.forEach((p) => p !== aku && p.hidup && aku.hidup && p.terima(JSON.parse(x)));
    }, milik: (p) => { aku.p = p; } };
  };
  const pemain = (aku) => {
    const p = { aku, s: D.baru(), beruntun: false, tolak: 0 }; let sal;
    p.masuk = () => { p.r = GD.ruang({ game: "dam", kode: "ABCDE", id: "HP" + aku, tuan: aku === 1, detak: 1, status: () => {}, ambil: () => p.s.langkah,
      sambung: (...a) => (sal = sambung(...a)),
      jalan: (l) => { const m = D.langkahTeman(p.s, l, aku); return !!m && D.jalan(p.s, m.dari, m.ke).ok; },
      terima: (d) => { const t = D.teruskan(p.s, d); if (!t) { p.tolak++; return false; } p.s = t; return true; } }); sal.milik(p); };
    p.main = () => {
      const m = D.langkahKomputer(p.s, "mudah", acak); p.beruntun = p.s.rantai >= 0;
      const h = D.jalan(p.s, m.dari, m.ke); assert.equal(h.pemain, aku); p.r.kirimJalan(m.dari * 64 + m.ke); return h;
    };
    p.masuk(); return p;
  };
  return { a: pemain(1), b: pemain(2), hitung };
}
const samakah = (a, b) => { assert.deepEqual(b.s.langkah, a.s.langkah); assert.deepEqual(b.s.papan, a.s.papan); assert.equal(b.s.giliran, a.s.giliran); assert.equal(b.s.rantai, a.s.rantai); assert.equal(b.s.pemenang, a.s.pemenang); };

test("300 permainan sampai selesai dengan 25% pesan jalan hilang: papan, urutan, dan giliran sama di dua HP", async () => {
  let hilang = 0, tengah = 0, muatUlang = 0;
  await Promise.all(Array.from({ length: 300 }, async (_, g) => {
    const acak = rng(1000 + g), { a, b, hitung } = meja(acak, 0.25); await null;
    for (let n = 0; !(a.s.selesai && b.s.selesai); n++) {
      assert.ok(n < 60000, "macet di permainan " + g);
      const giliran = [a, b].filter((p) => !p.s.selesai && p.s.giliran === p.aku);
      assert.ok(giliran.length < 2, "dua HP mengira gilirannya sendiri");
      if (giliran.length) giliran[0].main(); else await new Promise((r) => setTimeout(r, 1)); // kabar hilang: tunggu detak menyusulkan
      if (acak() < 0.01) { const p = acak() < 0.5 ? a : b; p.r.tutup(); p.s = D.dariLangkah(p.s.langkah); p.masuk(); muatUlang++; } // halaman dimuat ulang
    }
    samakah(a, b); a.r.tutup(); b.r.tutup(); hilang += hitung.hilang; tengah += hitung.tengah;
  }));
  assert.ok(hilang > 1000 && tengah > 50 && muatUlang > 50, [hilang, tengah, muatUlang].join());
  console.log("  pesan hilang " + hilang + " (di makan beruntun " + tengah + "), muat ulang " + muatUlang);
});
test("tiap lompatan makan beruntun yang hilang sendirian disusulkan tanpa mengubah giliran", async () => {
  let diuji = 0;
  for (let g = 1; g < 200 && diuji < 20; g++) {
    const acak = rng(g), s = D.baru(); // cari posisi tepat sebelum makan beruntun
    while (!s.selesai) { const m = D.langkahKomputer(s, "mudah", acak); if (D.jalan(s, m.dari, m.ke).lagi) break; }
    if (s.selesai) continue;
    for (const buang of [0, 1]) {
      let ke = 0; const { a, b } = meja(() => (ke++ === buang ? 0 : 1), 0.5); // hanya lompatan ke-"buang" yang hilang
      await null; const L = s.langkah.slice(0, -1); a.s = D.dariLangkah(L); b.s = D.dariLangkah(L);
      const p = a.s.giliran === 1 ? a : b, lawan = p === a ? b : a, x = s.langkah.at(-1);
      D.jalan(p.s, x >> 6, x & 63); p.r.kirimJalan(x);
      assert.equal(lawan.s.giliran, p.aku);
      while (!p.s.selesai && p.s.giliran === p.aku) { const m = D.langkahSah(p.s)[0]; D.jalan(p.s, m.dari, m.ke); p.r.kirimJalan(m.dari * 64 + m.ke); }
      for (let i = 0; i < 500 && lawan.s.langkah.length < p.s.langkah.length; i++) await new Promise((r) => setTimeout(r, 1));
      samakah(a, b); a.r.tutup(); b.r.tutup(); diuji++;
    }
  }
  assert.equal(diuji, 20);
});
test("daftar palsu yang lebih panjang ditolak dan daftarku yang benar tetap", async () => {
  const { a, b } = meja(() => 0.5, 0); await null; a.main();
  const benar = a.s.langkah.slice(); b.s = D.baru(); b.s.langkah = benar.concat(1, 2, 3); // lebih panjang, isinya tidak sah
  await new Promise((r) => setTimeout(r, 30)); // detak memancing pertukaran daftar
  assert.ok(a.tolak > 0); assert.deepEqual(a.s.langkah, benar); a.r.tutup(); b.r.tutup();
});
