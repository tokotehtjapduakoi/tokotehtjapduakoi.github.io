// Nota cepat untuk member yang datang lagi (kasir/nota-member.sql): sebut 4 huruf email atau scan kartu Kolam. PGlite, database asli tidak disentuh.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, existsSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

const akar = new URL("../", import.meta.url), baca = (f) => readFileSync(new URL(f, akar), "utf8");
const BERKAS = [...baca("_uji/db.py").matchAll(/AKAR((?: \/ "[^"]+")+)/g)].map((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).join("/")).filter((f) => f.endsWith(".sql"));
let db, bos, ani, budi, m1, m2, m3, m4, tanpa, varian, metode;
const HP = "a".repeat(32), AB = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const klaim = (sub, aal = "aal1") => ({ sub, role: "authenticated", aal, session_id: "00000000-0000-4000-8000-000000000001" });
const sbg = (k, q, ...p) => db.transaction(async (tx) => { await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(k)]); await tx.exec("set local role " + k.role); return (await tx.query(q, p)).rows; });
const satu = async (u, q, ...p) => Object.values((await sbg(typeof u === "string" ? klaim(u) : u, q, ...p))[0])[0];
const galat = (u, q, ...p) => satu(u, q, ...p).then(() => "ok", (e) => e.message);
const orang = async (email, peran) => { const id = (await db.query("insert into auth.users(email) values ($1) returning id", [email])).rows[0].id; if (peran) await db.query("insert into kk_staff(user_id, role, name) values ($1, $2, $3)", [id, peran, email.split("@")[0]]); return id; };
const member = async (email, nama, wa) => { const id = await orang(email || randomUUID() + "@uji.id"); await db.query("insert into kk_members(user_id, phone, nickname, nama_lengkap, email) values ($1, $2, $3, $4, $5)", [id, wa || null, nama.split(" ")[0], nama, email]); return id; };
const cari = (t, u = ani) => satu(u, "select pos_member_cari($1)", t), scan = (k, u = ani) => satu(u, "select pos_member_scan($1)", k), kartu = (u) => satu(u, "select kk_kartu_buat()"), kolam = (u) => satu(u, "select kk_nota_menunggu()");
async function lunas(tiket, lain = {}, u = ani) {
  const id = randomUUID(), foto = `${u}/${id}.jpg`, kode = Array.from({ length: 10 }, () => AB[Math.floor(Math.random() * 31)]).join("");
  await db.query("insert into storage.objects(bucket_id, name) values ('bukti', $1)", [foto]);
  const p = { id, device: HP, client_at: new Date().toISOString(), offline: false, lines: [{ variant_id: varian, qty: 1 }], method_id: metode, total: 15000, cash_received: 15000, photo_path: foto, code: kode, ...(tiket ? { member_tiket: tiket } : {}), ...lain };
  return { p, kode, id, r: await satu(u, "select pos_checkout_kirim($1)", JSON.stringify(p)) };
}
const jaga = async (u) => { await db.exec("update pos_shifts set closed_at = now() where closed_at is null"); await satu(u, "select pos_shift_open($1, 0)", HP); }; // satu toko satu shift
const antre = async (id) => (await db.query("select email, kode from pos_email_queue where nota_id = $1", [id])).rows[0];

const tidakTerbaca = async (isian) => {
  const bisa = (await db.query("select c.relname t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') and has_any_column_privilege('authenticated', c.oid, 'select')")).rows; // tabel mana pun yang boleh dibaca kasir
  for (const { t } of bisa) { const kol = (await db.query("select column_name c from information_schema.columns where table_schema = 'public' and table_name = $1 and has_column_privilege('authenticated', ('public.' || quote_ident($1))::regclass, column_name, 'select')", [t])).rows.map((x) => `"${x.c}"`).join(", ");
    const isi = await sbg(klaim(ani), `select ${kol} from "${t}"`).catch(() => []); assert.ok(!JSON.stringify(isi).includes(isian), "data member terbaca kasir di " + t); }
};

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } }); assert.ok(BERKAS.includes("kasir/nota-member.sql"), "terdaftar di db.py");
  for (const f of BERKAS) if (existsSync(new URL(f, akar))) try { await db.exec(baca(f)); } catch (e) { throw new Error(f + ": " + e.message); }
  await db.exec(baca("kasir/nota-member.sql")); // aman diulang
  await db.exec("update pos_masuk_setelan set nyala = false; create or replace function pos__shift_jalan() returns boolean language sql stable as 'select true'; update pos_settings set auto_close_hour = null, email_auto = true");
  bos = await orang("bos@uji.id", "pemilik"); ani = await orang("ani@uji.id", "kasir"); budi = await orang("budi@uji.id", "kasir");
  m1 = await member("rina.w7@contoh.id", "Rina Wulandari"); m2 = await member("rina_s@contoh.id", "Rina Astuti"); m3 = await member("dodo99@contoh.id", "Dodo"); tanpa = await member(null, "Sari Dewi", "6281200000001");
  varian = Number((await db.query("with i as (insert into pos_items(name, category, sort) values ('Teh Uji', 'Minuman', 1) returning id) insert into pos_variants(item_id, name, price) select id, 'SIZE M', 15000 from i returning id")).rows[0].id);
  metode = Number((await db.query("select id from pos_pay_methods where kind = 'tunai' and active limit 1")).rows[0].id);
  await db.query("insert into pos_devices(id, label, requested_by, approved_at) values ($1, 'uji', $2, now())", [HP, ani]);
  await jaga(ani);
});
beforeEach(() => db.exec("update pos_member_setelan set sebut = true, scan = true, maks_jam = 60, lama = null; delete from pos_member_tiket; delete from pos_member_kartu; delete from pos_member_nota; delete from pos_member_cek_log"));

