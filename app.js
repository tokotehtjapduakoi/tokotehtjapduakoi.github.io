/* Mengisi link, teks, GoFood/GrabFood, dan cabang dari config.js.
   Tidak perlu diubah — semua pengaturan ada di config.js. */
(function () {
  "use strict";
  var C = window.KOI_CONFIG;
  if (!C) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function bersihNomor(n) { return String(n || "").replace(/\D/g, ""); }
  function wa(pesan) {
    var url = "https://wa.me/" + bersihNomor(C.whatsapp && C.whatsapp.nomor);
    return pesan ? url + "?text=" + encodeURIComponent(pesan) : url;
  }
  function amanUrl(u) { return /^https:\/\//i.test(String(u || "").trim()) ? String(u).trim() : ""; }

  var W = C.whatsapp || {};
  var links = {
    temanTarik: C.temanTarik || "kolam/",
    event: wa(W.pesanEvent),
    waUmum: wa(W.pesanUmum),
    instagram: amanUrl(C.instagram && C.instagram.link),
    tiktok: amanUrl(C.tiktok && C.tiktok.link)
  };
  var teks = {
    igUser: C.instagram && C.instagram.username ? "@" + C.instagram.username : "",
    ttUser: C.tiktok && C.tiktok.username ? "@" + C.tiktok.username : "",
    waTampil: W.tampil || "",
    jamBuka: C.jamBuka ? "Buka " + C.jamBuka : "",
    makanan: C.makanan || ""
  };

  document.querySelectorAll("[data-link]").forEach(function (el) {
    var u = links[el.getAttribute("data-link")];
    if (u) el.setAttribute("href", u);
  });
  document.querySelectorAll("[data-teks]").forEach(function (el) {
    var t = teks[el.getAttribute("data-teks")];
    if (t) el.textContent = t;
  });

  /* ---------- Tombol Lokasi: link Maps cabang yang buka ---------- */
  var lm = document.getElementById("l-maps");
  var cabBuka = (C.cabang || []).filter(function (c) { return c && String(c.status || "").toLowerCase() !== "segera" && amanUrl(c.maps); })[0];
  if (cabBuka) [lm, document.getElementById("l-maps-atas")].forEach(function (x) { if (x) x.setAttribute("href", amanUrl(cabBuka.maps)); });

  /* ---------- Tombol utama: goyang halus saat diketuk ---------- */
  var nav = document.getElementById("tautan");
  if (nav) nav.addEventListener("click", function (e) { // click, bukan pointerdown (lihat beranda-kaya.js: Safari iPhone)
    var a = e.target.closest && e.target.closest(".card");
    if (!a || a.classList.contains("is-buka")) return;
    a.classList.remove("goyang"); void a.offsetWidth; a.classList.add("goyang");
  });

  /* ---------- Kartu ke halaman kita: tanda "sedang dibuka", ketukan ulang diabaikan ----------
     Di sinyal lemah beranda masih tampil beberapa detik sebelum halaman baru muncul; tanpa tanda ini
     pelanggan mengetuk berkali-kali (cap 茶 menumpuk). Laporan pemilik 24 Des. */
  if (nav) {
    var kembalikan = function (a) {
      a.classList.remove("is-buka"); a.removeAttribute("aria-busy");
      var sub = a.querySelector(".card__sub"); if (sub && a._subLama != null) sub.textContent = a._subLama;
    };
    nav.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a.card");
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.origin !== location.origin) return;
      if (a.classList.contains("is-buka")) { e.preventDefault(); return; }
      a.classList.add("is-buka"); a.setAttribute("aria-busy", "true");
      var sub = a.querySelector(".card__sub");
      if (sub) { a._subLama = sub.textContent; sub.textContent = "Sedang dibuka…"; }
      setTimeout(function () { kembalikan(a); }, 12000); // gagal pindah (mis. sinyal putus): boleh diketuk lagi
    });
    // kembali dengan tombol Back (bfcache): kartu normal lagi
    window.addEventListener("pageshow", function () { [].forEach.call(nav.querySelectorAll("a.card.is-buka"), kembalikan); });
  }

  /* ---------- Jam buka & foto cup ---------- */
  var jb = document.getElementById("jam-buka");
  if (jb && !C.jamBuka) jb.hidden = true;
  var fh = document.getElementById("foto-hero"), fsrc = String(C.fotoHero || "").trim();
  if (fh && fsrc && (/^https:\/\//i.test(fsrc) || /^[\w./-]+$/.test(fsrc))) {
    var fi = fh.querySelector("img");
    fi.src = fsrc; fi.alt = C.fotoHeroAlt || "Minuman Toko Teh Tjap Dua Koi";
    fi.onload = function () { fh.hidden = false; };
  }

  /* ---------- GoFood & GrabFood ---------- */
  var ikonTas = '<svg viewBox="0 0 24 24"><path d="M5 9h14l-1.2 11H6.2z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/></svg>';
  var panah = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var antar = document.getElementById("antar");
  var P = C.pesanAntar || {};
  if (antar) {
    // Hanya tombol yang sudah punya link; tanpa link sama sekali, bagian ini disembunyikan.
    var adaLink = [["GoFood", P.gofood], ["GrabFood", P.grabfood]].filter(function (x) { return amanUrl(x[1]); });
    antar.hidden = !adaLink.length;
    antar.innerHTML = adaLink.map(function (x) {
      var nama = x[0], url = amanUrl(x[1]);
      var ikon = '<span class="card__ikon" aria-hidden="true">' + ikonTas + "</span>";
      if (url) {
        return '<a class="card card--antar" style="background:#fff" href="' + esc(url) + '" target="_blank" rel="noopener">' +
          ikon + '<span class="card__teks"><span class="card__judul">' + nama + '</span><span class="card__sub">Pesan antar</span></span>' +
          '<span class="card__panah" aria-hidden="true">' + panah + "</span></a>";
      }
      return '<div class="card card--antar is-segera" aria-disabled="true">' + ikon +
        '<span class="card__teks"><span class="card__judul">' + nama + '</span><span class="label label--abu">SEGERA</span></span>' +
        '<span class="sr-only"> belum tersedia</span></div>';
    }).join("");
  }

  /* ---------- Cabang ---------- */
  var ikonPin = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  var ikonJam = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  var ikonPeta = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/></svg>';
  var daftar = document.getElementById("daftar-cabang");
  var cabang = Array.isArray(C.cabang) ? C.cabang : [];
  if (daftar && cabang.length) {
    daftar.innerHTML = cabang.map(function (c) {
      var segera = String(c.status || "").toLowerCase() === "segera";
      var lokasi = [c.alamat, c.kota].filter(Boolean).join(", ");
      var maps = amanUrl(c.maps);
      return '<li class="cabang__item">' +
        '<div class="cabang__atas"><h3>' + esc(c.nama) + '</h3><span class="status ' + (segera ? "status--segera\">Segera hadir" : "status--buka\">Buka") + "</span></div>" +
        (lokasi ? '<p class="cabang__baris">' + ikonPin + "<span>" + esc(lokasi) + "</span></p>" : "") +
        (c.jam ? '<p class="cabang__baris">' + ikonJam + "<span>" + esc(c.jam) + "</span></p>" : "") +
        (maps ? '<a class="cabang__maps" href="' + esc(maps) + '" target="_blank" rel="noopener">' + ikonPeta + "Buka di Google Maps</a>" : "") +
        "</li>";
    }).join("");
  }

  /* ---------- Banyak cabang (C1): daftar cabang aktif dari database ----------
     Selama cabang aktif hanya satu, tidak ada yang berubah (isi config.js tetap tampil).
     Dua cabang atau lebih: daftar diganti isi pos_cabang_publik(), pil lokasi atas menunjuk ke daftar ini.
     Data config.js dengan "kode" yang sama melengkapi alamat/jam/peta. Pratinjau: ?cabang=palsu (data contoh, tanpa database). */
  function jamDb(c) {
    var j = function (n) { return (n < 10 ? "0" : "") + n + ".00"; };
    return c.jam_buka != null && c.jam_tutup != null ? j(c.jam_buka) + "–" + j(c.jam_tutup === 0 ? 24 : c.jam_tutup) : "";
  }
  function pakaiCabangDb(list) {
    if (!Array.isArray(list) || list.length < 2 || !daftar) return;
    daftar.innerHTML = list.map(function (d) {
      var k = cabang.filter(function (c) { return c && c.kode && c.kode === d.kode; })[0] || {};
      var nama = d.nama_cetak || d.nama || k.nama || "";
      var lokasi = d.alamat || [k.alamat, k.kota].filter(Boolean).join(", ");
      var jam = jamDb(d) || k.jam || "";
      var maps = amanUrl(k.maps) || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([nama, d.alamat, "Samarinda"].filter(Boolean).join(" "));
      return '<li class="cabang__item">' +
        '<div class="cabang__atas"><h3>' + esc(nama) + '</h3><span class="status ' + (d.libur ? "status--segera\">Libur hari ini" : "status--buka\">Buka") + "</span></div>" +
        (lokasi ? '<p class="cabang__baris">' + ikonPin + "<span>" + esc(lokasi) + "</span></p>" : "") +
        (jam ? '<p class="cabang__baris">' + ikonJam + "<span>" + esc(jam) + "</span></p>" : "") +
        '<a class="cabang__maps" href="' + esc(maps) + '" target="_blank" rel="noopener">' + ikonPeta + "Buka di Google Maps</a></li>";
    }).join("");
    var atas = document.getElementById("l-maps-atas");
    if (atas) {
      atas.setAttribute("href", "#cabang"); atas.removeAttribute("target"); atas.removeAttribute("rel");
      var sp = atas.querySelector("span"), b = atas.querySelector("b");
      if (sp) sp.textContent = list.length + " lokasi caravan";
      if (b) b.textContent = "Lihat lokasi";
    }
  }
  var CH = C.channel || {};
  if (/[?&]cabang=palsu\b/.test(location.search)) {
    pakaiCabangDb([
      { id: 1, kode: "K", nama: "Caravan", nama_cetak: "Caravan Mahakam Lampion Garden", alamat: null, jam_buka: null, jam_tutup: null, libur: false },
      { id: 2, kode: "K2", nama: "Contoh cabang 2", nama_cetak: "Contoh cabang 2 (data palsu)", alamat: "Alamat contoh, bukan alamat asli", jam_buka: 15, jam_tutup: 23, libur: false }
    ]);
  } else if (window.fetch && CH.supabaseUrl && CH.supabaseKey) {
    fetch(CH.supabaseUrl + "/rest/v1/rpc/pos_cabang_publik", {
      method: "POST", headers: { apikey: CH.supabaseKey, "Content-Type": "application/json" }, body: "{}"
    }).then(function (r) { return r.ok ? r.json() : null; }).then(pakaiCabangDb, function () {});
  }

  /* ---------- Tahun di footer ---------- */
  var th = document.getElementById("tahun");
  if (th) th.textContent = new Date().getFullYear();

  /* ---------- Data terstruktur untuk Google ---------- */
  var ld = {
    "@context": "https://schema.org",
    "@type": "CafeOrCoffeeShop",
    name: "Toko Teh Tjap Dua Koi",
    slogan: "Sepasang koi, segelas teh.",
    url: "https://koi.dkandco.id/",
    logo: "https://koi.dkandco.id/assets/logo.png",
    image: "https://koi.dkandco.id/assets/og-image.jpg",
    servesCuisine: ["Teh tarik", "Milk tea", "Teh susu", "Kopi tarik", "Chinese meat bread"],
    telephone: "+" + bersihNomor(W.nomor),
    sameAs: [links.instagram, links.tiktok].filter(Boolean),
    address: cabang.filter(function (c) { return String(c.status).toLowerCase() !== "segera"; }).map(function (c) {
      return { "@type": "PostalAddress", streetAddress: c.nama + (c.alamat ? ", " + c.alamat : ""), addressLocality: c.kota, addressCountry: "ID" };
    })
  };
  var s = document.createElement("script");
  s.type = "application/ld+json";
  s.textContent = JSON.stringify(ld);
  // index.html sudah membawa data toko statis; jangan gandakan.
  if (!document.querySelector('script[type="application/ld+json"]')) document.head.appendChild(s);
})();

