/* Dam Koi: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (DamInti), rangka bersama di ../game-bersama/rangka.js.
   Papan = 64 petak (petak gelap = tombol) + satu lapis bidak di atasnya. Bidak digeser dengan translate dalam persen ukurannya
   sendiri (1 bidak = 1 petak), jadi meluncur tanpa menghitung ulang saat HP diputar. Dua ketukan: bidak, lalu petak tujuan. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.DamInti, app = document.getElementById("app");
  var JUDUL = "Dam Koi";
  var K_SIMPAN = "dm-simpan", K_JAUH = "dm-jauh", K_REKOR = "dm-rekor", K_TUTOR = "dm-tutor";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "merah", "emas"];
  var G = null;             // { mode: "komputer"|"berdua"|"jauh", level, aku: 1|2, s }  — aku = pemain di HP ini (komputer dan berdua selalu 1: merah, di bawah, jalan duluan). jauh: + kode, tuan (pembuat ruang = merah)
  var GD = window.GameDaring, D = null, tutupSisa = null, noRuang = 0, putus = false, lw = ""; // ruang jarak jauh; lw = keadaan teman: "" | "tunggu" | "lemah" | "pergi"
  var HALANG = { putus: "Sambunganmu terputus. Mencoba lagi…", tunggu: "Menunggu temanmu…", lemah: "Sinyal temanmu lemah. Menunggu…", pergi: "Temanmu belum kembali." };
  // Dengan batas giliran: teman yang terputus tidak menahan giliranku, dan pilihan "sudah pergi" diurus jam.js.
  function halang() { return G && G.mode === "jauh" ? (putus ? "putus" : lw && JM.ada() ? (G.s.giliran === G.aku ? "" : "lemah") : lw) : ""; }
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
  function nama(p) { return G.mode === "berdua" ? (p === 1 ? "Merah" : "Emas") : p === G.aku ? "Kamu" : G.mode === "jauh" ? "Teman" : "Komputer"; }
  function giliranku() { return !G.s.selesai && !halang() && (G.mode === "berdua" || G.s.giliran === G.aku); }
  // Pemain emas di main jarak jauh melihat papan dari sisinya: petak diputar setengah lingkaran, label ikut yang terlihat.
  function lihat(sq) { return G.aku === 2 ? 63 - sq : sq; }
  function tempat(sq) { sq = lihat(sq); return "baris " + ((sq >> 3) + 1) + ", kolom " + ((sq & 7) + 1); }
  function isiPetak(v) { return v ? (I.raja(v) ? "Raja " : "bidak ") + WARNA[I.pemilik(v)] : "kosong"; }
  function teksGiliran(wajib) {
    if (G.s.selesai) return "Permainan selesai";
    if (halang()) return HALANG[halang()];
    if (G.mode === "komputer" && G.s.giliran === 2) return "Komputer jalan…";
    if (G.mode === "jauh" && G.s.giliran !== G.aku) return G.s.rantai >= 0 ? "Temanmu masih makan lagi." : "Giliran temanmu.";
    var awal = G.mode === "berdua" ? "Giliran " + WARNA[G.s.giliran] + ". " : "";
    if (G.s.rantai >= 0) return awal + "Makan lagi dengan bidak yang sama.";
    if (wajib) return awal + "Harus makan." + (awal ? "" : " Ketuk bidak yang menyala.");
    return awal || "Giliranmu. Ketuk bidakmu.";
  }

  /* ---------- batas giliran, hanya main jarak jauh (../game-bersama/jam.js) ---------- */
  var JM = window.JamKoi.buat({ game: "dam", jenis: "giliran", nama: function (p) { return nama(p); }, layar: layarRuang, ruang: function () { return D; },
    mulai: function () { kabarRuang("lawan-ada", noRuang); },
    habis: function (p) { if (!G || G.s.selesai) return; G.s.selesai = true; G.s.pemenang = 3 - p; G.s.sebab = "waktu"; selesai(); },
    otomatis: function () { // satu giliran penuh, termasuk makan beruntun
      if (!giliranku() || sibuk) return false;
      for (var m; G && !G.s.selesai && G.s.giliran === G.aku && (m = I.langkahKomputer(G.s, "mudah"));) jalan(m.dari, m.ke);
    },
    beda: function () { berhenti("Jam kalian berbeda", "Jam di dua HP selisihnya terlalu jauh, jadi permainan ini tidak dihitung."); } });
  function jam() { if (view === "main" && G.mode === "jauh") JM.segar(G.s.selesai ? 0 : G.s.giliran, G.s.langkah.length); }

  /* ---------- simpan ---------- */
  function simpan() {
    if (G) jam();
    if (G && G.mode === "jauh") R.simpan(K_JAUH, { v: 1, kode: G.kode, tuan: G.tuan, langkah: G.s.langkah });
    else if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, langkah: G.s.langkah });
  }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua")) return null;
    var s = I.dariLangkah(d.langkah); // daftar langkah rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", aku: 1, s: s };
  }
  // Permainan jarak jauh disimpan terpisah, jadi tidak menimpa permainan lawan komputer.
  function muatJauh() {
    var d = R.muat(K_JAUH), kode = d && d.v === 1 && GD ? GD.rapikan(d.kode) : "", s = kode.length === 5 ? I.dariLangkah(d.langkah) : null;
    return s && !s.selesai ? { mode: "jauh", level: "sedang", aku: d.tuan === true ? 1 : 2, kode: kode, tuan: d.tuan === true, s: s } : null;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; tutupRuang(); G = null; JM.tutup();
    var d = muatSimpan(), j = muatJauh(), rek = R.muat(K_REKOR) || {}, lanjut = "", n;
    if (d) {
      n = I.hitung(d.s.papan);
      lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
        (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · bidak " + n[1] + " lawan " + n[2] + "</span></button></div>";
    }
    if (j) {
      n = I.hitung(j.s.papan);
      lanjut += '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut-jauh"><b>Lanjutkan</b><span>Main jarak jauh, ruang ' + j.kode + " · bidak " + n[j.aku] + " lawan " + n[3 - j.aku] + "</span></button></div>";
    }
    var KET = { mudah: "Komputer jalan asal saja. Cocok untuk belajar.", sedang: "Komputer berpikir beberapa langkah ke depan." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Merah di bawah dan jalan duluan, lalu gantian.</span></button>' +
      '<button type="button" class="btn ghost" data-aksi="jauh"><b>Main jarak jauh</b><span>Lawan teman dari HP masing-masing.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // Permainan baru lewat gerbang jatah. Lanjutkan dan main jarak jauh tidak lewat sini.
  function gameBaru(mode, level) { R.gerbang("dam").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", aku: 1, s: I.baru() }; pesan = ""; simpan(); bukaMain(); }); }
  function mulai(mode, level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) gameBaru(mode, level); });
    else gameBaru(mode, level);
  }

  /* ---------- papan ---------- */
  function dorong() { if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } } }
  function bukaMain() {
    view = "main"; sesi++; window.scrollTo(0, 0); /* lobi yang panjang tidak meninggalkan papan tergulir */ sibuk = false;
    dorong();
    var isi = "", sq, jauh = G.mode === "jauh";
    for (sq = 0; sq < 64; sq++) isi += ((sq >> 3) + sq) & 1 ? '<button type="button" class="dm-sel" data-s="' + lihat(sq) + '"></button>' : '<i class="dm-terang" aria-hidden="true"></i>';
    var chip = function (p) { return '<li data-p="' + p + '" class="dm-w' + p + '">' + BIDAK + '<b></b><span class="dm-skor">12</span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="dm-meja">' +
      '<p class="dm-status" id="dm-status"></p>' +
      '<div class="gm-alat" id="dm-pergi" hidden><button type="button" class="btn sm" data-aksi="tunggu-lagi">Tunggu lagi</button><button type="button" class="btn ghost sm" data-aksi="lobi">Selesai</button></div>' +
      '<section class="card gm-hasil" id="dm-hasil" hidden></section>' +
      '<div class="dm-bingkai"><div class="dm-papan" id="dm-papan" role="group" aria-label="Papan dam, 8 kali 8 petak">' + isi + '<div class="dm-lapis" id="dm-lapis" aria-hidden="true"></div></div></div>' +
      '<div class="dm-sisi">' +
      '<ul class="dm-pemain" id="dm-pemain" aria-label="Pemain dan sisa bidak">' + chip(3 - G.aku) + chip(G.aku) + '</ul>' +
      '<p class="dm-pesan small" id="dm-pesan"></p>' +
      '<div class="gm-alat" id="dm-alat">' +
      (jauh ? "" : '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>') +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      (jauh ? '<button type="button" class="btn ghost sm" data-aksi="keluar">Keluar</button>' : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + '</div></div></div>';
    elS = [];
    app.querySelectorAll(".dm-sel").forEach(function (e) { elS[+e.dataset.s] = e; });
    elLapis = document.getElementById("dm-lapis");
    elStatus = document.getElementById("dm-status"); elPesan = document.getElementById("dm-pesan"); elPemain = document.getElementById("dm-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { li.querySelector("b").textContent = nama(+li.dataset.p); });
    if (jauh) JM.pasang(app.querySelector(".dm-meja"), app.querySelector(".dm-bingkai"));
    gambarBidak(); segar(); R.catat("dam");
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  function taruh(el, sq) { sq = lihat(sq); el.style.transform = "translate(" + (sq & 7) * 100 + "%," + (sq >> 3) * 100 + "%)"; }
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
    jam();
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
    document.getElementById("dm-pergi").hidden = s.selesai || halang() !== "pergi";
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
    if (D && h.pemain === G.aku) D.kirimJalan(dari * 64 + ke); // tiap lompatan makan beruntun dikabarkan satu per satu, sesudah dijalankan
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
    var manusia = G.mode === "berdua" || w === G.aku, jauh = G.mode === "jauh";
    var judul = !w ? "Seri" : (jauh && !manusia ? "Temanmu" : nama(w)) + " menang";
    var kalah = !w ? "" : jauh ? (manusia ? "bidak temanmu" : "bidakmu") : "bidak " + (G.mode === "komputer" ? (w === 1 ? "komputer" : "kamu") : WARNA[3 - w]);
    var ket = !w ? "Sudah 40 langkah tanpa makan dan tanpa bidak biasa maju." :
      (s.sebab === "waktu" ? (manusia ? "Temanmu terlalu lama tidak jalan." : "Kamu terlalu lama tidak jalan.") : s.sebab === "habis" ? "Semua " + kalah + " habis dimakan." : "B" + kalah.slice(1) + " tidak bisa jalan lagi.") + (G.mode === "komputer" && !manusia ? " Coba sekali lagi?" : "");
    R.hapus(jauh ? K_JAUH : K_SIMPAN); if (jauh) JM.tamat(); sibuk = true;
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 1) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("dm-alat").hidden = true; pesan = ""; segar("Permainan selesai");
    tunggu(diam() ? 0 : R.ringan() ? 250 : 800).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor", n[G.aku] + " : " + n[3 - G.aku]), R.el("p", "small muted", (jauh ? "Sisa bidakmu dan bidak temanmu. " : "Sisa bidak merah dan emas. ") + ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi";
      if (jauh) { lagi.textContent = "Kembali"; lagi.dataset.aksi = "lobi"; kotak.append(lagi); } else kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + ket);
      if (!w) R.hibur(kotak, true); else if (manusia) R.rayakan(kotak); else R.hibur(kotak); if (w && manusia && G.mode === "komputer") R.juara("dam", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- main jarak jauh (dua HP, lewat ../game-bersama/daring.js; alurnya sama dengan Catur Kopitiam) ----------
     Tidak ada wasit di tengah: langkah dan daftar langkah dari teman selalu diperiksa DamInti sebelum dipakai.
     Kode ruang dan isi pesan hanya masuk layar lewat textContent. */
  // Permainan yang sudah selesai: saluran dibiarkan hidup 15 detik supaya langkah terakhir yang hilang masih bisa disusulkan ke teman.
  function tutupRuang() {
    noRuang++; putus = false; lw = "";
    if (tutupSisa) tutupSisa();
    if (D && G && G.s.selesai) { var r = D, t = setTimeout(function () { tutupSisa(); }, 15000); tutupSisa = function () { clearTimeout(t); tutupSisa = null; r.tutup(); }; }
    else if (D) D.tutup();
    D = null;
  }
  function layarRuang(isi) {
    view = "ruang"; sesi++; dorong();
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi dm-ruang">' + isi + '</section>';
  }
  function pilihRuang() {
    tutupRuang(); G = null;
    layarRuang('<h2>Main jarak jauh</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Yang membuat ruang main merah, jalan duluan, dan memilih batas gilirannya.</p>' + window.JamKoi.pilihan("dam", "giliran") +
      '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="buat"><b>Buat ruang</b><span>Kamu dapat kode untuk dikirim ke teman.</span></button></div>' +
      '<form class="dm-kode-form" id="dm-masuk" novalidate><label for="dm-kode">Kode dari teman</label>' +
      '<input id="dm-kode" name="kode" class="txt" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="dm-kode-ket">' +
      '<button type="submit" class="btn">Masuk</button><p class="small" id="dm-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
  }
  function gagalRuang(teks) {
    tutupRuang();
    layarRuang('<h2>Main jarak jauh</h2><p id="dm-ruang-status"></p><button type="button" class="btn" data-aksi="lobi">Kembali</button>');
    document.getElementById("dm-ruang-status").textContent = teks; R.umumkan(teks);
  }
  function layarTunggu() {
    layarRuang('<h2>' + (G.tuan ? "Ruang kamu" : "Ruang temanmu") + '</h2>' +
      '<p class="dm-kode-besar" id="dm-kode-besar"></p>' +
      (G.tuan ? '<p>Kirim kode ini ke temanmu. Permainan mulai begitu dia masuk.</p><div class="gm-alat"><button type="button" class="btn sm" data-aksi="bagikan">Bagikan</button><button type="button" class="btn ghost sm" data-aksi="salin">Salin kode</button></div>' : "") +
      window.Gerak.pemuat(G.tuan ? "Menunggu teman masuk…" : "Menyambung ke ruang temanmu…", true) +
      '<p class="small" id="dm-ruang-status" role="status"></p>' +
      '<button type="button" class="btn ghost sm" data-aksi="batal-ruang">Batal</button>');
    var k = document.getElementById("dm-kode-besar"); k.textContent = G.kode; k.setAttribute("aria-label", "Kode ruang " + G.kode.split("").join(" "));
  }
  function bagikan() {
    var teks = "Ayo main Dam Koi bareng aku. Kode ruangnya " + G.kode + ".", url = location.origin + location.pathname + "?ruang=" + G.kode;
    if (navigator.share) navigator.share({ title: JUDUL, text: teks, url: url }).catch(function () {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(teks + " " + url), "_blank", "noopener");
  }
  function salin(b) {
    var kode = G.kode, jadi = function (ok) {
      var t = ok ? "Kode tersalin." : "Belum bisa menyalin. Ketik saja kodenya: " + kode, el = document.getElementById("dm-ruang-status");
      if (!el) return; // teman keburu masuk
      if (ok) b.textContent = "Tersalin"; el.textContent = t; R.umumkan(t);
    };
    try { navigator.clipboard.writeText(kode).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
  }
  function jalanTeman(x) {
    var m = view === "main" ? I.langkahTeman(G.s, x, G.aku) : null;
    if (m) jalan(m.dari, m.ke);
    return !!m;
  }
  // Daftar langkah dari teman (sesudah muat ulang atau sinyal hilang).
  function terimaDaftar(daftar) {
    var s = view === "main" ? I.teruskan(G.s, daftar) : null;
    if (!s) return false;
    G.s = s; pesan = ""; simpan(); gambarBidak(); segar();
    if (s.selesai) selesai(); else R.umumkan(elStatus.textContent);
    return true;
  }
  function kabarRuang(st, tanda) {
    if (tanda !== noRuang || !G) return;
    JM.status(st);
    if (st === "tidak-bisa") return gagalRuang(R.takBisa());
    if (st === "penuh") { R.hapus(K_JAUH); return gagalRuang("Ruang ini sudah berisi dua pemain."); }
    if (G.s.selesai) return;
    var dulu = halang(), el;
    if (st === "putus") putus = true;
    else if (st === "tersambung") putus = false;
    else if (st === "lawan-lemah") { lw = "lemah"; pesan = ""; }
    else if (st === "lawan-pergi") { lw = "pergi"; pesan = ""; }
    else if (st === "lawan-ada") {
      if (view !== "main") { if (JM.tahan()) return; lw = ""; pesan = ""; bukaMain(); R.umumkan("Temanmu sudah masuk. " + elStatus.textContent); return; }
      if (lw) pesan = "Temanmu kembali.";
      lw = "";
    } else if (st === "lawan-keluar") return temanKeluar();
    if (view === "main") { segar(); if (halang() !== dulu) R.umumkan(halang() ? HALANG[halang()] : pesan + " " + elStatus.textContent); }
    else if ((el = document.getElementById("dm-ruang-status"))) el.textContent = putus ? HALANG.putus : "";
  }
  function temanKeluar() {
    if (view === "main") return berhenti("Temanmu keluar", "Permainan berhenti di sini, tidak ada yang kalah.");
    tutupRuang(); R.hapus(K_JAUH); JM.buang(); gagalRuang("Temanmu keluar dari ruang ini.");
  }
  function berhenti(judul, ket) { // permainan jauh berhenti tanpa pemenang
    tutupRuang(); R.hapus(K_JAUH); JM.tamat(); sesi++; sibuk = true; pesan = "";
    var kotak = document.getElementById("dm-hasil"), b = R.el("button", "btn gold", "Kembali");
    b.type = "button"; b.dataset.aksi = "lobi";
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), b);
    document.getElementById("dm-alat").hidden = true; segar("Permainan selesai"); elStatus.hidden = true; kotak.hidden = false;
    R.umumkan(judul + ". " + ket); b.focus({ preventScroll: true });
  }
  function sambung() { // G sudah berisi permainan mode jauh
    tutupRuang(); var tanda = noRuang, g = G; lw = "tunggu"; pesan = "";
    layarTunggu();
    var st = function (x) { kabarRuang(x, tanda); }, hidup = function () { return tanda === noRuang && G === g; };
    var r = GD ? GD.ruang({ game: "dam", kode: g.kode, tuan: g.tuan, status: st, titip: JM.titip, titipan: JM.terima,
      ambil: function () { return g.s.langkah; },
      terima: function (d) { return hidup() && terimaDaftar(d); },
      jalan: function (x) { return hidup() && jalanTeman(x); } }) : (st("tidak-bisa"), null);
    if (r && tanda === noRuang) { D = r; simpan(); } else if (r) r.tutup();
  }
  function masukRuang(kode, tuan) {
    var d = muatJauh();
    if (d && d.kode === kode) { G = d; JM.lanjut("jauh", d.aku, kode, d.tuan); sambung(); return; }
    var baru = function () { G = { mode: "jauh", level: "sedang", aku: tuan ? 1 : 2, kode: kode, tuan: tuan, s: I.baru() }; JM.baru("jauh", G.aku, kode, tuan); sambung(); };
    if (d) R.tanya("Permainan jarak jauh yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baru(); });
    else baru();
  }
  // Keluar: teman diberi tahu dulu, baru saluran ditutup sebentar kemudian supaya kabarnya sempat terkirim.
  function keluarRuang() {
    var r = D; D = null; tutupRuang(); R.hapus(K_JAUH); JM.buang();
    if (r) { r.pamit(); setTimeout(r.tutup, 400); }
    history.back();
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // potongan papan 5 x 3 petak; bidak = [baris, kolom, pemain, raja], panah = [baris, kolom, baris, kolom]
  function mini(bidak, panah, hiasan) {
    var s = "", X = function (c) { return 10 + c * 60; }, Y = function (r) { return r * 60; }, r, c;
    for (r = 0; r < 3; r++) for (c = 0; c < 5; c++) s += '<rect class="' + ((r + c) & 1 ? "tu-gelap" : "tu-terang") + '" x="' + X(c) + '" y="' + Y(r) + '" width="60" height="60"/>';
    panah.forEach(function (p) {
      s += '<path class="tu-panah" d="M' + (X(p[1]) + 30) + " " + (Y(p[0]) + 30) + "L" + (X(p[3]) + 30) + " " + (Y(p[2]) + 30) + '"/><circle class="tu-tuju" cx="' + (X(p[3]) + 30) + '" cy="' + (Y(p[2]) + 30) + '" r="9"/>';
    });
    bidak.forEach(function (b) { s += '<g class="dm-w' + b[2] + (b[3] ? " dm-raja" : "") + '" transform="translate(' + (X(b[1]) + 4) + " " + (Y(b[0]) + 3) + ') scale(1.3)">' + BIDAK_ISI + '</g>'; });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + (hiasan || "") + '</svg>';
  }
  var TUTOR = [
    { judul: "Jalan serong, maju satu petak", teks: "Ketuk satu bidakmu, lalu ketuk petak bertitik.", rinci: ["Tiap pemain punya 12 bidak di petak gelap, jalannya bergantian.", "Bidak hanya boleh maju serong satu petak."],
      gambar: mini([[2, 1, 1], [0, 3, 2]], [[2, 1, 1, 0], [2, 1, 1, 2]]) },
    { judul: "Makan itu wajib", teks: "Lompati bidak lawan ke petak kosong di belakangnya.", rinci: ["Kalau bisa makan, kamu harus makan.", "Kalau bidak yang sama masih bisa makan, lanjutkan dengan bidak itu.", "Bidak yang dilompati keluar dari papan."],
      gambar: mini([[2, 1, 1], [1, 2, 2]], [[2, 1, 0, 3]]) },
    { judul: "Sampai ujung jadi Raja", teks: "Raja boleh jalan dan makan maju maupun mundur.", rinci: ["Bidak yang sampai di baris paling ujung diberi mahkota.", "Raja tetap jalan satu petak."],
      gambar: mini([[1, 2, 1, 1], [0, 1, 2]], [[1, 2, 2, 1], [1, 2, 2, 3], [1, 2, 0, 3]]) },
    { judul: "Menang, kalah, seri", teks: "Kamu menang kalau bidak lawan habis atau macet.", rinci: ["Macet berarti tidak ada bidaknya yang bisa jalan.", "Seri kalau 40 langkah berturut-turut tidak ada yang makan dan tidak ada bidak biasa yang maju."],
      gambar: mini([[0, 1, 1, 1], [1, 0, 1], [2, 1, 1]], [], [[138, 124], [142, 108], [137, 92]].map(function (p) { return '<g class="dm-w2" transform="translate(' + p + ') scale(1.3)">' + BIDAK_ISI + "</g>"; }).join("") + '<image href="../../assets/adegan/kucing-duduk.svg" x="186" y="34" width="132" height="146"/>') }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var p = e.target.closest(".dm-sel"); if (p) { ketuk(+p.dataset.s); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "jauh") pilihRuang();
    else if (a === "buat") { if (GD) masukRuang(GD.kode(), true); else gagalRuang(R.takBisa()); }
    else if (a === "bagikan") bagikan();
    else if (a === "salin") salin(b);
    else if (a === "batal-ruang") keluarRuang();
    else if (a === "keluar") R.tanya("Keluar dari permainan ini? Temanmu akan diberi tahu dan permainan berhenti.", "Keluar", "Lanjut main").then(function (ya) { if (ya && G && G.mode === "jauh" && !G.s.selesai && view === "main") keluarRuang(); });
    else if (a === "tunggu-lagi") { lw = "tunggu"; segar(); R.umumkan(HALANG.tunggu); }
    else if (a === "lanjut-jauh") { var j = muatJauh(); if (j) { G = j; JM.lanjut("jauh", j.aku, j.kode, j.tuan); sambung(); } else lobi(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua bidak kembali ke tempatnya.", "Mulai ulang", "Batal").then(function (ya) { if (ya) gameBaru(G.mode, G.level); });
    else if (a === "lagi") gameBaru(G.mode, G.level);
    else if (a === "lobi") history.back();
  });
  // Isian kode ruang: huruf besar dan hanya tanda yang dipakai kode; Masuk = jadi tamu (emas).
  app.addEventListener("input", function (e) { if (e.target.id === "dm-kode" && GD) e.target.value = GD.rapikan(e.target.value); });
  app.addEventListener("submit", function (e) {
    if (e.target.id !== "dm-masuk") return;
    e.preventDefault();
    var k = GD ? GD.rapikan(e.target.kode.value) : "", ket = document.getElementById("dm-kode-ket");
    if (!GD) gagalRuang(R.takBisa());
    else if (k.length === 5) masukRuang(k, false);
    else { ket.textContent = "Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."; ket.classList.add("err"); e.target.kode.focus(); R.Bunyi.salah(); }
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  // Tautan ajakan ?ruang=KODE: kode dirapikan dulu (hanya tanda kode), lalu langsung masuk sebagai tamu. Alamat dibersihkan supaya muat ulang kembali ke pilihan main.
  var undangan = GD ? GD.rapikan(new URLSearchParams(location.search).get("ruang")) : "";
  if (location.hash === "#main" || undangan) { try { history.replaceState(null, "", location.pathname + (undangan ? "" : location.search)); } catch (e) {} }
  lobi();
  if (undangan.length === 5) masukRuang(undangan, false);
})();
