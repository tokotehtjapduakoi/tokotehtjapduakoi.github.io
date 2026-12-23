// Tombol lebar/standar kamera booth: angka 0,5x hanya bila kamera benar-benar menyebutnya; tanpa zoom, tombol tidak ada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const kode = readFileSync(new URL("../booth/kamera.js", import.meta.url), "utf8");
async function kamera(zoom) {
  const minta = [], jalur = { stop() {}, getSettings: () => ({ zoom: 1 }), getCapabilities: () => ({ zoom }), applyConstraints: async c => { if (c.advanced) minta.push(c.advanced[0].zoom); } };
  const aliran = { active: true, getVideoTracks: () => [jalur], getTracks: () => [jalur] };
  const w = { BoothInti: {}, localStorage: { getItem: () => null }, setTimeout, navigator: { mediaDevices: { getUserMedia: async () => aliran, enumerateDevices: async () => [] } } };
  w.window = w; vm.createContext(w); vm.runInContext(kode, w);
  await w.BoothKamera.buka({ setAttribute() {}, play: async () => {}, videoWidth: 1920 }, "user");
  return { K: w.BoothKamera, minta };
}
test("kamera 0,5x: lebar 0,5 dan standar 1", async () => {
  const { K, minta } = await kamera({ min: 0.5, max: 4 });
  assert.deepEqual({ ...K.pilihanLebar() }, { lebar: 0.5, standar: 1, angka: true });
  await K.lebarkan(true, 1); await K.lebarkan(false, 1); assert.deepEqual(minta, [0.5, 1]);
});
test("kamera mulai dari 1x: yang terlebar tetap bidang penuh, tidak disebut 0,5x", async () => {
  const { K, minta } = await kamera({ min: 1, max: 4 });
  assert.deepEqual({ ...K.pilihanLebar() }, { lebar: 1, standar: 1.5, angka: false });
  await K.lebarkan(false, 1.5); await K.lebarkan(true, 1.5); assert.deepEqual(minta, [1.5, 1]);
});
test("kamera tanpa zoom: tidak ada tombol dan tidak meminta zoom", async () => {
  const { K, minta } = await kamera(undefined);
  assert.equal(K.pilihanLebar(), null); await K.lebarkan(true, 0); assert.deepEqual(minta, []);
});
