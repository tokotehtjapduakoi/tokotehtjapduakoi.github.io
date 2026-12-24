// Uji ruang 2 sampai 4 HP (kolam/game-bersama/daring-ramai.js) dengan bus tiruan yang membuang, menggandakan, dan membalik urutan pesan.
// Waktu tiruan, tidak menyentuh Supabase. Aturan yang dipakai: Ludo (kolam/ludo/inti.js, bagian daring).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const butuh = createRequire(import.meta.url);
const D = butuh("../kolam/game-bersama/daring-ramai.js"), L = butuh("../kolam/ludo/inti.js");

const napas = () => new Promise((r) => setImmediate(r));
// gudang tiruan = localStorage satu HP
const gudang = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
// segel cepat untuk ratusan permainan (segel asli ECDSA diuji terpisah di bawah)
let nomor = 0;
const segelCepat = (lama) => { const id = lama || "HP" + ++nomor; return Promise.resolve({ id, simpan: id, tandai: (d) => Promise.resolve(id + "#" + d.length), sah: (i, d, s) => Promise.resolve(s === i + "#" + d.length) }); };

function dunia({ buang = 0, ganda = 0, tunda = 0, benih = 1 } = {}) {
  const r = L.rng(benih), w = { t: 1e6, peserta: [], antre: [], jejak: [], r, buang, ganda, tunda, ruang: [] };
  w.sambung = (hp) => (nama, terima, keadaan) => {
    const aku = { hp, terima, hidup: true, keadaan }; w.peserta.push(aku); queueMicrotask(() => aku.hidup && keadaan(true));
    return { kirim: (m) => { if (aku.hidup) w.siar(m, aku); }, tutup: () => { aku.hidup = false; } };
  };
  w.siar = (m, dari) => {
    const isi = JSON.stringify(m); w.jejak.push(JSON.parse(isi));
    for (const p of w.peserta) {
      if (p === dari || !p.hidup || p.hp.mati || (dari && dari.hp.mati)) continue;
      const kali = r() < w.buang ? 0 : r() < w.ganda ? 2 : 1;
      for (let i = 0; i < kali; i++) w.antre.push({ t: w.t + Math.floor(r() * w.tunda), p, isi });
    }
  };
  w.maju = async (ms, langkah = 200) => {
    for (const akhir = w.t + ms; w.t < akhir;) {
      w.t += langkah;
      const siap = w.antre.filter((x) => x.t <= w.t).sort((a, b) => a.t - b.t); w.antre = w.antre.filter((x) => x.t > w.t);
      siap.forEach((x) => x.p.hidup && !x.p.hp.mati && x.p.terima(JSON.parse(x.isi)));
      if (Math.floor(w.t / 1000) !== Math.floor((w.t - langkah) / 1000)) w.ruang.forEach((h) => h.r && !h.mati && h.r.detak());
      await napas();
    }
  };
  // satu HP: pemain sungguhan yang langsung menekan tombol saat gilirannya
  w.hp = (nama, tuan, o = {}) => {
    const h = { nama, tuan, kabar: [], gudang: o.gudang || gudang(), mati: false, main: o.main !== false };
    h.buka = () => {
      h.r = D.ruang({ game: "uji", kode: "ABCDE", tuan, nama, aturan: { ...L.daring, jeda: () => o.jeda || 0 }, sambung: w.sambung(h), segel: o.segel || segelCepat, gudang: h.gudang, kini: () => w.t, tanpaJam: true,
        ubah: (apa, data) => { h.kabar.push(data === undefined ? apa : [apa, data]); h.gerak(); } });
    };
    h.gerak = () => {
      if (!h.main || !h.r) return; const s = h.r.lihat(); if (s.fase !== "main" || L.daring.giliran(s.state) !== s.aku) return;
      h.r.niat(s.state.dadu == null ? "lempar" : 10 + L.pilih(s.state, "mudah", r));
    };
    h.muatUlang = () => { h.r.tutup(); h.buka(); };
    h.buka(); w.ruang.push(h); return h;
  };
  return w;
}
const akhir = (h) => { const s = h.r.lihat(); return JSON.stringify([s.p, s.langkah, s.state]); };
async function kumpul(w, n, o) { const a = []; for (let i = 0; i < n; i++) a.push(w.hp("P" + i, i === 0, o)); await w.maju(20000); return a; }
async function sampaiSelesai(w, a, batas = 2e7) { const t0 = w.t; while (!a.every((h) => h.r.lihat().fase === "selesai")) { await w.maju(1000); assert.ok(w.t - t0 < batas, "permainan macet"); } }

