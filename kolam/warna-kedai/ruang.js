/* Main online Warna Kedai: ruang, kursi, ajakan, dan tanya-jawab dengan server (online.sql). Tidak tahu aturan kartu: keadaan meja diteruskan
   apa adanya ke kedai.js lewat o.meja(v). Server wasitnya; HP hanya menerima tangannya sendiri dan jumlah kartu lawan.
   Nama pemain datang dari member lain, jadi selalu dipasang lewat textContent.
   o: { judul, layar(html, kode), meja(v), putus(ya), lobi(), benda() = kartu di pintu masuk,
        mode() = mode terakhir yang dipilih, tombolMode(mode) = html dua tombol mode, ketMode(mode) = satu kalimat } */
(function (g) {
  "use strict";
  var R = g.GameRangka, ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", K_UNDANG = "wk-undangan";
  var REAKSI = ["Mantap!", "Aduh!", "Ayo jalan!", "Awas bel!"];
  var id = function (x) { return document.getElementById(x); };
  function rapikan(s) { return String(s || "").toUpperCase().split("").filter(function (c) { return ABJAD.indexOf(c) >= 0; }).join("").slice(0, 5); }

  function buat(o) {
    var V = null, noRuang = 0, modeRuang = "", jam = 0, jalan = false, batas = 0, ganti = 0, gagalKe = 0, kunciLayar = null;
    var klien = function () { return g.GameCap && g.GameCap.klien && g.GameCap.klien(); };
    // Promise data; gagal = Error dengan .jenis: "belum" (SQL belum dipasang), "tamu", "pesan" (kalimat dari server), "putus".
    function rpc(fn, a) {
      var sb = klien(), salah = function (jenis, teks) { var e = new Error(teks || jenis); e.jenis = jenis; return e; };
      if (!sb) return Promise.reject(salah("belum"));
      return Promise.resolve(sb.rpc(fn, a)).then(function (r) {
        if (!r.error) return r.data;
        var c = r.error.code, m = String(r.error.message || "");
        throw c === "PGRST202" || c === "42883" ? salah("belum") : c === "42501" || c === "PGRST301" || /^Masuk sebagai member/.test(m) ? salah("tamu") : c === "P0001" ? salah("pesan", m) : salah("putus");
      }, function () { throw salah("putus"); });
    }
    function masukAkun() { var sb = klien(); return sb ? sb.auth.getSession().then(function (r) { return !!(r.data && r.data.session); }, function () { return false; }) : Promise.resolve(false); }
    // Untuk lobi: { siap, tamu, belum, ruang, mode }. mode kosong = server belum mengenal Santai: ruangnya selalu Lengkap. Tamu tidak menghasilkan panggilan ke server.
    function cek() {
      return masukAkun().then(function (ya) { if (!ya) return { tamu: true, belum: !klien() }; return rpc("wk_me").then(function (d) { return { siap: true, ruang: d.ruang, mode: Array.isArray(d.mode) ? d.mode : [] }; }); })
        .catch(function (e) { return { belum: e.jenis === "belum", tamu: e.jenis === "tamu", putus: e.jenis === "putus", pesan: e.jenis === "pesan" ? e.message : "" }; });
    }

    /* ---------- tanya keadaan: jarang bila tidak mungkin ada yang berubah ---------- */
    function sisa() { return batas ? Math.max(0, batas - Date.now()) : 0; }
    function jeda() {
      if (gagalKe) return Math.min(12000, 2000 * gagalKe);
      if (document.hidden) return 15000;
      var lama = Date.now() - ganti, st = V.ruang.status;
      if (st === "lobi") return lama < 600000 ? 2500 : 8000;
      if (st === "selesai") return lama < 180000 ? 4000 : 15000;
      var m = V.meja, tunggu = sisa() + 120 + V.aku * 90, k = V.kursi.filter(function (x) { return x.kursi === m.giliran; })[0]; // selisih kecil per kursi: tidak semua HP mengetuk server bersamaan
      if (m.jendela) return Math.max(350, Math.min(1000, tunggu)); // semua sedang adu cepat memencet bel
      if (m.giliran === V.aku) return Math.min(4000, tunggu);
      if (k && (k.komputer || k.otomatis)) return Math.max(350, tunggu);
      return Math.max(350, Math.min(k && k.jumlah < 4 ? 1000 : lama < 10000 ? 1600 : 2600, tunggu));
    }
    function jadwal() { clearTimeout(jam); if (V) jam = setTimeout(tanya, jeda()); }
    function tanya() {
      var t = noRuang; if (!V || jalan) return; jalan = true;
      rpc("wk_keadaan", { p_ruang: V.ruang.id, p_versi: V.ruang.versi }).then(function (v) { if (t !== noRuang) return; pulih(); if (!v.sama) terima(v); }, function (e) {
        if (t !== noRuang) return;
        if (e.jenis === "putus") { if (++gagalKe === 2) o.putus(true); } else gagal(kalimat(e));
      }).then(function () { if (t === noRuang) { jalan = false; jadwal(); } });
    }
    function pulih() { if (gagalKe > 1) o.putus(false); gagalKe = 0; }
    function terima(v) {
      if (v.ruang.status === "batal") return gagal("Ruangnya sudah ditutup, atau kursimu sudah dilepas.");
      if (V && V.ruang.id === v.ruang.id && v.ruang.versi < V.ruang.versi) return; // jawaban lama yang datang terlambat
      if (!V || V.ruang.versi !== v.ruang.versi) ganti = Date.now();
      V = v; batas = v.meja && v.meja.sisa_ms != null ? Date.now() + v.meja.sisa_ms : 0;
      if (v.ruang.status === "lobi") segarLobi(); else o.meja(v);
    }
    // Panggilan yang mengubah sesuatu; jawabannya tampilan baru. Mengembalikan Promise tampilan.
    function ubah(fn, a) {
      var t = noRuang; clearTimeout(jam);
      return rpc(fn, a).then(function (v) { if (t !== noRuang) return null; pulih(); if (v && v.ruang) terima(v); jadwal(); return v; }, function (e) { if (t === noRuang) jadwal(); throw e; });
    }
    function kalimat(e) { return e.jenis === "pesan" ? e.message : e.jenis === "belum" ? "Main online belum dibuka. Sementara ini, main lawan komputer dulu, ya." : e.jenis === "tamu" ? "Masuk akun Kolam Koi dulu untuk main online." : "Sinyalnya terputus. Coba lagi."; }
    function tutup() { noRuang++; clearTimeout(jam); V = null; jalan = false; gagalKe = 0; batas = 0; if (kunciLayar) { kunciLayar.release().catch(function () {}); kunciLayar = null; } }
    function jagaLayar() {
      var t = noRuang; if (!navigator.wakeLock || document.hidden || !V || kunciLayar) return;
      navigator.wakeLock.request("screen").then(function (k) { if (t !== noRuang) return k.release(); kunciLayar = k; k.addEventListener("release", function () { if (kunciLayar === k) kunciLayar = null; }); }).catch(function () {});
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && V) { clearTimeout(jam); tanya(); jagaLayar(); } });
    g.addEventListener("online", function () { if (V) { clearTimeout(jam); tanya(); } });

    /* ---------- layar ---------- */
    function gagal(teks) {
      tutup();
      o.layar('<h2>Main online</h2><p id="wk-gagal" role="alert"></p><button type="button" class="btn gold" data-ruang="pilih">Buat ruang atau masuk kode lain</button><button type="button" class="btn ghost sm" data-aksi="lobi">Kembali</button>');
      id("wk-gagal").textContent = teks;
    }
    function layarTamu(kode) {
      if (kode) R.simpan(K_UNDANG, { kode: kode, t: Date.now() });
      o.layar(g.PintuKolam.isi({ judul: "Masuk Kolam dulu, yuk", teks: '<p id="wk-tamu"></p>', benda: o.benda(), lain: '<button type="button" class="btn ghost" data-aksi="lobi">Main lawan komputer saja</button>' }));
      id("wk-tamu").textContent = (kode ? "Temanmu mengajak main di ruang " + kode + ". " : "") + "Main online pakai akun Kolam Koi, supaya kursi dan namamu tidak tertukar. Daftarnya gratis." + (kode ? " Sesudah masuk, buka Warna Kedai lagi. Kodenya sudah kami simpan." : "");
    }
    function pilihRuang(kode, salah) {
      tutup();
      return cek().then(function (h) {
        if (h.belum) return gagal(kalimat({ jenis: "belum" }));
        if (h.tamu) return layarTamu(kode);
        if (h.pesan || h.putus) return gagal(h.pesan || kalimat({ jenis: "putus" }));
        modeRuang = h.mode.indexOf("santai") >= 0 ? o.mode() : "";
        o.layar('<h2>Main online</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Kursi yang kosong bisa diisi komputer.</p>' + (modeRuang ? o.tombolMode(modeRuang) : "") +
          '<div class="gm-pilih">' + [[2, "Buat ruang berdua", "Adu cepat, satu lawan satu."], [3, "Buat ruang bertiga", "Giliran memutar ke kanan."], [4, "Buat ruang berempat", "Paling ramai."]].map(function (x) { return '<button type="button" class="btn gold" data-ruang="buat" data-n="' + x[0] + '"><b>' + x[1] + "</b><span>" + x[2] + "</span></button>"; }).join("") + "</div>" +
          '<form class="wk-isian" id="wk-masuk" novalidate><label for="wk-kode">Kode dari teman</label><input id="wk-kode" name="kode" class="txt wk-kode" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="wk-kode-ket">' +
          '<button type="submit" class="btn">Masuk</button><p class="small" id="wk-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
        if (kode) id("wk-kode").value = kode;
        if (salah) ketSalah(salah);
      });
    }
    function ketSalah(teks) { var k = id("wk-kode-ket"); if (!k) return R.umumkan(teks); k.textContent = teks; k.classList.add("err"); R.Bunyi.salah(); }
    function buka(fn, a) { return ubah(fn, a).then(function () { R.hapus(K_UNDANG); jagaLayar(); }); }
    function masuk(kode) {
      tutup();
      return masukAkun().then(function (ya) {
        if (!ya) return pilihRuang(kode);
        o.layar(g.Gerak ? g.Gerak.pemuat("Mencari ruang temanmu…", true) : "<p>Mencari ruang temanmu…</p>");
        return buka("wk_ruang_masuk", { p_kode: kode }).catch(function (e) { return e.jenis === "pesan" ? pilihRuang(kode, e.message) : e.jenis === "tamu" ? layarTamu(kode) : gagal(kalimat(e)); });
      });
    }
    function tulis(x, teks) { var e = id(x); if (e && e.textContent !== teks) e.textContent = teks; }
    function segarLobi() {
      var n = V.ruang.orang, tuan = V.ruang.tuan, penuh = V.kursi.length === n, kom = V.kursi.filter(function (k) { return k.komputer; }).length, ul = id("wk-kursi"), host = V.kursi.filter(function (k) { return k.tuan; })[0], i;
      if (!ul) {
        o.layar('<h2 id="wk-ruang-judul"></h2><p id="wk-ruang-mode"></p><p class="wk-kode-besar" id="wk-kode-besar"></p>' +
          '<div class="gm-alat"><button type="button" class="btn sm" data-ruang="ajak">Ajak lewat WhatsApp</button><button type="button" class="btn ghost sm" data-ruang="salin">Salin kode</button></div>' +
          '<ul class="wk-kursi-ruang" id="wk-kursi" aria-label="Pemain di ruang ini"></ul>' +
          '<div id="wk-tuan" class="wk-tuan" hidden><div class="gm-alat"><button type="button" class="btn ghost sm" data-ruang="tambah">Tambah komputer</button><button type="button" class="btn ghost sm" data-ruang="lepas">Lepas komputer</button></div><button type="button" class="btn gold" data-ruang="mulai">Mulai</button></div>' +
          '<div id="wk-tunggu" hidden>' + (g.Gerak ? g.Gerak.pemuat("Menunggu tuan rumah menekan Mulai…", true) : "Menunggu tuan rumah menekan Mulai…") + "</div>" +
          '<p class="small" id="wk-ruang-status" role="status"></p><button type="button" class="btn ghost sm" data-ruang="keluar">Keluar dari ruang</button>', V.ruang.kode);
        ul = id("wk-kursi"); i = id("wk-kode-besar"); i.textContent = V.ruang.kode; i.setAttribute("aria-label", "Kode ruang " + V.ruang.kode.split("").join(" "));
      }
      if (ul.dataset.n && V.kursi.length > +ul.dataset.n) R.Bunyi.bagus();
      ul.dataset.n = V.kursi.length; ul.textContent = "";
      for (i = 0; i < n; i++) {
        var k = V.kursi.filter(function (x) { return x.kursi === i; })[0], li = R.el("li", k ? "" : "wk-kosong");
        li.append(R.el("b", "", k ? k.nama : "Kursi kosong"), R.el("span", "", !k ? "Menunggu teman" : k.komputer ? "Komputer" : k.aku ? (k.tuan ? "Kamu, tuan rumah" : "Kamu") : k.tuan ? "Tuan rumah" : "Member"));
        ul.append(li);
      }
      tulis("wk-ruang-judul", tuan ? "Ruang kamu" : "Ruang " + (host ? host.nama : "teman"));
      tulis("wk-ruang-mode", o.ketMode(V.ruang.mode));
      id("wk-tuan").hidden = !tuan; id("wk-tunggu").hidden = tuan;
      tombol("tambah").disabled = penuh; tombol("lepas").disabled = !kom; tombol("mulai").disabled = !penuh;
      tulis("wk-ruang-status", !tuan ? V.kursi.length + " dari " + n + " kursi terisi." : penuh ? "Semua kursi terisi. Tekan Mulai kalau sudah siap." : "Kirim kodenya, atau isi kursi kosong dengan komputer.");
    }
    function tombol(x) { return document.querySelector('[data-ruang="' + x + '"]'); }
    function ajak() {
      var u = location.origin + location.pathname + "?ruang=" + V.ruang.kode;
      g.open("https://wa.me/?text=" + encodeURIComponent("Ayo main Warna Kedai bareng aku. Kode ruangnya " + V.ruang.kode + ". " + u), "_blank", "noopener");
    }
    function salin(b) {
      var k = V.ruang.kode, jadi = function (ok) { b.textContent = ok ? "Tersalin" : "Ketik saja kodenya"; R.umumkan(ok ? "Kode tersalin." : "Belum bisa menyalin. Kodenya " + k); };
      try { navigator.clipboard.writeText(k).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
    }
    function keluar() { var r = V && V.ruang.id; tutup(); if (r) rpc("wk_ruang_keluar", { p_ruang: r }).catch(function () {}).then(o.lobi); else o.lobi(); }

    var sibuk = false;
    function laku(b, janji) { if (sibuk) return; sibuk = true; b.setAttribute("aria-busy", "true"); janji().catch(function (e) { var s = id("wk-ruang-status"); if (V && s) { s.textContent = kalimat(e); R.Bunyi.salah(); } else if (id("wk-kode-ket")) ketSalah(kalimat(e)); else R.umumkan(kalimat(e)); }).then(function () { sibuk = false; b.removeAttribute("aria-busy"); }); }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-ruang]"); if (!b || b.disabled) return;
      var a = b.dataset.ruang, r = V && { p_ruang: V.ruang.id };
      if (a === "pilih") laku(b, function () { return pilihRuang(); });
      else if (a === "kembali") masuk(rapikan(b.dataset.kode));
      else if (a === "buat") laku(b, function () { return buka("wk_ruang_buat", modeRuang ? { p_orang: +b.dataset.n, p_mode: modeRuang } : { p_orang: +b.dataset.n }); });
      else if (!V) return;
      else if (a === "ajak") ajak();
      else if (a === "salin") salin(b);
      else if (a === "tambah" || a === "lepas") laku(b, function () { return ubah("wk_ruang_komputer", { p_ruang: r.p_ruang, p_tambah: a === "tambah" }); });
      else if (a === "mulai") laku(b, function () { return ubah("wk_ruang_mulai", r); });
      else if (a === "keluar") {
        if (V.ruang.status !== "main") keluar();
        else R.tanya("Keluar dari permainan? Kartumu diteruskan komputer dan kamu tidak bisa masuk lagi sampai permainan ini selesai.", "Keluar", "Lanjut main").then(function (ya) { if (ya) keluar(); });
      }
    });
    document.addEventListener("input", function (e) { if (e.target.id === "wk-kode") e.target.value = rapikan(e.target.value); });
    document.addEventListener("submit", function (e) {
      if (e.target.id !== "wk-masuk") return; e.preventDefault();
      var k = rapikan(e.target.kode.value); if (k.length === 5) masuk(k); else { ketSalah("Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."); e.target.kode.focus(); }
    });

    return {
      REAKSI: REAKSI, pilihMode: function (m) { if (modeRuang) modeRuang = m; }, rapikan: rapikan, cek: cek, masuk: masuk, tutup: tutup, sisa: sisa, kalimat: kalimat,
      undangan: function () { var u = R.muat(K_UNDANG), k = u && typeof u.t === "number" && Date.now() - u.t < 7200000 ? rapikan(u.kode) : ""; return k.length === 5 ? k : ""; },
      umur: function () { return Date.now() - ganti; },
      // a = { jenis, kk, o } seperti di inti.js; o.sasaran sudah nomor kursi server
      main: function (putar, a) { var o = a.o || {}, x = { p_ruang: V.ruang.id, p_putar: putar, p_jenis: a.jenis }; if (a.kk) x.p_kartu = a.kk; if (o.sasaran != null) x.p_sasaran = o.sasaran; if (o.beri != null) x.p_beri = o.beri; if (o.rasa != null) x.p_rasa = o.rasa; return ubah("wk_main", x); },
      bel: function () { return ubah("wk_bel", { p_ruang: V.ruang.id }); },
      lagi: function () { return ubah("wk_lagi", { p_ruang: V.ruang.id }); },
      hadir: function () { return ubah("wk_hadir", { p_ruang: V.ruang.id }); },
      reaksi: function (n) { return rpc("wk_reaksi", { p_ruang: V.ruang.id, p_nomor: n }).then(function (ya) { if (ya && V) { clearTimeout(jam); tanya(); } return ya; }); }
    };
  }
  g.WarnaRuang = { buat: buat };
})(window);
