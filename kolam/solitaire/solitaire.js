/* Solitaire Kopitiam: tampilan dan alur main. Aturan ada di inti.js (SolInti), rangka bersama di ../game-bersama/rangka.js.
   Meja = satu lapis: 52 kartu (tombol) digeser dengan translate dalam persen ukuran kartu sendiri, jadi HP diputar tidak perlu dihitung ulang.
   Tanpa seret: ketuk kartu = pindah sendiri (fondasi dulu, lalu lajur). Lebih dari satu lajur yang cocok: lajurnya menyala, ketuk salah satu. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.SolInti, app = document.getElementById("app");
  /* Arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var GSK = window.GameSetKartu, KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Set kartu mengganti gambar kartunya, sama di Cangkulan, Jendral, dan Solitaire. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".sl-bingkai",
    grup: [{ kunci: "sl-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }, GSK.GRUP], efek: { kunci: "sl-efek", daftar: KOS.EFEK } });
  var JUDUL = "Solitaire Kopitiam", BUANG = I.BUANG, FONDASI = I.FONDASI, SISA = 12;
  var K_SIMPAN = "sl-simpan", K_REKOR = "sl-rekor", K_TUTOR = "sl-tutor";
  var HURUF = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  var NILAI = ["As", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Ratu", "Raja"], JENIS = ["sekop", "hati", "keriting", "wajik"];
  var HIAS = { 10: "cangkir", 11: "teko", 12: "lampion" };
  var KOLOM = 110, BARIS = 115, GESER_TUTUP = 12, GESER_BUKA = 31; // persen lebar / tinggi kartu
  var G = null;             // { s, detik }
  var view = "lobi", sibuk = false, sesi = 0, pesan = "", pilih = null, hPetunjuk = 0, hZ = 0;
  var elK = [], elSlot = {}, tempat = [], elMeja, elPesan, elLangkah, elWaktu;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var namaKartu = function (c) { return NILAI[I.nilai(c)] + " " + JENIS[I.jenis(c)]; };
  function jam(d) { var m = Math.floor(d / 60), s = d % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }

  /* ---------- gambar: lambang jenis + hiasan J/Q/K (cangkir, teko, lampion), semua buatan sendiri ---------- */
  var LAMBANG = '<svg class="sl-lambang" width="0" height="0" aria-hidden="true" focusable="false">' +
    '<symbol id="sl-j0" viewBox="0 0 24 24"><path d="M12 2C9 7 3 10 3 15a4.5 4.5 0 0 0 8 2.6c-.2 2-.9 3.4-2 4.4h6c-1.1-1-1.8-2.4-2-4.4A4.5 4.5 0 0 0 21 15c0-5-6-8-9-13z"/></symbol>' +
    '<symbol id="sl-j1" viewBox="0 0 24 24"><path d="M12 21.5C6 16.5 2 12.6 2 8.4a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4.200-4 8.100-10 13.100z"/></symbol>' +
    '<symbol id="sl-j2" viewBox="0 0 24 24"><circle cx="12" cy="6.800" r="4.800"/><circle cx="6.300" cy="14" r="4.800"/><circle cx="17.700" cy="14" r="4.800"/><path d="M12 10c0 6-.8 9-3 12h6c-2.200-3-3-6-3-12z"/></symbol>' +
    '<symbol id="sl-j3" viewBox="0 0 24 24"><path d="M12 1.500L20.500 12 12 22.500 3.500 12z"/></symbol>' +
    '<symbol id="sl-cangkir" viewBox="0 0 24 24"><path d="M3.500 10h13.500v3.500a6.750 6.750 0 0 1-13.500 0z"/><path d="M17 11.500h1.300a2.400 2.400 0 0 1 0 4.800H16M2.500 22h15.500M8 3c-1.200 1.600 1.200 2.600 0 4.400M12.500 3c-1.200 1.600 1.200 2.600 0 4.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></symbol>' +
    '<symbol id="sl-teko" viewBox="0 0 24 24"><path d="M6.500 9.500h9.500c3 2.500 3 8-.5 10.500h-8.500c-3.500-2.500-3.500-8-.5-10.500z"/><circle cx="11.200" cy="5.200" r="1.600"/><path d="M7.500 9.200a3.800 2.600 0 0 1 7.400 0M17.600 13l4-3.600v3.200M5 12H3.800a2.300 2.300 0 0 0 0 4.600h1.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="sl-lampion" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3M10 20.500v2M14 20.500v2" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path d="M12 5.500v13M8.500 6.500c-1.500 3.500-1.500 7.500 0 11M15.500 6.500c1.500 3.500 1.500 7.500 0 11" fill="none" stroke="#FFFDF7" stroke-width="1.100" stroke-linecap="round" opacity=".75"/></symbol>' +
    '<symbol id="sl-putar" viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.300-5.200M17.500 2.500v4.800h-4.800" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/></symbol></svg>';
  document.body.insertAdjacentHTML("beforeend", LAMBANG);
  var pakai = function (id, kelas) { return '<svg class="' + kelas + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#' + id + '"/></svg>'; };

  /* ---------- simpan ---------- */
  function simpan() { if (G && !G.s.selesai) R.simpan(K_SIMPAN, { v: 1, benih: G.s.benih, buka: G.s.buka, langkah: G.s.langkah, detik: G.detik }); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN);
    if (!d || d.v !== 1) return null;
    var s = I.dariLangkah(d.benih, d.buka, d.langkah); // benih, pilihan, atau langkah rusak / diubah: null
    if (!s || s.selesai) return null;
    return { s: s, detik: Number.isInteger(d.detik) && d.detik >= 0 && d.detik < 360000 ? d.detik : 0 };
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null; pilih = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>Buka ' + d.s.buka + " kartu · " + d.s.langkah.length + " langkah · " + jam(d.detik) + "</span></button></div>";
    var KET = { 1: "Kartu sisa dibuka satu-satu. Paling santai.", 3: "Kartu sisa dibuka tiga-tiga. Lebih menantang." };
    var pilihan = I.CONFIG.buka.map(function (b) {
      var r = rek[b], catatan = r && r.menang > 0 ? " Menang " + (+r.menang) + " kali, terbaik " + (+r.langkah) + " langkah." : "";
      return '<button type="button" class="btn' + (b === 1 ? "" : " ghost") + '" data-aksi="mulai" data-buka="' + b + '"><b>Buka ' + b + " kartu</b><span>" + KET[b] + catatan + "</span></button>";
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Mulai main</h2><div class="gm-pilih">' + pilihan + "</div>" +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main sendiri, gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mainBaru(benih, buka, sama) { (sama ? Promise.resolve(true) : R.gerbang("solitaire")).then(function (boleh) { if (!boleh) return; G = { s: I.baru(benih, buka), detik: 0 }; pesan = ""; simpan(); bukaMain(); }); }
  function mulai(buka) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mainBaru(benihBaru(), buka); });
    else mainBaru(benihBaru(), buka);
  }

  /* ---------- meja ---------- */
  var geser = function (x, y) { return "translate(" + x + "%," + y + "%)"; };
  function htmlKartu(c) {
    var j = I.jenis(c), n = I.nilai(c);
    return '<button type="button" class="sl-kartu sl-tutup ' + (I.merah(c) ? "sl-h" : "sl-m") + (n > 9 ? " sl-wajah" : "") + '" data-c="' + c + '"><span class="sl-dalam">' +
      '<span class="sl-muka">' + (n > 9 ? GSK.wajah(n - 10, I.merah(c)) : "") + '<span class="sl-sudut"><b>' + HURUF[n] + "</b>" + pakai("sl-j" + j, "sl-j") + "</span>" + pakai(HIAS[n] ? "sl-" + HIAS[n] : "sl-j" + j, "sl-tengah") + "</span>" +
      '<span class="sl-punggung"></span></span></button>';
  }
  function bukaMain() {
    view = "main"; sesi++; sibuk = false; pilih = null;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var isi = '<button type="button" class="sl-slot" data-slot="' + SISA + '" aria-label="Putar ulang tumpukan sisa">' + pakai("sl-putar", "") + "</button>" +
      '<span class="sl-slot sl-slot-buang" style="transform:' + geser(KOLOM, 0) + '"></span>', i;
    for (i = 0; i < 4; i++) isi += '<button type="button" class="sl-slot" data-slot="' + (FONDASI + i) + '" style="transform:' + geser((3 + i) * KOLOM, 0) + '" aria-label="Tempat ' + JENIS[i] + ', kosong">' + pakai("sl-j" + i, "") + "</button>";
    for (i = 0; i < 7; i++) isi += '<button type="button" class="sl-slot" data-slot="' + i + '" style="transform:' + geser(i * KOLOM, BARIS) + '" aria-label="Lajur ' + (i + 1) + ', kosong"></button>';
    for (i = 0; i < 52; i++) isi += htmlKartu(i);
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="sl-mainan">' +
      '<p class="sl-bilah"><span>Langkah <b id="sl-langkah">0</b></span><span>Waktu <b id="sl-waktu">00:00</b></span></p>' +
      '<section class="card gm-hasil" id="sl-hasil" hidden></section>' +
      '<div class="sl-bingkai"><div class="sl-meja" id="sl-meja" role="group" aria-label="Meja kartu">' + isi + "</div></div>" +
      '<div class="sl-sisi"><p class="sl-pesan small" id="sl-pesan"></p>' +
      '<div class="gm-alat" id="sl-alat">' +
      '<button type="button" class="btn gold sm" data-aksi="otomatis" hidden>Selesaikan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="baru">Baru</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div></div></div>';
    elMeja = document.getElementById("sl-meja"); elPesan = document.getElementById("sl-pesan");
    elLangkah = document.getElementById("sl-langkah"); elWaktu = document.getElementById("sl-waktu");
    elK = []; elSlot = {}; tempat = [];
    elMeja.querySelectorAll(".sl-kartu").forEach(function (e) { elK[+e.dataset.c] = e; });
    elMeja.querySelectorAll("[data-slot]").forEach(function (e) { elSlot[+e.dataset.slot] = e; });
    segar(); R.catat("solitaire");
  }
  // Tata semua kartu ke tempatnya. Kartu yang berganti tumpukan diangkat ke lapis atas selama meluncur.
  function tata() {
    var s = G.s, lama = tempat, gerak = !diam() && !R.ringan() && lama.length, zona = parseFloat(getComputedStyle(elMeja).getPropertyValue("--zona")) || 5;
    tempat = [];
    function taruh(c, t, i, x, y, tutup, aktif, label) {
      var el = elK[c], dulu = lama[c], tadiTutup = el.classList.contains("sl-tutup");
      el.style.transform = geser(x, y); el._z = i + 1;
      el.style.zIndex = dulu && dulu.t !== t ? 300 + i : i + 1;
      el.classList.remove("sl-balik", "sl-balik-t", "sl-mendarat");
      if (tadiTutup !== tutup) {
        el.classList.toggle("sl-tutup", tutup);
        if (gerak) { void el.offsetWidth; el.classList.add(tutup ? "sl-balik-t" : "sl-balik"); }
      }
      el.tabIndex = aktif ? 0 : -1;
      if (aktif) el.removeAttribute("aria-hidden"); else el.setAttribute("aria-hidden", "true");
      el.setAttribute("aria-label", label); tempat[c] = { t: t, i: i };
    }
    var n = s.sisa.length, i, f, l, y, nb, langkahBuka;
    s.sisa.forEach(function (c, k) { taruh(c, SISA, k, 0, 0, true, k === n - 1, "Tumpukan sisa, " + n + " kartu. Ketuk untuk membuka kartu."); });
    n = s.buang.length; var kipas = s.buka === 3 ? Math.min(3, n) : 1;
    s.buang.forEach(function (c, k) { taruh(c, BUANG, k, KOLOM + Math.max(0, k - (n - kipas)) * 50, 0, false, k === n - 1, namaKartu(c) + ", kartu terbuka dari sisa"); });
    elK.forEach(function (e, c) { e.classList.toggle("sl-kipas", !!tempat[c] && s.buka === 3 && tempat[c].t === BUANG && tempat[c].i < n - 1); });
    for (f = 0; f < 4; f++) for (i = 0; i < s.fondasi[f]; i++) taruh(f * 13 + i, FONDASI + f, i, (3 + f) * KOLOM, 0, false, i === s.fondasi[f] - 1, namaKartu(f * 13 + i) + ", sudah naik");
    // kartu yang baru sampai di rumahnya mendarat dengan cincin emas
    if (gerak) for (f = 0; f < 4; f++) { i = f * 13 + s.fondasi[f] - 1; if (s.fondasi[f] && lama[i] && lama[i].t < FONDASI) elK[i].classList.add("sl-mendarat"); }
    for (i = 0; i < 7; i++) {
      l = s.lajur[i]; nb = l.length - s.tutup[i]; y = BARIS;
      // lajur panjang: geseran kartu terbuka menyusut supaya tetap muat di meja
      langkahBuka = nb > 1 ? Math.min(GESER_BUKA, (zona * 100 - 100 - s.tutup[i] * GESER_TUTUP) / (nb - 1)) : GESER_BUKA;
      for (f = 0; f < l.length; f++) {
        var tutup = f < s.tutup[i];
        taruh(l[f], i, f, i * KOLOM, y, tutup, !tutup, tutup ? "Kartu tertutup" : namaKartu(l[f]) + ", lajur " + (i + 1) + (f === l.length - 1 ? "" : ", membawa " + (l.length - f - 1) + " kartu di atasnya"));
        y += tutup ? GESER_TUTUP : langkahBuka;
      }
      elSlot[i].tabIndex = l.length ? -1 : 0;
    }
    elSlot[SISA].tabIndex = s.sisa.length ? -1 : 0; elSlot[SISA].classList.toggle("sl-habis", !s.sisa.length && !s.buang.length);
    for (f = 0; f < 4; f++) elSlot[FONDASI + f].tabIndex = s.fondasi[f] ? -1 : 0;
    clearTimeout(hZ); var tanda = sesi;
    hZ = setTimeout(function () { if (tanda === sesi) elK.forEach(function (e) { e.style.zIndex = e._z; }); }, 340);
  }
  function segar() {
    tata(); hapusTanda();
    elLangkah.textContent = G.s.langkah.length; elWaktu.textContent = jam(G.detik); elPesan.textContent = pesan;
    var u = app.querySelector('[data-aksi="urung"]'), o = app.querySelector('[data-aksi="otomatis"]'), p = app.querySelector('[data-aksi="petunjuk"]');
    u.disabled = sibuk || !G.s.langkah.length || G.s.selesai; p.disabled = sibuk || G.s.selesai;
    o.hidden = sibuk || !I.bisaOtomatis(G.s);
  }
  function puncak(t) { // unsur teratas sebuah tumpukan: kartu, atau tempat kosongnya
    var s = G.s, c = t === SISA ? s.sisa[s.sisa.length - 1] : t === BUANG ? s.buang[s.buang.length - 1] : t >= FONDASI ? (s.fondasi[t - FONDASI] ? (t - FONDASI) * 13 + s.fondasi[t - FONDASI] - 1 : undefined) : s.lajur[t][s.lajur[t].length - 1];
    return c === undefined ? elSlot[t] : elK[c];
  }
  function hapusTanda() {
    clearTimeout(hPetunjuk); pilih = null;
    elMeja.querySelectorAll(".sl-sorot,.sl-petunjuk,.sl-petunjuk-ke,.sl-tujuan,.sl-angkat").forEach(function (e) { e.classList.remove("sl-sorot", "sl-petunjuk", "sl-petunjuk-ke", "sl-tujuan", "sl-angkat"); });
  }

  /* ---------- alur main ---------- */
  function sesudah(bunyi) {
    simpan();
    if (G.s.selesai) { segar(); return selesai(); }
    pesan = I.petunjuk(G.s) ? "" : "Sepertinya buntu. Coba Urungkan, Mulai ulang, atau kocokan Baru.";
    segar(); bunyi(); if (pesan) R.umumkan(pesan);
  }
  function jalan(dari, ke, n) {
    var h = I.pindah(G.s, dari, ke, n); if (!h.ok) return false;
    sesudah(function () { if (ke >= FONDASI) R.Bunyi.bagus(); else R.Bunyi.taruh(G.s.langkah.length); });
    if (!G.s.selesai) R.umumkan(namaKartu(h.kartu[0]) + (ke >= FONDASI ? " naik." : " ke lajur " + (ke + 1) + ".") + (h.balik >= 0 ? " Terbuka " + namaKartu(h.balik) + "." : ""));
    return true;
  }
  function tarik() {
    var h = I.tarik(G.s);
    if (!h.ok) { pesan = "Kartu sisa sudah habis."; elPesan.textContent = pesan; R.Bunyi.salah(); return; }
    sesudah(R.Bunyi.tik);
    R.umumkan(h.putar ? "Tumpukan sisa diputar ulang." : "Terbuka " + h.kartu.map(namaKartu).join(", ") + ".");
  }
  function tolak(el) {
    R.Bunyi.salah(); pesan = "Kartu itu belum bisa dipindah."; elPesan.textContent = pesan;
    if (diam() || R.ringan()) return;
    el.classList.remove("sl-geleng"); void el.offsetWidth; el.classList.add("sl-geleng");
  }
  function ketukKartu(c) {
    if (sibuk || !G || G.s.selesai) return;
    var s = G.s, p = tempat[c], dari, n;
    if (pilih) {
      var pl = pilih, batal = p.t === pl.dari; hapusTanda();
      if (pl.tujuan.indexOf(p.t) >= 0) { jalan(pl.dari, p.t, pl.n); return; }
      if (batal) { pesan = ""; elPesan.textContent = ""; return; }
    }
    if (p.t === SISA) return tarik();
    if (p.t === BUANG) { if (p.i !== s.buang.length - 1) return; dari = BUANG; n = 1; }
    else if (p.t >= FONDASI) { dari = p.t; n = 1; }
    else { if (p.i < s.tutup[p.t]) return; dari = p.t; n = s.lajur[p.t].length - p.i; }
    var tj = I.tujuan(s, dari, n);
    if (!tj.length) return tolak(elK[c]);
    if (tj[0] >= FONDASI || tj.length === 1) { jalan(dari, tj[0], n); return; }
    // lebih dari satu lajur yang cocok: angkat kartunya, nyalakan lajur tujuan
    hapusTanda(); pilih = { dari: dari, n: n, tujuan: tj };
    I.kartuDari(s, dari, n).forEach(function (k) { elK[k].classList.add("sl-angkat"); });
    tj.forEach(function (t) { puncak(t).classList.add("sl-tujuan"); });
    pesan = "Ketuk lajur yang menyala untuk menaruh kartu."; elPesan.textContent = pesan; R.Bunyi.tik(); R.umumkan(pesan);
  }
  function ketukSlot(t) {
    if (sibuk || !G || G.s.selesai) return;
    if (pilih) { var pl = pilih; hapusTanda(); pesan = ""; elPesan.textContent = ""; if (pl.tujuan.indexOf(t) >= 0) jalan(pl.dari, t, pl.n); return; }
    if (t === SISA) tarik();
  }
  function petunjuk() {
    if (sibuk || G.s.selesai) return;
    var m = I.petunjuk(G.s), s = G.s; hapusTanda();
    if (!m) { pesan = "Belum ketemu langkah lagi. Coba Urungkan, Mulai ulang, atau kocokan Baru."; elPesan.textContent = pesan; R.Bunyi.salah(); R.umumkan(pesan); return; }
    R.Bunyi.tik();
    if (m.tarik) { puncak(SISA).classList.add("sl-petunjuk", "sl-sorot"); pesan = s.sisa.length ? "Buka kartu dari tumpukan sisa." : "Putar ulang tumpukan sisa."; }
    else {
      var k = I.kartuDari(s, m.dari, m.n);
      k.forEach(function (c, i) { elK[c].classList.add("sl-sorot"); if (!i) elK[c].classList.add("sl-petunjuk"); });
      puncak(m.ke).classList.add("sl-petunjuk-ke");
      pesan = "Coba pindahkan " + namaKartu(k[0]) + (m.ke >= FONDASI ? " ke atas." : " ke lajur " + (m.ke + 1) + ".");
    }
    elPesan.textContent = pesan; R.umumkan(pesan);
    var tanda = sesi; hPetunjuk = setTimeout(function () { if (tanda === sesi && !pilih) hapusTanda(); }, 4000);
  }
  function urung() {
    if (sibuk || G.s.selesai) return;
    var s = I.urungkan(G.s); if (!s) return;
    G.s = s; pesan = "Langkah terakhir dibatalkan."; simpan(); segar(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  // Semua kartu lajur sudah terbuka: naikkan satu per satu supaya bisa ditonton.
  function otomatis() {
    if (sibuk || !I.bisaOtomatis(G.s)) return;
    var tanda = sesi; sibuk = true; pesan = "Menaikkan semua kartu…";
    (function maju() {
      if (tanda !== sesi || !G) return;
      var m = I.langkahOtomatis(G.s);
      if (!m) { sibuk = false; return segar(); }
      I.lakukan(G.s, m); simpan();
      if (G.s.selesai) { sibuk = false; segar(); return selesai(); }
      segar(); if (!m.tarik) R.Bunyi.taruh(G.s.langkah.length);
      tunggu(diam() ? 0 : R.ringan() ? 40 : m.tarik ? 60 : 120).then(maju);
    })();
  }
  // Menang: kartu melompat dari keempat rumah lalu jatuh, sekali. Penutup meriah (terkunci cap) menambah jumlahnya.
  function terjun() {
    if (diam() || R.ringan()) return;
    for (var i = 0, n = document.body.classList.contains("gm-ef-meriah") ? 32 : 16; i < n; i++) {
      var c = i % 4 * 13 + 12 - (i >> 2) % 13, r = elSlot[FONDASI + i % 4].getBoundingClientRect(), e = R.el("div", "sl-air " + (I.merah(c) ? "sl-h" : "") + (I.nilai(c) > 9 ? " sl-wajah" : "")), d = R.el("i");
      e.setAttribute("aria-hidden", "true"); e.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;--x:" + Math.round(((i * 7 % 11) / 10 - .75) * innerWidth * .8) + "px;--r:" + (i % 2 ? 1 : -1) * (120 + i * 23) + "deg;--d:" + i * (n > 16 ? 60 : 90) + "ms";
      d.appendChild(elK[c].querySelector(".sl-muka").cloneNode(true)); e.appendChild(d); document.body.appendChild(e);
      setTimeout(function (x) { x.remove(); }, 1700 + i * 90, e);
    }
  }
  function selesai() {
    var kotak = document.getElementById("sl-hasil"), s = G.s, tanda = sesi, n = s.langkah.length, d = G.detik;
    R.hapus(K_SIMPAN); sibuk = true;
    var rek = R.muat(K_REKOR) || {}, r = rek[s.buka] || { menang: 0 }, lama = r.menang > 0 ? r.langkah : 0;
    r.menang = (+r.menang || 0) + 1; r.langkah = lama ? Math.min(lama, n) : n; r.detik = r.detik > 0 ? Math.min(r.detik, d) : d; rek[s.buka] = r; R.simpan(K_REKOR, rek);
    document.getElementById("sl-alat").hidden = true; pesan = ""; elPesan.textContent = "";
    if (!diam() && !R.ringan()) for (var f = 0; f < 4; f++) { var raja = elK[f * 13 + 12]; raja.style.setProperty("--sl-tunda", f * 0.12 + "s"); raja.classList.add("sl-tari"); }
    terjun();
    tunggu(diam() ? 0 : R.ringan() ? 250 : 1100).then(function () {
      if (tanda !== sesi) return;
      var judul = "Semua kartu naik", ket = n + " langkah, buka " + s.buka + " kartu." + (lama && n < lama ? " Catatan baru, tadinya " + lama + " langkah." : lama ? " Catatan terbaikmu " + lama + " langkah." : "");
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor", jam(d)), R.el("p", "small muted", ket));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti pilihan");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false;
      R.umumkan(judul + ". " + n + " langkah, waktu " + jam(d) + ".");
      R.rayakan(kotak); R.juara("solitaire", s.buka === 3 ? 2 : 1, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- waktu: jalan sejak langkah pertama, berhenti saat halaman disembunyikan ---------- */
  setInterval(function () {
    if (view !== "main" || !G || G.s.selesai || document.hidden || !G.s.langkah.length) return;
    G.detik++; if (elWaktu) elWaktu.textContent = jam(G.detik);
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (document.hidden && view === "main") simpan(); });
  window.addEventListener("pagehide", function () { if (view === "main") simpan(); });

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(x, y, c) { // c < 0 = kartu tertutup, null = tempat kosong
    if (c === null) return '<rect class="tu-kosong" x="' + x + '" y="' + y + '" width="50" height="70" rx="6"/>';
    if (c < 0) return '<rect class="tu-punggung" x="' + x + '" y="' + y + '" width="50" height="70" rx="6"/><rect class="tu-bingkai" x="' + (x + 5) + '" y="' + (y + 5) + '" width="40" height="60" rx="3"/>';
    var w = I.merah(c) ? "tu-h" : "tu-m", j = "#sl-j" + I.jenis(c);
    return '<g class="' + w + '"><rect class="tu-muka" x="' + x + '" y="' + y + '" width="50" height="70" rx="6"/><text x="' + (x + 5) + '" y="' + (y + 20) + '">' + HURUF[I.nilai(c)] + '</text>' +
      '<use href="' + j + '" x="' + (x + 30) + '" y="' + (y + 5) + '" width="15" height="15"/><use href="' + j + '" x="' + (x + 12) + '" y="' + (y + 34) + '" width="26" height="26"/></g>';
  }
  var gambar = function (isi) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + isi + "</svg>"; };
  var TUTOR = [
    { judul: "Susun turun, warna berselang", teks: "Di tujuh lajur, kartu disusun turun satu angka dengan warna bergantian: merah di atas hitam, hitam di atas merah. Lajur kosong hanya boleh diisi Raja (K).",
      gambar: gambar(mini(40, 22, -1) + mini(40, 32, 8 + 26) + mini(40, 56, 7 + 13) + mini(40, 80, 6) + mini(135, 22, null) + mini(230, 22, 12 + 39) + '<path class="tu-panah" d="M224 57h-30m10-9l-10 9 10 9"/>') },
    { judul: "Naikkan dari As sampai Raja", teks: "Empat tempat di kanan atas diisi per lambang, mulai dari As (A), lalu 2, 3, terus sampai Raja (K). Semua kartu naik, kamu menang.",
      gambar: gambar(mini(30, 55, 0) + mini(98, 55, 14) + mini(166, 55, null) + mini(234, 55, null) + '<use class="tu-samar" href="#sl-j2" x="179" y="78" width="24" height="24"/><use class="tu-samar" href="#sl-j3" x="247" y="78" width="24" height="24"/>') },
    { judul: "Ketuk saja, kartu pindah sendiri", teks: "Ketuk kartu, ia meluncur ke tempat yang pas. Kalau ada dua lajur yang cocok, keduanya menyala dan kamu pilih satu. Tidak ada langkah? Ketuk tumpukan di kiri atas untuk membuka kartu baru.",
      gambar: gambar(mini(60, 55, -1) + mini(64, 51, -1) + mini(135, 55, 10 + 13) + '<path class="tu-panah" d="M196 90h40m-10-9l10 9-10 9"/>' + mini(245, 55, 11)) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") {
      var k = e.target.closest(".sl-kartu"); if (k) { ketukKartu(+k.dataset.c); return; }
      var sl = e.target.closest("[data-slot]"); if (sl) { ketukSlot(+sl.dataset.slot); return; }
      if (pilih && !e.target.closest("[data-aksi]")) { hapusTanda(); pesan = ""; elPesan.textContent = ""; }
    }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (I.CONFIG.buka.indexOf(+b.dataset.buka) >= 0) mulai(+b.dataset.buka); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "otomatis") otomatis();
    else if (a === "ulang") { if (!sibuk) R.tanya("Mulai ulang dengan kocokan yang sama? Langkahmu dihapus.", "Mulai ulang", "Batal").then(function (ya) { if (ya && G) mainBaru(G.s.benih, G.s.buka, true); }); }
    else if (a === "baru") { if (!sibuk) R.tanya("Ganti dengan kocokan baru? Permainan ini ditinggal.", "Kocokan baru", "Batal").then(function (ya) { if (ya && G) mainBaru(benihBaru(), G.s.buka); }); }
    else if (a === "lagi") mainBaru(benihBaru(), G.s.buka);
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari meja ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); simpan(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") { simpan(); lobi(); } });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });
  // HP diputar: geseran lajur dihitung ulang (zona meja berubah)
  window.addEventListener("resize", function () { if (view === "main" && G && !pilih) tata(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
