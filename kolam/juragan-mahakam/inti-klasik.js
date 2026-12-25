/* Juragan Mahakam KLASIK: aturan murni (tanpa DOM) untuk papan 40 petak. Versi Cepat tetap di inti.js dan tidak memakai berkas ini.
   Uji: node --test _uji/test_juragan-klasik_inti.mjs. Rancangan: RANCANGAN/koi/game/JURAGAN-KLASIK-40.md.
   40 petak: 22 lapak dalam 8 kelompok warna, 4 dermaga, 2 usaha, 2 iuran, 6 kartu (Kabar Sungai, Titipan Pelanggan), 4 sudut.
   Giliran: lempar dua dadu -> pilih dadu satu, dadu dua, atau jumlahnya -> singgah:
   - petak kosong yang bisa dimiliki: boleh beli. Milik sendiri: lapak naik satu tingkat (gerobak, kedai, kedai besar). Milik orang: bayar sewa.
   - iuran: bayar ke Kas Kampung. Kartu: satu kejadian. Kabut Tebal: perahu ditarik ke Air Surut dan tertahan.
   Lewat Berangkat = upah. Tertahan: bayar, pakai kartu Air pasang, atau lempar kembar (dua kali coba, giliran ketiga wajib bayar).
   Keping kurang: jual bangunan, gadai, atau utang sekali ke Kas Kampung. Semua habis = bangkrut, petaknya kosong lagi.
   Mode "putaran": 15 putaran (20 untuk dua pemain), harta terbanyak menang. Mode "bangkrut": sampai tinggal satu juragan.
   Awal: tiap juragan langsung punya 3 lapak acak (satu murah, satu sedang, satu mahal).
   Benih + daftar langkah = permainan yang sama persis (pola yang sama dengan inti.js). Keping tidak bisa ditukar apa pun. */
