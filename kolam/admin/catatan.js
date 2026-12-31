/* Admin: Catatan pemilik (rel bon = giliran kamu, buku = Nanti, Ide, Beres). Khusus pemilik + 2 langkah.
   Server: kolam/todo.sql (kk_todo_*), yang memutuskan siapa boleh membaca. Repo publik: isi catatan tidak pernah ditulis di sini.
   html() dan kartu() murni teks supaya bisa diuji tanpa DOM. Pilihan pemilik 27 Des: campuran rel bon + buku catatan. */
(function (g) {
  "use strict";
  const MAKS = 500, BON = 5, BERES = 30, DRAF = "koi-catatan-draf";
  const NAMA = { giliran: "rel bon", todo: "Nanti", ide: "Ide" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const HARI = 864e5, wita = t => Math.floor((t + 8 * 36e5) / HARI);
  const S = { data: null, galat: "", buku: "todo", tulis: "todo", semua: false, sampah: null, sibuk: new Set(), orang: [], pelihat: "", siapa: null, sendiri: null };
  // siapa = id pemegang daftar yang sedang dilihat; null = punya sendiri. Punya orang lain hanya bisa dibaca (server juga menolak).
  const depan = n => String(n || "").trim().split(/\s+/)[0] || "Tanpa nama", dilihat = s => s.siapa && s.orang.find(o => o.id === s.siapa);

  function kapan(s, kini) {
    const t = Date.parse(s); if (!t) return "";
    const n = wita(kini) - wita(t);
    return n <= 0 ? "hari ini" : n === 1 ? "kemarin" : n < 7 ? n + " hari lalu" : new Date(t).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "short" });
  }
  // Tanggal dan jam disimpan sebagai jam Samarinda (WITA, UTC+8 tanpa jam musim panas).
  const awal = x => Date.parse(x.tanggal + "T" + (x.jam ? x.jam.slice(0, 5) : "00:00") + ":00+08:00");
  function jadwal(x, kini) {
    if (!x.tanggal) return null;
    const n = wita(awal(x)) - wita(kini), jam = x.jam ? ", " + x.jam.slice(0, 5).replace(":", ".") : "";
    const hari = n === 0 ? "Hari ini" : n === 1 ? "Besok" : new Date(awal(x)).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar", weekday: "short", day: "numeric", month: "short", ...(Math.abs(n) > 300 ? { year: "numeric" } : {}) });
    return { teks: (n < 0 ? "Lewat, " : "") + hari + jam, dekat: n <= 0 };
  }
  const cap = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ""), polos = t => cap(t + 8 * 36e5).slice(0, 8);
  // Satu jam bila ada jamnya, seharian bila tidak.
  const rentang = x => { const a = awal(x); return x.jam ? [cap(a), cap(a + 36e5)] : [polos(a), polos(a + HARI)]; };
  const google = x => "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(x.teks.replace(/\s+/g, " ")) + "&dates=" + rentang(x).join("/") + "&ctz=Asia/Makassar";
  function ics(x, kini) {
    const [a, b] = rentang(x), t = x.jam ? "" : ";VALUE=DATE", isi = x.teks.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
    // Baris panjang dilipat (RFC 5545: paling banyak 75 byte); 18 huruf aman untuk huruf 4 byte.
    const lipat = ("SUMMARY:" + isi).match(/[\s\S]{1,18}/gu).join("\r\n ");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tjap Dua Koi//Bon Masuk//ID", "BEGIN:VEVENT", "UID:bon-" + x.id + "@koi.dkandco.id", "DTSTAMP:" + cap(kini), "DTSTART" + t + ":" + a, "DTEND" + t + ":" + b, lipat,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Bon Masuk", "TRIGGER:" + (x.jam ? "-PT30M" : "PT8H"), "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  }
  const pil = (x, kini) => { const j = jadwal(x, kini); return j ? `<span class="ctt-tgl${j.dekat && !x.selesai ? " dekat" : ""}">${esc(j.teks)}</span>` : ""; };

  const sah = d => (Array.isArray(d) ? d : []).filter(x => x && Number.isInteger(x.id) && NAMA[x.jenis] && typeof x.teks === "string");
  const hidup = (d, j) => d.filter(x => x.jenis === j && !x.selesai);
  const beres = d => d.filter(x => x.selesai);
  const lagi = x => `<button type="button" class="ctt-lagi" data-ctt-ubah="${x.id}" aria-label="Ubah atau pindahkan: ${esc(x.teks.slice(0, 60))}">•••</button>`;
  const cek = x => `<button type="button" class="ctt-cek${x.selesai ? " ya" : ""}" data-ctt-${x.selesai ? "buka" : "beres"}="${x.id}" aria-label="${x.selesai ? "Belum beres, buka lagi" : "Tandai beres"}: ${esc(x.teks.slice(0, 60))}"></button>`;
  const LAMPU = '<span class="ctt-lampu"><svg width="26" height="30" viewBox="-1 -1 28 31" aria-hidden="true" fill="#F2D98C" stroke="#1F2A25" stroke-width="2.4" stroke-linejoin="round"><path d="M8 21c0-4-5-5-5-11a10 10 0 0 1 20 0c0 6-5 7-5 11z"/><path d="M9 26h8" stroke-linecap="round"/></svg></span>';

  function bon(x, i, kini, baca) {
    const k = kapan(x.dibuat, kini), panjang = !baca && x.teks.length > 180;
    return `<li class="ctt-bon${i ? "" : " besar"}" data-ctt="${x.id}"><span class="ctt-jepit" aria-hidden="true"></span><div class="ctt-kertas"><div class="ctt-no"><span>No. ${String(i + 1).padStart(2, "0")}</span>${i ? "" : "<span>Paling atas</span>"}</div>
      <p class="ctt-teks${panjang ? " potong" : ""}">${esc(x.teks)}</p>${panjang ? `<button type="button" class="ctt-tautan" data-ctt-ubah="${x.id}">Baca semua</button>` : ""}${pil(x, kini)}<p class="ctt-asal">${esc(x.asal ? x.asal + (k ? ", " + k : "") : k)}</p>
      ${baca ? "" : `<div class="ctt-kaki"><button type="button" class="ctt-tombol" data-ctt-beres="${x.id}" aria-label="Beres: ${esc(x.teks.slice(0, 60))}">Beres</button>${lagi(x)}</div>`}</div></li>`;
  }
  function halaman(s, kini) {
    const d = s.data, baca = !!s.siapa, TITIK = '<span class="ctt-lampu ctt-titik" aria-hidden="true"></span>';
    if (s.buku === "beres") {
      const L = beres(d);
      return (L.length ? `<ul class="ctt-baris">${L.slice(0, BERES).map(x => `<li class="sudah" data-ctt="${x.id}">${baca ? TITIK : cek(x)}<p><s>${esc(x.teks)}</s></p><span class="ctt-cap" aria-hidden="true">Beres</span></li>`).join("")}</ul>` : `<p class="ctt-kosong">${baca ? "Belum ada yang dicap beres." : "Cap merahnya masih kering. Yang kamu bereskan dicap di sini."}</p>`) + (baca ? "" :
        (s.sampah ? `<h3>Yang dibuang</h3>${s.sampah.length ? `<ul class="ctt-baris">${s.sampah.map(x => `<li data-ctt="${x.id}"><span class="ctt-lampu"></span><p>${esc(x.teks)}<button type="button" class="ctt-tautan" data-ctt-kembali="${x.id}">Kembalikan</button></p></li>`).join("")}</ul>` : `<p class="ctt-kosong">Tidak ada yang dibuang.</p>`}`
          : `<p class="ctt-bawah"><button type="button" class="ctt-tautan" data-ctt-sampah>Lihat yang dibuang</button></p>`));
    }
    const L = hidup(d, s.buku), ide = s.buku === "ide";
    if (!L.length) return `<p class="ctt-kosong">${baca ? "Halaman ini masih kosong." : ide ? "Belum ada ide di halaman ini. Yang iseng pun boleh ditulis." : "Halaman ini bersih. Tulis di kotak bawah kalau ada yang teringat."}</p>`;
    return `<ul class="ctt-baris">${L.map(x => `<li data-ctt="${x.id}">${ide ? LAMPU : baca ? TITIK : cek(x)}<p>${esc(x.teks)}${pil(x, kini)}${ide && !baca ? `<button type="button" class="ctt-tautan" data-ctt-jadi="${x.id}">Jadikan to-do</button>` : ""}</p>${baca ? "" : lagi(x)}</li>`).join("")}</ul>`;
  }
  // Isi yang digambar ulang tiap ada perubahan; kotak tulis di luar ini supaya ketikan tidak pernah hilang.
  function isi(s, kini) {
    if (!s.data && s.siapa && s.galat === null) return `<div class="ctt-dinding"><p class="ctt-lega" role="status">Mengambil buku ${esc(depan((dilihat(s) || {}).nama))}…</p></div>`;
    if (!s.data) return `<div class="ctt-dinding"><ul class="ctt-rak"><li class="ctt-bon besar"><span class="ctt-jepit" aria-hidden="true"></span><div class="ctt-kertas"><p class="ctt-teks">${dilihat(s) ? "Buku " + esc(depan(dilihat(s).nama)) + " belum terbuka" : "Catatanmu belum terbuka"}</p><p class="ctt-asal">${esc(s.galat || "Belum ada jawaban dari server.")} Tidak ada yang hilang.</p><div class="ctt-kaki"><button type="button" class="ctt-tombol" data-ctt-ulang>Buka lagi</button></div></div></li></ul></div>`;
    const G = hidup(s.data, "giliran"), L = s.semua ? G : G.slice(0, BON), sisa = G.length - L.length;
    const tab = [["todo", "Nanti", hidup(s.data, "todo").length], ["ide", "Ide", hidup(s.data, "ide").length], ["beres", "Beres", beres(s.data).length]];
    return `<section class="ctt-dinding" aria-label="Menunggu kamu">${G.length ? `<ul class="ctt-rak">${L.map((x, i) => bon(x, i, kini, !!s.siapa)).join("")}</ul>${sisa > 0 ? `<button type="button" class="ctt-semua" data-ctt-semua>Lihat ${sisa} bon lagi</button>` : ""}`
      : `<div class="ctt-rel"></div><p class="ctt-lega">${s.siapa ? "Relnya kosong. Tidak ada yang menunggu." : "Relnya kosong. Kucingnya boleh tidur."}</p>`}</section>
      <section class="ctt-meja" aria-labelledby="ctt-buku"><div class="ctt-sampul"><h2 id="ctt-buku">${dilihat(s) ? "Buku " + esc(depan(dilihat(s).nama)) : "Buku catatan"}</h2><div class="ctt-pembatas">${tab.map(([k, n, j]) => `<button type="button" class="b-${k}" data-ctt-buku="${k}" aria-pressed="${s.buku === k}">${n} ${j}</button>`).join("")}</div>
      <div class="ctt-hal">${halaman(s, kini)}</div></div></section>`;
  }
  const jumlah = s => { const n = s.data ? hidup(s.data, "giliran").length : 0; return !s.data ? "Belum terbuka" : n ? n + (s.siapa ? " menunggu " + depan((dilihat(s) || {}).nama) : " menunggu kamu") : "Tidak ada yang menunggu"; };
  const label = s => s.siapa ? "Hanya melihat" : "Punyamu";
  // Pemilih daftar hanya untuk yang boleh melihat semua; yang lain diberi tahu siapa yang bisa membaca daftarnya.
  const pilihan = s => s.orang.length > 1 ? `<div class="ctt-orang" role="group" aria-label="Lihat daftar punya siapa">${s.orang.map(o => `<button type="button" data-ctt-orang="${esc(o.id)}" aria-pressed="${s.siapa ? s.siapa === o.id : !!o.saya}">${o.saya ? "Punyaku" : esc(depan(o.nama))}${o.menunggu ? ` <b>${Number(o.menunggu)}</b>` : ""}</button>`).join("")}</div>` : s.pelihat ? `<p class="ctt-pelihat">${esc(depan(s.pelihat))} juga bisa membaca daftar ini.</p>` : "";
  function html(s, kini, draf) {
    return `<div class="ctt" id="ctt"><header class="ctt-kepala"><div class="ctt-atas"><a href="#beranda" id="ctt-pulang">‹ Admin</a><span id="ctt-label">${label(s)}</span></div><h1>Bon masuk</h1><p id="ctt-jumlah">${esc(jumlah(s))}</p><img src="/assets/adegan/kucing-duduk.svg" alt="" width="118" height="107"></header>
      <div id="ctt-siapa">${pilihan(s)}</div><div id="ctt-isi">${isi(s, kini)}</div></div>
      <form class="ctt-tulis" id="ctt-form"><div class="ctt-dalam"><div class="ctt-pil" role="group" aria-label="Tulis sebagai">${[["todo", "To-do"], ["ide", "Ide"]].map(([k, n]) => `<button type="button" data-ctt-tulis="${k}" aria-pressed="${s.tulis === k}">${n}</button>`).join("")}</div>
      <div class="ctt-ketik"><label class="sr" for="ctt-teks">Catatan baru</label><input id="ctt-teks" maxlength="${MAKS}" autocomplete="off" enterkeyhint="done" placeholder="Tulis yang terlintas" value="${esc(draf)}"><button type="submit" class="ctt-catat">Catat</button></div></div></form>
      <div class="ctt-kabar" id="ctt-kabar" role="status" hidden></div><dialog class="ctt-lembar" id="ctt-lembar" aria-labelledby="ctt-judul"></dialog>`;
  }
  // Kartu ringkas di Beranda Admin. Kosong bila databasenya belum dipasang.
  function kartu(s0) {
    const s = s0.siapa ? { ...s0, data: s0.sendiri, siapa: null } : s0;
    if (!s.data) return s.galat ? `<a class="ctt-kartu" href="#catatan"><span class="ctt-kk"><b>Bon masuk</b><span>Buka ›</span></span><span class="ctt-kisi"><span>Belum terbuka. Ketuk untuk mencoba.</span></span></a>` : "";
    const G = hidup(s.data, "giliran");
    if (!G.length) return `<a class="sepi" href="#catatan"><b>Bon masuk</b><span>kosong</span></a>`;
    return `<a class="ctt-kartu" href="#catatan"><span class="ctt-kk"><b>Bon masuk: ${G.length}</b><span>Buka ›</span></span><span class="ctt-kisi">${G.length ? G.slice(0, 2).map(x => `<span>${esc(x.teks)}${pil(x, Date.now())}</span>`).join("") : ""}</span></a>`;
  }

  const bacaDraf = () => { try { return String(g.localStorage.getItem(DRAF) || "").slice(0, MAKS); } catch (e) { return ""; } };
  const tulisDraf = t => { try { t ? g.localStorage.setItem(DRAF, t) : g.localStorage.removeItem(DRAF); } catch (e) { } };
  const belumDipasang = e => !!e && (e.code === "PGRST202" || e.code === "42883");
  async function segarkan(rpc, galat) {
    const siapa = S.siapa;   // jawaban untuk orang yang sudah tidak dilihat dibuang, supaya daftar tidak tertukar
    try { const d = sah(await rpc("kk_todo_daftar", { p_dibuang: false, ...(siapa ? { p_siapa: siapa } : {}) })); if (siapa !== S.siapa) return; S.data = d; S.galat = ""; }
    catch (e) { if (siapa !== S.siapa) return; S.data = null; S.galat = belumDipasang(e) ? "" : galat(e); }
  }
  async function muatOrang(rpc) { try { const o = await rpc("kk_todo_orang", {}) || {}; S.orang = (Array.isArray(o.orang) ? o.orang : []).filter(x => x && x.id).sort((a, b) => !!b.saya - !!a.saya); S.pelihat = o.pelihat || ""; } catch (e) { S.orang = []; S.pelihat = ""; } }
  const punyaku = (rpc, galat) => { S.siapa = null; return segarkan(rpc, galat); };
  async function muat(rpc, galat) { S.sampah = null; S.semua = false; await Promise.all([punyaku(rpc, galat), muatOrang(rpc)]); return html(S, Date.now(), bacaDraf()); }

  function ikat(app, rpc, galat, pindah) {
    const $ = q => app.querySelector(q), I = $("#ctt-isi"), F = $("#ctt-form"), K = $("#ctt-kabar"), D = $("#ctt-lembar"), T = $("#ctt-teks"); if (!I) return;
    const cari = id => (S.data || []).find(x => x.id === Number(id));
    const gambar = () => { if (!I.isConnected) return; const saya = S.orang.find(o => o.saya); if (saya && !S.siapa && S.data) saya.menunggu = hidup(S.data, "giliran").length;
      $("#ctt-siapa").innerHTML = pilihan(S); $("#ctt-label").textContent = label(S); F.hidden = !!S.siapa; I.innerHTML = isi(S, Date.now()); $("#ctt-jumlah").textContent = jumlah(S); };
    let jam = 0;
    function kabar(teks, urung) {
      clearTimeout(jam); K.hidden = false; K.innerHTML = `<span>${esc(teks)}</span>${urung ? '<button type="button">Urungkan</button>' : ""}`;
      if (urung) K.querySelector("button").onclick = () => { K.hidden = true; urung(); };
      jam = setTimeout(() => { K.hidden = true; }, urung ? 8000 : 4000);
    }
    // Satu perubahan: tampil dulu, lalu simpan. Gagal = daftar dikembalikan seperti semula. Ketukan kedua pada catatan yang sama diabaikan.
    async function ubah(id, coba, simpan, pesan, urung) {
      if (S.siapa) return false;
      if (S.sibuk.has(id) || !S.data) return false; S.sibuk.add(id);
      const x = cari(id), lama = x && { ...x }, semula = S.data.slice();
      try {
        if (x && coba) {
          const el = I.querySelector(`[data-ctt="${id}"]`);
          if (el && !g.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.classList.add("pergi"); await new Promise(r => setTimeout(r, 220)); }
          coba(x); gambar();
        }
        await simpan(); kabar(pesan, urung); return true;
      } catch (e) {
        if (x) Object.assign(x, lama); S.data = semula;
        gambar(); kabar(galat(e) + " Belum tersimpan."); return false;
      } finally { S.sibuk.delete(id); }
    }
    const tandai = (id, aksi) => rpc("kk_todo_tandai", { p_id: id, p_aksi: aksi });
    const simpan = (id, jenis, teks, tanggal, jam) => rpc("kk_todo_simpan", { p_id: id, p_jenis: jenis, p_teks: teks, p_tanggal: tanggal || null, p_jam: jam || null });
    const ulang = async () => { const d = S.data, siapa = S.siapa; await segarkan(rpc, galat); if (siapa !== S.siapa) return; if (!S.data && d) { S.data = d; } gambar(); };
    $("#ctt-siapa").onclick = async e => {
      const b = e.target.closest("[data-ctt-orang]"); if (!b || S.sibuk.size) return; const o = S.orang.find(x => x.id === b.dataset.cttOrang), siapa = o && !o.saya ? o.id : null; if (!o || siapa === S.siapa) return;
      if (!S.siapa) S.sendiri = S.data;
      S.siapa = siapa; S.sampah = null; S.semua = false; S.buku = "todo"; S.galat = siapa ? null : ""; S.data = siapa ? null : S.sendiri; K.hidden = true; gambar();
      app.querySelector('#ctt-siapa [aria-pressed="true"]').focus({ preventScroll: true }); await segarkan(rpc, galat); if (siapa === S.siapa) gambar();
    };
    const selesai = id => ubah(id, x => { x.selesai = new Date().toISOString(); S.data = [...S.data.filter(y => y !== x && !y.selesai), x, ...S.data.filter(y => y !== x && y.selesai)]; }, () => tandai(id, "selesai"), "Dicap beres.", () => buka(id));
    const buka = id => ubah(id, x => { x.selesai = null; }, () => tandai(id, "buka"), "Dibuka lagi.").then(ok => ok && ulang());
    const ganti = (id, baru, pesan) => { const x = cari(id); if (!x) return; const { jenis, teks, tanggal, jam } = x, y = { jenis, teks, tanggal, jam, ...baru }; return ubah(id, z => Object.assign(z, y), () => simpan(id, y.jenis, y.teks, y.tanggal, y.jam), pesan, () => ganti(id, { jenis, teks, tanggal, jam }, "Dikembalikan seperti tadi.")); };
    const buang = id => { const x = cari(id); if (!x) return; return ubah(id, y => { S.data = S.data.filter(z => z !== y); }, () => tandai(id, "buang"), "Dibuang.", () => kembali(id)); };
    const kembali = async id => { if (S.sibuk.has(id)) return; S.sibuk.add(id); try { await tandai(id, "kembalikan"); S.sampah = null; kabar("Dikembalikan."); await ulang(); } catch (e) { kabar(galat(e)); } finally { S.sibuk.delete(id); } };
    const naik = id => { const x = cari(id); if (!x) return; const L = hidup(S.data, x.jenis).map(y => y.id), baru = [id, ...L.filter(y => y !== id)];
      return ubah(id, () => { S.data = [x, ...S.data.filter(y => y !== x)]; }, () => rpc("kk_todo_urut", { p_id: baru }), "Ditaruh paling atas."); };

    function lembar(id) {
      const x = cari(id); if (!x) return; const L = hidup(S.data, x.jenis);
      D.innerHTML = `<form method="dialog"><h2 id="ctt-judul" tabindex="-1" autofocus>Ubah catatan</h2><label class="sr" for="ctt-ubah">Isi catatan</label><textarea id="ctt-ubah" maxlength="${MAKS}" rows="4">${esc(x.teks)}</textarea><div class="ctt-waktu"><label>Tanggal<input type="date" min="2020-01-01" max="2099-12-31" id="ctt-tanggal" value="${esc(x.tanggal || "")}"></label><label>Jam (boleh kosong)<input type="time" id="ctt-jam" value="${esc((x.jam || "").slice(0, 5))}"></label></div>
        <div class="ctt-kal" hidden><p>Simpan dan masukkan ke kalender</p><div class="ctt-pilih"><a data-kal="google" target="_blank" rel="noopener noreferrer">Google</a><a data-kal="hp" download="bon-masuk.ics">Kalender HP</a></div></div><p class="ctt-salah" role="alert"></p>
        <button type="button" class="ctt-catat" data-l="simpan">Simpan</button><p class="ctt-pindah">Pindahkan ke</p><div class="ctt-pilih">${Object.keys(NAMA).filter(j => j !== x.jenis).map(j => `<button type="button" data-l="${j}">${j === "giliran" ? "Rel bon" : NAMA[j]}</button>`).join("")}${L[0] !== x ? '<button type="button" data-l="atas">Paling atas</button>' : ""}</div>
        <div class="ctt-ujung"><button type="button" class="buang" data-l="buang">Buang</button><button type="submit">Tutup</button></div></form>`;
      const A = D.querySelector("textarea"), salah = D.querySelector(".ctt-salah"), tg = D.querySelector("#ctt-tanggal"), jm = D.querySelector("#ctt-jam"), kal = D.querySelector(".ctt-kal"), [kg, kh] = kal.querySelectorAll("a");
      const isian = () => ({ teks: A.value.trim(), tanggal: tg.value || null, jam: tg.value && jm.value || null });
      // Tautan disiapkan selagi mengetik, supaya ketukannya langsung membuka kalender dan tidak dianggap jendela liar.
      const siap = () => { const y = { ...x, ...isian() }; jm.disabled = !tg.value; kal.hidden = !y.tanggal || !y.teks; if (kal.hidden) return; kg.href = google(y); kh.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics(y, Date.now())); };
      D.oninput = siap; siap();
      const berubah = y => y.teks !== x.teks || y.tanggal !== (x.tanggal || null) || y.jam !== ((x.jam || "").slice(0, 5) || null);
      D.onclick = e => {
        if (e.target.closest("[data-kal]")) { const y = isian(); setTimeout(() => { D.close(); if (berubah(y)) ganti(id, y, "Tersimpan, kalender dibuka."); }, 0); return; }
        const b = e.target.closest("[data-l]"); if (!b) return; const k = b.dataset.l, y = isian(), t = y.teks;
        if (k !== "buang" && k !== "atas" && !t) { salah.textContent = "Isinya masih kosong."; A.focus(); return; }
        D.close();
        if (k === "buang") buang(id); else if (k === "atas") naik(id);
        else if (k === "simpan") { if (berubah(y)) ganti(id, y, "Catatan diubah."); }
        else ganti(id, { ...y, jenis: k }, "Pindah ke " + NAMA[k] + ".").then(ok => { if (ok && k !== "giliran") { S.buku = k; gambar(); } });
      };
      if (D.showModal) D.showModal(); else D.setAttribute("open", "");
    }

    I.onclick = async e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset, n = k => Number(d[k]);
      if (d.cttBeres) selesai(n("cttBeres")); else if (d.cttBuka) buka(n("cttBuka")); else if (d.cttUbah) lembar(n("cttUbah"));
      else if (d.cttJadi) { const x = cari(d.cttJadi); if (x) ganti(x.id, { jenis: "todo" }, "Pindah ke Nanti."); }
      else if (d.cttKembali) kembali(n("cttKembali"));
      else if (d.cttBuku) { S.buku = d.cttBuku; S.sampah = null; gambar(); I.querySelector(`[data-ctt-buku="${S.buku}"]`).focus({ preventScroll: true }); }
      else if ("cttSemua" in d) { S.semua = true; gambar(); }
      else if ("cttUlang" in d) { b.disabled = true; await segarkan(rpc, galat); gambar(); }
      else if ("cttSampah" in d) { b.disabled = true; try { S.sampah = sah(await rpc("kk_todo_daftar", { p_dibuang: true })); gambar(); } catch (x) { b.disabled = false; kabar(galat(x)); } }
    };
    F.onclick = e => { const b = e.target.closest("[data-ctt-tulis]"); if (!b) return; S.tulis = b.dataset.cttTulis; F.querySelectorAll("[data-ctt-tulis]").forEach(y => y.setAttribute("aria-pressed", y === b)); T.focus(); };
    T.oninput = () => tulisDraf(T.value);
    F.onsubmit = async e => {
      e.preventDefault(); const t = T.value.trim(), j = S.tulis, b = F.querySelector(".ctt-catat"); if (b.disabled) return;
      if (!t) { kabar("Tulis dulu catatannya."); T.focus(); return; }
      b.disabled = true;
      try {
        const id = await simpan(null, j, t), ada = !!cari(id);
        if (T.value.trim() === t) { T.value = ""; tulisDraf(""); }
        S.buku = j; await ulang(); kabar(ada ? "Catatan itu sudah ada." : j === "ide" ? "Ide dicatat." : "Dicatat di Nanti.", ada ? null : () => buang(id));
      } catch (x) { kabar(galat(x) + " Tulisanmu masih di kotak."); }
      b.disabled = false;
    };
    $("#ctt-pulang").onclick = e => { e.preventDefault(); pindah("beranda"); };
    // Kembali ke halaman ini dari chat: ambil catatan baru, kecuali sedang mengubah sesuatu.
    const lihat = () => { if (!I.isConnected) { g.document.removeEventListener("visibilitychange", lihat); return; } if (!g.document.hidden && !D.open && !S.sibuk.size) ulang(); };
    g.document.addEventListener("visibilitychange", lihat);
  }
  const api = { html, isi, jadwal, google, ics, kartu: s => kartu(s ? { orang: [], ...s } : S), menunggu: () => { const d = S.siapa ? S.sendiri : S.data; return d ? hidup(d, "giliran").length : -1; }, kapan, segarkan: punyaku, muat, ikat };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.CatatanAdmin = api;
})(typeof window !== "undefined" ? window : globalThis);
