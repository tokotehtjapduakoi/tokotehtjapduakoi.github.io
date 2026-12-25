// Main online Juragan Mahakam: aturan ruang (kolam/juragan-mahakam/inti.js, bagian daring) di atas kolam/game-bersama/daring-ramai.js.
// Bus tiruan yang membuang, menggandakan, dan membalik pesan; waktu tiruan; tidak menyentuh Supabase. node --test _uji/test_juragan_daring.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const butuh = createRequire(import.meta.url);
const R = butuh("../kolam/game-bersama/daring-ramai.js"), J = butuh("../kolam/juragan-mahakam/inti.js"), { rng } = butuh("../kolam/ludo/inti.js");
const napas = () => new Promise((r) => setImmediate(r));

/* ---------- aturan ruang, tanpa jaringan ---------- */
const buka = (A, n) => { const s = A.mulai(n); return A.langkah(s, A.niat(s, "mulai")); };

test("langkah pembuka: tuan mengacak benih; ruang yang sama tidak memberi permainan yang sama", () => {
  const A = J.daring(10), s = A.mulai(3); assert.equal(A.giliran(s), 0);
  assert.equal(A.niat(s, "lempar"), null); assert.equal(A.niat(s, 5), null);
  const benih = Array.from({ length: 20 }, () => A.niat(s, "mulai")); assert.ok(new Set(benih).size > 15);
  const t = A.langkah(s, benih[0]); assert.equal(t.maks, 10); assert.equal(t.n, 3); assert.deepEqual(t, J.mulai(benih[0], 3, 10));
  const o = A.otomatis(s); assert.ok(Number.isInteger(o) && o >= 0 && o < 2 ** 32);
  for (const x of [null, undefined, {}, [], "5", -1, 1.5, 2 ** 32, NaN]) assert.throws(() => A.langkah(s, x), String(x));
});

test("jumlah putaran dibaca dari kode ruang: terlihat semua orang, dan dua-duanya bisa didapat", () => {
  const k = Array.from({ length: 200 }, R.kode).map(J.putaranRuang);
  assert.deepEqual([...new Set(k)].sort((a, b) => a - b), [6, 10]);
  assert.equal(J.putaranRuang("ABCDE"), J.putaranRuang("ZZZZE")); assert.equal(J.putaranRuang(""), 6);
});

test("dadu hanya dari wasit; niat aneh atau tidak sah ditolak; langkah bisa diputar ulang", () => {
  for (const n of [2, 3, 4]) {
    const A = J.daring(6), a = []; let s = A.mulai(n), k = 0; const jalan = (l) => { s = A.langkah(s, l); a.push(l); assert.ok(A.jeda(l) > 0 && A.jeda(l) < 12000); }; jalan(A.niat(s, "mulai"));
    while (A.giliran(s) >= 0 && k++ < 3000) {
      for (const x of [777, "7", null, [1], { l: 1 }, "__proto__", 1.5, s.fase === "lempar" ? 12 : "lempar", "mulai"]) assert.equal(A.niat(s, x), null);
      jalan(s.fase === "lempar" ? A.niat(s, "lempar") : A.otomatis(s));
    }
    assert.ok(s.tamat); const B = J.daring(6); assert.deepEqual(a.reduce((x, l) => B.langkah(x, l), B.mulai(n)), s); assert.equal(A.niat(s, "lempar"), null);
  }
});

test("keputusan otomatis: tidak menggadaikan kalau bisa lewat atau cukup berutang, dan tidak asal pilih", () => {
  let kurang = 0;
  for (let b = 0; b < 150; b++) {
    const A = J.daring(6); let s = J.mulai(b, 4, 6);
    while (!s.tamat) {
      const l = A.otomatis(s), sah = J.sah(s), p = s.pemain[s.giliran], gadai = l >= J.L.GADAI && l < J.L.UTANG; assert.ok(sah.includes(l));
      if (s.fase !== "lempar") assert.equal(A.otomatis(s), l, "keadaan sama = keputusan sama");
      if (gadai) assert.ok(!sah.includes(J.L.LEWAT) && !(sah.includes(J.L.UTANG) && p.keping + J.CONFIG.utang >= s.tagih.jml));
      if (s.fase === "kurang") kurang++;
      if (s.fase === "dermaga" && l >= J.L.JUAL) { const k = J.TEMPAT[p.pos].kawasan; assert.equal(s.cari[k].barang, l - J.L.JUAL, "tidak menjual rugi"); }
      s = A.langkah(s, l);
    }
  }
  assert.ok(kurang > 10, "kurang keping teruji " + kurang);
});

test("orang yang dijalankan otomatis tidak dirugikan: masih menang lebih dari separuh lawan Mudah", () => {
  let menang = 0; for (let b = 0; b < 200; b++) { const A = J.daring(6); let s = J.mulai(b, 2, 6); while (!s.tamat) s = A.langkah(s, s.giliran === b % 2 ? A.otomatis(s) : J.pikir(s, "mudah")); if (J.peringkat(s)[0] === b % 2) menang++; }
  assert.ok(menang > 110, "menang " + menang);
});

