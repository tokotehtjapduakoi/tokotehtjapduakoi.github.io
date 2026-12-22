/* Ular Tangga Lampion: aturan murni (tanpa DOM), dipakai halaman dan uji Node (_uji/test_ular_inti.mjs).
   Aturan: 6 = lempar lagi, 6 ketiga berturut-turut hangus; harus pas 100 (kelebihan memantul mundur);
   permainan selesai saat pemain pertama sampai 100, sisanya diurutkan dari kotak terjauh. */
(function (root) {
  "use strict";
  // jembatan (tangga) naik, arus sungai (ular) turun. Tanpa rantai: ujung satu bukan awal yang lain.
  const PAPAN = {
    jembatan: { 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 99 },
    arus: { 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 79 },
  };
  const AKHIR = 100;

  // r = baris dari bawah (0..9), c = kolom dari kiri (0..9). Baris genap ke kanan, ganjil ke kiri.
  function keRC(n) { const r = Math.floor((n - 1) / 10), i = (n - 1) % 10; return { r, c: r % 2 ? 9 - i : i }; }
  function keKotak(r, c) { return r * 10 + (r % 2 ? 9 - c : c) + 1; }

  function cekPapan(p) {
    const salah = [], awal = new Set(), ujung = new Set();
    const cek = (a, b, naik, nama) => {
      a = +a; b = +b;
      if (a <= 1 || a >= AKHIR || b < 1 || b > AKHIR) salah.push(`${nama} ${a}->${b} di luar 2..99`);
      if (naik ? b <= a : b >= a) salah.push(`${nama} ${a}->${b} arahnya salah`);
      if (b === AKHIR || b === 1) salah.push(`${nama} ${a}->${b} berujung di 1/100`);
      if (awal.has(a)) salah.push(`kotak ${a} dipakai dua kali`);
      awal.add(a); ujung.add(b);
    };
    for (const [a, b] of Object.entries(p.jembatan || {})) cek(a, b, true, "jembatan");
    for (const [a, b] of Object.entries(p.arus || {})) cek(a, b, false, "arus");
    for (const b of ujung) if (awal.has(b)) salah.push(`rantai di kotak ${b}`);
    return salah;
  }

  // Gerak satu lemparan dari pos (0 = di luar papan). jalur = kotak yang diloncati satu per satu.
  function gerak(pos, d, papan) {
    papan = papan || PAPAN;
    const jalur = []; let p = pos, arah = 1, pantul = false;
    for (let k = 0; k < d; k++) { if (p === AKHIR) { arah = -1; pantul = true; } p += arah; jalur.push(p); }
    const mendarat = p;
    let akhir = p, jenis = null;
    if (papan.jembatan[p]) { akhir = papan.jembatan[p]; jenis = "jembatan"; }
    else if (papan.arus[p]) { akhir = papan.arus[p]; jenis = "arus"; }
    return { dari: pos, jalur, mendarat, akhir, jenis, pantul };
  }

  function mulai(pemain) {
    if (!Array.isArray(pemain) || pemain.length < 2 || pemain.length > 4) throw new Error("Pemain harus 2 sampai 4");
    return { pemain: pemain.map((p) => ({ nama: p.nama, jenis: p.jenis, pos: 0 })), giliran: 0, enam: 0, selesai: false, pemenang: null, lemparan: 0 };
  }

  // Satu lemparan pemain yang sedang giliran. Mengembalikan state baru (state lama tidak diubah) + kejadian.
  function lempar(state, d) {
    if (state.selesai) throw new Error("Permainan sudah selesai");
    const s = JSON.parse(JSON.stringify(state)), i = s.giliran, pl = s.pemain[i];
    s.lemparan++;
    const pindah = () => { s.enam = 0; s.giliran = (i + 1) % s.pemain.length; };
    if (d === 6 && s.enam === 2) { pindah(); return { s, pemain: i, dadu: d, gerak: null, lagi: false, hangus: true, menang: false }; }
    const g = gerak(pl.pos, d);
    pl.pos = g.akhir;
    if (pl.pos === AKHIR) { s.selesai = true; s.pemenang = i; s.enam = 0; return { s, pemain: i, dadu: d, gerak: g, lagi: false, hangus: false, menang: true }; }
    const lagi = d === 6;
    if (lagi) s.enam++; else pindah();
    return { s, pemain: i, dadu: d, gerak: g, lagi, hangus: false, menang: false };
  }

  // Urutan akhir: pemenang dulu, lalu kotak terjauh; seri -> urutan giliran.
  function peringkat(s) {
    return s.pemain.map((p, i) => i).sort((a, b) => (b === s.pemenang) - (a === s.pemenang) || s.pemain[b].pos - s.pemain[a].pos || a - b);
  }

  // Simpanan dari HP hanya dipakai kalau bentuk dan angkanya masuk akal (rusak atau diubah = diabaikan).
  function cekState(s) {
    if (!s || !Array.isArray(s.pemain) || s.pemain.length < 2 || s.pemain.length > 4 || s.selesai) return false;
    if (!Number.isInteger(s.giliran) || s.giliran < 0 || s.giliran >= s.pemain.length) return false;
    if (s.enam !== 0 && s.enam !== 1 && s.enam !== 2) return false;
    if (!Number.isInteger(s.lemparan) || s.lemparan < 0) return false;
    return s.pemain.every((p) => p && typeof p.jenis === "string" && Number.isInteger(p.pos) && p.pos >= 0 && p.pos < AKHIR && !PAPAN.jembatan[p.pos] && !PAPAN.arus[p.pos]);
  }

  // rng berbiji (mulberry32) untuk uji; UI memakai daduAcak (crypto).
  function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  const dadu = (r) => 1 + Math.floor(r() * 6);
  // 252 = 42*6: angka >= 252 dibuang supaya tiap sisi tepat 1/6
  function daduAcak() { const b = new Uint8Array(1); do globalThis.crypto.getRandomValues(b); while (b[0] >= 252); return 1 + (b[0] % 6); }

  const api = { PAPAN, AKHIR, keRC, keKotak, cekPapan, gerak, mulai, lempar, peringkat, cekState, rng, dadu, daduAcak };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.UlarInti = api;
})(typeof window !== "undefined" ? window : globalThis);
