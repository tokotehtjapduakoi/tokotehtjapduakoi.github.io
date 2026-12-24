/* Arena dunia: papan jadi benda di dalam pemandangan (Kolam Teratai, Mahakam Lampion Garden, Kebun Teh Pagi, Dua Koi di Bawah Bulan, Aula Emas).
   Dimuat kosmetik.js hanya kalau arena selain bawaan dipakai. Tampilan saja, tidak membantu menang.
   GameArena.atur(id | null, ".xx-bingkai", { tipis }) memasang dunia di sekeliling bingkai papan; sesudah game menggambar ulang layar dipasang lagi sendiri.
   Reaksi terpusat: tiap panggilan GameRangka.Bunyi (taruh = langkah, bagus = makan/kombo, menang) dan titik sentuhan terakhir. Kalah tidak dirayakan.
   Gambar di arena/*.svg, letak dan gerak diam di arena.css. Semua lapisan pointer-events:none dan aria-hidden. */
(function (g) {
  "use strict";
  var MAX = 34, SENTUH_MS = 900;
  // Bunyi apa menjadi reaksi apa. "tik" juga dipakai tombol biasa, jadi hanya dihitung kalau jarinya baru saja menyentuh papan.
  function reaksi(bunyi, diPapan) { return bunyi === "taruh" ? "langkah" : bunyi === "bagus" ? "besar" : bunyi === "menang" ? "menang" : bunyi === "tik" && diPapan ? "langkah" : null; }
  if (typeof module !== "undefined" && module.exports) { module.exports = { reaksi: reaksi, MAX: MAX }; return; }

  var doc = document, R = g.GameRangka, id = null, sel = null, opsi = {}, bingkai = null, lapis = null, ada = false, hidup = 0, sentuh = null, terakhir = {}, timerMasuk;
  function acak(a, b) { return a + Math.random() * (b - a); }
  function i(k, gaya) { return '<i class="' + k + '"' + (gaya ? ' style="' + gaya + '"' : "") + "></i>"; }
  function banyak(n, f) { for (var s = "", x = 0; x < n; x++) s += f(x); return s; }

  /* ---------- satu butir efek: elemen sementara di lapis depan, hanya transform dan opacity ---------- */
  function butir(k, x, y, bingkaiGerak, ms, o) {
    if (hidup >= MAX || !lapis) return null;
    var e = doc.createElement("i"); e.className = "dn-p " + k; e.style.left = x + "px"; e.style.top = y + "px"; o = o || {}; if (o.isi) e.innerHTML = o.isi; // isi dari kode ini, bukan data
    lapis.depan.appendChild(e); hidup++;
    var a = e.animate(bingkaiGerak, { duration: ms, delay: o.tunda || 0, easing: o.gerak || "cubic-bezier(.2,.7,.3,1)", fill: "both" });
    var l = lapis; a.onfinish = a.oncancel = function () { usai.push([l, e]); if (!timerSapu) timerSapu = setTimeout(sapu, 450); };
    return e;
  }
  // butir selesai (sudah tembus pandang) dibuang serentak: tiap pembuangan menyusun ulang lapisan layar, jadi satu kali untuk semua
  var usai = [], timerSapu = 0;
  function sapu() { timerSapu = 0; usai.forEach(function (x) { if (lapis === x[0]) hidup--; x[1].remove(); }); usai = []; }
  function cincin(k, t, besar, tunda) { butir("dn-cincin " + k, t.x, t.y, [{ transform: "translate(-50%,-50%) scale(.15)", opacity: .95 }, { transform: "translate(-50%,-50%) scale(" + (besar || 1) + ")", opacity: 0 }], 850, { tunda: tunda }); }
  // n butir menyebar dari t lalu jatuh sedikit
  function sebar(k, t, n, jarak, ms, turun) {
    for (var x = 0; x < n; x++) {
      var a = 6.283 * (x + Math.random() * .7) / n, j = acak(.5, 1) * jarak, p = acak(-200, 200), dx = Math.cos(a) * j, dy = Math.sin(a) * j;
      butir(k, t.x, t.y, [{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 }, { transform: "translate(calc(-50% + " + dx + "px),calc(-50% + " + dy + "px)) rotate(" + p / 2 + "deg) scale(1)", opacity: 1, offset: .5 },
        { transform: "translate(calc(-50% + " + dx * 1.25 + "px),calc(-50% + " + (dy + (turun || 0)) + "px)) rotate(" + p + "deg) scale(.8)", opacity: 0 }], ms); // lama yang sama: selesai di satu bingkai
    }
  }
  // n butir jatuh melintasi seluruh dunia (hanya saat menang)
  function hujan(k, n, ms) {
    var u = ukur();
    for (var x = 0; x < n; x++) butir(k, (x + Math.random()) * u.w / n, -24, [{ transform: "translate(0,0) rotate(0deg)", opacity: 1 }, { opacity: 1, offset: .85 }, { transform: "translate(" + acak(-40, 40) + "px," + (u.h + 30) + "px) rotate(" + acak(-420, 420) + "deg)", opacity: 0 }], ms * acak(.75, 1.2), { tunda: acak(0, 700), gerak: "linear" });
  }
  // lompat melengkung dari x0 ke x1, puncak setinggi t
  function lompat(k, x0, x1, y, t, ms, o) {
    var f = [], n = 10, q, ar = x1 > x0 ? 1 : -1;
    for (var z = 0; z <= n; z++) { q = z / n; f.push({ transform: "translate(-50%,-50%) translate(" + (x1 - x0) * q + "px," + -t * 4 * q * (1 - q) + "px) scaleX(" + ar + ") rotate(" + (-48 + 96 * q) + "deg)", opacity: z === 0 || z === n ? 0 : 1 }); }
    return butir(k, x0, y, f, ms, Object.assign({ gerak: "linear" }, o));
  }
  function ukur() { var r = lapis.depan; return { w: r.clientWidth, h: r.clientHeight, t: lapis.depan.firstElementChild.offsetTop }; } // t = tinggi pemandangan di atas papan
  function goyang(k, f, ms) { lapis.belakang.querySelectorAll(k).forEach(function (e, n) { e.animate(f, { duration: ms, delay: n % 3 * 80, easing: "ease-out" }); }); }

  function goyangDepan(k, f, ms) { lapis.depan.querySelectorAll(k).forEach(function (e) { e.animate(f, { duration: ms, easing: "ease-out" }); }); }
  function nyalakan(n) { // lampion: n lampion berikutnya menyala, urutannya dari tengah ke pinggir
    var l = lapis.belakang.querySelectorAll(".dn-lam"), nyala = 0; [3, 2, 4, 1, 5, 0, 6].forEach(function (x) { if (!l[x].classList.contains("dn-on") && n > 0) { n--; l[x].classList.add("dn-on"); } if (l[x].classList.contains("dn-on")) nyala++; });
    lapis.belakang.querySelector(".dn-pantul").style.opacity = nyala / 7;
  }
  function terbang(x, y, naik, tunda) { butir("dn-terbang", x, y, [{ transform: "translate(-50%,0) scale(.5)", opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .75 }, { transform: "translate(calc(-50% + " + acak(-30, 30) + "px)," + -naik + "px) scale(1)", opacity: 0 }], naik > 200 ? 3400 : 1900, { tunda: tunda, gerak: "ease-out" }); }
  function embus(u, n, ms) { for (var x = 0; x < n; x++) butir("dn-helai", -20, (x + Math.random()) * u.h / n, [{ transform: "translate(0,0) rotate(0deg)", opacity: .2 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .8 }, { transform: "translate(" + (u.w + 40) + "px," + acak(-50, 40) + "px) rotate(" + acak(300, 700) + "deg)", opacity: 0 }], ms * acak(.8, 1.3), { tunda: acak(0, 260), gerak: "ease-in" }); }
  function KOI(k) { return '<b class="dn-k-' + k + '"><i></i><i></i></b>'; }
  function koiLompat(k, u, tunda) { var a = k === "terang" ? 1 : -1, x = u.w * (a > 0 ? .2 : .8); lompat("dn-merek dn-gede", x, x + a * u.w * .55, u.t + 6, 58, 1500, { isi: KOI(k), tunda: tunda }); [0, 1100].forEach(function (d, n) { setTimeout(function () { if (lapis) sebar("dn-tetes", { x: x + a * u.w * .55 * n, y: u.t - 4 }, 6, 28, 700, 18); }, tunda + d); }); }
  function berenang(k, c, dx, dy) { var a = dx > 0 ? 1 : -1; butir("dn-merek dn-gede", c.x, c.y, [{ transform: "translate(-50%,-50%) scale(" + a * .5 + ",.5)", opacity: 0 }, { transform: "translate(calc(-50% + " + dx * .3 + "px),calc(-50% + " + dy * .15 + "px)) scale(" + a + ",1)", opacity: 1, offset: .4 }, { transform: "translate(calc(-50% + " + dx + "px),calc(-50% + " + dy + "px)) scale(" + a + ",1)", opacity: 0 }], 1700, { isi: KOI(k), gerak: "ease-in-out" }); }
  function kilau() { goyangDepan(".dn-kilau", [{ transform: "translateX(-150%) skewX(-16deg)" }, { transform: "translateX(560%) skewX(-16deg)" }], 900); }

  /* ---------- lima dunia ---------- */
  var DUNIA = {
    kolam: {
      belakang: i("dn-jala") + i("dn-atas") + i("dn-bawah") + banyak(3, function (n) { return '<i class="dn-lajur" style="--d:' + [-3, -15, -24][n] + "s;--t:" + [30, 37, 33][n] + 's">' + i("dn-koi" + (n === 1 ? " dn-koi2" : "")) + "</i>"; }),
      depan: i("dn-teratai dn-ka") + i("dn-teratai dn-ki"),
      masuk: function (u) { for (var n = 0; n < 4; n++) cincin("dn-air", { x: u.w / 2, y: u.h / 2 }, 5 + n * 2, n * 170); },
      ketuk: function (t) { cincin("dn-air", t, 1); cincin("dn-air", t, 1.5, 130); },
      langkah: function (t, u) { if (!t) { t = { x: acak(.2, .8) * u.w, y: u.t - 12 }; cincin("dn-air", t, .6); } sebar("dn-tetes", t, 5, 26, 560, 14); goyang(".dn-lajur>i", [{ scale: "1" }, { scale: "1.25" }, { scale: "1" }], 700); },
      besar: function (t, u) { for (var n = 0; n < 2; n++) { var x = u.w * [.24, .72][n], a = n ? -1 : 1; lompat("dn-koi" + (n ? " dn-koi2" : "") + " dn-gede", x, x + a * 90, u.t - 8, 40, 950, { tunda: n * 180 }); sebar("dn-tetes", { x: x, y: u.t - 8 }, 5, 24, 700, 16); } if (t) { cincin("dn-air", t, 2.4); sebar("dn-tetes", t, 8, 44, 760, 20); } },
      menang: function (t, u) { for (var n = 0; n < 5; n++) { var x = u.w * (.1 + n * .17); lompat("dn-koi" + (n % 2 ? " dn-koi2" : "") + " dn-gede", x, x + 70, u.t - 4, 52, 1150, { tunda: n * 210 }); } hujan("dn-kelopak", 20, 3000); }
    },
    // tiap langkah satu lampion menyala; pantulan di sungai makin terang
    lampion: {
      belakang: i("dn-atas") + i("dn-bawah") + i("dn-pantul") + i("dn-tali") + i("dn-tali dn-tali2") + banyak(7, function (n) { return '<i class="dn-lam" style="left:' + (5 + n * 15) + "%;--y:" + [3, 12, 7, 1, 7, 12, 3][n] + "px;--d:" + -(n * 1.3 % 3.4).toFixed(1) + 's">' + i("dn-nyala") + "</i>"; }),
      depan: "",
      masuk: function () { nyalakan(2); },
      langkah: function (t, u) { nyalakan(1); if (t) { cincin("dn-hangat", t, 1.1); sebar("dn-bunga-api", t, 5, 28, 620, 4); } goyang(".dn-lam", [{ rotate: "0deg" }, { rotate: "14deg" }, { rotate: "-10deg" }, { rotate: "5deg" }, { rotate: "0deg" }], 1000); },
      besar: function (t, u) { nyalakan(2); for (var n = 0; n < 4; n++) terbang(u.w * (.14 + n * .24), u.t - 2, u.t + 20, n * 130); if (t) { cincin("dn-hangat", t, 2.4); sebar("dn-bunga-api", t, 9, 50, 800, 10); } goyang(".dn-lam", [{ rotate: "0deg" }, { rotate: "24deg" }, { rotate: "-18deg" }, { rotate: "8deg" }, { rotate: "0deg" }], 1300); },
      menang: function (t, u) { nyalakan(7); for (var n = 0; n < 14; n++) terbang(u.w * (.04 + (n * 5 % 14) * .07), u.h + 10, u.h + 70, n * 150); goyang(".dn-lam", [{ rotate: "0deg" }, { rotate: "26deg" }, { rotate: "-20deg" }, { rotate: "10deg" }, { rotate: "0deg" }], 1500); }
    },
    daun: {
      belakang: i("dn-atas") + i("dn-kabut") + i("dn-kabut dn-kabut2") + i("dn-bawah") + banyak(2, function (n) { return '<i class="dn-angin" style="--d:' + [-2, -8][n] + "s;--y:" + [8, 30][n] + 'px">' + i("dn-helai") + "</i>"; }),
      depan: '<i class="dn-tabir">' + i("dn-ta") + i("dn-tb") + "</i>" + i("dn-keranjang"),
      langkah: function (t, u) {
        var b = { x: u.w - 24, y: u.h - 26 }; if (t) sebar("dn-helai", t, 4, 38, 900, 26); else t = { x: acak(.15, .75) * u.w, y: u.t - 14 };
        var dx = b.x - t.x, dy = b.y - t.y; // selembar terbang masuk keranjang
        butir("dn-helai", t.x, t.y, [{ transform: "translate(-50%,-50%) rotate(0deg)", opacity: 1 }, { transform: "translate(calc(-50% + " + dx * .5 + "px),calc(-50% + " + (dy * .3 - 40) + "px)) rotate(160deg)", opacity: 1, offset: .5 }, { transform: "translate(calc(-50% + " + dx + "px),calc(-50% + " + dy + "px)) rotate(330deg) scale(.6)", opacity: 0 }], 950, { gerak: "ease-in-out" });
        goyangDepan(".dn-keranjang", [{ scale: "1" }, { scale: "1.12 .9", offset: .75 }, { scale: "1" }], 1150);
      },
      besar: function (t, u) { embus(u, 12, 1100); if (t) sebar("dn-helai", t, 8, 60, 1000, 30); goyang(".dn-kabut", [{ translate: "0 0" }, { translate: "60px 0" }, { translate: "0 0" }], 1800); },
      menang: function (t, u) { embus(u, 10, 1300); hujan("dn-helai", 22, 3200); }
    },
    // dua koi merek dari berkas asli assets/koi/ (badan + ekor), hanya digeser dan diputar
    riak: {
      belakang: i("dn-atas") + i("dn-bawah") + i("dn-halo") + '<i class="dn-lajur" style="--t:38s;--d:-4s"><i class="dn-merek">' + KOI("terang") + '</i></i><i class="dn-lajur" style="--t:38s;--d:-23s"><i class="dn-merek">' + KOI("gelap") + "</i></i>",
      depan: i("dn-malam") + i("dn-kunang") + i("dn-kunang dn-kunang2"),
      masuk: function (u) { var c = { x: u.w / 2, y: u.h / 2 }; for (var n = 0; n < 3; n++) cincin("dn-perak", c, 5 + n * 3, 200 + n * 240); berenang("terang", c, u.w * .62, -u.h * .3); berenang("gelap", c, -u.w * .62, u.h * .3); },
      ketuk: function (t) { cincin("dn-perak", t, 1); cincin("dn-perak", t, 1.6, 140); },
      langkah: function (t, u) { goyang(".dn-halo", [{ opacity: .35 }, { opacity: 1 }, { opacity: .35 }], 1200); sebar("dn-cahaya", t || { x: acak(.1, .9) * u.w, y: u.t * .5 }, 5, 34, 900, -14); },
      besar: function (t, u) { koiLompat(Date.now() % 2 ? "terang" : "gelap", u, 0); if (t) { cincin("dn-perak", t, 2.6); sebar("dn-cahaya", t, 8, 52, 1000, -20); } },
      menang: function (t, u) { koiLompat("terang", u, 0); koiLompat("gelap", u, 420); for (var n = 0; n < 4; n++) cincin("dn-perak", { x: u.w / 2, y: u.h / 2 }, 4 + n * 2.5, 300 + n * 260); for (n = 0; n < 16; n++) butir("dn-cahaya", acak(0, u.w), u.h, [{ transform: "translate(0,0)", opacity: 0 }, { opacity: 1, offset: .2 }, { transform: "translate(" + acak(-50, 50) + "px," + -u.h * acak(.5, 1) + "px)", opacity: 0 }], acak(2200, 3400), { tunda: n * 60 }); }
    },
    emas: {
      belakang: i("dn-atas") + i("dn-bawah") + i("dn-halo") + i("dn-serbuk") + i("dn-serbuk dn-serbuk2"),
      depan: i("dn-kait") + i("dn-kait dn-kait2") + '<i class="dn-tabir">' + i("dn-ta") + i("dn-tb") + i("dn-kilau") + "</i>",
      langkah: function (t, u) { sebar("dn-emas", t || { x: acak(.25, .75) * u.w, y: u.t - 10 }, 6, 34, 760, 18); goyang(".dn-halo", [{ opacity: .3 }, { opacity: .9 }, { opacity: .3 }], 900); },
      besar: function (t, u) { kilau(); t = t || { x: u.w / 2, y: u.t }; cincin("dn-hangat", t, 2.4); sebar("dn-emas", t, 10, 58, 950, 34); sebar("dn-koin", t, 5, 46, 1000, 50); goyangDepan(".dn-kait", [{ rotate: "0deg" }, { rotate: "9deg" }, { rotate: "-5deg" }, { rotate: "0deg" }], 1100); },
      menang: function (t, u) { kilau(); hujan("dn-koin", 14, 2600); hujan("dn-emas", 18, 3200); }
    }
  };

  /* ---------- pasang, lepas, reaksi ---------- */
  function lepas() {
    if (lapis) { lapis.belakang.remove(); lapis.depan.remove(); lapis = null; hidup = 0; }
    if (bingkai) { bingkai.removeAttribute("data-dunia"); bingkai.removeAttribute("data-dunia-tipis"); bingkai = null; }
  }
  function buatLapis(k, isi) { var e = doc.createElement("div"); e.className = "dn " + k; e.setAttribute("aria-hidden", "true"); e.innerHTML = isi; return e; }
  function pasang() {
    if (!id) return;
    var w = doc.querySelector(sel);
    if (!w) { ada = false; return; }
    if (w !== bingkai || !lapis || lapis.depan.parentNode !== w || lapis.belakang.parentNode !== w) {
      if (bingkai && bingkai !== w) { bingkai.removeAttribute("data-dunia"); bingkai.removeAttribute("data-dunia-tipis"); }
      if (!lapis) lapis = { belakang: buatLapis("dn-belakang", DUNIA[id].belakang + i("dn-tepi")), depan: buatLapis("dn-depan", i("dn-ukur") + DUNIA[id].depan) };
      bingkai = w; w.append(lapis.belakang, lapis.depan); w.dataset.dunia = id; if (opsi.tipis) w.dataset.duniaTipis = "";
      if (pantau) { pantau.disconnect(); pantau.observe(w); }
    }
    if (!ada) { ada = true; masuk(); } // papan baru muncul (bukan sekadar digambar ulang)
  }
  function masuk() {
    if (R.ringan()) return;
    var l = lapis; [l.belakang, l.depan].forEach(function (e) { e.classList.add("dn-masuk"); }); clearTimeout(timerMasuk);
    timerMasuk = setTimeout(function () { [l.belakang, l.depan].forEach(function (e) { e.classList.remove("dn-masuk"); }); }, 2200);
    requestAnimationFrame(function () { if (lapis === l && !doc.hidden && DUNIA[id].masuk) DUNIA[id].masuk(ukur()); });
  }
  // Gambar diambil sejak lobi, supaya pemandangan sudah siap saat papan muncul.
  var GAMBAR = { kolam: "kolam-koi kolam-koi2 kolam-teratai", lampion: "lampion-mati lampion-nyala", daun: "daun-helai daun-keranjang", riak: "", emas: "emas-tirai emas-kait" }, alamat = doc.currentScript.src, siapan = {};
  function siapkan() {
    if (!id || siapan[id]) return;
    siapan[id] = ["atas", "bawah", "tepi", "petak", "alas"].map(function (n) { return "arena/" + id + "-" + n + ".svg"; }).concat(GAMBAR[id].split(" ").filter(Boolean).map(function (n) { return "arena/" + n + ".svg"; }),
      id === "riak" ? ["terang-badan", "terang-ekor", "gelap-badan", "gelap-ekor"].map(function (n) { return "../../assets/koi/koi-" + n + ".webp"; }) : [])
      .map(function (n) { var a = new Image(); a.src = new URL(n, alamat).href; return a; });
  }
  function atur(baru, pemilih, o) {
    baru = DUNIA[baru] ? baru : null; if (baru === id && pemilih === sel) return pasang();
    lepas(); id = baru; sel = pemilih; opsi = o || {}; ada = false; siapkan(); pasang();
  }
  function titik() { // sentuhan terakhir di papan, dalam koordinat lapis depan
    if (!sentuh || Date.now() - sentuh.w > SENTUH_MS || !lapis) return null;
    var r = lapis.depan.getBoundingClientRect(); return { x: sentuh.x - r.left, y: sentuh.y - r.top };
  }
  var JEDA = { langkah: 110, besar: 450, menang: 2500, ketuk: 90 };
  function jalankan(apa) {
    var f = lapis && DUNIA[id][apa], kini = Date.now(); if (!f || !bingkai.isConnected || doc.hidden || R.ringan()) return;
    if (kini - (terakhir[apa] || 0) < JEDA[apa]) return; terakhir[apa] = kini;
    var u = ukur(); if (u.w) f(titik(), u);
  }
  // "detik" = hitungan akhir jam.js: bunyinya sama dengan langkah, tetapi bukan langkah.
  ["tik", "taruh", "bagus", "menang"].forEach(function (b) {
    var asli = R.Bunyi[b]; R.Bunyi[b] = function () { asli.apply(this, arguments); var a = arguments[1] !== "detik" && reaksi(b, !!titik()); if (a) jalankan(a); };
  });
  doc.addEventListener("pointerdown", function (e) {
    if (!bingkai || !bingkai.contains(e.target)) { sentuh = null; return; }
    sentuh = { x: e.clientX, y: e.clientY, w: Date.now() }; jalankan("ketuk");
  }, { capture: true, passive: true });
  // berhenti saat tab tersembunyi atau papan tidak terlihat di layar
  var terlihat = true;
  function jeda() { doc.documentElement.classList.toggle("dn-jeda", doc.hidden || !terlihat); }
  var pantau = g.IntersectionObserver ? new IntersectionObserver(function (x) { terlihat = x[x.length - 1].isIntersecting; jeda(); }) : null;
  doc.addEventListener("visibilitychange", jeda);
  // game menggambar ulang layarnya (lobi <-> main, atau papan baru): dunia dipasang lagi di bingkai yang baru
  var app = doc.getElementById("app"); if (app && g.MutationObserver) new MutationObserver(pasang).observe(app, { childList: true, subtree: true });
  g.GameArena = { atur: atur };
})(typeof window !== "undefined" ? window : globalThis);
