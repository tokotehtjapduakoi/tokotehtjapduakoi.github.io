/* Papan maket Juragan Mahakam: hanya gambar dan gerak papan. Alur, tombol, simpanan, dan ruang online tetap di juragan.js, aturan tetap di inti.js.
   Dua papan, satu cara pakai: "kotak" dan "sungai" berbeda di data letak petak (gambar-3d/.../posisi.js, dihitung dari kamera maket), gambar, dan kamera.
   Dimuat juragan.js hanya saat papan maket dibuka. Kurangi gerakan dan mode ringan memakai papan datar, jadi di sini semua gerak selalu penuh. */
(function () {
  "use strict";
  var I = window.JuraganInti, ASAL = new URL("gambar-3d/", document.currentScript.src).href, simpanan = {};
  var WARNA = ["#C22B35", "#2A63C4", "#C06E0C", "#7E3FAE"], PITA = ["#3F9B4C", "#1FA3A3", "#E0568F", "#F2BE36"], PION = .74;
  var campur = function (a, c, t) { return a + (c - a) * t; }, keluar = function (t) { return 1 - Math.pow(1 - t, 3); }, halus = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var alamat = function (nama, n) { return ASAL + (nama === "kotak" && /^(papan|pion|bangunan)/.test(n) ? "kotak/" : "") + n + ".webp"; };
  function ambil(nama, n) {
    var u = alamat(nama, n); if (simpanan[u]) return Promise.resolve();
    return new Promise(function (r, x) { var i = new Image(); i.onload = function () { i.decode().then(function () { simpanan[u] = i; r(); }, x); }; i.onerror = x; i.src = u; });
  }
  var ulang = function (nama, n) { return ambil(nama, n).catch(function () { return ambil(nama, n); }); };
  // gambar pokok; sisanya menyusul dan permainan tetap jalan tanpanya
  function siap(nama) {
    return Promise.all(["papan", "dadu", "cangkir"].concat(nama === "kotak" ? ["pion0", "pion1", "pion2", "pion3"] : ["jembatan", "perahu0", "perahu1", "perahu2", "perahu3"]).map(function (n) { return ulang(nama, n); })).then(function () {
      ["bangunan0", "bangunan1", "bangunan2", "bangunan3", "pesut"].forEach(function (n) { ulang(nama, n).catch(function () {}); });
    });
  }

  /* o: kanvas, lapis (tombol petak), atas (daftar harga), panel, wadah (menerima kelas sisa ruang), lambat() */
  function buat(nama, o) {
    var D = window.JURAGAN3D[nama], KOTAK = nama === "kotak", NAIK = D.naik || .602, g = o.kanvas.getContext("2d", { alpha: false }), G = function (n) { return simpanan[alamat(nama, n)]; };
    var W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1), b = 1, atas = 0, bawah = 0, zAwal = 1, mati = false, jauh = true, kini = performance.now();
    var kam = { x: D.lebar / 2, y: D.tinggi / 2, z: 1 }, gerakan = [], butir = [], perahu = null, jalanP = -1, dadu = null, cangkir = null, pesut = null, tumbuh = null, tuju = [], papanNama = -1;
    var v = null, lapak = [], angka = [], pelaku = -1, tamat = false;

    /* ---------- waktu ---------- */
    // tab tersembunyi: bingkai berhenti, jadi gerak langsung selesai supaya giliran online tidak tertahan
    function gerak(ms, f) { return new Promise(function (r) { if (document.hidden) { f(1); r(); } else gerakan.push({ t0: performance.now(), ms: Math.max(1, ms), f: f, r: r }); }); }
    function tuntas() { if (!document.hidden) return; var a = gerakan; gerakan = []; a.forEach(function (m) { m.f(1); m.r(); }); }

    /* ---------- kamera ---------- */
    var tengahY = function () { return (atas + H - bawah) / 2; };
    function jepit(k) { // gambar selalu menutup layar
      var S = b * k.z, cy = tengahY(), x0 = W / 2 / S, x1 = D.lebar - x0, y0 = cy / S, y1 = D.tinggi - (H - cy) / S;
      return { x: x0 > x1 ? D.lebar / 2 : Math.min(x1, Math.max(x0, k.x)), y: y0 > y1 ? (y0 + y1) / 2 : Math.min(y1, Math.max(y0, k.y)), z: k.z };
    }
    var kx = function (x) { return W / 2 + (x - kam.x) * b * kam.z; }, ky = function (y) { return tengahY() + (y - kam.y) * b * kam.z; };
    function fokus(x, y, z, ms) { jauh = false; var a = { x: kam.x, y: kam.y, z: kam.z }, c = jepit({ x: x, y: y, z: z }); return gerak(ms, function (t) { t = halus(t); kam.x = campur(a.x, c.x, t); kam.y = campur(a.y, c.y, t); kam.z = a.z * Math.pow(c.z / a.z, t); }); }
    function tujuan() { // seluruh papan; papan sungai yang tidak muat mengikuti perahu atau petak pilihan
      if (KOTAK) return { x: D.tengah[0], y: (D.belakang + D.depan) / 2, z: 1 };
      var muat = (H - atas - bawah) / (b * zAwal) >= 500, y = muat || !perahu ? 372 : tuju.length ? tuju.reduce(function (a, t) { return a + D.petak[t].p[1]; }, 0) / tuju.length : perahu[Math.max(0, pelaku)].y; return { x: D.lebar / 2, y: y, z: zAwal };
    }
    function semua(ms) { var c = tujuan(), k = jepit(c), p = Math.abs(kam.z - k.z) + Math.abs(kam.x - k.x) + Math.abs(kam.y - k.y) < .5 ? Promise.resolve() : fokus(c.x, c.y, c.z, ms); jauh = true; return p; }
    var dekat = function (q) { return KOTAK ? { x: campur(q.x, D.tengah[0], .4), y: campur(q.y, D.tengah[1], .4) } : q; }; // papannya tetap memenuhi layar saat kamera mendekat
    function ukur() {
      if (!o.kanvas.clientWidth) return; W = o.kanvas.clientWidth; H = o.kanvas.clientHeight; o.kanvas.width = Math.round(W * dpr); o.kanvas.height = Math.round(H * dpr);
      var c = getComputedStyle(o.panel), sisa, tb = KOTAK ? D.depan - D.belakang : 460; atas = o.atas.getBoundingClientRect().bottom - o.kanvas.getBoundingClientRect().top + 4;
      bawah = matchMedia("(orientation:landscape) and (max-height:480px)").matches ? 4 : (parseFloat(c.minHeight) || 0) + (parseFloat(c.bottom) || 0) + 4;
      sisa = H - atas - bawah - tb * W / 388; sisa = bawah < 9 || H < 600 ? 0 : H >= 760 && (sisa >= 70 || !KOTAK) ? 70 : 24; // ruang di atas panel dipakai catatan kejadian: tiga baris, satu baris, atau pindah ke Menu
      o.wadah.classList.toggle("jm-lega", sisa === 70); o.wadah.classList.toggle("jm-sebaris", sisa === 24); bawah += sisa; b = Math.max(W / D.lebar, Math.min(W / 388, KOTAK ? (H - atas - bawah) / tb : 9));
      zAwal = KOTAK ? 1 : Math.max(.8, Math.min(1, (H - atas - bawah) / 500 / b)); kam = jepit(jauh && !gerakan.length ? tujuan() : kam);
    }

    /* ---------- letak bidak ---------- */
    function titik(t) { // t boleh pecahan, 0 sampai 24
      t = ((t % 24) + 24) % 24; var i = Math.floor(t), m = t - i, P = D.petak, A = P[i], Z = P[(i + 1) % 24];
      if (KOTAK) return { x: campur(A.kaki[0], Z.kaki[0], m), y: campur(A.kaki[1], Z.kaki[1], m) - Math.sin(Math.PI * m) * A.u * .4, u: A.u, dx: 0, dy: 1 }; // pion melompat petak demi petak
      var f = m * 8, j = Math.floor(f), a = A.jalan[j], c = j < 7 ? A.jalan[j + 1] : Z.jalan[0]; f -= j;
      return { x: campur(a[0], c[0], f), y: campur(a[1], c[1], f), u: campur(A.u, Z.u, m), dx: c[0] - a[0], dy: c[1] - a[1] };
    }
    var arah = function (q) { return (Math.round(Math.atan2(q.dy / .8, q.dx) / (Math.PI / 8)) + 16) % 16; };
    function sandar(p) { // yang singgah di petak yang sama berjajar
      var t = v.pemain[p].pos, urut = 0, q = titik(t), sisi = t < 12 ? 1 : -1, i; for (i = 0; i < p; i++) if (v.pemain[i].pos === t && i !== jalanP) urut++;
      if (KOTAK) { var tegak = t % 6 && Math.floor(t / 6) % 2, d = [0, .54, -.54, 1.08][urut] * q.u; return { x: q.x + (tegak ? 0 : d), y: q.y + (tegak ? d : 0), u: q.u, arah: 4 }; }
      return { x: q.x + sisi * [0, .95, .35, 1.3][urut] * q.u, y: q.y + [0, .1, .62, .7][urut] * q.u, u: q.u, arah: arah(q) };
    }
    function rapikan(ms) { var a = perahu.slice(), c = perahu.map(function (_, p) { return sandar(p); }); return gerak(ms, function (t) { t = halus(t); perahu = c.map(function (q, p) { return { x: campur(a[p].x, q.x, t), y: campur(a[p].y, q.y, t), u: q.u, arah: q.arah }; }); }); }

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
    function gambarAngka(t, S) { // kosong = harga buka lapak, terisi = jajan yang dibayar tamu
      var P = D.petak[t], l = lapak[t], n = angka[t], x = kx(P.koin[0]), y = ky(P.koin[1]), f = Math.max(14, 14 * kam.z * Math.min(1, b)), lw;
      g.font = "700 " + f.toFixed(1) + "px Oswald, sans-serif"; lw = Math.max(g.measureText(n).width + f * .3, f * 1.5);
      if (KOTAK) { if (l) { g.fillStyle = PITA[Math.floor(t / 6)]; kotakBulat(x - lw / 2, y - f * .6, lw, f * 1.2, f * .2); g.fill(); } g.fillStyle = "#2A140C"; }
      else { g.fillStyle = l ? WARNA[l.p] : "#F4E3BE"; kotakBulat(x - lw / 2, y - f * .62, lw, f * 1.24, f * .6); g.fill(); g.fillStyle = l ? "#FFF6E0" : "#4A2410"; }
      g.fillText(n, x, y + f * .06);
    }
    function gambarBidak(p, S) {
      var q = perahu[p], ay = Math.sin(kini / 620 + p * 1.7) * .035, w;
      if (KOTAK) { w = D.sel.pion; sel(G("pion" + p), 1, 0, w[0], w[1], kx(q.x), ky(q.y - (.56 * NAIK * PION + (p === pelaku && !tamat ? Math.abs(ay) * 2 : 0)) * q.u), 1.3 * PION * q.u * S); }
      else { w = D.sel.perahu; sel(G("perahu" + p), 4, q.arah, w[0], w[1], kx(q.x), ky(q.y - (.42 * .602 + ay) * q.u), 2.05 * q.u * S); }
    }
    function gambarBangunan(t, S) {
      var P = D.petak[t], w = D.sel.bangunan, l = lapak[t], f = 6, k = 1, im; if (tumbuh && tumbuh.t === t && tumbuh.f >= 0) { l = tumbuh.l; f = tumbuh.f; k = tumbuh.k; } if (!l) return;
      if (!(im = G("bangunan" + l.p))) { g.fillStyle = WARNA[l.p]; g.beginPath(); g.arc(kx(P.lahan[0]), ky(P.lahan[1]), P.ul * .5 * S, 0, 7); g.fill(); return; } // gambarnya belum sampai: pemiliknya tetap terlihat
      sel(im, 7, (l.t - 1) * 7 + f, w[0], w[1], kx(P.lahan[0]), ky(P.lahan[1] - .72 * NAIK * P.ul), 2 * P.ul * S * k, 0, l.g || angka[t] === 0 ? .5 : 1);
    }
    function sorot(t, S) {
      var K = D.petak[t], u = K.u * S, dn, d;
      if (KOTAK) {
        var datar = Math.floor(t / 6) % 2 < 1, lb = (t % 6 && datar ? .98 : 1.33) * u, tg = (t % 6 && !datar ? .98 : 1.33) * u * .885, x = kx(K.p[0]) - lb / 2, y = ky(K.p[1]) - tg / 2; dn = tuju.length ? (Math.sin(kini / 260) + 1) * 1.5 : 0;
        g.lineWidth = 4; g.strokeStyle = tuju.length ? "#5E1420" : "#FFF6E0"; kotakBulat(x - dn - 2, y - dn - 2, lb + dn * 2 + 4, tg + dn * 2 + 4, 6); g.stroke();
        g.strokeStyle = tuju.length ? "#FFE45C" : WARNA[pelaku]; kotakBulat(x - dn, y - dn, lb + dn * 2, tg + dn * 2, 5); g.stroke(); return;
      }
      d = kini / 900 % 1; g.lineWidth = 3; g.strokeStyle = "#FFE98A"; g.globalAlpha = 1 - d; g.beginPath(); g.ellipse(kx(K.p[0]), ky(K.p[1]), u * (.5 + d * .35), u * (.4 + d * .28), 0, 0, 7); g.stroke(); g.globalAlpha = .95; g.beginPath(); g.ellipse(kx(K.p[0]), ky(K.p[1]), u * .48, u * .38, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    var sebelum = 0, berat = 0, genap = false;
    function bingkai(w) {
      if (mati) return; requestAnimationFrame(bingkai); if (!perahu) return; kini = w;
      gerakan.slice().forEach(function (m) { var t = Math.min(1, Math.max(0, (w - m.t0) / m.ms)); m.f(t); if (t === 1) { gerakan.splice(gerakan.indexOf(m), 1); m.r(); } });
      var ramai = gerakan.length || butir.length || cangkir && cangkir.kocok || tarik; genap = !genap; if (!W || !ramai && genap) return; // diam: cukup separuh bingkai, hemat baterai
      if (ramai && sebelum && w - sebelum < 400) {
        berat = berat * .95 + (w - sebelum) * .05;
        if (berat > 26 && dpr > 1) { dpr = Math.max(1, dpr - .5); berat = 0; ukur(); } // HP lambat: ketajaman turun dulu, geraknya tetap
        else if (berat > 75) { o.lambat(); return; }
      }
      sebelum = ramai ? w : 0; lukis();
    }
    function lukis() {
      var S = b * kam.z, i, q, r, im = G("papan"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#2A140C"; g.fillRect(0, 0, W, H);
      g.drawImage(im, kx(0), ky(0), D.lebar * S, D.tinggi * S); o.lapis.style.transform = "translate(" + kx(0).toFixed(1) + "px," + ky(0).toFixed(1) + "px) scale(" + S.toFixed(4) + ")";
      if (!KOTAK) for (i = 0; i < 16; i++) { q = titik(i * 1.5 + .4); r = Math.sin(kini / 900 + i * 2.1); if (r > 0) { g.fillStyle = "rgba(225,250,250," + (r * .4).toFixed(2) + ")"; g.beginPath(); g.ellipse(kx(q.x + (i % 3 - .5) * 16 + Math.sin(kini / 1900 + i) * 5), ky(q.y + 9), 5 * S * r, .8 * S, 0, 0, 7); g.fill(); } } // kilau air
      (tuju.length ? tuju : KOTAK && !tamat && jalanP < 0 && pelaku >= 0 ? [v.pemain[pelaku].pos] : []).forEach(function (t) { sorot(t, S); });
      if (!KOTAK) for (i = 0; i < 24; i++) if (D.petak[i].lahan) gambarAngka(i, S);
      if (tumbuh) sinar(kx(D.petak[tumbuh.t].lahan[0]), ky(D.petak[tumbuh.t].lahan[1] - 18), Math.max(1, 95 * S * tumbuh.cahaya), Math.max(0, .75 * tumbuh.cahaya));
      var urut = []; // yang jauh digambar dulu
      D.petak.forEach(function (P, t) { if (P.lahan) urut.push([P.lahan[1], function () { gambarBangunan(t, S); }]); }); perahu.forEach(function (p, n) { urut.push([p.y, function () { gambarBidak(n, S); }]); });
      if (!KOTAK) urut.push([D.yJembatan + 4, function () { var j = D.jembatan; g.drawImage(G("jembatan"), kx(j[0]), ky(j[1]), j[2] * S, j[3] * S); }]);
      if (pesut) urut.push([pesut.y + 6, function () { sel(G("pesut"), 1, 0, 300, 330, kx(pesut.x), ky(pesut.y - pesut.h), 71 * S * pesut.k, pesut.r); }]);
      urut.sort(function (a, c) { return a[0] - c[0]; }).forEach(function (x) { x[1](); });
      if (KOTAK) for (i = 0; i < 24; i++) if (D.petak[i].lahan) gambarAngka(i, S);
      D.lampu.forEach(function (l, n) { sinar(kx(l[0]), ky(l[1]), 16 * S * Math.sqrt(l[2]), .3 + .1 * Math.sin(kini / 330 + n * 1.9) * Math.sin(kini / 710 + n)); });
      butir = butir.filter(function (k) { var t = (kini - k.t0) / k.ms; if (t < 0) return true; if (t >= 1) return false; k.f(t, S); return true; });
      if (papanNama >= 0 && !tuju.length) { // nama lengkap petak yang disinggahi
        var P = D.petak[papanNama], n = I.TEMPAT[papanNama].nama, lw, x; g.font = "600 17px Oswald, sans-serif"; lw = g.measureText(n).width + 22; x = Math.min(W - lw / 2 - 6, Math.max(lw / 2 + 6, kx(P.p[0]))); i = ky(P.p[1]) + P.u * S * .62 + 14;
        g.fillStyle = "#2A140C"; kotakBulat(x - lw / 2, i - 15, lw, 30, 10); g.fill(); g.fillStyle = "#FFE39A"; g.fillText(n, x, i + 1);
      }
      if (dadu) { q = tidur(); dadu.forEach(function (d, i) { sel(G("dadu"), 4, d.sel, 160, 160, d.diam ? q[i].x : d.x, d.diam ? q[i].y : d.y, 128 * d.k * (KOTAK ? .62 * Math.min(1, b) : .8)); }); }
      if (cangkir) { q = alasDadu(); sel(G("cangkir"), 1, 0, 240, 240, q.x + (cangkir.kocok ? Math.sin(kini / 28) * 7 : 0), q.y - 12 + cangkir.y - (cangkir.kocok ? Math.abs(Math.sin(kini / 45)) * 9 : 0), KOTAK ? 84 * b : 96, cangkir.r + (cangkir.kocok ? Math.sin(kini / 37) * .22 : 0)); }
    }
    function semburan(x, y, n) { // serbuk kayu saat bangunan mendarat, percikan saat pesut muncul
      for (var i = 0; i < n; i++) (function (a, j, w) { butir.push({ t0: performance.now(), ms: 650, f: function (t, S) { g.globalAlpha = 1 - t; g.fillStyle = w; g.beginPath(); g.arc(kx(x + Math.cos(a) * j * keluar(t)), ky(y + Math.sin(a) * j * .6 * keluar(t) - 14 * Math.sin(Math.PI * t)), (2.6 - 2 * t) * S, 0, 7); g.fill(); g.globalAlpha = 1; } }); })(Math.random() * 6.3, 16 + Math.random() * 30, ["#FFE39A", "#F4E7CC", "#D9A441", "#E9B98A"][i % 4]);
    }
    function ombak(x, y) { butir.push({ t0: kini, ms: 900, f: function (t, S) { g.strokeStyle = "rgba(230,250,250," + (.5 * (1 - t)).toFixed(2) + ")"; g.lineWidth = 1.5 * S; g.beginPath(); g.ellipse(kx(x), ky(y), (6 + 16 * t) * S, (3 + 9 * t) * S, 0, 0, 7); g.stroke(); } }); }

    /* ---------- dadu: di nampan papan kotak, atau di bawah papan sungai ---------- */
    var alasDadu = function () { return KOTAK ? { x: kx(D.nampan[0]), y: ky(D.nampan[1]) } : { x: W / 2, y: H - bawah - 46 }; };
    var tidur = function () { var c = alasDadu(), j = KOTAK ? 15 * b * kam.z : 40; return [{ x: c.x - j, y: c.y - 5 }, { x: c.x + j, y: c.y + 6 }]; };
    var letak = function (d) { return d.map(function (n) { return { sel: n - 1, k: 1, diam: true }; }); };
    function lempar(d, w) { // melambung ke atas papan, jatuh, lalu memantul ke tempatnya
      var c = cangkir, asal = alasDadu(); if (c) c.kocok = false; else asal = { x: W + 40, y: H * .6 }; dadu = letak(d); dadu.forEach(function (q) { q.diam = false; q.x = asal.x; q.y = asal.y; });
      return gerak(1250 * w, function (t) {
        var ke = tidur(); if (c) { c.r = Math.sin(Math.min(1, t * 4) * Math.PI / 2) * 1.1; c.y = t > .3 ? (t - .3) * 420 : 0; if (t > .7) cangkir = null; }
        dadu.forEach(function (q, i) {
          var u = Math.min(1, Math.max(0, t * 1.12 - i * .1)), a = Math.min(1, u / .62), l = u > .62 ? (u - .62) / .38 : 0, px = W * (.62 + i * .14), py = H * .5;
          if (a < 1) { q.x = campur(asal.x, px, a); q.y = campur(asal.y - 40, py, a) - Math.sin(Math.PI * a) * H * .22; q.k = 1 + Math.sin(Math.PI * a) * .75; }
          else { q.x = campur(px, ke[i].x, keluar(l)); q.y = campur(py, ke[i].y, l) - Math.abs(Math.sin(l * Math.PI * 2)) * 46 * (1 - l); q.k = 1; }
          q.sel = u < .97 ? 6 + Math.floor(t * 30 * w + i * 4) % 10 : d[i] - 1; q.diam = t === 1;
        });
      });
    }

    /* ---------- kejadian ---------- */
    function jalan(p, dari, n, w, ketuk) {
      var a = dekat(titik(dari)), awal = perahu[p], w0 = 0, dekati = w > .35, langkah = 0; jalanP = p; tuju = []; dadu = null; papanNama = -1; // giliran lawan yang dipercepat: kamera diam
      return (dekati ? fokus(a.x, a.y, 1.7, 600 * w) : Promise.resolve()).then(function () {
        return gerak((n > 6 ? 290 : 350) * n * w + 150, function (t) {
          var e = KOTAK ? t : t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, q = titik(dari + n * e), m = Math.min(1, t * 5), k; if (!KOTAK && kini - w0 > 70) { ombak(q.x, q.y); w0 = kini; }
          while (langkah < n && e * n >= langkah + .85) ketuk(langkah++);
          perahu[p] = { x: campur(awal.x, q.x, m), y: campur(awal.y, q.y, m), u: q.u, arah: arah(q) }; if (dekati) { k = dekat(q); k = jepit({ x: k.x, y: k.y, z: kam.z }); kam.x = campur(kam.x, k.x, .25); kam.y = campur(kam.y, k.y, .25); }
        });
      }).then(function () { jalanP = -1; papanNama = (dari + n) % 24; return rapikan(260 * w); });
    }
    function bangun(t, l, w) { // kamera mendekat, lalu bangunan tumbuh sepotong demi sepotong
      var P = D.petak[t], x = P.lahan[0], y = P.lahan[1]; l = { p: l.p, t: l.t, g: false }; tumbuh = { t: t, l: l, f: -1, k: 1, cahaya: 0 };
      return (w > .35 ? fokus(KOTAK ? campur(x, D.tengah[0], .25) : x + (t < 12 ? 14 : -14), y - 6, 2.2, 800 * w) : Promise.resolve()).then(function () {
        return gerak(1150 * w, function (q) { tumbuh.f = Math.min(6, Math.floor(q * 7)); tumbuh.cahaya = Math.sin(Math.PI * Math.min(1, q * .75)); });
      }).then(function () { semburan(x, y, 26); lapak[t] = l; return gerak(520 * w, function (q) { tumbuh.k = 1 + Math.sin(q * Math.PI * 3) * .09 * (1 - q); tumbuh.cahaya = .7 * (1 - q); }); }).then(function () { tumbuh = null; });
    }
    function lompatPesut(p, w) {
      var q = perahu[p], sisi = q.x > D.lebar / 2 ? -1 : 1, x = KOTAK ? D.sungai[0] : q.x + sisi * 42, y = KOTAK ? D.sungai[1] : q.y + 10; papanNama = -1;
      return (w > .35 ? fokus(KOTAK ? x : q.x + sisi * 20, KOTAK ? y - 25 : q.y, 2.2, 600 * w) : Promise.resolve()).then(function () {
        pesut = { x: x, y: y, h: 0, k: 0, r: 0 }; semburan(x, y, 20); return gerak(1000, function (t) { pesut.h = 10 + Math.sin(Math.PI * Math.min(1, t * 1.15)) * 46; pesut.k = Math.min(1, t * 4); pesut.r = sisi * Math.sin(t * Math.PI * 2) * .22; });
      }).then(function () { semburan(x, y, 20); });
    }
    function segar(vBaru, p, usai) {
      v = vBaru; pelaku = p; tamat = usai; lapak = v.lapak.map(function (l) { return l && { p: l.p, t: l.t, g: l.g }; }); angka = I.TEMPAT.map(function (x, t) { return x.jenis !== "usaha" ? null : v.lapak[t] ? I.jajan(v, t) : I.harga(t, 1); });
      if (!perahu) { perahu = []; v.pemain.forEach(function (_, i) { perahu.push(sandar(i)); }); kam = jepit(tujuan()); }
      else if (jalanP < 0 && perahu.some(function (q, i) { var c = sandar(i); return Math.abs(c.x - q.x) + Math.abs(c.y - q.y) > 1; })) rapikan(260);
    }
    function giliran(s, manusia) { // keputusan berikutnya: lempar = lihat seluruh papan, pilih = petak tujuan disorot juragan.js
      if (s.fase === "lempar" || s.tamat) { dadu = null; pesut = null; tuju = []; papanNama = -1; cangkir = manusia && !s.tamat ? { r: 0, y: 0 } : null; semua(450); }
      else if (s.fase === "pilih") { cangkir = null; dadu = KOTAK ? letak(s.dadu) : null; semua(400); }
    }

    /* ---------- geser: hanya papan sungai, yang bisa lebih tinggi dari layar ---------- */
    var tarik = null, batalKetuk = false;
    if (!KOTAK) {
      o.papan.onpointerdown = function (e) { batalKetuk = false; if (e.target === o.kanvas || o.lapis.contains(e.target)) tarik = { x: e.clientX, y: e.clientY, kx: kam.x, ky: kam.y }; };
      o.papan.onpointermove = function (e) { if (!tarik || gerakan.length) return; var dx = e.clientX - tarik.x, dy = e.clientY - tarik.y; if (!batalKetuk && Math.hypot(dx, dy) < 8) return; batalKetuk = true; kam = jepit({ x: tarik.kx - dx / b / kam.z, y: tarik.ky - dy / b / kam.z, z: kam.z }); };
      o.papan.onpointerup = o.papan.onpointercancel = o.papan.onpointerleave = function () { tarik = null; };
      o.papan.addEventListener("click", function (e) { if (batalKetuk) { batalKetuk = false; e.stopPropagation(); } }, true);
    }

    D.petak.forEach(function (P, t) { var s = o.lapis.children[t].style; s.left = P.p[0] + "px"; s.top = P.p[1] + "px"; });
    var awas = new ResizeObserver(ukur); awas.observe(o.kanvas);
    // panel yang tinggi mendorong catatan kejadian ke atas
    var tinggi = new ResizeObserver(function () { o.wadah.style.setProperty("--tp", o.panel.offsetHeight + "px"); }); tinggi.observe(o.panel); document.addEventListener("visibilitychange", tuntas); ukur(); requestAnimationFrame(bingkai);
    return {
      segar: segar, giliran: giliran, dadu: lempar, jalan: jalan, bangun: bangun, pesut: lompatPesut,
      tuju: function (a) { tuju = a; if (a.length && !KOTAK) semua(400); },
      kocok: function (ya) { if (cangkir) cangkir.kocok = ya; },
      percik: function (t, n) { var P = D.petak[t], q = P.lahan || P.p; semburan(q[0], q[1], n); },
      titik: function (t) { var P = D.petak[t], q = P.lahan || P.p; return [kx(q[0]) / W * 400, ky(q[1]) / H * 400]; }, // dalam satuan papan datar (400 x 400)
      tutup: function () { mati = true; gerakan = []; awas.disconnect(); tinggi.disconnect(); document.removeEventListener("visibilitychange", tuntas); }
    };
  }
  window.JuraganMaket = { siap: siap, buat: buat };
})();
