// Uji main online Warna Kedai (kolam/warna-kedai/online.sql + batal-online.sql) di PGlite, tanpa database asli.
// node --test _uji/test_warna_kedai_online.mjs     SILANG=600 KOMPUTER=400 menambah jumlah permainan acak.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const W = createRequire(import.meta.url)("../kolam/warna-kedai/inti.js");
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SILANG = +(process.env.SILANG || 40), KOMPUTER = +(process.env.KOMPUTER || 30);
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
const lihat = (m, rid) => rpc(m, "wk_keadaan", rid, 0);
const meja = (rid) => isi("select * from wk_hands where room_id = $1", rid).then((r) => r[0]);
const kartuDi = (h, p) => h.letak.map((x, c) => (x === p ? c : -1)).filter((c) => c >= 0);
const lewatWaktu = (rid) => db.query("update wk_hands set batas = now() - interval '1 second', tenggang = now() - interval '1 second' where room_id = $1", [rid]);
const ruang = async (n, orang, mulai = true) => {
  const v = await rpc(M[0], "wk_ruang_buat", n), id = v.ruang.id;
  for (let i = 1; i < orang; i++) await rpc(M[i], "wk_ruang_masuk", v.ruang.kode);
  if (!mulai) return v.ruang;
  for (let i = orang; i < n; i++) await rpc(M[0], "wk_ruang_komputer", id, true);
  await rpc(M[0], "wk_ruang_mulai", id);
  return v.ruang;
};
// Kartu: "m7" = teh merah 7 (set 0), "m7'" = set 1, "me" es, "mt" traktir, "mk" tukar (kocok meja), "R" racikan. m merah, h matcha, k jahe, b telang.
const K = (t) => t.trim().split(/\s+/).filter(Boolean).map((x) => { const r = "mhkb".indexOf(x[0]), set = x.endsWith("'") ? 1 : 0; if (x[0] === "R") return 120 + set; const j = "tek".indexOf(x[1]); return j >= 0 ? 72 + r * 12 + j * 4 + set : r * 18 + (x[1] - 1) * 2 + set; });
const DEK = W.dek();
// Susun meja: tangan tiap kursi, kartu teratas, dan isi atas tumpukan (yang terakhir diambil lebih dulu). Sisanya masuk tumpukan.
const susun = async (rid, t, o = {}) => {
  const atas = K(o.atas || "m1")[0], letak = Array(128).fill(-1), pasti = K(o.tumpukan || ""); DEK.forEach((c) => { letak[c] = 4; }); letak[atas] = 5;
  t.forEach((kk, p) => K(kk).forEach((c) => { assert.equal(letak[c], 4, "kartu dobel di susunan"); letak[c] = p; }));
  let tum = DEK.filter((c) => letak[c] === 4 && !pasti.includes(c)).concat(pasti);
  if (o.buang) { tum.slice(0, -o.buang).forEach((c) => { letak[c] = 5; }); tum = tum.slice(-o.buang); }
  await db.query(`update wk_hands set letak = $2, tumpukan = $3, atas = $4, rasa = $5, giliran = $6, tumpah = $7, diambil = null, siap = false, lupa = null, tegur = null, jendela = null, tenggang = null, tamat = false, pemenang = null,
    no = no + 1, putar = putar + 1, catatan = '[]', batas = now() + interval '30 seconds' where room_id = $1`, [rid, letak, tum, atas, W.rasa(atas), o.giliran ?? 0, o.tumpah ?? 0]);
  await db.query("update wk_rooms set versi = versi + 1, status = 'main' where id = $1", [rid]);
};
const jalan = async (m, rid, jenis, kk = null, o = {}) => rpc(m, "wk_main", rid, (await lihat(m, rid)).meja.putar, jenis, kk && K(kk), o.sasaran ?? null, o.beri ? K(o.beri)[0] : null, o.rasa ?? null);
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const urutkan = (a) => a.slice().sort((x, y) => x - y);
const utuh = (h) => { DEK.forEach((c) => assert.ok(h.letak[c] >= 0 && h.letak[c] <= 5)); h.letak.forEach((x, c) => { if (!DEK.includes(c)) assert.equal(x, -1); }); assert.deepEqual(urutkan(h.tumpukan), kartuDi(h, 4)); assert.equal(h.letak[h.atas], 5); };

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql", "kolam/jendral/online.sql", "kolam/warna-kedai/online.sql"]) await db.exec(baca(f));
  M = [];
  for (const [i, n] of ["Rara", "Bimo", "Sari", "Tono", "Wati"].entries()) M.push(await member("62812000002" + i, n));
});
beforeEach(() => db.exec("delete from wk_rooms"));

