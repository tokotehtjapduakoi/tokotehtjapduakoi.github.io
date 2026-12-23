/* Kosmetik game: arena (tampilan papan), set bidak/kartu, dan efek gerak. Tampilan saja, tidak membantu menang.
   Satu bawaan gratis per kelompok; sisanya terbuka dari cap belanja (GameCap, baca saja).
   Hak selalu dihitung dari jumlah cap, tidak pernah dari yang tersimpan di HP: pilihan tersimpan diperiksa ulang tiap dipasang.
   Pakai: var Kos = GameKosmetik.buat({ ket, hias: ".xx-bingkai",
     grup: [{ kunci, awalan, sebutan, daftar: [{ id, nama, tingkat, butuh, efek }], contoh: function (id) { return html dari kode } }],
     efek: { kunci, daftar: [{ id, nama, butuh, ket }] } });
   Kos.pasang() memasang kelas <awalan><id> per kelompok dan gm-ef-<id> per efek yang berhak; Kos.buka() membuka dialog Tampilan.
   Warna arena (--ar-*) dan hiasannya ada di kosmetik.css; tiap game memetakan warna papannya ke variabel itu. */
(function (g) {
  "use strict";
  function terbuka(a, cap) { return !a.butuh || (typeof cap === "number" && cap >= a.butuh); }
  function pilih(daftar, id, cap) { return daftar.filter(function (a) { return a.id === id && terbuka(a, cap); })[0] || daftar[0]; }
  function efekAktif(daftar, nyala, cap) { return nyala ? daftar.filter(function (e) { return typeof cap === "number" && cap >= e.butuh; }) : []; }
  var ARENA = [
    { id: "asli", nama: "Bawaan", tingkat: "Bawaan", butuh: 0, efek: "Papan asli game ini." },
    { id: "kolam", nama: "Kolam", tingkat: "Biasa", butuh: 2, efek: "Warna air kolam dengan riak pelan." },
    { id: "lampion", nama: "Lampion", tingkat: "Bagus", butuh: 10, efek: "Malam lampion. Lampion berayun di atas papan." },
    { id: "daun", nama: "Daun Teh", tingkat: "Langka", butuh: 25, efek: "Daun teh melayang pelan di atas papan." },
    { id: "riak", nama: "Riak Malam", tingkat: "Sangat langka", butuh: 50, efek: "Dua koi berenang pelan di papan malam." },
    { id: "emas", nama: "Emas Koi", tingkat: "Legenda", butuh: 100, efek: "Pernis hitam berkilau emas, cap dua koi berputar pelan." }
  ];
  var EFEK = [
    { id: "percik", nama: "Percik", butuh: 3, ket: "Tiap langkah mendarat dengan percik." },
    { id: "pendar", nama: "Pendar", butuh: 12, ket: "Langkah terakhir berpendar emas." },
    { id: "meriah", nama: "Penutup meriah", butuh: 30, ket: "Kartu hasil berkilau emas di akhir permainan." }
  ];
  function contohArena() { return '<i></i><i></i><i></i><i></i>'; }
  var GEMBOK = '<svg class="gm-kos-gembok" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
  function buat(o) {
    var R = g.GameRangka, capServer = null, ef = o.efek, body = document.body;
    // shortcut: hanya untuk pratinjau di host lokal, ?capuji=N mengisi jumlah cap; di host lain diabaikan.
    var capUji = (function () {
      var h = location.hostname, m = /^\d{1,4}$/.exec(new URLSearchParams(location.search).get("capuji") || "");
      return m && (h === "localhost" || h === "127.0.0.1") ? +m[0] : null;
    })();
    function cap() { return capUji != null ? capUji : capServer; }
    function aktif(G) { return pilih(G.daftar, R.muat(G.kunci), cap()); }
    function efekNyala() { return !ef || R.muat(ef.kunci) !== 0; }
    function hias() {
      var w = o.hias && document.querySelector(o.hias);
      if (!w || w.querySelector(":scope > .gm-arena-hias")) return;
      var h = document.createElement("div"); h.className = "gm-arena-hias"; h.setAttribute("aria-hidden", "true"); h.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
      w.classList.add("gm-arena-bingkai"); if (o.tipis) w.classList.add("gm-arena-tipis"); w.appendChild(h);
    }
    function pasang() {
      o.grup.forEach(function (G) { var id = aktif(G).id; G.daftar.forEach(function (a) { body.classList.toggle(G.awalan + a.id, a.id === id); }); });
      if (ef) { var ada = efekAktif(ef.daftar, efekNyala(), cap()); ef.daftar.forEach(function (e) { body.classList.toggle("gm-ef-" + e.id, ada.indexOf(e) >= 0); }); }
      hias();
    }
    function syarat(a, c) { return "Butuh " + a.butuh + " cap belanja." + (c == null ? "" : " Kamu punya " + c + ", kurang " + (a.butuh - c) + "."); }
    function ket(a, dipakai) { return dipakai ? "Sedang dipakai" : a.butuh ? "Terbuka. Ketuk untuk memakai." : "Gratis untuk semua."; }
    function daftarGrup(G, c) {
      var kini = aktif(G).id, daftar = R.el("div", "gm-kos-daftar");
      G.daftar.forEach(function (a) {
        var b = R.el("button", "btn ghost"), contoh = R.el("span", "gm-kos-contoh " + G.awalan + a.id), teks = R.el("span", "gm-kos-teks"), ok = terbuka(a, c);
        contoh.innerHTML = G.contoh(a.id); contoh.setAttribute("aria-hidden", "true"); // isi dari kode game, bukan data
        teks.append(R.el("b", "", a.nama), R.el("small", "", a.tingkat), R.el("span", "gm-kos-efek", a.efek), R.el("span", "gm-kos-ket", ok ? ket(a, a.id === kini) : syarat(a, c)));
        b.type = "button"; b.dataset.kos = a.id; b.append(contoh, teks);
        if (ok) b.setAttribute("aria-pressed", a.id === kini ? "true" : "false");
        else { b.setAttribute("aria-disabled", "true"); b.classList.add("gm-kos-kunci"); b.insertAdjacentHTML("beforeend", GEMBOK); }
        daftar.append(b);
      });
      daftar.addEventListener("click", function (e) {
        var b = e.target.closest("[data-kos]"), a = b && G.daftar.filter(function (x) { return x.id === b.dataset.kos; })[0];
        if (!a) return;
        if (!terbuka(a, cap())) { R.Bunyi.salah(); R.umumkan(a.nama + " masih terkunci. " + (cap() == null ? "Masuk ke Kolam Koi dulu untuk melihat capmu." : syarat(a, cap()))); return; }
        R.simpan(G.kunci, a.id); pasang(); R.Bunyi.tik();
        daftar.querySelectorAll("[aria-pressed]").forEach(function (x) {
          var ini = x === b, y = G.daftar.filter(function (z) { return z.id === x.dataset.kos; })[0];
          x.setAttribute("aria-pressed", ini ? "true" : "false"); x.querySelector(".gm-kos-ket").textContent = ket(y, ini);
        });
        R.umumkan(G.sebutan + " " + a.nama + " dipakai.");
      });
      return daftar;
    }
    function bagianEfek(c) {
      var kotak = R.el("div", "gm-kos-efekkotak"), sak = R.el("div", "gm-kos-sakelar"), seg = R.el("div", "seg"), ul = R.el("ul", "gm-kos-efekdaftar"), lab = R.el("span", "", "Efek yang sudah terbuka");
      lab.id = "gm-kos-efl"; seg.setAttribute("role", "group"); seg.setAttribute("aria-labelledby", "gm-kos-efl");
      [[1, "Nyala"], [0, "Mati"]].forEach(function (x) {
        var b = R.el("button", "", x[1]); b.type = "button"; b.setAttribute("aria-pressed", efekNyala() === !!x[0] ? "true" : "false");
        b.onclick = function () {
          R.simpan(ef.kunci, x[0]); pasang(); R.Bunyi.tik();
          seg.querySelectorAll("button").forEach(function (y) { y.setAttribute("aria-pressed", y === b ? "true" : "false"); });
          R.umumkan("Efek gerak " + (x[0] ? "dinyalakan." : "dimatikan."));
        };
        seg.append(b);
      });
      sak.append(lab, seg);
      ef.daftar.forEach(function (e) {
        var ok = typeof c === "number" && c >= e.butuh, li = R.el("li", ok ? "" : "gm-kos-kunci"), teks = R.el("span", "gm-kos-teks");
        teks.append(R.el("b", "", e.nama), R.el("span", "gm-kos-efek", e.ket), R.el("span", "gm-kos-ket", ok ? "Terbuka." : syarat(e, c)));
        li.append(teks); if (!ok) li.insertAdjacentHTML("beforeend", GEMBOK);
        ul.append(li);
      });
      kotak.append(sak, ul); return kotak;
    }
    function buka() {
      var d = document.createElement("dialog"), c = cap(), tutup = R.el("button", "btn sm", "Tutup"), bar = R.el("div", "gm-dialog-aksi");
      d.className = "gm-dialog gm-kos"; d.setAttribute("aria-label", "Tampilan");
      d.append(R.el("h2", "", "Tampilan"), R.el("p", "", o.ket), R.el("p", "gm-kos-cap", c == null ? "Masuk ke Kolam Koi dulu untuk melihat capmu." : "Cap belanjamu sekarang: " + c + "."));
      o.grup.forEach(function (G) { d.append(R.el("h3", "", G.sebutan), daftarGrup(G, c)); });
      if (ef) d.append(R.el("h3", "", "Efek gerak"), bagianEfek(c));
      tutup.type = "button"; tutup.onclick = function () { d.close(); }; bar.append(tutup); d.append(bar);
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { d.remove(); });
      document.body.appendChild(d); d.showModal(); (d.querySelector('[aria-pressed="true"]') || tutup).focus();
    }
    pasang();
    // game menggambar ulang layarnya (lobi <-> main): hiasan arena dipasang lagi di bingkai papan yang baru
    var app = document.getElementById("app");
    if (app && o.hias && g.MutationObserver) new MutationObserver(hias).observe(app, { childList: true, subtree: true });
    if (g.GameCap) g.GameCap.belanja().then(function (h) { if (h) { capServer = h.total; pasang(); } });
    return { pasang: pasang, buka: buka };
  }
  var api = { terbuka: terbuka, pilih: pilih, efekAktif: efekAktif, buat: buat, ARENA: ARENA, EFEK: EFEK, contohArena: contohArena };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameKosmetik = api;
})(typeof window !== "undefined" ? window : globalThis);
