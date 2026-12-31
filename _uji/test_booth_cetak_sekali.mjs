// Tambah cetak struk sekali bayar, 1-8 lembar + frame disaring menurut jumlah jepretan (pemilik 26 Des 2026).
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), SB = createRequire(import.meta.url)('../booth/struk-bingkai.js')
const U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, PEMILIK = U(1), KASIR = U(2), IPAD = U(3), DEV = 'ab'.repeat(16)
let db, id
const q = async (s, a = []) => (await db.query(s, a)).rows
const sbg = async (uid, s, a) => { await q(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' })]); return Object.values((await q(s, a))[0])[0] }
const foto = async n => { const p = `${KASIR}/${n}.jpg`; await q(`insert into storage.objects(bucket_id, name) values ('bukti', $1)`, [p]); return p }
const beli = (v, n) => sbg(IPAD, 'select booth_kiosk_qris($1, $2, $3)', [DEV, v, n])
const terima = async (t, no) => { const n = '33333333-4444-4555-8666-7777777777' + no; await sbg(KASIR, 'select booth_qris_terima($1, $2)', [t.id, JSON.stringify({ id: n, device: 'dev1', photo_path: await foto(n), code: 'ABCDE2346' + (Number(no) + 4) })]); return (await q('select n.total, l.qty::int from pos_notas n join pos_nota_lines l on l.nota_id = n.id where n.id = $1', [n]))[0] }

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/tambah-cetak.sql']) await db.exec(baca(f))
  await db.exec('create table booth_antre(id int, lembar int not null check (lembar between 1 and 5))') // batas antrean cetak yang sekarang live
  for (let i = 0; i < 2; i++) await db.exec(baca('booth/cetak-sekali.sql'))
  for (const [u, p] of [[PEMILIK, 'pemilik'], [KASIR, 'kasir'], [IPAD, 'kasir']]) {
    await q('insert into auth.users(id, email) values ($1, $2)', [u, u[0] + '@uji.id']); await q('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p + u[0]])
  }
  await db.exec(`update pos_items set active = true where id = (select kasir_item_id from booth_settings); update booth_settings set pay_enabled = true, pay_qris = true`)
  id = Object.fromEntries((await q('select name, id from pos_variants where item_id = (select kasir_item_id from booth_settings)')).map(r => [r.name, Number(r.id)]))
  await sbg(KASIR, `select pos_device_request('dev1', 'HP')`); await sbg(PEMILIK, `select pos_device_decide('dev1', true)`); await sbg(KASIR, `select pos_shift_open('dev1', 0)`)
  await sbg(IPAD, 'select booth_device_request($1, $2)', [DEV, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [DEV])
})

test('struk: 8 lembar tetap sekali harga, nota satu kali, tiket menyimpan 8 lembar', async () => {
  const c = id['Tambah cetak 58 mm'], t = await beli(c, 8); assert.equal(t.amount, 3000)
  assert.deepEqual(await terima(t, '01'), { total: 3000, qty: 1 })
  assert.deepEqual((await q('select cetak, status from booth_tickets where id = $1', [t.id]))[0], { cetak: 8, status: 'dipakai' })
  await q('insert into booth_antre values (1, 8)')
  for (const n of [0, 9, -1, null]) await assert.rejects(beli(c, n), /1 sampai 8/)
  await assert.rejects(q('insert into booth_antre values (2, 9)'), /check/)
})
test('lembar foto: tetap dibayar per lembar', async () => {
  const c = id['Tambah cetak 80 mm'], [{ l }] = await q('select kasir_variants l from booth_settings')
  await q('update booth_settings set kasir_variants = jsonb_set(kasir_variants, array[$1], $2)', [String(c), JSON.stringify(['cetak', 'mm102'])])
  const t = await beli(c, 3); assert.equal(t.amount, 12000); assert.deepEqual(await terima(t, '02'), { total: 12000, qty: 3 })
  await q('update booth_settings set kasir_variants = $1', [JSON.stringify(l)])
})
test('tiket foto biasa tidak berubah; fungsi bantu tertutup untuk umum', async () => {
  const t = await beli(id['Struk Hidup 80 mm'], 0); assert.equal(t.amount, 15000); assert.deepEqual(await terima(t, '03'), { total: 15000, qty: 1 })
  assert.equal((await q(`select has_function_privilege('anon', 'booth__kali_cetak(bigint,int)', 'execute') or has_function_privilege('authenticated', 'booth__kali_cetak(bigint,int)', 'execute') a`))[0].a, false)
})
test('batal: kembali per lembar, tiket 8 lembar utuh', async () => {
  await db.exec(baca('booth/cetak-sekali-batal.sql')); assert.equal((await beli(id['Tambah cetak 80 mm'], 2)).amount, 8000)
  await assert.rejects(beli(id['Tambah cetak 80 mm'], 6), /1 sampai 5/); assert.equal((await q('select max(cetak) m from booth_tickets'))[0].m, 8)
})
test('frame disaring: tiap jumlah punya frame, semuanya kebagian tepat sekali', () => {
  assert.deepEqual(SB.jumlah(), [1, 2, 3, 4]); for (const n of SB.jumlah()) assert.ok(SB.untuk(n).length && SB.untuk(n).every(j => SB.DESAIN[j][2] === n))
  // struk 30 cm = 25 konsep x 1-4 foto, id berangka; id tanpa angka = struk lama yang dimatikan (kolom ke-4 menunjuk kembarannya)
  const semua = mm => SB.jumlah(mm).flatMap(n => SB.untuk(n, mm)).sort(), khusus = SB.URUT.filter(j => SB.DESAIN[j][3]); assert.equal(khusus.length, 11)
  for (const mm of [undefined, '58', '80']) { assert.deepEqual(semua(mm), SB.URUT.filter(j => /[1-4]$/.test(j)).sort()); assert.equal(semua(mm).length, 4 * new Set(SB.URUT.map(SB.konsep)).size) } assert.deepEqual(semua('4r'), SB.URUT.filter(j => /[1-4]$/.test(j)).sort())
  for (const j of khusus) assert.equal(SB.DESAIN[j.slice(0, -1)][2], SB.DESAIN[j][2]); assert.deepEqual(SB.untuk(9), [])
})
