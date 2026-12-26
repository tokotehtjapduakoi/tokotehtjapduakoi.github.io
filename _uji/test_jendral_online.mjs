// Uji main online Jendral (kolam/jendral/online.sql + batal-online.sql) di PGlite, tanpa database asli.
// node --test _uji/test_jendral_online.mjs     SILANG=600 KOMPUTER=400 menambah jumlah permainan acak.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const J = createRequire(import.meta.url)("../kolam/jendral/inti.js");
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SILANG = +(process.env.SILANG || 60), KOMPUTER = +(process.env.KOMPUTER || 40);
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
const lihat = (m, rid) => rpc(m, "jr_keadaan", rid, 0);
const tangan = (rid) => isi("select * from jr_hands where room_id = $1", rid).then((r) => r[0]);
const kartuDi = (h, p) => h.letak.map((x, c) => (x === p ? c : -1)).filter((c) => c >= 0);
const lewatWaktu = (rid) => db.query("update jr_hands set batas = now() - interval '1 second' where room_id = $1", [rid]);
// orang: berapa member; sisanya komputer. Mengembalikan id ruang yang sudah main.
const ruang = async (n, orang, mulai = true) => {
  const v = await rpc(M[0], "jr_ruang_buat", n), id = v.ruang.id;
  for (let i = 1; i < orang; i++) await rpc(M[i], "jr_ruang_masuk", v.ruang.kode);
  if (!mulai) return v.ruang;
  for (let i = orang; i < n; i++) await rpc(M[0], "jr_ruang_komputer", id, true);
  await rpc(M[0], "jr_ruang_mulai", id);
  return v.ruang;
};
// Susun meja: tangan tiap kursi ditentukan, kartu lain dianggap sudah keluar.
const susun = async (rid, t, o = {}) => {
  const letak = Array(52).fill(5); t.forEach((kk, p) => kk.forEach((c) => { letak[c] = p; }));
  await db.query(`update jr_hands set letak = $2, giliran = $3, wajib = null, meja = $4, meja_dari = $5, tembak = false, jawab = null, lewat = array_fill(false, array[n]),
    selesai = '{}', korban = null, tamat = false, tumpukan = '[]', no = no + 1, batas = now() + interval '30 seconds' where room_id = $1`, [rid, letak, o.giliran ?? 0, o.meja ?? null, o.dari ?? null]);
  await db.query("update jr_rooms set versi = versi + 1 where id = $1", [rid]);
};
const main = async (m, rid, kk) => rpc(m, "jr_main", rid, (await lihat(m, rid)).meja.no, kk);
const HURUF = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"];
const k = (t) => t.trim().split(/\s+/).filter(Boolean).map((x) => J.kartu("shkw".indexOf(x.at(-1)), HURUF.indexOf(x.slice(0, -1))));
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql", "kolam/jendral/online.sql"]) await db.exec(baca(f));
  M = [];
  for (const [i, n] of ["Rara", "Bimo", "Sari", "Tono", "Wati"].entries()) M.push(await member("62812000002" + i, n));
});
beforeEach(() => db.exec("delete from jr_rooms"));

