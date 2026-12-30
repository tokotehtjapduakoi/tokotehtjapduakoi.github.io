import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { test } from "node:test";

globalThis.KASIR_CONFIG = { kolamUrl: "https://koi.dkandco.id/kolam/", waNomor: "6285609299888" };
const K = createRequire(import.meta.url)("../kasir/kode.js");

test("buat: 10 karakter alfabet, tidak ada duplikat", () => {
  const semua = new Set();
  for (let i = 0; i < 10000; i++) {
    const k = K.buat();
    assert.match(k, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/);
    semua.add(k);
  }
  assert.equal(semua.size, 10000);
});

test("buat: byte >= 248 dibuang (rejection sampling), tidak dipetakan", () => {
  const desk = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const asli = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  const antrean = [[248, 255, 250, 249, 251, 252, 253, 254, 248, 255, 250, 249, 251, 252, 253, 254], // semua dibuang
    [0, 30, 31, 61, 62, 247, 247, 1, 2, 3, 4, 5, 6, 7, 8, 9]]; // 247 % 31 = 30 -> '9'
  let panggilan = 0;
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: { getRandomValues: (b) => {
    panggilan++;
    const isi = antrean.shift() || Array.from(asli(new Uint8Array(16)));
    b.set(isi); return b;
  } } });
  try {
    const k = K.buat();
    assert.equal(panggilan, 2, "blok pertama (semua >= 248) harus dibuang seluruhnya");
    // 0->A 30->9 31->A 61->9 62->A 247->9 247->9 1->B 2->C 3->D
    assert.equal(k, "A9A9A99BCD");
  } finally {
    Object.defineProperty(globalThis, "crypto", desk);
  }
});

test("normal dan tampil", () => {
  assert.equal(K.normal(" abcde-23456 "), "ABCDE23456");
  assert.equal(K.tampil("ABCDE23456"), "ABCDE-23456");
  assert.equal(K.tampil("abcde-23456"), "ABCDE-23456");
});

test("urlKlaim, teksNotaToko, linkWaToko", () => {
  assert.equal(K.urlKlaim("ABCDE23456"), "https://koi.dkandco.id/kolam/?kode=ABCDE-23456");
  const lines = [{ qty: 2, item: "Teh Tarik", variant: "14 oz", price: 15000 }, { qty: 1, item: "Milo Tarik", variant: "14 oz", price: 17000 }];
  assert.equal(K.teksNotaToko({ no: "K261125-001", lines, total: 47000, kode: "ABCDE23456" }),
    "Halo Tjap Dua Koi! Nota saya K261125-001 · 2× Teh Tarik 14 oz, 1× Milo Tarik 14 oz · Rp47.000.\nTarik kartu koi: https://koi.dkandco.id/kolam/?kode=ABCDE-23456");
  assert.match(K.teksNotaToko({ no: null, lines, total: 47000, kode: "ABCDE23456" }), /^Halo Tjap Dua Koi! Nota saya nota baru · /);
  assert.equal(K.teksNotaToko({ no: "K1", lines: lines.slice(0, 1), total: 0, kode: "ABCDE23456" }),
    "Halo Tjap Dua Koi! Nota saya K1 · 2× Teh Tarik 14 oz · Rp0.");
  assert.equal(K.linkWaToko("a b\nc"), "https://wa.me/6285609299888?text=a%20b%0Ac");
});

test("antrean dari nomor nota", () => {
  assert.equal(K.antrean("K261125-007"), 7);
  assert.equal(K.antrean("K261125-1234"), 1234);
  assert.equal(K.antrean("U261125-AB12CD"), null);
  assert.equal(K.antrean(null), null);
});

// ---------- Nota thermal (kasir/cetak.js): 32 kolom (58 mm) / 48 kolom (80 mm), nama panjang dibungkus, tidak dipotong ----------
globalThis.qrcode = createRequire(import.meta.url)("../kolam/vendor/qrcode-generator-1.4.4.js");
const C = createRequire(import.meta.url)("../kasir/cetak.js");
const NOTA = { no: "K261204-007", at: "2026-12-04T06:05:00Z", kasir: "Ocha", nama: "Rina", antre: 7,
  baris: [{ qty: 2, item: "Teh Tarik Tjap Dua Koi", variant: "Besar (Less sugar, Es batu sedikit) “tanpa sedotan”", price: 22000 },
    { qty: 1, item: "Superkalifragilistikekspialidosiusmenunggu", variant: "Mozarella", price: 0 }],
  sub: 44000, diskon: 4000, total: 40000, metode: "Tunai", uang: 50000, kembali: 10000, kode: "AB12-CD34-EF", urlKlaim: "https://x.id/kolam/?k=AB12CD34EF" };
