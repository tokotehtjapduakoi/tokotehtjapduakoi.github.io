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
    ["dam", "Dam Koi", "Lompati bidak lawan.", "1–2 online", "Papan", '<ellipse cx="12" cy="9" rx="7" ry="3"/><path d="M5 9v5c0 1.7 3.1 3 7 3s7-1.3 7-3V9"/>'],
    ["balik-kartu", "Balik Kartu Koi", "Jepit kartu lawan, balik jadi milikmu.", "1–2 pemain", "Papan", '<circle cx="9" cy="12" r="5"/><path d="M15 7a5 5 0 0 1 0 10"/><path d="M18 5l2 2-2 2"/>'],
    ["ludo", "Ludo Karavan", "Bawa empat bidak pulang.", "1–4 online", "Papan", '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
    ["catur", "Catur Kopitiam", "Kepung raja lawan.", "1–2 online", "Papan", '<path d="M9 20h6M8 17h8M10 17c0-4-2-5-2-8a4 4 0 0 1 8 0c0 3-2 4-2 8M12 3v3M10.5 4.5h3"/>'],
    ["perang-kapal", "Perang Kapal Mahakam", "Sembunyikan armada, tebak letak kapal lawan.", "1–2 online", "Papan", '<path d="M3 15h18l-2.5 5h-13zM7 15v-4h8l2 4M10 11V6l4 2.5L10 11"/>'],
    ["juragan-mahakam", "Juragan Mahakam", "Berlayar, buka lapak, jual muatan.", "1–4 online", "Papan", '<path d="M3 15h18l-3 5H6zM11 15V3l7 9h-7M8 15V8l-4 7"/>'],
    ["gaple", "Gaple", "Sambung balok, habiskan duluan.", "Lawan komputer", "Papan", '<rect x="3" y="8" width="18" height="9" rx="2"/><path d="M12 8v9"/><circle cx="7.5" cy="12.5" r="1"/><circle cx="15" cy="10.5" r="1"/><circle cx="18" cy="14.5" r="1"/>'],
    ["pasangan", "Pasangan Koi", "Buka dua kartu, cari yang sama.", "1–2 pemain", "Teka-teki", '<rect x="3" y="5" width="8" height="14" rx="2"/><rect x="13" y="5" width="8" height="14" rx="2"/><path d="M7 10v4M17 10v4"/>'],
    ["sudoku", "Sudoku Teh", "Isi angka 1 sampai 9.", "Sendiri", "Teka-teki", '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'],
    ["penyusup", "Penyusup di Kedai", "Cari siapa yang mengacau tehnya.", "5–15 online", "Tebak peran", '<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M4 12.500h12"/><path d="M7.500 12.500h1.500M11 12.500h1.500"/><path d="M8 3v3M12 3v3"/>'],
    ["jendral", "Jendral", "Adu tinggi kartu, habiskan duluan.", "3–4 online", "Kartu", '<rect x="3" y="7" width="9" height="13" rx="2"/><path d="M9 4h9a2 2 0 0 1 2 2v11"/><path d="M7.5 10.5l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/>'],
    ["warna-kedai", "Warna Kedai", "Cocokkan rasa atau angka, habiskan duluan.", "2–4 online", "Kartu", '<rect x="3" y="5" width="8" height="12" rx="2"/><rect x="13" y="7" width="8" height="12" rx="2"/><path d="M7 9v4M15.5 13h3M17 11.5v3"/>'],
    ["cangkulan", "Cangkulan", "Ikuti gambarnya, tidak punya ya nyangkul.", "Lawan komputer", "Kartu", '<rect x="4" y="7" width="8" height="12" rx="2"/><path d="M14 20 20 6M16 5c3-1 5 0 5 3"/>'],
    ["solitaire", "Solitaire Kopitiam", "Susun kartu dari As sampai Raja.", "Sendiri", "Kartu", '<rect x="4" y="6" width="10" height="14" rx="2"/><path d="M8 4h10a2 2 0 0 1 2 2v12"/><path d="M9 11l1.5 2.5L9 16l-1.5-2.5z"/>']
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
    h += barisJuara();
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
    var w = document.getElementById("rak-game"), p = document.getElementById("pj-wadah");
    if (w) w.innerHTML = isi();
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
  g.RakGame = { html: function (kartuMahjong, klien) { mahjong = kartuMahjong || ""; sb = klien || sb; periksa(); muatPapan(pj.lingkup); return '<div id="rak-game" class="rak">' + isi() + "</div>"; },
    // Papan Juara utuh untuk tab Juara. gambarPemuat = HTML pemuat bertema dari app.js.
    papan: function (klien, gambarPemuat) { sb = klien || sb; pemuat = gambarPemuat || ""; muatPapan(pj.lingkup); return '<div id="pj-wadah" class="rak">' + isiPapan() + "</div>"; } };
})(window);