(function (root) {
  "use strict";
  const CONFIG = { hadiah: false, modal: 300, upah: 40, keluar: 15, cobaTahan: 2, sewa: [.2, 1, 2, 3.5], lengkap: 2, bangun: .6, jualBangun: .5, gadai: .5, tebus: .6,
    dermaga: [10, 25, 50, 100], hargaDermaga: 50, usaha: [3, 6], hargaUsaha: 40, utang: 60, utangBalik: 70, warisan: 3, batasBangkrut: 60 };
  const PUTARAN = { 2: 20, 3: 15, 4: 15 }, MODE = ["putaran", "bangkrut"], N = 40, AIR_SURUT = 10, KABUT = 30;
  const KELOMPOK = ["Hulu jauh", "Kutai Barat", "Danau", "Kota Bangun", "Tenggarong", "Kampung", "Pusat kota", "Tepian"], TINGKAT = ["tanah", "gerobak", "kedai", "kedai besar"];
  const Lp = (nama, k, harga) => ({ jenis: "lapak", nama, k, harga }), Dm = (nama) => ({ jenis: "dermaga", nama, harga: CONFIG.hargaDermaga }), Kt = (jenis) => ({ jenis, nama: jenis === "kabar" ? "Kabar Sungai" : "Titipan Pelanggan" });
  const PETAK = [{ jenis: "mulai", nama: "Berangkat" }, Lp("Long Bagun", 0, 15), Kt("kabar"), Lp("Long Iram", 0, 20), { jenis: "iuran", nama: "Iuran Kampung", bayar: 20 }, Dm("Dermaga Melak"), Lp("Melak", 1, 25), Kt("titipan"), Lp("Tanjung Isuy", 1, 25), Lp("Danau Jempang", 1, 30),
    { jenis: "singgah", nama: "Air Surut" }, Lp("Muara Muntai", 2, 35), { jenis: "usaha", nama: "Perahu Tambangan", harga: CONFIG.hargaUsaha }, Lp("Danau Melintang", 2, 35), Lp("Danau Semayang", 2, 40), Dm("Dermaga Tenggarong"), Lp("Desa Pela", 3, 45), Kt("kabar"), Lp("Kota Bangun", 3, 45), Lp("Muara Kaman", 3, 50),
    { jenis: "istirahat", nama: "Warung Teh" }, Lp("Jembatan Repo-Repo", 4, 55), Kt("titipan"), Lp("Pulau Kumala", 4, 55), Lp("Museum Mulawarman", 4, 60), Dm("Dermaga Mahakam Ulu"), Lp("Desa Pampang", 5, 65), Lp("Kampung Ketupat", 5, 65), { jenis: "usaha", nama: "Karavan Teh", harga: CONFIG.hargaUsaha }, Lp("Kampung Tenun", 5, 70),
    { jenis: "kabut", nama: "Kabut Tebal" }, Lp("Jembatan Mahakam", 6, 75), Lp("Pasar Pagi", 6, 75), Kt("kabar"), Lp("Citra Niaga", 6, 80), Dm("Pelabuhan Mahakam Ilir"), Kt("titipan"), Lp("Tepian Mahakam", 7, 90), { jenis: "iuran", nama: "Sewa Tambat", bayar: 30 }, Lp("Lampion Garden", 7, 100)];
  const DIMILIKI = (t) => PETAK[t].jenis === "lapak" || PETAK[t].jenis === "dermaga" || PETAK[t].jenis === "usaha";
  const KARAVAN = PETAK.findIndex((p) => p.nama === "Karavan Teh"), TEPIAN = PETAK.findIndex((p) => p.nama === "Tepian Mahakam");
  // langkah = satu angka kecil. 1..36 = lemparan dadu. GADAI + petak, JUAL + petak.
  const L = { DADU_A: 41, DADU_B: 42, JUMLAH: 43, LEWAT: 50, BELI: 51, NAIK: 52, TEBUS: 53, BAYAR_TAHAN: 70, KARTU_TAHAN: 71, UTANG: 84, GADAI: 100, JUAL: 150 };
  const lima = (x) => Math.round(x / 5) * 5;

  const KABAR = [
    { judul: "Arus deras", teks: "Perahumu hanyut tiga petak ke depan." },
    { judul: "Angin baik", teks: "Layar terkembang sampai dermaga berikutnya." },
    { judul: "Perahu bocor", teks: "Tambal dulu. Bayar 20 keping ke Kas Kampung." },
    { judul: "Pesut muncul", teks: "Orang ramai menonton dan jajan di perahumu. Kamu dapat 25 keping." },
    { judul: "Lomba perahu", teks: "Kamu juara dayung! Hadiahnya tiga kali jumlah dadumu." },
    { judul: "Kapal wisata datang", teks: "Tamunya jajan di semua lapak yang sudah berdiri. Tiap bangunanmu dapat 8 keping." },
    { judul: "Kabut turun", teks: "Jalan sungai tidak kelihatan. Perahumu ditarik ke Air Surut dan tertahan." },
    { judul: "Air pasang", teks: "Simpan kabar ini. Kalau nanti tertahan di Air Surut, kamu boleh langsung jalan." },
    { judul: "Arisan kampung", teks: "Namamu keluar. Tiap juragan memberimu 10 keping." },
    { judul: "Giliranmu mentraktir", teks: "Beri tiap juragan 8 keping untuk minum teh." },
    { judul: "Pulang ke hulu", teks: "Ada kabar dari rumah. Kembali ke Berangkat dan ambil upahmu." },
    { judul: "Tukang kayu mampir", teks: "Satu lapakmu yang paling kecil naik tingkat gratis. Belum punya? Kamu dapat 20 keping." },
  ];
  const TITIPAN = [
    { judul: "Pesanan dua puluh gelas", teks: "Kantor seberang pesan teh buat rapat. Kamu dapat 30 keping." },
    { judul: "Langganan datang lagi", teks: "Katanya teh kemarin enak. Kamu dapat 15 keping." },
    { judul: "Es batu habis", teks: "Lari dulu ke warung sebelah. Bayar 10 keping." },
    { judul: "Antar ke Tepian", teks: "Ada yang menunggu di Tepian Mahakam. Perahumu langsung ke sana." },
    { judul: "Titip buat karavan", teks: "Bawa gula ini ke Karavan Teh. Perahumu langsung ke sana." },
    { judul: "Gelas pecah", teks: "Namanya juga ramai. Ganti gelas, 4 keping untuk tiap bangunanmu." },
    { judul: "Uang kembalian", teks: "Pelanggan bilang simpan saja. Kamu dapat 12 keping." },
    { judul: "Salah antar", teks: "Alamatnya terlewat. Perahumu mundur tiga petak." },
    { judul: "Ulang tahun pelanggan", teks: "Semua ikut patungan kue. Tiap juragan memberimu 5 keping." },
    { judul: "Gula naik harga", teks: "Belanja bulan ini lebih mahal. Bayar 15 keping." },
    { judul: "Borongan acara", teks: "Karavan disewa untuk acara kampung. Kamu dapat 40 keping." },
  ];

  /* ---------- acak (sama dengan inti.js) ---------- */
  function aduk(a, l) { let x = Math.imul((a ^ (l + 0x9E37)) >>> 0, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); return (x ^ (x >>> 16)) >>> 0; }
  function acakan(s) { s.acak = (s.acak + 0x6D2B79F5) >>> 0; return aduk(s.acak, 1) / 4294967296; }
  const kurang = (s, n) => Math.floor(acakan(s) * n);
  function kocok(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = kurang(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function lemparan(s) { return 1 + Math.floor(aduk(s.acak, 77) / 4294967296 * 36); }

  function mulai(benih, n, mode, panjang) {
    mode = mode || "putaran";
    if (!PUTARAN[n] || !MODE.includes(mode) || !Number.isInteger(benih) || benih < 0 || benih > 4294967295) throw new Error("Permainan tidak dikenal");
    const s = { klasik: 1, benih, acak: aduk(benih, n * 100 + MODE.indexOf(mode)), n, mode, panjang: panjang ? 1 : 0, maks: mode === "putaran" ? PUTARAN[n] * (panjang ? 2 : 1) : CONFIG.batasBangkrut, putaran: 1, urut: 0, awal: 0, giliran: 0, fase: "lempar", dadu: null, tagih: null,
      kartu: { kabar: [], titipan: [] }, milik: Array(N).fill(null), pemain: [], langkah: [], tamat: false };
    for (let i = 0; i < n; i++) s.pemain.push({ pos: 0, keping: CONFIG.modal, utang: 0, pernahUtang: false, tahan: 0, bebas: 0, keluar: false });
    // lapak warisan: satu dari kelompok murah (0-2), satu sedang (3-5), satu mahal (6-7), supaya modal awal tiap juragan setara
    const lapak = PETAK.map((p, t) => t).filter((t) => PETAK[t].jenis === "lapak");
    [[0, 2], [3, 5], [6, 7]].forEach((r) => { const a = kocok(s, lapak.filter((t) => PETAK[t].k >= r[0] && PETAK[t].k <= r[1])); for (let i = 0; i < n; i++) s.milik[a[i]] = { p: i, t: 0, g: false }; });
    s.awal = s.giliran = kurang(s, n); return s;
  }

  /* ---------- harga ---------- */
  const harga = (t) => PETAK[t].harga || 0;
  const biayaBangun = (t) => Math.max(10, lima(harga(t) * CONFIG.bangun));
  const uangJual = (t) => Math.round(biayaBangun(t) * CONFIG.jualBangun);
  const uangGadai = (t) => Math.round(harga(t) * CONFIG.gadai), tebusan = (t) => Math.round(harga(t) * CONFIG.tebus);
  const punya = (s, i, jenis) => s.milik.filter((m, t) => m && m.p === i && !m.g && PETAK[t].jenis === jenis).length;
  // kelompok lengkap: nomor pemilik semua lapaknya + 1, atau 0 (yang tergadai tidak dihitung)
  function lengkap(s, k) {
    let p = -1;
    for (let t = 0; t < N; t++) if (PETAK[t].jenis === "lapak" && PETAK[t].k === k) { const m = s.milik[t]; if (!m || m.g || (p >= 0 && p !== m.p)) return 0; p = m.p; }
    return p + 1;
  }
  function sewaLapak(t, tingkat, satuWarna) { return Math.max(3, Math.round(harga(t) * CONFIG.sewa[tingkat] * (satuWarna && !tingkat ? CONFIG.lengkap : 1))); }
  // sewa yang dibayar tamu di petak t; jumlahDadu hanya dipakai petak usaha
  function sewa(s, t, jumlahDadu) {
    const m = s.milik[t], P = PETAK[t]; if (!m || m.g) return 0;
    if (P.jenis === "lapak") return sewaLapak(t, m.t, !!lengkap(s, P.k));
    if (P.jenis === "dermaga") return CONFIG.dermaga[punya(s, m.p, "dermaga") - 1];
    return CONFIG.usaha[punya(s, m.p, "usaha") - 1] * (jumlahDadu || 7);
  }
  function nilaiPetak(s, t) { const m = s.milik[t]; return harga(t) + m.t * biayaBangun(t) - (m.g ? tebusan(t) : 0); }
  function kekayaan(s, i) {
    const p = s.pemain[i]; let lapak = 0; s.milik.forEach((m, t) => { if (m && m.p === i) lapak += nilaiPetak(s, t); });
    return { keping: p.keping, lapak, utang: p.utang, total: p.keluar ? 0 : p.keping + lapak - p.utang };
  }
  const urutan = (s, i) => (i - s.awal + s.n) % s.n;
  // terkaya dulu; yang bangkrut di belakang; seri = keping lebih banyak, lalu yang jalan belakangan
  function peringkat(s) {
    const k = s.pemain.map((_, i) => kekayaan(s, i).total);
    return s.pemain.map((_, i) => i).sort((a, b) => s.pemain[a].keluar - s.pemain[b].keluar || k[b] - k[a] || s.pemain[b].keping - s.pemain[a].keping || urutan(s, b) - urutan(s, a));
  }
  const aktif = (s) => s.pemain.filter((p) => !p.keluar).length;

  /* ---------- langkah sah ---------- */
  function sah(s) {
    if (s.tamat) return [];
    const i = s.giliran, p = s.pemain[i], t = p.pos, m = s.milik[t], o = [];
    if (s.fase === "lempar") {
      if (p.tahan) { if (p.keping >= CONFIG.keluar) o.push(L.BAYAR_TAHAN); if (p.bebas) o.push(L.KARTU_TAHAN); if (p.tahan > CONFIG.cobaTahan && o.length) return o; }
      for (let d = 1; d <= 36; d++) o.push(d); return o;
    }
    if (s.fase === "pilih") { const [a, b] = s.dadu; return a === b ? [L.DADU_A, L.JUMLAH] : [L.DADU_A, L.DADU_B, L.JUMLAH]; }
    if (s.fase === "kurang") {
      s.milik.forEach((x, k) => { if (x && x.p === i) { if (x.t) o.push(L.JUAL + k); else if (!x.g) o.push(L.GADAI + k); } });
      if (!p.pernahUtang) o.push(L.UTANG); return o;
    }
    if (s.fase === "beli") return p.keping >= harga(t) ? [L.LEWAT, L.BELI] : [L.LEWAT];
    if (s.fase === "milik") {
      o.push(L.LEWAT);
      if (m.g) { if (p.keping >= tebusan(t)) o.push(L.TEBUS); }
      else if (PETAK[t].jenis === "lapak" && m.t < 3 && p.keping >= biayaBangun(t)) o.push(L.NAIK);
      return o;
    }
    return o;
  }

  /* ---------- jalannya giliran ---------- */
  function akhir(s, ev) {
    s.dadu = null; s.tagih = null; s.urut++;
    if (aktif(s) < 2) { s.tamat = true; s.fase = "tamat"; ev.push({ jenis: "tamat" }); return; }
    let j = s.giliran; do j = (j + 1) % s.n; while (s.pemain[j].keluar);
    if (urutan(s, j) <= urutan(s, s.giliran)) { s.putaran++; if (s.putaran > s.maks) { s.putaran = s.maks; s.tamat = true; s.fase = "tamat"; ev.push({ jenis: "tamat" }); return; } ev.push({ jenis: "putaran", putaran: s.putaran }); }
    s.giliran = j; s.fase = "lempar";
  }
  // Bayar jml ke pemain ke (-1 = Kas Kampung). true = beres. false = menunggu pemain menjual, menggadaikan, atau berutang; atau ia bangkrut.
  function bayar(s, ev, ke, jml, sebab) {
    const i = s.giliran, p = s.pemain[i];
    if (p.keping < jml) {
      s.fase = "kurang"; s.tagih = { ke, jml, sebab };
      if (sah(s).length) { ev.push({ jenis: "kurang", p: i, jml }); return false; }
      const b = p.keping; p.keping = 0; if (ke >= 0) s.pemain[ke].keping += b; if (b) ev.push({ jenis: "bayar", p: i, ke, jml: b, sebab });
      const lepas = []; s.milik.forEach((m, t) => { if (m && m.p === i) { s.milik[t] = null; lepas.push(t); } });
      p.keluar = true; p.tahan = 0; ev.push({ jenis: "bangkrut", p: i, ke, lepas }); akhir(s, ev); return false;
    }
    p.keping -= jml; if (ke >= 0) s.pemain[ke].keping += jml; s.tagih = null; ev.push({ jenis: "bayar", p: i, ke, jml, sebab }); return true;
  }
  // pindah ke petak tujuan. maju = lewat Berangkat dihitung dan dapat upah.
  function pindah(s, ev, ke, sebab, maju) {
    const i = s.giliran, p = s.pemain[i], dari = p.pos; p.pos = ke; ev.push({ jenis: "jalan", p: i, dari, ke, sebab, maju: !!maju });
    if (maju && ke < dari) { p.keping += CONFIG.upah; ev.push({ jenis: "upah", p: i, jml: CONFIG.upah }); }
    singgah(s, ev);
  }
  function tahan(s, ev, sebab) { const i = s.giliran, p = s.pemain[i], dari = p.pos; p.pos = AIR_SURUT; p.tahan = 1; ev.push({ jenis: "tertahan", p: i, dari, sebab }); akhir(s, ev); }
  function singgah(s, ev) {
    const i = s.giliran, p = s.pemain[i], t = p.pos, P = PETAK[t], m = s.milik[t];
    if (P.jenis === "kabut") return tahan(s, ev, "kabut");
    if (P.jenis === "iuran") { if (bayar(s, ev, -1, P.bayar, "iuran")) akhir(s, ev); return; }
    if (P.jenis === "kabar" || P.jenis === "titipan") return bukaKartu(s, ev, P.jenis);
    if (!DIMILIKI(t)) { ev.push({ jenis: "singgah", p: i, t }); return akhir(s, ev); }
    if (!m) { s.fase = "beli"; if (sah(s).length < 2) { ev.push({ jenis: "belum-cukup", p: i, t, harga: harga(t) }); akhir(s, ev); } return; }
    if (m.p === i) { s.fase = "milik"; if (sah(s).length < 2) { ev.push({ jenis: "rumah", p: i, t }); akhir(s, ev); } return; }
    const j = sewa(s, t, s.dadu ? s.dadu[0] + s.dadu[1] : 7);
    if (!j) { ev.push({ jenis: "gratis", p: i, t }); return akhir(s, ev); }
    ev.push({ jenis: "mampir", p: i, t, ke: m.p, jml: j }); if (bayar(s, ev, m.p, j, "sewa")) akhir(s, ev);
  }
  function naikkan(s, ev, t, gratis) { s.milik[t].t++; ev.push({ jenis: "naik", p: s.milik[t].p, t, tingkat: s.milik[t].t, gratis: !!gratis }); }
  function bukaKartu(s, ev, jenis) {
    const i = s.giliran, p = s.pemain[i], D = jenis === "kabar" ? KABAR : TITIPAN, baru = s.kartu[jenis]; let no; do no = kurang(s, D.length); while (baru.includes(no));
    // enam kartu terakhir tiap tumpukan tidak terulang
    baru.push(no); if (baru.length > 6) baru.shift();
    const e = { jenis: "kartu", tumpukan: jenis, p: i, no, dapat: 0, lain: s.pemain.map(() => 0) }; ev.push(e);
    const beri = (x) => { p.keping += x; e.dapat += x; }, bangunan = s.milik.reduce((x, m) => x + (m && m.p === i && !m.g ? m.t : 0), 0);
    const dariSemua = (x) => s.pemain.forEach((q, j) => { if (j !== i && !q.keluar) { const b = Math.min(x, q.keping); q.keping -= b; e.lain[j] = -b; beri(b); } });
    const tagih = (x) => { if (!x || bayar(s, ev, -1, x, "kartu")) akhir(s, ev); };
    if (jenis === "kabar") {
      if (no === 0) return pindah(s, ev, (p.pos + 3) % N, "arus", true);
      if (no === 1) { let d = 1; while (PETAK[(p.pos + d) % N].jenis !== "dermaga") d++; return pindah(s, ev, (p.pos + d) % N, "angin", true); }
      if (no === 2) return tagih(20);
      if (no === 3) beri(25);
      else if (no === 4) beri(3 * (s.dadu ? s.dadu[0] + s.dadu[1] : 7));
      else if (no === 5) beri(8 * bangunan);
      else if (no === 6) return tahan(s, ev, "kartu");
      else if (no === 7) { p.bebas++; e.simpan = true; }
      else if (no === 8) dariSemua(10);
      else if (no === 9) s.pemain.forEach((q, j) => { if (j !== i && !q.keluar) { const b = Math.min(8, p.keping); p.keping -= b; q.keping += b; e.lain[j] = b; e.dapat -= b; } });
      else if (no === 10) return pindah(s, ev, 0, "pulang", true);
      else {
        const a = s.milik.map((m, t) => t).filter((t) => s.milik[t] && s.milik[t].p === i && !s.milik[t].g && PETAK[t].jenis === "lapak" && s.milik[t].t < 3).sort((x, y) => s.milik[x].t - s.milik[y].t || x - y);
        if (a.length) naikkan(s, ev, a[0], true); else beri(20);
      }
    } else {
      if (no === 0) beri(30);
      else if (no === 1) beri(15);
      else if (no === 2) return tagih(10);
      else if (no === 3) return pindah(s, ev, TEPIAN, "antar", true);
      else if (no === 4) return pindah(s, ev, KARAVAN, "antar", true);
      else if (no === 5) return tagih(4 * bangunan);
      else if (no === 6) beri(12);
      else if (no === 7) return pindah(s, ev, (p.pos + N - 3) % N, "mundur", false);
      else if (no === 8) dariSemua(5);
      else if (no === 9) return tagih(15);
      else beri(40);
    }
    akhir(s, ev);
  }
  // sesudah tagihan lunas: giliran selesai, kecuali tagihan itu ongkos keluar dari Air Surut (lalu jalan memakai dadu yang sudah dilempar)
  function lunas(s, ev) { if (s.dadu && s.pemain[s.giliran].tahan === -1) { s.pemain[s.giliran].tahan = 0; return pindah(s, ev, (s.pemain[s.giliran].pos + s.dadu[0] + s.dadu[1]) % N, "dadu", true); } akhir(s, ev); }

  const salin = (s) => JSON.parse(JSON.stringify(s));
  // Satu langkah sah. Keadaan lama tidak diubah. ev = kejadian berurutan untuk digambar.
  function jalankan(lama, l) {
    if (!Number.isInteger(l) || !sah(lama).includes(l)) throw new Error("Langkah tidak sah");
    const s = salin(lama), ev = [], i = s.giliran, p = s.pemain[i], t = p.pos; s.langkah.push(l); s.acak = aduk(s.acak, l);
    if (s.fase === "lempar") {
      if (l === L.BAYAR_TAHAN) { p.keping -= CONFIG.keluar; p.tahan = 0; ev.push({ jenis: "bebas", p: i, cara: "bayar", jml: CONFIG.keluar }); }
      else if (l === L.KARTU_TAHAN) { p.bebas--; p.tahan = 0; ev.push({ jenis: "bebas", p: i, cara: "kartu" }); }
      else {
        s.dadu = [Math.floor((l - 1) / 6) + 1, (l - 1) % 6 + 1]; ev.push({ jenis: "dadu", p: i, dadu: s.dadu.slice() });
        if (!p.tahan) s.fase = "pilih";
        else if (s.dadu[0] === s.dadu[1]) { p.tahan = 0; ev.push({ jenis: "bebas", p: i, cara: "kembar" }); pindah(s, ev, (t + s.dadu[0] + s.dadu[1]) % N, "dadu", true); }
        else if (p.tahan > CONFIG.cobaTahan) { p.tahan = -1; if (bayar(s, ev, -1, CONFIG.keluar, "keluar")) lunas(s, ev); }
        else { p.tahan++; ev.push({ jenis: "masih-tertahan", p: i, sisa: CONFIG.cobaTahan + 1 - p.tahan }); akhir(s, ev); }
      }
    }
    else if (s.fase === "pilih") pindah(s, ev, (t + (l === L.DADU_A ? s.dadu[0] : l === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1])) % N, "dadu", true);
    else if (l === L.LEWAT) { ev.push({ jenis: "lewat", p: i, t }); akhir(s, ev); }
    else if (l === L.BELI) { p.keping -= harga(t); s.milik[t] = { p: i, t: 0, g: false }; ev.push({ jenis: "beli", p: i, t, jml: harga(t) }); cekLengkap(s, ev, t); akhir(s, ev); }
    else if (l === L.NAIK) { p.keping -= biayaBangun(t); naikkan(s, ev, t); akhir(s, ev); }
    else if (l === L.TEBUS) { p.keping -= tebusan(t); s.milik[t].g = false; ev.push({ jenis: "tebus", p: i, t }); cekLengkap(s, ev, t); akhir(s, ev); }
    else {
      if (l === L.UTANG) { p.keping += CONFIG.utang; p.utang += CONFIG.utangBalik; p.pernahUtang = true; ev.push({ jenis: "utang", p: i }); }
      else if (l >= L.JUAL) { const g = l - L.JUAL; s.milik[g].t--; p.keping += uangJual(g); ev.push({ jenis: "jual", p: i, t: g, dapat: uangJual(g), tingkat: s.milik[g].t }); }
      else { const g = l - L.GADAI; s.milik[g].g = true; p.keping += uangGadai(g); ev.push({ jenis: "gadai", p: i, t: g, dapat: uangGadai(g) }); }
      const b = s.tagih; if (bayar(s, ev, b.ke, b.jml, b.sebab)) lunas(s, ev);
    }
    return { s, ev };
  }
  function cekLengkap(s, ev, t) { if (PETAK[t].jenis === "lapak" && lengkap(s, PETAK[t].k)) ev.push({ jenis: "lengkap", p: s.milik[t].p, k: PETAK[t].k }); }

  /* ---------- lawan komputer: menaksir untung tiap pilihan dalam keping. Tidak melihat dadu berikutnya. ---------- */
  const GAYA = { mudah: { beli: .7, asal: .35, simpan: 0, lihat: 0 }, sedang: { beli: 1, asal: .08, simpan: 20, lihat: 0 }, sulit: { beli: 1.15, asal: 0, simpan: 35, lihat: .5 } };
  const sisaPutaran = (s) => Math.max(0, s.maks - s.putaran);
  // satu petak disinggahi tiap lawan kira-kira sekali tiap 8 giliran (perahu bisa memilih dadu)
  const tamu = (s) => sisaPutaran(s) * (aktif(s) - 1) / 8;
  function untungBeli(s, i, t, G) {
    const P = PETAK[t]; let u = 4 + sewa({ milik: s.milik.map((m, k) => (k === t ? { p: i, t: 0, g: false } : m)) }, t, 7) * tamu(s) * G.beli;
    if (P.jenis === "lapak") { const lain = PETAK.map((q, k) => k).filter((k) => k !== t && PETAK[k].jenis === "lapak" && PETAK[k].k === P.k).map((k) => s.milik[k]); if (lain.every((m) => m && m.p === i)) u += harga(t) * .3 * tamu(s); else if (lain.every((m) => m && m.p !== i && m.p === lain[0].p)) u += harga(t) * .2; }
    return u;
  }
  function untungNaik(s, t, G) { const m = s.milik[t]; return (sewaLapak(t, m.t + 1, false) - sewa(s, t, 7)) * tamu(s) * G.beli - biayaBangun(t) * .15; }
  function nilaiSinggah(s, i, t, G) {
    const p = s.pemain[i], P = PETAK[t], m = s.milik[t];
    if (P.jenis === "kabut") return -45;
    if (P.jenis === "iuran") return -P.bayar;
    if (P.jenis === "kabar" || P.jenis === "titipan") return 6;
    if (!DIMILIKI(t)) return 0;
    if (!m) return p.keping >= harga(t) + G.simpan ? Math.max(0, untungBeli(s, i, t, G)) : 0;
    if (m.p !== i) return -sewa(s, t, 7);
    if (m.g) return p.keping >= tebusan(t) + G.simpan ? 8 : 0;
    return P.jenis === "lapak" && m.t < 3 && p.keping >= biayaBangun(t) + G.simpan ? Math.max(0, untungNaik(s, t, G)) : 0;
  }
  function nilaiPosisi(s, i, pos, G) {
    const v = []; for (let d = 1; d <= 12; d++) v[d] = nilaiSinggah(s, i, (pos + d) % N, G);
    let x = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) x += Math.max(v[a], v[b], v[a + b]);
    return x / 36;
  }
  function pikir(s, tingkat) {
    const G = typeof tingkat === "object" ? tingkat : GAYA[tingkat] || GAYA.sedang, pil = sah(s), i = s.giliran, p = s.pemain[i], t = p.pos;
    if (s.fase === "lempar") {
      if (!p.tahan) return lemparan(s);
      if (pil.includes(L.KARTU_TAHAN)) return L.KARTU_TAHAN;
      // papan masih banyak kosong: cepat keluar supaya bisa belanja. Sudah penuh lapak orang: diam di Air Surut lebih aman.
      const kosong = s.milik.filter((m, k) => !m && DIMILIKI(k)).length;
      if (pil.includes(L.BAYAR_TAHAN) && (pil.length < 3 || (kosong > 6 && p.keping >= CONFIG.keluar + G.simpan))) return L.BAYAR_TAHAN;
      return lemparan(s);
    }
    if (pil.length < 2) return pil[0];
    if (G.asal && s.fase !== "kurang" && aduk(s.acak, 5) / 4294967296 < G.asal) return pil[aduk(s.acak, 6) % pil.length];
    if (s.fase === "pilih") {
      let top = pil[0], nt = -Infinity;
      pil.forEach((l) => { const d = l === L.DADU_A ? s.dadu[0] : l === L.DADU_B ? s.dadu[1] : s.dadu[0] + s.dadu[1], pos = (t + d) % N, n = nilaiSinggah(s, i, pos, G) + (pos < t ? CONFIG.upah : 0) + d * .2 + (G.lihat ? G.lihat * nilaiPosisi(s, i, pos, G) : 0); if (n > nt) { nt = n; top = l; } });
      return top;
    }
    if (s.fase === "kurang") {
      if (pil.includes(L.UTANG) && p.keping + CONFIG.utang >= s.tagih.jml) return L.UTANG;
      const dapat = (l) => (l >= L.JUAL ? uangJual(l - L.JUAL) : uangGadai(l - L.GADAI)), g = pil.filter((l) => l !== L.UTANG).sort((a, b) => (a >= L.JUAL) - (b >= L.JUAL) || dapat(a) - dapat(b));
      if (!g.length) return L.UTANG;
      return g.find((l) => p.keping + dapat(l) >= s.tagih.jml) || (pil.includes(L.UTANG) ? L.UTANG : g[g.length - 1]);
    }
    if (s.fase === "beli") return p.keping >= harga(t) + G.simpan && untungBeli(s, i, t, G) > 0 ? L.BELI : L.LEWAT;
    const m = s.milik[t];
    return p.keping >= (m.g ? tebusan(t) : biayaBangun(t)) + G.simpan && (m.g || untungNaik(s, t, G) > 0) ? pil[1] : L.LEWAT;
  }

  /* ---------- simpanan: benih + langkah, diputar ulang. Rusak, diubah, atau dadu palsu = null. ---------- */
  function keSimpanan(s) { return { v: 1, klasik: 1, benih: s.benih, n: s.n, mode: s.mode, panjang: s.panjang ? 1 : 0, langkah: s.langkah }; }
  function dariSimpanan(d) {
    try {
      if (!d || d.v !== 1 || d.klasik !== 1 || !Array.isArray(d.langkah) || d.langkah.length > 6000) return null;
      let s = mulai(d.benih, d.n, d.mode, d.panjang === 1); for (const l of d.langkah) { if (s.fase === "lempar" && l <= 36 && l !== lemparan(s)) return null; s = jalankan(s, l).s; }
      return s;
    } catch (e) { return null; }
  }

  /* ---------- main online lewat ../game-bersama/daring-ramai.js: bentuknya sama dengan daring() di inti.js. Hanya mode putaran. ---------- */
  function daduAcak() { const b = new Uint8Array(1); do globalThis.crypto.getRandomValues(b); while (b[0] >= 252); return 1 + (b[0] % 36); }
  const benihAcak = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  const OTOMATIS = { beli: 1, asal: 0, simpan: 20, lihat: 0 };
  const LAMA = { dadu: 1200, beli: 1100, naik: 1100, tebus: 900, gadai: 600, jual: 600, utang: 500, mampir: 200, bayar: 900, kartu: 3400, lengkap: 1350, upah: 500, tertahan: 1500, bebas: 700, "masih-tertahan": 700, bangkrut: 2200, putaran: 300, gratis: 550, "belum-cukup": 550 };
  function daring() {
    let ev = [];
    return {
      mulai: (n) => ({ fase: "siap", n, giliran: 0, tamat: false }), giliran: (s) => (s.tamat ? -1 : s.giliran),
      langkah: (s, l) => { if (s.fase === "siap") { ev = []; return mulai(l, s.n, "putaran"); } const h = jalankan(s, l); ev = h.ev; return h.s; },
      niat: (s, x) => (s.fase === "siap" ? (x === "mulai" ? benihAcak() : null) : x === "lempar" ? (s.fase === "lempar" && sah(s).includes(1) ? daduAcak() : null) : x > 36 && sah(s).includes(x) ? x : null),
      otomatis: (s) => { if (s.fase === "siap") return benihAcak(); const l = pikir(s, OTOMATIS); return s.fase === "lempar" && l <= 36 ? daduAcak() : l; },
      jeda: () => ev.reduce((x, e) => x + (e.jenis === "jalan" ? 300 + 160 * ((e.ke - e.dari + N) % N) : LAMA[e.jenis] || 50), 400),
    };
  }

  const api = { CONFIG, PUTARAN, MODE, N, AIR_SURUT, PETAK, KELOMPOK, TINGKAT, KABAR, TITIPAN, L, GAYA, DIMILIKI, mulai, lemparan, sah, jalankan, harga, biayaBangun, uangJual, uangGadai, tebusan, lengkap, sewa, sewaLapak, nilaiPetak, kekayaan, peringkat, aktif, pikir, keSimpanan, dariSimpanan, daring };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.JuraganKlasik = api;
})(typeof window !== "undefined" ? window : globalThis);
