/* Balik Kartu Koi (reversi 8 x 8): aturan murni + lawan komputer, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_balik_inti.mjs).
   Aturan: bergantian menaruh satu kartu sehingga kartu lawan terjepit di antara kartu yang baru dan kartu sendiri (lurus atau serong);
   semua yang terjepit dibalik. Tidak bisa jalan = giliran dilewati. Papan penuh atau dua-duanya tidak bisa jalan = selesai; terbanyak menang.
   Sel 0..63 = baris * 8 + kolom. Pemain 1 = merah (jalan duluan), 2 = emas. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false };
  const ARAH = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

  function baru() {
    const papan = new Array(64).fill(0);
    papan[27] = papan[36] = 2; papan[28] = papan[35] = 1;
    return { papan, giliran: 1, langkah: [], oleh: [], selesai: false };
  }
  // kartu lawan yang terbalik kalau p menaruh di i, urut dari yang terdekat (untuk animasi menjalar). Kosong = langkah tidak sah.
  function balikP(b, i, p) {
    if (!Number.isInteger(i) || i < 0 || i > 63 || b[i]) return [];
    const r0 = i >> 3, c0 = i & 7, out = [];
    for (const [dr, dc] of ARAH) {
      const baris = []; let r = r0 + dr, c = c0 + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === 3 - p) { baris.push(r * 8 + c); r += dr; c += dc; }
      if (baris.length && r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === p) baris.forEach((x, n) => out.push([n, x]));
    }
    return out.sort((a, z) => a[0] - z[0]).map((x) => x[1]);
  }
  function sahP(b, p) { const out = []; for (let i = 0; i < 64; i++) if (!b[i] && balikP(b, i, p).length) out.push(i); return out; }
  function balikan(s, i, p) { return balikP(s.papan, i, p || s.giliran); }
  function sah(s, p) { return s.selesai ? [] : sahP(s.papan, p || s.giliran); }
  function skor(s) { const k = [0, 0, 0]; for (const x of s.papan) k[x]++; k[0] = 0; return k; }
  function pemenang(s) { const k = skor(s); return k[1] > k[2] ? 1 : k[2] > k[1] ? 2 : 0; }

  function taruh(s, i) {
    const p = s.giliran, balik = s.selesai ? [] : balikP(s.papan, i, p);
    if (!balik.length) return { ok: false, pemain: p, balik: [], lewat: false, selesai: s.selesai };
    s.papan[i] = p; balik.forEach((x) => { s.papan[x] = p; });
    s.langkah.push(i); s.oleh.push(p);
    let lewat = false;
    if (sahP(s.papan, 3 - p).length) s.giliran = 3 - p;
    else if (sahP(s.papan, p).length) lewat = true;   // lawan tidak bisa jalan: p jalan lagi
    else s.selesai = true;
    return { ok: true, pemain: p, balik, lewat, selesai: s.selesai };
  }

  // Bangun ulang dari daftar sel (lanjut setelah muat ulang, urungkan). Daftar rusak atau diubah = null.
  function dariLangkah(langkah) {
    if (!Array.isArray(langkah) || langkah.length > 60) return null;
    const s = baru();
    for (const i of langkah) if (!taruh(s, i).ok) return null;
    return s;
  }
  // Batalkan langkah terakhir. Dengan "aku": buang dulu semua langkah lawan di ujung, lalu satu langkahku (kembali ke giliranku).
  function urungkan(s, aku) {
    const L = s.langkah.slice(), O = s.oleh.slice();
    if (aku) while (O.length && O[O.length - 1] !== aku) { O.pop(); L.pop(); }
    if (!L.length) return null;
    L.pop();
    return dariLangkah(L);
  }

  /* ---------- lawan komputer ---------- */
  // nilai tempat: sudut tidak bisa dibalik lagi (tinggi); sebelah sudut memberi sudut ke lawan (buruk)
  const NILAI = [
    100, -20, 10, 5, 5, 10, -20, 100,
    -20, -50, -2, -2, -2, -2, -50, -20,
    10, -2, 1, 1, 1, 1, -2, 10,
    5, -2, 1, 0, 0, 1, -2, 5,
    5, -2, 1, 0, 0, 1, -2, 5,
    10, -2, 1, 1, 1, 1, -2, 10,
    -20, -50, -2, -2, -2, -2, -50, -20,
    100, -20, 10, 5, 5, 10, -20, 100];
  function nilai(b, p, nP, nL) { // nP, nL = jumlah langkah p dan lawannya
    let v = 5 * (nP - nL);
    for (let i = 0; i < 64; i++) if (b[i]) v += b[i] === p ? NILAI[i] : -NILAI[i];
    return v;
  }
  // negamax + pangkas alfa-beta, 3 lapis: cukup cepat untuk HP menengah (puluhan langkah sah x 3 lapis)
  function cari(b, p, dalam, alfa, beta) {
    const L = sahP(b, p);
    if (!L.length) {
      const LL = sahP(b, 3 - p);
      if (!LL.length) { let d = 0; for (const x of b) if (x) d += x === p ? 1 : -1; return d * 1000; } // selesai: selisih kartu
      return dalam <= 0 ? nilai(b, p, 0, LL.length) : -cari(b, 3 - p, dalam - 1, -beta, -alfa);        // lewat
    }
    if (dalam <= 0) return nilai(b, p, L.length, sahP(b, 3 - p).length);
    let terbaik = -Infinity;
    for (const i of L) {
      const c = b.slice(); c[i] = p; for (const x of balikP(b, i, p)) c[x] = p;
      const v = -cari(c, 3 - p, dalam - 1, -beta, -alfa);
      if (v > terbaik) terbaik = v;
      if (v > alfa) alfa = v;
      if (alfa >= beta) break;
    }
    return terbaik;
  }
  function langkahKomputer(s, tingkat, acak) {
    acak = acak || Math.random;
    const L = sah(s), p = s.giliran, b = s.papan;
    if (!L.length) return -1;
    const pilih = (a) => a[Math.floor(acak() * a.length)];
    if (tingkat === "mudah") return pilih(L);
    let terbaik = [], maks = -Infinity;
    for (const i of L) {
      const c = b.slice(); c[i] = p; for (const x of balikP(b, i, p)) c[x] = p;
      // + nilai tempat langkah ini: sudut diambil sekarang, bukan ditunda (pencarian 3 lapis menganggap "nanti juga bisa")
      const v = -cari(c, 3 - p, 2, -Infinity, Infinity) + NILAI[i];
      if (v > maks) { maks = v; terbaik = [i]; } else if (v === maks) terbaik.push(i);
    }
    return pilih(terbaik);
  }

  const api = { CONFIG, baru, balikan, sah, skor, pemenang, taruh, dariLangkah, urungkan, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BalikInti = api;
})(typeof window !== "undefined" ? window : globalThis);
