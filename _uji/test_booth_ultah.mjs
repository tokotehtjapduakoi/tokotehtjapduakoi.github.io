// Hadiah ulang tahun: voucher otomatis, kunci tanggal lahir, foto nota, batas harian, hak akses (pemilik 26 Des 2026). Jalankan dari _uji/.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const U = n => `00000000-0000-4000-8000-00000000000${n}`, PEMILIK = U(1), KRU = U(2), ANI = U(3), BUDI = U(4), BARU = U(5), KRU2 = U(6)
const db = new PGlite({ extensions: { pgcrypto } })
for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'kolam/sambutan.sql', 'kolam/ultah.sql', 'booth/setup.sql', 'booth/voucher-jenis.sql', 'booth/ultah.sql', 'booth/ultah.sql']) await db.exec(baca(f))
await db.exec('create or replace function booth__ultah_kini() returns date language sql stable as $$ select coalesce(nullif(current_setting(\'uji.hari\', true), \'\')::date, date \'2027-03-10\') $$')
await db.exec('alter table auth.users disable trigger user')
for (const u of [PEMILIK, KRU, ANI, BUDI, BARU, KRU2]) await db.query('insert into auth.users(id, email) values ($1, $2)', [u, u === ANI ? 'ani@contoh.test' : u.slice(-1) + '@member.tjapduakoi.id'])
await db.exec(`insert into kk_staff(user_id, name, role, phone) values ('${PEMILIK}', 'Pemilik', 'pemilik', '62811'), ('${KRU}', 'Kru A', 'kasir', '62812'), ('${KRU2}', 'Kru B', 'kasir', '62822') on conflict do nothing;
insert into kk_members(user_id, phone, nickname, birthday, birthday_tahun, created_at) values
 ('${ANI}', '62813', 'Ani', '1999-03-10', true, '2027-01-01'), ('${BUDI}', '62812', 'Budi', '2000-03-10', false, '2027-01-01'), ('${BARU}', '62815', 'Baru', '1998-03-10', true, '2027-03-10 01:00+08');
insert into booth_devices(id, label, approved_at) values ('0123456789abcdef0123456789abcdef', 'iPad', now()) on conflict do nothing;`)
const sebagai = async (u, sql, p = [], aal = 'aal1', peran = 'authenticated') => { await db.exec('begin'); try { await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u, role: peran, aal })]); await db.exec('set local role ' + peran); const r = await db.query(sql, p); await db.exec('commit'); return r.rows[0] && Object.values(r.rows[0])[0] } catch (e) { await db.exec('rollback'); throw e } }
const satu = async (s, p) => Object.values((await db.query(s, p)).rows[0])[0]
const kode = u => satu('select t.code from booth_ultah x join booth_tickets t on t.id = x.ticket_id where x.member_id = $1', [u])
let nf = 0; const foto = async () => { const f = `ultah/${U(1).slice(0, -2)}${String(++nf).padStart(2, '0')}.jpg`; await sebagai(KRU, "insert into storage.objects(bucket_id, name) values ('booth-bukti', $1) returning 1", [f]); return f }
const aktif = async (u, p, kru = KRU) => sebagai(kru, 'select booth_ultah_aktif($1)', [JSON.stringify({ code: await kode(u), total: 30000, ...p })])

