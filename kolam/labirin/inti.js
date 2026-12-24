/* Labirin Lampion: aturan murni (tanpa layar). Dipakai labirin.js di browser dan _uji/test_labirin_inti.mjs di Node.
   Labirin dibuat dari benih dengan pembuat jalan mundur (DFS), jadi semua petak terhubung dan hanya ada satu jalan antara dua petak.
   Arah = bit di buka[i]: 1 atas, 2 kanan, 4 bawah, 8 kiri. Petak i = baris * kol + kolom. */
(function (akar, pabrik) {
  if (typeof module === "object" && module.exports) module.exports = pabrik();
  else akar.LabirinInti = pabrik();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var CONFIG = { hadiah: false };
  var TINGKAT = { mudah: { kol: 8, bar: 10, lampion: 0 }, sedang: { kol: 11, bar: 14, lampion: 3 }, sulit: { kol: 14, bar: 18, lampion: 3 } };
  var ARAH = [1, 2, 4, 8], BALIK = { 1: 4, 2: 8, 4: 1, 8: 2 }, DX = { 1: 0, 2: 1, 4: 0, 8: -1 }, DY = { 1: -1, 2: 0, 4: 1, 8: 0 };
  var punya = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var bulat = function (v, min, maks) { return typeof v === "number" && Math.floor(v) === v && v >= min && v <= maks; };

  function acak(benih) { // mulberry32
    var a = benih >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // tetangga petak i ke arah a, atau -1 bila keluar papan
  function sebelah(kol, bar, i, a) {
    var x = i % kol + DX[a], y = Math.floor(i / kol) + DY[a];
    return x < 0 || y < 0 || x >= kol || y >= bar ? -1 : y * kol + x;
  }
  function buat(kol, bar, benih) {
    var n = kol * bar, buka = new Array(n).fill(0), lihat = new Array(n).fill(false), tumpuk = [0], r = acak(benih), i, j, a, calon, k;
    lihat[0] = true;
    while (tumpuk.length) {
      i = tumpuk[tumpuk.length - 1]; calon = [];
      for (k = 0; k < 4; k++) { j = sebelah(kol, bar, i, ARAH[k]); if (j >= 0 && !lihat[j]) calon.push(ARAH[k]); }
      if (!calon.length) { tumpuk.pop(); continue; }
      a = calon[Math.floor(r() * calon.length)]; j = sebelah(kol, bar, i, a);
      buka[i] |= a; buka[j] |= BALIK[a]; lihat[j] = true; tumpuk.push(j);
    }
    return { kol: kol, bar: bar, buka: buka };
  }
  // jarak dari sekumpulan petak asal ke semua petak (BFS)
  function jarak(m, asal) {
    var d = new Array(m.buka.length).fill(-1), antre = asal.slice(), h = 0, i, j, k;
    asal.forEach(function (x) { d[x] = 0; });
    while (h < antre.length) {
      i = antre[h++];
      for (k = 0; k < 4; k++) if (m.buka[i] & ARAH[k]) { j = sebelah(m.kol, m.bar, i, ARAH[k]); if (d[j] < 0) { d[j] = d[i] + 1; antre.push(j); } }
    }
    return d;
  }
  // petak-petak dari sesudah "dari" sampai "ke" (jalan satu-satunya)
  function jalan(m, dari, ke) {
    var d = jarak(m, [ke]), out = [], i = dari, j, k;
    while (i !== ke) {
      for (k = 0; k < 4; k++) if (m.buka[i] & ARAH[k]) { j = sebelah(m.kol, m.bar, i, ARAH[k]); if (d[j] === d[i] - 1) break; }
      out.push(j); i = j;
    }
    return out;
  }
  // tiga jalan buntu untuk lampion: yang paling jauh dari jalan utama, yang sedang, dan yang dekat
  function pilihLampion(m, tujuan, jumlah) {
    if (!jumlah) return [];
    var d = jarak(m, [0].concat(jalan(m, 0, tujuan))), buntu = [], i;
    // jalan buntu di balik cup teh dilewati: koi sudah berhenti di cup sebelum sampai ke sana
    for (i = 1; i < m.buka.length; i++) if (i !== tujuan && ARAH.indexOf(m.buka[i]) >= 0 && jalan(m, 0, i).indexOf(tujuan) < 0) buntu.push(i);
    buntu.sort(function (a, b) { return d[b] - d[a] || a - b; });
    var out = [];
    for (i = 0; i < jumlah && buntu.length >= jumlah; i++) out.push(buntu[Math.floor(i * buntu.length / jumlah)]);
    return out;
  }
  function baru(tingkat, benih) {
    var t = TINGKAT[tingkat], tujuan = t.kol * t.bar - 1, m, lampion, k = 0;
    // labirin yang jalan buntunya hampir semua di balik cup teh (lampion tidak cukup) diganti labirin berikutnya dari benih yang sama
    do { m = buat(t.kol, t.bar, (benih + k++ * 0x9E3779B1) >>> 0); lampion = pilihLampion(m, tujuan, t.lampion); } while (lampion.length < t.lampion);
    return { tingkat: tingkat, benih: benih >>> 0, kol: t.kol, bar: t.bar, buka: m.buka, tujuan: tujuan, lampion: lampion,
      ambil: lampion.map(function () { return 0; }), pos: 0, langkah: 0, detik: 0, petunjuk: 0, selesai: false };
  }
  // Meluncur ke arah a sampai simpang, belokan, jalan buntu, lampion, atau cup teh.
  function geser(s, a) {
    var h = { ok: false, jalur: [], ambil: -1, sampai: false }, i = s.pos, k;
    if (s.selesai || !BALIK[a] || !(s.buka[i] & a)) return h;
    do { i = sebelah(s.kol, s.bar, i, a); h.jalur.push(i); } while (i !== s.tujuan && s.buka[i] === (a | BALIK[a]));
    s.pos = i; s.langkah += h.jalur.length; h.ok = true;
    k = s.lampion.indexOf(i);
    if (k >= 0 && !s.ambil[k]) { s.ambil[k] = 1; h.ambil = k; }
    if (i === s.tujuan) { s.selesai = true; h.sampai = true; }
    return h;
  }
  function petunjuk(s) { s.petunjuk++; return jalan(s, s.pos, s.tujuan).slice(0, 6); }
  function terkumpul(s) { return s.ambil.reduce(function (n, v) { return n + v; }, 0); }
  function bintang(s) { return Math.max(1, (s.lampion.length ? terkumpul(s) : 3) - (s.petunjuk ? 1 : 0)); }

  function simpanan(s) { return { v: 1, tingkat: s.tingkat, benih: s.benih, pos: s.pos, langkah: s.langkah, detik: s.detik, ambil: s.ambil.slice(), petunjuk: s.petunjuk }; }
  // Simpanan dari HP bisa rusak atau diubah orang: bentuk dan isinya diperiksa, yang mustahil ditolak (null).
  function dariSimpanan(d) {
    if (!d || typeof d !== "object" || d.v !== 1 || typeof d.tingkat !== "string" || !punya(TINGKAT, d.tingkat) || !bulat(d.benih, 0, 4294967295)) return null;
    var s = baru(d.tingkat, d.benih), n = s.kol * s.bar, i;
    if (!bulat(d.pos, 0, n - 1) || d.pos === s.tujuan || !bulat(d.langkah, 0, 99999) || !bulat(d.detik, 0, 359999) || !bulat(d.petunjuk, 0, 9999)) return null;
    if (!Array.isArray(d.ambil) || d.ambil.length !== s.lampion.length) return null;
    var dAwal = jarak(s, [0]), dPos = jarak(s, [d.pos]);
    // di labirin tanpa putaran, jumlah langkah ke suatu petak selalu >= jaraknya dan genap-ganjilnya sama
    if (d.langkah < dAwal[d.pos] || (d.langkah - dAwal[d.pos]) % 2) return null;
    for (i = 0; i < d.ambil.length; i++) {
      if (d.ambil[i] !== 0 && d.ambil[i] !== 1) return null;
      if (d.ambil[i] && d.langkah < dAwal[s.lampion[i]] + dPos[s.lampion[i]]) return null;
    }
    s.pos = d.pos; s.langkah = d.langkah; s.detik = d.detik; s.petunjuk = d.petunjuk; s.ambil = d.ambil.slice();
    return s;
  }

  return { CONFIG: CONFIG, TINGKAT: TINGKAT, buat: buat, baru: baru, geser: geser, jalan: jalan, petunjuk: petunjuk, terkumpul: terkumpul, bintang: bintang,
    simpanan: simpanan, dariSimpanan: dariSimpanan };
});
