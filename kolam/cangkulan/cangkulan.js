/* Cangkulan: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (CangkulanInti), rangka bersama di ../game-bersama/rangka.js.
   Kursi: 0 = kamu (bawah), lalu berlawanan jarum jam: kanan, atas, kiri. Komputer hanya diberi I.pandangan(s, p). */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.CangkulanInti, app = document.getElementById("app");
  var GSK = window.GameSetKartu, KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan meja. Set kartu mengganti gambar kartunya, sama di Cangkulan, Jendral, dan Solitaire. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".ck-bingkai",
    grup: [{ kunci: "cgk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }, GSK.GRUP], efek: { kunci: "cgk-efek", daftar: KOS.EFEK } });
  /* kunci simpanan berawalan cgk-: awalan ck- milik Congklak, dulu dua game ini saling menimpa simpanan, rekor, dan tutor */
  var JUDUL = "Cangkulan", K_SIMPAN = "cgk-simpan", K_REKOR = "cgk-rekor", K_TUTOR = "cgk-tutor", K_ATUR = "cgk-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var HURUF = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], NILAI = ["As", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Ratu", "Raja"];
  var HIAS = { 10: "cangkir", 11: "teko", 12: "lampion" };
  var LAWAN = [null, { nama: "Teko", ikon: "teko" }, { nama: "Cangkir", ikon: "cangkir" }, { nama: "Lampion", ikon: "lampion" }];
  var ARAH = { bawah: [0, 1], kanan: [1, 0], atas: [0, -1], kiri: [-1, 0] };
  var KANAN = I.CONFIG.arah !== "kiri"; // kursi selalu berlawanan jarum jam; arah "kiri" hanya membalik panahnya
  var TEMPAT = { 2: ["bawah", "atas"], 3: ["bawah", "kanan", "kiri"], 4: ["bawah", "kanan", "atas", "kiri"] }, PANAH = { 2: [0, 0, 1, 1], 3: [0, 1, 1, 2], 4: [0, 1, 2, 3] };
  var G = null;             // { s, level }
  var view = "lobi", sibuk = false, sesi = 0, pilih = -1, pesan = "", elK = {}, elMeja, elTangan, elTumpuk, elKursi = [], hPetunjuk = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var gerak = function () { return !matchMedia("(prefers-reduced-motion: reduce)").matches && !R.ringan(); };
  var id = function (x) { return document.getElementById(x); };
  var ulangKelas = function (e, k) { e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };

  /* ---------- gambar: lambang dan hiasan J/Q/K sama dengan kartu Solitaire Kopitiam ---------- */
  document.body.insertAdjacentHTML("beforeend", '<svg class="ck-lambang" width="0" height="0" aria-hidden="true" focusable="false">' +
    '<symbol id="ck-j0" viewBox="0 0 24 24"><path d="M12 2C9 7 3 10 3 15a4.5 4.5 0 0 0 8 2.6c-.2 2-.9 3.4-2 4.4h6c-1.1-1-1.8-2.4-2-4.4A4.5 4.5 0 0 0 21 15c0-5-6-8-9-13z"/></symbol>' +
    '<symbol id="ck-j1" viewBox="0 0 24 24"><path d="M12 21.500C6 16.500 2 12.600 2 8.400a5.200 5.200 0 0 1 10-2 5.200 5.200 0 0 1 10 2c0 4.200-4 8.100-10 13.100z"/></symbol>' +
    '<symbol id="ck-j2" viewBox="0 0 24 24"><circle cx="12" cy="6.800" r="4.800"/><circle cx="6.300" cy="14" r="4.800"/><circle cx="17.700" cy="14" r="4.800"/><path d="M12 10c0 6-.8 9-3 12h6c-2.200-3-3-6-3-12z"/></symbol>' +
    '<symbol id="ck-j3" viewBox="0 0 24 24"><path d="M12 1.500L20.500 12 12 22.500 3.500 12z"/></symbol>' +
    '<symbol id="ck-j4" viewBox="0 0 24 24"><path d="M12 2l3 6.500 7 .8-5.200 4.800 1.500 7L12 17.500 5.700 21.100l1.500-7L2 9.300l7-.8z"/></symbol>' +
    '<symbol id="ck-cangkir" viewBox="0 0 24 24"><path d="M3.500 10h13.500v3.500a6.750 6.750 0 0 1-13.500 0z"/><path d="M17 11.500h1.300a2.400 2.400 0 0 1 0 4.800H16M2.500 22h15.500M8 3c-1.200 1.600 1.200 2.600 0 4.400M12.500 3c-1.200 1.600 1.200 2.600 0 4.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></symbol>' +
    '<symbol id="ck-teko" viewBox="0 0 24 24"><path d="M6.500 9.500h9.500c3 2.500 3 8-.5 10.500h-8.500c-3.500-2.500-3.500-8-.5-10.500z"/><circle cx="11.200" cy="5.200" r="1.600"/><path d="M7.500 9.200a3.800 2.600 0 0 1 7.400 0M17.600 13l4-3.600v3.200M5 12H3.800a2.300 2.300 0 0 0 0 4.600h1.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="ck-lampion" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3M10 20.500v2M14 20.500v2" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path d="M12 5.500v13M8.500 6.500c-1.500 3.500-1.500 7.500 0 11M15.500 6.500c1.500 3.500 1.500 7.500 0 11" fill="none" stroke="#FFFDF7" stroke-width="1.100" stroke-linecap="round" opacity=".75"/></symbol>' +
    // cangkul: gagang kayu miring, mata besi di ujung atas
    '<symbol id="ck-pacul" viewBox="0 0 64 64"><path d="M13 58L46 11" stroke="#3B2314" stroke-width="8" stroke-linecap="round"/><path d="M13 58L46 11" stroke="#D29A55" stroke-width="4.500" stroke-linecap="round"/><path d="M39 5l13 9-3 5C40 21 28 20 18 27c1-11 9-17 18-18z" fill="#C9D3D4" stroke="#24312F" stroke-width="2.500" stroke-linejoin="round"/><path d="M20 24.500c8-6 17-7 27-7.500" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></symbol></svg>');
  var pakai = function (nama, kelas) { return '<svg class="' + kelas + '" viewBox="0 0 ' + (nama === "pacul" ? "64 64" : "24 24") + '" aria-hidden="true"><use href="#ck-' + nama + '"/></svg>'; };
  function muka(c) {
    var j = I.gambar(c), n = I.angka(c), hias = c < 52 && HIAS[n];
    return '<span class="ck-muka' + (j % 2 ? " ck-h" : "") + (hias ? " ck-wajah" : "") + '">' + (hias ? GSK.wajah(n - 10, j % 2) : "") + '<span class="ck-sudut"><b>' + (c > 51 ? "Jo" : HURUF[n]) + "</b>" + pakai("j" + j, "ck-j") + "</span>" + pakai(hias || "j" + j, "ck-isi") + "</span>";
  }

  /* ---------- kata ---------- */
  var gb = I.namaGambar;
  var namaKartu = function (c) { return c > 51 ? "Joker" : NILAI[I.angka(c)] + " " + gb(I.gambar(c)); };
  function ke(p) { return G.s.n === 3 && p === 2 ? 3 : G.s.n === 2 ? 2 : p; } // bertiga: Teko dan Lampion; berdua: Cangkir di seberang
  var jauh = function () { return !!ON && ON.jauh(); }; // sedang main online
  var nama = function (p) { return jauh() ? ON.nama(p) : p ? LAWAN[ke(p)].nama : "Kamu"; };
  function teratas() { // kartu pemain yang sementara menang
    var A = G.s.aturan, t = function (c) { return c > 51 ? 99 : I.angka(c) || (A.asTinggi ? 13 : 0); };
    return G.s.meja.reduce(function (a, x) { return x.p >= 0 && (!a || t(x.c) > t(a.c)) ? x : a; }, null);
  }
  function perintah() {
    var s = G.s, m = s.gambar; if (s.giliran) return nama(s.giliran) + " sedang jalan";
    if (m < 0) return s.meja.length ? "Joker! Kartu apa saja" : "Bebas: kartu apa saja";
    return I.semuaLangkah(s, 0).length ? "Ikuti: " + gb(m) : "Tidak punya " + gb(m) + ". " + (s.tumpuk.length ? "Cangkul!" : "Lewat.");
  }
  function unggul() { var a = teratas(); return a ? "Tertinggi sementara: " + namaKartu(a.c) + ", " + (a.p ? "punya " + nama(a.p) : "punyamu") + "." : ""; }
  function penjelas() {
    var s = G.s, t = unggul();
    if (s.giliran) return s.gambar < 0 ? nama(s.giliran) + " yang memulai putaran ini." : t || "Semua mengikuti " + gb(s.gambar) + ".";
    if (s.gambar < 0) return s.meja.length ? "Gambar kartumu yang diikuti orang sesudahmu." : "Kamu memulai. Yang lain mengikuti gambar pilihanmu.";
    if (I.semuaLangkah(s, 0).length) return t || "Ikuti gambar kartu pembuka. Yang tertinggi menang.";
    if (s.tumpuk.length) return "Ambil kartu dari tumpukan sampai dapat " + gb(s.gambar) + ".";
    return "Tumpukan sudah habis" + (s.aturan.habisTumpukan === "ambil" ? ", jadi kartu di meja masuk ke tanganmu." : ". Ikut lagi di putaran berikutnya.");
  }

  /* ---------- simpan ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: a.n === 2 || a.n === 3 ? a.n : 4 }; }
  function simpan() { if (G && !jauh() && !G.s.tamat) { var d = I.keSimpanan(G.s); d.level = G.level; R.simpan(K_SIMPAN, d); } }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN), s = d && d.v === 1 && Object.prototype.hasOwnProperty.call(LEVEL, d.level) ? I.dariSimpanan(d) : null; // diputar ulang dari kocokan: rusak atau diubah = null
    return s && !s.tamat ? { s: s, level: d.level } : null;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null; pilih = -1; if (ON) ON.tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + LEVEL[d.level] + ", lawan " + (d.s.n - 1) + " · kartumu sisa " + d.s.tangan[0].length + "</span></button></div>";
    var KET = { mudah: "Lawan menghabiskan kartu besarnya duluan.", sedang: "Lawan berebut memulai putaran.", sulit: "Lawan ingat gambar yang kamu cangkul." };
    var tombol = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + "</b><span>" + KET[k] + (r && r.main > 0 ? " Habis duluan " + (+r.menang || 0) + " dari " + (+r.main) + "." : "") + "</span></button>";
    }).join("");
    var jumlah = [2, 3, 4].map(function (n) { return '<button type="button" class="btn ghost sm" data-aksi="jumlah" data-n="' + n + '" aria-pressed="' + (a.n === n) + '">' + (n - 1) + " lawan</button>"; }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2 id="ck-a1">Berapa lawan?</h2><div class="gm-alat ck-jumlah" role="group" aria-labelledby="ck-a1">' + jumlah + "</div>" +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + tombol + "</div>" + (ON ? ON.PINTU : "") +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (ON) ON.segarPintu();
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  function mainBaru(level, n) { R.gerbang("cangkulan").then(function (boleh) { if (!boleh) return; G = { s: I.bagi(benihBaru(), n), level: level }; pesan = ""; simpan(); bukaMain(true); }); }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mainBaru(level, atur().n); });
    else mainBaru(level, atur().n);
  }

  /* ---------- meja ---------- */
  function tempat(p) { return TEMPAT[G.s.n][p]; }
  function arahPx(p) { var a = ARAH[tempat(p)]; return [a[0] * elMeja.clientWidth * .42, a[1] * elMeja.clientHeight * .44]; }
  function bukaMain(baru) {
    view = "main"; sesi++; sibuk = true; pilih = -1; elK = {};
    if (!jauh()) try { if (location.hash === "#main") history.replaceState({ main: 1 }, "", "#main"); else history.pushState({ main: 1 }, "", "#main"); } catch (e) { location.hash = "main"; }
    var s = G.s, kursi = "", panah = "", i;
    for (i = 0; i < s.n; i++) kursi += '<li class="ck-kursi ck-k-' + tempat(i) + '" data-p="' + i + '">' + (i ? '<span class="ck-muka-orang">' + pakai(LAWAN[ke(i)].ikon, "") + "</span>" : "") +
      "<b>" + (i && jauh() ? "" : nama(i)) + '</b><span class="ck-jml" role="img"><i aria-hidden="true"></i><span></span></span><em class="ck-tanda" hidden></em></li>';
    for (i = 0; i < 4; i++) panah += '<svg class="ck-panah ck-panah' + i + '" data-dari="' + (PANAH[s.n][i] + (KANAN ? 0 : 1)) % s.n + '" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 34C22 34 34 24 34 9"/><path d="' + (KANAN ? "M27 15l7-8 5 9" : "M14 26l-9 8 9 5") + '"/></svg>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="ck-mainan" id="ck-mainan"><section class="card gm-hasil" id="ck-hasil" hidden></section>' +
      '<div class="ck-bingkai" id="ck-bingkai"><div class="ck-meja" id="ck-meja">' + panah + '<ul class="ck-daftar" aria-label="Pemain menurut urutan jalan">' + kursi + "</ul>" +
      '<div class="ck-tumpuk" id="ck-tumpuk" role="img"><svg class="ck-tanah" viewBox="0 0 120 60" aria-hidden="true"><path d="M4 50C10 26 32 12 58 12s50 14 58 38c-22 9-88 9-112 0z"/><path class="ck-rumput" d="M12 47l-5-10M16 45l1-11M104 45l1-11M108 47l5-9"/><path class="ck-kerikil" d="M30 40h.1M88 34h.1M76 47h.1M44 49h.1"/></svg>' +
      '<i class="ck-punggung"></i><i class="ck-punggung"></i><i class="ck-punggung"></i><span class="ck-sisa"></span>' + pakai("pacul", "ck-pacul") + "</div>" +
      '<div class="ck-tengah" id="ck-tengah" role="img"></div><p class="ck-seru" id="ck-seru" aria-hidden="true"></p></div></div>' +
      '<div class="ck-sisi" id="ck-sisi">' + (jauh() ? ON.KABAR : "") + '<div class="ck-kabar"><p class="ck-perintah" id="ck-perintah"></p><p class="ck-pesan small" id="ck-pesan"></p></div>' +
      '<button type="button" class="btn gold ck-utama" id="ck-utama" data-aksi="utama"></button>' + // di atas kartu: tangan yang membengkak tidak mendorong tombol ini
      '<div class="ck-tangan" id="ck-tangan" role="group" aria-label="Kartumu"></div>' + (jauh() ? ON.REAKSI : "") +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' + (jauh() ? ON.KELUAR : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + "</div></div></div>";
    elMeja = id("ck-meja"); elTangan = id("ck-tangan"); elTumpuk = id("ck-tumpuk"); elKursi = [].slice.call(app.querySelectorAll(".ck-kursi"));
    s.meja.forEach(function (x) { taruhKartu(x.p, x.c, baru); });
    R.catat("cangkulan"); segar();
    R.paskan(function () { if (id("ck-sisi") && id("ck-sisi").getBoundingClientRect().bottom > innerHeight) id("ck-mainan").scrollIntoView({ block: "start" }); });
    var tanda = sesi; tunggu(baru && gerak() ? bagikan() : 0).then(function () { if (tanda === sesi) proses(); });
  }
  // Kartu dibagikan: punggung kartu terlempar ke tiap kursi, kartumu mendarat satu-satu.
  function bagikan() {
    var n = G.s.n, i, k = [].slice.call(elTangan.children);
    for (i = 0; i < n * 4; i++) lempar(i % n, i * 55);
    k.forEach(function (e, j) { e.style.setProperty("--i", j); e.classList.add("ck-bagi"); });
    R.Bunyi.bagi(6, 110);
    tunggu(1100).then(function () { k.forEach(function (e) { e.classList.remove("ck-bagi"); }); });
    return 1100;
  }
  // Punggung kartu terbang dari tumpukan ke kursi p.
  function lempar(p, tunda) {
    var e = R.el("i", "ck-lempar"), a = arahPx(p); e.style.setProperty("--dx", a[0] + "px"); e.style.setProperty("--dy", a[1] + "px"); e.style.animationDelay = tunda + "ms";
    e.addEventListener("animationend", function () { e.remove(); }); elMeja.appendChild(e);
  }
  function taruhKartu(p, c, baru) {
    var e = R.el("div", "ck-letak ck-l-" + (p < 0 ? "buka" : tempat(p)) + (baru ? " ck-baru" : "")), a = p < 0 ? [-40, 0] : arahPx(p);
    e.dataset.p = p; e.dataset.c = c; e.style.setProperty("--dx", a[0] * .7 + "px"); e.style.setProperty("--dy", a[1] * .7 + "px"); e.innerHTML = muka(c); // muka = HTML dari kode, bukan data
    id("ck-tengah").querySelectorAll(".ck-letak").forEach(function (x) { x.classList.remove("ck-akhir"); }); e.classList.add("ck-akhir"); id("ck-tengah").appendChild(e);
    tandaiMenang();
  }
  function tandaiMenang() { var a = teratas(); id("ck-tengah").querySelectorAll(".ck-letak").forEach(function (x) { x.classList.toggle("ck-unggul", !!a && +x.dataset.c === a.c); }); }
  function segarTumpuk(n) {
    elTumpuk.dataset.tebal = n > 20 ? 3 : n > 8 ? 2 : n ? 1 : 0; elTumpuk.querySelector(".ck-sisa").textContent = n || "Habis"; elTumpuk.setAttribute("aria-label", n ? "Tumpukan, sisa " + n + " kartu" : "Tumpukan sudah habis");
  }

  /* ---------- tangan: tiap kartu terlihat minimal 27 px; bertambah banyak = bertambah baris ---------- */
  function urutTangan(a) { var as = G.s.aturan.asTinggi, t = function (c) { return c > 51 ? 99 : I.gambar(c) * 20 + (I.angka(c) || (as ? 13 : 0)); }; return a.slice().sort(function (x, y) { return t(x) - t(y); }); }
  function tataTangan(tangan) {
    var a = urutTangan(tangan || G.s.tangan[0]), L = elTangan.clientWidth, kw = parseFloat(getComputedStyle(elTangan).getPropertyValue("--kw")), kt = kw * 1.4, n = a.length;
    var muat = Math.max(2, Math.floor((L - kw) / 27) + 1), baris = Math.max(1, Math.ceil(n / muat)), per = Math.ceil(n / baris), aktifEl = document.activeElement;
    Object.keys(elK).forEach(function (c) { if (a.indexOf(+c) < 0) { elK[c].remove(); delete elK[c]; } });
    var antar = Math.max(kt * .72, 66); elTangan.style.height = Math.ceil(30 + kt + (baris - 1) * antar) + "px"; // 66 = sudut kartu 40 + kartu terpilih naik 22 + bingkai
    a.forEach(function (c, i) {
      var e = elK[c];
      if (!e) { e = elK[c] = R.el("button", "ck-kartu"); e.type = "button"; e.dataset.c = c; e.innerHTML = '<span class="ck-dalam">' + muka(c) + "</span>"; e.setAttribute("aria-label", namaKartu(c)); }
      if (elTangan.children[i] !== e) elTangan.insertBefore(e, elTangan.children[i] || null);
      var b = Math.floor(i / per), k = i % per, m = Math.min(per, n - b * per), langkah = Math.min(kw * .86, m > 1 ? (L - kw) / (m - 1) : 0), x = (L - kw - langkah * (m - 1)) / 2 + k * langkah;
      e.style.transform = "translate(" + x.toFixed(1) + "px," + (26 + b * antar).toFixed(1) + "px) rotate(" + ((k - (m - 1) / 2) * .5).toFixed(2) + "deg)"; e.style.zIndex = i + 1;
    });
    if (aktifEl && aktifEl !== document.activeElement && aktifEl.isConnected) aktifEl.focus({ preventScroll: true });
  }
  function giliranku() { return !!G && !G.s.tamat && G.s.giliran === 0 && !sibuk; }
  function segarTangan() {
    var aku = giliranku(), bisa = I.semuaLangkah(G.s, 0), b = id("ck-utama"), gali = aku && !bisa.length, siap = aku && bisa.indexOf(pilih) >= 0;
    Object.keys(elK).forEach(function (c) {
      var e = elK[c], naik = +c === pilih, cocok = aku && bisa.indexOf(+c) >= 0;
      e.classList.toggle("ck-naik", naik); e.classList.toggle("ck-bisa", cocok && !naik); e.setAttribute("aria-pressed", naik ? "true" : "false"); e.setAttribute("aria-label", namaKartu(+c) + (aku && !cocok ? ", tidak bisa dipakai sekarang" : ""));
    });
    b.innerHTML = gali ? (G.s.tumpuk.length ? pakai("pacul", "") + "<span>Cangkul!</span>" : "<span>Lewat</span>") : "<span>Keluarkan</span>";
    b.classList.toggle("ck-gali", gali); b.classList.toggle("ck-siap", siap); b.classList.toggle("ck-belum", !gali && !siap); // tetap bisa ditekan: alasannya dijelaskan
    app.querySelector('[data-aksi="petunjuk"]').disabled = !aku;
  }
  function segarKursi() {
    var s = G.s;
    elKursi.forEach(function (e, p) {
      var urut = s.selesai.indexOf(p), n = s.tangan[p].length, aktif = !s.tamat && s.giliran === p;
      jumlahKursi(p, n); e.classList.toggle("ck-aktif", aktif); if (aktif) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current");
      e.classList.toggle("ck-hampir", n > 0 && n < 3); e.classList.toggle("ck-habis", urut >= 0 && !n);
      tandai(p, urut >= 0 && !n ? (urut ? "Ke-" + (urut + 1) : "Habis!") : s.lewat.indexOf(p) >= 0 ? "Lewat" : "");
    });
    elMeja.querySelectorAll(".ck-panah").forEach(function (e) { e.classList.toggle("ck-nyala", !s.tamat && +e.dataset.dari === s.giliran); });
  }
  function jumlahKursi(p, n) { var j = elKursi[p].querySelector(".ck-jml"); j.lastChild.textContent = n; j.setAttribute("aria-label", n + " kartu"); }
  function tandai(p, teks) { var t = elKursi[p].querySelector(".ck-tanda"); t.textContent = teks; t.hidden = !teks; }
  function kabar() {
    tulis(perintah(), pesan || penjelas());
  }
  // Baris besar dengan keping gambar yang diminta, lalu baris kecil penjelasnya.
  function tulis(besar, kecil) {
    var m = G.s.gambar, e = id("ck-perintah"); e.innerHTML = m >= 0 ? '<span class="ck-keping' + (m % 2 ? " ck-h" : "") + '">' + pakai("j" + m, "") + "</span>" : "";
    e.append(R.el("span", "", besar)); id("ck-pesan").textContent = kecil;
  }
  function segar() {
    tataTangan(); segarTangan(); segarKursi(); segarTumpuk(G.s.tumpuk.length); kabar();
    id("ck-tengah").setAttribute("aria-label", G.s.meja.length ? "Di meja: " + G.s.meja.map(function (x) { return namaKartu(x.c) + (x.p < 0 ? " (pembuka)" : " dari " + nama(x.p)); }).join(", ") : "Meja kosong");
  }
  function seru(teks, besar) { var e = id("ck-seru"); e.textContent = teks; e.className = "ck-seru" + (besar ? " ck-besar" : ""); ulangKelas(e, "ck-muncul"); }
  function getarMeja() { if (gerak()) ulangKelas(id("ck-bingkai"), "ck-getar"); }

  /* ---------- alur ---------- */
  async function proses() {
    if (!G || view !== "main") return;
    if (jauh()) return ON.lanjut();
    if (G.s.tamat || G.s.selesai.indexOf(0) >= 0) return tuntaskan();
    var p = G.s.giliran, tanda = sesi, bisa;
    if (p === 0 && G.s.gali !== 0) {
      sibuk = false; bisa = I.semuaLangkah(G.s, 0); if (bisa.indexOf(pilih) < 0) pilih = -1; segar(); R.Bunyi.tik(); R.umumkan(perintah() + ". " + penjelas()); return;
    }
    sibuk = true; segar(); await tunggu(gerak() ? 620 : 380); if (tanda !== sesi) return;
    var c = I.pikir(I.pandangan(G.s, p), p ? G.level : "sedang"); // p = 0 hanya bila ditutup tepat sesudah nyangkul: kartu yang didapat langsung keluar
    if (c === null) nyangkul(p); else keluar(p, c);
  }
  // Nyangkul: cangkul mengayun, kartu terbang satu per satu, hitungannya naik. Dapat = kartu itu langsung keluar.
  // h dan hk diisi hanya saat online: hasil nyangkul dan hasil kartu dapatannya dari server.
  async function nyangkul(p, h, hk) {
    h = h || I.cangkul(G.s, p); if (!h.ok) return segar();
    var tanda = sesi, lama = G.s, n = h.ambil.length, tangan = lama.tangan[p].slice(), i, g = gerak(), teks;
    G.s = h.s; sibuk = true; pilih = -1; pesan = ""; hapusPetunjuk(); simpan();
    G.s = Object.assign({}, h.s, { gambar: lama.gambar, giliran: p, meja: lama.meja }); segarTangan(); id("ck-utama").classList.remove("ck-gali"); // layar masih putaran yang sama
    if (n) {
      tulis(nama(p) + " nyangkul, cari " + gb(lama.gambar), "Belum dapat " + gb(lama.gambar) + ".");
      for (i = 0; i < n; i++) {
        tangan.push(h.ambil[i]); segarTumpuk(lama.tumpuk.length - i - 1); jumlahKursi(p, tangan.length); tandai(p, "Nyangkul " + (i + 1));
        hitung(i + 1); if (g) { ayun(i); if (p) lempar(p, 0); goyang(p); }
        if (!p) { tataTangan(tangan); if (g) datang(h.ambil[i]); }
        R.Bunyi.taruh(i); await tunggu(g ? Math.max(p ? 90 : 130, (p ? 330 : 400) - i * 24) : 60); if (tanda !== sesi) return;
      }
      teks = nama(p) + " nyangkul " + n + " kartu" + (h.dapat >= 0 ? ", dapat " + namaKartu(h.dapat) : ", tetap tidak ada " + gb(lama.gambar)) + ".";
      if (!p && h.dapat >= 0) elK[h.dapat].classList.add("ck-sorot");
      id("ck-seru").classList.add("ck-lepas"); if (g) { setTimeout(function () { elTumpuk.classList.remove("ck-ayun"); }, 200); if (n > 4) getarMeja(); }
    } else { teks = nama(p) + " tidak punya " + gb(lama.gambar) + " dan tumpukan habis, jadi lewat."; tandai(p, "Lewat"); R.Bunyi.taruh(0); }
    id("ck-pesan").textContent = teks; R.umumkan(teks); if (h.dapat >= 0) R.Bunyi.bagus();
    await tunggu(g ? (n ? 760 : 520) : 420); if (tanda !== sesi) return;
    G.s = h.s;
    if (h.dapat >= 0) return keluar(p, h.dapat, hk);
    if (h.pemenang >= 0) return akhirPutaran(h); proses();
  }
  function ayun(i) {
    ulangKelas(elTumpuk, "ck-ayun");
    for (var k = 0; k < 4; k++) { var t = R.el("i", "ck-bongkah"); t.style.setProperty("--dx", (k * 26 - 39) * (1 + i % 3 * .2) + "px"); t.style.setProperty("--dy", -26 - (k * 17 + i * 11) % 30 + "px"); t.addEventListener("animationend", function (e) { e.currentTarget.remove(); }); elTumpuk.appendChild(t); }
  }
  function hitung(n) { var e = id("ck-seru"); e.textContent = "Nyangkul " + n + "!"; e.className = "ck-seru ck-hitung" + (n > 4 ? " ck-besar" : ""); ulangKelas(e, "ck-lonjak"); }
  function goyang(p) { ulangKelas(p ? elKursi[p] : elTangan, "ck-goyang"); }
  // Kartu baru di tangan berangkat dari tumpukan. Hanya bagian dalamnya yang bergerak, tempat kartunya sudah benar.
  function datang(c) {
    var e = elK[c], a = elTumpuk.getBoundingClientRect(), t = elTangan.getBoundingClientRect(), m = new DOMMatrix(e.style.transform);
    e.style.setProperty("--dx", a.left + a.width / 2 - t.left - m.e - e.offsetWidth / 2 + "px"); e.style.setProperty("--dy", a.top + a.height / 2 - t.top - m.f - e.offsetHeight / 2 + "px");
    e.classList.add("ck-datang"); setTimeout(function () { e.classList.remove("ck-datang"); }, 480);
  }
  async function keluar(p, c, h) {
    h = h || I.main(G.s, p, c); var tanda = sesi, g = gerak(), lama = G.s, urut;
    if (!h.ok) { pesan = teksAlasan(h.alasan, c); R.Bunyi.salah(); return segar(); }
    sibuk = true; pilih = -1; pesan = ""; hapusPetunjuk(); G.s = h.s; simpan();
    G.s = Object.assign({}, h.s, { meja: lama.meja.concat({ p: p, c: c }), gambar: lama.gambar < 0 && c < 52 ? I.gambar(c) : lama.gambar, giliran: p, lewat: lama.lewat }); // selama gerak: putaran yang sedang dilihat
    taruhKartu(p, c, g); if (!p) { tataTangan(G.s.tangan[0].filter(function (x) { return !h.pungut.some(function (y) { return y.p === 0 && y.c === x; }); })); } segarTangan();
    jumlahKursi(p, h.s.tangan[p].length - h.pungut.filter(function (y) { return y.p === p; }).length); if (elKursi[p].querySelector(".ck-tanda").textContent.indexOf("Nyangkul") === 0) tandai(p, "");
    tulis(nama(p) + ": " + namaKartu(c), unggul()); R.Bunyi.taruh(I.angka(c)); R.umumkan(nama(p) + " mengeluarkan " + namaKartu(c) + "." + (h.habis ? " Kartu " + (p ? nama(p) : "mu") + " habis." : ""));
    await tunggu(g ? 300 : 160); if (tanda !== sesi) return;
    if (h.habis) {
      urut = h.s.selesai.indexOf(p); elKursi[p].classList.add("ck-habis"); tandai(p, urut ? "Ke-" + (urut + 1) : "Habis!"); seru(p ? nama(p) + " habis!" : "Kartumu habis!", true); getarMeja(); if (g) { ulangKelas(elKursi[p], "ck-menang"); GSK.ledak(elMeja, elKursi[p]); } if (!p) R.Bunyi.bagus();
      await tunggu(g ? 1050 : 350); if (tanda !== sesi) return;
    }
    G.s = h.s; if (h.pemenang >= 0) return akhirPutaran(h);
    proses();
  }
  // Putaran habis: kartu di meja tersapu ke pemenangnya, atau ke yang tidak punya gambarnya saat tumpukan sudah habis.
  async function akhirPutaran(h) {
    var tanda = sesi, g = gerak(), w = h.pemenang, tujuan = {}, siapa = [], teks, e = id("ck-tengah").querySelectorAll(".ck-letak");
    h.pungut.forEach(function (x) { tujuan[x.c] = x.p; if (siapa.indexOf(x.p) < 0) siapa.push(x.p); });
    teks = (w ? nama(w) + " menang" : "Kamu menang") + " putaran ini"; elKursi.forEach(function (x) { x.classList.remove("ck-aktif"); });
    id("ck-perintah").textContent = teks; id("ck-pesan").textContent = siapa.length ? siapa.map(nama).join(" dan ") + " memungut kartu di meja." : !G.s.tamat && G.s.giliran >= 0 ? (G.s.giliran ? nama(G.s.giliran) + " yang" : "Kamu yang") + " memulai berikutnya." : "";
    R.umumkan(teks + ". " + id("ck-pesan").textContent); ulangKelas(elKursi[w], "ck-menang"); if (!w) R.Bunyi.bagus();
    if (g) [].forEach.call(e, function (x) { if (+x.dataset.p === w) { x.classList.remove("ck-baru"); x.classList.add("ck-juara"); } });
    await tunggu(g ? 420 : 200); if (tanda !== sesi) return;
    [].forEach.call(e, function (x, i) {
      var c = +x.dataset.c, a = arahPx(tujuan[c] === undefined ? w : tujuan[c]); x.style.setProperty("--dx", a[0] - x.offsetLeft - x.offsetWidth / 2 + "px"); x.style.setProperty("--dy", a[1] - x.offsetTop - x.offsetHeight / 2 + "px");
      x.classList.remove("ck-baru", "ck-juara"); x.style.animationDelay = i * 45 + "ms"; x.classList.add("ck-sapu");
    });
    if (siapa.length) { siapa.forEach(function (p) { goyang(p); }); seru(siapa.indexOf(0) >= 0 ? "Pungut!" : nama(siapa[0]) + " pungut!"); }
    await tunggu(g ? 760 : 260); if (tanda !== sesi) return;
    id("ck-tengah").innerHTML = ""; proses();
  }
  // Kartumu sudah habis: sisa permainan antar komputer dihitung langsung, kamu tidak perlu menunggu.
  function tuntaskan() {
    sibuk = true;
    while (!G.s.tamat) { var p = G.s.giliran, c = I.pikir(I.pandangan(G.s, p), "sedang"); G.s = (c === null ? I.cangkul(G.s, p) : I.main(G.s, p, c)).s; }
    selesai();
  }
  function selesai() {
    var s = G.s, urut = s.selesai, n = s.n, aku = urut.indexOf(0), menang = aku === 0 && !s.tangan[0].length, kotak = id("ck-hasil"), rek = R.muat(K_REKOR) || {}, r = rek[G.level], on = jauh();
    r = r && Number.isInteger(r.main) && Number.isInteger(r.menang) ? r : { main: 0, menang: 0 };
    r.main++; if (menang) r.menang++; rek[G.level] = r; if (!on) { R.simpan(K_REKOR, rek); R.hapus(K_SIMPAN); }
    pesan = ""; id("ck-tengah").innerHTML = ""; tataTangan(); segarKursi(); id("ck-sisi").hidden = true; id("ck-bingkai").classList.add("ck-usai");
    var judul = menang ? "Kamu habis duluan!" : aku === n - 1 ? "Cangkulnya buat kamu" : "Kamu urutan ke-" + (aku + 1);
    var ket = s.batas && !menang ? "Sudah " + s.putaran + " putaran, jadi urutannya dihitung dari sisa kartu." : menang ? "Semua kartumu keluar paling dulu." : aku === n - 1 ? "Yang lain sudah habis, kartumu masih " + s.tangan[0].length + ". Kocok lagi, gantian mereka yang nyangkul." : nama(urut[0]) + " habis duluan. Coba sekali lagi?";
    var ol = R.el("ol", "ck-pangkat");
    urut.forEach(function (p, i) { var li = R.el("li", p ? "" : "ck-aku"), k = s.tangan[p].length; li.append(R.el("span", "ck-no", String(i + 1)), R.el("b", "", nama(p))); var x = R.el("span", "", k ? "sisa " + k + " kartu" : "habis"); if (i === n - 1) x.insertAdjacentHTML("beforeend", pakai("pacul", "")); li.append(x); ol.append(li); });
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi";
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), ol); if (on) lagi = ON.tombolHasil(kotak); else kotak.append(lagi, ganti); kotak.hidden = false;
    R.umumkan(judul + ". " + ket);
    if (menang) { R.rayakan(kotak); hujanKartu(); if (!on) R.juara("cangkulan", G.level, kotak); } else R.hibur(kotak);
    kotak.tabIndex = -1; (lagi || kotak).focus({ preventScroll: true }); kotak.scrollIntoView({ block: "center", behavior: gerak() ? "smooth" : "auto" });
  }
  // Momen menang: kartu melayang turun sekali. Mode ringan / kurangi gerakan: tidak ada.
  function hujanKartu() {
    if (!gerak()) return;
    for (var i = 0, n = document.body.classList.contains("gm-ef-meriah") ? 24 : 12; i < n; i++) {
      var e = R.el("div", "ck-hujan"); e.setAttribute("aria-hidden", "true"); e.innerHTML = i % 4 === 3 ? pakai("pacul", "ck-hujan-pacul") : muka(I.kartu(i % 4, 12 - i % 5));
      e.style.left = 2 + i % 12 * 8 + "vw"; e.style.setProperty("--p", (i % 2 ? 1 : -1) * (160 + i * 22) + "deg"); e.style.animationDelay = (i * 7 % 10) * 110 + (i > 11 ? 700 : 0) + "ms";
      e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); document.body.appendChild(e);
    }
  }

  /* ---------- tombol ---------- */
  function teksAlasan(a, c) {
    var s = G.s; if (a === "gambar") return I.semuaLangkah(s, 0).length ? "Itu " + gb(I.gambar(c)) + ". Yang diminta " + gb(s.gambar) + "." : "Kamu tidak punya " + gb(s.gambar) + ". Tekan " + (s.tumpuk.length ? "Cangkul!" : "Lewat.");
    return a === "giliran" ? "Tunggu giliranmu dulu, ya." : "Kartu itu belum bisa dikeluarkan.";
  }
  function tolak(a, c) {
    pesan = teksAlasan(a, c); id("ck-pesan").textContent = pesan; pesan = ""; R.Bunyi.salah(); R.umumkan(id("ck-pesan").textContent); if (gerak() && elK[c]) ulangKelas(elK[c], "ck-geleng");
  }
  // Ketuk sekali = pilih, ketuk kartu yang sama lagi = keluar.
  function ketuk(c) {
    if (!giliranku()) return tolak("giliran", c);
    var h = I.sah(G.s, 0, c); hapusPetunjuk(); if (!h.ok) return tolak(h.alasan, c);
    if (pilih === c) return jauh() ? kirim(c) : keluar(0, c);
    pilih = c; R.Bunyi.tik(); segarTangan(); kabar(); id("ck-pesan").textContent = namaKartu(c) + " dipilih. Ketuk lagi atau tekan Keluarkan.";
  }
  function utama() {
    if (!giliranku()) return tolak("giliran");
    if (!I.semuaLangkah(G.s, 0).length) return jauh() ? kirim(null) : nyangkul(0);
    if (pilih < 0) { id("ck-pesan").textContent = "Pilih kartunya dulu, baru tekan Keluarkan."; R.Bunyi.salah(); R.umumkan(id("ck-pesan").textContent); return; }
    if (jauh()) kirim(pilih); else keluar(0, pilih);
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); Object.keys(elK).forEach(function (c) { elK[c].classList.remove("ck-sorot"); }); }
  function petunjuk() {
    if (!giliranku()) return;
    var c = I.pikir(I.pandangan(G.s, 0), "sedang"), t; hapusPetunjuk(); R.Bunyi.tik();
    if (c === null) t = teksAlasan("gambar", 0);
    else { pilih = c; segarTangan(); elK[c].classList.add("ck-sorot"); hPetunjuk = setTimeout(hapusPetunjuk, 3200); t = "Coba " + namaKartu(c) + (G.s.gambar < 0 ? ". Kartu " + gb(I.gambar(c)) + "mu paling banyak." : "."); }
    id("ck-pesan").textContent = t; R.umumkan(t);
  }

  /* ---------- main online ---------- */
  // Main online: ruang, server, dan antrean kejadian di ../game-bersama/ruang-kartu.js; di sini hanya mengubah tampilan server ke bentuk inti.js dan memutar geraknya.
  function kirim(c) { sibuk = true; pilih = -1; pesan = ""; hapusPetunjuk(); segarTangan(); ON.kirim(c); }
  // Kartu lawan dan tumpukan hanya jumlahnya (-1).
  function dariServer(v) {
    var m = v.meja, i, tangan = [], pt = ON.putar; for (i = 0; i < v.ruang.orang; i++) tangan.push(i ? new Array(ON.kursi(i).jumlah).fill(-1) : v.tangan);
    return { n: v.ruang.orang, aturan: I.CONFIG, tangan: tangan, tumpuk: new Array(m.sisa).fill(-1), buang: m.buang, meja: m.meja.map(function (x) { return { p: pt(x.p), c: x.c }; }), gambar: m.gambar, awal: pt(m.awal), antre: m.antre.map(pt),
      giliran: pt(m.giliran), lewat: m.lewat.map(pt), selesai: m.selesai.map(pt), putaran: m.putaran, tamat: m.tamat, batas: m.batas, gali: -1, langkah: [] };
  }
  // Keadaan antara, hanya untuk layar, saat beberapa kejadian datang sekaligus.
  function sesudah(s, e, berikut) {
    s = JSON.parse(JSON.stringify(s)); s.giliran = berikut; var t = s.tangan[e.p], i;
    for (i = 0; i < (e.a || 0); i++) t.push(s.tumpuk.pop());
    if (e.c == null) s.lewat.push(e.p); else { t.splice(e.p ? 0 : t.indexOf(e.c), 1); s.meja.push({ p: e.p, c: e.c }); if (s.gambar < 0) s.gambar = I.gambar(e.c); if (e.h) s.selesai.push(e.p); }
    if (e.w >= 0) { s.meja = []; s.gambar = -1; s.lewat = []; e.g.forEach(function (x) { s.tangan[x.p].push(x.p ? -1 : x.c); }); }
    return s;
  }
  function langkahJauh(e, v, berikut) {
    if (!v && (berikut < 0 || (!e.p && e.a))) return false;
    var lama = G.s, s = v ? dariServer(v) : sesudah(lama, e, berikut), n = e.a || 0, c = e.c == null ? -1 : e.c, h = { ok: true, s: s, habis: !!e.h, pemenang: e.w, pungut: e.g }, ambil;
    if (c >= 0 && !n) { keluar(e.p, c, h); return; }
    // kartu yang kucangkul = yang baru ada di tanganku, bukan yang kupungut dari meja; dapatannya selalu terakhir
    ambil = e.p ? new Array(n).fill(-1) : s.tangan[0].filter(function (x) { return lama.tangan[0].indexOf(x) < 0 && !e.g.some(function (y) { return !y.p && y.c === x; }); }).concat(c >= 0 ? [c] : []);
    if (ambil.length !== n) return false;
    if (c < 0) nyangkul(e.p, Object.assign(h, { ambil: ambil, dapat: -1 }));
    else nyangkul(e.p, { ok: true, s: Object.assign({}, lama, { tangan: lama.tangan.map(function (t, i) { return i === e.p ? t.concat(ambil) : t; }), tumpuk: lama.tumpuk.slice(n) }), ambil: ambil, dapat: c, pemenang: -1, pungut: [] }, h);
  }
  function langsung(v, lompat, kabari) {
    if (!id("ck-hasil").hidden) return;
    G.s = dariServer(v); sibuk = ON.sibuk(); if (lompat) { id("ck-tengah").innerHTML = ""; G.s.meja.forEach(function (x) { taruhKartu(x.p, x.c, false); }); }
    if (G.s.tamat) return selesai();
    if (I.semuaLangkah(G.s, 0).indexOf(pilih) < 0) pilih = -1;
    segar(); if (kabari) { if (!G.s.giliran) R.Bunyi.tik(); R.umumkan(perintah() + ". " + penjelas()); }
  }
  var ON = window.RuangKartu ? window.RuangKartu.buat({ game: "cangkulan", judul: JUDUL, app: app, muka: ".ck-muka-orang", alasan: teksAlasan, langkah: langkahJauh, langsung: langsung,
    benda: function () { return window.PintuKolam.kartu(["5h", "9h", "Kh", "3s", "7k"]); }, ikon: function (k) { return pakai(LAWAN[k % 3 + 1].ikon, ""); }, kursi: function (p) { return elKursi && elKursi[p]; },
    kosong: function () { view = "ruang"; sesi++; sibuk = false; G = null; }, lobi: function () { history.back(); },
    buka: function (v, baru) { G = { s: dariServer(v), level: "sedang" }; pesan = ""; bukaMain(baru); }, pesan: function (x) { pesan = x; if (view === "main") { kabar(); pesan = ""; } } }) : null;

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(x, y, gmb, an, kelas) {
    return '<g transform="translate(' + x + " " + y + ')" class="' + (gmb % 2 ? "tu-h" : "tu-m") + " " + (kelas || "") + '"><rect class="tu-muka" width="46" height="66" rx="6"/><text x="7" y="24">' + HURUF[an] + '</text><use href="#ck-j' + gmb + '" x="16" y="32" width="24" height="24"/></g>';
  }
  function tutup(x, y) { return '<rect class="tu-tutup" x="' + x + '" y="' + y + '" width="46" height="66" rx="6"/>'; }
  var gbr = function (isi) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + isi + "</svg>"; }, panahT = function (x, y) { return '<path class="tu-panah" d="M' + x + " " + y + 'h26m-9-8l9 8-9 8"/>'; };
  var A = I.CONFIG, TUTOR = [
    { judul: "Ikuti gambarnya", teks: "Yang keluar hati? Semua wajib mengeluarkan hati.", rinci: (A.pembuka === "tumpukan" ? ["Permainan dibuka dengan satu kartu dari tumpukan."] : []).concat("Kartumu yang cocok terangkat sendiri."),
      gambar: gbr(mini(48, 57, 1, 5) + panahT(108, 90) + mini(152, 41, 1, 8, "tu-naik") + mini(202, 57, 3, 3) + mini(252, 57, 0, 9)) },
    { judul: "Tidak punya? Nyangkul", teks: "Tekan Cangkul! sampai dapat gambar yang diminta.", rinci: ["Kartu diambil dari tumpukan satu per satu, dan semuanya masuk ke tanganmu."],
      gambar: gbr(tutup(44, 60) + tutup(40, 56) + tutup(36, 52) + '<use href="#ck-pacul" x="60" y="18" width="76" height="76"/>' + panahT(134, 100) + mini(176, 57, 0, 3) + mini(206, 57, 3, 6) + mini(236, 57, 1, 2)) },
    { judul: "Tertinggi memimpin", teks: "Kartu tertinggi menang, pemiliknya bebas memilih gambar berikutnya.", rinci: ["Yang dihitung hanya kartu bergambar sama dengan yang diminta.", A.asTinggi ? "As paling tinggi, 2 paling rendah." : "Raja paling tinggi, As paling rendah."],
      gambar: gbr(mini(60, 60, 1, 5) + mini(137, 52, 1, A.asTinggi ? 0 : 12) + mini(214, 60, 1, 10) + '<rect class="tu-pilih" x="131" y="46" width="58" height="78" rx="10"/>') },
    { judul: "Habis duluan menang", teks: "Yang terakhir memegang kartu kalah.", rinci: [A.habisTumpukan === "ambil" ? "Kalau tumpukan sudah habis, yang tidak punya gambarnya memungut kartu di meja." : "Kalau tumpukan sudah habis, yang tidak punya gambarnya dilewati."],
      gambar: gbr('<text class="tu-kata" x="84" y="98">Habis!</text>' + mini(176, 48, 2, 3) + mini(200, 54, 3, 7) + mini(224, 60, 0, 11) + '<use href="#ck-pacul" x="254" y="30" width="56" height="56"/>') }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var k = e.target.closest(".ck-kartu"); if (k && view === "main") { ketuk(+k.dataset.c); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, st;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "jumlah") { st = { n: +b.dataset.n }; R.simpan(K_ATUR, st); R.Bunyi.tik(); app.querySelectorAll('[data-aksi="jumlah"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "utama") utama();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Tinggalkan permainan ini dan kocok kartu baru?", "Kocok baru", "Batal").then(function (ya) { if (ya && G) mainBaru(G.level, G.s.n); });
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
  window.addEventListener("resize", function () { if (view === "main" && G) tataTangan(Object.keys(elK).map(Number)); });

  var undangan = ON ? ON.undangan() : "";
  if (location.hash === "#main" || undangan) { try { history.replaceState(null, "", location.pathname + (undangan ? "" : location.search)); } catch (e) {} }
  lobi();
  if (undangan) ON.mulai(undangan);
})();
