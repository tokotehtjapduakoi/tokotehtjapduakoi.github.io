// Uji mode Santai di server Warna Kedai (online.sql) dan kenaikan dari versi live (naik-mode.sql) di PGlite, tanpa database asli.
// node --test _uji/test_warna_kedai_mode.mjs     SILANG=300 menambah permainan acak. Mode Lengkap dijaga test_warna_kedai_online.mjs.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
const W = createRequire(import.meta.url)("../kolam/warna-kedai/inti.js"), SILANG = +(process.env.SILANG || 40);
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// Versi live = commit terakhir sebelum ada mode. Dipatok supaya uji ini tetap berarti sesudah cabangnya masuk main.
const LIVE = execFileSync("git", ["show", "23422dd:kolam/warna-kedai/online.sql"], { cwd: new URL("..", import.meta.url), encoding: "utf8", maxBuffer: 1e8 }).replace(/\r\n/g, "\n");
const NAIK = baca("kolam/warna-kedai/naik-mode.sql") + baca("kolam/game-bersama/naik-kunci-ruang.sql"), PENUH = baca("kolam/warna-kedai/online.sql");

async function siapkan(...sql) {
  const db = new PGlite({ extensions: { pgcrypto } }), M = [];
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql"]) await db.exec(baca(f));
  for (const x of sql) await db.exec(x);
  const isi = async (q, ...p) => (await db.query(q, p)).rows, nilai = async (q, ...p) => Object.values((await isi(q, ...p))[0] ?? {})[0];
  for (const [i, n] of ["Rara", "Bimo", "Sari", "Tono"].entries()) { const id = await nilai("insert into auth.users(email, raw_user_meta_data) values ($1, $2) returning id", `62812000003${i}@member.tjapduakoi.id`, { phone: "62812000003" + i }); await db.query("update kk_members set nickname = $2 where user_id = $1", [id, n]); M.push(id); }
  const rpc = (m, fn, a = {}) => db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: m, role: "authenticated" })]); await tx.exec("set local role authenticated");
    return Object.values((await tx.query(`select public.${fn}(${Object.keys(a).map((k, i) => k + " => $" + (i + 1)).join(",")})`, Object.values(a))).rows[0])[0];
  });
  const meja = async (id) => (await isi("select * from wk_hands where room_id = $1", id))[0];
  return { db, M, isi, nilai, rpc, meja };
}
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const urutkan = (a) => a.slice().sort((x, y) => x - y), kartuDi = (h, p) => h.letak.map((x, c) => (x === p ? c : -1)).filter((c) => c >= 0);
const kunci = (a) => [a.kk.join(), a.o?.sasaran ?? "", a.o?.beri ?? "", a.o?.rasa ?? ""].join("|"), DEK = W.dek("santai");
const S = await siapkan(PENUH);

