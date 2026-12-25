// Arena dunia: reaksi terpusat dari bunyi, dan kelengkapan berkas tiap arena (gambar, aturan gerak, rahasia karavan).
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { createRequire } from "node:module";
const akar = new URL("../kolam/game-bersama/", import.meta.url), r = createRequire(import.meta.url), A = r("../kolam/game-bersama/arena.js"), K = r("../kolam/game-bersama/kosmetik.js");
const css = fs.readFileSync(new URL("arena.css", akar), "utf8"), js = fs.readFileSync(new URL("arena.js", akar), "utf8"), ids = K.ARENA.slice(1).map(a => a.id);
test("bunyi jadi reaksi: langkah, makan, menang; kalah dan salah tidak pernah dirayakan", () => {
  assert.equal(A.reaksi("taruh", false), "langkah"); assert.equal(A.reaksi("bagus", false), "besar"); assert.equal(A.reaksi("menang", false), "menang");
  for (const b of ["kalah", "salah", "setBisu"]) assert.equal(A.reaksi(b, true), null);
});
test("tik tombol biasa tidak dihitung langkah, tik di papan dihitung", () => { assert.equal(A.reaksi("tik", false), null); assert.equal(A.reaksi("tik", true), "langkah"); });
test("id dan ambang cap arena tidak berubah", () => assert.deepEqual(K.ARENA.map(a => [a.id, a.butuh]), [["asli", 0], ["kolam", 2], ["lampion", 10], ["daun", 25], ["riak", 50], ["emas", 100]]));
test("tiap arena punya dunia, gaya, dan gambar yang benar-benar ada", () => {
  for (const id of ids) {
    assert.match(js, new RegExp("\\n    " + id + ": \\{")); assert.ok(css.includes(`[data-dunia=${id}]`), id);
    for (const n of ["atas", "bawah", "tepi", "petak", "alas", "contoh"]) assert.ok(fs.existsSync(new URL(`arena/${id}-${n}.svg`, akar)), `${id}-${n}`);
  }
  for (const [, isi] of js.matchAll(/(?:kolam|lampion|daun|emas): "([\w -]+)"/g)) for (const n of isi.split(" ")) assert.ok(fs.existsSync(new URL(`arena/${n}.svg`, akar)), n);
  for (const [, u] of css.matchAll(/url\(([^)"]+)\)/g)) assert.ok(fs.existsSync(new URL(u, akar)), u);
});
test("gerak hanya transform dan opacity", () => {
  for (const [, isi] of css.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^{}]*\})+)\}/g)) for (const [, p] of isi.matchAll(/[{;]\s*([a-z-]+)\s*:/g)) assert.ok(["transform", "opacity"].includes(p), p);
});
test("berkas tambahan ringan: semua di bawah 120 KB, satu arena di bawah 60 KB", () => {
  const d = fs.readdirSync(new URL("arena/", akar)).map(n => [n, fs.statSync(new URL("arena/" + n, akar)).size]), inti = css.length + js.length, jumlah = f => d.filter(f).reduce((a, x) => a + x[1], 0);
  assert.ok(inti + jumlah(() => true) < 120000, String(inti + jumlah(() => true))); for (const id of ids) assert.ok(inti + jumlah(x => x[0].startsWith(id)) < 60000, id);
});
test("karavan di arena lampion berbadan krem dan beratap marun", () => { const s = fs.readFileSync(new URL("arena/lampion-atas.svg", akar), "utf8"); assert.match(s, /height="58" rx="3" fill="#F6EFDF"/); assert.match(s, /fill="#7A1F2B"\/><rect x="-70"/); });
