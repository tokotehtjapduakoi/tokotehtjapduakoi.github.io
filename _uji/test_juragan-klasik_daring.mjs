// Main online Juragan Mahakam Klasik: aturan ruang (kolam/juragan-mahakam/inti-klasik.js, bagian daring) di atas kolam/game-bersama/daring-ramai.js yang asli.
// Bus tiruan yang membuang, menggandakan, dan membalik pesan; waktu tiruan; tidak menyentuh Supabase. node --test _uji/test_juragan-klasik_daring.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const butuh = createRequire(import.meta.url);
const R = butuh("../kolam/game-bersama/daring-ramai.js"), K = butuh("../kolam/juragan-mahakam/inti-klasik.js"), { rng } = butuh("../kolam/ludo/inti.js");
const napas = () => new Promise((r) => setImmediate(r));
const gudang = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
let nomor = 0;
const segelCepat = (lama) => { const id = lama || "HP" + ++nomor; return Promise.resolve({ id, simpan: id, tandai: (d) => Promise.resolve(id + "#" + d.length), sah: (i, d, s) => Promise.resolve(s === i + "#" + d.length) }); };

function dunia({ buang = 0, ganda = 0, tunda = 0, benih = 1, jeda, mikir = 0, diamMaks = 2 } = {}) {
  const r = rng(benih), w = { t: 1e6, peserta: [], antre: [], kirim: 0, ruang: [] };
  w.sambung = (hp) => (nama, terima, keadaan) => {
    const aku = { hp, terima, hidup: true }; w.peserta.push(aku); queueMicrotask(() => aku.hidup && keadaan(true));
    return { kirim: (m) => { if (aku.hidup) w.siar(m, aku); }, tutup: () => { aku.hidup = false; } };
  };
  w.siar = (m, dari) => {
    const isi = JSON.stringify(m); w.kirim++;
    for (const p of w.peserta) {
      if (p === dari || !p.hidup || p.hp.mati || (dari && dari.hp.mati)) continue;
      const kali = r() < buang ? 0 : r() < ganda ? 2 : 1; for (let i = 0; i < kali; i++) w.antre.push({ t: w.t + Math.floor(r() * tunda), p, isi });
    }
  };
  w.maju = async (ms) => {
    for (const akhir = w.t + ms; w.t < akhir;) {
      w.t += 200; const siap = w.antre.filter((x) => x.t <= w.t).sort((a, b) => a.t - b.t); w.antre = w.antre.filter((x) => x.t > w.t);
      siap.forEach((x) => x.p.hidup && !x.p.hp.mati && x.p.terima(JSON.parse(x.isi)));
      if (w.t % 1000 === 0) w.ruang.forEach((h) => h.r && !h.mati && h.r.detak());
      if (mikir) w.ruang.forEach((h) => h.gerak()); await napas();
    }
  };
  w.hp = (nama, tuan, o = {}) => {
    const h = { nama, tuan, kabar: [], gudang: gudang(), mati: false, main: o.main !== false };
    const A = K.daring(); if (jeda != null) A.jeda = () => jeda;
    h.buka = () => { h.r = R.ruang({ game: "uji-klasik", kode: "ABCDE", tuan, nama, aturan: A, diamMaks, sambung: w.sambung(h), segel: segelCepat, gudang: h.gudang, kini: () => w.t, tanpaJam: true, ubah: (apa, data) => { h.kabar.push(data === undefined ? apa : [apa, data]); if (!mikir) h.gerak(); } }); };
    let nLihat = -1, tLihat = 0;
    h.gerak = () => {
      if (!h.r || h.mati) return; const s = h.r.lihat(); if (s.fase !== "main" || !s.state) return;
      // seperti halaman: tuan langsung mengirim langkah pembuka
      if (s.state.fase === "siap") { if (s.tuan) h.r.niat("mulai"); return; }
      if (!h.main || s.state.giliran !== s.aku) return;
      if (mikir) { if (nLihat !== s.langkah.length) { nLihat = s.langkah.length; tLihat = w.t; } if (w.t - tLihat < mikir + A.jeda()) return; }
      // seperti layar: tombol lempar mengirim kata "lempar", sisanya angka langkah
      const l = K.pikir(s.state, "sedang"); h.r.niat(s.state.fase === "lempar" && l <= 36 ? "lempar" : l);
    };
    h.muatUlang = () => { h.r.tutup(); h.buka(); }; h.buka(); w.ruang.push(h); return h;
  };
  return w;
}
const akhir = (h) => { const s = h.r.lihat(); return JSON.stringify([s.p, s.langkah, s.state]); };
async function kumpul(w, n, o) { const a = []; for (let i = 0; i < n; i++) a.push(w.hp("P" + i, i === 0, o)); while (a.some((h) => h.r.lihat().aku < 0) || a[0].r.lihat().kursi.length < n) await w.maju(1000); return a; }
async function sampaiSelesai(w, a, batas = 9e7) { const t0 = w.t; while (!a.every((h) => h.r.lihat().fase === "selesai")) { await w.maju(1000); assert.ok(w.t - t0 < batas, "permainan macet"); } }

