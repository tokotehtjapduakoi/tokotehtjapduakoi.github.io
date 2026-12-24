// Set tampilan 7 game: tiga pilihan, syarat 0/3/30 cap, dan tiap pilihan punya kelas di CSS game itu.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const G = { ludo: "ludo", "perang-kapal": "perang", "ular-tangga": "ular", congklak: "congklak", "petak-kolam": "petak", pasangan: "pasangan", sudoku: "sudoku" };
for (const [g, f] of Object.entries(G)) test(g, () => {
  const baca = (x) => readFileSync(new URL(`../kolam/${g}/${f}.${x}`, import.meta.url), "utf8"), js = baca("js"), css = baca("css");
  const m = js.match(/kunci: "(\w+-set)", awalan: "\1-"[^[]*daftar: \[([\s\S]*?)\]/); assert.ok(m, "grup set ada");
  assert.deepEqual([...m[2].matchAll(/butuh: (\d+)/g)].map((x) => +x[1]), [0, 3, 30]);
  for (const [, id] of m[2].matchAll(/id: "(\w+)"/g)) assert.ok(css.includes(`.${m[1]}-${id}`), id);
});
