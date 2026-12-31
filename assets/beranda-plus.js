/* Beranda "mode kaya" tambahan (pratinjau 15 Des):
   A. Langit ikut jam Samarinda (siang / senja 16-18 / malam bintang & bulan) + hujan tipis kalau Samarinda hujan (open-meteo, tanpa data pengunjung).
   B. Miringkan HP (atau gerakkan mouse): ruko, lampion, logo, dan latar bergeser berlapis. iPhone: ketuk "Aktifkan efek miring" sekali (aturan Apple).
   E. Uap teh hangat naik dari logo.
   Langit (A) selalu jalan tanpa animasi di mode ringan; B dan E hanya di mode kaya. */
(function () {
  "use strict";
  var d = document, html = d.documentElement;
  var lapis = d.querySelector(".hero__lapis");
  function jamWITA() { var t = new Date(Date.now() + 8 * 3600e3); return t.getUTCHours() + t.getUTCMinutes() / 60; }

  /* ---------- A. Langit ---------- */
  if (lapis) {
    var langit = d.createElement("div");
    langit.className = "langit"; langit.setAttribute("aria-hidden", "true");
    langit.innerHTML = '<div class="langit__senja"></div><div class="langit__bintang"><i></i><i></i></div><div class="hujan"><i></i><i></i></div>';
    lapis.appendChild(langit);
    var bulan = d.querySelector('.ruko circle[cx="1210"]');
    if (bulan) bulan.classList.add("bulan");
    var aturLangit = function () {
      var h = jamWITA(), w = h >= 16 && h < 18 ? "senja" : (h >= 18 || h < 5) ? "malam" : "siang";
      ["siang", "senja", "malam"].forEach(function (k) { html.classList.toggle("langit-" + k, k === w); });
    };
    aturLangit(); setInterval(aturLangit, 60e3);
    var cuaca = function () {
      var kabar = function (c) { html.classList.toggle("hujan-turun", c.hujan); window.KOI_CUACA = c; d.dispatchEvent(new CustomEvent("koi-cuaca", { detail: c })); };
      try { var c = JSON.parse(sessionStorage.getItem("koi-cuaca") || "null"); if (c && c.suhu != null && Date.now() - c.t < 30 * 60e3) return kabar(c); } catch (e) {}
      if (!window.fetch) return;
      fetch("https://api.open-meteo.com/v1/forecast?latitude=-0.50&longitude=117.15&current=precipitation,weather_code,temperature_2m&timezone=Asia%2FMakassar")
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.current) return;
          var k = j.current.weather_code, hujan = j.current.precipitation > 0 || (k >= 51 && k <= 67) || (k >= 80 && k <= 82) || k >= 95;
          var c = { t: Date.now(), hujan: hujan, suhu: j.current.temperature_2m };
          kabar(c);
          try { sessionStorage.setItem("koi-cuaca", JSON.stringify(c)); } catch (e) {}
        }).catch(function () {});   // sinyal buruk: langit tetap tanpa hujan
    };
    cuaca();
  }


  /* ---------- F. Jam hidup di bawah jam buka (selalu jalan) ---------- */
  var pilJam = d.querySelector(".jam-buka");
  if (pilJam) {
    var jh = d.createElement("p"); jh.className = "jam-hidup"; jh.setAttribute("aria-live", "polite");
    pilJam.after(jh);
    var aturJamHidup = function () {
      var j = String((window.KOI_CONFIG && KOI_CONFIG.jamBuka) || "16.00–24.00").match(/(\d{1,2})[.:](\d{2})\D+(\d{1,2})[.:](\d{2})/);
      if (!j) { jh.textContent = ""; return; }
      if (html.dataset.libur) { jh.textContent = html.dataset.libur; jh.classList.remove("segera"); return; }   // karavan libur: jangan menulis "Sedang buka"
      if (window.KOI_CONFIG && KOI_CONFIG.segera) { jh.textContent = "Sementara ini Tea.in tetap jualan di Lampion Garden"; jh.classList.remove("segera"); return; }
      var buka = +j[1] * 60 + +j[2], tutup = +j[3] * 60 + +j[4], h = jamWITA() * 60, t;
      if (tutup <= buka) tutup += 1440;
      var m = h < buka && h + 1440 >= tutup ? h + 1440 : h;   // lewat tengah malam tapi masih buka
      if (m >= buka && m < tutup) { var sisa = Math.round(tutup - m); t = sisa <= 30 ? "Tutup " + sisa + " menit lagi" : "Sedang buka, mampir yuk"; jh.classList.toggle("segera", sisa <= 30); }
      else { var tunggu = Math.round((buka - h + 1440) % 1440), jamN = Math.floor(tunggu / 60), mnt = tunggu % 60;
        t = tunggu > 360 ? "Buka lagi pukul " + j[1] + "." + j[2] : "Buka " + (jamN ? jamN + " jam " : "") + (mnt ? mnt + " menit " : "") + "lagi"; jh.classList.remove("segera"); }
      if (jh.textContent !== t) jh.textContent = t;
    };
    aturJamHidup(); setInterval(aturJamHidup, 30e3); d.addEventListener("koi-libur", aturJamHidup); d.addEventListener("koi-segera", aturJamHidup);
  }

  if (!html.classList.contains("kaya")) return;
  var hidup = true;
  addEventListener("gerak-ringan", function () { hidup = false; });

  /* ---------- B. Miringkan HP / gerakkan mouse ---------- */
  var tx = 0, ty = 0, gx = 0, gy = 0, jalanMiring = 0;
  function langkahMiring() {
    gx += (tx - gx) * .12; gy += (ty - gy) * .12;
    html.style.setProperty("--mx", gx.toFixed(3)); html.style.setProperty("--my", gy.toFixed(3));
    jalanMiring = (Math.abs(tx - gx) > .002 || Math.abs(ty - gy) > .002) && hidup ? requestAnimationFrame(langkahMiring) : 0;
  }
  function setMiring(x, y) { tx = Math.max(-1, Math.min(1, x)); ty = Math.max(-1, Math.min(1, y)); if (!jalanMiring) jalanMiring = requestAnimationFrame(langkahMiring); }
  function dengarMiring() {
    addEventListener("deviceorientation", function (e) { if (e.gamma == null) return; setMiring(e.gamma / 25, (e.beta - 45) / 30); }, { passive: true });
  }
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener("pointermove", function (e) { setMiring(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
  } else if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function" && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent)) {
    var b = d.createElement("button");   // iPhone/iPad: izin harus dari ketukan pengunjung
    b.type = "button"; b.className = "tombol-miring"; b.textContent = "Aktifkan efek miring";
    b.addEventListener("click", function () {
      DeviceOrientationEvent.requestPermission().then(function (s) { if (s === "granted") dengarMiring(); }).catch(function () {}).then(function () { b.remove(); });
    });
    var sapa = d.querySelector("main.wrap > .sapa"); if (sapa) sapa.after(b);   // hiasan: di bawah tombol utama, bukan sebelum menu
  } else if (window.DeviceOrientationEvent) dengarMiring();


  /* ---------- G. Kembang api di hari spesial (Tahun Baru, Imlek, ulang tahun toko di config.js ultahToko "BB-HH") ---------- */
  var IMLEK = ["2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03"];
  function hariSpesial() {
    var t = new Date(Date.now() + 8 * 3600e3), bh = ("0" + (t.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + t.getUTCDate()).slice(-2), tgl = t.getUTCFullYear() + "-" + bh;
    return (bh === "12-31" && t.getUTCHours() >= 18) || bh === "01-01" || IMLEK.indexOf(tgl) >= 0 || (window.KOI_CONFIG && KOI_CONFIG.ultahToko === bh);
  }
  if (hariSpesial()) html.classList.add("perayaan");
  if (lapis) {
    var kv = d.createElement("canvas"); kv.className = "kembang-api"; kv.setAttribute("aria-hidden", "true"); lapis.appendChild(kv);
    var kx = kv.getContext("2d"), kd = Math.min(2, devicePixelRatio || 1), KW = 0, KH = 0, butir = [], kraf = 0;
    var WARNA = ["#F2C46B", "#FFF3CF", "#E8604C", "#F4A25B", "#C9A24B"];
    var ukurK = function () { var r = kv.getBoundingClientRect(); KW = r.width; KH = r.height; kv.width = KW * kd; kv.height = KH * kd; };
    ukurK(); addEventListener("resize", ukurK);
    var ledak = function () {
      if (!html.classList.contains("perayaan") || d.hidden || !hidup) return;
      var cx = KW * (.15 + Math.random() * .7), cy = KH * (.18 + Math.random() * .3), w = WARNA[Math.floor(Math.random() * WARNA.length)], n = 34;
      for (var i = 0; i < n; i++) { var a = i / n * 6.283, v = 1.2 + Math.random() * 1.6; butir.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, h: 1, w: w }); }
      if (!kraf) kraf = requestAnimationFrame(gambarK);
    };
    var gambarK = function () {
      kraf = 0; kx.setTransform(kd, 0, 0, kd, 0, 0); kx.clearRect(0, 0, KW, KH);
      butir = butir.filter(function (b) { return b.h > 0; });
      butir.forEach(function (b) { b.x += b.vx; b.y += b.vy; b.vy += .035; b.vx *= .985; b.h -= .016;
        kx.globalAlpha = Math.max(0, b.h); kx.fillStyle = b.w; kx.beginPath(); kx.arc(b.x, b.y, 2.2, 0, 6.283); kx.fill(); });
      kx.globalAlpha = 1;
      if (butir.length) kraf = requestAnimationFrame(gambarK);
    };
    setInterval(ledak, 1600);
  }

  /* ---------- H. Lampion bisa diketuk: berayun kencang + lonceng kecil (ikut sakelar bisu situs) ---------- */
  d.querySelectorAll(".lampu .lt").forEach(function (l) {
    l.style.cursor = "pointer";
    l.addEventListener("pointerdown", function () {
      l.classList.remove("diketuk"); void l.getBBox(); l.classList.add("diketuk");
      if (window.Gerak && Gerak.bunyi) Gerak.bunyi("ting");
      clearTimeout(l._t); l._t = setTimeout(function () { l.classList.remove("diketuk"); }, 1700);
    });
  });

  /* ---------- I. Kucing kopitiam tidur di atap ruko (siluet sementara; nanti diganti gambar asli) ---------- */
  var svgRuko = d.querySelector(".ruko");
  if (svgRuko) {
    var NS = "http://www.w3.org/2000/svg", kc = d.createElementNS(NS, "g");
    kc.setAttribute("class", "kucing"); kc.setAttribute("transform", "translate(898 112) scale(.95)");
    kc.innerHTML = '<rect x="-10" y="-34" width="96" height="40" fill="transparent"/>' +
      '<g class="kucing__badan"><path d="M8 0 C8 -22 62 -24 66 0 Z"/><path class="kucing__ekor" d="M64 -2 C82 -2 84 -16 74 -20" fill="none" stroke-width="5" stroke-linecap="round"/></g>' +
      '<g class="kucing__kepala"><circle cx="10" cy="-9" r="10"/><path d="M2 -15 L3 -25 L10 -18 Z M12 -18 L19 -25 L19 -14 Z"/></g>' +
      '<g class="kucing__z"><text x="24" y="-26">z</text><text x="32" y="-34">z</text></g>';
    var tegelK = svgRuko.querySelector('rect[fill="url(#tegel)"]');
    svgRuko.insertBefore(kc, tegelK ? tegelK.nextSibling : null);
    kc.addEventListener("pointerdown", function () {
      kc.classList.remove("geliat"); void kc.getBBox(); kc.classList.add("geliat");
      clearTimeout(kc._t); kc._t = setTimeout(function () { kc.classList.remove("geliat"); }, 2200);
    });
  }

  /* ---------- E. Uap teh dari logo ---------- */
  var ring = d.querySelector(".logo-ring");
  if (ring) ring.insertAdjacentHTML("afterbegin", '<span class="uap" aria-hidden="true"><i></i><i></i><i></i></span>');

})();
