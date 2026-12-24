/* Penyusup di Kedai: aturan murni + pemain bot. Dipakai mode latihan di HP dan simulasi keseimbangan.
   Permainan sungguhan diwasiti server (online.sql); kedua aturan dijaga tetap sama oleh _uji/test_penyusup_online.mjs.
   Fase: peran, malam, pagi, debat, pilih, putusan, tamat. Kursi 0..14.

   URUTAN MALAM (sama dengan py__tutup):
   1. Kunci   : ketukan orang yang dikunci tidak berlaku, dan malam itu ia aman.
   2. Jaga    : orang yang dijaga juga aman. Aman = tidak bisa pulang malam itu karena sebab apa pun.
   3. Serangan: pilihan terbanyak dari kubu penyusup, seri diundi.
   4. Teh pahit (sekali saja, mulai malam kedua). Tetap berlaku walau Juru Racik sendiri kena serangan.
   5. Cicip   : yang pulang di langkah 3 atau 4 tidak mendapat hasil. Penyamar terlihat bersih, Tukang Gosip dan orang yang ditunjuknya terlihat penyusup.
   6. Ronda   : sama, lalu melihat ketukan orang yang diikuti (yang dikunci atau melewati = tidak ke mana-mana).
   7. Cakar   : Kucing pulang di langkah 3 atau 4 = orang terakhir yang ditandainya ikut pulang, kecuali aman. */
