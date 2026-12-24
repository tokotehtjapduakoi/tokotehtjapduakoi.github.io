/* Labirin Lampion: tampilan dan alur main. Aturan dan pembuat labirin ada di inti.js (LabirinInti), rangka bersama di ../game-bersama/rangka.js.
   Petak labirin lebih kecil dari 44 px, jadi papan tidak berisi tombol: koi digerakkan dengan geser jari di papan, tombol panah besar
   di bawah papan, atau tombol panah papan ketik. HP diputar: papan digambar rebah (baris jadi kolom) supaya muat tanpa menggulung. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.LabirinInti, app = document.getElementById("app");
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti warna labirin. Efek gerak membuat langkah koi lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".lb-bingkai",
    grup: [{ kunci: "lb-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "lb-efek", daftar: KOS.EFEK } });
  var ID = "labirin", JUDUL = "Labirin Lampion";
  var K_SIMPAN = "lb-simpan", K_REKOR = "lb-rekor", K_TUTOR = "lb-tutor";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" }, ANGKA = { mudah: 1, sedang: 2, sulit: 3 };
  var NAMA_ARAH = { 1: "atas", 2: "kanan", 4: "bawah", 8: "kiri" }, TUKAR = { 1: 8, 8: 1, 2: 4, 4: 2 }, SUDUT = { 2: -35, 4: 55, 8: 145, 1: -125 }; // gambar koi aslinya menghadap kanan bawah
  var mqPutar = matchMedia("(orientation:landscape) and (max-height:520px)");
  var S = null, view = "lobi", sesi = 0, sibuk = false, antre = 0, putar = false, sudut = SUDUT[2], sudahTanya = false, pesan = "";
  var elPapan, elKoi, elPutar, elKabut, elLapis, elLangkah, elWaktu, elPesan, elHitung, hJam = 0, hJejak = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };
  var jam = function (d) { var m = Math.floor(d / 60), s = d % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; };
  var angka = function (v) { return typeof v === "number" && isFinite(v) && v > 0 ? Math.floor(v) : 0; };

  /* ---------- gambar (buatan sendiri; koi = gambar merek dua lapis, tidak digambar ulang) ---------- */
  var LAMP = '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="lp-tali" d="M20 1v4M20 35v4"/><rect class="lp-topi" x="13" y="4.5" width="14" height="4" rx="1.5"/>' +
    '<ellipse class="lp-badan" cx="20" cy="20.5" rx="14" ry="12.5"/><path class="lp-rusuk" d="M13.5 9.8C9 16 9 25 13.5 31.2M26.5 9.8C31 16 31 25 26.5 31.2M20 8.5v24"/>' +
    '<ellipse class="lp-kilau" cx="14.5" cy="15" rx="3" ry="5"/><rect class="lp-topi" x="14" y="32" width="12" height="3.5" rx="1.5"/></svg>';
  var CUP_ISI = '<path class="cp-sedot" d="M24 11l3-9"/><path class="cp-badan" d="M9 12h22l-2.4 22a2 2 0 0 1-2 1.8H13.4a2 2 0 0 1-2-1.8z"/><path class="cp-teh" d="M11.6 15h16.8l-2 18.5H13.6z"/><rect class="cp-tutup" x="7" y="8.5" width="26" height="5" rx="2"/>';
  var CUP = '<svg viewBox="0 0 40 40" aria-hidden="true">' + CUP_ISI + '</svg>';
  var BINTANG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2l3 6.3 6.9.9-5 4.8 1.2 6.8L12 17.7 5.9 21l1.2-6.8-5-4.8 6.9-.9z"/></svg>';
  var PANAH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
  function koi() { // dua lapis seukuran: ekor di bawah, badan di atas; terang untuk lantai gelap, gelap untuk lantai terang (dipilih di CSS)
    var lapis = function (w, lebar, tinggi) { return '<span class="lb-k lb-k-' + w + '"><img class="lb-k-ekor" src="../../assets/koi/koi-' + w + '-ekor.webp" alt="" width="' + lebar + '" height="' + tinggi + '"><img src="../../assets/koi/koi-' + w + '-badan.webp" alt="" width="' + lebar + '" height="' + tinggi + '"></span>'; };
    return lapis("terang", 380, 205) + lapis("gelap", 330, 195);
  }

  /* ---------- simpan ---------- */
  function simpan() { if (S && view === "main" && !S.selesai) R.simpan(K_SIMPAN, I.simpanan(S)); }
  function muatSimpan() { return I.dariSimpanan(R.muat(K_SIMPAN)); }
  function benih() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }

  /* ---------- lobi ---------- */
  function lobi() {
    simpan(); view = "lobi"; sesi++; sibuk = false; antre = 0; S = null; clearInterval(hJam); clearTimeout(hJejak); sapuTerbang();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      LEVEL[d.tingkat] + " · " + d.langkah + " langkah · " + jam(d.detik) + (d.lampion.length ? " · " + I.terkumpul(d) + " dari 3 lampion" : "") + '</span></button></div>';
    var KET = { mudah: "Labirin kecil, 8 kali 10 petak. Cocok untuk kenalan.", sedang: "Labirin 11 kali 14 petak. Ada 3 lampion di jalan buntu.", sulit: "Labirin 14 kali 18 petak dan berkabut. Lampion membuat sekitarmu lebih terang." };
    var tingkat = Object.keys(LEVEL).map(function (k) {
      var r = rek[k] && typeof rek[k] === "object" ? rek[k] : {}, b = Math.min(3, angka(r.bintang));
      return '<button type="button" class="btn' + (k === "mudah" ? "" : " ghost") + '" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] +
        (b ? " Terbaik: " + b + " bintang, " + angka(r.langkah) + " langkah." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Pilih tingkat</h2><div class="gm-pilih">' + tingkat + '</div>' +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="bidak">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Bintang dan waktu tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  // Permainan baru (labirin baru) selalu lewat gerbang jatah. Mengulang labirin yang sama tidak.
  function mulaiBaru(level) {
    return R.gerbang(ID).then(function (boleh) { if (!boleh) return; S = I.baru(level, benih()); view = "main"; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); });
  }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Labirin yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mulaiBaru(level); });
    else mulaiBaru(level);
  }
  function ulangi() { S = I.baru(S.tingkat, S.benih); view = "main"; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); }

  /* ---------- papan ---------- */
  function xy(i) { var c = i % S.kol, r = Math.floor(i / S.kol); return putar ? [r, c] : [c, r]; }
  function taruh(el, i) { var p = xy(i); el.style.setProperty("--x", p[0]); el.style.setProperty("--y", p[1]); }
  function benda(kelas, i, isi) { var e = R.el("div", "lb-b " + kelas); e.setAttribute("aria-hidden", "true"); if (isi) e.innerHTML = isi; taruh(e, i); return e; }
  function tembok(KOL, BAR) {
    // pintu masuk = celah di tembok kiri petak pertama
    var d = "M0 10V" + BAR * 10 + "M0 0H" + KOL * 10, kanan = putar ? 4 : 2, bawah = putar ? 2 : 4, i, p;
    for (i = 0; i < S.buka.length; i++) {
      p = xy(i);
      if (!(S.buka[i] & kanan)) d += "M" + (p[0] + 1) * 10 + " " + p[1] * 10 + "v10";
      if (!(S.buka[i] & bawah)) d += "M" + p[0] * 10 + " " + (p[1] + 1) * 10 + "h10";
    }
    return '<svg class="lb-tembok" viewBox="-1 -1 ' + (KOL * 10 + 2) + " " + (BAR * 10 + 2) + '" aria-hidden="true"><path d="' + d + '"/><path class="lb-masuk" d="M-1 5h5M2 3l2.4 2L2 7"/></svg>';
  }
  function bukaMain() {
    view = "main"; sesi++; sibuk = false; antre = 0; pesan = ""; sudahTanya = S.petunjuk > 0; putar = mqPutar.matches; sudut = SUDUT[2];
    clearInterval(hJam); clearTimeout(hJejak); sapuTerbang();
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var KOL = putar ? S.bar : S.kol, BAR = putar ? S.kol : S.bar, kabut = S.tingkat === "sulit";
    var panah = function (a, kelas) { return '<button type="button" class="btn ghost lb-arah ' + kelas + '" data-arah="' + a + '" aria-label="Ke ' + NAMA_ARAH[a] + '">' + PANAH + '</button>'; };
    var hitung = S.lampion.length ? '<span class="lb-hitung" id="lb-hitung" role="img">' + LAMP + LAMP + LAMP + '</span>' : "";
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan tingkat" }) +
      '<div class="lb-meja">' +
      '<p class="lb-status"><span>' + LEVEL[S.tingkat] + '</span>' + hitung + '<span id="lb-langkah"></span><span id="lb-waktu" aria-label="Waktu"></span></p>' +
      '<section class="card gm-hasil" id="lb-hasil" hidden></section>' +
      '<div class="lb-bingkai' + (kabut ? " lb-berkabut" : "") + '" style="--kol:' + KOL + ";--bar:" + BAR + ";--mn:" + Math.min(KOL, BAR) + '">' +
      '<div class="lb-papan" id="lb-papan" role="img" aria-label="Labirin ' + S.kol + " kali " + S.bar + ' petak. Koi mulai di pojok kiri atas, cup teh di pojok kanan bawah.">' + tembok(KOL, BAR) +
      '<div class="lb-lapis" id="lb-lapis"></div>' +
      '<div class="lb-b lb-koi" id="lb-koi" aria-hidden="true"><div class="lb-koi-goyang"><div class="lb-koi-putar" id="lb-putar">' + koi() + '</div></div></div>' +
      (kabut ? '<div class="lb-kabut-wadah" aria-hidden="true"><div class="lb-b lb-kabut" id="lb-kabut"><i></i></div></div>' : "") +
      '</div></div>' +
      '<div class="lb-sisi">' +
      '<div class="lb-panah" role="group" aria-label="Tombol arah">' + panah(1, "lb-atas") + panah(8, "lb-kiri") + panah(4, "lb-bawah") + panah(2, "lb-kanan") + '</div>' +
      '<p class="lb-pesan small" id="lb-pesan"></p>' +
      '<div class="gm-alat" id="lb-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="baru">Labirin baru</button></div></div></div>';
    elPapan = document.getElementById("lb-papan"); elKoi = document.getElementById("lb-koi"); elPutar = document.getElementById("lb-putar");
    elKabut = document.getElementById("lb-kabut"); elLapis = document.getElementById("lb-lapis"); elHitung = document.getElementById("lb-hitung");
    elLangkah = document.getElementById("lb-langkah"); elWaktu = document.getElementById("lb-waktu"); elPesan = document.getElementById("lb-pesan");
    S.lampion.forEach(function (i, k) { if (!S.ambil[k]) { var l = benda("lb-lamp", i, LAMP); l.dataset.k = k; elPapan.appendChild(l); } });
    var cup = benda("lb-cup", S.tujuan, CUP); cup.id = "lb-cup"; elPapan.appendChild(cup);
    pasangPapan(); letakKoi(0); status(); R.catat(ID); window.scrollTo(0, 0); // lobi yang sudah digulung jangan membuat papan terpotong
    hJam = setInterval(function () {
      if (document.hidden || !S || S.selesai || view !== "main") return;
      S.detik++; elWaktu.textContent = jam(S.detik); if (S.detik % 5 === 0) simpan();
    }, 1000);
  }
  function letakKoi(lama) {
    [elKoi, elKabut].forEach(function (e) { if (e) { e.style.transitionDuration = lama + "ms"; taruh(e, S.pos); } });
    elPutar.style.transform = "rotate(" + sudut + "deg)";
    if (elKabut) elKabut.style.setProperty("--terang", 2.6 + 1.1 * I.terkumpul(S));
  }
  function hadap(a) { var beda = ((SUDUT[a] - sudut) % 360 + 540) % 360 - 180; sudut += beda; elPutar.style.transform = "rotate(" + sudut + "deg)"; }
  function terbuka() {
    return [1, 2, 4, 8].filter(function (a) { return S.buka[S.pos] & (putar ? TUKAR[a] : a); }).map(function (a) { return NAMA_ARAH[a]; });
  }
  function status() {
    elLangkah.textContent = S.langkah + " langkah"; elWaktu.textContent = jam(S.detik); elPesan.textContent = pesan;
    if (elHitung) {
      var n = I.terkumpul(S); elHitung.setAttribute("aria-label", "Lampion " + n + " dari 3");
      [].forEach.call(elHitung.children, function (e, k) { e.classList.toggle("lb-nyala", k < n); });
    }
  }
  function riak(i, jeda) {
    var r = benda("lb-riak", i); r.style.animationDelay = jeda + "ms";
    r.addEventListener("animationend", function () { r.remove(); }); elLapis.appendChild(r);
  }

  /* ---------- alur main ---------- */
  // a = arah di layar (1 atas, 2 kanan, 4 bawah, 8 kiri). Papan rebah: arah layar ditukar ke arah labirin.
  function jalan(a) {
    if (!S || view !== "main" || S.selesai) return;
    if (sibuk) { antre = a; return; } // satu geseran boleh ditumpuk selagi koi masih meluncur
    var dari = S.pos, h = I.geser(S, putar ? TUKAR[a] : a), tanda = sesi;
    hadap(a);
    if (!h.ok) {
      if (gerak()) { elKoi.style.setProperty("--bx", a === 2 ? 1 : a === 8 ? -1 : 0); elKoi.style.setProperty("--by", a === 4 ? 1 : a === 1 ? -1 : 0); elKoi.classList.remove("lb-bentur"); void elKoi.offsetWidth; elKoi.classList.add("lb-bentur"); }
      R.Bunyi.tik(); pesan = "Ada tembok di " + NAMA_ARAH[a] + "."; status(); R.umumkan(pesan + " Jalan terbuka: " + terbuka().join(", ") + ".");
      return;
    }
    hapusJejak(); simpan();
    var n = h.jalur.length, per = R.ringan() ? 55 : 85, lama = diam() ? 0 : Math.min(per * n + 70, 620);
    sibuk = true; elKoi.classList.remove("lb-tiba", "lb-bentur"); elKoi.classList.add("lb-renang"); letakKoi(lama);
    if (gerak()) { riak(dari, 0); h.jalur.forEach(function (i, k) { if (k < n - 1) riak(i, (k + 1) * lama / n); }); }
    R.Bunyi.taruh(S.langkah); pesan = "";
    tunggu(lama).then(function () {
      if (tanda !== sesi || !S) return;
      sibuk = false; elKoi.classList.remove("lb-renang"); void elKoi.offsetWidth; elKoi.classList.add("lb-tiba");
      if (h.ambil >= 0) ambilLampion(h.ambil);
      if (h.sampai) return selesai();
      status();
      var p = xy(S.pos);
      R.umumkan((pesan ? pesan + " " : "") + "Koi di baris " + (p[1] + 1) + ", kolom " + (p[0] + 1) + ". Jalan terbuka: " + terbuka().join(", ") + ".");
      if (antre) { var b = antre; antre = 0; jalan(b); }
    });
  }
  function ambilLampion(k) {
    var l = elPapan.querySelector('.lb-lamp[data-k="' + k + '"]'), n = I.terkumpul(S);
    pesan = n === 3 ? "Tiga lampion menyala semua!" : n + " lampion menyala." + (S.tingkat === "sulit" ? " Sekitarmu jadi lebih terang." : "");
    R.Bunyi.bagus();
    if (l) { if (gerak()) { l.classList.add("lb-ambil"); l.addEventListener("animationend", function (e) { if (e.animationName === "lb-ambil") l.remove(); }); } else l.remove(); }
    if (elKabut) { elKabut.style.setProperty("--terang", 2.6 + 1.1 * n); elKabut.classList.remove("lb-denyut"); void elKabut.offsetWidth; elKabut.classList.add("lb-denyut"); }
  }
  function hapusJejak() { clearTimeout(hJejak); if (elPapan) elPapan.querySelectorAll(".lb-jejak").forEach(function (e) { e.remove(); }); }
  function nyalakanJejak() {
    var jejak = I.petunjuk(S); simpan(); hapusJejak();
    jejak.forEach(function (i, k) { var e = benda("lb-jejak", i); e.style.setProperty("--k", k); elPapan.appendChild(e); });
    R.Bunyi.tik(); pesan = "Jejak menyala " + jejak.length + " langkah ke arah cup teh."; status(); R.umumkan(pesan);
    hJejak = setTimeout(hapusJejak, 6000);
  }
  function petunjuk() {
    if (sibuk || !S || S.selesai) return;
    if (sudahTanya) return nyalakanJejak();
    R.tanya("Petunjuk menyalakan jejak 6 langkah ke arah cup teh. Bintangmu berkurang satu untuk labirin ini. Pakai petunjuk?", "Pakai", "Batal").then(function (ya) { if (ya && S && view === "main") { sudahTanya = true; nyalakanJejak(); } });
  }
  function selesai() {
    var kotak = document.getElementById("lb-hasil"), tanda = sesi, b = I.bintang(S), n = I.terkumpul(S);
    R.hapus(K_SIMPAN); clearInterval(hJam); sibuk = true; hapusJejak(); status();
    var rek = R.muat(K_REKOR) || {}, r = rek[S.tingkat] && typeof rek[S.tingkat] === "object" ? rek[S.tingkat] : {}, lama = angka(r.bintang);
    if (b > lama || (b === lama && (!angka(r.langkah) || S.langkah < r.langkah))) { rek[S.tingkat] = { bintang: b, langkah: S.langkah, detik: S.detik }; R.simpan(K_REKOR, rek); }
    document.getElementById("lb-cup").classList.add("lb-penuh"); elPapan.parentNode.classList.add("lb-tamat");
    document.getElementById("lb-alat").hidden = true; app.querySelector(".lb-panah").hidden = true; elPesan.textContent = "";
    // cup terisi dulu, baru kartu hasil muncul
    tunggu(diam() ? 0 : R.ringan() ? 350 : 1000).then(function () {
      if (tanda !== sesi) return;
      var ket = S.langkah + " langkah dalam " + jam(S.detik) + "." + (S.lampion.length ? " " + n + " dari 3 lampion menyala." : "") + (S.petunjuk ? " Petunjuk dipakai, jadi satu bintang berkurang." : "");
      var bin = R.el("p", "lb-bintang"); bin.setAttribute("role", "img"); bin.setAttribute("aria-label", b + " dari 3 bintang");
      bin.innerHTML = [0, 1, 2].map(function (k) { return '<i class="' + (k < b ? "lb-dapat" : "") + '" style="--k:' + k + '">' + BINTANG + '</i>'; }).join("");
      kotak.innerHTML = ""; kotak.append(R.el("h2", "", "Koi sampai di cup teh"), bin, R.el("p", "small muted", ket));
      var baru = R.el("button", "btn gold", "Labirin baru"), lagi = R.el("button", "btn ghost sm", "Ulangi labirin ini"), ganti = R.el("button", "btn ghost sm", "Ganti tingkat");
      baru.type = lagi.type = ganti.type = "button"; baru.dataset.aksi = "lagi"; lagi.dataset.aksi = "ulangi"; ganti.dataset.aksi = "lobi"; kotak.append(baru, lagi, ganti);
      kotak.hidden = false; app.querySelector(".lb-status").hidden = true;
      R.umumkan("Koi sampai di cup teh. " + b + " dari 3 bintang. " + ket);
      R.rayakan(kotak); lampionNaik(b); R.juara(ID, ANGKA[S.tingkat], kotak);
      baru.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }
  // Momen menang: lampion naik sekali, satu per bintang. Mode ringan / kurangi gerakan: tidak ada.
  function lampionNaik(n) {
    if (!gerak()) return;
    for (var i = 0; i < n * 2; i++) {
      var l = document.createElement("i"); l.className = "lb-terbang"; l.setAttribute("aria-hidden", "true"); l.innerHTML = LAMP;
      l.style.left = (6 + i * (84 / (n * 2)) + (i % 2) * 5) + "vw"; l.style.animationDelay = (i * 170) + "ms"; l.style.animationDuration = (2500 + (i % 3) * 400) + "ms";
      l.addEventListener("animationend", function (e) { e.currentTarget.remove(); });
      document.body.appendChild(l);
    }
  }

  // lampion perayaan yang masih terbang jangan terbawa ke lobi atau labirin berikutnya (bisa dikira lampion labirin)
  function sapuTerbang() { document.querySelectorAll(".lb-terbang").forEach(function (e) { e.remove(); }); }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(lorong, isi) {
    return '<svg viewBox="0 0 320 180" aria-hidden="true"><path class="tu-lorong" d="' + lorong + '"/>' + isi + '</svg>';
  }
  var TU_KOI = function (x, y) { return '<image href="../../assets/koi/koi-terang-ekor.webp" x="' + x + '" y="' + y + '" width="84" height="45"/><image href="../../assets/koi/koi-terang-badan.webp" x="' + x + '" y="' + y + '" width="84" height="45"/>'; };
  var TU_CUP = function (x, y) { return '<g class="lb-penuh" transform="translate(' + x + " " + y + ') scale(1.2)">' + CUP_ISI + '</g>'; };
  var TU_LAMP = function (x, y) { return '<g transform="translate(' + x + " " + y + ')">' + LAMP.replace(/<\/?svg[^>]*>/g, "") + '</g>'; };
  var TUTOR = [
    { judul: "Geser, koi meluncur", teks: "Geser jari di papan ke arah yang kamu mau. Koi meluncur sampai simpang atau tembok berikutnya. Bisa juga pakai tombol panah di bawah papan.",
      gambar: mini("M40 60h240", TU_KOI(20, 38) + '<path class="tu-panah" d="M118 60h120M222 46l18 14-18 14"/><path class="tu-lorong" d="M268 60v80"/>') },
    { judul: "Antar koi ke cup teh", teks: "Koi mulai di pojok kiri atas. Cup teh menunggu di pojok kanan bawah. Tidak ada batas waktu dan tidak ada kalah.",
      gambar: mini("M40 40h100v50h120v50", TU_KOI(14, 18) + TU_CUP(236, 112)) },
    { judul: "Lampion di jalan buntu", teks: "Di tingkat Sedang dan Sulit ada 3 lampion. Tiap lampion yang kamu ambil jadi satu bintang. Di tingkat Sulit, lampion juga membuat sekitarmu lebih terang.",
      gambar: mini("M40 130h240M160 130V46", TU_KOI(22, 108) + TU_LAMP(140, 22) + TU_CUP(244, 104)) },
    { judul: "Buntu? Pakai Petunjuk", teks: "Petunjuk menyalakan jejak 6 langkah ke arah cup teh. Kalau memakainya, bintangmu berkurang satu.",
      gambar: mini("M40 60h130v70h110", TU_KOI(16, 38) + '<g class="tu-jejak"><circle cx="112" cy="60" r="7"/><circle cx="142" cy="60" r="7"/><circle cx="170" cy="72" r="7"/><circle cx="170" cy="102" r="7"/><circle cx="176" cy="130" r="7"/><circle cx="206" cy="130" r="7"/></g>' + TU_CUP(244, 104)) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var p = e.target.closest("[data-arah]"); if (p && view === "main") { jalan(+p.dataset.arah); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { S = d; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Mulai ulang labirin ini dari pintu masuk? Langkah, waktu, dan lampion kembali ke awal.", "Mulai ulang", "Batal").then(function (ya) { if (ya && S) ulangi(); });
    else if (a === "baru") R.tanya("Ganti dengan labirin baru? Labirin ini tidak disimpan.", "Labirin baru", "Batal").then(function (ya) { if (ya && S) mulaiBaru(S.tingkat); });
    else if (a === "lagi") mulaiBaru(S.tingkat);
    else if (a === "ulangi") ulangi();
    else if (a === "lobi") history.back();
  });
  // Geser jari di papan = meluncur ke arah itu. Ketukan pendek = ke arah ketukan dilihat dari koi.
  var mulaiX = 0, mulaiY = 0, jari = null;
  function pasangPapan() {
    elPapan.addEventListener("pointerdown", function (e) { jari = e.pointerId; mulaiX = e.clientX; mulaiY = e.clientY; try { elPapan.setPointerCapture(jari); } catch (x) {} });
    elPapan.addEventListener("pointercancel", function () { jari = null; });
    elPapan.addEventListener("pointerup", function (e) {
      if (e.pointerId !== jari) return; jari = null;
      var dx = e.clientX - mulaiX, dy = e.clientY - mulaiY;
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) { var k = elKoi.getBoundingClientRect(); dx = e.clientX - (k.left + k.width / 2); dy = e.clientY - (k.top + k.height / 2); if (Math.abs(dx) < k.width / 2 && Math.abs(dy) < k.height / 2) return; }
      jalan(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 8) : (dy > 0 ? 4 : 1));
    });
  }
  var TOMBOL = { ArrowUp: 1, ArrowRight: 2, ArrowDown: 4, ArrowLeft: 8, w: 1, d: 2, s: 4, a: 8 };
  document.addEventListener("keydown", function (e) {
    var a = TOMBOL[e.key]; if (!a || view !== "main" || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    e.preventDefault(); jalan(a);
  });
  // HP diputar di tengah permainan: papan digambar ulang rebah atau tegak (permainan tetap).
  mqPutar.addEventListener("change", function () { if (view === "main" && S && !S.selesai) bukaMain(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) simpan(); });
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
