/* Cari Kata Teh: aturan murni + pembuat kisi dari benih, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_cari-kata_inti.mjs).
   Kisi = huruf berurutan baris demi baris. Kata disembunyikan lurus; sisa kotak diisi huruf acak.
   Kisi ditolak dan dibuat ulang bila memuat kata kasar (LARANGAN) di arah mana pun, atau bila satu kata daftar muncul lebih dari sekali. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Waktu dan bintang tidak pernah ditukar poin atau uang.
  const MAJU = [[0, 1], [1, 0]], MIRING = [[1, 1], [-1, 1]], MUNDUR = [[0, -1], [-1, 0], [-1, -1], [1, -1]];
  const CONFIG = { hadiah: false, tingkat: {
    mudah: { baris: 8, kolom: 8, kata: 6, arah: MAJU, detik: 90 },
    sedang: { baris: 10, kolom: 10, kata: 8, arah: MAJU.concat(MIRING), detik: 180 },
    sulit: { baris: 12, kolom: 10, kata: 10, arah: MAJU.concat(MIRING, MUNDUR), detik: 300 } } };
  const D8 = MAJU.concat(MIRING, MUNDUR);

  const TEMA = {
    teh: { nama: "Teh dan kopitiam", kata: ("TEH TARIK GULA SUSU KOPI ROTI CANGKIR SEDUH DAUN MELATI TEKO GELAS SENDOK MANIS HANGAT PANAS DINGIN SARAPAN MENTEGA TELUR " +
      "PANGGANG BAKAR KUKUS AROMA WANGI PEKAT KENTAL TUANG SARING CELUP RACIK MEJA KURSI WARUNG KEDAI POCI TATAKAN JAHE SEREH PANDAN MADU REMPAH CENGKEH LEMON JERUK PUCUK PETIK KEBUN NAMPAN TERMOS ADUK").split(" ") },
    samarinda: { nama: "Samarinda dan Kalimantan", kata: ("MAHAKAM TEPIAN PESUT SARUNG AMPLANG ULIN ENGGANG SUNGAI PERAHU KETINTING JEMBATAN MANDAU TENUN MANIK ROTAN HUTAN BORNEO RAWA DERMAGA PASAR " +
      "TONGKANG KAPAL LAMIN ANGGREK BEKANTAN ORANGUTAN DURIAN CEMPEDAK KERUPUK PATIN HARUAN UDANG TAMBANG LADANG DAMAR GAHARU MERANTI BAKAU NIPAH RUMBIA SAMPAN DAYUNG MUARA HULU HILIR DELTA SAMARINDA BUKIT").split(" ") },
    kolam: { nama: "Kolam dan koi", kata: ("KOI KOLAM TERATAI RIAK SISIK LAMPION SIRIP EKOR INSANG AIR BATU LUMUT JARING PAKAN PELET BENING JERNIH ARUS OMBAK GELEMBUNG " +
      "PANCURAN TITIAN TAMAN BAMBU KERIKIL PASIR CAPUNG SUNGUT CORAK BELANG MERAH PUTIH EMAS JINGGA RENANG SELAM TENANG TEDUH KAIL UMPAN EMBUN HUJAN PERCIK KECIPAK BAYANG TEPI BUNGA KELOPAK AKAR POMPA").split(" ") }
  };
  // Makian umum. Pendek saja: kisi hanya perlu bersih dari kata yang langsung terbaca kasar.
  const LARANGAN = ("ANJING ANJIR ANJAY ASU BABI BANGSAT BAJINGAN BANCI BENCONG BEGO BODOH BOKEP BRENGSEK COLI ENTOT GILA GOBLOK IDIOT ITIL JANCOK JANCUK JEMBUT KAMPRET KEPARAT KONTOL LONTE MEMEK MONYET " +
    "NGENTOT NGEWE PANTEK PELER PEPEK PEREK PORNO PUKI SANGE SETAN SIAL SINTING TAI TETEK TOLOL TEMPIK BITCH FUCK SHIT SEKS SEX").split(" ");
  // Huruf pengisi, kira-kira sesering huruf bahasa Indonesia supaya kisi tidak penuh Q dan X.
  const ISIAN = "AAAAAAAAEEEEIIIINNNNNKKKTTTRRRSSSUUUMMMLLOOODDPPBBGGHHJCYW";

  // pengacak dari benih (mulberry32)
  function acak(benih) {
    let a = benih >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function kocok(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const balik = (w) => w.split("").reverse().join("");
  function selKata(k, kolom) { const o = []; for (let j = 0; j < k.kata.length; j++) o.push((k.r + k.dr * j) * kolom + k.c + k.dc * j); return o; }

  // Semua kemunculan `kata` di 8 arah, masing-masing sebagai daftar sel.
  function temukan(huruf, baris, kolom, kata) {
    const out = [], n = kata.length;
    for (let r = 0; r < baris; r++) for (let c = 0; c < kolom; c++) {
      if (huruf[r * kolom + c] !== kata[0]) continue;
      for (const [dr, dc] of D8) {
        const er = r + dr * (n - 1), ec = c + dc * (n - 1);
        if (er < 0 || ec < 0 || er >= baris || ec >= kolom) continue;
        let j = 1; while (j < n && huruf[(r + dr * j) * kolom + c + dc * j] === kata[j]) j++;
        if (j === n) { const sel = []; for (j = 0; j < n; j++) sel.push((r + dr * j) * kolom + c + dc * j); out.push(sel); }
      }
    }
    return out;
  }
  // Kata kasar pertama yang terbaca di kisi, atau null. Yang seluruhnya berada di dalam SATU kata daftar tidak dihitung
  // (TAI di dalam TERATAI: pemain membaca TERATAI).
  function kotor(huruf, baris, kolom, kata) {
    const milik = (kata || []).map((k) => selKata(k, kolom));
    for (const w of LARANGAN) for (const sel of temukan(huruf, baris, kolom, w))
      if (!milik.some((m) => sel.every((i) => m.indexOf(i) >= 0))) return w;
    return null;
  }

  function pilihKata(bank, n, maks, rnd) {
    const out = [];
    for (const w of kocok(bank, rnd)) {
      if (w.length > maks) continue;
      // KOI di dalam KOIN akan terbaca dua kali, jadi kata yang saling memuat tidak dipakai bersama
      if (out.some((x) => x.includes(w) || w.includes(x) || x.includes(balik(w)) || w.includes(balik(x)))) continue;
      out.push(w); if (out.length === n) break;
    }
    return out;
  }
  function susun(cfg, kata, rnd) {
    const B = cfg.baris, K = cfg.kolom, g = new Array(B * K).fill(""), letak = {};
    for (const w of kata.slice().sort((a, b) => b.length - a.length)) {
      let ok = false;
      for (let coba = 0; coba < 200 && !ok; coba++) {
        const [dr, dc] = cfg.arah[Math.floor(rnd() * cfg.arah.length)], r = Math.floor(rnd() * B), c = Math.floor(rnd() * K);
        const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
        if (er < 0 || ec < 0 || er >= B || ec >= K) continue;
        let j = 0; while (j < w.length && (g[(r + dr * j) * K + c + dc * j] === "" || g[(r + dr * j) * K + c + dc * j] === w[j])) j++;
        if (j < w.length) continue;
        for (j = 0; j < w.length; j++) g[(r + dr * j) * K + c + dc * j] = w[j];
        letak[w] = { kata: w, r, c, dr, dc }; ok = true;
      }
      if (!ok) return null;
    }
    return { g, kata: kata.map((w) => letak[w]) };
  }

  // Kisi baru. Benih + tingkat yang sama selalu menghasilkan tema, kisi, dan daftar kata yang sama.
  function baru(tingkat, benih) {
    const cfg = CONFIG.tingkat[tingkat], rnd = acak(benih), kunci = Object.keys(TEMA), tema = kunci[Math.floor(rnd() * kunci.length)];
    for (;;) { // selalu berakhir: kisi bersih jauh lebih sering daripada yang ditolak (uji: 300 benih per tingkat)
      const dasar = susun(cfg, pilihKata(TEMA[tema].kata, cfg.kata, Math.min(cfg.baris, cfg.kolom), rnd), rnd);
      if (!dasar) continue;
      for (let isi = 0; isi < 12; isi++) {
        const huruf = dasar.g.map((h) => h || ISIAN[Math.floor(rnd() * ISIAN.length)]).join("");
        if (kotor(huruf, cfg.baris, cfg.kolom, dasar.kata)) continue;
        if (dasar.kata.some((k) => temukan(huruf, cfg.baris, cfg.kolom, k.kata).length !== 1)) continue;
        return { tingkat, benih, tema, baris: cfg.baris, kolom: cfg.kolom, huruf, kata: dasar.kata, ketemu: [], petunjuk: 0, detik: 0 };
      }
    }
  }

  const bulat = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  // Sel dari a ke b bila segaris lurus (8 arah), selain itu null.
  function lintasan(a, b, baris, kolom) {
    const n = baris * kolom; if (!bulat(a, 0, n - 1) || !bulat(b, 0, n - 1)) return null;
    const r0 = Math.floor(a / kolom), c0 = a % kolom, dr = Math.floor(b / kolom) - r0, dc = b % kolom - c0, p = Math.max(Math.abs(dr), Math.abs(dc));
    if (dr && dc && Math.abs(dr) !== Math.abs(dc)) return null;
    const out = []; for (let j = 0; j <= p; j++) out.push((r0 + Math.sign(dr) * j) * kolom + c0 + Math.sign(dc) * j);
    return out;
  }
  // Ujung sorotan saat diseret: dari sel a ke arah lurus yang paling dekat dengan posisi jari (r, c boleh di luar kisi).
  const PUTAR = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
  function jepit(a, r, c, baris, kolom) {
    const r0 = Math.floor(a / kolom), c0 = a % kolom, dr = r - r0, dc = c - c0;
    if (!dr && !dc) return a;
    const [ar, ac] = PUTAR[(Math.round(Math.atan2(dr, dc) / (Math.PI / 4)) + 8) % 8];
    let p = Math.max(Math.abs(dr), Math.abs(dc));
    while (p > 0 && (r0 + ar * p < 0 || r0 + ar * p >= baris || c0 + ac * p < 0 || c0 + ac * p >= kolom)) p--;
    return (r0 + ar * p) * kolom + c0 + ac * p;
  }

  const selesai = (s) => s.ketemu.length === s.kata.length;
  // Pilihan dari sel a ke sel b. Cocok bila tepat menutup satu kata yang belum ketemu (boleh diseret dari huruf terakhir).
  function tandai(s, a, b) {
    const jalur = lintasan(a, b, s.baris, s.kolom); if (!jalur) return { ok: false };
    for (let i = 0; i < s.kata.length; i++) {
      if (s.ketemu.indexOf(i) >= 0 || s.kata[i].kata.length !== jalur.length) continue;
      const sel = selKata(s.kata[i], s.kolom);
      if ((sel[0] === a && sel[sel.length - 1] === b) || (sel[0] === b && sel[sel.length - 1] === a)) { s.ketemu.push(i); return { ok: true, i, sel }; }
    }
    return { ok: false };
  }
  // Sel huruf pertama kata pertama yang belum ketemu (-1 bila sudah semua). Tiap petunjuk mengurangi satu bintang.
  function petunjuk(s) {
    for (let i = 0; i < s.kata.length; i++) if (s.ketemu.indexOf(i) < 0) { s.petunjuk++; return s.kata[i].r * s.kolom + s.kata[i].c; }
    return -1;
  }
  function bintang(s) { return Math.max(1, 3 - s.petunjuk - (s.detik > CONFIG.tingkat[s.tingkat].detik ? 1 : 0)); }
  function ulang(s) { return Object.assign({}, s, { ketemu: [], petunjuk: 0, detik: 0 }); }

  function simpanan(s) { return { v: 1, tingkat: s.tingkat, benih: s.benih, tema: s.tema, ketemu: s.ketemu.slice(), petunjuk: s.petunjuk, detik: s.detik }; }
  // Simpanan dari HP: bentuk dan isinya diperiksa, kisi dihitung ulang dari benih. Rusak atau diubah = null.
  function dariSimpanan(d) {
    if (!d || typeof d !== "object" || d.v !== 1 || !Object.prototype.hasOwnProperty.call(CONFIG.tingkat, d.tingkat)) return null;
    if (!bulat(d.benih, 0, 4294967295) || !bulat(d.petunjuk, 0, 999) || !bulat(d.detik, 0, 86400) || !Array.isArray(d.ketemu)) return null;
    const s = baru(d.tingkat, d.benih);
    if (d.tema !== s.tema || d.ketemu.length > s.kata.length) return null;
    for (const i of d.ketemu) { if (!bulat(i, 0, s.kata.length - 1) || s.ketemu.indexOf(i) >= 0) return null; s.ketemu.push(i); }
    s.petunjuk = d.petunjuk; s.detik = d.detik;
    return s;
  }

  const api = { CONFIG, TEMA, LARANGAN, baru, kotor, lintasan, jepit, tandai, petunjuk, bintang, selesai, ulang, simpanan, dariSimpanan, selKata };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CariKataInti = api;
})(typeof window !== "undefined" ? window : globalThis);
