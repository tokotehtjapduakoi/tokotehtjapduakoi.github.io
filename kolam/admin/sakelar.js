/* Admin: "Semua sakelar" (pemilik + 2 langkah). Satu daftar nyala/mati; mengubahnya di layar masing-masing, sekali ketuk dari sini.
   Server: kolam/sakelar-semua.sql. Menambah fitur = tambah satu baris di bawah + kuncinya di SQL (diuji _uji/test_sakelar_semua.py). */
(function (g) {
  "use strict";
  // [kunci, nama, tujuan]. "#tab:id" = di Admin, langsung ke tombolnya; selain itu halaman lain.
  var ATUR = "../../kasir/?dari=admin#atur", BOOTH = "../../booth/pemilik/", HARGA = "Harga dan pengaturan, ",
    BSKL = BOOTH + "#sakelar", DI_BOOTH = "Booth, Sakelar", STOK = "../../kasir/?dari=admin#stok", HITUNG = "Kasir, Stok, Hitung";
  var GRUP = [
    ["Darurat", "", [
      ["toko_buka", "Toko buka seperti biasa", ATUR, "Jam buka dan libur", "Libur"],
      ["web:online", "Terima pesanan online", ATUR, "Jam buka dan libur", "Ditutup"],
      ["booth_buka", "Booth terima tamu", BSKL, DI_BOOTH, "Ditutup"],
      ["web:game", "Semua game di Kolam", "#game-tutup", "", "Ada yang tutup"]]],
    ["Dilihat pelanggan", "", [
      ["web:pengumuman", "Pengumuman di website", "#isi:isw-ke-pengumuman"],
      ["esb_klaim", "Klaim nota ESB", "#nota:lg"],
      ["antrean_online", "Status antrean pesanan online", "#pelanggan:ao-aktif"],
      ["web:antrean_minuman", "Antrean minuman di TV", ATUR, "Antrean"],
      ["nota_email", "Nota lewat email", ATUR, "Nota WA dan email"],
      ["nota_wa", "Nota lewat WA", ATUR, "Nota WA dan email"],
      ["nota_antrean_aktif", "Nota: nomor antrean dan ajakan", "#pelanggan:ni-nota_antrean_aktif"],
      ["nota_booth_aktif", "Nota: ajakan iPadBooth", "#pelanggan:ni-nota_booth_aktif"],
      ["nota_ulasan_aktif", "Nota: ulasan Google", "#pelanggan:ni-nota_ulasan_aktif"],
      ["nota_story_aktif", "Nota: kartu Story", "#pelanggan:ni-nota_story_aktif"],
      ["nota_lagi_aktif", "Nota: pesan ini lagi", "#pelanggan:ni-nota_lagi_aktif"],
      ["nota_ramai_aktif", "Nota: pesan ramai-ramai", "#pelanggan:ni-nota_ramai_aktif"],
      ["nota_salah_aktif", "Nota: pesanan salah", "#pelanggan:ni-nota_salah_aktif"],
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
      ["web:b_foto", "Halaman foto tamu", BSKL, DI_BOOTH],
      ["web:b_email", "Kirim foto lewat email", BSKL, DI_BOOTH],
      ["web:b_tv", "TV karavan", BSKL, DI_BOOTH],
      ["web:b_kartu", "Kartu cetak", BSKL, DI_BOOTH],
      ["web:b_bingkai", "Semua bingkai", BSKL, DI_BOOTH, "Ada yang mati", "Menyala"],
      ["booth_tiket", "Tamu wajib punya tiket", BOOTH + "#atur", HARGA + "Cara bayar"],
      ["booth_qris", "Bayar QRIS di booth", BOOTH + "#atur", HARGA + "Cara bayar"],
      ["booth_poin", "Bayar pakai poin", BOOTH + "#atur", HARGA + "Cara bayar"],
      ["web:antrean_cetak", "Antrean cetak foto", ATUR, "Antrean"],
      ["booth_ultah", "Hadiah ulang tahun booth", BOOTH + "#ultah", "Booth, Hadiah ulang tahun"]]],
    ["Booth: alur dan kamera", "", [
      ["web:b_timer", "Hitungan waktu memilih", BSKL, DI_BOOTH],
      ["web:b_tambah", "Tombol tambah waktu", BSKL, DI_BOOTH],
      ["web:b_lebih", "Jepret lebih, lalu pilih", BSKL, DI_BOOTH],
      ["web:b_filter", "Filter warna", BSKL, DI_BOOTH],
      ["web:b_stiker", "Stiker", BSKL, DI_BOOTH],
      ["booth_terang", "Terangkan foto gelap", BSKL, DI_BOOTH],
      ["web:b_flash", "Flash layar", BSKL, DI_BOOTH],
      ["web:b_lensa", "Lensa dan suasana", BSKL, DI_BOOTH],
      ["web:b_mirror", "Foto dicerminkan", BSKL, DI_BOOTH],
      ["booth_video", "Video gerak", BSKL, DI_BOOTH],
      ["booth_gif", "GIF", BSKL, DI_BOOTH],
      ["web:b_tulisan", "Tulisan dan tanggal", BSKL, DI_BOOTH],
      ["web:b_inggris", "Pilihan bahasa Inggris", BSKL, DI_BOOTH]]],
    ["Dilihat karyawan", "", [
      ["esb_kasir", "Kasir mencatat nota ESB", "#nota:nm"],
      ["web:cek_barang", "Cek Barang", "../../kasir/cek-barang/pemilik.html#jadwal", "Cek Barang, Jadwal"],
      ["web:laporan_buka", "Wajib laporan bahan saat buka", STOK, HITUNG],
      ["web:laporan_tengah", "Hitung 2 bahan di tengah shift", STOK, HITUNG],
      ["web:laporan_tutup", "Wajib hitung stok saat tutup", STOK, HITUNG],
      ["pengumuman", "Pengumuman saat buka toko", ATUR, "Pengumuman"],
      ["web:google", "Masuk dengan Google di layar kerja", "#isi:isw-ke-google"],
      ["web:masuk_acc", "Karyawan harus disetujui dulu", ATUR, "Persetujuan masuk"],
      ["web:member_sebut", "Kasir mencari member dari 4 huruf email", ATUR, "Nota member"],
      ["web:member_scan", "Scan kartu member", ATUR, "Nota member"],
      ["web:nota_lama", "Cari nota lama di Kasir", ATUR, "Nota lama dan layar"],
      ["web:layar_nyala", "Layar Kasir tidak tidur", ATUR, "Nota lama dan layar"],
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
  var TAB = { nota: "Nota", pelanggan: "Pelanggan", member: "Member", mahjong: "Game, Mahjong", "game-tutup": "Game, Buka tutup", beranda: "Beranda", keuangan: "Keuangan", isi: "Isi Website" };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function tempat(b) { return b[2][0] === "#" ? TAB[b[2].slice(1).split(":")[0]] : (b[2] === ATUR ? "Kasir, Atur, " : "") + b[3]; }
  var LAMPION = '<svg viewBox="0 0 24 30" aria-hidden="true"><path class="tali" d="M12 0v5M12 24v6"/><ellipse class="kertas" cx="12" cy="14.500" rx="9.500" ry="8.500"/><path class="rusuk" d="M12 6v17M7 7.300c-2 4.500-2 10 0 14.400M17 7.300c2 4.500 2 10 0 14.400"/><path class="tutup" d="M8 5h8v2H8zM8 22h8v2H8z"/></svg>';
  function keadaan(b, v) {
    if (typeof v === "number") return [v > 0, v ? v + " menyala" : "Mati"];
    if (typeof v !== "boolean") return [null, "Belum terbaca"];
    return [v, v ? b[5] || (b[4] ? "Buka" : "Menyala") : b[4] || "Mati"];
  }
  function html(d) {
    var semua = 0, nyala = 0;
    var isi = GRUP.map(function (G, i) {
      return '<section class="card skl" aria-labelledby="skl-' + i + '"><h2 id="skl-' + i + '">' + G[0] + "</h2><ul>" + G[2].filter(function (b) { return b[0] !== "web:google" || b[0] in d; }).map(function (b) {
        var k = keadaan(b, d[b[0]]); semua++; if (k[0]) nyala++;
        return '<li><a href="' + esc(b[2]) + '" data-skl="' + b[0] + '" class="' + (k[0] ? "nyala" : k[0] === null ? "ragu" : i ? "" : "awas") + '">' + LAMPION + "<span><b>" + esc(b[1]) + "</b><small>" + esc(tempat(b)) + "</small></span><em>" + k[1] + '</em><i aria-hidden="true">›</i></a></li>';
      }).join("") + "</ul></section>";
    }).join("");
    return '<section class="skl-atas"><div><h2>Semua sakelar</h2><p><b>' + nyala + "</b> dari " + semua + ' menyala</p><p class="kecil">Ketuk satu baris untuk mengubahnya.</p></div><img src="../../assets/adegan/karavan.svg" alt="" width="390" height="230"></section>' + isi +
      '<details class="card skl-belum"><summary>Belum punya tombol (' + BELUM.length + ")</summary><ul>" + BELUM.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></details>";
  }
  // "web:" dibaca dari fungsi yang sudah dipakai layar masing-masing (setelan = sakelar Cek Barang). Belum dipasang = "Belum terbaca", baris lain tetap tampil.
  function muat(rpc, setelan) {
    var coba = function (f, a) { return rpc(f, a).catch(function () { return null; }); };
    return Promise.all([rpc("kk_sakelar_semua"), coba("game_tutup_baca", {}), coba("isi_baca", { p_situs: "koi" }), coba("pos_sakelar", {}),
      coba("booth_admin_overview", { p_days: 1 }), coba("pos_stok_setelan_hitung", { p: {} }), setelan().catch(function () { return null; }), coba("pos_nota_lama_atur", {}), coba("pos_masuk_atur", {}), coba("pos_member_atur", {}), coba("isi_draf", { p_situs: "koi" })]).then(function (h) {
      var d = Object.assign({}, h[0]), p = h[2] && ((h[2].isi || {}).pengumuman || {});
      var s = h[3] || {}, a = s.antrean || {};
      if (s.online) d["web:online"] = !s.online.ditutup;
      d["web:antrean_minuman"] = a.antrean_minuman; d["web:antrean_cetak"] = a.antrean_cetak;
      var b = (h[4] || {}).settings || {}, k = b.saklar, l = h[5] || {};
      // Sama dengan server (booth__saklar): kunci yang tidak ada = menyala.
      if (k) GRUP.forEach(function (G) { G[2].forEach(function (r) { if (!r[0].indexOf("web:b_")) d[r[0]] = k[r[0].slice(6)] !== false; }); });
      if (k) d["web:b_bingkai"] = !(k.bingkai || []).length;
      d["web:b_mirror"] = b.mirror; d["web:cek_barang"] = (h[6] || {}).nyala;
      d["web:laporan_buka"] = l.laporan_buka; d["web:laporan_tengah"] = l.laporan_tengah; d["web:laporan_tutup"] = l.laporan_tutup;
      var n = h[7] || {}; d["web:nota_lama"] = n.cari; d["web:layar_nyala"] = n.layar; d["web:masuk_acc"] = (h[8] || {}).nyala; d["web:member_sebut"] = (h[9] || {}).sebut; d["web:member_scan"] = (h[9] || {}).scan;
      if (Array.isArray(h[1])) d["web:game"] = !h[1].length;
      if (p) d["web:pengumuman"] = !!(p.nyala && p.judul && Date.parse(p.sampai) > Date.now());
      // Barisnya baru tampil sesudah isi/google-kerja.sql dipasang; sebelum itu tombolnya belum ada untuk dituju.
      var w = h[10]; if (w && (w.kolom || []).some(function (x) { return x.bagian === "masuk" && x.kolom === "google"; })) d["web:google"] = !(w.terbit && w.terbit.masuk && w.terbit.masuk.google === false);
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
