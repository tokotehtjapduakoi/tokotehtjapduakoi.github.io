/* Ular Tangga Lampion: tampilan dan alur main. Aturan ada di inti.js (UlarInti), rangka bersama di ../game-bersama/rangka.js.
   Papan 10 x 10 + satu baris "Mulai" di bawahnya. Bidak digeser dengan transform dalam persen ukurannya sendiri
   (1 bidak = 1 kotak), jadi HP diputar atau layar berubah ukuran tidak perlu dihitung ulang.
   Nama pemain selalu dibuat dari kode (Kamu / Komputer / Pemain N), tidak pernah dari simpanan. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.UlarInti, app = document.getElementById("app");
  /* Set pion + arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Set pion mengganti bentuk pion, arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".ut-papan", tipis: true,
    grup: [{ kunci: "ut-set", awalan: "ut-set-", sebutan: "Set pion", daftar: [
      { id: "lampion", nama: "Lampion", tingkat: "Bawaan", butuh: 0, efek: "Lampion kertas bernomor." },
      { id: "cangkir", nama: "Cangkir Kopitiam", tingkat: "Bagus", butuh: 3, efek: "Cangkir dan tatakan, uapnya mengepul." },
      { id: "teko", nama: "Teko Teh", tingkat: "Langka", butuh: 30, efek: "Teko gemuk bercorot dengan tutup emas." }
    ], contoh: function () { return [0, 1, 2, 3].map(function (i) { return '<b class="ut-p' + i + '">' + lamp(i) + "</b>"; }).join(""); } },
      { kunci: "ut-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "ut-efek", daftar: KOS.EFEK } });
  var JUDUL = "Ular Tangga Lampion";
  var K_SIMPAN = "ut-simpan", K_REKOR = "ut-rekor", K_TUTOR = "ut-tutor", K_CEPAT = "ut-cepat";
  var MUKA = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var G = null;             // { mode: "komputer"|"bareng", state }
  var view = "lobi", sibuk = false, sesi = 0, cepat = R.muat(K_CEPAT) === 1, pesan = "";
  var pelaku = -1;          // pemain yang bidaknya sedang bergerak; sorotan giliran mengikuti dia sampai gerak selesai
  var pos = [], bidak = [], elStatus, elPesan, elDadu, elAngka, elLempar, elPemain;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var kilat = function () { return cepat || R.ringan(); };

  /* ---------- teks ---------- */
  function nama(i) {
    if (G.mode === "bareng") return "Pemain " + (i + 1);
    return i === 0 ? "Kamu" : G.state.pemain.length === 2 ? "Komputer" : "Komputer " + i;
  }
  function komputer(i) { return G.mode === "komputer" && i > 0; }
  function kalimat(ev) {
    var n = nama(ev.pemain), g = ev.gerak;
    if (ev.hangus) return n + " dapat 6 tiga kali berturut-turut. Lemparan ketiga hangus.";
    var t = g.pantul ? n + " dapat " + ev.dadu + ". Lebih dari 100, jadi mundur ke kotak " + g.mendarat + "." : n + " dapat " + ev.dadu + ", maju ke kotak " + g.mendarat + ".";
    if (g.jenis === "jembatan") t += " Naik jembatan ke kotak " + g.akhir + ".";
    if (g.jenis === "arus") t += " Terseret arus ke kotak " + g.akhir + ".";
    if (ev.lagi) t += " Dapat 6, lempar lagi.";
    return t;
  }
  function teksGiliran() {
    if (G.state.selesai) return "Permainan selesai";
    var i = G.state.giliran;
    if (G.mode === "bareng") return "Giliran Pemain " + (i + 1) + ". Ketuk dadu.";
    return i === 0 ? "Giliranmu. Ketuk dadu." : nama(i) + " bersiap melempar";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, state: G.state }); }
  function muatSimpan() {
    var s = R.muat(K_SIMPAN);
    if (!s || s.v !== 1 || (s.mode !== "komputer" && s.mode !== "bareng") || !I.cekState(s.state)) return null;
    return s;
  }
  function baru(mode, n) {
    var p = [];
    for (var i = 0; i < n; i++) p.push({ nama: "", jenis: mode === "komputer" && i > 0 ? "komputer" : "orang" });
    return { mode: mode, state: I.mulai(p) };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; pelaku = -1; G = null;
    var s = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (s) {
      var n = s.state.pemain.length, depan = Math.max.apply(null, s.state.pemain.map(function (p) { return p.pos; }));
      lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
        (s.mode === "komputer" ? "Lawan " + (n - 1) + " komputer" : n + " pemain di satu HP") + " · " +
        (s.mode === "komputer" ? "kamu di kotak " + s.state.pemain[0].pos : "paling depan di kotak " + depan) + '</span></button></div>';
    }
    var KET = { 2: "Berdua saja, paling cepat selesai.", 3: "Tiga bidak, lebih sering disalip.", 4: "Empat bidak berebut satu lampion." };
    var lawan = [2, 3, 4].map(function (k) {
      var r = rek["k" + k];
      return '<button type="button" class="btn" data-aksi="komputer" data-n="' + k + '"><b>' + (k - 1) + ' komputer</b><span>' + KET[k] +
        (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng di satu HP</h2><div class="gm-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="bareng" data-n="2">Berdua</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="bareng" data-n="3">Bertiga</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="bareng" data-n="4">Berempat</button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulai(mode, n) {
    var jalan = function () { R.gerbang("ular-tangga").then(function (boleh) { if (!boleh) return; G = baru(mode, n); pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function tengah(n) { var k = I.keRC(n); return [k.c * 10 + 5, (9 - k.r) * 10 + 5]; }
  function f(x) { return Math.round(x * 100) / 100; }
  // Jembatan = dua bilah kayu + anak tangga; arus = pita air berkelok dengan panah di ujung bawah.
  function gambarJalur() {
    var s = "", a, b, i, t;
    Object.keys(I.PAPAN.jembatan).forEach(function (k) {
      a = tengah(+k); b = tengah(I.PAPAN.jembatan[k]);
      var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = -uy * 1.25, py = ux * 1.25, d = "";
      d += "M" + f(a[0] + px) + " " + f(a[1] + py) + "L" + f(b[0] + px) + " " + f(b[1] + py) + "M" + f(a[0] - px) + " " + f(a[1] - py) + "L" + f(b[0] - px) + " " + f(b[1] - py);
      for (t = 2.5; t < L - 1.5; t += 3.2) d += "M" + f(a[0] + ux * t + px) + " " + f(a[1] + uy * t + py) + "L" + f(a[0] + ux * t - px) + " " + f(a[1] + uy * t - py);
      s += '<path class="ut-jb ut-jb0" d="' + d + '"/><path class="ut-jb" d="' + d + '"/>';
    });
    Object.keys(I.PAPAN.arus).forEach(function (k) {
      a = tengah(+k); b = tengah(I.PAPAN.arus[k]);
      var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = -uy, py = ux;
      var gel = Math.max(1, Math.round(L / 11)), n = Math.ceil(L / 1.2), d = "";
      for (i = 0; i <= n; i++) {
        t = i / n; var o = Math.sin(t * Math.PI * gel * 2) * 1.6 * Math.sin(t * Math.PI);
        d += (i ? "L" : "M") + f(a[0] + dx * t + px * o) + " " + f(a[1] + dy * t + py * o);
      }
      var p1 = [b[0] - ux * 2.6 + px * 1.7, b[1] - uy * 2.6 + py * 1.7], p2 = [b[0] - ux * 2.6 - px * 1.7, b[1] - uy * 2.6 - py * 1.7], p3 = [b[0] + ux * 1, b[1] + uy * 1];
      s += '<path class="ut-ar ut-ar0" d="' + d + '"/><path class="ut-ar" d="' + d + '"/><path class="ut-ar ut-ar2" d="' + d + '"/>' +
        '<circle class="ut-pusar" cx="' + a[0] + '" cy="' + a[1] + '" r="1.9"/>' +
        '<path class="ut-panah" d="M' + f(p1[0]) + " " + f(p1[1]) + "L" + f(p3[0]) + " " + f(p3[1]) + "L" + f(p2[0]) + " " + f(p2[1]) + 'z"/>';
    });
    return '<svg class="ut-jalur" viewBox="0 0 100 100" aria-hidden="true">' + s + '</svg>';
  }
  // Bidak = lampion kecil: gantungan, tutup emas, badan berwarna, nomor pemain di tengah.
  // Label set lain: bentuknya beda tiap pemain (bulat, belah ketupat, kotak, segi enam) + nomornya, jadi tidak mengandalkan warna.
  var LABEL = ['<circle class="lp-label" r="9.500"/>', '<path class="lp-label" d="M0-11.500L12 0 0 11.500-12 0z"/>', '<rect class="lp-label" x="-9" y="-9" width="18" height="18" rx="3"/>', '<path class="lp-label" d="M-5.500-9.500h11l5.500 9.500-5.500 9.500h-11L-11 0z"/>'];
  function label(i, x, y) { return '<g transform="translate(' + x + " " + y + ')">' + LABEL[i] + '<text class="lp-no lp-no2" y="5" text-anchor="middle">' + (i + 1) + "</text></g>"; }
  // Tiga set digambar sekaligus; yang tampil dipilih kelas ut-set-* di ular.css.
  function lampIsi(i) {
    return '<g class="ut-g1">' + lampionIsi(i) + '</g><g class="ut-g2"><path class="lp-uap" d="M13 8c-3-3 3-4 0-7M22 8c-3-3 3-4 0-7"/><ellipse class="lp-tatakan" cx="19" cy="35" rx="18" ry="4.500"/><path class="lp-gagang" d="M31 15c9-2 9 13-2 12"/><path class="lp-badan" d="M4 10h29c0 13-3 24-10 25h-9C7 34 4 23 4 10z"/><path class="lp-kopi" d="M4 10h29"/>' + label(i, 18.500, 21.500) +
      '</g><g class="ut-g3"><path class="lp-gagang" d="M8 15C-2 13-2 31 9 30"/><path class="lp-badan" d="M31 24c4-2 3-9 8-11l1 3c-3 3-2 12-9 15z"/><path class="lp-badan" d="M20 9c9 0 14 6 14 14S29 37 20 37 6 31 6 23 11 9 20 9z"/><path class="lp-topi" d="M11 11c2-4 5-5 9-5s7 1 9 5z"/><circle class="lp-topi" cx="20" cy="4" r="2.800"/>' + label(i, 20, 23.500) + "</g>";
  }
  function lampionIsi(i) {
    return '<path class="lp-tali" d="M20 1v4M20 35v4"/><rect class="lp-topi" x="13" y="4.5" width="14" height="4" rx="1.5"/>' +
      '<ellipse class="lp-bayang" cx="21.8" cy="22.6" rx="14" ry="12.5"/><ellipse class="lp-badan" cx="20" cy="20.5" rx="14" ry="12.5"/><path class="lp-rusuk" d="M13.5 9.8C9 16 9 25 13.5 31.2M26.5 9.8C31 16 31 25 26.5 31.2"/>' +
      '<ellipse class="lp-kilau" cx="14.5" cy="15" rx="3" ry="5"/><rect class="lp-topi" x="14" y="32" width="12" height="3.5" rx="1.5"/>' +
      '<text class="lp-no" x="20" y="26" text-anchor="middle">' + (i + 1) + '</text>';
  }
  function lamp(i) { return '<svg viewBox="0 0 40 40" aria-hidden="true">' + lampIsi(i) + '</svg>'; }
  function bukaMain() {
    view = "main"; sesi++; sibuk = false; pelaku = -1;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var kisi = "", angka = "", r, c, n, np = G.state.pemain.length, i;
    for (r = 9; r >= 0; r--) for (c = 0; c < 10; c++) {
      n = I.keKotak(r, c);
      kisi += '<div class="ut-k' + ((r + c) % 2 ? " ut-k2" : "") + (I.PAPAN.jembatan[n] ? " ut-kj" : "") + (I.PAPAN.arus[n] ? " ut-ka" : "") + (n === 100 ? " ut-k100" : "") + '" data-k="' + n + '"></div>';
      angka += '<span' + (n === 100 ? ' class="ut-n100"' : "") + '>' + n + '</span>';
    }
    var token = "", daftar = "";
    for (i = 0; i < np; i++) {
      token += '<div class="ut-bidak ut-p' + i + '" data-p="' + i + '"><span class="ut-b">' + lamp(i) + '</span></div>';
      daftar += '<li data-p="' + i + '"><span class="ut-b ut-p' + i + '" aria-hidden="true">' + lamp(i) + '</span><b></b><span class="ut-di"></span></li>';
    }
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="ut-meja">' +
      '<p class="ut-status" id="ut-status"></p>' +
      '<section class="card gm-hasil" id="ut-hasil" hidden></section>' +
      '<div class="ut-papan" id="ut-papan" role="img" aria-label="Papan 100 kotak dengan 8 jembatan dan 8 arus. Posisi tiap pemain ada di daftar pemain.">' +
      '<div class="ut-kisi" aria-hidden="true">' + kisi + '</div>' + gambarJalur() + '<div class="ut-kisi ut-angka" aria-hidden="true">' + angka + '</div>' +
      '<div class="ut-mulai" aria-hidden="true">Mulai</div><div aria-hidden="true">' + token + '</div></div>' +
      '<div class="ut-sisi" id="ut-sisi">' +
      '<ul class="ut-pemain" id="ut-pemain" aria-label="Pemain">' + daftar + '</ul>' +
      '<button type="button" class="ut-lempar" id="ut-lempar" data-aksi="lempar"><span class="ut-dadu" id="ut-dadu" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
      '<span class="ut-ltxt"><b>Lempar dadu</b><span id="ut-angka">Belum dilempar</span></span></button>' +
      '<p class="ut-pesan small" id="ut-pesan"></p>' +
      '<div class="gm-alat" id="ut-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="cepat" aria-pressed="' + cepat + '">Cepat</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div></div>';
    elStatus = document.getElementById("ut-status"); elPesan = document.getElementById("ut-pesan"); elDadu = document.getElementById("ut-dadu");
    elAngka = document.getElementById("ut-angka"); elLempar = document.getElementById("ut-lempar"); elPemain = document.getElementById("ut-pemain");
    bidak = [].slice.call(app.querySelectorAll(".ut-bidak"));
    elPemain.querySelectorAll("li").forEach(function (li, k) { li.querySelector("b").textContent = nama(k); });
    pos = G.state.pemain.map(function (p) { return p.pos; });
    muka(1); letak(0); status();
    R.catat("ular-tangga");
    if (komputer(G.state.giliran)) giliranKomputer();
  }
  // Taruh semua bidak sesuai pos[]. Bidak "siapa" bergerak selama ms; yang lain merapat cepat. Sekotak berdua atau lebih: dikecilkan dan digeser.
  function letak(ms, siapa) {
    var OX = [-23, 23, -23, 23], OY = [-23, -23, 23, 23];
    bidak.forEach(function (e, i) {
      var p = pos[i], rc = p > 0 ? I.keRC(p) : null, teman = [];
      if (p > 0) pos.forEach(function (q, j) { if (q === p) teman.push(j); });
      var k = teman.indexOf(i), ramai = teman.length > 1, st = e.style;
      st.setProperty("--c", rc ? rc.c : i); st.setProperty("--y", rc ? 9 - rc.r : 10);
      st.setProperty("--ox", ramai ? OX[k] + "%" : "0%"); st.setProperty("--oy", ramai ? OY[k] + "%" : "0%");
      st.setProperty("--s", ramai ? 0.6 : 1);
      st.setProperty("--d", (siapa == null || siapa === i ? ms || 0 : Math.min(ms || 0, 160)) + "ms");
    });
  }
  function muka(n) { elDadu.dataset.n = n; elDadu.querySelectorAll("i").forEach(function (e, k) { e.classList.toggle("on", MUKA[n].indexOf(k) >= 0); }); }
  function status(teks) {
    var aktif = pelaku >= 0 ? pelaku : G.state.selesai ? -1 : G.state.giliran;
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li, i) {
      li.classList.toggle("ut-aktif", i === aktif); if (i === aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      li.querySelector(".ut-di").textContent = pos[i] > 0 ? "kotak " + pos[i] : "belum jalan";
    });
    var boleh = !sibuk && !G.state.selesai && !komputer(G.state.giliran);
    elLempar.setAttribute("aria-disabled", boleh ? "false" : "true"); elLempar.classList.toggle("ut-boleh", boleh);
    elLempar.dataset.p = aktif < 0 ? "" : aktif;
  }

  /* ---------- animasi ---------- */
  function animDadu(d, tanda) {
    if (diam()) { muka(d); return Promise.resolve(); }
    var lama = kilat() ? 220 : 640, t0 = Date.now(); R.Bunyi.dadu(lama);
    if (!R.ringan() && elDadu.animate) elDadu.animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(210deg) scale(1.2)" }, { transform: "rotate(360deg) scale(1)" }], { duration: lama, easing: "cubic-bezier(.16,1,.3,1)" });
    return new Promise(function (ok) {
      (function putar() {
        if (tanda !== sesi) return ok();
        if (Date.now() - t0 >= lama) { muka(d); R.Bunyi.tik(); return ok(); }
        muka(1 + Math.floor(Math.random() * 6)); // hanya kedipan muka dadu; hasil aslinya dari I.daduAcak (crypto)
        setTimeout(putar, 70);
      })();
    });
  }
  // Hiasan sekali pakai di atas papan (transform dan opacity saja), tidak ditunggu. Mode ringan dan "kurangi gerakan": dilewati, artinya tetap ada di teks status.
  function hiasan(kelas, x, y, isi, tunda) {
    if (diam() || R.ringan()) return;
    var e = R.el("i", "ut-hias " + kelas); e.setAttribute("aria-hidden", "true"); e.style.cssText = "left:" + x + "%;top:" + y * 10 / 11 + "%;--w:" + (tunda || 0) + "ms"; e.innerHTML = isi || "";
    document.getElementById("ut-papan").append(e); setTimeout(function () { e.remove(); }, (tunda || 0) + 800);
  }
  function sebar(n) { for (var h = "<b></b>", i = 0; i < n; i++) h += '<s style="--a:' + Math.round(i * 360 / n) + 'deg"></s>'; return h; }
  // Naik: lampu menyala satu per satu sepanjang jembatan, lalu letusan emas di atas. Turun: cipratan, gelembung sepanjang arus, cipratan lagi.
  function jejak(naik, dari, ke, L) {
    var a = tengah(dari), b = tengah(ke), i, n = 7;
    hiasan(naik ? "ut-sorak" : "ut-byur", a[0], a[1], sebar(naik ? 6 : 9));
    for (i = 1; i < n; i++) hiasan(naik ? "ut-lampu" : "ut-buih", a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, "", 200 + L * i / n * .85);
    hiasan((naik ? "ut-sorak" : "ut-byur") + " ut-besar", b[0], b[1], sebar(naik ? 12 : 9), 300 + L * .8);
  }
  function animGerak(p, g, tanda) {
    if (diam()) { pos[p] = g.akhir; letak(0); return Promise.resolve(); }
    var d = kilat() ? 70 : 200, n = 0, e = bidak[p], dalam = e.firstChild;
    e.classList.add("ut-jalan");
    function loncat() {
      if (tanda !== sesi) return;
      if (n >= g.jalur.length) return pindah();
      pos[p] = g.jalur[n]; letak(d, p); R.Bunyi.taruh(n); n++; status(nama(p) + " di kotak " + pos[p]);
      if (!R.ringan() && dalam.animate) dalam.animate([{ transform: "translateY(0) rotate(0)" }, { transform: "translateY(-34%) rotate(-9deg) scale(1.08)" }, { transform: "translateY(0) rotate(0)" }], { duration: d + 20, easing: "ease-out" });
      return tunggu(d + 40).then(loncat);
    }
    function pindah() {
      if (!g.jenis) { e.classList.remove("ut-jalan"); return; }
      var sel = app.querySelector('[data-k="' + g.mendarat + '"]'), naik = g.jenis === "jembatan", L = kilat() ? 260 : 760;
      sel.classList.add("ut-kena"); if (naik) R.Bunyi.bagus(); else R.Bunyi.kalah();
      status(naik ? "Naik jembatan!" : "Terseret arus!"); jejak(naik, g.mendarat, g.akhir, L);
      return tunggu(kilat() ? 120 : 340).then(function () {
        if (tanda !== sesi) return;
        pos[p] = g.akhir; letak(L, p); e.classList.add(naik ? "ut-naik" : "ut-seret");
        return tunggu(L + 80);
      }).then(function () { sel.classList.remove("ut-kena"); e.classList.remove("ut-jalan", "ut-naik", "ut-seret"); });
    }
    return loncat();
  }

  /* ---------- alur main ---------- */
  function lempar(dariKomputer) {
    if (sibuk || !G || G.state.selesai) return;
    var p = G.state.giliran, tanda = sesi;
    if (komputer(p) && !dariKomputer) { R.Bunyi.salah(); return; }
    var d = I.daduAcak(), ev = I.lempar(G.state, d);
    G.state = ev.s; sibuk = true; pelaku = p; simpan();   // disimpan dulu: menutup aplikasi di tengah gerak tidak menghilangkan lemparan
    if (G.state.selesai) R.hapus(K_SIMPAN);
    status(nama(p) === "Kamu" ? "Dadu berputar…" : nama(p) + " melempar…");
    animDadu(d, tanda).then(function () {
      if (tanda !== sesi) return;
      elAngka.textContent = nama(p) + " dapat " + d;
      return tunggu(diam() ? 0 : kilat() ? 90 : 280).then(function () { if (tanda === sesi && ev.gerak) return animGerak(p, ev.gerak, tanda); });
    }).then(function () {
      if (tanda !== sesi) return;
      sibuk = false; pelaku = -1; pos = G.state.pemain.map(function (x) { return x.pos; }); letak(160);
      pesan = kalimat(ev); status(); R.umumkan(pesan + " " + teksGiliran());
      if (ev.hangus) R.Bunyi.salah();
      if (G.state.selesai) return selesai();
      if (komputer(G.state.giliran)) giliranKomputer();
    });
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; status();
    tunggu(kilat() ? 320 : 800).then(function () { if (tanda !== sesi || !G) return; sibuk = false; lempar(true); });
  }
  function selesai() {
    var w = G.state.pemenang, kotak = document.getElementById("ut-hasil"), urut = I.peringkat(G.state);
    var judul = nama(w) + " menang", manusia = !komputer(w);
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", "Selesai dalam " + G.state.lemparan + " lemparan."));
    var ol = R.el("ol", "ut-urut");
    urut.forEach(function (i, k) { ol.append(R.el("li", k === 0 ? "ut-juara" : "", nama(i) + (k === 0 ? " · kotak 100" : " · kotak " + G.state.pemain[i].pos))); });
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(ol, lagi, ganti);
    kotak.hidden = false; document.getElementById("ut-alat").hidden = true; elLempar.hidden = true; elStatus.hidden = true; pesan = ""; elPesan.textContent = "";
    R.hapus(K_SIMPAN);
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, kunci = "k" + G.state.pemain.length, r = rek[kunci] || { main: 0, menang: 0 };
      r.main++; if (w === 0) r.menang++; rek[kunci] = r; R.simpan(K_REKOR, rek);
    }
    R.umumkan(judul + ". " + urut.map(function (i, k) { return (k + 1) + ". " + nama(i); }).join(", ") + ".");
    if (manusia) { R.rayakan(kotak); lampion(); } else R.Bunyi.kalah(); if (manusia && G.mode === "komputer") R.juara("ular-tangga", 1, kotak);
    lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
  }
  // Momen menang: lima lampion naik sekali (tidak berulang). Mode ringan / kurangi gerakan: tidak ada.
  function lampion() {
    if (R.ringan() || diam()) return;
    for (var i = 0; i < 5; i++) {
      var l = document.createElement("i"); l.className = "ut-lampion"; l.setAttribute("aria-hidden", "true");
      l.style.left = (8 + i * 19 + (i % 2) * 4) + "vw"; l.style.animationDelay = (i * 180) + "ms"; l.style.animationDuration = (2600 + (i % 3) * 400) + "ms";
      l.addEventListener("animationend", function (e) { e.currentTarget.remove(); });
      document.body.appendChild(l);
    }
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(isi) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + isi + '</svg>'; }
  function petak(x, y, n, kelas) { return '<rect class="tu-k ' + (kelas || "") + '" x="' + x + '" y="' + y + '" width="44" height="44"/><text class="tu-t" x="' + (x + 6) + '" y="' + (y + 17) + '">' + n + '</text>'; }
  function koin(x, y) { return '<g class="ut-p0" transform="translate(' + (x - 15) + ' ' + (y - 16) + ') scale(.76)">' + lampIsi(0) + '</g>'; }
  var PANAH = '<defs><marker id="tu-pk" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="tu-pk"/></marker></defs>';
  var TUTOR = [
    { judul: "Lempar dadu, maju sesuai angkanya", teks: "Semua bidak mulai dari luar papan. Ketuk dadu, lalu bidakmu maju sebanyak angka dadu. Dapat 6, kamu melempar sekali lagi. Angka 6 yang ketiga berturut-turut hangus.",
      gambar: mini(PANAH + petak(28, 96, 1) + petak(72, 96, 2) + petak(116, 96, 3) + petak(160, 96, 4) + koin(182, 124) +
        '<rect class="tu-d" x="224" y="30" width="56" height="56" rx="12"/><circle class="tu-dt" cx="240" cy="46" r="5"/><circle class="tu-dt" cx="264" cy="46" r="5"/><circle class="tu-dt" cx="240" cy="70" r="5"/><circle class="tu-dt" cx="264" cy="70" r="5"/>' +
        '<path class="tu-p" d="M50 84C80 54 140 54 176 86" marker-end="url(#tu-pk)"/>') },
    { judul: "Jembatan naik, arus turun", teks: "Berhenti di kaki jembatan, bidak naik sampai ujungnya. Berhenti di pusaran air, bidak terseret arus ke bawah.",
      gambar: mini(PANAH + petak(30, 116, 21, "tu-kj") + petak(96, 20, 42) + '<path class="tu-jb" d="M46 132L112 48M62 144L128 60M56 120l16 12M68 104l16 12M80 88l16 12M92 72l16 12"/>' +
        '<rect class="tu-k tu-ka" x="190" y="20" width="44" height="44"/><rect class="tu-k" x="246" y="116" width="44" height="44"/><path class="tu-ar" d="M212 48C250 60 196 96 268 134"/>' + '<text class="tu-t" x="196" y="37">87</text><text class="tu-t" x="252" y="133">24</text><path class="tu-p" d="M236 64C252 84 244 100 262 122" marker-end="url(#tu-pk)"/>') },
    { judul: "Harus pas di kotak 100", teks: "Yang pertama sampai di lampion kotak 100, menang. Kalau angka dadu berlebih, bidak mundur sebanyak sisanya.",
      gambar: mini(PANAH + petak(50, 80, 100, "tu-k100") + petak(94, 80, 99) + petak(138, 80, 98) + petak(182, 80, 97) + petak(226, 80, 96) + koin(160, 108) +
        '<path class="tu-p" d="M248 70C200 30 110 30 74 70"/><path class="tu-p" d="M74 136C100 156 140 156 158 132" marker-end="url(#tu-pk)"/>') }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, n = +b.dataset.n;
    if (a === "lempar") lempar();
    else if (a === "komputer" || a === "bareng") { if (n >= 2 && n <= 4) mulai(a, n); }
    else if (a === "lanjut") { var s = muatSimpan(); if (s) { G = { mode: s.mode, state: s.state }; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "cepat") { cepat = !cepat; R.simpan(K_CEPAT, cepat ? 1 : 0); b.setAttribute("aria-pressed", cepat); R.Bunyi.tik(); }
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua bidak kembali ke luar papan.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("ular-tangga").then(function (boleh) { if (!boleh) return; G = baru(G.mode, G.state.pemain.length); pesan = ""; simpan(); bukaMain(); }); });
    else if (a === "lagi") R.gerbang("ular-tangga").then(function (boleh) { if (!boleh) return; G = baru(G.mode, G.state.pemain.length); pesan = ""; simpan(); bukaMain(); });
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
