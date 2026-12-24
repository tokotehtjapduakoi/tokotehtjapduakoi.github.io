// Uji lawan komputer Mahjong 4 Pemain (mahjong/setup.sql, komputer.sql, batal-komputer.sql) di PGlite, tanpa database asli.
// node --test _uji/test_mahjong_komputer.mjs      TANGAN=80 menambah jumlah tangan simulasi.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const TANGAN = +(process.env.TANGAN || 24);
let db, M;

const buat = async (...isi) => {
  const d = new PGlite({ extensions: { pgcrypto } });
  for (const s of [baca("_uji/supabase_tiruan.sql"), baca("kolam/setup.sql"), ...isi]) await d.exec(s);
  return d;
};
const isi = async (sql, ...p) => (await db.query(sql, p)).rows;
const nilai = async (sql, ...p) => Object.values((await isi(sql, ...p))[0] ?? {})[0];
// Panggil RPC sebagai member, dengan peran & hak akses yang sama seperti lewat Supabase.
const rpc = (m, fn, ...p) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: m, role: "authenticated" })]);
  await tx.exec("set local role authenticated");
  return Object.values((await tx.query(`select public.${fn}(${p.map((_, i) => "$" + (i + 1)).join(",")})`, p)).rows[0])[0];
});
const member = (hp) => nilai("insert into auth.users(email, raw_user_meta_data) values ($1, $2) returning id", hp + "@member.tjapduakoi.id", { phone: hp });
const tua = (rid, detik = 2) => db.query("update mh_rooms set updated_at = now() - make_interval(secs => $2) where id = $1", [rid, detik]);
const lihat = (m, rid) => rpc(m, "mh_state", rid, 0);
const aksi = async (m, rid, a, t) => rpc(m, "mh_act", rid, (await lihat(m, rid)).room.version, t ? { a, t } : { a });
const room = async (bot, faan = 0, tangan = 4) => {
  const v = await rpc(M[0], "mh_room_create", tangan, faan);
  for (let i = 0; i < bot; i++) await rpc(M[0], "mh_room_bot", v.room.id, true);
  return v.room;
};
const tangan = (rid, seat, t, melds = []) => db.query("update mh_hand_seats set concealed = $3, melds = $4, flowers = '{}' where room_id = $1 and seat = $2", [rid, seat, t, JSON.stringify(melds)]);
const kursi = async (rid, seat) => (await isi("select * from mh_hand_seats where room_id = $1 and seat = $2", rid, seat))[0];
const ACAK = ["b9", "b9", "d9", "d9", "k9", "k9", "w4", "w4", "n3", "n3", "b7", "b2", "d5"];
// Semua ubin: tangan + bunga + buangan + set + sisa tembok, dihitung per jenis.
const semuaUbin = async (rid) => (await isi(`select t, count(*)::int n from (
    select unnest(concealed || flowers || discards) t from mh_hand_seats where room_id = $1
    union all select case when m->>'t' = 'C' then left(m->>'k', 1) || (substr(m->>'k', 2)::int + g) else m->>'k' end
      from mh_hand_seats, jsonb_array_elements(melds) m, generate_series(0, case when m->>'t' = 'K' then 3 else 2 end) g where room_id = $1
    union all select unnest(wall[draw_pos:back_pos]) from mh_hands where room_id = $1) z group by 1`, rid));

before(async () => {
  db = await buat(baca("mahjong/setup.sql"));
  await db.exec("update mj_gates set locked = false where game = 'mahjong4'");
  M = [];
  for (let i = 0; i < 5; i++) M.push(await member("62812000001" + i));
});
beforeEach(() => db.exec("delete from mh_rooms"));