test("nama dibersihkan: 12 huruf, tanpa tanda HTML, emoji, atau tanda arah", () => {
  assert.equal(D.bersihNama("  Budi   Santoso Wijaya "), "Budi Santoso");
  assert.equal(D.bersihNama("<img src=x>"), "img srcx");
  assert.equal(D.bersihNama("\u202eIbu\u200b \u{1F600}Ani"), "Ibu Ani");
  assert.equal(D.bersihNama({ toString: () => "x" }), ""); assert.equal(D.bersihNama(null), "");
  assert.ok([...D.bersihNama("é".repeat(50))].length <= 12);
});

test("lobi: empat orang masuk, semua melihat daftar yang sama; orang ke-5 ditolak sopan", async () => {
  const w = dunia(), a = await kumpul(w, 4);
  for (const [i, h] of a.entries()) { const s = h.r.lihat(); assert.deepEqual(s.kursi.map((k) => k.nama), ["P0", "P1", "P2", "P3"]); assert.equal(s.aku, i); assert.equal(s.fase, "lobi"); }
  const e = w.hp("P4", false); await w.maju(5000);
  assert.ok(e.kabar.some((k) => k[0] === "tolak" && k[1] === "penuh"));
  assert.equal(a[0].r.lihat().kursi.length, 4);
});

test("mulai: hanya tuan, minimal 2 orang; kursi kosong bisa diisi komputer; yang baru datang ditolak", async () => {
  const w = dunia(), t = w.hp("A", true, { main: false }); await w.maju(2000);
  assert.equal(t.r.mulai(true), false);
  const b = w.hp("B", false, { main: false }); await w.maju(3000);
  assert.equal(b.r.mulai(true), false);
  assert.equal(t.r.mulai(true), true); await w.maju(2000);
  const s = b.r.lihat(); assert.equal(s.fase, "main"); assert.equal(s.kursi.length, 4); assert.deepEqual(s.kursi.map((k) => k.komputer), [false, false, true, true]);
  const c = w.hp("C", false); await w.maju(4000);
  assert.ok(c.kabar.some((k) => k[0] === "tolak" && k[1] === "mulai"));
});

test("ganti nama di lobi terlihat di semua HP", async () => {
  const w = dunia(), a = await kumpul(w, 3);
  a[2].r.nama("<b>Sari"); a[0].r.nama("Tuan"); await w.maju(3000);
  a.forEach((h) => assert.deepEqual(h.r.lihat().kursi.map((k) => k.nama), ["Tuan", "P1", "bSari"]));
});

