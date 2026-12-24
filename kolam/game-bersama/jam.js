/* Jam main Kolam Koi: jam catur (waktu per pemain + tambahan detik) dan batas giliran (detik per giliran + cadangan) untuk game bergiliran dua pemain.
   Rancangan lengkap: RANCANGAN/koi/game/JAM-DAN-GILIRAN.md.
   Main jauh tanpa wasit server: tiap HP menghitung jam KEDUA pemain, lalu angka dari lawan dicocokkan dengan hitungan sendiri.
     - Lawan mengaku sisa waktunya lebih banyak: diterima hanya sebatas jatah jeda sinyal (awal 3 detik, +1 detik tiap langkah, paling banyak 7).
     - Lawan mengaku waktuku lebih sedikit: diterima hanya sepanjang aku sendiri memang tidak mendengar kabarnya.
   Kabar jam menumpang di pesan daring.js (bidang "j"); semua angkanya diperiksa di terima() dan tidak pernah masuk HTML.
   shortcut: HP yang kodenya diubah tetap bisa menolak kalah di layarnya sendiri; pindah ke tabel + RPC server kalau nanti ada hadiah atau peringkat. */
(function (g) {
  "use strict";
  var LEMAH = 12000, SABAR = 3000, SABAR_GILIR = 10000, SELA = 6000, BANK_MAKS = 7000, COLEK = 90000;
  var GILIR = { batas: 45000, cadangan: 90000, kali: 3 };

  /* ---------- pilihan waktu: [detik per pemain, tambahan detik]; [0, 0] = Santai; [-1, 0] = batas giliran ---------- */
  function aturSah(a) {
    if (!Array.isArray(a) || a.length !== 2) return null;
    if (a[0] === 0 || a[0] === -1) return [a[0], 0];
    return (a[0] === 300 || a[0] === 600) && (a[1] === 0 || a[1] === 3 || a[1] === 5) ? [a[0], a[1]] : null;
  }
  // Tenggang sambung ulang untuk SELURUH permainan, bukan tiap kali putus (rumus Chess.com: 10% dari waktu dasar + 40 x tambahan, 30 detik sampai 3 menit).
  function tenggang(a) { return a[0] > 0 ? Math.min(180000, Math.max(30000, (a[0] + 40 * a[1]) * 100)) : 60000; }
  function angka(x, maks) { return typeof x === "number" && isFinite(x) ? Math.min(Math.max(x, 0), maks) : null; }

  /* ---------- waktu yang tidak bisa mundur ----------
     performance.now() tidak ikut jam HP. Di sebagian HP ia berhenti saat layar terkunci, jadi khusus sesudah halaman tersembunyi selisih jam HP dipakai dan hasilnya ditandai ragu. */
  function pengukur(perf, tgl) {
    var lp = perf(), ld = tgl(), t = 0, sembunyi = false, w = { ragu: false, diam: false };
    w.kini = function () {
      var p = perf(), d = tgl(), dp = Math.max(0, p - lp), dd = d - ld; lp = p; ld = d;
      if (w.diam) return t; // main di satu HP: jam berhenti selama halaman tersembunyi
      if (sembunyi && dd > dp + 1500) { dp = dd; w.ragu = true; }
      return t += dp;
    };
    w.sembunyi = function (ya, berhenti) { w.kini(); sembunyi = ya; w.diam = !!(ya && berhenti); };
    return w;
  }

  /* ---------- hitungan jam (tanpa layar) ---------- */
  function inti(atur, w) {
    var a = aturSah(atur), S = a[0] > 0 ? a[0] * 1000 : a[0] < 0 ? GILIR.cadangan : 0, T = a[1] * 1000, B = a[0] < 0 ? GILIR.batas : 0;
    var h = { atur: a, sisa: [0, S, S], jalan: 0, mulai: 0, batas: B, n: 0, bank: [0, 3000, 3000], ragu: false, bolong: false };
    var tahu = "", jatah = 0; // jatah potongan waktuku ditetapkan kabar pertama tiap langkah; lawan yang sengaja diam di tengah giliranku tidak menambahnya
    var cocok = -1; // langkah yang angkanya sudah dicocokkan; kabar yang sama diulang tiap 4 detik dan hanya dihitung sekali
    h.lewat = function () { return h.jalan ? Math.max(0, w.kini() - h.mulai) : 0; };
    // sisa seluruhnya milik p, boleh minus: yang memutuskan "habis" adalah pemanggil
    h.kini = function (p) { return h.sisa[p] + (h.jalan === p ? h.batas - h.lewat() : 0); };
    h.pakai = function (p) { return h.jalan === p ? Math.max(0, h.batas - h.lewat()) : 0; }; // sisa jatah giliran ini, sebelum cadangan terpakai
    h.pindah = function (p, n, batas) {
      var b = B ? batas || B : 0;
      if (p !== h.jalan || b !== h.batas) { // jatah berganti = giliran baru, walau pemainnya sama (Perang Kapal: selesai menata, lalu menembak)
        var j = h.jalan;
        if (j) { h.sisa[j] = Math.max(0, h.sisa[j] - Math.max(0, h.lewat() - h.batas)) + (n > h.n ? T : 0); h.bank[j] = Math.min(BANK_MAKS, h.bank[j] + (n > h.n ? 1000 : 0)); }
        h.jalan = p; h.mulai = w.kini(); h.batas = b;
      }
      h.n = n;
    };
    /* Cocokkan dengan angka lawan. aku = pemain di HP ini; gap = lama aku tidak mendengar lawan (ms); j sudah berbentuk objek.
       ragu = sinyalku sendiri yang putus, jadi kapan lawan jalan tidak kuketahui. bolong = hitungan lamanya pun tidak pasti (muat ulang, layar terkunci).
       Mengembalikan sisa gap yang masih boleh dipotong (kabar lama yang tertahan sinyal bisa datang duluan), atau -1 kalau kabarnya tidak dipakai. */
    h.cocokkan = function (aku, j, gap) {
      var L = 3 - aku, maks = S + T * (h.n + 1), s = Array.isArray(j.s) ? j.s : [], cL = angka(s[L], maks), cA = angka(s[aku], maks), e = angka(j.e, 864e5), m = h.lewat(), d;
      if (j.n !== h.n || j.g !== h.jalan || cL === null || cA === null || e === null) return -1;
      gap = Math.max(0, gap);
      var kunci = h.n + ":" + h.jalan, boleh = h.bolong ? Math.max(gap, 30000) : !h.n ? 0 : tahu === kunci ? Math.min(gap, jatah) : gap; // langkah pertama: jam dua HP mulai bersama. Sesudah muat ulang dengan jam HP yang mundur, gap terlalu kecil: hitungan lawan dipercaya sampai 30 detik
      if (h.bolong && h.jalan && e < m) { if (h.jalan === aku) boleh = Math.max(boleh, m - e); h.mulai += m - e; m = e; }
      if (h.jalan === L && e > m) h.mulai -= e - m; // lawan mengaku sudah berpikir lebih lama: percaya
      if (h.ragu) { if (h.jalan !== L || h.bolong) h.sisa[L] = cL; }
      else if (cocok !== h.n && h.jalan !== L) {
        d = cL - h.sisa[L];
        if (d > 0) { d = Math.min(d, h.bank[L]); h.bank[L] -= d; }
        h.sisa[L] += d;
      }
      if (h.jalan !== L) cocok = h.n;
      if (!j.r && boleh > 0) { // lawan tidak bolong, akulah yang tidak terdengar
        d = h.sisa[aku] - cA; if (d > 1000) { d = Math.min(d, boleh); h.sisa[aku] -= d; boleh -= d; gap -= d; }
        d = e - m; if (h.jalan === aku && d > 1000) { d = Math.min(d, boleh); h.mulai -= d; boleh -= d; gap -= d; }
      }
      tahu = kunci; jatah = boleh; h.ragu = h.bolong = false; return Math.max(0, gap);
    };
    return h;
  }

  var api = { aturSah: aturSah, tenggang: tenggang, pengukur: pengukur, inti: inti, GILIR: GILIR };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  /* ================= layar ================= */
  var R = g.GameRangka, doc = document;
  function teksJam(ms) { var d = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(d / 60) + ":" + (d % 60 < 10 ? "0" : "") + d % 60; }
  function sebut(a) {
    if (!a || !a[0]) return "Santai, tanpa jam";
    return a[0] < 0 ? "45 detik tiap giliran" : a[0] / 60 + " menit tiap pemain" + (a[1] ? ", +" + a[1] + " detik tiap langkah" : "");
  }
  var LAMPION = '<svg class="jk-lampion" viewBox="0 0 24 32" aria-hidden="true"><path class="jk-tali" d="M12 0v5M12 26v5M9.500 28.500v3M14.500 28.500v3"/><rect class="jk-topi" x="8" y="4" width="8" height="3" rx="1"/><ellipse class="jk-padam" cx="12" cy="16" rx="9.500" ry="9.500"/><g class="jk-api"><ellipse class="jk-nyala" cx="12" cy="16" rx="9.500" ry="9.500"/><ellipse class="jk-inti" cx="12" cy="16.500" rx="4.600" ry="6"/></g><path class="jk-rusuk" d="M12 6.500v19M7.500 8.500c-3 4.500-3 10.500 0 15M16.500 8.500c3 4.500 3 10.500 0 15"/><rect class="jk-topi" x="8" y="25" width="8" height="2.600" rx="1"/></svg>';
  function muka(p) { return '<div class="jk-muka" data-p="' + p + '">' + LAMPION + '<span class="jk-nama"></span><b class="jk-angka" role="timer" aria-live="off"></b></div>'; }
  // Jam catur kayu: tuas kuningan di atas miring ke sisi yang sedang TIDAK jalan (baru ditekan), seperti jam aslinya.
  function badan(kiri, kanan) { return '<div class="jk-kayu">' + muka(kiri) + '<i class="jk-tuas" aria-hidden="true"></i>' + muka(kanan) + '</div>'; }

  /* Pilihan di lobi. jenis "jam" (catur) atau "giliran" (dam, perang kapal). Pilihan diingat di HP ini saja. */
  function pilihan(game, jenis) {
    var a = pilihanKini(game, jenis), tombol = function (d, t, teks, ya) { return '<button type="button" data-jk-atur="' + game + "," + jenis + "," + d + "," + t + '" aria-pressed="' + ya + '">' + teks + "</button>"; };
    var h = '<div class="jk-pilihan" data-jk-pilihan="' + game + '"><p id="jk-l1">' + (jenis === "jam" ? "Waktu main" : "Batas giliran") + '</p><div class="seg" role="group" aria-labelledby="jk-l1">';
    if (jenis === "giliran") return h + tombol(-1, 0, "45 detik", a[0] === -1) + tombol(0, 0, "Santai", !a[0]) + '</div><p class="small jk-terang">' + (a[0] ? "Tiap pemain juga punya cadangan 1 menit 30 detik untuk langkah yang sulit." : "Tanpa jam. Cocok kalau mainnya sambil mengerjakan yang lain.") + "</p></div>";
    var t = a[0] ? a[1] : 3;
    h += tombol(0, 0, "Santai", !a[0]) + tombol(300, t, "5 menit", a[0] === 300) + tombol(600, t, "10 menit", a[0] === 600) + "</div>";
    if (a[0]) h += '<p id="jk-l2">Tambahan tiap langkah</p><div class="seg" role="group" aria-labelledby="jk-l2">' + [[0, "Tidak ada"], [3, "+3 detik"], [5, "+5 detik"]].map(function (x) { return tombol(a[0], x[0], x[1], a[1] === x[0]); }).join("") + "</div>";
    return h + '<p class="small jk-terang">' + (a[0] ? "Tiap pemain dapat " + a[0] / 60 + " menit untuk seluruh permainan. Yang waktunya habis duluan kalah." : "Tanpa jam. Boleh berpikir selama yang kamu mau.") + "</p></div>";
  }
  function pilihanKini(game, jenis) { var a = aturSah(R.muat("jk-pilih-" + game)); return a && (jenis === "jam" ? a[0] >= 0 : a[0] <= 0) ? a : jenis === "jam" ? [0, 0] : [-1, 0]; }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-jk-atur]"); if (!b) return;
    var x = b.dataset.jkAtur.split(","), a = aturSah([+x[2], +x[3]]), w = b.closest("[data-jk-pilihan]"); if (!a) return;
    R.simpan("jk-pilih-" + x[0], a); R.Bunyi.tik(); w.outerHTML = pilihan(x[0], x[1]); // isi tetap dari kode
    w = doc.querySelector('[data-jk-pilihan="' + x[0] + '"]'); var f = w.querySelector('[data-jk-atur="' + b.dataset.jkAtur + '"]'); if (f) f.focus({ preventScroll: true });
    R.umumkan(w.querySelector(".jk-terang").textContent);
  });

  /* Satu pengendali per halaman game.
     o = { game, jenis: "jam"|"giliran", nama(p), layar(html) : gambar layar ruang, ruang() : objek daring.js yang sedang dipakai,
           mulai() : kedua pemain siap, buka papan, habis(p, pergi) : waktu p habis, atau p pergi terlalu lama (game menentukan hasil lalu menampilkan kartu),
           otomatis() : jalankan satu giliran untuk pemain di HP ini; false = belum bisa, "gratis" = tidak dihitung teguran (hanya jenis giliran),
           beda() : jam dua HP terlalu jauh berbeda, permainan berhenti tanpa pemenang } */
  function buat(o) {
    var KUNCI = "jk-" + o.game, H = null, W = null, mode = "", aku = 1, id = "", tuan = false, el = null, detak = 0, lanjutan = false;
    var siap = [false, false], x = 0, usai = false, kali = 0, kaliL = 0, hening = 0, dengar = 0, gap = 0, gapSampai = 0, bolong = 0, putus = false, akuPutus = false, cekLagi = 0, tundaKlaim = 0, raguSejak = 0, akhirTik = 0;
    var tahap = "", detikAkhir = -1, simpanLagi = 0, colek = 0, colekL = -1, colekKapan = -1e9, catatan = "", catatanSampai = 0, lama = false, menahan = false, mulaiL = false, panel = "";
    function jauh() { return mode === "jauh"; }
    function ada() { return !!(H && H.atur[0]); }
    function pasangInti(a) { H = inti(a, W); H.ragu = H.bolong = lanjutan; }
    function kosongkan(m, a, i, t) {
      mode = m; aku = a; id = i || m; tuan = !!t; W = pengukur(function () { return performance.now(); }, function () { return Date.now(); });
      H = null; siap = [false, false]; x = 0; usai = false; kali = kaliL = 0; hening = 0; dengar = 0; gap = gapSampai = bolong = 0; putus = akuPutus = false; cekLagi = tundaKlaim = 0; lanjutan = false; raguSejak = 0;
      colek = 0; colekL = -1; colekKapan = -1e9; catatan = ""; lama = false; menahan = mulaiL = false; simpanLagi = 0; akhirTik = 0;
    }
    function baru(m, a, i, t) {
      kosongkan(m, a, i, t);
      if (m !== "jauh" || t) pasangInti(pilihanKini(o.game, o.jenis)); // tamu baru tahu pilihan waktunya dari pembuat ruang
      simpan();
    }
    function simpan() {
      if (!H || usai) return;
      R.simpan(KUNCI, { v: 1, id: id, a: H.atur, s: H.sisa, g: H.jalan, e: H.lewat(), b: H.batas, n: H.n, k: H.bank, h: hening, l: kali, r: siap[0], u: jauh() ? W.kini() - dengar : 0, t: Date.now() });
    }
    // Lanjutkan permainan tersimpan. Main jauh: jam tetap berjalan selama halaman tertutup. Satu HP: jam ikut berhenti.
    function lanjut(m, a, i, t) {
      kosongkan(m, a, i, t);
      var d = R.muat(KUNCI), at = d && d.v === 1 && d.id === id ? aturSah(d.a) : null, maks = 864e5;
      if (!at) { if (m !== "jauh" || t) pasangInti([0, 0]); return; }
      lanjutan = jauh(); pasangInti(at); raguSejak = 0;
      var s = d.s, pergi = jauh() ? Math.max(0, Date.now() - d.t) || 0 : 0;
      H.sisa = [0, angka(s && s[1], maks) || 0, angka(s && s[2], maks) || 0]; H.jalan = d.g === 1 || d.g === 2 ? d.g : 0; H.n = Number.isInteger(d.n) ? d.n : 0; H.batas = at[0] < 0 ? angka(d.b, 120000) || GILIR.batas : 0;
      H.mulai = W.kini() - (angka(d.e, maks) || 0) - pergi; H.bank = [0, angka(d.k && d.k[1], BANK_MAKS) || 0, angka(d.k && d.k[2], BANK_MAKS) || 0];
      hening = angka(d.h, maks) || 0; kali = angka(d.l, 9) || 0; siap[0] = d.r === true; dengar = W.kini() - pergi - (angka(d.u, maks) || 0);
    }

    /* ---------- kabar antar HP ---------- */
    function titip() { return H ? { a: H.atur, r: H.ragu || akuPutus, y: siap[0], n: H.n, g: H.jalan, s: H.sisa, e: H.lewat(), x: x, k: kali, c: colek } : { y: false }; }
    function kabari() { var r = o.ruang(); if (r && r.kabar) r.kabar(); }
    // Dipanggil daring.js dua kali tiap pesan: sebelum isinya diproses (sesudah = false) dan sesudahnya.
    function terima(j, sesudah) {
      if (!W || !jauh()) return;
      if (!sesudah) { var t = W.kini(), d = t - dengar; if (d > SELA) { gap = bolong = d; gapSampai = t + SELA; } else if (t > gapSampai) gap = bolong = 0; dengar = t; akuPutus = false; }
      if (!j || typeof j !== "object") { lama = true; if (!H) pasangInti([0, 0]); return; } // halaman lawan versi lama: tidak kenal jam
      lama = false;
      if (!sesudah) {
        if (!H) { var a = aturSah(j.a); if (tuan || !a || (o.jenis === "jam" ? a[0] < 0 : a[0] > 0)) a = tuan || a ? [0, 0] : null; if (a) { pasangInti(a); simpan(); } }
        siap[1] = j.y === true; mulaiL = j.g === 1 || j.g === 2 || j.n > 0;
        if (menahan) segarLembar();
        return;
      }
      if (!H || usai) return;
      var sisa = H.cocokkan(aku, j, gap); if (sisa >= 0) gap = sisa;
      if (Number.isInteger(j.c) && j.c !== colekL) { if (colekL >= 0 && j.c > colekL && H.jalan === aku && W.kini() - colekKapan > 20000) { colekKapan = W.kini(); catat("Temanmu mencolek. Giliranmu, ya."); R.Bunyi.bagus(); } colekL = j.c; }
      if (Number.isInteger(j.k)) { if (j.k > kaliL && H.atur[0] < 0) catat("Waktu giliran temanmu habis, jadi langkahnya dipilihkan."); kaliL = j.k; }
      if (ada() && el && (j.x === 1 || j.x === 2)) {
        // lawan mengaku habis: percaya. Lawan bilang waktuku habis: hanya kalau hitunganku sendiri juga hampir habis atau aku memang sudah lama tidak menjawab.
        if (j.x !== aku || H.kini(aku) <= 5000 || bolong > LEMAH) habis(j.x);
        else { usai = true; beres(); o.beda(); }
      }
      if (el) gambar();
    }
    function status(s) {
      if (!W) return;
      if (s === "putus") putus = true;
      else if (s === "tersambung") { if (putus && H) { H.ragu = true; raguSejak = W.kini(); } putus = false; }
    }
    // HP ini sendiri masih tersambung? Ditanya ke situs sendiri sebelum menyalahkan lawan.
    function cekDiri() { return navigator.onLine === false ? Promise.resolve(false) : fetch(location.pathname, { method: "HEAD", cache: "no-store" }).then(function (r) { return r.ok; }, function () { return false; }); }

    /* ---------- sebelum mulai: kedua pemain melihat waktunya dan menekan Siap ---------- */
    function tahan() {
      if (!jauh() || !ada() || H.n > 0 || H.jalan || mulaiL || (siap[0] && siap[1])) { menahan = false; return false; }
      if (!menahan) {
        menahan = true;
        o.layar('<h2>Siap main?</h2><div class="jk jk-contoh" aria-hidden="true">' + badan(3 - aku, aku) + '</div><p class="jk-sebut"></p><p class="jk-aturan"></p><button type="button" class="btn gold" data-jk="siap">Siap</button><p class="small" id="jk-tunggu" role="status"></p><button type="button" class="btn ghost sm" data-aksi="batal-ruang">Batal</button>');
        var c = doc.querySelector(".jk-contoh");
        c.querySelectorAll(".jk-muka").forEach(function (m) { m.querySelector(".jk-nama").textContent = o.nama(+m.dataset.p); m.querySelector(".jk-angka").textContent = teksJam(H.atur[0] > 0 ? H.sisa[1] : GILIR.batas); });
        doc.querySelector(".jk-sebut").textContent = sebut(H.atur);
        doc.querySelector(".jk-aturan").textContent = H.atur[0] > 0 ? "Jam jalan begitu kalian berdua siap. Yang waktunya habis duluan kalah. Kalau sinyal putus, jamnya tetap jalan." :
          "Tiap pemain juga punya cadangan 1 menit 30 detik. Kalau semuanya habis, langkahnya dipilihkan. Tiga kali berturut-turut berarti kalah.";
        R.umumkan("Temanmu sudah masuk. " + sebut(H.atur) + ". Tekan Siap untuk mulai."); segarLembar();
      }
      return true;
    }
    function segarLembar() {
      var t = doc.getElementById("jk-tunggu"), b = doc.querySelector('[data-jk="siap"]'); if (!t || !b) return;
      if (siap[0] && siap[1]) { menahan = false; o.mulai(); return; }
      b.disabled = siap[0]; b.textContent = siap[0] ? "Kamu siap" : "Siap";
      t.textContent = lama ? "Halaman temanmu masih versi lama. Minta dia memuat ulang halamannya." : siap[0] ? "Menunggu temanmu menekan Siap…" : siap[1] ? "Temanmu sudah siap." : "";
    }

    /* ---------- papan ---------- */
    function pasang(meja, sebelum) {
      el = null; clearInterval(detak); if (!H || (!ada() && !jauh())) return;
      el = R.el("section", "jk"); el.setAttribute("aria-label", "Jam main"); el.innerHTML = (ada() ? badan(3 - aku, aku) : "") + '<p class="jk-ket small" hidden></p><div class="gm-alat jk-aksi" hidden></div>';
      el.querySelectorAll(".jk-muka").forEach(function (m) { m.querySelector(".jk-nama").textContent = o.nama(+m.dataset.p); });
      meja.insertBefore(el, sebelum); tahap = ""; detikAkhir = -1; panel = "";
      if (lanjutan) { H.ragu = H.bolong = true; raguSejak = W.kini(); lanjutan = false; }
      detak = setInterval(tik, 200); gambar();
    }
    // Dipanggil game tiap keadaan berubah: p = yang sekarang harus jalan (0 = tidak ada), n = jumlah langkah, batas = jatah giliran khusus (ms).
    function segar(p, n, batas) {
      if (!H || usai || (!ada() && !jauh())) return;
      if (p === H.jalan && n === H.n) return;
      if (H.jalan === aku && p !== aku && !otomatisKini) kali = 0; // jalan sendiri: teguran berturut-turut mulai lagi dari nol
      H.pindah(p, n, batas); tundaKlaim = 0; simpan(); if (el) gambar();
    }
    var otomatisKini = false;
    function lawanDiam() { return jauh() && W.kini() - dengar > LEMAH; }
    function tik() {
      if (!el || !el.isConnected) { clearInterval(detak); return; }
      var t = W.kini(), dt = Math.min(1000, t - akhirTik); akhirTik = t;
      if (W.ragu) { W.ragu = false; if (jauh()) { H.ragu = H.bolong = true; raguSejak = t; } }
      if (H.ragu && t - raguSejak > 15000) H.ragu = H.bolong = false; // lawan juga tidak ada kabarnya: hitungan sendiri yang dipakai
      if (usai) return;
      if (t > simpanLagi) { simpanLagi = t + 5000; simpan(); }
      if (lawanDiam() && t > cekLagi) { cekLagi = t + 10000; cekDiri().then(function (ok) { if (!ok) { akuPutus = true; H.ragu = true; raguSejak = W.kini(); } else akuPutus = false; }); }
      if (ada() && !H.ragu) {
        var p = H.jalan, s = p ? H.kini(p) : 1;
        if (jauh() && p && p !== aku) {
          if (lawanDiam() && !akuPutus && !putus) hening += dt;
          if (H.atur[0] > 0 && s <= -SABAR && !putus && !akuPutus) { if (lawanDiam()) ambil(); else habis(p); return; }
        } else if (p && s <= 0) {
          if (H.atur[0] > 0) return habis(p);
          otomatisKini = true; var h = kali + 1 >= GILIR.kali ? "habis" : o.otomatis(); otomatisKini = false;
          if (h === "habis") return habis(aku);
          if (h !== false && h !== "gratis") { kali++; simpan(); kabari(); catat("Waktu giliranmu habis, jadi langkahnya dipilihkan."); }
        }
      }
      gambar();
    }
    function beres() { clearInterval(detak); R.hapus(KUNCI); if (el) { gambar(); } }
    // waktunya masih ada tapi tetap berakhir = ia pergi dan kemenangannya diambil; jamnya dibiarkan apa adanya. Dihitung sendiri di tiap HP.
    function habis(p) { if (usai) return; var s = H.kini(p), pergi = H.atur[0] > 0 && s > 5000; x = p; usai = true; H.sisa[p] = pergi ? s : 0; H.jalan = 0; beres(); kabari(); o.habis(p, pergi); }
    function bolehKlaim() {
      if (!ada() || !jauh() || !H.jalan || H.jalan === aku || putus || akuPutus || H.ragu || W.kini() < tundaKlaim) return false;
      return (lawanDiam() && hening >= tenggang(H.atur)) || (H.atur[0] < 0 && H.kini(H.jalan) <= -SABAR_GILIR);
    }
    var menanya = false;
    function ambil() { // kemenangan karena lawan tidak ada: pastikan dulu bukan HP ini yang putus
      if (menanya) return; menanya = true; var p = H.jalan;
      cekDiri().then(function (ok) { menanya = false; if (!ok) { akuPutus = true; H.ragu = true; raguSejak = W.kini(); gambar(); } else if (!usai && p && p === H.jalan) habis(p); });
    }
    function catat(teks) { catatan = teks; catatanSampai = W.kini() + 6000; R.umumkan(teks); }

    function gambar() {
      if (!el || !H) return;
      var p = H.jalan, gilir = H.atur[0] < 0, t = W.kini();
      if (ada()) {
        el.querySelector(".jk-kayu").classList.toggle("jk-kanan", p === aku);
        el.querySelector(".jk-kayu").classList.toggle("jk-kiri", p === 3 - aku);
        el.querySelectorAll(".jk-muka").forEach(function (m) {
          var q = +m.dataset.p, s = Math.max(0, H.kini(q)), pk = H.pakai(q), v = gilir && q === p && pk > 0 ? pk : s, penuh = gilir ? (q === p ? H.batas + GILIR.cadangan : GILIR.cadangan) : H.atur[0] * 1000, n = m.querySelector(".jk-nama"), b = m.querySelector(".jk-angka"), teks = (gilir && q !== p && !usai ? "+" : "") + teksJam(v); // "+1:30" = cadangan pemain yang sedang menunggu
          var k = q !== p ? "" : s <= 10000 ? "detik" : (gilir ? pk <= 10000 : s <= 60000) ? "hangat" : "";
          if (b.textContent !== teks) b.textContent = teks;
          teks = gilir && q === p && pk <= 0 ? "Cadangan" : o.nama(q); if (n.textContent !== teks) n.textContent = teks;
          m.classList.toggle("jk-aktif", q === p); m.classList.toggle("jk-hangat", k === "hangat"); m.classList.toggle("jk-detik", k === "detik"); m.classList.toggle("jk-habis", s <= 0 && usai);
          teks = (0.12 + 0.88 * Math.min(1, s / penuh)).toFixed(2); if (m.dataset.t !== teks) { m.dataset.t = teks; m.style.setProperty("--jk-terang", teks); }
          if (q === p && (!jauh() || q === aku)) ingatkan(k, Math.ceil(s / 1000), q);
        });
      }
      var ket = "", tb = "", detik;
      if (!usai && jauh()) {
        if (putus || akuPutus) ket = ada() ? "Sambunganmu terputus. Jammu tetap jalan, coba cari sinyal." : "";
        else if (ada() && lawanDiam()) {
          if (bolehKlaim()) { ket = "Temanmu belum kembali."; tb = "klaim"; }
          else if (p && p !== aku) { detik = tenggang(H.atur) - hening; ket = detik > 0 ? "Temanmu terputus, jamnya tetap jalan. Ditunggu " + teksJam(detik) + " lagi." : "Temanmu terputus. Kita tunggu sebentar lagi."; }
          else if (p) ket = "Temanmu terputus. Kamu tetap boleh jalan.";
        } else if (bolehKlaim()) { ket = "Waktu giliran temanmu sudah habis dan belum ada langkah."; tb = "klaim"; }
        else if (!ada() && p && p !== aku && !lawanDiam() && H.lewat() > COLEK && t - colekKapan > 60000) { ket = "Temanmu masih berpikir."; tb = "colek"; }
      }
      if (!ket && catatan && t < catatanSampai) ket = catatan;
      el.hidden = !ada() && !ket;
      var k = el.querySelector(".jk-ket"), a = el.querySelector(".jk-aksi");
      if (k.textContent !== ket) { k.textContent = ket; k.hidden = !ket; }
      if (panel !== tb) {
        panel = tb; a.hidden = !tb; a.textContent = "";
        (tb === "klaim" ? [["klaim", "Ambil kemenangan", "btn sm"], ["tunggu", "Tunggu lagi", "btn ghost sm"]] : tb ? [["colek", "Colek temanmu", "btn ghost sm"]] : []).forEach(function (y) { var c = R.el("button", y[2], y[1]); c.type = "button"; c.dataset.jk = y[0]; a.append(c); });
        if (tb === "klaim") R.umumkan(ket + " Kamu boleh mengambil kemenangan atau menunggu lagi.");
      }
    }
    // Peringatan hanya untuk yang sedang jalan di HP ini. Pembaca layar mendengar dua kali saja: saat mulai menipis dan saat 10 detik.
    function ingatkan(k, d, q) {
      if (usai) return;
      if (tahap !== q + k) {
        tahap = q + k; var siapa = mode === "berdua" ? o.nama(q) + ", w" : "W";
        if (k === "hangat") R.umumkan(H.atur[0] < 0 ? siapa + "aktu giliran tinggal " + Math.ceil(H.pakai(q) / 1000) + " detik, sesudah itu cadangan dipakai." : siapa + "aktu tinggal " + d + " detik.");
        else if (k === "detik") { R.umumkan(siapa + "aktu tinggal " + d + " detik."); R.Bunyi.tik(); }
      }
      if (k === "detik" && d !== detikAkhir && d > 0 && !(mode === "komputer" && q !== aku)) { detikAkhir = d; R.Bunyi.taruh(d & 1 ? 2 : 0, "detik"); }
    }

    doc.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-jk]"), a = b && b.dataset.jk; if (!a || !H) return;
      if (a === "siap" && !siap[0]) { siap[0] = true; R.Bunyi.taruh(4); simpan(); kabari(); segarLembar(); }
      else if (a === "klaim" && bolehKlaim()) { b.disabled = true; ambil(); }
      else if (a === "tunggu") { tundaKlaim = W.kini() + 30000; gambar(); }
      else if (a === "colek") { colek++; colekKapan = W.kini(); kabari(); catat("Temanmu sudah dicolek."); gambar(); }
    });
    doc.addEventListener("visibilitychange", function () { if (!W) return; W.sembunyi(doc.hidden, !jauh()); if (doc.hidden) simpan(); else if (el) tik(); });
    g.addEventListener("pagehide", simpan);

    return { baru: baru, lanjut: lanjut, titip: titip, terima: terima, status: status, tahan: tahan, pasang: pasang, segar: segar, ada: ada,
      lawanDiam: lawanDiam, atur: function () { return H ? H.atur : [0, 0]; }, sebut: function () { return sebut(H && H.atur); },
      tutup: function () { simpan(); clearInterval(detak); el = null; H = null; W = null; mode = ""; },   // kembali ke lobi; permainan tetap tersimpan
      tamat: function () { if (!usai) { usai = true; if (H) H.pindah(0, H.n); beres(); } }, buang: function () { usai = true; R.hapus(KUNCI); } };
  }
  g.JamKoi = { buat: buat, pilihan: pilihan, teksJam: teksJam, sebut: sebut };
})(typeof window !== "undefined" ? window : globalThis);
