// Pengumuman dan game ditutup di sisi pengunjung: apa pun yang rusak = halaman biasa. node --test _uji/test_isi_halaman.mjs
import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module"; import { readFileSync, readdirSync, existsSync } from "node:fs";
const I = createRequire(import.meta.url)("../assets/isi.js"), KINI = Date.parse("2026-12-30T12:00:00+08:00");
const P = { nyala: true, judul: "Hujan deras", isi: "Kami buka jam 7.", jenis: "libur", sampai: "2026-12-31T00:00:00+08:00", tempat: ["beranda", "kolam"] };
const lihat = (ubah, t = "beranda") => I.pengumuman({ pengumuman: { ...P, ...ubah } }, t, KINI);
test("pengumuman tampil hanya di tempat dan waktunya", () => {
  assert.deepEqual(lihat({}), { judul: "Hujan deras", isi: "Kami buka jam 7.", jenis: "libur" });
  assert.equal(lihat({}, "menu"), null); assert.equal(lihat({ nyala: false }), null); assert.equal(lihat({ mulai: "2026-12-30T13:00:00+08:00" }), null);
  assert.equal(lihat({ sampai: "2026-12-30T11:59:00+08:00" }), null);
});
test("isian rusak atau kurang = tidak tampil", () => {
  for (const u of [{ judul: "" }, { judul: 5 }, { sampai: null }, { sampai: "besok" }, { mulai: "ngawur" }, { tempat: null }, { tempat: [] }, { nyala: "true" }]) assert.equal(lihat(u), null, JSON.stringify(u));
  for (const x of [null, undefined, {}, [], { pengumuman: 1 }]) assert.equal(I.pengumuman(x, "beranda", KINI), null);
  assert.equal(lihat({ jenis: "constructor" }).jenis, "kabar"); assert.equal(lihat({ judul: "x".repeat(99) }).judul.length, 40);
});
test("Segera buka: sakelar pemilik menang, rusak atau kosong = bawaan", () => {
  assert.equal(I.segera({ toko: { segera: false } }, true), false); assert.equal(I.segera({ toko: { segera: true } }, false), true);
  for (const x of [null, {}, [], { toko: null }, { toko: { segera: "false" } }, { toko: { segera: 0 } }]) { assert.equal(I.segera(x, true), true); assert.equal(I.segera(x, undefined), false); }
});
test("menutup satu game tidak menyentuh game lain", () => {
  const D = [{ id: "juragan-mahakam", pesan: "Sebentar ya." }, null, { id: "dam" }];
  assert.deepEqual(I.tutup(D, "juragan-mahakam"), { pesan: "Sebentar ya." }); assert.deepEqual(I.tutup(D, "dam"), { pesan: "" });
  for (const x of ["ludo", "mahjong4", "game-bersama"]) assert.equal(I.tutup(D, x), null); for (const x of [null, {}, "x", { message: "galat" }]) assert.equal(I.tutup(x, "dam"), null);
});
test("letak halaman", () => {
  assert.deepEqual(I.letak("/"), { tempat: "beranda" }); assert.deepEqual(I.letak("/menu/"), { tempat: "menu" }); assert.deepEqual(I.letak("/kolam/"), { tempat: "kolam" });
  assert.deepEqual(I.letak("/kolam/juragan-mahakam/"), { game: "juragan-mahakam" }); assert.deepEqual(I.letak("/kolam/admin/"), {}); assert.deepEqual(I.letak("/kasir/"), {});
});
test("berkasnya terpasang di beranda, menu, Kolam, dan semua game", () => {
  const h = ["index.html", "menu/index.html", "kolam/index.html", ...readdirSync("kolam").filter((x) => x !== "admin" && existsSync(`kolam/${x}/index.html`)).map((x) => `kolam/${x}/index.html`)];
  assert.ok(h.length >= 24); for (const f of h) assert.match(readFileSync(f, "utf8"), f === "index.html" ? /<body>\s*<script src="\/assets\/isi\.js\?v=\d+"><\/script>/ : /src="\/assets\/isi\.js\?v=\d+" defer/, f);
});
