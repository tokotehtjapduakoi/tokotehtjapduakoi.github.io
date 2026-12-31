/* Masuk/daftar pelanggan lewat Google (Tahap 40). Dimuat sebelum app.js.
   OpenID Connect langsung ke Google: yang kembali hanya id_token (bukti nama + email), bukan akses ke data Google pelanggan,
   dan tidak ada Client Secret. Supabase memeriksa tanda tangan, tujuan (Client ID), dan nonce. */
(function (g) {
  "use strict";
  var KUNCI = "kolam.google", KEMBALI = "kolam.kembali", UMUR = 10 * 60 * 1000, TITIP = 2 * 60 * 1000;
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
  // Layar masuk karyawan dan booth: Google mengembalikan ke /kolam/ (alamat yang terdaftar), lalu bukti masuknya diteruskan
  // ke halaman asal di tab yang sama. Hanya alamat di daftar ini, jadi tidak bisa dibelokkan ke tempat lain.
  var BALIK = ["/kasir/", "/booth/", "/booth/meja/", "/booth/pemilik/"], DIPAKAI = "google.dipakai";
  function sini() { return location.pathname.replace(/index\.html$/, ""); }
  // mode: "masuk" | "sambung"; bawa: isian yang diperlukan sesudah kembali (tersimpan di tab ini saja)
  function mulai(clientId, mode, bawa) {
    var s = { state: acak(), nonce: acak(), mode: mode, cari: location.search, balik: BALIK.indexOf(sini()) >= 0 ? sini() : "", bawa: bawa || null, t: Date.now() };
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
    var s = null;
    try { s = JSON.parse(sessionStorage.getItem(KUNCI) || "null"); } catch (e) { s = null; }
    if (s && s.titip && s.balik === sini()) { // tiba di halaman asal: bukti dititipkan di tab ini, bukan di alamat; sekali pakai
      try { sessionStorage.removeItem(KUNCI); } catch (e) {}
      return hasil(s, Date.now() - s.titip.t < TITIP ? s.titip : {});
    }
    if (!h.has("state") || !(h.has("id_token") || h.has("error"))) return null;
    var cocok = !!s && s.state === h.get("state") && Date.now() - s.t < UMUR;
    if (cocok && s.balik !== sini() && BALIK.indexOf(s.balik) >= 0) {
      s.titip = { token: h.get("id_token"), error: h.get("error"), t: Date.now() };
      history.replaceState(null, "", location.pathname);
      sessionStorage.setItem(KUNCI, JSON.stringify(s)); location.replace(s.balik + (s.cari || "")); return null;
    }
    try { sessionStorage.removeItem(KUNCI); } catch (e) {}
    history.replaceState(null, "", location.pathname + (cocok ? s.cari || "" : ""));
    if (!cocok) return { galat: "Masuk dengan Google belum berhasil. Coba lagi, atau pakai kode email." };
    return hasil(s, { token: h.get("id_token"), error: h.get("error") });
  }
  function hasil(s, j) {
    if (j.error || !j.token) return { mode: s.mode, bawa: s.bawa || null, galat: j.error === "access_denied" ? "Masuk dengan Google dibatalkan. Coba lagi, atau pakai kode email." : "Google sedang tidak bisa dipakai. Pakai kode email dulu, ya." };
    return { mode: s.mode, bawa: s.bawa || null, token: j.token, nonce: s.nonce };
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
  // Sakelar pemilik di Admin, Isi Website (isi/google-kerja.sql). Hanya menyembunyikan tombol; siapa yang boleh masuk tetap urusan database.
  // Belum pernah terbaca = tombol tampil. Dibaca sekali tiap layar kerja dibuka; tanpa sinyal, keadaan terakhir di alat ini yang dipakai.
  function dimatikan() { try { return JSON.parse(localStorage.getItem("koi-isi")).masuk.google === false; } catch (e) { return false; } }
  function periksa() {
    var K = g.KASIR_CONFIG || g.BOOTH_CONFIG; if (BALIK.indexOf(sini()) < 0 || !K) return;
    fetch(K.supabaseUrl + "/rest/v1/rpc/isi_baca", { method: "POST", headers: { apikey: K.supabaseKey, "content-type": "application/json" }, body: '{"p_situs":"koi"}' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (x) {
        if (!x || !x.isi || typeof x.isi !== "object") return;
        localStorage.setItem("koi-isi", JSON.stringify(x.isi)); var b = document.getElementById("google");
        if (dimatikan() && b && !b.disabled) b.parentNode.querySelectorAll("#google,.google-catatan,.atau").forEach(function (e) { e.remove(); });
      }).catch(function () {});
  }
  /* Dipakai Kasir, iPad booth, meja cetak, dan Booth pemilik. Google hanya membuktikan siapa orangnya; hak karyawan, kode undangan,
     izin HP, dan persetujuan pemilik tetap diputuskan database. */
  function blok(clientId, teks, catatan) {
    if (!clientId || dimatikan()) return "";
    if (dalamAplikasi(navigator.userAgent) && !navigator.standalone) return '<p class="small muted">Untuk masuk dengan Google, buka menu \u22ef lalu pilih <b>Buka di browser</b>.</p>';
    return (catatan ? '<p class="google-catatan">' + catatan + "</p>" : "") + tombol("google", teks || "Lanjutkan dengan Google") + '<p class="atau" aria-hidden="true"><span>atau</span></p>';
  }
  // Alat dipakai bersama: akun Google yang tertinggal di browser bisa dipakai orang berikutnya.
  function lepas() { var a = false; try { a = localStorage.getItem(DIPAKAI) === "1"; } catch (e) {} return a ? '<a class="lepas-google" id="lepas-google" href="https://accounts.google.com/Logout" target="_blank" rel="noopener">HP atau iPad bersama? Keluarkan akun Google</a>' : ""; }
  // isian(): data yang dibawa, atau null bila belum lengkap. gagal(pesan): tampilkan di layar itu.
  function ikat(clientId, isian, gagal) {
    var b = document.getElementById("google");
    if (b) b.onclick = function () {
      var x = isian ? isian() : {}; if (!x) return;
      try { localStorage.setItem(DIPAKAI, "1"); } catch (e) {} // sebelum pergi: akunnya bisa tertinggal walau masuknya batal atau sinyal putus
      b.disabled = true; b.lastChild.textContent = "Membuka Google...";
      mulai(clientId, "masuk", x).catch(function () { gagal("Google belum bisa dibuka. Coba lagi, atau pakai kata sandi."); });
    };
  }
  // Sesudah kembali: tukar bukti Google jadi sesi. Dipakai sekali; galat dilempar dengan kalimat untuk layar masuk.
  function masukkan(sb) {
    var h = g.MasukGoogle.hasil; g.MasukGoogle.hasil = null;
    if (!h || !h.token) return Promise.reject(new Error("Masuk dengan Google belum berhasil. Coba lagi, atau pakai kata sandi."));
    return sb.auth.signInWithIdToken({ provider: "google", token: h.token, nonce: h.nonce }).then(function (r) {
      if (r.error) throw r.error;
      return r.data.user;
    });
  }
  // iPad booth dan meja cetak dipakai bersama: akun pemilik dan akun bukan karyawan langsung dikeluarkan lagi. Gagal memeriksa = keluar juga.
  function masukkanBersama(sb) {
    return masukkan(sb).then(function (u) {
      return sb.rpc("booth_me").then(function (r) {
        if (r.error) throw r.error;
        if (r.data === "pemilik") throw new Error("Akun pemilik tidak dipakai di alat bersama. Pakai HP sendiri, lalu keluarkan akun Google dari alat ini.");
        if (!r.data) throw new Error("Akun ini bukan akun kru. Minta pemilik menambahkannya di Kasir → Atur → Karyawan.");
        return u;
      }).catch(function (e) { return sb.auth.signOut({ scope: "local" }).catch(function () {}).then(function () { throw e; }); });
    });
  }
  // Sebelum kode undangan dipakai: akun ini hanya boleh punya satu Google, yaitu email akunnya sendiri. Kalau pernah punya sandi,
  // sandinya diganti acak dan sesi lain ditutup.
  function amankan(sb) {
    return sb.auth.getUser().then(function (r) { if (r.error) throw r.error; return r.data.user; }).then(function (u) {
      var id = u.identities || [], G = id.filter(function (i) { return i.provider === "google"; });
      if (!u.email || G.length !== 1 || String((G[0].identity_data || {}).email || "").toLowerCase() !== u.email.toLowerCase()) throw new Error("Akun ini perlu diperiksa pemilik.");
      if (id.length === 1) return;
      return sb.auth.updateUser({ password: acak() }).then(function (r) { if (r.error) throw r.error; return sb.auth.signOut({ scope: "others" }); }).then(function (r) { if (r && r.error) throw r.error; });
    });
  }
  g.MasukGoogle = { masukkanBersama: masukkanBersama, amankan: amankan, blok: blok, lepas: lepas, ikat: ikat, masukkan: masukkan, jalurAman: jalurAman, dalamAplikasi: dalamAplikasi, mulai: mulai, tombol: tombol, asal: asal, hasil: null };
  if (g.location) { g.MasukGoogle.hasil = ambil(); catatAsal(); periksa(); }
})(typeof window === "undefined" ? globalThis : window);
