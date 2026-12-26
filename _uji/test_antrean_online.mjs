// Uji kasir/antrean-online.sql di PGlite (tanpa database asli): pemesan online melihat nomor + jumlah di depan, hanya miliknya.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const HP = "hpujiAAAAAAAAAAAAAAAAAAA";
let db, hitung = 0;
const satu = (sql, p) => db.query(sql, p).then((r) => r.rows[0]);
const nota = (no, menitLalu, { status = "lunas", cabang = 1 } = {}) => satu(
  `insert into pos_notas(id, no, cashier, device, shift_id, client_at, subtotal, total, server_total, method_id, photo_path, status, customer_name, cabang_id)
   values (gen_random_uuid(), $1, gen_random_uuid(), 'hp', 1, now() - make_interval(mins => $2), 18000, 18000, 18000, 1, $1 || '.jpg', $3, 'Rina Rahasia', $4) returning id`,
  [no, menitLalu, status, cabang]).then((r) => r.id);
const tanda = (id, state) => db.query(`insert into pos_order_states(nota_id, state) values ($1, $2) on conflict (nota_id) do update set state = excluded.state`, [id, state]);
// pesanan online yang sudah diterima kasir; id = notanya (null = belum Lunas)
const pesanan = async (id, { hp = HP, terima = 5, tolak = false } = {}) => {
  const kode = "K" + String(++hitung).padStart(3, "0");
  await db.query(`insert into pos_preorders(code, name, lines, device, taken_at, nota_id, rejected_at)
    values ($1, 'Rina', '[]', $2, now() - make_interval(mins => $3), $4, case when $5 then now() end)`, [kode, hp, terima, id, tolak]);
  return kode;
};
const sebagaiAnon = (sql, p) => db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query(sql, p)).rows; });
const lihat = (kode, hp = HP) => sebagaiAnon("select public.pos_preorder_antrean($1, $2) a", [kode, hp]).then((r) => r[0].a);
const sakelar = (n) => db.query("update kk_program set value = $1 where key = 'antrean_online'", [n]);

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "kasir/setup.sql", "booth/setup.sql", "kasir/cabang-c1.sql", "kolam/sambutan.sql", "kasir/cabang-c2.sql",
    "kasir/antrean-tv.sql", "kasir/antrean-online.sql"]) await db.exec(baca(f));
  await db.exec("set session_replication_role = replica"); // lewati kunci tamu (shift, metode) untuk data uji
});
beforeEach(async () => {
  await db.exec("delete from pos_order_states; delete from pos_preorders; delete from pos_notas; update kk_program set value = 30 where key = 'antrean_online_menit'");
  await sakelar(1);
});

test("bawaan mati; mati = tidak ada nomor yang keluar", async () => {
  const d = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "kasir/setup.sql", "booth/setup.sql", "kasir/cabang-c1.sql", "kolam/sambutan.sql", "kasir/cabang-c2.sql", "kasir/antrean-online.sql", "kasir/antrean-online.sql"]) await d.exec(baca(f));
  assert.equal((await d.query("select value from kk_program where key = 'antrean_online'")).rows[0].value, 0);
  await d.close();
  const k = await pesanan(await nota("K261226-012", 1)); await sakelar(0);
  assert.deepEqual(await lihat(k), { aktif: false });
});

test("diterima tapi belum Lunas: jujur belum punya nomor", async () => {
  assert.deepEqual(await lihat(await pesanan(null)), { aktif: true, keadaan: "menunggu_nota" });
});

test("nomor sama dengan TV, hitung pesanan di depan, lalu siap, lalu diambil", async () => {
  await nota("K261226-009", 9); await nota("K261226-010", 8); const c = await nota("K261226-011", 7);
  const n = await nota("K261226-012", 3); await nota("K261226-013", 1);
  const k = await pesanan(n);
  assert.deepEqual(await lihat(k), { aktif: true, keadaan: "dibuat", nomor: 12, depan: 3, lama: false });
  const tv = (await sebagaiAnon("select public.pos_antrean_tv() t"))[0].t;
  assert.ok(tv.dibuat.includes(12));
  await tanda(c, "siap");
  assert.equal((await lihat(k)).depan, 2);
  await tanda(n, "siap");
  assert.deepEqual(await lihat(k), { aktif: true, keadaan: "siap", nomor: 12 });
  await tanda(n, "diambil");
  assert.deepEqual(await lihat(k), { aktif: true, keadaan: "diambil", nomor: 12 });
});

test("nota batal, uji, dan cabang lain tidak ikut dihitung di depan", async () => {
  await nota("K261226-001", 9, { status: "batal" }); await nota("U261226-AB12CD", 8, { status: "uji" }); await nota("K261226-002", 7, { cabang: 2 });
  assert.equal((await lihat(await pesanan(await nota("K261226-003", 1)))).depan, 0);
});

