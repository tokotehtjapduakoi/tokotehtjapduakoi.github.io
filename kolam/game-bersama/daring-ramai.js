/* Main jarak jauh 2 sampai 4 HP untuk game Kolam Koi, lewat saluran siaran (Supabase Realtime broadcast).
   TIDAK ada tabel dan TIDAK ada data tersimpan di database.
   HP tuan rumah = wasit: ia memegang daftar langkah resmi, menerima niat pemain, memeriksanya dengan aturan game, lalu menyiarkan
   langkah bernomor. HP lain memeriksa lagi tiap langkah dengan aturan yang sama sebelum dipakai.
   Semua pesan ditandatangani (ECDSA P-256). Tanda pengenal pemain = kunci publiknya, jadi id orang lain tidak bisa ditiru.
   Isi pesan hanya data; nama pemain dibersihkan dan wajib dipasang lewat textContent.
   shortcut: tuan yang mengacak, jadi tuan yang mengubah kodenya sendiri bisa memilih angka; cukup untuk main santai tanpa hadiah.
   shortcut: tuan pergi = permainan menunggu, tidak pindah ke HP lain. Dua-duanya butuh wasit di server kalau kelak ada hadiah.

   aturan game (murni, tanpa DOM): mulai(jumlah) -> keadaan; langkah(keadaan, l) -> keadaan baru atau melempar galat;
   giliran(keadaan) -> nomor kursi, -1 = selesai; niat(keadaan, x) -> langkah atau null; otomatis(keadaan) -> langkah komputer;
   jeda(l) -> ms jeda sebelum komputer jalan sesudah langkah l (memberi waktu gerak di layar). */
