/* Main jarak jauh untuk game dua pemain Kolam Koi: dua HP saling kirim langkah lewat saluran siaran (Supabase Realtime broadcast).
   TIDAK ada tabel, TIDAK ada data tersimpan di database; posisi permainan tetap di HP masing-masing (daftar langkah).
   Tanpa wasit di tengah: tiap HP wajib memeriksa langkah lawan dengan aturan game (inti.js) sebelum menerimanya.
   Isi pesan hanya data (kode, angka, daftar langkah); jangan pernah dipasang sebagai HTML.
   shortcut: tanpa wasit dan tanpa simpanan di server, cukup untuk main santai tanpa hadiah; pindah ke tabel + RPC kalau nanti ada hadiah/peringkat. */
(function (g) {
  "use strict";
  var ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 tanda, tanpa I dan O supaya tidak tertukar 1 dan 0
  function kode(n) {
    var a = new Uint8Array(n || 5); g.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ABJAD[x % 32]; }).join("");
  }
  function rapikan(s) {
    return String(s || "").toUpperCase().split("").filter(function (c) { return ABJAD.indexOf(c) >= 0; }).join("").slice(0, 5);
  }

  // Saluran: Supabase Realtime kalau ada; BroadcastChannel hanya di komputer pengembang (uji dua tab). Tidak ada = null.
  function sambung(nama, terima, keadaan) {
    var C = g.KOLAM_CONFIG || {};
    if (g.supabase && C.supabaseUrl && C.supabaseKey) {
      var sb = g.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      var ch = sb.channel(nama, { config: { broadcast: { self: false } } });
      ch.on("broadcast", { event: "g" }, function (e) { terima(e.payload); }).subscribe(function (s) { keadaan(s === "SUBSCRIBED"); });
      return { kirim: function (m) { ch.send({ type: "broadcast", event: "g", payload: m }); }, tutup: function () { sb.removeChannel(ch); } };
    }
    var lokal = g.location && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(g.location.hostname);
    if (lokal && g.BroadcastChannel) {
      var bc = new g.BroadcastChannel(nama);
      bc.onmessage = function (e) { terima(e.data); };
      setTimeout(function () { keadaan(true); }, 0);
      return { kirim: function (m) { bc.postMessage(m); }, tutup: function () { bc.close(); } };
    }
    return null;
  }

  // tanda pengenal HP ini di satu ruang: disimpan supaya muat ulang halaman tidak dianggap orang ketiga
  function idTetap(kunci) {
    try { var v = g.localStorage.getItem(kunci); if (!v) { v = kode(10); g.localStorage.setItem(kunci, v); } return v; } catch (e) { return kode(10); }
  }

  /* Ruang dua pemain.
     o = { game, kode, tuan (true = pembuat ruang, jalan pertama),
           ambil() -> daftar langkah sekarang,
           terima(daftar) -> true kalau daftar itu sah dan dipakai (game memeriksa sendiri dengan inti.js),
           jalan(langkah) -> true kalau langkah lawan sah dan sudah dijalankan,
           status(s) : "tersambung" | "putus" | "lawan-ada" | "lawan-lemah" (12 detik tanpa kabar) | "lawan-pergi" (45 detik) |
                       "lawan-keluar" (lawan menekan Keluar) | "penuh" | "tidak-bisa",
           id (opsional, tetap per HP per ruang supaya muat ulang halaman tidak dianggap orang ketiga),
           titip() (opsional) -> data kecil yang ikut di tiap pesan (dipakai jam.js), titipan(j, sesudah) menerimanya: sekali sebelum pesan diproses, sekali sesudahnya,
           sambung (opsional, untuk uji) }
     Mengembalikan { kirimJalan(langkah), tutup() } atau null kalau saluran tidak tersedia. */
  function ruang(o) {
    var id = o.id || idTetap("kk_daring_" + o.game + "_" + o.kode), lawan = null, mati = false, terakhir = 0, detak = null, lemah = false;
    function kirim(m) { if (!mati && s) { m.id = id; if (o.titip) m.j = o.titip(); s.kirim(m); } }
    function sinkron() { kirim({ t: "sinkron", l: o.ambil(), tuan: !!o.tuan }); }
    var s = (o.sambung || sambung)("game-" + o.game + "-" + o.kode, function (m) {
      if (mati || !m || typeof m !== "object" || typeof m.id !== "string" || m.id === id) return;
      if (m.t === "penuh") { if (m.ke === id) { mati = true; o.status("penuh"); } return; }
      if (lawan && m.id !== lawan) { if (m.t === "halo" && o.tuan) kirim({ t: "penuh", ke: m.id }); return; }
      if (!lawan) lawan = m.id;
      if (o.titipan) o.titipan(m.j, false);
      if (!terakhir || lemah) o.status("lawan-ada");
      terakhir = Date.now(); lemah = false;
      if (m.t === "pamit") { terakhir = 0; o.status("lawan-keluar"); return; }
      if (m.t === "halo") sinkron();
      else if (m.t === "sinkron") { if (Array.isArray(m.l) && m.l.length > o.ambil().length && !o.terima(m.l)) sinkron(); }
      else if (m.t === "jalan") {
        var n = o.ambil().length;
        if (m.n === n) { if (!o.jalan(m.l)) sinkron(); }
        else if (m.n > n) kirim({ t: "halo" }); // ada langkah yang terlewat: minta daftar lengkap
      }
      else if (m.t === "dup" && m.n < o.ambil().length) sinkron(); // langkah terakhirku tidak sampai: susulkan
      if (o.titipan) o.titipan(m.j, true);
    }, function (ok) {
      if (mati) return;
      o.status(ok ? "tersambung" : "putus");
      if (ok) kirim({ t: "halo" });
    });
    if (!s) { o.status("tidak-bisa"); return null; }
    // detak 4 detik: tanda masih di ruang. 12 detik tanpa kabar = sinyal lawan lemah (tunggu); 45 detik = lawan dianggap pergi.
    // Permainan tidak dihapus: lawan yang masuk lagi dengan kode yang sama langsung melanjutkan.
    detak = setInterval(function () {
      kirim({ t: "dup", n: o.ambil().length });
      var diam = terakhir ? Date.now() - terakhir : 0;
      if (diam > (o.batasPergi || 45000)) { terakhir = 0; lemah = false; o.status("lawan-pergi"); }
      else if (diam > (o.batasLemah || 12000) && !lemah) { lemah = true; o.status("lawan-lemah"); }
    }, o.detak || 4000);
    if (detak.unref) detak.unref();
    return {
      kirimJalan: function (l) { kirim({ t: "jalan", n: o.ambil().length - 1, l: l }); },
      kabar: function () { kirim({ t: "dup", n: o.ambil().length }); }, // detak tambahan: titipan sampai tanpa menunggu 4 detik
      pamit: function () { kirim({ t: "pamit" }); },
      tutup: function () { mati = true; clearInterval(detak); s.tutup(); }
    };
  }

  var api = { kode: kode, rapikan: rapikan, ruang: ruang };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameDaring = api;
})(typeof window !== "undefined" ? window : globalThis);