(function (g) {
  "use strict";
  var PENYUSUP = 1, PENCICIP = 2, PENJAGA = 3, PENYAMAR = 4, GOSIP = 5, RONDA = 6, KUNCI = 7, RACIK = 8, KUCING = 9, KASIR = 10, PEMILIK = 11, KEMBAR = 12, TAMU = 13, HARI_AKHIR = 10;
  var CONFIG = { hadiah: false, lama: { peran: 40, malam: 45, pagi: 9, debat: 120, pilih: 30, putusan: 11 } }; // detik
  var LANJUT = { peran: "malam", pagi: "debat", debat: "pilih", putusan: "malam" };

  // Disetel lewat simulasi bot supaya kubu kedai dan kubu penyusup hampir seimbang di semua jumlah orang (sama dengan py__aturan).
  // tenang: malam pertama belum ada yang pulang. cicip: Pencicip sudah mendapat hasil di malam pertama.
  var ATURAN = {
    5: { susunan: [PENYUSUP, PENCICIP, PENJAGA, RACIK, KASIR], tenang: false, cicip: false },
    6: { susunan: [PENYUSUP, GOSIP, PENCICIP, PENJAGA, KUCING, PEMILIK], tenang: true, cicip: true },
    7: { susunan: [PENYUSUP, PENYAMAR, PENCICIP, PENJAGA, RONDA, RACIK, KUCING], tenang: true, cicip: false },
    8: { susunan: [PENYUSUP, PENYAMAR, PENCICIP, PENJAGA, RONDA, RACIK, KUCING, TAMU], tenang: false, cicip: false },
    9: { susunan: [PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUCING, KASIR, PEMILIK], tenang: true, cicip: true },
    10: { susunan: [PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUNCI, RACIK, KUCING, PEMILIK], tenang: false, cicip: false },
    11: { susunan: [PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUNCI, RACIK, KUCING, KASIR, TAMU], tenang: false, cicip: false },
    12: { susunan: [PENYUSUP, PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUNCI, RACIK, KUCING, KASIR, PEMILIK], tenang: true, cicip: false },
    13: { susunan: [PENYUSUP, PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUNCI, RACIK, KUCING, KASIR, PEMILIK, TAMU], tenang: false, cicip: true },
    14: { susunan: [PENYUSUP, PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUNCI, RACIK, KUCING, PEMILIK, KEMBAR, KEMBAR, TAMU], tenang: false, cicip: false },
    15: { susunan: [PENYUSUP, PENYUSUP, PENYUSUP, PENYAMAR, GOSIP, PENCICIP, PENJAGA, RONDA, KUNCI, RACIK, KUCING, PEMILIK, KEMBAR, KEMBAR, TAMU], tenang: true, cicip: true }
  };
  function jahat(p) { return p === PENYUSUP || p === PENYAMAR || p === GOSIP; }
  function kocok(a, acak) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(acak() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function bagi(n, acak) { return kocok(ATURAN[n].susunan, acak || Math.random); }
  function kosong(n) { var a = []; while (a.length < n) a.push(null); return a; }
  function buat(peran) {
    var n = peran.length; return { n: n, peran: peran.slice(), hidup: peran.map(function () { return true; }), fase: "peran", hari: 0, pilih: kosong(n), riwayat: [], menang: null };
  }
  function sisa(s, j) { return s.peran.filter(function (p, i) { return s.hidup[i] && jahat(p) === j; }).length; }
  // Yang terjadi sebelumnya dibaca dari riwayat, jadi tidak ada catatan ganda.
  function lalu(s, apa) { for (var i = s.riwayat.length - 1; i >= 0; i--) if (s.riwayat[i][apa] !== null) return s.riwayat[i][apa]; return null; }
  function jagaLalu(s) { var h = s.riwayat[s.riwayat.length - 1]; return h ? h.jaga : null; }

  // Kosong = boleh; selain itu kode alasan (sama dengan py__boleh). t = kursi, -1 = Lewati: boleh untuk SEMUA peran, supaya "simpan teh pahit" tidak membedakan siapa pun.
  function boleh(s, p, t) {
    if (s.fase !== "malam" && s.fase !== "pilih") return "fase";
    if (s.fase === "pilih" && !s.hidup[p]) return "pulang";
    if (s.pilih[p] !== null) return "sudah";
    if (t === -1) return null;
    if (t === p || !s.hidup[t]) return "sasaran";
    if (s.fase === "malam" && s.hidup[p]) {
      if (jahat(s.peran[p]) && jahat(s.peran[t])) return "teman";
      if (s.peran[p] === PENJAGA && jagaLalu(s) === t) return "jaga";
    }
    return null;
  }
  function ketuk(s, p, t) { var a = boleh(s, p, t); if (!a) s.pilih[p] = t; return a; }
  function lengkap(s) { return s.pilih.every(function (x, i) { return !s.hidup[i] || x !== null; }); }

  // Yang paling banyak ditunjuk. berat(p) = berapa suara pemilih p; kursi yang orangnya sudah pergi tidak dihitung.
  function teratas(s, berat) {
    var h = {}, m = 0; s.pilih.forEach(function (t, p) { var b = berat(p); if (b && t !== null && (t === -1 || s.hidup[t])) { h[t] = (h[t] || 0) + b; m = Math.max(m, h[t]); } });
    return Object.keys(h).filter(function (t) { return h[t] === m; }).map(Number).sort(function (a, b) { return a - b; });
  }
  function catatKosong(s) { return { hari: s.hari, ketuk: kosong(s.n), kunci: null, jaga: null, sasaran: null, pahit: null, cicip: null, ronda: null, cakar: null, korban: [], suara: null, pulang: null, batal: null, ikut: null }; }
  function malam(s, acak) {
    var a = ATURAN[s.n], h = catatKosong(s), x;
    // kursi yang ditunjuk pemegang peran ini, atau kosong bila ia sudah pulang, dikunci, melewati, atau sasarannya sudah pergi
    function aksi(r) { var p = s.peran.indexOf(r), t = p < 0 ? null : s.pilih[p]; return p < 0 || !s.hidup[p] || p === h.kunci || t === null || t < 0 || !s.hidup[t] ? null : t; }
    function kena(t) { return t !== null && t !== h.kunci && t !== h.jaga && h.korban.indexOf(t) < 0; }
    function selamat(r) { return h.korban.indexOf(s.peran.indexOf(r)) < 0; }
    h.ketuk = s.pilih; h.kunci = aksi(KUNCI); h.jaga = aksi(PENJAGA);
    x = teratas(s, function (p) { return s.hidup[p] && jahat(s.peran[p]) && p !== h.kunci && s.pilih[p] !== -1 ? 1 : 0; });
    if (x.length) h.sasaran = x[x.length > 1 ? Math.floor((acak || Math.random)() * x.length) : 0];
    if (kena(h.sasaran) && !(s.hari === 1 && a.tenang)) h.korban.push(h.sasaran);
    if (s.hari > 1 && lalu(s, "pahit") === null) h.pahit = aksi(RACIK);
    if (kena(h.pahit)) h.korban.push(h.pahit);
    if (selamat(PENCICIP) && (s.hari > 1 || a.cicip) && (x = aksi(PENCICIP)) !== null) h.cicip = { kursi: x, penyusup: s.peran[x] === PENYUSUP || s.peran[x] === GOSIP || x === aksi(GOSIP) };
    if (selamat(RONDA) && (x = aksi(RONDA)) !== null) h.ronda = { kursi: x, ke: x === h.kunci || s.pilih[x] === -1 ? null : s.pilih[x] };
    x = aksi(KUCING); h.cakar = x === null ? lalu(s, "cakar") : x;
    if (h.korban.indexOf(s.peran.indexOf(KUCING)) >= 0 && h.cakar !== null && s.hidup[h.cakar] && kena(h.cakar)) h.korban.push(h.cakar);
    h.korban.sort(function (p, q) { return p - q; }); // urut kursi: urutannya tidak bercerita siapa yang kena apa
    h.korban.forEach(function (k) { s.hidup[k] = false; }); s.riwayat.push(h); s.fase = "pagi";
  }
  function hitungSuara(s) {
    var h, x = teratas(s, function (p) { return s.peran[p] === KASIR ? 2 : 1; });
    if (!s.riwayat.length) s.riwayat.push(catatKosong(s));
    h = s.riwayat[s.riwayat.length - 1]; h.suara = s.pilih; s.fase = "putusan"; if (x.length !== 1 || x[0] < 0) return; x = x[0];
    if (s.peran[x] === PEMILIK && lalu(s, "batal") === null) { h.batal = x; return; }
    h.pulang = x; s.hidup[x] = false; x = s.peran[x] === KUCING ? lalu(s, "cakar") : null;
    if (x !== null && s.hidup[x]) { h.ikut = x; s.hidup[x] = false; }
  }
  // Batas waktu habis atau semua sudah mengetuk: hitung hasil fase ini dan pindah ke fase berikutnya.
  function tutup(s, acak) {
    if (s.fase === "malam") malam(s, acak); else if (s.fase === "pilih") hitungSuara(s);
    else { s.fase = LANJUT[s.fase]; if (s.fase === "malam") s.hari++; }
    s.pilih = kosong(s.n);
    if (s.fase === "pagi" || s.fase === "putusan") {
      s.menang = !sisa(s, true) ? "kedai" : sisa(s, true) >= sisa(s, false) || (s.fase === "putusan" && s.hari >= HARI_AKHIR) ? "penyusup" : null;
      if (s.menang) s.fase = "tamat";
    }
    return s;
  }
  // Tamu Iseng yang disuruh pulang lewat suara menang sendiri: kursinya, atau kosong. Ikut terbawa Kucing tidak dihitung.
  function iseng(s) { var a = s.riwayat.filter(function (h) { return h.pulang !== null && s.peran[h.pulang] === TAMU; }); return a.length ? a[0].pulang : null; }
  // Skor mata jeli: berapa malam tebakan mengenai kubu penyusup. [tepat, tebakan] per kursi; hanya peran tanpa aksi malam dan yang sudah pulang.
  function jeli(s) {
    var pulang = kosong(s.n);
    return s.peran.map(function (r, p) {
      var benar = 0, semua = 0;
      s.riwayat.forEach(function (h) {
        if (!jahat(r) && h.ketuk[p] !== null && h.ketuk[p] >= 0 && (r >= KASIR || pulang[p])) { semua++; if (jahat(s.peran[h.ketuk[p]])) benar++; }
        if (h.korban.indexOf(p) >= 0 || h.pulang === p || h.ikut === p) pulang[p] = true;
      });
      return [benar, semua];
    });
  }
  // Bentuk yang sama dengan py__view di server, untuk mode latihan: layar tidak perlu tahu bedanya.
  function tampil(s, aku, nama) {
    var r = s.peran[aku], akhir = s.riwayat[s.riwayat.length - 1], kubu = jahat(r) ? jahat : r === KEMBAR ? function (x) { return x === KEMBAR; } : function () { return false; };
    function hasil(ini, apa) { return r !== ini ? [] : s.riwayat.filter(function (h) { return h[apa]; }).map(function (h) { return Object.assign({ hari: h.hari }, h[apa]); }); }
    var v = {
      aku: aku, kursi: s.peran.map(function (_, i) { return { kursi: i, nama: nama[i], aku: i === aku, tuan: false, pulang: !s.hidup[i], ada: true, reaksi: null }; }),
      main: { fase: s.fase, hari: s.hari, hidup: s.hidup[aku], pilihku: s.pilih[aku], menang: s.menang, kabar: s.riwayat.map(function (h) { return { hari: h.hari, korban: h.korban, suara: h.suara, pulang: h.pulang, batal: h.batal, ikut: h.ikut }; }) },
      rahasia: { peran: r, teman: s.peran.map(function (x, i) { return kubu(x) && i !== aku ? i : -1; }).filter(function (i) { return i >= 0; }), cicip: hasil(PENCICIP, "cicip"), ronda: hasil(RONDA, "ronda"),
        jaga: r === PENJAGA ? jagaLalu(s) : null, pahit: r === RACIK ? lalu(s, "pahit") : null, cakar: r === KUCING ? lalu(s, "cakar") : null, terkunci: !!akhir && akhir.kunci === aku }
    };
    if (s.fase === "tamat") v.buka = { peran: s.peran, riwayat: s.riwayat };
    return v;
  }

  /* ---------- bot: hanya memakai perannya sendiri, kabar terbuka, dan "gelagat" acak (pengganti membaca wajah orang) ---------- */
  var BOT = { gelagat: 0.32, iseng: 0.32, pahit: 1.2, ramai: 0.5, omongan: 0.5, percaya: 2.6, ragu: 0.3, lempar: 0.35, tandaiKlaim: 0.75 };
  function normal(acak) { return Math.sqrt(-2 * Math.log(1 - acak())) * Math.cos(6.283185307 * acak()); }
  function otak(s) { return { curiga: s.peran.map(function () { return s.peran.map(function () { return 0; }); }), klaim: null, tuduh: null }; }
  function terpilih(s, skor, p, acak, larang) { // kursi hidup dengan skor tertinggi, seri diacak
    var b = null, m = -Infinity; kocok(s.peran.map(function (_, i) { return i; }), acak).forEach(function (i) { if (i !== p && s.hidup[i] && !(larang && larang(i)) && skor[i] > m) { m = skor[i]; b = i; } }); return b;
  }
  function botMalam(s, o, p, acak) {
    var r = s.peran[p], sk;
    if (!s.hidup[p]) return terpilih(s, o.curiga[p], p, acak);
    if (jahat(r)) { sk = s.peran.map(function (_, i) { return acak() * .6 + (o.klaim === i && acak() < BOT.tandaiKlaim ? 3 : 0); }); return terpilih(s, sk, p, acak, function (i) { return jahat(s.peran[i]); }); }
    if (r === PENCICIP) { sk = o.curiga[p].map(function (x, i) { return s.riwayat.some(function (h) { return h.cicip && h.cicip.kursi === i; }) ? -9 : x; }); return terpilih(s, sk, p, acak); }
    if (r === PENJAGA) { sk = o.curiga[p].map(function (x, i) { return -x + (o.klaim === i ? 4 : 0); }); return terpilih(s, sk, p, acak, function (i) { return i === jagaLalu(s); }); }
    if (r === RACIK && s.hari > 1 && lalu(s, "pahit") === null) { sk = terpilih(s, o.curiga[p], p, acak); return o.curiga[p][sk] > BOT.pahit ? sk : -1; }
    return terpilih(s, o.curiga[p], p, acak);
  }
  // Debat: tiap orang membaca gelagat, Pencicip yang menemukan penyusup buka suara, lalu semua menyebut orang yang paling dicurigai.
  // Mengembalikan daftar { dari, ke, jenis: "cicip" | "bantah" | "curiga" } untuk dibacakan di mode latihan. diam(p) = kursi yang tidak diwakili bot.
  function botDebat(s, o, acak, diam) {
    var h = s.riwayat[s.riwayat.length - 1], kata = [], c = s.peran.indexOf(PENCICIP), n = s.n, i, j, kesan = s.peran.map(function () { return normal(acak) * BOT.ramai; }); // kesan = salah sangka yang menular semeja, tidak hilang walau orangnya banyak
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (i !== j && s.hidup[i] && s.hidup[j]) o.curiga[i][j] += kesan[j] + normal(acak) * .5 + (jahat(s.peran[j]) ? BOT.gelagat : s.peran[j] === TAMU ? BOT.iseng : 0);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (lalu(s, "batal") === j || (i !== j && s.peran[i] === KEMBAR && s.peran[j] === KEMBAR)) o.curiga[i][j] = -99; // Pemilik Kedai yang sudah ketahuan dan saudara kembar
    if (h && h.kunci !== null && !h.korban.length && !(h.hari === 1 && ATURAN[n].tenang)) o.curiga[s.peran.indexOf(KUNCI)][h.kunci] += .6;
    var cicip = s.riwayat.map(function (x) { return x.cicip; }).filter(Boolean), temuan = cicip.filter(function (x) { return x.penyusup && s.hidup[x.kursi]; })[0];
    if (s.hidup[c]) cicip.forEach(function (x) { o.curiga[c][x.kursi] = x.penyusup ? 99 : -99; });
    if (temuan && s.hidup[c] && !(diam && diam(c))) {
      o.klaim = c; kata.push({ dari: c, ke: temuan.kursi, jenis: "cicip" });
      for (i = 0; i < n; i++) if (i !== c) o.curiga[i][temuan.kursi] += BOT.percaya * (acak() < BOT.ragu ? .3 : 1);
      if (!(diam && diam(temuan.kursi))) { kata.push({ dari: temuan.kursi, ke: c, jenis: "bantah" }); for (i = 0; i < n; i++) if (i !== c) o.curiga[i][c] += .8; }
    }
    // Tukang Ronda bersaksi kalau orang yang diikutinya mendatangi orang yang paginya pulang. Bisa salah: peran tanpa aksi malam juga menunjuk orang.
    c = s.peran.indexOf(RONDA); var x = h && h.ronda;
    if (x && x.ke !== null && h.korban.indexOf(x.ke) >= 0 && s.hidup[c] && s.hidup[x.kursi] && !(diam && diam(c))) {
      if (o.klaim === null) o.klaim = c; kata.push({ dari: c, ke: x.kursi, lewat: x.ke, jenis: "ronda" });
      for (i = 0; i < n; i++) if (i !== x.kursi) o.curiga[i][x.kursi] += BOT.percaya * (acak() < BOT.ragu ? .3 : 1);
    }
    o.tuduh = kosong(n);
    kocok(s.peran.map(function (_, x) { return x; }), acak).forEach(function (p) {
      if (!s.hidup[p] || (diam && diam(p))) return;
      var t = jahat(s.peran[p]) ? tuduhPalsu(s, o, p, acak) : terpilih(s, o.curiga[p], p, acak); o.tuduh[p] = t;
      if (!kata.some(function (k) { return k.dari === p; })) kata.push({ dari: p, ke: t, jenis: "curiga" });
    });
    return kata;
  }
  function tuduhPalsu(s, o, p, acak) { // ikut menunjuk orang bersih yang paling banyak dicurigai; kadang mengorbankan teman yang sudah terpojok
    var sk = s.peran.map(function (_, i) { return o.curiga.reduce(function (a, x, q) { return a + (s.hidup[q] ? x[i] : 0); }, 0) / s.n + acak() * .4; });
    return terpilih(s, sk, p, acak, acak() < BOT.lempar ? null : function (i) { return jahat(s.peran[i]); });
  }
  function botPilih(s, o, p, acak) {
    if (jahat(s.peran[p])) return tuduhPalsu(s, o, p, acak);
    var sk = o.curiga[p].map(function (x, i) { return x + BOT.omongan * o.tuduh.filter(function (t) { return t === i; }).length; }), t = terpilih(s, sk, p, acak);
    return sk[t] < .35 ? -1 : t;
  }
  function simulasi(n, acak) {
    var s = buat(bagi(n, acak)), o = otak(s), p;
    while (s.fase !== "tamat") {
      if (s.fase === "debat") botDebat(s, o, acak);
      if (s.fase === "malam" || s.fase === "pilih") for (p = 0; p < n; p++) if (s.hidup[p]) { var a = ketuk(s, p, (s.fase === "malam" ? botMalam : botPilih)(s, o, p, acak)); if (a) throw new Error(a); }
      tutup(s, acak);
    }
    return s;
  }

  var api = { CONFIG: CONFIG, HARI_AKHIR: HARI_AKHIR, PENYUSUP: PENYUSUP, PENCICIP: PENCICIP, PENJAGA: PENJAGA, PENYAMAR: PENYAMAR, GOSIP: GOSIP, RONDA: RONDA, KUNCI: KUNCI, RACIK: RACIK, KUCING: KUCING, KASIR: KASIR, PEMILIK: PEMILIK, KEMBAR: KEMBAR, TAMU: TAMU,
    ATURAN: ATURAN, jahat: jahat, bagi: bagi, buat: buat, boleh: boleh, ketuk: ketuk, lengkap: lengkap, tutup: tutup, iseng: iseng, jeli: jeli, tampil: tampil, BOT: BOT, otak: otak, botMalam: botMalam, botDebat: botDebat, botPilih: botPilih, simulasi: simulasi };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.PenyusupInti = api;
})(typeof window !== "undefined" ? window : globalThis);
