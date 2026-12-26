/* Masuk/daftar pelanggan lewat Google (Tahap 40). Dimuat sebelum app.js.
   OpenID Connect langsung ke Google: yang kembali hanya id_token (bukti nama + email), bukan akses ke data Google pelanggan,
   dan tidak ada Client Secret. Supabase memeriksa tanda tangan, tujuan (Client ID), dan nonce. */
(function (g) {
  "use strict";
  var KUNCI = "kolam.google", KEMBALI = "kolam.kembali", UMUR = 10 * 60 * 1000;
  var RUTE = /^\/(kolam\/[a-z0-9-]+|booth\/bayar)\/(\?[A-Za-z0-9_=&.-]*)?$/;
  // Hanya halaman kita sendiri yang memang butuh masuk. Alamat luar, //situs, dan bentuk aneh ditolak.
  function jalurAman(p) { return typeof p === "string" && p.length < 300 && RUTE.test(p) ? p : ""; }
  // Browser di dalam aplikasi (Instagram, TikTok, Facebook, LINE, WebView Android): Google menolak masuk dari sana.
  function dalamAplikasi(ua) {
    return /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|trill|Line\/|MicroMessenger|Snapchat|Twitter|; wv\)/i.test(ua || "") ||
      (/iPhone|iPad|iPod/.test(ua || "") && !/Safari\//.test(ua || ""));
  }
  function acak() { var b = new Uint8Array(32); crypto.getRandomValues(b); return Array.from(b, function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }
  function sidik(t) { return crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)).then(function (b) { return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }); }
  function alamatKembali() { return location.origin + ((["/dompet/", "/kolam/admin/"].find(function (p) { return location.pathname.indexOf(p) === 0; }) || "/kolam/")); } // harus persis sama dengan yang didaftarkan di Google Cloud
  // mode: "masuk" | "sambung"
  function mulai(clientId, mode) {
    var s = { state: acak(), nonce: acak(), mode: mode, cari: location.search, t: Date.now() };
    return sidik(s.nonce).then(function (n) {
      sessionStorage.setItem(KUNCI, JSON.stringify(s));
      location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: clientId, redirect_uri: alamatKembali(), response_type: "id_token", scope: "openid email profile",
        state: s.state, nonce: n, prompt: "select_account", hl: "id"
      }));
    });
  }
  // Jawaban Google di #hash: dibaca sekali, langsung dibersihkan dari alamat. state wajib cocok dengan yang dibuat tab ini.
  function ambil() {
    var h = new URLSearchParams(location.hash.slice(1));
    if (!h.has("state") || !(h.has("id_token") || h.has("error"))) return null;
    var s = null;
    try { s = JSON.parse(sessionStorage.getItem(KUNCI) || "null"); sessionStorage.removeItem(KUNCI); } catch (e) { s = null; }
    var cocok = !!s && s.state === h.get("state") && Date.now() - s.t < UMUR;
    history.replaceState(null, "", location.pathname + (cocok ? s.cari || "" : ""));
    if (!cocok) return { galat: "Masuk dengan Google belum berhasil. Coba lagi, atau pakai kode email." };
    if (h.has("error")) return { mode: s.mode, galat: h.get("error") === "access_denied" ? "Masuk dengan Google dibatalkan. Coba lagi, atau pakai kode email." : "Google sedang tidak bisa dipakai. Pakai kode email dulu, ya." };
    return { mode: s.mode, token: h.get("id_token"), nonce: s.nonce };
  }
  // Halaman asal (game, booth): disimpan di tab ini sampai member berhasil masuk, dipakai sekali.
  function catatAsal() {
    try {
      var u = new URL(location.href), p = u.searchParams.get("kembali");
      if (p === null) return;
      if (jalurAman(p)) sessionStorage.setItem(KEMBALI, p); else sessionStorage.removeItem(KEMBALI);
      u.searchParams.delete("kembali"); history.replaceState(null, "", u.pathname + u.search + u.hash);
    } catch (e) {}
  }
  function asal() { try { var p = jalurAman(sessionStorage.getItem(KEMBALI)); sessionStorage.removeItem(KEMBALI); return p; } catch (e) { return ""; } }
  var LOGO = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  function tombol(id, teks) { return '<button type="button" class="btn-google" id="' + id + '">' + LOGO + "<span>" + teks + "</span></button>"; }
  g.MasukGoogle = { jalurAman: jalurAman, dalamAplikasi: dalamAplikasi, mulai: mulai, tombol: tombol, asal: asal, hasil: null };
  if (g.location) { g.MasukGoogle.hasil = ambil(); catatAsal(); }
})(typeof window === "undefined" ? globalThis : window);
