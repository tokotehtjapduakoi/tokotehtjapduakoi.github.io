// Terang otomatis (malam): foto gelap diterangkan di unduhan dan cetakan foto, untuk semua kamera. Foto terang tidak berubah satu titik pun.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const baca = f => fs.readFileSync(new URL("../booth/" + f, import.meta.url), "utf8");
// Kanvas tiruan: cukup untuk satu jalur foto (gambar tetangga terdekat, tanpa cermin).
class Kanvas {
  constructor(w = 1, h = 1) { this.width = w; this.height = h; }
  get d() { const n = this.width * this.height * 4; return this._d && this._d.length === n ? this._d : (this._d = new Uint8ClampedArray(n)); }
  getContext() { const c = this; return { canvas: c, setTransform() {}, translate() {}, scale() {}, fillRect() {},
    getImageData: (x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = 0; k < 4; k++) o[(j * w + i) * 4 + k] = c.d[((j + y) * c.width + i + x) * 4 + k]; return { data: o, width: w, height: h }; },
    putImageData: p => { c.d.set(p.data); },
    drawImage: (s, ...a) => { const [sx, sy, sw, sh, dx, dy, dw, dh] = a.length === 8 ? a : [0, 0, s.width, s.height, ...a];
      for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++) { const u = Math.floor(sx + (i + .5) * sw / dw), v = Math.floor(sy + (j + .5) * sh / dh);
        for (let k = 0; k < 4; k++) c.d[((j + dy) * c.width + i + dx) * 4 + k] = s.d[(v * s.width + u) * 4 + k]; } } }; }
}
const w = { console, document: { createElement: () => new Kanvas() } }; w.window = w; w.globalThis = w; vm.createContext(w);
for (const f of ["inti.js", "fisheye.js", "komposisi.js"]) vm.runInContext(baca(f), w);
const I = w.BoothInti, R = w.BoothKomposisi, N = 60;
// Orang (kulit) di tengah, latar di sekelilingnya.
const foto = (kulit, latar) => { const c = new Kanvas(N, N); for (let i = 0; i < N * N; i++) { const x = i % N, y = i / N | 0, o = x > 17 && x < 42 && y > 14; c.d.set([...(o ? kulit : latar), 255], i * 4); } return c; };
const hasil = (src, o = {}) => { const c = new Kanvas(N, N); R.gambarSlot(c.getContext("2d"), { shots: [src], mirror: [false], cerah: true, atur: { filter: "asli", rapi: false }, ...o }, { filter: "none" }, { x: 0, y: 0, w: N, h: N }, 0, 1); return c; };
const titik = (c, x, y) => [...c.d.slice((y * N + x) * 4, (y * N + x) * 4 + 3)], muka = c => titik(c, 30, 30), latar = c => titik(c, 3, 3);
const lum = ([r, g, b]) => .299 * r + .587 * g + .114 * b;

const SIANG = foto([205, 160, 130], [150, 160, 170]), MALAM = foto([52, 38, 30], [10, 12, 16]), PANGGUNG = foto([200, 150, 120], [6, 6, 8]), PEKAT = foto([14, 10, 8], [2, 2, 3]);

test("foto malam jadi terang dan wajahnya tidak berubah warna", () => {
  const s = muka(MALAM), h = muka(hasil(MALAM));
  assert.ok(lum(h) > lum(s) * 1.7, `${s} -> ${h}`);
  assert.ok(Math.abs(h[0] / h[2] - s[0] / s[2]) < .12 && Math.abs(h[0] / h[1] - s[0] / s[1]) < .08, `rona bergeser: ${s} -> ${h}`);
});
test("foto siang keluar persis seperti dari kamera", () => assert.deepEqual([...hasil(SIANG).d], [...SIANG.d]));
test("wajah yang sudah kena lampu tidak ikut diterangkan walau latarnya gelap", () => assert.deepEqual([...hasil(PANGGUNG).d], [...PANGGUNG.d]));
test("malam tetap malam: latar hitam tidak jadi abu-abu", () => assert.ok(lum(latar(hasil(MALAM))) < 40, String(latar(hasil(MALAM)))));
test("sakelar mati = foto asli", () => assert.deepEqual([...hasil(MALAM, { cerah: false }).d], [...MALAM.d]));
test("foto asli dari kamera tidak pernah ditimpa, jadi sakelar bisa dibolak-balik", () => { const s = foto([52, 38, 30], [10, 12, 16]), awal = [...s.d]; hasil(s, { cerah: true }); assert.deepEqual([...s.d], awal); });
test("kamera tidak disetel: berkas kamera tidak mengenal terang otomatis", () => assert.doesNotMatch(baca("kamera.js"), /exposure|\biso\b|cerah|terangkan/i));
test("suasana gelap pilihan tamu tetap bekerja sesudah diterangkan", () => {
  let dapat; w.BoothFisheye = { ...w.BoothFisheye, terapkan: (c, a, b, o) => { dapat = { muka: lum(muka(c)), gelap: o.gelap }; return c; } };
  hasil(MALAM, { atur: { filter: "asli", rapi: false, gelap: .5 } });
  assert.equal(dapat.gelap, .5); assert.ok(dapat.muka > lum(muka(MALAM)) * 1.7);
});
test("klip gerak memakai satu ukuran terang untuk semua bingkainya, jadi tidak berkedip", () => {
  const K = [foto([52, 38, 30], [10, 12, 16]), foto([90, 66, 52], [10, 12, 16]), foto([48, 35, 28], [10, 12, 16])]; I.samakanTerang(K);
  assert.equal(new Set(K.map(k => k.cahaya)).size, 1);
  const g = K.map(k => lum(muka(hasil(k, { ringan: true })))); assert.ok(g[0] > lum(muka(K[0])) * 1.5 && Math.abs(g[0] - g[2]) < 14, String(g));
});
test("terlalu gelap untuk ditolong dikenali; foto malam biasa tidak", () => {
  assert.equal(I.terlaluGelap(PEKAT), true);
  for (const f of [MALAM, PANGGUNG, SIANG]) assert.equal(I.terlaluGelap(f), false);
});
test("sisa warna di bagian hampir hitam tidak menyala jadi bintik merah atau biru", () => {
  for (const p of [[13, 0, 0], [0, 2, 22], [18, 4, 2]]) { const h = muka(hasil(foto(p, [2, 2, 2]))); assert.ok(Math.max(...h) - Math.min(...h) < 45, `${p} -> ${h}`); }
});