/* ---------- aturan: SQL harus sama dengan inti.js ---------- */
const keLetak = (s) => { const l = Array(52).fill(5); s.tangan.forEach((t, p) => t.forEach((c) => { l[c] = p; })); s.sisa.forEach((c) => { l[c] = 4; }); return l; };
function samakan(s, h, ket) {
  assert.deepEqual(s.tangan.map((t) => t.slice().sort((a, b) => a - b)), s.tangan.map((_, p) => kartuDi(h, p)), ket + ": tangan");
  assert.deepEqual([h.selesai, h.tamat, h.korban], [s.selesai, s.tamat, s.korban ?? null], ket + ": urutan selesai");
  if (s.tamat) return;
  assert.equal(h.giliran, s.giliran, ket + ": giliran");
  assert.deepEqual(h.meja, s.meja && s.meja.kartu, ket + ": kartu di meja");
  assert.equal(h.meja_dari, s.meja && s.meja.pemain, ket + ": pemilik meja");
  assert.deepEqual(h.lewat, s.lewat.map(Boolean), ket + ": yang lewat");
}
test(`uji silang ${SILANG} permainan acak: langkah sah, alasan tolak, pemenang putaran, fase nembak, urutan selesai, otak komputer`, async () => {
  await db.exec("create temp table uji(h jr_hands)");
  const hit = { langkah: 0, tolak: 0, putaran: 0, jendela: 0, ditanya: 0, tembak: 0, pikir: 0 };
  const h1 = (ubah, ...p) => nilai(`update uji set h = ${ubah} returning to_jsonb(h)`, ...p);
  for (let g = 0; g < SILANG; g++) {
    const r = acak(9000 + g), n = 3 + (g % 2), ket = "permainan " + g; let s = J.bagi(g + 1, n);
    if (g % 3) { // perbanyak empat sama supaya fase nembak sering terjadi
      for (let ulang = 0; ulang < 1 + (g % 2); ulang++) {
        const p = Math.floor(r() * n), a = Math.floor(r() * 12);
        for (let gb = 0; gb < 4; gb++) {
          const c = J.kartu(gb, a), q = s.tangan.findIndex((t) => t.includes(c)); if (q === p || q < 0) continue;
          const tukar = s.tangan[p].find((x) => J.angka(x) !== a); s.tangan[p][s.tangan[p].indexOf(tukar)] = c; s.tangan[q][s.tangan[q].indexOf(c)] = tukar;
        }
      }
      s.tangan = s.tangan.map((t) => t.sort((x, y) => J.angka(x) - J.angka(y) || x - y));
      for (let i = 0; ; i++) { s.wajib = J.kartu(2, i); s.giliran = s.tangan.findIndex((t) => t.includes(s.wajib)); if (s.giliran >= 0) break; }
    }
    await db.query("delete from uji");
    await db.query("insert into uji select jr__mulai($1::smallint[], $2::int)", [keLetak(s), n]);
    let h = await nilai("select to_jsonb(h) from uji"); assert.equal(h.wajib, s.wajib); samakan(s, h, ket);
    const suka2 = r() < .5;
    while (!s.tamat) {
      const p = s.giliran, L = J.semuaLangkah(s, p), urut = (a) => a.map((x) => x.slice().sort((c, d) => c - d).join()).sort();
      const [{ l, mikir }] = await isi("select (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from jr__langkah(h, $1) x) l, to_jsonb(jr__pikir(h, $1)) mikir from uji", p);
      assert.deepEqual(urut(l), urut(L), ket + ": langkah sah");
      assert.deepEqual(mikir, J.pikir(J.pandangan(s, p), "sedang"), ket + ": pilihan komputer"); hit.pikir++;
      { // susunan ngawur ditolak dengan alasan yang sama
        const kk = s.tangan[r() < .8 ? p : (p + 1) % n].filter(() => r() < .25).slice(0, 5), pel = r() < .85 ? p : Math.floor(r() * n), j = J.sah(s, pel, kk);
        assert.equal(await nilai("select jr__sah(h, $1, $2::int[]) from uji", pel, kk), j.ok ? null : j.alasan, ket + ": alasan " + JSON.stringify([pel, kk])); hit.tolak++;
      }
      const dua = L.filter((x) => x.length === 1 && J.angka(x[0]) === 12);
      let kk = !L.length || (s.meja && r() < .3) ? null : suka2 && dua.length ? dua[0] : r() < .5 ? L[Math.floor(r() * L.length)] : L[0];
      if (kk) assert.equal(await nilai("select jr__sah(h, $1, $2::int[]) from uji", p, kk), null);
      let j = kk ? J.main(s, p, kk) : J.lewat(s, p); assert.ok(j.ok); s = j.s; hit.langkah++;
      h = await h1("jr__jalan(h, $1, $2::int[])", p, kk);
      if (h.tembak) {
        hit.jendela++; assert.equal(h.giliran, null, "giliran tidak menunjuk siapa pun selama kesempatan nembak");
        if (!s.tembak && s.meja && !s.tamat) { s = J.lewat(s, s.giliran).s; } // tinggal satu lawan: di server langsung ke kesempatan nembak, gilirannya meninggikan 2 tidak mengubah hasil apa pun
        const mau = Array.from({ length: n }, () => r() < .5);
        const boleh = []; for (let x = 0; x < n; x++) {
          const empat = s.tangan[x].find((c) => s.tangan[x].filter((y) => J.angka(y) === J.angka(c)).length === 4);
          const a = await nilai("select jr__sah(h, $1, $2::int[]) from uji", x, empat == null ? s.tangan[x].slice(0, 1) : s.tangan[x].filter((y) => J.angka(y) === J.angka(empat)));
          if (a === null) boleh.push(x);
        }
        if (!s.tembak) assert.deepEqual(boleh, [], ket + ": tidak ada yang bisa menembak");
        else hit.ditanya++;
        const pilih = {};
        while (s.tembak && !s.tamat) { const x = s.giliran; assert.ok(boleh.includes(x), ket + ": penembak sama"); const e = J.semuaLangkah(s, x)[0]; pilih[x] = 1; s = (mau[x] ? J.main(s, x, e) : J.lewat(s, x)).s; }
        for (const x of boleh.sort(() => r() - .5)) { // urutan menjawab bebas, hasilnya tetap mengikuti urutan duduk
          if (h.tamat) break;
          const e = await nilai("select jr__empat(h, $1) from uji", x);
          h = await h1("jr__jalan(h, $1, $2::int[])", x, mau[x] ? [0, 1, 2, 3].map((gb) => J.kartu(gb, e)) : null);
        }
        if (!h.tamat) h = await h1("jr__putus(h, true)");
        if (s.korban != null) hit.tembak++;
      }
      if (!s.meja) hit.putaran++;
      samakan(s, h, ket);
    }
  }
  await db.exec("drop table uji"); console.log("uji silang:", JSON.stringify(hit));
  assert.ok(hit.ditanya > SILANG / 20 && hit.tembak > SILANG / 40, "fase nembak cukup sering teruji");
});

