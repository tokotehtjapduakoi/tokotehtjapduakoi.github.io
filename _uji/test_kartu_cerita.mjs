// 13 kartu Kolam: gambar kartu dan koinya ada, dan tulisan di dalam gambar masih sama dengan kode. node _uji/test_kartu_cerita.mjs
// Gagal di sini = gambar kartu harus dibuat ulang (vault RANCANGAN/koi/kartu-ikan: kartu4.py, lalu ekspor.py), baru angka/sidik di bawah diganti.
import fs from "node:fs"; import assert from "node:assert"; import { createHash } from "node:crypto";
const akar = new URL("../", import.meta.url), s = fs.readFileSync(new URL("kolam/app.js", akar), "utf8"), ambil = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw Error("tidak ketemu: " + a); return s.slice(i, j) };
const [K, LORE, pts] = new Function(ambil("const RULE=", "const persen=") + ambil("const CARDS=", "const byId=") + ambil("const LORE=", "const KARTU_URL=") + ";return [[...CARDS,SECRET],LORE,RULE.pts]")();
assert.equal(K.length, 13);
assert.deepEqual(pts, { R: 1, SR: 5, UR: 25 }, "POIN tercetak di gambar kartu");
const ada = p => { const n = fs.statSync(new URL(p, akar)).size; assert(n > 5000 && n < 150000, p + " " + n) };
K.forEach(c => { ada(`assets/kartu/${c.id}.webp`); c.id === "tjap" ? ["yang", "yin"].forEach(v => ada(`assets/koi/kolam/${v}.webp`)) : ada(`assets/koi/kolam/${c.id}.webp`) });
const sidik = createHash("sha256").update(JSON.stringify(K.map(c => [c.nm, c.t, LORE[c.id]]))).digest("hex").slice(0, 12);
assert.equal(sidik, "4b2fee0213c2", "nama, tingkat, atau cerita berubah: gambar kartu harus dibuat ulang");
console.log("SEMUA LULUS");
