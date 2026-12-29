/* Warna Kedai: tampilan dan alur main. Aturan dan lawan komputer ada di inti.js (WarnaInti), rangka bersama di ../game-bersama/rangka.js.
   Kursi: 0 = kamu (bawah), lalu berlawanan jarum jam: kanan, atas, kiri. Bertiga: kanan dan kiri. Komputer hanya diberi I.pandangan(s, p).
   Main online: ruang dan server di ruang.js; di sini hanya mengubah tampilan server (kursi diputar supaya kursi sendiri selalu 0) dan memutar geraknya. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.WarnaInti, app = document.getElementById("app");
  var SMJ = window.GameSemeja; // meja online yang semua orangnya sudah klaim nota (../game-bersama/semeja.js)
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Arena mengganti tampilan meja. Set kartu mengganti gambar muka dan punggung kartu. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".wk-bingkai",
    grup: [{ kunci: "wk-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena },
      { kunci: "wk-set", awalan: "wk-s-", sebutan: "Set kartu", contoh: function () { return '<b class="wk-cuplik">' + muka(66) + '</b><b class="wk-cuplik"><span class="wk-tutupan"></span></b>'; }, daftar: [
        { id: "asli", nama: "Kedai", tingkat: "Bawaan", butuh: 0, efek: "Kertas krem berisi teh." },
        { id: "ubin", nama: "Ubin Kopitiam", tingkat: "Bagus", butuh: 3, efek: "Bingkai ubin lantai kopitiam, satu warna tiap kartu." },
        { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Pernis hitam dengan garis emas." }] }], efek: { kunci: "wk-efek", daftar: KOS.EFEK } });
  var ID = "warna-kedai", JUDUL = "Warna Kedai", K_SIMPAN = "wk-simpan", K_REKOR = "wk-rekor", K_TUTOR = "wk-tutor", K_ATUR = "wk-atur", K_KENAL = "wk-kenal";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var RASA = ["teh merah", "matcha", "jahe", "telang"], LAMBANG = ["daun", "kocokan", "jahe", "telang"], AKSI = { traktir: "Traktir", es: "Es Tumpah", tukar: "Tukar Meja", racikan: "Racikan Koki", hujan: "Hujan Es", lewati: "Antre Dulu", balik: "Aduk Balik" };
  var WARNA = ["merah", "hijau", "kuning", "biru"], PLUS = { es: "+2", hujan: "+4" }; // warna disebut dulu; nama rasa hanya hiasan
  var MODE = { santai: ["Santai", "7 kartu. Ada +2, +4, lewati giliran, putar balik, dan ganti warna."], lengkap: ["Lengkap", "12 kartu. Ada Traktir, Tukar Meja, dan angka kembar boleh keluar sekaligus."] };
  var LAWAN = [null, { nama: "Teko", ikon: "teko" }, { nama: "Cangkir", ikon: "cangkir" }, { nama: "Lampion", ikon: "lampion" }];
  var ARAH = { 2: [[0, 1], [0, -1]], 3: [[0, 1], [1, 0], [-1, 0]], 4: [[0, 1], [1, 0], [0, -1], [-1, 0]] }, TEMPAT = { 2: ["bawah", "atas"], 3: ["bawah", "kanan", "kiri"], 4: ["bawah", "kanan", "atas", "kiri"] };
  var PANAH = { 2: [0, 0, 1, 1], 3: [0, 1, 1, 2], 4: [0, 1, 2, 3] }; // sudut kanan bawah, kanan atas, kiri atas, kiri bawah: menyala saat giliran pemain ini
  var G = null;             // { s, level } ; online: { s, level, v: tampilan server, ke, no, nama, gerak, kirim, usai }
  var ON = window.WarnaRuang ? window.WarnaRuang.buat({ layar: layarRuang, meja: terima, putus: putus, lobi: function () { history.back(); },
    mode: function () { return atur().mode; }, tombolMode: tombolMode, ketMode: function (m) { return m === "santai" ? "Mode Santai: 7 kartu, ada +2 dan +4." : "Mode Lengkap: 12 kartu, ada Traktir dan Tukar Meja."; },
    benda: function () { return [12, 34, 120, 46, 64].map(function (c, i) { return '<span class="pg-kartu wk-pintu" style="--i:' + i + ';--r:' + (i - 2) * 9 + 'deg;--y:' + (i - 2) * (i - 2) * 5 + 'px">' + muka(c) + '</span>'; }).join(""); } }) : null, jamJauh = 0;
  var jauh = function () { return !!(G && G.v); }, kursi = function (v, p) { return v.kursi.filter(function (k) { return k.kursi === (p + v.aku) % v.ruang.orang; })[0] || {}; };
  var view = "lobi", sibuk = false, sesi = 0, pilih = [], pesan = "", bisa = [], belLihat = -1, elK = {}, elMeja, elBuang, elTangan, elKursi = [], hPetunjuk = 0, lebarTangan = 0, tinggiTangan = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = matchMedia("(prefers-reduced-motion: reduce)"), gerak = function () { return !diam.matches && !R.ringan(); };
  var id = function (x) { return document.getElementById(x); };
  var ulangKelas = function (e, k) { e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };

  /* ---------- gambar (semua dari kode ini) ---------- */
  var garis = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  document.body.insertAdjacentHTML("beforeend", '<svg class="wk-lambang" width="0" height="0" aria-hidden="true" focusable="false">' +
    '<symbol id="wk-daun" viewBox="0 0 24 24"><path d="M12 15C6 15 2.500 11 2.500 5.500 8.500 5.500 12 9 12 15zM12 15c6 0 9.500-4 9.500-9.500C15.500 5.500 12 9 12 15zM12 8.500c-2-2.500-1.600-5.500 0-7.500 1.600 2 2 5 0 7.500z"/><path d="M12 13v9.500" ' + garis + '/></symbol>' +
    '<symbol id="wk-kocokan" viewBox="0 0 24 24"><path d="M9 1.500h6a1 1 0 0 1 1 1V9H8V2.500a1 1 0 0 1 1-1z"/><path d="M8.500 10.500L4.500 22M10.700 10.500L9 22.500M13.300 10.500L15 22.500M15.500 10.500L19.500 22M6.500 16.500h11" ' + garis + '/></symbol>' +
    '<symbol id="wk-jahe" viewBox="0 0 24 24"><path d="M3.500 16c-2.500-3 .5-7 4.200-5.500C7 7 6.500 3 10 2.200c3.500-.7 4.400 2.600 3.700 5.600C15.500 6.500 16.500 3.700 19.500 4.500c3.300 1 2.500 5.700-1 6.800 2.700.7 5 3 3.500 5.700-1.500 2.500-5 1.800-6.200-.7-.6 3-2 6-5.300 5.500-3.200-.5-3.500-3.400-2.600-5.500-1.500.9-3.200 1-4.400-.3z"/><path d="M8.500 11c1.500 1 2.200 2.500 2 4.500M13.700 8.500c0 1.500.8 2.500 2.300 3" fill="none" stroke="var(--sela)" stroke-width="1.300" stroke-linecap="round"/></symbol>' +
    '<symbol id="wk-telang" viewBox="0 0 24 24"><path d="M12 23C4.500 20 1 13.500 2.700 7.500 4 3 8.500 1.500 12 4c3.500-2.500 8-1 9.300 3.500C23 13.500 19.500 20 12 23z"/><path d="M12 18.500c-3.200-2-4.300-5-3.300-7.500 1-2.300 5.600-2.300 6.600 0 1 2.500-.1 5.500-3.300 7.500z" fill="var(--sela)"/><path d="M12 11v5" ' + garis + '/></symbol>' +
    '<symbol id="wk-traktir" viewBox="0 0 24 24"><path d="M6 7h10.500v3.700a5.250 5.250 0 0 1-10.500 0z"/><path d="M16.500 8.300h1.200a2.200 2.200 0 0 1 0 4.400h-1.500M9 2.200c-1 1.200 1 1.9 0 3.100M13 2.200c-1 1.200 1 1.900 0 3.100M2.500 17.500h19M5.500 20c3.500 2.300 9.500 2.300 13 0" ' + garis + '/></symbol>' +
    '<symbol id="wk-es" viewBox="0 0 24 24"><g transform="rotate(-62 8 9)"><path d="M3.500 2.500h10l-1.300 12.500H4.800z" ' + garis + '/><path d="M4.300 9h8.400l-.6 5.500H4.900z"/></g><rect x="14" y="11.500" width="5" height="5" rx="1" transform="rotate(20 16.500 14)"/><rect x="9.500" y="16" width="5" height="5" rx="1" transform="rotate(-14 12 18.500)"/><rect x="17.200" y="18" width="4.500" height="4.500" rx="1" transform="rotate(38 19.400 20.200)"/></symbol>' +
    '<symbol id="wk-tukar" viewBox="0 0 24 24"><rect x="3" y="5" width="9.500" height="14" rx="1.800" transform="rotate(-16 7.700 12)" ' + garis + '/><rect x="11.500" y="5" width="9.500" height="14" rx="1.800" transform="rotate(16 16.200 12)"/><path d="M7 3.200c3-2 7-2 10 0M17 21c-3 2-7 2-10 0" ' + garis + '/></symbol>' +
    '<symbol id="wk-racikan" viewBox="0 0 24 24"><path d="M2.500 13h19a9.500 9.500 0 0 1-5 7.500v1.700h-9v-1.700a9.500 9.500 0 0 1-5-7.500z"/><path d="M5 5.500c1.800 2 2 4.500 0 5s-1.800-3 0-5z" fill="#C8323A"/><path d="M9.700 1.500c1.800 2 2 4.500 0 5s-1.800-3 0-5z" fill="#5FA04E"/><path d="M14.400 5c1.800 2 2 4.500 0 5s-1.800-3 0-5z" fill="#EBB02D"/><path d="M19 1.500c1.800 2 2 4.500 0 5s-1.800-3 0-5z" fill="#4D74D6"/></symbol>' +
    '<symbol id="wk-empat" viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="5.200" r="4.300" fill="#C8323A"/><circle cx="18.800" cy="12" r="4.300" fill="#5FA04E"/><circle cx="12" cy="18.800" r="4.300" fill="#EBB02D"/><circle cx="5.200" cy="12" r="4.300" fill="#4D74D6"/></g></symbol>' +
    '<symbol id="wk-lewati" viewBox="0 0 24 24"><path d="M2.500 14C4 3.500 18 3.500 20.500 12.500M22.500 7l-1.800 6.300-6-2.300" fill="none" stroke="currentColor" stroke-width="2.700" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.500 15h9v2.500a4.500 4.500 0 0 1-9 0z"/><path d="M15.500 16h.8a1.500 1.500 0 0 1 0 3H15" fill="none" stroke="currentColor" stroke-width="1.500"/></symbol>' +
    '<symbol id="wk-balik" viewBox="0 0 24 24"><path d="M18.500 21.500V9.500a6 6 0 0 0-12 0V19M1.800 14.300l4.700 5.200 4.700-5.200" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="wk-putar" viewBox="0 0 24 24"><path d="M4 9.500A8.700 8.700 0 0 1 19.500 7.500M20 14.500A8.700 8.700 0 0 1 4.500 16.500M20.500 2.500v5.500H15M3.500 21.500V16H9" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="wk-lonceng" viewBox="0 0 24 24"><path d="M3.500 17a8.500 8.500 0 0 1 17 0z"/><rect x="1.500" y="18.500" width="21" height="3" rx="1.500"/><rect x="10.700" y="5" width="2.600" height="4"/><rect x="8.800" y="3" width="6.400" height="2.800" rx="1.400"/></symbol>' +
    '<symbol id="wk-cangkir" viewBox="0 0 24 24"><path d="M3.500 10h13.500v3.500a6.750 6.750 0 0 1-13.500 0z"/><path d="M17 11.500h1.300a2.400 2.400 0 0 1 0 4.800H16M2.500 22h15.500M8 3c-1.200 1.600 1.200 2.600 0 4.400M12.500 3c-1.200 1.600 1.200 2.600 0 4.400" ' + garis + '/></symbol>' +
    '<symbol id="wk-teko" viewBox="0 0 24 24"><path d="M6.500 9.500h9.500c3 2.500 3 8-.5 10.500h-8.500c-3.500-2.500-3.500-8-.5-10.500z"/><circle cx="11.200" cy="5.200" r="1.600"/><path d="M7.500 9.200a3.800 2.600 0 0 1 7.400 0M17.600 13l4-3.600v3.200M5 12H3.800a2.300 2.300 0 0 0 0 4.600h1.400" ' + garis + '/></symbol>' +
    '<symbol id="wk-lampion" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3M10 20.500v2M14 20.500v2" ' + garis + '/></symbol></svg>');
  var pakai = function (n, kelas) { return '<svg class="' + (kelas || "") + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#wk-' + n + '"/></svg>'; };
  // Kartu angka: kertas krem berisi teh separuh. Kartu aksi: tehnya penuh.
  var OMBAK = '<svg class="wk-teh" viewBox="0 0 60 84" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40c10-7 20-7 30 0s20 7 30 0v44H0z"/></svg>';
  // Kartu khusus: simbol di sudut kiri (tetap terlihat saat bertumpuk), simbol besar, lalu nama kedainya di bawah.
  function muka(c) {
    var j = I.jenis(c), r = I.rasa(c), kelas = '<span class="wk-muka wk-r' + (r < 0 ? "x" : r), lambang = r < 0 ? "" : pakai(LAMBANG[r], "wk-j");
    if (j === "angka") return kelas + '">' + OMBAK + '<span class="wk-sudut"><b>' + I.angka(c) + "</b>" + lambang + "</span>" + pakai(LAMBANG[r], "wk-isi") + "</span>";
    var plus = PLUS[j], sudut = plus ? "<b>" + plus + "</b>" : pakai(j === "racikan" ? "empat" : j, "wk-j wk-ja");
    return kelas + ' wk-aksi"><span class="wk-sudut">' + sudut + (j === "hujan" ? pakai("empat", "wk-j") : lambang) + "</span>" + (plus ? '<span class="wk-isi wk-plus">' + pakai("es") + "<b>" + plus + "</b></span>" : pakai(j, "wk-isi")) + '<span class="wk-nama">' + AKSI[j].replace(" ", "<br>") + "</span></span>";
  }

  /* ---------- kata ---------- */
  function namaKartu(c) { var j = I.jenis(c), r = I.rasa(c); return j === "angka" ? WARNA[r] + " " + I.angka(c) : AKSI[j] + (PLUS[j] ? " " + PLUS[j] : "") + (r < 0 ? "" : " " + WARNA[r]); }
  function daftarKartu(kk) { return kk.map(namaKartu).join(", "); }
  function pemainKe(p) { return G.s.n === 3 && p === 2 ? 3 : p; } // bertiga: yang di kiri tetap Lampion
  var nama = function (p) { return !p ? "Kamu" : jauh() ? G.nama[p] : LAWAN[pemainKe(p)].nama; };
  var namaO = function (p) { return p ? nama(p) : "kamu"; };
  function puncak() { return G.s.buang[G.s.buang.length - 1]; }
  function balasan() { return I.jenis(puncak()) === "hujan" ? "+4" : G.s.mode === "santai" ? "+2 atau +4" : "+2"; }
  function teksCocok() {
    var s = G.s, a = puncak(), j = I.jenis(a);
    if (s.tumpah) return s.giliran ? nama(s.giliran) + " membalas atau ambil " + s.tumpah : "Balas dengan " + balasan() + ", atau ambil " + s.tumpah;
    return "Cocok: " + WARNA[s.rasa] + (j === "angka" ? " atau angka " + I.angka(a) : I.rasa(a) < 0 ? "" : " atau kartu " + (PLUS[j] || AKSI[j]));
  }
  function teksGiliran() {
    var s = G.s;
    if (jauh() && G.v.meja.jendela && s.lupa === 0) return "Kartumu tinggal satu. Pencet bel!";
    if (jauh() && G.v.meja.jendela && s.lupa > 0) return nama(s.lupa) + " tinggal satu dan belum pencet bel. Pencet!";
    if (s.giliran) return "Giliran " + nama(s.giliran);
    if (s.diambil >= 0) return "Dapat " + namaKartu(s.diambil) + ", cocok! Keluarkan atau simpan.";
    if (s.tumpah) return bisa.length ? "Kamu kena! Oper terus dengan " + balasan() + "." : "Kamu tidak punya " + balasan() + ". Tekan Ambil " + s.tumpah + ".";
    return bisa.length ? "Giliranmu. Kartu yang terangkat bisa keluar." : "Belum ada yang cocok. Tekan Ambil.";
  }
  function teksPilih() {
    var c = pilih[0], j = c == null ? "" : I.jenis(c);
    if (!j) return "";
    if (pilih.length > 1) return "Pesanan Ganda, " + pilih.length + " kartu. Warna berikutnya: " + WARNA[I.rasa(pilih[pilih.length - 1])] + ".";
    if (j === "angka") return namaKartu(c) + (G.s.mode !== "santai" && G.s.tangan[0].some(function (x) { return x !== c && I.angka(x) === I.angka(c); }) ? ". Angka " + I.angka(c) + " yang lain boleh ikut." : ".");
    var ke = nama(I.sesudah(G.s, 0));
    return { hujan: "Hujan Es: " + ke + " ambil " + (G.s.tumpah + I.CONFIG.hujanAmbil) + ", dan kamu pilih warnanya.", lewati: "Antre Dulu: " + ke + " kehilangan giliran.", balik: G.s.n === 2 ? "Aduk Balik: giliran kembali ke kamu." : "Aduk Balik: arah giliran berbalik.",
      traktir: "Traktir: beri satu kartumu ke pemain pilihanmu.", es: "Es Tumpah: " + ke + " ambil " + (G.s.tumpah + I.CONFIG.esAmbil) + ", kecuali bisa membalas.", tukar: "Tukar Meja: tukar semua kartumu dengan satu pemain.", racikan: "Racikan Koki: kamu yang pilih warna berikutnya." }[j];
  }
  function teksAlasan(a) {
    return { giliran: "Tunggu giliranmu dulu, ya.", kosong: "Pilih kartunya dulu, baru tekan Keluarkan.", beda: "Belum cocok. " + teksCocok().replace("Cocok:", "Cari") + ".", ganda: "Pesanan Ganda hanya untuk angka yang sama.",
      diambil: "Yang boleh keluar hanya kartu yang baru kamu ambil.", es: "Yang ini hanya bisa dibalas dengan " + balasan() + ".", "tukar-akhir": "Tukar Meja tidak boleh jadi kartu terakhir. Tekan Ambil.", "traktir-akhir": "Kartu terakhirmu tidak bisa ditraktirkan. Keluarkan yang lain dulu.",
      jendela: "Sebentar, masih menunggu bel.", tamat: "Permainannya sudah selesai.", bel: "Bel dipakai saat kartumu tinggal satu, atau saat ada yang lupa." }[a] || "Kartu itu belum bisa keluar.";
  }

  // Sebab-akibat kartu khusus. Pertama kali untuk pemain ini: kalimatnya bertahan lebih lama dan ditandai, permainan tetap jalan.
  function teksAksi(p, j, o, ke) { // ke = yang kena; keadaannya sudah sesudah kartu keluar
    var s = G.s, awal = AKSI[j] + (p ? " dari " + nama(p) : "") + "! ", K = nama(ke), warna = " Warnanya jadi " + WARNA[s.rasa] + ".";
    if (j === "es" || j === "hujan") return (j === "hujan" ? AKSI[j] + "! " : awal) + K + " ambil " + s.tumpah + (s.mode === "santai" ? " dan dilewati" : "") + "." + (j === "hujan" ? warna : "");
    if (j === "lewati" || (j === "balik" && s.n === 2)) return awal + K + " dilewati, giliran " + (s.giliran ? nama(s.giliran) : "kembali ke kamu") + ".";
    if (j === "balik") return awal + "Arahnya berbalik, " + (s.giliran ? "giliran " + nama(s.giliran) : "sekarang giliranmu") + ".";
    if (j === "racikan") return awal + warna.trim();
    if (j === "tukar") return awal + nama(p) + " dan " + namaO(ke) + " bertukar semua kartu.";
    return awal + K + " dapat " + (o.beri >= 0 && (!p || !ke) ? namaKartu(o.beri) : "satu kartu") + ".";
  }
  var kenal = "", hKenal = 0;
  function kenalkan(j, teks) {
    var k = R.muat(K_KENAL) || {}; if (k[j]) return; k[j] = 1; R.simpan(K_KENAL, k); lupakan(); kenal = teks;
    hKenal = setTimeout(function () { lupakan(); if (G && view === "main" && !sibuk) kabar(); }, 6500);
  }
  function lupakan() { clearTimeout(hKenal); kenal = ""; var e = id("wk-pesan"); if (e) e.classList.remove("wk-kenal"); }

  /* ---------- simpan ---------- */
  // Mode bawaan: yang pernah main sebelum ada Santai tetap di Lengkap; pemain baru mulai dari Santai.
  var LAMA = (function () { var s = R.muat(K_SIMPAN); return !!s && s.mode !== "santai" || Object.keys(R.muat(K_REKOR) || {}).some(function (k) { return k.slice(0, 2) !== "s-"; }); })(); // pernah main sebelum ada Santai
  function atur() { var a = R.muat(K_ATUR) || {}; return { mode: MODE.hasOwnProperty(a.mode) ? a.mode : LAMA ? "lengkap" : "santai", n: a.n === 3 ? 3 : 4, urut: a.urut === "angka" ? "angka" : "rasa" }; }
  function simpan() { if (G && !jauh() && !G.belajar && !G.s.tamat) { var d = I.keSimpanan(G.s); d.level = G.level; R.simpan(K_SIMPAN, d); } }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN), s = d && Object.prototype.hasOwnProperty.call(LEVEL, d.level) ? I.dariSimpanan(d) : null; // diputar ulang dari kocokan: rusak atau diubah = null
    return s && !s.tamat ? { s: s, level: d.level } : null;
  }

  /* ---------- lobi ---------- */
  function lobi() {
    view = "lobi"; sesi++; sibuk = false; G = null; pilih = []; clearInterval(jamJauh); if (ON) ON.tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), lanjut = "";
    var rk = a.mode === "santai" ? "s-" : ""; // menang dan main dihitung per mode
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' + MODE[d.s.mode][0] + ", " + LEVEL[d.level] + ", lawan " + (d.s.n - 1) + " · kartumu sisa " + d.s.tangan[0].length + "</span></button></div>";
    var KET = { mudah: "Lawan asal cocok dan sering lupa bel.", sedang: "Lawan mulai mengatur pesanan.", sulit: "Lawan pandai menyimpan kartu aksi dan jarang lupa bel." };
    var tombol = Object.keys(LEVEL).map(function (k) {
      var r = rek[rk + k];
      return '<button type="button" class="btn" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + "</b><span>" + KET[k] + (r && r.main > 0 ? " Menang " + (+r.menang || 0) + " dari " + (+r.main) + "." : "") + "</span></button>";
    }).join("");
    var jumlah = [3, 4].map(function (n) { return '<button type="button" class="btn ghost sm" data-aksi="jumlah" data-n="' + n + '" aria-pressed="' + (a.n === n) + '">' + (n - 1) + " lawan</button>"; }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut + tombolMode(a.mode) +
      '<h2 id="wk-a1">Berapa lawan?</h2><div class="gm-alat wk-jumlah" role="group" aria-labelledby="wk-a1">' + jumlah + "</div>" +
      '<h2>Lawan komputer</h2><div class="gm-pilih">' + tombol + "</div>" + (ON ? '<div class="gm-pilih" id="wk-online"><h2>Main online</h2><button type="button" class="btn" data-ruang="pilih"><b>Dari HP masing-masing</b><span>2 sampai 4 orang, boleh beda tempat. Ajak teman lewat WhatsApp.</span></button></div>' : "") +
      '<button type="button" class="btn ghost sm" data-aksi="tampilan">Tampilan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>';
    if (ON) segarOnline();
    // Pertama kali buka: langsung belajar di meja. Tamu yang diajak teman tidak dihalangi.
    if (!R.muat(K_TUTOR) && !LAMA && !undangan && !(ON && ON.undangan())) mulaiBelajar();
  }
  function tombolMode(mode) {
    return '<div class="gm-pilih wk-mode" role="group" aria-labelledby="wk-a0"><h2 id="wk-a0">Mode main</h2>' + Object.keys(MODE).map(function (m) { return '<button type="button" class="btn ghost" data-aksi="mode" data-mode="' + m + '" aria-pressed="' + (m === mode) + '"><b>' + MODE[m][0] + "</b><span>" + MODE[m][1] + "</span></button>"; }).join("") + "</div>";
  }
  function mulaiBelajar() { R.simpan(K_TUTOR, 1); G = { s: I.belajar(), level: "mudah", belajar: { i: 0 } }; pesan = ""; bukaMain(true); }
  // Belum dipasang di server = tombolnya hilang. Masih punya ruang atau baru diajak = jalan pintas ke ruang itu.
  function segarOnline() {
    var tanda = sesi; ON.cek().then(function (h) {
      var kotak = id("wk-online"), k = h.ruang ? h.ruang.kode : h.siap ? ON.undangan() : ""; if (tanda !== sesi || !kotak) return;
      if (h.belum) return kotak.remove();
      if (!k) return;
      var b = R.el("button", "btn gold"); b.type = "button"; b.dataset.ruang = "kembali"; b.dataset.kode = k;
      b.append(R.el("b", "", (h.ruang ? "Kembali ke ruang " : "Masuk ruang ") + k), R.el("span", "", h.ruang ? (h.ruang.status === "main" ? "Permainannya masih jalan." : "Kursimu masih ada.") : "Ajakan temanmu tadi.")); kotak.insertBefore(b, kotak.children[1]);
    });
  }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  function mainBaru(level, n, mode) { R.gerbang(ID).then(function (boleh) { if (!boleh) return; G = { s: I.bagi(benihBaru(), n, mode || atur().mode), level: level }; pesan = ""; simpan(); bukaMain(true); }); }
  function mulai(level) {
    if (muatSimpan()) R.tanya("Permainan yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mainBaru(level, atur().n); });
    else mainBaru(level, atur().n);
  }

  /* ---------- meja ---------- */
  function bukaMain(baru) {
    view = "main"; sesi++; sibuk = true; pilih = []; belLihat = -1; elK = {}; lebarTangan = 0; sibuk0 = true;
    alamat(jauh() ? G.v.ruang.kode : "");
    if (SMJ) { if (jauh()) SMJ.meja(ID, G.v.ruang.kode, G.ke); else SMJ.meja(); }
    var s = G.s, orang = "", panah = "", i;
    for (i = 0; i < s.n; i++) orang += '<li class="wk-kursi wk-k-' + TEMPAT[s.n][i] + '" data-p="' + i + '">' + (i ? '<span class="wk-muka-orang"></span>' : "") +
      '<b></b><span class="wk-jml" role="img"><i aria-hidden="true"></i><span></span></span><em class="wk-tanda" hidden></em></li>';
    for (i = 0; i < 4; i++) panah += '<svg class="wk-panah wk-panah' + i + '" data-dari="' + PANAH[s.n][i] + '" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 34C22 34 34 24 34 9"/><path d="M27 15l7-8 5 9"/></svg>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="wk-mainan' + (G.belajar ? " wk-belajar" : "") + '" id="wk-mainan"><section class="card gm-hasil" id="wk-hasil" hidden></section>' +
      '<div class="wk-bingkai" id="wk-bingkai"><div class="wk-meja' + (jauh() ? " wk-jauh" : "") + '" id="wk-meja">' + [0, 1, 2, 3].map(function (r) { return '<i class="wk-cahaya wk-r' + r + '" aria-hidden="true"></i>'; }).join("") + panah +
      '<ul class="wk-daftar" aria-label="Pemain, berlawanan jarum jam">' + orang + "</ul>" +
      '<div class="wk-tumpukan" id="wk-tumpukan" role="img"><i></i><i></i><i></i></div><div class="wk-buang" id="wk-buang" role="img"></div><span class="wk-rasa" id="wk-rasa" aria-hidden="true"></span><p class="wk-seru" id="wk-seru" aria-hidden="true"></p></div></div>' +
      '<div class="wk-sisi" id="wk-sisi"><div class="wk-kabar"><p class="wk-cocok" id="wk-cocok"></p><p class="wk-pesan small" id="wk-pesan"></p></div>' + (jauh() ? '<p class="wk-putus" id="wk-putus" role="status" hidden>Sinyalmu terputus. Sedang menyambung lagi.</p><button type="button" class="btn gold" id="wk-hadir" data-aksi="hadir" hidden><b>Aku kembali</b><span class="gm-ket">Komputer sedang menggantikanmu.</span></button>' : "") +
      '<div class="wk-tangan" id="wk-tangan" role="group" aria-label="Kartumu"></div>' +
      '<div class="wk-utama"><button type="button" class="btn ghost" data-aksi="ambil">Ambil</button><button type="button" class="btn gold" data-aksi="keluarkan">Keluarkan</button><button type="button" class="btn ghost wk-bel" id="wk-bel" data-aksi="bel" aria-label="Bel Kedai">' + pakai("lonceng") + "<span>Bel</span></button></div>" + (jauh() ? '<div class="wk-reaksi" id="wk-reaksi" role="group" aria-label="Kirim reaksi">' + ON.REAKSI.map(function (t, n) { return '<button type="button" class="btn ghost sm" data-aksi="reaksi" data-n="' + n + '">' + t + "</button>"; }).join("") + "</div>" : "") +
      (G.belajar ? '<button type="button" class="btn ghost sm" data-aksi="lobi">Lewati, aku sudah bisa</button></div></div>' : '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button><button type="button" class="btn ghost sm" data-aksi="urutkan"></button>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' + (jauh() ? '<button type="button" class="btn ghost sm" data-ruang="keluar">Keluar</button>' : '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button>') + "</div></div></div>");
    elMeja = id("wk-meja"); elBuang = id("wk-buang"); elTangan = id("wk-tangan"); elKursi = [].slice.call(app.querySelectorAll(".wk-kursi")); namai();
    taruhSet(0, s.buang.slice(-1), false); if (!G.belajar) R.catat(ID); segar();
    R.paskan(function () { var u = app.querySelector(".wk-utama"); if (u && u.getBoundingClientRect().bottom > innerHeight) id("wk-mainan").scrollIntoView({ block: "start" }); });
    var tanda = sesi, jeda = baru && gerak() ? bagikan() : 0;
    tunggu(jeda).then(function () { if (tanda === sesi) proses(); });
  }
  // Nama lewat textContent: online, namanya diketik member lain.
  function namai() {
    elKursi.forEach(function (e, p) {
      e.querySelector("b").textContent = nama(p); if (!p) return;
      var k = jauh() && kursi(G.v, p), o = e.querySelector(".wk-muka-orang");
      if (!k || k.komputer) o.innerHTML = pakai(ikon(p)); else o.textContent = Array.from(k.nama)[0].toUpperCase();
      e.classList.toggle("wk-otomatis", !!k && k.otomatis);
    });
  }
  function ikon(p) { return jauh() ? ["teko", "cangkir", "lampion", "teko"][kursi(G.v, p).kursi || 0] : LAWAN[pemainKe(p)].ikon; }
  function bagikan() {
    var n = G.s.n, i;
    for (i = 0; i < n * 4; i++) terbang(null, i % n, i * 55);
    [].forEach.call(elTangan.children, function (k, j) { k.style.setProperty("--i", j); k.classList.add("wk-bagi"); });
    R.Bunyi.bagi(6, 110);
    tunggu(1300).then(function () { app.querySelectorAll(".wk-bagi").forEach(function (k) { k.classList.remove("wk-bagi"); }); });
    return 1200;
  }
  function arah(p) { var a = p == null ? [0, 0] : ARAH[G.s.n][p]; return [a[0] * elMeja.clientWidth * .42, a[1] * elMeja.clientHeight * .46]; }

  /* ---------- efek meja: elemen sekali pakai, dibuang sesudah geraknya selesai ---------- */
  function sekali(kelas, v, jeda, isi) {
    if (!gerak()) return;
    var e = R.el("i", kelas); e.setAttribute("aria-hidden", "true"); if (isi) e.innerHTML = isi;
    Object.keys(v).forEach(function (k) { e.style.setProperty("--" + k, v[k]); }); e.style.animationDelay = (jeda || 0) + "ms";
    e.addEventListener("animationend", function (x) { if (x.target === e) e.remove(); }); elMeja.appendChild(e);
  }
  function terbang(dari, ke, jeda, isi) { // kartu tertutup (atau terbuka bila isi ada) dari kursi / tumpukan ke kursi
    var a = arah(dari), b = arah(ke); if (dari == null) a = [-38, 0];
    sekali("wk-lempar" + (isi ? " wk-buka" : ""), { sx: a[0] + "px", sy: a[1] + "px", dx: b[0] + "px", dy: b[1] + "px" }, jeda, isi);
  }
  // +2 dan +4: angkanya terbang ke kursi yang kena, es berhamburan di belakangnya.
  function efekEs(ke) {
    var b = arah(ke), i, x = { dx: b[0] + "px", dy: b[1] + "px" };
    sekali("wk-hantam", x, 40, "<b>+" + G.s.tumpah + "</b>");
    for (i = 0; i < 12; i++) sekali("wk-kubus", { sx: 30 + i % 3 * 8 + "px", dx: b[0] + (i * 37 % 60 - 30) + "px", dy: b[1] + (i * 23 % 44 - 22) + "px", tinggi: -34 - i * 13 % 40 + "px", p: (i % 2 ? 1 : -1) * (120 + i * 31) + "deg" }, 80 + i * 14);
    sekali("wk-percikan", x, 400);
    tunggu(420).then(function () { if (elKursi[ke] && gerak()) ulangKelas(elKursi[ke], "wk-basah"); });
    for (i = 0; i < 4; i++) setTimeout(R.Bunyi.taruh, 160 + i * 80, 7 - i);
  }
  // Antre Dulu: tandanya melompati kursi yang dilewati, dan kursinya bertulisan Lewat (juga tanpa gerak).
  function efekLewati(p, ke, akhir) {
    var a = arah(p), m = arah(ke), b = arah(akhir), tanda = sesi, g = G; G.lewat = ke;
    sekali("wk-loncat", { sx: a[0] + "px", sy: a[1] + "px", mx: m[0] + "px", my: m[1] - 30 + "px", dx: b[0] + "px", dy: b[1] + "px" }, 60, pakai("lewati")); [0, 1, 2].forEach(function (i) { setTimeout(R.Bunyi.taruh, 80 + i * 150, 4 + i); });
    setTimeout(function () { g.lewat = -1; if (tanda === sesi) segarKursi(); }, 1500);
  }
  // Aduk Balik: panah pinggir meja berputar (CSS .wk-terbalik), panah besar di tengah ikut memutar ke arah baru.
  function efekBalik() { sekali("wk-putaran", { p: G.s.arah < 0 ? "200deg" : "-200deg", c: G.s.arah < 0 ? 1 : -1 }, 40, pakai("putar")); R.Bunyi.bagus(); }
  function efekTukar(p, q) {
    var a = arah(p), b = arah(q), kipas = "<b></b><b></b><b></b><b></b>";
    // dua tangan bersilang: sedikit melengkung ke sisi yang berlawanan
    [[a, b, 1], [b, a, -1]].forEach(function (x) {
      var mx = (x[0][0] + x[1][0]) / 2 + (x[1][1] - x[0][1]) * .28 * x[2], my = (x[0][1] + x[1][1]) / 2 - (x[1][0] - x[0][0]) * .16 * x[2];
      if (Math.abs(mx) + Math.abs(my) < 24) my -= 40 * x[2];
      sekali("wk-kipas", { sx: x[0][0] + "px", sy: x[0][1] + "px", mx: mx + "px", my: my + "px", dx: x[1][0] + "px", dy: x[1][1] + "px" }, 40, kipas);
    });
    [0, 1, 2, 3, 4].forEach(function (i) { setTimeout(R.Bunyi.taruh, 80 + i * 110, i % 2 ? 6 : 1); });
  }
  function efekRacikan(r) {
    for (var i = 0; i < 16; i++) { var u = i / 16 * 6.283, j = 60 + i * 29 % 46; sekali("wk-tetes wk-r" + (i % 4), { dx: 30 + Math.cos(u) * j + "px", dy: Math.sin(u) * j * .8 + "px" }, 60 + i * 6); }
    sekali("wk-siram wk-r" + r, {}, 40);
  }
  function seru(teks, besar) { var e = id("wk-seru"); e.textContent = teks; e.className = "wk-seru" + (besar ? " wk-besar" : ""); ulangKelas(e, "wk-muncul"); }
  function getarMeja() { if (gerak()) ulangKelas(id("wk-bingkai"), "wk-getar"); }

  /* ---------- kartu di meja ---------- */
  function taruhSet(p, kk, baru) {
    var a = arah(p), n = kk.length, tw = parseFloat(getComputedStyle(elMeja).getPropertyValue("--tw")), l = n > 1 ? Math.min(15, (elMeja.clientWidth / 2 - 82 - tw) / (n - 1)) : 0;
    var lama = elBuang.querySelectorAll(".wk-set"); lama.forEach(function (x, i) { if (i < lama.length - 1) x.remove(); else x.className = "wk-set wk-lapis"; });
    var e = R.el("div", "wk-set wk-atas" + (baru ? " wk-baru" : ""));
    e.style.setProperty("--dx", a[0] - 30 + "px"); e.style.setProperty("--dy", a[1] + "px"); e.style.setProperty("--l", Math.max(5, l).toFixed(1) + "px"); e.style.setProperty("--putar", (puncak() % 7) - 3 + "deg");
    e.innerHTML = kk.map(function (c, i) { return '<span class="wk-letak" style="--i:' + i + '">' + muka(c) + "</span>"; }).join(""); elBuang.appendChild(e);
  }

  /* ---------- tangan: satu baris bila tiap kartu masih terlihat 27 px, kalau tidak dua atau tiga baris ---------- */
  function urutTangan() {
    var k = atur().urut === "angka" ? function (c) { return (I.angka(c) || 10) * 1000 + c; } : function (c) { return I.rasa(c) < 0 ? 9000 + c : I.rasa(c) * 1000 + c; };
    return G.s.tangan[0].slice().sort(function (x, y) { return k(x) - k(y); });
  }
  function tataTangan() {
    var a = urutTangan(), L = elTangan.clientWidth, kw = parseFloat(getComputedStyle(elTangan).getPropertyValue("--kw")), kt = kw * 1.4, n = a.length, muat = Math.floor((L - kw) / 27) + 1;
    var baris = Math.max(1, Math.ceil(n / muat)), per = Math.ceil(n / baris), aktifEl = document.activeElement, jarak = Math.max(53, kt * .62); // baris atas tetap terlihat 44 px walau baris bawah terangkat
    Object.keys(elK).forEach(function (c) { if (a.indexOf(+c) < 0) { elK[c].remove(); delete elK[c]; } });
    // Tinggi tangan tidak menyusut saat kartu berkurang, supaya tombol di bawahnya tidak bergeser di tengah permainan.
    if (lebarTangan !== L) { lebarTangan = L; tinggiTangan = kt + (L < 330 ? jarak : 0); }
    var isi = kt + (baris - 1) * jarak; tinggiTangan = Math.max(tinggiTangan, isi); elTangan.style.height = Math.ceil(20 + tinggiTangan) + "px";
    a.forEach(function (c, i) {
      var e = elK[c], baru = !e;
      if (baru) { e = elK[c] = R.el("button", "wk-kartu"); e.type = "button"; e.dataset.c = c; e.innerHTML = '<span class="wk-dalam">' + muka(c) + "</span>"; if (!sibuk0) { e.classList.add("wk-datang"); setTimeout(function () { e.classList.remove("wk-datang"); }, 1500); } }
      if (elTangan.children[i] !== e) elTangan.insertBefore(e, elTangan.children[i] || null);
      var b = Math.floor(i / per), k = i % per, m = Math.min(per, n - b * per), langkah = Math.min(kw * .82, m > 1 ? (L - kw) / (m - 1) : 0), x = (L - kw - langkah * (m - 1)) / 2 + k * langkah;
      e.style.transform = "translate(" + x.toFixed(1) + "px," + (18 + (tinggiTangan - isi) / 2 + b * jarak).toFixed(1) + "px)"; e.style.zIndex = i + 1;
    });
    if (aktifEl && aktifEl !== document.activeElement && aktifEl.isConnected) aktifEl.focus({ preventScroll: true });
  }
  var sibuk0 = true; // true selama tangan pertama kali digambar: kartu tidak perlu bergaya "baru datang"
  function segarTangan() {
    var giliranku = !G.s.tamat && G.s.giliran === 0 && !sibuk, an = pilih.length ? I.angka(pilih[0]) : 0, teman = giliranku && an > 0 ? I.bisa(G.s, 0) : [];
    Object.keys(elK).forEach(function (c) {
      var e = elK[c]; c = +c; var naik = pilih.indexOf(c) >= 0, ikut = teman.indexOf(c) >= 0 && I.angka(c) === an, ada = giliranku && (bisa.indexOf(c) >= 0 || ikut);
      e.classList.toggle("wk-naik", naik); e.classList.toggle("wk-bisa", ada && !naik); e.classList.toggle("wk-redup", giliranku && !ada && !naik); e.classList.toggle("wk-teman", ikut && !naik);
      e.classList.toggle("wk-tutup", pilih.length > 1 && pilih[pilih.length - 1] === c);
      e.setAttribute("aria-pressed", naik ? "true" : "false"); e.setAttribute("aria-label", namaKartu(c) + (giliranku ? ada ? ", bisa keluar" : ", belum cocok" : ""));
    });
    var k = app.querySelector('[data-aksi="keluarkan"]'), l = app.querySelector('[data-aksi="ambil"]'), siap = giliranku && I.sah(G.s, 0, pilih).ok, perlu = giliranku && !bisa.length;
    k.classList.toggle("wk-siap", siap); k.classList.toggle("wk-belum", !siap); // tetap bisa ditekan: alasannya dijelaskan
    k.textContent = pilih.length > 1 ? "Keluarkan " + pilih.length : "Keluarkan";
    l.disabled = !giliranku; l.textContent = giliranku && G.s.diambil >= 0 ? "Simpan" : giliranku && G.s.tumpah ? "Ambil " + G.s.tumpah : "Ambil"; l.classList.toggle("gold", perlu); l.classList.toggle("ghost", !perlu);
    if (!G.belajar) { app.querySelector('[data-aksi="petunjuk"]').disabled = !giliranku; app.querySelector('[data-aksi="urutkan"]').textContent = atur().urut === "angka" ? "Urutkan warna" : "Urutkan angka"; }
    segarBel(); tunjuk();
  }
  // Bel menyala: kartumu tinggal satu / akan tinggal satu, atau (selain Sulit) ada lawan yang lupa.
  function segarBel() {
    var s = G.s, b = id("wk-bel"), siapkan = !sibuk && !s.tamat && s.giliran === 0 && !s.siap && pilih.length && I.sah(s, 0, pilih).ok && s.tangan[0].length - pilih.length - (I.jenis(pilih[0]) === "traktir" ? 1 : 0) === 1;
    b.classList.toggle("wk-panggil", !s.tamat && (s.lupa === 0 || !!siapkan || (s.lupa > 0 && G.level !== "sulit"))); b.classList.toggle("wk-aman", s.siap && s.giliran === 0);
    b.setAttribute("aria-label", "Bel Kedai" + (s.siap && s.giliran === 0 ? ", sudah dibunyikan" : ""));
  }
  function segarKursi() {
    var s = G.s;
    elKursi.forEach(function (e, p) {
      var n = s.tangan[p].length, t = e.querySelector(".wk-tanda"), aktif = !s.tamat && s.giliran === p, j = e.querySelector(".wk-jml");
      j.lastChild.textContent = n; j.setAttribute("aria-label", n + " kartu");
      e.classList.toggle("wk-aktif", aktif); if (aktif) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current");
      e.classList.toggle("wk-dilewati", G.lewat === p); e.classList.toggle("wk-hampir", n > 0 && n < 3);
      t.textContent = s.pemenang === p ? "Habis!" : G.lewat === p ? "Lewat" : n === 1 && s.lupa !== p ? "Satu lagi!" : jauh() && p && kursi(G.v, p).otomatis ? "Pergi" : ""; t.hidden = !t.textContent;
    });
    elMeja.querySelectorAll(".wk-panah").forEach(function (e) { e.classList.toggle("wk-nyala", !s.tamat && (+e.dataset.dari + (s.arah < 0 ? 1 : 0)) % s.n === s.giliran); });
    elMeja.classList.toggle("wk-terbalik", s.arah < 0); elMeja.querySelector(".wk-daftar").setAttribute("aria-label", "Pemain, giliran " + (s.arah < 0 ? "searah" : "berlawanan") + " jarum jam");
  }
  function kabar() { id("wk-cocok").textContent = teksCocok(); var e = id("wk-pesan"); e.textContent = pesan || kenal || (G.belajar && !sibuk && teksBelajar()) || teksPilih() || teksGiliran(); e.classList.toggle("wk-kenal", !pesan && !!kenal); }
  /* ---------- ronde belajar: petunjuk di tempat ---------- */
  function langkahKini() { var a = G && G.belajar && I.NASKAH[G.belajar.i]; return a && !a.p && !sibuk && !G.s.tamat ? a : null; }
  function teksBelajar() {
    var a = langkahKini(); if (!a) return "";
    if (a.kk && pilih[0] === a.kk[0]) return "Sip. Sekarang tekan Keluarkan.";
    return { 0: "Kartu di meja biru. Ketuk kartumu yang biru juga.", 2: "Beda warna pun boleh, asal angkanya sama. Ketuk hijau 7.", 4: "Tidak ada yang hijau atau angka 3. Tekan Ambil.", 5: "Dapat hijau 5, cocok! Ketuk kartunya.",
      7: "Kartu +2 membuat Teko ambil 2 dan kehilangan giliran. Ketuk +2.", 9: "Kartumu tinggal dua. Pencet Bel sebelum mengeluarkan satu.", 10: "Bel aman. Sekarang ketuk kuning 1.", 12: "Tinggal satu! Ketuk kuning 8 dan kamu menang." }[G.belajar.i];
  }
  // Tanda panah menempel di kartu atau tombol yang dimaksud petunjuk.
  function tunjuk() {
    app.querySelectorAll(".wk-tunjuk").forEach(function (e) { e.classList.remove("wk-tunjuk"); }); var a = langkahKini(); if (!a) return;
    var e = a.kk && pilih[0] !== a.kk[0] ? elK[a.kk[0]] : app.querySelector('.wk-utama [data-aksi="' + (a.kk ? "keluarkan" : a.jenis) + '"]'); if (e) e.classList.add("wk-tunjuk");
  }
  // Selama belajar hanya langkah yang ditunjuk yang jalan. Mengembalikan true bila ketukan ini boleh diteruskan.
  function sesuai(jenis, c) {
    var a = langkahKini(), h; if (!G.belajar || (a && a.jenis === jenis && (c == null || c === a.kk[0]))) return true; if (!a) return false;
    h = c == null ? null : I.sah(G.s, 0, [c]); pesan = h && !h.ok ? teksAlasan(h.alasan) : "Itu nanti, ya. Ikuti yang ditunjuk panah dulu."; if (c != null) goyang([c]);
    kabar(); R.umumkan(pesan); pesan = ""; return false;
  }
  function segarRasa() {
    var r = G.s.rasa, e = id("wk-rasa"); e.className = "wk-rasa wk-r" + r; e.innerHTML = pakai(LAMBANG[r]);
    elMeja.querySelectorAll(".wk-cahaya").forEach(function (x, i) { x.classList.toggle("wk-nyala", i === r); });
  }
  function segar() {
    var s = G.s; bisa = I.bisa(s, 0).filter(function (c) { return I.sah(s, 0, [c]).ok; }); tataTangan(); sibuk0 = false; segarTangan(); segarKursi(); segarRasa(); kabar();
    elBuang.setAttribute("aria-label", "Kartu teratas: " + namaKartu(puncak()) + ". " + teksCocok()); id("wk-tumpukan").setAttribute("aria-label", "Tumpukan ambil, " + s.tumpukan.length + " kartu");
  }

  /* ---------- alur ---------- */
  function proses() {
    if (!G || view !== "main") return;
    if (jauh()) { G.gerak = false; return putarJauh(); }
    if (G.s.tamat) return selesai();
    if (G.s.lupa >= 0 && belLihat !== G.s.lupa) return jendelaBel();
    if (G.s.lupa < 0) belLihat = -1;
    var p = G.s.giliran, tanda = sesi;
    if (p === 0) { sibuk = false; segar(); R.Bunyi.tik(); R.umumkan((G.belajar ? teksBelajar() : teksGiliran()) + " " + teksCocok() + "."); return; }
    sibuk = true; segar();
    tunggu(gerak() ? 950 : 500).then(function () {
      if (tanda !== sesi || !G) return;
      var a = G.belajar ? I.NASKAH[G.belajar.i] : I.pikir(I.pandangan(G.s, p), G.level), h = a.bel ? I.bel(G.s, p) : { ok: false }, k = h.ok ? I.jalankan(h.s, p, a) : null;
      if (!k || !k.ok || k.s.tamat || k.s.tangan[p].length !== 1 || h.jenis !== "siap") return laku(p, a);
      G.s = h.s; simpan(); bunyikan(p, "siap"); return tunggu(gerak() ? 650 : 300).then(function () { if (tanda === sesi) laku(p, a); });
    });
  }
  // Ada yang lupa bel: jeda sebentar supaya sempat dipencet, lalu komputer lain mungkin memergoki. Tetap bisa ditegur sampai giliran berikut selesai.
  function jendelaBel() {
    var q = G.s.lupa, tanda = sesi, sisa = q ? 1900 : 3600, mata = -1, i; belLihat = q; sibuk = true; segar();
    for (i = 1; i < G.s.n; i++) if (i !== q && mata < 0 && Math.random() < I.CONFIG.tegur[G.level]) mata = i;
    if (q === 0) { pesan = "Kartumu tinggal satu. Pencet bel!"; kabar(); pesan = ""; R.umumkan("Kartumu tinggal satu. Pencet bel!"); R.Bunyi.salah(); }
    else if (G.level !== "sulit") { pesan = nama(q) + " tinggal satu dan lupa bel. Pencet!"; kabar(); pesan = ""; R.umumkan(nama(q) + " tinggal satu dan lupa bel."); }
    (function lihat() {
      tunggu(100).then(function () {
        if (tanda !== sesi || !G) return; sisa -= 100;
        if (G.s.lupa === q && sisa > 0) return lihat();
        if (G.s.lupa === q && mata > 0) tekanBel(mata);
        tunggu(G.s.lupa === q ? 0 : gerak() ? 1300 : 500).then(function () { if (tanda === sesi) proses(); });
      });
    })();
  }
  function bunyikan(p, jenis, q) {
    R.Bunyi.bagus(); setTimeout(R.Bunyi.bagus, 190); ulangKelas(id("wk-bel"), "wk-dering");
    var b = arah(p); [0, 160].forEach(function (t) { sekali("wk-gema", { dx: b[0] + "px", dy: b[1] + "px" }, t); });
    sekali("wk-lonceng", { dx: b[0] * .62 + "px", dy: b[1] * .55 + "px" }, 0, pakai("lonceng")); seru(jenis === "tegur" ? "Ketahuan!" : "Kring!");
    var teks = jenis === "tegur" ? nama(p) + " memergoki " + namaO(q) + " lupa bel. " + nama(q) + " ambil " + I.CONFIG.belAmbil + "." : jenis === "aman" ? "Pas! Belmu berbunyi sebelum ketahuan." : nama(p) + " membunyikan bel.";
    id("wk-pesan").textContent = teks; R.umumkan(teks); return teks;
  }
  function tekanBel(p) {
    if (jauh()) return kirimBel();
    var h = I.bel(G.s, p); if (!h.ok) { pesan = G.s.siap ? "Belmu sudah berbunyi. Keluarkan kartumu." : teksAlasan("bel"); kabar(); pesan = ""; R.umumkan(id("wk-pesan").textContent); return; }
    dengarBel(p, h);
  }
  function dengarBel(p, h) {
    G.s = h.s; simpan(); if (h.jenis === "tegur") { terbang(null, h.sasaran, 260); getarMeja(); }
    if (G.belajar) { G.belajar.i++; var tanda = sesi; tunggu(1100).then(function () { if (tanda === sesi) kabar(); }); }
    segar(); bunyikan(p, h.jenis, h.sasaran);
  }

  // Satu langkah beserta geraknya, lalu lanjut ke giliran berikutnya.
  function laku(p, a) {
    if (jauh()) return kirim(a);
    var h = I.jalankan(G.s, p, a);
    if (!h.ok) { pesan = teksAlasan(h.alasan); R.Bunyi.salah(); kabar(); pesan = ""; return; }
    if (G.belajar) G.belajar.i++;
    gerakkan(p, a, h);
  }
  // Gerak satu langkah yang sudah sah; h = jawaban inti.js, atau susunan yang sama dari kejadian server.
  function gerakkan(p, a, h) {
    var tanda = sesi, g = gerak(), jeda = 0, teks, o = a.o || {}, lama = G.s; lupakan();
    G.s = h.s; sibuk = true; pesan = ""; hapusPetunjuk(); simpan();
    pilih = jauh() && p ? milikku(pilih) : []; // online: kartu yang sudah disiapkan tidak hilang saat orang lain jalan
    if (a.jenis === "ambil") {
      h.kartu.forEach(function (_, i) { if (p) terbang(null, p, i * 110); setTimeout(R.Bunyi.taruh, i * 110, 3 - i % 4); });
      if (h.kocok) seru("Dikocok lagi!");
      teks = p ? nama(p) + " mengambil " + h.kartu.length + " kartu" : h.kartu.length === 1 && !h.es ? "Dapat " + namaKartu(h.kartu[0]) + (h.lanjut ? "" : ", belum cocok. Giliranmu lewat") : "Kamu mengambil " + h.kartu.length + " kartu";
      if (h.es && !h.lanjut) teks += p ? " dan kehilangan giliran" : ", giliranmu lewat";
      jeda = h.es ? 700 : 350; if (h.es) { seru("Basah! +" + h.kartu.length); if (g) ulangKelas(elKursi[p], "wk-basah"); }
      if (!p && !h.lanjut) jeda = 900;
      segar(); id("wk-pesan").textContent = teks + "."; R.umumkan(teks + ".");
      return lanjut();
    }
    if (a.jenis === "lewat") { teks = p ? nama(p) + " menyimpan kartunya" : "Kartunya kamu simpan"; segar(); id("wk-pesan").textContent = teks + "."; R.umumkan(teks + "."); jeda = 200; return lanjut(); }

    var kk = a.kk, j = h.jenis, habis = G.s.tamat, n = kk.length;
    teks = nama(p) + " mengeluarkan " + daftarKartu(kk);
    if (!p) kk.forEach(function (c) { if (elK[c]) { elK[c].remove(); delete elK[c]; } });
    taruhSet(p, kk, g); kk.forEach(function (_, i) { setTimeout(R.Bunyi.taruh, 120 + i * 130, i + (n > 1 ? 1 : 3)); });
    if (n > 1) { jeda = 350 + n * 130; setTimeout(function () { if (tanda === sesi) { seru("Pesanan Ganda x" + n + "!", n > 2); getarMeja(); R.Bunyi.bagus(); } }, 180 + n * 120); jeda += 350; }
    if (!habis) {
      var ke = j === "traktir" || j === "tukar" ? o.sasaran : j === "lewati" || j === "balik" ? I.sesudah(lama, p) : G.s.giliran;
      if (j !== "angka") { teks = teksAksi(p, j, o, ke).replace(/\.$/, ""); if (!G.belajar) kenalkan(j, teks + "."); jeda = 700; }
      if (j === "es" || j === "hujan") { seru((j === "es" ? "Es Tumpah! +" : "Hujan Es! +") + G.s.tumpah); efekEs(ke); getarMeja(); }
      if (j === "racikan") { seru("Jadi " + WARNA[o.rasa] + "!"); R.Bunyi.bagus(); }
      if (j === "racikan" || j === "hujan") efekRacikan(o.rasa);
      if (j === "lewati") { seru("Lewat!"); efekLewati(p, ke, G.s.giliran); }
      if (j === "balik") { seru("Putar balik!"); efekBalik(); }
      if (j === "traktir") { seru("Traktir!"); terbang(p, o.sasaran, 40, !p || !o.sasaran ? muka(o.beri) : ""); }
      if (j === "tukar") { seru("Tukar Meja!"); efekTukar(p, o.sasaran); jeda = 850; getarMeja(); }
    }
    elKursi[p].classList.remove("wk-aktif"); id("wk-pesan").textContent = teks + "."; id("wk-pesan").classList.toggle("wk-kenal", !!kenal); id("wk-cocok").textContent = teksCocok(); segarRasa(); R.umumkan(teks + ".");
    if (!p) segarTangan();
    if (j === "tukar" && !habis && (!p || !o.sasaran)) elTangan.classList.add("wk-pergi");
    if (!p && j !== "tukar") { var q = G.s.tangan[0]; tataTangan(); elKursi[0].querySelector(".wk-jml").lastChild.textContent = q.length; }
    // Tukar Meja dan Traktir: tangan dan jumlah kartu baru diganti saat geraknya sampai.
    tunggu(g ? (j === "tukar" || j === "traktir" ? 620 : j === "balik" ? 40 : 380) : 80).then(function () { if (tanda === sesi) { elTangan.classList.remove("wk-pergi"); tataTangan(); segarTangan(); segarKursi(); } });
    return lanjut();
    function lanjut() {
      if (G.s.tamat) { jeda = 1300; setTimeout(function () { if (tanda === sesi) { seru(p ? nama(p) + " habis duluan!" : "Kartumu habis!", true); getarMeja(); } }, g ? 420 : 0); }
      // beri waktu membaca kabar langkah ini sebelum giliran berikutnya
      return tunggu(g ? jeda + 450 : 420).then(function () { if (tanda === sesi) proses(); });
    }
  }
  function selesai() {
    var u = jauh() ? G.v.meja.akhir.map(function (x) { return { p: (x.kursi - G.v.aku + G.s.n) % G.s.n, nilai: x.nilai, sisa: x.sisa }; }) : I.urutan(G.s), aku = u.findIndex(function (x) { return x.p === 0; }), menang = aku === 0, kotak = id("wk-hasil"), rek = R.muat(K_REKOR) || {}, santai = G.s.mode === "santai", rk = (santai ? "s-" : "") + G.level, r = rek[rk];
    sibuk = true; r = r && Number.isInteger(r.main) && Number.isInteger(r.menang) ? r : { main: 0, menang: 0 };
    if (!jauh() && !G.belajar) { r.main++; if (menang) r.menang++; rek[rk] = r; R.simpan(K_REKOR, rek); R.hapus(K_SIMPAN); }
    id("wk-sisi").hidden = true; id("wk-bingkai").classList.add("wk-usai");
    var judul = menang ? "Kartumu habis duluan!" : "Kamu urutan ke-" + (aku + 1), ket = menang ? "Semua pesananmu beres paling dulu." : nama(u[0].p) + " habis duluan. Kedainya masih buka, coba sekali lagi?";
    if (G.belajar) { judul = "Kamu sudah bisa main!"; ket = "Cocokkan warna atau angka, dan jangan lupa bel. Kartu khusus yang lain dijelaskan saat pertama kali muncul."; }
    var ol = R.el("ol", "wk-urut");
    u.forEach(function (x, i) { var li = R.el("li", x.p ? "" : "wk-aku"); li.append(R.el("span", "wk-no", String(i + 1)), R.el("b", "", nama(x.p)), R.el("span", "", i ? "sisa " + x.sisa + " kartu, nilai " + x.nilai : "Habis")); ol.append(li); });
    var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti lawan");
    lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; if (jauh()) { ganti.textContent = "Keluar dari ruang"; ganti.dataset.ruang = "keluar"; tungguTuan(lagi); } else ganti.dataset.aksi = "lobi";
    if (G.belajar) { lagi.textContent = "Main sungguhan"; lagi.dataset.aksi = "mulai"; lagi.dataset.level = "mudah"; ganti.textContent = "Pilih lawan sendiri"; }
    kotak.innerHTML = ""; kotak.append(R.el("h2", "", judul), R.el("p", "small muted", ket), ol, lagi, ganti); kotak.hidden = false;
    R.umumkan(judul + ". " + ket);
    if (jauh() && SMJ) SMJ.pesta(kotak);
    if (menang) { R.rayakan(kotak); hujanKartu(); if (!jauh() && !G.belajar) R.juara(ID, santai ? 1 : G.level, kotak); } else R.hibur(kotak);
    lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "start", behavior: gerak() ? "smooth" : "auto" });
  }
  // Momen menang: kartu keempat rasa melayang turun sekali. Mode ringan / kurangi gerakan: tidak ada.
  function hujanKartu() {
    if (!gerak()) return;
    for (var i = 0, n = document.body.classList.contains("gm-ef-meriah") ? 26 : 12; i < n; i++) {
      var e = R.el("div", "wk-hujan"); e.setAttribute("aria-hidden", "true"); e.innerHTML = muka(i % 4 * 18 + i % 9 * 2);
      e.style.left = 2 + i * 8 % 94 + "vw"; e.style.setProperty("--p", (i % 2 ? 1 : -1) * (160 + i * 22) + "deg"); e.style.animationDelay = (i * 7 % 12) * 110 + "ms";
      e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); document.body.appendChild(e);
    }
  }

  /* ---------- dialog pilihan (Traktir, Tukar Meja, Racikan Koki). Promise<nilai | null> ---------- */
  function dialogPilih(judul, ket, isi) {
    return new Promise(function (jawab) {
      var d = R.el("dialog", "gm-dialog wk-dialog"), hasil = null, batal = R.el("button", "btn ghost sm", "Batal"), bar = R.el("div", "gm-dialog-aksi");
      d.setAttribute("aria-label", judul); batal.type = "button"; bar.append(batal); d.append(R.el("h2", "", judul), R.el("p", "", ket)); isi(d, function (v) { hasil = v; R.Bunyi.tik(); d.close(); }); d.append(bar);
      batal.onclick = function () { d.close(); }; d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
      d.addEventListener("close", function () { d.remove(); jawab(hasil); }); document.body.appendChild(d); d.showModal(); (d.querySelector("button") || batal).focus();
    });
  }
  function tombolPemain(d, jadi) {
    var w = R.el("div", "wk-orang"), p;
    for (p = 1; p < G.s.n; p++) (function (p) {
      var b = R.el("button", "btn"), n = G.s.tangan[p].length; b.type = "button"; b.dataset.p = p; b.innerHTML = pakai(ikon(p)); b.append(R.el("b", "", nama(p)), R.el("span", "", n + " kartu")); b.onclick = function () { jadi(p); }; w.append(b);
    })(p);
    d.append(w);
  }
  function lengkapi(c) {
    var j = I.jenis(c), t = urutTangan().filter(function (x) { return x !== c; });
    if (j === "angka" || j === "es" || j === "lewati" || j === "balik" || !t.length) return Promise.resolve({});
    if (j === "racikan" || j === "hujan") return dialogPilih(AKSI[j], "Pilih warna berikutnya.", function (d, jadi) {
      var w = R.el("div", "wk-empat"); WARNA.forEach(function (r, i) {
        var b = R.el("button", "wk-pilihrasa wk-r" + i), n = t.filter(function (x) { return I.rasa(x) === i; }).length; b.type = "button"; b.dataset.rasa = i; b.innerHTML = pakai(LAMBANG[i]); b.append(R.el("b", "", r), R.el("span", "", "kamu punya " + n)); b.onclick = function () { jadi({ rasa: i }); }; w.append(b);
      }); d.append(w);
    });
    if (j === "tukar") return dialogPilih("Tukar Meja", "Semua kartumu (" + t.length + ") ditukar dengan siapa?", function (d, jadi) { tombolPemain(d, function (p) { jadi({ sasaran: p }); }); });
    return dialogPilih("Traktir", "Pilih kartunya, lalu siapa yang kamu traktir.", function (d, jadi) {
      // bawaan: kartu angka yang tidak punya teman seangka
      var beri = t.filter(function (x) { return I.angka(x) && !t.some(function (y) { return y !== x && I.angka(y) === I.angka(x); }); }).sort(function (x, y) { return I.angka(y) - I.angka(x); })[0]; if (beri == null) beri = t[0];
      var w = R.el("div", "wk-baki"); w.setAttribute("role", "group"); w.setAttribute("aria-label", "Kartu yang diberikan");
      t.forEach(function (c) { var b = R.el("button", "wk-kecil"); b.type = "button"; b.dataset.beri = c; b.innerHTML = muka(c); b.setAttribute("aria-label", namaKartu(c)); b.setAttribute("aria-pressed", c === beri ? "true" : "false");
        b.onclick = function () { beri = c; R.Bunyi.tik(); w.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }; w.append(b); });
      d.append(w); tombolPemain(d, function (p) { jadi({ sasaran: p, beri: beri }); });
    });
  }

  /* ---------- tombol ---------- */
  function ketuk(c) {
    if (G.s.tamat) return;
    var i = pilih.indexOf(c), h, ganda = G.s.mode !== "santai" && I.angka(c) > 0; hapusPetunjuk(); pesan = "";
    if (i < 0 && !(ganda && pilih.length && I.angka(c) === I.angka(pilih[0])) && !sibuk && G.s.giliran === 0 && !(h = I.sah(G.s, 0, [c])).ok) return tolakKartu(c, h.alasan, ganda);
    if (!sesuai("main", c)) return;
    if (i >= 0) pilih.splice(i, 1);
    else if (ganda && pilih.length && I.angka(c) === I.angka(pilih[0])) pilih.push(c); // angka sama = ikut Pesanan Ganda
    else pilih = [c];
    lupakan(); if (pilih.length > 1) R.Bunyi.taruh(pilih.length * 2); R.Bunyi.tik(); segarTangan(); kabar();
  }
  // Kartu yang belum cocok: bergoyang dan alasannya muncul, tanpa hukuman. Yang hanya bisa ikut Pesanan Ganda menyebut kartu pembukanya.
  function tolakKartu(c, alasan, ganda) {
    var buka = ganda && alasan === "beda" ? bisa.filter(function (x) { return I.angka(x) === I.angka(c); })[0] : null;
    pilih = []; segarTangan(); goyang([c]); pesan = buka == null ? teksAlasan(alasan) : "Kartu ini bisa ikut kalau " + namaKartu(buka) + " diketuk dulu."; kabar(); R.umumkan(pesan); pesan = "";
  }
  function goyang(kk) { R.Bunyi.salah(); if (!diam.matches) /* murah, jadi mode ringan juga */ kk.forEach(function (c) { ulangKelas(elK[c], "wk-geleng"); }); }
  function keluarkan() {
    var h = sibuk || G.s.giliran !== 0 ? { ok: false, alasan: "giliran" } : I.sah(G.s, 0, pilih);
    if (!sesuai("main", pilih[0])) return;
    if (!h.ok) {
      pesan = teksAlasan(h.alasan); kabar(); R.umumkan(pesan); pesan = ""; if (h.alasan === "giliran") return;
      goyang(pilih); return;
    }
    var kk = pilih.slice(), tanda = sesi, putar = jauh() && G.v.meja.putar;
    lengkapi(kk[0]).then(function (o) { if (o && tanda === sesi && jauh()) { if (G.v.meja.putar === putar) kirim({ jenis: "main", kk: kk, o: o }); } else if (o && tanda === sesi && !sibuk && G.s.giliran === 0) laku(0, { jenis: "main", kk: kk, o: o }); });
  }
  function hapusPetunjuk() { clearTimeout(hPetunjuk); Object.keys(elK).forEach(function (c) { elK[c].classList.remove("wk-sorot"); }); }
  function petunjuk() {
    if (sibuk || G.s.giliran !== 0) return; lupakan();
    var a = I.pikir(I.pandangan(G.s, 0), "sulit"), o = a.o || {}; hapusPetunjuk(); pilih = a.kk ? a.kk.slice() : [];
    if (!a.kk) pesan = a.jenis === "lewat" ? "Lebih baik disimpan dulu." : bisa.length ? "Ada yang cocok, tapi lebih hemat ambil satu dulu." : "Belum ada yang cocok. Tekan Ambil.";
    else pesan = "Coba " + (pilih.length > 1 ? "Pesanan Ganda " + pilih.length + " kartu" : namaKartu(pilih[0])) + (o.rasa != null ? ", lalu pilih " + WARNA[o.rasa] : o.beri != null ? ", beri " + namaKartu(o.beri) + " ke " + nama(o.sasaran) : o.sasaran != null ? " dengan " + nama(o.sasaran) : "") + ".";
    segarTangan(); kabar(); R.Bunyi.tik(); R.umumkan(pesan); pesan = "";
    pilih.forEach(function (c) { elK[c].classList.add("wk-sorot"); }); hPetunjuk = setTimeout(hapusPetunjuk, 3200);
  }

  /* ---------- main online ---------- */
  function alamat(kode) {
    var u = location.pathname + (kode ? "?ruang=" + kode : "") + "#main";
    try { if (location.hash === "#main") history.replaceState({ ruang: 1 }, "", u); else history.pushState({ ruang: 1 }, "", u); } catch (e) { location.hash = "main"; }
  }
  function layarRuang(isi, kode) { // isi = HTML tetap dari ruang.js, kode = kode ruang yang sudah dirapikan
    view = "ruang"; sesi++; sibuk = false; G = null; clearInterval(jamJauh); alamat(kode);
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi wk-ruang">' + isi + "</section>";
    if (SMJ && id("wk-kursi")) SMJ.ajak(id("wk-kursi"), ID, kode);
  }
  function milikku(kk) { return kk.filter(function (c) { return G.s.tangan[0].indexOf(c) >= 0; }); }
  // Tampilan server -> bentuk keadaan inti.js. Tangan lawan hanya panjangnya, tumpukan hanya jumlahnya.
  function dariServer(v) {
    var n = v.ruang.orang, m = v.meja, putar = function (x) { return x == null ? -1 : (x - v.aku + n) % n; }, i, tangan = [];
    for (i = 0; i < n; i++) tangan.push(i ? new Array(kursi(v, i).jumlah).fill(-1) : v.tangan);
    return { n: n, mode: v.ruang.mode === "santai" ? "santai" : "lengkap", arah: m.arah || 1, tangan: tangan, tumpukan: new Array(m.tumpukan).fill(-1), buang: [m.atas], rasa: m.rasa, giliran: putar(m.giliran), tumpah: m.tumpah, diambil: m.diambil == null ? -1 : m.diambil, siap: m.siap, lupa: putar(m.lupa), pemenang: putar(m.pemenang), tamat: m.tamat, langkah: [] };
  }
  function terima(v) {
    var baru = !jauh() || G.ke !== v.meja.ke, n = v.ruang.orang, i, nm = [];
    for (i = 0; i < n; i++) nm.push(v.kursi.length < n && !baru ? G.nama[i] : kursi(v, i).nama);
    if (baru) {
      if (v.meja.tamat && v.kursi.length < n) return layarRuang('<h2>Permainan sudah selesai</h2><p>Ada yang sudah pergi dari ruang ini. Kumpulkan teman lagi untuk main berikutnya.</p><button type="button" class="btn gold" data-aksi="lagi-ruang">Buka lagi ruangnya</button><button type="button" class="btn ghost sm" data-ruang="keluar">Keluar dari ruang</button>', v.ruang.kode);
      G = { v: v, level: "sedang", nama: nm, ke: v.meja.ke, no: v.meja.no, s: dariServer(v), reaksi: {} };
      pesan = "";
      v.kursi.forEach(function (k) { if (k.reaksi) G.reaksi[k.kursi] = k.reaksi.id; });
      G.gerak = true; bukaMain(!v.meja.catatan.length); clearInterval(jamJauh); jamJauh = setInterval(hitungMundur, 500); return;
    }
    G.v = v; G.nama = nm;
    if (G.usai) return;
    namai(); id("wk-hadir").hidden = !kursi(v, 0).otomatis;
    v.kursi.forEach(function (k) { if (k.reaksi && G.reaksi[k.kursi] !== k.reaksi.id) { G.reaksi[k.kursi] = k.reaksi.id; gelembung((k.kursi - v.aku + n) % n, k.reaksi.nomor); } });
    if (!G.gerak) putarJauh();
  }
  // Putar kejadian yang belum dilihat satu per satu. Tertinggal jauh atau layar tersembunyi = langsung ke keadaan terakhir.
  function putarJauh() {
    var v = G.v, n = v.ruang.orang, antre = v.meja.catatan.filter(function (e) { return e.n > G.no; }), e = antre[0], putar = function (x) { return x == null ? -1 : (x - v.aku + n) % n; }, tanda = sesi;
    if (v.meja.giliran !== v.aku || v.meja.tamat) document.querySelectorAll("dialog.wk-dialog").forEach(function (d) { d.close(); }); // waktunya habis saat masih memilih
    if (!e || antre.length > 5 || e.n !== G.no + 1 || document.hidden) {
      var lompat = !!e, no = G.no; G.no = v.meja.no; G.s = dariServer(v);
      if (lompat) { pilih = []; elBuang.innerHTML = ""; taruhSet(0, G.s.buang, false); }
      if (G.s.tamat) { G.usai = true; return selesai(); }
      sibuk = !!G.kirim || v.meja.jendela; pilih = milikku(pilih); segar(); hitungMundur();
      var kini = G.no + (v.meja.jendela ? "j" : ""); if (G.kabar !== kini || no !== G.no) { G.kabar = kini; if (v.meja.jendela && G.s.lupa === 0) R.Bunyi.salah(); else if (G.s.giliran === 0) R.Bunyi.tik(); R.umumkan(teksGiliran() + " " + teksCocok() + "."); }
      return;
    }
    var p = putar(e.p), q = putar(e.s), es = G.s.tumpah, s = antre.length === 1 ? dariServer(v) : sesudah(v, e, p, q, putar); G.no = e.n; G.gerak = true; hitungMundur();
    if (e.j === "b") { sibuk = true; pesan = ""; dengarBel(p, { s: s, jenis: e.x, sasaran: q }); if (e.u) seru("Dikocok lagi!"); tunggu(gerak() ? 1200 : 500).then(function () { if (tanda === sesi) proses(); }); return; }
    if (e.j === "m") return gerakkan(p, { jenis: "main", kk: e.k, o: { sasaran: q < 0 ? null : q, beri: e.b, rasa: e.w } }, { s: s, jenis: I.jenis(e.k[0]) });
    gerakkan(p, { jenis: e.j === "a" ? "ambil" : "lewat" }, { s: s, kartu: e.d || new Array(e.q || 0).fill(-1), kocok: e.u, es: es, lanjut: putar(e.g) === p });
  }
  // Keadaan antara, hanya untuk layar, saat beberapa kejadian datang sekaligus. Tangan baru dari Tukar Meja langsung memakai tangan terakhir.
  function sesudah(v, e, p, q, putar) {
    var s = dariServer(v), t = G.s.tangan[0].slice(), i;
    if (p === 0 && e.k) t = t.filter(function (c) { return e.k.indexOf(c) < 0 && c !== e.b; });
    if (p === 0 && e.d) t = t.concat(e.d);
    if (q === 0 && e.b != null) t = t.concat(e.b);
    if ((e.k && I.jenis(e.k[0]) === "tukar" && (p === 0 || q === 0)) || (e.j === "b" && q === 0)) t = v.tangan;
    s.tangan = [t]; for (i = 1; i < s.n; i++) s.tangan.push(new Array(e.jml[(i + v.aku) % s.n]).fill(-1));
    s.buang = [e.a]; s.rasa = e.w; s.tumpah = e.t; s.giliran = putar(e.g); s.arah = e.h || 1; s.diambil = -1; s.siap = false; s.lupa = -1; s.tamat = false; s.pemenang = -1;
    return s;
  }
  function kirim(a) {
    if (G.kirim) return; var g0 = G, gagal = "", o = Object.assign({}, a.o); G.kirim = true; sibuk = true; segarTangan();
    if (o.sasaran != null) o.sasaran = (o.sasaran + G.v.aku) % G.s.n;
    ON.main(G.v.meja.putar, { jenis: a.jenis, kk: a.kk, o: o }).then(function (v) { if (v) gagal = v.basi ? "Mejanya baru saja berubah. Lihat lagi, lalu pilih." : v.alasan ? teksAlasan(v.alasan) : ""; }, function (e) { gagal = ON.kalimat(e); }).then(function () {
      g0.kirim = false; if (G !== g0 || G.usai || view !== "main") return;
      if (gagal) R.Bunyi.salah();
      if (!G.gerak) { sibuk = G.v.meja.jendela; pesan = gagal; segar(); pesan = ""; }
      if (gagal) R.umumkan(gagal);
    });
  }
  // Bel boleh dipencet kapan saja, juga saat langkah kartu masih dikirim: server yang menentukan siapa lebih cepat.
  function kirimBel() {
    if (G.belKirim) return; var g0 = G, teks = ""; G.belKirim = true; ulangKelas(id("wk-bel"), "wk-dering");
    ON.bel().then(function (v) { if (v) teks = v.ditahan ? "Belmu tercatat. Tunggu sebentar." : v.alasan === "bel" && v.meja.siap ? "Belmu sudah berbunyi. Keluarkan kartumu." : v.alasan ? teksAlasan(v.alasan) : ""; }, function (e) { teks = ON.kalimat(e); }).then(function () {
      g0.belKirim = false; if (G !== g0 || G.usai || view !== "main" || !teks) return;
      id("wk-pesan").textContent = teks; R.umumkan(teks);
    });
  }
  // Sisa waktu di kursi yang sedang jalan. Selama jendela bel tidak ada hitungan: gilirannya belum mulai.
  function hitungMundur() {
    if (!jauh() || view !== "main" || G.usai) return;
    var s = G.s, d = Math.min(30, Math.ceil(ON.sisa() / 1000)), tampil = !G.gerak && G.v.meja.no === G.no && !G.v.meja.jendela;
    elKursi.forEach(function (e, p) {
      var k = kursi(G.v, p), ya = tampil && s.giliran === p && !k.komputer && !k.otomatis;
      if (ya) e.dataset.dtk = d; else delete e.dataset.dtk; e.classList.toggle("wk-buru", ya && d <= 10);
    });
  }
  function putus(ya) { R.sinyal(id("wk-putus"), ya); }
  function tungguTuan(b) {
    if (G.v.ruang.tuan) return; var t = sesi, tuan = G.v.kursi.filter(function (k) { return k.tuan; })[0]; b.disabled = true; b.textContent = "Menunggu " + (tuan ? tuan.nama : "tuan rumah") + " mengocok lagi";
    setTimeout(function buka() { if (t !== sesi || !G) return; if (!G.v.ruang.tuan && ON.umur() < 46000) return setTimeout(buka, 3000); b.disabled = false; b.textContent = "Main lagi"; }, 3000);
  }
  function gelembung(p, r) {
    var e = elKursi[p], b, lama = e && e.querySelector(".wk-balon"); if (!e || !ON.REAKSI[r]) return; if (lama) lama.remove();
    b = R.el("span", "wk-balon", ON.REAKSI[r]); b.setAttribute("aria-hidden", "true"); e.append(b); R.Bunyi.taruh(6); if (p) R.umumkan(nama(p) + ": " + ON.REAKSI[r]);
    setTimeout(function () { b.remove(); }, 2400);
  }
  function kirimReaksi(n) {
    var semua = id("wk-reaksi").querySelectorAll("button"); if (semua[0].disabled) return;
    semua.forEach(function (x) { x.disabled = true; }); setTimeout(function () { semua.forEach(function (x) { x.disabled = false; }); }, 3200);
    ON.reaksi(n).catch(function () {});
  }

  /* ---------- cara main (memakai muka kartu yang sama dengan meja) ---------- */
  var kelompok = function (isi) { return '<div class="wk-contoh" aria-hidden="true">' + isi.map(function (x) { return "<span><i>" + (typeof x[0] === "number" ? muka(x[0]) : x[0]) + "</i><b>" + x[1] + "</b></span>"; }).join("") + "</div>"; };
  function caraMain(mode) {
    var L = [
      { judul: "Cocokkan warna atau angka", teks: "Keluarkan kartu yang warnanya atau angkanya sama.", rinci: ["Cocokkan dengan kartu teratas di meja.", "Siapa habis duluan, dia menang."], gambar: kelompok([[42, "Warna sama"], [48, "Di meja"], [30, "Angka sama"]]) },
      { judul: "Belum ada? Ambil satu", teks: "Kartu yang diambil cocok? Boleh langsung dikeluarkan.", rinci: ["Kalau tidak cocok, giliranmu lewat."], gambar: kelompok([['<span class="wk-tutupan"></span>', "Ambil"], [62, "Dapat biru 5"]]) }];
    if (mode === "santai") L.push(
      { judul: "+2 dan +4", teks: "Pemain berikutnya mengambil kartu dan kehilangan giliran.", rinci: ["+2 bisa dibalas +2 atau +4, sedangkan +4 hanya dengan +4.", "Jumlahnya menumpuk.", "+4 juga mengganti warna."], gambar: kelompok([[112, "Ambil 2"], [128, "Ambil 4"]]) },
      { judul: "Lewati, balik, ganti warna", teks: "Tiga kartu ini mengubah giliran atau warna.", rinci: ["Antre Dulu melewati pemain berikutnya.", "Aduk Balik memutar arah giliran.", "Racikan Koki cocok kapan saja, dan kamu pilih warnanya."], gambar: kelompok([[136, "Lewati"], [156, "Putar balik"], [120, "Ganti warna"]]) });
    else L.push(
      { judul: "Pesanan Ganda", teks: "Beberapa kartu berangka sama bisa dikeluarkan sekaligus.", rinci: ["Ketuk yang cocok dulu, lalu yang lain.", "Kartu yang kamu ketuk terakhir menentukan warna berikutnya."], gambar: kelompok([[10, "Cocok"], [46, "Ikut"], [28, "Penentu warna"]]) },
      { judul: "Kartu aksi", teks: "Tiap kartu aksi punya kejutannya sendiri.", rinci: ["+2 membuat pemain berikutnya mengambil 2, dan bisa dibalas +2 lagi supaya menumpuk.", "Traktir memberi satu kartumu.", "Tukar Meja menukar semua kartu.", "Racikan Koki cocok kapan saja, dan kamu pilih warnanya."], gambar: kelompok([[112, "Ambil 2"], [72, "Beri satu"], [92, "Tukar"], [120, "Ganti warna"]]) });
    return L.concat({ judul: "Tinggal dua? Pencet bel", teks: "Pencet Bel Kedai sebelum mengeluarkan kartu kedua dari akhir.", rinci: ["Kalau lupa dan ketahuan, kamu ambil satu.", "Lawan juga bisa lupa. Pencet bel lebih dulu untuk memergokinya!"], gambar: kelompok([[52, "Sisa satu"], [pakai("lonceng", "wk-loncengbesar"), "Pencet bel"]]) });
  }
  function cara() {
    var baca = function () { R.tutorial(JUDUL, caraMain(G ? G.s.mode : atur().mode)); }; if (jauh()) return baca();
    dialogPilih("Cara main", G ? "Permainanmu tersimpan, bisa dilanjutkan nanti." : "Paling cepat paham kalau langsung mencoba.", function (d, jadi) {
      var w = R.el("div", "gm-pilih"); [["coba", "Coba di meja", "Sekitar satu menit, ada petunjuknya."], ["baca", "Baca aturannya", "Lima halaman pendek."]].forEach(function (x) { var b = R.el("button", x[0] === "coba" ? "btn gold" : "btn"); b.type = "button"; b.dataset.cara = x[0]; b.append(R.el("b", "", x[1]), R.el("span", "", x[2])); b.onclick = function () { jadi(x[0]); }; w.append(b); }); d.append(w);
    }).then(function (x) { if (x === "coba") mulaiBelajar(); else if (x) baca(); });
  }

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var k = e.target.closest(".wk-kartu"); if (k && view === "main") { ketuk(+k.dataset.c); return; }
    if (e.target.closest("#wk-tumpukan") && !sibuk && G && G.s.giliran === 0) { if (sesuai("ambil")) laku(0, { jenis: G.s.diambil >= 0 ? "lewat" : "ambil" }); return; }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi, st;
    if (a === "mode") { st = atur(); st.mode = b.dataset.mode === "lengkap" ? "lengkap" : "santai"; R.simpan(K_ATUR, st); R.Bunyi.tik(); if (view === "lobi") { lobi(); app.querySelector('[data-mode="' + st.mode + '"]').focus(); } else { if (ON) ON.pilihMode(st.mode); b.parentNode.querySelectorAll("[data-mode]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); } R.umumkan("Mode " + MODE[st.mode][0] + ". " + MODE[st.mode][1]); }
    else if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "jumlah") { st = atur(); st.n = b.dataset.n === "3" ? 3 : 4; R.simpan(K_ATUR, st); R.Bunyi.tik(); app.querySelectorAll('[data-aksi="jumlah"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; pesan = ""; bukaMain(); } else lobi(); }
    else if (a === "cara") cara();
    else if (a === "tampilan") Kos.buka();
    else if (a === "keluarkan") keluarkan();
    else if (a === "ambil") { if (!sibuk && G.s.giliran === 0 && sesuai("ambil")) laku(0, { jenis: G.s.diambil >= 0 ? "lewat" : "ambil" }); }
    else if (a === "bel") { if (!G.s.tamat && sesuai("bel")) tekanBel(0); }
    else if (a === "petunjuk") petunjuk();
    else if (a === "urutkan") { st = atur(); st.urut = st.urut === "angka" ? "rasa" : "angka"; R.simpan(K_ATUR, st); R.Bunyi.tik(); tataTangan(); segarTangan(); R.umumkan("Kartu diurutkan menurut " + (st.urut === "angka" ? "angka" : "warna") + "."); }
    else if (a === "ulang") R.tanya("Tinggalkan permainan ini dan kocok kartu baru?", "Kocok baru", "Batal").then(function (ya) { if (ya && G) mainBaru(G.level, G.s.n, G.s.mode); });
    else if (a === "lagi" && jauh()) ON.lagi().catch(function (x) { var t = id("wk-hasil").querySelector("p"); t.textContent = ON.kalimat(x); R.umumkan(t.textContent); });
    else if (a === "lagi-ruang") ON.lagi().catch(function (x) { R.umumkan(ON.kalimat(x)); b.textContent = ON.kalimat(x); });
    else if (a === "hadir") ON.hadir().catch(function (x) { pesan = ON.kalimat(x); kabar(); pesan = ""; });
    else if (a === "reaksi") kirimReaksi(+b.dataset.n);
    else if (a === "lagi") mainBaru(G.level, G.s.n, G.s.mode);
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari meja ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { document.querySelectorAll("dialog.wk-dialog").forEach(function (d) { d.close(); }); if (view !== "lobi" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });
  window.addEventListener("resize", function () { if (view === "main" && G) tataTangan(); });

  // ?ruang=KODE: tautan ajakan, atau muat ulang saat di ruang.
  var undangan = ON ? ON.rapikan(new URLSearchParams(location.search).get("ruang")) : "";
  if (location.hash === "#main" || undangan) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  lobi();
  if (undangan.length === 5) ON.masuk(undangan);
})();