/* ---------- aturan: SQL harus sama dengan inti.js ---------- */
function samakan(s, h, ket) {
  assert.deepEqual(s.tangan.map(urutkan), s.tangan.map((_, p) => kartuDi(h, p)), ket + ": tangan");
  assert.deepEqual(h.tumpukan, s.tumpukan, ket + ": tumpukan"); utuh(h);
  assert.deepEqual([h.atas, h.rasa, h.giliran, h.tumpah, h.diambil ?? -1, h.siap, h.lupa ?? -1, h.tamat, h.pemenang ?? -1, h.langkah, h.kocok],
    [s.buang.at(-1), s.rasa, s.giliran, s.tumpah, s.diambil, s.siap, s.lupa, s.tamat, s.pemenang, s.langkah.length, s.kocok], ket + ": keadaan");
}
const kunci = (a) => [a.kk.slice(0, -1).sort((x, y) => x - y).join(), a.kk.at(-1), a.o?.sasaran ?? "", a.o?.beri ?? "", a.o?.rasa ?? ""].join("|");
test(`uji silang ${SILANG} permainan acak: sah, alasan tolak, kartu aksi, es menumpuk, ganda, bel, kocok ulang, nilai langkah komputer, urutan akhir`, async () => {
  await db.exec("create temp table uji(h wk_hands); create table uji_urut(a integer[]); insert into uji_urut values ('{}')");
  const asli = await nilai("select pg_get_functiondef('wk__acak(integer[])'::regprocedure)");
  // Hanya di uji ini: kocokan ulang memakai urutan yang sama dengan inti.js, supaya langkah berikutnya bisa dibandingkan.
  await db.exec("create or replace function wk__acak(a integer[]) returns integer[] language sql volatile set search_path = public as $$ select a from uji_urut $$");
  const hit = { langkah: 0, tolak: 0, es: 0, ganda: 0, traktir: 0, tukar: 0, racikan: 0, siap: 0, aman: 0, tegur: 0, kocok: 0, nilai: 0, batas: 0 }, alasan = {};
  try {
    for (let g = 0; g < SILANG; g++) {
      const r = acak(7000 + g), n = 2 + (g % 3), ket = "permainan " + g; let s = W.bagi(g + 1, n);
      if (g % 4 === 0) { s.buang = s.tumpukan.splice(0, s.tumpukan.length - 6).concat(s.buang); }       // tumpukan tipis: sering dikocok ulang
      if (g % 5 === 0) { s.tangan.forEach((t, p) => { s.tumpukan.unshift(...t.splice(4)); }); }           // tangan pendek: bel lebih sering
      if (g % 37 === 0) s.langkah = Array(1480).fill(["a"]);                                            // batas langkah
      const letak = Array(128).fill(-1); s.tangan.forEach((t, p) => t.forEach((c) => { letak[c] = p; })); s.tumpukan.forEach((c) => { letak[c] = 4; }); s.buang.forEach((c) => { letak[c] = 5; });
      await db.exec("delete from uji"); await db.query("insert into uji select wk__mulai($1, $2, $3, $4, $5)", [letak, s.tumpukan, s.buang.at(-1), n, s.giliran]);
      await db.query("update uji set h.langkah = $1", [s.langkah.length]);
      let h = await nilai("select to_jsonb(h) from uji"); samakan(s, h, ket);
      for (let i = 0; !s.tamat && i < 900; i++) {
        const p = s.giliran, L = W.semuaLangkah(s, p);
        for (let u = 0; u < 2; u++) { // susunan ngawur ditolak dengan alasan yang sama
          const pel = r() < .85 ? p : Math.floor(r() * n), t = s.tangan[r() < .85 ? pel : (pel + 1) % n], kk = r() < .6 ? [t[Math.floor(r() * t.length)]] : t.filter(() => r() < .25).slice(0, 4);
          if (r() < .1 && kk.length) kk.push(kk[0]);
          const o = { sasaran: r() < .5 ? Math.floor(r() * 5) - 1 : null, beri: r() < .5 ? t[Math.floor(r() * t.length)] : null, rasa: r() < .5 ? Math.floor(r() * 6) - 1 : null };
          const jen = r() < .8 ? "main" : r() < .5 ? "ambil" : "lewat", j = W.jalankan(s, pel, { jenis: jen, kk, o }), a = await nilai("select wk__sah(h, $1, $2, $3::int[], $4, $5, $6) from uji", pel, jen, kk, o.sasaran, o.beri, o.rasa);
          assert.equal(a, j.ok ? null : j.alasan, ket + ": alasan " + JSON.stringify([pel, jen, kk, o])); if (a) alasan[a] = (alasan[a] || 0) + 1; hit.tolak++;
        }
        if (i % 3 === 0) { // nilai tiap langkah + pilihan komputer
          const c = await isi("select c.* from uji, wk__calon(h, $1) c", p), peta = new Map(c.map((x) => [kunci({ kk: x.kk, o: x }), x.skor]));
          assert.deepEqual([...peta.keys()].sort(), L.map(kunci).sort(), ket + ": langkah sah");
          for (let u = 0; u < 3 && L.length; u++) {
            const derau = L.map(() => r()), q = derau.concat(.9); let k = 0; const j = W.pikir(W.pandangan(s, p), "sedang", () => q[k++]);
            let baik = s.tumpah ? -99 : -1.2, pilih = null; L.forEach((a, x) => { const nl = peta.get(kunci(a)) + derau[x] * 2.4; if (nl > baik + 1e-9) { baik = nl; pilih = a; } });
            assert.equal(j.jenis === "main" ? kunci(j) : j.jenis, pilih ? kunci(pilih) : s.diambil >= 0 ? "lewat" : "ambil", ket + ": pilihan komputer"); hit.nilai++;
          }
        }
        for (let q = 0; q < n; q++) { // bel: siapa boleh apa, lalu kadang benar-benar dipencet
          const j = W.bel(s, q); assert.equal(await nilai("select wk__jenis_bel(h, $1) from uji", q), j.ok ? j.jenis : null, ket + ": bel");
          if (j.ok && r() < .3) {
            const lamaK = s.kocok; if (j.s.kocok > lamaK) await db.query("update uji_urut set a = $1", [j.s.tumpukan.concat(j.kartu.slice(s.tumpukan.length).reverse())]);
            s = j.s; hit[j.jenis]++; hit.kocok += s.kocok - lamaK; h = await nilai("update uji set h = wk__bel(h, $1) returning to_jsonb(h)", q); samakan(s, h, ket + ": bel " + j.jenis);
          }
        }
        const a = W.semuaLangkah(s, p), x = r(), lk = a.length && x < .85 ? a[Math.floor(r() * a.length)] : { jenis: s.diambil >= 0 ? "lewat" : "ambil" }, j = W.jalankan(s, p, lk), o = lk.o || {}; assert.ok(j.ok);
        if (j.kocok) { await db.query("update uji_urut set a = $1", [j.s.tumpukan.concat(j.kartu.slice(s.tumpukan.length).reverse())]); hit.kocok++; }
        if (lk.jenis === "main") { const jn = W.jenis(lk.kk[0]); if (jn in hit) hit[jn]++; if (lk.kk.length > 1) hit.ganda++; }
        s = j.s; hit.langkah++;
        h = await nilai("update uji set h = wk__jalan(h, $1, $2, $3::int[], $4, $5, $6) returning to_jsonb(h)", p, lk.jenis, lk.kk ?? null, o.sasaran ?? null, o.beri ?? null, o.rasa ?? null); samakan(s, h, ket + ": " + JSON.stringify(lk));
        if (s.tamat && s.tangan[s.pemenang].length) hit.batas++;
      }
      if (s.tamat) assert.deepEqual(await nilai("select wk__akhir(h) from uji"), W.urutan(s).map((x) => ({ kursi: x.p, nilai: x.nilai, sisa: x.sisa })), ket + ": urutan akhir");
    }
  } finally { await db.exec(asli + "; drop table uji, uji_urut"); }
  console.log("uji silang:", JSON.stringify(hit), JSON.stringify(alasan));
  for (const x in hit) assert.ok(hit[x] > 0, x + " ikut teruji"); for (const x of ["giliran", "kosong", "milik", "ganda", "diambil", "beda", "es", "tukar-akhir", "traktir-akhir", "sasaran", "beri", "rasa", "sudah", "lewat"]) assert.ok(alasan[x], "alasan " + x + " ikut teruji");
});

