/* Silang Bulat Koi: aturan murni + lawan komputer, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_silang-bulat_inti.mjs).
   Aturan: bergantian menaruh satu bidak; satu baris, kolom, atau diagonal penuh milik sendiri (3 di papan 3x3, 4 di papan 4x4) menang ronde;
   papan penuh = ronde seri. Satu pertandingan = terbaik dari lima ronde; yang kalah ronde membuka ronde berikutnya.
   Pemain 1 = cup teh, pemain 2 = daun teratai. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, ukuran: [3, 4], ronde: 5 };

  const GARIS = {};
  function garis(n) {
    if (GARIS[n]) return GARIS[n];
    const semua = [], d1 = [], d2 = [];
    for (let r = 0; r < n; r++) {
      const baris = [], kolom = [];
      for (let c = 0; c < n; c++) { baris.push(r * n + c); kolom.push(c * n + r); }
      semua.push(baris, kolom); d1.push(r * n + r); d2.push(r * n + n - 1 - r);
    }
    semua.push(d1, d2);
    const lewat = []; for (let i = 0; i < n * n; i++) lewat.push(semua.filter((g) => g.indexOf(i) >= 0));
    return (GARIS[n] = { semua, lewat });
  }
  function garisMenang(papan, n, i) {
    const p = papan[i];
    for (const g of garis(n).lewat[i]) if (g.every((k) => papan[k] === p)) return g;
    return null;
  }

  function baru(n, mulai) { return { n, papan: new Array(n * n).fill(0), giliran: mulai === 2 ? 2 : 1, langkah: [], selesai: null }; }

  function taruh(s, i) {
    if (s.selesai || !Number.isInteger(i) || i < 0 || i >= s.n * s.n || s.papan[i] !== 0) return { ok: false, menang: null, seri: false };
    const p = s.giliran;
    s.papan[i] = p; s.langkah.push(i);
    const g = garisMenang(s.papan, s.n, i), menang = g ? { pemain: p, garis: g.slice() } : null;
    const seri = !menang && s.langkah.length === s.n * s.n;
    if (menang) s.selesai = { menang }; else if (seri) s.selesai = { seri: true };
    s.giliran = 3 - p;
    return { ok: true, menang, seri };
  }

  // Batalkan sampai k langkah terakhir. Mengembalikan jumlah yang benar-benar dibatalkan.
  function urungkan(s, k) {
    let n = 0;
    while (n < k && s.langkah.length) { s.papan[s.langkah.pop()] = 0; s.giliran = 3 - s.giliran; n++; }
    if (n) s.selesai = null;
    return n;
  }

  // Bangun ulang dari daftar langkah (lanjut setelah muat ulang). Daftar rusak atau diubah = null.
  function dariLangkah(n, langkah, mulai) {
    if (CONFIG.ukuran.indexOf(n) < 0 || (mulai !== 1 && mulai !== 2) || !Array.isArray(langkah) || langkah.length > n * n) return null;
    const s = baru(n, mulai);
    for (const i of langkah) if (!taruh(s, i).ok) return null;
    return s;
  }

  /* ---------- pertandingan: terbaik dari lima ronde ---------- */
  function tandingBaru() { return { skor: [0, 0], ronde: 0, mulai: 1 }; }
  // Catat ronde yang sudah selesai. Yang kalah membuka ronde berikutnya; kalau seri, pembukanya bergantian.
  function catatRonde(t, s) {
    if (!s.selesai) return t;
    const pembuka = s.langkah.length % 2 ? 3 - s.giliran : s.giliran; // giliran sudah berpindah tiap langkah
    t.ronde++;
    if (s.selesai.menang) { const w = s.selesai.menang.pemain; t.skor[w - 1]++; t.mulai = 3 - w; }
    else t.mulai = 3 - pembuka;
    return t;
  }
  // null = masih berjalan. Selesai begitu selisih skor tidak terkejar lagi atau lima ronde habis.
  function hasilTanding(t) {
    const a = t.skor[0], b = t.skor[1], sisa = CONFIG.ronde - t.ronde;
    if (Math.abs(a - b) <= sisa && sisa > 0) return null;
    return a === b ? { seri: true } : { menang: a > b ? 1 : 2 };
  }
  // Simpanan pertandingan yang masih berjalan: bentuk dan isinya masuk akal.
  function tandingSah(t) {
    if (!t || !Array.isArray(t.skor) || t.skor.length !== 2) return false;
    const bulat = (v) => Number.isInteger(v) && v >= 0;
    if (!bulat(t.skor[0]) || !bulat(t.skor[1]) || !bulat(t.ronde) || t.ronde >= CONFIG.ronde || t.skor[0] + t.skor[1] > t.ronde) return false;
    return (t.mulai === 1 || t.mulai === 2) && hasilTanding(t) === null;
  }

  /* ---------- lawan komputer ---------- */
  function kosong(papan) { const o = []; for (let i = 0; i < papan.length; i++) if (!papan[i]) o.push(i); return o; }
  // Kotak yang langsung memenangkan p, atau -1.
  function kotakMenang(papan, n, p) {
    for (const g of garis(n).semua) {
      let punya = 0, lowong = -1;
      for (const k of g) { if (papan[k] === p) punya++; else if (!papan[k]) lowong = k; }
      if (punya === n - 1 && lowong >= 0) return lowong;
    }
    return -1;
  }
  // Perkiraan saat pencarian berhenti (hanya papan 4x4): garis yang masih terbuka, makin terisi makin berharga.
  function taksir(papan, n, p) {
    let v = 0;
    for (const g of garis(n).semua) {
      let aku = 0, dia = 0;
      for (const k of g) { if (papan[k] === p) aku++; else if (papan[k]) dia++; }
      if (!dia) v += aku * aku; else if (!aku) v -= dia * dia;
    }
    return v;
  }
  // Nilai papan untuk p yang akan melangkah; "terakhir" = kotak yang baru diisi lawannya.
  function cari(papan, n, p, terakhir, sisa, kedalaman, a, b) {
    if (garisMenang(papan, n, terakhir)) return kedalaman - 1000; // lawan baru saja menang; kalah lebih lambat lebih baik
    const k = kosong(papan);
    if (!k.length) return 0;
    if (!sisa) return taksir(papan, n, p);
    for (const i of k) {
      papan[i] = p;
      const v = -cari(papan, n, 3 - p, i, sisa - 1, kedalaman + 1, -b, -a);
      papan[i] = 0;
      if (v > a) a = v;
      if (a >= b) break;
    }
    return a;
  }
  // shortcut: papan 4x4 dicari sedalam 6 langkah saja (bukan sampai habis) supaya tetap cepat di HP; cukup untuk melihat ancaman ganda.
  // Kalau kelak ada papan lebih besar atau komputer 4x4 terbukti bisa dikalahkan, tambah tabel posisi dan cari lebih dalam.
  function terbaik(s, acak) {
    const n = s.n, papan = s.papan.slice(), p = s.giliran, k = kosong(papan);
    if (k.length === n * n && n > 3) { const t = [5, 6, 9, 10]; return t[Math.floor(acak() * t.length)]; }
    let nilai = -Infinity, pilihan = [];
    for (const i of k) {
      papan[i] = p;
      const v = -cari(papan, n, 3 - p, i, n === 3 ? 9 : 5, 1, -Infinity, -(nilai - 1));
      papan[i] = 0;
      if (v > nilai) { nilai = v; pilihan = [i]; } else if (v === nilai) pilihan.push(i);
    }
    return pilihan[Math.floor(acak() * pilihan.length)];
  }

  // mudah: 6 dari 10 langkah asal pilih (sering melewatkan ancaman). sedang: menang, kalau tidak tutup, kalau tidak acak. sulit: pencarian.
  function langkahKomputer(s, tingkat, acak) {
    acak = acak || Math.random;
    const k = kosong(s.papan), asal = () => k[Math.floor(acak() * k.length)];
    if (!k.length || s.selesai) return -1;
    if (tingkat === "sulit") return terbaik(s, acak);
    if (tingkat === "mudah" && acak() < 0.6) return asal();
    const menang = kotakMenang(s.papan, s.n, s.giliran); if (menang >= 0) return menang;
    const tutup = kotakMenang(s.papan, s.n, 3 - s.giliran); if (tutup >= 0) return tutup;
    return asal();
  }

  const api = { CONFIG, baru, taruh, urungkan, dariLangkah, tandingBaru, catatRonde, hasilTanding, tandingSah, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SilangInti = api;
})(typeof window !== "undefined" ? window : globalThis);
