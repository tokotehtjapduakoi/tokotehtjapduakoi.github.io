/* Congklak Koi: tampilan dan alur main. Aturan ada di inti.js (CkInti), rangka bersama di ../game-bersama/rangka.js.
   Tata letak tegak: kolom kiri = lubang pemain 0 (atas ke bawah 0..6), lumbungnya di bawah (7);
   kolom kanan = lubang pemain 1 (atas ke bawah 14..8), lumbungnya di atas (15). Lubang seberang selalu bersebelahan. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.CkInti, app = document.getElementById("app");
  /* Set papan + arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Set papan mengganti biji dan bentuk lubang, arena mengganti warna papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".ck-papan",
    grup: [{ kunci: "ck-set", awalan: "ck-set-", sebutan: "Set papan", daftar: [
      { id: "kerikil", nama: "Kerikil Kolam", tingkat: "Bawaan", butuh: 0, efek: "Kerikil krem di lubang air." },
      { id: "kopi", nama: "Biji Kopi", tingkat: "Bagus", butuh: 3, efek: "Biji kopi sangrai di papan kayu berlubang kotak." },
      { id: "kerang", nama: "Kerang Gading", tingkat: "Langka", butuh: 30, efek: "Kerang asli congklak di papan ukir berlubang daun." }
    ], contoh: function () { return '<b class="ck-lubang ck-contoh"><span class="ck-biji"><i></i><i></i><i></i></span></b><b class="ck-lubang ck-contoh"><span class="ck-biji"><i></i><i></i><i></i><i></i><i></i></span></b>'; } },
      { kunci: "ck-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "ck-efek", daftar: KOS.EFEK } });
  var K_SIMPAN = "ck-simpan", K_REKOR = "ck-rekor", K_TUTOR = "ck-tutor", K_CEPAT = "ck-cepat";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var G = null;            // { mode: "komputer"|"berdua", level, state, riwayat: [] }
  var view = "lobi", sibuk = false, lewati = false, sesi = 0, cepat = R.muat(K_CEPAT) === 1, pesan = "";
  var penabur = -1; // pemain yang bijinya sedang ditabur (-1 = tidak ada); sorotan giliran mengikuti dia sampai gerak selesai
  var els = [], tangan = null, elStatus = null, elPesan = null;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- teks ---------- */
  function nama(p) { return G.mode === "komputer" ? (p === 0 ? "Kamu" : "Komputer") : "Pemain " + (p + 1); }
  function punya(p) { return G.mode === "komputer" ? (p === 0 ? "lumbungmu" : "lumbung komputer") : "lumbung Pemain " + (p + 1); }
  function kalimat(h, p) {
    var t = "";
    if (h.hasil === "lagi") t = (G.mode === "komputer" && p === 0 ? "Kamu main lagi" : nama(p) + " main lagi") + ": biji terakhir masuk " + punya(p) + ".";
    else if (h.hasil === "tembak") { var j = h.jejak[h.jejak.length - 1]; t = "Tembak! " + j.n + " biji masuk " + punya(p) + "."; }
    else if (h.hasil === "ganti") t = "Biji terakhir jatuh di lubang kosong lawan.";
    if (h.lewat) t += " " + nama(1 - h.state.giliran) + " tidak punya biji, jadi gilirannya dilewati.";
    return t;
  }
  function teksGiliran() {
    if (G.state.selesai) return "Permainan selesai";
    if (G.mode === "komputer") return G.state.giliran === 0 ? "Giliranmu. Pilih satu lubang yang bergaris emas." : "Giliran komputer";
    var datar = matchMedia("(orientation:landscape) and (max-height:520px)").matches; // sama dengan aturan di congklak.css
    return "Giliran Pemain " + (G.state.giliran + 1) + (G.state.giliran === 0 ? (datar ? " (baris bawah)" : " (kolom kiri)") : (datar ? " (baris atas)" : " (kolom kanan)"));
  }

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, state: G.state, riwayat: G.riwayat.slice(-30) }); }
  function muatSimpan() {
    var s = R.muat(K_SIMPAN);
    if (!s || s.v !== 1 || !s.state || !Array.isArray(s.state.lubang) || s.state.lubang.length !== 16 || s.state.selesai) return null;
    if (s.state.lubang.reduce(function (a, b) { return a + (b | 0); }, 0) !== 98) return null; // simpanan rusak atau diubah: abaikan
    if (s.mode !== "komputer" && s.mode !== "berdua") return null;
    if (!LEVEL[s.level]) s.level = "sedang";
    s.riwayat = Array.isArray(s.riwayat) ? s.riwayat : [];
    return s;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; lewati = true; sibuk = false; penabur = -1; G = null;
    var s = muatSimpan(), rek = R.muat(K_REKOR) || {};
    var lanjut = s ? '<button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (s.mode === "komputer" ? "Lawan komputer, " + LEVEL[s.level] : "Berdua di satu HP") + " · " + s.state.lubang[7] + " lawan " + s.state.lubang[15] + '</span></button>' : "";
    var tombolLevel = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], ket = { mudah: "Untuk yang baru belajar.", sedang: "Komputer menghitung tiga langkah.", sulit: "Komputer menghitung lima langkah." }[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + ket + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala("Congklak Koi") +
      '<section class="gm-lobi">' + (lanjut ? '<div class="gm-pilih">' + lanjut + '</div>' : "") +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + tombolLevel + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Duduk berhadapan, HP di tengah.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial("Congklak Koi", TUTOR); }
  }

  function mulai(mode, level) {
    var baru = function () { R.gerbang("congklak").then(function (boleh) { if (!boleh) return; G = { mode: mode, level: level || "sedang", state: I.awal(), riwayat: [] }; pesan = ""; simpan(); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baru(); });
    else baru();
  }

  /* ---------- papan ---------- */
  function lubangHTML(i, baris, sisi) {
    return '<button type="button" class="ck-lubang ck-s' + sisi + '" data-i="' + i + '" style="--r:' + baris + '"><span class="ck-biji" aria-hidden="true"></span><b class="ck-n"></b></button>';
  }
  function lumbungHTML(i, p) {
    return '<div class="ck-lumbung ck-l' + p + '" data-i="' + i + '"><img src="../../assets/koi/' + (p === 0 ? "logo-koi-terang" : "logo-koi-gelap") + '.webp" alt="" width="64" height="64">' +
      '<span class="ck-lnama"></span><b class="ck-n"></b></div>';
  }
  function bukaMain() {
    view = "main"; sesi++; lewati = false; sibuk = false; penabur = -1;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var baris = "";
    for (var r = 0; r < 7; r++) baris += lubangHTML(r, r, 0) + lubangHTML(14 - r, r, 1);
    app.innerHTML = R.kepala("Congklak Koi", { balik: "#", label: "Kembali ke pilihan main" }) +
      '<p class="ck-status" id="ck-status"></p>' +
      '<section class="card gm-hasil" id="ck-hasil" hidden></section>' +
      '<div class="ck-papan" id="ck-papan">' + lumbungHTML(15, 1) + baris + lumbungHTML(7, 0) + '<div class="ck-tangan" id="ck-tangan" aria-hidden="true"></div></div>' +
      '<p class="ck-pesan small" id="ck-pesan"></p>' +
      '<div class="gm-alat" id="ck-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      (G.mode === "komputer" ? '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' : "") +
      '<button type="button" class="btn ghost sm" data-aksi="cepat" aria-pressed="' + cepat + '">Cepat</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="lewati" hidden>Lewati gerak</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div>';
    els = []; app.querySelectorAll("[data-i]").forEach(function (e) { els[+e.dataset.i] = e; });
    tangan = document.getElementById("ck-tangan"); elStatus = document.getElementById("ck-status"); elPesan = document.getElementById("ck-pesan");
    els[7].querySelector(".ck-lnama").textContent = G.mode === "komputer" ? "Lumbungmu" : "Lumbung Pemain 1";
    els[15].querySelector(".ck-lnama").textContent = G.mode === "komputer" ? "Lumbung komputer" : "Lumbung Pemain 2";
    R.catat("congklak");
    segar(); status();
    if (G.state.selesai) selesai(true);
    else if (G.mode === "komputer" && G.state.giliran === 1) giliranKomputer();
  }
  // Gambar ulang satu kotak (lubang atau lumbung) dari jumlah biji n.
  function isi(i, n) {
    var e = els[i]; e.querySelector(".ck-n").textContent = n;
    var wadah = e.querySelector(".ck-biji"); if (!wadah) return;
    var mau = Math.min(n, 12);
    while (wadah.children.length > mau) wadah.lastChild.remove();
    while (wadah.children.length < mau) wadah.appendChild(document.createElement("i"));
    e.classList.toggle("ck-kosong", n === 0);
  }
  function segar(lubang) {
    var l = lubang || G.state.lubang, sah = sibuk || lubang ? [] : I.langkahSah(G.state);
    for (var i = 0; i < 16; i++) {
      isi(i, l[i]);
      if (i === 7 || i === 15) { els[i].classList.toggle("ck-aktif", (penabur >= 0 || !G.state.selesai) && (penabur >= 0 ? penabur : G.state.giliran) === (i === 7 ? 0 : 1)); continue; }
      var p = I.milik(i), boleh = sah.indexOf(i) >= 0 && !(G.mode === "komputer" && p === 1);
      els[i].setAttribute("aria-disabled", boleh ? "false" : "true"); els[i].classList.toggle("ck-boleh", boleh); // tetap bisa difokus supaya jumlah biji lawan terbaca pembaca layar
      els[i].setAttribute("aria-label", "Lubang " + ((p === 0 ? i : i - 8) + 1) + " " + (G.mode === "komputer" ? (p === 0 ? "milikmu" : "milik komputer") : "Pemain " + (p + 1)) + ", " + l[i] + " biji");
    }
    var u = app.querySelector('[data-aksi="urung"]'); if (u) u.disabled = sibuk || !G.riwayat.length;
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || G.state.selesai || (G.mode === "komputer" && G.state.giliran === 1);
  }
  function status(teks) {
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elStatus.classList.toggle("ck-g1", penabur >= 0 ? penabur === 1 : !G.state.selesai && G.state.giliran === 1);
  }

  /* ---------- animasi tabur: satu "tangan" berjalan dari lubang ke lubang ---------- */
  function animasikan(jejak, awal, p, tanda) {
    var l = awal.slice(), papan = document.getElementById("ck-papan");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve(); // kurangi gerakan: langsung ke hasil
    // di lumbung tangan mendarat di gambar koi, bukan di atas tulisan
    var kotak = papan.getBoundingClientRect(), pusat = els.map(function (e) { var r = (e.querySelector("img") || e).getBoundingClientRect(); return [r.left - kotak.left + r.width / 2, r.top - kotak.top + r.height / 2]; });
    var nTaruh = jejak.filter(function (j) { return j.jenis === "taruh"; }).length;
    var d = cepat || R.ringan() ? 90 : 210; if (nTaruh * d > 9000) d = Math.max(40, 9000 / nTaruh); // rentetan panjang dipercepat, maksimal ±9 detik
    var pindah = function (i) { tangan.style.transform = "translate(" + pusat[i][0] + "px," + pusat[i][1] + "px)"; };
    var pop = function (e) { if (!R.ringan() && e.animate) e.animate([{ transform: "scale(1.07)" }, { transform: "scale(1)" }], { duration: 200, easing: "cubic-bezier(.16,1,.3,1)" }); };
    var tombol = app.querySelector('[data-aksi="lewati"]'); if (tombol) tombol.hidden = nTaruh < 12;
    tangan.style.transitionDuration = "0ms"; pindah(jejak[0].dari); tangan.classList.add("ck-nampak");
    // Biji yang tampak jatuh ke lubang dan terbang ke lumbung. Hanya hiasan: tidak ditunggu, dilewati di mode ringan.
    var biji = function (x, y, gerak, lama, tunda) {
      if (R.ringan() || !papan.animate) return;
      var b = R.el("span", "ck-biji ck-terbang"); b.setAttribute("aria-hidden", "true"); b.innerHTML = "<i></i>"; b.style.left = x + "px"; b.style.top = y + "px"; papan.append(b);
      b.animate(gerak, { duration: lama, delay: tunda || 0, easing: "cubic-bezier(.4,0,.5,1)", fill: "both" }).onfinish = function () { b.remove(); };
    };
    var riak = function (e, kelas) { if (R.ringan()) return; var c = R.el("span", "ck-riak " + (kelas || "")); c.setAttribute("aria-hidden", "true"); e.append(c); setTimeout(function () { c.remove(); }, 700); };
    var jatuh = function (i) { biji(pusat[i][0], pusat[i][1], [{ transform: "translateY(-30px) scale(1.5)", opacity: 1 }, { transform: "translateY(3px) scale(1.1)", opacity: 1, offset: .75 }, { transform: "none", opacity: 0 }], 240); if (d > 100) riak(els[i]); };
    var tembak = function (j) { // biji dari dua lubang melengkung ke lumbung, paling banyak dua belas
      var ke = pusat[I.LUMBUNG[p]], m = Math.min(12, j.n), i;
      riak(els[j.ke], "ck-letus"); riak(els[j.lawan], "ck-letus");
      for (i = 0; i < m; i++) { var a = pusat[i ? j.lawan : j.ke], dx = ke[0] - a[0], dy = ke[1] - a[1], s = (i % 3 - 1) * 26;
        biji(a[0], a[1], [{ transform: "scale(1)", opacity: 1 }, { transform: "translate(" + (dx * .45 + s) + "px," + (dy * .45 - 26) + "px) scale(2) rotate(160deg)", opacity: 1, offset: .5 }, { transform: "translate(" + dx + "px," + dy + "px) scale(1.2) rotate(320deg)", opacity: 1 }], 430, i * 15); }
    };
    var k = 0, dalam = 0, n = 0;
    function satu() {
      if (lewati || tanda !== sesi || n >= jejak.length) { tangan.classList.remove("ck-nampak"); if (tombol) tombol.hidden = true; return Promise.resolve(); }
      var j = jejak[n++];
      if (j.jenis === "ambil") {
        l[j.dari] = 0; dalam = j.n; pindah(j.dari); isi(j.dari, 0); tangan.textContent = dalam; R.Bunyi.tik();
        return tunggu(d * 1.3).then(function () { tangan.style.transitionDuration = Math.round(d * 0.85) + "ms"; return satu(); });
      }
      if (j.jenis === "taruh") {
        pindah(j.ke);
        return tunggu(d).then(function () { if (tanda !== sesi) return; l[j.ke]++; dalam--; isi(j.ke, l[j.ke]); tangan.textContent = dalam; R.Bunyi.taruh(k++); pop(els[j.ke]); jatuh(j.ke); return satu(); });
      }
      // tembak
      els[j.ke].classList.add("ck-tembak"); els[j.lawan].classList.add("ck-tembak"); tembak(j); R.Bunyi.bagus(); tangan.classList.remove("ck-nampak");
      return tunggu(620).then(function () {
        if (tanda !== sesi) return;
        els[j.ke].classList.remove("ck-tembak"); els[j.lawan].classList.remove("ck-tembak");
        l[j.ke] = 0; l[j.lawan] = 0; l[I.LUMBUNG[p]] += j.n; isi(j.ke, 0); isi(j.lawan, 0); isi(I.LUMBUNG[p], l[I.LUMBUNG[p]]); pop(els[I.LUMBUNG[p]]);
        return satu();
      });
    }
    return satu();
  }

  /* ---------- alur main ---------- */
  function langkah(i, dariKomputer) {
    if (sibuk || !G || G.state.selesai) return;
    if (I.langkahSah(G.state).indexOf(i) < 0 || (G.mode === "komputer" && G.state.giliran === 1 && !dariKomputer)) { R.Bunyi.salah(); return; }
    var p = G.state.giliran, sebelum = G.state.lubang, tanda = sesi;
    if (G.mode === "komputer" && p === 0) G.riwayat.push(G.state);
    var h = I.main(G.state, i);
    G.state = h.state; sibuk = true; lewati = false; penabur = p; simpan();   // disimpan dulu: menutup aplikasi di tengah gerak tidak menghilangkan langkah
    hapusPetunjuk(); segar(sebelum); status(nama(p) === "Kamu" ? "Menabur biji…" : nama(p) + " menabur biji…");
    animasikan(h.jejak, sebelum, p, tanda).then(function () {
      if (tanda !== sesi) return;
      sibuk = false; penabur = -1; pesan = kalimat(h, p); segar(); status(); R.umumkan(pesan + " " + teksGiliran());
      if (h.hasil === "lagi") R.Bunyi.bagus();
      if (G.state.selesai) return selesai();
      if (G.mode === "komputer" && G.state.giliran === 1) giliranKomputer();
    });
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; segar(); status("Komputer memilih lubang…");
    tunggu(R.ringan() ? 350 : 750).then(function () {
      if (tanda !== sesi || !G) return;
      var i = I.pilihKomputer(G.state, G.level); sibuk = false; langkah(i, true);
    });
  }
  var hPetunjuk = 0;
  function hapusPetunjuk() { clearTimeout(hPetunjuk); els.forEach(function (e) { e && e.classList.remove("ck-petunjuk"); }); }
  function petunjuk() {
    if (sibuk || G.state.selesai) return;
    var i = I.petunjuk(G.state); if (i == null) return;
    hapusPetunjuk(); els[i].classList.add("ck-petunjuk"); R.Bunyi.tik(); els[i].focus({ preventScroll: true });
    R.umumkan("Coba lubang " + ((I.milik(i) === 0 ? i : i - 8) + 1) + ".");
    hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }
  function urung() {
    if (sibuk || !G.riwayat.length) return;
    G.state = G.riwayat.pop(); pesan = "Langkah terakhirmu dibatalkan."; simpan(); document.getElementById("ck-hasil").hidden = true;
    document.getElementById("ck-alat").hidden = false; elStatus.hidden = false; segar(); status(); R.Bunyi.tik(); R.umumkan(pesan);
  }
  function selesai(diam) {
    var a = G.state.lubang[7], b = G.state.lubang[15], w = I.pemenang(G.state), kotak = document.getElementById("ck-hasil");
    var judul = w === -1 ? "Seri" : G.mode === "komputer" ? (w === 0 ? "Kamu menang" : "Komputer menang") : "Pemain " + (w + 1) + " menang";
    var ket = w === -1 ? "Dua lumbung sama penuh." : G.mode === "komputer" && w === 1 ? "Selisih " + (b - a) + " biji. Coba sekali lagi?" : "Selisih " + Math.abs(a - b) + " biji.";
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "gm-skor", a + " : " + b), R.el("p", "small muted", ket));
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
    kotak.hidden = false; document.getElementById("ck-alat").hidden = true; pesan = ""; status("Permainan selesai"); elStatus.hidden = true;
    R.hapus(K_SIMPAN);
    if (diam) return;
    if (G.mode === "komputer") {
      var rek = R.muat(K_REKOR) || {}, r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 0) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    R.umumkan(judul + ". " + a + " lawan " + b + ".");
    if (G.mode === "komputer" && w === 1) R.hibur(kotak); else R.rayakan(kotak); if (G.mode === "komputer" && w === 0) R.juara("congklak", G.level, kotak);
    lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
  }

  /* ---------- tutorial 3 langkah (gambar tetap dari kode) ---------- */
  function mini(isiSvg) {
    return '<svg viewBox="0 0 320 180" role="img" aria-hidden="true"><rect width="320" height="180" fill="none"/>' + isiSvg + '</svg>';
  }
  var kolam = function (x, y, w, h, kelas) { return '<rect class="' + (kelas || "tk") + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '"/>'; };
  var biji = function (x, y, n) { var s = ""; for (var i = 0; i < n; i++) s += '<circle class="tb" cx="' + (x + (i % 4) * 13) + '" cy="' + (y + Math.floor(i / 4) * 12) + '" r="5"/>'; return s; };
  var panah = function (d) { return '<path class="tp" d="' + d + '" marker-end="url(#tpk)"/>'; };
  var DEFS = '<defs><marker id="tpk" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="tpk"/></marker></defs>';
  var TUTOR = [
    { judul: "Ambil satu lubang, tabur satu-satu", teks: "Pilih lubang di sisimu, bijinya ditabur memutar.", rinci: ["Satu biji untuk tiap lubang, ke arah lumbungmu.", "Lumbung lawan dilewati."],
      gambar: mini(DEFS + kolam(30, 30, 110, 34, "tk tka") + kolam(30, 74, 110, 34) + kolam(30, 118, 110, 34) + kolam(180, 30, 110, 34) + kolam(180, 74, 110, 34) + kolam(180, 118, 110, 34) +
        biji(62, 42, 4) + biji(62, 91, 1) + biji(62, 135, 1) + panah("M150 47C168 60 168 78 150 91") + panah("M150 95C168 108 168 122 150 135")) },
    { judul: "Biji terakhir masuk lumbung: main lagi", teks: "Biji terakhir di lumbungmu berarti kamu jalan lagi.", rinci: ["Kalau jatuh di lubang yang ada isinya, isinya diambil dan ditabur terus."],
      gambar: mini(DEFS + kolam(40, 24, 240, 34) + kolam(40, 68, 110, 34) + kolam(170, 68, 110, 34) + kolam(40, 122, 240, 40, "tk tka") + biji(70, 80, 2) + biji(120, 137, 5) + panah("M95 104C95 114 110 118 130 124")) },
    { judul: "Jatuh di lubangmu yang kosong: tembak", teks: "Semua biji di lubang seberangnya jadi milikmu.", rinci: ["Berlaku kalau biji terakhir jatuh di lubang kosong milikmu.", "Lumbung paling penuh di akhir, menang."],
      gambar: mini(DEFS + kolam(30, 40, 110, 40, "tk tka") + kolam(180, 40, 110, 40, "tk tkm") + kolam(60, 112, 200, 44) + biji(78, 60, 1) + biji(205, 54, 7) + panah("M235 84C235 104 215 116 190 124") + panah("M85 84C85 104 105 116 130 124")) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var l = e.target.closest(".ck-lubang"); if (l && view === "main") { langkah(+l.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") mulai("komputer", b.dataset.level);
    else if (a === "berdua") mulai("berdua");
    else if (a === "lanjut") { var s = muatSimpan(); if (s) { G = { mode: s.mode, level: s.level, state: s.state, riwayat: s.riwayat }; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial("Congklak Koi", TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "lewati") lewati = true;
    else if (a === "cepat") { cepat = !cepat; R.simpan(K_CEPAT, cepat ? 1 : 0); b.setAttribute("aria-pressed", cepat); R.Bunyi.tik(); }
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Papan sekarang hilang.", "Mulai ulang", "Batal").then(function (ya) { if (ya) R.gerbang("congklak").then(function (boleh) { if (!boleh) return; var m = G.mode, lv = G.level; R.hapus(K_SIMPAN); G = { mode: m, level: lv, state: I.awal(), riwayat: [] }; pesan = ""; simpan(); bukaMain(); }); });
    else if (a === "lagi") R.gerbang("congklak").then(function (boleh) { if (!boleh) return; var m2 = G.mode, lv2 = G.level; G = { mode: m2, level: lv2, state: I.awal(), riwayat: [] }; pesan = ""; simpan(); bukaMain(); });
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("resize", function () { if (view === "main" && G && !sibuk) status(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
