/* Rangka bersama game Kolam Koi (Congklak, Pasangan, Ular Tangga, ...): kepala halaman, bunyi + getar,
   simpan di HP, tutorial 3 langkah, tanya ya/tidak, pengumuman untuk pembaca layar, momen menang.
   Tanpa database. Semua teks dari pemain wajib lewat textContent (fungsi di sini tidak menerima HTML dari pemain). */
(function (g) {
  "use strict";
  var doc = document;
  // MATI sampai pemilik menentukan hadiah dan kuota. Skor game tidak pernah ditukar poin atau uang.
  var HADIAH = false;

  /* ---------- mode ringan ---------- */
  var kurangi = !!(g.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  function ringan() { return kurangi || !!(g.Gerak && g.Gerak.ringan && g.Gerak.ringan()); }
  function tandaiRingan() { doc.documentElement.classList.toggle("gm-ringan", ringan()); }
  // gerak.js bisa menyalakan mode ringan belakangan (fps rendah di detik pertama)
  g.addEventListener("gerak-ringan", tandaiRingan);
  if (g.matchMedia) { try { matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (e) { kurangi = e.matches; tandaiRingan(); }); } catch (e) {} }

  /* ---------- simpan di HP ---------- */
  function muat(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function simpan(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function hapus(k) { try { localStorage.removeItem(k); } catch (e) {} }
  // "Terakhir dimainkan" untuk tab Game Kolam
  function catat(id) {
    var a = (muat("kk_game_terakhir") || []).filter(function (x) { return x && x.id !== id; });
    a.unshift({ id: id, t: Date.now() }); simpan("kk_game_terakhir", a.slice(0, 6));
  }

  /* Game yang mejanya tidak muat sekaligus dengan kepala halaman di layar pendek menggulir ke mejanya sendiri lewat paskan(f).
     f selalu dihitung dari atas halaman, dan dijalankan ulang sesudah pengamat di bawah mengembalikan layar ke atas,
     supaya tombol main tidak tertinggal di bawah layar (dari lobi) dan meja tidak tertinggal di atas layar (Main lagi). */
  var pasMeja = null;
  function paskan(f) { g.scrollTo(0, 0); f(); pasMeja = f; setTimeout(function () { if (pasMeja === f) pasMeja = null; }, 0); }

  /* ---------- lobi diganti layar main: kembali ke atas ---------- */
  // Lobi yang panjang digulir pemain untuk mencapai tombol; tanpa ini papan terbuka dalam keadaan tergulir di layar kecil.
  (function () {
    var wadah = doc.getElementById("app"), adaLobi = false, adaHasil = false;
    if (!wadah || !g.MutationObserver) return;
    /* kartu hasil hilang (Main lagi) juga kembali ke atas: di layar kecil permainan baru dulu terbuka masih tergulir */
    function periksa() {
      var lobi = !!wadah.querySelector(".gm-lobi"), hasil = !!wadah.querySelector(".gm-hasil:not([hidden])");
      if ((adaLobi && !lobi) || (adaHasil && !hasil)) { g.scrollTo(0, 0); if (pasMeja) pasMeja(); }
      adaLobi = lobi; adaHasil = hasil;
    }
    new g.MutationObserver(periksa).observe(wadah, { childList: true });
    new g.MutationObserver(periksa).observe(wadah, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  })();

  /* ---------- bunyi + getar (pola kolam/mahjong/rasa.js) ---------- */
  var KUNCI_BISU = "kk-game-bisu", ctx = null, bisu = muat(KUNCI_BISU) === 1;
  function audio() {
    if (bisu) return null;
    var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return null;
    if (!ctx) { try { ctx = new AC(); } catch (e) { return null; } }
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
    return ctx;
  }
  function nada(f, mulai, lama, o) {
    var a = audio(); if (!a) return; o = o || {};
    var t = a.currentTime + (mulai || 0), osc = a.createOscillator(), v = a.createGain();
    osc.type = o.tipe || "triangle"; osc.frequency.setValueAtTime(f, t);
    if (o.turun) osc.frequency.exponentialRampToValueAtTime(f * o.turun, t + lama);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(o.vol || 0.05, t + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, t + lama);
    osc.connect(v).connect(a.destination); osc.start(t); osc.stop(t + lama + 0.02);
  }
  /* Suara asli kartu, keping, dan dadu: satu berkas kecil (suara/buat.py mencetak ASLI: [mulai, lama] dalam detik), diambil sesudah sentuhan pertama.
     Belum siap, gagal diambil, atau game tanpa bahan di BAHAN = nada buatan kode seperti biasa. */
  var ASLI = {kartu:[[0.1,0.4],[0.6,0.4],[1.1,0.4]],geser:[[1.6,0.28],[1.98,0.28],[2.36,0.28]],kocok:[[2.74,1.2]],keping:[[4.04,0.124],[4.264,0.149],[4.513,0.181]],aduk:[[4.794,0.576]],guncang:[[5.47,0.8]],lempar:[[6.37,0.601],[7.071,0.52]],bagus:[[7.691,0.29]],salah:[[8.081,0.192]]};
  var BAHAN = { cangkulan: "kartu", jendral: "kartu", solitaire: "kartu", kedai: "kartu", pasangan: "kartu", dam: "keping", catur: "keping", empat: "keping", balik: "keping", lima: "keping", gaple: "keping", congklak: "keping", ludo: "keping", ular: "keping", juragan: "keping", mahjong: "keping" };
  var ALAMAT = doc.currentScript && new URL("suara/suara.m4a?v=1", doc.currentScript.src).href, rekaman = null, sibukAmbil = false, gagal = 0, urutan = 0;
  function bahan() { var m = /(?:^| )gm-([a-z]+)/.exec(doc.body.className); return m && BAHAN[m[1]]; }
  function ambilSuara() {
    if (rekaman || sibukAmbil || gagal > 2 || !ALAMAT || !g.fetch) return; var a = audio(); if (!a) return; sibukAmbil = true;
    fetch(ALAMAT).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return new Promise(function (ok, no) { a.decodeAudioData(b, ok, no); }); })
      .then(function (b) { rekaman = b; }).catch(function () { gagal++; sibukAmbil = false; }); // dicoba lagi di sentuhan berikutnya, paling banyak tiga kali
  }
  g.addEventListener("pointerup", ambilSuara, { passive: true }); g.addEventListener("keyup", ambilSuara);
  // Memutar satu potongan; false = belum siap, pemanggil memakai nada. tunda dalam detik, laju 1 = kecepatan asli.
  function putar(nama, vol, tunda, laju) {
    if (bisu) return true;
    var a = rekaman && audio(); if (!a) return false;
    var l = ASLI[nama], p = l[urutan++ % l.length], s = a.createBufferSource(), v = a.createGain();
    s.buffer = rekaman; s.playbackRate.value = laju || 1; v.gain.value = vol; s.connect(v).connect(a.destination); s.start(a.currentTime + (tunda || 0), p[0], p[1]); return true;
  }
  var saklar = null, iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function getar(p) {
    if (navigator.vibrate) { if (!navigator.userActivation || navigator.userActivation.hasBeenActive) try { navigator.vibrate(p); } catch (e) {} return; } // sebelum layar pernah disentuh, Chrome menolaknya dan menulis galat
    if (!iOS) return; // iPhone: sakelar tersembunyi memberi getar halus (iOS 18)
    if (!saklar) {
      saklar = doc.createElement("label"); saklar.setAttribute("aria-hidden", "true");
      saklar.style.cssText = "position:fixed;left:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      saklar.innerHTML = '<input type="checkbox" switch tabindex="-1">'; doc.body.appendChild(saklar);
    }
    try { saklar.click(); } catch (e) {}
  }
  var Bunyi = {
    tik: function () { nada(1500, 0, 0.05, { turun: 0.6, vol: 0.04 }); getar(10); },
    // nada naik sedikit tiap biji/langkah (i = urutan) supaya rentetan terasa hidup
    taruh: function (i) { var b = bahan(); if (b && putar(b, b === "kartu" ? 0.32 : 0.26, 0, 1 + ((i || 0) % 8) * 0.025)) return; nada(520 + ((i || 0) % 8) * 45, 0, 0.06, { tipe: "sine", vol: 0.035 }); },
    bagus: function () { if (!putar("bagus", 0.2)) { nada(880, 0, 0.09, { vol: 0.05 }); nada(1320, 0.07, 0.14, { vol: 0.045 }); } getar(18); },
    // Kartu atau balok dikocok lalu dibagikan: n bunyi berjarak ms.
    bagi: function (n, ms) {
      var kartu = bahan() === "kartu", i;
      if (putar(kartu ? "kocok" : "aduk", 0.22)) { for (i = 0; i < n; i++) putar(kartu ? "geser" : "keping", 0.2, 0.25 + i * ms / 1000); return; }
      for (i = 0; i < n; i++) setTimeout(Bunyi.taruh, i * ms, i);
    },
    // Dadu diguncang lalu jatuh, selesai sekitar lama ms kemudian.
    dadu: function (lama) {
      var jatuh = Math.max(0, lama / 1000 - 0.3);
      if (putar("lempar", 0.34, jatuh)) { if (jatuh > 0.2) putar("guncang", 0.24); return; }
      nada(565, 0, 0.06, { tipe: "sine", vol: 0.035 }); nada(700, 0.16, 0.06, { tipe: "sine", vol: 0.035 }); nada(610, 0.33, 0.06, { tipe: "sine", vol: 0.035 });
    },
    salah: function () { if (!putar("salah", 0.2)) nada(220, 0, 0.16, { tipe: "sine", turun: 0.7, vol: 0.06 }); getar([40, 40, 40]); },
    menang: function () { [523, 659, 784, 1047].forEach(function (f, i) { nada(f, i * 0.09, 0.22, { vol: 0.05 }); }); nada(1568, 0.38, 0.4, { tipe: "sine", vol: 0.03 }); getar([20, 50, 20, 50, 60, 80, 120]); },
    kalah: function () { nada(392, 0, 0.2, { tipe: "sine", vol: 0.045 }); nada(330, 0.16, 0.3, { tipe: "sine", vol: 0.04 }); getar(30); },
    get bisu() { return bisu; },
    setBisu: function (v) { bisu = !!v; simpan(KUNCI_BISU, bisu ? 1 : 0); if (!bisu) nada(1200, 0, 0.06, { vol: 0.04 }); }
  };

  /* ---------- kepala halaman + ikon ---------- */
  var IK = {
    balik: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    bunyi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16 9c1.5 1.6 1.5 4.4 0 6M18.6 6.5c3 3 3 8 0 11"/></svg>',
    bisu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>'
  };
  function tombolBisu(kelas) { return '<button type="button" class="' + kelas + '" id="gm-bisu" aria-pressed="' + (bisu ? "true" : "false") + '" aria-label="' + (bisu ? "Nyalakan bunyi" : "Matikan bunyi") + '">' + (bisu ? IK.bisu : IK.bunyi) + '</button>'; }
  // judul: teks tetap dari kode (bukan dari pemain). balik: tautan kembali; "#" = ditangani halaman lewat #kembali.
  function kepala(judul, o) {
    o = o || {}; if (!o.balik) { setTimeout(isiSisa, 0); Promise.resolve().then(pasangAdegan); }
    return '<header class="top gm-top"><div class="brand"><a class="back" id="kembali" href="' + (o.balik || "../?tab=game") + '" aria-label="' + (o.label || "Kembali ke Kolam Koi") + '">' + IK.balik + '</a>' +
      '<div><span class="tjap">TJAP DUA KOI</span><h1>' + judul + '</h1></div>' +
      tombolBisu("gm-bisu") + '</div></header>';
  }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#gm-bisu"); if (!b) return;
    Bunyi.setBisu(!bisu);
    b.setAttribute("aria-pressed", bisu ? "true" : "false"); b.setAttribute("aria-label", bisu ? "Nyalakan bunyi" : "Matikan bunyi"); b.innerHTML = bisu ? IK.bisu : IK.bunyi;
  });

  /* ---------- pengumuman untuk pembaca layar ---------- */
  var live = null;
  function umumkan(teks) {
    if (!live) { live = doc.createElement("div"); live.className = "gm-sr"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); doc.body.appendChild(live); }
    live.textContent = ""; setTimeout(function () { live.textContent = teks; }, 40);
  }

  /* ---------- dialog: tutorial dan tanya ---------- */
  function dialog(kelas) {
    var d = doc.createElement("dialog"); d.className = "gm-dialog " + (kelas || ""); doc.body.appendChild(d);
    d.addEventListener("close", function () { d.remove(); });
    return d;
  }
  function el(tag, kelas, teks) { var e = doc.createElement(tag); if (kelas) e.className = kelas; if (teks != null) e.textContent = teks; return e; }
  // langkah: [{judul, teks, gambar, rinci?}] ; rinci = kalimat aturan khusus, tersembunyi di balik "Aturan khusus" ; gambar = SVG tetap dari kode game. Mengembalikan Promise saat ditutup.
  function tutorial(nama, langkah) {
    return new Promise(function (selesai) {
      var d = dialog("gm-tutor"), i = 0;
      var gambar = el("div", "gm-tutor-gambar"), no = el("p", "gm-tutor-no"), h = el("h2"), p = el("p", "gm-tutor-teks");
      var bar = el("div", "gm-dialog-aksi"), lewati = el("button", "btn ghost sm", "Lewati"), lanjut = el("button", "btn sm");
      lewati.type = lanjut.type = "button"; bar.append(lewati, lanjut); var rinci = el("details", "gm-tutor-rinci"), daftar = el("ul"); rinci.append(el("summary", "", "Aturan khusus"), daftar); d.append(gambar, no, h, p, rinci, bar);
      d.setAttribute("aria-label", "Cara main " + nama);
      function isi() {
        var s = langkah[i]; gambar.innerHTML = s.gambar || ""; no.textContent = "Langkah " + (i + 1) + " dari " + langkah.length;
        h.textContent = s.judul; p.textContent = s.teks; rinci.open = false; rinci.hidden = !s.rinci; daftar.replaceChildren.apply(daftar, (s.rinci || []).map(function (t) { return el("li", "", t); })); lanjut.textContent = i === langkah.length - 1 ? "Mulai main" : "Lanjut";
        lewati.hidden = i === langkah.length - 1;
      }
      lanjut.onclick = function () { Bunyi.tik(); if (i < langkah.length - 1) { i++; isi(); } else d.close(); };
      lewati.onclick = function () { d.close(); };
      d.addEventListener("close", function () { selesai(); });
      isi(); d.showModal(); lanjut.focus();
    });
  }
  // Pengganti confirm(): Promise<boolean>. Escape / ketuk luar = tidak.
  function tanya(teks, ya, tidak) {
    return new Promise(function (jawab) {
      var d = dialog("gm-tanya"), p = el("p", "gm-tanya-teks", teks), bar = el("div", "gm-dialog-aksi");
      var bt = el("button", "btn ghost sm", tidak || "Batal"), by = el("button", "btn sm", ya || "Ya"), hasil = false;
      bt.type = by.type = "button"; bar.append(bt, by); d.append(p, bar);
      by.onclick = function () { hasil = true; d.close(); }; bt.onclick = function () { d.close(); };
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { jawab(hasil); });
      d.showModal(); bt.focus();
    });
  }

  /* ---------- gerbang main: jatah gratis harian, bebas 24 jam sesudah klaim nota (jatah.js) ---------- */
  // Untuk kosmetik.js: "gm-mulai" = permainan baru dimulai, "gm-nota" = lobi baru membaca jatah. sampai = batas 24 jam nota terakhir (ms) atau null.
  function kabarNota(nama, sampai) { try { g.dispatchEvent(new CustomEvent(nama, { detail: { sampai: sampai || null } })); } catch (e) {} }
  // Promise<boolean>. Panggil sebelum permainan BARU (bukan Lanjutkan). Halaman yang tidak memuat jatah.js, atau gagal menghitung = boleh main.
  function gerbang(id) {
    var J = g.GameJatah; if (!J) return Promise.resolve(true);
    return J.pakai(id).then(function (h) {
      if (h.boleh) { J.tandai(id); if (J.catat) J.catat(id); kabarNota("gm-mulai", h.sampai); return true; }
      return tanya("Main gratis game ini sudah habis untuk hari ini. Besok terisi lagi. Mau main terus hari ini? Klaim nota belanjamu atau tukar Tiket Main di Kolam Koi, lalu semua game bebas dimainkan 24 jam.", "Buka Kolam Koi", "Nanti saja")
        .then(function (ya) { if (ya) g.location.href = "../"; return false; });
    }, function () { return true; });
  }
  // Menang lawan komputer atau game sendiri (bukan berdua, bukan jarak jauh). tingkat 1..3 atau "mudah"/"sedang"/"sulit". Kabar skor ditambahkan ke kartu hasil.
  function juara(id, tingkat, kotak) {
    var J = g.GameJatah; if (!J || !J.juara) return; tingkat = { mudah: 1, sedang: 2, sulit: 3 }[tingkat] || tingkat;
    J.juara(id, tingkat).then(function (teks) {
      if (!teks || !kotak || !kotak.isConnected) return;
      var lama = kotak.querySelector(".gm-juara"); if (lama) lama.remove();
      var tombol = kotak.querySelector(".btn, .gm-pilih"), p = el("p", "gm-juara", teks.replace(/Skor Juara/g, "Skor\u00a0Juara").replace(/Papan Juara/g, "Papan\u00a0Juara"));
      if (tombol && tombol.parentNode === kotak) kotak.insertBefore(p, tombol); else kotak.appendChild(p);
      umumkan(teks);
    });
  }
  /* ---------- adegan pembuka lobi: kucing atap, karavan, dan benda gamenya ----------
     Gambar dibuat RANCANGAN/koi/gambar-tautan/adegan_lobi.py. [langit, candaan, 1 = matanya memang merem, jadi tidak berkedip] */
  var ADEGAN = {
    "congklak": ["h", "Bijinya bukan camilan, ya."], "lima-lampion": ["b", "Empat sudah. Kurang satu."], "ular-tangga": ["h", "Naiknya pelan, turunnya kilat."],
    "petak-kolam": ["m", "Kolamnya kecil, rebutannya ramai."], "empat-sejajar": ["b", "Cup-nya dijatuhkan. Tenang, sengaja."], "dam": ["m", "Lompat dulu, minta maaf belakangan."],
    "balik-kartu": ["h", "Tadi punyamu, sekarang punyaku."], "ludo": ["m", "Sudah dekat rumah, eh dipulangkan."], "catur": ["h", "Kudanya belok terus dari tadi."],
    "juragan-mahakam": ["m", "Juragan sejak lima menit lalu."], "gaple": ["m", "Tenang, aku cuma pegang balak enam."], "pasangan": ["b", "Yang jomblo cuma kartunya.", 1],
    "sudoku": ["m", "Angkanya cuma sembilan, pusingnya lebih."], "jendral": ["h", "Kartumu jelek? Senyum saja.", 1], "warna-kedai": ["b", "Merah ketemu merah, amanlah."],
    "cangkulan": ["h", "Nyangkul lagi, nyangkul lagi."], "solitaire": ["m", "Main sendiri, menangnya juga sendiri."]
  };
  var adegan = null; // satu simpul dipakai ulang: lobi digambar ulang tiap pilihan dipencet, gambarnya tidak boleh berkedip
  function pasangAdegan() {
    var a = ADEGAN[ID_GAME], lobi = doc.querySelector(".gm-lobi"); if (!a || !lobi || lobi.querySelector(".gm-adegan")) return;
    if (adegan) { lobi.insertBefore(adegan, lobi.firstChild); return; }
    var gb = function (nama, kelas) { return '<img class="' + kelas + '" src="../game-bersama/lobi/' + nama + '.svg?v=2" alt="" width="1200" height="570">'; };
    var d = adegan = el("div", "gm-adegan gm-langit-" + a[0]);
    d.innerHTML = '<div class="gm-adegan-isi" aria-hidden="true">' + gb("latar-" + a[0], "gm-ad-latar") + gb("ekor", "gm-ad-ekor") + gb(ID_GAME, "gm-ad-benda") + (a[2] ? "" : '<i class="gm-ad-kedip"></i>') + '</div><p>' + a[1] + '</p>';
    lobi.insertBefore(d, lobi.firstChild);
  }
  // Lobi: sisa main gratis hari ini, atau sampai kapan bebas main. Dipasang sendiri tiap lobi digambar (lihat kepala).
  var ID_GAME = (g.location.pathname.replace(/index\.html$/, "").split("/").filter(Boolean).pop() || "");
  function isiSisa() {
    var J = g.GameJatah, lobi = doc.querySelector(".gm-lobi"); if (!J || !J.teksSisa || !lobi) return;
    J.cek(ID_GAME).then(function (h) {
      if (!lobi.isConnected) return;
      kabarNota("gm-nota", h.sampai);
      if (lobi.querySelector(".gm-jatah")) return;
      lobi.appendChild(el("p", "gm-jatah", J.teksSisa(h, J.jam ? J.jam() : Date.now())));
    }, function () {});
  }
  function kirimAntre() { var J = g.GameJatah; if (J && J.kirimAntre) J.kirimAntre().catch(function () {}); }
  g.addEventListener("load", kirimAntre); g.addEventListener("online", kirimAntre);

  /* ---------- momen menang: konfeti kecil + seekor koi brand berenang melintas (sekali) ---------- */
  function rayakan(jangkar) {
    Bunyi.menang();
    if (kurangi) return; // "kurangi gerakan": tanpa efek
    if (g.Gerak && g.Gerak.gembira && jangkar) g.Gerak.gembira(jangkar, { n: ringan() ? 10 : 26, bintang: true });
    if (ringan()) return;
    // koi brand = dua lapis gambar seukuran: badan (koi-terang-badan.webp) + ekor (koi-terang-ekor.webp), dipotong dari koi lengkap 17 Des (logo-koi-terang.webp). Tanpa ekor ikannya terlihat terpotong.
    var k = doc.createElement("div"); k.className = "gm-koi-lewat"; k.setAttribute("aria-hidden", "true");
    k.innerHTML = '<img class="gm-koi-ekor" src="../../assets/koi/koi-terang-ekor.webp" alt="" width="380" height="205"><img src="../../assets/koi/koi-terang-badan.webp" alt="" width="380" height="205">';
    k.addEventListener("animationend", function (e) { if (e.target === k) k.remove(); });
    k.lastChild.addEventListener("error", function () { k.remove(); });
    doc.body.appendChild(k);
  }

  /* ---------- hal kecil: kalah, seri, ruang tunggu, kode ruang, sinyal putus, layar gagal ----------
     Kucing dan papan arah dari assets/adegan. Nama pemain selalu lewat textContent. */
  var HIBUR = ["Kucingnya juga kalah terus. Santai saja.", "Kalah dulu, nanti ceritanya lebih seru.", "Minum dulu, balasnya nanti."], SERI = "Sama kuat. Kucingnya jadi bingung.", noHibur = 0;
  function hibur(kotak, seri) {
    if (seri) Bunyi.tik(); else Bunyi.kalah();
    if (!kotak || kotak.querySelector(".gm-hibur")) return;
    var b = el("div", "gm-hibur" + (seri ? " gm-seri" : "")), h = kotak.querySelector("h2");
    b.append(el("i"), el("p", "", seri ? SERI : HIBUR[noHibur++ % HIBUR.length])); if (h && h.parentNode === kotak) h.after(b); else kotak.prepend(b);
  }
  function getarkan(e) { if (!e) return; e.classList.remove("gm-geleng"); void e.offsetWidth; e.classList.add("gm-geleng"); }
  // Kode ruang yang keliru: isiannya bergeleng dan langsung terpilih, tinggal ketik ulang.
  function kodeSalah(e) { if (!e) return; e.setAttribute("aria-invalid", "true"); getarkan(e); try { e.focus({ preventScroll: true }); e.select(); } catch (x) {} }
  function kodeBesar(e, kode) {
    e.textContent = ""; e.classList.add("gm-kode"); e.setAttribute("role", "img"); e.setAttribute("aria-label", "Kode ruang " + kode.split("").join(" "));
    kode.split("").forEach(function (x, i) { var s = el("span", "", x); s.style.setProperty("--i", i); e.append(s); });
  }
  function tersalin(b, e, ok, kode) {
    b.textContent = ok ? "Tersalin" : "Ketik saja kodenya"; b.classList.toggle("gm-beres", ok); umumkan(ok ? "Kode tersalin." : "Belum bisa menyalin. Kodenya " + kode);
    if (ok && e) { e.classList.remove("gm-lompat"); void e.offsetWidth; e.classList.add("gm-lompat"); Bunyi.tik(); }
    clearTimeout(b.gmJam); b.gmJam = setTimeout(function () { b.textContent = "Salin kode"; b.classList.remove("gm-beres"); }, 2600);
  }
  // Daftar kursi ruang tunggu menjadi satu meja. kursi: [{kursi, nama, komputer, aku, tuan}], kosong = kelas kursi kosong milik gamenya.
  function mejaTunggu(ul, kursi, n, kosong) {
    var dulu = ul.dataset.ada ? ul.dataset.ada.split(",") : null, i;
    if (dulu && kursi.length > dulu.length) Bunyi.bagus();
    ul.classList.add("gm-meja-tunggu"); ul.dataset.orang = n; ul.dataset.ada = kursi.map(function (k) { return k.kursi; }).join(","); ul.textContent = "";
    for (i = 0; i < n; i++) {
      var k = kursi.filter(function (x) { return x.kursi === i; })[0], li = el("li", k ? (k.komputer ? "gm-mesin" : "") + (dulu && dulu.indexOf(String(i)) < 0 ? " gm-datang" : "") : kosong), m = el("i", "", k && !k.komputer ? Array.from(k.nama)[0].toUpperCase() : "");
      m.setAttribute("aria-hidden", "true");
      li.append(m, el("b", "", k ? k.nama : "Kursi kosong"), el("span", "", !k ? "Menunggu teman" : k.komputer ? "Komputer" : k.aku ? (k.tuan ? "Kamu, tuan rumah" : "Kamu") : k.tuan ? "Tuan rumah" : "Member")); ul.append(li);
    }
  }
  // Pita sinyal di atas meja: putus, lalu kabar tersambung sebentar.
  function sinyal(e, putus) {
    if (!e) return; clearTimeout(e.gmJam); e.classList.toggle("gm-nyambung", !putus);
    e.textContent = putus ? "Sinyalmu terputus. Kursimu tetap ada, sedang menyambung lagi." : "Tersambung lagi."; if (putus) e.hidden = false; else if (!e.hidden) e.gmJam = setTimeout(function () { e.hidden = true; }, 1600);
  }
  // Layar gagal main online. jenis: "putus" | "batal" | lainnya. kode = ruang yang tadi dituju, supaya bisa dicoba lagi. idTeks diisi pemanggil lewat textContent.
  function kendala(idTeks, jenis, kode) {
    var putus = jenis === "putus", ulang = putus ? '<button type="button" class="btn gold" ' + (!g.supabase ? "data-muat-ulang" : kode ? 'data-ruang="kembali" data-kode="' + String(kode).replace(/[^A-Z0-9]/g, "") + '"' : 'data-ruang="pilih"') + ">Coba lagi</button>" : "";
    return '<div class="gm-nyasar" aria-hidden="true"></div><h2>' + (putus ? "Sinyalnya hilang sebentar" : jenis === "batal" ? "Kamu sudah di luar ruang" : "Main online") + '</h2><p id="' + idTeks + '" role="alert"></p>' + ulang +
      (putus && !kode ? "" : '<button type="button" class="btn ' + (putus ? "ghost sm" : "gold") + '" data-ruang="pilih">Buat ruang atau masuk kode lain</button>') + '<button type="button" class="btn ghost sm" data-aksi="lobi">Kembali</button>';
  }

  // Pustaka online gagal dimuat: "Coba lagi" hanya berguna kalau halamannya dimuat ulang.
  g.document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-muat-ulang]")) g.location.reload(); });
  function takBisa() { return g.supabase ? "Main online belum bisa dibuka di HP ini. Coba lagi nanti." : "Main online belum termuat. Cek sinyal, lalu muat ulang halaman ini."; }

  tandaiRingan();
  g.GameRangka = { paskan: paskan, HADIAH: HADIAH, ringan: ringan, muat: muat, simpan: simpan, hapus: hapus, catat: catat, gerbang: gerbang, juara: juara, Bunyi: Bunyi, tombolBisu: tombolBisu, kepala: kepala,
    umumkan: umumkan, tutorial: tutorial, tanya: tanya, rayakan: rayakan, el: el,
    hibur: hibur, kodeSalah: kodeSalah, kodeBesar: kodeBesar, tersalin: tersalin, mejaTunggu: mejaTunggu, sinyal: sinyal, kendala: kendala, takBisa: takBisa };
})(window);
