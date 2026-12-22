/* Gerak · kit animasi & umpan balik bersama (Toko Teh Tjap Dua Koi). Tanpa library.
   Pasang: <link rel="stylesheet" href=".../assets/gerak.css"> + <script src=".../assets/gerak.js"></script>
   (sebelum skrip aplikasi). Semua fungsi aman dipanggil dengan elemen null.
   Animasi tidak pernah menghalangi klik (pointer-events:none) dan tidak mengubah teks/alur aplikasi.

   Gerak.sibuk(btn, janji)   spinner + disabled selama janji berjalan; ketuk dobel diabaikan. Mengembalikan janji.
   Gerak.bungkus(btn, fn)    handler (event) => sibuk(btn, fn(event)); kiriman ulang saat sibuk diabaikan.
   Gerak.getar(jenis)        "ketuk" | "sukses" | "galat" | "hore" | angka/array (navigator.vibrate bila ada)
   Gerak.toast(teks, jenis)  toast bersama (untuk halaman yang belum punya toast)
   Gerak.centang()           animasi centang besar untuk momen sukses penting
   Gerak.stempel(teks)       stempel bulat merah (bawaan 茶) untuk sukses di layar pelanggan
   <html data-g-ketuk>       semua yang bisa diketuk memberi kilau emas di titik sentuh + getar ringan
   Gerak.goyang(el)          goyang ringan + garis merah untuk isian/kartu yang salah
   Gerak.layar(el)           fade+slide saat ganti layar/tab
   Gerak.pop(el) / bump(el)  sorotan kecil saat ditambah / angka berubah
   Gerak.hitung(el)          angka di teks el naik dari 0 (format Rupiah/“jt”/“rb” dipertahankan)
   Gerak.gembira(el, opsi)   konfeti kecil dari tengah el ({warna:[..], n, bintang})
   Gerak.skel(n)             HTML kerangka shimmer untuk daftar yang sedang dimuat
   Gerak.buka(el,{dari}) / tutup(el,{ke,hapus})  buka/tutup pegas, bisa disela; <details> otomatis halus
   Gerak.pemuat(teks,kecil)  HTML pemuat "Tehnya lagi ditarik" (role=status) pengganti spinner/teks "Memuat"
   Gerak.fetchBatas(ms)      fetch dengan batas waktu ("Sinyal lemah, coba lagi."); Gerak.pesanJaringan(e)
   Penanda "Offline" tampil otomatis saat HP tidak ada sinyal.
   .g-muncul (kelas HTML)    bagian halaman muncul halus saat digulir ke layar */
