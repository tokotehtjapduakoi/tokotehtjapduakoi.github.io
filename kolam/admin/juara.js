/* Hadiah Papan Juara (kolam/juara.sql) · bagian di tab Mahjong Admin Kolam Koi. Pemilik dan manajer; HPP hanya pemilik + 2 langkah.
   Semua hak diperiksa server (kk_juara_hadiah_*); di sini hanya tampilan. SQL belum dipasang → bagian ini tidak tampil.
   Dimuat sebelum admin.js, pola sama dengan keuangan.js: koiJuara({...}) mengembalikan {vJuara,bindJuara}. */
(function (g) {
"use strict";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bulat = (v, a, b) => Number.isInteger(v) && v >= a && v <= b ? v : null;
const rp = n => "Rp" + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const MINGGU = 5; // Juara Minggu dihitung 5 kali sebulan (bulan terpanjang), supaya anggaran tidak kurang
const namaPeringkat = p => p === 0 ? "Juara Minggu" : "Juara " + p;

// Hanya baris yang bentuknya benar; angka dari server dipakai kalau memang bilangan bulat.
function rapikan(d) {
  return d.map(h => h && { id: bulat(h.id, 1, Number.MAX_SAFE_INTEGER), peringkat: bulat(h.peringkat, 0, 50), nama: String(h.nama == null ? "" : h.nama),
    jumlah: bulat(h.jumlah, 1, 10), hari: bulat(h.berlaku_hari, 1, 90), hpp: bulat(h.hpp, 0, 1000000), aktif: h.aktif === true })
    .filter(h => h && h.id != null && h.peringkat != null && h.jumlah != null);
}
function biaya(baris) {
  const tampil = baris.filter(h => h.aktif);
  if (!tampil.length) return "";
  if (tampil.some(h => h.hpp == null)) return `<p class="keu-awas">Ada hadiah yang tampil tapi belum diisi HPP. Isi dulu supaya biayanya terhitung.</p>`;
  const total = tampil.reduce((s, h) => s + h.jumlah * h.hpp * (h.peringkat === 0 ? MINGGU : 1), 0);
  return `<div class="keu-baris total"><span>Perkiraan biaya hadiah yang tampil, per bulan</span><b>${rp(total)}</b></div>
    ${tampil.some(h => h.peringkat === 0) ? `<p class="small muted">Juara Minggu dihitung ${MINGGU} kali sebulan.</p>` : ""}`;
}
function html(d, o) {
  if (!Array.isArray(d)) return "";
  o = o || {};
  const baris = rapikan(d), e = baris.find(h => h.id === o.ubah) || null, pilih = e ? e.peringkat : 1;
  const opsi = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].concat(pilih > 10 ? [pilih] : []);
  return `<section class="card" id="jr"><h2>Hadiah Papan Juara</h2>
    <p class="small muted">Hadiah yang dicentang "Tampilkan" langsung terlihat pelanggan di Papan Juara. Voucher belum keluar otomatis: serahkan sendiri ke pemenang di akhir bulan.</p>
    ${baris.length ? `<div>${baris.map(h => `<div class="keu-baris"><span><b>${namaPeringkat(h.peringkat)}</b> · ${h.jumlah} ${esc(h.nama)}
        <br><span class="small muted">berlaku ${h.hari || 30} hari · ${h.aktif ? "tampil di Papan Juara" : "disembunyikan"}${o.hpp && h.hpp != null ? ` · HPP ${rp(h.hpp)} per buah` : ""}</span></span>
      <span class="row" style="gap:8px;flex:none"><button type="button" class="btn sm ghost" data-jr-ubah="${h.id}" aria-label="Ubah ${namaPeringkat(h.peringkat)}: ${esc(h.nama)}">Ubah</button>
        <button type="button" class="btn sm ghost" data-jr-hapus="${h.id}" aria-label="Hapus ${namaPeringkat(h.peringkat)}: ${esc(h.nama)}">Hapus</button></span></div>`).join("")}
      ${o.hpp ? biaya(baris) : ""}</div>`
      : `<p class="small muted">Belum ada hadiah. Papan Juara tetap jalan tanpa hadiah sampai kamu menambah satu baris dan mencentang "Tampilkan".</p>`}
    <form id="jr-form" class="keu-form" novalidate><h3>${e ? "Ubah hadiah" : "Tambah hadiah"}</h3><input type="hidden" id="jr-id" value="${e ? e.id : ""}">
      <label>Untuk peringkat<select id="jr-peringkat" class="txt">${opsi.map(p => `<option value="${p}"${p === pilih ? " selected" : ""}>${namaPeringkat(p)}</option>`).join("")}</select></label>
      <label>Nama hadiah<input id="jr-nama" class="txt" style="text-transform:none" maxlength="80" autocomplete="off" placeholder="Teh Tarik SIZE M" value="${e ? esc(e.nama) : ""}"></label>
      <div class="dua"><label>Jumlah voucher (1 sampai 10)<input id="jr-jumlah" class="txt" inputmode="numeric" autocomplete="off" value="${e ? e.jumlah : 1}"></label>
        <label>Berlaku (hari)<input id="jr-hari" class="txt" inputmode="numeric" autocomplete="off" value="${e ? e.hari || 30 : 30}"></label></div>
      ${o.hpp ? `<label>HPP per buah (Rp), hanya terlihat pemilik<input id="jr-hpp" class="txt" inputmode="numeric" autocomplete="off" value="${e && e.hpp != null ? e.hpp : ""}"></label>` : ""}
      <label class="row" for="jr-aktif" style="display:flex;flex-wrap:nowrap;justify-content:flex-start;gap:10px;min-height:44px"><input id="jr-aktif" type="checkbox"${e && e.aktif ? " checked" : ""}><span>Tampilkan di Papan Juara pelanggan</span></label>
      <p id="jr-galat" class="keu-awas" role="alert" hidden></p>
      <div class="row" style="gap:8px"><button type="submit" class="btn" style="flex:1">${e ? "Simpan perubahan" : "Tambah hadiah"}</button>
        ${e ? `<button type="button" class="btn ghost" id="jr-batal">Batal</button>` : ""}</div></form></section>`;
}
// Isian → parameter kk_juara_hadiah_simpan. Server memeriksa ulang semuanya; ini supaya pesannya jelas sebelum dikirim.
function baca(v, bolehHpp) {
  const angka = (s, kosong) => { const t = String(s == null ? "" : s).trim(); return t === "" ? kosong : /^[\d.]+$/.test(t) ? Number(t.replace(/\./g, "")) : NaN; };
  const tolak = pesan => ({ ok: false, pesan });
  const nama = String(v.nama || "").trim(), per = angka(v.peringkat, NaN), jml = angka(v.jumlah, 1), hari = angka(v.hari, 30), hpp = bolehHpp ? angka(v.hpp, null) : null, id = angka(v.id, null);
  if (bulat(per, 0, 50) == null) return tolak("Peringkat belum dipilih.");
  if (!nama) return tolak("Nama hadiah belum diisi.");
  if (nama.length > 80) return tolak("Nama hadiah paling panjang 80 huruf.");
  if (bulat(jml, 1, 10) == null) return tolak("Jumlah voucher harus 1 sampai 10.");
  if (bulat(hari, 1, 90) == null) return tolak("Masa berlaku harus 1 sampai 90 hari.");
  if (hpp != null && bulat(hpp, 0, 1000000) == null) return tolak("HPP harus angka 0 sampai 1.000.000.");
  if (id != null && bulat(id, 1, Number.MAX_SAFE_INTEGER) == null) return tolak("Baris ini tidak dikenali. Muat ulang admin.");
  return { ok: true, p: { p_id: id, p_peringkat: per, p_nama: nama, p_jumlah: jml, p_berlaku_hari: hari, p_hpp: hpp, p_aktif: v.aktif === true } };
}
function koiJuara({ $, rpc, toast, errMsg, render, owner, mfaOk }) {
  let daftar = null, ubah = null, fokus = false, sibuk = false;
  const hpp = () => !!owner() && !!mfaOk();
  async function vJuara() {
    try { daftar = await rpc("kk_juara_hadiah_baca"); } catch (e) { daftar = null; if (KoiMfa.sesiHabis(e)) throw e; return ""; }
    return html(daftar, { hpp: hpp(), ubah });
  }
  async function kerja(f, pesan) {
    if (sibuk) return; sibuk = true; // ketuk dua kali tidak mengirim dua kali
    try { await f(); toast(pesan); ubah = null; await render(); } catch (e) { toast(errMsg(e)); } finally { sibuk = false; }
  }
  function bindJuara() {
    const f = $("jr-form"); if (!f) return;
    if (fokus) { fokus = false; $("jr-nama").focus(); }
    f.onsubmit = e => {
      e.preventDefault();
      const r = baca({ id: $("jr-id").value, peringkat: $("jr-peringkat").value, nama: $("jr-nama").value, jumlah: $("jr-jumlah").value, hari: $("jr-hari").value,
        hpp: $("jr-hpp") ? $("jr-hpp").value : "", aktif: $("jr-aktif").checked }, hpp());
      const g = $("jr-galat"); g.hidden = r.ok; g.textContent = r.ok ? "" : r.pesan;
      if (r.ok) kerja(() => rpc("kk_juara_hadiah_simpan", r.p), "Hadiah tersimpan.");
    };
    const b = $("jr-batal"); if (b) b.onclick = () => { ubah = null; render(); };
    document.querySelectorAll("[data-jr-ubah]").forEach(t => t.onclick = () => { ubah = Number(t.dataset.jrUbah); fokus = true; render(); });
    document.querySelectorAll("[data-jr-hapus]").forEach(t => t.onclick = () => {
      if (!t.dataset.ok) { t.dataset.ok = 1; t.textContent = "Yakin?"; return; }
      kerja(() => rpc("kk_juara_hadiah_hapus", { p_id: Number(t.dataset.jrHapus) }), "Hadiah dihapus.");
    });
  }
  return { vJuara, bindJuara };
}
const api = { html, baca };
if (typeof module === "object" && module.exports) module.exports = api;
else { g.JuaraAdmin = api; g.koiJuara = koiJuara; }
})(typeof window !== "undefined" ? window : globalThis);
