/* Set kosmetik game (bidak, kartu): satu bawaan gratis + set yang terbuka dari cap belanja. Tampilan saja, tidak membantu menang.
   Hak selalu dihitung dari jumlah cap (GameCap, baca saja), tidak pernah dari yang tersimpan di HP: pilihan tersimpan diperiksa ulang tiap dipasang.
   Pakai: var Kos = GameKosmetik.buat({ kunci, awalan, sebutan, ket, daftar: [{ id, nama, tingkat, butuh, efek }], contoh: function (id) { return html dari kode } });
   Kos.pasang() memasang kelas <awalan><id> di body; Kos.buka() membuka dialog pilih. Warna dan bentuk tiap set ada di CSS game. */
(function (g) {
  "use strict";
  function terbuka(a, cap) { return !a.butuh || (typeof cap === "number" && cap >= a.butuh); }
  function pilih(daftar, id, cap) { return daftar.filter(function (a) { return a.id === id && terbuka(a, cap); })[0] || daftar[0]; }
  var GEMBOK = '<svg class="gm-kos-gembok" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
  function buat(o) {
    var R = g.GameRangka, D = o.daftar, capServer = null;
    // shortcut: hanya untuk pratinjau di host lokal, ?capuji=N mengisi jumlah cap; di host lain diabaikan.
    var capUji = (function () {
      var h = location.hostname, m = /^\d{1,4}$/.exec(new URLSearchParams(location.search).get("capuji") || "");
      return m && (h === "localhost" || h === "127.0.0.1") ? +m[0] : null;
    })();
    function cap() { return capUji != null ? capUji : capServer; }
    function aktif() { return pilih(D, R.muat(o.kunci), cap()); }
    function pasang() { var id = aktif().id; D.forEach(function (a) { document.body.classList.toggle(o.awalan + a.id, a.id === id); }); }
    function syarat(a, c) { return "Butuh " + a.butuh + " cap belanja." + (c == null ? "" : " Kamu punya " + c + ", kurang " + (a.butuh - c) + "."); }
    function ket(a, dipakai) { return dipakai ? "Sedang dipakai" : a.butuh ? "Terbuka. Ketuk untuk memakai." : "Gratis untuk semua."; }
    function buka() {
      var d = document.createElement("dialog"), c = cap(), kini = aktif().id, daftar = R.el("div", "gm-kos-daftar"), tutup = R.el("button", "btn sm", "Tutup"), bar = R.el("div", "gm-dialog-aksi");
      d.className = "gm-dialog gm-kos"; d.setAttribute("aria-label", "Pilih " + o.sebutan.toLowerCase());
      d.append(R.el("h2", "", o.sebutan), R.el("p", "", o.ket), R.el("p", "gm-kos-cap", c == null ? "Masuk ke Kolam Koi dulu untuk melihat capmu." : "Cap belanjamu sekarang: " + c + "."), daftar);
      D.forEach(function (a) {
        var b = R.el("button", "btn ghost"), contoh = R.el("span", "gm-kos-contoh " + o.awalan + a.id), teks = R.el("span", "gm-kos-teks"), ok = terbuka(a, c);
        contoh.innerHTML = o.contoh(a.id); contoh.setAttribute("aria-hidden", "true"); // isi dari kode game, bukan data
        teks.append(R.el("b", "", a.nama), R.el("small", "", a.tingkat), R.el("span", "gm-kos-efek", a.efek), R.el("span", "gm-kos-ket", ok ? ket(a, a.id === kini) : syarat(a, c)));
        b.type = "button"; b.dataset.kos = a.id; b.append(contoh, teks);
        if (ok) b.setAttribute("aria-pressed", a.id === kini ? "true" : "false");
        else { b.setAttribute("aria-disabled", "true"); b.classList.add("gm-kos-kunci"); b.insertAdjacentHTML("beforeend", GEMBOK); }
        daftar.append(b);
      });
      daftar.addEventListener("click", function (e) {
        var b = e.target.closest("[data-kos]"), a = b && D.filter(function (x) { return x.id === b.dataset.kos; })[0];
        if (!a) return;
        if (!terbuka(a, cap())) { R.Bunyi.salah(); R.umumkan(a.nama + " masih terkunci. " + (cap() == null ? "Masuk ke Kolam Koi dulu untuk melihat capmu." : syarat(a, cap()))); return; }
        R.simpan(o.kunci, a.id); pasang(); R.Bunyi.tik();
        daftar.querySelectorAll("[aria-pressed]").forEach(function (x) {
          var ini = x === b, y = D.filter(function (z) { return z.id === x.dataset.kos; })[0];
          x.setAttribute("aria-pressed", ini ? "true" : "false"); x.querySelector(".gm-kos-ket").textContent = ket(y, ini);
        });
        R.umumkan(o.sebutan + " " + a.nama + " dipakai.");
      });
      tutup.type = "button"; tutup.onclick = function () { d.close(); }; bar.append(tutup); d.append(bar);
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { d.remove(); });
      document.body.appendChild(d); d.showModal(); (daftar.querySelector('[aria-pressed="true"]') || tutup).focus();
    }
    pasang();
    if (g.GameCap) g.GameCap.belanja().then(function (h) { if (h) { capServer = h.total; pasang(); } });
    return { pasang: pasang, buka: buka, aktif: aktif };
  }
  var api = { terbuka: terbuka, pilih: pilih, buat: buat };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameKosmetik = api;
})(typeof window !== "undefined" ? window : globalThis);
