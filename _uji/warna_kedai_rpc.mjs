// Supabase kecil untuk uji layar Warna Kedai online: fungsi wk_* dijalankan sungguhan di PGlite. Dipakai _uji/uji_warna_kedai_online.py.
// POST /rpc/<fungsi> {argumen}, kepala x-uji = id member  ·  POST /sql "perintah" (hanya menyiapkan meja)  ·  GET /hitung
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const db = new PGlite({ extensions: { pgcrypto } }), id = [], hitung = {};
for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql", "kolam/warna-kedai/online.sql"]) await db.exec(process.env.SERVER_LAMA && f.endsWith("online.sql")
  ? execFileSync("git", ["show", "23422dd:" + f], { cwd: new URL("..", import.meta.url), encoding: "utf8", maxBuffer: 1e8 }) // versi live sebelum ada mode
  : readFileSync(new URL("../" + f, import.meta.url), "utf8"));
for (const [i, n] of ["Rara", "Bimo", "<b>Siti</b> Nurhaliza Putri", "Tono"].entries()) {
  const { rows: [r] } = await db.query("insert into auth.users(email, raw_user_meta_data) values ($1, $2) returning id", [`62812000004${i}@member.tjapduakoi.id`, { phone: "62812000004" + i }]);
  await db.query("update kk_members set nickname = $2 where user_id = $1", [r.id, n.slice(0, 24)]); id.push(r.id);
}
const s = createServer(async (q, r) => {
  let b = ""; for await (const x of q) b += x;
  try {
    let hasil;
    if (q.url === "/hitung") hasil = hitung;
    else if (q.url === "/sql") hasil = (await db.query(b)).rows;
    else {
      const fn = q.url.slice(5), a = Object.entries(JSON.parse(b || "{}")), t = performance.now();
      if (!/^wk_[a-z_]+$/.test(fn) || a.some(([k]) => !/^[a-z_]+$/.test(k))) throw new Error("fungsi tidak dikenal");
      hasil = await db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: q.headers["x-uji"], role: "authenticated" })]);
        await tx.exec("set local role authenticated");
        return (await tx.query(`select public.${fn}(${a.map(([k], i) => `${k} => $${i + 1}`).join(", ")}) h`, a.map(([, v]) => v))).rows[0].h;
      });
      const h = hitung[fn] ||= { n: 0, ms: 0, maks: 0, sama: 0, bait: 0 }, ms = performance.now() - t; h.n++; h.ms += ms; h.maks = Math.max(h.maks, ms); h.sama += hasil?.sama ? 1 : 0; h.bait += JSON.stringify(hasil ?? null).length;
    }
    r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(hasil ?? null));
  } catch (e) { r.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ message: e.message, code: e.code })); }
}).listen(0, "127.0.0.1", () => console.log(JSON.stringify({ port: s.address().port, id })));
