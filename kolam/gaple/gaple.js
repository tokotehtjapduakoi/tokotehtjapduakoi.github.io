/* Gaple: tampilan dan alur main. Aturan dan lawan komputer di inti.js (GapleInti), tata letak rangkaian di tata.js (GapleTata), rangka bersama di ../game-bersama/rangka.js.
   Kursi: 0 = kamu, 1..3 = lawan menurut urutan giliran. Komputer hanya diberi I.pandangan(s, p). */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.GapleInti, T = window.GapleTata, app = document.getElementById("app");
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan meja. Set balok mengganti bentuk baloknya. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".gp-bingkai",
    grup: [{ kunci: "gp-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena },
      { kunci: "gp-balok", awalan: "gp-s-", sebutan: "Set balok", daftar: [
        { id: "gading", nama: "Gading", tingkat: "Bawaan", butuh: 0, efek: "Balok gading bertitik hitam, balok kembar bertitik merah." },
        { id: "nampan", nama: "Nampan Teh", tingkat: "Bagus", butuh: 3, efek: "Titiknya cangkir teh di atas nampan kayu, dibatasi sendok." },
        { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Bunga emas di pernis hitam. Balok kembar berpernis merah." }
      ], contoh: function () { return "<b>" + gambar(5, 3) + "</b><b>" + gambar(4, 4) + "</b>"; } }], efek: { kunci: "gp-efek", daftar: KOS.EFEK } });
  var JUDUL = "Gaple", K_SIMPAN = "gp-simpan", K_REKOR = "gp-rekor", K_TUTOR = "gp-tutor", K_ATUR = "gp-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var LAWAN = [null, { nama: "Teko", ikon: "teko" }, { nama: "Cangkir", ikon: "cangkir" }, { nama: "Lampion", ikon: "lampion" }];
  var PAD = 7; // jarak rangkaian dari tepi meja
  var G = null, view = "lobi", sibuk = false, sesi = 0, pilih = -1, pesan = "", sah = [], elR = {}, elTangan, elMeja, hPetunjuk = 0, hHitung = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var gerak = function () { return !matchMedia("(prefers-reduced-motion: reduce)").matches && !R.ringan(); };
  var id = function (x) { return document.getElementById(x); };
  var angka = function (c) { var t = I.titik(c); return t[0] + "\u2060-\u2060" + t[1]; }; // \u2060 = tidak boleh terpotong ke baris berikutnya
  var jauh = function () { return !!ON && ON.jauh(); }; // sedang main online
  var nama = function (p) { return jauh() ? ON.nama(p) : p ? LAWAN[p].nama : "Kamu"; };
  var ikon = function (n) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#gp-' + n + '"/></svg>'; };

  /* ---------- gambar: balok gading dengan titik, buatan sendiri ---------- */
  var TITIK = [[], [[20, 20]], [[11, 11], [29, 29]], [[10, 10], [20, 20], [30, 30]], [[11, 11], [29, 11], [11, 29], [29, 29]], [[10, 10], [30, 10], [20, 20], [10, 30], [30, 30]], [[11, 9], [29, 9], [11, 20], [29, 20], [11, 31], [29, 31]]];
  document.body.insertAdjacentHTML("beforeend", '<svg width="0" height="0" class="gp-lambang" aria-hidden="true" focusable="false">' +
    // tiap bentuk set ditampilkan lewat variabel --gp-1..3 (gaple.css), jadi contoh di dialog bisa memakai set lain
    '<symbol id="gp-dasar" viewBox="0 0 40 80"><g style="display:var(--gp-1,inline)"><rect x="1" y="1" width="38" height="78" rx="6" fill="#C9B68A"/><rect x="1" y="1" width="38" height="75" rx="6" fill="#FFF9E8"/><rect x="1" y="1" width="38" height="78" rx="6" fill="none" stroke="#1F2A25" stroke-width="2"/><path d="M6 40h28" stroke="#1F2A25" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="40" r="3.200" fill="#C9A24B" stroke="#1F2A25" stroke-width="1"/></g>' +
    // nampan kayu, dua sisi dibatasi sendok
    '<g style="display:var(--gp-2,none)"><rect x="1" y="1" width="38" height="78" rx="8" fill="#D9964A" stroke="#2A1712" stroke-width="2"/><rect x="4" y="4" width="32" height="72" rx="5" fill="#6B3517"/><path d="M9 6v68M16 6v68M24 6v68M31 6v68" stroke="#8A4A22" stroke-width="1.200"/><path d="M10 40h18" stroke="#F2C45A" stroke-width="2.600" stroke-linecap="round"/><ellipse cx="30" cy="40" rx="4.500" ry="3" fill="#F2C45A"/></g>' +
    // pernis: hitam, balok kembar merah
    '<g style="display:var(--gp-3,none)"><rect x="1" y="1" width="38" height="78" rx="6" fill="var(--gp-lak,#17110E)" stroke="#F0C35A" stroke-width="2"/><path d="M4 9c3 0 5-2 5-5M36 9c-3 0-5-2-5-5M4 71c3 0 5 2 5 5M36 71c-3 0-5 2-5 5" fill="none" stroke="#B98A22" stroke-width="1.400"/><path d="M5 40h9l6-4 6 4h9M14 40l6 4 6-4" fill="none" stroke="#F0C35A" stroke-width="1.800" stroke-linejoin="round"/></g></symbol>' +
    TITIK.map(function (a, n) { return '<symbol id="gp-t' + n + '" viewBox="0 0 40 40">' + a.map(function (t) {
      var x = t[0], y = t[1], k = [0, 1, 2, 3, 4].map(function (i) { var r = (i * 72 - 90) * Math.PI / 180; return '<circle cx="' + (x + Math.cos(r) * 2.7).toFixed(1) + '" cy="' + (y + Math.sin(r) * 2.7).toFixed(1) + '" r="2.500"/>'; }).join("");
      return '<circle style="display:var(--gp-1,inline)" cx="' + x + '" cy="' + y + '" r="4.600" fill="currentColor"/><g style="display:var(--gp-2,none)"><circle cx="' + x + '" cy="' + y + '" r="4.900" fill="#FFFDF5"/><circle cx="' + x + '" cy="' + y + '" r="2.800" fill="currentColor"/></g><g style="display:var(--gp-3,none)" fill="currentColor">' + k + '<circle cx="' + x + '" cy="' + y + '" r="1.300" fill="#17110E"/></g>';
    }).join("") + "</symbol>"; }).join("") +
    '<symbol id="gp-cangkir" viewBox="0 0 24 24"><path d="M3.500 10h13.500v3.500a6.750 6.750 0 0 1-13.500 0z"/><path d="M17 11.500h1.300a2.400 2.400 0 0 1 0 4.800H16M2.500 22h15.500M8 3c-1.200 1.600 1.200 2.600 0 4.400M12.500 3c-1.200 1.600 1.200 2.600 0 4.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></symbol>' +
    '<symbol id="gp-teko" viewBox="0 0 24 24"><path d="M6.500 9.500h9.500c3 2.500 3 8-.5 10.500h-8.500c-3.500-2.500-3.500-8-.5-10.500z"/><circle cx="11.200" cy="5.200" r="1.600"/><path d="M7.500 9.200a3.800 2.600 0 0 1 7.400 0M17.600 13l4-3.600v3.200M5 12H3.800a2.300 2.300 0 0 0 0 4.600h1.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="gp-lampion" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path d="M12 5.500v13" fill="none" stroke="#F6EFDF" stroke-width="1.100" opacity=".75"/></symbol></svg>');
  function gambar(a, b) { return '<svg class="gp-svg' + (a === b ? " gp-kembar" : "") + '" viewBox="0 0 40 80" aria-hidden="true"><use href="#gp-dasar" width="40" height="80"/><use href="#gp-t' + a + '" width="40" height="40"/><use href="#gp-t' + b + '" y="39" width="40" height="40"/></svg>'; }
  function gambarC(c) { var t = I.titik(c); return gambar(t[0], t[1]); }

  /* ---------- bunyi balok dibanting (ketukan kayu) ---------- */
  var ac = null;
  function buk(keras) {
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(keras ? 34 : 16); } catch (e) {}
    if (R.Bunyi.bisu) return;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      ac = ac || new AC(); if (ac.state === "suspended") ac.resume().catch(function () {});
      var t = ac.currentTime, lama = keras ? .16 : .1, b = ac.createBuffer(1, ac.sampleRate * lama, ac.sampleRate), d = b.getChannelData(0), i, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), o = ac.createOscillator(), w = ac.createGain();
      for (i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      s.buffer = b; f.type = "bandpass"; f.frequency.value = keras ? 900 : 1500; f.Q.value = .8; v.gain.value = keras ? .5 : .3; s.connect(f).connect(v).connect(ac.destination); s.start(t);
      o.frequency.setValueAtTime(keras ? 150 : 210, t); o.frequency.exponentialRampToValueAtTime(60, t + lama); w.gain.setValueAtTime(keras ? .22 : .12, t); w.gain.exponentialRampToValueAtTime(.0001, t + lama); o.connect(w).connect(ac.destination); o.start(t); o.stop(t + lama);
    } catch (e) {}
  }

  /* ---------- kata ---------- */
  function teksUjung() {
    var s = G.s; if (s.ujung) return "Ujung: " + s.ujung[0] + " dan " + s.ujung[1];
    return s.wajib >= 0 ? "Pembuka: balok " + angka(s.wajib) : "Meja masih kosong";
  }
  function teksGiliran() {
    var s = G.s, k = s.hasil || s.giliran ? "" : I.harus(s);
    if (s.hasil) return "";
    if (s.giliran) return "Giliran " + nama(s.giliran);
    if (!s.ujung) return s.wajib >= 0 ? "Kamu pegang balok " + angka(s.wajib) + ", jadi kamu yang membuka." : s.ronde > 1 && s.aturan.mulaiBerikut === "pemenang" ? "Kamu menang ronde tadi. Buka dengan balok" + (s.harusKembar ? " kembar" : " apa saja") + "." : "Kamu yang membuka.";
    return k === "main" ? "Giliranmu. Ketuk balok yang terang." : k === "buang" ? "Tidak ada yang cocok. Ketuk satu balok untuk ditutup." : "Tidak ada yang cocok. Tekan Lewat.";
  }
  function teksAlasan(a, c) {
    var s = G.s;
    return { giliran: "Tunggu giliranmu dulu, ya.", wajib: "Ronde pertama dibuka dengan balok " + (s.wajib >= 0 ? angka(s.wajib) : "") + ".", kembar: "Ronde ini dibuka dengan balok kembar.",
      beda: s.ujung ? "Balok " + (c >= 0 ? angka(c) : "itu") + " tidak punya angka " + s.ujung[0] + (s.ujung[0] === s.ujung[1] ? "." : " atau " + s.ujung[1] + ".") : "", punya: "Kamu masih punya balok yang cocok. Yang terang bisa dipakai." }[a] || "Balok itu belum bisa dipakai.";
  }

  /* ---------- simpan ---------- */
  function atur() { var a = R.muat(K_ATUR) || {}; return { n: [2, 3, 4].indexOf(a.n) >= 0 ? a.n : 4, satu: a.satu === 1 ? 1 : 0 }; }
  function batas(a) { return a.satu ? 0 : I.CONFIG.batas[a.n]; }
  function simpan() { if (jauh()) return; if (G.s.tamat) return R.hapus(K_SIMPAN); var d = I.keSimpanan(G.s); d.level = G.level; R.simpan(K_SIMPAN, d); }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN), s = d && Object.prototype.hasOwnProperty.call(LEVEL, d.level) ? I.dariSimpanan(d) : null; // diputar ulang dari kocokan: rusak atau diubah = null
    return s && !s.tamat ? { s: s, level: d.level } : null;
  }

  /* ---------- lobi ---------- */
  function teksPanjang(a) { return ["Sampai " + I.CONFIG.batas[a.n] + " titik", "Satu ronde"]; }
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null; pilih = -1; clearInterval(hHitung); if (ON) ON.tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "", p = teksPanjang(a);
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + LEVEL[d.level] + ", lawan " + (d.s.n - 1) + " · ronde " + d.s.ronde + (d.s.batas ? " · titikmu " + d.s.skor[0] : "") + "</span></button></div>";
    var KET = { mudah: "Lawan menaruh balok apa saja yang cocok.", sedang: "Lawan membuang balok besar lebih dulu.", sulit: "Lawan ingat angka yang membuatmu lewat." };
    var tombol = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + "</b><span>" + KET[k] + (r && r.main > 0 ? " Menang " + (+r.menang || 0) + " dari " + (+r.main) + "." : "") + "</span></button>";
    }).join("");
    var jumlah = [2, 3, 4].map(function (n) { return '<button type="button" class="btn ghost sm" data-aksi="jumlah" data-n="' + n + '" aria-pressed="' + (a.n === n) + '">' + (n - 1) + " lawan</button>"; }).join("");
    var panjang = p.map(function (t, i) { return '<button type="button" class="btn ghost sm" data-aksi="panjang" data-n="' + i + '" aria-pressed="' + (a.satu === i) + '">' + t + "</button>"; }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2 id="gp-a1">Berapa lawan?</h2><div class="gp-pilihan gp-tiga" role="group" aria-labelledby="gp-a1">' + jumlah + "</div>" +
      '<h2 id="gp-a2">Main sampai kapan?</h2><div class="gp-pilihan" role="group" aria-labelledby="gp-a2">' + panjang + '</div><p class="small muted" id="gp-kpanjang"></p>' +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + tombol + "</div>" + (ON ? ON.PINTU : "") +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    ketPanjang(); if (ON) ON.segarPintu();
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function ketPanjang() {
    var a = atur(), p = teksPanjang(a); id("gp-kpanjang").textContent = a.satu ? "Sekali bagi balok, langsung ketahuan pemenangnya." : "Beberapa ronde, sekitar 5 menit. Selesai begitu ada yang mengumpulkan " + I.CONFIG.batas[a.n] + " titik. Titik paling sedikit yang menang.";
    app.querySelectorAll('[data-aksi="panjang"]').forEach(function (b, i) { b.textContent = p[i]; b.setAttribute("aria-pressed", a.satu === i ? "true" : "false"); });
    app.querySelectorAll('[data-aksi="jumlah"]').forEach(function (b) { b.setAttribute("aria-pressed", +b.dataset.n === a.n ? "true" : "false"); });
  }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  function mainBaru(level, n, bt) { R.gerbang("gaple").then(function (boleh) { if (!boleh) return; G = { s: I.bagi(benihBaru(), n, { batas: bt }), level: level }; simpan(); bukaMain(true); }); }
  function mulai(level) {
    var a = atur(), jalan = function (ya) { if (ya) mainBaru(level, a.n, batas(a)); };
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(jalan); else jalan(true);
  }

  /* ---------- meja ---------- */
  function bukaMain(baru) {
    view = "main"; sesi++; sibuk = true; pilih = -1; elR = {}; clearInterval(hHitung);
    var s = G.s, kursi = I.tempat(s.n, s.aturan.arah).map(function (p) {
      return '<li class="gp-kursi" data-p="' + p + '"><span class="gp-orang">' + ikon(LAWAN[p].ikon) + '</span><b>' + LAWAN[p].nama + '</b><span class="gp-jml" role="img"><i aria-hidden="true"></i><span></span></span><small></small><em class="gp-tanda" hidden></em></li>';
    }).join('<li class="gp-panah' + (s.aturan.arah === "jarum" ? " gp-balik" : "") + '" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 12H5m6-6l-6 6 6 6"/></svg></li>');
    if (location.hash !== "#main") { try { history.pushState({ main: 1 }, "", location.pathname + location.search + "#main"); } catch (e) { location.hash = "main"; } }
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="gp-mainan" id="gp-mainan"><section class="card gm-hasil" id="gp-hasil" hidden></section>' +
      '<div class="gp-bingkai" id="gp-bingkai"><ul class="gp-lawan gp-n' + s.n + '" aria-label="Lawan. Giliran berjalan ' + (s.aturan.arah === "jarum" ? "searah" : "berlawanan") + ' jarum jam.">' + kursi + '</ul><div class="gp-meja" id="gp-meja"><div class="gp-rantai" id="gp-rantai" role="img"></div>' +
      '<button type="button" class="gp-ujung" data-sisi="0" tabindex="-1"><i></i></button><button type="button" class="gp-ujung" data-sisi="1" tabindex="-1"><i></i></button><p class="gp-seru" id="gp-seru" aria-hidden="true"></p></div><p class="gp-info" id="gp-info"></p></div>' +
      '<div class="gp-sisi" id="gp-sisi">' + (jauh() ? ON.KABAR : "") + '<div class="gp-kabar"><p class="gp-teks" id="gp-teks"></p><p class="gp-pesan small" id="gp-pesan"></p></div>' +
      '<div class="gp-tangan" id="gp-tangan" role="group" aria-label="Balokmu"></div><div class="gp-utama" id="gp-utama"></div>' + (jauh() ? ON.REAKSI : "") +
      '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' + (jauh() ? ON.KELUAR : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + "</div></div></div>";
    elMeja = id("gp-meja"); elTangan = id("gp-tangan"); R.catat("gaple");
    awalRonde(baru);
  }
  // Dipanggil tiap ronde dibuka (baru) atau saat permainan dilanjutkan.
  function awalRonde(baru) {
    var s = G.s, tanda = ++sesi, a, kol; sibuk = true; pilih = -1; elR = {}; id("gp-rantai").innerHTML = ""; id("gp-hasil").hidden = true; id("gp-sisi").hidden = false; id("gp-bingkai").classList.remove("gp-usai", "gp-macet"); id("gp-rantai").classList.remove("gp-ombak", "gp-ketuk");
    // Tempat balok di tangan tetap sepanjang ronde: balok yang sudah keluar meninggalkan ruang kosong, jadi yang lain tidak bergeser di bawah jari.
    a = s.tangan[0].concat(s.buang[0], s.rantai.filter(function (r) { return r.p === 0; }).map(function (r) { return r.c; })).sort(function (x, y) { return x - y; }); kol = a.length > 7 ? Math.ceil(a.length / 2) : 7;
    elTangan.style.setProperty("--kol", kol); elTangan.classList.toggle("gp-duabaris", a.length > 7); elTangan.innerHTML = a.map(function (c, i) { return '<button type="button" class="gp-balok" data-c="' + c + '" style="--i:' + i + '"><span>' + gambarC(c) + "</span></button>"; }).join("");
    pesan = baru && s.ronde === 1 && s.keluar.length ? (s.wajib > 0 ? "Balok " + angka(0) + " ikut disisihkan, jadi pembukanya " + angka(s.wajib) + "." : s.keluar.length + " balok acak disisihkan supaya rata.") : "";
    segar(); if (s.hasil) return akhirRonde(false);
    R.paskan(function () { if (id("gp-utama") && id("gp-utama").getBoundingClientRect().bottom > innerHeight) id("gp-mainan").scrollIntoView({ block: "start" }); });
    tunggu(baru ? (gerak() ? bagikan() : pesan ? 1200 : 100) : 0).then(function () { if (tanda === sesi) proses(); });
  }
  function bagikan() {
    var n = G.s.n, i, L = elMeja.clientWidth, H = elMeja.clientHeight;
    for (i = 0; i < n * 4; i++) {
      var e = R.el("i", "gp-lempar"), a = asal(i % n, L, H); e.style.setProperty("--dx", a[0] + "px"); e.style.setProperty("--dy", a[1] + "px"); e.style.animationDelay = i * 55 + "ms";
      e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); elMeja.appendChild(e);
    }
    elTangan.classList.add("gp-bagi"); R.Bunyi.bagi(7, 90);
    tunggu(1400).then(function () { if (elTangan) elTangan.classList.remove("gp-bagi"); });
    return pesan ? 2000 : 1300;
  }
  // Arah datangnya balok pemain p, dihitung dari tengah meja.
  function asal(p, L, H) { if (!p) return [0, H * .8]; var t = I.tempat(G.s.n, G.s.aturan.arah); return [L * ((t.indexOf(p) + .5) / t.length - .5), -H * .7]; }

  /* ---------- rangkaian ---------- */
  function tataMeja(baru) {
    var s = G.s, L = elMeja.clientWidth - PAD * 2, H = elMeja.clientHeight - PAD * 2, awal = s.rantai.findIndex(function (r) { return r.c === s.pertama; }), h = T.susun(s.rantai, awal, L, H), sk = h.u / T.BESAR;
    s.rantai.forEach(function (r, i) {
      var t = h.balok[i], e = elR[r.c], x = PAD + t.x * h.u, y = PAD + t.y * h.u, d;
      if (!e) {
        e = elR[r.c] = R.el("div", "gp-letak"); e.innerHTML = '<span class="gp-jatuh"><span class="gp-putar">' + gambar(r.a, r.b) + "</span></span>";
        if (baru) { d = asal(r.p, L, H); e.style.setProperty("--dx", L / 2 + d[0] - x + "px"); e.style.setProperty("--dy", H / 2 + d[1] - y + "px"); e.classList.add("gp-baru"); if (r.a === r.b) e.classList.add("gp-keras"); }
        id("gp-rantai").appendChild(e);
      }
      e.classList.toggle("gp-akhir", baru === r.c);
      e.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; e.style.setProperty("--u", sk.toFixed(3)); e.firstChild.firstChild.style.transform = "rotate(" + t.putar + "deg) scale(" + sk.toFixed(3) + ")";
    });
    elMeja.querySelectorAll(".gp-ujung").forEach(function (b, i) {
      var t = h.ujung[i]; b.hidden = !t || (s.rantai.length === 1 && s.ujung[0] === s.ujung[1] && i === 0); if (!t) return;
      b.style.transform = "translate(" + (PAD + t.x * h.u).toFixed(1) + "px," + (PAD + t.y * h.u).toFixed(1) + "px)"; b.style.setProperty("--u", h.u + "px"); b.setAttribute("aria-label", "Sambung ke ujung " + s.ujung[i]);
    });
    id("gp-rantai").setAttribute("aria-label", s.rantai.length ? "Rangkaian: " + s.rantai.map(function (r) { return r.a + "-" + r.b; }).join(", ") : "Meja kosong");
  }

  /* ---------- segar ---------- */
  function segarTangan() {
    var s = G.s, aku = !s.hasil && s.giliran === 0 && !sibuk, k = aku ? I.harus(s) : "", bisa = {}; sah.forEach(function (x) { bisa[x.c] = 1; });
    elTangan.querySelectorAll(".gp-balok").forEach(function (e) {
      var c = +e.dataset.c, ada = s.tangan[0].indexOf(c) >= 0, redup = aku && k === "main" && !bisa[c];
      e.classList.toggle("gp-hilang", !ada); e.disabled = !ada; e.classList.toggle("gp-redup", redup || k === "lewat"); e.classList.toggle("gp-naik", pilih === c); e.classList.toggle("gp-bisa", aku && k === "main" && !!bisa[c]);
      e.setAttribute("aria-label", "Balok " + angka(c) + (redup ? ", belum cocok" : ""));
    });
    var U = id("gp-utama"), isi;
    if (pilih >= 0) isi = [0, 1].map(function (i) { return '<button type="button" class="btn gold" data-aksi="sambung" data-sisi="' + i + '">Sambung ke ' + s.ujung[i] + "</button>"; }).join("");
    else isi = '<button type="button" class="btn ' + (k === "lewat" ? "gold" : "ghost") + '" data-aksi="lewat"' + (aku ? "" : " disabled") + '>Lewat</button><button type="button" class="btn ghost" data-aksi="petunjuk"' + (k === "main" ? "" : " disabled") + ">Petunjuk</button>";
    if (U.dataset.isi !== isi) { U.innerHTML = isi; U.dataset.isi = isi; }
    elMeja.classList.toggle("gp-giliranku", aku && k === "main"); elMeja.classList.toggle("gp-pilihujung", pilih >= 0);
    elMeja.querySelectorAll(".gp-ujung").forEach(function (b, i) { b.tabIndex = pilih >= 0 ? 0 : -1; if (pilih >= 0) b.removeAttribute("aria-hidden"); else b.setAttribute("aria-hidden", "true"); });
  }
  function segarKursi() {
    var s = G.s;
    app.querySelectorAll(".gp-kursi").forEach(function (e) {
      var p = +e.dataset.p, n = s.tangan[p].length, aktif = !s.hasil && s.giliran === p, j = e.querySelector(".gp-jml");
      j.lastChild.textContent = n; j.setAttribute("aria-label", n + " balok"); e.querySelector("small").textContent = s.batas ? s.skor[p] + " titik" : "";
      e.classList.toggle("gp-aktif", aktif); if (aktif) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current"); e.classList.toggle("gp-hampir", n === 1);
    });
    id("gp-info").textContent = (s.batas ? "Ronde " + s.ronde + " · Titikmu " + s.skor[0] + " dari " + s.batas : "Satu ronde") + (s.keluar.length ? " · " + s.keluar.length + " disisihkan" : "");
  }
  function kabar() { id("gp-teks").textContent = teksUjung(); id("gp-pesan").textContent = pesan || teksGiliran(); }
  function segar(baru) { sah = !G.s.hasil && G.s.giliran === 0 ? I.semuaLangkah(G.s, 0) : []; tataMeja(baru); segarTangan(); segarKursi(); kabar(); }
  function seru(teks, besar) { var e = id("gp-seru"); e.textContent = teks; e.className = "gp-seru"; void e.offsetWidth; e.classList.add("gp-muncul"); if (besar) e.classList.add("gp-besar"); }
  function goyang(keras) { if (!gerak()) return; var b = id("gp-bingkai"); b.classList.remove("gp-getar", "gp-getarkeras"); void b.offsetWidth; b.classList.add(keras ? "gp-getarkeras" : "gp-getar"); }

  /* ---------- alur ---------- */
  function proses() {
    if (jauh()) return ON.lanjut();
    if (!G || view !== "main" || G.s.hasil) return;
    var p = G.s.giliran, tanda = sesi;
    if (p === 0) { sibuk = false; segar(); R.Bunyi.tik(); R.umumkan(teksUjung() + ". " + (pesan || teksGiliran())); return; }
    sibuk = true; segar();
    tunggu(gerak() ? 720 : 420).then(function () { if (tanda === sesi && G) jalankan(p, I.pikir(I.pandangan(G.s, p), G.level)); });
  }
  // Satu langkah (k: lihat I.jalan) beserta geraknya, lalu giliran berikutnya.
  function jalankan(p, k) {
    if (jauh()) { sibuk = true; pilih = -1; pesan = ""; hapusPetunjuk(); segarTangan(); return ON.kirim(k === "lewat" ? null : k.c, k.sisi); }
    var h = I.jalan(G.s, p, k); if (!h.ok) { pesan = teksAlasan(h.alasan, k && k.c); R.Bunyi.salah(); return segar(); }
    gerakkan(p, k, h.s);
  }
  function gerakkan(p, k, s) { // s = keadaan sesudah langkah ini
    var tanda = sesi, jeda, teks, g = gerak(); G.s = s; sibuk = true; pilih = -1; pesan = ""; hapusPetunjuk(); simpan();
    if (k.c != null) {
      var kb = I.kembar(k.c), satu = G.s.tangan[p].length === 1; teks = nama(p) + " menaruh " + angka(k.c); segar(k.c); jeda = kb ? 640 : 420;
      tunggu(g ? (kb ? 380 : 270) : 0).then(function () { if (tanda !== sesi) return; buk(kb); goyang(kb); if (satu) { seru("Balok terakhir!"); R.Bunyi.bagus(); } });
      if (satu) { teks += ". Tinggal satu balok"; jeda += 500; }
    } else if (k === "lewat") {
      teks = nama(p) + " lewat"; segar(); seru("Lewat!"); R.Bunyi.salah(); if (g) { var rt = id("gp-rantai"); rt.classList.remove("gp-ketuk"); void rt.offsetWidth; rt.classList.add("gp-ketuk"); } // meja diketuk dua kali, balok ikut melompat
      jeda = 620;
      if (p) { var e = app.querySelector('.gp-kursi[data-p="' + p + '"]'), t = e.querySelector(".gp-tanda"); t.textContent = "Lewat"; t.hidden = false; tunggu(1500).then(function () { t.hidden = true; }); if (g) { e.classList.remove("gp-geleng"); void e.offsetWidth; e.classList.add("gp-geleng"); } }
    } else { teks = nama(p) + " menutup satu balok"; segar(); seru("Ditutup!"); buk(false); jeda = 500; }
    R.umumkan(teks + "."); if (!G.s.hasil && G.s.giliran) id("gp-pesan").textContent = teks + ".";
    tunggu(g ? jeda : 160).then(function () { if (tanda !== sesi) return; if (G.s.hasil) akhirRonde(true); else proses(); });
  }

  /* ---------- akhir ronde: seruan, lalu titik dihitung satu per satu ---------- */
  // Balok bergelombang dari ujung ke ujung; macet: bergidik dan kedua ujungnya disilang merah.
  function ombak(macet) {
    var n = G.s.rantai.length; id("gp-bingkai").classList.toggle("gp-macet", macet); if (!gerak()) return;
    G.s.rantai.forEach(function (r, i) { elR[r.c].style.setProperty("--d", Math.round(i * Math.min(24, 330 / n)) + "ms"); }); id("gp-rantai").classList.remove("gp-ketuk"); id("gp-rantai").classList.add("gp-ombak");
  }
  function akhirRonde(baru) {
    var s = G.s, h = s.hasil, tanda = sesi, w = h.pemenang[0]; sibuk = true; segar();
    if (baru && s.tamat && !jauh()) catatRekor();
    if (baru) { ombak(h.jenis === "macet"); seru(h.jenis === "macet" ? "Gaple!" : w ? "Balok " + nama(w) + " habis!" : "Balokmu habis!", true); goyang(true); if (h.jenis === "macet") buk(true); else if (!w) R.Bunyi.bagus(); }
    id("gp-teks").textContent = teksUjung(); id("gp-pesan").textContent = h.jenis === "macet" ? "Tidak ada lagi yang bisa jalan. Titik dihitung." : "";
    tunggu(baru ? (gerak() ? 1500 : 500) : 0).then(function () { if (tanda === sesi) kartuHasil(baru); });
  }
  function catatRekor() {
    var rek = R.muat(K_REKOR) || {}, r = rek[G.level]; r = r && Number.isInteger(r.main) && Number.isInteger(r.menang) ? r : { main: 0, menang: 0 };
    r.main++; if (G.s.juara.indexOf(0) >= 0) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek);
  }
  function gabung(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " dan " + a[a.length - 1] : a[0]; }
  function kartuHasil(baru) {
    var s = G.s, h = s.hasil, akhir = s.tamat, total = s.batas > 0, pm = akhir ? s.juara : h.pemenang, menang = pm.indexOf(0) >= 0, kotak = id("gp-hasil"), kalah = h.kalah, urut = h.urutan;
    if (akhir && total) { var maks = Math.max.apply(null, s.skor); urut = urut.slice().sort(function (a, b) { return s.skor[a] - s.skor[b]; }); kalah = urut.filter(function (p) { return s.skor[p] === maks && pm.indexOf(p) < 0; }); }
    var judul = akhir ? (menang ? "Kamu menang!" : gabung(pm.map(nama)) + " menang") : (menang ? "Kamu menang ronde " : gabung(h.pemenang.map(nama)) + " menang ronde ") + s.ronde;
    var pr = h.pemenang.map(nama), ket = h.jenis === "habis" ? (h.pemenang[0] ? "Balok " + pr[0] + " habis duluan." : "Balokmu habis duluan.") : "Gaple, semua macet. Titik paling sedikit: " + gabung(pr) + ".";
    if (total && h.jenis === "macet" && s.aturan.macetPemenangNol) ket += " Titik pemenang tidak dihitung ke total.";
    if (akhir && total) ket += " Permainan selesai karena ada yang mencapai " + s.batas + " titik. Total paling sedikit yang menang."; else if (!akhir && Math.max.apply(null, s.skor) >= s.batas) ket += " Titik terkecil masih seri, jadi tambah satu ronde.";
    var ol = R.el("ol", "gp-urut"), hitung = [];
    urut.forEach(function (p, i) {
      var li = R.el("li", p ? "" : "gp-aku"), sisa = R.el("span", "gp-sisa"), n = R.el("span", "gp-tambah"), kiri = R.el("span", "gp-nama"), isi = s.tangan[p].concat(s.buang[p]);
      kiri.append(R.el("b", "", nama(p))); if (pm.indexOf(p) >= 0) kiri.append(R.el("em", "gp-cap", akhir ? "Juara" : "Menang")); else if (kalah.indexOf(p) >= 0) kiri.append(R.el("em", "gp-cap gp-banyak", "Titik terbanyak"));
      if (pm.indexOf(p) >= 0) li.classList.add("gp-jawara");
      sisa.innerHTML = isi.map(gambarC).join(""); sisa.setAttribute("role", "img"); sisa.setAttribute("aria-label", isi.length ? "Sisa balok " + isi.map(angka).join(", ") : "Baloknya habis"); if (!isi.length) sisa.append(R.el("span", "", "Habis"));
      n.append(R.el("b", "", "0"), R.el("span", "", " titik")); hitung.push([n.firstChild, h.titik[p], p]); li.style.setProperty("--i", i);
      li.append(R.el("span", "gp-no", String(i + 1)), kiri, n, sisa); if (total) li.append(R.el("span", "gp-total", "Total " + s.skor[p])); ol.append(li);
    });
    var on = jauh(), lagi = R.el("button", "btn gold", akhir ? "Main lagi" : "Ronde berikutnya"), ganti = R.el("button", "btn ghost sm", akhir ? "Ganti lawan" : "Berhenti dulu");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = akhir ? "lagi" : "ronde"; ganti.dataset.aksi = "lobi";
    kotak.innerHTML = ""; kotak.classList.toggle("gp-ronde", !akhir); kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), ol); if (!on) kotak.append(lagi, ganti); else if (akhir) lagi = ON.tombolHasil(kotak);
    else { var tunda = R.el("p", "small"); tunda.id = "mk-ronde"; ganti.textContent = "Keluar dari ruang"; delete ganti.dataset.aksi; ganti.dataset.ruang = "keluar"; kotak.append(tunda, ganti); lagi = null; ON.hitungMundur(); }
    kotak.hidden = false; id("gp-sisi").hidden = true; id("gp-bingkai").classList.add("gp-usai");
    R.umumkan(judul + ". " + ket + " " + urut.map(function (p) { return nama(p) + " " + h.titik[p] + " titik" + (total ? ", total " + s.skor[p] : ""); }).join(". ") + ".");
    // titik dihitung satu per satu
    var k = 0, puncak = Math.max.apply(null, h.titik), tulis = function () { hitung.forEach(function (x) { x[0].textContent = Math.min(k, x[1]); }); };
    if (baru && gerak()) hHitung = setInterval(function () { k++; tulis(); if (k % 2) R.Bunyi.taruh(k >> 1); if (k >= puncak) clearInterval(hHitung); }, Math.min(60, 2400 / Math.max(1, puncak))); else { k = puncak; tulis(); }
    if (akhir && baru) { if (menang) { R.rayakan(kotak); hujan(); if (!on) R.juara("gaple", G.level, kotak); } else R.hibur(kotak); } else if (baru && menang) R.Bunyi.bagus();
    kotak.tabIndex = -1; (lagi || kotak).focus({ preventScroll: true }); kotak.scrollIntoView({ block: "start", behavior: gerak() ? "smooth" : "auto" });
    if (on) ON.lanjut();
  }
  function hujan() { // menang: balok berjatuhan sekali
    if (!gerak()) return;
    for (var i = 0, n = document.body.classList.contains("gm-ef-meriah") ? 24 : 12; i < n; i++) {
      var e = R.el("div", "gp-hujan"); e.setAttribute("aria-hidden", "true"); e.innerHTML = gambarC((i * 5 + 3) % 28); e.style.left = 2 + i % 12 * 8 + "vw"; e.style.setProperty("--p", (i % 2 ? 1 : -1) * (200 + i * 24) + "deg"); e.style.animationDelay = (i * 7 % 12) * 100 + (i > 11 ? 700 : 0) + "ms";
      e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); document.body.appendChild(e);
    }
  }

  /* ---------- tombol ---------- */
  function bilang(t, e) { pesan = t; kabar(); R.Bunyi.salah(); R.umumkan(t); if (e && gerak()) { e.classList.remove("gp-geleng"); void e.offsetWidth; e.classList.add("gp-geleng"); } }
  function ketuk(c, e) {
    hapusPetunjuk(); pesan = "";
    if (sibuk || G.s.giliran !== 0) return bilang(teksAlasan("giliran"), e);
    if (I.harus(G.s) === "buang") return jalankan(0, { buang: c });
    var m = sah.filter(function (x) { return x.c === c; });
    if (!m.length) { pilih = -1; segarTangan(); return bilang(teksAlasan(I.sah(G.s, 0, c, 1).alasan === "ujung" ? "beda" : I.sah(G.s, 0, c, 1).alasan, c), e); }
    if (m.length === 1) return jalankan(0, m[0]);
    pilih = pilih === c ? -1 : c; if (pilih >= 0) pesan = "Balok " + angka(c) + " cocok di dua ujung. Pilih ujungnya."; R.Bunyi.tik(); segarTangan(); kabar(); if (pesan) R.umumkan(pesan);
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); app.querySelectorAll(".gp-sorot").forEach(function (e) { e.classList.remove("gp-sorot"); }); }
  function petunjuk() {
    if (sibuk || G.s.giliran !== 0 || !sah.length) return;
    var k = I.pikir(I.pandangan(G.s, 0), "sulit"), e = elTangan.querySelector('[data-c="' + k.c + '"]'), u = elMeja.querySelectorAll(".gp-ujung")[k.sisi]; hapusPetunjuk(); pilih = -1;
    pesan = G.s.ujung ? "Coba " + angka(k.c) + ", sambung ke " + G.s.ujung[k.sisi] + "." : "Coba buka dengan " + angka(k.c) + "."; segarTangan(); kabar(); R.Bunyi.tik(); R.umumkan(pesan);
    e.classList.add("gp-sorot"); if (G.s.ujung) u.classList.add("gp-sorot"); hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }

  /* ---------- main online ---------- */
  // Main online: ruang, server, dan antrean kejadian di ../game-bersama/ruang-kartu.js; di sini hanya mengubah tampilan server ke bentuk inti.js dan memutar geraknya.
  // Balok lawan dan yang disisihkan hanya jumlahnya (-1); sesudah ronde selesai semua tangan terbuka.
  function dariServer(v) {
    var m = v.meja, n = v.ruang.orang, pt = ON.putar, h = m.hasil, buka = m.terbuka && ON.geser(m.terbuka);
    return { n: n, aturan: I.CONFIG, batas: m.batas, ronde: m.ronde, skor: ON.geser(m.skor), tamat: m.tamat, juara: m.juara.map(pt), keluar: new Array(m.keluar).fill(-1), buang: m.skor.map(function () { return []; }), kosong: ON.geser(m.kosong),
      tangan: m.skor.map(function (_, i) { return buka ? buka[i] : i ? new Array(ON.kursi(i).jumlah).fill(-1) : v.tangan; }), rantai: m.rantai.map(function (r) { return Object.assign({}, r, { p: pt(r.p) }); }),
      pertama: m.pertama, ujung: m.ujung, wajib: m.wajib, harusKembar: false, giliran: pt(m.giliran), langkah: [],
      hasil: h && Object.assign({}, h, { titik: ON.geser(h.titik), tambah: ON.geser(h.tambah), pemenang: h.pemenang.map(pt), kalah: h.kalah.map(pt), urutan: h.urutan.map(pt) }) };
  }
  // Keadaan antara, hanya untuk layar, saat beberapa kejadian datang sekaligus.
  function sesudah(s, e, berikut) {
    var t = I.titik(e.c == null ? 0 : e.c), u; s = JSON.parse(JSON.stringify(s)); s.giliran = berikut; if (e.c == null) return s;
    s.tangan[e.p] = e.p ? s.tangan[e.p].slice(1) : s.tangan[0].filter(function (c) { return c !== e.c; });
    if (!s.ujung) { s.rantai = [{ c: e.c, a: t[0], b: t[1], p: e.p }]; s.pertama = e.c; s.ujung = [t[0], t[1]]; s.wajib = -1; return s; }
    u = s.ujung[e.k]; t = t[0] === u ? t[1] : t[0]; s.ujung[e.k] = t;
    if (e.k) s.rantai.push({ c: e.c, a: u, b: t, p: e.p }); else s.rantai.unshift({ c: e.c, a: t, b: u, p: e.p });
    return s;
  }
  function langkahJauh(e, v, berikut) {
    if (e.r ? !v : !v && berikut < 0) return false;
    if (e.r) { clearInterval(hHitung); G.s = dariServer(v); awalRonde(true); return; }
    gerakkan(e.p, e.c == null ? "lewat" : { c: e.c, sisi: e.k }, v ? dariServer(v) : sesudah(G.s, e, berikut));
  }
  function langsung(v, lompat, kabari) {
    var ganti = v.meja.ronde !== G.s.ronde; if (!ganti && !id("gp-hasil").hidden) return; // titiknya sedang dibaca
    G.s = dariServer(v); sibuk = ON.sibuk(); clearInterval(hHitung); if (ganti || G.s.hasil) return awalRonde(false);
    if (G.s.giliran || !I.semuaLangkah(G.s, 0).some(function (x) { return x.c === pilih; })) pilih = -1;
    segar(); if (kabari) { if (!G.s.giliran) R.Bunyi.tik(); R.umumkan(teksUjung() + ". " + teksGiliran()); }
  }
  var ON = window.RuangKartu ? window.RuangKartu.buat({ game: "gaple", judul: JUDUL, app: app, panjang: true, muka: ".gp-orang", alasan: teksAlasan, langkah: langkahJauh, langsung: langsung,
    benda: function () { return '<span class="gp-pintu">' + [[6, 6], [6, 3], [3, 3], [3, 1]].map(function (x) { return gambar(x[0], x[1]); }).join("") + "</span>"; },
    ikon: function (k) { return ikon(LAWAN[k % 3 + 1].ikon); }, kursi: function (p) { return p ? app.querySelector('.gp-kursi[data-p="' + p + '"]') : app.querySelector(".gp-kabar"); },
    kosong: function () { view = "ruang"; sesi++; sibuk = false; G = null; clearInterval(hHitung); }, lobi: function () { history.back(); },
    buka: function (v, baru) { G = { s: dariServer(v), level: "sedang" }; pesan = ""; bukaMain(baru); }, pesan: function (x) { pesan = x; if (view === "main") kabar(); } }) : null;

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  function mini(x, y, a, b, pt, s) { s = s || 1; return '<g transform="translate(' + x + " " + y + ") rotate(" + (pt || 0) + ") scale(" + s + ')" class="' + (a === b ? "gp-kembar" : "") + '"><g transform="translate(-20 -40)"><use href="#gp-dasar" width="40" height="80"/><use href="#gp-t' + a + '" width="40" height="40"/><use href="#gp-t' + b + '" y="39" width="40" height="40"/></g></g>'; }
  var gbr = function (isi) { return '<svg class="gp-tutor" viewBox="0 0 320 180" aria-hidden="true">' + isi + "</svg>"; }, tulis = function (x, y, t) { return '<text x="' + x + '" y="' + y + '">' + t + "</text>"; };
  var TUTOR = [
    { judul: "Sambung angka yang sama", teks: "Taruh balok di salah satu ujung rangkaian. Angka yang bersentuhan harus sama. Balok kembar ditaruh melintang.", gambar: gbr(mini(60, 90, 2, 5, -90) + mini(120, 90, 5, 5) + mini(180, 90, 5, 3, -90) + mini(262, 90, 3, 6, -90) + '<circle class="gp-tanda1" cx="221" cy="90" r="36"/>') },
    { judul: "Siapa yang membuka", teks: "Balok dibagi rata sampai habis. Ronde pertama dibuka pemegang balok 0\u2060-\u20600. Ronde berikutnya dibuka pemenang ronde sebelumnya.", gambar: gbr(mini(160, 92, 0, 0, 0, 1.5) + mini(60, 100, 1, 4, -14, .9) + mini(262, 100, 2, 6, 14, .9)) },
    { judul: "Tidak punya? Lewat", teks: "Kalau tidak ada balokmu yang cocok dengan kedua ujung, tekan Lewat. Ingat angka yang membuat lawan lewat, lalu pakai untuk menutup jalannya.", gambar: gbr(mini(110, 70, 4, 1, -90) + mini(190, 70, 1, 6, -90) + tulis(160, 150, "Lewat!")) },
    { judul: "Habis duluan, menang", teks: "Yang baloknya habis duluan menang. Kalau semua macet, namanya gaple: titik di tangan dihitung, paling sedikit menang dan paling banyak kalah.", gambar: gbr(mini(80, 80, 0, 1, 0, .9) + tulis(80, 160, "1 titik") + mini(200, 80, 5, 6, 0, .9) + mini(248, 80, 4, 4, 0, .9) + tulis(224, 160, "19 titik")) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var k = e.target.closest(".gp-balok"), u = e.target.closest(".gp-ujung"), b = e.target.closest("[data-aksi]"), a, st;
    if (k && view === "main") return ketuk(+k.dataset.c, k);
    if (u && pilih >= 0) return jalankan(0, { c: pilih, sisi: +u.dataset.sisi });
    if (!b) return; a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "jumlah" || a === "panjang") { st = atur(); if (a === "jumlah") st.n = +b.dataset.n; else st.satu = +b.dataset.n; R.simpan(K_ATUR, st); R.Bunyi.tik(); ketPanjang(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; bukaMain(false); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "sambung") { if (pilih >= 0) jalankan(0, { c: pilih, sisi: +b.dataset.sisi }); }
    else if (a === "lewat") { if (sibuk || G.s.giliran !== 0) return; if (I.harus(G.s) === "lewat" || G.s.aturan.lewatSengaja) jalankan(0, "lewat"); else bilang(G.s.ujung ? teksAlasan("punya") : teksGiliran()); }
    else if (a === "petunjuk") petunjuk();
    else if (a === "ronde") { var r = I.lanjut(G.s); if (!r) return; clearInterval(hHitung); G.s = r; simpan(); awalRonde(true); }
    else if (a === "ulang") R.tanya("Tinggalkan permainan ini dan kocok balok baru?", "Kocok baru", "Batal").then(function (ya) { if (ya && G) mainBaru(G.level, G.s.n, G.s.batas); });
    else if (a === "lagi") mainBaru(G.level, G.s.n, G.s.batas);
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari meja ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) { var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return; e.preventDefault(); history.back(); });
  window.addEventListener("popstate", function () { if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });
  window.addEventListener("resize", function () { if (view === "main" && G) tataMeja(); });
  var undangan = ON ? ON.undangan() : "";
  if (location.hash === "#main" || undangan) { try { history.replaceState(null, "", location.pathname + (undangan ? "" : location.search)); } catch (e) {} }
  lobi();
  if (undangan) ON.mulai(undangan);
})();