test("aturan ruang Klasik: pembuka dari benih acak, dadu hanya dari wasit, niat aneh ditolak, langkah bisa diputar ulang", () => {
  const A = K.daring(), s0 = A.mulai(3); assert.equal(A.giliran(s0), 0); assert.equal(A.niat(s0, "lempar"), null); assert.equal(A.niat(s0, 43), null);
  const benih = A.niat(s0, "mulai"); let s = A.langkah(s0, benih); assert.equal(s.mode, "putaran"); assert.equal(s.maks, 15); assert.deepEqual(s, K.mulai(benih, 3, "putaran"));
  assert.equal(A.langkah(A.mulai(2), 7).maks, 20, "berdua 20 putaran");
  for (const x of [null, undefined, {}, [], "5", 1, 36, 37, 43, -1, 1.5, "mulai"]) assert.equal(A.niat(s, x), null, "saat harus melempar, niat " + String(x) + " ditolak");
  const jejak = [benih]; let aman = 0;
  while (!s.tamat && aman++ < 5000) {
    if (s.fase !== "lempar") for (const x of ["lempar", 1, 36, 0, 99, 500, null]) if (!K.sah(s).includes(x)) assert.equal(A.niat(s, x), null);
    const l = A.otomatis(s); assert.ok(Number.isInteger(l)); jejak.push(l); s = A.langkah(s, l); assert.ok(A.jeda() >= 400 && A.jeda() < 20000);
  }
  assert.ok(s.tamat); assert.equal(A.giliran(s), -1);
  let u = A.mulai(3); for (const l of jejak) u = A.langkah(u, l); assert.deepEqual(u, s);
});

for (const [apa, n, kali, sinyal] of [["sinyal bagus, berempat", 4, 12, {}], ["sinyal buruk, 2 sampai 4 orang", 0, 18, { buang: 0.2, ganda: 0.2, tunda: 900 }], ["sinyal sangat buruk", 3, 6, { buang: 0.45, ganda: 0.3, tunda: 2500 }]])
  test(`${kali} permainan Klasik online sampai tamat, ${apa}: keadaan akhir sama di semua HP`, async () => {
    const awal = new Set();
    for (let k = 0; k < kali; k++) {
      const w = dunia({ ...sinyal, jeda: 0, benih: 300 + k }), a = await kumpul(w, n || 2 + (k % 3)); assert.ok(a[0].r.mulai(false)); await sampaiSelesai(w, a);
      a.forEach((h) => assert.equal(akhir(h), akhir(a[0]))); const s = a[0].r.lihat(); assert.ok(s.state.tamat); assert.equal(s.state.mode, "putaran"); assert.equal(s.state.putaran, s.state.maks); awal.add(s.langkah[0]);
    }
    assert.equal(awal.size, kali);
  });

test("tuan dan tamu muat ulang di tengah permainan Klasik: pulih di kursi yang sama dan selesai sama", async () => {
  const w = dunia({ buang: 0.15, ganda: 0.1, tunda: 600, jeda: 200 }), a = await kumpul(w, 3), duduk = a.map((h) => h.r.lihat().aku); a[0].r.mulai(true); assert.equal(a[0].r.lihat().kursi.length, 4, "kursi kosong diisi komputer");
  for (let i = 0; i < 6; i++) { await w.maju(5000); const n = a[0].r.lihat().langkah.length; a[i % 3].muatUlang(); await w.maju(3000); assert.ok(a[0].r.lihat().langkah.length >= n); }
  await sampaiSelesai(w, a); a.forEach((h, i) => { assert.equal(akhir(h), akhir(a[0])); assert.equal(h.r.lihat().aku, duduk[i]); });
});

