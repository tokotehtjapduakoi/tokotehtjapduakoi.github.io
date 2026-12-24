// Supabase kecil untuk uji layar Mahjong 4 Pemain: RPC dijalankan sungguhan di PGlite. Dipakai _uji/uji_mahjong_komputer.py.
// POST /rpc/<fungsi> {argumen}  ·  POST /sql "perintah" (hanya untuk menyiapkan keadaan meja)
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const db = new PGlite({ extensions: { pgcrypto } });
for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql"]) await db.exec(readFileSync(new URL("../" + f, import.meta.url), "utf8"));
await db.exec("update mj_gates set locked = false where game = 'mahjong4'");
const { rows: [{ id }] } = await db.query(`insert into auth.users(email, raw_user_meta_data) values ('6281200000010@member.tjapduakoi.id', '{"phone":"6281200000010"}') returning id`);
await db.query("update kk_members set nickname = 'Rara' where user_id = $1", [id]);
const s = createServer(async (q, r) => {
  let b = ""; for await (const x of q) b += x;
  try {
    let hasil;
    if (q.url === "/sql") hasil = (await db.query(b)).rows;
    else {
      const fn = q.url.slice(5), a = Object.entries(JSON.parse(b || "{}"));
      if (!/^(mh|mj)_[a-z_]+$/.test(fn) || a.some(([k]) => !/^[a-z_]+$/.test(k))) throw new Error("fungsi tidak dikenal");
      hasil = await db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated" })]);
        await tx.exec("set local role authenticated");
        return (await tx.query(`select public.${fn}(${a.map(([k], i) => `${k} => $${i + 1}`).join(", ")}) h`, a.map(([, v]) => v))).rows[0].h;
      });
    }
    r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(hasil ?? null));
  } catch (e) { r.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ message: e.message, code: e.code })); }
}).listen(0, "127.0.0.1", () => console.log(JSON.stringify({ port: s.address().port, id })));
