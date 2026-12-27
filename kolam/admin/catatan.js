/* Admin: Catatan pemilik (rel bon = giliran kamu, buku = Nanti, Ide, Beres). Khusus pemilik + 2 langkah.
   Server: kolam/todo.sql (kk_todo_*), yang memutuskan siapa boleh membaca. Repo publik: isi catatan tidak pernah ditulis di sini.
   html() dan kartu() murni teks supaya bisa diuji tanpa DOM. Pilihan pemilik 27 Des: campuran rel bon + buku catatan. */
(function (g) {
  "use strict";
  const MAKS = 500, BON = 5, BERES = 30, DRAF = "koi-catatan-draf";
  const NAMA = { giliran: "rel bon", todo: "Nanti", ide: "Ide" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const HARI = 864e5, wita = t => Math.floor((t + 8 * 36e5) / HARI);
  const S = { data: null, galat: "", buku: "todo", tulis: "todo", semua: false, sampah: null, sibuk: new Set() };

  function kapan(s, kini) {
    const t = Date.parse(s); if (!t) return "";
    const n = wita(kini) - wita(t);
    return n <= 0 ? "hari ini" : n === 1 ? "kemarin" : n < 7 ? n + " hari lalu" : new Date(t).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "short" });
  }
  const sah = d => (Array.isArray(d) ? d : []).filter(x => x && Number.isInteger(x.id) && NAMA[x.jenis] && typeof x.teks === "string");
  const hidup = (d, j) => d.filter(x => x.jenis === j && !x.selesai);
  const beres = d => d.filter(x => x.selesai);
  const lagi = x => `<button type="button" class="ctt-lagi" data-ctt-ubah="${x.id}" aria-label="Ubah atau pindahkan: ${esc(x.teks.slice(0, 60))}">•••</button>`;
  const cek = x => `<button type="button" class="ctt-cek${x.selesai ? " ya" : ""}" data-ctt-${x.selesai ? "buka" : "beres"}="${x.id}" aria-label="${x.selesai ? "Belum beres, buka lagi" : "Tandai beres"}: ${esc(x.teks.slice(0, 60))}"></button>`;
  const LAMPU = '<span class="ctt-lampu"><svg width="26" height="30" viewBox="-1 -1 28 31" aria-hidden="true" fill="#F2D98C" stroke="#1F2A25" stroke-width="2.4" stroke-linejoin="round"><path d="M8 21c0-4-5-5-5-11a10 10 0 0 1 20 0c0 6-5 7-5 11z"/><path d="M9 26h8" stroke-linecap="round"/></svg></span>';

  function bon(x, i, kini) {
    const k = kapan(x.dibuat, kini), panjang = x.teks.length > 180;
    return `<li class="ctt-bon${i ? "" : " besar"}" data-ctt="${x.id}"><span class="ctt-jepit" aria-hidden="true"></span><div class="ctt-kertas"><div class="ctt-no"><span>No. ${String(i + 1).padStart(2, "0")}</span>${i ? "" : "<span>Paling atas</span>"}</div>
      <p class="ctt-teks${panjang ? " potong" : ""}">${esc(x.teks)}</p>${panjang ? `<button type="button" class="ctt-tautan" data-ctt-ubah="${x.id}">Baca semua</button>` : ""}<p class="ctt-asal">${esc(x.asal ? x.asal + (k ? ", " + k : "") : k)}</p>
      <div class="ctt-kaki"><button type="button" class="ctt-tombol" data-ctt-beres="${x.id}" aria-label="Beres: ${esc(x.teks.slice(0, 60))}">Beres</button>${lagi(x)}</div></div></li>`;
  }
  function halaman(s, kini) {
    const d = s.data;
    if (s.buku === "beres") {
      const L = beres(d);
      return (L.length ? `<ul class="ctt-baris">${L.slice(0, BERES).map(x => `<li class="sudah" data-ctt="${x.id}">${cek(x)}<p><s>${esc(x.teks)}</s></p><span class="ctt-cap" aria-hidden="true">Beres</span></li>`).join("")}</ul>` : `<p class="ctt-kosong">Cap merahnya masih kering. Yang kamu bereskan dicap di sini.</p>`) +
        (s.sampah ? `<h3>Yang dibuang</h3>${s.sampah.length ? `<ul class="ctt-baris">${s.sampah.map(x => `<li data-ctt="${x.id}"><span class="ctt-lampu"></span><p>${esc(x.teks)}<button type="button" class="ctt-tautan" data-ctt-kembali="${x.id}">Kembalikan</button></p></li>`).join("")}</ul>` : `<p class="ctt-kosong">Tidak ada yang dibuang.</p>`}`
          : `<p class="ctt-bawah"><button type="button" class="ctt-tautan" data-ctt-sampah>Lihat yang dibuang</button></p>`);
    }
    const L = hidup(d, s.buku), ide = s.buku === "ide";
    if (!L.length) return `<p class="ctt-kosong">${ide ? "Belum ada ide di halaman ini. Yang iseng pun boleh ditulis." : "Halaman ini bersih. Tulis di kotak bawah kalau ada yang teringat."}</p>`;
    return `<ul class="ctt-baris">${L.map(x => `<li data-ctt="${x.id}">${ide ? LAMPU : cek(x)}<p>${esc(x.teks)}${ide ? `<button type="button" class="ctt-tautan" data-ctt-jadi="${x.id}">Jadikan to-do</button>` : ""}</p>${lagi(x)}</li>`).join("")}</ul>`;
  }
  // Isi yang digambar ulang tiap ada perubahan; kotak tulis di luar ini supaya ketikan tidak pernah hilang.
  function isi(s, kini) {
    if (!s.data) return `<div class="ctt-dinding"><ul class="ctt-rak"><li class="ctt-bon besar"><span class="ctt-jepit" aria-hidden="true"></span><div class="ctt-kertas"><p class="ctt-teks">Catatanmu belum terbuka</p><p class="ctt-asal">${esc(s.galat || "Belum ada jawaban dari server.")} Tidak ada yang hilang.</p><div class="ctt-kaki"><button type="button" class="ctt-tombol" data-ctt-ulang>Buka lagi</button></div></div></li></ul></div>`;
    const G = hidup(s.data, "giliran"), L = s.semua ? G : G.slice(0, BON), sisa = G.length - L.length;
    const tab = [["todo", "Nanti", hidup(s.data, "todo").length], ["ide", "Ide", hidup(s.data, "ide").length], ["beres", "Beres", beres(s.data).length]];
    return `<section class="ctt-dinding" aria-label="Menunggu kamu">${G.length ? `<ul class="ctt-rak">${L.map((x, i) => bon(x, i, kini)).join("")}</ul>${sisa > 0 ? `<button type="button" class="ctt-semua" data-ctt-semua>Lihat ${sisa} bon lagi</button>` : ""}`
      : `<div class="ctt-rel"></div><p class="ctt-lega">Relnya kosong. Kucingnya boleh tidur.</p>`}</section>
      <section class="ctt-meja" aria-labelledby="ctt-buku"><div class="ctt-sampul"><h2 id="ctt-buku">Buku catatan</h2><div class="ctt-pembatas">${tab.map(([k, n, j]) => `<button type="button" class="b-${k}" data-ctt-buku="${k}" aria-pressed="${s.buku === k}">${n} ${j}</button>`).join("")}</div>
      <div class="ctt-hal">${halaman(s, kini)}</div></div></section>`;
  }
  const jumlah = s => { const n = s.data ? hidup(s.data, "giliran").length : 0; return !s.data ? "Belum terbuka" : n ? n + " menunggu kamu" : "Tidak ada yang menunggu"; };
  function html(s, kini, draf) {
    return `<div class="ctt" id="ctt"><header class="ctt-kepala"><div class="ctt-atas"><a href="#beranda" id="ctt-pulang">‹ Admin</a><span>Hanya kamu</span></div><h1>Bon masuk</h1><p id="ctt-jumlah">${esc(jumlah(s))}</p><img src="/assets/adegan/kucing-duduk.svg" alt="" width="118" height="107"></header>
      <div id="ctt-isi">${isi(s, kini)}</div></div>
      <form class="ctt-tulis" id="ctt-form"><div class="ctt-dalam"><div class="ctt-pil" role="group" aria-label="Tulis sebagai">${[["todo", "To-do"], ["ide", "Ide"]].map(([k, n]) => `<button type="button" data-ctt-tulis="${k}" aria-pressed="${s.tulis === k}">${n}</button>`).join("")}</div>
      <div class="ctt-ketik"><label class="sr" for="ctt-teks">Catatan baru</label><input id="ctt-teks" maxlength="${MAKS}" autocomplete="off" enterkeyhint="done" placeholder="Tulis yang terlintas" value="${esc(draf)}"><button type="submit" class="ctt-catat">Catat</button></div></div></form>
      <div class="ctt-kabar" id="ctt-kabar" role="status" hidden></div><dialog class="ctt-lembar" id="ctt-lembar" aria-labelledby="ctt-judul"></dialog>`;
  }
  // Kartu ringkas di Beranda Admin. Kosong bila databasenya belum dipasang.
  function kartu(s) {
    if (!s.data) return s.galat ? `<a class="ctt-kartu" href="#catatan"><span class="ctt-kk"><b>Bon masuk</b><span>Buka ›</span></span><span class="ctt-kisi"><span>Belum terbuka. Ketuk untuk mencoba.</span></span></a>` : "";
    const G = hidup(s.data, "giliran");
    return `<a class="ctt-kartu" href="#catatan"><span class="ctt-kk"><b>Bon masuk: ${G.length}</b><span>Buka ›</span></span><span class="ctt-kisi">${G.length ? G.slice(0, 2).map(x => `<span>${esc(x.teks)}</span>`).join("") : `<span>Tidak ada yang menunggu. ${hidup(s.data, "ide").length} ide tersimpan.</span>`}</span></a>`;
  }

  const bacaDraf = () => { try { return String(g.localStorage.getItem(DRAF) || "").slice(0, MAKS); } catch (e) { return ""; } };
  const tulisDraf = t => { try { t ? g.localStorage.setItem(DRAF, t) : g.localStorage.removeItem(DRAF); } catch (e) { } };
  const belumDipasang = e => !!e && (e.code === "PGRST202" || e.code === "42883");
  async function segarkan(rpc, galat) {
    try { S.data = sah(await rpc("kk_todo_daftar", { p_dibuang: false })); S.galat = ""; }
    catch (e) { S.data = null; S.galat = belumDipasang(e) ? "" : galat(e); }
  }
  async function muat(rpc, galat) { S.sampah = null; S.semua = false; await segarkan(rpc, galat); return html(S, Date.now(), bacaDraf()); }

  function ikat(app, rpc, galat, pindah) {
    const $ = q => app.querySelector(q), I = $("#ctt-isi"), F = $("#ctt-form"), K = $("#ctt-kabar"), D = $("#ctt-lembar"), T = $("#ctt-teks"); if (!I) return;
    const cari = id => (S.data || []).find(x => x.id === Number(id));
    const gambar = () => { if (!I.isConnected) return; I.innerHTML = isi(S, Date.now()); $("#ctt-jumlah").textContent = jumlah(S); };
    let jam = 0;
    function kabar(teks, urung) {
      clearTimeout(jam); K.hidden = false; K.innerHTML = `<span>${esc(teks)}</span>${urung ? '<button type="button">Urungkan</button>' : ""}`;
      if (urung) K.querySelector("button").onclick = () => { K.hidden = true; urung(); };
      jam = setTimeout(() => { K.hidden = true; }, urung ? 8000 : 4000);
    }
    // Satu perubahan: tampil dulu, lalu simpan. Gagal = daftar dikembalikan seperti semula. Ketukan kedua pada catatan yang sama diabaikan.
    async function ubah(id, coba, simpan, pesan, urung) {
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
    const simpan = (id, jenis, teks) => rpc("kk_todo_simpan", { p_id: id, p_jenis: jenis, p_teks: teks });
    const ulang = async () => { const d = S.data; await segarkan(rpc, galat); if (!S.data && d) { S.data = d; } gambar(); };
    const selesai = id => ubah(id, x => { x.selesai = new Date().toISOString(); S.data = [...S.data.filter(y => y !== x && !y.selesai), x, ...S.data.filter(y => y !== x && y.selesai)]; }, () => tandai(id, "selesai"), "Dicap beres.", () => buka(id));
    const buka = id => ubah(id, x => { x.selesai = null; }, () => tandai(id, "buka"), "Dibuka lagi.").then(ok => ok && ulang());
    const ganti = (id, jenis, teks, pesan) => { const x = cari(id); if (!x) return; const j = x.jenis, t = x.teks; return ubah(id, y => { y.jenis = jenis; y.teks = teks; }, () => simpan(id, jenis, teks), pesan, () => ganti(id, j, t, "Dikembalikan seperti tadi.")); };
    const buang = id => { const x = cari(id); if (!x) return; return ubah(id, y => { S.data = S.data.filter(z => z !== y); }, () => tandai(id, "buang"), "Dibuang.", () => kembali(id)); };
    const kembali = async id => { if (S.sibuk.has(id)) return; S.sibuk.add(id); try { await tandai(id, "kembalikan"); S.sampah = null; kabar("Dikembalikan."); await ulang(); } catch (e) { kabar(galat(e)); } finally { S.sibuk.delete(id); } };
    const naik = id => { const x = cari(id); if (!x) return; const L = hidup(S.data, x.jenis).map(y => y.id), baru = [id, ...L.filter(y => y !== id)];
      return ubah(id, () => { S.data = [x, ...S.data.filter(y => y !== x)]; }, () => rpc("kk_todo_urut", { p_id: baru }), "Ditaruh paling atas."); };

    function lembar(id) {
      const x = cari(id); if (!x) return; const L = hidup(S.data, x.jenis);
      D.innerHTML = `<form method="dialog"><h2 id="ctt-judul">Ubah catatan</h2><label class="sr" for="ctt-ubah">Isi catatan</label><textarea id="ctt-ubah" maxlength="${MAKS}" rows="4">${esc(x.teks)}</textarea><p class="ctt-salah" role="alert"></p>
        <button type="button" class="ctt-catat" data-l="simpan">Simpan</button><p class="ctt-pindah">Pindahkan ke</p><div class="ctt-pilih">${Object.keys(NAMA).filter(j => j !== x.jenis).map(j => `<button type="button" data-l="${j}">${j === "giliran" ? "Rel bon" : NAMA[j]}</button>`).join("")}${L[0] !== x ? '<button type="button" data-l="atas">Paling atas</button>' : ""}</div>
        <div class="ctt-ujung"><button type="button" class="buang" data-l="buang">Buang</button><button type="submit">Tutup</button></div></form>`;
      const A = D.querySelector("textarea"), salah = D.querySelector(".ctt-salah");
      D.onclick = e => {
        const b = e.target.closest("[data-l]"); if (!b) return; const k = b.dataset.l, t = A.value.trim();
        if (k !== "buang" && k !== "atas" && !t) { salah.textContent = "Isinya masih kosong."; A.focus(); return; }
        D.close();
        if (k === "buang") buang(id); else if (k === "atas") naik(id);
        else if (k === "simpan") { if (t !== x.teks) ganti(id, x.jenis, t, "Catatan diubah."); }
        else ganti(id, k, t, "Pindah ke " + NAMA[k] + ".").then(ok => { if (ok && k !== "giliran") { S.buku = k; gambar(); } });
      };
      if (D.showModal) D.showModal(); else D.setAttribute("open", "");
    }

    I.onclick = async e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset, n = k => Number(d[k]);
      if (d.cttBeres) selesai(n("cttBeres")); else if (d.cttBuka) buka(n("cttBuka")); else if (d.cttUbah) lembar(n("cttUbah"));
      else if (d.cttJadi) { const x = cari(d.cttJadi); if (x) ganti(x.id, "todo", x.teks, "Pindah ke Nanti."); }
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
  const api = { html, isi, kartu: s => kartu(s || S), kapan, segarkan, muat, ikat };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.CatatanAdmin = api;
})(typeof window !== "undefined" ? window : globalThis);
