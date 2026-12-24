/* Mancala Dua Baris: aturan permainan (tanpa DOM; dipakai halaman dan uji Node _uji/test_mancala_inti.mjs).
   Papan 14 kotak: 0..5 lubang pemain 0, 6 lumbung pemain 0, 7..12 lubang pemain 1, 13 lumbung pemain 1.
   Tabur ke indeks berikutnya (berlawanan jarum jam), lumbung lawan dilewati. Lubang seberang i = 12 - i.
   Aturan (Kalah): tabur SATU putaran saja. Biji terakhir di lumbung sendiri -> main lagi; di lubang sendiri yang
   kosong dan seberangnya berisi -> ambil keduanya; selain itu giliran pindah. Satu sisi habis -> sisa biji masuk
   lumbung pemilik sisinya dan permainan selesai. Beda dari Congklak Koi: di sana 7 lubang dan tangan jalan terus. */
(function (root) {
  "use strict";
  var LUMBUNG = [6, 13], BIJI = 48, CONFIG = { hadiah: false };
  var milik = function (i) { return i >= 0 && i < 6 ? 0 : i > 6 && i < 13 ? 1 : -1; };
  var seberang = function (i) { return 12 - i; };

  function awal() { return { lubang: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], giliran: 0, selesai: false }; }
  function langkahSah(s) {
    var out = []; if (s.selesai) return out;
    for (var i = s.giliran * 7; i < s.giliran * 7 + 6; i++) if (s.lubang[i] > 0) out.push(i);
    return out;
  }

  // Satu langkah di tempat (mengubah l). Mengembalikan giliran berikutnya, atau -1 bila permainan selesai.
  // jejak (opsional) diisi {jenis:"ambil",dari,n} {jenis:"taruh",ke} {jenis:"tangkap",ke,lawan,n} {jenis:"sapu",p,dari:[{i,n}],n}.
  function jalan(l, p, i, jejak) {
    var n = l[i], pos = i, lewat = LUMBUNG[1 - p], toko = LUMBUNG[p], k, a = 0, b = 0;
    l[i] = 0; if (jejak) jejak.push({ jenis: "ambil", dari: i, n: n });
    while (n-- > 0) {
      pos = pos === 13 ? 0 : pos + 1; if (pos === lewat) pos = pos === 13 ? 0 : pos + 1;
      l[pos]++; if (jejak) jejak.push({ jenis: "taruh", ke: pos });
    }
    var lanjut = pos === toko ? p : 1 - p;
    if (pos !== toko && milik(pos) === p && l[pos] === 1 && l[12 - pos] > 0) {
      k = 1 + l[12 - pos]; l[toko] += k; l[pos] = 0;
      if (jejak) jejak.push({ jenis: "tangkap", ke: pos, lawan: 12 - pos, n: k });
      l[12 - pos] = 0;
    }
    for (k = 0; k < 6; k++) { a += l[k]; b += l[k + 7]; }
    if (a && b) return lanjut;
    if (a + b) {
      var sisi = a ? 0 : 1, dari = [];
      for (k = sisi * 7; k < sisi * 7 + 6; k++) if (l[k]) { dari.push({ i: k, n: l[k] }); l[k] = 0; }
      l[LUMBUNG[sisi]] += a + b; if (jejak) jejak.push({ jenis: "sapu", p: sisi, dari: dari, n: a + b });
    }
    return -1;
  }

  // Mengembalikan { state, jejak, hasil: "lagi"|"tangkap"|"ganti" }. state.selesai = true bila satu sisi habis.
  function main(s, i) {
    var p = s.giliran;
    if (s.selesai || !Number.isInteger(i) || milik(i) !== p || !s.lubang[i]) throw new Error("langkah tidak sah");
    var l = s.lubang.slice(), jejak = [], g = jalan(l, p, i, jejak);
    var tangkap = jejak.some(function (j) { return j.jenis === "tangkap"; }), taruh = jejak.filter(function (j) { return j.jenis === "taruh"; });
    var hasil = tangkap ? "tangkap" : taruh[taruh.length - 1].ke === LUMBUNG[p] ? "lagi" : "ganti";
    return { state: { lubang: l, giliran: g < 0 ? p : g, selesai: g < 0 }, jejak: jejak, hasil: hasil };
  }

  // 0 / 1 = pemenang, -1 = seri
  var pemenang = function (s) { return s.lubang[6] === s.lubang[13] ? -1 : s.lubang[6] > s.lubang[13] ? 0 : 1; };

  // Simpanan dari HP: hanya papan yang masih berjalan dan masuk akal yang diterima.
  function cekState(s) {
    if (!s || typeof s !== "object" || !Array.isArray(s.lubang) || s.lubang.length !== 14) return false;
    if (s.selesai !== false || (s.giliran !== 0 && s.giliran !== 1)) return false;
    var t = 0, a = 0, b = 0;
    for (var i = 0; i < 14; i++) {
      var v = s.lubang[i]; if (!Number.isInteger(v) || v < 0 || v > BIJI) return false;
      t += v; if (i < 6) a += v; else if (i > 6 && i < 13) b += v;
    }
    return t === BIJI && a > 0 && b > 0;
  }

  /* ---------- lawan komputer ---------- */
  // Nilai papan dari sisi pemain p: selisih lumbung, ditambah sedikit bobot biji yang masih di sisi sendiri.
  function nilai(l, p, selesai) {
    var d = l[LUMBUNG[p]] - l[LUMBUNG[1 - p]];
    if (selesai) return d * 100;
    var sisi = 0; for (var k = 0; k < 6; k++) sisi += l[p * 7 + k] - l[(1 - p) * 7 + k];
    return d + sisi * 0.15;
  }
  // Urutan coba: langkah yang berakhir di lumbung (main lagi) dulu, lalu lubang terdekat ke lumbung. Memperbanyak potongan alfa-beta.
  function urut(l, g) {
    var depan = [], lain = [];
    for (var k = 5; k >= 0; k--) { var i = g * 7 + k; if (l[i]) (l[i] % 13 === 6 - k ? depan : lain).push(i); }
    return depan.concat(lain);
  }
  // Minimax dengan pemangkasan alfa-beta. dalam = jumlah taburan ke depan (main lagi dihitung satu taburan).
  function cari(l, g, p, dalam, alfa, beta) {
    if (dalam === 0) return nilai(l, p, false);
    var calon = urut(l, g), maks = g === p, v = maks ? -Infinity : Infinity;
    for (var n = 0; n < calon.length; n++) {
      var l2 = l.slice(), g2 = jalan(l2, g, calon[n]);
      var x = g2 < 0 ? nilai(l2, p, true) : cari(l2, g2, p, dalam - 1, alfa, beta);
      if (maks) { if (x > v) v = x; if (v > alfa) alfa = v; } else { if (x < v) v = x; if (v < beta) beta = v; }
      if (alfa >= beta) break;
    }
    return v;
  }
  // Nilai tiap langkah sah (jendela penuh, supaya langkah yang sama bagus bisa dipilih acak).
  function nilaiLangkah(s, dalam) {
    return langkahSah(s).map(function (i) {
      var l = s.lubang.slice(), g = jalan(l, s.giliran, i);
      return { i: i, v: g < 0 ? nilai(l, s.giliran, true) : cari(l, g, s.giliran, dalam - 1, -Infinity, Infinity) };
    });
  }
  function terbaik(s, dalam, acak) {
    var semua = nilaiLangkah(s, dalam); if (!semua.length) return null;
    var maks = Math.max.apply(null, semua.map(function (x) { return x.v; }));
    var pilih = semua.filter(function (x) { return x.v >= maks - 1e-9; });
    return pilih[Math.floor((acak ? acak() : 0) * pilih.length)].i;
  }
  // Sulit: alfa-beta 8 taburan dari akar (jendela menyempit di akar juga), langkah pertama yang terbaik.
  function terbaikDalam(s, dalam) {
    var p = s.giliran, calon = urut(s.lubang, p), alfa = -Infinity, pilih = null;
    for (var n = 0; n < calon.length; n++) {
      var l = s.lubang.slice(), g = jalan(l, p, calon[n]);
      var x = g < 0 ? nilai(l, p, true) : cari(l, g, p, dalam - 1, alfa, Infinity);
      if (pilih === null || x > alfa) { alfa = x; pilih = calon[n]; }
    }
    return pilih;
  }
  // Mudah: acak, tapi lebih sering mengambil langkah yang paling untung saat itu juga. Sedang: 4 taburan. Sulit: 8 taburan.
  function pilihKomputer(s, level, acak) {
    acak = acak || Math.random;
    if (level === "mudah") {
      var sah = langkahSah(s);
      return acak() < 0.55 ? terbaik(s, 1, acak) : sah[Math.floor(acak() * sah.length)];
    }
    return level === "sulit" ? terbaikDalam(s, 8) : terbaik(s, 4, acak);
  }
  var petunjuk = function (s) { return terbaik(s, 4); };

  var api = { awal: awal, langkahSah: langkahSah, main: main, pemenang: pemenang, cekState: cekState, pilihKomputer: pilihKomputer, petunjuk: petunjuk,
    milik: milik, seberang: seberang, LUMBUNG: LUMBUNG, BIJI: BIJI, CONFIG: CONFIG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MancalaInti = api;
})(typeof window !== "undefined" ? window : globalThis);
