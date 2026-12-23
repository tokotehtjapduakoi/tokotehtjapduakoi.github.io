/* Sudoku Teh: aturan murni, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_sudoku_inti.mjs).
   Papan 9 x 9, nomor kotak 0..80 (baris * 9 + kolom), isi 0 = kosong. Tiap baris, kolom, dan kotak 3 x 3 berisi 1..9 sekali.
   Teka-teki dibuat dari benih (angka) supaya bisa diulang di uji, dan selalu punya tepat satu jawaban. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Waktu dan skor tidak pernah ditukar poin atau uang.
  // tingkat = jumlah angka bawaan.
  // shortcut: tingkat hanya dari jumlah angka bawaan, bukan dari teknik yang dibutuhkan; ganti ke penilai teknik kalau "Sulit" terasa tidak rata.
  const CONFIG = { hadiah: false, tingkat: { mudah: 40, sedang: 32, sulit: 26 } };

  const baris = (i) => Math.floor(i / 9), kolom = (i) => i % 9, kotak = (i) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
  // sembilan kotak sebuah baris (jenis 0), kolom (1), atau kotak besar (2)
  function unit(jenis, k) {
    const out = [];
    for (let j = 0; j < 9; j++) out.push(jenis === 0 ? k * 9 + j : jenis === 1 ? j * 9 + k : (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + (j % 3));
    return out;
  }
  const TEMAN = [];
  for (let i = 0; i < 81; i++) {
    const s = new Set([...unit(0, baris(i)), ...unit(1, kolom(i)), ...unit(2, kotak(i))]); s.delete(i); TEMAN.push([...s]);
  }

  // pengacak dari benih (mulberry32)
  function acak(benih) {
    let a = benih >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function kocok(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // Cari jawaban sampai `batas` buah. { n: jumlah yang ditemukan (maks batas), solusi: jawaban pertama atau null }.
  // rnd diisi = urutan calon diacak (untuk membuat papan penuh).
  function pecahkan(awal, batas, rnd) {
    const g = awal.slice(), rb = new Array(9).fill(0), cb = new Array(9).fill(0), bb = new Array(9).fill(0);
    for (let i = 0; i < 81; i++) {
      const v = g[i]; if (!v) continue;
      const bit = 1 << (v - 1), r = baris(i), c = kolom(i), b = kotak(i);
      if ((rb[r] | cb[c] | bb[b]) & bit) return { n: 0, solusi: null };
      rb[r] |= bit; cb[c] |= bit; bb[b] |= bit;
    }
    let n = 0, solusi = null;
    (function cari() {
      let min = 10, di = -1, dm = 0;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const m = 511 & ~(rb[baris(i)] | cb[kolom(i)] | bb[kotak(i)]);
        let k = 0; for (let x = m; x; x &= x - 1) k++;
        if (k < min) { min = k; di = i; dm = m; if (k <= 1) break; }
      }
      if (di < 0) { n++; if (!solusi) solusi = g.slice(); return; }
      if (!min) return;
      const calon = []; for (let v = 1; v <= 9; v++) if (dm & (1 << (v - 1))) calon.push(v);
      if (rnd) kocok(calon, rnd);
      const r = baris(di), c = kolom(di), b = kotak(di);
      for (const v of calon) {
        const bit = 1 << (v - 1);
        g[di] = v; rb[r] |= bit; cb[c] |= bit; bb[b] |= bit;
        cari();
        g[di] = 0; rb[r] &= ~bit; cb[c] &= ~bit; bb[b] &= ~bit;
        if (n >= batas) return;
      }
    })();
    return { n, solusi };
  }

  // Papan penuh acak, lalu angka dicabut satu per satu selama jawabannya tetap tunggal, sampai tersisa sejumlah angka tingkat itu.
  function buat(tingkat, benih) {
    const sisaMau = CONFIG.tingkat[tingkat]; if (!sisaMau) throw new Error("Tingkat tidak dikenal");
    const rnd = acak(benih), solusi = pecahkan(new Array(81).fill(0), 1, rnd).solusi, awal = solusi.slice();
    let sisa = 81;
    for (const i of kocok([...Array(81).keys()], rnd)) {
      if (sisa <= sisaMau) break;
      const v = awal[i]; awal[i] = 0;
      if (pecahkan(awal, 2).n === 1) sisa--; else awal[i] = v;
    }
    return { awal, solusi };
  }
  function dariPapan(tingkat, awal, solusi) {
    return { tingkat, awal: awal.slice(), solusi: solusi.slice(), isi: awal.slice(), catatan: new Array(81).fill(0), salah: 0, petunjuk: 0, detik: 0, riwayat: [] };
  }
  function baru(tingkat, benih) { const p = buat(tingkat, benih); return dariPapan(tingkat, p.awal, p.solusi); }
  function ulang(s) { return dariPapan(s.tingkat, s.awal, s.solusi); }

  const kotakSah = (i) => Number.isInteger(i) && i >= 0 && i < 81;
  const angkaSah = (v) => Number.isInteger(v) && v >= 1 && v <= 9;
  function selesai(s) { for (let i = 0; i < 81; i++) if (s.isi[i] !== s.solusi[i]) return false; return true; }
  function kosong(s) { let n = 0; for (let i = 0; i < 81; i++) if (s.isi[i] !== s.solusi[i]) n++; return n; }
  // baris/kolom/kotak besar yang memuat kotak i dan sudah terisi benar semua: [[jenis, nomor], ...]
  function lengkap(s, i) {
    return [[0, baris(i)], [1, kolom(i)], [2, kotak(i)]].filter((u) => unit(u[0], u[1]).every((j) => s.isi[j] === s.solusi[j]));
  }
  // kotak yang angkanya kembar dengan kotak lain di baris, kolom, atau kotak besarnya
  function bentrok(isi) {
    const out = new Set();
    for (let i = 0; i < 81; i++) if (isi[i] && TEMAN[i].some((j) => isi[j] === isi[i])) out.add(i);
    return out;
  }
  // berapa kali tiap angka sudah terpasang benar (indeks 1..9)
  function terpasang(s) { const n = new Array(10).fill(0); for (let i = 0; i < 81; i++) if (s.isi[i] && s.isi[i] === s.solusi[i]) n[s.isi[i]]++; return n; }

  function pasang(s, i, v) {
    const teman = [], bit = 1 << (v - 1), benar = v === s.solusi[i];
    if (benar) for (const j of TEMAN[i]) if (s.catatan[j] & bit) { teman.push([j, s.catatan[j]]); }
    s.riwayat.push({ i, isi: s.isi[i], cat: s.catatan[i], teman });
    s.isi[i] = v; s.catatan[i] = 0;
    teman.forEach((t) => { s.catatan[t[0]] &= ~bit; }); // angka yang sudah pasti dicoret dari catatan sebaris/sekolom/sekotak
    return benar;
  }
  const GAGAL = { ok: false, benar: false, lengkap: [], selesai: false };
  function isi(s, i, v) {
    if (!kotakSah(i) || !angkaSah(v) || s.awal[i] || s.isi[i] === v || selesai(s)) return GAGAL;
    const benar = pasang(s, i, v);
    if (!benar) s.salah++;
    return { ok: true, benar, lengkap: benar ? lengkap(s, i) : [], selesai: selesai(s) };
  }
  function hapus(s, i) {
    if (!kotakSah(i) || s.awal[i] || (!s.isi[i] && !s.catatan[i]) || selesai(s)) return false;
    s.riwayat.push({ i, isi: s.isi[i], cat: s.catatan[i], teman: [] });
    s.isi[i] = 0; s.catatan[i] = 0; return true;
  }
  // angka kecil di kotak kosong: ketuk lagi = hilang
  function catat(s, i, v) {
    if (!kotakSah(i) || !angkaSah(v) || s.awal[i] || s.isi[i] || selesai(s)) return false;
    s.riwayat.push({ i, isi: 0, cat: s.catatan[i], teman: [] });
    s.catatan[i] ^= 1 << (v - 1); return true;
  }
  // Batalkan satu tindakan terakhir. Hitungan salah dan petunjuk tidak ikut turun. Mengembalikan nomor kotaknya, atau -1.
  function urungkan(s) {
    if (!s.riwayat.length || selesai(s)) return -1;
    const h = s.riwayat.pop();
    s.isi[h.i] = h.isi; s.catatan[h.i] = h.cat; h.teman.forEach((t) => { s.catatan[t[0]] = t[1]; });
    return h.i;
  }
  // Isi satu kotak dengan jawaban: kotak i kalau belum benar, kalau tidak kotak pertama yang belum benar.
  function petunjuk(s, i) {
    if (selesai(s)) return Object.assign({ i: -1 }, GAGAL);
    if (!kotakSah(i) || s.isi[i] === s.solusi[i]) { i = 0; while (s.isi[i] === s.solusi[i]) i++; }
    pasang(s, i, s.solusi[i]); s.petunjuk++;
    return { ok: true, benar: true, i, lengkap: lengkap(s, i), selesai: selesai(s) };
  }

  /* ---------- simpanan ---------- */
  function simpanan(s) {
    return { v: 1, tingkat: s.tingkat, awal: s.awal.join(""), isi: s.isi.join(""), catatan: s.catatan.slice(), salah: s.salah, petunjuk: s.petunjuk, detik: s.detik };
  }
  // Simpanan dari HP tidak dipercaya: bentuk dicek, jawaban dihitung ulang dari angka bawaan (harus tunggal). Rusak atau diubah = null.
  function dariSimpanan(d) {
    const hitung = (x) => Number.isInteger(x) && x >= 0 && x <= 999999;
    if (!d || d.v !== 1 || !Object.prototype.hasOwnProperty.call(CONFIG.tingkat, d.tingkat)) return null;
    if (typeof d.awal !== "string" || typeof d.isi !== "string" || !/^[0-9]{81}$/.test(d.awal) || !/^[0-9]{81}$/.test(d.isi)) return null;
    if (!Array.isArray(d.catatan) || d.catatan.length !== 81 || !hitung(d.salah) || !hitung(d.petunjuk) || !hitung(d.detik)) return null;
    const awal = [...d.awal].map(Number), isiS = [...d.isi].map(Number);
    if (awal.filter(Boolean).length < 17) return null; // di bawah 17 angka bawaan tidak mungkin tunggal
    for (let i = 0; i < 81; i++) {
      const c = d.catatan[i];
      if (!Number.isInteger(c) || c < 0 || c > 511 || (awal[i] && isiS[i] !== awal[i]) || (isiS[i] && c)) return null;
    }
    const p = pecahkan(awal, 2); if (p.n !== 1) return null;
    const s = dariPapan(d.tingkat, awal, p.solusi);
    s.isi = isiS; s.catatan = d.catatan.slice(); s.salah = d.salah; s.petunjuk = d.petunjuk; s.detik = d.detik;
    return s;
  }

  const api = { CONFIG, TEMAN, baris, kolom, kotak, unit, acak, pecahkan, buat, baru, ulang, isi, hapus, catat, urungkan, petunjuk,
    selesai, kosong, lengkap, bentrok, terpasang, simpanan, dariSimpanan };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SudokuInti = api;
})(typeof window !== "undefined" ? window : globalThis);
