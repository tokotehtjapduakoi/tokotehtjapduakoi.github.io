/* Papan Juara game Kolam Koi: menggambar jawaban fungsi server kk_juara_papan. Murni teks, tanpa DOM.
   Nama member datang dari member lain, jadi SEMUA isi dari server lewat esc() atau dipaksa jadi bilangan bulat. */
(function (g) {
  "use strict";
  var ATAS = 10, NAMA = { minggu: "minggu ini", bulan: "bulan ini" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bulat(v) { return Number.isInteger(v) && v >= 0 ? v : null; }
  function html(d, lingkup) {
    if (!d || typeof d !== "object" || !Array.isArray(d.papan)) return "";
    lingkup = lingkup === "minggu" ? "minggu" : "bulan";
    var baris = d.papan.filter(function (x) { return x && bulat(x.urut) && bulat(x.skor) !== null; }).slice(0, ATAS);
    var aku = d.aku && bulat(d.aku.urut) && bulat(d.aku.skor) !== null ? d.aku : null;
    var h = '<section class="pj card" aria-label="Papan Juara"><h3>Papan Juara</h3><div class="pj-pil" role="group" aria-label="Pilih papan">' +
      ["bulan", "minggu"].map(function (k) {
        return '<button type="button" class="rak-p" data-pj="' + k + '" aria-pressed="' + (k === lingkup) + '">' + (k === "bulan" ? "Bulan ini" : "Minggu ini") + "</button>";
      }).join("") + "</div>";
    if (!baris.length) h += '<p class="pj-kosong">Belum ada nama di papan ' + NAMA[lingkup] + ". Klaim nota belanja, menang satu game, dan namamu jadi yang pertama.</p>";
    else {
      h += '<ol class="pj-daftar">' + baris.map(function (x) {
        return "<li" + (x.aku === true ? ' class="pj-aku"' : "") + '><span class="pj-urut">' + x.urut + '</span><span class="pj-nama">' + esc(x.nama) + (x.aku === true ? " (kamu)" : "") +
          '</span><span class="pj-skor">' + x.skor + "</span></li>";
      }).join("") + "</ol>";
      if (aku && aku.urut > ATAS) h += '<p class="pj-ku">Posisimu sekarang ke-' + aku.urut + " dengan " + aku.skor + " Skor&nbsp;Juara.</p>";
      else if (!aku) h += '<p class="pj-ku">Klaim nota belanja, lalu menang game dalam 24 jam supaya namamu masuk.</p>';
    }
    // peringkat 0 = Juara Minggu: hanya di papan minggu; peringkat 1 ke atas hanya di papan bulan
    var mg = lingkup === "minggu", hadiah = Array.isArray(d.hadiah) ? d.hadiah.filter(function (x) { return x && (mg ? x.peringkat === 0 : bulat(x.peringkat) && x.peringkat >= 1) && typeof x.nama === "string" && x.nama; }).slice(0, 6) : [];
    if (hadiah.length) h += '<div class="pj-hadiah"><h4>Hadiah ' + (mg ? "minggu" : "bulan") + ' ini</h4><ul>' + hadiah.map(function (x) {
      return "<li>Juara " + (mg ? "Minggu" : x.peringkat) + ": " + (bulat(x.jumlah) > 1 ? x.jumlah + " " : "") + esc(x.nama) + "</li>";
    }).join("") + "</ul></div>";
    return h + '<p class="pj-ket">Skor&nbsp;Juara didapat dari menang game dalam 24 jam sesudah klaim nota. Nama Kolam kamu tampil di papan ini.</p></section>';
  }
  var api = { html: html };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.PapanJuara = api;
})(typeof window !== "undefined" ? window : globalThis);
