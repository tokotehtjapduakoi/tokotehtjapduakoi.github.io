/* Kotak "Tiket Main" di tab Game: menukar kode sekali pakai jadi bebas main 24 jam (server: kolam/tiket-main.sql).
   Tautan ?tiket=KODE diingat 7 hari di HP ini supaya tidak hilang saat orangnya harus daftar dulu. */
(function (g) {
  "use strict";
  var KUNCI = "kolamkoi-tiket", UMUR = 7 * 864e5;
  function rapikan(s) { return String(s || "").toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, "").slice(0, 8); }
  function tulisKode(s) { var k = rapikan(s); return k.length > 4 ? k.slice(0, 4) + "-" + k.slice(4) : k; }
  function lupakan() { try { g.localStorage.removeItem(KUNCI); } catch (e) {} }
  function tertunda() {
    try { var v = JSON.parse(g.localStorage.getItem(KUNCI) || "null"); if (v && rapikan(v.k).length === 8 && Date.now() - v.t < UMUR) return rapikan(v.k); lupakan(); } catch (e) {}
    return "";
  }
  // Panggil sekali saat halaman dibuka. true = tautannya membawa tiket.
  function dariTautan() {
    try {
      var u = new URL(g.location.href), k = u.searchParams.get("tiket"); if (k === null) return false;
      u.searchParams.delete("tiket"); g.history.replaceState(g.history.state, "", u.pathname + u.search + u.hash);
      if (rapikan(k).length !== 8) return false;
      g.localStorage.setItem(KUNCI, JSON.stringify({ k: rapikan(k), t: Date.now() })); return true;
    } catch (e) { return false; }
  }
  function kapan(sampai, kini) {
    function hari(t) { return new Date(t + 8 * 3600e3).toISOString().slice(0, 10); }
    var w = new Date(sampai + 8 * 3600e3).toISOString(), n = Math.round((Date.parse(hari(sampai)) - Date.parse(hari(kini))) / 864e5);
    return (n === 0 ? "hari ini " : n === 1 ? "besok " : +w.slice(8, 10) + "/" + +w.slice(5, 7) + " ") + "pukul " + w.slice(11, 13) + "." + w.slice(14, 16) + " WITA";
  }
  var ALASAN = {
    kode: "Kode ini tidak bisa dipakai. Cek lagi hurufnya, atau tiketnya sudah pernah ditukar.",
    tunggu: "Sudah terlalu banyak salah ketik. Coba lagi satu jam lagi.",
    masuk: "Masuk akun Kolam dulu, lalu tukar tiketnya."
  };
  function html(sampai, kini, kode) {
    return '<section class="card tiket-main" id="tiket-main" aria-label="Tiket Main">' +
      (sampai > kini ? '<p class="ok tiket-aktif" role="status">Bebas main sampai ' + kapan(sampai, kini) + ".</p>" : "") +
      '<form id="tiket-form" class="tiket-form"><div class="tiket-baris"><span class="tiket-isian"><label for="tiket-kode">Kode tiket</label><input id="tiket-kode" class="txt" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="ABCD-2345" value="' + tulisKode(kode) + '"></span>' +
      '<button type="submit" class="btn">Tukar</button><button type="button" class="tiket-tanya" aria-expanded="false" aria-controls="tiket-arti" aria-label="Apa itu tiket main?">?</button></div><p class="small bad" id="tiket-pesan" role="alert"></p></form>' +
      '<div id="tiket-arti" class="tiket-arti" hidden><img src="../assets/adegan/tiket-main.svg?v=1" alt="Satu tiket, 24 jam, semua game" width="300" height="110"><p class="small">Satu tiket membuka semua game dan pilihan Tampilan selama 24 jam. Punya nota juga? Klaim notanya dulu supaya waktunya disambung.</p></div></section>';
  }
  /* wadah = elemen kosong di tab Game; rpc(nama, isi) = pemanggil server milik app.js; kabar(teks) = toast. SQL belum dipasang = tidak tampil apa-apa. */
  function pasang(wadah, rpc, kabar, pesanGalat) {
    if (!wadah) return Promise.resolve();
    return rpc("kk_tiket_saya").then(function (s) {
      if (!wadah.isConnected) return;
      var sampai = s ? Date.parse(s) : 0;
      function gambar(kode) {
        wadah.innerHTML = html(sampai, Date.now(), kode);
        var f = wadah.querySelector("form"), i = wadah.querySelector("input"), p = wadah.querySelector("#tiket-pesan"), b = wadah.querySelector("[type=submit]"), t = wadah.querySelector(".tiket-tanya");
        t.onclick = function () { var a = wadah.querySelector("#tiket-arti"); a.hidden = !a.hidden; t.setAttribute("aria-expanded", String(!a.hidden)); };
        i.oninput = function () { p.textContent = ""; };
        i.onblur = function () { i.value = tulisKode(i.value); };
        f.onsubmit = function (e) {
          e.preventDefault(); if (b.disabled) return;
          var k = rapikan(i.value); if (k.length !== 8) { p.textContent = "Kode tiket ada 8 huruf dan angka."; i.focus(); return; }
          b.disabled = true; b.textContent = "Menukar…"; p.textContent = "";
          rpc("kk_tiket_tukar", { p_kode: k }).then(function (j) {
            if (j && j.ok) {
              lupakan(); var baru = Date.parse(j.sampai); sampai = baru > 0 ? baru : sampai; gambar("");
              kabar(j.ulang ? "Tiket ini sudah kamu tukar." : "Tiket masuk. Semua game terbuka."); return;
            }
            if (j && j.alasan === "kode" && tertunda() === k) lupakan();
            b.disabled = false; b.textContent = "Tukar"; p.textContent = ALASAN[j && j.alasan] || ALASAN.kode;
          }).catch(function (e) { b.disabled = false; b.textContent = "Tukar"; p.textContent = pesanGalat(e); });
        };
      }
      gambar(tertunda());
    }, function () {});
  }
  var api = { rapikan: rapikan, tulisKode: tulisKode, kapan: kapan, html: html, tertunda: tertunda, dariTautan: dariTautan, pasang: pasang };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.TiketMain = api;
})(typeof window !== "undefined" ? window : globalThis);
