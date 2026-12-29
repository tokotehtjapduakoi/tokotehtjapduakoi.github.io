// booth/cetak-foto-lagi.sql (pemilik 29 Des 2026: "Gas aja sih"): cetak tambahan strip dan 4R Rp10.000 sekali cetak, dibayar per cetakan.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, PEMILIK = U(1), IPAD = U(3), DEV = 'ab'.repeat(16)
let db
const q = async (s, a = []) => (await db.query(s, a)).rows
const sbg = async (uid, s, a) => { await q(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' })]); return Object.values((await q(s, a))[0])[0] }
const lagi = () => q(`select v.id::int, v.name, v.price::int, v.active, s.kasir_variants -> v.id::text isi from pos_variants v, booth_settings s where s.id = 1 and v.name in ('Tambah cetak strip', 'Tambah cetak 4R') order by v.name`)
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/tambah-cetak.sql', 'booth/cetak-sekali.sql', 'booth/cetak-foto-lagi.sql']) await db.exec(baca(f))
  for (const [u, p] of [[PEMILIK, 'pemilik'], [IPAD, 'kasir']]) { await q('insert into auth.users(id, email) values ($1, $2)', [u, u[0] + '@uji.id']); await q('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p]) }
  await db.exec(`update pos_items set active = true where id = (select kasir_item_id from booth_settings); update booth_settings set pay_enabled = true, pay_qris = true`)
  await sbg(IPAD, 'select booth_device_request($1, $2)', [DEV, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [DEV])
})
test('dua item Rp10.000, belum dijual sampai pemilik menyalakan; dipasang ulang tidak menimpa harga pemilik', async () => {
  const a = await lagi(); assert.deepEqual(a.map(x => [x.name, x.price, x.active, x.isi]), [['Tambah cetak 4R', 10000, false, ['cetak', 'single']], ['Tambah cetak strip', 10000, false, ['cetak', 'strip2', 'strip3', 'strip4']]])
  await assert.rejects(sbg(IPAD, 'select booth_kiosk_qris($1, $2, 1)', [DEV, a[0].id]), /tidak dijual/)
  await q('update pos_variants set price = 12000, active = true where id = $1', [a[0].id]); await db.exec(baca('booth/cetak-foto-lagi.sql')); const b = await lagi(); assert.equal(b.length, 2); assert.equal(b[0].price, 12000); assert.equal(b[0].active, true)
})
test('dibayar per cetakan, 1 sampai 8, dan tidak muncul sebagai paket foto', async () => {
  const [r] = await lagi(), beli = n => sbg(IPAD, 'select booth_kiosk_qris($1, $2, $3)', [DEV, r.id, n]); assert.equal((await beli(3)).amount, 36000); for (const n of [0, 9]) await assert.rejects(beli(n), /1 sampai 8/)
  assert.equal((await q('select booth__produk(false) p'))[0].p.some(x => /Tambah cetak/.test(x.name)), false)
})
test('batal: tidak dijual lagi, nota lama utuh', async () => { await db.exec(baca('booth/cetak-foto-lagi-batal.sql')); assert.ok((await lagi()).every(x => !x.active)) })
