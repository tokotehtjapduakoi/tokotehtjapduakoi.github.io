// Tiap halaman punya satu gambar pratinjau tautan yang benar-benar ada (1200x630, < 300 KB supaya muncul di WhatsApp).
import test from "node:test"; import assert from "node:assert"; import fs from "node:fs"; import path from "node:path";
const AKAR = path.resolve(import.meta.dirname, ".."), hal = [];
(function cari(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (/^(_uji|node_modules|vendor|\.git)$/.test(e.name)) continue; const p = path.join(d, e.name); e.isDirectory() ? cari(p) : e.name.endsWith(".html") && hal.push(p); } })(AKAR);
for (const f of hal) test("gambar tautan " + path.relative(AKAR, f), () => {
  const t = fs.readFileSync(f, "utf8"), g = [...t.matchAll(/property="og:image" content="([^"]+)"/g)].map(m => m[1]);
  assert.equal(g.length, 1); assert.match(g[0], /^https:\/\/koi\.dkandco\.id\//); assert.equal([...t.matchAll(/property="og:title"/g)].length, 1);
  assert.ok(fs.statSync(path.join(AKAR, new URL(g[0]).pathname)).size < 300 * 1024);
});
