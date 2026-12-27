// Tulisan jenis dan tanda tingkat di 13 kartu Kolam harus terbaca (kontras >= 4,5). node _uji/test_kartu_terbaca.mjs
import fs from "node:fs";
const s = fs.readFileSync(new URL("../kolam/app.js", import.meta.url), "utf8"), ambil = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw Error("tidak ketemu: " + a); return s.slice(i, j) };
const kode = ambil("const CARDS=", "const byId=") + ambil("const LORE=", "/* kartu SR/UR miring");
const f = new Function("RULE", "esc", "scene", "document", "matchMedia", kode + ";return [...CARDS,SECRET].map(c=>[c,art(c)])");
const L = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] };
const K = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) };
let gagal = 0;
for (const [c, svg] of f({ pts: { R: 1, SR: 5, UR: 25 } }, x => x, () => "")) {
  const lencana = svg.match(/<circle [^>]*?fill="(#\w{6})"[^>]*\/><text [^>]*fill="(#\w{6})">(?:R|SR|UR)</), jenis = svg.match(/<rect (?:(?!<rect)[^])*?fill="(#\w{6})"(?:(?!<rect)[^])*?<text [^>]*fill="(#\w{6})">[^<]*RARE/);
  const k = [K(lencana[1], lencana[2]), K(jenis[1], jenis[2])]; const ok = k.every(x => x >= 4.5); gagal += !ok; console.log(ok ? "lolos " : "GAGAL ", c.nm, k.map(x => x.toFixed(1)).join(" / "));
}
if (gagal) { console.log("GAGAL", gagal); process.exit(1) } console.log("SEMUA LULUS");
