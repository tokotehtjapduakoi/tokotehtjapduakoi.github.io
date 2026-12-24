// Uji Penyusup di Kedai (kolam/penyusup/online.sql + batal-online.sql) di PGlite, tanpa database asli.
// node --test _uji/test_penyusup_online.mjs     PERMAINAN=220 SILANG=300 mengatur jumlah permainan acak (dipecah: MULAI=benih awal).
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
const I = createRequire(import.meta.url)("../kolam/penyusup/inti.js");
const baca = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SILANG = +(process.env.SILANG || 66), PERMAINAN = +(process.env.PERMAINAN || 33), MULAI = +(process.env.MULAI || 0);
const { PENYUSUP: P, PENCICIP: C, PENJAGA: J, PENYAMAR: S, GOSIP: G, RONDA: R, KUNCI: K, RACIK: B, KUCING: Q, KASIR: U, PEMILIK: O, KEMBAR: W, TAMU: T } = I;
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
const lihat = (m, rid, versi = 0) => rpc(m, "py_keadaan", rid, versi);
const game = (rid) => nilai("select to_jsonb(x) from py_games x where room_id = $1", rid);
const habis = (rid) => db.query("update py_games set batas = now() - interval '1 second' where room_id = $1", [rid]);
const pad = (a) => [...a, ...Array(15 - a.length).fill(null)];
const acak = (b) => () => { b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ruang = async (n, mulai = true) => {
  const v = await rpc(M[0], "py_ruang_buat"); for (let i = 1; i < n; i++) await rpc(M[i], "py_ruang_masuk", v.ruang.kode);
  if (mulai) await rpc(M[0], "py_ruang_mulai", v.ruang.id); return v.ruang;
};
// Susun permainan di tengah jalan: peran per kursi, fase, hari.
const susun = async (rid, peran, fase = "malam", hari = 2) => { await db.query("update py_games set peran = $2, hidup = $3, fase = $4, hari = $5, pilih = array_fill(null::smallint, array[15]), riwayat = '[]', no = no + 1, batas = now() + interval '45 seconds' where room_id = $1", [rid, pad(peran), pad(peran.map(() => true)), fase, hari]); await db.query("update py_rooms set versi = versi + 1 where id = $1", [rid]); };
const ketuk = async (i, rid, t) => rpc(M[i], "py_ketuk", rid, (await game(rid)).no, t);

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of ["_uji/supabase_tiruan.sql", "kolam/setup.sql", "mahjong/setup.sql", "kolam/jendral/online.sql", "kolam/penyusup/online.sql"]) await db.exec(baca(f));
  M = []; for (let i = 0; i < 17; i++) M.push(await member("6281200000" + (100 + i), "Orang " + i));
});
beforeEach(() => db.exec("delete from py_rooms"));