test("kocokan server: dek utuh, 12 kartu per orang, pembuka kartu angka, tidak berulang; kocok ulang memakai kartu yang sama", async () => {
  const beda = new Set(), buka = [0, 0, 0, 0], atasTumpukan = new Map();
  for (let i = 0; i < 240; i++) {
    const n = 2 + (i % 3), h = await nilai("select to_jsonb(wk__bagi($1::int))", n); utuh(h); beda.add(h.letak.join() + h.tumpukan.join()); if (n === 4) buka[h.giliran]++;
    for (let p = 0; p < n; p++) assert.equal(kartuDi(h, p).length, W.CONFIG.kartuAwal);
    assert.equal(W.jenis(h.atas), "angka"); assert.equal(h.rasa, W.rasa(h.atas)); assert.equal(h.tumpukan.length, DEK.length - n * W.CONFIG.kartuAwal - 1); atasTumpukan.set(h.tumpukan.at(-1), 1);
  }
  assert.equal(beda.size, 240); assert.ok(buka.every((x) => x > 5), "pembuka diacak " + buka); assert.ok(atasTumpukan.size > 60);
  const a = await nilai("select to_jsonb(wk__acak($1))", DEK), b = await nilai("select to_jsonb(wk__acak($1))", DEK); assert.deepEqual(urutkan(a), DEK); assert.notDeepEqual(a, b);
});

/* ---------- ruang ---------- */
test("buat 2 sampai 4 kursi, masuk, orang ke-5 ditolak, masuk ulang tidak menggandakan kursi", async () => {
  for (const x of [1, 5, null]) await assert.rejects(rpc(M[0], "wk_ruang_buat", x), /2 sampai 4/);
  const r = await ruang(4, 4, false); assert.match(r.kode, /^[A-HJ-NP-Z2-9]{5}$/);
  assert.equal((await rpc(M[1], "wk_ruang_masuk", " " + r.kode.toLowerCase() + " ")).kursi.length, 4);
  await assert.rejects(rpc(M[4], "wk_ruang_masuk", r.kode), /penuh/);
  for (const x of ["ZZZZZ", null, "'; drop table wk_rooms; --"]) await assert.rejects(rpc(M[4], "wk_ruang_masuk", x), /tidak ditemukan/);
  await assert.rejects(rpc(M[1], "wk_ruang_mulai", r.id), /tuan rumah/); await rpc(M[0], "wk_ruang_mulai", r.id);
  await assert.rejects(rpc(M[0], "wk_ruang_mulai", r.id), /sudah mulai/); await assert.rejects(rpc(M[4], "wk_ruang_masuk", r.kode), /sudah mulai/);
  assert.equal((await rpc(M[2], "wk_me")).ruang.kode, r.kode); assert.equal((await rpc(M[4], "wk_me")).ruang, null);
});
test("komputer: diatur tuan rumah saja, teman menggantikan komputer, kursi kurang belum bisa mulai", async () => {
  const r = await ruang(3, 1, false); await assert.rejects(rpc(M[0], "wk_ruang_mulai", r.id), /Kursi/);
  await rpc(M[0], "wk_ruang_komputer", r.id, true); let v = await rpc(M[0], "wk_ruang_komputer", r.id, true); assert.deepEqual(v.kursi.map((x) => x.komputer), [false, true, true]);
  await assert.rejects(rpc(M[0], "wk_ruang_komputer", r.id, true), /penuh/); v = await rpc(M[1], "wk_ruang_masuk", r.kode); assert.equal(v.kursi.filter((x) => x.komputer).length, 1);
  await assert.rejects(rpc(M[1], "wk_ruang_komputer", r.id, false), /tuan rumah/); await assert.rejects(rpc(M[4], "wk_ruang_komputer", r.id, false), /tuan rumah/); await assert.rejects(rpc(M[0], "wk_ruang_komputer", r.id, null), /Pilih/);
  assert.equal((await rpc(M[0], "wk_ruang_komputer", r.id, false)).kursi.length, 2);
});
test("pindah ruang: dari lobi otomatis, dari permainan yang jalan ditolak", async () => {
  const a = await ruang(3, 2, false), b = await rpc(M[1], "wk_ruang_buat", 2); assert.equal((await lihat(M[0], a.id)).kursi.length, 1);
  await rpc(M[1], "wk_ruang_komputer", b.ruang.id, true); await rpc(M[1], "wk_ruang_mulai", b.ruang.id);
  await assert.rejects(rpc(M[1], "wk_ruang_buat", 3), /masih main/); await assert.rejects(rpc(M[1], "wk_ruang_masuk", a.kode), /masih main/);
});
test("keluar: peran tuan rumah pindah, di tengah main kursinya jadi komputer, orang terakhir pergi ruang hilang, akun dihapus tidak merusak", async () => {
  let r = await ruang(3, 3, false); await rpc(M[0], "wk_ruang_keluar", r.id); assert.equal((await lihat(M[1], r.id)).ruang.tuan, true); assert.equal((await lihat(M[0], r.id)).ruang.status, "batal");
  await db.exec("delete from wk_rooms"); r = await ruang(4, 2); await rpc(M[0], "wk_ruang_keluar", r.id);
  const v = await lihat(M[1], r.id); assert.equal(v.ruang.status, "main"); assert.equal(v.kursi[0].komputer, true); assert.notEqual(v.kursi[0].nama, "Rara");
  assert.equal((await rpc(M[0], "wk_main", r.id, v.meja.putar, "ambil")).ruang.status, "batal"); assert.equal((await rpc(M[0], "wk_bel", r.id)).ruang.status, "batal");
  await rpc(M[1], "wk_ruang_keluar", r.id); assert.equal(await nilai("select count(*)::int from wk_rooms"), 0);
  const x = await member("628120000099", "Pergi"); r = await ruang(2, 1, false); await rpc(x, "wk_ruang_masuk", r.kode); await rpc(M[0], "wk_ruang_mulai", r.id); await db.query("delete from auth.users where id = $1", [x]);
  assert.equal((await lihat(M[0], r.id)).kursi[1].komputer, true);
});
test("ruang diam 2 jam dibersihkan saat ruang baru dibuat", async () => {
  const a = await ruang(3, 1); await db.query("update wk_rooms set updated_at = now() - interval '3 hours'"); const b = await rpc(M[1], "wk_ruang_buat", 3);
  assert.deepEqual((await isi("select id from wk_rooms")).map((x) => x.id), [b.ruang.id]); assert.notEqual(a.id, b.ruang.id);
});

