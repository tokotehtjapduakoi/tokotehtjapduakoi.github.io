// Lensa fisheye & suasana: bidang kamera, batas gelap kertas thermal, dan satu jalur gambar untuk semua gaya foto.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const baca = f => fs.readFileSync(new URL("../booth/" + f, import.meta.url), "utf8");
const w = { console }; w.window = w; vm.createContext(w); vm.runInContext(baca("fisheye.js"), w);
const F = w.BoothFisheye;

test("fisheye bulat memakai seluruh bidang kamera 4:3, juga untuk kotak tegak", () => {
  assert.deepEqual({ ...F.bidang(1600, 1200, 300, 400, "bulat") }, { sx: 0, sy: 0, sw: 1600, sh: 1200 });
});
test("fisheye penuh memotong sama dengan foto biasa: tidak lebih sempit", () => {
  assert.deepEqual({ ...F.bidang(1600, 1200, 300, 400, "penuh") }, { sx: 350, sy: 0, sw: 900, sh: 1200 });
});
test("aktif hanya untuk lensa fisheye", () => {
  assert.deepEqual([null, {}, { lensa: null }, { lensa: "x" }, { lensa: "penuh" }, { lensa: "bulat" }].map(F.aktif), [false, false, false, false, true, true]);
});
test("cetak thermal dibatasi gelapnya, dan semua gaya lewat gambarSlot", () => {
  const k = baca("komposisi.js");
  assert.ok(F.GELAP_CETAK <= 0.4);
  assert.match(k, /o\.cetak\?F\.GELAP_CETAK:1/);
  assert.equal(k.split("I.rapikan(").length - 1, 1, "ada jalur foto lain yang melewati lensa");
});
test("pilihan direset untuk tamu berikutnya dan kata ID/EN lengkap", () => {
  assert.equal(baca("booth.js").split("lensa:null,gelap:0}").length - 1, 2);
  for (const n of ["lensa_penuh", "lensa_bulat", "suasana_2", "gelap"]) assert.equal(baca("inti.js").split(`${n}:"`).length - 1, 2, n);
});
