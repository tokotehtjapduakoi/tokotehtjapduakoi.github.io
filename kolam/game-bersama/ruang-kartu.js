/* Main online Gaple dan Cangkulan: ruang, kursi, ajakan, tanya-jawab dengan server (ruang-kartu.sql), dan antrean kejadian yang diputar di papan.
   Tidak tahu aturan permainannya. Server wasitnya; HP hanya menerima tangannya sendiri dan jumlah milik lawan.
   Nama pemain datang dari member lain, jadi selalu dipasang lewat textContent. Pola yang sama: ../jendral/ruang.js.
   o: { game, judul, app, benda() = hiasan pintu masuk, panjang = pilihan main untuk Gaple, ikon(kursi) = gambar komputer, muka = pemilih tempat gambarnya,
        kosong() = papan ditutup, lobi(), buka(v, baru) = gambar papan, langsung(v, lompat, no) = pasang keadaan terakhir,
        langkah(e, v, berikut) = putar satu kejadian lalu panggil lanjut(); v kosong = masih ada kejadian sesudahnya; false = tidak bisa, lompat saja,
        kursi(p) = elemen kursi p, alasan(a, c), pesan(teks) }
   Nomor kursi di papan selalu diputar: 0 = pemilik HP ini. */
(function (g) {
  "use strict";
  var R = g.GameRangka, ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", REAKSI = ["Mantap!", "Aduh!", "Ayo jalan!", "Hati-hati!"], SMJ = g.GameSemeja;
  var id = function (x) { return document.getElementById(x); };
  function rapikan(s) { return String(s || "").toUpperCase().split("").filter(function (c) { return ABJAD.indexOf(c) >= 0; }).join("").slice(0, 5); }

  function buat(o) {
    var K_UNDANG = "mk-undangan-" + o.game, satu = false, M = null, V = null, noRuang = 0, jam = 0, jalan = false, batas = 0, ganti = 0, gagalKe = 0, kunciLayar = null;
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
      return masukAkun().then(function (ya) { if (!ya) return { tamu: true, belum: !klien() }; return rpc("mk_me", { p_game: o.game }).then(function (d) { return { siap: true, ruang: d.ruang }; }); })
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
      if (m.giliran === V.aku) return Math.min(4000, tunggu);
      if (k && (k.komputer || k.otomatis)) return Math.max(350, tunggu);
      return Math.max(350, Math.min(lama < 10000 ? 1600 : 2600, tunggu));
    }
    function jadwal() { clearTimeout(jam); if (V) jam = setTimeout(tanya, jeda()); }
    function tanya() {
      var t = noRuang; if (!V || jalan) return; jalan = true;
      rpc("mk_keadaan", { p_ruang: V.ruang.id, p_versi: V.ruang.versi }).then(function (v) { if (t !== noRuang) return; pulih(); if (!v.sama) terima(v); }, function (e) {
        if (t !== noRuang) return;
        if (e.jenis === "putus") { if (++gagalKe === 2) putus(true); } else gagal(kalimat(e));
      }).then(function () { if (t === noRuang) { jalan = false; jadwal(); } });
    }
    function pulih() { if (gagalKe > 1) putus(false); gagalKe = 0; }
    function terima(v) {
      if (v.ruang.status === "batal") return gagal("Ruangnya sudah ditutup, atau kursimu sudah dilepas.");
      if (V && V.ruang.id === v.ruang.id && v.ruang.versi < V.ruang.versi) return; // jawaban lama yang datang terlambat
      if (!V || (V.ruang.versi !== v.ruang.versi && !(V.ruang.status === "selesai" && v.ruang.status === "selesai"))) ganti = Date.now(); // reaksi sesudah tamat tidak menunda "Main lagi"
      V = v; batas = v.meja && v.meja.sisa_ms != null ? Date.now() + v.meja.sisa_ms : 0;
      if (v.ruang.status === "lobi") segarLobi(); else keMeja(v);
    }
    // Panggilan yang mengubah sesuatu; jawabannya tampilan baru. Mengembalikan Promise tampilan.
    function ubah(fn, a) {
      var t = noRuang; clearTimeout(jam);
      return rpc(fn, a).then(function (v) { if (t !== noRuang) return null; pulih(); if (v && v.ruang) terima(v); jadwal(); return v; }, function (e) { if (t === noRuang) jadwal(); throw e; });
    }
    function kalimat(e) { return e.jenis === "pesan" ? e.message : e.jenis === "belum" ? "Main online belum dibuka. Sementara ini, main lawan komputer dulu, ya." : e.jenis === "tamu" ? "Masuk akun Kolam Koi dulu untuk main online." : "Sinyalnya terputus. Coba lagi."; }
    function tutup() { noRuang++; clearTimeout(jam); if (M && SMJ) SMJ.meja(); V = M = null; jalan = false; gagalKe = 0; batas = 0; if (kunciLayar) { kunciLayar.release().catch(function () {}); kunciLayar = null; } }
    function jagaLayar() {
      var t = noRuang; if (!navigator.wakeLock || document.hidden || !V || kunciLayar) return;
      navigator.wakeLock.request("screen").then(function (k) { if (t !== noRuang) return k.release(); kunciLayar = k; k.addEventListener("release", function () { if (kunciLayar === k) kunciLayar = null; }); }).catch(function () {});
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && V) { clearTimeout(jam); tanya(); jagaLayar(); } });
    g.addEventListener("online", function () { if (V) { clearTimeout(jam); tanya(); } });

    /* ---------- layar ---------- */
    function alamat(kode) {
      var u = location.pathname + (kode ? "?ruang=" + kode : "") + "#main";
      try { if (location.hash === "#main") history.replaceState({ ruang: 1 }, "", u); else history.pushState({ ruang: 1 }, "", u); } catch (e) { location.hash = "main"; }
    }
    function layar(isi, kode) { // isi = HTML tetap dari berkas ini, kode = kode ruang yang sudah dirapikan
      M = null; if (SMJ) SMJ.meja(); o.kosong(); alamat(kode);
      o.app.innerHTML = R.kepala(o.judul, { balik: "#", label: "Kembali ke pilihan main" }) + '<section class="gm-lobi mk-ruang">' + isi + "</section>";
      if (SMJ && id("mk-kursi")) SMJ.ajak(id("mk-kursi"), o.game, kode);
    }
    function gagal(teks) {
      tutup();
      layar('<h2>Main online</h2><p id="mk-gagal" role="alert"></p><button type="button" class="btn gold" data-ruang="pilih">Buat ruang atau masuk kode lain</button><button type="button" class="btn ghost sm" data-aksi="lobi">Kembali</button>');
      id("mk-gagal").textContent = teks;
    }
    function layarTamu(kode) {
      if (kode) R.simpan(K_UNDANG, { kode: kode, t: Date.now() });
      layar(g.PintuKolam.isi({ judul: "Masuk Kolam dulu, yuk", teks: '<p id="mk-tamu"></p>', benda: o.benda(), lain: '<button type="button" class="btn ghost" data-aksi="lobi">Main lawan komputer saja</button>' }));
      id("mk-tamu").textContent = (kode ? "Temanmu mengajak main di ruang " + kode + ". " : "") + "Main online pakai akun Kolam Koi, supaya kursi dan namamu tidak tertukar. Daftarnya gratis." + (kode ? " Sesudah masuk, buka " + o.judul + " lagi. Kodenya sudah kami simpan." : "");
    }
    function pilihRuang(kode, salah) {
      tutup();
      return cek().then(function (h) {
        if (h.belum) return gagal(kalimat({ jenis: "belum" }));
        if (h.tamu) return layarTamu(kode);
        if (h.pesan || h.putus) return gagal(h.pesan || kalimat({ jenis: "putus" }));
        layar('<h2>Main online</h2><p>Satu orang membuat ruang, lalu mengirim kodenya ke teman. Kursi yang kosong bisa diisi komputer.</p>' +
          (o.panjang ? '<h3 id="mk-a1">Main sampai kapan?</h3><div class="mk-dua" role="group" aria-labelledby="mk-a1">' + ["Beberapa ronde", "Satu ronde"].map(function (x, i) { return '<button type="button" class="btn ghost sm" data-ruang="panjang" data-n="' + i + '" aria-pressed="' + (+satu === i) + '">' + x + "</button>"; }).join("") + "</div>" : "") +
          '<h3 id="mk-a2">Buat ruang untuk</h3><div class="mk-tiga" role="group" aria-labelledby="mk-a2">' + ["2 orang", "3 orang", "4 orang"].map(function (x, i) { return '<button type="button" class="btn gold" data-ruang="buat" data-n="' + (i + 2) + '">' + x + "</button>"; }).join("") + "</div>" +
          '<form class="mk-isian" id="mk-masuk" novalidate><label for="mk-kode">Kode dari teman</label><input id="mk-kode" name="kode" class="txt mk-kode" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="mk-kode-ket">' +
          '<button type="submit" class="btn">Masuk</button><p class="small" id="mk-kode-ket" role="status">Kodenya 5 huruf atau angka.</p></form>');
        if (kode) id("mk-kode").value = kode;
        if (salah) ketSalah(salah);
      });
    }
    function ketSalah(teks) { var k = id("mk-kode-ket"); if (!k) return R.umumkan(teks); k.textContent = teks; k.classList.add("err"); R.Bunyi.salah(); }
    function buka(fn, a) { return ubah(fn, a).then(function () { R.hapus(K_UNDANG); jagaLayar(); }); }
    function masuk(kode) {
      tutup();
      return masukAkun().then(function (ya) {
        if (!ya) return pilihRuang(kode);
        layar(g.Gerak ? g.Gerak.pemuat("Mencari ruang temanmu…", true) : "<p>Mencari ruang temanmu…</p>");
        return buka("mk_ruang_masuk", { p_game: o.game, p_kode: kode }).catch(function (e) { return e.jenis === "pesan" ? pilihRuang(kode, e.message) : e.jenis === "tamu" ? layarTamu(kode) : gagal(kalimat(e)); });
      });
    }
    function tulis(x, teks) { var e = id(x); if (e && e.textContent !== teks) e.textContent = teks; }
    function segarLobi() {
      var n = V.ruang.orang, tuan = V.ruang.tuan, penuh = V.kursi.length === n, kom = V.kursi.filter(function (k) { return k.komputer; }).length, ul = id("mk-kursi"), host = V.kursi.filter(function (k) { return k.tuan; })[0], i;
      if (!ul) {
        layar('<h2 id="mk-ruang-judul"></h2><p class="mk-kode-besar" id="mk-kode-besar"></p>' +
          '<div class="gm-alat"><button type="button" class="btn sm" data-ruang="ajak">Ajak lewat WhatsApp</button><button type="button" class="btn ghost sm" data-ruang="salin">Salin kode</button></div>' +
          '<ul class="mk-kursi-ruang" id="mk-kursi" aria-label="Pemain di ruang ini"></ul>' +
          '<div id="mk-tuan" class="mk-tuan" hidden><div class="gm-alat"><button type="button" class="btn ghost sm" data-ruang="tambah">Tambah komputer</button><button type="button" class="btn ghost sm" data-ruang="lepas">Lepas komputer</button></div><button type="button" class="btn gold" data-ruang="mulai">Mulai</button></div>' +
          '<div id="mk-tunggu" hidden>' + (g.Gerak ? g.Gerak.pemuat("Menunggu tuan rumah menekan Mulai…", true) : "Menunggu tuan rumah menekan Mulai…") + "</div>" +
          '<p class="small" id="mk-ruang-status" role="status"></p><button type="button" class="btn ghost sm" data-ruang="keluar">Keluar dari ruang</button>', V.ruang.kode);
        ul = id("mk-kursi"); i = id("mk-kode-besar"); i.textContent = V.ruang.kode; i.setAttribute("aria-label", "Kode ruang " + V.ruang.kode.split("").join(" "));
      }
      if (ul.dataset.n && V.kursi.length > +ul.dataset.n) R.Bunyi.bagus();
      ul.dataset.n = V.kursi.length; ul.textContent = "";
      for (i = 0; i < n; i++) {
        var k = V.kursi.filter(function (x) { return x.kursi === i; })[0], li = R.el("li", k ? "" : "mk-kosong");
        li.append(R.el("b", "", k ? k.nama : "Kursi kosong"), R.el("span", "", !k ? "Menunggu teman" : k.komputer ? "Komputer" : k.aku ? (k.tuan ? "Kamu, tuan rumah" : "Kamu") : k.tuan ? "Tuan rumah" : "Member"));
        ul.append(li);
      }
      tulis("mk-ruang-judul", tuan ? "Ruang kamu" : "Ruang " + (host ? host.nama : "teman"));
      id("mk-tuan").hidden = !tuan; id("mk-tunggu").hidden = tuan;
      tombol("tambah").disabled = penuh; tombol("lepas").disabled = !kom; tombol("mulai").disabled = !penuh;
      tulis("mk-ruang-status", !tuan ? V.kursi.length + " dari " + n + " kursi terisi." : penuh ? "Semua kursi terisi. Tekan Mulai kalau sudah siap." : "Kirim kodenya, atau isi kursi kosong dengan komputer.");
    }
    function tombol(x) { return document.querySelector('[data-ruang="' + x + '"]'); }
    function ajak() {
      var u = location.origin + location.pathname + "?ruang=" + V.ruang.kode;
      g.open("https://wa.me/?text=" + encodeURIComponent("Ayo main " + o.judul + " bareng aku. Kode ruangnya " + V.ruang.kode + ". " + u), "_blank", "noopener");
    }
    function salin(b) {
      var k = V.ruang.kode, jadi = function (ok) { b.textContent = ok ? "Tersalin" : "Ketik saja kodenya"; R.umumkan(ok ? "Kode tersalin." : "Belum bisa menyalin. Kodenya " + k); };
      try { navigator.clipboard.writeText(k).then(function () { jadi(true); }, function () { jadi(false); }); } catch (e) { jadi(false); }
    }
    function keluar() { var r = V && V.ruang.id; tutup(); if (r) rpc("mk_ruang_keluar", { p_ruang: r }).catch(function () {}).then(o.lobi); else o.lobi(); }

    var sibuk = false;
    function laku(b, janji) { if (sibuk) return; sibuk = true; b.setAttribute("aria-busy", "true"); janji().catch(function (e) { var s = id("mk-ruang-status"); if (V && s) { s.textContent = kalimat(e); R.Bunyi.salah(); } else if (id("mk-kode-ket")) ketSalah(kalimat(e)); else R.umumkan(kalimat(e)); }).then(function () { sibuk = false; b.removeAttribute("aria-busy"); }); }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-ruang]"); if (!b || b.disabled) return;
      var a = b.dataset.ruang, r = V && { p_ruang: V.ruang.id };
      if (a === "pilih") laku(b, function () { return pilihRuang(); });
      else if (a === "kembali") masuk(rapikan(b.dataset.kode));
      else if (a === "buat") laku(b, function () { return buka("mk_ruang_buat", { p_game: o.game, p_orang: +b.dataset.n, p_satu: satu }); });
      else if (a === "panjang") { satu = b.dataset.n === "1"; R.Bunyi.tik(); document.querySelectorAll('[data-ruang="panjang"]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }
      else if (!V) return;
      else if (a === "ajak") ajak();
      else if (a === "salin") salin(b);
      else if (a === "tambah" || a === "lepas") laku(b, function () { return ubah("mk_ruang_komputer", { p_ruang: r.p_ruang, p_tambah: a === "tambah" }); });
      else if (a === "mulai") laku(b, function () { return ubah("mk_ruang_mulai", r); });
      else if (a === "lagi") laku(b, function () { return ubah("mk_lagi", r); });
      else if (a === "hadir") laku(b, function () { return ubah("mk_hadir", r); });
      else if (a === "reaksi") kirimReaksi(+b.dataset.n);
      else if (a === "keluar") {
        if (V.ruang.status !== "main") keluar();
        else R.tanya("Keluar dari permainan? Permainanmu diteruskan komputer dan kamu tidak bisa masuk lagi sampai permainan ini selesai.", "Keluar", "Lanjut main").then(function (ya) { if (ya) keluar(); });
      }
    });
    document.addEventListener("input", function (e) { if (e.target.id === "mk-kode") e.target.value = rapikan(e.target.value); });
    document.addEventListener("submit", function (e) {
      if (e.target.id !== "mk-masuk") return; e.preventDefault();
      var k = rapikan(e.target.kode.value); if (k.length === 5) masuk(k); else { ketSalah("Kodenya harus 5 huruf atau angka. Cek lagi kiriman temanmu."); e.target.kode.focus(); }
    });

    /* ---------- papan: kejadian dari server diputar satu per satu ---------- */
    function kursi(p) { return M.kursi[p]; }
    function nama(p) { return p ? M.kursi[p].nama : "Kamu"; }
    function putar(x) { return x == null || x < 0 ? -1 : (x - V.aku + V.ruang.orang) % V.ruang.orang; }
    function catatKursi() { V.kursi.forEach(function (k) { M.kursi[putar(k.kursi)] = k; }); } // yang sudah pergi sesudah tamat tetap memakai nama terakhirnya
    function keMeja(v) {
      if (!M || M.ke !== v.meja.ke) {
        if (v.meja.tamat && v.kursi.length < v.ruang.orang) return layar('<h2>Permainan sudah selesai</h2><p id="mk-ruang-status" role="status">Ada yang sudah pergi dari ruang ini. Kumpulkan teman lagi untuk main berikutnya.</p><button type="button" class="btn gold" data-ruang="lagi">Buka lagi ruangnya</button><button type="button" class="btn ghost sm" data-ruang="keluar">Keluar dari ruang</button>', v.ruang.kode);
        M = { ke: v.meja.ke, no: v.meja.no, kursi: [], reaksi: {}, gerak: true }; catatKursi(); alamat(v.ruang.kode); if (SMJ) SMJ.meja(o.game, v.ruang.kode, v.meja.ke);
        v.kursi.forEach(function (k) { if (k.reaksi) M.reaksi[k.kursi] = k.reaksi.id; });
        o.buka(v, !v.meja.catatan.length); namai(); return;
      }
      if (M.usai) return; catatKursi(); namai();
      v.kursi.forEach(function (k) { if (k.reaksi && M.reaksi[k.kursi] !== k.reaksi.id) { M.reaksi[k.kursi] = k.reaksi.id; gelembung(putar(k.kursi), k.reaksi.nomor); } });
      if (!M.gerak) majukan();
    }
    // Tertinggal jauh, layar tersembunyi, atau papan tidak bisa memutarnya = langsung ke keadaan terakhir.
    function majukan() {
      var antre = V.meja.catatan.filter(function (e) { return e.n > M.no; }), e = antre[0], b = antre[1], lama = M.no;
      if (e && antre.length < 5 && e.n === M.no + 1 && !document.hidden) {
        M.no = e.n; M.gerak = true; hitungMundur();
        if (o.langkah(Object.assign({}, e, { p: putar(e.p), w: putar(e.w), g: (e.g || []).map(function (x) { return { p: putar(x.p), c: x.c }; }) }), b ? null : V, b && !b.r ? putar(b.p) : -1) !== false) return;
      }
      M.gerak = false; M.no = V.meja.no; o.langsung(V, !!e, lama !== M.no || M.kabar !== M.no); M && (M.kabar = M.no); if (M && V.meja.tamat) M.usai = true; hitungMundur();
    }
    // Dipanggil papan sesudah gerak satu kejadian (atau pembagian kartu) selesai.
    function lanjut() { if (M && V) { M.gerak = false; majukan(); } }
    function kirim(c, sisi) {
      if (M.kirim) return; var m = M, salah = ""; M.kirim = true;
      ubah("mk_main", { p_ruang: V.ruang.id, p_versi: M.no, p_kartu: c, p_sisi: sisi == null ? 1 : sisi }).then(function (v) { if (v) salah = v.basi ? "Mejanya baru saja berubah. Lihat lagi, lalu pilih." : v.alasan ? o.alasan(v.alasan, c) : ""; }, function (e) { salah = kalimat(e); }).then(function () {
        m.kirim = false; if (M !== m || M.usai) return;
        if (!M.gerak) majukan(); if (salah) { R.Bunyi.salah(); R.umumkan(salah); o.pesan(salah); }
      });
    }
    function namai() {
      for (var p = 0; p < V.ruang.orang; p++) {
        var e = o.kursi(p), k = M.kursi[p], m = e && e.querySelector(o.muka); if (!p || !e || !k) continue;
        e.querySelector("b").textContent = k.nama; e.classList.toggle("mk-pergi", k.otomatis);
        if (k.komputer) m.innerHTML = o.ikon(k.kursi); else m.textContent = Array.from(k.nama)[0].toUpperCase();
      }
      var h = id("mk-hadir"); if (h) h.hidden = !M.kursi[0].otomatis;
    }
    // Sisa waktu di kursi yang sedang jalan. Titik ronde Gaple: hitungan ke ronde berikutnya di kartu hasil.
    function hitungMundur() {
      if (!M || !V || !V.meja) return; var d = Math.min(30, Math.ceil(sisa() / 1000)), tampil = !M.gerak && !M.usai && V.meja.no === M.no, p, e, k, ya, h = id("mk-ronde");
      for (p = 0; p < V.ruang.orang; p++) {
        e = o.kursi(p); k = M.kursi[p]; if (!e) continue; ya = tampil && V.meja.giliran >= 0 && putar(V.meja.giliran) === p && !k.komputer && !k.otomatis;
        e.classList.add("mk-duduk"); if (ya) e.dataset.dtk = d; else delete e.dataset.dtk; e.classList.toggle("mk-buru", ya && d <= 10);
      }
      if (h) h.textContent = d > 0 ? "Ronde berikutnya dibagi " + d + " detik lagi." : "Sedang membagi balok.";
    }
    setInterval(hitungMundur, 500);
    function putus(ya) { var e = id("mk-putus"); if (e) e.hidden = !ya; }
    function gelembung(p, r) {
      var e = o.kursi(p), b, lama = e && e.querySelector(".mk-balon"); if (!e || !REAKSI[r]) return; if (lama) lama.remove();
      b = R.el("span", "mk-balon", REAKSI[r]); b.setAttribute("aria-hidden", "true"); e.append(b); R.Bunyi.taruh(6); if (p) R.umumkan(nama(p) + ": " + REAKSI[r]);
      setTimeout(function () { b.remove(); }, 2400);
    }
    function kirimReaksi(n) {
      var semua = document.querySelectorAll('[data-ruang="reaksi"]'); semua.forEach(function (x) { x.disabled = true; }); setTimeout(function () { semua.forEach(function (x) { x.disabled = false; }); }, 3200);
      rpc("mk_reaksi", { p_ruang: V.ruang.id, p_nomor: n }).then(function (ya) { if (ya && V) { clearTimeout(jam); tanya(); } }).catch(function () {});
    }
    // Tombol kartu hasil. Selain tuan rumah menunggu; 45 detik tidak ditekan = siapa pun boleh mengocok.
    function tombolHasil(kotak) {
      var lagi = R.el("button", "btn gold", "Main lagi"), pergi = R.el("button", "btn ghost sm", "Keluar dari ruang"), m = M, tuan = V.kursi.filter(function (k) { return k.tuan; })[0], s = R.el("p", "small", "");
      lagi.type = pergi.type = "button"; lagi.dataset.ruang = "lagi"; pergi.dataset.ruang = "keluar"; s.id = "mk-ruang-status"; s.setAttribute("role", "status"); kotak.append(lagi, s, pergi);
      if (!V.ruang.tuan) { lagi.disabled = true; lagi.textContent = "Menunggu " + (tuan ? tuan.nama : "tuan rumah") + " mengocok lagi"; (function buka() { setTimeout(function () { if (M !== m || !V) return; if (!V.ruang.tuan && Date.now() - ganti < 46000) return buka(); lagi.disabled = false; lagi.textContent = "Main lagi"; }, 3000); })(); }
      if (SMJ) SMJ.pesta(kotak);
      return lagi.disabled ? null : lagi;
    }
    // Lobi: belum dipasang di server = tombolnya hilang. Masih punya ruang atau baru diajak = jalan pintas ke ruang itu.
    function segarPintu() {
      var kotak = id("mk-online"); if (!kotak) return;
      cek().then(function (h) {
        var u = R.muat(K_UNDANG), k = h.ruang ? h.ruang.kode : h.siap && u && Date.now() - u.t < 7200000 ? rapikan(u.kode) : ""; if (!kotak.isConnected) return;
        if (h.belum) return kotak.remove(); if (k.length !== 5) return;
        var b = R.el("button", "btn gold"); b.type = "button"; b.dataset.ruang = "kembali"; b.dataset.kode = k;
        b.append(R.el("b", "", (h.ruang ? "Kembali ke ruang " : "Masuk ruang ") + k), R.el("span", "", h.ruang ? (h.ruang.status === "main" ? "Permainannya masih jalan." : "Kursimu masih ada.") : "Ajakan temanmu tadi.")); kotak.insertBefore(b, kotak.children[1]);
      });
    }

    return {
      jauh: function () { return !!M; }, nama: nama, kursi: kursi, putar: putar, lanjut: lanjut, kirim: kirim, sibuk: function () { return !!M && (!!M.kirim || M.gerak); }, tutup: tutup, tombolHasil: tombolHasil, segarPintu: segarPintu, hitungMundur: hitungMundur,
      // larik menurut kursi server -> menurut kursi papan
      geser: function (a) { return a.map(function (_, i) { return a[(i + V.aku) % a.length]; }); },
      PINTU: '<div class="gm-pilih" id="mk-online"><h2>Main online</h2><button type="button" class="btn" data-ruang="pilih"><b>Dari HP masing-masing</b><span>2 sampai 4 orang, boleh beda tempat. Ajak teman lewat WhatsApp.</span></button></div>',
      KABAR: '<p class="mk-putus" id="mk-putus" role="status" hidden>Sinyalmu terputus. Sedang menyambung lagi.</p><button type="button" class="btn gold" id="mk-hadir" data-ruang="hadir" hidden>Aku kembali</button>',
      REAKSI: '<div class="mk-reaksi" role="group" aria-label="Kirim reaksi">' + REAKSI.map(function (x, i) { return '<button type="button" class="btn ghost sm" data-ruang="reaksi" data-n="' + i + '">' + x + "</button>"; }).join("") + "</div>",
      KELUAR: '<button type="button" class="btn ghost sm" data-ruang="keluar">Keluar</button>',
      // ?ruang=KODE: tautan ajakan, atau muat ulang saat di ruang. Dipanggil sekali sesudah lobi pertama digambar.
      mulai: function (kode) { if (kode.length === 5) masuk(kode); }, undangan: function () { return rapikan(new URLSearchParams(location.search).get("ruang")); }
    };
  }
  g.RuangKartu = { buat: buat };
})(window);
