/* Tebak Huruf Koi: aturan murni, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_tebak-huruf_inti.mjs).
   Satu permainan = rangkaian 3 kata. Tiap kata: tebak huruf demi huruf, 6 kali salah = air kolam habis.
   Kata dipilih dari benih; simpanan hanya memuat benih, tingkat, urutan kata, dan huruf yang sudah ditebak (bukan katanya). */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  var CONFIG = { hadiah: false, nyawa: 6, rangkaian: 3, hindari: 10 };
  var KATEGORI = ["Minuman", "Makanan kopitiam", "Samarinda dan Kalimantan", "Hewan air", "Benda di kedai"];
  var ISI = [
    "KOPI|SUSU|JAHE|JAMU|SODA|SIRUP|DAWET|CENDOL|CINCAU|WEDANG|BOBA|MATCHA|LATTE|LIMUN|SERBAT|KOPYOR|" +
    "COKELAT|BANDREK|BAJIGUR|SEKOTENG|ESPRESO|SELASIH|TEMULAWAK|SARABBA|SEDUHAN|" +
    "TEH TARIK|KOPI TARIK|KOPI SUSU|TEH SUSU|ES CINCAU|TEH MELATI|TEH HIJAU|TEH HITAM|TEH OOLONG|COKELAT PANAS|SUSU JAHE|WEDANG JAHE|ES JERUK|KOPI HITAM|TEH LEMON|" +
    "ES KELAPA|AIR MINERAL|TEH TAWAR|TEH MANIS|JERUK NIPIS|KOPI JAHE|ES CENDOL|SUSU KEDELAI|ES CAMPUR|TEH POCI|TEH SERAI|KUNYIT ASAM|BERAS KENCUR|ES TELER",
    "ROTI|KAYA|TELUR|BAKPAO|BUBUR|PISANG|DIMSUM|SIOMAY|LUMPIA|NASI|TAHU|CAKWE|KETAN|SELAI|KEJU|SATE|SOTO|LAKSA|BIHUN|BAKMI|BAKSO|MANTAU|DONAT|SAMBAL|LEMPER|PASTEL|KROKET|BOLU|APEM|SERABI|KLEPON|HAKAU|" +
    "SRIKAYA|MENTEGA|KWETIAU|PANGSIT|KERUPUK|MARTABAK|GORENGAN|SINGKONG|LONTONG|KETUPAT|RISOLES|NAGASARI|" +
    "ROTI BAKAR|ROTI KAYA|NASI LEMAK|NASI KUNING|MIE GORENG|BUBUR AYAM|PISANG GORENG|ROTI CANAI|KUE LAPIS|ROTI KUKUS|DIMSUM MENTAI|BAKPAO AYAM|TAHU GORENG|KUE CUBIT|ONDE ONDE|" +
    "KUE PUTU|NASI GORENG|MIE AYAM|KETAN HITAM|BUBUR KACANG|TELUR DADAR|ROTI TAWAR|SELAI KACANG|KUE BULAN|TELUR REBUS",
    "ULIN|MANDAU|DAYAK|LAMIN|KUTAI|BERAU|BORNEO|TEPIAN|KAPUAS|BARITO|MELAK|PASER|SAMPIT|BINGKA|WADAI|ROTAN|SUNGAI|HUTAN|SARUNG|TENUN|PERAHU|RAKIT|JUKUNG|" +
    "MAHAKAM|BONTANG|DERAWAN|AMPLANG|ENGGANG|KETINTING|TARAKAN|PONTIANAK|MARTAPURA|MERATUS|SANGATTA|ORANGUTAN|BEKANTAN|NUNUKAN|MALINAU|PALARAN|KAKABAN|MARATUA|SANGALAKI|SAMBOJA|SAMARINDA|" +
    "TENGGARONG|BALIKPAPAN|BANJARMASIN|SINGKAWANG|KALIMANTAN|SUNGAI MAHAKAM|PULAU DERAWAN|RUMAH LAMIN|BURUNG ENGGANG|KAYU ULIN|HUTAN HUJAN|ANGGREK HITAM|KAIN TENUN|ULAP DOYO|" +
    "SOTO BANJAR|KOTA TEPIAN|PASAR PAGI|DESA PAMPANG|DANAU SEMAYANG|SARUNG TENUN|PASAR TERAPUNG|RUMAH PANGGUNG",
    "IKAN|UDANG|CUMI|PENYU|KATAK|BEBEK|ANGSA|LELE|PATIN|NILA|GABUS|PAUS|PARI|BELUT|KERANG|SIPUT|PESUT|KODOK|BUAYA|GURAME|BAWAL|TUNA|SALMON|KAKAP|TERI|BELIDA|KEONG|GURITA|KERAPU|HARUAN|BAUNG|SEPAT|DUYUNG|ARWANA|MUJAIR|TIRAM|BERUDU|" +
    "KEPITING|LOBSTER|BANDENG|TONGKOL|TENGGIRI|JELAWAT|TERIPANG|KECEBONG|CAKALANG|RAJUNGAN|TERITIP|" +
    "LUMBA LUMBA|UBUR UBUR|BERANG BERANG|KUDA LAUT|BINTANG LAUT|KURA KURA|IKAN KOI|IKAN MAS|IKAN CUPANG|IKAN HIAS|ANJING LAUT|SINGA LAUT|UDANG GALAH|IKAN PATIN|PESUT MAHAKAM|" +
    "IKAN GABUS|IKAN BELIDA|KUDA NIL|IKAN PARI|PAUS BIRU|IKAN BADUT|IKAN TERBANG",
    "GELAS|MEJA|KURSI|SENDOK|GARPU|PIRING|TEKO|CEREK|NAMPAN|KOMPOR|PANCI|WAJAN|TERMOS|TISU|LAMPU|KIPAS|STRUK|NOTA|MENU|KULKAS|TOPLES|SERBET|BANGKU|PAYUNG|PISAU|EMBER|BAKI|KETEL|BOTOL|" +
    "CANGKIR|SARINGAN|SEDOTAN|CELEMEK|LAMPION|ETALASE|MANGKUK|TATAKAN|SPANDUK|KARAVAN|GEROBAK|TIMBANGAN|TALENAN|CELENGAN|KALENDER|" +
    "PAPAN MENU|KOTAK TISU|KIPAS ANGIN|MESIN KASIR|LACI UANG|TEMPAT SAMPAH|SENDOK TEH|CANGKIR KOPI|GELAS KACA|KERTAS NOTA|PAPAN TULIS|LAMPU GANTUNG|MEJA KAYU|KURSI PLASTIK|" +
    "KOMPOR GAS|TEKO TEH|DAUN TEH|GULA AREN|SARINGAN TEH|PENJEPIT ES|JAM DINDING|TAPLAK MEJA|KAIN LAP|BUKU MENU"
  ];
  var BANK = [];
  ISI.forEach(function (teks, k) { teks.split("|").forEach(function (w) { BANK.push({ w: w, k: k }); }); });
  var TINGKAT = ["mudah", "sedang", "sulit"];

  function tingkatKata(w) {
    var n = w.replace(/ /g, "").length;
    if (w.indexOf(" ") >= 0 || n >= 10) return "sulit";
    return n >= 7 ? "sedang" : n >= 4 ? "mudah" : null;
  }
  function daftar(tingkat) { var o = []; BANK.forEach(function (x, i) { if (tingkatKata(x.w) === tingkat) o.push(i); }); return o; }

  // mulberry32: acak berbenih, hasil sama di semua HP
  function acak(benih) {
    var a = benih >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function pilih(tingkat, benih, lewati) {
    var calon = daftar(tingkat).filter(function (i) { return lewati.indexOf(i) < 0; }), r = acak(benih), o = [];
    while (o.length < CONFIG.rangkaian && calon.length) o.push(calon.splice(Math.floor(r() * calon.length), 1)[0]);
    return o;
  }
  function riwayat(lewati, kataBaru) { return lewati.concat(kataBaru).slice(-CONFIG.hindari); }

  function baru(tingkat, benih, lewati) {
    lewati = (lewati || []).slice(-CONFIG.hindari);
    return { tingkat: tingkat, benih: benih >>> 0, lewati: lewati, kata: pilih(tingkat, benih >>> 0, lewati), ke: 0, tebak: [], petunjuk: null, salah: 0, akhir: null, hasil: [], selesai: false };
  }
  function kata(s) { return BANK[s.kata[s.ke]].w; }
  function kategori(s) { return KATEGORI[BANK[s.kata[s.ke]].k]; }
  function dibuka(s, c) { return c === " " || c === s.petunjuk || s.tebak.indexOf(c) >= 0; }
  function terbuka(s) { return kata(s).split("").map(function (c) { return dibuka(s, c) ? c : null; }); }
  function sisa(s) { return CONFIG.nyawa - s.salah; }
  function bintang(salah, petunjuk) { return Math.max(1, (salah <= 1 ? 3 : salah <= 3 ? 2 : 1) - (petunjuk ? 1 : 0)); }
  function posisi(w, h) { var o = []; for (var i = 0; i < w.length; i++) if (w[i] === h) o.push(i); return o; }
  function lengkap(s) { return kata(s).split("").every(function (c) { return dibuka(s, c); }); }
  function cekAkhir(s) {
    if (lengkap(s)) s.akhir = { menang: true, bintang: bintang(s.salah, s.petunjuk) };
    else if (s.salah >= CONFIG.nyawa) s.akhir = { menang: false, bintang: 0 };
    return { menang: !!s.akhir && s.akhir.menang, kalah: !!s.akhir && !s.akhir.menang };
  }

  function tebak(s, h) {
    var gagal = { ok: false, benar: false, posisi: [], menang: false, kalah: false };
    if (s.selesai || s.akhir || typeof h !== "string" || !/^[A-Za-z]$/.test(h)) return gagal;
    h = h.toUpperCase();
    if (h === s.petunjuk || s.tebak.indexOf(h) >= 0) return gagal;
    var p = posisi(kata(s), h);
    s.tebak.push(h); if (!p.length) s.salah++;
    var a = cekAkhir(s);
    return { ok: true, benar: p.length > 0, posisi: p, menang: a.menang, kalah: a.kalah };
  }
  // Buka satu huruf yang belum terbuka (dipilih dari benih, bukan huruf pertama). Sekali per kata.
  function petunjuk(s) {
    if (s.selesai || s.akhir || s.petunjuk) return { ok: false };
    var w = kata(s), calon = [];
    w.split("").forEach(function (c) { if (!dibuka(s, c) && calon.indexOf(c) < 0) calon.push(c); });
    var h = calon[Math.floor(acak(s.benih + 97 * (s.ke + 1) + s.tebak.length)() * calon.length)];
    s.petunjuk = h;
    var a = cekAkhir(s);
    return { ok: true, huruf: h, posisi: posisi(w, h), menang: a.menang };
  }
  // Kata selesai → kata berikutnya. Mengembalikan false kalau kata belum selesai.
  function lanjut(s) {
    if (!s.akhir || s.selesai) return false;
    s.hasil.push(s.akhir.bintang);
    if (s.ke >= CONFIG.rangkaian - 1) s.selesai = true;
    else { s.ke++; s.tebak = []; s.petunjuk = null; s.salah = 0; }
    s.akhir = null;
    return true;
  }
  function skor(s) { return s.hasil.filter(function (b) { return b > 0; }).length; }

  function simpanan(s) { return { v: 1, t: s.tingkat, b: s.benih, l: s.lewati.slice(), ke: s.ke, h: s.hasil.slice(), g: s.tebak.join(""), p: s.petunjuk || "" }; }
  function bulat(n, maks) { return Number.isInteger(n) && n >= 0 && n <= maks; }
  // Bentuk dan isi dicek; apa pun yang janggal = null (permainan tersimpan diabaikan).
  function dariSimpanan(d) {
    if (!d || typeof d !== "object" || d.v !== 1 || TINGKAT.indexOf(d.t) < 0 || !bulat(d.b, 4294967295)) return null;
    if (!Array.isArray(d.l) || d.l.length > CONFIG.hindari || !d.l.every(function (i) { return bulat(i, BANK.length - 1); })) return null;
    if (!bulat(d.ke, CONFIG.rangkaian - 1) || !Array.isArray(d.h) || d.h.length !== d.ke || !d.h.every(function (b) { return bulat(b, 3); })) return null;
    if (typeof d.g !== "string" || !/^[A-Z]{0,26}$/.test(d.g) || typeof d.p !== "string" || !/^[A-Z]?$/.test(d.p)) return null;
    var s = baru(d.t, d.b, d.l);
    if (s.kata.length !== CONFIG.rangkaian) return null;
    s.ke = d.ke; s.hasil = d.h.slice();
    var w = kata(s), g = d.g.split(""), salah = 0, i;
    for (i = 0; i < g.length; i++) {
      if (g.indexOf(g[i]) !== i || salah >= CONFIG.nyawa) return null; // huruf dobel, atau menebak sesudah air habis
      if (w.indexOf(g[i]) < 0) salah++;
    }
    if (d.p && (w.indexOf(d.p) < 0 || g.indexOf(d.p) >= 0)) return null;
    s.tebak = g; s.salah = salah; s.petunjuk = d.p || null;
    cekAkhir(s);
    return s;
  }

  var api = { CONFIG: CONFIG, KATEGORI: KATEGORI, BANK: BANK, tingkatKata: tingkatKata, daftar: daftar, pilih: pilih, riwayat: riwayat, baru: baru, kata: kata, kategori: kategori,
    terbuka: terbuka, sisa: sisa, bintang: bintang, tebak: tebak, petunjuk: petunjuk, lanjut: lanjut, skor: skor, simpanan: simpanan, dariSimpanan: dariSimpanan };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TebakInti = api;
})(typeof window !== "undefined" ? window : globalThis);
