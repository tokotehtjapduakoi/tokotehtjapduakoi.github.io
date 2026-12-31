/* Beranda gelombang 3 (pratinjau 15 Des, pilihan pemilik 1,2,3,5,7,8,9,10):
   1+10. Papan kapur: saran minuman ikut cuaca Samarinda + "Favorit minggu ini" dari Kasir (RPC koi_favorit_minggu, hanya nama menu).
   2.  Mode Ramadan: bulan sabit + hitung mundur buka puasa (maghrib Samarinda dihitung di HP, tanpa internet).
   5.  Suara suasana (air + jangkrik malam), dibuat WebAudio tanpa file; mati sampai diketuk, berhenti kalau musik diputar.
   7.  Karavan masuk dari kiri sekali sehari, lalu parkir.
   8.  Hari besar: umbul-umbul 17 Agustus (sebulan Agustus) & Hari Jadi Samarinda 21 Januari.
   Semua teks lewat textContent (nama member tidak pernah jadi HTML). */
(function () {
  "use strict";
  var d = document, html = d.documentElement, C = window.KOI_CONFIG || {};
  var NS = "http://www.w3.org/2000/svg";
  function wita() { return new Date(Date.now() + 8 * 3600e3); }   // baca pakai getUTC*
  function dua(n) { return ("0" + n).slice(-2); }
  function bh(t) { return dua(t.getUTCMonth() + 1) + "-" + dua(t.getUTCDate()); }
  function tgl(t) { return t.getUTCFullYear() + "-" + bh(t); }
  function el(tag, cls, teks) { var e = d.createElement(tag); e.className = cls; if (teks) e.textContent = teks; return e; }

  var slogan = d.querySelector(".brand .slogan"), pil = d.querySelector(".jam-buka");
  if (!slogan || !pil) return;
  var jamHidup = d.querySelector(".jam-hidup") || pil;

  /* ---------- 8. Hari besar ---------- */
  var t0 = wita(), hari = bh(t0), jenis = t0.getUTCMonth() === 7 ? "merdeka" : hari === "01-21" ? "samarinda" : "";
  if (jenis) {
    html.classList.add("hari-" + jenis);
    var teksHari = jenis === "samarinda" ? "Selamat Hari Jadi Kota Samarinda" : hari === "08-17" ? "Dirgahayu Republik Indonesia" : "";
    if (teksHari) slogan.after(el("p", "hari-khusus", teksHari));
    var ruko = d.querySelector(".ruko");
    if (ruko) {
      var g = d.createElementNS(NS, "g"), warna = jenis === "merdeka" ? ["#C8282D", "#FFFFFF"] : ["#2E7D4F", "#F2C46B"], isi = "";
      g.setAttribute("class", "umbul"); g.setAttribute("aria-hidden", "true");
      isi += '<path d="M0 92 Q360 108 720 92 Q1080 108 1440 92" fill="none" stroke="#1F2A25" stroke-width="1.6"/>';
      for (var i = 0; i < 48; i++) {
        var x = i * 30 + 6, y = 92 + 7 * Math.sin((x % 720) / 720 * Math.PI);
        isi += '<path d="M' + x + ' ' + y.toFixed(1) + ' h18 l-9 16 z" fill="' + warna[i % 2] + '" stroke="#1F2A25" stroke-width="1" style="--i:' + (i % 6) + '"/>';
      }
      g.innerHTML = isi;
      var tali = ruko.querySelector(".lampu");
      ruko.insertBefore(g, tali);
    }
  }

  /* ---------- 2. Ramadan ---------- */
  // Perkiraan; ganti di config.js (ramadan: [["2027-02-08","2027-03-09"]]) begitu Kemenag mengumumkan.
  var RAMADAN = C.ramadan || [["2027-02-08", "2027-03-09"], ["2028-01-28", "2028-02-25"]];
  function maghrib(t) {   // menit WITA, Samarinda (-0.50, 117.15); rumus NOAA + ihtiyat 2 menit
    var awal = Date.UTC(t.getUTCFullYear(), 0, 1), n = Math.floor((Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - awal) / 864e5) + 1;
    var g = 2 * Math.PI / 365 * (n - 1), r = Math.PI / 180, lat = -0.50 * r;
    var eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
    var dek = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    var ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat) * Math.cos(dek)) - Math.tan(lat) * Math.tan(dek)) / r;
    return 720 - 4 * (117.15 - ha) - eq + 480 + 2;
  }
  var hariIni = tgl(t0), puasa = RAMADAN.some(function (p) { return hariIni >= p[0] && hariIni <= p[1]; });
  if (puasa) {
    html.classList.add("ramadan");
    var rp = el("p", "ramadan-hitung"); rp.setAttribute("aria-live", "polite");
    jamHidup.after(rp);
    var atur = function () {
      var t = wita(), m = t.getUTCHours() * 60 + t.getUTCMinutes(), mg = Math.round(maghrib(t)), s = mg - m, x;
      var pukul = Math.floor(mg / 60) + "." + dua(mg % 60);
      if (s > 180 || m < 240) x = "Buka puasa hari ini pukul " + pukul + " WITA";
      else if (s > 0) x = "Buka puasa " + (s >= 60 ? Math.floor(s / 60) + " jam " : "") + (s % 60 ? s % 60 + " menit " : "") + "lagi";
      else if (s > -120) x = "Selamat berbuka puasa";
      else x = "";
      if (rp.textContent !== x) rp.textContent = x;
    };
    atur(); setInterval(atur, 30e3);
    var bln = d.querySelector('.ruko circle[cx="1210"]');
    if (bln) {   // bulan purnama jadi sabit: lingkaran warna langit menutup sebagian
      var sab = d.createElementNS(NS, "circle");
      sab.setAttribute("class", "sabit"); sab.setAttribute("r", bln.getAttribute("r"));
      sab.setAttribute("cx", +bln.getAttribute("cx") + (+bln.getAttribute("r")) * .45); sab.setAttribute("cy", +bln.getAttribute("cy") - (+bln.getAttribute("r")) * .2);
      bln.after(sab);
    }
  }

  /* ---------- 1 + 10. Papan kapur ---------- */
  var papan = el("aside", "papan-kapur"); papan.setAttribute("aria-label", "Papan kapur toko");
  var pCuaca = el("p", "papan__cuaca"), pJudul = el("p", "papan__judul", "Favorit minggu ini"), ol = el("ol", "papan__daftar");
  papan.append(pCuaca, pJudul, ol); papan.hidden = true;
  // gaya bingkai & huruf (pemilik 15 Des: "bingkai dan font nya agak jelek"). Pratinjau: ?papan=kayu | emas | gantung
  var gayaPapan = new URLSearchParams(location.search).get("papan") || C.papanGaya || "kayu";
  papan.classList.add("papan-kapur--" + (gayaPapan === "kayu2" || gayaPapan === "kayu3" ? "kayu" : gayaPapan));
  if (gayaPapan === "kayu3") {   // papan kayu dibagusin (pemilik 15 Des, ide 1–6 digabung)
    papan.classList.add("papan-kapur--kayu3");
    var H3 = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], B3 = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], t3 = wita();
    papan.insertAdjacentHTML("afterbegin", '<span class="papan__gantung" aria-hidden="true"></span><span class="papan__lampu" aria-hidden="true"></span>' +
      '<p class="papan__tanggal">' + H3[t3.getUTCDay()] + ", " + t3.getUTCDate() + " " + B3[t3.getUTCMonth()] + '</p>');
    papan.insertAdjacentHTML("beforeend", '<span class="papan__plakat" aria-hidden="true">TJAP DUA KOI</span>');
  }
  if (/^(kalender|struk|neon|tempel|lampion)$/.test(gayaPapan)) {   // media lain (pratinjau ?papan=...)
    var HR = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], BL = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"], tm = wita();
    if (gayaPapan === "kalender") papan.insertAdjacentHTML("afterbegin", '<p class="kal" aria-label="' + HR[tm.getUTCDay()] + ', ' + tm.getUTCDate() + ' ' + BL[tm.getUTCMonth()] + '"><span class="kal-cincin" aria-hidden="true"></span><span class="kal-bln">' + BL[tm.getUTCMonth()] + ' ' + tm.getUTCFullYear() + '</span><b class="kal-tgl">' + tm.getUTCDate() + '</b><span class="kal-hari">' + HR[tm.getUTCDay()] + '</span></p>');
    if (gayaPapan === "struk") {
      papan.insertAdjacentHTML("afterbegin", '<p class="struk-kepala">TOKO TEH TJAP DUA KOI<br>Mahakam Lampion Garden<br>' + dua(tm.getUTCDate()) + '/' + dua(tm.getUTCMonth() + 1) + '/' + tm.getUTCFullYear() + '  ' + dua(tm.getUTCHours()) + '.' + dua(tm.getUTCMinutes()) + '</p>');
      papan.insertAdjacentHTML("beforeend", '<p class="struk-kaki">*** TERIMA KASIH, MAMPIR LAGI ***</p>');
    }
    if (gayaPapan === "tempel") papan.insertAdjacentHTML("afterbegin", '<i class="selotip selotip--a" aria-hidden="true"></i><i class="selotip selotip--b" aria-hidden="true"></i>');
    if (gayaPapan === "lampion") papan.insertAdjacentHTML("afterbegin", '<i class="lp-tutup lp-tutup--a" aria-hidden="true"></i><i class="lp-tutup lp-tutup--b" aria-hidden="true"></i><i class="lp-rumbai" aria-hidden="true"></i>');
  }
  if (gayaPapan === "kayu2") {   // papan tulis versi lengkap: tanggal kapur, coretan kecil, garis bawah tangan, rak kapur + penghapus, tulisan muncul seperti ditulis
    papan.classList.add("papan-kapur--plus");
    var HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tw = wita();
    papan.insertAdjacentHTML("afterbegin", '<p class="papan__tanggal">' + HARI[tw.getUTCDay()] + ", " + tw.getUTCDate() + " " + BLN[tw.getUTCMonth()] + '</p>' +
      '<svg class="papan__coret" viewBox="0 0 60 50" aria-hidden="true"><path d="M14 22 h28 l-3 24 h-22 z M42 27 c8 0 8 10 -1 10" /><path class="uap-kapur" d="M22 16 c-4 -5 4 -7 0 -12 M30 16 c-4 -5 4 -7 0 -12" /><path d="M50 8 l2 4 4 1 -4 2 -1 4 -2 -4 -4 -1 4 -2z" /></svg>');
    papan.insertAdjacentHTML("beforeend", '<div class="papan__rak" aria-hidden="true"><i class="kapur"></i><i class="kapur kapur--kuning"></i><i class="penghapus"></i></div>');
    // coretan koi kapur (digambar pelan sekali, lalu diam)
    papan.insertAdjacentHTML("beforeend", '<svg class="papan__koi" viewBox="0 0 70 34" aria-hidden="true"><path d="M6 17 C16 4 40 2 52 14 C56 11 62 6 66 4 C64 12 64 22 66 30 C62 28 56 23 52 20 C40 32 16 30 6 17 Z M14 15 a1.6 1.6 0 1 0 0.1 0 M30 9 C32 13 32 21 30 25" /></svg>');
    // kalimat bergilir: cuaca <-> kata hari ini, dihapus penghapus lalu ditulis ulang (mode kaya)
    var KATA = C.kataPapan || ["Teh tarik dulu, urusan belakangan.", "Ditarik tinggi biar busanya pas.", "Capek? Duduk sebentar, tehnya kami tarikkan.",
      "Sepasang koi, segelas teh, satu obrolan panjang.", "Ngeteh sore paling enak bareng teman.", "Es batunya boleh cair, obrolannya jangan.", "Hari ini cukup satu yang manis: teh tarikmu."];
    var kata = KATA[Math.floor(Date.now() / 864e5) % KATA.length];
    papan.insertAdjacentHTML("beforeend", '<i class="papan__hapus" aria-hidden="true"></i>');
    if (html.classList.contains("kaya") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      var giliran = 0, cuacaTeks = "";
      setInterval(function () {
        if (d.hidden || !pCuaca.textContent) return;
        if (!cuacaTeks || giliran === 0) cuacaTeks = pCuaca.textContent;
        papan.classList.remove("hapus"); void papan.offsetWidth; papan.classList.add("hapus");
        setTimeout(function () {
          papan.classList.remove("hapus"); giliran = 1 - giliran; pCuaca.textContent = giliran ? kata : cuacaTeks;
          pCuaca.classList.remove("tulis-ulang"); void pCuaca.offsetWidth; pCuaca.classList.add("tulis-ulang");
        }, 650);
      }, 8000);
    }
    // ketuk papan: coretan kapur kecil di titik ketuk + bunyi kapur (ikut sakelar bisu)
    var CORET = ["\u2605", "\u2665", "\u2740", "teh!", "\u263A"], acP = null;
    papan.addEventListener("pointerdown", function (e) {
      var r = papan.getBoundingClientRect(), c = el("span", "coret-ketuk", CORET[Math.floor(Math.random() * CORET.length)]);
      c.style.left = (e.clientX - r.left) + "px"; c.style.top = (e.clientY - r.top) + "px"; c.style.rotate = (Math.random() * 30 - 15) + "deg";
      c.setAttribute("aria-hidden", "true"); papan.appendChild(c); setTimeout(function () { c.remove(); }, 1800);
      try { if (localStorage.getItem("koi.bunyi.bisu") === "1") return; } catch (x) {}
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      try { acP = acP || new A(); var t = acP.currentTime, b = acP.createBuffer(1, acP.sampleRate * .12, acP.sampleRate), dt = b.getChannelData(0);
        for (var i = 0; i < dt.length; i++) dt[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / dt.length, 2);
        var n = acP.createBufferSource(), f = acP.createBiquadFilter(), g = acP.createGain(); f.type = "bandpass"; f.frequency.value = 3200; g.gain.value = .25;
        n.buffer = b; n.connect(f); f.connect(g); g.connect(acP.destination); n.start(t); } catch (x) {}
    });
    if (html.classList.contains("kaya") && "IntersectionObserver" in window) {
      papan.classList.add("siap-tulis");
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { papan.classList.add("tulis"); io.disconnect(); } }); }, { threshold: .4 });
      io.observe(papan);
    }
  }
  if (papan.classList.contains("papan-kapur--gantung")) papan.insertAdjacentHTML("afterbegin", '<span class="papan__tali" aria-hidden="true"></span>');
  // papan selalu di bawah tombol, di semua layar: Menu & pesan terlihat lebih dulu (iPad tegak dulu terdorong ke bawah)
  var tautan = d.getElementById("tautan"); (tautan || jamHidup).after(papan);
  var SARAN = C.saranCuaca || {
    hujan: "Lagi hujan. Teh tarik sambil nunggu reda, pas.",
    terik: "Panas banget hari ini. Es teh tarik SIZE L, yuk.",
    malam: "Malam teduh, enak ngeteh sambil ngobrol.",
    biasa: "Cuaca enak buat ngeteh."
  };
  // belum ada data favorit: papan menulis kalimat hari ini + coretan gelas, bukan judul kosong
  var KATA_HARI = C.kataPapan || ["Teh dulu, urusan belakangan.", "Es batunya boleh cair, obrolannya jangan.", "Capek? Duduk sebentar, tehnya kami buatkan.",
    "Ngeteh paling enak bareng teman.", "Satu gelas buat kamu, satu lagi buat yang nemenin.", "Yang manis hari ini cukup tehmu."];
  var pKata = el("p", "papan__kata", KATA_HARI[Math.floor((Date.now() + 8 * 36e5) / 864e5) % KATA_HARI.length]); ol.after(pKata);
  pKata.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 60 50" aria-hidden="true"><path d="M14 22h28l-3 24h-22zM42 27c8 0 8 10-1 10"/><path class="uap-kapur" d="M22 16c-4-5 4-7 0-12M30 16c-4-5 4-7 0-12"/><path d="M52 6l2 4 4 1-4 2-1 4-2-4-4-1 4-2z"/></svg>');
  function tampilPapan() { var ada = !!ol.children.length; papan.hidden = false; pJudul.hidden = !ada; pKata.hidden = ada; }
  tampilPapan(); // tidak menunggu cuaca: kalimat hari ini selalu ada
  function aturCuaca(c) {
    if (!c) return;
    var j = wita().getUTCHours();
    pCuaca.textContent = c.hujan ? SARAN.hujan : (c.suhu >= 31 && j >= 9 && j < 17) ? SARAN.terik : (j >= 18 || j < 5) ? SARAN.malam : SARAN.biasa;
    tampilPapan();
  }
  aturCuaca(window.KOI_CUACA);
  d.addEventListener("koi-cuaca", function (e) { aturCuaca(e.detail); });
  function isiFavorit(nama) {
    ol.textContent = "";
    (nama || []).slice(0, 3).forEach(function (n) { if (n) ol.appendChild(el("li", "", String(n).slice(0, 40))); });
    tampilPapan();
  }
  // Tombol Menu menjanjikan pesan online hanya bila server bilang buka; sama dengan halaman menu. Gagal dicek: teks bawaan "Lihat menu dan harga" tetap benar.
  function pesanOnline() {
    var sub = d.getElementById("menu-sub"), url = C.supabaseUrl || "https://trqjrhgtvvfviwcdhccp.supabase.co", kunci = C.supabaseKey || "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr";
    if (!sub || !window.fetch) return;
    fetch(url + "/rest/v1/rpc/pos_pesan_online", { method: "POST", headers: { apikey: kunci, "Content-Type": "application/json" }, body: "{}" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) {
        if (!s || typeof s.buka !== "boolean" || (C.segera && s.sebab !== "libur")) return;   // belum resmi buka: jangan mengajak pesan, tetapi libur tetap ditulis
        if (s.buka) { sub.textContent = "Pesan & bayar QRIS dari HP"; return; }
        if (s.sebab !== "libur") { sub.textContent = "Lihat menu, pesan di karavan"; return; }
        var t = /^\d{4}-\d\d-\d\d$/.test(s.libur_sampai || "") ? new Date(s.libur_sampai + "T12:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long" }) : "";
        html.dataset.libur = t ? "Libur sampai " + t : "Sedang libur"; d.dispatchEvent(new Event("koi-libur"));
      }).catch(function () {});
  }
  pesanOnline(); d.addEventListener("koi-segera", pesanOnline);
  (function favorit() {
    try { var f = JSON.parse(sessionStorage.getItem("koi-favorit") || "null"); if (f && Date.now() - f.t < 60 * 60e3) return isiFavorit(f.n); } catch (e) {}
    var cadangan = function () { if (C.favorit) isiFavorit(C.favorit); };
    // kunci publishable (memang publik, sama dengan kolam/config.js); RPC hanya mengembalikan nama menu
    var url = C.supabaseUrl || "https://trqjrhgtvvfviwcdhccp.supabase.co", kunci = C.supabaseKey || "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr";
    if (!window.fetch) return cadangan();
    fetch(url + "/rest/v1/rpc/koi_favorit_minggu", { method: "POST", headers: { apikey: kunci, "Content-Type": "application/json" }, body: "{}" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        if (!Array.isArray(rows) || !rows.length) return cadangan();
        var n = rows.map(function (r) { return typeof r === "string" ? r : r.nama; });
        isiFavorit(n);
        try { sessionStorage.setItem("koi-favorit", JSON.stringify({ t: Date.now(), n: n })); } catch (e) {}
      }).catch(cadangan);   // SQL belum dipasang / sinyal buruk: pakai daftar cadangan atau sembunyi
  })();

  /* ---------- 7. Karavan datang ---------- */
  var trotoar = d.querySelector(".trotoar");
  if (trotoar) {
    var kv = d.createElementNS(NS, "svg");
    kv.setAttribute("class", "karavan"); kv.setAttribute("viewBox", "0 0 120 60"); kv.setAttribute("aria-hidden", "true");
    kv.innerHTML =
      '<path class="karavan__badan" d="M8 10 H112 V48 H8 Z"/><path class="karavan__atap" d="M8 6 H112 V12 H8 Z"/>' +
      '<path class="karavan__garis" d="M11 14.5 H109 V45.5 H11 Z M20 34 H100"/>' +
      '<path class="karavan__jendela" d="M26 18 H94 V32 H26 Z"/><path class="karavan__tenda" d="M26 18 H94 V21 H26 Z"/>' +
      '<circle class="karavan__lampion" cx="18" cy="23" r="3.6"/><circle class="karavan__lampion" cx="102" cy="23" r="3.6"/>' +
      '<text class="karavan__cap" x="60" y="42.5" text-anchor="middle">TOKO TEH</text>' +
      '<path class="karavan__tarik" d="M112 40 h6"/>' +
      '<circle class="karavan__roda" cx="30" cy="50" r="7"/><circle class="karavan__roda" cx="92" cy="50" r="7"/>' +
      '<circle class="karavan__as" cx="30" cy="50" r="2.2"/><circle class="karavan__as" cx="92" cy="50" r="2.2"/>';
    trotoar.appendChild(kv);
    var sudah = false;
    try { sudah = localStorage.getItem("koi-karavan-hari") === hariIni; localStorage.setItem("koi-karavan-hari", hariIni); } catch (e) {}
    if (!sudah && html.classList.contains("kaya")) kv.classList.add("datang");

    /* Karavan dipencet (permintaan pemilik 15 Des): bergoyang, klakson "tin-tin" (ikut sakelar bisu), uap teh mengepul */
    kv.insertAdjacentHTML("beforeend", '<g class="karavan__uap"><circle cx="40" cy="4" r="7"/><circle cx="58" cy="1" r="8"/><circle cx="76" cy="4" r="7"/></g>');
    var acK = null;
    var klakson = function () {
      try { if (localStorage.getItem("koi.bunyi.bisu") === "1") return; } catch (e) {}
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      try {
        acK = acK || new A(); if (acK.state === "suspended") acK.resume();
        [[0, 523], [.2, 659]].forEach(function (n) {
          var t = acK.currentTime + n[0], o = acK.createOscillator(), g = acK.createGain();
          o.type = "square"; o.frequency.value = n[1];
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .01); g.gain.setValueAtTime(.05, t + .13); g.gain.linearRampToValueAtTime(0, t + .16);
          o.connect(g); g.connect(acK.destination); o.start(t); o.stop(t + .18);
        });
      } catch (e) {}
    };
    kv.addEventListener("pointerdown", function () {
      kv.classList.remove("datang", "dipencet"); void kv.getBBox(); kv.classList.add("dipencet");
      klakson(); if (navigator.vibrate) navigator.vibrate(25);
      clearTimeout(kv._t); kv._t = setTimeout(function () { kv.classList.remove("dipencet"); }, 1400);
    });
  }

  /* Hiasan tambahan di pita ruko, orang lidi tetap ada (pemilik 15 Des: "generate kan D E F G H terus tetap stick man ada").
     Pratinjau: ?hiasan=D | E | F | G | H (boleh digabung, mis. ?hiasan=DE). Bawaan nanti di config.js C.hiasan. */
  var hiasan = String(new URLSearchParams(location.search).get("hiasan") || C.hiasan || "").toUpperCase();
  var lapisH = d.querySelector(".hero__lapis");
  if (lapisH && hiasan) {
    var tambahH = function (html) { lapisH.insertAdjacentHTML("beforeend", html); };
    if (hiasan.indexOf("D") >= 0) {   // bendera koi berkibar di tiang ruko (gambar koi logo)
      [["27%", "pyang"], ["66%", "pyin"]].forEach(function (b, i) {
        tambahH('<div class="bendera-koi" style="left:' + b[0] + ';--i:' + i + '" aria-hidden="true"><i class="bk-tiang"></i><img src="assets/koi/' + b[1] + '.webp" alt="" width="460" height="305" decoding="async"></div>');
      });
    }
    if (hiasan.indexOf("E") >= 0) {   // daun teh & kelopak tertiup angin
      var daun = "";
      for (var k = 0; k < 7; k++) daun += '<svg class="daun-teh" style="--i:' + k + ';top:' + (12 + (k * 37) % 60) + '%" viewBox="0 0 20 12" aria-hidden="true"><path d="' + (k % 3 === 2 ? "M10 1 C14 1 18 5 10 11 C2 5 6 1 10 1Z" : "M1 6 C5 0 15 0 19 6 C15 12 5 12 1 6Z M1 6 H19") + '"/></svg>';
      tambahH('<div class="angin-daun" aria-hidden="true">' + daun + '</div>');
    }
    if (hiasan.indexOf("F") >= 0 && trotoar) {   // gerobak es teh mini lewat
      trotoar.insertAdjacentHTML("beforeend", '<svg class="gerobak-esteh" viewBox="0 0 90 60" aria-hidden="true"><path class="ge-payung" d="M10 18 Q45 -4 80 18 Z"/><path class="ge-tiang" d="M45 14 V30"/><rect class="ge-badan" x="12" y="28" width="60" height="20" rx="3"/><text x="42" y="42" text-anchor="middle">ES TEH</text><path class="ge-pegangan" d="M72 32 H86"/><circle class="ge-roda" cx="24" cy="51" r="6"/><circle class="ge-roda" cx="60" cy="51" r="6"/></svg>');
    }
    if (hiasan.indexOf("G") >= 0) {   // lampion kecil naik pelan
      var lam = "";
      for (var m = 0; m < 4; m++) lam += '<i class="lampion-kecil" style="--i:' + m + ';left:' + (14 + m * 23) + '%"></i>';
      tambahH('<div class="lampion-naik-kecil" aria-hidden="true">' + lam + '</div>');
    }
    if (hiasan.indexOf("H") >= 0 && trotoar) {   // gelas teh tarik meluncur (gambar sementara; nanti foto cup asli)
      trotoar.insertAdjacentHTML("beforeend", '<svg class="gelas-meluncur" viewBox="0 0 40 60" aria-hidden="true"><path class="gm-gelas" d="M6 10 H34 L30 56 H10 Z"/><path class="gm-teh" d="M8 24 H32 L30 54 H10 Z"/><path class="gm-busa" d="M8 24 H32 L31.4 30 H8.6 Z"/><circle class="gm-logo" cx="20" cy="40" r="6"/><path class="gm-tutup" d="M4 10 H36 V6 H4 Z"/><path class="gm-sedotan" d="M24 6 L28 -4"/></svg>');
    }
  }

  /* Pengganti orang lidi di trotoar (pemilik: "stick man yang gerak perlu diganti"). Pratinjau: ?pejalan=koi | kucing | kosong.
     Setelah pemilik memilih, pilihan itu jadi bawaan (C.pejalan di config.js). */
  var pejalan = new URLSearchParams(location.search).get("pejalan") || C.pejalan || "";
  if (trotoar && pejalan) {
    trotoar.querySelectorAll(".jalan").forEach(function (j) { j.remove(); });
    if (pejalan === "koi") {
      (d.querySelector(".hero__lapis") || trotoar).insertAdjacentHTML("beforeend",
        '<img class="koi-lewat koi-lewat--a" src="assets/koi/pyang.webp" alt="" width="460" height="305" decoding="async">' +
        '<img class="koi-lewat koi-lewat--b" src="assets/koi/pyin.webp" alt="" width="460" height="300" decoding="async">');
    } else if (pejalan === "kucing") {
      trotoar.insertAdjacentHTML("beforeend",
        '<svg class="kucing-jalan" viewBox="-14 -40 100 50" aria-hidden="true"><g class="kj-badan"><path d="M8 0 C8 -22 62 -24 66 0 Z"/><path class="kj-ekor" d="M64 -2 C82 -2 84 -16 74 -20" fill="none" stroke-width="5" stroke-linecap="round"/><circle cx="10" cy="-9" r="10"/><path d="M2 -15 L3 -25 L10 -18 Z M12 -18 L19 -25 L19 -14 Z"/></g><g class="kj-kaki"><path d="M18 0 v8 M30 0 v8 M50 0 v8 M60 0 v8" stroke-width="4" stroke-linecap="round"/></g></svg>');
    }
  }

  /* ---------- 5. Suara suasana ---------- */
  var hero = d.querySelector(".hero");
  var A = window.AudioContext || window.webkitAudioContext;
  if (hero && A) {
    var tb = el("button", "tombol-suasana"); tb.type = "button";
    tb.setAttribute("aria-pressed", "false"); tb.setAttribute("aria-label", "Putar suara suasana: air dan jangkrik");
    tb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z"/><path class="gel" d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg><span>Suasana</span>';
    hero.appendChild(tb);
    var ac = null, utama = null, krik = 0, nyala = false, jedaMusik = false;
    var bangun = function () {
      ac = new A(); utama = ac.createGain(); utama.gain.value = 0; utama.connect(ac.destination);
      // gemericik air: derau putih -> bandpass, volumenya diayun pelan
      var buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), dt = buf.getChannelData(0);
      for (var i = 0; i < dt.length; i++) dt[i] = Math.random() * 2 - 1;
      var src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      var bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = .8;
      var gAir = ac.createGain(); gAir.gain.value = .05;
      var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .18; lg.gain.value = .025; lfo.connect(lg); lg.connect(gAir.gain);
      src.connect(bp); bp.connect(gAir); gAir.connect(utama); src.start(); lfo.start();
    };
    var jangkrik = function () {   // tiga "krik" pendek, hanya malam
      var j = wita().getUTCHours();
      if (!nyala || !(j >= 18 || j < 5)) return;
      var t = ac.currentTime;
      for (var k = 0; k < 3; k++) {
        var o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 4300 + Math.random() * 300;
        g.gain.setValueAtTime(0, t + k * .09); g.gain.linearRampToValueAtTime(.012, t + k * .09 + .015); g.gain.linearRampToValueAtTime(0, t + k * .09 + .06);
        o.connect(g); g.connect(utama); o.start(t + k * .09); o.stop(t + k * .09 + .07);
      }
    };
    var setel = function (on) {
      nyala = on; tb.setAttribute("aria-pressed", String(on));
      tb.setAttribute("aria-label", on ? "Matikan suara suasana" : "Putar suara suasana: air dan jangkrik");
      if (on && !ac) bangun();
      if (!ac) return;
      if (on) ac.resume();
      utama.gain.cancelScheduledValues(ac.currentTime); utama.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, .4);
      clearInterval(krik); if (on) krik = setInterval(jangkrik, 1300 + Math.random() * 700);
      if (on) { var m = d.querySelector(".musik__tombol[aria-pressed='true']"); if (m) { jedaMusik = true; m.click(); jedaMusik = false; } }   // jangan tumpuk dengan musik
    };
    tb.addEventListener("click", function () { setel(!nyala); });
    d.addEventListener("click", function (e) { if (nyala && !jedaMusik && e.target.closest && e.target.closest(".musik__tombol")) setel(false); }, true);
    d.addEventListener("visibilitychange", function () { if (ac && nyala) d.hidden ? ac.suspend() : ac.resume(); });
  }
})();
