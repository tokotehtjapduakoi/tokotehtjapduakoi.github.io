/* Beranda "mode kaya" (HP menengah ke atas, tablet, laptop).
   1. Logo hidup: dua koi gambar tangan di logo mengibas ekor dan berayun, kilau air di dalam lingkaran.
   2. Sentuh latar = riak air; koi latar di dekatnya berbelok menjauh.
   3. Ruko ikut jam buka (config.js jamBuka, WITA): lampion & jendela menyala satu per satu; di luar jam ruko redup.
   4. Tombol ditekan = cap 茶 kecil.
   5. Layar lebar (>= 900px): sisi kiri-kanan kolom jadi kolam, koi berenang pelan.
   HP lemah / hemat data / "kurangi gerak": hanya nomor 3 (tanpa animasi). Fitur dan tombol tidak berubah. */
(function () {
  "use strict";
  var d = document, html = d.documentElement;
  var kurangiGerak = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function ringan() { return kurangiGerak || html.classList.contains("ringan") || (window.Gerak && Gerak.ringan && Gerak.ringan()); }

  /* ---------- 3. Ruko ikut jam buka (selalu jalan, tanpa animasi bila ringan) ---------- */
  var hero = d.querySelector(".hero"), svg = d.querySelector(".ruko");
  function jamWITA() { var t = new Date(Date.now() + 8 * 3600e3); return t.getUTCHours() + t.getUTCMinutes() / 60; }
  function bukaSekarang() {
    var j = String((window.KOI_CONFIG && KOI_CONFIG.jamBuka) || "16.00–24.00").match(/(\d{1,2})[.:](\d{2})\D+(\d{1,2})[.:](\d{2})/);
    if (!j || KOI_CONFIG.segera) return true;   // belum resmi buka: lampion tetap menyala
    var a = +j[1] + j[2] / 60, b = +j[3] + j[4] / 60, h = jamWITA();
    return b > a ? (h >= a && h < b) : (h >= a || h < b);   // jam tutup lewat tengah malam
  }
  if (hero && svg) {
    var NS = "http://www.w3.org/2000/svg", g = d.createElementNS(NS, "g"), i = 0;
    g.setAttribute("class", "nyala"); g.setAttribute("aria-hidden", "true");
    svg.querySelectorAll('use[href="#rukoA"], use[href="#rukoB"]').forEach(function (u) {
      var x = +u.getAttribute("x"), y = +u.getAttribute("y"), A = u.getAttribute("href") === "#rukoA";
      var kotak = A ? [24, 84].map(function (k) { return "M" + (x + k) + " " + (y + 100) + "V" + (y + 66) + "A18 18 0 0 1 " + (x + k + 36) + " " + (y + 66) + "V" + (y + 100) + "Z"; })
                    : [20, 58, 96].map(function (k) { return "M" + (x + k) + " " + (y + 54) + "h28v44h-28Z"; });
      kotak.forEach(function (p) { var e = d.createElementNS(NS, "path"); e.setAttribute("d", p); e.style.setProperty("--i", i++); g.appendChild(e); });
    });
    var tegel = svg.querySelector('rect[fill="url(#tegel)"]');
    svg.insertBefore(g, tegel || null);
    svg.querySelectorAll(".lampu .lt").forEach(function (l, n) { l.style.setProperty("--i", n); });
    var cekJam = function () { var b = bukaSekarang(); hero.classList.toggle("toko-buka", b); hero.classList.toggle("toko-tutup", !b); };
    cekJam(); setInterval(cekJam, 60e3); d.addEventListener("koi-segera", cekJam);
  }

  if (ringan()) return;
  html.classList.add("kaya");

  /* ---------- 1. Logo hidup (sama dengan logo hidup Kolam yang sudah disetujui) ---------- */
  var ring = d.querySelector(".logo-ring");
  if (ring) {
    var dir = "assets/koi/";
    ring.insertAdjacentHTML("beforeend", '<div class="logo-hidup" aria-hidden="true"><div class="kilau-air"><i></i></div><div class="pasangan">' +
      [["atas", "pyang", [35.7, 6.5, 50, 33.2], "33.9% 48.2%", "82% 62%"], ["bawah", "pyin", [14.4, 62.3, 48, 31.4], "66.1% 46.7%", "18% 40%"]].map(function (k) {
        var p = k[2];
        return '<div class="lh ' + k[0] + '" style="left:' + p[0] + "%;top:" + p[1] + "%;width:" + p[2] + "%;height:" + p[3] + '%"><div class="badan" style="transform-origin:' + k[4] + '"><img class="ek" src="' + dir + k[1] + '-ekor.webp" alt="" style="transform-origin:' + k[3] + '"><img src="' + dir + k[1] + '.webp" alt=""></div></div>';
      }).join("") + "</div></div>");
    var dasar = new Image();
    dasar.onload = function () { ring.classList.add("hidup"); };   // logo asli tetap tampil sampai gambar dasar siap
    dasar.src = dir + "logo-dasar.webp";
  }

  /* ---------- 2. Riak air di latar + koi menjauh ---------- */
  var koiLatar = [].slice.call(d.querySelectorAll(".latar__koi, .sisi-koi"));
  function riak(x, y, kecil) {
    var r = d.createElement("span");
    r.className = "riak" + (kecil ? " riak--kecil" : "");
    r.style.left = x + "px"; r.style.top = y + "px";
    d.body.appendChild(r);
    r.addEventListener("animationend", function () { r.remove(); });
  }
  d.addEventListener("pointerdown", function (e) {
    if (e.target.closest("a,button,input,select,textarea,label,summary,.card")) return;
    riak(e.clientX, e.clientY);
    koiLatar.forEach(function (k) {
      var b = k.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, dx = cx - e.clientX, dy = cy - e.clientY, jarak = Math.hypot(dx, dy);
      if (jarak > 240 || !jarak) return;
      k.style.setProperty("--kx", (dx / jarak * 70).toFixed(0) + "px");
      k.style.setProperty("--ky", (dy / jarak * 70).toFixed(0) + "px");
      k.classList.add("kabur");
      clearTimeout(k._t); k._t = setTimeout(function () { k.classList.remove("kabur"); }, 1600);
    });
  }, { passive: true });

  /* ---------- 4. Cap 茶 saat tombol ditekan ---------- */
  d.querySelectorAll(".links .card, .tombol").forEach(function (c) {
    // "click", bukan "pointerdown": isi baru di dalam tautan saat jari menyentuh bisa membuat Safari iPhone
    // tidak jadi pindah halaman (laporan pemilik 24 Des: tombol beranda tidak mau terbuka).
    c.addEventListener("click", function (e) {
      if (c.classList.contains("is-buka") || !e.clientX && !e.clientY) return; // sedang dibuka / dari papan ketik
      var b = c.getBoundingClientRect(), s = d.createElement("span");
      s.className = "cap-tekan"; s.textContent = "茶"; s.setAttribute("aria-hidden", "true");
      s.style.left = (e.clientX - b.left) + "px"; s.style.top = (e.clientY - b.top) + "px";
      c.appendChild(s);
      s.addEventListener("animationend", function () { s.remove(); });
    }, { passive: true });
  });

  /* ---------- 5. Kolam di sisi layar lebar ---------- */
  var lebar = matchMedia("(min-width: 900px)");
  function sisi() {
    if (!lebar.matches || d.querySelector(".kolam-sisi")) return;
    var k = d.createElement("div");
    k.className = "kolam-sisi"; k.setAttribute("aria-hidden", "true");
    k.innerHTML = '<div class="sisi sisi--kiri"><div class="sisi-koi s1"><i></i></div><div class="sisi-koi s2"><i></i></div></div>' +
                  '<div class="sisi sisi--kanan"><div class="sisi-koi s3"><i></i></div><div class="sisi-koi s4"><i></i></div></div>';
    d.querySelector(".latar").appendChild(k);
    koiLatar = koiLatar.concat([].slice.call(k.querySelectorAll(".sisi-koi")));
    setInterval(function () {   // tetesan kecil sesekali di kolam samping
      if (d.hidden) return;
      var kiri = Math.random() < .5, w = (innerWidth - 560) / 2;
      riak((kiri ? 0 : innerWidth - w) + w * (.2 + Math.random() * .6), innerHeight * (.15 + Math.random() * .7), true);
    }, 4200);
  }
  sisi(); lebar.addEventListener && lebar.addEventListener("change", sisi);

  /* HP ternyata lambat (cek fps gerak.js menyusul): matikan lapisan kaya */
  addEventListener("gerak-ringan", function () { html.classList.remove("kaya"); });
})();
