/* Juragan Mahakam: aturan murni (tanpa DOM), dipakai halaman dan uji Node (_uji/test_juragan-mahakam_inti.mjs).
   RANCANGAN. 24 perhentian menyusuri sungai, 4 kawasan x (3 tempat usaha, 2 dermaga, 1 Kabar Sungai). 2 sampai 4 juragan, tiap juragan
   berangkat dari kawasan berbeda dan yang jalan duluan diacak. Satu putaran = tiap juragan jalan PER kali; main 6 atau 10 putaran.
   Giliran: lempar dua dadu -> ARUS: pakai dadu satu, dadu dua, atau jumlahnya -> singgah:
   - tempat usaha kosong: boleh buka lapak (gerobak); lapak sendiri: naik jadi kedai, lalu kedai besar; lapak orang: bayar jajan,
     dan kalau masih gerobak boleh diambil alih (uangnya untuk pemilik lama), jadi menaikkan lapak = mengamankannya.
     Tiga lapak satu kawasan milik satu juragan = kawasan ramai, jajannya naik (RAMAI).
   - dermaga: beli MUATAN hasil kawasan itu (maks 3 di perahu), jual muatan. Tiap kawasan sedang mencari satu barang dengan harga tinggi.
   - Kabar Sungai: satu kejadian.
   Akhir putaran = Hari Pasar: semua dapat upah, utang dicicil, barang yang dicari dan harganya berganti.
   Keping kurang: gadai lapak, atau utang sekali ke Kas Kampung; kalau dua-duanya habis bayar seadanya. Tidak ada yang tersingkir.
   Akhir: keping + nilai lapak + muatan - utang; terbanyak menang.
   LANGKAH = satu angka kecil (L di bawah). Keadaan membawa benih acaknya sendiri, dan tiap langkah (termasuk angka dadu) ikut mengaduknya,
   jadi benih + daftar langkah = permainan yang sama persis. Tidak ada informasi rahasia. */