test("kocokan server: 52 kartu, semua tangan punya J/Q/K, pembuka benar, tidak berulang", async () => {
  const lihatan = new Set(); let ulang = 0;
  for (let i = 0; i < 200; i++) {
    const n = 3 + (i % 2), h = await nilai("select to_jsonb(jr__bagi($1::int))", n); lihatan.add(h.letak.join()); ulang += h.kocok;
    for (let p = 0; p < n; p++) { const t = kartuDi(h, p); assert.equal(t.length, n === 3 ? 17 : 13); assert.ok(t.some((c) => c % 13 > 7 && c % 13 < 11)); }
    assert.equal(kartuDi(h, 4).length, n === 3 ? 1 : 0); assert.equal(h.letak[h.wajib], h.giliran);
    assert.ok(h.letak.slice(26, h.wajib).every((x) => x === 4), "pembuka = daun terkecil yang dibagikan");
  }
  assert.equal(lihatan.size, 200); console.log("kocok ulang:", ulang, "dari 200");
});

/* ---------- ruang ---------- */
test("buat, masuk, orang ke-5 ditolak, masuk ulang tidak menggandakan kursi", async () => {
  await assert.rejects(rpc(M[0], "jr_ruang_buat", 5), /3 atau 4/); await assert.rejects(rpc(M[0], "jr_ruang_buat", null), /3 atau 4/);
  const r = await ruang(4, 4, false); assert.match(r.kode, /^[A-HJ-NP-Z2-9]{5}$/);
  assert.equal((await rpc(M[1], "jr_ruang_masuk", " " + r.kode.toLowerCase() + " ")).kursi.length, 4);
  await assert.rejects(rpc(M[4], "jr_ruang_masuk", r.kode), /penuh/);
  await assert.rejects(rpc(M[4], "jr_ruang_masuk", "ZZZZZ"), /tidak ditemukan/); await assert.rejects(rpc(M[4], "jr_ruang_masuk", null), /tidak ditemukan/);
  await assert.rejects(rpc(M[1], "jr_ruang_mulai", r.id), /tuan rumah/);
  await rpc(M[0], "jr_ruang_mulai", r.id);
  await assert.rejects(rpc(M[0], "jr_ruang_mulai", r.id), /sudah mulai/);
  await assert.rejects(rpc(M[4], "jr_ruang_masuk", r.kode), /tidak ditemukan|sudah mulai/);
  assert.equal((await rpc(M[2], "jr_me")).ruang.kode, r.kode); assert.equal((await rpc(M[4], "jr_me")).ruang, null);
});
test("komputer: ditambah dan dilepas tuan rumah saja, teman menggantikan komputer, kurang orang belum bisa mulai", async () => {
  const r = await ruang(3, 1, false);
  await assert.rejects(rpc(M[0], "jr_ruang_mulai", r.id), /Kursi/);
  await rpc(M[0], "jr_ruang_komputer", r.id, true); let v = await rpc(M[0], "jr_ruang_komputer", r.id, true);
  assert.deepEqual(v.kursi.map((x) => x.komputer), [false, true, true]); assert.equal(new Set(v.kursi.map((x) => x.nama)).size, 3);
  await assert.rejects(rpc(M[0], "jr_ruang_komputer", r.id, true), /penuh/);
  v = await rpc(M[1], "jr_ruang_masuk", r.kode); assert.equal(v.kursi.filter((x) => x.komputer).length, 1);
  await assert.rejects(rpc(M[1], "jr_ruang_komputer", r.id, false), /tuan rumah/); await assert.rejects(rpc(M[4], "jr_ruang_komputer", r.id, false), /tuan rumah/);
  await assert.rejects(rpc(M[0], "jr_ruang_komputer", r.id, null), /Pilih/);
  v = await rpc(M[0], "jr_ruang_komputer", r.id, false); assert.equal(v.kursi.length, 2);
});
test("satu orang lawan komputer sah; pindah ruang dari lobi otomatis, dari permainan ditolak", async () => {
  const a = await ruang(3, 2, false), b = await rpc(M[1], "jr_ruang_buat", 4);
  assert.equal((await lihat(M[0], a.id)).kursi.length, 1, "kursi di lobi lama dilepas");
  for (let i = 0; i < 3; i++) await rpc(M[1], "jr_ruang_komputer", b.ruang.id, true);
  assert.equal((await rpc(M[1], "jr_ruang_mulai", b.ruang.id)).ruang.status, "main");
  await assert.rejects(rpc(M[1], "jr_ruang_buat", 3), /masih main/); await assert.rejects(rpc(M[1], "jr_ruang_masuk", a.kode), /masih main/);
});
test("tuan rumah keluar dari lobi: peran pindah; orang terakhir keluar: ruang hilang", async () => {
  const r = await ruang(4, 3, false); await rpc(M[0], "jr_ruang_keluar", r.id);
  assert.equal((await lihat(M[1], r.id)).ruang.tuan, true); assert.equal((await lihat(M[0], r.id)).ruang.status, "batal");
  await rpc(M[1], "jr_ruang_keluar", r.id); await rpc(M[2], "jr_ruang_keluar", r.id);
  assert.equal(await nilai("select count(*)::int from jr_rooms"), 0);
});
test("keluar di tengah main: kursinya jadi komputer dan permainan lanjut; semua orang keluar = berakhir", async () => {
  const r = await ruang(4, 2); await rpc(M[0], "jr_ruang_keluar", r.id);
  const v = await lihat(M[1], r.id); assert.equal(v.ruang.status, "main"); assert.equal(v.ruang.tuan, true); assert.equal(v.kursi[0].komputer, true); assert.notEqual(v.kursi[0].nama, "Rara");
  assert.equal((await rpc(M[0], "jr_main", r.id, v.meja.no, [])).ruang.status, "batal");
  await rpc(M[1], "jr_ruang_keluar", r.id); assert.equal(await nilai("select count(*)::int from jr_rooms"), 0);
});
test("akun dihapus di tengah main: kursinya jadi komputer, ruang tidak rusak", async () => {
  const x = await member("628120000099", "Pergi"), r = await ruang(3, 1, false);
  await rpc(x, "jr_ruang_masuk", r.kode); await rpc(M[0], "jr_ruang_komputer", r.id, true); await rpc(M[0], "jr_ruang_mulai", r.id);
  await db.query("delete from auth.users where id = $1", [x]);
  assert.equal((await lihat(M[0], r.id)).kursi[1].komputer, true);
});
test("ruang lama dibersihkan saat ruang baru dibuat, yang masih hidup dibiarkan", async () => {
  const a = await ruang(3, 1); await db.query("update jr_rooms set updated_at = now() - interval '3 hours' where id = $1", [a.id]);
  const b = await rpc(M[1], "jr_ruang_buat", 3); await rpc(M[2], "jr_ruang_buat", 3);
  assert.deepEqual((await isi("select id from jr_rooms where id in ($1, $2)", a.id, b.ruang.id)).map((x) => x.id), [b.ruang.id]);
});

