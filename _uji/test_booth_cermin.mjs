// Cermin layar sambut booth: kamera tidak boleh tertinggal menyala, tidak meminta izin berulang, tidur saat sepi.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test, mock } from "node:test";
import vm from "node:vm";

const kode = fs.readFileSync(new URL("../booth/cermin.js", import.meta.url), "utf8");
const tenang = () => new Promise((ok) => setImmediate(ok));
function siapkan({ izin = "granted", tolak = false } = {}) {
  const u = { diminta: 0, dihentikan: 0, piksel: 0, buka: [] };
  const aliran = () => { const tr = { stop() { u.dihentikan++; s.active = false; }, addEventListener(_, f) { u.putus = f; } };
    const s = { active: true, getTracks: () => [tr] }; return s; };
  const w = { setInterval, clearInterval, setTimeout, clearTimeout, Date, Uint8ClampedArray, Math,
    navigator: { permissions: { query: async () => ({ state: izin }) },
      mediaDevices: { getUserMedia: (a) => { u.diminta++; u.syarat = a; return new Promise((ok, no) => u.buka.push(() => tolak ? no(new Error("NotAllowedError")) : ok(aliran()))); } } },
    document: { createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(32 * 24 * 4).fill(u.piksel) }) }) }) } };
  w.window = w; vm.createContext(w); vm.runInContext(kode, w);
  return { C: w.BoothCermin, u, video: { play: async () => {}, setAttribute() {}, videoWidth: 640 } };
}

test("ringan, tanpa suara, kamera depan; hidup setelah kamera terbuka", async () => {
  const { C, u, video } = siapkan(), kabar = [];
  C.nyala(video, (h) => kabar.push(h)); u.buka[0](); await tenang();
  assert.equal(u.syarat.audio, false);
  assert.ok(u.syarat.video.width.ideal <= 1280 && u.syarat.video.frameRate.ideal <= 20);
  assert.deepEqual(kabar, [true]); C.mati(); assert.equal(u.dihentikan, 1);
});
test("pelanggan mulai sebelum kamera siap: kamera yang terlambat langsung dimatikan", async () => {
  const { C, u, video } = siapkan(), kabar = [];
  C.nyala(video, (h) => kabar.push(h)); C.mati(); u.buka[0](); await tenang();
  assert.equal(u.dihentikan, 1); assert.deepEqual(kabar, []);
});
test("ganti bahasa (layar digambar ulang) tidak meminta kamera lagi", async () => {
  const { C, u, video } = siapkan();
  C.nyala(video, () => {}); u.buka[0](); await tenang(); C.nyala({ ...video }, () => {}); await tenang();
  assert.equal(u.diminta, 1); C.mati();
});
test("ditolak: tidak bertanya lagi sampai kru mencoba ulang", async () => {
  const { C, u, video } = siapkan({ tolak: true }), kabar = [];
  C.nyala(video, (h) => kabar.push(h)); u.buka[0](); await tenang();
  C.nyala(video, (h) => kabar.push(h)); await tenang();
  assert.equal(u.diminta, 1); assert.equal(C.gagal(), true); assert.ok(!kabar.includes(true));
  C.cobaLagi(); C.nyala(video, () => {}); assert.equal(u.diminta, 2); C.mati();
});
for (const izin of ["granted", "prompt"]) test("sepi 5 menit: kamera mati; mengintip hanya bila izin tersimpan (" + izin + ")", async () => {
  mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"] });
  try {
    const { C, u, video } = siapkan({ izin }), kabar = [];
    C.nyala(video, (h) => kabar.push(h)); u.buka[0](); await tenang();
    mock.timers.tick(5 * 60e3 + 5000); await tenang();
    assert.deepEqual(kabar, [true, false]); assert.equal(u.dihentikan, 1);
    mock.timers.tick(61e3); await tenang();
    assert.equal(u.diminta, izin === "granted" ? 2 : 1);
    if (izin === "granted") { u.buka[1](); await tenang();
      mock.timers.tick(3000); assert.deepEqual(kabar, [true, false]); // masih sepi: layar koi tetap
      u.piksel = 90; mock.timers.tick(1000); assert.deepEqual(kabar, [true, false, true]); } // ada orang
    C.mati();
  } finally { mock.timers.reset(); }
});
