// Foto unduhan harus memakai semua piksel kamera (keluhan pemilik 25 Des 2026: "kurang tajam").
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const B = new URL("../booth/", import.meta.url), baca = n => fs.readFileSync(new URL(n, B), "utf8"), D = JSON.parse(baca("struk/daftar.json"));
const w = { BOOTH_CONFIG: {}, localStorage: { getItem: () => null }, navigator: {}, console, Intl, fetch: async () => ({ ok: true, json: async () => D }) };
w.window = w; vm.createContext(w); for (const f of ["inti.js", "struk-bingkai.js"]) vm.runInContext(baca(f), w);
const S = w.StrukBingkai;
test("tiap struk: piksel foto minimal 90% dari kamera, atau mentok di batas kanvas iPad", async () => {
  await S.muatDaftar();
  for (const j of S.URUT) for (const a of ["v", "h"]) for (const mm of [58, 80]) {
    const L = S.tata(j, a, mm), sk = S.skalaTajam(L, [{ width: 1920, height: 1440 }]);
    assert.ok(sk >= 2 && sk <= 4 && L.w * sk * L.h * sk <= 16777216, `${j}-${a}-${mm}: ${sk}`);
    const s = L.slots[0], perlu = Math.min(1920 / s.w, 1440 / s.h);
    assert.ok(sk >= Math.min(perlu * 0.9, 3.9, Math.sqrt(16777216 / L.w / L.h) * 0.98), `${j}-${a}-${mm}: skala ${sk}, perlu ${perlu}`);
  }
});
test("kamera kecil tidak dibesarkan percuma", async () => {
  await S.muatDaftar(); assert.equal(S.skalaTajam(S.tata("kar", "v", 80), [{ width: 640, height: 480 }]), 2);
});
test("frame lain (strip, 4R, kartu) juga memakai piksel kamera dan muat di kanvas iPad", () => {
  for (const n of w.BoothInti.LAYOUT_URUT) {
    if (n === "receipt") continue;
    const L = w.BoothInti.tataLetak(n), sk = S.skalaTajam(L, L.slots.map(() => ({ width: 1920, height: 1440 })), 1);
    assert.ok(sk >= 1 && L.w * sk * L.h * sk <= 16777216, `${n}: ${sk}`);
    if (/^strip/.test(n)) assert.ok(sk > 1.9, `${n}: foto kecil harus dibesarkan, ${sk}`);
  }
  assert.match(baca("booth.js"), /skalaTajam\(tataSesi\(\),S\.shots,1\)/);
});
