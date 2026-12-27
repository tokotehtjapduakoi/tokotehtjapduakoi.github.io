// booth/gif.sql: tombol GIF di Pemilik Booth. Bawaan nyala, hanya pemilik yang bisa mengubah, setelan lain tidak ikut berubah, bisa dibatalkan.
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
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/cetak-foto.sql']) await db.exec(baca(f))
  await db.exec(`create or replace function kk__kode() returns boolean language sql stable as $$ select kk_owner_mfa() $$`) // penjaga live (kolam/admin-google.sql)
  for (const [u, p] of [[PEMILIK, 'pemilik'], [IPAD, 'kasir']]) { await db.query('insert into auth.users(id, email) values ($1, $2)', [u, p + '@uji.id']); await db.query('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p]) }
  await sbg(IPAD, 'select booth_device_request($1, $2)', [DEV, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [DEV])
  await db.exec(baca('booth/gif.sql')); await db.exec(baca('booth/gif.sql'))
})
test('bawaan nyala; pemilik mematikan dan iPad melihatnya; setelan lain utuh', async () => {
  const awal = await ipad(); assert.equal(awal.gif_enabled, true)
  await simpan(PEMILIK, { gif_enabled: false }); assert.deepEqual(await ipad(), { ...awal, gif_enabled: false })
  await simpan(PEMILIK, { mirror: awal.mirror }); assert.equal((await ipad()).gif_enabled, false) // halaman lama tanpa tombol GIF tidak menyalakannya lagi
  await simpan(PEMILIK, { gif_enabled: true }); assert.deepEqual(await ipad(), awal)
})
test('kru dan anon tidak bisa mengubah', async () => {
  await assert.rejects(simpan(IPAD, { gif_enabled: false }), /Khusus pemilik/)
  assert.equal((await db.query(`select has_function_privilege('anon', 'booth_settings_save(jsonb)', 'execute') a`)).rows[0].a, false)
})
test('batal: setelan hilang, menyimpan tetap jalan', async () => {
  await db.exec(baca('booth/gif-batal.sql')); assert.equal('gif_enabled' in await ipad(), false); await simpan(PEMILIK, { gif_enabled: false, mirror: true })
})