/* ---------- jalannya permainan ---------- */
test("bukan giliran, kartu orang lain, versi basi, dan ketukan ganda tidak mengubah meja", async () => {
  const r = await ruang(3, 3); await susun(r.id, [k("4h 9h Kh"), k("5h 8s Js"), k("6h 7s Qs")]);
  let v = await lihat(M[0], r.id); const no = v.meja.no;
  assert.equal((await rpc(M[1], "jr_main", r.id, no, k("5h"))).alasan, "giliran"); assert.equal((await rpc(M[1], "jr_main", r.id, no, [])).alasan, "giliran");
  assert.equal((await rpc(M[0], "jr_main", r.id, no, k("5h"))).alasan, "tangan"); assert.equal((await rpc(M[0], "jr_main", r.id, no, [])).alasan, "mulai");
  assert.equal((await rpc(M[0], "jr_main", r.id, no, k("4h 4h"))).alasan, "tangan"); assert.equal((await rpc(M[0], "jr_main", r.id, no, [99, null])).alasan, "tangan");
  assert.equal((await rpc(M[0], "jr_main", r.id, no, k("4h 9h"))).alasan, "bentuk");
  await assert.rejects(rpc(M[0], "jr_main", r.id, no, Array(60).fill(1)), /Kartunya/);
  assert.equal((await tangan(r.id)).no, no);
  v = await rpc(M[0], "jr_main", r.id, no, k("4h")); assert.equal(v.alasan, undefined); assert.deepEqual(v.meja.meja, { pemain: 0, kartu: k("4h") });
  v = await rpc(M[0], "jr_main", r.id, no, k("9h")); assert.equal(v.basi, true); assert.deepEqual((await tangan(r.id)).meja, k("4h"));
  assert.equal((await rpc(M[1], "jr_main", r.id, no, k("5h"))).basi, true, "nomor langkah lama ditolak walau gilirannya benar");
  assert.equal((await rpc(M[4], "jr_main", r.id, no + 1, k("5h"))).ruang.status, "batal", "orang luar dijawab sama seperti ruang yang tidak ada");
});
test("diam 30 detik: lewat otomatis; harus membuka = kartu terkecil; dua kali berturut = komputer, sampai kembali", async () => {
  const r = await ruang(3, 3); await susun(r.id, [k("4h 9h Kh 3s"), k("5h 8s Js"), k("6h 7s Qs")]);
  let v = await lihat(M[1], r.id); assert.ok(v.meja.sisa_ms > 25000 && v.meja.sisa_ms <= 30000);
  assert.deepEqual(await rpc(M[1], "jr_keadaan", r.id, v.ruang.versi), { sama: true });
  await lewatWaktu(r.id); v = await rpc(M[1], "jr_keadaan", r.id, v.ruang.versi);
  assert.deepEqual(v.meja.meja, { pemain: 0, kartu: k("3s") }); assert.equal(v.meja.giliran, 1);
  await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.deepEqual(v.meja.lewat, [false, true, false]);
  await lewatWaktu(r.id); v = await lihat(M[0], r.id); assert.equal(v.meja.giliran, 0); assert.equal(v.meja.meja, null);
  assert.equal(v.kursi[0].otomatis, false);
  await lewatWaktu(r.id); v = await lihat(M[1], r.id); assert.equal(v.kursi[0].otomatis, true, "dua kali diam"); assert.ok(v.meja.sisa_ms <= 30000);
  await db.query("update jr_hands set giliran = 0, meja = null, meja_dari = null, no = no + 1, batas = now() + interval '1 second' where room_id = $1", [r.id]);
  v = await rpc(M[0], "jr_hadir", r.id); assert.equal(v.kursi[0].otomatis, false); assert.ok(v.meja.sisa_ms > 25000, "kembali di tengah gilirannya: waktunya penuh lagi");
});
test("memainkan kartu menghapus hitungan diam", async () => {
  const r = await ruang(3, 3); await susun(r.id, [k("4h 9h Kh"), k("5h 8s Js"), k("6h 7s Qs")]);
  await db.query("update jr_seats set diam = 1"); await main(M[0], r.id, k("4h"));
  assert.deepEqual((await isi("select diam from jr_seats order by seat")).map((x) => x.diam), [0, 1, 1]);
});

