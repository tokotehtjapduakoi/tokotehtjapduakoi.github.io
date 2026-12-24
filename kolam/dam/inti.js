/* Dam Koi (dam / checkers 8x8): aturan murni + lawan komputer, tanpa DOM. Dipakai halaman dan uji Node (_uji/test_dam_inti.mjs).
   Aturan: 12 bidak per pemain di petak gelap. Bidak biasa jalan serong MAJU satu petak dan makan dengan melompati lawan (maju).
   Makan WAJIB; makan beruntun dilanjutkan bidak yang sama. Sampai baris ujung = Raja (jalan dan makan maju-mundur, tetap satu petak);
   bidak yang baru naik Raja berhenti di situ. Kalah bila bidak habis atau tidak bisa jalan. Seri bila 40 langkah berturut-turut
   tanpa makan dan tanpa bidak biasa maju.
   Petak = baris*8 + kolom (baris 0 di atas). Pemain 1 di bawah (maju = baris berkurang) dan jalan duluan. Isi petak: 0 kosong,
   1/2 bidak biasa pemain 1/2, 3/4 Raja pemain 1/2. Satu langkah disimpan sebagai dari*64 + ke. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Skor tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, batasSepi: 40 };
  const ARAH = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const pemilik = (v) => (v ? (v & 1 ? 1 : 2) : 0);
  const raja = (v) => v > 2;

  function baru() {
    const papan = new Array(64).fill(0);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) & 1) papan[r * 8 + c] = r < 3 ? 2 : r > 4 ? 1 : 0;
    return { papan, giliran: 1, rantai: -1, sepi: 0, langkah: [], oleh: [], selesai: false, pemenang: 0, sebab: "" };
  }
  function hitung(b) { const n = [0, 0, 0]; for (const v of b) if (v) n[pemilik(v)]++; return n; }

  function dariPetak(b, sq, lompat, out) {
    const v = b[sq], p = pemilik(v), r = sq >> 3, c = sq & 7;
    for (const [dr, dc] of ARAH) {
      if (!raja(v) && dr !== (p === 1 ? -1 : 1)) continue;
      const r1 = r + dr, c1 = c + dc;
      if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
      const t = b[r1 * 8 + c1];
      if (!lompat) { if (!t) out.push({ dari: sq, ke: r1 * 8 + c1, makan: -1 }); continue; }
      const r2 = r1 + dr, c2 = c1 + dc;
      if (t && pemilik(t) !== p && r2 >= 0 && r2 <= 7 && c2 >= 0 && c2 <= 7 && !b[r2 * 8 + c2]) out.push({ dari: sq, ke: r2 * 8 + c2, makan: r1 * 8 + c1 });
    }
  }
  // Semua langkah sah pemain p. Ada yang bisa makan = hanya langkah makan (wajib). rantai >= 0 = hanya bidak itu, hanya makan.
  function gerak(b, p, rantai) {
    const out = [];
    if (rantai >= 0) { dariPetak(b, rantai, true, out); return out; }
    for (let sq = 0; sq < 64; sq++) if (pemilik(b[sq]) === p) dariPetak(b, sq, true, out);
    if (out.length) return out;
    for (let sq = 0; sq < 64; sq++) if (pemilik(b[sq]) === p) dariPetak(b, sq, false, out);
    return out;
  }
  // Terapkan satu langkah pada papan (diubah di tempat). lagi = bidak yang sama masih bisa makan.
  function terap(b, m) {
    const v = b[m.dari], p = pemilik(v);
    b[m.dari] = 0; if (m.makan >= 0) b[m.makan] = 0;
    const naik = !raja(v) && (m.ke >> 3) === (p === 1 ? 0 : 7);
    b[m.ke] = naik ? v + 2 : v;
    let lagi = false;
    if (m.makan >= 0 && !naik) { const o = []; dariPetak(b, m.ke, true, o); lagi = o.length > 0; }
    return { naik, lagi };
  }

  function langkahSah(s) { return s.selesai ? [] : gerak(s.papan, s.giliran, s.rantai); }
  function jalan(s, dari, ke) {
    const m = langkahSah(s).find((x) => x.dari === dari && x.ke === ke);
    if (!m) return { ok: false };
    const p = s.giliran, v = s.papan[dari], h = terap(s.papan, m);
    s.langkah.push(dari * 64 + ke); s.oleh.push(p);
    s.sepi = m.makan >= 0 || !raja(v) ? 0 : s.sepi + 1;
    if (h.lagi) s.rantai = ke;
    else {
      s.rantai = -1; s.giliran = 3 - p;
      if (!gerak(s.papan, s.giliran, -1).length) { s.selesai = true; s.pemenang = p; s.sebab = hitung(s.papan)[3 - p] ? "buntu" : "habis"; }
      else if (s.sepi >= CONFIG.batasSepi) { s.selesai = true; s.pemenang = 0; s.sebab = "seri"; }
    }
    return { ok: true, pemain: p, dari, ke, makan: m.makan, naik: h.naik, lagi: h.lagi, selesai: s.selesai };
  }

  // Bangun ulang dari daftar langkah (lanjut setelah muat ulang, urungkan). Daftar rusak atau diubah = null.
  function dariLangkah(langkah) {
    if (!Array.isArray(langkah) || langkah.length > 4000) return null;
    const s = baru();
    for (const x of langkah) if (!Number.isInteger(x) || x < 0 || x > 4095 || !jalan(s, x >> 6, x & 63).ok) return null;
    return s;
  }
  // Main jarak jauh: isi pesan teman tidak dipercaya. Satu langkah (dari*64 + ke) hanya diterima saat giliran dia dan kalau sah.
  function langkahTeman(s, x, aku) {
    if (!Number.isInteger(x) || s.giliran === aku) return null;
    return langkahSah(s).find((m) => m.dari * 64 + m.ke === x) || null;
  }
  // Daftar langkah teman: harus sah, lebih panjang, dan meneruskan daftarku (yang sudah terjadi tidak boleh berubah). Selain itu null.
  function teruskan(s, daftar) {
    const t = dariLangkah(daftar);
    return t && t.langkah.length > s.langkah.length && s.langkah.every((x, i) => t.langkah[i] === x) ? t : null;
  }
  // Batalkan satu giliran penuh (makan beruntun ikut batal). Dengan "aku": buang dulu balasan lawan, jadi kembali ke giliranku.
  function urungkan(s, aku) {
    const L = s.langkah.slice(), O = s.oleh.slice();
    if (aku) while (O.length && O[O.length - 1] !== aku) { O.pop(); L.pop(); }
    if (!L.length) return null;
    const p = O[O.length - 1];
    while (O.length && O[O.length - 1] === p) { O.pop(); L.pop(); }
    return dariLangkah(L);
  }

  /* ---------- lawan komputer ---------- */
  // Nilai papan, positif = baik untuk pemain 1: bidak 100, Raja 175, makin maju makin mahal, penjaga baris belakang, petak tengah.
  function nilai(b) {
    let n = 0;
    for (let sq = 0; sq < 64; sq++) {
      const v = b[sq]; if (!v) continue;
      const r = sq >> 3, c = sq & 7, p = pemilik(v);
      let x = raja(v) ? 175 : 100 + (p === 1 ? 7 - r : r) * 4 + ((p === 1 ? r === 7 : r === 0) ? 8 : 0);
      if (c >= 2 && c <= 5 && r >= 2 && r <= 5) x += 4;
      n += p === 1 ? x : -x;
    }
    return n;
  }
  // Minimax alfa-beta. Satu lapis = satu giliran (makan beruntun tidak mengurangi lapis); di dasar, makan wajib tetap diteruskan.
  function cari(b, p, rantai, dalam, a, be) {
    const ms = gerak(b, p, rantai);
    if (!ms.length) return p === 1 ? -10000 - dalam : 10000 + dalam;
    if (dalam <= 0 && ms[0].makan < 0) return nilai(b);
    let terbaik = p === 1 ? -Infinity : Infinity;
    for (const m of ms) {
      const b2 = b.slice(), h = terap(b2, m);
      const x = h.lagi ? cari(b2, p, m.ke, dalam, a, be) : cari(b2, 3 - p, -1, dalam - 1, a, be);
      if (p === 1) { if (x > terbaik) terbaik = x; if (x > a) a = x; } else { if (x < terbaik) terbaik = x; if (x < be) be = x; }
      if (a >= be) break;
    }
    return terbaik;
  }
  // Mudah: acak di antara langkah sah (makan wajib tetap dipatuhi). Sedang: minimax 4 lapis.
  function langkahKomputer(s, tingkat, acak) {
    acak = acak || Math.random;
    const ms = langkahSah(s); if (!ms.length) return null;
    const pilih = (a) => a[Math.floor(acak() * a.length)];
    if (tingkat === "mudah" || ms.length === 1) return pilih(ms);
    const p = s.giliran; let terbaik = [], top = -Infinity;
    for (const m of ms) {
      const b2 = s.papan.slice(), h = terap(b2, m);
      const x = h.lagi ? cari(b2, p, m.ke, 3, -Infinity, Infinity) : cari(b2, 3 - p, -1, 3, -Infinity, Infinity);
      const skor = p === 1 ? x : -x;
      if (skor > top) { top = skor; terbaik = [m]; } else if (skor === top) terbaik.push(m);
    }
    return pilih(terbaik);
  }

  const api = { CONFIG, pemilik, raja, baru, hitung, gerak, langkahSah, jalan, dariLangkah, langkahTeman, teruskan, urungkan, nilai, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DamInti = api;
})(typeof window !== "undefined" ? window : globalThis);
