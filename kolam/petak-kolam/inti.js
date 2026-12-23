/* Petak Kolam (kotak-titik / dots and boxes): aturan murni + lawan komputer, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_petak_inti.mjs).
   Aturan: bergantian menarik satu garis di antara dua titik bersebelahan. Yang menutup sisi keempat sebuah petak mendapat petak itu
   dan WAJIB jalan lagi. Semua garis terisi = selesai; petak terbanyak menang.
   Nomor garis: 0..H-1 mendatar (baris titik r, kolom c -> r*n+c), lalu H.. tegak (baris r, kolom titik c -> H + r*(n+1)+c), H = n*(n+1). */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, ukuran: [3, 4, 5] };

  function baru(n) {
    if (!Number.isInteger(n) || n < 2 || n > 8) throw new Error("Ukuran papan 2 sampai 8 petak");
    return { n, garis: new Array(2 * n * (n + 1)).fill(0), kotak: new Array(n * n).fill(0), giliran: 1, skor: [0, 0, 0], langkah: [], oleh: [], selesai: false };
  }
  // empat garis sebuah petak: atas, bawah, kiri, kanan
  function sisi(n, k) { const r = Math.floor(k / n), c = k % n, H = n * (n + 1); return [r * n + c, (r + 1) * n + c, H + r * (n + 1) + c, H + r * (n + 1) + c + 1]; }
  // petak yang menempel pada sebuah garis (1 di tepi, 2 di dalam)
  function kotakDi(n, e) {
    const H = n * (n + 1), out = [];
    if (e < H) { const r = Math.floor(e / n), c = e % n; if (r > 0) out.push((r - 1) * n + c); if (r < n) out.push(r * n + c); }
    else { const x = e - H, r = Math.floor(x / (n + 1)), c = x % (n + 1); if (c > 0) out.push(r * n + c - 1); if (c < n) out.push(r * n + c); }
    return out;
  }
  function terisi(s, k) { return sisi(s.n, k).reduce((a, e) => a + (s.garis[e] ? 1 : 0), 0); }

  function tarik(s, e) {
    if (s.selesai || !Number.isInteger(e) || e < 0 || e >= s.garis.length || s.garis[e]) return { ok: false, pemain: s.giliran, kotak: [], lagi: false, selesai: s.selesai };
    const p = s.giliran;
    s.garis[e] = p; s.langkah.push(e); s.oleh.push(p);
    const dapat = kotakDi(s.n, e).filter((k) => !s.kotak[k] && terisi(s, k) === 4);
    dapat.forEach((k) => { s.kotak[k] = p; }); s.skor[p] += dapat.length;
    s.selesai = s.langkah.length === s.garis.length;
    if (!dapat.length) s.giliran = 3 - p;
    return { ok: true, pemain: p, kotak: dapat, lagi: dapat.length > 0 && !s.selesai, selesai: s.selesai };
  }
  function pemenang(s) { return s.skor[1] > s.skor[2] ? 1 : s.skor[2] > s.skor[1] ? 2 : 0; }

  // Bangun ulang dari daftar garis (lanjut setelah muat ulang, urungkan). Daftar rusak atau diubah = null.
  function dariLangkah(n, langkah) {
    if (!Array.isArray(langkah)) return null;
    let s; try { s = baru(n); } catch (e) { return null; }
    if (langkah.length > s.garis.length) return null;
    for (const e of langkah) if (!tarik(s, e).ok) return null;
    return s;
  }
  // Batalkan langkah terakhir. Dengan "aku": buang dulu semua langkah lawan di ujung, lalu satu langkahku (kembali ke giliranku).
  function urungkan(s, aku) {
    const L = s.langkah.slice(), O = s.oleh.slice();
    if (aku) while (O.length && O[O.length - 1] !== aku) { O.pop(); L.pop(); }
    if (!L.length) return null;
    L.pop();
    return dariLangkah(s.n, L);
  }

  /* ---------- lawan komputer ---------- */
  function cariTutup(s) { for (let e = 0; e < s.garis.length; e++) if (!s.garis[e] && kotakDi(s.n, e).some((k) => terisi(s, k) === 3)) return e; return -1; }
  function salin(s) { return { n: s.n, garis: s.garis.slice(), kotak: s.kotak.slice(), giliran: s.giliran, skor: s.skor.slice(), langkah: s.langkah.slice(), oleh: s.oleh.slice(), selesai: s.selesai }; }

  function langkahKomputer(s, tingkat, acak) {
    acak = acak || Math.random;
    const n = s.n, bebas = [];
    for (let e = 0; e < s.garis.length; e++) if (!s.garis[e]) bebas.push(e);
    if (!bebas.length) return -1;
    const pilih = (a) => a[Math.floor(acak() * a.length)];
    // 1. ada petak yang tinggal satu sisi: tutup (semua tingkat)
    const tutup = bebas.filter((e) => kotakDi(n, e).some((k) => terisi(s, k) === 3));
    if (tutup.length) return pilih(tutup);
    // 2. garis aman = tidak membuat petak bersisi tiga untuk lawan
    const aman = bebas.filter((e) => kotakDi(n, e).every((k) => terisi(s, k) < 2));
    if (tingkat === "mudah") return aman.length && acak() < 0.5 ? pilih(aman) : pilih(bebas); // mudah: separuh waktu asal tarik
    if (aman.length) return pilih(aman);
    // 3. tidak ada yang aman: lepaskan rantai terpendek (hitung berapa petak yang bisa langsung diambil lawan)
    let terbaik = [], min = Infinity;
    for (const e of bebas) {
      const t = salin(s); tarik(t, e);
      let rugi = 0;
      for (let x = cariTutup(t); x >= 0; x = cariTutup(t)) rugi += tarik(t, x).kotak.length;
      if (rugi < min) { min = rugi; terbaik = [e]; } else if (rugi === min) terbaik.push(e);
    }
    return pilih(terbaik);
  }

  const api = { CONFIG, baru, sisi, kotakDi, terisi, tarik, pemenang, dariLangkah, urungkan, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PetakInti = api;
})(typeof window !== "undefined" ? window : globalThis);