test("pemain diam dua giliran: kursinya dijalankan komputer tanpa menunggu lagi, dan kembali miliknya sesudah menekan Aku kembali", async () => {
  const w = dunia({ jeda: 300 }), a = await kumpul(w, 3), giliran = () => a[0].r.lihat().state.giliran, n = () => a[0].r.lihat().langkah.length; a[1].main = false; a[0].r.mulai(false);
  const d = a[1].r.lihat().aku, lain = (d + 1) % 3, saksi = a[d === 2 ? 1 : 2]; assert.ok(d > 0); void saksi;
  const tungguGiliran = async (x) => { while (giliran() !== x) await w.maju(200); };
  // giliran pertama dan kedua P1: masing-masing ditunggu 30 detik dulu
  for (let k = 0; k < 2; k++) {
    await tungguGiliran(d); const awal = n(); await w.maju(25000); assert.equal(n(), awal, "giliran ke-" + (k + 1) + ": 25 detik pertama masih ditunggu"); assert.equal(a[1].r.lihat().diam, false);
    let tunggu = 0; while (n() === awal) { await w.maju(200); assert.ok((tunggu += 200) <= 8000, "habis waktu tidak dijalankan"); } await tungguGiliran(lain);
  }
  await w.maju(2000);
  assert.equal(a[1].r.lihat().diam, true, "HP yang diam tahu kursinya dijalankan komputer"); assert.equal(a[0].r.lihat().kursi[d].hadir, 2); assert.equal(a[2].r.lihat().kursi[d].hadir, 2);
  assert.ok(a[0].kabar.includes("hadir") && a[2].kabar.includes("hadir"));
  // giliran ketiga: komputer langsung jalan
  await tungguGiliran(d); const t0 = w.t; await tungguGiliran(lain); assert.ok(w.t - t0 < 12000, "giliran ketiga selesai dalam " + (w.t - t0) + " ms");
  // detak biasa dari HP yang diam tidak mengembalikan kursinya
  await w.maju(15000); assert.equal(a[0].r.lihat().kursi[d].hadir, 2);
  a[1].r.sini(); await w.maju(2000); assert.equal(a[1].r.lihat().diam, false); assert.equal(a[0].r.lihat().kursi[d].hadir, 0);
  await tungguGiliran(d); const awal = n(); await w.maju(20000); assert.equal(n(), awal, "sesudah kembali, gilirannya ditunggu lagi");
  a[1].main = true; a[1].gerak(); await sampaiSelesai(w, a); a.forEach((h) => assert.equal(akhir(h), akhir(a[0])));
});

test("tuan rumah yang diam dua giliran juga dijalankan komputer; tanpa diamMaks (versi Cepat, Ludo) tiap giliran tetap ditunggu", async () => {
  for (const diamMaks of [2, 0]) {
    const w = dunia({ jeda: 300, diamMaks }), a = await kumpul(w, 2), giliran = () => a[0].r.lihat().state.giliran, n = () => a[0].r.lihat().langkah.length; a[0].main = false; a[0].r.mulai(false);
    await w.maju(1000); let lewat = 0;
    for (let k = 0; k < 3; k++) { while (giliran() !== 0) await w.maju(200); const awal = n(); await w.maju(20000); lewat = n() - awal; while (giliran() === 0) await w.maju(200); }
    assert.equal(a[0].r.lihat().diam, diamMaks === 2); assert.equal(lewat > 0, diamMaks === 2, "giliran ketiga tuan yang diam: " + lewat + " langkah dalam 20 detik");
    if (diamMaks) { a[0].r.sini(); assert.equal(a[0].r.lihat().diam, false); }
  }
});

