/* Juragan Mahakam: tiga papan 2D pilihan (kelompok tampilan "Papan" di juragan.js). Dimuat hanya kalau salah satunya dipakai.
   JuraganPapan2D.gambar(dunia, v, o) = satu SVG 400 x 400 berisi papan cincin 24 petak. dunia: "maket" | "pasar" | "buku". v = keadaan yang
   terlihat (inti.js). o = { dadu: [a, b], awal }. Bidak TIDAK digambar di sini: juragan.js menaruhnya di atas gambar lewat tempatBidak().
   Semua benda dari kode dengan satu proyeksi miring: lantai tegak lurus, tinggi z digambar ke atas agak ke kiri. Tampilan saja:
   tidak ada aturan di berkas ini. Angka harga digambar paling akhir supaya tidak pernah tertutup bangunan atau hiasan. */
(function (g) {
  "use strict";
  var I = g.JuraganInti, A = g.JuraganGambar, INK = "#2B1A12", KRIM = "#FFF6E0", CW = 50, CH = 46, BW = 350, BH = 322, SK = 1.06, OX = 14.5, OY = 36, FS = 17.5;
  var HX = -.14, SX = .95, SY = -.3; // HX: condong tinggi; SX,SY: arah bayangan sore per satuan tinggi
  var P = ["#C1272D", "#1F55A8", "#B06A10", "#6B3FA0"], PM = ["#FF6A55", "#5AA2FF", "#FFA63D", "#B98AFF"], LAMBANG = ["daun", "teko", "cangkir", "lampion"], BARANG = ["teh", "kain", "gula", "ikan"];
  var IKON = { 1: "kebun", 3: "danau", 5: "pulau", 7: "jembatan", 9: "tepian", 11: "tenun", 13: "pagi", 15: "malam", 17: "ketupat", 19: "nelayan", 21: "bakau", 23: "delta" };
  var KW = ["#5DB25A", "#35B0B0", "#EC6A9E", "#F5BE3B"], KT = ["#EAF4DA", "#DDF1EE", "#FCE4EA", "#FDF0CC"];
  function sel(t) { return t <= 6 ? [6 - t, 6] : t <= 12 ? [0, 12 - t] : t <= 18 ? [t - 12, 0] : [6, t - 18]; }
  function f(n) { return String(Math.round(n * 10) / 10); }
  function acak(b) { return function () { b = b * 16807 % 2147483647; return b / 2147483647; }; }
  function campur(a, b, k) { var h = "#", i, x, y; for (i = 1; i < 7; i += 2) { x = parseInt(a.substr(i, 2), 16); y = parseInt(b.substr(i, 2), 16); h += ("0" + Math.round(x + (y - x) * k).toString(16)).slice(-2); } return h; }
  function tinta(w, c) { return ' stroke="' + (c || INK) + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"'; }
  function pt(x, y, z) { z = z || 0; return f(x + HX * z) + " " + f(y - z); }
  function jalur(p) { return p.map(function (q) { return pt(q[0], q[1], q[2]); }).join("L"); }
  function poli(p, isi, garis) { return '<path d="M' + jalur(p) + 'z" fill="' + isi + '"' + (garis || "") + "/>"; }
  function garisP(p, garis) { return '<path d="M' + jalur(p) + '" fill="none"' + garis + "/>"; }
  function teks(x, y, s, isi, warna, lain) { return '<text x="' + f(x) + '" y="' + f(y) + '" font-size="' + s + '" font-weight="700" text-anchor="middle" fill="' + warna + '"' + (lain || "") + ">" + isi + "</text>"; }
  function ikonWarna(n, x, y, w, isi, garis, sela, tebal) { return '<svg x="' + f(x) + '" y="' + f(y) + '" width="' + w + '" height="' + w + '" viewBox="0 0 24 24" overflow="visible" style="color:' + garis + ";fill:" + isi + ";stroke:" + garis + ";stroke-width:" + tebal + ";stroke-linejoin:round;--sela:" + sela + '"><use href="#jm-' + n + '"/></svg>'; }
  function isiSvg(s) { return s.replace(/^<svg[^>]*>|<\/svg>$/g, ""); }
  function bulat(x, y, z, r, isi, garis) { return '<circle cx="' + f(x + HX * z) + '" cy="' + f(y - z) + '" r="' + r + '" fill="' + isi + '"' + (garis || "") + "/>"; }
  function angka(v, t) { return v.lapak[t] ? I.jajan(v, t) : I.harga(t, 1); }
  function sama(c) { return c; }
  function mati(v, t) { var l = v.lapak[t], k = I.TEMPAT[t].kawasan; return !!l && (l.g || (v.efek || []).some(function (e) { return e.jenis === "tutup" && e.kawasan === k; })); }
  function harga(t, x, y, isi, warna) { return '<text class="jd-harga" data-t="' + t + '" x="' + f(x) + '" y="' + f(y) + '" font-size="' + FS + '" font-weight="700" text-anchor="middle" fill="' + warna + '">' + isi + "</text>"; }
  function gerbang(k, x, y, warna, tulisan) { var n = I.KAWASAN[k].nama; if (!tulisan) n = n.toUpperCase(); return '<text class="jd-nama" x="' + x + '" y="' + y + '" font-size="' + FS + '" text-anchor="middle" fill="' + warna + '"' + (tulisan ? ' font-family="Kaushan Script" font-weight="400"' : ' font-weight="700"') + (n.length > 4 ? ' textLength="44" lengthAdjust="spacingAndGlyphs"' : "") + ">" + n + "</text>"; }
  // petak sudut = dermaga pertama tiap kawasan: nama kawasan, arah jalan, jangkar
  function sudut(t, X, Y, warna, isi, garis, alas, tulisan) { var k = t / 6; return gerbang(k, X + 25, Y + 20, warna, tulisan) + '<path transform="translate(' + (X + 15.5) + " " + (Y + 33.5) + ") rotate(" + [180, -90, 0, 90][k] + ') scale(.5)" d="M-14-4.500h13v-6.500l14 11-14 11v-6.500h-13z" fill="' + isi + '"' + garis + "/>" + ikonWarna("dermaga", X + 27.5, Y + 26, 15, warna, warna, alas, 0); }
  function bungkus(t, h) { return '<g class="jd-benda" data-t="' + t + '" style="--i:' + t + '">' + h + "</g>"; }
  // kawasan ramai: untaian lampion di tepi dalam sisinya
  function lampionRamai(v, pendarId) {
    var h = "", k, i, q;
    for (k = 0; k < 4; k++) if (I.ramai(v, k)) {
      h += '<path d="M' + [[300, 276, 50, 276], [50, 276, 50, 46], [50, 46, 300, 46], [300, 46, 300, 276]][k].join(" ").replace(/^(\S+ \S+) /, "$1L") + '" fill="none" stroke="#2B1A12" stroke-width=".9" opacity=".7"/>';
      for (i = 0; i <= 5; i++) { q = k === 0 ? [300 - i * 50, 276] : k === 1 ? [50, 276 - i * 46] : k === 2 ? [50 + i * 50, 46] : [300, 46 + i * 46];
        h += (pendarId ? cahaya(pendarId, q[0], q[1], 14, .8) : "") + '<ellipse cx="' + q[0] + '" cy="' + q[1] + '" rx="3.600" ry="4.400" fill="#E8433F" stroke="#2B1A12" stroke-width=".9"/><path d="M' + (q[0] - 2) + " " + (q[1] - 4.6) + "h4M" + (q[0] - 2) + " " + (q[1] + 4.6) + 'h4" stroke="#F2B544" stroke-width="1.600" stroke-linecap="round"/>'; }
    }
    return h;
  }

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

  /* ---------- adegan: kumpulan benda berdiri + bayangannya, diurutkan dari belakang ke depan ---------- */
  function Adegan(G) {
    var S = { G: G, benda: [], bayang: [], tulis: [] };
    S.bay = function (x, y, w, d, h) { var a = SX * h, b = SY * h; S.bayang.push('<path d="M' + [x, y + d, x + w, y + d, x + w + a, y + d + b, x + w + a, y + b, x + a, y + b, x, y].map(f).join(" ") + 'z"/>'); };
    S.bayGaris = function (x, y, h, tebal) { S.bayang.push('<path d="M' + f(x) + " " + f(y) + "l" + f(SX * h) + " " + f(SY * h) + '" stroke="' + G.cb + '" stroke-width="' + tebal + '" stroke-linecap="round"/>'); };
    S.kotak = function (x, y, w, d, z, h, c) { // x,y = sudut belakang-kiri di lantai; c = warna dasar atau [atas, depan, samping]
      var ct = c.pop ? c : [campur(c, "#FFFFFF", .32), c, campur(c, "#4A2A1C", .34)], t = z + h;
      return poli([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]], G.w(ct[2]), G.g) + poli([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]], G.w(ct[1]), G.g) + poli([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]], G.w(ct[0]), G.g);
    };
    S.muka = function (x, y, z, isi) { return '<g transform="matrix(1 0 ' + f(-HX) + " 1 " + pt(x, y, z) + ')">' + isi + "</g>"; }; // gambar 2D di bidang yang menghadap depan
    S.tenda = function (xa, xb, ya, za, yb, zb, c1, c2, n, L) {
      var h = "", i, x, x2, lw = (xb - xa) / n, c;
      for (i = 0; i < n; i++) { x = xa + lw * i; x2 = x + lw; c = L(i % 2 ? c2 : c1); h += poli([[x, ya, za], [x2, ya, za], [x2, yb, zb], [x, yb, zb]], c, G.gk) + poli([[x, yb, zb], [x2, yb, zb], [x2, yb, zb - 3.5], [x, yb, zb - 3.5]], campur(c, "#4A2A1C", .16), G.gk); }
      return poli([[xb, ya, za], [xb, yb, zb], [xb, yb, zb - 3.5]], L(campur(c1, "#4A2A1C", .4)), G.gk) + h;
    };
    S.taruh = function (y, svg) { S.benda.push([y, svg]); };
    S.jadi = function () { S.benda.sort(function (a, b) { return a[0] - b[0]; }); return '<g opacity="' + G.bay + '" fill="' + G.cb + '">' + S.bayang.join("") + "</g>" + S.benda.map(function (b) { return b[1]; }).join(""); };
    return S;
  }
  function roda(S, x, y, r) { return bulat(x, y, r, r, "#3A2A22", S.G.g) + bulat(x, y, r, r * .32, "#F2B544"); }
  function rumah(S, x0, y, w, d, hd, r, dinding, atap, L) { // dinding + atap pelana, bubungan sejajar depan
    var G = S.G, yb = y - d;
    S.bay(x0 - 2, yb - 2, w + 4, d + 4, hd + r - 2);
    return S.kotak(x0, yb, w, d, 0, hd, dinding) + poli([[x0 + w, y, hd], [x0 + w, yb, hd], [x0 + w, y - d / 2, hd + r]], G.w(campur(dinding, "#4A2A1C", .34)), G.g) +
      poli([[x0 - 2.5, y + 2.5, hd - 2], [x0 + w + 2.5, y + 2.5, hd - 2], [x0 + w + 2.5, y - d / 2, hd + r], [x0 - 2.5, y - d / 2, hd + r]], L(atap), G.g) + garisP([[x0 - 1, y - d / 4 + 1.2, hd + r / 2 - 1], [x0 + w + 2, y - d / 4 + 1.2, hd + r / 2 - 1]], tinta(.9, campur(L(atap), "#2B1A12", .45)));
  }
  function lapak(S, x, y, p, t, w, mati) { // x tengah, y tepi depan di lantai
    var G = S.G, W = G.w, L = G.malam && !mati ? sama : W, cp = G.P[p], x0 = x - w / 2, kr = G.malam ? "#FFEDC4" : KRIM, h = "", i, e, hd, jd = G.malam && !mati ? "#FFD35E" : W("#7CC4C0"), kayu = W("#8A4A1E");
    if (t === 1) {
      S.bay(x0 - 2, y - 12, w + 4, 15, 28);
      h = S.kotak(x0, y - 10, w, 10, 4, 11, "#E2B777") + S.muka(x0, y, 15, '<path d="M2 2.5h' + (w - 4) + 'v6H2z" fill="' + L(cp) + '"' + G.gk + "/>");
      for (i = 0; i < 3; i++) h += bulat(x + (i - 1) * 7, y - 5, 16.5, 2.8, L(["#E8433F", "#F2B544", "#4FA64A"][i]), G.gk);
      h += roda(S, x0 + 6, y + .5, 4.3) + roda(S, x0 + w - 6, y + .5, 4.3) + garisP([[x0 + 1, y, 15], [x0 + 1, y, 26]], G.g) + garisP([[x0 + w - 1, y, 15], [x0 + w - 1, y, 26]], G.g) + S.tenda(x0 - 2, x0 + w + 2, y - 12, 31, y + 4, 25, cp, kr, 5, L);
      e = [x, y - 4, 28.5];
    } else {
      hd = t === 2 ? 17 : 25;
      h = rumah(S, x0, y, w, 13, hd, 11, G.malam ? "#E9D2A8" : "#FFF0CF", cp, L);
      h += S.muka(x0, y, hd, '<path d="M' + f(w / 2 - 4) + " " + (hd - 12) + 'h8v12h-8z" fill="' + kayu + '"' + G.gk + '/><path d="M3 ' + (hd - 11.5) + "h" + f(w / 2 - 9) + "v6.5H3zM" + f(w / 2 + 6) + " " + (hd - 11.5) + "h" + f(w / 2 - 9) + 'v6.5h-' + f(w / 2 - 9) + 'z" fill="' + jd + '"' + G.gk + "/>" +
        (t === 3 ? '<path d="M0 11.500h' + w + '"' + G.gk + '/><path d="M' + [w / 2 - 9.5, w / 2 - 2.5, w / 2 + 4.5].map(function (a) { return f(a) + " 3h5v6h-5z"; }).join("M") + '" fill="' + jd + '"' + G.gk + "/>" : ""));
      h += S.tenda(x0 + 1.5, x0 + w - 1.5, y, hd - 12, y + 4.5, hd - 15, kr, cp, 4, L);
      if (t === 3) h += garisP([[x, y - 6.5, hd + 11], [x, y - 6.5, hd + 20]], G.g) + poli([[x, y - 6.5, hd + 20], [x + 9, y - 6.5, hd + 17.5], [x, y - 6.5, hd + 15]], L(cp), G.gk);
      e = [x, y - 2, hd + 5];
    }
    h += bulat(e[0], e[1], e[2], 4.6, kr, G.gk) + ikonWarna(LAMBANG[p], e[0] + HX * e[2] - 3.6, e[1] - e[2] - 3.6, 7.2, INK, INK, kr, 0);
    return h;
  }
  function lapakWarna(S, x, y, warna, w) { var G = S.G, p0 = G.P, h; G.P = [warna]; h = lapak(S, x, y, 0, 1, w); G.P = p0; return h; }
  function dermaga(S, x, y, k, w) {
    var G = S.G, x0 = x - w / 2, h, i;
    S.bay(x0, y - 10, w, 10, 5); S.bay(x0 + 2, y - 9, 9, 8, 12);
    h = S.kotak(x0, y - 10, w, 10, 0, 4, "#C98A4B"); for (i = 6; i < w; i += 6) h += garisP([[x0 + i, y - 10, 4], [x0 + i, y, 4]], tinta(.8, G.w("#7A4A26")));
    return h + S.kotak(x0 + 2, y - 9, 9, 8, 4, 8, "#B7743A") + S.kotak(x0 + w - 5, y - 4, 3, 3, 4, 6, "#5B3A28") + garisP([[x + 6, y - 5, 4], [x + 6, y - 5, 14]], G.g) +
      S.muka(x - 1, y - 5, 27, '<rect width="14" height="13.5" rx="2" fill="' + G.w(KRIM) + '"' + G.gk + "/>" + ikonWarna(BARANG[k], 1.2, 1, 11.6, G.w(KW[k]), G.w(INK), G.w(KRIM), 1));
  }
  function kabar(S, x, y) {
    var G = S.G; S.bay(x - 11, y - 4, 22, 3, 27);
    return S.kotak(x - 8, y - 7, 16, 7, 0, 3, "#B7743A") + S.kotak(x - 11, y - 4.5, 22, 2.5, 3, 24, [KRIM, KRIM, "#D9C7A0"]) + S.muka(x - 11, y - 2, 27, '<rect x="2.5" y="2.5" width="17" height="19" rx="2" fill="none" stroke="' + G.w("#C1272D") + '" stroke-width="1.2" stroke-dasharray="2.5 2"/>' + teks(11, 18.5, 18, "?", G.w("#C1272D")));
  }
  function lahan(S, x, y, t, k) { // tanah belum bertuan: papan penanda berdiri
    var G = S.G; S.bay(x - 9, y - 2, 18, 2, 25);
    return garisP([[x - 6, y - 1, 0], [x - 6, y - 1, 9]], G.g) + garisP([[x + 6, y - 1, 0], [x + 6, y - 1, 9]], G.g) + S.kotak(x - 9, y - 2, 18, 2, 8, 17, [KRIM, KRIM, "#D9C7A0"]) + S.muka(x - 9, y, 25, ikonWarna(IKON[t], 1.5, 1, 15, G.w(KW[k]), G.w(INK), G.w(KRIM), 1));
  }
  /* ---------- letak bidak: kaki selalu di jalan dalam, tidak pernah di atas petak, supaya angka harga tetap terlihat ---------- */
  function letakPion(t) { // [x, y, arah jajar x, arah jajar y] dalam satuan papan cincin
    var c = sel(t), xc = c[0] * CW + 25, yc = c[1] * CH + 23;
    if (t % 6 === 0) return [c[0] ? 279 : 69, c[1] ? 271 : 82, c[0] ? -.7 : .7, c[1] ? -.7 : .7];
    if (c[1] === 6 || c[1] === 0) return [175 + (xc - 175) * .86, c[1] ? 267 : 82, 1, 0];
    return [c[0] ? 278 : 68, 174 + (yc - 161) * .8, 0, 1];
  }
  function ke400(x, y) { return [OX + x * SK, OY + y * SK]; }
  function jalan(t) { var a = letakPion(t); return ke400(a[0], a[1]); }
  // kaki bidak p dari daftar posisi semua bidak: yang sepetak berjajar di jalan, dan barisnya digeser supaya tidak keluar dari jalan
  function tempatBidak(pos, p) {
    var t = pos[p], a = letakPion(t), satu = [], i, n, e, h, x = a[0], y = a[1];
    for (i = 0; i < pos.length; i++) if (pos[i] === t) satu.push(i);
    n = satu.length; i = satu.indexOf(p); h = (n - 1) * 11;
    if (t % 6 === 0) { x += a[2] * i * 20; y += a[3] * i * 20; }
    else { e = (i - (n - 1) / 2) * 22; if (a[2]) x = Math.min(280 - h, Math.max(69 + h, x)) + e; else y = Math.min(270 - h, Math.max(84 + h, y)) + e; }
    return ke400(x, y);
  }
  function kotak(t) { var c = sel(t); return [(OX + c[0] * CW * SK) / 4, (OY + c[1] * CH * SK) / 4, CW * SK / 4, CH * SK / 4]; } // kiri, atas, lebar, tinggi dalam persen
  function tengah(t) { var c = sel(t); return ke400(c[0] * CW + 25, c[1] * CH + 23); }
  function sisi(t) { var c = sel(t); return c[1] === 6 ? 0 : c[1] === 0 ? 2 : c[0] === 0 ? 1 : 3; } // 0 bawah, 1 kiri, 2 atas, 3 kanan
  function bidak(dunia, p) {
    var tepi = dunia === "buku" ? PUTIH : dunia === "pasar" ? "#FFF3D0" : KRIM, c = dunia === "pasar" ? PM[p] : P[p];
    return '<svg viewBox="-22 -38 44 48" aria-hidden="true"><ellipse cx="5" cy="3.500" rx="13" ry="4.500" fill="#1A0E08" opacity=".32"/>' +
      (dunia === "buku" ? '<path d="M-10 0l2.500 4.200h15l2.500-4.200z" fill="#F6EBD0" stroke="#CDB88E" stroke-width=".7"/>' : '<ellipse cx="0" cy="3.500" rx="12" ry="5.400" fill="' + campur(c, "#2B1A12", .45) + '"' + G0 + '/><ellipse cx="0" cy="1" rx="12" ry="5.400" fill="' + c + '"' + G0 + "/>") +
      '<g transform="translate(0 -1)">' + tepiTokoh(p, tepi, 5.5) + tokoh(p) + "</g></svg>";
  }
  function pohon(S, x, y, s, c) {
    var G = S.G; S.bayGaris(x + 3, y, 19 * s, 13 * s);
    S.taruh(y, garisP([[x, y, 0], [x, y, 9 * s]], tinta(4.4 * s)) + garisP([[x, y, 0], [x, y, 9 * s]], tinta(2 * s, G.w("#A8703A"))) + bulat(x, y, 15 * s, 8.5 * s, G.w(c || "#4FA64A"), G.g) + bulat(x - 2.5 * s, y, 18 * s, 3.2 * s, G.w(campur(c || "#4FA64A", "#FFFFFF", .3))));
  }
  function kelapa(S, x, y, s) {
    var G = S.G, w = G.w; S.bayGaris(x + 2, y, 28 * s, 5 * s); S.bayang.push('<ellipse cx="' + f(x + SX * 30 * s) + '" cy="' + f(y + SY * 30 * s) + '" rx="' + f(13 * s) + '" ry="' + f(6 * s) + '"/>');
    S.taruh(y, '<g transform="translate(' + f(x) + " " + f(y) + ") scale(" + s + ')"><path d="M0 0c3-10 2-20-1-28" fill="none"' + tinta(6) + '/><path d="M0 0c3-10 2-20-1-28" fill="none" stroke="' + w("#A8703A") + '" stroke-width="3" stroke-linecap="round"/><path d="M-1-28c-8-6-16-3-18 5 6-4 12-4 18-5zM-1-28c8-6 16-3 18 5-6-4-12-4-18-5zM-1-28c-6-9-14-9-18-3 7-1 12 0 18 3zM-1-28c5-10 13-10 18-5-7 0-12 1-18 5z" fill="' + w("#4FA64A") + '"' + G.gk + '/><circle cx="-3" cy="-26" r="2.3" fill="' + w("#C98A4B") + '"' + G.gk + '/><circle cx="2" cy="-25.5" r="2.3" fill="' + w("#C98A4B") + '"' + G.gk + "/></g>");
  }
  function jembatan(S, xa, xb, y, d) {
    var G = S.G, n = 10, c = G.malam ? "#F6B73C" : "#F0A02E", zt = 11, lw = xb - xa, i, u, bt = G.w("#D8CBB2");
    function busur(yy) { var a = [], s = ""; for (i = 0; i <= n; i++) { u = i / n; a.push([xa + lw * u, yy, zt + 1 + 96 * u * (1 - u)]); }
      for (i = 0; i <= n; i++) s += garisP([[a[i][0], yy, zt], a[i]].concat(i < n ? [[a[i + 1][0], yy, i % 2 ? a[i + 1][2] : zt]] : []), tinta(1.5, c));
      return garisP(a, tinta(4.6)) + s + garisP(a, tinta(2.4, c)); }
    S.bay(xa - 4, y - d, lw + 8, d, zt);
    return S.kotak(xa + lw * .24, y - d + 1, 8, d - 2, 0, 8, bt) + S.kotak(xb - lw * .24 - 8, y - d + 1, 8, d - 2, 0, 8, bt) + busur(y - d) + S.kotak(xa - 4, y - d, lw + 8, d, 8, 3, ["#7A665C", "#9A8478", "#4E3E36"]) + garisP([[xa, y - d / 2, zt], [xb, y - d / 2, zt]], ' stroke="#FFF6E0" stroke-width="1.2" stroke-dasharray="4 4"') + busur(y);
  }
  function karavan(S, x0, y) { // badan marun, pita atap hijau, bingkai emas; 58 x 22, y = tepi depan
    var G = S.G, w = 58, d = 15, m = G.malam, bd = "#6E1C26", c = pt(x0 + 47, y - 6, 32).split(" ");
    S.bay(x0 - 2, y - d - 2, w + 4, d + 4, 33); S.bay(x0 + 8, y - d / 2 - 1, 34, 2, 52);
    return garisP([[x0 + w, y - d / 2, 7], [x0 + w + 11, y - d / 2, 3]], tinta(3)) + S.kotak(x0, y - d, w, d, 5, 23, bd) +
      S.muka(x0, y, 28, '<path d="M0 17h58v6H0z" fill="' + G.w("#571520") + '"' + G.gk + '/><path d="M1.500 1.500h55v20h-55z" fill="none" stroke="#C9A24B" stroke-width="1.300"/><path d="M9 4h34v12H9z" fill="' + (m ? "#FFCF5C" : "#8FC7C2") + '"' + G.g + '/><path d="M4 4h5v12H4zM43 4h5v12h-5z" fill="' + G.w("#1F5B43") + '"' + G.gk + '/><path d="M11 10h30"' + G.gk + '/><path d="M14 10v-3.5h4V10M21 10v-3.5h4V10M31 10v-3.5h4V10" fill="#C1272D"' + G.gk + "/>") +
      S.kotak(x0 + 7, y, 38, 3.5, 16, 1.5, "#B7743A") + S.muka(x0 + 7, y + 3.5, 21.5, '<path d="M7 0l-1-4.500h5L10 0zM17 0l-1-4.500h5L20 0zM27 0l-1-4.500h5L30 0z" fill="#D98B4A"' + G.gk + "/>") +
      roda(S, x0 + 15, y + .5, 5.5) + roda(S, x0 + w - 15, y + .5, 5.5) + S.kotak(x0 - 2, y - d - 1.5, w + 4, d + 3, 28, 4, ["#1E7A4C", "#0E4D32", "#0A3323"]) +
      garisP([[x0 + 12, y - d / 2, 33], [x0 + 12, y - d / 2, 36]], G.g) + garisP([[x0 + 38, y - d / 2, 33], [x0 + 38, y - d / 2, 36]], G.g) + S.kotak(x0 + 8, y - d / 2 - 1, 34, 2, 35, 17, "#174D38") +
      S.muka(x0 + 8, y - d / 2 + 1, 52, '<rect x="1.800" y="1.800" width="30.400" height="13.400" fill="none" stroke="#E5B954" stroke-width=".8"/><image href="../../assets/koi/dua-koi.webp" x="5" y="2.500" width="24" height="12" preserveAspectRatio="xMidYMid meet"/>') +
      bulat(x0 - 1, y + 3, 20, 3.6, "#E8433F", G.gk) + bulat(x0 + w + 1, y + 3, 20, 3.6, "#E8433F", G.gk) + '<g transform="translate(' + c[0] + " " + c[1] + ') scale(.62)">' + KUCING + "</g>";
  }
  function bianglala(S, x, y, r) {
    var G = S.G, cx = x + HX * (r + 7), cy = y - r - 7, h, i, a, w = ["#E8433F", "#F2B544", "#35B0B0", "#EC6A9E"];
    S.bayGaris(x, y, 2 * r + 4, 9); S.bayang.push('<ellipse cx="' + f(x + SX * (r + 8)) + '" cy="' + f(y + SY * (r + 8)) + '" rx="' + f(r * .95) + '" ry="' + f(r * .42) + '" transform="rotate(-17 ' + f(x + SX * (r + 8)) + " " + f(y + SY * (r + 8)) + ')"/>');
    h = garisP([[x - 10, y, 0], [x, y, r + 7], [x + 10, y, 0]], tinta(4.4)) + garisP([[x - 10, y, 0], [x, y, r + 7], [x + 10, y, 0]], tinta(2, G.malam ? "#C9B38A" : "#FFF3D6")) + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + r + '" fill="none"' + tinta(4.6) + '/><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + r + '" fill="none" stroke="#E8433F" stroke-width="2.2"/>';
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + .2; h += '<path d="M' + f(cx) + " " + f(cy) + "L" + f(cx + Math.cos(a) * r) + " " + f(cy + Math.sin(a) * r) + '"' + tinta(1.1) + "/>"; }
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + .2; h += '<circle cx="' + f(cx + Math.cos(a) * r) + '" cy="' + f(cy + Math.sin(a) * r + 1.5) + '" r="3.2" fill="' + w[i % 4] + '"' + G.gk + "/>"; }
    return h + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="3" fill="#F2B544"' + G.gk + "/>";
  }
  function daduBerdiri(S, x, y, n, m, s) { // x,y = sudut depan-kiri di lantai
    var d = s * .8, t = s * .62; S.bay(x, y - d, s, d, t + 2);
    return S.kotak(x, y - d, s, d, 2, t, ["#FFFDF7", "#F1E6D2", "#CDBFA6"]) + '<svg x="' + f(x + HX * (t + 2)) + '" y="' + f(y - d - t - 2) + '" width="' + s + '" height="' + f(d) + '" viewBox="0 0 40 40" preserveAspectRatio="none">' + isiSvg(A.dadu(n)) + "</svg>" + S.muka(x, y, t + 2, '<svg width="' + s + '" height="' + f(t) + '" viewBox="0 0 40 40" preserveAspectRatio="none" opacity=".75">' + isiSvg(A.dadu(m)).replace(/<rect[^>]*>/, "") + "</svg>");
  }
  function perahu(x, y, s, warna, lampu) { return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><path d="M-19-6c8 4 30 4 38 0-2 8-8 11-19 11S-17 2-19-6z" fill="' + warna + '"' + G0 + '/><path d="M-9-4v-9M9-4v-9"' + GK0 + '/><path d="M-13-12q13-9 26 0z" fill="#F2B544"' + G0 + "/>" + (lampu ? '<circle cx="0" cy="-7" r="3" fill="#FFE9A8"/>' : "") + "</g>"; }
  function pesut(x, y, s, warna, perut) { return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><path d="M-20 4C-16-12 2-18 14-7c3 0 6 1 7 3-2 2-5 2-8 2C4 0-6-2-13 7c0 3-1 5-4 6 0-3-1-5-3-9z" fill="' + warna + '"' + G0 + '/><path d="M12-2C6-1-2-1-8 2" fill="none" stroke="' + perut + '" stroke-width="2" stroke-linecap="round"/><circle cx="13" cy="-6.5" r="1.3" fill="' + INK + '"/><path d="M-2-13l-3-6 8 4z" fill="' + warna + '"' + GK0 + '/><path d="M-26 13q5-4 10 0t10 0M4 6q5-4 10 0t10 0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></g>'; }

  /* ---------- letak isi tiap petak (dipakai maket dan pasar malam) ---------- */
  function tata(t) { // pita harga + titik bangunan
    var c = sel(t), X = c[0] * CW, Y = c[1] * CH;
    if (c[0] === 0 && t % 6) return { X: X, Y: Y, px: X + 22, py: Y, pw: 28, ph: CH, tx: X + 35, ty: Y + CH / 2 + 6.2, bx: X + 10.5, by: Y + CH - 6, w: 19 };
    if (c[0] === 6 && t % 6) return { X: X, Y: Y, px: X, py: Y, pw: 28, ph: CH, tx: X + 14.5, ty: Y + CH / 2 + 6.2, bx: X + CW - 10, by: Y + CH - 6, w: 18 };
    return { X: X, Y: Y, px: X, py: Y + CH - 16, pw: CW, ph: 16, tx: X + 25, ty: Y + CH - 2.4, bx: X + 25, by: Y + CH - 26, w: 31 };
  }
  function isiPetak(S, v, t, nyala) { // benda berdiri di petak; nyala = pembungkus untuk benda yang punya lampu (malam)
    var x = I.TEMPAT[t], l = v.lapak[t], a = tata(t), tutup = mati(v, t), h, buat = function () { return x.jenis === "kabar" ? kabar(S, a.X + 25, a.Y + 30) : x.jenis === "dermaga" ? dermaga(S, a.bx, a.by, x.kawasan, a.w) : l ? lapak(S, a.bx, a.by, l.p, l.t, a.w + (l.t === 3 && a.w > 25 ? 3 : 0), tutup) : lahan(S, a.bx, a.by, t, x.kawasan); };
    if (t % 6 === 0) return;
    h = nyala && (x.jenis === "kabar" || (l && !tutup)) ? nyala(buat) : buat();
    S.taruh(x.jenis === "kabar" ? a.Y + 30 : a.by, bungkus(t, tutup ? '<g opacity=".55">' + h + "</g>" : h));
  }


  /* ================= A. Maket yang digambar: papan kayu bertepi marun di meja karavan, matahari sore ================= */
  var GA = { g: tinta(1.5), gk: tinta(1.1), gb: tinta(2.4), w: sama, P: P, bay: .34, cb: "#3A1F1A", tepi: KRIM };
  function ubinA(S, v, t) {
    var x = I.TEMPAT[t], k = x.kawasan, l = v.lapak[t], a = tata(t), X = a.X, Y = a.Y, kot = '<path d="M' + X + " " + Y + "h" + CW + "v" + CH + "h-" + CW + 'z" fill="', h;
    if (t % 6 === 0) return kot + '#174D38"' + GA.g + '/><rect x="' + (X + 3) + '" y="' + (Y + 3) + '" width="' + (CW - 6) + '" height="' + (CH - 6) + '" rx="3" fill="none" stroke="#E5B954" stroke-width="1"/>' + sudut(t, X, Y, KRIM, KW[k], tinta(2), "#174D38");
    if (x.jenis === "kabar") return kot + '#F9D978"' + GA.g + '/><ellipse cx="' + (X + 25) + '" cy="' + (Y + 31) + '" rx="19" ry="11" fill="#FFF6E0" opacity=".6"/>';
    h = kot + KT[k] + '"/>';
    if (x.jenis === "dermaga") h += '<path d="M' + X + " " + (Y + 8) + "q6-4 12.500 0t12.500 0 12.500 0 12.500 0v" + (CH - 8) + "h-" + CW + 'z" fill="#6FC0D8"/><path d="M' + (X + 5) + " " + (Y + 20) + 'q4-3 8 0t8 0" fill="none" stroke="#D5F0F4" stroke-width="1.400" stroke-linecap="round"/>';
    else if (!l) h += '<rect x="' + f(a.bx - a.w / 2) + '" y="' + f(a.by - 12) + '" width="' + a.w + '" height="15" rx="3" fill="' + KW[k] + '" opacity=".3"/><rect x="' + f(a.bx - a.w / 2) + '" y="' + f(a.by - 12) + '" width="' + a.w + '" height="15" rx="3" fill="none" stroke="' + campur(KW[k], INK, .35) + '" stroke-width="1" stroke-dasharray="3 2.500"/>';
    else h += '<path d="M' + (X + 2.5) + " " + (Y + 2.5) + "h" + (CW - 5) + "v" + (CH - 5) + "h-" + (CW - 5) + 'z" fill="' + campur(KT[k], P[l.p], .16) + '" stroke="' + P[l.p] + '" stroke-width="3"/>';
    h += '<path d="M' + a.px + " " + a.py + "h" + a.pw + "v" + a.ph + "h-" + a.pw + 'z" fill="' + KW[k] + '"' + GA.gk + "/>" + (x.jenis === "usaha" ? (S.tulis.push(harga(t, a.tx, a.ty, angka(v, t), INK)), "") : ikonWarna("dermaga", a.tx - 7, a.ty - 12.5, 14, INK, INK, KW[k], 0));
    return h + kot + 'none"' + GA.g + "/>";
  }
  function panah(x, y, r) { return '<path transform="translate(' + x + " " + y + ") rotate(" + r + ')" d="M-4-4.500l5 4.500-5 4.500M1-4.500l5 4.500-5 4.500" fill="none" stroke="#B98A4E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function tengahA(S, o) {
    var h, i, X = CW, Y = CH, G = S.G;
    h = '<g transform="translate(' + X + " " + Y + ')"><path d="M0 0h250v230H0z" fill="#EDCD94"/>';
    for (i = 0; i < 4; i++) h += panah(52 + i * 49, 17, 0) + panah(198 - i * 49, 222, 180) + (i < 3 ? panah(8, 172 - i * 52, -90) + panah(242, 68 + i * 52, 90) : "");
    h += '<path d="M16 34h218v180H16z" fill="#8FCB74"/><path d="M160 34C158 70 182 100 186 128 190 160 172 185 170 214H234V34z" fill="#F3D596"/>' +
      '<path d="M16 34h88C92 70 122 100 114 130 108 160 98 190 96 214H16z" fill="none" stroke="#6FB060" stroke-width="5" opacity=".5"/>' +
      '<path d="M104 34C92 70 122 100 114 130 108 160 98 190 96 214H170C172 185 190 160 186 128 182 100 158 70 160 34z" fill="#37A0C6"/>' +
      '<path d="M106 34C94 70 124 100 116 130 110 160 100 190 98 214" fill="none" stroke="#1E6E96" stroke-width="5" opacity=".55"/><path d="M104 34C92 70 122 100 114 130 108 160 98 190 96 214M170 214C172 185 190 160 186 128 182 100 158 70 160 34"' + ' fill="none"' + GA.gb + "/>" +
      '<path d="M118 50q7-4 14 0t14 0M124 112q7-4 14 0t14 0M150 138q6-4 12 0t12 0M118 160q7-4 14 0t14 0M108 200q7-4 14 0t14 0M142 188q6-4 12 0t12 0" fill="none" stroke="#BDE8EE" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M22 196q3-6 6 0M40 206q3-6 6 0M66 128q3-6 6 0M26 104q3-6 6 0M84 200q3-6 6 0M200 50q3-5 6 0" fill="none" stroke="#4F9A52" stroke-width="1.600" stroke-linecap="round"/>' +
      '<path d="M16 34h218v180H16z" fill="none"' + GA.g + "/>" + perahu(150, 152, .78, "#C1272D") + pesut(132, 196, .7, "#7F95A8", "#E7EEF1") + "</g>";
    // benda berdiri (koordinat papan)
    S.taruh(Y + 62, rumah(S, X + 26, Y + 62, 17, 10, 10, 8, "#FFF0CF", "#E8433F", sama)); S.taruh(Y + 56, rumah(S, X + 52, Y + 56, 15, 10, 9, 8, "#FFF0CF", "#F2B544", sama));
    S.taruh(Y + 60, rumah(S, X + 178, Y + 60, 16, 10, 10, 8, "#FFF0CF", "#35B0B0", sama)); S.taruh(Y + 66, rumah(S, X + 204, Y + 66, 17, 10, 10, 8, "#FFF0CF", "#C1272D", sama));
    pohon(S, X + 82, Y + 60, .95); pohon(S, X + 30, Y + 124, 1.05); pohon(S, X + 72, Y + 136, .85, "#3F9A55"); pohon(S, X + 224, Y + 50, .8, "#3F9A55");
    S.taruh(Y + 98, jembatan(S, X + 46, X + 206, Y + 98, 13));
    S.taruh(Y + 178, karavan(S, X + 28, Y + 178)); kelapa(S, X + 24, Y + 204, .9); kelapa(S, X + 92, Y + 166, .8);
    S.taruh(Y + 124, lapak(S, X + 202, Y + 124, 0, 1, 20)); S.taruh(Y + 132, lapakWarna(S, X + 224, Y + 132, "#1F7A7D", 18));
    S.taruh(Y + 166, bianglala(S, X + 212, Y + 166, 17));
    // tampah dadu
    S.bayang.push('<ellipse cx="' + (X + 208) + '" cy="' + (Y + 190) + '" rx="34" ry="19"/>');
    S.taruh(Y + 176, '<ellipse cx="' + (X + 204) + '" cy="' + (Y + 193) + '" rx="33" ry="18" fill="#8A5A30"' + GA.g + '/><ellipse cx="' + (X + 204) + '" cy="' + (Y + 190) + '" rx="33" ry="18" fill="#C98A4B"' + GA.g + '/><ellipse cx="' + (X + 204) + '" cy="' + (Y + 190) + '" rx="27" ry="13.500" fill="#EBC98F"' + GA.gk + '/><path d="M' + [[-22, -6, 44, 12], [-14, -11, 30, 22], [-24, 2, 40, 9], [22, -6, -44, 12], [14, -11, -30, 22], [24, 2, -40, 9]].map(function (q) { return (X + 204 + q[0]) + " " + (Y + 190 + q[1]) + "l" + q[2] + " " + q[3]; }).join("M") + '" stroke="#C98A4B" stroke-width="1" fill="none"/>');
    if (o.dadu) { S.taruh(Y + 192, daduBerdiri(S, X + 182, Y + 193, o.dadu[0], 6 - o.dadu[0] || 1, 18)); S.taruh(Y + 197, daduBerdiri(S, X + 206, Y + 198, o.dadu[1], 5, 18)); }
    return h;
  }
  function mejaKayu(W, H) {
    var r = acak(11), h = '<defs><linearGradient id="jd-sore" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="#FFD98A" stop-opacity=".42"/><stop offset=".55" stop-color="#FFB45A" stop-opacity=".06"/><stop offset="1" stop-color="#3A1410" stop-opacity=".4"/></linearGradient></defs>', y, i, x;
    for (y = 0, i = 0; y < H; y += 56, i++) { h += '<path d="M0 ' + y + "h" + W + 'v56H0z" fill="' + ["#B9783E", "#AD6D36", "#B27238"][i % 3] + '"/>'; x = 40 + r() * (W - 80); h += '<path d="M' + f(x) + " " + y + 'v56" stroke="#6B3D1E" stroke-width="1.500" opacity=".7"/>';
      for (x = 0; x < 5; x++) h += '<path d="M' + f(r() * W) + " " + f(y + 8 + r() * 40) + "q" + f(20 + r() * 30) + " " + f(r() * 5 - 2.5) + " " + f(50 + r() * 60) + ' 0" fill="none" stroke="#8A5328" stroke-width="1.200" stroke-linecap="round" opacity=".55"/>';
      h += '<path d="M0 ' + y + "h" + W + '" stroke="#6B3D1E" stroke-width="2"/><path d="M0 ' + (y + 2) + "h" + W + '" stroke="#D29A5C" stroke-width="1" opacity=".5"/>'; }
    return h;
  }
  function maket(v, o) {
    var S = Adegan(GA), t, d = "", T = 11, R = 8, h = mejaKayu(o.W, o.H);
    for (t = 0; t < 24; t++) d += ubinA(S, v, t);
    d += tengahA(S, o); for (t = 0; t < 24; t++) isiPetak(S, v, t);
    // papan: bayangan di meja, sisi tebal, bidang atas
    h += '<g transform="translate(' + o.x + " " + o.y + ") scale(" + o.skala + ')">' +
      '<path d="M' + [-R + 6, BH + R + T + 3, BW + R + 4, BH + R + T + 3, BW + R + 26, BH + R - 4, BW + R + 26, -R - 2, BW + R, -R].map(f).join(" ") + 'z" fill="#2A120C" opacity=".38"/>' +
      poli([[BW + R, -R, 0], [BW + R, BH + R, 0], [BW + R, BH + R, -T], [BW + R, -R, -T]], "#4E1019", GA.g) + poli([[-R, BH + R, 0], [BW + R, BH + R, 0], [BW + R, BH + R, -T], [-R, BH + R, -T]], "#6A1622", GA.g) +
      '<path d="M' + -R + " " + (BH + R + 4) + "h" + (BW + 2 * R) + '" stroke="#8E2331" stroke-width="1.200" opacity=".7" transform="translate(1 0)"/>' +
      '<rect x="' + -R + '" y="' + -R + '" width="' + (BW + 2 * R) + '" height="' + (BH + 2 * R) + '" rx="4" fill="#8E2331"' + GA.gb + '/><rect x="' + (-R + 3) + '" y="' + (-R + 3) + '" width="' + (BW + 2 * R - 6) + '" height="' + (BH + 2 * R - 6) + '" rx="2" fill="none" stroke="#F2B544" stroke-width="1.300"/>' +
      d + '<path d="M' + CW + " " + CH + 'h250v230h-250z" fill="none"' + GA.gb + '/><path d="M0 0h' + BW + "v" + BH + 'H0z" fill="none"' + GA.gb + "/>" + S.jadi() + lampionRamai(v) + S.tulis.join("") + "</g>";
    return h + '<path d="M0 0h' + o.W + "v" + o.H + 'H0z" fill="url(#jd-sore)" pointer-events="none" style="mix-blend-mode:soft-light"/>';
  }

  /* ================= C. Pasar malam yang hidup: rakit-rakit di Mahakam, malam gerimis. Cahaya hanya dari lampu lapak, lampion, dan bohlam jembatan ================= */
  var MALAM = ["#8FD67E", "#62D0D2", "#FF93BD", "#FFD35E"], NAVY = "#0C1236";
  function pendar(id, c, a) { return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + c + '" stop-opacity="' + a + '"/><stop offset=".45" stop-color="' + c + '" stop-opacity="' + f(a * .36) + '"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>'; }
  function cahaya(id, x, y, r, a) { return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '" fill="url(#' + id + ')" opacity="' + (a || 1) + '"/>'; }
  function garisAir(x, y, w, warna, a) { return '<path d="M' + f(x) + " " + f(y) + "h" + f(w) + '" stroke="' + warna + '" stroke-width="1.800" stroke-linecap="round" opacity="' + f(a) + '"/>'; }
  function pantulan(r, x, y, w, n, warna, a) { var h = "", i, l; for (i = 0; i < n; i++) { l = w * (1 - i / n * .7) * (.7 + r() * .5); h += garisAir(x - l / 2 + (r() - .5) * 4, y + i * 4.2, l, warna, a * (1 - i / n)); } return h; }
  function orang(x, y, c, badan) { return '<path d="M' + f(x - 2) + " " + f(y) + "v-6.500a2 2 0 0 1 4 0V" + f(y) + 'z" fill="' + badan + '"/><circle cx="' + f(x) + '" cy="' + f(y - 9.6) + '" r="2" fill="#D9A77C"/><path d="M' + f(x + 2.5) + " " + f(y - 4) + 'v-9" stroke="#0A0E2A" stroke-width=".8"/><path d="M' + f(x - 4) + " " + f(y - 12.5) + 'q6.500-7.500 13 0z" fill="' + c + '" stroke="#0A0E2A" stroke-width=".8" stroke-linejoin="round"/>'; }
  function pasar(v, o) {
    var n = v.lapak.filter(function (l) { return l && !l.g; }).length, K = Math.max(.42, .74 - .03 * n), gelap = function (c) { return campur(c, NAVY, K); }, terang = function (c) { return campur(c, "#3A2440", .1); };
    var GC = { g: tinta(1.2, "#080B24"), gk: tinta(.9, "#080B24"), gb: tinta(2, "#080B24"), w: gelap, P: PM, bay: .3, cb: "#03051A", tepi: "#FFF3D0", malam: true };
    var S = Adegan(GC), r = acak(41), W = o.W, H = o.H, X = CW, Y = CH, h, d = "", pita = "", tulis = "", sinar = "", pantul = "", lampu = "", t, i, x, a, l, c, k, hidup, sisi, bx, by, bw, bh, u, wb, PY = ["#FF6A55", "#FFD35E", "#62D0D2", "#FF93BD", "#F3E6C8"], BJ = ["#2A2F6B", "#3A2A4A", "#1F3A4A"];
    function nyala(fn) { GC.w = terang; var s = fn(); GC.w = gelap; return s; }
    function bohlam(x, y, z, rr, id) { var q = [x + HX * z, y - z]; lampu += cahaya(id || "jd-pdh", q[0], q[1], rr * 5, .9) + '<circle cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + rr + '" fill="#FFF3C4"/>'; }
    function tamu(x, y) { S.taruh(y, orang(x, y, PY[Math.floor(r() * 5)], BJ[Math.floor(r() * 3)])); }
    function rakit(x, y, w, t2, warna) { return '<rect x="' + x + '" y="' + (y + 4) + '" width="' + w + '" height="' + t2 + '" rx="3" fill="#03051A" opacity=".85"/><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + t2 + '" rx="3" fill="' + warna + '"' + GC.g + '/><path d="M' + [1, 2, 3].map(function (j) { return (x + 2) + " " + f(y + t2 * j / 4) + "h" + (w - 4); }).join("M") + '" stroke="#080B24" stroke-width=".7" opacity=".5"/>'; }
    var kayuTerang = campur("#B98A5A", NAVY, .26);
    h = "<defs>" + PM.map(function (w, i) { return pendar("jd-pd" + i, w, .8); }).join("") + pendar("jd-pdh", "#FFC873", .85) + '<linearGradient id="jd-air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141F56"/><stop offset=".45" stop-color="#0E1848"/><stop offset="1" stop-color="#080E30"/></linearGradient></defs><path d="M0 0h' + W + "v" + H + 'H0z" fill="url(#jd-air)"/>';
    for (i = 0; i < 130; i++) h += garisAir(r() * W, r() * H, 6 + r() * 22, ["#4F68C8", "#6F86D8", "#3A4FA8"][i % 3], .12 + r() * .25);
    // titian papan keliling + rakit tiap petak
    d = '<path fill-rule="evenodd" d="M50 46h250v230H50zM66 80h218v180H66z" fill="' + gelap("#7A5240") + '"' + GC.g + "/>";
    for (i = 0; i < 21; i++) d += '<path d="M' + (56 + i * 12) + " 46v" + 34 + "M" + (56 + i * 12) + ' 260v16" stroke="#080B24" stroke-width=".7" opacity=".5"/>' + (i < 15 ? '<path d="M50 ' + (88 + i * 12) + "h16M284 " + (88 + i * 12) + 'h16" stroke="#080B24" stroke-width=".7" opacity=".5"/>' : "");
    for (t = 0; t < 24; t++) {
      x = I.TEMPAT[t]; l = v.lapak[t]; a = tata(t); c = sel(t); k = x.kawasan; hidup = l && !mati(v, t); sisi = c[0] === 0 || c[0] === 6;
      d += rakit(a.X + 1.5, a.Y + 1, 47, CH - 4, t % 6 ? (hidup ? kayuTerang : gelap("#8A5C46")) : "#134030");
      if (t % 6 === 0) { d += sudut(t, a.X, a.Y, "#FFEBC2", MALAM[k], tinta(2, "#080B24"), "#134030"); continue; }
      if (x.jenis === "kabar") { sinar += cahaya("jd-pdh", a.X + 25, a.Y + 20, 30, .6); continue; }
      bx = sisi ? a.px + (c[0] ? 2.5 : 1) : a.X + 3.5; by = sisi ? a.Y + 3.5 : a.Y + CH - 20; bw = sisi ? 24.5 : 43; bh = sisi ? CH - 9 : 16; wb = hidup ? MALAM[k] : campur(MALAM[k], NAVY, .76); u = hidup ? "#1A1230" : "#F3E6C8";
      pita += '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="2.500" fill="' + wb + '" stroke="' + (hidup ? "#080B24" : campur(MALAM[k], NAVY, .3)) + '" stroke-width="1"/>' + (x.jenis === "usaha" ? (tulis += harga(t, bx + bw / 2, by + bh / 2 + 6.2, angka(v, t), u), "") : ikonWarna("dermaga", bx + bw / 2 - 7, by + bh / 2 - 7, 14, u, u, wb, 0));
      if (hidup) {
        sinar += cahaya("jd-pd" + l.p, a.bx, a.by - 6, 46, .85) + cahaya("jd-pdh", a.bx, a.by - 2, 24, .75);
        if (!sisi) pantul += pantulan(r, a.bx, a.Y + CH + 4, 28, 7, PM[l.p], .75);
        bohlam(a.bx - a.w / 2 - 1, a.by + 4, 21, 1.5); bohlam(a.bx + a.w / 2 + 1, a.by + 4, 21, 1.5);
        if (sisi) { tamu(a.bx - (c[0] ? 2 : 8), a.by + 6); if (l.t > 1) tamu(a.bx + (c[0] ? 8 : 2), a.by + 8); } else { tamu(a.bx - 21, a.by + 3); tamu(a.bx + 21, a.by + 5); if (l.t > 2) tamu(a.bx - 14, a.by + 5.5); }
      }
    }
    for (t = 0; t < 24; t++) isiPetak(S, v, t, nyala);
    // tengah sungai: jembatan berlampu, rakit karavan, rakit pasar malam, rakit dadu, perahu
    S.taruh(Y + 98, jembatan(S, X + 15, X + 235, Y + 98, 13));
    for (i = 0; i <= 10; i++) { u = i / 10; bohlam(X + 15 + 220 * u, Y + 98, 12 + 96 * u * (1 - u), 1.3); if (i % 2) pantul += pantulan(r, X + 15 + 220 * u, Y + 106, 8, 5, "#FFC873", .55); }
    d += rakit(X + 22, Y + 150, 80, 42, kayuTerang) + rakit(X + 176, Y + 108, 58, 66, kayuTerang) + rakit(X + 112, Y + 178, 58, 30, gelap("#A8794E"));
    sinar += cahaya("jd-pdh", X + 60, Y + 172, 62, .9) + cahaya("jd-pdh", X + 206, Y + 140, 56, .9) + cahaya("jd-pdh", X + 140, Y + 192, 34, .6);
    pantul += pantulan(r, X + 60, Y + 198, 54, 4, "#FFC873", .6) + pantulan(r, X + 205, Y + 180, 40, 6, "#FF93BD", .5) + pantulan(r, X + 141, Y + 214, 34, 3, "#FFE9A8", .4);
    S.taruh(Y + 180, nyala(function () { return karavan(S, X + 30, Y + 180); })); bohlam(X + 29, Y + 183, 20, 1.6); bohlam(X + 89, Y + 183, 20, 1.6); tamu(X + 44, Y + 189); tamu(X + 70, Y + 190); tamu(X + 96, Y + 187);
    S.taruh(Y + 126, nyala(function () { return lapakWarna(S, X + 192, Y + 126, "#FF6A55", 20); })); S.taruh(Y + 132, nyala(function () { return lapakWarna(S, X + 218, Y + 132, "#3FD0C0", 19); }));
    S.taruh(Y + 166, bianglala(S, X + 214, Y + 166, 17)); for (i = 0; i < 8; i++) { u = i * Math.PI / 4 + .2; bohlam(X + 214 + HX * 24 + Math.cos(u) * 17, Y + 166 - 24 + Math.sin(u) * 17 - 3, 0, 1.2); }
    tamu(X + 186, Y + 150); tamu(X + 196, Y + 168); tamu(X + 230, Y + 170); tamu(X + 182, Y + 133);
    if (o.dadu) { S.taruh(Y + 198, nyala(function () { return daduBerdiri(S, X + 119, Y + 199, o.dadu[0], 6 - o.dadu[0] || 1, 18); })); S.taruh(Y + 203, nyala(function () { return daduBerdiri(S, X + 144, Y + 204, o.dadu[1], 5, 18); })); bohlam(X + 166, Y + 184, 9, 1.5); S.taruh(Y + 184, garisP([[X + 166, Y + 184, 0], [X + 166, Y + 184, 9]], GC.g)); }
    [[140, 142, "#8E2331"], [196, 64, "#1F5B6B"], [48, 124, "#6B3F2C"]].forEach(function (q) { d += perahu(X + q[0], Y + q[1], .72, q[2], true); sinar += cahaya("jd-pdh", X + q[0], Y + q[1] - 5, 20, .8); pantul += pantulan(r, X + q[0], Y + q[1] + 7, 16, 4, "#FFE9A8", .55); });
    [[112, 128], [168, 70], [128, 222], [84, 150], [150, 196 - 80], [60, 62], [176, 232 - 30]].forEach(function (q) { d += '<path d="M' + (X + q[0] - 3) + " " + (Y + q[1]) + 'h6l-1 2.500h-4z" fill="#6B3F2C"/><path d="M' + (X + q[0] - 2.2) + " " + (Y + q[1]) + 'v-5h4.400v5z" fill="#FFE2A0"/>'; sinar += cahaya("jd-pdh", X + q[0], Y + q[1] - 2, 9, .9); pantul += pantulan(r, X + q[0], Y + q[1] + 5, 6, 3, "#FFE2A0", .5); });
    d += pesut(X + 92, Y + 62, .6, gelap("#8FA6D6"), gelap("#E6ECFF"));
    for (i = 0; i < 16; i++) d += '<ellipse cx="' + f(X + 22 + r() * 206) + '" cy="' + f(Y + 40 + r() * 170) + '" rx="' + f(3 + r() * 4) + '" ry="' + f(1.2 + r() * 1.4) + '" fill="none" stroke="#9FB4F0" stroke-width=".7" opacity="' + f(.2 + r() * .3) + '"/>';
    h += '<g transform="translate(' + o.x + " " + o.y + ") scale(" + o.skala + ')">' + d + pantul + sinar + pita + S.jadi() + lampu + lampionRamai(v, "jd-pdh") + tulis + "</g>";
    // gerimis
    h += '<g stroke="#C9D8FF" stroke-width=".8" stroke-linecap="round" opacity=".3" pointer-events="none">'; for (i = 0; i < 120; i++) { x = r() * W; a = o.y - 50 + r() * (BH + 90) * o.skala; h += '<path d="M' + f(x) + " " + f(a) + 'l-2.500 ' + f(8 + r() * 6) + '"/>'; }
    return h + "</g>";
  }

  /* ================= B. Buku cerita pop-up: buku terbuka di meja karavan; semua benda = potongan kertas bertepi putih yang berdiri dari halaman ================= */
  var PUTIH = "#FFFDF5", COKLAT = "#5B3A28";
  function kertas(d, isi, lain) { return '<path d="' + d + '" fill="' + isi + '" stroke="' + PUTIH + '" stroke-width="2.600" stroke-linejoin="round" paint-order="stroke"' + (lain || "") + "/>"; }
  function lapis(d, isi) { return '<path d="' + d + '" fill="#3A2416" opacity=".24" transform="translate(1.400 2)"/>' + kertas(d, isi); } // lapis depan + bayangannya di lapis belakang
  function tanpaTinta(s) { return s.replace(/stroke="#2B1A12" stroke-width="[\d.]+"/g, 'stroke="' + PUTIH + '" stroke-width="2.400" paint-order="stroke"'); }
  function rodaKertas(x, y, r) { return '<circle cx="' + f(x) + '" cy="' + y + '" r="' + r + '" fill="#6B4630" stroke="' + PUTIH + '" stroke-width="2.400" paint-order="stroke"/><circle cx="' + f(x) + '" cy="' + y + '" r="' + f(r * .32) + '" fill="#F2B544"/>'; }
  function ombak(x0, w, y, n, c) { var d = "M" + f(x0) + " " + y, i, l = w / n; for (i = 0; i < n; i++) d += "q" + f(l / 2) + " -7 " + f(l) + " 0"; return lapis(d + "v" + -y + "h-" + f(w) + "z", c); }
  function bkGerobak(c, w) {
    var hw = w / 2, lw = (w - 4) / 5, lb = (w + 6) / 5, i, h = kertas("M" + f(-hw + 1) + " -15h2v-11h-2zM" + f(hw - 3) + " -15h2v-11h-2z", "#C98A4B") + kertas("M" + f(-hw) + " -4h" + w + "v-11h-" + w + "z", "#EBC98F") + '<path d="M' + f(-hw + 2) + " -12.500h" + (w - 4) + "v5h-" + (w - 4) + 'z" fill="' + c + '"/>' + rodaKertas(-hw + 6, -4, 4) + rodaKertas(hw - 6, -4, 4) + lapis("M" + f(-hw - 3) + " -21L" + f(-hw + 2) + " -31H" + f(hw - 2) + "L" + f(hw + 3) + " -21z", KRIM);
    for (i = 0; i < 5; i += 2) h += '<path d="M' + f(-hw + 2 + lw * i) + " -31h" + f(lw) + "L" + f(-hw - 3 + lb * (i + 1)) + " -21h" + f(-lb) + 'z" fill="' + c + '"/>';
    return { s: "M" + f(-hw - 3) + " 0V-21L" + f(-hw + 2) + " -31H" + f(hw - 2) + "L" + f(hw + 3) + " -21V0z", h: h, t: hw - 1, e: -26 };
  }
  function bkKedai(c, w, t3) {
    var hw = w / 2, hd = t3 ? 26 : 17, jw = Math.max(3, hw - 8), jd = "#7CC4C0", h;
    h = kertas("M" + f(-hw) + " 0v-" + hd + "h" + w + "v" + hd + "z", "#FFF0CF") + '<path d="M-3.500 0v-10h7v10z" fill="#8A4A1E"/><path d="M' + f(-hw + 2.5) + " -10h" + f(jw) + "v6h-" + f(jw) + "zM" + f(hw - 2.5 - jw) + " -10h" + f(jw) + "v6h-" + f(jw) + 'z" fill="' + jd + '"/>' +
      (t3 ? '<path d="M' + [-9, -2.5, 4].map(function (a) { return a + " -22.500h5v6h-5z"; }).join("M") + '" fill="' + jd + '"/><path d="M' + f(-hw) + " -13.500h" + w + '" stroke="#D9C39A" stroke-width="1"/>' : "") +
      (t3 ? '<path d="M0 ' + (-hd - 10) + 'v-10" stroke="#8A4A1E" stroke-width="1.300"/>' + kertas("M0 " + (-hd - 20) + "l9 2.500-9 2.500z", c) : "") +
      lapis("M" + f(-hw - 3) + " " + (-hd + 1) + "L" + f(-hw + 4) + " " + (-hd - 11) + "H" + f(hw - 4) + "L" + f(hw + 3) + " " + (-hd + 1) + "z", c) + lapis("M" + f(-hw + 1.5) + " -14l-2 4.500h" + f(w + 1) + "l-2-4.500z", KRIM);
    return { s: "M" + f(-hw - 3) + " 0V" + (-hd + 1) + "L" + f(-hw + 4) + " " + (-hd - 11) + "H" + f(hw - 4) + "L" + f(hw + 3) + " " + (-hd + 1) + "V0z", h: h, t: hw - 1, e: -hd - 5 };
  }
  function bkDermaga(k, w) { var hw = w / 2; return { s: "M" + f(-hw) + " 0v-11h" + w + "v11zM-1 -11v-13h13v13z", t: hw - 1, h: ombak(-hw, w, -10, 3, "#9AD3E6") + kertas("M-11 -9h17l-3 5.500h-11z", "#B7743A") + '<path d="M-2 -9v-4" stroke="#8A4A1E" stroke-width="1.400"/>' + kertas("M-2 -25.500h13.500v13.500h-13.500z", KRIM) + ikonWarna(BARANG[k], -1, -24.5, 11.5, KW[k], COKLAT, KRIM, .9) + ombak(-hw, w, -3.5, 4, "#4FA9CC") }; }
  function bkKabar() { return { s: "M-10 0v-25h20v25z", t: 8, h: '<g transform="rotate(-5)">' + kertas("M-10 -2v-23h20v23z", "#FFF6E0") + '<path d="M-10 -25l10 9 10-9" fill="none" stroke="#E3CFA6" stroke-width="1"/>' + teks(0, -5, 18, "?", "#C1272D") + "</g>" }; }
  function bkLahan(t, k) { return { s: "M-8.500 0v-22h17v22z", t: 7, h: '<path d="M0 0v-8" stroke="#A8703A" stroke-width="2"/>' + kertas("M-8.500 -7h17v-15h-17z", "#FFF6E0") + ikonWarna(IKON[t], -6.5, -21, 13, KW[k], COKLAT, "#FFF6E0", .9) + kertas("M-14 0q1-6 3 0q1-5 3 0z", "#6DB36A") }; }
  function bkKelapa() { return { s: "M-2 0h4l-1-26q14-6 16 3-9-2-15-1-9-2-19 2 2-10 14-5z", t: 3, h: '<path d="M0 0c3-10 2-20-1-28" fill="none" stroke="' + PUTIH + '" stroke-width="6" stroke-linecap="round"/><path d="M0 0c3-10 2-20-1-28" fill="none" stroke="#A8703A" stroke-width="3" stroke-linecap="round"/>' + kertas("M-1-28c-8-6-16-3-18 5 6-4 12-4 18-5zM-1-28c8-6 16-3 18 5-6-4-12-4-18-5zM-1-28c-6-9-14-9-18-3 7-1 12 0 18 3zM-1-28c5-10 13-10 18-5-7 0-12 1-18 5z", "#5DB25A") }; }
  function bkPohon(c) { return { s: "M-1 0h2v-9a8 8 0 1 0-2 0z", t: 3, h: '<path d="M0 0v-10" stroke="#A8703A" stroke-width="2.400"/>' + kertas("M-8.500 -16a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0-17 0z", c) + '<circle cx="-2.500" cy="-19" r="3" fill="#fff" opacity=".28"/>' }; }
  function bkKaravan() {
    return { s: "M-31 0v-30q1-8 9-8h44q8 0 9 8v30zM-17 -38v-18h34v18z", t: 26, h: kertas("M-17 -37v-19h34v19z", "#174D38") + '<rect x="-15" y="-54" width="30" height="14" fill="none" stroke="#E5B954" stroke-width=".8"/><image href="../../assets/koi/dua-koi.webp" x="-12" y="-53" width="24" height="12" preserveAspectRatio="xMidYMid meet"/>' +
      kertas("M-29 -6h58v-25h-58z", "#6E1C26") + '<path d="M-29 -10h58v4h-58z" fill="#571520"/><path d="M-27.500 -28h55v20.500h-55z" fill="none" stroke="#C9A24B" stroke-width="1.300"/><path d="M-13 -27h24v9h-24z" fill="#8FC7C2"/><path d="M-17 -27h4v9h-4zM11 -27h4v9h-4z" fill="#1F5B43"/><path d="M-9 -18v-3.500h4v3.500zM-2 -18v-3.500h4v3.500zM5 -18v-3.500h4v3.500z" fill="#C1272D"/>' + lapis("M-19 -18h36v2.600h-36z", "#B7743A") +
      rodaKertas(-14, -5, 5.5) + rodaKertas(14, -5, 5.5) + lapis("M-32 -29q1-8 9-8h46q8 0 9 8z", "#0E4D32") + '<circle cx="-30" cy="-22" r="3.600" fill="#E8433F" stroke="' + PUTIH + '" stroke-width="1.600" paint-order="stroke"/><circle cx="30" cy="-22" r="3.600" fill="#E8433F" stroke="' + PUTIH + '" stroke-width="1.600" paint-order="stroke"/><g transform="translate(23 -37) scale(.62)">' + KUCING + "</g>" };
  }
  function bkBianglala(r) {
    var cy = -r - 7, h, i, a, w = ["#E8433F", "#F2B544", "#35B0B0", "#EC6A9E"];
    h = '<path d="M-10 0L0 ' + cy + 'L10 0" fill="none" stroke="' + PUTIH + '" stroke-width="5.500" stroke-linejoin="round"/><path d="M-10 0L0 ' + cy + 'L10 0" fill="none" stroke="#C98A4B" stroke-width="2.600" stroke-linejoin="round"/><circle cy="' + cy + '" r="' + r + '" fill="none" stroke="' + PUTIH + '" stroke-width="6"/><circle cy="' + cy + '" r="' + r + '" fill="none" stroke="#E8433F" stroke-width="3"/>';
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + .2; h += '<path d="M0 ' + cy + "L" + f(Math.cos(a) * r) + " " + f(cy + Math.sin(a) * r) + '" stroke="#E8433F" stroke-width="1.100"/>'; }
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + .2; h += '<circle cx="' + f(Math.cos(a) * r) + '" cy="' + f(cy + Math.sin(a) * r + 1.5) + '" r="3.200" fill="' + w[i % 4] + '" stroke="' + PUTIH + '" stroke-width="1.600" paint-order="stroke"/>'; }
    return { s: "M-10 0L-3 " + (cy + r) + "a" + r + " " + r + " 0 1 1 6 0L10 0z", t: 9, h: h + '<circle cy="' + cy + '" r="3" fill="#F2B544"/>' };
  }
  function bkJembatan(w) {
    var hw = w / 2, n = 10, a = [], i, u, s = "", bs = "";
    for (i = 0; i <= n; i++) { u = i / n; a.push([-hw + w * u, -8 - 152 * u * (1 - u)]); }
    for (i = 0; i <= n; i++) { bs += (i ? "L" : "M") + f(a[i][0]) + " " + f(a[i][1]); s += "M" + f(a[i][0]) + " -8V" + f(a[i][1]) + (i < n ? "L" + f(a[i + 1][0]) + " " + (i % 2 ? f(a[i + 1][1]) : -8) : ""); }
    return { s: bs + "V0H" + f(-hw) + "z", t: 0, h: kertas("M" + f(-hw * .5 - 4) + " 3v-8h8v8zM" + f(hw * .5 - 4) + " 3v-8h8v8z", "#E3D6BC") + '<path d="' + bs + s + '" fill="none" stroke="' + PUTIH + '" stroke-width="5.600" stroke-linejoin="round" stroke-linecap="round"/><path d="' + s + '" fill="none" stroke="#F0A02E" stroke-width="1.800" stroke-linejoin="round"/><path d="' + bs + '" fill="none" stroke="#F0A02E" stroke-width="3.200" stroke-linejoin="round" stroke-linecap="round"/>' + lapis("M" + f(-hw - 4) + " -3v-6.500h" + (w + 8) + "v6.500z", "#8A7468") + '<path d="M' + f(-hw) + " -6.300h" + w + '" stroke="#FFF6E0" stroke-width="1.100" stroke-dasharray="4 4"/>' };
  }
  function buku(v, o) {
    var r = acak(7), benda = [], bayang = [], dekat = [], tulis = "", X = CW, Y = CH, no = 24, h, d, t, i, x, y, a, l, k, p, kot, tutup, hal = "M-11 -31Q80 -36 175 -29V329Q80 322 -11 327zM361 -31Q270 -36 175 -29V329Q270 322 361 327z";
    // satu potongan kertas yang berdiri: bayangan jatuh panjang + bayangan rapat di kaki, lidah lem di halaman, sayap lipat di sisi teduh, tebal kertas
    function diri(x, y, p, s, t) {
      var z = s || 1, tr = "translate(" + f(x) + " " + f(y) + ")" + (z !== 1 ? " scale(" + z + ")" : ""), n = p.t, lidah = n ? "M" + f(-n) + " 0l2.500 4.200h" + f(2 * n - 5) + "l2.500-4.200z" : "", q;
      bayang.push('<path d="' + p.s + '" transform="' + tr + ' matrix(1 0 -.72 .5 0 0)"/>');
      if (n) dekat.push('<ellipse cx="' + f(x + 1.5 * z) + '" cy="' + f(y + 1.8 * z) + '" rx="' + f((n + 3) * z) + '" ry="' + f(2.6 * z) + '"/>');
      q = '<g transform="' + tr + '">' +
        (n ? '<path d="' + lidah + '" fill="#3A2416" opacity=".22" transform="translate(.9 1.300)"/><path d="' + lidah + '" fill="#F6EBD0" stroke="#CDB88E" stroke-width=".6"/>' : "") +
        (n >= 7 && !p.polos ? '<path d="M' + f(n + 1) + " 0l5-3.600v" + -(p.g || 12) + 'l-5 3.600z" fill="#CDBB94" stroke="#B5A27A" stroke-width=".5"/>' : "") +
        '<path d="' + p.s + '" fill="#D5C6A6" stroke="#D5C6A6" stroke-width="2.600" stroke-linejoin="round" transform="translate(2.100 -1.500)"/>' + p.h +
        (n ? '<path d="M' + f(-n) + " 0h" + f(2 * n) + '" stroke="#7A6238" stroke-width=".8" opacity=".5"/><path d="M' + f(-n) + " .9h" + f(2 * n) + '" stroke="#FFFDF5" stroke-width=".6" stroke-dasharray="2 1.500" opacity=".9"/>' : "") + "</g>";
      benda.push([y, bungkus(t == null ? no++ : t, q)]);
    }
    function lambang(q, pm) { q.h += '<circle cy="' + q.e + '" r="4.600" fill="' + KRIM + '" stroke="' + COKLAT + '" stroke-width=".7"/>' + ikonWarna(LAMBANG[pm], -3.6, q.e - 3.6, 7.2, COKLAT, COKLAT, KRIM, 0); return q; }
    h = '<defs><pattern id="jd-serat" width="64" height="64" patternUnits="userSpaceOnUse">'; for (i = 0; i < 26; i++) { x = r() * 64; y = r() * 64; h += '<path d="M' + f(x) + " " + f(y) + "l" + f(r() * 7 - 3.5) + " " + f(r() * 4 - 2) + '" stroke="' + (i % 2 ? "#8A6A3A" : "#FFFFFF") + '" stroke-width=".5" stroke-linecap="round" opacity="' + f(.18 + r() * .25) + '"/>'; }
    h += '</pattern><linearGradient id="jd-lipat" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6B4A22" stop-opacity="0"/><stop offset=".46" stop-color="#6B4A22" stop-opacity=".2"/><stop offset=".5" stop-color="#4A2F12" stop-opacity=".42"/><stop offset=".54" stop-color="#FFF8E6" stop-opacity=".5"/><stop offset="1" stop-color="#FFF8E6" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="jd-tepi" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8A6A3A" stop-opacity=".34"/><stop offset=".06" stop-color="#8A6A3A" stop-opacity="0"/><stop offset=".94" stop-color="#8A6A3A" stop-opacity="0"/><stop offset="1" stop-color="#8A6A3A" stop-opacity=".34"/></linearGradient>' +
      '<filter id="jd-lembut" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.500"/></filter><filter id="jd-rapat" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation=".8"/></filter></defs><path d="M0 0h' + o.W + "v" + o.H + 'H0z" fill="#B9783E"/>';
    // buku: sampul marun, tumpukan halaman, dua halaman yang melengkung ke lipatan tengah
    d = '<rect x="-10" y="-29" width="380" height="368" rx="7" fill="#3A1F10" opacity=".4"/><rect x="-14.500" y="-34.500" width="379" height="369" rx="6" fill="#7A1F2B" stroke="#4E1019" stroke-width="1.500"/><rect x="-12.500" y="-32.500" width="375" height="364" rx="3" fill="#E6D8B8"/><path d="M-12 330.300h374M-12 328.600h374M-11.700 -30v358M361.700 -30v358" stroke="#C4B08A" stroke-width=".8"/><path d="' + hal + '" fill="#FBF3DF"/><path d="' + hal + '" fill="url(#jd-tepi)"/>';
    // papan tercetak di halaman
    d += '<path d="M0 0h' + BW + "v" + BH + 'H0z" fill="#F3E2BC"/>';
    for (i = 0; i < 4; i++) d += panah(X + 52 + i * 49, Y + 17, 0) + panah(X + 198 - i * 49, Y + 222, 180) + (i < 3 ? panah(X + 8, Y + 172 - i * 52, -90) + panah(X + 242, Y + 68 + i * 52, 90) : "");
    d += '<g transform="translate(' + X + " " + Y + ')"><path d="M16 34h218v180H16z" fill="#C4E3AC"/><path d="M160 34C158 70 182 100 186 128 190 160 172 185 170 214H234V34z" fill="#F7E4B4"/>' + kertas("M104 34C92 70 122 100 114 130 108 160 98 190 96 214H170C172 185 190 160 186 128 182 100 158 70 160 34z", "#6CBEDD") +
      '<path d="M118 50q7-4 14 0t14 0M124 122q7-4 14 0t14 0M150 144q6-4 12 0t12 0M118 164q7-4 14 0t14 0M108 200q7-4 14 0t14 0" fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".8"/>' + tanpaTinta(perahu(150, 152, .74, "#C1272D")) + tanpaTinta(pesut(132, 196, .66, "#7F95A8", "#E7EEF1")) +
      '<ellipse cx="200" cy="194" rx="31" ry="16" fill="#3A2416" opacity=".2"/><ellipse cx="198" cy="191" rx="31" ry="16" fill="#C98A4B" stroke="' + PUTIH + '" stroke-width="2.400" paint-order="stroke"/><ellipse cx="198" cy="191" rx="25" ry="11.500" fill="#EBC98F"/>' +
      (o.dadu ? [[185, 190, -10, o.dadu[0]], [209, 193, 9, o.dadu[1]]].map(function (q) { return '<g transform="translate(' + q[0] + " " + q[1] + ") rotate(" + q[2] + ')"><rect x="-7.500" y="-6.500" width="18" height="18" rx="4" fill="#3A2416" opacity=".3"/><svg x="-9" y="-9" width="18" height="18" viewBox="0 0 40 40">' + isiSvg(A.dadu(q[3])) + "</svg></g>"; }).join("") : "") + "</g>";
    for (t = 0; t < 24; t++) {
      x = I.TEMPAT[t]; l = v.lapak[t]; a = tata(t); k = x.kawasan; tutup = mati(v, t); kot = '<path d="M' + a.X + " " + a.Y + "h" + CW + "v" + CH + "h-" + CW + 'z" fill="';
      if (t % 6 === 0) d += kot + '#2F6B52"/>' + sudut(t, a.X, a.Y, "#FFF6E0", campur(KW[k], "#FFFFFF", .1), ' stroke="' + PUTIH + '" stroke-width="2.600" stroke-linejoin="round" paint-order="stroke"', "#2F6B52", true);
      else if (x.jenis === "kabar") d += kot + '#FBE7A6"/>';
      else {
        d += kot + (l ? campur(KT[k], P[l.p], .14) : KT[k]) + '"/>' + (x.jenis === "dermaga" ? '<path d="M' + a.X + " " + (a.Y + 10) + "q6-4 12.500 0t12.500 0 12.500 0 12.500 0v" + (CH - 10) + "h-" + CW + 'z" fill="#BFE3EE"/>' : "") +
          '<path d="M' + a.px + " " + a.py + "h" + a.pw + "v" + a.ph + "h-" + a.pw + 'z" fill="' + campur(KW[k], "#FFFFFF", .12) + '"/>' + (x.jenis === "usaha" ? (tulis += harga(t, a.tx, a.ty, angka(v, t), "#3A2416"), "") : ikonWarna("dermaga", a.tx - 7, a.ty - 12.5, 14, "#3A2416", "#3A2416", KW[k], 0)) +
          (l ? '<path d="M' + (a.X + 1.3) + " " + (a.Y + 1.3) + "h" + (CW - 2.6) + "v" + (CH - 2.6) + "h-" + (CW - 2.6) + 'z" fill="none" stroke="' + P[l.p] + '" stroke-width="2.200" stroke-dasharray="5 2.500"/>' : "");
      }
      d += kot + 'none" stroke="#B9A17A" stroke-width=".9"/>';
      if (t % 6 === 0) continue;
      p = x.jenis === "kabar" ? bkKabar() : x.jenis === "dermaga" ? bkDermaga(k, a.w) : l ? lambang(l.t === 1 ? bkGerobak(P[l.p], a.w - 1) : bkKedai(P[l.p], a.w - 2, l.t === 3), l.p) : bkLahan(t, k);
      if (tutup) p.h = '<g opacity=".55">' + p.h + "</g>";
      diri(x.jenis === "kabar" ? a.X + 25 : a.bx, x.jenis === "kabar" ? a.Y + 31 : a.by + (a.pw > 30 ? 0 : 2), p, 1, t);
    }
    d += '<path d="M' + X + " " + Y + 'h250v230h-250zM0 0h' + BW + "v" + BH + 'H0z" fill="none" stroke="#8A6A3A" stroke-width="1.300"/><path d="M150 -31h50v360h-50z" fill="url(#jd-lipat)"/><path d="M175 -29V329" stroke="#B49A6A" stroke-width=".8"/>';
    // pop-up tengah: bukit berlapis, jembatan membentang di lipatan, karavan, pasar malam
    diri(X + 121, Y + 54, { s: "M-100 0v-9q18-17 41-6 20-19 46-4 22-15 45-2 24-17 44-4 10-4 22 3V0z", t: 0, h: kertas("M-100 0v-9q18-17 41-6 20-19 46-4 22-15 45-2 24-17 44-4 10-4 22 3V0z", "#8CC98A") });
    diri(X + 121, Y + 60, { s: "M-100 0v-5q28-11 56-3 38-10 71-2 38-9 71 0V0z", t: 94, g: 5, h: lapis("M-100 0v-5q28-11 56-3 38-10 71-2 38-9 71 0V0z", "#5DAA62") });
    [[34, 70, "#E8433F"], [58, 66, "#F2B544"], [184, 68, "#35B0B0"], [208, 72, "#C1272D"]].forEach(function (q) { diri(X + q[0], Y + q[1], bkKedai(q[2], 16, false), .62); });
    diri(X + 125, Y + 106, bkJembatan(186));
    p = bkKaravan(); p.g = 28; diri(X + 60, Y + 186, p); diri(X + 26, Y + 208, bkKelapa(), .9); diri(X + 100, Y + 172, bkKelapa(), .8);
    diri(X + 30, Y + 130, bkPohon("#5DB25A")); diri(X + 76, Y + 140, bkPohon("#3F9A55"), .85); diri(X + 226, Y + 104, bkPohon("#3F9A55"), .8);
    diri(X + 194, Y + 130, bkGerobak("#C1272D", 20)); diri(X + 218, Y + 136, bkGerobak("#1F7A7D", 18)); p = bkBianglala(17); p.polos = true; diri(X + 212, Y + 172, p);
    benda.sort(function (a, b) { return a[0] - b[0]; });
    d += '<g fill="#3A2416" opacity=".34" filter="url(#jd-lembut)">' + bayang.join("") + '</g><g fill="#24140A" opacity=".42" filter="url(#jd-rapat)">' + dekat.join("") + "</g>" + benda.map(function (b) { return b[1]; }).join("") +
      '<path d="M172.500 ' + (Y + 34) + 'h5v74h-5z" fill="url(#jd-lipat)" opacity=".75"/>' + lampionRamai(v) + tulis + '<path d="' + hal + '" fill="url(#jd-serat)" pointer-events="none"/>' +
      '<path d="M330 -34.500v24l7-6 7 6v-24z" fill="#C1272D" stroke="#7A1F2B" stroke-width=".8"/><path d="M361 317l-10 10.300 10-.3z" fill="#3A2416" opacity=".25" transform="translate(-1.500 -1)"/><path d="M361 317l-10 10.300 2-8z" fill="#EFE2C2" stroke="#C4B08A" stroke-width=".6" stroke-linejoin="round"/>';
    return h + '<g transform="translate(' + o.x + " " + o.y + ") scale(" + o.skala + ')">' + d + "</g>";
  }

  var DUNIA = { maket: maket, pasar: pasar, buku: buku };
  g.JuraganPapan2D = { DUNIA: Object.keys(DUNIA), kotak: kotak, tengah: tengah, jalan: jalan, sisi: sisi, tempatBidak: tempatBidak, bidak: bidak,
    gambar: function (dunia, v, o) { o = o || {}; return '<svg class="jd-svg jd-' + dunia + (o.awal ? " jd-awal" : "") + '" viewBox="0 0 400 400" aria-hidden="true" focusable="false">' + DUNIA[dunia](v, { W: 400, H: 400, x: OX, y: OY, skala: SK, dadu: o.dadu }) + "</svg>"; } };
})(window);