(function (root) {
  "use strict";
  const CONFIG = { hadiah: false,   // MATI: keping dan skor tidak bisa ditukar apa pun
    modal: 240, upah: 40, palka: 3, beli: 20, biasa: 15, cariMin: 30, cariMaks: 42, borong: 10, setoran: 12, ambil: 1.5,
    ramai: 2, nilaiLapak: .8, gadai: .5, tebus: .6, utang: 60, utangBalik: 70, cicil: 20 };
  const PER = { 2: 6, 3: 5, 4: 4 }, PUTARAN = [6, 10], N = 24;
  // hasil = nomor muatan yang dijual dermaganya
  const KAWASAN = [{ nama: "Hulu", hasil: 0 }, { nama: "Kota", hasil: 1 }, { nama: "Pasar", hasil: 2 }, { nama: "Muara", hasil: 3 }];
  const MUATAN = ["teh", "kain", "gula", "ikan"], TINGKAT = ["", "gerobak", "kedai", "kedai besar"];
  const NAMA = ["Dermaga Hulu", "Kebun Teh", "", "Danau Semayang", "Dermaga Tenggarong", "Pulau Kumala",
    "Dermaga Kota", "Jembatan Mahakam", "", "Tepian Mahakam", "Dermaga Seberang", "Kampung Tenun",
    "Dermaga Pasar", "Pasar Pagi", "", "Pasar Malam", "Dermaga Palaran", "Kampung Ketupat",
    "Dermaga Anggana", "Kampung Nelayan", "", "Hutan Bakau", "Dermaga Muara", "Delta Mahakam"];
  const TEMPAT = NAMA.map((nama, i) => ({ nama: nama || "Kabar Sungai", kawasan: Math.floor(i / 6), jenis: !nama ? "kabar" : i % 6 === 0 || i % 6 === 4 ? "dermaga" : "usaha" }));
  const DASAR = [60, 90, 80, 70], BIAYA = [0, 1, .7, .9], JAJAN = [0, .6, 1.2, 2];
  const L = { DADU_A: 41, DADU_B: 42, JUMLAH: 43, LEWAT: 50, BUKA: 51, NAIK: 52, TEBUS: 53, AMBIL: 54, GADAI: 60, UTANG: 84, BELI: 90, JUAL: 94 }; // GADAI + perhentian, BELI + 1..3, JUAL + 0..3
  const lima = (x) => Math.round(x / 5) * 5;

  const KABAR = [
    { judul: "Kabut pagi", teks: "Giliranmu berikutnya hanya boleh memakai dadu yang kecil." },
    { judul: "Pesta Erau", teks: "Tamu memenuhi Hulu. Jajan di sana dua kali lipat sampai putaran ini selesai.", efek: "ramai-tamu", kawasan: 0 },
    { judul: "Malam lampion", teks: "Kota terang benderang. Jajan di sana dua kali lipat sampai putaran ini selesai.", efek: "ramai-tamu", kawasan: 1 },
    { judul: "Bazar akhir pekan", teks: "Pasar penuh pembeli. Jajan di sana dua kali lipat sampai putaran ini selesai.", efek: "ramai-tamu", kawasan: 2 },
    { judul: "Banjir rob", teks: "Muara tergenang. Lapak di sana libur sampai putaran ini selesai, mampir gratis.", efek: "tutup", kawasan: 3 },
    { judul: "Kapal wisata datang", teks: "Tamunya jajan di semua lapak yang buka. Tiap lapakmu dapat 12 keping." },
    { judul: "Arus deras", teks: "Perahumu hanyut tiga perhentian ke depan." },
    { judul: "Angin baik", teks: "Layar terkembang sampai dermaga berikutnya." },
    { judul: "Perahu bocor", teks: "Tambal dulu. Bayar 20 keping ke Kas Kampung." },
    { judul: "Panen teh", teks: "Kebun teh panen besar. Kamu dapat satu teh. Kalau perahu penuh, dapat 20 keping." },
    { judul: "Jaring penuh", teks: "Nelayan berbagi tangkapan. Kamu dapat satu ikan. Kalau perahu penuh, dapat 20 keping." },
    { judul: "Arisan kampung", teks: "Namamu keluar. Tiap juragan memberimu 10 keping." },
    { judul: "Giliranmu mentraktir", teks: "Beri tiap juragan 8 keping untuk minum teh." },
    { judul: "Pedagang kota datang", teks: "Semua barang yang dicari naik 10 keping sampai putaran ini selesai.", efek: "borong", kawasan: -1 },
    { judul: "Pesut muncul", teks: "Orang ramai menonton dan jajan di perahumu. Kamu dapat 25 keping." },
    { judul: "Tukang kayu mampir", teks: "Satu lapakmu yang paling kecil naik tingkat gratis. Belum punya? Kamu dapat 20 keping." },
    { judul: "Lomba perahu", teks: "Kamu juara dayung! Hadiahnya tiga kali jumlah dadumu." },
  ];

  /* ---------- acak ---------- */
  function aduk(a, l) { let x = Math.imul((a ^ (l + 0x9E37)) >>> 0, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); return (x ^ (x >>> 16)) >>> 0; }
  function acakan(s) { s.acak = (s.acak + 0x6D2B79F5) >>> 0; return aduk(s.acak, 1) / 4294967296; }
  const kurang = (s, n) => Math.floor(acakan(s) * n);
  function kocok(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = kurang(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // langkah lempar 1..36 yang keluar dari benih keadaan ini (main di satu HP; ruang daring memakai dadu wasit)
  function lemparan(s) { return 1 + Math.floor(aduk(s.acak, 77) / 4294967296 * 36); }
  function gantiCari(s) {
    const lama = s.cari.map((x) => x.barang).join(); let b;
    do b = kocok(s, [0, 1, 2, 3]); while (b.some((x, k) => x === KAWASAN[k].hasil) || b.join() === lama);
    s.cari = b.map((x) => ({ barang: x, harga: CONFIG.cariMin + kurang(s, (CONFIG.cariMaks - CONFIG.cariMin) / 2 + 1) * 2 }));
  }

  function mulai(benih, n, maks) {
    if (!PER[n] || !PUTARAN.includes(maks) || !Number.isInteger(benih) || benih < 0 || benih > 4294967295) throw new Error("Permainan tidak dikenal");
    const s = { benih, acak: aduk(benih, n * 100 + maks), n, maks, per: PER[n], putaran: 1, urut: 0, awal: 0, giliran: 0, fase: "lempar", dadu: null, tagih: null, cari: [], efek: [], kabar: [], lapak: Array(N).fill(null), pemain: [], langkah: [], tamat: false };
    const k = kocok(s, [0, 1, 2, 3]);
    for (let i = 0; i < n; i++) s.pemain.push({ pos: k[i] * 6, keping: CONFIG.modal, muatan: [0, 0, 0, 0], utang: 0, pernahUtang: false, kabut: false });
    s.awal = s.giliran = kurang(s, n); gantiCari(s); return s;
  }

  /* ---------- harga ---------- */
  const harga = (t, tingkat) => lima(DASAR[TEMPAT[t].kawasan] * BIAYA[tingkat]);
  const hargaAmbil = (t) => lima(harga(t, 1) * CONFIG.ambil);
  function modalLapak(s, t) { let x = 0; for (let k = 1; k <= s.lapak[t].t; k++) x += harga(t, k); return x; }
  function nilaiLapak(s, t) { const l = s.lapak[t], m = modalLapak(s, t); return Math.round(m * CONFIG.nilaiLapak) - (l.g ? tebusan(s, t) : 0); }
  const uangGadai = (s, t) => lima(modalLapak(s, t) * CONFIG.gadai), tebusan = (s, t) => lima(modalLapak(s, t) * CONFIG.tebus);
  const ada = (s, jenis, k) => s.efek.some((e) => e.jenis === jenis && (e.kawasan === k || e.kawasan < 0));
  // kawasan ramai: nomor pemilik ketiga lapaknya + 1, atau 0
  function ramai(s, k) {
    let p = -1;
    for (let t = k * 6; t < k * 6 + 6; t++) if (TEMPAT[t].jenis === "usaha") { const l = s.lapak[t]; if (!l || l.g || (p >= 0 && p !== l.p)) return 0; p = l.p; }
    return p + 1;
  }
  function jajan(s, t, tingkat) {
    const l = s.lapak[t], k = TEMPAT[t].kawasan; if ((!l && !tingkat) || (l && l.g) || ada(s, "tutup", k)) return 0;
    const x = Math.round(DASAR[k] * JAJAN[tingkat || l.t]); return Math.round(x * (l && ramai(s, k) ? CONFIG.ramai : 1)) * (ada(s, "ramai-tamu", k) ? 2 : 1);
  }
  // Hari Pasar: warga sekitar menyetor ke tiap lapak yang buka
  const setoran = (s, i) => s.lapak.reduce((x, l) => x + (l && l.p === i && !l.g ? l.t * CONFIG.setoran : 0), 0);
  const hargaJual = (s, k, b) => (s.cari[k].barang === b ? s.cari[k].harga + (ada(s, "borong", k) ? CONFIG.borong : 0) : CONFIG.biasa);
  const isiPalka = (p) => p.muatan[0] + p.muatan[1] + p.muatan[2] + p.muatan[3];
  function kekayaan(s, i) {
    const p = s.pemain[i]; let lapak = 0; s.lapak.forEach((l, t) => { if (l && l.p === i) lapak += nilaiLapak(s, t); });
    const muatan = isiPalka(p) * CONFIG.biasa; return { keping: p.keping, lapak, muatan, utang: p.utang, total: p.keping + lapak + muatan - p.utang };
  }
  // terkaya dulu; seri = yang kepingnya lebih banyak, lalu yang jalan belakangan
  function peringkat(s) {
    const k = s.pemain.map((_, i) => kekayaan(s, i).total), u = (i) => (i - s.awal + s.n) % s.n;
    return s.pemain.map((_, i) => i).sort((a, b) => k[b] - k[a] || s.pemain[b].keping - s.pemain[a].keping || u(b) - u(a));
  }

  /* ---------- langkah sah ---------- */
  function sah(s) {
    if (s.tamat) return [];
    const p = s.pemain[s.giliran], t = p.pos, o = [];
    if (s.fase === "lempar") { for (let i = 1; i <= 36; i++) o.push(i); return o; }
    if (s.fase === "pilih") {
      const [a, b] = s.dadu;
      if (a === b) return p.kabut ? [L.DADU_A] : [L.DADU_A, L.JUMLAH];
      return p.kabut ? [a < b ? L.DADU_A : L.DADU_B] : [L.DADU_A, L.DADU_B, L.JUMLAH];
    }
    if (s.fase === "kurang") { s.lapak.forEach((l, i) => { if (l && l.p === s.giliran && !l.g) o.push(L.GADAI + i); }); if (!p.pernahUtang) o.push(L.UTANG); return o; }
    if (s.fase === "tawar") return p.keping >= hargaAmbil(t) ? [L.LEWAT, L.AMBIL] : [L.LEWAT];
    if (s.fase === "usaha") {
      const l = s.lapak[t]; o.push(L.LEWAT);
      if (!l) { if (p.keping >= harga(t, 1)) o.push(L.BUKA); }
      else if (l.g) { if (p.keping >= tebusan(s, t)) o.push(L.TEBUS); }
      else if (l.t < 3 && p.keping >= harga(t, l.t + 1)) o.push(L.NAIK);
      return o;
    }
    // dermaga
    o.push(L.LEWAT);
    const muat = Math.min(CONFIG.palka - isiPalka(p), Math.floor(p.keping / CONFIG.beli));
    for (let i = 1; i <= muat; i++) o.push(L.BELI + i);
    p.muatan.forEach((j, b) => { if (j && b !== KAWASAN[TEMPAT[t].kawasan].hasil) o.push(L.JUAL + b); }); // hasil kawasan sendiri tidak laku di sana
    return o;
  }

  /* ---------- jalannya giliran ---------- */
  function akhir(s, ev) {
    s.dadu = null; s.tagih = null; s.urut++; const sekali = s.n * s.per;
    if (s.urut >= sekali * s.maks) { s.tamat = true; s.fase = "tamat"; ev.push({ jenis: "tamat" }); return; }
    s.giliran = (s.giliran + 1) % s.n; s.fase = "lempar";
    if (s.urut % sekali === 0) {
      s.putaran++; s.efek = []; const cicil = [], setor = s.pemain.map((_, i) => setoran(s, i));
      s.pemain.forEach((p, i) => { p.keping += CONFIG.upah + setoran(s, i); const c = Math.min(p.utang, CONFIG.cicil, p.keping); p.utang -= c; p.keping -= c; cicil.push(c); });
      gantiCari(s); ev.push({ jenis: "hari-pasar", putaran: s.putaran, upah: CONFIG.upah, setor, cicil });
    }
  }
  // Bayar jml ke pemain ke (-1 = Kas Kampung). true = beres; false = menunggu pemain menggadaikan atau berutang.
  function bayar(s, ev, ke, jml) {
    const p = s.pemain[s.giliran];
    if (p.keping < jml) {
      s.fase = "kurang"; s.tagih = { ke, jml };
      if (sah(s).length) { ev.push({ jenis: "kurang", p: s.giliran, jml }); return false; }
    }
    const b = Math.min(p.keping, jml); p.keping -= b; if (ke >= 0) s.pemain[ke].keping += b; s.tagih = null;
    ev.push({ jenis: "bayar", p: s.giliran, ke, jml: b }); if (b < jml) ev.push({ jenis: "ikhlas", p: s.giliran, ke, sisa: jml - b });
    return true;
  }
  // sesudah berhenti di dermaga / sesudah tiap jual beli: masih ada yang bisa dikerjakan?
  function lanjutDermaga(s, ev) { s.fase = "dermaga"; if (sah(s).length < 2) akhir(s, ev); }
  function jalan(s, ev, langkah, sebab) {
    const p = s.pemain[s.giliran], dari = p.pos; p.pos = (dari + langkah) % N; ev.push({ jenis: "jalan", p: s.giliran, dari, ke: p.pos, langkah, sebab }); singgah(s, ev);
  }
  function singgah(s, ev) {
    const i = s.giliran, p = s.pemain[i], t = p.pos, T = TEMPAT[t], l = s.lapak[t];
    if (T.jenis === "dermaga") return lanjutDermaga(s, ev);
    if (T.jenis === "kabar") return bukaKabar(s, ev);
    if (l && l.p !== i) {
      const j = jajan(s, t); if (!j) { ev.push({ jenis: "gratis", p: i, t, gadai: l.g }); return tawar(s, ev); }
      ev.push({ jenis: "mampir", p: i, t, ke: l.p, jml: j }); if (bayar(s, ev, l.p, j)) tawar(s, ev); return;
    }
    s.fase = "usaha"; if (sah(s).length > 1) return;
    if (!l || l.g || l.t < 3) ev.push({ jenis: "belum-cukup", p: i, t, harga: !l ? harga(t, 1) : l.g ? tebusan(s, t) : harga(t, l.t + 1) }); else ev.push({ jenis: "rumah", p: i, t });
    akhir(s, ev);
  }
  // sesudah jajan di lapak orang: gerobak yang buka boleh diambil alih
  function tawar(s, ev) { const l = s.lapak[s.pemain[s.giliran].pos]; s.fase = "tawar"; if (!l || l.p === s.giliran || l.g || l.t > 1 || sah(s).length < 2) akhir(s, ev); }
  function naikkan(s, ev, t, gratis) { s.lapak[t].t++; ev.push({ jenis: "naik", p: s.lapak[t].p, t, tingkat: s.lapak[t].t, gratis: !!gratis }); }
  function bukaKabar(s, ev) {
    const i = s.giliran, p = s.pemain[i]; let no; do no = kurang(s, KABAR.length); while (s.kabar.includes(no));
    s.kabar.push(no); if (s.kabar.length > 6) s.kabar.shift(); // enam kabar terakhir tidak terulang
    const K = KABAR[no], e = { jenis: "kabar", p: i, no, dapat: 0, lain: s.pemain.map(() => 0) }; ev.push(e);
    const beri = (x) => { p.keping += x; e.dapat = x; }, barang = (b) => { if (isiPalka(p) < CONFIG.palka) { p.muatan[b]++; e.barang = b; } else beri(20); };
    if (K.efek) s.efek.push({ jenis: K.efek, kawasan: K.kawasan });
    else if (no === 0) p.kabut = true;
    else if (no === 5) beri(12 * s.lapak.filter((l) => l && l.p === i && !l.g).length);
    else if (no === 6) return jalan(s, ev, 3, "arus");
    else if (no === 7) { let d = 1; while (TEMPAT[(p.pos + d) % N].jenis !== "dermaga") d++; return jalan(s, ev, d, "angin"); }
    else if (no === 8) { if (!bayar(s, ev, -1, 20)) return; }
    else if (no === 9) barang(0);
    else if (no === 10) barang(3);
    else if (no === 11) { let x = 0; s.pemain.forEach((q, j) => { if (j !== i) { const b = Math.min(10, q.keping); q.keping -= b; e.lain[j] = -b; x += b; } }); beri(x); }
    else if (no === 12) s.pemain.forEach((q, j) => { if (j !== i) { const b = Math.min(8, p.keping); p.keping -= b; q.keping += b; e.lain[j] = b; e.dapat -= b; } });
    else if (no === 14) beri(25);
    else if (no === 15) {
      const a = s.lapak.map((l, t) => t).filter((t) => s.lapak[t] && s.lapak[t].p === i && !s.lapak[t].g && s.lapak[t].t < 3).sort((x, y) => s.lapak[x].t - s.lapak[y].t || x - y);
      if (a.length) naikkan(s, ev, a[0], true); else beri(20);
    } else if (no === 16) beri(3 * (s.dadu ? s.dadu[0] + s.dadu[1] : 7));
    akhir(s, ev);
  }

  const salin = (s) => JSON.parse(JSON.stringify(s));
  // Satu langkah sah. Keadaan lama tidak diubah. ev = kejadian berurutan untuk digambar.
  function jalankan(lama, l) {
    if (!Number.isInteger(l) || !sah(lama).includes(l)) throw new Error("Langkah tidak sah");
    const s = salin(lama), ev = [], i = s.giliran, p = s.pemain[i], t = p.pos; s.langkah.push(l); s.acak = aduk(s.acak, l);
    if (s.fase === "lempar") { s.dadu = [Math.floor((l - 1) / 6) + 1, (l - 1) % 6 + 1]; s.fase = "pilih"; ev.push({ jenis: "dadu", p: i, dadu: s.dadu.slice() }); }
    else if (s.fase === "pilih") { p.kabut = false; jalan(s, ev, l === L.DADU_A ? s.dadu[0] : l === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1], "dadu"); }
    else if (l === L.LEWAT) { ev.push({ jenis: "lewat", p: i, t }); akhir(s, ev); }
    else if (l === L.BUKA) { p.keping -= harga(t, 1); s.lapak[t] = { p: i, t: 1, g: false }; ev.push({ jenis: "buka", p: i, t }); cekRamai(s, ev, t); akhir(s, ev); }
    else if (l === L.NAIK) { p.keping -= harga(t, s.lapak[t].t + 1); naikkan(s, ev, t); akhir(s, ev); }
    else if (l === L.TEBUS) { p.keping -= tebusan(s, t); s.lapak[t].g = false; ev.push({ jenis: "tebus", p: i, t }); cekRamai(s, ev, t); akhir(s, ev); }
    else if (l === L.AMBIL) { const b = hargaAmbil(t), q = s.lapak[t].p; p.keping -= b; s.pemain[q].keping += b; s.lapak[t].p = i; ev.push({ jenis: "ambil", p: i, t, ke: q, jml: b }); cekRamai(s, ev, t); akhir(s, ev); }
    else if (l > L.JUAL - 1) { const b = l - L.JUAL, j = p.muatan[b], u = j * hargaJual(s, TEMPAT[t].kawasan, b); p.muatan[b] = 0; p.keping += u; ev.push({ jenis: "jual", p: i, t, barang: b, jml: j, dapat: u, dicari: s.cari[TEMPAT[t].kawasan].barang === b }); lanjutDermaga(s, ev); }
    else if (l > L.BELI) { const j = l - L.BELI, b = KAWASAN[TEMPAT[t].kawasan].hasil; p.keping -= j * CONFIG.beli; p.muatan[b] += j; ev.push({ jenis: "beli", p: i, t, barang: b, jml: j }); lanjutDermaga(s, ev); }
    else { // kurang keping: gadai atau utang, lalu coba bayar lagi
      if (l === L.UTANG) { p.keping += CONFIG.utang; p.utang += CONFIG.utangBalik; p.pernahUtang = true; ev.push({ jenis: "utang", p: i }); }
      else { const g = l - L.GADAI; p.keping += uangGadai(s, g); ev.push({ jenis: "gadai", p: i, t: g, dapat: uangGadai(s, g) }); s.lapak[g].g = true; }
      const b = s.tagih; if (bayar(s, ev, b.ke, b.jml)) tawar(s, ev);
    }
    return { s, ev };
  }
  function cekRamai(s, ev, t) { const k = TEMPAT[t].kawasan; if (ramai(s, k)) ev.push({ jenis: "ramai", p: s.lapak[t].p, kawasan: k }); }

  /* ---------- lawan komputer: menaksir untung tiap pilihan dalam keping. Tidak melihat dadu berikutnya. ---------- */
  const GAYA = { mudah: { lapak: .75, dagang: .7, asal: .4, jauh: 0, simpan: 0 }, sedang: { lapak: 1, dagang: 1, asal: .1, jauh: 0, simpan: 15 }, sulit: { lapak: 1.1, dagang: 1.4, asal: 0, jauh: .6, simpan: 25 } };
  const PADAT = 40; // satu perhentian disinggahi kira-kira sekali tiap sekian giliran orang (perahu bisa menghindar)
  const sisaGiliran = (s) => Math.max(0, s.n * s.per * s.maks - s.urut - 1);
  // taksiran untung kalau pemain i membuka / menaikkan perhentian t
  function untungLapak(s, i, t, G) {
    const l = s.lapak[t], ke = l ? l.t + 1 : 1, k = TEMPAT[t].kawasan, D = DASAR[k]; if (ke > 3) return -1;
    const mampir = sisaGiliran(s) * (s.n - 1) / s.n / PADAT; let u = D * (JAJAN[ke] - JAJAN[ke - 1]) * mampir * G.lapak + CONFIG.setoran * (s.maks - s.putaran) - harga(t, ke) * (1 - CONFIG.nilaiLapak);
    if (!l) { // melengkapi kawasan sendiri atau menghalangi kawasan orang
      const lain = [1, 3, 5].map((x) => s.lapak[k * 6 + x]).filter(Boolean), q = lain.length === 2 && lain[0].p === lain[1].p;
      if (q) u += D * .5 * mampir * .6; else if (lain.some((x) => x.p === i)) u += 6;
    } else if (ramai(s, k)) u += D * (JAJAN[ke] - JAJAN[ke - 1]) * mampir * .5;
    return u;
  }
  // taksiran untung mengambil alih gerobak orang: menarik kalau melengkapi kawasan sendiri atau memutus kawasan orang
  function untungAmbil(s, i, t, G) {
    const k = TEMPAT[t].kawasan, D = DASAR[k], q = s.lapak[t].p, m = sisaGiliran(s) * (s.n - 1) / s.n / PADAT; let u = (D * JAJAN[1] * m + CONFIG.setoran * (s.maks - s.putaran)) * G.lapak - hargaAmbil(t) + harga(t, 1) * CONFIG.nilaiLapak;
    const lain = [1, 3, 5].map((x) => k * 6 + x).filter((x) => x !== t).map((x) => s.lapak[x]), punya = (x) => lain.every((l) => l && l.p === x), jml = D * (JAJAN[1] + lain.reduce((x, l) => x + (l ? JAJAN[l.t] : 0), 0)) * m * (CONFIG.ramai - 1);
    if (punya(i)) u += jml * G.lapak; else if (punya(q)) u += jml / (s.n - 1); else if (lain.some((l) => l && l.p === i)) u += 8;
    return u;
  }
  // nilai singgah di perhentian t dengan p (tanpa melanjutkan ke giliran berikutnya)
  function nilaiSinggah(s, i, t, G) {
    const p = s.pemain[i], T = TEMPAT[t], l = s.lapak[t], k = T.kawasan;
    if (T.jenis === "kabar") return 9;
    if (T.jenis === "dermaga") {
      let u = 0, isi = isiPalka(p); const b = s.cari[k].barang, j = p.muatan[b]; u += j * (hargaJual(s, k, b) - CONFIG.biasa); isi -= j;
      if (sisaGiliran(s) >= s.n * 3) u += Math.min(CONFIG.palka - isi, Math.floor(p.keping / CONFIG.beli)) * 9;
      return u * G.dagang;
    }
    if (l && l.p !== i) return -jajan(s, t) + (l.t === 1 && !l.g && G.lapak > 0 && p.keping >= hargaAmbil(t) + jajan(s, t) + G.simpan ? Math.max(0, untungAmbil(s, i, t, G)) : 0);
    if (l && l.g) return p.keping >= tebusan(s, t) ? 25 : 0;
    const ke = l ? l.t + 1 : 1; return ke > 3 || p.keping < harga(t, ke) + G.simpan ? 0 : Math.max(0, untungLapak(s, i, t, G));
  }
  function nilaiPosisi(s, i, pos, G) { // rata-rata pilihan terbaik dari semua lemparan berikutnya
    const v = []; for (let d = 1; d <= 12; d++) v[d] = nilaiSinggah(s, i, (pos + d) % N, G);
    let x = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) x += Math.max(v[a], v[b], v[a + b]);
    return x / 36;
  }
  function pikir(s, tingkat) {
    const G = typeof tingkat === "object" ? tingkat : GAYA[tingkat] || GAYA.sedang, pil = sah(s), i = s.giliran, p = s.pemain[i], t = p.pos;
    if (s.fase === "lempar") return lemparan(s);
    if (pil.length < 2) return pil[0];
    if (G.asal && s.fase !== "kurang" && aduk(s.acak, 5) / 4294967296 < G.asal) return pil[aduk(s.acak, 6) % pil.length];
    if (s.fase === "pilih") {
      let top = pil[0], nt = -Infinity;
      pil.forEach((l) => { const d = l === L.DADU_A ? s.dadu[0] : l === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1], pos = (t + d) % N, n = nilaiSinggah(s, i, pos, G) + (G.jauh && sisaGiliran(s) >= s.n ? G.jauh * nilaiPosisi(s, i, pos, G) : 0); if (n > nt) { nt = n; top = l; } });
      return top;
    }
    if (s.fase === "kurang") { // utang dulu; lalu gadai lapak termurah yang cukup menutup
      if (pil.includes(L.UTANG) && p.keping + CONFIG.utang >= s.tagih.jml) return L.UTANG;
      const g = pil.filter((l) => l < L.UTANG).sort((a, b) => uangGadai(s, a - L.GADAI) - uangGadai(s, b - L.GADAI)); if (!g.length) return L.UTANG;
      return g.find((l) => p.keping + uangGadai(s, l - L.GADAI) >= s.tagih.jml) || g[g.length - 1];
    }
    if (s.fase === "tawar") return p.keping >= hargaAmbil(t) + G.simpan && untungAmbil(s, i, t, G) > 0 && G.lapak > 0 ? L.AMBIL : L.LEWAT;
    if (s.fase === "usaha") {
      const l = s.lapak[t], b = l ? (l.g ? tebusan(s, t) : harga(t, l.t + 1)) : harga(t, 1);
      return G.lapak > 0 && p.keping >= b + G.simpan && (l && l.g ? true : untungLapak(s, i, t, G) > 0) ? pil[1] : L.LEWAT;
    }
    // dermaga: jual yang dicari; menjelang akhir jual semua; beli kalau masih sempat menjual
    if (!(G.dagang > 0)) return L.LEWAT;
    const k = TEMPAT[t].kawasan, akhirMain = sisaGiliran(s) < s.n * 2, jual = pil.find((l) => l >= L.JUAL && s.cari[k].barang === l - L.JUAL);
    if (jual) return jual;
    if (!akhirMain && sisaGiliran(s) >= s.n * 3) { const beli = pil.filter((l) => l > L.BELI && l < L.JUAL && p.keping - (l - L.BELI) * CONFIG.beli >= 0); if (beli.length) return beli[beli.length - 1]; }
    return L.LEWAT;
  }

  /* ---------- simpanan: benih + langkah, diputar ulang. Rusak, diubah, atau dadu palsu = null. ---------- */
  function keSimpanan(s) { return { v: 1, benih: s.benih, n: s.n, maks: s.maks, langkah: s.langkah }; }
  function dariSimpanan(d) {
    try {
      if (!d || d.v !== 1 || !Array.isArray(d.langkah) || d.langkah.length > 2000) return null;
      let s = mulai(d.benih, d.n, d.maks); for (const l of d.langkah) { if (s.fase === "lempar" && l !== lemparan(s)) return null; s = jalankan(s, l).s; }
      return s;
    } catch (e) { return null; }
  }

  /* ---------- main online: aturan untuk ruang banyak HP (../game-bersama/daring-ramai.js) ----------
     Langkah pertama = benih acak dari HP tuan rumah, jadi isi permainan tidak bisa ditebak dari kode ruang; sesudah itu langkah biasa.
     Jumlah putaran menempel di kode ruang (tanda terakhirnya), jadi semua HP tahu sejak di lobi dan tuan tidak bisa mengubahnya diam-diam.
     shortcut: kabar dan harga lahir dari benih yang ada di semua HP, jadi HP yang kodenya diubah bisa mengintipnya; butuh wasit di server kalau kelak ada hadiah. */
  function daduAcak() { const b = new Uint8Array(1); do globalThis.crypto.getRandomValues(b); while (b[0] >= 252); return 1 + (b[0] % 36); }
  const benihAcak = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  const putaranRuang = (kode) => PUTARAN[(String(kode).charCodeAt(4) || 0) % 2];
  const OTOMATIS = { lapak: 1, dagang: 1, asal: 0, jauh: 0, simpan: 15 }; // untuk komputer dan orang yang waktunya habis: berhemat, tidak pernah asal pilih
  // perkiraan lama gerak tiap kejadian di layar (ms): komputer menunggu selama ini, dan hitung mundur orang baru mulai sesudahnya
  const LAMA = { dadu: 1200, buka: 1100, naik: 1100, tebus: 900, gadai: 600, utang: 500, ambil: 1400, mampir: 200, bayar: 900, jual: 850, beli: 550, kabar: 3400, ramai: 1350, "hari-pasar": 1500, gratis: 550, ikhlas: 550, "belum-cukup": 550 };
  function daring(maks) {
    let ev = []; // kejadian langkah terakhir, hanya untuk jeda()
    return {
      mulai: (n) => ({ fase: "siap", n, giliran: 0, tamat: false }), giliran: (s) => (s.tamat ? -1 : s.giliran),
      langkah: (s, l) => { if (s.fase === "siap") { ev = []; return mulai(l, s.n, maks); } const h = jalankan(s, l); ev = h.ev; return h.s; },
      niat: (s, x) => (s.fase === "siap" ? (x === "mulai" ? benihAcak() : null) : s.fase === "lempar" ? (x === "lempar" ? daduAcak() : null) : sah(s).includes(x) ? x : null),
      otomatis: (s) => (s.fase === "siap" ? benihAcak() : s.fase === "lempar" ? daduAcak() : pikir(s, OTOMATIS)),
      jeda: () => ev.reduce((x, e) => x + (e.jenis === "jalan" ? 300 + 220 * e.langkah : LAMA[e.jenis] || 50), 400),
    };
  }

  const api = { CONFIG, PER, PUTARAN, TEMPAT, KAWASAN, MUATAN, TINGKAT, KABAR, L, GAYA, mulai, lemparan, sah, jalankan, harga, nilaiLapak, uangGadai, tebusan, ramai, jajan, hargaJual, hargaAmbil, setoran, isiPalka, kekayaan, peringkat, pikir, keSimpanan, dariSimpanan, putaranRuang, daring,
    uji: { akhirGiliran: (s0) => { const s = salin(s0), ev = []; akhir(s, ev); return { s, ev }; } } };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.JuraganInti = api;
})(typeof window !== "undefined" ? window : globalThis);