/* ---------- jalannya permainan ---------- */
const ISI = ["m2 h9 b4 k6", "m5 h3 b8 k7", "m8 h6 b2 k1"];
test("bukan giliran, kartu orang lain, jenis ngawur, nomor basi, ketukan ganda, orang luar: meja tidak berubah", async () => {
  const r = await ruang(3, 3); await susun(r.id, ISI); const g = (await lihat(M[0], r.id)).meja.putar, no = (await meja(r.id)).no;
  const coba = (m, jenis, kk = null, ...o) => rpc(m, "wk_main", r.id, g, jenis, kk, ...o);
  assert.equal((await coba(M[1], "main", K("m5"))).alasan, "giliran"); assert.equal((await coba(M[1], "ambil")).alasan, "giliran"); assert.equal((await coba(M[0], "main", K("m5"))).alasan, "milik");
  assert.equal((await coba(M[0], "main", [])).alasan, "kosong"); assert.equal((await coba(M[0], "main", null)).alasan, "kosong"); assert.equal((await coba(M[0], "main", [999, null, -4])).alasan, "milik"); assert.equal((await coba(M[0], "main", K("h9"))).alasan, "beda");
  assert.equal((await coba(M[0], "lewat")).alasan, "lewat"); await assert.rejects(coba(M[0], "curang"), /Langkah/); await assert.rejects(coba(M[0], null), /Langkah/); await assert.rejects(coba(M[0], "main", Array(200).fill(1)), /Kartunya/);
  assert.equal((await meja(r.id)).no, no); assert.equal((await rpc(M[4], "wk_main", r.id, g, "ambil")).ruang.status, "batal");
  let v = await coba(M[0], "main", K("m2")); assert.equal(v.alasan, undefined); assert.equal(v.meja.atas, K("m2")[0]); assert.equal(v.meja.giliran, 1);
  v = await coba(M[0], "main", K("b4")); assert.equal(v.basi, true); assert.equal((await rpc(M[1], "wk_main", r.id, g, "main", K("m5"))).basi, true, "nomor lama ditolak walau gilirannya benar"); assert.equal((await meja(r.id)).atas, K("m2")[0]);
  assert.deepEqual(await rpc(M[2], "wk_keadaan", r.id, (await lihat(M[2], r.id)).ruang.versi), { sama: true });
});
test("ketukan ganda Ambil tidak mengambil dua kali", async () => {
  const r = await ruang(2, 2); await susun(r.id, ["h9 b4 k6", "m5 h3"], { tumpukan: "b5 m9" }); const g = (await lihat(M[0], r.id)).meja.putar;
  const [a, b] = [await rpc(M[0], "wk_main", r.id, g, "ambil"), await rpc(M[0], "wk_main", r.id, g, "ambil")];
  assert.deepEqual(a.tangan.length, 4); assert.equal(a.meja.diambil, K("m9")[0]); assert.equal(b.basi, true); assert.equal(b.tangan.length, 4); assert.equal((await lihat(M[1], r.id)).meja.diambil, null, "lawan tidak diberi tahu kartunya");
});
test("Traktir dan Racikan butuh pilihan yang sah; sasaran sendiri atau kursi kosong ditolak", async () => {
  const r = await ruang(3, 3); await susun(r.id, ["mt h9 b4 k6 R", ISI[1], ISI[2]]);
  assert.equal((await jalan(M[0], r.id, "main", "mt")).alasan, "sasaran"); for (const s of [0, 3, -1]) assert.equal((await jalan(M[0], r.id, "main", "mt", { sasaran: s, beri: "h9" })).alasan, "sasaran");
  assert.equal((await jalan(M[0], r.id, "main", "mt", { sasaran: 1, beri: "m5" })).alasan, "beri"); assert.equal((await jalan(M[0], r.id, "main", "R", { rasa: 4 })).alasan, "rasa");
  const v = await jalan(M[0], r.id, "main", "mt", { sasaran: 1, beri: "h9" }); assert.equal(v.kursi[0].jumlah, 3); assert.equal(v.kursi[1].jumlah, 5); assert.ok((await lihat(M[1], r.id)).tangan.includes(K("h9")[0]));
});