/* ---------- aturan: SQL sama dengan inti.js ---------- */
const keSql = (s) => ({ n: s.n, peran: pad(s.peran), hidup: pad(s.hidup), fase: s.fase, hari: s.hari, pilih: pad(s.pilih), riwayat: s.riwayat.map((h) => ({ ...h, ketuk: pad(h.ketuk), suara: h.suara && pad(h.suara) })), menang: s.menang });
test(`uji silang ${SILANG} permainan acak 5 sampai 15 orang dengan inti.js: ketukan sah, alasan tolak, hasil tiap fase, pemenang`, async () => {
  const hit = { tutup: 0, tolak: 0, undian: 0, pergi: 0, kunci: 0, pahit: 0, cakar: 0, batal: 0, ikut: 0, iseng: 0, dua: 0 };
  for (let g = MULAI; g < MULAI + SILANG; g++) {
    const n = 5 + g % 11, r = acak(500 + g); let s = I.buat(I.bagi(n, r));
    while (s.fase !== "tamat") {
      if (s.fase === "malam" || s.fase === "pilih") {
        const tuju = s.fase === "pilih" && r() < .7 ? Math.floor(r() * n) : null; // sering kompak, supaya ada yang benar-benar pulang
        for (let p = 0; p < n; p++) {
          if (r() < .12) continue;
          for (let coba = 0; coba < 3; coba++) { const t = tuju !== null && coba === 0 ? tuju : Math.floor(r() * (n + 2)) - 1, a = I.boleh(s, p, t); if (coba === 0 || a === null) assert.equal(await nilai("select py__boleh(jsonb_populate_record(null::py_games, $1), $2, $3)", keSql(s), p, t), a, JSON.stringify([s.fase, p, t])); hit.tolak += !!a; if (!a) { I.ketuk(s, p, t); break; } }
        }
        if (r() < .15) { const p = Math.floor(r() * n); if (s.hidup[p]) { s.hidup[p] = false; s.pilih[p] = null; hit.pergi++; } } // keluar di tengah fase, padahal mungkin sudah ditunjuk orang
      }
      assert.equal(await nilai("select py__lengkap(jsonb_populate_record(null::py_games, $1))", keSql(s)), I.lengkap(s));
      const h = await nilai("select to_jsonb(py__tutup(jsonb_populate_record(null::py_games, $1)))", keSql(s)); let j;
      if (s.fase === "malam") { // undian seri: hasil server harus salah satu hasil yang mungkin di inti.js
        const mungkin = new Set(); for (let i = 0; i < 15; i++) { const x = I.tutup(structuredClone(s), () => (i + .5) / 15), y = x.riwayat.at(-1).sasaran; mungkin.add(y); if (y === h.riwayat.at(-1).sasaran) j = x; }
        assert.ok(j, "undian di antara pilihan mereka"); hit.undian += mungkin.size > 1; s = j;
      } else I.tutup(s);
      hit.tutup++; const b = keSql(s), l = s.riwayat.at(-1); for (const k of Object.keys(b)) assert.deepEqual(h[k], b[k], `permainan ${g} ${k}`);
      if (h.fase === "pagi") { hit.kunci += l.kunci !== null; hit.pahit += l.pahit !== null; hit.dua += l.korban.length > 1; hit.cakar += l.korban.includes(s.peran.indexOf(Q)) && l.korban.includes(l.cakar); } if (h.fase === "putusan") { hit.batal += l.batal !== null; hit.ikut += l.ikut !== null; }
    }
    hit.iseng += I.iseng(s) !== null;
  }
  console.log("uji silang:", JSON.stringify(hit)); if (SILANG > 50) for (const [k, x] of Object.entries(hit)) assert.ok(x > 0, k + " belum pernah terjadi");
});
test("aturan per jumlah orang dan pembagian peran di server sama dengan inti.js, urutannya acak", async () => {
  const lihatan = new Set();
  for (let n = 5; n <= 15; n++) {
    assert.deepEqual(await nilai("select to_jsonb(py__aturan($1::int))", n), I.ATURAN[n]);
    for (let i = 0; i < 20; i++) { const p = await nilai("select to_jsonb(py__bagi(array(select generate_series(0, $1::int - 1))))", n); lihatan.add(p.join()); assert.deepEqual(p.slice(0, n).sort(), I.bagi(n, acak(i)).sort()); assert.ok(p.slice(n).every((x) => x === null)); }
  }
  assert.ok(lihatan.size > 170);
});

