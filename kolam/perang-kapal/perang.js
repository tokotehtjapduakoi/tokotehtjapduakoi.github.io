/* Perang Kapal Mahakam: tampilan dan alur main. Aturan, lawan komputer, dan kunci main jauh ada di inti.js (KapalInti); rangka bersama di ../game-bersama/.
   Petak papan kurang dari 44 px di banyak HP, jadi menembak selalu dua ketukan: bidik satu petak, lalu Tembak (tombol besar, atau ketuk petak yang sama).
   Tiga cara main memakai layar yang sama: papan besar = perairan lawan, papan kecil = perairanmu. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.KapalInti, GD = window.GameDaring, app = document.getElementById("app");
  var JUDUL = "Perang Kapal Mahakam", ID = "perang-kapal";
  var K_SIMPAN = "prk-simpan", K_REKOR = "prk-rekor", K_TUTOR = "prk-tutor", K_ATUR = "prk-atur", BANTU = 3;
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  /* G = { mode: "komputer"|"berdua"|"jauh", n, lagi, draft (kapal yang sedang ditata), tamat }
     komputer/berdua: + level, bantu, siapa (yang sedang menata / memegang HP), s1 (susunan Pemain 1), s (permainan, sesudah semua kapal ditaruh)
     jauh: + aku (1 = pembuat ruang), kode, j (daftar kejadian bersama), susunku + garam + ikat. Susunan dan garam hanya keluar dari HP ini lewat kejadian "buka" di akhir. */
  var G = null, view = "lobi", sesi = 0, sibuk = false, bidik = -1, pesan = "", antre = Promise.resolve();
  var B = null, M = null, elStatus, elPesan;               // B = papan besar, M = papan kecil
  var kapalKini = 0, arahKini = 0, hTabrak = 0;            // menata kapal
  var D = null, noRuang = 0, putus = false, lw = "", hUlang = 0; // ruang jauh; lw = keadaan lawan: "" | "tunggu" | "lemah" | "pergi"
  var HALANG = { putus: "Sambunganmu terputus. Mencoba lagi…", tunggu: "Menunggu temanmu…", lemah: "Sinyal temanmu lemah. Menunggu…", pergi: "Temanmu belum kembali." };
  // Dengan batas giliran: teman yang terputus tidak menahan bidikanku, dan pilihan "sudah pergi" diurus jam.js.
  function halang() { return G && G.mode === "jauh" && !G.tamat ? (putus ? "putus" : lw && JM.ada() && jamSiapa() ? (jamSiapa() === G.aku ? "" : "lemah") : lw) : ""; }
  /* ---------- batas giliran, hanya main jarak jauh (../game-bersama/jam.js). Menata kapal dapat 2 menit; jawaban tembakan dijalankan sendiri, jadi tidak dihitung ---------- */
  var JM = window.JamKoi.buat({ game: "perang-kapal", jenis: "giliran", nama: function (p) { return nama(p); }, layar: function (h) { layarRuang(h); }, ruang: function () { return D; },
    mulai: function () { kabarRuang("lawan-ada", noRuang); },
    habis: function (p) { if (!G || G.tamat) return; sesi++; selesai(3 - p, p === G.aku ? "Kamu terlalu lama tidak menembak." : "Temanmu terlalu lama tidak menembak."); },
    otomatis: function () {
      if (sibuk || putus) return false;
      if (view === "tata") { G.draft = I.acak(G.n); siap(); return "gratis"; }
      if (!giliranku()) return false;
      bidik = I.pilihTembakan(G.j.papan[G.aku], "mudah"); tembakkan();
    },
    beda: function () { berhenti("Jam kalian berbeda", "Jam di dua HP selisihnya terlalu jauh, jadi permainan ini tidak dihitung."); } });
  function jamSiapa() { return G.tamat || !G.j.n ? 0 : !G.ikat ? G.aku : G.j.fase === "ikat" ? 3 - G.aku : G.j.fase === "tembak" ? G.j.giliran : 0; }
  function jam() { if (G && G.mode === "jauh" && (view === "main" || view === "tata")) JM.segar(jamSiapa(), G.j.langkah.length, G.j.fase === "tembak" ? 0 : 120000); }
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var sepi = function () { return diam() || R.ringan(); };

  /* ---------- gambar kapal: tampak atas, haluan di kiri, 40 satuan per petak (SVG buatan sendiri) ---------- */
  var GARIS = ' stroke="#1B1B1B" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
  function ulang(n, f) { var s = ""; for (var i = 0; i < n; i++) s += f(i); return s; }
  var GAMBAR = {
    // tongkang: bak lebar berisi gundukan batu bara, kapal tunda di belakang
    tongkang: '<path d="M10 7h132v26H10l-5-6V13z" fill="#A9472F"' + GARIS + '/><path d="M16 11h120v18H16z" fill="#5E2A20"' + GARIS + '/>' +
      ulang(4, function (i) { var x = 20 + i * 29; return '<path d="M' + x + ' 27l5-11 7-3 8 2 6 12z" fill="#24262B"' + GARIS + '/><path d="M' + (x + 7) + ' 18l5-2 4 3" fill="none" stroke="#6B7078" stroke-width="2"/>'; }) +
      '<path d="M142 20h8" fill="none"' + GARIS + '/><path d="M150 20l8-9h30l5 4v10l-5 4h-30z" fill="#E8B23A"' + GARIS + '/><path d="M164 14h15v12h-15z" fill="#F6EFDF"' + GARIS + '/><circle cx="184" cy="20" r="3" fill="#B3262E"' + GARIS + '/>',
    // kapal wisata: atap bergaris dengan geladak depan
    wisata: '<path d="M4 20C14 8 28 6 40 6h108l7 6v16l-7 6H40C28 34 14 32 4 20z" fill="#F6EFDF"' + GARIS + '/><path d="M42 10h96v20H42z" fill="#1F7A5C"' + GARIS + '/>' +
      ulang(5, function (i) { return '<path d="M' + (50 + i * 18) + ' 10h9v20h-9z" fill="#F2D48A"/>'; }) + '<path d="M42 10h96v20H42z" fill="none"' + GARIS + '/>' +
      '<path d="M18 20h16M26 14v12" fill="none" stroke="#A8752F" stroke-width="2.5"/><circle cx="146" cy="20" r="4" fill="#B3262E"' + GARIS + '/>',
    // kapal nelayan: rumah kemudi biru, jaring di buritan, dua palang
    nelayan: '<path d="M30 3v34M78 3v34" fill="none" stroke="#1B1B1B" stroke-width="4"/><path d="M30 3v34M78 3v34" fill="none" stroke="#D9A55A" stroke-width="1.8"/>' +
      '<path d="M4 20C14 9 26 8 36 8h70l9 6v12l-9 6H36C26 32 14 31 4 20z" fill="#C9773B"' + GARIS + '/><path d="M18 20c6-6 12-7 20-7h62v14H38c-8 0-14-1-20-7z" fill="#E9B26C"/>' +
      '<path d="M46 12h24v16H46z" fill="#2F7FA8"' + GARIS + '/><path d="M50 15h7v10h-7z" fill="#D7EEF4"/><path d="M82 14l16 12M90 13l10 8M82 21l8 7M98 14L82 26M90 28l10-7" fill="none" stroke="#6D4522" stroke-width="1.6"/>',
    // perahu pasar: sampan kayu ramping berisi bakul buah dan satu payung
    pasar: '<path d="M3 20C18 10 32 9 60 9s42 1 57 11c-15 10-29 11-57 11S18 30 3 20z" fill="#8A5A34"' + GARIS + '/><path d="M16 20c12-6 24-7 44-7s32 1 44 7c-12 6-24 7-44 7s-32-1-44-7z" fill="#C89058"/>' +
      '<circle cx="32" cy="20" r="6.5" fill="#E2622F"' + GARIS + '/><circle cx="48" cy="20" r="6.5" fill="#7DA83B"' + GARIS + '/><circle cx="92" cy="20" r="6" fill="#F0C24E"' + GARIS + '/>' +
      '<circle cx="70" cy="20" r="12" fill="#B3262E"' + GARIS + '/><path d="M70 8v24M58 20h24M61.5 11.5l17 17M78.5 11.5l-17 17" fill="none" stroke="#F6EFDF" stroke-width="1.8"/>',
    // ketinting: perahu kecil bermesin buritan panjang
    ketinting: '<path d="M54 20h23M73 15v10" fill="none" stroke="#1B1B1B" stroke-width="3.5" stroke-linecap="round"/><path d="M3 20C12 11 22 11 34 11h20l5 4v10l-5 4H34C22 29 12 29 3 20z" fill="#2E8B6A"' + GARIS + '/>' +
      '<path d="M15 20c6-4 12-5 20-5h17v10H35c-8 0-14-1-20-5z" fill="#E9B26C"/><path d="M28 14v12M38 14v12" fill="none" stroke="#6D4522" stroke-width="3"/><rect x="48" y="15" width="9" height="10" rx="2" fill="#4A4F57"' + GARIS + '/>'
  };
  // Set armada lain: lima kapal yang sama dalam bentuk kapal kertas dan perahu naga. Tiap jenis tetap punya tanda sendiri selain panjangnya.
  var PANJI = { tongkang: ["#2F6F8F", ""], wisata: ["#B3262E", ""], nelayan: ["#2E8B6A", '<path d="M0-10v20M0-10l11 4.500L0-1z" fill="#F2B544"' + GARIS + "/>"], pasar: ["#C9822B", '<circle r="7.500" fill="#F6EFDF"' + GARIS + '/><circle r="3" fill="#B3262E"/>'], ketinting: ["#6B4A9B", ""] };
  function kertas(id, w) { // lipatan koran: lambung runcing dua ujung, layar segitiga di tiap ruas
    var p = PANJI[id], n = Math.round(w / 40) - 1, m = w / 2;
    return '<path d="M3 20L22 6h' + (w - 44) + "L" + (w - 3) + " 20L" + (w - 22) + " 34H22z\" fill=\"#FBF6E9\"" + GARIS + '/><path d="M3 20h' + (w - 6) + '" stroke="#1B1B1B" stroke-width="1.500"/><path d="M24 11h' + (w - 48) + "M24 29h" + (w - 48) + '" stroke="#9A9486" stroke-width="2" stroke-dasharray="9 3 5 3"/><path d="M22 6L3 20l19 14z" fill="' + p[0] + '"' + GARIS + '/><path d="M' + (w - 22) + " 6l19 14-19 14z\" fill=\"" + p[0] + '"' + GARIS + "/>" +
      ulang(n, function (i) { var x = 40 * (i + 1); return '<path d="M' + (x - 11) + " 20L" + x + " 9l11 11-11 11z\" fill=\"#E8DFC8\"" + GARIS + '/><path d="M' + x + ' 9v22" stroke="#1B1B1B" stroke-width="1.500"/>'; }) + (p[1] ? '<g transform="translate(' + m + ' 20)">' + p[1] + "</g>" : "");
  }
  function naga(id, w) { // perahu naga: kepala di haluan (kiri), dayung di kedua sisi, sisik di geladak
    var p = PANJI[id], n = Math.round(w / 40) * 2 - 2, m = w / 2 + 6;
    return ulang(n, function (i) { var x = 40 + i * (w - 62) / Math.max(1, n - 1); return '<path d="M' + x + " 12l5-10M" + x + ' 28l5 10" fill="none" stroke="#1B1B1B" stroke-width="4.500" stroke-linecap="round"/><path d="M' + x + " 12l5-10M" + x + ' 28l5 10" fill="none" stroke="#E9BE55" stroke-width="2" stroke-linecap="round"/>'; }) +
      '<path d="M' + (w - 20) + " 20l14-9-3 9 3 9z\" fill=\"#E9BE55\"" + GARIS + '/><path d="M24 11h' + (w - 48) + "l10 9-10 9H24z\" fill=\"" + p[0] + '"' + GARIS + "/>" + ulang(Math.floor((w - 60) / 12), function (i) { return '<path d="M' + (36 + i * 12) + ' 14q6 6 0 12" fill="none" stroke="#F6EFDF" stroke-width="2"/>'; }) +
      '<path d="M30 8L18 9 5 14l-3 6 3 6 13 5 12 1 5-12z" fill="#E9BE55"' + GARIS + '/><path d="M30 8l9-5-3 9M30 32l9 5-3-9" fill="#B3262E"' + GARIS + '/><circle cx="17" cy="14.500" r="2.800" fill="#1B1B1B"/><circle cx="17" cy="25.500" r="2.800" fill="#1B1B1B"/><path d="M3 20h9" stroke="#B3262E" stroke-width="2.500" stroke-linecap="round"/>' + (p[1] ? '<g transform="translate(' + m + ' 20)">' + p[1] + "</g>" : "");
  }
  Object.keys(GAMBAR).forEach(function (id) { var w = { tongkang: 200, wisata: 160, nelayan: 120, pasar: 120, ketinting: 80 }[id]; GAMBAR[id] = '<g class="prk-g1">' + GAMBAR[id] + '</g><g class="prk-g2">' + kertas(id, w) + '</g><g class="prk-g3">' + naga(id, w) + "</g>"; });
  function svgKapal(kp) { return '<svg viewBox="0 0 ' + kp.panjang * 40 + ' 40" aria-hidden="true">' + GAMBAR[kp.id] + '</svg>'; }
  // Tanda petak: bentuknya berbeda, bukan warnanya saja. 1 = lingkaran riak, 2 = letupan, 3 = silang.
  var TANDA = ["", '<circle cx="20" cy="20" r="11" fill="none" stroke="#10312F" stroke-width="6"/><circle cx="20" cy="20" r="11" fill="none" stroke="#fff" stroke-width="3"/><circle cx="20" cy="20" r="3" fill="#fff" stroke="#10312F" stroke-width="1.5"/>',
    '<path d="M20 3l4 9 9-5-4 9 9 4-9 4 4 9-9-5-4 9-4-9-9 5 4-9-9-4 9-4-4-9 9 5z" fill="#F07B22" stroke="#1B1B1B" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="20" r="5" fill="#FFE9A8"/>',
    '<path d="M10 10l20 20M30 10L10 30" fill="none" stroke="#1B1B1B" stroke-width="10" stroke-linecap="round"/><path d="M10 10l20 20M30 10L10 30" fill="none" stroke="#FF6A55" stroke-width="5" stroke-linecap="round"/>'];
  function svgTanda(v) { return '<svg class="prk-tanda" viewBox="0 0 40 40" aria-hidden="true">' + TANDA[v] + '</svg>'; }

  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Armada mengganti bentuk kapal, arena mengganti warna perairan. Efek gerak membuat tembakan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".prk-bingkai",
    grup: [{ kunci: "prk-set", awalan: "prk-set-", sebutan: "Armada", daftar: [
      { id: "sungai", nama: "Kapal Mahakam", tingkat: "Bawaan", butuh: 0, efek: "Tongkang, kapal wisata, dan perahu sungai." },
      { id: "kertas", nama: "Kapal Kertas", tingkat: "Bagus", butuh: 3, efek: "Lipatan koran, seperti mainan waktu kecil." },
      { id: "naga", nama: "Perahu Naga", tingkat: "Langka", butuh: 30, efek: "Kepala naga di haluan, dayung di kedua sisi." }
    ], contoh: function () { return ["wisata", "nelayan", "ketinting"].map(function (id) { return "<b>" + svgKapal(I.armada(10).filter(function (k) { return k.id === id; })[0]) + "</b>"; }).join(""); } },
      { kunci: "prk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "prk-efek", daftar: KOS.EFEK } });

  /* ---------- teks ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: a.n === 10 ? 10 : 8, lagi: a.lagi === true }; }
  function mata() { return G.mode === "jauh" ? G.aku : G.mode === "berdua" ? G.siapa : 1; } // pemain yang sedang melihat layar
  function P() { return G.j || G.s; }
  function nama(p) { return G.mode === "berdua" ? "Pemain " + p : p === mata() ? "Kamu" : G.mode === "jauh" ? "Temanmu" : "Komputer"; }
  function tempat(p) { return "baris " + (Math.floor(p / G.n) + 1) + ", kolom " + (p % G.n + 1); }
  function kabar(p, i, h) {
    var kp = h.k && I.armada(G.n)[h.k[0]].nama;
    return nama(p) + " menembak " + tempat(i) + ": " + (h.h === 0 ? "meleset." : h.h === 1 ? "kena." : kp.toLowerCase() + (p === mata() ? " lawan karam." : G.mode === "berdua" ? " karam." : " kamu karam."));
  }
  function giliranku() {
    if (view !== "main" || G.tamat || !P()) return false;
    return G.mode === "jauh" ? G.j.fase === "tembak" && G.j.siapa === G.aku && !halang() : G.s.giliran === mata() && !G.s.pemenang;
  }
  function teksStatus() {
    if (G.tamat) return "Permainan selesai";
    if (halang()) return HALANG[halang()];
    if (view === "tata") return (G.mode === "berdua" ? "Pemain " + G.siapa + ", s" : "S") + "embunyikan kapalmu";
    if (G.mode === "jauh") {
      if (G.j.fase === "ikat") return "Menunggu temanmu menaruh kapal…";
      if (G.j.fase === "buka" || G.j.fase === "selesai") return "Mencocokkan letak kapal…";
      if (G.j.fase === "jawab" && G.j.siapa !== G.aku) return "Peluru meluncur…";
    }
    if (P().giliran !== mata()) return nama(P().giliran) + (G.mode === "komputer" ? " membidik…" : G.mode === "berdua" ? " menembak sesudah ini." : " sedang membidik…");
    if (sibuk) return "Peluru meluncur…";
    return bidik >= 0 ? "Sudah dibidik. Tekan Tembak." : "Giliranmu. Bidik satu petak.";
  }

  /* ---------- simpan ---------- */
  function simpan() {
    if (!G || G.tamat) return;
    jam();
    var d = { v: 1, mode: G.mode, n: G.n, lagi: G.lagi, draft: G.draft };
    if (G.mode === "jauh") { d.aku = G.aku; d.kode = G.kode; d.log = G.j.langkah; d.susunku = G.susunku; d.garam = G.garam; d.ikat = G.ikat; }
    else { d.level = G.level; d.bantu = G.bantu; d.siapa = G.siapa; d.s1 = G.s1; if (G.s) { d.s1 = G.s.susun[1]; d.s2 = G.s.susun[2]; d.langkah = G.s.langkah; } }
    R.simpan(K_SIMPAN, d);
  }
  function draftSah(n, d) {
    return Array.isArray(d) && d.length === I.armada(n).length && d.every(function (x, k) { return x === null || (Array.isArray(x) && x.length === 2); }) &&
      d.every(function (x, k) { return !x || I.petak(n, I.armada(n)[k].panjang, x[0], x[1]); }) && d.every(function (x, k) { return !x || I.bisa(n, d, k, x[0], x[1]) === "ok"; });
  }
  function kosong(n) { return I.armada(n).map(function () { return null; }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN); if (!d || typeof d !== "object" || d.v !== 1) return null;
    if (d.mode === "jauh") {
      var kode = GD ? GD.rapikan(d.kode) : "", j = I.jDari(d.log);
      if (kode.length !== 5 || !j || (d.aku !== 1 && d.aku !== 2)) return null;
      var g = { mode: "jauh", aku: d.aku, kode: kode, j: j, n: j.n, lagi: j.lagi, draft: j.n && draftSah(j.n, d.draft) ? d.draft : kosong(j.n) };
      if (j.n && I.sah(j.n, d.susunku) && /^[0-9a-f]{32}$/.test(d.garam) && /^[0-9a-f]{64}$/.test(d.ikat)) { g.susunku = d.susunku; g.garam = d.garam; g.ikat = d.ikat; }
      return !g.ikat && j.ikat[g.aku] ? null : g; // sudah mengunci tapi susunannya hilang: tidak bisa dilanjutkan
    }
    if ((d.mode !== "komputer" && d.mode !== "berdua") || (d.n !== 8 && d.n !== 10)) return null;
    var h = { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", n: d.n, lagi: d.lagi === true, siapa: d.mode === "berdua" && d.siapa === 2 ? 2 : 1, bantu: [0, 1, 2, 3].indexOf(d.bantu) >= 0 ? d.bantu : 0, draft: draftSah(d.n, d.draft) ? d.draft : kosong(d.n) };
    if (d.langkah !== undefined) { h.s = I.dariLangkah(d.n, h.lagi, d.s1, d.s2, d.langkah); if (!h.s || h.s.pemenang) return null; }
    else if (h.siapa === 2) { if (!I.sah(d.n, d.s1)) return null; h.s1 = d.s1; }
    return h;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; bidik = -1; tutupRuang(); G = null; JM.tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : d.mode === "berdua" ? "Berdua di satu HP" : "Main jarak jauh") + (d.s ? " · " + d.s.langkah.length + " tembakan" : d.mode === "jauh" ? "" : " · kapal belum ditaruh semua") + "</span></button></div>";
    var KET = { mudah: "Komputer menembak asal. Cocok untuk belajar.", sedang: "Begitu kena, komputer mencari di sekitarnya.", sulit: "Komputer menghitung letak yang paling mungkin." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], ada = r && Number.isInteger(r.main) && Number.isInteger(r.menang) && r.main > 0;
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (ada ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    var seg = function (id, judul, aksi, isi) {
      return '<p id="' + id + '">' + judul + '</p><div class="seg" role="group" aria-labelledby="' + id + '">' + isi.map(function (x) { return '<button type="button" data-aksi="' + aksi + '" data-v="' + x[0] + '" aria-pressed="' + x[2] + '">' + x[1] + '</button>'; }).join("") + '</div>';
    };
    app.innerHTML = R.kepala(JUDUL) + '<div class="prk-spanduk" aria-hidden="true"><i class="prk-ombak"></i>' + ["wisata", "ketinting", "tongkang"].map(function (id) { return '<b>' + svgKapal(I.armada(10).filter(function (k) { return k.id === id; })[0]) + '</b>'; }).join("") + '</div>' +
      '<section class="gm-lobi">' + lanjut + '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Gantian pegang HP. Layarnya ditutup dulu tiap pindah tangan.</span></button>' +
      '<button type="button" class="btn ghost" data-aksi="jauh"><b>Main jarak jauh</b><span>Lawan teman dari HP masing-masing.</span></button></div>' +
      '<h2>Atur dulu</h2><div class="prk-atur">' + seg("prk-a1", "Ukuran papan", "papan", [[8, "8 × 8", a.n === 8], [10, "10 × 10", a.n === 10]]) +
      seg("prk-a2", "Kena boleh tembak lagi?", "tembak-lagi", [[0, "Tidak, gantian", !a.lagi], [1, "Boleh", a.lagi]]) + '</div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Hasil main tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function gameBaru(mode, level, n, lagi) {
    R.gerbang(ID).then(function (boleh) {
      if (!boleh) return;
      G = { mode: mode, level: level || "sedang", n: n, lagi: lagi, siapa: 1, bantu: BANTU, draft: kosong(n) }; R.catat(ID); simpan(); bukaTata();
    });
  }
  function mulai(mode, level) {
    var a = atur();
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) gameBaru(mode, level, a.n, a.lagi); });
    else gameBaru(mode, level, a.n, a.lagi);
  }
  function lanjutkan(d) {
    G = d;
    if (d.mode === "jauh") { JM.lanjut("jauh", d.aku, d.kode, d.aku === 1); sambung(); }
    else if (d.mode === "berdua") oper();
    else if (d.s) bukaMain(); else bukaTata();
  }
  // Layar pendek: kepala halaman dilewati supaya papan dan tombolnya langsung terlihat.
  function keAtas() { if (innerHeight < 700) app.querySelector(".prk-meja").scrollIntoView({ block: "start" }); else scrollTo(0, 0); }
  function dorong() { if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } } }

  /* ---------- papan (dipakai menata, papan besar, dan papan kecil) ---------- */
  function htmlPapan(id, kecil, label) {
    var n = G.n, s = "", i;
    for (i = 0; i < n * n; i++) s += kecil ? '<i class="prk-sel"></i>' : '<button type="button" class="prk-sel" data-i="' + i + '" tabindex="' + (i ? -1 : 0) + '"></button>';
    return '<div class="prk-bingkai' + (kecil ? " prk-mini" : "") + '" id="' + id + '"><div class="prk-papan" role="' + (kecil ? "img" : "group") + '" aria-label="' + label + '" style="--n:' + n + '"><i class="prk-ombak"></i><div class="prk-lapis"></div>' + s + '</div></div>';
  }
  function ambilPapan(id) { var e = document.getElementById(id); return { el: e, papan: e.querySelector(".prk-papan"), lapis: e.querySelector(".prk-lapis"), sel: [].slice.call(e.querySelectorAll(".prk-sel")) }; }
  function elKapal(k, p, a, kelas) {
    var kp = I.armada(G.n)[k], e = R.el("div", "prk-kapal" + (kelas ? " " + kelas : "")), u = 100 / G.n;
    e.style.cssText = "left:" + (p % G.n) * u + "%;top:" + Math.floor(p / G.n) * u + "%;width:" + kp.panjang * u + "%;aspect-ratio:" + kp.panjang + (a ? ";transform:rotate(90deg) translateY(-100%)" : "");
    e.dataset.k = k; e.innerHTML = svgKapal(kp); return e;
  }
  // Tembakan ke satu papan + kapal yang boleh terlihat. susun = null: hanya kapal yang sudah karam.
  function gambar(b, w, susun, baruK, akhir) {
    b.lapis.textContent = "";
    var karam = w.karam.map(function (x) { return x[0]; });
    if (susun) susun.forEach(function (x, k) { if (karam.indexOf(k) < 0) b.lapis.append(elKapal(k, x[0], x[1], b === B ? "prk-sisa" : "")); });
    w.karam.forEach(function (x) { b.lapis.append(elKapal(x[0], x[1], x[2], "prk-karam" + (x[0] === baruK ? " prk-tenggelam" : ""))); });
    b.sel.forEach(function (e, i) {
      var v = w.sel[i], kelas = "prk-sel" + (v ? " prk-s" + v : "") + (i === akhir ? " prk-akhir" : "");
      if (e.dataset.v !== String(v)) { e.innerHTML = v ? svgTanda(v) : ""; e.dataset.v = v; }
      e.className = kelas;
    });
    if (b === B) labelSel(); else labelMini(w);
  }
  function labelSel() {
    if (view !== "main") return;
    var w = P().papan[mata()], bisa = giliranku() && !sibuk;
    B.sel.forEach(function (e, i) {
      var v = w.sel[i];
      e.classList.toggle("prk-bidik", i === bidik);
      e.setAttribute("aria-label", "B" + tempat(i).slice(1) + ", " + ["belum ditembak", "meleset", "kena", "kapal karam"][v] + (i === bidik ? ", dibidik" : ""));
      e.setAttribute("aria-disabled", v || !bisa ? "true" : "false");
    });
  }
  function labelMini(w) { M.papan.setAttribute("aria-label", "Perairanmu: " + w.sel.filter(function (v) { return v > 1; }).length + " petak kena, " + w.karam.length + " dari " + I.armada(G.n).length + " kapal karam"); }
  function segar() { // papan + tombol + teks dari keadaan sekarang
    if (view !== "main") return status();
    var m = mata(), s = P(), aku = G.mode === "jauh" ? G.susunku : G.s.susun[m], lawan = null;
    if (G.tamat) lawan = G.mode === "jauh" ? G.j.buka[3 - m] && G.j.buka[3 - m].s : G.s.susun[3 - m];
    gambar(B, s.papan[m], lawan, -1, terakhir(m)); gambar(M, s.papan[3 - m], aku, -1, terakhir(3 - m)); armadaLawan(); status();
  }
  function terakhir(p) { return G.akhir && G.akhir[p] != null ? G.akhir[p] : -1; }
  function armadaLawan() {
    var karam = P().papan[mata()].karam.map(function (x) { return x[0]; }), ul = document.getElementById("prk-armada"); ul.textContent = "";
    I.armada(G.n).forEach(function (kp, k) {
      var li = R.el("li", karam.indexOf(k) >= 0 ? "prk-hilang" : ""); li.innerHTML = svgKapal(kp); li.firstChild.style.width = kp.panjang * 20 + "px";
      li.append(R.el("span", "gm-sr", kp.nama + ", " + kp.panjang + " petak, " + (karam.indexOf(k) >= 0 ? "karam" : "masih berlayar"))); ul.append(li);
    });
  }
  function status() {
    if (!elStatus || (view !== "main" && view !== "tata")) return;
    jam();
    elStatus.textContent = teksStatus(); elPesan.textContent = pesan;
    var t = document.getElementById("prk-tembak"), pt = app.querySelector('[data-aksi="petunjuk"]'), pg = document.getElementById("prk-pergi");
    if (t) t.disabled = !giliranku() || sibuk || bidik < 0;
    if (pt) { pt.disabled = !giliranku() || sibuk || !G.bantu; pt.textContent = "Petunjuk (" + G.bantu + ")"; }
    if (pg) pg.hidden = halang() !== "pergi";
    if (view === "main") labelSel();
  }
  var TOMBOL_JAUH = '<button type="button" class="btn ghost sm" data-aksi="keluar">Keluar</button>',
    PERGI = '<div class="gm-alat" id="prk-pergi" hidden><button type="button" class="btn sm" data-aksi="tunggu-lagi">Tunggu lagi</button><button type="button" class="btn ghost sm" data-aksi="keluar">Keluar</button></div>';

  /* ---------- menata kapal ---------- */
  function bukaTata() {
    view = "tata"; sesi++; sibuk = false; pesan = ""; dorong(); arahKini = 0; kapalKini = Math.max(0, G.draft.indexOf(null));
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<div class="prk-meja"><p class="prk-status" id="prk-status"></p>' + PERGI + htmlPapan("prk-besar", false, "Perairanmu") +
      '<div class="prk-sisi"><p class="prk-pesan small" id="prk-pesan" role="status"></p>' +
      '<div class="prk-tombol"><button type="button" class="btn" data-aksi="acak">Acak</button><button type="button" class="btn ghost" data-aksi="putar">Putar</button><button type="button" class="btn" data-aksi="siap">Siap</button></div>' +
      '<div class="prk-baki" role="group" aria-label="Kapalmu">' + I.armada(G.n).map(function (kp, k) { return '<button type="button" class="prk-pilih" data-aksi="kapal" data-k="' + k + '">' + svgKapal(kp) + '<span class="gm-sr"></span></button>'; }).join("") + '</div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' + (G.mode === "jauh" ? TOMBOL_JAUH : "") + '</div></div></div>';
    if (G.mode === "jauh") JM.pasang(app.querySelector(".prk-meja"), document.getElementById("prk-besar"));
    B = ambilPapan("prk-besar"); M = null; elStatus = document.getElementById("prk-status"); elPesan = document.getElementById("prk-pesan"); keAtas();
    pesan = "Tekan Acak supaya langsung jadi, atau pilih kapal lalu ketuk petaknya."; segarTata();
  }
  function lengkap() { return G.draft.indexOf(null) < 0; }
  function segarTata(jatuh) {
    var isi = {};
    B.lapis.textContent = "";
    G.draft.forEach(function (x, k) {
      if (!x) return;
      B.lapis.append(elKapal(k, x[0], x[1], (k === kapalKini ? "prk-dipilih" : "") + (jatuh === true || jatuh === k ? " prk-berlabuh" : "")));
      I.petak(G.n, I.armada(G.n)[k].panjang, x[0], x[1]).forEach(function (p) { isi[p] = I.armada(G.n)[k].nama; });
    });
    B.sel.forEach(function (e, i) { e.setAttribute("aria-label", "B" + tempat(i).slice(1) + ", " + (isi[i] || "air")); });
    app.querySelectorAll(".prk-pilih").forEach(function (b) {
      var k = +b.dataset.k, kp = I.armada(G.n)[k], ada = !!G.draft[k];
      b.setAttribute("aria-pressed", k === kapalKini); b.classList.toggle("prk-ada", ada); b.querySelector("span").textContent = kp.nama + ", " + kp.panjang + " petak, " + (ada ? "sudah ditaruh" : "belum ditaruh");
    });
    var acak = app.querySelector('[data-aksi="acak"]'), siap = app.querySelector('[data-aksi="siap"]');
    siap.disabled = !lengkap(); siap.classList.toggle("gold", lengkap()); acak.classList.toggle("gold", !lengkap()); acak.classList.toggle("ghost", lengkap());
    status();
  }
  function tabrak(p) { // tempat tidak sah: petaknya disilang merah sebentar, papan bergoyang, alasannya ditulis
    clearTimeout(hTabrak); B.sel.forEach(function (e) { e.classList.remove("prk-tabrak"); });
    I.petak(G.n, I.armada(G.n)[kapalKini].panjang, p, arahKini).forEach(function (x) { B.sel[x].classList.add("prk-tabrak"); });
    guncang(B.el); R.Bunyi.salah(); pesan = "Tidak muat di situ, ada kapal lain. Pilih petak lain."; status(); R.umumkan(pesan);
    hTabrak = setTimeout(function () { app.querySelectorAll(".prk-tabrak").forEach(function (e) { e.classList.remove("prk-tabrak"); }); }, 1500);
  }
  function taruh(p) {
    var k = kapalKini, kp = I.armada(G.n)[k]; p = I.pas(G.n, kp.panjang, p, arahKini);
    if (I.bisa(G.n, G.draft, k, p, arahKini) !== "ok") { tabrak(p); return false; }
    G.draft[k] = [p, arahKini]; simpan(); R.Bunyi.taruh(k);
    if (!lengkap()) kapalKini = G.draft.indexOf(null);
    pesan = lengkap() ? "Semua kapal sudah di tempatnya. Tekan Siap, atau ketuk kapal untuk memindahkannya." : kp.nama + " ditaruh. Berikutnya " + I.armada(G.n)[kapalKini].nama.toLowerCase() + ".";
    segarTata(k); R.umumkan(pesan); return true;
  }
  function ketukTata(p) {
    var di = -1; G.draft.forEach(function (x, k) { if (x && I.petak(G.n, I.armada(G.n)[k].panjang, x[0], x[1]).indexOf(p) >= 0) di = k; });
    if (di >= 0 && di === kapalKini) return putar();
    if (di >= 0) return pilihKapal(di);
    taruh(p);
  }
  function pilihKapal(k) {
    kapalKini = k; if (G.draft[k]) arahKini = G.draft[k][1];
    pesan = I.armada(G.n)[k].nama + (G.draft[k] ? " dipilih. Ketuk petak baru, atau tekan Putar." : " dipilih. Ketuk petak untuk menaruhnya."); R.Bunyi.tik(); segarTata(); R.umumkan(pesan);
  }
  function putar() {
    var x = G.draft[kapalKini]; arahKini = 1 - arahKini;
    if (x) { if (!taruhUlang(x[0])) arahKini = 1 - arahKini; return; }
    pesan = "Kapal berikutnya ditaruh " + (arahKini ? "tegak." : "mendatar."); R.Bunyi.tik(); segarTata(); R.umumkan(pesan);
  }
  function taruhUlang(p) { var k = kapalKini, ok = taruh(p); kapalKini = k; if (ok) { pesan = I.armada(G.n)[k].nama + " sekarang " + (arahKini ? "tegak." : "mendatar."); segarTata(k); } return ok; }
  function siap() {
    if (!lengkap() || sibuk) return;
    var d = G.draft; R.Bunyi.bagus();
    if (G.mode === "komputer") { G.s = I.baru(G.n, G.lagi, d, I.acak(G.n)); G.draft = kosong(G.n); simpan(); return bukaMain(); }
    if (G.mode === "berdua") {
      G.draft = kosong(G.n);
      if (G.siapa === 1) { G.s1 = d; G.siapa = 2; } else { G.s = I.baru(G.n, G.lagi, G.s1, d); G.siapa = 1; }
      pesan = ""; simpan(); return oper();
    }
    var tanda = sesi, garam = I.garam(); sibuk = true;
    I.ikat(G.kode, G.aku, G.n, d, garam).then(function (h) {
      if (tanda !== sesi || !G) return;
      G.susunku = d; G.garam = garam; G.ikat = h; simpan(); bukaMain(); tugas();
    }, function () { gagalRuang("Main jarak jauh belum bisa dibuka. Coba lagi nanti."); });
  }

  /* ---------- berdua di satu HP: layar penutup, tidak ada kapal di halaman ini ---------- */
  function oper() {
    view = "oper"; sesi++; sibuk = false; bidik = -1; dorong(); if (G.s) G.siapa = G.s.giliran;
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="card prk-oper"><span class="prk-oper-gambar" aria-hidden="true">' + svgKapal(I.armada(10)[1]) + '</span><h2>Oper HP ke Pemain ' + G.siapa + '</h2><p id="prk-oper-kabar"></p>' +
      '<p>Pemain ' + (3 - G.siapa) + ' jangan mengintip, ya.</p><button type="button" class="btn gold" data-aksi="buka-layar">Aku Pemain ' + G.siapa + '</button></section>';
    var k = document.getElementById("prk-oper-kabar"); k.textContent = pesan; k.hidden = !pesan;
    R.umumkan("Oper HP ke Pemain " + G.siapa + "."); app.querySelector('[data-aksi="buka-layar"]').focus({ preventScroll: true });
  }

  /* ---------- layar perang ---------- */
  function bukaMain() {
    view = "main"; sesi++; window.scrollTo(0, 0); // lobi yang panjang tidak meninggalkan papan dalam keadaan tergulir sibuk = false; bidik = -1; antre = Promise.resolve(); dorong(); G.akhir = G.akhir || [null, null, null];
    var alat = G.mode === "komputer" ? '<button type="button" class="btn ghost sm" data-aksi="petunjuk"></button>' : "";
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<div class="prk-meja"><p class="prk-status" id="prk-status"></p>' + PERGI + '<section class="card gm-hasil" id="prk-hasil" hidden></section>' +
      htmlPapan("prk-besar", false, "Perairan lawan") +
      '<div class="prk-bawah"><div class="prk-kiri"><p class="prk-label">Perairanmu</p>' + htmlPapan("prk-kecil", true, "Perairanmu") + '</div>' +
      '<div class="prk-kanan"><button type="button" class="btn gold" id="prk-tembak" data-aksi="tembak">Tembak</button><p class="prk-label">Armada lawan</p><ul class="prk-armada" id="prk-armada"></ul></div></div>' +
      '<div class="prk-sisi"><p class="prk-pesan small" id="prk-pesan"></p><div class="gm-alat" id="prk-alat">' + alat + '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      (G.mode === "jauh" ? TOMBOL_JAUH : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + '</div></div></div>';
    if (G.mode === "jauh") JM.pasang(app.querySelector(".prk-meja"), document.getElementById("prk-besar"));
    B = ambilPapan("prk-besar"); M = ambilPapan("prk-kecil"); elStatus = document.getElementById("prk-status"); elPesan = document.getElementById("prk-pesan");
    keAtas(); segar();
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  function ketuk(p) {
    if (!giliranku() || sibuk) return;
    if (P().papan[mata()].sel[p]) { R.Bunyi.salah(); pesan = "Petak itu sudah ditembak. Pilih yang lain."; status(); R.umumkan(pesan); return; }
    if (bidik === p) return tembakkan();
    bidik = p; pesan = "Membidik " + tempat(p) + "."; R.Bunyi.tik(); status();
  }
  function tembakkan() {
    if (!giliranku() || sibuk || bidik < 0) return;
    var p = bidik, m = mata(), h; bidik = -1; pesan = "";
    if (G.mode === "jauh") { tambah({ t: "tembak", p: p }); return; }
    h = I.tembak(G.s, p); if (!h) return;
    simpan(); sibuk = true; status(); mainkan(m, p, h).then(lanjutLokal);
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; status();
    tunggu(sepi() ? 350 : 650).then(function () {
      if (tanda !== sesi || !G) return false;
      var p = I.pilihTembakan(G.s.papan[2], G.level), h = I.tembak(G.s, p); // hanya papan tembakannya sendiri yang diberikan
      simpan(); return mainkan(2, p, h);
    }).then(lanjutLokal);
  }
  function lanjutLokal(ok) {
    if (!ok) return; // layar sudah berganti
    var s = G.s;
    if (s.pemenang) return selesai(s.pemenang);
    if (G.mode === "komputer") { if (s.giliran === 2) return giliranKomputer(); sibuk = false; status(); R.umumkan(pesan + " " + teksStatus()); return; }
    if (s.giliran === G.siapa) { sibuk = false; status(); return; }
    var tanda = sesi; tunggu(sepi() ? 900 : 1100).then(function () { if (tanda === sesi) oper(); });
  }
  function petunjuk() {
    if (!giliranku() || sibuk || !G.bantu) return;
    G.bantu--; bidik = I.pilihTembakan(G.s.papan[1], "sulit"); simpan(); pesan = "Coba " + tempat(bidik) + "."; R.Bunyi.tik(); status(); R.umumkan(pesan + " Tekan Tembak.");
    B.sel[bidik].focus({ preventScroll: true });
  }

  /* ---------- efek: peluru melengkung, cipratan, ledakan, asap, karam (transform dan opacity saja) ---------- */
  function tengah(e) { var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, u: r.width }; }
  function fx(kelas, x, y, u, html, umur) {
    var e = R.el("div", "prk-fx " + kelas); e.setAttribute("aria-hidden", "true"); e.style.cssText = "left:" + x + "px;top:" + y + "px;--u:" + u + "px"; e.innerHTML = html || "";
    document.body.appendChild(e); setTimeout(function () { e.remove(); }, umur); return e;
  }
  // n serpihan menyebar melingkar; jarak dalam satuan petak
  function sebar(kelas, n, jauh, naik) {
    return ulang(n, function (i) { var s = Math.PI * 2 * (i + Math.random() * .7) / n, d = jauh * (.6 + Math.random() * .6); return '<i class="' + kelas + '" style="--x:' + (Math.cos(s) * d).toFixed(2) + ";--y:" + (Math.sin(s) * d - naik).toFixed(2) + ";--w:" + Math.round(Math.random() * 90) + 'ms"></i>'; });
  }
  function guncang(e) { if (sepi() || !e.animate) return; e.animate([0, -5, 5, -4, 3, 0].map(function (x, i) { return { transform: "translate(" + x + "px," + (i % 2 ? 2 : 0) + "px)" }; }), { duration: 320 }); }
  function cipratan(t) { var u = Math.max(t.u, 26); fx("prk-byur", t.x, t.y, u, '<i class="prk-riak"></i><i class="prk-riak prk-riak2"></i><i class="prk-semburan"></i>' + sebar("prk-tetes", 9, 1.1, .7), 1100); }
  function ledakan(t, besar) { var u = Math.max(t.u, 26) * (besar ? 1.5 : 1); fx("prk-duar", t.x, t.y, u, '<i class="prk-kilat"></i>' + sebar("prk-api", besar ? 14 : 9, 1.25, 0) + ulang(3, function (i) { return '<i class="prk-asap" style="--x:' + (i - 1) * .4 + ";--w:" + i * 130 + 'ms"></i>'; }), 1700); }
  function seruan(teks, t, kelas) { fx("prk-seru " + kelas, Math.min(Math.max(t.x, teks.length * 17), innerWidth - teks.length * 17 - 10), Math.max(t.y - t.u * .6, 70), t.u, "<b>" + teks + "</b>", 1100); }
  function terbang(dari, ke) {
    var e = fx("prk-peluru", 0, 0, 14, "", 2000), dx = ke.x - dari.x, dy = ke.y - dari.y, tinggi = Math.min(150, 60 + Math.hypot(dx, dy) * .22), kf = [], i, t;
    if (!e.animate) return Promise.resolve();
    fx("prk-asap-meriam", dari.x, dari.y, 26, "<i></i>", 700);
    for (i = 0; i <= 12; i++) { t = i / 12; kf.push({ transform: "translate(" + (dari.x + dx * t).toFixed(1) + "px," + (dari.y + dy * t - 4 * tinggi * t * (1 - t)).toFixed(1) + "px) scale(" + (.7 + 2.6 * t * (1 - t)).toFixed(2) + ")" }); }
    e.animate(kf, { duration: 620, easing: "linear", fill: "both" });
    return tunggu(610).then(function () { e.remove(); });
  }
  // Satu tembakan dari awal sampai tandanya terpasang. Promise<true> bila layarnya masih sama.
  function mainkan(p, i, h) {
    var tanda = sesi, m = mata(), b = p === m ? B : M, asal = p === m ? M : B, hidup = function () { return tanda === sesi && !!G; };
    if (!sepi()) R.Bunyi.taruh(0);
    return (sepi() ? tunggu(120) : terbang(tengah(asal.papan), tengah(b.sel[i]))).then(function () {
      if (!hidup()) return false;
      var s = P(), t = tengah(b.sel[i]), kapal = p === m ? null : G.mode === "jauh" ? G.susunku : G.s.susun[m];
      G.akhir[p] = i; pesan = kabar(p, i, h);
      gambar(b, s.papan[p], kapal, h.k && !diam() ? h.k[0] : -1, i); b.sel[i].classList.add("prk-baru"); if (p === m) armadaLawan(); status();
      if (h.h === 0) { nadaAir(); if (!sepi()) { cipratan(t); seruan("Byur!", t, "prk-seru0"); } }
      else {
        if (p === m) R.Bunyi.bagus(); else R.Bunyi.salah();
        if (!sepi()) {
          guncang(b.el); ledakan(t, h.h === 2); seruan(h.h === 2 ? "Karam!" : "Duar!", t, "prk-seru" + h.h);
          if (h.k) I.petak(G.n, I.armada(G.n)[h.k[0]].panjang, h.k[1], h.k[2]).forEach(function (x, k) {
            b.sel[x].classList.add("prk-nanti"); // tanda silang menyusul setelah kapalnya oleng dan karam
            setTimeout(function () { if (hidup()) ledakan(tengah(b.sel[x])); }, 120 + k * 110); setTimeout(function () { if (hidup()) cipratan(tengah(b.sel[x])); }, 1750 + k * 90);
          });
        }
      }
      return tunggu(sepi() ? 350 : h.h === 2 ? 2700 : 650).then(hidup);
    });
  }
  function nadaAir() { R.Bunyi.taruh(6); setTimeout(function () { R.Bunyi.taruh(1); }, 70); }

  /* ---------- akhir permainan ---------- */
  // w = pemenang; 0 = main jauh yang tidak sah (letak kapal di akhir tidak cocok dengan yang dikunci di awal)
  function selesai(w, kata) { // kata = alasan khusus (waktu habis)
    var kotak = document.getElementById("prk-hasil"), tanda = sesi, m = mata(), menang = w && (G.mode === "berdua" || w === m), s = P(), tb = 0, kn = 0, judul, ket, level = G.level, mode = G.mode;
    s.papan[w || m].sel.forEach(function (v) { if (v) tb++; if (v > 1) kn++; });
    judul = !w ? "Hasilnya tidak sah" : nama(w) + " menang";
    ket = kata || (!w ? "Letak kapal di akhir tidak cocok dengan yang dikunci di awal, jadi kali ini tidak ada pemenang. Main lagi, yuk."
      : (menang ? "Semua kapal lawan karam dalam " : "Semua kapalmu karam dalam ") + tb + " tembakan, " + kn + " kena." + (menang ? "" : " Coba sekali lagi?"));
    R.hapus(K_SIMPAN); if (mode === "jauh") JM.tamat(); G.tamat = true; sibuk = true; bidik = -1; pesan = "";
    if (mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[level]; if (!r || !Number.isInteger(r.main) || !Number.isInteger(r.menang)) r = { main: 0, menang: 0 };
      r.main++; if (menang) r.menang++; rek[level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("prk-alat").hidden = true; document.getElementById("prk-tembak").hidden = true; segar();
    tunggu(sepi() ? 0 : 500).then(function () {
      if (tanda !== sesi) return;
      var lagi = R.el("button", "btn gold", mode === "jauh" ? "Kembali" : "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = mode === "jauh" ? "lobi" : "lagi"; ganti.dataset.aksi = "lobi";
      kotak.textContent = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), lagi); if (mode !== "jauh") kotak.append(ganti);
      kotak.hidden = false; elStatus.hidden = true; R.umumkan(judul + ". " + ket);
      if (menang) { R.rayakan(kotak); kembangApi(); } else if (w) R.Bunyi.kalah();
      if (menang && mode === "komputer") R.juara(ID, level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: sepi() ? "auto" : "smooth" });
    });
  }
  function kembangApi() {
    if (sepi()) return; var tanda = sesi;
    ulang(9, function (i) { setTimeout(function () { if (tanda !== sesi) return; var t = tengah(B.sel[Math.floor(Math.random() * B.sel.length)]); if (i % 3 === 2) cipratan(t); else ledakan(t, true); }, 250 + i * 260); return ""; });
  }

  /* ---------- main jarak jauh (dua HP, lewat ../game-bersama/daring.js) ----------
     Tidak ada wasit: tiap kejadian dari teman diperiksa inti.js (bentuk, urutan, pelaku) sebelum dipakai, dan hanya angka yang dibaca.
     Letak kapal tidak pernah dikirim sebelum akhir; di awal hanya ikatan SHA-256-nya. Kode ruang masuk layar lewat textContent. */
  function tutupRuang() { noRuang++; putus = false; lw = ""; clearInterval(hUlang); if (D) { D.tutup(); D = null; } }
  function layarRuang(isi) {
    view = "ruang"; sesi++; dorong();
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi prk-ruang">' + isi + '</section>';
  }
  function pilihRuang() {
    tutupRuang(); G = null;
    layarRuang('<h2>Main jarak jauh</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Pembuat ruang menembak duluan, dan ukuran papan serta batas gilirannya ikut pilihan dia.</p>' + window.JamKoi.pilihan("perang-kapal", "giliran") +
      '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="buat"><b>Buat ruang</b><span>Kamu dapat kode untuk dikirim ke teman.</span></button></div>' +
      '<form class="prk-kode-form" id="prk-masuk" novalidate><label for="prk-kode">Kode dari teman</label>' +
      '<input id="prk-kode" name="kode" class="txt" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="prk-kode-ket">' +
      '<button type="submit" class="btn">Masuk</button><p class="small" id="prk-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
  }
  function gagalRuang(teks) {
    tutupRuang();
    layarRuang('<h2>Main jarak jauh</h2><p id="prk-ruang-status"></p><button type="button" class="btn" data-aksi="lobi">Kembali</button>');
    document.getElementById("prk-ruang-status").textContent = teks; R.umumkan(teks);
  }
  function layarTunggu() {
    var tuan = G.aku === 1;
    layarRuang('<h2>' + (tuan ? "Ruang kamu" : "Ruang temanmu") + '</h2><p class="prk-kode-besar" id="prk-kode-besar"></p>' +
      (tuan ? '<p>Kirim kode ini ke temanmu. Permainan mulai begitu dia masuk.</p><div class="gm-alat"><button type="button" class="btn sm" data-aksi="bagikan">Bagikan</button><button type="button" class="btn ghost sm" data-aksi="salin">Salin kode</button></div>' : "") +
      window.Gerak.pemuat(tuan ? "Menunggu teman masuk…" : "Menyambung ke ruang temanmu…", true) +
      '<p class="small" id="prk-ruang-status" role="status"></p><button type="button" class="btn ghost sm" data-aksi="batal-ruang">Batal</button>');
    var k = document.getElementById("prk-kode-besar"); k.textContent = G.kode; k.setAttribute("aria-label", "Kode ruang " + G.kode.split("").join(" "));
  }
  function bagikan() {
    var teks = "Ayo main Perang Kapal Mahakam bareng aku. Kode ruangnya " + G.kode + ".", url = location.origin + location.pathname + "?ruang=" + G.kode;
    if (navigator.share) navigator.share({ title: JUDUL, text: teks, url: url }).catch(function () {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(teks + " " + url), "_blank", "noopener");
  }
  function salin(b) {
    var kode = G.kode, jadi = function (ok) { var t = ok ? "Kode tersalin." : "Belum bisa menyalin. Ketik saja kodenya: " + kode, e = document.getElementById("prk-ruang-status"); if (ok) b.textContent = "Tersalin"; if (e) e.textContent = t; R.umumkan(t); };
    try { navigator.clipboard.writeText(kode).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
  }
  // Kirim ulang kejadian terakhirku. Aman diulang: daring.js membuang yang sudah diterima, dan minta daftar lengkap kalau ada yang terlewat.
  function kirimAkhir() {
    if (!D || !G || !G.j) return; var l = G.j.langkah, e = l[l.length - 1];
    if (e && G.akhirku === l.length) D.kirimJalan(e);
  }
  function tambah(e) { // kejadian milikku
    var gil = G.j.giliran, p = G.j.bidik;
    if (G.j.siapa !== G.aku || !I.jLangkah(G.j, e)) return false;
    G.akhirku = G.j.langkah.length; simpan(); kirimAkhir(); tayang(G.j.langkah[G.akhirku - 1], gil, p); return true;
  }
  // Kewajiban yang dijawab HP ini sendiri: mengunci susunan, menjawab tembakan teman, membuka susunan di akhir.
  function tugas() {
    var j = G && G.j; if (!j || !G.ikat || j.siapa !== G.aku) return;
    var h, ok = j.fase === "ikat" ? tambah({ t: "ikat", h: G.ikat }) : j.fase === "jawab" ? (h = I.jawab(j.papan[j.giliran], G.susunku, j.bidik), tambah({ t: "jawab", h: h.h, k: h.k })) :
      j.fase === "buka" ? tambah({ t: "buka", s: G.susunku, g: G.garam }) : false;
    if (ok) tugas();
  }
  function jalanTeman(e) {
    var j = G.j, gil = j.giliran, p = j.bidik;
    if (!j.siapa || j.siapa === G.aku || !I.jLangkah(j, e)) return false; // bukan giliran teman, atau tidak sah
    if (!G.n) { G.n = j.n; G.lagi = j.lagi; G.draft = kosong(j.n); }
    simpan(); tayang(j.langkah[j.langkah.length - 1], gil, p); tugas(); return true;
  }
  // Daftar lengkap dari teman: harus meneruskan daftarku persis, dan tambahannya hanya boleh kejadian milik teman.
  function terimaDaftar(d) {
    var l = G.j.langkah, n = l.length, uji = I.jDari(d);
    if (!uji || JSON.stringify(uji.langkah.slice(0, n)) !== JSON.stringify(l)) return false;
    for (var i = n; i < d.length; i++) if (!jalanTeman(uji.langkah[i])) return false;
    return true;
  }
  function tayang(e, gil, p) {
    if (e.t === "jawab") { if (view === "main") antrekan(function () { return mainkan(gil, p, e); }); }
    else if (e.t === "atur") { if (view === "ruang" && G.aku === 2 && !JM.tahan()) bukaJauh(); }
    else if (e.t === "ikat" && view === "tata" && !G.ikat) { pesan = "Temanmu sudah siap."; status(); R.umumkan(pesan); }
    else if (G.j.fase === "selesai" && view === "main") periksa();
    else status();
  }
  function antrekan(f) {
    var tanda = sesi; sibuk = true; status();
    var ini = antre = antre.then(function () { return tanda === sesi ? f() : false; }).then(function (ok) { if (ok && antre === ini && !G.tamat) { sibuk = false; status(); R.umumkan(pesan + " " + teksStatus()); } return ok; });
  }
  function periksa() {
    antrekan(function () {
      var tanda = sesi, w = G.j.pemenang; status();
      return I.jPeriksa(G.j, G.kode).catch(function () { return false; }).then(function (sah) { if (tanda === sesi && G && !G.tamat) selesai(sah ? w : 0); return false; });
    });
  }
  function bukaJauh() {
    lw = ""; R.catat(ID); if (!G.ikat) bukaTata(); else bukaMain();
    if (G.j.fase === "selesai") periksa(); else tugas();
  }
  function kabarRuang(st, tanda) {
    if (tanda !== noRuang || !G) return;
    JM.status(st);
    if (st === "tidak-bisa") return gagalRuang("Main jarak jauh belum bisa dibuka. Coba lagi nanti.");
    if (st === "penuh") { if (!G.tamat) R.hapus(K_SIMPAN); return gagalRuang("Ruang ini sudah berisi dua pemain."); }
    if (G.tamat) return;
    var dulu = halang(), el;
    if (st === "putus") putus = true;
    else if (st === "tersambung") { putus = false; kirimAkhir(); }
    else if (st === "lawan-lemah") lw = "lemah";
    else if (st === "lawan-pergi") lw = "pergi";
    else if (st === "lawan-ada") {
      kirimAkhir();
      if (view === "ruang") { if (G.j.n) { if (JM.tahan()) return; bukaJauh(); R.umumkan("Temanmu sudah masuk. " + teksStatus()); } return; }
      if (lw) pesan = "Temanmu kembali."; lw = "";
    } else if (st === "lawan-keluar") return temanKeluar();
    if (view === "main" || view === "tata") { status(); if (halang() !== dulu) R.umumkan(halang() ? HALANG[halang()] : pesan + " " + teksStatus()); }
    else if ((el = document.getElementById("prk-ruang-status"))) el.textContent = putus ? HALANG.putus : "";
  }
  function temanKeluar() {
    if (view === "main") return berhenti("Temanmu keluar", "Permainan berhenti di sini, tidak ada yang kalah.");
    tutupRuang(); R.hapus(K_SIMPAN); JM.buang(); gagalRuang("Temanmu keluar dari ruang ini.");
  }
  function berhenti(judul, ket) { // permainan jauh berhenti tanpa pemenang
    tutupRuang(); R.hapus(K_SIMPAN); JM.tamat();
    if (view !== "main") return gagalRuang(judul + ". " + ket);
    sesi++; sibuk = true; pesan = ""; G.tamat = true;
    var kotak = document.getElementById("prk-hasil"), b = R.el("button", "btn gold", "Kembali");
    b.type = "button"; b.dataset.aksi = "lobi";
    kotak.textContent = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), b);
    document.getElementById("prk-alat").hidden = true; document.getElementById("prk-tembak").hidden = true; status(); elStatus.hidden = true; kotak.hidden = false;
    R.umumkan(judul + ". " + ket); b.focus({ preventScroll: true });
  }
  function sambung() { // G sudah berisi permainan mode jauh
    if (!GD || !window.crypto || !crypto.subtle) return gagalRuang("Main jarak jauh belum bisa dibuka. Coba lagi nanti.");
    tutupRuang(); var tanda = noRuang; lw = "tunggu"; pesan = ""; layarTunggu();
    G.akhirku = G.j.langkah.length; // sesudah masuk lagi, kirimAkhir boleh mengirim kejadian terakhir siapa pun: isinya sudah sama-sama diketahui
    var hidup = function () { return tanda === noRuang && G && G.j; };
    var r = GD.ruang({ game: ID, kode: G.kode, tuan: G.aku === 1, status: function (x) { kabarRuang(x, tanda); }, titip: JM.titip, titipan: JM.terima,
      ambil: function () { return hidup() ? G.j.langkah : []; },
      terima: function (d) { return !!hidup() && !G.tamat && terimaDaftar(d); },
      jalan: function (e) { return !!hidup() && !G.tamat && jalanTeman(e); } });
    if (r && tanda === noRuang) { D = r; simpan(); hUlang = setInterval(kirimAkhir, 5000); } else if (r) r.tutup();
  }
  function masukRuang(kode, tuan) {
    var d = muatSimpan(), a = atur();
    if (d && d.mode === "jauh" && d.kode === kode) { G = d; JM.lanjut("jauh", d.aku, kode, d.aku === 1); sambung(); return; }
    var baru = function () {
      G = { mode: "jauh", aku: tuan ? 1 : 2, kode: kode, j: I.jBaru(), n: 0, lagi: false, draft: [] };
      if (tuan) { I.jLangkah(G.j, { t: "atur", n: a.n, l: a.lagi ? 1 : 0 }); G.n = a.n; G.lagi = a.lagi; G.draft = kosong(a.n); }
      JM.baru("jauh", G.aku, kode, tuan); sambung();
    };
    if (d) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baru(); });
    else baru();
  }
  // Keluar: teman diberi tahu dulu, baru saluran ditutup sebentar kemudian supaya kabarnya sempat terkirim.
  function keluarRuang() {
    var r = D; D = null; tutupRuang(); R.hapus(K_SIMPAN); JM.buang(); G = null;
    if (r) { r.pamit(); setTimeout(r.tutup, 400); }
    history.back();
  }

  /* ---------- Cara main (gambar tetap dari kode) ---------- */
  // potongan perairan 8 x 4 petak; kapal = [indeks armada 10x10, kolom, baris, tegak]; tanda = [kolom, baris, jenis]
  function mini(kapal, tanda, tambahan) {
    var s = '<rect class="tu-air" width="320" height="180"/>', x, y;
    for (x = 0; x < 8; x++) for (y = 0; y < 4; y++) s += '<rect class="tu-petak" x="' + (8 + x * 38) + '" y="' + (14 + y * 38) + '" width="38" height="38"/>';
    kapal.forEach(function (k) { s += '<g transform="translate(' + (8 + k[1] * 38) + " " + (14 + k[2] * 38) + ") scale(.95)" + (k[3] ? " rotate(90) translate(0 -40)" : "") + '">' + GAMBAR[I.armada(10)[k[0]].id] + '</g>'; });
    (tanda || []).forEach(function (t) { s += '<g transform="translate(' + (8 + t[0] * 38) + " " + (14 + t[1] * 38) + (t[2] === 3 ? ") translate(7 7) scale(.6)" : ") scale(.95)") + '">' + TANDA[t[2]] + '</g>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + (tambahan || "") + '</svg>';
  }
  var TUTOR = [
    { judul: "Sembunyikan kapalmu", teks: "Tekan Acak supaya langsung jadi, atau pilih kapal lalu ketuk petaknya. Putar mengubah arahnya. Kapal boleh bersebelahan, tapi tidak boleh saling menumpuk.", gambar: mini([[1, 0, 0], [2, 2, 2], [4, 6, 1, 1]]) },
    { judul: "Bidik, lalu tembak", teks: "Kapal lawan tidak kelihatan. Ketuk satu petak untuk membidik, lalu tekan Tembak. Sesudah itu gantian lawan yang menembak, kena ataupun tidak.",
      gambar: mini([], [[1, 1, 1], [5, 0, 1]], '<circle class="tu-bidik" cx="179" cy="109" r="15"/><path class="tu-bidik" d="M179 84v50M154 109h50"/>') },
    { judul: "Baca tandanya", teks: "Lingkaran berarti meleset. Letupan berarti ada kapal di situ, jadi coba petak sebelahnya. Tanda silang berarti seluruh kapal itu sudah karam.", gambar: mini([[3, 4, 2]], [[1, 0, 1], [2, 1, 2], [3, 1, 2], [4, 2, 3], [5, 2, 3], [6, 2, 3]]) },
    { judul: "Karamkan semuanya", teks: "Yang lebih dulu mengaramkan semua kapal lawan, dia menang. Papan kecil di bawah menunjukkan tembakan lawan ke perairanmu.", gambar: mini([[1, 0, 0], [2, 4, 1], [4, 1, 3]], [[0, 0, 3], [1, 0, 3], [2, 0, 3], [3, 0, 3], [4, 1, 3], [5, 1, 3], [6, 1, 3], [1, 3, 3], [2, 3, 3]]) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var t = e.target.closest("button.prk-sel"); if (t) { fokusSel(t, false); if (view === "main") ketuk(+t.dataset.i); else if (view === "tata" && !sibuk) ketukTata(+t.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, st, d;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "jauh") pilihRuang();
    else if (a === "buat") { if (GD) masukRuang(GD.kode(), true); else gagalRuang("Main jarak jauh belum bisa dibuka. Coba lagi nanti."); }
    else if (a === "bagikan") bagikan();
    else if (a === "salin") salin(b);
    else if (a === "batal-ruang") keluarRuang();
    else if (a === "keluar") R.tanya("Keluar dari permainan ini? Temanmu akan diberi tahu dan permainan berhenti.", "Keluar", "Lanjut main").then(function (ya) { if (ya && G && G.mode === "jauh" && !G.tamat) keluarRuang(); });
    else if (a === "tunggu-lagi") { lw = "tunggu"; status(); R.umumkan(HALANG.tunggu); }
    else if (a === "papan" || a === "tembak-lagi") {
      st = atur(); if (a === "papan") st.n = b.dataset.v === "10" ? 10 : 8; else st.lagi = b.dataset.v === "1";
      R.simpan(K_ATUR, st); R.Bunyi.tik(); app.querySelectorAll('[data-aksi="' + a + '"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
    }
    else if (a === "lanjut") { d = muatSimpan(); if (d) { pesan = ""; lanjutkan(d); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "kapal") pilihKapal(+b.dataset.k);
    else if (a === "acak") { G.draft = I.acak(G.n); simpan(); pesan = "Kapalmu sudah tersebar. Tekan Siap, atau Acak lagi."; R.Bunyi.taruh(3); segarTata(true); R.umumkan(pesan); }
    else if (a === "putar") putar();
    else if (a === "siap") siap();
    else if (a === "buka-layar") { if (G.s) bukaMain(); else bukaTata(); }
    else if (a === "tembak") tembakkan();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Kapalnya ditaruh lagi.", "Mulai ulang", "Batal").then(function (ya) { if (ya && G) gameBaru(G.mode, G.level, G.n, G.lagi); });
    else if (a === "lagi") gameBaru(G.mode, G.level, G.n, G.lagi);
    else if (a === "lobi") history.back();
  });
  // Papan = satu perhentian Tab; panah memindahkan fokus antar petak.
  function fokusSel(e, pindah) { B.sel.forEach(function (x) { x.tabIndex = x === e ? 0 : -1; }); if (pindah) e.focus(); }
  app.addEventListener("keydown", function (e) {
    var t = e.target.closest && e.target.closest("button.prk-sel"), n = G && G.n; if (!t) return;
    var i = +t.dataset.i, k = i % n, ke = e.key === "ArrowLeft" && k ? i - 1 : e.key === "ArrowRight" && k < n - 1 ? i + 1 : e.key === "ArrowUp" ? i - n : e.key === "ArrowDown" ? i + n : -1;
    if (/^Arrow/.test(e.key)) e.preventDefault();
    if (B.sel[ke]) fokusSel(B.sel[ke], true);
  });
  app.addEventListener("input", function (e) { if (e.target.id === "prk-kode" && GD) e.target.value = GD.rapikan(e.target.value); });
  app.addEventListener("submit", function (e) {
    if (e.target.id !== "prk-masuk") return;
    e.preventDefault();
    var k = GD ? GD.rapikan(e.target.kode.value) : "", ket = document.getElementById("prk-kode-ket");
    if (k.length === 5 || !GD) masukRuang(k, false);
    else { ket.textContent = "Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."; ket.classList.add("err"); e.target.kode.focus(); R.Bunyi.salah(); }
  });
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  // Tautan ajakan ?ruang=KODE: dirapikan dulu (hanya tanda kode), lalu masuk sebagai tamu. Alamat dibersihkan supaya muat ulang kembali ke pilihan main.
  var undangan = GD ? GD.rapikan(new URLSearchParams(location.search).get("ruang")) : "";
  if (location.hash === "#main" || location.search) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  lobi();
  if (undangan.length === 5) masukRuang(undangan, false);
})();
