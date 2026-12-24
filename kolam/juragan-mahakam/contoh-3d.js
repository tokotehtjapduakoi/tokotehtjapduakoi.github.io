/* Contoh papan maket Juragan Mahakam: tampilan saja. Dua papan, satu alur main: "kotak" (bawaan) dan "sungai" (memanjang). Yang berbeda hanya data
   letak petak, gambar, dan kamera, jadi di ruang online tiap HP boleh memakai papan berbeda.
   Kait untuk dialog Tampilan (kosmetik.js): isi window.JURAGAN_PAPAN dengan "kotak" atau "sungai" sebelum berkas ini dimuat. Semua aturan dari inti.js apa adanya, tanpa simpanan dan tanpa ruang online.
   Gambar dirender dari maket yang sama (gambar-3d/), dan letak tiap petak (posisi.js) dihitung dari kamera maket itu, jadi bidak duduk pas.
   T = keadaan yang sedang terlihat, s = keadaan dari inti. Kamera hanya menggeser dan membesarkan gambar. */
(function () {
  "use strict";
  var I = window.JuraganInti, PILIH = (/[?&]papan=(kotak|sungai)\b/.exec(location.search) || [])[1] || window.JURAGAN_PAPAN, D = window.JURAGAN3D[PILIH] || window.JURAGAN3D.kotak, KOTAK = !!D.nampan, NAIK = D.naik || .602, L = I.L, id = function (x) { return document.getElementById(x); };
  var papan = id("papan"), g = papan.getContext("2d", { alpha: false }), panggung = id("panggung");
  var WARNA = ["#C22B35", "#2A63C4", "#C06E0C", "#7E3FAE"], NAMA = ["Kamu", "Teko", "Cangkir", "Lampion"], KE = ["", "gerobak", "kedai", "kedai besar"];
  var LETUP = ["Lapak buka!", "Jadi kedai!", "Kedai besar!"], PESUT = 14;
  var kurangi = matchMedia("(prefers-reduced-motion: reduce)").matches, G = {}; // G = gambar yang sudah dimuat
  var s, T, W = 0, H = 0, dpr = 1, b = 1, atasH = 108, bawahH = 140;
  var kam = { x: D.lebar / 2, y: 412, z: 1 }, PITA = ["#3F9B4C", "#1FA3A3", "#E0568F", "#F2BE36"], PION = .74, dadu = null, cangkir = null, pesut = null, tumbuh = null, tuju = [], butir = [], perahu = [], jalanP = -1, kini = 0;

  /* ---------- waktu dan gerak ---------- */
  var gerakan = [];
  function gerak(ms, f) { return new Promise(function (r) { if (kurangi) { f(1); r(); } else gerakan.push({ t0: performance.now(), ms: ms, f: f, r: r }); }); }
  function jeda(ms) { return new Promise(function (r) { setTimeout(r, kurangi ? Math.min(ms, 500) : ms); }); }
  var halus = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, keluar = function (t) { return 1 - Math.pow(1 - t, 3); };
  var campur = function (a, c, t) { return a + (c - a) * t; };

  /* ---------- kamera ---------- */
  var tengahY = function () { return (atasH + H - bawahH) / 2; };
  function jepit(k) { // gambar selalu menutup layar
    var S = b * k.z, cy = tengahY(), x0 = W / 2 / S, x1 = D.lebar - x0, y0 = cy / S, y1 = D.tinggi - (H - cy) / S;
    return { x: x0 > x1 ? D.lebar / 2 : Math.min(x1, Math.max(x0, k.x)), y: y0 > y1 ? D.tinggi / 2 : Math.min(y1, Math.max(y0, k.y)), z: k.z };
  }
  function fokus(x, y, z, ms) { var a = { x: kam.x, y: kam.y, z: kam.z }, c = jepit({ x: x, y: y, z: z }); return gerak(ms || 700, function (t) { t = halus(t); kam.x = campur(a.x, c.x, t); kam.y = campur(a.y, c.y, t); kam.z = a.z * Math.pow(c.z / a.z, t); }); }
  function semua(ms) { return fokus(D.lebar / 2, KOTAK ? D.tengah[1] - (H < 640 ? 8 : 27) : H / b > 780 ? 412 : perahu[s.giliran].y, 1, ms); } // layar pendek: papan digeser ke perahu yang jalan
  var dekat = function (q) { return KOTAK ? { x: campur(q.x, D.tengah[0], .4), y: campur(q.y, D.tengah[1], .4) } : q; }; // papan kotak: papannya tetap memenuhi layar saat kamera mendekat
  var kx = function (x) { return W / 2 + (x - kam.x) * b * kam.z; }, ky = function (y) { return tengahY() + (y - kam.y) * b * kam.z; };
  function ukur() {
    W = panggung.clientWidth; H = panggung.clientHeight; papan.width = Math.round(W * dpr); papan.height = Math.round(H * dpr);
    b = W / 388; if (W > H * .7) b = Math.min(b, 1.3); bawahH = KOTAK ? (H < 640 ? 150 : 220) : H < 640 ? 124 : 140; if (KOTAK) atasH = H < 640 ? 108 : 150; kam = jepit(kam);
  }

  /* ---------- letak perahu di sungai ---------- */
  function titik(t) { // t = nomor petak pecahan, 0 sampai 24
    t = ((t % 24) + 24) % 24; var i = Math.floor(t); if (KOTAK) { var m = t - i, A = D.petak[i], Z = D.petak[(i + 1) % 24]; return { x: campur(A.kaki[0], Z.kaki[0], m), y: campur(A.kaki[1], Z.kaki[1], m) - Math.sin(Math.PI * m) * A.u * .4, u: A.u, dx: 0, dy: 1 }; } // pion melompat petak demi petak
    var f = (t - i) * 8, j = Math.floor(f), P = D.petak, a = P[i].jalan[j], c = j < 7 ? P[i].jalan[j + 1] : P[(i + 1) % 24].jalan[0]; f -= j;
    return { x: campur(a[0], c[0], f), y: campur(a[1], c[1], f), u: campur(P[i].u, P[(i + 1) % 24].u, t - i), dx: c[0] - a[0], dy: c[1] - a[1] };
  }
  var arah = function (q) { return (Math.round(Math.atan2(q.dy / .8, q.dx) / (Math.PI / 8)) + 16) % 16; };
  function sandar(p) { // perahu yang singgah di petak yang sama berjajar ke tengah sungai
    var t = T.pemain[p].pos, urut = 0, q = titik(t), sisi = t < 12 ? 1 : -1, i; for (i = 0; i < p; i++) if (T.pemain[i].pos === t && i !== jalanP) urut++;
    if (KOTAK) { var tegak = t % 6 && Math.floor(t / 6) % 2, g2 = [0, .36, -.36, .68][urut] * q.u; return { x: q.x + (tegak ? 0 : g2), y: q.y + (tegak ? g2 * .8 : 0), u: q.u, arah: 4 }; } // berjajar di jalur, bukan bertumpuk
    return { x: q.x + sisi * [0, .95, .35, 1.3][urut] * q.u, y: q.y + [0, .1, .62, .7][urut] * q.u, u: q.u, arah: arah(q) };
  }

  /* ---------- menggambar ---------- */
  function sel(im, kolom, n, w, h, x, y, lebar, putar, alfa) { // satu sel dari lembar gambar, titik tengah di (x, y) layar
    if (!im) return; var sx = n % kolom * w, sy = Math.floor(n / kolom) * h, t = lebar * h / w; if (alfa != null) g.globalAlpha = alfa;
    if (putar) { g.save(); g.translate(x, y); g.rotate(putar); g.drawImage(im, sx, sy, w, h, -lebar / 2, -t / 2, lebar, t); g.restore(); } else g.drawImage(im, sx, sy, w, h, x - lebar / 2, y - t / 2, lebar, t);
    g.globalAlpha = 1;
  }
  var nyala = document.createElement("canvas"); nyala.width = nyala.height = 64;
  (function () { var c = nyala.getContext("2d"), r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,190,90,.9)"); r.addColorStop(.35, "rgba(255,130,50,.35)"); r.addColorStop(1, "rgba(255,110,40,0)"); c.fillStyle = r; c.fillRect(0, 0, 64, 64); })();
  function sinar(x, y, r, a) { g.globalCompositeOperation = "lighter"; g.globalAlpha = a; g.drawImage(nyala, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  function kotakBulat(x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function angkaKoin(t, S) { // kosong = harga buka lapak, terisi = jajan yang dibayar tamu
    var P = D.petak[t], l = T.lapak[t], n = l ? I.jajan(Object.assign({}, s, { lapak: T.lapak, efek: T.efek }), t) : I.harga(t, 1), x = kx(P.koin[0]), y = ky(P.koin[1]), r = P.ul * .3 * S;
    if (KOTAK) { // angka di pita kawasan, selalu tegak dan paling kecil 14 piksel. Pemiliknya terlihat dari warna bangunan.
      var f = Math.max(14, 14 * kam.z * Math.min(1, b)), lw; g.font = "700 " + f.toFixed(1) + "px Oswald, sans-serif"; lw = Math.max(g.measureText(n).width + f * .3, f * 1.5);
      if (l) { g.fillStyle = PITA[Math.floor(t / 6)]; kotakBulat(x - lw / 2, y - f * .6, lw, f * 1.2, f * .2); g.fill(); } g.fillStyle = "#2A140C"; g.fillText(n, x, y + f * .06); return;
    }
    if (l) { g.fillStyle = WARNA[l.p]; g.beginPath(); g.arc(x, y, r * 1.02, 0, 7); g.fill(); }
    g.fillStyle = l ? "#FFF6E0" : "#4A2410"; g.font = "600 " + (r * (n > 99 ? 1.02 : 1.3)).toFixed(1) + "px Oswald, sans-serif"; g.fillText(n, x, y + r * .06);
  }
  function gambarPerahu(p, S) {
    var q = perahu[p], ay = kurangi ? 0 : Math.sin(kini / 620 + p * 1.7) * .035, w = D.sel.perahu; if (KOTAK) { w = D.sel.pion; sel(G["pion" + p], 1, 0, w[0], w[1], kx(q.x), ky(q.y - (.56 * NAIK * PION + (p === s.giliran && !s.tamat ? Math.abs(ay) * 2 : 0)) * q.u), 1.3 * PION * q.u * S); return; }
    sel(G["perahu" + p], 4, q.arah, w[0], w[1], kx(q.x), ky(q.y - (.42 * .602 + ay) * q.u), 2.05 * q.u * S);
  }
  function gambarBangunan(t, l, S) {
    var P = D.petak[t], w = D.sel.bangunan, f = 6, k = 1; if (tumbuh && tumbuh.t === t) { f = tumbuh.f; k = tumbuh.k; }
    sel(G["bangunan" + l.p], 7, (l.t - 1) * 7 + f, w[0], w[1], kx(P.lahan[0]), ky(P.lahan[1] - .72 * NAIK * P.ul), 2 * P.ul * S * k, 0, l.g ? .5 : 1);
  }
  var sebelum = 0, lambat = 0, genap = false;
  function bingkai(w) {
    requestAnimationFrame(bingkai); if (!s) return; kini = w;
    gerakan = gerakan.filter(function (m) { var t = Math.min(1, Math.max(0, (w - m.t0) / m.ms)); m.f(t); if (t === 1) m.r(); return t < 1; });
    var ramai = gerakan.length || butir.length || (cangkir && cangkir.kocok) || tarik; genap = !genap; if (!ramai && genap) return; // diam: cukup separuh bingkai, hemat baterai
    if (ramai && sebelum && w - sebelum < 200) { lambat = lambat * .95 + (w - sebelum) * .05; if (lambat > 26 && dpr > 1) { dpr = Math.max(1, dpr - .5); lambat = 0; ukur(); } } // HP lambat: ketajaman turun dulu, geraknya tetap
    sebelum = ramai ? w : 0; lukis();
  }
  function lukis() {
    var S = b * kam.z, i, q, r = G.papan.width / D.lebar;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textAlign = "center"; g.textBaseline = "middle";
    var x0 = kam.x - W / 2 / S, y0 = kam.y - tengahY() / S; g.drawImage(G.papan, x0 * r, y0 * r, W / S * r, H / S * r, 0, 0, W, H);
    if (!kurangi && !KOTAK) for (i = 0; i < 16; i++) { // kilau air
      q = titik(i * 1.5 + .4); r = Math.sin(kini / 900 + i * 2.1); if (r > 0) { g.fillStyle = "rgba(225,250,250," + (r * .4).toFixed(2) + ")"; g.beginPath(); g.ellipse(kx(q.x + (i % 3 - .5) * 16 + Math.sin(kini / 1900 + i) * 5), ky(q.y + 9), 5 * S * r, .8 * S, 0, 0, 7); g.fill(); }
    }
    g.strokeStyle = "#FFE98A"; g.lineWidth = 3;
    var aktif = KOTAK && !s.tamat && jalanP < 0 && !tuju.length ? [T.pemain[s.giliran].pos] : tuju;
    aktif.forEach(function (t) { if (KOTAK) { var K = D.petak[t], lb = (t % 6 && t / 6 % 2 < 1 ? .98 : 1.33) * K.u * S, tg = (t % 6 && t / 6 % 2 >= 1 ? .98 : 1.33) * K.u * S * .885, dn = kurangi || !tuju.length ? 0 : (Math.sin(kini / 260) + 1) * 1.5; g.lineWidth = 4; g.strokeStyle = tuju.length ? "#5E1420" : "#FFF6E0"; kotakBulat(kx(K.p[0]) - lb / 2 - dn - 2, ky(K.p[1]) - tg / 2 - dn - 2, lb + dn * 2 + 4, tg + dn * 2 + 4, 6); g.stroke(); g.strokeStyle = tuju.length ? "#FFE45C" : WARNA[s.giliran]; kotakBulat(kx(K.p[0]) - lb / 2 - dn, ky(K.p[1]) - tg / 2 - dn, lb + dn * 2, tg + dn * 2, 5); g.stroke(); return; } var P = D.petak[t], d = kurangi ? .5 : (kini / 900) % 1, u = P.u * S; g.globalAlpha = 1 - d; g.beginPath(); g.ellipse(kx(P.p[0]), ky(P.p[1]), u * (.5 + d * .35), u * (.4 + d * .28), 0, 0, 7); g.stroke(); g.globalAlpha = .95; g.beginPath(); g.ellipse(kx(P.p[0]), ky(P.p[1]), u * .48, u * .38, 0, 0, 7); g.stroke(); });
    g.globalAlpha = 1; if (!KOTAK) for (i = 0; i < 24; i++) if (D.petak[i].lahan) angkaKoin(i, S);
    if (tumbuh) sinar(kx(D.petak[tumbuh.t].lahan[0]), ky(D.petak[tumbuh.t].lahan[1] - 18), Math.max(1, 95 * S * tumbuh.cahaya), Math.max(0, .75 * tumbuh.cahaya));
    var urut = []; // yang jauh digambar dulu
    T.lapak.forEach(function (l, t) { if (l) urut.push([D.petak[t].lahan[1], function () { gambarBangunan(t, l, S); }]); });
    perahu.forEach(function (p, n) { urut.push([p.y, function () { gambarPerahu(n, S); }]); });
    if (!KOTAK) urut.push([D.yJembatan + 4, function () { var j = D.jembatan; g.drawImage(G.jembatan, kx(j[0]), ky(j[1]), j[2] * S, j[3] * S); }]);
    if (pesut) urut.push([pesut.y + 6, function () { sel(G.pesut, 1, 0, 300, 330, kx(pesut.x), ky(pesut.y - pesut.h), 2.1 * 34 * S * pesut.k, pesut.r); }]);
    urut.sort(function (a, c) { return a[0] - c[0]; }).forEach(function (x) { x[1](); });
    if (KOTAK) for (i = 0; i < 24; i++) if (D.petak[i].lahan) angkaKoin(i, S);
    D.lampu.forEach(function (l, n) { sinar(kx(l[0]), ky(l[1]), 16 * S * Math.sqrt(l[2]), kurangi ? .3 : .3 + .1 * Math.sin(kini / 330 + n * 1.9) * Math.sin(kini / 710 + n)); });
    butir = butir.filter(function (k) { var t = (kini - k.t0) / k.ms; if (t < 0) return true; if (t >= 1) return false; k.f(t, S); return true; });
    if (dadu) dadu.forEach(function (d) { sel(G.dadu, 4, d.sel, 160, 160, d.x, d.y, 128 * d.k * (KOTAK ? .62 : 1)); });
    if (cangkir) sel(G.cangkir, 1, 0, 240, 240, cangkir.x + (cangkir.kocok ? Math.sin(kini / 28) * 7 : 0), cangkir.y - (cangkir.kocok ? Math.abs(Math.sin(kini / 45)) * 9 : 0), KOTAK ? 84 * b : 118, cangkir.r + (cangkir.kocok ? Math.sin(kini / 37) * .22 : 0));
  }
  function koinTerbang(n, dari, ke) { // dari dan ke: fungsi yang memberi [x, y] layar
    if (kurangi) return; for (var i = 0; i < n; i++) (function (i) { var ax = Math.random() * 50 - 25, tinggi = 50 + Math.random() * 60; butir.push({ t0: performance.now() + i * 55, ms: 760, f: function (t) { var a = dari(), c = ke(), e = halus(t); sel(G.koin, 1, 0, 96, 96, campur(a[0], c[0], e) + ax * Math.sin(Math.PI * t), campur(a[1], c[1], e) - tinggi * Math.sin(Math.PI * t), 26 * (1 - .3 * t), t * 5); } }); })(i);
  }
  function semburan(x, y, n) { // serbuk kayu saat bangunan mendarat, percikan saat pesut muncul
    if (kurangi) return; for (var i = 0; i < n; i++) (function (a, v, w) { butir.push({ t0: performance.now(), ms: 650, f: function (t, S) { g.globalAlpha = 1 - t; g.fillStyle = w; g.beginPath(); g.arc(kx(x + Math.cos(a) * v * keluar(t)), ky(y + Math.sin(a) * v * .6 * keluar(t) - 14 * Math.sin(Math.PI * t)), (2.6 - 2 * t) * S, 0, 7); g.fill(); g.globalAlpha = 1; } }); })(Math.random() * 6.3, 16 + Math.random() * 30, ["#FFE39A", "#F4E7CC", "#D9A441", "#E9B98A"][i % 4]);
  }
  function angkaNaik(teks, x, y, baik) {
    butir.push({ t0: performance.now(), ms: 1500, f: function (t) { var py = ky(y) - 34 - 40 * keluar(t); g.globalAlpha = t > .7 ? (1 - t) / .3 : 1; g.font = "700 30px Oswald, sans-serif"; g.lineJoin = "round"; g.lineWidth = 6; g.strokeStyle = "#33180F"; g.fillStyle = baik ? "#FFE39A" : "#FFB4A6"; g.strokeText(teks, kx(x), py); g.fillText(teks, kx(x), py); g.globalAlpha = 1; } });
  }
  var chip = function (p) { return function () { return [W * (p + .5) / 4, 82]; }; };
  var diPerahu = function (p) { return function () { return [kx(perahu[p].x), ky(perahu[p].y - 14)]; }; }, diLahan = function (t) { return function () { return [kx(D.petak[t].lahan[0]), ky(D.petak[t].lahan[1] - 10)]; }; };

  /* ---------- tulisan ---------- */
  var tempat = function (t) { return I.TEMPAT[t].nama; }, siapa = function (p) { return p ? NAMA[p] : "kamu"; };
  function kata(t) { id("kata").textContent = t; }
  function seru(t) { var e = id("seru"); e.textContent = t; e.classList.remove("muncul"); void e.offsetWidth; e.classList.add("muncul"); if (kurangi) setTimeout(function () { e.classList.remove("muncul"); }, 1500); }
  function el(tag, kelas, teks) { var e = document.createElement(tag); if (kelas) e.className = kelas; if (teks != null) e.textContent = teks; return e; }
  function gbr(f, kelas) { var e = el("img", kelas); e.src = "gambar-3d/" + f + ".webp"; e.alt = ""; return e; }
  function segar() {
    id("putaran").textContent = "Putaran " + T.putaran + "/" + s.maks;
    T.pemain.forEach(function (p, i) { var e = id("orang").children[i]; e.querySelector("b").textContent = p.keping; e.classList.toggle("jalan", i === s.giliran && !s.tamat); e.querySelector("small").textContent = T.lapak.filter(function (l) { return l && l.p === i; }).length + " lapak"; e.setAttribute("aria-label", NAMA[i] + ", " + p.keping + " keping"); });
  }
  var warnaPetak = function (t) { var j = I.TEMPAT[t].jenis; return j === "usaha" ? PITA[Math.floor(t / 6)] : j === "kabar" ? "#A3222F" : "#1F5B43"; };
  function kartuPetak(t) { // papan kotak: nama lengkap petak yang sedang dipijak
    var k = id("petak"), x = I.TEMPAT[t], l = T.lapak[t], isi = el("div"); if (!KOTAK) return;
    isi.append(el("b", "", x.nama), el("span", "", x.jenis === "kabar" ? "Singgah untuk membuka satu kabar" : x.jenis === "dermaga" ? "Tempat jual beli muatan" : !l ? "Lapak kosong, harga " + I.harga(t, 1) : KE[l.t][0].toUpperCase() + KE[l.t].slice(1) + " milik " + siapa(l.p) + ", jajan " + I.jajan(Object.assign({}, s, { lapak: T.lapak, efek: T.efek }), t)));
    k.style.setProperty("--w", warnaPetak(t)); k.replaceChildren(el("i"), isi); if (x.jenis === "usaha") k.append(el("em", "", I.KAWASAN[x.kawasan].nama)); k.hidden = false;
  }
  function akibat(t) { // ringkasan singgah untuk tombol pilihan
    var l = s.lapak[t], x = I.TEMPAT[t]; if (x.jenis === "kabar") return "Buka satu kabar"; if (x.jenis === "dermaga") return "Jual beli";
    if (!l) return "Lapak " + I.harga(t, 1); if (l.p !== s.giliran) return "Jajan " + I.jajan(s, t); return l.g ? "Tebus " + I.tebusan(s, t) : l.t < 3 ? "Naikkan " + I.harga(t, l.t + 1) : "Lapakmu sendiri";
  }
  function label(l) { // baris pertama besar, sisanya kecil
    var q = s.pemain[s.giliran], t = q.pos, k = I.TEMPAT[t].kawasan, d = s.dadu, n;
    if (s.fase === "pilih") { n = l === L.DADU_A ? d[0] : l === L.DADU_B ? d[1] : d[0] + d[1]; return [n + " langkah", tempat((t + n) % 24), akibat((t + n) % 24)]; }
    if (l === L.LEWAT) return ["Lewat", "Simpan keping"]; if (l === L.BUKA) return ["Buka lapak", I.harga(t, 1) + " keping"]; if (l === L.NAIK) return ["Jadi " + KE[s.lapak[t].t + 1], I.harga(t, s.lapak[t].t + 1) + " keping"];
    if (l === L.TEBUS) return ["Tebus lapak", I.tebusan(s, t) + " keping"]; if (l === L.AMBIL) return ["Ambil alih", I.hargaAmbil(t) + " keping"]; if (l === L.UTANG) return ["Utang " + I.CONFIG.utang, "Dari Kas Kampung"];
    if (l >= L.JUAL) return ["Jual " + q.muatan[l - L.JUAL] + " " + I.MUATAN[l - L.JUAL], "Dapat " + q.muatan[l - L.JUAL] * I.hargaJual(s, k, l - L.JUAL)];
    if (l > L.BELI) return ["Beli " + (l - L.BELI) + " " + I.MUATAN[I.KAWASAN[k].hasil], (l - L.BELI) * I.CONFIG.beli + " keping"];
    return ["Gadai " + tempat(l - L.GADAI), "Dapat " + I.uangGadai(s, l - L.GADAI)];
  }
  function tanya(teks) { // tombol untuk semua langkah sah; yang disarankan berwarna emas
    var saran = I.pikir(s, "sulit"), kotak = id("tombol"); kata(teks); if (KOTAK && s.fase === "pilih") id("petak").hidden = true; kotak.replaceChildren();
    return new Promise(function (r) {
      I.sah(s).forEach(function (l) { var x = label(l), e = el("button", "btn" + (l === saran ? " utama" : ""), x[0]); e.type = "button"; x.slice(1).forEach(function (y) { e.append(el("small", "", y)); }); e.dataset.l = l; if (KOTAK && s.fase === "pilih") { e.classList.add("akta"); var tj = (s.pemain[s.giliran].pos + parseInt(x[0], 10)) % 24, X = I.TEMPAT[tj]; e.style.setProperty("--w", warnaPetak(tj)); e.dataset.k = X.jenis === "usaha" ? I.KAWASAN[X.kawasan].nama : X.jenis === "kabar" ? "Kabar" : "Dermaga"; } e.onclick = function () { kotak.replaceChildren(); r(l); }; kotak.append(e); });
    });
  }

  /* ---------- dadu ---------- */
  var rak = function () { return id("tombol").offsetTop + id("panel").offsetTop - 34; }, tidur = function () { return KOTAK ? [{ x: kx(D.nampan[0] - 15), y: ky(D.nampan[1] - 5) }, { x: kx(D.nampan[0] + 15), y: ky(D.nampan[1] + 6) }] : [{ x: 40, y: rak() - 2 }, { x: 100, y: rak() + 2 }]; };
  function kocokLempar() { // tahan = menggoyang, lepas = melempar. Papan ketik dan ketuk singkat juga jalan.
    var kotak = id("tombol"), e = el("button", "btn utama", "Goyang dadu"); e.type = "button"; e.append(el("small", "", "Tahan, lalu lepas")); kotak.replaceChildren(e); dadu = null; cangkir = KOTAK ? { x: kx(D.nampan[0]), y: ky(D.nampan[1] - 12), r: 0 } : { x: 74, y: rak() - 14, r: 0 };
    kata("Giliranmu."); panggung.classList.remove("tanpa-dadu");
    return new Promise(function (r) {
      var t0 = 0, selesai = false;
      function mulai(ev) { if (t0) return; t0 = performance.now(); cangkir.kocok = !kurangi; e.classList.add("tekan"); if (ev && ev.pointerId != null) try { e.setPointerCapture(ev.pointerId); } catch (x) { /* jari sudah terangkat */ } if (navigator.vibrate && !kurangi) navigator.vibrate([20, 40, 20, 40, 20]); }
      function lepas() { if (!t0 || selesai) return; selesai = true; setTimeout(function () { kotak.replaceChildren(); r(); }, Math.max(0, (kurangi ? 0 : 650) - (performance.now() - t0))); }
      e.onpointerdown = mulai; e.onpointerup = e.onpointercancel = lepas; e.onclick = function () { mulai(); lepas(); };
    });
  }
  function lemparDadu(d, cepat) { // melambung ke atas papan, jatuh, lalu memantul ke tempatnya
    var ke = tidur(), c = cangkir, asal = c ? { x: c.x, y: c.y } : { x: W + 40, y: H * .7 }; if (c) c.kocok = false; dadu = d.map(function (n) { return { x: asal.x, y: asal.y, k: 1, sel: n - 1 }; }); panggung.classList.remove("tanpa-dadu");
    return gerak(cepat ? 750 : 1250, function (t) {
      if (c) { c.r = Math.sin(Math.min(1, t * 4) * Math.PI / 2) * 1.1; c.y = asal.y + (t > .3 ? (t - .3) * 420 : 0); if (t > .7) cangkir = null; }
      dadu.forEach(function (q, i) {
        var u = Math.min(1, Math.max(0, t * 1.12 - i * .1)), a = Math.min(1, u / .62), l = u > .62 ? (u - .62) / .38 : 0, px = W * (.62 + i * .14), py = H * .56;
        if (a < 1) { q.x = campur(asal.x, px, a); q.y = campur(asal.y - 40, py, a) - Math.sin(Math.PI * a) * H * .26; q.k = 1 + Math.sin(Math.PI * a) * .75; }
        else { q.x = campur(px, ke[i].x, keluar(l)); q.y = campur(py, ke[i].y, l) - Math.abs(Math.sin(l * Math.PI * 2)) * 46 * (1 - l); q.k = 1; }
        q.sel = u < .97 ? 6 + Math.floor(t * (cepat ? 18 : 30) + i * 4) % 10 : d[i] - 1;
      });
    });
  }

  /* ---------- memutar kejadian dari inti ---------- */
  function ombak(x, y) { butir.push({ t0: kini, ms: 900, f: function (t, S) { g.strokeStyle = "rgba(230,250,250," + (.5 * (1 - t)).toFixed(2) + ")"; g.lineWidth = 1.5 * S; g.beginPath(); g.ellipse(kx(x), ky(y), (6 + 16 * t) * S, (3 + 9 * t) * S, 0, 0, 7); g.stroke(); } }); }
  async function berlayar(e) {
    var p = e.p, orang = !p, a = titik(e.dari), awal = perahu[p], w0 = 0; jalanP = p; tuju = []; panggung.classList.add("tanpa-dadu"); dadu = null; a = dekat(a); await fokus(a.x, a.y, KOTAK ? 1.7 : orang ? 2 : 1.7, orang ? 550 : 350);
    await gerak((orang ? KOTAK ? 330 : 270 : 190) * e.langkah + 250, function (t) {
      var q = titik(e.dari + e.langkah * (KOTAK ? t : t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)), m = Math.min(1, t * 5), k = dekat(q); k = jepit({ x: k.x, y: k.y, z: kam.z }); if (kini - w0 > 70 && !kurangi && !KOTAK) { ombak(q.x, q.y); w0 = kini; }
      perahu[p] = { x: campur(awal.x, q.x, m), y: campur(awal.y, q.y, m), u: q.u, arah: arah(q) }; var c = kurangi ? 1 : .25; kam.x = campur(kam.x, k.x, c); kam.y = campur(kam.y, k.y, c);
    });
    T.pemain[p].pos = e.ke; jalanP = -1; kartuPetak(e.ke); await rapikan();
  }
  function rapikan() { var a = perahu.slice(), c = perahu.map(function (_, p) { return sandar(p); }); return gerak(260, function (t) { t = halus(t); perahu = c.map(function (q, p) { return { x: campur(a[p].x, q.x, t), y: campur(a[p].y, q.y, t), u: q.u, arah: a[p].arah }; }); }); }
  async function bangun(e, tingkat) { // momen besar: kamera mendekat, koin masuk, bangunan tumbuh sepotong demi sepotong
    var t = e.t, P = D.petak[t], x = P.lahan[0], y = P.lahan[1]; await fokus(KOTAK ? campur(x, D.tengah[0], .25) : x + (t < 12 ? 14 : -14), y - 6, 2.4, 800);
    if (!e.gratis) { koinTerbang(9, chip(e.p), diLahan(t)); await jeda(620); }
    T.lapak[t] = { p: e.p, t: tingkat, g: false }; tumbuh = { t: t, f: 0, k: 1, cahaya: 0 }; kartuPetak(t); if (navigator.vibrate && !kurangi && !e.p) navigator.vibrate(30);
    await gerak(1150, function (q) { tumbuh.f = Math.min(6, Math.floor(q * 7)); tumbuh.cahaya = Math.sin(Math.PI * Math.min(1, q * .75)); });
    semburan(x, y, 26); seru((e.p ? NAMA[e.p] + ": " : "") + LETUP[tingkat - 1]); var a = kam.y;
    await gerak(520, function (q) { tumbuh.k = 1 + Math.sin(q * Math.PI * 3) * .09 * (1 - q); tumbuh.cahaya = .7 * (1 - q); kam.y = a + Math.sin(q * 26) * 1.6 * (1 - q); }); tumbuh = null; await jeda(e.p ? 350 : 700);
  }
  async function kabar(e) {
    var K = I.KABAR[e.no], p = e.p, k = id("kartu"), khusus = e.no === PESUT, q = perahu[p], sisi = q.x > D.lebar / 2 ? -1 : 1; await fokus(khusus && KOTAK ? D.sungai[0] : q.x + (khusus ? sisi * 20 : 0), khusus && KOTAK ? D.sungai[1] - 25 : q.y, 2.3, 600);
    if (khusus) { pesut = { x: KOTAK ? D.sungai[0] : q.x + sisi * 42, y: KOTAK ? D.sungai[1] : q.y + 10, h: 0, k: 0, r: 0 }; semburan(pesut.x, pesut.y, 20); await gerak(1000, function (t) { pesut.h = 10 + Math.sin(Math.PI * Math.min(1, t * 1.15)) * 46; pesut.k = Math.min(1, t * 4); pesut.r = sisi * Math.sin(t * Math.PI * 2) * .22; }); semburan(pesut.x, pesut.y, 20); await jeda(500); }
    var lembar = el("div", "lembar"), isi = el("div"), im = gbr((khusus ? "kartu" : "tokoh") + p, khusus ? "" : "orangnya"); lembar.append(im, isi); isi.append(el("h2", "", K.judul), el("p", "", (p ? "Kabar buat " + NAMA[p] + ": " : "") + K.teks));
    if (khusus) isi.append(el("p", "", "Yang satu ini ikut antre es teh. Mau bayar, dompetnya basah."));
    try { await im.decode(); } catch (x) { im.remove(); } k.replaceChildren(lembar); k.hidden = false;
    if (p) await jeda(2900); else await new Promise(function (r) { var o = el("button", "btn utama", e.dapat > 0 ? "Terima " + e.dapat + " keping" : "Oke"); o.type = "button"; o.onclick = r; isi.append(o); o.focus({ preventScroll: true }); });
    k.hidden = true; k.replaceChildren(); if (e.dapat > 0) { koinTerbang(Math.min(12, Math.ceil(e.dapat / 3)), diPerahu(p), chip(p)); angkaNaik("+" + e.dapat, q.x, q.y, 1); await jeda(900); } pesut = null;
  }
  async function putar(ev) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i], n = NAMA[e.p], t = e.t != null ? tempat(e.t) : "", q = perahu[e.p];
      switch (e.jenis) {
        case "dadu": await lemparDadu(e.dadu, !!e.p); if (e.p) await jeda(250); break;
        case "jalan": if (e.sebab !== "dadu") kata(n + (e.sebab === "arus" ? " hanyut tiga perhentian." : " didorong angin ke dermaga.")); await berlayar(e); break;
        case "buka": kata(n + " membuka gerobak di " + t + "."); await bangun(e, 1); break;
        case "naik": kata("Lapak " + siapa(e.p) + " di " + t + " jadi " + KE[e.tingkat] + "."); await bangun(e, e.tingkat); break;
        case "ambil": kata(n + " mengambil alih " + t + ", bayar " + e.jml + "."); koinTerbang(8, chip(e.p), chip(e.ke)); T.lapak[e.t].p = e.p; semburan(D.petak[e.t].lahan[0], D.petak[e.t].lahan[1], 24); await jeda(900); break;
        case "gadai": case "tebus": T.lapak[e.t].g = e.jenis === "gadai"; kata(n + (e.jenis === "gadai" ? " menggadaikan " : " menebus ") + t + "."); await jeda(700); break;
        case "bayar": if (!e.jml) break; kata(e.ke < 0 ? n + " membayar " + e.jml + " ke Kas Kampung." : n + " jajan " + e.jml + " di lapak " + siapa(e.ke) + "."); angkaNaik("-" + e.jml, q.x, q.y); koinTerbang(7, diPerahu(e.p), e.ke < 0 ? function () { return [W / 2, H]; } : chip(e.ke)); await jeda(1000); break;
        case "jual": kata(n + " menjual " + e.jml + " " + I.MUATAN[e.barang] + "."); angkaNaik("+" + e.dapat, q.x, q.y, 1); koinTerbang(6, diPerahu(e.p), chip(e.p)); await jeda(850); break;
        case "beli": kata(n + " membeli " + e.jml + " " + I.MUATAN[e.barang] + "."); await jeda(550); break;
        case "gratis": kata(n + " mampir gratis di " + t + "."); await jeda(600); break;
        case "belum-cukup": kata("Keping " + siapa(e.p) + " belum cukup untuk " + t + "."); await jeda(900); break;
        case "utang": kata(n + " berutang " + I.CONFIG.utang + " ke Kas Kampung."); await jeda(700); break;
        case "ikhlas": kata("Keping " + siapa(e.p) + " habis. Sisanya diikhlaskan."); await jeda(800); break;
        case "kabar": kata("Ada kabar untuk " + siapa(e.p) + "."); await kabar(e); break;
        case "ramai": seru(I.KAWASAN[e.kawasan].nama + " ramai!"); await jeda(1300); break;
        case "hari-pasar": T.putaran = e.putaran; seru("Hari Pasar!"); kata("Semua dapat " + e.upah + " keping."); [0, 1, 2, 3].forEach(function (p) { koinTerbang(4, function () { return [W / 2, H * .5]; }, chip(p)); }); await jeda(1300); break;
      }
    }
  }
  var salin = function (x) { return JSON.parse(JSON.stringify({ pemain: x.pemain, lapak: x.lapak, efek: x.efek, putaran: x.putaran })); };
  async function langkah(l) { var h = I.jalankan(s, l); await putar(h.ev); s = h.s; T = salin(s); segar(); }

  async function main() {
    while (!s.tamat) {
      var p = s.giliran, pos = s.pemain[p].pos, l; kartuPetak(pos);
      if (s.fase === "lempar") { dadu = null; tuju = []; id("info").hidden = true; await semua(500); }
      if (p) { kata("Giliran " + NAMA[p] + "."); if (s.fase === "lempar") panggung.classList.add("tanpa-dadu"); await jeda(300); l = I.pikir(s, "sedang"); }
      else if (s.fase === "lempar") { await kocokLempar(); l = I.lemparan(s); }
      else if (s.fase === "pilih") { tuju = I.sah(s).map(function (x) { return (pos + (x === L.DADU_A ? s.dadu[0] : x === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1])) % 24; }); l = tanya(KOTAK ? "Mau jalan ke mana?" : "Mau berlayar sampai mana?"); if (!KOTAK && H / b <= 780) { bawahH = H - rak() + 34; fokus(D.lebar / 2, tuju.reduce(function (a, t) { return a + D.petak[t].p[1]; }, 0) / tuju.length, 1, 500); } if (dadu) { var q = tidur(); dadu.forEach(function (d, i) { d.x = q[i].x; d.y = q[i].y; }); } l = await l; ukur(); }
      else l = await tanya(s.fase === "kurang" ? "Kepingmu kurang untuk bayar " + s.tagih.jml + "." : s.fase === "tawar" ? "Gerobak " + NAMA[s.lapak[pos].p] + " ini boleh diambil alih." : s.fase === "dermaga" ? tempat(pos) + ". Mau jual beli?" : !s.lapak[pos] ? tempat(pos) + " masih kosong. Buka lapak?" : "Lapakmu di " + tempat(pos) + ".");
      await langkah(l);
    }
    var u = I.peringkat(s), ol = el("ol"), k = id("tirai"); u.forEach(function (p) { var li = el("li"); li.append(gbr("tokoh" + p), el("span", "", NAMA[p]), el("b", "", I.kekayaan(s, p).total)); ol.append(li); });
    var lagi = el("button", "btn utama", "Main lagi"), datar = el("a", "btn", "Papan datar"); lagi.type = "button"; lagi.onclick = function () { k.hidden = true; mulai(Math.floor(Math.random() * 4294967296)); }; datar.href = "./"; k.replaceChildren(el("h2", "", u[0] ? NAMA[u[0]] + " paling kaya hari ini" : "Kamu juragan terkaya!"), ol, lagi, datar); k.hidden = false;
  }

  /* ---------- geser papan dan ketuk tempat ---------- */
  var tarik = null; papan.onpointerdown = function (e) { tarik = { x: e.clientX, y: e.clientY, kx: kam.x, ky: kam.y, jauh: false }; papan.setPointerCapture(e.pointerId); };
  papan.onpointermove = function (e) { if (!tarik) return; var dx = e.clientX - tarik.x, dy = e.clientY - tarik.y; if (!tarik.jauh && Math.hypot(dx, dy) < 8) return; tarik.jauh = true; if (gerakan.length) return; kam = jepit({ x: tarik.kx - dx / b / kam.z, y: tarik.ky - dy / b / kam.z, z: kam.z }); };
  papan.onpointercancel = function () { tarik = null; };
  papan.onpointerup = function (e) {
    var t = tarik, r = papan.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, top = -1, jd = 1e9, k = id("info"); tarik = null; if (!t || t.jauh || !T) return;
    D.petak.forEach(function (P, i) { [P.p, P.lahan, P.koin].forEach(function (q) { if (q) { var d = Math.hypot(kx(q[0]) - x, ky(q[1]) - y); if (d < jd) { jd = d; top = i; } } }); }); if (jd > 46 * kam.z) { k.hidden = true; return; }
    var X = I.TEMPAT[top], l = T.lapak[top], c = s.cari[X.kawasan], tutup = el("button", "", "Tutup"); tutup.type = "button"; tutup.onclick = function () { k.hidden = true; };
    k.replaceChildren(el("b", "", X.nama), el("p", "", X.jenis === "kabar" ? "Singgah di sini untuk membuka satu kabar." : X.jenis === "dermaga" ? "Jual " + I.MUATAN[I.KAWASAN[X.kawasan].hasil] + " seharga " + I.CONFIG.beli + ". Sedang mencari " + I.MUATAN[c.barang] + ", dibayar " + c.harga + "." : !l ? "Masih kosong. Buka lapak " + I.harga(top, 1) + " keping." : "Ada " + KE[l.t] + " milik " + siapa(l.p) + (l.g ? ", sedang digadaikan." : ". Yang mampir jajan " + I.jajan(s, top) + ".")), tutup); k.hidden = false;
  };

  /* ---------- mulai ---------- */
  function muat(n) { return new Promise(function (r, x) { var i = new Image(); i.onload = function () { i.decode().then(function () { G[n] = i; r(); }, x); }; i.onerror = x; i.src = "gambar-3d/" + (KOTAK && /^(papan|pion|bangunan)/.test(n) ? "kotak/" : "") + n + ".webp"; }); }
  function pilihan(judul, teks, tombol) { // papan datar yang sekarang selalu jadi jalan keluar
    var k = id("tirai"), datar = el("a", "btn utama", "Buka papan datar"), o = el("button", "btn", tombol); datar.href = "./"; o.type = "button"; k.replaceChildren(el("h2", "", judul), el("p", "", teks), datar, o); k.hidden = false;
    return new Promise(function (r) { o.onclick = function () { k.hidden = true; r(); }; });
  }
  function mulai(benih) { var baru = I.mulai(benih, 4, 6); T = salin(baru); s = baru;  perahu = [0, 1, 2, 3].map(sandar); tuju = []; dadu = cangkir = null; segar(); main(); }
  async function siap() {
    NAMA.forEach(function (n, i) { var e = el("div", "kursi"), d = el("div"); e.setAttribute("role", "img"); e.style.setProperty("--p", WARNA[i]); d.append(gbr("tokoh" + i), el("b", "", I.CONFIG.modal)); e.append(el("span", "", n), d, el("small")); id("orang").append(e); });
    if (KOTAK) panggung.classList.add("kotak"); panggung.style.backgroundImage = "url(" + D.kabur + ")";
    if (kurangi || (window.Gerak && window.Gerak.ringan())) await pilihan("Papan datar lebih pas di HP ini", kurangi ? "HP kamu diatur supaya gerakannya sedikit. Papan datar isinya sama dan lebih tenang." : "Papan maket ini banyak gambarnya. Papan datar isinya sama dan lebih ringan.", "Tetap lihat papan maket");
    for (; ;) {
      try { await Promise.all(["papan", "dadu", "cangkir"].concat(KOTAK ? ["pion0", "pion1", "pion2", "pion3"] : ["jembatan", "perahu0", "perahu1", "perahu2", "perahu3"]).map(muat)); break; }
      catch (e) { await pilihan("Gambarnya belum sampai", "Sinyalnya mungkin sedang putus. Papan datar bisa dibuka sekarang.", "Coba lagi"); }
    }
    dpr = Math.min(2, window.devicePixelRatio || 1); ukur(); addEventListener("resize", function () { ukur(); if (dadu) { var q = tidur(); dadu.forEach(function (d, i) { d.x = q[i].x; d.y = q[i].y; }); } if (cangkir && KOTAK) { cangkir.x = kx(D.nampan[0]); cangkir.y = ky(D.nampan[1] - 12); } else if (cangkir) cangkir.y = rak() - 14; });
    requestAnimationFrame(bingkai);
    var susul = ["bangunan0", "bangunan1", "bangunan2", "bangunan3", "koin", "pesut"].map(function (n) { return muat(n).catch(function () { return muat(n).catch(function () { /* angka dan warnanya sudah di papan, permainan tetap jalan */ }); }); });
    if (document.fonts) document.fonts.load("600 16px Oswald", "0123").catch(function () { });
    // benih awal dipilih supaya contoh ini cepat bertemu lapak pertama dan pesut (cari-benih.cjs); "Main lagi" memakai benih acak
    var m = /[?&]benih=(\d{1,9})\b/.exec(location.search); mulai(m ? +m[1] : D.benih); performance.mark("papan-siap");
  }
  siap();
})();
