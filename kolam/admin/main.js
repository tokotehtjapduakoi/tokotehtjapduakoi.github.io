/* Admin: bagian "Game ramai" (pemilik + 2 langkah). Server: kolam/main-hitung.sql. html() murni teks supaya bisa diuji tanpa DOM. */
(function (g) {
  "use strict";
  // Game yang tampil di rak (kolam/rak-game.js), supaya yang belum pernah dimainkan tetap terlihat dengan angka 0.
  var NAMA = { congklak: "Congklak Koi", "lima-lampion": "Lima Lampion", "ular-tangga": "Ular Tangga Lampion", "petak-kolam": "Petak Kolam", "empat-sejajar": "Empat Sejajar Teh", dam: "Dam Koi", "balik-kartu": "Balik Kartu Koi",
    ludo: "Ludo Karavan", catur: "Catur Kopitiam", "perang-kapal": "Perang Kapal Mahakam", "juragan-mahakam": "Juragan Mahakam", gaple: "Gaple", pasangan: "Pasangan Koi", sudoku: "Sudoku Teh", penyusup: "Penyusup di Kedai",
    jendral: "Jendral", "warna-kedai": "Warna Kedai", cangkulan: "Cangkulan", solitaire: "Solitaire Kopitiam" };
  function angka(n) { return Number.isInteger(n) && n >= 0 ? n : 0; }
  function html(d) {
    if (!d || typeof d !== "object" || !d.game || typeof d.game !== "object") return "";
    var L = Object.keys(NAMA).map(function (k) { var x = d.game[k] || {}; return { k: k, nama: NAMA[k], a: angka(x.hari_ini), b: angka(x.minggu), c: angka(x.bulan), o: angka(x.online) }; })
      .sort(function (x, y) { return y.c - x.c || y.b - x.b; });
    var jml = function (k) { return L.reduce(function (n, x) { return n + x[k]; }, 0); }, maks = Math.max(1, L[0].c), t = /^\d{4}-\d\d-\d\d$/.test(d.sejak) ? d.sejak.split("-").reverse().map(Number).join("/") : "";
    return '<section class="card"><h2>Game ramai</h2><p class="small muted">Berapa kali tiap game dimulai, termasuk oleh tamu yang belum masuk akun. Yang dihitung permainannya, bukan orangnya.' + (t ? " Dihitung sejak " + t + "." : " Belum ada yang tercatat.") + "</p>" +
      '<div class="stats"><div class="stat"><b>' + jml("a") + '</b><span>hari ini</span></div><div class="stat"><b>' + jml("b") + '</b><span>7 hari</span></div><div class="stat"><b>' + jml("c") + "</b><span>30 hari</span></div></div>" +
      '<table class="tiers sumber"><thead><tr><th scope="col">Game</th><th scope="col">Hari ini</th><th scope="col">7 hari</th><th scope="col">30 hari</th></tr></thead><tbody>' + L.map(function (x) {
        return "<tr><td><img src=\"../../assets/game/" + x.k + ".webp?v=1\" alt=\"\" width=\"60\" height=\"36\" loading=\"lazy\"><b>" + x.nama + "</b>" + (x.o ? ' <span class="small muted">' + x.o + " main online</span>" : "") + '<span class="batang" style="--p:' + Math.round(x.c / maks * 100) + '%" aria-hidden="true"></span></td><td>' + x.a + "</td><td>" + x.b + "</td><td><b>" + x.c + "</b></td></tr>";
      }).join("") + "</tbody></table></section>";
  }
  function muat(rpc) {
    return rpc("kk_main_laporan").then(html, function () { return '<section class="card"><h2>Game ramai</h2><p class="small muted">Hitungannya belum bisa dibuka. Coba lagi sebentar.</p></section>'; });
  }
  var api = { html: html, muat: muat, NAMA: NAMA };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.MainAdmin = api;
})(typeof window !== "undefined" ? window : globalThis);