/* ---------- kesempatan nembak tanpa bocor ---------- */
const siapNembak = async (dua = [k("4s 2k 9s 10s Qk"), k("5h 5s 5k 5w 7h 7s 7k 7w"), k("8h 8s 8k 8w 6h Kh")]) => { const r = await ruang(3, 3); await susun(r.id, dua); await main(M[0], r.id, k("2k")); await main(M[1], r.id, []); await main(M[2], r.id, []); return r; };
const luar = (v) => { const x = structuredClone(v); delete x.tangan; delete x.tembakku; delete x.aku; x.meja.sisa_ms = 0; delete x.ruang.tuan; x.kursi.forEach((q) => delete q.aku); return x; };
test("kesempatan nembak: yang lain tidak tahu siapa ditanya, juga setelah ada yang melewati", async () => {
  const r = await siapNembak(); const v = await Promise.all([0, 1, 2].map((i) => lihat(M[i], r.id)));
  assert.deepEqual(v.map((x) => x.tembakku), [null, "tanya", "tanya"]); assert.equal(v[0].meja.tembak, true); assert.equal(v[0].meja.giliran, null);
  assert.deepEqual(luar(v[0]), luar(v[1])); assert.deepEqual(luar(v[0]), luar(v[2]));
  const j = await rpc(M[1], "jr_main", r.id, v[1].meja.no, []); assert.equal(j.tembakku, "lewat"); assert.equal(j.meja.no, v[1].meja.no);
  assert.deepEqual(await rpc(M[0], "jr_keadaan", r.id, v[0].ruang.versi), { sama: true }, "versi tidak naik, jadi tidak terlihat ada yang menjawab");
  assert.deepEqual(luar(await lihat(M[0], r.id)), luar(v[0])); assert.equal((await rpc(M[1], "jr_main", r.id, j.meja.no, k("5h 5s 5k 5w"))).alasan, "giliran");
  await lewatWaktu(r.id); const s = await lihat(M[0], r.id); assert.equal(s.meja.tembak, false); assert.equal(s.meja.giliran, 0); assert.equal(s.ruang.status, "main");
  assert.deepEqual((await isi("select diam from jr_seats order by seat")).map((x) => x.diam), [0, 0, 0], "diam saat ditanya nembak tidak dihitung");
});
test("tidak ada pemegang empat sama pun, jendela tunggunya tetap sama persis", async () => {
  const a = luar(await lihat(M[0], (await siapNembak()).id)); await db.exec("delete from jr_rooms");
  const r = await siapNembak([k("4s 2k 9s 10s Qk"), k("5h 5s 5k 8w 7h 7s 7k 6h"), k("8h 8s 8k 5w 7w Kh")]), b = luar(await lihat(M[0], r.id));
  for (const x of [a, b]) { delete x.ruang.id; delete x.ruang.kode; delete x.meja.kocok; } // kocok = jumlah kocok ulang acak (tanpa J, Q, K), boleh beda antarruang
  assert.deepEqual(b, a);
  assert.equal((await lihat(M[1], r.id)).tembakku, null);
});
test("jendela nembak dilewati bila dari kartu yang terbuka pun sudah mustahil ada empat sama", async () => {
  const r = await siapNembak([k("4s 2k 9s"), k("5h 5s 7h 7s"), k("8h 8s Kh")]); const v = await lihat(M[0], r.id); assert.equal(v.meja.tembak, false); assert.equal(v.meja.giliran, 0);
});
test("bertiga: kartu yang dibuang tertutup tidak pernah dikirim, dan tidak terbaca dari ada tidaknya jendela nembak", async () => {
  const r = await ruang(3, 3); let h = await tangan(r.id); const c = kartuDi(h, 4)[0];
  for (let i = 0; i < 3; i++) { const v = await lihat(M[i], r.id); assert.equal(v.meja.dibuang, 1); assert.equal("sisa" in v.meja, false); assert.ok(!v.tangan.includes(c)); }
  await susun(r.id, [k("4s 2k 9s"), k("5h 5s 5k 7s"), k("8h 8s Kh")]);   // 5 wajik ada di buangan tertutup: orang luar tidak boleh tahu empat lima mustahil
  await db.query("update jr_hands set letak[$2] = 4 where room_id = $1", [r.id, k("5w")[0] + 1]);
  await main(M[0], r.id, k("2k")); await main(M[1], r.id, []); await main(M[2], r.id, []);
  const v = await lihat(M[0], r.id); assert.equal(v.meja.tembak, true); assert.equal((await lihat(M[1], r.id)).tembakku, null);
});
test("menembak: permainan selesai, penembak teratas, pemilik 2 paling bawah; dua penembak = yang duduk lebih dulu", async () => {
  const r = await siapNembak(); let v = await main(M[2], r.id, k("8h 8s 8k 8w")); assert.equal(v.tembakku, "nembak"); assert.equal(v.ruang.status, "main");
  assert.equal((await lihat(M[0], r.id)).meja.tembak, true);
  v = await main(M[1], r.id, k("7h 7s 7k 7w")); assert.equal(v.ruang.status, "selesai"); assert.deepEqual(v.meja.selesai, [1, 2, 0]); assert.equal(v.meja.korban, 0);
  assert.equal(v.meja.catatan.at(-1).t, true);
});

