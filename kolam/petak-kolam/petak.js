/* Petak Kolam: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (PetakInti), rangka bersama di ../game-bersama/rangka.js.
   Papan = kisi selang-seling: titik, garis (tombol), petak. Garis tipis sulit diketuk di HP, jadi mengetuk DI DALAM petak
   juga menarik garis: yang ditarik adalah sisi kosong yang paling dekat dengan jari. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.PetakInti, app = document.getElementById("app");
  /* Set garis + arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Set garis mengganti garis dan isi petak, arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".pk-bingkai",
    grup: [{ kunci: "pk-set", awalan: "pk-set-", sebutan: "Set garis", daftar: [
      { id: "teratai", nama: "Kolam Teratai", tingkat: "Bawaan", butuh: 0, efek: "Pematang kolam, petaknya berisi teratai." },
      { id: "teh", nama: "Kebun Teh", tingkat: "Bagus", butuh: 3, efek: "Pagar bambu, petaknya berisi cup dan teko." },
      { id: "lampion", nama: "Malam Lampion", tingkat: "Langka", butuh: 30, efek: "Tali emas, petaknya berisi lampion bulat dan kotak." }
    ], contoh: function () { return '<b class="pk-kotak pk-milik pk-w1">' + DAUN + '</b><b class="pk-garis pk-v pk-ada"></b><b class="pk-kotak pk-milik pk-w2">' + DAUN + '</b><b class="pk-garis pk-h pk-ada"></b>'; } },
      { kunci: "pk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "pk-efek", daftar: KOS.EFEK } });
  var JUDUL = "Petak Kolam";
  var K_SIMPAN = "pk-simpan", K_REKOR = "pk-rekor", K_TUTOR = "pk-tutor", K_ATUR = "pk-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "merah", "emas"];
  var G = null;             // { mode: "komputer"|"berdua", level, s }  — lawan komputer: kamu = pemain 1 (jalan duluan)
  var view = "lobi", sibuk = false, sesi = 0, pesan = "";
  var elG = [], elK = [], elStatus, elPesan, elPemain, hPetunjuk = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // Tanda petak milik pemain: daun teratai berwarna (warna dari kelas .pk-w1 / .pk-w2 di petak.css).
  var DAUN_ISI = '<path class="dn-bayang" d="M21.6 22.8L34.8 15.8A15 15 0 1 1 30.2 10.5z"/><path class="dn-daun" d="M20 21L33.2 14A15 15 0 1 1 28.6 8.7z"/>' +
    '<path class="dn-urat" d="M20 21L9 12M20 21L5.5 23M20 21L13 34M20 21L27 34M20 21L34.5 24"/>' +
    '<g class="dn-bunga"><circle cx="13" cy="15.6" r="3"/><circle cx="9.4" cy="20" r="3"/><circle cx="16.6" cy="20" r="3"/><circle cx="11" cy="24" r="3"/><circle cx="15.4" cy="24" r="3"/></g><circle class="dn-inti" cx="13" cy="20.6" r="2.2"/>';
  // Set lain: benda pemain 1 dan 2 berbeda bentuk (bukan hanya beda warna). Semua ada di satu SVG, yang tampil dipilih kelas pk-set-* dan pk-w1 / pk-w2 di petak.css.
  DAUN_ISI = '<g class="pk-g1">' + DAUN_ISI + '</g><g class="pk-g2"><g class="pk-satu"><path class="dn-tali" d="M23 9l3-8h6"/><path class="dn-daun" d="M7 11h26l-3.500 27H10.500z"/><path class="dn-krem" d="M5 7h30v5.500H5zM10.500 19h19l-1.200 10H11.700z"/><path class="dn-tinta" d="M15 27c0-5 3-7 10-7 0 5-4 8-10 7z"/></g>' +
    '<g class="pk-dua"><path class="dn-tali" d="M8 17C-2 15-2 31 9 31"/><path class="dn-daun" d="M30 26c5-2 3-9 9-11l1 3c-4 3-2 13-10 16z"/><path class="dn-daun" d="M20 11c9 0 14 6 14 14 0 7-3 12-14 12S6 32 6 25s5-14 14-14z"/><path class="dn-krem" d="M10 13c3-4 6-5 10-5s7 1 10 5z"/><circle class="dn-krem" cx="20" cy="5" r="3"/><path class="dn-tinta" d="M14 28c0-5 4-8 12-8 0 6-5 10-12 8z"/></g></g>' +
    '<g class="pk-g3"><path class="dn-tali" d="M20 0v5M20 34v6"/><g class="pk-satu"><ellipse class="dn-daun" cx="20" cy="19.500" rx="17" ry="14"/><path class="dn-urat" d="M12 7.500c-5 7-5 17 0 24M28 7.500c5 7 5 17 0 24M20 6v27"/></g><g class="pk-dua"><path class="dn-daun" d="M7 7h26l3 25H4z"/><path class="dn-urat" d="M16 7l-2 25M24 7l2 25M6 19h28"/></g><path class="dn-krem" d="M12 3h16v5H12zM12 31h16v5H12z"/></g>';
  var DAUN = '<svg viewBox="0 0 40 40" aria-hidden="true">' + DAUN_ISI + '</svg>';

  /* ---------- teks ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: I.CONFIG.ukuran.indexOf(a.n) >= 0 ? a.n : 4 }; }
  // sebutan pemain mengikuti benda di set yang dipakai, supaya teks cocok dengan gambarnya
  function benda(p) { var c = document.body.classList; return c.contains("pk-set-teh") ? ["", "Cup", "Teko"][p] : c.contains("pk-set-lampion") ? "Lampion" : "Teratai"; }
  function nama(p) { return G.mode === "komputer" ? (p === 1 ? "Kamu" : "Komputer") : benda(p) + " " + WARNA[p]; }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === 1); }
  function tempatGaris(e) {
    var n = G.s.n, H = n * (n + 1);
    return e < H ? "Garis mendatar, baris " + (Math.floor(e / n) + 1) + ", kolom " + (e % n + 1) : "Garis tegak, baris " + (Math.floor((e - H) / (n + 1)) + 1) + ", kolom " + ((e - H) % (n + 1) + 1);
  }
  function teksGiliran() {
    if (G.s.selesai) return "Permainan selesai";
    if (G.mode === "berdua") return "Giliran " + nama(G.s.giliran).toLowerCase() + ". Ketuk satu garis.";
    return G.s.giliran === 1 ? "Giliranmu. Ketuk satu garis." : "Komputer menarik garis…";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, n: G.s.n, langkah: G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua") || I.CONFIG.ukuran.indexOf(d.n) < 0) return null;
    var s = I.dariLangkah(d.n, d.langkah); // daftar garis rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", s: s };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · " + d.s.skor[1] + " lawan " + d.s.skor[2] + "</span></button></div>";
    var KET = { mudah: "Komputer sering asal tarik. Cocok untuk belajar.", sedang: "Komputer tidak mau memberi petak gratis." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    var ukuran = I.CONFIG.ukuran.map(function (n) {
      return '<button type="button" class="btn ghost sm" data-aksi="papan" data-n="' + n + '" aria-pressed="' + (a.n === n) + '">' + n * n + ' petak</button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Merah jalan duluan, lalu gantian.</span></button></div>' +
      '<h2 id="pk-a1">Besar kolam</h2><div class="gm-alat" role="group" aria-labelledby="pk-a1">' + ukuran + '</div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulai(mode, level) {
    var jalan = function () { R.gerbang("petak-kolam").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", s: I.baru(atur().n) }; pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var n = G.s.n, H = n * (n + 1), isi = "", gr, gc;
    for (gr = 0; gr <= 2 * n; gr++) for (gc = 0; gc <= 2 * n; gc++) {
      if (gr % 2 === 0 && gc % 2 === 0) isi += '<i class="pk-titik" aria-hidden="true"></i>';
      else if (gr % 2 === 0) isi += '<button type="button" class="pk-garis pk-h" data-e="' + (gr / 2 * n + (gc - 1) / 2) + '"></button>';
      else if (gc % 2 === 0) isi += '<button type="button" class="pk-garis pk-v" data-e="' + (H + (gr - 1) / 2 * (n + 1) + gc / 2) + '"></button>';
      else isi += '<div class="pk-kotak" data-k="' + ((gr - 1) / 2 * n + (gc - 1) / 2) + '"></div>';
    }
    var chip = function (p) { return '<li data-p="' + p + '" class="pk-w' + p + '">' + DAUN + '<b></b><span class="pk-skor">0</span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="pk-meja">' +
      '<p class="pk-status" id="pk-status"></p>' +
      '<section class="card gm-hasil" id="pk-hasil" hidden></section>' +
      '<div class="pk-bingkai"><div class="pk-papan" id="pk-papan" role="group" aria-label="Kolam ' + n + ' kali ' + n + ' petak" style="--n:' + n + '">' + isi + '</div></div>' +
      '<div class="pk-sisi">' +
      '<ul class="pk-pemain" id="pk-pemain" aria-label="Pemain dan jumlah petak">' + chip(1) + chip(2) + '</ul>' +
      '<p class="pk-pesan small" id="pk-pesan"></p>' +
      '<div class="gm-alat" id="pk-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div></div>';
    elG = []; elK = [];
    app.querySelectorAll(".pk-garis").forEach(function (e) { elG[+e.dataset.e] = e; });
    app.querySelectorAll(".pk-kotak").forEach(function (e) { elK[+e.dataset.k] = e; });
    elStatus = document.getElementById("pk-status"); elPesan = document.getElementById("pk-pesan"); elPemain = document.getElementById("pk-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { li.querySelector("b").textContent = nama(+li.dataset.p); });
    segarSemua(); R.catat("petak-kolam");
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  function terakhir() { return G.s.langkah.length ? G.s.langkah[G.s.langkah.length - 1] : -1; }
  function segarGaris(e, baru) {
    if (e < 0) return;
    var el = elG[e], ada = G.s.garis[e];
    el.className = "pk-garis " + (e < G.s.n * (G.s.n + 1) ? "pk-h" : "pk-v") + (ada ? " pk-ada" : "") + (e === terakhir() ? " pk-akhir" : "") + (baru ? " pk-baru" : "");
    el.setAttribute("aria-label", tempatGaris(e) + (ada ? ", sudah ditarik" : ", kosong"));
    el.setAttribute("aria-disabled", ada || !giliranku() || sibuk ? "true" : "false");
  }
  function segarKotak(k, baru) {
    var el = elK[k], p = G.s.kotak[k];
    el.className = "pk-kotak" + (p ? " pk-milik pk-w" + p : "") + (baru ? " pk-baru" : "");
    el.innerHTML = p ? DAUN + (baru ? '<i class="pk-riak"></i><i class="pk-riak pk-riak2"></i><i class="pk-kunci"></i>' : "") : "";
  }
  function segarSemua() { var i; for (i = 0; i < elG.length; i++) segarGaris(i); for (i = 0; i < elK.length; i++) segarKotak(i); status(); }
  function status(teks) {
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li) {
      var p = +li.dataset.p, aktif = !G.s.selesai && p === G.s.giliran, sk = li.querySelector(".pk-skor");
      li.classList.toggle("pk-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      if (sk.textContent !== String(G.s.skor[p])) {
        sk.textContent = G.s.skor[p];
        if (!R.ringan() && !diam() && sk.animate) sk.animate([{ transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
      }
      sk.setAttribute("aria-label", G.s.skor[p] + " petak");
    });
    var u = app.querySelector('[data-aksi="urung"]');
    if (u) u.disabled = sibuk || !G.s.langkah.length || (G.mode === "komputer" && (G.s.giliran !== 1 || G.s.oleh.indexOf(1) < 0));
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || !giliranku();
  }

  /* ---------- alur main ---------- */
  // Ketukan di dalam petak: tarik sisi kosong yang paling dekat dengan jari.
  function sisiTerdekat(kotak, ev) {
    var r = kotak.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    var jarak = [y, 1 - y, x, 1 - x], sisi = I.sisi(G.s.n, +kotak.dataset.k), urut = [0, 1, 2, 3].sort(function (a, b) { return jarak[a] - jarak[b]; });
    for (var i = 0; i < 4; i++) if (!G.s.garis[sisi[urut[i]]]) return sisi[urut[i]];
    return -1;
  }
  function ketuk(e) {
    if (sibuk || !G || !giliranku()) return;
    if (e < 0 || G.s.garis[e]) { R.Bunyi.salah(); return; }
    tarik(e);
  }
  function tarik(e) {
    var lama = terakhir(), h = I.tarik(G.s, e), gerak = !diam() && !R.ringan();
    if (!h.ok) return;
    hapusPetunjuk(); simpan();
    segarGaris(lama); segarGaris(e, gerak);
    h.kotak.forEach(function (k) { segarKotak(k, gerak); });
    if (h.kotak.length) { R.Bunyi.bagus(); pesan = nama(h.pemain) + " menutup " + h.kotak.length + " petak" + (h.lagi ? ", jadi jalan lagi." : "."); }
    else { R.Bunyi.taruh(G.s.langkah.length); pesan = ""; }
    if (h.selesai) return selesai();
    for (var i = 0; i < elG.length; i++) if (!G.s.garis[i]) elG[i].setAttribute("aria-disabled", giliranku() ? "false" : "true");
    status(); R.umumkan(nama(h.pemain) + ": " + tempatGaris(e).toLowerCase() + ". " + pesan + " " + teksGiliran());
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  // Komputer bisa jalan beberapa kali berturut-turut (tiap menutup petak); tiap garis diberi jeda supaya bisa diikuti mata.
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; status();
    tunggu(R.ringan() ? 260 : 560).then(function () {
      if (tanda !== sesi || !G) return;
      sibuk = false; tarik(I.langkahKomputer(G.s, G.level));
    });
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); elG.forEach(function (e) { e.classList.remove("pk-petunjuk"); }); }
  function petunjuk() {
    if (sibuk || !giliranku()) return;
    var e = I.langkahKomputer(G.s, "sedang");
    hapusPetunjuk(); elG[e].classList.add("pk-petunjuk"); R.Bunyi.tik(); elG[e].focus({ preventScroll: true });
    R.umumkan("Coba " + tempatGaris(e).toLowerCase() + ".");
    hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }
  function urung() {
    if (sibuk) return;
    var s = I.urungkan(G.s, G.mode === "komputer" ? 1 : 0); if (!s) return;
    G.s = s; pesan = G.mode === "komputer" ? "Garis terakhirmu dibatalkan." : "Garis terakhir dibatalkan.";
    simpan(); segarSemua(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai() {
    var kotak = document.getElementById("pk-hasil"), w = I.pemenang(G.s), a = G.s.skor[1], b = G.s.skor[2], tanda = sesi;
    var manusia = G.mode === "berdua" || w === 1;
    var judul = !w ? "Seri" : nama(w) + " menang";
    var ket = !w ? "Petaknya sama banyak." : G.mode === "komputer" && !manusia ? "Selisih " + (b - a) + " petak. Coba sekali lagi?" : "Selisih " + Math.abs(a - b) + " petak.";
    R.hapus(K_SIMPAN); sibuk = true;
    elG.forEach(function (e) { e.setAttribute("aria-disabled", "true"); });
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 1) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("pk-alat").hidden = true; pesan = ""; status("Semua petak tertutup");
    tunggu(diam() ? 0 : R.ringan() ? 250 : 700).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor", a + " : " + b), R.el("p", "small muted", ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + a + " lawan " + b + ".");
      if (!w) R.hibur(kotak, true); else if (manusia) R.rayakan(kotak); else R.hibur(kotak); if (w && manusia && G.mode === "komputer") R.juara("petak-kolam", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // kisi 3 x 2 petak; garis = daftar "h/v baris kolom", petak = daftar [baris, kolom, warna]
  function mini(garis, petak, sorot) {
    var s = "", X = function (c) { return 55 + c * 70; }, Y = function (r) { return 20 + r * 70; }, r, c;
    petak.forEach(function (p) { s += '<rect class="tu-air" x="' + X(p[1]) + '" y="' + Y(p[0]) + '" width="70" height="70"/><g class="pk-w' + p[2] + '" transform="translate(' + (X(p[1]) + 9) + " " + (Y(p[0]) + 9) + ') scale(1.3)">' + DAUN_ISI + '</g>'; });
    var satu = function (g, kelas) { var a = g.split(" "), rr = +a[1], cc = +a[2]; return '<path class="' + kelas + '" d="M' + X(cc) + " " + Y(rr) + (a[0] === "h" ? "h70" : "v70") + '"/>'; };
    for (r = 0; r <= 2; r++) for (c = 0; c < 3; c++) s += satu("h " + r + " " + c, "tu-kosong");
    for (r = 0; r < 2; r++) for (c = 0; c <= 3; c++) s += satu("v " + r + " " + c, "tu-kosong");
    garis.forEach(function (g) { s += satu(g, "tu-ada"); });
    (sorot || []).forEach(function (g) { s += satu(g, "tu-sorot"); });
    for (r = 0; r <= 2; r++) for (c = 0; c <= 3; c++) s += '<circle class="tu-titik" cx="' + X(c) + '" cy="' + Y(r) + '" r="6"/>';
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Tarik satu garis", teks: "Ketuk satu garis di antara dua titik.", rinci: ["Pemain bergantian.", "Boleh juga mengetuk di dalam petak, dekat sisi yang kamu mau."],
      gambar: mini(["h 0 0", "v 0 2", "h 2 1"], [], ["v 1 1"]) },
    { judul: "Tutup sisi keempat, petak jadi milikmu", teks: "Dapat petak, kamu wajib jalan sekali lagi.", rinci: ["Petak menjadi milik orang yang menarik garis keempatnya."],
      gambar: mini(["h 0 1", "v 0 1", "h 1 1", "h 2 0", "v 1 3"], [[0, 1, 1]], ["v 0 2"]) },
    { judul: "Jangan beri sisi ketiga", teks: "Petak bersisi tiga tinggal ditutup lawan.", rinci: ["Petak terbanyak saat semua garis terisi, menang."],
      gambar: mini(["h 0 0", "v 0 0", "h 1 0", "h 0 2", "v 0 3", "h 2 1", "h 2 2"], [[0, 0, 2]], ["h 1 2"]) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") {
      var g = e.target.closest(".pk-garis"); if (g) { ketuk(+g.dataset.e); return; }
      var k = e.target.closest(".pk-kotak"); if (k) { if (!G.s.kotak[+k.dataset.k]) ketuk(sisiTerdekat(k, e)); return; }
    }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "papan") { R.simpan(K_ATUR, { n: +b.dataset.n }); R.Bunyi.tik(); lobi(); app.querySelector('[data-aksi="papan"][aria-pressed="true"]').focus(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua garis dihapus.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("petak-kolam").then(function (boleh) { if (!boleh) return; G = { mode: G.mode, level: G.level, s: I.baru(G.s.n) }; pesan = ""; simpan(); bukaMain(); }); });
    else if (a === "lagi") R.gerbang("petak-kolam").then(function (boleh) { if (!boleh) return; G = { mode: G.mode, level: G.level, s: I.baru(G.s.n) }; pesan = ""; simpan(); bukaMain(); });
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
