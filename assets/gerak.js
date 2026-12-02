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
   Gerak.fetchBatas(ms)      fetch dengan batas waktu ("Sinyal lemah, coba lagi."); Gerak.pesanJaringan(e)
   Penanda "Offline" tampil otomatis saat HP tidak ada sinyal.
   .g-muncul (kelas HTML)    bagian halaman muncul halus saat digulir ke layar */
(function () {
  "use strict";
  if (window.Gerak) return;
  var doc = document;
  var mq = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  function kurangi() { return !!(mq && mq.matches); }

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
  function getar(j) {
    try {
      if (!navigator.vibrate) return;
      // Chrome menolak (dan mencatat peringatan) bila pengguna belum pernah mengetuk halaman.
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      navigator.vibrate(POLA[j] != null ? POLA[j] : (j || 10));
    } catch (e) {}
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
    doc.addEventListener("pointerdown", function (e) {
      var t = e.target && e.target.closest && e.target.closest(PILIH_KETUK);
      if (!t || t.disabled || t.getAttribute("aria-disabled") === "true") return;
      getar("ketuk");
      if (kurangi()) return;
      var k = doc.createElement("i");
      k.className = "g-kilau"; k.setAttribute("aria-hidden", "true");
      k.style.left = e.clientX + "px"; k.style.top = e.clientY + "px";
      doc.body.appendChild(k);
      setTimeout(function () { k.remove(); }, 420);
    }, { passive: true, capture: true });
  }

  function mulai() {
    pasangKetuk();
    doc.querySelectorAll(".toast").forEach(amatiToast);
    pasangMuncul();
    cekOffline();
    window.addEventListener("offline", cekOffline);
    window.addEventListener("online", cekOffline);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", mulai); else mulai();

  window.Gerak = {
    kurangi: kurangi, getar: getar, sibuk: sibuk, bungkus: bungkus, toast: toast, centang: centang, stempel: stempel, goyang: goyang,
    layar: layar, masuk: layar, pop: pop, bump: bump, hitung: hitung, hitungSemua: hitungSemua, gembira: gembira, skel: skel, jenisToast: jenisDari,
    fetchBatas: fetchBatas, pesanJaringan: pesanJaringan, PESAN_LEMAH: PESAN_LEMAH
  };
})();
