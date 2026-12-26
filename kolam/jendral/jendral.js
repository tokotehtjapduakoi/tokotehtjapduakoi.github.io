/* Jendral: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (JendralInti), rangka bersama di ../game-bersama/rangka.js.
   Kursi: 0 = kamu (bawah), lalu berlawanan jarum jam: kanan, atas, kiri. Bertiga: kanan dan kiri. Komputer hanya diberi I.pandangan(s, p).
   Main online: ruang dan server di ruang.js; di sini hanya mengubah tampilan server (kursi diputar supaya kursi sendiri selalu 0) dan memutar geraknya. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.JendralInti, app = document.getElementById("app");
  var GSK = window.GameSetKartu, KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan meja. Set kartu mengganti gambar kartunya, sama di Cangkulan, Jendral, dan Solitaire. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".jd-bingkai",
    grup: [{ kunci: "jd-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }, GSK.GRUP], efek: { kunci: "jd-efek", daftar: KOS.EFEK } });
  var JUDUL = "Jendral", K_SIMPAN = "jd-simpan", K_REKOR = "jd-rekor", K_TUTOR = "jd-tutor", K_ATUR = "jd-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var HURUF = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"], NILAI = ["3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Ratu", "Raja", "As", "2"];
  var HIAS = { 8: "cangkir", 9: "teko", 10: "lampion" };
  var LAWAN = [null, { nama: "Teko", ikon: "teko" }, { nama: "Cangkir", ikon: "cangkir" }, { nama: "Lampion", ikon: "lampion" }];
  var ARAH = { 3: [[0, 1], [1, 0], [-1, 0]], 4: [[0, 1], [1, 0], [0, -1], [-1, 0]] }, TEMPAT = { 3: ["bawah", "kanan", "kiri"], 4: ["bawah", "kanan", "atas", "kiri"] };
  var PANAH = { 3: [0, 1, 1, 2], 4: [0, 1, 2, 3] }; // sudut kanan bawah, kanan atas, kiri atas, kiri bawah: menyala saat giliran pemain ini
  var SERU = { tiga: "Tiga sama!", gandeng: "Gandeng!", urut: "Urut!", tembak: "Tembak 2!", pasang: "Sepasang!", empat: "Empat sama!" };
  var G = null;             // { s, level } ; online: { s, level, v: tampilan server, ke, no, nama, gerak, kirim, usai }
  var ON = window.JendralRuang ? window.JendralRuang.buat({ layar: layarRuang, meja: terima, putus: putus, lobi: function () { history.back(); } }) : null, jamJauh = 0;
  var SMJ = window.GameSemeja; // meja online yang semua orangnya sudah klaim nota: arena dan pesta khusus (../game-bersama/semeja.js)
  function jauh() { return !!(G && G.v); }
  function kursi(v, p) { return v.kursi.filter(function (k) { return k.kursi === (p + v.aku) % v.ruang.orang; })[0] || { nama: "Pemain", jumlah: 0, komputer: true }; } // p = nomor kursi di layar; kosong = sudah pergi sesudah permainan tamat
  var view = "lobi", sibuk = false, sesi = 0, pilih = [], pesan = "", sah = [], elK = {}, elMeja, elTengah, elTangan, elKursi = [], hPetunjuk = 0, lebarTangan = 0, tinggiTangan = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };
  var id = function (x) { return document.getElementById(x); };

  /* ---------- gambar: lambang dan hiasan J/Q/K sama dengan kartu Solitaire Kopitiam ---------- */
  var LAMBANG = '<svg class="jd-lambang" width="0" height="0" aria-hidden="true" focusable="false">' +
    '<symbol id="jd-j0" viewBox="0 0 24 24"><path d="M12 2C9 7 3 10 3 15a4.5 4.5 0 0 0 8 2.6c-.2 2-.9 3.4-2 4.4h6c-1.1-1-1.8-2.4-2-4.4A4.5 4.5 0 0 0 21 15c0-5-6-8-9-13z"/></symbol>' +
    '<symbol id="jd-j1" viewBox="0 0 24 24"><path d="M12 21.5C6 16.5 2 12.6 2 8.4a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4.200-4 8.100-10 13.100z"/></symbol>' +
    '<symbol id="jd-j2" viewBox="0 0 24 24"><circle cx="12" cy="6.800" r="4.800"/><circle cx="6.300" cy="14" r="4.800"/><circle cx="17.700" cy="14" r="4.800"/><path d="M12 10c0 6-.8 9-3 12h6c-2.200-3-3-6-3-12z"/></symbol>' +
    '<symbol id="jd-j3" viewBox="0 0 24 24"><path d="M12 1.500L20.500 12 12 22.500 3.500 12z"/></symbol>' +
    '<symbol id="jd-cangkir" viewBox="0 0 24 24"><path d="M3.500 10h13.500v3.500a6.750 6.750 0 0 1-13.500 0z"/><path d="M17 11.500h1.300a2.400 2.400 0 0 1 0 4.800H16M2.500 22h15.500M8 3c-1.200 1.600 1.200 2.600 0 4.400M12.500 3c-1.200 1.600 1.200 2.600 0 4.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></symbol>' +
    '<symbol id="jd-teko" viewBox="0 0 24 24"><path d="M6.500 9.500h9.500c3 2.500 3 8-.5 10.500h-8.500c-3.500-2.500-3.500-8-.5-10.500z"/><circle cx="11.200" cy="5.200" r="1.600"/><path d="M7.500 9.200a3.800 2.600 0 0 1 7.400 0M17.600 13l4-3.600v3.200M5 12H3.800a2.300 2.300 0 0 0 0 4.600h1.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="jd-lampion" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3M10 20.500v2M14 20.500v2" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path d="M12 5.500v13M8.500 6.500c-1.500 3.500-1.500 7.500 0 11M15.500 6.500c1.500 3.500 1.500 7.500 0 11" fill="none" stroke="#FFFDF7" stroke-width="1.100" stroke-linecap="round" opacity=".75"/></symbol></svg>';
  document.body.insertAdjacentHTML("beforeend", LAMBANG);
  var pakai = function (nama, kelas) { return '<svg class="' + kelas + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#jd-' + nama + '"/></svg>'; };
  function muka(c) {
    var j = I.gambar(c), n = I.angka(c);
    return '<span class="jd-muka' + (j % 2 ? " jd-h" : "") + (HIAS[n] ? " jd-wajah" : "") + '">' + (HIAS[n] ? GSK.wajah(n - 8, j % 2) : "") + '<span class="jd-sudut"><b>' + HURUF[n] + "</b>" + pakai("j" + j, "jd-j") + "</span>" + pakai(HIAS[n] || "j" + j, "jd-isi") + "</span>";
  }

  /* ---------- kata ---------- */
  var gb = function (j) { return I.namaGambar(j, G ? G.s.aturan : I.CONFIG); };
  var namaKartu = function (c) { return NILAI[I.angka(c)] + " " + gb(I.gambar(c)); };
  var nama = function (p) { return p && jauh() ? G.nama[p] : p ? LAWAN[pemainKe(p)].nama : "Kamu"; };
  function pemainKe(p) { return G.s.n === 3 && p === 2 ? 3 : p; } // bertiga: yang di kiri tetap Lampion
  function pangkat(i, n) { return i === 0 ? "Jendral" : i === n - 1 ? "Kopral Kerupuk" : ["", "Kolonel Kopi", "Kapten Gula"][i]; }
  function teksLawan() {
    var s = G.s, M = s.meja, x = M && HURUF[M.tinggi];
    if (!M) return s.wajib >= 0 ? "Pembuka: " + namaKartu(s.wajib) : s.giliran ? nama(s.giliran) + " memulai putaran baru" : "Bebas memulai: satuan, tiga sama, gandeng, atau urut";
    if (s.tembak) return "Kesempatan nembak 2 " + gb(M.gambar) + " dengan empat kartu sama";
    if (M.jenis === "satuan") return M.tinggi === 12 ? "Lawan: 2 " + gb(M.gambar) + (M.gambar ? ", tinggikan dengan 2 yang gambarnya di atasnya" : ", ini 2 yang paling tinggi") : "Lawan: " + gb(M.gambar) + ", lebih tinggi dari " + x;
    if (M.jenis === "urut") return "Lawan: urut " + M.panjang + " kartu" + (s.aturan.urutSamaPanjang ? "" : " atau lebih") + (s.aturan.urutSamaGambar ? " " + gb(M.gambar) : "") + ", lebih tinggi dari " + x;
    if (M.jenis === "gandeng") return "Lawan: gandeng, tiga samanya lebih tinggi dari " + x;
    return "Lawan: " + ({ tiga: "tiga sama", pasang: "sepasang" }[M.jenis] || "empat sama") + ", lebih tinggi dari " + x;
  }
  function teksGiliran() {
    var s = G.s;
    if (s.selesai.indexOf(0) >= 0) return "Kartumu sudah habis. Tinggal menunggu yang lain.";
    if (s.tembak && jauh() && s.giliran !== 0) return G.v.tembakku === "nembak" ? "Tembakanmu siap. Tunggu sebentar." : "Menunggu kesempatan nembak";
    if (s.tembak) return s.giliran ? nama(s.giliran) + " memilih nembak atau tidak" : "Nembak = permainan selesai dan kamu yang menang. Kalau tidak, tekan Lewat.";
    if (s.giliran) return s.lewat[0] ? "Kamu lewat dulu. Ikut lagi di putaran berikutnya." : "Giliran " + nama(s.giliran);
    if (s.wajib >= 0) return "Giliranmu. Kamu pegang " + namaKartu(s.wajib) + ", jadi kamu yang membuka.";
    return sah.length ? "Giliranmu" : "Belum ada kartumu yang bisa melawan. Tekan Lewat.";
  }
  function teksAlasan(a) {
    var M = G.s.meja, x = M ? HURUF[M.tinggi] : "";
    return {
      giliran: "Tunggu giliranmu dulu, ya.", lewat: "Kamu sudah lewat. Ikut lagi di putaran berikutnya.", kosong: "Pilih kartunya dulu, baru tekan Keluarkan.",
      wajib: "Putaran pertama dibuka dengan " + (G.s.wajib >= 0 ? namaKartu(G.s.wajib) : "") + (G.s.aturan.awalSatuan ? " saja." : "."),
      sepasang: "Sepasang tidak bisa keluar sendiri. Gandengkan dengan tiga sama.", empat: "Empat sama disimpan untuk menembak kartu 2.",
      gandeng: "Pasangannya harus lebih kecil dari tiga samanya, kecuali dibawa 333.",
      "urut-gambar": "Angkanya sudah urut, tapi gambarnya harus sama semua.", bentuk: "Susunan ini belum jadi. Coba satu kartu, tiga sama, gandeng, atau urut minimal 3 kartu.",
      gambar: M ? "Gambarnya harus " + gb(M.gambar) + ", sama dengan yang di meja." : "", rendah: "Masih kurang tinggi. Harus di atas " + x + ".",
      "rendah-2": "2 hanya bisa ditinggikan 2 lain. Urutannya daun, wajik, hati, lalu sekop.", "bentuk-beda": "Susunannya harus sama dengan yang di meja.",
      panjang: M ? "Urutnya harus " + M.panjang + " kartu" + (G.s.aturan.urutSamaPanjang ? "." : " atau lebih.") : "", tembak: "Empat sama hanya bisa menembak kartu 2.",
      "tembak-empat": "Sekarang waktunya nembak. Keluarkan empat kartu sama, atau tekan Lewat.",
      "tembak-nanti": "Tunggu dulu. Nembak baru boleh kalau tidak ada lagi yang meninggikan 2."
    }[a] || "Kartu itu belum bisa dikeluarkan.";
  }

  /* ---------- simpan ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: a.n === 3 ? 3 : 4, urut: a.urut === "angka" ? "angka" : "gambar" }; }
  function simpan() { if (G && !jauh() && !G.s.tamat) { var d = I.keSimpanan(G.s); d.level = G.level; R.simpan(K_SIMPAN, d); } }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN), s = d && d.v === 8 && Object.prototype.hasOwnProperty.call(LEVEL, d.level) ? I.dariSimpanan(d) : null; // diputar ulang dari kocokan: rusak atau diubah = null
    return s && !s.tamat ? { s: s, level: d.level } : null;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null; pilih = []; clearInterval(jamJauh); if (ON) ON.tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + LEVEL[d.level] + ", lawan " + (d.s.n - 1) + " · kartumu sisa " + d.s.tangan[0].length + "</span></button></div>";
    var KET = { mudah: "Lawan langsung mengeluarkan kartu terendahnya.", sedang: "Lawan menyimpan kombinasi dan kartu 2.", sulit: "Lawan ingat kartu yang sudah keluar." };
    var tombol = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + "</b><span>" + KET[k] + (r && r.main > 0 ? " Jadi Jendral " + (+r.menang || 0) + " dari " + (+r.main) + "." : "") + "</span></button>";
    }).join("");
    var jumlah = [3, 4].map(function (n) { return '<button type="button" class="btn ghost sm" data-aksi="jumlah" data-n="' + n + '" aria-pressed="' + (a.n === n) + '">' + (n === 3 ? "2 lawan" : "3 lawan") + "</button>"; }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2 id="jd-a1">Berapa lawan?</h2><div class="gm-alat jd-jumlah" role="group" aria-labelledby="jd-a1">' + jumlah + "</div>" +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + tombol + "</div>" + (ON ? '<div class="gm-pilih" id="jd-online"><h2>Main online</h2><button type="button" class="btn" data-ruang="pilih"><b>Dari HP masing-masing</b><span>3 sampai 4 orang, boleh beda tempat. Ajak teman lewat WhatsApp.</span></button></div>' : "") +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
    if (ON) segarOnline();
  }
  // Belum dipasang di server = tombolnya hilang. Masih punya ruang atau baru diajak = jalan pintas ke ruang itu.
  function segarOnline() {
    var tanda = sesi; ON.cek().then(function (h) {
      var kotak = id("jd-online"), k = h.ruang ? h.ruang.kode : h.siap ? ON.undangan() : ""; if (tanda !== sesi || !kotak) return;
      if (h.belum) return kotak.remove();
      if (!k) return;
      var b = R.el("button", "btn gold"); b.type = "button"; b.dataset.ruang = "kembali"; b.dataset.kode = k;
      b.append(R.el("b", "", (h.ruang ? "Kembali ke ruang " : "Masuk ruang ") + k), R.el("span", "", h.ruang ? (h.ruang.status === "main" ? "Permainannya masih jalan." : "Kursimu masih ada.") : "Ajakan temanmu tadi.")); kotak.insertBefore(b, kotak.children[1]);
    });
  }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  function mainBaru(level, n) { R.gerbang("jendral").then(function (boleh) { if (!boleh) return; G = { s: I.bagi(benihBaru(), n), level: level }; pesan = G.s.kocokUlang ? "Ada yang tidak kebagian J, Q, atau K, jadi kartu dikocok ulang." : I.angka(G.s.wajib) ? "Kartu 3 daun ikut terbuang. Pembukanya " + namaKartu(G.s.wajib) + "." : ""; simpan(); bukaMain(true); }); }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mainBaru(level, atur().n); });
    else mainBaru(level, atur().n);
  }

  /* ---------- meja ---------- */
  function bukaMain(baru) {
    view = "main"; sesi++; sibuk = true; pilih = []; elK = {}; elKursi = []; lebarTangan = 0;
    alamat(jauh() ? G.v.ruang.kode : "");
    if (SMJ) { if (jauh()) SMJ.meja("jendral", G.v.ruang.kode, G.ke); else SMJ.meja(); }
    var s = G.s, kursi = "", panah = "", i;
    for (i = 0; i < s.n; i++) kursi += '<li class="jd-kursi jd-k-' + TEMPAT[s.n][i] + '" data-p="' + i + '">' + (i ? '<span class="jd-muka-orang">' + (jauh() ? "" : pakai(LAWAN[pemainKe(i)].ikon, "")) + "</span>" : "") +
      '<b></b><span class="jd-jml"><i aria-hidden="true"></i><span></span></span><em class="jd-tanda" hidden></em></li>';
    for (i = 0; i < 4; i++) panah += '<svg class="jd-panah jd-panah' + i + '" data-dari="' + PANAH[s.n][i] + '" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 34C22 34 34 24 34 9"/><path d="M27 15l7-8 5 9"/></svg>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="jd-mainan" id="jd-mainan"><section class="card gm-hasil" id="jd-hasil" hidden></section>' +
      '<div class="jd-bingkai" id="jd-bingkai"><div class="jd-meja' + (jauh() ? " jd-jauh" : "") + '" id="jd-meja">' + panah + '<ul class="jd-daftar" aria-label="Pemain, berlawanan jarum jam">' + kursi + "</ul>" +
      (s.sisa.length && s.aturan.sisaBertiga === "tertutup" ? '<div class="jd-sisa jd-dibuang"><i aria-hidden="true"></i><span>1 kartu dibuang</span></div>' : s.sisa.length ? '<div class="jd-sisa"><span class="jd-kartu-mini" role="img" aria-label="Kartu sisa, tidak dipakai: ' + namaKartu(s.sisa[0]) + '">' + muka(s.sisa[0]) + "</span><span>Sisa</span></div>" : "") +
      '<div class="jd-tengah" id="jd-tengah" role="img"></div><p class="jd-seru" id="jd-seru" aria-hidden="true"></p></div></div>' +
      '<div class="jd-sisi" id="jd-sisi"><div class="jd-kabar"><p class="jd-lawan" id="jd-lawan"></p><p class="jd-pesan small" id="jd-pesan"></p></div>' + (jauh() ? '<p class="jd-putus" id="jd-putus" role="status" hidden>Sinyalmu terputus. Sedang menyambung lagi.</p><button type="button" class="btn gold" id="jd-hadir" data-aksi="hadir" hidden><b>Aku kembali</b><span class="gm-ket">Komputer sedang menggantikanmu.</span></button>' : "") +
      '<div class="jd-tangan" id="jd-tangan" role="group" aria-label="Kartumu"></div>' +
      '<div class="jd-utama"><button type="button" class="btn ghost" data-aksi="lewat">Lewat</button><button type="button" class="btn gold" data-aksi="keluarkan">Keluarkan</button></div>' + (jauh() ? '<div class="jd-reaksi" id="jd-reaksi" role="group" aria-label="Kirim reaksi">' +
        ON.REAKSI.map(function (t, k) { return '<button type="button" class="btn ghost sm" data-aksi="reaksi" data-n="' + k + '">' + t + "</button>"; }).join("") + "</div>" : "") +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button><button type="button" class="btn ghost sm" data-aksi="urutkan"></button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' + (jauh() ? '<button type="button" class="btn ghost sm" data-ruang="keluar">Keluar</button>' : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + "</div></div></div>";
    elMeja = id("jd-meja"); elTengah = id("jd-tengah"); elTangan = id("jd-tangan"); elKursi = [].slice.call(app.querySelectorAll(".jd-kursi")); namai();
    s.tumpukan.slice(-2).forEach(function (t) { taruhSet(t.pemain, t.kartu, false); });
    R.catat("jendral"); segar();
    R.paskan(function () { var u = app.querySelector("#jd-sisi .jd-utama"); if (u && u.getBoundingClientRect().bottom > innerHeight) id("jd-mainan").scrollIntoView({ block: "start" }); });
    var tanda = sesi, jeda = baru && gerak() ? bagikan() : 0;
    tunggu(jeda).then(function () { if (tanda === sesi) proses(); });
  }
  // Nama lewat textContent: online, namanya diketik member lain.
  function namai() {
    elKursi.forEach(function (e, p) {
      e.querySelector("b").textContent = nama(p); if (!p || !jauh()) return;
      var k = kursi(G.v, p), o = e.querySelector(".jd-muka-orang"), i = ["teko", "cangkir", "lampion", "teko"][k.kursi || 0];
      if (k.komputer) o.innerHTML = pakai(i, ""); else o.textContent = Array.from(k.nama)[0].toUpperCase();
      e.classList.toggle("jd-otomatis", k.otomatis);
    });
  }
  // Kartu dibagikan: punggung kartu terlempar ke tiap kursi, kartumu mendarat satu-satu.
  function bagikan() {
    var n = G.s.n, i;
    for (i = 0; i < n * 4; i++) {
      var e = R.el("i", "jd-lempar"), a = arahPx(i % n); e.style.setProperty("--dx", a[0]); e.style.setProperty("--dy", a[1]); e.style.animationDelay = i * 55 + "ms";
      e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); elMeja.appendChild(e);
    }
    [].forEach.call(elTangan.children, function (k, j) { k.style.setProperty("--i", j); k.classList.add("jd-bagi"); });
    R.Bunyi.bagi(6, 110);
    tunggu(1300).then(function () { [].forEach.call(document.querySelectorAll(".jd-bagi"), function (k) { k.classList.remove("jd-bagi"); }); });
    return 1200;
  }
  function arahPx(p) { var a = ARAH[G.s.n][p]; return [a[0] * elMeja.clientWidth * .42 + "px", a[1] * elMeja.clientHeight * .46 + "px"]; }

  /* ---------- tangan: satu baris bila tiap kartu masih terlihat 27 px, kalau tidak dua baris ---------- */
  function urutTangan() {
    var a = G.s.tangan[0].slice(), angka = atur().urut === "angka";
    return a.sort(function (x, y) { return angka ? I.angka(x) - I.angka(y) || x - y : x - y; });
  }
  function tataTangan() {
    var a = urutTangan(), L = elTangan.clientWidth, cs = getComputedStyle(elTangan), kw = parseFloat(cs.getPropertyValue("--kw")), kt = kw * 1.4, n = a.length;
    var baris = n < 2 || (L - kw) / (n - 1) >= 27 ? 1 : 2, per = Math.ceil(n / baris), aktifEl = document.activeElement;
    Object.keys(elK).forEach(function (c) { if (a.indexOf(+c) < 0) { elK[c].remove(); delete elK[c]; } });
    // Tinggi tangan tidak menyusut saat kartu berkurang, supaya tombol di bawahnya tidak bergeser di tengah permainan.
    if (lebarTangan !== L) { lebarTangan = L; tinggiTangan = 0; }
    var antar = Math.max(kt * .72, 66), isi = kt + (baris - 1) * antar; // 66 = sudut kartu 40 + kartu terpilih naik 22 + bingkai
    tinggiTangan = Math.max(tinggiTangan, isi); elTangan.style.height = Math.ceil(30 + tinggiTangan) + "px";
    a.forEach(function (c, i) {
      var e = elK[c];
      if (!e) { e = elK[c] = R.el("button", "jd-kartu"); e.type = "button"; e.dataset.c = c; e.innerHTML = '<span class="jd-dalam">' + muka(c) + "</span>"; } // muka = HTML dari kode, bukan data
      if (elTangan.children[i] !== e) elTangan.insertBefore(e, elTangan.children[i] || null);
      var b = Math.floor(i / per), k = i % per, m = b ? n - per : per, langkah = Math.min(kw * .82, m > 1 ? (L - kw) / (m - 1) : 0), x = (L - kw - langkah * (m - 1)) / 2 + k * langkah;
      e.style.transform = "translate(" + x.toFixed(1) + "px," + (26 + (tinggiTangan - isi) / 2 + b * antar).toFixed(1) + "px) rotate(" + ((k - (m - 1) / 2) * .5).toFixed(2) + "deg)"; e.style.zIndex = i + 1;
    });
    if (aktifEl && aktifEl !== document.activeElement && aktifEl.isConnected) aktifEl.focus({ preventScroll: true });
  }
  function segarTangan() {
    var giliranku = !G.s.tamat && G.s.giliran === 0 && !sibuk;
    // Setelah memilih, yang tetap terangkat hanya kartu yang masih bisa menemani pilihan itu.
    var cocok = pilih.length ? sah.filter(function (x) { return pilih.every(function (c) { return x.indexOf(c) >= 0; }); }) : sah; if (!cocok.length) cocok = sah;
    var bisa = {}; cocok.forEach(function (x) { x.forEach(function (c) { bisa[c] = 1; }); });
    Object.keys(elK).forEach(function (c) {
      var e = elK[c], naik = pilih.indexOf(+c) >= 0, belum = giliranku && !bisa[c] && !naik;
      e.classList.toggle("jd-naik", naik); e.classList.toggle("jd-bisa", giliranku && !!bisa[c] && !naik);
      e.setAttribute("aria-pressed", naik ? "true" : "false"); e.setAttribute("aria-label", namaKartu(+c) + (belum ? ", belum bisa dipakai" : ""));
    });
    var k = app.querySelector('[data-aksi="keluarkan"]'), l = app.querySelector('[data-aksi="lewat"]'), siap = giliranku && I.sah(G.s, 0, pilih).ok;
    k.classList.toggle("jd-siap", siap); k.classList.toggle("jd-belum", !siap); // tetap bisa ditekan: alasannya dijelaskan
    l.disabled = !giliranku || !G.s.meja; l.classList.toggle("gold", giliranku && !!G.s.meja && !sah.length); l.classList.toggle("ghost", !l.classList.contains("gold"));
    app.querySelector('[data-aksi="petunjuk"]').disabled = !giliranku;
    app.querySelector('[data-aksi="urutkan"]').textContent = atur().urut === "angka" ? "Urutkan gambar" : "Urutkan angka";
  }
  function segarKursi() {
    var s = G.s;
    elKursi.forEach(function (e, p) {
      var urut = s.selesai.indexOf(p), n = s.tangan[p].length, t = e.querySelector(".jd-tanda"), aktif = !s.tamat && s.giliran === p;
      e.querySelector(".jd-jml span").textContent = n; e.querySelector(".jd-jml").setAttribute("aria-label", n + " kartu"); e.querySelector(".jd-jml").setAttribute("role", "img");
      e.classList.toggle("jd-aktif", aktif); if (aktif) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current");
      e.classList.toggle("jd-lewat", s.lewat[p] === 1); e.classList.toggle("jd-hampir", n > 0 && n < 4); e.classList.toggle("jd-habis", urut >= 0);
      t.textContent = urut === 0 ? "Jendral" : urut > 0 ? "Ke-" + (urut + 1) : s.lewat[p] === 1 ? "Lewat" : jauh() && p && kursi(G.v, p).otomatis ? "Pergi" : ""; t.hidden = !t.textContent;
    });
    elMeja.querySelectorAll(".jd-panah").forEach(function (e) { e.classList.toggle("jd-nyala", !s.tamat && +e.dataset.dari === s.giliran); });
  }
  function kabar() { id("jd-lawan").textContent = teksLawan(); id("jd-pesan").textContent = pesan || teksGiliran(); }
  function segar() {
    sah = !G.s.tamat && G.s.giliran === 0 ? I.semuaLangkah(G.s, 0) : [];
    tataTangan(); segarTangan(); segarKursi(); kabar();
    var M = G.s.meja; elTengah.setAttribute("aria-label", M ? "Di meja, dari " + nama(M.pemain) + ": " + M.kartu.map(namaKartu).join(", ") : "Meja kosong");
  }
  function taruhSet(p, kk, baru) {
    var e = R.el("div", "jd-set" + (baru ? " jd-baru" : "") + (kk.length > 1 ? " jd-kombo" : "")), a = arahPx(p), lebar = elTengah.clientWidth, tw = parseFloat(getComputedStyle(elMeja).getPropertyValue("--tw"));
    var langkah = Math.max(17, Math.min(tw * .66, (lebar - tw) / Math.max(1, kk.length - 1)));
    elTengah.querySelectorAll(".jd-set").forEach(function (x) { if (x.classList.contains("jd-bawah")) x.remove(); else x.className = "jd-set jd-bawah"; });
    e.style.setProperty("--dx", a[0]); e.style.setProperty("--dy", a[1]); e.style.setProperty("--l", langkah.toFixed(1) + "px"); e.style.setProperty("--n", kk.length);
    e.classList.add("jd-atas"); e.innerHTML = kk.map(function (c, i) { return '<span class="jd-letak" style="--i:' + i + '">' + muka(c) + "</span>"; }).join("");
    elTengah.appendChild(e);
  }
  // Meninggikan: kartu baru membanting, yang lama tersentak. Nembak 2: bidikan mengunci kartu 2, lalu terpental.
  function tinggikan(jenis) {
    var atas = elTengah.querySelector(".jd-atas"), bawah = elTengah.querySelector(".jd-bawah"), tanda = sesi; if (!bawah) return;
    if (jenis !== "tembak") { if (jenis === "satuan") atas.classList.add("jd-tindih"); bawah.classList.add("jd-sentak"); return; }
    var b = R.el("i", "jd-bidik"); elMeja.appendChild(b); setTimeout(function () { b.remove(); }, 620);
    bawah.classList.add("jd-kena"); bawah.addEventListener("animationend", function (e) { if (e.target === bawah) bawah.remove(); });
    setTimeout(function () { if (tanda === sesi && elTengah.isConnected) GSK.ledak(elMeja, elTengah); }, 330);
  }
  function gelar(p) { // bintang Jendral menempel di kursi yang habis paling dulu
    elKursi[p].insertAdjacentHTML("beforeend", '<svg class="jd-bintang" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l5.300 11.300L37.500 15l-9 8.600 2.300 12.400L20 30l-10.800 6 2.300-12.400-9-8.600 12.200-1.700z"/><circle cx="20" cy="20.500" r="5"/></svg>');
  }
  function seru(teks, besar) {
    var e = id("jd-seru"); e.textContent = teks; e.className = "jd-seru"; void e.offsetWidth; e.classList.add("jd-muncul"); if (besar) e.classList.add("jd-besar");
  }
  function getarMeja() { if (!gerak()) return; var b = id("jd-bingkai"); b.classList.remove("jd-getar"); void b.offsetWidth; b.classList.add("jd-getar"); }

  /* ---------- alur ---------- */
  function proses() {
    if (!G || view !== "main") return;
    if (jauh()) { G.gerak = false; return putarJauh(); }
    if (G.s.tamat || G.s.selesai.indexOf(0) >= 0) return tuntaskan();
    var p = G.s.giliran, tanda = sesi;
    if (p === 0) {
      sibuk = false; segar(); if (sah.length) R.Bunyi.tik();
      R.umumkan(teksGiliran() + (sah.length ? ". " : " ") + teksLawan() + "."); return;
    }
    sibuk = true; segar();
    tunggu(gerak() ? 760 : 420).then(function () {
      if (tanda !== sesi || !G) return;
      var kk = I.pikir(I.pandangan(G.s, p), G.level);
      jalankan(p, kk);
    });
  }
  // Satu langkah (kk = kartu, null = lewat) beserta geraknya, lalu lanjut ke giliran berikutnya.
  function jalankan(p, kk) {
    var h = kk ? I.main(G.s, p, kk) : I.lewat(G.s, p);
    if (!h.ok) { pesan = teksAlasan(h.alasan); R.Bunyi.salah(); segar(); return; }
    gerakkan(p, kk, h);
  }
  // Gerak satu langkah yang sudah sah: h = { s: keadaan sesudahnya, kombo, habis, pemenang }.
  function gerakkan(p, kk, h) {
    var tanda = sesi, jeda = 0, teks, lama = G.s; G.s = h.s; sibuk = true; pesan = ""; hapusPetunjuk(); simpan();
    pilih = jauh() && p ? pilih.filter(function (c) { return G.s.tangan[0].indexOf(c) >= 0; }) : []; // online: kartu yang sudah disiapkan tidak hilang saat orang lain jalan
    if (kk) {
      var dua = h.kombo.jenis === "satuan" && h.kombo.tinggi === 12, ramai = kk.length > 1 || dua;
      taruhSet(p, kk, gerak()); if (gerak() && lama.meja) tinggikan(h.kombo.jenis); teks = nama(p) + " mengeluarkan " + kk.map(namaKartu).join(", ");
      if (ramai) { seru(SERU[h.kombo.jenis] || "Kartu 2!", h.kombo.jenis === "tembak"); getarMeja(); R.Bunyi.bagus(); } else R.Bunyi.taruh(I.angka(kk[0]));
      jeda = ramai ? 650 : 120;
      if (h.kombo.jenis === "tembak") gelar(p); // nembak = permainan selesai, langsung jadi Jendral
    } else { teks = nama(p) + " lewat"; R.Bunyi.taruh(0); }
    if (h.pemenang < 0 && !h.habis) { R.umumkan(teks + "."); segar(); return tunggu(gerak() ? jeda : 60).then(function () { if (tanda === sesi) proses(); }); }
    // Putaran habis atau kartu seseorang habis: kursi dan tulisan giliran baru diganti sesudah geraknya selesai.
    tataTangan(); segarTangan(); elKursi[p].querySelector(".jd-jml span").textContent = G.s.tangan[p].length;
    if (!kk) { elKursi[p].classList.add("jd-lewat"); var t = elKursi[p].querySelector(".jd-tanda"); t.textContent = "Lewat"; t.hidden = false; }
    if (lama.giliran >= 0) elKursi[lama.giliran].classList.remove("jd-aktif"); id("jd-pesan").textContent = teks + ".";
    var urut = G.s.selesai.indexOf(p);
    R.umumkan(teks + "." + (h.habis ? " Kartu " + nama(p) + " habis." : "") + (h.pemenang >= 0 ? " Putaran dimenangkan " + nama(h.pemenang) + "." : ""));
    tunggu(gerak() ? jeda + 380 : 250).then(function () {
      if (tanda !== sesi) return;
      if (h.habis && urut >= 0) { var jendral = urut === 0 && !(h.kombo && h.kombo.jenis === "satuan" && h.kombo.tinggi === 12); if (jendral) gelar(p); if (gerak()) GSK.ledak(elMeja, elKursi[p]); seru(jendral ? (p ? nama(p) + " jadi Jendral!" : "Kamu Jendral!") : p ? nama(p) + " habis!" : "Kartumu habis!", true); getarMeja(); if (!p) R.Bunyi.bagus(); return tunggu(gerak() ? 1000 : 350); }
    }).then(function () { if (tanda === sesi) return sapu(h.pemenang); });
  }
  // Akhir putaran: kartu di meja tersapu ke pemenangnya, lalu giliran berikutnya. w = -1: putaran belum habis.
  function sapu(w) {
    var tanda = sesi;
    return Promise.resolve().then(function () {
      if (w >= 0) {
        var a = arahPx(w); id("jd-lawan").textContent = (w ? nama(w) + " menang" : "Kamu menang") + " putaran ini"; id("jd-pesan").textContent = "";
        elKursi[w].classList.add("jd-menang");
        elTengah.querySelectorAll(".jd-set").forEach(function (e) { e.style.setProperty("--dx", a[0]); e.style.setProperty("--dy", a[1]); e.classList.remove("jd-baru"); e.classList.add("jd-sapu"); });
        if (!w) R.Bunyi.bagus();
        return tunggu(gerak() ? 720 : 300);
      }
    }).then(function () {
      if (tanda !== sesi) return;
      if (w >= 0) { elTengah.innerHTML = ""; elKursi[w].classList.remove("jd-menang"); }
      proses();
    });
  }
  // Kartumu sudah habis: sisa permainan antar komputer dihitung langsung, kamu tidak perlu menunggu.
  function tuntaskan() {
    sibuk = true;
    while (!G.s.tamat) { var p = G.s.giliran, kk = I.pikir(I.pandangan(G.s, p), G.level); G.s = (kk ? I.main(G.s, p, kk) : I.lewat(G.s, p)).s; }
    selesai();
  }
  function selesai() {
    var urut = I.urutanSelesai(G.s), n = G.s.n, aku = urut.indexOf(0), menang = aku === 0, kotak = id("jd-hasil"), rek = R.muat(K_REKOR) || {}, r = rek[G.level], on = jauh(); clearInterval(jamJauh);
    r = r && Number.isInteger(r.main) && Number.isInteger(r.menang) ? r : { main: 0, menang: 0 };
    if (!on) { r.main++; if (menang) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek); R.hapus(K_SIMPAN); }
    pesan = ""; elTengah.innerHTML = ""; tataTangan(); segarKursi(); id("jd-sisi").hidden = true; id("jd-bingkai").classList.add("jd-usai");
    var judul = menang ? "Kamu Jendral!" : "Kamu " + pangkat(aku, n);
    var korban = G.s.korban, penembak = korban != null ? G.s.meja.pemain : -1;
    var ket = penembak === 0 ? "Tembakanmu kena. 2 terakhir punya " + nama(korban) + ", jadi dia yang paling bawah." : korban === 0 ? "2 terakhirmu ditembak " + nama(penembak) + " dengan empat kartu sama. Permainan langsung selesai."
      : penembak > 0 ? nama(penembak) + " menembak 2 punya " + nama(korban) + ". Permainan langsung selesai."
      : menang ? "Kartumu habis paling dulu. Semua hormat!" : aku === n - 1 ? "Kali ini kebagian kerupuk. Kocok lagi, siapa tahu giliranmu naik pangkat." : "Tinggal selangkah lagi dari kursi Jendral. Coba sekali lagi?";
    var ol = R.el("ol", "jd-pangkat");
    urut.forEach(function (p, i) { var li = R.el("li", p ? "" : "jd-aku"); li.append(R.el("span", "jd-no", String(i + 1)), R.el("b", "", nama(p)), R.el("span", "", pangkat(i, n))); ol.append(li); });
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", on ? "Keluar dari ruang" : "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; if (on) { ganti.dataset.ruang = "keluar"; tungguTuan(lagi); } else ganti.dataset.aksi = "lobi";
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), ol, lagi, ganti); kotak.hidden = false;
    R.umumkan(judul + ". " + ket);
    if (on && SMJ) SMJ.pesta(kotak);
    if (menang) { R.rayakan(kotak); hujanKartu(); if (!on) R.juara("jendral", G.level, kotak); } else R.hibur(kotak);
    lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "center", behavior: gerak() ? "smooth" : "auto" });
  }
  // Momen menang: kartu melayang turun sekali. Mode ringan / kurangi gerakan: tidak ada.
  function hujanKartu() {
    if (!gerak()) return;
    for (var i = 0, n = document.body.classList.contains("gm-ef-meriah") ? 20 : 10; i < n; i++) {
      var e = R.el("div", "jd-hujan"); e.setAttribute("aria-hidden", "true"); e.innerHTML = muka(I.kartu(i % 4, 12 - i % 5));
      e.style.left = 3 + i % 10 * 9.6 + "vw"; e.style.setProperty("--p", (i % 2 ? 1 : -1) * (160 + i * 22) + "deg"); e.style.animationDelay = (i * 7 % 10) * 110 + (i > 9 ? 700 : 0) + "ms";
      e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); document.body.appendChild(e);
    }
  }

  /* ---------- tombol ---------- */
  function ketuk(c) {
    if (G.s.tamat) return;
    var i = pilih.indexOf(c), M = G.s.meja; hapusPetunjuk(); pesan = "";
    if (i >= 0) pilih.splice(i, 1);
    else if (M && M.jenis === "satuan" && M.tinggi < 12 && pilih.length === 1) pilih = [c]; // melawan satuan: ketukan berikutnya mengganti pilihan
    else pilih.push(c);
    R.Bunyi.tik(); segarTangan(); kabar();
  }
  function keluarkan() {
    if (sibuk || G.s.giliran !== 0) { pesan = teksAlasan(G.s.lewat[0] ? "lewat" : "giliran"); kabar(); R.umumkan(pesan); return; }
    var h = I.sah(G.s, 0, pilih);
    if (!h.ok) {
      pesan = teksAlasan(h.alasan); kabar(); R.Bunyi.salah(); R.umumkan(pesan);
      if (gerak()) pilih.forEach(function (c) { var e = elK[c]; e.classList.remove("jd-geleng"); void e.offsetWidth; e.classList.add("jd-geleng"); });
      return;
    }
    if (jauh()) kirim(pilih.slice()); else jalankan(0, pilih.slice());
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); Object.keys(elK).forEach(function (c) { elK[c].classList.remove("jd-sorot"); }); }
  function petunjuk() {
    if (sibuk || G.s.giliran !== 0) return;
    var kk = I.pikir(I.pandangan(G.s, 0), "sedang"); hapusPetunjuk(); pilih = kk ? kk.slice() : [];
    if (kk) pesan = "Coba keluarkan kartu yang menyala.";
    else if (sah.length) { kk = sah.slice().sort(function (a, b) { return a.length - b.length || I.angka(a[0]) - I.angka(b[0]); })[0]; pesan = "Yang menyala bisa melawan, tapi lebih hemat kalau lewat dulu."; }
    else pesan = "Belum ada kartu yang bisa melawan. Tekan Lewat.";
    segarTangan(); kabar(); R.Bunyi.tik(); R.umumkan(pesan + (kk ? " " + kk.map(namaKartu).join(", ") + "." : ""));
    (kk || []).forEach(function (c) { elK[c].classList.add("jd-sorot"); }); hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }

  /* ---------- main online ---------- */
  function alamat(kode) {
    var u = location.pathname + (kode ? "?ruang=" + kode : "") + "#main";
    try { if (location.hash === "#main") history.replaceState({ ruang: 1 }, "", u); else history.pushState({ ruang: 1 }, "", u); } catch (e) { location.hash = "main"; }
  }
  function layarRuang(isi, kode) { // isi = HTML tetap dari ruang.js, kode = kode ruang yang sudah dirapikan
    view = "ruang"; sesi++; sibuk = false; G = null; clearInterval(jamJauh); alamat(kode);
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi jd-ruang">' + isi + "</section>";
    if (SMJ && id("jd-kursi")) SMJ.ajak(id("jd-kursi"), "jendral", kode);
  }
  // Tampilan server -> bentuk keadaan inti.js. Tangan lawan hanya panjangnya. Kesempatan nembak: gilirannya 0 hanya kalau server menanyaiku.
  function dariServer(v) {
    var n = v.ruang.orang, m = v.meja, putar = function (x) { return (x - v.aku + n) % n; }, i, tangan = [], lewat = [];
    for (i = 0; i < n; i++) { tangan.push(i ? new Array(kursi(v, i).jumlah).fill(-1) : v.tangan); lewat.push(m.lewat[(i + v.aku) % n] ? 1 : 0); }
    return { n: n, aturan: I.CONFIG, tangan: tangan, sisa: new Array(m.dibuang).fill(-1), buang: [], giliran: m.giliran == null ? (v.tembakku === "tanya" ? 0 : -1) : putar(m.giliran), wajib: m.wajib == null ? -1 : m.wajib,
      meja: m.meja && Object.assign(I.bentuk(m.meja.kartu), { pemain: putar(m.meja.pemain), kartu: m.meja.kartu }), tembak: m.tembak,
      tumpukan: m.tumpukan.map(function (t) { return { pemain: putar(t.pemain), kartu: t.kartu }; }), lewat: lewat, selesai: m.selesai.map(putar), tamat: m.tamat, korban: m.korban == null ? null : putar(m.korban), langkah: [] };
  }
  function terima(v) {
    var baru = !jauh() || G.ke !== v.meja.ke, n = v.ruang.orang, i, nm = [];
    for (i = 0; i < n; i++) nm.push(v.kursi.length < n && !baru ? G.nama[i] : kursi(v, i).nama);
    if (baru) {
      if (v.meja.tamat && v.kursi.length < n) return layarRuang('<h2>Permainan sudah selesai</h2><p>Ada yang sudah pergi dari ruang ini. Kumpulkan teman lagi untuk main berikutnya.</p><button type="button" class="btn gold" data-aksi="lagi-ruang">Buka lagi ruangnya</button><button type="button" class="btn ghost sm" data-ruang="keluar">Keluar dari ruang</button>', v.ruang.kode);
      G = { v: v, level: "sedang", nama: nm, ke: v.meja.ke, no: v.meja.no, s: dariServer(v), reaksi: {} };
      pesan = v.meja.kocok && !v.meja.catatan.length ? "Ada yang tidak kebagian J, Q, atau K, jadi kartu dikocok ulang." : v.meja.wajib != null && I.angka(v.meja.wajib) ? "Kartu 3 daun ikut terbuang. Pembukanya " + namaKartu(v.meja.wajib) + "." : "";
      v.kursi.forEach(function (k) { if (k.reaksi) G.reaksi[k.kursi] = k.reaksi.id; });
      G.gerak = true; bukaMain(!v.meja.catatan.length); clearInterval(jamJauh); jamJauh = setInterval(hitungMundur, 500); return;
    }
    G.v = v; G.nama = nm;
    if (G.usai) return;
    namai(); id("jd-hadir").hidden = !kursi(v, 0).otomatis;
    v.kursi.forEach(function (k) { if (k.reaksi && G.reaksi[k.kursi] !== k.reaksi.id) { G.reaksi[k.kursi] = k.reaksi.id; gelembung((k.kursi - v.aku + n) % n, k.reaksi.nomor); } });
    if (!G.gerak) putarJauh();
  }
  // Putar kejadian yang belum dilihat satu per satu. Tertinggal jauh atau layar tersembunyi = langsung ke keadaan terakhir.
  function putarJauh() {
    var v = G.v, n = v.ruang.orang, antre = v.meja.catatan.filter(function (e) { return e.n > G.no; }), e = antre[0], putar = function (x) { return x == null ? -1 : (x - v.aku + n) % n; };
    if (!e || antre.length > 4 || e.n !== G.no + 1 || document.hidden) {
      var lompat = !!e, no = G.no; G.no = v.meja.no; G.s = dariServer(v);
      if (lompat) { pilih = []; elTengah.innerHTML = ""; G.s.tumpukan.slice(-2).forEach(function (t) { taruhSet(t.pemain, t.kartu, false); }); }
      if (G.s.tamat) { G.usai = true; return selesai(); }
      sibuk = !!G.kirim; pilih = pilih.filter(function (c) { return G.s.tangan[0].indexOf(c) >= 0; }); segar(); hitungMundur();
      if (G.kabar !== G.no || no !== G.no) { G.kabar = G.no; if (G.s.giliran === 0) R.Bunyi.tik(); R.umumkan(teksGiliran() + ". " + teksLawan() + "."); }
      return;
    }
    var p = putar(e.p), w = putar(e.w), s = antre.length === 1 ? dariServer(v) : sesudah(G.s, p, e, w); G.no = e.n; G.gerak = true; hitungMundur();
    if (p < 0) { G.s = s; sibuk = true; pesan = ""; pilih = []; sapu(w); return; } // kesempatan nembak lewat tanpa tembakan
    gerakkan(p, e.k, { s: s, kombo: e.k && Object.assign(I.bentuk(e.k), e.t ? { jenis: "tembak" } : {}), habis: e.h, pemenang: w });
  }
  // Keadaan antara, hanya untuk layar, saat beberapa kejadian datang sekaligus.
  function sesudah(s, p, e, w) {
    s = JSON.parse(JSON.stringify(s)); s.giliran = -1; s.wajib = -1; s.tembak = false;
    if (p >= 0 && e.k) { s.tangan[p] = p ? s.tangan[p].slice(e.k.length) : s.tangan[0].filter(function (c) { return e.k.indexOf(c) < 0; }); s.meja = Object.assign(I.bentuk(e.k), { pemain: p, kartu: e.k }); if (e.h) s.selesai.push(p); }
    else if (p >= 0) s.lewat[p] = 1;
    if (w >= 0) { s.meja = null; s.lewat = s.lewat.map(function () { return 0; }); }
    return s;
  }
  function kirim(kk) {
    if (G.kirim) return; var g0 = G, gagal = ""; G.kirim = true; sibuk = true; segarTangan();
    ON.main(G.no, kk).then(function (v) { if (v) gagal = v.basi ? "Mejanya baru saja berubah. Lihat lagi, lalu pilih." : v.alasan ? teksAlasan(v.alasan) : ""; }, function (e) { gagal = ON.kalimat(e); }).then(function () {
      g0.kirim = false; if (G !== g0 || G.usai || view !== "main") return;
      if (gagal) { pesan = gagal; R.Bunyi.salah(); R.umumkan(gagal); }
      if (!G.gerak) { sibuk = false; segar(); }
    });
  }
  // Sisa waktu di kursi yang sedang jalan; kesempatan nembak: di tulisan bawah meja, sama untuk semua orang.
  function hitungMundur() {
    if (!jauh() || view !== "main" || G.usai) return;
    var s = G.s, d = Math.min(30, Math.ceil(ON.sisa() / 1000)), tampil = !G.gerak && G.v.meja.no === G.no;
    elKursi.forEach(function (e, p) {
      var k = kursi(G.v, p), ya = tampil && !s.tembak && s.giliran === p && !k.komputer && !k.otomatis;
      if (ya) e.dataset.dtk = d; else delete e.dataset.dtk; e.classList.toggle("jd-buru", ya && d <= 10);
    });
    if (tampil && s.tembak) id("jd-pesan").dataset.dtk = Math.min(7, d); else delete id("jd-pesan").dataset.dtk;
  }
  function putus(ya) { R.sinyal(id("jd-putus"), ya); }
  function tungguTuan(b) {
    if (G.v.ruang.tuan) return; var t = sesi, tuan = G.v.kursi.filter(function (k) { return k.tuan; })[0]; b.disabled = true; b.textContent = "Menunggu " + (tuan ? tuan.nama : "tuan rumah") + " mengocok lagi";
    setTimeout(function buka() { if (t !== sesi || !G) return; if (!G.v.ruang.tuan && ON.umur() < 46000) return setTimeout(buka, 3000); b.disabled = false; b.textContent = "Main lagi"; }, 3000);
  }
  function gelembung(p, r) {
    var e = elKursi[p], b, lama = e && e.querySelector(".jd-balon"); if (!e || !ON.REAKSI[r]) return; if (lama) lama.remove();
    b = R.el("span", "jd-balon", ON.REAKSI[r]); b.setAttribute("aria-hidden", "true"); e.append(b); R.Bunyi.taruh(6); if (p) R.umumkan(nama(p) + ": " + ON.REAKSI[r]);
    setTimeout(function () { b.remove(); }, 2400);
  }
  function kirimReaksi(n) {
    var semua = id("jd-reaksi").querySelectorAll("button"); if (semua[0].disabled) return;
    semua.forEach(function (x) { x.disabled = true; }); setTimeout(function () { semua.forEach(function (x) { x.disabled = false; }); }, 3200);
    ON.reaksi(n).catch(function () {});
  }

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(x, y, gmb, an, kelas) {
    return '<g transform="translate(' + x + " " + y + ')" class="' + (gmb % 2 ? "tu-h" : "tu-m") + " " + (kelas || "") + '"><rect class="tu-muka" width="46" height="66" rx="6"/><text x="7" y="24">' + HURUF[an] + '</text><use href="#jd-j' + gmb + '" x="16" y="32" width="24" height="24"/></g>';
  }
  function deret(x, y, l, jarak) { return l.map(function (k, i) { return mini(x + i * (jarak || 30), y, k[0], k[1]); }).join(""); }
  var gbr = function (isi) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + isi + "</svg>"; }, panahT = function (x, y) { return '<path class="tu-panah" d="M' + x + " " + y + 'h26m-9-8l9 8-9 8"/>'; };
  var DAUN = I.GAMBAR.indexOf(I.CONFIG.daun);
  var TUTOR = [
    { judul: "Adu tinggi, gambar sama", teks: "Pemegang 3 daun (kartu pertama di gambar) membuka. Giliran memutar ke kanan, dan tiap orang mengeluarkan satu kartu bergambar sama yang lebih tinggi. 3 paling kecil, 2 paling besar.",
      gambar: gbr(mini(34, 57, DAUN, 0) + panahT(86, 90) + mini(136, 57, DAUN, 2) + panahT(188, 90) + mini(238, 57, DAUN, 7)) },
    { judul: "Tidak punya? Lewat", teks: "Sekali lewat, kamu menunggu sampai putaran itu habis. Kalau semua yang lain lewat, pemilik kartu tertinggi menang putaran dan bebas memulai yang baru.",
      gambar: gbr(mini(137, 57, DAUN, 10) + '<text class="tu-kata" x="68" y="96">Lewat</text><text class="tu-kata" x="252" y="96">Lewat</text><text class="tu-kata" x="160" y="36">Lewat</text><circle class="tu-pilih" cx="160" cy="90" r="46"/>') },
    { judul: "Tiga sama dan gandeng", teks: "Pemenang putaran boleh memulai dengan tiga kartu sama, atau gandeng: tiga sama membawa sepasang yang lebih kecil. Khusus 333 boleh membawa pasangan apa saja. Yang dibandingkan tiga samanya.",
      gambar: gbr(deret(88, 14, [[0, 4], [1, 4], [2, 4]]) + deret(48, 98, [[0, 5], [1, 5], [2, 5]]) + deret(180, 98, [[1, 1], [3, 1]])) },
    { judul: "Urut", teks: I.CONFIG.urutSamaGambar ? "Minimal 3 angka berurutan dan gambarnya sama semua. Lawannya urut yang lebih tinggi, sama panjang, dan gambarnya sama." : "Minimal 3 angka berurutan dan gambarnya sama semua. Lawannya urut yang lebih tinggi, jumlah kartunya sama atau lebih. Gambarnya boleh lain.",
      gambar: gbr(deret(62, 57, [[1, 3], [1, 4], [1, 5], [1, 6], [1, 7]], 38)) },
    { judul: "Nembak 2, lalu jadi Jendral", teks: "Kartu 2 bisa ditinggikan 2 lain: daun, wajik, hati, lalu sekop. Kalau sudah tidak ada yang meninggikan, pemegang empat kartu sama boleh nembak: permainan langsung selesai, dia yang menang, dan pemilik 2 terakhir paling bawah.",
      gambar: gbr(mini(238, 57, 1, 12) + deret(26, 57, [[0, 2], [1, 2], [2, 2], [3, 2]], 32) + panahT(190, 90)) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var k = e.target.closest(".jd-kartu"); if (k && view === "main") { ketuk(+k.dataset.c); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, st;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "jumlah") { st = atur(); st.n = b.dataset.n === "3" ? 3 : 4; R.simpan(K_ATUR, st); R.Bunyi.tik(); app.querySelectorAll('[data-aksi="jumlah"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "keluarkan") keluarkan();
    else if (a === "lewat") { if (!sibuk && G.s.giliran === 0) { if (jauh()) kirim([]); else jalankan(0, null); } }
    else if (a === "petunjuk") petunjuk();
    else if (a === "urutkan") { st = atur(); st.urut = st.urut === "angka" ? "gambar" : "angka"; R.simpan(K_ATUR, st); R.Bunyi.tik(); tataTangan(); segarTangan(); R.umumkan("Kartu diurutkan menurut " + st.urut + "."); }
    else if (a === "ulang") R.tanya("Tinggalkan permainan ini dan kocok kartu baru?", "Kocok baru", "Batal").then(function (ya) { if (ya && G) mainBaru(G.level, G.s.n); });
    else if (a === "lagi" && jauh()) ON.lagi().catch(function (x) { var t = id("jd-hasil").querySelector("p"); t.textContent = ON.kalimat(x); R.umumkan(t.textContent); });
    else if (a === "lagi-ruang") ON.lagi().catch(function (x) { R.umumkan(ON.kalimat(x)); b.textContent = ON.kalimat(x); });
    else if (a === "hadir") ON.hadir().catch(function (x) { pesan = ON.kalimat(x); kabar(); });
    else if (a === "reaksi") kirimReaksi(+b.dataset.n);
    else if (a === "lagi") mainBaru(G.level, G.s.n);
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari meja ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });
  window.addEventListener("resize", function () { if (view === "main" && G) tataTangan(); });

  // ?ruang=KODE: tautan ajakan, atau muat ulang saat di ruang.
  var undangan = ON ? ON.rapikan(new URLSearchParams(location.search).get("ruang")) : "";
  if (location.hash === "#main" || undangan) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  lobi();
  if (undangan.length === 5) ON.masuk(undangan);
})();
