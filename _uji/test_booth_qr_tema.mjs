// QR serasi tema: tiap desain punya gaya, warnanya cukup gelap untuk kamera HP, dan modulnya dimuat sebelum pemakainya.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
const B = new URL("../booth/", import.meta.url), T = createRequire(import.meta.url)("../booth/qr-tema.js"), baca = f => fs.readFileSync(new URL(f, B), "utf8");
const terang = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const kontras = h => 1.05 / (terang(h) + .05);
test("semua desain live punya gaya sendiri dan terbaca di atas putih", () => {
  const id = new Set(Object.keys(JSON.parse(baca("struk/daftar.json"))).map(k => k.split("-")[0].replace(/\d+$/, "")));
  for (const j of id) assert.ok(T.GAYA[j], `${j} belum punya gaya QR`);
  for (const [j, [t, m]] of Object.entries(T.GAYA)) { assert.ok(kontras(t) >= 7, `${j} tinta ${kontras(t).toFixed(1)}`); assert.ok(kontras(m) >= 4.5, `${j} mata ${kontras(m).toFixed(1)}`); }
});
test("nomor desain diabaikan, desain tak dikenal memakai gaya Koi", () => {
  assert.equal(T.gaya("pos3"), T.GAYA.pos); assert.equal(T.gaya(""), T.GAYA.koi); assert.equal(T.gaya("entah"), T.GAYA.koi);
});
test("jalur memuat setiap titik gelap di luar tiga mata", () => {
  const n = 21, q = { getModuleCount: () => n, isDark: (r, c) => (r * 7 + c * 3) % 2 === 0 };
  let ada = 0; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c) && !((r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7))) ada++;
  assert.equal(T.jalur(q, .5).split("M").length - 1, ada);
});
test("qr-tema.js dimuat sebelum struk-bingkai.js dan cetak.js", () => {
  for (const [f, s] of [["index.html", "struk-bingkai.js"], ["index.html", "cetak.js"], ["meja/index.html", "cetak.js"]]) { const h = baca(f); assert.ok(h.indexOf("qr-tema.js") > 0 && h.indexOf("qr-tema.js") < h.indexOf(s), f); }
});
