/* Jendral: aturan murni + lawan komputer. Tanpa DOM, tanpa penyimpanan; bisa dipakai lagi di server untuk main online.
   Sumber aturan: ATURAN.md versi pemilik (24 Des 2026). Semua yang masih tebakan ada di CONFIG supaya bisa dibalik satu baris.
   Kartu 0..51 = gambar * 13 + angka. gambar: 0 sekop, 1 hati, 2 keriting, 3 wajik. angka: 0 = 3, 1 = 4, ... 10 = K, 11 = A, 12 = 2.
   Pemain p, di kanannya p + 1 (giliran berlawanan jarum jam). Tiap fungsi mengembalikan keadaan baru, yang lama tidak diubah. */
(function (g) {
  "use strict";
  var CONFIG = {
    hadiah: false,              // skor tidak bisa ditukar apa pun
    daun: "keriting",           // pemilik 24 Des: "daun itu keriting"
    urutSamaGambar: false,      // pemilik 24 Des: urut boleh dilawan gambar lain asal lebih tinggi
    urutSamaPanjang: false,     // pemilik 24 Des: urut 4 dilawan urut 4 atau lebih, dan harus lebih tinggi
    awalSatuan: true,           // tebakan: pembuka 3 daun keluar sendirian; false = boleh di dalam kombinasi
    sepasangSendiri: false,     // tebakan: sepasang tidak bisa berdiri sendiri
    sisaBertiga: "tertutup",    // pemilik 24 Des: bertiga, 1 kartu acak dibuang (tertutup) | "terbuka" = dibuka di meja | "diambil" = diambil pemegang daun terkecil
    empatMulai: false,          // tebakan: empat sama tidak bisa dipakai memulai
    urutBerputar: false,        // tebakan: A-2-3 dan 2-3-4 bukan urut (K-A-2 selalu boleh)
    penerus: "kanan",           // tebakan: pemenang putaran yang kartunya habis diganti "kanan" = orang di kanannya | "pelawan" = pelawan terakhir
    lanjutSampaiSatu: true      // tebakan: main terus sampai tinggal satu orang; false = berhenti begitu ada Jendral
  };
  var GAMBAR = ["sekop", "hati", "keriting", "wajik"], DUA = 12, LANGKAH_MAKS = 1500;
  var TINGKAT_DUA = [3, 2, 0, 1]; // pemilik 24 Des: 2 keriting < 2 wajik < 2 hati < 2 sekop (indeks = nomor gambar); hanya untuk kartu 2
  function kartu(gb, an) { return gb * 13 + an; }
  function gambar(c) { return Math.floor(c / 13); }
  function angka(c) { return c % 13; }
  function namaGambar(gb, aturan) { return GAMBAR[gb] === (aturan || CONFIG).daun ? "daun" : GAMBAR[gb]; }
  function salin(s) { return JSON.parse(JSON.stringify(s)); }
  function urutkan(a) { return a.slice().sort(function (x, y) { return angka(x) - angka(y) || x - y; }); }

  /* ---------- bagi ---------- */
  function pengacak(b) { return function () { b = (b + 0x6d2b79f5) | 0; var t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function bagi(benih, n, aturan) {
    if (n !== 3 && n !== 4) return null;
    aturan = Object.assign({}, aturan || CONFIG);
    var r = pengacak(benih), dek = [], i, j, t, per = Math.floor(52 / n), tangan, ulang = -1;
    for (i = 0; i < 52; i++) dek.push(i);
    do { // pemilik 24 Des: ada pemain tanpa kartu bergambar (J, Q, K) = kocok ulang semua
      ulang++; tangan = [];
      for (i = 51; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = dek[i]; dek[i] = dek[j]; dek[j] = t; }
      for (i = 0; i < n; i++) tangan.push(urutkan(dek.slice(i * per, (i + 1) * per)));
    } while (!tangan.every(function (x) { return x.some(function (c) { return angka(c) > 7 && angka(c) < 11; }); }));
    var sisa = dek.slice(n * per), gb = GAMBAR.indexOf(aturan.daun), wajib, mulai = -1;
    for (i = 0; mulai < 0; i++) { wajib = kartu(gb, i); mulai = tangan.findIndex(function (x) { return x.indexOf(wajib) >= 0; }); }
    if (sisa.length && aturan.sisaBertiga === "diambil") {
      tangan[mulai] = urutkan(tangan[mulai].concat(sisa));
      if (sisa[0] === kartu(gb, 0)) wajib = sisa[0];
      sisa = [];
    }
    return { benih: benih, n: n, aturan: aturan, kocokUlang: ulang, tangan: tangan, sisa: sisa, buang: [], giliran: mulai, wajib: wajib,
      meja: null, tembak: false, tumpukan: [], lewat: tangan.map(function () { return 0; }), selesai: [], tamat: false, langkah: [] };
  }
  function utuh(s) {
    var a = [].concat.apply([], s.tangan).concat(s.sisa, s.buang);
    return a.length === 52 && new Set(a).size === 52 && a.every(function (c) { return Number.isInteger(c) && c >= 0 && c < 52; });
  }

  /* ---------- bentuk kombinasi ---------- */
  function beruntun(a) { for (var i = 1; i < a.length; i++) if (a[i] !== a[i - 1] + 1) return false; return true; }
  // { jenis: satuan|pasang|tiga|empat|gandeng|urut, tinggi, panjang, gambar } atau { alasan }
  function bentuk(kk, aturan) {
    aturan = aturan || CONFIG;
    var a = urutkan(kk), n = a.length, r = a.map(angka), gb = gambar(a[0]), hasil = function (j, t) { return { jenis: j, tinggi: t, panjang: n, gambar: gb }; };
    if (n === 1) return hasil("satuan", r[0]);
    if (r[0] === r[n - 1]) return n === 2 ? (aturan.sepasangSendiri ? hasil("pasang", r[0]) : { alasan: "sepasang" }) : hasil(n === 3 ? "tiga" : "empat", r[0]);
    if (n === 5 && r[0] === r[1] && r[3] === r[4] && (r[2] === r[1] || r[2] === r[3])) {
      var tiga = r[2], dua = r[2] === r[1] ? r[4] : r[0];
      return tiga === 0 || dua < tiga ? hasil("gandeng", tiga) : { alasan: "gandeng" };
    }
    if (n < 3) return { alasan: "bentuk" };
    if (!beruntun(r) && aturan.urutBerputar) r = r.map(function (x) { return x > 10 ? x - 13 : x; }).sort(function (x, y) { return x - y; });
    if (!beruntun(r)) return { alasan: "bentuk" };
    return a.every(function (c) { return gambar(c) === gb; }) ? hasil("urut", r[n - 1]) : { alasan: "urut-gambar" };
  }

  /* ---------- sah ---------- */
  // s boleh keadaan penuh atau pandangan(s, p): hanya tangan p yang dibaca. Alasan berupa kode; kalimatnya ada di layar.
  function sah(s, p, kk) {
    var A = s.aturan, tolak = function (x) { return { ok: false, alasan: x }; };
    if (!Number.isInteger(p) || p < 0 || p >= s.n) return tolak("giliran");
    if (s.tamat || s.selesai.indexOf(p) >= 0) return tolak("selesai");
    if (s.lewat[p] === 1) return tolak("lewat");
    if (s.giliran !== p) return tolak("giliran");
    if (!Array.isArray(kk) || !kk.length) return tolak("kosong");
    if (new Set(kk).size !== kk.length || !kk.every(function (c) { return s.tangan[p].indexOf(c) >= 0; })) return tolak("tangan");
    if (s.wajib >= 0 && (kk.indexOf(s.wajib) < 0 || (A.awalSatuan && kk.length > 1))) return tolak("wajib");
    var b = bentuk(kk, A), M = s.meja, empat = b.jenis === "empat";
    if (b.alasan) return tolak(b.alasan);
    var ya = function (j) { if (j) b.jenis = j; return { ok: true, kombo: b }; };
    if (!M) return empat && !A.empatMulai ? tolak("empat") : ya();
    if (s.tembak) return empat ? ya("tembak") : tolak("tembak-empat");
    var dua = M.jenis === "satuan" && M.tinggi === DUA;
    if (empat && M.jenis !== "empat") return tolak(dua ? "tembak-nanti" : "tembak");
    if (dua) return b.jenis === "satuan" && b.tinggi === DUA && TINGKAT_DUA[b.gambar] > TINGKAT_DUA[M.gambar] ? ya() : tolak("rendah-2");
    if (b.jenis !== M.jenis) return tolak("bentuk-beda");
    if ((b.jenis === "satuan" || (b.jenis === "urut" && A.urutSamaGambar)) && b.gambar !== M.gambar) return tolak("gambar");
    if (b.jenis === "urut" && (A.urutSamaPanjang ? b.panjang !== M.panjang : b.panjang < M.panjang)) return tolak("panjang");
    return b.tinggi > M.tinggi ? ya() : tolak("rendah");
  }
  function pilihan(a, k) { // semua himpunan k kartu dari a
    if (!k) return [[]];
    var o = [];
    a.forEach(function (c, i) { pilihan(a.slice(i + 1), k - 1).forEach(function (x) { o.push([c].concat(x)); }); });
    return o;
  }
  function semuaLangkah(s, p) {
    var t = s.tangan[p], calon = [], per = [], gb, i, j;
    if (!t || s.giliran !== p) return [];
    for (i = 0; i < 13; i++) per.push(t.filter(function (c) { return angka(c) === i; }));
    per.forEach(function (x) { [1, 2, 3, 4].forEach(function (k) { calon = calon.concat(pilihan(x, k)); }); });
    per.forEach(function (x, a) {
      pilihan(x, 3).forEach(function (tiga) { per.forEach(function (y, b) { if (a !== b) pilihan(y, 2).forEach(function (dua) { calon.push(tiga.concat(dua)); }); }); });
    });
    var ada = function (g2, x) { return t.indexOf(kartu(g2, (x + 13) % 13)) >= 0; };
    for (gb = 0; gb < 4; gb++) for (i = s.aturan.urutBerputar ? -2 : 0; i < 11; i++) {
      var lari = [];
      for (j = i; j < (i < 0 ? 11 : 13) && ada(gb, j); j++) { lari.push(kartu(gb, (j + 13) % 13)); if (lari.length > 2) calon.push(lari.slice()); }
    }
    return calon.filter(function (x) { return sah(s, p, x).ok; });
  }

  /* ---------- main / lewat ---------- */
  function aktif(s, p) { return s.selesai.indexOf(p) < 0; }
  function kanan(s, p, cocok) { for (var i = 1; i <= s.n; i++) { var q = (p + i) % s.n; if (cocok(q)) return q; } return -1; }
  function tinggal(s) { return s.tangan.map(function (_, i) { return i; }).filter(function (i) { return aktif(s, i); }); }
  function tutup(s) { s.selesai = s.selesai.concat(tinggal(s).sort(function (a, b) { return s.tangan[a].length - s.tangan[b].length || a - b; })); s.tamat = true; }
  function pegangEmpat(t) { return t.some(function (c) { return t.filter(function (x) { return angka(x) === angka(c); }).length === 4; }); }
  // Giliran berikutnya sesudah p; tidak ada lagi yang bisa melawan = putaran habis. Mengembalikan pemenang putaran atau -1.
  function lanjut(s, p) {
    var w = s.meja.pemain, bisa = function (x) { return x !== w && aktif(s, x) && !s.lewat[x] && (!s.tembak || pegangEmpat(s.tangan[x])); };
    var q = kanan(s, p, bisa);
    // 2 sudah tidak ditinggikan lagi: pemegang empat sama, termasuk yang tadi lewat, ditanya bergiliran dari kanan pemilik 2
    if (q < 0 && !s.tembak && s.meja.jenis === "satuan" && s.meja.tinggi === DUA) {
      s.tembak = true; s.lewat = s.lewat.map(function () { return 0; }); q = kanan(s, w, bisa);
    }
    if (q >= 0) { s.giliran = q; return -1; }
    q = w;
    if (!aktif(s, w)) {
      q = -1;
      if (s.aturan.penerus === "pelawan") s.tumpukan.forEach(function (t) { if (aktif(s, t.pemain)) q = t.pemain; });
      if (q < 0) q = kanan(s, w, function (x) { return aktif(s, x); });
    }
    if (tinggal(s).length === 1) tutup(s);
    s.giliran = q; s.meja = null; s.tembak = false; s.tumpukan = []; s.lewat = s.lewat.map(function () { return 0; });
    return w;
  }
  // { ok, s, kombo, habis, pemenang } ; pemenang = pemain yang memenangkan putaran, -1 bila putaran belum habis.
  function main(s, p, kk) {
    var h = sah(s, p, kk); if (!h.ok) return h;
    s = salin(s); kk = urutkan(kk); var korban = s.meja && s.meja.pemain;
    s.tangan[p] = s.tangan[p].filter(function (c) { return kk.indexOf(c) < 0; });
    s.buang = s.buang.concat(kk); s.wajib = -1; s.langkah.push(kk);
    s.meja = Object.assign({}, h.kombo, { pemain: p, kartu: kk });
    s.tumpukan.push({ pemain: p, kartu: kk });
    var habis = !s.tangan[p].length, w = -1;
    if (h.kombo.jenis === "tembak") { // pemilik 24 Des: permainan langsung selesai, penembak naik, pemilik 2 terakhir paling bawah
      s.selesai = s.selesai.filter(function (x) { return x !== korban; }); if (habis || aktif(s, p)) s.selesai.push(p);
      tutup(s); s.selesai = s.selesai.filter(function (x) { return x !== korban; }).concat(korban); s.korban = korban;
    } else if (habis) {
      s.selesai.push(p); var T = tinggal(s), dua = s.meja.jenis === "satuan" && s.meja.tinggi === DUA;
      // kartu terakhirnya 2 dan lawannya pegang empat sama: tunggu dulu kesempatan nembak
      if ((T.length === 1 || !s.aturan.lanjutSampaiSatu) && !(dua && T.some(function (x) { return pegangEmpat(s.tangan[x]); }))) tutup(s);
    }
    if (!s.tamat) w = lanjut(s, p);
    return { ok: true, s: s, kombo: h.kombo, habis: habis, pemenang: w };
  }
  function lewat(s, p) {
    var tolak = function (x) { return { ok: false, alasan: x }; };
    if (!Number.isInteger(p) || s.tamat || s.giliran !== p) return tolak("giliran");
    if (!s.meja) return tolak("mulai");
    s = salin(s); s.lewat[p] = 1; s.langkah.push(0);
    return { ok: true, s: s, pemenang: lanjut(s, p) };
  }
  function urutanSelesai(s) { return s.selesai.slice(); }

  /* ---------- simpanan: benih + langkah, diputar ulang lewat aturan yang sama (52 kartu unik dengan sendirinya) ---------- */
  function keSimpanan(s) { return { v: 8, benih: s.benih, n: s.n, langkah: s.langkah }; }
  function dariSimpanan(d, aturan) {
    if (!d || typeof d !== "object" || !Number.isInteger(d.benih) || d.benih < 0 || d.benih > 4294967295 || !Array.isArray(d.langkah) || d.langkah.length > LANGKAH_MAKS) return null;
    var s = bagi(d.benih, d.n, aturan), i, h;
    if (!s) return null;
    for (i = 0; i < d.langkah.length; i++) { h = d.langkah[i] === 0 ? lewat(s, s.giliran) : main(s, s.giliran, d.langkah[i]); if (!h.ok) return null; s = h.s; }
    return utuh(s) ? s : null;
  }

  /* ---------- komputer ---------- */
  // Yang boleh dilihat pemain p: kartunya sendiri dan semua yang sudah terbuka. Tangan lawan null, benih tidak ikut.
  function pandangan(s, p) {
    return salin({ aku: p, n: s.n, aturan: s.aturan, tangan: s.tangan.map(function (t, i) { return i === p ? t : null; }), jumlah: s.tangan.map(function (t) { return t.length; }),
      sisa: s.aturan.sisaBertiga === "tertutup" ? [] : s.sisa, buang: s.buang, giliran: s.giliran, wajib: s.wajib, meja: s.meja, tembak: s.tembak, tumpukan: s.tumpukan, lewat: s.lewat, selesai: s.selesai, tamat: s.tamat });
  }
  function buangDari(t, kk) { return t.filter(function (c) { return kk.indexOf(c) < 0; }); }
  // Kira-kira berapa kali jalan lagi sampai tangan habis. harga(kartu) = beban satu kartu lepas.
  function beban(t, harga) {
    function ambilTiga(h) {
      for (var r = 0; r < 13; r++) { var x = h.sisa.filter(function (c) { return angka(c) === r; }); if (x.length > 2) { h.sisa = buangDari(h.sisa, x.slice(0, 3)); h.tiga.push(r); } }
    }
    function ambilUrut(h) {
      for (var gb = 0; gb < 4; gb++) for (var r = 0, l = []; r <= 13; r++) {
        if (r < 13 && h.sisa.indexOf(kartu(gb, r)) >= 0) l.push(kartu(gb, r));
        else { if (l.length > 2) { h.sisa = buangDari(h.sisa, l); h.n++; } l = []; }
      }
    }
    return Math.min.apply(null, [[ambilTiga, ambilUrut], [ambilUrut, ambilTiga]].map(function (cara) {
      var h = { sisa: t, tiga: [], n: 0 }; cara[0](h); cara[1](h);
      h.tiga.forEach(function (r) { // tiga sama membawa sepasang yang lebih kecil
        for (var q = 0; q < 13; q++) { var x = h.sisa.filter(function (c) { return angka(c) === q; }); if (x.length === 2 && (r === 0 || q < r)) { h.sisa = buangDari(h.sisa, x); break; } }
      });
      return (h.n + h.tiga.length) * .7 + h.sisa.reduce(function (a, c) { return a + harga(c); }, 0);
    }));
  }
  function hargaBiasa(c) { return 1 - angka(c) * .06; }
  // Kartu yang belum terlihat dari sudut p (di tangan lawan mana pun).
  function belumTerlihat(v) { var lihat = new Set(v.tangan[v.aku].concat(v.buang, v.sisa)), a = []; for (var c = 0; c < 52; c++) if (!lihat.has(c)) a.push(c); return a; }
  function takTerkalahkan(kk, U, aturan) {
    var b = bentuk(kk, aturan), ada = function (r, k) { return U.filter(function (c) { return angka(c) === r; }).length >= k; }, r, gb;
    if (b.jenis === "satuan" && b.tinggi < DUA) return !U.some(function (c) { return gambar(c) === b.gambar && angka(c) > b.tinggi; });
    if (b.jenis === "urut") {
      for (gb = 0; gb < 4; gb++) if (gb === b.gambar || !aturan.urutSamaGambar) for (r = b.tinggi + 1; r < 13; r++) {
        for (var i = 0; i < b.panjang && U.indexOf(kartu(gb, r - i)) >= 0; i++); if (i === b.panjang) return false;
      }
      return true;
    }
    if (b.jenis === "satuan") { if (U.some(function (c) { return angka(c) === DUA && TINGKAT_DUA[gambar(c)] > TINGKAT_DUA[b.gambar]; })) return false; for (r = 0; r < 13; r++) if (ada(r, 4)) return false; return true; }
    for (r = b.tinggi + 1; r < 13; r++) if (ada(r, b.jenis === "empat" ? 4 : b.jenis === "pasang" ? 2 : 3)) return false;
    return true;
  }
  // Angka bobot dipilih dari 1200 permainan tiruan per gabungan: melawan Mudah berempat, Sedang menang 32%, Sulit 38% (adil = 25%).
  // Mengembalikan daftar kartu, atau null = lewat. v = pandangan(s, p).
  function pikir(v, tingkat) {
    var p = v.aku, t = v.tangan[p], semua = semuaLangkah(v, p), A = v.aturan;
    if (!semua.length) return null;
    if (v.tembak) return semua[0]; // menembak = langsung menang
    var tinggi = function (kk) { return bentuk(kk, A).tinggi; };
    semua.sort(function (a, b) { return tinggi(a) - tinggi(b) || a.length - b.length || a[0] - b[0]; });
    if (tingkat === "mudah") return semua[0];
    var U = tingkat === "sulit" ? belumTerlihat(v) : null;
    var harga = U ? function (c) { var n = U.filter(function (x) { return gambar(x) === gambar(c) && angka(x) > angka(c); }).length; return n ? Math.min(1, .6 + n * .08) : .15; } : hargaBiasa;
    var kini = beban(t, harga), terkecil = Math.min.apply(null, v.jumlah.filter(function (n, i) { return i !== p && n > 0; }));
    var terbaik = null, nilai = v.meja ? 0 : -Infinity;
    semua.forEach(function (kk) {
      var sisa = buangDari(t, kk), b = beban(sisa, harga), dua = kk.filter(function (c) { return angka(c) === DUA; }).length, x = kini - b;
      if (!sisa.length) x += 100;
      if (dua && b > 4) x -= dua * .7;                                // simpan 2 selama masih banyak yang harus dikeluarkan
      if (!v.meja) x += kk.length * .3 - tinggi(kk) * .05;              // memulai: buang yang banyak dan yang kecil dulu
      else x += .4;                                                     // merebut giliran juga berharga
      if (U) {
        var kuat = takTerkalahkan(kk, U, A);
        if (kuat && b <= 1.2) x += 3;                                   // hampir habis: rebut giliran dulu, sisanya menyusul
        else if (kuat) x += v.meja ? .35 : .1;
        else if (!v.meja && kk.length === 1 && terkecil < 3) x -= .5;   // lawan hampir habis: jangan beri kartu satuan yang gampang dilawan
        if (v.meja && terkecil < 3 && dua) x += .5;
      }
      if (x > nilai + 1e-9) { nilai = x; terbaik = kk; }
    });
    return terbaik;
  }

  var api = { CONFIG: CONFIG, GAMBAR: GAMBAR, kartu: kartu, gambar: gambar, angka: angka, namaGambar: namaGambar, bagi: bagi, utuh: utuh, bentuk: bentuk, sah: sah, semuaLangkah: semuaLangkah,
    main: main, lewat: lewat, urutanSelesai: urutanSelesai, keSimpanan: keSimpanan, dariSimpanan: dariSimpanan, pandangan: pandangan, pikir: pikir };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.JendralInti = api;
})(typeof window !== "undefined" ? window : globalThis);
