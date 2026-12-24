/* Warna Kedai: aturan murni + lawan komputer. Tanpa DOM, tanpa penyimpanan; bisa dipakai lagi di server untuk main online.
   Keluarga permainan "habiskan tangan, cocokkan rasa atau angka" (crazy eights, milik umum) dengan dek, kartu aksi, dan aturan buatan sendiri.
   Id kartu: 0..71 angka = rasa * 18 + (angka - 1) * 2 + set; 72.. aksi = 72 + rasa * 12 + jenis * 4 + salinan (0..3); 120.. Racikan Koki.
   Hanya mode Santai: 128.. Hujan Es (+4), 136 + rasa * 4 + salinan Antre Dulu (lewati), 152 + rasa * 4 + salinan Aduk Balik. Id 0..127 tidak boleh bergeser: dipakai simpanan dan ruang lama.
   Mode "lengkap" = CONFIG di bawah; "santai" = CONFIG.santai: satu kartu tiap giliran, tanpa Traktir dan Tukar Meja, yang kena +2/+4 mengambil lalu kehilangan giliran.
   rasa: 0 teh merah, 1 matcha hijau, 2 jahe kuning, 3 telang biru; -1 = tanpa rasa.
   Pemain p, di kanannya p + 1 (berlawanan jarum jam); arah -1 = giliran memutar sebaliknya. Tiap fungsi mengembalikan { ok, s, ... } dengan keadaan baru; yang lama tidak diubah. */
