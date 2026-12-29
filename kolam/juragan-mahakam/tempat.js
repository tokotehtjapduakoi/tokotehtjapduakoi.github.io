/* Juragan Mahakam: gambar kecil tiap tempat, dipakai papan Klasik (40 petak) dan papan kotak Cepat (24 petak). Tampilan saja.
   JuraganTempat.gambar(nama, x, y, w, h) = potongan SVG yang mengisi kotaknya penuh: langit, tanah atau air, lalu bendanya di tengah.
   Tiap benda digambar dalam bidang 36 x 36, garis tanah di y = 27. */
(function (g) {
  "use strict";
  var K = "#2B1A12", G = ' stroke="' + K + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"', T = ' fill="none"' + G;
  function j(d, c, lain) { return '<path d="' + d + '" fill="' + c + '"' + (lain == null ? G : lain) + "/>"; }
  function l(d, c, w) { return '<path d="' + d + '" fill="none" stroke="' + (c || K) + '" stroke-width="' + (w || 1.6) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function b(x, y, r, c, lain) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"' + (lain == null ? G : lain) + "/>"; }
  function geser(x, y, s, h) { return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')">' + h + "</g>"; }
  var LANGIT = "#BFE6EE", SORE = "#FFD9A0", MALAM = "#27305E", AIR = "#3FA3C8", RUMPUT = "#7DBE62", PASIR = "#EBCB8E", HUTAN = "#3E8A4C", KAYU = "#A9683A", MERAH = "#D8393F", EMAS = "#F5BE3B", KRIM = "#FFF6E0";
  var riak = l("M3 31h7M24 33h8M15 30h5", "#D6F1F7", 1.4);
  var perahu = j("M3 25h28q-2 7-8 7H11q-6 0-8-7z", KAYU) + j("M9 25v-7h15v7z", KRIM) + j("M7 18q10-6 19 0z", MERAH);
  var pesut = j("M4 26C6 13 18 8 28 15q5 1 5 4-3 2-8 1-8 0-12 9-1-4-4-4-3 0-5 1z", "#8FA9BC") + b(26.500, 16.500, 1.1, K, "") + l("M29 20q-3 1-5 0", K, 1.2);
  var pohon = j("M16 27h4v-9h-4z", KAYU) + b(18, 13, 8.500, HUTAN);
  function lampion(x, y, s, c) { return geser(x, y, s, l("M0-9v4M0 6v5", EMAS, 1.6) + '<ellipse rx="6.500" ry="6" fill="' + c + '"' + G + "/>" + l("M-2.500-5q-2 5 0 10M2.500-5q2 5 0 10", K, .9) + j("M-3-6.500h6v2h-6zM-3 4.800h6v2h-6z", EMAS)); }
  function panggung(c) { return l("M9 24v8M18 24v8M27 24v8") + j("M7 14h22v10H7z", KRIM) + j("M4 15L18 5l14 10z", c) + j("M15 17h6v7h-6z", KAYU); }
  function papan(h) { return l("M12 22v9M24 22v9") + j("M4 5h28v18H4z", KRIM) + h; }
  // [langit, tanah, garis tanah, benda]
  var G36 = {
    "Kebun Teh": [LANGIT, "#5DA852", 17, j("M-6 18Q8 8 20 16t24 0v24H-6z", RUMPUT) + l("M0 24q9-6 18 0t20 0M-2 31q10-6 20 0t22 0", "#2F6F3A", 3) + j("M18 24C10 23 8 15 10 9c7 1 9 8 8 15zM18 24c8 0 11-7 10-13-7 0-11 6-10 13zM18 24c-4-7-2-15 1-20 4 6 3 14-1 20z", "#3E9A4B")],
    "Danau Semayang": [SORE, AIR, 18, b(18, 17, 7, "#FF9D4D", "") + j("M-2 18h40v18H-2z", AIR, "") + riak + j("M7 25h22q-2 5-6 5H13q-4 0-6-5z", KAYU) + l("M18 25V9") + j("M19 10q8 5 8 12h-8z", KRIM) + j("M17 12q-6 4-6 10h6z", MERAH)],
    "Pulau Kumala": [LANGIT, AIR, 22, j("M0 28q18-12 36 0z", RUMPUT) + j("M15 24l1.500-13h3L21 24z", KRIM) + j("M10 11q8-7 16 0-8 4-16 0z", MERAH) + l("M18 6V2") + b(7, 22, 4, HUTAN) + b(29, 22, 4, HUTAN) + riak],
    "Jembatan Mahakam": [LANGIT, AIR, 23, j("M8 22h4v11H8zM24 22h4v11h-4z", "#B9A08E") + l("M-3 21Q18-3 39 21", K, 5) + l("M-3 21Q18-3 39 21", "#F59B2D", 2.600) + l("M6 14v7M12 10.500v10M18 9v12M24 10.500v10M30 14v7", K, 1.3) + j("M-3 20h42v4H-3z", "#8A7468")],
    "Tepian Mahakam": [SORE, AIR, 20, j("M-2 26h40v12H-2z", PASIR) + l("M-2 26h40") + l("M12 28q3-9 0-17", K, 5) + l("M12 28q3-9 0-17", KAYU, 2.400) + j("M12 11q-9-4-11 5 6-4 11-5zM12 11q9-5 12 3-7-3-12-3zM12 11q-3-8-9-6 5 1 9 6zM12 11q4-8 10-5-6 0-10 5z", HUTAN) + j("M20 25h13v3H20z", KAYU) + l("M22 28v4M31 28v4M20 22h13") + l("M20 22v3M33 22v3")],
    "Kampung Tenun": ["#F9E3C0", KAYU, 30, j("M5 7h26v3H5zM5 27h26v3H5z", KAYU) + j("M8 10h20v17H8z", MERAH) + j("M8 13h20v3H8zM8 21h20v3H8z", EMAS, "") + l("M12 18.500l2.500-2 2.500 2 2.500-2 2.500 2 2.500-2", KRIM, 1.500) + l("M7 5v28M29 5v28", K, 3.600) + l("M7 5v28M29 5v28", "#C98A4B", 1.200)],
    "Pasar Pagi": ["#FFE9B8", PASIR, 28, b(29, 7, 4, "#FFC247", "") + j("M5 20h26v11H5z", KAYU) + b(10, 19, 3.500, MERAH) + b(17, 18, 4, "#F59B2D") + b(25, 19, 3.500, "#5DB25A") + l("M6 20V9M30 20V9") + j("M3 10l3-6h24l3 6z", "#2E8B57") + j("M10 10l1.500-6h4L15 10zM21 10l-.5-6h4L26 10z", KRIM, "") + l("M3 10h30")],
    "Pasar Malam": [MALAM, "#3E2A4F", 29, b(6, 6, 1, KRIM, "") + b(31, 9, 1, KRIM, "") + l("M18 16l-8 16M18 16l8 16", K, 4) + l("M18 16l-8 16M18 16l8 16", KRIM, 1.800) + b(18, 16, 11, "none", ' stroke="' + K + '" stroke-width="4"') + b(18, 16, 11, "none", ' stroke="' + MERAH + '" stroke-width="2"') + l("M7 16h22M18 5v22M10 8l16 16M26 8L10 24", KRIM, 1) + [[18, 5], [29, 16], [18, 27], [7, 16], [26, 8], [10, 24], [26, 24], [10, 8]].map(function (a, i) { return b(a[0], a[1], 2.600, [EMAS, "#4FC1C9", "#FF93BD"][i % 3]); }).join("")],
    "Kampung Ketupat": [LANGIT, RUMPUT, 28, l("M18 6Q14 0 9 2M18 6q4-6 9-4", "#2F7D3C", 2.400) + j("M18 4l13 13-13 13L5 17z", "#A8CF5A") + l("M11.500 10.500l13 13M8 14l13 13M15 7l13 13M24.500 10.500l-13 13M28 14L15 27M21 7L8 20", "#4F8A33", 1.700) + l("M18 4l13 13-13 13L5 17z") + l("M18 30v5", "#4F8A33", 2.200)],
    "Kampung Nelayan": [LANGIT, AIR, 24, geser(-1, -1, .82, panggung("#2E7FBF")) + riak + j("M17 29h17q-1 5-5 5h-7q-4 0-5-5z", MERAH) + l("M25 29V17") + j("M26 18q6 4 6 9h-6z", KRIM)],
    "Hutan Bakau": ["#D5EED6", AIR, 25, l("M18 17q-9 3-11 14M18 17q9 3 11 14M18 17q-3 5-4 14M18 17q3 5 4 14M18 14v6", K, 4) + l("M18 17q-9 3-11 14M18 17q9 3 11 14M18 17q-3 5-4 14M18 17q3 5 4 14M18 14v6", KAYU, 1.800) + j("M6 14q-3-7 5-8 6-7 13-1 9 0 7 9-6 4-12 2-8 3-13-2z", HUTAN) + riak],
    "Delta Mahakam": ["#5DA852", "#5DA852", 0, l("M18-3v14M18 11Q15 20 3 39M18 11q2 14 0 28M18 11q4 10 16 28", K, 9) + l("M18-3v14M18 11Q15 20 3 39M18 11q2 14 0 28M18 11q4 10 16 28", AIR, 6.500) + b(7, 10, 4, HUTAN) + b(29, 9, 4, HUTAN) + b(12, 30, 2, HUTAN) + b(25, 32, 2, HUTAN)],
    "Long Bagun": [LANGIT, AIR, 25, j("M-2 27V13l6-8 6 5 2 17zM22 27l2-15 6-8 8 8v15z", "#B9B4A2") + l("M4 11v9M30 10v10", "#7F7A6B", 1.500) + j("M-2 27V22q8-4 13 5zM23 27q5-8 15-4v4z", HUTAN) + l("M8 31q5-4 10 0t10 0M12 35q4-3 8 0", KRIM, 2)],
    "Long Iram": [LANGIT, AIR, 22, j("M-2 22q8-8 16-3t24-3v7H-2z", HUTAN) + j("M1 26h31q3-2 4-5-1 11-9 11H9q-6 0-8-6z", MERAH) + b(13, 19, 3, "#C98A4B") + j("M9 26q0-4 4-4t4 4z", EMAS) + l("M20 15l-6 17", K, 2.200)],
    "Melak": ["#E5D7F0", "#6BA85A", 30, l("M18 33V20", "#2F7D3C", 2.600) + j("M18 17C12 20 7 18 4 23c6 4 13 1 14-6zM18 17c6 3 11 1 14 6-6 4-13 1-14-6z", "#8FC46A") + j("M18 17C10 18 5 12 6 6c7 0 11 4 12 11zM18 17c8 1 13-5 12-11-7 0-11 4-12 11zM18 17c-4-4-4-10 0-14 4 4 4 10 0 14z", "#A9D27A") + j("M18 15c-5 1-7 6-4 11q4 3 8 0c3-5 1-10-4-11z", "#3A1B33") + l("M16 20q2 2 4 0", "#D98BC0", 1.500)],
    "Tanjung Isuy": [LANGIT, RUMPUT, 26, l("M5 23v9M12 23v9M20 23v9M31 23v9") + j("M2 15h32v9H2z", "#C98A4B") + j("M-1 16L5 7h26l6 9z", "#7A4A2B") + l("M5 7L1 3M31 7l4-4") + l("M7 19.500q2-3 4 0t4 0 4 0 4 0 4 0 3 0", KRIM, 1.500) + l("M16 33l3-9", K, 2)],
    "Danau Jempang": ["#CFEDEA", AIR, 23, riak + l("M17 22v10M21 22v10", K, 1.600) + j("M8 21q4-8 13-6 7 2 9 6-10 5-22 0z", KRIM) + l("M12 17Q4 12 10 7", K, 5.500) + l("M12 17Q4 12 10 7", KRIM, 2.800) + j("M9 4.500L1 8l8 1.500z", EMAS) + b(11, 6.500, 3, KRIM) + b(10.500, 6, .8, K, "") + l("M29 33q-1-8 3-12M33 34q0-6 2-9", "#2F7D3C", 1.800)],
    "Muara Muntai": [LANGIT, AIR, 22, geser(-3, -3, .62, panggung("#8E2331")) + geser(17, -3, .62, panggung("#2E8B57")) + j("M13 18h10l9 18H4z", "#8A5A3A") + l("M11.500 22h13M9.500 26h17M7.500 30.500h21", K, 1.300)],
    "Danau Melintang": [LANGIT, AIR, 19, l("M8 33V6M28 33V6", K, 2.600) + j("M8 9q10 9 20 0-1 13-10 17Q9 22 8 9z", KRIM) + l("M10 14q8 6 16 0M12 19q6 4 12 0M14 12v9M18 14v11M22 12v9", "#7A8F96", 1.100) + j("M12 29q6-5 11 0l4-3v6l-4-3q-5 5-11 0z", "#F59B2D")],
    "Desa Pela": [LANGIT, AIR, 24, geser(0, -2, 1.04, pesut) + l("M1 31q5-4 9 0t9 0 9 0 9 0", KRIM, 2)],
    "Kota Bangun": [SORE, AIR, 22, j("M-1 22V13h9v9zM8 22V9h9v13zM27 22V12h11v10z", "#F1D9AE") + j("M-3 13l6-5 6 5zM6 9l6.500-6L19 9zM25 12l7-6 8 6z", MERAH) + j("M-2 21h40v3H-2z", KAYU) + l("M4 24v7M14 24v7M24 24v7M33 24v7", K, 2.200) + j("M17 28h17q-1 5-5 5h-7q-4 0-5-5z", "#2E7FBF")],
    "Muara Kaman": ["#EADFC2", RUMPUT, 28, j("M10 32l2-23q6-8 12 0l2 23z", "#A9A698") + l("M14.500 13h7M14 17h8M14 21h8M13.500 25h9", "#5A584E", 1.500) + j("M6 31h24v4H6z", "#8A877B")],
    "Jembatan Repo-Repo": [LANGIT, AIR, 24, j("M-2 24h40v3H-2z", MERAH) + l("M10 34V5M26 34V5", K, 4.200) + l("M10 34V5M26 34V5", KRIM, 1.900) + l("M10 6L-2 22M10 6l8 17M26 6l-8 17M26 6l12 16", K, 1.300) + b(18, 20, 2, EMAS) + l("M-2 21h40", K, 1.200)],
    "Museum Mulawarman": [LANGIT, RUMPUT, 28, j("M3 16h30v13H3z", "#FFFFFF") + j("M10 8h16v8H10z", KRIM) + j("M8 8l10-6 10 6z", MERAH) + j("M1 13h34v4H1z", EMAS) + l("M7 17v12M12 17v12M24 17v12M29 17v12", K, 1.500) + j("M15 20h6v9h-6z", KAYU) + j("M0 29h36v3H0z", "#D9C7A0")],
    "Desa Pampang": [LANGIT, RUMPUT, 28, j("M4 33V13h7v20zM25 33V13h7v20z", "#7A4A2B") + l("M5 18l2.500 3L10 18M5 25l2.500 3L10 25M26 18l2.500 3 2.500-3M26 25l2.500 3 2.500-3", EMAS, 1.500) + j("M8 27q2-14 14-15 3 7-3 12-5 4-11 3z", "#2B1A12", "") + j("M9 28l-3 6 6-5z", KRIM) + b(20, 10, 4.500, "#2B1A12", "") + j("M23 8q9-1 11 6-6-2-11-1z", "#F59B2D") + j("M20 6q5-5 10-1-4 1-7 3z", MERAH) + b(21, 9.500, 1.100, KRIM, "")],
    "Citra Niaga": [LANGIT, "#D9C7A0", 28, j("M2 18h32v12H2z", KRIM) + j("M-1 19l7-7h24l7 7z", "#C4562F") + j("M13 12h10v18H13z", "#F1D9AE") + j("M10 13l8-11 8 11z", "#C4562F") + b(18, 17, 3, KRIM) + l("M18 15.500V17h1.500", K, 1) + j("M4 22h6v8H4zM26 22h6v8h-6z", "#4FA3B5") + j("M15.500 23h5v7h-5z", KAYU)],
    "Lampion Garden": [MALAM, "#2F5E3A", 29, l("M-2 5q20 8 40 0", EMAS, 1.400) + lampion(8, 16, .9, "#F59B2D") + lampion(28, 16, .9, "#F59B2D") + lampion(18, 19, 1.350, MERAH)],
    "Perahu Tambangan": [LANGIT, AIR, 23, riak + perahu],
    "Karavan Teh": [LANGIT, RUMPUT, 27, l("M30 26h6", K, 2.400) + j("M2 10h28v16H2z", "#8E2331") + j("M5 13h15v8H5z", "#FFEBC2") + j("M3 13l2-5h16l2 5z", "#2E6B4A") + j("M23 13h5v13h-5z", "#2E6B4A") + b(9, 28, 3.500, "#3A2A22") + b(23, 28, 3.500, "#3A2A22") + j("M9 16h4l-.6 5H9.600zM14.500 16h4l-.6 5h-2.800z", "#D98A45")],
    "Kabar Sungai": ["#FBE7B0", "#EBCB8E", 29, papan(j("M7 8h11v3H7z", MERAH, "") + j("M21 8h8v7h-8z", "#4FA3B5", "") + l("M7 14.500h11M7 18.500h22", K, 1.600))],
    "Titipan Pelanggan": ["#FBDCE4", "#EBCB8E", 28, j("M5 13h26v18H5z", "#D9A05B") + j("M15 13h6v18h-6z", MERAH, "") + l("M5 13h26v18H5z") + j("M18 13C10 14 7 8 10 6s7 1 8 7zM18 13c8 1 11-5 8-7s-7 1-8 7z", MERAH)],
    "Iuran": ["#EFE3C6", "#D9C7A0", 28, j("M5 17h26v15H5z", KAYU) + j("M3 13h30v5H3z", "#C98A4B") + l("M13 15.500h10", K, 2.200) + b(18, 7, 6, EMAS) + l("M18 4.500v5", K, 1.600) + j("M12 22h12v6H12z", KRIM)],
    "Berangkat": [LANGIT, AIR, 23, riak + perahu + j("M33 4H20V-1L10 8l10 9v-5h13z", EMAS)],
    "Air Surut": [SORE, "#A9804F", 22, l("M2 32q4-3 8 0M25 34q4-3 8 0", "#7A5630", 1.800) + '<g transform="rotate(-14 18 24)">' + perahu + "</g>" + j("M-2 33q6-4 11 0v5H-2z", AIR, "")],
    "Warung Teh": ["#FFE9B8", RUMPUT, 28, l("M13 7q-3-3 0-6M20 7q-3-3 0-6", K, 1.700) + j("M27 14q9 0 7 7-2 5-9 4", "none") + j("M6 11h22q0 17-7 18h-8Q6 28 6 11z", KRIM) + j("M8 13h18q0 4-1 6H9q-1-2-1-6z", "#C9783A", "") + j("M3 29h28v3H3z", MERAH)],
    "Kabut Tebal": ["#9FB4BC", "#6F8F9A", 26, geser(3, 2, .85, perahu) + j("M-2 14q0-6 7-5 3-7 11-4 7-4 11 3 9-1 9 6 0 4-6 4H4q-6 0-6-4z", "#F2F6F6") + l("M2 24h16M14 30h20", "#F2F6F6", 3.400)],
    "Dermaga": [LANGIT, AIR, 20, riak + j("M-2 24h27v4H-2z", KAYU) + l("M3 28v7M12 28v7M21 28v7", K, 2.600) + l("M21 24V13", K, 2.200) + j("M21 7h12l-3 3.500 3 3.500H21z", EMAS) + b(9, 20, 4, "#C98A4B") + l("M6 18.500h6M6 21.500h6", K, 1.200)]
  };
  function kunci(n) { return G36[n] ? n : /^(Dermaga|Pelabuhan)/.test(n) ? "Dermaga" : /^(Iuran|Sewa Tambat)/.test(n) ? "Iuran" : null; }
  function r(n) { return Math.round(n * 100) / 100; }
  // sisa = lebar di kanan yang tertutup label harga: bendanya digeser ke tengah bidang yang masih terlihat
  function gambar(nama, x, y, w, h, sisa) {
    var a = G36[kunci(nama)]; if (!a) return "";
    // tepi gambar boleh terpotong sedikit
    var lebar = w - (sisa || 0), s = Math.min(lebar / 32, h / 31), dy = (h - 36 * s) / 2, dx = (lebar - 36 * s) / 2;
    return '<svg x="' + r(x) + '" y="' + r(y) + '" width="' + r(w) + '" height="' + r(h) + '" overflow="hidden"><path d="M0 0h' + r(w) + "v" + r(h) + 'H0z" fill="' + a[0] + '"/><path d="M0 ' + r(Math.max(0, dy + a[2] * s)) + "h" + r(w) + "v" + r(h) + 'H0z" fill="' + a[1] + '"/><g transform="translate(' + r(dx) + " " + r(dy) + ") scale(" + r(s) + ')">' + a[3] + "</g></svg>";
  }
  g.JuraganTempat = { gambar: gambar, ada: function (n) { return !!kunci(n); }, NAMA: Object.keys(G36) };
  if (typeof module === "object" && module.exports) module.exports = g.JuraganTempat;
})(typeof window === "object" ? window : globalThis);