/* ---------- ruang ---------- */
test("buat, masuk, orang ke-16 ditolak, kurang dari 5 belum bisa mulai, masuk ulang tidak menggandakan kursi", async () => {
  const r = await ruang(4, false); assert.match(r.kode, /^[A-HJ-NP-Z2-9]{5}$/);
  await assert.rejects(rpc(M[0], "py_ruang_mulai", r.id), /5 orang/); await assert.rejects(rpc(M[1], "py_ruang_mulai", r.id), /tuan rumah/);
  for (let i = 4; i < 15; i++) await rpc(M[i], "py_ruang_masuk", r.kode);
  assert.equal((await rpc(M[1], "py_ruang_masuk", " " + r.kode.toLowerCase())).kursi.length, 15);
  await assert.rejects(rpc(M[15], "py_ruang_masuk", r.kode), /penuh/); await assert.rejects(rpc(M[15], "py_ruang_masuk", "ZZZZZ"), /tidak ditemukan/); await assert.rejects(rpc(M[15], "py_ruang_masuk", null), /tidak ditemukan/);
  await rpc(M[0], "py_ruang_mulai", r.id); await assert.rejects(rpc(M[0], "py_ruang_mulai", r.id), /sudah mulai/); await rpc(M[14], "py_ruang_keluar", r.id);
  await assert.rejects(rpc(M[15], "py_ruang_masuk", r.kode), /sudah mulai/); await assert.rejects(rpc(M[1], "py_ruang_buat"), /masih main/);
});
test("kursi yang bolong di lobi tidak merusak permainan", async () => {
  const r = await ruang(7, false); await rpc(M[0], "py_ruang_keluar", r.id); await rpc(M[3], "py_ruang_keluar", r.id);
  assert.equal((await lihat(M[1], r.id)).ruang.tuan, true, "tuan pindah"); await rpc(M[1], "py_ruang_mulai", r.id);
  const g = await game(r.id); assert.equal(g.n, 5); assert.deepEqual([g.peran[0], g.hidup[0], g.peran[3]], [null, null, null]); assert.equal(g.peran.filter((x) => x === P).length, 1);
  await susun(r.id, [null, P, U, null, C, J, O], "malam"); await db.query("update py_games set hidup = $2 where room_id = $1", [r.id, pad([null, true, true, null, true, true, true])]);
  assert.equal((await ketuk(1, r.id, 3)).alasan, "sasaran", "kursi kosong bukan sasaran");
  for (const [i, t] of [[1, 2], [2, 1], [4, 1], [5, 4], [6, 1]]) assert.equal((await ketuk(i, r.id, t)).alasan, undefined);
  assert.equal((await game(r.id)).fase, "pagi");
});
test("tuan rumah melepas kursi: bebas di lobi, saat main hanya yang sudah lama hilang", async () => {
  const r = await ruang(6, false); await assert.rejects(rpc(M[1], "py_kursi_lepas", r.id, 2), /tuan rumah/);
  assert.equal((await rpc(M[0], "py_kursi_lepas", r.id, 5)).kursi.length, 5); assert.equal((await lihat(M[5], r.id)).ruang.status, "batal"); await rpc(M[5], "py_ruang_masuk", r.kode);
  await rpc(M[0], "py_ruang_mulai", r.id); await assert.rejects(rpc(M[0], "py_kursi_lepas", r.id, 2), /masih tersambung/); await assert.rejects(rpc(M[0], "py_kursi_lepas", r.id, 0), /kursi/i);
  await db.query("update py_seats set dilihat = now() - interval '1 minute' where seat = 2"); assert.equal((await lihat(M[0], r.id)).kursi[2].ada, false);
  await susun(r.id, [P, S, U, C, J, O], "debat"); const v = await rpc(M[0], "py_kursi_lepas", r.id, 2); assert.equal(v.kursi[2].pulang, true); assert.equal(v.kursi[2].nama, "Orang 2"); assert.equal(v.ruang.status, "main");
});
test("keluar di tengah main: dianggap pulang; penyusup terakhir pergi = kedai menang; semua pergi = ruang hilang", async () => {
  const r = await ruang(6); await susun(r.id, [U, P, G, C, J, O]); await rpc(M[0], "py_ruang_keluar", r.id);
  let v = await lihat(M[1], r.id); assert.equal(v.ruang.tuan, true, "tuan pindah"); assert.equal(v.kursi[0].pulang, true); assert.equal(v.ruang.status, "main");
  await rpc(M[1], "py_ruang_keluar", r.id); assert.equal((await lihat(M[3], r.id)).ruang.status, "main"); await rpc(M[2], "py_ruang_keluar", r.id);
  v = await lihat(M[3], r.id); assert.equal(v.ruang.status, "selesai"); assert.equal(v.main.menang, "kedai"); assert.equal(v.kursi[1].nama, "Orang 1");
  for (const i of [3, 4, 5]) await rpc(M[i], "py_ruang_keluar", r.id); assert.equal(await nilai("select count(*)::int from py_rooms"), 0);
});
test("yang pergi adalah orang terakhir yang belum mengetuk: malam langsung berakhir", async () => {
  const r = await ruang(7); await susun(r.id, [P, S, C, J, U, O, B]); for (const [i, t] of [[0, 5], [1, 5], [2, 0], [3, 4], [4, 0], [5, 0]]) await ketuk(i, r.id, t);
  assert.equal((await game(r.id)).fase, "malam"); await rpc(M[6], "py_ruang_keluar", r.id); assert.equal((await game(r.id)).hidup[5], false);
});
test("tuan rumah lama hilang: perannya pindah saat fase berganti", async () => {
  const r = await ruang(5); await db.query("update py_seats set dilihat = now() - interval '2 minutes' where seat in (0, 1)"); await habis(r.id);
  assert.equal((await lihat(M[2], r.id)).ruang.tuan, true);
});
test("akun dihapus: kursinya diam, ruang tidak rusak; ruang basi dibersihkan", async () => {
  const x = await member("628120000999", "Pergi"), r = await ruang(5, false); await rpc(x, "py_ruang_masuk", r.kode); await rpc(M[0], "py_ruang_mulai", r.id);
  await db.query("delete from auth.users where id = $1", [x]); let v = await lihat(M[0], r.id); assert.equal(v.kursi[5].ada, false); await rpc(M[0], "py_kursi_lepas", r.id, 5);
  await db.query("update py_rooms set updated_at = now() - interval '3 hours'"); await rpc(M[8], "py_ruang_buat"); assert.equal(await nilai("select count(*)::int from py_rooms"), 1);
});