/* ---------- waktu habis ---------- */
test("diam 30 detik: ambil satu lalu lewat, juga kalau kartunya cocok; dua kali diam = komputer sampai kembali", async () => {
  const r = await ruang(2, 2); await susun(r.id, ["h9 b4 k6", "h3 b8"], { tumpukan: "b5 m9 h8 m7" });
  let v = await lihat(M[1], r.id); assert.ok(v.meja.sisa_ms > 25000 && v.meja.sisa_ms <= 30000);
  await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.equal(v.kursi[0].jumlah, 4, "m7 cocok, tapi disimpan"); assert.equal(v.meja.giliran, 1); assert.equal(v.kursi[0].otomatis, false);
  await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.equal(v.kursi[1].jumlah, 3); assert.equal(v.meja.giliran, 0);
  await lewatWaktu(r.id); v = await lihat(M[1], r.id); assert.equal(v.kursi[0].otomatis, true); assert.equal(v.meja.giliran, 1);
  await susun(r.id, ["h9 b4 k6", "h3 b8"]); v = await rpc(M[0], "wk_hadir", r.id); assert.equal(v.kursi[0].otomatis, false); assert.ok(v.meja.sisa_ms > 25000);
});
test("diam saat ketumpahan es: ambil es, ambil satu, lalu lewat dalam satu langkah server", async () => {
  const r = await ruang(3, 3); await susun(r.id, ["me' h9 b4", "h3 b8", "k1 k2"], { atas: "me", tumpah: 4, tumpukan: "m9 h8 h7 h6 h5" }); await lewatWaktu(r.id);
  const v = await lihat(M[0], r.id); assert.equal(v.kursi[0].jumlah, 8); assert.equal(v.meja.tumpah, 0); assert.equal(v.meja.giliran, 1); assert.equal((await nilai("select diam from wk_seats where seat = 0")), 1);
});
test("diam sesudah mengambil kartu yang cocok: disimpan, giliran lewat; memainkan kartu menghapus hitungan diam", async () => {
  const r = await ruang(2, 2); await susun(r.id, ["h9 b4", "h3 b8 m6"], { tumpukan: "m9" }); let v = await jalan(M[0], r.id, "ambil"); assert.equal(v.meja.giliran, 0); assert.equal(v.meja.diambil, K("m9")[0]);
  await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.equal(v.meja.giliran, 1); assert.equal(v.kursi[0].jumlah, 3); assert.equal(v.meja.catatan.at(-1).j, "l");
  await db.exec("update wk_seats set diam = 1"); await jalan(M[1], r.id, "main", "m6"); assert.deepEqual((await isi("select diam from wk_seats order by seat")).map((x) => x.diam), [1, 0]);
});

