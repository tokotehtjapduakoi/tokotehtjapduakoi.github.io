/* Perang Kapal Mahakam: aturan murni (tanpa layar). Papan n x n, petak = baris * n + kolom. Kapal = [petak ujung, arah], arah 0 mendatar, 1 tegak.
   Susunan = daftar kapal menurut urutan armada(n). Kapal tidak boleh menumpuk, boleh bersebelahan.
   "Papan tembakan" = semua yang diketahui penembak: { n, sel: 0 belum | 1 meleset | 2 kena | 3 karam, karam: [[kapal, petak, arah]] }.
   Lawan komputer (pilihTembakan) hanya menerima papan itu, jadi tidak bisa mengintip susunan pemain.
   Main jauh (j...) = daftar kejadian dengan pelaku yang selalu tertentu: atur, ikat 1, ikat 2, tembak, jawab, ..., buka 1, buka 2.
   "ikat" = SHA-256 dari susunan + garam; susunannya baru dibuka di akhir, lalu semua jawaban diperiksa ulang. */
(function (g) {
  "use strict";
  var CONFIG = { hadiah: false };
  var KAPAL = [{ id: "tongkang", nama: "Tongkang batu bara", panjang: 5 }, { id: "wisata", nama: "Kapal wisata", panjang: 4 }, { id: "nelayan", nama: "Kapal nelayan", panjang: 3 },
    { id: "pasar", nama: "Perahu pasar", panjang: 3 }, { id: "ketinting", nama: "Ketinting", panjang: 2 }];
  function armada(n) { return n === 10 ? KAPAL : n === 8 ? KAPAL.slice(1) : []; }
  function total(n) { return armada(n).reduce(function (a, k) { return a + k.panjang; }, 0); }
  function bulat(x, batas) { return Number.isInteger(x) && x >= 0 && x < batas; }

  /* ---------- menaruh kapal ---------- */
  function petak(n, panjang, p, a) {
    if (!bulat(p, n * n) || (a !== 0 && a !== 1)) return null;
    if ((a ? Math.floor(p / n) : p % n) + panjang > n) return null;
    var h = []; for (var i = 0; i < panjang; i++) h.push(p + i * (a ? n : 1));
    return h;
  }
  // Ujung kapal digeser secukupnya supaya seluruh badannya muat di papan.
  function pas(n, panjang, p, a) {
    var b = Math.floor(p / n), k = p % n;
    if (a) b = Math.min(b, n - panjang); else k = Math.min(k, n - panjang);
    return b * n + k;
  }
  function bisa(n, sus, k, p, a) {
    var ar = armada(n), isi = petak(n, ar[k].panjang, p, a);
    if (!isi) return "keluar";
    return sus.some(function (s, i) { return s && i !== k && petak(n, ar[i].panjang, s[0], s[1]).some(function (x) { return isi.indexOf(x) >= 0; }); }) ? "tumpuk" : "ok";
  }
  function sah(n, sus) {
    var ar = armada(n), ada = {};
    return ar.length > 0 && Array.isArray(sus) && sus.length === ar.length && sus.every(function (s, k) {
      var isi = Array.isArray(s) && s.length === 2 && petak(n, ar[k].panjang, s[0], s[1]);
      return !!isi && isi.every(function (x) { if (ada[x]) return false; return ada[x] = true; });
    });
  }
  function acak(n, dadu) {
    var r = dadu || Math.random, ar = armada(n), s = ar.map(function () { return null; });
    ar.forEach(function (kp, k) {
      var pilihan = [], p, a;
      for (p = 0; p < n * n; p++) for (a = 0; a < 2; a++) if (bisa(n, s, k, p, a) === "ok") pilihan.push([p, a]);
      s[k] = pilihan[Math.floor(r() * pilihan.length)]; // armada kecil di papan ini selalu menyisakan tempat
    });
    return s;
  }

  /* ---------- menembak ---------- */
  function papanBaru(n) { var s = []; for (var i = 0; i < n * n; i++) s.push(0); return { n: n, sel: s, karam: [] }; }
  // Jawaban pemilik kapal untuk satu tembakan: { h: 0 meleset | 1 kena | 2 karam, k: [kapal, petak, arah] saat karam }
  function jawab(w, sus, p) {
    var ar = armada(w.n), h = { h: 0 };
    sus.forEach(function (s, k) {
      var isi = petak(w.n, ar[k].panjang, s[0], s[1]);
      if (isi.indexOf(p) < 0) return;
      var habis = isi.every(function (x) { return x === p || w.sel[x] === 2; }) && !w.karam.some(function (x) { return x[0] === k; });
      h = habis ? { h: 2, k: [k, s[0], s[1]] } : { h: 1 };
    });
    return h;
  }
  // Jawaban yang masuk akal untuk papan ini, disalin bersih; selain itu null.
  function rapiJawab(w, p, j) {
    if (!bulat(p, w.sel.length) || w.sel[p] || !j || typeof j !== "object") return null;
    if (j.h === 0 || j.h === 1) return { h: j.h };
    var k = j.k, ar = armada(w.n);
    if (j.h !== 2 || !Array.isArray(k) || k.length !== 3 || !bulat(k[0], ar.length) || w.karam.some(function (x) { return x[0] === k[0]; })) return null;
    var isi = petak(w.n, ar[k[0]].panjang, k[1], k[2]);
    if (!isi || isi.indexOf(p) < 0 || !isi.every(function (x) { return x === p || w.sel[x] === 2; })) return null;
    return { h: 2, k: [k[0], k[1], k[2]] };
  }
  function catat(w, p, j) {
    var r = rapiJawab(w, p, j); if (!r) return false;
    w.sel[p] = r.h === 0 ? 1 : 2;
    if (r.h === 2) { petak(w.n, armada(w.n)[r.k[0]].panjang, r.k[1], r.k[2]).forEach(function (x) { w.sel[x] = 3; }); w.karam.push(r.k); }
    return true;
  }
  function habis(w) { return w.karam.length === armada(w.n).length; }

  /* ---------- lawan komputer ---------- */
  function tetangga(n, p) {
    var h = [], k = p % n;
    if (p >= n) h.push(p - n); if (p < n * (n - 1)) h.push(p + n); if (k) h.push(p - 1); if (k < n - 1) h.push(p + 1);
    return h;
  }
  function pilihTembakan(w, level, dadu) {
    var r = dadu || Math.random, n = w.n, sel = w.sel, kosong = [], kena = [], i;
    for (i = 0; i < n * n; i++) { if (sel[i] === 0) kosong.push(i); else if (sel[i] === 2) kena.push(i); }
    var satu = function (a) { return a[Math.floor(r() * a.length)]; };
    if (level === "mudah" || (level === "sedang" && !kena.length)) return satu(kosong);
    if (level === "sedang") {
      var dekat = [], garis = [];
      kena.forEach(function (p) {
        tetangga(n, p).forEach(function (q) {
          if (sel[q] !== 0) return;
          dekat.push(q);
          var balik = 2 * p - q; // petak di sisi seberang: sudah kena juga berarti q meneruskan garisnya
          if (tetangga(n, p).indexOf(balik) >= 0 && sel[balik] === 2) garis.push(q);
        });
      });
      return satu(garis.length ? garis : dekat.length ? dekat : kosong);
    }
    // Sulit: hitung semua letak yang masih mungkin untuk kapal yang belum karam; petak yang paling sering terpakai ditembak.
    var nilai = sel.map(function () { return 0; }), karam = w.karam.map(function (x) { return x[0]; });
    armada(n).forEach(function (kp, k) {
      if (karam.indexOf(k) >= 0) return;
      for (var p = 0; p < n * n; p++) for (var a = 0; a < 2; a++) {
        var isi = petak(n, kp.panjang, p, a);
        if (!isi || isi.some(function (x) { return sel[x] === 1 || sel[x] === 3; })) continue;
        var kn = isi.filter(function (x) { return sel[x] === 2; }).length, bobot = Math.pow(30, kn); // letak yang melewati petak kena jauh lebih mungkin
        isi.forEach(function (x) { if (sel[x] === 0) nilai[x] += bobot; });
      }
    });
    var maks = Math.max.apply(null, kosong.map(function (p) { return nilai[p]; }));
    return satu(kosong.filter(function (p) { return nilai[p] === maks; }));
  }

  /* ---------- permainan di satu HP (lawan komputer atau berdua) ---------- */
  // papan[p] = papan tembakan milik pemain p (yang dia tembak ke perairan lawan)
  function baru(n, lagi, s1, s2) { return { n: n, lagi: !!lagi, susun: [null, s1, s2], papan: [null, papanBaru(n), papanBaru(n)], giliran: 1, pemenang: 0, langkah: [] }; }
  function tembak(s, p) {
    var w = s.papan[s.giliran];
    if (s.pemenang || !bulat(p, w.sel.length) || w.sel[p]) return null;
    var j = jawab(w, s.susun[3 - s.giliran], p);
    catat(w, p, j); s.langkah.push(p);
    if (habis(w)) s.pemenang = s.giliran;
    else if (!(s.lagi && j.h)) s.giliran = 3 - s.giliran;
    return j;
  }
  function dariLangkah(n, lagi, s1, s2, daftar) {
    if (!sah(n, s1) || !sah(n, s2) || !Array.isArray(daftar) || daftar.length > 2 * n * n) return null;
    var s = baru(n, lagi, s1, s2);
    return daftar.every(function (p) { return !!tembak(s, p); }) ? s : null;
  }

  /* ---------- main jauh ---------- */
  function heks(b) { return Array.prototype.map.call(b, function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join(""); }
  function garam() { return heks(g.crypto.getRandomValues(new Uint8Array(16))); }
  // Kode ruang dan nomor pemain ikut dikunci: ikatan dari ruang lain atau salinan ikatan lawan tidak berlaku.
  function ikat(kode, siapa, n, sus, gr) {
    var teks = ["perang-kapal", 1, kode, siapa, n, JSON.stringify(sus), gr].join("|");
    return g.crypto.subtle.digest("SHA-256", new TextEncoder().encode(teks)).then(function (b) { return heks(new Uint8Array(b)); });
  }
  function jBaru() { return { n: 0, lagi: false, fase: "atur", siapa: 1, giliran: 1, bidik: -1, pemenang: 0, papan: [null, null, null], ikat: [null, null, null], buka: [null, null, null], langkah: [] }; }
  // Jawaban lawan yang tidak mungkin jujur: petak kena sudah cukup tapi kapal belum karam semua, atau sisa petak tidak cukup lagi.
  function buntu(w) {
    var kena = w.sel.filter(function (v) { return v > 1; }).length, kosong = w.sel.filter(function (v) { return !v; }).length, t = total(w.n);
    return kena >= t || kena + kosong < t;
  }
  // Menjalankan satu kejadian. Pelakunya selalu j.siapa (pemanggil wajib mencocokkan pengirim). false = ditolak, keadaan tidak berubah.
  function jLangkah(j, e) {
    if (!e || typeof e !== "object" || e.t !== j.fase) return false;
    var b = null, w = j.papan[j.giliran];
    if (e.t === "atur") {
      if ((e.n !== 8 && e.n !== 10) || (e.l !== 0 && e.l !== 1)) return false;
      b = { t: "atur", n: e.n, l: e.l }; j.n = e.n; j.lagi = !!e.l; j.papan = [null, papanBaru(e.n), papanBaru(e.n)]; j.fase = "ikat";
    } else if (e.t === "ikat") {
      if (typeof e.h !== "string" || !/^[0-9a-f]{64}$/.test(e.h)) return false;
      b = { t: "ikat", h: e.h }; j.ikat[j.siapa] = e.h;
      if (j.siapa === 1) j.siapa = 2; else { j.siapa = 1; j.fase = "tembak"; }
    } else if (e.t === "tembak") {
      if (!bulat(e.p, w.sel.length) || w.sel[e.p]) return false;
      b = { t: "tembak", p: e.p }; j.bidik = e.p; j.siapa = 3 - j.giliran; j.fase = "jawab";
    } else if (e.t === "jawab") {
      var r = rapiJawab(w, j.bidik, e); if (!r) return false;
      catat(w, j.bidik, r); b = r.k ? { t: "jawab", h: r.h, k: r.k } : { t: "jawab", h: r.h }; j.bidik = -1;
      if (habis(w) || buntu(w)) { j.pemenang = habis(w) ? j.giliran : 0; j.fase = "buka"; j.siapa = 1; }
      else { if (!(j.lagi && r.h)) j.giliran = 3 - j.giliran; j.siapa = j.giliran; j.fase = "tembak"; }
    } else if (e.t === "buka") {
      if (!sah(j.n, e.s) || typeof e.g !== "string" || !/^[0-9a-f]{32}$/.test(e.g)) return false;
      b = { t: "buka", s: e.s.map(function (x) { return [x[0], x[1]]; }), g: e.g }; j.buka[j.siapa] = b;
      if (j.siapa === 1) j.siapa = 2; else { j.siapa = 0; j.fase = "selesai"; }
    } else return false;
    j.langkah.push(b); return true;
  }
  function jDari(daftar) {
    if (!Array.isArray(daftar) || daftar.length > 5 + 4 * 100) return null;
    var j = jBaru();
    return daftar.every(function (e) { return jLangkah(j, e); }) ? j : null;
  }
  // Semua jawaban pemilik kapal cocok dengan susunan yang dia buka?
  function jujur(j, pemilik) {
    var w = papanBaru(j.n), giliran = 1, p = -1, ok = true;
    j.langkah.forEach(function (e) {
      if (e.t === "tembak") p = e.p;
      if (e.t !== "jawab") return;
      if (giliran !== pemilik) { var h = jawab(w, j.buka[pemilik].s, p); if (h.h !== e.h || JSON.stringify(h.k) !== JSON.stringify(e.k)) ok = false; catat(w, p, h); }
      if (!(j.lagi && e.h)) giliran = 3 - giliran;
    });
    return ok;
  }
  // Promise<boolean>: ada pemenang, kedua susunan sama dengan yang dikunci di awal, dan semua jawaban jujur.
  function jPeriksa(j, kode) {
    if (j.fase !== "selesai" || !j.pemenang || !jujur(j, 1) || !jujur(j, 2)) return Promise.resolve(false);
    return Promise.all([1, 2].map(function (p) { return ikat(kode, p, j.n, j.buka[p].s, j.buka[p].g); })).then(function (h) { return h[0] === j.ikat[1] && h[1] === j.ikat[2]; });
  }

  var api = { CONFIG: CONFIG, armada: armada, petak: petak, pas: pas, bisa: bisa, sah: sah, acak: acak, papanBaru: papanBaru, jawab: jawab, catat: catat, habis: habis,
    pilihTembakan: pilihTembakan, baru: baru, tembak: tembak, dariLangkah: dariLangkah, garam: garam, ikat: ikat, jBaru: jBaru, jLangkah: jLangkah, jDari: jDari, jPeriksa: jPeriksa };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.KapalInti = api;
})(typeof window !== "undefined" ? window : globalThis);
