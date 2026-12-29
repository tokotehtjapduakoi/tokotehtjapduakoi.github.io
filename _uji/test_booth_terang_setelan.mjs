// booth/terang.sql: kuatnya terang otomatis di Pemilik Booth. Bawaan penuh, hanya pemilik, nilai aneh ditolak, setelan lain utuh, bisa dibatalkan.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, PEMILIK = U(1), IPAD = U(3), DEV = 'ab'.repeat(16)
let db
const sbg = async (uid, s, a = []) => { await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' })]); return Object.values((await db.query(s, a)).rows[0])[0] }
const simpan = (u, p) => sbg(u, 'select booth_settings_save($1)', [JSON.stringify(p)]), ipad = async () => (await sbg(IPAD, 'select booth_kiosk($1)', [DEV])).settings
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/cetak-foto.sql', 'booth/gif.sql']) await db.exec(baca(f))
  await db.exec(`create or replace function kk__kode() returns boolean language sql stable as $$ select kk_owner_mfa() $$`)
  for (const [u, p] of [[PEMILIK, 'pemilik'], [IPAD, 'kasir']]) { await db.query('insert into auth.users(id, email) values ($1, $2)', [u, p + '@uji.id']); await db.query('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p]) }
  await sbg(IPAD, 'select booth_device_request($1, $2)', [DEV, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [DEV])
  await db.exec(baca('booth/terang.sql')); await db.exec(baca('booth/terang.sql'))
})
test('bawaan penuh; pemilik mengubah dan iPad melihatnya; setelan lain utuh', async () => {
  const awal = await ipad(); assert.equal(awal.auto_bright, 100); assert.equal(awal.gif_enabled, true)
  await simpan(PEMILIK, { auto_bright: 50 }); assert.deepEqual(await ipad(), { ...awal, auto_bright: 50 })
  await simpan(PEMILIK, { mirror: awal.mirror }); assert.equal((await ipad()).auto_bright, 50)
  await simpan(PEMILIK, { auto_bright: 0 }); assert.equal((await ipad()).auto_bright, 0)
  await simpan(PEMILIK, { auto_bright: 100 }); assert.deepEqual(await ipad(), awal)
})
test('kru tidak bisa mengubah; nilai di luar pilihan ditolak', async () => {
  await assert.rejects(simpan(IPAD, { auto_bright: 0 }), /Khusus pemilik/)
  for (const n of [-1, 30, 500]) await assert.rejects(simpan(PEMILIK, { auto_bright: n }), /booth_settings_auto_bright_check/)
  assert.equal((await db.query(`select has_function_privilege('anon', 'booth_settings_save(jsonb)', 'execute') a`)).rows[0].a, false)
})
test('batal: setelan hilang, GIF dan menyimpan tetap jalan', async () => {
  await db.exec(baca('booth/terang-batal.sql')); const s = await ipad(); assert.equal('auto_bright' in s, false); assert.equal(s.gif_enabled, true); await simpan(PEMILIK, { auto_bright: 0, mirror: true })
})