test("bawaan mati; yang bukan staf dan yang belum disetujui ditolak", async () => {
  await db.exec("update pos_member_setelan set sebut = false, scan = false");
  assert.match(await galat(ani, "select pos_member_cari('rina')"), /dimatikan/); assert.match(await galat(ani, "select pos_member_scan('ABCDEF')"), /dimatikan/); assert.match(await galat(m1, "select kk_kartu_buat()"), /dimatikan/); assert.equal((await kolam(m1)).nyala, false);
  const baru = (await db.query("select column_default d from information_schema.columns where table_name = 'pos_member_setelan' and column_name in ('sebut', 'scan')")).rows; assert.deepEqual(baru.map((x) => x.d), ["false", "false"]);
  await db.exec("update pos_member_setelan set sebut = true, scan = true");
  for (const q of ["select pos_member_cari('rina')", "select pos_member_scan('ABCDEF')"]) assert.match(await galat(m1, q), /Khusus staf/);
  await db.exec("update pos_masuk_setelan set nyala = true"); for (const q of ["select pos_member_cari('rina')", "select pos_member_scan('ABCDEF')"]) assert.match(await galat(ani, q), /Khusus staf/); await db.exec("update pos_masuk_setelan set nyala = false");
  assert.match(await galat(ani, "select kk_kartu_buat()"), /member/i); assert.match(await galat({ role: "anon" }, "select pos_member_cari('rina')"), /permission denied/);
  for (const t of ["pos_member_setelan", "pos_member_tiket", "pos_member_kartu", "pos_member_nota"]) assert.match(await galat(ani, `select count(*) from ${t}`), /permission denied/, t);
});

test("cari: awal email saja, tersamar, tanpa email utuh atau id", async () => {
  const r = await cari("RINA"); assert.deepEqual(r.hasil.map((x) => [x.nama, x.samar]).sort(), [["Rina A.", "rina••••s@contoh.id"], ["Rina W.", "rina••••7@contoh.id"]]);
  const s = JSON.stringify(r); for (const x of ["rina.w7", "rina_s", "Wulandari", m1, m2]) assert.ok(!s.includes(x), x);
  assert.deepEqual((await cari("rina_")).hasil.map((x) => x.nama), ["Rina A."], "garis bawah huruf biasa"); assert.deepEqual((await cari("%ina")).hasil, []); assert.deepEqual((await cari("ulan")).hasil, [], "bukan dari tengah"); assert.deepEqual((await cari("rino")).hasil, []);
  assert.match(await galat(ani, "select pos_member_cari('rin')"), /4 huruf/); assert.match(await galat(ani, "select pos_member_cari('r@co')"), /4 huruf/);
  await member("rina.tiga@contoh.id", "Rina Tiga"); m4 = await member("rina.empat@contoh.id", "Rina Empat"); const b = await cari("rina"); assert.deepEqual([b.banyak, b.hasil], [true, []]);
  await db.query("delete from kk_members where nama_lengkap in ('Rina Tiga', 'Rina Empat')");
});