/* ---------- bel ---------- */
const lupa = async (n = 3) => { const r = await ruang(n, n); await susun(r.id, ["m2 h9", "m5 h3 b8", "m8 h6 b2"].slice(0, n), { tumpukan: "b5 b6 b7 b9" }); const v = await jalan(M[0], r.id, "main", "m2"); assert.equal(v.meja.lupa, 0); assert.equal(v.meja.jendela, true); return r; };
const habisTenggang = (rid) => db.query("update wk_hands set tenggang = now() - interval '0.1 second', batas = least(batas, case when tegur is not null then now() - interval '0.1 second' end) where room_id = $1", [rid]);
const tutupJendela = (rid) => db.query("update wk_hands set tenggang = now() - interval '1 second', batas = now() - interval '0.1 second' where room_id = $1 and jendela is not null", [rid]);
test("bel sebelum keluar: aman, tidak ada jendela, bel kedua ditolak", async () => {
  const r = await ruang(2, 2); await susun(r.id, ["m2 h9", "m5 h3 b8"]); let v = await rpc(M[0], "wk_bel", r.id); assert.equal(v.meja.siap, true); assert.equal((await lihat(M[1], r.id)).meja.siap, false); assert.equal((await lihat(M[1], r.id)).meja.catatan.at(-1).x, "siap", "bunyinya terdengar semua");
  assert.equal((await rpc(M[0], "wk_bel", r.id)).alasan, "bel"); v = await jalan(M[0], r.id, "main", "m2"); assert.equal(v.meja.lupa, null); assert.equal(v.meja.jendela, false); assert.equal((await rpc(M[1], "wk_bel", r.id)).alasan, "bel");
});
test("masa tenggang: pencetan lawan dicatat dulu, pemilik yang memencet sesudahnya tetap selamat, dan tidak ada yang tahu ada yang mengintai", async () => {
  const r = await lupa(), v0 = await lihat(M[0], r.id), a = await rpc(M[2], "wk_bel", r.id); assert.equal(a.ditahan, true); assert.equal(a.meja.lupa, 0);
  assert.deepEqual(await rpc(M[0], "wk_keadaan", r.id, v0.ruang.versi), { sama: true }); assert.deepEqual(Object.keys((await lihat(M[0], r.id)).meja).sort(), Object.keys(v0.meja).sort());
  { const x = await lihat(M[0], r.id); assert.ok(Math.abs(x.meja.sisa_ms - v0.meja.sisa_ms) < 900, "sisa waktu juga tidak membocorkan ada pencetan yang ditahan"); x.meja.sisa_ms = v0.meja.sisa_ms; assert.deepEqual(x, v0); }
  const v = await rpc(M[0], "wk_bel", r.id); assert.equal(v.meja.lupa, null); assert.equal(v.kursi[0].jumlah, 1); assert.equal(v.meja.catatan.at(-1).x, "aman"); assert.equal((await rpc(M[2], "wk_bel", r.id)).alasan, "bel"); assert.equal((await lihat(M[0], r.id)).kursi[0].jumlah, 1);
});
test("sesudah tenggang: yang lebih dulu memencet yang memergoki; dua ketukan bersamaan hanya menghukum sekali", async () => {
  let r = await lupa(); await rpc(M[2], "wk_bel", r.id); assert.equal((await rpc(M[1], "wk_bel", r.id)).ditahan, true); await habisTenggang(r.id);
  let v = await rpc(M[1], "wk_bel", r.id); const e = v.meja.catatan.at(-1); assert.deepEqual([e.p, e.x, e.s], [2, "tegur", 0]); assert.equal(v.alasan, "bel"); assert.equal(v.kursi[0].jumlah, 2); assert.equal(v.meja.jendela, false);
  await db.exec("delete from wk_rooms"); r = await lupa(); await habisTenggang(r.id); const [a, b] = await Promise.all([rpc(M[1], "wk_bel", r.id), rpc(M[2], "wk_bel", r.id)]);
  assert.deepEqual([a.alasan, b.alasan].filter(Boolean), ["bel"]); assert.equal((await lihat(M[0], r.id)).kursi[0].jumlah, 2); assert.equal((await rpc(M[0], "wk_bel", r.id)).alasan, "bel", "pemilik terlambat: tidak dihukum lagi, tidak batal");
});
test("selama jendela bel giliran berikutnya menunggu; sesudahnya masih bisa dipergoki sampai giliran itu selesai", async () => {
  const r = await lupa(); assert.equal((await jalan(M[1], r.id, "main", "m5")).alasan, "jendela"); assert.equal((await jalan(M[1], r.id, "ambil")).alasan, "jendela");
  await tutupJendela(r.id); let v = await jalan(M[1], r.id, "ambil"); assert.equal(v.alasan, undefined, "jendela ditutup sekalian"); assert.equal(v.meja.lupa, null, "kartu b9 tidak cocok, giliran 1 selesai, yang lupa lolos"); assert.equal((await rpc(M[2], "wk_bel", r.id)).alasan, "bel");
  await db.exec("delete from wk_rooms"); const q = await lupa(); await tutupJendela(q.id); v = await lihat(M[2], q.id); assert.equal(v.meja.jendela, false); assert.equal(v.meja.lupa, 0); assert.equal(v.meja.giliran, 1);
  const g = v.meja.putar, batas = (await meja(q.id)).batas; v = await rpc(M[2], "wk_bel", q.id); assert.equal(v.kursi[0].jumlah, 2); assert.equal(+(await meja(q.id)).batas, +batas, "waktu giliran tidak diperpanjang");
  assert.equal((await rpc(M[1], "wk_main", q.id, g, "main", K("m5"))).basi, undefined, "bel orang lain tidak membuat langkahku basi");
});
test("komputer memergoki sesudah jendela, dan komputer yang lupa langsung bisa dipergoki tanpa tenggang", async () => {
  let kena = 0, lolos = 0;
  for (let i = 0; i < 40; i++) { const r = await ruang(3, 1); await susun(r.id, ["m2 h9", "m5 h3 b8", "m8 h6 b2"]); await jalan(M[0], r.id, "main", "m2"); await tutupJendela(r.id); const v = await lihat(M[0], r.id); if (v.kursi[0].jumlah === 2) { kena++; assert.equal(v.meja.catatan.at(-1).x, "tegur"); } else lolos++; await db.exec("delete from wk_rooms"); }
  assert.ok(kena > 12 && lolos > 3, `dua komputer memergoki ${kena} dari 40, perkiraan 28`);
  const r = await ruang(2, 1); await susun(r.id, ["h9 b4", "m5 h3"], { giliran: 1 }); await db.query("update wk_hands set lupa = 1, giliran = 0, jendela = now() + interval '3 seconds', tenggang = now(), batas = now() + interval '3 seconds'");
  assert.equal((await rpc(M[0], "wk_bel", r.id)).kursi[1].jumlah, 3);
});

