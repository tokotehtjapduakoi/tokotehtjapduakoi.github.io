// Aturan layar Admin > Isi Website, dan daftar gamenya sama dengan folder game. node --test _uji/test_isi_admin.mjs
import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module"; import { existsSync, readdirSync } from "node:fs";
const { _uji: U } = createRequire(import.meta.url)("../kolam/admin/isi.js"), P = { nyala: true, judul: "Libur", isi: "", jenis: "libur", tempat: ["menu"], sampai: "2999-01-01T00:00:00+08:00" };
test("yang belum lengkap tidak bisa terbit, mematikan selalu bisa", () => {
  assert.equal(U.kurang(P), ""); for (const u of [{ judul: "  " }, { tempat: [] }, { sampai: undefined }, { sampai: "2020-01-01T00:00:00+08:00" }]) assert.notEqual(U.kurang({ ...P, ...u }), ""); assert.equal(U.kurang({ ...P, judul: "", nyala: false }), "");
});
test("batas tampil memakai tanggal Samarinda, juga sesudah tengah malam", () => {
  assert.equal(U.sampaiHari(0, Date.parse("2026-12-30T17:00:00Z")), "2026-12-31T23:59:00+08:00"); assert.equal(U.sampaiHari(1, Date.parse("2026-12-31T15:00:00Z")), "2027-01-01T23:59:00+08:00");
});
test("daftar game sama dengan folder game di website", () => {
  assert.deepEqual(Object.keys(U.GAME).sort(), readdirSync("kolam").filter((x) => x !== "admin" && existsSync(`kolam/${x}/index.html`)).sort()); for (const k of Object.keys(U.GAME)) assert.ok(existsSync(`assets/game/${k}.webp`), k);
});