for (const [apa, n, kali, sinyal] of [["sinyal bagus", 4, 40, {}], ["sinyal buruk", 4, 100, { buang: 0.2, ganda: 0.2, tunda: 900 }], ["sinyal sangat buruk", 4, 30, { buang: 0.45, ganda: 0.3, tunda: 2500 }], ["berdua dan bertiga, sinyal buruk", 0, 60, { buang: 0.2, ganda: 0.2, tunda: 900 }]])
  test(`${kali} permainan sampai selesai, ${apa}: keadaan akhir sama di semua HP`, async () => {
    for (let k = 0; k < kali; k++) {
      const w = dunia({ ...sinyal, benih: 100 + k }), a = await kumpul(w, n || 2 + (k % 2));
      while (a.some((h) => h.r.lihat().aku < 0)) await w.maju(1000);
      const m = a[0].r.lihat().kursi.length; assert.equal(m, a.length);
      assert.ok(a[0].r.mulai(false)); await sampaiSelesai(w, a);
      a.forEach((h) => assert.equal(akhir(h), akhir(a[0])));
      const s = a[0].r.lihat(); assert.ok(s.state.selesai);
      let ulang = L.daring.mulai(m); s.langkah.forEach((l) => { ulang = L.daring.langkah(ulang, l); }); assert.deepEqual(ulang, s.state);
    }
  });

test("main lagi: kembali ke lobi dengan orang yang sama, lalu permainan kedua sampai selesai", async () => {
  const w = dunia({ buang: 0.15, ganda: 0.1, tunda: 500 }), a = await kumpul(w, 3);
  a[0].r.mulai(true); await sampaiSelesai(w, a); const satu = akhir(a[0]);
  assert.equal(a[1].r.lagi(), false); assert.equal(a[0].r.lagi(), true); await w.maju(30000);
  a.forEach((h) => { assert.equal(h.r.lihat().fase, "lobi"); assert.equal(h.r.lihat().kursi.length, 3); });
  a[0].r.mulai(false); await sampaiSelesai(w, a);
  a.forEach((h) => assert.equal(akhir(h), akhir(a[0]))); assert.notEqual(akhir(a[0]), satu);
});

test("tamu muat ulang: kursi dan permainan yang sama", async () => {
  const w = dunia(), a = await kumpul(w, 3, { main: false }); a[0].r.mulai(false); await w.maju(1000);
  a.forEach((h) => { h.main = true; }); a[0].gerak(); await w.maju(6000); a[1].muatUlang(); await w.maju(6000);
  assert.equal(a[1].r.lihat().aku, 1); assert.equal(a[1].r.lihat().fase, a[0].r.lihat().fase);
  await sampaiSelesai(w, a); a.forEach((h) => assert.equal(akhir(h), akhir(a[0])));
});

test("tuan muat ulang berkali-kali di tengah permainan: pulih dari simpanannya, selesai sama", async () => {
  const w = dunia({ buang: 0.15, ganda: 0.1, tunda: 600 }), a = await kumpul(w, 4); a[0].r.mulai(false);
  for (let i = 0; i < 6; i++) { await w.maju(9000); const n = a[0].r.lihat().langkah.length; a[0].muatUlang(); await w.maju(600); assert.ok(a[0].r.lihat().langkah.length >= n); }
  await sampaiSelesai(w, a); a.forEach((h) => assert.equal(akhir(h), akhir(a[0])));
});

test("simpanan tuan yang rusak diabaikan, tidak membuat galat", async () => {
  for (const ubah of [(d) => { d.ABCDE.isi.langkah = [6, 99]; }, (d) => { d.ABCDE.isi.kursi = "x"; }, (d) => { d.ABCDE = null; }]) {
    const w = dunia(), a = await kumpul(w, 2, { main: false }); a[0].r.mulai(false); await w.maju(1000);
    const k = "kk_ramai_uji", d = JSON.parse(a[0].gudang.getItem(k)); ubah(d); a[0].r.tutup(); a[0].gudang.setItem(k, JSON.stringify(d)); a[0].buka(); await w.maju(1000);
    assert.equal(a[0].r.lihat().fase, "lobi"); assert.equal(a[0].r.lihat().aku, 0);
  }
});