/* ---------- 2 sampai 4 HP tiruan ---------- */
const gudang = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
let nomor = 0;
const segelCepat = (lama) => { const id = lama || "HP" + ++nomor; return Promise.resolve({ id, simpan: id, tandai: (d) => Promise.resolve(id + "#" + d.length), sah: (i, d, s) => Promise.resolve(s === i + "#" + d.length) }); };

function dunia({ buang = 0, ganda = 0, tunda = 0, benih = 1, maks = 6, jeda, mikir = 0 } = {}) {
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
    const A = J.daring(maks); if (jeda != null) A.jeda = () => jeda;
    h.buka = () => { h.r = R.ruang({ game: "uji", kode: "ABCDE", tuan, nama, aturan: A, sambung: w.sambung(h), segel: o.segel || segelCepat, gudang: h.gudang, kini: () => w.t, tanpaJam: true, ubah: (apa, data) => { h.kabar.push(data === undefined ? apa : [apa, data]); if (!mikir) h.gerak(); } }); };
    let nLihat = -1, tLihat = 0;
    h.gerak = () => {
      if (!h.r || h.mati) return; const s = h.r.lihat(); if (s.fase !== "main" || !s.state) return;
      if (s.state.fase === "siap") { if (s.tuan) h.r.niat("mulai"); return; } // seperti halaman: tuan langsung mengirim langkah pembuka
      if (!h.main || s.state.giliran !== s.aku) return;
      if (mikir) { if (nLihat !== s.langkah.length) { nLihat = s.langkah.length; tLihat = w.t; } if (w.t - tLihat < mikir + A.jeda()) return; }
      const x = s.state.fase === "lempar" ? "lempar" : J.pikir(s.state, "sedang"); h.r.niat(x);
    };
    h.muatUlang = () => { h.r.tutup(); h.buka(); }; h.buka(); w.ruang.push(h); return h;
  };
  return w;
}
const akhir = (h) => { const s = h.r.lihat(); return JSON.stringify([s.p, s.langkah, s.state]); };
async function kumpul(w, n, o) { const a = []; for (let i = 0; i < n; i++) a.push(w.hp("P" + i, i === 0, o)); while (a.some((h) => h.r.lihat().aku < 0) || a[0].r.lihat().kursi.length < n) await w.maju(1000); return a; }
async function sampaiSelesai(w, a, batas = 4e7) { const t0 = w.t; while (!a.every((h) => h.r.lihat().fase === "selesai")) { await w.maju(1000); assert.ok(w.t - t0 < batas, "permainan macet"); } }

for (const [apa, n, kali, sinyal] of [["sinyal bagus", 4, 30, {}], ["sinyal buruk", 4, 60, { buang: 0.2, ganda: 0.2, tunda: 900 }], ["sinyal sangat buruk", 4, 15, { buang: 0.45, ganda: 0.3, tunda: 2500 }], ["berdua dan bertiga, 10 putaran", 0, 30, { buang: 0.2, ganda: 0.2, tunda: 900, maks: 10 }]])
  test(`${kali} permainan sampai selesai, ${apa}: keadaan akhir sama di semua HP`, async () => {
    const awal = new Set();
    for (let k = 0; k < kali; k++) {
      const w = dunia({ ...sinyal, jeda: 0, benih: 100 + k }), a = await kumpul(w, n || 2 + (k % 2)); assert.ok(a[0].r.mulai(false)); await sampaiSelesai(w, a);
      a.forEach((h) => assert.equal(akhir(h), akhir(a[0]))); const s = a[0].r.lihat(); assert.ok(s.state.tamat); assert.equal(s.state.maks, sinyal.maks || 6); awal.add(s.langkah[0]);
    }
    assert.equal(awal.size, kali, "kode ruang selalu ABCDE, tetapi benihnya selalu lain");
  });

test("tuan dan tamu muat ulang di tengah permainan: pulih, selesai sama; main lagi memberi permainan lain", async () => {
  const w = dunia({ buang: 0.15, ganda: 0.1, tunda: 600, jeda: 200 }), a = await kumpul(w, 3); a[0].r.mulai(true);
  for (let i = 0; i < 5; i++) { await w.maju(5000); const n = a[0].r.lihat().langkah.length; a[i % 3].muatUlang(); await w.maju(3000); assert.ok(a[0].r.lihat().langkah.length >= n); }
  await sampaiSelesai(w, a); a.forEach((h) => assert.equal(akhir(h), akhir(a[0]))); const satu = a[0].r.lihat().langkah[0];
  assert.ok(a[0].r.lagi()); await w.maju(30000); a[0].r.mulai(false); await sampaiSelesai(w, a); a.forEach((h) => assert.equal(akhir(h), akhir(a[0]))); assert.notEqual(a[1].r.lihat().langkah[0], satu);
});

