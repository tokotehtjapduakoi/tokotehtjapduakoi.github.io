// Salah Masuk Lukisan: kamera langsung dan hasil jadi memakai peta yang sama, lubang wajah selalu tertutup kamera.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const B = new URL("../booth/", import.meta.url), w = { console };
w.window = w; vm.createContext(w);
vm.runInContext(fs.readFileSync(new URL("lukisan.js", B), "utf8"), w);
const L = w.BoothLukisan;

test("empat lukisan, berkas warna dan cetak lengkap, lubang di dalam gambar", () => {
  assert.equal(L.DAFTAR.length, 4);
  for (const d of L.DAFTAR) {
    for (const k of ["w", "c"]) assert.ok(fs.existsSync(new URL(`struk/lukisan-${d.n}-${k}.webp`, B)), d.n + k);
    assert.ok(d.x - d.a > 0 && d.x + d.a < 1 && d.y - d.b > 0 && d.y + d.b < 4 / 3, d.n);
  }
  assert.ok(L.aktif("luk") && L.aktif("luk1") && L.aktif("luk4") && !L.aktif("kop") && !L.aktif("kop2") && !L.aktif(undefined));
});

test("pratinjau besar: lukisan digambar walau belum ada foto; frame rebahan tidak melebar keluar layar", () => {
  const s = fs.readFileSync(new URL("struk-bingkai.js", B), "utf8"), css = fs.readFileSync(new URL("booth.css", B), "utf8");
  assert.match(s, /if\(n<0&&!o\.jendela&&g\.BoothLukisan&&g\.BoothLukisan\.aktif\(st\.jenis\)\)g\.BoothLukisan\.gambar\(x,\{shots:\[\],cetak\}/);
  // --r milik :root = sudut 18px; dipakai sebagai perbandingan, seluruh width batal dan kanvas 2400 titik tampil selebar aslinya
  assert.match(css, /\.mendatar \.lf-gulir>\*\{width:min\(100%,\(100dvh - 200px\)\*var\(--lf-rasio,2\.5\),1500px\)/); assert.equal((css.match(/--lf-rasio:/g) || []).length, 0);
  assert.match(fs.readFileSync(new URL("booth.js", B), "utf8"), /style="--lf-rasio:\$\{\{"4r":1\.5,pt:1\.5,st:3\}\[S\.kertas\]\|\|4\.17\}"/);
});

test("lubang wajah selalu tertutup gambar kamera, digeser dan dibesarkan sejauh apa pun", () => {
  for (const [W, H] of [[1920, 1080], [1080, 1920], [1440, 1080], [640, 480]])
    for (let i = 0; i < 4; i++) for (const z of [undefined, 0, L.Z[0], 1, L.Z[1], 99])
      for (const dx of [0, -9, 9, NaN]) for (const dy of [0, -9, 9]) {
        const d = L.DAFTAR[i], p = L.petakan(W, H, i, { x: dx, y: dy, z });
        assert.ok(p.x <= d.x - d.a + 1e-9 && p.x + p.w >= d.x + d.a - 1e-9, `${W}x${H} ${d.n} mendatar`);
        assert.ok(p.y <= d.y - d.b + 1e-9 && p.y + p.h >= d.y + d.b - 1e-9, `${W}x${H} ${d.n} tegak`);
        assert.ok(Math.abs(p.w / p.h - W / H) < 1e-6, "wajah tidak gepeng");
      }
});

test("giliran: foto kosong berikutnya, selesai bila lengkap", () => {
  assert.equal(L.berikut([], 4), 0);
  assert.equal(L.berikut([1, 1], 4), 2);
  assert.equal(L.berikut([1, null, 1, 1], 4), 1);
  assert.equal(L.berikut([1, 1, 1, 1], 4), -1);
});
