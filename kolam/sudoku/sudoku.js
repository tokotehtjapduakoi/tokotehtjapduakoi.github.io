/* Sudoku Teh: tampilan dan alur main. Aturan dan pembuat teka-teki ada di inti.js (SudokuInti), rangka bersama di ../game-bersama/rangka.js.
   Cara isi: ketuk satu kotak, lalu ketuk angka di papan angka di bawahnya. Kotak papan memang lebih kecil dari 44 px (81 kotak di layar HP),
   jadi semua tombol isi ada di papan angka yang besar, dan papan bisa dijelajahi dengan tombol panah. */
(function () {
  "use strict";
  var R = window.GameRangka, I = window.SudokuInti, app = document.getElementById("app");
  /* Set kotak + arena + efek gerak: kosmetik saja, terbuka dari cap belanja (game-bersama/kosmetik.js). */
  var KOS = window.GameKosmetik, Kos = KOS.buat({ ket: "Set kotak mengganti gaya kotak dan angka, arena mengganti tampilan papan. Efek gerak membuat permainan lebih ramai. Semuanya tampilan saja, tidak membantu menang, dan terbuka dari cap belanja di Toko Teh Tjap Dua Koi.", hias: ".sd-bingkai", tipis: true,
    grup: [{ kunci: "sd-set", awalan: "sd-set-", sebutan: "Set kotak", daftar: [
      { id: "kotak", nama: "Kertas", tingkat: "Bawaan", butuh: 0, efek: "Kotak kertas polos, angka tegak." },
      { id: "ubin", nama: "Ubin Kopitiam", tingkat: "Bagus", butuh: 3, efek: "Angka bawaan di ubin bermotif, hurufnya berkait." },
      { id: "cangkir", nama: "Cangkir Teh", tingkat: "Langka", butuh: 30, efek: "Tiap kotak satu tatakan. Angka mengisi cangkirnya." }
    ], contoh: function () { return ["5", "", "", "2"].map(function (v, i) { return '<b class="sd-sel' + (i ? "" : " sd-awal") + '">' + (v ? '<span class="sd-n">' + v + "</span>" : "") + "</b>"; }).join(""); } },
      { kunci: "sd-arena", awalan: "gm-a-", sebutan: "Arena", daftar: KOS.ARENA, contoh: KOS.contohArena }], efek: { kunci: "sd-efek", daftar: KOS.EFEK } });
  var JUDUL = "Sudoku Teh";
  var K_SIMPAN = "sd-simpan", K_REKOR = "sd-rekor", K_TUTOR = "sd-tutor", K_ATUR = "sd-atur";
  var LEVEL = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };
  var S = null, view = "lobi", sesi = 0, pilih = -1, modeCatat = false, tamat = false, pesan = "";
  var ikon = !!(R.muat(K_ATUR) || {}).ikon;
  var elS = [], elN = [], elWaktu, elSalah, elPesan;
  var tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var diam = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var gerak = function () { return !diam() && !R.ringan(); };
  var jam = function (d) { var m = Math.floor(d / 60), s = d % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; };

  /* ---------- sembilan ikon teh (gambar sendiri; bentuk DAN warnanya berbeda supaya tetap terbedakan di kotak kecil) ---------- */
  function bintang() { // bunga lawang: bintang delapan sudut
    for (var d = "", k = 0; k < 16; k++) { var r = k % 2 ? 4.6 : 11, a = Math.PI * k / 8; d += (k ? "L" : "M") + (12 + r * Math.sin(a)).toFixed(1) + " " + (12 - r * Math.cos(a)).toFixed(1); }
    return d + "z";
  }
  var NAMA = ["", "daun teh", "cup teh", "lampion", "teratai", "teko", "koin", "es batu", "tetes air", "bunga lawang"];
  var IK = ["",
    '<path fill="#4FA36B" d="M3.5 20.5C3.5 10 10 3.5 20.5 3.5c0 10.5-6.5 17-17 17z"/><path fill="none" d="M3.5 20.5L15 9"/>',
    '<path fill="#E08A2E" d="M6 8.5h12l-1.6 13H7.6z"/><path fill="#F6EFDF" d="M4.5 5.5h15v3h-15z"/><path fill="none" d="M13 5.5l2-4.5"/>',
    '<ellipse fill="#D6402E" cx="12" cy="12" rx="8.5" ry="7"/><path fill="#F2B544" d="M9 3h6v2H9zM9 19h6v2H9z"/><path fill="none" d="M12 21v2.5"/>',
    '<path fill="#F2A0BD" d="M2 9c5 0 8.5 3.5 10 9c-6 .5-9.5-3.5-10-9zM22 9c-5 0-8.5 3.5-10 9c6 .5 9.5-3.5 10-9z"/><path fill="#E36C95" d="M12 2.5c3.5 4.5 3.5 10.5 0 15.5c-3.5-5-3.5-11 0-15.5z"/><path fill="none" d="M4 21.5h16"/>',
    '<path fill="#7A5BC2" d="M18 13l4.5-3.5v4L18 17"/><path fill="#7A5BC2" d="M6.5 9.5h9a3 3 0 0 1 3 3V17a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17v-4.5a3 3 0 0 1 3-3z"/><path fill="#F2B544" d="M8.5 9.5v-2h5v2zM11 7.5v-2"/>',
    '<circle fill="#F2B544" cx="12" cy="12" r="9.5"/><path fill="#7A4A12" d="M9 9h6v6H9z"/>',
    '<path fill="#A9DDEC" d="M12 2l9 5v10l-9 5-9-5V7z"/><path fill="none" d="M3 7l9 5 9-5M12 12v10"/>',
    '<path fill="#2F9FC6" d="M12 1.5c4 6 7 9.5 7 13.5a7 7 0 0 1-14 0c0-4 3-7.5 7-13.5z"/><path fill="none" d="M9 15.5a3 3 0 0 0 3 3"/>',
    '<path fill="#A8672E" d="' + bintang() + '"/><circle fill="#F2B544" cx="12" cy="12" r="2.2"/>'
  ];
  function gambar(v, kelas) { return '<svg class="sd-ik ' + kelas + '" viewBox="0 0 24 24" aria-hidden="true">' + IK[v] + '</svg>'; }
  function tanda(v, kelas) { return ikon ? gambar(v, kelas) : '<span class="' + kelas + '" aria-hidden="true">' + v + '</span>'; }

  /* ---------- simpan ---------- */
  function simpan() { if (S && view === "main" && !tamat) R.simpan(K_SIMPAN, I.simpanan(S)); }
  function muatSimpan() { var s = I.dariSimpanan(R.muat(K_SIMPAN)); return s && !I.selesai(s) ? s : null; }
  function benih() { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }

  /* ---------- lobi ---------- */
  function sakelarIkon() {
    return '<button type="button" class="btn ghost sm sd-sakelar" data-aksi="ikon" aria-pressed="' + ikon + '">' + gambar(1, "") + '<span>Ikon teh</span></button>';
  }
  function lobi() {
    simpan(); view = "lobi"; sesi++; S = null; tamat = false; pilih = -1; modeCatat = false;
    var d = muatSimpan(), rek = R.muat(K_REKOR) || {}, lanjut = "";
    if (d) lanjut = '<div class="gm-pilih"><button type="button" class="btn gold" data-aksi="lanjut"><b>Lanjutkan</b><span>' +
      LEVEL[d.tingkat] + " · " + jam(d.detik) + " · " + I.kosong(d) + " kotak lagi</span></button></div>";
    var KET = { mudah: "Banyak angka bawaan. Cocok untuk mulai.", sedang: "Angka bawaan lebih sedikit. Perlu teliti.", sulit: "Angka bawaan paling sedikit. Siapkan catatan." };
    var tingkat = Object.keys(LEVEL).map(function (k) {
      var r = rek[k];
      return '<button type="button" class="btn' + (k === "mudah" ? "" : " ghost") + '" data-aksi="mulai" data-level="' + k + '"><b>' + LEVEL[k] + '</b><span>' + KET[k] +
        (r && r.terbaik ? " Waktu terbaik " + jam(r.terbaik) + "." : "") + '</span></button>';
    }).join("");
    app.innerHTML = R.kepala(JUDUL) + '<section class="gm-lobi">' + lanjut +
      '<h2>Pilih tingkat</h2><div class="gm-pilih">' + tingkat + '</div>' +
      '<h2 id="sd-a1">Tampilan</h2><div class="gm-alat" role="group" aria-labelledby="sd-a1">' + sakelarIkon() +
      '<button type="button" class="btn ghost sm" data-aksi="bidak">Papan</button><button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button></div>' +
      '<p class="small muted">' + (ikon ? "Angka 1 sampai 9 diganti sembilan gambar teh." : "Lebih suka gambar? Nyalakan Ikon teh.") + ' Main gratis, tanpa taruhan. Waktu dan skor tidak bisa ditukar poin atau uang.</p></section>';
    if (!R.muat(K_TUTOR)) { R.simpan(K_TUTOR, 1); R.tutorial(JUDUL, TUTOR); }
  }
  function mulai(level) {
    var jalan = function () { R.gerbang("sudoku").then(function (boleh) { if (!boleh) return; S = I.baru(level, benih()); view = "main"; tamat = false; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); }); };
    if (muatSimpan()) R.tanya("Teka-teki yang tersimpan akan diganti. Mulai yang baru?", "Mulai baru", "Batal").then(function (ya) { if (ya) jalan(); });
    else jalan();
  }

  /* ---------- papan ---------- */
  function bukaMain() {
    view = "main"; sesi++; tamat = false; pilih = -1; modeCatat = false; pesan = "";
    if (location.hash !== "#main") { try { history.pushState(null, "", "#main"); } catch (e) { location.hash = "main"; } }
    var sel = "", pad = "", i;
    for (i = 0; i < 81; i++) sel += '<button type="button" class="sd-sel' + (S.awal[i] ? " sd-awal" : "") + (i % 3 === 2 && i % 9 !== 8 ? " sd-kn" : "") + (Math.floor(i / 9) % 3 === 2 && i < 72 ? " sd-bw" : "") + '" data-i="' + i + '"></button>';
    for (i = 1; i <= 9; i++) pad += '<button type="button" class="btn ghost sd-angka" data-n="' + i + '"></button>';
    pad += '<button type="button" class="btn ghost sd-angka sd-hapus" data-aksi="hapus">Hapus</button>';
    app.innerHTML = R.kepala(JUDUL, { balik: "#", label: "Kembali ke pilihan tingkat" }) +
      '<div class="sd-meja">' +
      '<p class="sd-status"><span>' + LEVEL[S.tingkat] + '</span><span id="sd-salah"></span><span id="sd-waktu" aria-label="Waktu"></span></p>' +
      '<section class="card gm-hasil" id="sd-hasil" hidden></section>' +
      '<div class="sd-bingkai"><div class="sd-papan" id="sd-papan" role="group" aria-label="Papan sudoku 9 kali 9">' + sel + '</div></div>' +
      '<div class="sd-pad" id="sd-pad" role="group" aria-label="Papan angka">' + pad + '</div>' +
      '<p class="sd-pesan small" id="sd-pesan"></p>' +
      '<div class="gm-alat" id="sd-alat">' +
      '<button type="button" class="btn ghost sm" data-aksi="catatan" aria-pressed="false">Catatan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="urung">Urungkan</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="petunjuk">Petunjuk</button>' +
      sakelarIkon() +
      '<button type="button" class="btn ghost sm" data-aksi="cara">Cara main</button>' +
      '<button type="button" class="btn ghost sm" data-aksi="ulang">Mulai ulang</button></div></div>';
    elS = [].slice.call(app.querySelectorAll(".sd-sel")); elN = [];
    app.querySelectorAll(".sd-angka[data-n]").forEach(function (e) { elN[+e.dataset.n] = e; });
    elWaktu = document.getElementById("sd-waktu"); elSalah = document.getElementById("sd-salah"); elPesan = document.getElementById("sd-pesan");
    segarSemua(); R.catat("sudoku");
  }
  function isiSel(i) {
    var v = S.isi[i], c = S.catatan[i], h = "", n;
    if (v) h = tanda(v, "sd-n");
    else if (c) { for (n = 1; n <= 9; n++) h += "<i>" + (c & (1 << (n - 1)) ? (ikon ? gambar(n, "") : n) : "") + "</i>"; h = '<span class="sd-cat" aria-hidden="true">' + h + '</span>'; }
    elS[i].innerHTML = h;
  }
  function labelSel(i) {
    var v = S.isi[i], c = S.catatan[i], t = "Baris " + (I.baris(i) + 1) + " kolom " + (I.kolom(i) + 1) + ", ", n, cat = [];
    if (v) t += "angka " + v + (ikon ? " (" + NAMA[v] + ")" : "") + (S.awal[i] ? ", bawaan" : v !== S.solusi[i] ? ", belum pas" : "");
    else if (c) { for (n = 1; n <= 9; n++) if (c & (1 << (n - 1))) cat.push(n); t += "kosong, catatan " + cat.join(" "); }
    else t += "kosong";
    return t;
  }
  // sorotan: kotak terpilih, baris/kolom/kotak besarnya, angka yang sama, dan yang kembar atau belum pas
  function sorot() {
    var kembar = I.bentrok(S.isi), vp = pilih >= 0 ? S.isi[pilih] : 0, i, e;
    for (i = 0; i < 81; i++) {
      e = elS[i];
      e.classList.toggle("sd-pilih", i === pilih);
      e.classList.toggle("sd-teman", pilih >= 0 && i !== pilih && (I.baris(i) === I.baris(pilih) || I.kolom(i) === I.kolom(pilih) || I.kotak(i) === I.kotak(pilih)));
      e.classList.toggle("sd-sama", !!vp && i !== pilih && S.isi[i] === vp);
      e.classList.toggle("sd-salah", !tamat && !!S.isi[i] && !S.awal[i] && S.isi[i] !== S.solusi[i]);
      e.classList.toggle("sd-bentrok", !tamat && kembar.has(i));
      e.setAttribute("aria-label", labelSel(i) + (kembar.has(i) ? ", kembar" : ""));
      if (i === pilih) e.setAttribute("aria-current", "true"); else e.removeAttribute("aria-current");
    }
    var pas = I.terpasang(S), n;
    for (n = 1; n <= 9; n++) {
      elN[n].setAttribute("aria-disabled", pas[n] >= 9 ? "true" : "false");
      elN[n].setAttribute("aria-label", (modeCatat ? "Catat " : "Isi ") + n + (ikon ? ", " + NAMA[n] : "") + (pas[n] >= 9 ? ", sudah lengkap" : ""));
    }
    elSalah.textContent = "Salah " + S.salah; elWaktu.textContent = jam(S.detik); elPesan.textContent = pesan;
    var u = app.querySelector('[data-aksi="urung"]'); if (u) u.disabled = !S.riwayat.length || tamat;
  }
  function segarSemua() {
    for (var i = 0; i < 81; i++) isiSel(i);
    for (var n = 1; n <= 9; n++) elN[n].innerHTML = tanda(n, "sd-n");
    app.querySelectorAll('[data-aksi="ikon"]').forEach(function (b) { b.setAttribute("aria-pressed", ikon); });
    var c = app.querySelector('[data-aksi="catatan"]'); if (c) c.setAttribute("aria-pressed", modeCatat);
    app.querySelector(".sd-papan").classList.toggle("sd-mode-ikon", ikon);
    sorot();
  }
  // kelas gerak sekali jalan; --d = jeda supaya kilau merambat seperti gelombang
  function hidupkan(e, kelas, jeda, lama) {
    if (!gerak()) return;
    e.classList.remove(kelas); void e.offsetWidth; e.style.setProperty("--d", (jeda || 0) + "ms"); e.classList.add(kelas);
    setTimeout(function () { e.classList.remove(kelas); }, (jeda || 0) + lama);
  }
  function kilauUnit(daftar, asal) {
    daftar.forEach(function (u) {
      var k = I.unit(u[0], u[1]), mulai = Math.max(0, k.indexOf(asal));
      k.forEach(function (i, x) { hidupkan(elS[i], "sd-kilau", Math.abs(x - mulai) * 55, 750); });
    });
  }

  /* ---------- alur main ---------- */
  function pilihSel(i, fokus) {
    if (tamat) return;
    pilih = i; pesan = ""; sorot(); R.Bunyi.tik();
    if (fokus) elS[i].focus({ preventScroll: true });
  }
  function sesudah(i, h) {
    isiSel(i); I.TEMAN[i].forEach(function (j) { if (!S.isi[j]) isiSel(j); });
    hidupkan(elS[i], "sd-masuk", 0, 320);
    if (h.selesai) return selesai(i);
    if (h.lengkap.length) { kilauUnit(h.lengkap, i); R.Bunyi.bagus(); pesan = "Satu " + ["baris", "kolom", "kotak besar"][h.lengkap[0][0]] + " lengkap."; }
    simpan(); sorot();
  }
  function angka(n) {
    if (tamat || !S) return;
    if (pilih < 0) { pesan = "Ketuk satu kotak di papan dulu."; sorot(); R.umumkan(pesan); return; }
    if (S.awal[pilih]) { pesan = "Kotak ini angka bawaan, tidak bisa diganti."; sorot(); R.Bunyi.salah(); R.umumkan(pesan); return; }
    if (modeCatat) {
      if (S.isi[pilih]) { pesan = "Kotak ini sudah terisi. Hapus dulu kalau mau mencatat."; sorot(); R.umumkan(pesan); return; }
      I.catat(S, pilih, n); isiSel(pilih); R.Bunyi.tik(); pesan = ""; simpan(); sorot(); return;
    }
    var h = I.isi(S, pilih, n); if (!h.ok) return;
    if (h.benar) { pesan = ""; R.Bunyi.taruh(n); }
    else { pesan = "Angka " + n + " belum pas di kotak ini. Salah " + S.salah + " kali."; R.Bunyi.salah(); hidupkan(elS[pilih], "sd-goyang", 0, 400); }
    sesudah(pilih, h);
    R.umumkan(h.benar ? "Angka " + n + " masuk. " + pesan : pesan);
  }
  function hapus() {
    if (tamat || pilih < 0) return;
    if (S.awal[pilih]) { pesan = "Kotak ini angka bawaan, tidak bisa dihapus."; sorot(); return; }
    if (!I.hapus(S, pilih)) return;
    isiSel(pilih); pesan = ""; R.Bunyi.tik(); simpan(); sorot();
  }
  function urung() {
    var i = I.urungkan(S); if (i < 0) return;
    pilih = i; isiSel(i); I.TEMAN[i].forEach(isiSel); pesan = "Langkah terakhir dibatalkan."; R.Bunyi.tik(); simpan(); sorot(); R.umumkan(pesan);
  }
  function petunjuk() {
    if (tamat) return;
    var h = I.petunjuk(S, pilih); if (!h.ok) return;
    pilih = h.i; pesan = "Satu kotak diisi. Petunjuk dipakai " + S.petunjuk + " kali."; R.Bunyi.bagus();
    sesudah(h.i, h); if (!h.selesai) { hidupkan(elS[h.i], "sd-kilau", 0, 750); R.umumkan(labelSel(h.i) + ". " + pesan); }
  }
  function gantiIkon() {
    ikon = !ikon; R.simpan(K_ATUR, { ikon: ikon }); R.Bunyi.tik();
    if (view === "main") segarSemua(); else { lobi(); app.querySelector('[data-aksi="ikon"]').focus(); }
  }
  function selesai(akhir) {
    var kotak = document.getElementById("sd-hasil"), tanda = sesi, rek = R.muat(K_REKOR) || {}, r = rek[S.tingkat] || { main: 0, terbaik: 0 };
    var rekor = !r.terbaik || S.detik < r.terbaik;
    r.main++; if (rekor) r.terbaik = S.detik; rek[S.tingkat] = r; R.simpan(K_REKOR, rek);
    tamat = true; R.hapus(K_SIMPAN); pilih = -1; pesan = ""; sorot();
    // gelombang kilau dari kotak terakhir ke seluruh papan
    elS.forEach(function (e, i) { hidupkan(e, "sd-kilau", (Math.abs(I.baris(i) - I.baris(akhir)) + Math.abs(I.kolom(i) - I.kolom(akhir))) * 55, 750); });
    document.getElementById("sd-alat").hidden = true; document.getElementById("sd-pad").hidden = true;
    tunggu(diam() ? 0 : R.ringan() ? 250 : 1100).then(function () {
      if (tanda !== sesi) return;
      kotak.innerHTML = "";
      kotak.append(R.el("h2", "", "Teka-teki selesai"), R.el("p", "gm-skor", jam(S.detik)),
        R.el("p", "", "Salah " + S.salah + " kali · Petunjuk " + S.petunjuk + " kali"),
        R.el("p", "small muted", "Tingkat " + LEVEL[S.tingkat] + (rekor ? ". Ini waktu terbaikmu." : ". Waktu terbaikmu " + jam(r.terbaik) + ".")));
      var lagi = R.el("button", "btn gold", "Main lagi"), ganti = R.el("button", "btn ghost sm", "Ganti tingkat");
      lagi.type = ganti.type = "button"; lagi.dataset.aksi = "lagi"; ganti.dataset.aksi = "lobi"; kotak.append(lagi, ganti);
      kotak.hidden = false;
      R.umumkan("Teka-teki selesai dalam " + Math.floor(S.detik / 60) + " menit " + (S.detik % 60) + " detik. Salah " + S.salah + " kali, petunjuk " + S.petunjuk + " kali.");
      R.rayakan(kotak); R.juara("sudoku", S.tingkat, kotak);
      lagi.focus({ preventScroll: true }); kotak.scrollIntoView({ block: "nearest", behavior: R.ringan() ? "auto" : "smooth" });
    });
  }

  /* ---------- waktu: hanya berjalan saat papan terlihat ---------- */
  setInterval(function () {
    if (view !== "main" || !S || tamat || document.hidden || document.querySelector("dialog[open]")) return;
    S.detik++; elWaktu.textContent = jam(S.detik);
    if (S.detik % 5 === 0) simpan();
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) simpan(); });
  window.addEventListener("pagehide", simpan);

  /* ---------- tutorial (gambar tetap dari kode) ---------- */
  // satu kotak besar 3 x 3: a = sembilan isi ("" kosong, "2 5" catatan kecil), sorot = kotak emas, merah = kotak kembar
  function mini(a, sorot, merah) {
    var s = "", i, x, y;
    for (i = 0; i < 9; i++) {
      x = 85 + (i % 3) * 50; y = 15 + Math.floor(i / 3) * 50;
      s += '<rect class="tu-kotak' + (i === sorot ? " tu-sorot" : "") + ((merah || []).indexOf(i) >= 0 ? " tu-merah" : "") + '" x="' + x + '" y="' + y + '" width="50" height="50"/>';
      if (a[i]) s += '<text class="' + (String(a[i]).length > 1 ? "tu-kecil" : "tu-angka") + '" x="' + (x + 25) + '" y="' + (y + (String(a[i]).length > 1 ? 31 : 35)) + '">' + a[i] + '</text>';
    }
    return '<svg viewBox="0 0 320 180" aria-hidden="true">' + s + '<rect class="tu-bingkai" x="85" y="15" width="150" height="150"/></svg>';
  }
  var TUTOR = [
    { judul: "Ketuk kotak, lalu ketuk angka", teks: "Pilih kotak kosong, lalu angkanya di bawah.",
      gambar: mini([5, "", 9, "", 3, 7, 1, "", ""], 3) },
    { judul: "Tidak boleh kembar", teks: "Angka 1 sampai 9, masing-masing satu kali.", rinci: ["Berlaku di tiap baris, tiap kolom, dan tiap kotak besar.", "Angka kembar diberi garis putus merah."],
      gambar: mini([5, 3, 9, "", 3, 7, 1, "", ""], -1, [1, 4]) },
    { judul: "Ragu? Catat dulu", teks: "Nyalakan Catatan untuk menulis angka kecil.", rinci: ["Kalau buntu, Petunjuk mengisi satu kotak.", "Lebih suka gambar? Nyalakan Ikon teh."],
      gambar: mini([5, "2 8", 9, "2 6", 3, 7, 1, "", ""], 1) }
  ];

  /* ---------- peristiwa ---------- */
  app.addEventListener("click", function (e) {
    if (view === "main") {
      var s = e.target.closest(".sd-sel"); if (s) { pilihSel(+s.dataset.i); return; }
      var n = e.target.closest("[data-n]"); if (n) { angka(+n.dataset.n); return; }
    }
    var b = e.target.closest("[data-aksi]"); if (!b) return;
    var a = b.dataset.aksi;
    if (a === "mulai") { if (LEVEL[b.dataset.level]) mulai(b.dataset.level); }
    else if (a === "lanjut") { var d = muatSimpan(); if (d) { S = d; bukaMain(); } else lobi(); }
    else if (a === "cara") R.tutorial(JUDUL, TUTOR);
    else if (a === "bidak") Kos.buka();
    else if (a === "ikon") gantiIkon();
    else if (a === "hapus") hapus();
    else if (a === "catatan") { modeCatat = !modeCatat; b.setAttribute("aria-pressed", modeCatat); pesan = modeCatat ? "Catatan menyala: angka yang kamu ketuk ditulis kecil." : ""; R.Bunyi.tik(); sorot(); R.umumkan(modeCatat ? pesan : "Catatan mati."); }
    else if (a === "urung") urung();
    else if (a === "petunjuk") petunjuk();
    else if (a === "ulang") R.tanya("Mulai ulang teka-teki ini? Semua isianmu dihapus dan waktu kembali ke nol.", "Mulai ulang", "Batal").then(function (ya) { if (ya && S) { S = I.ulang(S); R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); } });
    else if (a === "lagi") R.gerbang("sudoku").then(function (boleh) { if (!boleh) return; S = I.baru(S.tingkat, benih()); tamat = false; R.simpan(K_SIMPAN, I.simpanan(S)); bukaMain(); });
    else if (a === "lobi") history.back();
  });
  // papan ketik: panah = pindah kotak, 1-9 = isi, Backspace/Delete = hapus, C = catatan
  document.addEventListener("keydown", function (e) {
    if (view !== "main" || tamat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    var arah = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (arah) {
      var i = pilih < 0 ? 40 : pilih, k = I.kolom(i);
      if ((arah === -1 && k === 0) || (arah === 1 && k === 8) || i + arah < 0 || i + arah > 80) { e.preventDefault(); return; }
      e.preventDefault(); pilihSel(pilih < 0 ? 40 : i + arah, true);
    } else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); angka(+e.key); }
    else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); hapus(); }
    else if (e.key === "c" || e.key === "C") { var c = app.querySelector('[data-aksi="catatan"]'); if (c) c.click(); }
  });
  // Tombol kembali (di kepala atau tombol HP): dari papan ke pilihan tingkat; teka-teki tetap tersimpan.
  document.addEventListener("click", function (e) {
    var k = e.target.closest && e.target.closest("#kembali"); if (!k || view !== "main") return;
    e.preventDefault(); history.back();
  });
  window.addEventListener("popstate", function () { if (view === "main" && location.hash !== "#main") lobi(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && view === "lobi") lobi(); });

  if (location.hash === "#main") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  lobi();
})();