/* ---------- rahasia dan hak akses ---------- */
test("tangan lawan dan isi server tidak pernah ada di jawaban mana pun, termasuk galat dan akhir permainan", async () => {
  for (const n of [4, 3]) { const r = await ruang(n, n); let langkah = 0, periksa = 0, hasil = null;
  const cek = async (v, i, ket) => {
    const h = await tangan(r.id), milik = new Set(kartuDi(h, i)), buka = new Set(kartuDi(h, 5));
    assert.deepEqual(Object.keys(v).sort(), Object.keys(v).filter((x) => ["alasan", "aku", "basi", "kursi", "meja", "ruang", "tangan", "tembakku"].includes(x)).sort(), ket);
    assert.deepEqual(Object.keys(v.meja).sort(), ["catatan", "dibuang", "giliran", "ke", "kocok", "korban", "lewat", "meja", "no", "selesai", "sisa_ms", "tamat", "tembak", "tumpukan", "wajib"].filter((x) => x in v.meja).sort());
    assert.equal(Object.keys(v.meja).length, 15); v.kursi.forEach((x) => assert.deepEqual(Object.keys(x).sort(), ["aku", "jumlah", "komputer", "kursi", "nama", "otomatis", "reaksi", "tuan"]));
    assert.deepEqual(v.tangan, [...milik].sort((a, b) => (a % 13) - (b % 13) || a - b), ket);
    const terbuka = [...(v.meja.meja?.kartu || []), ...v.meja.tumpukan.flatMap((x) => x.kartu), ...v.meja.catatan.flatMap((x) => x.k || [])];
    terbuka.forEach((c) => assert.ok(buka.has(c), ket + ": kartu " + c + " belum terbuka")); if (v.meja.wajib != null) assert.equal(v.meja.wajib, h.wajib); periksa++;
  };
  while (langkah++ < 400) {
    for (let i = 0; i < n; i++) await cek(await lihat(M[i], r.id), i, "keadaan");
    const h = await tangan(r.id); if (h.tamat) { hasil = h; break; }
    if (h.tembak) { await lewatWaktu(r.id); continue; }
    const x = (h.giliran + 1) % n; await cek(await rpc(M[x], "jr_main", r.id, h.no, kartuDi(h, (x + 1) % n).slice(0, 1)), x, "ditolak");
    await cek(await rpc(M[h.giliran], "jr_main", r.id, h.no, await nilai("select to_jsonb(jr__pikir(h, h.giliran)) from jr_hands h") || []), h.giliran, "main");
  }
  assert.ok(hasil, "permainan tamat"); console.log("jawaban diperiksa:", periksa); await db.exec("delete from jr_rooms"); }
});
test("hak akses: tamu ditolak semua, tabel tertutup, fungsi dalam tertutup, hanya fungsi publik yang diharapkan", async () => {
  const r = await ruang(3, 1), PUBLIK = ["jr_hadir", "jr_keadaan", "jr_lagi", "jr_main", "jr_me", "jr_reaksi", "jr_ruang_buat", "jr_ruang_keluar", "jr_ruang_komputer", "jr_ruang_masuk", "jr_ruang_mulai"];
  await assert.rejects(sebagai("anon", null, "jr_me"), /permission denied/); await assert.rejects(sebagai("anon", null, "jr_keadaan", r.id, 0), /permission denied/);
  await assert.rejects(rpc("00000000-0000-4000-8000-000000000001", "jr_me"), /Masuk sebagai member/); await assert.rejects(rpc(null, "jr_ruang_buat", 3), /Masuk sebagai member/);
  const f = await isi("select p.proname n, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') t, p.prosecdef d, p.proconfig::text c from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'jr\\_%'");
  assert.deepEqual(f.filter((x) => x.a).map((x) => x.n).sort(), PUBLIK); assert.ok(!f.some((x) => x.t)); assert.ok(f.every((x) => /search_path=public/.test(x.c)), "search_path dikunci");
  assert.deepEqual(f.filter((x) => x.d).map((x) => x.n).sort(), PUBLIK);
  for (const t of ["jr_rooms", "jr_seats", "jr_hands"]) for (const p of ["anon", "authenticated"]) for (const h of ["select", "insert", "update", "delete"]) assert.equal(await nilai("select has_table_privilege($1, $2, $3)", p, "public." + t, h), false);
  assert.equal(await nilai("select count(*)::int from pg_class where relname in ('jr_rooms','jr_seats','jr_hands') and relrowsecurity"), 3);
  await db.query("insert into mj_blocks(member_id, reason) values ($1, 'uji')", [M[4]]); await assert.rejects(rpc(M[4], "jr_me"), /dihentikan/); await db.exec("delete from mj_blocks");
});
test("reaksi: hanya 4 pilihan, jeda 3 detik, tidak membuat ketukan kartu jadi basi", async () => {
  const r = await ruang(3, 3); await susun(r.id, [k("4h 9h Kh"), k("5h 8s Js"), k("6h 7s Qs")]); const v = await lihat(M[0], r.id);
  assert.equal(await rpc(M[1], "jr_reaksi", r.id, 2), true); assert.equal(await rpc(M[1], "jr_reaksi", r.id, 1), false, "terlalu cepat");
  for (const x of [-1, 4, null]) assert.equal(await rpc(M[2], "jr_reaksi", r.id, x), false); assert.equal(await rpc(M[4], "jr_reaksi", r.id, 1), false);
  const w = await rpc(M[0], "jr_keadaan", r.id, v.ruang.versi); assert.equal(w.kursi[1].reaksi.nomor, 2);
  assert.equal((await rpc(M[0], "jr_main", r.id, v.meja.no, k("4h"))).basi, undefined);
});
test("main lagi: tuan rumah langsung mengocok, orang lain menunggu 45 detik, kursi kosong = kembali ke lobi", async () => {
  const r = await ruang(3, 3); await susun(r.id, [k("4h"), k("5s"), k("6s")]); await main(M[0], r.id, k("4h")); await main(M[1], r.id, []);
  let v = await main(M[2], r.id, []); v = await main(M[1], r.id, k("5s")); assert.equal(v.ruang.status, "selesai"); assert.deepEqual(v.meja.selesai, [0, 1, 2]); assert.equal(v.meja.sisa_ms, null);
  assert.equal((await rpc(M[1], "jr_main", r.id, v.meja.no, [])).alasan, "selesai");
  await assert.rejects(rpc(M[1], "jr_lagi", r.id), /tuan rumah/); const w = await rpc(M[0], "jr_lagi", r.id);
  assert.equal(w.ruang.status, "main"); assert.equal(w.meja.ke, v.meja.ke + 1); assert.ok(w.meja.no > v.meja.no); assert.equal(w.meja.catatan.length, 0); assert.equal(w.kursi.reduce((a, x) => a + x.jumlah, 0), 51);
  assert.equal((await rpc(M[0], "jr_lagi", r.id)).meja.ke, w.meja.ke, "ketukan ganda tidak mengocok dua kali");
  await db.query("update jr_rooms set status = 'selesai', updated_at = now() - interval '1 minute'"); await db.exec("update jr_hands set tamat = true, batas = null");
  await rpc(M[2], "jr_ruang_keluar", r.id); await db.query("update jr_rooms set updated_at = now() - interval '1 minute'");
  assert.equal((await rpc(M[1], "jr_lagi", r.id)).ruang.status, "lobi");
});

