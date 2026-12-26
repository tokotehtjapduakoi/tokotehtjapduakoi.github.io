/* Pintu masuk game yang memakai akun Kolam Koi: satu adegan meja kedai + tombol daftar dan masuk.
   Pakai: PintuKolam.isi({ judul, teks, benda: PintuKolam.ubin([...]) atau PintuKolam.kartu([...]), lain })
   judul, teks, lain = HTML dari kode, bukan dari pemain. */
(function (g) {
  "use strict";
  var LAMPION = '<path d="M0-60V-15" stroke="#C9A24B" stroke-width="2"/><circle cy="4" r="42" fill="url(#pg-cahaya)"/><rect x="-9" y="-19" width="18" height="6" fill="#C9A24B" stroke="#1F2A25" stroke-width="1.5"/><ellipse cy="4" rx="21" ry="19" fill="#C4302B" stroke="#1F2A25" stroke-width="2.5"/><path d="M-9-12Q-14 4-9 20M9-12Q14 4 9 20M0-14V22" fill="none" stroke="#7A1F2B" stroke-width="2"/><rect x="-9" y="21" width="18" height="6" fill="#C9A24B" stroke="#1F2A25" stroke-width="1.5"/><path d="M-4 27v12M0 27v15M4 27v12" stroke="#E2B04A" stroke-width="2"/>';
  var LATAR = '<svg class="pg-latar" viewBox="0 0 390 270" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><radialGradient id="pg-cahaya"><stop offset="0" stop-color="#FFB95E" stop-opacity=".55"/><stop offset="1" stop-color="#FFB95E" stop-opacity="0"/></radialGradient><pattern id="pg-ubinlantai" width="20" height="20" patternUnits="userSpaceOnUse"><path fill="#F6EFDF" d="M0 0h20v20H0z"/><path fill="#0E4D32" d="M0 0h10v10H0zM10 10h10v10H10z"/></pattern></defs>' +
    '<path fill="#0A3323" d="M-60 0h510v270H-60z"/><g fill="#F6EFDF" opacity=".7"><circle cx="30" cy="22" r="1.5"/><circle cx="150" cy="16" r="1.3"/><circle cx="262" cy="30" r="1.5"/><circle cx="350" cy="14" r="1.3"/><circle cx="196" cy="48" r="1.2"/></g>' +
    '<g transform="translate(0 -8)"><g stroke="#1F2A25" stroke-width="2.5" stroke-linejoin="round"><path stroke-width="4" d="M118 142H92"/><path fill="#6E1C26" d="M118 78h154v74H118z"/><path fill="none" stroke="#C9A24B" stroke-width="2" d="M123 84h144v63H123z"/><path fill="#0E4D32" d="M112 78l8-14h150l8 14z"/><path fill="#F4B860" d="M134 90h122v34H134z"/><path fill="#C9A24B" d="M128 124h134v6H128z"/></g><g fill="#0E4D32" stroke="#1F2A25" stroke-width="1.5"><path d="M146 104h11v18h-11zM163 104h11v18h-11zM216 104h11v18h-11zM233 104h11v18h-11z"/></g><text x="195" y="145" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="11" letter-spacing="2" fill="#F6EFDF">TOKO TEH</text><g stroke="#1F2A25" stroke-width="2.5"><circle cx="146" cy="158" r="13" fill="#1F2A25"/><circle cx="146" cy="158" r="6" fill="#D8C9A2"/><circle cx="244" cy="158" r="13" fill="#1F2A25"/><circle cx="244" cy="158" r="6" fill="#D8C9A2"/></g></g>' +
    '<path fill="none" stroke="#C9A24B" stroke-width="1.5" d="M-60 20Q60 62 195 34T450 26"/><g fill="#FFD98A"><circle cx="20" cy="42" r="3.5"/><circle cx="110" cy="47" r="3.5"/><circle cx="165" cy="39" r="3.5"/><circle cx="225" cy="30" r="3.5"/><circle cx="285" cy="28" r="3.5"/><circle cx="372" cy="30" r="3.5"/></g>' +
    '<g transform="translate(58 94)"><g class="pg-lampion">' + LAMPION + '</g></g><g transform="translate(332 88)"><g class="pg-lampion b">' + LAMPION + "</g></g>" +
    '<path fill="#8E5A34" stroke="#1F2A25" stroke-width="2.5" d="M-60 172h510v80H-60z"/><path stroke="#6F4325" stroke-width="2" fill="none" d="M-60 192h510M-60 214h510M-60 234h510"/><path fill="url(#pg-ubinlantai)" stroke="#1F2A25" stroke-width="2.5" d="M-60 252h510v22H-60z"/>' +
    '<g transform="translate(300 184) scale(.72)" stroke="#1F2A25" stroke-width="2.5" stroke-linejoin="round"><ellipse cy="1" rx="25" ry="5" fill="#5E3A20" stroke="none"/><path fill="#C98B52" d="M-15-46h30L11 0h-22z"/><path fill="#F6E3C0" stroke="none" d="M-13.500-45h27l-1 9h-25z"/><path fill="none" d="M15-36q14 0 11 13t-14 9"/></g></svg>';
  var LAMBANG = {
    s: '<path d="M12 2C9 7 3 10 3 15a4.5 4.5 0 0 0 8 2.600c-.2 2-.9 3.400-2 4.400h6c-1.100-1-1.800-2.400-2-4.400A4.500 4.500 0 0 0 21 15c0-5-6-8-9-13z"/>',
    h: '<path d="M12 21.500C6 16.500 2 12.600 2 8.400a5.200 5.200 0 0 1 10-2 5.200 5.200 0 0 1 10 2c0 4.200-4 8.100-10 13.100z"/>',
    w: '<path d="M12 2l8 10-8 10-8-10z"/>',
    k: '<circle cx="12" cy="7" r="4.600"/><circle cx="6.500" cy="14" r="4.600"/><circle cx="17.500" cy="14" r="4.600"/><path d="M11 13h2l2 9H9z"/>'
  };
  function benda(daftar, gambar) {
    var n = daftar.length;
    return daftar.map(function (x, i) { return gambar(x, i, i - (n - 1) / 2); }).join("");
  }
  // ubin mahjong: kode wajah dari ../mahjong/ubin.js, "x" = tertutup
  function ubin(daftar) {
    return benda(daftar, function (f, i, t) {
      return '<span class="pg-ubin' + (f === "x" ? " tutup" : "") + '" style="--i:' + i + ";--r:" + (t * 2.5) + "deg;--y:" + (i % 2 ? -10 : 0) + 'px">' + (f === "x" ? "" : g.MjUbin.wajah(f)) + "</span>";
    });
  }
  // kartu: "Kh" = King hati (s sekop, h hati, w wajik, k keriting)
  function kartu(daftar) {
    return benda(daftar, function (c, i, t) {
      var l = c.slice(-1), a = c.slice(0, -1), w = l === "h" || l === "w" ? "#B3262E" : "#1F2A25";
      return '<span class="pg-kartu" style="--i:' + i + ";--r:" + (t * 9) + "deg;--y:" + (t * t * 5) + 'px"><svg viewBox="0 0 50 70" aria-hidden="true" fill="' + w + '"><text x="10" y="18" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="16">' + a + '</text><g transform="translate(5 21) scale(.42)">' + LAMBANG[l] + '</g><g transform="translate(13 27) scale(1.2)">' + LAMBANG[l] + "</g></svg></span>";
    });
  }
  function isi(o) {
    // sesudah masuk, Kolam mengantar kembali ke game ini (kolam/masuk-google.js memeriksa alamatnya)
    var asal = "kembali=" + encodeURIComponent(location.pathname + (/^\?[\w=&.-]*$/.test(location.search) ? location.search : ""));
    return '<div class="pg"><div class="pg-adegan" aria-hidden="true">' + LATAR + '<div class="pg-benda">' + o.benda + "</div></div><h2>" + o.judul + "</h2>" + o.teks +
      '<div class="pg-aksi"><a class="btn gold" href="../?daftar=1&amp;' + asal + '">Daftar gratis</a><a class="btn ghost" href="../?tab=game&amp;' + asal + '">Sudah punya akun? Masuk</a>' + (o.lain || "") + "</div></div>";
  }
  g.PintuKolam = { isi: isi, ubin: ubin, kartu: kartu };
})(window);
