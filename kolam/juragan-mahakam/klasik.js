/* Juragan Mahakam KLASIK: layar main di papan 40 petak (lawan komputer, bergantian di satu HP, online). Versi Cepat (juragan.js) tetap berjalan sendiri.
   Aturan dan lawan komputer di inti-klasik.js (JuraganKlasik), gambar di gambar-klasik.js, rangka di ../game-bersama/rangka.js.
   Lobi digambar juragan.js; berkas ini hanya menyumbang isi bagian Klasik lewat JuraganKlasikLayar.lobi().
   Tiap langkah menghasilkan daftar kejadian (ev). Layar memutarnya satu per satu lewat T (keadaan yang terlihat), lalu T disamakan dengan G.s.
   Semua tombol di sini memakai data-kl..., supaya tidak tertukar dengan tombol versi Cepat (data-aksi, data-l).
   Main online: ruang, kode, dan daftar pemain tetap diurus juragan.js; berkas ini hanya menerima ruangnya lewat bukaJauh() dan memutar langkah resminya.
   Menang lawan komputer mengirim Skor Juara seperti versi Cepat (pemilik 25 Des 2026); bergantian dan online tidak.
   Uji: node --test _uji/test_juragan-klasik_layar.mjs dan python _uji/uji_juragan_klasik_layar.py */
