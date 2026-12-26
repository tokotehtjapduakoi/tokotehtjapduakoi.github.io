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

test('harga pemilik terpasang; diulang tidak menimpa; batal kembali', async () => {
  await db.exec(`update pos_variants set price = 10000 where name = 'Struk Kenangan'; update pos_variants set price = 15000 where name = 'Struk Hidup'`) // harga live 23 Des 2026
  const awal = await produk(true)
  await db.exec(baca('booth/paket-struk.sql'))
  assert.deepEqual(await produk(true), [['Struk Kenangan 58 mm', 10000, true, 10, 'receipt+mm58'], ['Struk Kenangan 80 mm', 12000, true, 15, 'receipt+mm80'],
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
test('ukuran dibayar terpisah: tiket mm menentukan kertas cetak, dan lepas setelah tamu selesai', () => {
  const b = baca('booth/booth.js'), c = baca('booth/cetak.js')
  assert.match(c, /function kertas\(\)\{if\(KERTAS\[g\.BOOTH_MM_TIKET\]\)return g\.BOOTH_MM_TIKET/)
  assert.equal((b.match(/isiTiket\(r\.layouts\|\|\["receipt"\]\)/g) || []).length, 2); assert.match(b, /BOOTH_MM_TIKET=null;S\.lang="id"/)
})
test('booth.js memakai kunci paket saat membuat video', () => { const s = baca('booth/booth.js'); assert.match(s, /function buatStory[\s\S]{0,60}if\(!bisaHidup\(\)\)return null[\s\S]*const bisaHidup=\(\)=>[^;\n]*I\.bolehHidup\(S\.tiketGaya,S\.layout\)|const bisaHidup=\(\)=>[^;\n]*I\.bolehHidup\(S\.tiketGaya,S\.layout\)[\s\S]*function buatStory[\s\S]{0,60}if\(!bisaHidup\(\)\)return null/); assert.match(s, /produkStruk\(\)\.map/) })
test('voucher: struk biasa kecuali pemilik mencentang Struk Hidup; pemanggil lama tetap jalan', async () => {
  const s = baca('booth/voucher-hidup.sql'), isi = s.slice(s.indexOf('declare v_codes'), s.indexOf('end $$;'))
  assert.match(isi, /if not kk_owner_mfa\(\) then raise exception 'Khusus pemilik'/) // gerbang pemilik tidak hilang
  await db.exec(s); await db.exec(s)
  const f = async () => (await db.query(`select pg_get_function_identity_arguments(oid) a, has_function_privilege('anon', oid, 'execute') anon, has_function_privilege('authenticated', oid, 'execute') masuk from pg_proc where proname = 'booth_voucher_create'`)).rows
  assert.deepEqual(await f(), [{ a: 'p_count integer, p_note text, p_hidup boolean', anon: false, masuk: true }])
  await assert.rejects(db.query(`select booth_voucher_create(1, '')`), /Khusus pemilik/)
  await db.exec(`create or replace function kk_owner_mfa() returns boolean language sql as 'select true'`)
  const v = async a => { const c = (await db.query(`select booth_voucher_create(${a}) v`)).rows[0].v[0]; return (await db.query('select layouts from booth_tickets where code = $1', [c])).rows[0].layouts }
  assert.deepEqual(await v(`1, 'uji'`), ['receipt']); assert.deepEqual(await v(`1, 'uji', true`), ['receipt', 'hidup']); assert.deepEqual(await v(`1, 'uji', null`), ['receipt'])
  await db.exec(baca('booth/voucher-hidup-batal.sql'))
  assert.deepEqual((await f()).map(x => x.a), ['p_count integer, p_note text'])
})
test('tiket tanpa isi paket tidak membuka Struk Hidup', () => { const b = baca('booth/booth.js'); assert.equal((b.match(/isiTiket\(r\.layouts\|\|\["receipt"\]\)/g) || []).length, 2); assert.doesNotMatch(b, /r\.layouts\|\|null/) })
test('hanya voucher yang boleh memilih Struk Hidup gratis; tiket beli mengikuti isi paketnya', () => { const b = baca('booth/booth.js')
  assert.match(b, /S\.voucher=r\.method==="voucher";if\(S\.voucher&&pilihanVoucher\(\)\.length===1\)\{pakaiVoucher\(pilihanVoucher\(\)\[0\]\);return mulaiFrame\(\)\}S\.voucher\?ke\("voucher"\):mulaiFrame\(\)/); assert.match(b, /S\.voucher=false;mulaiFrame\(\)/); assert.match(b, /tiketGaya:null,voucher:false,/) })
