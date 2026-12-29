/* Pasangan Koi: tampilan dan alur main. Aturan ada di inti.js (PsgInti), rangka bersama di ../game-bersama/rangka.js.
   Gambar muka kartu = koi jaring (../koi-jaring.js) dengan palet per jenis, sama dengan kartu Kolam Koi. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.PsgInti, app = document.getElementById("app");
  /* Set kartu + arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Set kartu mengganti bentuk kartu, arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".psg-papan",
    grup: [{ kunci: "psg-set", awalan: "psg-set-", sebutan: "Set kartu", daftar: [
      { id: "kartu", nama: "Kartu Koi", tingkat: "Bawaan", butuh: 0, efek: "Kartu hijau bercap dua koi." },
      { id: "kemasan", nama: "Bungkus Teh", tingkat: "Bagus", butuh: 3, efek: "Bungkus teh merah bertepi gerigi. Sobek, koinya di dalam." },
      { id: "jendela", nama: "Jendela Kopitiam", tingkat: "Langka", butuh: 30, efek: "Daun jendela kayu. Terbuka, koinya mengintip." }
    ], contoh: function () { return '<b class="psg-contoh"><span class="psg-muka psg-belakang"><img src="../../assets/koi/dua-koi.webp" alt=""></span></b><b class="psg-contoh"><span class="psg-muka psg-depan" style="background:' + ALAS.kohaku + '"><img src="' + gambar("kohaku") + '" alt=""></span></b>'; } },
      { kunci: "psg-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "psg-efek", daftar: KOS.EFEK } });
  var K_SIMPAN = "psg-simpan", K_REKOR = "psg-rekor", K_TUTOR = "psg-tutor", K_PILIH = "psg-pilih";
  var NAMA = {}; I.KOI.forEach(function (k) { NAMA[k.id] = k.nm; });
  // palet koi: salinan KJ di kolam/app.js (app.js tidak dimuat di halaman game)
  var KJ = { kohaku: {}, showa: { krem: "#2A2622", jaring: "#EFE7D3", bercak: "#C8302A" }, sanke: { pola: "sanke" },
    asagi: { krem: "#A9BFCF", jaring: "#3E5568", bercak: "#E2672F", emas: "#E2672F", emas2: "#F4B08A" }, ogon: { krem: "#EBC45C", jaring: "#8A5B12", pola: "polos", emas: "#FFF1B8", emas2: "#ffffff" }, tancho: { pola: "tancho" },
    api: { krem: "#FFB872", jaring: "#8A1C06", bercak: "#FF3D0F", emas: "#FFE066", emas2: "#FFF6C9" }, listrik: { krem: "#D9F4FF", jaring: "#123E7A", bercak: "#22A8F0", emas: "#F2D84B", emas2: "#FFF6A0" },
    air: { krem: "#E4F7FF", jaring: "#155A86", bercak: "#2E92D6", emas: "#9BE3FF", emas2: "#ffffff" }, batu: { krem: "#CFC9BD", jaring: "#35312C", bercak: "#6B655C", emas: "#8F887C", emas2: "#C9C2B4" },
    bulan: { krem: "#F2F5FC", jaring: "#4E5D80", bercak: "#9FAFD2", emas: "#DCE4F4", emas2: "#ffffff" }, matahari: { krem: "#FFE08A", jaring: "#9A4A06", bercak: "#FF7A1A", emas: "#FFF6C9", emas2: "#ffffff" } };
  // warna alas tiap jenis: pembeda kedua selain corak koi (kohaku, sanke, tancho mirip bila kecil)
  var ALAS = { kohaku: "#F3E3C2", showa: "#E7A48F", sanke: "#9CCBA6", asagi: "#F0CF7A", ogon: "#2F6F8F", tancho: "#7A1F2B",
    api: "#2B2F33", listrik: "#F4B6C6", air: "#0E4D32", batu: "#C9A24B", bulan: "#1B2A4A", matahari: "#8FD0E6" };
  var G = null;            // status dari inti (objek polos) + habis (waktu habis)
  var view = "lobi", sibuk = false, sesi = 0, pesan = "", detak = 0, hTutup = 0, hPetunjuk = 0;
  var pilih = R.muat(K_PILIH) || {}; if (!I.LEVEL[pilih.level]) pilih.level = "mudah"; pilih.batas = !!pilih.batas;
  var els = [], elStatus = null, elPesan = null, elAngka = null, memo = {};
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var jeda = function (ms) { return R.ringan() ? Math.round(ms * 0.55) : ms; };

  function gambar(id) {
    if (memo[id]) return memo[id];
    var L = 150, W = Math.ceil(L * 0.95), H = Math.ceil(L * 1.62), c = document.createElement("canvas"); c.width = W; c.height = H;
    if (window.gambarKoiJaring) { var x = c.getContext("2d"); x.translate(W / 2, L * 0.06); window.gambarKoiJaring(x, { L: L, t: 0.4, warna: KJ[id] || {}, kasar: true, belok: 0 }); }
    try { memo[id] = c.toDataURL(); } catch (e) { memo[id] = ""; }
    return memo[id];
  }

  /* ---------- teks ---------- */
  function nama(p) { return G.mode === "komputer" ? (p === 0 ? "Kamu" : "Komputer") : "Pemain " + (p + 1); }
  function jam(d) { return Math.floor(d / 60) + ":" + ("0" + (d % 60)).slice(-2); }
  function teksGiliran() {
    if (G.selesai || G.habis) return "Permainan selesai";
    if (G.mode === "sendiri") return G.terbuka.length === 1 ? NAMA[G.kartu[G.terbuka[0]].id] + ". Cari pasangannya." : "Buka dua kartu yang sama.";
    if (G.mode === "komputer") return G.giliran === 0 ? "Giliranmu" : "Giliran komputer";
    return "Giliran Pemain " + (G.giliran + 1);
  }
  function teksAngka() {
    if (G.mode !== "sendiri") return nama(0) + ": " + G.skor[0] + " · " + nama(1) + ": " + G.skor[1];
    var sisa = I.LEVEL[G.level].waktu - G.detik;
    return G.langkah + " langkah · " + (G.batas ? "sisa " + jam(Math.max(0, sisa)) : jam(G.detik));
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G && !G.selesai && !G.habis) R.simpan(K_SIMPAN, { v: 1, s: G }); }
  function muatSimpan() {
    var w = R.muat(K_SIMPAN), s = w && w.v === 1 && w.s, L = s && I.LEVEL[s.level];
    if (!L || s.selesai || ["sendiri", "komputer", "berdua"].indexOf(s.mode) < 0) return null;
    if (!Array.isArray(s.kartu) || s.kartu.length !== L.pasang * 2 || !Array.isArray(s.terbuka) || !Array.isArray(s.skor) || !Array.isArray(s.lihat)) return null;
    var n = {}, sah = s.kartu.every(function (k) { if (!k || !NAMA[k.id]) return false; n[k.id] = (n[k.id] || 0) + 1; return true; });
    if (!sah || Object.keys(n).some(function (id) { return n[id] !== 2; })) return null; // simpanan rusak atau diubah: abaikan
    s.detik = Math.max(0, s.detik | 0); s.giliran = s.giliran === 1 && s.mode !== "sendiri" ? 1 : 0;
    // ditutup saat dua kartu salah masih terbuka, atau saat komputer baru membuka satu: rapikan dulu
    if (s.kunci || s.terbuka.length === 2) I.tutup(s);
    else if (s.mode === "komputer" && s.giliran === 1 && s.terbuka.length) { s.kartu[s.terbuka[0]].buka = false; s.terbuka = []; }
    return s;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; clearInterval(detak); clearTimeout(hTutup); G = null;
    var s = muatSimpan(), rek = R.muat(K_REKOR) || {};
    var ket = { sendiri: "Main sendiri", komputer: "Lawan komputer", berdua: "Berdua di satu HP" };
    var lanjut = s ? '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + ket[s.mode] + ", " + I.LEVEL[s.level].nama +
      " · " + (s.mode === "sendiri" ? s.langkah + " langkah" : s.skor[0] + " lawan " + s.skor[1]) + '</span></button></div>' : "";
    var level = Object.keys(I.LEVEL).map(function (k) {
      var L = I.LEVEL[k];
      return '<button type="button" class="psg-level" role="radio" aria-checked="' + (pilih.level === k) + '" data-aksi="level" data-level="' + k + '"><b>' + L.nama + '</b><span>' + L.pasang * 2 + ' kartu</span></button>';
    }).join("");
    var r = rek[pilih.level];
    app.innerHTML = R.kepala("Pasangan Koi") +
      '<section class="gm-lobi">' + lanjut +
      '<h2 id="psg-hl">Pilih jumlah kartu</h2><div class="psg-levels" role="radiogroup" aria-labelledby="psg-hl">' + level + '</div>' +
      '<h2>Mau main dengan siapa?</h2><div class="gm-pilih">' +
      '<button type="button" class="btn" data-aksi="mulai" data-mode="sendiri"><b>Main sendiri</b><span>Makin sedikit langkah, makin banyak bintang.' + (r ? " Terbaikmu " + r.langkah + " langkah." : "") + '</span></button>' +
      '<label class="psg-centang"><input type="checkbox" id="psg-batas"' + (pilih.batas ? " checked" : "") + '><span>Pakai batas waktu saat main sendiri (' + jam(I.LEVEL[pilih.level].waktu) + ')</span></label>' +
      '<button type="button" class="btn" data-aksi="mulai" data-mode="komputer"><b>Lawan komputer</b><span>' + { mudah: "Komputer sering lupa letak kartu.", sedang: "Komputer kadang lupa.", sulit: "Komputer hampir tidak pernah lupa." }[pilih.level] + '</span></button>' +
      '<button type="button" class="btn ghost" data-aksi="mulai" data-mode="berdua"><b>Berdua di satu HP</b><span>Gantian. Yang cocok boleh buka lagi.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial("Pasangan Koi", caraMain()); }    siapkanGambar(sesi);
  }
  // gambar koi disiapkan satu per satu selagi pemain masih di lobi, supaya kartu langsung tampil saat dibagikan
  function siapkanGambar(tanda) {
    var antre = I.KOI.map(function (k) { return k.id; }).filter(function (id) { return !memo[id]; });
    (function satu() { if (tanda !== sesi || !antre.length) return; gambar(antre.shift()); setTimeout(satu, 60); })();
  }
  function mulai(mode) {
    var baru = function () { R.gerbang("pasangan").then(function (boleh) { if (!boleh) return; G = I.baru({ level: pilih.level, mode: mode, batas: mode === "sendiri" && pilih.batas }); pesan = ""; simpan(); bukaMain(true); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baru(); });
    else baru();
  }

  /* ---------- papan ---------- */
  function bukaMain(baru) {
    view = "main"; sesi++; sibuk = false; clearTimeout(hTutup);
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var L = I.LEVEL[G.level], kartu = "";
    for (var i = 0; i < G.kartu.length; i++) {
      kartu += '<button type="button" class="psg-kartu' + (baru ? " psg-masuk" : "") + '" data-i="' + i + '" style="--n:' + i + '"><span class="psg-dalam">' +
        '<span class="psg-muka psg-belakang"><img src="../../assets/koi/dua-koi.webp" alt="" width="88" height="88" decoding="async"></span>' +
        '<span class="psg-muka psg-depan"><img alt="" width="143" height="243"></span></span></button>';
    }
    app.innerHTML = R.kepala("Pasangan Koi", { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="psg-info"><p class="psg-status" id="psg-status"></p><p class="psg-angka" id="psg-angka"></p></div>' +
      '<section class="card gm-hasil" id="psg-hasil" hidden></section>' +
      '<div class="psg-papan" id="psg-papan" style="--kol:' + L.kol + ';--bar:' + L.bar + '">' + kartu + '</div>' +
      '<p class="psg-pesan small" id="psg-pesan"></p>' +
      '<div class="gm-alat" id="psg-alat">' +
      (G.mode === "berdua" ? "" : '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>') +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div>';
    els = [].slice.call(app.querySelectorAll(".psg-kartu"));
    elStatus = document.getElementById("psg-status"); elPesan = document.getElementById("psg-pesan"); elAngka = document.getElementById("psg-angka");
    R.catat("pasangan");
    var tanda = sesi, intip = baru ? L.intip : 0;
    if (intip) { // tingkat Mudah: semua kartu terlihat sebentar sebelum mulai
      sibuk = true; els.forEach(function (e, j) { tampil(j, true); e.setAttribute("aria-disabled", "true"); });
      var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = true;
      elStatus.textContent = "Hafalkan letaknya…"; elAngka.textContent = teksAngka(); R.umumkan("Hafalkan letak kartu.");
      tunggu(intip + (R.ringan() ? 0 : 500)).then(function () { if (tanda !== sesi) return; sibuk = false; segar(); status(); mulaiDetak(); });
    } else { segar(); status(); mulaiDetak(); if (G.mode === "komputer" && G.giliran === 1) giliranKomputer(); }
  }
  function tampil(i, buka) {
    var e = els[i], k = G.kartu[i];
    if (buka) { var im = e.querySelector(".psg-depan img"); if (!im.getAttribute("src")) im.src = gambar(k.id); e.querySelector(".psg-depan").style.background = ALAS[k.id]; }
    e.classList.toggle("psg-buka", !!buka);
  }
  function segar() {
    var giliranOrang = !(G.mode === "komputer" && G.giliran === 1);
    G.kartu.forEach(function (k, i) {
      var e = els[i];
      tampil(i, k.buka || k.ambil); e.classList.toggle("psg-ambil", k.ambil); e.classList.toggle("psg-p1", k.ambil && k.oleh === 1);
      var boleh = !k.ambil && !k.buka && !sibuk && !G.selesai && !G.habis && giliranOrang;
      e.setAttribute("aria-disabled", boleh ? "false" : "true");
      e.setAttribute("aria-label", "Kartu " + (i + 1) + ", " + (k.ambil ? NAMA[k.id] + ", sudah diambil" + (G.mode === "sendiri" ? "" : " " + nama(k.oleh)) : k.buka ? NAMA[k.id] + ", terbuka" : "tertutup"));
    });
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || G.selesai || G.habis || !giliranOrang || G.terbuka.length > 0;
  }
  function status(teks) {
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan; elAngka.textContent = teksAngka();
    elStatus.classList.toggle("psg-g1", G.mode !== "sendiri" && G.giliran === 1 && !G.selesai);
  }
  function mulaiDetak() {
    clearInterval(detak);
    detak = setInterval(function () {
      if (view !== "main" || !G || G.selesai || G.habis || document.hidden) return;
      G.detik++; elAngka.textContent = teksAngka();
      if (G.detik % 5 === 0) simpan();
      if (I.waktuHabis(G, G.detik)) { G.habis = true; clearTimeout(hTutup); selesai(); }
    }, 1000);
  }

  /* ---------- alur main ---------- */
  function tutupSalah() {
    clearTimeout(hTutup); if (!G || !G.kunci) return;
    var t = G.terbuka.slice(); I.tutup(G); sibuk = false; simpan();
    t.forEach(function (j) { els[j].classList.remove("psg-salah"); });
    segar(); status();
    if (G.mode !== "sendiri") R.umumkan(teksGiliran());
    if (G.mode === "komputer" && G.giliran === 1) giliranKomputer();
  }
  function buka(i, dariKomputer) {
    if (!G || G.selesai || G.habis) return;
    if (G.kunci && G.mode === "sendiri" && !G.kartu[i].buka) tutupSalah(); // tidak usah menunggu: ketuk kartu berikutnya langsung menutup yang salah
    if (sibuk && !dariKomputer) return;
    if (G.mode === "komputer" && G.giliran === 1 && !dariKomputer) return;
    var p = G.giliran, h = I.balik(G, i);
    if (h.hasil === "ditolak") return;
    clearTimeout(hPetunjuk); els.forEach(function (e) { e.classList.remove("psg-petunjuk"); });
    tampil(i, true); pesan = "";
    if (h.hasil === "satu") { R.Bunyi.tik(); simpan(); segar(); status(); R.umumkan(NAMA[G.kartu[i].id]); return; }
    if (h.hasil === "cocok") {
      R.Bunyi.taruh(G.kombo); R.Bunyi.bagus();
      [h.a, h.b].forEach(function (j) {
        els[j].classList.add("psg-kilau");
        if (R.ringan()) return; // riak air dua lapis dari tiap kartu yang cocok
        for (var n = 0; n < 2; n++) { var rk = R.el("span", "psg-riak"); rk.addEventListener("animationend", function () { this.remove(); }); els[j].appendChild(rk); }
      });
      if (window.Gerak && Gerak.gembira && !R.ringan()) Gerak.gembira(els[h.b], { n: 8, bintang: true, jarak: 40 });
      pesan = NAMA[G.kartu[i].id] + " cocok." + (G.kombo > 1 ? " " + G.kombo + " kali beruntun!" : "") + (G.mode !== "sendiri" && !G.selesai ? " " + (nama(p) === "Kamu" ? "Kamu buka" : nama(p) + " buka") + " lagi." : "");
      simpan(); segar(); status(); R.umumkan(pesan);
      if (G.selesai) { sibuk = true; var tanda = sesi; tunggu(jeda(700)).then(function () { if (tanda === sesi) selesai(); }); return; }
      if (dariKomputer) giliranKomputer();
      return;
    }
    // salah: dua kartu tetap terlihat sebentar, lalu ditutup
    R.Bunyi.salah(); sibuk = true;
    [h.a, h.b].forEach(function (j) { els[j].classList.add("psg-salah"); });
    pesan = NAMA[G.kartu[h.a].id] + " dan " + NAMA[G.kartu[h.b].id] + ". Belum cocok.";
    segar(); status(); R.umumkan(pesan);
    hTutup = setTimeout(tutupSalah, jeda(G.mode === "sendiri" ? 1100 : 1500));
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; segar(); status("Komputer memilih kartu…");
    tunggu(jeda(850)).then(function () {
      if (tanda !== sesi || !G || G.selesai) return;
      buka(I.pilihKomputer(G), true);
      if (G.terbuka.length !== 1) return; // kartu kedua sudah ditangani buka()
      return tunggu(jeda(750)).then(function () { if (tanda === sesi && G && G.terbuka.length === 1) buka(I.pilihKomputer(G), true); });
    });
  }
  function petunjuk() {
    if (sibuk || G.selesai || G.habis || G.terbuka.length) return;
    var p = I.petunjuk(G); if (!p.length) return;
    clearTimeout(hPetunjuk); p.forEach(function (j) { els[j].classList.add("psg-petunjuk"); });
    R.Bunyi.tik(); els[p[0]].focus({ preventScroll: true });
    pesan = G.mode === "sendiri" ? "Dua kartu bergaris putus-putus itu sepasang. Bintangmu berkurang satu, dan permainan ini tidak masuk Skor Juara." : "Dua kartu bergaris putus-putus itu sepasang. Permainan ini tidak masuk Skor Juara.";
    simpan(); status(); R.umumkan(pesan + " Kartu " + (p[0] + 1) + " dan kartu " + (p[1] + 1) + ".");
    hPetunjuk = setTimeout(function () { els.forEach(function (e) { e.classList.remove("psg-petunjuk"); }); }, 3200);
  }

  var BINTANG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg>';
  function selesai() {
    clearInterval(detak); sibuk = true;
    var kotak = document.getElementById("psg-hasil"), judul, skor, ket, menang = true;
    kotak.innerHTML = "";
    if (G.habis) {
      menang = false; judul = "Waktu habis"; skor = G.skor[0] + " dari " + I.LEVEL[G.level].pasang; ket = "Itu jumlah pasangan yang sudah ketemu. Kalau main lagi, kartunya dikocok ulang.";
    } else if (G.mode === "sendiri") {
      var b = I.bintang(G.level, G.langkah, G.petunjuk), rek = R.muat(K_REKOR) || {}, lama = rek[G.level], bantu = G.petunjuk > 0, rekor = !bantu && (!lama || G.langkah < lama.langkah);
      if (rekor) { rek[G.level] = { langkah: G.langkah, detik: G.detik, bintang: b }; R.simpan(K_REKOR, rek); }
      judul = "Semua pasangan ketemu"; skor = G.langkah + " langkah";
      ket = "Waktu " + jam(G.detik) + (G.komboMaks > 1 ? ", " + G.komboMaks + " kali beruntun" : "") + ". " + (bantu ? "Karena memakai Petunjuk, yang ini tidak masuk catatan terbaik." : rekor ? (lama ? "Terbaikmu yang baru." : "Ini catatan pertamamu.") : "Terbaikmu " + lama.langkah + " langkah.");
      var bt = R.el("p", "psg-bintang"); bt.setAttribute("role", "img"); bt.setAttribute("aria-label", b + " dari 3 bintang");
      bt.innerHTML = [0, 1, 2].map(function (n) { return '<i class="' + (n < b ? "psg-nyala" : "") + '" style="--n:' + n + '">' + BINTANG + '</i>'; }).join("");
      kotak.append(bt);
    } else {
      var w = I.pemenang(G); menang = !(G.mode === "komputer" && w === 1);
      judul = w === -1 ? "Seri" : G.mode === "komputer" ? (w === 0 ? "Kamu menang" : "Komputer menang") : "Pemain " + (w + 1) + " menang";
      skor = G.skor[0] + " : " + G.skor[1]; ket = w === -1 ? "Sama banyak pasangannya." : menang ? "Selisih " + Math.abs(G.skor[0] - G.skor[1]) + " pasang." : "Selisih " + (G.skor[1] - G.skor[0]) + " pasang. Coba sekali lagi?";
    }
    var elSkor = R.el("p", "gm-skor", skor);
    kotak.prepend(R.el("h2", "", judul)); kotak.append(elSkor, R.el("p", "small muted", ket));
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti pilihan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
    kotak.hidden = false; document.getElementById("psg-alat").hidden = true; pesan = ""; elPesan.textContent = ""; elStatus.hidden = true; elAngka.hidden = true;
    R.hapus(K_SIMPAN); segar();
    R.umumkan(judul + ". " + skor + ". " + ket);
    if (menang) R.rayakan(kotak); else R.hibur(kotak); if (!G.petunjuk && (G.mode === "sendiri" ? menang : G.mode === "komputer" && w === 0)) R.juara("pasangan", G.level, kotak);
    // skor berhitung naik (main sendiri), dilewati di mode ringan
    if (menang && G.mode === "sendiri" && !R.ringan() && G.langkah > 3) {
      var akhir = G.langkah, t0 = performance.now();
      (function naik(t) { var u = Math.min(1, (t - t0) / 700); elSkor.textContent = Math.round(akhir * (1 - Math.pow(1 - u, 3))) + " langkah"; if (u < 1) requestAnimationFrame(naik); })(t0);
    }
    lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
  }

  /* ---------- tutorial 3 langkah (gambar tetap dari kode) ---------- */
  function mini(isi) { return '<svg viewBox="0 0 320 180" role="img" aria-hidden="true">' + isi + '</svg>'; }
  var kartuT = function (x, id, pilih) { return '<g transform="translate(' + x + ' 12)"><rect class="tk' + (pilih ? " tke" : "") + '" width="94" height="156" rx="12" style="fill:' + (id ? ALAS[id] : "var(--hijau-gelap)") + '"/>' + (id ? '<image href="' + gambar(id) + '" x="5" y="6" width="84" height="144"/>' : '<rect class="tc" x="6" y="6" width="82" height="144" rx="8"/><image href="../../assets/koi/dua-koi.webp" x="14" y="45" width="66" height="66"/>') + "</g>"; };
  // jejak kaki kucing = langkah, naik turun bergantian seperti orang berjalan
  var jejak = function (n, y) { var h = ""; for (var i = 0; i < n; i++) h += '<g class="tj" transform="translate(' + (24 + i * 17) + " " + (y + (i % 2 ? 9 : -9)) + ') rotate(90)"><ellipse cy="3" rx="5" ry="4"/><circle cx="-5" cy="-3" r="2"/><circle cy="-5" r="2"/><circle cx="5" cy="-3" r="2"/></g>'; return h; };
  var bintang = function (n, y) { var h = ""; for (var i = 0; i < 3; i++) h += '<path class="tb' + (i < n ? "" : " tb0") + '" transform="translate(' + (198 + i * 37) + " " + (y - 18) + ') scale(1.5)" d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/>'; return h; };
  function caraMain() { return [
    { judul: "Buka dua kartu", teks: "Ketuk dua kartu, ingat koi di baliknya.",
      gambar: mini(kartuT(9, "kohaku") + kartuT(113) + kartuT(217, "asagi")) },
    { judul: "Sama? Pasangan itu milikmu", teks: "Koi yang sama diambil, yang beda ditutup lagi.",
      gambar: mini(kartuT(9, "kohaku", true) + kartuT(113, "kohaku", true) + kartuT(217)) },
    { judul: "Sedikit langkah, banyak bintang", teks: "Makin sedikit langkah, makin banyak bintang.", rinci: ["Lawan komputer atau teman, yang paling banyak pasangannya menang."],
      gambar: mini(jejak(4, 52) + bintang(3, 52) + jejak(10, 130) + bintang(1, 130)) }
  ]; }

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var k = e.target.closest(".psg-kartu"); if (k && view === "main") { buka(+k.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "level") { pilih.level = b.dataset.level; R.simpan(K_PILIH, pilih); R.Bunyi.tik(); lobi(); var f = app.querySelector('.psg-level[aria-checked="true"]'); if (f) f.focus(); }
    else if (a === "mulai") mulai(b.dataset.mode);
    else if (a === "lanjut") { var s = muatSimpan(); if (s) { G = s; pesan = ""; bukaMain(false); } else lobi(); }
    else if (a === "cara") R.tutorial("Pasangan Koi", caraMain());
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Kartu dikocok lagi.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("pasangan").then(function (boleh) { if (!boleh) return; lagi(); }); });
    else if (a === "lagi") R.gerbang("pasangan").then(function (boleh) { if (!boleh) return; lagi(); });
    else if (a === "lobi") history.back();
  });
  function lagi() { var m = G.mode, lv = G.level, bt = G.batas; R.hapus(K_SIMPAN); G = I.baru({ level: lv, mode: m, batas: bt }); pesan = ""; simpan(); bukaMain(true); }
  app.addEventListener("change", function (e) { if (e.target.id === "psg-batas") { pilih.batas = e.target.checked; R.simpan(K_PILIH, pilih); } });
  // panah kiri/kanan di pilihan jumlah kartu (pola radiogroup)
  app.addEventListener("keydown", function (e) {
    var r = e.target.closest && e.target.closest(".psg-level"); if (!r || !/^Arrow/.test(e.key)) return;
    var semua = [].slice.call(app.querySelectorAll(".psg-level")), n = semua.indexOf(r) + (/Right|Down/.test(e.key) ? 1 : -1);
    e.preventDefault(); semua[(n + semua.length) % semua.length].click();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") { simpan(); lobi(); } });
  window.addEventListener("pagehide", simpan);
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
