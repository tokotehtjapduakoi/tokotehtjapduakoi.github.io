/* Ludo Karavan: tampilan dan alur main. Aturan ada di inti.js (LudoInti), rangka bersama di ../game-bersama/rangka.js.
   Papan = satu SVG 15 x 15 + 16 bidak yang digeser dengan transform dalam persen ukurannya sendiri (1 bidak = 1 petak),
   jadi HP diputar tidak perlu dihitung ulang. Petak kecil (±19 px di HP 320), jadi tiap bidak punya tombol 44 px
   tak terlihat di atasnya, dan ketukan selalu dipilihkan ke bidak menyala yang paling dekat dengan jari.
   Nama pemain dibuat dari kode (Kamu / Komputer / Pemain N). Main online: nama ketikan pemain, sudah dibersihkan daring-ramai.js
   dan hanya dipasang lewat textContent / setAttribute. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.LudoInti, app = document.getElementById("app");
  /* Set bidak + arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Set bidak mengganti bentuk bidak, arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".ld-papan", tipis: true,
    grup: [{ kunci: "ld-set", awalan: "ld-set-", sebutan: "Set bidak", daftar: [
      { id: "lampion", nama: "Lampion", tingkat: "Bawaan", butuh: 0, efek: "Lampion kertas, bentuknya beda tiap pemain." },
      { id: "cup", nama: "Es Teh", tingkat: "Bagus", butuh: 3, efek: "Cup es teh dengan sedotan dan label pemain." },
      { id: "karavan", nama: "Karavan", tingkat: "Langka", butuh: 30, efek: "Karavan teh beratap terpal, lengkap dengan rodanya." }
    ], contoh: function () { return [0, 1, 2, 3].map(function (i) { return '<b class="ld-p' + i + '">' + lamp(i) + "</b>"; }).join(""); } },
      { kunci: "ld-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "ld-efek", daftar: KOS.EFEK } });
  var JUDUL = "Ludo Karavan";
  var K_SIMPAN = "ld-simpan", K_REKOR = "ld-rekor", K_TUTOR = "ld-tutor", K_CEPAT = "ld-cepat", K_TINGKAT = "ld-tingkat", K_NAMA = "ld-nama", K_ISI = "ld-isi";
  var MUKA = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var WARNA = ["kuning", "merah", "biru", "hijau"];
  var SUDUT = [[0, 0], [0, 9], [9, 9], [9, 0]];   // pojok kandang per kursi [baris, kolom]
  var G = null;             // { mode: "komputer"|"bareng"|"jauh", tingkat: "mudah"|"sedang", state }; jauh: + aku, p, n (langkah yang sudah tampil), kirim
  var RM = window.GameRamai, D = null, noRuang = 0, kodeRuang = "", jamJauh = null, kunciLayar = null; // ruang main online
  var REAKSI = ["Mantap!", "Aduh!", "Ayo!", "Makan lagi!"];
  var view = "lobi", sibuk = false, sesi = 0, cepat = R.muat(K_CEPAT) === 1, pesan = "";
  var tingkat = R.muat(K_TINGKAT) === "sedang" ? "sedang" : "mudah";
  var pelaku = -1;          // pemain yang bidaknya sedang bergerak; sorotan giliran mengikuti dia sampai gerak selesai
  var pilihan = [];         // nomor bidak yang boleh diketuk sekarang
  var pos = [], bidak = [], elStatus, elPesan, elDadu, elAngka, elLempar, elPemain;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var kilat = function () { return cepat || R.ringan(); };
  // jalankan fn nanti, kecuali layar sudah berganti (kembali ke lobi, mulai ulang)
  function nanti(ms, fn) { var t = sesi; setTimeout(function () { if (t === sesi && G) fn(); }, ms); }

  /* ---------- teks ---------- */
  function jauh() { return !!G && G.mode === "jauh"; }
  function akuJauh(i) { return jauh() && i === G.aku; }
  function namaKursi(k, i) { return k.komputer ? "Komputer " + (i + 1) : k.nama && k.nama.toLowerCase() !== "kamu" ? k.nama : "Pemain " + (i + 1); }
  function nama(i) {
    if (jauh()) return akuJauh(i) ? "Kamu" : namaKursi(D.lihat().kursi[i] || {}, i);
    if (G.mode === "bareng") return "Pemain " + (i + 1);
    return i === 0 ? "Kamu" : G.state.pemain.length === 2 ? "Komputer" : "Komputer " + i;
  }
  // bukan digerakkan dari HP ini (komputer, atau orang lain di main online)
  function komputer(i) { return jauh() ? i !== G.aku : G.mode === "komputer" && i > 0; }
  function tempat(p) { return p < 0 ? "di kandang" : p === I.RUMAH ? "di rumah" : p > 50 ? "di lorong rumah, " + (I.RUMAH - p) + " petak lagi" : "di jalan, " + (I.RUMAH - p) + " petak lagi"; }
  function kalimat(ev) {
    var t = nama(ev.pemain) + " dapat " + ev.dadu + ". " + (ev.keluar ? "Satu bidak keluar kandang." : ev.rumah ? "Satu bidak masuk rumah." : "Bidak maju " + ev.dadu + " petak.");
    ev.makan.forEach(function (m) { t += nama(m.pemain) === "Kamu" ? " Bidakmu pulang ke kandang." : " Bidak " + nama(m.pemain) + " pulang ke kandang."; });
    if (ev.lagi) t += " Dapat 6, lempar lagi.";
    return t;
  }
  function teksGiliran() {
    var s = G.state, i = s.giliran;
    if (s.selesai) return "Permainan selesai";
    if (G.mode === "bareng") return "Giliran Pemain " + (i + 1) + " (" + WARNA[i] + "). " + (s.dadu != null ? "Pilih bidak yang menyala." : "Ketuk dadu.");
    if (i !== (jauh() ? G.aku : 0)) return nama(i) + (s.dadu != null ? " memilih bidak" : " bersiap melempar");
    return s.dadu != null ? "Pilih bidak yang menyala." : "Giliranmu. Ketuk dadu.";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G && !jauh()) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, tingkat: G.tingkat, state: G.state }); }
  function hapusSimpan() { if (!jauh()) R.hapus(K_SIMPAN); } // main online tidak menyentuh permainan lama yang tersimpan
  function muatSimpan() {
    var s = R.muat(K_SIMPAN);
    if (!s || s.v !== 1 || (s.mode !== "komputer" && s.mode !== "bareng") || (s.tingkat !== "mudah" && s.tingkat !== "sedang") || !I.cekState(s.state)) return null;
    return s;
  }
  function baru(mode, n, tk) {
    var p = [];
    for (var i = 0; i < n; i++) p.push({ jenis: mode === "komputer" && i > 0 ? "komputer" : "orang" });
    return { mode: mode, tingkat: tk, state: I.mulai(p) };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; pelaku = -1; pilihan = []; tutupRuang(); G = null;
    var s = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (s) {
      var n = s.state.pemain.length, rumah = I.diRumah(s.state, 0);
      lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
        (s.mode === "komputer" ? "Lawan " + (n - 1) + " komputer, tingkat " + s.tingkat + " · " + rumah + " bidakmu sudah di rumah" : n + " pemain di satu HP") + '</span></button></div>';
    }
    var rt = RM && RM.terakhir("ludo");
    if (rt) lanjut += '<div class="gm-pilih"><button type="button" class="btn' + (s ? "" : " gold") + '" data-aksi="balik-ruang" data-kode="' + rt.kode + '"><b>Kembali ke ruang ' + rt.kode + '</b><span>Main online yang terakhir kamu ikuti.</span></button></div>';
    var KET = { 2: "Berdua, paling cepat selesai.", 3: "Tiga warna, lebih sering kejar-kejaran.", 4: "Papan penuh, paling ramai." };
    var lawan = [2, 3, 4].map(function (k) {
      var r = rek["k" + k + tingkat];
      return '<button type="button" class="btn" data-aksi="komputer" data-n="' + k + '"><b>' + (k - 1) + ' komputer</b><span>' + KET[k] +
        (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-alat" role="group" aria-label="Tingkat komputer">' +
      '<button type="button" class="btn ghost sm" data-aksi="tingkat" data-t="mudah" aria-pressed="' + (tingkat === "mudah") + '">Mudah</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="tingkat" data-t="sedang" aria-pressed="' + (tingkat === "sedang") + '">Sedang</button></div>' +
      '<div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main online</h2><div class="gm-pilih"><button type="button" class="btn" data-aksi="online"><b>Dari HP masing-masing</b><span>2 sampai 4 orang, boleh beda tempat. Undang teman lewat WhatsApp.</span></button></div>' +
      '<h2>Main bareng di satu HP</h2><div class="gm-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="bareng" data-n="2">Berdua</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="bareng" data-n="3">Bertiga</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="bareng" data-n="4">Berempat</button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulai(mode, n) {
    var jalan = function () { R.gerbang("ludo").then(function (boleh) { if (!boleh) return; G = baru(mode, n, tingkat); pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- gambar ---------- */
  function f(x) { return Math.round(x * 100) / 100; }
  function bintang(cx, cy, r) {
    var d = "", i, a, q;
    for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; q = i % 2 ? r * 0.45 : r; d += (i ? "L" : "M") + f(cx + Math.cos(a) * q) + " " + f(cy + Math.sin(a) * q); }
    return d + "z";
  }
  // Bidak = lampion kecil. Warna DAN bentuk badan berbeda per pemain (bulat, belah ketupat, kotak, segi enam) + nomor pemain.
  var BADAN = [
    '<ellipse class="KLS" cx="20" cy="20.5" rx="14" ry="12.5"/>',
    '<path class="KLS" d="M20 7.5L34.5 20.5L20 33.5L5.5 20.5z"/>',
    '<rect class="KLS" x="7" y="8.5" width="26" height="24" rx="5"/>',
    '<path class="KLS" d="M13 8.5h14l7.5 12L27 32.5H13l-7.5-12z"/>'
  ];
  // Label bidak set lain: bentuk badan pemain itu juga (jadi pemain tetap beda bentuk, bukan hanya beda warna) + nomornya.
  function label(i, x, y) {
    return '<g transform="translate(' + x + " " + y + ') scale(.68) translate(-20 -20.5)">' + BADAN[i].replace("KLS", "lp-label") + '</g><text class="lp-no lp-no2" x="' + x + '" y="' + (y + 5) + '" text-anchor="middle">' + (i + 1) + "</text>";
  }
  // Tiga set digambar sekaligus; yang tampil dipilih kelas ld-set-* di ludo.css, jadi ganti set tidak perlu menggambar ulang.
  function lampIsi(i) {
    return '<g class="ld-g1">' + lampionIsi(i) + '</g><g class="ld-g2"><path class="lp-bayang" d="M9 12h26l-3.500 27H12.500z"/><path class="lp-sedot" d="M22 8l3-7h6"/><path class="lp-badan" d="M6 10h28l-3.500 28h-21z"/><path class="lp-kilap" d="M10.500 15l1.800 17"/><rect class="lp-tutup" x="4" y="6.500" width="32" height="5.500" rx="2.500"/>' + label(i, 20, 24.500) +
      '</g><g class="ld-g3"><path class="lp-bayang" d="M4 15h34v21H4z"/><path class="lp-badan" d="M2 12h36v21H2z"/><circle class="lp-roda" cx="9" cy="34" r="4.500"/><circle class="lp-roda" cx="31" cy="34" r="4.500"/><path class="lp-topi" d="M0 13.500L4.500 3h31L40 13.500z"/><path class="lp-lajur" d="M12 3.800L10 12.700h7L17.500 3.800zM22.500 3.800L23 12.700h7L28 3.800z"/>' + label(i, 20, 23) + "</g>";
  }
  function lampionIsi(i) {
    return '<path class="lp-tali" d="M20 1v4M20 35v4"/><rect class="lp-topi" x="13" y="4.5" width="14" height="4" rx="1.5"/>' +
      '<g transform="translate(1.8 2.1)">' + BADAN[i].replace("KLS", "lp-bayang") + '</g>' + BADAN[i].replace("KLS", "lp-badan") +
      '<rect class="lp-topi" x="14" y="32" width="12" height="3.5" rx="1.5"/>' +
      '<text class="lp-no" x="20" y="26" text-anchor="middle">' + (i + 1) + '</text>';
  }
  function lamp(i) { return '<svg viewBox="0 0 40 40" aria-hidden="true">' + lampIsi(i) + '</svg>'; }
  // Papan: 4 kandang di pojok, lintasan 52 petak, lorong rumah berwarna, rumah di tengah. milik[kursi] = nomor pemain atau -1.
  function gambarPapan(milik) {
    var w = function (k) { return milik[k] < 0 ? " ld-w-kosong" : " ld-w" + milik[k]; }, s = "", k, i, x, y, rc;
    for (k = 0; k < 4; k++) {
      y = SUDUT[k][0]; x = SUDUT[k][1];
      s += '<rect class="ld-kd' + w(k) + '" x="' + (x + 0.12) + '" y="' + (y + 0.12) + '" width="5.76" height="5.76" rx=".7"/><rect class="ld-kd-dlm" x="' + (x + 1) + '" y="' + (y + 1) + '" width="4" height="4" rx=".7"/>';
      if (milik[k] >= 0) for (i = 0; i < 4; i++) s += '<circle class="ld-slot' + w(k) + '" cx="' + (x + 2 + 2 * (i & 1)) + '" cy="' + (y + 2 + 2 * (i >> 1)) + '" r=".62"/>';
    }
    I.LINTAS.forEach(function (p, n) {
      var mulai = n % 13 === 0, am = I.AMAN.indexOf(n) >= 0;
      s += '<rect class="ld-pt' + (mulai ? w(n / 13) : am ? " ld-aman" : "") + '" x="' + p[1] + '" y="' + p[0] + '" width="1" height="1"/>';
      if (am) s += '<path class="ld-bintang" d="' + bintang(p[1] + 0.5, p[0] + 0.53, 0.36) + '"/>';
    });
    for (k = 0; k < 4; k++) for (i = 0; i < 5; i++) { rc = I.LORONG[k][i]; s += '<rect class="ld-pt' + w(k) + '" x="' + rc[1] + '" y="' + rc[0] + '" width="1" height="1"/>'; }
    var SEGI = ["6 6 7.5 7.5 6 9", "6 6 9 6 7.5 7.5", "9 6 9 9 7.5 7.5", "6 9 9 9 7.5 7.5"];
    for (k = 0; k < 4; k++) s += '<polygon class="ld-pt' + w(k) + '" points="' + SEGI[k] + '"/>';
    s += '<circle class="ld-cap" cx="7.5" cy="7.5" r="1.22"/><image href="../../assets/koi/dua-koi.webp" x="6.42" y="6.42" width="2.16" height="2.16"/>'; // rumah = cap dua koi asli
    return '<svg class="ld-gambar" viewBox="0 0 15 15" aria-hidden="true"><rect class="ld-alas" width="15" height="15" rx=".5"/>' + s + '</svg>';
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false; pelaku = -1; pilihan = [];
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var s = G.state, np = s.pemain.length, milik = [-1, -1, -1, -1], token = "", daftar = "", i, b;
    for (i = 0; i < np; i++) {
      milik[s.pemain[i].kursi] = i;
      for (b = 0; b < 4; b++) token += '<div class="ld-bidak ld-p' + i + '" data-p="' + i + '" data-b="' + b + '"><span class="ld-s"><span class="ld-b">' + lamp(i) + '</span></span>' +
        '<button type="button" class="ld-tk" data-aksi="bidak" data-p="' + i + '" data-b="' + b + '" aria-disabled="true" tabindex="-1"></button></div>';
      daftar += '<li data-p="' + i + '"><span class="ld-b ld-p' + i + '" aria-hidden="true">' + lamp(i) + '</span><b></b><span class="ld-di"></span>' + (jauh() ? '<span class="ld-sg"></span>' : '') + '</li>';
    }
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="ld-meja">' +
      '<p class="ld-status" id="ld-status"></p>' +
      '<section class="card gm-hasil" id="ld-hasil" hidden></section>' +
      '<div class="ld-papan" id="ld-papan">' + gambarPapan(milik) + token + '</div>' +
      '<div class="ld-sisi" id="ld-sisi">' + (jauh() ? '<p class="ld-kabar" id="ld-kabar" role="status" hidden></p>' : "") +
      '<ul class="ld-pemain" id="ld-pemain" aria-label="Pemain">' + daftar + '</ul>' +
      '<button type="button" class="ld-lempar" id="ld-lempar" data-aksi="lempar"><span class="ld-dadu" id="ld-dadu" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
      '<span class="ld-ltxt"><b>Lempar dadu</b><span id="ld-angka">Belum dilempar</span></span></button>' +
      '<p class="ld-pesan small" id="ld-pesan"></p>' +
      (jauh() ? '<div class="ld-reaksi" id="ld-reaksi" role="group" aria-label="Kirim reaksi">' + REAKSI.map(function (t, k) { return '<button type="button" class="btn ghost sm" data-aksi="reaksi" data-n="' + k + '">' + t + '</button>'; }).join("") + '</div>' : "") +
      '<div class="gm-alat' + (jauh() ? " ld-tiga" : "") + '" id="ld-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="cepat" aria-pressed="' + cepat + '">Cepat</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      (jauh() ? '<button type="button" class="btn ghost sm" data-aksi="keluar">Keluar</button>' : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + '</div></div></div>';
    elStatus = document.getElementById("ld-status"); elPesan = document.getElementById("ld-pesan"); elDadu = document.getElementById("ld-dadu");
    elAngka = document.getElementById("ld-angka"); elLempar = document.getElementById("ld-lempar"); elPemain = document.getElementById("ld-pemain");
    bidak = [];
    for (i = 0; i < np; i++) bidak.push([].slice.call(app.querySelectorAll('.ld-bidak[data-p="' + i + '"]')));
    elPemain.querySelectorAll("li").forEach(function (li, k) { li.querySelector("b").textContent = nama(k); });
    pos = s.pemain.map(function (p) { return p.bidak.slice(); });
    muka(s.dadu || 1); if (s.dadu != null) elAngka.textContent = nama(s.giliran) + " dapat " + s.dadu;
    letak(0);
    R.catat("ludo");
    if (jauh()) segarJauh();
    giliran();
  }
  // Taruh semua bidak sesuai pos[][]. Bidak (pi, bi) bergerak selama ms; yang lain merapat cepat.
  // Sepetak berdua atau lebih: dikecilkan dan digeser supaya semua terlihat. Bidak yang sedang meloncat tidak ikut dihitung.
  function letak(ms, pi, bi) {
    var OX = [-24, 24, -24, 24], OY = [-22, -22, 24, 24], isi = {}, di = [];
    pos.forEach(function (arr, i) {
      var k = G.state.pemain[i].kursi;
      arr.forEach(function (p, b) {
        var rc = p < 0 ? [SUDUT[k][0] + 1.5 + 2 * (b >> 1), SUDUT[k][1] + 1.5 + 2 * (b & 1)] : I.letak(k, p);
        var kunci = rc[0] + "," + rc[1], gerak = i === pi && b === bi;
        if (!gerak) (isi[kunci] = isi[kunci] || []).push(i * 4 + b);
        di.push({ i: i, b: b, rc: rc, kunci: kunci, gerak: gerak });
      });
    });
    di.forEach(function (x) {
      var e = bidak[x.i][x.b], teman = isi[x.kunci] || [], n = x.gerak ? 1 : teman.length, urut = teman.indexOf(x.i * 4 + x.b), st = e.style, dalam = e.firstChild.style;
      st.setProperty("--r", x.rc[0]); st.setProperty("--c", x.rc[1]);
      st.setProperty("--d", (pi == null || x.gerak || e.classList.contains("ld-pulang") ? ms || 0 : 0) + "ms");
      dalam.setProperty("--ox", n > 1 ? OX[urut % 4] + "%" : "0%"); dalam.setProperty("--oy", n > 1 ? OY[urut % 4] + "%" : "0%");
      dalam.setProperty("--s", n > 1 ? 0.78 : 1.22);
    });
  }
  function muka(n) { elDadu.dataset.n = n; elDadu.querySelectorAll("i").forEach(function (e, k) { e.classList.toggle("on", MUKA[n].indexOf(k) >= 0); }); }
  function status(teks) {
    var s = G.state, aktif = pelaku >= 0 ? pelaku : s.selesai ? -1 : s.giliran;
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li, i) {
      var rumah = pos[i].filter(function (p) { return p === I.RUMAH; }).length, kandang = pos[i].filter(function (p) { return p < 0; }).length;
      li.classList.toggle("ld-aktif", i === aktif); if (i === aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      li.querySelector(".ld-di").textContent = jauh() ? "Rumah " + rumah + "/4" : rumah + " di rumah, " + kandang + " di kandang";
    });
    if (jauh()) hitungMundur();
    var boleh = !sibuk && !s.selesai && s.dadu == null && !komputer(s.giliran) && !(jauh() && G.kirim === G.n);
    elLempar.setAttribute("aria-disabled", boleh ? "false" : "true"); elLempar.classList.toggle("ld-boleh", boleh);
    bidak.forEach(function (arr, i) {
      arr.forEach(function (e, b) {
        var bisa = !sibuk && i === s.giliran && pilihan.indexOf(b) >= 0, t = e.lastChild;
        e.classList.toggle("ld-bisa", bisa);
        t.setAttribute("aria-disabled", bisa ? "false" : "true"); t.tabIndex = bisa ? 0 : -1;
        t.setAttribute("aria-label", "Bidak " + (b + 1) + " " + nama(i) + " (" + WARNA[i] + "), " + tempat(pos[i][b]) + (bisa ? ". Ketuk untuk jalan." : ""));
      });
    });
  }

  /* ---------- animasi ---------- */
  // Hiasan sekali pakai di atas papan. Tidak ditunggu, jadi tidak menahan ketukan. Mode ringan dan "kurangi gerakan": dilewati, artinya tetap ada di teks status.
  function hiasan(wadah, tag, kelas, r, c, isi, tunda) {
    if (diam() || R.ringan()) return;
    var e = R.el(tag, kelas); e.setAttribute("aria-hidden", "true"); e.style.cssText = "--r:" + r + ";--c:" + c + ";--w:" + (tunda || 0) + "ms"; e.innerHTML = isi; wadah.append(e);
    setTimeout(function () { e.remove(); }, (tunda || 0) + 800);
  }
  function letus(kelas, r, c, n, tunda, wadah) {
    for (var h = "<b></b>", i = 0; i < n; i++) h += '<s style="--a:' + Math.round(i * 360 / n) + 'deg"></s>';
    hiasan(wadah || document.getElementById("ld-papan"), "i", "ld-letus " + kelas, r, c, h, tunda);
  }
  function seru(p, teks, r, c) { hiasan(document.getElementById("ld-papan"), "b", "ld-seru ld-p" + p, Math.max(0, Math.min(13, r)), Math.max(0, Math.min(9, c)), teks); }
  function rayaEnam(p) {
    var k = G.state.pemain[p].kursi;
    letus("ld-sinar", 0, 0, 10, 0, elLempar); seru(p, "Enam!", SUDUT[k][0] + 2, SUDUT[k][1]);
    if (!diam() && !R.ringan() && elDadu.animate) elDadu.animate([{ transform: "none" }, { transform: "translateY(-10px) rotate(-10deg) scale(1.18)", offset: .35 }, { transform: "translateY(0) rotate(5deg) scale(.95)", offset: .7 }, { transform: "none" }], { duration: 480, easing: "ease-out" });
  }
  function animDadu(d, tanda) {
    if (diam()) { muka(d); return Promise.resolve(); }
    var lama = kilat() ? 200 : 600, t0 = Date.now(); R.Bunyi.dadu(lama);
    if (!R.ringan() && elDadu.animate) elDadu.animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(210deg) scale(1.2)" }, { transform: "rotate(360deg) scale(1)" }], { duration: lama, easing: "cubic-bezier(.16,1,.3,1)" });
    return new Promise(function (ok) {
      (function putar() {
        if (tanda !== sesi) return ok();
        if (Date.now() - t0 >= lama) { muka(d); R.Bunyi.tik(); if (d === 6) rayaEnam(pelaku); return ok(); }
        muka(1 + Math.floor(Math.random() * 6)); // hanya kedipan muka dadu; hasil aslinya dari I.daduAcak (crypto)
        setTimeout(putar, 70);
      })();
    });
  }
  // Bidak meloncat petak demi petak; bidak lawan yang dimakan terlempar pulang ke kandang.
  function animGerak(ev, tanda) {
    var p = ev.pemain, b = ev.bidak, e = bidak[p][b], dalam = e.querySelector(".ld-b");
    function pulang(L) {
      ev.makan.forEach(function (m) { pos[m.pemain][m.bidak] = I.KANDANG; if (L) bidak[m.pemain][m.bidak].classList.add("ld-pulang"); });
    }
    if (diam()) { pos[p][b] = ev.ke; pulang(0); letak(0); return Promise.resolve(); }
    var d = kilat() ? 60 : 170, n = 0;
    e.classList.add("ld-jalan");
    function loncat() {
      if (tanda !== sesi) return;
      if (n >= ev.jalur.length) return makan();
      pos[p][b] = ev.jalur[n]; letak(d, p, b); R.Bunyi.taruh(n); n++;
      if (!R.ringan() && dalam.animate) dalam.animate([{ transform: "translateY(0) rotate(0)" }, { transform: "translateY(-38%) rotate(-9deg) scale(1.1)" }, { transform: "translateY(0) rotate(0)" }], { duration: d + 20, easing: "ease-out" });
      return tunggu(d + 30).then(loncat);
    }
    function makan() {
      e.classList.remove("ld-jalan");
      if (ev.rumah) { R.Bunyi.bagus(); letus("ld-besar ld-p" + p, 7, 7, 14); seru(p, "Sampai rumah!", 4.5, 4.5); }
      if (!ev.makan.length) { letak(140); return; }
      var L = kilat() ? 240 : 640;
      R.Bunyi.salah(); status("Kena! Bidak " + (nama(ev.makan[0].pemain) === "Kamu" ? "kamu" : nama(ev.makan[0].pemain)) + " pulang ke kandang.");
      var kena = I.letak(G.state.pemain[p].kursi, ev.ke), m0 = ev.makan[0], kd = SUDUT[G.state.pemain[m0.pemain].kursi];
      letus("ld-p" + m0.pemain, kena[0], kena[1], 9); seru(m0.pemain, "Pulang!", kena[0] - 2.2, kena[1] - 2.5); letus("ld-p" + m0.pemain, kd[0] + 2.5, kd[1] + 2.5, 6, L * .85);
      pulang(L);
      letak(L, -1, -1);   // hanya bidak bertanda ld-pulang yang bergerak pelan
      return tunggu(L + 60).then(function () { if (tanda !== sesi) return; ev.makan.forEach(function (m) { bidak[m.pemain][m.bidak].classList.remove("ld-pulang"); }); letak(140); });
    }
    return loncat();
  }

  /* ---------- alur main ---------- */
  // Dipanggil tiap kali papan siap: menunggu lemparan, atau (dadu sudah dilempar) menunggu pilihan bidak.
  function giliran() {
    var s = G.state, i = s.giliran;
    sibuk = false; pelaku = -1; pilihan = [];
    if (jauh()) {
      if (putarJauh()) return;
      s = G.state; i = -1;
      if (s.giliran === G.aku && s.enam === 0 && s.dadu == null && G.kabari !== G.n) { G.kabari = G.n; R.Bunyi.bagus(); R.umumkan(teksGiliran()); }
    }
    if (s.dadu != null) return tungguPilih();
    status();
    if (i >= 0 && komputer(i)) { sibuk = true; status(); nanti(kilat() ? 280 : 700, function () { sibuk = false; lempar(true); }); }
  }
  function lempar(dariKomputer, angka) { // angka: sudah diacak tuan rumah (main online)
    if (sibuk || !G || G.state.selesai || G.state.dadu != null) return;
    var p = G.state.giliran, tanda = sesi;
    if (komputer(p) && !dariKomputer) { R.Bunyi.salah(); return; }
    if (jauh() && !angka) { if (G.kirim !== G.n) kirimNiat("lempar", "Dadu berputar…"); return; }
    var d = angka || I.daduAcak(), ev = I.lempar(G.state, d);
    G.state = ev.s; sibuk = true; pelaku = p; simpan();   // disimpan dulu: menutup aplikasi di tengah gerak tidak mengulang lemparan
    status(nama(p) === "Kamu" ? "Dadu berputar…" : nama(p) + " melempar…");
    animDadu(d, tanda).then(function () {
      if (tanda !== sesi) return;
      elAngka.textContent = nama(p) + " dapat " + d;
      if (ev.sah.length) return tungguPilih();
      if (ev.hangus) { pesan = nama(p) + " dapat 6 tiga kali berturut-turut. Lemparan ketiga hangus."; R.Bunyi.salah(); }
      else pesan = nama(p) + " dapat " + d + ". Tidak ada bidak yang bisa jalan. " + (ev.lagi ? "Dapat 6, lempar lagi." : "Giliran lewat.");
      status(ev.hangus ? "Lemparan hangus" : "Tidak ada bidak yang bisa jalan"); R.umumkan(pesan);
      nanti(kilat() ? 320 : 900, giliran);
    });
  }
  function tungguPilih() {
    var s = G.state, i = s.giliran, sah = I.langkahSah(s, i, s.dadu), beda = {};
    sah.forEach(function (b) { beda[s.pemain[i].bidak[b]] = 1; });
    pelaku = -1;
    if (jauh()) {
      if (putarJauh()) return;
      if (komputer(i)) { sibuk = false; status(); return; }
    }
    if (komputer(i)) { sibuk = true; status(); nanti(kilat() ? 160 : 480, function () { jalan(I.pilih(G.state, G.tingkat), true); }); return; }
    // hanya satu pilihan (atau semua pilihan sama saja): jalan sendiri setelah jeda pendek
    if (Object.keys(beda).length === 1) { sibuk = true; status(nama(i) + " dapat " + s.dadu); nanti(kilat() ? 160 : 480, function () { if (jauh()) kirimNiat(10 + sah[0]); else jalan(sah[0], true); }); return; }
    sibuk = false; pilihan = sah; status(); R.umumkan(nama(i) + " dapat " + s.dadu + ". Pilih bidak yang menyala.");
  }
  function jalan(b, otomatis) {
    if (!G || G.state.selesai || G.state.dadu == null || (sibuk && !otomatis)) return;
    if (!otomatis && pilihan.indexOf(b) < 0) { R.Bunyi.salah(); return; }
    var tanda = sesi, ev = I.jalan(G.state, b);
    G.state = ev.s; sibuk = true; pelaku = ev.pemain; pilihan = [];
    if (ev.s.selesai) hapusSimpan(); else simpan();
    status(nama(ev.pemain) + " dapat " + ev.dadu);
    animGerak(ev, tanda).then(function () {
      if (tanda !== sesi) return;
      pos = G.state.pemain.map(function (x) { return x.bidak.slice(); }); letak(140);
      pesan = kalimat(ev); pelaku = -1;
      if (G.state.selesai) { sibuk = false; status(); return selesai(); }
      R.umumkan(pesan);
      if (ev.makan.length) nanti(kilat() ? 120 : 300, giliran); else giliran();
    });
  }
  // Ketukan di papan dipilihkan ke bidak menyala yang paling dekat dengan jari (petaknya kecil, tombol 44 px saling menimpa).
  function dekat(e, tombol) {
    if (!e.clientX && !e.clientY) return +tombol.dataset.b;   // papan ketik / pembaca layar
    var top = +tombol.dataset.b, jt = Infinity, p = G.state.giliran;
    pilihan.forEach(function (b) {
      var r = bidak[p][b].getBoundingClientRect(), j = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
      if (j < jt) { jt = j; top = b; }
    });
    return top;
  }
  function selesai() {
    if (jauh()) segarJauh();
    var w = G.state.pemenang, kotak = document.getElementById("ld-hasil"), urut = I.peringkat(G.state);
    var judul = nama(w) + " menang", manusia = !komputer(w);
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", (manusia ? "Empat bidak sampai di rumah, selesai" : jauh() ? "Permainan seru, selesai" : "Hampir. Selesai") + " dalam " + G.state.lemparan + " lemparan." + (manusia || jauh() ? "" : " Coba sekali lagi?")));
    var ol = R.el("ol", "ld-urut");
    urut.forEach(function (i, k) { ol.append(R.el("li", k === 0 ? "ld-juara" : "", nama(i) + " · " + I.diRumah(G.state, i) + " bidak di rumah")); });
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(ol);
    if (jauh()) {
      ganti.textContent = "Keluar"; ganti.dataset.aksi = "keluar";
      if (!D.lihat().tuan) { lagi.hidden = true; kotak.append(R.el("p", "small", "Tunggu sebentar kalau mau main lagi. Tuan rumah yang membuka putaran berikutnya.")); }
    }
    kotak.append(lagi, ganti);
    kotak.hidden = false; document.getElementById("ld-alat").hidden = true; elLempar.hidden = true; elStatus.hidden = true; pesan = ""; elPesan.textContent = "";
    hapusSimpan();
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, kunci = "k" + G.state.pemain.length + G.tingkat, r = rek[kunci] || { main: 0, menang: 0 };
      r.main++; if (w === 0) r.menang++; rek[kunci] = r; R.simpan(K_REKOR, rek);
    }
    R.umumkan(judul + ". " + urut.map(function (i, k) { return (k + 1) + ". " + nama(i); }).join(", ") + ".");
    if (manusia) R.rayakan(kotak); else R.Bunyi.kalah(); if (manusia && G.mode === "komputer") R.juara("ludo", G.tingkat, kotak);
    (lagi.hidden ? ganti : lagi).focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
  }

  /* ---------- main online: 2 sampai 4 HP lewat ../game-bersama/daring-ramai.js ----------
     HP tuan rumah jadi wasit dan mengacak dadu. Layar hanya memutar daftar langkah resmi satu per satu dengan gerak yang sama
     seperti main biasa; ketukan pemain dikirim sebagai niat dan baru jalan sesudah disahkan. Tidak memakai jatah, tidak mengirim skor. */
  function tutupRuang() { noRuang++; clearInterval(jamJauh); jamJauh = null; if (D) { D.tutup(); D = null; } if (kunciLayar) { kunciLayar.release().catch(function () {}); kunciLayar = null; } }
  // layar tetap menyala selama di ruang: HP yang terkunci sendiri dianggap pergi
  function jagaLayar() {
    var t = noRuang; if (!navigator.wakeLock || document.hidden || !D) return;
    navigator.wakeLock.request("screen").then(function (k) { if (t === noRuang) kunciLayar = k; else k.release(); }).catch(function () {});
  }
  function alamat(kode) {
    var u = location.pathname + (kode ? "?ruang=" + kode : "") + "#main";
    try { if (location.hash === "#main") history.replaceState({ ruang: 1 }, "", u); else history.pushState({ ruang: 1 }, "", u); } catch (e) { location.hash = "main"; }
  }
  function layarRuang(isi, kode) {
    view = "ruang"; sesi++; sibuk = false; alamat(kode);
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi ld-ruang">' + isi + '</section>';
  }
  function pilihRuang() {
    tutupRuang(); G = null;
    layarRuang('<h2>Main online</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Bisa untuk 2 sampai 4 orang.</p>' +
      '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="buat"><b>Buat ruang</b><span>Kamu jadi tuan rumah dan dapat kode untuk dikirim.</span></button></div>' +
      '<form class="ld-isian" id="ld-masuk" novalidate><label for="ld-kode">Kode dari teman</label>' +
      '<input id="ld-kode" name="kode" class="txt ld-kode" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="ld-kode-ket">' +
      '<button type="submit" class="btn">Masuk</button><p class="small" id="ld-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
  }
  function gagalRuang(teks) {
    tutupRuang(); G = null;
    layarRuang('<h2>Main online</h2><p id="ld-gagal"></p><button type="button" class="btn gold" data-aksi="online">Buat ruang atau masuk kode lain</button><button type="button" class="btn ghost sm" data-aksi="lobi">Kembali</button>');
    document.getElementById("ld-gagal").textContent = teks; R.umumkan(teks);
  }
  function masukRuang(kode, tuan) {
    tutupRuang(); G = null; kodeRuang = kode; var tanda = noRuang;
    if (!RM) return gagalRuang(TOLAK["tidak-bisa"]);
    D = RM.ruang({ game: "ludo", kode: kode, tuan: tuan, nama: R.muat(K_NAMA), aturan: I.daring, jumlahReaksi: REAKSI.length, ubah: function (apa, data) { if (tanda === noRuang) kabarRuang(apa, data); } });
    layarLobi(); jagaLayar();
    jamJauh = setInterval(function () { if (view === "main") hitungMundur(); else segarLobi(); }, 500);
  }
  var TOLAK = { penuh: "Ruang ini sudah berisi 4 orang. Kamu bisa membuat ruang sendiri.", mulai: "Permainan di ruang ini sudah mulai. Minta tuan rumah mengajakmu di putaran berikutnya.",
    bubar: "Tuan rumah keluar, jadi ruangnya ditutup. Tidak ada yang kalah.", "tidak-bisa": "Main online belum bisa dibuka di HP ini. Coba lagi nanti." };
  function kabarRuang(apa, data) {
    if (apa === "tolak" || apa === "bubar" || apa === "tidak-bisa") return gagalRuang(TOLAK[apa === "tolak" ? data : apa]);
    if (apa === "mulai") {
      var L = D.lihat(); G = { mode: "jauh", tingkat: "sedang", state: I.daring.mulai(L.kursi.length), aku: L.aku, p: L.p, n: 0, kirim: -1 };
      pesan = ""; bukaMain(); R.umumkan("Permainan mulai. " + teksGiliran()); return;
    }
    if (apa === "lobi" && view === "main") { G = null; return layarLobi(); } // tuan rumah membuka putaran berikutnya
    if (view !== "main") return segarLobi();
    if (apa === "langkah") { if (!sibuk) giliran(); }
    else if (apa === "reaksi") gelembung(data.kursi, data.r);
    else segarJauh();
  }

  /* lobi ruang */
  function layarLobi() {
    layarRuang('<h2 id="ld-ruang-judul"></h2><p class="ld-kode-besar" id="ld-kode-besar"></p>' +
      '<div class="gm-alat"><button type="button" class="btn sm" data-aksi="bagikan">Ajak teman</button><button type="button" class="btn ghost sm" data-aksi="salin">Salin kode</button></div>' +
      '<ul class="ld-kursi" id="ld-kursi" aria-label="Pemain di ruang ini"></ul>' +
      '<form class="ld-isian" id="ld-ganti-nama" novalidate><label for="ld-nama">Nama panggilanmu</label><input id="ld-nama" name="nama" class="ld-nama" maxlength="12" autocomplete="off" spellcheck="false"><button type="submit" class="btn">Simpan</button></form>' +
      '<div id="ld-tuan" class="ld-tuan" hidden><button type="button" class="btn ghost sm ld-isi" data-aksi="isi">Isi kursi kosong dengan komputer</button><button type="button" class="btn gold" data-aksi="mulai-ruang" id="ld-mulai">Mulai</button></div>' +
      '<div id="ld-tunggu" hidden>' + (window.Gerak ? window.Gerak.pemuat("Menunggu tuan rumah menekan Mulai…", true) : "Menunggu tuan rumah menekan Mulai…") + '</div>' +
      '<p class="small" id="ld-ruang-status" role="status"></p><button type="button" class="btn ghost sm" data-aksi="keluar">Keluar dari ruang</button>', kodeRuang);
    var k = document.getElementById("ld-kode-besar"); k.textContent = kodeRuang; k.setAttribute("aria-label", "Kode ruang " + kodeRuang.split("").join(" "));
    segarLobi();
  }
  function tulis(id, teks) { var e = document.getElementById(id); if (e && e.textContent !== teks) e.textContent = teks; }
  var SINYAL = ["Sinyal bagus", "Sinyal lemah", "Sedang pergi"];
  function tandaSinyal(h) { return '<svg class="ld-sinyal ld-h' + h + '" viewBox="0 0 18 14" aria-hidden="true"><rect x="1" y="9" width="4" height="4" rx="1"/><rect x="7" y="5" width="4" height="8" rx="1"/><rect x="13" y="1" width="4" height="12" rx="1"/></svg>'; } // h = 0, 1, 2 dari kode
  function ketKursi(k, aku, h) { var t = [aku ? "kamu" : "", k === 0 ? "tuan rumah" : "", WARNA[k], h ? SINYAL[h].toLowerCase() : ""].filter(Boolean).join(", "); return t.charAt(0).toUpperCase() + t.slice(1); }
  function segarLobi() {
    var ul = document.getElementById("ld-kursi"); if (!ul || !D || view !== "ruang") return;
    var L = D.lihat(), isi = R.muat(K_ISI) === 1, n = L.kursi.length, k, li, e, cap = JSON.stringify([L.kursi, L.aku, isi]);
    if (ul.dataset.cap !== cap) {
      if (ul.dataset.n && n > +ul.dataset.n) R.Bunyi.bagus();
      ul.dataset.cap = cap; ul.dataset.n = n; ul.textContent = "";
      for (k = 0; k < 4; k++) {
        li = R.el("li", k < n ? "" : "ld-kosong"); e = R.el("span", "ld-b ld-p" + k); e.innerHTML = lamp(k); li.append(e);
        if (k < n) {
          li.append(R.el("b", "", namaKursi(L.kursi[k], k)), R.el("span", "ld-di", ketKursi(k, k === L.aku, L.kursi[k].hadir)));
          e = R.el("span", "ld-sg"); e.innerHTML = tandaSinyal(L.kursi[k].hadir); li.append(e);
        } else li.append(R.el("b", "", L.tuan && isi && n > 1 ? "Komputer" : "Kursi kosong"), R.el("span", "ld-di", WARNA[k]));
        ul.append(li);
      }
    }
    var masuk = L.aku >= 0, nm = document.getElementById("ld-nama"), m = document.getElementById("ld-mulai");
    tulis("ld-ruang-judul", L.tuan ? "Ruang kamu" : "Ruang temanmu");
    if (!nm.dataset.isi && masuk) { nm.dataset.isi = 1; nm.value = L.kursi[L.aku].nama; nm.placeholder = "Pemain " + (L.aku + 1); }
    document.getElementById("ld-tuan").hidden = !L.tuan; document.getElementById("ld-tunggu").hidden = L.tuan || !masuk;
    app.querySelector('[data-aksi="isi"]').setAttribute("aria-pressed", isi);
    m.setAttribute("aria-disabled", n > 1 ? "false" : "true");
    tulis("ld-ruang-status", !L.nyala && L.lama > 3000 ? "Belum tersambung. Sedang dicoba lagi." :
      L.tuan ? (n > 1 ? n + " orang sudah masuk. Tekan Mulai kalau semua siap." : "Kirim kodenya dulu. Permainan bisa mulai kalau ada 2 orang.") :
      masuk ? KABAR_TUAN[L.hadirTuan] : L.lama > 12000 ? "Tuan rumah belum menjawab. Pastikan kodenya benar dan dia masih membuka ruangnya." : "Mencari ruang temanmu.");
  }
  function bagikan() {
    var teks = "Ayo main Ludo Karavan bareng aku. Kode ruangnya " + kodeRuang + ".", url = location.origin + location.pathname + "?ruang=" + kodeRuang;
    if (navigator.share) navigator.share({ title: JUDUL, text: teks, url: url }).catch(function () {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(teks + " " + url), "_blank", "noopener");
  }
  function salin(b) {
    var jadi = function (ok) { b.textContent = ok ? "Tersalin" : "Ketik saja kodenya"; R.umumkan(ok ? "Kode tersalin." : "Belum bisa menyalin. Ketik saja kodenya: " + kodeRuang); };
    try { navigator.clipboard.writeText(kodeRuang).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
  }
  function keluarRuang() { var r = D; D = null; tutupRuang(); if (r) r.keluar(); history.back(); }

  /* papan online */
  var KABAR_TUAN = ["", "Sinyal tuan rumah lemah. Tunggu sebentar.", "Tuan rumah sedang terputus. Permainan menunggu dia kembali, bidak kalian tetap di tempatnya."];
  function kirimNiat(x, teks) {
    sibuk = false; pilihan = [];
    if (G.n < D.lihat().langkah.length) return giliran(); // waktunya habis duluan: langkah otomatis sudah datang
    G.kirim = G.n; status(teks); D.niat(x);
  }
  // Putar langkah resmi berikutnya. Tertinggal jauh (baru masuk lagi, HP sempat tertidur) = langsung ke posisi terakhir.
  function putarJauh() {
    var L = D.lihat(), sisa = L.langkah.length - G.n, l;
    if (sisa <= 0) return false;
    if (sisa > 5 || document.hidden) {
      G.n = L.langkah.length; G.state = L.state; pos = G.state.pemain.map(function (x) { return x.bidak.slice(); }); letak(140); pesan = "";
      if (G.state.dadu != null) { muka(G.state.dadu); elAngka.textContent = nama(G.state.giliran) + " dapat " + G.state.dadu; }
      if (G.state.selesai) { status(); selesai(); return true; }
      return false;
    }
    l = L.langkah[G.n++];
    if (l < 10) lempar(true, l); else jalan(l - 10, true);
    return true;
  }
  function segarJauh() {
    if (!jauh() || !D || view !== "main") return;
    var L = D.lihat(), kb = document.getElementById("ld-kabar"), teks = !L.nyala ? "Sinyalmu terputus. Sedang menyambung lagi." : KABAR_TUAN[L.tuan ? 0 : L.hadirTuan];
    if (G.state.selesai) teks = "";
    kb.hidden = !teks; if (kb.textContent !== teks) kb.textContent = teks;
    elPemain.querySelectorAll("li").forEach(function (li, i) {
      var k = L.kursi[i], sg = li.querySelector(".ld-sg"); if (!k || sg.dataset.h === String(k.hadir)) return;
      if (sg.dataset.h && !k.komputer && (i > 0 || L.tuan)) { /* tuan rumah punya kabar sendiri di atas */ pesan = nama(i) + (k.hadir === 2 ? " sedang pergi. Bidaknya dijalankan komputer dulu." : k.hadir === 0 ? " kembali." : " sinyalnya lemah."); elPesan.textContent = pesan; if (k.hadir !== 1) R.umumkan(pesan); }
      sg.dataset.h = k.hadir; sg.innerHTML = k.komputer ? "" : tandaSinyal(k.hadir); if (!k.komputer) { sg.setAttribute("role", "img"); sg.setAttribute("aria-label", SINYAL[k.hadir]); }
    });
    hitungMundur();
  }
  function hitungMundur() {
    if (!jauh() || !D || view !== "main") return;
    var L = D.lihat(), i = G.state.giliran, k = L.kursi[i], jalan = !G.state.selesai && pelaku < 0 && L.hadirTuan === 0 && L.nyala && k && !k.komputer && k.hadir < 2 && G.n === L.langkah.length, dtk = Math.min(30, Math.ceil(L.sisa / 1000));
    elPemain.querySelectorAll("li").forEach(function (li, j) {
      var ya = jalan && j === i; li.classList.toggle("ld-hitung", ya); li.classList.toggle("ld-buru", ya && dtk <= 10);
      li.style.setProperty("--sisa", ya ? dtk / 30 : 0); if (ya) li.dataset.dtk = dtk; else delete li.dataset.dtk;
    });
  }
  // reaksi: balon di kandang pemain yang mengirim
  function gelembung(i, r) {
    var papan = document.getElementById("ld-papan"), pl = G && G.state.pemain[i]; if (!papan || !pl || !REAKSI[r]) return;
    var lama = papan.querySelector('.ld-balon[data-p="' + i + '"]'), b = R.el("div", "ld-balon ld-p" + i, REAKSI[r]); if (lama) lama.remove();
    b.dataset.p = i; b.style.setProperty("--r", SUDUT[pl.kursi][0]); b.style.setProperty("--c", SUDUT[pl.kursi][1]); b.setAttribute("aria-hidden", "true"); papan.append(b); R.Bunyi.taruh(6);
    if (i !== G.aku) R.umumkan(nama(i) + ": " + REAKSI[r]);
    setTimeout(function () { b.remove(); }, 2400);
  }
  function kirimReaksi(n) {
    if (!D || !D.reaksi(n)) return; gelembung(G.aku, n);
    var kotak = document.getElementById("ld-reaksi"), semua = kotak.querySelectorAll("button"); semua.forEach(function (x) { x.setAttribute("aria-disabled", "true"); });
    setTimeout(function () { semua.forEach(function (x) { x.removeAttribute("aria-disabled"); }); }, 3000);
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(isi) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + isi + '</svg>'; }
  function kotak(x, y, kelas) { return '<rect class="tu-k ' + (kelas || "") + '" x="' + x + '" y="' + y + '" width="40" height="40"/>'; }
  function koin(i, x, y) { return '<g class="ld-p' + i + '" transform="translate(' + (x - 19) + ' ' + (y - 20) + ') scale(.95)">' + lampIsi(i) + '</g>'; }
  function dadu6(x, y) {
    var s = '<rect class="tu-d" x="' + x + '" y="' + y + '" width="56" height="56" rx="12"/>';
    [16, 40].forEach(function (dx) { [14, 28, 42].forEach(function (dy) { s += '<circle class="tu-dt" cx="' + (x + dx) + '" cy="' + (y + dy) + '" r="4.5"/>'; }); });
    return s;
  }
  var PANAH = '<defs><marker id="tu-pk" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="tu-pk"/></marker></defs>';
  var TUTOR = [
    { judul: "Angka 6 membuka kandang", teks: "Tiap pemain punya 4 bidak di kandang. Bidak baru boleh keluar kalau dadu menunjukkan 6. Dapat 6, kamu melempar sekali lagi. Angka 6 yang ketiga berturut-turut hangus.",
      gambar: mini(PANAH + '<rect class="tu-kd" x="24" y="38" width="104" height="104" rx="14"/><rect class="tu-k" x="42" y="56" width="68" height="68" rx="10"/>' + koin(0, 60, 74) + koin(0, 92, 74) + koin(0, 60, 106) +
        kotak(150, 110, "tu-w0") + kotak(190, 110) + kotak(230, 110) + '<path class="tu-bt" d="' + bintang(170, 131, 12) + '"/>' + koin(0, 170, 128) + dadu6(214, 24) +
        '<path class="tu-p" d="M98 100C120 76 150 80 164 100" marker-end="url(#tu-pk)"/>') },
    { judul: "Mendarat di lawan, lawan pulang", teks: "Kalau bidakmu berhenti di petak yang ada bidak lawan, bidak lawan pulang ke kandang. Di petak mulai dan petak berbintang, semua bidak aman.",
      gambar: mini(PANAH + kotak(40, 100) + kotak(80, 100) + kotak(120, 100) + kotak(160, 100) + kotak(200, 100, "tu-aman") + kotak(240, 100) + '<path class="tu-bt" d="' + bintang(220, 121, 12) + '"/>' +
        koin(0, 60, 118) + koin(1, 180, 118) + koin(2, 220, 118) +
        '<path class="tu-p" d="M62 90C90 56 150 56 176 88" marker-end="url(#tu-pk)"/><path class="tu-p tu-p2" d="M186 92C210 60 250 40 290 30" marker-end="url(#tu-pk)"/>') },
    { judul: "Bawa empat bidak ke rumah", teks: "Bidak berjalan satu putaran, lalu masuk lorong warnanya sendiri. Masuk rumah harus dengan angka yang pas. Yang pertama memasukkan 4 bidak, menang.",
      gambar: mini(PANAH + kotak(30, 70) + kotak(70, 70, "tu-w0") + kotak(110, 70, "tu-w0") + kotak(150, 70, "tu-w0") + kotak(190, 70, "tu-w0") +
        '<path class="tu-k tu-w0" d="M230 50v80l50-40z"/>' + koin(0, 130, 88) +
        '<path class="tu-p" d="M134 62C170 28 230 34 248 74" marker-end="url(#tu-pk)"/><text class="tu-t" x="190" y="150" text-anchor="middle">Perlu angka 3</text>') }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, n = +b.dataset.n;
    if (a === "lempar") lempar();
    else if (a === "bidak") { if (pilihan.length && !sibuk) { if (jauh()) kirimNiat(10 + dekat(e, b)); else jalan(dekat(e, b)); } }
    else if (a === "komputer" || a === "bareng") { if (n >= 2 && n <= 4) mulai(a, n); }
    else if (a === "tingkat") { tingkat = b.dataset.t === "sedang" ? "sedang" : "mudah"; R.simpan(K_TINGKAT, tingkat); R.Bunyi.tik(); lobi(); var t = app.querySelector('[data-aksi="tingkat"][aria-pressed="true"]'); if (t) t.focus(); }
    else if (a === "lanjut") { var s = muatSimpan(); if (s) { G = { mode: s.mode, tingkat: s.tingkat, state: s.state }; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "cepat") { cepat = !cepat; R.simpan(K_CEPAT, cepat ? 1 : 0); b.setAttribute("aria-pressed", cepat); R.Bunyi.tik(); }
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua bidak kembali ke kandang.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("ludo").then(function (boleh) { if (!boleh) return; G = baru(G.mode, G.state.pemain.length, G.tingkat); pesan = ""; simpan(); bukaMain(); }); });
    else if (a === "online") pilihRuang();
    else if (a === "buat") masukRuang(RM ? RM.kode() : "", true);
    else if (a === "balik-ruang") masukRuang(RM.rapikan(b.dataset.kode), false); // peran (tuan atau tamu) dibaca dari catatan ruang
    else if (a === "bagikan") bagikan();
    else if (a === "salin") salin(b);
    else if (a === "isi") { R.simpan(K_ISI, R.muat(K_ISI) === 1 ? 0 : 1); R.Bunyi.tik(); segarLobi(); }
    else if (a === "mulai-ruang") { if (!D || !D.mulai(R.muat(K_ISI) === 1)) R.Bunyi.salah(); }
    else if (a === "reaksi") kirimReaksi(n);
    else if (a === "keluar") {
      if (view !== "main" || G.state.selesai) keluarRuang();
      else R.tanya(D.lihat().tuan ? "Keluar dari permainan? Kamu tuan rumah, jadi permainan berhenti untuk semua orang." : "Keluar dari permainan? Bidakmu akan dijalankan komputer.", "Keluar", "Lanjut main").then(function (ya) { if (ya && D) keluarRuang(); });
    }
    else if (a === "lagi" && jauh()) D.lagi();
    else if (a === "lagi") R.gerbang("ludo").then(function (boleh) { if (!boleh) return; G = baru(G.mode, G.state.pemain.length, G.tingkat); pesan = ""; simpan(); bukaMain(); });
    else if (a === "lobi") history.back();
  });
  app.addEventListener("input", function (e) { if (e.target.id === "ld-kode" && RM) e.target.value = RM.rapikan(e.target.value); });
  app.addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target.id === "ld-ganti-nama" && D) {
      var nm = e.target.nama, v = RM.bersihNama(nm.value); nm.value = v; R.simpan(K_NAMA, v); D.nama(v); R.Bunyi.tik(); nm.blur(); R.umumkan(v ? "Nama disimpan." : "Nama dikosongkan."); return;
    }
    if (e.target.id !== "ld-masuk") return;
    var k = RM ? RM.rapikan(e.target.kode.value) : "", ket = document.getElementById("ld-kode-ket");
    if (k.length === 5) masukRuang(k, false);
    else { ket.textContent = "Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."; ket.classList.add("err"); e.target.kode.focus(); R.Bunyi.salah(); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && D) { D.detak(); jagaLayar(); } });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  // ?ruang=KODE: tautan ajakan, atau muat ulang saat di ruang (alamat dipertahankan supaya langsung kembali ke kursi yang sama).
  var undangan = RM ? RM.rapikan(new URLSearchParams(location.search).get("ruang")) : "", muatUlang = undangan.length === 5 && location.hash === "#main" && history.state && history.state.ruang;
  if (!muatUlang && (location.hash === "#main" || undangan)) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  lobi();
  if (undangan.length === 5) masukRuang(undangan, false);
})();