test("pemain keluar di tengah: perahunya dijalankan komputer dan permainan tetap tamat; sinyal putus lalu kembali menyusul", async () => {
  const w = dunia({ jeda: 200 }), a = await kumpul(w, 4), k3 = a[3].r.lihat().aku, k2 = a[2].r.lihat().aku; a[0].r.mulai(false); await w.maju(20000);
  a[3].r.keluar(); await w.maju(3000); assert.equal(a[0].r.lihat().kursi[k3].hadir, 2);
  a[2].mati = true; await w.maju(70000); assert.equal(a[0].r.lihat().kursi[k2].hadir, 2, "sinyal putus lebih dari 50 detik = dianggap pergi");
  const tertinggal = a[0].r.lihat().langkah.length - a[2].r.lihat().langkah.length; assert.ok(tertinggal > 0);
  a[2].mati = false; await w.maju(20000); assert.equal(a[0].r.lihat().kursi[k2].hadir, 0); assert.equal(a[2].r.lihat().langkah.length, a[0].r.lihat().langkah.length);
  await sampaiSelesai(w, a.slice(0, 3)); a.slice(0, 3).forEach((h) => assert.equal(akhir(h), akhir(a[0])));
});

test("lama dan jumlah pesan satu permainan Klasik online (3 detik berpikir per keputusan)", async () => {
  for (const n of [2, 3, 4]) {
    const w = dunia({ mikir: 3000, tunda: 200 }), a = await kumpul(w, n), awal = w.kirim, t0 = w.t; a[0].r.mulai(false); await sampaiSelesai(w, a);
    const m = (w.kirim - awal) * n, menit = (w.t - t0) / 60000; console.log(`Klasik ${n} orang: ${a[0].r.lihat().langkah.length} langkah, ${w.kirim - awal} siaran, ${m} pesan, ${menit.toFixed(1)} menit`);
    assert.ok(m < 12000, "pesan " + m); assert.ok(menit > 5 && menit < 40, "menit " + menit);
  }
});

test("halaman: ruang Klasik memakai saluran sendiri, nama pemain disaring sebelum masuk potongan HTML, Cepat tetap tanpa diamMaks", () => {
  const baca = (f) => readFileSync(new URL("../kolam/juragan-mahakam/" + f, import.meta.url), "utf8"), klasik = baca("klasik.js"), cepat = baca("juragan.js");
  assert.match(klasik, /ID_RUANG = "juragan-klasik"/); assert.match(cepat, /game: ruangK \? KL\.ID_RUANG : ID/); assert.match(cepat, /aturan: ruangK \? KI\.daring\(\) : I\.daring\(I\.putaranRuang\(kode\)\)/); assert.match(cepat, /diamMaks: ruangK \? 2 : 0/);
  assert.match(klasik, /replace\(\/\[\^\\p\{L\}\\p\{N\} \.-\]\/gu, ""\)/, "nama online: hanya huruf, angka, spasi, titik, strip");
  for (const jahat of ["<img src=x onerror=alert(1)>", "a'b\"c", "x&amp;y", "\u202eIbu"]) assert.doesNotMatch(R.bersihNama(jahat).replace(/[^\p{L}\p{N} .-]/gu, ""), /[<>&"'`=\u202e]/);
  // Skor Juara hanya saat menang lawan komputer (pemilik 25 Des 2026), tidak saat bergantian atau online; online tidak memakai jatah
  assert.equal((klasik.match(/R\.juara\(/g) || []).length, 1); assert.match(klasik, /if \(menang && G\.level && !jauh\(\)\) R\.juara\(ID, G\.level, kotak\);/); assert.doesNotMatch(klasik, /GameCap|kk_juara/); assert.equal((klasik.match(/R\.gerbang\(ID\)/g) || []).length, 1);
  assert.match(baca("index.html"), /daring-ramai\.js\?v=2/);
  // tutor Klasik: empat langkah bergambar, muncul sekali (kunci sendiri), dan Tampilan versi Cepat tidak ikut ke lobi Klasik
  const tutor = klasik.slice(klasik.indexOf("var TUTOR = ["), klasik.indexOf("function tutor()"));
  assert.equal((tutor.match(/\{ judul: "/g) || []).length, 4); assert.equal((tutor.match(/gambar: gbr\(/g) || []).length, 4); assert.match(klasik, /K_TUTOR = "jm-klasik-tutor"/); assert.doesNotMatch(klasik, /data-aksi="tampilan"|Kos\.buka/);
});
