/* Empat Sejajar Teh: aturan murni + lawan komputer, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_empat_inti.mjs).
   Aturan: nampan 7 kolom x 6 baris. Bergantian menjatuhkan satu cup ke sebuah kolom; cup turun ke tempat kosong paling bawah.
   Empat cup sewarna sejajar (mendatar, tegak, miring) = menang. Nampan penuh tanpa empat sejajar = seri.
   Nomor petak: baris * 7 + kolom, baris 0 = paling atas. Langkah disimpan sebagai daftar nomor kolom. */
(function (root) {
  "use strict";
  const K = 7, B = 6, N = K * B;
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, kolom: K, baris: B, dalam: 5 };
  const ARAH = [[0, 1], [1, 0], [1, 1], [1, -1]];
  // semua jendela empat petak sejajar (69 buah), untuk menilai papan
  const JENDELA = [];
  for (let r = 0; r < B; r++) for (let c = 0; c < K; c++) for (const [dr, dc] of ARAH) {
    const rr = r + 3 * dr, cc = c + 3 * dc;
    if (rr < B && cc >= 0 && cc < K) JENDELA.push([0, 1, 2, 3].map((i) => (r + i * dr) * K + c + i * dc));
  }

  function baru(pertama) {
    pertama = pertama === 2 ? 2 : 1;
    return { papan: new Array(N).fill(0), tinggi: new Array(K).fill(0), pertama, giliran: pertama, langkah: [], selesai: false, pemenang: 0, garis: [] };
  }
  // petak-petak sewarna yang sejajar empat atau lebih lewat petak i (kosong = tidak ada)
  function garisDi(papan, i) {
    const p = papan[i], r0 = Math.floor(i / K), c0 = i % K, out = new Set();
    if (!p) return [];
    for (const [dr, dc] of ARAH) {
      const g = [i];
      for (const t of [1, -1]) for (let r = r0 + t * dr, c = c0 + t * dc; r >= 0 && r < B && c >= 0 && c < K && papan[r * K + c] === p; r += t * dr, c += t * dc) g.push(r * K + c);
      if (g.length >= 4) g.forEach((x) => out.add(x));
    }
    return [...out].sort((a, b) => a - b);
  }
  function jatuh(s, c) {
    if (s.selesai || !Number.isInteger(c) || c < 0 || c >= K || s.tinggi[c] >= B) return { ok: false, garis: [], selesai: s.selesai };
    const p = s.giliran, r = B - 1 - s.tinggi[c], i = r * K + c;
    s.papan[i] = p; s.tinggi[c]++; s.langkah.push(c);
    const g = garisDi(s.papan, i);
    if (g.length) { s.selesai = true; s.pemenang = p; s.garis = g; }
    else if (s.langkah.length === N) s.selesai = true;
    else s.giliran = 3 - p;
    return { ok: true, pemain: p, kolom: c, baris: r, petak: i, garis: g, selesai: s.selesai };
  }
  // Bangun ulang dari daftar kolom (lanjut setelah muat ulang, urungkan). Daftar rusak atau diubah = null.
  function dariLangkah(pertama, langkah) {
    if ((pertama !== 1 && pertama !== 2) || !Array.isArray(langkah) || langkah.length > N) return null;
    const s = baru(pertama);
    for (const c of langkah) if (!jatuh(s, c).ok) return null;
    return s;
  }
  function olehLangkah(s, j) { return j % 2 === 0 ? s.pertama : 3 - s.pertama; }
  // Batalkan langkah terakhir. Dengan "aku": buang dulu langkah lawan di ujung, lalu satu langkahku (kembali ke giliranku).
  function urungkan(s, aku) {
    const L = s.langkah.slice();
    if (aku) while (L.length && olehLangkah(s, L.length - 1) !== aku) L.pop();
    if (!L.length) return null;
    L.pop();
    return dariLangkah(s.pertama, L);
  }

  /* ---------- lawan komputer ---------- */
  const URUT = [3, 2, 4, 1, 5, 0, 6], BOBOT = [0, 1, 6, 40, 0];
  function sejajar(papan, i) {
    const p = papan[i], r0 = Math.floor(i / K), c0 = i % K;
    for (let a = 0; a < 4; a++) {
      const dr = ARAH[a][0], dc = ARAH[a][1]; let n = 1;
      for (let r = r0 + dr, c = c0 + dc; r < B && c >= 0 && c < K && papan[r * K + c] === p; r += dr, c += dc) n++;
      for (let r = r0 - dr, c = c0 - dc; r >= 0 && c >= 0 && c < K && papan[r * K + c] === p; r -= dr, c -= dc) n++;
      if (n >= 4) return true;
    }
    return false;
  }
  // nilai papan dari sisi pemain p: jendela yang masih terbuka + kolom tengah
  function nilai(papan, p) {
    let n = 0;
    for (let j = 0; j < JENDELA.length; j++) {
      const w = JENDELA[j]; let a = 0, b = 0;
      for (let x = 0; x < 4; x++) { const v = papan[w[x]]; if (v === p) a++; else if (v) b++; }
      if (!b) n += BOBOT[a]; else if (!a) n -= BOBOT[b];
    }
    for (let r = 0; r < B; r++) { const v = papan[r * K + 3]; if (v === p) n += 3; else if (v) n -= 3; }
    return n;
  }
  // nilai setelah p menaruh di kolom c, dilihat dari sisi p (pencarian dangkal dengan pemangkasan)
  function coba(papan, tinggi, p, c, dalam, a, b) {
    const i = (B - 1 - tinggi[c]) * K + c; let v;
    papan[i] = p; tinggi[c]++;
    if (sejajar(papan, i)) v = 100000 + dalam;
    else if (dalam <= 1) v = nilai(papan, p);
    else v = -cari(papan, tinggi, 3 - p, dalam - 1, -b, -a);
    papan[i] = 0; tinggi[c]--;
    return v;
  }
  function cari(papan, tinggi, p, dalam, a, b) {
    let best = -Infinity;
    for (let k = 0; k < K; k++) {
      const c = URUT[k]; if (tinggi[c] >= B) continue;
      const v = coba(papan, tinggi, p, c, dalam, a, b);
      if (v > best) best = v;
      if (best > a) a = best;
      if (a >= b) break;
    }
    return best === -Infinity ? 0 : best; // nampan penuh = seri
  }
  // Mudah: ambil kemenangan langsung, tutup kemenangan langsung lawan, selain itu acak.
  // Sedang: melihat CONFIG.dalam langkah ke depan; nilai sama dipilih acak supaya tidak selalu sama.
  function langkahKomputer(s, tingkat, acak) {
    acak = acak || Math.random;
    const bebas = URUT.filter((c) => s.tinggi[c] < B);
    if (s.selesai || !bebas.length) return -1;
    const pilih = (arr) => arr[Math.floor(acak() * arr.length)];
    const p = s.giliran, papan = s.papan.slice(), tinggi = s.tinggi.slice();
    if (tingkat === "mudah") {
      const menang = bebas.filter((c) => coba(papan, tinggi, p, c, 1, 0, 0) >= 100000);
      if (menang.length) return pilih(menang);
      const tutup = bebas.filter((c) => coba(papan, tinggi, 3 - p, c, 1, 0, 0) >= 100000);
      return pilih(tutup.length ? tutup : bebas);
    }
    let terbaik = [], maks = -Infinity;
    for (const c of bebas) {
      const v = coba(papan, tinggi, p, c, CONFIG.dalam, -Infinity, Infinity);
      if (v > maks) { maks = v; terbaik = [c]; } else if (v === maks) terbaik.push(c);
    }
    return pilih(terbaik);
  }

  const api = { CONFIG, JENDELA, baru, garisDi, jatuh, dariLangkah, olehLangkah, urungkan, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EmpatInti = api;
})(typeof window !== "undefined" ? window : globalThis);
