/* Kosmetik game: arena (tampilan papan), set bidak/kartu, dan efek gerak. Tampilan saja, tidak membantu menang.
   Satu bawaan gratis per kelompok; sisanya terbuka lewat tiga jalan:
   1. cap belanja (GameCap, baca saja): permanen. Hak dihitung dari jumlah cap di server, pilihan tersimpan diperiksa ulang tiap dipasang.
   2. nota yang diklaim dalam 24 jam terakhir (GameJatah.bebas, sama dengan bebas main): semua terbuka sampai batasnya. Pilihannya disimpan
      terpisah (<kunci>-24), jadi pilihan permanen tidak tertimpa. Habis di tengah permainan = berganti sesudah permainan itu.
   3. coba sekali: satu permainan per tampilan per HP, lihat hak().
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
    { id: "kolam", nama: "Kolam Teratai", tingkat: "Biasa", butuh: 2, efek: "Main di tepi kolam. Koi kecil berenang keliling papan." },
    { id: "lampion", nama: "Lampion Mahakam", tingkat: "Bagus", butuh: 10, efek: "Malam di tepi sungai. Tiap langkah menyalakan lampion." },
    { id: "daun", nama: "Kebun Teh Pagi", tingkat: "Langka", butuh: 25, efek: "Pagi berkabut di kebun. Tiap langkah mengisi keranjang." },
    { id: "riak", nama: "Dua Koi Purnama", tingkat: "Sangat langka", butuh: 50, efek: "Dua koi berenang di bawah bulan, lalu melompat kalau langkahmu hebat." },
    { id: "emas", nama: "Aula Emas", tingkat: "Legenda", butuh: 100, efek: "Tirai terbuka, papan berukir emas. Menang disambut hujan emas." }
  ];
  var EFEK = [
    { id: "percik", nama: "Percik", butuh: 3, ket: "Tiap langkah mendarat dengan percik." },
    { id: "pendar", nama: "Pendar", butuh: 12, ket: "Langkah terakhir berpendar emas." },
    { id: "meriah", nama: "Penutup meriah", butuh: 30, ket: "Kartu hasil berkilau emas di akhir permainan." }
  ];

  /* ---------- hak sementara: nota hari ini + coba sekali (dipakai buat() di bawah dan kolam/catur) ---------- */
  var K_COBA = "kk_game_coba", K_DEKAT = "kk_game_dekat";
  /* Umur satu percobaan. 0 = dipilih, menunggu permainan berikutnya · 1 = sedang dipakai main · 2 = permainannya selesai, kartu hasil masih tampil · null = habis.
     Kejadian: mulai (permainan baru lewat gerbang), papan (papan tampil), ganti (papan langsung diganti papan baru = diulang), tamat (kartu hasil tampil),
     pergi (papan ditutup), muat (halaman dibuka lagi). */
  function fase(f, kej) {
    if (f !== 0 && f !== 1 && f !== 2) return null;
    if (kej === "mulai") return f ? null : 0;
    if (kej === "ganti") return f ? null : 1;
    if (kej === "papan") return 1;             // juga sesudah "tamat" lalu langkah terakhir dibatalkan
    if (kej === "tamat") return f ? 2 : 0;
    return f === 2 ? null : f;                 // pergi, muat
  }
  // Satu kalimat untuk tampilan terdekat yang kurang 1 atau 2 cap, atau null. cap harus angka dari server.
  function dekat(daftar, cap) {
    var b = null;
    if (typeof cap === "number") daftar.forEach(function (a) { var k = a.butuh - cap; if (k > 0 && k <= 2 && (!b || k < b.k)) b = { k: k, nama: a.nama }; });
    return b ? "Kurang " + b.k + " cap lagi untuk " + b.nama + "." : null;
  }
  // Jawaban server (cap, nota) bisa datang sesudah dialog Tampilan dibuka: dialog yang sedang terbuka diisi ulang, gulir dan fokus tetap.
  function kabari() { g.dispatchEvent(new Event("gm-hak")); }
  function ikuti(d, isi) {
    function segar() {
      var i = [].indexOf.call(d.querySelectorAll("[data-kos]"), document.activeElement), y = d.scrollTop;
      isi(); d.scrollTop = y; (d.querySelectorAll("[data-kos]")[i] || d.querySelector(".gm-dialog-aksi .btn")).focus({ preventScroll: true });
    }
    if (g.GameJatah && g.GameJatah.ulang) g.GameJatah.ulang().then(function (s) { if (s) g.dispatchEvent(new CustomEvent("gm-nota", { detail: { sampai: s } })); });
    g.addEventListener("gm-hak", segar); d.addEventListener("close", function () { g.removeEventListener("gm-hak", segar); });
  }
  /* o = { grup: [{ kunci, awalan, sebutan, daftar }], efek: [{ nama, butuh }], cap: function () { angka | null }, berubah: function () {} }.
     shortcut: catatan coba sekali hanya ada di HP (localStorage), jadi menghapus data browser atau ganti HP membuatnya bisa dicoba lagi. Cukup selama
     tampilan tidak bernilai apa-apa; kalau kelak bisa ditukar atau dipamerkan resmi, pindahkan catatannya ke server. */
  function hak(o) {
    var R = g.GameRangka, J = g.GameJatah, sampai = null, penuh = false, papan = null, C;
    var ID = location.pathname.replace(/index\.html$/, "").split("/").filter(Boolean).pop() || "";
    function jam() { return J && J.jam ? J.jam() : Date.now(); }
    function nota() { return !!sampai && jam() < sampai; }
    function punya(x, k) { return Object.prototype.hasOwnProperty.call(x, k); }
    function objek(x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; }
    function baca() { var d = objek(R.muat(K_COBA)); return { sudah: objek(d.sudah), kini: objek(d.kini) }; }
    function kunci(G) { return ID + ":" + G.kunci; }
    function cari(G, id) { return G.daftar.filter(function (a) { return a.id === id; })[0] || null; }
    // Tampilan yang sedang dicoba di game ini, atau null.
    function coba(G) { var x = punya(C.kini, kunci(G)) ? objek(C.kini[kunci(G)]) : {}; return [0, 1, 2].indexOf(x.f) >= 0 ? cari(G, x.id) : null; }
    function geser(kej) {
      var ubah = false, hilang = false;
      o.grup.forEach(function (G) {
        var x = coba(G) && C.kini[kunci(G)], f; if (!x) return;
        f = fase(x.f, kej); if (f === x.f) return;
        ubah = true; if (f === null) { delete C.kini[kunci(G)]; hilang = true; } else x.f = f;
      });
      if (ubah) R.simpan(K_COBA, C);
      return hilang;
    }
    function boleh(a) { return terbuka(a, o.cap()) || nota(); }
    function aktif(G) { return coba(G) || (penuh && cari(G, R.muat(G.kunci + "-24"))) || pilih(G.daftar, R.muat(G.kunci), o.cap()); }
    // Memakai tampilan yang terbuka. Yang permanen dan yang hanya terbuka karena nota disimpan terpisah.
    function pakai(G, a) {
      if (!boleh(a)) return false;
      if (coba(G)) { delete C.kini[kunci(G)]; R.simpan(K_COBA, C); }
      if (terbuka(a, o.cap())) { R.simpan(G.kunci, a.id); R.hapus(G.kunci + "-24"); } else { R.simpan(G.kunci + "-24", a.id); penuh = true; }
      o.berubah(); return true;
    }
    function bisaCoba(G, a) { return !boleh(a) && !punya(C.sudah, G.awalan + a.id); }
    function mulaiCoba(G, a) {
      C = baca(); if (!bisaCoba(G, a)) return false;
      C.sudah[G.awalan + a.id] = 1; C.kini[kunci(G)] = { id: a.id, f: papan && papan.hidden ? 1 : 0 };
      if (!R.simpan(K_COBA, C)) { C = baca(); return false; } // tidak bisa dicatat = tidak dicoba, supaya tetap sekali
      o.berubah(); return true;
    }
    function syarat(a) { var c = o.cap(); return "Butuh " + a.butuh + " cap belanja." + (c == null ? "" : " Kamu punya " + c + ", kurang " + (a.butuh - c) + "."); }
    function terkunci(a) { return a.nama + " masih terkunci. " + (o.cap() == null ? "Masuk ke Kolam Koi dulu untuk melihat capmu." : syarat(a)); }
    function sampaiPukul() { return "Terbuka sampai " + (J && J.pukul ? J.pukul(sampai, jam()) : "besok") + "."; }
    function ket(G, a) {
      var dicoba = coba(G), ini = aktif(G) === a;
      if (dicoba === a) return "Dicoba untuk 1 permainan";
      if (!boleh(a)) return ini ? "Sedang dipakai" : syarat(a) + (bisaCoba(G, a) ? "" : " Sudah pernah dicoba.");
      if (a.butuh && !terbuka(a, o.cap())) return (ini ? "Sedang dipakai. " : "") + sampaiPukul();
      return ini ? "Sedang dipakai" : a.butuh ? "Terbuka. Ketuk untuk memakai." : "Gratis untuk semua.";
    }
    function ketEfek(e) { return terbuka(e, o.cap()) ? "Terbuka." : nota() ? sampaiPukul() : syarat(e); }
    // Baris di bawah judul dialog: berapa capnya, lalu keadaan nota hari ini.
    function kepala() {
      return (o.cap() == null ? "Masuk ke Kolam Koi dulu untuk melihat capmu." : "Cap belanjamu sekarang: " + o.cap() + ".") + " " +
        (nota() ? "Notamu sudah masuk, jadi semua tampilan terbuka sampai " + J.pukul(sampai, jam()) + "." : "Setiap habis klaim nota, semua tampilan terbuka 24 jam.");
    }
    // Tombol coba untuk satu tampilan terkunci, atau null. sesudah() dipanggil kalau jadi dicoba.
    function tombolCoba(G, a, sesudah) {
      if (!bisaCoba(G, a)) return null;
      var b = R.el("button", "gm-kos-coba", "Coba untuk 1 permainan"); b.type = "button"; b.setAttribute("aria-label", "Coba " + G.sebutan + " " + a.nama + " untuk 1 permainan");
      b.onclick = function () {
        if (!mulaiCoba(G, a)) { R.Bunyi.salah(); R.umumkan(a.nama + " belum bisa dicoba di HP ini."); return; }
        R.Bunyi.bagus(); R.umumkan(G.sebutan + " " + a.nama + " dicoba untuk 1 permainan."); sesudah();
      };
      return b;
    }
    // Kabar dekat: paling banyak satu baris per hari per HP, menempel di kartu hasil, tidak pernah jadi dialog.
    function kabarDekat(kotak) {
      var semua = []; if (!J || !J.hariWita || kotak.querySelector(".gm-dekat") || document.body.classList.contains("gm-semeja")) return; // kartu pesta cukup satu kabar
      o.grup.forEach(function (G) { G.daftar.forEach(function (a) { semua.push({ nama: G.sebutan + " " + a.nama, butuh: a.butuh }); }); });
      (o.efek || []).forEach(function (e) { semua.push({ nama: "Efek " + e.nama, butuh: e.butuh }); });
      var teks = dekat(semua, o.cap()), hari = J.hariWita(jam());
      if (!teks || R.muat(K_DEKAT) === hari || !R.simpan(K_DEKAT, hari)) return;
      var p = R.el("p", "gm-dekat small", teks), tombol = kotak.querySelector(":scope > .btn, :scope > .gm-pilih");
      if (tombol) kotak.insertBefore(p, tombol); else kotak.appendChild(p);
    }
    // Papan = .gm-hasil ada di #app. Semua game memakai pola ini, jadi tidak ada game yang perlu memanggil apa pun.
    function lihat() {
      var k = document.querySelector("#app .gm-hasil"), hilang = false;
      if (!k) { if (papan) hilang = geser("pergi"); papan = null; }
      else {
        if (papan && papan !== k) hilang = geser("ganti");
        var tadi = papan === k && !k.hidden && papan.gmTamat; papan = k;
        if (k.hidden) { k.gmTamat = false; hilang = geser("papan") || hilang; }
        else if (!tadi && !k.classList.contains("gp-ronde")) { k.gmTamat = true; geser("tamat"); kabarDekat(k); } // gp-ronde = jeda antar ronde Gaple, permainannya belum selesai
      }
      if (hilang) o.berubah();
    }
    function terima(s) { sampai = s || null; penuh = nota(); }
    C = baca(); geser("muat");
    g.addEventListener("gm-mulai", function (e) { terima(e.detail && e.detail.sampai); geser("mulai"); o.berubah(); });
    g.addEventListener("gm-nota", function (e) { terima(e.detail && e.detail.sampai); o.berubah(); kabari(); });
    var app = document.getElementById("app");
    if (app && g.MutationObserver) new MutationObserver(lihat).observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    if (J && J.bebas) J.bebas().then(function (s) { if (s) { terima(s); o.berubah(); kabari(); } });
    return { aktif: aktif, boleh: boleh, coba: coba, pakai: pakai, ket: ket, ketEfek: ketEfek, kepala: kepala, terkunci: terkunci, tombolCoba: tombolCoba, penuh: function () { return penuh; } };
  }

  /* ---------- arena dunia: gambar, gaya, dan geraknya ada di arena.js + arena.css, dimuat hanya kalau ada arena yang dipakai ---------- */
  var DASAR = (function () { var s = typeof document !== "undefined" && document.currentScript; return s ? s.src.replace(/[^/]*$/, "") : ""; })(), VERSI = "?v=1", muatDunia = null;
  // id = arena yang berlaku, "asli"/null = papan bawaan. sel = bingkai papan game itu. Gagal dimuat (sinyal putus) = papan tetap berganti warna saja, dicoba lagi lain kali.
  function dunia(id, sel, o) {
    if (id === "asli" || !sel) id = null;
    dunia.kini = [id, sel, o];
    if (g.GameArena) { g.GameArena.atur(id, sel, o); return; }
    if (!id || muatDunia) return;
    var c = document.createElement("link"), j = document.createElement("script"), n = 0; muatDunia = j;
    function siap() { if (++n === 2 && g.GameArena) g.GameArena.atur.apply(null, dunia.kini); }
    function gagal() { c.remove(); j.remove(); muatDunia = null; }
    c.rel = "stylesheet"; c.href = DASAR + "arena.css" + VERSI; c.onload = siap; c.onerror = gagal; j.src = DASAR + "arena.js" + VERSI; j.onload = siap; j.onerror = gagal;
    document.head.append(c, j);
  }
  function contohArena(id) { return id === "asli" ? '<i></i><i></i><i></i><i></i>' : '<img src="' + DASAR + "arena/" + id + '-contoh.svg" alt="" width="64" height="64">'; }
  var GEMBOK = '<svg class="gm-kos-gembok" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
  function buat(o) {
    var R = g.GameRangka, capServer = null, ef = o.efek, body = document.body;
    // shortcut: hanya untuk pratinjau di host lokal, ?capuji=N mengisi jumlah cap; di host lain diabaikan.
    var capUji = (function () {
      var h = location.hostname, m = /^\d{1,4}$/.exec(new URLSearchParams(location.search).get("capuji") || "");
      return m && (h === "localhost" || h === "127.0.0.1") ? +m[0] : null;
    })();
    function cap() { return capUji != null ? capUji : capServer; }
    var H = hak({ grup: o.grup, efek: ef && ef.daftar, cap: cap, berubah: function () { pasang(); } });
    function efekNyala() { return !ef || R.muat(ef.kunci) !== 0; }
    function hias() {
      var w = o.hias && document.querySelector(o.hias);
      if (!w || w.querySelector(":scope > .gm-arena-hias")) return;
      var h = document.createElement("div"); h.className = "gm-arena-hias"; h.setAttribute("aria-hidden", "true"); h.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
      w.classList.add("gm-arena-bingkai"); if (o.tipis) w.classList.add("gm-arena-tipis"); w.appendChild(h);
    }
    function pasang() {
      var semeja = body.classList.contains("gm-semeja"); // meja online yang semua orangnya sudah klaim nota: arena Semeja menggantikan arena sendiri (semeja.js)
      o.grup.forEach(function (G) { var id = H.aktif(G).id; G.daftar.forEach(function (a) { body.classList.toggle(G.awalan + a.id, a.id === id && !(semeja && G.awalan === "gm-a-")); }); });
      if (ef) { var ada = efekNyala() && H.penuh() ? ef.daftar : efekAktif(ef.daftar, efekNyala(), cap()); ef.daftar.forEach(function (e) { body.classList.toggle("gm-ef-" + e.id, ada.indexOf(e) >= 0); }); }
      hias();
      var A = o.grup.filter(function (G) { return G.awalan === "gm-a-"; })[0]; if (A) dunia(semeja ? null : H.aktif(A).id, o.hias, { tipis: o.tipis });
    }
    function daftarGrup(G, segar) {
      var kini = H.aktif(G), daftar = R.el("div", "gm-kos-daftar");
      G.daftar.forEach(function (a) {
        var b = R.el("button", "btn ghost"), contoh = R.el("span", "gm-kos-contoh " + G.awalan + a.id), teks = R.el("span", "gm-kos-teks"), ini = a === kini, coba;
        contoh.innerHTML = G.contoh(a.id); contoh.setAttribute("aria-hidden", "true"); // isi dari kode game, bukan data
        teks.append(R.el("b", "", a.nama), R.el("small", "", a.tingkat), R.el("span", "gm-kos-efek", a.efek), R.el("span", "gm-kos-ket", H.ket(G, a)));
        b.type = "button"; b.dataset.kos = a.id; b.append(contoh, teks);
        if (ini || H.boleh(a)) b.setAttribute("aria-pressed", ini ? "true" : "false");
        else { b.setAttribute("aria-disabled", "true"); b.classList.add("gm-kos-kunci"); b.insertAdjacentHTML("beforeend", GEMBOK); }
        b.onclick = function () {
          if (a === H.coba(G)) return;
          if (!H.pakai(G, a)) { R.Bunyi.salah(); R.umumkan(H.terkunci(a)); return; }
          R.Bunyi.tik(); R.umumkan(G.sebutan + " " + a.nama + " dipakai."); segar(G, a);
        };
        daftar.append(b);
        if ((coba = !ini && H.tombolCoba(G, a, function () { segar(G, a); }))) daftar.append(coba);
      });
      return daftar;
    }
    function bagianEfek() {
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
        var ok = H.boleh(e), li = R.el("li", ok ? "" : "gm-kos-kunci"), teks = R.el("span", "gm-kos-teks");
        teks.append(R.el("b", "", e.nama), R.el("span", "gm-kos-efek", e.ket), R.el("span", "gm-kos-ket", H.ketEfek(e)));
        li.append(teks); if (!ok) li.insertAdjacentHTML("beforeend", GEMBOK);
        ul.append(li);
      });
      kotak.append(sak, ul); return kotak;
    }
    function buka() {
      var d = document.createElement("dialog"), tutup;
      d.className = "gm-dialog gm-kos"; d.setAttribute("aria-label", "Tampilan");
      function isi(G, a) { // G, a = tampilan yang baru dipilih: fokus kembali ke sana tanpa menggeser dialog
        var gulir = d.scrollTop, bar = R.el("div", "gm-dialog-aksi"), fokus;
        d.textContent = ""; tutup = R.el("button", "btn sm", "Tutup");
        d.append(R.el("h2", "", "Tampilan"), R.el("p", "", o.ket), R.el("p", "gm-kos-cap", H.kepala()));
        o.grup.forEach(function (x) { var l = daftarGrup(x, isi); d.append(R.el("h3", "", x.sebutan), l); if (x === G) fokus = l.querySelector('[data-kos="' + a.id + '"]'); });
        if (ef) d.append(R.el("h3", "", "Efek gerak"), bagianEfek());
        tutup.type = "button"; tutup.onclick = function () { d.close(); }; bar.append(tutup); d.append(bar);
        if (fokus) { d.scrollTop = gulir; fokus.focus({ preventScroll: true }); }
      }
      isi(); ikuti(d, isi);
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { d.remove(); });
      document.body.appendChild(d); d.showModal(); (d.querySelector('[aria-pressed="true"]') || tutup).focus();
    }
    pasang();
    // game menggambar ulang layarnya (lobi <-> main): hiasan arena dipasang lagi di bingkai papan yang baru
    var app = document.getElementById("app");
    if (app && o.hias && g.MutationObserver) new MutationObserver(hias).observe(app, { childList: true, subtree: true });
    g.addEventListener("gm-semeja", pasang);
    if (g.GameCap) g.GameCap.belanja().then(function (h) { if (h) { capServer = h.total; pasang(); kabari(); } });
    return { pasang: pasang, buka: buka };
  }
  var api = { terbuka: terbuka, pilih: pilih, efekAktif: efekAktif, fase: fase, dekat: dekat, hak: hak, ikuti: ikuti, kabari: kabari, buat: buat, ARENA: ARENA, EFEK: EFEK, contohArena: contohArena, dunia: dunia };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameKosmetik = api;
})(typeof window !== "undefined" ? window : globalThis);
