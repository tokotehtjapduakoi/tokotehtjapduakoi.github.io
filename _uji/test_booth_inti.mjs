// Uji logika murni iPadBooth (booth/inti.js). Jalankan: node --test test_booth_inti.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const I = createRequire(import.meta.url)("../booth/inti.js");

test("tiap layout: slot di dalam kanvas, tidak bertumpuk, di atas footer", () => {
  for (const nama of I.LAYOUT_URUT) {
    const L = I.tataLetak(nama);
    assert.equal(L.slots.length, L.shots, nama);
    for (const s of L.slots) {
      assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= L.w && s.y + s.h <= L.h, nama);
      if (!I.LAYOUT_PENUH.includes(nama)) assert.ok(s.y + s.h <= L.footer.y, nama); // bingkai: foto di atas area merek
      assert.ok(s.w > 200 && s.h > 200, nama);
    }
    for (let i = 0; i < L.slots.length; i++) for (let j = i + 1; j < L.slots.length; j++) {
      const a = L.slots[i], b = L.slots[j];
      const pisah = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      assert.ok(pisah, `${nama} slot ${i}/${j} bertumpuk`);
    }
  }
  assert.deepEqual([I.tataLetak("strip4").w, I.tataLetak("strip4").h], [600, 1800]); // 2x6 inci @300dpi
  assert.throws(() => I.tataLetak("x"));
});

test("potongCover menjaga rasio tujuan", () => {
  const p = I.potongCover(1920, 1080, 520, 720);
  assert.ok(Math.abs(p.sw / p.sh - 520 / 720) < 1e-9);
  assert.ok(p.sx >= 0 && p.sx + p.sw <= 1920 && p.sh === 1080);
  const q = I.potongCover(1080, 1920, 1080, 600);
  assert.ok(Math.abs(q.sw / q.sh - 1.8) < 1e-9 && q.sy > 0);
});