/* Parallax pelan di hero: hanya mengubah satu variabel CSS (transform), berhenti setelah hero lewat. */
(function () {
  var lapis = document.querySelector(".hero__lapis");
  if (!lapis || !window.requestAnimationFrame) return;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var tunggu = false;
  function atur() {
    tunggu = false;
    var y = window.scrollY || 0, h = lapis.offsetHeight || 300;
    if (y > h * 1.5) y = h * 1.5;
    lapis.style.setProperty("--parallax", Math.round(y * 0.35) + "px");
  }
  addEventListener("scroll", function () { if (!tunggu) { tunggu = true; requestAnimationFrame(atur); } }, { passive: true });
  atur();
})();
// Hiasan hero (lampion, orang lewat) berhenti saat hero tidak terlihat: HP murah tidak tersendat (audit 8 Des: 9 fps -> lancar).
(function(){var h=document.querySelector(".hero");if(!h||!("IntersectionObserver" in window))return;
  new IntersectionObserver(function(e){h.classList.toggle("diam",!e[0].isIntersecting);document.body.classList.toggle("lewat-hero",!e[0].isIntersecting)}).observe(h)})();

/* Pita nama menu: jeda selama jari menahan pita. */
(function () {
  var pita = document.querySelector(".pita");
  if (!pita) return;
  pita.addEventListener("pointerdown", function () { pita.classList.add("jeda"); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (e) {
    pita.addEventListener(e, function () { pita.classList.remove("jeda"); });
  });
})();
