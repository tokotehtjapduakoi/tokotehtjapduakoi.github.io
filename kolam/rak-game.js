/* Rak game tab Game Kolam Koi. Hanya menampilkan game yang foldernya benar-benar ada di website,
   jadi game yang belum naik tidak pernah muncul. Papan Juara (papan-juara.js) hanya membaca fungsi server kk_juara_papan;
   kalau fungsi itu belum ada atau gagal dijawab, papan tidak digambar dan rak tetap jalan. */
(function (g) {
  "use strict";
  var S = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  // [id, nama, penjelas, pemain, kelompok, gambar ikon (viewBox 24)]
  var GAME = [
    ["congklak", "Congklak Koi", "Sebar biji, isi lumbungmu.", "1–2 pemain", "Papan", '<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="8" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/>'],
    ["lima-lampion", "Lima Lampion", "Lima sejajar, menang.", "1–2 pemain", "Papan", '<path d="M4 20 20 4"/><circle cx="6" cy="18" r="1.8"/><circle cx="10" cy="14" r="1.8"/><circle cx="14" cy="10" r="1.8"/><circle cx="18" cy="6" r="1.8"/>'],
    ["ular-tangga", "Ular Tangga Lampion", "Lempar dadu, naik jembatan.", "1–4 pemain", "Papan", '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/>'],
    ["petak-kolam", "Petak Kolam", "Tutup petak, rebut kolam.", "1–2 pemain", "Papan", '<path d="M6 6h12v12H6zM12 6v12M6 12h6"/><circle cx="6" cy="6" r="1.2"/><circle cx="18" cy="6" r="1.2"/><circle cx="6" cy="18" r="1.2"/><circle cx="18" cy="18" r="1.2"/>'],
    ["empat-sejajar", "Empat Sejajar Teh", "Jatuhkan cup, sejajarkan empat.", "1–2 pemain", "Papan", '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="15" r="1.8"/><circle cx="12" cy="15" r="1.8"/><circle cx="16" cy="15" r="1.8"/><circle cx="12" cy="10" r="1.8"/>'],
    ["dam", "Dam Koi", "Lompati bidak lawan.", "1–2 pemain", "Papan", '<ellipse cx="12" cy="9" rx="7" ry="3"/><path d="M5 9v5c0 1.7 3.1 3 7 3s7-1.3 7-3V9"/>'],
    ["balik-kartu", "Balik Kartu Koi", "Jepit kartu lawan, balik jadi milikmu.", "1–2 pemain", "Papan", '<circle cx="9" cy="12" r="5"/><path d="M15 7a5 5 0 0 1 0 10"/><path d="M18 5l2 2-2 2"/>'],
    ["ludo", "Ludo Karavan", "Bawa empat bidak pulang.", "1–4 pemain", "Papan", '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
    ["catur", "Catur Kopitiam", "Kepung raja lawan.", "1–2 pemain", "Papan", '<path d="M9 20h6M8 17h8M10 17c0-4-2-5-2-8a4 4 0 0 1 8 0c0 3-2 4-2 8M12 3v3M10.5 4.5h3"/>'],
    ["mancala", "Mancala Dua Baris", "Tabur satu putaran, tangkap biji lawan.", "1–2 pemain", "Papan", '<rect x="2" y="5" width="20" height="14" rx="4"/><circle cx="7" cy="9.5" r="1.5"/><circle cx="12" cy="9.5" r="1.5"/><circle cx="17" cy="9.5" r="1.5"/><circle cx="7" cy="14.5" r="1.5"/><circle cx="12" cy="14.5" r="1.5"/><circle cx="17" cy="14.5" r="1.5"/>'],
    ["silang-bulat", "Silang Bulat Koi", "Tiga sejajar, rebut rondenya.", "1–2 pemain", "Papan", '<path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><circle cx="12" cy="12" r="1.6"/><path d="M4.8 4.8l2.4 2.4M7.2 4.8 4.8 7.2"/>'],
    ["pasangan", "Pasangan Koi", "Buka dua kartu, cari yang sama.", "1–2 pemain", "Teka-teki", '<rect x="3" y="5" width="8" height="14" rx="2"/><rect x="13" y="5" width="8" height="14" rx="2"/><path d="M7 10v4M17 10v4"/>'],
    ["sudoku", "Sudoku Teh", "Isi angka 1 sampai 9.", "Sendiri", "Teka-teki", '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'],
    ["geser-kolam", "Geser Kolam", "Geser keping sampai gambarnya utuh.", "Sendiri", "Teka-teki", '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M14 17h6M17.5 14.5 20 17l-2.5 2.5"/>'],
    ["ranjau-kolam", "Ranjau Kolam", "Buka air, hindari kail.", "Sendiri", "Teka-teki", '<circle cx="12" cy="4.5" r="1.5"/><path d="M12 6v9a4 4 0 0 1-8 0v-2M4 13l-1.5 2M4 13l2 1.5"/><path d="M16 18c1.5-1.5 3-1.5 5 0"/>'],
    ["labirin", "Labirin Lampion", "Antar koi ke cup teh.", "Sendiri", "Teka-teki", '<path d="M3 3h18v18H3zM8 3v9h4M16 21v-9M8 21v-4h4M16 8h5"/>'],
    ["cari-kata", "Cari Kata Teh", "Temukan kata di antara huruf.", "Sendiri", "Teka-teki", '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M8 13l2.5-6 2.5 6M9 11h3"/>'],
    ["tebak-huruf", "Tebak Huruf Koi", "Tebak katanya sebelum air habis.", "Sendiri", "Teka-teki", '<path d="M6 4h12M7 4c-3 3-4 6-4 9 0 4 3 7 9 7s9-3 9-7c0-3-1-6-4-9"/><path d="M4 12c2-1.5 4 1.5 6 0s4 1.5 6 0 3 .5 4 0"/>'],
    ["solitaire", "Solitaire Kopitiam", "Susun kartu dari As sampai Raja.", "Sendiri", "Kartu", '<rect x="4" y="6" width="10" height="14" rx="2"/><path d="M8 4h10a2 2 0 0 1 2 2v12"/><path d="M9 11l1.5 2.5L9 16l-1.5-2.5z"/>']
  ];
  var KELOMPOK = ["Papan", "Teka-teki", "Kartu", "Mahjong"], KUNCI = "kk_rak_ada_2";
  var ada = null, pil = "Semua", mahjong = "", cek = null;
  var sb = null, pj = { lingkup: "bulan", data: {}, kapan: {}, sedang: null }, PJ_SEGAR = 60000;
  try { ada = JSON.parse(sessionStorage.getItem(KUNCI)); } catch (e) {}
  if (!Array.isArray(ada)) ada = null;

  function terakhir() {
    try {
      var a = JSON.parse(localStorage.getItem("kk_game_terakhir")) || [];
      return a.filter(function (x) { return x && typeof x.id === "string"; }).map(function (x) { return x.id; });
    } catch (e) { return []; }
  }
  function kartu(x) {
    return '<a class="rak-kartu" href="' + x[0] + '/"><svg class="rak-ikon" viewBox="0 0 24 24" aria-hidden="true" ' + S + ">" + x[5] +
      '</svg><span class="rak-isi"><strong>' + x[1] + '</strong><span class="rak-ket">' + x[2] + '</span></span><span class="rak-pemain">' + x[3] + "</span></a>";
  }
  function isi() {
    var siap = GAME.filter(function (x) { return ada && ada.indexOf(x[0]) >= 0; });
    if (!siap.length) return mahjong; // belum ada game lain: tab Game tetap seperti dulu
    var h = "", lanjut = terakhir().map(function (id) { return siap.filter(function (x) { return x[0] === id; })[0]; }).filter(Boolean).slice(0, 3);
    if (lanjut.length) h += '<section class="rak-lanjut" aria-label="Lanjutkan"><h3>Lanjutkan</h3><div class="rak-geser">' +
      lanjut.map(function (x) { return '<a class="btn ghost" href="' + x[0] + '/">' + x[1] + "</a>"; }).join("") + "</div></section>";
    if (g.PapanJuara) h += g.PapanJuara.html(pj.data[pj.lingkup], pj.lingkup);
    var kel = KELOMPOK.filter(function (k) { return k === "Mahjong" || siap.some(function (x) { return x[4] === k; }); });
    h += '<div class="rak-pil" role="group" aria-label="Saring game">' + ["Semua"].concat(kel).map(function (k) {
      return '<button type="button" class="rak-p" data-rak-pil="' + k + '" aria-pressed="' + (k === pil) + '">' + k + "</button>";
    }).join("") + "</div>";
    kel.forEach(function (k) {
      if (pil !== "Semua" && pil !== k) return;
      h += '<section class="rak-kel"><h3>' + k + "</h3>" + (k === "Mahjong" ? mahjong :
        siap.filter(function (x) { return x[4] === k; }).map(kartu).join("")) + "</section>";
    });
    return h;
  }
  function gambar() { var w = document.getElementById("rak-game"); if (w) w.innerHTML = isi(); }
  // Papan baru berpindah (minggu/bulan) sesudah server menjawab; gagal = tetap di papan yang sedang tampil.
  function muatPapan(l) {
    if (!sb || !g.PapanJuara || pj.sedang === l) return;
    if (pj.data[l] && Date.now() - pj.kapan[l] < PJ_SEGAR) { if (pj.lingkup !== l) { pj.lingkup = l; gambar(); } return; }
    pj.sedang = l;
    Promise.resolve(sb.rpc("kk_juara_papan", { p_lingkup: l })).then(function (r) {
      if (r && !r.error && r.data && Array.isArray(r.data.papan)) { pj.data[l] = r.data; pj.kapan[l] = Date.now(); pj.lingkup = l; gambar(); }
    }, function () {}).then(function () {
      pj.sedang = null; var s = document.querySelector('[data-pj="' + pj.lingkup + '"]'); if (s && document.activeElement === document.body) s.focus();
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
    if (p) { muatPapan(p.getAttribute("data-pj") === "minggu" ? "minggu" : "bulan"); return; }
    if (!b) return;
    pil = b.getAttribute("data-rak-pil"); gambar();
    var s = document.querySelector('[data-rak-pil="' + pil + '"]'); if (s) s.focus();
  });
  g.RakGame = { html: function (kartuMahjong, klien) { mahjong = kartuMahjong || ""; sb = klien || sb; periksa(); muatPapan(pj.lingkup); return '<div id="rak-game" class="rak">' + isi() + "</div>"; } };
})(window);
