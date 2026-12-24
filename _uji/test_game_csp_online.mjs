// Halaman game yang memuat jalur online harus mengizinkan sambungan websocket Supabase; tanpa ini main online diam-diam tidak pernah tersambung.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
const akar = new URL("../kolam/", import.meta.url);
test("halaman yang memuat daring*.js mengizinkan wss Supabase di CSP", () => {
  const h = readdirSync(akar).map((d) => new URL(d + "/index.html", akar)).filter((u) => existsSync(u)).map((u) => [u.pathname, readFileSync(u, "utf8")]).filter(([, s]) => /game-bersama\/daring[a-z-]*\.js/.test(s));
  assert.ok(h.length >= 3);
  h.forEach(([n, s]) => assert.match(s.match(/connect-src[^;]*/)[0], /wss:\/\/\*\.supabase\.co/, n));
});