test('bawaan mati; pemilik menyalakan dan hadiah lama ikut mati', async () => {
  assert.equal(await satu("select booth__ultah_harian('2027-03-10')"), 0)
  await assert.rejects(sebagai(KRU, 'select booth_ultah_simpan($1)', ['{"aktif":true}'], 'aal2'), /Khusus pemilik/)
  await assert.rejects(sebagai(PEMILIK, 'select booth_ultah_simpan($1)', ['{"aktif":true}']), /Khusus pemilik/)
  for (const x of ['{"min_belanja":-1}', '{"jenis":[]}', '{"jenis":["emas"]}', '{"gaya":["pos"]}', '{"berlaku_hari":null}']) await assert.rejects(sebagai(PEMILIK, 'select booth_ultah_simpan($1)', [x], 'aal2'), /tidak wajar/, x)
  await assert.rejects(sebagai(PEMILIK, 'select booth_ultah_simpan($1)', ['{"id":2}'], 'aal2'), /tidak dikenal/)
  const r = await sebagai(PEMILIK, 'select booth_ultah_simpan($1)', ['{"aktif":true,"min_belanja":25000}'], 'aal2'); assert.equal(r.atur.min_belanja, 25000); assert.equal(r.atur.minuman, 'Es teh SIZE M')
  assert.equal(await satu("select value from kk_program where key = 'ultah_voucher'"), 0)
})
test('admin modul Booth pun tidak bisa: penjaganya pemilik murni', () => {
  const q = baca('booth/ultah.sql'); for (const f of ['booth_ultah_admin', 'booth_ultah_simpan', 'booth_ultah_buka']) assert.match(q.slice(q.indexOf(`function public.${f}(`)).slice(0, 500), /if not kk__pemilik_mfa\(\) then/, f)
  assert.doesNotMatch(q, /if not kk_owner_mfa/)
})
test('voucher dibuat tepat di hari ulang tahun, sekali, dan tidak untuk akun yang baru dibuat hari itu', async () => {
  assert.equal(await satu("select booth__ultah_harian('2027-03-09')"), 0); assert.equal(await satu("select booth__ultah_harian('2027-03-10')"), 2); assert.equal(await satu("select booth__ultah_harian('2027-03-10')"), 0)
  assert.equal(await satu('select count(*)::int from booth_ultah where member_id = $1', [BARU]), 0)
  const v = await sebagai(ANI, 'select booth_ultah_saya()'); assert.equal(v.voucher.status, 'menunggu'); assert.equal(v.voucher.hadiah, 'Struk foto + Es teh SIZE M'); assert.equal(v.voucher.sampai, '2027-03-17')
  assert.equal((await sebagai(BARU, 'select booth_ultah_saya()')).voucher, null)
})
test('voucher yang belum aktif tidak bisa dipakai di iPad', async () => {
  const c = await kode(ANI); assert.deepEqual(await sebagai(KRU, "select booth_ticket_check('0123456789abcdef0123456789abcdef', $1)", [c]), { ok: false, why: 'ultah_belum' })
})
test('layar kru tidak pernah menerima tanggal lahir', async () => {
  const v = await sebagai(KRU, 'select booth_ultah_lihat($1)', [await kode(ANI)]); assert.equal(v.nama, 'Ani'); assert.doesNotMatch(JSON.stringify(v), /1999|birthday|lahir/)
  await assert.rejects(sebagai(ANI, 'select booth_ultah_lihat($1)', [await kode(ANI)]), /Khusus staf/)
})
test('belanja kurang, tanpa foto nota, atau foto dipakai ulang ditolak', async () => {
  assert.equal((await aktif(ANI, { tgl: 10, bln: 3, thn: 1999, total: 24999, foto: await foto() })).why, 'kurang')
  await assert.rejects(aktif(ANI, { tgl: 10, bln: 3, thn: 1999 }), /Foto notanya/); await assert.rejects(aktif(ANI, { tgl: 10, bln: 3, thn: 1999, foto: 'ultah/../rahasia.jpg' }), /Foto notanya/)
})
test('tiga kali salah tanggal = terkunci sampai pemilik membuka', async () => {
  const f = await foto(); assert.deepEqual(await aktif(ANI, { tgl: 9, bln: 3, thn: 1999, foto: f }), { ok: false, why: 'beda', sisa: 2 })
  assert.equal((await aktif(ANI, { tgl: 10, bln: 3, thn: 1998, foto: f })).sisa, 1); assert.equal((await aktif(ANI, { tgl: 10, bln: 3, foto: f })).why, 'terkunci')
  assert.equal((await aktif(ANI, { tgl: 10, bln: 3, thn: 1999, foto: f })).why, 'terkunci')
  const id = await satu('select id from booth_ultah where member_id = $1', [ANI]); await assert.rejects(sebagai(KRU, 'select booth_ultah_buka($1)', [id], 'aal2'), /Khusus pemilik/)
  await sebagai(PEMILIK, 'select booth_ultah_buka($1)', [id], 'aal2')
  const r = await aktif(ANI, { tgl: 10, bln: 3, thn: 1999, foto: f }); assert.equal(r.ok, true); assert.equal(r.minuman, 'Es teh SIZE M')
  const t = await sebagai(KRU, "select booth_ticket_check('0123456789abcdef0123456789abcdef', $1)", [await kode(ANI)]); assert.deepEqual(t.ultah, { hari: '2027-03-10', nama: 'Ani', gaya: ['ulk', 'ulp', 'ull', 'uld'] }); assert.deepEqual(t.layouts, ['receipt'])
  assert.equal((await aktif(ANI, { tgl: 10, bln: 3, thn: 1999, foto: f })).why, 'siap')
})
test('hadiah dimatikan: kode yang sudah diaktifkan kasir tetap tampil dan berlaku, yang belum aktif hilang', async () => {
  await db.exec('update booth_ultah_atur set aktif = false')
  assert.equal((await sebagai(ANI, 'select booth_ultah_saya()')).aktif, true); assert.equal((await sebagai(BUDI, 'select booth_ultah_saya()')).aktif, false)
  assert.equal((await sebagai(KRU, "select booth_ticket_check('0123456789abcdef0123456789abcdef', $1)", [await kode(ANI)])).ok, true)
  await db.exec('update booth_ultah_atur set aktif = true')
})
test('kru tidak bisa mengaktifkan voucher miliknya sendiri; batas harian berlaku; tahun lahir boleh kosong', async () => {
  const f = await foto(); await assert.rejects(aktif(BUDI, { tgl: 10, bln: 3, foto: f }), /milik sendiri/)
  await db.exec("update booth_ultah_atur set batas_harian = 1; update booth_tickets set decided_at = '2027-03-10 12:00+08' where status = 'siap'")
  assert.equal((await aktif(BUDI, { tgl: 10, bln: 3, foto: f }, KRU2)).why, 'penuh'); await db.exec('update booth_ultah_atur set batas_harian = 10')
  const g = await satu("select proof_path from booth_tickets where proof_path like 'ultah/%'"); await assert.rejects(aktif(BUDI, { tgl: 10, bln: 3, foto: g }, KRU2), /sudah dipakai/)
  assert.equal((await aktif(BUDI, { tgl: 10, bln: 3, foto: f }, KRU2)).ok, true)
})
test('email: hanya alamat asli, hanya untuk pengirim server, berhenti sesudah terkirim', async () => {
  assert.equal(await satu('select email_status from booth_ultah where member_id = $1', [BUDI]), 'tidak')
  await assert.rejects(sebagai(KRU, 'select booth_ultah_email_ambil(5)'), /permission denied/); await assert.rejects(sebagai(ANI, 'select * from booth_ultah'), /permission denied/)
  await db.exec(`update booth_tickets set status = 'menunggu' where id = (select ticket_id from booth_ultah where member_id = '${ANI}')`)
  const [x] = await sebagai(null, 'select booth_ultah_email_ambil(5)', [], 'aal1', 'service_role'); assert.equal(x.email, 'ani@contoh.test'); assert.equal(x.nama, 'Ani')
  assert.deepEqual(await sebagai(null, 'select booth_ultah_email_ambil(5)', [], 'aal1', 'service_role'), [])
  await sebagai(null, 'select booth_ultah_email_hasil($1, true)', [x.id], 'aal1', 'service_role'); assert.equal(await satu('select email_status from booth_ultah where member_id = $1', [ANI]), 'terkirim')
})
test('lewat masa berlaku ditutup; foto nota lama masuk daftar hapus', async () => {
  await db.exec("select booth__ultah_harian('2027-03-17')"); assert.equal(await satu("select count(*)::int from booth_tickets where status = 'ditolak'"), 0)
  await db.exec("select booth__ultah_harian('2027-03-18')"); assert.equal(await satu("select count(*)::int from booth_tickets where status = 'ditolak'"), 2)
  assert.equal((await sebagai(KRU, 'select booth_ultah_lihat($1)', [await kode(ANI)])).status, 'ditolak')
  await db.exec("update booth_tickets set decided_at = now() - interval '31 days' where proof_path is not null")
  assert.equal((await sebagai(null, 'select booth_ultah_foto_lama()', [], 'aal1', 'service_role')).length, 2)
})
test('29 Februari jatuh di 28 Februari pada tahun biasa', async () => {
  await db.exec(`update kk_members set birthday = '2000-02-29' where user_id = '${BARU}'`); assert.equal(await satu("select booth__ultah_harian('2029-02-28')"), 1)
})
test('batal mengembalikan keadaan semula', async () => {
  await db.exec(baca('booth/ultah-batal.sql')); assert.equal(await satu("select value from kk_program where key = 'ultah_voucher'"), 1)
  assert.equal(await satu("select count(*)::int from pg_proc where proname like '%booth%ultah%'"), 0)
  assert.equal((await sebagai(KRU, "select booth_ticket_check('0123456789abcdef0123456789abcdef', 'ZZZZZZ')")).why, 'tidak_ada')
})