test("pemain pergi: lemah, lalu ±50 detik kursinya dijalankan tuan; kembali = mengambil alih lagi", async () => {
  const w = dunia(), a = await kumpul(w, 2, { main: false }); a[0].r.mulai(false); await w.maju(1000);
  a[1].mati = true; await w.maju(30000);
  assert.equal(a[0].r.lihat().kursi[1].hadir, 1);
  await w.maju(22000); assert.equal(a[0].r.lihat().kursi[1].hadir, 2);
  const t0 = w.t; a[0].main = true; a[0].gerak();
  while (L.daring.giliran(a[0].r.lihat().state) !== 1) await w.maju(200);
  const n = a[0].r.lihat().langkah.length; await w.maju(3000);
  assert.ok(a[0].r.lihat().langkah.length > n, "komputer menjalankan tanpa menunggu 30 detik"); assert.ok(w.t - t0 < 60000);
  a[1].mati = false; await w.maju(13000);
  assert.equal(a[0].r.lihat().kursi[1].hadir, 0); a[1].main = true; a[1].gerak();
  await sampaiSelesai(w, a); assert.equal(akhir(a[1]), akhir(a[0]));
});

test("menekan Keluar di tengah permainan: langsung dijalankan komputer; di lobi: hilang dari daftar", async () => {
  const w = dunia(), a = await kumpul(w, 3, { main: false });
  a[2].r.keluar(); await w.maju(2000); assert.equal(a[0].r.lihat().kursi.length, 2); assert.equal(a[1].r.lihat().kursi.length, 2);
  a[0].r.mulai(false); await w.maju(1000); a[1].r.keluar(); await w.maju(2000); assert.equal(a[0].r.lihat().kursi[1].hadir, 2);
});

test("giliran diam 30 detik dijalankan otomatis, hitung mundur terlihat di HP lain", async () => {
  const w = dunia(), a = await kumpul(w, 2, { main: false }); a[0].r.mulai(false); await w.maju(10000);
  const sisa = a[1].r.lihat().sisa; assert.ok(sisa > 15000 && sisa <= 22000, "sisa " + sisa);
  assert.equal(a[1].r.lihat().langkah.length, 0); await w.maju(23000);
  assert.ok(a[1].r.lihat().langkah.length >= 1);
});

test("hitung mundur sudah benar sejak permainan dibuka di HP tamu", async () => {
  const w = dunia(), a = await kumpul(w, 2, { main: false }), lihat = []; a[1].gerak = () => { const s = a[1].r.lihat(); if (s.fase === "main") lihat.push(s.sisa); };
  a[0].r.mulai(false); await w.maju(1000); assert.ok(lihat.length && lihat.every((x) => x > 25000), String(lihat));
});

test("tuan pergi: semua diberi tahu, permainan tidak hilang; tuan keluar = ruang bubar", async () => {
  const w = dunia(), a = await kumpul(w, 3, { main: false }); a[0].r.mulai(false); await w.maju(1000);
  a[0].mati = true; await w.maju(30000); assert.equal(a[1].r.lihat().hadirTuan, 1);
  await w.maju(22000); assert.equal(a[1].r.lihat().hadirTuan, 2); assert.equal(a[1].r.lihat().fase, "main");
  a[0].mati = false; await w.maju(9000); assert.equal(a[1].r.lihat().hadirTuan, 0);
  assert.ok(a[0].r.lihat().kursi.every((k) => k.hadir === 0), "bangun dari tidur tidak membuat semua orang dianggap pergi");
  a[0].r.keluar(); await w.maju(1000); assert.ok(a[1].kabar.includes("bubar") && a[2].kabar.includes("bubar"));
});

test("reaksi: pilihan tetap, 1 per 3 detik, hanya dari pemain di ruang", async () => {
  const w = dunia(), a = await kumpul(w, 3), hit = () => a[0].kabar.filter((k) => k[0] === "reaksi").length;
  assert.equal(a[1].r.reaksi(2), true); assert.equal(a[1].r.reaksi(1), false); await w.maju(1000);
  assert.deepEqual(a[0].kabar.find((k) => k[0] === "reaksi")[1], { kursi: 1, r: 2 }); assert.equal(hit(), 1);
  assert.equal(a[1].r.reaksi(9), false); assert.equal(a[1].r.reaksi("<b>"), false);
  await w.maju(3000); assert.equal(a[1].r.reaksi(0), true); await w.maju(1000); assert.equal(hit(), 2);
});