/* ---------- jalannya permainan ---------- */
test("bagi peran selesai saat semua siap atau 40 detik; siap tidak terlihat orang lain", async () => {
  const r = await ruang(5), v = await lihat(M[4], r.id); assert.equal(v.main.fase, "peran"); assert.ok(v.main.sisa_ms > 38000 && v.main.sisa_ms <= 43000);
  for (let i = 0; i < 4; i++) { const w = await rpc(M[i], "py_siap", r.id, v.main.no); assert.equal(w.main.siapku, true); assert.equal(w.main.siap, null); }
  assert.deepEqual(await lihat(M[4], r.id, v.ruang.versi), { sama: true });
  assert.equal((await rpc(M[4], "py_siap", r.id, v.main.no)).main.fase, "malam");
});
test("fase salah, nomor basi, ketukan ganda, orang luar", async () => {
  const r = await ruang(6), no = (await game(r.id)).no;
  assert.equal((await rpc(M[0], "py_ketuk", r.id, no, 1)).alasan, "fase"); await susun(r.id, [P, S, C, J, U, O]);
  assert.equal((await rpc(M[0], "py_ketuk", r.id, no, 4)).basi, true); assert.equal((await ketuk(0, r.id, 4)).main.pilihku, 4);
  assert.equal((await ketuk(0, r.id, 5)).alasan, "sudah"); assert.equal((await game(r.id)).pilih[0], 4);
  for (const t of [99, 15, null, -5, 2147483647]) assert.equal((await ketuk(2, r.id, t)).alasan, "sasaran", String(t));
  assert.equal((await ketuk(9, r.id, 1)).ruang.status, "batal"); assert.equal((await rpc(M[2], "py_siap", r.id, (await game(r.id)).no)).alasan, "fase");
  await susun(r.id, [P, S, C, J, U, O], "debat"); assert.equal((await ketuk(4, r.id, 1)).alasan, "fase");
});
test("malam habis waktu: yang tidak mengetuk tidak bertindak, permainan tetap jalan", async () => {
  const r = await ruang(5); await susun(r.id, [P, C, J, U, B]); await ketuk(3, r.id, 0); await habis(r.id);
  const v = await lihat(M[1], r.id); assert.equal(v.main.fase, "pagi"); assert.deepEqual(v.main.kabar.at(-1).korban, []); assert.ok(v.kursi.every((k) => !k.pulang));
  assert.equal((await lihat(M[1], r.id)).main.no, v.main.no, "satu fase per batas waktu");
});
test("debat: mayoritas siap memajukan, tuan menambah paling banyak 3 menit dan bisa mempercepat", async () => {
  const r = await ruang(6); await susun(r.id, [P, S, C, J, U, O], "debat"); const no = (await game(r.id)).no;
  for (let i = 0; i < 4; i++) await rpc(M[0], "py_tuan", r.id, no, "tambah"); const v = await lihat(M[1], r.id); assert.ok(v.main.sisa_ms > 220000 && v.main.sisa_ms <= 225000); assert.equal(v.main.tambah, 3);
  await assert.rejects(rpc(M[1], "py_tuan", r.id, no, "lanjut"), /tuan rumah/); await assert.rejects(rpc(M[0], "py_tuan", r.id, no, "ngawur"), /Pilihan/);
  for (let i = 0; i < 3; i++) await rpc(M[i], "py_siap", r.id, no); assert.equal((await rpc(M[0], "py_siap", r.id, no)).main.siap, 3, "ketukan ganda dihitung sekali");
  assert.equal((await rpc(M[3], "py_siap", r.id, no)).main.fase, "pilih"); assert.equal((await rpc(M[0], "py_tuan", r.id, no, "lanjut")).basi, true);
  await rpc(M[0], "py_tuan", r.id, no + 1, "lanjut"); assert.equal((await game(r.id)).fase, "pilih", "memilih dan malam tidak bisa dipercepat");
});
test("suara rahasia sampai dibuka bersamaan; seri = tidak ada yang pulang; yang pulang tidak ikut memilih", async () => {
  const r = await ruang(6); await susun(r.id, [P, S, C, J, U, O], "pilih"); const v = await lihat(M[5], r.id);
  for (const [i, t] of [[0, 4], [1, 4], [2, 0], [3, 0], [4, -1]]) await ketuk(i, r.id, t);
  assert.deepEqual(await lihat(M[5], r.id, v.ruang.versi), { sama: true }); assert.deepEqual((await lihat(M[5], r.id)).main.kabar, v.main.kabar);
  const w = await ketuk(5, r.id, -1); assert.equal(w.main.fase, "putusan"); assert.deepEqual(w.main.kabar.at(-1).suara.slice(0, 6), [4, 4, 0, 0, -1, -1]); assert.equal(w.main.kabar.at(-1).pulang, null);
  await susun(r.id, [P, S, C, J, U, O], "pilih"); await db.query("update py_games set hidup[6] = false"); assert.equal((await ketuk(5, r.id, 0)).alasan, "pulang");
});
test("tamat: semua peran dan malam dibuka; main lagi kembali ke lobi tanpa yang sudah pergi; tuan bisa mengakhiri", async () => {
  const r = await ruang(6); await susun(r.id, [P, U, C, J, O, B], "pilih"); for (const [i, t] of [[0, 1], [1, 0], [2, 0], [3, 0], [4, 0]]) await ketuk(i, r.id, t); const v = await ketuk(5, r.id, 0);
  assert.equal(v.main.menang, "kedai"); assert.deepEqual(v.buka.peran.slice(0, 6), [P, U, C, J, O, B]); assert.equal(v.buka.riwayat.length, 1); assert.equal(v.main.sisa_ms, null);
  await rpc(M[4], "py_ruang_keluar", r.id); assert.equal((await lihat(M[1], r.id)).kursi.length, 6, "nama tetap ada di ringkasan");
  await assert.rejects(rpc(M[1], "py_lagi", r.id), /tuan rumah/); const w = await rpc(M[0], "py_lagi", r.id); assert.equal(w.ruang.status, "lobi"); assert.equal(w.kursi.length, 5); assert.equal(w.buka, undefined); assert.equal(w.main, null);
  await rpc(M[15], "py_ruang_masuk", r.kode); await rpc(M[0], "py_ruang_mulai", r.id); const g = await game(r.id); assert.equal(g.ke, 2); assert.ok(g.no > v.main.no);
  const x = await rpc(M[0], "py_tuan", r.id, g.no, "akhiri"); assert.equal(x.ruang.status, "selesai"); assert.equal(x.main.menang, null); assert.ok(x.buka);
});
test("reaksi: 4 pilihan, jeda 3 detik, tidak boleh saat malam, memilih, atau bagi peran", async () => {
  const r = await ruang(5); assert.equal(await rpc(M[1], "py_reaksi", r.id, 1), false); await susun(r.id, [P, C, J, U, B], "debat");
  assert.equal(await rpc(M[1], "py_reaksi", r.id, 2), true); assert.equal(await rpc(M[1], "py_reaksi", r.id, 1), false); for (const x of [-1, 4, null]) assert.equal(await rpc(M[2], "py_reaksi", r.id, x), false);
  assert.equal(await rpc(M[9], "py_reaksi", r.id, 1), false); assert.equal((await lihat(M[0], r.id)).kursi[1].reaksi.nomor, 2);
  for (const f of ["malam", "pilih"]) { await susun(r.id, [P, C, J, U, B], f); assert.equal(await rpc(M[3], "py_reaksi", r.id, 1), false); }
});

