/* Congklak Koi: aturan permainan (tanpa DOM; dipakai halaman dan uji Node _uji/test_congklak_inti.mjs).
   Papan 16 kotak: 0..6 lubang pemain 0 (bawah), 7 lumbung pemain 0, 8..14 lubang pemain 1 (atas), 15 lumbung pemain 1.
   Tabur ke indeks berikutnya (berlawanan jarum jam), lumbung lawan dilewati. Lubang seberang i = 14 - i.
   Aturan: biji terakhir di lubang berisi -> ambil semua, jalan terus; di lumbung sendiri -> main lagi;
   di lubang kosong sendiri -> tembak (biji itu + isi seberang ke lumbung; seberang kosong -> biji itu saja);
   di lubang kosong lawan -> giliran pindah. Pemain tanpa biji di lubangnya dilewati. Satu ronde. */
(function (root) {
  "use strict";
  const LUMBUNG = [7, 15];
  const milik = (i) => (i < 7 ? 0 : i > 7 && i < 15 ? 1 : -1);
  const seberang = (i) => 14 - i;
  const BATAS = 5000; // shortcut: jalan terus yang berputar sangat lama dihentikan di sini; belum pernah terjadi di uji acak

  function awal() {
    const lubang = Array(16).fill(7); lubang[7] = lubang[15] = 0;
    return { lubang, giliran: 0, selesai: false };
  }
  function langkahSah(s) {
    if (s.selesai) return [];
    const out = [], a = s.giliran * 8;
    for (let i = a; i < a + 7; i++) if (s.lubang[i] > 0) out.push(i);
    return out;
  }
  const punyaBiji = (l, p) => { for (let i = p * 8; i < p * 8 + 7; i++) if (l[i]) return true; return false; };

  // Mengembalikan { state, jejak, hasil: "lagi"|"tembak"|"ganti"|"selesai", lewat }.
  // jejak: {jenis:"ambil",dari,n} {jenis:"taruh",ke} {jenis:"tembak",ke,lawan,n} untuk animasi.
  function main(s, i) {
    const p = s.giliran;
    if (s.selesai || milik(i) !== p || !s.lubang[i]) throw new Error("langkah tidak sah");
    const l = s.lubang.slice(), jejak = [], lawanLumbung = LUMBUNG[1 - p];
    let tangan = l[i], pos = i, hasil, langkah = 0;
    l[i] = 0; jejak.push({ jenis: "ambil", dari: i, n: tangan });
    for (;;) {
      while (tangan > 0) {
        pos = (pos + 1) % 16;
        if (pos === lawanLumbung) continue;
        l[pos]++; tangan--; langkah++;
        jejak.push({ jenis: "taruh", ke: pos });
      }
      if (pos === LUMBUNG[p]) { hasil = "lagi"; break; }
      if (l[pos] > 1 && langkah < BATAS) { tangan = l[pos]; l[pos] = 0; jejak.push({ jenis: "ambil", dari: pos, n: tangan }); continue; }
      if (milik(pos) === p && l[pos] === 1) {
        const sb = seberang(pos), n = 1 + l[sb];
        l[LUMBUNG[p]] += n; l[pos] = 0; l[sb] = 0;
        jejak.push({ jenis: "tembak", ke: pos, lawan: sb, n });
        hasil = "tembak";
      } else hasil = "ganti";
      break;
    }
    let giliran = hasil === "lagi" ? p : 1 - p, lewat = false, selesai = false;
    if (!punyaBiji(l, giliran)) {
      if (punyaBiji(l, 1 - giliran)) { giliran = 1 - giliran; lewat = true; }
      else { selesai = true; hasil = "selesai"; }
    }
    return { state: { lubang: l, giliran, selesai }, jejak, hasil, lewat };
  }

  // 0 / 1 = pemenang, -1 = seri
  const pemenang = (s) => (s.lubang[7] === s.lubang[15] ? -1 : s.lubang[7] > s.lubang[15] ? 0 : 1);

  // Nilai papan dari sisi pemain p: selisih lumbung + sedikit bobot biji di sisi sendiri.
  function nilai(s, p) {
    const l = s.lubang;
    if (s.selesai) return (l[LUMBUNG[p]] - l[LUMBUNG[1 - p]]) * 100;
    let sisi = 0;
    for (let i = 0; i < 7; i++) sisi += l[p * 8 + i] - l[(1 - p) * 8 + i];
    return l[LUMBUNG[p]] - l[LUMBUNG[1 - p]] + sisi * 0.1;
  }
  // Minimax kecil: dalam = jumlah langkah ke depan (main lagi tetap dihitung satu langkah).
  function cari(s, p, dalam) {
    if (dalam === 0 || s.selesai) return nilai(s, p);
    const sah = langkahSah(s); let terbaik = s.giliran === p ? -Infinity : Infinity;
    for (const i of sah) {
      const v = cari(main(s, i).state, p, dalam - 1);
      terbaik = s.giliran === p ? Math.max(terbaik, v) : Math.min(terbaik, v);
    }
    return terbaik;
  }
  function terbaik(s, dalam, acak) {
    const p = s.giliran; let pilih = [], maks = -Infinity;
    for (const i of langkahSah(s)) {
      const v = cari(main(s, i).state, p, dalam - 1);
      if (v > maks + 1e-9) { maks = v; pilih = [i]; } else if (Math.abs(v - maks) <= 1e-9) pilih.push(i);
    }
    return pilih[Math.floor((acak ? acak() : 0) * pilih.length)];
  }
  // Mudah: 1 langkah ke depan, sesekali asal pilih. Sedang: 3 langkah ke depan (aku, lawan, aku). Sulit: 5.
  function pilihKomputer(s, level, acak) {
    acak = acak || Math.random;
    if (level === "mudah") {
      const sah = langkahSah(s);
      return acak() < 0.35 ? sah[Math.floor(acak() * sah.length)] : terbaik(s, 1, acak);
    }
    // Sulit: 5 langkah ke depan. Sedang: 3.
    return terbaik(s, level === "sulit" ? 5 : 3, acak);
  }
  const petunjuk = (s) => terbaik(s, 2);

  const api = { awal, langkahSah, main, pemenang, pilihKomputer, petunjuk, milik, seberang, LUMBUNG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CkInti = api;
})(typeof window !== "undefined" ? window : globalThis);
