// Struk berbingkai: paket gambar lengkap, foto 3:4 / 4:3, QR terbaca, teks otomatis, dan halaman QR tidak salah tempel video.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const B = new URL("../booth/", import.meta.url), D = JSON.parse(fs.readFileSync(new URL("struk/daftar.json", B), "utf8"));
const w = { BOOTH_CONFIG: {}, localStorage: { getItem: () => null }, navigator: {}, console, Intl, fetch: async () => ({ ok: true, json: async () => D }) };
w.window = w; w.globalThis = w; vm.createContext(w);
for (const f of ["inti.js", "struk-bingkai.js", "m/hidup.js"]) vm.runInContext(fs.readFileSync(new URL(f, B), "utf8"), w);
const S = w.StrukBingkai;

test("setiap desain punya 8 paket + 2 gambar kecil, jumlah foto sesuai, rasio aman untuk rombongan", async () => {
  await S.muatDaftar();
  const konsep = new Set(S.URUT.map(S.konsep)).size; assert.ok(konsep >= 25); assert.equal(S.URUT.length, 11 + konsep * 8); // 11 lama + tiap konsep x 8 nomor (hanya lembar 4R potong)
  for (const j of ["kar", "kop", "kal", "pes", "luk", "kon"]) assert.ok(fs.existsSync(new URL(`struk/${S.contoh(j, "v", 80, "kecil")}.webp`, B)), `${j} kecil`); // contoh di "Mau foto apa?"
  const semua = S.jumlah().flatMap(n => S.untuk(n)); assert.equal(semua.length, konsep * 4);
  for (const j of semua) for (const a of ["v", "h"]) {
    assert.ok(fs.existsSync(new URL(`struk/${S.contoh(j, a)}.webp`, B)), `${j}-${a} besar`); // deretan geser pilih frame
    for (const mm of [80, 58]) {
      const L = S.tata(j, a, mm), lebar = mm === 80 ? 576 : 384;
      assert.equal(L.shots, S.DESAIN[j][2], `${j} ${a} ${mm}: jumlah foto`);
      assert.equal(a === "v" ? L.w : L.h, lebar, `${j} ${a} ${mm}: lebar kertas`);
      assert.equal(a === "v" ? L.h : L.w, 2400, `${j} ${a} ${mm}: panjang 30 cm`);
      assert.equal(L.mini.length, L.shots === 1 && !L.qr.d ? 4 : 0, `${j} ${a} ${mm}: isi 1 foto punya 4 kotak mini`); // bingkai baru (qr.d): satu foto besar saja
      for (const s of L.mini) assert.ok(s.w * s.h < L.slots[0].w * L.slots[0].h, `${j} ${a} ${mm}: kotak mini lebih kecil dari foto utama`);
      for (const s of [...L.slots, ...L.mini]) {
        const r = s.w / s.h;
        assert.ok(Math.abs(r - 0.75) < 0.03 || Math.abs(r - 4 / 3) < 0.04, `${j} ${a} ${mm}: rasio ${r}`);
        assert.ok(s.x >= -8 && s.y >= -8 && s.x + s.w <= L.w + 8 && s.y + s.h <= L.h + 8, `${j} ${a} ${mm}: foto keluar kertas`);
      }
      for (const k of ["w", "c"]) {
        const m = D[`${j}-${a}-${mm}p-${k}`];
        assert.ok(fs.existsSync(new URL(`struk/${j}-${a}-${mm}p-${k}.webp`, B)), `${j}-${a}-${mm}p-${k}`);
        for (const q of [].concat(m.qr)) assert.ok(q.s >= 100, `${j} ${a} ${mm}: QR ${q.s} titik, terlalu kecil untuk thermal`);
        for (const t of m.teks) { assert.equal(t.baris, 1, `${j} ${a} ${mm}: "${t.t}" patah baris`); assert.match(t.t, /\{(dmY|dmy|dMY|dm|jam|no|(?:tgl|hari)(?:[+-]1)?|\w+@\w[+-]?\d*|[bB]ulan|thn|nasib|[bh][123])\}/); }
      }
    }
  }
});

test("isi 1 foto: kotak mini memakai foto, cermin, dan geseran wajah yang sama dengan foto utama", () => {
  const f = {}, o = { shots: [f], mirror: [true], muka: [{ z: 1.2 }], lang: "id" };
  for (let k = 0; k < 4; k++) { const n = S.nomorMini(k), m = S.opsiMini(o, k); assert.equal(m.shots[n], f); assert.equal(m.mirror[n], true); assert.equal(m.muka[n].z, 1.2); assert.equal(m.lang, "id"); }
  assert.equal(new Set([0, 1, 2, 3].map(S.nomorMini)).size, 4); // empat lukisan berbeda
  assert.equal(S.opsiMini({ shots: [], mirror: true }, 0).mirror, true);
});

test("tanggal, jam WITA, dan nomor bon terisi", () => {
  const t = new Date("2027-05-06T16:05:00Z"); // 00.05 WITA, 7 Mei
  assert.equal(S.isiTeks("BON {no} · {dmy} · {jam}", t, "0042", "id"), "BON 0042 · 07.05.27 · 00:05");
  assert.equal(S.isiTeks("{dMY}", t, "1", "id"), "07 MEI 2027");
  assert.equal(S.isiTeks("{dMY}", t, "1", "en"), "07 MAY 2027");
});