test("cari dibatasi per karyawan dan tercatat, tidak mengunci karyawan lain", async () => {
  await db.exec("update pos_member_setelan set maks_jam = 10"); for (let i = 0; i < 10; i++) await cari("rina");
  assert.match(await galat(ani, "select pos_member_cari('rina')"), /Terlalu banyak/); assert.equal((await cari("rina", budi)).hasil.length, 2);
  const s = await satu(klaim(bos, "aal2"), "select pos_member_atur()"); assert.deepEqual(s.hari_ini.map((x) => [x.nama, x.cari]), [["ani", 10], ["budi", 1]]);
});

test("sebut email: nota ke email member itu, tidak langsung masuk kartu, kasir tidak melihat emailnya", async () => {
  const t = (await cari("rina.")).hasil[0].tiket, n = await lunas(t); assert.equal(n.r.kirim, "email:antre"); assert.equal(n.r.member, "Rina W."); assert.ok(!JSON.stringify(n.r).includes("rina.w7"));
  assert.deepEqual(await antre(n.id), { email: "rina.w7@contoh.id", kode: n.kode }); assert.deepEqual((await kolam(m1)).nota, []);
  await tidakTerbaca("rina.w7");
  assert.equal((await satu(m2, "select kk_claim_code($1)", n.kode)).status, "wrong_phone"); assert.notEqual((await satu(m1, "select kk_claim_code($1)", n.kode)).status, "wrong_phone");
});

test("tiket: sekali pakai, milik kasir itu saja, habis 30 menit; Lunas tetap jadi", async () => {
  const t = (await cari("dodo")).hasil[0].tiket, x = (await jaga(budi), await lunas(t, {}, budi)); await jaga(ani); assert.equal(x.r.kirim, "member_habis"); assert.equal(await antre(x.id), undefined);
  const a = await lunas(t); assert.equal(a.r.kirim, "email:antre"); const ulang = await satu(ani, "select pos_checkout_kirim($1)", JSON.stringify(a.p)); assert.equal(ulang.kirim, "email:sudah", "kiriman ulang nota yang sama");
  const b = await lunas(t); assert.deepEqual([b.r.kirim, !!b.r.no], ["member_habis", true], "nota kedua tetap lunas");
  const u = (await cari("dodo")).hasil[0].tiket; await db.exec("update pos_member_tiket set habis = now() - interval '1 minute'"); assert.equal((await lunas(u)).r.kirim, "member_habis"); assert.equal((await lunas("ngawur")).r.kirim, "member_habis"); assert.equal((await lunas(randomUUID())).r.kirim, "member_habis");
  assert.equal(Number((await db.query("select count(*) n from pos_nota_lewat")).rows[0].n), 5, "tercatat tanpa email");
});

test("kartu: QR dan kode pendek sekali pakai, 2 menit, yang lama mati saat diganti", async () => {
  const k = await kartu(m1); assert.match(k.token, /^KOI:[0-9a-f]{32}$/); assert.match(k.kode, /^[A-HJKMNP-Z2-9]{6}$/); assert.equal(k.detik, 120);
  const isi = JSON.stringify((await db.query("select * from pos_member_kartu")).rows); assert.ok(!isi.includes(k.token.slice(4)) && !isi.includes(k.kode), "hanya sidiknya yang disimpan");
  const s = await scan(k.token); assert.deepEqual([s.ok, s.nama, s.samar], [true, "Rina W.", "rina••••7@contoh.id"]); assert.equal((await scan(k.token)).ok, false, "sekali pakai"); assert.equal((await scan(k.kode)).ok, false, "kodenya ikut habis");
  const a = await kartu(m1), b = await kartu(m1); assert.equal((await scan(a.token)).ok, false); assert.equal((await scan(b.kode.toLowerCase().replace(/(...)/, "$1 "))).ok, true, "huruf kecil dan spasi");
  const c = await kartu(m1); await db.exec("update pos_member_kartu set habis = now() - interval '1 second'"); assert.equal((await scan(c.token)).ok, false);
});

test("kode pendek yang ditebak dikunci sesudah 10 kali salah; QR tetap jalan", async () => {
  for (let i = 0; i < 10; i++) assert.equal((await scan("AAAAA" + AB[i])).ok, false);
  const k = await kartu(m1); assert.match(await galat(ani, "select pos_member_scan($1)", k.kode), /Terlalu banyak/); assert.equal((await scan(k.token)).ok, true);
});