/* ---------- pesan jahat, dengan segel asli (ECDSA) ---------- */
async function ruangAsli(n = 3) {
  const w = dunia(), a = []; for (let i = 0; i < n; i++) { a.push(w.hp("P" + i, i === 0, { segel: D.segel, main: false })); }
  for (let i = 0; i < 40 && a.some((h) => h.r.lihat().aku < 0); i++) { await new Promise((r) => setTimeout(r, 10)); await w.maju(1000); }
  assert.ok(a.every((h) => h.r.lihat().aku >= 0)); assert.ok(a[0].r.mulai(false)); await reda(w, 2000);
  return { w, a };
}
const reda = async (w, ms) => { for (let i = 0; i < ms / 200; i++) { await w.maju(200); await new Promise((r) => setTimeout(r, 4)); } };
const bungkus = async (segel, m) => { const d = JSON.stringify(m); return { i: segel.id, d, s: await segel.tandai("uji|ABCDE|" + d) }; };
const kunciHp = (h) => D.segel(JSON.parse(h.gudang.getItem("kk_ramai_uji")).ABCDE.kunci);

test("segel asli: permainan jalan, niat pemain yang bukan gilirannya ditolak", async () => {
  const { w, a } = await ruangAsli();
  assert.equal(a[1].r.niat("lempar"), false, "HP jujur tidak mengirim");
  const k1 = await kunciHp(a[1]), p = a[0].r.lihat().p;
  for (const x of ["lempar", 10, 6]) w.siar(await bungkus(k1, { t: "niat", u: w.t + 5, p, n: 0, x })); await reda(w, 1000);
  assert.equal(a[0].r.lihat().langkah.length, 0);
  assert.equal(a[0].r.niat("lempar"), true); await reda(w, 1000);
  a.forEach((h) => assert.equal(akhir(h), akhir(a[0]))); assert.equal(a[2].r.lihat().langkah.length, 1);
});

test("niat aneh dari pemain yang sedang giliran tidak merusak: hanya permintaan sah yang jalan", async () => {
  const { w, a } = await ruangAsli(2), k0 = await kunciHp(a[1]);
  while (L.daring.giliran(a[0].r.lihat().state) !== 1) { a[0].r.niat(a[0].r.lihat().state.dadu == null ? "lempar" : 10); await reda(w, 400); }
  const s = a[0].r.lihat(), n = s.langkah.length;
  for (const x of [6, "6", 11, -1, null, { d: 6 }, [6], "__proto__"]) w.siar(await bungkus(k0, { t: "niat", u: w.t + 5, p: s.p, n, x }));
  w.siar(await bungkus(k0, { t: "niat", u: w.t + 5, p: s.p, n: n + 1, x: "lempar" })); await reda(w, 1000);
  assert.equal(a[0].r.lihat().langkah.length, n);
});