function samakan(s, h, ket) {
  assert.equal(h.letak.length, 168); assert.deepEqual(s.tangan.map(urutkan), s.tangan.map((_, p) => kartuDi(h, p)), ket + ": tangan"); assert.deepEqual(h.tumpukan, s.tumpukan, ket + ": tumpukan");
  assert.deepEqual([h.atas, h.rasa, h.giliran, h.arah, h.tumpah, h.diambil ?? -1, h.siap, h.lupa ?? -1, h.tamat, h.pemenang ?? -1, h.langkah, h.kocok], [s.buang.at(-1), s.rasa, s.giliran, s.arah, s.tumpah, s.diambil, s.siap, s.lupa, s.tamat, s.pemenang, s.langkah.length, s.kocok], ket + ": keadaan");
}
test(`Santai: uji silang ${SILANG} permainan acak, server = inti.js`, async () => {
  const { db, isi, nilai } = S;
  await db.exec("create temp table uji(h wk_hands); create table uji_urut(a integer[]); insert into uji_urut values ('{}')");
  const asli = await nilai("select pg_get_functiondef('wk__acak(integer[])'::regprocedure)"); await db.exec("create or replace function wk__acak(a integer[]) returns integer[] language sql volatile set search_path = public as $$ select a from uji_urut $$");
  const hit = { langkah: 0, tolak: 0, es: 0, hujan: 0, lewati: 0, balik: 0, racikan: 0, siap: 0, aman: 0, tegur: 0, kocok: 0, nilai: 0, campur: 0 }, alasan = {};
  try {
    for (let g = 0; g < SILANG; g++) {
      const r = acak(9000 + g), n = 2 + (g % 3), ket = "permainan " + g; let s = W.bagi(g + 1, n, "santai");
      if (g % 4 === 0) s.buang = s.tumpukan.splice(0, s.tumpukan.length - 6).concat(s.buang);
      if (g % 5 === 0) s.tangan.forEach((t) => { s.tumpukan.unshift(...t.splice(3)); });
      const letak = Array(168).fill(-1); s.tangan.forEach((t, p) => t.forEach((c) => { letak[c] = p; })); s.tumpukan.forEach((c) => { letak[c] = 4; }); s.buang.forEach((c) => { letak[c] = 5; });
      await db.exec("delete from uji"); await db.query("insert into uji select wk__mulai($1, $2, $3, $4, $5)", [letak, s.tumpukan, s.buang.at(-1), n, s.giliran]); let h = await nilai("select to_jsonb(h) from uji"); samakan(s, h, ket);
      for (let i = 0; !s.tamat && i < 600; i++) {
        const p = s.giliran, L = W.semuaLangkah(s, p);
        { const pel = r() < .85 ? p : Math.floor(r() * n), t = s.tangan[pel], kk = r() < .6 ? [t[Math.floor(r() * t.length)]] : t.filter(() => r() < .25).slice(0, 3), o = { rasa: r() < .5 ? Math.floor(r() * 6) - 1 : null }, jen = r() < .8 ? "main" : r() < .5 ? "ambil" : "lewat", j = W.jalankan(s, pel, { jenis: jen, kk, o });
          const a = await nilai("select wk__sah(h, $1, $2, $3::int[], null, null, $4) from uji", pel, jen, kk, o.rasa); assert.equal(a, j.ok ? null : j.alasan, ket + ": alasan " + JSON.stringify([pel, jen, kk, o])); if (a) alasan[a] = (alasan[a] || 0) + 1; hit.tolak++; }
        if (i % 3 === 0) {
          const peta = new Map((await isi("select c.* from uji, wk__calon(h, $1) c", p)).map((x) => [kunci({ kk: x.kk, o: x }), x.skor])); assert.deepEqual([...peta.keys()].sort(), L.map(kunci).sort(), ket + ": langkah sah");
          if (L.length) { const derau = L.map(() => r()), q = derau.concat(.9); let k = 0, baik = s.tumpah ? -99 : -1.2, pilih = null; const j = W.pikir(W.pandangan(s, p), "sedang", () => q[k++]);
            L.forEach((a, x) => { const nl = peta.get(kunci(a)) + derau[x] * 2.4; if (nl > baik + 1e-9) { baik = nl; pilih = a; } }); assert.equal(j.jenis === "main" ? kunci(j) : j.jenis, pilih ? kunci(pilih) : s.diambil >= 0 ? "lewat" : "ambil", ket + ": pilihan komputer"); hit.nilai++; }
        }
        for (let q = 0; q < n; q++) {
          const j = W.bel(s, q); assert.equal(await nilai("select wk__jenis_bel(h, $1) from uji", q), j.ok ? j.jenis : null, ket + ": bel");
          if (j.ok && r() < .3) { if (j.s.kocok > s.kocok) await db.query("update uji_urut set a = $1", [j.s.tumpukan.concat(j.kartu.slice(s.tumpukan.length).reverse())]); s = j.s; hit[j.jenis]++; h = await nilai("update uji set h = wk__bel(h, $1) returning to_jsonb(h)", q); samakan(s, h, ket + ": bel"); }
        }
        const a = W.semuaLangkah(s, p), lk = a.length && r() < .85 ? a[Math.floor(r() * a.length)] : { jenis: s.diambil >= 0 ? "lewat" : "ambil" }, j = W.jalankan(s, p, lk); assert.ok(j.ok);
        if (j.kocok) { await db.query("update uji_urut set a = $1", [j.s.tumpukan.concat(j.kartu.slice(s.tumpukan.length).reverse())]); hit.kocok++; }
        if (lk.jenis === "main") { const jn = W.jenis(lk.kk[0]); if (jn in hit) hit[jn]++; if (jn === "hujan" && s.tumpah && W.jenis(s.buang.at(-1)) === "es") hit.campur++; }
        s = j.s; hit.langkah++; h = await nilai("update uji set h = wk__jalan(h, $1, $2, $3::int[], null, null, $4) returning to_jsonb(h)", p, lk.jenis, lk.kk ?? null, lk.o?.rasa ?? null); samakan(s, h, ket + ": " + JSON.stringify(lk));
      }
      if (s.tamat) assert.deepEqual(await nilai("select wk__akhir(h) from uji"), W.urutan(s).map((x) => ({ kursi: x.p, nilai: x.nilai, sisa: x.sisa })));
    }
  } finally { await db.exec(asli + "; drop table uji, uji_urut"); }
  console.log("Santai silang:", JSON.stringify(hit), JSON.stringify(alasan)); for (const x in hit) assert.ok(hit[x] > 0, x + " ikut teruji"); for (const x of ["giliran", "kosong", "ganda", "diambil", "beda", "es", "rasa", "sudah", "lewat"]) assert.ok(alasan[x], "alasan " + x);
});
test("Santai: kocokan server = dek inti.js, 7 kartu, pembuka angka; Lengkap tetap 128 dan 12 kartu", async () => {
  for (let i = 0; i < 90; i++) {
    const n = 2 + (i % 3), h = await S.nilai("select to_jsonb(wk__bagi($1::int, 'santai'))", n); assert.equal(h.letak.length, 168); assert.deepEqual(h.letak.map((x, c) => (x >= 0 ? c : -1)).filter((c) => c >= 0), DEK);
    for (let p = 0; p < n; p++) assert.equal(kartuDi(h, p).length, 7); assert.equal(W.jenis(h.atas), "angka"); assert.equal(h.tumpukan.length, DEK.length - n * 7 - 1);
  }
  assert.equal((await S.nilai("select to_jsonb(wk__bagi(3))")).letak.length, 128);
});
test("ruang: mode dipilih saat membuat, terlihat yang masuk, bertahan di Main lagi; panggilan lama = lengkap; mode ngawur ditolak", async () => {
  const { M, rpc, db, meja, nilai } = S; assert.deepEqual((await rpc(M[0], "wk_me")).mode, ["lengkap", "santai"]);
  let v = await rpc(M[0], "wk_ruang_buat", { p_orang: 2 }); assert.equal(v.ruang.mode, "lengkap");
  for (const x of ["mudah", "", null, "santai'; drop table wk_rooms; --"]) await assert.rejects(rpc(M[0], "wk_ruang_buat", { p_orang: 2, p_mode: x }), /Santai atau Lengkap/);
  v = await rpc(M[0], "wk_ruang_buat", { p_orang: 2, p_mode: "santai" }); const w = await rpc(M[1], "wk_ruang_masuk", { p_kode: v.ruang.kode }); assert.equal(w.ruang.mode, "santai");
  v = await rpc(M[0], "wk_ruang_mulai", { p_ruang: v.ruang.id }); assert.equal(v.tangan.length, 7); assert.equal(v.meja.arah, 1); assert.equal((await meja(v.ruang.id)).letak.length, 168);
  await db.query("update wk_hands set tamat = true, pemenang = 0"); await db.query("update wk_rooms set status = 'selesai'"); v = await rpc(M[0], "wk_lagi", { p_ruang: v.ruang.id }); assert.equal(v.ruang.mode, "santai"); assert.equal(v.tangan.length, 7);
  assert.equal(await nilai("select count(*)::int from pg_proc where proname = 'wk_ruang_buat'"), 1, "tidak ada dua versi fungsi"); await db.exec("delete from wk_rooms");
});
async function selesaikan(D, id, n) { // main lewat fungsi publik sampai tamat; mengembalikan jumlah langkah
  for (let i = 0; i < 1500; i++) {
    const h = await D.meja(id); if (h.tamat) return i;
    if (h.jendela) { await D.db.query("update wk_hands set tenggang = now() - interval '1 second', batas = now() - interval '1 second' where room_id = $1", [id]); await D.rpc(D.M[0], "wk_keadaan", { p_ruang: id, p_versi: 0 }); continue; }
    const c = (await D.isi("select c.* from wk_hands h, wk__calon(h, h.giliran::int) c where h.room_id = $1 order by c.skor + random() * 2.4 desc limit 1", id))[0], m = D.M[h.giliran];
    const v = await D.rpc(m, "wk_main", c ? { p_ruang: id, p_putar: h.putar, p_jenis: "main", p_kartu: c.kk, p_sasaran: c.sasaran, p_beri: c.beri, p_rasa: c.rasa } : { p_ruang: id, p_putar: h.putar, p_jenis: h.diambil == null ? "ambil" : "lewat" });
    assert.equal(v.alasan, undefined); assert.equal(v.basi, undefined);
    for (let p = 0; p < n; p++) { const u = await D.rpc(D.M[p], "wk_keadaan", { p_ruang: id, p_versi: 0 }), k = await D.meja(id); assert.deepEqual(urutkan(u.tangan), kartuDi(k, p)); assert.equal("arah" in u.meja, k.letak.length > 128); u.meja.catatan.forEach((e) => { assert.equal("h" in e, k.letak.length > 128); if ("d" in e) assert.equal(e.p, p, "kartu ambilan bocor"); if ("b" in e) assert.ok(e.p === p || e.s === p); }); }
  }
  assert.fail("permainan tidak selesai");
}
test("Santai lewat fungsi publik: 2, 3, 4 orang sampai tamat, tangan lawan tidak bocor", async () => {
  for (const n of [2, 3, 4]) { let v = await S.rpc(S.M[0], "wk_ruang_buat", { p_orang: n, p_mode: "santai" }); for (let i = 1; i < n; i++) await S.rpc(S.M[i], "wk_ruang_masuk", { p_kode: v.ruang.kode }); v = await S.rpc(S.M[0], "wk_ruang_mulai", { p_ruang: v.ruang.id }); console.log(n, "orang tamat dalam", await selesaikan(S, v.ruang.id, n), "langkah"); await S.db.exec("delete from wk_rooms"); }
});
test("Santai: orang yang diam saat kena +4 mengambil semuanya dan kehilangan giliran; komputer jalan sampai tamat", async () => {
  const { M, rpc, db, meja } = S; let v = await rpc(M[0], "wk_ruang_buat", { p_orang: 3, p_mode: "santai" }); const id = v.ruang.id; for (let i = 0; i < 2; i++) await rpc(M[0], "wk_ruang_komputer", { p_ruang: id, p_tambah: true }); await rpc(M[0], "wk_ruang_mulai", { p_ruang: id });
  const n0 = kartuDi(await meja(id), 0).length; await db.query("update wk_hands set giliran = 0, tumpah = 4, arah = -1, batas = now() - interval '1 second'"); v = await rpc(M[0], "wk_keadaan", { p_ruang: id, p_versi: 0 }); assert.equal(v.tangan.length, n0 + 4); assert.equal(v.meja.giliran, 2); assert.equal(v.meja.tumpah, 0);
  await db.query("update wk_seats set diam = 2"); let i = 0; while ((await meja(id)).tamat === false) { assert.ok(i++ < 1600); await db.query("update wk_hands set batas = now() - interval '1 second', tenggang = now() - interval '1 second'"); await rpc(M[0], "wk_keadaan", { p_ruang: id, p_versi: 0 }); } await db.exec("delete from wk_rooms");
});
test("naik-mode.sql di atas versi live: permainan yang jalan tetap selesai, boleh diulang, hasilnya sama dengan pasang penuh", async () => {
  const D = await siapkan(LIVE); let v = await D.rpc(D.M[0], "wk_ruang_buat", { p_orang: 3 }); const id = v.ruang.id; for (const i of [1, 2]) await D.rpc(D.M[i], "wk_ruang_masuk", { p_kode: v.ruang.kode }); await D.rpc(D.M[0], "wk_ruang_mulai", { p_ruang: id });
  const lobi = await D.rpc(D.M[3], "wk_ruang_buat", { p_orang: 2 }); // ruang yang masih menunggu teman
  for (let i = 0; i < 6; i++) { const h = await D.meja(id); if (!h.jendela) await D.rpc(D.M[h.giliran], "wk_main", { p_ruang: id, p_putar: h.putar, p_jenis: h.diambil == null ? "ambil" : "lewat" }); }
  const sebelum = await D.meja(id); await D.db.exec(NAIK); const sesudah = await D.meja(id); assert.equal(sesudah.arah, 1); delete sesudah.arah; assert.deepEqual(sesudah, sebelum, "keadaan permainan tidak berubah"); await D.db.exec(NAIK);
  v = await D.rpc(D.M[1], "wk_keadaan", { p_ruang: id, p_versi: 0 }); assert.equal(v.ruang.mode, "lengkap"); assert.equal("arah" in v.meja, false);
  console.log("permainan lama selesai sesudah", await selesaikan(D, id, 3), "langkah lagi"); assert.equal((await D.rpc(D.M[3], "wk_keadaan", { p_ruang: lobi.ruang.id, p_versi: 0 })).ruang.mode, "lengkap");
  v = await D.rpc(D.M[0], "wk_lagi", { p_ruang: id }); assert.equal(v.tangan.length, 12); assert.equal((await D.rpc(D.M[3], "wk_ruang_buat", { p_orang: 2 })).ruang.mode, "lengkap", "halaman lama");
  assert.equal((await D.rpc(D.M[3], "wk_ruang_buat", { p_orang: 2, p_mode: "santai" })).ruang.mode, "santai");
  const cap = "select jsonb_object_agg(p.oid::regprocedure::text, md5(p.prosrc) || p.prosecdef::text || p.provolatile::text || coalesce(p.proconfig::text, '') || coalesce(p.proacl::text, '') order by p.oid::regprocedure::text) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wk\\_%'", kol = "select jsonb_agg(table_name || '.' || column_name || data_type || is_nullable || coalesce(column_default, '') order by table_name, column_name) from information_schema.columns where table_name like 'wk\\_%'";
  assert.deepEqual(await D.nilai(cap), await S.nilai(cap)); assert.deepEqual(await D.nilai(kol), await S.nilai(kol)); assert.equal(await D.nilai("select count(*)::int from pg_constraint where conrelid = 'wk_rooms'::regclass and pg_get_constraintdef(oid) like '%santai%'"), 1);
  await D.db.exec(PENUH); assert.deepEqual(await D.nilai(cap), await S.nilai(cap)); await D.db.close();
});