test("pemain diam: tiap keputusan menunggu 30 detik dulu, lalu dijalankan otomatis dan permainan tetap selesai", async () => {
  const w = dunia(), a = await kumpul(w, 2); a[1].main = false; a[0].r.mulai(false);
  while (a[0].r.lihat().state.giliran !== 1) await w.maju(200);
  const n = a[0].r.lihat().langkah.length; await w.maju(26000); assert.equal(a[0].r.lihat().langkah.length, n); const sisa = a[1].r.lihat().sisa; assert.ok(sisa > 0 && sisa < 16000, "sisa " + sisa);
  await w.maju(18000); assert.ok(a[0].r.lihat().langkah.length > n); await sampaiSelesai(w, a); a.forEach((h) => assert.equal(akhir(h), akhir(a[0])));
});

/* ---------- pesan jahat, segel asli ---------- */
const reda = async (w, ms) => { for (let i = 0; i < ms / 200; i++) { await w.maju(200); await new Promise((r) => setTimeout(r, 4)); } };
const bungkus = async (k, m) => { const d = JSON.stringify(m); return { i: k.id, d, s: await k.tandai("uji|ABCDE|" + d) }; };
const kunciHp = (h) => R.segel(JSON.parse(h.gudang.getItem("kk_ramai_uji")).ABCDE.kunci);
async function ruangAsli(n) {
  const w = dunia({ jeda: 0 }), a = []; for (let i = 0; i < n; i++) a.push(w.hp("P" + i, i === 0, { segel: R.segel, main: false }));
  for (let i = 0; i < 40 && a.some((h) => h.r.lihat().aku < 0); i++) { await new Promise((r) => setTimeout(r, 10)); await w.maju(1000); }
  assert.ok(a[0].r.mulai(false)); await reda(w, 2000); assert.ok(a.every((h) => h.r.lihat().langkah.length === 1), "pembuka sampai di semua HP"); return { w, a };
}

test("niat dari yang bukan gilirannya, dan niat aneh dari yang gilirannya, ditolak wasit", async () => {
  const { w, a } = await ruangAsli(3), s = a[0].r.lihat(), g = s.state.giliran, k = await Promise.all(a.map(kunciHp)); let u = 5;
  // kursi tidak selalu sama dengan urutan HP dibuat (siapa yang lebih dulu dijawab tuan), jadi kursi dibaca dari tiap HP
  const duduk = a.map((h) => h.r.lihat().aku), lain = a.find((h, i) => i > 0 && duduk[i] !== g);
  for (let i = 1; i < 3; i++) for (const x of duduk[i] === g ? [1, 12, 36, "mulai", 50, null, [1], { x: "lempar" }] : ["lempar", 1, "mulai"]) w.siar(await bungkus(k[i], { t: "niat", u: w.t + u++, p: s.p, n: 1, x }));
  assert.equal(lain.r.niat("lempar"), false); await reda(w, 1500); a.forEach((h) => assert.equal(h.r.lihat().langkah.length, 1));
});

test("tuan curang: langkah tidak sah atau benih rusak tetap ditolak tiap HP; pesan langkah dari tamu diabaikan", async () => {
  const { w, a } = await ruangAsli(3), k0 = await kunciHp(a[0]), k1 = await kunciHp(a[1]), p = a[0].r.lihat().p, dulu = akhir(a[2]);
  for (const l of [[37], [0], ["6"], [50], [null], [{}], ["<img src=x onerror=alert(1)>"], "66"]) w.siar(await bungkus(k0, { t: "langkah", u: w.t + 5, p, n: 1, l, sisa: 1 }));
  w.siar(await bungkus(k1, { t: "langkah", u: w.t + 5, p, n: 1, l: [6], sisa: 1 })); await reda(w, 1500); assert.equal(akhir(a[2]), dulu); assert.equal(akhir(a[1]), dulu);
});

/* ---------- jatah pesan ---------- */
test("jumlah pesan Realtime satu permainan (1 + jumlah penerima)", async () => {
  for (const [n, maks] of [[2, 6], [4, 6], [4, 10]]) {
    const w = dunia({ maks, mikir: 3000, tunda: 200 }), a = await kumpul(w, n), awal = w.kirim, t0 = w.t; a[0].r.mulai(false); await sampaiSelesai(w, a);
    const m = (w.kirim - awal) * n; console.log(`${n} orang, ${maks} putaran: ${a[0].r.lihat().langkah.length} langkah, ${w.kirim - awal} siaran, ${m} pesan, ${((w.t - t0) / 60000).toFixed(1)} menit`); assert.ok(m < 9000, "pesan " + m); // terukur 7.108 untuk yang terbesar
  }
});

test("halaman: memuat ruang daring, mengizinkan wss, dan tidak pernah memasang nama pemain sebagai HTML", () => {
  const baca = (f) => readFileSync(new URL("../kolam/" + f, import.meta.url), "utf8"), h = baca("juragan-mahakam/index.html"), js = baca("juragan-mahakam/juragan.js");
  assert.match(h, /daring-ramai\.js\?v=\d/); assert.match(h, /connect-src[^;]*wss:\/\/\*\.supabase\.co/); assert.match(baca("rak-game.js"), /"juragan-mahakam"[^\n]*"1–4 online"/); assert.doesNotMatch(js, /insertAdjacentHTML|outerHTML|document\.write|eval\(/);
});
