// Struk ringkas, bagian yang bisa disembunyikan, pesan kaki, dan label stiker gelas (kasir/cetak.js). Tanpa database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
globalThis.qrcode = createRequire(import.meta.url)("../kolam/vendor/qrcode-generator-1.4.4.js");
const C = createRequire(import.meta.url)("../kasir/cetak.js");
const NOTA = { no: "K261216-007", at: "2026-12-16T06:05:00Z", kasir: "Ocha", nama: "Rina", antre: 7,
  baris: [{ qty: 2, item: "Teh Tarik Tjap Dua Koi", variant: "SIZE L (Less sugar, Es sedikit) “tanpa sedotan”", price: 22000 },
    { qty: 1, item: "Kopi Tarik", variant: "SIZE M", price: 18000 }],
  total: 62000, metode: "QRIS", kode: "AB12-CD34-EF", urlKlaim: "https://x.id/nota/?kode=AB12CD34EF" };
const isi = (B) => B.filter((b) => b.t).map((b) => b.t).join("\n").replace(/\s+/g, " ");

test("tanpa setelan: struk sama persis dengan sebelumnya (bawaan tidak berubah)", () => {
  for (const mm of [58, 80]) assert.deepEqual(C.blok(NOTA, mm), C.blok(NOTA, mm, {}));
});

test("struk ringkas lebih pendek, tetap memuat no, total, bayar, QR, dan kode", () => {
  for (const mm of [58, 80]) {
    const biasa = C.blok(NOTA, mm, {}), ringkas = C.blok(NOTA, mm, { ringkas: true }), t = isi(ringkas);
    assert.ok(ringkas.length <= biasa.length - 5, `${mm}: ringkas ${ringkas.length} vs ${biasa.length} baris`);
    for (const harus of ["K261216-007", "Rp62.000", "QRIS", "AB12-CD34-EF"]) assert.ok(t.includes(harus), `${mm}: ${harus}`);
    assert.ok(ringkas.some((b) => b.qr), "QR kartu koi tetap ada");
    assert.ok(!t.includes("Mahakam Lampion Garden"), "alamat dilepas di mode ringkas");
    assert.ok(ringkas.filter((b) => b.t).every((b) => b.t.length <= C.KOLOM[mm]));
  }
});

test("bagian bisa disembunyikan satu per satu", () => {
  const B = C.blok(NOTA, 58, { sembunyi: ["logo", "alamat", "kasir", "kartu", "ig"] }), t = isi(B);
  assert.ok(!B.some((b) => b.logo), "logo");
  assert.ok(!t.includes("Mahakam"), "alamat");
  assert.ok(!t.includes("Ocha"), "kasir");
  assert.ok(!B.some((b) => b.qr) && !t.includes("AB12-CD34-EF"), "kartu koi + QR");
  assert.ok(!t.includes("@tokoteh"), "instagram");
  assert.ok(t.includes("Rp62.000") && t.includes("Teh Tarik"), "isi pesanan tetap");
});

test("pesan kaki sendiri menggantikan ucapan bawaan, dibersihkan dan dibatasi", () => {
  const t = isi(C.blok(NOTA, 58, { kaki: "Selamat Natal & sampai jumpa lagi 🎄 <b>" }));
  assert.ok(t.includes("Selamat Natal & sampai jumpa lagi"));
  assert.ok(!t.includes("Terima kasih sudah mampir!"));
  assert.ok(!/[^\x20-\x7e]/.test(t), "hanya karakter aman printer");
  const panjang = C.blok(NOTA, 58, { kaki: "a ".repeat(200) }).filter((b) => b.kaki);
  assert.ok(panjang.length <= 3, "pesan kaki maksimal 3 baris");
});

test("label gelas: satu label per cup, nomor antrean + nama + menu + pilihan + urutan", () => {
  for (const mm of [58, 80]) {
    const L = C.labelBlok(NOTA, mm);
    assert.equal(L.length, 3, "2 teh + 1 kopi = 3 label");
    const t = L.map(isi);
    assert.ok(t[0].includes("#7") && t[0].includes("RINA") && t[0].includes("1/3"));
    assert.ok(t[1].includes("2/3") && t[1].includes("Teh Tarik") && t[1].includes("Less sugar"));
    assert.ok(t[2].includes("3/3") && t[2].includes("Kopi Tarik") && t[2].includes("SIZE M"));
    for (const l of L) assert.ok(l.filter((b) => b.t).every((b) => b.t.length <= C.KOLOM[mm]), `${mm} mm lebar`);
  }
});

test("label: nota uji dan nota tanpa minuman tidak menghasilkan label; tanpa nomor antrean pakai jam", () => {
  assert.deepEqual(C.labelBlok({ ...NOTA, uji: true }, 58), []);
  assert.deepEqual(C.labelBlok({ ...NOTA, baris: [] }, 58), []);
  const t = isi(C.labelBlok({ ...NOTA, antre: null, nama: "" }, 58)[0]);
  assert.ok(!t.includes("#") && /\d\d:\d\d/.test(t));
});

test("label ESC/POS: tiap label dipisah garis potong dan maju kertas", () => {
  const b = Array.from(C.escposLabel(NOTA, 58)), s = String.fromCharCode(...b);
  assert.equal((s.match(/- - potong - -/g) || []).length, 2, "2 garis potong di antara 3 label");
  assert.deepEqual(b.slice(-3), [0x1b, 0x64, 4]);
});
