/* Gaple: tata letak rangkaian balok. Murni hitungan, tanpa DOM. Satuan = setengah balok (balok 1 x 2).
   Balok pertama di baris tengah; ujung kanan berkelok ke bawah, ujung kiri berkelok ke atas. Balok kembar melintang.
   susun() memilih ukuran terbesar yang memuat seluruh rangkaian di meja W x H piksel. */
(function (g) {
  "use strict";
  var BESAR = 32, LANGKAH = .5;
  // Satu lengan dari x, baris y, arah d (1 kanan, -1 kiri) dalam lebar C; v = 1 berkelok ke bawah, -1 ke atas. dariA: separuh a yang menempel ke balok sebelumnya.
  function lengan(daftar, x, y, d, v, C, dariA, tebal) {
    var hasil = [];
    daftar.forEach(function (r) {
      var kb = r.a === r.b, p = kb ? 1 : 2, muat = d > 0 ? x + p <= C + 1e-9 : x - p >= -1e-9, t;
      if (muat) {
        // putar 0 = separuh a di atas; -90 = separuh a di kiri; 90 = separuh a di kanan
        t = { x: x + d * p / 2, y: y, putar: kb ? 0 : (d > 0) === dariA ? -90 : 90 }; x += d * p; tebal = kb ? 1 : .5;
      } else { // berbelok: balok berdiri di bawah/atas separuh terakhir, lalu arah berbalik
        t = { x: x - d * .5, y: y + v * (tebal + 1), putar: (v > 0) === dariA ? 0 : 180 };
        y += v * (tebal + 1.5); x -= d; d = -d; tebal = .5;
      }
      hasil.push(t);
    });
    return hasil;
  }
  function coba(rantai, awal, C) {
    var r0 = rantai[awal], kb = r0.a === r0.b, l = kb ? .5 : 1, tb = kb ? 1 : .5, x0 = C / 2;
    var kiri = lengan(rantai.slice(0, awal).reverse(), x0 - l, 0, -1, -1, C, false, tb), kanan = lengan(rantai.slice(awal + 1), x0 + l, 0, 1, 1, C, true, tb);
    var semua = kiri.reverse().concat([{ x: x0, y: 0, putar: kb ? 0 : -90 }], kanan), x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
    semua.forEach(function (t) { var a = t.putar % 180 ? 1 : .5, b = 1.5 - a; x1 = Math.min(x1, t.x - a); x2 = Math.max(x2, t.x + a); y1 = Math.min(y1, t.y - b); y2 = Math.max(y2, t.y + b); });
    return { balok: semua, x1: x1, x2: x2, y1: y1, y2: y2 };
  }
  // Hasil: { u: piksel per satuan, balok: [{x, y, putar}] titik tengah dalam satuan, ujung: [{x, y}] tengah separuh yang terbuka }
  function susun(rantai, awal, W, H) {
    if (!rantai.length) return { u: BESAR, balok: [], ujung: [] };
    var u = BESAR, h;
    for (; u > 4; u -= LANGKAH) { h = coba(rantai, awal, W / u); if ((h.y2 - h.y1) * u <= H) break; }
    var dx = W / u / 2 - (h.x1 + h.x2) / 2, dy = H / u / 2 - (h.y1 + h.y2) / 2;
    h.balok.forEach(function (t) { t.x += dx; t.y += dy; });
    var tepi = function (i, akhir) { var t = h.balok[i], r = rantai[i], s = r.a === r.b ? 0 : akhir ? .5 : -.5, a = t.putar * Math.PI / 180; return { x: t.x - Math.sin(a) * s, y: t.y + Math.cos(a) * s }; };
    return { u: u, balok: h.balok, ujung: [tepi(0, false), tepi(rantai.length - 1, true)] };
  }
  var api = { BESAR: BESAR, susun: susun };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GapleTata = api;
})(typeof window !== "undefined" ? window : globalThis);
