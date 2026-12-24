/* Geser Kolam: tampilan dan alur main. Aturan, acakan, dan penyelesai ada di inti.js (GeserInti), rangka bersama di ../game-bersama/rangka.js.
   Gambar keping = gambar merek yang sudah ada (assets/koi, assets/logo.png) dipotong dengan background-position di geser.css; tidak ada koi yang digambar ulang.
   Keping paling kecil 51 px (5 x 5 di HP diputar), jadi tidak perlu pengganti ketukan. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.GeserInti, app = document.getElementById("app");
  /* Arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti bingkai papan. Efek gerak membuat tiap geseran lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".gk-bingkai", tipis: true,
    grup: [{ kunci: "gk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "gk-efek", daftar: KOS.EFEK } });
  var ID = "geser-kolam", JUDUL = "Geser Kolam";
  var K_SIMPAN = "gk-simpan", K_REKOR = "gk-rekor", K_TUTOR = "gk-tutor", K_ATUR = "gk-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var S = null, view = "lobi", sesi = 0, tamat = false, pesan = "", hIntip = 0, hPetunjuk = 0;
  var elK = [], elPapan, elWaktu, elLangkah, elPesan;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };
  var jam = function (d) { var m = Math.floor(d / 60), s = d % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; };
  var BINTANG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8L2.2 9.3l6.9-.8z"/></svg>';

  /* ---------- simpan ---------- */
  function simpan() { if (S && view === "main" && !tamat) R.simpan(K_SIMPAN, I.simpanan(S)); }
  function muatSimpan() { var s = I.dariSimpanan(R.muat(K_SIMPAN)); return s && !I.selesai(s) ? s : null; }
  function benih() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  // Angka: bawaan nyala di Sulit; pilihan pemain per tingkat disimpan (hanya true/false yang diterima)
  function angkaNyala(t) { var a = R.muat(K_ATUR), v = a && typeof a === "object" ? a[t] : null; return typeof v === "boolean" ? v : t === "sulit"; }
  function setAngka(t, v) { var a = R.muat(K_ATUR), b = {}; Object.keys(LEVEL).forEach(function (k) { if (a && typeof a[k] === "boolean") b[k] = a[k]; }); b[t] = v; R.simpan(K_ATUR, b); }
  function rekorSah(r) { return r && Number.isInteger(r.terbaik) && r.terbaik > 0 && [1, 2, 3].indexOf(r.bintang) >= 0 ? r : null; }

  /* ---------- lobi ---------- */
  function lobi() {
    simpan(); view = "lobi"; sesi++; S = null; tamat = false;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      LEVEL[d.tingkat] + " · " + d.langkah + " langkah · " + jam(d.detik) + "</span></button></div>";
    var KET = { mudah: "9 petak, 8 keping. Cocok untuk mulai.", sedang: "16 petak. Perlu sedikit siasat.", sulit: "25 petak. Nomor keping menyala supaya tidak tersesat." };
    var tingkat = Object.keys(LEVEL).map(function (k) {
      var r = rekorSah(rek[k]);
      return '<button type="button" class="btn' + (k === "mudah" ? "" : " ghost") + '" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] +
        (r ? " Terbaik " + r.terbaik + " langkah, " + r.bintang + " bintang." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Pilih tingkat</h2><div class="gm-pilih">' + tingkat + '</div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Bintang dan catatan langkah tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // Permainan baru (acakan baru) selalu lewat gerbang jatah. Lanjutkan dan Mulai ulang tidak.
  function acakBaru(level) {
    return R.gerbang(ID).then(function (boleh) { if (!boleh) return; S = I.baru(level, benih()); view = "main"; tamat = false; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); });
  }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) acakBaru(level); });
    else acakBaru(level);
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; tamat = false; pesan = ""; clearTimeout(hIntip); clearTimeout(hPetunjuk);
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var n = S.n, kep = "", v, angka = angkaNyala(S.tingkat);
    // tiap keping membawa potongan gambarnya sendiri: --hx/--hy = letak rumahnya, dipakai background-position
    for (v = 1; v < n * n; v++) kep += '<button type="button" class="gk-kep" data-v="' + v + '" style="--hx:' + ((v - 1) % n / (n - 1) * 100).toFixed(3) + '%;--hy:' + (Math.floor((v - 1) / n) / (n - 1) * 100).toFixed(3) + '%"><span class="gk-g"></span><b class="gk-no" aria-hidden="true">' + v + '</b></button>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan tingkat" }) +
      '<div class="gk-meja">' +
      '<p class="gk-status"><span>' + LEVEL[S.tingkat] + '</span><span id="gk-langkah"></span><span id="gk-waktu" aria-label="Waktu"></span></p>' +
      '<section class="card gm-hasil" id="gk-hasil" hidden></section>' +
      '<div class="gk-bingkai"><div class="gk-papan gk-t-' + S.tingkat + (angka ? " gk-angka" : "") + '" id="gk-papan" role="group" aria-label="Papan ' + n + ' kali ' + n + ' petak" style="--n:' + n + '">' + kep +
      '<div class="gk-utuh" aria-hidden="true"></div></div></div>' +
      '<div class="gk-sisi"><p class="gk-pesan small" id="gk-pesan"></p>' +
      '<div class="gm-alat" id="gk-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="angka" aria-pressed="' + angka + '">Angka</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="intip" aria-pressed="false">Lihat gambar</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="acak">Acakan baru</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div></div></div>';
    elPapan = document.getElementById("gk-papan"); elK = [];
    elPapan.querySelectorAll(".gk-kep").forEach(function (e) { elK[+e.dataset.v] = e; });
    elWaktu = document.getElementById("gk-waktu"); elLangkah = document.getElementById("gk-langkah"); elPesan = document.getElementById("gk-pesan");
    segar(); R.catat(ID);
  }
  // letak, tanda "sudah di tempatnya", dan label tiap keping
  function segar() {
    var n = S.n, i, v, e, h = S.papan.indexOf(0);
    for (i = 0; i < n * n; i++) {
      v = S.papan[i]; if (!v) continue; e = elK[v];
      e.dataset.i = i;
      e.style.transform = "translate(" + (i % n * 100) + "%," + (Math.floor(i / n) * 100) + "%)";
      e.classList.toggle("gk-pas", v === i + 1);
      var bisa = !tamat && (Math.floor(i / n) === Math.floor(h / n) || i % n === h % n);
      e.setAttribute("aria-disabled", bisa ? "false" : "true");
      e.setAttribute("aria-label", "Keping " + v + ", baris " + (Math.floor(i / n) + 1) + " kolom " + (i % n + 1) + (v === i + 1 ? ", sudah di tempatnya" : "") + (bisa ? ", bisa digeser" : ""));
    }
    elLangkah.textContent = S.langkah + " langkah"; elWaktu.textContent = jam(S.detik); elPesan.textContent = pesan;
    var u = app.querySelector('[data-aksi="urung"]'); if (u) u.disabled = !S.riwayat.length || tamat;
  }
  // kelas gerak sekali jalan; --d = jeda supaya kilau merambat seperti riak
  function hidupkan(e, kelas, jeda, lama) {
    if (!gerak()) return;
    e.classList.remove(kelas); void e.offsetWidth; e.style.setProperty("--d", (jeda || 0) + "ms"); e.classList.add(kelas);
    setTimeout(function () { e.classList.remove(kelas); }, (jeda || 0) + lama);
  }
  function tutupIntip() {
    clearTimeout(hIntip); if (!elPapan) return; elPapan.classList.remove("gk-intip");
    var b = app.querySelector('[data-aksi="intip"]'); if (b) b.setAttribute("aria-pressed", "false");
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); elK.forEach(function (e) { if (e) e.classList.remove("gk-petunjuk"); }); }

  /* ---------- alur main ---------- */
  function ketuk(i) {
    if (tamat || !S) return;
    tutupIntip();
    var sudahPas = {}, v, h = I.geser(S, i);
    if (!h.ok) {
      pesan = "Keping itu tidak sebaris dan tidak sekolom dengan lubang."; elPesan.textContent = pesan; R.Bunyi.tik(); R.umumkan(pesan);
      if (S.papan[i]) hidupkan(elK[S.papan[i]], "gk-goyang", 0, 380);
      return;
    }
    hapusPetunjuk();
    elK.forEach(function (e, w) { if (!e) return; sudahPas[w] = e.classList.contains("gk-pas"); e.classList.toggle("gk-akhir", h.pindah.indexOf(w) >= 0); });
    pesan = ""; segar(); R.Bunyi.taruh(h.pindah.length);
    var baruPas = h.pindah.filter(function (w) { return !sudahPas[w] && elK[w].classList.contains("gk-pas"); });
    h.pindah.forEach(function (w) { hidupkan(elK[w], "gk-luncur", 0, 420); });
    if (h.selesai) return selesai(h.pindah[h.pindah.length - 1]);
    if (baruPas.length) { baruPas.forEach(function (w, x) { hidupkan(elK[w], "gk-kilau", 150 + x * 70, 800); }); R.Bunyi.bagus(); }
    simpan();
  }
  function petunjuk() {
    if (tamat) return;
    tutupIntip(); hapusPetunjuk();
    var i = I.petunjuk(S); if (i < 0) return;
    var e = elK[S.papan[i]]; e.classList.add("gk-petunjuk");
    hPetunjuk = setTimeout(hapusPetunjuk, 4000);
    pesan = "Geser keping " + S.papan[i] + " yang bertanda. Petunjuk dipakai " + S.petunjuk + " kali."; elPesan.textContent = pesan;
    R.Bunyi.bagus(); R.umumkan(pesan); simpan(); e.focus({ preventScroll: true });
  }
  function urung() {
    if (tamat || !I.urungkan(S)) return;
    tutupIntip(); hapusPetunjuk(); elK.forEach(function (e) { if (e) e.classList.remove("gk-akhir"); });
    pesan = "Langkah terakhir dibatalkan."; segar(); R.Bunyi.tik(); simpan(); R.umumkan(pesan);
  }
  function gantiAngka(b) {
    var v = !elPapan.classList.contains("gk-angka"); elPapan.classList.toggle("gk-angka", v); b.setAttribute("aria-pressed", v);
    setAngka(S.tingkat, v); R.Bunyi.tik(); R.umumkan(v ? "Nomor keping tampil." : "Nomor keping disembunyikan.");
  }
  function intip(b) {
    var v = !elPapan.classList.contains("gk-intip"); tutupIntip();
    if (!v) return;
    elPapan.classList.add("gk-intip"); b.setAttribute("aria-pressed", "true"); R.Bunyi.tik();
    hIntip = setTimeout(tutupIntip, 3000);
  }
  function selesai(akhir) {
    var kotak = document.getElementById("gk-hasil"), tanda = sesi, n = S.n, bintang = I.bintang(S);
    var rek = R.muat(K_REKOR) || {}, lama = rekorSah(rek[S.tingkat]), rekor = !lama || S.langkah < lama.terbaik;
    rek[S.tingkat] = { terbaik: rekor ? S.langkah : lama.terbaik, bintang: Math.max(bintang, lama ? lama.bintang : 0) }; R.simpan(K_REKOR, rek);
    tamat = true; R.hapus(K_SIMPAN); pesan = ""; segar();
    // riak kilau dari keping terakhir ke seluruh papan, lalu celah antar keping menutup dan gambar utuh muncul
    var ia = +elK[akhir].dataset.i;
    elK.forEach(function (e) { if (!e) return; var i = +e.dataset.i; hidupkan(e, "gk-kilau", (Math.abs(Math.floor(i / n) - Math.floor(ia / n)) + Math.abs(i % n - ia % n)) * 70, 800); });
    elPapan.classList.add("gk-jadi");
    document.getElementById("gk-alat").hidden = true;
    tunggu(diam() ? 0 : R.ringan() ? 300 : 1500).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = "";
      var baris = R.el("p", "gk-bintang"), skor = R.el("p", "gm-skor", "0"), k;
      baris.setAttribute("role", "img"); baris.setAttribute("aria-label", bintang + " dari 3 bintang");
      for (k = 1; k <= 3; k++) { var b = R.el("span", k <= bintang ? "gk-b gk-b-isi" : "gk-b"); b.innerHTML = BINTANG; b.style.setProperty("--d", (k * 180) + "ms"); baris.appendChild(b); }
      kotak.append(R.el("h2", "", "Gambar utuh"), baris, skor,
        R.el("p", "", "langkah · waktu " + jam(S.detik) + (S.petunjuk ? " · Petunjuk " + S.petunjuk + " kali" : "")),
        R.el("p", "small muted", "Tingkat " + LEVEL[S.tingkat] + (rekor ? ". Ini langkah tersedikitmu." : ". Langkah tersedikitmu " + lama.terbaik + ".") + (S.petunjuk && bintang === 2 ? " Tanpa Petunjuk bisa dapat tiga bintang." : "")));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti tingkat");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false;
      hitungNaik(skor, S.langkah);
      R.umumkan("Gambar utuh dalam " + S.langkah + " langkah, " + Math.floor(S.detik / 60) + " menit " + (S.detik % 60) + " detik. " + bintang + " dari 3 bintang.");
      R.rayakan(kotak); R.juara(ID, S.tingkat, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }
  function hitungNaik(e, n) {
    if (!gerak()) { e.textContent = n; return; }
    var mulai = performance.now();
    (function langkah(t) { var p = Math.min(1, (t - mulai) / 800); e.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1 && e.isConnected) requestAnimationFrame(langkah); })(mulai);
  }

  /* ---------- waktu: hanya berjalan saat papan terlihat ---------- */
  setInterval(function () {
    if (view !== "main" || !S || tamat || document.hidden || document.querySelector("dialog[open]")) return;
    S.detik = Math.min(S.detik + 1, 360000); elWaktu.textContent = jam(S.detik);
    if (S.detik % 5 === 0) simpan();
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) simpan(); });
  window.addEventListener("pagehide", simpan);

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // papan 3 x 3 kecil: a = sembilan isi ("" lubang), sorot = petak bertanda emas, panah = [dari, ke]
  function mini(a, sorot, panah) {
    var s = "", i, x, y, pusat = function (k) { return [110 + (k % 3) * 50, 40 + Math.floor(k / 3) * 50]; };
    for (i = 0; i < 9; i++) {
      x = 85 + (i % 3) * 50; y = 15 + Math.floor(i / 3) * 50;
      if (a[i] === "") { s += '<rect class="tu-lubang" x="' + (x + 3) + '" y="' + (y + 3) + '" width="44" height="44" rx="6"/>'; continue; }
      s += '<rect class="tu-kep' + ((sorot || []).indexOf(i) >= 0 ? " tu-sorot" : "") + '" x="' + (x + 3) + '" y="' + (y + 3) + '" width="44" height="44" rx="6"/><text x="' + (x + 25) + '" y="' + (y + 35) + '">' + a[i] + '</text>';
    }
    if (panah) { var p = pusat(panah[0]), q = pusat(panah[1]); s += '<path class="tu-panah" d="M' + p[0] + " " + (p[1] + 14) + "L" + (q[0] - (q[0] > p[0] ? 12 : q[0] < p[0] ? -12 : 0)) + " " + (q[1] + 14 - (q[1] > p[1] ? 12 : 0)) + '"/>'; }
    return '<svg viewBox="0 0 320 180" aria-hidden="true"><rect class="tu-bingkai" x="82" y="12" width="156" height="156" rx="9"/>' + s + '</svg>';
  }
  var TUTOR = [
    { judul: "Ketuk keping, ia meluncur ke lubang", teks: "Ketuk keping di sebelah lubang. Kalau kamu mengetuk keping yang lebih jauh di baris atau kolom yang sama, satu deret ikut bergeser.",
      gambar: mini([1, 2, 3, 4, 5, 6, 7, "", 8], [6], [6, 7]) },
    { judul: "Susun sampai gambarnya utuh", teks: "Keping yang sudah di tempatnya diberi bingkai emas. Lupa gambarnya? Tekan Lihat gambar. Nyalakan Angka kalau lebih suka menyusun pakai nomor.",
      gambar: mini([1, 2, 3, 4, 5, 6, 7, 8, ""], [0, 1, 2, 3, 4, 5, 6, 7]) },
    { judul: "Makin sedikit langkah, makin banyak bintang", teks: "Buntu? Petunjuk menandai satu keping yang perlu digeser, dan Urungkan membatalkan langkah terakhir. Kalau memakai Petunjuk, bintangnya paling banyak dua.",
      gambar: mini([1, 2, 3, 4, "", 6, 7, 5, 8], [7], [7, 4]) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") { var k = e.target.closest(".gk-kep"); if (k) { ketuk(+k.dataset.i); return; } }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { S = d; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "angka") gantiAngka(b);
    else if (a === "intip") intip(b);
    else if (a === "ulang") R.tanya("Mulai ulang dari acakan yang sama? Langkah dan waktu kembali ke nol.", "Mulai ulang", "Batal").then(function (ya) { if (ya && S) { S = I.ulang(S); R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); } });
    else if (a === "acak") R.tanya("Ganti dengan acakan baru? Permainan ini tidak bisa dilanjutkan lagi.", "Acakan baru", "Batal").then(function (ya) { if (ya && S) acakBaru(S.tingkat); });
    else if (a === "lagi") acakBaru(S.tingkat);
    else if (a === "lobi") history.back();
  });
  // papan ketik: panah menggeser keping di sebelah lubang ke arah panah
  document.addEventListener("keydown", function (e) {
    if (view !== "main" || tamat || !S || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    var n = S.n, h = S.papan.indexOf(0), i = { ArrowLeft: h % n < n - 1 ? h + 1 : -1, ArrowRight: h % n > 0 ? h - 1 : -1, ArrowUp: h + n < n * n ? h + n : -1, ArrowDown: h - n }[e.key];
    if (i === undefined) return;
    e.preventDefault(); if (i >= 0) ketuk(i);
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
