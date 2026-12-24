/* Bonus Semeja: kalau semua orang di meja online sudah klaim nota dalam 24 jam terakhir, meja memakai arena Semeja dan pesta di akhir permainan.
   Yang memutuskan server (kk_semeja di semeja.sql, baca saja), jawabannya hanya ya atau tidak untuk semeja. Tampilan saja, tidak membantu menang.
   Jawaban "tidak" dan semua kegagalan TIDAK ditampilkan: jangan menambah tulisan apa pun untuk keadaan itu, supaya tidak ada yang merasa ditagih.
   Belum dipasang di server, tamu, atau sinyal putus = permainan jalan seperti biasa.
   Pakai: GameSemeja.ajak(elemen, game, kode) di ruang tunggu · GameSemeja.meja(game, kode, ke) saat papan online dibuka (tanpa isi = matikan)
   · GameSemeja.pesta(kotak) saat kartu hasil tampil. Arena: kelas gm-semeja di body, warna --ar-* dan hiasannya di kosmetik.css. */
(function (g) {
  "use strict";
  var AJAKAN = "Semeja sudah klaim nota hari ini? Mejanya dapat pesta.";
  var ingat = {}, belum = false, meja = null;
  function tanya(game, kode, klien) {
    var sb = klien || (g.GameCap && g.GameCap.klien && g.GameCap.klien()); if (!sb || belum) return Promise.resolve(null);
    return Promise.resolve().then(function () { return sb.auth.getSession(); }).then(function (r) {
      if (!(r && r.data && r.data.session)) return null; // tamu: tidak bertanya ke server
      return sb.rpc("kk_semeja", { p_game: game, p_kode: kode }).then(function (h) {
        if (h.error) { if (h.error.code === "PGRST202" || h.error.code === "42883") belum = true; return null; }
        return h.data === true;
      });
    }).catch(function () { return null; });
  }
  // Promise<boolean>. Satu pertanyaan per permainan (ke = permainan ke berapa di ruang itu); yang gagal boleh ditanyakan lagi.
  function periksa(o) {
    var k = o.game + ":" + o.kode + ":" + (o.ke || 0);
    if (!ingat[k]) ingat[k] = tanya(o.game, o.kode, o.klien).then(function (h) { if (h === null) delete ingat[k]; return h === true; });
    return ingat[k];
  }
  function nyala(ya) {
    var b = document.body; if (b.classList.contains("gm-semeja") === ya) return;
    b.classList.toggle("gm-semeja", ya); g.dispatchEvent(new Event("gm-semeja")); // kosmetik.js melepas atau memasang lagi arena sendiri
  }
  function pasang(game, kode, ke) {
    var m = meja = game ? { game: game, kode: kode, ke: ke } : null;
    if (!m) { nyala(false); return Promise.resolve(false); }
    return periksa(m).then(function (ya) { if (meja === m) nyala(ya); return ya && meja === m; });
  }
  // Ajakan umum di ruang tunggu, sama untuk semua orang. Hanya kalau servernya memang sudah bisa memberi pesta.
  function ajak(sesudah, game, kode) {
    return tanya(game, kode).then(function (h) {
      if (h === null || !sesudah || !sesudah.isConnected || document.querySelector(".gm-semeja-ajak")) return;
      var p = document.createElement("p"); p.className = "gm-semeja-ajak"; p.textContent = AJAKAN; sesudah.after(p);
    });
  }
  var CUP = '<svg viewBox="0 0 40 48"><path d="M7 14h26l-3 29a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill="#F6EFDF" stroke="#1F2A25" stroke-width="2.5"/><path d="M9 22h22l-2 20a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z" fill="#C4763A"/><path d="M9 22h22l-.4 4.5c-7 2.500-14-2-21.200.5z" fill="#F3DDB5"/><path d="M4 16v-3a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v3z" fill="#C8322B" stroke="#1F2A25" stroke-width="2"/><path d="M22 11l4-9h6" fill="none" stroke="#1F2A25" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var LAMPION = '<svg viewBox="0 0 34 54"><path d="M17 0v7M17 43v10M13 44v6M21 44v6" stroke="#E9BE55" stroke-width="2"/><ellipse cx="17" cy="25" rx="16" ry="17" fill="#C8322B"/><ellipse cx="17" cy="25" rx="8.5" ry="17" fill="#F08A3C"/><ellipse cx="17" cy="25" rx="3" ry="17" fill="#FFD98A"/><path d="M10 6h14v4H10zM10 40h14v4H10z" fill="#E9BE55"/></svg>';
  // Pesta untuk semua orang di meja, menang atau kalah: cup bersulang di tengah layar, lampion naik, taburan emas. Sekali per kartu hasil.
  function pesta(kotak) {
    if (!kotak || !document.body.classList.contains("gm-semeja") || kotak.querySelector(".gm-semeja-kabar")) return false;
    var p = document.createElement("p"), tombol = kotak.querySelector(".btn"), R = g.GameRangka, i, s = "", e;
    p.className = "gm-semeja-kabar"; p.textContent = "Pesta semeja! Semua di meja ini sudah klaim nota.";
    if (tombol && tombol.parentNode === kotak) kotak.insertBefore(p, tombol); else kotak.appendChild(p);
    if (!R || R.ringan()) return true; // hemat gerak: kalimat dan arenanya saja
    for (i = 0; i < 14; i++) s += '<i class="gm-p-emas" style="--x:' + (i * 7.3 + 2) + "vw;--d:" + (i * 5 % 14) * 90 + "ms;--p:" + (i % 2 ? 1 : -1) * (240 + i * 20) + 'deg"></i>';
    for (i = 0; i < 6; i++) s += '<i class="gm-p-lampion" style="--x:' + (i * 17 + 4) + "vw;--d:" + (i * 3 % 6) * 170 + 'ms">' + LAMPION + '</i>';
    e = document.createElement("div"); e.className = "gm-pesta"; e.setAttribute("aria-hidden", "true");
    e.innerHTML = s + '<b class="gm-p-cup">' + CUP + '</b><b class="gm-p-cup gm-p-kanan">' + CUP + '</b><b class="gm-p-ting"></b>'; // isi dari kode ini, bukan data
    document.body.appendChild(e); setTimeout(function () { e.remove(); }, 4600);
    return true;
  }
  var api = { AJAKAN: AJAKAN, periksa: periksa, meja: pasang, ajak: ajak, pesta: pesta };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.GameSemeja = api;
})(typeof window !== "undefined" ? window : globalThis);
