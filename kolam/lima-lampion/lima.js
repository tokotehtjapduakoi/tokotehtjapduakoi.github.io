/* Lima Lampion: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (LimaInti), rangka bersama di ../game-bersama/rangka.js.
   Titik papan kecil di HP (±22-28 px), jadi menaruh lampion selalu dua ketukan: ketukan pertama memilih titik (bayangan),
   ketukan kedua di titik yang sama menaruh. Tombol Perbesar membuat titik 40 px dan papan bisa digeser. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.LimaInti, app = document.getElementById("app");
  var JUDUL = "Lima Lampion";
  var K_SIMPAN = "ll-simpan", K_REKOR = "ll-rekor", K_TUTOR = "ll-tutor", K_ATUR = "ll-atur", K_BESAR = "ll-besar";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "merah", "emas"];
  var G = null;             // { mode: "komputer"|"berdua", level, aku: 1|2, s }
  var view = "lobi", sibuk = false, sesi = 0, pilih = -1, pesan = "", besar = R.muat(K_BESAR) === 1 || (R.muat(K_BESAR) === null && innerWidth < 360); // HP kecil: titik 21 px terlalu kecil untuk jari, jadi Perbesar menyala sendiri sampai pemain mematikannya
  var els = [], elStatus, elPesan, elPemain, hPetunjuk = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // Lampion: gantungan, tutup emas, badan berwarna (warna dari kelas .ll-w1 / .ll-w2 di lima.css).
  // Cap koi merek di badan lampion (gambar asli; koi terang di merah, koi gelap di emas). Hanya tampil bila lampion cukup besar, lihat lima.css.
  var KOI = '<image class="lp-koi lp-', KOI_A = '" href="../../assets/koi/logo-koi-', KOI_B = '.webp" x="8.5" y="12.5" width="23" height="16"/>';
  var LAMP_ISI = '<path class="lp-tali" d="M20 1v4M20 35v4"/><rect class="lp-topi" x="13" y="4.5" width="14" height="4" rx="1.5"/>' +
    '<ellipse class="lp-bayang" cx="21.8" cy="22.6" rx="14" ry="12.5"/><ellipse class="lp-badan" cx="20" cy="20.5" rx="14" ry="12.5"/>' +
    '<path class="lp-rusuk" d="M13.5 9.8C9 16 9 25 13.5 31.2M26.5 9.8C31 16 31 25 26.5 31.2M20 8.5v24"/>' +
    '<ellipse class="lp-kilau" cx="14.5" cy="15" rx="3" ry="5"/>' + KOI + 'k1' + KOI_A + 'terang' + KOI_B + KOI + 'k2' + KOI_A + 'gelap' + KOI_B + '<rect class="lp-topi" x="14" y="32" width="12" height="3.5" rx="1.5"/>';
  var LAMP = '<svg viewBox="0 0 40 40" aria-hidden="true">' + LAMP_ISI + '</svg>';
  /* Set lampion: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). Warna dan bentuk tiap set di CSS (.ll-b-<id>). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Lampion mengganti bentuk dan warnanya. Efek gerak membuat langkah lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".ll-bingkai",
    grup: [{ kunci: "ll-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena },
      { kunci: "ll-bidak", awalan: "ll-b-", sebutan: "Lampion", daftar: [
    { id: "polos", nama: "Polos", tingkat: "Bawaan", butuh: 0, efek: "Lampion merah dan emas tanpa cap." },
    { id: "koi", nama: "Koi", tingkat: "Bagus", butuh: 3, efek: "Lampion warna merek bercap koi." },
    { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Lampion merah tua dan emas terang, berusuk emas, bercap koi." }
  ],
    contoh: function () { return '<b class="ll-w1">' + LAMP + '</b><b class="ll-w2">' + LAMP + '</b>'; } }],
    efek: { kunci: "ll-efek", daftar: KOS.EFEK } });


  /* ---------- teks ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: a.n === 15 ? 15 : 13, duluan: a.duluan !== false }; }
  function nama(p) { return G.mode === "komputer" ? (p === G.aku ? "Kamu" : "Komputer") : "Lampion " + WARNA[p]; }
  function tempat(i) { return "baris " + (Math.floor(i / G.s.n) + 1) + ", kolom " + (i % G.s.n + 1); }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === G.aku); }
  function teksGiliran() {
    if (G.s.selesai) return "Permainan selesai";
    var lagi = pilih >= 0 ? " Ketuk sekali lagi untuk menaruh." : "";
    if (G.mode === "berdua") return "Giliran lampion " + WARNA[G.s.giliran] + "." + (lagi || " Ketuk satu titik kosong.");
    if (G.s.giliran !== G.aku) return "Komputer berpikir…";
    return pilih >= 0 ? "Ketuk sekali lagi untuk menaruh." : "Giliranmu. Ketuk satu titik kosong.";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, aku: G.aku, n: G.s.n, langkah: G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua") || (d.n !== 13 && d.n !== 15) || (d.aku !== 1 && d.aku !== 2)) return null;
    var s = I.dariLangkah(d.n, d.langkah); // daftar langkah rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", aku: d.aku, s: s };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; pilih = -1; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · " + d.s.langkah.length + " lampion di papan</span></button></div>";
    var KET = { mudah: "Komputer kadang lengah. Cocok untuk belajar.", sedang: "Komputer memotong barisan tiga dan empat." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    var tekan = function (aktif) { return ' aria-pressed="' + (aktif ? "true" : "false") + '"'; };
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Merah jalan duluan, lalu gantian.</span></button></div>' +
      '<h2>Atur dulu</h2><div class="ll-atur">' +
      '<p id="ll-a1">Ukuran papan</p><div class="gm-alat" role="group" aria-labelledby="ll-a1">' +
      '<button type="button" class="btn ghost sm" data-aksi="papan" data-n="13"' + tekan(a.n === 13) + '>13 × 13</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="papan" data-n="15"' + tekan(a.n === 15) + '>15 × 15</button></div>' +
      '<p id="ll-a2">Lawan komputer, siapa jalan duluan?</p><div class="gm-alat" role="group" aria-labelledby="ll-a2">' +
      '<button type="button" class="btn ghost sm" data-aksi="duluan" data-v="1"' + tekan(a.duluan) + '>Aku</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="duluan" data-v="0"' + tekan(!a.duluan) + '>Komputer</button></div></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function baru(mode, level, n, aku) { return { mode: mode, level: level || "sedang", aku: aku, s: I.baru(n) }; }
  function mulai(mode, level) {
    var a = atur(), jalan = function () { R.gerbang("lima-lampion").then(function (boleh) { if (!boleh) return; G = baru(mode, level, a.n, mode === "komputer" && !a.duluan ? 2 : 1); pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false; pilih = -1;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var n = G.s.n, sel = "", i;
    for (i = 0; i < n * n; i++) sel += '<button type="button" class="ll-sel" data-i="' + i + '"></button>';
    var chip = function (p) { return '<li data-p="' + p + '" class="ll-w' + p + '">' + LAMP + '<b></b><span>' + (p === 1 ? "jalan duluan" : "jalan kedua") + '</span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="ll-meja">' +
      '<p class="ll-status" id="ll-status"></p>' +
      '<section class="card gm-hasil" id="ll-hasil" hidden></section>' +
      '<div class="ll-bingkai" id="ll-bingkai"><div class="ll-papan" id="ll-papan" role="group" aria-label="Papan ' + n + ' kali ' + n + ' titik" style="--n:' + n + '">' + sel + '</div></div>' +
      '<div class="ll-sisi">' +
      '<ul class="ll-pemain" id="ll-pemain" aria-label="Pemain">' + chip(1) + chip(2) + '</ul>' +
      '<p class="ll-pesan small" id="ll-pesan"></p>' +
      '<div class="gm-alat" id="ll-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="besar" aria-pressed="' + besar + '">Perbesar</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div></div>';
    els = [].slice.call(app.querySelectorAll(".ll-sel"));
    elStatus = document.getElementById("ll-status"); elPesan = document.getElementById("ll-pesan"); elPemain = document.getElementById("ll-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { li.querySelector("b").textContent = nama(+li.dataset.p); });
    document.getElementById("ll-bingkai").classList.toggle("ll-besar", besar);
    for (i = 0; i < n * n; i++) segar(i);
    status(); R.catat("lima-lampion");
    if (G.mode === "komputer" && G.s.giliran !== G.aku) giliranKomputer();
  }
  function terakhir() { return G.s.langkah.length ? G.s.langkah[G.s.langkah.length - 1] : -1; }
  // Gambar ulang satu titik. jatuh = lampion baru saja ditaruh (animasi sekali).
  function segar(i, jatuh) {
    if (i < 0) return;
    var e = els[i], v = G.s.papan[i], bayang = !v && i === pilih, akhir = i === terakhir();
    e.className = "ll-sel" + (v ? " ll-isi ll-w" + v : "") + (bayang ? " ll-pilih ll-w" + G.s.giliran : "") + (akhir ? " ll-akhir" : "") + (jatuh ? " ll-baru" : "");
    e.innerHTML = v || bayang ? LAMP : "";
    e.setAttribute("aria-label", "B" + tempat(i).slice(1) + ", " + (v ? "lampion " + WARNA[v] + (akhir ? ", langkah terakhir" : "") : bayang ? "dipilih, ketuk lagi untuk menaruh" : "kosong"));
    e.setAttribute("aria-disabled", v || !giliranku() || sibuk ? "true" : "false");
  }
  function status(teks) {
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li) {
      var aktif = !G.s.selesai && +li.dataset.p === G.s.giliran;
      li.classList.toggle("ll-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
    });
    var perlu = G.mode === "komputer" ? (G.s.giliran === G.aku ? 2 : 1) : 1;
    var u = app.querySelector('[data-aksi="urung"]'); if (u) u.disabled = sibuk || G.s.langkah.length < perlu || (G.mode === "komputer" && G.s.giliran !== G.aku);
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || !giliranku();
  }

  /* ---------- alur main ---------- */
  function ketuk(i) {
    if (sibuk || !G || !giliranku()) return;
    if (G.s.papan[i]) { R.Bunyi.salah(); return; }
    if (pilih !== i) { var lama = pilih; pilih = i; segar(lama); segar(i); R.Bunyi.tik(); status(); return; }
    taruh(i);
  }
  function taruh(i) {
    var p = G.s.giliran, lama = terakhir(), h = I.taruh(G.s, i);
    if (!h.ok) return;
    pilih = -1; hapusPetunjuk(); simpan();
    segar(lama); segar(i, !diam() && !R.ringan()); R.Bunyi.taruh(G.s.langkah.length);
    pesan = nama(p) + " menaruh lampion di " + tempat(i) + ".";
    if (besar) els[i].scrollIntoView({ block: "nearest", inline: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    if (h.menang || h.seri) return selesai(h);
    for (var k = 0; k < els.length; k++) if (!G.s.papan[k]) els[k].setAttribute("aria-disabled", giliranku() ? "false" : "true");
    status(); R.umumkan(pesan + " " + teksGiliran());
    if (G.mode === "komputer" && G.s.giliran !== G.aku) giliranKomputer();
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; status();
    tunggu(R.ringan() ? 280 : 620).then(function () {
      if (tanda !== sesi || !G) return;
      sibuk = false; taruh(I.langkahKomputer(G.s, G.level));
    });
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); els.forEach(function (e) { e.classList.remove("ll-petunjuk"); }); }
  function petunjuk() {
    if (sibuk || !giliranku()) return;
    var i = I.langkahKomputer(G.s, "sedang");
    hapusPetunjuk(); els[i].classList.add("ll-petunjuk"); R.Bunyi.tik(); els[i].focus({ preventScroll: !besar });
    R.umumkan("Coba " + tempat(i) + ".");
    hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }
  function urung() {
    if (sibuk) return;
    var perlu = G.mode === "komputer" ? (G.s.giliran === G.aku ? 2 : 1) : 1;
    if (G.s.langkah.length < perlu) return;
    I.urungkan(G.s, perlu); pilih = -1; pesan = perlu === 2 ? "Langkahmu dan langkah komputer dibatalkan." : "Langkah terakhir dibatalkan.";
    simpan(); for (var i = 0; i < els.length; i++) segar(i);
    status(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai(h) {
    var kotak = document.getElementById("ll-hasil"), w = h.menang ? h.menang.pemain : 0, tanda = sesi;
    var manusia = G.mode === "berdua" || w === G.aku;
    var judul = !w ? "Seri" : nama(w) + " menang";
    var ket = !w ? "Papan penuh dan tidak ada lima lampion yang sejajar." : (G.mode === "komputer" && !manusia ? "Komputer lebih dulu menyusun lima. Coba sekali lagi?" : h.menang.garis.length + " lampion sejajar setelah " + G.s.langkah.length + " langkah.");
    R.hapus(K_SIMPAN); sibuk = true;
    els.forEach(function (e) { e.setAttribute("aria-disabled", "true"); });
    if (w) h.menang.garis.forEach(function (i, k) { els[i].style.setProperty("--k", k); els[i].classList.add("ll-menyala"); });
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === G.aku) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("ll-alat").hidden = true; pesan = ""; status(w ? "Lima sejajar!" : "Papan penuh");
    // garis menang menyala dulu, baru kartu hasil muncul
    tunggu(!w || diam() ? 0 : R.ringan() ? 350 : 1100).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + ket);
      if (!w) R.hibur(kotak, true); else if (manusia) { R.rayakan(kotak); lampionNaik(); } else R.hibur(kotak); if (w && manusia && G.mode === "komputer") R.juara("lima-lampion", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }
  // Momen menang: lima lampion naik sekali (tidak berulang). Mode ringan / kurangi gerakan: tidak ada.
  function lampionNaik() {
    if (R.ringan() || diam()) return;
    for (var i = 0; i < 5; i++) {
      var l = document.createElement("i"); l.className = "ll-terbang"; l.setAttribute("aria-hidden", "true");
      l.style.left = (8 + i * 19 + (i % 2) * 4) + "vw"; l.style.animationDelay = (i * 180) + "ms"; l.style.animationDuration = (2600 + (i % 3) * 400) + "ms";
      l.addEventListener("animationend", function (e) { e.currentTarget.remove(); });
      document.body.appendChild(l);
    }
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // kisi kecil 6 x 4 titik; lampion = daftar [kolom, baris, warna]
  function mini(lampion, tambahan) {
    var s = "", x, y;
    for (x = 0; x < 6; x++) s += '<path class="tu-g" d="M' + (45 + x * 46) + ' 12v156"/>';
    for (y = 0; y < 4; y++) s += '<path class="tu-g" d="M22 ' + (21 + y * 46) + 'h276"/>';
    lampion.forEach(function (l) { s += '<g class="ll-w' + l[2] + (l[3] ? " tu-samar" : "") + '" transform="translate(' + (45 + l[0] * 46 - 17) + " " + (21 + l[1] * 46 - 18) + ') scale(.86)">' + LAMP_ISI + '</g>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + (tambahan || "") + '</svg>';
  }
  var TUTOR = [
    { judul: "Ketuk dua kali untuk menaruh", teks: "Ketukan pertama memilih titik. Ketukan kedua di titik yang sama menaruh lampionmu. Merah jalan duluan, lalu bergantian satu-satu.",
      gambar: mini([[1, 1, 1], [2, 2, 2], [3, 1, 1, 1]], '<circle class="tu-pilih" cx="183" cy="67" r="21"/>') },
    { judul: "Lima sejajar, menang", teks: "Susun lima lampion berurutan tanpa terputus: mendatar, tegak, atau miring. Lebih dari lima juga menang.",
      gambar: mini([[0, 1, 1], [1, 1, 1], [2, 1, 1], [3, 1, 1], [4, 1, 1], [1, 2, 2], [3, 2, 2], [2, 0, 2], [4, 3, 2]], '<path class="tu-garis" d="M30 67h214"/>') },
    { judul: "Potong barisan lawan", teks: "Kalau lawan sudah punya tiga atau empat sejajar, taruh lampionmu di ujungnya. Papan penuh tanpa lima sejajar berarti seri.",
      gambar: mini([[1, 1, 2], [2, 1, 2], [3, 1, 2], [4, 1, 1], [2, 2, 1], [0, 1, 1, 1]], '<circle class="tu-pilih" cx="45" cy="67" r="21"/>') }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var t = e.target.closest(".ll-sel"); if (t && view === "main") { ketuk(+t.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, st;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "papan") { st = atur(); st.n = b.dataset.n === "15" ? 15 : 13; R.simpan(K_ATUR, st); R.Bunyi.tik(); lobi(); app.querySelector('[data-aksi="papan"][aria-pressed="true"]').focus(); }
    else if (a === "duluan") { st = atur(); st.duluan = b.dataset.v === "1"; R.simpan(K_ATUR, st); R.Bunyi.tik(); lobi(); app.querySelector('[data-aksi="duluan"][aria-pressed="true"]').focus(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "besar") {
      besar = !besar; R.simpan(K_BESAR, besar ? 1 : 0); b.setAttribute("aria-pressed", besar); R.Bunyi.tik();
      document.getElementById("ll-bingkai").classList.toggle("ll-besar", besar);
      var fokus = terakhir() >= 0 ? terakhir() : Math.floor(G.s.n * G.s.n / 2);
      if (besar) els[fokus].scrollIntoView({ block: "center", inline: "center" });
    }
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua lampion di papan diangkat.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("lima-lampion").then(function (boleh) { if (!boleh) return; G = baru(G.mode, G.level, G.s.n, G.aku); pesan = ""; simpan(); bukaMain(); }); });
    else if (a === "lagi") R.gerbang("lima-lampion").then(function (boleh) { if (!boleh) return; G = baru(G.mode, G.level, G.s.n, G.aku); pesan = ""; simpan(); bukaMain(); });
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