/* ---------- kebocoran ---------- */
const bersih = (v) => { const x = structuredClone(v); delete x.ruang?.id; delete x.ruang?.kode; delete x.ruang?.versi; if (x.main) { delete x.main.sisa_ms; delete x.main.no; } return x; };
// Dua dunia: dua pembagian peran (dan ketukan rahasia) yang berbeda, tetapi kabar terbuka dan rahasia sendiri si pengamat sama.
// Pasangannya dicari dengan inti.js, lalu dimainkan di server: jawaban untuk pengamat harus sama persis di setiap langkah. Diulang untuk 13 peran pengamat.
const PENUH = [P, P, S, G, C, J, R, K, B, Q, U, O, W, W, T], AKU = 7, tandaBersih = (s) => { const v = I.tampil(s, AKU, []); delete v.buka; return JSON.stringify([s.menang, v.main, v.rahasia]); };
function duaDunia(peranku, benih) {
  const r = acak(benih), kelompok = new Map(), suara = (s, p) => p === AKU ? 3 : [3, 3, 3, 4, -1][p % 5] === p ? 2 : [3, 3, 3, 4, -1][p % 5], ketukanku = [2, 5];
  const kumpul = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (let coba = 0; coba < 60000; coba++) {
    const lain = [...PENUH]; lain.splice(lain.indexOf(peranku), 1); kumpul(lain); lain.splice(AKU, 0, peranku);
    const s = I.buat(lain), malam = [], tanda = []; s.fase = "malam"; s.hari = 2; let batal = false;
    for (let m = 0; m < 2 && !batal; m++) {
      const urut = kumpul([...Array(15).keys()]).filter((p) => p !== AKU && s.hidup[p]), diam = Math.max(...urut), langkah = [];
      const t0 = s.hidup[AKU] && I.boleh(s, AKU, ketukanku[m]) === null ? ketukanku[m] : -1; I.ketuk(s, AKU, t0); // -1 = pilihan pengamat yang selalu sah
      for (const p of urut) if (p !== diam) { const t = Math.floor(r() * 16) - 1; if (I.ketuk(s, p, t) === null) langkah.push([p, t]); }
      malam.push([t0, langkah]); I.tutup(s, () => 0); tanda.push(tandaBersih(s));
      const h = s.riwayat.at(-1); if (s.fase === "tamat") { batal = true; break; }
      const c = {}; h.ketuk.forEach((t, p) => { if (I.jahat(s.peran[p]) && p !== h.kunci && t !== null && t >= 0) c[t] = (c[t] || 0) + 1; }); const mx = Math.max(0, ...Object.values(c)); if (Object.values(c).filter((x) => x === mx).length > 1) { batal = true; break; } // tanpa undian
      if (m === 0) { s.fase = "pilih"; for (let p = 0; p < 15; p++) if (s.hidup[p]) { const t = suara(s, p); I.ketuk(s, p, t >= 0 && !s.hidup[t] ? -1 : t); } malam.push([...s.pilih]); I.tutup(s); tanda.push(tandaBersih(s)); if (s.fase === "tamat") batal = true; else { s.fase = "malam"; s.hari = 3; } }
    }
    if (batal) continue; const k = JSON.stringify([tanda, malam[0][0], malam[2][0]]), ada = kelompok.get(k), w = { peran: lain, malam };
    if (ada && ada.peran.filter((x, i) => x !== lain[i]).length >= 4) return [ada, w]; if (!ada) kelompok.set(k, w);
  }
  throw new Error("pasangan dunia tidak ketemu untuk peran " + peranku);
}
test("dua dunia untuk 13 peran pengamat: jawaban, versi, dan ukurannya sama persis; ketukan orang lain tidak pernah terlihat", async () => {
  let banding = 0, ketukan = 0;
  const jejak = async ({ peran, malam }) => {
    await db.exec("delete from py_rooms"); const r = await ruang(15), t = []; await susun(r.id, peran, "malam", 2); const v0 = (await lihat(M[AKU], r.id)).ruang.versi;
    const potret = async () => { const v = await lihat(M[AKU], r.id), w = await lihat(M[AKU], r.id, v.ruang.versi); return JSON.stringify([bersih(v), v.ruang.versi - v0, w, JSON.stringify(v).length - String(v.main.sisa_ms).length]); };
    const main = async ([t0, langkah]) => {
      if ((await game(r.id)).hidup[AKU]) assert.equal((await ketuk(AKU, r.id, t0)).alasan, undefined); const awal = await potret(); t.push(awal);
      for (const [i, x] of langkah) { assert.equal((await ketuk(i, r.id, x)).alasan, undefined); ketukan++; } assert.ok((await ketuk(langkah[0][0], r.id, 0)).alasan); assert.equal(await potret(), awal, "ketukan orang lain terlihat");
      await habis(r.id); t.push(await potret());
    };
    await main(malam[0]); await habis(r.id); t.push(await potret()); await habis(r.id); t.push(await potret()); assert.equal((await game(r.id)).fase, "pilih");
    for (let i = 0; i < 15; i++) if (malam[1][i] !== null && (await game(r.id)).fase === "pilih") await ketuk(i, r.id, malam[1][i]);
    t.push(await potret()); await habis(r.id); t.push(await potret()); await main(malam[2]); return t;
  };
  for (let p = 1; p <= 13; p++) { const [x, y] = duaDunia(p, 900 + p), a = await jejak(x), b = await jejak(y); assert.equal(a.length, b.length); a.forEach((z, i) => assert.equal(z, b[i], `peran ${p} langkah ${i}`)); banding += a.length; assert.ok(!a.some((z) => z.includes('"buka"'))); }
  console.log("dua dunia:", JSON.stringify({ peran: 13, banding, ketukan }));
});
test("ukuran jawaban sama untuk semua peran, sebelum dan sesudah mengetuk apa pun, juga dengan catatan 9 malam", async () => {
  const r = await ruang(15), hari = (h) => ({ hari: h, ketuk: pad([]), kunci: 5, jaga: 11, sasaran: 12, pahit: 13, cicip: { kursi: 14, penyusup: false }, ronda: { kursi: 14, ke: 13 }, cakar: 12, korban: [], suara: null, pulang: null, batal: null, ikut: null }), ukur = new Set();
  for (let p = 1; p <= 13; p++) {
    const lain = [...PENUH]; lain.splice(lain.indexOf(p), 1); lain.splice(5, 0, p); await susun(r.id, lain, "malam", 10); await db.query("update py_games set riwayat = $2 where room_id = $1", [r.id, JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9].map(hari))]);
    for (const t of [null, -1, 3, 12]) { await db.query("update py_games set pilih[6] = $2 where room_id = $1", [r.id, t]); const v = await nilai("select py__view($1, $2)::text", r.id, M[5]); assert.ok(JSON.parse(v).rahasia.isi.length > 50); ukur.add(v.replace(/"(sisa_ms|no|versi)": \d+/g, "").length); }
  }
  assert.equal(ukur.size, 1, [...ukur].join());
});
test("Lewati di malam hari: diterima untuk semua peran dengan jawaban yang sama bentuknya", async () => {
  const r = await ruang(15); await susun(r.id, PENUH); for (let i = 0; i < 14; i++) { const v = await ketuk(i, r.id, -1); assert.deepEqual([v.alasan, v.basi, v.main.pilihku, v.main.fase], [undefined, undefined, -1, "malam"]); }
  const v = await ketuk(14, r.id, -1); assert.deepEqual([v.main.fase, v.main.kabar.at(-1).korban], ["pagi", []]); assert.equal((await game(r.id)).riwayat[0].pahit, null, "teh pahit masih tersimpan");
});
test("rahasia sendiri di server: kubu penyusup dan kembar tahu temannya, hasil baru datang pagi, yang dikunci diberi tahu", async () => {
  const r = await ruang(15); await susun(r.id, PENUH); const rh = async (i) => { const x = (await lihat(M[i], r.id)).rahasia; delete x.isi; return x; }, dasar = { teman: [], cicip: [], ronda: [], jaga: null, pahit: null, cakar: null, terkunci: false };
  assert.deepEqual(await rh(2), { ...dasar, peran: S, teman: [0, 1, 3] }); assert.deepEqual(await rh(12), { ...dasar, peran: W, teman: [13] }); assert.deepEqual(await rh(14), { ...dasar, peran: T });
  for (const [i, t] of [[0, 10], [1, 10], [2, 10], [3, 11], [4, 2], [5, 11], [6, 0], [7, 12], [8, 13], [9, 14]]) assert.equal((await ketuk(i, r.id, t)).alasan, undefined);
  assert.deepEqual(await rh(4), { ...dasar, peran: C }, "hasil baru datang pagi hari"); await habis(r.id); const v = await lihat(M[0], r.id); assert.deepEqual(v.main.kabar[0], { hari: 2, korban: [10, 13], suara: null, pulang: null, batal: null, ikut: null });
  assert.deepEqual(await rh(4), { ...dasar, peran: C, cicip: [{ hari: 2, kursi: 2, penyusup: false }] }); assert.deepEqual(await rh(5), { ...dasar, peran: J, jaga: 11 }); assert.deepEqual(await rh(6), { ...dasar, peran: R, ronda: [{ hari: 2, kursi: 0, ke: 10 }] });
  assert.deepEqual(await rh(7), { ...dasar, peran: K }); assert.deepEqual(await rh(8), { ...dasar, peran: B, pahit: 13 }); assert.deepEqual(await rh(9), { ...dasar, peran: Q, cakar: 14 }); assert.deepEqual(await rh(12), { ...dasar, peran: W, teman: [13], terkunci: true });
});
test("Pemilik Kedai ketahuan lewat kabar, Kucing membawa orang, dan keluar sendiri tidak memicu cakaran", async () => {
  const r = await ruang(15); await susun(r.id, PENUH, "pilih"); for (let i = 0; i < 15; i++) await ketuk(i, r.id, i === 11 ? -1 : 11); let v = await lihat(M[14], r.id); assert.deepEqual([v.main.fase, v.main.kabar.at(-1).batal, v.kursi[11].pulang], ["putusan", 11, false]);
  await susun(r.id, PENUH); await ketuk(9, r.id, 14); await habis(r.id); await lihat(M[0], r.id); await db.query("update py_games set fase = 'pilih'"); await rpc(M[9], "py_ruang_keluar", r.id); const g = await game(r.id); assert.deepEqual([g.hidup[9], g.hidup[14]], [false, true]);
});
const keInti = (G, n) => ({ n, peran: G.peran.slice(0, n), hidup: G.hidup.slice(0, n), fase: G.fase, hari: G.hari, pilih: G.pilih.slice(0, n), riwayat: G.riwayat });
const KUNCI = { v: ["aku", "alasan", "basi", "buka", "kursi", "main", "rahasia", "ruang"], main: ["fase", "hari", "hidup", "kabar", "ke", "menang", "n", "no", "pilihku", "siap", "siapku", "sisa_ms", "tambah"], kursi: ["ada", "aku", "kursi", "nama", "pulang", "reaksi", "tuan"], kabar: ["batal", "hari", "ikut", "korban", "pulang", "suara"] };
test(`${PERMAINAN} permainan bot 5 sampai 15 orang lewat fungsi publik sampai tamat; tiap jawaban diperiksa`, async () => {
  const menang = { kedai: 0, penyusup: 0, iseng: 0 }, lama = [], ukuran = {}; let periksa = 0, panggil = 0;
  for (let g = MULAI; g < MULAI + PERMAINAN; g++) {
    const n = 5 + g % 11, a = acak(g + 77), r = await ruang(n), o = { otak: null };
    const cek = (v, i, G) => {
      periksa++; assert.ok(Object.keys(v).every((k) => KUNCI.v.includes(k))); assert.deepEqual(Object.keys(v.main).sort(), KUNCI.main); v.kursi.forEach((k) => assert.deepEqual(Object.keys(k).sort(), KUNCI.kursi)); v.main.kabar.forEach((k) => assert.deepEqual(Object.keys(k).sort(), KUNCI.kabar));
      assert.equal("buka" in v, G.fase === "tamat"); const { isi: _, ...rh } = v.rahasia; assert.deepEqual(rh, I.tampil(keInti(G, n), i, []).rahasia); // persis yang boleh diketahui kursi ini
      if (G.fase === "pilih") assert.ok(v.main.kabar.every((k) => k.hari < G.hari || k.suara === null));
    };
    for (let langkah = 0; ; langkah++) {
      assert.ok(langkah < 80, "permainan berhenti maju"); const v0 = await lihat(M[langkah % n], r.id), G = await game(r.id), s = keInti(G, n); o.otak ||= I.otak(s);
      cek(v0, langkah % n, G); panggil++;
      if (G.fase === "tamat") { menang[G.menang]++; menang.iseng += I.iseng(s) !== null; ukuran[n] = (ukuran[n] || 0) + 1; const p = s.peran.filter((x, i) => I.jahat(x) && s.hidup[i]).length, k = s.hidup.filter(Boolean).length - p; assert.equal(G.menang, p === 0 ? "kedai" : "penyusup"); assert.ok(p === 0 || p >= k || G.hari >= 10); break; }
      if (G.fase === "debat") I.botDebat(s, o.otak, a);
      if (G.fase === "malam" || G.fase === "pilih") { for (let p = 0; p < n; p++) if (s.hidup[p] && a() > .06) { const t = (G.fase === "malam" ? I.botMalam : I.botPilih)(s, o.otak, p, a), t0 = performance.now(), v = await rpc(M[p], "py_ketuk", r.id, G.no, t); lama.push(performance.now() - t0); panggil++; assert.equal(v.alasan, undefined); cek(v, p, await game(r.id)); } if ((await game(r.id)).no === G.no) await habis(r.id); }
      else await habis(r.id);
    }
    await db.exec("delete from py_rooms");
  }
  lama.sort((x, y) => x - y); console.log("permainan bot:", JSON.stringify({ menang, ukuran, periksa, panggil, ms_tengah: +lama[lama.length >> 1].toFixed(1), ms_p95: +lama[Math.floor(lama.length * .95)].toFixed(1) }));
});

