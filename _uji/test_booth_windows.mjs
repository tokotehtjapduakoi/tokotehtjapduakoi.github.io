// Booth di laptop Windows: cetak lewat driver Windows (bukan menu Bagikan) dan kamera yang dicabut. iPad harus tetap seperti semula.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const baca = n => readFileSync(new URL("../booth/" + n, import.meta.url), "utf8");
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159", IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/605";
function cetak(userAgent) {
  const w = { navigator: { userAgent }, console, setTimeout, localStorage: { getItem: () => null, setItem() {} } };
  w.window = w; vm.createContext(w); vm.runInContext(baca("cetak.js"), w); return w.BoothCetak;
}
test("hanya Windows yang dianggap Windows", () => {
  assert.equal(cetak(WIN).windows(), true); assert.equal(cetak(IPAD).windows(), false);
});
test("halaman struk selebar kertas, sepanjang gambarnya, satu halaman per lembar", () => {
  const B = cetak(WIN), h = B.halamanStruk("blob:x", 80, 576, 1600, 3);
  assert.match(h, /size:80mm 201mm/); assert.match(h, /width:72mm/); assert.equal(h.match(/<img/g).length, 3);
  const k = B.halamanStruk("blob:x", 58, 384, 800, 1);
  assert.match(k, /size:58mm 101mm/); assert.match(k, /width:48mm/); assert.equal(k.match(/<img/g).length, 1);
});
async function kamera() {
  const jalur = () => { const f = {}; return { muted: false, stop() {}, addEventListener: (n, x) => (f[n] = f[n] || []).push(x), putus() { f.ended.forEach(x => x()); }, beku() { this.muted = true; f.mute.forEach(x => x()); } }; };
  const semua = []; const w = { BoothInti: {}, localStorage: { getItem: () => null }, setTimeout, navigator: { mediaDevices: { enumerateDevices: async () => [],
    getUserMedia: async () => { const j = jalur(); semua.push(j); return { active: true, getVideoTracks: () => [j], getTracks: () => [j] }; } } } };
  w.window = w; vm.createContext(w); vm.runInContext(baca("kamera.js"), w);
  return { K: w.BoothKamera, semua, v: { setAttribute() {}, play: async () => {}, videoWidth: 1280 } };
}
test("kamera dicabut: memberi kabar, lalu bisa dibuka lagi dengan aliran baru", async () => {
  const { K, semua, v } = await kamera(); let kabar = 0; K.saatPutus(() => kabar++);
  await K.buka(v, "user"); semua[0].putus(); assert.equal(kabar, 1);
  await K.buka(v, "user"); assert.equal(semua.length, 2);
});
test("kabel kamera lama yang lepas sesudah kamera diganti tidak mengganggu", async () => {
  const { K, semua, v } = await kamera(); let kabar = 0; K.saatPutus(() => kabar++);
  await K.buka(v, "user"); await K.buka(v, "environment"); semua[0].putus(); assert.equal(kabar, 0);
});
const nanti = ms => new Promise(ok => setTimeout(ok, ms));
test("kamera beku sebentar lalu hidup lagi: aliran yang sama dipakai terus", async () => {
  const { K, semua, v } = await kamera(); let kabar = 0; K.saatPutus(() => kabar++);
  await K.buka(v, "user"); semua[0].beku(); setTimeout(() => { semua[0].muted = false; }, 900); await nanti(500); assert.equal(kabar, 1);
  await K.buka(v, "user"); assert.equal(semua.length, 1);
});
test("kamera tetap beku: dibuka ulang; kedip di bawah 0,4 detik diabaikan", async () => {
  const { K, semua, v } = await kamera(); let kabar = 0; K.saatPutus(() => kabar++);
  await K.buka(v, "user"); semua[0].beku(); semua[0].muted = false; await nanti(500); assert.equal(kabar, 0);
  semua[0].beku(); await K.buka(v, "user"); assert.equal(semua.length, 2);
});
test("gangguan di tengah sesi: foto yang sudah jadi tidak diulang, sinyal putus selalu bisa dicoba lagi", () => {
  const b = baca("booth.js");
  assert.match(b, /jalankanFoto\(bergilir\(\)\?\[S\.giliran\]:S\.sisaFoto\|\|semuaIndeks\(\)\)/);
  assert.match(b, /S\.ulangi=putus\(e\)\?\(\)=>pilihTema\(x\):null/);
  assert.match(b, /cermin:\[\],motionCermin:false,sisaFoto:null/); // tamu berikutnya mulai dari foto pertama
});
