// Paket struk per kertas + kunci Struk Hidup (harga pemilik 23 Des 2026). Jalankan dari _uji/.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const I = createRequire(import.meta.url)('../booth/inti.js')
let db
const produk = async semua => (await db.query('select booth__produk($1) p', [semua])).rows[0].p.filter(p => /Struk/.test(p.name)).map(p => [p.name, Number(p.price), p.active, p.points, p.layouts.join('+')])
const keadaan = async () => (await db.query(`select (select jsonb_agg(to_jsonb(v) order by id) from pos_variants v) v, (select jsonb_build_array(kasir_variants, variant_points) from booth_settings where id = 1) s`)).rows[0]
before(async () => { db = new PGlite({ extensions: { pgcrypto } }); for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql']) await db.exec(baca(f)); await db.exec('update pos_items set active = true where id = (select kasir_item_id from booth_settings where id = 1)') })

test('harga pemilik terpasang; 80 mm biasa menunggu; diulang tidak menimpa; batal kembali', async () => {
  await db.exec(`update pos_variants set price = 10000 where name = 'Struk Kenangan'; update pos_variants set price = 15000 where name = 'Struk Hidup'`) // harga live 23 Des 2026
  const awal = await produk(true)
  await db.exec(baca('booth/paket-struk.sql'))
  assert.deepEqual(await produk(true), [['Struk Kenangan 58 mm', 10000, true, 10, 'receipt+mm58'], ['Struk Kenangan 80 mm', 12000, false, 15, 'receipt+mm80'],
    ['Struk Hidup 58 mm', 13000, true, 15, 'receipt+hidup+mm58'], ['Struk Hidup 80 mm', 15000, true, 20, 'receipt+hidup+mm80']])
  await db.exec(`update pos_variants set price = 14000 where name = 'Struk Hidup 58 mm'`)
  const k = await keadaan(); await db.exec(baca('booth/paket-struk.sql')); assert.deepEqual(await keadaan(), k)
  await db.exec(baca('booth/paket-struk-batal.sql'))
  assert.deepEqual((await produk(true)).filter(p => !/mm$/.test(p[0])), awal)
  assert.deepEqual((await produk(false)).map(p => p[0]), ['Struk Kenangan'])
})
test('Struk Hidup hanya terbuka untuk paketnya', () => {
  assert.equal(I.bolehHidup(['receipt', 'mm58'], 'receipt'), false); assert.equal(I.bolehHidup(['receipt'], 'receipt'), false)
  assert.equal(I.bolehHidup(['receipt', 'hidup', 'mm80'], 'receipt'), true); assert.equal(I.bolehHidup(null, 'receipt'), true)
  assert.equal(I.bolehHidup(['strip3'], 'strip3'), true)
})
test('iPad hanya menawarkan paket yang kertasnya terpasang; penanda bukan gaya foto', () => {
  assert.equal(I.cocokKertas(['receipt', 'mm58'], 80), false); assert.equal(I.cocokKertas(['receipt', 'mm80'], 80), true); assert.equal(I.cocokKertas(['strip3'], 58), true)
  assert.deepEqual(I.gayaPaket(['receipt', 'hidup', 'mm80']), ['receipt'])
})
test('booth.js memakai kunci paket saat membuat video', () => { const s = baca('booth/booth.js'); assert.match(s, /function buatStory[\s\S]{0,120}!I\.bolehHidup\(S\.tiketGaya,S\.layout\)\)return null/); assert.match(s, /produkSini\(\)\.map/) })
