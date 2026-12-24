/* Penyusup di Kedai: aturan murni + pemain bot. Dipakai mode latihan di HP dan simulasi keseimbangan.
   Permainan sungguhan diwasiti server (online.sql); kedua aturan dijaga tetap sama oleh _uji/test_penyusup_online.mjs.
   Peran: 0 kru, 1 penyusup, 2 pencicip, 3 penjaga teko. Fase: peran, malam, pagi, debat, pilih, putusan, tamat. */
(function (g) {
  "use strict";
  var KRU = 0, PENYUSUP = 1, PENCICIP = 2, PENJAGA = 3, HARI_AKHIR = 10;
  var CONFIG = { hadiah: false, lama: { peran: 40, malam: 45, pagi: 9, debat: 120, pilih: 30, putusan: 11 } }; // detik
  var LANJUT = { peran: "malam", pagi: "debat", debat: "pilih", putusan: "malam" };

  // Disetel lewat simulasi supaya kedua pihak hampir seimbang di semua jumlah orang (sama dengan py__aturan).
  // tenang: malam pertama belum ada yang sakit. cicip: Pencicip sudah mendapat hasil di malam pertama.
  var ATURAN = { 5: { penyusup: 1, tenang: false, cicip: false }, 6: { penyusup: 2, tenang: true, cicip: true }, 7: { penyusup: 2, tenang: true, cicip: false }, 8: { penyusup: 2, tenang: false, cicip: false }, 9: { penyusup: 3, tenang: true, cicip: true }, 10: { penyusup: 3, tenang: true, cicip: true } };
  function kocok(a, acak) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(acak() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function bagi(n, acak) {
    var a = [PENCICIP, PENJAGA], i; for (i = 0; i < ATURAN[n].penyusup; i++) a.push(PENYUSUP); while (a.length < n) a.push(KRU);
    return kocok(a, acak || Math.random);
  }
  function kosong(n) { var a = []; while (a.length < n) a.push(null); return a; }
  function buat(peran) {
    var n = peran.length; return { n: n, peran: peran.slice(), hidup: peran.map(function () { return true; }), fase: "peran", hari: 0, pilih: kosong(n), jagaLalu: null, cicip: [], riwayat: [], menang: null };
  }
  function sisa(s, jahat) { return s.peran.filter(function (p, i) { return s.hidup[i] && (p === PENYUSUP) === jahat; }).length; }

  // Kosong = boleh; selain itu kode alasan (sama dengan py__boleh). t = kursi, -1 = Lewati (hanya saat memilih).
  function boleh(s, p, t) {
    if (s.fase !== "malam" && s.fase !== "pilih") return "fase";
    if (s.fase === "pilih" && !s.hidup[p]) return "pulang";
    if (s.pilih[p] !== null) return "sudah";
    if (t === -1 && s.fase === "pilih") return null;
    if (t === p || !s.hidup[t]) return "sasaran";
    if (s.fase === "malam" && s.hidup[p]) {
      if (s.peran[p] === PENYUSUP && s.peran[t] === PENYUSUP) return "teman";
      if (s.peran[p] === PENJAGA && s.jagaLalu === t) return "jaga";
    }
    return null;
  }
  function ketuk(s, p, t) { var a = boleh(s, p, t); if (!a) s.pilih[p] = t; return a; }
  function lengkap(s) { return s.pilih.every(function (x, i) { return !s.hidup[i] || x !== null; }); }

  // Yang paling banyak ditunjuk: { teratas: [kursi...], banyak }
  function hitung(suara) {
    var h = {}, m = 0; suara.forEach(function (t) { if (t !== null) { h[t] = (h[t] || 0) + 1; m = Math.max(m, h[t]); } });
    return { teratas: Object.keys(h).filter(function (t) { return h[t] === m; }).map(Number), banyak: m };
  }
  // Batas waktu habis atau semua sudah mengetuk: hitung hasil fase ini dan pindah ke fase berikutnya.
  function tutup(s, acak) {
    var awal = s.hari === 1 ? ATURAN[s.n] : null, h, sasaran = null, jaga = null, korban = null, i;
    if (s.fase === "malam") {
      h = hitung(s.pilih.filter(function (t, p) { return s.hidup[p] && s.peran[p] === PENYUSUP; })).teratas;
      if (h.length) sasaran = h[h.length > 1 ? Math.floor((acak || Math.random)() * h.length) : 0];
      i = s.peran.indexOf(PENJAGA); if (s.hidup[i]) jaga = s.pilih[i];
      if (sasaran !== null && sasaran !== jaga && !(awal && awal.tenang)) korban = sasaran;
      if (korban !== null) s.hidup[korban] = false;
      i = s.peran.indexOf(PENCICIP); if (s.hidup[i] && s.pilih[i] !== null && !(awal && !awal.cicip)) s.cicip.push({ kursi: s.pilih[i], penyusup: s.peran[s.pilih[i]] === PENYUSUP });
      s.jagaLalu = jaga; s.riwayat.push({ hari: s.hari, ketuk: s.pilih, sasaran: sasaran, korban: korban, suara: null, pulang: null }); s.fase = "pagi";
    } else if (s.fase === "pilih") {
      h = hitung(s.pilih); if (h.teratas.length === 1 && h.teratas[0] >= 0) { korban = h.teratas[0]; s.hidup[korban] = false; }
      if (!s.riwayat.length) s.riwayat.push({ hari: s.hari, ketuk: kosong(s.n), sasaran: null, korban: null });
      h = s.riwayat[s.riwayat.length - 1]; h.suara = s.pilih; h.pulang = korban; s.fase = "putusan";
    } else { s.fase = LANJUT[s.fase]; if (s.fase === "malam") s.hari++; }
    s.pilih = kosong(s.n);
    if (s.fase === "pagi" || s.fase === "putusan") {
      s.menang = !sisa(s, true) ? "kru" : sisa(s, true) >= sisa(s, false) || (s.fase === "putusan" && s.hari >= HARI_AKHIR) ? "penyusup" : null;
      if (s.menang) s.fase = "tamat";
    }
    return s;
  }
  // Skor mata jeli: berapa malam tebakan kru atau penonton mengenai penyusup. [tepat, tebakan] per kursi; peran lain tidak menebak selama masih main.
  function jeli(s) {
    var pulang = kosong(s.n);
    return s.peran.map(function (r, p) {
      var benar = 0, semua = 0;
      s.riwayat.forEach(function (h) {
        if (r !== PENYUSUP && h.ketuk[p] !== null && (r === KRU || pulang[p])) { semua++; if (s.peran[h.ketuk[p]] === PENYUSUP) benar++; }
        if (h.korban === p || h.pulang === p) pulang[p] = true;
      });
      return [benar, semua];
    });
  }
  // Bentuk yang sama dengan py__view di server, untuk mode latihan: layar tidak perlu tahu bedanya.
  function tampil(s, aku, nama) {
    var tamat = s.fase === "tamat", r = s.peran[aku], v = {
      aku: aku, kursi: s.peran.map(function (_, i) { return { kursi: i, nama: nama[i], aku: i === aku, tuan: false, pulang: !s.hidup[i], ada: true, reaksi: null }; }),
      main: { fase: s.fase, hari: s.hari, hidup: s.hidup[aku], pilihku: s.pilih[aku], menang: s.menang, kabar: s.riwayat.map(function (h) { return { hari: h.hari, korban: h.korban, suara: h.suara, pulang: h.pulang }; }) },
      rahasia: { peran: r, teman: r === PENYUSUP ? s.peran.map(function (x, i) { return x === PENYUSUP && i !== aku ? i : -1; }).filter(function (i) { return i >= 0; }) : [], cicip: r === PENCICIP ? s.cicip : [], jaga: r === PENJAGA ? s.jagaLalu : null }
    };
    if (tamat) v.buka = { peran: s.peran, riwayat: s.riwayat.map(function (h) { return { hari: h.hari, ketuk: h.ketuk, sasaran: h.sasaran }; }), jeli: jeli(s) };
    return v;
  }

  /* ---------- bot: hanya memakai perannya sendiri, kabar terbuka, dan "gelagat" acak (pengganti membaca wajah orang) ---------- */
  var BOT = { gelagat: 0.32, ramai: 0.5, omongan: 0.5, percaya: 2.6, ragu: 0.3, lempar: 0.35, tandaiKlaim: 0.75 };
  function normal(acak) { return Math.sqrt(-2 * Math.log(1 - acak())) * Math.cos(6.283185307 * acak()); }
  function otak(s) { return { curiga: s.peran.map(function () { return s.peran.map(function () { return 0; }); }), klaim: null, tuduh: null }; }
  function terpilih(s, skor, p, acak, larang) { // kursi hidup dengan skor tertinggi, seri diacak
    var b = null, m = -Infinity; kocok(s.peran.map(function (_, i) { return i; }), acak).forEach(function (i) { if (i !== p && s.hidup[i] && !(larang && larang(i)) && skor[i] > m) { m = skor[i]; b = i; } }); return b;
  }
  function botMalam(s, o, p, acak) {
    var r = s.peran[p], sk;
    if (!s.hidup[p]) return terpilih(s, o.curiga[p], p, acak);
    if (r === PENYUSUP) { sk = s.peran.map(function (_, i) { return acak() * .6 + (o.klaim === i && acak() < BOT.tandaiKlaim ? 3 : 0); }); return terpilih(s, sk, p, acak, function (i) { return s.peran[i] === PENYUSUP; }); }
    if (r === PENCICIP) { sk = o.curiga[p].map(function (x, i) { return s.cicip.some(function (c) { return c.kursi === i; }) ? -9 : x; }); return terpilih(s, sk, p, acak); }
    if (r === PENJAGA) { sk = o.curiga[p].map(function (x, i) { return -x + (o.klaim === i ? 4 : 0); }); return terpilih(s, sk, p, acak, function (i) { return i === s.jagaLalu; }); }
    return terpilih(s, o.curiga[p], p, acak);
  }
  // Debat: tiap orang membaca gelagat, Pencicip yang menemukan penyusup buka suara, lalu semua menyebut orang yang paling dicurigai.
  // Mengembalikan daftar { dari, ke, jenis: "cicip" | "bantah" | "curiga" } untuk dibacakan di mode latihan. diam(p) = kursi yang tidak diwakili bot.
  function botDebat(s, o, acak, diam) {
    var kata = [], c = s.peran.indexOf(PENCICIP), n = s.n, i, j, kesan = s.peran.map(function () { return normal(acak) * BOT.ramai; }); // kesan = salah sangka yang menular semeja, tidak hilang walau orangnya banyak
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (i !== j && s.hidup[i] && s.hidup[j]) o.curiga[i][j] += kesan[j] + normal(acak) * .5 + (s.peran[j] === PENYUSUP ? BOT.gelagat : 0);
    var temuan = s.cicip.filter(function (x) { return x.penyusup && s.hidup[x.kursi]; })[0];
    if (s.hidup[c]) s.cicip.forEach(function (x) { o.curiga[c][x.kursi] = x.penyusup ? 99 : -99; });
    if (temuan && s.hidup[c] && !(diam && diam(c))) {
      o.klaim = c; kata.push({ dari: c, ke: temuan.kursi, jenis: "cicip" });
      for (i = 0; i < n; i++) if (i !== c) o.curiga[i][temuan.kursi] += BOT.percaya * (acak() < BOT.ragu ? .3 : 1);
      if (!(diam && diam(temuan.kursi))) { kata.push({ dari: temuan.kursi, ke: c, jenis: "bantah" }); for (i = 0; i < n; i++) if (i !== c) o.curiga[i][c] += .8; }
    }
    o.tuduh = kosong(n);
    kocok(s.peran.map(function (_, x) { return x; }), acak).forEach(function (p) {
      if (!s.hidup[p] || (diam && diam(p))) return;
      var t = s.peran[p] === PENYUSUP ? tuduhPalsu(s, o, p, acak) : terpilih(s, o.curiga[p], p, acak); o.tuduh[p] = t;
      if (!kata.some(function (k) { return k.dari === p; })) kata.push({ dari: p, ke: t, jenis: "curiga" });
    });
    return kata;
  }
  function tuduhPalsu(s, o, p, acak) { // ikut menunjuk orang bersih yang paling banyak dicurigai; kadang mengorbankan teman yang sudah terpojok
    var sk = s.peran.map(function (_, i) { return o.curiga.reduce(function (a, x, q) { return a + (s.hidup[q] ? x[i] : 0); }, 0) / s.n + acak() * .4; });
    return terpilih(s, sk, p, acak, acak() < BOT.lempar ? null : function (i) { return s.peran[i] === PENYUSUP; });
  }
  function botPilih(s, o, p, acak) {
    if (s.peran[p] === PENYUSUP) return tuduhPalsu(s, o, p, acak);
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

  var api = { CONFIG: CONFIG, HARI_AKHIR: HARI_AKHIR, KRU: KRU, PENYUSUP: PENYUSUP, PENCICIP: PENCICIP, PENJAGA: PENJAGA, ATURAN: ATURAN, bagi: bagi, buat: buat, boleh: boleh, ketuk: ketuk, lengkap: lengkap, tutup: tutup, jeli: jeli, tampil: tampil,
    BOT: BOT, otak: otak, botMalam: botMalam, botDebat: botDebat, botPilih: botPilih, simulasi: simulasi };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.PenyusupInti = api;
})(typeof window !== "undefined" ? window : globalThis);
