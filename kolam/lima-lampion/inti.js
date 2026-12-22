/* Lima Lampion (gomoku bebas): aturan murni + lawan komputer, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_lima_inti.mjs).
   Aturan: bergantian menaruh satu lampion; lima ATAU LEBIH sejajar (datar, tegak, miring) menang; papan penuh = seri.
   Pemain 1 = merah (jalan duluan), pemain 2 = emas. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, ukuran: [13, 15] };
  const ARAH = [[0, 1], [1, 0], [1, 1], [1, -1]];

  function baru(n) { return { n, papan: new Array(n * n).fill(0), giliran: 1, langkah: [], selesai: null }; }

  // Sel berwarna p yang bersambung dari (r,c) ke arah (dr,dc), tidak termasuk (r,c) sendiri.
  function deret(s, r, c, dr, dc, p) {
    const n = s.n, out = [];
    for (let k = 1; k < n; k++) {
      const y = r + dr * k, x = c + dc * k;
      if (y < 0 || x < 0 || y >= n || x >= n || s.papan[y * n + x] !== p) break;
      out.push(y * n + x);
    }
    return out;
  }
  function kosong(s, r, c) { return r >= 0 && c >= 0 && r < s.n && c < s.n && s.papan[r * s.n + c] === 0; }

  function taruh(s, i) {
    if (s.selesai || !Number.isInteger(i) || i < 0 || i >= s.n * s.n || s.papan[i] !== 0) return { ok: false, menang: null, seri: false };
    const p = s.giliran, r = Math.floor(i / s.n), c = i % s.n;
    s.papan[i] = p; s.langkah.push(i);
    let menang = null;
    for (const [dr, dc] of ARAH) {
      const garis = deret(s, r, c, -dr, -dc, p).reverse().concat([i], deret(s, r, c, dr, dc, p));
      if (garis.length >= 5) { menang = { pemain: p, garis }; break; }
    }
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
  function dariLangkah(n, langkah) {
    if (!Number.isInteger(n) || n < 5 || n > 19 || !Array.isArray(langkah) || langkah.length > n * n) return null;
    const s = baru(n);
    for (const i of langkah) if (!taruh(s, i).ok) return null;
    return s;
  }

  /* ---------- lawan komputer: nilai tiap titik kosong dari barisan yang terbentuk ---------- */
  // Nilai menaruh p di (r,c): panjang barisan yang terbentuk + berapa ujungnya yang masih terbuka.
  function nilai(s, r, c, p) {
    let total = 0, terbaik = 0;
    for (const [dr, dc] of ARAH) {
      const a = deret(s, r, c, -dr, -dc, p).length, b = deret(s, r, c, dr, dc, p).length, len = a + b + 1;
      const buka = (kosong(s, r - dr * (a + 1), c - dc * (a + 1)) ? 1 : 0) + (kosong(s, r + dr * (b + 1), c + dc * (b + 1)) ? 1 : 0);
      let v;
      if (len >= 5) v = 100000;
      else if (!buka) v = 0;
      else if (len === 4) v = buka === 2 ? 10000 : 1000;
      else if (len === 3) v = buka === 2 ? 1000 : 100;
      else if (len === 2) v = buka === 2 ? 100 : 10;
      else v = buka;
      total += v; if (v > terbaik) terbaik = v;
    }
    return { total, terbaik };
  }

  function langkahKomputer(s, tingkat, acak) {
    acak = acak || Math.random;
    const n = s.n, aku = s.giliran, lawan = 3 - aku, tengah = Math.floor(n / 2);
    const calon = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (s.papan[r * n + c]) continue;
      let dekat = false;
      for (let y = Math.max(0, r - 2); y <= Math.min(n - 1, r + 2) && !dekat; y++)
        for (let x = Math.max(0, c - 2); x <= Math.min(n - 1, c + 2); x++) if (s.papan[y * n + x]) { dekat = true; break; }
      if (!dekat) continue;
      const serang = nilai(s, r, c, aku), tahan = nilai(s, r, c, lawan);
      calon.push({ i: r * n + c, serang, tahan, skor: serang.total * 1.1 + tahan.total, jarak: Math.abs(r - tengah) + Math.abs(c - tengah) });
    }
    if (!calon.length) return s.papan[tengah * n + tengah] ? s.papan.indexOf(0) : tengah * n + tengah; // papan kosong: mulai di tengah
    const urut = (f) => calon.slice().sort((a, b) => f(b) - f(a) || a.jarak - b.jarak)[0];
    // 1. bisa menang sekarang; 2. lawan bisa menang di langkah berikutnya: potong. Dua-duanya berlaku untuk semua tingkat.
    const menang = urut((x) => x.serang.terbaik);
    if (menang.serang.terbaik >= 100000) return menang.i;
    const bahaya = urut((x) => x.tahan.terbaik);
    if (bahaya.tahan.terbaik >= 100000) return bahaya.i;
    if (tingkat === "mudah") {
      // mudah: pilih acak dari lima calon terbaik (sering melewatkan tiga terbuka lawan)
      const atas = calon.slice().sort((a, b) => b.skor - a.skor || a.jarak - b.jarak).slice(0, 5);
      return atas[Math.floor(acak() * atas.length)].i;
    }
    // sedang: buat empat terbuka sendiri, kalau tidak ada ambil nilai gabungan tertinggi (ini juga memotong tiga terbuka lawan)
    if (menang.serang.terbaik >= 10000) return menang.i;
    return urut((x) => x.skor).i;
  }

  const api = { CONFIG, baru, taruh, urungkan, dariLangkah, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LimaInti = api;
})(typeof window !== "undefined" ? window : globalThis);
