/* Rak game tab Game Kolam Koi. Hanya menampilkan game yang foldernya benar-benar ada di website,
   jadi game yang belum naik tidak pernah muncul. Papan Juara (papan-juara.js) hanya membaca fungsi server kk_juara_papan;
   kalau fungsi itu belum ada atau gagal dijawab, papan tidak digambar dan rak tetap jalan. */
(function (g) {
  "use strict";
  var S = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  // [id, nama, penjelas, jumlah orang, kelompok, cara main bareng: h = satu HP, b = beda HP]. Sampul: assets/game/<id>.webp (dibuat gambar-tautan/marun-game/sampul.py)
  var GAME = [
    ["congklak", "Congklak Koi", "Sebar biji, isi lumbungmu.", "1–2 orang", "Papan", "h"],
    ["lima-lampion", "Lima Lampion", "Lima sejajar, menang.", "1–2 orang", "Papan", "h"],
    ["ular-tangga", "Ular Tangga Lampion", "Lempar dadu, naik jembatan.", "1–4 orang", "Papan", "h"],
    ["petak-kolam", "Petak Kolam", "Tutup petak, rebut kolam.", "1–2 orang", "Papan", "h"],
    ["empat-sejajar", "Empat Sejajar Teh", "Jatuhkan cup, sejajarkan empat.", "1–2 orang", "Papan", "h"],
    ["dam", "Dam Koi", "Lompati bidak lawan.", "1–2 orang", "Papan", "hb"],
    ["balik-kartu", "Balik Kartu Koi", "Jepit kartu lawan, balik jadi milikmu.", "1–2 orang", "Papan", "h"],
    ["ludo", "Ludo Karavan", "Bawa empat bidak pulang.", "1–4 orang", "Papan", "hb"],
    ["catur", "Catur Kopitiam", "Kepung raja lawan.", "1–2 orang", "Papan", "hb"],
    ["perang-kapal", "Perang Kapal Mahakam", "Sembunyikan armada, tebak letak kapal lawan.", "1–2 orang", "Papan", "hb"],
    ["juragan-mahakam", "Juragan Mahakam", "Berlayar, buka lapak, jual muatan.", "1–4 orang", "Papan", "hb"],
    ["gaple", "Gaple", "Sambung balok, habiskan duluan.", "1–4 orang", "Papan", "b"],
    ["pasangan", "Pasangan Koi", "Buka dua kartu, cari yang sama.", "1–2 orang", "Teka-teki", "h"],
    ["sudoku", "Sudoku Teh", "Isi angka 1 sampai 9.", "Sendiri", "Teka-teki", ""],
    ["penyusup", "Penyusup di Kedai", "Cari siapa yang mengacau tehnya.", "5–15 orang", "Tebak peran", "b"],
    ["jendral", "Jendral", "Adu tinggi kartu, habiskan duluan.", "1 atau 3–4 orang", "Kartu", "b"],
    ["warna-kedai", "Warna Kedai", "Cocokkan rasa atau angka, habiskan duluan.", "1–4 orang", "Kartu", "b"],
    ["cangkulan", "Cangkulan", "Ikuti gambarnya, tidak punya ya nyangkul.", "1–4 orang", "Kartu", "b"],
    ["solitaire", "Solitaire Kopitiam", "Susun kartu dari As sampai Raja.", "Sendiri", "Kartu", ""]
  ];
  var KELOMPOK = ["Papan", "Teka-teki", "Kartu", "Tebak peran", "Mahjong"], KUNCI = "kk_rak_ada_8";
  var ada = null, pil = "Semua", mahjong = "", cek = null, pemuat = "";
  var sb = null, pj = { lingkup: "bulan", data: {}, kapan: {}, sedang: null }, PJ_SEGAR = 60000;
  try { ada = JSON.parse(sessionStorage.getItem(KUNCI)); } catch (e) {}
  if (!Array.isArray(ada)) ada = null;

  function terakhir() {
    try {
      var a = JSON.parse(localStorage.getItem("kk_game_terakhir")) || [];
      return a.filter(function (x) { return x && typeof x.id === "string"; }).map(function (x) { return x.id; });
    } catch (e) { return []; }
  }
  var MAHJONG = [
    ["mahjong", "Mahjong Koi", "Cocokkan ubin yang kembar.", "Sendiri", "Mahjong", ""],
    ["mahjong4", "Mahjong 4 Pemain", "Ngumpul dulu, baru buka ubin.", "4 orang", "Mahjong", "b"]
  ];
  function cara(x) {
    return '<span class="rak-cara"><span>' + x[3] + "</span>" + (x[5].indexOf("h") >= 0 ? '<span class="rak-c rak-ch">Satu HP</span>' : "") + (x[5].indexOf("b") >= 0 ? '<span class="rak-c rak-cb">Beda HP</span>' : "") + "</span>";
  }
  function kartu(x) {
    return '<a class="rak-kartu rak-ubin" href="' + x[0] + '/"><img src="../assets/game/' + x[0] + '.webp?v=1" alt="" width="400" height="240" loading="lazy" decoding="async"><span class="rak-isi"><strong>' + x[1] +
      '</strong><span class="rak-ket">' + x[2] + "</span>" + cara(x) + "</span></a>";
  }
  // Satu game besar di atas, berganti tiap hari memakai tanggal HP; urutan rak di bawahnya tidak berubah.
  function hariIni() {
    var siap = GAME.filter(function (x) { return ada && ada.indexOf(x[0]) >= 0; }); if (!siap.length) return "";
    var d = new Date(), x = siap[Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % siap.length];
    return '<a class="rak-kartu rak-besar" href="' + x[0] + '/"><img src="../assets/game/' + x[0] + '-lebar.webp?v=1" alt="" width="840" height="420"><span class="rak-besar-isi"><span class="rak-hari">Game hari ini</span><strong>' + x[1] +
      '</strong></span><span class="rak-besar-kaki"><span class="rak-isi"><span class="rak-ket">' + x[2] + "</span>" + cara(x) + '</span><span class="btn sm gold" aria-hidden="true">Main</span></span></a>';
  }
  function isi() {
    var siap = GAME.filter(function (x) { return ada && ada.indexOf(x[0]) >= 0; });
    if (!siap.length) return mahjong; // belum ada game lain: tab Game tetap seperti dulu
    var h = "", lanjut = terakhir().map(function (id) { return siap.filter(function (x) { return x[0] === id; })[0]; }).filter(Boolean).slice(0, 3);
    if (lanjut.length) h += '<section class="rak-lanjut" aria-label="Lanjutkan"><h3>Lanjutkan</h3><div class="rak-geser">' +
      lanjut.map(function (x) { return '<a class="btn ghost" href="' + x[0] + '/">' + x[1] + "</a>"; }).join("") + "</div></section>";
    h += barisJuara();
    var kel = KELOMPOK.filter(function (k) { return k === "Mahjong" ? mahjong : siap.some(function (x) { return x[4] === k; }); });
    h += '<div class="rak-pil" role="group" aria-label="Saring game">' + ["Semua"].concat(kel).map(function (k) {
      return '<button type="button" class="rak-p" data-rak-pil="' + k + '" aria-pressed="' + (k === pil) + '">' + k + "</button>";
    }).join("") + "</div>" + '<ul class="rak-arti"><li><img src="../assets/adegan/main-satu-hp.svg?v=1" alt="Dua pemain bergantian memakai satu HP" width="240" height="130" loading="lazy"><span class="rak-c rak-ch">Satu HP</span></li><li><img src="../assets/adegan/main-beda-hp.svg?v=1" alt="Tiap pemain memakai HP sendiri, terhubung lewat internet" width="240" height="130" loading="lazy"><span class="rak-c rak-cb">Beda HP</span></li></ul>';
    kel.forEach(function (k) {
      if (pil !== "Semua" && pil !== k) return;
      h += '<section class="rak-kel"><h3>' + k + "</h3><div class=\"rak-kisi\">" + (k === "Mahjong" ? MAHJONG : siap.filter(function (x) { return x[4] === k; })).map(kartu).join("") + "</div></section>";
    });
    return h + '<p class="rak-catatan small muted">Main gratis. Skor tidak bisa ditukar poin atau uang.</p>';
  }
  // Papan Juara tinggal di tab Juara; di tab Game cukup satu baris menuju ke sana, supaya daftar game langsung terlihat.
  function barisJuara() {
    if (!g.PapanJuara) return "";
    var d = pj.data[pj.lingkup], a = d && d.aku, n = a && Number.isInteger(a.urut) && a.urut > 0 ? a.urut : 0;
    return '<button type="button" class="rak-kartu rak-juara" data-ke-juara><svg class="rak-ikon" viewBox="0 0 24 24" aria-hidden="true" ' + S +
      '><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.500 20h7M10 17h4"/></svg><span class="rak-isi"><strong>Papan Juara</strong><span class="rak-ket">' +
      (n ? "Kamu di urutan ke-" + n + (pj.lingkup === "minggu" ? " minggu ini" : " bulan ini") : "Lihat siapa yang memimpin") +
      '</span></span><svg class="rak-panah" viewBox="0 0 24 24" aria-hidden="true" ' + S + '><path d="M9 5l7 7-7 7"/></svg></button>';
  }
  function isiPapan() {
    var h = g.PapanJuara ? g.PapanJuara.html(pj.data[pj.lingkup], pj.lingkup) : "";
    if (h) return h;
    return '<section class="pj card" aria-label="Papan Juara"><h3>Papan Juara</h3>' + (pj.gagal
      ? '<p role="status">Papan belum bisa dimuat. Coba lagi sebentar.</p><button type="button" class="btn ghost" data-pj="' + pj.lingkup + '">Coba lagi</button>'
      : (pemuat || '<p class="pj-ket" role="status">Memuat papan…</p>')) + "</section>";
  }
  function gambar() {
    var w = document.getElementById("rak-game"), a = document.getElementById("rak-hari"), p = document.getElementById("pj-wadah");
    if (w) w.innerHTML = isi();
    if (a) a.innerHTML = hariIni();
    if (p) p.innerHTML = isiPapan();
  }
  // Papan baru berpindah (minggu/bulan) sesudah server menjawab; gagal = tetap di papan yang sedang tampil.
  function muatPapan(l) {
    if (!sb || !g.PapanJuara || pj.sedang === l) return;
    if (pj.data[l] && Date.now() - pj.kapan[l] < PJ_SEGAR) { if (pj.lingkup !== l) { pj.lingkup = l; gambar(); } return; }
    pj.sedang = l;
    Promise.resolve(sb.rpc("kk_juara_papan", { p_lingkup: l })).then(function (r) {
      if (r && !r.error && r.data && Array.isArray(r.data.papan)) { pj.data[l] = r.data; pj.kapan[l] = Date.now(); pj.lingkup = l; pj.gagal = false; }
      else pj.gagal = !pj.data[pj.lingkup];
    }, function () { pj.gagal = !pj.data[pj.lingkup]; }).then(function () {
      pj.sedang = null; gambar(); var s = document.querySelector('[data-pj="' + pj.lingkup + '"]'); if (s && document.activeElement === document.body) s.focus();
    });
  }
  function periksa() {
    if (ada || cek) return;
    cek = Promise.all(GAME.map(function (x) {
      return fetch(x[0] + "/index.html", { method: "HEAD" }).then(function (r) { return r.ok ? x[0] : null; }, function () { return null; });
    })).then(function (a) {
      ada = a.filter(Boolean);
      try { sessionStorage.setItem(KUNCI, JSON.stringify(ada)); } catch (e) {}
      gambar();
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-rak-pil]"), p = e.target.closest && e.target.closest("[data-pj]");
    if (e.target.closest && e.target.closest("[data-ke-juara]")) { if (g.RakGame.keJuara) g.RakGame.keJuara(); return; }
    if (p) { muatPapan(p.getAttribute("data-pj") === "minggu" ? "minggu" : "bulan"); return; }
    if (!b) return;
    pil = b.getAttribute("data-rak-pil"); gambar();
    var s = document.querySelector('[data-rak-pil="' + pil + '"]'); if (s) s.focus();
  });
  g.RakGame = { hari: function () { return '<div id="rak-hari" class="rak">' + hariIni() + "</div>"; }, html: function (kartuMahjong, klien) { mahjong = kartuMahjong || ""; sb = klien || sb; periksa(); muatPapan(pj.lingkup); return '<div id="rak-game" class="rak">' + isi() + "</div>"; },
    // Papan Juara utuh untuk tab Juara. gambarPemuat = HTML pemuat bertema dari app.js.
    papan: function (klien, gambarPemuat) { sb = klien || sb; pemuat = gambarPemuat || ""; muatPapan(pj.lingkup); return '<div id="pj-wadah" class="rak">' + isiPapan() + "</div>"; } };
})(window);
