/* Juragan Mahakam: tampilan dan alur main. Aturan dan lawan komputer di inti.js (JuraganInti), gambar di gambar.js, rangka di ../game-bersama/rangka.js.
   Tiap langkah menghasilkan daftar kejadian (ev). Layar memutar kejadian itu satu per satu lewat T (keadaan yang sedang terlihat), lalu T disamakan dengan G.s.
   Main online: nama ketikan pemain sudah dibersihkan daring-ramai.js dan hanya dipasang lewat textContent / setAttribute (lihat namaH). */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.JuraganInti, A = window.JuraganGambar, L = I.L, C = I.CONFIG, app = document.getElementById("app"), ikon = A.ikon, el = R.el;
  var KL = window.JuraganKlasikLayar || null, KI = window.JuraganKlasik || null, ruangK = false, nCoba = 0;
  /* Papan: gambar papan pilihan. Sungai = papan asli; tiga lainnya digambar papan2d.js (dimuat hanya kalau dipakai). Tampilan saja, aturan sama. */
  var PAPAN = [{ id: "kotak", nama: "Kotak", tingkat: "Bawaan", butuh: 0, efek: "Papan keliling. Tiap petak bergambar tempatnya, dan rumah berdiri di petak yang sudah dibeli." },
    { id: "sungai", nama: "Sungai", tingkat: "Bawaan", butuh: 0, efek: "Papan pertama. Perahu menyusuri lekuk sungai." },
    { id: "maket", nama: "Maket", tingkat: "Biasa", butuh: 2, efek: "Papan kayu di meja karavan. Lapak dan jembatannya berdiri." },
    { id: "pasar", nama: "Pasar malam", tingkat: "Bagus", butuh: 10, efek: "Rakit lapak di sungai malam hari. Lapak yang buka menyalakan lampunya." },
    { id: "buku", nama: "Buku pop-up", tingkat: "Langka", butuh: 25, efek: "Buku cerita terbuka. Semua lapak terangkat dari halamannya." }];
  var CONTOH_PAPAN = { // gambar kecil 64 x 64 untuk dialog Tampilan, tetap dari kode
    kotak: '<path d="M0 0h64v64H0z" fill="#8E2331"/><path d="M5 5h54v54H5z" fill="#FFF6E0"/><path d="M18 18h28v28H18z" fill="#7DBE62"/><path d="M28 18h9c4 10-7 18 0 28h-9c-6-10 4-18 0-28z" fill="#3FA3C8"/><path d="M5 5h13v13H5zM46 5h13v13H46zM5 46h13v13H5zM46 46h13v13H46z" fill="#BFE6EE"/><path d="M18 14h28v4H18z" fill="#F08A2E"/><path d="M18 46h28v4H18z" fill="#4FA64A"/><path d="M14 18h4v28h-4z" fill="#D8393F"/><path d="M46 18h4v28h-4z" fill="#2E7FBF"/><path d="M5 5h54v54H5zM18 5v54M46 5v54M5 18h54M5 46h54M32 5v13M32 46v13M5 32h13M46 32h13" fill="none" stroke="#2B1A12" stroke-width="1.500"/><path d="M20 47v-9h12v9z" fill="#FFF0CF" stroke="#2B1A12" stroke-width="1.500"/><path d="M17 39l9-9 9 9z" fill="#C1272D" stroke="#2B1A12" stroke-width="1.500" stroke-linejoin="round"/>',
    sungai: '<path d="M0 0h64v64H0z" fill="#2F5E3A"/><path d="M-4 14C20 4 30 26 46 18s22 0 22 0M-4 46c20-12 34 10 50 2s22-2 22-2" fill="none" stroke="#3C2612" stroke-width="13" opacity=".5"/><path d="M-4 14C20 4 30 26 46 18s22 0 22 0M-4 46c20-12 34 10 50 2s22-2 22-2" fill="none" stroke="#2F8FA8" stroke-width="10"/><circle cx="16" cy="12" r="5" fill="#FFFAEC" stroke="#1F2A25" stroke-width="1.500"/><circle cx="44" cy="19" r="5" fill="#F2B544" stroke="#1F2A25" stroke-width="1.500"/><circle cx="30" cy="46" r="5" fill="#FFFAEC" stroke="#1F2A25" stroke-width="1.500"/>',
    maket: '<path d="M0 0h64v64H0z" fill="#B9783E"/><path d="M12 15h46v40H12z" fill="#2A120C" opacity=".4"/><path d="M6 50h46v6H6z" fill="#6A1622"/><path d="M6 8h46v42H6z" fill="#8E2331" stroke="#2B1A12" stroke-width="1.500"/><path d="M10 12h38v34H10z" fill="#EDCD94"/><path d="M17 19h24v20H17z" fill="#8FCB74"/><path d="M27 19c-3 8 5 12 2 20h8c1-8 5-12 1-20z" fill="#37A0C6"/><path d="M10 12h7v7h-7zM41 39h7v7h-7z" fill="#174D38"/><path d="M19 12h6v7h-6z" fill="#EC6A9E"/><path d="M33 39h6v7h-6z" fill="#5DB25A"/><path d="M27 28l4 1.500v-6l-4-1.500z" fill="#3A1F1A" opacity=".35" transform="translate(4 2)"/><path d="M20 23h8v7h-8z" fill="#FFF0CF" stroke="#2B1A12" stroke-width="1"/><path d="M18.500 24l5.500-6 5.500 6z" fill="#C1272D" stroke="#2B1A12" stroke-width="1"/>',
    pasar: '<path d="M0 0h64v64H0z" fill="#0E1848"/><path d="M4 50h14M24 56h18M44 48h14M10 40h10M40 58h12" stroke="#4F68C8" stroke-width="1.500" stroke-linecap="round" opacity=".6"/><circle cx="18" cy="40" r="15" fill="#FFC873" opacity=".28"/><circle cx="46" cy="42" r="15" fill="#FF93BD" opacity=".24"/><path d="M4 30q28-30 56 0" fill="none" stroke="#080B24" stroke-width="5"/><path d="M4 30q28-30 56 0" fill="none" stroke="#F6B73C" stroke-width="2.500"/><path d="M2 30h60v4H2z" fill="#9A8478" stroke="#080B24" stroke-width="1"/><path d="M10 46h16v8H10z" fill="#FFEDC4" stroke="#080B24" stroke-width="1"/><path d="M8 46l3-7h14l3 7z" fill="#FF6A55" stroke="#080B24" stroke-width="1"/><path d="M38 48h16v8H38z" fill="#FFEDC4" stroke="#080B24" stroke-width="1"/><path d="M36 48l3-7h14l3 7z" fill="#5AA2FF" stroke="#080B24" stroke-width="1"/><circle cx="18" cy="17" r="1.800" fill="#FFF3C4"/><circle cx="32" cy="13" r="1.800" fill="#FFF3C4"/><circle cx="46" cy="17" r="1.800" fill="#FFF3C4"/>',
    buku: '<path d="M0 0h64v64H0z" fill="#CE9A5A"/><path d="M3 13h58v42H3z" fill="#7A1F2B"/><path d="M5 14q13-3 27 0v38q-14-3-27 0zM59 14q-13-3-27 0v38q14-3 27 0z" fill="#FBF3DF"/><path d="M28 14h8v38h-8z" fill="#6B4A22" opacity=".18"/><path d="M32 14v38" stroke="#B49A6A" stroke-width=".8"/><path d="M12 40q20-26 40 0z" fill="#3A2416" opacity=".25" transform="matrix(1 0 -.5 .4 22 26)"/><path d="M12 40q20-26 40 0" fill="none" stroke="#FFFDF5" stroke-width="5"/><path d="M12 40q20-26 40 0" fill="none" stroke="#F0A02E" stroke-width="2.500"/><path d="M10 38h44v4H10z" fill="#8A7468" stroke="#FFFDF5" stroke-width="1.500"/><path d="M14 52v-7h10v7z" fill="#FFF0CF" stroke="#FFFDF5" stroke-width="1.500"/><path d="M12 46l4-6h6l4 6z" fill="#C1272D" stroke="#FFFDF5" stroke-width="1.500"/><path d="M52 3v9l-3-2.500-3 2.500V3z" fill="#C1272D"/>' };
  function contohPapan(id) { return '<svg viewBox="0 0 64 64" aria-hidden="true">' + CONTOH_PAPAN[id] + "</svg>"; }
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Papan mengganti gambar papan permainan. Arena mengganti suasana di sekelilingnya. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".jm-bingkai", tipis: true,
    grup: [{ kunci: "jm-papan", awalan: "jm-pp-", sebutan: "Papan", daftar: PAPAN, contoh: contohPapan }, { kunci: "jm-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "jm-efek", daftar: KOS.EFEK } });
  var ID = "juragan-mahakam", JUDUL = "Juragan Mahakam", K_SIMPAN = "jm-simpan", K_REKOR = "jm-rekor", K_TUTOR = "jm-tutor", K_ATUR = "jm-atur", K_NAMA = "jm-nama", K_ISI = "jm-isi";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" }, LAMBANG = ["daun", "teko", "cangkir", "lampion"], NAMA = ["Daun", "Teko", "Cangkir", "Lampion"], KE = ["", "gerobak", "kedai", "kedai besar"];
  var IKON_TEMPAT = { 1: "kebun", 3: "danau", 5: "pulau", 7: "jembatan", 9: "tepian", 11: "tenun", 13: "pagi", 15: "malam", 17: "ketupat", 19: "nelayan", 21: "bakau", 23: "delta" };
  var IKON_KABAR = ["kabut", "gendang", "lampion", "malam", "ombak", "wisata", "arus", "angin", "bocor", "kebun", "ikan", "arisan", "cangkir", "pedagang", "pesut", "palu", "dayung"];
  var KURSI = [[-.3, .3], [.3, .3], [-.3, -.2], [.3, -.2]]; // letak perahu di sekitar tanda perhentian, dalam lebar satu sel
  var G = null, T = null;   // G = { s, level | null (bergantian) }, T = keadaan yang terlihat. Online: G.jauh + aku, n (langkah yang sudah tampil), kirim
  var RM = window.GameRamai, D = null, noRuang = 0, kodeRuang = "", jamJauh = null, kunciLayar = null, judulAsli = document.title; // ruang main online
  var REAKSI = ["Mantap!", "Aduh!", "Ayo!", "Mampir!"];
  var view = "lobi", sibuk = false, sesi = 0, riwayat = [], elPapan, elHenti = [], elPerahu = [], elOrang = [], elEfek, tutupKabar = null, hPetunjuk = 0;
  var P2 = null, papan = "kotak", elDua = null, sidikDua = "", muatP2 = null, tujuDua = {}, baruDua = null; // papan 2D yang sedang tampil (lihat tataPapan)
  // layar sudah ditinggalkan (sesi berganti) = rantai gerak berhenti di sini, tidak menyentuh permainan yang sudah ditutup
  var tunggu = function (ms) { var t = sesi; return new Promise(function (r) { setTimeout(function () { if (t === sesi) r(); }, ms); }); };
  var gerak = function () { return !matchMedia("(prefers-reduced-motion: reduce)").matches && !R.ringan(); };
  var id = function (x) { return document.getElementById(x); };
  var ulangKelas = function (e, k) { if (!e) return; e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };
  var jauh = function () { return !!G && !!G.jauh; };
  var aku = function () { return G.jauh ? G.aku : G.level ? 0 : -1; }; // -1 = bergantian di satu HP
  var manusia = function (p) { return aku() < 0 || p === aku(); }; // digerakkan dari HP ini
  var namaKursi = function (k, i) { return k.komputer ? "Komputer " + (i + 1) : k.nama && k.nama.toLowerCase() !== "kamu" ? k.nama : NAMA[i]; };
  var nama = function (p) { return p < 0 ? "Kas Kampung" : p === aku() ? "Kamu" : G.jauh ? namaKursi(D.lihat().kursi[p] || {}, p) : NAMA[p]; };
  var namaO = function (p) { return p >= 0 && p === aku() ? "kamu" : nama(p); };
  // nama di dalam potongan HTML: online = tempat kosong yang diisi textContent oleh isiNama, supaya isi pesan HP lain tidak pernah jadi HTML
  var namaH = function (p, o) { return !G.jauh || p < 0 ? (o ? namaO : nama)(p) : '<bdi data-nama="' + p + '"' + (o ? " data-o" : "") + "></bdi>"; };
  var isiNama = function (e) { e.querySelectorAll("[data-nama]").forEach(function (x) { x.textContent = (x.dataset.o != null ? namaO : nama)(+x.dataset.nama); }); };
  var tertinggal = function () { return D && jauh() ? D.lihat().langkah.length - G.n : 0; };
  var bisaMain = function () { return !sibuk && manusia(G.s.giliran) && !(jauh() && (G.kirim === G.n || tertinggal() > 0)); };
  var tempat = function (t) { return I.TEMPAT[t].nama; };
  var ikonTempat = function (t) { return IKON_TEMPAT[t] || I.TEMPAT[t].jenis; };
  // giliran komputer dengan tombol Cepat: semua jeda dan gerak dipendekkan
  // angka dasar disetel supaya 6 putaran = sekitar 10 menit (pratinjau/juragan-mahakam/lama.py)
  function laju() { if (jauh()) return (gerak() ? .75 : .5) * (tertinggal() > 0 ? .4 : 1); // HP yang tertinggal menyusul lebih cepat
    return (gerak() ? .75 : .5) * (!G || manusia(G.pelaku) ? 1 : atur().cepat ? .4 : .85); }
  var jeda = function (ms) { return tunggu(ms * laju()); };

  /* ---------- simpan ---------- */
  // Belum pernah memilih versi = Klasik, kecuali permainan Cepat masih tersimpan: tombol Lanjutkan harus langsung terlihat.
  function atur() { var a = R.muat(K_ATUR) || {}; return { lawan: [1, 2, 3].indexOf(a.lawan) >= 0 ? a.lawan : 2, maks: a.maks === 10 ? 10 : 6, cepat: a.cepat === 1 ? 1 : 0, versi: a.versi === "cepat" || (a.versi !== "klasik" && R.muat(K_SIMPAN)) ? "cepat" : "klasik" }; }
  function ubahAtur(k, v) { var a = atur(); a[k] = v; R.simpan(K_ATUR, a); }
  function simpan() { if (G && !G.jauh && !G.s.tamat) { var d = I.keSimpanan(G.s); d.level = G.level; R.simpan(K_SIMPAN, d); } }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN); if (!d || !(d.level === null || Object.prototype.hasOwnProperty.call(LEVEL, d.level))) return null;
    var s = I.dariSimpanan(d); return s && !s.tamat ? { s: s, level: d.level } : null; // diputar ulang dari benih: rusak atau diubah = null
  }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }

  /* ---------- lobi ---------- */
  function pilihan(k, daftar, kini) { return daftar.map(function (x) { return '<button type="button" class="btn ghost sm" data-aksi="atur" data-k="' + k + '" data-v="' + x[0] + '" aria-pressed="' + (x[0] === kini) + '">' + x[1] + "</button>"; }).join(""); }
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; tutupRuang(); G = T = null; tutupKabar = null; tandaiGiliran(false);
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    // dua versi: Klasik 40 petak (klasik.js, bawaan) dan Cepat (berkas ini). Lobi Klasik digambar di sini, isinya dari klasik.js.
    var pilihVersi = !KL ? "" : '<div class="gm-alat jm-pil jm-dua jm-versi" role="group" aria-label="Versi permainan">' + [["klasik", "Klasik<small>40 petak, beli lapak dan tarik sewa</small>"], ["cepat", "Cepat<small>24 petak, sekitar 10 menit</small>"]].map(function (x) { return '<button type="button" class="btn ghost sm" data-aksi="versi" data-v="' + x[0] + '" aria-pressed="' + (x[0] === a.versi) + '"><img src="papan-' + x[0] + '.webp" alt="" width="320" height="360">' + x[1] + "</button>"; }).join("") + "</div>";
    if (KL && a.versi === "klasik") { app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + pilihVersi + KL.lobi() + "</section>"; return; }
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + (d.level ? LEVEL[d.level] + ", lawan " + (d.s.n - 1) : d.s.n + " orang bergantian") + " · putaran " + d.s.putaran + " dari " + d.s.maks + "</span></button></div>";
    var rt = RM && RM.terakhir(ID); // kode dari catatan ruang: 5 huruf atau angka, sudah dirapikan
    if (rt) lanjut += '<div class="gm-pilih"><button type="button" class="btn' + (d ? "" : " gold") + '" data-aksi="balik-ruang" data-kode="' + rt.kode + '"><b>Kembali ke ruang ' + rt.kode + "</b><span>Main online yang terakhir kamu ikuti.</span></button></div>";
    var KET = { mudah: "Lawan sering salah hitung.", sedang: "Lawan rajin berdagang.", sulit: "Lawan menghitung arus dan harga." };
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + pilihVersi + lanjut +
      '<h2 id="jm-a0">Berapa lama?</h2><div class="gm-alat jm-pil jm-dua" role="group" aria-labelledby="jm-a0">' + pilihan("maks", [[6, "6 putaran<small>sekitar 10 menit</small>"], [10, "10 putaran<small>sekitar 18 menit</small>"]], a.maks) + "</div>" +
      '<h2 id="jm-a1">Lawan komputer</h2><div class="gm-alat jm-pil" role="group" aria-labelledby="jm-a1">' + pilihan("lawan", [[1, "1 lawan"], [2, "2 lawan"], [3, "3 lawan"]], a.lawan) + "</div>" +
      '<div class="gm-pilih">' + Object.keys(LEVEL).map(function (k) { var r = rek[k]; return '<button type="button" class="btn" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + "</b><span>" + KET[k] + (r && r.main > 0 ? " Menang " + (+r.menang || 0) + " dari " + (+r.main) + "." : "") + "</span></button>"; }).join("") + "</div>" +
      '<h2>Main online</h2><div class="gm-pilih"><button type="button" class="btn" data-aksi="online"><b>Dari HP masing-masing</b><span>2 sampai 4 orang, boleh beda tempat. Undang teman lewat WhatsApp.</span></button></div>' +
      '<h2 id="jm-a2">Bergantian di satu HP</h2><div class="gm-alat jm-pil" role="group" aria-labelledby="jm-a2">' + [2, 3, 4].map(function (n) { return '<button type="button" class="btn sm" data-aksi="mulai" data-n="' + n + '">' + n + " orang</button>"; }).join("") + "</div>" +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Keping hanya untuk bermain, tidak bisa ditukar apa pun.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mainBaru(level, n, maks) { R.gerbang(ID).then(function (boleh) { if (!boleh) return; G = { s: I.mulai(benihBaru(), n, maks), level: level }; simpan(); bukaMain(); }); }
  function mulai(level, n) {
    var maks = atur().maks;
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mainBaru(level, n, maks); }); else mainBaru(level, n, maks);
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; sibuk = true; G.pelaku = G.s.giliran; T = salin(G.s); tutupKabar = null;
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    riwayat = bacaUlang(G.s);
    var s = G.s, h = "", k, i;
    for (k = 0; k < 4; k++) h += '<button type="button" class="jm-harga jm-k' + k + '" data-kawasan="' + k + '"><b>' + I.KAWASAN[k].nama + '</b><span class="jm-cari"></span></button>';
    var henti = I.TEMPAT.map(function (x, t) { return '<button type="button" class="jm-henti jm-k' + x.kawasan + " jm-" + x.jenis + '" data-t="' + t + '" style="left:' + (A.titik[t][0] / 4).toFixed(2) + "%;top:" + (A.titik[t][1] / 4).toFixed(2) + '%"><span class="jm-tanda">' + ikon(ikonTempat(t)) + "</span></button>"; }).join("");
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="jm-mainan" id="jm-mainan"><section class="card gm-hasil" id="jm-hasil" hidden></section>' +
      '<div class="jm-bingkai" id="jm-bingkai"><div class="jm-daftarharga" role="group" aria-label="Barang yang dicari tiap kawasan">' + h + "</div>" +
      '<div class="jm-papan" id="jm-papan">' + A.papan() + '<div class="jm-lapis2d" id="jm-dua" aria-hidden="true"></div><div class="jm-riak" aria-hidden="true">' + [1, 5, 8, 12, 15, 19, 21].map(function (i, j) { var p = A.letak(i, .5); return '<i style="left:' + p[0] / 4 + "%;top:" + p[1] / 4 + "%;--j:" + j + '"></i>'; }).join("") + "</div>" +
      [0, 1, 2, 3].map(function (k) { return '<div class="jm-lampion" data-lampion="' + k + '" aria-hidden="true">' + A.lampionKawasan(k) + "</div>"; }).join("") + henti +
      s.pemain.map(function (_, p) { return '<div class="jm-perahu jm-p' + p + '" aria-hidden="true"><i class="jm-ombak"></i><span>' + A.perahu(LAMBANG[p]) + "</span></div>"; }).join("") +
      '<div class="jm-efek" id="jm-efek" aria-hidden="true"></div><p class="jm-seru" id="jm-seru" aria-hidden="true"></p></div></div>' +
      '<div class="jm-sisi" id="jm-sisi">' + (jauh() ? '<p class="jm-berita" id="jm-berita" role="status" hidden></p>' : "") + '<div class="jm-orang jm-n' + s.n + '">' + s.pemain.map(function (_, p) { return '<button type="button" class="jm-kursi jm-p' + p + '" data-p="' + p + '"><span class="jm-siapa">' + ikon(LAMBANG[p]) + "<b>" + namaH(p) + '</b></span>' + (jauh() ? '<span class="jm-sg"></span>' : "") + '<span class="jm-keping">' + ikon("keping") + '<b></b></span><span class="jm-palka"></span></button>'; }).join("") + "</div>" +
      '<section class="jm-panel" id="jm-panel" tabindex="-1" aria-label="Giliran"></section><ol class="jm-riwayat" id="jm-riwayat" aria-label="Tiga kejadian terakhir"></ol>' +
      (jauh() ? '<div class="jm-reaksi" id="jm-reaksi" role="group" aria-label="Kirim reaksi">' + REAKSI.map(function (t, k) { return '<button type="button" class="btn ghost sm" data-aksi="reaksi" data-n="' + k + '">' + t + "</button>"; }).join("") + "</div>" : "") +
      '<div class="gm-alat jm-alat' + (jauh() ? " jm-tiga" : "") + '"><button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' + (G.level ? '<button type="button" class="btn ghost sm" data-aksi="cepat" aria-pressed="' + !!atur().cepat + '">Cepat</button>' : "") +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button><button type="button" class="btn ghost sm" ' + (jauh() ? 'data-aksi="keluar">Keluar' : 'data-aksi="ulang">Mulai ulang') + "</button></div></div></div>"; isiNama(app);
    elPapan = id("jm-papan"); elEfek = id("jm-efek"); elHenti = [].slice.call(app.querySelectorAll(".jm-henti")); elPerahu = [].slice.call(app.querySelectorAll(".jm-perahu")); elOrang = [].slice.call(app.querySelectorAll(".jm-kursi"));
    elDua = id("jm-dua"); tataPapan(true);
    R.catat(ID); segar(); R.paskan(function () { if (id("jm-mainan")) id("jm-mainan").scrollIntoView({ block: "start" }); });
    if (jauh()) segarJauh();
    if (!s.langkah.length) { seru(nama(s.giliran) + (s.giliran === aku() ? " jalan duluan!" : " duluan!")); }
    var tanda = sesi; tunggu(s.langkah.length ? 0 : 900).then(function () { if (tanda === sesi) proses(); });
  }
  function salin(s) { return JSON.parse(JSON.stringify({ pemain: s.pemain, lapak: s.lapak, cari: s.cari, efek: s.efek, putaran: s.putaran })); }
  // tiga kejadian terakhir sesudah halaman dibuka lagi: putar ulang langkahnya
  function bacaUlang(s) {
    var x = I.mulai(s.benih, s.n, s.maks), a = [];
    s.langkah.forEach(function (l) { var h = I.jalankan(x, l); x = h.s; h.ev.forEach(function (e) { var t = teksEv(e); if (t) a.push([e.p, t]); }); }); return a.slice(-3);
  }
  function terlihat() { return Object.assign({}, G.s, T); } // keadaan yang bisa ditanyakan ke inti (jajan, ramai) sesuai yang tampak di layar
  /* ---------- papan pilihan: sungai (asli) atau salah satu papan 2D. Hanya gambar dan letak di layar yang berganti. ---------- */
  function papanPilihan() { var b = document.body.classList; return PAPAN.filter(function (a) { return b.contains("jm-pp-" + a.id); }).map(function (a) { return a.id; })[0] || "kotak"; }
  // papan yang gambarnya ada di papan2d.js
  function berkas2D(id) { return id === "maket" || id === "pasar" || id === "buku"; }
  function dua() { return papan !== "sungai"; }
  function titik(t) { return dua() ? P2.tengah(t) : A.titik[t]; } // pusat efek di satu perhentian
  function pijak(t) { return dua() ? P2.jalan(t) : A.titik[t]; }  // tempat perahu atau bidak singgah
  function kaki(p) { // letak perahu atau bidak p, satuan papan 400
    if (dua()) return P2.tempatBidak(T.pemain.map(function (m) { return m.pos; }), p);
    var t = A.titik[T.pemain[p].pos], k = KURSI[p]; return [t[0] + k[0] * 74, t[1] + k[1] * 52];
  }
  function muatPapan2D() {
    if (muatP2) return; var j = document.createElement("script"); muatP2 = j; j.src = "papan2d.js?v=2";
    j.onload = function () { if (view === "main" && G && elPapan && elPapan.isConnected) { tataPapan(true); segar(); } };
    j.onerror = function () { j.remove(); muatP2 = null; }; // sinyal putus: tetap papan sungai, dicoba lagi saat papan dibuka berikutnya
    document.head.append(j);
  }
  // Memasang papan yang berlaku ke layar main. Berkas papan 2D belum sampai = sungai dulu, berganti sendiri begitu sampai.
  function tataPapan(awal) {
    var mau = papanPilihan(); if (berkas2D(mau) && !window.JuraganPapan2D) { muatPapan2D(); mau = "kotak"; }
    if (mau === "kotak" && !window.JuraganPapanKotak) mau = "sungai";
    P2 = mau === "kotak" ? window.JuraganPapanKotak : window.JuraganPapan2D || null; papan = mau; if (mau === "kotak") P2.ukur(elPapan.clientWidth);
    elPapan.style.aspectRatio = mau === "kotak" ? "400 / " + P2.tinggi().toFixed(2) : ""; sidikDua = ""; elDua.textContent = ""; elDua.dataset.awal = awal ? "1" : "";
    PAPAN.forEach(function (a) { elPapan.classList.toggle("jm-2d-" + a.id, a.id === papan && dua()); }); elPapan.classList.toggle("jm-2d", dua());
    elHenti.forEach(function (e, t) {
      var k = dua() ? P2.kotak(t) : null, g = e.style; [0, 1, 2, 3].forEach(function (i) { e.classList.toggle("jm-s" + i, !!k && P2.sisi(t) === i); }); e.classList.toggle("jm-sudut", !!k && t % 6 === 0);
      g.left = (k ? k[0] : A.titik[t][0] / 4).toFixed(2) + "%"; g.top = (k ? k[1] : A.titik[t][1] / 4).toFixed(2) + "%"; g.width = k ? k[2].toFixed(2) + "%" : ""; g.height = k ? k[3].toFixed(2) + "%" : "";
    });
    elPerahu.forEach(function (e, p) { e.lastChild.classList.remove("jm-kiri"); e.lastChild.innerHTML = dua() ? P2.bidak(papan, p) : A.perahu(LAMBANG[p]); });
  }
  function gambarDua(v) { // digambar ulang hanya kalau yang terlihat di papan berubah (lapak, kabar yang menutup kawasan, kawasan ramai, dadu)
    var sd = JSON.stringify([v.lapak, v.efek, G.s.dadu, [0, 1, 2, 3].map(function (k) { return I.ramai(v, k); }), papan === "kotak" ? [tujuDua, baruDua, v.putaran] : 0]); if (sd === sidikDua) return;
    sidikDua = sd; elDua.innerHTML = P2.gambar(papan, v, { dadu: G.s.dadu, awal: !!elDua.dataset.awal && gerak(), tuju: tujuDua, baru: baruDua, nama: nama }); elDua.dataset.awal = "";
    elDua.querySelectorAll("text[data-muat]").forEach(function (t) { var m = +t.getAttribute("data-muat"); if (t.getComputedTextLength() > m) { t.setAttribute("textLength", m); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); } });
  }
  function taruhPerahu(p) { var c = kaki(p), u = elPapan.clientWidth / 400; elPerahu[p].style.transform = "translate(" + (c[0] * u).toFixed(1) + "px," + (c[1] * u).toFixed(1) + "px)"; }
  function segarPapan() {
    var v = terlihat();
    elHenti.forEach(function (e, t) {
      var l = T.lapak[t], sidik = l ? l.p + "-" + l.t + "-" + l.g : "", x = I.TEMPAT[t]; e.classList.toggle("jm-tutup", x.jenis === "usaha" && v.efek.some(function (f) { return f.jenis === "tutup" && f.kawasan === x.kawasan; }));
      if (e.dataset.sidik !== sidik) {
        e.dataset.sidik = sidik; var b = e.querySelector(".jm-lapak"); if (b) b.remove();
        if (l) { b = el("span", "jm-lapak jm-p" + l.p + (l.g ? " jm-gadai" : "")); b.innerHTML = A.lapak(l.t, LAMBANG[l.p]); e.append(b); }
      }
      e.setAttribute("aria-label", x.nama + ", " + I.KAWASAN[x.kawasan].nama + ". " + (x.jenis === "usaha" ? l ? KE[l.t] + " milik " + namaO(l.p) + (l.g ? ", sedang digadaikan" : ", jajan " + I.jajan(v, t)) : "Masih kosong, buka lapak " + I.harga(t, 1) + " keping" : x.jenis === "dermaga" ? "Jual " + I.MUATAN[I.KAWASAN[x.kawasan].hasil] : "Ambil satu kabar"));
    });
    [0, 1, 2, 3].forEach(function (k) {
      var r = I.ramai(v, k), c = v.cari[k], e = app.querySelector('[data-kawasan="' + k + '"]'), h = I.hargaJual(v, k, c.barang), isi = ikon(c.barang > -1 ? I.MUATAN[c.barang] : "teh") + "<b>" + h + "</b>";
      app.querySelector('[data-lampion="' + k + '"]').classList.toggle("jm-nyala", !!r); e.classList.toggle("jm-ramai", !!r); e.dataset.pemilik = r ? r - 1 : "";
      var q = e.querySelector(".jm-cari"); if (q.innerHTML !== isi) q.innerHTML = isi;
      e.setAttribute("aria-label", I.KAWASAN[k].nama + " mencari " + I.MUATAN[c.barang] + ", harga " + h + (r ? ". Kawasan ramai milik " + namaO(r - 1) : "") + ". Buka keterangan");
    });
    if (dua()) gambarDua(v);
  }
  function segarOrang() {
    T.pemain.forEach(function (p, i) {
      var e = elOrang[i], b = e.querySelector(".jm-keping b"), pal = e.querySelector(".jm-palka"), isi = "", j = 0; b.textContent = p.keping;
      p.muatan.forEach(function (n, m) { for (; n > 0; n--, j++) isi += '<i class="jm-ada">' + ikon(I.MUATAN[m]) + "</i>"; }); for (; j < C.palka; j++) isi += "<i></i>";
      if (pal.dataset.isi !== p.muatan.join()) { pal.dataset.isi = p.muatan.join(); pal.innerHTML = isi; }
      var aktif = !G.s.tamat && G.pelaku === i; e.classList.toggle("jm-aktif", aktif); elPerahu[i].classList.toggle("jm-aktif", aktif); if (aktif) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current");
      e.setAttribute("aria-label", nama(i) + ", " + p.keping + " keping, muatan " + (I.isiPalka(p) || "kosong") + (p.utang ? ", utang " + p.utang : "") + (jauh() && G.hadir[i] ? ", " + SINYAL[G.hadir[i]].toLowerCase() : "") + ". Lihat kekayaan");
    });
  }
  function segarRiwayat() { var o = id("jm-riwayat"); o.innerHTML = ""; if (!riwayat.length) o.append(el("li", "", "Perahu siap berangkat.")); riwayat.slice().reverse().forEach(function (r) { var li = el("li"); if (r[0] != null && r[0] >= 0) li.innerHTML = '<span class="jm-cap jm-p' + r[0] + '">' + ikon(LAMBANG[r[0]]) + "</span>"; li.append(el("span", "", r[1])); o.append(li); }); }
  function segar() { segarPapan(); segarOrang(); segarRiwayat(); elPapan.style.setProperty("--u", (elPapan.clientWidth / 400).toFixed(4)); elPerahu.forEach(function (_, p) { taruhPerahu(p); }); }
  function catatRiwayat(p, t) { if (!t) return; riwayat.push([p, t]); riwayat = riwayat.slice(-3); segarRiwayat(); }

  /* ---------- kata ---------- */
  function teksEv(e) {
    var n = nama(e.p), t = e.t != null ? tempat(e.t) : "";
    switch (e.jenis) {
      case "buka": return n + " membuka gerobak di " + t + ".";
      case "naik": return "Lapak " + namaO(e.p) + " di " + t + " jadi " + KE[e.tingkat] + ".";
      case "bayar": return e.ke < 0 ? n + " membayar " + e.jml + " ke Kas Kampung." : n + " jajan " + e.jml + " di lapak " + namaO(e.ke) + ".";
      case "gratis": return n + " mampir gratis di " + t + ".";
      case "ambil": return n + " mengambil alih " + t + " dari " + namaO(e.ke) + ", bayar " + e.jml + ".";
      case "jual": return n + " menjual " + e.jml + " " + I.MUATAN[e.barang] + ", dapat " + e.dapat + ".";
      case "beli": return n + " membeli " + e.jml + " " + I.MUATAN[e.barang] + ".";
      case "kabar": return "Kabar untuk " + namaO(e.p) + ": " + I.KABAR[e.no].judul + ".";
      case "utang": return n + " berutang " + C.utang + " ke Kas Kampung.";
      case "gadai": return n + " menggadaikan " + t + ", dapat " + e.dapat + ".";
      case "tebus": return n + " menebus " + t + ". Lapaknya buka lagi.";
      case "ikhlas": return "Keping " + namaO(e.p) + " habis. Sisanya diikhlaskan.";
      case "ramai": return I.KAWASAN[e.kawasan].nama + " jadi kawasan ramai milik " + namaO(e.p) + "!";
      case "belum-cukup": return "Keping " + namaO(e.p) + " belum cukup untuk " + t + ".";
      case "hari-pasar": return "Hari Pasar! Semua dapat " + e.upah + " keping, harga berganti.";
      default: return "";
    }
  }

  /* ---------- panel giliran: selalu menyebut apa yang harus dilakukan ---------- */
  function tombol(o) { return '<button type="button" class="btn ' + (o.gold ? "gold" : "ghost") + " " + (o.kelas || "") + '" data-l="' + o.l + '">' + (o.gambar || "") + "<b>" + o.t + "</b>" + (o.k ? "<span>" + o.k + "</span>" : "") + "</button>"; }
  function hargaT(n) { return '<em class="jm-n">' + ikon("keping") + n + "</em>"; }
  // akibat singgah di t, singkat, untuk tombol pilihan arus
  function akibat(t) {
    var s = G.s, i = s.giliran, p = s.pemain[i], x = I.TEMPAT[t], l = s.lapak[t], k = x.kawasan, c = s.cari[k];
    if (x.jenis === "kabar") return "Buka satu kabar";
    if (x.jenis === "dermaga") return p.muatan[c.barang] ? "Jual " + I.MUATAN[c.barang] + " +" + p.muatan[c.barang] * I.hargaJual(s, k, c.barang) : "Beli " + I.MUATAN[I.KAWASAN[k].hasil];
    if (!l) return "Buka lapak " + I.harga(t, 1);
    if (l.p !== i) { var j = I.jajan(s, t); return j ? "Bayar " + j + " ke " + namaH(l.p, 1) : "Mampir gratis"; }
    return l.g ? "Tebus " + I.tebusan(s, t) : l.t < 3 ? "Naikkan " + I.harga(t, l.t + 1) : "Lapakmu, aman";
  }
  function isiPanel() {
    var s = G.s, i = s.giliran, p = s.pemain[i], t = p.pos, x = I.TEMPAT[t], l = s.lapak[t], sah = s.fase === "lempar" ? [] : I.sah(s), k = x.kawasan, b = [], teks, kelas = "";
    if (s.fase === "lempar") return { teks: p.kabut ? "Kabut turun. Lempar dadu, nanti hanya dadu kecil yang bisa dipakai." : "Lempar dua dadu, lalu pilih arusmu.", isi: tombol({ l: 0, t: "Lempar dadu", gold: true, gambar: A.dadu(3) + A.dadu(5) }), kelas: "jm-satu" };
    if (s.fase === "pilih") {
      sah.forEach(function (a) { var d = a === L.DADU_A ? [s.dadu[0]] : a === L.DADU_B ? [s.dadu[1]] : s.dadu, n = d.length > 1 ? d[0] + d[1] : d[0], ke = (t + n) % 24; b.push(tombol({ l: a, gambar: '<span class="jm-pasang">' + d.map(A.dadu).join("") + "</span>", t: tempat(ke), k: akibat(ke), kelas: "jm-arus jm-k" + I.TEMPAT[ke].kawasan })); });
      return { teks: p.kabut ? "Kabut: hanya dadu kecil yang bisa dipakai." : "Pilih arusmu: satu dadu atau dua.", isi: b.join(""), kelas: "jm-kolom" };
    }
    if (s.fase === "usaha") {
      if (!l) { teks = tempat(t) + " masih kosong. Tamu jajan " + I.jajan(s, t, 1) + " tiap mampir, setoran " + C.setoran + " tiap Hari Pasar."; b.push(tombol({ l: L.BUKA, t: "Buka gerobak " + hargaT(I.harga(t, 1)), k: "Sisa kepingmu " + (p.keping - I.harga(t, 1)), gold: true })); }
      else if (l.g) { teks = tempat(t) + " masih kamu gadaikan. Tebus supaya buka lagi."; b.push(tombol({ l: L.TEBUS, t: "Tebus " + hargaT(I.tebusan(s, t)), k: "Sisa kepingmu " + (p.keping - I.tebusan(s, t)), gold: true })); }
      else { var v = JSON.parse(JSON.stringify(s)); v.lapak[t].t++; teks = "Lapakmu di " + tempat(t) + ". Jadi " + KE[l.t + 1] + ", jajan naik dari " + I.jajan(s, t) + " ke " + I.jajan(v, t) + (l.t === 1 ? " dan tidak bisa diambil alih." : "."); b.push(tombol({ l: L.NAIK, t: "Jadi " + KE[l.t + 1] + " " + hargaT(I.harga(t, l.t + 1)), k: "Sisa kepingmu " + (p.keping - I.harga(t, l.t + 1)), gold: true })); }
      b.push(tombol({ l: L.LEWAT, t: "Lewat", k: "Simpan keping" })); kelas = "jm-lebar";
    } else if (s.fase === "tawar") {
      teks = "Gerobak " + namaH(l.p, 1) + " ini boleh kamu ambil alih. Uangnya untuk " + namaH(l.p, 1) + "."; kelas = "jm-lebar";
      b.push(tombol({ l: L.AMBIL, t: "Ambil alih " + hargaT(I.hargaAmbil(t)), k: "Sisa kepingmu " + (p.keping - I.hargaAmbil(t)), gold: true }), tombol({ l: L.LEWAT, t: "Lewat", k: "Simpan keping" }));
    } else if (s.fase === "kurang") {
      teks = "Kamu perlu " + s.tagih.jml + " keping, baru punya " + p.keping + ". Pilih cara menutupnya."; kelas = "jm-banyak";
      sah.slice().reverse().forEach(function (a) { if (a === L.UTANG) b.push(tombol({ l: a, t: "Utang " + hargaT(C.utang), k: "Dicicil " + C.cicil + " tiap Hari Pasar, total " + C.utangBalik, gold: true })); else b.push(tombol({ l: a, t: "Gadai " + tempat(a - L.GADAI), k: "Dapat " + I.uangGadai(s, a - L.GADAI) + ", lapaknya libur dulu" })); });
    } else {
      var hs = I.KAWASAN[k].hasil, c = s.cari[k], beli = sah.filter(function (a) { return a > L.BELI && a < L.JUAL; }), laku = [1, 2, 3, 0].map(function (z) { return (k + z) % 4; }).filter(function (z) { return s.cari[z].barang === hs; })[0];
      sah.forEach(function (a) { if (a < L.JUAL) return; var m = a - L.JUAL, j = p.muatan[m]; b.push(tombol({ l: a, gambar: ikon(I.MUATAN[m], "jm-brg"), t: "Jual " + j + " " + I.MUATAN[m] + " " + hargaT("+" + j * I.hargaJual(s, k, m)), k: c.barang === m ? "Sedang dicari di sini" : "Harga biasa, " + C.biasa + " per muatan", gold: c.barang === m, kelas: "jm-jual" })); });
      if (beli.length) b.push('<span class="jm-beli">' + beli.map(function (a) { var j = a - L.BELI; return tombol({ l: a, t: "Beli " + j, k: hargaT(j * C.beli) }); }).join("") + tombol({ l: L.LEWAT, t: "Selesai" }) + "</span>");
      teks = beli.length ? I.KAWASAN[k].nama + " menjual " + I.MUATAN[hs] + ", " + C.beli + " per muatan. " + I.KAWASAN[laku].nama + " sedang mencarinya, harga " + s.cari[laku].harga + "." : I.isiPalka(p) >= C.palka ? "Perahumu penuh." : "Kepingmu belum cukup untuk membeli " + I.MUATAN[hs] + ".";
      if (!beli.length) b.push(tombol({ l: L.LEWAT, t: "Selesai", kelas: "jm-selesai" })); kelas = "jm-banyak";
    }
    return { teks: teks, isi: b.join(""), kelas: kelas };
  }
  function panel(diam, pilihan) {
    var e = id("jm-panel"), i = G.s.giliran, o = diam ? { teks: diam, isi: "", kelas: "" } : isiPanel(), sisa = G.s.per - Math.floor(G.s.urut % (G.s.n * G.s.per) / G.s.n) - 1;
    e.className = "jm-panel jm-p" + i;
    // isi tombol seluruhnya dari kode (nama tempat, angka dari inti), tidak ada teks dari simpanan
    if (pilihan != null) o.teks = namaH(i) + " memilih arus.";
    e.innerHTML = '<header><b>' + (i === aku() ? "Giliranmu" : "Giliran " + namaH(i)) + "</b>" + (jauh() ? '<em class="jm-jam" aria-hidden="true"></em>' : "") + "<span>Putaran " + G.s.putaran + "/" + G.s.maks + "<i>" + (sisa ? ", Hari Pasar " + sisa + " giliran lagi" : ", sebentar lagi " + (G.s.putaran === G.s.maks ? "selesai" : "Hari Pasar")) + '</i></span></header><p class="jm-teks">' + o.teks + '</p><div class="jm-aksi ' + o.kelas + '">' + o.isi + "</div>"; isiNama(e); tandaiGiliran(jauh() && !diam && pilihan == null); if (jauh()) hitungMundur();
    e.classList.toggle("jm-diam", !!diam || pilihan != null);
    if (pilihan != null) { e.querySelectorAll("[data-l]").forEach(function (b) { b.disabled = true; b.classList.toggle("jm-dipilih", +b.dataset.l === pilihan); }); }
    app.querySelector('[data-aksi="petunjuk"]').disabled = !!diam || pilihan != null || G.s.fase === "lempar";
    if (!diam && pilihan == null && document.activeElement === document.body) e.focus({ preventScroll: true }); // pemakai papan ketik tetap di panel
    tandaiTujuan(!diam && G.s.fase === "pilih");
  }
  function tandaiTujuan(ya) {
    elHenti.forEach(function (e) { e.classList.remove("jm-tuju"); var b = e.querySelector(".jm-angka"); if (b) b.remove(); }); tujuDua = {}; if (!ya) { if (papan === "kotak") gambarDua(terlihat()); return; }
    var s = G.s, t = s.pemain[s.giliran].pos; I.sah(s).forEach(function (a) { var n = a === L.DADU_A ? s.dadu[0] : a === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1], e = elHenti[(t + n) % 24]; e.classList.add("jm-tuju"); e.append(el("span", "jm-angka", String(n))); tujuDua[(t + n) % 24] = n; });
    if (papan === "kotak") gambarDua(terlihat());
  }

  /* ---------- efek: elemen sekali pakai, hanya transform dan opacity ---------- */
  function seru(teks, besar) { var e = id("jm-seru"); e.textContent = teks; e.className = "jm-seru" + (besar ? " jm-besar" : ""); ulangKelas(e, "jm-muncul"); }
  function sekali(kelas, x, y, v, tunda, isi) {
    if (!gerak()) return; var e = el("i", kelas); if (isi) e.innerHTML = isi; e.style.left = x / 4 + "%"; e.style.top = y / (papan === "kotak" ? P2.tinggi() : 400) * 100 + "%"; e.style.animationDelay = (tunda || 0) + "ms";
    Object.keys(v || {}).forEach(function (k) { e.style.setProperty("--" + k, v[k]); }); e.addEventListener("animationend", function (z) { if (z.target === e) e.remove(); }); elEfek.append(e);
  }
  function percikan(t, n, kelas) { var p = titik(t), i; for (i = 0; i < n; i++) { var u = i / n * 6.283 + .3, r = 26 + i * 17 % 22; sekali("jm-percik " + (kelas || ""), p[0], p[1], { dx: (Math.cos(u) * r).toFixed(0) + "px", dy: (Math.sin(u) * r - 8).toFixed(0) + "px" }, i * 12); } }
  // keping terbang melengkung dari satu elemen ke elemen lain (melewati papan dan panel)
  function terbang(dari, ke, n) {
    if (!gerak() || !dari || !ke) return; var a = dari.getBoundingClientRect(), b = ke.getBoundingClientRect(), i, w = laju();
    for (i = 0; i < n; i++) (function (i) {
      var e = el("i", "jm-koin"); e.setAttribute("aria-hidden", "true"); e.innerHTML = ikon("keping"); document.body.append(e);
      var x = a.left + a.width / 2 - 12, y = a.top + a.height / 2 - 12, dx = b.left + b.width / 2 - 12, dy = b.top + b.height / 2 - 12, mx = (x + dx) / 2 + (i % 3 - 1) * 34, my = Math.min(y, dy) - 40 - i * 13 % 40;
      var an = e.animate([{ transform: "translate(" + x + "px," + y + "px) scale(.5)", opacity: 0 }, { opacity: 1, offset: .15 }, { transform: "translate(" + mx + "px," + my + "px) scale(1.25) rotate(180deg)", opacity: 1, offset: .5 }, { opacity: 1, offset: .9 }, { transform: "translate(" + dx + "px," + dy + "px) scale(.6) rotate(360deg)", opacity: 0 }], { duration: 760 * w, delay: i * 70 * w, easing: "cubic-bezier(.4,0,.4,1)", fill: "both" });
      an.onfinish = an.oncancel = function () { e.remove(); }; setTimeout(R.Bunyi.taruh, (i * 70 + 500) * w, i);
    })(i);
  }
  function geser(p, d) { // keping pemain p berubah d, angkanya melompat
    if (!d) return; T.pemain[p].keping += d; var e = elOrang[p]; segarOrang(); ulangKelas(e, d > 0 ? "jm-dapat" : "jm-keluar");
    if (gerak()) { var u = el("span", "jm-ubah " + (d > 0 ? "jm-plus" : "jm-min"), (d > 0 ? "+" : "") + d); u.setAttribute("aria-hidden", "true"); u.addEventListener("animationend", function () { u.remove(); }); e.append(u); }
  }
  function gulirDadu(d) {
    R.Bunyi.dadu(gerak() ? 900 * laju() : 0); if (!gerak()) return tunggu(150);
    var w = laju(), k = el("div", "jm-gulir"); k.innerHTML = "<span>" + A.dadu(d[0] % 6 + 1) + "</span><span>" + A.dadu(d[1] % 6 + 1) + "</span>"; k.style.setProperty("--w", w); elEfek.append(k);
    [.25, .5, .72].forEach(function (f, i) { setTimeout(function () { [].forEach.call(k.children, function (x, j) { x.innerHTML = A.dadu(i === 2 ? d[j] : 1 + (d[j] + i * 2 + j + 1) % 6); }); }, 900 * f * w); });
    return tunggu(1350 * w).then(function () { k.classList.add("jm-hilang"); setTimeout(function () { k.remove(); }, 260); });
  }
  // perahu berlayar mengikuti lekuk sungai, riak di tiap perhentian yang dilewati
  function berlayar(p, dari, n) {
    var e = elPerahu[p], u = elPapan.clientWidth / 400, k = KURSI[p], w = laju(), D = (n > 6 ? 230 : 290) * n * w, a = [], i, j, mula = kaki(p), m0 = pijak(dari);
    T.pemain[p].pos = (dari + n) % 24; if (!gerak()) { elPerahu.forEach(function (_, q) { taruhPerahu(q); }); return tunggu(120); }
    var arah = 1, badan = e.lastChild, akhir = kaki(p), m1 = pijak(T.pemain[p].pos);
    // papan 2D: bidak melompat petak demi petak di jalan dalam; berangkat dari tempatnya berdiri dan mendarat di tempat barunya
    function lompat(i, t) { var x = pijak((dari + i) % 24), y = pijak((dari + i + 1) % 24); return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t - Math.sin(t * Math.PI) * 9]; }
    for (i = 0; i < n; i++) for (j = i ? 1 : 0; j <= 6; j++) {
      var c = dua() ? lompat(i, j / 6) : A.letak((dari + i) % 24, j / 6), f = (i + j / 6) / n, g = f < .12 ? 1 - f / .12 : f > .88 ? (f - .88) / .12 : 0; // dari kursi ke tengah sungai, lalu ke kursi lagi
      var z = !dua() ? [k[0] * 74, k[1] * 52] : f < .5 ? [mula[0] - m0[0], mula[1] - m0[1]] : [akhir[0] - m1[0], akhir[1] - m1[1]];
      a.push({ transform: "translate(" + ((c[0] + z[0] * g) * u).toFixed(1) + "px," + ((c[1] + z[1] * g) * u).toFixed(1) + "px)", offset: f });
    }
    for (i = 0; i < n; i++) (function (i) {
      var x0 = pijak((dari + i) % 24)[0], x1 = pijak((dari + i + 1) % 24)[0], ar = Math.abs(x1 - x0) < 30 ? arah : x1 > x0 ? 1 : -1; arah = ar;
      setTimeout(function () { badan.classList.toggle("jm-kiri", ar < 0); }, D * i / n);
      setTimeout(function () { var q = pijak((dari + i + 1) % 24); sekali("jm-riakan", q[0], q[1], {}); R.Bunyi.taruh(i); }, D * (i + .85) / n);
    })(i);
    e.classList.add("jm-berlayar"); var an = e.animate(a, { duration: D, easing: "cubic-bezier(.35,.05,.4,1)" }); elPerahu.forEach(function (_, q) { taruhPerahu(q); });
    return tunggu(D).then(function () { an.cancel(); e.classList.remove("jm-berlayar"); var q = dua() ? akhir : m1; sekali("jm-riakan jm-luas", q[0], q[1], {}); });
  }
  function bangun(t, tunda, tebus) { // palu mengetuk tiga kali, lalu lapak meloncat berdiri
    var p = titik(t); sekali("jm-palu", p[0], p[1], {}, 0, ikon("palu")); [120, 330, 540].forEach(function (ms, i) { setTimeout(function () { R.Bunyi.taruh(i * 2); percikan(t, 5); }, ms * laju()); });
    return jeda(tunda || 640).then(function () { segarPapan(); var b = elHenti[t].querySelector(".jm-lapak"), d = dua() && gerak() && elDua.querySelector('.jd-benda[data-t="' + t + '"]'); ulangKelas(b, "jm-berdiri"); if (d) d.classList.add("jd-berdiri"); percikan(t, 12, "jm-emas"); R.Bunyi.bagus();
      if (papan !== "kotak" || tebus) return;
      // papan kotak: rumah besar melompat berdiri di kartu tengah
      var tanda = sesi; baruDua = t; gambarDua(terlihat());
      return jeda(1500).then(function () { if (tanda !== sesi) return; baruDua = null; if (papan === "kotak") gambarDua(terlihat()); });
    });
  }
  function kartuKabar(e) {
    var K = I.KABAR[e.no], k = el("div", "jm-kabar"), d = el("div", "jm-kabar-dalam"), depan = el("div", "jm-kabar-depan"), blk = el("div", "jm-kabar-balik"), tb = null; blk.innerHTML = ikon("kabar");
    depan.innerHTML = '<span class="jm-kabar-gambar">' + ikon(IKON_KABAR[e.no]) + "</span>"; if (!manusia(e.p)) { depan.append(el("small", "jm-kabar-siapa", "Kabar untuk " + nama(e.p))); K = A.kabarLawan(K, nama(e.p)); }
    depan.append(el("b", "", K.judul), el("p", "", K.teks));
    var milikku = manusia(e.p); if (milikku) { tb = el("button", "btn sm gold", "Lanjut"); tb.type = "button"; depan.append(tb); }
    d.append(blk, depan); k.append(d); k.setAttribute("role", "group"); k.setAttribute("aria-label", "Kabar Sungai: " + K.judul); elPapan.append(k); R.Bunyi.bagus(); if (tb) tb.focus({ preventScroll: true });
    return new Promise(function (selesai) {
      var sudah = false; tutupKabar = function () { if (sudah) return; sudah = true; tutupKabar = null; k.classList.add("jm-hilang"); setTimeout(function () { k.remove(); }, 240); selesai(); };
      if (tb) tb.onclick = tutupKabar;
      if (!tb || jauh()) tunggu(jauh() ? (milikku ? 6000 : tertinggal() ? 900 : 2600) : atur().cepat ? 1100 : 2600).then(function () { if (!sudah) tutupKabar(); });
    });
  }

  /* ---------- memutar kejadian ---------- */
  var tengah = function (t) { return elHenti[t]; };
  function mainkan(e) {
    var p = e.p, x, tk = teksEv(e); if (tk && e.jenis !== "ramai") { catatRiwayat(p, tk); R.umumkan(tk); }
    switch (e.jenis) {
      case "dadu": return gulirDadu(e.dadu);
      case "jalan": if (e.sebab !== "dadu") seru(e.sebab === "arus" ? "Hanyut!" : "Layar terkembang!"); return berlayar(p, e.dari, e.langkah).then(function () { return jeda(160); });
      case "buka": T.lapak[e.t] = { p: p, t: 1, g: false }; geser(p, -I.harga(e.t, 1)); terbang(elOrang[p], tengah(e.t), 4); if (papan !== "kotak") seru("Lapak baru!"); return bangun(e.t).then(function () { return jeda(700); });
      case "naik": T.lapak[e.t] = { p: p, t: e.tingkat, g: false }; if (!e.gratis) { geser(p, -I.harga(e.t, e.tingkat)); terbang(elOrang[p], tengah(e.t), 5); } if (papan !== "kotak") seru(e.tingkat === 3 ? "Kedai besar!" : "Jadi kedai!", e.tingkat === 3); return bangun(e.t).then(function () { return jeda(700); });
      case "tebus": geser(p, -I.tebusan(G.s, e.t)); T.lapak[e.t] = { p: p, t: T.lapak[e.t].t, g: false }; return bangun(e.t, 0, true).then(function () { return jeda(500); });
      case "gadai": geser(p, e.dapat); T.lapak[e.t].g = true; terbang(tengah(e.t), elOrang[p], 4); segarPapan(); return jeda(700);
      case "utang": geser(p, C.utang); T.pemain[p].utang = C.utangBalik; return jeda(600);
      case "ambil": T.lapak[e.t] = { p: p, t: 1, g: false }; geser(p, -e.jml); terbang(elOrang[p], elOrang[e.ke], 7); seru("Diambil alih!"); return jeda(500).then(function () { geser(e.ke, e.jml); return bangun(e.t); }).then(function () { return jeda(600); });
      case "mampir": ulangKelas(elHenti[e.t].querySelector(".jm-lapak"), "jm-goyang"); return jeda(180);
      case "bayar": if (!e.jml) return jeda(100); geser(p, -e.jml); x = Math.min(9, 3 + Math.round(e.jml / 25)); if (e.ke >= 0) { seru("Jajan " + e.jml + "!", e.jml > 99); terbang(elOrang[p], elOrang[e.ke], x); return jeda(720).then(function () { geser(e.ke, e.jml); R.Bunyi.bagus(); return jeda(420); }); } terbang(elOrang[p], tengah(T.pemain[p].pos), x); return jeda(700);
      case "jual": T.pemain[p].muatan[e.barang] = 0; for (x = 0; x < e.jml; x++) sekali("jm-kirim", titik(e.t)[0], titik(e.t)[1], { dx: (x - 1) * 26 + "px" }, x * 110, ikon(I.MUATAN[e.barang])); terbang(tengah(e.t), elOrang[p], 3 + e.jml * 2); seru(e.dicari ? "Laku! +" + e.dapat : "Terjual +" + e.dapat, e.dicari); percikan(e.t, 10, "jm-emas"); return jeda(620).then(function () { geser(p, e.dapat); R.Bunyi.bagus(); return jeda(380); });
      case "beli": geser(p, -e.jml * C.beli); T.pemain[p].muatan[e.barang] += e.jml; for (x = 0; x < e.jml; x++) { sekali("jm-kirim jm-masuk", titik(e.t)[0], titik(e.t)[1], { dx: (x - 1) * 26 + "px" }, x * 110, ikon(I.MUATAN[e.barang])); setTimeout(R.Bunyi.taruh, x * 110, x * 2); } segarOrang(); return jeda(620);
      case "kabar": return kartuKabar(e).then(function () { T.efek = G.s.efek; segarPapan(); if (e.barang != null) { T.pemain[p].muatan[e.barang]++; segarOrang(); } if (e.dapat > 0) terbang(tengah(T.pemain[p].pos), elOrang[p], 5); if (e.dapat) { geser(p, e.dapat); e.lain.forEach(function (d, j) { geser(j, d); }); } if (I.KABAR[e.no].efek) getarKawasan(I.KABAR[e.no].kawasan); return jeda(e.dapat || e.barang != null ? 700 : 350); });
      case "ramai": catatRiwayat(p, tk); R.umumkan(tk); segarPapan(); seru(I.KAWASAN[e.kawasan].nama + " ramai!", true); [1, 3, 5].forEach(function (o, i) { setTimeout(percikan, i * 200, e.kawasan * 6 + o, 14, "jm-emas"); }); R.Bunyi.menang(); return jeda(1700);
      case "ikhlas": case "belum-cukup": case "gratis": return jeda(650);
      case "hari-pasar": seru("Hari Pasar!", true); T.cari = G.s.cari; T.efek = []; T.putaran = e.putaran; T.pemain.forEach(function (q, j) { q.utang = G.s.pemain[j].utang; terbang(id("jm-papan"), elOrang[j], 4); }); R.Bunyi.bagus();
        app.querySelectorAll(".jm-harga").forEach(function (h, j) { h.style.setProperty("--j", j); ulangKelas(h, "jm-ganti"); }); return jeda(650).then(function () { segarPapan(); e.setor.forEach(function (z, j) { geser(j, e.upah + z - e.cicil[j]); }); return jeda(1150); });
      default: return jeda(60);
    }
  }
  function getarKawasan(k) { for (var t = 0; t < 24; t++) if (k < 0 || I.TEMPAT[t].kawasan === k) ulangKelas(elHenti[t], "jm-loncat"); }

  /* ---------- alur ---------- */
  function proses() {
    if (!G || view !== "main") return;
    if (jauh() && putarJauh()) return;
    if (G.s.tamat) return selesai();
    var p = G.pelaku = G.s.giliran, tanda = sesi; T = salin(G.s); segar();
    if (manusia(p)) { sibuk = false; panel(); if (jauh()) kabariGiliran(); if (G.s.fase === "lempar") { if (!jauh()) R.Bunyi.tik(); R.umumkan((aku() >= 0 ? "Giliranmu. " : "Giliran " + nama(p) + ". ") + "Lempar dadu."); } else R.umumkan(id("jm-panel").querySelector(".jm-teks").textContent); return; }
    if (jauh()) { sibuk = false; if (G.s.fase === "pilih") panel(null, -1); else panel(G.s.fase === "lempar" ? namaH(p) + " bersiap melempar dadu." : teksSibuk(p)); return; }
    sibuk = true; var l = I.pikir(G.s, G.level);
    if (G.s.fase === "lempar") { panel(nama(p) + " melempar dadu."); return jeda(420).then(function () { if (tanda === sesi) laku(l); }); }
    if (G.s.fase === "pilih") panel(null, l); else panel(teksSibuk(p));
    jeda(G.s.fase === "pilih" ? 850 : 380).then(function () { if (tanda === sesi) laku(l); });
  }
  function teksSibuk(p) { var t = tempat(G.s.pemain[p].pos); return namaH(p) + { usaha: " melihat-lihat " + t + ".", dermaga: " sibuk di " + t + ".", tawar: " menawar gerobak ini.", kurang: " mencari keping tambahan." }[G.s.fase]; }
  function pilih(l) { if (jauh()) kirimNiat(l); else laku(G.s.fase === "lempar" ? I.lemparan(G.s) : l); } // tombol di panel atau di kartu perhentian
  function laku(l) {
    var h, tanda = sesi; try { h = I.jalankan(G.s, l); } catch (e) { return; }
    G.s = h.s; sibuk = true; hapusPetunjuk(); simpan(); tandaiTujuan(false);
    app.querySelector('[data-aksi="petunjuk"]').disabled = true; id("jm-panel").classList.add("jm-diam"); id("jm-panel").querySelectorAll("[data-l]").forEach(function (b) { b.disabled = true; if (+b.dataset.l === l) b.classList.add("jm-dipilih"); });
    h.ev.reduce(function (a, e) { return a.then(function () { if (tanda === sesi) return mainkan(e); }); }, Promise.resolve()).then(function () { return jeda(120); }).then(function () { if (tanda === sesi) proses(); });
  }
  function selesai() {
    var s = G.s, u = I.peringkat(s), juara = u[0], menang = aku() >= 0 && juara === aku(), kotak = id("jm-hasil"), tanda = sesi; sibuk = true; T = salin(s); segar(); tandaiGiliran(false); if (jauh()) segarJauh(); else R.hapus(K_SIMPAN); // main online tidak menyentuh permainan lama yang tersimpan
    if (G.level) { var rek = R.muat(K_REKOR) || {}, r = rek[G.level]; r = r && Number.isInteger(r.main) && Number.isInteger(r.menang) ? r : { main: 0, menang: 0 }; r.main++; if (menang) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek); }
    var kaya = s.pemain.map(function (_, i) { return I.kekayaan(s, i); }), maks = Math.max.apply(null, kaya.map(function (k) { return Math.max(1, k.total); }));
    id("jm-sisi").hidden = true; id("jm-bingkai").classList.add("jm-usai");
    var h2 = el("h2", "", "Hitung kekayaan"), ket = el("p", "small muted", "Keping, lalu lapak, lalu muatan."), ol = el("ol", "jm-hitung"), baris = [];
    s.pemain.forEach(function (_, i) {
      var li = el("li", "jm-p" + i); li.innerHTML = '<span class="jm-cap">' + ikon(LAMBANG[i]) + '</span><b></b><span class="jm-batang"><i></i></span><strong>0</strong><small></small>'; li.querySelector("b").textContent = nama(i); ol.append(li); baris.push(li);
    });
    kotak.innerHTML = ""; kotak.append(h2, ket, ol); kotak.hidden = false; kotak.scrollIntoView({ block: "start", behavior: gerak() ? "smooth" : "auto" });
    var tahap = [["keping", "keping"], ["lapak", "nilai lapak"], ["muatan", "muatan"], ["utang", "utang"]], jml = s.pemain.map(function () { return 0; });
    function tampilkan(i) { baris[i].querySelector("strong").textContent = jml[i]; baris[i].querySelector("i").style.transform = "scaleX(" + Math.max(0, jml[i]) / maks + ")"; }
    tahap.reduce(function (a, th) {
      return a.then(function () {
        if (tanda !== sesi) return; if (th[0] === "utang" && !kaya.some(function (k) { return k.utang; })) return;
        ket.textContent = th[0] === "utang" ? "Dikurangi utang ke Kas Kampung." : "Ditambah " + th[1] + "."; if (th[0] === "keping") ket.textContent = "Mulai dari keping di tangan.";
        kaya.forEach(function (k, i) { var d = th[0] === "utang" ? -k.utang : k[th[0]], awal = jml[i], n = gerak() ? 8 : 1, c; jml[i] += d; for (c = 1; c <= n; c++) (function (c, x) { setTimeout(function () { if (tanda === sesi) baris[i].querySelector("strong").textContent = x; }, c * 60); })(c, Math.round(awal + d * c / n)); baris[i].querySelector("i").style.transform = "scaleX(" + Math.max(0, jml[i]) / maks + ")"; });
        for (var b = 0; b < 5; b++) setTimeout(R.Bunyi.taruh, b * 90, b); return tunggu(gerak() ? 1000 : 60);
      });
    }, tunggu(gerak() ? 700 : 0)).then(function () {
      if (tanda !== sesi) return; s.pemain.forEach(function (_, i) { tampilkan(i); });
      u.forEach(function (p, no) { var k = kaya[p], li = baris[p]; li.querySelector("small").textContent = "Keping " + k.keping + ", lapak " + k.lapak + ", muatan " + k.muatan + (k.utang ? ", utang " + k.utang : ""); li.classList.toggle("jm-juara", !no); li.style.setProperty("--no", no); ol.append(li); });
      var urut = u.indexOf(aku()) + 1; h2.textContent = menang ? "Kamu juragan terkaya!" : urut ? "Kamu juragan ke-" + urut : nama(juara) + " juragan terkaya!";
      ket.textContent = menang ? "Selisih " + (kaya[juara].total - kaya[u[1]].total) + " keping dari " + nama(u[1]) + "." : urut ? nama(juara) + " paling kaya kali ini. Berlayar sekali lagi?" : "Selisih " + (kaya[juara].total - kaya[u[1]].total) + " keping dari " + nama(u[1]) + ".";
      var lagi = el("button", "btn gold", "Main lagi"), ganti = el("button", "btn ghost sm", "Ganti lawan"); lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; if (!G.level) ganti.textContent = "Ke pilihan main";
      if (jauh()) { ganti.textContent = "Keluar"; ganti.dataset.aksi = "keluar"; if (!D.lihat().tuan) { lagi.hidden = true; kotak.append(el("p", "small", "Mau main lagi? Tunggu di sini. Tuan rumah yang membuka permainan berikutnya.")); } }
      kotak.append(lagi, ganti);
      R.umumkan(h2.textContent + " " + ket.textContent); ulangKelas(ol, "jm-urut");
      if (menang || aku() < 0) { R.rayakan(kotak); hujan(); if (menang && G.level) R.juara(ID, G.level, kotak); } else R.hibur(kotak); // bergantian di satu HP tidak mengirim skor
      (lagi.hidden ? ganti : lagi).focus({ preventScroll: true });
    });
  }
  function hujan() { // lampion naik sekali di layar menang
    if (!gerak()) return; for (var i = 0; i < 12; i++) { var e = el("div", "jm-terbang"); e.setAttribute("aria-hidden", "true"); e.innerHTML = ikon(i % 3 ? "lampion" : "keping"); e.style.left = 2 + i * 8 + "vw"; e.style.animationDelay = i * 7 % 12 * 120 + "ms"; e.style.setProperty("--g", (i % 2 ? 1 : -1) * (12 + i * 3) + "px"); e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); document.body.append(e); }
  }

  /* ---------- main online: 2 sampai 4 HP lewat ../game-bersama/daring-ramai.js ----------
     HP tuan rumah jadi wasit dan mengacak dadu. Layar memutar daftar langkah resmi satu per satu dengan gerak yang sama seperti main biasa;
     ketukan pemain dikirim sebagai niat dan baru jalan sesudah disahkan. Tidak memakai jatah, tidak mengirim skor. */
  var LAMA_KLASIK = "15 putaran, 20 kalau berdua. Sekitar 10 sampai 15 menit.";
  var LAMA_RUANG = { 6: "6 putaran, sekitar 20 menit", 10: "10 putaran, sekitar 40 menit" }; // terukur di _uji/test_juragan_daring.mjs, 3 detik berpikir per keputusan
  function tutupRuang() { noRuang++; clearInterval(jamJauh); jamJauh = null; if (D) { D.tutup(); D = null; } if (kunciLayar) { kunciLayar.release().catch(function () {}); kunciLayar = null; } }
  // layar tetap menyala selama di ruang: HP yang terkunci sendiri dianggap pergi
  function jagaLayar() {
    var t = noRuang; if (!navigator.wakeLock || document.hidden || !D) return;
    navigator.wakeLock.request("screen").then(function (k) { if (t === noRuang) kunciLayar = k; else k.release(); }).catch(function () {});
  }
  function alamat(kode) {
    var u = location.pathname + (kode ? "?ruang=" + kode + (ruangK ? "&versi=klasik" : "") : "") + "#main";
    try { if (location.hash === "#main") history.replaceState({ ruang: 1 }, "", u); else history.pushState({ ruang: 1 }, "", u); } catch (e) { location.hash = "main"; }
  }
  function layarRuang(isi, kode) {
    view = "ruang"; sesi++; sibuk = false; tutupKabar = null; tandaiGiliran(false); alamat(kode); if (KL) KL.tutup(); document.querySelectorAll("dialog.jm-kartu").forEach(function (d) { d.close(); });
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi jm-ruang">' + isi + "</section>";
  }
  function pilihRuang() {
    tutupRuang(); G = null; var kl = !!KL && atur().versi === "klasik";
    layarRuang("<h2>Main online" + (kl ? " Klasik" : "") + "</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Bisa untuk 2 sampai 4 orang.</p>" +
      (kl ? '<p class="jm-lama">' + LAMA_KLASIK + "</p>" : '<div class="gm-alat jm-pil jm-dua" role="group" aria-label="Berapa lama?">' + pilihan("maks", [[6, "6 putaran<small>sekitar 20 menit</small>"], [10, "10 putaran<small>sekitar 40 menit</small>"]], atur().maks) + "</div>") +
      '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="buat"><b>Buat ruang</b><span>Kamu jadi tuan rumah dan dapat kode untuk dikirim.</span></button></div>' +
      '<form class="jm-isian" id="jm-masuk" novalidate><label for="jm-kode">Kode dari teman</label>' +
      '<input id="jm-kode" name="kode" class="txt jm-kode" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="jm-kode-ket">' +
      '<button type="submit" class="btn">Masuk</button><p class="small" id="jm-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
  }
  function gagalRuang(teks) {
    tutupRuang(); G = null;
    layarRuang('<h2>Main online</h2><p id="jm-gagal"></p><button type="button" class="btn gold" data-aksi="online">Buat ruang atau masuk kode lain</button><button type="button" class="btn ghost sm" data-aksi="lobi">Kembali</button>');
    id("jm-gagal").textContent = teks; R.umumkan(teks);
  }
  function buatRuang() { // jumlah putaran menempel di kode, jadi kode diacak sampai cocok dengan pilihan tuan rumah
    if (!RM) return gagalRuang(TOLAK["tidak-bisa"]);
    if (KL && atur().versi === "klasik") return masukRuang(RM.kode(), true, true);
    var maks = atur().maks, k; do k = RM.kode(); while (I.putaranRuang(k) !== maks); masukRuang(k, true);
  }
  // Ruang Klasik memakai saluran dan catatan sendiri (KL.ID_RUANG), jadi tidak pernah bertemu ruang versi Cepat yang kodenya sama.
  function masukRuang(kode, tuan, klasik, cobaLagi) {
    tutupRuang(); G = null; kodeRuang = kode; ruangK = !!klasik && !!KL && !!KI; nCoba = cobaLagi ? nCoba + 1 : 0; var tanda = noRuang;
    if (!RM) return gagalRuang(TOLAK["tidak-bisa"]);
    D = RM.ruang({ game: ruangK ? KL.ID_RUANG : ID, kode: kode, tuan: tuan, nama: R.muat(K_NAMA), aturan: ruangK ? KI.daring() : I.daring(I.putaranRuang(kode)), diamMaks: ruangK ? 2 : 0, jumlahReaksi: REAKSI.length, ubah: function (apa, data) { if (tanda === noRuang) kabarRuang(apa, data); } });
    layarLobi(); jagaLayar();
    jamJauh = setInterval(function () { if (view === "main") hitungMundur(); else if (view === "klasik") KL.detik(); else { segarLobi(); versiLain(); } }, 500);
  }
  // Kode diketik di versi yang keliru: tuan rumah tidak menjawab 7 detik, jadi dicari di versi satunya (paling banyak tiga kali pindah).
  function versiLain() {
    if (!KL || !KI || !D || view !== "ruang" || nCoba > 2) return; var L = D.lihat();
    if (!L.tuan && L.aku < 0 && !L.bertemu && L.nyala && L.lama > 7000) masukRuang(kodeRuang, false, !ruangK, true);
  }
  var TOLAK = { penuh: "Ruang ini sudah berisi 4 orang. Kamu bisa membuat ruang sendiri.", mulai: "Permainan di ruang ini sudah mulai. Minta tuan rumah mengajakmu di permainan berikutnya.",
    bubar: "Tuan rumah keluar, jadi ruangnya ditutup. Tidak ada yang kalah.", "tidak-bisa": R.takBisa() };
  function kabarRuang(apa, data) {
    if (apa === "tolak" || apa === "bubar" || apa === "tidak-bisa") return gagalRuang(TOLAK[apa === "tolak" ? data : apa]);
    if (apa === "mulai") { if (view === "main" || view === "klasik") { G = null; layarLobi(); } if (!D.lihat().langkah.length) D.niat("mulai"); return; } // langkah pembuka: hanya diterima dari tuan rumah
    if (apa === "lobi" && (view === "main" || view === "klasik")) { G = null; return layarLobi(); } // tuan rumah membuka permainan berikutnya
    if (view === "klasik") return KL.kabar(apa, data);
    if (apa === "langkah" && view !== "main") return bukaJauh();
    if (view !== "main") return segarLobi();
    if (apa === "langkah") { if (!sibuk) proses(); }
    else if (apa === "reaksi") gelembung(data.kursi, data.r);
    else segarJauh();
  }
  // langkah pembuka sudah tiba: pasang papan. Lebih dari satu langkah = kembali ke permainan yang sedang jalan.
  function bukaJauh() {
    var L = D.lihat(); if (!L.langkah.length) return;
    // ruang Klasik: papan 40 petak digambar klasik.js
    if (ruangK) { if (KL.bukaJauh(D, { keluar: keluarRuang, tandai: tandaiGiliran })) view = "klasik"; return; }
    G = { jauh: true, level: null, aku: L.aku, n: L.langkah.length, kirim: -1, kabari: -1, s: L.state, hadir: [] }; bukaMain();
  }

  /* lobi ruang */
  function layarLobi() {
    layarRuang('<h2 id="jm-ruang-judul"></h2><p class="jm-kode-besar" id="jm-kode-besar"></p><p class="jm-lama" id="jm-lama">' + (ruangK ? LAMA_KLASIK : LAMA_RUANG[I.putaranRuang(kodeRuang)]) + "</p>" +
      '<div class="gm-alat"><button type="button" class="btn sm" data-aksi="bagikan">Ajak teman</button><button type="button" class="btn ghost sm" data-aksi="salin">Salin kode</button></div>' +
      '<ul class="jm-duduk" id="jm-duduk" aria-label="Juragan di ruang ini"></ul>' +
      '<form class="jm-isian" id="jm-ganti-nama" novalidate><label for="jm-nama">Nama panggilanmu</label><input id="jm-nama" name="nama" maxlength="12" autocomplete="off" spellcheck="false"><button type="submit" class="btn">Simpan</button></form>' +
      '<div id="jm-tuan" class="jm-tuan" hidden><button type="button" class="btn ghost sm jm-isi" data-aksi="isi">Isi kursi kosong dengan komputer</button><button type="button" class="btn gold" data-aksi="mulai-ruang" id="jm-mulai">Mulai</button></div>' +
      '<div id="jm-tunggu" hidden>' + (window.Gerak ? window.Gerak.pemuat("Menunggu tuan rumah menekan Mulai…", true) : "Menunggu tuan rumah menekan Mulai…") + "</div>" +
      '<p class="small" id="jm-ruang-status" role="status"></p><button type="button" class="btn ghost sm" data-aksi="keluar">Keluar dari ruang</button>', kodeRuang);
    var k = id("jm-kode-besar"); k.textContent = kodeRuang; k.setAttribute("aria-label", "Kode ruang " + kodeRuang.split("").join(" ")); segarLobi();
  }
  function tulis(i, teks) { var e = id(i); if (e && e.textContent !== teks) e.textContent = teks; }
  var SINYAL = ["Sinyal bagus", "Sinyal lemah", "Sedang pergi"];
  function tandaSinyal(h) { return '<svg class="jm-sinyal jm-h' + h + '" viewBox="0 0 18 14" aria-hidden="true"><rect x="1" y="9" width="4" height="4" rx="1"/><rect x="7" y="5" width="4" height="8" rx="1"/><rect x="13" y="1" width="4" height="12" rx="1"/></svg>'; } // h = 0, 1, 2 dari kode
  function ketKursi(k, aku, h) { var t = [aku ? "kamu" : "", k === 0 ? "tuan rumah" : "", "perahu " + NAMA[k], h ? SINYAL[h].toLowerCase() : ""].filter(Boolean).join(", "); return t.charAt(0).toUpperCase() + t.slice(1); }
  function segarLobi() {
    var ul = id("jm-duduk"); if (!ul || !D || view !== "ruang") return;
    var L = D.lihat(), isi = R.muat(K_ISI) === 1, n = L.kursi.length, k, li, e, cap = JSON.stringify([L.kursi, L.aku, isi]);
    if (ul.dataset.cap !== cap) {
      if (ul.dataset.n && n > +ul.dataset.n) R.Bunyi.bagus();
      ul.dataset.cap = cap; ul.dataset.n = n; ul.textContent = "";
      for (k = 0; k < 4; k++) {
        li = el("li", k < n ? "" : "jm-kosong"); e = el("span", "jm-cap jm-p" + k); e.innerHTML = ikon(LAMBANG[k]); li.append(e);
        if (k < n) {
          li.append(el("b", "", namaKursi(L.kursi[k], k)), el("span", "jm-ket", ketKursi(k, k === L.aku, L.kursi[k].hadir)));
          e = el("span", "jm-sg"); e.innerHTML = tandaSinyal(L.kursi[k].hadir); li.append(e);
        } else li.append(el("b", "", L.tuan && isi && n > 1 ? "Komputer" : "Kursi kosong"), el("span", "jm-ket", "Perahu " + NAMA[k]));
        ul.append(li);
      }
    }
    var masuk = L.aku >= 0, nm = id("jm-nama"), m = id("jm-mulai");
    tulis("jm-ruang-judul", L.tuan ? "Ruang kamu" : "Ruang temanmu");
    if (!nm.dataset.isi && masuk) { nm.dataset.isi = 1; nm.value = L.kursi[L.aku].nama; nm.placeholder = NAMA[L.aku]; }
    id("jm-tuan").hidden = !L.tuan; id("jm-tunggu").hidden = L.tuan || !masuk;
    app.querySelector('[data-aksi="isi"]').setAttribute("aria-pressed", isi);
    m.setAttribute("aria-disabled", n > 1 ? "false" : "true");
    tulis("jm-ruang-status", !L.nyala && L.lama > 3000 ? "Belum tersambung. Sedang dicoba lagi." :
      L.tuan ? (n > 1 ? n + " orang sudah masuk. Tekan Mulai kalau semua siap." : "Kirim kodenya dulu. Permainan bisa mulai kalau ada 2 orang.") :
      masuk ? KABAR_TUAN[L.hadirTuan] : L.lama > 12000 ? "Tuan rumah belum menjawab. Pastikan kodenya benar dan dia masih membuka ruangnya." : "Mencari ruang temanmu.");
  }
  function bagikan() {
    var teks = ruangK ? "Ayo main Juragan Mahakam Klasik bareng aku. Kode ruangnya " + kodeRuang + "." : "Ayo main Juragan Mahakam bareng aku, " + I.putaranRuang(kodeRuang) + " putaran. Kode ruangnya " + kodeRuang + ".", url = location.origin + location.pathname + "?ruang=" + kodeRuang + (ruangK ? "&versi=klasik" : "");
    if (navigator.share) navigator.share({ title: JUDUL, text: teks, url: url }).catch(function () {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(teks + " " + url), "_blank", "noopener");
  }
  function salinKode(b) {
    var jadi = function (ok) { b.textContent = ok ? "Tersalin" : "Ketik saja kodenya"; R.umumkan(ok ? "Kode tersalin." : "Belum bisa menyalin. Ketik saja kodenya: " + kodeRuang); };
    try { navigator.clipboard.writeText(kodeRuang).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
  }
  function keluarRuang() { var r = D; sesi++; D = null; tutupRuang(); if (r) r.keluar(); history.back(); }

  /* papan online */
  var KABAR_TUAN = ["", "Sinyal tuan rumah lemah. Tunggu sebentar.", "Tuan rumah sedang terputus. Permainan menunggu dia kembali, keping dan lapak kalian aman."];
  function kirimNiat(l) {
    var x = G.s.fase === "lempar" ? "lempar" : l; hapusPetunjuk(); G.kirim = G.n; tandaiTujuan(false); tandaiGiliran(false);
    id("jm-panel").classList.add("jm-diam"); id("jm-panel").querySelectorAll("[data-l]").forEach(function (b) { b.disabled = true; if (+b.dataset.l === l) b.classList.add("jm-dipilih"); });
    if (!D.niat(x)) { G.kirim = -1; proses(); }
  }
  // Putar langkah resmi berikutnya. Tertinggal jauh (HP sempat tertidur) = langsung ke keadaan terakhir, geraknya tidak menumpuk.
  function putarJauh() {
    var L = D.lihat(), sisa = L.langkah.length - G.n; if (sisa <= 0) return false;
    if (sisa > 6 || document.hidden) { G.n = L.langkah.length; G.s = L.state; riwayat = bacaUlang(G.s); return false; }
    laku(L.langkah[G.n++]); return true;
  }
  function tandaiGiliran(ya) { var t = ya ? "Giliranmu! · " + JUDUL : judulAsli; if (document.title !== t) document.title = t; }
  function kabariGiliran() { // sekali tiap giliran: bunyi + getar + tulisan di papan (judul halaman lewat tandaiGiliran)
    if (G.kabari === G.s.urut) return; G.kabari = G.s.urut; R.Bunyi.bagus(); seru("Giliranmu!");
  }
  function segarJauh() {
    if (!jauh() || !D || view !== "main") return;
    var L = D.lihat(), kb = id("jm-berita"), teks = G.s.tamat ? "" : !L.nyala ? "Sinyalmu terputus. Sedang menyambung lagi." : KABAR_TUAN[L.tuan ? 0 : L.hadirTuan];
    kb.hidden = !teks; if (kb.textContent !== teks) kb.textContent = teks;
    elOrang.forEach(function (e, i) {
      var k = L.kursi[i], h = G.hadir[i], t; if (!k || h === k.hadir) return; G.hadir[i] = k.hadir;
      if (k.komputer) return; e.querySelector(".jm-sg").innerHTML = tandaSinyal(k.hadir);
      if (h == null || (i === 0 && !L.tuan) || i === G.aku) return; // tuan rumah punya kabar sendiri di atas
      t = nama(i) + (k.hadir === 2 ? " sedang pergi. Perahunya dijalankan komputer dulu." : k.hadir ? " sinyalnya lemah." : " kembali."); catatRiwayat(i, t); if (k.hadir !== 1) R.umumkan(t);
    });
    segarOrang(); hitungMundur();
  }
  function hitungMundur() {
    if (!jauh() || !D || view !== "main") return; var e = id("jm-panel"), j = e.querySelector(".jm-jam"); if (!j) return;
    var L = D.lihat(), i = G.s.giliran, k = L.kursi[i], jalan = !G.s.tamat && !sibuk && L.nyala && !L.hadirTuan && k && !k.komputer && k.hadir < 2 && G.n === L.langkah.length && G.kirim !== G.n, dtk = Math.min(30, Math.ceil(L.sisa / 1000));
    j.textContent = jalan ? dtk : ""; e.classList.toggle("jm-waktu", !!jalan); e.classList.toggle("jm-buru", !!jalan && dtk <= 10); e.style.setProperty("--sisa", jalan ? dtk / 30 : 0);
  }
  // reaksi: balon di atas kursi pemain yang mengirim
  function gelembung(i, r) {
    var e = elOrang[i]; if (!jauh() || !e || !REAKSI[r]) return; var lama = e.querySelector(".jm-balon"), b = el("span", "jm-balon", REAKSI[r]); if (lama) lama.remove();
    b.setAttribute("aria-hidden", "true"); e.append(b); R.Bunyi.taruh(6); if (i !== G.aku) R.umumkan(nama(i) + ": " + REAKSI[r]); setTimeout(function () { b.remove(); }, 2400);
  }
  function kirimReaksi(n) {
    if (!D || !D.reaksi(n)) return; gelembung(G.aku, n);
    var semua = id("jm-reaksi").querySelectorAll("button"); semua.forEach(function (x) { x.setAttribute("aria-disabled", "true"); });
    setTimeout(function () { semua.forEach(function (x) { x.removeAttribute("aria-disabled"); }); }, 3000);
  }

  /* ---------- kartu keterangan ---------- */
  function dialog(judul, kelas, isi, aksi) {
    var d = el("dialog", "gm-dialog jm-kartu " + (kelas || "")), bar = el("div", "gm-dialog-aksi"), x = el("button", "btn sm", "Tutup"); x.type = "button"; d.setAttribute("aria-label", judul);
    d.innerHTML = isi; isiNama(d); bar.append(x); if (aksi) bar.append(aksi); d.append(bar); x.onclick = function () { d.close(); }; d.addEventListener("click", function (e) { if (e.target === d) d.close(); }); d.addEventListener("close", function () { d.remove(); });
    document.body.append(d); d.showModal(); (aksi || x).focus(); R.Bunyi.tik(); return d;
  }
  function bukaTempat(t) {
    var v = terlihat(), x = I.TEMPAT[t], k = x.kawasan, l = v.lapak[t], h = '<div class="jm-kepala jm-k' + k + '"><span>' + ikon(ikonTempat(t)) + "</span><div><h2>" + x.nama + "</h2><p>Kawasan " + I.KAWASAN[k].nama + "</p></div></div>", a = null;
    if (x.jenis === "usaha") {
      h += "<p>" + (l ? "Milik " + namaH(l.p, 1) + (l.g ? ", sedang digadaikan. Mampir gratis." : ". Yang mampir jajan " + I.jajan(v, t) + " keping.") : "Belum ada yang punya.") + '</p><table class="jm-tabel"><thead><tr><th scope="col">Lapak</th><th scope="col">Harga</th><th scope="col">Jajan</th></tr></thead><tbody>' +
        [1, 2, 3].map(function (n) { var j = JSON.parse(JSON.stringify(v)); j.efek = []; j.lapak = j.lapak.map(function () { return null; }); return '<tr class="' + (l && l.t === n ? "jm-ini" : "") + '"><th scope="row">' + KE[n] + "</th><td>" + I.harga(t, n) + "</td><td>" + I.jajan(j, t, n) + "</td></tr>"; }).join("") +
        '</tbody></table><p class="small">Punya ketiga lapak di ' + I.KAWASAN[k].nama + " membuat jajan dua kali lipat.</p>";
    } else if (x.jenis === "dermaga") h += "<p>Di sini kamu bisa membeli " + I.MUATAN[I.KAWASAN[k].hasil] + ", " + C.beli + " keping per muatan.</p><p>" + I.KAWASAN[k].nama + " sedang mencari " + I.MUATAN[v.cari[k].barang] + " dan membayar " + I.hargaJual(v, k, v.cari[k].barang) + ". Barang lain laku " + C.biasa + ".</p>";
    else h += "<p>Berhenti di sini untuk membuka satu Kabar Sungai. Isinya bisa untung, bisa apes sedikit.</p>";
    if (bisaMain() && G.s.fase === "pilih") { var s = G.s, b = I.sah(s).filter(function (q) { return (s.pemain[s.giliran].pos + (q === L.DADU_A ? s.dadu[0] : q === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1])) % 24 === t; })[0]; if (b) { a = el("button", "btn sm gold", "Berlayar ke sini"); a.type = "button"; a.onclick = function () { a.closest("dialog").close(); if (bisaMain() && G.s === s) pilih(b); }; } }
    dialog(x.nama, "", h, a);
  }
  function bukaKawasan(k) {
    var v = terlihat(), c = v.cari[k], r = I.ramai(v, k); dialog("Kawasan " + I.KAWASAN[k].nama, "", '<div class="jm-kepala jm-k' + k + '"><span>' + ikon(I.MUATAN[c.barang]) + "</span><div><h2>" + I.KAWASAN[k].nama + "</h2><p>Mencari " + I.MUATAN[c.barang] + ", " + I.hargaJual(v, k, c.barang) + " per muatan</p></div></div><p>Jual di salah satu dermaganya sebelum Hari Pasar, karena sesudah itu harga berganti.</p>" +
      '<ul class="jm-milik">' + [1, 3, 5].map(function (o) { var l = v.lapak[k * 6 + o]; return "<li>" + (l ? '<span class="jm-cap jm-p' + l.p + '">' + ikon(LAMBANG[l.p]) + "</span>" : '<span class="jm-cap"></span>') + "<b>" + tempat(k * 6 + o) + "</b><span>" + (l ? KE[l.t] + ", " + namaH(l.p) : "kosong") + "</span></li>"; }).join("") + "</ul><p>" + (r ? "Kawasan ramai milik " + namaH(r - 1, 1) + ". Jajan di sini dua kali lipat." : "Kalau ketiga lapaknya milik satu juragan, jajan di sini dua kali lipat.") + "</p>");
  }
  function bukaOrang(p) {
    var s = Object.assign({}, G.s, { pemain: T.pemain, lapak: T.lapak }), k = I.kekayaan(s, p), n = s.lapak.filter(function (l) { return l && l.p === p; }).length;
    dialog(nama(p), "", '<div class="jm-kepala jm-p' + p + '"><span>' + ikon(LAMBANG[p]) + "</span><div><h2>" + namaH(p) + "</h2><p>Kekayaan sementara " + k.total + '</p></div></div><table class="jm-tabel"><tbody><tr><th scope="row">Keping</th><td>' + k.keping + '</td></tr><tr><th scope="row">Nilai ' + n + " lapak</th><td>" + k.lapak + '</td></tr><tr><th scope="row">Muatan</th><td>' + k.muatan + '</td></tr><tr><th scope="row">Utang</th><td>' + (k.utang ? "-" + k.utang : 0) + '</td></tr></tbody></table><p class="small">Setoran tiap Hari Pasar: ' + (C.upah + I.setoran(s, p)) + " keping.</p>");
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); app.querySelectorAll(".jm-sorot").forEach(function (e) { e.classList.remove("jm-sorot"); }); }
  function petunjuk() { if (!bisaMain() || G.s.fase === "lempar") return; hapusPetunjuk(); var b = app.querySelector('[data-l="' + I.pikir(G.s, "sulit") + '"]'); if (!b) return; b.classList.add("jm-sorot"); R.Bunyi.tik(); R.umumkan("Coba " + b.querySelector("b").textContent + "."); hPetunjuk = setTimeout(hapusPetunjuk, 3500); }

  /* ---------- cara main (gambar tetap dari kode) ---------- */
  var gbr = function (x) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + x + "</svg>"; }, kata = function (x, y, t) { return '<text class="tu-kata" x="' + x + '" y="' + y + '">' + t + "</text>"; }, g = function (x, y, s, isi, p) { return '<g class="' + (p == null ? "" : "jm-p" + p) + '" transform="translate(' + x + " " + y + ") scale(" + s + ')">' + isi + "</g>"; };
  var isiSvg = function (h) { return h.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, ""); }, panah = function (x, y) { return '<path class="tu-panah" d="M' + x + " " + y + 'h26m-9-8l9 8-9 8"/>'; }, bulat = function (x, y, n, k) { return '<g class="jm-k' + k + '"><circle class="tu-bulat" cx="' + x + '" cy="' + y + '" r="25"/>' + A.di(n, x - 16, y - 16, 32, "tu-ik") + "</g>"; };
  var KOIN = function (x, y, w) { return A.di("keping", x, y, w); }, air = '<path class="tu-air" d="M-10 128C60 96 110 150 170 124S280 96 330 126"/>';
  var TUTOR = [
    { judul: "Lempar, lalu pilih arus", teks: "Pakai satu dadu, atau jumlah keduanya.", rinci: ["Kamu yang menentukan perahu berhenti di mana."], gambar: gbr(air + g(26, 82, 1.300, isiSvg(A.perahu("daun")), 0) + g(120, 24, 1.200, isiSvg(A.dadu(2))) + g(176, 24, 1.200, isiSvg(A.dadu(5))) + bulat(142, 122, "kebun", 0) + bulat(212, 116, "dermaga", 1) + bulat(280, 118, "pagi", 2) + kata(142, 170, "2") + kata(212, 170, "5") + kata(280, 170, "7")) },
    { judul: "Buka lapak", teks: "Berhenti di tempat kosong? Buka gerobak.", rinci: ["Mampir lagi nanti untuk menaikkannya jadi kedai, lalu kedai besar."], gambar: gbr(g(14, 62, 1.500, isiSvg(A.lapak(1, "daun")), 0) + panah(94, 98) + g(126, 50, 1.700, isiSvg(A.lapak(2, "daun")), 0) + panah(212, 98) + g(240, 46, 1.600, isiSvg(A.lapak(3, "daun")), 0) + kata(50, 156, "Gerobak") + kata(167, 156, "Kedai") + kata(278, 156, "Kedai besar")) },
    { judul: "Lawan mampir, lawan jajan", teks: "Yang berhenti di lapak orang membayar jajan.", rinci: ["Gerobak orang boleh diambil alih, kedai tidak.", "Punya ketiga lapak satu kawasan? Jajannya dua kali lipat."], gambar: gbr(g(34, 60, 1.500, isiSvg(A.perahu("teko")), 1) + KOIN(120, 74, 26) + KOIN(148, 58, 26) + KOIN(176, 74, 26) + g(206, 44, 1.900, isiSvg(A.lapak(2, "daun")), 0) + kata(160, 158, "Teko membayar jajan ke kamu")) },
    { judul: "Bawa muatan", teks: "Beli di dermaga, jual di kawasan yang mencarinya.", rinci: ["Perahu muat tiga barang.", "Lihat harganya di atas papan. Harga berganti tiap Hari Pasar."], gambar: gbr(bulat(56, 74, "dermaga", 0) + g(108, 46, 1.500, isiSvg(A.perahu("daun")), 0) + bulat(264, 74, "dermaga", 2) + '<g class="tu-brg">' + A.di("teh", 116, 112, 24) + A.di("teh", 142, 112, 24) + "</g>" + panah(200, 78) + kata(56, 128, "Beli teh 20") + kata(258, 128, "Laku 38")) },
    { judul: "Kabar Sungai", teks: "Berhenti di tanda kertas, dapat kabar sungai.", rinci: ["Isinya pesta Erau, kabut, banjir rob, atau kapal wisata.", "Ada yang membawa untung, ada yang bikin repot sebentar."], gambar: gbr('<g transform="rotate(-6 110 90)"><rect class="tu-kertas" x="66" y="26" width="88" height="122" rx="12"/>' + A.di("gendang", 84, 54, 52, "tu-tinta") + '</g><g transform="rotate(6 212 90)"><rect class="tu-kertas" x="168" y="26" width="88" height="122" rx="12"/>' + A.di("pesut", 184, 56, 56, "tu-tinta") + "</g>") },
    { judul: "Juragan terkaya menang", teks: "Keping, lapak, dan muatan dijumlahkan di akhir putaran.", rinci: ["Keping kurang? Gadaikan lapak atau berutang ke Kas Kampung.", "Semua main sampai selesai.", "Keping hanya untuk bermain dan tidak bisa ditukar apa pun."], gambar: gbr(KOIN(40, 58, 60) + kata(70, 142, "Keping") + '<path class="tu-panah" d="M116 88h16M124 80v16M206 88h16M214 80v16"/>' + g(136, 56, 1.400, isiSvg(A.lapak(2, "daun")), 0) + kata(170, 142, "Lapak") + '<g class="tu-brg">' + A.di("ikan", 236, 60, 54) + "</g>" + kata(263, 142, "Muatan")) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; var a = b.dataset.aksi;
    if (b.dataset.l != null) { if (bisaMain() && !b.disabled) { R.Bunyi.tik(); pilih(+b.dataset.l); } return; }
    if (b.dataset.t != null) return bukaTempat(+b.dataset.t);
    if (b.dataset.kawasan != null) return bukaKawasan(+b.dataset.kawasan);
    if (b.dataset.p != null) return bukaOrang(+b.dataset.p);
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level, atur().lawan + 1); else if (I.PER[b.dataset.n]) mulai(null, +b.dataset.n); }
    else if (a === "atur") { ubahAtur(b.dataset.k, +b.dataset.v); R.Bunyi.tik(); app.querySelectorAll('[data-k="' + b.dataset.k + '"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
    else if (a === "versi") { ubahAtur("versi", b.dataset.v === "klasik" ? "klasik" : "cepat"); R.Bunyi.tik(); lobi(); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "tampilan") Kos.buka();
    else if (a === "petunjuk") petunjuk();
    else if (a === "cepat") { var c = atur().cepat ? 0 : 1; ubahAtur("cepat", c); b.setAttribute("aria-pressed", c ? "true" : "false"); R.Bunyi.tik(); R.umumkan(c ? "Giliran lawan dipercepat." : "Giliran lawan kembali biasa."); }
    else if (a === "ulang") R.tanya("Tinggalkan permainan ini dan berangkat lagi dari awal?", "Berangkat lagi", "Batal").then(function (ya) { if (ya && G) mainBaru(G.level, G.s.n, G.s.maks); });
    else if (a === "online") pilihRuang();
    else if (a === "buat") buatRuang();
    else if (a === "balik-ruang") masukRuang(RM.rapikan(b.dataset.kode), false, b.dataset.klasik != null); // peran (tuan atau tamu) dibaca dari catatan ruang
    else if (a === "bagikan") bagikan();
    else if (a === "salin") salinKode(b);
    else if (a === "isi") { R.simpan(K_ISI, R.muat(K_ISI) === 1 ? 0 : 1); R.Bunyi.tik(); segarLobi(); }
    else if (a === "mulai-ruang") { if (!D || !D.mulai(R.muat(K_ISI) === 1)) R.Bunyi.salah(); }
    else if (a === "reaksi") kirimReaksi(+b.dataset.n);
    else if (a === "keluar") {
      if (view !== "main" || G.s.tamat) keluarRuang();
      else R.tanya(D.lihat().tuan ? "Keluar dari permainan? Kamu tuan rumah, jadi permainan berhenti untuk semua orang." : "Keluar dari permainan? Perahumu akan dijalankan komputer.", "Keluar", "Lanjut main").then(function (ya) { if (ya && D) keluarRuang(); });
    }
    else if (a === "lagi" && jauh()) D.lagi();
    else if (a === "lagi") mainBaru(G.level, G.s.n, G.s.maks);
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan. Papan Klasik punya pendengarnya sendiri di klasik.js.
  document.addEventListener("click", function (e) { var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi" || view === "klasik") return; e.preventDefault(); history.back(); });
  window.addEventListener("popstate", function () { document.querySelectorAll("dialog.jm-kartu").forEach(function (d) { d.close(); }); if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });
  window.addEventListener("resize", function () { if (view === "main" && G) { if (papan === "kotak") { tataPapan(false); gambarDua(terlihat()); } elPapan.style.setProperty("--u", (elPapan.clientWidth / 400).toFixed(4)); elPerahu.forEach(function (_, p) { taruhPerahu(p); }); } });
  // Tampilan Papan berganti (cap baru terbaca, nota masuk, percobaan habis): berkasnya disiapkan, dan papan yang sedang terbuka ikut berganti.
  new MutationObserver(function () {
    var mau = papanPilihan(); if (berkas2D(mau) && !window.JuraganPapan2D) return muatPapan2D();
    if (view === "main" && G && elPapan && elPapan.isConnected && mau !== papan) { tataPapan(false); segar(); }
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (berkas2D(papanPilihan())) muatPapan2D();

  app.addEventListener("input", function (e) { if (e.target.id === "jm-kode" && RM) e.target.value = RM.rapikan(e.target.value); });
  app.addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target.id === "jm-ganti-nama" && D) {
      var nm = e.target.nama, v = RM.bersihNama(nm.value); nm.value = v; R.simpan(K_NAMA, v); D.nama(v); R.Bunyi.tik(); nm.blur(); R.umumkan(v ? "Nama disimpan." : "Nama dikosongkan."); return;
    }
    if (e.target.id !== "jm-masuk") return;
    var k = RM ? RM.rapikan(e.target.kode.value) : "", ket = id("jm-kode-ket");
    if (k.length === 5) masukRuang(k, false);
    else { ket.textContent = "Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."; ket.classList.add("err"); e.target.kode.focus(); R.Bunyi.salah(); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && D) { D.detak(); jagaLayar(); } });

  // ?ruang=KODE: tautan ajakan, atau muat ulang saat di ruang (alamat dipertahankan supaya langsung kembali ke kursi yang sama).
  var undangan = RM ? RM.rapikan(new URLSearchParams(location.search).get("ruang")) : "", muatUlang = undangan.length === 5 && location.hash === "#main" && history.state && history.state.ruang;
  if (!muatUlang && (location.hash === "#main" || undangan)) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  if (KL) KL.kembali = lobi;
  lobi();
  if (undangan.length === 5) masukRuang(undangan, false, new URLSearchParams(location.search).get("versi") === "klasik");
})();