test("tuan rumah menambah dan melepas komputer; kursi komputer jelas ditandai", async () => {
  const r = await room(0);
  let v = await rpc(M[0], "mh_room_bot", r.id, true);
  assert.equal(v.seats.length, 2);
  assert.deepEqual([v.seats[0].bot, v.seats[0].me, v.seats[0].host], [false, true, true]);
  assert.deepEqual([v.seats[1].bot, v.seats[1].me, v.seats[1].host], [true, false, false]);
  await rpc(M[0], "mh_room_bot", r.id, true);
  v = await rpc(M[0], "mh_room_bot", r.id, true);
  assert.equal(new Set(v.seats.map((s) => s.name)).size, 4, "nama komputer tidak kembar");
  assert.ok(!v.seats.slice(1).some((s) => s.name === "Member"));
  await assert.rejects(rpc(M[0], "mh_room_bot", r.id, true), /penuh/);
  for (let n = 3; n >= 1; n--) assert.equal((await rpc(M[0], "mh_room_bot", r.id, false)).seats.length, n);
  await assert.rejects(rpc(M[0], "mh_room_bot", r.id, false), /Belum ada komputer/);
  assert.equal((await rpc(M[0], "mh_me")).komputer, true);
});

test("bukan tuan rumah, orang luar, tamu, dan saat main: ditolak", async () => {
  const r = await room(1);
  await rpc(M[1], "mh_room_join", r.code);
  await assert.rejects(rpc(M[1], "mh_room_bot", r.id, true), /tuan rumah/);
  await assert.rejects(rpc(M[2], "mh_room_bot", r.id, false), /tuan rumah/);
  await assert.rejects(rpc(M[2], "mh_room_bot", "00000000-0000-4000-8000-000000000000", true), /tuan rumah/);
  await assert.rejects(rpc(M[0], "mh_room_bot", r.id, null), /Pilih/);
  await rpc(M[0], "mh_room_start", r.id);
  await assert.rejects(rpc(M[0], "mh_room_bot", r.id, true), /sebelum main/);
  await assert.rejects(rpc(M[0], "mh_room_bot", r.id, false), /sebelum main/);
  await db.exec("delete from mh_rooms");
  const tuaRoom = await room(1);
  await tua(tuaRoom.id, 3 * 3600);
  await assert.rejects(rpc(M[0], "mh_room_bot", tuaRoom.id, true), /sebelum main/, "lobi basi tidak hidup lagi");
});

test("room penuh komputer: teman menggantikan satu komputer, tetap ditolak kalau penuh orang", async () => {
  const r = await room(3);
  for (let i = 1; i <= 3; i++) {
    const v = await rpc(M[i], "mh_room_join", r.code);
    assert.equal(v.seats.length, 4);
    assert.equal(v.seats.filter((s) => s.bot).length, 3 - i);
    assert.equal(v.seats.filter((s) => s.me).length, 1);
  }
  await assert.rejects(rpc(M[4], "mh_room_join", r.code), /penuh/);
});

test("1 orang + 3 komputer: bandar orang, 1 kredit, langkah berjeda dan tidak dobel", async () => {
  await db.exec("update mj_gates set locked = true where game = 'mahjong4'");
  try {
    const r = await room(3);
    await assert.rejects(rpc(M[0], "mh_room_start", r.id), /kredit/);
    await db.query("insert into mj_passes(id, member_id, game, via, status) values (gen_random_uuid(), $1, 'mahjong4', 'kode', 'aktif')", [M[0]]);
    await rpc(M[0], "mh_room_start", r.id);
    assert.equal(await nilai("select count(*)::int from mj_passes where used_room = $1", r.id), 1);
    await tangan(r.id, 0, [...ACAK, "w1"]);
    for (const s of [1, 2, 3]) await tangan(r.id, s, ["k1", "k2", "k4", "b1", "b3", "b5", "d1", "d2", "d4", "d6", "w2", "w3", "n1"]);
    await db.query("update mh_hands set last_draw = 'w1' where room_id = $1", [r.id]);
    let v = await aksi(M[0], r.id, "buang", "w1");
    assert.equal(v.hand.turn, 1);
    assert.equal((await lihat(M[0], r.id)).room.version, v.room.version, "belum 1 detik: komputer menunggu");
    await tua(r.id);
    const w = await lihat(M[0], r.id);
    assert.equal(w.room.version, v.room.version + 1);
    assert.equal(w.seats[1].discards.length, 1, "komputer kursi 1 membuang satu ubin");
    const x = await lihat(M[0], r.id);
    assert.equal(x.room.version, w.room.version, "HP kedua yang bertanya di saat sama tidak menjalankan komputer lagi");
    assert.equal(x.seats[2].discards.length, 0);
  } finally { await db.exec("update mj_gates set locked = false where game = 'mahjong4'"); }
});

