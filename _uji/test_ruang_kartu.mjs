// Uji main online Gaple dan Cangkulan (kolam/game-bersama/ruang-kartu.sql + batal-ruang-kartu.sql) di PGlite, tanpa database asli.
// node --test _uji/test_ruang_kartu.mjs     SILANG=600 KOMPUTER=200 menambah jumlah permainan acak; BAGIAN=1/3 memecah uji silang ke beberapa proses.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const muat = createRequire(import.meta.url), GP = muat("../kolam/gaple/inti.js"), CG = muat("../kolam/cangkulan/inti.js");
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SILANG = +(process.env.SILANG || 45), KOMPUTER = +(process.env.KOMPUTER || 24), SQL = "kolam/game-bersama/ruang-kartu.sql", BATAL = "kolam/game-bersama/batal-ruang-kartu.sql";
const [BKE, BDARI] = (process.env.BAGIAN || "1/1").split("/").map(Number), DARI = Math.floor(SILANG * (BKE - 1) / BDARI), SAMPAI = Math.floor(SILANG * BKE / BDARI);
let db, M;

const isi = async (sql, ...p) => (await db.query(sql, p)).rows;
const nilai = async (sql, ...p) => Object.values((await isi(sql, ...p))[0] ?? {})[0];
const sebagai = (peran, m, fn, ...p) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(m ? { sub: m, role: peran } : { role: peran })]);
  await tx.exec("set local role " + peran);
  return Object.values((await tx.query(`select public.${fn}(${p.map((_, i) => "$" + (i + 1)).join(",")})`, p)).rows[0])[0];
});
const rpc = (m, fn, ...p) => sebagai("authenticated", m, fn, ...p);
const member = async (hp, nama) => {
  const id = await nilai("insert into auth.users(email, raw_user_meta_data) values ($1, $2) returning id", hp + "@member.tjapduakoi.id", { phone: hp });
  await db.query("update kk_members set nickname = $2 where user_id = $1", [id, nama]); return id;
};
const lihat = (m, rid) => rpc(m, "mk_keadaan", rid, 0);
const meja = (rid) => isi("select * from mk_hands where room_id = $1", rid).then((r) => r[0]);
const lewatWaktu = (rid) => db.query("update mk_hands set batas = now() - interval '1 second' where room_id = $1", [rid]);
const ruang = async (game, n, orang, satu = false) => { // orang = berapa member; sisanya komputer
  const v = await rpc(M[0], "mk_ruang_buat", game, n, satu), id = v.ruang.id;
  for (let i = 1; i < orang; i++) await rpc(M[i], "mk_ruang_masuk", game, v.ruang.kode);
  for (let i = orang; i < n; i++) await rpc(M[0], "mk_ruang_komputer", id, true);
  await rpc(M[0], "mk_ruang_mulai", id);
  return v.ruang;
};
// Ganti keadaan meja; permainan lain jalan dari situ.
const susun = async (rid, s) => { await db.query("update mk_hands set s = $2, no = no + 1, catatan = '[]', batas = now() + interval '30 seconds' where room_id = $1", [rid, s]); await db.query("update mk_rooms set versi = versi + 1 where id = $1", [rid]); };
const main = async (m, rid, c, sisi = 1) => rpc(m, "mk_main", rid, (await lihat(m, rid)).meja.no, c, sisi);
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ambil = (o, kunci) => Object.fromEntries(kunci.map((k) => [k, o[k]]));

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql", SQL]) await db.exec(baca(f));
  M = [];
  for (const [i, n] of ["Rara", "Bimo", "Sari", "Tono", "Wati"].entries()) M.push(await member("62812000004" + i, n));
});
beforeEach(() => db.exec("delete from mk_rooms"));

