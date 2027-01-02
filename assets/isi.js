/* Isi Website di sisi pengunjung: pengumuman pemilik dan game yang sedang ditutup.
   Dipasang di beranda, menu, Kolam, dan semua game. Data gagal dimuat, lama, atau rusak = halaman tampil seperti biasa.
   Semua teks dipasang dengan textContent. Uji: node --test _uji/test_isi_halaman.mjs dan python _uji/uji_isi_halaman.py */
(function (g) {
  "use strict";
  var JENIS = { kabar: 1, libur: 1, gangguan: 1 }, TEMPAT = { beranda: 1, menu: 1, kolam: 1 }, SIMPAN = "koi-isi";
  function teks(x, maks) { return typeof x === "string" ? x.trim().slice(0, maks) : ""; }
  // Pengumuman yang boleh tampil di tempat ini sekarang, atau null. Kembalikan di Admin tidak memeriksa penuh, jadi diperiksa lagi di sini.
  function pengumuman(isi, tempat, kini) {
    var p = isi && isi.pengumuman; if (!p || p.nyala !== true || !Array.isArray(p.tempat) || p.tempat.indexOf(tempat) < 0) return null;
    var judul = teks(p.judul, 40), sampai = Date.parse(p.sampai), mulai = p.mulai ? Date.parse(p.mulai) : 0;
    if (!judul || !(sampai > kini) || !(mulai <= kini)) return null;
    return { judul: judul, isi: teks(p.isi, 160), jenis: JENIS[p.jenis] === 1 ? p.jenis : "kabar" };
  }
  // Toko belum resmi buka? Sakelar pemilik (toko.segera); belum pernah diterbitkan atau rusak = nilai bawaan config.js.
  function segera(isi, bawaan) { var t = isi && isi.toko; return t && typeof t.segera === "boolean" ? t.segera : bawaan === true; }
  function tutup(daftar, id) {
    var x = Array.isArray(daftar) ? daftar.filter(function (y) { return y && y.id === id; })[0] : null;
    return x ? { pesan: teks(x.pesan, 80) } : null;
  }
  // Alamat halaman menjadi tempat pengumuman dan id game.
  function letak(jalan) {
    var m = /^\/kolam\/([a-z0-9-]+)\//.exec(jalan);
    if (m) return m[1] === "admin" ? {} : { game: m[1] };
    return /^\/kolam\//.test(jalan) ? { tempat: "kolam" } : /^\/menu\//.test(jalan) ? { tempat: "menu" } : /^\/(index\.html)?$/.test(jalan) ? { tempat: "beranda" } : {};
  }
  var api = { pengumuman: pengumuman, segera: segera, tutup: tutup, letak: letak, TEMPAT: TEMPAT };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  var d = g.document, L = letak(g.location.pathname), C = g.KOLAM_CONFIG || g.KASIR_CONFIG || {}, URL_SB = C.supabaseUrl || "https://trqjrhgtvvfviwcdhccp.supabase.co", KUNCI = C.supabaseKey || "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr";
  function el(t, k, isi) { var e = d.createElement(t); if (k) e.className = k; if (isi) e.textContent = isi; return e; }
  function gambar(src, l, t) { var i = el("img"); i.src = src; i.alt = ""; i.width = l; i.height = t; return i; }
  function gaya() { if (d.getElementById("isi-gaya")) return; var s = el("link"); s.id = "isi-gaya"; s.rel = "stylesheet"; s.href = "/assets/isi.css?v=2"; d.head.appendChild(s); }
  // Sudahkah isi beranda digambar di layar? Catatan "paint" browser datang terlambat, jadi dipakai bingkai pertama yang memuat gambar ruko.
  var tampak = false;
  function tunggu() { if (d.querySelector(".hero")) tampak = true; else g.requestAnimationFrame(tunggu); }
  function pasangPengumuman(p) {
    var lama = d.getElementById("isi-pita"), rumah = L.tempat === "beranda", telat = lama ? lama.classList.contains("isi-atas") : rumah && tampak;
    // Beranda, pengumuman baru dimatikan: tempatnya jadi langit malam sampai halaman dibuka lagi, supaya isi tidak naik mendadak.
    if (lama && !p && rumah && !telat) { lama.textContent = ""; lama.className = "isi-langit"; lama.removeAttribute("id"); lama.removeAttribute("role"); return; }
    if (lama) lama.remove(); if (!p) return; gaya();
    var b = el("aside", "isi-pita isi-" + p.jenis); b.id = "isi-pita"; b.setAttribute("role", p.jenis === "gangguan" ? "alert" : "status"); b.appendChild(gambar("/assets/adegan/kucing-duduk.svg", 52, 52));
    var k = el("div"); k.appendChild(el("b", "", p.judul)); if (p.isi) k.appendChild(el("p", "", p.isi)); b.appendChild(k); d.body.insertBefore(b, d.body.firstChild);
    if (rumah) lipat(b, k, telat);
  }
  // Beranda: pita yang siap sebelum halaman tampil berada di atas isi. Yang datang terlambat menempati langit gambar ruko, jadi isi tidak terdorong. Teks yang tidak muat dibuka dengan satu ketukan.
  function lipat(b, k, telat) {
    var t = el("button", "isi-buka"); t.type = "button"; t.hidden = true; b.classList.add("isi-lipat"); if (telat) b.classList.add("isi-atas");
    function pasang(buka) { b.classList.toggle("isi-penuh", buka); t.setAttribute("aria-expanded", String(buka)); t.setAttribute("aria-label", buka ? "Ringkas pengumuman" : "Baca semua pengumuman"); }
    function ukur() { if (b.classList.contains("isi-penuh")) return; t.hidden = true; t.hidden = !Array.prototype.some.call(k.children, function (x) { return x.scrollHeight > x.clientHeight + 1; }); }
    pasang(false); t.addEventListener("click", function () { pasang(!b.classList.contains("isi-penuh")); ukur(); }); b.appendChild(t); ukur();
    g.addEventListener("resize", ukur); if (d.fonts && d.fonts.ready) d.fonts.ready.then(ukur);
  }
  // Menutupi game, bukan menghapusnya: permainan yang tersimpan tetap ada saat game dibuka lagi.
  function pasangTutup(x) {
    var lama = d.getElementById("isi-tutup"), app = d.getElementById("app");
    if (!x) { if (lama) { lama.remove(); if (app) app.inert = false; } return; }
    if (lama) return; gaya();
    var s = el("section", "isi-tutup"), a = el("a", "isi-tombol", "Pilih game lain"); s.id = "isi-tutup"; s.setAttribute("role", "alertdialog"); s.setAttribute("aria-labelledby", "isi-tutup-j");
    var h = el("h1", "", "Game ini istirahat dulu"); h.id = "isi-tutup-j"; a.href = "/kolam/?tab=game";
    s.appendChild(gambar("/assets/adegan/nyasar.svg", 312, 176)); s.appendChild(h); s.appendChild(el("p", "", x.pesan || "Lagi dibetulkan. Permainanmu yang tersimpan tetap aman.")); s.appendChild(a);
    if (app) app.inert = true; d.querySelectorAll("dialog[open]").forEach(function (y) { y.close(); }); d.body.appendChild(s); a.focus();
  }
  function ambil(fn, badan) {
    var c = g.AbortController ? new AbortController() : null; if (c) setTimeout(function () { c.abort(); }, 6000);
    return fetch(URL_SB + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: KUNCI, "content-type": "application/json" }, body: JSON.stringify(badan), signal: c ? c.signal : undefined }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function baca() { try { return JSON.parse(g.localStorage.getItem(SIMPAN)) || {}; } catch (e) { return {}; } }
  function simpan(x) { try { g.localStorage.setItem(SIMPAN, JSON.stringify(x)); } catch (e) {} }
  function pasangToko(isi) { var K = g.KOI_CONFIG, s = K && segera(isi, K.segeraBawaan); if (!K || s === K.segera) return; K.segera = s; d.dispatchEvent(new Event("koi-segera")); }
  function jalan() {
    if (L.game) {
      // Catatan lama tidak dipakai untuk menutup game: game yang sudah dibuka lagi tidak boleh tetap tertutup di HP yang sinyalnya buruk.
      var cek = function () { ambil("game_tutup_baca", {}).then(function (x) { pasangTutup(tutup(x, L.game)); }, function () {}); };
      cek(); d.addEventListener("visibilitychange", function () { if (!d.hidden) cek(); }); return;
    }
    if (!L.tempat) return;
    if (L.tempat === "beranda") g.requestAnimationFrame(tunggu);
    pasangPengumuman(pengumuman(baca(), L.tempat, Date.now()));
    ambil("isi_baca", { p_situs: "koi" }).then(function (x) { var isi = x && x.isi && typeof x.isi === "object" ? x.isi : {}; simpan(isi); if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", function () { pasangToko(isi); }); else pasangToko(isi); pasangPengumuman(pengumuman(isi, L.tempat, Date.now())); }, function () {});
  }
  jalan();
})(typeof window === "object" ? window : globalThis);
