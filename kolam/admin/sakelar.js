/* Admin: "Semua sakelar" (pemilik + 2 langkah). Satu daftar nyala/mati; mengubahnya di layar masing-masing, sekali ketuk dari sini.
   Server: kolam/sakelar-semua.sql. Menambah fitur = tambah satu baris di bawah + kuncinya di SQL (diuji _uji/test_sakelar_semua.py). */
(function (g) {
  "use strict";
  // [kunci, nama, tujuan]. "#tab:id" = di Admin, langsung ke tombolnya; selain itu halaman lain.
  var ATUR = "../../kasir/?dari=admin#atur", BOOTH = "../../booth/pemilik/", HARGA = "Harga dan pengaturan, ";
  var GRUP = [
    ["Darurat", "", [
      ["toko_buka", "Toko buka seperti biasa", ATUR, "Jam buka dan libur", "Libur"],
      ["web:online", "Terima pesanan online", ATUR, "Jam buka dan libur", "Ditutup"],
      ["booth_buka", "Booth terima tamu", BOOTH, HARGA + "Tutup booth", "Ditutup"],
      ["web:game", "Semua game di Kolam", "#isi:isw-ke-game", "", "Ada yang tutup"]]],
    ["Dilihat pelanggan", "", [
      ["web:pengumuman", "Pengumuman di website", "#isi:isw-ke-pengumuman"],
      ["esb_klaim", "Klaim nota ESB", "#nota:lg"],
      ["antrean_online", "Status antrean pesanan online", "#pelanggan:ao-aktif"],
      ["web:antrean_minuman", "Antrean minuman di TV", ATUR, "Antrean"],
      ["nota_email", "Nota lewat email", ATUR, "Nota WA dan email"],
      ["nota_wa", "Nota lewat WA", ATUR, "Nota WA dan email"],
      ["promo_aktif", "Mesin promo", "#pelanggan:promo-mesin"],
      ["sahabat_aktif", "Tingkat Sahabat Kolam", "#pelanggan:pl-sahabat_aktif"],
      ["misi_aktif", "Misi mingguan", "#pelanggan:pl-misi_aktif"],
      ["sambutan_kartu", "Kartu Kohaku member baru", "#member:pg-kartu"],
      ["ultah_voucher", "Voucher ulang tahun", "#member:pg-ulup"],
      ["kritik_aktif", "Kritik dan saran", "#pelanggan:pl-kritik_aktif"],
      ["ulasan_aktif", "Ajakan ulasan Google", "#pelanggan:pl-ulasan_aktif"],
      ["tahu_dari_aktif", "Tanya tahu Koi dari mana", "#pelanggan:pl-tahu_dari_aktif"],
      ["kabar_aktif", "Tanya izin kirim kabar", "#pelanggan:kabar-aktif"],
      ["mahjong", "Mahjong", "#mahjong:mj-on"],
      ["mahjong_hadiah", "Hadiah Mahjong", "#mahjong:mj-rw"]]],
    ["Booth foto", "", [
      ["booth_tiket", "Tamu wajib punya tiket", BOOTH, HARGA + "Cara bayar"],
      ["booth_qris", "Bayar QRIS di booth", BOOTH, HARGA + "Cara bayar"],
      ["booth_poin", "Bayar pakai poin", BOOTH, HARGA + "Cara bayar"],
      ["web:antrean_cetak", "Antrean cetak foto", ATUR, "Antrean"],
      ["booth_video", "Video gerak", BOOTH, HARGA + "Kamera dan hasil foto"],
      ["booth_gif", "GIF", BOOTH, HARGA + "Kamera dan hasil foto"],
      ["booth_terang", "Terang otomatis", BOOTH, HARGA + "Kamera dan hasil foto"],
      ["booth_ultah", "Hadiah ulang tahun booth", BOOTH, "Booth, Hadiah ulang tahun"]]],
    ["Dilihat karyawan", "", [
      ["esb_kasir", "Kasir mencatat nota ESB", "#nota:nm"],
      ["pengumuman", "Pengumuman saat buka toko", ATUR, "Pengumuman"],
      ["member_kasir", "Isian member di layar Bayar", ATUR, "Laci kas"],
      ["bonus", "Bonus omzet", ATUR, "Karyawan"],
      ["absen_hp", "Absen hanya dari HP yang disetujui", ATUR, "Karyawan"],
      ["absen_offline", "Absen tanpa sinyal", ATUR, "Karyawan"],
      ["pengingat_pulang", "Ingatkan absen pulang", ATUR, "Karyawan"]]],
    ["Hanya kamu", "", [
      ["kontrol", "Kontrol uang", "#beranda:bsl-b-nyala"],
      ["lap_tutup", "Email begitu toko tutup", "#beranda:bsl-s-tutup"],
      ["lap_harian", "Email tiap pagi", "#beranda:bsl-s-harian"],
      ["lap_bulanan", "Email rekap bulan", "#beranda:bsl-s-bulanan"],
      ["keu_tambahan", "Fitur tambahan Keuangan", "#keuangan"]]]];
  // Yang masih harus lewat Claude. Hapus barisnya begitu tombolnya ada.
  var BELUM = ["Kartu Tjap (cap kunjungan)", "Musik di website", "Saran pesan bareng di menu"];
  var TAB = { nota: "Nota", pelanggan: "Pelanggan", member: "Member", mahjong: "Mahjong", beranda: "Beranda", keuangan: "Keuangan", isi: "Isi Website" };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function tempat(b) { return b[2][0] === "#" ? TAB[b[2].slice(1).split(":")[0]] : (b[2] === ATUR ? "Kasir, Atur, " : "") + b[3]; }
  var LAMPION = '<svg viewBox="0 0 24 30" aria-hidden="true"><path class="tali" d="M12 0v5M12 24v6"/><ellipse class="kertas" cx="12" cy="14.500" rx="9.500" ry="8.500"/><path class="rusuk" d="M12 6v17M7 7.300c-2 4.500-2 10 0 14.400M17 7.300c2 4.500 2 10 0 14.400"/><path class="tutup" d="M8 5h8v2H8zM8 22h8v2H8z"/></svg>';
  function keadaan(b, v) {
    if (typeof v === "number") return [v > 0, v ? v + " menyala" : "Mati"];
    if (typeof v !== "boolean") return [null, "Belum terbaca"];
    return [v, v ? (b[4] ? "Buka" : "Menyala") : b[4] || "Mati"];
  }
  function html(d) {
    var semua = 0, nyala = 0;
    var isi = GRUP.map(function (G, i) {
      return '<section class="card skl" aria-labelledby="skl-' + i + '"><h2 id="skl-' + i + '">' + G[0] + "</h2><ul>" + G[2].map(function (b) {
        var k = keadaan(b, d[b[0]]); semua++; if (k[0]) nyala++;
        return '<li><a href="' + esc(b[2]) + '" data-skl="' + b[0] + '" class="' + (k[0] ? "nyala" : k[0] === null ? "ragu" : i ? "" : "awas") + '">' + LAMPION + "<span><b>" + esc(b[1]) + "</b><small>" + esc(tempat(b)) + "</small></span><em>" + k[1] + '</em><i aria-hidden="true">›</i></a></li>';
      }).join("") + "</ul></section>";
    }).join("");
    return '<section class="skl-atas"><div><h2>Semua sakelar</h2><p><b>' + nyala + "</b> dari " + semua + ' menyala</p><p class="kecil">Ketuk satu baris untuk mengubahnya.</p></div><img src="../../assets/adegan/karavan.svg" alt="" width="390" height="230"></section>' + isi +
      '<details class="card skl-belum"><summary>Belum punya tombol (' + BELUM.length + ")</summary><ul>" + BELUM.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></details>";
  }
  // "web:" dibaca dari fungsi yang juga dipakai website (isi/*.sql, kasir/menu-mandiri.sql). Belum dipasang = "Belum terbaca", baris lain tetap tampil.
  function muat(rpc) {
    var coba = function (f, a) { return rpc(f, a).catch(function () { return null; }); };
    return Promise.all([rpc("kk_sakelar_semua"), coba("game_tutup_baca", {}), coba("isi_baca", { p_situs: "koi" }), coba("pos_sakelar", {})]).then(function (h) {
      var d = Object.assign({}, h[0]), p = h[2] && ((h[2].isi || {}).pengumuman || {});
      var s = h[3] || {}, a = s.antrean || {};
      if (s.online) d["web:online"] = !s.online.ditutup;
      d["web:antrean_minuman"] = a.antrean_minuman; d["web:antrean_cetak"] = a.antrean_cetak;
      if (Array.isArray(h[1])) d["web:game"] = !h[1].length;
      if (p) d["web:pengumuman"] = !!(p.nyala && p.judul && Date.parse(p.sampai) > Date.now());
      return html(d);
    });
  }
  // Ketuk baris Admin: pindah tab, buka lipatannya, sorot tombolnya.
  function ikat(akar, pindah) {
    akar.querySelectorAll('a[data-skl][href^="#"]').forEach(function (a) {
      a.onclick = async function (e) {
        e.preventDefault(); var t = a.getAttribute("href").slice(1).split(":"); if (t[0] === "isi" && g.IsiAdmin) g.IsiAdmin.keDepan(); await pindah(t[0]);
        var el = t[1] && document.getElementById(t[1]); if (!el) return;
        for (var p = el.closest("details"); p; p = p.parentElement.closest("details")) p.open = true;
        var baris = el.closest("label") || el; baris.classList.add("skl-sorot"); baris.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true });
        setTimeout(function () { baris.classList.remove("skl-sorot"); }, 2600);
      };
    });
  }
  g.SakelarAdmin = { LAMPION: LAMPION, html: html, muat: muat, ikat: ikat };
})(window);
