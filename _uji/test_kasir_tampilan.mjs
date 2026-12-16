// Logika murni tampilan kasir (kasir/kode.js): nominal cepat (no. 4), lencana stok tipis (15), takaran + latihan (71).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../kasir/kode.js");

test("nominal cepat mengikuti total, tanpa uang pas, maksimal 4", () => {
  assert.deepEqual(K.nominalCepat(62000), [65000, 70000, 80000, 100000]);
  assert.deepEqual(K.nominalCepat(100000), [105000, 110000, 120000, 150000]);
  assert.deepEqual(K.nominalCepat(18000), [20000, 50000, 100000]);
  assert.deepEqual(K.nominalCepat(0), [5000, 10000, 20000, 50000]);
});

test("lencana menu: habis bila semua ukuran habis, tipis bila ada yang tipis, kosong tanpa data", () => {
  const it = { variants: [{ id: 11 }, { id: 12 }] };
  assert.equal(K.lencanaMenu(it, [11, 12], []), "habis");
  assert.equal(K.lencanaMenu(it, [], ["12"]), "tipis");
  assert.equal(K.lencanaMenu(it, [12], [12]), "", "yang tipis sudah habis: tidak ditandai tipis");
  assert.equal(K.lencanaMenu(it, undefined, undefined), "");
});

test("takaran dan latihan hanya untuk ukuran yang punya resep", () => {
  const items = [{ name: "Teh Tarik", variants: [{ id: 11, name: "SIZE M" }, { id: 12, name: "SIZE L" }] }];
  const R = { 12: [{ name: "Teh", qty: 12, unit: "g" }, { name: "SKM", qty: 40, unit: "g" }] };
  assert.equal(K.teksResep(R[12]), "Teh 12 g · SKM 40 g");
  assert.deepEqual(K.daftarLatihan(items, R), [{ nama: "Teh Tarik SIZE L", teks: "Teh 12 g · SKM 40 g" }]);
  assert.deepEqual(K.daftarLatihan(items, undefined), []);
});

test("bentuk balasan pos_stok_untuk_kasir: kunci recipes teks, low_stock angka, id menu angka", () => {
  const r = { threshold: 5, low_stock: [12, 15], recipes: { "12": [{ name: "SKM Tiga Sapi", qty: 30, unit: "g" }] } };
  const items = [{ name: "Teh Tarik", variants: [{ id: 11, name: "SIZE M" }, { id: 12, name: "SIZE L" }] }];
  assert.equal(K.lencanaMenu(items[0], [], r.low_stock), "tipis");
  assert.equal(K.lencanaMenu({ variants: [{ id: "15" }] }, [], r.low_stock), "tipis", "id teks vs angka tetap cocok");
  assert.deepEqual(K.daftarLatihan(items, r.recipes), [{ nama: "Teh Tarik SIZE L", teks: "SKM Tiga Sapi 30 g" }]);
});

test("stok kasir selesai dimuat: gambar ulang hanya bila data berubah, menu tampil, dan kru tidak sedang mengetik", () => {
  const lama = { low_stock: [], recipes: {} }, baru = { low_stock: [3], recipes: {} };
  assert.equal(K.perluGambarStok(lama, baru, { adaMenu: true, mengetik: false }), true);
  assert.equal(K.perluGambarStok(lama, { low_stock: [], recipes: {} }, { adaMenu: true, mengetik: false }), false, "data sama");
  assert.equal(K.perluGambarStok(lama, baru, { adaMenu: false, mengetik: false }), false, "form buka toko / tutup sedang tampil");
  assert.equal(K.perluGambarStok(lama, baru, { adaMenu: true, mengetik: true }), false, "kru sedang mengetik");
});