test(`komputer sampai tamat ${KOMPUTER} permainan lewat fungsi publik; 52 kartu utuh`, async () => {
  let langkah = 0, nembak = 0, lama = [], bot = [];
  for (let g = 0; g < KOMPUTER; g++) {
    const n = 3 + (g % 2), r = await ruang(n, 1); await db.query("update jr_seats set diam = 2 where room_id = $1", [r.id]);
    for (let i = 0; ; i++) {
      assert.ok(i < 400, "permainan berhenti maju"); await lewatWaktu(r.id); const t = performance.now(), v = await lihat(M[0], r.id); lama.push(performance.now() - t); langkah++;
      if (v.ruang.status === "selesai") { assert.deepEqual(v.meja.selesai.slice().sort(), [...Array(n).keys()]); if (v.meja.korban != null) nembak++; break; }
    }
    const h = await tangan(r.id); assert.equal(h.letak.length, 52); assert.ok(h.letak.every((x) => x === 5 || x < n || (x === 4 && n === 3)));
    await rpc(M[0], "jr_ruang_keluar", r.id);
  }
  lama.sort((a, b) => a - b); console.log("komputer:", JSON.stringify({ permainan: KOMPUTER, langkah, nembak, ms_tengah: +lama[lama.length >> 1].toFixed(1), ms_p95: +lama[Math.floor(lama.length * .95)].toFixed(1), ms_maks: +lama.at(-1).toFixed(1) }));
});

test("pasang ulang aman, batal bersih, pasang lagi; tabel dan fungsi lama tidak tersentuh", async () => {
  const cap = () => nilai("select md5(string_agg(x, '|' order by x)) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') x from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 'jr\\_%' union all select c.relname || coalesce(c.relacl::text, '') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname not like 'jr\\_%' and c.relkind in ('r','S','v')) z");
  const awal = await cap(), r = await ruang(3, 1);
  await db.exec(baca("kolam/jendral/online.sql")); assert.equal((await lihat(M[0], r.id)).ruang.status, "main", "pasang ulang tidak mengganggu permainan"); assert.equal(await cap(), awal);
  for (let i = 0; i < 2; i++) await db.exec(baca("kolam/jendral/batal-online.sql"));
  assert.equal(await nilai("select (select count(*) from pg_proc where proname like 'jr\\_%')::int + (select count(*) from pg_class where relname like 'jr\\_%')::int + (select count(*) from pg_type where typname like 'jr\\_%')::int"), 0); assert.equal(await cap(), awal);
  await db.exec(baca("kolam/jendral/online.sql")); assert.equal((await rpc(M[0], "jr_me")).ruang, null);
});
