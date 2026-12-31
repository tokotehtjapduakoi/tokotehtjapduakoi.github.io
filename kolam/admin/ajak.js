/* Hadiah Ajak Teman yang diisi pemilik sendiri (Admin > Member). Data: kk_ajak_hadiah_baca, kk_ajak_hadiah_simpan (kolam/ajak-hadiah.sql).
   Siapa yang boleh dan panjang nama dijaga di database; layar ini hanya menampilkan dan mengirim. */
(function () {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Kasir mengenali isi voucher dari namanya
  const KASIR = { minuman: "Di Kasir: 1 minuman SIZE M.", booth: "Di Kasir: Struk Kenangan.", roti: "Di Kasir: Roti (hadiah).", upgrade: "Di Kasir: selisih SIZE M ke SIZE L.", bebas: "Di Kasir: barang pertama di nota jadi gratis." };
  let d = null;
  const isian = (id, label, nilai, jenis) => `<label for="${id}">${label}<input id="${id}" class="txt" style="text-transform:none" maxlength="60" autocomplete="off" aria-describedby="${id}-k" value="${esc(nilai)}"></label><p class="small muted" id="${id}-k">${nilai ? KASIR[jenis] || KASIR.bebas : "Tidak ada hadiah."}</p>`;
  const beda = () => d.lama && (d.lama.teman !== d.teman || d.lama.pengajak !== d.pengajak);
  function html(tanya) {
    return `<section class="card" id="ajak-atur"><h2>Hadiah Ajak Teman</h2>${tanya("Teman baru belanja pertama, hadiahnya keluar.", `Belanja pertama teman minimal Rp${Number(d.min).toLocaleString("id-ID")}. Pengajak dapat paling banyak ${Number(d.maks)} kali per bulan. Voucher yang sudah terbit tidak ikut berubah.`, "ajak-teman")}
      ${isian("aj-teman", "Teman baru dapat (kosong = tidak ada)", d.teman, d.jenis_teman)}
      ${isian("aj-pengajak", "Yang mengajak dapat", d.pengajak, d.jenis_pengajak)}
      <button type="button" class="btn" id="aj-simpan">Simpan hadiah</button>
      ${beda() ? `<p class="small muted">Sebelumnya: ${esc(d.lama.teman || "tanpa hadiah")} dan ${esc(d.lama.pengajak)}.</p><button type="button" class="btn ghost" id="aj-lama">Kembalikan yang sebelumnya</button>` : ""}</section>`;
  }
  function ikat({ rpc, galat, toast, sibuk, segarkan }) {
    const $ = id => document.getElementById(id), b = $("aj-simpan"); if (!b) return;
    async function simpan(teman, pengajak) {
      try {
        let r = await rpc("kk_ajak_hadiah_simpan", { p_teman: teman, p_pengajak: pengajak, p_yakin: false });
        if (r.tanya) {
          if (!confirm(`Kasir belum mengenal "${r.tanya.join('" dan "')}".\n\nVoucher ini akan menggratiskan barang apa pun yang diketuk pertama di nota. Tetap simpan?`)) return;
          r = await rpc("kk_ajak_hadiah_simpan", { p_teman: teman, p_pengajak: pengajak, p_yakin: true });
        }
        d = r; toast("Hadiah Ajak Teman tersimpan.", "ok"); await segarkan();
      } catch (e) { toast(galat(e)); }
    }
    b.onclick = () => {
      const t = $("aj-teman").value.trim(), a = $("aj-pengajak").value.trim();
      const salah = t && t.length < 3 ? "aj-teman" : a.length < 3 ? "aj-pengajak" : "";
      if (salah) { $(salah).focus(); return toast("Nama hadiah 3 sampai 60 huruf."); }
      return sibuk(b, () => simpan(t, a));
    };
    const l = $("aj-lama"); if (l) l.onclick = () => sibuk(l, () => simpan(d.lama.teman, d.lama.pengajak));
  }
  // false = kolam/ajak-hadiah.sql belum dipasang: kartunya tidak tampil
  async function muat(rpc) { try { d = await rpc("kk_ajak_hadiah_baca"); return !!d; } catch (e) { if (window.KoiMfa && KoiMfa.sesiHabis(e)) throw e; return false; } }
  window.AjakAdmin = { muat, html, ikat };
})();