test("kru lupa menekan SIAP satu nota: nota itu tidak ikut dihitung", async () => {
  await nota("K261226-001", 50); await tanda(await nota("K261226-002", 40), "diambil"); await nota("K261226-003", 5);
  assert.equal((await lihat(await pesanan(await nota("K261226-004", 1)))).depan, 1);
});

test("kru tidak memakai tombol sama sekali: jumlah tidak ditampilkan", async () => {
  await nota("K261226-001", 50); await nota("K261226-002", 40);
  const r = await lihat(await pesanan(await nota("K261226-003", 1)));
  assert.equal(r.depan, null); assert.equal(r.nomor, 3);
});

test("pesanan sendiri lama belum ditandai: lama = true, dan batas menit bisa diatur", async () => {
  const k = await pesanan(await nota("K261226-003", 35));
  assert.equal((await lihat(k)).lama, true);
  await db.query("update kk_program set value = 60 where key = 'antrean_online_menit'");
  assert.equal((await lihat(k)).lama, false);
});

test("lewat tengah malam: urut waktu, bukan urut nomor", async () => {
  await nota("K261226-080", 6);
  const r = await lihat(await pesanan(await nota("K261227-001", 2)));
  assert.deepEqual([r.nomor, r.depan], [1, 1]);
});

test("lewat 4 jam, nota dibatalkan, dan nota latihan", async () => {
  assert.equal((await lihat(await pesanan(await nota("K261226-001", 250)))).keadaan, "lewat");
  assert.equal((await lihat(await pesanan(null, { terima: 250 }))).keadaan, "lewat");
  assert.equal((await lihat(await pesanan(await nota("K261226-002", 2, { status: "batal" })))).keadaan, "batal");
  const u = await nota("U261226-123456", 1, { status: "uji" });
  assert.deepEqual(await lihat(await pesanan(u)), { aktif: true, keadaan: "dibuat", nomor: null, depan: null, lama: false });
});

test("hanya HP pemesan; kode orang lain, HP kosong, dan pesanan ditolak tidak memberi apa-apa", async () => {
  const n = await nota("K261226-005", 1), k = await pesanan(n);
  assert.equal(await lihat(k, "hpLAINBBBBBBBBBBBBBBBBBB"), null);
  assert.equal(await lihat(k, null), null); assert.equal(await lihat("ZZZZ"), null); assert.equal(await lihat(null), null);
  assert.equal(await lihat(await pesanan(n, { tolak: true })), null);
  assert.ok(!JSON.stringify(await lihat(k)).includes("Rina"));
});

test("pengaturan: hanya pemilik dengan 2 langkah, angka dijaga", async () => {
  await assert.rejects(sebagaiAnon("select public.pos_antrean_online_set(true, 30)"), /permission denied/);
  const uid = (await satu("select gen_random_uuid() u")).u;
  const atur = (peran, aal, a, m) => db.transaction(async (tx) => {
    await tx.query("insert into kk_staff(user_id, role, name) values ($1, $2, 'x') on conflict (user_id) do update set role = excluded.role", [uid, peran]);
    await tx.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: uid, aal, role: "authenticated" }), uid]);
    await tx.exec("set local role authenticated");
    await tx.query("select public.pos_antrean_online_set($1, $2)", [a, m]);
  });
  await assert.rejects(atur("kasir", "aal2", true, 30), /Khusus pemilik/);
  await assert.rejects(atur("pemilik", "aal1", true, 30), /Khusus pemilik/);
  await assert.rejects(atur("pemilik", "aal2", true, 3), /5 sampai 120/);
  await assert.rejects(atur("pemilik", "aal2", null, 30), /Isi/);
  await atur("pemilik", "aal2", false, 45);
  assert.deepEqual((await db.query("select value from kk_program where key like 'antrean_online%' order by key")).rows.map((r) => r.value), [0, 45]);
});

test("berkas batal menghapus semuanya, tanpa menyentuh TV", async () => {
  const d = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "kasir/setup.sql", "booth/setup.sql", "kasir/cabang-c1.sql", "kolam/sambutan.sql", "kasir/cabang-c2.sql", "kasir/antrean-tv.sql", "kasir/antrean-online.sql", "kasir/batal-antrean-online.sql"]) await d.exec(baca(f));
  assert.equal((await d.query("select count(*)::int n from pg_proc where proname in ('pos_preorder_antrean','pos_antrean_online_set')")).rows[0].n, 0);
  assert.equal((await d.query("select count(*)::int n from kk_program where key like 'antrean_online%'")).rows[0].n, 0);
  assert.equal((await d.query("select count(*)::int n from pg_proc where proname = 'pos_antrean_tv'")).rows[0].n, 1);
  await d.close();
});