test("scan: nota ke email dan menunggu dibuka di Kolam orang itu saja; dibuka lewat pintu klaim yang sama", async () => {
  const s = await scan((await kartu(m1)).token), n = await lunas(s.tiket); assert.equal(n.r.kirim, "email:antre"); assert.equal((await antre(n.id)).email, "rina.w7@contoh.id");
  const w = await kolam(m1); assert.deepEqual([w.nyala, w.nota.map((x) => [x.kode, x.total])], [true, [[n.kode, 15000]]]); assert.deepEqual((await kolam(m2)).nota, []); assert.equal((await satu(m2, "select kk_claim_code($1)", n.kode)).status, "wrong_phone");
  assert.equal((await satu(m1, "select kk_claim_code($1)", n.kode)).status, "ok"); assert.deepEqual((await kolam(m1)).nota, [], "sesudah dibuka hilang dari daftar"); assert.equal((await satu(m1, "select kk_claim_code($1)", n.kode)).status, "used");
});

test("scan member tanpa email: nota tetap masuk kartunya", async () => {
  const s = await scan((await kartu(tanpa)).kode); assert.deepEqual([s.ok, s.nama, s.samar], [true, "Sari D.", null]); const n = await lunas(s.tiket);
  assert.deepEqual([n.r.kirim, n.r.member], ["kartu", "Sari D."]); assert.equal(await antre(n.id), undefined); assert.equal((await kolam(tanpa)).nota.length, 1);
  await tidakTerbaca("6281200000001"); assert.equal((await satu(tanpa, "select kk_claim_code($1)", n.kode)).status, "ok");
});

test("nota yang dibatalkan hilang dari daftar; karyawan tidak bisa menitipkan nota tunainya sendiri", async () => {
  const n = await lunas((await scan((await kartu(m1)).token)).tiket); await db.query("update kk_receipts set voided_at = now() where pos_nota_id = $1", [n.id]); assert.deepEqual((await kolam(m1)).nota, []);
  await db.query("insert into kk_members(user_id, nickname, email) values ($1, 'Ani', 'ani@uji.id')", [ani]); const k = await kartu(ani), s = await scan(k.token), x = await lunas(s.tiket);
  assert.equal((await satu(ani, "select kk_claim_code($1)", x.kode)).status, "staff_own"); await db.query("delete from kk_members where user_id = $1", [ani]);
});

test("email yang diketik lengkap tetap seperti dulu", async () => {
  const n = await lunas(null, { email: "rina.w7@contoh.id" }); assert.deepEqual([n.r.kirim, n.r.member], ["email:antre", "Rina Wulandari"]); const o = await lunas(null, { email: "orang@contoh.id" }); assert.deepEqual([o.r.kirim, o.r.member], ["email:antre", undefined]); assert.equal((await lunas(null, { kirim_lewat: "menolak" })).r.kirim, "lewat");
});

test("sakelar: hanya pemilik 2 langkah, ada batas, bisa dikembalikan", async () => {
  for (const u of [ani, m1, klaim(bos)]) assert.match(await galat(u, "select pos_member_atur(false)"), /Khusus pemilik/); const P = klaim(bos, "aal2");
  const a = await satu(P, "select pos_member_atur(false, true, 20)"); assert.deepEqual([a.sebut, a.scan, a.maks_jam], [false, true, 20]); assert.deepEqual(await satu(ani, "select pos_member_sakelar()"), { sebut: false, scan: true });
  assert.notEqual(await galat(P, "select pos_member_atur(null, null, 5000)"), "ok"); const b = await satu(P, "select pos_member_kembalikan()"); assert.deepEqual([b.sebut, b.scan, b.maks_jam], [true, true, 60]);
});

test("dibatalkan: berkas batal mengembalikan fungsi kirim persis, lalu bisa dipasang lagi", async () => {
  const sidik = async () => createHash("md5").update((await db.query("select prosrc from pg_proc where proname = 'pos_checkout_kirim'")).rows[0].prosrc).digest("hex"), kini = await sidik();
  await db.exec(baca("kasir/batal-nota-member.sql")); assert.notEqual(await sidik(), kini); assert.equal(Number((await db.query("select count(*) n from pg_proc where prosrc like '%pos_member_tiket%' or proname like 'pos_member_s%'")).rows[0].n), 0); assert.equal((await lunas(null, { email: "orang@contoh.id" })).r.kirim, "email:antre");
  await db.exec(baca("kasir/nota-member.sql")); assert.equal(await sidik(), kini);
});
