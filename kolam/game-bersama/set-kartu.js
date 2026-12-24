/* Set kartu remi bersama untuk Cangkulan, Jendral, dan Solitaire: tampilan saja, terbuka dari cap belanja lewat GameKosmetik.
   Satu pilihan tersimpan (KUNCI) dipakai ketiganya. Pakai: grup: [arena, GameSetKartu.GRUP], lalu GameSetKartu.wajah(0|1|2, merah) di muka J, Q, K.
   Tiap set hanya mengisi variabel --gk-*; CSS game memakai var(--gk-xx, <nilai bawaan>), jadi set Dua Koi (tanpa variabel) = kartu lama persis.
   Alamat gambar di bawah dihitung dari halaman game (/kolam/<game>/). */
(function (g) {
  "use strict";
  var DAFTAR = [
    { id: "koi", nama: "Dua Koi", tingkat: "Bawaan", butuh: 0, efek: "Kartu krem bercap dua koi, berwajah cangkir, teko, dan lampion." },
    { id: "karavan", nama: "Karavan", tingkat: "Bagus", butuh: 3, efek: "Penarik teh, nyonya, dan juragan di jendela karavan. Punggungnya tegel merah." },
    { id: "pernis", nama: "Pernis Emas", tingkat: "Langka", butuh: 30, efek: "Tiga kucing hitam di depan bulan, berbingkai pernis hitam dan emas." }
  ];
  // Wajah J, Q, K tiap set. merah = hati atau wajik: latarnya ikut berganti supaya warna kartu cepat dikenali.
  function wajah(i, merah) {
    return ["karavan", "pernis"].map(function (s) { return '<svg class="gk-seni gk-' + s + (merah ? " gk-m" : "") + '" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#gk-' + s + i + '"/></svg>'; }).join("");
  }
  var GRUP = { kunci: "kk-set-kartu", awalan: "gk-s-", sebutan: "Set kartu", daftar: DAFTAR,
    contoh: function () { return '<b class="gk-mini gk-depan">' + wajah(2, true) + '<svg class="gk-lama" viewBox="0 0 24 24"><use href="#gk-lampion"/></svg><svg class="gk-huruf" viewBox="0 0 20 34"><path d="M4 3v13M14 3l-9 7 9 6" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M10 32C5 27 2 24.500 2 22a4 4 0 0 1 8-1.500A4 4 0 0 1 18 22c0 2.500-3 5-8 10z" fill="currentColor"/></svg></b><b class="gk-mini gk-pung"></b>'; } };
  var api = { DAFTAR: DAFTAR, GRUP: GRUP, wajah: wajah, ledak: ledak };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  g.GameSetKartu = api;

  /* Letusan kecil di tengah elemen el, digambar di dalam wadah: daun teh dan butir emas menyebar lalu hilang (0,65 dtk). Pemanggil yang memeriksa mode ringan.
     Efek Percik (terkunci cap) membuatnya lebih penuh. */
  function ledak(wadah, el) {
    var w = wadah.getBoundingClientRect(), r = el.getBoundingClientRect(), e = document.createElement("i"), n = document.body.classList.contains("gm-ef-percik") ? 20 : 9, i, s = "";
    for (i = 0; i < n; i++) { var a = 6.283 * (i + Math.random() * .5) / n, j = 34 + Math.random() * 30 + (n > 9 ? 18 : 0); s += '<b style="--x:' + Math.round(Math.cos(a) * j) + "px;--y:" + Math.round(Math.sin(a) * j) + "px;--r:" + Math.round(Math.random() * 360) + 'deg"></b>'; }
    e.className = "gk-ledak"; e.setAttribute("aria-hidden", "true"); e.style.left = r.left + r.width / 2 - w.left + "px"; e.style.top = r.top + r.height / 2 - w.top + "px"; e.innerHTML = s; wadah.appendChild(e); setTimeout(function () { e.remove(); }, 750);
  }

  /* ---------- gambar: semua buatan sendiri; dua koi merek selalu dari berkas aslinya ---------- */
  var T = ' stroke="#2A1712" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  var svg = function (isi, vb) { return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (vb || "0 0 100 140") + '" preserveAspectRatio="none">' + isi + "</svg>") + '")'; };
  function ulang(n, f) { for (var s = "", i = 0; i < n; i++) s += f(i); return s; }
  // jendela karavan: tenda belang, dinding, ambang bertegel wajik
  var TENDA = ulang(5, function (i) { return '<path d="M' + i * 20 + " 0h20v17a10 9 0 0 1-20 0z" + '" fill="' + (i % 2 ? "#FFF4DC" : "#C8322B") + '" stroke="#2A1712" stroke-width="2"/>'; });
  function tegel(y, n) { var w = 100 / n; return '<path d="M0 ' + y + 'h100v14H0z" fill="#FFF4DC" stroke="#2A1712" stroke-width="2"/>' + ulang(n, function (i) { return '<path d="M' + (i * w + w / 2) + " " + (y + 1.500) + "l" + w * .42 + " 5.500-" + w * .42 + " 5.500-" + w * .42 + '-5.500z" fill="' + ["#C8322B", "#1F7F78", "#E9A92E"][i % 3] + '"/>'; }); }
  var muka = function (kulit) { return '<path d="M48 82h16v14H48z" fill="' + kulit + '"/><ellipse cx="56" cy="70" rx="18" ry="19" fill="' + kulit + '"' + T + '/>'; };
  var mata = '<path d="M49 69v4M63 69v4" stroke="#2A1712" stroke-width="4" stroke-linecap="round"/>', pipi = '<path d="M44 77h.1M68 77h.1" stroke="#E2705A" stroke-width="6" stroke-linecap="round" opacity=".7"/>';
  var ORANG = [
    // J: penarik teh, teko kecil di atas mengalir ke gelas
    '<path d="M22 130c0-28 14-37 34-37s34 9 34 37z" fill="#C8322B"' + T + '/><path d="M44 95h24v35H44z" fill="#FFF4DC"' + T + "/>" + muka("#E9B27E") + '<path d="M37 60c-3-22 41-22 38 0z" fill="#FFF4DC"' + T + '/><path d="M37 60h38" stroke="#C8322B" stroke-width="5"/>' + mata + pipi + '<path d="M50 80q6 6 12 0" fill="none"' + T + "/>" +
      '<path d="M79 45c4 8 7 20 7 54" fill="none" stroke="#2A1712" stroke-width="9"/><path d="M79 45c4 8 7 20 7 56" fill="none" stroke="#D98A45" stroke-width="5"/><path d="M95 30c7-1 7 10 0 11" fill="none"' + T + '/><path d="M77 45l1-17 18-3-1 17z" fill="#E8EEF0"' + T + '/><path d="M76 96h20l-3 29H79z" fill="#D98A45"' + T + '/><path d="M78 98h16" stroke="#FFF4DC" stroke-width="6"/>',
    // Q: nyonya bersanggul bunga dengan teko tanah
    '<path d="M22 130c0-28 14-37 34-37s34 9 34 37z" fill="#FFF4DC"' + T + '/><path d="M42 95l14 25 14-25" fill="none" stroke="#C8322B" stroke-width="6"/><circle cx="56" cy="43" r="11" fill="#2A1712"/><ellipse cx="56" cy="65" rx="23" ry="22" fill="#2A1712"/>' + muka("#F0C08E") + '<path d="M38 66c4-14 14-16 18-16s14 2 18 16c-8-2-14-6-18-11-4 5-10 9-18 11z" fill="#2A1712"/>' + mata + pipi + '<path d="M51 80q5 5 10 0-5-3-10 0z" fill="#C8322B"/>' +
      '<g fill="#E8483C" stroke="#2A1712" stroke-width="1.500"><circle cx="75" cy="46" r="5"/><circle cx="83" cy="51" r="5"/><circle cx="80" cy="60" r="5"/><circle cx="71" cy="60" r="5"/><circle cx="68" cy="51" r="5"/></g><circle cx="75" cy="53" r="4.500" fill="#F2B544"/>' +
      '<path d="M66 106h22c8 6 8 16 2 22H64c-6-6-6-16 2-22z" fill="#B5622B"' + T + '/><path d="M68 106q9-10 18 0z" fill="#D98A45"' + T + '/><path d="M62 118l-13-10" fill="none" stroke="#2A1712" stroke-width="7" stroke-linecap="round"/>',
    // K: juragan berkopiah dan berkumis, lampion tergantung di jendelanya
    '<path d="M22 130c0-28 14-37 34-37s34 9 34 37z" fill="#1F5A40"' + T + '/><path d="M48 95l8 12 8-12z" fill="#FFF4DC"' + T + '/><path d="M56 112h.1M56 122h.1" stroke="#F2B544" stroke-width="6" stroke-linecap="round"/>' + muka("#DDA26C") + '<path d="M36 61l3-23c10-5 24-5 34 0l3 23z" fill="#1F1A17"' + T + '/><path d="M37 56h38" stroke="#F2B544" stroke-width="5"/>' + mata + '<path d="M56 78c-4-4-12-3-16 3 6 3 13 2 16-1 3 3 10 4 16 1-4-6-12-7-16-3z" fill="#2A1712"/>' +
      '<path d="M88 10v24M88 58v9" stroke="#2A1712" stroke-width="3"/><ellipse cx="88" cy="46" rx="10" ry="12" fill="#E8483C"' + T + '/><path d="M82 35h12M82 57h12" stroke="#F2B544" stroke-width="4"/>'
  ];
  // kucing hitam di depan bulan
  var AWAN = '<path d="M62 24c0-7 9-9 12-4 4-5 13-2 12 4 6 0 6 7 0 7H60c-6 0-5-7 2-7z" fill="none" stroke="#D9A52E" stroke-width="2.500"/>', OMBAK = ulang(6, function (i) { var x = i * 20; return '<path d="M' + (x - 10) + " 137a10 10 0 0 1 20 0M" + (x - 5) + ' 137a5 5 0 0 1 10 0" fill="#17110E" stroke="#D9A52E" stroke-width="2.200"/>'; });
  var KUCING = '<path d="M28 133c0-26 10-34 26-34s26 8 26 34z" fill="#17110E"/><path d="M78 128c14 0 16-14 10-22" fill="none" stroke="#17110E" stroke-width="8" stroke-linecap="round"/><path d="M33 78L31 50l17 13h12l17-13-2 28c4 14-7 25-21 25S29 92 33 78z" fill="#17110E" stroke="#17110E" stroke-width="3" stroke-linejoin="round"/><path d="M36 67l-1-9 7 6zM72 67l1-9-7 6z" fill="#8E2B2B"/>';
  var MATA = '<ellipse cx="44" cy="80" rx="6" ry="7" fill="#FFD76A"/><ellipse cx="64" cy="80" rx="6" ry="7" fill="#FFD76A"/><path d="M44 76v8M64 76v8" stroke="#17110E" stroke-width="3.500" stroke-linecap="round"/>', MONCONG = '<path d="M51 88h6l-3 3z" fill="#F28B7B"/><path d="M36 90l-13-2M36 94l-12 3M72 90l13-2M72 94l12 3" stroke="#FFF6DD" stroke-width="1.800" stroke-linecap="round"/>', KALUNG = '<path d="M36 102q18 10 36 0" fill="none" stroke="#E8483C" stroke-width="6" stroke-linecap="round"/>';
  var HEWAN = [
    KALUNG + '<path d="M36 104l-9 14 13-5z" fill="#E8483C"/>' + '<path d="M56 113h26v7a11 10 0 0 1-22 0z" fill="#FFF6DD" stroke="#17110E" stroke-width="2.500"/><path d="M82 115h3a5 5 0 0 1 0 9h-4M64 107c-3-4 3-5 0-9M73 107c-3-4 3-5 0-9" fill="none" stroke="#FFF6DD" stroke-width="2.800" stroke-linecap="round"/>',
    '<path d="M38 73l-5-4M70 73l5-4" stroke="#FFD76A" stroke-width="2.500" stroke-linecap="round"/><path d="M38 103q16 9 32 0" fill="none" stroke="#FFF6DD" stroke-width="5" stroke-linecap="round" stroke-dasharray=".1 7"/><g fill="#FFF6DD" stroke="#8E2B2B" stroke-width="1.200"><circle cx="71" cy="47" r="5.500"/><circle cx="80" cy="53" r="5.500"/><circle cx="77" cy="63" r="5.500"/><circle cx="66" cy="63" r="5.500"/><circle cx="63" cy="53" r="5.500"/></g><circle cx="71.500" cy="56" r="4.500" fill="#E8483C"/>' +
      '<path d="M66 128L48 111a26 26 0 0 1 36 0z" fill="#E8483C" stroke="#FFD76A" stroke-width="2.500" stroke-linejoin="round"/><path d="M66 127l-8-21M66 127l8-21" stroke="#FFD76A" stroke-width="2"/>',
    '<path d="M36 60L31 36l13 10 10-16 10 16 13-10-5 24z" fill="#FFD76A" stroke="#17110E" stroke-width="2.500" stroke-linejoin="round"/><circle cx="54" cy="51" r="4.500" fill="#E8483C"/><path d="M42 53h.1M66 53h.1" stroke="#1F7F78" stroke-width="6" stroke-linecap="round"/>' + KALUNG + '<circle cx="54" cy="111" r="7" fill="#FFD76A" stroke="#17110E" stroke-width="2"/><path d="M54 110v6" stroke="#17110E" stroke-width="2.500"/>'
  ];
  document.body.insertAdjacentHTML("beforeend", '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' +
    '<symbol id="gk-lampion" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.500" ry="7"/><path d="M12 1v3M8.500 4.500h7M8.500 19.500h7M12 20v3" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></symbol>' +
    ORANG.map(function (o, i) { return '<symbol id="gk-karavan' + i + '" viewBox="0 0 100 140"><path d="M0 0h100v140H0z" fill="var(--gk-latar)"/><path d="M0 50h100M0 78h100M0 106h100" stroke="#2A1712" stroke-width="1.500" opacity=".22"/><g transform="translate(9.500 9.500) scale(.92)">' + o + "</g>" + TENDA + tegel(127, 6) + "</symbol>"; }).join("") +
    HEWAN.map(function (o, i) { return '<symbol id="gk-pernis' + i + '" viewBox="0 0 100 140"><path d="M0 0h100v140H0z" fill="#17110E"/><path d="M5 5h90v130H5z" fill="none" stroke="#D9A52E" stroke-width="2.500"/>' + AWAN + '<circle cx="60" cy="86" r="37" fill="var(--gk-latar)" stroke="#FFD76A" stroke-width="3"/>' + '<g transform="translate(13 15) scale(.88)">' + KUCING + MATA + MONCONG + o + "</g>" + OMBAK + "</symbol>"; }).join("") + "</svg>");

  var KOI = "url(../../assets/koi/dua-koi.webp) center/", GAYA = document.createElement("style");
  var UBIN = ulang(35, function (i) { var x = i % 5 * 20, y = Math.floor(i / 5) * 20; return '<path d="M' + x + " " + y + 'h20v20h-20z" fill="' + ((i % 5 + Math.floor(i / 5)) % 2 ? "#B3262E" : "#8E1F22") + '"/><path d="M' + (x + 10) + " " + (y + 2) + 'l8 8-8 8-8-8z" fill="none" stroke="#F0C35A" stroke-width="1.600"/><circle cx="' + (x + 10) + '" cy="' + (y + 10) + '" r="2.600" fill="#FFF4DC"/>'; });
  var SISIK = ulang(66, function (i) { var b = Math.floor(i / 6), x = i % 6 * 20 + b % 2 * 10 - 5, y = 12 + b * 13; return '<path d="M' + (x - 10) + " " + y + "a10 10 0 0 1 20 0M" + (x - 5) + " " + y + 'a5 5 0 0 1 10 0" fill="#17110E" stroke="#B98A22" stroke-width="1.500"/>'; });
  GAYA.textContent = `
.gk-s-koi{--gk-muka:initial;--gk-wajah:initial;--gk-cap:initial;--gk-co:initial;--gk-cow:initial;--gk-cor:initial;--gk-asli:initial;--gk-karavan:none;--gk-pernis:none;--gk-tab:initial;--gk-tabr:initial;--gk-tabs:initial;--gk-x:initial;--gk-cl:initial;--gk-cr:initial;--gk-cb:initial;--gk-ir:initial;--gk-ib:initial;--gk-iw:initial;--gk-slc:initial;--gk-slb:initial;--gk-sll:initial;--gk-slib:initial;--gk-sliw:initial;--gk-garis:initial;--gk-pung:initial;--gk-pungb:initial;--gk-chip:initial;--gk-chipg:initial}
.gk-s-karavan,.gk-s-pernis{--gk-asli:none;--gk-co:1;--gk-cow:0;--gk-cor:.35;--gk-garis:none;--gk-tabr:#B9B7AC;--gk-cl:29%;--gk-cr:3%;--gk-ir:14%;--gk-iw:46%;--gk-slc:11%;--gk-sll:25%;--gk-sliw:50%}
.gk-s-karavan{--gk-karavan:block;--gk-pernis:none;--gk-wajah:#FFF9EA;--gk-tab:#FFF9EA;--gk-tabs:0 0 0 2px #FFF9EA,0 0 0 3.500px #2A1712;--gk-cb:14%;--gk-ib:21.500%;--gk-slb:12%;--gk-slib:27cqw;
--gk-muka:${svg(tegel(126, 6) + '<path d="M1.500 1.500h97v137h-97z" fill="none" stroke="#C8322B" stroke-width="3"/>')} 0 0/100% 100% no-repeat #FFF9EA;
--gk-cap:${svg('<circle cx="50" cy="50" r="47" fill="#fff" stroke="#1F7F78" stroke-width="5"/><circle cx="50" cy="50" r="37" fill="none" stroke="#E9A92E" stroke-width="5" stroke-dasharray="4 7.620"/>', "0 0 100 100")} center/contain no-repeat;
--gk-pung:${KOI}74% no-repeat,${svg(UBIN + '<circle cx="50" cy="70" r="38" fill="#0E4D32" stroke="#FFF4DC" stroke-width="4"/>')} 0 0/100% 100% no-repeat #B3262E;--gk-pungb:inset 0 0 0 2px #FFF4DC;--gk-chip:#B3262E;--gk-chipg:#FFF4DC}
.gk-s-pernis{--gk-karavan:none;--gk-pernis:block;--gk-x:4.500px;--gk-wajah:#17110E;--gk-tab:#FFF3D0;--gk-tabs:0 0 0 2px #FFF3D0,0 0 0 3.500px #D9A52E;--gk-cb:4%;--gk-ib:12%;--gk-slb:5%;--gk-slib:18cqw;
--gk-muka:${svg('<path d="M0 0h100v140H0z" fill="#17110E"/><path d="M4 4h92v132H4z" fill="#FFF3D0" stroke="#D9A52E" stroke-width="3"/><path d="M70 4h26v26a26 26 0 0 1-26-26z" fill="#17110E" stroke="#D9A52E" stroke-width="2.500"/><path d="M80 5a16 16 0 0 0 15 15" fill="none" stroke="#D9A52E" stroke-width="2"/><path d="M4 110a26 26 0 0 1 26 26H4z" fill="#17110E" stroke="#D9A52E" stroke-width="2.500"/><path d="M5 121a16 16 0 0 1 15 14" fill="none" stroke="#D9A52E" stroke-width="2"/>')} 0 0/100% 100% no-repeat #FFF3D0;
--gk-cap:${svg('<path d="M31 3h38l28 28v38L69 97H31L3 69V31z" fill="#F6DC93" stroke="#B98A22" stroke-width="5"/><path d="M34 11h32l23 23v32L66 89H34L11 66V34z" fill="none" stroke="#17110E" stroke-width="2"/>', "0 0 100 100")} center/contain no-repeat;
--gk-pung:${KOI}72% no-repeat,${svg('<path d="M0 0h100v140H0z" fill="#17110E"/>' + SISIK + '<circle cx="50" cy="70" r="38" fill="#17110E" stroke="#FFD76A" stroke-width="3"/>')} 0 0/100% 100% no-repeat #17110E;--gk-pungb:inset 0 0 0 2px #E9BE55;--gk-chip:#17110E;--gk-chipg:#FFD76A}
.gk-seni{position:absolute;inset:0;width:100%;height:100%;border-radius:4px;--gk-latar:#2F9187}
.gk-seni.gk-m{--gk-latar:#F0B83C}
.gk-pernis{--gk-latar:#E9BE55}.gk-pernis.gk-m{--gk-latar:#C8322B}
:is(.ck-muka,.jd-muka,.sl-muka,.gk-mini) .gk-karavan{display:var(--gk-karavan,none)}
:is(.ck-muka,.jd-muka,.sl-muka,.gk-mini) .gk-pernis{display:var(--gk-pernis,none)}
.gm-kos-contoh .gk-mini{position:relative;aspect-ratio:5/7;border:1.500px solid #1F2A25;border-radius:4px;overflow:hidden}
.gk-depan{background:var(--gk-wajah,#FBF0CF);color:#B3262E}
.gm-kos-contoh .gk-lama{display:var(--gk-asli,block);position:absolute;right:4%;bottom:5%;width:62%;fill:currentColor}
.gm-kos-contoh .gk-huruf{position:absolute;left:1px;top:1px;width:34%;padding:1px;border-radius:2px;background:var(--gk-tab,none)}
.gk-pung{background:var(--gk-pung,url(../../assets/koi/dua-koi.webp) center/86% no-repeat #08301F);box-shadow:var(--gk-pungb,inset 0 0 0 2px #C9A24B)}
.gk-ledak{position:absolute;z-index:6;pointer-events:none}
.gk-ledak b{position:absolute;left:-6px;top:-6px;width:12px;height:12px;border-radius:0 80%;background:#8FBF5A;box-shadow:0 0 0 1px #24401A;opacity:0;animation:gk-ledak .65s cubic-bezier(.16,1,.3,1) both}
.gk-ledak b:nth-child(even){width:9px;height:9px;border-radius:50%;background:#FFD76A;box-shadow:0 0 0 1px #7A4F0C}
.gm-ef-percik .gk-ledak b:nth-child(3n){background:#E8483C;box-shadow:0 0 0 1px #FFF4DC}
@keyframes gk-ledak{0%{opacity:1;transform:scale(.3)}60%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--r)) scale(1.1)}}
@media (prefers-reduced-motion:reduce){.gk-ledak{display:none}}`;
  document.head.appendChild(GAYA);
})(typeof window !== "undefined" ? window : globalThis);
