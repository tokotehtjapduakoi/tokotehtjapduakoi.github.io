/* Perk member yang diisi pemilik sendiri (Admin > Member). Data: kk_perk_semua, kk_perk_simpan, kk_perk_hapus.
   Aturan sebenarnya (siapa boleh, kuota, sekali sehari) dijaga di database; layar ini hanya menampilkan dan mengirim. */
(function () {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const HARI = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  const CARA = [["kasir", "Kasir yang memberi", "Kasir menandai di Admin saat member menunjukkan akunnya."], ["poin_ganda", "Poin ganda", "Otomatis saat member memasukkan nota."], ["tarikan_ekstra", "Tarikan ekstra", "Otomatis, tambah satu tarikan kartu."]];
  let daftar = null;
  const hariIni = () => { const d = new Date(Date.now() + 8 * 36e5); return { iso: d.toISOString().slice(0, 10), h: d.getUTCDay() || 7 }; };
  const tgl = t => new Date(t + "T00:00:00Z").toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
  const cara = j => CARA.find(c => c[0] === j) || CARA[0];
  const teksHari = L => L.length === 7 ? "Setiap hari" : L.length === 2 && L.includes(6) && L.includes(7) ? "Sabtu dan Minggu" : L.map(h => HARI[h]).join(", ");
  function keadaan(p, k = hariIni()) {
    if (!p.aktif) return ["mati", "Dimatikan"];
    if (p.sampai && p.sampai < k.iso) return ["mati", "Sudah lewat"];
    if (p.mulai && p.mulai > k.iso) return ["nanti", "Mulai " + tgl(p.mulai)];
    if (p.kuota != null && p.terpakai >= p.kuota) return ["habis", "Habis bulan ini"];
    return p.hari.includes(k.h) ? ["jalan", "Jalan hari ini"] : ["nanti", "Menunggu harinya"];
  }
  const kupon = p => { const [k, t] = keadaan(p); return `<li><button type="button" class="pkm-kupon ${k}" data-perk="${esc(p.id)}" aria-label="Ubah perk ${esc(p.judul)}">
      <span class="pkm-atas"><b>${esc(p.judul)}</b><i>${t}</i></span>${p.detail ? `<span class="pkm-detail">${esc(p.detail)}</span>` : ""}
      <span class="pkm-hari" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 7].map(h => `<i${p.hari.includes(h) ? ' class="ya"' : ""}>${HARI[h].slice(0, 3)}</i>`).join("")}</span>
      <span class="pkm-bawah"><span>${esc(teksHari(p.hari))} · ${cara(p.jenis)[1]}</span><span>${p.kuota == null ? `Dipakai ${Number(p.terpakai) || 0} kali bulan ini` : `Dipakai ${Number(p.terpakai) || 0} dari ${Number(p.kuota)} bulan ini`}</span></span></button></li>`; };
  function html() {
    return `<section class="card pkm" id="perk-papan"><div class="pkm-kepala"><h2>Perk member</h2><p>Hadiah kecil untuk member. Kamu yang tentukan nama, hari, dan batasnya.</p></div>
      ${daftar.length ? `<ul class="pkm-daftar">${daftar.map(kupon).join("")}</ul>` : `<p class="pkm-kosong">Belum ada perk. Yang pertama bisa sesederhana gratis topping tiap Senin.</p>`}
      <button type="button" class="btn gold pkm-tambah" data-perk="">Tambah perk</button></section>`;
  }
  const contoh = p => `<span class="pkm-c-hari">${esc(p.hari.length ? teksHari(p.hari) : "Pilih harinya")}</span><b>${esc(p.judul || "Nama perk")}</b><span>${esc(p.detail || "Keterangan untuk member muncul di sini.")}</span>`;
  function lembar(p) {
    return `<form class="pkm-lembar" novalidate><h2>${p.id ? "Ubah perk" : "Perk baru"}</h2>
      <label>Nama perk<input name="judul" maxlength="40" autocomplete="off" placeholder="mis. Gratis topping" value="${esc(p.judul)}"></label>
      <label>Keterangan untuk member<textarea name="detail" maxlength="160" rows="2" placeholder="mis. 1 topping untuk 1 minuman">${esc(p.detail)}</textarea></label>
      <fieldset><legend>Cara diberikan</legend>${CARA.map(c => `<label class="pkm-cara"><input type="radio" name="jenis" value="${c[0]}"${cara(p.jenis)[0] === c[0] ? " checked" : ""}><span><b>${c[1]}</b>${c[2]}</span></label>`).join("")}</fieldset>
      <fieldset><legend>Hari</legend><div class="pkm-pilih">${[1, 2, 3, 4, 5, 6, 7].map(h => `<label><input type="checkbox" name="hari" value="${h}"${p.hari.includes(h) ? " checked" : ""}><span>${HARI[h]}</span></label>`).join("")}</div></fieldset>
      <label>Batas per bulan, untuk semua member<input name="kuota" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="mis. 30" value="${p.kuota ?? ""}"></label>
      <p class="pkm-catat">Dikosongkan berarti tanpa batas, jadi biayanya ikut tanpa batas.</p>
      <div class="pkm-dua"><label>Mulai<input type="date" name="mulai" value="${esc(p.mulai || "")}"></label><label>Sampai<input type="date" name="sampai" value="${esc(p.sampai || "")}"></label></div>
      <label class="pkm-nyala"><input type="checkbox" name="aktif"${p.aktif ? " checked" : ""}><span>Perk ini menyala</span></label>
      <p class="pkm-ingat" role="status" hidden></p>
      <div class="pkm-contoh" aria-live="polite"><small>Yang dilihat member</small><div>${contoh(p)}</div></div>
      <p class="pkm-galat" role="alert"></p>
      <div class="pkm-aksi"><button type="submit" class="btn">Simpan perk</button><button type="button" class="btn ghost" data-tutup>Batal</button>${p.id ? `<button type="button" class="pkm-hapus" data-hapus>Hapus perk ini</button>` : ""}</div></form>`;
  }
  function baca(f) {
    const d = new FormData(f), k = d.get("kuota").trim();
    return { judul: d.get("judul").trim(), detail: d.get("detail").trim(), jenis: d.get("jenis"), hari: d.getAll("hari").map(Number), kuota: k === "" ? null : /^\d+$/.test(k) ? +k : NaN, mulai: d.get("mulai") || null, sampai: d.get("sampai") || null, aktif: d.has("aktif") };
  }
  function periksa(p) {
    if (!p.judul) return ["judul", "Isi nama perknya dulu."];
    if (!p.hari.length) return ["hari", "Pilih minimal satu hari."];
    if (Number.isNaN(p.kuota) || p.kuota === 0 || p.kuota > 10000) return ["kuota", "Batas diisi angka mulai dari 1 sampai 10.000, atau dikosongkan."];
    if (p.mulai && p.sampai && p.sampai < p.mulai) return ["sampai", "Tanggal sampai lebih awal dari tanggal mulai."];
    return null;
  }
  const bentrok = (x, id) => x.jenis !== "poin_ganda" || !x.aktif ? [] : daftar.filter(y => y.id !== id && y.aktif && y.jenis === "poin_ganda" && y.hari.some(h => x.hari.includes(h)));
  // true = daftar perk baru sudah ada di database
  async function muat(rpc) {
    try { const L = await rpc("kk_perk_semua", {}); daftar = Array.isArray(L) ? L.map(p => ({ ...p, hari: (p.hari || []).map(Number) })) : null; }
    catch (e) { daftar = null; if (!/PGRST202|42883|could not find|does not exist/i.test((e && (e.code || "") + " " + e.message) || "")) throw e; }
    return !!daftar;
  }
  function ikat(akar, alat) {
    const papan = akar.querySelector("#perk-papan"); if (!papan) return;
    papan.onclick = e => {
      const b = e.target.closest("[data-perk]"); if (!b) return;
      const p = daftar.find(x => String(x.id) === b.dataset.perk) || { id: null, judul: "", detail: "", jenis: "kasir", hari: [], kuota: null, mulai: null, sampai: null, aktif: true };
      const d = document.createElement("dialog"); d.className = "pkm-dialog"; d.innerHTML = lembar(p); document.body.append(d); d.showModal();
      const f = d.querySelector("form"), galat = f.querySelector(".pkm-galat"), hapus = f.querySelector("[data-hapus]"); let sibuk = false;
      const beres = () => { if (!d.isConnected) return; d.remove(); const k = document.querySelector(`#perk-papan [data-perk="${CSS.escape(b.dataset.perk)}"]`); if (k) k.focus({ preventScroll: true }); }, tutup = () => { d.close(); beres(); };
      d.addEventListener("close", beres);
      d.addEventListener("cancel", ev => { if (sibuk) ev.preventDefault(); });
      f.querySelector("[data-tutup]").onclick = () => { if (!sibuk) tutup(); };
      const ingat = () => { const x = baca(f), b = bentrok(x, p.id), e = f.querySelector(".pkm-ingat"); e.hidden = !b.length; e.textContent = b.length ? `Perk "${b[0].judul}" juga poin ganda di hari yang sama. Bonusnya akan diberikan dua-duanya.` : ""; }; ingat();
      f.oninput = () => { ingat(); f.querySelector(".pkm-contoh>div").innerHTML = contoh(baca(f)); galat.textContent = ""; };
      const kirim = async (nama, isi, pesan) => {
        if (sibuk) return; sibuk = true; f.setAttribute("aria-busy", "true"); f.querySelectorAll("button").forEach(x => x.disabled = true);
        try { await alat.rpc(nama, isi); tutup(); alat.toast(pesan); await alat.segarkan(); }
        catch (err) { galat.textContent = alat.galat(err) + " Isianmu masih ada di sini."; sibuk = false; f.removeAttribute("aria-busy"); f.querySelectorAll("button").forEach(x => x.disabled = false); }
      };
      f.onsubmit = ev => {
        ev.preventDefault(); const x = baca(f), g = periksa(x);
        if (g) { galat.textContent = g[1]; f.querySelector(`[name="${g[0]}"]`).focus(); return; }
        kirim("kk_perk_simpan", { p_id: p.id, p_judul: x.judul, p_detail: x.detail, p_jenis: x.jenis, p_hari: x.hari, p_mulai: x.mulai, p_sampai: x.sampai, p_kuota: x.kuota, p_aktif: x.aktif }, "Perk tersimpan.");
      };
      if (hapus) hapus.onclick = () => { if (!hapus.dataset.ya) { hapus.dataset.ya = 1; hapus.textContent = "Yakin? Ketuk lagi untuk menghapus"; return; } kirim("kk_perk_hapus", { p_id: p.id }, "Perk dihapus."); };
    };
  }
  const api = { muat, html, ikat, keadaan, periksa, teksHari };
  if (typeof module !== "undefined") module.exports = api; else window.PerkAdmin = api;
})();
