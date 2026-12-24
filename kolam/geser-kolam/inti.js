/* Geser Kolam: aturan murni puzzle geser (tanpa DOM). Dipakai geser.js dan _uji/test_geser-kolam_inti.mjs.
   Papan = larik n*n; isi 1..n*n-1 = nomor keping (keping v rumahnya di petak v-1), 0 = lubang (rumahnya di pojok kanan bawah).
   Skor hanya untuk senang-senang: hadiah mati. */
(function (akar, pabrik) {
  if (typeof module === "object" && module.exports) module.exports = pabrik();
  else akar.GeserInti = pabrik();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var CONFIG = { hadiah: false };
  var UKURAN = { mudah: 3, sedang: 4, sulit: 5 };
  // [batas 3 bintang, batas 2 bintang] dalam jumlah keping yang digeser
  var BATAS = { mudah: [40, 80], sedang: [130, 230], sulit: [320, 520] };
  var RIWAYAT_MAKS = 400;

  function acak32(a) { // mulberry32
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function rapi(papan) { for (var i = 0, m = papan.length; i < m; i++) if (papan[i] !== (i + 1) % m) return false; return true; }
  // Paritas: n ganjil = jumlah inversi genap; n genap = inversi + baris lubang (dari atas, mulai 0) ganjil.
  function bisaSelesai(papan, n) {
    var inv = 0, i, j, m = n * n;
    for (i = 0; i < m; i++) for (j = i + 1; j < m; j++) if (papan[i] && papan[j] && papan[i] > papan[j]) inv++;
    return n % 2 ? inv % 2 === 0 : (inv + Math.floor(papan.indexOf(0) / n)) % 2 === 1;
  }
  function acakan(n, benih) {
    var r = acak32(benih), m = n * n, p, i, j, t, a, b;
    do {
      p = []; for (i = 0; i < m; i++) p.push(i);
      for (i = m - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = p[i]; p[i] = p[j]; p[j] = t; }
      if (!bisaSelesai(p, n)) { // tukar dua keping (bukan lubang) = paritas berbalik
        a = p[0] ? 0 : 1; b = p[a + 1] ? a + 1 : a + 2; t = p[a]; p[a] = p[b]; p[b] = t;
      }
    } while (rapi(p));
    return p;
  }
  function baru(tingkat, benih) {
    var n = UKURAN[tingkat]; if (!n) return null;
    benih = benih >>> 0;
    return { v: 1, tingkat: tingkat, n: n, benih: benih, papan: acakan(n, benih), langkah: 0, detik: 0, petunjuk: 0, riwayat: [] };
  }
  function ulang(s) { return baru(s.tingkat, s.benih); }
  function selesai(s) { return rapi(s.papan); }
  function pas(s, i) { return s.papan[i] !== 0 && s.papan[i] === i + 1; }

  // arah dari lubang h menuju petak i bila sebaris/sekolom, selain itu 0
  function arah(n, h, i) {
    if (!Number.isInteger(i) || i < 0 || i >= n * n || i === h) return 0;
    if (Math.floor(i / n) === Math.floor(h / n)) return i > h ? 1 : -1;
    if (i % n === h % n) return i > h ? n : -n;
    return 0;
  }
  function bisa(s, i) { return !selesai(s) && arah(s.n, s.papan.indexOf(0), i) !== 0; }
  function dorong(s, i) { // semua keping di antara lubang dan i bergeser satu petak ke arah lubang
    var h = s.papan.indexOf(0), d = arah(s.n, h, i), pindah = [], p;
    if (!d) return null;
    for (p = h; p !== i; p += d) { s.papan[p] = s.papan[p + d]; pindah.push(s.papan[p]); }
    s.papan[i] = 0;
    return { lubang: h, pindah: pindah };
  }
  function geser(s, i) {
    if (selesai(s)) return { ok: false };
    var h = dorong(s, i); if (!h) return { ok: false };
    s.langkah += h.pindah.length;
    s.riwayat.push(h.lubang); if (s.riwayat.length > RIWAYAT_MAKS) s.riwayat.shift();
    if (s._r && s._r[0] === i) { s._r.shift(); s._k = s.papan.join(); } else s._r = null; // rencana petunjuk masih berlaku hanya bila sarannya diikuti
    return { ok: true, pindah: h.pindah, selesai: selesai(s) };
  }
  function urungkan(s) {
    if (!s.riwayat.length) return false;
    var h = dorong(s, s.riwayat.pop());
    if (!h) { s.riwayat = []; return false; }
    s.langkah = Math.max(0, s.langkah - h.pindah.length); s._r = null;
    return true;
  }

  /* ---------- penyelesai ----------
     cari(): BFS atas (letak lubang + letak beberapa keping yang dikejar); petak terkunci tidak boleh dilewati lubang.
     3x3 memakai terpendek(). 4x4 dan 5x5 bertahap: tiap baris dari atas
     (keping satu per satu, dua keping terakhir baris itu sekaligus), lalu dua baris bawah kolom demi kolom, lalu 2x2 terakhir.
     Tiap tahap ruangnya kecil (paling banyak 25^4 keadaan), jadi selesai dalam hitungan milidetik. */
  function cari(papan, n, kunci, keping) {
    var m = n * n, k = keping.length, mula = [papan.indexOf(0)], rumah = [], i;
    for (i = 0; i < k; i++) { mula.push(papan.indexOf(keping[i])); rumah.push(keping[i] - 1); }
    var kode = function (pos) { for (var x = 0, j = k; j >= 0; j--) x = x * m + pos[j]; return x; };
    var antre = [kode(mula)], induk = [-1], ketuk = [-1], lihat = new Set(antre), kepala = 0, pos = new Array(k + 1), x, j, h, t, d, tuju, baruKode, beres;
    var ARAH = [-n, n, -1, 1];
    while (kepala < antre.length) {
      x = antre[kepala]; for (j = 0; j <= k; j++) { pos[j] = x % m; x = (x - pos[j]) / m; }
      for (beres = true, j = 1; j <= k; j++) if (pos[j] !== rumah[j - 1]) { beres = false; break; }
      if (beres) { var jalan = []; for (j = kepala; induk[j] >= 0; j = induk[j]) jalan.push(ketuk[j]); return jalan.reverse(); }
      h = pos[0];
      for (d = 0; d < 4; d++) {
        tuju = h + ARAH[d];
        if (tuju < 0 || tuju >= m || kunci[tuju] || (d > 1 && Math.floor(tuju / n) !== Math.floor(h / n))) continue;
        pos[0] = tuju; t = -1;
        for (j = 1; j <= k; j++) if (pos[j] === tuju) { t = j; pos[j] = h; break; }
        baruKode = kode(pos);
        if (!lihat.has(baruKode)) { lihat.add(baruKode); antre.push(baruKode); induk.push(kepala); ketuk.push(tuju); }
        pos[0] = h; if (t > 0) pos[t] = tuju;
      }
      kepala++;
    }
    return null;
  }
  // 3x3: jalan terpendek lewat IDA* (jarak keping ke rumahnya = batas bawah). BFS penuh 181.440 keadaan membuat HP macet sebentar.
  function terpendek(p, n) {
    var m = n * n, ARAH = [-n, n, -1, 1], jalan = [];
    function jauh(v, i) { v--; return Math.abs(Math.floor(v / n) - Math.floor(i / n)) + Math.abs(v % n - i % n); }
    function turun(h, g, e, batas, dari) { // 0 = ketemu, selain itu batas berikutnya
      if (g + e > batas) return g + e;
      if (e === 0) return 0;
      var kecil = Infinity, d, t, v, x;
      for (d = 0; d < 4; d++) {
        t = h + ARAH[d];
        if (t === dari || t < 0 || t >= m || (d > 1 && Math.floor(t / n) !== Math.floor(h / n))) continue;
        v = p[t]; p[h] = v; p[t] = 0; jalan.push(t);
        x = turun(t, g + 1, e - jauh(v, t) + jauh(v, h), batas, h);
        p[t] = v; p[h] = 0;
        if (x === 0) return 0;
        jalan.pop(); if (x < kecil) kecil = x;
      }
      return kecil;
    }
    for (var e = 0, i = 0; i < m; i++) if (p[i]) e += jauh(p[i], i);
    for (var batas = e, hasil; (hasil = turun(p.indexOf(0), 0, e, batas, -1)) !== 0;) batas = hasil;
    return jalan;
  }
  // Daftar ketukan (tiap ketukan menggeser satu keping di sebelah lubang) sampai gambar utuh; null bila papan tidak sah.
  function rencana(papanAwal, n) {
    var p = papanAwal.slice(), m = n * n, kunci = new Uint8Array(m), semua = [], r, c;
    if (!bisaSelesai(p, n)) return null;
    function tahap(keping) {
      var jalan = cari(p, n, kunci, keping), i, h;
      if (!jalan) return false;
      for (i = 0; i < jalan.length; i++) { h = p.indexOf(0); p[h] = p[jalan[i]]; p[jalan[i]] = 0; semua.push(jalan[i]); }
      for (i = 0; i < keping.length; i++) kunci[keping[i] - 1] = 1;
      return true;
    }
    if (n === 3) return terpendek(p, n);
    for (r = 0; r < n - 2; r++) {
      for (c = 0; c < n - 2; c++) if (!tahap([r * n + c + 1])) return null;
      if (!tahap([r * n + n - 1, r * n + n])) return null;
    }
    for (c = 0; c < n - 2; c++) if (!tahap([(n - 2) * n + c + 1, (n - 1) * n + c + 1])) return null;
    return tahap([(n - 2) * n + n - 1, (n - 2) * n + n, (n - 1) * n + n - 1]) ? semua : null;
  }
  // Petak yang sebaiknya diketuk berikutnya (-1 bila sudah selesai). Tiap panggilan dihitung satu petunjuk.
  function petunjuk(s) {
    if (selesai(s)) return -1;
    if (!s._r || !s._r.length || s._k !== s.papan.join()) { s._r = rencana(s.papan, s.n); s._k = s.papan.join(); }
    if (!s._r || !s._r.length) return -1;
    s.petunjuk++;
    return s._r[0];
  }
  function bintang(s) {
    var b = BATAS[s.tingkat], n = s.langkah <= b[0] ? 3 : s.langkah <= b[1] ? 2 : 1;
    return s.petunjuk > 0 ? Math.min(n, 2) : n;
  }

  /* ---------- simpanan ---------- */
  function simpanan(s) {
    return { v: 1, tingkat: s.tingkat, benih: s.benih, papan: s.papan.slice(), langkah: s.langkah, detik: s.detik, petunjuk: s.petunjuk, riwayat: s.riwayat.slice() };
  }
  function bulat(x, maks) { return Number.isInteger(x) && x >= 0 && x <= maks; }
  function dariSimpanan(d) {
    if (!d || typeof d !== "object" || d.v !== 1 || typeof d.tingkat !== "string" || !Object.prototype.hasOwnProperty.call(UKURAN, d.tingkat)) return null;
    var n = UKURAN[d.tingkat], m = n * n, ada = [], i;
    if (!bulat(d.benih, 4294967295) || !bulat(d.langkah, 1e6) || !bulat(d.detik, 360000) || !bulat(d.petunjuk, 1e6)) return null;
    if (!Array.isArray(d.papan) || d.papan.length !== m || !Array.isArray(d.riwayat)) return null;
    for (i = 0; i < m; i++) { if (!bulat(d.papan[i], m - 1) || ada[d.papan[i]]) return null; ada[d.papan[i]] = 1; }
    if (!bisaSelesai(d.papan, n)) return null;
    var riwayat = d.riwayat.length <= RIWAYAT_MAKS && d.riwayat.every(function (x) { return bulat(x, m - 1); }) ? d.riwayat.slice() : [];
    return { v: 1, tingkat: d.tingkat, n: n, benih: d.benih, papan: d.papan.slice(), langkah: d.langkah, detik: d.detik, petunjuk: d.petunjuk, riwayat: riwayat };
  }

  return { CONFIG: CONFIG, UKURAN: UKURAN, BATAS: BATAS, baru: baru, ulang: ulang, selesai: selesai, pas: pas, bisa: bisa, geser: geser, urungkan: urungkan,
    bisaSelesai: bisaSelesai, rencana: rencana, petunjuk: petunjuk, bintang: bintang, simpanan: simpanan, dariSimpanan: dariSimpanan };
});
