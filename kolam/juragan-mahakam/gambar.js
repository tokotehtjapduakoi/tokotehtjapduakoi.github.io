/* Juragan Mahakam: semua gambar (SVG buatan sendiri) dan bentuk sungai. Isinya tetap dari kode, tidak pernah dari simpanan atau pemain. */
(function (g) {
  "use strict";
  var S = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  var T = 'fill="none" stroke="var(--sela,#FFFAEC)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  var IK = {
    /* lambang juragan */
    daun: '<path d="M12 15C6 15 2.500 11 2.500 5.500 8.500 5.500 12 9 12 15zM12 15c6 0 9.500-4 9.500-9.500C15.500 5.500 12 9 12 15zM12 8.500c-2-2.500-1.600-5.500 0-7.500 1.600 2 2 5 0 7.500z"/><path d="M12 13v9" ' + S + '/>',
    teko: '<path d="M6.500 9.500h9.500c3 2.500 3 8-.5 10.500h-8.500c-3.500-2.500-3.500-8-.5-10.500z"/><circle cx="11.200" cy="5.200" r="1.600"/><path d="M7.500 9.200a3.800 2.600 0 0 1 7.400 0M17.600 13l4-3.600v3.200M5 12H3.800a2.300 2.300 0 0 0 0 4.600h1.400" ' + S + '/>',
    cangkir: '<path d="M3.500 10h13.500v3.500a6.750 6.750 0 0 1-13.500 0z"/><path d="M17 11.500h1.300a2.400 2.400 0 0 1 0 4.800H16M2.500 22h15.500M8 3c-1.200 1.600 1.200 2.600 0 4.400M12.500 3c-1.200 1.600 1.200 2.600 0 4.400" ' + S + '/>',
    lampion: '<ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3M10 20.500v2M14 20.500v2" ' + S + '/>',
    /* tempat */
    dermaga: '<circle cx="12" cy="4.500" r="2.300" ' + S + '/><path d="M12 7v14M7.500 10.500h9M3.500 13.500c.5 5 4 7.500 8.500 7.500s8-2.500 8.500-7.500M2 15.500l1.500-2 2.200 1.300M22 15.500l-1.500-2-2.200 1.300" ' + S + '/>',
    kabar: '<path d="M4 3h13l3 3v15H4z"/><path d="M7.500 9h9M7.500 13h9M7.500 17h5" ' + T + '/>',
    kebun: '<path d="M2 21c1-4 4-6 6-6s5 2 6 6zM11 21c1-5 4-7 6-7 3 0 5 3 5 7z"/><path d="M12 12C8 12 6 9.500 6 6c4 0 6 2.500 6 6zM12 12c3.500 0 5.500-2.500 5.500-6-3.500 0-5.500 2.500-5.500 6zM12 6.500c-1.400-1.800-1.200-4 0-5.500 1.200 1.500 1.400 3.700 0 5.500z"/>',
    danau: '<path d="M4 12c2-6 9-7.500 13-4 1.500 1.200 2.500.8 4-.8-.2 2.300-.8 4-2.500 4.800-3 2.500-8 3-10.500 1.500L5.500 15z"/><circle cx="8" cy="10" r="1" fill="var(--sela,#FFFAEC)"/><path d="M2 18.500c2-1.500 3.500-1.500 5 0s3.500 1.500 5 0 3.500-1.500 5 0 3 1.500 5 0M6 22c2-1.200 3-1.200 4.500 0s3 1.200 4.500 0 2-1 3-.8" ' + S + '/>',
    pulau: '<path d="M2 20c2-4 6-5.500 10-5.500S20 16 22 20z"/><path d="M12.500 15c1-3.500.8-6-.5-9" ' + S + '/><path d="M12 6.500C9.500 3.500 6 4 4.500 7c2.800-.8 5-.6 7.500-.5zM12 6.500c2.500-3 6-2.500 7.500.5-2.800-.8-5-.6-7.500-.5zM12 6.500C11 3.500 12.500 1.500 15 1c-.6 2.200-1.300 3.800-3 5.500zM12 6.500c-2.500.5-3.800 2.200-3.800 4.500 1.800-1.200 3-2.500 3.800-4.500z"/>',
    jembatan: '<path d="M1.500 16.500h21M6 21V5M18 21V5M1.500 13C4 12 5.500 9 6 5c1.500 6 4 8 6 8s4.500-2 6-8c.5 4 2 7 4.500 8M9 12.500v4M12 13.500v3M15 12.500v4" ' + S + '/>',
    tepian: '<path d="M2.500 13.500h12M3.500 9.500h10M4.500 13.500V18M12.500 13.500V18M19 21V7" ' + S + '/><path d="M16 7h6l-1.300-4h-3.400z"/><path d="M2 21.500h20" ' + S + '/>',
    tenun: '<path d="M4 3h16v15H4z"/><path d="M8 3v15M12 3v15M16 3v15M4 7h16M4 11h16M4 15h16" ' + T + '/><path d="M5.500 18v4M9.500 18v4M14.500 18v4M18.500 18v4" ' + S + '/>',
    pagi: '<path d="M2.500 12.500h19L19 21H5z"/><path d="M7 15.500l.8 3M12 15.500v3M17 15.500l-.8 3" ' + T + '/><circle cx="8" cy="8.500" r="3"/><circle cx="14.500" cy="7.500" r="3.600"/><path d="M14.500 4c.3-1.500 1.300-2.300 2.800-2.500" ' + S + '/>',
    malam: '<path d="M2.500 10L5 4h14l2.500 6z"/><path d="M4 10v11h16V10M9 21v-6h6v6" ' + S + '/><circle cx="5.700" cy="12.500" r="1.700"/><circle cx="12" cy="12.500" r="1.700"/><circle cx="18.300" cy="12.500" r="1.700"/><path d="M8.500 4L7.500 10M15.500 4l1 6" ' + T + '/>',
    ketupat: '<path d="M12 2l8.500 8.500L12 19l-8.500-8.500z"/><path d="M7.700 6.300l8.500 8.500M10 4l8.500 8.500M5.500 8.500l8.500 8.500M16.300 6.300l-8.500 8.500M14 4l-8.500 8.500M18.500 8.500L10 17" ' + T + ' style="stroke-width:1"/><path d="M12 19c-1 1.500-2.500 2-4 3.500M12 19c1 1.500 2.500 2 4 3.500" ' + S + '/>',
    nelayan: '<path d="M12 2v9c0 5 0 9-4 9-3 0-4.500-2.500-3.800-5l2.800 1.500" ' + S + '/><path d="M21.500 9c-1.600-2-3.800-2.700-6-1.500.5 2.800.5 4.200 0 7 2.200 1.200 4.400.5 6-1.500l1.500 1.500v-7z"/>',
    bakau: '<path d="M12 2c4 0 7.500 2.500 7.500 5.500S16.500 12 12 12 4.500 10.500 4.500 7.500 8 2 12 2z"/><path d="M12 11v5M12 13c-3 .5-5.500 3-6 6M12 13c3 .5 5.500 3 6 6M12 15.500c-1.500 1-2.500 2.500-2.500 4M12 15.500c1.500 1 2.500 2.500 2.500 4M2 21.800c2-1.500 3.300-1.500 5 0 1.700 1.500 3.300 1.500 5 0 1.700-1.500 3.300-1.500 5 0 1.700 1.500 3 1.500 5 0" ' + S + '/>',
    delta: '<path d="M12 1.500V9M12 9C10 12 5 14 3 21M12 9c0 4-1 8-1 12.500M12 9c2 3 7 5 9 12M11.700 14c2 1.500 3.500 4 4 7.500" ' + S + ' style="stroke-width:2.600"/>',
    /* muatan */
    teh: '<path d="M4 8h16l-1.500 13h-13z"/><path d="M4 8l2-4h12l2 4" ' + S + '/><path d="M12 18c-3 0-4.500-2-4.500-4.500 3 0 4.500 2 4.500 4.500zM12 18c3 0 4.500-2 4.500-4.500-3 0-4.500 2-4.500 4.500z" fill="var(--sela,#FFFAEC)"/>',
    kain: '<path d="M3 6.500C3 4.500 4.500 3 6.500 3H18v15H6.500C4.500 18 3 19 3 20.500z"/><path d="M18 6.500h3V21H6.500c-2 0-3.500-1-3.500-2.500" ' + S + '/><path d="M6.500 6.500l2 2 2-2 2 2 2-2M6.500 11l2 2 2-2 2 2 2-2" ' + T + '/>',
    gula: '<path d="M8 6.500h8c4 4 5.500 8 4.500 12.500-.4 1.700-1.300 2.500-3 2.500h-11c-1.700 0-2.600-.8-3-2.500C2.500 14.500 4 10.500 8 6.500z"/><path d="M8 6.500C6.500 5 6.500 3.500 7.500 2h9c1 1.500 1 3-.5 4.500z"/><path d="M8.500 13h4v4h-4zM13.500 11h3.500v3.500h-3.500z" fill="var(--sela,#FFFAEC)"/>',
    ikan: '<path d="M2 12c3-5 9.500-6.500 14-1.500L21.500 6c-.6 4-.6 8 0 12L16 13.500C11.500 18.500 5 17 2 12z"/><circle cx="6.500" cy="11" r="1.200" fill="var(--sela,#FFFAEC)"/><path d="M10.500 9c1.200 2 1.200 4 0 6" ' + T + '/>',
    keping: '<circle cx="12" cy="12" r="10" fill="#F2B544" stroke="#6B4508" stroke-width="1.800"/><circle cx="12" cy="12" r="6.600" fill="none" stroke="#6B4508" stroke-width="1.300"/><path d="M12 7.600l4.400 4.400-4.400 4.400L7.600 12z" fill="#6B4508"/>',
    /* kabar */
    kabut: '<path d="M6.500 12a4.500 4.500 0 0 1 .5-9 6 6 0 0 1 11 2.500A3.700 3.700 0 0 1 17.500 12z"/><path d="M3 15.500h15M6 18.700h15M3 22h12" ' + S + '/>',
    gendang: '<path d="M4 7h16v10c0 2.500-3.500 4.500-8 4.500S4 19.500 4 17z"/><ellipse cx="12" cy="7" rx="8" ry="3" fill="var(--sela,#FFFAEC)" stroke="currentColor" stroke-width="1.600"/><path d="M4.500 10.500L9 20M9 10.500l6 10.500M15 10.500L9 21M19.500 10.500L15 20" ' + T + '/><path d="M3 1.500l5.500 4M21 1.500l-5.500 4" ' + S + '/>',
    ombak: '<path d="M1.500 17C5 17 6 5.500 13 5.500c5 0 7 4 6 7.500-1-2.500-3.500-3-5-1.500-1.800 1.800-.5 5.500 8.500 5.500V21h-21z"/>',
    wisata: '<path d="M1.500 15h21l-3 6h-15zM5 10h13v3.500H5zM8 5.500h8V9H8z"/><path d="M8 11.700h1.500M11.500 11.700H13M15 11.700h1.500M12 5.500V2l3.500 1.300L12 4.500" ' + S + ' style="stroke-width:1.300"/>',
    arus: '<path d="M2 7c3-3 6-3 9 0s6 3 9 0M2 13c3-3 6-3 9 0s6 3 9 0M2 19c3-3 6-3 9 0s6 3 9 0M17.500 5.500L21 6l-.5 3.500" ' + S + ' style="stroke-width:2.300"/>',
    angin: '<path d="M2 9h12a3.300 3.300 0 1 0-3-4.500M2 13h17a3.300 3.300 0 1 1-3 4.500M2 17h8a2.600 2.600 0 1 1-2.300 3.800" ' + S + ' style="stroke-width:2.300"/>',
    bocor: '<path d="M1.500 9h21l-4 8H5.500z"/><path d="M10 9l2 3-1.500 2 2 3" ' + T + '/><path d="M8 19.500c-1.200 1.500-1.200 3 0 3s1.200-1.500 0-3zM13 19.500c-1.200 1.500-1.200 3 0 3s1.200-1.500 0-3zM6 6l2-4M12 6V2M18 6l-2-4" ' + S + '/>',
    arisan: '<path d="M2.500 6h19v14h-19z"/><path d="M2.500 6l9.500 8 9.500-8" ' + T + '/><path d="M12 3.500V1M7.500 4L6 2M16.500 4L18 2" ' + S + '/>',
    pedagang: '<path d="M3 9h18v12H3z"/><path d="M8.500 9V6a3.500 3.500 0 0 1 7 0v3" ' + S + '/><path d="M12 18.500v-7M9 14l3-3 3 3" ' + T + ' style="stroke-width:2"/>',
    pesut: '<path d="M2 14C3 7 9 4 14 6c4.500 1.800 5 6 8 5-.5 3-2.500 4.500-5 4-2 3-5 4.500-7.500 4.500.6-1.500.4-2.500-.5-3.500-2.500 0-5-.5-7-2z"/><circle cx="6" cy="11.300" r="1.100" fill="var(--sela,#FFFAEC)"/><path d="M10 6C10 4 9 3 7.500 2.500M10 6c0-2 1-3 2.500-3.500" ' + S + '/>',
    palu: '<path d="M4 4h11l4 3v3h-4l-1-1H4z"/><path d="M8 9h3.500v13H8z"/>',
    dayung: '<path d="M4 4l12 12M20 4L8 16" ' + S + ' style="stroke-width:2.400"/><path d="M15 15c3-1 5 1 7 5-1 1-2 2-2 2-4-2-6-4-5-7zM9 15c-3-1-5 1-7 5 1 1 2 2 2 2 4-2 6-4 5-7z"/>'
  };
  document.body.insertAdjacentHTML("beforeend", '<svg class="jm-lambang" width="0" height="0" aria-hidden="true" focusable="false">' + Object.keys(IK).map(function (k) { return '<symbol id="jm-' + k + '" viewBox="0 0 24 24">' + IK[k] + "</symbol>"; }).join("") + "</svg>");
  function ikon(n, kelas) { return '<svg class="' + (kelas || "") + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#jm-' + n + '"/></svg>'; }
  function di(n, x, y, w, kelas) { return '<use class="' + (kelas || "") + '" href="#jm-' + n + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + w + '"/>'; }

  /* ---------- sungai: 24 titik di papan 400 x 400, lekuk Catmull-Rom tertutup ---------- */
  var SEL = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [1, 2], [1, 1], [2, 1], [2, 2], [2, 3], [3, 3], [3, 2], [3, 1], [4, 1], [4, 2], [4, 3], [5, 3], [5, 2], [5, 1], [5, 0], [4, 0], [3, 0], [2, 0], [1, 0]];
  var TITIK = SEL.map(function (c, i) { return [51 + 99.3 * c[1] + Math.sin(i * 2.3) * 6, 37 + 65.200 * c[0] + Math.cos(i * 1.900) * 1.500]; });
  var A = function (i) { return TITIK[(i + 24) % 24]; };
  function kendali(i) { var a = A(i - 1), b = A(i), c = A(i + 1), d = A(i + 2), k = .2; return [b, [b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k], [c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k], c]; }
  // titik di ruas i (dari perhentian i ke i + 1) pada t 0..1
  function letak(i, t) { var k = kendali(i), u = 1 - t, f = function (n) { return u * u * u * k[0][n] + 3 * u * u * t * k[1][n] + 3 * u * t * t * k[2][n] + t * t * t * k[3][n]; }; return [f(0), f(1)]; }
  var r1 = function (x) { return x.toFixed(1); };
  function garis(dari, n) { var s = "M" + r1(A(dari)[0]) + " " + r1(A(dari)[1]), i; for (i = 0; i < n; i++) { var k = kendali(dari + i); s += "C" + [k[1], k[2], k[3]].map(function (p) { return r1(p[0]) + " " + r1(p[1]); }).join(" "); } return s; }
  var DEKOR = [
    '<path d="M0 0l-6-9h3.500l-3-7L0-25l5.500 9h-3l3.500 7z"/><path d="M-1 0h2v4h-2z" class="jm-kayu"/>',                                  // Hulu: pohon
    '<path d="M-8-9L0-16l8 7z" class="jm-atap"/><path d="M-6-9H6V2H-6z"/><path d="M-2-4h4v6h-4z" class="jm-kayu"/>',                      // Kota: rumah
    '<path d="M-9-7L-6-14H6l3 7z" class="jm-atap"/><path d="M-7-7v9M7-7v9" class="jm-tiang"/><path d="M-7-2H7v4H-7z" class="jm-kayu"/>', // Pasar: tenda
    '<ellipse cx="0" cy="-10" rx="8" ry="6"/><path d="M0-6v3M0-4c-3 0-5 2-5.500 5M0-4c3 0 5 2 5.500 5M0-4v5" class="jm-tiang"/>'];         // Muara: bakau
  function papan() {
    var h = '<svg class="jm-sungai" viewBox="0 0 400 400" aria-hidden="true">', k, i, p;
    for (k = 0; k < 4; k++) h += '<path class="jm-tanah jm-k' + k + '" d="' + garis(k * 6, 5) + '"/>';
    h += '<path class="jm-tebing" d="' + garis(0, 24) + 'z"/><path class="jm-air" d="' + garis(0, 24) + 'z"/><path class="jm-kilau" d="' + garis(0, 24) + 'z"/>';
    for (i = 0; i < 24; i++) { // hiasan tepi sungai di tengah tiap ruas mendatar, sisi atas dan bawah berganti
      if (Math.abs(A(i)[1] - A(i + 1)[1]) > 20) continue;
      p = letak(i, .5); k = Math.floor(i / 6); h += '<g class="jm-hias jm-h' + k + '" transform="translate(' + r1(p[0]) + " " + r1(p[1] + (i % 2 ? -15 : 29)) + ') scale(.82)">' + DEKOR[k] + "</g>";
    }
    return h + "</svg>";
  }
  // empat lampion di ruas kawasan k, menyala saat kawasan ramai
  function lampionKawasan(k) { var h = "", j, p; for (j = 0; j < 5; j++) { p = letak(k * 6 + j, .5); h += '<i style="left:' + r1(p[0] / 4) + "%;top:" + r1(p[1] / 4) + "%;--j:" + j + '"></i>'; } return h; }

  /* ---------- lapak dan perahu (warna pemain = --p) ---------- */
  var OUT = 'stroke="#1F2A25" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"';
  function lapak(tingkat, lambang) {
    var h = '<svg class="jm-bangun" viewBox="0 0 48 46" aria-hidden="true">';
    if (tingkat === 1) h += '<path d="M10 16v14M38 16v14" ' + OUT + '/><path d="M8 28h32v9H8z" fill="#FFF3D6" ' + OUT + '/><circle cx="15" cy="39" r="4.500" fill="#8A5A3C" ' + OUT + '/><circle cx="33" cy="39" r="4.500" fill="#8A5A3C" ' + OUT + '/><path d="M5 17L10 7h28l5 10z" fill="var(--p)" ' + OUT + '/>';
    if (tingkat === 2) h += '<path d="M8 18h32v24H8z" fill="#FFF3D6" ' + OUT + '/><path d="M28 29h8v13h-8zM12 29h12v7H12z" fill="#8A5A3C" ' + OUT + '/><path d="M3 19L10 5h28l7 14z" fill="var(--p)" ' + OUT + '/>';
    if (tingkat === 3) h += '<path d="M6 20h36v23H6z" fill="#FFF3D6" ' + OUT + '/><path d="M20 30h8v13h-8zM9.500 30h7v7h-7zM31.500 30h7v7h-7z" fill="#8A5A3C" ' + OUT + '/><path d="M1.500 28l4-8h37l4 8z" fill="var(--p)" ' + OUT + '/><path d="M12 11h24v9H12z" fill="#FFF3D6" ' + OUT + '/><path d="M8 12l6-9h20l6 9z" fill="#F2B544" ' + OUT + '/><path d="M34 3V0" ' + OUT + '/>';
    return h + '<circle cx="24" cy="' + (tingkat === 3 ? 21 : 15) + '" r="8.500" fill="#FFFAEC" ' + OUT + '/><g style="color:var(--p)">' + di(lambang, 17.500, tingkat === 3 ? 14.500 : 8.500, 13) + "</g></svg>";
  }
  // Tiga set perahu dalam satu SVG (layar, ketinting beratap, perahu lampion); yang tampil dipilih kelas jm-set-* di juragan.css.
  function tanda(lambang, x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="10" fill="#FFFAEC" ' + OUT + '/><g style="color:var(--p)">' + di(lambang, x - 7.500, y - 7.500, 15) + "</g>"; }
  function perahu(lambang) {
    return '<svg viewBox="0 0 48 44" aria-hidden="true"><g class="jm-g1">' + perahuLayar(lambang) + '</g><g class="jm-g2"><path d="M38 31l9 8M44.500 41.500l3-4" ' + OUT + ' style="stroke-width:3"/><path d="M8 29V18M37 29V18" ' + OUT + ' style="stroke-width:2.500"/><path d="M4 20C6 7 15 5 22.500 5S39 7 41 20z" fill="#C98B3E" ' + OUT + '/><path d="M12 19c0-7 2-10 4-13M33 19c0-7-2-10-4-13" fill="none" stroke="#7A4E1C" stroke-width="1.800"/>' +
      '<path d="M0 25c6 4 10 4 16 4h27l1 5c-3 5-7 7-11 7H14C6 41 1 34 0 25z" fill="var(--p)" ' + OUT + '/><path d="M6 34h35" stroke="#FFFAEC" stroke-width="2"/>' + tanda(lambang, 22.500, 18) +
      '</g><g class="jm-g3"><path d="M7 31V3h17" fill="none" ' + OUT + ' style="stroke-width:3"/><path d="M27 1v4M27 31v5" stroke="#E9BE55" stroke-width="2.500"/><ellipse cx="27" cy="18" rx="17" ry="13.500" fill="var(--p)" ' + OUT + '/><path d="M16.500 8.500c-4 6-4 13 0 19M37.500 8.500c4 6 4 13 0 19" fill="none" stroke="#FFFAEC" stroke-width="1.500" opacity=".7"/><path d="M20 3.500h14v3H20zM20 29.500h14v3H20z" fill="#E9BE55" ' + OUT + '/>' + tanda(lambang, 27, 18) +
      '<path d="M1 30c4 3 8 4 13 4h20c5 0 9-1 13-4-1 8-6 13-12 13H13C7 43 2 38 1 30z" fill="var(--p)" ' + OUT + '/><path d="M6 37h36" stroke="#E9BE55" stroke-width="2.500" stroke-dasharray="1 5" stroke-linecap="round"/></g></svg>';
  }
  function perahuLayar(lambang) {
    return '<path d="M24 4v28" ' + OUT + ' style="stroke-width:2.500"/><path d="M26 4c13 4 17 13 15 23H26z" fill="#FFFAEC" ' + OUT + '/><path d="M22 9C13 13 9 20 8 27h14z" fill="var(--p)" ' + OUT + '/><path d="M2 29h44c-1 8-6 12-12 12H14C8 41 3 37 2 29z" fill="var(--p)" ' + OUT + '/><path d="M5 33.500h38" stroke="#FFFAEC" stroke-width="2"/><g style="color:var(--p)">' + di(lambang, 26, 11, 14.500) + "</g>";
  }
  var MATA = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]], 6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]] };
  function dadu(n) { return '<svg class="jm-dadu" viewBox="0 0 40 40" aria-hidden="true"><rect x="1.500" y="1.500" width="37" height="37" rx="9" fill="#FFFDF7" stroke="#1F2A25" stroke-width="2.500"/>' + (MATA[n] || []).map(function (c) { return '<circle cx="' + (10.500 + c[1] * 9.500) + '" cy="' + (10.500 + c[0] * 9.500) + '" r="3.700" fill="' + (n === 1 ? "#B3262E" : "#1F2A25") + '"/>'; }).join("") + "</svg>"; }

  g.JuraganGambar = { ikon: ikon, di: di, titik: TITIK, letak: letak, papan: papan, lampionKawasan: lampionKawasan, lapak: lapak, perahu: perahu, dadu: dadu };
})(window);
