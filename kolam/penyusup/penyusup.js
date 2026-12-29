/* Penyusup di Kedai: layar dan alur main. Satu tampilan untuk dua sumber: ruang.js (server) dan latihan di HP (inti.js + bot).
   Aturan layar malam: SEMUA peran melihat judul, susunan, gerak, dan tombol yang sama. Yang berbeda hanya isi kartu intip, dan itu cuma
   terbuka selama jari menahan tombol. Jadi orang di sebelah tidak bisa menebak peran dari layar atau dari ketukan. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.PenyusupInti, app = document.getElementById("app"), el = R.el, id = function (x) { return document.getElementById(x); };
  var JUDUL = "Penyusup di Kedai", K_TUTOR = "py-tutor", REAKSI = ["Mencurigakan!", "Bukan aku!", "Hmm…", "Hahaha!"];
  var NAMA_BOT = ["Melati", "Cengkeh", "Pandan", "Jahe", "Serai", "Kunyit", "Pala", "Lada", "Kemiri", "Ketumbar", "Salam", "Wijen", "Vanila", "Kencur"], K_LATIHAN = 6, KEDAI_GELAP = { peran: 1, malam: 1 };
  var view = "lobi", sesi = 0, sumber = null, V = null, kunci = "", pilih = null, kirim = false, jamDetik = 0, detikAkhir = -1, reaksiLama = {}, sudahIntip = false, mengintip = 0;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- gambar (SVG tetap dari kode, digambar sendiri) ---------- */
  var WARNA = ["#B3262E", "#2F6F8F", "#C9A24B", "#2F7A4F", "#6B4A8F", "#D9822B", "#C2577B", "#6E7B75", "#2E8C84", "#8A5A3B", "#1F4E9E", "#7D1D5A", "#5C7A1F", "#3A3F47", "#B4552D"];
  var TANDA = [
    '<path d="M12 3C5 8 5 16 12 21 19 16 19 8 12 3zM12 9v12"/>', '<circle cx="12" cy="12" r="7"/>', '<path d="M12 3l9 16H3z"/>', '<path d="M5 5h14v14H5z"/>', '<path d="M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.8z"/>',
    '<path d="M16 3a9 9 0 1 0 0 18 7 7 0 0 1 0-18z"/>', '<path d="M12 20C5 15 3 12 3 8.500a4.500 4.500 0 0 1 9-1.500 4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20z"/>', '<path d="M12 3l8 9-8 9-8-9z"/>', '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>', '<path d="M3 9q4.500-6 9 0t9 0M3 17q4.500-6 9 0t9 0" class="py-garis"/>',
    '<path d="M14 2L5 13h6l-2 9 10-12h-6z"/>', '<circle cx="12" cy="12" r="6.500" class="py-garis"/>', '<path d="M4 4h16l-8 8zM4 20h16l-8-8z"/>', '<path d="M5 5l14 14M19 5L5 19" class="py-garis"/>', '<path d="M4 6h4v12H4zM10 6h4v12h-4zM16 6h4v12h-4z"/>'
  ];
  document.body.insertAdjacentHTML("beforeend", '<svg class="py-simbol" width="0" height="0" aria-hidden="true" focusable="false">' +
    '<symbol id="py-gelas" viewBox="0 0 48 52"><path d="M38 20h3.500a5.500 5.500 0 0 1 0 15H36" fill="none" stroke="currentColor" stroke-width="4"/><path d="M6 14h33l-3 31a4 4 0 0 1-4 3.500H13a4 4 0 0 1-4-3.500z" fill="currentColor" stroke="#1F2A25" stroke-width="2.500" stroke-linejoin="round"/><path d="M5 14c0-5 4-4 6-7 3-4 7-2 9-3 4-2 7 0 8 3 5-1 6 3 11 7z" fill="#FFF6DD" stroke="#1F2A25" stroke-width="2.500" stroke-linejoin="round"/></symbol>' +
    '<g id="py-saudara"><path d="M10 40h28l-3 32H13z" fill="#C2577B"/><path d="M9 40c0-6 5-4 7-8 4-4 6-1 9-3 5-1 7 3 9 5 4 0 4 3 5 6z" fill="#F6EFDF"/><circle cx="19" cy="52" r="1.200"/><circle cx="29" cy="52" r="1.200"/><path d="M20 59q4 4 8 0" fill="none"/></g>' +
    TANDA.map(function (t, i) { return '<symbol id="py-t' + i + '" viewBox="0 0 24 24">' + t + "</symbol>"; }).join("") + "</svg>");
  function cangkir(k) { var s = document.createElement("span"); s.className = "py-cangkir"; s.innerHTML = svgCangkir(k); return s; } // k = nomor kursi, angka
  function svgCangkir(k) { return '<svg viewBox="0 0 48 52" aria-hidden="true" style="color:' + WARNA[k] + '"><use href="#py-gelas"/><use href="#py-t' + k + '" x="13" y="20" width="20" height="20" class="py-tanda"/></svg>'; }
  function lampion(x, y, i) { return '<g class="py-lampion py-l' + i + '" style="transform-origin:' + x + 'px 0"><path d="M' + x + " 0V" + (y - 17) + '" stroke="#1F2A25" stroke-width="2"/><circle class="py-cahaya" cx="' + x + '" cy="' + y + '" r="40"/><path d="M' + (x - 8) + " " + (y - 17) + 'h16M' + (x - 8) + " " + (y + 17) + 'h16M' + x + " " + (y + 17) + 'v13" stroke="#C9A24B" stroke-width="4"/><ellipse cx="' + x + '" cy="' + y + '" rx="20" ry="16" fill="#B3262E" stroke="#1F2A25" stroke-width="2.500"/><path d="M' + (x - 8) + " " + (y - 14) + "q-7 14 0 28M" + (x + 8) + " " + (y - 14) + "q7 14 0 28M" + x + " " + (y - 16) + 'v32" fill="none" stroke="#F2B544" stroke-width="1.500"/></g>'; }
  function toples(x, teks, kelas) { return '<g class="' + kelas + '"><rect x="' + (x - 21) + '" y="88" width="42" height="9" rx="3" fill="#8A5A3B" stroke="#1F2A25" stroke-width="2.500"/><path d="M' + (x - 23) + " 97h46v36a5 5 0 0 1-5 5h-36a5 5 0 0 1-5-5z" + '" fill="#EAF1EC" stroke="#1F2A25" stroke-width="2.500"/><path d="M' + (x - 21) + " 112q10-6 21 0t21 0v20a4 4 0 0 1-4 4h-34a4 4 0 0 1-4-4z" + '" fill="#fff"/><rect x="' + (x - 18) + '" y="112" width="36" height="16" rx="2" fill="#F6EFDF" stroke="#1F2A25" stroke-width="1.500"/><text x="' + x + '" y="124.500">' + teks + "</text></g>"; }
  // Bayangan bersarung: selalu lewat di awal malam, sama di semua HP.
  var BAYANGAN = '<g class="py-bayangan"><path d="M-34 74C-36 30-24 2 0 0 24 2 36 30 34 74z" fill="#0A0F0D"/><path d="M14 4q16-10 20 2-8 8-18 4z" fill="#0A0F0D"/><path d="M-17 24q17-9 34 0v9q-17 6-34 0z" fill="#D9B27A"/><circle cx="-7" cy="29" r="3"/><circle cx="8" cy="29" r="3"/><path d="M-30 46q30 12 60 0M-32 60q32 12 64 0" fill="none" stroke="#24352D" stroke-width="3"/><path d="M-28 50q-22-2-30 8" fill="none" stroke="#0A0F0D" stroke-width="10" stroke-linecap="round"/></g>';
  function kedai() {
    return '<svg class="py-kedai" viewBox="0 0 400 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect class="py-dinding" width="400" height="190"/>' +
      '<g class="py-jendela"><rect x="148" y="22" width="104" height="74" rx="6" class="py-langit"/><circle class="py-surya" cx="200" cy="58" r="17"/><g class="py-bulan"><path d="M206 38a20 20 0 1 0 14 33 24 24 0 0 1-14-33z" fill="#F6EFDF"/><circle cx="166" cy="40" r="1.800" fill="#F6EFDF"/><circle cx="238" cy="46" r="1.800" fill="#F6EFDF"/><circle cx="176" cy="80" r="1.500" fill="#F6EFDF"/></g><rect x="148" y="22" width="104" height="74" rx="6" fill="none" stroke="#1F2A25" stroke-width="5"/><path d="M200 22v74M148 58h104" stroke="#1F2A25" stroke-width="3"/></g>' +
      lampion(46, 44, 1) + lampion(112, 30, 2) + lampion(290, 32, 3) + '<g transform="translate(300 66)">' + BAYANGAN + "</g>" +
      toples(70, "GULA", "py-gula") + toples(332, "GARAM", "py-garam") +
      '<path class="py-uap" d="M186 112q-7-8 0-16t0-16M202 112q7-8 0-16t0-16"/><path d="M168 138c-8-22 6-34 28-34s36 12 28 34z" fill="#2F7A4F" stroke="#1F2A25" stroke-width="2.500"/><path d="M223 124l19-12v8l-15 14M168 116h-7a8 8 0 0 0 0 16h7M184 104a12 7 0 0 1 24 0" fill="none" stroke="#1F2A25" stroke-width="3.500"/>' +
      '<rect x="-4" y="138" width="408" height="56" class="py-meja"/><path d="M-4 140h408" stroke="#1F2A25" stroke-width="3.500"/><path d="M0 158h400M0 176h400" class="py-serat"/></svg>';
  }
  // Lambang tiap peran (nomor sama dengan inti.js), untuk kartu intip, daftar peran, dan ringkasan akhir.
  var LAMBANG = [
    "",
    '<path d="M18 72C16 36 26 16 44 14c18 2 28 22 26 58z" fill="#24352D"/><path d="M56 16q12-8 16 2-6 6-14 3z" fill="#24352D"/><path d="M31 34q13-7 26 0v8q-13 5-26 0z" fill="#D9B27A"/><circle cx="39" cy="38" r="2"/><circle cx="50" cy="38" r="2"/>',
    '<path d="M20 40h36l-3 28H23z" fill="#D9822B"/><path d="M56 46h6a7 7 0 0 1 0 14h-7" fill="none"/><path d="M30 32q-5-6 0-12M42 32q5-6 0-12" fill="none"/><path d="M62 14L48 46" stroke-width="5"/><ellipse cx="64" cy="12" rx="6" ry="4" fill="#F6EFDF"/>',
    '<path d="M44 12l28 10c0 26-8 42-28 52-20-10-28-26-28-52z" fill="#2F6F8F"/><path d="M30 52c-5-12 4-19 14-19s19 7 14 19z" fill="#F6EFDF"/><path d="M57 45l9-6M30 42h-5a4 4 0 0 0 0 8h4" fill="none"/>',
    '<path d="M14 74C12 36 22 14 40 12c18 2 28 24 26 62z" fill="#24352D"/><path d="M52 14q12-8 16 2-6 6-14 3z" fill="#24352D"/><path d="M62 56l12 20" stroke-width="5" fill="none"/><path d="M26 30q19-9 38 0v15c0 14-9 22-19 22s-19-8-19-22z" fill="#F6EFDF"/><path d="M33 42q4-5 8 0M49 42q4-5 8 0M36 52q9 9 18 0" fill="none"/><path d="M31 49h3M56 49h3" stroke="#D86A6A" stroke-width="4"/>',
    '<path d="M22 50l5 20h11l-5-22" fill="#8A5A3B"/><path d="M14 36h14l30-18v46L28 50H14a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4z" fill="#B3262E"/><path d="M28 36v14" fill="none"/><ellipse cx="58" cy="41" rx="6" ry="23" fill="#D9822B"/><path d="M71 30q5 11 0 22M78 22q9 19 0 38" fill="none"/>',
    '<path d="M44 6v8" fill="none"/><rect x="31" y="14" width="26" height="62" rx="12" fill="#C98B52"/><path d="M31 26h26M31 64h26" fill="none"/><path d="M44 33v24" stroke-width="8"/><path d="M76 18L60 44" stroke="#1F2A25" stroke-width="9"/><path d="M76 18L60 44" stroke="#E9D9B4" stroke-width="4"/><path d="M20 34q-6 11 0 22M12 28q-9 17 0 34" fill="none"/>',
    '<path d="M28 42V30a16 16 0 0 1 32 0v12" fill="none" stroke-width="9"/><path d="M28 42V30a16 16 0 0 1 32 0v12" fill="none" stroke="#C9D3CD" stroke-width="4"/><rect x="18" y="40" width="52" height="36" rx="7" fill="#C9A24B"/><circle cx="44" cy="54" r="5"/><path d="M44 56v9" stroke-width="5"/>',
    '<path d="M37 24v10C25 39 20 48 20 58c0 12 9 18 24 18s24-6 24-18c0-10-5-19-17-24V24z" fill="#EAF1EC"/><path d="M22 52q11-6 22 0t22 0c4 16-6 23-22 23S18 68 22 52z" fill="#6B4A8F"/><rect x="35" y="10" width="18" height="15" rx="3" fill="#8A5A3B"/><circle cx="36" cy="62" r="2.500" fill="#EAF1EC" stroke="none"/><circle cx="50" cy="66" r="3.500" fill="#EAF1EC" stroke="none"/><path d="M70 14v10M65 19h10" fill="none"/>',
    '<path d="M16 14l15 11q13-4 26 0l15-11 2 32c0 18-13 28-30 28S14 64 14 46z" fill="#1F2A25"/><ellipse cx="32" cy="45" rx="7" ry="8" fill="#F2B544"/><ellipse cx="56" cy="45" rx="7" ry="8" fill="#F2B544"/><path d="M32 41v8M56 41v8"/><path d="M41 56h6l-3 4z" fill="#E07C8A" stroke="#E07C8A"/><path d="M44 61q-5 6-9 2M44 61q5 6 9 2M24 57L8 54M24 62L9 66M64 57l16-3M64 62l15 4" fill="none" stroke="#C9D3CD" stroke-width="2"/>',
    '<path d="M52 22v-8" fill="none" stroke-width="5"/><rect x="36" y="8" width="34" height="13" rx="3" fill="#F2B544"/><path d="M20 30h48l6 24H14z" fill="#2E8C84"/><rect x="26" y="34" width="22" height="9" rx="2" fill="#F6EFDF"/><path d="M55 38h1M63 38h1M29 49h1M38 49h1M47 49h1M56 49h1M65 49h1" stroke-width="5"/><rect x="10" y="54" width="68" height="20" rx="4" fill="#24635E"/><path d="M38 64h12" stroke="#F2B544" stroke-width="5"/>',
    '<path d="M22 76c0-10 10-15 22-15s22 5 22 15z" fill="#2F7A4F"/><path d="M24 32h40v14c0 13-9 20-20 20s-20-7-20-20z" fill="#D9B27A"/><path d="M22 32l3-20q19-6 38 0l3 20q-22-6-44 0z" fill="#1F2A25"/><circle cx="36" cy="42" r="1.500"/><circle cx="52" cy="42" r="1.500"/><path d="M44 50q-5-5-12 1 6 4 12 1 6 3 12-1-7-6-12-1z" fill="#1F2A25"/><path d="M40 59q4 2 8 0" fill="none"/>',
    '<use href="#py-saudara"/><use href="#py-saudara" x="40"/><path d="M44 25c-7-5-8-8-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-1 6-8 11z" fill="#B3262E"/>',
    '<path d="M44 4l17 28H27z" fill="#2F6F8F"/><circle cx="44" cy="6" r="4" fill="#F2B544"/><path d="M36 21h16" fill="none" stroke="#F2B544"/><circle cx="44" cy="50" r="24" fill="#E3B98A"/><path d="M31 46q4-5 8 0" fill="none"/><circle cx="54" cy="45" r="2"/><path d="M33 56q11 7 22 0" fill="none"/><path d="M42 59v8a5 5 0 0 0 10 0v-9q-5 2-10 1z" fill="#E07C8A"/>'
  ];
  function lambang(p) { return '<svg viewBox="0 0 88 88" aria-hidden="true" fill="#1F2A25" stroke="#1F2A25" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' + LAMBANG[p] + "</svg>"; }

  /* ---------- kata ---------- */
  // isi + malam = kartu intip (untuk pemegangnya); tugas = daftar peran yang bisa dibuka semua orang.
  var TEBAK = "Malam hari, tunjuk orang yang kamu curigai. Tebakanmu dihitung di akhir.", GARAM = "Tiap malam, tunjuk orang yang tehnya diberi garam. Besok dia pulang karena sakit perut.";
  var KUBU = ["Kubu kedai", "Kubu penyusup", "Main sendiri"];
  var PERAN = [null,
    { nama: "Penyusup", isi: "Kamu yang menukar gula dengan garam. Jangan sampai ketahuan.", malam: GARAM, tugas: "Tiap malam memilih siapa yang dibuat sakit perut, bareng teman satu kubunya." },
    { nama: "Pencicip", isi: "Lidahmu tajam. Tiap malam kamu memeriksa teh satu orang.", malam: "Tunjuk orang yang mau diperiksa. Paginya, intip lagi: dia penyusup atau bukan.", tugas: "Tiap malam memeriksa satu orang: penyusup atau bukan." },
    { nama: "Penjaga Teko", isi: "Tiap malam kamu melindungi satu orang supaya tidak sakit perut.", malam: "Tunjuk orang yang tehnya kamu jaga. Tidak boleh orang yang sama dua malam berturut-turut.", tugas: "Tiap malam melindungi satu orang, bergantian." },
    { nama: "Penyamar", isi: "Kamu kawan Penyusup. Kalau dicicipi, tehmu terasa bersih.", malam: GARAM, tugas: "Ikut memilih korban. Pencicip melihatnya sebagai orang bersih." },
    { nama: "Tukang Gosip", isi: "Kamu kawan Penyusup. Orang yang kamu tunjuk malam ini tampak seperti penyusup di mata Pencicip.", malam: "Satu ketukan untuk dua hal: memilih calon korban dan menyebar gosip tentang dia.", tugas: "Ikut memilih korban. Orang yang ditunjuknya malam itu tampak seperti penyusup di mata Pencicip." },
    { nama: "Tukang Ronda", isi: "Tiap malam kamu mengikuti satu orang dan tahu ke siapa dia pergi.", malam: "Tunjuk orang yang mau diikuti, lalu intip lagi paginya. Semua orang keluar malam, jadi belum tentu dia jahat.", tugas: "Tiap malam mengikuti satu orang dan tahu ke siapa orang itu pergi." },
    { nama: "Tukang Kunci", isi: "Tiap malam kamu mengunci satu orang. Dia tidak bisa berbuat apa-apa, tapi juga aman sampai pagi.", malam: "Tunjuk orang yang pintunya mau dikunci.", tugas: "Tiap malam mengunci satu orang: tidak bisa berbuat apa-apa, tapi aman sampai pagi." },
    { nama: "Juru Racik", isi: "Kamu punya satu botol teh pahit. Siapa pun yang meminumnya langsung pulang.", malam: "", tugas: "Sekali saja, mulai malam kedua, bisa memulangkan satu orang dengan teh pahit." },
    { nama: "Kucing Kedai", isi: "Kalau kamu dibuat pulang, orang terakhir yang kamu tandai ikut pulang bersamamu.", malam: "Tunjuk orang yang mau ditandai. Kalau kamu Lewati, tanda yang lama tetap berlaku.", tugas: "Kalau dibuat pulang, orang terakhir yang ditandainya ikut pulang." },
    { nama: "Kasir", isi: "Suaramu dihitung dua saat memilih siapa yang disuruh pulang.", malam: TEBAK, tugas: "Suaranya dihitung dua." },
    { nama: "Pemilik Kedai", isi: "Pertama kali kamu terpilih, kamu batal pulang. Sejak itu semua orang tahu siapa kamu.", malam: TEBAK, tugas: "Pertama kali terpilih lewat suara, ia batal pulang dan semua jadi tahu siapa dia." },
    { nama: "Si Kembar", isi: "Kamu punya saudara kembar di meja ini. Kalian berdua pasti bersih.", malam: TEBAK, tugas: "Dua orang yang saling tahu bahwa mereka bersih." },
    { nama: "Tamu Iseng", isi: "Kamu menang sendiri kalau disuruh pulang lewat suara. Buat mereka curiga padamu.", malam: TEBAK, tugas: "Menang sendiri kalau disuruh pulang lewat suara. Yang lain tetap lanjut main." }
  ];
  function kubu(p) { return I.jahat(p) ? 1 : p === I.TAMU ? 2 : 0; }
  // Susunan umum untuk n orang: jenis peran dan jumlahnya, tidak pernah siapa.
  function daftarPeran(n) {
    var a = I.ATURAN[n].susunan, d = el("details", "py-lipat py-susunan"), u = el("ul"); d.append(el("summary", "", "Peran di permainan ini"), u);
    a.forEach(function (p, i) {
      if (a.indexOf(p) !== i) return; var li = el("li", "py-k" + kubu(p)), l = el("span", "py-lambang"), t = el("div"), n = a.filter(function (x) { return x === p; }).length; l.innerHTML = lambang(p);
      t.append(el("b", "", PERAN[p].nama + (n > 1 ? " (" + n + " orang)" : "")), el("small", "", KUBU[kubu(p)]), el("p", "", PERAN[p].tugas)); li.append(l, t); u.append(li);
    }); return d;
  }
  function kursi(k) { return V.kursi.filter(function (x) { return x.kursi === k; })[0] || { kursi: k, nama: "Pemain" }; }
  function nama(k) { return k === V.aku ? "Kamu" : kursi(k).nama; }
  function daftarNama(a) { a = a.map(nama); return a.length < 3 ? a.join(" dan ") : a.slice(0, -1).join(", ") + ", dan " + a[a.length - 1]; }
  function ketahuan() { var a = V.main.kabar.filter(function (k) { return k.batal !== null; }); return a.length ? a[0].batal : null; } // Pemilik Kedai yang sudah dikenal semua orang
  function pergi(k) { return [k.pulang, k.ikut].filter(function (x) { return x !== null; }); }
  function aturan() { return I.ATURAN[V.main.n || V.kursi.length]; }
  function titik(t) { return t.replace(/\.\.(?= |$)/g, ".").replace(/([^.!?] )Kamu\b/g, "$1kamu"); } // nama yang berakhir titik ("Yohanes W."), dan "kamu" di tengah kalimat
  function terakhir() { var k = V.main.kabar; return k[k.length - 1]; }
  function awal() { return V.main.hari === 1; }

  /* ---------- lobi ---------- */
  function suasana(f) { var c = document.documentElement.classList; c.toggle("py-gelap", !!KEDAI_GELAP[f]); c.toggle("py-terang", !!f && !KEDAI_GELAP[f]); }
  function bersihkan() { sesi++; clearInterval(jamDetik); if (sumber) sumber.tutup(); sumber = null; V = null; kunci = ""; pilih = null; kirim = false; reaksiLama = {}; sudahIntip = false; tutupIntip(); suasana(""); }
  function lobi() {
    bersihkan(); view = "lobi"; if (ON) ON.tutup();
    app.innerHTML = R.kepala(JUDUL) + '<div class="py-panggung py-lobi">' + kedai() + '<img class="py-papan" src="../../assets/koi/dua-koi.webp" alt="" width="64" height="64"></div><section class="gm-lobi">' +
      "<p>Ada yang diam-diam menukar gula dengan garam. Cari orangnya sebelum kedai dikuasai penyusup.</p>" +
      '<div class="gm-pilih" id="py-online"><button type="button" class="btn gold" data-ruang="pilih"><b>Main bareng</b><span>5 sampai 15 orang, tiap orang pakai HP sendiri.</span></button></div>' +
      '<div class="py-latihan" role="group" aria-labelledby="py-lt"><p id="py-lt"><b>Latihan sendiri</b> lawan komputer, tidak perlu masuk akun. Makin banyak orang, makin banyak perannya.</p><button type="button" class="btn" data-aksi="latihan" data-n="6">6 orang</button><button type="button" class="btn" data-aksi="latihan" data-n="10">10 orang</button><button type="button" class="btn" data-aksi="latihan" data-n="15">15 orang</button></div>' +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button><p class="small muted">Main gratis, tanpa taruhan.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
    var t = sesi; ON.cek().then(function (h) {
      var kotak = id("py-online"), k = h.ruang ? h.ruang.kode : h.siap ? ON.undangan() : "", b; if (t !== sesi || !kotak) return;
      if (h.belum) { kotak.textContent = ""; kotak.append(el("p", "py-aturan", "Main bareng belum dibuka. Sementara ini, coba latihan dulu, ya.")); return; }
      if (!k) return;
      b = el("button", "btn gold"); b.type = "button"; b.dataset.ruang = "kembali"; b.dataset.kode = k;
      b.append(el("b", "", (h.ruang ? "Kembali ke ruang " : "Masuk ruang ") + k), el("span", "", h.ruang ? (h.ruang.status === "main" ? "Permainannya masih jalan." : "Kursimu masih ada.") : "Ajakan temanmu tadi.")); kotak.prepend(b); kotak.children[1].classList.remove("gold");
    });
  }
  function alamat(kode) {
    var u = location.pathname + (kode ? "?ruang=" + kode : "") + "#main";
    try { if (location.hash === "#main") history.replaceState({ ruang: 1 }, "", u); else history.pushState({ ruang: 1 }, "", u); } catch (e) { location.hash = "main"; }
  }
  function layarRuang(isi, kode) { // isi = HTML tetap dari ruang.js, kode = kode ruang yang sudah dirapikan
    var s = sumber; sumber = null; bersihkan(); sumber = s === ON ? null : s; view = "ruang"; alamat(kode);
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi py-ruang">' + isi + "</section>";
  }
  function pesan(teks, salah) { var e = id("py-pesan"); if (e) { e.textContent = teks; e.classList.toggle("err", !!salah); } if (salah) R.Bunyi.salah(); R.umumkan(teks); }

  /* ---------- permainan: tampilan baru dari server atau latihan ---------- */
  function dariServer(v) { sumber = ON; terima(v); }
  function terima(v) {
    var lama = V, k = [v.main.ke, v.main.no, v.main.fase].join(":"); V = v;
    if (view !== "main") bukaMain();
    if (k !== kunci) { var pertama = !kunci; kunci = k; pilih = null; kirim = false; detikAkhir = -1; gambarFase(pertama); }
    else segar(lama);
    v.kursi.forEach(function (x) { if (x.reaksi && reaksiLama[x.kursi] !== x.reaksi.id) { if (reaksiLama[x.kursi] || lama) gelembung(x.kursi, x.reaksi.nomor); reaksiLama[x.kursi] = x.reaksi.id; } });
  }
  function bukaMain() {
    view = "main"; sesi++; alamat(sumber === ON ? V.ruang.kode : ""); sudahIntip = false;
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan main" }) + '<p class="py-putus" id="py-putus" role="status" hidden>Sinyalmu terputus. Sedang menyambung lagi.</p>' +
      '<div class="py-mainan"><div class="py-panggung" id="py-panggung">' + kedai() + '<img class="py-papan" src="../../assets/koi/dua-koi.webp" alt="" width="64" height="64"><p class="py-jam" id="py-jam" role="timer" hidden></p><div class="py-deret" id="py-deret" aria-hidden="true"></div><div class="py-balon-tempat" id="py-balon" aria-hidden="true"></div></div>' +
      '<section class="py-isi" id="py-isi"></section></div>';
    clearInterval(jamDetik); jamDetik = setInterval(detik, 250);
  }
  function detik() {
    var e = id("py-jam"); if (!e || !V || !sumber || view !== "main") return;
    var ms = sumber.sisa(), d = Math.ceil(ms / 1000), ada = V.main.fase !== "tamat" && ms !== null; e.hidden = !ada; if (!ada) return;
    if (d === detikAkhir) return; detikAkhir = d; e.textContent = Math.floor(d / 60) + ":" + String(d % 60).padStart(2, "0"); e.setAttribute("aria-label", "Sisa " + d + " detik");
    var buru = d <= 10 && (V.main.fase === "malam" || V.main.fase === "pilih" || V.main.fase === "debat"); e.classList.toggle("py-buru", buru); if (buru && d > 0 && d <= 5 && !document.hidden) R.Bunyi.tik(); // bunyinya sama untuk semua, sudah atau belum mengetuk
  }

  var SPANDUK = { peran: "Peran dibagi", malam: "Malam ke-", pagi: "Pagi datang", debat: "Waktunya bicara", pilih: "Tunjuk orangnya", putusan: "Suara dibuka", tamat: "Kedai buka lagi" };
  function gambarFase(pertama) {
    var f = V.main.fase, p = id("py-panggung"), isi = id("py-isi"), s;
    tutupIntip(); suasana(f); p.className = "py-panggung py-f-" + f; isi.textContent = ""; isi.className = "py-isi py-i-" + f; deret();
    if (f === "peran") sudahIntip = false;
    LAYAR[f](isi); if (f !== "tamat") isi.append(daftarPeran(V.main.n)); detik();
    s = SPANDUK[f] + (f === "malam" ? V.main.hari : ""); if (!pertama || f === "peran") spanduk(s, f);
    if (f === "malam") R.Bunyi.kalah(); else if (f === "tamat") { if (pertama) R.Bunyi.tik(); } else if (f === "pilih" || f === "peran") R.Bunyi.salah(); else R.Bunyi.bagus();
    var h = isi.querySelector("h2"), t = isi.querySelector(".py-tugas"); R.umumkan(s + ". " + (h ? h.textContent + ". " : "") + (t ? t.textContent : ""));
    if ((!pertama || f === "peran") && scrollY > 0) scrollTo({ top: 0, behavior: "instant" });
    segar();
  }
  function spanduk(teks, f) {
    var lama = document.querySelector(".py-spanduk"); if (lama) lama.remove();
    var e = el("div", "py-spanduk py-s-" + f); e.setAttribute("aria-hidden", "true"); e.append(el("b", "", teks));
    if (!R.ringan()) for (var i = 0; i < 9; i++) { var c = el("i"); c.style.setProperty("--i", i); e.append(c); }
    e.addEventListener("animationend", function (x) { if (x.target === e) e.remove(); }); document.body.append(e); setTimeout(function () { e.remove(); }, 2600);
  }
  function deret() { // cangkir yang masih di kedai, di atas meja panggung
    var d = id("py-deret"), k = terakhir(), f = V.main.fase, baru = !k ? [] : f === "pagi" ? k.korban : f === "putusan" ? pergi(k) : []; d.textContent = "";
    V.kursi.forEach(function (x) { var ini = baru.indexOf(x.kursi) >= 0; if (x.pulang && !ini) return; var c = cangkir(x.kursi); c.dataset.k = x.kursi; if (ini) c.classList.add(f === "pagi" ? "py-sakit" : "py-diusir"); d.append(c); });
  }
  function gelembung(k, n) {
    if (!REAKSI[n]) return; var b = el("span", "py-gelembung"), c = id("py-balon"); if (!c) return; b.append(cangkir(k), el("span", "", REAKSI[n])); c.append(b);
    if (k !== V.aku) { R.Bunyi.taruh(6); R.umumkan(nama(k) + ": " + REAKSI[n]); } setTimeout(function () { b.remove(); }, 2600); while (c.children.length > 3) c.firstChild.remove();
  }

  /* ---------- bagian yang dipakai beberapa fase ---------- */
  function judul(isi, teks, tugas) { isi.append(el("h2", "", teks)); if (tugas) isi.append(el("p", "py-tugas", tugas)); }
  function tbl(teks, kelas, aksi, n) { var b = el("button", "btn " + kelas, teks); b.type = "button"; b.dataset.aksi = aksi; if (n != null) b.dataset.n = n; return b; }
  // Papan cangkir: semua pemain selalu tampil, diri sendiri dan yang sudah pulang tidak bisa dipilih.
  function papan(isi, bisa) {
    var g = el("div", "py-kisi" + (V.kursi.length > 10 ? " py-banyak" : "")); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Pemain"); g.id = "py-kisi";
    V.kursi.forEach(function (k) {
      var b = el(bisa ? "button" : "div", "py-orang"), t = el("span", "py-nama"); if (bisa) { b.type = "button"; b.dataset.k = k.kursi; }
      t.append(el("b", "", k.aku ? "Kamu" : k.nama), el("small", "", "")); b.append(cangkir(k.kursi), t); g.append(b);
    });
    isi.append(g);
  }
  function tombolIntip(isi, besar) {
    var b = el("button", besar ? "py-tahan py-tahan-besar" : "py-tahan"); b.type = "button"; b.id = "py-intip"; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    b.append(el("span", "", besar ? "Tahan di sini untuk mengintip" : "Tahan untuk mengintip peranmu")); isi.append(b);
  }
  // Isi kartu intip dibuat saat jari menahan dan dihapus saat lepas, jadi peran tidak pernah tertinggal di halaman.
  function bukaIntip() {
    if (!V || !V.rahasia || id("py-kartu")) return; var r = V.rahasia, p = PERAN[r.peran], m = V.main, k = el("div", "py-kartu"), a = aturan(), l = el("span", "py-lambang"), d = el("div"); k.id = "py-kartu"; k.setAttribute("role", "status");
    l.innerHTML = lambang(r.peran); d.append(el("b", "py-peran", p.nama), el("span", "py-kubu", KUBU[kubu(r.peran)])); k.append(l, d, el("p", "", p.isi));
    if (m.hidup) k.append(el("p", "", r.peran !== I.RACIK ? p.malam : r.pahit !== null ? TEBAK : m.hari < 2 ? "Botolnya baru bisa dibuka mulai malam kedua. Malam pertama, tunjuk saja orang yang kamu curigai." : "Orang yang kamu tunjuk malam ini langsung kena. Mau disimpan dulu? Pilih Lewati."));
    var c = [], kata = function (t) { c.push(titik(t)); };
    if (r.teman.length) kata((r.peran === I.KEMBAR ? "Saudara kembarmu: " : "Temanmu: ") + daftarNama(r.teman) + "."); else if (I.jahat(r.peran)) kata("Kamu sendirian.");
    if (r.peran === I.PENCICIP && !a.cicip && m.hari < 2) kata("Hasil cicipan baru ada mulai malam kedua.");
    if (r.peran === I.TAMU && m.kabar.some(function (x) { return x.pulang === V.aku; })) kata("Berhasil! Kamu menang, tapi rahasiakan dulu sampai akhir.");
    if (r.terkunci) kata("Malam " + terakhir().hari + ": pintumu dikunci. Pilihanmu tidak berlaku, tapi kamu aman.");
    r.cicip.slice().reverse().forEach(function (x) { kata("Malam " + x.hari + ", " + nama(x.kursi) + ": " + (x.penyusup ? "PENYUSUP" : "bukan penyusup")); });
    r.ronda.slice().reverse().forEach(function (x) { kata("Malam " + x.hari + ", " + nama(x.kursi) + (x.ke === null ? " tidak ke mana-mana" : " mendatangi " + nama(x.ke))); });
    if (r.jaga !== null) kata("Terakhir kamu menjaga " + nama(r.jaga) + ".");
    if (r.pahit !== null) kata("Teh pahitmu sudah habis, untuk " + nama(r.pahit) + ".");
    if (r.cakar !== null) kata("Yang kamu tandai sekarang: " + nama(r.cakar) + ".");
    if (m.fase === "pagi" && !r.terkunci && !r.cicip.concat(r.ronda).some(function (x) { return x.hari === m.hari; })) kata("Tidak ada kabar khusus untukmu pagi ini.");
    if (m.pilihku !== null && (m.fase === "malam" || m.fase === "pilih")) kata(m.pilihku < 0 ? "Kamu memilih Lewati." : "Pilihanmu: " + nama(m.pilihku) + ".");
    if (c.length) { var u = el("ul", "py-catat"); c.forEach(function (t) { u.append(el("li", "", t)); }); k.append(u); }
    document.body.append(k); mengintip = 1; if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
    var b = id("py-paham"); sudahIntip = true; if (b && !m.siapku) b.disabled = false;
  }
  function tutupIntip() { mengintip = 0; var k = id("py-kartu"); if (k) k.remove(); }

  /* ---------- layar per fase ---------- */
  var LAYAR = {
    peran: function (isi) {
      judul(isi, "Intip peranmu", "Tutupi layarmu, lalu tahan tombolnya. Begitu jarimu lepas, kartunya tertutup lagi."); tombolIntip(isi, true);
      var b = tbl("Sudah tahu", "gold", "siap"); b.id = "py-paham"; b.disabled = true; isi.append(b, el("p", "py-pesan", "")); isi.lastChild.id = "py-pesan";
    },
    malam: function (isi) {
      judul(isi, V.main.hidup ? "Pilih satu cangkir" : "Tebak penyusupnya", V.main.hidup ? "Semua orang ikut memilih, apa pun perannya. Belum yakin? Lewati saja." : "Kamu sudah pulang, tapi masih bisa menebak. Tebakanmu dihitung di akhir."); papan(isi, true); kakiPilih(isi, "Kunci pilihan", true); // tombol Lewati ada di semua HP: Juru Racik memakainya untuk menyimpan botol
    },
    pagi: function (isi) {
      var x = terakhir().korban, kena = x.indexOf(V.aku) >= 0; judul(isi, x.length ? daftarNama(x) + " sakit perut" : "Semua sehat pagi ini", !x.length ? (awal() && aturan().tenang ? "Malam pertama penyusup baru melihat-lihat." : "Tidak ada yang pulang. Kedai buka seperti biasa.") : kena ? "Rasa tehmu aneh, jadi kamu pulang duluan. Tetap tonton, tapi jangan bocorkan apa pun." : "Rasa tehnya aneh. " + (x.length > 1 ? "Mereka" : "Dia") + " pulang duluan dan tidak ikut memilih lagi.");
      isi.append(el("p", "py-tugas", "Mungkin ada kabar untukmu. Intip lagi peranmu."));
      isi.querySelector("h2").classList.add("py-kabar"); sisaOrang(isi); alat(isi); tombolIntip(isi);
    },
    debat: function (isi) {
      judul(isi, "Siapa penyusupnya?", "Bicarakan langsung di meja. Boleh jujur, boleh berbohong, asal jangan memperlihatkan layar.");
      if (V.kata) { var u = el("ul", "py-kata"); V.kata.forEach(function (w, i) { var li = el("li"), s = el("p"); li.style.setProperty("--i", i); s.append(el("b", "", kursi(w.dari).nama + ": "), w.teks); li.append(cangkir(w.dari), s); u.append(li); }); isi.append(u); }
      if (V.main.hidup) { var b = tbl("Siap memilih", "gold", "siap"); b.id = "py-siap"; isi.append(b); }
      reaksi(isi); alat(isi); catatan(isi); tombolIntip(isi);
    },
    pilih: function (isi) {
      if (!V.main.hidup) { judul(isi, "Yang di kedai sedang memilih", "Suaranya dibuka bersamaan sebentar lagi."); papan(isi, false); isi.append(el("p", "py-pesan", "")); isi.lastChild.id = "py-pesan"; return tombolIntip(isi); }
      judul(isi, "Siapa yang disuruh pulang?", "Suaramu rahasia sampai semuanya dibuka."); papan(isi, true); kakiPilih(isi, "Kunci suara", true);
    },
    putusan: function (isi) {
      var k = terakhir(), x = k.pulang, b = k.batal; judul(isi, b !== null ? nama(b) + " batal pulang" : x === null ? "Tidak ada yang pulang" : nama(x) + " disuruh pulang",
        b !== null ? (b === V.aku ? "Kamu Pemilik Kedai, dan sekarang semua orang tahu. Lain kali kamu tetap bisa disuruh pulang." : "Ternyata dia Pemilik Kedai! Kali ini dia tetap di sini. Lain kali dia tetap bisa disuruh pulang.") : x === null ? "Suaranya seri, atau lebih banyak yang memilih Lewati." : k.ikut !== null ? "Cakar Kucing Kedai! " + nama(k.ikut) + " ikut pulang." : "Perannya baru dibuka di akhir permainan."); isi.querySelector("h2").classList.add("py-kabar");
      suara(isi, k.suara); if (aturan().susunan.indexOf(I.KASIR) >= 0) isi.append(el("p", "py-sisa", "Suara Kasir dihitung dua, jadi hasilnya bisa berbeda dari jumlah ini.")); sisaOrang(isi); alat(isi); tombolIntip(isi);
    },
    tamat: tamat
  };
  function kakiPilih(isi, teks, lewati) {
    var k = el("div", "py-kaki"), b = tbl(teks, "gold", "kunci"), m = el("p", "py-pesan", ""); b.id = "py-kunci"; m.id = "py-pesan"; m.setAttribute("role", "status"); k.append(m);
    if (lewati) { var l = tbl("Lewati", "ghost", "lewati"); l.id = "py-lewati"; k.append(l); } k.append(b); isi.append(k); tombolIntip(isi);
  }
  function sisaOrang(isi) { var n = V.kursi.filter(function (k) { return !k.pulang; }).length; isi.append(el("p", "py-sisa", n + " orang masih di kedai.")); }
  function suara(isi, s) {
    var u = el("ul", "py-suara"), h = {}; if (!s) return; s.forEach(function (t, p) { if (t !== null) (h[t] = h[t] || []).push(p); });
    Object.keys(h).sort(function (a, b) { return h[b].length - h[a].length; }).forEach(function (t, i) {
      var li = el("li"), w = el("span", "py-pemilih"), kosong = +t < 0; li.style.setProperty("--i", i); w.setAttribute("aria-label", "Dipilih oleh " + h[t].map(nama).join(", ")); w.setAttribute("role", "img");
      h[t].forEach(function (p) { w.append(cangkir(p)); }); li.append(el("b", "", kosong ? "Lewati" : nama(+t)), el("span", "py-angka", String(h[t].length)), w); u.append(li);
    });
    if (!u.children.length) isi.append(el("p", "", "Tidak ada yang mengirim suara.")); else isi.append(u);
  }
  function reaksi(isi) {
    if (sumber !== ON) return; var g = el("div", "py-reaksi"); g.id = "py-reaksi"; g.setAttribute("role", "group"); g.setAttribute("aria-label", "Kirim reaksi"); REAKSI.forEach(function (t, i) { g.append(tbl(t, "ghost sm", "reaksi", i)); }); isi.append(g);
  }
  function alat(isi) { // tombol tuan rumah; di latihan pemainnya sendiri yang memajukan
    var f = V.main.fase, g = el("div", "py-tuan"); g.id = "py-tuan"; if (sumber !== ON && f === "debat" && V.main.hidup) return; // yang masih main memakai tombol "Mulai memilih"
    if (sumber !== ON) { g.append(tbl("Lanjut", "gold", "lanjut")); isi.append(g); return; }
    if (f === "debat") g.append(tbl("Tambah 1 menit", "ghost sm", "tambah")); g.append(tbl(f === "debat" ? "Langsung memilih" : "Lanjut", "ghost sm", "lanjut")); g.hidden = !V.ruang.tuan; isi.append(g);
  }
  function catatan(isi) {
    if (!V.main.kabar.length) return; var d = el("details", "py-lipat"); d.append(el("summary", "", "Catatan hari sebelumnya"));
    V.main.kabar.forEach(function (k) { d.append(el("p", "", "Hari " + k.hari + ": " + (k.korban.length ? daftarNama(k.korban) + " sakit perut" : "semua sehat") + (k.suara ? ", " + (k.batal !== null ? nama(k.batal) + " batal pulang karena dia Pemilik Kedai" : k.pulang === null ? "tidak ada yang disuruh pulang" : nama(k.pulang) + " disuruh pulang" + (k.ikut !== null ? " dan " + nama(k.ikut) + " ikut" : "")) : "") + ".")); if (k.suara) suara(d, k.suara); }); isi.append(d);
  }

  // Yang berubah tanpa berganti fase: pilihan, jumlah siap, tuan rumah, yang terputus.
  function segar() {
    var m = V.main, f = m.fase, g = id("py-kisi"), tahu = ketahuan(), b, terkunci = m.pilihku !== null || kirim;
    if (g) [].forEach.call(g.children, function (e, i) {
      var k = V.kursi[i], ini = !terkunci && pilih === k.kursi; if (!k) return;
      e.classList.toggle("py-pulang", k.pulang); e.classList.toggle("py-pilihan", ini); e.querySelector("small").textContent = k.pulang ? "Sudah pulang" : !k.ada ? "Terputus" : k.kursi === tahu ? "Pemilik Kedai" : "";
      if (e.tagName === "BUTTON") { e.disabled = k.pulang || k.aku || terkunci; e.setAttribute("aria-pressed", ini ? "true" : "false"); }
    });
    if (b = id("py-kunci")) { b.disabled = terkunci || pilih === null; b.textContent = m.pilihku !== null ? "Terkunci" : pilih === null ? "Pilih dulu" : f === "malam" ? "Kunci pilihan" : "Kunci suara"; }
    if (b = id("py-lewati")) b.disabled = terkunci;
    if (m.pilihku !== null && (f === "malam" || f === "pilih")) id("py-pesan").textContent = f === "malam" ? "Pilihanmu tersimpan. Tunggu sampai pagi." : "Suaramu tersimpan. Tunggu yang lain.";
    if (b = id("py-paham")) { b.disabled = m.siapku || !sudahIntip; b.textContent = m.siapku ? "Menunggu yang lain" : "Sudah tahu"; }
    if (b = id("py-siap")) { var n = V.kursi.filter(function (k) { return !k.pulang; }).length, perlu = Math.floor(n / 2) + 1; b.disabled = !!m.siapku; b.textContent = sumber !== ON ? "Mulai memilih" : (m.siapku ? "Kamu siap" : "Siap memilih") + " (" + m.siap + " dari " + perlu + ")"; }
    if (sumber === ON && (b = id("py-tuan"))) { b.hidden = !V.ruang.tuan; var t = b.querySelector('[data-aksi="tambah"]'); if (t) t.disabled = m.tambah > 2; }
    if (f !== "tamat") aturRuang(); else tombolAkhir();
  }
  // Tuan rumah: melepas yang lama terputus atau mengakhiri. Tampil di semua fase dengan isi yang tidak bergantung pada peran.
  function aturRuang() {
    var isi = id("py-isi"), d = id("py-atur"), hilang = V.kursi.filter(function (k) { return !k.ada && !k.pulang && !k.aku; }), cap = V.ruang && V.ruang.tuan ? hilang.map(function (k) { return k.kursi; }).join() + "|" : "bukan";
    if (d && d.dataset.cap === cap) return; var buka = d && d.open; if (d) d.remove(); d = el("details", "py-lipat"); d.id = "py-atur"; d.dataset.cap = cap; d.open = !!buka;
    d.append(el("summary", "", cap === "bukan" ? "Keluar atau cara main" : "Alat tuan rumah")); var g = el("div", "gm-alat");
    if (cap !== "bukan") { hilang.forEach(function (k) { var b = tbl("Lepas " + k.nama, "ghost sm", ""); b.dataset.ruang = "lepas"; b.dataset.k = k.kursi; delete b.dataset.aksi; g.append(b); }); g.append(tbl("Akhiri permainan", "ghost sm", "akhiri")); }
    g.append(tbl("Cara main", "ghost sm", "cara")); if (sumber === ON) { var k = tbl("Keluar", "ghost sm", ""); delete k.dataset.aksi; k.dataset.ruang = "keluar"; g.append(k); } d.append(g); isi.append(d);
  }

  /* ---------- akhir: semua peran dibuka + ringkasan malam demi malam ---------- */
  function tamat(isi) {
    var B = V.buka, m = V.main, s = { n: B.peran.length, peran: B.peran, riwayat: B.riwayat }, iseng = I.iseng(s), aku = V.rahasia.peran, menang = aku === I.TAMU ? iseng !== null : !!m.menang && (m.menang === "penyusup") === I.jahat(aku), u, c = el("section", "card gm-hasil"), j = I.jeli(s);
    c.append(el("h2", "", !m.menang ? "Permainan dihentikan" : m.menang === "kedai" ? "Kedai menang!" : "Penyusup menang!"), el("p", "", !m.menang ? "Ini peran semua orang." : m.menang === "kedai" ? "Semua penyusup sudah pulang. Gulanya manis lagi." : "Kedai dikuasai penyusup. Semua teh jadi asin."));
    if (iseng !== null) c.append(el("p", "py-iseng", iseng === V.aku ? "Kamu juga menang! Tamu Iseng berhasil disuruh pulang." : nama(iseng) + " juga menang! Dia Tamu Iseng dan memang ingin disuruh pulang."));
    u = el("ul", "py-buka"); V.kursi.forEach(function (k, i) {
      var p = B.peran[k.kursi]; if (p == null) return; var li = el("li", "py-k" + kubu(p)), t = el("span", "py-nama"), l = el("span", "py-lambang"); li.style.setProperty("--i", i); l.innerHTML = lambang(p);
      t.append(el("b", "", k.aku ? "Kamu" : k.nama), el("small", "", PERAN[p].nama)); li.append(cangkir(k.kursi), t, l); u.append(li);
    }); c.append(u);
    var a = el("div", "py-akhir"); a.id = "py-akhir"; c.append(a); isi.append(c); tombolAkhir();
    var r = el("section", "card py-cerita"); r.append(el("h2", "", "Yang sebenarnya terjadi")); var ol = el("ol"); r.append(ol);
    B.riwayat.forEach(function (h) { ceritaHari(h, B.peran).forEach(function (x) { var li = el("li", x[2] || ""); li.append(el("b", "", x[0]), el("p", "", titik(x[1]))); ol.append(li); }); }); if (!ol.children.length) ol.replaceWith(el("p", "", "Belum ada malam yang lewat."));
    isi.append(r); jeliTerbaik(isi, j);
    if (menang) R.rayakan(c); else if (m.menang) R.hibur(c);
    if (m.menang && !R.ringan() && !matchMedia("(prefers-reduced-motion: reduce)").matches) hujan(m.menang === "kedai");
  }
  function ceritaHari(h, peran) {
    var hasil = [], kal = [], siapa = function (p) { return nama(peran.indexOf(p)); }, kena = function (k) { return h.korban.indexOf(k) >= 0; }, kucing = peran.indexOf(I.KUCING);
    if (h.kunci !== null) kal.push(siapa(I.KUNCI) + " mengunci pintu " + nama(h.kunci) + ".");
    if (h.sasaran === null) kal.push("Penyusup tidak bergerak."); else if (h.hari === 1 && aturan().tenang) kal.push("Penyusup melirik " + nama(h.sasaran) + ", tapi malam pertama masih aman."); else if (h.sasaran === h.kunci) kal.push("Penyusup mengincar " + nama(h.sasaran) + ", tapi pintunya terkunci. Selamat!"); else if (h.sasaran === h.jaga) kal.push("Penyusup mengincar " + nama(h.sasaran) + ", tapi " + siapa(I.PENJAGA) + " menjaganya. Selamat!"); else kal.push("Penyusup memberi garam ke teh " + nama(h.sasaran) + ".");
    if (h.jaga !== null && h.jaga !== h.sasaran) kal.push(siapa(I.PENJAGA) + " menjaga " + nama(h.jaga) + ".");
    if (h.pahit !== null) kal.push(siapa(I.RACIK) + " menyajikan teh pahit ke " + nama(h.pahit) + (kena(h.pahit) ? "." : ", tapi tidak sempat diminum."));
    if (h.cicip) kal.push(siapa(I.PENCICIP) + " mencicipi teh " + nama(h.cicip.kursi) + ": " + (h.cicip.penyusup ? "penyusup!" : "bersih.") + (h.cicip.penyusup === I.jahat(peran[h.cicip.kursi]) ? "" : h.cicip.penyusup ? " Padahal itu cuma gosip." : " Padahal dia Penyamar."));
    if (h.ronda) kal.push(siapa(I.RONDA) + " mengikuti " + nama(h.ronda.kursi) + (h.ronda.ke === null ? ", yang tidak ke mana-mana." : ", yang mendatangi " + nama(h.ronda.ke) + "."));
    if (kena(kucing) && h.cakar !== null && kena(h.cakar) && h.cakar !== h.sasaran && h.cakar !== h.pahit) kal.push("Kucing Kedai (" + nama(kucing) + ") mencakar " + nama(h.cakar) + " sampai ikut pulang.");
    hasil.push(["Malam " + h.hari, kal.join(" "), "py-c-malam"]);
    if (h.suara) {
      var x = h.batal !== null ? h.batal : h.pulang, n = h.suara.reduce(function (a, t, p) { return a + (t !== x ? 0 : peran[p] === I.KASIR ? 2 : 1); }, 0);
      hasil.push(["Siang " + h.hari, x === null ? "Tidak ada yang disuruh pulang." : h.batal !== null ? nama(x) + " mendapat " + n + " suara, tapi " + (x === V.aku ? "kamu" : "dia") + " Pemilik Kedai. Batal pulang." : nama(x) + " disuruh pulang dengan " + n + " suara. Perannya: " + PERAN[peran[x]].nama + "." + (I.jahat(peran[x]) ? " Tepat!" : peran[x] === I.TAMU ? " Itu memang maunya!" : " Salah orang.") + (h.ikut !== null ? " " + nama(h.ikut) + " (" + PERAN[peran[h.ikut]].nama + ") ikut tercakar." : "")]);
    }
    return hasil;
  }
  function jeliTerbaik(isi, j) {
    var m = Math.max.apply(null, j.map(function (x) { return x[0]; })); if (!(m > 0)) return; var s = el("section", "card"), u = el("ul", "py-jeli"); s.append(el("h2", "", "Mata paling jeli"), el("p", "", "Tebakan malam yang tepat mengenai penyusup, dari yang tidak punya tugas malam dan yang sudah pulang."));
    j.map(function (x, k) { return [k, x[0], x[1]]; }).filter(function (x) { return x[2]; }).sort(function (a, b) { return b[1] - a[1] || a[2] - b[2]; }).slice(0, 5).forEach(function (x) { var li = el("li"); li.append(cangkir(x[0]), el("b", "", nama(x[0])), el("span", "", x[1] + " dari " + x[2])); u.append(li); }); s.append(u); isi.append(s);
  }
  function hujan(manis) { for (var i = 0; i < 16; i++) { var e = el("i", "py-hujan" + (manis ? "" : " py-asin")); e.setAttribute("aria-hidden", "true"); e.style.left = (i * 6.300 + 1) + "vw"; e.style.animationDelay = (i * 7 % 16) * 70 + "ms"; e.addEventListener("animationend", function (x) { x.currentTarget.remove(); }); document.body.append(e); } }
  function tombolAkhir() {
    var a = id("py-akhir"), b; if (!a) return; var tuan = sumber !== ON || V.ruang.tuan, boleh = tuan || ON.umur() > 46000; if (a.dataset.cap === String(boleh)) return; a.dataset.cap = boleh; a.textContent = "";
    b = tbl(boleh ? "Main lagi" : "Menunggu tuan rumah", "gold", "lagi"); b.disabled = !boleh; a.append(b); if (sumber === ON) { b = tbl("Keluar dari ruang", "ghost sm", ""); delete b.dataset.aksi; b.dataset.ruang = "keluar"; a.append(b); } else a.append(tbl("Kembali", "ghost sm", "lobi")); a.append(el("p", "py-pesan", "")); a.lastChild.id = "py-pesan";
    if (!boleh) { var t = sesi; setTimeout(function () { if (t === sesi && V && V.main.fase === "tamat") tombolAkhir(); }, 5000); }
  }

  /* ---------- latihan: 1 orang + bot, wasitnya inti.js di HP ini ---------- */
  function latihan(n) {
    if (ON) ON.tutup(); bersihkan(); view = "latihan"; var s = I.buat(I.bagi(n)), o = I.otak(s), no = 1, kata = null, nm = ["Kamu"].concat(NAMA_BOT.slice(0, n - 1)), t0 = sesi, aku = 0, hidupSaya = function (p) { return p === aku; };
    function tampil(a) { var v = I.tampil(s, aku, nm); v.ruang = { tuan: false, status: "main" }; v.main.ke = 1; v.main.no = no; v.main.n = n; v.main.siap = 0; v.main.siapku = false; v.kata = s.fase === "debat" ? kata : null; if (a) v.alasan = a; return v; }
    function maju() {
      I.tutup(s); no++;
      if (s.fase === "debat") {
        kata = I.botDebat(s, o, Math.random, hidupSaya); var bukti = kata.filter(function (k) { return k.jenis !== "curiga"; }); kata = bukti.concat(kata.filter(function (k) { return k.jenis === "curiga"; }).slice(0, 5)); // semeja 15 orang: cukup yang paling berisi
        kata = kata.map(function (k) { var x = k.ke === aku ? "kamu" : nm[k.ke]; return { dari: k.dari, teks: k.jenis === "cicip" ? "Aku Pencicip. Aku sudah mencicipi teh " + x + ", dan itu penyusupnya!" : k.jenis === "ronda" ? "Aku Tukang Ronda. Semalam " + x + " mendatangi " + (k.lewat === aku ? "kamu" : nm[k.lewat]) + "!" : k.jenis === "bantah" ? "Bohong! Justru " + x + " yang mencurigakan." : "Aku curiga sama " + x + "." }; });
      }
      terima(tampil()); if (s.fase === "pilih" && !s.hidup[aku]) { var x = no; tunggu(2200).then(function () { if (sumber === L && no === x) { bot(); maju(); } }); }
    }
    function bot() { for (var p = 1; p < n; p++) if (s.hidup[p]) I.ketuk(s, p, (s.fase === "malam" ? I.botMalam : I.botPilih)(s, o, p, Math.random)); }
    var L = { latihan: true, sisa: function () { return null; }, tutup: function () { sumber = null; },
      ketuk: function (t) { var a = I.ketuk(s, aku, t), v = tampil(a), x = no; terima(v); if (!a) tunggu(1300).then(function () { if (sumber === L && no === x) { bot(); maju(); } }); return Promise.resolve(v); },
      siap: function () { maju(); return Promise.resolve(tampil()); }, tuan: function () { maju(); return Promise.resolve(tampil()); }, lagi: function () { latihan(n); return Promise.resolve(); } };
    sumber = L; terima(tampil());
  }

  /* ---------- cara main: 6 langkah bergambar ---------- */
  var gbr = function (isi) { return '<svg viewBox="0 0 320 180" class="py-gt">' + isi + "</svg>"; };
  function gc(k, x, y, u, kelas) { return '<g class="' + (kelas || "") + '" style="color:' + WARNA[k] + '"><use href="#py-gelas" x="' + x + '" y="' + y + '" width="' + (u || 48) + '" height="' + (u || 48) * 1.083 + '"/><use href="#py-t' + k + '" x="' + (x + (u || 48) * .27) + '" y="' + (y + (u || 48) * .42) + '" width="' + (u || 48) * .42 + '" height="' + (u || 48) * .42 + '" class="py-tanda"/></g>'; }
  function ge(p, x, y, u) { return '<svg x="' + x + '" y="' + y + '" width="' + u + '" height="' + u + '" viewBox="0 0 88 88" fill="#1F2A25" stroke="#1F2A25" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' + LAMBANG[p] + "</svg>"; }
  var KARTU = function (x, isi) { return '<rect x="' + x + '" y="34" width="84" height="112" rx="10" class="py-gk"/>' + isi; };
  var TUTOR = [
    { judul: "Ada yang menukar gula", teks: "Temukan penyusup yang menyamar jadi orang kedai.", rinci: ["Kedai menang kalau semua penyusup sudah pulang.", "Penyusup menang kalau jumlahnya sudah menyamai yang lain."], gambar: gbr('<g transform="translate(46 18)">' + toples(40, "GULA", "") + "</g>" + '<g transform="translate(-20 18)">' + toples(260, "GARAM", "") + '</g><path d="M124 118c14-34 56-34 72 0m-10-7l10 8 5-12M196 136c-14 26-56 26-72 0m10 6l-10-8-5 12" class="py-gp"/>') },
    { judul: "Tahan untuk mengintip", teks: "Tahan tombol untuk melihat peranmu, lepas untuk menutup.", rinci: ["Peranmu rahasia. Tutupi layarmu dari orang di sebelah, ya."], gambar: gbr(KARTU(118, ge(2, 124, 48, 72)) + '<path d="M214 168c-20-8-26-26-34-34-4-6 4-12 9-7l13 12V96c0-9 13-9 13 0v26l22 5c9 2 12 8 11 16l-4 25z" class="py-gt-tangan"/>') },
    { judul: "Semua orang punya peran", teks: "Ada yang memeriksa, menjaga, mengikuti, atau mengunci orang.", rinci: ["Ada juga Tamu Iseng yang justru ingin disuruh pulang.", "Daftarnya bisa dibuka kapan saja di Peran di permainan ini."], gambar: gbr([2, 3, 6, 7, 8, 9, 11, 13].map(function (p, i) { var x = 28 + i % 4 * 68, y = 16 + (i > 3 ? 78 : 0); return '<rect x="' + x + '" y="' + y + '" width="60" height="70" rx="9" class="py-gk"/>' + ge(p, x + 5, y + 10, 50); }).join("")) },
    { judul: "Malam: semua mengetuk", teks: "Semua orang memilih satu cangkir, apa pun perannya.", rinci: ["Jadi ketukan tidak membocorkan siapa-siapa.", "Yang tidak punya tugas malam menebak penyusupnya.", "Kalau belum yakin, pilih Lewati."], gambar: gbr('<rect width="320" height="180" class="py-gmalam"/><path d="M262 20a22 22 0 1 0 18 34 26 26 0 0 1-18-34z" fill="#F6EFDF"/>' + gc(0, 34, 84) + gc(1, 102, 84) + gc(2, 170, 84) + gc(3, 238, 84) + '<circle cx="194" cy="112" r="38" class="py-gp"/>') },
    { judul: "Pagi: bicara di meja", teks: "Debat dua menit, langsung dengan mulut. Boleh berbohong.", rinci: ["Pagi hari ketahuan siapa yang sakit perut dan pulang duluan."], gambar: gbr(gc(4, 40, 104) + gc(5, 136, 104) + gc(6, 232, 104) + '<path d="M40 34h74a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10H84l-14 16v-16H40a10 10 0 0 1-10-10V44a10 10 0 0 1 10-10zM196 24h84a10 10 0 0 1 10 10v28a10 10 0 0 1-10 10h-16l-12 18-4-18h-52a10 10 0 0 1-10-10V34a10 10 0 0 1 10-10z" class="py-gk"/><text x="77" y="61" class="py-gh">Dia!</text><text x="238" y="54" class="py-gh">Bukan!</text>') },
    { judul: "Pilih siapa yang pulang", teks: "Pilih diam-diam, yang terbanyak disuruh pulang.", rinci: ["Semua suara dibuka bersamaan.", "Kalau seri, tidak ada yang pulang.", "Peran semua orang baru dibuka di akhir."], gambar: gbr(gc(7, 128, 20, 64) + gc(0, 30, 116, 40) + gc(1, 84, 116, 40) + gc(2, 138, 116, 40) + gc(3, 192, 116, 40) + gc(8, 246, 116, 40) + '<path d="M54 110l62-34M106 108l26-20M160 108V96M212 108l-26-20" class="py-gp"/>') }
  ];

  /* ---------- peristiwa ---------- */
  function laku(janji) {
    if (kirim) return; kirim = true; segar(); var k0 = kunci;
    janji().then(function (v) { kirim = false; if (view !== "main" || !V) return; segar(); if (v && k0 === kunci && v.alasan) { pilih = null; segar(); pesan(v.alasan === "sudah" ? "Pilihanmu sudah terkunci." : "Cangkir itu tidak bisa dipilih kali ini. Coba yang lain.", true); } else if (v && v.basi) pesan("Fasenya baru saja berganti.", false); },
      function (e) { kirim = false; if (view !== "main" || !V) return; segar(); pesan(ON.kalimat(e), true); });
  }
  app.addEventListener("click", function (e) {
    var o = e.target.closest("button.py-orang"); if (o && view === "main") { if (o.disabled || kirim) return; pilih = +o.dataset.k; R.Bunyi.tik(); pesan("", false); id("py-pesan").textContent = ""; segar(); return; }
    var b = e.target.closest("[data-aksi]"); if (!b || b.disabled) return; var a = b.dataset.aksi;
    if (a === "latihan") latihan(+b.dataset.n || K_LATIHAN);
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "lobi") history.back();
    else if (!sumber || !V) return;
    else if (a === "kunci") { if (pilih !== null) { R.Bunyi.taruh(2); laku(function () { return sumber.ketuk(pilih); }); } }
    else if (a === "lewati") { R.Bunyi.taruh(2); laku(function () { return sumber.ketuk(-1); }); }
    else if (a === "siap") laku(function () { return sumber.siap(); });
    else if (a === "tambah" || a === "lanjut") laku(function () { return sumber.tuan(a); });
    else if (a === "akhiri") R.tanya("Akhiri permainan sekarang? Peran semua orang langsung dibuka.", "Akhiri", "Lanjut main").then(function (ya) { if (ya && sumber && V) laku(function () { return sumber.tuan("akhiri"); }); });
    else if (a === "lagi") laku(function () { return sumber.lagi(); });
    else if (a === "reaksi") { var s = id("py-reaksi").querySelectorAll("button"); s.forEach(function (x) { x.disabled = true; }); setTimeout(function () { s.forEach(function (x) { x.disabled = false; }); }, 3200); ON.reaksi(+b.dataset.n).catch(function () {}); }
  });
  // Intip: selama ditahan saja. Pembaca layar dan tombol tanpa "tahan" (klik tanpa pointer) membuka 4 detik.
  var tekan = function (e) { return e.target.closest && e.target.closest("#py-intip"); };
  document.addEventListener("pointerdown", function (e) { if (tekan(e) && e.button === 0) { try { tekan(e).setPointerCapture(e.pointerId); } catch (x) {} bukaIntip(); } });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { document.addEventListener(n, function () { if (mengintip) tutupIntip(); }); });
  document.addEventListener("keydown", function (e) { if (tekan(e) && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if (!e.repeat) bukaIntip(); } });
  document.addEventListener("keyup", function () { if (mengintip) tutupIntip(); });
  document.addEventListener("click", function (e) { if (tekan(e) && e.detail === 0) { bukaIntip(); var t = sesi; setTimeout(function () { if (t === sesi) tutupIntip(); }, 4000); } });
  document.addEventListener("contextmenu", function (e) { if (tekan(e) || mengintip) e.preventDefault(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) tutupIntip(); }); window.addEventListener("blur", tutupIntip);
  document.addEventListener("click", function (e) { var k = e.target.closest && e.target.closest("#kembali"); if (!k || view === "lobi") return; e.preventDefault(); if (latihanJalan()) tanyaKeluar(); else history.back(); });
  // Latihan tidak disimpan, jadi keluar di tengah jalan ditanya dulu, juga lewat tombol kembali HP.
  var bertanya = false, yakin = false;
  function latihanJalan() { return !yakin && !!sumber && !!sumber.latihan && !!V && V.main.fase !== "tamat"; }
  function tanyaKeluar() {
    if (bertanya) return; bertanya = true;
    R.tanya("Keluar dari latihan? Permainan ini tidak disimpan.", "Keluar", "Lanjut main").then(function (ya) { bertanya = false; if (ya && view !== "lobi") { yakin = true; history.back(); } });
  }
  window.addEventListener("popstate", function () { if (view === "lobi" || location.hash === "#main") return; if (latihanJalan()) { alamat(""); tanyaKeluar(); return; } yakin = false; lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  var ON = window.PenyusupRuang.buat({ layar: layarRuang, main: dariServer, putus: function (ya) { R.sinyal(id("py-putus"), ya); }, lobi: function () { history.back(); }, cangkir: cangkir, daftarPeran: daftarPeran, pesan: function (t) { pesan(t, true); } });
  // ?ruang=KODE: tautan ajakan, atau muat ulang saat di ruang.
  var undangan = ON.rapikan(new URLSearchParams(location.search).get("ruang"));
  if (location.hash === "#main" || undangan) { try { history.replaceState(null, "", location.pathname); } catch (e) {} }
  lobi();
  if (undangan.length === 5) ON.masuk(undangan);
})();
