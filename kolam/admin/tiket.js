/* Admin: bagian "Tiket Main" (pemilik + 2 langkah). Server: kolam/tiket-main.sql. html() murni teks supaya bisa diuji tanpa DOM. */
(function (g) {
  "use strict";
  var ALAMAT = "https://koi.dkandco.id/kolam/?tab=game&tiket=", JENIS = { hadiah: "Hadiah", jual: "Dijual" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function angka(n) { return Number.isInteger(n) && n >= 0 ? n : 0; }
  function kode(k) { return /^[2-9A-HJ-NP-Z]{8}$/.test(k) ? k : ""; }
  function indah(k) { return k.slice(0, 4) + "-" + k.slice(4); }
  function tgl(s) { var t = Date.parse(s); return t ? new Date(t + 8 * 3600e3).toISOString().slice(0, 10).split("-").reverse().map(Number).join("/") : ""; }
  function pesan(k, hangus) { return "Tiket Main Kolam Koi: 24 jam bebas main semua game. Kodenya " + indah(k) + ", tukar di " + ALAMAT + k + (tgl(hangus) ? " paling lambat " + tgl(hangus) : "") + "."; }
  function status(t, kini) {
    if (t.dipakai_at) return "Ditukar " + tgl(t.dipakai_at) + (t.nama ? " oleh " + esc(t.nama) : "");
    if (t.batal_at) return "Dibatalkan"; if (Date.parse(t.hangus_at) <= kini) return "Hangus";
    return "Belum ditukar, sampai " + tgl(t.hangus_at);
  }
  function html(d, baru, kini) {
    if (!d || typeof d !== "object" || !Array.isArray(d.daftar)) return "";
    var r = d.rekap || {}, L = d.daftar.filter(function (t) { return t && kode(t.kode) && JENIS[t.jenis]; });
    baru = (baru || []).filter(kode);
    return '<section class="card"><h2>Buat Tiket Main</h2><p class="small muted">Satu kode membuka semua game 24 jam sejak ditukar. Tiket tidak memberi cap, poin, atau Skor Juara.</p>' +
      '<form id="tk-form" style="display:grid;gap:12px"><label for="tk-jenis">Untuk apa<select id="tk-jenis" class="txt"><option value="hadiah">Hadiah</option><option value="jual">Dijual</option></select></label>' +
      '<label for="tk-jumlah">Berapa tiket (1 sampai 50)<input id="tk-jumlah" class="txt" type="number" inputmode="numeric" min="1" max="50" value="1"></label>' +
      '<label for="tk-catatan">Catatan, boleh kosong<input id="tk-catatan" class="txt" maxlength="60" style="text-transform:none" placeholder="Hadiah lomba malam Minggu"></label>' +
      '<button type="submit" class="btn">Buat tiket</button></form></section>' +
      (baru.length ? '<section class="card" id="tk-baru"><h2>' + baru.length + " tiket baru</h2><ul class=\"small\" style=\"columns:2;margin:0;padding-left:18px\">" + baru.map(function (k) { return "<li><b>" + indah(k) + "</b></li>"; }).join("") + '</ul><button type="button" class="btn gold" id="tk-salin">Salin semua pesan</button></section>' : "") +
      '<section class="card"><h2>Ringkasan</h2><ul class="small">' + Object.keys(JENIS).map(function (j) { var x = r[j] || {}; return "<li><b>" + JENIS[j] + ":</b> " + angka(x.dibuat) + " dibuat, " + angka(x.dipakai) + " ditukar, " + angka(x.sisa) + " belum ditukar</li>"; }).join("") + "</ul></section>" +
      '<section class="card"><h2>Daftar tiket</h2>' + (L.length ? L.map(function (t) {
        var hidup = !t.dipakai_at && !t.batal_at && Date.parse(t.hangus_at) > kini;
        return '<div class="voucher"><b>' + indah(t.kode) + '</b><span class="small">' + JENIS[t.jenis] + '</span><span class="small muted" style="grid-column:1/-1">' + status(t, kini) + (t.catatan ? ". " + esc(t.catatan) : "") + "</span>" +
          (hidup ? '<button type="button" class="btn ghost sm" data-tk-salin="' + t.kode + '">Salin pesan</button><button type="button" class="btn ghost sm" data-tk-batal="' + t.kode + '">Batalkan</button>' : "") + "</div>";
      }).join("") : '<p class="small muted">Belum ada tiket.</p>') + "</section>";
  }
  function salin(teks, kabar) { return Promise.resolve().then(function () { return g.navigator.clipboard.writeText(teks); }).then(function () { kabar("Tersalin. Tempel di chat."); }, function () { g.prompt("Salin teks ini:", teks); }); }
  var baru = [], data = null;
  function muat(rpc) { return rpc("kk_tiket_daftar").then(function (d) { data = d; return html(d, baru, Date.now()); }); }
  function ikat(app, rpc, kabar, galat, ulang) {
    function cari(k) { return ((data && data.daftar) || []).filter(function (t) { return t.kode === k; })[0] || {}; }
    var f = app.querySelector("#tk-form"), s = app.querySelector("#tk-salin"); if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault(); var b = f.querySelector("button"), n = Number(app.querySelector("#tk-jumlah").value); if (b.disabled) return;
      if (!Number.isInteger(n) || n < 1 || n > 50) return kabar("Jumlah tiket 1 sampai 50.");
      b.disabled = true;
      rpc("kk_tiket_buat", { p_jumlah: n, p_jenis: app.querySelector("#tk-jenis").value, p_catatan: app.querySelector("#tk-catatan").value })
        .then(function (k) { baru = k || []; kabar(baru.length + " tiket dibuat."); return ulang(); }).catch(function (x) { b.disabled = false; kabar(galat(x)); });
    };
    if (s) s.onclick = function () { salin(baru.map(function (k) { return pesan(k, cari(k).hangus_at); }).join("\n"), kabar); };
    app.querySelectorAll("[data-tk-salin]").forEach(function (b) { b.onclick = function () { var k = b.dataset.tkSalin; salin(pesan(k, cari(k).hangus_at), kabar); }; });
    app.querySelectorAll("[data-tk-batal]").forEach(function (b) { b.onclick = function () {
      if (!g.confirm("Batalkan tiket " + indah(b.dataset.tkBatal) + "? Kodenya tidak bisa dipakai lagi.")) return;
      b.disabled = true; rpc("kk_tiket_batal", { p_kode: b.dataset.tkBatal }).then(function (ya) { kabar(ya ? "Tiket dibatalkan." : "Tiket ini sudah ditukar."); return ulang(); }).catch(function (x) { b.disabled = false; kabar(galat(x)); });
    }; });
  }
  var api = { html: html, pesan: pesan, muat: muat, ikat: ikat };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.TiketAdmin = api;
})(typeof window !== "undefined" ? window : globalThis);