(function () {
  "use strict";
  if (window.Gerak) return;
  var doc = document;
  var mq = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  function kurangi() { return !!(mq && mq.matches); }

  /* MODE RINGAN otomatis (dipakai semua halaman): HP memori kecil, prosesor sedikit, hemat data, kurangi gerakan,
     atau fps 1,5 detik pertama < 40. Menambah class html.ringan dan event window "gerak-ringan".
     Gerak.ringan() -> true/false. Di mode ringan fitur tetap jalan; hanya efek/partikel yang dikurangi.
     shortcut: hardwareConcurrency < 4 (bukan <= 4) supaya iPhone/HP 4 inti yang kencang tidak ikut ringan; fps awal tetap menangkap HP yang benar-benar lambat. */
  var ringanAktif = false;
  function pasangRingan() {
    if (ringanAktif) return; ringanAktif = true;
    doc.documentElement.classList.add("ringan");
    try { window.dispatchEvent(new Event("gerak-ringan")); } catch (e) {}
  }
  (function () {
    var n = navigator, m = n.deviceMemory, c = n.hardwareConcurrency, sd = n.connection && n.connection.saveData;
    if (kurangi() || (m && m <= 3) || (c && c < 4) || sd) { pasangRingan(); return; }
    if (!window.requestAnimationFrame) return;
    var f = 0, t0 = 0;
    function ukur(t) { if (!t0) t0 = t; f++; if (t - t0 < 1500) requestAnimationFrame(ukur); else if (f / ((t - t0) / 1000) < 40) pasangRingan(); }
    requestAnimationFrame(ukur);
  })();
  function ringan() { return ringanAktif; }

  function ulangKelas(el, k) {
    if (!el || !el.classList) return;
    el.classList.remove(k); void el.offsetWidth; el.classList.add(k);
  }
  function lepasNanti(el, k, ms) {
    clearTimeout(el["_g_" + k]);
    el["_g_" + k] = setTimeout(function () { el.classList.remove(k); }, ms);
  }

  /* ---------- getar ---------- */
  var POLA = { ketuk: 10, sukses: [18, 60, 28], galat: [45, 40, 45], hore: [20, 50, 20, 50, 60] };
  var BUNYI_DARI = { ketuk: "klik", sukses: "ding", hore: "ding", galat: "galat" };
  function getar(j) {
    if (typeof j === "string" && BUNYI_DARI[j] && doc.documentElement.hasAttribute("data-g-bunyi")) bunyi(BUNYI_DARI[j]);
    try {
      if (!navigator.vibrate) { hapticIos(); return; }
      // Chrome menolak (dan mencatat peringatan) bila pengguna belum pernah mengetuk halaman.
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      navigator.vibrate(POLA[j] != null ? POLA[j] : (j || 10));
    } catch (e) {}
  }
  // iPhone tidak punya navigator.vibrate. Safari iOS 18+ memberi haptic saat <input switch> diketuk lewat label;
  // hanya jalan di dalam ketukan pengguna. HP lain: tidak terjadi apa-apa.
  var sakelar = null;
  function hapticIos() {
    if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))) return;
    if (!doc.body) return;
    if (!sakelar) {
      sakelar = doc.createElement("label");
      sakelar.setAttribute("aria-hidden", "true");
      sakelar.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden";
      sakelar.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      doc.body.appendChild(sakelar);
    }
    try { sakelar.click(); } catch (e) {}
  }

  /* ---------- bunyi: WebAudio halus (aktif bila <html data-g-bunyi>, atau dipanggil langsung) ----------
     Tidak berbunyi sebelum halaman disentuh (AudioContext dibuat saat ketukan pertama).
     Bisu diingat di HP ini (localStorage "koi.bunyi.bisu"); tombol [data-g-bisu] jadi sakelarnya. */
  var KUNCI_BISU = "koi.bunyi.bisu", ac = null;
  function bisu() { try { return localStorage.getItem(KUNCI_BISU) === "1"; } catch (e) { return false; } }
  function aturBisu(v) {
    try { localStorage.setItem(KUNCI_BISU, v ? "1" : "0"); } catch (e) {}
    doc.querySelectorAll("[data-g-bisu]").forEach(tampilBisu);
  }
  function tampilBisu(b) {
    var m = bisu();
    b.setAttribute("aria-pressed", String(!m));
    b.setAttribute("aria-label", m ? "Bunyi mati, ketuk untuk menyalakan" : "Bunyi nyala, ketuk untuk membisukan");
    b.title = m ? "Bunyi mati" : "Bunyi nyala";
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4 9h4l5-4v14l-5-4H4z"/>' + (m ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"/>') + "</svg>";
  }
  function buatAc() {
    if (ac) { if (ac.state === "suspended" && ac.resume) ac.resume(); return; }
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    try { ac = new A(); } catch (e) { ac = null; }
  }
  // nada: [frekuensi, mulai(detik), lama(detik), bentuk]
  var NADA = {
    klik: { v: 0.035, n: [[1900, 0, 0.03, "sine"]] },
    ting: { v: 0.07, n: [[1568, 0, 0.32, "sine"], [3136, 0, 0.18, "sine"]] },
    ding: { v: 0.07, n: [[1047, 0, 0.18, "sine"], [1568, 0.09, 0.4, "sine"]] },
    galat: { v: 0.06, n: [[233, 0, 0.11, "triangle"], [196, 0.13, 0.16, "triangle"]] }
  };
  function bunyi(jenis) {
    if (bisu() || !ac || ac.state !== "running") return;
    var s = NADA[jenis]; if (!s) return;
    try {
      var t0 = ac.currentTime;
      s.n.forEach(function (x) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = x[3]; o.frequency.value = x[0];
        g.gain.setValueAtTime(0.0001, t0 + x[1]);
        g.gain.exponentialRampToValueAtTime(s.v, t0 + x[1] + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + x[1] + x[2]);
        o.connect(g); g.connect(ac.destination);
        o.start(t0 + x[1]); o.stop(t0 + x[1] + x[2] + 0.02);
      });
    } catch (e) {}
  }
  function pasangBunyi() {
    if (!doc.documentElement.hasAttribute("data-g-bunyi")) return; // halaman lain (mis. kolam) tidak membuat AudioContext
    doc.addEventListener("pointerdown", buatAc, { passive: true, capture: true });
    doc.addEventListener("keydown", buatAc, { capture: true });
    // Delegasi: tombol [data-g-bisu] yang digambar ulang oleh aplikasi (mis. booth) tetap bekerja dan terisi ikonnya.
    doc.addEventListener("click", function (e) {
      var b = e.target && e.target.closest && e.target.closest("[data-g-bisu]");
      if (!b) return;
      var m = !bisu(); aturBisu(m);
      if (!m) { buatAc(); setTimeout(function () { bunyi("ting"); }, 30); }
    });
    var isi = function () { doc.querySelectorAll("[data-g-bisu]:not([data-g-isi])").forEach(function (b) { b.setAttribute("data-g-isi", ""); tampilBisu(b); }); };
    isi();
    if (window.MutationObserver) new MutationObserver(isi).observe(doc.body, { childList: true, subtree: true });
  }

  /* ---------- sibuk ---------- */
  // janji boleh berupa fungsi (dianjurkan): tombol ditandai sibuk DULU, baru fungsi dipanggil (sinkron, jadi
  // izin ketukan pengguna untuk getar/clipboard/pindah halaman tetap berlaku). Status disabled dikembalikan
  // ke keadaan sebelum ditekan.
  function sibuk(btn, janji) {
    var jalankan = function () {
      if (typeof janji !== "function") return Promise.resolve(janji);
      try { return Promise.resolve(janji()); } catch (e) { return Promise.reject(e); }
    };
    if (!btn || !btn.classList) return jalankan();
    if (btn._gJanji) return btn._gJanji;
    var tadi = !!btn.disabled;
    btn.classList.add("g-sibuk"); btn.setAttribute("aria-busy", "true");
    if ("disabled" in btn) btn.disabled = true;
    var p = jalankan();
    var selesai = function () {
      btn._gJanji = null;
      btn.classList.remove("g-sibuk"); btn.removeAttribute("aria-busy");
      if ("disabled" in btn && btn.isConnected) btn.disabled = tadi;
    };
    btn._gJanji = p.then(function (v) { selesai(); return v; }, function (e) { selesai(); throw e; });
    btn._gJanji.catch(function () {});
    return btn._gJanji;
  }
  function bungkus(btn, fn) {
    return function (e) {
      if (btn && btn._gJanji) { if (e && e.preventDefault) e.preventDefault(); return btn._gJanji; }
      var self = this;
      return sibuk(btn, function () { return fn.call(self, e); });
    };
  }

  /* ---------- toast ---------- */
  var RE_GALAT = /gagal|salah|tidak bisa|tidak ada (sinyal|internet)|putus|error|galat|terlalu|ditolak|belum benar|tidak cocok|tidak ditemukan|belum dikenali|sudah dipakai|tidak sama|kedaluwarsa|habis\b|tidak valid|bukan akun/i;
  var RE_SUKSES = /tersimpan|berhasil|dicatat|tercatat|terdaftar|ditukar|terpasang|disetujui|diterbitkan|selamat|terkirim|disalin|tersalin|diubah|dihapus|jadi milikmu|online lagi|diterima|terbuka|dinyalakan|dimatikan|diimpor|masuk ke /i;
  function jenisDari(t) { return RE_GALAT.test(t) ? "galat" : RE_SUKSES.test(t) ? "sukses" : "info"; }
  function rapikanToast(el, jenisPaksa) {
    if (!el || el.hidden) return;
    var t = el.textContent || "", j = jenisPaksa || el.getAttribute("data-g-paksa") || jenisDari(t);
    el.removeAttribute("data-g-paksa");
    el.setAttribute("data-jenis", j);
    el.classList.add("g-ulang"); void el.offsetWidth; el.classList.remove("g-ulang");
    if (j === "galat") getar("galat");
  }
  function amatiToast(el) {
    if (!el || el._gAmati || !window.MutationObserver) return;
    el._gAmati = true;
    var lalu = null;
    new MutationObserver(function () {
      if (el.hidden) { lalu = null; return; }
      var kini = el.textContent;
      if (kini === lalu) { el.removeAttribute("data-g-paksa"); return; }
      lalu = kini; rapikanToast(el);
    }).observe(el, { attributes: true, attributeFilter: ["hidden"], childList: true, characterData: true, subtree: true });
  }
  var tBersama = null, hBersama = 0;
  function toast(teks, jenis, ms) {
    var el = doc.querySelector(".toast") || tBersama;
    if (!el) {
      el = tBersama = doc.createElement("div");
      el.className = "g-toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.hidden = true;
      doc.body.appendChild(el);
    }
    if (jenis) el.setAttribute("data-g-paksa", jenis);
    el.textContent = teks; el.hidden = false;
    if (!el._gAmati) rapikanToast(el, jenis);
    clearTimeout(hBersama); hBersama = setTimeout(function () { if (el.textContent === teks) el.hidden = true; }, ms || 3000);
  }

  /* ---------- centang sukses ---------- */
  function centang() {
    if (!doc.body) return;
    var lama = doc.querySelector(".g-centang"); if (lama) lama.remove();
    var d = doc.createElement("div");
    d.className = "g-centang"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg>';
    doc.body.appendChild(d);
    getar("sukses");
    setTimeout(function () { d.remove(); }, 1250);
  }

  /* ---------- galat: goyang ---------- */
  function goyang(el) {
    if (!el || !el.classList) return;
    ulangKelas(el, "g-goyang"); lepasNanti(el, "g-goyang", 700);
    getar("galat");
  }

  /* ---------- transisi & sorotan ---------- */
  function layar(el) { if (el && !kurangi()) { ulangKelas(el, "g-layar"); lepasNanti(el, "g-layar", 400); } }
  function pop(el) { if (el && !kurangi()) { ulangKelas(el, "g-pop"); lepasNanti(el, "g-pop", 400); } }
  function bump(el) { if (el && !kurangi()) { ulangKelas(el, "g-bump"); lepasNanti(el, "g-bump", 350); } }

  /* ---------- hitung naik ---------- */
  var RE_ANGKA = /^([^\d-]*)(-?\d[\d.]*(?:,\d+)?)(.*)$/;
  function hitung(el, ms) {
    if (!el || kurangi() || el._gHitung) return;
    var asli = el.textContent, m = RE_ANGKA.exec(asli);
    if (!m) return;
    var desimal = (m[2].split(",")[1] || "").length;
    var target = Number(m[2].replace(/\./g, "").replace(",", "."));
    if (!isFinite(target) || Math.abs(target) < 2) return;
    var t0 = 0, dur = ms || 650;
    var fmt = function (v) {
      return m[1] + v.toLocaleString("id-ID", { minimumFractionDigits: desimal, maximumFractionDigits: desimal }) + m[3];
    };
    el._gHitung = true;
    var langkah = function (t) {
      if (!t0) t0 = t;
      // teks diganti aplikasi di tengah jalan: berhenti, biarkan teks baru.
      if (!el.isConnected || (el._gTulis != null && el.textContent !== el._gTulis)) { el._gHitung = false; return; }
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      if (k >= 1) { el.textContent = asli; el._gHitung = false; el._gTulis = null; return; }
      var v = target * e; v = desimal ? Number(v.toFixed(desimal)) : Math.round(v);
      el._gTulis = fmt(v); el.textContent = el._gTulis;
      requestAnimationFrame(langkah);
    };
    requestAnimationFrame(langkah);
  }
  function hitungSemua(akar, pemilih) {
    if (!akar || kurangi()) return;
    akar.querySelectorAll(pemilih).forEach(function (el) { hitung(el); });
  }

  /* ---------- gembira: konfeti / kilau ---------- */
  var WARNA = ["#C9A24B", "#7A1F2B", "#0E4D32", "#F6EFDF", "#D9822B"];
  function gembira(el, o) {
    if (kurangi() || !doc.body) return;
    o = o || {};
    var r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    var x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 120);
    var w = doc.createElement("div"); w.className = "g-konfeti"; w.setAttribute("aria-hidden", "true");
    w.style.left = x + "px"; w.style.top = y + "px";
    var warna = o.warna || WARNA, n = o.n || 18, html = "";
    if (ringanAktif) n = Math.ceil(n * 0.4);   // mode ringan: konfeti lebih sedikit
    for (var i = 0; i < n; i++) {
      var sud = (Math.PI * 2 * i) / n + Math.random() * 0.5, jar = 70 + Math.random() * (o.jarak || 90);
      var dx = Math.cos(sud) * jar, dy = Math.sin(sud) * jar * 0.8 - 30 + (o.bintang ? 0 : 40);
      html += '<i class="' + (o.bintang ? "g-bintang" : "") + '" style="background:' + warna[i % warna.length] + ";color:" + warna[i % warna.length] +
        ";--x:" + dx.toFixed(0) + "px;--y:" + dy.toFixed(0) + "px;--r:" + Math.round(Math.random() * 540 - 270) + "deg;--d:" + (Math.random() * 0.12).toFixed(2) + "s;--t:" + (0.7 + Math.random() * 0.5).toFixed(2) + 's"></i>';
    }
    w.innerHTML = html;
    (o.wadah || doc.body).appendChild(w);
    setTimeout(function () { w.remove(); }, 1500);
  }

  /* ---------- buka / tutup: gerak pegas yang bisa disela ---------- */
  // Hanya transform + opacity. Tutup di tengah buka (atau sebaliknya) mulai dari posisi saat itu, tidak melompat.
  // Elemen disembunyikan dengan [hidden] SETELAH animasi tutup selesai (tidak menganimasikan display).
  var PEGAS = (window.CSS && CSS.supports && CSS.supports("animation-timing-function", "linear(0, 1)"))
    ? "linear(0,.027,.097,.191,.299,.41,.518,.618,.707,.785,.849,.902,.944,.976,1,1.016,1.027,1.033,1.035,1.033,1.027,1.019,1.012,1.006,1.003,1)"
    : "cubic-bezier(.2,1.25,.3,1)";
  var AWAL = { bawah: "translateY(24px)", atas: "translateY(-12px)", tengah: "scale(.94)" };
  function gerakKe(el, keyframeAkhir, ms, easing) {
    var cs = getComputedStyle(el), dari = { opacity: cs.opacity, transform: cs.transform === "none" ? "none" : cs.transform };
    if (el._gAnim) el._gAnim.cancel();
    var a = el.animate([dari, keyframeAkhir], { duration: ms, easing: easing, fill: "forwards" });
    el._gAnim = a;
    return a.finished.then(function () { return a; }, function () { return null; });
  }
  function buka(el, o) {
    if (!el) return Promise.resolve();
    o = o || {}; var dari = AWAL[o.dari || "tengah"] || o.dari;
    var baru = el.hidden || !el._gBuka || el._gTutup;   // _gBuka: sudah pernah dibuka lewat Gerak.buka
    el._gBuka = true;
    el._gTutup = false; el.hidden = false;
    if (baru && !el._gAnim) { el.style.opacity = "0"; el.style.transform = dari; }
    var p = kurangi() ? gerakKe(el, { opacity: 1, transform: "none" }, 160, "ease-out") : gerakKe(el, { opacity: 1, transform: "none" }, o.ms || 560, PEGAS);
    el.style.opacity = ""; el.style.transform = "";
    return p.then(function (a) { if (a && el._gAnim === a) { a.cancel(); el._gAnim = null; } });
  }
  function tutup(el, o) {
    if (!el || el.hidden) return Promise.resolve();
    o = o || {}; var ke = AWAL[o.ke || o.dari || "tengah"] || o.ke;
    el._gTutup = true;
    var p = kurangi() ? gerakKe(el, { opacity: 0 }, 120, "ease-in") : gerakKe(el, { opacity: 0, transform: ke }, o.ms || 220, "cubic-bezier(.4,0,1,1)");
    return p.then(function (a) {
      if (!a || el._gAnim !== a || !el._gTutup) return;       // disela oleh buka(): biarkan terbuka
      if (o.hapus) el.remove(); else el.hidden = true;
      el._gBuka = false;
      a.cancel(); el._gAnim = null; el._gTutup = false;
    });
  }
  // Lipatan <details>: isi muncul halus saat dibuka, turun halus sebelum ditutup. data-g-diam = tanpa gerak.
  function pasangLipat() {
    doc.addEventListener("click", function (e) {
      var sm = e.target.closest && e.target.closest("summary"), d = sm && sm.parentElement;
      if (!d || d.tagName !== "DETAILS" || d.hasAttribute("data-g-diam") || sm !== d.querySelector("summary")) return;
      var isi = [].filter.call(d.children, function (c) { return c !== sm; });
      if (!d.open) {
        if (kurangi()) return;
        requestAnimationFrame(function () { isi.forEach(function (c, i) { c.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: i * 30, easing: PEGAS, fill: "backwards" }); }); });
        return;
      }
      e.preventDefault();
      if (d._gLipat) return;
      d._gLipat = true;
      var ms = kurangi() ? 0 : 160;
      Promise.all(isi.map(function (c) { return c.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: ms, easing: "ease-in" }).finished; }))
        .then(function () { d.open = false; d._gLipat = false; }, function () { d.open = false; d._gLipat = false; });
    }, true);
  }

  /* ---------- pemuat "Tehnya lagi ditarik" (ganti spinner) ---------- */
  // Gelas atas naik-turun (gaya tarik), aliran teh memanjang, busa di gelas bawah ikut naik. Diam bila "kurangi gerak".
  var GELAS_TEH = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    '<defs><clipPath id="g-pm-klip"><path d="M21 33h22l-2.6 19.4a2.5 2.5 0 0 1-2.5 2.1H26.1a2.5 2.5 0 0 1-2.5-2.1z"/></clipPath></defs>' +
    '<g clip-path="url(#g-pm-klip)"><rect x="18" y="40" width="28" height="18" fill="#D9822B"/>' +
    '<rect class="pm-busa" x="18" y="37" width="28" height="4" rx="2" fill="#F6EFDF" stroke="#C9A24B" stroke-width="1"/></g>' +
    '<rect class="pm-aliran" x="30.6" y="13" width="2.8" height="27" rx="1.4" fill="#D9822B"/>' +
    '<g class="pm-atas"><path d="M29 6l15-6 5 11.5a2.5 2.5 0 0 1-1.3 3.2l-6.6 2.8a2.5 2.5 0 0 1-3.2-1.3z" fill="#F6EFDF" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M29.6 6.5l2.6 6.4" stroke="#D9822B" stroke-width="2.4" stroke-linecap="round"/></g>' +
    '<path d="M21 33h22l-2.6 19.4a2.5 2.5 0 0 1-2.5 2.1H26.1a2.5 2.5 0 0 1-2.5-2.1z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M16 58h32" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".35"/></svg>';
  function pemuat(teks, kecil) {
    var p = doc.createElement("p"); p.textContent = teks || "Tehnya lagi ditarik…";
    return '<div class="g-pemuat' + (kecil ? " kecil" : "") + '" role="status" aria-live="polite">' + GELAS_TEH + p.outerHTML + "</div>";
  }

  /* ---------- kerangka shimmer ---------- */
  function skel(n, blok) {
    var s = '<div class="g-skel" aria-hidden="true">';
    for (var i = 0; i < (n || 3); i++) s += blok ? '<i class="g-blok"></i>' : "<i></i>";
    return s + "</div>";
  }

  /* ---------- muncul saat digulir (data-g-muncul / .g-muncul) ---------- */
  function pasangMuncul() {
    var els = doc.querySelectorAll(".g-muncul");
    if (!els.length || !("IntersectionObserver" in window) || kurangi()) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.remove("g-tunggu"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    els.forEach(function (e) {
      if (e.getBoundingClientRect().top < innerHeight * 0.92) return; // sudah terlihat: jangan disembunyikan
      e.classList.add("g-tunggu"); io.observe(e);
    });
  }

  /* ---------- jaringan: batas waktu + penanda offline ---------- */
  var PESAN_LEMAH = "Sinyal lemah, coba lagi.";
  // fetch dengan batas waktu. Kiriman berkas (Blob/FormData) diberi waktu lebih lama.
  // Dipakai untuk Supabase: createClient(url, key, {global: {fetch: Gerak.fetchBatas(20000)}}).
  function fetchBatas(ms) {
    var asli = window.fetch.bind(window);
    return function (url, opt) {
      opt = opt || {};
      if (typeof AbortController === "undefined") return asli(url, opt);
      var b = opt.body, batas = b && typeof b !== "string" ? Math.max(ms * 3, 60000) : ms;
      var ac = new AbortController(), habis = false;
      var t = setTimeout(function () { habis = true; ac.abort(); }, batas);
      if (opt.signal) { if (opt.signal.aborted) ac.abort(); else opt.signal.addEventListener("abort", function () { ac.abort(); }); }
      var o = {}; for (var k in opt) o[k] = opt[k]; o.signal = ac.signal;
      return asli(url, o).then(function (r) { clearTimeout(t); return r; }, function (e) {
        clearTimeout(t);
        if (habis) { var x = new Error(PESAN_LEMAH); x.name = "SinyalLemah"; throw x; }
        throw e;
      });
    };
  }
  // Pesan galat jaringan yang seragam (null bila bukan galat jaringan).
  function pesanJaringan(e) {
    var m = String((e && (e.message || e.error_description)) || e || "");
    if (/Sinyal lemah|SinyalLemah|AbortError|timed? ?out/i.test(m)) return PESAN_LEMAH;
    return null;
  }
  var tandaOffline = null;
  function cekOffline() {
    if (navigator.onLine !== false) { if (tandaOffline) tandaOffline.hidden = true; return; }
    if (!tandaOffline) {
      tandaOffline = doc.createElement("div");
      tandaOffline.className = "g-offline"; tandaOffline.setAttribute("role", "status");
      tandaOffline.textContent = "Offline · tidak ada sinyal";
      doc.body.appendChild(tandaOffline);
    }
    tandaOffline.hidden = false;
  }

  /* ---------- stempel 茶: momen sukses bergaya toko ---------- */
  function stempel(teks) {
    if (!doc.body) return;
    var lama = doc.querySelector(".g-stempel"); if (lama) lama.remove();
    var d = doc.createElement("div");
    d.className = "g-stempel"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = "<span>" + String(teks || "茶").replace(/[<>&]/g, "") + "</span>";
    doc.body.appendChild(d);
    getar("sukses");
    setTimeout(function () { d.remove(); }, 1300);
  }

  /* ---------- ketukan: kilau emas di titik sentuh + getar ringan (opt-in: <html data-g-ketuk>) ----------
     Kilau digambar sebagai elemen fixed di atas halaman (pointer-events:none), jadi tata letak tombol tidak berubah. */
  var PILIH_KETUK = "button,a[href],[role=button],[role=radio],[role=tab],label.cek,summary,.g-ketukan";
  function pasangKetuk() {
    if (!doc.documentElement.hasAttribute("data-g-ketuk")) return;
    // Tautan (a[href]) dapat kilau saat "click", bukan saat jari menyentuh: Safari iPhone bisa membatalkan
    // pindah halaman bila ada isi baru yang muncul di layar selama sentuhan (laporan pemilik 24 Des).
    var kilau = function (e, tautan) {
      var t = e.target && e.target.closest && e.target.closest(PILIH_KETUK);
      if (!t || t.disabled || t.getAttribute("aria-disabled") === "true") return;
      if ((t.tagName === "A") !== tautan) return;
      if (!tautan) getar("ketuk"); // tautan: tanpa getar iPhone (trik sakelar menambah & mengklik label saat menyentuh)
      if (kurangi() || !e.clientX && !e.clientY) return;
      var k = doc.createElement("i");
      k.className = "g-kilau"; k.setAttribute("aria-hidden", "true");
      k.style.left = e.clientX + "px"; k.style.top = e.clientY + "px";
      doc.body.appendChild(k);
      setTimeout(function () { k.remove(); }, 420);
    };
    doc.addEventListener("pointerdown", function (e) { kilau(e, false); }, { passive: true, capture: true });
    doc.addEventListener("click", function (e) { kilau(e, true); }, { passive: true, capture: true });
  }

  // HTML statis <div data-g-pemuat="Teks…"></div> (tampil sebelum aplikasi jalan) diganti pemuat bergambar.
  function isiPemuat() {
    doc.querySelectorAll("[data-g-pemuat]").forEach(function (e) { e.outerHTML = pemuat(e.getAttribute("data-g-pemuat")); });
  }
  isiPemuat();
  function mulai() {
    isiPemuat();
    pasangLipat();
    pasangKetuk();
    pasangBunyi();
    doc.querySelectorAll(".toast").forEach(amatiToast);
    pasangMuncul();
    cekOffline();
    window.addEventListener("offline", cekOffline);
    window.addEventListener("online", cekOffline);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", mulai); else mulai();

  window.Gerak = {
    kurangi: kurangi, ringan: ringan, getar: getar, sibuk: sibuk, bungkus: bungkus, toast: toast, centang: centang, stempel: stempel, goyang: goyang,
    layar: layar, masuk: layar, pop: pop, bump: bump, hitung: hitung, hitungSemua: hitungSemua, gembira: gembira, skel: skel, pemuat: pemuat, buka: buka, tutup: tutup, jenisToast: jenisDari,
    bunyi: bunyi, bisu: bisu, aturBisu: aturBisu,
    fetchBatas: fetchBatas, pesanJaringan: pesanJaringan, PESAN_LEMAH: PESAN_LEMAH
  };
})();
