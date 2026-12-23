/* Solitaire Kopitiam (klondike, main sendiri): aturan murni tanpa DOM. Dipakai halaman dan uji Node (_uji/test_solitaire_inti.mjs).
   Kartu = angka 0..51: jenis*13 + nilai. Jenis 0 sekop, 1 hati, 2 keriting, 3 wajik (ganjil = merah). Nilai 0 = As ... 12 = Raja.
   Tumpukan: 0..6 lajur, 7 buangan, 8..11 fondasi (8 + jenis). Kartu teratas = unsur terakhir.
   Langkah disimpan sebagai angka: 0 = buka kartu sisa, selain itu kode(dari, ke, n). Permainan dibangun ulang dari benih + daftar langkah. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  // shortcut: simpanan dibatasi 5000 langkah (urungkan = main ulang dari awal), naikkan kalau ada pemain yang sampai ke sana.
  const CONFIG = { hadiah: false, buka: [1, 3], maksLangkah: 5000 };
  const BUANG = 7, FONDASI = 8;
  const jenis = (c) => Math.floor(c / 13), nilai = (c) => c % 13, merah = (c) => (jenis(c) & 1) === 1;
  const lajurKah = (t) => Number.isInteger(t) && t >= 0 && t < 7, fondasiKah = (t) => Number.isInteger(t) && t >= FONDASI && t < FONDASI + 4;

  // pengacak dari benih (mulberry32) supaya kocokan yang sama bisa diulang dan diuji
  function acak(benih) {
    let a = benih >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function kocok(benih) {
    const r = acak(benih), d = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)), x = d[i]; d[i] = d[j]; d[j] = x; }
    return d;
  }

  function baru(benih, buka) {
    if (!Number.isInteger(benih) || benih < 0 || benih > 0xFFFFFFFF) throw new Error("Benih harus bilangan bulat 0 sampai 4294967295");
    if (CONFIG.buka.indexOf(buka) < 0) throw new Error("Buka 1 atau 3 kartu");
    const d = kocok(benih), lajur = [], tutup = []; let k = 0;
    for (let i = 0; i < 7; i++) { lajur.push(d.slice(k, k + i + 1)); tutup.push(i); k += i + 1; }
    return { benih, buka, lajur, tutup, sisa: d.slice(k), buang: [], fondasi: [0, 0, 0, 0], langkah: [], selesai: false };
  }
  function salin(s) {
    return { benih: s.benih, buka: s.buka, lajur: s.lajur.map((l) => l.slice()), tutup: s.tutup.slice(), sisa: s.sisa.slice(), buang: s.buang.slice(), fondasi: s.fondasi.slice(), langkah: s.langkah.slice(), selesai: s.selesai };
  }
  const kode = (dari, ke, n) => 1 + (n - 1) + 13 * (ke + 12 * dari);
  function urai(k) { const x = k - 1; return { dari: Math.floor(x / 156), ke: Math.floor(x / 13) % 12, n: x % 13 + 1 }; }

  // kartu yang akan dipindah (urutan bawah ke atas), atau null kalau tidak ada / masih tertutup
  function kartuDari(s, dari, n) {
    if (!Number.isInteger(n) || n < 1) return null;
    if (lajurKah(dari)) { const l = s.lajur[dari]; return n <= l.length - s.tutup[dari] ? l.slice(l.length - n) : null; }
    if (n !== 1) return null;
    if (dari === BUANG) return s.buang.length ? [s.buang[s.buang.length - 1]] : null;
    if (fondasiKah(dari)) { const f = dari - FONDASI; return s.fondasi[f] ? [f * 13 + s.fondasi[f] - 1] : null; }
    return null;
  }
  function bisa(s, dari, ke, n) {
    if (s.selesai || dari === ke) return false;
    const k = kartuDari(s, dari, n); if (!k) return false;
    // fondasi: satu kartu, jenisnya sendiri, berurutan dari As
    if (fondasiKah(ke)) return n === 1 && !fondasiKah(dari) && jenis(k[0]) === ke - FONDASI && nilai(k[0]) === s.fondasi[ke - FONDASI];
    if (!lajurKah(ke)) return false;
    const l = s.lajur[ke]; if (!l.length) return nilai(k[0]) === 12; // lajur kosong hanya untuk Raja
    const t = l[l.length - 1]; return merah(t) !== merah(k[0]) && nilai(t) === nilai(k[0]) + 1;
  }
  function cekSelesai(s) { s.selesai = s.fondasi.every((x) => x === 13); return s.selesai; }

  function pindah(s, dari, ke, n) {
    if (!bisa(s, dari, ke, n)) return { ok: false, kartu: [], balik: -1, selesai: s.selesai };
    const k = kartuDari(s, dari, n); let balik = -1;
    if (lajurKah(dari)) {
      const l = s.lajur[dari]; l.length -= n;
      if (l.length && s.tutup[dari] === l.length) { s.tutup[dari]--; balik = l[l.length - 1]; } // kartu tertutup paling atas dibuka sendiri
    } else if (dari === BUANG) s.buang.pop(); else s.fondasi[dari - FONDASI]--;
    if (fondasiKah(ke)) s.fondasi[ke - FONDASI]++; else Array.prototype.push.apply(s.lajur[ke], k);
    s.langkah.push(kode(dari, ke, n));
    return { ok: true, kartu: k, balik, selesai: cekSelesai(s) };
  }
  // Buka kartu sisa (1 atau 3). Sisa habis: buangan dibalik jadi sisa lagi, tanpa batas.
  function tarik(s) {
    if (s.selesai || (!s.sisa.length && !s.buang.length)) return { ok: false, kartu: [], putar: false };
    s.langkah.push(0);
    if (!s.sisa.length) { s.sisa = s.buang.reverse(); s.buang = []; return { ok: true, kartu: [], putar: true }; }
    const k = [];
    for (let i = 0; i < s.buka && s.sisa.length; i++) { const c = s.sisa.pop(); s.buang.push(c); k.push(c); }
    return { ok: true, kartu: k, putar: false };
  }
  // m = { tarik: true } atau { dari, ke, n }
  function lakukan(s, m) { return m && m.tarik ? tarik(s) : m ? pindah(s, m.dari, m.ke, m.n) : { ok: false }; }

  // Bangun ulang dari simpanan. Benih, pilihan, atau satu langkah saja tidak sah: null (simpanan diabaikan).
  function dariLangkah(benih, buka, langkah) {
    if (!Array.isArray(langkah) || langkah.length > CONFIG.maksLangkah) return null;
    let s; try { s = baru(benih, buka); } catch (e) { return null; }
    for (const k of langkah) {
      if (!Number.isInteger(k) || k < 0 || k > kode(11, 11, 13)) return null;
      if (!lakukan(s, k === 0 ? { tarik: true } : urai(k)).ok) return null;
    }
    return s;
  }
  function urungkan(s) { return s.langkah.length ? dariLangkah(s.benih, s.buka, s.langkah.slice(0, -1)) : null; }

  // Tujuan sah untuk ketukan: fondasi dulu, lalu lajur. Lajur kosong dihitung sekali, dan Raja yang sudah di dasar lajur tidak ditawari pindah.
  function tujuan(s, dari, n) {
    const k = kartuDari(s, dari, n), out = []; if (!k || s.selesai) return out;
    const f = FONDASI + jenis(k[0]); if (bisa(s, dari, f, n)) out.push(f);
    const dasar = lajurKah(dari) && s.tutup[dari] === 0 && n === s.lajur[dari].length; let kosong = false;
    for (let j = 0; j < 7; j++) {
      if (!bisa(s, dari, j, n)) continue;
      if (!s.lajur[j].length) { if (dasar || kosong) continue; kosong = true; }
      out.push(j);
    }
    return out;
  }

  function keFondasi(s) {
    for (let d = 0; d <= BUANG; d++) { const k = kartuDari(s, d, 1); if (k && bisa(s, d, FONDASI + jenis(k[0]), 1)) return { dari: d, ke: FONDASI + jenis(k[0]), n: 1 }; }
    return null;
  }
  // Satu langkah berguna tanpa membuka kartu sisa. Tiap pilihan memajukan permainan, jadi mengikutinya terus tidak berputar-putar.
  function langkahBerguna(s) {
    let i, j, n, l;
    const f = keFondasi(s); if (f) return f;                                   // 1. naik ke fondasi
    for (let putaran = 0; putaran < 2; putaran++) for (i = 0; i < 7; i++) {      // 2. pindah seluruh deret: membuka kartu tertutup, lalu mengosongkan lajur
      l = s.lajur[i]; n = l.length - s.tutup[i];
      if (!n || (putaran === 0) !== (s.tutup[i] > 0) || (!s.tutup[i] && nilai(l[0]) === 12)) continue;
      for (j = 0; j < 7; j++) if (bisa(s, i, j, n)) return { dari: i, ke: j, n };
    }
    for (j = 0; j < 7; j++) if (bisa(s, BUANG, j, 1)) return { dari: BUANG, ke: j, n: 1 }; // 3. buangan turun ke lajur
    for (i = 0; i < 7; i++) {                                                    // 4. pecah deret supaya kartu di bawahnya bisa naik ke fondasi
      l = s.lajur[i];
      for (n = 1; n < l.length - s.tutup[i]; n++) {
        const bawah = l[l.length - n - 1]; if (nilai(bawah) !== s.fondasi[jenis(bawah)]) continue;
        for (j = 0; j < 7; j++) if (s.lajur[j].length && bisa(s, i, j, n)) return { dari: i, ke: j, n };
      }
    }
    return null;
  }
  // Petunjuk: langkah berguna; kalau tidak ada, "buka kartu sisa" asal di putaran sisa masih ada kartu yang terpakai. null = buntu.
  function petunjuk(s) {
    if (s.selesai) return null;
    const m = langkahBerguna(s); if (m) return m;
    const c = salin(s), batas = s.sisa.length + s.buang.length + 3;
    for (let i = 0; i < batas; i++) { if (!tarik(c).ok) return null; if (langkahBerguna(c)) return { tarik: true }; }
    return null;
  }

  // Selesaikan otomatis: semua kartu lajur sudah terbuka, tinggal menaikkan ke fondasi (sambil membuka sisa).
  function langkahOtomatis(s) {
    if (s.selesai || s.tutup.some(Boolean)) return null;
    return keFondasi(s) || (s.sisa.length || s.buang.length ? { tarik: true } : null);
  }
  function bisaOtomatis(s) {
    if (s.selesai || s.tutup.some(Boolean)) return false;
    const c = salin(s);
    for (let i = 0; i < 600 && !c.selesai; i++) { const m = langkahOtomatis(c); if (!m || !lakukan(c, m).ok) return false; }
    return c.selesai;
  }

  const api = { CONFIG, BUANG, FONDASI, jenis, nilai, merah, kocok, baru, salin, kode, urai, kartuDari, bisa, pindah, tarik, lakukan, dariLangkah, urungkan, tujuan, langkahBerguna, petunjuk, langkahOtomatis, bisaOtomatis };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SolInti = api;
})(typeof self !== "undefined" ? self : this);
