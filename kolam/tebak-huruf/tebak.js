/* Tebak Huruf Koi: tampilan dan alur main. Aturan dan bank kata ada di inti.js (TebakInti), rangka bersama di ../game-bersama/rangka.js.
   Kata jawaban tidak pernah ditaruh di atribut HTML atau simpanan: ubin hanya diisi huruf yang sudah terbuka (textContent).
   Koi = gambar merek dua lapis (badan + ekor) dari assets/koi; mangkuk, air, ember, hujan = SVG di berkas ini. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.TebakInti, app = document.getElementById("app");
  var ID = "tebak-huruf", JUDUL = "Tebak Huruf Koi", NYAWA = I.CONFIG.nyawa, JML = I.CONFIG.rangkaian;
  var K_SIMPAN = "th-simpan", K_REKOR = "th-rekor", K_TUTOR = "th-tutor", K_RIWAYAT = "th-riwayat";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var KET = { mudah: "Kata pendek, 4 sampai 6 huruf.", sedang: "Kata 7 sampai 9 huruf.", sulit: "Kata panjang atau dua kata." };
  var ABJAD = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  var S = null, view = "lobi", sibuk = false, sesi = 0, pesan = "";
  var elScene, elKata, elUbin = {}, elTombol = {}, elStatus, elPesan, elAir, elSr, elPapan;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };

  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti warna meja tempat mangkuk koi. Efek gerak membuat huruf yang terbuka lebih ramai. Semuanya tampilan saja, tidak membantu menebak, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".th-bingkai",
    grup: [{ kunci: "th-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "th-efek", daftar: KOS.EFEK } });

  /* ---------- gambar: mangkuk kaca, air, ember, hujan (SVG sendiri) + koi merek dua lapis ---------- */
  // per jumlah salah 0..6: air turun (satuan viewBox), tinggi koi, lama satu putaran renang (makin sedikit air makin cepat)
  var TURUN = [0, 14, 28, 42, 56, 68, 122], KY = [97, 103, 110, 117, 124, 130, 130], CEPAT = [7, 5.8, 4.6, 3.6, 2.8, 2.1, 5];
  var MANGKUK = "M38 24C16 52 14 112 42 146Q58 154 110 154Q162 154 178 146C206 112 204 52 182 24Z";
  var KOI = '<g class="th-koi"><g class="th-koi-loncat"><g class="th-koi-renang"><g transform="rotate(-16)">' +
    '<image class="th-ekor" href="../../assets/koi/koi-terang-ekor.webp" x="-32" y="-17.3" width="64" height="34.5"/>' +
    '<image href="../../assets/koi/koi-terang-badan.webp" x="-32" y="-17.3" width="64" height="34.5"/></g></g></g></g>';
  function gambar(id) {
    var hujan = "", i;
    for (i = 0; i < 16; i++) hujan += '<path style="animation-delay:' + ((i * 7) % 16) * 70 + 'ms" d="M' + (12 + i * 19.6) + ' -16l-4 13"/>';
    return '<svg class="th-svg" viewBox="0 0 320 170" aria-hidden="true" focusable="false"><defs><clipPath id="' + id + '"><path d="' + MANGKUK + '"/></clipPath></defs>' +
      '<path class="th-meja-garis" d="M6 160H314"/>' +
      '<g class="th-awan"><ellipse cx="70" cy="6" rx="46" ry="12"/><ellipse cx="150" cy="2" rx="52" ry="13"/><ellipse cx="240" cy="7" rx="50" ry="12"/></g>' +
      '<g class="th-ember"><path class="th-e-gagang" d="M226 102C226 60 302 60 302 102"/><path class="th-e-badan" d="M224 104L233 152Q264 163 295 152L304 104Z"/>' +
      '<path class="th-e-pita" d="M227 124Q264 136 301 124"/><ellipse class="th-e-air" cx="264" cy="104" rx="41" ry="15"/><ellipse class="th-e-riak" cx="264" cy="104" rx="26" ry="8"/></g>' +
      '<path class="th-m-kaca" d="' + MANGKUK + '"/>' +
      '<g clip-path="url(#' + id + ')"><g class="th-air-g"><rect class="th-air-isi" x="0" y="40" width="220" height="140"/>' +
      '<path class="th-air-atas" d="M0 40Q14 35 28 40T56 40T84 40T112 40T140 40T168 40T196 40T224 40V47H0Z"/><ellipse class="th-riak" cx="110" cy="43" rx="60" ry="5"/></g>' +
      '<g class="th-gelembung"><circle cx="66" cy="146" r="2.5"/><circle cx="128" cy="148" r="2"/><circle cx="156" cy="145" r="3"/></g>' +
      '<g class="th-batu"><ellipse cx="78" cy="151" rx="12" ry="5"/><ellipse cx="104" cy="153" rx="9" ry="4"/><ellipse cx="140" cy="152" rx="13" ry="5"/></g></g>' +
      KOI +
      '<path class="th-m-garis" d="' + MANGKUK + '"/><ellipse class="th-m-bibir" cx="110" cy="24" rx="72" ry="6"/><path class="th-m-kilau" d="M40 52C30 74 30 98 38 118"/>' +
      '<g class="th-hujan">' + hujan + '</g></svg>';
  }
  var TETES = '<svg viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1C6 1 1 7.5 1 10.6a5 5 0 0 0 10 0C11 7.5 6 1 6 1Z"/></svg>';
  var BINTANG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8L2.2 9.3l6.9-.8Z"/></svg>';
  function bintangEl(n, dari) {
    var e = R.el("p", "th-bintang"), s = "", i;
    for (i = 0; i < dari; i++) s += '<span class="' + (i < n ? "th-b-isi" : "") + '" style="--k:' + i + '">' + BINTANG + '</span>';
    e.innerHTML = s; e.setAttribute("role", "img"); e.setAttribute("aria-label", n + " bintang dari " + dari); // isi dari kode, bukan data
    return e;
  }

  /* ---------- simpan ---------- */
  function simpan() { if (S && !S.selesai) R.simpan(K_SIMPAN, I.simpanan(S)); }
  function muatSimpan() { return I.dariSimpanan(R.muat(K_SIMPAN)); }
  function benih() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  // nomor kata (bukan katanya) dari 10 kata terakhir, supaya tidak muncul lagi
  function riwayat() {
    var a = R.muat(K_RIWAYAT);
    return Array.isArray(a) && a.length <= I.CONFIG.hindari && a.every(function (i) { return Number.isInteger(i) && i >= 0 && i < I.BANK.length; }) ? a : [];
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; S = null;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + LEVEL[d.tingkat] + " · kata " + (d.ke + 1) + " dari " + JML + '</span></button></div>';
    var pilihan = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], t = r && Number.isInteger(r.terbaik) && r.terbaik >= 0 && r.terbaik <= JML ? " Terbaikmu " + r.terbaik + " dari " + JML + " kata." : "";
      return '<button type="button" class="btn" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] + t + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Pilih tingkat</h2><div class="gm-pilih">' + pilihan + '</div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Sekali main tiga kata. Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulaiBaru(level) {
    var l = riwayat();
    S = I.baru(level, benih(), l); R.simpan(K_RIWAYAT, I.riwayat(l, S.kata));
    pesan = ""; simpan(); bukaMain();
  }
  function mulai(level) {
    var jalan = function () { R.gerbang(ID).then(function (boleh) { if (boleh) mulaiBaru(level); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = false;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var buka = I.terbuka(S), ubin = "", suku = "", tetes = "", i;
    buka.forEach(function (c, k) {
      if (c === " ") { ubin += '<span class="th-suku">' + suku + '</span>'; suku = ""; }
      else suku += '<span class="th-ubin" data-i="' + k + '"></span>';
    });
    ubin += '<span class="th-suku">' + suku + '</span>';
    var terpanjang = 1, lari = 0; // huruf di kata terpanjang menentukan lebar ubin
    buka.forEach(function (c) { lari = c === " " ? 0 : lari + 1; if (lari > terpanjang) terpanjang = lari; });
    for (i = 0; i < NYAWA; i++) tetes += TETES;
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan tingkat" }) +
      '<div class="th-meja">' +
      '<p class="th-status" id="th-status"></p>' +
      '<section class="card gm-hasil" id="th-hasil" hidden></section>' +
      '<div class="th-kiri"><div class="th-bingkai"><div class="th-scene" id="th-scene">' + gambar("th-klip") + '</div></div>' +
      '<p class="th-air" id="th-air"><span class="th-tetes">' + tetes + '</span><b></b></p></div>' +
      '<div class="th-kata" id="th-kata" role="group" aria-labelledby="th-sr"><p class="gm-sr" id="th-sr"></p><div class="th-baris" aria-hidden="true" style="--n:' + terpanjang + '">' + ubin + '</div></div>' +
      '<p class="th-pesan small" id="th-pesan"></p>' +
      '<div class="th-papan" id="th-papan" role="group" aria-label="Papan huruf">' +
      ABJAD.map(function (h) { return '<button type="button" class="th-tombol" data-h="' + h + '">' + h + '</button>'; }).join("") + '</div>' +
      '<div class="gm-alat" id="th-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div>';
    elScene = document.getElementById("th-scene"); elKata = document.getElementById("th-kata"); elStatus = document.getElementById("th-status");
    elPesan = document.getElementById("th-pesan"); elAir = document.getElementById("th-air"); elSr = document.getElementById("th-sr"); elPapan = document.getElementById("th-papan");
    elUbin = {}; elTombol = {};
    app.querySelectorAll(".th-ubin").forEach(function (e) { elUbin[e.dataset.i] = e; });
    app.querySelectorAll(".th-tombol").forEach(function (e) { elTombol[e.dataset.h] = e; });
    buka.forEach(function (c, k) { if (c && c !== " ") { elUbin[k].textContent = c; elUbin[k].classList.add("th-buka"); } });
    ABJAD.forEach(segarTombol);
    elStatus.textContent = "Kata " + (S.ke + 1) + " dari " + JML + " · " + I.kategori(S);
    segarAir(); segarKata(); tulisPesan(); R.catat(ID);
    if (S.akhir) selesaiKata(true); // dimuat ulang tepat sesudah satu kata selesai
  }
  function segarTombol(h) {
    var b = elTombol[h], dicoba = S.tebak.indexOf(h) >= 0 || S.petunjuk === h, ada = dicoba && I.terbuka(S).indexOf(h) >= 0;
    b.classList.toggle("th-benar", ada); b.classList.toggle("th-salah", dicoba && !ada);
    b.setAttribute("aria-disabled", dicoba ? "true" : "false");
    b.setAttribute("aria-label", h + (dicoba ? (ada ? ", ada di kata" : ", tidak ada di kata") : ""));
  }
  function segarAir() {
    var n = S.salah, st = elScene.style;
    st.setProperty("--turun", TURUN[n]); st.setProperty("--ky", KY[n]); st.setProperty("--th-cepat", CEPAT[n] + "s");
    elAir.querySelectorAll("svg").forEach(function (e, i) { e.classList.toggle("th-kering", i >= NYAWA - n); });
    elAir.querySelector("b").textContent = "Sisa air " + (NYAWA - n) + " dari " + NYAWA;
    var p = app.querySelector('[data-aksi="petunjuk"]'); if (p) p.disabled = !!S.petunjuk || !!S.akhir;
  }
  // ringkasan kata untuk pembaca layar: hanya huruf yang sudah terbuka
  function segarKata() {
    var buka = I.terbuka(S), n = buka.filter(function (c) { return c !== " "; }).length;
    elSr.textContent = "Kata " + n + " huruf: " + buka.map(function (c) { return c === " " ? "spasi" : c || "kosong"; }).join(", ");
  }
  function tulisPesan() { elPesan.textContent = pesan; }
  // pasang kelas animasi sekali (bisa diulang)
  function hidupkan(e, kelas) { e.classList.remove(kelas); void e.getBoundingClientRect(); e.classList.add(kelas); }
  function bukaUbin(posisi, h) {
    app.querySelectorAll(".th-baru").forEach(function (e) { e.classList.remove("th-baru"); });
    posisi.forEach(function (i, k) { var e = elUbin[i]; e.textContent = h; e.style.setProperty("--k", k); e.classList.add("th-buka", "th-baru"); });
    segarKata();
  }

  /* ---------- alur main ---------- */
  function tebakHuruf(h) {
    if (sibuk || !S || S.akhir || S.selesai || view !== "main") return;
    var b = elTombol[h];
    if (b.getAttribute("aria-disabled") === "true") { pesan = "Huruf " + h + " sudah dicoba."; tulisPesan(); R.Bunyi.tik(); R.umumkan(pesan); return; }
    var r = I.tebak(S, h); if (!r.ok) return;
    simpan();
    app.querySelectorAll(".th-akhir").forEach(function (e) { e.classList.remove("th-akhir"); });
    segarTombol(h); b.classList.add("th-akhir");
    if (r.benar) {
      bukaUbin(r.posisi, h); R.Bunyi.taruh(S.tebak.length);
      pesan = "Ada! Huruf " + h + (r.posisi.length > 1 ? " muncul " + r.posisi.length + " kali." : " terbuka.");
    } else {
      segarAir(); R.Bunyi.salah();
      if (gerak()) { hidupkan(elPapan, "th-goyang"); hidupkan(elScene, "th-riak-jalan"); }
      var sisa = I.sisa(S);
      pesan = "Tidak ada huruf " + h + ". " + (sisa === 1 ? "Air tinggal sedikit, sisa 1." : sisa ? "Air turun, sisa " + sisa + "." : "");
    }
    tulisPesan();
    if (r.menang || r.kalah) selesaiKata(false); else R.umumkan(pesan);
  }
  function petunjuk() {
    if (sibuk || !S || S.akhir) return;
    var r = I.petunjuk(S); if (!r.ok) return;
    simpan(); segarTombol(r.huruf); bukaUbin(r.posisi, r.huruf); segarAir(); R.Bunyi.bagus();
    pesan = "Huruf " + r.huruf + " dibuka. Bintang kata ini berkurang satu."; tulisPesan();
    if (r.menang) selesaiKata(false); else R.umumkan(pesan);
  }
  // Satu kata selesai (tertebak atau air habis). langsung = halaman dimuat ulang sesudah kata selesai: tanpa menunggu animasi.
  function selesaiKata(langsung) {
    var a = S.akhir, w = I.kata(S), terakhir = S.ke === JML - 1, tanda = sesi, kotak = document.getElementById("th-hasil");
    sibuk = true;
    ABJAD.forEach(function (h) { elTombol[h].setAttribute("aria-disabled", "true"); });
    document.getElementById("th-alat").hidden = true;
    if (a.menang) {
      // hujan turun, kolam penuh lagi, koi melompat
      elScene.style.setProperty("--turun", 0); elScene.style.setProperty("--ky", KY[0]); elScene.style.setProperty("--th-cepat", CEPAT[0] + "s");
      elScene.classList.add("th-menang"); if (!langsung) R.Bunyi.bagus();
      if (!langsung && gerak() && window.Gerak && window.Gerak.gembira) window.Gerak.gembira(elKata, { n: 14, bintang: true });
    } else {
      // air habis: koi dipindah ke ember berisi air dan tetap berenang; huruf yang belum tertebak dibuka redup
      ["--turun", "--ky", "--th-cepat"].forEach(function (k) { elScene.style.removeProperty(k); }); // nilai dari kelas th-kalah yang berlaku
      elScene.classList.add("th-kalah");
      w.split("").forEach(function (c, i) { var e = elUbin[i]; if (e && !e.classList.contains("th-buka")) { e.textContent = c; e.classList.add("th-buka", "th-lolos"); } });
      elSr.textContent = "Jawabannya " + w;
    }
    var rek = null;
    if (terakhir) {
      I.lanjut(S); R.hapus(K_SIMPAN);
      rek = R.muat(K_REKOR) || {};
      var r = rek[S.tingkat] || { main: 0, terbaik: 0 };
      r.main = (r.main | 0) + 1; r.terbaik = Math.max(r.terbaik | 0, I.skor(S)); rek[S.tingkat] = r; R.simpan(K_REKOR, rek);
    }
    tunggu(langsung || diam() ? 0 : R.ringan() ? 350 : a.menang ? 1900 : 1600).then(function () {
      if (tanda !== sesi) return;
      var judul = a.menang ? "Tertebak!" : "Airnya habis", ket = a.menang ? w + ". Hujan turun, kolam penuh lagi." : "Koi pindah ke ember dulu. Jawabannya " + w + ".", baca = judul + ". " + ket, utama;
      kotak.classList.toggle("th-tenang", !a.menang && !(terakhir && I.skor(S) === JML)); // kartu air habis: tanpa konfeti efek Meriah
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "", ket), bintangEl(a.bintang, 3));
      if (!terakhir) {
        utama = R.el("button", "btn gold", "Kata berikutnya"); utama.type = "button"; utama.dataset.aksi = "berikut"; kotak.append(utama);
        if (!a.menang) R.Bunyi.kalah();
      } else {
        var skor = I.skor(S), ringkas = skor === JML ? "Koi senang, kolamnya penuh." : skor ? "Coba lagi supaya tiga-tiganya tertebak." : "Belum ada yang tertebak. Koi aman di ember, kok. Coba lagi?";
        kotak.append(R.el("p", "gm-skor", skor + " / " + JML), R.el("p", "small muted", "kata tertebak di tingkat " + LEVEL[S.tingkat] + ". " + ringkas));
        utama = R.el("button", "btn gold", "Main lagi"); var ganti = R.el("button", "btn ghost sm", "Ganti tingkat");
        utama.type = ganti.type = "button"; utama.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(utama, ganti);
        baca += " " + skor + " dari " + JML + " kata tertebak. " + ringkas;
        if (skor === JML) { R.rayakan(kotak); R.juara(ID, S.tingkat, kotak); } else if (!a.menang) R.Bunyi.kalah();
      }
      kotak.hidden = false; elStatus.hidden = true; pesan = ""; tulisPesan();
      R.umumkan(baca + " " + a.bintang + " bintang.");
      utama.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function ubinTutor() {
    var s = "", huruf = ["K", "", "P", ""], i;
    for (i = 0; i < 4; i++) s += '<rect class="tu-ubin' + (huruf[i] ? " tu-isi" : "") + '" x="' + (62 + i * 52) + '" y="26" width="44" height="56" rx="7"/>' + (huruf[i] ? '<text class="tu-huruf" x="' + (84 + i * 52) + '" y="67">' + huruf[i] + '</text>' : "");
    ["N", "O", "P", "Q"].forEach(function (h, k) {
      s += '<rect class="tu-tombol' + (h === "P" ? " tu-nyala" : "") + '" x="' + (62 + k * 52) + '" y="108" width="44" height="44" rx="9"/><text class="tu-huruf tu-kecil" x="' + (84 + k * 52) + '" y="139">' + h + '</text>';
    });
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  function bintangTutor() {
    var s = "", i;
    for (i = 0; i < 3; i++) s += '<path class="tu-bintang' + (i < 2 ? " tu-nyala" : "") + '" transform="translate(' + (52 + i * 78) + ' 50) scale(2.6)" d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8L2.2 9.3l6.9-.8Z"/>';
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Tebak satu huruf", teks: "Tulisan di atas kata adalah petunjuk jenisnya, misalnya Minuman. Ketuk satu huruf. Kalau ada di kata, huruf itu terbuka di semua tempatnya.", gambar: ubinTutor() },
    { judul: "Salah? Air kolam turun", teks: "Tiap huruf yang tidak ada membuat air turun satu tingkat. Enam kali salah, air habis dan koi pindah ke ember dulu. Koinya aman.",
      gambar: '<div class="th-scene th-diam" style="--turun:42;--ky:117">' + gambar("th-klip-tutor") + '</div>' },
    { judul: "Tiga kata sekali main", teks: "Makin banyak air tersisa, makin banyak bintang. Tombol Petunjuk membuka satu huruf, tapi bintang kata itu berkurang satu.", gambar: bintangTutor() }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var t = e.target.closest(".th-tombol"); if (t && view === "main") { tebakHuruf(t.dataset.h); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { S = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "berikut") { if (S && I.lanjut(S)) { simpan(); pesan = ""; bukaMain(); elTombol.A.focus({ preventScroll: true }); } }
    else if (a === "ulang") R.tanya("Mulai ulang dengan tiga kata baru? Kata yang sekarang ditinggal.", "Mulai ulang", "Batal").then(function (ya) { if (ya && S) R.gerbang(ID).then(function (boleh) { if (boleh) mulaiBaru(S.tingkat); }); });
    else if (a === "lagi") R.gerbang(ID).then(function (boleh) { if (boleh && S) mulaiBaru(S.tingkat); });
    else if (a === "lobi") history.back();
  });
  // Papan ketik fisik: huruf A sampai Z. Tidak aktif saat dialog terbuka atau saat mengetik di kolom isian.
  document.addEventListener("keydown", function (e) {
    if (view !== "main" || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !/^[a-zA-Z]$/.test(e.key)) return;
    if (document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "")) return;
    e.preventDefault(); tebakHuruf(e.key.toUpperCase());
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan tingkat; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