/* ---------- aturan: SQL harus sama dengan inti.js ---------- */
const K_GP = ["n", "batas", "ronde", "skor", "tamat", "juara", "tangan", "keluar", "kosong", "rantai", "pertama", "ujung", "wajib", "giliran", "pembuka", "hasil"];
const K_CG = ["n", "tangan", "tumpuk", "buang", "meja", "gambar", "awal", "antre", "giliran", "lewat", "selesai", "putaran", "tamat"];
test(`Gaple: uji silang ${SILANG} permainan acak dengan inti.js, langkah sah, alasan tolak, titik, ronde, komputer`, async () => {
  const hit = { langkah: 0, lewat: 0, macet: 0, habis: 0, ronde: 0, tolak: 0, pikir: 0, singkir: 0 };
  for (let g = DARI; g < SAMPAI; g++) {
    const r = acak(700 + g), n = 2 + g % 3, ket = "gaple " + g; let b = g + 1; if (g % 15 === 1) while (!(GP.bagi(b, n).wajib > 0)) b++; // bertiga dan 0-0 ikut dikeluarkan: jarang, jadi dicarikan
    let s = GP.bagi(b, n, { batas: g % 4 === 3 ? 0 : undefined });
    const buka = (dasar, dek, mulai) => nilai("select mk__gp_buka($1, $2, $3)", dasar, dek, mulai), dek = (x) => x.tangan.flat().concat(x.keluar);
    let q = await buka({ n, batas: s.batas, ronde: 1, skor: s.skor, tamat: false, juara: [] }, dek(s), -1); if (s.wajib > 0) hit.singkir++;
    for (let i = 0; i < 900; i++) {
      assert.deepEqual(ambil(q, K_GP), ambil(s, K_GP), ket + " langkah " + i);
      if (s.tamat) break;
      if (s.hasil) { const mulai = s.hasil.pemenang[0]; s = GP.lanjut(s); q = await buka({ ...q, ronde: q.ronde + 1 }, dek(s), mulai); hit.ronde++; continue; }
      const p = s.giliran, l = GP.semuaLangkah(s, p); hit.langkah++;
      assert.deepEqual((await isi("select c, sisi from mk__gp_langkah($1, $2)", q, p)), l, ket + ": pilihan");
      const otak = GP.pikir(GP.pandangan(s, p), "sedang"); assert.deepEqual(await nilai("select mk__gp_pikir($1, $2)", q, p), otak === "lewat" ? null : [otak.c, otak.sisi], ket + ": komputer"); hit.pikir++;
      const c = Math.floor(r() * 28), sisi = r() < .5 ? 0 : 1, a = Math.floor(r() * n), h = GP.sah(s, a, c, sisi);
      assert.equal(await nilai("select mk__gp_sah($1, $2, $3, $4)", q, a, c, sisi), h.ok ? null : h.alasan, ket + ": alasan"); if (!h.ok) hit.tolak++;
      const lw = GP.lewat(s, p); assert.equal(await nilai("select mk__gp_sah($1, $2, null, null)", q, p), lw.ok ? null : lw.alasan);
      const k = l.length ? (r() < .6 ? otak : l[Math.floor(r() * l.length)]) : "lewat"; if (k === "lewat") hit.lewat++;
      s = GP.jalan(s, p, k).s; q = await nilai("select mk__gp_jalan($1, $2, $3, $4)", q, p, k === "lewat" ? null : k.c, k === "lewat" ? null : k.sisi); delete q.e;
      if (s.hasil) hit[s.hasil.jenis]++;
    }
    assert.ok(s.tamat, ket + " tamat");
  }
  console.log("gaple:", JSON.stringify(hit)); for (const k in hit) assert.ok(hit[k] > 0, "keadaan " + k + " harus pernah terjadi");
});
test(`Cangkulan: uji silang ${SILANG} permainan acak dengan inti.js, nyangkul, pungut, urutan habis, batas putaran, komputer`, async () => {
  const hit = { langkah: 0, cangkul: 0, gagalGali: 0, pungut: 0, habis: 0, tolak: 0, batas: 0 };
  for (let g = DARI; g < SAMPAI; g++) {
    const r = acak(300 + g), n = 2 + g % 3, ket = "cangkulan " + g; let s = CG.bagi(g + 1, n);
    let q = await nilai("select mk__cg_buka($1, $2, $3)", s.tangan.flat().concat(s.tumpuk, s.meja[0].c), n, s.giliran);
    for (let i = 0; i < 2000; i++) {
      assert.deepEqual(ambil(q, K_CG), ambil(s, K_CG), ket + " langkah " + i); assert.equal(!!q.batas, !!s.batas);
      if (s.tamat) break;
      const p = s.giliran, l = CG.semuaLangkah(s, p); hit.langkah++;
      const otak = CG.pikir(CG.pandangan(s, p), "sedang"); assert.equal(await nilai("select mk__cg_pikir($1, $2)", q, p), otak, ket + ": komputer");
      const c = Math.floor(r() * 52), a = Math.floor(r() * n), h = CG.sah(s, a, c); assert.equal(await nilai("select mk__cg_sah($1, $2, $3)", q, a, c), h.ok ? null : h.alasan, ket + ": alasan"); if (!h.ok) hit.tolak++;
      assert.equal(await nilai("select mk__cg_sah($1, $2, null)", q, p), l.length ? "punya" : null);
      const k = l.length ? (r() < .5 ? otak : l[Math.floor(r() * l.length)]) : null; q = await nilai("select mk__cg_jalan($1, $2, $3)", q, p, k); const e = q.e; delete q.e;
      let j = k === null ? CG.cangkul(s, p) : CG.main(s, p, k), keluar = k; if (k === null) { hit.cangkul++; assert.equal(e.a ?? 0, j.ambil.length); if (j.dapat >= 0) { keluar = j.dapat; j = CG.main(j.s, p, j.dapat); } else hit.gagalGali++; }
      s = j.s; assert.equal(e.p, p); assert.equal(e.c ?? null, keluar); assert.equal(!!e.h, !!j.habis); assert.equal(e.w ?? -1, j.pemenang); assert.deepEqual(e.g ?? [], j.pungut);
      if (j.habis) hit.habis++; if (j.pungut.length) hit.pungut++;
    }
    if (s.batas) hit.batas++; assert.ok(s.tamat, ket + " tamat");
  }
  console.log("cangkulan:", JSON.stringify(hit)); for (const k of ["cangkul", "gagalGali", "pungut", "habis", "tolak"]) assert.ok(hit[k] > 0, "keadaan " + k + " harus pernah terjadi");
});
test("kocokan server: 28 balok dan 52 kartu utuh, tidak pernah sama, pembuka benar", async () => {
  const lihatan = new Set();
  for (let i = 0; i < 30; i++) {
    const n = 2 + i % 3, a = await nilai("select mk__gp_bagi($1, $2)", n, i % 2 === 0), b = await nilai("select mk__cg_bagi($1)", n);
    assert.ok(GP.utuh({ ...a, buang: [] })); assert.ok(a.tangan[a.giliran].includes(a.wajib)); assert.equal(a.batas, i % 2 === 0 ? 0 : n === 2 ? 25 : 50); assert.equal(a.keluar.length, n === 3 ? 1 : 0);
    assert.ok(CG.utuh({ ...b, aturan: CG.CONFIG })); assert.ok(b.tangan.every((t) => t.length === 7)); assert.equal(b.meja[0].p, -1);
    lihatan.add(JSON.stringify(a.tangan)); lihatan.add(JSON.stringify(b.tangan));
  }
  assert.equal(lihatan.size, 60);
});

