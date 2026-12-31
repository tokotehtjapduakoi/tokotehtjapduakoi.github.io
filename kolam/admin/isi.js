/* Isi Website di Admin (khusus pemilik + 2 langkah): pengumuman, matikan satu game, riwayat.
   Server: isi/setup.sql (isi_draf, isi_draf_simpan, isi_terbitkan, isi_riwayat, isi_kembalikan) dan isi/game-tutup.sql (game_tutup_*).
   Pengumuman lewat draf lalu Terbitkan. Mematikan game langsung berlaku dan tidak ikut menerbitkan draf. */
(function (g) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const GAME = { "juragan-mahakam": "Juragan Mahakam", mahjong: "Mahjong Koi", mahjong4: "Mahjong 4 Pemain", ludo: "Ludo Karavan", catur: "Catur Kopitiam", dam: "Dam Koi", "ular-tangga": "Ular Tangga Lampion", congklak: "Congklak Koi", gaple: "Gaple", solitaire: "Solitaire Kopitiam",
    cangkulan: "Cangkulan", jendral: "Jendral", "warna-kedai": "Warna Kedai", penyusup: "Penyusup di Kedai", "perang-kapal": "Perang Kapal Mahakam", "petak-kolam": "Petak Kolam", "lima-lampion": "Lima Lampion", "empat-sejajar": "Empat Sejajar Teh", "balik-kartu": "Balik Kartu Koi", pasangan: "Pasangan Koi", sudoku: "Sudoku Teh" };
  const JENIS = [["gangguan", "Gangguan"], ["libur", "Libur"], ["kabar", "Kabar"]], TEMPAT = [["beranda", "Beranda"], ["menu", "Menu"], ["kolam", "Kolam Koi"]], CADANG = "koi-isi-draf";
  const BAWAAN = { nyala: false, judul: "", isi: "", jenis: "gangguan", tempat: ["beranda", "menu", "kolam"] };
  const NAMA = { nyala: "Pengumuman", judul: "Judul", isi: "Keterangan", jenis: "Jenis", mulai: "Mulai tampil", sampai: "Berhenti tampil", tempat: "Tempat" };
  let D = null, isi = {}, tutup = null, riwayat = null, buka = "", tunda = 0, kirim = Promise.resolve(), alat = null, tabrak = "", gagalSimpan = "";
  const wita = ms => new Date(ms + 8 * 36e5).toISOString();
  const tgl = t => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleString("id-ID", { timeZone: "Asia/Makassar", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
  // Batas tampil siap pakai: 0 = tengah malam ini, 1 = besok, dan seterusnya, memakai jam Samarinda.
  const sampaiHari = (n, kini = Date.now()) => wita(kini + n * 864e5).slice(0, 10) + "T23:59:00+08:00";
  const P = () => Object.assign({}, BAWAAN, isi.pengumuman), terbitP = () => Object.assign({}, BAWAAN, D && D.terbit && D.terbit.pengumuman);
  const lewat = p => !(Date.parse(p.sampai) > Date.now());
  function baca(k, v) {
    if (k === "nyala") return v ? "menyala" : "mati"; if (k === "sampai" || k === "mulai") return v ? tgl(v) : "belum diisi";
    if (k === "jenis") return (JENIS.find(x => x[0] === v) || ["", "bawaan"])[1]; if (k === "tempat") return (Array.isArray(v) ? v : []).map(x => (TEMPAT.find(y => y[0] === x) || ["", x])[1]).join(", ") || "belum dipilih";
    return v ? "\u201c" + v + "\u201d" : "kosong";
  }
  function beda(dari, jadi) { return Object.keys(NAMA).filter(k => JSON.stringify(dari[k] ?? "") !== JSON.stringify(jadi[k] ?? "")).map(k => ({ nama: NAMA[k], dari: baca(k, dari[k]), jadi: baca(k, jadi[k]) })); }
  // Toko buka (isi/toko-buka.sql). Bawaan sama dengan segera di config.js beranda. Pintunya muncul sesudah isiannya ada di database.
  const SEGERA = true, adaToko = () => !!(D && (D.kolom || []).some(k => k.bagian === "toko" && k.kolom === "segera"));
  const segera = x => { const t = x && x.toko; return t && typeof t.segera === "boolean" ? t.segera : SEGERA; }, namaToko = v => v ? "\u201cSegera buka\u201d" : "sudah buka";
  // Tombol Google di layar kerja (isi/google-kerja.sql). Belum pernah diterbitkan = menyala, sama dengan kolam/masuk-google.js.
  const adaGoogle = () => !!(D && (D.kolom || []).some(k => k.bagian === "masuk" && k.kolom === "google")), google = x => !(x && x.masuk && x.masuk.google === false), namaGoogle = v => v === false ? "mati" : "menyala";
  const bedaSemua = () => [...(google(D && D.terbit) !== google(isi) ? [{ nama: "Tombol Google", dari: namaGoogle(google(D && D.terbit)), jadi: namaGoogle(google(isi)) }] : []), ...beda(terbitP(), P()), ...(segera(D && D.terbit) !== segera(isi) ? [{ nama: "Halaman depan", dari: namaToko(segera(D && D.terbit)), jadi: namaToko(segera(isi)) }] : [])];
  function kurang(p) { if (!p.nyala) return ""; if (!String(p.judul).trim()) return "Tulis judulnya dulu."; if (!p.tempat.length) return "Pilih tempat tampilnya."; if (lewat(p)) return "Pilih sampai kapan pengumumannya tampil."; return ""; }

  // Lampion yang sama dengan "Semua sakelar": merah = terbuka, garis kelabu = ditutup.
  const lampion = ya => `<span class="isw-lampion${ya ? " nyala" : ""}" aria-hidden="true">${g.SakelarAdmin ? g.SakelarAdmin.LAMPION : ""}</span>`;
  const kembali = '<button type="button" class="isw-balik" data-isw="">Isi Website</button>';
  const pilih = (nama, daftar, ya) => `<div class="isw-pil" role="group" aria-label="${nama}">${daftar.map(([k, t]) => `<button type="button" data-${nama}="${k}" aria-pressed="${ya(k)}">${t}</button>`).join("")}</div>`;
  const pita = p => `<aside class="isi-pita isi-${esc(p.jenis)}"><img src="../../assets/adegan/kucing-duduk.svg" alt="" width="52" height="52"><div><b>${esc(p.judul || "Judul pengumuman")}</b>${p.isi ? `<p>${esc(p.isi)}</p>` : ""}</div></aside>`;
  function vDepan() {
    const n = beda(terbitP(), P()).length, nT = bedaSemua().length, p = terbitP(), jalan = p.nyala && !lewat(p) && p.judul, t = tutup || [];
    const pintu = (k, gbr, judul, ket, awas) => `<button type="button" class="isw-pintu${awas ? " awas" : ""}" id="isw-ke-${k}" data-isw="${k}"><img src="../../assets/adegan/${gbr}.svg" alt="" width="160" height="96"><span><b>${judul}</b><i>${ket}</i></span></button>`;
    return `<section class="card isw"><div class="isw-kepala"><h2>Isi Website</h2><p>${nT ? "Ada perubahan yang belum terbit." : "Semua sudah terbit."}</p></div>
      <div class="isw-daftar">${D ? pintu("pengumuman", "kucing-duduk", "Pengumuman", jalan ? `Tampil sampai ${esc(tgl(p.sampai))}` : n ? "Belum diterbitkan" : "Tidak ada yang tampil", jalan) : ""}
      ${adaToko() ? pintu("toko", "karavan", "Toko buka", segera(D.terbit) ? "Tertulis \u201cSegera buka\u201d" : "Tertulis jam buka") : ""}${adaGoogle() ? pintu("google", "masuk-tunggu", "Tombol Google", google(D.terbit) ? "Menyala di layar kerja" : "Mati di layar kerja") : ""}${tutup ? pintu("game", "nyasar", "Matikan game", t.length ? `${t.length} game sedang ditutup` : "Semua game terbuka", t.length) : ""}${pintu("riwayat", "kucing-jam", "Riwayat", "Lihat atau batalkan perubahan")}</div></section>`;
  }
  function vPengumuman() {
    const p = P(), n = bedaSemua().length, s = [["0", "Malam ini"], ["1", "Besok malam"], ["3", "3 hari"], ["7", "Seminggu"]];
    return `<section class="card isw">${kembali}<h2>Pengumuman</h2><div class="isw-layar"><div id="isw-pita"${p.nyala ? "" : ' class="redup"'}>${pita(p)}</div><img src="../../assets/adegan/karavan.svg" alt="" width="390" height="230"></div>
      <button type="button" class="isw-sakelar" id="isw-nyala" role="switch" aria-checked="${p.nyala}"><span>Tampilkan pengumuman</span><i aria-hidden="true"></i></button>
      <h3>Jenis</h3>${pilih("jenis", JENIS, k => p.jenis === k)}
      <label for="isw-judul">Judul<input id="isw-judul" class="txt" maxlength="40" value="${esc(p.judul)}" placeholder="Hari ini kami tutup" autocomplete="off"></label>
      <label for="isw-isi">Keterangan (boleh kosong)<textarea id="isw-isi" class="txt" maxlength="160" rows="2" placeholder="Besok buka lagi jam 16.00.">${esc(p.isi)}</textarea></label><p class="isw-kecil" id="isw-hitung"></p>
      <h3>Berhenti tampil</h3>${pilih("sampai", s, k => p.sampai === sampaiHari(+k))}<p class="isw-kecil" id="isw-sampai">${p.sampai ? (lewat(p) ? "Tanggalnya sudah lewat: " : "Hilang sendiri ") + esc(tgl(p.sampai)) : "Belum dipilih"}</p>
      <h3>Tampil di</h3>${pilih("tempat", TEMPAT, k => p.tempat.includes(k))}
      <p class="isw-kecil">Pesan online tidak ikut tertutup. Menutupnya lewat Kasir.</p>
      <p class="isw-galat" id="isw-galat" role="alert">${esc(tabrak || gagalSimpan)}</p>${tabrak ? '<button type="button" class="btn ghost" id="isw-ulang">Muat ulang isian terbaru</button>' : ""}
      <button type="button" class="btn gold isw-terbit" id="isw-terbit"${n && !tabrak ? "" : " disabled"}>${n ? "Terbitkan" : "Sudah terbit"}</button></section>`;
  }
  function vToko() {
    const s = segera(isi), n = bedaSemua().length;
    return `<section class="card isw">${kembali}<h2>Toko buka</h2><div class="isw-layar"><p class="isw-toko">${s ? "Segera buka" : "Buka 16.00\u201324.00"}</p><img src="../../assets/adegan/karavan.svg" alt="" width="390" height="230"></div>
      <button type="button" class="isw-sakelar" id="isw-toko" role="switch" aria-checked="${!s}"><span>Toko sudah resmi buka</span><i aria-hidden="true"></i></button>
      <p>${s ? "Halaman depan menulis \u201cSegera buka\u201d, tanpa jam." : "Halaman depan menulis jam buka dan \u201cSedang buka\u201d."}</p><p class="isw-kecil">Kasir dan pesan online tidak ikut berubah.</p>
      <p class="isw-galat" id="isw-galat" role="alert">${esc(tabrak || gagalSimpan)}</p>${tabrak ? '<button type="button" class="btn ghost" id="isw-ulang">Muat ulang isian terbaru</button>' : ""}
      <button type="button" class="btn gold isw-terbit" id="isw-terbit"${n && !tabrak ? "" : " disabled"}>${n ? "Terbitkan" : "Sudah terbit"}</button></section>`;
  }
  function vGoogle() {
    const s = google(isi), n = bedaSemua().length;
    return `<section class="card isw">${kembali}<h2>Tombol Google</h2><div class="isw-layar isw-google" aria-hidden="true"><img src="../../assets/adegan/masuk-tunggu.svg" alt="" width="390" height="220">${g.MasukGoogle && s ? g.MasukGoogle.tombol("isw-contoh", "Lanjutkan dengan Google").replace("<button", '<button tabindex="-1"') : "<p>Email dan kata sandi</p>"}</div>
      <button type="button" class="isw-sakelar" id="isw-google" role="switch" aria-checked="${s}"><span>Masuk dengan Google</span><i aria-hidden="true"></i></button>
      <p>${s ? "Tampil di Kasir, iPad booth, meja cetak, dan Booth." : "Kasir dan booth hanya memakai email dan kata sandi."}</p><p class="isw-kecil">${s ? "Admin dan Kolam tidak ikut berubah." : "Karyawan yang mendaftar lewat Google belum punya kata sandi. Bantu dulu sebelum mematikan."}</p>
      <p class="isw-galat" id="isw-galat" role="alert">${esc(tabrak || gagalSimpan)}</p>${tabrak ? '<button type="button" class="btn ghost" id="isw-ulang">Muat ulang isian terbaru</button>' : ""}
      <button type="button" class="btn gold isw-terbit" id="isw-terbit"${n && !tabrak ? "" : " disabled"}>${n ? "Terbitkan" : "Sudah terbit"}</button></section>`;
  }
  // diGame: dibuka dari tab Game, jadi tanpa tombol kembali ke Isi Website
  function vGame(diGame) {
    const peta = Object.fromEntries((tutup || []).map(x => [x.id, x]));
    return `<section class="card isw">${diGame ? "" : kembali}<h2>Matikan game</h2><div class="isw-tali"><p><b>${Object.keys(GAME).length - (tutup || []).length}</b> dari ${Object.keys(GAME).length} game terbuka</p><div>${Object.keys(GAME).map(k => lampion(!peta[k])).join("")}</div></div><p>Satu game rusak? Matikan yang itu saja.</p>
      <ul class="isw-game">${Object.keys(GAME).sort((a, b) => !!peta[b] - !!peta[a]).map(k => `<li class="${peta[k] ? "mati" : ""}"><img src="../../assets/game/${k}.webp?v=1" alt="" width="80" height="48"><div><b>${GAME[k]}</b>${peta[k] ? `<span>${esc(peta[k].pesan || "Ditutup")}</span>` : ""}</div>
        <button type="button" role="switch" aria-checked="${!peta[k]}" aria-label="${GAME[k]} terbuka" data-game="${k}"><i aria-hidden="true"></i></button></li>`).join("")}</ul></section>`;
  }
  const nilaiGame = x => x && x.tutup ? "ditutup" : "terbuka";
  function barisRiwayat(r) {
    const toko = (k, v) => k === "toko.segera" ? namaToko(v ?? SEGERA) : k === "masuk.google" ? namaGoogle(v) : String(v ?? "bawaan");
    const u = (r.perubahan || []).map(x => { const m = /^pengumuman\.(\w+)$/.exec(x.kunci || ""); return r.game ? { nama: GAME[x.kunci] || x.nama, dari: nilaiGame(x.sebelum), jadi: nilaiGame(x.sesudah), kini: nilaiGame(x.sekarang), balik: nilaiGame(x.sebelum) } : { nama: x.nama, dari: m ? baca(m[1], x.sebelum) : toko(x.kunci, x.sebelum), jadi: m ? baca(m[1], x.sesudah) : toko(x.kunci, x.sesudah), kini: m ? baca(m[1], x.sekarang) : toko(x.kunci, x.sekarang), balik: m ? baca(m[1], x.sebelum) : toko(x.kunci, x.sebelum) }; });
    return { r, u };
  }
  // Hanya yang masih berbeda dari sebelum perubahan itu: "sekarang X, jadi Y".
  const sisa = r => barisRiwayat(r).u.filter(x => x.kini !== x.balik);
  function vRiwayat() {
    const L = riwayat || [];
    return `<section class="card isw">${kembali}<h2>Riwayat</h2>${L.length ? `<ol class="isw-riwayat">${L.map((r, i) => `<li>${r.game ? lampion(barisRiwayat(r).u[0].jadi === "terbuka") : '<img src="../../assets/adegan/kucing-duduk.svg" alt="" width="34" height="34">'}<div><ul>${barisRiwayat(r).u.map(x => `<li>${esc(x.nama)}: ${esc(x.dari)} <span aria-label="menjadi">→</span> <b>${esc(x.jadi)}</b></li>`).join("")}</ul><p class="isw-kecil">${esc(tgl(r.pada))}, ${esc(r.oleh || "Pemilik")}${r.dikembalikan_dari ? " mengembalikan" : ""}</p>
      ${sisa(r).length ? `<button type="button" class="btn sm ghost" data-kembalikan="${i}">Kembalikan</button>` : '<span class="isw-kecil">Isinya sudah kembali</span>'}</div></li>`).join("")}</ol>` : '<div class="isw-kosong"><img src="../../assets/adegan/kucing-jam.svg" alt="" width="200" height="120"><p>Belum ada perubahan.</p></div>'}</section>`;
  }
  function html(diGame) { if (diGame) return tutup ? vGame(true) : `<section class="card"><h2>Matikan game</h2><p>Daftarnya belum bisa dibuka. Coba lagi sebentar.</p></section>`; return D || tutup ? (buka === "pengumuman" && D ? vPengumuman() : buka === "toko" && adaToko() ? vToko() : buka === "google" && adaGoogle() ? vGoogle() : buka === "game" && tutup ? vGame() : buka === "riwayat" ? vRiwayat() : vDepan()) : `<section class="card"><h2>Isi Website</h2><p>Belum dipasang di database.</p></section>`; }

  async function muat(rpc) {
    const coba = async fn => { try { return await rpc(fn, fn === "isi_draf" ? { p_situs: "koi" } : {}); } catch (e) { if (g.KoiMfa && g.KoiMfa.sesiHabis(e)) throw e; return null; } };
    const [d, t] = await Promise.all([D ? D : coba("isi_draf"), coba("game_tutup_baca")]);
    if (!D && d) { D = d; isi = JSON.parse(JSON.stringify(d.isi || {})); tabrak = gagalSimpan = ""; // ketikan yang belum sampai ke server (sinyal putus) dipakai lagi bila belum ada perubahan dari HP lain
      try { const c = JSON.parse(localStorage.getItem(CADANG)); if (c && c.no === d.no && c.isi && typeof c.isi === "object") isi = c.isi; } catch (e) {} }
    tutup = Array.isArray(t) ? t : null;
  }
  // Simpanan berurutan: nomor draf dari jawaban sebelumnya dipakai kiriman berikutnya.
  function simpan() {
    clearTimeout(tunda); return kirim = kirim.then(async () => {
      const kini = JSON.stringify(isi); if (tabrak || kini === JSON.stringify(D.isi || {})) return;
      try { const h = await alat.rpc("isi_draf_simpan", { p_situs: "koi", p_isi: JSON.parse(kini), p_dari: D.no }); D.no = h.no; D.isi = JSON.parse(kini); gagalSimpan = ""; if (JSON.stringify(isi) === kini) try { localStorage.removeItem(CADANG); } catch (e) {} else cadangkan(); }
      catch (e) { if (e && (e.code === "PT409" || e.status === 409)) tabrak = "Baru saja diubah di HP lain. Isianmu masih ada di layar ini."; else gagalSimpan = alat.galat(e); }
      tulisGalat();
    });
  }
  function cadangkan() { try { localStorage.setItem(CADANG, JSON.stringify({ no: D.no, isi })); } catch (e) {} }
  function tulisGalat() { const el = document.getElementById("isw-galat"); if (el) el.textContent = tabrak || gagalSimpan; }
  function ubah(k, v) { isi.pengumuman = Object.assign({}, P(), { [k]: v }); if (!isi.pengumuman.mulai) delete isi.pengumuman.mulai; if (!isi.pengumuman.sampai) delete isi.pengumuman.sampai; cadangkan(); clearTimeout(tunda); tunda = setTimeout(simpan, 900); }
  function tanya(judul, isiHtml, ya) {
    return new Promise(jawab => { const d = document.createElement("dialog"); d.className = "isw-dialog"; d.setAttribute("aria-labelledby", "isw-dj"); let hasil = null;
      d.innerHTML = `<form method="dialog"><h2 id="isw-dj">${esc(judul)}</h2>${isiHtml}<div class="isw-dua"><button type="button" class="btn ghost" data-batal>Batal</button><button type="submit" class="btn gold">${esc(ya)}</button></div></form>`;
      d.querySelector("form").onsubmit = e => { e.preventDefault(); const i = d.querySelector("input"); hasil = i ? i.value.trim() : true; d.close(); }; d.querySelector("[data-batal]").onclick = () => d.close();
      d.onclose = () => { d.remove(); jawab(hasil); }; document.body.appendChild(d); d.showModal(); });
  }
  const daftarBeda = L => `<ul class="isw-beda">${L.map(x => `<li><b>${esc(x.nama)}</b><span>${esc(x.dari)} <span aria-label="menjadi">→</span> <strong>${esc(x.jadi)}</strong></span></li>`).join("")}</ul>`;

  // Dari mati ke menyala: yang lama tidak sedang dilihat siapa pun, jadi cukup tulis yang akan tampil.
  function ringkasTerbit() { const p = P(), t = bedaSemua().filter(x => x.nama === "Halaman depan" || x.nama === "Tombol Google"); return (t.length ? daftarBeda(t) : "") + (!beda(terbitP(), p).length ? "" : p.nyala && !terbitP().nyala ? pita(p) + `<p><b>Sekarang mati, jadi menyala</b> di ${esc(baca("tempat", p.tempat))}.</p><p>${p.mulai ? "Mulai " + esc(tgl(p.mulai)) + ". " : ""}Hilang sendiri ${esc(tgl(p.sampai))}.</p>` : daftarBeda(beda(terbitP(), p))); }

  function ikat(akar, o) {
    alat = o; const gambarUlang = o.gambar, q = s => akar.querySelector(s), semua = (s, f) => akar.querySelectorAll(s).forEach(b => b.onclick = () => f(b));
    // Sakelar dan pilihan pengumuman digambar ulang di tempat, tanpa menunggu internet: kolom yang baru diketuk tidak ikut hilang.
    const setempat = () => { const a = document.activeElement, k = a && ["id", "data-jenis", "data-sampai", "data-tempat"].find(n => a.hasAttribute(n)), s = k && `[${k}="${a.getAttribute(k)}"]`;
      q("section.isw").outerHTML = html(); ikat(akar, o); const b = s && q(s); if (b) b.focus({ preventScroll: true }); };
    const kerja = async f => { try { await f(); } catch (e) { o.toast(o.galat(e)); } };
    semua("[data-isw]", b => kerja(async () => { if (b.dataset.isw === "riwayat") { const ambil = (fn, a) => o.rpc(fn, a).catch(() => []); const [x, y] = await Promise.all([D ? ambil("isi_riwayat", { p_situs: "koi" }) : [], tutup ? ambil("game_tutup_riwayat") : []]);
      riwayat = [...x, ...y.map(r => ({ ...r, game: true }))].sort((a, c) => Date.parse(c.pada) - Date.parse(a.pada)); } if (buka === "pengumuman" || buka === "toko" || buka === "google") simpan(); buka = b.dataset.isw; await gambarUlang(); scrollTo(0, 0); }));
    const segar = () => { const p = P(), w = q("#isw-pita"), n = bedaSemua().length, t = q("#isw-terbit"); if (!w) return; w.innerHTML = pita(p); w.className = p.nyala ? "" : "redup"; q("#isw-hitung").textContent = p.isi.length > 110 ? `Sisa ${160 - p.isi.length} huruf` : ""; t.disabled = !n || !!tabrak; t.textContent = n ? "Terbitkan" : "Sudah terbit"; };
    if (q("#isw-judul")) { q("#isw-judul").oninput = e => { ubah("judul", e.target.value); segar(); }; q("#isw-isi").oninput = e => { ubah("isi", e.target.value.replace(/\s*\n\s*/g, " ")); segar(); }; segar(); }
    const toko = q("#isw-toko"); if (toko) toko.onclick = () => { isi.toko = { segera: !segera(isi) }; cadangkan(); clearTimeout(tunda); tunda = setTimeout(simpan, 900); setempat(); };
    const goo = q("#isw-google"); if (goo) goo.onclick = () => { isi.masuk = { google: !google(isi) }; cadangkan(); clearTimeout(tunda); tunda = setTimeout(simpan, 900); setempat(); };
    const nyala = q("#isw-nyala"); if (nyala) nyala.onclick = () => { const v = !P().nyala; if (v && lewat(P())) ubah("sampai", sampaiHari(3)); ubah("nyala", v); setempat(); };
    semua("[data-jenis]", b => { ubah("jenis", b.dataset.jenis); setempat(); }); semua("[data-sampai]", b => { ubah("sampai", sampaiHari(+b.dataset.sampai)); setempat(); });
    semua("[data-tempat]", b => { const k = b.dataset.tempat, L = P().tempat; ubah("tempat", TEMPAT.map(x => x[0]).filter(x => x === k ? !L.includes(k) : L.includes(x))); setempat(); });
    const ulang = q("#isw-ulang"); if (ulang) ulang.onclick = () => kerja(async () => { D = null; try { localStorage.removeItem(CADANG); } catch (e) {} await gambarUlang(); });
    const terbit = q("#isw-terbit"); if (terbit) terbit.onclick = () => kerja(async () => {
      const k = kurang(P()); if (k) { gagalSimpan = k; tulisGalat(); return; }
      if (!await tanya("Terbitkan sekarang?", ringkasTerbit(), "Terbitkan")) return;
      terbit.disabled = true; await simpan(); if (tabrak || gagalSimpan) return gambarUlang();
      try { await o.rpc("isi_terbitkan", { p_situs: "koi", p_draf: D.no }); } catch (e) { if (e && (e.code === "PT409" || e.status === 409)) tabrak = "Baru saja diubah di HP lain. Isianmu masih ada di layar ini."; else gagalSimpan = o.galat(e); return gambarUlang(); }
      D.terbit = JSON.parse(JSON.stringify(isi)); o.toast(buka === "google" ? "Sudah berlaku di layar kerja." : P().nyala || buka === "toko" ? "Sudah tampil di website." : "Pengumuman sudah dimatikan."); await gambarUlang(); });
    semua("[data-game]", b => kerja(async () => { const k = b.dataset.game, mati = b.getAttribute("aria-checked") === "true";
      const pesan = mati ? await tanya(`Matikan ${GAME[k]}?`, '<img src="../../assets/adegan/nyasar.svg" alt="" width="234" height="132"><p>Pemain langsung melihat layar istirahat. Permainan yang tersimpan tidak hilang.</p><label for="isw-pesan">Pesan untuk pemain (boleh kosong)<input id="isw-pesan" class="txt" maxlength="80" autocomplete="off" placeholder="Besok main lagi, ya."></label>', "Matikan") : "";
      if (pesan === null) return; b.disabled = true; try { await o.rpc("game_tutup_atur", { p_game: k, p_tutup: mati, p_pesan: pesan }); o.toast(`${GAME[k]} ${mati ? "dimatikan" : "terbuka lagi"}.`); } finally { await gambarUlang(); } }));
    semua("[data-kembalikan]", b => kerja(async () => { const r = riwayat[+b.dataset.kembalikan];
      if (!await tanya("Kembalikan perubahan ini?", daftarBeda(sisa(r).map(y => ({ nama: y.nama, dari: "Sekarang " + y.kini, jadi: "jadi " + y.balik }))) + "<p>Langsung berlaku di website.</p>", "Kembalikan")) return;
      if (r.game) { const u = r.perubahan[0], s = u.sebelum || {}; await o.rpc("game_tutup_atur", { p_game: u.kunci, p_tutup: !!s.tutup, p_pesan: s.pesan || "" }); } else { await o.rpc("isi_kembalikan", { p_situs: "koi", p_id: r.id }); D = null; }
      o.toast("Sudah dikembalikan."); buka = ""; await gambarUlang(); }));
  }
  g.IsiAdmin = { muat, html, ikat, keDepan() { buka = ""; }, _uji: { beda, kurang, sampaiHari, GAME } };
  if (typeof module === "object" && module.exports) module.exports = g.IsiAdmin;
})(typeof window === "object" ? window : globalThis);
