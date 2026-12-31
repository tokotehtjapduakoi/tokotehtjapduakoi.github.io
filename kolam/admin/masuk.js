/* Admin > Beranda: karyawan yang minta masuk (kasir/masuk-acc.sql). Khusus pemilik + 2 langkah, dijaga server.
   Kartu ini menggambar dirinya sendiri: menyegarkan tiap 20 detik tanpa menggambar ulang Beranda. */
(function (g) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const jam = t => new Date(t).toLocaleTimeString("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit" }).replace(":", ".");
  const kode = k => `${String(k).slice(0, 4)}-${String(k).slice(4, 8)}`.toUpperCase();
  const gbr = (n, w = 156, h = 88) => `<img src="../../assets/adegan/${n}.svg" width="${w}" height="${h}" alt="">`;
  let d = null, belumAda = false, putus = false, sibuk = "", yakin = "", kabar = null, kunci = 0, jari = false, buka = false, seri = 0, X = null;

  async function muat(rpc) {
    const s = ++seri;
    try { const x = await rpc("pos_masuk_daftar"); if (s === seri) { d = x; putus = belumAda = false; } }
    catch (e) {
      if (s !== seri) return;
      if (/PGRST202|could not find the function/i.test((e.code || "") + e.message)) { d = null; belumAda = true; }
      else { putus = true; if (X && g.KoiMfa && g.KoiMfa.sesiHabis(e)) X.galat(e); }
    }
  }
  const tombol = (sifat, m, teks, nama, cls = "") => `<button type="button" class="btn${cls}" data-ma-${sifat}="${esc(m.id)}" aria-label="${esc(nama)}"${sibuk ? " disabled" : ""}>${teks}</button>`;
  const vMinta = m => `<article class="ma-minta"><div class="ma-atas"><div><h2>${esc(m.nama)} mau masuk</h2><b class="ma-jam">${jam(m.diminta)}</b></div>${gbr("masuk-tunggu")}</div>
    ${m.hp_baru || m.luar ? `<p>${m.hp_baru ? `<span class="ma-tanda">HP baru</span> ` : ""}${m.luar ? `<span class="ma-tanda awas">Di luar jadwal</span>` : ""}</p>` : ""}
    <p class="small muted">${m.jadwal ? `Jadwal ${esc(m.jadwal)}<br>` : ""}${esc(m.hp || "HP")} · ${esc(kode(m.kode))}</p>
    <div class="ma-aksi">${tombol("ok", m, sibuk === m.id ? "Mengirim..." : "Setujui", "Setujui " + m.nama)}${tombol("tolak", m, "Tolak", "Tolak " + m.nama, " ghost")}</div></article>`;
  const vAktif = l => l.length ? `<div class="ma-aktif"><h3>Sedang boleh masuk</h3><ul>${l.map(m => `<li><div><b>${esc(m.nama)}</b><small>${m.shift ? "Sedang buka toko · " : ""}${new Date(m.habis) > new Date() ? `sampai ${jam(m.habis)}` : "sampai toko tutup"}</small></div>${tombol("usir", m, sibuk === m.id ? "Mengirim..." : yakin === m.id ? "Yakin? Ketuk lagi" : "Keluarkan", "Keluarkan " + m.nama + (yakin === m.id ? ", ketuk lagi untuk yakin" : ""), " sm ghost")}</li>${m.shift && yakin === m.id ? `<li class="awas">Tokonya masih buka di HP itu. Sesudah ini tutup lacinya di Kasir, Atur, Laci kas.</li>` : ""}`).join("")}</ul></div>` : "";
  function html() {
    if (belumAda) return "";
    if (!d) return putus ? `<section class="card ma"><div class="ma-tenang">${gbr("kucing-jam", 72, 72)}<div><h2>Daftar minta masuk belum termuat</h2><button type="button" class="btn sm" id="ma-ulang">Coba lagi</button></div></div></section>`
      : `<section class="card ma" aria-busy="true"><div class="ma-tenang">${gbr("kucing-duduk", 72, 72)}<h2>Melihat siapa yang minta masuk...</h2></div></section>`;
    if (!d.nyala) return `<section class="card ma"><p><b class="awas">Persetujuan masuk mati.</b> Semua akun karyawan bisa masuk. <a href="../../kasir/?dari=admin#atur">Nyalakan di Kasir, Atur</a></p></section>`;
    const L = d.menunggu || [], K = kabar && `<p class="ma-kabar${kabar[1] ? " awas" : ""}">${esc(kabar[0])}</p>`;
    const A = d.aktif || [], baris = A.length ? `<details class="sepi"${buka ? " open" : ""}><summary><b>Karyawan masuk</b><span>${A.length} orang</span></summary>${vAktif(A)}</details>` : `<p class="sepi"><b>Karyawan masuk</b><span>belum ada</span></p>`;
    if (!L.length && !K) return baris;
    return `<section class="card ma${L.length ? " ada" : ""}">${K || ""}${L.map(vMinta).join("")}</section>${baris}`;
  }
  function gambar() {
    if (!X || !X.el.isConnected) return;
    const f = document.activeElement, a = f && X.el.contains(f) ? [...f.attributes].find(x => x.name.startsWith("data-ma-")) : null, baru = html();
    if (X.lama === baru) return; X.lama = baru; X.isi.innerHTML = baru;
    if (a) { const t = X.el.querySelector(`[${a.name}="${CSS.escape(a.value)}"]`) || X.el.querySelector("h2"); if (t) { if (t.tagName === "H2") t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  }
  const ada = id => [...(d && d.menunggu || []), ...(d && d.aktif || [])].find(m => m.id === id);
  async function kerja(fn, args, selesai, sudah) {
    if (sibuk) return; sibuk = args.p_id; yakin = ""; kabar = null; gambar();
    let e = null; try { await X.rpc(fn, args); } catch (x) { e = x; }
    await muat(X.rpc); sibuk = "";
    if (!e || (!putus && sudah())) { kabar = [selesai]; if (d) { d.menunggu = (d.menunggu || []).filter(m => m.id !== args.p_id); if (fn === "pos_masuk_keluarkan") d.aktif = (d.aktif || []).filter(m => m.id !== args.p_id); } }
    else { const p = X.galat(e); kabar = [putus ? `Belum terkirim. ${p}` : p, true]; }
    kunci = Date.now() + 800; gambar(); X.kata.textContent = kabar[0]; // kartu berikutnya naik ke tempat jari: ketukan kedua diabaikan sebentar
  }
  function klik(ev) {
    const r = ev.target.closest("summary"); if (r) { buka = !r.parentNode.open; return; }
    const b = ev.target.closest("button"); if (!b || sibuk || Date.now() < kunci) return;
    if (b.id === "ma-ulang") { b.disabled = true; muat(X.rpc).then(() => { X.lama = null; gambar(); }); return; }
    const s = b.dataset, id = s.maOk || s.maTolak || s.maUsir, m = id && ada(id); if (!m) return;
    if (s.maUsir) { if (yakin !== id) { yakin = id; kunci = Date.now() + 500; gambar(); return; } return kerja("pos_masuk_keluarkan", { p_id: id }, `${m.nama} sudah dikeluarkan.`, () => !ada(id)); }
    const ok = !!s.maOk; kerja("pos_masuk_putus", { p_id: id, p_ok: ok }, `${m.nama} ${ok ? "boleh masuk hari ini." : "ditolak."}`, () => ok && (d.aktif || []).some(x => x.id === id));
  }
  async function segarkan() {
    if (!X || !X.el.isConnected || document.hidden || sibuk || jari || belumAda) return;
    const dulu = d && (d.menunggu || []).map(m => m.id); await muat(X.rpc); if (sibuk || jari) return;
    const baru = dulu && d && d.nyala ? (d.menunggu || []).filter(m => !dulu.includes(m.id)) : [];
    if (baru.length) { kabar = null; kunci = Date.now() + 800; X.toast(`${baru[baru.length - 1].nama} mau masuk.`); }
    gambar();
  }
  function pasang(el, o) { el.innerHTML = `<div class="sr" role="status"></div><div></div>`; X = { ...o, el, kata: el.firstChild, isi: el.lastChild, lama: null }; el.onclick = klik; el.onpointerdown = () => { jari = true; }; buka = false; gambar(); if (!d && !putus && !belumAda) muat(o.rpc).then(gambar); }
  if (typeof document !== "undefined") {
    for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => setTimeout(() => { jari = false; }, 0));
    document.addEventListener("visibilitychange", segarkan); setInterval(segarkan, 20000);
  }
  g.MasukAdmin = { muat, pasang, lupa: () => { d = null; putus = belumAda = false; sibuk = yakin = ""; kabar = null; seri++; }, minta: id => !!(d && d.nyala && (d.menunggu || []).some(m => id.startsWith(m.kode))) };
})(window);
