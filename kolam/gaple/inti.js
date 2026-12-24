/* Gaple: aturan murni + lawan komputer. Tanpa DOM, tanpa penyimpanan; bisa dipakai lagi di server untuk main online.
   Sumber: pagat.com/domino/line/gaple.html dan .../block.html, ditambah keputusan pemilik 24 Des 2026. Semua yang berbeda antar daerah ada di CONFIG.
   Balok 0..27 = pasangan angka a <= b (0-0, 0-1, ... 6-6). Sesudah pemain p giliran p + 1; arah di layar diatur tempat().
   Sisi 0 = ujung kiri rangkaian, 1 = ujung kanan. Tiap fungsi mengembalikan keadaan baru, yang lama tidak diubah. */
(function (g) {
  "use strict";
  var CONFIG = {
    hadiah: false,             // skor tidak bisa ditukar apa pun
    batas: { 2: 25, 3: 50, 4: 50 }, // tebakan: selesai begitu ada yang mencapai titik ini, per jumlah pemain (sekitar 5 menit); 0 = satu ronde
    arah: "lawanJarum",        // tebakan (sama dengan Jendral): "lawanJarum" | "jarum"
    mulaiPertama: "balak0",    // pemilik 24 Des: ronde pertama dibuka pemegang 0-0 | "balak6" = 6-6 | "acak". 0-0 ikut dikeluarkan = kembar berikutnya (pemilik 24 Des)
    pembukaWajib: true,        // tebakan: balok pembuka ronde pertama wajib 0-0 itu; false = pemegangnya bebas memilih
    mulaiBerikut: "pemenang",  // pemilik 24 Des: ronde berikutnya dibuka pemenang ronde sebelumnya | "gilir" = bergantian | "balak" = pemegang 0-0 lagi
    pembukaKembar: false,      // tebakan: pemenang bebas memilih balok pembuka; true (pagat) = harus kembar, tidak punya = pindah ke orang berikutnya
    // pemilik 24 Des: balok dibagi rata sampai habis (berempat 7, bertiga 9 + 1 balok acak dikeluarkan tertutup), tanpa tumpukan ambil
    bagianBerdua: "rata",      // tebakan (turunan aturan di atas): berdua 14 balok | "tujuh" = 7 balok, 14 dikeluarkan
    kocokUlangKembar: 0,       // tebakan: 0 = tidak pernah; 6 = kocok ulang bila ada yang memegang 6 balok kembar atau lebih
    tidakBisa: "lewat",        // pemilik 24 Des: tidak punya = lewat | "buang" (pagat) = menutup satu balok, titiknya tetap dihitung
    lewatSengaja: false,       // tebakan: masih punya balok yang cocok = tidak boleh lewat
    seriMacet: "terkecil",     // tebakan (pagat): titik seri saat gaple, menang yang memegang balok terkecil | "bersama"
    macetPemenangNol: true,    // tebakan: pemenang gaple tidak menanggung titik sisanya
    nilaiKosong: 0,            // tebakan: nilai 0-0 di tangan; 25 = sebagian daerah, kecuali masih ada balok kosong lain
    seriAkhir: "ronde"         // tebakan: titik terkecil seri di akhir = main satu ronde lagi | "bersama" = menang bersama
  };
  var JAUH_BERDUA = .06; // peluang Sulit berpikir jauh saat berdua, lihat pikir()
  var LANGKAH_MAKS = 4000, PASANG = [], NOMOR = [];
  for (var x = 0; x < 7; x++) for (var y = x; y < 7; y++) { NOMOR[x * 7 + y] = NOMOR[y * 7 + x] = PASANG.length; PASANG.push([x, y]); }
  function balok(a, b) { return NOMOR[a * 7 + b]; }
  function titik(c) { return PASANG[c].slice(); }
  function nilai(c) { return PASANG[c][0] + PASANG[c][1]; }
  function kembar(c) { return PASANG[c][0] === PASANG[c][1]; }
  function punya(c, n) { return PASANG[c][0] === n || PASANG[c][1] === n; }
  function lain(c, n) { return PASANG[c][0] === n ? PASANG[c][1] : PASANG[c][0]; }
  function jumlah(a) { return a.reduce(function (t, c) { return t + nilai(c); }, 0); }
  function salin(s) { return JSON.parse(JSON.stringify(s)); }
  function tempat(n, arah) { var a = []; for (var i = 1; i < n; i++) a.push(i); return (arah || CONFIG.arah) === "jarum" ? a : a.reverse(); } // nomor lawan di layar, kiri ke kanan

  /* ---------- bagi ---------- */
  function pengacak(b) { return function () { b = (b + 0x6d2b79f5) | 0; var t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function acak(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function kosongkan(n) { var a = []; while (n--) a.push([]); return a; }
  // Mengisi ronde baru di s. mulai = pembuka dari ronde sebelumnya, -1 = ronde pertama.
  function kocok(s, mulai) {
    var A = s.aturan, r = pengacak((s.benih + Math.imul(s.ronde, 0x9e3779b1)) | 0), i, w, dek, per = s.n === 2 && A.bagianBerdua === "tujuh" ? 7 : Math.floor(28 / s.n);
    s.kocokUlang = -1;
    do {
      s.kocokUlang++; dek = acak(PASANG.map(function (p, k) { return k; }), r); s.tangan = [];
      for (i = 0; i < s.n; i++) s.tangan.push(dek.slice(i * per, (i + 1) * per).sort(function (p, q) { return p - q; }));
    } while (A.kocokUlangKembar && s.tangan.some(function (t) { return t.filter(kembar).length >= A.kocokUlangKembar; }));
    s.keluar = dek.slice(s.n * per); s.buang = kosongkan(s.n); s.kosong = kosongkan(s.n); s.rantai = []; s.pertama = -1; s.ujung = null; s.wajib = -1; s.harusKembar = false; s.hasil = null;
    var pemegang = function (c) { return s.tangan.findIndex(function (t) { return t.indexOf(c) >= 0; }); };
    if (mulai < 0 && A.mulaiPertama === "acak") mulai = Math.floor(r() * s.n);
    else if (mulai < 0) {
      for (i = 0; i < 7 && mulai < 0; i++) { w = A.mulaiPertama === "balak6" ? 6 - i : i; w = balok(w, w); mulai = pemegang(w); }
      if (mulai < 0) { w = [].concat.apply([], s.tangan).sort(function (p, q) { return nilai(p) - nilai(q) || p - q; })[0]; mulai = pemegang(w); } // tidak ada kembar sama sekali: balok dengan titik terkecil
      if (A.pembukaWajib) s.wajib = w;
    } else if (A.pembukaKembar && s.tangan.some(function (t) { return t.some(kembar); })) {
      s.harusKembar = true; while (!s.tangan[mulai].some(kembar)) mulai = (mulai + 1) % s.n;
    }
    s.giliran = s.pembuka = mulai; return s;
  }
  function bagi(benih, n, o) {
    if (n !== 2 && n !== 3 && n !== 4) return null;
    var A = Object.assign({}, (o && o.aturan) || CONFIG), skor = []; while (skor.length < n) skor.push(0);
    return kocok({ benih: benih, n: n, aturan: A, batas: o && o.batas != null ? o.batas : A.batas[n], ronde: 1, skor: skor, tamat: false, juara: [], langkah: [] }, -1);
  }
  function lanjut(s) {
    if (!s.hasil || s.tamat) return null;
    var m = s.aturan.mulaiBerikut, mulai = m === "pemenang" ? s.hasil.pemenang[0] : m === "gilir" ? (s.pembuka + 1) % s.n : -1;
    s = salin(s); s.ronde++; s.langkah.push(-3); return kocok(s, mulai);
  }
  function utuh(s) {
    var a = [].concat.apply(s.keluar.concat(s.rantai.map(function (r) { return r.c; })), s.tangan.concat(s.buang));
    return a.length === 28 && new Set(a).size === 28 && a.every(function (c) { return Number.isInteger(c) && c >= 0 && c < 28; });
  }

  /* ---------- langkah ---------- */
  // s boleh keadaan penuh atau pandangan(s, p): hanya tangan p yang dibaca. Alasan berupa kode; kalimatnya ada di layar.
  function tolak(x) { return { ok: false, alasan: x }; }
  function bolehJalan(s, p) { return !s.hasil && s.giliran === p; }
  function sah(s, p, c, sisi) {
    if (!bolehJalan(s, p)) return tolak("giliran");
    if (!Number.isInteger(c) || s.tangan[p].indexOf(c) < 0) return tolak("tangan");
    if (sisi !== 0 && sisi !== 1) return tolak("ujung");
    if (!s.ujung) return s.wajib >= 0 && c !== s.wajib ? tolak("wajib") : s.harusKembar && !kembar(c) ? tolak("kembar") : { ok: true };
    return punya(c, s.ujung[sisi]) ? { ok: true } : tolak(punya(c, s.ujung[1 - sisi]) ? "ujung" : "beda");
  }
  // Dua ujung berangka sama (atau meja kosong) = satu pilihan saja, di kanan.
  function semuaLangkah(s, p) {
    var h = [], satu = !s.ujung || s.ujung[0] === s.ujung[1];
    if (bolehJalan(s, p)) s.tangan[p].forEach(function (c) { for (var k = satu ? 1 : 0; k < 2; k++) if (sah(s, p, c, k).ok) h.push({ c: c, sisi: k }); });
    return h;
  }
  // Yang harus dilakukan pemain yang sedang jalan: "main" | "buang" | "lewat"
  function harus(s) { return semuaLangkah(s, s.giliran).length ? "main" : s.aturan.tidakBisa === "buang" ? "buang" : "lewat"; }
  function catatKosong(s, p) { s.ujung.forEach(function (n) { if (s.kosong[p].indexOf(n) < 0) s.kosong[p].push(n); }); }
  function main(s, p, c, sisi) {
    var h = sah(s, p, c, sisi); if (!h.ok) return h;
    s = salin(s); s.langkah.push(c * 2 + sisi); s.tangan[p].splice(s.tangan[p].indexOf(c), 1);
    if (!s.ujung) { s.rantai = [{ c: c, a: PASANG[c][0], b: PASANG[c][1], p: p }]; s.pertama = c; s.ujung = titik(c); s.wajib = -1; s.harusKembar = false; }
    else {
      var n = s.ujung[sisi], m = lain(c, n);
      if (sisi) s.rantai.push({ c: c, a: n, b: m, p: p }); else s.rantai.unshift({ c: c, a: m, b: n, p: p });
      s.ujung[sisi] = m;
    }
    return maju(s, p);
  }
  function lewat(s, p) {
    if (!bolehJalan(s, p)) return tolak("giliran");
    var k = harus(s), sengaja = k === "main" && s.aturan.lewatSengaja && !!s.ujung; if (k !== "lewat" && !sengaja) return tolak(k === "main" ? "punya" : k);
    s = salin(s); s.langkah.push(-1); if (!sengaja) catatKosong(s, p); return maju(s, p);
  }
  function buang(s, p, c) {
    if (!bolehJalan(s, p) || harus(s) !== "buang" || s.tangan[p].indexOf(c) < 0) return tolak("buang");
    s = salin(s); s.langkah.push(-10 - c); s.tangan[p].splice(s.tangan[p].indexOf(c), 1); s.buang[p].push(c); catatKosong(s, p); return maju(s, p);
  }
  // k: {c, sisi} | {buang: c} | "lewat" (keluaran pikir)
  function jalan(s, p, k) { return k === "lewat" ? lewat(s, p) : k && k.buang != null ? buang(s, p, k.buang) : k ? main(s, p, k.c, k.sisi) : tolak("tangan"); }
  function macet(s) {
    return !s.tangan.some(function (t) { return t.some(function (c) { return punya(c, s.ujung[0]) || punya(c, s.ujung[1]); }); });
  }
  function maju(s, p) {
    if (!s.tangan[p].length) return hitung(s, "habis", p);
    if (macet(s)) return hitung(s, "macet");
    s.giliran = (p + 1) % s.n; return { ok: true, s: s };
  }

  /* ---------- hitung titik ---------- */
  function hitung(s, jenis, p) {
    var A = s.aturan, t = s.tangan.map(function (x, i) {
      x = x.concat(s.buang[i]); return jumlah(x) + (A.nilaiKosong && x.indexOf(0) >= 0 && !x.some(function (c) { return c && punya(c, 0); }) ? A.nilaiKosong : 0);
    }), kecil = Math.min.apply(null, t), w = [];
    if (jenis === "habis" && A.tidakBisa !== "buang") w = [p]; else t.forEach(function (v, i) { if (v === kecil) w.push(i); });
    var kunci = function (i) { return Math.min.apply(null, s.tangan[i].concat(s.buang[i]).map(function (c) { return nilai(c) * 10 + PASANG[c][0]; }).concat(999)); };
    if (w.length > 1 && A.seriMacet === "terkecil") w = [w.sort(function (a, b) { return kunci(a) - kunci(b); })[0]];
    // pemilik 24 Des: pemenang di atas, lalu titik sedikit ke banyak; titik terbanyak = paling kalah (seri = semuanya, tebakan)
    var banyak = Math.max.apply(null, t), kalah = [], urutan = t.map(function (v, i) { if (v === banyak && w.indexOf(i) < 0) kalah.push(i); return i; });
    urutan.sort(function (a, b) { return (w.indexOf(b) >= 0) - (w.indexOf(a) >= 0) || t[a] - t[b] || kunci(a) - kunci(b); });
    var tambah = t.map(function (v, i) { return w.indexOf(i) >= 0 && (jenis === "habis" || A.macetPemenangNol) ? 0 : v; });
    s.hasil = { jenis: jenis, titik: t, pemenang: w, kalah: kalah, urutan: urutan, tambah: tambah }; s.skor = s.skor.map(function (v, i) { return v + tambah[i]; }); s.giliran = -1;
    if (!s.batas) { s.tamat = true; s.juara = w; }
    else if (Math.max.apply(null, s.skor) >= s.batas) {
      var m = Math.min.apply(null, s.skor), j = []; s.skor.forEach(function (v, i) { if (v === m) j.push(i); });
      if (j.length === 1 || A.seriAkhir === "bersama") { s.tamat = true; s.juara = j; }
    }
    return { ok: true, s: s, jenis: jenis };
  }

  /* ---------- simpanan: kocokan + daftar langkah, diputar ulang saat dibuka ---------- */
  function keSimpanan(s) { return { v: 1, benih: s.benih, n: s.n, batas: s.batas, langkah: s.langkah.slice() }; }
  function dariSimpanan(d) {
    if (!d || d.v !== 1 || !Number.isInteger(d.benih) || d.benih < 0 || d.benih > 4294967295 || !Number.isInteger(d.batas) || d.batas < 0 || d.batas > 500 || !Array.isArray(d.langkah) || d.langkah.length > LANGKAH_MAKS) return null;
    var s = bagi(d.benih, d.n, { batas: d.batas }), i, k, h; if (!s) return null;
    for (i = 0; i < d.langkah.length; i++) {
      k = d.langkah[i]; if (!Number.isInteger(k)) return null;
      if (k === -3) { s = lanjut(s); if (!s) return null; continue; }
      h = k === -1 ? lewat(s, s.giliran) : k <= -10 ? buang(s, s.giliran, -10 - k) : main(s, s.giliran, k >> 1, k & 1);
      if (!h.ok) return null; s = h.s;
    }
    return s;
  }

  /* ---------- yang boleh dilihat pemain p ---------- */
  function pandangan(s, p) {
    return salin({ aku: p, n: s.n, aturan: s.aturan, batas: s.batas, ronde: s.ronde, skor: s.skor, tangan: s.tangan.map(function (t, i) { return i === p ? t : null; }), jumlah: s.tangan.map(function (t) { return t.length; }),
      buang: s.buang.map(function (t) { return t.length; }), rantai: s.rantai, pertama: s.pertama, ujung: s.ujung, kosong: s.kosong, giliran: s.giliran, pembuka: s.pembuka, wajib: s.wajib, harusKembar: s.harusKembar, hasil: s.hasil, tamat: s.tamat, juara: s.juara });
  }

  /* ---------- lawan komputer ---------- */
  // Nilai satu langkah tanpa melihat lawan: buang titik besar dan kembar dulu, sisakan teman untuk ujung yang baru.
  function dasar(t, c, sisi, ujung) {
    var u = ujung ? [ujung[0], ujung[1]] : titik(c), x = nilai(c) + (kembar(c) ? 5 : 0), i;
    if (ujung) u[sisi] = lain(c, ujung[sisi]);
    for (i = 0; i < t.length; i++) if (t[i] !== c && (punya(t[i], u[0]) || punya(t[i], u[1]))) x += 2.5;
    return x;
  }
  function terbaik(t, ujung, r) { // langkah terbaik untuk tangan t, atau null
    var b = null, n = -1, i, k, x;
    for (i = 0; i < t.length; i++) for (k = 0; k < 2; k++) if (punya(t[i], ujung[k])) { x = dasar(t, t[i], k, ujung) + (r ? r() * 4 : 0); if (x > n) { n = x; b = { c: t[i], sisi: k }; } }
    return b;
  }
  // Bagikan balok yang belum terlihat ke lawan, menghormati angka yang membuat mereka lewat.
  function duga(v, gelap, r) {
    for (var coba = 0; coba < 12; coba++) {
      var g2 = acak(gelap.slice(), r), t = [], ok = true, urut = v.jumlah.map(function (x, i) { return i; }).filter(function (i) { return i !== v.aku; }).sort(function (a, b) { return v.kosong[b].length - v.kosong[a].length; });
      t[v.aku] = v.tangan[v.aku];
      for (var q = 0; q < urut.length; q++) {
        var p = urut[q], h = [];
        for (var i = 0; i < g2.length && h.length < v.jumlah[p]; i++) if (coba > 10 || !v.kosong[p].some(function (n) { return punya(g2[i], n); })) h.push(g2.splice(i--, 1)[0]);
        if (h.length < v.jumlah[p]) ok = false; t[p] = h;
      }
      if (ok) return t;
    }
    return t;
  }
  // shortcut: permainan tiruan memakai aturan lewat biasa; bila CONFIG.tidakBisa diganti "buang", Sulit tetap sah tapi dugaannya kasar. Tambah di sini bila aturan itu dipakai.
  function tiru(v, t, k, r) {
    t = t.map(function (x) { return x.slice(); }); var p = v.aku, u = v.ujung && v.ujung.slice(), lw = 0, w = -1, total, i;
    while (true) {
      if (k) {
        t[p].splice(t[p].indexOf(k.c), 1); if (u) u[k.sisi] = lain(k.c, u[k.sisi]); else u = titik(k.c); lw = 0;
        if (!t[p].length) { w = p; break; }
      } else if (++lw >= v.n) break;
      p = (p + 1) % v.n; k = terbaik(t[p], u, r);
    }
    total = t.map(jumlah); if (w < 0) { w = v.aku; for (i = 0; i < v.n; i++) if (total[i] < total[w]) w = i; }
    var aku = total[v.aku], semua = total.reduce(function (a, b) { return a + b; }, 0);
    return w === v.aku ? 22 + (semua - aku) / (v.n - 1) * .3 : -aku;
  }
  // v = pandangan(s, p). Mengembalikan langkah untuk jalan(). Mudah: asal cocok. Sedang: buang yang besar. Sulit: ingat lewatnya lawan dan mencoba-coba lanjutannya.
  function pikir(v, tingkat) {
    var p = v.aku, t = v.tangan[p], semua = semuaLangkah(v, p), k = harus(v);
    if (k === "buang") return { buang: t.slice().sort(function (a, b) { return nilai(a) - nilai(b); })[0] };
    if (k !== "main") return k;
    var r = pengacak(t.reduce(function (h, c) { return Math.imul(h, 31) + c | 0; }, v.rantai.length * 97 + v.ronde * 13 + p));
    if (tingkat === "mudah") return semua[Math.floor(r() * semua.length)];
    // Berdua 14-14 semua balok lawan bisa dihitung persis; Sulit yang selalu mencoba lanjutannya menang 95% per ronde.
    // Supaya masih bisa dikalahkan, berdua ia biasanya hanya ingat angka yang membuatmu lewat, dan sesekali saja berpikir jauh.
    var sulit = tingkat === "sulit", ingat = function (m) {
      if (!sulit || v.n > 2) return 0;
      var u = v.ujung ? v.ujung.slice() : titik(m.c); if (v.ujung) u[m.sisi] = lain(m.c, u[m.sisi]);
      return u.filter(function (n) { return v.kosong[1 - p].indexOf(n) >= 0; }).length * 5;
    };
    if (!sulit || semua.length === 1 || (v.n === 2 && r() > JAUH_BERDUA)) return semua.map(function (m) { return [dasar(t, m.c, m.sisi, v.ujung) + ingat(m), m]; }).sort(function (a, b) { return b[0] - a[0]; })[0][1];
    var lihat = t.concat(v.rantai.map(function (x) { return x.c; })), gelap = PASANG.map(function (x, i) { return i; }).filter(function (c) { return lihat.indexOf(c) < 0; }), skor = semua.map(function () { return 0; });
    for (var i = 0; i < 90; i++) { var d = duga(v, gelap, r); semua.forEach(function (m, j) { skor[j] += tiru(v, d, m, r); }); }
    return semua[skor.indexOf(Math.max.apply(null, skor))];
  }

  var api = { CONFIG: CONFIG, balok: balok, titik: titik, nilai: nilai, kembar: kembar, jumlah: jumlah, tempat: tempat, bagi: bagi, lanjut: lanjut, utuh: utuh, sah: sah, semuaLangkah: semuaLangkah, harus: harus,
    main: main, lewat: lewat, buang: buang, jalan: jalan, keSimpanan: keSimpanan, dariSimpanan: dariSimpanan, pandangan: pandangan, pikir: pikir };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GapleInti = api;
})(typeof window !== "undefined" ? window : globalThis);