test("langkah palsu yang mengaku dari tuan ditolak: tanda tangan salah, id tuan ditiru, atau pesan lama diputar ulang di ruang lain", async () => {
  const { w, a } = await ruangAsli(), p = a[0].r.lihat().p, idTuan = (await kunciHp(a[0])).id, jahat = await D.segel(), k1 = await kunciHp(a[1]);
  const palsu = { t: "langkah", u: w.t + 9, p, n: 0, l: [6, 10], sisa: 1 };
  w.siar(await bungkus(jahat, palsu)); w.siar(await bungkus(k1, palsu));
  const tiru = await bungkus(jahat, palsu); tiru.i = idTuan; w.siar(tiru);
  w.siar({ i: idTuan, d: JSON.stringify(palsu), s: "AAAA" }); w.siar({ i: idTuan, d: JSON.stringify(palsu) });
  const lain = JSON.stringify(palsu); w.siar({ i: idTuan, d: lain, s: await (await kunciHp(a[0])).tandai("uji|ZZZZZ|" + lain) });
  w.siar(await bungkus(k1, { t: "lobi", u: w.t + 99, p: 9, fase: "lobi", n: 0, sisa: 0, kursi: [{ id: k1.id, nama: "x", h: 0 }] })); w.siar(await bungkus(k1, { t: "tolak", ke: (await kunciHp(a[2])).id, sebab: "penuh" }));
  await reda(w, 1500);
  a.forEach((h) => { assert.equal(h.r.lihat().langkah.length, 0); assert.equal(h.r.lihat().p, p); assert.ok(!h.kabar.some((k) => k[0] === "tolak")); });
});

test("tuan yang curang: langkah tidak sah dalam daftar bertanda tangan benar tetap ditolak aturan", async () => {
  const { w, a } = await ruangAsli(), k = await kunciHp(a[0]), p = a[0].r.lihat().p;
  for (const l of [[7], [0], ["6"], [10], [6, 14], [{}], [null], "66"]) w.siar(await bungkus(k, { t: "langkah", u: w.t + 5, p, n: 0, l, sisa: 1 }));
  await reda(w, 1000); assert.ok(a[1].r.lihat().langkah.length <= 1); a[1].r.lihat().langkah.forEach((x) => assert.ok(x >= 1 && x <= 6));
});

test("pesan sampah tidak membuat galat dan tidak mengubah apa pun", async () => {
  const { w, a } = await ruangAsli(), k1 = await kunciHp(a[1]), k0 = await kunciHp(a[0]), dulu = a.map(akhir);
  for (const m of [null, 1, "x", [], {}, { i: 1 }, { i: "a", d: "{", s: "b" }, { i: k1.id, d: "x".repeat(2e5), s: "" }]) w.siar(m);
  for (const k of [k0, k1]) for (const t of ["halo", "dup", "niat", "lobi", "langkah", "reaksi", "tolak", "constructor", 5])
    for (const isi of [{}, { p: {}, n: "1", l: 3, kursi: [null], x: {}, nama: {}, r: -1, u: "z" }, { p: 1, n: -5, l: [], u: 1, kursi: Array(50).fill({ id: "x" }) }]) w.siar(await bungkus(k, { t, ...isi }));
  await reda(w, 2000); assert.deepEqual(a.map(akhir), dulu);
});

test("pamit lama yang diputar ulang orang lain tidak mengeluarkan pemain", async () => {
  const { w, a } = await ruangAsli(), k1 = await kunciHp(a[1]);
  const lama = await bungkus(k1, { t: "pamit", u: 5 }); w.siar(lama); await reda(w, 1000);
  assert.equal(a[0].r.lihat().kursi[1].hadir, 0);
});

test("tanpa saluran atau tanpa kunci: kabar tidak-bisa, tanpa galat", async () => {
  for (const o of [{ sambung: () => null }, { segel: () => Promise.reject(new Error("x")) }]) {
    const k = []; const r = D.ruang({ game: "uji", kode: "ABCDE", tuan: true, nama: "", aturan: L.daring, gudang: gudang(), tanpaJam: true, sambung: () => ({ kirim() {}, tutup() {} }), segel: segelCepat, ubah: (x) => k.push(x), ...o });
    await napas(); await napas(); assert.ok(k.includes("tidak-bisa")); r.tutup();
  }
});

test("hemat jatah pesan: ruang berempat yang diam 10 menit di bawah 1000 pesan (1 kirim + tiap penerima)", async () => {
  const w = dunia(), a = await kumpul(w, 4, { main: false }), awal = w.jejak.length;
  await w.maju(600000);
  const n = (w.jejak.length - awal) * a.length; assert.ok(n < 1000, "pesan " + n);
});