/* ---------- rahasia dan hak akses ---------- */
const MEJA = ["atas", "akhir", "catatan", "diambil", "giliran", "jendela", "ke", "lupa", "no", "pemenang", "putar", "rasa", "siap", "sisa_ms", "tamat", "tumpah", "tumpukan"].sort();
test("tangan lawan, tumpukan, kartu Traktir, dan kartu yang diambil tidak pernah ada di jawaban mana pun, termasuk galat dan catatan", async () => {
  let periksa = 0, traktir = 0, tukar = 0, ambil = 0;
  for (const n of [4, 3, 2, 4, 3, 2, 4, 3]) {
    const r = await ruang(n, n); let tamat = false; const tahu = Array.from({ length: n }, () => new Set()); // kartu yang memang pernah dilihat pemain itu di tangannya
    const cek = async (v, i, ket) => {
      const h = await meja(r.id), milik = kartuDi(h, i); milik.forEach((c) => tahu[i].add(c));
      assert.ok(Object.keys(v).every((x) => ["alasan", "aku", "basi", "ditahan", "kursi", "meja", "ruang", "tangan"].includes(x)), ket + Object.keys(v)); assert.deepEqual(Object.keys(v.meja).sort(), MEJA);
      assert.deepEqual(urutkan(v.tangan), milik, ket); assert.equal(v.meja.tumpukan, h.tumpukan.length); assert.equal(v.meja.atas, h.atas); if (h.giliran !== i) { assert.equal(v.meja.diambil, null); assert.equal(v.meja.siap, false); }
      v.kursi.forEach((x) => assert.deepEqual(Object.keys(x).sort(), ["aku", "jumlah", "komputer", "kursi", "nama", "otomatis", "reaksi", "tuan"])); assert.equal(v.meja.akhir != null, h.tamat);
      v.meja.catatan.forEach((e) => { assert.ok(Object.keys(e).every((x) => ["n", "p", "j", "k", "s", "r", "q", "x", "u", "g", "b", "d", "a", "w", "t", "jml"].includes(x)), "isi catatan " + Object.keys(e)); if ("b" in e) { assert.ok(e.p === i || e.s === i, ket + ": kartu Traktir bocor"); traktir++; } if ("d" in e) { assert.equal(e.p, i, ket + ": kartu ambilan bocor"); ambil++; } (e.k || []).forEach((c) => tahu[i].add(c)); });
      periksa++;
    };
    for (let l = 0; l < 160 && !tamat; l++) {
      for (let i = 0; i < n; i++) await cek(await lihat(M[i], r.id), i, "keadaan"); let h = await meja(r.id); tamat = h.tamat; if (tamat) break;
      if (h.jendela) { await cek(await rpc(M[(h.lupa + 1) % n], "wk_bel", r.id), (h.lupa + 1) % n, "bel ditahan"); await tutupJendela(r.id); continue; }
      const x = (h.giliran + 1) % n; await cek(await rpc(M[x], "wk_main", r.id, h.putar, "main", kartuDi(h, (x + 1) % n).slice(0, 1)), x, "ditolak"); await cek(await rpc(M[x], "wk_bel", r.id), x, "bel ditolak"); h = await meja(r.id); if (h.tamat) continue;
      const [c] = await isi("select c.* from wk_hands h, wk__calon(h, h.giliran::int) c order by random() limit 1"); if (c?.sasaran != null && c.beri == null) tukar++;
      await cek(c ? await rpc(M[h.giliran], "wk_main", r.id, h.putar, "main", c.kk, c.sasaran, c.beri, c.rasa) : await rpc(M[h.giliran], "wk_main", r.id, h.putar, h.diambil == null ? "ambil" : "lewat"), h.giliran, "main");
    }
    await db.exec("delete from wk_rooms");
  }
  assert.ok(traktir && tukar && ambil, "Traktir, Tukar Meja, dan Ambil ikut teruji"); console.log("jawaban diperiksa:", periksa);
});
test("yang tidak terlibat: tidak bisa membedakan kartu apa yang ditraktirkan atau diambil", async () => {
  const lihatan = [];
  for (const [beri, tum] of [["h9", "b5"], ["b4", "k9"]]) {
    const r = await ruang(3, 3); await susun(r.id, ["mt h9 b4 k6", "h3 b8", "h6 b2"], { tumpukan: tum }); await jalan(M[0], r.id, "main", "mt", { sasaran: 1, beri }); await jalan(M[1], r.id, "ambil");
    const v = await lihat(M[2], r.id); delete v.ruang.id; delete v.ruang.kode; v.meja.sisa_ms = 0; lihatan.push(v); await db.exec("delete from wk_rooms");
  }
  assert.deepEqual(lihatan[0], lihatan[1]);
});
test("hak akses: tamu ditolak, tabel dan fungsi dalam tertutup, hanya fungsi publik yang diharapkan", async () => {
  const r = await ruang(3, 1), PUBLIK = ["wk_bel", "wk_hadir", "wk_keadaan", "wk_lagi", "wk_main", "wk_me", "wk_reaksi", "wk_ruang_buat", "wk_ruang_keluar", "wk_ruang_komputer", "wk_ruang_masuk", "wk_ruang_mulai"];
  await assert.rejects(sebagai("anon", null, "wk_me"), /permission denied/); await assert.rejects(sebagai("anon", null, "wk_keadaan", r.id, 0), /permission denied/); await assert.rejects(rpc(M[0], "wk__view", r.id, M[1]), /permission denied/);
  await assert.rejects(rpc("00000000-0000-4000-8000-000000000001", "wk_me"), /Masuk sebagai member/); await assert.rejects(rpc(null, "wk_ruang_buat", 3), /Masuk sebagai member/);
  const f = await isi("select p.proname n, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') t, p.prosecdef d, p.proconfig::text c from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wk\\_%'");
  assert.deepEqual(f.filter((x) => x.a).map((x) => x.n).sort(), PUBLIK); assert.ok(!f.some((x) => x.t)); assert.deepEqual(f.filter((x) => x.d).map((x) => x.n).sort(), PUBLIK); assert.deepEqual(f.filter((x) => !/search_path=public/.test(x.c)).map((x) => x.n), []);
  for (const t of ["wk_rooms", "wk_seats", "wk_hands"]) for (const p of ["anon", "authenticated"]) for (const h of ["select", "insert", "update", "delete"]) assert.equal(await nilai("select has_table_privilege($1, $2, $3)", p, "public." + t, h), false);
  assert.equal(await nilai("select count(*)::int from pg_class where relname in ('wk_rooms','wk_seats','wk_hands') and relrowsecurity"), 3); assert.equal(await nilai("select count(*)::int from pg_policies where tablename like 'wk\\_%'"), 0);
  await db.query("insert into mj_blocks(member_id, reason) values ($1, 'uji')", [M[4]]); await assert.rejects(rpc(M[4], "wk_me"), /dihentikan/); await db.exec("delete from mj_blocks");
});
test("reaksi: hanya 4 pilihan, jeda 3 detik, tidak membuat ketukan kartu basi", async () => {
  const r = await ruang(3, 3); await susun(r.id, ISI); const v = await lihat(M[0], r.id); assert.equal(await rpc(M[1], "wk_reaksi", r.id, 2), true); assert.equal(await rpc(M[1], "wk_reaksi", r.id, 1), false);
  for (const x of [-1, 4, null]) assert.equal(await rpc(M[2], "wk_reaksi", r.id, x), false); assert.equal(await rpc(M[4], "wk_reaksi", r.id, 1), false);
  assert.equal((await rpc(M[0], "wk_keadaan", r.id, v.ruang.versi)).kursi[1].reaksi.nomor, 2); assert.equal((await rpc(M[0], "wk_main", r.id, v.meja.putar, "main", K("m2"))).basi, undefined);
});
test("tamat, lalu main lagi: tuan rumah langsung, yang lain menunggu 45 detik, kursi kosong = kembali ke lobi", async () => {
  const r = await ruang(3, 3); await susun(r.id, ["m2", "m5 h3", "m8 b2"]); const v = await jalan(M[0], r.id, "main", "m2"); assert.equal(v.ruang.status, "selesai"); assert.equal(v.meja.pemenang, 0); assert.deepEqual(v.meja.akhir.map((x) => [x.kursi, x.nilai, x.sisa]), [[0, 0, 0], [1, 8, 2], [2, 10, 2]]); assert.equal(v.meja.sisa_ms, null);
  assert.equal((await rpc(M[1], "wk_main", r.id, v.meja.putar, "ambil")).alasan, "tamat"); assert.equal((await rpc(M[1], "wk_bel", r.id)).alasan, "tamat"); await assert.rejects(rpc(M[1], "wk_lagi", r.id), /tuan rumah/);
  const w = await rpc(M[0], "wk_lagi", r.id); assert.equal(w.ruang.status, "main"); assert.equal(w.meja.ke, v.meja.ke + 1); assert.ok(w.meja.putar > v.meja.putar && w.meja.no > v.meja.no); assert.equal(w.meja.catatan.length, 0); assert.equal((await rpc(M[0], "wk_lagi", r.id)).meja.ke, w.meja.ke, "ketukan ganda tidak mengocok dua kali");
  await db.query("update wk_rooms set status = 'selesai', updated_at = now() - interval '1 minute'"); await rpc(M[2], "wk_ruang_keluar", r.id); await db.query("update wk_rooms set updated_at = now() - interval '1 minute'"); assert.equal((await rpc(M[1], "wk_lagi", r.id)).ruang.status, "lobi");
});

