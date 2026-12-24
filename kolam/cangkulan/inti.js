/* Cangkulan: aturan murni + lawan komputer. Tanpa DOM, tanpa penyimpanan; bisa dipakai lagi di server untuk main online.
   Sumber aturan: pagat.com/inflation/cangkul.html dan gamerules.com/rules/cangkul. Semua yang bisa beda antar meja ada di CONFIG.
   Kartu 0..51 = gambar * 13 + angka. gambar: 0 sekop, 1 hati, 2 daun (keriting), 3 wajik. angka: 0 = As, 1 = 2, ... 12 = Raja. 52, 53 = joker (gambar 4).
   Pemain p, di kanannya p + 1 (giliran berlawanan jarum jam). main dan cangkul mengembalikan keadaan baru, yang lama tidak diubah. */
(function (g) {
  "use strict";
  var CONFIG = {
    hadiah: false,             // skor tidak bisa ditukar apa pun
    kartuAwal: 7,              // tebakan: 7 kartu tiap orang
    pembuka: "tumpukan",       // tebakan: satu kartu tumpukan dibuka dan semua mengikutinya | "bebas" = pemain pertama memulai kartu apa saja
    mulai: "acak",             // tebakan: yang jalan pertama diacak | "tuan" = kursi 0
    arah: "kanan",             // berlawanan jarum jam, sama dengan Jendral | "kiri" = searah jarum jam
    asTinggi: true,            // tebakan: As di atas Raja; false = As paling rendah
    habisTumpukan: "ambil",    // tebakan: tumpukan habis dan tidak punya gambarnya = memungut kartu di meja | "lewat" = dilewati saja
    joker: 0,                  // tebakan: tanpa joker; 1 atau 2 = joker cocok untuk semua gambar dan selalu menang
    penerus: "berikut",        // tebakan: pemenang putaran yang kartunya habis diganti orang sesudahnya | "tertinggi" = pemilik kartu tertinggi berikutnya
    sampaiSatu: true,          // tebakan: main terus sampai tinggal satu orang (dia kalah); false = berhenti begitu ada yang habis
    batasPutaran: 60           // batas aman: lewat ini permainan ditutup, urut dari kartu paling sedikit
  };
  var GAMBAR = ["sekop", "hati", "daun", "wajik", "joker"], LANGKAH_MAKS = 2000;
  function kartu(gb, an) { return gb * 13 + an; }
  function gambar(c) { return Math.floor(c / 13); }
  function angka(c) { return c % 13; }
  function namaGambar(gb) { return GAMBAR[gb]; }
  function tinggi(c, A) { return c > 51 ? 99 : angka(c) || (A.asTinggi ? 13 : 0); }
  function salin(s) { return JSON.parse(JSON.stringify(s)); }

  /* ---------- bagi ---------- */
  function pengacak(b) { return function () { b = (b + 0x6d2b79f5) | 0; var t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function kocok(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function bagi(benih, n, aturan) {
    if (n !== 2 && n !== 3 && n !== 4) return null;
    aturan = Object.assign({}, CONFIG, aturan);
    var r = pengacak(benih), dek = [], tangan = [], i;
    for (i = 0; i < 52 + aturan.joker; i++) dek.push(i);
    kocok(dek, r);
    for (i = 0; i < n; i++) tangan.push(dek.splice(0, aturan.kartuAwal));
    var s = { benih: benih, n: n, aturan: aturan, tangan: tangan, tumpuk: dek, buang: [], meja: [], gambar: -1, awal: 0, antre: [], giliran: -1, lewat: [],
      selesai: [], kosong: tangan.map(function () { return [false, false, false, false]; }), putaran: 0, tamat: false, langkah: [] };
    putaranBaru(s, aturan.mulai === "tuan" ? 0 : Math.floor(r() * n));
    if (aturan.pembuka === "tumpukan") {
      for (i = dek.length - 1; dek[i] > 51; i--); // joker tidak bisa jadi pembuka
      s.meja.push({ p: -1, c: dek.splice(i, 1)[0] }); s.gambar = gambar(s.meja[0].c);
    }
    return s;
  }
  function utuh(s) {
    var a = [].concat.apply([], s.tangan).concat(s.tumpuk, s.buang, s.meja.map(function (x) { return x.c; })), n = 52 + s.aturan.joker;
    return a.length === n && new Set(a).size === n && a.every(function (c) { return Number.isInteger(c) && c >= 0 && c < n; });
  }

  /* ---------- sah: s boleh keadaan penuh atau pandangan(s, p) ---------- */
  function cocok(s, p) { // kartu p yang boleh keluar sekarang
    var t = s.tangan[p]; if (s.gambar < 0) return t;
    return t.filter(function (c) { return c > 51 || gambar(c) === s.gambar; });
  }
  function giliranku(s, p) { return Number.isInteger(p) && !s.tamat && s.giliran === p && !!s.tangan[p]; }
  function sah(s, p, c) {
    if (!giliranku(s, p)) return { ok: false, alasan: "giliran" };
    if (s.tangan[p].indexOf(c) < 0) return { ok: false, alasan: "tangan" };
    return cocok(s, p).indexOf(c) < 0 ? { ok: false, alasan: "gambar" } : { ok: true };
  }
  // Daftar kartu yang boleh keluar. Giliranmu dan daftarnya kosong = harus mencangkul.
  function semuaLangkah(s, p) { return giliranku(s, p) ? cocok(s, p).slice() : []; }

  /* ---------- jalannya putaran (mengubah s; hanya dipakai di dalam) ---------- */
  function aktif(s, p) { return s.selesai.indexOf(p) < 0; }
  function urutDari(s, p) { // semua pemain mulai p menurut arah putar
    var a = [], d = s.aturan.arah === "kiri" ? s.n - 1 : 1; for (var i = 0; i < s.n; i++) a.push((p + i * d) % s.n); return a;
  }
  function putaranBaru(s, p) {
    s.meja = []; s.gambar = -1; s.lewat = []; s.awal = p; s.antre = urutDari(s, p).filter(function (x) { return aktif(s, x); }); s.giliran = s.antre[0];
  }
  function tutup(s) {
    var sisa = urutDari(s, 0).filter(function (p) { return aktif(s, p); });
    s.selesai = s.selesai.concat(sisa.sort(function (a, b) { return s.tangan[a].length - s.tangan[b].length || a - b; })); s.tamat = true; s.giliran = -1; s.antre = [];
  }
  // Giliran berikutnya. Semua sudah jalan = putaran selesai. Mengembalikan { pemenang: -1 bila belum selesai, pungut: [{ p, c }] }.
  function maju(s) {
    s.antre.shift(); if (s.antre.length) { s.giliran = s.antre[0]; return { pemenang: -1, pungut: [] }; }
    var A = s.aturan, juara = function (boleh) { var t = -1, o = -1; s.meja.forEach(function (x) { if (x.p >= 0 && tinggi(x.c, A) > t && boleh(x.p)) { t = tinggi(x.c, A); o = x.p; } }); return o; }, w = juara(function () { return true; }), q, pungut = []; if (w < 0) w = s.awal; q = w;
    var kedua = juara(function (p) { return aktif(s, p); });
    if (A.habisTumpukan === "ambil" && s.lewat.length) s.meja.forEach(function (x, i) {
      var p = s.lewat[i % s.lewat.length]; pungut.push({ p: p, c: x.c }); s.tangan[p].push(x.c); if (x.c < 52) s.kosong[p][gambar(x.c)] = false;
    });
    else s.meja.forEach(function (x) { s.buang.push(x.c); });
    s.putaran++;
    if (!aktif(s, w)) {
      q = A.penerus === "tertinggi" ? kedua : -1;
      if (q < 0) q = urutDari(s, w).filter(function (x) { return aktif(s, x); })[0];
    }
    putaranBaru(s, q);
    if (s.putaran >= A.batasPutaran) { s.batas = true; tutup(s); }
    return { pemenang: w, pungut: pungut };
  }
  function taruh(s, p, c) {
    s.tangan[p].splice(s.tangan[p].indexOf(c), 1); s.meja.push({ p: p, c: c }); if (s.gambar < 0 && c < 52) s.gambar = gambar(c);
    var habis = !s.tangan[p].length, h = { pemenang: -1, pungut: [] };
    if (habis) s.selesai.push(p);
    if (s.gali === p) s.kosong[p][s.gambar] = c < 52; // satu-satunya kartu gambar itu baru saja keluar
    s.gali = -1;
    if (habis && (s.n - s.selesai.length === 1 || !s.aturan.sampaiSatu)) tutup(s); else h = maju(s);
    h.habis = habis; return h;
  }
  function gali(s, p) {
    var ambil = [], dapat = -1, c;
    while (s.tumpuk.length && dapat < 0) { c = s.tumpuk.pop(); ambil.push(c); s.tangan[p].push(c); if (c > 51 || gambar(c) === s.gambar) dapat = c; }
    if (ambil.length > (dapat < 0 ? 0 : 1)) s.kosong[p] = [false, false, false, false];
    if (dapat >= 0) { if (dapat < 52) s.kosong[p][s.gambar] = false; s.gali = p; return { ambil: ambil, dapat: dapat, lewat: false, pemenang: -1, pungut: [] }; }
    s.kosong[p][s.gambar] = true; s.lewat.push(p);
    return Object.assign({ ambil: ambil, dapat: -1, lewat: true }, maju(s));
  }

  /* ---------- main / cangkul ---------- */
  // { ok, s, habis, pemenang, pungut } ; pemenang = -1 bila putaran belum selesai atau permainan tamat.
  function main(s, p, c) {
    var h = sah(s, p, c); if (!h.ok) return h;
    s = salin(s); s.langkah.push(c); h = taruh(s, p, c); h.ok = true; h.s = s; return h;
  }
  // Mengambil dari tumpukan sampai dapat gambar yang diminta. { ok, s, ambil, dapat, lewat, pemenang, pungut } ; dapat = -1: tumpukan keburu habis dan gilirannya lewat.
  function cangkul(s, p) {
    if (!giliranku(s, p)) return { ok: false, alasan: "giliran" };
    if (cocok(s, p).length) return { ok: false, alasan: "punya" };
    s = salin(s); s.langkah.push(-1); var h = gali(s, p); h.ok = true; h.s = s; return h;
  }

  /* ---------- simpanan: benih + langkah, diputar ulang lewat aturan yang sama ---------- */
  function keSimpanan(s) { return { v: 1, benih: s.benih, n: s.n, langkah: s.langkah }; }
  function dariSimpanan(d, aturan) {
    if (!d || typeof d !== "object" || !Number.isInteger(d.benih) || d.benih < 0 || d.benih > 4294967295 || !Array.isArray(d.langkah) || d.langkah.length > LANGKAH_MAKS) return null;
    var s = bagi(d.benih, d.n, aturan), i, h; if (!s) return null;
    for (i = 0; i < d.langkah.length; i++) { h = d.langkah[i] === -1 ? cangkul(s, s.giliran) : main(s, s.giliran, d.langkah[i]); if (!h.ok) return null; s = h.s; }
    return s;
  }

  /* ---------- pandangan: kartunya sendiri dan semua yang sudah terbuka. Tangan lawan null, tumpukan hanya jumlahnya, benih tidak ikut. ---------- */
  function pandangan(s, p) {
    return salin({ aku: p, n: s.n, aturan: s.aturan, tangan: s.tangan.map(function (t, i) { return i === p ? t : null; }), jumlah: s.tangan.map(function (t) { return t.length; }), sisa: s.tumpuk.length,
      buang: s.buang, meja: s.meja, gambar: s.gambar, awal: s.awal, antre: s.antre, giliran: s.giliran, lewat: s.lewat, selesai: s.selesai, kosong: s.kosong, putaran: s.putaran, tamat: s.tamat });
  }

  /* ---------- komputer ---------- */
  // Memulai dari gambar yang paling banyak di tangan, kartu terendahnya; mengikuti dengan yang menang bila bisa (menang = memimpin = tidak nyangkul), kalau tidak buang terendah.
  // ingat = dahulukan gambar yang diketahui tidak dipunyai lawan, supaya mereka yang nyangkul. Dipilih dari 1000 permainan tiruan per cara.
  function sedang(s, p, bisa, ingat) {
    var A = s.aturan, pilih = bisa[0], i, c, x, atas = -1, terbaik = -Infinity, rendah = Infinity;
    if (bisa.length === 1) return pilih;
    if (!s.meja.length) {
      var harga = [0, 0, 0, 0, -9]; // joker disimpan
      s.tangan[p].forEach(function (c) { if (c < 52) harga[gambar(c)] += 1; });
      if (ingat) s.antre.forEach(function (q) { if (q !== p) for (var j = 0; j < 4; j++) if (s.kosong[q][j]) harga[j] += 50; });
      for (i = 0; i < bisa.length; i++) { x = harga[gambar(bisa[i])] - tinggi(bisa[i], A) / 20; if (x > terbaik) { terbaik = x; pilih = bisa[i]; } }
      return pilih;
    }
    for (i = 0; i < s.meja.length; i++) if (s.meja[i].p >= 0) atas = Math.max(atas, tinggi(s.meja[i].c, A));
    for (i = 0; i < bisa.length; i++) {
      c = bisa[i]; x = tinggi(c, A); rendah = Math.min(rendah, x);
      if (x > atas) { if (s.antre.length === 1) x = 200 - x; if (x > terbaik) { terbaik = x; pilih = c; } } // jalan terakhir: menang sehemat mungkin
    }
    return terbaik > -Infinity ? pilih : bisa.filter(function (c) { return tinggi(c, A) === rendah; })[0];
  }
  // Sulit: menebak isi tangan lawan yang mungkin (ingat gambar yang tidak dipunyai lawan), lalu mencoba tiap kartu di kepala beberapa kali.
  var COBA = 96, JAUH = 30; // COBA = jumlah permainan bayangan per langkah, dibagi rata ke kartu calon
  function tebak(v, r) {
    var p = v.aku, lihat = new Set(v.tangan[p].concat(v.buang, v.meja.map(function (x) { return x.c; }))), sisa = [], c;
    for (c = 0; c < 52 + v.aturan.joker; c++) if (!lihat.has(c)) sisa.push(c);
    kocok(sisa, r);
    var s = { n: v.n, aturan: v.aturan, tangan: v.tangan.map(function (t) { return t ? t.slice() : []; }), buang: [], meja: v.meja.slice(), gambar: v.gambar, awal: v.awal, antre: v.antre.slice(), giliran: v.giliran, lewat: v.lewat.slice(),
      selesai: v.selesai.slice(), kosong: v.kosong.map(function (x) { return x.slice(); }), putaran: v.putaran, tamat: false, gali: -1 };
    v.jumlah.map(function (_, i) { return i; }).filter(function (i) { return i !== p; }).sort(function (a, b) { return v.kosong[b].filter(Boolean).length - v.kosong[a].filter(Boolean).length; }).forEach(function (i) {
      for (var j = sisa.length - 1; j >= 0 && s.tangan[i].length < v.jumlah[i]; j--) if (sisa[j] > 51 || !v.kosong[i][gambar(sisa[j])]) s.tangan[i].push(sisa.splice(j, 1)[0]);
      while (s.tangan[i].length < v.jumlah[i]) s.tangan[i].push(sisa.pop());
    });
    s.tumpuk = sisa; return s;
  }
  function nilaiAkhir(s, p) { // 1 = habis paling dulu, 0 = paling belakang
    var i = s.selesai.indexOf(p); if (i >= 0) return i === 0 ? 1 : .45 * (1 - i / (s.n - 1));
    var lebih = 0, aku = s.tangan[p].length; s.tangan.forEach(function (t, q) { if (q !== p && t.length < aku) lebih++; });
    return Math.max(.02, (s.selesai.length ? .3 : .75) - lebih * .12 - aku * .025);
  }
  // Calon: kartu tertinggi, tengah, dan terendah dari tiap gambar. Cukup mewakili, dan tangan 30 kartu tetap cepat dihitung.
  function calon(bisa, A) {
    var o = [], gb, x; for (gb = 0; gb < 5; gb++) {
      x = bisa.filter(function (c) { return gambar(c) === gb; }).sort(function (a, b) { return tinggi(a, A) - tinggi(b, A); });
      x.forEach(function (c, i) { if (i === 0 || i === x.length - 1 || (i === x.length >> 1 && bisa.length < 14)) o.push(c); });
    }
    return o;
  }
  function sulit(v, bisa) {
    bisa = calon(bisa, v.aturan);
    var p = v.aku, A = v.aturan, benih = v.putaran * 977 + v.sisa * 31 + p, nilai = bisa.map(function () { return 0; }), k, i, j, s, q, b;
    v.tangan[p].forEach(function (c) { benih = Math.imul(benih, 53) + c | 0; });
    var r = pengacak(benih);
    for (k = 0; k * bisa.length < COBA; k++) {
      var dasar = tebak(v, r);
      for (i = 0; i < bisa.length; i++) {
        s = i === bisa.length - 1 ? dasar : Object.assign({}, dasar, { tangan: dasar.tangan.map(function (t) { return t.slice(); }), tumpuk: dasar.tumpuk.slice(), buang: [], meja: dasar.meja.slice(), antre: dasar.antre.slice(),
          lewat: dasar.lewat.slice(), selesai: dasar.selesai.slice(), kosong: dasar.kosong.map(function (x) { return x.slice(); }) });
        taruh(s, p, bisa[i]);
        for (j = 0; j < JAUH && !s.tamat && aktif(s, p); j++) { q = s.giliran; b = cocok(s, q).slice(); if (b.length) taruh(s, q, sedang(s, q, b, true)); else gali(s, q); }
        nilai[i] += nilaiAkhir(s, p);
      }
    }
    for (i = 0, j = 0; i < bisa.length; i++) if (nilai[i] > nilai[j] + 1e-9 || (Math.abs(nilai[i] - nilai[j]) < 1e-9 && tinggi(bisa[i], A) > tinggi(bisa[j], A))) j = i;
    return bisa[j];
  }
  // Mengembalikan satu kartu, atau null = harus mencangkul. v = pandangan(s, p).
  function pikir(v, tingkat) {
    var bisa = semuaLangkah(v, v.aku); if (!bisa.length) return null;
    if (bisa.length === 1) return bisa[0];
    if (tingkat === "mudah") return bisa.sort(function (x, y) { return tinggi(y, v.aturan) - tinggi(x, v.aturan) || x - y; })[0]; // selalu yang tertinggi
    return tingkat === "sulit" ? sulit(v, bisa) : sedang(v, v.aku, bisa);
  }

  var api = { CONFIG: CONFIG, GAMBAR: GAMBAR, kartu: kartu, gambar: gambar, angka: angka, namaGambar: namaGambar, bagi: bagi, utuh: utuh, sah: sah, semuaLangkah: semuaLangkah, main: main, cangkul: cangkul,
    keSimpanan: keSimpanan, dariSimpanan: dariSimpanan, pandangan: pandangan, pikir: pikir };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.CangkulanInti = api;
})(typeof window !== "undefined" ? window : globalThis);
