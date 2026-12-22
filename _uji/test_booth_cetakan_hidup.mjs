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
