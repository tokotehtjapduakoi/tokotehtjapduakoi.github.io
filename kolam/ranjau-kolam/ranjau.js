/* Ranjau Kolam: tampilan dan alur main. Aturan ada di inti.js (RanjauInti), rangka bersama di ../game-bersama/rangka.js.
   Petak papan lebih kecil dari 44 px (sampai 140 petak di layar HP). Gantinya: sakelar besar Buka / Tandai,
   tekan lama = tandai, klik kanan = tandai, papan ketik (panah, Enter, F). */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.RanjauInti, app = document.getElementById("app");
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".rk-bingkai", tipis: true,
    grup: [{ kunci: "rk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "rk-efek", daftar: KOS.EFEK } });
  var ID = "ranjau-kolam", JUDUL = "Ranjau Kolam";
  var K_SIMPAN = "rk-simpan", K_REKOR = "rk-rekor", K_TUTOR = "rk-tutor";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" }, T = I.CONFIG.tingkat;
  var S = null, view = "lobi", sesi = 0, mode = "buka", tamat = false, pesan = "", kursor = 0, akhir = -1;
  var elS = [], elWaktu, elSisa, elPesan, elPapan;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };
  var jam = function (d) { var m = Math.floor(d / 60), s = d % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; };
  var baris = function (i) { return Math.floor(i / S.k); }, kolom = function (i) { return i % S.k; };
  var jarak = function (a, b) { return Math.max(Math.abs(baris(a) - baris(b)), Math.abs(kolom(a) - kolom(b))); };

  /* ---------- gambar sendiri: kail dan pelampung (bukan koi brand) ---------- */
  var KAIL = '<svg class="rk-kail" viewBox="0 0 24 24" aria-hidden="true"><circle cx="14" cy="4.2" r="2.2"/><path d="M14 6.4V15a5 5 0 0 1-10 0v-3.2l3.4 3"/></svg>';
  var PELAMPUNG = '<svg class="rk-pel" viewBox="0 0 24 24" aria-hidden="true"><path class="rk-pel-tk" d="M12 1.5v4M12 18.5v4"/><circle class="rk-pel-bw" cx="12" cy="12" r="6.8"/><path class="rk-pel-at" d="M5.2 12a6.8 6.8 0 0 1 13.6 0z"/><path class="rk-pel-x" d="M5 5l14 14M19 5L5 19"/></svg>';
  var RIAK = '<svg class="rk-ik" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8.5" opacity=".6"/></svg>';

  /* ---------- simpan ---------- */
  function simpan() { if (S && view === "main" && !tamat) R.simpan(K_SIMPAN, I.simpanan(S)); }
  function muatSimpan() { var s = I.dariSimpanan(R.muat(K_SIMPAN)); return s && !s.selesai ? s : null; }
  function benih() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  function sisaAir(s) { return I.tertutup(s) - s.n; }

  /* ---------- lobi ---------- */
  function lobi() {
    simpan(); view = "lobi"; sesi++; S = null; tamat = false;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      LEVEL[d.tingkat] + " · " + jam(d.detik) + " · " + sisaAir(d) + " petak air lagi</span></button></div>";
    var KET = { mudah: "Cocok untuk mulai.", sedang: "Perlu teliti.", sulit: "Sesekali harus menebak." };
    var tingkat = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], t = T[k];
      return '<button type="button" class="btn' + (k === "mudah" ? "" : " ghost") + '" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' +
        t.k + " × " + t.b + " petak, " + t.n + " kail. " + KET[k] + (r && r.terbaik ? " Waktu terbaik " + jam(r.terbaik) + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Pilih tingkat</h2><div class="gm-pilih">' + tingkat + '</div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">Di kolam ini ada kail yang bersembunyi. Buka semua petak air tanpa menyentuh satu kail pun. Main gratis, tanpa taruhan. Waktu dan skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // permainan BARU selalu lewat gerbang jatah; Lanjutkan dan "Coba lagi papan ini" tidak
  function baruLewatGerbang(level) {
    return R.gerbang(ID).then(function (boleh) { if (!boleh) return; S = I.baru(level, benih()); tamat = false; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); });
  }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Papan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baruLewatGerbang(level); });
    else baruLewatGerbang(level);
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; tamat = false; mode = "buka"; pesan = ""; akhir = -1;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var sel = "", n = S.k * S.b, i;
    kursor = Math.floor(S.b / 2) * S.k + Math.floor(S.k / 2);
    for (i = 0; i < n; i++) sel += '<button type="button" class="rk-sel" data-i="' + i + '" tabindex="-1"></button>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan tingkat" }) +
      '<div class="rk-meja">' +
      '<p class="rk-status"><span>' + LEVEL[S.tingkat] + '</span><span class="rk-sisa">' + KAIL + '<b id="rk-sisa"></b></span><span id="rk-waktu" aria-label="Waktu"></span></p>' +
      '<section class="card gm-hasil" id="rk-hasil" hidden></section>' +
      '<div class="rk-bingkai" style="--k:' + S.k + ';--b:' + S.b + '"><div class="rk-papan" id="rk-papan" role="group" aria-label="Kolam ' + S.k + ' kali ' + S.b + ' petak">' + sel + '</div></div>' +
      '<div class="rk-sisi" id="rk-sisi">' +
      '<div class="seg rk-mode" role="group" aria-label="Ketukan dipakai untuk">' +
      '<button type="button" data-mode="buka">' + RIAK + '<span>Buka</span></button>' +
      '<button type="button" data-mode="tandai">' + PELAMPUNG + '<span>Tandai</span></button></div>' +
      '<p class="rk-pesan small" id="rk-pesan"></p>' +
      '<div class="gm-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Papan baru</button></div></div></div>';
    elS = [].slice.call(app.querySelectorAll(".rk-sel")); elPapan = document.getElementById("rk-papan");
    elWaktu = document.getElementById("rk-waktu"); elSisa = document.getElementById("rk-sisa"); elPesan = document.getElementById("rk-pesan");
    for (i = 0; i < n; i++) gambarSel(i);
    elS[kursor].tabIndex = 0; segar(); R.catat(ID);
  }
  // isi satu petak dari keadaan permainan. buka: semua kail dan pelampung keliru diperlihatkan (sesudah kalah).
  function gambarSel(i, bongkar) {
    var e = elS[i], k = "rk-sel", h = "", t = "Baris " + (baris(i) + 1) + " kolom " + (kolom(i) + 1) + ", ";
    if (S.buka[i] && !(S.kail && S.kail[i])) {
      k += " rk-buka"; if (S.angka[i]) { h = '<span class="rk-n rk-n' + S.angka[i] + '">' + S.angka[i] + '</span>'; t += "angka " + S.angka[i]; } else t += "air jernih";
    } else if (bongkar && S.kail[i] && !S.tanda[i]) { k += " rk-ada" + (i === S.kena ? " rk-kena" : ""); h = KAIL; t += i === S.kena ? "kail yang kamu sentuh" : "kail"; }
    else if (S.tanda[i]) { k += " rk-tanda" + (bongkar && !S.kail[i] ? " rk-keliru" : ""); h = PELAMPUNG; t += bongkar && !S.kail[i] ? "pelampung keliru, di sini tidak ada kail" : "berpelampung"; }
    else t += "air, belum dibuka";
    e.className = k; e.innerHTML = h; e.setAttribute("aria-label", t);
  }
  function segar() {
    var sisa = I.sisaKail(S);
    elSisa.textContent = sisa; elSisa.parentNode.setAttribute("aria-label", "Kail yang belum ditandai: " + sisa);
    elWaktu.textContent = jam(S.detik); elPesan.textContent = pesan;
    app.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.mode === mode ? "true" : "false"); });
    elPapan.classList.toggle("rk-mode-tandai", mode === "tandai");
  }
  function kata(teks, bunyi) { pesan = teks; elPesan.textContent = teks; if (bunyi) R.umumkan(teks); }
  // kelas gerak sekali jalan; --d = jeda supaya riak menyebar menurut jarak
  function hidupkan(e, kelas, jeda, lama) {
    if (!gerak()) return;
    e.classList.remove(kelas); void e.offsetWidth; e.style.setProperty("--d", (jeda || 0) + "ms"); e.classList.add(kelas);
    setTimeout(function () { e.classList.remove(kelas); }, (jeda || 0) + lama);
  }
  function tandaiAkhir(i) {
    if (akhir >= 0 && elS[akhir]) elS[akhir].classList.remove("rk-akhir");
    akhir = i; elS[i].classList.add("rk-akhir");
    var p = elPapan.querySelector(".rk-petunjuk"); if (p) p.classList.remove("rk-petunjuk");
  }
  function pindahKursor(i, fokus) {
    elS[kursor].tabIndex = -1; kursor = i; elS[i].tabIndex = 0;
    if (fokus) elS[i].focus({ preventScroll: true });
  }

  /* ---------- alur main ---------- */
  function sesudahBuka(h, asal) {
    h.terbuka.forEach(function (x) {
      gambarSel(x.i);
      hidupkan(elS[x.i], "rk-baru", x.jarak * 55, 700); if (!x.jarak) hidupkan(elS[x.i], "rk-ketuk", 0, 700);
    });
    tandaiAkhir(asal);
    if (h.kalah) return kalah();
    if (h.menang) return menang(asal);
    if (h.terbuka.length > 5) { R.Bunyi.bagus(); kata(h.terbuka.length + " petak air terbuka.", true); } else { R.Bunyi.taruh(h.terbuka.length); kata(""); }
    simpan(); segar();
  }
  function bukaSel(i) {
    if (S.tanda[i]) { hidupkan(elS[i], "rk-goyang", 0, 400); R.Bunyi.salah(); return kata("Petak ini berpelampung. Lepas dulu pelampungnya kalau mau membukanya.", true); }
    var h = I.buka(S, i); if (h.ok) sesudahBuka(h, i);
  }
  function tandaSel(i) {
    if (!S.kail) { R.Bunyi.salah(); return kata("Buka satu petak dulu. Ketukan pertama selalu aman.", true); }
    var h = I.tandai(S, i); if (!h.ok) return;
    gambarSel(i); tandaiAkhir(i); R.Bunyi.tik();
    if (h.tanda) hidupkan(elS[i], "rk-celup", 0, 500);
    hidupkan(elSisa, "rk-detak", 0, 300);
    kata(""); R.umumkan(h.tanda ? "Pelampung dipasang. Kail belum ditandai: " + I.sisaKail(S) + "." : "Pelampung dilepas.");
    simpan(); segar();
  }
  function sekitarSel(i) {
    var t = I.tetangga(S.k, S.b, i), ada = t.filter(function (j) { return S.tanda[j]; }).length, tutup = t.filter(function (j) { return !S.buka[j] && !S.tanda[j]; }).length;
    if (!tutup) return;
    var h = I.bukaSekitar(S, i);
    if (h.ok) return sesudahBuka(h, i);
    hidupkan(elS[i], "rk-goyang", 0, 400); R.Bunyi.salah();
    kata("Pelampung di sekeliling angka ini belum pas. Baru " + ada + ", perlu " + S.angka[i] + ".", true);
  }
  function ketuk(i, paksaTanda) {
    if (tamat || !S) return;
    pindahKursor(i);
    if (S.buka[i]) { if (S.angka[i] && !paksaTanda) sekitarSel(i); return; }
    if (paksaTanda || mode === "tandai") tandaSel(i); else bukaSel(i);
  }
  function petunjuk() {
    if (tamat) return;
    var h = I.petunjuk(S); if (h.i < 0) return;
    S.petunjuk++; simpan();
    var lama = elPapan.querySelector(".rk-petunjuk"); if (lama) lama.classList.remove("rk-petunjuk");
    elS[h.i].classList.add("rk-petunjuk"); pindahKursor(h.i); R.Bunyi.bagus();
    elS[h.i].scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    var di = "Baris " + (baris(h.i) + 1) + " kolom " + (kolom(h.i) + 1) + ". ";
    var t = !S.kail ? "Ketukan pertama selalu aman. Mulai dari petak bergaris emas, atau dari mana saja."
      : h.pasti && h.berpelampung ? "Pelampung di petak bergaris emas keliru. Petak itu aman, lepas pelampungnya lalu buka."
      : h.pasti ? "Petak bergaris emas pasti aman. Buka saja."
      : "Belum ada petak yang pasti aman, jadi kali ini harus menebak. Petak bergaris emas paling kecil kemungkinannya berisi kail.";
    pesan = t; elPesan.textContent = t; R.umumkan(di + t);
  }
  function tutupAlat() { document.getElementById("rk-sisi").hidden = true; }
  function kartu(isi) {
    var kotak = document.getElementById("rk-hasil"); kotak.innerHTML = ""; isi(kotak); kotak.hidden = false;
    kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    return kotak;
  }
  function tombol(kelas, teks, aksi) { var b = R.el("button", kelas, teks); b.type = "button"; b.dataset.aksi = aksi; return b; }
  function kalah() {
    var tanda = sesi, n = S.k * S.b, i, terbuka = n - I.tertutup(S) - 1, air = n - S.n;
    tamat = true; R.hapus(K_SIMPAN); kata(""); segar(); tutupAlat();
    for (i = 0; i < n; i++) if ((S.kail[i] && !S.tanda[i]) || (S.tanda[i] && !S.kail[i])) {
      gambarSel(i, true); if (S.kail[i]) hidupkan(elS[i], i === S.kena ? "rk-sentak" : "rk-timbul", i === S.kena ? 0 : 250 + jarak(i, S.kena) * 70, 900);
    }
    hidupkan(elPapan, "rk-guncang", 0, 450); R.Bunyi.salah(); setTimeout(function () { if (tanda === sesi) R.Bunyi.kalah(); }, 350);
    tunggu(diam() ? 0 : R.ringan() ? 250 : 1500).then(function () {
      if (tanda !== sesi) return;
      var lagi;
      kartu(function (k) {
        lagi = tombol("btn gold", "Coba lagi papan ini", "coba");
        k.append(R.el("h2", "", "Kena kail"), R.el("p", "", terbuka + " dari " + air + " petak air sudah terbuka."),
          R.el("p", "small muted", "Coba lagi papan ini tidak memakai jatah main. Menangnya tidak dihitung untuk Skor Juara."),
          lagi, tombol("btn ghost sm", "Papan baru", "lagi"), tombol("btn ghost sm", "Ganti tingkat", "lobi"));
      });
      R.umumkan("Kena kail. " + terbuka + " dari " + air + " petak air sudah terbuka.");
      lagi.focus({ preventScroll: true });
    });
  }
  function menang(asal) {
    var tanda = sesi, n = S.k * S.b, i, rek = R.muat(K_REKOR) || {}, r = rek[S.tingkat] || { main: 0, terbaik: 0 };
    var rekor = !S.ulang && (!r.terbaik || S.detik < r.terbaik);
    if (!S.ulang) { r.main++; if (rekor) r.terbaik = S.detik; rek[S.tingkat] = r; R.simpan(K_REKOR, rek); }
    tamat = true; R.hapus(K_SIMPAN); kata("");
    // semua kail diberi pelampung, lalu ombak dari petak terakhir ke seluruh kolam
    for (i = 0; i < n; i++) {
      if (S.kail[i] && !S.tanda[i]) { S.tanda[i] = 1; gambarSel(i); hidupkan(elS[i], "rk-celup", 200 + jarak(i, asal) * 60, 500); }
      hidupkan(elS[i], "rk-ombak", 150 + jarak(i, asal) * 60, 800);
    }
    segar(); tutupAlat(); hidupkan(elPapan.parentNode, "rk-menang", 0, 1900);
    tunggu(diam() ? 0 : R.ringan() ? 250 : 1300).then(function () {
      if (tanda !== sesi) return;
      var lagi, kotak = kartu(function (k) {
        lagi = tombol("btn gold", "Main lagi", "lagi");
        k.append(R.el("h2", "", "Kolam aman"), R.el("p", "gm-skor", jam(S.detik)), R.el("p", "", "Semua petak air terbuka. Petunjuk " + S.petunjuk + " kali."),
          R.el("p", "small muted", "Tingkat " + LEVEL[S.tingkat] + (S.ulang ? ". Menang lewat coba lagi, jadi tidak dihitung untuk Skor Juara." : rekor ? ". Ini waktu terbaikmu." : ". Waktu terbaikmu " + jam(r.terbaik) + ".")),
          lagi, tombol("btn ghost sm", "Ganti tingkat", "lobi"));
      });
      R.umumkan("Kolam aman. Selesai dalam " + Math.floor(S.detik / 60) + " menit " + (S.detik % 60) + " detik, petunjuk " + S.petunjuk + " kali.");
      R.rayakan(kotak); if (!S.ulang) R.juara(ID, S.tingkat, kotak);
      lagi.focus({ preventScroll: true });
    });
  }

  /* ---------- waktu: mulai sesudah ketukan pertama, hanya berjalan saat papan terlihat ---------- */
  setInterval(function () {
    if (view !== "main" || !S || tamat || !S.kail || document.hidden || document.querySelector("dialog[open]")) return;
    S.detik++; elWaktu.textContent = jam(S.detik);
    if (S.detik % 5 === 0) simpan();
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) simpan(); });
  window.addEventListener("pagehide", simpan);

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // papan kecil 5 x 3: "~" air, angka, "" air jernih, "P" pelampung, "K" kail; sorot = petak bergaris emas
  function mini(a, sorot) {
    var s = "", i, x, y, v;
    for (i = 0; i < 15; i++) {
      x = 60 + (i % 5) * 40; y = 30 + Math.floor(i / 5) * 40; v = a[i];
      s += '<rect class="' + (v === "~" || v === "P" || v === "K" ? "tu-air" : "tu-buka") + (i === sorot ? " tu-sorot" : "") + '" x="' + x + '" y="' + y + '" width="40" height="40"/>';
      if (v === "P" || v === "K") s += '<g transform="translate(' + (x + 6) + " " + (y + 6) + ')">' + (v === "P" ? PELAMPUNG : KAIL).replace("<svg ", '<svg width="28" height="28" ') + '</g>';
      else if (v && v !== "~") s += '<text class="rk-n' + v + '" x="' + (x + 20) + '" y="' + (y + 29) + '">' + v + '</text>';
    }
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '<rect class="tu-bingkai" x="60" y="30" width="200" height="120"/></svg>';
  }
  var TUTOR = [
    { judul: "Ketuk air untuk membukanya", teks: "Ketukan pertama selalu aman. Angka di sebuah petak memberi tahu berapa kail yang bersembunyi di delapan petak sekelilingnya.",
      gambar: mini(["~", "~", "~", "~", "~", "1", "1", "2", "~", "~", "", "", "1", "~", "~"], 3) },
    { judul: "Tandai kail dengan pelampung", teks: "Yakin ada kail di sebuah petak? Pindah ke Tandai lalu ketuk petaknya, atau tekan lama petak itu. Pelampung menjaga supaya petaknya tidak terbuka tanpa sengaja.",
      gambar: mini(["~", "~", "P", "~", "~", "1", "1", "2", "~", "~", "", "", "1", "~", "~"], 2) },
    { judul: "Buka semua air tanpa kena kail", teks: "Kalau pelampung di sekeliling sebuah angka sudah pas, ketuk angkanya untuk membuka sisanya sekaligus. Buntu? Petunjuk menunjukkan petak yang aman.",
      gambar: mini(["1", "1", "P", "2", "~", "1", "1", "2", "3", "K", "", "", "1", "P", "~"], 7) }
  ];

  /* ---------- peristiwa ---------- */
  // tekan lama = tandai. Ketukan sesudahnya (click dari jari yang sama) dilewati.
  var tekan = null, lewati = -1, lewatiSampai = 0, jenis = "";
  function batalTekan() { if (tekan) { clearTimeout(tekan.t); tekan = null; } }
  app.addEventListener("pointerdown", function (e) {
    jenis = e.pointerType; batalTekan();
    var s = view === "main" && !tamat && e.button === 0 && e.target.closest(".rk-sel"); if (!s) return;
    var i = +s.dataset.i; if (S.buka[i]) return;
    tekan = { x: e.clientX, y: e.clientY, t: setTimeout(function () { tekan = null; lewati = i; lewatiSampai = Date.now() + 900; ketuk(i, true); }, 430) };
  });
  app.addEventListener("pointermove", function (e) { if (tekan && Math.abs(e.clientX - tekan.x) + Math.abs(e.clientY - tekan.y) > 12) batalTekan(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { app.addEventListener(n, batalTekan); });
  app.addEventListener("contextmenu", function (e) {
    var s = view === "main" && e.target.closest(".rk-sel"); if (!s) return;
    e.preventDefault(); if (jenis === "mouse") { batalTekan(); ketuk(+s.dataset.i, true); }
  });
  app.addEventListener("click", function (e) {
    if (view === "main") {
      var s = e.target.closest(".rk-sel");
      if (s) { var i = +s.dataset.i; if (i === lewati && Date.now() < lewatiSampai) { lewati = -1; return; } ketuk(i); return; }
      var m = e.target.closest("[data-mode]");
      if (m) { mode = m.dataset.mode; R.Bunyi.tik(); kata(mode === "tandai" ? "Tandai menyala: ketukan memasang atau melepas pelampung." : ""); segar(); R.umumkan(mode === "tandai" ? pesan : "Buka menyala."); return; }
    }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { S = d; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Ganti dengan papan baru? Papan ini ditinggalkan.", "Papan baru", "Batal").then(function (ya) { if (ya && S) baruLewatGerbang(S.tingkat); });
    else if (a === "lagi") baruLewatGerbang(S.tingkat);
    else if (a === "coba") { S = I.ulang(S); tamat = false; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); kata("Papan yang sama, kailnya di tempat yang sama."); }
    else if (a === "lobi") history.back();
  });
  // papan ketik: panah = pindah petak, Enter/Spasi = ketuk (bawaan tombol), F = pasang atau lepas pelampung
  document.addEventListener("keydown", function (e) {
    if (view !== "main" || tamat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    var di = document.activeElement && document.activeElement.classList.contains("rk-sel");
    var arah = { ArrowUp: -S.k, ArrowDown: S.k, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (arah && di) {
      e.preventDefault();
      var k = kolom(kursor), j = kursor + arah;
      if ((arah === -1 && k === 0) || (arah === 1 && k === S.k - 1) || j < 0 || j >= S.k * S.b) return;
      pindahKursor(j, true);
    } else if ((e.key === "f" || e.key === "F") && di) { e.preventDefault(); ketuk(kursor, true); }
  });
  app.addEventListener("focusin", function (e) { var s = view === "main" && e.target.closest(".rk-sel"); if (s && +s.dataset.i !== kursor) pindahKursor(+s.dataset.i); });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan tingkat; papan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