const potong = (b, a, z) => b.slice(b.indexOf(a), b.indexOf(z, b.indexOf(a)))
test('bingkai ulang tahun tidak pernah muncul di pilihan biasa, dan voucher ulang tahun tidak pernah melihat daftar kosong', async () => {
  const { createRequire } = await import('node:module'), SB = createRequire(import.meta.url)('../booth/struk-bingkai.js'), b = baca('booth/booth.js').replace(/\r/g, '')
  for (const k of [undefined, '58', '80', 'st', '4r', 'pt']) for (const n of [1, 2, 3, 4, 5, 6, 7]) assert.ok(!SB.untuk(n, k).some(SB.ultah), `${n} ${k}`)
  const layar = S => new Function('S', 'SB', potong(b, 'const frameSini=', '\nconst isiFrame=') + ';return{frameSini,jumlahSini}')(S, SB)
  for (const [k, n] of [['struk', 4], ['4r', 4], ['st', 3], ['pt', 7]]) {
    const biasa = layar({ kertas: k }), u = layar({ kertas: k, ultah: { gaya: ['ulk', 'uld'] } }); assert.deepEqual(biasa.jumlahSini(), SB.jumlah(k)); assert.equal(u.jumlahSini().length, n, k)
    for (const i of u.jumlahSini()) assert.deepEqual(u.frameSini(i), biasa.frameSini(i)) // bingkainya disimpan di luar booth: voucher ulang tahun tetap jalan dengan bingkai biasa, tidak pernah kosong
  }
})
test('nama ulang tahun: bersih, muat, dan foto ulang tahun tidak ikut tampil di TV', async () => {
  const { createRequire } = await import('node:module'), SB = createRequire(import.meta.url)('../booth/struk-bingkai.js'), b = baca('booth/booth.js')
  assert.equal(SB.rapikanNama('  Maria\n <b>Bernadette Putri'), 'Maria bBernadette'); assert.equal(SB.rapikanNama('   '), 'Kamu'); assert.equal(SB.rapikanNama(null), 'Kamu')
  assert.match(b, /if\(S\.ultah\)\{[^}]*S\.izin=\{tv:false,ig:false\}/); assert.match(b, /ultah:null,kembar|voucher:false,ultah:null/)
})