test("komputer menjawab klaim diam-diam selama orang masih memilih, lalu jalan setelah orang menjawab", async () => {
  const r = await room(1);
  await rpc(M[1], "mh_room_join", r.code);   // kursi 0 dan 2 orang, kursi 1 komputer
  await rpc(M[0], "mh_room_start", r.id);
  await tangan(r.id, 0, [...ACAK, "n1"]);
  await tangan(r.id, 1, ["n1", "n1", "b1", "b3", "b5", "d1", "d2", "d4", "d6", "w2", "w3", "k1", "k9"]);
  await tangan(r.id, 2, ["n1", "n1", "b1", "b3", "b5", "d1", "d2", "d4", "d6", "w2", "w3", "k1", "k9"]);
  const v = await aksi(M[0], r.id, "buang", "n1");
  await tua(r.id);
  const w = await lihat(M[1], r.id);
  assert.equal(w.room.version, v.room.version, "versi tetap: ketukan orang tidak jadi basi");
  assert.equal(w.hand.phase, "klaim");
  const x = await rpc(M[1], "mh_act", r.id, w.room.version, { a: "lewat" });
  assert.equal(x.hand.phase, "buang");
  assert.equal(x.hand.turn, 1);
  assert.deepEqual((await kursi(r.id, 1)).melds, [{ t: "P", k: "n1", o: true }], "pung naga diambil komputer");
});

test("waktu klaim habis: jawaban komputer tetap dihitung", async () => {
  const r = await room(1);
  await rpc(M[0], "mh_room_start", r.id);
  await tangan(r.id, 0, [...ACAK, "b8"]);
  await tangan(r.id, 1, ["b6", "b7", "b1", "b1", "b1", "d1", "d1", "d1", "w2", "w2", "w2", "k1", "k1"]);
  await aksi(M[0], r.id, "buang", "b8");
  await db.query("update mh_hands set deadline = now() - interval '1 second' where room_id = $1", [r.id]);
  await tua(r.id, 20);
  const v = await lihat(M[0], r.id);
  assert.equal(v.hand.result?.winner, 1);
  assert.equal(v.seats[1].score, v.hand.result.points);
});

test("pilihan komputer: menang, klaim yang berguna, membuang ubin paling sendirian", async () => {
  const r = await room(3);
  await rpc(M[0], "mh_room_start", r.id);
  const pilih = async (seat) => nilai("select mh__bot_pilih($1, $2::smallint)", r.id, seat);
  const giliran = (t) => db.query("update mh_hands set turn = 1, phase = 'buang', last_draw = $2 where room_id = $1", [r.id, t]);
  const buangan = (t, dari = 0) => db.query("update mh_hands set turn = null, phase = 'klaim', claim_kind = 'buang', discard_tile = $2, discard_seat = $3, claims = '{}' where room_id = $1", [r.id, t, dari]);
  await tangan(r.id, 1, ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "d9", "k5", "k6", "k7", "w3", "w3"]);
  await giliran("w3");
  assert.deepEqual(await pilih(1), { a: "menang" });
  await tangan(r.id, 1, ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "d9", "k5", "k6", "n2", "w3", "w3"]);
  await giliran("n2");
  assert.deepEqual(await pilih(1), { a: "buang", t: "n2" });
  await tangan(r.id, 1, ["k1", "k2", "k3", "b4", "b5", "b6", "d7", "d8", "k9", "w1", "w2", "n1", "n2"]);
  await buangan("d9");
  assert.deepEqual(await pilih(1), { a: "chow", t: "d7" }, "melengkapi urutan");
  await buangan("b5");
  assert.equal((await pilih(1)).a, "lewat", "chow yang merusak set jadi ditolak");
  await tangan(r.id, 2, ["n1", "n1", "k2", "k5", "k8", "b1", "b4", "b7", "d1", "d4", "d7", "w1", "w2"]);
  await buangan("n1");
  assert.equal((await pilih(2)).a, "pung", "naga bernilai");
  await tangan(r.id, 1, ["k1", "k1", "k1", "k1", "b4", "b5", "b6", "d7", "d8", "d9", "k6", "k7", "w3", "w3"]);
  await giliran("k1");
  assert.deepEqual(await pilih(1), { a: "kong", t: "k1" });
});

