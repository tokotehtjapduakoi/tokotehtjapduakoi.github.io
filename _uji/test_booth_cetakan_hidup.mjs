// Cetakan Hidup: QR kenangan di semua cetakan foto (4R, strip, grid, kartu, poster, tiket) dan kotak video di halaman QR.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

function muat(merek) {
  const w = { BOOTH_CONFIG: merek ? { merek } : {}, localStorage: { getItem: () => null }, navigator: {}, console };
  w.window = w; w.globalThis = w; vm.createContext(w);
  for (const f of ["booth/inti.js", "booth/cetak.js", "booth/m/hidup.js"]) vm.runInContext(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), w);
  return w;
}
const LAYOUT = ["single", "strip2", "strip3", "strip4", "grid4", "card", "poster", "tiket"];
const tabrak = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const merek of ["koi", "dk"]) test(`QR cetak ${merek}: muat di kertas, tidak menutup foto, cukup besar untuk kamera HP`, () => {
  const w = muat(merek === "dk" ? "dk" : null), I = w.BoothInti, C = w.BoothCetak;
  for (const l of LAYOUT) {
    const L = I.tataLetak(l), q = C.tempatQr(l);
    const kotak = { x: q.x, y: q.y, w: q.s, h: q.s + q.teks };
    assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.s <= L.w && q.y + q.s + q.teks <= L.h, `${l} keluar kertas`);
    if (merek === "koi") for (const s of L.slots) if (l !== "poster") assert.ok(!tabrak(kotak, s), `${l} menutup foto`);
    assert.ok(q.s / 300 * 25.4 >= 10, `${l}: QR ${q.s}px < 10 mm`);
  }
});

test("kotak video = slot foto terakhir (pecahan), cermin ikut", () => {
  const H = muat().BoothHidup;
  assert.deepEqual({ ...H.kotakVideo("strip2") }, { x: 36 / 600, y: 777 / 1800, w: 528 / 600, h: 723 / 1800 });
  assert.deepEqual({ ...H.kotakVideo("receipt") }, { x: 36 / 600, y: 250 / 1800, w: 528 / 600, h: 528 / 1800 });
  assert.equal(H.kotakVideo("tidak-ada"), null);
});

test("lama rekaman: klip diputar 2 kali, 4–10 detik", () => {
  const H = muat().BoothHidup;
  assert.equal(H.lamaRekam(4), 8); assert.equal(H.lamaRekam(1), 4); assert.equal(H.lamaRekam(30), 10); assert.equal(H.lamaRekam(NaN), 8);
});

test("macam video dikenali dari bentuknya: story 9:16, satu cetakan penuh, klip kamera", () => {
  const H = muat().BoothHidup, I = muat().BoothInti;
  for (const l of [...LAYOUT, "receipt"]) {
    const L = I.tataLetak(l), sk = Math.min(1, 1080 / Math.max(L.w, L.h)), g = n => Math.round(n / 2) * 2;
    assert.equal(H.macam(l, 1080, 1920, L.w, L.h), "story", l);
    assert.equal(H.macam(l, g(L.w * sk), g(L.h * sk), L.w, L.h), "penuh", l);
    assert.equal(H.macam(l, 1280, 960, L.w, L.h), "slot", l);
  }
  assert.equal(H.macam("receipt", 720, 960, 768, 2302), "pisah"); // frame baru: kotak fotonya beda-beda
});

test("MP4 kecil: kotak tersusun benar dan alamat data menunjuk isi mdat", async () => {
  const w = { Blob, Uint8Array }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(new URL("../booth/mp4-kecil.js", import.meta.url), "utf8"), w);
  const b = Buffer.from(await w.Mp4Kecil.bungkus({ lebar: 1080, tinggi: 1920, fps: 30, avcC: new Uint8Array([1, 100, 0, 40]),
    potongan: [{ data: new Uint8Array([9, 9, 9]), kunci: true }, { data: new Uint8Array([7]), kunci: false }] }).arrayBuffer());
  const nama = []; let i = 0; while (i < b.length) { nama.push(b.toString("latin1", i + 4, i + 8)); i += b.readUInt32BE(i); }
  assert.deepEqual(nama, ["ftyp", "moov", "mdat"]); assert.equal(i, b.length);
  const stco = b.indexOf("stco"), awal = b.readUInt32BE(stco + 12);
  assert.deepEqual([...b.subarray(awal)], [9, 9, 9, 7]);
});