(function (g) {
  "use strict";
  var CONFIG = {
    hadiah: false,                                  // skor tidak bisa ditukar apa pun
    kartuAwal: 12,                                  // simulasi 24 Des: 7 kartu = 10 putaran (terlalu singkat), 12 = 12 sampai 16 putaran
    aksiPerRasa: { traktir: 2, es: 2, tukar: 2 },   // paling banyak 4 per rasa
    racikan: 4,                                     // paling banyak 8
    esAmbil: 2,                                     // tambahan tiap Es Tumpah
    esLewat: false,                                 // true = yang ketumpahan juga kehilangan giliran
    traktirMenang: false,                           // true = boleh menang dengan mentraktirkan kartu terakhir; simulasi: 27% permainan berakhir begitu, terlalu kuat
    belAmbil: 1,
    santai: { kartuAwal: 7, aksiPerRasa: { traktir: 0, es: 2, tukar: 0 }, racikan: 4, hujan: 4, lewati: 2, balik: 2, esLewat: true }, // paling banyak: es, lewati, balik 4 per rasa; racikan, hujan 8
    hujanAmbil: 4,
    nilai: { traktir: 10, es: 10, tukar: 10, racikan: 15, hujan: 15, lewati: 10, balik: 10 }, // nilai kartu sisa untuk urutan akhir; kartu angka = angkanya
    lupa: { mudah: 0.5, sedang: 0.25, sulit: 0.08 },        // peluang komputer lupa membunyikan bel
    tegur: { mudah: 0.2, sedang: 0.45, sulit: 0.75 }        // peluang komputer memergoki yang lupa
  };
  var AKSI = ["traktir", "es", "tukar"], LANGKAH_MAKS = 1500;
  function rasa(c) { return c < 72 ? Math.floor(c / 18) : c < 120 ? Math.floor((c - 72) / 12) : c > 135 ? Math.floor((c - 136) / 4) % 4 : -1; }
  function angka(c) { return c < 72 ? Math.floor(c % 18 / 2) + 1 : 0; }
  function jenis(c) { return c < 72 ? "angka" : c < 120 ? AKSI[Math.floor((c - 72) % 12 / 4)] : c < 128 ? "racikan" : c < 136 ? "hujan" : c < 152 ? "lewati" : "balik"; }
  function atur(mode) { return mode === "santai" ? CONFIG.santai : CONFIG; }
  function nilai(c) { return angka(c) || CONFIG.nilai[jenis(c)]; }
  function dek(mode) {
    var a = [], c, A = atur(mode);
    for (c = 0; c < (mode === "santai" ? 168 : 128); c++) if (c < 72 || (c < 120 ? (c - 72) % 4 < A.aksiPerRasa[jenis(c)] : c < 136 ? (c - 120) % 8 < A[jenis(c)] : c % 4 < A[jenis(c)])) a.push(c);
    return a;
  }
  function salin(s) { return JSON.parse(JSON.stringify(s)); }
  function tolak(a) { return { ok: false, alasan: a }; }

  /* ---------- bagi + kocok ---------- */
  function pengacak(b) { return function () { b = (b + 0x6d2b79f5) | 0; var t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function acakUrut(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function bagi(benih, n, mode) {
    mode = mode || "lengkap"; if (n < 2 || n > 4 || (mode !== "lengkap" && mode !== "santai")) return null;
    var r = pengacak(benih), d = acakUrut(dek(mode), r), tangan = [], i;
    for (i = 0; i < n; i++) tangan.push(d.splice(0, atur(mode).kartuAwal));
    i = d.length - 1; while (jenis(d[i]) !== "angka") i--;
    var buka = d.splice(i, 1)[0];
    return { benih: benih, n: n, mode: mode, arah: 1, kocok: 0, tangan: tangan, tumpukan: d, buang: [buka], rasa: rasa(buka), giliran: Math.floor(r() * n),
      tumpah: 0, diambil: -1, siap: false, lupa: -1, pemenang: -1, tamat: false, langkah: [] };
  }
  function utuh(s) {
    var a = [].concat.apply([], s.tangan).concat(s.tumpukan, s.buang).sort(function (x, y) { return x - y; });
    return JSON.stringify(a) === JSON.stringify(dek(s.mode));
  }
  // Mengambil k kartu dari tumpukan; habis = buangan dikocok lagi kecuali kartu teratas. Mengubah s.
  function tarik(s, p, k) {
    var dapat = [], kocok = false;
    while (k-- > 0) {
      if (!s.tumpukan.length && s.buang.length > 1) {
        var atas = s.buang.pop(); s.kocok++; kocok = true;
        s.tumpukan = acakUrut(s.buang, pengacak((s.benih + s.kocok * 7919) | 0)); s.buang = [atas];
      }
      if (!s.tumpukan.length) break;
      dapat.push(s.tumpukan.pop());
    }
    s.tangan[p] = s.tangan[p].concat(dapat);
    return { kartu: dapat, kocok: kocok };
  }

  /* ---------- boleh keluar? (dipakai untuk keadaan penuh maupun pandangan) ---------- */
  function cocok(m, c) {
    var j = jenis(c), a = m.buang[m.buang.length - 1];
    if (m.tumpah) return j === "hujan" || (j === "es" && jenis(a) !== "hujan"); // +4 hanya dibalas +4
    return j === "racikan" || j === "hujan" || rasa(c) === m.rasa || (j === "angka" ? angka(c) === angka(a) : j === jenis(a));
  }
  function periksa(m, tangan, kk) {
    if (!Array.isArray(kk) || !kk.length) return "kosong";
    if (kk.some(function (c, i) { return tangan.indexOf(c) < 0 || kk.indexOf(c) !== i; })) return "milik";
    if (kk.length > 1 && (m.mode === "santai" || kk.some(function (c) { return jenis(c) !== "angka" || angka(c) !== angka(kk[0]); }))) return "ganda";
    if (m.diambil >= 0 && kk.indexOf(m.diambil) < 0) return "diambil";
    if (!kk.some(function (c) { return cocok(m, c); })) return m.tumpah ? "es" : "beda";
    if (jenis(kk[0]) === "tukar" && tangan.length === 1) return "tukar-akhir";
    if (jenis(kk[0]) === "traktir" && tangan.length === 2 && !CONFIG.traktirMenang) return "traktir-akhir";
    return "";
  }
  function sah(s, p, kk) {
    var a = s.tamat ? "tamat" : s.giliran !== p ? "giliran" : periksa(s, s.tangan[p], kk);
    return a ? tolak(a) : { ok: true };
  }
  // Kartu di tangan yang bisa ikut keluar sekarang (termasuk sebagai teman Pesanan Ganda).
  function bisaDari(m, t) {
    var baik = t.filter(function (c) { return !periksa(m, t, [c]); });
    return t.filter(function (c) { return baik.indexOf(c) >= 0 || (m.mode !== "santai" && jenis(c) === "angka" && baik.some(function (b) { return angka(b) === angka(c); })); });
  }
  function bisa(s, p) { return s.tamat || s.giliran !== p ? [] : bisaDari(s, s.tangan[p]); }

  /* ---------- langkah ---------- */
  function sesudah(s, p) { return (p + s.arah + s.n) % s.n; } // giliran sesudah p menurut arah sekarang
  function akhiri(s, p) { // giliran p selesai
    if (s.lupa >= 0 && s.lupa !== p) s.lupa = -1; // satu giliran penuh lewat tanpa ketahuan
    s.giliran = sesudah(s, p); s.diambil = -1; s.siap = false;
    if (s.langkah.length >= LANGKAH_MAKS) { s.tamat = true; s.pemenang = urutan(s)[0].p; }
  }
  // o: { sasaran, beri } untuk Traktir, { sasaran } untuk Tukar Meja, { rasa } untuk Racikan Koki dan Hujan Es. Kartu terakhir tidak perlu o.
  function main(s, p, kk, o) {
    var c = sah(s, p, kk); if (!c.ok) return c;
    o = o || {}; var j = jenis(kk[0]), sisa = s.tangan[p].filter(function (x) { return kk.indexOf(x) < 0; }), catat = null;
    if (sisa.length) {
      if ((j === "traktir" || j === "tukar") && !(Number.isInteger(o.sasaran) && o.sasaran >= 0 && o.sasaran < s.n && o.sasaran !== p)) return tolak("sasaran");
      if (j === "traktir" && sisa.indexOf(o.beri) < 0) return tolak("beri");
      if ((j === "racikan" || j === "hujan") && [0, 1, 2, 3].indexOf(o.rasa) < 0) return tolak("rasa");
      catat = j === "traktir" ? { sasaran: o.sasaran, beri: o.beri } : j === "tukar" ? { sasaran: o.sasaran } : j === "racikan" || j === "hujan" ? { rasa: o.rasa } : null;
    }
    s = salin(s); s.langkah.push(catat ? ["m", kk.slice(), catat] : ["m", kk.slice()]);
    s.buang = s.buang.concat(kk); s.tangan[p] = sisa; if (rasa(kk[0]) >= 0) s.rasa = rasa(kk[kk.length - 1]);
    if (sisa.length) {
      if (j === "es") s.tumpah += CONFIG.esAmbil;
      else if (j === "racikan") s.rasa = o.rasa;
      else if (j === "hujan") { s.rasa = o.rasa; s.tumpah += CONFIG.hujanAmbil; }
      else if (j === "balik") s.arah = -s.arah;
      else if (j === "traktir") { s.tangan[p] = sisa.filter(function (x) { return x !== o.beri; }); s.tangan[o.sasaran].push(o.beri); }
      else if (j === "tukar") { s.tangan[p] = s.tangan[o.sasaran]; s.tangan[o.sasaran] = sisa; }
    }
    if (!s.tangan[p].length) { s.tamat = true; s.pemenang = p; s.lupa = -1; s.tumpah = 0; return { ok: true, s: s, jenis: j }; }
    if (s.lupa >= 0 && s.tangan[s.lupa].length !== 1) s.lupa = -1; // yang lupa ditraktir atau tangannya ditukar
    var aman = s.siap; akhiri(s, p);
    if (j === "lewati" || (j === "balik" && s.n === 2)) s.giliran = sesudah(s, s.giliran); // berdua: Aduk Balik = Antre Dulu
    if (s.tangan[p].length === 1 && !aman && !s.tamat) s.lupa = p;
    return { ok: true, s: s, jenis: j };
  }
  function ambil(s, p) {
    if (s.tamat) return tolak("tamat"); if (s.giliran !== p) return tolak("giliran"); if (s.diambil >= 0) return tolak("sudah");
    s = salin(s); s.langkah.push(["a"]);
    var es = s.tumpah, h = tarik(s, p, es || 1), lanjut = !!es && !atur(s.mode).esLewat;
    s.tumpah = 0; s.siap = false; if (s.lupa === p && s.tangan[p].length !== 1) s.lupa = -1; // berdua di Santai: yang lupa bisa langsung jalan lagi
    if (!es && h.kartu.length && !periksa(s, s.tangan[p], [h.kartu[0]])) { s.diambil = h.kartu[0]; lanjut = true; }
    if (!lanjut) akhiri(s, p);
    return { ok: true, s: s, kartu: h.kartu, kocok: h.kocok, es: es, lanjut: lanjut };
  }
  // Menyimpan kartu yang baru diambil walaupun cocok.
  function lewat(s, p) {
    if (s.tamat) return tolak("tamat"); if (s.giliran !== p) return tolak("giliran"); if (s.diambil < 0) return tolak("lewat");
    s = salin(s); s.langkah.push(["l"]); akhiri(s, p); return { ok: true, s: s };
  }
  // Satu bel untuk semua: menegur yang lupa, menyelamatkan diri sendiri, atau dipencet lebih dulu sebelum kartu tinggal satu.
  function bel(s, p) {
    if (s.tamat) return tolak("tamat"); if (!Number.isInteger(p) || p < 0 || p >= s.n) return tolak("bel");
    var j = s.lupa === p ? "aman" : s.lupa >= 0 ? "tegur" : s.giliran === p && !s.siap && bisaTinggalSatu(s, p) ? "siap" : "";
    if (!j) return tolak("bel");
    s = salin(s); s.langkah.push(["b", p]); var h = { ok: true, s: s, jenis: j };
    if (j === "siap") s.siap = true;
    else { if (j === "tegur") { h.sasaran = s.lupa; h.kartu = tarik(s, s.lupa, CONFIG.belAmbil).kartu; } s.lupa = -1; }
    return h;
  }
  function bisaTinggalSatu(s, p) {
    var t = s.tangan[p], b = bisa(s, p);
    return b.some(function (c) {
      var j = jenis(c); if (j === "tukar") return s.tangan.some(function (x, q) { return q !== p && x.length === 1; }); if (j === "traktir") return t.length === 3; if (j !== "angka" || s.mode === "santai") return t.length === 2;
      return t.length > 1 && t.length - 1 <= t.filter(function (x) { return angka(x) === angka(c); }).length;
    });
  }
  // Langkah berbentuk { jenis: "main", kk, o } | { jenis: "ambil" } | { jenis: "lewat" }
  function jalankan(s, p, a) { return a.jenis === "main" ? main(s, p, a.kk, a.o) : a.jenis === "lewat" ? lewat(s, p) : ambil(s, p); }
  function urutan(s) {
    return s.tangan.map(function (t, p) { return { p: p, nilai: t.reduce(function (n, c) { return n + nilai(c); }, 0), sisa: t.length }; })
      .sort(function (a, b) { return (b.p === s.pemenang) - (a.p === s.pemenang) || a.nilai - b.nilai || a.sisa - b.sisa || a.p - b.p; });
  }

  /* ---------- yang boleh dilihat pemain p ---------- */
  function pandangan(s, p) {
    return { n: s.n, p: p, tangan: s.tangan[p].slice(), jumlah: s.tangan.map(function (t) { return t.length; }), buang: s.buang.slice(), tumpukan: s.tumpukan.length,
      mode: s.mode, arah: s.arah, rasa: s.rasa, giliran: s.giliran, tumpah: s.tumpah, diambil: s.giliran === p ? s.diambil : -1, siap: s.giliran === p && s.siap, lupa: s.lupa, pemenang: s.pemenang, tamat: s.tamat };
  }

  // Ronde belajar: keadaan awal yang disusun, dimainkan mesin yang sama. Tiap langkah kamu hanya punya satu jawaban, sesuai urutan NASKAH.
  // Kamu: biru 7, hijau 7, +2 kuning, kuning 1, kuning 8. Pembuka biru 4. Ambilan pertama hijau 5.
  var NASKAH = [{ p: 0, jenis: "main", kk: [66] }, { p: 1, jenis: "main", kk: [12] }, { p: 0, jenis: "main", kk: [30] }, { p: 1, jenis: "main", kk: [22] }, { p: 0, jenis: "ambil" }, { p: 0, jenis: "main", kk: [26] }, { p: 1, jenis: "main", kk: [44] },
    { p: 0, jenis: "main", kk: [100] }, { p: 1, jenis: "ambil" }, { p: 0, jenis: "bel" }, { p: 0, jenis: "main", kk: [36] }, { p: 1, jenis: "main", kk: [46] }, { p: 0, jenis: "main", kk: [50] }];
  function belajar() {
    var s = bagi(1, 2, "santai"), t = [[66, 30, 100, 36, 50], [12, 22, 44, 46, 2]], akhir = [68, 8, 26, 60], pakai = t[0].concat(t[1], akhir);
    s.tangan = t; s.tumpukan = dek("santai").filter(function (c) { return pakai.indexOf(c) < 0; }).concat(akhir); s.buang = [s.tumpukan.pop()]; s.rasa = rasa(s.buang[0]); s.giliran = 0;
    return s;
  }

  /* ---------- semua langkah sah + lawan komputer ---------- */
  // Kartu angka sama: tiap kartu cocok sendirian, dan seluruh kelompok sekaligus dengan tiap rasa sebagai penutup.
  function langkahDari(v, t) {
    var hasil = [], n = v.n, p = v.giliran, sudah = {};
    bisaDari(v, t).forEach(function (c) {
      var j = jenis(c), sisa = t.filter(function (x) { return x !== c; }), q, i;
      if (j === "angka") {
        if (!periksa(v, t, [c])) hasil.push({ jenis: "main", kk: [c] });
        var grup = t.filter(function (x) { return angka(x) === angka(c); });
        if (v.mode !== "santai" && grup.length > 1 && !sudah[c]) grup.forEach(function (x) {
          sudah[x] = 1; var kk = grup.filter(function (y) { return y !== x; }).concat(x);
          if (!periksa(v, t, kk)) hasil.push({ jenis: "main", kk: kk });
        });
      } else if (!sisa.length || j === "es" || j === "lewati" || j === "balik") hasil.push({ jenis: "main", kk: [c] });
      else if (j === "racikan" || j === "hujan") for (i = 0; i < 4; i++) hasil.push({ jenis: "main", kk: [c], o: { rasa: i } });
      else for (q = 0; q < n; q++) if (q !== p) {
        if (j === "tukar") hasil.push({ jenis: "main", kk: [c], o: { sasaran: q } });
        else sisa.forEach(function (b) { hasil.push({ jenis: "main", kk: [c], o: { sasaran: q, beri: b } }); });
      }
    });
    return hasil;
  }
  function semuaLangkah(s, p) { return s.tamat || s.giliran !== p ? [] : langkahDari(s, s.tangan[p]); }

  // Bobot penilaian langkah. Sulit hasil setelan lewat simulasi melawan Sedang; acak = seberapa sering salah pilih.
  var BOBOT = {
    sedang: { racikan: .55, tukar: .9, aksi: .8, ambil: 1.2, taksir: .85, kali: 1.5, tahan: .5, sambung: .35, ada: .5, esDekat: 2.5, esAgak: .8, esJauh: -.1, simpanR: 1.2, traktir: .3, incar: .5, satu: 1.5, nilai: 0, rasa: 0, acak: 2.4 },
    sulit: { racikan: .55, tukar: 1.892, aksi: 1.167, ambil: 2.168, taksir: .298, kali: 1.5, tahan: .405, sambung: .131, ada: .66, esDekat: 1.516, esAgak: .815, esJauh: -.1, simpanR: .649, traktir: .455, incar: .299, satu: 1.874, nilai: -.002, rasa: .06, acak: .05 }
  };
  // Nilai tangan bagi pemegangnya: sedikit kartu, berkelompok, masih punya kartu serba cocok. Makin kecil makin baik.
  function berat(t, w) {
    var grup = {}, b = 0;
    t.forEach(function (c) { var j = jenis(c); if (j === "angka") grup[angka(c)] = 1; else b += j === "racikan" || j === "hujan" ? w.racikan : j === "tukar" ? w.tukar : w.aksi; });
    return b + Object.keys(grup).length;
  }
  function skor(v, a, w) {
    if (a.jenis !== "main") return -w.ambil;
    var j = jenis(a.kk[0]), o = a.o || {}, t = v.tangan.filter(function (c) { return a.kk.indexOf(c) < 0 && c !== o.beri; }), jd = v.jumlah[sesudah(v, v.p)], x;
    if (!t.length) return 1000;
    // Tangan lawan tidak terlihat: ditaksir dari jumlah kartunya.
    if (j === "tukar") return (berat(t, w) - v.jumlah[o.sasaran] * w.taksir) * w.kali - w.tahan;
    var bahaya = Math.min.apply(null, v.jumlah.filter(function (_, q) { return q !== v.p; }));
    x = berat(v.tangan, w) - berat(t, w);
    var r = o.rasa != null ? o.rasa : rasa(a.kk[a.kk.length - 1]), an = j === "angka" ? angka(a.kk[0]) : 0;
    var sambung = t.filter(function (c) { return rasa(c) === r || jenis(c) === "racikan" || jenis(c) === "hujan" || (an ? angka(c) === an : jenis(c) === j); }).length;
    x += Math.min(sambung, 3) * w.sambung + (sambung ? w.ada : 0) + a.kk.reduce(function (n, c) { return n + nilai(c); }, 0) * w.nilai;
    // Menahan pemain berikutnya paling berguna saat kartunya tinggal sedikit. Aduk Balik ikut dihitung begitu bila orang di arah sebaliknya memegang lebih banyak.
    if (j === "balik" && v.n > 2 && jd >= v.jumlah[(v.p - v.arah + v.n) % v.n]) x += w.esJauh;
    else if (j === "es" || j === "hujan" || j === "lewati" || j === "balik") x += jd <= 2 ? w.esDekat : jd <= 4 ? w.esAgak : w.esJauh;
    if ((j === "racikan" || j === "hujan") && t.length > 3 && bahaya > 2) x -= w.simpanR;
    if (j === "traktir") x += w.traktir + (v.jumlah[o.sasaran] === bahaya ? w.incar : 0) + (v.jumlah[o.sasaran] === 1 ? w.satu : 0);
    // Yang di depan hampir habis: pilih rasa yang paling banyak sudah terlihat.
    if (w.rasa && jd <= 2) x += v.buang.concat(v.tangan).filter(function (c) { return rasa(c) === r; }).length * w.rasa;
    return x;
  }
  // Hanya menerima pandangan. acak = fungsi 0..1 (bawaan Math.random). bel: true = ingat membunyikan bel dulu.
  function pikir(v, tingkat, acak) {
    acak = acak || Math.random;
    var l = langkahDari(v, v.tangan), pilih, w = BOBOT[tingkat], nol = { jenis: v.diambil >= 0 ? "lewat" : "ambil" };
    if (!l.length) return nol;
    if (tingkat === "mudah") { // satu kartu sembarang yang cocok; Pesanan Ganda hanya sesekali
      var satu = l.filter(function (a) { return a.kk.length === 1; }), ganda = l.filter(function (a) { return a.kk.length > 1; });
      var dari = ganda.length && (!satu.length || acak() < .3) ? ganda : satu, kartu = dari.map(function (a) { return a.kk[0]; }).filter(function (c, i, z) { return z.indexOf(c) === i; });
      var c = kartu[Math.floor(acak() * kartu.length)]; dari = dari.filter(function (a) { return a.kk[0] === c; });
      pilih = dari[Math.floor(acak() * dari.length)];
    } else {
      var terbaik = v.tumpah ? -99 : skor(v, nol, w); pilih = nol; // Es Tumpah selalu dibalas kalau bisa
      l.forEach(function (a) { var x = skor(v, a, w) + acak() * w.acak; if (x > terbaik) { terbaik = x; pilih = a; } });
    }
    pilih = { jenis: pilih.jenis, kk: pilih.kk, o: pilih.o }; if (pilih.jenis !== "main") return nol;
    pilih.bel = acak() >= CONFIG.lupa[tingkat];
    return pilih;
  }

  /* ---------- simpanan: benih + langkah, diputar ulang lewat aturan yang sama ---------- */
  function keSimpanan(s) { return { v: 1, mode: s.mode, benih: s.benih, n: s.n, langkah: s.langkah }; }
  function dariSimpanan(d) {
    try {
      if (!d || d.v !== 1 || !Number.isInteger(d.benih) || !Array.isArray(d.langkah) || d.langkah.length > LANGKAH_MAKS * 2) return null;
      var s = bagi(d.benih, d.n, d.mode), i, h, a; // simpanan lama tanpa mode = lengkap
      if (!s) return null;
      for (i = 0; i < d.langkah.length; i++) {
        a = d.langkah[i]; if (!Array.isArray(a)) return null;
        h = a[0] === "m" ? main(s, s.giliran, a[1], a[2]) : a[0] === "a" ? ambil(s, s.giliran) : a[0] === "l" ? lewat(s, s.giliran) : a[0] === "b" ? bel(s, a[1]) : tolak("");
        if (!h.ok) return null; s = h.s;
      }
      return s;
    } catch (e) { return null; }
  }

  var api = { CONFIG: CONFIG, BOBOT: BOBOT, dek: dek, rasa: rasa, angka: angka, jenis: jenis, nilai: nilai, sesudah: sesudah, belajar: belajar, NASKAH: NASKAH, bagi: bagi, utuh: utuh, sah: sah, bisa: bisa, main: main, ambil: ambil, lewat: lewat, bel: bel,
    jalankan: jalankan, urutan: urutan, pandangan: pandangan, semuaLangkah: semuaLangkah, pikir: pikir, keSimpanan: keSimpanan, dariSimpanan: dariSimpanan };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.WarnaInti = api;
})(typeof window !== "undefined" ? window : globalThis);
