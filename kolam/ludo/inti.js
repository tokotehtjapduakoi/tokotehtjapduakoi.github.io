/* Ludo Karavan: aturan murni (tanpa DOM), dipakai halaman dan uji Node (_uji/test_ludo_inti.mjs).
   Papan silang 15 x 15, lintasan 52 petak searah jarum jam. Langkah bidak (p):
   -1 = kandang, 0..50 = lintasan (0 = petak mulai sendiri), 51..55 = lorong rumah, 56 = rumah.
   Aturan: keluar kandang perlu 6; 6 = lempar lagi; 6 ketiga berturut-turut hangus; mendarat di bidak lawan =
   lawan pulang ke kandang, kecuali di petak aman; masuk rumah harus pas; 4 bidak pertama di rumah = menang. */
(function (root) {
  "use strict";
  const CONFIG = { hadiah: false };   // MATI: skor tidak bisa ditukar apa pun
  const RUMAH = 56, KANDANG = -1, PUTAR = 52;
  const KURSI = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };   // berdua duduk berseberangan
  const AMAN = [0, 8, 13, 21, 26, 34, 39, 47];                  // 4 petak mulai + 4 petak bintang

  // 52 petak lintasan [baris, kolom], mulai dari petak mulai kursi 0, searah jarum jam.
  const LINTAS = (function () {
    const a = [], isi = (r, c) => a.push([r, c]); let i;
    for (i = 1; i <= 5; i++) isi(6, i);
    for (i = 5; i >= 0; i--) isi(i, 6);
    isi(0, 7);
    for (i = 0; i <= 5; i++) isi(i, 8);
    for (i = 9; i <= 14; i++) isi(6, i);
    isi(7, 14);
    for (i = 14; i >= 9; i--) isi(8, i);
    for (i = 9; i <= 14; i++) isi(i, 8);
    isi(14, 7);
    for (i = 14; i >= 9; i--) isi(i, 6);
    for (i = 5; i >= 0; i--) isi(8, i);
    isi(7, 0); isi(6, 0);
    return a;
  })();
  // lorong rumah (5 petak) + rumah, per kursi
  const LORONG = [
    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
    [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
    [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
    [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
  ];

  // nomor petak lintasan (0..51) untuk bidak kursi k di langkah p (0..50)
  function petak(kursi, p) { return (kursi * 13 + p) % PUTAR; }
  // [baris, kolom] untuk langkah p >= 0
  function letak(kursi, p) { return p <= 50 ? LINTAS[petak(kursi, p)] : LORONG[kursi][p - 51]; }
  function aman(kursi, p) { return p > 50 || AMAN.indexOf(petak(kursi, p)) >= 0; }

  function mulai(pemain) {
    if (!Array.isArray(pemain) || !KURSI[pemain.length]) throw new Error("Pemain harus 2 sampai 4");
    const kursi = KURSI[pemain.length];
    return { pemain: pemain.map((p, i) => ({ jenis: p.jenis, kursi: kursi[i], bidak: [-1, -1, -1, -1] })), giliran: 0, enam: 0, dadu: null, selesai: false, pemenang: null, lemparan: 0 };
  }

  function bolehJalan(p, d) { return p === KANDANG ? d === 6 : p + d <= RUMAH; }
  // daftar nomor bidak (0..3) pemain i yang sah digerakkan dengan dadu d
  function langkahSah(s, i, d) { const o = []; s.pemain[i].bidak.forEach((p, b) => { if (bolehJalan(p, d)) o.push(b); }); return o; }
  // langkah-langkah yang diloncati satu per satu
  function jalur(p, d) { if (p === KANDANG) return [0]; const o = []; for (let k = 1; k <= d; k++) o.push(p + k); return o; }
  // bidak lawan yang termakan kalau pemain i mendarat di langkah p: [{pemain, bidak}]
  function korban(s, i, p) {
    const o = [], k = s.pemain[i].kursi; if (p > 50 || aman(k, p)) return o;
    const n = petak(k, p);
    s.pemain.forEach((pl, j) => { if (j !== i) pl.bidak.forEach((q, b) => { if (q >= 0 && q <= 50 && petak(pl.kursi, q) === n) o.push({ pemain: j, bidak: b }); }); });
    return o;
  }

  const salin = (s) => JSON.parse(JSON.stringify(s));
  function ganti(s) { s.enam = 0; s.dadu = null; s.giliran = (s.giliran + 1) % s.pemain.length; }

  // Lemparan dadu pemain yang sedang giliran. Kalau ada langkah sah, s.dadu terisi dan menunggu jalan().
  function lempar(state, d) {
    if (state.selesai) throw new Error("Permainan sudah selesai");
    if (state.dadu != null) throw new Error("Dadu sudah dilempar, pilih bidak dulu");
    if (!(d >= 1 && d <= 6 && Number.isInteger(d))) throw new Error("Dadu harus 1 sampai 6");
    const s = salin(state), i = s.giliran; s.lemparan++;
    const ev = { s, pemain: i, dadu: d, hangus: false, sah: [], lagi: false };
    if (d === 6 && s.enam === 2) { ev.hangus = true; ganti(s); return ev; }
    ev.sah = langkahSah(s, i, d);
    if (ev.sah.length) { s.dadu = d; return ev; }
    if (d === 6) { s.enam++; ev.lagi = true; } else ganti(s);
    return ev;
  }

  // Jalankan bidak b dengan dadu yang sudah dilempar.
  function jalan(state, b) {
    if (state.selesai || state.dadu == null) throw new Error("Lempar dadu dulu");
    const s = salin(state), i = s.giliran, pl = s.pemain[i], d = s.dadu, dari = pl.bidak[b];
    if (!Number.isInteger(b) || dari === undefined || !bolehJalan(dari, d)) throw new Error("Bidak itu tidak bisa jalan");
    const jl = jalur(dari, d), ke = jl[jl.length - 1];
    const makan = korban(s, i, ke);
    makan.forEach((m) => { s.pemain[m.pemain].bidak[m.bidak] = KANDANG; });
    pl.bidak[b] = ke;
    const ev = { s, pemain: i, bidak: b, dadu: d, dari, ke, jalur: jl, makan, keluar: dari === KANDANG, rumah: ke === RUMAH, lagi: false, menang: false };
    if (pl.bidak.every((p) => p === RUMAH)) { s.selesai = true; s.pemenang = i; s.dadu = null; s.enam = 0; ev.menang = true; return ev; }
    if (d === 6) { s.enam++; s.dadu = null; ev.lagi = true; } else ganti(s);
    return ev;
  }

  // Petak langkah p milik pemain i terancam: ada bidak lawan 1..6 petak di belakangnya yang masih bisa sampai.
  function bahaya(s, i, p) {
    const k = s.pemain[i].kursi; if (p < 0 || aman(k, p)) return false;
    const n = petak(k, p);
    return s.pemain.some((pl, j) => j !== i && pl.bidak.some((q) => {
      if (q < 0 || q > 50) return false;
      const jarak = (n - petak(pl.kursi, q) + PUTAR) % PUTAR;
      return jarak >= 1 && jarak <= 6 && q + jarak <= 50;
    }));
  }
  function nilai(s, i, b) {
    const pl = s.pemain[i], d = s.dadu, dari = pl.bidak[b], ke = dari === KANDANG ? 0 : dari + d;
    let n = ke - Math.max(dari, 0);                       // maju sedikit lebih baik
    const m = korban(s, i, ke);
    if (m.length) n += 400 + m.reduce((t, x) => t + s.pemain[x.pemain].bidak[x.bidak], 0);
    if (ke === RUMAH) n += 300;
    if (dari === KANDANG) n += 200;
    if (dari >= 0 && bahaya(s, i, dari)) n += 120;        // lari dari bahaya
    if (bahaya(s, i, ke)) n -= 100;
    if (ke <= 50 && aman(pl.kursi, ke)) n += 40;
    if (dari <= 50 && ke > 50) n += 60;                   // masuk lorong rumah: tidak bisa dimakan lagi
    return n;
  }
  // Pilihan komputer. "mudah" = acak dari langkah sah; "sedang" = nilai tertinggi (makan, rumah, keluar, lari).
  function pilih(s, tingkat, acak) {
    const sah = langkahSah(s, s.giliran, s.dadu);
    if (!sah.length) return null;
    if (tingkat !== "sedang") return sah[Math.floor((acak || Math.random)() * sah.length)];
    let top = sah[0], nt = -Infinity;
    sah.forEach((b) => { const n = nilai(s, s.giliran, b); if (n > nt) { nt = n; top = b; } });
    return top;
  }

  function diRumah(s, i) { return s.pemain[i].bidak.filter((p) => p === RUMAH).length; }
  // Urutan akhir: pemenang dulu, lalu jumlah langkah terbanyak; seri -> urutan giliran.
  function peringkat(s) {
    const jml = (i) => s.pemain[i].bidak.reduce((t, p) => t + p, 0);
    return s.pemain.map((p, i) => i).sort((a, b) => (b === s.pemenang) - (a === s.pemenang) || jml(b) - jml(a) || a - b);
  }

  // Simpanan dari HP hanya dipakai kalau bentuk dan angkanya masuk akal (rusak atau diubah = diabaikan).
  function cekState(s) {
    if (!s || !Array.isArray(s.pemain) || !KURSI[s.pemain.length] || s.selesai !== false) return false;
    if (!Number.isInteger(s.giliran) || s.giliran < 0 || s.giliran >= s.pemain.length) return false;
    if (s.enam !== 0 && s.enam !== 1 && s.enam !== 2) return false;
    if (!Number.isInteger(s.lemparan) || s.lemparan < 0) return false;
    const kursi = KURSI[s.pemain.length], isi = {};
    for (let i = 0; i < s.pemain.length; i++) {
      const pl = s.pemain[i];
      if (!pl || typeof pl.jenis !== "string" || pl.kursi !== kursi[i] || !Array.isArray(pl.bidak) || pl.bidak.length !== 4) return false;
      if (!pl.bidak.every((p) => Number.isInteger(p) && p >= KANDANG && p <= RUMAH) || pl.bidak.every((p) => p === RUMAH)) return false;
      for (const p of pl.bidak) {   // dua warna tidak mungkin sepetak di luar petak aman
        if (p < 0 || p > 50 || aman(pl.kursi, p)) continue;
        const n = petak(pl.kursi, p);
        if (isi[n] !== undefined && isi[n] !== i) return false;
        isi[n] = i;
      }
    }
    if (s.dadu !== null) {
      if (!Number.isInteger(s.dadu) || s.dadu < 1 || s.dadu > 6 || !langkahSah(s, s.giliran, s.dadu).length) return false;
      if (s.dadu === 6 && s.enam === 2) return false;
    }
    return true;
  }

  // rng berbiji (mulberry32) untuk uji; UI memakai daduAcak (crypto).
  function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  const dadu = (r) => 1 + Math.floor(r() * 6);
  // 252 = 42*6: angka >= 252 dibuang supaya tiap sisi tepat 1/6
  function daduAcak() { const b = new Uint8Array(1); do globalThis.crypto.getRandomValues(b); while (b[0] >= 252); return 1 + (b[0] % 6); }

  // Aturan untuk ruang banyak HP (../game-bersama/daring-ramai.js). Satu langkah = satu angka: 1..6 = hasil dadu, 10..13 = bidak 0..3 jalan.
  const daring = {
    mulai: (n) => mulai(Array.from({ length: n }, () => ({ jenis: "orang" }))),
    giliran: (s) => (s.selesai ? -1 : s.giliran),
    langkah(s, l) {
      if (!Number.isInteger(l) || (s.dadu == null ? l < 1 || l > 6 : l < 10 || l > 13)) throw new Error("Langkah tidak dikenal");
      return s.dadu == null ? lempar(s, l).s : jalan(s, l - 10).s;
    },
    // permintaan pemain: "lempar" (angkanya tetap diacak wasit) atau 10 + nomor bidak
    niat(s, x) { if (s.dadu == null) return x === "lempar" ? daduAcak() : null; return langkahSah(s, s.giliran, s.dadu).some((b) => x === 10 + b) ? x : null; },
    otomatis: (s) => (s.dadu == null ? daduAcak() : 10 + pilih(s, "sedang")),
    jeda: (l) => (l < 10 ? 1300 : 1900),   // lama gerak di layar: dadu berputar, atau bidak meloncat
  };

  const api = { daring, CONFIG, RUMAH, KANDANG, KURSI, AMAN, LINTAS, LORONG, petak, letak, aman, mulai, langkahSah, jalur, korban, lempar, jalan, bahaya, pilih, diRumah, peringkat, cekState, rng, dadu, daduAcak };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LudoInti = api;
})(typeof window !== "undefined" ? window : globalThis);
