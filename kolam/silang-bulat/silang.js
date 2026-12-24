/* Silang Bulat Koi: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (SilangInti), rangka bersama di ../game-bersama/rangka.js.
   Satu pertandingan = terbaik dari lima ronde. Jatah main dan Skor Juara dihitung per pertandingan, bukan per ronde.
   Lawan komputer: kamu selalu cup teh (pemain 1), komputer daun teratai (pemain 2). */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.SilangInti, app = document.getElementById("app");
  var JUDUL = "Silang Bulat Koi", ID = "silang-bulat";
  var K_SIMPAN = "sb-simpan", K_REKOR = "sb-rekor", K_TUTOR = "sb-tutor", K_ATUR = "sb-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" }, BIDAK = ["", "cup teh", "daun teratai"];
  var G = null;             // { mode: "komputer"|"berdua", level, n, t: pertandingan, s: ronde berjalan }
  var view = "lobi", sibuk = false, sesi = 0, pesan = "";
  var els = [], elStatus, elRonde, elPesan, elPemain, hPetunjuk = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // Bidak digambar sendiri: cup teh bertutup merah dengan sedotan, dan daun teratai dengan satu kuncup. Warna di silang.css.
  var ISI = ["",
    '<path class="sb-c-sedotan" d="M22.5 9l4-8"/><path class="sb-c-badan" d="M10.5 11h19l-2.3 22.2a2.5 2.5 0 0 1-2.5 2.3h-9.4a2.5 2.5 0 0 1-2.5-2.3z"/>' +
    '<path class="sb-c-teh" d="M12.7 19h14.6l-1.4 13.3a1.2 1.2 0 0 1-1.2 1.1h-9.4a1.2 1.2 0 0 1-1.2-1.1z"/><rect class="sb-c-tutup" x="8.5" y="7.5" width="23" height="4.5" rx="2"/><path class="sb-c-kilau" d="M15.6 21.5l.8 8.5"/>',
    '<path class="sb-d-daun" d="M20 21L30.6 10.4A15 15 0 1 1 22.6 6.2z"/><path class="sb-d-urat" d="M20 21L8 14M20 21L7 27M20 21l-3 13M20 21l10 10M20 21l14-1"/>' +
    '<circle class="sb-d-bunga" cx="27.5" cy="27" r="4.4"/><circle class="sb-d-sari" cx="27.5" cy="27" r="1.7"/>'];
  var GBR = ["", '<svg viewBox="0 0 40 40" aria-hidden="true">' + ISI[1] + '</svg>', '<svg viewBox="0 0 40 40" aria-hidden="true">' + ISI[2] + '</svg>'];

  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Efek gerak membuat tiap langkah lebih ramai. Dua-duanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".sb-bingkai",
    grup: [{ kunci: "sb-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }],
    efek: { kunci: "sb-efek", daftar: KOS.EFEK } });

  /* ---------- teks ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: a.n === 4 ? 4 : 3 }; }
  function nama(p) { return G.mode === "komputer" ? (p === 1 ? "Kamu" : "Komputer") : (p === 1 ? "Cup teh" : "Daun teratai"); }
  function tempat(i) { return "baris " + (Math.floor(i / G.n) + 1) + ", kolom " + (i % G.n + 1); }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === 1); }
  function teksGiliran() {
    if (G.s.selesai) return "Ronde selesai";
    if (G.mode === "berdua") return "Giliran " + BIDAK[G.s.giliran] + ". Ketuk satu kotak kosong.";
    return G.s.giliran === 1 ? "Giliranmu. Ketuk satu kotak kosong." : "Komputer berpikir…";
  }
  function teksRonde() { return "Ronde " + (G.t.ronde + (G.s.selesai ? 0 : 1)) + " dari " + I.CONFIG.ronde; }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, n: G.n, t: G.t, langkah: G.s.selesai ? [] : G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua") || (d.n !== 3 && d.n !== 4) || !I.tandingSah(d.t)) return null;
    var s = I.dariLangkah(d.n, d.langkah, d.t.mulai); // daftar langkah rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", n: d.n, t: { skor: [d.t.skor[0], d.t.skor[1]], ronde: d.t.ronde, mulai: d.t.mulai }, s: s };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · ronde " + (d.t.ronde + 1) + ", skor " + d.t.skor[0] + " lawan " + d.t.skor[1] + '</span></button></div>';
    var KET = { mudah: "Komputer sering salah langkah. Cocok untuk adik-adik.", sedang: "Komputer menutup barisanmu yang hampir jadi.", sulit: "Komputer tidak pernah lengah. Bisa menahan seri sudah hebat." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], ada = r && Number.isInteger(r.main) && Number.isInteger(r.menang) && r.main > 0;
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (ada ? " Juara " + r.menang + " dari " + r.main + " pertandingan." : "") + '</span></button>';
    }).join("");
    var tekan = function (aktif) { return ' aria-pressed="' + (aktif ? "true" : "false") + '"'; };
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Cup teh lawan daun teratai, gantian mengetuk.</span></button></div>' +
      '<h2>Atur dulu</h2><div class="sb-atur">' +
      '<p id="sb-a1">Ukuran papan</p><div class="gm-alat" role="group" aria-labelledby="sb-a1">' +
      '<button type="button" class="btn ghost sm" data-aksi="papan" data-n="3"' + tekan(a.n === 3) + '>3 × 3, tiga sejajar</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="papan" data-n="4"' + tekan(a.n === 4) + '>4 × 4, empat sejajar</button></div></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function baru(mode, level, n) { var t = I.tandingBaru(); return { mode: mode, level: level || "sedang", n: n, t: t, s: I.baru(n, t.mulai) }; }
  // Pertandingan BARU selalu lewat gerbang jatah main.
  function mulaiBaru(mode, level, n) { R.gerbang(ID).then(function (boleh) { if (!boleh) return; G = baru(mode, level, n); pesan = ""; simpan(); bukaMain(); }); }
  function mulai(mode, level) {
    var n = atur().n;
    if (muatSimpan()) R.tanya("Pertandingan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mulaiBaru(mode, level, n); });
    else mulaiBaru(mode, level, n);
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var n = G.n, sel = "", i;
    for (i = 0; i < n * n; i++) sel += '<button type="button" class="sb-sel" data-i="' + i + '"></button>';
    var chip = function (p) { return '<li data-p="' + p + '">' + GBR[p] + '<b></b><span></span><em></em></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="sb-meja">' +
      '<p class="sb-status" id="sb-kepala"><span id="sb-ronde"></span><b id="sb-status"></b></p>' +
      '<section class="card gm-hasil" id="sb-hasil" hidden></section>' +
      '<div class="sb-bingkai" id="sb-bingkai"><div class="sb-papan" id="sb-papan" role="group" aria-label="Papan ' + n + ' kali ' + n + ' kotak" style="--n:' + n + '">' + sel + '</div></div>' +
      '<div class="sb-sisi">' +
      '<ul class="sb-pemain" id="sb-pemain" aria-label="Pemain dan skor ronde">' + chip(1) + chip(2) + '</ul>' +
      '<p class="sb-pesan small" id="sb-pesan"></p>' +
      '<div class="sb-lanjut" id="sb-lanjut" hidden><button type="button" class="btn gold" data-aksi="ronde">Ronde berikutnya</button></div>' +
      '<div class="gm-alat" id="sb-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div></div>';
    els = [].slice.call(app.querySelectorAll(".sb-sel"));
    elStatus = document.getElementById("sb-status"); elRonde = document.getElementById("sb-ronde"); elPesan = document.getElementById("sb-pesan"); elPemain = document.getElementById("sb-pemain");
    for (i = 0; i < n * n; i++) segar(i);
    status(); R.catat(ID);
    if (G.mode === "komputer" && G.s.giliran !== 1) giliranKomputer();
  }
  function terakhir() { return G.s.langkah.length ? G.s.langkah[G.s.langkah.length - 1] : -1; }
  // Gambar ulang satu kotak. jatuh = bidak baru saja ditaruh (jatuh memantul + riak air, sekali).
  function segar(i, jatuh) {
    if (i < 0) return;
    var e = els[i], v = G.s.papan[i], akhir = i === terakhir();
    e.className = "sb-sel" + (v ? " sb-isi sb-w" + v : "") + (akhir ? " sb-akhir" : "") + (jatuh ? " sb-baru" : "");
    e.innerHTML = v ? GBR[v] + (jatuh ? '<i class="sb-riak" aria-hidden="true"></i>' : "") : "";
    e.setAttribute("aria-label", "B" + tempat(i).slice(1) + ", " + (v ? BIDAK[v] + (akhir ? ", langkah terakhir" : "") : "kosong"));
    e.setAttribute("aria-disabled", v || !giliranku() || sibuk ? "true" : "false");
  }
  function status(teks) {
    var pembuka = G.s.langkah.length % 2 ? 3 - G.s.giliran : G.s.giliran; // siapa yang membuka ronde ini
    elRonde.textContent = teksRonde(); elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li) {
      var p = +li.dataset.p, aktif = !G.s.selesai && p === G.s.giliran, skor = G.t.skor[p - 1];
      li.querySelector("b").textContent = nama(p);
      li.querySelector("span").textContent = p === pembuka ? "jalan duluan" : "jalan kedua";
      li.querySelector("em").textContent = skor;
      li.setAttribute("aria-label", nama(p) + ", " + BIDAK[p] + ", menang " + skor + " ronde, " + (p === pembuka ? "jalan duluan" : "jalan kedua"));
      li.classList.toggle("sb-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
    });
    var perlu = G.mode === "komputer" ? 2 : 1;
    var u = app.querySelector('[data-aksi="urung"]'); if (u) u.disabled = sibuk || !giliranku() || G.s.langkah.length < perlu;
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || !giliranku();
  }
  function kunci() { els.forEach(function (e, k) { e.setAttribute("aria-disabled", G.s.papan[k] || !giliranku() || sibuk ? "true" : "false"); }); }

  /* ---------- alur main ---------- */
  function ketuk(i) {
    if (sibuk || !G || !giliranku()) return;
    if (G.s.papan[i]) { R.Bunyi.salah(); return; }
    taruh(i);
  }
  function taruh(i) {
    var p = G.s.giliran, lama = terakhir(), h = I.taruh(G.s, i);
    if (!h.ok) return;
    hapusPetunjuk();
    segar(lama); segar(i, !diam() && !R.ringan()); R.Bunyi.taruh(G.s.langkah.length);
    pesan = nama(p) + " menaruh " + BIDAK[p] + " di " + tempat(i) + ".";
    if (h.menang || h.seri) return selesaiRonde(h);
    simpan(); kunci(); status(); R.umumkan(pesan + " " + teksGiliran());
    if (G.mode === "komputer" && G.s.giliran !== 1) giliranKomputer();
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; kunci(); status();
    tunggu(R.ringan() ? 300 : 650).then(function () {
      if (tanda !== sesi || !G) return;
      sibuk = false; taruh(I.langkahKomputer(G.s, G.level));
    });
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); els.forEach(function (e) { e.classList.remove("sb-petunjuk"); }); }
  function petunjuk() {
    if (sibuk || !giliranku()) return;
    var i = I.langkahKomputer(G.s, "sulit");
    hapusPetunjuk(); els[i].classList.add("sb-petunjuk"); R.Bunyi.tik(); els[i].focus({ preventScroll: true });
    R.umumkan("Coba " + tempat(i) + ".");
    hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }
  function urung() {
    var perlu = G.mode === "komputer" ? 2 : 1;
    if (sibuk || !giliranku() || G.s.langkah.length < perlu) return;
    I.urungkan(G.s, perlu); pesan = perlu === 2 ? "Langkahmu dan langkah komputer dibatalkan." : "Langkah terakhir dibatalkan.";
    simpan(); for (var i = 0; i < els.length; i++) segar(i);
    status(); R.Bunyi.tik(); R.umumkan(pesan);
  }

  // Garis emas melintasi bidak yang menang: satu batang yang memanjang (transform saja).
  function garisMenang(garis) {
    var n = G.n, a = garis[0], b = garis[n - 1], pusat = function (i) { return [(i % n + 0.5) / n * 100, (Math.floor(i / n) + 0.5) / n * 100]; };
    var A = pusat(a), B = pusat(b), dx = B[0] - A[0], dy = B[1] - A[1], g = document.createElement("i");
    g.className = "sb-garis"; g.setAttribute("aria-hidden", "true");
    g.style.left = A[0] + "%"; g.style.top = A[1] + "%"; g.style.width = Math.sqrt(dx * dx + dy * dy) + "%";
    g.style.setProperty("--putar", Math.atan2(dy, dx) + "rad");
    document.getElementById("sb-papan").appendChild(g);
  }
  function selesaiRonde(h) {
    var w = h.menang ? h.menang.pemain : 0, tanda = sesi, hasil;
    sibuk = true; kunci();
    I.catatRonde(G.t, G.s); hasil = I.hasilTanding(G.t);
    if (hasil) R.hapus(K_SIMPAN); else simpan(); // simpanan = ronde berikutnya yang masih kosong
    if (w) { h.menang.garis.forEach(function (i, k) { els[i].style.setProperty("--k", k); els[i].classList.add("sb-menyala"); }); garisMenang(h.menang.garis); }
    document.getElementById("sb-alat").hidden = true;
    var ronde = !w ? "Ronde ini seri." : G.mode === "komputer" ? (w === 1 ? "Ronde ini milikmu." : "Ronde ini diambil komputer.") : nama(w) + " menang ronde ini.";
    if (w) { var em = elPemain.querySelector('li[data-p="' + w + '"]'); em.classList.add("sb-naik"); }
    if (hasil) { pesan = ""; status(w ? ronde : "Ronde terakhir seri"); return selesaiTanding(hasil, tanda, !!w); }
    pesan = "Ronde berikutnya " + (G.mode === "komputer" ? (G.t.mulai === 1 ? "kamu" : "komputer") : BIDAK[G.t.mulai]) + " yang jalan duluan.";
    status(ronde); R.umumkan(ronde + " " + pesan);
    if (!w) R.Bunyi.tik(); else if (G.mode === "berdua" || w === 1) R.Bunyi.bagus(); else R.Bunyi.kalah();
    var kotak = document.getElementById("sb-lanjut"); kotak.hidden = false; kotak.querySelector("button").focus({ preventScroll: true });
  }
  function rondeBerikut() {
    if (!G || !G.s.selesai || I.hasilTanding(G.t)) return;
    G.s = I.baru(G.n, G.t.mulai); pesan = ""; simpan(); bukaMain();
  }
  function selesaiTanding(hasil, tanda, adaGaris) {
    var kotak = document.getElementById("sb-hasil"), w = hasil.menang || 0;
    var manusia = w && (G.mode === "berdua" || w === 1), a = G.t.skor[0], b = G.t.skor[1];
    var judul = !w ? "Pertandingan seri" : nama(w) + " juara";
    var ket = "Selesai dalam " + G.t.ronde + " ronde." + (!w ? " Sama kuat. Main sekali lagi untuk mencari juaranya?" : G.mode === "komputer" && !manusia ? " Komputer lebih banyak menang ronde. Coba sekali lagi?" : "");
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level], main = r && Number.isInteger(r.main) ? r.main : 0, menang = r && Number.isInteger(r.menang) ? r.menang : 0;
      rek[G.level] = { main: main + 1, menang: menang + (w === 1 ? 1 : 0) }; R.simpan(K_REKOR, rek);
    }
    // garis menang menyala dulu, baru kartu hasil muncul
    tunggu(!adaGaris || diam() ? 0 : R.ringan() ? 350 : 1200).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = "";
      var skor = R.el("p", "gm-skor", a + " : " + b); skor.setAttribute("aria-label", "Skor ronde " + a + " lawan " + b);
      kotak.append(R.el("h2", "", judul), skor, R.el("p", "small muted", ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; document.getElementById("sb-kepala").hidden = true;
      R.umumkan(judul + ". Skor ronde " + a + " lawan " + b + ". " + ket);
      if (!w) R.Bunyi.tik(); else if (manusia) { R.rayakan(kotak); bidakNaik(w); } else R.Bunyi.kalah();
      // Skor Juara hanya untuk menang pertandingan lawan komputer; seri dan main berdua tidak mengirim apa pun.
      if (w === 1 && G.mode === "komputer") R.juara(ID, G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }
  // Momen juara: bidak pemenang naik beterbangan sekali (tidak berulang). Mode ringan / kurangi gerakan: tidak ada.
  function bidakNaik(p) {
    if (R.ringan() || diam()) return;
    for (var i = 0; i < 7; i++) {
      var l = document.createElement("i"); l.className = "sb-terbang sb-w" + p; l.setAttribute("aria-hidden", "true"); l.innerHTML = GBR[p];
      l.style.left = (4 + i * 14 + (i % 2) * 3) + "vw"; l.style.animationDelay = (i * 140) + "ms"; l.style.animationDuration = (2300 + (i % 3) * 450) + "ms";
      l.style.setProperty("--goyang", (i % 2 ? 1 : -1) * (14 + i * 3) + "deg");
      l.addEventListener("animationend", function (e) { e.currentTarget.remove(); });
      document.body.appendChild(l);
    }
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // papan kecil 3 x 3; bidak = daftar [kolom, baris, pemain]
  function mini(bidak, tambahan) {
    var s = '<rect class="tu-alas" x="85" y="15" width="150" height="150" rx="8"/><path class="tu-g" d="M135 15v150M185 15v150M85 65h150M85 115h150"/>';
    bidak.forEach(function (b) { s += '<g class="sb-w' + b[2] + '" transform="translate(' + (88 + b[0] * 50) + " " + (18 + b[1] * 50) + ') scale(1.1)">' + ISI[b[2]] + '</g>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + (tambahan || "") + '</svg>';
  }
  function papanSkor() {
    var s = "", isi = [1, 2, 1, 0, 0], x;
    for (x = 0; x < 5; x++) {
      s += '<circle class="tu-ronde" cx="' + (48 + x * 56) + '" cy="90" r="24"/>';
      if (isi[x]) s += '<g class="sb-w' + isi[x] + '" transform="translate(' + (30 + x * 56) + ' 72) scale(.9)">' + ISI[isi[x]] + '</g>';
    }
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Ketuk kotak kosong", teks: "Sekali ketuk, cup tehmu jatuh ke kotak itu. Setelah itu giliran lawan menaruh daun teratainya, lalu kamu lagi.",
      gambar: mini([[1, 1, 1], [0, 0, 2], [2, 1, 1]], '<rect class="tu-pilih" x="91" y="121" width="38" height="38" rx="8"/>') },
    { judul: "Tiga sejajar, ronde jadi milikmu", teks: "Susun tiga bidakmu sebaris: mendatar, tegak, atau miring. Di papan 4 × 4 butuh empat. Papan penuh tanpa barisan berarti ronde seri.",
      gambar: mini([[0, 0, 1], [1, 1, 1], [2, 2, 1], [1, 0, 2], [0, 2, 2]], '<path class="tu-garis" d="M100 30l120 120"/>') },
    { judul: "Lima ronde, satu juara", teks: "Satu pertandingan paling banyak lima ronde. Yang paling sering menang ronde jadi juara. Yang kalah ronde boleh jalan duluan di ronde berikutnya.",
      gambar: papanSkor() }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var t = e.target.closest(".sb-sel"); if (t && view === "main") { ketuk(+t.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "papan") { R.simpan(K_ATUR, { n: b.dataset.n === "4" ? 4 : 3 }); R.Bunyi.tik(); lobi(); app.querySelector('[data-aksi="papan"][aria-pressed="true"]').focus(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "ronde") rondeBerikut();
    else if (a === "ulang") R.tanya("Mulai pertandingan baru dari skor 0 lawan 0?", "Mulai ulang", "Batal").then(function (ya) { if (ya) mulaiBaru(G.mode, G.level, G.n); });
    else if (a === "lagi") mulaiBaru(G.mode, G.level, G.n);
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; pertandingan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