test("nota pembatalan: pas lebar kertas, jumlah dan waktu ada, tanpa ajakan", () => {
  for (const mm of [58, 80]) {
    const b = { ...NOTA, metode: "QRIS", batal: { jumlah: 40000, selesai: "2026-12-04T06:20:00Z", teks: "Maaf ya, kami salah input pesananmu. Lain kali kami baca ulang dulu." } };
    const t = C.teks(b, mm), isi = t.join(" ").replace(/\s+/g, " ");
    assert.deepEqual(t.filter((s) => s.length > C.KOLOM[mm]), []);
    for (const x of ["BATAL", "K261204-007", "Uang kembali tunai", "Rp40.000", "Diserahkan", "14:20", "salah input"]) assert.ok(isi.includes(x), `${mm}: ${x}`);
    assert.doesNotMatch(isi, /\[QR\]|Scan|kartu|Terima kasih|Ocha|@|LUNAS/i);
    assert.match(C.teks({ ...b, batal: { jumlah: 40000, selesai: null, teks: "" } }, mm).join(" "), /Maaf ya, nota ini/);
  }
});
test("nota thermal pas lebar kertas dan lengkap", () => {
  for (const mm of [58, 80]) {
    const t = C.teks(NOTA, mm), w = C.KOLOM[mm];
    assert.deepEqual(t.filter((s) => s.length > w), [], `${mm} mm melebihi ${w} kolom`);
    const isi = t.join("\n").replace(/\s+/g, " ");
    for (const harus of ["Teh Tarik Tjap Dua Koi", "Mahakam Lampion Garden", "K261204-007", "Ocha", "Rp44.000", "-Rp4.000", "Rp40.000",
      "Tunai", "Rp50.000", "Rp10.000", "[QR]", "AB12-CD34-EF", "@tokoteh.tjapduakoi", "gratis", "\"tanpa sedotan\""]) assert.ok(isi.includes(harus), `${mm}: ${harus}`);
    assert.ok(t.join("").replace(/\s+/g, "").includes("Superkalifragilistikekspialidosiusmenunggu"), "nama panjang utuh");
    const b = C.escpos(NOTA, mm);
    assert.deepEqual([b[0], b[1]], [0x1b, 0x40]);
    assert.ok([...b].every((x) => x <= 255));
  }
  assert.ok(!C.teks({ ...NOTA, uji: true }, 58).includes("[QR]"), "nota uji tanpa QR klaim");
  assert.ok(C.teks({ ...NOTA, ulang: true }, 58).join().includes("CETAK ULANG"));
});

// ---------- QR nota: jendela karavan malam (layar berwarna, struk hitam putih) ----------
const TAUT = K.urlNota("AB12CD34EF"), qrAsli = () => { const q = qrcode(0, "M"); q.addData(TAUT); q.make(); return q; };
const cekKotak = (g, s, x0, y0) => { const q = qrAsli(), n = q.getModuleCount();
  for (let r = -4; r < n + 4; r++) for (let k = -4; k < n + 4; k++)
    assert.equal(g.hitam(Math.floor(x0 + (k + 4.5) * s), Math.floor(y0 + (r + 4.5) * s)), r >= 0 && k >= 0 && r < n && k < n && q.isDark(r, k), `${s} baris ${r} kolom ${k}`); };
test("QR struk: tiap titik di tengah kotak sama dengan QR asli, ruang kosong 4 kotak", () => {
  for (const s of [3, 6, 7]) cekKotak(K.qrTitik(TAUT, s), s, 0, 0);
});
test("QR struk pas di jendela bingkai karavan, dan bingkai tidak menutupi QR", () => {
  const png = readFileSync(new URL("../kasir/qr-karavan.png", import.meta.url)), bingkai = bacaPng1Bit(png), q = K.qrTitik(TAUT, 6), g = C.diKaravan(q, bingkai);
  assert.deepEqual([bingkai.w, bingkai.h, q.w], [344, 436, 246]);
  assert.ok(g.w <= 384, "muat kertas 58 mm");
  cekKotak(g, 6, g.kiri, g.atas);
  assert.equal(C.diKaravan(q, null), q, "bingkai belum termuat: QR polos tetap tercetak");
  assert.equal(C.diKaravan({ w: 252, h: 252 }, bingkai).w, 252, "QR lebih besar dari jendela: polos");
});
test("QR di struk Bluetooth: 6 titik per kotak; struk ringkas tanpa karavan", () => {
  const b = [...C.escpos({ ...NOTA, urlKlaim: TAUT }, 58)], i = b.findIndex((x, j) => x === 0x1d && b[j + 1] === 0x76 && b[j + 2] === 0x30); // blok GS v 0
  assert.equal(b[i + 4] + b[i + 5] * 256, 48);
  assert.equal(b[i + 6] + b[i + 7] * 256, (qrAsli().getModuleCount() + 8) * 6);
  const qr = (o) => C.blok({ ...NOTA, urlKlaim: TAUT }, 58, o).find((x) => x.qr);
  assert.ok(!qr({}).polos && qr({ ringkas: true }).polos);
});
test("QR layar Lunas: karavan berwarna, dasar terang, punya nama untuk pembaca layar", () => {
  const v = K.qrSvg(TAUT);
  assert.match(v, /^<svg [^>]*role="img"[^>]*aria-label="QR nota dan kartu koi"/);
  assert.ok(v.includes("#7A1F2B") && v.includes("TOKO TEH TJAP DUA KOI") && !/NaN|undefined/.test(v));
});
// PNG 1 bit abu-abu tanpa sela (keluaran Pillow) -> titik hitam
function bacaPng1Bit(b) { const w = b.readUInt32BE(16), h = b.readUInt32BE(20), id = []; assert.deepEqual([b[24], b[25]], [1, 0]);
  for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p), t = b.toString("latin1", p + 4, p + 8); if (t === "IDAT") id.push(b.subarray(p + 8, p + 8 + n)); p += n + 12; }
  const d = inflateSync(Buffer.concat(id)), bw = Math.ceil(w / 8), hitam = new Uint8Array(w * h); let atas = Buffer.alloc(bw);
  for (let y = 0; y < h; y++) { const f = d[y * (bw + 1)], r = Buffer.from(d.subarray(y * (bw + 1) + 1, (y + 1) * (bw + 1)));
    for (let i = 0; i < bw; i++) { const a = i ? r[i - 1] : 0, u = atas[i], c = i ? atas[i - 1] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
      r[i] += [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f]; }
    for (let x = 0; x < w; x++) hitam[y * w + x] = (r[x >> 3] >> (7 - (x & 7))) & 1 ? 0 : 1; atas = r; }
  return { w, h, hitam }; }
