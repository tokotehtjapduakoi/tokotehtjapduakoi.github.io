/* Beranda "mode kaya" tambahan (pratinjau 15 Des):
   A. Langit ikut jam Samarinda (siang / senja 16-18 / malam bintang & bulan) + hujan tipis kalau Samarinda hujan (open-meteo, tanpa data pengunjung).
   B. Miringkan HP (atau gerakkan mouse): ruko, lampion, logo, dan latar bergeser berlapis. iPhone: ketuk "Aktifkan efek miring" sekali (aturan Apple).
   C. Teh ditarik saat digulir: aliran teh emas dari logo mengisi gelas di samping jam buka.
   D. Koi (gaya Struk Hidup) mengejar jari / kursor di latar.
   E. Uap teh hangat naik dari logo.
   Langit (A) selalu jalan tanpa animasi di mode ringan; B-E hanya di mode kaya. */
(function () {
  "use strict";
  var d = document, html = d.documentElement, NS = "http://www.w3.org/2000/svg";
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
      try { var c = JSON.parse(sessionStorage.getItem("koi-cuaca") || "null"); if (c && Date.now() - c.t < 30 * 60e3) return html.classList.toggle("hujan-turun", c.hujan); } catch (e) {}
      if (!window.fetch) return;
      fetch("https://api.open-meteo.com/v1/forecast?latitude=-0.50&longitude=117.15&current=precipitation,weather_code&timezone=Asia%2FMakassar")
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.current) return;
          var k = j.current.weather_code, hujan = j.current.precipitation > 0 || (k >= 51 && k <= 67) || (k >= 80 && k <= 82) || k >= 95;
          html.classList.toggle("hujan-turun", hujan);
          try { sessionStorage.setItem("koi-cuaca", JSON.stringify({ t: Date.now(), hujan: hujan })); } catch (e) {}
        }).catch(function () {});   // sinyal buruk: langit tetap tanpa hujan
    };
    cuaca();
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
    var pil = d.querySelector(".jam-buka"); if (pil) pil.after(b);
  } else if (window.DeviceOrientationEvent) dengarMiring();

  /* ---------- C. Teh ditarik saat digulir ---------- */
  var brand = d.querySelector(".brand"), ring = d.querySelector(".logo-ring"), pilJam = d.querySelector(".jam-buka");
  if (brand && ring && pilJam) {
    var s = d.createElementNS(NS, "svg");
    s.setAttribute("class", "tarikan"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<defs><linearGradient id="teh-emas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8C27A"/><stop offset="1" stop-color="#B9822E"/></linearGradient></defs>' +
      '<path class="tarikan__aliran" fill="none" stroke="url(#teh-emas)" stroke-width="5" stroke-linecap="round"/>' +
      '<g class="tarikan__gelas"><clipPath id="isi-gelas"><path d="M-14 -20 L14 -20 L11 18 L-11 18 Z"/></clipPath>' +
      '<rect class="tarikan__isi" x="-16" y="-20" width="32" height="38" fill="#C9935A" clip-path="url(#isi-gelas)"/>' +
      '<path d="M-14 -20 L14 -20 L11 18 L-11 18 Z" fill="none" stroke="#1F2A25" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M-15.5 -20 H15.5" stroke="#1F2A25" stroke-width="3" stroke-linecap="round"/></g>';
    brand.appendChild(s);
    var aliran = s.querySelector(".tarikan__aliran"), gelas = s.querySelector(".tarikan__gelas"), isi = s.querySelector(".tarikan__isi"), pjg = 1, intro = 0;
    var tata = function () {
      var B = brand.getBoundingClientRect(), R = ring.getBoundingClientRect(), P = pilJam.getBoundingClientRect();
      s.setAttribute("viewBox", "0 0 " + B.width + " " + B.height); s.setAttribute("width", B.width); s.setAttribute("height", B.height);
      var r = R.width / 2, x0 = R.left - B.left + r + r * .72, y0 = R.top - B.top + r + r * .62;
      var gx2 = Math.min(P.right - B.left + 30, B.width - 22), gy2 = P.top - B.top + P.height / 2;
      aliran.setAttribute("d", "M" + x0 + " " + y0 + " C" + (gx2 + 26) + " " + (y0 + 10) + " " + (gx2 + 4) + " " + (gy2 - 90) + " " + gx2 + " " + (gy2 - 22));
      gelas.setAttribute("transform", "translate(" + gx2 + " " + (gy2 + 2) + ")");
      pjg = aliran.getTotalLength(); aliran.style.strokeDasharray = pjg; isi_(); };
    var isi_ = function () {
      var p = Math.max(intro, Math.min(1, scrollY / 360));
      aliran.style.strokeDashoffset = (pjg * (1 - Math.min(1, p * 1.4))).toFixed(1);
      isi.setAttribute("transform", "translate(0 " + (38 * (1 - p)).toFixed(1) + ")");
      s.classList.toggle("penuh", p >= 1);
    };
    var t0 = performance.now(), jalanIntro = function (t) { intro = Math.min(.35, (t - t0) / 1400 * .35); isi_(); if (intro < .35) requestAnimationFrame(jalanIntro); };
    var tunggu = 0, saatGulir = function () { if (!tunggu) tunggu = requestAnimationFrame(function () { tunggu = 0; isi_(); }); };
    (d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve()).then(function () { tata(); requestAnimationFrame(jalanIntro); });
    addEventListener("scroll", saatGulir, { passive: true }); addEventListener("resize", tata);
  }

  /* ---------- E. Uap teh dari logo ---------- */
  if (ring) ring.insertAdjacentHTML("afterbegin", '<span class="uap" aria-hidden="true"><i></i><i></i><i></i></span>');

  /* ---------- D. Koi mengejar jari ---------- */
  var latar = d.querySelector(".latar");
  function mulaiKoi() {
    if (!window.gambarKoiJaring || !latar || !hidup) return;
    var cv = d.createElement("canvas"); cv.className = "koi-jari"; latar.appendChild(cv);
    var x = cv.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1), W, H, L = 50, pose = [], ikan = [], raf = 0, jari = null, jariT = 0;
    var warna = [{}, { krem: "#EBC45C", jaring: "#8A5B12", pola: "polos", emas: "#FFF1B8" }, { krem: "#2A2622", jaring: "#EFE7D3", bercak: "#C8302A" }];
    function ukur() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; }
    ukur(); addEventListener("resize", ukur);
    warna.forEach(function (w, j) {
      pose[j] = [];
      for (var i = 0; i < 6; i++) { var c = d.createElement("canvas"), k = L * dpr; c.width = Math.ceil(k * .95); c.height = Math.ceil(k * 1.62); var y = c.getContext("2d"); y.translate(c.width / 2, k * .06); gambarKoiJaring(y, { L: k, t: i / 6 * (Math.PI / 3), warna: w, kasar: true }); pose[j].push(c); }
      ikan.push({ x: W * (.2 + .6 * Math.random()), y: H * (.3 + .5 * Math.random()), a: Math.random() * 6.28, ph: Math.random(), j: j, w: Math.random() * 6, v: .6 });
    });
    function catat(e) { jari = { x: e.clientX, y: e.clientY }; jariT = performance.now(); if (!raf) raf = requestAnimationFrame(langkah); }
    addEventListener("pointermove", catat, { passive: true }); addEventListener("pointerdown", catat, { passive: true });
    function langkah(t) {
      raf = 0; if (!hidup) { cv.remove(); return; }
      if (d.hidden) { setTimeout(function () { raf = requestAnimationFrame(langkah); }, 500); return; }
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      var kejar = jari && t - jariT < 2500;
      ikan.forEach(function (f, n) {
        var tujX, tujY;
        if (kejar) { tujX = jari.x + Math.cos(n * 2.1 + t / 700) * 34; tujY = jari.y + Math.sin(n * 2.1 + t / 700) * 34; }
        else { f.w += .015; tujX = f.x + Math.cos(f.a + Math.sin(f.w) * .8) * 60; tujY = f.y + Math.sin(f.a + Math.sin(f.w) * .8) * 60; }
        if (f.x < 30 || f.x > W - 30 || f.y < 40 || f.y > H - 40) { tujX = W / 2; tujY = H / 2; }
        var arah = Math.atan2(tujY - f.y, tujX - f.x) - f.a;
        while (arah > Math.PI) arah -= 6.283; while (arah < -Math.PI) arah += 6.283;
        f.a += arah * (kejar ? .08 : .02);
        var jauh = kejar ? Math.hypot(tujX - f.x, tujY - f.y) : 200;
        f.v += ((kejar ? Math.min(3.2, .5 + jauh / 60) : .5) - f.v) * .06;
        f.x += Math.cos(f.a) * f.v; f.y += Math.sin(f.a) * f.v; f.ph = (f.ph + .012 + f.v * .012) % 1;
        var p = pose[f.j][Math.floor(f.ph * 6) % 6];
        x.save(); x.translate(f.x, f.y); x.rotate(f.a + Math.PI / 2); x.drawImage(p, -L * .95 / 2, -L * .56, L * .95, L * 1.62); x.restore();
      });
      raf = requestAnimationFrame(langkah);
    }
    raf = requestAnimationFrame(langkah);
  }
  if (window.gambarKoiJaring) mulaiKoi();
  else { var sk = d.createElement("script"); sk.src = "kolam/koi-jaring.js"; sk.onload = mulaiKoi; d.head.appendChild(sk); }
})();
