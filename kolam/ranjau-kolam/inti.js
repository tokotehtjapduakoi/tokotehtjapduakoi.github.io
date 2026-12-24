/* Ranjau Kolam: aturan murni, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_ranjau-kolam_inti.mjs).
   Kolam berisi kail tersembunyi. Buka semua petak air tanpa kena kail. Angka = jumlah kail di delapan petak sekeliling.
   Kail ditaruh SESUDAH ketukan pertama (dari benih), jadi ketukan pertama dan sekelilingnya selalu aman.
   Simpanan hanya memuat benih + ukuran + ketukan pertama + daftar buka/tanda; posisi kail selalu dihitung ulang. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, tingkat: {
    mudah: { k: 8, b: 8, n: 8 }, sedang: { k: 9, b: 11, n: 16 }, sulit: { k: 10, b: 14, n: 28 } } };
  const punya = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const bulat = (v, min, maks) => Number.isInteger(v) && v >= min && v <= maks;

  function acak32(a) { // mulberry32
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function tetangga(k, b, i) {
    const r = Math.floor(i / k), c = i % k, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const y = r + dr, x = c + dc;
      if ((dr || dc) && y >= 0 && x >= 0 && y < b && x < k) out.push(y * k + x);
    }
    return out;
  }
  const sekitar = (s, i) => tetangga(s.k, s.b, i);

  function baru(tingkat, benih) {
    const t = CONFIG.tingkat[tingkat];
    return { tingkat, k: t.k, b: t.b, n: t.n, benih: benih >>> 0, awal: -1, kail: null, angka: null,
      buka: new Array(t.k * t.b).fill(0), tanda: new Array(t.k * t.b).fill(0), selesai: null, kena: -1, detik: 0, petunjuk: 0, ulang: false };
  }
  // pasang kail di indeks tertentu (juga dipakai uji untuk papan buatan tangan)
  function _pasang(s, daftar, awal) {
    const n = s.k * s.b;
    s.kail = new Array(n).fill(0); daftar.forEach((i) => { s.kail[i] = 1; });
    s.angka = s.kail.map((_, i) => sekitar(s, i).reduce((x, j) => x + s.kail[j], 0));
    s.buka = new Array(n).fill(0); s.tanda = new Array(n).fill(0); s.awal = awal; s.selesai = null; s.kena = -1;
  }
  function kailDariBenih(s, awal) {
    const aman = new Set(sekitar(s, awal).concat([awal])), calon = [], r = acak32(s.benih);
    for (let i = 0; i < s.k * s.b; i++) if (!aman.has(i)) calon.push(i);
    for (let x = 0; x < s.n; x++) { const y = x + Math.floor(r() * (calon.length - x)), t = calon[x]; calon[x] = calon[y]; calon[y] = t; }
    return calon.slice(0, s.n);
  }
  function tertutup(s) { let t = 0; for (let i = 0; i < s.buka.length; i++) if (!s.buka[i]) t++; return t; }
  function sisaKail(s) { return s.n - s.tanda.reduce((x, y) => x + y, 0); }

  // buka banyak petak sekaligus (ketukan biasa = satu, ketuk angka = beberapa); nol merambat. terbuka = [{i, jarak}] urut gelombang
  function bukaBanyak(s, mulai) {
    const terbuka = [], antre = [];
    let kena = -1;
    mulai.forEach((i) => { if (s.kail[i]) { if (kena < 0) kena = i; } else if (!s.buka[i]) { s.buka[i] = 1; antre.push({ i, jarak: 0 }); } });
    if (kena >= 0) { s.selesai = "kalah"; s.kena = kena; s.buka[kena] = 1; }
    for (let x = 0; x < antre.length; x++) {
      const p = antre[x]; terbuka.push(p); s.tanda[p.i] = 0;
      if (s.angka[p.i] === 0) sekitar(s, p.i).forEach((j) => { if (!s.buka[j] && !s.kail[j]) { s.buka[j] = 1; antre.push({ i: j, jarak: p.jarak + 1 }); } });
    }
    if (kena < 0 && tertutup(s) === s.n) s.selesai = "menang";
    return { ok: true, terbuka, kalah: kena >= 0, menang: s.selesai === "menang" };
  }
  const TOLAK = { ok: false, terbuka: [], kalah: false, menang: false };
  function buka(s, i) {
    if (s.selesai || !bulat(i, 0, s.k * s.b - 1) || s.buka[i] || s.tanda[i]) return TOLAK;
    if (!s.kail) _pasang(s, kailDariBenih(s, i), i);
    return bukaBanyak(s, [i]);
  }
  function tandai(s, i) {
    if (s.selesai || !s.kail || !bulat(i, 0, s.k * s.b - 1) || s.buka[i]) return { ok: false, tanda: false };
    s.tanda[i] = s.tanda[i] ? 0 : 1;
    return { ok: true, tanda: !!s.tanda[i] };
  }
  // ketuk angka yang jumlah pelampung di sekelilingnya sudah pas: buka sisanya
  function bukaSekitar(s, i) {
    if (s.selesai || !s.kail || !bulat(i, 0, s.k * s.b - 1) || !s.buka[i] || !s.angka[i]) return TOLAK;
    const t = sekitar(s, i), sasaran = t.filter((j) => !s.buka[j] && !s.tanda[j]);
    if (t.reduce((x, j) => x + s.tanda[j], 0) !== s.angka[i] || !sasaran.length) return TOLAK;
    return bukaBanyak(s, sasaran);
  }

  /* Petunjuk: hanya dari angka yang terlihat (pelampung pemain bisa keliru, jadi diabaikan).
     tahu[i]: 1 = pasti aman, 2 = pasti kail. Aturan: sisa 0 = semua aman; sisa = jumlah petak = semua kail; himpunan bagian. */
  function analisa(s) {
    const n = s.k * s.b, tahu = new Array(n).fill(0);
    let batas = [], berubah = true;
    while (berubah) {
      berubah = false; batas = [];
      for (let i = 0; i < n; i++) {
        if (!s.buka[i] || !s.angka[i]) continue;
        let sisa = s.angka[i]; const u = [];
        sekitar(s, i).forEach((j) => { if (s.buka[j]) return; if (tahu[j] === 2) sisa--; else if (!tahu[j]) u.push(j); });
        if (!u.length) continue;
        if (sisa === 0 || sisa === u.length) { u.forEach((j) => { tahu[j] = sisa ? 2 : 1; }); berubah = true; } else batas.push({ u, sisa });
      }
      if (berubah) continue;
      for (const a of batas) for (const b of batas) {
        if (a.u.length >= b.u.length || !a.u.every((j) => b.u.includes(j))) continue;
        const lain = b.u.filter((j) => !a.u.includes(j)), d = b.sisa - a.sisa;
        if (d === 0 || d === lain.length) { lain.forEach((j) => { if (!tahu[j]) { tahu[j] = d ? 2 : 1; berubah = true; } }); }
      }
    }
    return { tahu, batas };
  }
  function petunjuk(s) {
    if (s.selesai) return { i: -1, pasti: false, berpelampung: false };
    const n = s.k * s.b;
    if (!s.kail) return { i: Math.floor(s.b / 2) * s.k + Math.floor(s.k / 2), pasti: true, berpelampung: false };
    const a = analisa(s), aman = [];
    for (let i = 0; i < n; i++) if (!s.buka[i] && a.tahu[i] === 1) aman.push(i);
    if (aman.length) { const i = aman.find((j) => !s.tanda[j]); return i === undefined ? { i: aman[0], pasti: true, berpelampung: true } : { i, pasti: true, berpelampung: false }; }
    // shortcut: peluang kasar (bagian terbesar dari angka di sekitarnya, atau kepadatan rata-rata), bukan hitungan semua susunan; ganti bila tebakan terasa buruk.
    let pasti = 0, bebas = 0; const p = new Array(n).fill(-1);
    for (let i = 0; i < n; i++) if (!s.buka[i]) { if (a.tahu[i] === 2) pasti++; else bebas++; }
    a.batas.forEach((c) => c.u.forEach((j) => { p[j] = Math.max(p[j], c.sisa / c.u.length); }));
    let pilih = -1, kecil = 2;
    for (let i = 0; i < n; i++) {
      if (s.buka[i] || a.tahu[i]) continue;
      const v = p[i] >= 0 ? p[i] : (s.n - pasti) / bebas;
      if (v < kecil) { kecil = v; pilih = i; }
    }
    return { i: pilih, pasti: false, berpelampung: pilih >= 0 && !!s.tanda[pilih] };
  }

  // Coba lagi papan yang sama: kail tetap, wilayah ketukan pertama terbuka lagi. Ditandai ulang = tanpa Skor Juara.
  function ulang(s) {
    const u = baru(s.tingkat, s.benih); u.k = s.k; u.b = s.b; u.n = s.n; u.ulang = true;
    if (!s.kail) return u;
    const daftar = []; s.kail.forEach((v, i) => { if (v) daftar.push(i); });
    _pasang(u, daftar, s.awal); bukaBanyak(u, [s.awal]);
    return u;
  }

  function simpanan(s) {
    const daftar = (a) => { const o = []; a.forEach((v, i) => { if (v) o.push(i); }); return o; };
    return { v: 1, tingkat: s.tingkat, k: s.k, b: s.b, benih: s.benih, awal: s.awal, buka: daftar(s.buka), tanda: daftar(s.tanda), detik: s.detik, petunjuk: s.petunjuk, ulang: !!s.ulang };
  }
  // null bila bentuk atau isinya tidak mungkin terjadi dari permainan sungguhan
  function dariSimpanan(d) {
    if (!d || typeof d !== "object" || Array.isArray(d) || d.v !== 1 || typeof d.tingkat !== "string" || !punya(CONFIG.tingkat, d.tingkat)) return null;
    const t = CONFIG.tingkat[d.tingkat], n = t.k * t.b;
    if (d.k !== t.k || d.b !== t.b || !bulat(d.benih, 0, 4294967295) || !bulat(d.awal, -1, n - 1) || !bulat(d.detik, 0, 359999) || !bulat(d.petunjuk, 0, 9999) || typeof d.ulang !== "boolean") return null;
    const unik = (a) => Array.isArray(a) && a.length <= n && a.every((i) => bulat(i, 0, n - 1)) && new Set(a).size === a.length;
    if (!unik(d.buka) || !unik(d.tanda)) return null;
    const s = baru(d.tingkat, d.benih); s.detik = d.detik; s.petunjuk = d.petunjuk; s.ulang = d.ulang;
    if (d.awal < 0) return d.buka.length || d.tanda.length || d.ulang ? null : s;
    _pasang(s, kailDariBenih(s, d.awal), d.awal);
    for (const i of d.buka) { if (s.kail[i]) return null; s.buka[i] = 1; }
    if (!s.buka[d.awal]) return null;
    for (const i of d.buka) if (s.angka[i] === 0 && sekitar(s, i).some((j) => !s.buka[j])) return null;
    for (const i of d.tanda) { if (s.buka[i]) return null; s.tanda[i] = 1; }
    if (tertutup(s) === s.n) s.selesai = "menang";
    return s;
  }

  const api = { CONFIG, baru, buka, tandai, bukaSekitar, sisaKail, tertutup, petunjuk, analisa, ulang, simpanan, dariSimpanan, tetangga, _pasang };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RanjauInti = api;
})(typeof window !== "undefined" ? window : globalThis);
