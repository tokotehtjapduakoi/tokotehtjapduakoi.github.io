// Tambah cetak struk berbayar (pemilik 23 Des 2026): dibayar sendiri di layar hasil, setelah cetakan pertama.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, PEMILIK = U(1), KASIR = U(2), IPAD = U(3), DEV = 'ab'.repeat(16)
let db, id
const q = async (s, a = []) => (await db.query(s, a)).rows
const sbg = async (uid, s, a) => { await q(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' })]); return Object.values((await q(s, a))[0])[0] }
const foto = async n => { const p = `${KASIR}/${n}.jpg`; await q(`insert into storage.objects(bucket_id, name) values ('bukti', $1)`, [p]); return p }

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/tambah-cetak.sql', 'booth/tambah-cetak.sql']) await db.exec(baca(f))
  for (const [u, p] of [[PEMILIK, 'pemilik'], [KASIR, 'kasir'], [IPAD, 'kasir']]) {
    await q('insert into auth.users(id, email) values ($1, $2)', [u, u[0] + '@uji.id']); await q('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p + u[0]])
  }
  await db.exec(`update pos_items set active = true where id = (select kasir_item_id from booth_settings); update booth_settings set pay_enabled = true, pay_qris = true`)
  id = Object.fromEntries((await q('select name, id from pos_variants where item_id = (select kasir_item_id from booth_settings)')).map(r => [r.name, Number(r.id)]))
  await sbg(KASIR, `select pos_device_request('dev1', 'HP')`); await sbg(PEMILIK, `select pos_device_decide('dev1', true)`); await sbg(KASIR, `select pos_shift_open('dev1', 0)`)
  await sbg(IPAD, 'select booth_device_request($1, $2)', [DEV, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [DEV])
})

test('harga awal pemilik; member tidak ditawari, iPad melihat', async () => {
  assert.deepEqual((await q(`select name, price from pos_variants where name like 'Tambah%' order by price`)).map(r => [r.name, r.price]), [['Tambah cetak 58 mm', 3000], ['Tambah cetak 80 mm', 4000]])
  const ada = l => l.filter(p => p.layouts.includes('cetak')).length
  assert.equal(ada(await sbg(IPAD, 'select booth__produk(false)')), 0); assert.equal(ada((await sbg(IPAD, 'select booth_kiosk($1)', [DEV])).produk), 2)
  assert.equal(ada(await sbg(PEMILIK, 'select booth_admin_produk()')), 2)
})
test('iPad: 80 mm x 2 lembar = Rp8.000, nota satu baris qty 2, kode tidak bisa dipakai foto', async () => {
  const c = id['Tambah cetak 80 mm'], v = id['Struk Hidup 80 mm']
  assert.equal((await sbg(IPAD, 'select booth_kiosk_qris($1, $2)', [DEV, v])).amount, 15000) // pemanggil lama
  await assert.rejects(sbg(IPAD, 'select booth_kiosk_qris($1, $2, 2)', [DEV, v]), /hanya untuk tambah cetak/)
  for (const n of [null, 0, -1, 6]) await assert.rejects(sbg(IPAD, 'select booth_kiosk_qris($1, $2, $3)', [DEV, c, n]), /1 sampai 5/)
  const t = await sbg(IPAD, 'select booth_kiosk_qris($1, $2, 2)', [DEV, c]); assert.equal(t.amount, 8000); assert.equal(t.name, 'Tambah cetak 80 mm x 2')
  const n = '33333333-4444-4555-8666-777777777701', p = JSON.stringify({ id: n, device: 'dev1', photo_path: await foto(n), code: 'ABCDE23459' }), terima = () => sbg(KASIR, 'select booth_qris_terima($1, $2)', [t.id, p])
  const ubah = rp => sbg(PEMILIK, 'select pos_variant_save($1)', [JSON.stringify({ id: c, price: rp })]), status = async () => (await sbg(IPAD, 'select booth_kiosk_qris_status($1, $2)', [DEV, t.id])).status
  await assert.rejects(sbg(KASIR, 'select pos_variant_save($1)', [JSON.stringify({ id: c, price: 1 })]), /pemilik/)
  await assert.rejects(sbg(IPAD, 'select booth_qris_terima($1, $2)', [t.id, p]), /akun kasir/)
  await ubah(5000); await assert.rejects(terima(), /Harga produk berubah/); await ubah(4000); assert.equal(await status(), 'menunggu')
  await terima(); await terima() // kiriman ulang: nota yang sama
  assert.equal(await status(), 'dipakai')
  assert.deepEqual((await q('select n.total, l.variant_id::int v, l.qty::int, l.price from pos_notas n join pos_nota_lines l on l.nota_id = n.id where n.id = $1', [n])), [{ total: 8000, v: c, qty: 2, price: 4000 }])
  assert.deepEqual(await q('select id, cetak, status from booth_tickets where nota_id = $1', [n]), [{ id: t.id, cetak: 2, status: 'dipakai' }])
  assert.equal((await sbg(IPAD, 'select booth_ticket_check($1, $2)', [DEV, t.code])).ok, false)
})
test('tiket foto biasa tetap: diterima = siap dipakai', async () => {
  const t = await sbg(IPAD, 'select booth_kiosk_qris($1, $2)', [DEV, id['Struk Hidup 80 mm']]), n = '33333333-4444-4555-8666-777777777702'
  assert.equal((await sbg(KASIR, 'select booth_qris_terima($1, $2)', [t.id, JSON.stringify({ id: n, device: 'dev1', photo_path: await foto(n), code: 'ABCDE23462' })])).status, 'siap')
  assert.equal((await sbg(IPAD, 'select booth_ticket_check($1, $2)', [DEV, t.code])).ok, true)
})
test('dijual langsung di Kasir: hanya struknya yang jadi tiket foto', async () => {
  const [{ m }] = await q(`select id::int m from pos_pay_methods where kind = 'qris' and active order by sort, id limit 1`), n = '33333333-4444-4555-8666-777777777712'
  await sbg(KASIR, `select pos_checkout($1::jsonb || jsonb_build_object('client_at', now()))`, [JSON.stringify({ id: n, device: 'dev1', offline: false, method_id: m, total: 19000, photo_path: await foto(n), code: 'ABCDE23463',
    lines: [{ variant_id: id['Tambah cetak 58 mm'], qty: 3 }, { variant_id: id['Struk Kenangan 58 mm'], qty: 1 }] })])
  assert.deepEqual((await q('select note, cetak from booth_tickets where nota_id = $1', [n])), [{ note: 'Struk Kenangan 58 mm', cetak: 0 }])
})
test('dimatikan pemilik: iPad tidak bisa menjual; anon ditolak', async () => {
  await sbg(PEMILIK, 'select pos_variant_save($1)', [JSON.stringify({ id: id['Tambah cetak 58 mm'], active: false })])
  await assert.rejects(sbg(IPAD, 'select booth_kiosk_qris($1, $2, 1)', [DEV, id['Tambah cetak 58 mm']]), /tidak dijual/)
  assert.deepEqual(await q(`select has_function_privilege('anon', 'booth_kiosk_qris(text,bigint,int)', 'execute') a, has_function_privilege('authenticated', 'booth_kiosk_qris(text,bigint,int)', 'execute') b`), [{ a: false, b: true }])
})
test('batal: fungsi lama kembali, varian mati, tiket lama utuh', async () => {
  await db.exec(baca('booth/tambah-cetak-batal.sql')); assert.equal((await sbg(IPAD, 'select booth_kiosk_qris($1, $2)', [DEV, id['Struk Hidup 80 mm']])).amount, 15000)
  assert.equal((await q(`select count(*)::int n from pos_variants where name like 'Tambah%' and active`))[0].n, 0); assert.equal((await q('select max(cetak) m from booth_tickets'))[0].m, 2)
})
