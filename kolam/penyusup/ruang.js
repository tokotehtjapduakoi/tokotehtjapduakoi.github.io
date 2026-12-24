/* Penyusup di Kedai online: ruang, kursi, ajakan, dan tanya-jawab dengan server (online.sql). Pola sama dengan ../jendral/ruang.js.
   Tidak tahu aturan main: keadaan diteruskan apa adanya lewat o.main(v). HP hanya menerima perannya sendiri.
   Nama pemain datang dari member lain, jadi selalu dipasang lewat textContent.
   o: { layar(html, kode), main(v), putus(ya), lobi() } */
(function (g) {
  "use strict";
  var R = g.GameRangka, ATURAN = g.PenyusupInti.ATURAN, ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", K_UNDANG = "py-undangan";
  // Jeda tanya per fase (ms). Sama untuk semua peran dan tidak berubah sesudah mengetuk, supaya lalu lintasnya tidak bercerita.
  var JEDA = { peran: 4000, malam: 4000, pagi: 4000, debat: 4000, pilih: 3000, putusan: 4000 };
  var id = function (x) { return document.getElementById(x); };
  function rapikan(s) { return String(s || "").toUpperCase().split("").filter(function (c) { return ABJAD.indexOf(c) >= 0; }).join("").slice(0, 5); }

  function buat(o) {
    var V = null, noRuang = 0, jam = 0, jalan = false, batas = 0, ganti = 0, gagalKe = 0, kunciLayar = null, sibuk = false;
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
    // Untuk lobi: { siap, tamu, belum, ruang }. Tamu tidak menghasilkan panggilan ke server.
    function cek() {
      return masukAkun().then(function (ya) { if (!ya) return { tamu: true, belum: !klien() }; return rpc("py_me").then(function (d) { return { siap: true, ruang: d.ruang }; }); })
        .catch(function (e) { return { belum: e.jenis === "belum", tamu: e.jenis === "tamu", putus: e.jenis === "putus", pesan: e.jenis === "pesan" ? e.message : "" }; });
    }

    /* ---------- tanya keadaan ---------- */
    function sisa() { return batas ? Math.max(0, batas - Date.now()) : 0; }
    function jeda() {
      if (gagalKe) return Math.min(12000, 2000 * gagalKe);
      if (document.hidden) return 15000;
      var lama = Date.now() - ganti, st = V.ruang.status;
      if (st === "lobi") return lama < 600000 ? 2500 : 8000;
      if (st === "selesai") return lama < 180000 ? 4000 : 15000;
      return Math.max(350, Math.min(JEDA[V.main.fase] || 4000, sisa() + 150 + V.aku * 90)); // selisih kecil per kursi: tidak semua HP mengetuk server bersamaan
    }
    function jadwal() { clearTimeout(jam); if (V) jam = setTimeout(tanya, jeda()); }
    function tanya() {
      var t = noRuang; if (!V || jalan) return; jalan = true;
      rpc("py_keadaan", { p_ruang: V.ruang.id, p_versi: V.ruang.versi }).then(function (v) { if (t !== noRuang) return; pulih(); if (!v.sama) terima(v); }, function (e) {
        if (t !== noRuang) return;
        if (e.jenis === "putus") { if (++gagalKe === 2) o.putus(true); } else gagal(kalimat(e));
      }).then(function () { if (t === noRuang) { jalan = false; jadwal(); } });
    }
    function pulih() { if (gagalKe > 1) o.putus(false); gagalKe = 0; }
    function terima(v) {
      if (v.ruang.status === "batal") return gagal("Ruangnya sudah ditutup, atau kursimu sudah dilepas tuan rumah.");
      if (V && V.ruang.id === v.ruang.id && v.ruang.versi < V.ruang.versi) return; // jawaban lama yang datang terlambat
      if (!V || V.ruang.versi !== v.ruang.versi) ganti = Date.now();
      V = v; batas = v.main && v.main.sisa_ms != null ? Date.now() + v.main.sisa_ms : 0;
      if (v.ruang.status === "lobi") segarLobi(); else o.main(v);
    }
    // Panggilan yang mengubah sesuatu; jawabannya tampilan baru. Mengembalikan Promise tampilan.
    function ubah(fn, a) {
      var t = noRuang; clearTimeout(jam);
      return rpc(fn, a).then(function (v) { if (t !== noRuang) return null; pulih(); if (v && v.ruang) terima(v); jadwal(); return v; }, function (e) { if (t === noRuang) jadwal(); throw e; });
    }
    function kalimat(e) { return e.jenis === "pesan" ? e.message : e.jenis === "belum" ? "Main bareng belum dibuka. Sementara ini, coba latihan dulu, ya." : e.jenis === "tamu" ? "Masuk akun Kolam Koi dulu untuk main bareng." : "Sinyalnya terputus. Coba lagi."; }
    function tutup() { noRuang++; clearTimeout(jam); V = null; jalan = false; gagalKe = 0; batas = 0; if (kunciLayar) { kunciLayar.release().catch(function () {}); kunciLayar = null; } }
    function jagaLayar() {
      var t = noRuang; if (!navigator.wakeLock || document.hidden || !V || kunciLayar) return;
      navigator.wakeLock.request("screen").then(function (k) { if (t !== noRuang) return k.release(); kunciLayar = k; k.addEventListener("release", function () { if (kunciLayar === k) kunciLayar = null; }); }).catch(function () {});
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && V) { clearTimeout(jam); tanya(); jagaLayar(); } });
    g.addEventListener("online", function () { if (V) { clearTimeout(jam); tanya(); } });

    /* ---------- layar ruang ---------- */
    function gagal(teks) {
      tutup();
      o.layar('<h2>Main bareng</h2><p id="py-gagal" role="alert"></p><button type="button" class="btn gold" data-ruang="pilih">Buat ruang atau masuk kode lain</button><button type="button" class="btn ghost sm" data-aksi="lobi">Kembali</button>');
      id("py-gagal").textContent = teks;
    }
    function layarTamu(kode) {
      if (kode) R.simpan(K_UNDANG, { kode: kode, t: Date.now() });
      var benda = [0, 1, 2, 3, 4].map(function (k, i) { var c = o.cangkir(k); c.style.cssText = "--i:" + i + ";--r:" + (i - 2) * 4 + "deg;--y:" + (i % 2 ? -9 : 0) + "px"; return c.outerHTML; }).join("");
      o.layar(g.PintuKolam.isi({ judul: "Masuk Kolam dulu, yuk", teks: '<p id="py-tamu"></p>', benda: benda, lain: '<button type="button" class="btn ghost" data-aksi="latihan">Latihan lawan komputer saja</button>' }));
      id("py-tamu").textContent = (kode ? "Temanmu mengajak main di ruang " + kode + ". " : "") + "Main bareng pakai akun Kolam Koi, supaya kursi dan namamu tidak tertukar. Daftarnya gratis." + (kode ? " Sesudah masuk, buka game ini lagi. Kodenya sudah kami simpan." : "");
    }
    function pilihRuang(kode, salah) {
      tutup();
      return cek().then(function (h) {
        if (h.belum) return gagal(kalimat({ jenis: "belum" }));
        if (h.tamu) return layarTamu(kode);
        if (h.pesan || h.putus) return gagal(h.pesan || kalimat({ jenis: "putus" }));
        o.layar('<h2>Main bareng</h2><p>Satu orang membuat ruang, yang lain masuk pakai kodenya. Butuh 5 sampai 15 orang, dan paling seru kalau duduk semeja.</p>' +
          '<button type="button" class="btn gold" data-ruang="buat">Buat ruang</button>' +
          '<form class="py-isian" id="py-masuk" novalidate><label for="py-kode">Kode dari teman</label><input id="py-kode" name="kode" class="txt py-kode" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="py-kode-ket">' +
          '<button type="submit" class="btn">Masuk</button><p class="small" id="py-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
        if (kode) id("py-kode").value = kode;
        if (salah) ketSalah(salah);
      });
    }
    function ketSalah(teks) { var k = id("py-kode-ket"); if (!k) return R.umumkan(teks); k.textContent = teks; k.classList.add("err"); R.Bunyi.salah(); }
    function buka(fn, a) { return ubah(fn, a).then(function () { R.hapus(K_UNDANG); jagaLayar(); }); }
    function masuk(kode) {
      tutup();
      return masukAkun().then(function (ya) {
        if (!ya) return pilihRuang(kode);
        o.layar(g.Gerak ? g.Gerak.pemuat("Mencari ruang temanmu…", true) : "<p>Mencari ruang temanmu…</p>");
        return buka("py_ruang_masuk", { p_kode: kode }).catch(function (e) { return e.jenis === "pesan" ? pilihRuang(kode, e.message) : e.jenis === "tamu" ? layarTamu(kode) : gagal(kalimat(e)); });
      });
    }
    function tulis(x, teks) { var e = id(x); if (e && e.textContent !== teks) e.textContent = teks; }
    function segarLobi() {
      var tuan = V.ruang.tuan, n = V.kursi.length, ul = id("py-kursi"), host = V.kursi.filter(function (k) { return k.tuan; })[0], per = id("py-peran");
      if (!ul) {
        o.layar('<h2 id="py-ruang-judul"></h2><p class="py-kode-besar" id="py-kode-besar"></p>' +
          '<div class="gm-alat"><button type="button" class="btn sm" data-ruang="ajak">Ajak lewat WhatsApp</button><button type="button" class="btn ghost sm" data-ruang="salin">Salin kode</button></div>' +
          '<p class="py-aturan" id="py-ruang-status" role="status"></p><ul class="py-daftar" id="py-kursi" aria-label="Pemain di ruang ini"></ul><div id="py-peran"></div>' +
          '<button type="button" class="btn gold" data-ruang="mulai" hidden>Mulai</button>' +
          '<div id="py-tunggu" hidden>' + (g.Gerak ? g.Gerak.pemuat("Menunggu tuan rumah menekan Mulai…", true) : "Menunggu tuan rumah menekan Mulai…") + "</div>" +
          '<div class="gm-alat"><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button><button type="button" class="btn ghost sm" data-ruang="keluar">Keluar dari ruang</button></div>', V.ruang.kode);
        ul = id("py-kursi"); per = id("py-peran"); var e = id("py-kode-besar"); e.textContent = V.ruang.kode; e.setAttribute("aria-label", "Kode ruang " + V.ruang.kode.split("").join(" "));
      }
      if (ul.dataset.n && n > +ul.dataset.n) R.Bunyi.bagus();
      ul.dataset.n = n; ul.textContent = "";
      V.kursi.forEach(function (k) {
        var li = R.el("li"), t; li.append(o.cangkir(k.kursi), R.el("b", "", k.nama), R.el("span", "", k.aku ? (k.tuan ? "Kamu, tuan rumah" : "Kamu") : k.tuan ? "Tuan rumah" : k.ada ? "Siap" : "Terputus"));
        if (tuan && !k.aku) { t = R.el("button", "btn ghost sm", "Lepas"); t.type = "button"; t.dataset.ruang = "lepas"; t.dataset.k = k.kursi; t.setAttribute("aria-label", "Lepas kursi " + k.nama); li.append(t); }
        ul.append(li);
      });
      tulis("py-ruang-judul", tuan ? "Ruang kamu" : "Ruang " + (host ? host.nama : "teman"));
      var m = tombol("mulai"); m.hidden = !tuan; m.disabled = n < 5; id("py-tunggu").hidden = tuan;
      var a = n < 5 ? null : ATURAN[n].susunan, jahat = a && a.filter(g.PenyusupInti.jahat).length;
      tulis("py-ruang-status", !a ? n + " orang sudah masuk. Kurang " + (5 - n) + " lagi." : n + " orang: " + jahat + " di kubu penyusup, " + (n - jahat) + " lainnya. Ada " + a.filter(function (p, i) { return a.indexOf(p) === i; }).length + " jenis peran." + (n < 15 ? " Masih muat " + (15 - n) + " orang." : ""));
      if (per.dataset.n !== String(n)) { var buka = per.firstChild && per.firstChild.open; per.dataset.n = n; per.textContent = ""; if (a) { per.append(o.daftarPeran(n)); per.firstChild.open = !!buka; } }
    }
    function tombol(x) { return document.querySelector('[data-ruang="' + x + '"]'); }
    function ajak() {
      var u = location.origin + location.pathname + "?ruang=" + V.ruang.kode;
      g.open("https://wa.me/?text=" + encodeURIComponent("Ada penyusup di kedai! Ayo cari bareng. Kode ruangnya " + V.ruang.kode + ". " + u), "_blank", "noopener");
    }
    function salin(b) {
      var k = V.ruang.kode, jadi = function (ok) { b.textContent = ok ? "Tersalin" : "Ketik saja kodenya"; R.umumkan(ok ? "Kode tersalin." : "Belum bisa menyalin. Kodenya " + k); };
      try { navigator.clipboard.writeText(k).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
    }
    function keluar() { var r = V && V.ruang.id; tutup(); if (r) rpc("py_ruang_keluar", { p_ruang: r }).catch(function () {}).then(o.lobi); else o.lobi(); }

    function laku(b, janji) { if (sibuk) return; sibuk = true; b.setAttribute("aria-busy", "true"); janji().catch(function (e) { var s = id("py-ruang-status"); if (V && s) { s.textContent = kalimat(e); R.Bunyi.salah(); } else if (id("py-kode-ket")) ketSalah(kalimat(e)); else o.pesan(kalimat(e)); }).then(function () { sibuk = false; b.removeAttribute("aria-busy"); }); }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-ruang]"); if (!b || b.disabled) return;
      var a = b.dataset.ruang, r = V && { p_ruang: V.ruang.id };
      if (a === "pilih") laku(b, function () { return pilihRuang(); });
      else if (a === "kembali") masuk(rapikan(b.dataset.kode));
      else if (a === "buat") laku(b, function () { return buka("py_ruang_buat"); });
      else if (!V) return;
      else if (a === "ajak") ajak();
      else if (a === "salin") salin(b);
      else if (a === "lepas") { var k = V.kursi.filter(function (x) { return x.kursi === +b.dataset.k; })[0]; R.tanya("Lepas kursi " + (k ? k.nama : "ini") + "?", "Lepas", "Batal").then(function (ya) { if (ya && V) laku(b, function () { return ubah("py_kursi_lepas", { p_ruang: r.p_ruang, p_kursi: +b.dataset.k }); }); }); }
      else if (a === "mulai") laku(b, function () { return ubah("py_ruang_mulai", r); });
      else if (a === "keluar") {
        if (V.ruang.status !== "main") keluar();
        else R.tanya("Keluar dari permainan? Kamu dianggap pulang dan tidak bisa masuk lagi sampai permainan ini selesai.", "Keluar", "Lanjut main").then(function (ya) { if (ya) keluar(); });
      }
    });
    document.addEventListener("input", function (e) { if (e.target.id === "py-kode") e.target.value = rapikan(e.target.value); });
    document.addEventListener("submit", function (e) {
      if (e.target.id !== "py-masuk") return; e.preventDefault();
      var k = rapikan(e.target.kode.value); if (k.length === 5) masuk(k); else { ketSalah("Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."); e.target.kode.focus(); }
    });
    var no = function () { return { p_ruang: V.ruang.id, p_nomor: V.main.no }; };
    return {
      rapikan: rapikan, cek: cek, masuk: masuk, tutup: tutup, sisa: sisa, kalimat: kalimat, umur: function () { return Date.now() - ganti; },
      undangan: function () { var u = R.muat(K_UNDANG), k = u && typeof u.t === "number" && Date.now() - u.t < 7200000 ? rapikan(u.kode) : ""; return k.length === 5 ? k : ""; },
      ketuk: function (t) { var a = no(); a.p_kursi = t; return ubah("py_ketuk", a); },
      siap: function () { return ubah("py_siap", no()); },
      tuan: function (apa) { var a = no(); a.p_apa = apa; return ubah("py_tuan", a); },
      lagi: function () { return ubah("py_lagi", { p_ruang: V.ruang.id }); },
      reaksi: function (n) { return rpc("py_reaksi", { p_ruang: V.ruang.id, p_nomor: n }).then(function (ya) { if (ya && V) { clearTimeout(jam); tanya(); } return ya; }); }
    };
  }
  g.PenyusupRuang = { buat: buat };
})(window);
