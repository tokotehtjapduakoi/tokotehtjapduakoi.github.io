/* Catur Kopitiam: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (CaturInti), rangka bersama di ../game-bersama/rangka.js.
   Papan = 64 tombol petak + satu lapis bidak di atasnya. Bidak digeser dengan translate dalam persen ukurannya sendiri (1 bidak = 1 petak),
   jadi meluncur tanpa menghitung ulang saat HP diputar. Dua ketukan: bidak, lalu petak tujuan. Main Hitam lawan komputer = papan dibalik. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.CaturInti, app = document.getElementById("app");
  var JUDUL = "Catur Kopitiam";
  var K_SIMPAN = "ct-simpan", K_REKOR = "ct-rekor", K_TUTOR = "ct-tutor", K_WARNA = "ct-warna";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "Putih", "Hitam"], NAMA = I.NAMA, HARGA = [0, 1, 3, 3, 5, 9, 0];
  var G = null;             // { mode: "komputer"|"berdua"|"jauh", level, aku: 1|2, s }  — aku = warnaku (berdua: 1, papan tidak dibalik). jauh: + kode, tuan (pembuat ruang = Putih)
  var GD = window.GameDaring, D = null, noRuang = 0, putus = false, lw = ""; // ruang jarak jauh; lw = keadaan lawan: "" | "tunggu" | "lemah" | "pergi"
  var HALANG = { putus: "Sambunganmu terputus. Mencoba lagi…", tunggu: "Menunggu temanmu…", lemah: "Sinyal temanmu lemah. Menunggu…", pergi: "Temanmu belum kembali." };
  // Dengan jam: teman yang terputus tidak menahan giliranku, dan pilihan "sudah pergi" diurus jam.js.
  function halang() { return G && G.mode === "jauh" ? (putus ? "putus" : lw && JM.ada() ? (G.s.giliran === G.aku ? "" : "lemah") : lw) : ""; }
  var view = "lobi", sibuk = false, sesi = 0, pesan = "", pilih = -1, petunjukKe = -1, mencari = false;
  var elS = [], elB = {}, elStatus, elPesan, elPemain, elLapis, elAtas = null;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  /* ---------- gambar bidak (SVG buatan sendiri, khas toko teh: siluet catur biasa dari benda kopitiam; warna dari kelas .ct-w1 / .ct-w2 di catur.css) ---------- */
  var ALAS = '<path class="bd-badan" d="M9.5 30.5h21a1.5 1.5 0 0 1 1.5 1.5v3H8v-3a1.5 1.5 0 0 1 1.5-1.5z"/><path class="bd-pita" d="M11 32.8h18"/>';
  var CERAT = '<path class="bd-badan" d="M12 27.6c-3.4-.6-4.8-3.2-5.2-6.6l-2.6.7c.5 4.9 3 8.3 7.8 8.8z"/>', GAGANG = '<path class="bd-rinci" d="M27.8 20.6c5.4-.8 5.8 6.6.4 7.2"/>';
  var BENTUK = ["",
    /* Pion: gelas teh tarik berbusa */ '<path class="bd-badan" d="M13 15.5h14l-1.8 15H14.8z"/><path class="bd-emas" d="M13.6 20.2h12.8l-.7 5.6H14.3z"/><path class="bd-badan" d="M12.8 15.5c-1.8-2.6 0-5.2 2.6-5 .6-2.6 3-3.4 4.6-2.2 1.6-1.2 4-.4 4.6 2.2 2.6-.2 4.4 2.4 2.6 5z"/><rect class="bd-badan" x="12" y="14.4" width="16" height="2.4" rx="1.2"/>',
    /* Kuda: koi melompat */ '<path class="bd-emas" d="M24.5 9.5c4 0 6.7 2.5 7 6-1.3.2-2.1 1-2.3 2.3l-.6 2.7z"/><path class="bd-badan" d="M27.5 30.5c2.1-8.5 1.1-17.5-3.9-22.1-4-3.5-11-2-13.3 3.2-.9 2.2-.9 4.3.3 5.6 1.8 1.7 5 1.2 7-.6 1.4 4.4-2.1 8.4-3.6 13.9z"/><path class="bd-emas" d="M14 7.8c3-1.7 6.6-1.3 9.2.8-1.2 2.2-3.6 3.2-6.2 2.6z"/><path class="bd-emas" d="M17.4 18.2c-.4 2.6-2.2 4.6-5.2 5.4 2.2 1.1 4.6.7 6.2-.6z"/><path class="bd-halus" d="M10 15.4h2.4M10.8 17.6c-.9.9-1.3 2-1.1 3.2M13 18.3c-.5.9-.6 1.9-.2 2.9M19.8 11.6c.6 1.7.1 3.5-1.4 5M21.6 17.6a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3.2 0M20 21.4a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3.2 0M18.4 25.2a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3.2 0a1.6 1.6 0 0 0 3 0"/><circle class="bd-mata" cx="14.6" cy="12.6" r="1.3"/>',
    /* Gajah: lampion bertakik */ '<path class="bd-badan" d="M16 26.4h8c.3 1.8 1.8 3.1 4 4.1H12c2.2-1 3.7-2.3 4-4.1z"/><circle class="bd-badan" cx="20" cy="5.4" r="2"/><path class="bd-badan" d="M20 8c5.6 2.4 8.4 6 8.4 10.2 0 3.6-3.4 5.8-8.4 5.8s-8.4-2.2-8.4-5.8C11.6 14 14.4 10.4 20 8z"/><path class="bd-halus" d="M16.2 11.8c-1.9 3.8-1.9 7.4 0 10.8"/><path class="bd-rinci" d="M24 11.8l-4.4 7"/><rect class="bd-emas" x="17.2" y="7.4" width="5.6" height="2.4" rx="1"/><rect class="bd-emas" x="14.2" y="23.6" width="11.6" height="2.8" rx="1.2"/>',
    /* Benteng: kaleng teh berbibir gerigi */ '<path class="bd-badan" d="M13 14.5h14v16H13z"/><path class="bd-badan" d="M11 7h4.2v3h3V7h3.6v3h3V7H29v7.5H11z"/><rect class="bd-emas" x="16" y="17.8" width="8" height="8.8" rx="1"/><circle class="bd-mata" cx="20" cy="22.2" r="1.7"/>',
    /* Menteri: teko bermahkota bulatan */ CERAT + GAGANG + '<path class="bd-badan" d="M12.5 20h15c3 2.4 3 7.2-1 10.5h-13c-4-3.3-4-8.1-1-10.5z"/><path class="bd-badan" d="M10 9.5l3.2 6 2.3-8 2.6 7.4L20 6.5l1.9 8.4 2.6-7.4 2.3 8 3.2-6-2 9.5H12z"/><rect class="bd-emas" x="11.2" y="18" width="17.6" height="2.6" rx="1.2"/><g class="bd-emas"><circle cx="10" cy="8.6" r="1.7"/><circle cx="15.5" cy="6.3" r="1.7"/><circle cx="20" cy="5.2" r="1.7"/><circle cx="24.5" cy="6.3" r="1.7"/><circle cx="30" cy="8.6" r="1.7"/></g>',
    /* Raja: mahkota lebar bersalib, kerah emas, cap dua warna di dada (tanpa cerat/gagang supaya tidak tertukar Menteri) */ '<path class="bd-badan" d="M14.6 18.2h10.8c.2 5 1.5 9.2 3.8 12.3H10.8c2.3-3.1 3.6-7.3 3.8-12.3z"/><path class="bd-badan" d="M10.6 10.2c3-1.5 6.2-1.3 9.4.6 3.2-1.9 6.4-2.1 9.4-.6l-2.2 6.6H12.8z"/><path class="bd-halus" d="M20 10.8v6"/><rect class="bd-emas" x="11.8" y="16" width="16.4" height="2.8" rx="1.3"/><path class="bd-emas" d="M18.7 1.6h2.6v2.6h2.8v2.6h-2.8v4h-2.6v-4h-2.8V4.2h2.8z"/><circle class="bd-emas" cx="20" cy="24.6" r="3.6"/><path class="bd-mata" d="M20 21a3.6 3.6 0 0 1 0 7.2a1.8 1.8 0 0 1 0-3.6a1.8 1.8 0 0 0 0-3.6z"/>'
  ];
  // Bidak polos (set bawaan): siluet catur biasa. Dua set digambar sekaligus; catur.css memperlihatkan satu saja (--bd-polos / --bd-koi).
  var POLOS = ["",
    /* Pion */ '<path class="bd-badan" d="M14 30.5c3.2-3.4 4.2-6.6 4.4-10.5h3.2c.2 3.9 1.2 7.1 4.4 10.5z"/><rect class="bd-badan" x="14.6" y="18.4" width="10.8" height="2.6" rx="1.2"/><circle class="bd-badan" cx="20" cy="13" r="5.6"/>',
    /* Kuda */ '<path class="bd-badan" d="M28.5 30.5c1.2-8 .5-16.5-4.3-21.5L23 5l-2.6 3.2c-3.6 1-7 4.2-10 8.6-.6.9-.4 2 .2 2.9l1 1.5c.6.8 1.7 1 2.6.5l4.6-2.6c.4 3.6-3.4 6.4-5 11.4z"/><path class="bd-rinci" d="M25.4 12.5c1.7 3.6 2.2 8 1.7 12.5"/><circle class="bd-mata" cx="18.6" cy="12.6" r="1.2"/>',
    /* Gajah */ '<path class="bd-badan" d="M16 26.4h8c.3 1.8 1.8 3.1 4 4.1H12c2.2-1 3.7-2.3 4-4.1z"/><path class="bd-badan" d="M20 7.5c4.6 3.6 7 7.4 7 11 0 3.4-2.9 5.5-7 5.5s-7-2.1-7-5.5c0-3.6 2.4-7.4 7-11z"/><path class="bd-rinci" d="M22.8 11.6l-4.2 6.6"/><rect class="bd-badan" x="14.2" y="23.8" width="11.6" height="2.6" rx="1.2"/><circle class="bd-badan" cx="20" cy="5.6" r="2"/>',
    /* Benteng */ '<path class="bd-badan" d="M13.5 14.5h13l1.5 16h-16z"/><path class="bd-badan" d="M11 7h4.2v3h3V7h3.6v3h3V7H29v7.5H11z"/><path class="bd-rinci" d="M14 18.5h12"/>',
    /* Menteri */ '<path class="bd-badan" d="M11.5 25.5h17l1 5h-19z"/><path class="bd-badan" d="M8 12.5l4 7 2-10 3.5 9L20 8l2.5 10.5 3.5-9 2 10 4-7-3.5 13h-17z"/><g class="bd-badan"><circle cx="8" cy="11.4" r="1.9"/><circle cx="14" cy="8.4" r="1.9"/><circle cx="20" cy="6.8" r="1.9"/><circle cx="26" cy="8.4" r="1.9"/><circle cx="32" cy="11.4" r="1.9"/></g>',
    /* Raja */ '<path class="bd-badan" d="M11.5 25.5h17l1 5h-19z"/><path class="bd-badan" d="M20 12.5c5.5-3 11.5-.4 11.5 5 0 3.2-2 5.6-3.3 8H11.8c-1.3-2.4-3.3-4.8-3.3-8 0-5.4 6-8 11.5-5z"/><path class="bd-rinci" d="M20 13.4v11.4"/><path class="bd-badan" d="M18.7 3.2h2.6V6h2.9v2.6h-2.9v3.8h-2.6V8.6h-2.9V6h2.9z"/>'
  ];
  function isiBidak(t) { return '<ellipse class="bd-bayang" cx="20" cy="36" rx="12.5" ry="2.2"/><g class="bd-s-polos">' + POLOS[t] + '</g><g class="bd-s-koi">' + BENTUK[t] + '</g>' + ALAS; }
  function gambar(t) { return '<svg viewBox="0 0 40 40" aria-hidden="true">' + isiBidak(t) + '</svg>'; }

  /* ---------- teks ---------- */
  function nama(p) { return G.mode === "berdua" ? WARNA[p] : p === G.aku ? "Kamu" : G.mode === "jauh" ? "Teman" : "Komputer"; }
  function lawanmu() { return G.mode === "jauh" ? "temanmu" : "komputer"; }
  function giliranku() { return !G.s.selesai && !halang() && (G.mode === "berdua" || G.s.giliran === G.aku); }
  function tempat(sq) { return "abcdefgh"[sq & 7] + (8 - (sq >> 3)); }
  function isiPetak(v) { return v ? NAMA[I.jenis(v)] + " " + WARNA[I.warna(v)] : "kosong"; }
  function teksGiliran() {
    var s = G.s;
    if (s.selesai) return "Permainan selesai";
    if (G.mode !== "berdua") {
      if (halang()) return HALANG[halang()];
      if (s.giliran !== G.aku) return G.mode === "jauh" ? "Giliran temanmu." + (s.skak ? " Rajanya sedang diskak." : "") : "Komputer berpikir…";
      return s.skak ? "Skak. Rajamu diserang, selamatkan dulu." : "Giliranmu. Ketuk bidakmu.";
    }
    return "Giliran " + WARNA[s.giliran] + "." + (s.skak ? " Skak, selamatkan Raja dulu." : "");
  }

  /* ---------- jam main (../game-bersama/jam.js) ---------- */
  var JM = window.JamKoi.buat({ game: "catur", jenis: "jam", nama: function (p) { return nama(p); }, layar: layarRuang, ruang: function () { return D; },
    mulai: function () { kabarRuang("lawan-ada", noRuang); }, habis: function (p, pergi) { if (G && I.waktuHabis(G.s, p)) { G.pergi = pergi; selesai(); } }, beda: function () { berhenti("Jam kalian berbeda", "Jam di dua HP selisihnya terlalu jauh, jadi permainan ini tidak dihitung."); } });
  function jam() { if (view === "main") JM.segar(G.s.selesai ? 0 : G.s.giliran, G.s.langkah.length); }

  /* ---------- simpan ---------- */
  function simpan() { if (G) jam(); if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, aku: G.aku, langkah: G.s.langkah, kode: G.kode, tuan: G.tuan }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua" && d.mode !== "jauh")) return null;
    var kode = d.mode === "jauh" && GD ? GD.rapikan(d.kode) : "";
    if (d.mode === "jauh" && kode.length !== 5) return null;
    var s = I.dariLangkah(d.langkah); // daftar langkah diputar ulang; rusak atau diubah: null
    if (!s || s.selesai) return null;
    if (kode) return { mode: "jauh", level: "sedang", aku: d.tuan ? 1 : 2, kode: kode, tuan: !!d.tuan, s: s };
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", aku: d.mode === "komputer" && d.aku === 2 ? 2 : 1, s: s };
  }
  function warnaku() { return R.muat(K_WARNA) === 2 ? 2 : 1; }

  /* ---------- arena (tampilan papan saja; tidak membantu menang, tidak dikirim ke lawan di main jarak jauh) ----------
     Warna tiap arena ada di catur.css (.ct-a-<id>). butuh = jumlah cap belanja seumur akun. */
  var K_ARENA = "ct-arena";
  var ARENA = [
    { id: "kopitiam", nama: "Kopitiam", tingkat: "Bawaan", butuh: 0, efek: "Meja kayu kopitiam." }
  ].concat(window.GameKosmetik.ARENA.slice(1)); // lima arena dunia sama dengan game lain
  /* Efek bidak: satu per jenis bidak, terbuka dari cap belanja yang sama dengan arena (angka butuh mudah diubah di sini).
     Yang sudah berhak langsung aktif; pemain bisa mematikan semuanya lewat sakelar di dialog Tampilan (K_EFEK = 0).
     Belum berhak = gerak dasar saja. Hak selalu dihitung dari capBelanja(), tidak pernah dari yang tersimpan di HP. */
  /* Set bidak: kosmetik saja, hak dari cap belanja seperti arena (angka butuh mudah diubah di sini). Warna tiap set di catur.css (.ct-b-<id>). */
  var K_BIDAK = "ct-bidak";
  var BIDAK = [
    { id: "polos", nama: "Polos", tingkat: "Bawaan", butuh: 0, efek: "Bidak catur biasa." },
    { id: "kopitiam", nama: "Kopitiam", tingkat: "Bagus", butuh: 3, efek: "Gelas teh tarik, koi melompat, lampion, kaleng teh, teko." },
    { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Bidak Kopitiam berlapis pernis hitam dan gading, bergaris emas." }
  ];
  var K_EFEK = "ct-efek";
  var EFEK = [
    { jenis: 1, nama: "Pion", butuh: 3, ket: "Melompat dengan percik teh." },
    { jenis: 2, nama: "Kuda", butuh: 6, ket: "Melompat melengkung dengan cipratan air." },
    { jenis: 3, nama: "Gajah", butuh: 12, ket: "Meluncur meninggalkan jejak cahaya." },
    { jenis: 4, nama: "Benteng", butuh: 18, ket: "Mendarat berat sampai petak bergetar." },
    { jenis: 5, nama: "Menteri", butuh: 30, ket: "Uap teh mengepul dan mahkota berkilau." },
    { jenis: 6, nama: "Raja", butuh: 40, ket: "Lingkar emas, dan skakmat jadi momen besar." }
  ];
  function efekNyala() { return R.muat(K_EFEK) !== 0; }
  function efekAda(t) { var e = EFEK[t - 1], cap = capBelanja(); return !!e && efekNyala() && (HAK.penuh() || (cap != null && cap >= e.butuh)); }
  var GEMBOK = '<svg class="ct-gembok" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
  // shortcut: hanya untuk pratinjau di host lokal, ?capuji=N mengisi jumlah cap; di host lain diabaikan. Angka uji mengalahkan angka server hanya di host lokal.
  var CAP_UJI = (function () {
    var h = location.hostname, m = /^\d{1,4}$/.exec(new URLSearchParams(location.search).get("capuji") || "");
    return m && (h === "localhost" || h === "127.0.0.1") ? +m[0] : null;
  })();
  /* Satu-satunya sumber jumlah cap belanja. null = belum diketahui (belum masuk akun atau belum tersambung).
     Diisi dari server (GameCap, baca saja; izin pemilik 23 Des) untuk akun yang sedang masuk; datang belakangan, jadi arena dipasang ulang saat angkanya tiba.
     Hanya cap dari belanja yang dihitung (bukan cap bonus). Jangan pernah mengisi angka ini dari localStorage. */
  var CAP_SERVER = null;
  function capBelanja() { return CAP_UJI != null ? CAP_UJI : CAP_SERVER; }
  // Hak (cap, nota 24 jam, coba sekali) dan pilihan yang sedang berlaku dihitung modul bersama ../game-bersama/kosmetik.js, sama dengan game lain.
  var G_ARENA = { kunci: K_ARENA, awalan: "ct-a-", sebutan: "Arena", daftar: ARENA }, G_BIDAK = { kunci: K_BIDAK, awalan: "ct-b-", sebutan: "Bidak", daftar: BIDAK };
  var HAK = window.GameKosmetik.hak({ grup: [G_ARENA, G_BIDAK], efek: EFEK, cap: capBelanja, berubah: function () { pasangArena(); } });
  function arenaAktif() { return HAK.aktif(G_ARENA); }
  function bidakAktif() { return HAK.aktif(G_BIDAK); }
  function pasangArena() {
    var id = arenaAktif().id, bd = bidakAktif().id;
    BIDAK.forEach(function (a) { document.body.classList.toggle("ct-b-" + a.id, a.id === bd); });
    ARENA.forEach(function (a) { document.body.classList.toggle("ct-a-" + a.id, a.id === id); });
    EFEK.forEach(function (e) { document.body.classList.toggle("ct-ef-" + e.jenis, efekAda(e.jenis)); });
    hiasArena();
    window.GameKosmetik.dunia(id === "kopitiam" ? null : id, ".ct-bingkai"); // pemandangan di sekeliling papan (game-bersama/arena.js)
  }

  /* ---------- efek hidup ----------
     Empat lapis di papan (semua pointer-events:none, aria-hidden): ct-dasar di bawah petak (koi Riak Malam), ct-hias di atas petak,
     ct-bawah di bawah bidak (kedip, riak, jejak), ct-fx di atas bidak (percikan, hujan). Elemen sementara menghapus dirinya sendiri.
     Kurangi gerakan = tidak ada elemen efek sama sekali; mode ringan = hanya gerak bidak yang dipendekkan. Gerak latar berulang diatur catur.css (.ct-latar). */
  var elFx, elBawah, elDasar, elHias, arenaId = "", momen = false;
  function kelas(el, k, ms) { if (!el) return; el.classList.remove(k); void el.offsetWidth; el.classList.add(k); setTimeout(function () { el.classList.remove(k); }, ms); }
  function efekXY(wadah, x, y, k, ms, isi) { // elemen sementara seukuran satu petak; x, y dalam petak di layar
    var e = R.el("i", "ct-e " + k); e.style.left = x * 12.5 + "%"; e.style.top = y * 12.5 + "%";
    if (isi) e.innerHTML = isi; // isi selalu dari kode di berkas ini
    wadah.appendChild(e); setTimeout(function () { e.remove(); }, ms); return e;
  }
  function efek(wadah, sq, k, ms, isi) { var v = balik() ? 63 - sq : sq; return efekXY(wadah, v & 7, v >> 3, k, ms, isi); }
  function butir(n, jarak) { // n butir menyebar dari tengah petak; jarak dalam persen ukuran butir
    for (var s = "", i = 0, a, j; i < n; i++) {
      a = 6.283 * (i + Math.random() * .6) / n; j = jarak * (.5 + Math.random() * .5);
      s += '<b' + (i & 1 ? ' class="ct-b2"' : "") + ' style="--x:' + Math.round(Math.cos(a) * j) + '%;--y:' + Math.round(Math.sin(a) * j - jarak * .12) + '%;--r:' + Math.round(Math.random() * 360) + 'deg"></b>';
    }
    return s;
  }
  function uap(n) { for (var s = "", i = 0; i < n; i++) s += '<b style="--x:' + Math.round((i - (n - 1) / 2) * 150 / n + Math.random() * 30 - 15) + '%;--d:' + (i * .06).toFixed(2) + 's"></b>'; return s; }
  function jejak(dari, ke, k) { // titik cahaya singkat di jalur bidak
    var va = balik() ? 63 - dari : dari, vk = balik() ? 63 - ke : ke, n = 0;
    for (; n < 5; n++) efekXY(elBawah, (va & 7) + ((vk & 7) - (va & 7)) * n / 5, (va >> 3) + ((vk >> 3) - (va >> 3)) * n / 5, "ct-jejak " + k, 750).style.setProperty("--d", n * .05 + "s");
  }
  function hujan(n, k) { // butir jatuh melintasi seluruh papan (hujan emas, hujan daun)
    for (var s = "", i = 0; i < n; i++) s += '<b style="left:' + Math.round((i + Math.random() * .8) * 95 / n) + '%;--d:' + (Math.random() * .45).toFixed(2) + 's;--t:' + (.7 + Math.random() * .25).toFixed(2) + 's"></b>';
    efekXY(elFx, 0, 0, "ct-hujan " + k, 1400, s);
  }
  var GETAR = [{ transform: "none" }, { transform: "translate(0,5%)" }, { transform: "translate(-3%,-2%)" }, { transform: "translate(2%,2%)" }, { transform: "none" }];
  /* Efek satu jenis bidak saat melangkah (kuat = sambil memakan). Hanya dipanggil kalau jenis itu sudah berhak. penuh = bukan mode ringan. */
  function efekBidak(t, el, dari, ke, kuat, penuh) {
    kelas(el, "ct-g" + t, 560);
    if (!penuh) return;
    var N = " ct-nanti", pp = document.getElementById("ct-papan");
    if (kuat) efek(elBawah, ke, "ct-kedip", 420);
    if (t === 1) efek(elFx, ke, "ct-percik ct-teh" + N + (kuat ? "" : " ct-kecil"), 900, butir(kuat ? 10 : 5, kuat ? 460 : 300)); // percik teh
    else if (t === 2) { // cipratan air di tempat mendarat
      efek(elBawah, ke, "ct-cincin ct-cair", 900); if (kuat) efek(elBawah, ke, "ct-cincin ct-cair ct-lebar", 1100);
      efek(elFx, ke, "ct-percik ct-air" + N, 900, butir(kuat ? 12 : 6, kuat ? 520 : 340));
    } else if (t === 3) { jejak(dari, ke, "ct-jcahaya"); if (kuat) { efek(elBawah, ke, "ct-cincin ct-cemas", 900); efek(elFx, ke, "ct-percik ct-api" + N, 900, butir(10, 460)); } }
    else if (t === 4) { // mendarat berat: petak bergetar, saat memakan seluruh papan ikut tersentak
      var sasaran = kuat ? pp : elS[ke]; if (sasaran.animate) sasaran.animate(GETAR, { duration: 280, delay: 300 });
      efek(elFx, ke, "ct-percik ct-debu" + N, 900, butir(kuat ? 10 : 6, kuat ? 440 : 320));
    } else if (t === 5) { efek(elFx, ke, "ct-uap" + N, 1000, uap(kuat ? 6 : 3)); efek(elFx, ke, "ct-kilap" + N, 900); if (kuat) efek(elBawah, ke, "ct-cincin ct-cemas", 900); }
    else { efek(elBawah, ke, "ct-cincin ct-cemas" + (kuat ? " ct-lebar" : ""), 1100); if (kuat) efek(elFx, ke, "ct-percik ct-emasb" + N, 900, butir(12, 520)); }
  }
  // koi merek = dua lapis gambar asli (ekor + badan), tidak digambar ulang
  // koi merek lengkap (17 Des): lapis badan + ekor dipotong dari logo-koi-terang/gelap, bukan pyang/pyin lama yang tidak utuh
  function koi(nama, k) { nama = nama === "pyin" ? "koi-gelap" : "koi-terang"; return '<div class="ct-koi ' + k + '"><img class="ct-ekor" src="../../assets/koi/' + nama + '-ekor.webp" alt=""><img src="../../assets/koi/' + nama + '-badan.webp" alt=""></div>'; }
  /* Hias arena: gerak latar + pembukaan singkat saat papan pertama tampil. Hanya untuk arena yang memang berhak dipakai (arenaAktif). */
  function hiasArena() {
    if (view !== "main" || !elHias || !elHias.isConnected) return;
    var id = arenaAktif().id, pen = !R.ringan(), i, s = "";
    if (id === arenaId) return;
    arenaId = id;
    elDasar.innerHTML = elHias.innerHTML = ""; elFx.querySelectorAll(".ct-sapu").forEach(function (x) { x.remove(); });
    if (id === "daun") { // daun berhamburan dari tengah, lalu lima helai hanyut pelan
      for (i = 0; i < 5; i++) s += '<div class="ct-daun" style="top:' + [6, 27, 46, 64, 83][i] + '%;--x0:' + [14, 62, 38, 80, 24][i] + '%;--t:' + [23, 29, 19, 26, 21][i] + 's;--d:-' + [3, 17, 9, 22, 13][i] + 's"><i></i></div>';
      elHias.innerHTML = s;
      if (pen) efekXY(elFx, 3.5, 3.5, "ct-percik ct-sdaun", 1300, butir(14, 640));
    } else if (id === "riak") { // dua koi masuk dari tepi, lalu berenang di bawah petak
      elDasar.innerHTML = '<i class="ct-bulan"></i>'; // dua koinya berenang mengitari papan (arena.js)
      elHias.innerHTML = '<i class="ct-riak-l"></i><i class="ct-riak-l"></i>';
      if (pen) { efekXY(elFx, 0, 0, "ct-tamu", 1350, koi("pyang", "ct-masuk1") + koi("pyin", "ct-masuk2")); efekXY(elBawah, 3.5, 3.5, "ct-cincin ct-lebar", 1500); }
    } else if (id === "emas") { // cap dua koi dicap di tengah, lalu kilau emas menyapu papan
      for (i = 0; i < 4; i++) s += '<i class="ct-kelip" style="left:' + [22.5, 72.5, 35, 60][i] + '%;top:' + [22.5, 35, 72.5, 60][i] + '%;--d:-' + i * .7 + 's"></i>';
      elHias.innerHTML = '<div class="ct-cap"><i></i></div>' + s;
      elFx.appendChild(R.el("i", "ct-sapu ct-latar"));
    }
    app.querySelectorAll(".ct-koi img").forEach(function (g) { g.addEventListener("error", function () { g.parentNode.remove(); }); });
  }
  document.addEventListener("visibilitychange", function () { document.body.classList.toggle("ct-jeda", document.hidden); }); // halaman tersembunyi: gerak latar dijeda
  // daun di sekitar petak tujuan terdorong menjauh lalu kembali hanyut
  function dorongDaun(sq) {
    var p = elS[sq].getBoundingClientRect(), cx = p.left + p.width / 2, cy = p.top + p.height / 2;
    elHias.querySelectorAll(".ct-daun i").forEach(function (d) {
      var r = d.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, j = Math.hypot(dx, dy) || 1;
      if (j < p.width * 2.7 && d.animate) d.animate([{ translate: "0 0" }, { translate: Math.round(dx / j * 150) + "% " + Math.round(dy / j * 150) + "%", offset: .28 }, { translate: "0 0" }], { duration: 1100, easing: "cubic-bezier(.16,1,.3,1)" });
    });
  }
  /* Skakmat. Efek Raja (kalau berhak): raja yang kalah rebah, papan meredup di sekelilingnya, bidak pemenang melompat bergelombang.
     Arena tingkat atas menambah momennya sendiri. Tanpa keduanya = seperti biasa. Mengembalikan true kalau ada momen yang perlu ditunggu kartu hasil. */
  function tamat() {
    var s = G.s, rj = I.rajaDi(s.papan, s.giliran), w = s.pemenang, tanda = sesi, v = balik() ? 63 - rj : rj, ar = arenaId, raja = efekAda(6);
    var atas = ar === "lampion" || ar === "daun" || ar === "riak" || ar === "emas";
    if (raja && elB[rj]) elB[rj].classList.add("ct-rebah");
    if (R.ringan() || (!raja && !atas)) return false;
    if (raja) {
      var t = efekXY(elBawah, 0, 0, "ct-tirai", 1450);
      t.style.setProperty("--tx", (v & 7) * 12.5 + 6.25 + "%"); t.style.setProperty("--ty", (v >> 3) * 12.5 + 6.25 + "%");
      efek(elFx, rj, "ct-percik ct-besar ct-emasb", 1000, butir(14, 620));
      Object.keys(elB).forEach(function (sq) {
        if (I.warna(s.papan[sq]) !== w) return;
        setTimeout(function () { if (sesi - tanda < 2 && elB[sq]) kelas(elB[sq], "ct-g1", 560); }, 320 + ((balik() ? 63 - sq : +sq) & 7) * 50); // selesai() menaikkan sesi satu kali
      });
    }
    if (atas) efek(elFx, rj, "ct-percik ct-besar", 1000, butir(16, 720));
    if (ar === "riak") { efekXY(elFx, 0, 0, "ct-tamu", 1400, koi("pyang", "ct-terbang")); efek(elBawah, rj, "ct-cincin ct-lebar", 1500); }
    else if (ar === "emas") { hujan(16, "ct-hemas"); efekXY(elFx, 0, 0, "ct-sapu ct-sekali", 1000); }
    else if (ar === "daun") hujan(12, "ct-hdaun");
    else if (ar === "lampion") { hujan(10, "ct-hlampion"); }
    return true;
  }
  // Satu daftar pilihan di dialog Tampilan. contoh(a) = gambar kecilnya, segar(G, a) = gambar ulang dialog sesudah memilih.
  function daftarPilih(G, contoh, segar) {
    var kini = HAK.aktif(G), daftar = R.el("div", "ct-arena-daftar gm-kos-daftar");
    G.daftar.forEach(function (a) {
      var b = R.el("button", "btn ghost"), teks = R.el("span", "ct-arena-teks"), ini = a === kini, coba;
      teks.append(R.el("b", "", a.nama), R.el("small", "", a.tingkat), R.el("span", "ct-arena-efek", a.efek), R.el("span", "ct-arena-ket", HAK.ket(G, a)));
      b.type = "button"; b.dataset.kos = a.id; b.append(contoh(a), teks);
      if (ini || HAK.boleh(a)) b.setAttribute("aria-pressed", ini ? "true" : "false");
      else { b.setAttribute("aria-disabled", "true"); b.classList.add("ct-kunci"); b.insertAdjacentHTML("beforeend", GEMBOK); }
      b.onclick = function () {
        if (a === HAK.coba(G)) return;
        if (!HAK.pakai(G, a)) { R.Bunyi.salah(); R.umumkan(HAK.terkunci(a)); return; }
        R.Bunyi.tik(); R.umumkan(G.sebutan + " " + a.nama + " dipakai."); segar(G, a);
      };
      daftar.append(b);
      if ((coba = !ini && HAK.tombolCoba(G, a, function () { segar(G, a); }))) daftar.append(coba);
    });
    return daftar;
  }
  function contohArena(a) {
    if (a.id !== "kopitiam") { var g = R.el("span", "ct-mini ct-mini-dunia"); g.innerHTML = window.GameKosmetik.contohArena(a.id); g.setAttribute("aria-hidden", "true"); return g; } // gambar dunianya
    var mini = R.el("span", "ct-mini ct-a-" + a.id), i, s = "";
    for (i = 0; i < 16; i++) s += '<i' + (((i >> 2) + i) & 1 ? ' class="ct-gelap"' : "") + '></i>';
    mini.innerHTML = s + '<i class="ct-hias"></i><b class="ct-w2">' + gambar(2) + '</b><b class="ct-w1">' + gambar(4) + '</b>'; mini.setAttribute("aria-hidden", "true"); // isi tetap dari kode, bukan data
    return mini;
  }
  function contohBidak(a) {
    var c = R.el("span", "ct-bidak-contoh ct-b-" + a.id); c.innerHTML = '<b class="ct-w1">' + gambar(2) + '</b><b class="ct-w2">' + gambar(6) + '</b>'; c.setAttribute("aria-hidden", "true"); // isi tetap dari kode, bukan data
    return c;
  }
  function bukaArena() {
    var d = document.createElement("dialog"), tutup;
    d.className = "gm-dialog ct-arena"; d.setAttribute("aria-label", "Tampilan papan dan bidak");
    function isi(G, a) { // G, a = tampilan yang baru dipilih: fokus kembali ke sana tanpa menggeser dialog
    var gulir = d.scrollTop, dA = daftarPilih(G_ARENA, contohArena, isi), dB = daftarPilih(G_BIDAK, contohBidak, isi);
    d.textContent = ""; tutup = R.el("button", "btn sm", "Tutup");
    d.append(R.el("h2", "", "Tampilan"), R.el("p", "", "Arena mengganti tampilan papan. Bidak mengganti bentuk dan warna bidak. Efek bidak membuat bidak bergerak lebih ramai. Semuanya terbuka dari cap belanja di Toko Teh Tjap Dua Koi."),
      R.el("p", "ct-arena-cap", HAK.kepala()), R.el("h3", "", "Arena"), dA, R.el("h3", "", "Bidak"), dB);
    // Efek bidak: daftar baca saja (yang berhak langsung aktif) + satu sakelar nyala/mati
    var sak = R.el("div", "ct-warna ct-efek-sakelar"), seg = R.el("div", "seg"), ul = R.el("ul", "ct-efek-daftar"), lab = R.el("span", "", "Efek yang sudah terbuka");
    lab.id = "ct-efek-l"; seg.setAttribute("role", "group"); seg.setAttribute("aria-labelledby", "ct-efek-l");
    [[1, "Nyala"], [0, "Mati"]].forEach(function (x) {
      var b = R.el("button", "", x[1]); b.type = "button"; b.setAttribute("aria-pressed", efekNyala() === !!x[0] ? "true" : "false");
      b.onclick = function () {
        R.simpan(K_EFEK, x[0]); pasangArena(); R.Bunyi.tik();
        seg.querySelectorAll("button").forEach(function (y) { y.setAttribute("aria-pressed", y === b ? "true" : "false"); });
        R.umumkan("Efek bidak " + (x[0] ? "dinyalakan." : "dimatikan."));
      };
      seg.append(b);
    });
    sak.append(lab, seg);
    EFEK.forEach(function (e) {
      var li = R.el("li", HAK.boleh(e) ? "" : "ct-kunci"), g = R.el("span", "ct-efek-gbr ct-w1"), teks = R.el("span", "ct-arena-teks"), ok = !li.className;
      g.innerHTML = gambar(e.jenis); g.setAttribute("aria-hidden", "true");
      teks.append(R.el("b", "", e.nama), R.el("span", "ct-arena-efek", e.ket), R.el("span", "ct-arena-ket", HAK.ketEfek(e)));
      li.append(g, teks); if (!ok) li.insertAdjacentHTML("beforeend", GEMBOK);
      ul.append(li);
    });
    d.append(R.el("h3", "", "Efek bidak"), sak, ul);
    var bar = R.el("div", "gm-dialog-aksi"); tutup.type = "button"; tutup.onclick = function () { d.close(); }; bar.append(tutup); d.append(bar);
    if (G) { d.scrollTop = gulir; (G === G_ARENA ? dA : dB).querySelector('[data-kos="' + a.id + '"]').focus({ preventScroll: true }); }
    }
    isi(); window.GameKosmetik.ikuti(d, isi);
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d); d.showModal(); (d.querySelector('[aria-pressed="true"]') || tutup).focus();
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; tutupRuang(); G = null; JM.tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "", w = warnaku();
    if (d) {
      lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
        (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] + ", kamu " + WARNA[d.aku] : d.mode === "jauh" ? "Main jarak jauh, ruang " + d.kode : "Berdua di satu HP") + " · langkah ke-" + (Math.floor(d.s.langkah.length / 2) + 1) + "</span></button></div>";
    }
    var KET = { mudah: "Komputer sering salah langkah. Cocok untuk belajar.", sedang: "Komputer berpikir beberapa langkah ke depan." };
    var lawan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut + window.JamKoi.pilihan("catur", "jam") +
      '<h2>Lawan komputer</h2>' +
      '<div class="ct-warna"><span id="ct-warna-l">Warnamu. Putih jalan dulu.</span><div class="seg" role="group" aria-labelledby="ct-warna-l">' +
      [1, 2].map(function (p) { return '<button type="button" data-aksi="warna" data-w="' + p + '" aria-pressed="' + (w === p) + '">' + WARNA[p] + '</button>'; }).join("") + '</div></div>' +
      '<div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Putih di bawah dan jalan dulu, lalu gantian.</span></button>' +
      '<button type="button" class="btn ghost" data-aksi="jauh"><b>Main jarak jauh</b><span>Lawan teman dari HP masing-masing.</span></button></div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="arena">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Hasil main tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // Permainan baru lewat gerbang jatah (gratis harian / bebas 24 jam). Lanjutkan dan main jarak jauh tidak lewat sini.
  function gameBaru(mode, level, aku) {
    R.gerbang("catur").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", aku: mode === "komputer" && aku === 2 ? 2 : 1, s: I.baru() }; pesan = ""; JM.baru(mode, G.aku); simpan(); bukaMain(); });
  }
  function mulai(mode, level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) gameBaru(mode, level, warnaku()); });
    else gameBaru(mode, level, warnaku());
  }

  /* ---------- papan ---------- */
  function balik() { return G.mode !== "berdua" && G.aku === 2; }
  function dorong() { if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } } }
  function bukaMain() {
    view = "main"; sesi++; window.scrollTo(0, 0); /* lobi yang panjang tidak meninggalkan papan tergulir */ sibuk = false; mencari = false;
    dorong();
    var isi = "", v, sq, bawah = G.aku, jauh = G.mode === "jauh";
    for (v = 0; v < 64; v++) { sq = balik() ? 63 - v : v; isi += '<button type="button" class="ct-sel' + (((sq >> 3) + sq) & 1 ? " ct-gelap" : "") + '" data-s="' + sq + '"></button>'; }
    var chip = function (p) { return '<li data-p="' + p + '" class="ct-w' + p + '">' + gambar(6) + '<b></b><span class="ct-tawanan" data-n="-1"></span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="ct-meja">' +
      '<p class="ct-status" id="ct-status"></p>' +
      '<div class="gm-alat" id="ct-pergi" hidden><button type="button" class="btn sm" data-aksi="tunggu-lagi">Tunggu lagi</button><button type="button" class="btn ghost sm" data-aksi="lobi">Selesai</button></div>' +
      '<section class="card gm-hasil" id="ct-hasil" hidden></section>' +
      '<div class="ct-bingkai"><div class="ct-papan" id="ct-papan" role="group" aria-label="Papan catur, 8 kali 8 petak"><div class="ct-dasar ct-latar" aria-hidden="true"></div>' + isi + '<div class="ct-hias ct-latar" aria-hidden="true"></div><div class="ct-bawah" aria-hidden="true"></div><div class="ct-lapis" id="ct-lapis" aria-hidden="true"></div><div class="ct-fx" aria-hidden="true"></div></div></div>' +
      '<div class="ct-sisi">' +
      '<ul class="ct-pemain" id="ct-pemain" aria-label="Pemain dan bidak yang sudah dimakan">' + chip(3 - bawah) + chip(bawah) + '</ul>' +
      '<p class="ct-pesan small" id="ct-pesan"></p>' +
      '<div class="gm-alat" id="ct-alat">' +
      (jauh ? "" : '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>') +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      (jauh ? '<button type="button" class="btn ghost sm" data-aksi="keluar">Keluar</button>' : G.mode === "komputer" ? '<button type="button" class="btn ghost sm" data-aksi="menyerah">Menyerah</button>' : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') +
      '</div></div></div>';
    elS = [];
    app.querySelectorAll(".ct-sel").forEach(function (e) { elS[+e.dataset.s] = e; });
    elLapis = document.getElementById("ct-lapis");
    var pp = document.getElementById("ct-papan"); elDasar = pp.querySelector(".ct-dasar"); elHias = pp.querySelector(".ct-hias"); elBawah = pp.querySelector(".ct-bawah"); elFx = pp.querySelector(".ct-fx");
    arenaId = ""; hiasArena();
    elStatus = document.getElementById("ct-status"); elPesan = document.getElementById("ct-pesan"); elPemain = document.getElementById("ct-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { var p = +li.dataset.p; li.querySelector("b").textContent = nama(p) + (G.mode !== "berdua" ? " (" + WARNA[p] + ")" : ""); });
    JM.pasang(app.querySelector(".ct-meja"), app.querySelector(".ct-bingkai"));
    gambarBidak(); segar(); R.catat("catur");
    if (G.mode === "komputer" && G.s.giliran !== G.aku) giliranKomputer();
  }
  function taruh(el, sq) { var v = balik() ? 63 - sq : sq; el.style.transform = "translate(" + (v & 7) * 100 + "%," + (v >> 3) * 100 + "%)"; }
  function gambarBidak() {
    elLapis.innerHTML = ""; elB = {}; elAtas = null; pilih = -1; petunjukKe = -1;
    G.s.papan.forEach(function (v, sq) {
      if (!v) return;
      var el = R.el("div", "ct-bidak ct-w" + I.warna(v) + (I.jenis(v) === 6 ? " ct-raja" : ""));
      el.innerHTML = gambar(I.jenis(v)); taruh(el, sq); elLapis.appendChild(el); elB[sq] = el;
    });
  }
  // Segarkan sorotan, label, status. Titik = petak kosong yang bisa dituju bidak terpilih, cincin = bidak lawan yang bisa dimakan.
  function segar(teks) {
    jam();
    var s = G.s, aku = giliranku() && !sibuk, ms = aku ? I.langkahSah(s) : [];
    if (!aku) pilih = -1;
    var n = s.langkah.length, akhir = n ? s.langkah[n - 1] : -1, bisa = {}, tuju = {}, rajaSkak = s.skak ? I.rajaDi(s.papan, s.giliran) : -1;
    ms.forEach(function (m) { bisa[m.dari] = 1; if (m.dari === pilih) tuju[m.ke] = m.makan ? 2 : 1; });
    elS.forEach(function (el, sq) {
      var v = s.papan[sq], b = elB[sq], milikku = aku && I.warna(v) === s.giliran;
      el.className = "ct-sel" + (((sq >> 3) + sq) & 1 ? " ct-gelap" : "") + (tuju[sq] === 1 ? " ct-tuju" : tuju[sq] === 2 ? " ct-makan" : "") + (sq === petunjukKe && tuju[sq] ? " ct-petunjuk" : "") +
        (akhir >= 0 && (sq === (akhir & 63) || sq === (akhir >> 6 & 63)) ? " ct-akhir" : "") + (sq === rajaSkak ? " ct-skak" : "");
      el.setAttribute("aria-label", "Petak " + tempat(sq) + ", " + isiPetak(v) + (sq === rajaSkak ? ", diskak" : "") + (tuju[sq] === 2 ? ", bisa dimakan" : tuju[sq] ? ", bisa dituju" : milikku && !bisa[sq] ? ", belum bisa jalan" : ""));
      el.setAttribute("aria-disabled", tuju[sq] || milikku ? "false" : "true");
      if (sq === pilih) el.setAttribute("aria-pressed", "true"); else el.removeAttribute("aria-pressed");
      if (b) b.classList.toggle("ct-pilih", sq === pilih);
    });
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    document.getElementById("ct-pergi").hidden = s.selesai || halang() !== "pergi";
    elPemain.querySelectorAll("li").forEach(function (li) {
      var p = +li.dataset.p, aktif = !s.selesai && p === s.giliran, kotak = li.querySelector(".ct-tawanan"), d = s.dimakan[p];
      li.classList.toggle("ct-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      if (+kotak.dataset.n === d.length) return;
      // bidak lawan yang sudah dimakan pemain ini, yang paling berharga dulu
      var urut = d.slice().sort(function (a, c) { return HARGA[I.jenis(c)] - HARGA[I.jenis(a)]; }), baru = +kotak.dataset.n >= 0 && d.length > +kotak.dataset.n;
      kotak.dataset.n = d.length;
      kotak.innerHTML = urut.map(function (v) { return '<i class="ct-w' + I.warna(v) + '">' + gambar(I.jenis(v)) + '</i>'; }).join("");
      kotak.setAttribute("role", "img");
      kotak.setAttribute("aria-label", d.length ? "sudah memakan " + urut.map(function (v) { return NAMA[I.jenis(v)]; }).join(", ") : "belum memakan bidak");
      if (baru && !R.ringan() && !diam() && kotak.animate) kotak.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
    });
    var u = app.querySelector('[data-aksi="urung"]');
    if (u) u.disabled = sibuk || s.selesai || (G.mode === "komputer" ? s.giliran !== G.aku || n < G.aku : !n);
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = !aku || mencari;
    var my = app.querySelector('[data-aksi="menyerah"]'); if (my) my.disabled = s.selesai;
  }

  /* ---------- alur main ---------- */
  function ketuk(sq) {
    if (sibuk || !G || !giliranku()) return;
    var s = G.s, ms = I.langkahSah(s), dari = pilih;
    var cocok = dari >= 0 ? ms.filter(function (m) { return m.dari === dari && m.ke === sq; }) : [];
    if (cocok.length) {
      if (cocok.length === 1) { jalan(dari, sq, 0); return; }
      pilihPromosi(s.giliran).then(function (t) { if (t && G && G.s === s && pilih === dari) jalan(dari, sq, t); }); // lebih dari satu = pion sampai ujung
      return;
    }
    if (I.warna(s.papan[sq]) === s.giliran) {
      if (sq === pilih) pilih = -1;
      else if (ms.some(function (m) { return m.dari === sq; })) { pilih = sq; pesan = ""; R.Bunyi.tik(); }
      else { pesan = s.skak ? "Rajamu sedang diskak. Bidak ini tidak bisa menolong." : NAMA[I.jenis(s.papan[sq])] + " ini belum bisa jalan."; R.Bunyi.salah(); R.umumkan(pesan); }
      petunjukKe = -1; segar(); return;
    }
    if (pilih >= 0) { pilih = -1; petunjukKe = -1; segar(); }
  }
  // Dialog pilih promosi: Promise<jenis bidak> (0 = batal). Menteri paling depan dan langsung terfokus.
  function pilihPromosi(p) {
    return new Promise(function (jawab) {
      var d = document.createElement("dialog"), hasil = 0, bar = R.el("div", "ct-promo-pilih");
      d.className = "gm-dialog ct-promo"; d.setAttribute("aria-label", "Pilih bidak pengganti pion");
      d.append(R.el("h2", "", "Pion naik pangkat"), R.el("p", "", "Pionmu sampai di ujung papan. Mau jadi apa?"), bar);
      [5, 4, 3, 2].forEach(function (t) {
        var b = R.el("button", "btn ghost ct-w" + p); b.type = "button"; b.innerHTML = gambar(t); b.append(R.el("span", "", NAMA[t]));
        b.onclick = function () { hasil = t; d.close(); }; bar.append(b);
      });
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { d.remove(); jawab(hasil); });
      document.body.appendChild(d); d.showModal(); bar.firstChild.focus();
    });
  }
  function pindah(dari, ke) {
    var el = elB[dari]; delete elB[dari]; elB[ke] = el;
    if (elAtas) elAtas.classList.remove("ct-atas");
    elAtas = el; el.classList.add("ct-atas"); taruh(el, ke);
    return el;
  }
  function jalan(dari, ke, promo) {
    var h = I.jalan(G.s, dari, ke, promo), hid = !diam(), gerak = hid && !R.ringan(), ar = arenaId, tanda = sesi;
    if (!h.ok) return;
    petunjukKe = -1; pilih = -1; simpan();
    if (D && h.pemain === G.aku) D.kirimJalan({ d: dari, k: ke, p: h.promo }); // langkahku sendiri dikabarkan ke teman sesudah dijalankan
    if (h.makan) { // yang dimakan terlempar kecil lalu hilang
      var mati = elB[h.makanDi]; delete elB[h.makanDi];
      mati.classList.add("ct-mati"); setTimeout(function () { mati.remove(); }, gerak ? 520 : 0);
      var kelasA = ar === "emas" ? 3 : ar === "riak" || ar === "daun" || ar === "lampion" ? 2 : 0;
      if (gerak && kelasA) { // makan di arena tingkat atas: percikan warna arena, makin langka makin meriah
        efek(elBawah, h.makanDi, "ct-kedip", 420);
        efek(elFx, h.makanDi, "ct-percik" + (kelasA === 3 ? " ct-besar" : ""), 900, butir(kelasA === 3 ? 18 : 11, kelasA === 3 ? 700 : 520));
        if (ar === "riak" || ar === "emas") efek(elBawah, h.makanDi, "ct-cincin ct-lebar", 1100);
        if (ar === "emas") efekXY(elFx, 0, 0, "ct-sapu ct-sekali", 1000);
        if (ar === "daun") efek(elFx, h.makanDi, "ct-percik ct-sdaun ct-kecil", 900, butir(6, 280));
      }
    }
    var bt = h.benteng && pindah(h.benteng[0], h.benteng[1]);
    var el = pindah(dari, ke), jb = I.jenis(h.bidak), ef = hid && efekAda(jb);
    if (ef) efekBidak(jb, el, dari, ke, !!h.makan, gerak);
    if (bt && ef) { // rokade (efek Raja): benteng ikut melompat, cincin emas di petaknya
      setTimeout(function () { kelas(bt, "ct-g4", 560); }, 90);
      if (gerak) efek(elBawah, h.benteng[1], "ct-cincin ct-cemas", 900);
    }
    if (gerak) { // milik arena
      if (ar === "kolam" || ar === "riak") efek(elBawah, ke, "ct-cincin" + (ar === "riak" ? " ct-lebar" : ""), 1100); // riak dari petak tujuan
      if (ar === "emas" && !(ef && jb === 3)) jejak(dari, ke, ""); // jejak emas singkat
      if (ar === "daun") dorongDaun(ke);
    }
    if (h.promo) setTimeout(function () {
      el.innerHTML = gambar(h.promo);
      if (ef) { kelas(el, "ct-dicap", 650); if (gerak) { efek(elFx, ke, "ct-percik ct-emasb ct-naik", 800, butir(8, 420)); efek(elBawah, ke, "ct-cincin ct-cemas", 900); } } // efek Pion: bidak baru dicap masuk, kilau emas naik
      else if (gerak) { el.classList.add("ct-kilau"); setTimeout(function () { el.classList.remove("ct-kilau"); }, 950); }
    }, gerak ? 300 : 0);
    if (h.skak && !h.selesai && hid && efekAda(6)) setTimeout(function () { if (tanda === sesi && G) kelas(elB[I.rajaDi(G.s.papan, G.s.giliran)], "ct-getar", 520); }, 280); // efek Raja: raja yang diskak bergetar
    if (h.skak || h.makan || h.promo) R.Bunyi.bagus(); else R.Bunyi.taruh(G.s.langkah.length);
    var siapa = nama(h.pemain), korban = h.makan ? NAMA[I.jenis(h.makan)] : "";
    pesan = h.promo ? (G.mode === "berdua" ? "Pion " + siapa : h.pemain === G.aku ? "Pionmu" : "Pion " + lawanmu()) + " naik pangkat jadi " + NAMA[h.promo] + "." :
      h.benteng ? siapa + " rokade: Raja berlindung, Benteng keluar ke tengah." :
      h.makan && h.makanDi !== ke ? siapa + " memakan Pion sambil lewat." :
      h.makan ? siapa + " memakan " + korban + (G.mode !== "berdua" && h.pemain !== G.aku ? "mu." : ".") : "";
    if (h.selesai) { segar(); momen = G.s.sebab === "skakmat" && hid && tamat(); return selesai(); }
    segar();
    R.umumkan(siapa + ": " + NAMA[I.jenis(h.bidak)] + " " + tempat(dari) + " ke " + tempat(ke) + ". " + pesan + " " + elStatus.textContent);
    if (G.mode === "komputer" && G.s.giliran !== G.aku) giliranKomputer();
  }

  /* Komputer berpikir. Sedang dihitung di pekerja latar (pekerja.js) supaya layar tetap lancar; Mudah hanya melihat satu langkah,
     jadi cukup di sini. Kalau pekerja tidak tersedia atau gagal, hitung di sini setelah layar sempat menggambar. */
  var pekerja = null, pekerjaMati = !window.Worker, noTanya = 0, antre = {};
  function hitungDiSini(langkah, tingkat) { return tunggu(40).then(function () { var s = I.dariLangkah(langkah); return s ? I.langkahKomputer(s, tingkat) : null; }); }
  function pikir(tingkat) {
    var langkah = G.s.langkah.slice();
    if (tingkat !== "sedang" || pekerjaMati) return hitungDiSini(langkah, tingkat);
    return new Promise(function (jawab) {
      try {
        if (!pekerja) {
          pekerja = new Worker("pekerja.js?v=1");
          pekerja.onmessage = function (e) { var a = antre[e.data.id]; if (!a) return; delete antre[e.data.id]; a.jawab(e.data.kode < 0 ? null : { dari: e.data.kode & 63, ke: e.data.kode >> 6 & 63, promo: e.data.kode >> 12 & 7 }); };
          pekerja.onerror = function () {
            pekerjaMati = true; pekerja = null;
            Object.keys(antre).forEach(function (id) { var a = antre[id]; delete antre[id]; hitungDiSini(a.langkah, "sedang").then(a.jawab); });
          };
        }
        var id = ++noTanya; antre[id] = { jawab: jawab, langkah: langkah };
        pekerja.postMessage({ id: id, langkah: langkah, tingkat: tingkat, ms: I.CONFIG.batasMs });
      } catch (e) { pekerjaMati = true; pekerja = null; hitungDiSini(langkah, tingkat).then(jawab); }
    });
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; segar();
    Promise.all([pikir(G.level), tunggu(R.ringan() ? 300 : 650)]).then(function (a) {
      if (tanda !== sesi || !G) return;
      sibuk = false; if (a[0]) jalan(a[0].dari, a[0].ke, a[0].promo); else segar();
    });
  }
  function petunjuk() {
    if (sibuk || mencari || !giliranku()) return;
    var tanda = sesi, n = G.s.langkah.length;
    mencari = true; pesan = "Mencari langkah yang bagus…"; segar();
    pikir("sedang").then(function (m) {
      if (tanda !== sesi || !G) return;
      mencari = false;
      if (!m || G.s.langkah.length !== n || G.s.selesai) { segar(); return; }
      pilih = m.dari; petunjukKe = m.ke; pesan = "Coba " + NAMA[I.jenis(G.s.papan[m.dari])] + " yang terangkat ke petak yang berkedip."; R.Bunyi.tik(); segar();
      elS[m.ke].focus({ preventScroll: true });
      R.umumkan("Coba " + NAMA[I.jenis(G.s.papan[m.dari])] + " dari " + tempat(m.dari) + " ke " + tempat(m.ke) + ".");
    });
  }
  function urung() {
    if (sibuk) return;
    var s = I.urungkan(G.s, G.mode === "komputer" ? G.aku : 0); if (!s) return;
    sesi++; mencari = false; // petunjuk yang masih dicari untuk posisi lama dibuang
    G.s = s; pesan = G.mode === "komputer" ? "Langkah terakhirmu dibatalkan." : "Langkah terakhir dibatalkan.";
    simpan(); gambarBidak(); segar(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai() {
    var kotak = document.getElementById("ct-hasil"), s = G.s, w = s.pemenang, tanda = ++sesi, lama = momen;
    momen = false;
    var manusia = G.mode === "berdua" || w === G.aku, kalah = w ? nama(3 - w) : "";
    var judul = !w ? "Remis" : G.mode === "jauh" && w !== G.aku ? "Temanmu menang" : nama(w) + " menang";
    var kata = s.sebab === "skakmat" ? "Skakmat" : s.sebab === "menyerah" ? "Menyerah" : s.sebab === "waktu" ? (G.pergi ? "Ditinggal" : "Waktu habis") : "Seri";
    var ket = s.sebab === "skakmat" ? (G.mode !== "berdua" ? (w === G.aku ? "Raja " + lawanmu() : "Rajamu") : "Raja " + WARNA[3 - w]) + " diserang dan tidak bisa lolos lagi." :
      s.sebab === "menyerah" ? kalah + " menyerah." :
      G.pergi ? (w === G.aku ? "Temanmu tidak kembali." : w ? "Kamu pergi terlalu lama, jadi temanmu mengambil kemenangan." : "Ada yang tidak kembali, tapi bidak yang tersisa tidak cukup untuk skakmat. Jadi remis.") :
      s.sebab === "waktu" ? (w ? "Waktu " + (kalah === "Kamu" ? "kamu" : kalah) + " habis duluan." : "Waktu " + (nama(s.giliran) === "Kamu" ? "kamu" : nama(s.giliran)) + " habis, tapi bidak lawannya tidak cukup untuk skakmat. Jadi remis.") :
      s.sebab === "pat" ? nama(s.giliran) + " tidak punya langkah yang boleh, padahal Rajanya tidak diserang. Itu disebut pat." :
      s.sebab === "bahan" ? "Bidak yang tersisa tidak cukup untuk membuat skakmat." :
      s.sebab === "50" ? "Sudah 50 langkah tanpa ada yang dimakan dan tanpa pion maju." : "Posisi yang sama sudah terjadi tiga kali.";
    var ajak = G.mode === "komputer" && w && !manusia ? " Coba sekali lagi?" : "";
    R.hapus(K_SIMPAN); JM.tamat(); sibuk = true; mencari = false;
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === G.aku) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("ct-alat").hidden = true; pesan = ""; segar("Permainan selesai");
    tunggu(diam() ? 0 : R.ringan() ? 250 : lama ? 1350 : 900).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor ct-kata", kata), R.el("p", "small muted", ket + " Selesai dalam " + Math.ceil(s.langkah.length / 2) + " langkah." + ajak));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi";
      if (G.mode === "jauh") { lagi.textContent = "Kembali"; lagi.dataset.aksi = "lobi"; kotak.append(lagi); } else kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + kata + ". " + ket);
      if (!w) R.hibur(kotak, true); else if (manusia) R.rayakan(kotak); else R.hibur(kotak); if (w && manusia && G.mode === "komputer") R.juara("catur", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- main jarak jauh (dua HP, lewat ../game-bersama/daring.js) ----------
     Tidak ada wasit di tengah: langkah dan daftar langkah dari teman selalu diperiksa dengan aturan di inti.js sebelum dipakai.
     Kode ruang dan isi pesan hanya masuk layar lewat textContent. */
  function tutupRuang() { noRuang++; putus = false; lw = ""; if (D) { D.tutup(); D = null; } }
  function layarRuang(isi) {
    view = "ruang"; sesi++; dorong();
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi ct-ruang">' + isi + '</section>';
  }
  function pilihRuang() {
    tutupRuang(); G = null;
    layarRuang('<h2>Main jarak jauh</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Yang membuat ruang main Putih dan memilih waktunya.</p>' + window.JamKoi.pilihan("catur", "jam") +
      '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="buat"><b>Buat ruang</b><span>Kamu dapat kode untuk dikirim ke teman.</span></button></div>' +
      '<form class="ct-kode-form" id="ct-masuk" novalidate><label for="ct-kode">Kode dari teman</label>' +
      '<input id="ct-kode" name="kode" class="txt" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="ct-kode-ket">' +
      '<button type="submit" class="btn">Masuk</button><p class="small" id="ct-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
  }
  function gagalRuang(teks) {
    tutupRuang();
    layarRuang('<h2>Main jarak jauh</h2><p id="ct-ruang-status"></p><button type="button" class="btn" data-aksi="lobi">Kembali</button>');
    document.getElementById("ct-ruang-status").textContent = teks; R.umumkan(teks);
  }
  function layarTunggu() {
    layarRuang('<h2>' + (G.tuan ? "Ruang kamu" : "Ruang temanmu") + '</h2>' +
      '<p class="ct-kode-besar" id="ct-kode-besar"></p>' +
      (G.tuan ? '<p>Kirim kode ini ke temanmu. Permainan mulai begitu dia masuk.</p><div class="gm-alat"><button type="button" class="btn sm" data-aksi="bagikan">Bagikan</button><button type="button" class="btn ghost sm" data-aksi="salin">Salin kode</button></div>' : "") +
      window.Gerak.pemuat(G.tuan ? "Menunggu teman masuk…" : "Menyambung ke ruang temanmu…", true) +
      '<p class="small" id="ct-ruang-status" role="status"></p>' +
      '<button type="button" class="btn ghost sm" data-aksi="batal-ruang">Batal</button>');
    var k = document.getElementById("ct-kode-besar"); k.textContent = G.kode; k.setAttribute("aria-label", "Kode ruang " + G.kode.split("").join(" "));
  }
  function tautanRuang() { return location.origin + location.pathname + "?ruang=" + G.kode; }
  function bagikan() {
    var teks = "Ayo main Catur Kopitiam bareng aku. Kode ruangnya " + G.kode + ".", url = tautanRuang();
    if (navigator.share) navigator.share({ title: JUDUL, text: teks, url: url }).catch(function () {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(teks + " " + url), "_blank", "noopener");
  }
  function salin(b) {
    var jadi = function (ok) { var t = ok ? "Kode tersalin." : "Belum bisa menyalin. Ketik saja kodenya: " + G.kode; if (ok) b.textContent = "Tersalin"; document.getElementById("ct-ruang-status").textContent = t; R.umumkan(t); };
    try { navigator.clipboard.writeText(G.kode).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
  }
  // Langkah teman: hanya saat giliran dia, dan hanya kalau ada di daftar langkah sah.
  function jalanTeman(l) {
    if (!l || typeof l !== "object" || view !== "main" || G.s.selesai || G.s.giliran === G.aku) return false;
    var c = I.langkahSah(G.s).filter(function (m) { return m.dari === l.d && m.ke === l.k; });
    if (!c.length || (c.length > 1 && !c.some(function (m) { return m.promo === l.p; }))) return false;
    jalan(l.d, l.k, l.p); return true;
  }
  // Daftar langkah dari teman (sesudah muat ulang atau sinyal hilang): harus sah dan meneruskan daftarku, tidak boleh mengubah langkah yang sudah terjadi.
  function terimaDaftar(daftar) {
    var s = I.dariLangkah(daftar);
    if (!s || view !== "main" || !G.s.langkah.every(function (x, i) { return daftar[i] === x; })) return false;
    G.s = s; pesan = ""; simpan(); gambarBidak(); segar();
    if (s.selesai) selesai();
    return true;
  }
  function kabarRuang(st, tanda) {
    if (tanda !== noRuang || !G) return;
    JM.status(st);
    if (st === "tidak-bisa") return gagalRuang(R.takBisa());
    if (st === "penuh") { R.hapus(K_SIMPAN); return gagalRuang("Ruang ini sudah berisi dua pemain."); }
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
    else if ((el = document.getElementById("ct-ruang-status"))) el.textContent = putus ? HALANG.putus : "";
  }
  function temanKeluar() {
    if (view === "main") return berhenti("Temanmu keluar", "Permainan berhenti di sini, tidak ada yang kalah.");
    tutupRuang(); R.hapus(K_SIMPAN); JM.buang(); gagalRuang("Temanmu keluar dari ruang ini.");
  }
  function berhenti(judul, ket) { // permainan jauh berhenti tanpa pemenang
    tutupRuang(); R.hapus(K_SIMPAN); JM.tamat(); sesi++; sibuk = true; pesan = "";
    var kotak = document.getElementById("ct-hasil"), b = R.el("button", "btn gold", "Kembali");
    b.type = "button"; b.dataset.aksi = "lobi";
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), b);
    document.getElementById("ct-alat").hidden = true; segar("Permainan selesai"); elStatus.hidden = true; kotak.hidden = false;
    R.umumkan(judul + ". " + ket); b.focus({ preventScroll: true });
  }
  function sambung() { // G sudah berisi permainan mode jauh
    tutupRuang(); var tanda = noRuang; lw = "tunggu"; pesan = "";
    layarTunggu();
    var st = function (x) { kabarRuang(x, tanda); }, hidup = function () { return tanda === noRuang && G; };
    var r = GD ? GD.ruang({ game: "catur", kode: G.kode, tuan: G.tuan, status: st, titip: JM.titip, titipan: JM.terima,
      ambil: function () { return hidup() ? G.s.langkah : []; },
      terima: function (d) { return !!hidup() && terimaDaftar(d); },
      jalan: function (l) { return !!hidup() && jalanTeman(l); } }) : (st("tidak-bisa"), null);
    if (r && tanda === noRuang) { D = r; simpan(); } else if (r) r.tutup();
  }
  function masukRuang(kode, tuan) {
    var d = muatSimpan();
    if (d && d.mode === "jauh" && d.kode === kode) { G = d; JM.lanjut("jauh", d.aku, kode, d.tuan); sambung(); return; }
    var baru = function () { G = { mode: "jauh", level: "sedang", aku: tuan ? 1 : 2, kode: kode, tuan: tuan, s: I.baru() }; JM.baru("jauh", G.aku, kode, tuan); sambung(); };
    if (d) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baru(); });
    else baru();
  }
  // Keluar: teman diberi tahu dulu, baru saluran ditutup sebentar kemudian supaya kabarnya sempat terkirim.
  function keluarRuang() {
    var r = D; D = null; tutupRuang(); R.hapus(K_SIMPAN); JM.buang();
    if (r) { r.pamit(); setTimeout(r.tutup, 400); }
    history.back();
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // potongan papan; bidak = [baris, kolom, warna, jenis, geser?]; titik = petak tujuan; cincin = bidak yang bisa dimakan; geser = [baris, kolom] tujuan yang diperagakan
  function petak(u, kolom, baris, bidak, titik, cincin) {
    var s = "", r, c, P = function (p, k, j) { return '<circle class="' + k + '" cx="' + (p[1] + .5) * u + '" cy="' + (p[0] + .5) * u + '" r="' + u * j + '"/>'; };
    for (r = 0; r < baris; r++) for (c = 0; c < kolom; c++) s += '<rect class="' + ((r + c) & 1 ? "tu-gelap" : "tu-terang") + '" x="' + c * u + '" y="' + r * u + '" width="' + u + '" height="' + u + '"/>';
    (titik || []).forEach(function (p) { s += P(p, "tu-titik", .16); });
    bidak.forEach(function (b) {
      var g = b[4], gaya = g ? ' class="tu-jalan" style="--x:' + (g[1] - b[1]) * u + "px;--y:" + (g[0] - b[0]) * u + 'px"' : b[5] ? ' class="' + b[5] + '"' : "";
      s += '<g transform="translate(' + b[1] * u + " " + b[0] * u + ')"><g' + gaya + '><g class="ct-w' + b[2] + '" transform="scale(' + u / 40 + ')">' + isiBidak(b[3]) + "</g></g></g>"; });
    (cincin || []).forEach(function (p) { s += P(p, "tu-cincin", .43); });
    return s;
  }
  function kanvas(isi) { return '<svg class="ct-tu" viewBox="0 0 320 240" aria-hidden="true">' + isi + "</svg>"; }
  // kucing hitam duduk di kanan papan; tangannya berporos di bahu (258,176): menunjuk pion, lalu petak tujuan
  function kucing() {
    return '<g transform="translate(258 176)"><g class="tu-tangan"><path d="M8-11H-84C-104-13-107 13-84 11H8Z"/><path class="tu-jari" d="M-98-4h9M-98 4h9"/></g></g><image href="../../assets/adegan/kucing-duduk.svg" x="222" y="112" width="96" height="124"/>';
  }
  function jalur(n, dari, arah, jauh) { var h = [], i; arah.forEach(function (d) { for (i = 1; i <= jauh; i++) { var r = dari[0] + d[0] * i, c = dari[1] + d[1] * i; if (r >= 0 && c >= 0 && r < n && c < n) h.push([r, c]); } }); return h; }
  function enamBidak() {
    var L = [[1, 0], [-1, 0], [0, 1], [0, -1]], S = [[1, 1], [1, -1], [-1, 1], [-1, -1]], T = [2, 2];
    return [["Raja", 6, jalur(5, T, L.concat(S), 1)], ["Menteri", 5, jalur(5, T, L.concat(S), 2)], ["Benteng", 4, jalur(5, T, L, 2)],
      ["Gajah", 3, jalur(5, T, S, 2)], ["Kuda", 2, jalur(5, T, [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]], 1)], ["Pion", 1, [[2, 2], [1, 2]]]]
      .map(function (b, i) {
        return '<g transform="translate(' + (10 + i % 3 * 105) + " " + (i < 3 ? 4 : 124) + ')"><text class="tu-nama" x="45" y="16">' + b[0] + '</text><g transform="translate(0 22)">' + petak(18, 5, 5, [[b[1] === 1 ? 3 : 2, 2, 1, b[1]]], b[2]) + "</g></g>";
      }).join("");
  }
  var TUTOR = [
    { judul: "Ketuk bidak, lalu titiknya", teks: "Putih jalan dulu, lalu bergantian.",
      gambar: kanvas(petak(40, 8, 6, [[4, 3, 1, 1, [2, 3]], [4, 1, 1, 1], [4, 2, 1, 1], [5, 2, 1, 6], [0, 2, 2, 1], [0, 3, 2, 1], [0, 4, 2, 1]], [[3, 3], [2, 3]]) + kucing()) },
    { judul: "Tiap bidak punya jalan sendiri", teks: "Titik menunjukkan ke mana bidak itu boleh jalan.",
      gambar: kanvas(enamBidak()),
      rinci: ["Benteng, Gajah, dan Menteri boleh sejauh apa pun selama jalannya kosong.", "Hanya Kuda yang boleh melompati bidak lain.", "Dari tempat awalnya, Pion boleh maju dua petak.", "Pion yang sampai di ujung papan naik pangkat, biasanya jadi Menteri."] },
    { judul: "Makan bidak lawan", teks: "Ketuk bidak bercincin untuk memakannya.",
      gambar: kanvas(petak(40, 8, 6, [[4, 1, 1, 4, [4, 5]], [4, 5, 2, 2, null, "tu-hilang"], [1, 4, 2, 1], [1, 6, 2, 1], [5, 1, 1, 1]], [[4, 0], [3, 1], [2, 1], [1, 1], [0, 1], [4, 2], [4, 3], [4, 4]], [[4, 5]])),
      rinci: ["Pion maju lurus, tetapi memakan serong ke depan."] },
    { judul: "Skak: selamatkan Raja", teks: "Raja yang diserang harus langsung diselamatkan.",
      gambar: kanvas(petak(40, 8, 6, [[0, 3, 2, 4], [4, 3, 1, 6]], [[4, 2], [4, 4], [3, 2], [3, 4], [5, 2], [5, 4]], [[4, 3]]) + '<path class="tu-serang" d="M140 42V138m-9-11 9 13 9-13"/>'),
      rinci: ["Pindahkan Raja, halangi serangannya, atau makan penyerangnya."] },
    { judul: "Kurung Raja lawan, menang", teks: "Skakmat: Raja diserang dan tidak bisa lolos.",
      gambar: kanvas(petak(40, 8, 6, [[0, 6, 2, 6], [1, 5, 2, 1], [1, 6, 2, 1], [1, 7, 2, 1], [0, 1, 1, 4], [5, 4, 1, 6]], [], [[0, 6]]) + '<path class="tu-serang" d="M82 20H214m-11-9 13 9-13 9"/>'),
      rinci: ["Remis atau seri: tidak punya langkah padahal Raja tidak diserang.", "Rokade: Raja geser dua petak ke arah Benteng, selama keduanya belum pernah bergerak."] }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var p = e.target.closest(".ct-sel"); if (p) { ketuk(+p.dataset.s); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "jauh") pilihRuang();
    else if (a === "buat") { if (GD) masukRuang(GD.kode(), true); else gagalRuang(R.takBisa()); }
    else if (a === "bagikan") bagikan();
    else if (a === "salin") salin(b);
    else if (a === "batal-ruang") keluarRuang();
    else if (a === "keluar") R.tanya("Keluar dari permainan ini? Temanmu akan diberi tahu dan permainan berhenti.", "Keluar", "Lanjut main").then(function (ya) { if (ya && G && G.mode === "jauh" && view === "main") keluarRuang(); });
    else if (a === "tunggu-lagi") { lw = "tunggu"; segar(); R.umumkan(HALANG.tunggu); }
    else if (a === "warna") { R.simpan(K_WARNA, b.dataset.w === "2" ? 2 : 1); app.querySelectorAll('[data-aksi="warna"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); R.Bunyi.tik(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; JM.lanjut(d.mode, d.aku, d.kode, d.tuan); if (d.mode === "jauh") sambung(); else bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "arena") bukaArena();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "menyerah") R.tanya("Menyerah di permainan ini? Komputer dianggap menang.", "Menyerah", "Lanjut main").then(function (ya) { if (ya && G && I.menyerah(G.s, G.aku)) selesai(); });
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua bidak kembali ke tempatnya.", "Mulai ulang", "Batal").then(function (ya) { if (ya) gameBaru(G.mode, G.level, G.aku); });
    else if (a === "lagi") gameBaru(G.mode, G.level, G.aku);
    else if (a === "lobi") history.back();
  });
  // Isian kode ruang: huruf besar dan hanya tanda yang dipakai kode; Masuk = jadi tamu (Hitam).
  app.addEventListener("input", function (e) { if (e.target.id === "ct-kode" && GD) e.target.value = GD.rapikan(e.target.value); });
  app.addEventListener("submit", function (e) {
    if (e.target.id !== "ct-masuk") return;
    e.preventDefault();
    var k = GD ? GD.rapikan(e.target.kode.value) : "", ket = document.getElementById("ct-kode-ket");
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
  if (location.hash === "#main" || location.search) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  pasangArena();
  if (window.GameCap) GameCap.belanja().then(function (h) { if (h) { CAP_SERVER = h.total; pasangArena(); window.GameKosmetik.kabari(); } });
  lobi();
  if (undangan.length === 5) masukRuang(undangan, false);
})();
