/* Catur Kopitiam: aturan catur baku + lawan komputer, tanpa DOM. Dipakai halaman, pekerja.js (Web Worker), dan uji Node
   (_uji/test_catur_inti.mjs). Ditulis sendiri, tanpa pustaka luar.
   Petak = baris*8 + kolom; baris 0 = baris 8 papan (sisi Hitam), jadi a8 = 0, e1 = 60. Pemain 1 = Putih (di bawah, jalan dulu), 2 = Hitam.
   Isi petak: 0 kosong; Putih 1..6 = Pion, Kuda, Gajah, Benteng, Menteri, Raja; Hitam = angka yang sama + 8.
   Satu langkah di dalam mesin = bilangan: dari | ke<<6 | promosi<<12 | tanda<<15 (tanda 1 en passant, 2 rokade, 3 pion maju dua).
   Yang disimpan / dikirim (tahap lawan member nanti) hanya 15 bit bawahnya ("kode"): seluruh permainan = daftar kode dari posisi awal. */
(function (root) {
  "use strict";
  // hadiah MATI sampai pemilik menentukan hadiah dan kuota. Hasil main tidak pernah ditukar poin atau uang.
  const CONFIG = { hadiah: false, batasSepi: 100, batasMs: 450 };
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const NAMA = ["", "Pion", "Kuda", "Gajah", "Benteng", "Menteri", "Raja"];
  const KUDA = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const LURUS = [[-1, 0], [1, 0], [0, -1], [0, 1]], SERONG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], SEMUA = LURUS.concat(SERONG);
  // hak rokade: bit 1 Putih sisi raja, 2 Putih sisi menteri, 4 Hitam sisi raja, 8 Hitam sisi menteri. Hilang bila raja/benteng itu bergerak atau bentengnya dimakan.
  const HAK = new Array(64).fill(15); HAK[60] = 12; HAK[63] = 14; HAK[56] = 13; HAK[4] = 3; HAK[7] = 11; HAK[0] = 7;
  const AWAL = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const warna = (v) => (v ? (v & 8 ? 2 : 1) : 0);
  const jenis = (v) => v & 7;
  const kode = (m) => m & 32767;

  /* ---------- posisi ---------- */
  function dariFEN(fen) {
    const f = String(fen).trim().split(/\s+/), papan = new Array(64).fill(0), huruf = " pnbrqk";
    let sq = 0;
    for (const ch of f[0]) {
      if (ch === "/") continue;
      if (ch >= "1" && ch <= "8") { sq += +ch; continue; }
      const t = huruf.indexOf(ch.toLowerCase()); if (t < 1 || sq > 63) return null;
      papan[sq++] = ch === ch.toLowerCase() ? t + 8 : t;
    }
    if (sq !== 64) return null;
    const r = f[2] || "-", e = f[3] || "-";
    const s = { papan, giliran: f[1] === "b" ? 2 : 1, rokade: (r.includes("K") ? 1 : 0) | (r.includes("Q") ? 2 : 0) | (r.includes("k") ? 4 : 0) | (r.includes("q") ? 8 : 0),
      ep: e === "-" ? -1 : (8 - +e[1]) * 8 + (e.charCodeAt(0) - 97), sepi: +f[4] || 0,
      langkah: [], ulang: {}, dimakan: [null, [], []], selesai: false, pemenang: 0, sebab: "", skak: false };
    s.ulang[kunci(s)] = 1; s.skak = skak(s);
    return s;
  }
  function baru() { return dariFEN(AWAL); }
  function rajaDi(b, w) { const v = w === 2 ? 8 + K : K; for (let i = 0; i < 64; i++) if (b[i] === v) return i; return -1; }

  // Apakah petak sq diserang oleh pemain "oleh"?
  function terserang(b, sq, oleh) {
    if (sq < 0) return false;
    const r = sq >> 3, c = sq & 7, k = oleh === 2 ? 8 : 0, pr = r + (oleh === 1 ? 1 : -1);
    if (pr >= 0 && pr < 8 && ((c > 0 && b[pr * 8 + c - 1] === k + P) || (c < 7 && b[pr * 8 + c + 1] === k + P))) return true;
    for (let i = 0; i < 8; i++) {
      const r1 = r + KUDA[i][0], c1 = c + KUDA[i][1];
      if (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 && b[r1 * 8 + c1] === k + N) return true;
    }
    for (let i = 0; i < 8; i++) {
      const dr = SEMUA[i][0], dc = SEMUA[i][1];
      let r1 = r + dr, c1 = c + dc, jarak = 1;
      while (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8) {
        const v = b[r1 * 8 + c1];
        if (v) {
          if ((v & 8) === k) { const t = v & 7; if (t === Q || (i < 4 ? t === R : t === B) || (jarak === 1 && t === K)) return true; }
          break;
        }
        r1 += dr; c1 += dc; jarak++;
      }
    }
    return false;
  }
  function skak(s) { return terserang(s.papan, rajaDi(s.papan, s.giliran), 3 - s.giliran); }

  // Langkah "semu": patuh cara gerak bidak, belum dicek apakah raja sendiri jadi terserang. hanyaMakan = tangkapan + promosi saja.
  function semu(s, hanyaMakan) {
    const b = s.papan, aku = s.giliran, k = aku === 2 ? 8 : 0, out = [];
    for (let sq = 0; sq < 64; sq++) {
      const v = b[sq]; if (!v || (v & 8) !== k) continue;
      const t = v & 7, r = sq >> 3, c = sq & 7;
      if (t === P) {
        const d = aku === 1 ? -1 : 1, r1 = r + d, promo = r1 === (aku === 1 ? 0 : 7), maju = r1 * 8 + c;
        if (!b[maju] && (promo || !hanyaMakan)) {
          if (promo) out.push(sq | maju << 6 | Q << 12, sq | maju << 6 | R << 12, sq | maju << 6 | B << 12, sq | maju << 6 | N << 12);
          else { out.push(sq | maju << 6); if (r === (aku === 1 ? 6 : 1) && !b[maju + d * 8]) out.push(sq | (maju + d * 8) << 6 | 3 << 15); }
        }
        for (let dc = -1; dc <= 1; dc += 2) {
          const c1 = c + dc; if (c1 < 0 || c1 > 7) continue;
          const ke = r1 * 8 + c1, x = b[ke];
          if (x) { if ((x & 8) !== k) { if (promo) out.push(sq | ke << 6 | Q << 12, sq | ke << 6 | R << 12, sq | ke << 6 | B << 12, sq | ke << 6 | N << 12); else out.push(sq | ke << 6); } }
          else if (ke === s.ep) out.push(sq | ke << 6 | 1 << 15);
        }
      } else if (t === N || t === K) {
        const A = t === N ? KUDA : SEMUA;
        for (let i = 0; i < 8; i++) {
          const r1 = r + A[i][0], c1 = c + A[i][1]; if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
          const ke = r1 * 8 + c1, x = b[ke];
          if (x ? (x & 8) !== k : !hanyaMakan) out.push(sq | ke << 6);
        }
        // rokade: raja dan benteng belum pernah bergerak, petak di antaranya kosong, raja tidak sedang diskak dan tidak melewati petak terserang
        if (t === K && !hanyaMakan && sq === (aku === 1 ? 60 : 4)) {
          const hak = aku === 1 ? s.rokade : s.rokade >> 2, lawan = 3 - aku;
          if (hak & 1 && !b[sq + 1] && !b[sq + 2] && b[sq + 3] === k + R && !terserang(b, sq, lawan) && !terserang(b, sq + 1, lawan)) out.push(sq | (sq + 2) << 6 | 2 << 15);
          if (hak & 2 && !b[sq - 1] && !b[sq - 2] && !b[sq - 3] && b[sq - 4] === k + R && !terserang(b, sq, lawan) && !terserang(b, sq - 1, lawan)) out.push(sq | (sq - 2) << 6 | 2 << 15);
        }
      } else {
        const A = t === B ? SERONG : t === R ? LURUS : SEMUA;
        for (let i = 0; i < A.length; i++) {
          const dr = A[i][0], dc = A[i][1];
          let r1 = r + dr, c1 = c + dc;
          while (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8) {
            const ke = r1 * 8 + c1, x = b[ke];
            if (x) { if ((x & 8) !== k) out.push(sq | ke << 6); break; }
            if (!hanyaMakan) out.push(sq | ke << 6);
            r1 += dr; c1 += dc;
          }
        }
      }
    }
    return out;
  }
  // Jalankan langkah pada posisi (diubah di tempat); kembalikan catatan untuk batal().
  function buat(s, m) {
    const b = s.papan, dari = m & 63, ke = m >> 6 & 63, promo = m >> 12 & 7, tanda = m >> 15, v = b[dari], x = b[ke];
    const u = [x, s.rokade, s.ep, s.sepi];
    b[dari] = 0; b[ke] = promo ? (v & 8) | promo : v;
    if (tanda === 1) b[ke + (s.giliran === 1 ? 8 : -8)] = 0;
    else if (tanda === 2) { if (ke > dari) { b[ke - 1] = b[ke + 1]; b[ke + 1] = 0; } else { b[ke + 1] = b[ke - 2]; b[ke - 2] = 0; } }
    s.ep = tanda === 3 ? (dari + ke) >> 1 : -1;
    s.rokade &= HAK[dari] & HAK[ke];
    s.sepi = (v & 7) === P || x ? 0 : s.sepi + 1;
    s.giliran = 3 - s.giliran;
    return u;
  }
  function batal(s, m, u) {
    s.giliran = 3 - s.giliran;
    const b = s.papan, dari = m & 63, ke = m >> 6 & 63, tanda = m >> 15, v = b[ke];
    b[dari] = m >> 12 & 7 ? (v & 8) | P : v; b[ke] = u[0];
    if (tanda === 1) b[ke + (s.giliran === 1 ? 8 : -8)] = s.giliran === 1 ? 8 + P : P;
    else if (tanda === 2) { if (ke > dari) { b[ke + 1] = b[ke - 1]; b[ke - 1] = 0; } else { b[ke - 2] = b[ke + 1]; b[ke + 1] = 0; } }
    s.rokade = u[1]; s.ep = u[2]; s.sepi = u[3];
  }
  // Langkah sah = langkah semu yang tidak meninggalkan raja sendiri terserang.
  function sah(s) {
    const out = [], aku = s.giliran, b = s.papan;
    for (const m of semu(s, false)) { const u = buat(s, m); if (!terserang(b, rajaDi(b, aku), 3 - aku)) out.push(m); batal(s, m, u); }
    return out;
  }
  // Hitung semua jalur sampai kedalaman d (uji kebenaran pembangkit langkah).
  function perft(s, d) {
    if (d === 0) return 1;
    let n = 0;
    for (const m of sah(s)) { if (d === 1) { n++; continue; } const u = buat(s, m); n += perft(s, d - 1); batal(s, m, u); }
    return n;
  }

  /* ---------- permainan ---------- */
  // Kunci posisi untuk "tiga kali posisi berulang": papan + giliran + hak rokade + en passant (hanya bila memang ada pion yang bisa memakannya).
  function kunci(s) {
    let e = -1;
    if (s.ep >= 0) {
      const r = (s.ep >> 3) + (s.giliran === 1 ? 1 : -1), c = s.ep & 7, pion = s.giliran === 2 ? 8 + P : P;
      if ((c > 0 && s.papan[r * 8 + c - 1] === pion) || (c < 7 && s.papan[r * 8 + c + 1] === pion)) e = s.ep;
    }
    return s.papan.join(".") + "|" + s.giliran + "|" + s.rokade + "|" + e;
  }
  // Bahan tidak cukup untuk skakmat: raja lawan raja, raja + satu Kuda/Gajah, atau hanya Gajah-Gajah di petak sewarna.
  function bahanKurang(b) {
    let kuda = 0, gajah = 0, terang = 0;
    for (let i = 0; i < 64; i++) {
      const t = b[i] & 7;
      if (t === P || t === R || t === Q) return false;
      if (t === N) kuda++; else if (t === B) { gajah++; if (((i >> 3) + i) & 1) terang++; }
    }
    return kuda + gajah <= 1 || (!kuda && (terang === 0 || terang === gajah));
  }
  function urai(s, m) { const ke = m >> 6 & 63; return { dari: m & 63, ke, promo: m >> 12 & 7, makan: !!s.papan[ke] || m >> 15 === 1, kode: m & 32767 }; }
  function langkahSah(s) { return s.selesai ? [] : sah(s).map((m) => urai(s, m)); }
  // Jalankan satu langkah pemain yang sedang giliran. promo: 2..5 (Kuda, Gajah, Benteng, Menteri); bawaan Menteri.
  function jalan(s, dari, ke, promo) {
    if (s.selesai) return { ok: false };
    const calon = sah(s).filter((m) => (m & 63) === dari && (m >> 6 & 63) === ke);
    const m = calon.length > 1 ? calon.find((x) => (x >> 12 & 7) === (promo || Q)) : calon[0];
    if (!m) return { ok: false };
    const b = s.papan, p = s.giliran, bidak = b[dari], tanda = m >> 15, makanDi = tanda === 1 ? ke + (p === 1 ? 8 : -8) : b[ke] ? ke : -1, makan = makanDi >= 0 ? b[makanDi] : 0;
    buat(s, m); s.langkah.push(m & 32767);
    if (makan) s.dimakan[p].push(makan);
    const k = kunci(s); s.ulang[k] = (s.ulang[k] || 0) + 1;
    s.skak = skak(s);
    if (!sah(s).length) { s.selesai = true; if (s.skak) { s.pemenang = p; s.sebab = "skakmat"; } else s.sebab = "pat"; }
    else if (bahanKurang(b)) { s.selesai = true; s.sebab = "bahan"; }
    else if (s.sepi >= CONFIG.batasSepi) { s.selesai = true; s.sebab = "50"; }
    else if (s.ulang[k] >= 3) { s.selesai = true; s.sebab = "ulang"; }
    return { ok: true, pemain: p, dari, ke, bidak, makan, makanDi, promo: m >> 12 & 7, kode: m & 32767,
      benteng: tanda === 2 ? (ke > dari ? [ke + 1, ke - 1] : [ke - 2, ke + 1]) : null, skak: s.skak, selesai: s.selesai };
  }
  function menyerah(s, p) { if (s.selesai) return false; s.selesai = true; s.pemenang = 3 - p; s.sebab = "menyerah"; return true; }
  // Bidak w masih mungkin mematikan raja lawan dengan rangkaian langkah sah apa pun? (aturan waktu habis; patokan sama dengan Lichess)
  function bisaMematikan(b, w) {
    let kuda = 0, gajah = 0, terang = 0, lk = 0, lpb = 0, lg = [0, 0];
    for (let i = 0; i < 64; i++) {
      const t = jenis(b[i]), warnaPetak = ((i >> 3) + i) & 1; if (!t || t === K) continue;
      if (warna(b[i]) === w) { if (t === P || t === R || t === Q) return true; if (t === N) kuda++; else { gajah++; terang += warnaPetak; } }
      else if (t === P || t === N) lk++; else if (t === B) lg[warnaPetak]++; else if (t === R) lpb++;
    }
    if (kuda + gajah === 0) return false;
    if (kuda && gajah || kuda > 1 || terang > 0 && terang < gajah) return true;
    if (kuda) return lk + lpb + lg[0] + lg[1] > 0;              // satu Kuda butuh bidak lawan yang menghalangi rajanya sendiri
    return lk > 0 || lg[terang ? 0 : 1] > 0;                    // Gajah sewarna butuh Pion, Kuda, atau Gajah lawan di petak warna lain
  }
  // Waktu p habis: lawannya menang, kecuali bidaknya tidak mungkin lagi mematikan (remis).
  function waktuHabis(s, p) { if (s.selesai) return false; s.selesai = true; s.pemenang = bisaMematikan(s.papan, 3 - p) ? 3 - p : 0; s.sebab = "waktu"; return true; }
  // Bangun ulang dari daftar kode langkah (lanjut setelah muat ulang, urungkan, dan nanti lawan member). Daftar rusak atau diubah = null.
  function dariLangkah(langkah) {
    if (!Array.isArray(langkah) || langkah.length > 1200) return null;
    const s = baru();
    for (const x of langkah) {
      if (!Number.isInteger(x) || x < 0 || x > 32767) return null;
      const h = jalan(s, x & 63, x >> 6 & 63, x >> 12 & 7);
      if (!h.ok || h.kode !== x) return null;
    }
    return s;
  }
  // Batalkan langkah terakhir. Dengan "aku": mundur sampai giliranku lagi (balasan lawan ikut batal).
  function urungkan(s, aku) {
    const L = s.langkah.slice(); if (!L.length) return null;
    L.pop();
    if (aku && (L.length & 1 ? 2 : 1) !== aku && L.length) L.pop();
    return dariLangkah(L);
  }

  /* ---------- lawan komputer ---------- */
  const HARGA = [0, 100, 320, 330, 500, 900, 0];
  // Tabel nilai posisi (dari sisi Putih; Hitam dicerminkan). tepi = 0 di pinggir papan .. 3 di tengah.
  const TAB = [], TAB_RAJA_AKHIR = [];
  (function () {
    for (let t = 0; t <= K; t++) TAB.push(new Array(64).fill(0));
    for (let sq = 0; sq < 64; sq++) {
      const r = sq >> 3, c = sq & 7, tepi = Math.min(r, 7 - r, c, 7 - c);
      TAB[P][sq] = (6 - r) * 6 + ((c === 3 || c === 4) ? (r === 3 || r === 4 ? 18 : r === 6 ? -14 : 4) : (c === 2 || c === 5) && r < 6 ? 5 : 0);
      TAB[N][sq] = tepi * 12 - 26;
      TAB[B][sq] = tepi * 6 - 8 + (r === 7 ? -6 : 0);
      TAB[R][sq] = (r === 1 ? 14 : 0) + (c === 3 || c === 4 ? 6 : 0);
      TAB[Q][sq] = tepi * 3 - 4;
      TAB[K][sq] = r === 7 ? (c <= 2 || c >= 6 ? 26 : c === 3 || c === 5 ? -4 : 6) : Math.max(-60, -22 * (7 - r));
      TAB_RAJA_AKHIR[sq] = tepi * 14 - 20;
    }
  })();
  // Nilai papan, positif = baik untuk Putih: harga bidak + tabel posisi; di babak akhir raja ke tengah dan raja lawan digiring ke pinggir.
  function nilai(b) {
    let n = 0, berat = 0, r1 = -1, r2 = -1, bahan = 0;
    for (let sq = 0; sq < 64; sq++) {
      const v = b[sq]; if (!v) continue;
      const t = v & 7;
      if (t === K) { if (v & 8) r2 = sq; else r1 = sq; continue; }
      if (t !== P) berat += HARGA[t];
      if (v & 8) { const x = HARGA[t] + TAB[t][sq ^ 56]; n -= x; bahan -= HARGA[t]; } else { const x = HARGA[t] + TAB[t][sq]; n += x; bahan += HARGA[t]; }
    }
    if (r1 < 0 || r2 < 0) return n;
    if (berat > 2600) return n + TAB[K][r1] - TAB[K][r2 ^ 56];
    n += TAB_RAJA_AKHIR[r1] - TAB_RAJA_AKHIR[r2];
    if (bahan >= 400 || bahan <= -400) {
      const kalah = bahan > 0 ? r2 : r1, jarak = Math.abs((r1 >> 3) - (r2 >> 3)) + Math.abs((r1 & 7) - (r2 & 7));
      const giring = (3 - Math.min(kalah >> 3, 7 - (kalah >> 3), kalah & 7, 7 - (kalah & 7))) * 16 + (14 - jarak) * 6;
      n += bahan > 0 ? giring : -giring;
    }
    return n;
  }
  const MAT = 100000;
  let simpul = 0, batasWaktu = 0, habis = false;
  // urutkan: tangkapan paling untung dulu (korban mahal, pemakan murah), lalu promosi
  function urut(b, ms) {
    const skor = (m) => { const x = b[m >> 6 & 63]; return (x ? 10 * HARGA[x & 7] - HARGA[b[m & 63] & 7] + 10000 : 0) + (m >> 12 & 7 ? 9000 : 0); };
    return ms.map((m) => [skor(m), m]).sort((a, c) => c[0] - a[0]).map((x) => x[1]);
  }
  // Tenangkan posisi: di dasar pencarian, tangkapan tetap diteruskan supaya tidak berhenti di tengah tukar-menukar.
  function tenang(s, a, be) {
    const b = s.papan, aku = s.giliran, diam = aku === 1 ? nilai(b) : -nilai(b);
    if (diam >= be) return diam;
    if (diam > a) a = diam;
    if ((++simpul & 1023) === 0 && Date.now() > batasWaktu) { habis = true; return a; }
    for (const m of urut(b, semu(s, true))) {
      const u = buat(s, m);
      if (terserang(b, rajaDi(b, aku), 3 - aku)) { batal(s, m, u); continue; }
      const x = -tenang(s, -be, -a); batal(s, m, u);
      if (habis) return a;
      if (x >= be) return x;
      if (x > a) a = x;
    }
    return a;
  }
  // Negamax alfa-beta. lapis = jarak dari akar (skakmat yang lebih cepat lebih bernilai).
  function cari(s, dalam, a, be, lapis) {
    if (dalam <= 0) return tenang(s, a, be);
    if ((++simpul & 1023) === 0 && Date.now() > batasWaktu) { habis = true; return a; }
    const b = s.papan, aku = s.giliran;
    let ada = false;
    for (const m of urut(b, semu(s, false))) {
      const u = buat(s, m);
      if (terserang(b, rajaDi(b, aku), 3 - aku)) { batal(s, m, u); continue; }
      ada = true;
      const x = -cari(s, dalam - 1, -be, -a, lapis + 1); batal(s, m, u);
      if (habis) return a;
      if (x >= be) return x;
      if (x > a) a = x;
    }
    if (!ada) return terserang(b, rajaDi(b, aku), 3 - aku) ? -MAT + lapis : 0;
    return a;
  }
  /* Mudah: melihat satu langkah saja (suka memakan, tidak melihat balasan) dan seperempat waktu jalan asal, jadi sering salah langkah.
     Sedang: alfa-beta 3 lapis + meneruskan tangkapan + tabel posisi, didalami bertahap sampai batas waktu; kalau bidak tinggal sedikit
     boleh sampai 6 lapis supaya bisa menyelesaikan skakmat. Mengembalikan { dari, ke, promo, makan, kode } atau null. */
  function langkahKomputer(s, tingkat, acak, ms) {
    acak = acak || Math.random;
    const akar = sah(s); if (s.selesai || !akar.length) return null;
    const b = s.papan, aku = s.giliran, tanda = aku === 1 ? 1 : -1;
    for (let i = akar.length - 1; i > 0; i--) { const j = Math.floor(acak() * (i + 1)), t = akar[i]; akar[i] = akar[j]; akar[j] = t; }
    if (akar.length === 1) return urai(s, akar[0]);
    if (tingkat === "mudah") {
      if (acak() < 0.25) return urai(s, akar[0]);
      let top = -Infinity, pilih = akar[0];
      for (const m of akar) { const u = buat(s, m), x = tanda * nilai(b) + acak() * 60; batal(s, m, u); if (x > top) { top = x; pilih = m; } }
      return urai(s, pilih);
    }
    let sisa = 0; for (let i = 0; i < 64; i++) if (b[i]) sisa++;
    const maks = sisa <= 10 ? 6 : 3, salinan = Object.assign({}, s, { papan: b.slice() }); // pencarian memakai salinan: kalau terpotong waktu, posisi asli tetap utuh
    simpul = 0; habis = false; batasWaktu = Date.now() + (ms || CONFIG.batasMs);
    let daftar = urut(b, akar), terbaik = daftar[0];
    for (let d = 1; d <= maks; d++) {
      let a = -Infinity, top = daftar[0];
      const skor = [];
      for (const m of daftar) {
        const u = buat(salinan, m);
        let x = -cari(salinan, d - 1, -Infinity, a === -Infinity ? Infinity : -a, 1);
        // sedang unggul: jangan mengulang posisi yang sudah pernah terjadi (supaya tidak remis karena bolak-balik)
        if (!habis && x > 0 && s.ulang[kunci(salinan)]) x = Math.floor(x / 4);
        batal(salinan, m, u);
        if (habis) break;
        skor.push([x, m]);
        if (x > a) { a = x; top = m; }
      }
      if (habis) break;
      terbaik = top;
      if (a > MAT - 100) break; // sudah ketemu skakmat
      daftar = [top].concat(skor.sort((p, q) => q[0] - p[0]).map((x) => x[1]).filter((m) => m !== top));
    }
    return urai(s, terbaik);
  }

  const api = { CONFIG, NAMA, AWAL, warna, jenis, baru, dariFEN, langkahSah, jalan, menyerah, bisaMematikan, waktuHabis, dariLangkah, urungkan, perft, skak, rajaDi, terserang, bahanKurang, nilai, langkahKomputer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CaturInti = api;
})(typeof window !== "undefined" ? window : globalThis);
