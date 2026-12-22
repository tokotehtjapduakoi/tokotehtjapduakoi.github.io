/* Pasangan Koi: aturan permainan saja (tanpa DOM). Dipakai halaman (window.PsgInti) dan uji Node (_uji/test_pasangan_inti.mjs).
   Status permainan = objek polos (bisa JSON.stringify ke localStorage lalu dilanjutkan). */
(function (root) {
  "use strict";
  // 12 koi Kolam Koi (sama dengan CARDS di kolam/app.js; tanpa kartu rahasia)
  const KOI = [
    { id: "kohaku", nm: "Kohaku", t: "R" }, { id: "showa", nm: "Showa", t: "R" }, { id: "sanke", nm: "Sanke", t: "R" },
    { id: "asagi", nm: "Asagi", t: "R" }, { id: "ogon", nm: "Ogon", t: "R" }, { id: "tancho", nm: "Tancho", t: "R" },
    { id: "api", nm: "Koi Api", t: "SR" }, { id: "listrik", nm: "Koi Listrik", t: "SR" }, { id: "air", nm: "Koi Air", t: "SR" },
    { id: "batu", nm: "Koi Batu", t: "SR" }, { id: "bulan", nm: "Koi Bulan", t: "UR" }, { id: "matahari", nm: "Koi Matahari", t: "UR" },
  ];
  // ingat: peluang komputer masih ingat satu kartu yang pernah terbuka. waktu: batas detik (bila dipilih).
  const LEVEL = {
    mudah: { nama: "Mudah", kol: 4, bar: 3, pasang: 6, intip: 1500, ingat: 0.5, waktu: 60 },
    sedang: { nama: "Sedang", kol: 4, bar: 4, pasang: 8, intip: 0, ingat: 0.75, waktu: 100 },
    sulit: { nama: "Sulit", kol: 4, bar: 6, pasang: 12, intip: 0, ingat: 0.95, waktu: 180 },
  };

  // Angka acak 0..n-1 dari crypto, tanpa bias modulo (sisa di ujung rentang ditolak).
  function acakAngka(n) {
    const c = root.crypto || (typeof globalThis !== "undefined" && globalThis.crypto), u = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
    do c.getRandomValues(u); while (u[0] >= lim);
    return u[0] % n;
  }
  // Fisher–Yates. rand() [0,1) hanya untuk uji yang bisa diulang; tanpa rand pakai crypto.
  function kocok(a, rand) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand ? Math.floor(rand() * (i + 1)) : acakAngka(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function baru(o) {
    const L = LEVEL[o.level], pilih = kocok(KOI.map((k) => k.id), o.rand).slice(0, L.pasang);
    const ids = kocok(pilih.concat(pilih), o.rand);
    return {
      level: o.level, mode: o.mode, batas: !!o.batas, kartu: ids.map((id) => ({ id, buka: false, ambil: false, oleh: -1 })),
      terbuka: [], kunci: false, giliran: 0, skor: [0, 0], langkah: 0, kombo: 0, komboMaks: 0, petunjuk: 0, lihat: [], selesai: false, detik: 0,
    };
  }

  // Buka satu kartu. hasil: "ditolak" | "satu" | "cocok" | "salah" (dua kartu salah tetap terbuka, kunci=true sampai tutup()).
  function balik(s, i) {
    const k = s.kartu[i];
    if (s.selesai || s.kunci || !k || k.buka || k.ambil || s.terbuka.length >= 2) return { hasil: "ditolak" };
    k.buka = true; s.terbuka.push(i);
    if (!s.lihat.includes(i)) s.lihat.push(i);
    if (s.terbuka.length === 1) return { hasil: "satu" };
    const [a, b] = s.terbuka;
    s.langkah++;
    if (s.kartu[a].id === s.kartu[b].id) {
      for (const j of [a, b]) Object.assign(s.kartu[j], { buka: false, ambil: true, oleh: s.giliran });
      s.skor[s.giliran]++; s.kombo++; s.komboMaks = Math.max(s.komboMaks, s.kombo);
      s.lihat = s.lihat.filter((j) => j !== a && j !== b); s.terbuka = [];
      s.selesai = s.kartu.every((x) => x.ambil);
      return { hasil: "cocok", a, b };
    }
    s.kombo = 0; s.kunci = true;
    return { hasil: "salah", a, b };
  }
  // Tutup dua kartu yang salah; bila ada dua pemain, giliran pindah.
  function tutup(s) {
    for (const j of s.terbuka) s.kartu[j].buka = false;
    s.terbuka = []; s.kunci = false;
    if (s.mode !== "sendiri") s.giliran = 1 - s.giliran;
  }

  const pemenang = (s) => (s.skor[0] === s.skor[1] ? -1 : s.skor[0] > s.skor[1] ? 0 : 1);
  function bintang(level, langkah, petunjuk) {
    const n = LEVEL[level].pasang, b = langkah <= Math.ceil(n * 1.5) ? 3 : langkah <= Math.floor(n * 2.4) ? 2 : 1;
    return Math.max(1, b - (petunjuk || 0));
  }
  const waktuHabis = (o, detik) => !!o.batas && detik >= LEVEL[o.level].waktu;

  function kelompok(s) {
    const by = {};
    s.kartu.forEach((k, i) => { if (!k.ambil) (by[k.id] = by[k.id] || []).push(i); });
    return Object.values(by);
  }
  // Petunjuk: pasangan yang paling "pantas diingat" (dua-duanya pernah terlihat, lalu satu, lalu mana saja).
  function petunjuk(s) {
    const n = (p) => p.filter((i) => s.lihat.includes(i)).length;
    const p = kelompok(s).sort((x, y) => n(y) - n(x))[0];
    if (p) s.petunjuk++;
    return p || [];
  }

  // Komputer: tiap kartu yang pernah terbuka diingat dengan peluang LEVEL.ingat (diundi setiap memilih).
  function pilihKomputer(s, rand) {
    rand = rand || (() => acakAngka(1e6) / 1e6);
    const p = LEVEL[s.level].ingat, tutupan = [];
    s.kartu.forEach((k, i) => { if (!k.buka && !k.ambil) tutupan.push(i); });
    const ingat = s.lihat.filter((i) => !s.kartu[i].ambil && rand() < p);
    if (s.terbuka.length === 1) {
      const a = s.terbuka[0], j = ingat.find((i) => i !== a && s.kartu[i].id === s.kartu[a].id && !s.kartu[i].buka);
      if (j !== undefined) return j;
    } else {
      for (const i of ingat) {
        const j = ingat.find((x) => x !== i && s.kartu[x].id === s.kartu[i].id);
        if (j !== undefined && !s.kartu[i].buka) return i;
      }
    }
    const asing = tutupan.filter((i) => !ingat.includes(i)), dari = asing.length ? asing : tutupan;
    return dari[Math.floor(rand() * dari.length)];
  }

  const api = { KOI, LEVEL, acakAngka, kocok, baru, balik, tutup, pemenang, bintang, waktuHabis, petunjuk, pilihKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PsgInti = api;
})(typeof window !== "undefined" ? window : globalThis);
