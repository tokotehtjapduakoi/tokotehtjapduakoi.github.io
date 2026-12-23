/* Dam Koi: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (DamInti), rangka bersama di ../game-bersama/rangka.js.
   Papan = 64 petak (petak gelap = tombol) + satu lapis bidak di atasnya. Bidak digeser dengan translate dalam persen ukurannya
   sendiri (1 bidak = 1 petak), jadi meluncur tanpa menghitung ulang saat HP diputar. Dua ketukan: bidak, lalu petak tujuan. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.DamInti, app = document.getElementById("app");
  var JUDUL = "Dam Koi";
  var K_SIMPAN = "dm-simpan", K_REKOR = "dm-rekor", K_TUTOR = "dm-tutor";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "merah", "emas"];
  var G = null;             // { mode: "komputer"|"berdua", level, s }  — lawan komputer: kamu = pemain 1 (merah, di bawah, jalan duluan)
  var view = "lobi", sibuk = false, sesi = 0, pesan = "", pilih = -1, petunjukKe = -1;
  var elS = [], elB = {}, elLapis, elStatus, elPesan, elPemain, elAtas = null;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // Bidak: cakram bercap koi merek. Merah = cakram krem bercincin merah + koi gelap; emas = cakram hijau bercincin emas + koi terang
  // (gambar asli dari assets/koi, dipilih lewat kelas .dm-w1 / .dm-w2 di dam.css). Raja = koi mengecil + mahkota di atasnya.
  var KOI = '" href="../../assets/koi/logo-koi-', KOTAK = '.webp" x="6" y="10" width="28" height="20"/>';
  // Set Polos (bawaan): cakram berbunga teratai enam kelopak. Dua bentuk digambar sekaligus; dam.css memperlihatkan satu saja.
  var KELOPAK = [0, 60, 120, 180, 240, 300].map(function (a) { return '<ellipse cx="20" cy="13.4" rx="3" ry="5.4" transform="rotate(' + a + ' 20 20)"/>'; }).join("");
  var BIDAK_ISI = '<circle class="bd-bayang" cx="20" cy="22.6" r="16.4"/><circle class="bd-badan" cx="20" cy="20" r="16.4"/><g class="bd-s-polos"><circle class="bd-alur" cx="20" cy="20" r="12.6"/><g class="bd-kelopak">' + KELOPAK + '<circle class="bd-inti" cx="20" cy="20" r="2.8"/></g>' +
    '<g class="bd-ml"><circle class="bd-cincin" cx="20" cy="20" r="12.6"/><path d="M11.6 26.4L9.6 14.6l5.6 4.4L20 11.4l4.8 7.6 5.6-4.4-2 11.8z"/></g></g>' +
    '<g class="bd-s-koi"><circle class="bd-alur2" cx="20" cy="20" r="14.6"/><g class="bd-koi"><image class="bd-k1' + KOI + 'gelap' + KOTAK + '<image class="bd-k2' + KOI + 'terang' + KOTAK + '</g>' +
    '<g class="bd-mahkota"><path transform="translate(20 4.5) scale(.62) translate(-20 -11.4)" d="M11.6 26.4L9.6 14.6l5.6 4.4L20 11.4l4.8 7.6 5.6-4.4-2 11.8z"/></g></g>';
  var BIDAK = '<svg viewBox="0 0 40 40" aria-hidden="true">' + BIDAK_ISI + '</svg>';
  /* Set bidak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). Warna dan bentuk tiap set di CSS (.dm-b-<id>). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Bidak mengganti bentuk dan warnanya. Efek gerak membuat langkah lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".dm-bingkai",
    grup: [{ kunci: "dm-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena },
      { kunci: "dm-bidak", awalan: "dm-b-", sebutan: "Bidak", daftar: [
    { id: "polos", nama: "Polos", tingkat: "Bawaan", butuh: 0, efek: "Cakram merah dan emas berbunga teratai." },
    { id: "koi", nama: "Koi", tingkat: "Bagus", butuh: 3, efek: "Cakram bercap koi merah dan koi emas." },
    { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Cakram koi berlapis gading dan pernis hitam, bercincin emas." }
  ],
    contoh: function () { return '<b class="dm-w1">' + BIDAK + '</b><b class="dm-w2">' + BIDAK + '</b>'; } }],
    efek: { kunci: "dm-efek", daftar: KOS.EFEK } });


  /* ---------- teks ---------- */
  function nama(p) { return G.mode === "komputer" ? (p === 1 ? "Kamu" : "Komputer") : p === 1 ? "Merah" : "Emas"; }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === 1); }
  function tempat(sq) { return "baris " + ((sq >> 3) + 1) + ", kolom " + ((sq & 7) + 1); }
  function isiPetak(v) { return v ? (I.raja(v) ? "Raja " : "bidak ") + WARNA[I.pemilik(v)] : "kosong"; }
  function teksGiliran(wajib) {
    if (G.s.selesai) return "Permainan selesai";
    if (G.mode === "komputer" && G.s.giliran === 2) return "Komputer jalan…";
    var awal = G.mode === "berdua" ? "Giliran " + WARNA[G.s.giliran] + ". " : "";
    if (G.s.rantai >= 0) return awal + "Makan lagi dengan bidak yang sama.";
    if (wajib) return awal + "Harus makan." + (awal ? "" : " Ketuk bidak yang menyala.");
    return awal || "Giliranmu. Ketuk bidakmu.";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, langkah: G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua")) return null;
    var s = I.dariLangkah(d.langkah); // daftar langkah rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", s: s };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "", n;
    if (d) {
      n = I.hitung(d.s.papan);
      lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
        (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · bidak " + n[1] + " lawan " + n[2] + "</span></button></div>";
    }
    var KET = { mudah: "Komputer jalan asal saja. Cocok untuk belajar.", sedang: "Komputer berpikir beberapa langkah ke depan." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Merah di bawah dan jalan duluan, lalu gantian.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function gameBaru(mode, level) { R.gerbang("dam").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", s: I.baru() }; pesan = ""; simpan(); bukaMain(); }); }
  function mulai(mode, level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) gameBaru(mode, level); });
    else gameBaru(mode, level);
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var isi = "", sq;
    for (sq = 0; sq < 64; sq++) isi += ((sq >> 3) + sq) & 1 ? '<button type="button" class="dm-sel" data-s="' + sq + '"></button>' : '<i class="dm-terang" aria-hidden="true"></i>';
    var chip = function (p) { return '<li data-p="' + p + '" class="dm-w' + p + '">' + BIDAK + '<b></b><span class="dm-skor">12</span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="dm-meja">' +
      '<p class="dm-status" id="dm-status"></p>' +
      '<section class="card gm-hasil" id="dm-hasil" hidden></section>' +
      '<div class="dm-bingkai"><div class="dm-papan" id="dm-papan" role="group" aria-label="Papan dam, 8 kali 8 petak">' + isi + '<div class="dm-lapis" id="dm-lapis" aria-hidden="true"></div></div></div>' +
      '<div class="dm-sisi">' +
      '<ul class="dm-pemain" id="dm-pemain" aria-label="Pemain dan sisa bidak">' + chip(2) + chip(1) + '</ul>' +
      '<p class="dm-pesan small" id="dm-pesan"></p>' +
      '<div class="gm-alat" id="dm-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div></div>';
    elS = [];
    app.querySelectorAll(".dm-sel").forEach(function (e) { elS[+e.dataset.s] = e; });
    elLapis = document.getElementById("dm-lapis");
    elStatus = document.getElementById("dm-status"); elPesan = document.getElementById("dm-pesan"); elPemain = document.getElementById("dm-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { li.querySelector("b").textContent = nama(+li.dataset.p); });
    gambarBidak(); segar(); R.catat("dam");
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  function taruh(el, sq) { el.style.transform = "translate(" + (sq & 7) * 100 + "%," + (sq >> 3) * 100 + "%)"; }
  function gambarBidak() {
    elLapis.innerHTML = ""; elB = {}; elAtas = null; pilih = -1; petunjukKe = -1;
    G.s.papan.forEach(function (v, sq) {
      if (!v) return;
      var el = R.el("div", "dm-bidak dm-w" + I.pemilik(v) + (I.raja(v) ? " dm-raja" : ""));
      el.innerHTML = BIDAK; taruh(el, sq); elLapis.appendChild(el); elB[sq] = el;
    });
  }
  // Segarkan sorotan, label, status. Bidak yang menyala = bidak yang wajib makan; titik = petak tujuan bidak yang dipilih.
  function segar(teks) {
    var s = G.s, aku = giliranku() && !sibuk, ms = aku ? I.langkahSah(s) : [], wajib = ms.length > 0 && ms[0].makan >= 0;
    if (!aku) pilih = -1; else if (s.rantai >= 0) pilih = s.rantai;
    var akhir = s.langkah.length ? s.langkah[s.langkah.length - 1] : -1, bisa = {}, tuju = {};
    ms.forEach(function (m) { bisa[m.dari] = 1; if (m.dari === pilih) tuju[m.ke] = 1; });
    elS.forEach(function (el, sq) {
      var v = s.papan[sq], b = elB[sq];
      el.className = "dm-sel" + (tuju[sq] ? " dm-tuju" : "") + (sq === petunjukKe && tuju[sq] ? " dm-petunjuk" : "") + (akhir >= 0 && (sq === (akhir >> 6) || sq === (akhir & 63)) ? " dm-akhir" : "");
      el.setAttribute("aria-label", "Petak " + tempat(sq) + ", " + isiPetak(v) + (tuju[sq] ? ", bisa dituju" : bisa[sq] && wajib ? ", harus makan" : ""));
      el.setAttribute("aria-disabled", tuju[sq] || bisa[sq] ? "false" : "true");
      if (sq === pilih) el.setAttribute("aria-pressed", "true"); else el.removeAttribute("aria-pressed");
      if (b) { b.classList.toggle("dm-nyala", !!(wajib && bisa[sq] && sq !== pilih)); b.classList.toggle("dm-pilih", sq === pilih); }
    });
    elStatus.textContent = teks || teksGiliran(wajib); elPesan.textContent = pesan;
    var n = I.hitung(s.papan);
    elPemain.querySelectorAll("li").forEach(function (li) {
      var p = +li.dataset.p, aktif = !s.selesai && p === s.giliran, sk = li.querySelector(".dm-skor");
      li.classList.toggle("dm-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      if (sk.textContent !== String(n[p])) {
        sk.textContent = n[p];
        if (!R.ringan() && !diam() && sk.animate) sk.animate([{ transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
      }
      sk.setAttribute("aria-label", "sisa " + n[p] + " bidak");
    });
    var u = app.querySelector('[data-aksi="urung"]');
    if (u) u.disabled = sibuk || !s.langkah.length || (G.mode === "komputer" && (s.giliran !== 1 || s.oleh.indexOf(1) < 0));
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = !aku;
  }

  /* ---------- alur main ---------- */
  function ketuk(sq) {
    if (sibuk || !G || !giliranku()) return;
    var s = G.s, ms = I.langkahSah(s);
    if (pilih >= 0 && ms.some(function (m) { return m.dari === pilih && m.ke === sq; })) { jalan(pilih, sq); return; }
    if (I.pemilik(s.papan[sq]) === s.giliran) {
      if (ms.some(function (m) { return m.dari === sq; })) { pilih = sq; petunjukKe = -1; pesan = ""; R.Bunyi.tik(); }
      else { pesan = ms[0].makan >= 0 ? "Harus makan. Pakai bidak yang menyala." : "Bidak ini belum bisa jalan."; R.Bunyi.salah(); R.umumkan(pesan); }
      segar(); return;
    }
    if (pilih >= 0 && s.rantai < 0) { pilih = -1; petunjukKe = -1; segar(); }
  }
  function jalan(dari, ke) {
    var h = I.jalan(G.s, dari, ke), gerak = !diam() && !R.ringan();
    if (!h.ok) return;
    petunjukKe = -1; simpan();
    var el = elB[dari]; delete elB[dari]; elB[ke] = el;
    if (elAtas) elAtas.classList.remove("dm-atas");
    elAtas = el; el.classList.add("dm-atas"); taruh(el, ke);
    if (h.makan >= 0) {
      var mati = elB[h.makan]; delete elB[h.makan];
      mati.classList.add("dm-mati"); setTimeout(function () { mati.remove(); }, gerak ? 520 : 0);
      R.Bunyi.bagus();
    } else R.Bunyi.taruh(G.s.langkah.length);
    if (h.naik) { el.classList.add("dm-raja"); if (gerak) { el.classList.add("dm-kilau"); setTimeout(function () { el.classList.remove("dm-kilau"); }, 950); } }
    pilih = -1;
    pesan = h.naik ? nama(h.pemain) + " dapat Raja. Raja boleh jalan mundur." : h.makan >= 0 ? nama(h.pemain) + " makan satu bidak" + (h.lagi ? ", lanjut makan lagi." : ".") : "";
    if (h.selesai) { segar(); return selesai(); }
    segar();
    R.umumkan(nama(h.pemain) + ": " + tempat(dari) + " ke " + tempat(ke) + ". " + pesan + " " + elStatus.textContent);
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  // Komputer bisa jalan beberapa kali berturut-turut (makan beruntun); tiap lompatan diberi jeda supaya bisa diikuti mata.
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; segar();
    tunggu(R.ringan() ? 280 : 620).then(function () {
      if (tanda !== sesi || !G) return;
      var m = I.langkahKomputer(G.s, G.level);
      sibuk = false; if (m) jalan(m.dari, m.ke);
    });
  }
  function petunjuk() {
    if (sibuk || !giliranku()) return;
    var m = I.langkahKomputer(G.s, "sedang"); if (!m) return;
    pilih = m.dari; petunjukKe = m.ke; pesan = "Coba bidak yang terangkat ke petak yang berkedip."; R.Bunyi.tik(); segar();
    elS[m.ke].focus({ preventScroll: true });
    R.umumkan("Coba dari " + tempat(m.dari) + " ke " + tempat(m.ke) + ".");
  }
  function urung() {
    if (sibuk) return;
    var s = I.urungkan(G.s, G.mode === "komputer" ? 1 : 0); if (!s) return;
    G.s = s; pesan = G.mode === "komputer" ? "Langkah terakhirmu dibatalkan." : "Langkah terakhir dibatalkan.";
    simpan(); gambarBidak(); segar(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai() {
    var kotak = document.getElementById("dm-hasil"), s = G.s, w = s.pemenang, n = I.hitung(s.papan), tanda = sesi;
    var manusia = G.mode === "berdua" || w === 1;
    var judul = !w ? "Seri" : nama(w) + " menang";
    var kalah = w ? (G.mode === "komputer" ? (w === 1 ? "komputer" : "kamu") : WARNA[3 - w]) : "";
    var ket = !w ? "Sudah 40 langkah tanpa makan dan tanpa bidak biasa maju." :
      (s.sebab === "habis" ? "Semua bidak " + kalah + " habis dimakan." : "Bidak " + kalah + " tidak bisa jalan lagi.") + (G.mode === "komputer" && !manusia ? " Coba sekali lagi?" : "");
    R.hapus(K_SIMPAN); sibuk = true;
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 1) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("dm-alat").hidden = true; pesan = ""; segar("Permainan selesai");
    tunggu(diam() ? 0 : R.ringan() ? 250 : 800).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor", n[1] + " : " + n[2]), R.el("p", "small muted", "Sisa bidak merah dan emas. " + ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + ket);
      if (!w) R.Bunyi.tik(); else if (manusia) R.rayakan(kotak); else R.Bunyi.kalah(); if (w && manusia && G.mode === "komputer") R.juara("dam", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // potongan papan 5 x 3 petak; bidak = [baris, kolom, pemain, raja], panah = [baris, kolom, baris, kolom]
  function mini(bidak, panah) {
    var s = "", X = function (c) { return 10 + c * 60; }, Y = function (r) { return r * 60; }, r, c;
    for (r = 0; r < 3; r++) for (c = 0; c < 5; c++) s += '<rect class="' + ((r + c) & 1 ? "tu-gelap" : "tu-terang") + '" x="' + X(c) + '" y="' + Y(r) + '" width="60" height="60"/>';
    panah.forEach(function (p) {
      s += '<path class="tu-panah" d="M' + (X(p[1]) + 30) + " " + (Y(p[0]) + 30) + "L" + (X(p[3]) + 30) + " " + (Y(p[2]) + 30) + '"/><circle class="tu-tuju" cx="' + (X(p[3]) + 30) + '" cy="' + (Y(p[2]) + 30) + '" r="9"/>';
    });
    bidak.forEach(function (b) { s += '<g class="dm-w' + b[2] + (b[3] ? " dm-raja" : "") + '" transform="translate(' + (X(b[1]) + 4) + " " + (Y(b[0]) + 3) + ') scale(1.3)">' + BIDAK_ISI + '</g>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Jalan serong, maju satu petak", teks: "Tiap pemain punya 12 bidak di petak gelap. Bergantian, ketuk satu bidakmu lalu ketuk petak tujuan yang bertitik. Bidak hanya boleh maju serong satu petak.",
      gambar: mini([[2, 1, 1], [0, 3, 2]], [[2, 1, 1, 0], [2, 1, 1, 2]]) },
    { judul: "Makan itu wajib", teks: "Lompati bidak lawan yang ada tepat di depanmu ke petak kosong di belakangnya, bidak itu keluar dari papan. Kalau bisa makan, kamu harus makan. Kalau sesudahnya bidak yang sama masih bisa makan, lanjutkan dengan bidak itu.",
      gambar: mini([[2, 1, 1], [1, 2, 2]], [[2, 1, 0, 3]]) },
    { judul: "Sampai ujung jadi Raja", teks: "Bidak yang sampai di baris paling ujung menjadi Raja dan diberi mahkota. Raja boleh jalan dan makan ke depan maupun mundur, tetap satu petak.",
      gambar: mini([[1, 2, 1, 1], [0, 1, 2]], [[1, 2, 2, 1], [1, 2, 2, 3], [1, 2, 0, 3]]) },
    { judul: "Menang, kalah, seri", teks: "Kamu menang kalau bidak lawan habis atau tidak ada lagi yang bisa jalan. Permainan seri kalau 40 langkah berturut-turut tidak ada yang makan dan tidak ada bidak biasa yang maju.",
      gambar: mini([[1, 2, 1, 1], [2, 1, 1], [1, 4, 1]], []) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var p = e.target.closest(".dm-sel"); if (p) { ketuk(+p.dataset.s); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua bidak kembali ke tempatnya.", "Mulai ulang", "Batal").then(function (ya) { if (ya) gameBaru(G.mode, G.level); });
    else if (a === "lagi") gameBaru(G.mode, G.level);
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
