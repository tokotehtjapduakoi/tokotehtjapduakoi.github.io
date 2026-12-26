/* Batas main game Kolam + kirim skor Papan Juara.
   - Tiap game GRATIS beberapa kali per hari (hari WITA), dihitung di HP.
   - Member yang mengklaim nota dalam 24 jam terakhir bebas main (membaca kk_cap_log.at milik sendiri, baca saja).
   - Tiket Main yang sudah ditukar (kk_tiket_saya, kolam/tiket-main.sql) juga membuka. Yang dipakai = batas paling akhir.
   - Skor dikirim lewat fungsi server kk_juara_catat; server yang memutuskan sah atau tidak. Sinyal hilang = diantre di HP.
   shortcut: hitungan gratis ada di localStorage, jadi bisa diakali dengan menghapus data browser. Cukup selama main gratis
   tidak berhadiah (skor Papan Juara tetap dijaga server). Kalau jatah kelak bernilai, pindahkan hitungannya ke server. */
(function (g) {
  "use strict";
  var GRATIS = 3, SEHARI = 24 * 3600e3, K_JATAH = "kk_game_jatah", K_ANTRE = "kk_game_antre", ANTRE_MAKS = 10;
  var GAME = ["congklak", "pasangan", "ular-tangga", "lima-lampion", "petak-kolam", "empat-sejajar", "dam", "sudoku", "balik-kartu", "ludo", "catur", "solitaire", "silang-bulat", "geser-kolam", "ranjau-kolam", "mancala", "labirin", "cari-kata", "tebak-huruf", "perang-kapal", "jendral", "warna-kedai", "juragan-mahakam", "gaple", "cangkulan"];

  function gudang(o) { try { return (o && o.gudang) || g.localStorage || null; } catch (e) { return null; } }
  function kini(o) { return (o && o.kini) || Date.now(); }
  function klien(o) { return (o && o.klien) || (g.GameCap && g.GameCap.klien && g.GameCap.klien()) || null; }
  function baca(s, k) { try { return JSON.parse(s.getItem(k)); } catch (e) { return null; } }
  function tulis(s, k, v) { try { s.setItem(k, JSON.stringify(v)); } catch (e) { /* mode pribadi / penuh: main tetap jalan */ } }
  function hariWita(t) { return new Date(t + 8 * 3600e3).toISOString().slice(0, 10); }

  function terpakai(s, game, t) {
    var d = s && baca(s, K_JATAH), n = d && d.hari === hariWita(t) && d.n && typeof d.n === "object" ? d.n[game] : 0;
    return Number.isInteger(n) && n > 0 ? Math.min(n, GRATIS) : 0;
  }
  function uid(sb) {
    return sb.auth.getSession().then(function (r) { var s = r && r.data && r.data.session; return (s && s.user && s.user.id) || null; });
  }
  /* Jam HP bisa salah, jadi batas 24 jam memakai jam server: kepala Date dari halaman ini sendiri (sekali per halaman, bukan database,
     hanya untuk yang sudah masuk akun). Tidak terjawab dalam 2,5 detik = memakai jam HP. */
  var beda = 0, tanyaJam = null;
  function jam(o) { return (o && o.kini) || Date.now() + beda; }
  function samakanJam() {
    if (tanyaJam) return tanyaJam;
    if (!g.fetch || !g.location || !/^http/.test(g.location.protocol || "")) return Promise.resolve();
    var t = Date.now();
    return tanyaJam = Promise.race([new Promise(function (r) { setTimeout(r, 2500); }), g.fetch(g.location.pathname, { method: "HEAD", cache: "no-store" }).then(function (r) {
      var d = Date.parse(r.headers.get("date")) - (t + Date.now()) / 2; beda = Math.abs(d) > 5000 ? d : 0;
    }).catch(function () { tanyaJam = null; })]);
  }
  // Waktu (ms) masa bebas main berakhir, atau null: belum masuk akun, tidak ada nota 24 jam terakhir, atau gagal membaca.
  var ingat = null; // jawaban server terakhir di halaman ini { u, sampai }: sinyal putus sebentar tidak menghapus hak yang masih berlaku
  function bebasSampai(o) {
    var sb = klien(o), u = null; if (!sb) return Promise.resolve(null);
    return uid(sb).then(function (x) {
      u = x; if (!u) return null;
      return Promise.resolve(o ? null : samakanJam()).then(function () {
        var t = jam(o);
        // SQL tiket belum dipasang atau gagal dibaca = dianggap tidak punya tiket; nota tetap jalan seperti biasa
        var tiket = Promise.resolve(sb.rpc("kk_tiket_saya")).then(function (r) { var x = r && !r.error && typeof r.data === "string" ? Date.parse(r.data) : 0; return x > t ? x : null; }, function () { return null; });
        return Promise.all([sb.from("kk_cap_log").select("at").eq("member_id", u).gt("at", new Date(t - SEHARI).toISOString()).order("at", { ascending: false }).limit(1), tiket])
          .then(function (h) {
            var r = h[0], k = h[1];
            if (r.error && !k) throw r.error;
            var w = r.data && r.data[0] && Date.parse(r.data[0].at), s = w && w + SEHARI > t ? w + SEHARI : null;
            s = Math.max(s || 0, k || 0) || null;
            if (!o) { ingat = { u: u, sampai: s }; putus = false; }
            return s;
          });
      });
    }).catch(function () { if (!o) putus = true; return !o && ingat && ingat.u === u && ingat.sampai > jam() ? ingat.sampai : null; });
  }
  // Untuk halaman game: lobi, dialog Tampilan, dan tombol mulai yang berdekatan memakai satu pembacaan yang sama.
  var baru = null, putus = false; // putus = pembacaan terakhir gagal (sinyal)
  function bebas() {
    var t = Date.now(); if (baru && !putus && t >= baru.t && t - baru.t < 10000) return baru.j;
    putus = false; baru = { t: t, j: bebasSampai() }; return baru.j;
  }
  // Saat dialog Tampilan dibuka: tanya lagi hanya kalau pembacaan terakhir gagal, supaya yang sudah klaim tidak melihat semuanya terkunci.
  function ulang() { return putus ? bebas() : Promise.resolve(null); }

  // Promise<{ boleh, bebas, sisa, sampai }>. Tidak mengubah apa pun.
  function cek(game, o) {
    if (GAME.indexOf(game) < 0) return Promise.resolve({ boleh: false, bebas: false, sisa: 0, sampai: null });
    var s = gudang(o), t = kini(o);
    return (o ? bebasSampai(o) : bebas()).then(function (sampai) {
      var sisa = GRATIS - terpakai(s, game, t);
      return { boleh: !!sampai || sisa > 0, bebas: !!sampai, sisa: sisa, sampai: sampai };
    });
  }
  // Dipanggil tepat satu kali saat permainan BARU dimulai (bukan Lanjutkan, bukan tamu undangan jarak jauh).
  function pakai(game, o) {
    return cek(game, o).then(function (h) {
      if (h.bebas || !h.boleh) return h;
      var s = gudang(o), t = kini(o), hari = hariWita(t), d = s && baca(s, K_JATAH), n = {};
      if (d && d.hari === hari && d.n && typeof d.n === "object") GAME.forEach(function (k) { var v = terpakai(s, k, t); if (v) n[k] = v; });
      n[game] = (n[game] || 0) + 1;
      if (s) tulis(s, K_JATAH, { hari: hari, n: n });
      h.sisa -= 1; return h;
    });
  }

  function antre(s, t) {
    var a = s && baca(s, K_ANTRE);
    return (Array.isArray(a) ? a : []).filter(function (x) {
      return x && /^[A-Za-z0-9_-]{8,40}$/.test(x.p) && GAME.indexOf(x.g) >= 0 && [1, 2, 3].indexOf(x.t) >= 0 && typeof x.w === "number" && x.w > t - SEHARI && x.w <= t;
    });
  }
  function panggil(sb, x) {
    return Promise.resolve(sb.rpc("kk_juara_catat", { p_permainan: x.p, p_game: x.g, p_tingkat: x.t }))
      // "cepat" = jeda 20 detik server: dianggap belum sampai, supaya skor tetap di antrean dan dicoba lagi
      .then(function (r) { return r && !r.error && r.data && r.data.alasan !== "cepat" ? r.data : null; }, function () { return null; });
  }
  // Promise<jawaban server | { ok:false, alasan:"masuk" | "antre" }>. "antre" = belum sampai ke server, akan dicoba lagi lewat kirimAntre.
  function kirim(permainan, game, tingkat, o) {
    var sb = klien(o), s = gudang(o), t = kini(o), x = { p: permainan, g: game, t: tingkat, w: t };
    if (!sb) return Promise.resolve({ ok: false, alasan: "masuk" });
    return uid(sb).catch(function () { return null; }).then(function (u) {
      if (!u) return { ok: false, alasan: "masuk" };
      return panggil(sb, x).then(function (j) {
        if (j) return j;
        var a = antre(s, t).filter(function (y) { return y.p !== x.p; }); a.push(x);
        if (s) tulis(s, K_ANTRE, a.slice(-ANTRE_MAKS));
        return { ok: false, alasan: "antre" };
      });
    });
  }
  // Mencoba lagi skor yang tertahan. Promise<jumlah yang sampai ke server>. Panggil saat halaman game dibuka dan saat sinyal kembali.
  function kirimAntre(o) {
    var sb = klien(o), s = gudang(o), t = kini(o), a = antre(s, t);
    if (!sb || !s || !a.length) return Promise.resolve(0);
    return uid(sb).catch(function () { return null; }).then(function (u) {
      if (!u) return 0;
      var sisa = [], sampai = 0;
      return a.reduce(function (p, x) {
        return p.then(function () { return panggil(sb, x); }).then(function (j) { if (j) sampai++; else sisa.push(x); });
      }, Promise.resolve()).then(function () { tulis(s, K_ANTRE, sisa); return sampai; });
    });
  }

  /* ---------- tanda permainan, kabar Skor Juara di layar hasil, sisa main di lobi ---------- */
  var K_TANDA = "kk_game_tanda", SKOR = { 1: 1, 2: 3, 3: 5 };
  function tandaSemua(s) { var d = s && baca(s, K_TANDA); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; }
  // Dipanggil saat permainan BARU dimulai. Satu tanda = satu baris skor di server, jadi menang yang sama tidak terhitung dua kali.
  function tandai(game, o) {
    if (GAME.indexOf(game) < 0) return null;
    var s = gudang(o), b = new Uint8Array(12), t = "", i, d = tandaSemua(s);
    if (g.crypto && g.crypto.getRandomValues) g.crypto.getRandomValues(b); else for (i = 0; i < 12; i++) b[i] = Math.random() * 256;
    for (i = 0; i < 12; i++) t += (b[i] < 16 ? "0" : "") + b[i].toString(16);
    d[game] = t; if (s) tulis(s, K_TANDA, d);
    return t;
  }
  // Hitungan main untuk pemilik (kolam/main-hitung.sql): hanya nama game, tanpa data pemain. Dikirim lalu dilupakan; gagal atau SQL belum dipasang = tidak apa-apa.
  function catat(game, o) {
    var sb = klien(o); if (!sb || GAME.indexOf(game) < 0) return Promise.resolve();
    return Promise.resolve().then(function () { return sb.rpc("kk_main_catat", { p_game: game }); }).then(function () {}, function () {});
  }
  // Menang lawan komputer atau game sendiri. Promise<kalimat untuk kartu hasil | null (tidak ada yang perlu dikatakan)>.
  function juara(game, tingkat, o) {
    var s = gudang(o), d = tandaSemua(s), t = d[game];
    if (!SKOR[tingkat] || typeof t !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(t)) return Promise.resolve(null);
    delete d[game]; if (s) tulis(s, K_TANDA, d);
    return kirim(t, game, tingkat, o).then(function (j) {
      if (j.ok) return j.skor ? "+" + j.skor + " Skor Juara masuk Papan Juara." : null;
      if (j.alasan === "masuk" || j.alasan === "nota") return "Klaim nota belanja hari ini di Kolam Koi, lalu menang seperti ini dapat " + SKOR[tingkat] + " Skor Juara.";
      if (j.alasan === "antre") return "Skor Juara tersimpan di HP ini dan dikirim begitu sinyal kembali.";
      if (j.alasan === "batas-game") return "Skor Juara dari game ini sudah penuh untuk hari ini. Besok bisa menambah lagi.";
      if (j.alasan === "batas-hari") return "Skor Juara hari ini sudah penuh. Besok bisa menambah lagi.";
      return null;
    }, function () { return null; });
  }
  // "pukul 14.30 WITA" atau "besok pukul 08.00 WITA"
  function pukul(sampai, t) {
    var w = new Date(sampai + 8 * 3600e3).toISOString();
    var n = Math.round((Date.parse(hariWita(sampai)) - Date.parse(hariWita(t))) / SEHARI); // tiket yang disambung bisa lewat dari besok
    return (n < 1 ? "" : n === 1 ? "besok " : +w.slice(8, 10) + "/" + +w.slice(5, 7) + " ") + "pukul " + w.slice(11, 13) + "." + w.slice(14, 16) + " WITA";
  }
  function teksSisa(h, t) {
    if (h.bebas && h.sampai) return "Bebas main sampai " + pukul(h.sampai, t) + ".";
    return h.sisa > 0 ? "Main gratis hari ini: sisa " + h.sisa + " dari " + GRATIS + "." : "Main gratis hari ini sudah habis. Besok terisi lagi.";
  }

  var api = { GRATIS: GRATIS, cek: cek, pakai: pakai, kirim: kirim, kirimAntre: kirimAntre, tandai: tandai, catat: catat, juara: juara, teksSisa: teksSisa, bebasSampai: bebasSampai, bebas: bebas, ulang: ulang, jam: jam, pukul: pukul, hariWita: hariWita };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameJatah = api;
})(typeof window !== "undefined" ? window : globalThis);
