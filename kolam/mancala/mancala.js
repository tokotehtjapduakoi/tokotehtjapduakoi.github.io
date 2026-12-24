/* Mancala Dua Baris: tampilan dan alur main. Aturan ada di inti.js (MancalaInti), rangka bersama di ../game-bersama/rangka.js.
   Tata letak tegak: kolom kiri = lubang pemain 0 (atas ke bawah 0..5), lumbungnya di bawah (6);
   kolom kanan = lubang pemain 1 (atas ke bawah 12..7), lumbungnya di atas (13). Lubang seberang selalu bersebelahan.
   HP diputar: papan mendatar, baris bawah pemain 0, baris atas pemain 1 (lihat mancala.css). */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.MancalaInti, app = document.getElementById("app");
  /* Arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".mc-papan",
    grup: [{ kunci: "mc-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "mc-efek", daftar: KOS.EFEK } });
  var ID = "mancala", JUDUL = "Mancala Dua Baris";
  var K_SIMPAN = "mc-simpan", K_REKOR = "mc-rekor", K_TUTOR = "mc-tutor";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var MAKS_LUBANG = 14, MAKS_LUMBUNG = 30, WARNA = 4;
  var G = null;            // { mode: "komputer"|"berdua", level, state, riwayat: [] }
  var view = "lobi", sibuk = false, sesi = 0, pesan = "", akhir = -1;
  var penabur = -1; // pemain yang bijinya sedang ditabur (-1 = tidak ada); sorotan giliran mengikuti dia sampai gerak selesai
  var els = [], papan = null, elStatus = null, elPesan = null, elSeru = null;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var datar = function () { return matchMedia("(orientation:landscape) and (max-height:520px)").matches; }; // sama dengan aturan di mancala.css

  /* ---------- teks ---------- */
  function nama(p) { return G.mode === "komputer" ? (p === 0 ? "Kamu" : "Komputer") : "Pemain " + (p + 1); }
  function punya(p) { return G.mode === "komputer" ? (p === 0 ? "lumbungmu" : "lumbung komputer") : "lumbung Pemain " + (p + 1); }
  function kalimat(h, p) {
    var t = "", j = h.jejak;
    if (h.hasil === "lagi") t = nama(p) + " main lagi: biji terakhir masuk " + punya(p) + ".";
    else if (h.hasil === "tangkap") { for (var k = 0; k < j.length; k++) if (j[k].jenis === "tangkap") t = nama(p) + " menangkap " + j[k].n + " biji."; }
    var s = j[j.length - 1];
    if (s.jenis === "sapu") t += (t ? " " : "") + "Satu sisi habis. Sisa " + s.n + " biji masuk " + punya(s.p) + ".";
    return t;
  }
  function teksGiliran() {
    if (G.state.selesai) return "Permainan selesai";
    if (G.mode === "komputer") return G.state.giliran === 0 ? "Giliranmu. Pilih satu lubang bergaris emas." : "Giliran komputer";
    return "Giliran Pemain " + (G.state.giliran + 1) + (G.state.giliran === 0 ? (datar() ? " (baris bawah)" : " (kolom kiri)") : (datar() ? " (baris atas)" : " (kolom kanan)"));
  }
  var noLubang = function (i) { return (I.milik(i) === 0 ? i : i - 7) + 1; };

  /* ---------- simpan ---------- */
  function simpan() { if (G) R.simpan(K_SIMPAN, { v: 1, mode: G.mode, level: G.level, state: G.state, riwayat: G.riwayat.slice(-30) }); }
  // Simpanan dari HP bisa rusak atau diubah orang: bentuk dan isinya dicek, yang tidak masuk akal diabaikan. Hanya angka yang dipakai, tidak ada teks simpanan yang ditampilkan.
  function muatSimpan() {
    var s = R.muat(K_SIMPAN);
    if (!s || typeof s !== "object" || s.v !== 1 || !I.cekState(s.state)) return null;
    if (s.mode !== "komputer" && s.mode !== "berdua") return null;
    var bersih = function (x) { return { lubang: x.lubang.slice(), giliran: x.giliran, selesai: false }; };
    return { mode: s.mode, level: Object.prototype.hasOwnProperty.call(LEVEL, s.level) ? s.level : "sedang", state: bersih(s.state),
      riwayat: (Array.isArray(s.riwayat) ? s.riwayat : []).filter(I.cekState).slice(-30).map(bersih) };
  }
  function muatRekor() {
    var r = R.muat(K_REKOR), out = {};
    Object.keys(LEVEL).forEach(function (k) {
      var x = r && typeof r === "object" && r[k];
      if (x && Number.isInteger(x.main) && Number.isInteger(x.menang) && x.main >= 0 && x.menang >= 0 && x.menang <= x.main) out[k] = { main: x.main, menang: x.menang };
    });
    return out;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; penabur = -1; G = null;
    var s = muatSimpan(), rek = muatRekor();
    var lanjut = s ? '<button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      (s.mode === "komputer" ? "Lawan komputer, " + LEVEL[s.level] : "Berdua di satu HP") + " · " + s.state.lubang[6] + " lawan " + s.state.lubang[13] + '</span></button>' : "";
    var tombolLevel = Object.keys(LEVEL).map(function (k) {
      var r = rek[k], ket = { mudah: "Komputer sering asal pilih. Pas untuk belajar.", sedang: "Komputer menghitung empat langkah ke depan.", sulit: "Komputer menghitung delapan langkah ke depan." }[k];
      return '<button type="button" class="btn" data-aksi="komputer" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + ket + (r && r.main ? " Menang " + r.menang + " dari " + r.main + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) +
      '<section class="gm-lobi">' + (lanjut ? '<div class="gm-pilih">' + lanjut + '</div>' : "") +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + tombolLevel + '</div>' +
      '<h2>Main bareng</h2><div class="gm-pilih"><button type="button" class="btn ghost" data-aksi="berdua"><b>Berdua di satu HP</b><span>Duduk berhadapan, HP di tengah.</span></button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // Permainan BARU selalu lewat gerbang jatah main; Lanjutkan tidak.
  function baru(mode, level) {
    return R.gerbang(ID).then(function (boleh) {
      if (!boleh) return;
      G = { mode: mode, level: level || "sedang", state: I.awal(), riwayat: [] }; pesan = ""; akhir = -1; simpan(); bukaMain(true);
    });
  }
  function mulai(mode, level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) baru(mode, level); });
    else baru(mode, level);
  }

  /* ---------- papan ---------- */
  function lubangHTML(i, baris, sisi) {
    return '<button type="button" class="mc-lubang mc-s' + sisi + '" data-i="' + i + '" style="--r:' + baris + '"><span class="mc-biji" aria-hidden="true"></span><b class="mc-n"></b></button>';
  }
  function lumbungHTML(i, p) {
    return '<div class="mc-lumbung mc-l' + p + '" data-i="' + i + '"><span class="mc-lnama"></span><span class="mc-biji" aria-hidden="true"></span><b class="mc-n"></b></div>';
  }
  function bukaMain(bagi) {
    view = "main"; sesi++; sibuk = false; penabur = -1;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var baris = "";
    for (var r = 0; r < 6; r++) baris += lubangHTML(r, r, 0) + lubangHTML(12 - r, r, 1);
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<p class="mc-status" id="mc-status"></p>' +
      '<section class="card gm-hasil" id="mc-hasil" hidden></section>' +
      '<div class="mc-papan" id="mc-papan">' + lumbungHTML(13, 1) + baris + lumbungHTML(6, 0) + '<div class="mc-seru" id="mc-seru" aria-hidden="true"></div></div>' +
      '<p class="mc-pesan small" id="mc-pesan"></p>' +
      '<div class="gm-alat" id="mc-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div>';
    els = []; app.querySelectorAll("[data-i]").forEach(function (e) { els[+e.dataset.i] = e; });
    papan = document.getElementById("mc-papan"); elStatus = document.getElementById("mc-status"); elPesan = document.getElementById("mc-pesan"); elSeru = document.getElementById("mc-seru");
    els[6].querySelector(".mc-lnama").textContent = G.mode === "komputer" ? "Lumbungmu" : "Pemain 1";
    els[13].querySelector(".mc-lnama").textContent = G.mode === "komputer" ? "Komputer" : "Pemain 2";
    R.catat(ID);
    segar(); status();
    if (bagi && !diam() && !R.ringan()) papan.classList.add("mc-bagi"); // permainan baru: biji "dituang" ke lubang
    if (G.mode === "komputer" && G.state.giliran === 1) giliranKomputer();
  }
  // Letak biji di dalam lubang: pilin bunga matahari, supaya tumpukan terlihat alami dan tetap sama tiap digambar.
  function letak(e, k, kotak) {
    var r = 5.4 * Math.sqrt(k + 0.5), a = k * 2.39996 + kotak;
    e.style.setProperty("--x", (Math.cos(a) * r).toFixed(1) + "px"); e.style.setProperty("--y", (Math.sin(a) * r).toFixed(1) + "px");
    e.className = "mc-w" + ((k * 3 + kotak) % WARNA); e.style.setProperty("--d", (k * 28) + "ms");
  }
  // Gambar ulang satu kotak (lubang atau lumbung) dari jumlah biji n.
  function isi(i, n) {
    var e = els[i], wadah = e.querySelector(".mc-biji"), mau = Math.min(n, i === 6 || i === 13 ? MAKS_LUMBUNG : MAKS_LUBANG);
    e.querySelector(".mc-n").textContent = n;
    while (wadah.children.length > mau) wadah.lastChild.remove();
    while (wadah.children.length < mau) { var b = document.createElement("i"); letak(b, wadah.children.length, i); wadah.appendChild(b); }
    e.classList.toggle("mc-kosong", n === 0);
  }
  function segar(lubang) {
    var l = lubang || G.state.lubang, sah = sibuk || lubang ? [] : I.langkahSah(G.state);
    for (var i = 0; i < 14; i++) {
      isi(i, l[i]);
      if (i === 6 || i === 13) { els[i].classList.toggle("mc-aktif", (penabur >= 0 || !G.state.selesai) && (penabur >= 0 ? penabur : G.state.giliran) === (i === 6 ? 0 : 1)); continue; }
      var p = I.milik(i), boleh = sah.indexOf(i) >= 0 && !(G.mode === "komputer" && p === 1);
      els[i].setAttribute("aria-disabled", boleh ? "false" : "true"); els[i].classList.toggle("mc-boleh", boleh); // tetap bisa difokus supaya jumlah biji lawan terbaca pembaca layar
      els[i].classList.toggle("mc-akhir", i === akhir && !lubang);
      els[i].setAttribute("aria-label", "Lubang " + noLubang(i) + " " + (G.mode === "komputer" ? (p === 0 ? "milikmu" : "milik komputer") : "Pemain " + (p + 1)) + ", " + l[i] + " biji");
    }
    var u = app.querySelector('[data-aksi="urung"]'); if (u) u.disabled = sibuk || !G.riwayat.length;
    var pt = app.querySelector('[data-aksi="petunjuk"]'); if (pt) pt.disabled = sibuk || G.state.selesai || (G.mode === "komputer" && G.state.giliran === 1);
  }
  function status(teks) {
    elStatus.textContent = teks || teksGiliran(); elPesan.textContent = pesan;
    elStatus.classList.toggle("mc-g1", penabur >= 0 ? penabur === 1 : !G.state.selesai && G.state.giliran === 1);
  }

  /* ---------- gerak: biji terbang satu per satu, tangkapan melompat ke lumbung, hitungan lumbung berdetak ---------- */
  function pusat(i) {
    var k = papan.getBoundingClientRect(), r = els[i].querySelector(".mc-biji").getBoundingClientRect();
    return [r.left - k.left + r.width / 2, r.top - k.top + r.height / 2];
  }
  // Satu biji melayang dari a ke b (koordinat dalam papan). Hanya transform + opacity.
  function terbang(a, b, ms, angkat, warna) {
    var e = document.createElement("i"); e.className = "mc-terbang mc-w" + (warna % WARNA); papan.appendChild(e);
    var t = function (x, y, s) { return "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) scale(" + s + ")"; };
    var anim = e.animate([{ transform: t(a[0], a[1], 1) }, { transform: t((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - angkat, 1.5), offset: 0.5 }, { transform: t(b[0], b[1], 1) }],
      { duration: ms, easing: "cubic-bezier(.3,0,.5,1)", fill: "forwards" });
    return anim.finished.then(function () { e.remove(); }, function () { e.remove(); });
  }
  var pop = function (e, besar) { if (e.animate) e.animate([{ transform: "scale(" + (besar || 1.08) + ")" }, { transform: "scale(1)" }], { duration: 240, easing: "cubic-bezier(.16,1,.3,1)" }); };
  var hSeru = 0;
  // Seruan besar di tengah papan ("Main lagi!", "Tangkap 8 biji!"). Muncul/hilang lewat opacity + visibility.
  function seru(teks, kelas) {
    clearTimeout(hSeru); elSeru.textContent = teks; elSeru.className = "mc-seru " + (kelas || ""); void elSeru.offsetWidth; elSeru.classList.add("mc-nampak");
    var e = elSeru; hSeru = setTimeout(function () { e.classList.remove("mc-nampak"); }, 1150);
  }
  // Angka lumbung naik satu-satu dengan bunyi.
  function detak(i, dari, ke, jeda, tanda) {
    var n = dari, e = els[i].querySelector(".mc-n");
    function satu() {
      if (tanda !== sesi || n >= ke) return Promise.resolve();
      n++; e.textContent = n; R.Bunyi.taruh(n); pop(e, 1.3);
      return tunggu(jeda).then(satu);
    }
    return satu();
  }
  function animasikan(h, awal, p, tanda) {
    var l = awal.slice(), jejak = h.jejak, toko = I.LUMBUNG[p];
    if (diam()) return Promise.resolve(); // kurangi gerakan: langsung ke hasil
    var ringan = R.ringan(), taruh = jejak.filter(function (j) { return j.jenis === "taruh"; });
    var jeda = ringan ? 90 : taruh.length > 14 ? 120 : 170, lama = ringan ? 0 : 330, dari = jejak[0].dari, pDari = pusat(dari), k = 0;
    var hidup = function () { return tanda === sesi; };
    els[dari].classList.add("mc-angkat"); R.Bunyi.tik();
    // 1. tabur: tiap biji lepas landas berselang, mendarat sendiri-sendiri
    var rantai = tunggu(ringan ? 120 : 260), pendaratan = [];
    taruh.forEach(function (j, n) {
      rantai = rantai.then(function () {
        if (!hidup()) return;
        l[dari]--; isi(dari, l[dari]);
        var mendarat = (lama ? terbang(pDari, pusat(j.ke), lama, 26, n + dari) : Promise.resolve()).then(function () {
          if (!hidup()) return;
          l[j.ke]++; isi(j.ke, l[j.ke]); R.Bunyi.taruh(k++); pop(els[j.ke]);
          if (n === taruh.length - 1) els[j.ke].classList.add("mc-akhir");
        });
        pendaratan.push(mendarat);
        return tunggu(jeda);
      });
    });
    return rantai.then(function () { return Promise.all(pendaratan); }).then(function () {
      els[dari].classList.remove("mc-angkat");
      if (!hidup()) return;
      // 2. tangkapan: dua lubang menyala, bijinya melompat tinggi ke lumbung, angka lumbung berdetak naik
      var t = jejak.filter(function (j) { return j.jenis === "tangkap"; })[0];
      if (t) {
        els[t.ke].classList.add("mc-tangkap"); els[t.lawan].classList.add("mc-tangkap"); R.Bunyi.bagus();
        seru("Tangkap " + t.n + " biji!", "mc-seru-tangkap");
        return tunggu(ringan ? 200 : 480).then(function () {
          if (!hidup()) return;
          var a = pusat(t.ke), b = pusat(t.lawan), c = pusat(toko), lompat = [], n = Math.min(t.n, 10), sebelum = l[toko];
          for (var x = 0; x < n && !ringan; x++) lompat.push(tunggu(x * 70).then((function (x) { return function () { if (hidup()) return terbang(x === 0 ? a : b, c, 520, 70, x); }; })(x)));
          l[toko] += t.n; l[t.ke] = 0; l[t.lawan] = 0; isi(t.ke, 0); isi(t.lawan, 0);
          return Promise.all(lompat.concat(tunggu(ringan ? 0 : 420).then(function () { return detak(toko, sebelum, l[toko], Math.max(40, Math.min(90, 700 / t.n)), tanda); }))).then(function () {
            els[t.ke].classList.remove("mc-tangkap"); els[t.lawan].classList.remove("mc-tangkap");
            if (hidup()) { isi(toko, l[toko]); pop(els[toko]); }
          });
        });
      }
      if (h.hasil === "lagi") { seru("Main lagi!", "mc-seru-lagi"); R.Bunyi.bagus(); els[toko].classList.add("mc-lagi"); return tunggu(ringan ? 300 : 800).then(function () { els[toko].classList.remove("mc-lagi"); }); }
    }).then(function () {
      // 3. satu sisi habis: sisa biji disapu ke lumbung pemilik sisinya
      var s = jejak[jejak.length - 1];
      if (!hidup() || s.jenis !== "sapu") return;
      var tk = I.LUMBUNG[s.p], c = pusat(tk), sebelum = l[tk], lompat = [];
      seru("Sisa " + s.n + " biji disapu", "mc-seru-sapu");
      s.dari.forEach(function (d, x) {
        lompat.push(tunggu(300 + x * 110).then(function () { if (!hidup()) return; var a = pusat(d.i); l[d.i] = 0; isi(d.i, 0); if (!ringan) return terbang(a, c, 480, 50, x); }));
      });
      l[tk] += s.n;
      return Promise.all(lompat.concat(tunggu(ringan ? 300 : 650).then(function () { return detak(tk, sebelum, l[tk], Math.max(35, Math.min(90, 800 / s.n)), tanda); }))).then(function () { return tunggu(350); });
    });
  }

  /* ---------- alur main ---------- */
  function langkah(i, dariKomputer) {
    if (sibuk || !G || G.state.selesai) return;
    if (I.langkahSah(G.state).indexOf(i) < 0 || (G.mode === "komputer" && G.state.giliran === 1 && !dariKomputer)) {
      R.Bunyi.salah();
      if (I.milik(i) === G.state.giliran && !G.state.lubang[i]) { pesan = "Lubang itu kosong. Pilih lubang yang ada bijinya."; status(); R.umumkan(pesan); }
      return;
    }
    var p = G.state.giliran, sebelum = G.state.lubang, tanda = sesi;
    if (G.mode === "berdua" || p === 0) G.riwayat.push(G.state);
    var h = I.main(G.state, i);
    G.state = h.state; sibuk = true; penabur = p; akhir = -1; simpan();   // disimpan dulu: menutup aplikasi di tengah gerak tidak menghilangkan langkah
    for (var k = h.jejak.length - 1; k >= 0; k--) if (h.jejak[k].jenis === "taruh") { akhir = h.jejak[k].ke; break; }
    if (akhir === 6 || akhir === 13 || h.hasil === "tangkap") akhir = -1;
    pesan = ""; papan.classList.remove("mc-bagi"); hapusPetunjuk(); segar(sebelum); status(nama(p) === "Kamu" ? "Menabur biji…" : nama(p) + " menabur biji…");
    animasikan(h, sebelum, p, tanda).then(function () {
      if (tanda !== sesi) return;
      sibuk = false; penabur = -1; pesan = kalimat(h, p); segar(); status(); R.umumkan(pesan + " " + teksGiliran());
      if (G.state.selesai) return selesai();
      if (G.mode === "komputer" && G.state.giliran === 1) giliranKomputer();
    });
  }
  function giliranKomputer() {
    var tanda = sesi; sibuk = true; segar(); status("Komputer memilih lubang…");
    tunggu(R.ringan() || diam() ? 350 : 800).then(function () {
      if (tanda !== sesi || !G) return;
      var i = I.pilihKomputer(G.state, G.level); sibuk = false; langkah(i, true);
    });
  }
  var hPetunjuk = 0;
  function hapusPetunjuk() { clearTimeout(hPetunjuk); els.forEach(function (e) { e && e.classList.remove("mc-petunjuk"); }); }
  function petunjuk() {
    if (sibuk || G.state.selesai) return;
    var i = I.petunjuk(G.state); if (i == null) return;
    hapusPetunjuk(); els[i].classList.add("mc-petunjuk"); R.Bunyi.tik(); els[i].focus({ preventScroll: true });
    pesan = "Coba lubang " + noLubang(i) + ", yang bergaris putus-putus."; status(); R.umumkan(pesan);
    hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }
  // Lawan komputer: kembali ke giliranmu sebelumnya (langkahmu dan balasan komputer ikut batal). Berdua: satu langkah.
  function urung() {
    if (sibuk || !G.riwayat.length) return;
    G.state = G.riwayat.pop(); akhir = -1; pesan = G.mode === "komputer" ? "Langkah terakhirmu dibatalkan." : "Satu langkah dibatalkan."; simpan();
    hapusPetunjuk(); segar(); status(); R.Bunyi.tik(); R.umumkan(pesan + " " + teksGiliran());
  }
  function selesai() {
    var a = G.state.lubang[6], b = G.state.lubang[13], w = I.pemenang(G.state), kotak = document.getElementById("mc-hasil");
    var judul = w === -1 ? "Seri" : G.mode === "komputer" ? (w === 0 ? "Kamu menang" : "Komputer menang") : "Pemain " + (w + 1) + " menang";
    var ket = w === -1 ? "Dua lumbung sama penuh, 24 lawan 24." : G.mode === "komputer" && w === 1 ? "Selisih " + (b - a) + " biji. Coba sekali lagi?" : "Selisih " + Math.abs(a - b) + " biji.";
    var skor = R.el("p", "gm-skor", a + " : " + b);
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), skor, R.el("p", "small muted", ket));
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
    kotak.hidden = false; document.getElementById("mc-alat").hidden = true; pesan = ""; status("Permainan selesai"); elStatus.hidden = true;
    R.hapus(K_SIMPAN);
    if (G.mode === "komputer") {
      var rek = muatRekor(), r = rek[G.level] || { main: 0, menang: 0 };
      r.main++; if (w === 0) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
    }
    R.umumkan(judul + ". " + a + " lawan " + b + ".");
    // skor di kartu hasil berhitung naik
    if (!diam() && !R.ringan()) {
      var t0 = performance.now(), tanda = sesi;
      (function naik(t) { var f = Math.min(1, (t - t0) / 800); skor.textContent = Math.round(a * f) + " : " + Math.round(b * f); if (f < 1 && tanda === sesi) requestAnimationFrame(naik); })(t0);
    }
    if (G.mode === "komputer" && w === 1) R.Bunyi.kalah(); else if (w === -1) R.Bunyi.tik(); else R.rayakan(kotak);
    if (G.mode === "komputer" && w === 0) R.juara(ID, G.level, kotak);
    lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
  }

  /* ---------- tutorial 3 langkah (gambar tetap dari kode) ---------- */
  function mini(isiSvg) {
    return '<svg viewBox="0 0 320 180" role="img" aria-hidden="true">' +
      '<defs><marker id="mcpk" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="tpk"/></marker></defs>' +
      '<rect class="ta" x="8" y="26" width="304" height="128" rx="26"/>' + isiSvg + '</svg>';
  }
  var cekung = function (x, y, kelas) { return '<circle class="' + (kelas || "tk") + '" cx="' + x + '" cy="' + y + '" r="19"/>'; };
  var toko = function (x, kelas) { return '<rect class="' + (kelas || "tk") + '" x="' + (x - 17) + '" y="42" width="34" height="96" rx="17"/>'; };
  var butir = function (x, y, n) { var s = ""; for (var k = 0; k < n; k++) { var r = 4.6 * Math.sqrt(k + 0.5), a = k * 2.4; s += '<circle class="tb tb' + (k % 4) + '" cx="' + (x + Math.cos(a) * r).toFixed(1) + '" cy="' + (y + Math.sin(a) * r).toFixed(1) + '" r="4"/>'; } return s; };
  var panah = function (d) { return '<path class="tp" d="' + d + '" marker-end="url(#mcpk)"/>'; };
  function papanMini(atas, bawah, kiri, kanan, tanda) {
    var s = toko(36, tanda.kiri) + toko(284, tanda.kanan) + butir(36, 90, kiri) + butir(284, 90, kanan);
    for (var k = 0; k < 6; k++) {
      var x = 76 + k * 33.6 + 0;
      s += cekung(x, 66, tanda.atas === k ? "tk tkm" : "tk") + cekung(x, 114, tanda.bawah === k ? "tk tka" : "tk") + butir(x, 66, atas[k]) + butir(x, 114, bawah[k]);
    }
    return s;
  }
  var TUTOR = [
    { judul: "Ambil satu lubang, tabur satu putaran", teks: "Pilih lubang di sisimu. Bijinya ditabur satu per satu ke lubang berikutnya sampai habis, lalu berhenti. Bedanya dengan Congklak Koi: di sini biji ditabur satu putaran saja, tidak jalan terus.",
      gambar: mini(papanMini([4, 4, 4, 4, 4, 4], [4, 0, 5, 5, 5, 5], 0, 0, { bawah: 1 }) + panah("M118 140C150 158 210 158 240 140")) },
    { judul: "Biji terakhir masuk lumbung: main lagi", teks: "Lumbungmu ada di ujung arah tabur. Kalau biji terakhir jatuh tepat di sana, kamu jalan sekali lagi. Lumbung lawan selalu dilewati.",
      gambar: mini(papanMini([4, 4, 4, 4, 4, 4], [4, 4, 4, 0, 5, 5], 0, 1, { bawah: 3, kanan: "tk tka" }) + panah("M186 140C215 160 262 158 280 142")) },
    { judul: "Jatuh di lubangmu yang kosong: tangkap", teks: "Kalau biji terakhir jatuh di lubangmu yang kosong dan lubang seberangnya ada isinya, dua-duanya masuk lumbungmu. Saat satu sisi habis, sisa biji masuk lumbung pemilik sisinya. Lumbung paling penuh menang.",
      gambar: mini(papanMini([4, 4, 4, 6, 4, 4], [0, 0, 0, 1, 2, 3], 3, 4, { bawah: 3, atas: 3, kanan: "tk tka" }) + panah("M196 60C240 30 276 40 282 62") + panah("M196 120C236 150 270 142 282 122")) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var l = e.target.closest(".mc-lubang"); if (l && view === "main") { langkah(+l.dataset.i); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "komputer") mulai("komputer", Object.prototype.hasOwnProperty.call(LEVEL, b.dataset.level) ? b.dataset.level : "sedang");
    else if (a === "berdua") mulai("berdua");
    else if (a === "lanjut") { var s = muatSimpan(); if (s) { G = s; pesan = ""; akhir = -1; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "urung") urung();
    else if (a === "ulang") R.tanya("Mulai ulang dari awal? Papan sekarang hilang.", "Mulai ulang", "Batal").then(function (ya) { if (ya && G) baru(G.mode, G.level); });
    else if (a === "lagi") baru(G.mode, G.level);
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