test("komputer tidak mengintip: ubin orang lain dan tembok tidak mengubah pilihannya", async () => {
  const r = await room(3);
  await rpc(M[0], "mh_room_start", r.id);
  await db.query("update mh_hands set turn = 1, last_draw = (select concealed[13] from mh_hand_seats where room_id = $1 and seat = 1) where room_id = $1", [r.id]);
  await db.query("update mh_hand_seats set concealed = concealed || 'k5'::text where room_id = $1 and seat = 1", [r.id]);
  const a = await nilai("select mh__bot_pilih($1, 1::smallint)", r.id);
  await db.query("update mh_hand_seats set concealed = array_fill('k5'::text, array[13]) where room_id = $1 and seat <> 1", [r.id]);
  await db.query("update mh_hands set wall = array_fill('k5'::text, array[144]) where room_id = $1", [r.id]);
  assert.deepEqual(await nilai("select mh__bot_pilih($1, 1::smallint)", r.id), a);
});

test("tangan komputer tidak bocor ke HP, tidak ada pilihan milik komputer", async () => {
  const r = await room(3);
  await rpc(M[0], "mh_room_start", r.id);
  await tangan(r.id, 1, ["w1", "w1", "w1"], [{ t: "K", k: "n2", o: false }]);
  await db.query("update mh_hands set turn = 1, last_draw = 'w1', claims = '{}' where room_id = $1", [r.id]);
  const v = await lihat(M[0], r.id), s = v.seats[1];
  assert.deepEqual(Object.keys(s).sort(), ["bot", "count", "discards", "flowers", "host", "me", "melds", "name", "score", "seat", "wind"]);
  assert.deepEqual(s.melds, [{ t: "K", k: null, o: false }]);
  assert.equal(v.hand.last_draw, null);
  assert.deepEqual(v.actions, []);
  assert.ok(!/wall"|claims|concealed/.test(JSON.stringify(v)));
});

test("room yang ditinggal: orang satu-satunya bisa mengakhiri; room lama ditutup; dua orang tetap seperti dulu", async () => {
  let r = await room(3);
  await rpc(M[0], "mh_room_start", r.id);
  await rpc(M[0], "mh_room_leave", r.id);
  assert.equal(await nilai("select status from mh_rooms where id = $1", r.id), "batal");
  assert.equal((await rpc(M[0], "mh_me")).room, null);
  await tua(r.id);
  assert.equal((await lihat(M[0], r.id)).room.status, "batal");
  r = await room(3);
  await rpc(M[0], "mh_room_start", r.id);
  await tua(r.id, 4 * 3600);
  await rpc(M[1], "mh_room_create", 4, 0);
  assert.equal(await nilai("select status from mh_rooms where id = $1", r.id), "batal", "ditinggal > 3 jam: berakhir");
  await db.exec("delete from mh_rooms");
  r = await room(2);
  await rpc(M[1], "mh_room_join", r.code);
  await rpc(M[0], "mh_room_start", r.id);
  await assert.rejects(rpc(M[1], "mh_room_leave", r.id), /sedang main/);
});

test("room tanpa komputer: tidak pernah disentuh komputer", async () => {
  const r = await room(0);
  await rpc(M[1], "mh_room_join", r.code);
  const v = await rpc(M[0], "mh_room_start", r.id);
  await tua(r.id, 30);
  assert.equal((await lihat(M[1], r.id)).room.version, v.room.version);
  await assert.rejects(rpc(M[0], "mh_room_leave", r.id), /sedang main/);
});

test(`simulasi ${TANGAN} tangan, 1 orang + 1 sampai 3 komputer: tidak macet, ubin utuh, bayaran nol, menang sah`, async (t) => {
  // Kocokan berbenih supaya gagal bisa diulang. Hanya di database uji.
  const asli = await nilai("select pg_get_functiondef('mh__deal(uuid)'::regprocedure)");
  await db.exec(asli.replace("gen_random_uuid()", "random()"));
  const waktu = [], menang = { orang: 0, komputer: 0, seri: 0 };
  let aksiKomputer = 0;
  try {
    for (let ronde = 0; ronde < Math.ceil(TANGAN / 4); ronde++) {
      await db.exec(`delete from mh_rooms; select setseed(${(ronde + 1) / 1000})`);
      const r = await room([3, 3, 3, 3, 2, 1][ronde % 6], [0, 0, 1, 3][ronde % 4]);   // 2 dan 1 komputer: aturan Sanma
      let v = await rpc(M[0], "mh_room_start", r.id), langkah = 0, tanganKe = 0;
      const penuh = JSON.stringify((await semuaUbin(r.id)).sort((a, b) => a.t < b.t ? -1 : 1));
      while (v.room.status === "main") {
        assert.ok(++langkah < 4000, `macet di benih ${ronde + 1}`);
        if (v.hand.phase === "selesai") {
          if (v.room.hand_no !== tanganKe) {
            tanganKe = v.room.hand_no;
            const h = v.hand.result;
            assert.equal(v.seats.reduce((n, s) => n + s.score, 0), 0, "jumlah skor nol");
            if (h.seri) menang.seri++;
            else {
              menang[h.winner === 0 ? "orang" : "komputer"]++;
              assert.equal(Object.values(h.pay).reduce((a, b) => a + b, 0), 0);
              assert.ok(h.faan >= v.room.min_faan);
              assert.ok(await nilai("select mh__win($1, $2::smallint, $3::text[], $4, false) is not null", r.id, h.winner, h.hand, h.self), "menang sah");
            }
          }
          await db.query("update mh_hands set deadline = now() - interval '1 second' where room_id = $1", [r.id]);
        } else {
          // kalau menang, ubin kemenangan pindah ke tangan pemenang: tetap utuh
          assert.equal(JSON.stringify((await semuaUbin(r.id)).sort((a, b) => a.t < b.t ? -1 : 1)), penuh, "ubin utuh");
          const A = v.actions.map((x) => x.a);
          if (A.length) {
            const a = A.includes("menang") ? { a: "menang" } : A.includes("lewat") ? { a: "lewat" } : { a: "buang", t: v.mine[(ronde * 7 + langkah) % v.mine.length] };
            v = await rpc(M[0], "mh_act", r.id, v.room.version, a);
            assert.ok(!v.stale);
            continue;
          }
          await tua(r.id);
        }
        const versi = v.room.version, fase = v.hand.phase, mulai = performance.now();
        v = await lihat(M[0], r.id);
        if (fase !== "selesai") { waktu.push(performance.now() - mulai); aksiKomputer++; assert.equal(v.room.version, versi + 1, "tiap panggilan maju tepat satu langkah"); }
      }
      assert.equal(v.room.status, "selesai");
      assert.equal(v.history.length, 4);
    }
  } finally { await db.exec(asli); }
  waktu.sort((a, b) => a - b);
  t.diagnostic(JSON.stringify({ menang, aksiKomputer, ms: { tengah: +waktu[waktu.length >> 1].toFixed(1), p99: +waktu[Math.floor(waktu.length * .99)].toFixed(1), terlama: +waktu.at(-1).toFixed(1) } }));
  assert.ok(menang.komputer > 0, "komputer bisa menang");
  assert.ok(waktu[Math.floor(waktu.length * .99)] < 100, "langkah komputer < 100 ms (p99, PGlite)");
});

test("hak akses: hanya mh_room_bot yang dibuka untuk member; tamu tidak bisa apa-apa", async () => {
  const f = await isi(`select proname n, has_function_privilege('anon', oid, 'execute') a, has_function_privilege('authenticated', oid, 'execute') m, proconfig::text c
    from pg_proc where pronamespace = 'public'::regnamespace and proname like 'mh\\_%'`);
  assert.ok(f.every((x) => !x.a));
  assert.deepEqual(f.filter((x) => x.m).map((x) => x.n).sort(), ["mh_act", "mh_me", "mh_room_bot", "mh_room_create", "mh_room_join", "mh_room_leave", "mh_room_start", "mh_state"]);
  assert.deepEqual(f.filter((x) => !/search_path/.test(x.c || "")).map((x) => x.n), [], "semua search_path terkunci");
});

// ---------- berkas pemasangan ----------
const potret = async (d) => JSON.stringify([
  (await d.query(`select p.oid::regprocedure::text f, pg_get_functiondef(p.oid) def, p.proacl::text acl from pg_proc p
     where pronamespace = 'public'::regnamespace and proname like 'mh\\_%' order by 1`)).rows,
  (await d.query(`select column_name, data_type, is_nullable from information_schema.columns where table_name = 'mh_seats' order by 1`)).rows,
  (await d.query(`select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid = 'mh_seats'::regclass and contype <> 'n' order by 1`)).rows,
  (await d.query(`select indexname, indexdef from pg_indexes where tablename = 'mh_seats' order by 1`)).rows], null, 1);

test("komputer.sql = setup.sql, boleh diulang; batal-komputer.sql mengembalikan yang lama", async (t) => {
  let lama = null;   // setup.sql sebelum ada komputer, dari riwayat git
  try { lama = execFileSync("git", ["show", "02f6c44:mahjong/setup.sql"], { cwd: new URL("..", import.meta.url), encoding: "utf8", maxBuffer: 1e8 }).replace(/\r\n/g, "\n"); } catch { t.diagnostic("riwayat git tidak ada: perbandingan dengan versi lama dilewati"); }
  const d = await buat(lama ?? baca("mahjong/setup.sql")), awal = await potret(d);
  if (!lama) await d.exec(baca("mahjong/batal-komputer.sql"));
  const dulu = lama ? awal : await potret(d);
  await d.exec(baca("mahjong/komputer.sql"));
  const baru = await potret(d);
  assert.equal(baru, await potret(db), "sama dengan setup.sql baru");
  await d.exec(baca("mahjong/komputer.sql"));
  assert.equal(await potret(d), baru, "boleh dijalankan ulang");
  // room dengan komputer yang masih hidup tidak menghalangi pembatalan
  const simpan = db; db = d;
  try {
    const m = await member("628120000099");
    await d.exec("update mj_gates set locked = false where game = 'mahjong4'");
    const v = await rpc(m, "mh_room_create", 4, 0);
    await rpc(m, "mh_room_bot", v.room.id, true);
    await d.exec(baca("mahjong/batal-komputer.sql"));
    assert.equal(await potret(d), dulu, "kembali seperti semula");
    assert.equal(await nilai("select status from mh_rooms where id = $1", v.room.id), "batal");
    await d.exec(baca("mahjong/batal-komputer.sql"));
    assert.equal((await rpc(m, "mh_room_create", 4, 0)).seats.length, 1);
    await d.exec(baca("mahjong/komputer.sql"));
    assert.equal(await potret(d), baru);
  } finally { db = simpan; }
});
