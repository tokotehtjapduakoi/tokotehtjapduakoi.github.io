/* Catur Kopitiam: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (CaturInti), rangka bersama di ../game-bersama/rangka.js.
   Papan = 64 tombol petak + satu lapis bidak di atasnya. Bidak digeser dengan translate dalam persen ukurannya sendiri (1 bidak = 1 petak),
   jadi meluncur tanpa menghitung ulang saat HP diputar. Dua ketukan: bidak, lalu petak tujuan. Main Hitam lawan komputer = papan dibalik. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.CaturInti, app = document.getElementById("app");
  var JUDUL = "Catur Kopitiam";
  var K_SIMPAN = "ct-simpan", K_REKOR = "ct-rekor", K_TUTOR = "ct-tutor", K_WARNA = "ct-warna";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "Putih", "Hitam"], NAMA = I.NAMA, HARGA = [0, 1, 3, 3, 5, 9, 0];
  var G = null;             // { mode: "komputer"|"berdua", level, aku: 1|2, s }  — aku = warnaku saat lawan komputer (berdua: 1, papan tidak dibalik)
  var view = "lobi", sibuk = false, sesi = 0, pesan = "", pilih = -1, petunjukKe = -1, mencari = false;
  var elS = [], elB = {}, elStatus, elPesan, elPemain, elLapis, elAtas = null;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  /* ---------- gambar bidak (SVG buatan sendiri, khas toko teh: siluet catur biasa dari benda kopitiam; warna dari kelas .ct-w1 / .ct-w2 di catur.css) ---------- */
  var ALAS = '<path class="bd-badan" d="M9.5 30.5h21a1.5 1.5 0 0 1 1.5 1.5v3H8v-3a1.5 1.5 0 0 1 1.5-1.5z"/><path class="bd-pita" d="M11 32.8h18"/>';
  var CERAT = '<path class="bd-badan" d="M12 27.6c-3.4-.6-4.8-3.2-5.2-6.6l-2.6.7c.5 4.9 3 8.3 7.8 8.8z"/>', GAGANG = '<path class="bd-rinci" d="M27.8 20.6c5.4-.8 5.8 6.6.4 7.2"/>';
  var BENTUK = ["",
    /* Pion: gelas teh tarik berbusa */ '<path class="bd-badan" d="M13 15.5h14l-1.8 15H14.8z"/><path class="bd-emas" d="M13.6 20.2h12.8l-.7 5.6H14.3z"/><path class="bd-badan" d="M12.8 15.5c-1.8-2.6 0-5.2 2.6-5 .6-2.6 3-3.4 4.6-2.2 1.6-1.2 4-.4 4.6 2.2 2.6-.2 4.4 2.4 2.6 5z"/><rect class="bd-badan" x="12" y="14.4" width="16" height="2.4" rx="1.2"/>',
    /* Kuda: koi melompat */ '<path class="bd-emas" d="M24.5 9.5c4 0 6.7 2.5 7 6-1.3.2-2.1 1-2.3 2.3l-.6 2.7z"/><path class="bd-badan" d="M27.5 30.5c2.1-8.5 1.1-17.5-3.9-22.1-4-3.5-11-2-13.3 3.2-.9 2.2-.9 4.3.3 5.6 1.8 1.7 5 1.2 7-.6 1.4 4.4-2.1 8.4-3.6 13.9z"/><path class="bd-emas" d="M14 7.8c3-1.7 6.6-1.3 9.2.8-1.2 2.2-3.6 3.2-6.2 2.6z"/><path class="bd-emas" d="M17.4 18.2c-.4 2.6-2.2 4.6-5.2 5.4 2.2 1.1 4.6.7 6.2-.6z"/><path class="bd-halus" d="M10 15.4h2.4M10.8 17.6c-.9.9-1.3 2-1.1 3.2M13 18.3c-.5.9-.6 1.9-.2 2.9M19.8 11.6c.6 1.7.1 3.5-1.4 5M21.6 17.6a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3.2 0M20 21.4a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3.2 0M18.4 25.2a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3 0"/><circle class="bd-mata" cx="14.6" cy="12.6" r="1.3"/>',
    /* Gajah: lampion bertakik */ '<path class="bd-badan" d="M16 26.4h8c.3 1.8 1.8 3.1 4 4.1H12c2.2-1 3.7-2.3 4-4.1z"/><circle class="bd-badan" cx="20" cy="5.4" r="2"/><path class="bd-badan" d="M20 8c5.6 2.4 8.4 6 8.4 10.2 0 3.6-3.4 5.8-8.4 5.8s-8.4-2.2-8.4-5.8C11.6 14 14.4 10.4 20 8z"/><path class="bd-halus" d="M16.2 11.8c-1.9 3.8-1.9 7.4 0 10.8"/><path class="bd-rinci" d="M24 11.8l-4.4 7"/><rect class="bd-emas" x="17.2" y="7.4" width="5.6" height="2.4" rx="1"/><rect class="bd-emas" x="14.2" y="23.6" width="11.6" height="2.8" rx="1.2"/>',
    /* Benteng: kaleng teh berbibir gerigi */ '<path class="bd-badan" d="M13 14.5h14v16H13z"/><path class="bd-badan" d="M11 7h4.2v3h3V7h3.6v3h3V7H29v7.5H11z"/><rect class="bd-emas" x="16" y="17.8" width="8" height="8.8" rx="1"/><circle class="bd-mata" cx="20" cy="22.2" r="1.7"/>',
    /* Menteri: teko bermahkota bulatan */ CERAT + GAGANG + '<path class="bd-badan" d="M12.5 20h15c3 2.4 3 7.2-1 10.5h-13c-4-3.3-4-8.1-1-10.5z"/><path class="bd-badan" d="M10 9.5l3.2 6 2.3-8 2.6 7.4L20 6.5l1.9 8.4 2.6-7.4 2.3 8 3.2-6-2 9.5H12z"/><rect class="bd-emas" x="11.2" y="18" width="17.6" height="2.6" rx="1.2"/><g class="bd-emas"><circle cx="10" cy="8.6" r="1.7"/><circle cx="15.5" cy="6.3" r="1.7"/><circle cx="20" cy="5.2" r="1.7"/><circle cx="24.5" cy="6.3" r="1.7"/><circle cx="30" cy="8.6" r="1.7"/></g>',
    /* Raja: kendi besar bertanda salib, cap dua koi di perut */ CERAT + GAGANG + '<path class="bd-badan" d="M14 16.5h12c4.5 3.5 4.5 9.5 1 14H13c-3.5-4.5-3.5-10.5 1-14z"/><path class="bd-badan" d="M14.2 16.5c0-5.2 11.6-5.2 11.6 0z"/><rect class="bd-badan" x="13" y="15.3" width="14" height="2.4" rx="1.1"/><path class="bd-emas" d="M18.7 2.8h2.6v2.8h2.9v2.6h-2.9v4h-2.6v-4h-2.9V5.6h2.9z"/><circle class="bd-emas" cx="20" cy="23.8" r="4.2"/><path class="bd-mata" d="M20 19.6a4.2 4.2 0 0 1 0 8.4a2.1 2.1 0 0 1 0-4.2a2.1 2.1 0 0 0 0-4.2z"/>'
  ];
  function isiBidak(t) { return '<ellipse class="bd-bayang" cx="20" cy="36" rx="12.5" ry="2.2"/>' + BENTUK[t] + ALAS; }
  function gambar(t) { return '<svg viewBox="0 0 40 40" aria-hidden="true">' + isiBidak(t) + '</svg>'; }

  /* ---------- teks ---------- */
  function nama(p) { return G.mode === "komputer" ? (p === G.aku ? "Kamu" : "Komputer") : WARNA[p]; }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === G.aku); }
  function tempat(sq) { return "abcdefgh"[sq & 7] + (8 - (sq >> 3)); }
  function isiPetak(v) { return v ? NAMA[I.jenis(v)] + " " + WARNA[I.warna(v)] : "kosong"; }
  function teksGiliran() {
    var s = G.s;
    if (s.selesai) return "Permainan selesai";
    if (G.mode === "komputer") {
      if (s.giliran !== G.aku) return "Komputer berpikir…";
      return s.skak ? "Skak. Rajamu diserang, selamatkan dulu." : "Giliranmu. Ketuk bidakmu.";
    }
    return "Giliran " + WARNA[s.giliran] + "." + (s.skak ? " Skak, selamatkan Raja dulu." : "");
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, aku: G.aku, langkah: G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua")) return null;
    var s = I.dariLangkah(d.langkah); // daftar langkah diputar ulang; rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", aku: d.mode === "komputer" && d.aku === 2 ? 2 : 1, s: s };
  }
  function warnaku() { return R.muat(K_WARNA) === 2 ? 2 : 1; }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "", w = warnaku();
    if (d) {
      lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
        (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] + ", kamu " + WARNA[d.aku] : "Berdua di satu HP") + " · langkah ke-" + (Math.floor(d.s.langkah.length / 2) + 1) + "</span></button></div>";
    }
    var KET = { mudah: "Komputer sering salah langkah. Cocok untuk belajar.", sedang: "Komputer berpikir beberapa langkah ke depan." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2>' +
      '<div class="ct-warna"><span id="ct-warna-l">Warnamu. Putih jalan dulu.</span><div class="seg" role="group" aria-labelledby="ct-warna-l">' +
      [1, 2].map(function (p) { return '<button type="button" data-aksi="warna" data-w="' + p + '" aria-pressed="' + (w === p) + '">' + WARNA[p] + '</button>'; }).join("") + '</div></div>' +
      '<div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Putih di bawah dan jalan dulu, lalu gantian.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Hasil main tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function gameBaru(mode, level, aku) { G = { mode: mode, level: level || "sedang", aku: mode === "komputer" && aku === 2 ? 2 : 1, s: I.baru() }; pesan = ""; simpan(); bukaMain(); }
  function mulai(mode, level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) gameBaru(mode, level, warnaku()); });
    else gameBaru(mode, level, warnaku());
  }

  /* ---------- papan ---------- */
  function balik() { return G.mode === "komputer" && G.aku === 2; }
  function bukaMain() {
    view = "main"; sesi++; sibuk = false; mencari = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var isi = "", v, sq, bawah = G.mode === "komputer" ? G.aku : 1;
    for (v = 0; v < 64; v++) { sq = balik() ? 63 - v : v; isi += '<button type="button" class="ct-sel' + (((sq >> 3) + sq) & 1 ? " ct-gelap" : "") + '" data-s="' + sq + '"></button>'; }
    var chip = function (p) { return '<li data-p="' + p + '" class="ct-w' + p + '">' + gambar(6) + '<b></b><span class="ct-tawanan" data-n="-1"></span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="ct-meja">' +
      '<p class="ct-status" id="ct-status"></p>' +
      '<section class="card gm-hasil" id="ct-hasil" hidden></section>' +
      '<div class="ct-bingkai"><div class="ct-papan" id="ct-papan" role="group" aria-label="Papan catur, 8 kali 8 petak">' + isi + '<div class="ct-lapis" id="ct-lapis" aria-hidden="true"></div></div></div>' +
      '<div class="ct-sisi">' +
      '<ul class="ct-pemain" id="ct-pemain" aria-label="Pemain dan bidak yang sudah dimakan">' + chip(3 - bawah) + chip(bawah) + '</ul>' +
      '<p class="ct-pesan small" id="ct-pesan"></p>' +
      '<div class="gm-alat" id="ct-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      (G.mode === "komputer" ? '<button type="button" class="btn ghost sm" data-aksi="menyerah">Menyerah</button>' : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') +
      '</div></div></div>';
    elS = [];
    app.querySelectorAll(".ct-sel").forEach(function (e) { elS[+e.dataset.s] = e; });
    elLapis = document.getElementById("ct-lapis");
    elStatus = document.getElementById("ct-status"); elPesan = document.getElementById("ct-pesan"); elPemain = document.getElementById("ct-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { var p = +li.dataset.p; li.querySelector("b").textContent = nama(p) + (G.mode === "komputer" ? " (" + WARNA[p] + ")" : ""); });
    gambarBidak(); segar(); R.catat("catur");
    if (G.mode === "komputer" && G.s.giliran !== G.aku) giliranKomputer();
  }
  function taruh(el, sq) { var v = balik() ? 63 - sq : sq; el.style.transform = "translate(" + (v & 7) * 100 + "%," + (v >> 3) * 100 + "%)"; }
  function gambarBidak() {
    elLapis.innerHTML = ""; elB = {}; elAtas = null; pilih = -1; petunjukKe = -1;
    G.s.papan.forEach(function (v, sq) {
      if (!v) return;
      var el = R.el("div", "ct-bidak ct-w" + I.warna(v));
      el.innerHTML = gambar(I.jenis(v)); taruh(el, sq); elLapis.appendChild(el); elB[sq] = el;
    });
  }
  // Segarkan sorotan, label, status. Titik = petak kosong yang bisa dituju bidak terpilih, cincin = bidak lawan yang bisa dimakan.
  function segar(teks) {
    var s = G.s, aku = giliranku() && !sibuk, ms = aku ? I.langkahSah(s) : [];
    if (!aku) pilih = -1;
    var n = s.langkah.length, akhir = n ? s.langkah[n - 1] : -1, bisa = {}, tuju = {}, rajaSkak = s.skak ? I.rajaDi(s.papan, s.giliran) : -1;
    ms.forEach(function (m) { bisa[m.dari] = 1; if (m.dari === pilih) tuju[m.ke] = m.makan ? 2 : 1; });
    elS.forEach(function (el, sq) {
      var v = s.papan[sq], b = elB[sq], milikku = aku && I.warna(v) === s.giliran;
      el.className = "ct-sel" + (((sq >> 3) + sq) & 1 ? " ct-gelap" : "") + (tuju[sq] === 1 ? " ct-tuju" : tuju[sq] === 2 ? " ct-makan" : "") + (sq === petunjukKe && tuju[sq] ? " ct-petunjuk" : "") +
        (akhir >= 0 && (sq === (akhir & 63) || sq === (akhir >> 6 & 63)) ? " ct-akhir" : "") + (sq === rajaSkak ? " ct-skak" : "");
      el.setAttribute("aria-label", "Petak " + tempat(sq) + ", " + isiPetak(v) + (sq === rajaSkak ? ", diskak" : "") + (tuju[sq] === 2 ? ", bisa dimakan" : tuju[sq] ? ", bisa dituju" : milikku && !bisa[sq] ? ", belum bisa jalan" : ""));
      el.setAttribute("aria-disabled", tuju[sq] || milikku ? "false" : "true");
      if (sq === pilih) el.setAttribute("aria-pressed", "true"); else el.removeAttribute("aria-pressed");
      if (b) b.classList.toggle("ct-pilih", sq === pilih);
    });
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li) {
      var p = +li.dataset.p, aktif = !s.selesai && p === s.giliran, kotak = li.querySelector(".ct-tawanan"), d = s.dimakan[p];
      li.classList.toggle("ct-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      if (+kotak.dataset.n === d.length) return;
      // bidak lawan yang sudah dimakan pemain ini, yang paling berharga dulu
      var urut = d.slice().sort(function (a, c) { return HARGA[I.jenis(c)] - HARGA[I.jenis(a)]; }), baru = +kotak.dataset.n >= 0 && d.length > +kotak.dataset.n;
      kotak.dataset.n = d.length;
      kotak.innerHTML = urut.map(function (v) { return '<i class="ct-w' + I.warna(v) + '">' + gambar(I.jenis(v)) + '</i>'; }).join("");
      kotak.setAttribute("role", "img");
      kotak.setAttribute("aria-label", d.length ? "sudah memakan " + urut.map(function (v) { return NAMA[I.jenis(v)]; }).join(", ") : "belum memakan bidak");
      if (baru && !R.ringan() && !diam() && kotak.animate) kotak.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
    });
    var u = app.querySelector('[data-aksi="urung"]');
    if (u) u.disabled = sibuk || s.selesai || (G.mode === "komputer" ? s.giliran !== G.aku || n < G.aku : !n);
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = !aku || mencari;
    var my = app.querySelector('[data-aksi="menyerah"]'); if (my) my.disabled = s.selesai;
  }

  /* ---------- alur main ---------- */
  function ketuk(sq) {
    if (sibuk || !G || !giliranku()) return;
    var s = G.s, ms = I.langkahSah(s), dari = pilih;
    var cocok = dari >= 0 ? ms.filter(function (m) { return m.dari === dari && m.ke === sq; }) : [];
    if (cocok.length) {
      if (cocok.length === 1) { jalan(dari, sq, 0); return; }
      pilihPromosi(s.giliran).then(function (t) { if (t && G && G.s === s && pilih === dari) jalan(dari, sq, t); }); // lebih dari satu = pion sampai ujung
      return;
    }
    if (I.warna(s.papan[sq]) === s.giliran) {
      if (sq === pilih) pilih = -1;
      else if (ms.some(function (m) { return m.dari === sq; })) { pilih = sq; pesan = ""; R.Bunyi.tik(); }
      else { pesan = s.skak ? "Rajamu sedang diskak. Bidak ini tidak bisa menolong." : NAMA[I.jenis(s.papan[sq])] + " ini belum bisa jalan."; R.Bunyi.salah(); R.umumkan(pesan); }
      petunjukKe = -1; segar(); return;
    }
    if (pilih >= 0) { pilih = -1; petunjukKe = -1; segar(); }
  }
  // Dialog pilih promosi: Promise<jenis bidak> (0 = batal). Menteri paling depan dan langsung terfokus.
  function pilihPromosi(p) {
    return new Promise(function (jawab) {
      var d = document.createElement("dialog"), hasil = 0, bar = R.el("div", "ct-promo-pilih");
      d.className = "gm-dialog ct-promo"; d.setAttribute("aria-label", "Pilih bidak pengganti pion");
      d.append(R.el("h2", "", "Pion naik pangkat"), R.el("p", "", "Pionmu sampai di ujung papan. Mau jadi apa?"), bar);
      [5, 4, 3, 2].forEach(function (t) {
        var b = R.el("button", "btn ghost ct-w" + p); b.type = "button"; b.innerHTML = gambar(t); b.append(R.el("span", "", NAMA[t]));
        b.onclick = function () { hasil = t; d.close(); }; bar.append(b);
      });
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { d.remove(); jawab(hasil); });
      document.body.appendChild(d); d.showModal(); bar.firstChild.focus();
    });
  }
  function pindah(dari, ke) {
    var el = elB[dari]; delete elB[dari]; elB[ke] = el;
    if (elAtas) elAtas.classList.remove("ct-atas");
    elAtas = el; el.classList.add("ct-atas"); taruh(el, ke);
    return el;
  }
  function jalan(dari, ke, promo) {
    var h = I.jalan(G.s, dari, ke, promo), gerak = !diam() && !R.ringan();
    if (!h.ok) return;
    petunjukKe = -1; pilih = -1; simpan();
    if (h.makan) { // yang dimakan terlempar kecil lalu hilang
      var mati = elB[h.makanDi]; delete elB[h.makanDi];
      mati.classList.add("ct-mati"); setTimeout(function () { mati.remove(); }, gerak ? 520 : 0);
    }
    if (h.benteng) pindah(h.benteng[0], h.benteng[1]);
    var el = pindah(dari, ke);
    if (h.promo) setTimeout(function () {
      el.innerHTML = gambar(h.promo);
      if (gerak) { el.classList.add("ct-kilau"); setTimeout(function () { el.classList.remove("ct-kilau"); }, 950); }
    }, gerak ? 300 : 0);
    if (h.skak || h.makan || h.promo) R.Bunyi.bagus(); else R.Bunyi.taruh(G.s.langkah.length);
    var siapa = nama(h.pemain), korban = h.makan ? NAMA[I.jenis(h.makan)] : "";
    pesan = h.promo ? (G.mode === "berdua" ? "Pion " + siapa : h.pemain === G.aku ? "Pionmu" : "Pion komputer") + " naik pangkat jadi " + NAMA[h.promo] + "." :
      h.benteng ? siapa + " rokade: Raja berlindung, Benteng keluar ke tengah." :
      h.makan && h.makanDi !== ke ? siapa + " memakan Pion sambil lewat." :
      h.makan ? siapa + " memakan " + korban + (G.mode === "komputer" && h.pemain !== G.aku ? "mu." : ".") : "";
    if (h.selesai) { segar(); return selesai(); }
    segar();
    R.umumkan(siapa + ": " + NAMA[I.jenis(h.bidak)] + " " + tempat(dari) + " ke " + tempat(ke) + ". " + pesan + " " + elStatus.textContent);
    if (G.mode === "komputer" && G.s.giliran !== G.aku) giliranKomputer();
  }

  /* Komputer berpikir. Sedang dihitung di pekerja latar (pekerja.js) supaya layar tetap lancar; Mudah hanya melihat satu langkah,
     jadi cukup di sini. Kalau pekerja tidak tersedia atau gagal, hitung di sini setelah layar sempat menggambar. */
  var pekerja = null, pekerjaMati = !window.Worker, noTanya = 0, antre = {};
  function hitungDiSini(langkah, tingkat) { return tunggu(40).then(function () { var s = I.dariLangkah(langkah); return s ? I.langkahKomputer(s, tingkat) : null; }); }
  function pikir(tingkat) {
    var langkah = G.s.langkah.slice();
    if (tingkat !== "sedang" || pekerjaMati) return hitungDiSini(langkah, tingkat);
    return new Promise(function (jawab) {
      try {
        if (!pekerja) {
          pekerja = new Worker("pekerja.js?v=1");
          pekerja.onmessage = function (e) { var a = antre[e.data.id]; if (!a) return; delete antre[e.data.id]; a.jawab(e.data.kode < 0 ? null : { dari: e.data.kode & 63, ke: e.data.kode >> 6 & 63, promo: e.data.kode >> 12 & 7 }); };
          pekerja.onerror = function () {
            pekerjaMati = true; pekerja = null;
            Object.keys(antre).forEach(function (id) { var a = antre[id]; delete antre[id]; hitungDiSini(a.langkah, "sedang").then(a.jawab); });
          };
        }
        var id = ++noTanya; antre[id] = { jawab: jawab, langkah: langkah };
        pekerja.postMessage({ id: id, langkah: langkah, tingkat: tingkat, ms: I.CONFIG.batasMs });
      } catch (e) { pekerjaMati = true; pekerja = null; hitungDiSini(langkah, tingkat).then(jawab); }
    });
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; segar();
    Promise.all([pikir(G.level), tunggu(R.ringan() ? 300 : 650)]).then(function (a) {
      if (tanda !== sesi || !G) return;
      sibuk = false; if (a[0]) jalan(a[0].dari, a[0].ke, a[0].promo); else segar();
    });
  }
  function petunjuk() {
    if (sibuk || mencari || !giliranku()) return;
    var tanda = sesi, n = G.s.langkah.length;
    mencari = true; pesan = "Mencari langkah yang bagus…"; segar();
    pikir("sedang").then(function (m) {
      if (tanda !== sesi || !G) return;
      mencari = false;
      if (!m || G.s.langkah.length !== n || G.s.selesai) { segar(); return; }
      pilih = m.dari; petunjukKe = m.ke; pesan = "Coba " + NAMA[I.jenis(G.s.papan[m.dari])] + " yang terangkat ke petak yang berkedip."; R.Bunyi.tik(); segar();
      elS[m.ke].focus({ preventScroll: true });
      R.umumkan("Coba " + NAMA[I.jenis(G.s.papan[m.dari])] + " dari " + tempat(m.dari) + " ke " + tempat(m.ke) + ".");
    });
  }
  function urung() {
    if (sibuk) return;
    var s = I.urungkan(G.s, G.mode === "komputer" ? G.aku : 0); if (!s) return;
    sesi++; mencari = false; // petunjuk yang masih dicari untuk posisi lama dibuang
    G.s = s; pesan = G.mode === "komputer" ? "Langkah terakhirmu dibatalkan." : "Langkah terakhir dibatalkan.";
    simpan(); gambarBidak(); segar(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai() {
    var kotak = document.getElementById("ct-hasil"), s = G.s, w = s.pemenang, tanda = ++sesi;
    var manusia = G.mode === "berdua" || w === G.aku, kalah = w ? nama(3 - w) : "";
    var judul = !w ? "Remis" : nama(w) + " menang";
    var kata = s.sebab === "skakmat" ? "Skakmat" : s.sebab === "menyerah" ? "Menyerah" : "Seri";
    var ket = s.sebab === "skakmat" ? (G.mode === "komputer" ? (w === G.aku ? "Raja komputer" : "Rajamu") : "Raja " + WARNA[3 - w]) + " diserang dan tidak bisa lolos lagi." :
      s.sebab === "menyerah" ? kalah + " menyerah." :
      s.sebab === "pat" ? (G.mode === "komputer" ? (s.giliran === G.aku ? "Kamu" : "Komputer") : WARNA[s.giliran]) + " tidak punya langkah yang boleh, padahal Rajanya tidak diserang. Itu disebut pat." :
      s.sebab === "bahan" ? "Bidak yang tersisa tidak cukup untuk membuat skakmat." :
      s.sebab === "50" ? "Sudah 50 langkah tanpa ada yang dimakan dan tanpa pion maju." : "Posisi yang sama sudah terjadi tiga kali.";
    if (G.mode === "komputer" && w && !manusia) ket += " Coba sekali lagi?";
    R.hapus(K_SIMPAN); sibuk = true; mencari = false;
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === G.aku) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("ct-alat").hidden = true; pesan = ""; segar("Permainan selesai");
    tunggu(diam() ? 0 : R.ringan() ? 250 : 900).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor ct-kata", kata), R.el("p", "small muted", ket + " Selesai dalam " + Math.ceil(s.langkah.length / 2) + " langkah."));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + kata + ". " + ket);
      if (!w) R.Bunyi.tik(); else if (manusia) R.rayakan(kotak); else R.Bunyi.kalah();
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // potongan papan 8 x 5 petak; bidak = [baris, kolom, warna, jenis]; titik = [baris, kolom] petak tujuan; cincin = [baris, kolom] bidak yang bisa dimakan
  function mini(bidak, titik, cincin) {
    var s = "", X = function (c) { return 16 + c * 36; }, Y = function (r) { return r * 36; }, r, c;
    for (r = 0; r < 5; r++) for (c = 0; c < 8; c++) s += '<rect class="' + ((r + c) & 1 ? "tu-gelap" : "tu-terang") + '" x="' + X(c) + '" y="' + Y(r) + '" width="36" height="36"/>';
    (titik || []).forEach(function (p) { s += '<circle class="tu-titik" cx="' + (X(p[1]) + 18) + '" cy="' + (Y(p[0]) + 18) + '" r="6"/>'; });
    bidak.forEach(function (b) { s += '<g class="ct-w' + b[2] + '" transform="translate(' + X(b[1]) + " " + (Y(b[0]) - 1) + ') scale(.9)">' + isiBidak(b[3]) + '</g>'; });
    (cincin || []).forEach(function (p) { s += '<circle class="tu-cincin" cx="' + (X(p[1]) + 18) + '" cy="' + (Y(p[0]) + 18) + '" r="15"/>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Kurung Raja lawan", teks: "Putih jalan dulu, lalu bergantian. Ketuk satu bidakmu, lalu ketuk petak bertitik yang mau dituju. Raja jalan satu petak ke arah mana saja. Kamu menang kalau Raja lawan diserang dan tidak bisa lolos.",
      gambar: mini([[2, 3, 1, 6]], [[1, 2], [1, 3], [1, 4], [2, 2], [2, 4], [3, 2], [3, 3], [3, 4]]) },
    { judul: "Pion", teks: "Pion maju lurus satu petak, dan dari tempat awalnya boleh dua petak. Pion memakan serong ke depan (bidak yang bercincin). Pion yang sampai di ujung papan naik pangkat, biasanya jadi Menteri.",
      gambar: mini([[4, 1, 1, 1], [3, 5, 1, 1], [2, 6, 2, 2], [2, 5, 2, 1]], [[3, 1], [2, 1]], [[2, 6]]) },
    { judul: "Benteng dan Gajah", teks: "Benteng jalan lurus: maju, mundur, atau ke samping. Gajah jalan serong. Keduanya boleh sejauh apa pun selama tidak ada bidak yang menghalangi.",
      gambar: mini([[2, 1, 1, 4], [2, 5, 1, 3]], [[0, 1], [1, 1], [3, 1], [4, 1], [2, 0], [2, 2], [2, 3], [1, 4], [0, 3], [1, 6], [0, 7], [3, 4], [4, 3], [3, 6], [4, 7]]) },
    { judul: "Menteri dan Kuda", teks: "Menteri paling kuat: jalan lurus atau serong sejauh apa pun. Kuda jalan seperti huruf L, dua petak lurus lalu satu petak ke samping, dan hanya Kuda yang boleh melompati bidak lain.",
      gambar: mini([[2, 2, 1, 5], [2, 6, 1, 2]], [[0, 2], [1, 2], [3, 2], [4, 2], [2, 0], [2, 1], [2, 3], [1, 1], [0, 0], [1, 3], [0, 4], [3, 1], [4, 0], [3, 3], [4, 4], [0, 5], [0, 7], [1, 4], [3, 4], [4, 5], [4, 7]]) },
    { judul: "Skak, skakmat, remis", teks: "Raja yang diserang disebut skak dan harus langsung diselamatkan. Kalau tidak ada jalan keluar, itu skakmat dan permainan selesai. Kalau pemain tidak punya langkah padahal Rajanya tidak diserang, hasilnya remis atau seri. Ada juga rokade: Raja geser dua petak ke arah Benteng, selama keduanya belum pernah bergerak.",
      gambar: mini([[0, 6, 2, 6], [1, 5, 2, 1], [1, 6, 2, 1], [1, 7, 2, 1], [0, 1, 1, 4], [4, 3, 1, 6]], [[0, 2], [0, 3], [0, 4], [0, 5]], [[0, 6]]) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var p = e.target.closest(".ct-sel"); if (p) { ketuk(+p.dataset.s); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "warna") { R.simpan(K_WARNA, b.dataset.w === "2" ? 2 : 1); app.querySelectorAll('[data-aksi="warna"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); R.Bunyi.tik(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "menyerah") R.tanya("Menyerah di permainan ini? Komputer dianggap menang.", "Menyerah", "Lanjut main").then(function (ya) { if (ya && G && I.menyerah(G.s, G.aku)) selesai(); });
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua bidak kembali ke tempatnya.", "Mulai ulang", "Batal").then(function (ya) { if (ya) gameBaru(G.mode, G.level, G.aku); });
    else if (a === "lagi") gameBaru(G.mode, G.level, G.aku);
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