test("filter: asli tidak mengubah, mono menyamakan kanal, nilai tetap 0..255", () => {
  const px = () => new Uint8ClampedArray([200, 100, 50, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
  assert.deepEqual(I.filterPiksel(px(), { filter: "asli" }), px());
  const m = I.filterPiksel(px(), { filter: "mono" });
  assert.equal(m[0], m[1]); assert.equal(m[1], m[2]);
  for (const f of I.FILTER_URUT) {
    const d = I.filterPiksel(px(), { filter: f, brightness: 1.5, contrast: 1.5, saturation: 1.5 });
    assert.equal(d[3], 255);
    for (const v of d) assert.ok(v >= 0 && v <= 255);
  }
  const terang = I.filterPiksel(px(), { brightness: 1.2 });
  assert.ok(terang[0] > 200);
});

test("bahasa: semua kunci ID ada di EN, isian {x} terganti", () => {
  for (const k of Object.keys(I.TEKS.id)) assert.ok(k in I.TEKS.en, k);
  assert.equal(I.t("id", "fotoKe", { i: 2, n: 4 }), "Foto 2 dari 4");
  assert.equal(I.t("en", "fotoKe", { i: 1, n: 3 }), "Photo 1 of 3");
  assert.equal(I.t("xx", "lanjut"), "Lanjut");
});

test("mime rekaman, tanda tangan, URL berkas, token", () => {
  assert.equal(I.pilihMime((m) => m === "video/mp4"), "video/mp4");
  assert.equal(I.pilihMime(() => false), null);
  assert.equal(I.mimeDasar("video/mp4;codecs=avc1"), "video/mp4");
  assert.equal(I.ekstensi("video/webm;codecs=vp9"), "webm");
  assert.equal(I.tandaTangan("https://x.supabase.co/storage/v1/object/sign/booth/a/b/photo.jpg?token=ab.c-d_e"), "ab.c-d_e");
  assert.equal(I.tandaTangan("https://x/no"), null);
  assert.equal(I.urlBerkas("https://x.supabase.co/", "u/s/photo.jpg", "tok", "a b.jpg"),
    "https://x.supabase.co/storage/v1/object/sign/booth/u/s/photo.jpg?token=tok&download=a%20b.jpg");
  assert.ok(I.tokenSah("0123456789abcdef0123456789abcdef"));
  assert.ok(!I.tokenSah("0123") && !I.tokenSah("0123456789ABCDEF0123456789abcdef"));
  assert.equal(I.urlMemori("https://t.io/booth/m/#lama", "ab"), "https://t.io/booth/m/#ab");
  assert.equal(I.temaCfg({ ink: "#000000" }).paper, "#F6EFDF");
});

test("cetak struk thermal: gambar jadi raster ESC/POS GS v 0 (hitam = bit 1), kertas dimajukan", () => {
  createRequire(import.meta.url)("../booth/cetak.js");
  const C = globalThis.BoothCetak, w = 10, h = 25, rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let x = 0; x < 8; x++) { const i = x * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = 0 } // baris 0: 8 titik pertama hitam
  const d = C.escpos(rgba, w, h);
  assert.deepEqual([...d.slice(0, 2)], [0x1b, 0x40]);
  assert.deepEqual([...d.slice(2, 10)], [0x1d, 0x76, 0x30, 0, 2, 0, 25, 0]); // 2 byte per baris, satu blok (blok besar: tanpa garis putih)
  assert.deepEqual([...d.slice(10, 12)], [0xff, 0x00]);
  assert.ok(d.slice(12, 10 + 2 * 25).every(b => b === 0), "sisa blok putih");
  assert.equal(d.length, 10 + 2 * 25 + 3);
  assert.deepEqual([...d.slice(-3)], [0x1b, 0x64, 4]);
  assert.equal(C.lebar(), 576, "bawaan kertas 80 mm");
  assert.equal(C.kertas(), 80);
  assert.equal(C.KERTAS[58], 384);
});

// Printer tiruan dengan buffer kecil: kepala cetak menghabiskan `laju` byte/ms; byte yang datang saat buffer penuh hilang
// (seperti ODI ZM03 lewat writeWithoutResponse, 5 Des 2026: huruf acak di tengah struk).
function printerTiruan({ kapasitas = 2048, laju = 6, balas = false } = {}) {
  let isi = 0, waktu = Date.now(); const diterima = [];
  const kuras = () => { const t = Date.now(); isi = Math.max(0, isi - (t - waktu) * laju); waktu = t; };
  const terima = p => { kuras(); const muat = Math.max(0, Math.min(p.length, kapasitas - isi)); isi += muat; diterima.push(...p.slice(0, muat)); };
  return { diterima, properties: { write: balas, writeWithoutResponse: !balas },
    async writeValueWithoutResponse(p) { terima(p); },
    async writeValueWithResponse(p) { await new Promise(ok => setTimeout(ok, 15)); terima(p); } };
}
test("kirim ke printer: struk panjang sampai utuh dan berurutan (tanpa buffer meluap)", async () => {
  createRequire(import.meta.url)("../booth/cetak.js");
  const C = globalThis.BoothCetak, data = Uint8Array.from({ length: 12000 }, (_, i) => (i * 7) & 255);
  const lama = printerTiruan(); await C.kirimKe(lama, data, { potong: 180, jeda: 10, tiap: 1e9 });
  assert.ok(lama.diterima.length < data.length, "pengaturan lama (180 B/10 ms) memang kehilangan byte di printer tiruan");
  const baru = printerTiruan(); await C.kirimKe(baru, data);
  assert.deepEqual(baru.diterima, [...data]);
  const pakaiBalas = printerTiruan({ balas: true }); await C.kirimKe(pakaiBalas, data.slice(0, 1500));
  assert.deepEqual(pakaiBalas.diterima, [...data.slice(0, 1500)]);
  assert.ok(C.KIRIM.potong <= 100);
});