(function () {
  "use strict";
  // satu berkas tidak sampai (sinyal buruk): versi Klasik tidak ditawarkan, lobi jatuh ke versi Cepat
  if (!window.JuraganKlasik || !window.JuraganGambarKlasik || !window.JuraganPapanKotak) return;
  var R = window.GameRangka, I = window.JuraganKlasik, A = window.JuraganGambar, GK = window.JuraganGambarKlasik, PK = window.JuraganPapanKotak, baru = null, L = I.L, C = I.CONFIG, app = document.getElementById("app"), ikon = A.ikon, el = R.el;
  var ID = "juragan-mahakam", JUDUL = 'Juragan Mahakam <span class="jk-cap">Klasik</span>', K_SIMPAN = "jm-klasik-simpan", K_REKOR = "jm-klasik-rekor", K_ATUR = "jm-klasik-atur", K_TUTOR = "jm-klasik-tutor", ID_RUANG = "juragan-klasik";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" }, NAMA = ["Daun", "Teko", "Cangkir", "Lampion"], KE = ["tanah", "gerobak", "kedai", "kedai besar"];
  var SERU_JALAN = { arus: "Hanyut!", angin: "Layar terkembang!", pulang: "Pulang ke hulu!", antar: "Antar pesanan!", mundur: "Salah antar!" };
  // G = { s, level | null (bergantian) }, T = keadaan yang terlihat, fokus = bidak yang diikuti tampilan mendekat
  // Online: G.jauh + aku, n (langkah yang sudah tampil), kirim. D = ruang dari daring-ramai.js, J = { keluar, tandai } dari juragan.js
  var D = null, J = null;
  var G = null, T = null, view = "", sibuk = false, sesi = 0, riwayat = [], tampil = "dekat", fokus = 0, daduTampak = null, tutupKartu = null, hSeru = 0;
  var elGambar, elOrang = [], elUbin;
  var tunggu = function (ms) { var t = sesi; return new Promise(function (r) { setTimeout(function () { if (t === sesi) r(); }, ms); }); };
  var gerak = function () { return !matchMedia("(prefers-reduced-motion: reduce)").matches && !R.ringan(); };
  var id = function (x) { return document.getElementById(x); };
  var ulangKelas = function (e, k) { if (!e) return; e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };
  var jauh = function () { return !!G && !!G.jauh; };
  // kursi pemain di HP ini; -1 = bergantian di satu HP
  var aku = function () { return !G ? -1 : G.jauh ? G.aku : G.level ? 0 : -1; };
  var manusia = function (p) { return aku() < 0 || p === aku(); };
  // dari sudut siapa papan dibaca ("Milikmu"): pemain HP ini, atau yang sedang jalan kalau bergantian
  var mata = function () { return aku() < 0 ? G.pelaku : aku(); };
  // nama ketikan pemain online sudah dibersihkan daring-ramai.js; petik dibuang lagi di sini, jadi sisanya (huruf, angka, spasi, titik, strip) aman di dalam potongan HTML
  var namaKursi = function (k, i) { var n = String(k.nama || "").replace(/[^\p{L}\p{N} .-]/gu, "").trim(); return k.komputer ? "Komputer " + (i + 1) : n && n.toLowerCase() !== "kamu" ? n : NAMA[i]; };
  var nama = function (p) { return p < 0 ? "Kas Kampung" : p === aku() ? "Kamu" : jauh() ? namaKursi(D.lihat().kursi[p] || {}, p) : NAMA[p]; };
  var namaO = function (p) { return p >= 0 && p === aku() ? "kamu" : nama(p); };
  var tertinggal = function () { return D && jauh() ? D.lihat().langkah.length - G.n : 0; };
  var tempat = function (t) { return I.PETAK[t].nama; };
  var hargaT = function (n) { return '<em class="jm-n">' + ikon("keping") + n + "</em>"; };
  function atur() { var a = R.muat(K_ATUR) || {}; return { lawan: [1, 2, 3].indexOf(a.lawan) >= 0 ? a.lawan : 2, cepat: a.cepat === 1 ? 1 : 0, panjang: a.panjang === 1 ? 1 : 0 }; }
  function ubahAtur(k, v) { var a = atur(); a[k] = v; R.simpan(K_ATUR, a); }
  // giliran komputer dengan tombol Percepat lawan: semua jeda dipendekkan
  function laju() {
    // HP yang tertinggal menyusul lebih cepat
    if (jauh()) return (gerak() ? .75 : .5) * (tertinggal() > 0 ? .4 : 1);
    return (gerak() ? .75 : .5) * (!G || manusia(G.pelaku) ? 1 : atur().cepat ? .4 : .85);
  }
  var jeda = function (ms) { return tunggu(ms * laju()); };

  /* ---------- simpan: kunci sendiri, tidak menyentuh simpanan versi Cepat ---------- */
  function simpan() { if (G && !G.jauh && !G.s.tamat) { var d = I.keSimpanan(G.s); d.level = G.level; R.simpan(K_SIMPAN, d); } }
  function muatSimpan() {
    var d = R.muat(K_SIMPAN); if (!d || !(d.level === null || Object.prototype.hasOwnProperty.call(LEVEL, d.level))) return null;
    // diputar ulang dari benih: rusak atau diubah = null
    var s = I.dariSimpanan(d); return s && !s.tamat && s.mode === "putaran" ? { s: s, level: d.level } : null;
  }
  function benihBaru() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }

  /* ---------- lobi (isi bagian Klasik; kepala dan pilihan versi digambar juragan.js) ---------- */
  function lobi() {
    tutup();
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, a = atur(), h = "", rt = window.GameRamai && window.GameRamai.terakhir(ID_RUANG);
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); setTimeout(tutor, 0); }
    if (d) h += '<div class="gm-pilih"><button type="button" class="btn gold" data-kl="lanjut"><b>Lanjutkan</b><span>' + (d.level ? LEVEL[d.level] + ", lawan " + (d.s.n - 1) : d.s.n + " orang bergantian") + " · putaran " + d.s.putaran + " dari " + d.s.maks + "</span></button></div>";
    // kode dari catatan ruang: 5 huruf atau angka, sudah dirapikan. Tombolnya ditangani juragan.js (data-aksi)
    if (rt) h += '<div class="gm-pilih"><button type="button" class="btn' + (d ? "" : " gold") + '" data-aksi="balik-ruang" data-klasik data-kode="' + rt.kode + '"><b>Kembali ke ruang ' + rt.kode + "</b><span>Main online Klasik yang terakhir kamu ikuti.</span></button></div>";
    var KET = { mudah: "Lawan kadang asal pilih.", sedang: "Lawan rajin membeli dan membangun.", sulit: "Lawan menghitung langkah berikutnya." };
    return h + '<p class="jk-ket">Beli lapak, lalu singgah lagi di sana untuk membangun gerobak. Harta terbanyak menang.</p>' +
      '<h2 id="jk-a0">Lama main</h2><div class="gm-alat jm-pil" role="group" aria-labelledby="jk-a0">' + [[0, "15 putaran"], [1, "30 putaran"]].map(function (x) { return '<button type="button" class="btn ghost sm" data-kl="panjang" data-v="' + x[0] + '" aria-pressed="' + (x[0] === a.panjang) + '">' + x[1] + "</button>"; }).join("") + '</div><p class="small muted">Kalau hanya berdua: 20 atau 40 putaran. Main online selalu yang pendek.</p>' +
      '<h2 id="jk-a1">Lawan komputer</h2><div class="gm-alat jm-pil" role="group" aria-labelledby="jk-a1">' + [1, 2, 3].map(function (n) { return '<button type="button" class="btn ghost sm" data-kl="lawan" data-v="' + n + '" aria-pressed="' + (n === a.lawan) + '">' + n + " lawan</button>"; }).join("") + "</div>" +
      '<div class="gm-pilih">' + Object.keys(LEVEL).map(function (k) { var r = rek[k]; return '<button type="button" class="btn" data-kl="mulai" data-level="' + k + '"><b>' + LEVEL[k] + "</b><span>" + KET[k] + (r && r.main > 0 ? " Menang " + (+r.menang || 0) + " dari " + (+r.main) + "." : "") + "</span></button>"; }).join("") + "</div>" +
      '<h2>Main online</h2><div class="gm-pilih"><button type="button" class="btn" data-aksi="online"><b>Dari HP masing-masing</b><span>2 sampai 4 orang, boleh beda tempat. Undang teman lewat WhatsApp.</span></button></div>' +
      '<h2 id="jk-a2">Bergantian di satu HP</h2><div class="gm-alat jm-pil" role="group" aria-labelledby="jk-a2">' + [2, 3, 4].map(function (n) { return '<button type="button" class="btn sm" data-kl="mulai" data-n="' + n + '">' + n + " orang</button>"; }).join("") + "</div>" +
      '<button type="button" class="btn ghost sm" data-kl="cara">Cara main</button><button type="button" class="btn ghost sm" data-kl="aturan">Aturan singkat</button>' +
      '<p class="small muted">Main gratis, tanpa taruhan. Keping hanya untuk bermain, tidak bisa ditukar apa pun.</p>';
  }
  function tutup() { view = ""; baru = null; sesi++; sibuk = false; G = T = null; D = J = null; tutupKartu = null; }
  function keLobi() { tutup(); if (api.kembali) api.kembali(); }
  // 1 permainan baru = 1 jatah main (Lanjutkan tidak memakai jatah)
  function mainBaru(level, n, panjang) { R.gerbang(ID).then(function (boleh) { if (!boleh) return; G = { s: I.mulai(benihBaru(), n, "putaran", panjang), level: level }; simpan(); bukaMain(); }); }
  function mulai(level, n) {
    if (muatSimpan()) R.tanya("Permainan Klasik yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) mainBaru(level, n, atur().panjang); }); else mainBaru(level, n, atur().panjang);
  }

  /* ---------- layar main ---------- */
  function salin(s) { return JSON.parse(JSON.stringify({ pemain: s.pemain, milik: s.milik, putaran: s.putaran })); }
  function jumlahLapak(v, p) { return v.milik.filter(function (m) { return m && m.p === p; }).length; }
  function bukaMain() {
    view = "main"; sesi++; sibuk = true; G.pelaku = fokus = G.s.giliran; T = salin(G.s); tutupKartu = null; daduTampak = G.s.dadu;
    tampil = "dekat";
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    riwayat = bacaUlang(G.s);
    var s = G.s;
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) +
      '<div class="jk-main" id="jk-main"><section class="card gm-hasil" id="jk-hasil" hidden></section>' +
      '<div class="jk-orang">' + s.pemain.map(function (_, p) { return '<button type="button" class="jk-kursi jm-p' + p + '" data-kl-p="' + p + '"><b>' + nama(p) + "</b>" + (jauh() ? '<span class="jm-sg"></span>' : "") + '<i class="jk-t">' + GK.tokoh(p) + '</i><strong></strong><small></small></button>'; }).join("") + "</div>" +
      '<div class="jk-papan" id="jk-papan"><div class="jk-gambar" id="jk-gambar"></div><div class="jk-ubin" id="jk-ubin"></div><button type="button" class="jk-peta" id="jk-peta" data-kl="tampil"><span>Seluruh papan</span></button>' +
      '<p class="jk-seru" id="jk-seru" aria-hidden="true"></p><div class="jk-kartu" id="jk-kartu" role="group" aria-label="Kartu"></div></div>' +
      // kabar online (sinyal, tuan rumah, kursi dijalankan komputer) tepat di atas panel giliran, supaya terlihat tanpa menggulir
      (jauh() ? '<div class="jm-berita jk-berita" id="jk-berita" role="status" hidden><span></span><button type="button" class="btn sm" data-kl="sini" hidden>Aku kembali</button></div>' : "") +
      '<section class="jm-panel" id="jk-panel" tabindex="-1" aria-label="Giliran"></section><ol class="jm-riwayat jk-riwayat" id="jk-riwayat" aria-label="Tiga kejadian terakhir"></ol>' +
      '<div class="gm-alat jm-alat jk-alat" id="jk-alat"><button type="button" class="btn ghost sm" data-kl="tampil" id="jk-tampil"></button>' + (G.level ? '<button type="button" class="btn ghost sm" data-kl="cepat" aria-pressed="' + !!atur().cepat + '">Percepat lawan</button>' : "") +
      '<button type="button" class="btn ghost sm" data-kl="aturan">Aturan</button><button type="button" class="btn ghost sm" ' + (jauh() ? 'data-kl="keluar">Keluar' : 'data-kl="ulang">Mulai ulang') + "</button></div></div>";
    elGambar = id("jk-gambar"); elUbin = id("jk-ubin"); elOrang = [].slice.call(app.querySelectorAll(".jk-kursi"));
    // di layar sempit tampilan mendekat selalu jadi bawaan; di layar lebar juga, supaya nama dan harga terbaca
    R.catat(ID); segar(); R.paskan(function () { if (id("jk-main")) id("jk-main").scrollIntoView({ block: "start" }); }); if (jauh()) segarJauh();
    if (!s.langkah.length) seru(nama(s.giliran) + " jalan duluan!");
    var tanda = sesi; tunggu(s.langkah.length ? 0 : 900).then(function () { if (tanda === sesi) proses(); });
  }
  // tiga kejadian terakhir sesudah halaman dibuka lagi: putar ulang langkahnya
  function bacaUlang(s) {
    var x = I.mulai(s.benih, s.n, s.mode), a = [];
    s.langkah.forEach(function (l) { var h = I.jalankan(x, l); x = h.s; h.ev.forEach(function (e) { var t = teksEv(e); if (t) a.push([e.p, t]); }); }); return a.slice(-3);
  }
  // petak tujuan tiap pilihan dadu saat pemain memilih langkah: { petak: jumlah langkah }
  function tujuan() {
    var s = G.s, o = {}; if (!bisaMain() || s.fase !== "pilih") return o;
    I.sah(s).forEach(function (a) { var n = langkahDadu(s, a); o[(s.pemain[s.giliran].pos + n) % I.N] = n; }); return o;
  }
  function langkahDadu(s, a) { return a === L.DADU_A ? s.dadu[0] : a === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1]; }
  function gambar() {
    if (!elGambar || !T) return;
    var w = elGambar.clientWidth, dekat = tampil === "dekat", tuju = tujuan(), n = w >= 366 ? 6 : 5, tinggi = Math.max(96, Math.min(240, window.innerHeight - 600)), pos = T.pemain[fokus].pos, peta = id("jk-peta"), ps = tinggi >= 190 ? .256 : .2;
    elGambar.innerHTML = dekat ? GK.dekat(T, { W: w, tinggi: tinggi, pos: pos, n: n, tuju: tuju, dadu: daduTampak, fokus: fokus, aku: mata(), baru: baru }) : PK.klasik(T, { W: w, tuju: tuju, fokus: fokus, baru: baru, nama: nama });
    // tulisan yang lebih lebar dari petaknya dirapatkan, bukan dikecilkan
    elGambar.querySelectorAll("text[data-muat]").forEach(function (t) { var m = +t.getAttribute("data-muat"); if (t.getComputedTextLength() > m) { t.setAttribute("textLength", m); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); } });
    app.querySelector(".jk-papan").classList.toggle("jk-dekat", dekat);
    peta.style.width = Math.round(362 * ps + 12) + "px"; peta.style.height = Math.round(334 * ps + 12 + (tinggi >= 190 ? 22 : 0)) + "px"; peta.classList.toggle("jk-tanpa-teks", tinggi < 190);
    peta.setAttribute("aria-label", "Lihat seluruh papan"); peta.tabIndex = dekat ? 0 : -1;
    id("jk-tampil").textContent = dekat ? "Seluruh papan" : "Lihat dekat";
    // tombol tembus pandang di atas tiap petak besar: ketuk untuk keterangan sewa
    var urut = dekat ? GK.jendela(pos, n) : I.PETAK.map(function (_, t) { return t; }), sidik = urut.join() + "-" + w;
    if (elUbin.dataset.sidik !== sidik) { elUbin.dataset.sidik = sidik; elUbin.innerHTML = urut.map(function (t) { var k = dekat ? null : PK.kotakKlasik(w, t); return '<button type="button" data-kl-t="' + t + '"' + (k ? ' style="left:' + k[0].toFixed(2) + "%;top:" + k[1].toFixed(2) + "%;width:" + k[2].toFixed(2) + "%;height:" + k[3].toFixed(2) + '%"' : "") + "></button>"; }).join(""); }
    [].forEach.call(elUbin.children, function (b, k) { b.setAttribute("aria-label", tempat(urut[k]) + ", " + GK.ketPetak(T, urut[k], { aku: mata() }).toLowerCase() + ". Buka keterangan"); });
  }
  function segarOrang() {
    T.pemain.forEach(function (p, i) {
      var e = elOrang[i], n = jumlahLapak(T, i), aktif = !G.s.tamat && G.pelaku === i, ket = p.keluar ? "Bangkrut" : p.tahan > 0 ? "Tertahan" : n + " lapak";
      e.querySelector("strong").textContent = p.keping; e.querySelector("small").textContent = ket;
      e.classList.toggle("jk-aktif", aktif); e.classList.toggle("jk-usai", !!p.keluar); if (aktif) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current");
      e.setAttribute("aria-label", nama(i) + ", " + p.keping + " keping, " + ket.toLowerCase() + (p.utang ? ", utang " + p.utang : "") + (jauh() && G.hadir[i] ? ", " + SINYAL[G.hadir[i]].toLowerCase() : "") + ". Lihat harta");
    });
  }
  function segarRiwayat() { var o = id("jk-riwayat"); o.innerHTML = ""; if (!riwayat.length) o.append(el("li", "", "Perahu siap berangkat.")); riwayat.slice().reverse().forEach(function (r) { var li = el("li"); if (r[0] != null && r[0] >= 0) li.innerHTML = '<span class="jm-cap jm-p' + r[0] + '">' + ikon(GK.LAMBANG[r[0]]) + "</span>"; li.append(el("span", "", r[1])); o.append(li); }); }
  function segar() { gambar(); segarOrang(); segarRiwayat(); }
  function catatRiwayat(p, t) { if (!t) return; riwayat.push([p, t]); riwayat = riwayat.slice(-3); segarRiwayat(); }

  /* ---------- kata ---------- */
  function teksEv(e) {
    var n = nama(e.p), t = e.t != null ? tempat(e.t) : "";
    switch (e.jenis) {
      case "beli": return n + " membeli " + t + ", " + e.jml + " keping.";
      case "naik": return e.gratis ? "Tukang kayu menaikkan lapak " + namaO(e.p) + " di " + t + " jadi " + KE[e.tingkat] + "." : n + " membangun " + KE[e.tingkat] + " di " + t + ".";
      case "tebus": return n + " menebus " + t + ".";
      case "bayar": return e.sebab === "keluar" ? n + " membayar " + e.jml + " untuk keluar dari Air Surut." : e.ke < 0 ? n + " membayar " + e.jml + " ke Kas Kampung." : n + " bayar sewa " + e.jml + " ke " + namaO(e.ke) + ".";
      case "gratis": return n + " singgah gratis di " + t + ", lapaknya sedang digadai.";
      case "jual": return n + " menjual bangunan di " + t + ", dapat " + e.dapat + ".";
      case "gadai": return n + " menggadaikan " + t + ", dapat " + e.dapat + ".";
      case "utang": return n + " berutang " + C.utang + " ke Kas Kampung.";
      case "kartu": return (e.tumpukan === "kabar" ? "Kabar Sungai" : "Titipan Pelanggan") + " untuk " + namaO(e.p) + ": " + (e.tumpukan === "kabar" ? I.KABAR : I.TITIPAN)[e.no].judul + ".";
      case "tertahan": return n + " tertahan di Air Surut.";
      case "bebas": return e.cara === "bayar" ? n + " membayar " + e.jml + " dan keluar dari Air Surut." : e.cara === "kartu" ? n + " memakai kartu Air pasang dan bebas." : n + " dapat dadu kembar dan keluar dari Air Surut.";
      case "masih-tertahan": return n + " belum dapat dadu kembar. " + (e.sisa > 0 ? "Sisa " + e.sisa + " kali coba." : "Giliran depan wajib bayar.");
      case "lengkap": return "Kelompok " + I.KELOMPOK[e.k] + " lengkap milik " + namaO(e.p) + ". Sewa tanahnya dua kali lipat.";
      case "bangkrut": return n + " bangkrut. Semua lapaknya kosong lagi.";
      case "upah": return n + " lewat Berangkat, dapat upah " + e.jml + ".";
      case "belum-cukup": return "Keping " + namaO(e.p) + " belum cukup untuk membeli " + t + ".";
      default: return "";
    }
  }
  // akibat singgah di petak t untuk pemain yang sedang memilih langkah, singkat
  // pilihan lawan (komputer atau pemain di HP lain) ikut ditampilkan, jadi "Milikmu" di sana berarti milik dia
  function akibat(t) { var x = akibatKu(t); return manusia(G.s.giliran) ? x : x.replace("Milikmu", "Miliknya"); }
  function akibatKu(t) {
    var s = G.s, i = s.giliran, p = s.pemain[i], P = I.PETAK[t], m = s.milik[t], x;
    if (P.jenis === "kabut") return "Ditarik ke Air Surut, tertahan";
    if (P.jenis === "iuran") return "Bayar " + P.bayar + " ke Kas Kampung";
    if (P.jenis === "kabar") return "Buka satu Kabar Sungai";
    if (P.jenis === "titipan") return "Buka satu Titipan Pelanggan";
    if (P.jenis === "mulai") return "Dapat upah " + C.upah;
    if (P.jenis === "singgah") return "Singgah saja, aman";
    if (P.jenis === "istirahat") return "Minum teh, aman";
    if (!m) return p.keping >= I.harga(t) ? "Bisa beli " + I.harga(t) : "Harga " + I.harga(t) + ", keping belum cukup";
    if (m.p !== i) { x = I.sewa(s, t, s.dadu[0] + s.dadu[1]); return x ? "Sewa " + x + " ke " + nama(m.p) : "Sedang digadai, gratis"; }
    if (m.g) return p.keping >= I.tebusan(t) ? "Bisa tebus " + I.tebusan(t) : "Milikmu, masih digadai";
    return P.jenis === "lapak" && m.t < 3 ? (p.keping >= I.biayaBangun(t) ? "Bisa naik jadi " + KE[m.t + 1] + " " + I.biayaBangun(t) : "Milikmu, keping belum cukup untuk membangun") : "Milikmu, aman";
  }

  /* ---------- panel giliran: selalu menyebut apa yang harus dilakukan, tiap tombol menulis akibatnya ---------- */
  function tombol(o) { return '<button type="button" class="btn ' + (o.gold ? "gold" : "ghost") + " " + (o.kelas || "") + '" data-kl-l="' + o.l + '"' + (o.warna ? ' style="--k:' + o.warna + '"' : "") + ">" + (o.gambar || "") + "<b>" + o.t + "</b>" + (o.k ? "<span>" + o.k + "</span>" : "") + "</button>"; }
  function isiPanel() {
    var s = G.s, i = s.giliran, p = s.pemain[i], t = p.pos, P = I.PETAK[t], m = s.milik[t], sah = I.sah(s), b = [], teks, kelas = "", v;
    if (s.fase === "lempar" && !p.tahan) return { teks: "Lempar dua dadu, lalu pilih langkahmu.", isi: tombol({ l: 0, t: "Lempar dadu", gold: true, gambar: A.dadu(3) + A.dadu(5) }), kelas: "jm-satu" };
    if (s.fase === "lempar") {
      if (sah.indexOf(L.BAYAR_TAHAN) >= 0) b.push(tombol({ l: L.BAYAR_TAHAN, t: "Bayar " + hargaT(C.keluar), k: "Langsung bebas, lalu lempar dadu", gold: true }));
      if (sah.indexOf(L.KARTU_TAHAN) >= 0) b.push(tombol({ l: L.KARTU_TAHAN, t: "Pakai kartu Air pasang", k: "Bebas tanpa bayar, lalu lempar dadu", gold: sah.indexOf(L.BAYAR_TAHAN) < 0 }));
      if (sah.indexOf(1) >= 0) b.push(tombol({ l: 0, t: "Coba lempar kembar", k: p.tahan > C.cobaTahan ? "Kembar bebas. Bukan kembar: bayar " + C.keluar + " lalu jalan" : "Kembar bebas dan jalan. Bukan kembar: tetap tertahan" }));
      return { teks: "Perahumu kandas di Air Surut, giliran ke-" + p.tahan + " dari 3." + (p.tahan > C.cobaTahan ? " Sekarang wajib keluar." : ""), isi: b.join(""), kelas: "jm-banyak" };
    }
    if (s.fase === "pilih") {
      sah.forEach(function (a) {
        var d = a === L.DADU_A ? [s.dadu[0]] : a === L.DADU_B ? [s.dadu[1]] : s.dadu, n = langkahDadu(s, a), ke = (t + n) % I.N;
        b.push(tombol({ l: a, gambar: '<span class="jm-pasang">' + d.map(A.dadu).join("") + "</span>", t: n + " langkah: " + tempat(ke), k: akibat(ke) + (ke < t && ke ? ". Lewat Berangkat, upah " + C.upah : ""), kelas: "jm-arus", warna: GK.warnaPetak(I.PETAK[ke]) }));
      });
      return { teks: "Pilih langkahmu: satu dadu atau jumlah keduanya.", isi: b.join(""), kelas: "jm-kolom" };
    }
    if (s.fase === "beli") {
      teks = tempat(t) + " belum ada yang punya. " + (P.jenis === "lapak" ? "Sewa tanahnya " + I.sewaLapak(t, 0, false) + ", jadi " + I.sewaLapak(t, 1, false) + " kalau sudah ada gerobak." : P.jenis === "dermaga" ? "Sewanya naik tiap kamu menambah dermaga: " + C.dermaga.join(", ") + "." : "Sewanya " + C.usaha[0] + " kali jumlah dadu tamu.");
      b.push(tombol({ l: L.BELI, t: "Beli " + hargaT(I.harga(t)), k: "Sisa kepingmu " + (p.keping - I.harga(t)), gold: true }), tombol({ l: L.LEWAT, t: "Lewat", k: "Tidak membeli" })); kelas = "jm-lebar";
    } else if (s.fase === "milik") {
      if (m.g) { teks = tempat(t) + " masih kamu gadaikan. Tebus supaya menarik sewa lagi."; b.push(tombol({ l: L.TEBUS, t: "Tebus " + hargaT(I.tebusan(t)), k: "Sisa kepingmu " + (p.keping - I.tebusan(t)), gold: true })); }
      else { v = I.sewaLapak(t, m.t + 1, false); teks = "Lapakmu di " + tempat(t) + ". Sewa naik dari " + I.sewa(s, t, 7) + " ke " + v + "."; b.push(tombol({ l: L.NAIK, t: "Naik jadi " + KE[m.t + 1] + " " + hargaT(I.biayaBangun(t)), k: "Sisa kepingmu " + (p.keping - I.biayaBangun(t)), gold: true })); }
      b.push(tombol({ l: L.LEWAT, t: "Lewat", k: "Simpan keping" })); kelas = "jm-lebar";
    } else {
      teks = "Kamu harus membayar " + s.tagih.jml + " keping, baru punya " + p.keping + ". Pilih cara menutupnya."; kelas = "jm-banyak";
      sah.slice().reverse().forEach(function (a) {
        if (a === L.UTANG) b.push(tombol({ l: a, t: "Utang " + hargaT(C.utang), k: "Sekali saja. Dipotong " + C.utangBalik + " dari hartamu di akhir", gold: true }));
        else if (a >= L.JUAL) b.push(tombol({ l: a, t: "Jual bangunan di " + tempat(a - L.JUAL), k: "Dapat " + I.uangJual(a - L.JUAL) + ", turun jadi " + KE[s.milik[a - L.JUAL].t - 1] }));
        else b.push(tombol({ l: a, t: "Gadai " + tempat(a - L.GADAI), k: "Dapat " + I.uangGadai(a - L.GADAI) + ", tidak menarik sewa dulu" }));
      });
    }
    return { teks: teks, isi: b.join(""), kelas: kelas };
  }
  function panel(diam, pilihan) {
    var e = id("jk-panel"), s = G.s, i = s.giliran, o = diam ? { teks: diam, isi: "", kelas: "" } : isiPanel();
    e.className = "jm-panel jk-panel jm-p" + i;
    // isi tombol seluruhnya dari kode (nama petak, angka dari inti), tidak ada teks dari simpanan
    if (pilihan != null) o.teks = nama(i) + " memilih langkah.";
    e.innerHTML = "<header><b>" + (i === aku() ? "Giliranmu" : "Giliran " + nama(i)) + "</b>" + (jauh() ? '<em class="jm-jam" aria-hidden="true"></em>' : "") + "<span>Putaran " + s.putaran + " dari " + s.maks + (s.dadu ? ", dadu " + s.dadu[0] + " dan " + s.dadu[1] : "") + '</span></header><p class="jm-teks">' + o.teks + '</p><div class="jm-aksi ' + o.kelas + '">' + o.isi + "</div>";
    e.classList.toggle("jm-diam", !!diam || pilihan != null);
    if (J) J.tandai(jauh() && !diam && pilihan == null); if (jauh()) hitungMundur();
    if (pilihan != null) e.querySelectorAll("[data-kl-l]").forEach(function (b) { b.disabled = true; b.classList.toggle("jm-dipilih", +b.dataset.klL === pilihan); });
    // pemakai papan ketik tetap di panel
    if (!diam && pilihan == null && document.activeElement === document.body) e.focus({ preventScroll: true });
  }

  /* ---------- efek: hanya transform dan opacity ---------- */
  function seru(teks, besar) { var e = id("jk-seru"); if (!e) return; e.textContent = teks; e.className = "jk-seru" + (besar ? " jk-besar" : ""); ulangKelas(e, "jk-muncul"); clearTimeout(hSeru); hSeru = setTimeout(function () { e.classList.remove("jk-muncul"); }, 1500); }
  // keping pemain p berubah d, angkanya melompat
  function geser(p, d) {
    if (!d) return; T.pemain[p].keping += d; var e = elOrang[p]; segarOrang(); ulangKelas(e, d > 0 ? "jk-dapat" : "jk-keluar");
    if (gerak()) { var u = el("span", "jk-ubah " + (d > 0 ? "jk-plus" : "jk-min"), (d > 0 ? "+" : "") + d); u.setAttribute("aria-hidden", "true"); u.addEventListener("animationend", function () { u.remove(); }); e.append(u); }
  }
  function gulirDadu(d) {
    R.Bunyi.dadu(gerak() ? 900 * laju() : 0); if (!gerak()) { daduTampak = d; gambar(); return tunggu(150); }
    var w = laju(), k = el("div", "jk-gulir"); k.setAttribute("aria-hidden", "true"); k.innerHTML = "<span>" + A.dadu(d[0] % 6 + 1) + "</span><span>" + A.dadu(d[1] % 6 + 1) + "</span>"; k.style.setProperty("--w", w); id("jk-papan").append(k);
    [.25, .5, .72].forEach(function (f, i) { setTimeout(function () { [].forEach.call(k.children, function (x, j) { x.innerHTML = A.dadu(i === 2 ? d[j] : 1 + (d[j] + i * 2 + j + 1) % 6); }); }, 900 * f * w); });
    return tunggu(1350 * w).then(function () { daduTampak = d; gambar(); k.classList.add("jk-hilang"); setTimeout(function () { k.remove(); }, 260); });
  }
  // bidak melangkah petak demi petak; tampilan mendekat ikut bergeser, termasuk saat membelok di sudut
  function melangkah(p, dari, ke, maju) {
    var n = maju ? (ke - dari + I.N) % I.N : (dari - ke + I.N) % I.N, arah = maju ? 1 : I.N - 1, lama = (n > 12 ? 70 : 200) * laju(), i = 0;
    if (!gerak() || !n) { T.pemain[p].pos = ke; gambar(); return tunggu(120); }
    function satu() { T.pemain[p].pos = (T.pemain[p].pos + arah) % I.N; gambar(); R.Bunyi.taruh(i); i++; return tunggu(lama).then(function () { if (i < n) return satu(); }); }
    return satu();
  }
  function kartu(e) {
    var D = (e.tumpukan === "kabar" ? I.KABAR : I.TITIPAN)[e.no], k = id("jk-kartu"), milikku = manusia(e.p), tb = null, dalam = el("div", "jk-kartu-dalam jk-" + e.tumpukan);
    if (!milikku) D = A.kabarLawan(D, nama(e.p));
    dalam.append(el("small", "", (e.tumpukan === "kabar" ? "Kabar Sungai" : "Titipan Pelanggan") + (e.p === aku() ? "" : " untuk " + nama(e.p))), el("b", "", D.judul), el("p", "", D.teks));
    if (milikku) { tb = el("button", "btn sm gold", "Lanjut"); tb.type = "button"; tb.dataset.kl = "kartu"; dalam.append(tb); }
    k.innerHTML = ""; k.append(dalam); k.setAttribute("aria-label", (e.tumpukan === "kabar" ? "Kabar Sungai: " : "Titipan Pelanggan: ") + D.judul); k.classList.add("jk-buka"); R.Bunyi.bagus(); R.umumkan(D.judul + ". " + D.teks); if (tb) tb.focus({ preventScroll: true });
    return new Promise(function (selesai) {
      var sudah = false; tutupKartu = function () { if (sudah) return; sudah = true; tutupKartu = null; k.classList.remove("jk-buka"); selesai(); };
      // online: kartu menutup sendiri, permainan di HP lain tidak menunggu
      if (!tb || jauh()) tunggu(jauh() ? (tertinggal() > 0 ? 900 : 3000) : atur().cepat ? 1100 : 2600).then(function () { if (!sudah) tutupKartu(); });
    });
  }

  // baru dibeli atau naik: rumahnya melompat berdiri. Di seluruh papan kartunya muncul di tengah, jadi tulisan seru tidak dipakai
  function tunjukBaru(t, teks, besar) {
    var tanda = sesi, dekat = tampil === "dekat"; baru = t; gambar(); if (dekat) seru(teks, besar); R.Bunyi.bagus();
    return jeda(dekat ? 1000 : 1500).then(function () { if (tanda !== sesi) return; baru = null; gambar(); });
  }

  /* ---------- memutar kejadian ---------- */
  function mainkan(e) {
    var p = e.p, tk = teksEv(e), m; if (tk) { catatRiwayat(p, tk); R.umumkan(tk); }
    switch (e.jenis) {
      case "dadu": return gulirDadu(e.dadu);
      case "jalan": if (SERU_JALAN[e.sebab]) seru(SERU_JALAN[e.sebab]); return melangkah(p, e.dari, e.ke, e.maju).then(function () { return jeda(160); });
      case "upah": geser(p, e.jml); seru("Upah " + e.jml + "!"); R.Bunyi.bagus(); return jeda(500);
      case "beli": T.milik[e.t] = { p: p, t: 0, g: false }; geser(p, -e.jml); return tunjukBaru(e.t, "Rumah baru!");
      case "naik": m = T.milik[e.t]; if (m) m.t = e.tingkat; if (!e.gratis) geser(p, -I.biayaBangun(e.t)); return tunjukBaru(e.t, e.tingkat === 3 ? "Kedai besar!" : "Jadi " + KE[e.tingkat] + "!", e.tingkat === 3);
      case "tebus": m = T.milik[e.t]; if (m) m.g = false; geser(p, -I.tebusan(e.t)); gambar(); R.Bunyi.bagus(); return jeda(800);
      case "gadai": m = T.milik[e.t]; if (m) m.g = true; geser(p, e.dapat); gambar(); return jeda(600);
      case "jual": m = T.milik[e.t]; if (m) m.t = e.tingkat; geser(p, e.dapat); gambar(); return jeda(600);
      case "utang": geser(p, C.utang); T.pemain[p].utang += C.utangBalik; return jeda(500);
      case "bayar": if (!e.jml) return jeda(100); geser(p, -e.jml); if (e.ke >= 0) { geser(e.ke, e.jml); seru("Sewa " + e.jml + "!", e.jml > 99); R.Bunyi.bagus(); } else seru("Bayar " + e.jml); return jeda(900);
      case "kartu": return kartu(e).then(function () { if (e.simpan) T.pemain[p].bebas++; geser(p, e.dapat); e.lain.forEach(function (d, j) { geser(j, d); }); return jeda(e.dapat ? 600 : 250); });
      case "tertahan": T.pemain[p].pos = I.AIR_SURUT; T.pemain[p].tahan = 1; segar(); seru("Tertahan di Air Surut!", true); R.Bunyi.salah(); return jeda(1500);
      case "bebas": T.pemain[p].tahan = 0; if (e.cara === "bayar") geser(p, -e.jml); if (e.cara === "kartu") T.pemain[p].bebas--; segarOrang(); seru("Bebas!"); return jeda(700);
      case "masih-tertahan": seru("Belum kembar"); return jeda(700);
      case "lengkap": seru(I.KELOMPOK[e.k] + " lengkap!", true); R.Bunyi.bagus(); return jeda(1350);
      case "bangkrut": e.lepas.forEach(function (t) { T.milik[t] = null; }); T.pemain[p].keluar = true; T.pemain[p].keping = 0; segar(); seru(nama(p) + " bangkrut", true); R.Bunyi.kalah(); return jeda(2200);
      case "putaran": T.putaran = e.putaran; return jeda(200);
      case "gratis": case "belum-cukup": return jeda(550);
      default: return jeda(60);
    }
  }

  /* ---------- alur ---------- */
  var bisaMain = function () { return view === "main" && !!G && !sibuk && !G.s.tamat && manusia(G.s.giliran) && !(jauh() && (G.kirim === G.n || tertinggal() > 0)); };
  function teksSibuk(p) { var t = tempat(G.s.pemain[p].pos); return nama(p) + { beli: " melihat-lihat " + t + ".", milik: " menengok lapaknya di " + t + ".", kurang: " mencari keping tambahan.", lempar: " menimbang cara keluar dari Air Surut." }[G.s.fase]; }
  function proses() {
    if (!G || view !== "main") return;
    if (jauh() && putarJauh()) return;
    if (G.s.tamat) return selesai();
    var p = G.s.giliran, ganti = p !== G.pelaku, tanda = sesi, l; G.pelaku = fokus = p; T = salin(G.s);
    if (manusia(p)) {
      sibuk = false; segar(); panel(); tampakkanPanel();
      // online: bunyi dan tulisan sekali tiap giliran. Bergantian: sebut siapa yang memegang HP sekarang
      if (jauh()) kabariGiliran(); else { if (aku() < 0 && ganti) seru("Giliran " + nama(p)); if (G.s.fase === "lempar") R.Bunyi.tik(); }
      R.umumkan((G.s.fase === "lempar" ? (aku() >= 0 ? "Giliranmu. " : "Giliran " + nama(p) + ". ") : "") + id("jk-panel").querySelector(".jm-teks").textContent); return;
    }
    if (jauh()) { sibuk = false; segar(); if (G.s.fase === "pilih") panel(null, -1); else panel(G.s.fase === "lempar" && !G.s.pemain[p].tahan ? nama(p) + " bersiap melempar dadu." : teksSibuk(p)); if (ganti) tampakkanPanel(); return; }
    sibuk = true; segar(); l = I.pikir(G.s, G.level);
    if (G.s.fase === "pilih") panel(null, l); else panel(G.s.fase === "lempar" && l <= 36 ? nama(p) + " melempar dadu." : teksSibuk(p));
    if (ganti) tampakkanPanel();
    jeda(G.s.fase === "pilih" ? 850 : 400).then(function () { if (tanda === sesi) laku(l); });
  }
  // HP pendek: kartu juragan, papan, dan tombol giliran diusahakan muat satu layar (digulir ke atas papan).
  // Kalau panelnya terlalu tinggi untuk itu, tombol giliran yang didahulukan.
  function tampakkanPanel() {
    var m = id("jk-main"), e = id("jk-panel"), atas = m.getBoundingClientRect().top, r = e.getBoundingClientRect(), muat = r.bottom - atas <= window.innerHeight - 4, halus = gerak() ? "smooth" : "auto";
    if (muat) { if (atas < -1 || r.bottom > window.innerHeight) m.scrollIntoView({ block: "start", behavior: halus }); }
    else if (r.bottom > window.innerHeight || r.top < 0) e.scrollIntoView({ block: r.height > window.innerHeight ? "start" : "nearest", behavior: halus });
  }
  function matikanPanel(l) { var e = id("jk-panel"); e.classList.add("jm-diam"); e.querySelectorAll("[data-kl-l]").forEach(function (b) { b.disabled = true; if (+b.dataset.klL === l) b.classList.add("jm-dipilih"); }); }
  // tombol di panel: 0 = lempar dadu. Satu HP: angkanya dari benih permainan, bukan dari layar. Online: dikirim sebagai niat, dadunya dari wasit.
  function pilih(l) { if (jauh()) kirimNiat(l); else laku(G.s.fase === "lempar" && l === 0 ? I.lemparan(G.s) : l); }
  function laku(l) {
    var h, tanda = sesi; try { h = I.jalankan(G.s, l); } catch (e) { return; }
    G.s = h.s; sibuk = true; simpan(); if (h.s.tamat && !jauh()) R.hapus(K_SIMPAN);
    matikanPanel(l); gambar();
    h.ev.reduce(function (a, e) { return a.then(function () { if (tanda === sesi) return mainkan(e); }); }, Promise.resolve()).then(function () { return jeda(120); }).then(function () { if (tanda === sesi) proses(); });
  }
  // Layar akhir. Menang lawan komputer mengirim Skor Juara (lihat akhir fungsi); rekor menang hanya dicatat di HP ini untuk lawan komputer.
  function selesai() {
    var s = G.s, u = I.peringkat(s), juara = u[0], menang = aku() >= 0 && juara === aku(), kotak = id("jk-hasil"), urut = u.indexOf(aku()) + 1; sibuk = true; T = salin(s); fokus = juara; daduTampak = null; tampil = "seluruh"; segar(); clearTimeout(hSeru); id("jk-seru").classList.remove("jk-muncul");
    // main online tidak menyentuh permainan lama yang tersimpan
    if (jauh()) { segarJauh(); if (J) J.tandai(false); } else R.hapus(K_SIMPAN);
    if (G.level) { var rek = R.muat(K_REKOR) || {}, r = rek[G.level]; r = r && Number.isInteger(r.main) && Number.isInteger(r.menang) ? r : { main: 0, menang: 0 }; r.main++; if (menang) r.menang++; rek[G.level] = r; R.simpan(K_REKOR, rek); }
    var kaya = s.pemain.map(function (_, i) { return I.kekayaan(s, i); }), selisih = u.length > 1 ? "Selisih " + (kaya[juara].total - kaya[u[1]].total) + " keping dari " + nama(u[1]) + "." : "";
    var h2 = el("h2", "", menang ? "Kamu juragan terkaya!" : urut ? "Kamu juragan ke-" + urut : nama(juara) + " juragan terkaya!"), ol = el("ol", "jk-peringkat");
    var ket = el("p", "small", menang || !urut ? selisih : nama(juara) + " paling kaya kali ini. Berlayar sekali lagi?");
    u.forEach(function (p, no) {
      var k = kaya[p], li = el("li", "jm-p" + p + (no ? "" : " jk-juara")); li.innerHTML = '<span class="jk-no">' + (no + 1) + '</span><i class="jk-t">' + GK.tokoh(p) + "</i><b></b><strong></strong><small></small>";
      li.querySelector("b").textContent = nama(p); li.querySelector("strong").textContent = s.pemain[p].keluar ? "0" : k.total;
      li.querySelector("small").textContent = s.pemain[p].keluar ? "Bangkrut" : "Keping " + k.keping + ", lapak " + k.lapak + (k.utang ? ", utang " + k.utang : ""); ol.append(li);
    });
    var lagi = el("button", "btn gold", "Main lagi"), ganti = el("button", "btn ghost sm", G.level ? "Ganti lawan" : "Ke pilihan main"), tunggu2 = null; lagi.type = ganti.type = "button"; lagi.dataset.kl = "lagi"; ganti.dataset.kl = "lobi";
    if (jauh()) { ganti.textContent = "Keluar"; ganti.dataset.kl = "keluar"; if (!D.lihat().tuan) { lagi.hidden = true; tunggu2 = el("p", "small", "Mau main lagi? Tunggu di sini. Tuan rumah yang membuka permainan berikutnya."); } }
    id("jk-panel").hidden = true; id("jk-riwayat").hidden = true; id("jk-alat").hidden = true;
    kotak.innerHTML = ""; kotak.append(h2, ket, el("p", "small muted", "Harta = keping + nilai lapak dan bangunan, dikurangi utang."), ol); if (tunggu2) kotak.append(tunggu2); kotak.append(lagi, ganti); kotak.hidden = false; kotak.scrollIntoView({ block: "start", behavior: gerak() ? "smooth" : "auto" });
    R.umumkan(h2.textContent + " " + ket.textContent);
    if (menang || aku() < 0) R.rayakan(kotak); else R.hibur(kotak);
    /* menang lawan komputer mengirim Skor Juara, sama dengan versi Cepat; bergantian dan online tidak */
    if (menang && G.level && !jauh()) R.juara(ID, G.level, kotak);
    (lagi.hidden ? ganti : lagi).focus({ preventScroll: true });
  }

  /* ---------- main online: HP tuan rumah jadi wasit dan mengacak dadu (../game-bersama/daring-ramai.js) ----------
     Layar memutar daftar langkah resmi satu per satu; ketukan pemain dikirim sebagai niat dan baru jalan sesudah disahkan.
     Tidak memakai jatah, tidak mengirim skor (sama dengan versi Cepat). Pemain yang dua giliran berturut-turut tidak menjawab dijalankan komputer sampai menekan "Aku kembali". */
  var SINYAL = ["Sinyal bagus", "Sinyal lemah", "Sedang pergi"];
  var KABAR_TUAN = ["", "Sinyal tuan rumah lemah. Tunggu sebentar.", "Tuan rumah sedang terputus. Permainan menunggu dia kembali, keping dan lapak kalian aman."];
  // h = 0, 1, 2 dari kode
  function tandaSinyal(h) { return '<svg class="jm-sinyal jm-h' + h + '" viewBox="0 0 18 14" aria-hidden="true"><rect x="1" y="9" width="4" height="4" rx="1"/><rect x="7" y="5" width="4" height="8" rx="1"/><rect x="13" y="1" width="4" height="12" rx="1"/></svg>'; }
  function kirimNiat(l) {
    var x = G.s.fase === "lempar" && l === 0 ? "lempar" : l; G.kirim = G.n; if (J) J.tandai(false); matikanPanel(l); gambar();
    if (!D.niat(x)) { G.kirim = -1; proses(); }
  }
  // Putar langkah resmi berikutnya. Tertinggal jauh (HP sempat tertidur) = langsung ke keadaan terakhir, geraknya tidak menumpuk.
  function putarJauh() {
    var Lh = D.lihat(), sisa = Lh.langkah.length - G.n; if (sisa <= 0) return false;
    if (sisa > 6 || document.hidden) { G.n = Lh.langkah.length; G.s = Lh.state; G.pelaku = G.s.giliran; daduTampak = G.s.dadu; riwayat = bacaUlang(G.s); return false; }
    laku(Lh.langkah[G.n++]); return true;
  }
  function kabariGiliran() { if (G.kabari === G.s.urut) return; G.kabari = G.s.urut; R.Bunyi.bagus(); seru("Giliranmu!"); }
  function segarJauh() {
    if (!jauh() || !D || view !== "main") return;
    var Lh = D.lihat(), kb = id("jk-berita"), diam = !G.s.tamat && Lh.nyala && Lh.diam;
    var teks = G.s.tamat ? "" : !Lh.nyala ? "Sinyalmu terputus. Sedang menyambung lagi." : diam ? "Dua giliran kamu tidak menjawab, jadi perahumu dijalankan komputer dulu." : KABAR_TUAN[Lh.tuan ? 0 : Lh.hadirTuan];
    kb.hidden = !teks; if (kb.firstChild.textContent !== teks) kb.firstChild.textContent = teks; kb.lastChild.hidden = !diam;
    elOrang.forEach(function (e, i) {
      var k = Lh.kursi[i], h = G.hadir[i], t; if (!k || h === k.hadir) return; G.hadir[i] = k.hadir;
      if (k.komputer) return; e.querySelector(".jm-sg").innerHTML = tandaSinyal(k.hadir);
      // tuan rumah punya kabar sendiri di atas
      if (h == null || (i === 0 && !Lh.tuan) || i === G.aku) return;
      t = nama(i) + (k.hadir === 2 ? " sedang pergi. Perahunya dijalankan komputer dulu." : k.hadir ? " sinyalnya lemah." : " kembali."); catatRiwayat(i, t); if (k.hadir !== 1) R.umumkan(t);
    });
    segarOrang(); hitungMundur();
  }
  function hitungMundur() {
    if (!jauh() || !D || view !== "main") return; var e = id("jk-panel"), j = e.querySelector(".jm-jam"); if (!j) return;
    var Lh = D.lihat(), i = G.s.giliran, k = Lh.kursi[i], jalan = !G.s.tamat && !sibuk && Lh.nyala && !Lh.hadirTuan && k && !k.komputer && k.hadir < 2 && !(i === G.aku && Lh.diam) && G.n === Lh.langkah.length && G.kirim !== G.n, dtk = Math.min(30, Math.ceil(Lh.sisa / 1000));
    j.textContent = jalan ? dtk : ""; e.classList.toggle("jm-waktu", !!jalan); e.classList.toggle("jm-buru", !!jalan && dtk <= 10); e.style.setProperty("--sisa", jalan ? dtk / 30 : 0);
  }

  /* ---------- cara main: empat langkah bergambar (gambar tetap dari kode) ---------- */
  var gbr = function (x) { return '<svg viewBox="0 0 320 180" aria-hidden="true">' + x + "</svg>"; }, kata = function (x, y, t) { return '<text class="tu-kata jk-tu" x="' + x + '" y="' + y + '">' + t + "</text>"; };
  var isiSvg = function (h) { return h.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, ""); }, taruh = function (x, y, k, isi, p) { return '<g class="' + (p == null ? "" : "jm-p" + p) + '" transform="translate(' + x + " " + y + ") scale(" + k + ')">' + isi + "</g>"; };
  var panah = function (x, y) { return '<path class="tu-panah" d="M' + x + " " + y + 'h22m-8-7l8 7-8 7"/>'; }, orang = function (x, y, k, p) { return taruh(x, y, k, isiSvg(GK.tokoh(p))); }, dd = function (x, y, n) { return taruh(x, y, 1.1, isiSvg(A.dadu(n))); };
  var petakT = function (x, w, warna, t) { return '<rect x="' + x + '" y="84" width="' + w + '" height="48" rx="7" fill="' + warna + '" stroke="#2B1A12" stroke-width="2.5"/><text class="tu-kata jk-tu" x="' + (x + w / 2) + '" y="116" style="fill:#2B1A12">' + t + "</text>"; };
  var TUTOR = [
    { judul: "Lempar, lalu pilih langkah", teks: "Pakai satu dadu, atau jumlah keduanya.", rinci: ["Kamu sendiri yang memilih perahumu berhenti di petak mana."],
      gambar: gbr(dd(116, 14, 2) + dd(166, 14, 5) + orang(40, 128, 1.5, 0) + petakT(84, 64, GK.WARNA[3], "2") + petakT(160, 64, GK.WARNA[1], "5") + petakT(236, 64, GK.WARNA[5], "7") + kata(160, 164, "Maju 2, 5, atau 7 petak")) },
    { judul: "Beli lapak, lalu bangun", teks: "Berhenti di lapak kosong, kamu boleh membelinya.", rinci: ["Berhenti lagi di lapakmu sendiri: bangun gerobak, lalu kedai, lalu kedai besar."],
      gambar: gbr(taruh(14, 56, 1.5, isiSvg(A.lapak(1, "daun")), 0) + panah(92, 96) + taruh(122, 46, 1.7, isiSvg(A.lapak(2, "daun")), 0) + panah(208, 96) + taruh(236, 44, 1.6, isiSvg(A.lapak(3, "daun")), 0) + kata(50, 158, "Gerobak") + kata(160, 158, "Kedai") + kata(262, 158, "Kedai besar")) },
    { judul: "Lawan singgah, bayar sewa", teks: "Lawan yang berhenti di lapakmu membayar sewa.", rinci: ["Makin besar bangunannya, makin mahal.", "Semua lapak satu warna milikmu: sewa tanahnya dua kali lipat."],
      gambar: gbr(orang(58, 118, 2.2, 1) + A.di("keping", 112, 70, 26) + A.di("keping", 140, 54, 26) + A.di("keping", 168, 70, 26) + taruh(204, 36, 1.9, isiSvg(A.lapak(2, "daun")), 0) + kata(160, 160, "Teko membayar sewa ke kamu")) },
    { judul: "Awas Air Surut", teks: "Tertahan? Bayar, pakai kartu, atau lempar dadu kembar.", rinci: ["Petak Kabut Tebal menarik perahumu ke Air Surut.", "Keluar dengan membayar " + C.keluar + " keping, kartu Air pasang, atau dadu kembar.", "Sesudah putaran terakhir, juragan yang hartanya paling banyak menang.", "Keping hanya untuk bermain."],
      gambar: gbr('<path class="tu-air" d="M-10 160C60 136 110 178 170 158S280 136 330 160"/>' + orang(48, 130, 2, 0) + A.di("keping", 96, 44, 40) + kata(118, 108, "Bayar " + C.keluar) + '<rect class="tu-kertas" x="172" y="30" width="44" height="58" rx="8"/>' + A.di("ombak", 180, 44, 28, "tu-tinta") + kata(194, 108, "Kartu") + dd(228, 40, 4) + dd(272, 40, 4) + kata(272, 108, "Kembar")) }
  ];
  function tutor() { return R.tutorial("Juragan Mahakam Klasik", TUTOR); }

  /* ---------- kartu keterangan (dialog bergaya sama dengan versi Cepat) ---------- */
  function dialog(judul, isi) {
    var d = el("dialog", "gm-dialog jm-kartu"), bar = el("div", "gm-dialog-aksi"), x = el("button", "btn sm", "Tutup"); x.type = "button"; d.setAttribute("aria-label", judul);
    d.innerHTML = isi; bar.append(x); d.append(bar); x.onclick = function () { d.close(); }; d.addEventListener("click", function (e) { if (e.target === d) d.close(); }); d.addEventListener("close", function () { d.remove(); });
    document.body.append(d); d.showModal(); x.focus(); R.Bunyi.tik(); return d;
  }
  var brs = function (a, b) { return '<tr><th scope="row">' + a + "</th><td>" + b + "</td></tr>"; };
  function bukaPetak(t) {
    var P = I.PETAK[t], m = T.milik[t], h = '<div class="jm-kepala"><span style="background:' + GK.warnaPetak(P) + ';color:#2B1A12">' + ikon(GK.ikonPetak(P) || "daun") + "</span><div><h2>" + P.nama + "</h2><p>" + (P.jenis === "lapak" ? "Kelompok " + I.KELOMPOK[P.k] : P.jenis === "dermaga" ? "Dermaga" : P.jenis === "usaha" ? "Usaha" : P.jenis === "kabar" || P.jenis === "titipan" ? "Kartu" : P.jenis === "iuran" ? "Iuran" : "Sudut papan") + "</p></div></div>";
    if (I.DIMILIKI(t)) h += "<p>" + (m ? "Milik " + namaO(m.p) + (m.g ? ", sedang digadai. Singgah di sini gratis." : P.jenis === "lapak" ? ", sekarang " + KE[m.t] + "." : ".") : "Belum ada yang punya. Harga beli " + P.harga + " keping.") + "</p>";
    if (P.jenis === "lapak") h += '<table class="jm-tabel"><thead><tr><th scope="col">Sewa kalau ada</th><th scope="col">Keping</th></tr></thead><tbody>' + brs("Tanah saja", I.sewaLapak(t, 0, false)) + brs("Tanah, satu warna lengkap", I.sewaLapak(t, 0, true)) + brs("Gerobak", I.sewaLapak(t, 1, false)) + brs("Kedai", I.sewaLapak(t, 2, false)) + brs("Kedai besar", I.sewaLapak(t, 3, false)) + '</tbody></table><p class="small">Membangun ' + I.biayaBangun(t) + " keping tiap tingkat. Digadai dapat " + I.uangGadai(t) + ", menebusnya " + I.tebusan(t) + ".</p>";
    else if (P.jenis === "dermaga") h += '<table class="jm-tabel"><thead><tr><th scope="col">Dermaga yang dimiliki</th><th scope="col">Sewa</th></tr></thead><tbody>' + C.dermaga.map(function (x, k) { return brs(k + 1, x); }).join("") + "</tbody></table>";
    else if (P.jenis === "usaha") h += "<p>Tamu membayar " + C.usaha[0] + " kali jumlah kedua dadunya. Kalau Karavan Teh dan Perahu Tambangan dimiliki satu juragan, jadi " + C.usaha[1] + " kali.</p>";
    else h += "<p>" + { mulai: "Tiap lewat atau berhenti di sini, kamu dapat upah " + C.upah + " keping.", kabar: "Berhenti di sini untuk membuka satu Kabar Sungai. Isinya bisa untung, bisa apes sedikit.", titipan: "Berhenti di sini untuk membuka satu Titipan Pelanggan: pesanan, antaran, atau belanja kecil.", iuran: "Berhenti di sini membayar " + P.bayar + " keping ke Kas Kampung.", singgah: "Singgah biasa di sini aman. Perahu yang ditarik ke sini tertahan: bayar " + C.keluar + ", pakai kartu Air pasang, atau lempar dadu kembar.", istirahat: "Minum teh dulu. Tidak terjadi apa-apa.", kabut: "Perahu yang berhenti di sini ditarik ke Air Surut dan tertahan, tanpa upah." }[P.jenis] + "</p>";
    dialog(P.nama, h);
  }
  function bukaOrang(p) {
    var s = Object.assign({}, G.s, { pemain: T.pemain, milik: T.milik }), k = I.kekayaan(s, p), q = T.pemain[p];
    dialog(nama(p), '<div class="jm-kepala jm-p' + p + '"><span>' + ikon(GK.LAMBANG[p]) + "</span><div><h2>" + nama(p) + "</h2><p>" + (q.keluar ? "Bangkrut" : "Harta sementara " + k.total) + '</p></div></div><table class="jm-tabel"><tbody>' + brs("Keping", k.keping) + brs("Nilai " + jumlahLapak(T, p) + " lapak", k.lapak) + brs("Utang", k.utang ? "-" + k.utang : 0) + brs("Kartu Air pasang", q.bebas) + "</tbody></table>" + (q.tahan > 0 ? '<p class="small">Sedang tertahan di Air Surut.</p>' : ""));
  }
  function bukaAturan() {
    dialog("Aturan singkat", "<h2>Aturan singkat</h2><ul class=\"jk-aturan\"><li>Lempar dua dadu, lalu pilih: satu dadu, dadu lainnya, atau jumlah keduanya.</li><li>Berhenti di lapak kosong: boleh beli. Berhenti di lapak sendiri: boleh naik jadi gerobak, kedai, lalu kedai besar.</li><li>Berhenti di lapak orang: bayar sewa. Satu warna lengkap membuat sewa tanahnya dua kali lipat.</li>" +
      "<li>Lewat Berangkat dapat upah " + C.upah + " keping.</li><li>Kabut Tebal dan kartu Kabut turun menarik perahumu ke Air Surut. Keluar dengan bayar " + C.keluar + ", kartu Air pasang, atau dadu kembar.</li><li>Keping kurang: jual bangunan, gadaikan lapak, atau berutang sekali ke Kas Kampung.</li><li>Sesudah putaran terakhir, harta terbanyak menang. Keping hanya untuk bermain.</li></ul>" + '<ul class="jk-kunci" aria-label="Warna kelompok lapak">' + I.KELOMPOK.map(function (k, i) { return '<li><i style="background:' + GK.WARNA[i] + '"></i>' + k + "</li>"; }).join("") + "</ul>");
  }

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; var a = b.dataset.kl;
    if (b.dataset.klL != null) { if (bisaMain() && !b.disabled) { R.Bunyi.tik(); pilih(+b.dataset.klL); } return; }
    if (b.dataset.klT != null) { if (view === "main") bukaPetak(+b.dataset.klT); return; }
    if (b.dataset.klP != null) { if (view === "main") bukaOrang(+b.dataset.klP); return; }
    if (!a) return;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level, atur().lawan + 1); else if ([2, 3, 4].indexOf(+b.dataset.n) >= 0) mulai(null, +b.dataset.n); }
    else if (a === "panjang") { ubahAtur("panjang", +b.dataset.v ? 1 : 0); R.Bunyi.tik(); app.querySelectorAll('[data-kl="panjang"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
    else if (a === "lawan") { ubahAtur("lawan", +b.dataset.v); R.Bunyi.tik(); app.querySelectorAll('[data-kl="lawan"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { G = d; bukaMain(); } else keLobi(); }
    else if (a === "aturan") bukaAturan();
    else if (a === "cara") tutor();
    else if (a === "sini") { if (jauh()) { D.sini(); R.Bunyi.tik(); } }
    else if (a === "keluar") {
      if (!jauh() || !J) return;
      if (G.s.tamat) J.keluar();
      else R.tanya(D.lihat().tuan ? "Keluar dari permainan? Kamu tuan rumah, jadi permainan berhenti untuk semua orang." : "Keluar dari permainan? Perahumu akan dijalankan komputer.", "Keluar", "Lanjut main").then(function (ya) { if (ya && jauh() && J) J.keluar(); });
    }
    else if (a === "kartu") { if (tutupKartu) tutupKartu(); }
    else if (a === "tampil") { if (view !== "main") return; tampil = tampil === "dekat" ? "seluruh" : "dekat"; R.Bunyi.tik(); gambar(); R.umumkan(tampil === "dekat" ? "Tampilan dekat." : "Seluruh papan."); }
    else if (a === "cepat") { var c = atur().cepat ? 0 : 1; ubahAtur("cepat", c); b.setAttribute("aria-pressed", c ? "true" : "false"); R.Bunyi.tik(); R.umumkan(c ? "Giliran lawan dipercepat." : "Giliran lawan kembali biasa."); }
    else if (a === "ulang") R.tanya("Tinggalkan permainan ini dan berangkat lagi dari awal?", "Berangkat lagi", "Batal").then(function (ya) { if (ya && G) mainBaru(G.level, G.s.n); });
    else if (a === "lagi") { if (!G) return; if (jauh()) D.lagi(); else mainBaru(G.level, G.s.n, G.s.panjang); }
    else if (a === "lobi") history.back();
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan main; permainan tetap tersimpan.
  document.addEventListener("click", function (e) { var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return; e.preventDefault(); history.back(); });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") keLobi(); });
  var hUkur = 0;
  window.addEventListener("resize", function () { if (view !== "main") return; clearTimeout(hUkur); hUkur = setTimeout(function () { if (view === "main") gambar(); }, 120); });
  // huruf judul datang belakangan: ukur ulang tulisan petak
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (view === "main") gambar(); });

  // juragan.js memanggil: bukaJauh(ruang, { keluar, tandai }) saat langkah pembuka tiba, kabar(apa) tiap ada kabar ruang, detik() tiap setengah detik, tutup() saat papan ditinggalkan
  function bukaJauh(d, j) {
    var Lh = d.lihat(); if (!Lh.langkah.length) return false;
    D = d; J = j; G = { jauh: true, level: null, aku: Lh.aku, n: Lh.langkah.length, kirim: -1, kabari: -1, s: Lh.state, hadir: [] }; bukaMain(); return true;
  }
  function kabar(apa) { if (view !== "main" || !jauh()) return; if (apa === "langkah") { if (!sibuk) proses(); } else if (apa !== "reaksi") segarJauh(); }
  var api = window.JuraganKlasikLayar = { ID_RUANG: ID_RUANG, lobi: lobi, kembali: null, bukaJauh: bukaJauh, kabar: kabar, detik: hitungMundur, tutup: tutup };
})();
