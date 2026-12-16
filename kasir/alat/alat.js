// Operasional karavan (gelombang 1): tugas buka/tutup, suhu kulkas, daftar alat, lapor rusak.
// Kru: akun Kasir (kunci "kasir-auth"). Pemilik: login Admin Kolam Koi + kode 2 langkah (kunci "kolamkoi-admin-auth").
// Keamanan di server (RLS + fungsi op_*, kasir/operasional-gelombang-1.sql). Data server hanya lewat textContent.
// Tanpa sinyal: tugas & laporan disimpan di HP (IndexedDB), dikirim otomatis nanti; id dibuat HP jadi tidak dobel.
(() => {
  'use strict';
  const K = window.KASIR_CONFIG || {};
  const PEMILIK = document.body.dataset.halaman === 'pemilik';
  const WITA = 'Asia/Makassar';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, at = {}, ...anak) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(at)) {
      if (v == null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k === 'class') e.className = v;
      else if (k === 'value' || k === 'checked') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...anak.flat().filter((x) => x != null && x !== false).map((x) => (typeof x === 'object' ? x : String(x))));
    return e;
  };
  const ganti = (n, ...k) => n.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
  const tglJam = (t) => new Date(t).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: WITA });
  const hariIni = () => new Date().toLocaleDateString('sv-SE', { timeZone: WITA });
  const jamWita = () => Number(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: WITA }));
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  const angka = (v) => (v == null ? '' : String(v).replace('.', ','));
  const batasTeks = (t) => (t.batas_min != null || t.batas_max != null ? `batas ${angka(t.batas_min ?? '…')} sampai ${angka(t.batas_max ?? '…')} ${t.satuan}` : '');
  const luar = (t, v) => { const n = Number(String(v).replace(',', '.')); return v !== '' && Number.isFinite(n) && ((t.batas_min != null && n < t.batas_min) || (t.batas_max != null && n > t.batas_max)); };
  const kabar = (teks, jenis = '') => { const t = $('#kabar'); t.textContent = teks; t.className = `kabar ${jenis}`; t.hidden = !teks; clearTimeout(kabar.w); if (teks && jenis !== 'gagal') kabar.w = setTimeout(() => { t.hidden = true; }, 4500); };
  const isi = $('#isi');

  const sb = window.supabase.createClient(K.supabaseUrl, K.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: PEMILIK ? 'kolamkoi-admin-auth' : 'kasir-auth' } });
  const pesan = (e) => e?.message || String(e);
  const sinyal = (e) => !navigator.onLine || /fetch|network|Failed|timeout|abort/i.test(pesan(e));
  async function rpc(f, a = {}) { const { data, error } = await sb.rpc(f, a); if (error) throw error; return data; }

  // ---------- IndexedDB kecil: antrean kirim (tugas & lapor rusak) + draf ----------
  const idb = (() => {
    let p;
    const buka = () => (p ||= new Promise((ok, gagal) => { const r = indexedDB.open('op-alat', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('antre', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => gagal(r.error); }));
    const tx = async (s, m, fn) => { const d = await buka(); return new Promise((ok, gagal) => { const t = d.transaction(s, m); const r = fn(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = () => gagal(t.error); }); };
    return { get: (k) => tx('kv', 'readonly', (s) => s.get(k)), set: (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k)),
      antre: () => tx('antre', 'readonly', (s) => s.getAll()), simpan: (v) => tx('antre', 'readwrite', (s) => s.put(v)), buang: (id) => tx('antre', 'readwrite', (s) => s.delete(id)) };
  })();

  // ---------- foto: kamera, dikecilkan ke JPEG <= ~150 KB (hemat kuota penyimpanan gratis) ----------
  function ambilFoto() {
    return new Promise((ok, gagal) => {
      const i = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
      document.body.append(i);
      i.addEventListener('change', () => { const f = i.files?.[0]; i.remove(); f ? ok(f) : gagal(new Error('batal')); });
      i.addEventListener('cancel', () => { i.remove(); gagal(new Error('batal')); });
      i.click();
    });
  }
  async function kecilkan(file) {
    const im = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => new Promise((ok, gagal) => { const x = new Image(); x.onload = () => ok(x); x.onerror = () => gagal(new Error('Foto tidak bisa dibaca')); x.src = URL.createObjectURL(file); }));
    let s = Math.min(1, 1024 / Math.max(im.width, im.height)), hasil = null;
    for (let n = 0; n < 4; n++) {
      const c = el('canvas', { width: Math.round(im.width * s), height: Math.round(im.height * s) });
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      for (const q of [0.7, 0.55]) { hasil = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (hasil && hasil.size <= 150 * 1024) return hasil; }
      s *= 0.8;
    }
    return hasil;
  }

  // ---------- antrean: kirim berurutan; galat sinyal -> coba lagi nanti; ditolak server -> tampil + bisa dibuang ----------
  let mengirim = null;
  const sinkron = () => (mengirim ||= kirimSemua().finally(() => { mengirim = null; tampilAntre(); }));
  async function kirimSemua() {
    const { data: { session } } = await sb.auth.getSession(); if (!session) return;
    for (const x of await idb.antre()) {
      if (x.gagal) continue;
      try {
        if (x.jenis === 'tugas') await rpc('op_kru_kirim', { p: { baris: x.baris } });
        else {
          const path = `alat/${session.user.id}/${x.id}.jpg`;
          const { error } = await sb.storage.from('cek-barang').upload(path, x.foto, { contentType: 'image/jpeg', upsert: false });
          if (error && !/exist|duplicate/i.test(error.message)) throw error;
          await rpc('op_lapor_rusak', { p: { id: x.id, alat_id: x.alat_id, teks: x.teks, foto: path } });
        }
        await idb.buang(x.id);
        kabar(x.jenis === 'tugas' ? 'Tugas terkirim.' : `Laporan ${x.nama} terkirim ke pemilik.`, 'ok');
      } catch (e) { if (sinyal(e)) break; x.gagal = pesan(e); await idb.simpan(x); }
    }
  }
  addEventListener('online', () => sinkron());
  setInterval(() => { if (navigator.onLine) sinkron(); }, 30000);
  async function tampilAntre() {
    const t = $('#antre'); if (!t) return;
    const a = await idb.antre().catch(() => []), tunggu = a.filter((x) => !x.gagal).length;
    ganti(t, tunggu ? el('p', { class: 'antre-baris' }, el('span', { class: 'titik', 'aria-hidden': 'true' }), `${tunggu} kiriman tersimpan di HP, menunggu sinyal.`, el('button', { type: 'button', class: 'tombol kecil', on: { click: () => sinkron() } }, 'Kirim sekarang')) : null,
      a.filter((x) => x.gagal).map((x) => el('p', { class: 'antre-baris gagal' }, `Ditolak: ${x.gagal}`,
        el('button', { type: 'button', class: 'tombol kecil', on: { click: async () => { if (confirm('Buang kiriman ini dari HP?')) { await idb.buang(x.id); tampilAntre(); } } } }, 'Buang'))));
    t.hidden = !a.length;
  }

  function belumMasuk(teks, href, tombol) { ganti(isi, el('section', { class: 'kartu sempit' }, el('h1', {}, 'Belum masuk'), el('p', {}, teks), el('a', { class: 'tombol utama', href }, tombol))); }

  // =====================================================================
  // KRU
  // =====================================================================
  let data = null, momen = null;
  async function mulaiKru() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return belumMasuk('Masuk dulu di Kasir dengan akunmu, lalu buka lagi halaman ini.', '../', 'Buka Kasir');
    tampilAntre(); sinkron();
    addEventListener('hashchange', gambarKru);
    gambarKru();
  }
  async function gambarKru() {
    const h = location.hash.slice(1);
    const tab = ['buka', 'tutup', 'rusak'].includes(h) ? h : jamWita() < 15 ? 'buka' : 'tutup';
    const nav = el('nav', { class: 'tabbar', role: 'tablist' }, [['buka', 'Buka'], ['tutup', 'Tutup'], ['rusak', 'Lapor rusak']].map(([k, n]) =>
      el('a', { class: 'tab', role: 'tab', href: `#${k}`, 'aria-selected': String(k === tab) }, n)));
    ganti(isi, nav, el('p', { class: 'samar memuat' }, 'Memuat…'));
    try { data = await rpc('op_kru', { p_momen: tab === 'rusak' ? 'tutup' : tab }); await idb.set('data-' + tab, data); }
    catch (e) { data = await idb.get('data-' + tab).catch(() => null); if (!data) return ganti(isi, nav, el('p', { class: 'kabar gagal' }, sinyal(e) ? 'Sinyal lemah. Coba lagi sebentar.' : pesan(e))); }
    if (!data.aktif) return ganti(isi, nav, el('section', { class: 'kartu' }, el('p', {}, 'Fitur ini belum dinyalakan pemilik. Pakai checklist di Kasir seperti biasa.')));
    momen = tab;
    ganti(isi, nav, tab === 'rusak' ? await formRusak() : await formTugas());
  }

  async function formTugas() {
    const kunci = `draf-${hariIni()}-${momen}`, draf = (await idb.get(kunci).catch(() => null)) || {};
    const tunggu = new Set((await idb.antre().catch(() => [])).filter((x) => x.jenis === 'tugas').flatMap((x) => x.baris.map((b) => b.tugas_id)));
    const tugas = data.tugas.filter((t) => !tunggu.has(t.id));
    if (!tugas.length) return el('section', { class: 'kartu' }, el('h1', {}, momen === 'buka' ? 'Tugas buka' : 'Tugas tutup'), el('p', {}, 'Semua tugas sudah dikerjakan. Terima kasih!'));
    const simpanDraf = () => idb.set(kunci, draf).catch(() => {});
    const daftar = tugas.map((t) => {
      if (t.jenis === 'angka') {
        const peringatan = el('p', { class: 'kabar gagal', role: 'alert', hidden: !luar(t, draf[t.id] ?? '') }, 'Di luar batas. Pindahkan bahan ke icebox, lalu lapor pemilik di grup.');
        const inp = el('input', { inputmode: 'decimal', style: 'max-width:8rem', autocomplete: 'off', id: `t-${t.id}`, value: draf[t.id] ?? '', 'aria-describedby': `b-${t.id}`,
          on: { input: (e) => { e.target.value = e.target.value.replace(/[^0-9,.-]/g, '').slice(0, 6); draf[t.id] = e.target.value; peringatan.hidden = !luar(t, e.target.value); simpanDraf(); } } });
        return el('div', { class: 'kartu' }, el('label', { for: `t-${t.id}` }, t.judul), el('div', { style: 'display:flex;align-items:center;gap:.5rem' }, inp, el('span', {}, t.satuan)),
          el('p', { class: 'samar', id: `b-${t.id}` }, batasTeks(t)), peringatan);
      }
      return el('label', { class: 'centang kartu' }, el('input', { type: 'checkbox', checked: !!draf[t.id], on: { change: (e) => { draf[t.id] = e.target.checked; simpanDraf(); } } }),
        el('span', {}, t.judul, t.alat ? el('small', { class: 'samar' }, ` (${t.alat})`) : null));
    });
    const kirim = el('button', { type: 'button', class: 'tombol utama lebar', on: { click: async () => {
      const baris = tugas.filter((t) => (t.jenis === 'angka' ? String(draf[t.id] ?? '').trim() !== '' : draf[t.id])).map((t) => ({ id: uuid(), tugas_id: t.id, nilai: t.jenis === 'angka' ? draf[t.id] : null }));
      if (!baris.length) return kabar('Centang dulu tugas yang sudah dikerjakan.', 'gagal');
      kirim.disabled = true;
      await idb.simpan({ id: uuid(), jenis: 'tugas', baris }); await idb.set(kunci, {});
      kabar('Tersimpan. Dikirim otomatis saat ada sinyal.', 'ok'); await sinkron(); gambarKru();
    } } }, 'Simpan yang sudah dikerjakan');
    return el('section', {}, el('h1', {}, momen === 'buka' ? 'Tugas buka' : 'Tugas tutup'),
      el('p', { class: 'samar' }, 'Centang yang sudah dikerjakan. Yang belum boleh ditinggal, nanti muncul lagi.'), el('div', { class: 'daftar-atur' }, daftar), kirim);
  }

  async function formRusak() {
    const st = { alat: null, teks: '', foto: null };
    if (!data.alat.length) return el('section', { class: 'kartu' }, el('p', {}, 'Daftar alat masih kosong. Kabari pemilik lewat grup.'));
    const pratinjau = el('div', {});
    const teks = el('textarea', { id: 'r-teks', rows: 2, maxlength: 300, placeholder: 'Contoh: kulkas tidak dingin sejak pagi', on: { input: (e) => { st.teks = e.target.value; } } });
    const cepat = ['Mati / tidak nyala', 'Bocor', 'Bunyi aneh', 'Pecah / patah'].map((t) => el('button', { type: 'button', class: 'chip', on: { click: () => { teks.value = st.teks = t + (st.teks ? '. ' + st.teks : ''); teks.focus(); } } }, t));
    const pilihan = el('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Alat yang rusak' }, data.alat.map((a) => el('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': 'false',
      on: { click: (e) => { st.alat = a; pilihan.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-checked', String(c === e.currentTarget))); } } }, a.nama, a.tempat ? ` · ${a.tempat}` : '')));
    const foto = el('button', { type: 'button', class: 'tombol lebar', on: { click: async () => {
      try { st.foto = await kecilkan(await ambilFoto()); ganti(pratinjau, el('img', { class: 'pratinjau', alt: 'Foto kerusakan', src: URL.createObjectURL(st.foto) })); foto.textContent = 'Ganti foto'; }
      catch (e) { if (e.message !== 'batal') kabar(pesan(e), 'gagal'); }
    } } }, 'Foto kerusakan');
    const kirim = el('button', { type: 'button', class: 'tombol utama lebar', on: { click: async () => {
      if (!st.alat) return kabar('Pilih dulu alat yang rusak.', 'gagal');
      if (st.teks.trim().length < 3) return kabar('Tulis satu kalimat: apa yang rusak.', 'gagal');
      if (!st.foto) return kabar('Foto dulu kerusakannya.', 'gagal');
      kirim.disabled = true;
      await idb.simpan({ id: uuid(), jenis: 'rusak', alat_id: st.alat.id, nama: st.alat.nama, teks: st.teks.trim(), foto: st.foto });
      kabar('Laporan tersimpan. Dikirim otomatis saat ada sinyal.', 'ok'); await sinkron(); gambarKru();
    } } }, 'Kirim ke pemilik');
    return el('section', {}, el('h1', {}, 'Lapor alat rusak'), el('p', { class: 'samar' }, 'Untuk kejadian saja. Tidak wajib diisi tiap hari.'),
      el('h2', {}, '1. Alat apa?'), pilihan, el('h2', {}, '2. Kenapa?'), el('div', { class: 'chips' }, cepat), teks, el('h2', {}, '3. Foto'), foto, pratinjau, kirim);
  }

  // =====================================================================
  // PEMILIK
  // =====================================================================
  let tabP = 'tindak';
  async function mulaiPemilik() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return belumMasuk('Masuk di Admin Kolam Koi dan masukkan kode 2 langkah, lalu buka lagi halaman ini.', '../../kolam/admin/', 'Buka Admin Kolam Koi');
    gambarPemilik();
  }
  const simpan = async (fn, ok = 'Tersimpan') => { try { const { error } = await fn(); if (error) throw error; kabar(ok, 'ok'); gambarPemilik(); } catch (e) { kabar(pesan(e), 'gagal'); } };

  async function gambarPemilik() {
    const nav = el('nav', { class: 'tabbar', role: 'tablist' }, [['tindak', 'Perlu ditindak'], ['alat', 'Alat'], ['tugas', 'Tugas'], ['riwayat', 'Riwayat']].map(([k, n]) =>
      el('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(k === tabP), on: { click: () => { tabP = k; gambarPemilik(); } } }, n)));
    let r;
    try { r = await rpc('op_ringkas'); } catch (e) { return ganti(isi, el('p', { class: 'kabar gagal' }, /Khusus pemilik/.test(pesan(e)) ? 'Halaman ini khusus pemilik dengan kode 2 langkah.' : pesan(e))); }
    const sakelar = el('label', { class: 'centang kartu' }, el('input', { type: 'checkbox', checked: r.aktif, on: { change: (e) => simpan(() => sb.from('op_setelan').update({ aktif: e.target.checked }).eq('id', 1), e.target.checked ? 'Dinyalakan: kru melihat tugas & lapor rusak.' : 'Dimatikan.') } }),
      el('span', {}, el('b', {}, 'Nyalakan untuk kru'), el('small', { class: 'samar' }, ' Selama mati, kru tidak melihat apa pun dari fitur ini.')));
    const fotoUrl = await tandaFoto([...r.rusak, ...r.riwayat].map((x) => x.foto).filter(Boolean));
    const isiTab = { tindak: () => vTindak(r, fotoUrl), alat: vAlat, tugas: vTugas, riwayat: () => vRiwayat(r, fotoUrl) }[tabP];
    ganti(isi, sakelar, nav, await isiTab());
  }
  async function tandaFoto(paths) {
    if (!paths.length) return () => '';
    const u = [...new Set(paths)].slice(0, 40);
    const d = await Promise.all(u.map((p) => sb.storage.from('cek-barang').createSignedUrl(p, 3600).then((r) => r.data?.signedUrl || '', () => '')));
    const m = new Map(u.map((p, i) => [p, d[i]])); return (p) => m.get(p) || '';
  }
  const fotoKecil = (url, alt) => url ? el('a', { href: url, target: '_blank', rel: 'noopener', class: 'foto-btn' }, el('img', { src: url, alt, loading: 'lazy', width: 96, height: 96 })) : null;

  function vTindak(r, url) {
    const kosong = !r.rusak.length && !r.luar_batas.length && !r.terlewat.length;
    return el('section', {}, kosong ? el('p', { class: 'kartu' }, 'Tidak ada yang perlu ditindak. Semua aman.') : null,
      r.rusak.length ? el('h2', {}, `Alat rusak (${r.rusak.length})`) : null,
      r.rusak.map((x) => el('div', { class: 'kartu' }, el('p', {}, el('b', {}, x.alat), ` · ${x.teks}`), el('p', { class: 'samar' }, `${x.oleh}, ${tglJam(x.waktu)}`), fotoKecil(url(x.foto), `Foto ${x.alat}`),
        el('button', { type: 'button', class: 'tombol kecil', on: { click: () => { const t = prompt(`${x.alat} sudah baik lagi? Catatan perbaikan (boleh kosong):`, ''); if (t !== null) simpan(() => sb.rpc('op_alat_baik', { p_alat: x.alat_id, p_teks: t }), 'Ditandai baik.'); } } }, 'Sudah baik lagi'))),
      r.luar_batas.length ? el('h2', {}, 'Angka di luar batas (7 hari)') : null,
      r.luar_batas.map((x) => el('p', { class: 'kartu' }, el('b', {}, `${x.judul}: ${angka(x.nilai)} ${x.satuan}`), ` (batas ${angka(x.batas_min ?? '…')}–${angka(x.batas_max ?? '…')}) · ${x.oleh}, ${tglJam(x.waktu)}`)),
      r.terlewat.length ? el('h2', {}, 'Tugas terlewat') : null,
      r.terlewat.map((x) => el('p', { class: 'kartu' }, el('b', {}, x.judul), ` · ${x.momen}, tiap ${x.tiap_hari} hari · terakhir: ${x.terakhir || 'belum pernah'}`)));
  }

  async function vAlat() {
    const { data: alat, error } = await sb.from('op_alat').select('*').order('urut').order('nama'); if (error) throw error;
    const f = el('form', { class: 'kartu form-tambah', on: { submit: (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); for (const k of ['tgl_beli', 'garansi_sampai']) if (!v[k]) delete v[k]; simpan(() => sb.from('op_alat').insert(v), 'Alat ditambah.'); } } },
      el('h2', {}, 'Tambah alat'), ...[['nama', 'Nama alat', 'text', true], ['tempat', 'Tempat (misal: karavan, gudang)', 'text'], ['tgl_beli', 'Tanggal beli', 'date'], ['garansi_sampai', 'Garansi sampai', 'date'], ['kontak_servis', 'Tukang servis (nama + WA)', 'text']]
        .map(([n, l, t, w]) => el('label', {}, l, el('input', { name: n, type: t, required: w, maxlength: n === 'kontak_servis' ? 120 : 60 }))),
      el('button', { class: 'tombol utama' }, 'Tambah'));
    return el('section', {}, alat.filter((a) => !a.arsip).map((a) => el('div', { class: 'kartu' }, el('p', {}, el('b', {}, a.nama), a.tempat ? ` · ${a.tempat}` : ''),
      el('p', { class: 'samar' }, [a.tgl_beli && `beli ${a.tgl_beli}`, a.garansi_sampai && `garansi s/d ${a.garansi_sampai}`, a.kontak_servis && `servis: ${a.kontak_servis}`].filter(Boolean).join(' · ') || 'Belum ada keterangan'),
      el('button', { type: 'button', class: 'tombol kecil teks', on: { click: () => { if (confirm(`Arsipkan ${a.nama}? Riwayatnya tetap ada.`)) simpan(() => sb.from('op_alat').update({ arsip: true }).eq('id', a.id), 'Diarsipkan.'); } } }, 'Arsipkan'))), f);
  }

  async function vTugas() {
    const [{ data: tugas, error }, { data: alat }] = await Promise.all([sb.from('op_tugas').select('*').order('momen').order('urut'), sb.from('op_alat').select('id,nama').eq('arsip', false).order('nama')]);
    if (error) throw error;
    const tiap = (n) => (n === 1 ? 'tiap hari' : n === 7 ? 'tiap minggu' : `tiap ${n} hari`);
    const baris = (t) => el('label', { class: 'centang kartu' }, el('input', { type: 'checkbox', checked: t.aktif, on: { change: (e) => simpan(() => sb.from('op_tugas').update({ aktif: e.target.checked }).eq('id', t.id)) } }),
      el('span', {}, t.judul, el('small', { class: 'samar' }, ` · ${tiap(t.tiap_hari)}${t.jenis === 'angka' ? ' · ' + batasTeks(t) : ''}`)));
    const f = el('form', { class: 'kartu form-tambah', on: { submit: (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
      const n = (x) => (x === '' ? null : Number(String(x).replace(',', '.')));
      simpan(() => sb.from('op_tugas').insert({ judul: v.judul, momen: v.momen, tiap_hari: Number(v.tiap_hari), jenis: v.jenis, satuan: v.jenis === 'angka' ? v.satuan : '',
        batas_min: v.jenis === 'angka' ? n(v.batas_min) : null, batas_max: v.jenis === 'angka' ? n(v.batas_max) : null, alat_id: v.alat_id || null, urut: 50 }), 'Tugas ditambah.'); } } },
      el('h2', {}, 'Tambah tugas'), el('label', {}, 'Tugas', el('input', { name: 'judul', required: true, maxlength: 80, placeholder: 'Contoh: servis kompor' })),
      el('label', {}, 'Kapan', el('select', { name: 'momen' }, el('option', { value: 'buka' }, 'Saat buka'), el('option', { value: 'tutup' }, 'Saat tutup'))),
      el('label', {}, 'Berulang', el('select', { name: 'tiap_hari' }, [[1, 'Tiap hari'], [7, 'Tiap minggu'], [14, 'Tiap 2 minggu'], [30, 'Tiap bulan'], [90, 'Tiap 3 bulan']].map(([v, l]) => el('option', { value: v }, l)))),
      el('label', {}, 'Jenis', el('select', { name: 'jenis' }, el('option', { value: 'centang' }, 'Centang'), el('option', { value: 'angka' }, 'Angka (misal suhu)'))),
      el('label', {}, 'Satuan (untuk angka)', el('input', { name: 'satuan', maxlength: 10, placeholder: '°C' })),
      el('label', {}, 'Batas bawah', el('input', { name: 'batas_min', inputmode: 'decimal' })), el('label', {}, 'Batas atas', el('input', { name: 'batas_max', inputmode: 'decimal' })),
      el('label', {}, 'Alat (untuk servis, boleh kosong)', el('select', { name: 'alat_id' }, el('option', { value: '' }, '-'), (alat || []).map((a) => el('option', { value: a.id }, a.nama)))),
      el('button', { class: 'tombol utama' }, 'Tambah'));
    return el('section', {}, el('p', { class: 'samar' }, 'Hilangkan centang untuk mematikan tugas. Tugas tidak dihapus supaya riwayatnya tetap ada.'),
      el('h2', {}, 'Saat buka'), tugas.filter((t) => t.momen === 'buka').map(baris), el('h2', {}, 'Saat tutup'), tugas.filter((t) => t.momen === 'tutup').map(baris), f);
  }

  function vRiwayat(r, url) {
    if (!r.riwayat.length) return el('p', { class: 'kartu' }, 'Belum ada catatan 30 hari terakhir.');
    const teks = (x) => x.jenis === 'tugas' ? `${x.judul}${x.nilai != null ? `: ${angka(x.nilai)}` : ''}` : x.jenis === 'rusak' ? `RUSAK ${x.alat}: ${x.teks}` : `BAIK ${x.alat}${x.teks ? ': ' + x.teks : ''}`;
    return el('section', {}, r.riwayat.map((x) => el('div', { class: 'kartu' + (x.luar_batas || x.jenis === 'rusak' ? ' masalah' : '') }, el('p', {}, teks(x)), el('p', { class: 'samar' }, `${x.oleh}, ${tglJam(x.waktu)}`), fotoKecil(url(x.foto), 'Foto'))));
  }

  (PEMILIK ? mulaiPemilik() : mulaiKru()).catch((e) => kabar(pesan(e), 'gagal'));
})();