/* ---------- hak akses, pasang, batal ---------- */
test("hak akses: tamu ditolak semua, tabel tertutup, hanya fungsi publik yang diharapkan", async () => {
  const PUBLIK = ["py_keadaan", "py_ketuk", "py_kursi_lepas", "py_lagi", "py_me", "py_reaksi", "py_ruang_buat", "py_ruang_keluar", "py_ruang_masuk", "py_ruang_mulai", "py_siap", "py_tuan"];
  await assert.rejects(sebagai("anon", null, "py_me"), /permission denied/); await assert.rejects(rpc("00000000-0000-4000-8000-000000000001", "py_me"), /Masuk sebagai member/); await assert.rejects(rpc(null, "py_ruang_buat"), /Masuk sebagai member/);
  const f = await isi("select p.proname n, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') t, p.prosecdef d, p.proconfig::text c from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'py\\_%'");
  assert.deepEqual(f.filter((x) => x.a).map((x) => x.n).sort(), PUBLIK); assert.deepEqual(f.filter((x) => x.d).map((x) => x.n).sort(), PUBLIK); assert.ok(!f.some((x) => x.t)); assert.ok(f.every((x) => /search_path=public/.test(x.c)));
  for (const t of ["py_rooms", "py_seats", "py_games"]) for (const p of ["anon", "authenticated"]) for (const h of ["select", "insert", "update", "delete"]) assert.equal(await nilai("select has_table_privilege($1, $2, $3)", p, "public." + t, h), false);
  assert.equal(await nilai("select count(*)::int from pg_class where relname in ('py_rooms','py_seats','py_games') and relrowsecurity"), 3); assert.equal(await nilai("select count(*)::int from pg_policies where tablename like 'py\\_%'"), 0);
  await db.query("insert into mj_blocks(member_id, reason) values ($1, 'uji')", [M[4]]); await assert.rejects(rpc(M[4], "py_me"), /dihentikan/); await db.exec("delete from mj_blocks");
});
test("pasang ulang aman, batal bersih, pasang lagi; jr_* dan yang lain tidak tersentuh", async () => {
  const cap = () => nilai("select md5(string_agg(x, '|' order by x)) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') x from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 'py\\_%' union all select c.relname || coalesce(c.relacl::text, '') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname not like 'py\\_%' and c.relkind in ('r','S','v')) z");
  const awal = await cap(), jr = (await rpc(M[11], "jr_ruang_buat", 3)).ruang.id, r = await ruang(5);
  await db.exec(baca("kolam/penyusup/online.sql")); assert.equal((await lihat(M[0], r.id)).ruang.status, "main"); assert.equal(await cap(), awal);
  for (let i = 0; i < 2; i++) await db.exec(baca("kolam/penyusup/batal-online.sql"));
  assert.equal(await nilai("select (select count(*) from pg_proc where proname like 'py\\_%')::int + (select count(*) from pg_class where relname like 'py\\_%')::int + (select count(*) from pg_type where typname like 'py\\_%')::int"), 0); assert.equal(await cap(), awal);
  assert.equal((await rpc(M[11], "jr_keadaan", jr, 0)).ruang.status, "lobi"); await db.exec(baca("kolam/penyusup/online.sql")); assert.equal((await rpc(M[0], "py_me")).ruang, null);
});