/* ---------- ruang ---------- */
test("ruang: 2 sampai 4 kursi, kode game lain ditolak dengan petunjuk, teman menggantikan komputer, hanya tuan rumah yang mengatur", async () => {
  for (const n of [1, 5, null]) await assert.rejects(rpc(M[0], "mk_ruang_buat", "gaple", n, false), /2 sampai 4/); await assert.rejects(rpc(M[0], "mk_ruang_buat", "catur", 2, false), /belum bisa/);
  const v = await rpc(M[0], "mk_ruang_buat", "gaple", 3, true); assert.match(v.ruang.kode, /^[A-HJ-NP-Z2-9]{5}$/); assert.equal(v.ruang.satu, true);
  await assert.rejects(rpc(M[1], "mk_ruang_masuk", "cangkulan", v.ruang.kode), /game Gaple/); await assert.rejects(rpc(M[1], "mk_ruang_masuk", "gaple", "ZZZZZ"), /tidak ditemukan/);
  await rpc(M[0], "mk_ruang_komputer", v.ruang.id, true); await rpc(M[0], "mk_ruang_komputer", v.ruang.id, true); await assert.rejects(rpc(M[0], "mk_ruang_komputer", v.ruang.id, true), /penuh/);
  assert.equal((await rpc(M[1], "mk_ruang_masuk", "gaple", " " + v.ruang.kode.toLowerCase())).kursi.filter((k) => k.komputer).length, 1);
  for (const f of [["mk_ruang_mulai", v.ruang.id], ["mk_ruang_komputer", v.ruang.id, false]]) await assert.rejects(rpc(M[1], ...f), /tuan rumah/);
  await rpc(M[2], "mk_ruang_masuk", "gaple", v.ruang.kode); await assert.rejects(rpc(M[3], "mk_ruang_masuk", "gaple", v.ruang.kode), /penuh/);
  assert.equal((await rpc(M[0], "mk_ruang_mulai", v.ruang.id)).ruang.status, "main"); await assert.rejects(rpc(M[3], "mk_ruang_masuk", "gaple", v.ruang.kode), /sudah mulai/);
  await assert.rejects(rpc(M[1], "mk_ruang_buat", "cangkulan", 2, false), /masih main Gaple/); assert.equal((await rpc(M[1], "mk_me", "gaple")).ruang.kode, v.ruang.kode); assert.equal((await rpc(M[1], "mk_me", "cangkulan")).ruang, null);
  const u = await rpc(M[4], "mk_ruang_buat", "cangkulan", 2, true); assert.equal(u.ruang.satu, false);
});
test("main: bukan giliran, bukan milik, nomor lama, orang luar ditolak tanpa mengubah meja", async () => {
  const r = await ruang("gaple", 2, 2, true), h = await meja(r.id), p = h.s.giliran, lawan = h.s.tangan[1 - p][0];
  assert.equal((await rpc(M[1 - p], "mk_main", r.id, h.no, lawan, 1)).alasan, "giliran"); assert.equal((await rpc(M[p], "mk_main", r.id, h.no, lawan, 1)).alasan, "tangan"); assert.equal((await rpc(M[p], "mk_main", r.id, h.no, null, 1)).alasan, "punya");
  assert.equal((await rpc(M[p], "mk_main", r.id, h.no, h.s.wajib, 7)).alasan, "ujung"); assert.equal((await rpc(M[p], "mk_main", r.id, h.no, 999, 1)).alasan, "tangan"); assert.equal((await rpc(M[p], "mk_main", r.id, h.no, -1, null)).alasan, "tangan");
  assert.equal((await rpc(M[p], "mk_main", r.id, h.no - 1, h.s.wajib, 1)).basi, true); assert.deepEqual((await rpc(M[4], "mk_main", r.id, h.no, h.s.wajib, 1)), { ruang: { status: "batal" } });
  assert.deepEqual((await meja(r.id)).s, h.s); const v = await rpc(M[p], "mk_main", r.id, h.no, h.s.wajib, 1); assert.equal(v.alasan, undefined); assert.equal(v.meja.rantai.length, 1); assert.equal(v.meja.no, h.no + 1);
  assert.equal((await rpc(M[p], "mk_main", r.id, h.no, h.s.wajib, 1)).basi, true, "ketukan ganda");
});
test("waktu: 30 detik bila punya pilihan, 5 detik bila harus nyangkul atau lewat; diam dua kali = komputer, sampai kembali", async () => {
  const r = await ruang("cangkulan", 2, 2), s = CG.bagi(5, 2), dasar = { ...ambil(s, K_CG), meja: [], gambar: -1, antre: [0, 1], awal: 0, giliran: 0, lewat: [] };
  await susun(r.id, { ...dasar, tangan: [[1, 2, 20], [3, 4, 30]], tumpuk: [40, 41, 42], buang: [] });
  await lewatWaktu(r.id); let v = await lihat(M[1], r.id); assert.deepEqual(v.meja.meja, [{ p: 0, c: 1 }]); assert.ok(v.meja.sisa_ms > 28000 && v.meja.sisa_ms <= 30000);
  assert.deepEqual((await isi("select diam from mk_seats order by seat")).map((x) => x.diam), [1, 0]); assert.deepEqual(await rpc(M[1], "mk_keadaan", r.id, v.ruang.versi), { sama: true });
  v = await main(M[1], r.id, 4); assert.equal(v.meja.catatan.at(-1).w, 1); assert.equal(v.meja.giliran, 1);
  v = await main(M[1], r.id, 30); assert.equal(v.meja.giliran, 0); assert.ok(v.meja.sisa_ms > 3000 && v.meja.sisa_ms <= 7000, "tidak punya wajik daun: waktunya pendek, " + v.meja.sisa_ms);
  await lewatWaktu(r.id); v = await lihat(M[1], r.id); assert.deepEqual((await isi("select diam from mk_seats order by seat")).map((x) => x.diam), [1, 0], "terpaksa nyangkul tidak dihitung diam"); assert.ok(v.meja.catatan.at(-1).a > 0); assert.equal(v.meja.sisa, 0);
  await susun(r.id, { ...dasar, tangan: [[1, 2, 20], [3, 4, 30]], tumpuk: [40], buang: [] }); await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.equal(v.kursi[0].otomatis, true);
  v = await rpc(M[0], "mk_hadir", r.id); assert.equal(v.kursi[0].otomatis, false);
});
test("Gaple: ronde berikut dibagi server sendiri sesudah titik dibaca, pembukanya pemenang; permainan tamat berhenti", async () => {
  const r = await ruang("gaple", 2, 2), h = await meja(r.id), T = (a, b) => GP.balok(a, b);
  await susun(r.id, { ...h.s, tangan: [[T(1, 2)], [T(3, 4)]], rantai: [{ c: 0, a: 0, b: 0, p: 1 }, { c: T(0, 1), a: 0, b: 1, p: 1 }], pertama: 0, ujung: [0, 1], wajib: -1, giliran: 0, keluar: [] });
  let v = await main(M[0], r.id, T(1, 2)); assert.equal(v.meja.hasil.jenis, "habis"); assert.deepEqual(v.meja.skor, [0, 7]); assert.deepEqual(v.meja.terbuka, [[], [T(3, 4)]]); assert.equal(v.ruang.status, "main"); assert.ok(v.meja.sisa_ms > 9000);
  assert.equal((await rpc(M[1], "mk_main", r.id, v.meja.no, T(3, 4), 1)).alasan, "giliran");
  await lewatWaktu(r.id); v = await lihat(M[1], r.id); assert.equal(v.meja.ronde, 2); assert.equal(v.meja.giliran, 0); assert.equal(v.meja.wajib, -1); assert.equal(v.meja.terbuka, null); assert.equal(v.tangan.length, 14); assert.equal(v.meja.catatan.at(-1).r, 2);
  assert.deepEqual((await isi("select diam from mk_seats order by seat")).map((x) => x.diam), [0, 0]);
  const t = await meja(r.id); await susun(r.id, { ...t.s, skor: [0, 20], tangan: [[T(1, 2)], [T(3, 4)]], rantai: [{ c: 0, a: 0, b: 0, p: 1 }], ujung: [1, 1] });
  v = await main(M[0], r.id, T(1, 2)); assert.equal(v.meja.tamat, true); assert.deepEqual(v.meja.juara, [0]); assert.equal(v.ruang.status, "selesai"); assert.equal(v.meja.sisa_ms, null);
  await assert.rejects(rpc(M[1], "mk_lagi", r.id), /tuan rumah/); const w = await rpc(M[0], "mk_lagi", r.id); assert.equal(w.meja.ke, v.meja.ke + 1); assert.ok(w.meja.no > v.meja.no); assert.deepEqual(w.meja.skor, [0, 0]);
  assert.equal((await rpc(M[0], "mk_lagi", r.id)).meja.ke, w.meja.ke, "ketukan ganda tidak mengocok dua kali");
});
test("Cangkulan: semua orang sudah habis = sisa komputer langsung diselesaikan", async () => {
  const r = await ruang("cangkulan", 4, 1), h = await meja(r.id), semua = [...Array(52).keys()].filter((c) => c !== 5);
  await susun(r.id, { ...h.s, tangan: [[5], semua.slice(0, 9), semua.slice(9, 18), semua.slice(18, 27)], tumpuk: semua.slice(27), buang: [], meja: [], gambar: -1, awal: 0, antre: [0, 1, 2, 3], giliran: 0, lewat: [], selesai: [] });
  let v = await main(M[0], r.id, 5); assert.equal(v.ruang.status, "main"); assert.deepEqual(v.meja.selesai, [0]);
  await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.equal(v.ruang.status, "selesai"); assert.equal(v.meja.selesai.length, 4); assert.equal(v.meja.selesai[0], 0);
});
test("keluar di tengah = kursinya komputer; tuan rumah pindah; orang terakhir pergi = ruang hilang", async () => {
  const r = await ruang("gaple", 3, 2); await rpc(M[0], "mk_ruang_keluar", r.id); const v = await lihat(M[1], r.id); assert.equal(v.ruang.tuan, true); assert.equal(v.kursi.filter((k) => k.komputer).length, 2);
  assert.equal((await lihat(M[0], r.id)).ruang.status, "batal"); await rpc(M[1], "mk_ruang_keluar", r.id); assert.equal(await nilai("select count(*)::int from mk_rooms"), 0);
});

