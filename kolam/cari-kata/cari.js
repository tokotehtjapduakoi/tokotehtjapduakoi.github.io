/* Cari Kata Teh: tampilan dan alur main. Pembuat kisi dan aturan ada di inti.js (CariKataInti), rangka bersama di ../game-bersama/rangka.js.
   Cara pilih: seret dari huruf pertama ke huruf terakhir, ATAU ketuk huruf pertama lalu ketuk huruf terakhir.
   Kotak huruf memang lebih kecil dari 44 px (sampai 120 kotak di layar HP); dua ketukan itulah penggantinya, juga untuk papan ketik dan pembaca layar. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.CariKataInti, app = document.getElementById("app");
  /* Arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan kisi. Efek gerak membuat kata yang ketemu lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".ck-bingkai", tipis: true,
    grup: [{ kunci: "ck-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "ck-efek", daftar: KOS.EFEK } });
  var ID = "cari-kata", JUDUL = "Cari Kata Teh", NS = "http://www.w3.org/2000/svg";
  var K_SIMPAN = "ck-simpan", K_REKOR = "ck-rekor", K_TUTOR = "ck-tutor";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var S = null, view = "lobi", sesi = 0, pilih = -1, tamat = false, pesan = "", seret = null, tAngkat = 0, hKedip = 0;
  var elS = [], elK = [], elPapan, elSorot, elHidup, elWaktu, elHitung, elPesan;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };
  var jam = function (d) { var m = Math.floor(d / 60), s = d % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; };
  var BINTANG = '<path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5 1.3-7.1-5.2-5 7.1-.9z"/>';

  /* ---------- simpan ---------- */
  function simpan() { if (S && view === "main" && !tamat) R.simpan(K_SIMPAN, I.simpanan(S)); }
  function muatSimpan() { var s = I.dariSimpanan(R.muat(K_SIMPAN)); return s && !I.selesai(s) ? s : null; }
  function benih() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }

  /* ---------- lobi ---------- */
  function lobi() {
    simpan(); view = "lobi"; sesi++; S = null; tamat = false; pilih = -1; seret = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      LEVEL[d.tingkat] + " · " + I.TEMA[d.tema].nama + " · " + d.ketemu.length + " dari " + d.kata.length + " kata · " + jam(d.detik) + "</span></button></div>";
    var KET = { mudah: "Kisi 8 × 8, 6 kata. Mendatar dan menurun saja.", sedang: "Kisi 10 × 10, 8 kata. Ada yang miring.", sulit: "Kisi 10 × 12, 10 kata. Ada yang miring dan terbalik." };
    var tingkat = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], baik = r && r.bintang >= 1 && r.bintang <= 3 && r.terbaik > 0;
      return '<button type="button" class="btn' + (k === "mudah" ? "" : " ghost") + '" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] +
        (baik ? " Terbaik " + r.bintang + " bintang, " + jam(r.terbaik) + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Pilih tingkat</h2><div class="gm-pilih">' + tingkat + '</div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">Tiap kisi punya satu tema: teh dan kopitiam, Samarinda dan Kalimantan, atau kolam dan koi. Main gratis, tanpa taruhan. Waktu dan bintang tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // Kisi BARU selalu lewat gerbang jatah. Lanjutkan dan Mulai ulang (kisi yang sama) tidak.
  function kisiBaru(level) {
    R.gerbang(ID).then(function (boleh) { if (!boleh) return; S = I.baru(level, benih()); view = "main"; tamat = false; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); });
  }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Kisi yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) kisiBaru(level); });
    else kisiBaru(level);
  }

  /* ---------- papan ---------- */
  function garis(a, b, kelas) {
    var l = document.createElementNS(NS, "line"), k = S.kolom;
    l.setAttribute("x1", a % k + 0.5); l.setAttribute("y1", Math.floor(a / k) + 0.5); l.setAttribute("x2", b % k + 0.5); l.setAttribute("y2", Math.floor(b / k) + 0.5);
    l.setAttribute("class", kelas); return l;
  }
  function tempat(i) { return "Baris " + (Math.floor(i / S.kolom) + 1) + " kolom " + (i % S.kolom + 1); }
  function labelSel(i) {
    elS[i].setAttribute("aria-label", tempat(i) + ", huruf " + S.huruf[i] + (elS[i].classList.contains("ck-kena") ? ", sudah masuk kata yang ketemu" : "") + (i === pilih ? ", dipilih sebagai huruf pertama" : ""));
  }
  function bukaMain() {
    view = "main"; sesi++; tamat = false; pilih = -1; seret = null; pesan = "Seret dari huruf pertama ke huruf terakhir, atau ketuk keduanya.";
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var sel = "", daftar = "", i;
    for (i = 0; i < S.huruf.length; i++) sel += '<button type="button" class="ck-sel" data-i="' + i + '"><span>' + S.huruf[i] + '</span></button>';
    for (i = 0; i < S.kata.length; i++) daftar += '<li class="ck-w' + i + '"><b>' + S.kata[i].kata + '</b><i class="gm-sr"></i></li>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan tingkat" }) +
      '<div class="ck-meja">' +
      '<p class="ck-status"><span>' + I.TEMA[S.tema].nama + '</span><span id="ck-hitung"></span><span id="ck-waktu" aria-label="Waktu"></span></p>' +
      '<section class="card gm-hasil" id="ck-hasil" hidden></section>' +
      '<div class="ck-bingkai" id="ck-bingkai" style="--k:' + S.kolom + ";--b:" + S.baris + '"><div class="ck-papan" id="ck-papan" role="group" aria-label="Kisi huruf, ' + S.baris + " baris dan " + S.kolom + ' kolom">' +
      '<svg class="ck-sorot" id="ck-sorot" viewBox="0 0 ' + S.kolom + " " + S.baris + '" aria-hidden="true"></svg>' + sel + '</div></div>' +
      '<div class="ck-sisi">' +
      '<ul class="ck-daftar" id="ck-daftar" aria-label="Kata yang dicari">' + daftar + '</ul>' +
      '<p class="ck-pesan small" id="ck-pesan"></p>' +
      '<div class="gm-alat" id="ck-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="baru">Kisi baru</button></div></div></div>';
    elS = [].slice.call(app.querySelectorAll(".ck-sel")); elK = [].slice.call(app.querySelectorAll("#ck-daftar li"));
    elPapan = document.getElementById("ck-papan"); elSorot = document.getElementById("ck-sorot"); elHidup = null;
    elWaktu = document.getElementById("ck-waktu"); elHitung = document.getElementById("ck-hitung"); elPesan = document.getElementById("ck-pesan");
    S.ketemu.forEach(function (k) { pasang(k, I.selKata(S.kata[k], S.kolom), false); });
    for (i = 0; i < elS.length; i++) labelSel(i);
    pasangSeret(); segar(); R.catat(ID);
  }
  function segar() {
    elHitung.textContent = S.ketemu.length + "/" + S.kata.length + " kata"; elWaktu.textContent = jam(S.detik); elPesan.textContent = pesan;
  }
  // Kata ke-k ketemu: sorotan tetap di kisi (warna sendiri per kata) + coretan di daftar. hidup = baru saja ketemu (dengan gerak).
  function pasang(k, sel, hidup) {
    elSorot.appendChild(garis(sel[0], sel[sel.length - 1], "ck-garis ck-w" + k + (hidup && gerak() ? " ck-masuk" : "")));
    sel.forEach(function (i, j) {
      var e = elS[i]; e.classList.add("ck-kena");
      if (hidup && gerak()) {
        e.classList.remove("ck-lompat"); void e.offsetWidth; e.style.setProperty("--j", j); e.classList.add("ck-lompat", "ck-baru");
        setTimeout(function () { e.classList.remove("ck-lompat", "ck-baru"); }, 700 + j * 70);
      }
      labelSel(i);
    });
    elK[k].classList.add("ck-ketemu"); if (!hidup || !gerak()) elK[k].classList.add("ck-langsung");
    elK[k].querySelector("i").textContent = ", sudah ketemu";
  }

  /* ---------- memilih: seret, atau dua ketukan ---------- */
  function selDari(x, y) { // baris dan kolom di bawah jari; boleh di luar kisi (inti.jepit yang memotong)
    var k = elPapan.getBoundingClientRect();
    return [Math.floor((y - k.top) / k.height * S.baris), Math.floor((x - k.left) / k.width * S.kolom)];
  }
  function hapusHidup() { if (elHidup) { elHidup.remove(); elHidup = null; } }
  function gambarHidup(a, b) { hapusHidup(); elHidup = garis(a, b, "ck-garis ck-hidup"); elSorot.appendChild(elHidup); }
  function pasangSeret() {
    elPapan.addEventListener("pointerdown", function (e) {
      if (tamat || seret || (e.pointerType === "mouse" && e.button !== 0)) return;
      var p = selDari(e.clientX, e.clientY); if (p[0] < 0 || p[1] < 0 || p[0] >= S.baris || p[1] >= S.kolom) return;
      seret = { id: e.pointerId, a: p[0] * S.kolom + p[1] }; seret.b = seret.a;
      try { elPapan.setPointerCapture(e.pointerId); } catch (x) {}
      gambarHidup(seret.a, seret.a);
    });
    elPapan.addEventListener("pointermove", function (e) {
      if (!seret || e.pointerId !== seret.id) return;
      var p = selDari(e.clientX, e.clientY), b = I.jepit(seret.a, p[0], p[1], S.baris, S.kolom);
      if (b === seret.b) return;
      seret.b = b; gambarHidup(seret.a, b); R.Bunyi.taruh(I.lintasan(seret.a, b, S.baris, S.kolom).length);
    });
    var lepas = function (e) {
      if (!seret || e.pointerId !== seret.id) return;
      var a = seret.a, b = seret.b; seret = null; tAngkat = Date.now(); hapusHidup();
      if (e.type === "pointercancel") return;
      if (a === b) ketuk(a); else { batalPilih(); coba(a, b); }
    };
    elPapan.addEventListener("pointerup", lepas); elPapan.addEventListener("pointercancel", lepas);
  }
  function batalPilih() { var lama = pilih; pilih = -1; if (lama >= 0) { elS[lama].classList.remove("ck-pilih"); labelSel(lama); } }
  function ketuk(i) {
    if (tamat) return;
    if (pilih < 0) {
      pilih = i; elS[i].classList.add("ck-pilih"); labelSel(i); R.Bunyi.tik();
      pesan = "Huruf " + S.huruf[i] + " dipilih. Sekarang ketuk huruf terakhir katanya."; segar(); R.umumkan(pesan); return;
    }
    var a = pilih; batalPilih();
    if (a === i) { pesan = "Pilihan dibatalkan."; segar(); R.Bunyi.tik(); R.umumkan(pesan); return; }
    coba(a, i);
  }
  function coba(a, b) {
    var h = I.tandai(S, a, b), jalur = I.lintasan(a, b, S.baris, S.kolom);
    if (!h.ok) {
      pesan = jalur ? "Belum ada kata di situ. Coba huruf lain." : "Pilih garis lurus: mendatar, menurun, atau miring.";
      if (jalur && gerak()) { var g = garis(a, b, "ck-garis ck-gagal"); elSorot.appendChild(g); setTimeout(function () { g.remove(); }, 520); }
      R.Bunyi.salah(); segar(); R.umumkan(pesan); return;
    }
    clearTimeout(hKedip); elS.forEach(function (e) { e.classList.remove("ck-kedip", "ck-akhir"); });
    pasang(h.i, h.sel, true); elS[h.sel[0]].classList.add("ck-akhir");
    var sisa = S.kata.length - S.ketemu.length;
    pesan = S.kata[h.i].kata + " ketemu." + (sisa ? " Tinggal " + sisa + " kata." : "");
    R.Bunyi.bagus(); simpan(); segar();
    if (!sisa) return selesai();
    R.umumkan(pesan);
  }
  function petunjuk() {
    if (tamat) return;
    var i = I.petunjuk(S); if (i < 0) return;
    clearTimeout(hKedip); elS.forEach(function (e) { e.classList.remove("ck-kedip"); });
    void elS[i].offsetWidth; elS[i].classList.add("ck-kedip"); hKedip = setTimeout(function () { if (elS[i]) elS[i].classList.remove("ck-kedip"); }, 3200);
    pesan = "Satu kata berawal dari huruf " + S.huruf[i] + " yang berkedip. Petunjuk dipakai " + S.petunjuk + " kali, bintang berkurang.";
    R.Bunyi.tik(); simpan(); segar(); R.umumkan(tempat(i) + ". " + pesan);
    elS[i].focus({ preventScroll: true });
  }
  function bintangHtml(n) {
    for (var s = "", i = 0; i < 3; i++) s += '<svg viewBox="0 0 24 24" class="' + (i < n ? "ck-isi" : "") + '" style="--j:' + i + '" aria-hidden="true">' + BINTANG + '</svg>';
    return s;
  }
  function selesai() {
    var kotak = document.getElementById("ck-hasil"), tanda = sesi, n = I.bintang(S), rek = R.muat(K_REKOR) || {}, r = rek[S.tingkat] || { main: 0, terbaik: 0, bintang: 0 };
    var rekor = !r.terbaik || S.detik < r.terbaik;
    r.main = (r.main || 0) + 1; if (rekor) r.terbaik = S.detik; if (!(r.bintang >= n)) r.bintang = n; rek[S.tingkat] = r; R.simpan(K_REKOR, rek);
    tamat = true; R.hapus(K_SIMPAN); batalPilih(); pesan = ""; segar();
    document.getElementById("ck-alat").hidden = true;
    // semua sorotan berdenyut dan huruf beriak dari tengah, baru kartu hasil muncul
    if (gerak()) {
      [].forEach.call(elSorot.querySelectorAll(".ck-garis"), function (g, k) { g.style.setProperty("--j", k); g.classList.remove("ck-masuk"); g.classList.add("ck-denyut"); });
      elS.forEach(function (e, i) { e.style.setProperty("--j", Math.round(Math.hypot(Math.floor(i / S.kolom) - (S.baris - 1) / 2, i % S.kolom - (S.kolom - 1) / 2))); e.classList.add("ck-riak"); });
    }
    tunggu(diam() ? 0 : R.ringan() ? 250 : 1500).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = "";
      var b = R.el("p", "ck-bintang"); b.innerHTML = bintangHtml(n); b.setAttribute("role", "img"); b.setAttribute("aria-label", n + " dari 3 bintang");
      kotak.append(R.el("h2", "", "Semua kata ketemu"), b, R.el("p", "gm-skor", jam(S.detik)),
        R.el("p", "", I.TEMA[S.tema].nama + " · Petunjuk " + S.petunjuk + " kali"),
        R.el("p", "small muted", "Tingkat " + LEVEL[S.tingkat] + (rekor ? ". Ini waktu terbaikmu." : ". Waktu terbaikmu " + jam(r.terbaik) + ".")));
      var lagi = R.el("button", "btn gold", "Kisi baru"), ganti = R.el("button", "btn ghost sm", "Ganti tingkat");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false;
      R.umumkan("Semua kata ketemu dalam " + Math.floor(S.detik / 60) + " menit " + (S.detik % 60) + " detik. " + n + " dari 3 bintang. Petunjuk " + S.petunjuk + " kali.");
      R.rayakan(kotak); R.juara(ID, S.tingkat, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- waktu: hanya berjalan saat kisi terlihat ---------- */
  setInterval(function () {
    if (view !== "main" || !S || tamat || document.hidden || document.querySelector("dialog[open]")) return;
    S.detik = Math.min(S.detik + 1, 86400); elWaktu.textContent = jam(S.detik);
    if (S.detik % 5 === 0) simpan();
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) simpan(); });
  window.addEventListener("pagehide", simpan);

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // kisi kecil 5 x 3 huruf; sorot = [kolom awal, baris awal, kolom akhir, baris akhir]; ketuk = kotak yang dilingkari
  function mini(baris, sorot, ketuk, tambahan) {
    var s = "", r, c, x = function (k) { return 60 + k * 50; }, y = function (k) { return 40 + k * 50; };
    if (sorot) s += '<path class="tu-sorot" d="M' + x(sorot[0]) + " " + y(sorot[1]) + "L" + x(sorot[2]) + " " + y(sorot[3]) + '"/>';
    for (r = 0; r < 3; r++) for (c = 0; c < 5; c++) s += '<text class="tu-huruf" x="' + x(c) + '" y="' + (y(r) + 9) + '">' + baris[r][c] + '</text>';
    (ketuk || []).forEach(function (k) { s += '<circle class="tu-ketuk" cx="' + x(k[0]) + '" cy="' + y(k[1]) + '" r="21"/>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + (tambahan || "") + '</svg>';
  }
  var TUTOR = [
    { judul: "Seret dari huruf pertama ke huruf terakhir", teks: "Cari kata dari daftar di kisi huruf, lalu seret jarimu dari huruf pertama sampai huruf terakhirnya. Di tingkat Mudah kata hanya mendatar atau menurun. Di Sedang ada yang miring, di Sulit ada yang terbalik.",
      gambar: mini(["KTEHA", "OGULA", "ISUSU"], [1, 0, 3, 0]) },
    { judul: "Atau ketuk dua huruf", teks: "Kalau menyeret terasa susah, ketuk huruf pertama, lalu ketuk huruf terakhir. Kata yang ketemu dicoret di daftar dan tetap berwarna di kisi.",
      gambar: mini(["KTEHA", "OGULA", "ISUSU"], [0, 0, 0, 2], [[0, 0], [0, 2]]) },
    { judul: "Petunjuk dan bintang", teks: "Buntu? Petunjuk membuat huruf pertama satu kata berkedip, tapi satu bintangmu berkurang. Selesai sebelum batas waktu supaya bintang tetap tiga. Tidak ada kalah di sini.",
      gambar: mini(["KTEHA", "OGULA", "ISUSU"], null, [[1, 1]], '<g class="tu-bintang" transform="translate(236 6) scale(1.5)">' + BINTANG + '</g>') }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    // Ketukan jari sudah ditangani pointerup. Klik yang sampai ke sini tanpa pointerup baru saja = papan ketik atau pembaca layar.
    var t = e.target.closest(".ck-sel"); if (t && view === "main") { if (Date.now() - tAngkat > 600) ketuk(+t.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { S = d; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Mulai ulang kisi ini? Kata yang sudah ketemu dihapus dan waktu kembali ke nol.", "Mulai ulang", "Batal").then(function (ya) { if (ya && S) { S = I.ulang(S); R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); } });
    else if (a === "baru") R.tanya("Kisi ini ditinggal dan diganti kisi baru. Lanjut?", "Kisi baru", "Batal").then(function (ya) { if (ya && S) kisiBaru(S.tingkat); });
    else if (a === "lagi") kisiBaru(S.tingkat);
    else if (a === "lobi") history.back();
  });
  // papan ketik: panah memindah fokus antar huruf; Enter atau Spasi = ketuk (lewat klik bawaan tombol); Escape membatalkan pilihan
  document.addEventListener("keydown", function (e) {
    if (view !== "main" || !S || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" && pilih >= 0) { batalPilih(); pesan = "Pilihan dibatalkan."; segar(); return; }
    var arah = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], t = document.activeElement;
    if (!arah || !t || !t.classList.contains("ck-sel")) return;
    var i = +t.dataset.i, r = Math.floor(i / S.kolom) + arah[0], c = i % S.kolom + arah[1];
    e.preventDefault(); if (r >= 0 && c >= 0 && r < S.baris && c < S.kolom) elS[r * S.kolom + c].focus();
  });
  // Tombol kembali (di kepala atau tombol HP): dari kisi ke pilihan tingkat; kisi tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
