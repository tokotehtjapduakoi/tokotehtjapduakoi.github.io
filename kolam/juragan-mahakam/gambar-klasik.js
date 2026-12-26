/* Juragan Mahakam KLASIK: gambar papan 40 petak, gaya "Maket yang digambar". Versi Cepat tidak memakai berkas ini.
   Butuh gambar.js (simbol #jm-... dan JuraganGambar.dadu) dan inti-klasik.js (JuraganKlasik.PETAK).
   Satu proyeksi miring: lantai tegak lurus, tinggi z digambar ke atas agak ke kiri. Adegan mengurutkan benda dari belakang ke depan.
   Dua tampilan: seluruh(v, o) = 40 petak tanpa tulisan; dekat(v, o) = beberapa petak besar bernama di sekitar bidak + peta kecil.
   v = { milik[40], pemain[{ pos, keluar }] }. Isi gambar selalu dari kode, tidak pernah dari simpanan atau pemain.
   Uji: python _uji/uji_juragan_klasik_layar.py */
(function (g) {
  "use strict";
  var K = g.JuraganKlasik, A = g.JuraganGambar, INK = "#2B1A12", KRIM = "#FFF6E0";
  // HX: condong tinggi. SX, SY: arah bayangan sore per satuan tinggi.
  var HX = -.14, SX = .95, SY = -.3;
  var P = ["#C1272D", "#1F55A8", "#B06A10", "#6B3FA0"], LAMBANG = ["daun", "teko", "cangkir", "lampion"];
  var WARNA = ["#A9713F", "#7CC4E8", "#EC6A9E", "#F08A2E", "#D8393F", "#F5BE3B", "#4FA64A", "#2E5AAC"];
  var IKON_K = ["bakau", "danau", "ikan", "nelayan", "jembatan", "ketupat", "pagi", "malam"];
  var IKON_J = { iuran: "keping", titipan: "pedagang", kabar: "kabar", singgah: "ombak", istirahat: "cangkir", kabut: "kabut", dermaga: "dermaga" };
  function f(n) { return String(Math.round(n * 10) / 10); }
  function acak(b) { return function () { b = b * 16807 % 2147483647; return b / 2147483647; }; }
  function campur(a, b, k) { var h = "#", i, x, y; for (i = 1; i < 7; i += 2) { x = parseInt(a.substr(i, 2), 16); y = parseInt(b.substr(i, 2), 16); h += ("0" + Math.round(x + (y - x) * k).toString(16)).slice(-2); } return h; }
  function tinta(w, c) { return ' stroke="' + (c || INK) + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"'; }
  function pt(x, y, z) { z = z || 0; return f(x + HX * z) + " " + f(y - z); }
  function jalur(p) { return p.map(function (q) { return pt(q[0], q[1], q[2]); }).join("L"); }
  function poli(p, isi, garis) { return '<path d="M' + jalur(p) + 'z" fill="' + isi + '"' + (garis || "") + "/>"; }
  function garisP(p, garis) { return '<path d="M' + jalur(p) + '" fill="none"' + garis + "/>"; }
  function teks(x, y, s, isi, warna, lain) { return '<text x="' + f(x) + '" y="' + f(y) + '" font-size="' + s + '" font-weight="700" text-anchor="middle" fill="' + warna + '"' + (lain || "") + ">" + isi + "</text>"; }
  function ikonWarna(n, x, y, w, isi, garis, sela) { return '<svg x="' + f(x) + '" y="' + f(y) + '" width="' + w + '" height="' + w + '" viewBox="0 0 24 24" overflow="visible" style="color:' + garis + ";fill:" + isi + ";stroke:" + garis + ";stroke-width:0;stroke-linejoin:round;--sela:" + sela + '"><use href="#jm-' + n + '"/></svg>'; }
  function ikon(n, cx, cy, w, c) { return ikonWarna(n, cx - w / 2, cy - w / 2, w, c, c, KRIM); }
  function isiSvg(s) { return s.replace(/^<svg[^>]*>|<\/svg>$/g, ""); }
  function bulat(x, y, z, r, isi, garis) { return '<circle cx="' + f(x + HX * z) + '" cy="' + f(y - z) + '" r="' + r + '" fill="' + isi + '"' + (garis || "") + "/>"; }
  function kot(x, y, w, h, isi, garis) { return '<path d="M' + f(x) + " " + f(y) + "h" + f(w) + "v" + f(h) + "h" + f(-w) + 'z" fill="' + isi + '"' + (garis || "") + "/>"; }

  /* ---------- tokoh: empat juragan, kaki di (0,0) ---------- */
  var G0 = tinta(1.8), GK0 = tinta(1.3);
  var MUKA = '<circle cx="-4.2" cy="-11" r="1.7" fill="' + INK + '"/><circle cx="4.2" cy="-11" r="1.7" fill="' + INK + '"/><circle cx="-3.7" cy="-11.6" r=".6" fill="#fff"/><circle cx="4.7" cy="-11.6" r=".6" fill="#fff"/><path d="M-2.4-8.2q2.4 2.6 4.800 0" fill="none"' + GK0 + '/><circle cx="-7.2" cy="-8.2" r="1.5" fill="#FF9C8F" opacity=".85"/><circle cx="7.2" cy="-8.2" r="1.5" fill="#FF9C8F" opacity=".85"/>';
  var BADAN = [
    '<path d="M0 0C-8 0-11.5-6-11.5-12S-7-22 0-22 11.5-18 11.5-12 8 0 0 0z" fill="#E03A40"' + G0 + '/><path d="M0-20C-7-20-11-24-10-29c5 0 9 3 10 9zM0-20c7 0 11-4 10-9-5 0-9 3-10 9zM0-20c-3-4-2.5-9 0-13 2.5 4 3 9 0 13z" fill="#4FA64A"' + GK0 + "/>",
    '<path d="M10-13l7-6-1 8-5 4z" fill="#3B78CF"' + G0 + '/><path d="M-10-16c-7-1-8 9-1 9" fill="none"' + tinta(5) + '/><path d="M-10-16c-7-1-8 9-1 9" fill="none" stroke="#5A93E0" stroke-width="2"/><path d="M0 0C-9 0-12.5-5-12.5-10.5S-8-21 0-21 12.5-16 12.5-10.5 9 0 0 0z" fill="#3B78CF"' + G0 + '/><path d="M-7-20q7-6 14 0z" fill="#5A93E0"' + GK0 + '/><circle cx="0" cy="-25" r="2.3" fill="#F2B544"' + GK0 + "/>",
    '<path d="M10-16c8-1 7 10-1 9" fill="none"' + tinta(5) + '/><path d="M10-16c8-1 7 10-1 9" fill="none" stroke="#F0A04A" stroke-width="2"/><path d="M-12-20h24C12-7 8 0 0 0S-12-7-12-20z" fill="#F0A04A"' + G0 + '/><ellipse cx="0" cy="-20" rx="12" ry="3.6" fill="#8A4A1E"' + GK0 + "/>",
    '<path d="M0 0v3M0-24v-4"' + G0 + '/><ellipse cx="0" cy="-11.5" rx="12.5" ry="11" fill="#9563CC"' + G0 + '/><path d="M-6-2h12v2.5h-12zM-6-23.5h12v2.5h-12z" fill="#F2B544"' + GK0 + "/>"];
  function tokoh(p) { return BADAN[p] + MUKA; }
  function tepiTokoh(p, tepi, w) { return "<g>" + BADAN[p].replace(/fill="#[0-9A-Fa-f]+"/g, 'fill="' + tepi + '"').replace(/stroke="#[0-9A-Fa-f]+" stroke-width="[\d.]+"/g, 'stroke="' + tepi + '" stroke-width="' + w + '"') + "</g>"; }
  var KUCING = '<path d="M7 0c6-1 8-6 5-11" fill="none" stroke="#1B1412" stroke-width="2.6" stroke-linecap="round"/><path d="M-8 0c-1-8 3-12 8-12s8 4 8 12z" fill="#1B1412"/><path d="M-11-22l3.5 3h5l3.5-3v7a6 6 0 0 1-12 0z" fill="#1B1412"/><circle cx="-7.5" cy="-15" r="1.4" fill="#FFD84D"/><circle cx="-2.5" cy="-15" r="1.4" fill="#FFD84D"/>';

  /* ---------- adegan: kumpulan benda berdiri + bayangannya ---------- */
  var GA = { g: tinta(1.5), gk: tinta(1.1), gb: tinta(2.4), bay: .34, cb: "#3A1F1A" };
  function Adegan() {
    var S = { benda: [], bayang: [] };
    S.bay = function (x, y, w, d, h) { var a = SX * h, b = SY * h; S.bayang.push('<path d="M' + [x, y + d, x + w, y + d, x + w + a, y + d + b, x + w + a, y + b, x + a, y + b, x, y].map(f).join(" ") + 'z"/>'); };
    S.bayGaris = function (x, y, h, tebal) { S.bayang.push('<path d="M' + f(x) + " " + f(y) + "l" + f(SX * h) + " " + f(SY * h) + '" stroke="' + GA.cb + '" stroke-width="' + tebal + '" stroke-linecap="round"/>'); };
    // x, y = sudut belakang-kiri di lantai; c = warna dasar atau [atas, depan, samping]
    S.kotak = function (x, y, w, d, z, h, c) {
      var ct = c.pop ? c : [campur(c, "#FFFFFF", .32), c, campur(c, "#4A2A1C", .34)], t = z + h;
      return poli([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]], ct[2], GA.g) + poli([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]], ct[1], GA.g) + poli([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]], ct[0], GA.g);
    };
    // gambar 2D di bidang yang menghadap depan
    S.muka = function (x, y, z, isi) { return '<g transform="matrix(1 0 ' + f(-HX) + " 1 " + pt(x, y, z) + ')">' + isi + "</g>"; };
    S.tenda = function (xa, xb, ya, za, yb, zb, c1, c2, n) {
      var h = "", i, x, x2, lw = (xb - xa) / n, c;
      for (i = 0; i < n; i++) { x = xa + lw * i; x2 = x + lw; c = i % 2 ? c2 : c1; h += poli([[x, ya, za], [x2, ya, za], [x2, yb, zb], [x, yb, zb]], c, GA.gk) + poli([[x, yb, zb], [x2, yb, zb], [x2, yb, zb - 3.5], [x, yb, zb - 3.5]], campur(c, "#4A2A1C", .16), GA.gk); }
      return poli([[xb, ya, za], [xb, yb, zb], [xb, yb, zb - 3.5]], campur(c1, "#4A2A1C", .4), GA.gk) + h;
    };
    S.taruh = function (y, svg) { S.benda.push([y, svg]); };
    S.jadi = function () { S.benda.sort(function (a, b) { return a[0] - b[0]; }); return '<g opacity="' + GA.bay + '" fill="' + GA.cb + '">' + S.bayang.join("") + "</g>" + S.benda.map(function (b) { return b[1]; }).join(""); };
    return S;
  }
  // mengecilkan benda beserta bayangannya di titik (x, y)
  function kecil(S, x, y, s, fn) { var n = S.bayang.length, tr = ' transform="translate(' + f(x) + " " + f(y) + ") scale(" + s + ") translate(" + f(-x) + " " + f(-y) + ')"', h = fn(), j; for (j = n; j < S.bayang.length; j++) S.bayang[j] = "<g" + tr + ">" + S.bayang[j] + "</g>"; return "<g" + tr + ">" + h + "</g>"; }
  function roda(x, y, r) { return bulat(x, y, r, r, "#3A2A22", GA.g) + bulat(x, y, r, r * .32, "#F2B544"); }
  // dinding + atap pelana, bubungan sejajar depan
  function rumah(S, x0, y, w, d, hd, r, dinding, atap) {
    var yb = y - d;
    S.bay(x0 - 2, yb - 2, w + 4, d + 4, hd + r - 2);
    return S.kotak(x0, yb, w, d, 0, hd, dinding) + poli([[x0 + w, y, hd], [x0 + w, yb, hd], [x0 + w, y - d / 2, hd + r]], campur(dinding, "#4A2A1C", .34), GA.g) +
      poli([[x0 - 2.5, y + 2.5, hd - 2], [x0 + w + 2.5, y + 2.5, hd - 2], [x0 + w + 2.5, y - d / 2, hd + r], [x0 - 2.5, y - d / 2, hd + r]], atap, GA.g) + garisP([[x0 - 1, y - d / 4 + 1.2, hd + r / 2 - 1], [x0 + w + 2, y - d / 4 + 1.2, hd + r / 2 - 1]], tinta(.9, campur(atap, "#2B1A12", .45)));
  }
  // lapak: x tengah, y tepi depan di lantai. t: 1 gerobak, 2 kedai, 3 kedai besar. warna = warna tenda; lambang boleh kosong.
  function lapakWarna(S, x, y, cp, t, w, lambang) {
    var x0 = x - w / 2, h = "", i, e, hd, jd = "#7CC4C0";
    if (t === 1) {
      S.bay(x0 - 2, y - 12, w + 4, 15, 28);
      h = S.kotak(x0, y - 10, w, 10, 4, 11, "#E2B777") + S.muka(x0, y, 15, '<path d="M2 2.5h' + (w - 4) + 'v6H2z" fill="' + cp + '"' + GA.gk + "/>");
      for (i = 0; i < 3; i++) h += bulat(x + (i - 1) * 7, y - 5, 16.5, 2.8, ["#E8433F", "#F2B544", "#4FA64A"][i], GA.gk);
      h += roda(x0 + 6, y + .5, 4.3) + roda(x0 + w - 6, y + .5, 4.3) + garisP([[x0 + 1, y, 15], [x0 + 1, y, 26]], GA.g) + garisP([[x0 + w - 1, y, 15], [x0 + w - 1, y, 26]], GA.g) + S.tenda(x0 - 2, x0 + w + 2, y - 12, 31, y + 4, 25, cp, KRIM, 5);
      e = [x, y - 4, 28.5];
    } else {
      hd = t === 2 ? 17 : 25;
      h = rumah(S, x0, y, w, 13, hd, 11, "#FFF0CF", cp);
      h += S.muka(x0, y, hd, '<path d="M' + f(w / 2 - 4) + " " + (hd - 12) + 'h8v12h-8z" fill="#8A4A1E"' + GA.gk + '/><path d="M3 ' + (hd - 11.5) + "h" + f(w / 2 - 9) + "v6.5H3zM" + f(w / 2 + 6) + " " + (hd - 11.5) + "h" + f(w / 2 - 9) + "v6.5h-" + f(w / 2 - 9) + 'z" fill="' + jd + '"' + GA.gk + "/>" +
        (t === 3 ? '<path d="M0 11.500h' + w + '"' + GA.gk + '/><path d="M' + [w / 2 - 9.5, w / 2 - 2.5, w / 2 + 4.5].map(function (a) { return f(a) + " 3h5v6h-5z"; }).join("M") + '" fill="' + jd + '"' + GA.gk + "/>" : ""));
      h += S.tenda(x0 + 1.5, x0 + w - 1.5, y, hd - 12, y + 4.5, hd - 15, KRIM, cp, 4);
      if (t === 3) h += garisP([[x, y - 6.5, hd + 11], [x, y - 6.5, hd + 20]], GA.g) + poli([[x, y - 6.5, hd + 20], [x + 9, y - 6.5, hd + 17.5], [x, y - 6.5, hd + 15]], cp, GA.gk);
      e = [x, y - 2, hd + 5];
    }
    if (lambang) h += bulat(e[0], e[1], e[2], 4.6, KRIM, GA.gk) + ikonWarna(lambang, e[0] + HX * e[2] - 3.6, e[1] - e[2] - 3.6, 7.2, INK, INK, KRIM);
    return h;
  }
  function lapak(S, x, y, p, t, w) { return lapakWarna(S, x, y, P[p], t, w, LAMBANG[p]); }
  // dermaga: papan namanya bergambar jangkar
  function dermaga(S, x, y, w) {
    var x0 = x - w / 2, h, i;
    S.bay(x0, y - 10, w, 10, 5); S.bay(x0 + 2, y - 9, 9, 8, 12);
    h = S.kotak(x0, y - 10, w, 10, 0, 4, "#C98A4B"); for (i = 6; i < w; i += 6) h += garisP([[x0 + i, y - 10, 4], [x0 + i, y, 4]], tinta(.8, "#7A4A26"));
    return h + S.kotak(x0 + 2, y - 9, 9, 8, 4, 8, "#B7743A") + S.kotak(x0 + w - 5, y - 4, 3, 3, 4, 6, "#5B3A28") + garisP([[x + 6, y - 5, 4], [x + 6, y - 5, 14]], GA.g) +
      S.muka(x - 1, y - 5, 27, '<rect width="14" height="13.5" rx="2" fill="' + KRIM + '"' + GA.gk + "/>" + ikonWarna("dermaga", 1.2, 1, 11.6, INK, INK, KRIM));
  }
  // papan berdiri bergambar: kabar, titipan, atau tanda tanah kosong
  function papanTanda(S, x, y, nama, warna, bingkai) {
    S.bay(x - 9, y - 2, 18, 2, 25);
    return garisP([[x - 6, y - 1, 0], [x - 6, y - 1, 9]], GA.g) + garisP([[x + 6, y - 1, 0], [x + 6, y - 1, 9]], GA.g) + S.kotak(x - 9, y - 2, 18, 2, 8, 17, [KRIM, KRIM, "#D9C7A0"]) +
      S.muka(x - 9, y, 25, (bingkai ? '<rect x="1.5" y="1.5" width="15" height="14" rx="2" fill="none" stroke="' + bingkai + '" stroke-width="1.1" stroke-dasharray="2.5 2"/>' : "") + ikonWarna(nama, 2, 1.5, 14, warna, INK, KRIM));
  }
  // tiang bendera pemilik tanah yang belum dibangun
  function bendera(S, x, y, p) {
    S.bayGaris(x, y, 24, 2);
    return garisP([[x, y, 0], [x, y, 26]], GA.g) + poli([[x, y, 26], [x + 13, y, 22], [x, y, 18]], P[p], GA.gk) + bulat(x, y, 0, 2.2, "#8A4A1E", GA.gk);
  }
  // bungkusan titipan pelanggan
  function bungkusan(S, x, y) {
    S.bay(x - 9, y - 10, 18, 10, 12);
    return S.kotak(x - 9, y - 10, 18, 10, 0, 11, "#D9A066") + garisP([[x, y - 10, 11], [x, y, 11], [x, y, 0]], tinta(2.2, "#C1272D")) + garisP([[x - 9, y - 5, 11], [x + 9, y - 5, 11]], tinta(2.2, "#C1272D")) + bulat(x, y - 5, 12.5, 2.6, "#C1272D", GA.gk);
  }
  function pion(S, x, y, p, s, tepi) {
    S.bayGaris(x + 2, y, 26 * s, 17 * s);
    return '<ellipse cx="' + f(x) + '" cy="' + f(y + 2.5) + '" rx="' + f(12 * s) + '" ry="' + f(5.4 * s) + '" fill="' + campur(P[p], "#2B1A12", .45) + '"' + G0 + '/><ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(12 * s) + '" ry="' + f(5.4 * s) + '" fill="' + P[p] + '"' + G0 + '/><g transform="translate(' + f(x) + " " + f(y - 1) + ") scale(" + s + ')">' + tepiTokoh(p, tepi || KRIM, 5.5) + tokoh(p) + "</g>";
  }
  function pohon(S, x, y, s, c) {
    S.bayGaris(x + 3, y, 19 * s, 13 * s);
    S.taruh(y, garisP([[x, y, 0], [x, y, 9 * s]], tinta(4.4 * s)) + garisP([[x, y, 0], [x, y, 9 * s]], tinta(2 * s, "#A8703A")) + bulat(x, y, 15 * s, 8.5 * s, c || "#4FA64A", GA.g) + bulat(x - 2.5 * s, y, 18 * s, 3.2 * s, campur(c || "#4FA64A", "#FFFFFF", .3)));
  }
  function kelapa(S, x, y, s) {
    S.bayGaris(x + 2, y, 28 * s, 5 * s); S.bayang.push('<ellipse cx="' + f(x + SX * 30 * s) + '" cy="' + f(y + SY * 30 * s) + '" rx="' + f(13 * s) + '" ry="' + f(6 * s) + '"/>');
    S.taruh(y, '<g transform="translate(' + f(x) + " " + f(y) + ") scale(" + s + ')"><path d="M0 0c3-10 2-20-1-28" fill="none"' + tinta(6) + '/><path d="M0 0c3-10 2-20-1-28" fill="none" stroke="#A8703A" stroke-width="3" stroke-linecap="round"/><path d="M-1-28c-8-6-16-3-18 5 6-4 12-4 18-5zM-1-28c8-6 16-3 18 5-6-4-12-4-18-5zM-1-28c-6-9-14-9-18-3 7-1 12 0 18 3zM-1-28c5-10 13-10 18-5-7 0-12 1-18 5z" fill="#4FA64A"' + GA.gk + '/><circle cx="-3" cy="-26" r="2.3" fill="#C98A4B"' + GA.gk + '/><circle cx="2" cy="-25.5" r="2.3" fill="#C98A4B"' + GA.gk + "/></g>");
  }
  function jembatan(S, xa, xb, y, d) {
    var n = 10, c = "#F0A02E", zt = 11, lw = xb - xa, i, u, bt = "#D8CBB2";
    function busur(yy) {
      var a = [], s = ""; for (i = 0; i <= n; i++) { u = i / n; a.push([xa + lw * u, yy, zt + 1 + 96 * u * (1 - u)]); }
      for (i = 0; i <= n; i++) s += garisP([[a[i][0], yy, zt], a[i]].concat(i < n ? [[a[i + 1][0], yy, i % 2 ? a[i + 1][2] : zt]] : []), tinta(1.5, c));
      return garisP(a, tinta(4.6)) + s + garisP(a, tinta(2.4, c));
    }
    S.bay(xa - 4, y - d, lw + 8, d, zt);
    return S.kotak(xa + lw * .24, y - d + 1, 8, d - 2, 0, 8, bt) + S.kotak(xb - lw * .24 - 8, y - d + 1, 8, d - 2, 0, 8, bt) + busur(y - d) + S.kotak(xa - 4, y - d, lw + 8, d, 8, 3, ["#7A665C", "#9A8478", "#4E3E36"]) + garisP([[xa, y - d / 2, zt], [xb, y - d / 2, zt]], ' stroke="#FFF6E0" stroke-width="1.2" stroke-dasharray="4 4"') + busur(y);
  }
  // karavan: badan marun, pita atap hijau, bingkai emas (warna karavan asli), papan nama hijau berlogo dua koi. 58 x 22, y = tepi depan.
  function karavan(S, x0, y) {
    var w = 58, d = 15, bd = "#6E1C26", c = pt(x0 + 47, y - 6, 32).split(" ");
    S.bay(x0 - 2, y - d - 2, w + 4, d + 4, 33); S.bay(x0 + 8, y - d / 2 - 1, 34, 2, 52);
    return garisP([[x0 + w, y - d / 2, 7], [x0 + w + 11, y - d / 2, 3]], tinta(3)) + S.kotak(x0, y - d, w, d, 5, 23, bd) +
      S.muka(x0, y, 28, '<path d="M0 17h58v6H0z" fill="#571520"' + GA.gk + '/><path d="M1.500 1.500h55v20h-55z" fill="none" stroke="#C9A24B" stroke-width="1.300"/><path d="M9 4h34v12H9z" fill="#8FC7C2"' + GA.g + '/><path d="M4 4h5v12H4zM43 4h5v12h-5z" fill="#1F5B43"' + GA.gk + '/><path d="M11 10h30"' + GA.gk + '/><path d="M14 10v-3.5h4V10M21 10v-3.5h4V10M31 10v-3.5h4V10" fill="#C1272D"' + GA.gk + "/>") +
      S.kotak(x0 + 7, y, 38, 3.5, 16, 1.5, "#B7743A") + S.muka(x0 + 7, y + 3.5, 21.5, '<path d="M7 0l-1-4.500h5L10 0zM17 0l-1-4.500h5L20 0zM27 0l-1-4.500h5L30 0z" fill="#D98B4A"' + GA.gk + "/>") +
      roda(x0 + 15, y + .5, 5.5) + roda(x0 + w - 15, y + .5, 5.5) + S.kotak(x0 - 2, y - d - 1.5, w + 4, d + 3, 28, 4, ["#1E7A4C", "#0E4D32", "#0A3323"]) +
      garisP([[x0 + 12, y - d / 2, 33], [x0 + 12, y - d / 2, 36]], GA.g) + garisP([[x0 + 38, y - d / 2, 33], [x0 + 38, y - d / 2, 36]], GA.g) + S.kotak(x0 + 8, y - d / 2 - 1, 34, 2, 35, 17, "#174D38") +
      S.muka(x0 + 8, y - d / 2 + 1, 52, '<rect x="1.800" y="1.800" width="30.400" height="13.400" fill="none" stroke="#E5B954" stroke-width=".8"/><image href="../../assets/koi/dua-koi.webp" x="5" y="2.500" width="24" height="12" preserveAspectRatio="xMidYMid meet"/>') +
      bulat(x0 - 1, y + 3, 20, 3.6, "#E8433F", GA.gk) + bulat(x0 + w + 1, y + 3, 20, 3.6, "#E8433F", GA.gk) + '<g transform="translate(' + c[0] + " " + c[1] + ') scale(.62)">' + KUCING + "</g>";
  }
  function bianglala(S, x, y, r) {
    var cx = x + HX * (r + 7), cy = y - r - 7, h, i, a, w = ["#E8433F", "#F2B544", "#35B0B0", "#EC6A9E"];
    S.bayGaris(x, y, 2 * r + 4, 9); S.bayang.push('<ellipse cx="' + f(x + SX * (r + 8)) + '" cy="' + f(y + SY * (r + 8)) + '" rx="' + f(r * .95) + '" ry="' + f(r * .42) + '" transform="rotate(-17 ' + f(x + SX * (r + 8)) + " " + f(y + SY * (r + 8)) + ')"/>');
    h = garisP([[x - 10, y, 0], [x, y, r + 7], [x + 10, y, 0]], tinta(4.4)) + garisP([[x - 10, y, 0], [x, y, r + 7], [x + 10, y, 0]], tinta(2, "#FFF3D6")) + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + r + '" fill="none"' + tinta(4.6) + '/><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + r + '" fill="none" stroke="#E8433F" stroke-width="2.2"/>';
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + .2; h += '<path d="M' + f(cx) + " " + f(cy) + "L" + f(cx + Math.cos(a) * r) + " " + f(cy + Math.sin(a) * r) + '"' + tinta(1.1) + "/>"; }
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + .2; h += '<circle cx="' + f(cx + Math.cos(a) * r) + '" cy="' + f(cy + Math.sin(a) * r + 1.5) + '" r="3.2" fill="' + w[i % 4] + '"' + GA.gk + "/>"; }
    return h + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="3" fill="#F2B544"' + GA.gk + "/>";
  }
  // dadu berdiri: x, y = sudut depan-kiri di lantai
  function daduBerdiri(S, x, y, n, m, s) {
    var d = s * .8, t = s * .62; S.bay(x, y - d, s, d, t + 2);
    return S.kotak(x, y - d, s, d, 2, t, ["#FFFDF7", "#F1E6D2", "#CDBFA6"]) + '<svg x="' + f(x + HX * (t + 2)) + '" y="' + f(y - d - t - 2) + '" width="' + s + '" height="' + f(d) + '" viewBox="0 0 40 40" preserveAspectRatio="none">' + isiSvg(A.dadu(n)) + "</svg>" + S.muka(x, y, t + 2, '<svg width="' + s + '" height="' + f(t) + '" viewBox="0 0 40 40" preserveAspectRatio="none" opacity=".75">' + isiSvg(A.dadu(m)).replace(/<rect[^>]*>/, "") + "</svg>");
  }
  function perahu(x, y, s, warna) { return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><path d="M-19-6c8 4 30 4 38 0-2 8-8 11-19 11S-17 2-19-6z" fill="' + warna + '"' + G0 + '/><path d="M-9-4v-9M9-4v-9"' + GK0 + '/><path d="M-13-12q13-9 26 0z" fill="#F2B544"' + G0 + "/></g>"; }
  function pesut(x, y, s, warna, perut) { return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><path d="M-20 4C-16-12 2-18 14-7c3 0 6 1 7 3-2 2-5 2-8 2C4 0-6-2-13 7c0 3-1 5-4 6 0-3-1-5-3-9z" fill="' + warna + '"' + G0 + '/><path d="M12-2C6-1-2-1-8 2" fill="none" stroke="' + perut + '" stroke-width="2" stroke-linecap="round"/><circle cx="13" cy="-6.5" r="1.3" fill="' + INK + '"/><path d="M-2-13l-3-6 8 4z" fill="' + warna + '"' + GK0 + '/><path d="M-26 13q5-4 10 0t10 0M4 6q5-4 10 0t10 0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></g>'; }
  function panah(x, y, r) { return '<path transform="translate(' + f(x) + " " + f(y) + ") rotate(" + r + ')" d="M-4-4.500l5 4.500-5 4.500M1-4.500l5 4.500-5 4.500" fill="none" stroke="#B98A4E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'; }

  /* ---------- isi tengah papan: 250 x 230 di titik (50, 46). Sungai, jembatan, karavan, bianglala, tampah dadu. ---------- */
  function tengah(S, dadu) {
    var h, i, X = 50, Y = 46;
    h = '<g transform="translate(' + X + " " + Y + ')"><path d="M0 0h250v230H0z" fill="#EDCD94"/>';
    for (i = 0; i < 4; i++) h += panah(52 + i * 49, 17, 0) + panah(198 - i * 49, 222, 180) + (i < 3 ? panah(8, 172 - i * 52, -90) + panah(242, 68 + i * 52, 90) : "");
    h += '<path d="M16 34h218v180H16z" fill="#8FCB74"/><path d="M160 34C158 70 182 100 186 128 190 160 172 185 170 214H234V34z" fill="#F3D596"/>' +
      '<path d="M16 34h88C92 70 122 100 114 130 108 160 98 190 96 214H16z" fill="none" stroke="#6FB060" stroke-width="5" opacity=".5"/>' +
      '<path d="M104 34C92 70 122 100 114 130 108 160 98 190 96 214H170C172 185 190 160 186 128 182 100 158 70 160 34z" fill="#37A0C6"/>' +
      '<path d="M106 34C94 70 124 100 116 130 110 160 100 190 98 214" fill="none" stroke="#1E6E96" stroke-width="5" opacity=".55"/><path d="M104 34C92 70 122 100 114 130 108 160 98 190 96 214M170 214C172 185 190 160 186 128 182 100 158 70 160 34" fill="none"' + GA.gb + "/>" +
      '<path d="M118 50q7-4 14 0t14 0M124 112q7-4 14 0t14 0M150 138q6-4 12 0t12 0M118 160q7-4 14 0t14 0M108 200q7-4 14 0t14 0M142 188q6-4 12 0t12 0" fill="none" stroke="#BDE8EE" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M22 196q3-6 6 0M40 206q3-6 6 0M66 128q3-6 6 0M26 104q3-6 6 0M84 200q3-6 6 0M200 50q3-5 6 0" fill="none" stroke="#4F9A52" stroke-width="1.600" stroke-linecap="round"/>' +
      '<path d="M16 34h218v180H16z" fill="none"' + GA.g + "/>" + perahu(150, 152, .78, "#C1272D") + pesut(132, 196, .7, "#7F95A8", "#E7EEF1") + "</g>";
    S.taruh(Y + 62, rumah(S, X + 26, Y + 62, 17, 10, 10, 8, "#FFF0CF", "#E8433F")); S.taruh(Y + 56, rumah(S, X + 52, Y + 56, 15, 10, 9, 8, "#FFF0CF", "#F2B544"));
    S.taruh(Y + 60, rumah(S, X + 178, Y + 60, 16, 10, 10, 8, "#FFF0CF", "#35B0B0")); S.taruh(Y + 66, rumah(S, X + 204, Y + 66, 17, 10, 10, 8, "#FFF0CF", "#C1272D"));
    pohon(S, X + 82, Y + 60, .95); pohon(S, X + 30, Y + 124, 1.05); pohon(S, X + 72, Y + 136, .85, "#3F9A55"); pohon(S, X + 224, Y + 50, .8, "#3F9A55");
    S.taruh(Y + 98, jembatan(S, X + 46, X + 206, Y + 98, 13));
    S.taruh(Y + 178, karavan(S, X + 28, Y + 178)); kelapa(S, X + 24, Y + 204, .9); kelapa(S, X + 92, Y + 166, .8);
    S.taruh(Y + 124, lapakWarna(S, X + 202, Y + 124, "#C1272D", 1, 20)); S.taruh(Y + 132, lapakWarna(S, X + 224, Y + 132, "#1F7A7D", 1, 18));
    S.taruh(Y + 166, bianglala(S, X + 212, Y + 166, 17));
    // tampah dadu
    S.bayang.push('<ellipse cx="' + (X + 208) + '" cy="' + (Y + 190) + '" rx="34" ry="19"/>');
    S.taruh(Y + 176, '<ellipse cx="' + (X + 204) + '" cy="' + (Y + 193) + '" rx="33" ry="18" fill="#8A5A30"' + GA.g + '/><ellipse cx="' + (X + 204) + '" cy="' + (Y + 190) + '" rx="33" ry="18" fill="#C98A4B"' + GA.g + '/><ellipse cx="' + (X + 204) + '" cy="' + (Y + 190) + '" rx="27" ry="13.500" fill="#EBC98F"' + GA.gk + '/><path d="M' + [[-22, -6, 44, 12], [-14, -11, 30, 22], [-24, 2, 40, 9], [22, -6, -44, 12], [14, -11, -30, 22], [24, 2, -40, 9]].map(function (q) { return (X + 204 + q[0]) + " " + (Y + 190 + q[1]) + "l" + q[2] + " " + q[3]; }).join("M") + '" stroke="#C98A4B" stroke-width="1" fill="none"/>');
    if (dadu) { S.taruh(Y + 192, daduBerdiri(S, X + 182, Y + 193, dadu[0], 6 - dadu[0] || 1, 18)); S.taruh(Y + 197, daduBerdiri(S, X + 206, Y + 198, dadu[1], 5, 18)); }
    return h;
  }
  // pemandangan tengah tidak berubah selama dadunya sama: digambar sekali, lalu dipakai ulang tiap bidak melangkah
  var ingatTengah = {};
  function tengahJadi(dadu) { var k = dadu ? dadu.join("") : "-", S; if (!ingatTengah[k]) { S = Adegan(); ingatTengah[k] = tengah(S, dadu) + S.jadi(); } return ingatTengah[k]; }
  function mejaKayu(W, H) {
    var r = acak(11), h = "", y, i, x;
    for (y = 0, i = 0; y < H; y += 56, i++) {
      h += '<path d="M0 ' + y + "h" + W + 'v56H0z" fill="' + ["#B9783E", "#AD6D36", "#B27238"][i % 3] + '"/>'; x = 40 + r() * (W - 80); h += '<path d="M' + f(x) + " " + y + 'v56" stroke="#6B3D1E" stroke-width="1.500" opacity=".7"/>';
      for (x = 0; x < 5; x++) h += '<path d="M' + f(r() * W) + " " + f(y + 8 + r() * 40) + "q" + f(20 + r() * 30) + " " + f(r() * 5 - 2.5) + " " + f(50 + r() * 60) + ' 0" fill="none" stroke="#8A5328" stroke-width="1.200" stroke-linecap="round" opacity=".55"/>';
      h += '<path d="M0 ' + y + "h" + W + '" stroke="#6B3D1E" stroke-width="2"/><path d="M0 ' + (y + 2) + "h" + W + '" stroke="#D29A5C" stroke-width="1" opacity=".5"/>';
    }
    return h;
  }
  // cahaya sore di atas seluruh gambar; id dibedakan supaya dua gambar di satu halaman tidak bertabrakan
  function sore(id, W, H) { return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="#FFD98A" stop-opacity=".42"/><stop offset=".55" stop-color="#FFB45A" stop-opacity=".06"/><stop offset="1" stop-color="#3A1410" stop-opacity=".4"/></linearGradient></defs><path d="M0 0h' + W + "v" + H + 'H0z" fill="url(#' + id + ')" style="mix-blend-mode:soft-light" pointer-events="none"/>'; }

  /* ---------- letak 40 petak: sudut 40, petak 30, tinggi dikali 0,92 ---------- */
  var E = [0, 40], VS = .92, BW = 350, BH = 350 * VS, i0;
  for (i0 = 1; i0 <= 9; i0++) E.push(40 + i0 * 30);
  E.push(350);
  function letak(i) { var c = i <= 10 ? [10 - i, 10] : i < 20 ? [0, 20 - i] : i <= 30 ? [i - 20, 0] : [10, i - 30]; return { x: E[c[0]], y: E[c[1]] * VS, w: E[c[0] + 1] - E[c[0]], h: (E[c[1] + 1] - E[c[1]]) * VS, sisi: i % 10 === 0 ? "sudut" : i < 10 ? "bawah" : i < 20 ? "kiri" : i < 30 ? "atas" : "kanan" }; }
  function warnaPetak(p) { return p.jenis === "lapak" ? WARNA[p.k] : p.jenis === "dermaga" ? "#6FC0D8" : p.jenis === "kabar" ? "#F9D978" : p.jenis === "titipan" ? "#F6B8C8" : p.jenis === "usaha" ? "#C9E3B4" : p.jenis === "iuran" ? "#D9C7A0" : "#174D38"; }
  function ikonPetak(p) { return p.jenis === "lapak" ? IKON_K[p.k] : p.jenis === "usaha" ? (p.nama === "Karavan Teh" ? "teko" : "dayung") : IKON_J[p.jenis]; }
  function sorot(x, y, w, h, tebal) { var r = '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" rx="4" fill="none" stroke="'; return r + INK + '" stroke-width="' + (tebal + 3) + '"/>' + r + '#FFE845" stroke-width="' + tebal + '"/>'; }
  // letak bidak di jalan lingkar: petak -> daftar pemain yang berdiri di situ
  function perPetak(v) { var per = {}; v.pemain.forEach(function (m, p) { if (!m.keluar) (per[m.pos] = per[m.pos] || []).push(p); }); return per; }
  // sisi tebal + bidang atas marun
  function bingkai(isi, R, Tb) {
    return '<path d="M' + [-R + 6, BH + R + Tb + 3, BW + R + 4, BH + R + Tb + 3, BW + R + 24, BH + R - 4, BW + R + 24, -R - 2, BW + R, -R].map(f).join(" ") + 'z" fill="#2A120C" opacity=".38"/>' + poli([[BW + R, -R, 0], [BW + R, BH + R, 0], [BW + R, BH + R, -Tb], [BW + R, -R, -Tb]], "#4E1019", GA.g) + poli([[-R, BH + R, 0], [BW + R, BH + R, 0], [BW + R, BH + R, -Tb], [-R, BH + R, -Tb]], "#6A1622", GA.g) +
      '<rect x="' + -R + '" y="' + -R + '" width="' + (BW + 2 * R) + '" height="' + f(BH + 2 * R) + '" rx="4" fill="#8E2331"' + GA.gb + "/>" + isi;
  }

  /* ---------- seluruh papan: 40 petak, hanya warna kelompok + gambar kecil, tanpa tulisan ---------- */
  function papanSeluruh(v, o) {
    var S = Adegan(), d = "", per = perPetak(v);
    K.PETAK.forEach(function (p, i) {
      var a = letak(i), m = v.milik[i], c = warnaPetak(p), cx = a.x + a.w / 2, cy = a.y + a.h / 2, bx, by, b = 9, pita;
      if (a.sisi === "sudut") { d += kot(a.x, a.y, a.w, a.h, "#174D38", GA.g) + '<rect x="' + (a.x + 3) + '" y="' + f(a.y + 3) + '" width="' + (a.w - 6) + '" height="' + f(a.h - 6) + '" rx="3" fill="none" stroke="#E5B954" stroke-width="1"/>' + (i ? ikon(IKON_J[p.jenis], cx, cy, 22, "#FFEBC2") : '<path transform="translate(' + cx + " " + f(cy) + ') rotate(180) scale(.85)" d="M-14-4.500h13v-6.500l14 11-14 11v-6.500h-13z" fill="#F5BE3B"' + tinta(2) + "/>"); return; }
      d += kot(a.x, a.y, a.w, a.h, p.jenis === "lapak" ? campur(c, KRIM, .72) : campur(c, KRIM, .35));
      if (m) d += kot(a.x + 2, a.y + 2, a.w - 4, a.h - 4, campur(KRIM, P[m.p], m.g ? .08 : .2), ' stroke="' + P[m.p] + '" stroke-width="2.600"' + (m.g ? ' stroke-dasharray="4 3"' : ""));
      pita = a.sisi === "bawah" ? [a.x, a.y, a.w, b] : a.sisi === "atas" ? [a.x, a.y + a.h - b, a.w, b] : a.sisi === "kiri" ? [a.x + a.w - b, a.y, b, a.h] : [a.x, a.y, b, a.h];
      if (p.jenis === "lapak") d += kot(pita[0], pita[1], pita[2], pita[3], c, GA.gk);
      bx = a.sisi === "kiri" ? a.x + 15 : a.sisi === "kanan" ? a.x + a.w - 15 : cx; by = a.sisi === "bawah" ? a.y + a.h - 5 : a.sisi === "atas" ? a.y + a.h - 13 : a.y + a.h - 3;
      if (p.jenis === "lapak") { if (m && m.t) S.taruh(by, '<g opacity="' + (m.g ? .5 : 1) + '">' + kecil(S, bx, by, .6, function () { return lapak(S, bx, by, m.p, m.t, 30); }) + "</g>"); }
      else d += ikon(ikonPetak(p), bx, by - 9, 16, p.jenis === "kabar" ? "#C1272D" : INK);
      d += kot(a.x, a.y, a.w, a.h, "none", GA.g);
    });
    d += Object.keys(o.tuju || {}).map(function (i) { var a = letak(+i); return sorot(a.x + .5, a.y + .5, a.w - 1, a.h - 1, 2.8); }).join("");
    Object.keys(per).forEach(function (t) {
      var a = letak(+t), n = per[t].length;
      per[t].forEach(function (p, j) {
        var e = (j - (n - 1) / 2) * 13, tegak = a.sisi === "kiri" || a.sisi === "kanan", x = (a.sisi === "kiri" ? a.x + a.w + 9 : a.sisi === "kanan" ? a.x - 9 : a.x + a.w / 2) + (tegak ? 0 : e), y = (a.sisi === "bawah" ? a.y - 4 : a.sisi === "atas" ? a.y + a.h + 18 : a.y + a.h - 3) + (tegak ? e : 0);
        S.taruh(y + .5 + (p === o.fokus ? .2 : 0), pion(S, x, y, p, .66, p === o.fokus ? "#FFE845" : KRIM));
      });
    });
    var sk = 270 / 250, isi = '<g transform="translate(' + f(40 - 50 * sk) + " " + f(40 * VS - 46 * sk) + ") scale(" + sk + ')">' + tengahJadi(o.dadu) + "</g>";
    return bingkai('<rect x="-5" y="-5" width="' + (BW + 10) + '" height="' + f(BH + 10) + '" rx="2" fill="none" stroke="#F2B544" stroke-width="1.300"/>' + d + isi + kot(40, 40 * VS, 270, 270 * VS, "none", GA.gb) + kot(0, 0, BW, BH, "none", GA.gb) + S.jadi(), 8, 11);
  }
  // o = { W (lebar wadah dalam px), dadu, tuju[], fokus }
  function seluruh(v, o) {
    var W = o.W, sk = Math.min(1.25, (W - 46) / BW), H = Math.round((BH + 46) * sk);
    return '<svg class="jk-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' + mejaKayu(W, H) + '<g transform="translate(' + f((W - (BW + 14) * sk) / 2) + " " + f(16 * sk) + ") scale(" + f(sk * 100) / 100 + ')">' + papanSeluruh(v, o) + "</g>" + sore("jk-sore-s", W, H) + "</svg>";
  }

  /* ---------- peta kecil: warna petak + titik bidak + petak yang sedang dilihat ---------- */
  function petaKecil(v, x, y, s, lihat) {
    var h = '<g transform="translate(' + x + " " + y + ") scale(" + s + ')">' + kot(-6, -6, BW + 12, BH + 12, "#8E2331", tinta(5)) + kot(40, 40 * VS, 270, 270 * VS, "#8FCB74") + '<path d="M150 ' + f(40 * VS) + "q-14 60 6 110t-14 " + f(270 * VS - 110) + "h70q4-70 14-120t-22-" + f(270 * VS - 120) + 'z" fill="#37A0C6"/>';
    K.PETAK.forEach(function (p, i) { var a = letak(i), m = v.milik[i]; h += kot(a.x, a.y, a.w, a.h, m ? P[m.p] : campur(warnaPetak(p), KRIM, p.jenis === "lapak" ? .15 : .4), tinta(1.6)); });
    lihat.forEach(function (i) { var a = letak(i); h += '<rect x="' + (a.x - 4) + '" y="' + f(a.y - 4) + '" width="' + (a.w + 8) + '" height="' + f(a.h + 8) + '" rx="5" fill="none" stroke="' + INK + '" stroke-width="13"/>'; });
    lihat.forEach(function (i) { var a = letak(i); h += '<rect x="' + (a.x - 4) + '" y="' + f(a.y - 4) + '" width="' + (a.w + 8) + '" height="' + f(a.h + 8) + '" rx="5" fill="none" stroke="#FFE845" stroke-width="7"/>'; });
    v.pemain.forEach(function (m, p) { if (m.keluar) return; var a = letak(m.pos), dx = a.sisi === "kiri" ? 26 : a.sisi === "kanan" ? -26 : 0, dy = a.sisi === "bawah" ? -26 : a.sisi === "atas" ? 26 : 0; h += '<circle cx="' + (a.x + a.w / 2 + dx) + '" cy="' + f(a.y + a.h / 2 + dy) + '" r="13" fill="' + P[p] + '" stroke="#FFF6E0" stroke-width="5"/>'; });
    return h + "</g>";
  }

  /* ---------- mendekat: papan seolah diputar sehingga sisi tempat bidak berjalan selalu di bawah. Bidak berjalan ke kiri. ---------- */
  var KEPALA = 50, KAKI = 21, DALAM = 132, GELAP = { 0: 1, 4: 1, 7: 1 };
  // nama petak dipecah per kata; kata pendek digabung selama muat
  function baris(nama, maks) {
    var a = [], k = nama.split(" "), i;
    for (i = 0; i < k.length; i++) { if (a.length && (a[a.length - 1] + " " + k[i]).length <= maks) a[a.length - 1] += " " + k[i]; else a.push(k[i]); }
    return a.slice(0, 3);
  }
  // tulisan pita bawah petak
  function ketPetak(v, i, o) {
    var p = K.PETAK[i], m = v.milik[i];
    if (K.DIMILIKI(i)) {
      if (!m) return "Beli " + p.harga;
      if (m.g) return "Digadai";
      if (m.p === o.aku) return "Milikmu";
      return p.jenis === "usaha" ? "Dadu x" + K.CONFIG.usaha[v.milik.filter(function (x, t) { return x && x.p === m.p && !x.g && K.PETAK[t].jenis === "usaha"; }).length - 1] : "Sewa " + K.sewa(v, i, 7);
    }
    return p.jenis === "iuran" ? "Bayar " + p.bayar : p.jenis === "kabar" || p.jenis === "titipan" ? "Kartu" : p.jenis === "mulai" ? "Upah " + K.CONFIG.upah : p.jenis === "kabut" ? "Tertahan" : "Aman";
  }
  // daftar petak yang tampak: bidak fokus di paling kanan, petak di depannya ke kiri
  function jendela(pos, n) { var a = [], i; for (i = n - 1; i >= 0; i--) a.push((pos + i) % K.N); return a; }
  // o = { W, tinggi (tinggi pemandangan di atas deret petak), pos (petak paling kanan), n, tuju: { petak: jumlah langkah }, dadu, fokus, aku }
  function dekat(v, o) {
    var S = Adegan(), W = o.W, Hb = o.tinggi, n = o.n, LW = W / n, d = "", urut = jendela(o.pos, n), per = perPetak(v), H = Hb + DALAM + 15, sk = (W - 14) / 250, tuju = o.tuju || {};
    urut.forEach(function (i, k) {
      var p = K.PETAK[i], m = v.milik[i], c = warnaPetak(p), x = k * LW, cx = x + LW / 2, sudut = i % 10 === 0, brs = baris(p.nama, Math.floor((LW - 4) / 6.6)), terang = sudut || (p.jenis === "lapak" && GELAP[p.k]), yd = DALAM - KAKI - 5, ket = ketPetak(v, i, o), punya = m && !m.g;
      d += kot(x, 0, LW, DALAM, sudut ? "#1F6248" : campur(c, KRIM, p.jenis === "lapak" ? .78 : .5));
      if (m) d += kot(x + 3, KEPALA + 3, LW - 6, DALAM - KAKI - KEPALA - 6, campur(KRIM, P[m.p], .18), ' stroke="' + P[m.p] + '" stroke-width="3"' + (m.g ? ' stroke-dasharray="5 4"' : ""));
      d += kot(x, 0, LW, KEPALA, c, GA.g);
      brs.forEach(function (b, j) { d += teks(cx, KEPALA / 2 + 5 - (brs.length - 1) * 7.5 + j * 15, 14, b, terang ? "#FFF6E0" : INK, ' data-muat="' + f(LW - 6) + '"'); });
      d += kot(x, DALAM - KAKI, LW, KAKI, punya ? P[m.p] : sudut ? "#E5B954" : KRIM, GA.gk) + teks(cx, DALAM - 5.5, 14, ket, punya ? "#FFFFFF" : INK, ' data-muat="' + f(LW - 6) + '"');
      if (p.jenis === "lapak") S.taruh(yd, '<g opacity="' + (m && m.g ? .5 : 1) + '">' + (m && m.t ? lapak(S, cx, yd, m.p, m.t, Math.min(40, LW - 20)) : (m ? bendera(S, cx + 16, yd - 2, m.p) : "") + papanTanda(S, cx - (m ? 5 : 0), yd - 4, IKON_K[p.k], c)) + "</g>");
      else if (p.jenis === "dermaga") { d += '<path d="M' + f(x) + " " + (KEPALA + 8) + "q" + f(LW / 8) + "-5 " + f(LW / 4) + " 0t" + f(LW / 4) + " 0 " + f(LW / 4) + " 0 " + f(LW / 4) + " 0v" + (DALAM - KAKI - KEPALA - 8) + "h-" + f(LW) + 'z" fill="#6FC0D8"/>'; S.taruh(yd - 2, dermaga(S, cx, yd - 2, Math.min(40, LW - 20)) + (m ? bendera(S, cx - LW / 2 + 9, yd, m.p) : "")); }
      else if (p.nama === "Karavan Teh") S.taruh(yd, kecil(S, cx, yd, .8, function () { return karavan(S, cx - 29, yd); }) + (m ? bendera(S, cx - LW / 2 + 8, yd + 2, m.p) : ""));
      else if (p.jenis === "usaha") { d += '<path d="M' + f(x) + " " + (KEPALA + 8) + "q" + f(LW / 8) + "-5 " + f(LW / 4) + " 0t" + f(LW / 4) + " 0 " + f(LW / 4) + " 0 " + f(LW / 4) + " 0v" + (DALAM - KAKI - KEPALA - 8) + "h-" + f(LW) + 'z" fill="#6FC0D8"/>' + perahu(f(cx), yd - 12, 1.15, m ? P[m.p] : "#8A5A30"); }
      else if (p.jenis === "iuran") d += '<ellipse cx="' + f(cx) + '" cy="' + (yd - 16) + '" rx="21" ry="15" fill="#FFF6E0" opacity=".7"/>' + ikon("keping", cx, yd - 18, 28, INK);
      else if (p.jenis === "kabar") S.taruh(yd, papanTanda(S, cx, yd - 3, "kabar", "#F2B544", "#C1272D"));
      else if (p.jenis === "titipan") S.taruh(yd, bungkusan(S, cx, yd - 3));
      else d += '<circle cx="' + f(cx) + '" cy="' + (yd - 20) + '" r="21" fill="#174D38" stroke="#E5B954" stroke-width="1.5"/>' + (i ? ikon(IKON_J[p.jenis], cx, yd - 20, 28, "#FFEBC2") : '<path transform="translate(' + f(cx) + " " + (yd - 20) + ') rotate(180)" d="M-14-4.500h13v-6.500l14 11-14 11v-6.500h-13z" fill="#F5BE3B"' + tinta(2) + "/>");
      d += kot(x, 0, LW, DALAM, "none", GA.g);
      if (tuju[i]) d += sorot(x + 2, 2, LW - 4, DALAM - 4, 4);
      // jalan di atas petak: panah arah jalan sudah ada di pemandangan; di sudut ditambah tanda belok
      d += sudut ? '<path transform="translate(' + f(cx) + ' -11)" d="M9 6V1q0-6-7-6h-9m5-5l-5 5 5 5" fill="none" stroke="#8E2331" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' : "";
      (per[i] || []).forEach(function (q, j) { var e = (j - ((per[i].length - 1) / 2)) * Math.min(20, (LW - 20) / per[i].length); S.taruh(-7.5 + (q === o.fokus ? .2 : 0), '<g class="jk-bidak' + (q === o.fokus ? " jk-fokus" : "") + '">' + pion(S, cx + e, -8, q, q === o.fokus ? 1.12 : .95, q === o.fokus ? "#FFE845" : KRIM) + "</g>"); });
      // angka langkah di pojok kiri atas petak tujuan, supaya tidak menutup bidak
      if (tuju[i]) S.taruh(900, '<g transform="translate(' + f(x + 13) + ' -4)"><circle r="12.5" fill="#FFE845"' + GA.g + "/>" + teks(0, 5.5, 15, tuju[i], INK) + "</g>");
    });
    // pemandangan tengah papan di belakang deret petak, dasarnya tepat di tepi atas petak
    var latar = '<g transform="translate(' + f((W - 250 * sk) / 2 - 50 * sk) + " " + f(-276 * sk) + ") scale(" + f(sk * 100) / 100 + ')">' + tengahJadi(o.dadu) + "</g>", ps = Hb >= 190 ? .256 : .2;
    return '<svg class="jk-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f(W) + " " + H + '" width="' + f(W) + '" height="' + H + '" aria-hidden="true"><g transform="translate(0 ' + Hb + ')">' + kot(-4, -Hb - 4, W + 8, Hb + 4, "#8E2331") + latar +
      kot((W - 250 * sk) / 2, -230 * sk, 250 * sk, 230 * sk, "none", GA.gb) + poli([[-4, DALAM, 0], [W + 4, DALAM, 0], [W + 4, DALAM, -13], [-4, DALAM, -13]], "#6A1622", GA.g) + d + S.jadi() + "</g>" +
      '<rect x="6" y="6" width="' + f((BW + 12) * ps + 12) + '" height="' + f((BH + 12) * ps + 12 + (Hb >= 190 ? 22 : 0)) + '" rx="10" fill="#FFFBF0"' + GA.gk + "/>" + petaKecil(v, f(12 + 6 * ps), f(12 + 6 * ps), ps, urut) + sore("jk-sore-d", f(W), H) + "</svg>";
  }

  g.JuraganGambarKlasik = { WARNA: WARNA, P: P, LAMBANG: LAMBANG, DALAM: DALAM, seluruh: seluruh, dekat: dekat, jendela: jendela, ketPetak: ketPetak, warnaPetak: warnaPetak, ikonPetak: ikonPetak,
    tokoh: function (p) { return '<svg viewBox="-19 -34 40 38" aria-hidden="true">' + tokoh(p) + "</svg>"; } };
})(window);
