// Uji kasir/antrean-tv.sql di PGlite (tanpa database asli): TV hanya mendapat NOMOR antrean, tanpa nama/isi/harga.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
let db;
const nota = (no, menitLalu, status = "lunas", nama = "Rina Rahasia") => db.query(
  `insert into pos_notas(id, no, cashier, device, shift_id, client_at, subtotal, total, server_total, method_id, photo_path, status, customer_name)
   values (gen_random_uuid(), $1, gen_random_uuid(), 'hp', 1, now() - make_interval(mins => $2), 18000, 18000, 18000, 1, $1 || '.jpg', $3, $4) returning id`,
  [no, menitLalu, status, nama]).then((r) => r.rows[0].id);
const sebagaiAnon = (sql) => db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query(sql)).rows });

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "kasir/setup.sql", "kasir/antrean-tv.sql"]) await db.exec(baca(f));
  await db.exec("set session_replication_role = replica"); // lewati kunci tamu (shift, metode) untuk data uji
  const a = await nota("K261216-007", 10), b = await nota("K261216-008", 5); await nota("K261216-009", 2);
  await nota("K261216-003", 300); await nota("K261216-010", 1, "uji");
  await db.query(`insert into pos_order_states(nota_id, state) values ($1, 'siap'), ($2, 'diambil')`, [a, b]);
});

test("TV: nomor siap dan sedang dibuat, tanpa nama, uji, atau pesanan lama", async () => {
  const [r] = await sebagaiAnon("select public.pos_antrean_tv() t");
  assert.deepEqual(r.t.siap.map((x) => x.nomor), [7]);
  assert.deepEqual(r.t.dibuat, [9], "8 sudah diambil, 3 lewat 4 jam, 10 nota uji");
  assert.ok(!JSON.stringify(r.t).includes("Rina"), "nama pembeli tidak pernah keluar");
});

test("tamu tidak bisa membaca daftar antrean lengkap (pos_queue tetap khusus staf)", async () => {
  await assert.rejects(sebagaiAnon("select public.pos_queue()"), /permission denied/);
});
