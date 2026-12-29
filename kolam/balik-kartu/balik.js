/* Balik Kartu Koi: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (BalikInti), rangka bersama di ../game-bersama/rangka.js.
   Kartu = keping bundar dua muka (merah bercap bunga, emas berlubang seperti koin). Balik TANPA preserve-3d:
   wadah dipipihkan lalu dibuka lagi, muka ditukar lewat opacity tepat di tengah putaran, menjalar dari kartu yang ditaruh. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.BalikInti, app = document.getElementById("app");
  var JUDUL = "Balik Kartu Koi";
  var K_SIMPAN = "bk-simpan", K_REKOR = "bk-rekor", K_TUTOR = "bk-tutor", K_ATUR = "bk-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang" }, WARNA = ["", "merah", "emas"];
  var G = null;             // { mode: "komputer"|"berdua", level, s }  — lawan komputer: kamu = merah (pemain 1, jalan duluan)
  var view = "lobi", sibuk = false, sesi = 0, pesan = "";
  var elS = [], elStatus, elPesan, elPemain, hPetunjuk = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // Dua muka kartu, bercap koi merek (gambar asli dari assets/koi). Merah = krem bercincin merah + koi gelap; emas = hijau bercincin emas + koi terang:
  // beda warna alas, cincin, dan ikan, jadi tetap terbedakan tanpa mengandalkan satu warna.
  var ALAS = '<circle class="kp-bayang" cx="20" cy="22" r="17"/><circle class="kp-alas kp-', KOI = '" cx="20" cy="19" r="15.1"/><image href="../../assets/koi/logo-koi-', KOTAK = '.webp" x="5.5" y="9" width="29" height="20"/>';
  // Set Polos (bawaan): bunga lima kelopak lawan lubang persegi. Dua bentuk digambar sekaligus; balik.css memperlihatkan satu saja.
  var POLOS = ['', '<g class="kp-s-polos"><circle class="kp-cl" cx="20" cy="19" r="12"/><g class="kp-bunga"><circle cx="20" cy="13.4" r="3.6"/><circle cx="25.3" cy="17.3" r="3.6"/><circle cx="23.3" cy="23.5" r="3.6"/><circle cx="16.7" cy="23.5" r="3.6"/><circle cx="14.7" cy="17.3" r="3.6"/></g><circle class="kp-inti" cx="20" cy="19" r="2.6"/></g>',
    '<g class="kp-s-polos"><circle class="kp-cl" cx="20" cy="19" r="12"/><rect class="kp-lubang" x="14.5" y="13.5" width="11" height="11" rx="1.5"/></g>'];
  var ISI = ['', ALAS + 'merah" cx="20" cy="19" r="17"/>' + POLOS[1] + '<g class="kp-s-koi"><circle class="kp-cincin kp-c1' + KOI + 'gelap' + KOTAK + '</g>', ALAS + 'emas" cx="20" cy="19" r="17"/>' + POLOS[2] + '<g class="kp-s-koi"><circle class="kp-cincin kp-c2' + KOI + 'terang' + KOTAK + '</g>'];
  /* Set kartu: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). Warna dan bentuk tiap set di CSS (.bk-b-<id>). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Kartu mengganti bentuk dan warnanya. Efek gerak membuat langkah lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".bk-bingkai",
    grup: [{ kunci: "bk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena },
      { kunci: "bk-bidak", awalan: "bk-b-", sebutan: "Kartu", daftar: [
    { id: "polos", nama: "Polos", tingkat: "Bawaan", butuh: 0, efek: "Kartu merah berbunga dan kartu emas berlubang persegi." },
    { id: "koi", nama: "Koi", tingkat: "Bagus", butuh: 3, efek: "Kartu bercap koi merah dan koi emas." },
    { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Kartu koi berlapis gading dan pernis hitam, bercincin emas." }
  ],
    contoh: function () { return muka(1, "") + muka(2, ""); } }],
    efek: { kunci: "bk-efek", daftar: KOS.EFEK } });
  function muka(w, kelas) { return '<svg class="' + kelas + '" viewBox="0 0 40 40" aria-hidden="true">' + ISI[w] + '</svg>'; }
  function keping(w) { return '<span class="bk-keping bk-w' + w + '">' + muka(1, "bk-muka bk-m1") + muka(2, "bk-muka bk-m2") + '</span>'; }

  /* ---------- teks ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { tunjuk: a.tunjuk !== false }; }
  function nama(p) { return G.mode === "komputer" ? (p === 1 ? "Kamu" : "Komputer") : p === 1 ? "Merah" : "Emas"; }
  function giliranku() { return !G.s.selesai && (G.mode === "berdua" || G.s.giliran === 1); }
  function tempat(i) { return "Baris " + ((i >> 3) + 1) + ", kolom " + ((i & 7) + 1); }
  function teksGiliran() {
    if (G.s.selesai) return "Permainan selesai";
    if (G.mode === "berdua") return "Giliran " + WARNA[G.s.giliran] + ". Taruh satu kartu.";
    return G.s.giliran === 1 ? "Giliranmu. Taruh satu kartu merah." : "Komputer memilih tempat…";
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, langkah: G.s.langkah }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1 || (d.mode !== "komputer" && d.mode !== "berdua")) return null;
    var s = I.dariLangkah(d.langkah); // daftar langkah rusak atau diubah: null
    if (!s || s.selesai) return null;
    return { mode: d.mode, level: LEVEL[d.level] ? d.level : "sedang", s: s };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "", k;
    if (d) { k = I.skor(d.s); lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (d.mode === "komputer" ? "Lawan komputer, " + LEVEL[d.level] : "Berdua di satu HP") + " · " + k[1] + " lawan " + k[2] + "</span></button></div>"; }
    var KET = { mudah: "Komputer menaruh kartu sesukanya. Cocok untuk belajar.", sedang: "Komputer mengincar sudut dan menyempitkan langkahmu." };
    var lawan = Object.keys(LEVEL).map(function (t) {
      var r = rek[t];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + t + '"><b>' + LEVEL[t] + '</b><span>' + KET[t] + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + lawan + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Merah jalan duluan, lalu gantian.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulai(mode, level) {
    var jalan = function () { R.gerbang("balik-kartu").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", s: I.baru() }; pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var isi = "", i;
    for (i = 0; i < 64; i++) isi += '<button type="button" class="bk-sel" data-i="' + i + '"></button>';
    var chip = function (p) { return '<li data-p="' + p + '">' + muka(p, "bk-ikon") + '<b></b><span class="bk-skor">0</span></li>'; };
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="bk-meja">' +
      '<p class="bk-status" id="bk-status"></p>' +
      '<section class="card gm-hasil" id="bk-hasil" hidden></section>' +
      '<div class="bk-bingkai"><div class="bk-papan" id="bk-papan" role="group" aria-label="Papan 8 kali 8">' + isi + '</div></div>' +
      '<div class="bk-sisi">' +
      '<ul class="bk-pemain" id="bk-pemain" aria-label="Pemain dan jumlah kartu">' + chip(1) + chip(2) + '</ul>' +
      '<p class="bk-pesan small" id="bk-pesan"></p>' +
      '<div class="gm-alat" id="bk-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>' +
      '<button type="button" class="btn ghost sm bk-saklar" data-aksi="tunjuk" role="switch" aria-checked="' + atur().tunjuk + '">Tunjukkan langkah</button></div></div></div>';
    elS = [].slice.call(app.querySelectorAll(".bk-sel"));
    elStatus = document.getElementById("bk-status"); elPesan = document.getElementById("bk-pesan"); elPemain = document.getElementById("bk-pemain");
    elPemain.querySelectorAll("li").forEach(function (li) { li.querySelector("b").textContent = nama(+li.dataset.p); });
    segarSemua(); R.catat("balik-kartu");
    if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
  }
  // Samakan papan di layar dengan keadaan permainan (tanpa animasi): isi sel, titik langkah sah, tanda langkah terakhir.
  function segarSemua() {
    var boleh = giliranku() && !sibuk, L = boleh ? I.sah(G.s) : [], tunjuk = atur().tunjuk, akhir = G.s.langkah.length ? G.s.langkah[G.s.langkah.length - 1] : -1;
    elS.forEach(function (el, i) {
      var w = G.s.papan[i], bisa = L.indexOf(i) >= 0;
      if (+(el.dataset.w || 0) !== w) { el.dataset.w = w; el.innerHTML = w ? keping(w) : ""; }
      else if (w) el.firstChild.className = "bk-keping bk-w" + w;
      el.className = "bk-sel" + (bisa && tunjuk ? " bk-bisa" : "") + (i === akhir ? " bk-akhir" : "");
      el.setAttribute("aria-label", tempat(i) + (w ? ", kartu " + WARNA[w] : bisa ? ", kosong, bisa diisi" : ", kosong"));
      el.setAttribute("aria-disabled", bisa ? "false" : "true");
    });
    status();
  }
  function kunci() { elS.forEach(function (el) { el.classList.remove("bk-bisa", "bk-petunjuk"); el.setAttribute("aria-disabled", "true"); }); }
  function status(teks) {
    var k = I.skor(G.s);
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elPemain.querySelectorAll("li").forEach(function (li) {
      var p = +li.dataset.p, aktif = !G.s.selesai && p === G.s.giliran, sk = li.querySelector(".bk-skor");
      li.classList.toggle("bk-aktif", aktif); if (aktif) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
      if (sk.textContent !== String(k[p])) {
        sk.textContent = k[p];
        if (!R.ringan() && !diam() && sk.animate) sk.animate([{ transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
      }
      sk.setAttribute("aria-label", k[p] + " kartu");
    });
    var u = app.querySelector('[data-aksi="urung"]');
    if (u) u.disabled = sibuk || !G.s.langkah.length || (G.mode === "komputer" && (G.s.giliran !== 1 || G.s.oleh.indexOf(1) < 0));
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || !giliranku();
  }

  /* ---------- alur main ---------- */
  function ketuk(i) {
    if (sibuk || !G || !giliranku()) return;
    if (!I.balikan(G.s, i).length) { R.Bunyi.salah(); if (!G.s.papan[i] && window.Gerak && Gerak.goyang && !R.ringan()) Gerak.goyang(elS[i]); return; }
    taruh(i);
  }
  function taruh(i) {
    var h = I.taruh(G.s, i), gerak = !diam() && !R.ringan(), tanda = sesi, lama = 0;
    if (!h.ok) return;
    clearTimeout(hPetunjuk); simpan(); sibuk = true; kunci();
    elS.forEach(function (el) { el.classList.remove("bk-akhir"); });
    var el = elS[i]; el.dataset.w = h.pemain; el.innerHTML = keping(h.pemain); el.classList.add("bk-akhir");
    if (gerak) el.firstChild.classList.add("bk-jatuh");
    R.Bunyi.taruh(G.s.langkah.length);
    // yang terjepit dibalik berurutan, menjalar dari kartu yang baru ditaruh
    h.balik.forEach(function (x) {
      var k = elS[x].firstChild, jarak = Math.max(Math.abs((x >> 3) - (i >> 3)), Math.abs((x & 7) - (i & 7))), jeda = 140 + (jarak - 1) * 85;
      elS[x].dataset.w = h.pemain;
      if (!gerak) { k.className = "bk-keping bk-w" + h.pemain; return; }
      k.className = "bk-keping bk-w" + (3 - h.pemain); void k.offsetWidth; // mulai ulang animasi bila kartu ini baru saja dibalik
      k.style.setProperty("--d", jeda + "ms"); k.className = "bk-keping bk-w" + h.pemain + " bk-balik";
      lama = Math.max(lama, jeda + 440);
      setTimeout(function () { if (tanda === sesi) R.Bunyi.taruh(jarak + 3); }, jeda + 200);
    });
    pesan = h.lewat ? nama(3 - h.pemain) + " tidak punya langkah, giliran dilewati." : "";
    tunggu(gerak ? lama + 80 : 60).then(function () {
      if (tanda !== sesi || !G) return;
      sibuk = false;
      if (h.selesai) return selesai();
      segarSemua();
      if (h.balik.length > 3) R.Bunyi.bagus();
      R.umumkan(nama(h.pemain) + " menaruh di " + tempat(i).toLowerCase() + ", membalik " + h.balik.length + " kartu. " + pesan + " " + teksGiliran());
      if (G.mode === "komputer" && G.s.giliran === 2) giliranKomputer();
    });
  }
  // Komputer bisa jalan berturut-turut (kalau giliranmu dilewati); tiap langkah diberi jeda supaya bisa diikuti mata.
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; kunci(); status();
    tunggu(R.ringan() ? 280 : 620).then(function () {
      if (tanda !== sesi || !G) return;
      sibuk = false; taruh(I.langkahKomputer(G.s, G.level));
    });
  }
  function petunjuk() {
    if (sibuk || !giliranku()) return;
    var i = I.langkahKomputer(G.s, "sedang"); if (i < 0) return;
    clearTimeout(hPetunjuk); elS.forEach(function (e) { e.classList.remove("bk-petunjuk"); });
    elS[i].classList.add("bk-petunjuk"); R.Bunyi.tik(); elS[i].focus({ preventScroll: true });
    R.umumkan("Coba " + tempat(i).toLowerCase() + ".");
    hPetunjuk = setTimeout(function () { elS.forEach(function (e) { e.classList.remove("bk-petunjuk"); }); }, 3200);
  }
  function urung() {
    if (sibuk) return;
    var s = I.urungkan(G.s, G.mode === "komputer" ? 1 : 0); if (!s) return;
    G.s = s; pesan = G.mode === "komputer" ? "Kartu terakhirmu diambil lagi." : "Kartu terakhir diambil lagi.";
    simpan(); segarSemua(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai() {
    var kotak = document.getElementById("bk-hasil"), w = I.pemenang(G.s), k = I.skor(G.s), a = k[1], b = k[2], tanda = sesi;
    var manusia = G.mode === "berdua" || w === 1;
    var judul = !w ? "Seri" : nama(w) + " menang";
    var ket = !w ? "Kartunya sama banyak." : G.mode === "komputer" && !manusia ? "Selisih " + (b - a) + " kartu. Coba sekali lagi?" : "Selisih " + Math.abs(a - b) + " kartu.";
    R.hapus(K_SIMPAN); sibuk = true; segarSemua(); kunci();
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 1) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    document.getElementById("bk-alat").hidden = true; pesan = ""; status(a + b === 64 ? "Papan penuh" : "Tidak ada langkah lagi");
    tunggu(diam() ? 0 : R.ringan() ? 250 : 600).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor", a + " : " + b), R.el("p", "small muted", ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false; elStatus.hidden = true;
      R.umumkan(judul + ". " + a + " lawan " + b + ".");
      if (!w) R.hibur(kotak, true); else if (manusia) R.rayakan(kotak); else R.hibur(kotak); if (w && manusia && G.mode === "komputer") R.juara("balik-kartu", G.level, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // 3 baris x 5 petak, kejadiannya di baris tengah; isi = warna tiap petak (0 kosong), sorot = petak yang ditandai
  function mini(isi, sorot) {
    var s = '<rect class="tu-air" x="18" y="2" width="284" height="176" rx="8"/>';
    isi.forEach(function (w, c) {
      var x = 24 + c * 56;
      s += '<rect class="tu-petak" x="' + x + '" y="8" width="48" height="52" rx="5"/><rect class="tu-petak" x="' + x + '" y="120" width="48" height="52" rx="5"/><rect class="tu-petak' + (c === sorot ? " tu-sorot" : "") + '" x="' + x + '" y="64" width="48" height="52" rx="5"/>';
      if (w) s += '<g transform="translate(' + (x + 2) + ' 69) scale(1.1)">' + ISI[w] + '</g>';
    });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  // pojok kanan bawah papan: kartu di sudut dijaga kucing
  function sudut() {
    var s = '<rect class="tu-air" x="-10" y="-10" width="204" height="184" rx="8"/>';
    [2, 1, 2, 1, 2, 2, 2, 1, 1].forEach(function (w, i) {
      var x = 20 + i % 3 * 56, y = 2 + (i / 3 | 0) * 56;
      s += '<rect class="tu-petak' + (i === 8 ? " tu-sorot" : "") + '" x="' + x + '" y="' + y + '" width="50" height="50" rx="5"/><g transform="translate(' + (x + 3) + " " + (y + 4) + ') scale(1.1)">' + ISI[w] + "</g>";
    });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '<image href="../../assets/adegan/kucing-duduk.svg" x="186" y="34" width="132" height="146"/></svg>';
  }
  var TUTOR = [
    { judul: "Jepit kartu lawan", teks: "Taruh kartumu di petak bertitik supaya lawan terjepit.", rinci: ["Boleh mendatar, tegak, atau serong.", "Petak yang bisa diisi diberi titik."],
      gambar: mini([1, 2, 2, 0, 0], 3) },
    { judul: "Yang terjepit dibalik", teks: "Kartu yang terjepit berbalik jadi warnamu.", rinci: ["Sekali taruh bisa membalik ke beberapa arah."],
      gambar: mini([1, 1, 1, 1, 0], 3) },
    { judul: "Kartu terbanyak menang", teks: "Rebut sudut dulu, kartu di sana tidak bisa dibalik.", rinci: ["Kalau tidak ada langkah, giliran dilewati.", "Permainan selesai saat papan penuh atau tidak ada yang bisa jalan."],
      gambar: sudut() }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var sel = e.target.closest(".bk-sel"); if (sel) { ketuk(+sel.dataset.i); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") { if (LEVEL[b.dataset.level]) mulai("komputer", b.dataset.level); }
    else if (a === "berdua") mulai("berdua");
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "tunjuk") { var t = !atur().tunjuk; R.simpan(K_ATUR, { tunjuk: t }); b.setAttribute("aria-checked", t); R.Bunyi.tik(); if (!sibuk) segarSemua(); }
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Semua kartu diambil lagi.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("balik-kartu").then(function (boleh) { if (!boleh) return; G = { mode: G.mode, level: G.level, s: I.baru() }; pesan = ""; simpan(); bukaMain(); }); });
    else if (a === "lagi") R.gerbang("balik-kartu").then(function (boleh) { if (!boleh) return; G = { mode: G.mode, level: G.level, s: I.baru() }; pesan = ""; simpan(); bukaMain(); });
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
