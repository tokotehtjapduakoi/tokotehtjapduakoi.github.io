/* Channel Koi (pendengar) — chip "sedang diputar" + ikut dengar.
   Pasang: <script src="assets/channel.js?v=1" data-tempat="beranda|kolam" defer></script>
   Nyala hanya bila KOI_CONFIG.channel.tampil === true (mesin channel_now sudah ada), atau
   pratinjau dengan data palsu: ?channel=palsu (daftar bawaan) / ?channel=palsu-siaran (pemilik menyiar).
   Aturan: bunyi TIDAK PERNAH menyala sendiri; judul/artis selalu textContent; berhenti cek saat tab tersembunyi.
   Kebutuhan data dari mesin: RANCANGAN/koi/channel-koi/KEBUTUHAN-CHIP.md */
(function () {
  "use strict";
  var skrip = document.currentScript;
  var tempat = (skrip && skrip.getAttribute("data-tempat")) || "beranda";
  var dasar = skrip ? skrip.src.replace(/assets\/channel\.js.*$/, "") : "";
  var C = (window.KOI_CONFIG && window.KOI_CONFIG.channel) || {};
  var q = new URLSearchParams(location.search).get("channel") || "";
  var palsu = /^palsu/.test(q);
  if (!palsu && C.tampil !== true) return;

  var conn = navigator.connection || {};
  var hemat = !!(conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || "") ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2) || (window.Gerak && Gerak.ringan && Gerak.ringan()));

  /* ---------- sumber data ---------- */
  function ambilPalsu() {
    var t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var siaran = q === "palsu-siaran";
    return Promise.resolve({
      mode: siaran ? "siaran" : "bawaan",
      track: { id: "palsu-1", title: "Teh Tarik Sore",
        artist: "Tjap Dua Koi", cover_url: null, duration_ms: null,
        url: dasar + "assets/musik-teh-tarik-sore.mp3", url_hemat: null },
      started_at: t0.toISOString(), offset_ms: 0, server_now: new Date().toISOString(),
      next_check_ms: 30000
    });
  }
  // Mesin asli (chat Lagu Acara, 23 Des): RPC publik channel_now + link file dari r2-sign mode "channel".
  // Dipanggil lewat fetch biasa supaya beranda tidak perlu memuat supabase-js.
  var K = window.KOLAM_CONFIG || {};
  var SB = C.supabaseUrl || K.supabaseUrl, KEY = C.supabaseKey || K.supabaseKey;
  var STATION = tempat === "kolam" ? (C.stationKolam || "koi") : (C.station || "koi");
  function sesi() { // uuid acak untuk hitungan pendengar; dikirim hanya saat audio benar-benar berbunyi
    if (!(mendengar && audio && !audio.paused)) return null;
    try { var v = sessionStorage.getItem("koi.channel.sesi"); if (!v) sessionStorage.setItem("koi.channel.sesi", v = crypto.randomUUID()); return v; } catch (e) { return null; }
  }
  function kirim(path, body) {
    return fetch(SB + path, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  function ambilAsli() {
    if (!SB || !KEY) return Promise.reject(new Error("tanpa supabase"));
    return kirim("/rest/v1/rpc/channel_now", { p_station: STATION, p_hemat: hemat, p_sesi: sesi() });
  }
  // Link file diminta hanya saat Dengar diketuk / lagu berganti / link hampir kedaluwarsa (hemat kuota Edge Function).
  function linkFile(t) {
    if (t.url) return Promise.resolve(t.url_hemat || t.url); // data palsu
    var key = t.r2_key_hemat || t.r2_key; // mutu hemat bawaan
    return kirim("/functions/v1/r2-sign", { mode: "channel", op: "putar", station: STATION, files: [key] })
      .then(function (j) { var u = j && j.urls && j.urls[key]; if (!u) throw new Error("tanpa link"); return u; });
  }
  var ambil = palsu ? ambilPalsu : ambilAsli;

  /* ---------- tampilan ---------- */
  var css = document.createElement("link");
  css.rel = "stylesheet"; css.href = dasar + "assets/channel.css?v=2";
  document.head.appendChild(css);

  var IKON_MAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>';
  var el = document.createElement("aside");
  el.className = "ch"; el.setAttribute("data-tempat", tempat); el.setAttribute("aria-label", "Channel musik Koi");
  el.hidden = true;
  el.innerHTML =
    '<div class="ch__baris">' +
      '<span class="ch__piring" aria-hidden="true"><img alt="" width="18" height="18" src="' + dasar + 'assets/logo.png"></span>' +
      '<div class="ch__teks"><span class="ch__label"><i class="ch__langsung" hidden></i><span class="ch__label-isi"></span></span>' +
      '<span class="ch__judul"></span></div>' +
      '<button type="button" class="ch__btn ch__btn--alus ch__btn--ikon ch__ikon-bisu" aria-pressed="false" aria-label="Bisukan channel Koi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z"/><path class="gel" d="M16.5 9a4 4 0 0 1 0 6"/></svg></button>' +
      '<button type="button" class="ch__btn ch__btn--alus ch__btn--ikon ch__ikon-stop" aria-label="Berhenti dengar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<button type="button" class="ch__btn ch__btn--dengar">' + IKON_MAIN + '<span>Dengar</span></button>' +
    '</div>' +
    '<p class="ch__status" aria-live="polite"></p>' +
    '<div class="ch__panel">' +
      '<p class="ch__sumber"></p>' +
      '<div class="ch__aksi">' +
        '<button type="button" class="ch__btn ch__btn--bisu" aria-pressed="false">Bisu</button>' +
        '<button type="button" class="ch__btn ch__btn--alus ch__btn--kecil">Kecilkan</button>' +
        '<button type="button" class="ch__btn ch__btn--alus ch__btn--stop">Berhenti</button>' +
      '</div>' +
    '</div>' +
    '<span class="sr" aria-live="polite"></span>';
  // Beranda: chip masuk ke alur halaman di bawah jam buka (sebelum papan kapur), bukan melayang.
  var mini = null;
  if (tempat === "beranda") {
    var papan = document.querySelector(".papan-kapur"), jam = document.querySelector(".jam-hidup") || document.querySelector(".jam-buka");
    var utama = document.querySelector(".links .lokasi-atas") || document.querySelector(".card--utama");   // 25 Des: di bawah tombol Menu & pesan supaya tombol itu utuh di layar pertama HP
    if (utama) utama.after(el); else if (papan) papan.before(el); else if (jam) jam.after(el); else document.body.appendChild(el);
    mini = document.createElement("button");
    mini.type = "button"; mini.className = "ch-mini"; mini.setAttribute("aria-pressed", "false"); mini.setAttribute("aria-label", "Bisukan channel Koi");
    mini.innerHTML = '<img alt="" width="24" height="24" src="' + dasar + 'assets/logo.png"><b aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 9.5h4l5-4v13l-5-4H4z"/><path class="gel" d="M16.5 9a4 4 0 0 1 0 6"/></svg></b>';
    document.body.appendChild(mini);
  } else document.body.appendChild(el);
  if (hemat) el.classList.add("is-ringan");

  var $ = function (s) { return el.querySelector(s); };
  var bDengar = $(".ch__btn--dengar"), bBisu = $(".ch__btn--bisu"), bKecil = $(".ch__btn--kecil"), bStop = $(".ch__btn--stop");
  var srLive = $(".sr");

  // Beranda: chip menggantikan tombol musik lama (lagunya masuk daftar bawaan channel), jadi tidak ada dua pemutar.
  // Disembunyikan hanya saat channel benar-benar punya lagu (lihat terima); kosong = tombol lama tetap tampil.
  var musikLama = document.getElementById("musik");

  // Kolam: chip kecil di kanan, tepat di atas tab bawah. Menepi saat menggulir ke bawah, kembali saat menggulir ke atas.
  if (tempat === "kolam") {
    var yLama = scrollY;
    addEventListener("scroll", function () {
      var y = scrollY; if (Math.abs(y - yLama) < 12) return;
      el.classList.toggle("is-tepi", y > yLama && y > 60 && !el.contains(document.activeElement)); yLama = y;
    }, { passive: true });
  }
  // Di Kolam chip hanya tampil setelah masuk (tab bawah kelihatan): layar daftar/masuk dibiarkan bersih.
  function bolehTampil() {
    if (tempat !== "kolam") return true;
    var nav = document.querySelector("nav.tabs");
    return !!(nav && nav.getClientRects().length && !nav.closest("[hidden]"));
  }
  function aturBawah() {
    if (data && data.track) el.hidden = !bolehTampil();
    var nav = document.querySelector("nav.tabs");
    var tinggi = nav && nav.getClientRects().length && getComputedStyle(nav).position === "fixed" ? nav.offsetHeight : 0;
    el.style.setProperty("--ch-bawah", tinggi + "px");
    var ruang = el.hidden ? 0 : el.offsetHeight + tinggi + 16;
    document.body.style.setProperty("--ch-ruang", ruang + "px");
    if (tempat === "kolam") document.documentElement.style.scrollPaddingBottom = ruang ? ruang + "px" : "";
  }

  var dipasang = 0, data = null, audio = null, skew = 0, gagal = 0, cekT = 0, mendengar = false;

  function isiTeks() {
    var t = (data && data.track) || {};
    var judul = String(t.title || "").slice(0, 120), artis = String(t.artist || "").slice(0, 60);
    var siaran = data && data.mode === "siaran";
    $(".ch__langsung").hidden = !siaran;
    $(".ch__label-isi").textContent = siaran ? "Langsung dari Koi" : "Sedang diputar di Koi";
    $(".ch__judul").textContent = judul;
    // Pemilik 23 Des: jangan tulis pemakaian data (MB/Wi-Fi) ke pelanggan; hemat data cukup di balik layar.
    var ket = siaran ? "sedang diputar di karavan" : "lagu pilihan Koi, diputar bergantian";
    $(".ch__sumber").textContent = artis ? artis + " · " + ket : ket.charAt(0).toUpperCase() + ket.slice(1);
    bDengar.setAttribute("aria-label", "Dengar " + (judul || "lagu Koi"));
    if (mendengar && "mediaSession" in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: judul, artist: artis || "Tjap Dua Koi",
        artwork: [{ src: t.cover_url || dasar + "assets/apple-touch-icon.png", sizes: "180x180" }] });
    }
  }

  function posisiDetik() {
    if (data.status === "paused") return Math.max(0, (data.position_ms || 0) / 1000);
    var lalu = Date.now() + skew - Date.parse(data.started_at);
    var s = ((data.offset_ms || 0) + lalu) / 1000;
    if (audio && isFinite(audio.duration) && audio.duration > 0) s = s % audio.duration; // bawaan berulang dari jam server
    return Math.max(0, s);
  }

  function samakan() {
    if (!audio || !data || audio.readyState < 1) return;
    var tuju = posisiDetik();
    if (Math.abs(audio.currentTime - tuju) > 1.5) audio.currentTime = tuju; // selisih kecil dibiarkan: lompatan kecil terdengar patah
  }

  function status(teks, tombolUlang) {
    var s = $(".ch__status");
    s.textContent = teks || "";
    if (tombolUlang) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "ch__btn ch__btn--alus"; b.textContent = "Coba lagi";
      b.addEventListener("click", function () { gagal = 0; status(""); mulai(); });
      s.appendChild(b);
    }
  }

  function terima(d) {
    if (!d || !d.track) { el.hidden = true; if (musikLama && !mendengar) musikLama.hidden = false; return; }
    if (musikLama) musikLama.hidden = true;
    var gantiLagu = !data || !data.track || data.track.id !== d.track.id;
    data = d; gagal = 0;
    skew = d.server_now_ms ? d.server_now_ms - Date.now() : d.server_now ? Date.parse(d.server_now) - Date.now() : 0;
    isiTeks();
    aturBawah();
    if (mendengar && !gantiLagu && Date.now() - dipasang > 50 * 60000) gantiLagu = true; // link file berlaku 1 jam: pasang link baru
    if (mendengar && gantiLagu) { srLive.textContent = "Lagu berganti: " + (d.track.title || ""); pasangSumber(); }
    else if (mendengar && audio) { // pemilik menjeda / melanjutkan siaran
      if (d.status === "paused" && !audio.paused) { audio.pause(); samakan(); }
      else if (d.status !== "paused" && audio.paused) audio.play().catch(function () {});
      samakan();
    }
  }

  function cek() {
    clearTimeout(cekT);
    if (document.hidden) return; // melihat tidak makan kuota: berhenti saat tab tersembunyi
    ambil().then(terima, function () {
      gagal++;
      if (mendengar && gagal >= 3) status("Sinyal lemah.", true);
    }).then(function () {
      cekT = setTimeout(cek, mendengar ? 15000 : Math.max(15000, (data && data.next_check_ms) || 30000));
    });
  }

  function pasangSumber() {
    var t = data.track;
    dipasang = Date.now(); // dicatat sebelum link datang, supaya cek berikutnya tidak memasang ulang
    linkFile(t).then(function (u) {
      if (!mendengar || !data.track || data.track.id !== t.id) return; // sudah berhenti / lagu sudah berganti lagi
      audio.src = u; // mutu hemat bawaan (pemilik 23 Des: hemat data di balik layar, tanpa ditulis ke pelanggan)
      dipasang = Date.now();
      if (data.status === "paused") { status(""); return; }
      var p = audio.play();
      if (p && p.catch) p.catch(function (e) { if (!e || e.name !== "AbortError") status("Belum bisa diputar.", true); });
    }, function () { status("Sinyal lemah.", true); });
  }

  function mulai() {
    if (!data) return;
    if (mendengar) { if (tempat !== "kolam") el.classList.add("is-buka"); aturBawah(); return; } // sudah mendengar: cukup buka panel
    if (!audio) {
      audio = new Audio();
      audio.preload = "none";
      audio.addEventListener("loadedmetadata", samakan);
      audio.addEventListener("playing", function () { el.classList.add("is-nyala"); status(""); });
      audio.addEventListener("waiting", function () { status("Menyamakan lagu…"); });
      audio.addEventListener("pause", function () { el.classList.remove("is-nyala"); });
      audio.addEventListener("ended", function () { if (data.mode === "bawaan") { audio.currentTime = 0; audio.play(); } cek(); });
      audio.addEventListener("error", function () { if (mendengar) status("Sinyal lemah.", true); });
      if (data.mode === "bawaan" && !data.track.duration_ms) audio.loop = true;
    }
    var sx = document.querySelector(".tombol-suasana[aria-pressed='true']"); if (sx) sx.click();
    mendengar = true;
    el.classList.add(tempat === "kolam" ? "is-dengar" : "is-buka");
    status("Menyamakan lagu…");
    isiTeks(); pasangSumber(); aturBawah(); cek();
  }

  function berhenti() {
    mendengar = false;
    if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
    el.classList.remove("is-buka", "is-nyala", "is-dengar");
    bDengar.querySelector("span").textContent = "Dengar";
    setBisu(false);
    status(""); isiTeks(); aturBawah(); bDengar.focus({ preventScroll: true });
  }

  bDengar.addEventListener("click", mulai);
  bStop.addEventListener("click", berhenti);
  function setBisu(b) {
    if (audio) audio.muted = b;
    bBisu.setAttribute("aria-pressed", b ? "true" : "false");
    bBisu.textContent = b ? "Bunyikan" : "Bisu";
    var ib = $(".ch__ikon-bisu"); ib.setAttribute("aria-pressed", b ? "true" : "false"); ib.setAttribute("aria-label", b ? "Bunyikan channel Koi" : "Bisukan channel Koi");
    if (mini) { mini.setAttribute("aria-pressed", b ? "true" : "false"); mini.setAttribute("aria-label", b ? "Bunyikan channel Koi" : "Bisukan channel Koi"); }
  }
  bBisu.addEventListener("click", function () { if (audio) setBisu(!audio.muted); });
  $(".ch__ikon-bisu").addEventListener("click", function () { if (audio) setBisu(!audio.muted); });
  $(".ch__ikon-stop").addEventListener("click", berhenti);
  if (mini) {
    mini.addEventListener("click", function () { if (audio) setBisu(!audio.muted); });
    var terlihat = true;
    var tampilMini = function () { mini.classList.toggle("is-tampil", mendengar && !terlihat); mini.classList.toggle("is-nyala", el.classList.contains("is-nyala")); };
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { terlihat = es[0].isIntersecting; tampilMini(); }).observe(el);
    new MutationObserver(tampilMini).observe(el, { attributes: true, attributeFilter: ["class"] });
  }
  // Suara "Suasana" di beranda dan channel tidak ditumpuk (sama seperti aturan tombol musik lama).
  document.addEventListener("click", function (e) {
    var sx = e.target.closest && e.target.closest(".tombol-suasana");
    if (sx && mendengar && sx.getAttribute("aria-pressed") !== "true") berhenti();
  }, true);
  var labelDengar = bDengar.querySelector("span");
  bKecil.addEventListener("click", function () { el.classList.remove("is-buka"); labelDengar.textContent = "Buka"; aturBawah(); bDengar.focus(); });
  el.querySelector(".ch__baris").addEventListener("click", function (e) {
    if (mendengar && !el.classList.contains("is-buka") && !e.target.closest("button")) { el.classList.add("is-buka"); aturBawah(); }
  });

  // Gim/kartu layar penuh di Kolam: chip disembunyikan (CSS) dan channel dikecilkan 50% (ducking).
  new MutationObserver(function () {
    aturBawah(); // tab bawah Kolam baru muncul setelah halaman digambar
    if (audio) audio.volume = document.querySelector(".reveal,.pentas-ur") ? 0.5 : 1;
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener("visibilitychange", function () { if (!document.hidden) cek(); else clearTimeout(cekT); });
  addEventListener("resize", aturBawah);
  cek();
})();
