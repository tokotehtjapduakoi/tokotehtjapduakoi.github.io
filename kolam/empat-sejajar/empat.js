/* Empat Sejajar Teh: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (EmpatInti), rangka bersama di ../game-bersama/rangka.js.
   Nampan = 7 tombol kolom setinggi papan (sasaran ketuk besar); tiap kolom berisi 6 tatakan. Cup jatuh dari atas lalu memantul kecil. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.EmpatInti, app = document.getElementById("app");
  var JUDUL = "Empat Sejajar Teh", K = I.CONFIG.kolom, B = I.CONFIG.baris;
  var K_SIMPAN = "es-simpan", K_REKOR = "es-rekor", K_TUTOR = "es-tutor", K_ATUR = "es-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "merah", "emas"];
  var G = null;             // { mode: "komputer"|"berdua", level, s }  — lawan komputer: kamu = pemain 1 (cup merah)
  var view = "lobi", sibuk = false, sesi = 0, pesan = "";
  var elKol = [], elL = [], elPapan, elStatus, elPesan, elPemain, hPetunjuk = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // Tutup cup teh dilihat dari atas, bercap koi merek. Merah = tutup krem bercincin merah + koi gelap; emas = tutup hijau bercincin emas + koi terang
  // (gambar asli dari assets/koi, dipilih lewat kelas .es-w1 / .es-w2 di empat.css; beda warna tutup, cincin, dan ikan).
  var KOI = '" href="../../assets/koi/logo-koi-', KOTAK = '.webp" x="6" y="10" width="28" height="20"/>';
  var CUP_ISI = '<circle class="cu-bayang" cx="21.5" cy="22" r="16"/><circle class="cu-tutup" cx="20" cy="20" r="16"/><g class="cu-s-polos"><circle class="cu-teh" cx="20" cy="20" r="11"/><path class="cu-kilap" d="M7.6 16.5A13 13 0 0 1 15 8"/>' +
    '<g class="cu-daun"><path d="M20 12.5c5.2 3.4 5.2 10 0 15c-5.2-5-5.2-11.6 0-15z"/><path d="M20 16v8"/></g>' +
    '<g class="cu-boba"><circle cx="20" cy="15.4" r="3"/><circle cx="15.6" cy="22.6" r="3"/><circle cx="24.4" cy="22.6" r="3"/></g></g>' +
    '<g class="cu-s-koi"><circle class="cu-cincin" cx="20" cy="20" r="14.2"/><image class="cu-k1' + KOI + 'gelap' + KOTAK + '<image class="cu-k2' + KOI + 'terang' + KOTAK + '</g>';
  var CUP = '<svg viewBox="0 0 40 40" aria-hidden="true">' + CUP_ISI + '</svg>';
  /* Set cup: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). Warna dan bentuk tiap set di CSS (.es-b-<id>). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Cup mengganti bentuk dan warnanya. Efek gerak membuat langkah lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".es-bingkai",
    grup: [{ kunci: "es-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena },
      { kunci: "es-bidak", awalan: "es-b-", sebutan: "Cup", daftar: [
    { id: "polos", nama: "Polos", tingkat: "Bawaan", butuh: 0, efek: "Cup teh merah bertanda daun dan cup emas bertanda boba." },
    { id: "koi", nama: "Koi", tingkat: "Bagus", butuh: 3, efek: "Tutup cup bercap koi merah dan koi emas." },
    { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Tutup cup koi berlapis gading dan pernis hitam, bercincin emas." }
  ],
    contoh: function () { return '<b class="es-w1">' + CUP + '</b><b class="es-w2">' + CUP + '</b>'; } }],
    efek: { kunci: "es-efek", daftar: KOS.EFEK } });


  /* ---------- teks ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { duluan: a.duluan === 2 ? 2 : 1 }; }
  function nama(p) { return G.mode === "komputer" ? (p === 1 ? "Kamu" : "Komputer") : "Cup " + WARNA[p]; }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === 1); }
  function teksGiliran() {
    if (G.s.selesai) return "Permainan selesai";
    if (G.mode === "berdua") return "Giliran cup " + WARNA[G.s.giliran] + ". Ketuk satu kolom.";
    return G.s.giliran === 1 ? "Giliranmu. Ketuk satu kolom." : "Komputer memilih kolom…";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, pertama: G.s.pertama, langkah: G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua")) return null;
    var s = I.dariLangkah(d.pertama, d.langkah); // daftar langkah rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", s: s };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · " + d.s.langkah.length + " cup di nampan</span></button></div>";
    var KET = { mudah: "Komputer menaruh asal, tapi tetap menutup jalanmu. Cocok untuk belajar.", sedang: "Komputer berpikir beberapa langkah ke depan." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    var duluan = [1, 2].map(function (p) {
      return '<button type="button" class="btn ghost sm es-duluan es-w' + p + '" data-aksi="duluan" data-p="' + p + '" aria-pressed="' + (a.duluan === p) + '">' + CUP + 'Cup ' + WARNA[p] + '</button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Cup merah lawan cup emas, gantian menaruh.</span></button></div>' +
      '<h2 id="es-a1">Yang jalan duluan</h2><div class="gm-alat" role="group" aria-labelledby="es-a1">' + duluan + '</div>' +
      '<p class="small muted">Lawan komputer, kamu memegang cup merah.</p>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulai(mode, level) {
    var jalan = function () { R.gerbang("empat-sejajar").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", s: I.baru(atur().duluan) }; pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var isi = "", r, c;
    for (c = 0; c < K; c++) {
      isi += '<button type="button" class="es-kol" data-c="' + c + '">';
      for (r = 0; r < B; r++) isi += '<span class="es-lubang" data-i="' + (r * K + c) + '"></span>';
      isi += '</button>';
    }
    var chip = function (p) { return '<li data-p="' + p + '" class="es-w' + p + '">' + CUP + '<b></b></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="es-meja">' +
      '<p class="es-status" id="es-status"></p>' +
      '<section class="card gm-hasil" id="es-hasil" hidden></section>' +
      '<div class="es-bingkai"><div class="es-papan" id="es-papan" role="group" aria-label="Nampan 7 kolom, 6 baris">' + isi + '</div></div>' +
      '<div class="es-sisi">' +
      '<ul class="es-pemain" id="es-pemain" aria-label="Pemain">' + chip(1) + chip(2) + '</ul>' +
      '<p class="es-pesan small" id="es-pesan"></p>' +
      '<div class="gm-alat" id="es-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div></div>';
    elKol = []; elL = [];
    app.querySelectorAll(".es-kol").forEach(function (e) { elKol[+e.dataset.c] = e; });
    app.querySelectorAll(".es-lubang").forEach(function (e) { elL[+e.dataset.i] = e; });
    elPapan = document.getElementById("es-papan"); elStatus = document.getElementById("es-status"); elPesan = document.getElementById("es-pesan"); elPemain = document.getElementById("es-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { li.querySelector("b").textContent = nama(+li.dataset.p); });
    segarSemua(); R.catat("empat-sejajar");
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  // petak cup yang terakhir ditaruh (-1 = belum ada)
  function akhir() { var L = G.s.langkah; if (!L.length) return -1; var c = L[L.length - 1]; return (B - G.s.tinggi[c]) * K + c; }
  function segarLubang(i) {
    if (i < 0) return;
    var el = elL[i], p = G.s.papan[i];
    el.className = "es-lubang" + (p ? " es-w" + p : "") + (i === akhir() ? " es-akhir" : "") + (G.s.garis.indexOf(i) >= 0 ? " es-menang" : "");
    if (!p) el.innerHTML = ""; else if (!el.firstChild) el.innerHTML = CUP;
  }
  function segarKolom() {
    for (var c = 0; c < K; c++) {
      var t = G.s.tinggi[c], penuh = t >= B;
      elKol[c].setAttribute("aria-label", "Kolom " + (c + 1) + ", " + (penuh ? "penuh" : "terisi " + t + " dari " + B));
      elKol[c].setAttribute("aria-disabled", penuh || !giliranku() || sibuk ? "true" : "false");
    }
  }
  function segarSemua() { for (var i = 0; i < elL.length; i++) segarLubang(i); elPapan.classList.toggle("es-usai", G.s.selesai); status(); }
  function status(teks) {
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan; segarKolom();
    elPemain.querySelectorAll("li").forEach(function (li) {
      var aktif = !G.s.selesai && +li.dataset.p === G.s.giliran;
      li.classList.toggle("es-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
    });
    var punyaku = G.s.langkah.length > (G.s.pertama === 1 ? 0 : 1); // lawan komputer: aku sudah pernah menaruh
    var u = app.querySelector('[data-aksi="urung"]');
    if (u) u.disabled = sibuk || !G.s.langkah.length || (G.mode === "komputer" && (G.s.giliran !== 1 || !punyaku));
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || !giliranku();
  }

  /* ---------- alur main ---------- */
  function ketuk(c) {
    if (sibuk || !G || !giliranku()) return;
    if (G.s.tinggi[c] >= B) { R.Bunyi.salah(); pesan = "Kolom itu sudah penuh. Pilih kolom lain."; status(); R.umumkan(pesan); return; }
    taruh(c);
  }
  // Cup jatuh dari atas nampan ke tatakannya, lalu memantul kecil. Mengembalikan lama gerak (ms).
  function jatuhkan(i) {
    var svg = elL[i].firstChild;
    if (!svg || !svg.animate || diam() || R.ringan()) return 0;
    var k = elL[i].getBoundingClientRect(), jarak = k.top - elPapan.getBoundingClientRect().top + k.height, lama = 300 + Math.floor(i / K) * 55;
    var y = function (px) { return "translateY(" + px + "px)"; };
    svg.animate([
      { transform: y(-jarak), easing: "cubic-bezier(.45,0,.9,.55)" },
      { transform: y(0), offset: 0.68, easing: "ease-out" },
      { transform: y(-Math.min(12, jarak * 0.09)), offset: 0.84, easing: "ease-in" },
      { transform: y(0) }
    ], { duration: lama });
    return lama;
  }
  function taruh(c) {
    var lama = akhir(), h = I.jatuh(G.s, c), n = G.s.langkah.length, tanda = sesi;
    if (!h.ok) return;
    hapusPetunjuk(); simpan(); pesan = "";
    segarLubang(lama); segarLubang(h.petak);
    elL[h.petak].classList.remove("es-menang"); // menyala nanti, sesudah cup mendarat
    var ms = jatuhkan(h.petak);
    setTimeout(function () { if (tanda === sesi) R.Bunyi.taruh(n); }, ms * 0.68); // bunyi saat cup mendarat
    var letak = nama(h.pemain) + ": kolom " + (c + 1) + ", baris " + (B - h.baris) + " dari bawah. ";
    if (h.selesai) return selesai(ms, letak);
    status(); R.umumkan(letak + teksGiliran());
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; status();
    tunggu(R.ringan() ? 280 : 640).then(function () {
      if (tanda !== sesi || !G) return;
      sibuk = false; taruh(I.langkahKomputer(G.s, G.level));
    });
  }
  function hapusPetunjuk() {
    clearTimeout(hPetunjuk);
    elKol.forEach(function (e) { e.classList.remove("es-kol-petunjuk"); }); elL.forEach(function (e) { e.classList.remove("es-petunjuk"); });
  }
  function petunjuk() {
    if (sibuk || !giliranku()) return;
    var c = I.langkahKomputer(G.s, "sedang"); if (c < 0) return;
    hapusPetunjuk(); elKol[c].classList.add("es-kol-petunjuk"); elL[(B - 1 - G.s.tinggi[c]) * K + c].classList.add("es-petunjuk");
    R.Bunyi.tik(); elKol[c].focus({ preventScroll: true });
    R.umumkan("Coba kolom " + (c + 1) + ".");
    hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }
  function urung() {
    if (sibuk) return;
    var s = I.urungkan(G.s, G.mode === "komputer" ? 1 : 0); if (!s) return;
    G.s = s; pesan = G.mode === "komputer" ? "Cup terakhirmu diangkat lagi." : "Cup terakhir diangkat lagi.";
    hapusPetunjuk(); simpan(); segarSemua(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai(ms, letak) {
    var kotak = document.getElementById("es-hasil"), w = G.s.pemenang, n = G.s.langkah.length, tanda = sesi;
    var manusia = G.mode === "berdua" || w === 1;
    var judul = !w ? "Seri" : nama(w) + " menang";
    var ket = !w ? "Nampan penuh, belum ada empat cup yang sejajar." : G.mode === "komputer" && !manusia ? "Komputer lebih dulu menyusun empat cup. Coba sekali lagi?" : "Empat cup sejajar setelah " + n + " cup ditaruh.";
    R.hapus(K_SIMPAN); sibuk = true;
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 1) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("es-alat").hidden = true; pesan = ""; status(w ? "Empat cup sejajar" : "Nampan penuh");
    // tunggu cup mendarat dulu, baru empat cup pemenang menyala
    tunggu(ms).then(function () {
      if (tanda !== sesi) return;
      G.s.garis.forEach(segarLubang); elPapan.classList.add("es-usai");
      if (w) R.Bunyi.bagus();
      return tunggu(diam() ? 0 : R.ringan() ? 300 : 1100);
    }).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul));
      if (w) { var deret = R.el("p", "es-deret es-w" + w); deret.setAttribute("aria-hidden", "true"); deret.innerHTML = CUP + CUP + CUP + CUP; kotak.append(deret); }
      kotak.append(R.el("p", "small muted", ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(letak + judul + ". " + ket);
      if (!w) R.hibur(kotak, true); else if (manusia) R.rayakan(kotak); else R.hibur(kotak); if (w && manusia && G.mode === "komputer") R.juara("empat-sejajar", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // cup = daftar [baris, kolom, pemain]; sorot = daftar [baris, kolom]
  function mini(cup, sorot) {
    var s = "", U = 26, X = function (c) { return 69 + c * U; }, Y = function (r) { return 12 + r * U; }, r, c;
    s += '<rect class="tu-nampan" x="63" y="6" width="194" height="168" rx="12"/>';
    for (r = 0; r < B; r++) for (c = 0; c < K; c++) s += '<circle class="tu-lubang" cx="' + (X(c) + U / 2) + '" cy="' + (Y(r) + U / 2) + '" r="10.5"/>';
    cup.forEach(function (p) { s += '<g class="es-w' + p[2] + '" transform="translate(' + (X(p[1]) + 1) + " " + (Y(p[0]) + 1) + ') scale(.6)">' + CUP_ISI + '</g>'; });
    (sorot || []).forEach(function (p) { s += '<circle class="tu-sorot" cx="' + (X(p[1]) + U / 2) + '" cy="' + (Y(p[0]) + U / 2) + '" r="11.5"/>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Jatuhkan cup ke satu kolom", teks: "Ketuk kolom mana saja, cupmu turun ke bawah.", rinci: ["Cup berhenti di tempat kosong paling bawah, lalu gantian dengan lawan."],
      gambar: mini([[5, 3, 1], [5, 2, 2]], [[4, 3]]) },
    { judul: "Empat sejajar, menang", teks: "Susun empat cup warnamu berurutan. Boleh mendatar, tegak, atau miring.",
      gambar: mini([[5, 0, 2], [5, 1, 1], [4, 1, 2], [5, 2, 2], [4, 2, 1], [5, 3, 2], [4, 3, 1], [3, 3, 1], [5, 4, 2], [4, 4, 1], [3, 4, 2], [2, 4, 1]], [[5, 1], [4, 2], [3, 3], [2, 4]]) },
    { judul: "Tutup jalan lawan", teks: "Lawan sudah tiga sejajar? Taruh cupmu di ujungnya.", rinci: ["Kalau nampan penuh tanpa empat sejajar, hasilnya seri."],
      gambar: mini([[5, 1, 1], [5, 2, 2], [5, 3, 2], [5, 4, 2], [4, 2, 1], [4, 3, 1]], [[5, 5]]) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var k = e.target.closest(".es-kol"); if (k) { ketuk(+k.dataset.c); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, baru = function () { G = { mode: G.mode, level: G.level, s: I.baru(G.s.pertama) }; pesan = ""; simpan(); bukaMain(); };
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "duluan") { R.simpan(K_ATUR, { duluan: +b.dataset.p === 2 ? 2 : 1 }); R.Bunyi.tik(); lobi(); app.querySelector('[data-aksi="duluan"][aria-pressed="true"]').focus(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua cup diangkat dari nampan.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("empat-sejajar").then(function (boleh) { if (!boleh) return; baru(); }); });
    else if (a === "lagi") R.gerbang("empat-sejajar").then(function (boleh) { if (!boleh) return; baru(); });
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
