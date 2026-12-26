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
  assert.equal(S.URUT.length, 87);
  for (const j of S.URUT.filter(j => !S.DESAIN[j][3])) for (const a of ["v", "h"]) { // [3] = hanya kertas foto
    if (!/\d$/.test(j)) assert.ok(fs.existsSync(new URL(`struk/${j}-${a}-kecil.webp`, B)), `${j}-${a} kecil`);
    assert.ok(fs.existsSync(new URL(`struk/${j}-${a}-besar.webp`, B)), `${j}-${a} besar`); // deretan geser pilih frame
    for (const mm of [80, 58]) {
      const L = S.tata(j, a, mm), lebar = mm === 80 ? 576 : 384;
      assert.equal(L.shots, S.DESAIN[j][2], `${j} ${a} ${mm}: jumlah foto`);
      assert.equal(a === "v" ? L.w : L.h, lebar, `${j} ${a} ${mm}: lebar kertas`);
      for (const s of L.slots) {
        const r = s.w / s.h;
        assert.ok(Math.abs(r - 0.75) < 0.03 || Math.abs(r - 4 / 3) < 0.04, `${j} ${a} ${mm}: rasio ${r}`);
        assert.ok(s.x >= -8 && s.y >= -8 && s.x + s.w <= L.w + 8 && s.y + s.h <= L.h + 8, `${j} ${a} ${mm}: foto keluar kertas`);
      }
      for (const k of ["w", "c"]) {
        const m = D[`${j}-${a}-${mm}-${k}`];
        assert.ok(fs.existsSync(new URL(`struk/${j}-${a}-${mm}-${k}.webp`, B)), `${j}-${a}-${mm}-${k}`);
        assert.ok(m.qr.s >= 100, `${j} ${a} ${mm}: QR ${m.qr.s} titik, terlalu kecil untuk thermal`);
        for (const t of m.teks) { assert.equal(t.baris, 1, `${j} ${a} ${mm}: "${t.t}" patah baris`); assert.match(t.t, /\{(dmY|dmy|dMY|dm|jam|no|(?:tgl|hari)(?:[+-]1)?|[bB]ulan|thn|nasib|[bh][123])\}/); }
      }
    }
  }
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
  assert.deepEqual([...new Set(S.URUT.map(j => S.DESAIN[j][2]))].sort(), [1, 2, 3, 4]);
  assert.ok(S.ada(b.match(/struk:"(\w+)",arah:"v"/)[1]), "struk bawaan harus desain baru");
  assert.ok(w.BoothInti.STRUK.klasik, "gambar struk lama tetap bisa dirender");
});

test("kalender: saran Baik untuk / Hindari berganti tiap hari WITA, muat di kolom 58 mm", () => {
  const isi = h => ["b1", "b2", "b3", "h1", "h2", "h3"].map(k => S.isiTeks(`{${k}}`, new Date(Date.UTC(2026, 11, 20 + h, 4)), "1", "id")), semua = [];
  for (let h = 0; h < 7; h++) for (const t of isi(h)) { assert.ok(t && !/[{}]|undefined/.test(t), `hari ${h}: ${t}`); assert.ok(t.length <= 12, `${t}: kepanjangan`); semua.push(t); }
  assert.equal(new Set(semua).size, 42, "tidak ada saran yang berulang dalam seminggu");
  assert.equal(S.isiTeks("{b1}", new Date("2026-12-22T15:59:00Z"), "1", "id"), isi(2)[0]); // 23.59 WITA masih Selasa
  assert.equal(S.isiTeks("{b1}", new Date("2026-12-22T16:01:00Z"), "1", "id"), isi(3)[0]); // 00.01 WITA sudah Rabu
  for (const a of ["v", "h"]) for (const mm of [58, 80]) for (const k of ["w", "c"]) assert.equal(D[`kal-${a}-${mm}-${k}`].teks.filter(t => /^\{[bh][123]\}$/.test(t.t) && t.a === "center").length, 6, `kal ${a} ${mm} ${k}`);
});

test('gambar contoh di "Mau foto apa?" diunduh lebih dulu, frame lain hanya yang tampil di kipas', async () => { // Safari 4G: 86 gambar sekaligus membuat contohnya kosong ±6 detik
  const { readFileSync } = await import('node:fs'), js = readFileSync(new URL('../booth/booth.js', import.meta.url), 'utf8')
  const kode = js.match(/^const CONTOH=.*$/m)[0] + js.match(/^let stokKipas[\s\S]*?^const siapkanKipas=.*$/m)[0], minta = []
  class Image { set src(u) { minta.push(u) } decode() { return new Promise(ok => { this.ok = ok; tunggu.push(ok) }) } }
  const tunggu = [], SB = { jumlah: () => [1, 2, 3, 4], untuk: n => 'abcdefghijkl'.split('').map(x => x + n) }
  const siap = new Function('Image', 'SB', kode + 'return siapkanKipas')(Image, SB)
  siap(); assert.equal(minta.length, 6); assert.ok(minta.every(u => u.endsWith('-v-kecil.webp')))
  tunggu.forEach(ok => ok()); await new Promise(ok => setTimeout(ok)); const besar = minta.slice(6)
  assert.ok(besar.length > 0 && besar.length <= 30, String(besar.length)); for (const x of ['kar-v', 'kap-h', 'a1-v', 'c4-h']) assert.ok(besar.includes(`struk/${x}-besar.webp`), x)
  assert.ok(!besar.includes('struk/d1-v-besar.webp')); siap(); assert.equal(minta.length, 6 + besar.length)
})