/* ---------- rahasia dan hak akses ---------- */
const KUNCI = { umum: ["catatan", "giliran", "ke", "no", "sisa_ms", "tamat"], gaple: ["batas", "hasil", "juara", "keluar", "kosong", "pembuka", "pertama", "rantai", "ronde", "skor", "terbuka", "ujung", "wajib"], cangkulan: ["antre", "awal", "batas", "buang", "gambar", "lewat", "meja", "putaran", "selesai", "sisa"] };
for (const game of ["gaple", "cangkulan"]) test(game + ": tangan lawan, tumpukan, dan balok yang disisihkan tidak pernah ada di jawaban mana pun", async () => {
  for (const n of [3, 4]) {
    const r = await ruang(game, n, n); let periksa = 0, selesai = false;
    const cek = async (v, i) => {
      const h = await meja(r.id), s = h.s; periksa++;
      assert.deepEqual(Object.keys(v).filter((x) => !["alasan", "basi"].includes(x)).sort(), ["aku", "kursi", "meja", "ruang", "tangan"]); assert.deepEqual(Object.keys(v.meja).sort(), KUNCI.umum.concat(KUNCI[game]).sort());
      v.kursi.forEach((x) => assert.deepEqual(Object.keys(x).sort(), ["aku", "jumlah", "komputer", "kursi", "nama", "otomatis", "reaksi", "tuan"])); assert.deepEqual(v.tangan, s.tangan[i]);
      assert.equal(v.meja.terbuka == null, game === "cangkulan" || !s.hasil);
      const terbuka = game === "gaple" ? s.rantai.map((x) => x.c) : s.buang.concat(s.meja.map((x) => x.c)), dipungut = new Set(v.meja.catatan.flatMap((e) => (e.g || []).map((x) => x.c)));
      if (game === "gaple") assert.equal(v.meja.keluar, s.keluar.length); else assert.equal(v.meja.sisa, s.tumpuk.length);
      // kartu yang keluar di catatan harus memang terbuka (atau pernah terbuka lalu dipungut lagi, atau dari ronde sebelumnya)
      if (game === "cangkulan") v.meja.catatan.forEach((e) => { assert.deepEqual(Object.keys(e).filter((k) => !["p", "a", "c", "h", "w", "g", "n"].includes(k)), []); if (e.c != null) assert.ok(terbuka.includes(e.c) || dipungut.has(e.c), "kartu " + e.c); });
      else v.meja.catatan.forEach((e) => assert.deepEqual(Object.keys(e).filter((k) => !["p", "c", "k", "n", "r"].includes(k)), []));
    };
    for (let i = 0; i < 160 && !selesai; i++) {
      for (let j = 0; j < n; j++) await cek(await lihat(M[j], r.id), j);
      const h = await meja(r.id); if (h.s.tamat) { selesai = true; break; } if (h.s.giliran < 0) { await lewatWaktu(r.id); continue; }
      const x = (h.s.giliran + 1) % n; await cek(await rpc(M[x], "mk_main", r.id, h.no, h.s.tangan[(x + 1) % n][0] ?? null, 1), x);
      const k = await nilai("select mk__pikir($1, $2, $3)", game, h.s, h.s.giliran); await cek(await rpc(M[h.s.giliran], "mk_main", r.id, h.no, Number.isInteger(k?.[0]) ? k[0] : null, k?.[1] ?? 1), h.s.giliran);
    }
    console.log(game, n, "orang, jawaban diperiksa:", periksa); await db.exec("delete from mk_rooms");
  }
});
test("hak akses: tamu ditolak semua, tabel tertutup, fungsi dalam tertutup, akun dihentikan ditolak", async () => {
  const PUBLIK = ["mk_hadir", "mk_keadaan", "mk_lagi", "mk_main", "mk_me", "mk_reaksi", "mk_ruang_buat", "mk_ruang_keluar", "mk_ruang_komputer", "mk_ruang_masuk", "mk_ruang_mulai"], r = await ruang("gaple", 2, 1);
  await assert.rejects(sebagai("anon", null, "mk_me", "gaple"), /permission denied/); await assert.rejects(sebagai("anon", null, "mk_keadaan", r.id, 0), /permission denied/); await assert.rejects(rpc(M[0], "mk__view", r.id, M[0]), /permission denied/);
  await assert.rejects(rpc("00000000-0000-4000-8000-000000000001", "mk_me", "gaple"), /Masuk sebagai member/);
  const f = await isi("select p.proname n, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') t, p.prosecdef d, p.proconfig::text c from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mk\\_%'");
  assert.deepEqual(f.filter((x) => x.a).map((x) => x.n).sort(), PUBLIK); assert.ok(!f.some((x) => x.t)); assert.ok(f.every((x) => /search_path=public/.test(x.c))); assert.deepEqual(f.filter((x) => x.d).map((x) => x.n).sort(), PUBLIK);
  for (const t of ["mk_rooms", "mk_seats", "mk_hands"]) for (const p of ["anon", "authenticated"]) for (const h of ["select", "insert", "update", "delete"]) assert.equal(await nilai("select has_table_privilege($1, $2, $3)", p, "public." + t, h), false);
  assert.equal(await nilai("select count(*)::int from pg_class where relname in ('mk_rooms','mk_seats','mk_hands') and relrowsecurity"), 3);
  await db.query("insert into mj_blocks(member_id, reason) values ($1, 'uji')", [M[4]]); await assert.rejects(rpc(M[4], "mk_me", "gaple"), /dihentikan/); await db.exec("delete from mj_blocks");
});
test("reaksi: hanya 4 pilihan, jeda 3 detik, tidak membuat ketukan jadi basi", async () => {
  const r = await ruang("cangkulan", 2, 2), v = await lihat(M[0], r.id);
  assert.equal(await rpc(M[1], "mk_reaksi", r.id, 2), true); assert.equal(await rpc(M[1], "mk_reaksi", r.id, 1), false); for (const x of [-1, 4, null]) assert.equal(await rpc(M[0], "mk_reaksi", r.id, x), false); assert.equal(await rpc(M[4], "mk_reaksi", r.id, 1), false);
  const w = await rpc(M[0], "mk_keadaan", r.id, v.ruang.versi); assert.equal(w.kursi[1].reaksi.nomor, 2); assert.equal(w.meja.no, v.meja.no);
});
test(`komputer sampai tamat ${KOMPUTER} permainan lewat fungsi publik`, async () => {
  const lama = [];
  for (let g = 0; g < KOMPUTER; g++) {
    const game = g % 2 ? "gaple" : "cangkulan", r = await ruang(game, 2 + g % 3, 1);
    for (let i = 0; ; i++) {
      assert.ok(i < 1500, "permainan berhenti maju"); await db.query("update mk_seats set diam = 2 where room_id = $1 and member_id is not null", [r.id]); await lewatWaktu(r.id); const t = performance.now(), v = await lihat(M[0], r.id); lama.push(performance.now() - t);
      if (v.ruang.status === "selesai") break;
    }
    const s = (await meja(r.id)).s; assert.ok(game === "gaple" ? GP.utuh({ ...s, buang: [] }) : CG.utuh({ ...s, aturan: CG.CONFIG })); await rpc(M[0], "mk_ruang_keluar", r.id);
  }
  lama.sort((a, b) => a - b); console.log("komputer:", JSON.stringify({ langkah: lama.length, ms_tengah: +lama[lama.length >> 1].toFixed(1), ms_p95: +lama[Math.floor(lama.length * .95)].toFixed(1), ms_maks: +lama.at(-1).toFixed(1) }));
});
test("pasang ulang aman, batal bersih, pasang lagi", async () => {
  const r = await ruang("gaple", 2, 1); await db.exec(baca(SQL)); assert.equal((await lihat(M[0], r.id)).ruang.status, "main");
  for (let i = 0; i < 2; i++) await db.exec(baca(BATAL));
  assert.equal(await nilai("select (select count(*) from pg_proc where proname like 'mk\\_%')::int + (select count(*) from pg_class where relname like 'mk\\_%')::int"), 0);
  await db.exec(baca(SQL)); assert.equal((await rpc(M[0], "mk_me", "gaple")).ruang, null);
});
