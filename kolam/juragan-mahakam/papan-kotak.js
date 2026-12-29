/* Juragan Mahakam: papan kotak keliling selebar layar. Dipakai Klasik "Seluruh papan" (40 petak) dan Cepat papan Kotak (24 petak).
   Tiap petak bergambar tempatnya (tempat.js). Petak yang sudah dibeli punya rumah berwarna pemiliknya di tepi dalam papan.
   Memakai alat gambar dari gambar-klasik.js, jadi dimuat sesudahnya. Tampilan saja: tidak ada aturan di berkas ini.
   JuraganPapanKotak.klasik(v, o) = SVG papan Klasik. Untuk Cepat isinya sama dengan papan2d.js: ukur, gambar, bidak, kotak, sisi, tengah, jalan, tempatBidak. */
(function (g) {
  "use strict";
  // satu berkas tidak sampai (sinyal buruk): papan ini tidak dipasang, juragan.js memakai papan Sungai
  if (!g.JuraganGambarKlasik || !g.JuraganKlasik || !g.JuraganInti || !g.JuraganTempat) return;
  var A = g.JuraganGambarKlasik.alat, GK = g.JuraganGambarKlasik, K = g.JuraganKlasik, I = g.JuraganInti, TP = g.JuraganTempat, P = GK.P, f = A.f, kot = A.kot, INK = "#2B1A12", KRIM = "#FFF6E0";
  var OSW = ' font-family="Oswald, sans-serif"', ISI = ' font-family="Atkinson Hyperlegible Next, sans-serif"', GELAP = { 0: 1, 4: 1, 7: 1 }, R = 5, TEBAL = 9, PITA = 9;
  function aman(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }

  /* ---------- ukuran: n petak per sisi tanpa sudut, W lebar, s lebar sudut, d dalam petak atas dan bawah, t tinggi petak samping ---------- */
  function ukuran(n, W, s, d, t) {
    var u = (W - 2 * s) / n, H = 2 * d + n * t, L = n + 1;
    return { n: n, W: W, H: H, s: s, d: d, iw: W - 2 * s, ih: n * t, letak: function (i) {
      var k = i % L, r = Math.floor(i / L);
      if (r === 0) return k ? { x: W - s - k * u, y: H - d, w: u, h: d, sisi: 0 } : { x: W - s, y: H - d, w: s, h: d, sisi: 0, sudut: true };
      if (r === 1) return k ? { x: 0, y: H - d - k * t, w: s, h: t, sisi: 1 } : { x: 0, y: H - d, w: s, h: d, sisi: 1, sudut: true };
      if (r === 2) return k ? { x: s + (k - 1) * u, y: 0, w: u, h: d, sisi: 2 } : { x: 0, y: 0, w: s, h: d, sisi: 2, sudut: true };
      return k ? { x: W - s, y: d + (k - 1) * t, w: s, h: t, sisi: 3 } : { x: W - s, y: 0, w: s, h: d, sisi: 3, sudut: true };
    } };
  }
  // pita warna kawasan di tepi dalam petak
  function pita(a) { return a.sisi === 0 ? [a.x, a.y, a.w, PITA] : a.sisi === 2 ? [a.x, a.y + a.h - PITA, a.w, PITA] : a.sisi === 1 ? [a.x + a.w - PITA, a.y, PITA, a.h] : [a.x, a.y, PITA, a.h]; }
  // bidang petak di luar pitanya
  function bidang(a) { return a.sisi === 0 ? [a.x, a.y + PITA, a.w, a.h - PITA] : a.sisi === 2 ? [a.x, a.y, a.w, a.h - PITA] : a.sisi === 1 ? [a.x, a.y, a.w - PITA, a.h] : [a.x + PITA, a.y, a.w - PITA, a.h]; }
  function tulis(x, y, s, isi, c, muat, lain) { return A.teks(x, y, s, isi, c, OSW + (muat ? ' data-muat="' + f(muat) + '"' : "") + (lain || "")); }
  function angkaTuju(x, y, n) { return '<circle cx="' + f(x) + '" cy="' + f(y + 1.5) + '" r="14.5" fill="' + INK + '"/><circle cx="' + f(x) + '" cy="' + f(y) + '" r="14" fill="#FFE845" stroke="' + INK + '" stroke-width="2"/>' + tulis(x, y + 6.8, 19, n, INK); }
  function redup(a, k) { return kot(a.x, a.y, a.w, a.h, INK, ' opacity="' + k + '" pointer-events="none"'); }
  function bungkus(G, isi, id) {
    var W = G.W + 2 * R, H = G.H + 2 * R + TEBAL;
    return '<svg class="jk-svg jk-kotak" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f(W) + " " + f(H) + '" width="100%" aria-hidden="true"><rect y="' + TEBAL + '" width="' + f(W) + '" height="' + f(H - TEBAL) + '" rx="8" fill="#4E1019"/><rect width="' + f(W) + '" height="' + f(H - TEBAL) + '" rx="8" fill="#8E2331"/><rect x="2" y="2" width="' + f(W - 4) + '" height="' + f(H - TEBAL - 4) + '" rx="6" fill="none" stroke="#F2B544" stroke-width="1.300"/><g transform="translate(' + R + " " + R + ')">' + isi + "</g>" + A.sore(id, W, H) + "</svg>";
  }
  function pemandangan(G, vb) { return '<svg x="' + f(G.s) + '" y="' + f(G.d) + '" width="' + f(G.iw) + '" height="' + f(G.ih) + '" viewBox="' + vb + '" preserveAspectRatio="xMidYMid slice">' + A.tengahJadi(null) + "</svg>" + kot(G.s, G.d, G.iw, G.ih, "none", A.GA.gb); }

  /* ---------- rumah pemilik ---------- */
  // t: 0 rumah, 1 rumah + gerobak, 2 kedai, 3 kedai besar. x = tengah, y = kaki, w = lebar
  function bangunan(S, x, y, p, t, w) {
    if (t > 1) return A.kecil(S, x, y, w / 36, function () { return A.lapak(S, x, y, p, t, 34); });
    return A.kecil(S, x, y, w / 32, function () {
      var h = A.rumah(S, x - 13, y, 26, 9, 19, 11, "#FFF0CF", P[p]) + S.muka(x - 13, y, 19, '<path d="M9 19V7h8v12z" fill="#8A4A1E"' + A.GA.gk + '/><path d="M2 8h5v6H2zM19 8h5v6h-5z" fill="#7CC4C0"' + A.GA.gk + "/>");
      h += '<circle cx="' + f(x - 3) + '" cy="' + f(y - 26) + '" r="5.6" fill="' + KRIM + '"' + A.GA.gk + "/>" + A.ikon(GK.LAMBANG[p], x - 3, y - 26, 8.6, INK);
      return h + (t ? A.kecil(S, x + 9, y + 4, .56, function () { return A.lapak(S, x + 9, y + 4, p, 1, 32); }) : "");
    });
  }
  // rumah berdiri di tepi dalam petaknya, menghadap ke tengah papan
  function taruhRumah(S, a, t, p, tk, w, gadai, baru) {
    var x = a.sisi === 1 ? a.x + a.w + w * .3 : a.sisi === 3 ? a.x - w * .22 : a.x + a.w / 2, y = a.sisi === 0 ? a.y + PITA - 1 : a.sisi === 2 ? a.y + a.h + w * .98 : a.y + a.h / 2 + w * .45;
    S.taruh(y, '<g class="jd-benda' + (baru ? " jd-berdiri" : "") + '" data-t="' + t + '"' + (gadai ? ' opacity=".5"' : "") + ">" + bangunan(S, x, y, p, tk, w) + "</g>");
  }

  /* ---------- kartu di tengah papan ---------- */
  function kepalaKartu(w, k) { return '<path d="M1.200 34V11a10 10 0 0 1 10-9.800H' + f(w - 11) + 'a10 10 0 0 1 9.800 9.800V34z" fill="' + k.warna + '" stroke="' + INK + '" stroke-width="2"/>'; }
  function alasKartu(w, h) { return '<rect x="3" y="4" width="' + f(w) + '" height="' + h + '" rx="10" fill="' + INK + '" opacity=".4"/><rect width="' + f(w) + '" height="' + h + '" rx="10" fill="' + KRIM + '" stroke="' + INK + '" stroke-width="2.4"/>'; }
  // petak yang bisa dituju: gambarnya besar, lalu keterangannya
  function kartuPetak(G, w, k) {
    var h = 48 + k.baris.length * 20 + 48, x = G.W / 2 - w / 2, y = G.d + G.ih / 2 - h / 2;
    return '<g class="jk-ket-petak" transform="translate(' + f(x) + " " + f(y) + ')">' + alasKartu(w, h) + kepalaKartu(w, k) + '<text x="12" y="25" font-size="19" font-weight="600" fill="' + (k.gelap ? KRIM : INK) + '"' + OSW + ' data-muat="' + f(w - 54) + '">' + k.nama + "</text>" + (k.langkah ? angkaTuju(w - 21, 18, k.langkah) : "") +
      TP.gambar(k.nama, 1.2, 35, w - 2.4, 52) + '<path d="M1 87h' + f(w - 2) + '" stroke="' + INK + '" stroke-width="1.6"/>' +
      k.baris.map(function (b, i) { var yb = 107 + i * 20; return '<text x="12" y="' + yb + '" font-size="15" fill="' + INK + '"' + ISI + ">" + b[0] + '</text><text x="' + f(w - 12) + '" y="' + yb + '" text-anchor="end" font-size="15" font-weight="700" fill="' + INK + '"' + ISI + ">" + aman(b[1]) + "</text>"; }).join("") + "</g>";
  }
  // baru dibeli atau naik: rumah besar melompat berdiri di depan tempatnya
  function kartuBaru(G, k) {
    var w = 196, h = 190, x = G.W / 2 - w / 2, y = G.d + G.ih / 2 - h / 2, S = A.Adegan();
    S.taruh(146, '<g class="jd-benda jd-berdiri">' + bangunan(S, 92, 146, k.p, k.t, 84) + "</g>");
    return '<g class="jk-baru"><g transform="translate(' + f(x) + " " + f(y) + ')">' + alasKartu(w, h) + TP.gambar(k.nama, 1.2, 35, w - 2.4, 118) + '<path d="M1.2 132h' + f(w - 2.4) + 'v21H1.2z" fill="#7DBE62"/>' + kepalaKartu(w, k) + tulis(w / 2, 25, 19, k.nama, k.gelap ? KRIM : INK, w - 20) + S.jadi() +
      '<g transform="translate(160 150) scale(1.15)">' + A.tepiTokoh(k.p, KRIM, 5) + A.tokoh(k.p) + "</g>" + '<path d="M1.200 153h' + f(w - 2.4) + "v26a10 10 0 0 1-10 9.800H11.200a10 10 0 0 1-10-9.800z" + '" fill="' + P[k.p] + '" stroke="' + INK + '" stroke-width="2"/>' + tulis(w / 2, 177, 18, (k.kata || ["Rumah baru", "Gerobak buka", "Jadi kedai", "Kedai besar"][k.t]) + ", " + aman(k.siapa), "#FFF", w - 20) + "</g></g>";
  }

  /* ---------- Klasik, 40 petak ---------- */
  // o = { W, tuju: { petak: langkah }, fokus, baru: petak yang baru dibeli, nama: function (p) }
  function ukuranKlasik(W) { var V = Math.min(W, 430); return ukuran(9, V - 2 * R, V < 350 ? 44 : 50, 62, 31); }
  function klasik(v, o) {
    var G = ukuranKlasik(o.W), S = A.Adegan(), bidak = A.Adegan(), d = "", atas = "", tuju = o.tuju || {}, daftar = Object.keys(tuju), per = A.perPetak(v), w = Math.min(30, (G.W - 2 * G.s) / 9 - 1), lihat, q, m, nama = o.nama || String;
    K.PETAK.forEach(function (p, i) {
      var a = G.letak(i), c = GK.warnaPetak(p), b = a.sudut ? [a.x, a.y, a.w, a.h] : bidang(a), s = pita(a), m = v.milik[i];
      d += TP.gambar(p.nama, b[0], b[1], b[2], b[3]);
      if (!a.sudut) d += kot(s[0], s[1], s[2], s[3], c, A.GA.gk);
      d += kot(a.x, a.y, a.w, a.h, "none", A.GA.g);
      if (m) { d += '<rect x="' + f(b[0] + 2.2) + '" y="' + f(b[1] + 2.2) + '" width="' + f(b[2] - 4.4) + '" height="' + f(b[3] - 4.4) + '" fill="none" stroke="' + P[m.p] + '" stroke-width="3.4"' + (m.g ? ' stroke-dasharray="5 4"' : "") + "/>"; taruhRumah(S, a, i, m.p, m.t || 0, w, m.g, o.baru === i); }
      if (daftar.length && !tuju[i]) atas += redup(a, .34);
    });
    daftar.forEach(function (i) {
      var a = G.letak(+i), n = v.milik[i] ? w * .95 : 0, x = a.sisi === 1 ? a.x + a.w + n : a.sisi === 3 ? a.x - n : a.x + a.w / 2, y = a.sisi === 0 ? a.y - n : a.sisi === 2 ? a.y + a.h + n : a.y + a.h / 2;
      atas += A.sorot(a.x + 1.5, a.y + 1.5, a.w - 3, a.h - 3, 3.4) + angkaTuju(x, y, tuju[i]);
    });
    Object.keys(per).forEach(function (t) {
      var a = G.letak(+t), n = per[t].length;
      per[t].forEach(function (p, j) {
        var e = (j - (n - 1) / 2) * 17, tegak = a.sisi % 2 && !a.sudut, x = a.x + a.w / 2 + (tegak ? (a.sisi === 1 ? -4 : 4) + e * .8 : e), y = a.y + a.h / 2 + (tegak ? 13 : 16), aktif = p === o.fokus;
        bidak.taruh(y + (aktif ? .2 : 0), (aktif ? '<ellipse cx="' + f(x) + '" cy="' + f(y + 1) + '" rx="17" ry="8" fill="#FFE845" opacity=".85" stroke="' + INK + '"/>' : "") + A.pion(bidak, x, y, p, aktif ? 1.02 : .82, aktif ? "#FFE845" : KRIM));
      });
    });
    lihat = daftar.filter(function (i) { return K.DIMILIKI(+i) && !v.milik[i]; })[0] || daftar[0];
    if (o.baru != null && v.milik[o.baru]) { q = K.PETAK[o.baru]; m = v.milik[o.baru]; atas += kartuBaru(G, { nama: q.nama, warna: GK.warnaPetak(q), gelap: q.jenis === "lapak" && GELAP[q.k], p: m.p, t: m.t || 0, siapa: nama(m.p) }); }
    else if (lihat != null) {
      q = K.PETAK[lihat]; m = v.milik[lihat];
      atas += kartuPetak(G, 190, { nama: q.nama, warna: GK.warnaPetak(q), gelap: q.jenis === "lapak" && GELAP[q.k], langkah: tuju[lihat], baris: K.DIMILIKI(+lihat) ? [["Kawasan", q.jenis === "lapak" ? K.KELOMPOK[q.k] : q.jenis === "dermaga" ? "Dermaga" : "Usaha"], ["Pemilik", m ? nama(m.p) : "Belum ada"], ["Harga", q.harga + " keping"]] : [] });
    }
    return bungkus(G, pemandangan(G, "67 81 216 178") + d + S.jadi() + atas + bidak.jadi(), "jk-sore-b");
  }
  // kotak ketuk tiap petak Klasik, dalam persen gambar: kiri, atas, lebar, tinggi
  function kotakKlasik(W, t) { var G = ukuranKlasik(W); return persen(G, G.letak(t)); }
  function persen(G, a) { var W = G.W + 2 * R, H = G.H + 2 * R + TEBAL; return [(a.x + R) / W * 100, (a.y + R) / H * 100, a.w / W * 100, a.h / H * 100]; }

  /* ---------- Cepat, 24 petak: satuan luar 400 selebar papan, sama dengan papan2d.js ---------- */
  var PENDEK = { "Dermaga Hulu": "Hulu", "Dermaga Tenggarong": "Teng- garong", "Dermaga Kota": "Kota", "Dermaga Seberang": "Seberang", "Dermaga Pasar": "Pasar", "Dermaga Palaran": "Palaran", "Dermaga Anggana": "Anggana", "Dermaga Muara": "Muara", "Kabar Sungai": "Kabar" };
  // layar sempit: petak atas dan bawah cukup satu kata, supaya hurufnya tidak terjepit
  var SEMPIT = { "Kebun Teh": "Kebun", "Danau Semayang": "Danau", "Dermaga Tenggarong": "Tengga", "Pulau Kumala": "Kumala", "Pasar Pagi": "Pagi", "Pasar Malam": "Malam", "Kampung Ketupat": "Ketupat" };
  var KW = ["#4FA64A", "#D8393F", "#F08A2E", "#2E7FBF"], BARANG = ["teh", "kain", "gula", "ikan"], V = 393, G = null;
  function ukur(lebar) { V = Math.max(260, Math.min(430, lebar || 393)); G = V < 350 ? ukuran(5, V - 2 * R, 62, 72, 58) : ukuran(5, V - 2 * R, 66, 84, 61); }
  function skala() { return 400 / V; }
  function tinggi() { return (G.H + 2 * R + TEBAL) * skala(); }
  function ke400(x, y) { return [(x + R) * skala(), (y + R) * skala()]; }
  function kotak(t) { return persen(G, G.letak(t)); }
  function sisi(t) { return G.letak(t).sisi; }
  function tengah(t) { var a = G.letak(t); return ke400(a.x + a.w / 2, a.y + a.h / 2); }
  // kaki bidak: di tepi dalam papan, di depan petaknya
  function kaki(t) {
    var a = G.letak(t), kiri = t === 6 || t === 12;
    if (a.sudut) return [kiri ? a.x + a.w + 18 : a.x - 18, t < 12 ? a.y - 8 : a.y + a.h + 30, kiri ? 1 : -1, 0];
    return a.sisi === 0 ? [a.x + a.w / 2 + 9, a.y - 6, 1, 0] : a.sisi === 2 ? [a.x + a.w / 2 + 9, a.y + a.h + 32, 1, 0] : a.sisi === 1 ? [a.x + a.w + 26, a.y + a.h - 4, 0, 1] : [a.x - 24, a.y + a.h - 4, 0, 1];
  }
  function jalan(t) { var k = kaki(t); return ke400(k[0], k[1]); }
  function tempatBidak(pos, p) {
    var t = pos[p], k = kaki(t), satu = [], i, n, e, x, y;
    for (i = 0; i < pos.length; i++) if (pos[i] === t) satu.push(i);
    n = satu.length; i = satu.indexOf(p); e = i - (n - 1) / 2; x = k[2] ? (n - 1) * 11 : 0; y = k[3] ? (n - 1) * 8.5 : 0;
    // barisnya digeser bersama supaya tidak keluar dari bidang tengah
    x = Math.max(G.s + 14 + x, Math.min(G.W - G.s - 14 - x, k[0])) + k[2] * e * 22; y = Math.max(G.d + 30 + y, Math.min(G.H - G.d - 4 - y, k[1])) + k[3] * e * 17;
    return ke400(x, y);
  }
  function bidak(_, p) { return '<svg viewBox="-22 -38 44 48" aria-hidden="true"><ellipse cx="5" cy="3.500" rx="13" ry="4.500" fill="#1A0E08" opacity=".32"/><ellipse cx="0" cy="3.500" rx="12" ry="5.400" fill="' + A.campur(P[p], INK, .45) + '" stroke="' + INK + '" stroke-width="1.8"/><ellipse cx="0" cy="1" rx="12" ry="5.400" fill="' + P[p] + '" stroke="' + INK + '" stroke-width="1.8"/><g transform="translate(0 -1)">' + A.tepiTokoh(p, KRIM, 5.5) + A.tokoh(p) + "</g></svg>"; }
  // o = { tuju: { petak: langkah }, baru: petak yang baru dibangun, nama: function (p) }
  function gambar(_, v, o) {
    var S = A.Adegan(), d = "", atas = "", tuju = o.tuju || {}, daftar = Object.keys(tuju), nama = o.nama || String, lihat, T, l;
    I.TEMPAT.forEach(function (T, i) {
      var a = G.letak(i), b = bidang(a), s = pita(a), l = v.lapak[i], c = KW[T.kawasan], usaha = T.jenis === "usaha", br = ((V < 350 && !(a.sisi % 2) && !a.sudut && SEMPIT[T.nama]) || PENDEK[T.nama] || T.nama).split(" "), hn = br.length * 15 + 3, cx = b[0] + b[2] / 2, yn = b[1] + b[3] - hn, n, lp;
      n = usaha ? String(l ? I.jajan(v, i) : I.harga(i, 1)) : ""; lp = Math.min(n.length * 8 + 8, b[2] - 3);
      d += TP.gambar(T.nama, b[0], b[1], b[2], b[3] - hn, usaha && a.sisi % 2 ? lp : 0) + kot(b[0], yn, b[2], hn, l ? P[l.p] : KRIM, A.GA.gk) + kot(s[0], s[1], s[2], s[3], c, A.GA.gk);
      br.forEach(function (w, j) { d += tulis(cx, yn + 13.5 + j * 15, 14, w, l ? "#FFF" : INK, b[2] - 8); });
      // harga buka lapak, atau yang dibayar tamu kalau sudah ada pemiliknya
      if (usaha) {
        d += '<rect x="' + f(b[0] + b[2] - lp - 1.5) + '" y="' + f(b[1] + 1.5) + '" width="' + lp + '" height="17" rx="4" fill="' + (l ? P[l.p] : KRIM) + '" stroke="' + INK + '" stroke-width="1.200"/>' + tulis(b[0] + b[2] - lp / 2 - 1.5, b[1] + 15, 14, n, l ? "#FFF" : "#8E2331", lp - 5, ' class="jd-harga" data-t="' + i + '"');
      } else if (T.jenis === "dermaga") d += '<circle cx="' + f(b[0] + 12) + '" cy="' + f(b[1] + 12) + '" r="10" fill="' + KRIM + '" stroke="' + INK + '" stroke-width="1.200"/>' + A.ikon(BARANG[I.KAWASAN[T.kawasan].hasil], b[0] + 12, b[1] + 12, 14, "#8E2331");
      d += kot(a.x, a.y, a.w, a.h, "none", A.GA.g);
      if (l) taruhRumah(S, a, i, l.p, l.t, a.sisi % 2 ? 33 : 35, l.g, false);
      if (daftar.length && !tuju[i]) atas += redup(a, .3);
    });
    daftar.forEach(function (i) { var a = G.letak(+i); atas += A.sorot(a.x + 1.5, a.y + 1.5, a.w - 3, a.h - 3, 3.6); });
    lihat = daftar.filter(function (t) { return I.TEMPAT[t].jenis === "usaha" && !v.lapak[t]; })[0] || daftar[0];
    if (o.baru != null && v.lapak[o.baru]) { T = I.TEMPAT[o.baru]; l = v.lapak[o.baru]; atas += kartuBaru(G, { nama: T.nama, warna: KW[T.kawasan], gelap: T.kawasan !== 2, p: l.p, t: l.t, kata: l.t === 1 && "Rumah baru", siapa: nama(l.p) }); }
    // layar sempit: tanpa kartu petak, bidak di tepi akan menutupinya. Nama ada di petak, akibatnya di tombol pilihan
    else if (lihat != null && V >= 350) {
      T = I.TEMPAT[lihat]; l = v.lapak[lihat];
      atas += kartuPetak(G, 150, { nama: T.nama, warna: KW[T.kawasan], gelap: T.kawasan !== 2, langkah: tuju[lihat], baris: T.jenis === "usaha" ? [["Pemilik", l ? nama(l.p) : "Belum ada"], l ? ["Bayar", String(I.jajan(v, +lihat))] : ["Buka lapak", String(I.harga(+lihat, 1))]] : T.jenis === "dermaga" ? [["Dijual", I.MUATAN[I.KAWASAN[T.kawasan].hasil]], ["Harga", String(I.CONFIG.beli)]] : [["Isinya", "1 kabar"], ["Harga", "Gratis"]] });
    }
    return bungkus(G, pemandangan(G, "76 80 " + f(176 * G.iw / G.ih) + " 176") + d + S.jadi() + atas, "jk-sore-c");
  }
  ukur(393);
  g.JuraganPapanKotak = { bangunan: bangunan, klasik: klasik, kotakKlasik: kotakKlasik, ukur: ukur, tinggi: tinggi, gambar: gambar, bidak: bidak, kotak: kotak, sisi: sisi, tengah: tengah, jalan: jalan, tempatBidak: tempatBidak };
})(window);
