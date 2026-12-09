/* Efek Mahjong Koi (10 Des 2026): ubin cocok -> percikan sesuai unsur ubinnya + seekor koi (koi Struk Hidup, kolam/koi-jaring.js)
   berenang keluar dari titik pertemuan. Menang -> sekawanan koi berenang keluar dari papan + ledakan besar.
   Hanya tampilan: tidak mengubah langkah, skor, atau kiriman ke server. Satu kanvas (pointer-events:none), berhenti sendiri.
   Mode ringan (Gerak.ringan) -> partikel & koi dikurangi; prefers-reduced-motion -> tidak ada efek. */
(function (g) {
  "use strict";
  var kurangi = g.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ringan = function () { return !!(g.Gerak && Gerak.ringan && Gerak.ringan()); };
  // unsur tiap jenis ubin: d (bulatan) air, b (bambu) matahari, k (萬) api, w (angin) bulan, f (bunga) kelopak
  var UNSUR = { d: "air", b: "matahari", k: "api", w: "bulan", f: "kelopak" };
  var PALET = { air: ["#bff0ff", "#9be3ff", "#ffffff", "#2e92d6"], matahari: ["#ffd45c", "#fff2b0", "#ffb23f", "#ffffff"],
    api: ["#ff7a1f", "#ffd23f", "#ff3d0f", "#fff1b8"], bulan: ["#fff7d6", "#e9eef8", "#cfd8ec", "#ffffff"], kelopak: ["#ffb3c9", "#ffd1e0", "#ffffff", "#C9A24B"] };
  var KOI = { air: { krem: "#E4F7FF", jaring: "#155A86", bercak: "#2E92D6", emas: "#9BE3FF" }, matahari: { krem: "#FFE08A", jaring: "#9A4A06", bercak: "#FF7A1A", emas: "#FFF6C9" },
    api: { krem: "#FFB872", jaring: "#8A1C06", bercak: "#FF3D0F", emas: "#FFE066" }, bulan: { krem: "#F2F5FC", jaring: "#4E5D80", bercak: "#9FAFD2", emas: "#DCE4F4" }, kelopak: {} };
  var cv, x, dpr = 1, ps = [], ikan = [], raf = 0, pose = {};
  function siap() {
    if (cv) return true;
    cv = document.createElement("canvas"); cv.className = "mj-efek"; cv.setAttribute("aria-hidden", "true"); document.body.appendChild(cv);
    ukur(); g.addEventListener("resize", ukur); return true;
  }
  function ukur() { dpr = Math.min(ringan() ? 1 : 2, g.devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; x = cv.getContext("2d"); }
  // 6 pose renang per unsur, dibuat sekali (kepala ke atas, ekor ke bawah)
  function poseKoi(u, L) {
    var key = u + L; if (pose[key] || !g.gambarKoiJaring) return pose[key];
    var n = ringan() ? 3 : 6, arr = [];
    for (var i = 0; i < n; i++) { var c = document.createElement("canvas"), w = Math.ceil(L * 0.95), h = Math.ceil(L * 1.62); c.width = w; c.height = h;
      var cx = c.getContext("2d"); cx.translate(w / 2, L * 0.06); g.gambarKoiJaring(cx, { L: L, t: i / n * (2 * Math.PI / 6), warna: KOI[u] || {}, kasar: true }); arr.push(c); }
    return (pose[key] = arr);
  }
  function percik(px, py, u, n, laju) {
    var pal = PALET[u] || PALET.air;
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = laju * (0.4 + Math.random());
      ps.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (u === "api" ? 1 : 0), h: 1, l: 0.012 + Math.random() * 0.018, s: 2 + Math.random() * 4, w: pal[i % pal.length], u: u, r: Math.random() * 6 }); }
  }
  function koiKeluar(px, py, u, arah, L) {
    var pp = poseKoi(u, Math.round(L * dpr)); if (!pp) return;
    ikan.push({ x: px, y: py, a: arah, v: 2.2 + Math.random() * 1.2, ph: Math.random(), h: 1, L: L, pp: pp, liuk: Math.random() * 6 });
  }
  function gambar(p) {
    x.globalAlpha = Math.max(0, p.h); x.fillStyle = p.w; x.strokeStyle = p.w; var s = p.s;
    if (!ringan()) { x.globalAlpha = Math.max(0, p.h) * 0.22; x.beginPath(); x.arc(p.x, p.y, s * 2.4, 0, 6.283); x.fill(); x.globalAlpha = Math.max(0, p.h); }
    if (p.u === "air") { x.lineWidth = 1.4; x.beginPath(); x.arc(p.x, p.y, s, 0, 6.283); x.stroke(); }
    else if (p.u === "api") { x.beginPath(); x.moveTo(p.x, p.y - s * 1.6); x.quadraticCurveTo(p.x + s, p.y, p.x, p.y + s); x.quadraticCurveTo(p.x - s, p.y, p.x, p.y - s * 1.6); x.fill(); }
    else if (p.u === "kelopak") { x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.beginPath(); x.ellipse(0, 0, s * 1.2, s * 0.6, 0, 0, 6.283); x.fill(); x.restore(); }
    else { x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.beginPath(); for (var k = 0; k < 8; k++) { var rr = k % 2 ? s * 0.35 : s * 1.4, a = k * Math.PI / 4; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); x.restore(); }
  }
  function langkah() {
    raf = 0; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, innerWidth, innerHeight);
    x.globalCompositeOperation = ringan() ? "source-over" : "lighter";
    for (var i = ps.length - 1; i >= 0; i--) { var p = ps[i]; p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy = p.vy * 0.96 + (p.u === "api" ? -0.03 : 0.05); p.r += 0.08; p.h -= p.l; if (p.h <= 0) ps.splice(i, 1); else gambar(p); }
    x.globalCompositeOperation = "source-over";
    for (var j = ikan.length - 1; j >= 0; j--) { var f = ikan[j]; f.liuk += 0.12; f.a += Math.sin(f.liuk) * 0.02; f.x += Math.cos(f.a) * f.v; f.y += Math.sin(f.a) * f.v; f.ph = (f.ph + 0.06) % 1; f.h -= 0.008;
      if (f.h <= 0 || f.x < -60 || f.y < -60 || f.x > innerWidth + 60 || f.y > innerHeight + 60) { ikan.splice(j, 1); continue; }
      var im = f.pp[Math.floor(f.ph * f.pp.length) % f.pp.length], L = f.L;
      x.save(); x.globalAlpha = Math.min(1, f.h * 2); x.translate(f.x, f.y); x.rotate(f.a + Math.PI / 2); x.drawImage(im, -L * 0.95 / 2, -L * 0.56, L * 0.95, L * 1.62); x.restore(); }
    x.globalAlpha = 1;
    if (ps.length || ikan.length) raf = requestAnimationFrame(langkah); else x.clearRect(0, 0, innerWidth, innerHeight);
  }
  function jalan() { if (!raf) raf = requestAnimationFrame(langkah); }
  var tengah = function (r) { return [r.left + r.width / 2, r.top + r.height / 2]; };
  // ra, rb: getBoundingClientRect() kedua ubin SEBELUM papan digambar ulang; muka: kode ubin ("d5", "k3", ...)
  function cocok(ra, rb, muka) {
    if (kurangi || !ra || !rb || !siap()) return;
    var u = UNSUR[String(muka || "d")[0]] || "air", a = tengah(ra), b = tengah(rb), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    percik(a[0], a[1], u, ringan() ? 6 : 16, 3); percik(b[0], b[1], u, ringan() ? 6 : 16, 3); percik(mx, my, u, ringan() ? 6 : 18, 2);
    koiKeluar(mx, my, u, Math.random() * 6.283, 34); jalan();
  }
  function menang(papan) {
    if (kurangi || !siap()) return;
    var r = papan && papan.getBoundingClientRect ? papan.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight }, c = tengah(r);
    var semua = ["air", "matahari", "api", "bulan", "kelopak"], n = ringan() ? 5 : 14;
    for (var i = 0; i < n; i++) koiKeluar(c[0] + (Math.random() - 0.5) * 40, c[1] + (Math.random() - 0.5) * 40, semua[i % 5], i / n * 6.283 + Math.random() * 0.3, 48 + Math.random() * 16);
    semua.forEach(function (u) { percik(c[0], c[1], u, ringan() ? 8 : 30, 6); });
    jalan();
  }
  // satu ubin (dibuang / diklaim di Mahjong 4 Pemain): percikan sesuai unsur; koi=true -> seekor koi ikut berenang keluar
  function satu(r, muka, koi) {
    if (kurangi || !r || !siap()) return;
    var u = UNSUR[String(muka || "d")[0]] || "air", c = tengah(r);
    percik(c[0], c[1], u, ringan() ? 6 : 18, 2.6); if (koi) koiKeluar(c[0], c[1], u, Math.random() * 6.283, 34); jalan();
  }
  g.MjEfek = { cocok: cocok, menang: menang, satu: satu };
})(window);