(function (g) {
  "use strict";
  var ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sama dengan daring.js: tanpa I dan O
  var LEMAH = 26000, PERGI = 50000, DIAM = 30000, DETAK = 8000, DETAK_TAMU = 12000, JEDA_REAKSI = 3000, UMUR = 6 * 3600e3, MAKS_LANGKAH = 20000;
  function kode() { var a = new Uint8Array(5); g.crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ABJAD[x % 32]; }).join(""); }
  function rapikan(s) { return String(s || "").toUpperCase().split("").filter(function (c) { return ABJAD.indexOf(c) >= 0; }).join("").slice(0, 5); }
  // nama panggilan: huruf, angka, spasi, titik, petik, strip; maks 12. Tanda HTML, emoji, dan huruf tak terlihat dibuang.
  function bersihNama(s) {
    if (typeof s !== "string") return "";
    return Array.from(s.slice(0, 200).normalize("NFC").replace(/[^\p{L}\p{N} .'-]/gu, "").replace(/ +/g, " ").trim()).slice(0, 12).join("").trim();
  }
  function bulat(x, maks) { return Number.isInteger(x) && x >= 0 && x <= maks; }

  // Saluran: sama dengan daring.js (di sana tidak diekspor). Tidak ada = null.
  function sambung(nama, terima, keadaan) {
    var C = g.KOLAM_CONFIG || {};
    if (g.supabase && C.supabaseUrl && C.supabaseKey) {
      var sb = g.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      var ch = sb.channel(nama, { config: { broadcast: { self: false } } });
      ch.on("broadcast", { event: "g" }, function (e) { terima(e.payload); }).subscribe(function (s) { keadaan(s === "SUBSCRIBED"); });
      return { kirim: function (m) { ch.send({ type: "broadcast", event: "g", payload: m }); }, tutup: function () { sb.removeChannel(ch); } };
    }
    if (g.location && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(g.location.hostname) && g.BroadcastChannel) {
      var bc = new g.BroadcastChannel(nama);
      bc.onmessage = function (e) { terima(e.data); };
      setTimeout(function () { keadaan(true); }, 0);
      return { kirim: function (m) { bc.postMessage(m); }, tutup: function () { bc.close(); } };
    }
    return null;
  }

  // Segel: id = kunci publik "x.y". Kunci pribadi (JWK) hanya disimpan di HP ini, per ruang.
  var EC = { name: "ECDSA", namedCurve: "P-256" }, TT = { name: "ECDSA", hash: "SHA-256" };
  function segel(jwk) {
    var S = g.crypto && g.crypto.subtle, kenal = new Map();
    if (!S) return Promise.reject(new Error("kunci tidak tersedia"));
    var bait = function (s) { return new TextEncoder().encode(s); };
    return (jwk ? Promise.resolve(jwk) : S.generateKey(EC, true, ["sign", "verify"]).then(function (k) { return S.exportKey("jwk", k.privateKey); })).then(function (j) {
      return S.importKey("jwk", j, EC, false, ["sign"]).then(function (kunci) {
        return { id: j.x + "." + j.y, simpan: { kty: "EC", crv: "P-256", x: j.x, y: j.y, d: j.d },
          tandai: function (d) { return S.sign(TT, kunci, bait(d)).then(function (b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); }); },
          sah: function (id, d, s) {
            if (!/^[\w-]{43}\.[\w-]{43}$/.test(id)) return Promise.resolve(false);
            var k = kenal.get(id);
            if (!k) { k = S.importKey("jwk", { kty: "EC", crv: "P-256", x: id.slice(0, 43), y: id.slice(44) }, EC, false, ["verify"]); if (kenal.size > 16) kenal.clear(); kenal.set(id, k); }
            return k.then(function (kp) { return S.verify(TT, kp, Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }), bait(d)); });
          } };
      });
    });
  }

  // Catatan ruang di HP ini: { KODE: { t, kunci, tuan, idTuan, nama, isi } }, paling banyak 4 ruang, kedaluwarsa 6 jam.
  function bacaCatatan(gd, game, kini) {
    var o = {}, d; try { d = JSON.parse(gd.getItem("kk_ramai_" + game)); } catch (e) { d = null; }
    if (d && typeof d === "object") Object.keys(d).forEach(function (k) { var c = d[k]; if (rapikan(k) === k && k.length === 5 && c && typeof c === "object" && c.kunci && typeof c.t === "number" && kini - c.t < UMUR) o[k] = c; });
    return o;
  }
  function tulisCatatan(gd, game, o) {
    var p = {}; Object.keys(o).sort(function (a, b) { return o[b].t - o[a].t; }).slice(0, 4).forEach(function (k) { p[k] = o[k]; });
    try { gd.setItem("kk_ramai_" + game, JSON.stringify(p)); } catch (e) { /* penyimpanan penuh atau dimatikan: main tetap jalan, hanya tidak bisa dilanjutkan */ }
  }
  function gudangHp() { try { return g.localStorage; } catch (e) { return null; } }
  // ruang terakhir yang masih bisa dilanjutkan di HP ini, atau null
  function terakhir(game) {
    var o = bacaCatatan(gudangHp(), game, Date.now()), k = Object.keys(o).sort(function (a, b) { return o[b].t - o[a].t; })[0];
    return k ? { kode: k, tuan: !!o[k].tuan } : null;
  }

  /* o = { game, kode, tuan, nama, aturan, ubah(apa, data), maks (4), jumlahReaksi (4), diamMaks } + untuk uji: sambung, segel, gudang, kini, tanpaJam.
     diamMaks (boleh kosong): pemain yang waktunya habis sebanyak ini giliran berturut-turut dianggap pergi dan kursinya dijalankan komputer
     sampai ia menekan sesuatu (niat yang sah, atau sini()). Tanpa diamMaks tiap giliran tetap ditunggu 30 detik.
     ubah: "status" (saluran tersambung/putus) | "lobi" (daftar pemain) | "mulai" (permainan baru) | "langkah" | "hadir" (tanda sinyal) |
           "reaksi" {kursi, r} | "tolak" "penuh"/"mulai" | "bubar" (tuan keluar) | "tidak-bisa".
     Mengembalikan { lihat, mulai, lagi, niat, reaksi, nama, sini, keluar, tutup, detak }. */
  function ruang(o) {
    var A = o.aturan, maks = o.maks || 4, gd = o.gudang || gudangHp(), kini = o.kini || Date.now, awalan = o.game + "|" + o.kode + "|";
    var cat = bacaCatatan(gd, o.game, kini())[o.kode] || null, tuan = cat ? !!cat.tuan : !!o.tuan, nama = bersihNama(o.nama);
    var s = null, sg = null, mati = false, nyala = false, jam = null, uTerakhir = 0, antre = { kenal: 0, asing: 0 };
    var fase = "lobi", p = 0, kursi = [], langkah = [], keadaan = null, idTuan = (cat && !tuan && cat.idTuan) || null;
    var terlihat = {}, uDari = {}, reaksiDari = {}, reaksiku = -Infinity, buka = kini(), tuanDilihat = 0, hadirTuan = 0;
    var siap = 0, batas = 0, malas = -1, tDetak = 0, tKirim = -Infinity, tMinta = -Infinity, tunda = null;

    function ditinggal(k) { return !!o.diamMaks && k.d >= o.diamMaks; }
    function ubah(apa, data) { if (!mati || apa === "tolak" || apa === "bubar" || apa === "tidak-bisa") o.ubah(apa, data); }
    function cari(id) { for (var i = 0; i < kursi.length; i++) if (kursi[i].id && kursi[i].id === id) return i; return -1; }
    function aku() { return sg ? cari(sg.id) : -1; }
    function catatRuang(hapus) {
      var d = bacaCatatan(gd, o.game, kini());
      if (hapus) delete d[o.kode];
      else d[o.kode] = { t: kini(), kunci: sg.simpan, tuan: tuan, idTuan: idTuan, nama: nama, isi: tuan ? { p: p, fase: fase, kursi: kursi.map(function (k) { return { id: k.id, nama: k.nama }; }), langkah: langkah } : null };
      tulisCatatan(gd, o.game, d);
    }
    function kirim(m) {
      if (!nyala || !s) return Promise.resolve();
      uTerakhir = m.u = Math.max(kini(), uTerakhir + 1);
      var d = JSON.stringify(m), sal = s;
      return sg.tandai(awalan + d).then(function (t) { var e = { i: sg.id, d: d, s: t }; sal.kirim(e); return e; }).catch(function () {});
    }

    /* ---------- tuan ---------- */
    function sisa() { return fase === "main" ? Math.max(0, batas - kini()) : 0; }
    function siarLobi() { tKirim = kini(); kirim({ t: "lobi", p: p, fase: fase, n: langkah.length, sisa: sisa(), kursi: kursi.map(function (k) { return { id: k.id, nama: k.nama, h: k.h }; }) }); }
    function susul(dari) { kirim({ t: "langkah", p: p, n: dari, l: langkah.slice(dari), sisa: sisa() }); }
    function aturBatas(jeda) { siap = kini() + jeda; batas = siap + DIAM; }
    // satu langkah resmi: diperiksa aturan, disimpan dulu, baru disiarkan
    function tambah(l) {
      var dulu = A.giliran(keadaan);
      try { keadaan = A.langkah(keadaan, l); } catch (e) { return false; }
      langkah.push(l); if (A.giliran(keadaan) !== dulu) malas = -1;
      if (A.giliran(keadaan) < 0) fase = "selesai";
      aturBatas(A.jeda ? A.jeda(l) : 0); catatRuang(); susul(langkah.length - 1); ubah("langkah"); return true;
    }
    function olahNiat(i, x) {
      var l; if (fase !== "main" || A.giliran(keadaan) !== i) return false;
      try { l = A.niat(keadaan, x); } catch (e) { l = null; }
      if (l == null) return false;
      malas = -1; kursi[i].d = 0; return tambah(l);
    }
    function terimaTuan(id, m) {
      var i = cari(id);
      if (m.t === "niat") { if (i > 0 && m.p === p && m.n === langkah.length) olahNiat(i, m.x); return; }
      if (["halo", "dup", "pamit", "reaksi"].indexOf(m.t) < 0) return;
      if (i < 0) {
        if (m.t !== "halo") return;
        if (fase !== "lobi" || kursi.length >= maks) { kirim({ t: "tolak", ke: id, sebab: fase !== "lobi" ? "mulai" : "penuh" }); return; }
        kursi.push({ id: id, nama: bersihNama(m.nama), h: 0 }); terlihat[id] = kini(); uDari[id] = m.u;
        catatRuang(); siarLobi(); ubah("lobi"); return;
      }
      if (!baru(id, m)) return;
      if (m.t === "pamit") {
        if (fase === "lobi") { kursi.splice(i, 1); siarLobi(); catatRuang(); ubah("lobi"); }
        else if (kursi[i].h !== 2) { kursi[i].h = 2; terlihat[id] = -Infinity; siarLobi(); ubah("hadir"); }
        return;
      }
      terlihat[id] = kini(); if (m.a === 1) kursi[i].d = 0;
      if (kursi[i].h && !ditinggal(kursi[i])) { kursi[i].h = 0; if (malas === i) malas = -1; if (fase === "main" && A.giliran(keadaan) === i) aturBatas(0); siarLobi(); ubah("hadir"); }
      if (m.t === "reaksi") { terimaReaksi(id, i, m.r); return; }
      if (m.t === "halo") {
        var n = bersihNama(m.nama);
        if (fase === "lobi" && n !== kursi[i].nama) { kursi[i].nama = n; catatRuang(); ubah("lobi"); }
        siarLobi();
      } else if (m.p !== p || m.f !== (fase === "lobi" ? 0 : 1)) siarLobi();
      if (fase !== "lobi") { var dari = m.p === p && bulat(m.n, langkah.length) ? m.n : 0; if (dari < langkah.length) susul(dari); }
    }
    function detakTuan(t) {
      var berubah = false, lepas = false;
      for (var i = kursi.length - 1; i > 0; i--) {
        var k = kursi[i]; if (!k.id) continue;
        var d = t - (terlihat[k.id] == null ? t : terlihat[k.id]), h = d > PERGI || ditinggal(k) ? 2 : d > LEMAH ? 1 : 0;
        if (h === 2 && fase === "lobi") { kursi.splice(i, 1); lepas = true; } else if (h !== k.h) { k.h = h; berubah = true; }
      }
      if (lepas) { catatRuang(); siarLobi(); ubah("lobi"); } else if (berubah) { siarLobi(); ubah("hadir"); }
      if (fase === "main") {
        var gl = A.giliran(keadaan), kg = kursi[gl], sendiri = !kg.id || kg.h === 2 || malas === gl || ditinggal(kg);
        if (sendiri ? t >= siap : t >= batas) { if (!sendiri) { malas = gl; kg.d = (kg.d || 0) + 1; if (ditinggal(kg)) ubah("hadir"); } var ml = malas; tambah(A.otomatis(keadaan)); if (fase === "main" && A.giliran(keadaan) === gl) malas = ml; }
      }
      if (t - tKirim >= DETAK) siarLobi();
    }

    /* ---------- tamu ---------- */
    function dup() { tKirim = kini(); kirim({ t: "dup", p: p, n: langkah.length, f: fase === "lobi" ? 0 : 1 }); }
    function halo() { tKirim = kini(); kirim({ t: "halo", nama: nama, p: p, n: langkah.length }); }
    function minta() { if (kini() - tMinta > 700) { tMinta = kini(); dup(); } }
    function kursiSah(a) {
      if (!Array.isArray(a) || !a.length || a.length > maks) return null;
      var ada = {}, r = [];
      for (var i = 0; i < a.length; i++) {
        var k = a[i]; if (!k || typeof k !== "object" || !(k.id === null || (typeof k.id === "string" && k.id.length <= 100 && !ada["_" + k.id]))) return null;
        ada["_" + k.id] = 1; r.push({ id: k.id, nama: bersihNama(k.nama), h: bulat(k.h, 2) ? k.h : 0 });
      }
      return r;
    }
    function terimaTamu(id, m) {
      if (!idTuan && m.t === "lobi" && Array.isArray(m.kursi) && m.kursi[0] && m.kursi[0].id === id) { idTuan = id; catatRuang(); } // tuan pertama yang menjawab dipegang selama ruang ini
      if (m.t === "tolak") {
        if ((idTuan && id !== idTuan) || m.ke !== sg.id || (m.sebab !== "penuh" && m.sebab !== "mulai")) return;
        catatRuang(true); tutup(); ubah("tolak", m.sebab); return;
      }
      if (m.t === "reaksi" && id !== idTuan) { if (baru(id, m)) terimaReaksi(id, cari(id), m.r); return; }
      if (id !== idTuan) return;
      if (m.t === "langkah") { tuanAda(); terimaLangkah(m); return; }
      if (["lobi", "pamit", "reaksi"].indexOf(m.t) < 0 || !baru(id, m)) return;
      if (m.t === "pamit") { catatRuang(true); tutup(); ubah("bubar"); return; }
      tuanAda();
      if (m.t === "reaksi") { terimaReaksi(id, 0, m.r); return; }
      var ks = kursiSah(m.kursi); if (!ks || ks[0].id !== idTuan || !bulat(m.p, 1e12) || m.p < p) return;
      if (m.fase === "lobi") { fase = "lobi"; p = m.p; kursi = ks; langkah = []; keadaan = null; tunda = null; ubah("lobi"); if (aku() < 0) halo(); return; }
      if (m.fase !== "main" && m.fase !== "selesai") return;
      if (m.p !== p || fase === "lobi") {
        if (ks.length < 2) return;
        kursi = ks; if (aku() < 0) return; // permainan sudah jalan tanpa aku: tunggu jawaban tolak
        p = m.p; langkah = []; keadaan = A.mulai(ks.length); fase = "main"; tunda = null; pasangSisa(m.sisa); ubah("mulai");
      } else {
        if (ks.length !== kursi.length) return;
        ks.forEach(function (k, i) { kursi[i].h = k.h; }); ubah("hadir");
      }
      if (m.n === langkah.length) pasangSisa(m.sisa); else if (m.n > langkah.length) minta();
    }
    function pasangSisa(x) { batas = kini() + (typeof x === "number" && x >= 0 ? Math.min(x, 60000) : DIAM); }
    function terimaLangkah(m) {
      if (m.p !== p || fase === "lobi" || !bulat(m.n, MAKS_LANGKAH) || m.n > langkah.length) { minta(); return; }
      if (!Array.isArray(m.l) || m.l.length > MAKS_LANGKAH) return;
      var dulu = langkah.length;
      for (var i = dulu - m.n; i < m.l.length && fase === "main"; i++) {
        try { keadaan = A.langkah(keadaan, m.l[i]); } catch (e) { minta(); break; }
        langkah.push(m.l[i]); if (A.giliran(keadaan) < 0) fase = "selesai";
      }
      if (langkah.length > dulu) { tunda = null; pasangSisa(m.sisa); ubah("langkah"); }
    }
    function tuanAda() { tuanDilihat = kini(); if (hadirTuan) { hadirTuan = 0; ubah("hadir"); } }
    function detakTamu(t) {
      if (tuanDilihat) { var d = t - tuanDilihat, h = d > PERGI ? 2 : d > LEMAH ? 1 : 0; if (h !== hadirTuan) { hadirTuan = h; ubah("hadir"); } }
      if (aku() < 0) { if (t - tKirim >= 2000) halo(); return; }
      if (tunda && tunda.n === langkah.length && tunda.p === p && t - tunda.t >= 1200) { tunda.t = t; kirim({ t: "niat", p: p, n: tunda.n, x: tunda.x }); }
      if (t - tKirim >= DETAK_TAMU) dup(); // tiap siaran dihitung sekali per HP di ruang, jadi tamu lebih jarang (jatah pesan Supabase)
    }

    /* ---------- bersama ---------- */
    // pesan keadaan hanya dipakai kalau lebih baru dari yang terakhir: ganda, terbalik urutan, atau rekaman lama diabaikan
    function baru(id, m) { if (!Number.isFinite(m.u) || m.u <= (uDari[id] || 0)) return false; uDari[id] = m.u; return true; }
    function terimaReaksi(id, i, r) {
      if (i < 0 || !bulat(r, (o.jumlahReaksi || 4) - 1) || kini() - (reaksiDari[id] || -Infinity) < JEDA_REAKSI - 500) return;
      reaksiDari[id] = kini(); ubah("reaksi", { kursi: i, r: r });
    }
    function terima(e) {
      if (mati || !e || typeof e !== "object" || typeof e.i !== "string" || typeof e.d !== "string" || typeof e.s !== "string" || e.i === sg.id || e.d.length > 65536 || e.s.length > 200) return;
      var ruas = e.i === idTuan || cari(e.i) >= 0 ? "kenal" : "asing";
      if (ruas === "asing" && !tuan && idTuan) return;
      if (antre[ruas] >= (ruas === "kenal" ? 60 : 8)) return; // banjir pesan: yang berlebih dibuang, detak berikutnya menyusulkan
      antre[ruas]++;
      Promise.resolve().then(function () { return sg.sah(e.i, awalan + e.d, e.s); }).catch(function () { return false; }).then(function (ok) {
        antre[ruas]--; if (!ok || mati) return;
        var m; try { m = JSON.parse(e.d); } catch (x) { return; }
        if (m && typeof m === "object") (tuan ? terimaTuan : terimaTamu)(e.i, m);
      });
    }
    function detak() {
      if (mati || !sg || !s) return;
      var t = kini(), lompat = tDetak ? t - tDetak : 0; tDetak = t;
      if (lompat > 10000) { // HP ini yang tertidur, bukan yang lain: jangan anggap semua orang pergi
        Object.keys(terlihat).forEach(function (k) { terlihat[k] += lompat; }); batas += lompat; if (tuanDilihat) tuanDilihat += lompat; tKirim = -Infinity;
      }
      (tuan ? detakTuan : detakTamu)(t);
    }
    // tuan yang memuat ulang halaman: pulihkan dari simpanan HP ini; bentuk atau langkah yang janggal = mulai dari lobi kosong
    function pulihkan() {
      kursi = [{ id: sg.id, nama: nama, h: 0 }]; var d = cat && cat.isi; if (!d || typeof d !== "object") return;
      try {
        var ks = kursiSah(d.kursi), k = null, l = d.langkah;
        if (!ks || ks[0].id !== sg.id || !bulat(d.p, 1e12) || !Array.isArray(l) || l.length > MAKS_LANGKAH || ["lobi", "main", "selesai"].indexOf(d.fase) < 0) throw 0;
        if (d.fase !== "lobi") { k = A.mulai(ks.length); l.forEach(function (x) { k = A.langkah(k, x); }); }
        ks.forEach(function (x) { x.h = 0; if (x.id) terlihat[x.id] = kini(); });
        kursi = ks; if (d.fase === "lobi" && nama) kursi[0].nama = nama;
        p = d.p; langkah = k ? l.slice() : []; keadaan = k; fase = !k ? "lobi" : A.giliran(k) < 0 ? "selesai" : "main"; aturBatas(1500);
      } catch (e) { p = Math.floor(kini() / 1000); } // nomor permainan harus tetap naik supaya HP lain mau ikut
    }
    function tutup() { mati = true; clearInterval(jam); if (s) s.tutup(); }

    if (cat && !nama) nama = bersihNama(cat.nama);
    (o.segel || segel)(cat && cat.kunci).catch(function (e) { if (cat) return (o.segel || segel)(); throw e; }).then(function (x) {
      if (mati) return; sg = x;
      if (tuan) pulihkan();
      s = (o.sambung || sambung)("ramai-" + o.game + "-" + o.kode, terima, function (ok) {
        if (mati) return; nyala = ok; ubah("status"); if (!ok) return;
        if (tuan) siarLobi(); else halo();
      });
      if (!s) throw new Error("saluran tidak tersedia");
      catatRuang(); if (tuan) { ubah("lobi"); if (fase !== "lobi") { ubah("mulai"); ubah("langkah"); } }
      if (!o.tanpaJam) jam = setInterval(detak, 250);
    }).catch(function () { if (!mati) { mati = true; ubah("tidak-bisa"); } });

    return {
      lihat: function () {
        var a = aku();
        return { fase: fase, p: p, tuan: tuan, aku: a, diam: a >= 0 && fase === "main" && (tuan ? ditinggal(kursi[a]) : kursi[a].h === 2), langkah: langkah, state: keadaan, nyala: nyala, hadirTuan: hadirTuan, bertemu: !!tuanDilihat, lama: kini() - (tuanDilihat || buka), sisa: sisa(),
          kursi: kursi.map(function (k, i) { return { nama: k.nama, komputer: !k.id, hadir: i === a ? 0 : i === 0 && !tuan ? hadirTuan : k.h }; }) };
      },
      mulai: function (isi) {
        if (!tuan || fase !== "lobi" || kursi.length < 2) return false;
        while (isi && kursi.length < maks) kursi.push({ id: null, nama: "", h: 0 });
        kursi.forEach(function (k) { k.d = 0; });
        p++; langkah = []; keadaan = A.mulai(kursi.length); fase = "main"; malas = -1; aturBatas(0); catatRuang(); siarLobi(); ubah("mulai"); return true;
      },
      // sesudah selesai: ruang yang sama kembali ke lobi, orang yang masih ada tetap duduk
      lagi: function () {
        if (!tuan || fase !== "selesai") return false;
        kursi = kursi.filter(function (k) { return k.id && k.h < 2; }); fase = "lobi"; langkah = []; keadaan = null; catatRuang(); siarLobi(); ubah("lobi"); return true;
      },
      niat: function (x) {
        var a = aku(); if (mati || fase !== "main" || a < 0 || A.giliran(keadaan) !== a) return false;
        if (tuan) return olahNiat(a, x);
        if (tunda && tunda.n === langkah.length && tunda.p === p) return true;
        tunda = { p: p, n: langkah.length, x: x, t: kini() }; kirim({ t: "niat", p: p, n: tunda.n, x: x }); return true;
      },
      reaksi: function (r) {
        if (mati || aku() < 0 || !bulat(r, (o.jumlahReaksi || 4) - 1) || kini() - reaksiku < JEDA_REAKSI) return false;
        reaksiku = kini(); kirim({ t: "reaksi", r: r }); return true;
      },
      nama: function (x) {
        nama = bersihNama(x); if (!sg || mati) return;
        if (!tuan) { catatRuang(); halo(); } else if (fase === "lobi") { kursi[0].nama = nama; catatRuang(); siarLobi(); ubah("lobi"); }
      },
      // "Aku kembali": kursi yang dijalankan komputer karena diam (diamMaks) dipegang pemainnya lagi
      sini: function () {
        var a = aku(); if (mati || a < 0) return;
        if (!tuan) { tKirim = kini(); kirim({ t: "dup", p: p, n: langkah.length, f: fase === "lobi" ? 0 : 1, a: 1 }); return; }
        kursi[0].d = 0; if (malas === 0) malas = -1; if (fase === "main" && A.giliran(keadaan) === 0) aturBatas(0); ubah("hadir");
      },
      // Keluar: yang lain diberi tahu dulu (dua kali, kalau-kalau hilang di jalan), baru saluran ditutup
      keluar: function () {
        if (mati) return; var sal = s, k = kirim({ t: "pamit" }); mati = true; clearInterval(jam); if (sg) catatRuang(tuan);
        k.then(function (e) { if (!sal) return; setTimeout(function () { if (e) sal.kirim(e); }, 200); setTimeout(sal.tutup, 500); });
      },
      tutup: tutup, detak: detak
    };
  }

  var api = { kode: kode, rapikan: rapikan, bersihNama: bersihNama, segel: segel, terakhir: terakhir, ruang: ruang };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameRamai = api;
})(typeof window !== "undefined" ? window : globalThis);
