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

  /* ---------- E. Uap teh dari logo ---------- */
  var ring = d.querySelector(".logo-ring");
  if (ring) ring.insertAdjacentHTML("afterbegin", '<span class="uap" aria-hidden="true"><i></i><i></i><i></i></span>');

})();