test("halaman QR: video hanya ditempel pada struk lama", () => {
  const H = w.BoothHidup;
  assert.equal(H.cocok("receipt", 600, 1800), true);
  assert.equal(H.cocok("strip2", 1200, 3600), true);
  for (const k of Object.keys(D).filter(k => !/-(4r|st)-w$/.test(k))) assert.equal(H.cocok("receipt", D[k].w * 2, D[k].h * 2), false, k);
});

test("kalender: tanggal, hari, bulan mengikuti WITA dan bahasa", () => {
  const t = new Date("2027-05-06T16:05:00Z"); // 7 Mei 2027 = Jumat di Samarinda
  assert.equal(S.isiTeks("{hari} {tgl} {bulan} {thn}", t, "1", "id"), "JUMAT 7 MEI 2027");
  assert.equal(S.isiTeks("{hari} {tgl} {bulan} {thn}", t, "1", "en"), "FRIDAY 7 MAY 2027");
  assert.ok(!S.isiTeks("{nasib}", t, "1", "id").includes("{"));
});

test("struk lama tidak bisa dipilih lagi, tetapi 1, 2, 3, dan 4 foto selalu tersedia", () => {
  const b = fs.readFileSync(new URL("booth.js", B), "utf8");
  assert.doesNotMatch(b, /["']klasik["']/);
  assert.deepEqual([...new Set(S.URUT.map(j => S.DESAIN[j][2]))].sort(), [1, 2, 3, 4, 5, 6, 7, 8]); assert.deepEqual([...S.jumlah()], [1, 2, 3, 4]);
  assert.ok(S.ada(b.match(/struk:"(\w+)",arah:"v"/)[1]), "struk bawaan harus desain baru");
  assert.ok(w.BoothInti.STRUK.klasik, "gambar struk lama tetap bisa dirender");
});

test("kalender: saran Baik untuk / Hindari berganti tiap hari WITA, muat di kolom 58 mm", () => {
  const isi = h => ["b1", "b2", "b3", "h1", "h2", "h3"].map(k => S.isiTeks(`{${k}}`, new Date(Date.UTC(2026, 11, 20 + h, 4)), "1", "id")), semua = [];
  for (let h = 0; h < 7; h++) for (const t of isi(h)) { assert.ok(t && !/[{}]|undefined/.test(t), `hari ${h}: ${t}`); assert.ok(t.length <= 12, `${t}: kepanjangan`); semua.push(t); }
  assert.equal(new Set(semua).size, 42, "tidak ada saran yang berulang dalam seminggu");
  assert.equal(S.isiTeks("{b1}", new Date("2026-12-22T15:59:00Z"), "1", "id"), isi(2)[0]); // 23.59 WITA masih Selasa
  assert.equal(S.isiTeks("{b1}", new Date("2026-12-22T16:01:00Z"), "1", "id"), isi(3)[0]); // 00.01 WITA sudah Rabu
  for (const a of ["v", "h"]) for (const mm of [58, 80]) for (const k of ["w", "c"]) for (const j of ["kal", "kal1", "kal2", "kal3", "kal4"]) if (!D[`${j}-${a}-${mm}${j === "kal" ? "" : "p"}-${k}`].qr?.d) assert.equal(D[`${j}-${a}-${mm}${j === "kal" ? "" : "p"}-${k}`].teks.filter(t => /^\{[bh][123]\}$/.test(t.t) && (j === "kal" ? t.a === "center" : t.m > 0)).length, 6, `${j} ${a} ${mm} ${k}`);
});

test('gambar contoh di "Mau foto apa?" diunduh lebih dulu, frame lain hanya yang tampil di kipas', async () => { // Safari 4G: 86 gambar sekaligus membuat contohnya kosong ±6 detik
  const { readFileSync } = await import('node:fs'), js = readFileSync(new URL('../booth/booth.js', import.meta.url), 'utf8')
  const kode = js.match(/^const CONTOH=.*$/m)[0] + js.match(/^let stokKipas[\s\S]*?^const siapkanKipas=.*$/m)[0], minta = []
  class Image { set src(u) { minta.push(u) } decode() { return new Promise(ok => { this.ok = ok; tunggu.push(ok) }) } }
  const tunggu = [], SB = { jumlah: () => [1, 2, 3, 4], untuk: n => 'abcdefghijkl'.split('').map(x => x + n), contoh: S.contoh.bind(S), kini: S.kini }
  const siap = new Function('Image', 'SB', kode + 'return siapkanKipas')(Image, SB)
  siap(); assert.equal(minta.length, 6); assert.ok(minta.every(u => u.endsWith('-v-30-kecil.webp')))
  tunggu.forEach(ok => ok()); await new Promise(ok => setTimeout(ok)); const besar = minta.slice(6)
  assert.ok(besar.length > 0 && besar.length <= 30, String(besar.length)); for (const x of ['kar1-v', 'kap4-h', 'a1-v', 'c4-h']) assert.ok(besar.includes(`struk/${x}-30-besar.webp`), x)
  assert.ok(!besar.includes('struk/d1-v-30-besar.webp')); siap(); assert.equal(minta.length, 6 + besar.length)
})
