/* Batas main game Kolam + kirim skor Papan Juara.
   - Tiap game GRATIS beberapa kali per hari (hari WITA), dihitung di HP.
   - Member yang mengklaim nota dalam 24 jam terakhir bebas main (membaca kk_cap_log.at milik sendiri, baca saja).
   - Skor dikirim lewat fungsi server kk_juara_catat; server yang memutuskan sah atau tidak. Sinyal hilang = diantre di HP.
   shortcut: hitungan gratis ada di localStorage, jadi bisa diakali dengan menghapus data browser. Cukup selama main gratis
   tidak berhadiah (skor Papan Juara tetap dijaga server). Kalau jatah kelak bernilai, pindahkan hitungannya ke server. */
(function (g) {
  "use strict";
  var GRATIS = 3, SEHARI = 24 * 3600e3, K_JATAH = "kk_game_jatah", K_ANTRE = "kk_game_antre", ANTRE_MAKS = 10;
  var GAME = ["congklak", "pasangan", "ular-tangga", "lima-lampion", "petak-kolam", "empat-sejajar", "dam", "sudoku", "balik-kartu", "ludo", "catur", "solitaire"];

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
  // Waktu (ms) masa bebas main berakhir, atau null: belum masuk akun, tidak ada nota 24 jam terakhir, atau gagal membaca.
  function bebasSampai(o) {
    var sb = klien(o), t = kini(o); if (!sb) return Promise.resolve(null);
    return uid(sb).then(function (u) {
      if (!u) return null;
      return sb.from("kk_cap_log").select("at").eq("member_id", u).gt("at", new Date(t - SEHARI).toISOString()).order("at", { ascending: false }).limit(1)
        .then(function (r) { var w = !r.error && r.data && r.data[0] && Date.parse(r.data[0].at); return w && w + SEHARI > t ? w + SEHARI : null; });
    }).catch(function () { return null; });
  }

  // Promise<{ boleh, bebas, sisa, sampai }>. Tidak mengubah apa pun.
  function cek(game, o) {
    if (GAME.indexOf(game) < 0) return Promise.resolve({ boleh: false, bebas: false, sisa: 0, sampai: null });
    var s = gudang(o), t = kini(o);
    return bebasSampai(o).then(function (sampai) {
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
      .then(function (r) { return r && !r.error && r.data ? r.data : null; }, function () { return null; });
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

  var api = { GRATIS: GRATIS, cek: cek, pakai: pakai, kirim: kirim, kirimAntre: kirimAntre };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameJatah = api;
})(typeof window !== "undefined" ? window : globalThis);