test(`komputer sampai tamat ${KOMPUTER} permainan lewat fungsi publik; semua kartu utuh`, async () => {
  let langkah = 0, bait = 0, lupa = 0; const lama = [];
  for (let g = 0; g < KOMPUTER; g++) {
    const n = 2 + (g % 3), r = await ruang(n, 1); await db.query("update wk_seats set diam = 2 where room_id = $1", [r.id]); let ada = false;
    for (let i = 0; ; i++) {
      assert.ok(i < 1600, "permainan berhenti maju"); await lewatWaktu(r.id); const t = performance.now(), v = await lihat(M[0], r.id); lama.push(performance.now() - t); langkah++; bait = Math.max(bait, JSON.stringify(v).length); if (v.meja.lupa != null) { if (!ada) lupa++; ada = true; } else ada = false;
      if (i % 9 === 0 || v.meja.tamat) utuh(await meja(r.id)); if (v.ruang.status === "selesai") { assert.equal(v.meja.akhir.length, n); assert.equal(v.meja.akhir[0].kursi, v.meja.pemenang); break; }
    }
    await rpc(M[0], "wk_ruang_keluar", r.id);
  }
  lama.sort((a, b) => a - b); console.log("komputer:", JSON.stringify({ permainan: KOMPUTER, langkah, lupa, bait_maks: bait, ms_tengah: +lama[lama.length >> 1].toFixed(1), ms_p95: +lama[Math.floor(lama.length * .95)].toFixed(1), ms_maks: +lama.at(-1).toFixed(1) })); assert.ok(lupa > 0);
});

test("pasang ulang aman, batal bersih, pasang lagi; tabel dan fungsi lain (termasuk jr_) tidak tersentuh dan Jendral tetap jalan", async () => {
  const cap = () => nilai("select md5(string_agg(x, '|' order by x)) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') x from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 'wk\\_%' union all select c.relname || coalesce(c.relacl::text, '') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname not like 'wk\\_%' and c.relkind in ('r','S','v')) z");
  const jr = (await rpc(M[3], "jr_ruang_buat", 3)).ruang; for (let i = 0; i < 2; i++) await rpc(M[3], "jr_ruang_komputer", jr.id, true); await rpc(M[3], "jr_ruang_mulai", jr.id);
  const awal = await cap(), r = await ruang(3, 1); await db.exec(baca("kolam/warna-kedai/online.sql")); assert.equal((await lihat(M[0], r.id)).ruang.status, "main", "pasang ulang tidak mengganggu permainan"); assert.equal(await cap(), awal);
  for (let i = 0; i < 2; i++) await db.exec(baca("kolam/warna-kedai/batal-online.sql"));
  assert.equal(await nilai("select (select count(*) from pg_proc where proname like 'wk\\_%')::int + (select count(*) from pg_class where relname like 'wk\\_%')::int + (select count(*) from pg_type where typname like 'wk\\_%')::int"), 0); assert.equal(await cap(), awal);
  assert.equal((await rpc(M[3], "jr_keadaan", jr.id, 0)).ruang.status, "main", "Jendral tidak terganggu"); await db.exec(baca("kolam/warna-kedai/online.sql")); assert.equal((await rpc(M[0], "wk_me")).ruang, null);
});
