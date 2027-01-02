// Strip kembar dan foto 4R di booth (harga pemilik 26 Des 2026: Rp25.000 dan Rp38.000). Jalankan dari _uji/.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), butuh = createRequire(import.meta.url)
const SB = butuh('../booth/struk-bingkai.js'), D = JSON.parse(baca('booth/struk/daftar.json')), b = baca('booth/booth.js')
const KONSEP = new Set(SB.URUT.map(SB.konsep)).size // 25 lama + konsep baru yang sudah dipasang
test('tiap konsep baru lengkap di strip (2-4 foto) dan 4R (1-4 foto), berdiri dan rebahan', () => {
  assert.deepEqual(SB.jumlah('4r'), [1, 2, 3, 4]); assert.deepEqual(SB.jumlah('st'), [2, 3, 4]); assert.deepEqual(SB.jumlah(), [1, 2, 3, 4])
  for (const mm of ['4r', 'st']) for (const n of SB.jumlah(mm)) { const J = SB.untuk(n, mm); assert.equal(J.length, KONSEP)
    for (const j of J) for (const a of ['v', 'h']) { const k = `${j}-${a}-${mm}`, m = D[k + '-w']; assert.ok(m, k); assert.equal(m.foto.length, n, k)
      const [w, h] = mm === '4r' ? [1200, 1800] : [600, 1800]; assert.deepEqual([m.w, m.h], a === 'v' ? [w, h] : [h, w], k)
      for (const f of m.foto) { const r = f.w / f.h; assert.ok(Math.min(Math.abs(r - .75), Math.abs(r - 4 / 3)) < .02, `${k} rasio ${r}`) }
      for (const q of [].concat(m.qr)) assert.ok(q.s >= 100, `${k} QR ${q.s}`) // kartu dua arah punya dua QR
      for (const f of [`${k}-w`, `${k}-besar`]) assert.ok(existsSync(new URL(`../booth/struk/${f}.webp`, import.meta.url)), f) } }
})
test('isi paket menentukan kertas; paket campur lama tidak dijual', () => {
  const f = new Function(b.match(/const kertasDari=[^\n]*/)[0] + ';return kertasDari')()
  assert.equal(f(['receipt', 'hidup', 'mm80']), 'struk'); assert.equal(f(['strip2', 'strip3', 'strip4']), 'st'); assert.equal(f(['single']), '4r')
  for (const l of [['single', 'strip2', 'strip3', 'strip4', 'grid4'], ['cetak', 'mm80'], ['card'], null]) assert.equal(f(l), null)
})
test('harga pemilik terpasang, diulang tidak menimpa, batal mematikan; server menerima layout-nya', async () => {
  const db = new PGlite({ extensions: { pgcrypto } }); for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql']) await db.exec(baca(f))
  await db.exec('update pos_items set active = true where id = (select kasir_item_id from booth_settings where id = 1)')
  const P = async semua => (await db.query('select booth__produk($1) p', [semua])).rows[0].p.filter(p => /Foto/.test(p.name)).map(p => [p.name, Number(p.price), p.points, p.layouts.join('+')])
  const mau = [['Strip Foto', 25000, 30, 'strip2+strip3+strip4'], ['Foto 4R', 38000, 45, 'single']]
  await db.exec(baca('booth/paket-foto.sql')); assert.deepEqual(await P(false), mau)
  await db.exec(`update pos_variants set price = 40000 where name = 'Foto 4R'`); await db.exec(baca('booth/paket-foto.sql')); assert.equal((await P(false))[1][1], 40000)
  const s = (await db.query(`select booth__layout_shots('single') a, booth__layout_shots('strip2') b, booth__layout_shots('strip3') c, booth__layout_shots('strip4') d`)).rows[0]; assert.deepEqual(s, { a: 1, b: 2, c: 3, d: 4 })
  await db.exec(baca('booth/paket-foto-batal.sql')); assert.deepEqual(await P(false), []); assert.equal((await P(true)).length, 2)
})
test('klip mentah tidak dikirim untuk 4R/strip: halaman QR akan menempelnya di kotak foto yang salah', () => {
  assert.match(b, /bingkai\|\|\(kertasFoto\(\)\|\|jendela\(\)\?null:S\.motion\)/)
  assert.match(b, /shots:berbingkai\(\)&&S\.kertas!=="st"\?1:S\.shots\.length/) // server: strip2-4 wajib sebanyak fotonya, single = 1
})
test('foto cetak strip dan 4R memakai bingkainya, bukan lembar polos', () => {
  const k = baca('booth/komposisi.js'), f = k.slice(k.indexOf('function rangkai(o){')), i = f.indexOf('StrukBingkai.FOTO.includes(o.struk.mm))return g.StrukBingkai.rangkai(')
  assert.ok(i > 0 && i < f.indexOf('I.tataLetak(o.layout)'))
})
test('struk 30 cm: tiap jumlah foto punya 19 desain, lengkap berwarna dan cetak', () => {
  for (const n of [1, 2, 3, 4]) for (const mm of [58, 80]) { const J = SB.untuk(n, mm); assert.equal(J.length, KONSEP, `${n} foto`); assert.equal(new Set(J.map(j => SB.DESAIN[j][0])).size, KONSEP)
    for (const j of J) for (const a of ['v', 'h']) for (const k of ['w', 'c']) { const x = `${j}-${a}-${mm}p-${k}`, f = D[x]?.foto || []; assert.equal(new Set(f.map((q, i) => q.i ?? i)).size, n, x) } }
  assert.ok(!SB.untuk(1).includes('kar') && SB.untuk(1).includes('kar1') && SB.untuk(1, '4r').includes('kar1'))
})
test('struk lama dimatikan, tidak dihapus (pemilik 26 Des 2026): berkasnya utuh dan bisa dinyalakan lewat PANJANG=""', () => {
  const mod = { exports: {} }; new Function('module', 'globalThis', baca('booth/struk-bingkai.js').replace('PANJANG="p"', 'PANJANG=""').replace('typeof window!=="undefined"?window:globalThis', '{}'))(mod, {}); const L = mod.exports; assert.equal(L.PANJANG, ''); assert.equal(SB.PANJANG, 'p')
  assert.ok(L.untuk(1).includes('kar') && !L.untuk(1).includes('kar1')); assert.equal(L.contoh('kar', 'v', 80), 'kar-v-besar')
  for (const n of [1, 2, 3, 4]) { const lama = L.untuk(n).filter(j => !/^(cat|mah|oli|adm|omb|ter|ins|rap|ber|ban|gru|pas|mej|kep)\d$/.test(j)); assert.equal(lama.length, 19); for (const j of lama) for (const a of ['v', 'h']) for (const mm of [58, 80]) for (const k of ['w', 'c']) { const x = `${j}-${a}-${mm}-${k}`; assert.equal(D[x]?.foto.length, n, x); assert.ok(existsSync(new URL(`../booth/struk/${x}.webp`, import.meta.url)), x) } }
})
test('Kalender Sobek isi 2-4: hari ini, kemarin, dan besok ikut tanggal, juga saat ganti bulan', () => {
  const w = new Date('2027-03-01T04:00:00Z'), t = s => SB.isiTeks(s, w, '0001', 'id')
  assert.deepEqual(['{tgl}', '{hari}', '{tgl-1}', '{hari-1}', '{tgl+1}', '{hari+1}'].map(t), ['1', 'SENIN', '28', 'MINGGU', '2', 'SELASA']); assert.equal(t('kalender {Bulan} {thn}'), 'kalender Maret 2027')
  for (const k0 of ['kal3-v-58-w', 'kal3-v-80-w', 'kal3-v-st-w']) { if (D[k0].qr?.d) { assert.ok(D[k0].teks.some(x => /@d\+0\}/.test(x.t)), k0); continue } const T = D[k0].teks.map(x => x.t); for (const k of ['{tgl}', '{tgl-1}', '{tgl+1}', '{hari}', '{hari-1}', '{hari+1}']) assert.ok(T.includes(k), `${k0} ${k}`) }
})
test('voucher: pemilik memilih apakah boleh untuk strip dan 4R; halaman lama tetap menghasilkan voucher struk', async () => {
  const db = new PGlite({ extensions: { pgcrypto } }); for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/voucher-hidup.sql', 'booth/voucher-jenis.sql', 'booth/voucher-jenis.sql']) await db.exec(baca(f))
  const F = async () => (await db.query(`select pg_get_function_identity_arguments(oid) a, has_function_privilege('anon', oid, 'execute') anon, has_function_privilege('authenticated', oid, 'execute') masuk from pg_proc where proname = 'booth_voucher_create'`)).rows
  assert.deepEqual(await F(), [{ a: 'p_count integer, p_note text, p_hidup boolean, p_jenis text[]', anon: false, masuk: true }])
  await assert.rejects(db.query(`select booth_voucher_create(1, 'uji', false, array['strip'])`), /Khusus pemilik/)
  await db.exec(`create or replace function kk_owner_mfa() returns boolean language sql as 'select true'`)
  const v = async a => { const c = (await db.query(`select booth_voucher_create(${a}) v`)).rows[0].v[0]; return (await db.query('select layouts from booth_tickets where code = $1', [c])).rows[0].layouts }
  assert.deepEqual(await v(`1, 'uji'`), ['receipt']); const J = x => v(`p_count => 1, p_note => 'uji', p_jenis => array[${x}]`)
  assert.deepEqual(await J(`'struk'`), ['receipt']); assert.deepEqual(await J(`'strip'`), ['strip2', 'strip3', 'strip4']); assert.deepEqual(await J(`'4r'`), ['single'])
  assert.deepEqual(await J(`'struk','strip','4r'`), ['receipt', 'strip2', 'strip3', 'strip4', 'single'])
  await assert.rejects(J(`'card'`), /tidak dikenal/); await assert.rejects(v(`p_count => 1, p_note => 'uji', p_jenis => '{}'`), /tidak dikenal/)
  await db.exec(baca('booth/voucher-jenis-batal.sql')); assert.deepEqual((await F()).map(x => x.a), ['p_count integer, p_note text, p_hidup boolean'])
})
test('layar voucher hanya menampilkan isi vouchernya', () => {
  const isi = jual => new Function('S', 'tersedia', b.match(/const pilihanVoucher=[^\n]*/)[0] + ';return pilihanVoucher')({}, k => jual.includes(k)), f = isi(['struk', 'st', '4r'])
  assert.deepEqual(isi(['struk'])(['receipt', 'strip2', 'single']), ['receipt', 'hidup'])
  assert.deepEqual(f(['strip2', 'strip3', 'strip4']), ['st']); assert.deepEqual(f(['single']), ['4r']); assert.deepEqual(f(['strip2', 'single']), ['st', '4r'])
  assert.deepEqual(f(['receipt']), ['receipt', 'hidup']); assert.deepEqual(f(), ['receipt', 'hidup']); assert.deepEqual(f(['card']), [])
})
test('strip: harga dasar untuk 1 strip, paket kembar untuk 2 strip; pilihan kedua hanya muncul kalau dijual', () => {
  const f = (produk, S) => new Function('S', 'mmPaket', b.match(/const kertasDari=[^\n]*/)[0] + '\n' + b.match(/const kembar=l=>[^\n]*\n[^\n]*\n[^\n]*/)[0].replace(/kertasJual=.*/, 'x=0') .replace(/,x=0$/, '') + ';return{produkFoto,produkPilih,jatahStrip}')({ kiosk: { produk }, ...S })
  const satu = { id: 8, price: 25000, layouts: ['strip2', 'strip3', 'strip4'] }, dua = { id: 9, price: 38000, layouts: ['strip2', 'strip3', 'strip4', 'kembar'] }
  assert.equal(f([dua, satu], { kertas: 'st' }).produkPilih(), satu); assert.equal(f([satu, dua], { kertas: 'st', kembar: true }).produkPilih(), dua); assert.equal(f([satu], { kertas: 'st', kembar: true }).produkPilih(), satu)
  assert.equal(f([], { tiketGaya: dua.layouts }).jatahStrip(), 2); assert.equal(f([], { tiketGaya: satu.layouts }).jatahStrip(), 1); assert.equal(f([], { tiketGaya: null }).jatahStrip(), 1)
  assert.ok(!/dapat 2 strip|you get 2 strips/.test(b))
})
test('strip-kembar.sql: harga terpasang, diulang tidak menimpa, meja tahu 1 atau 2 strip, batal mengembalikan', async () => {
  const db = new PGlite({ extensions: { pgcrypto } }); for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/tambah-cetak.sql', 'kasir/cabang-c1.sql', 'booth/antrean-cetak.sql', 'booth/antrean-printer.sql', 'booth/paket-foto.sql', 'booth/strip-kembar.sql']) await db.exec(baca(f))
  await db.exec('update pos_items set active = true where id = (select kasir_item_id from booth_settings where id = 1)')
  const P = async () => (await db.query('select booth__produk(false) p')).rows[0].p.filter(p => /Strip/.test(p.name)).map(p => [p.name, Number(p.price), p.points, p.layouts.includes('kembar')])
  assert.deepEqual(await P(), [['Strip Foto', 25000, 30, false], ['Strip Foto Kembar', 28000, 45, true]])
  await db.exec(`update pos_variants set price = 35000 where name = 'Strip Foto Kembar'`); await db.exec(baca('booth/strip-kembar.sql')); assert.equal((await P())[1][1], 35000)
  const U = '22222222-1111-4111-8111-111111111111', A = 'aa'.repeat(16), M = '11'.repeat(16)
  await db.exec(`insert into auth.users(id, email) values ('${U}', 'a@uji.id'); insert into kk_staff(user_id, role, name) values ('${U}', 'pemilik', 'p')`)
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: U, role: 'authenticated', aal: 'aal2' })])
  await db.exec(`select booth_device_request('${A}', 'iPad'); select booth_device_decide('${A}', true)`)
  const cetak = async (layout, isi) => {
    const t = (await db.query(`insert into booth_tickets(code, method, status, layouts) values (booth__ticket_code(), 'voucher', 'dipakai', $1) returning id`, [isi])).rows[0].id
    const s = (await db.query(`insert into booth_sessions(device, started_by, layout, status, finished_at, ticket_id) values ($1, $2, $3, 'done', now(), $4) returning id`, [A, U, layout, t])).rows[0].id
    await db.query(`insert into booth_memories(session_id, token_hash, layout, photo_path, photo_sig, expires_at) values ($1, $2, $3, 'a/b/photo.jpg', 'r2', now() + interval '1 day')`, [s, s.replaceAll('-', '').repeat(2), layout])
    await db.query(`select booth_antre_kirim($1, $2, null, 102, 0, null)`, [A, s]); await db.query(`select booth_antre_meja($1, null, 102, false)`, [M])
    const j = (await db.query(`select booth_antre_ambil($1, null, 102) j`, [M])).rows[0].j; await db.query(`select booth_antre_tandai($1, $2, 'selesai', null)`, [M, j.id]); return j }
  assert.equal((await cetak('strip3', ['strip2', 'strip3', 'strip4'])).strip, 1); assert.equal((await cetak('strip4', ['strip2', 'strip3', 'strip4', 'kembar'])).strip, 2); assert.equal((await cetak('single', ['single'])).strip, null)
  await db.exec(baca('booth/strip-kembar-batal.sql')); assert.equal((await P()).length, 1); assert.ok(!('strip' in await cetak('strip3', ['strip3'])))
})

test('harga-booth-26des.sql: enam harga berubah + riwayat, diulang aman, harga ubahan pemilik tidak ditimpa, batal mengembalikan', async () => {
  const db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/paket-foto.sql']) await db.exec(baca(f))
  const N = ['Struk Kenangan 58 mm', 'Struk Hidup 58 mm', 'Struk Kenangan 80 mm', 'Struk Hidup 80 mm', 'Strip Foto', 'Foto 4R'], lama = [10000, 13000, 12000, 15000, 25000, 38000], baru = [8000, 10000, 10000, 12000, 18000, 28000]
  const item = (await db.query('select kasir_item_id i from booth_settings where id = 1')).rows[0].i
  for (const [i, n] of N.entries()) { const u = await db.query('update pos_variants set price = $1 where item_id = $2 and name = $3', [lama[i], item, n]); if (!u.affectedRows) await db.query('insert into pos_variants(item_id, name, price) values ($1, $2, $3)', [item, n, lama[i]]) }
  const H = async () => Promise.all(N.map(async n => (await db.query('select price from pos_variants where item_id = $1 and name = $2', [item, n])).rows[0].price)), R = async () => (await db.query('select count(*)::int n from pos_price_history')).rows[0].n
  const r0 = await R(); await db.exec(baca('booth/harga-booth-26des.sql')); assert.deepEqual(await H(), baru); assert.equal(await R(), r0 + 6)
  await db.exec(baca('booth/harga-booth-26des.sql')); assert.equal(await R(), r0 + 6)
  await db.exec(baca('booth/harga-booth-26des-batal.sql')); assert.deepEqual(await H(), lama)
  await db.query("update pos_variants set price = 30000 where item_id = $1 and name = 'Foto 4R'", [item])
  await assert.rejects(db.exec(baca('booth/harga-booth-26des.sql')), /sudah diubah pemilik/); await db.exec('rollback'); const h = await H(); assert.equal(h[5], 30000); assert.equal(h[0], 10000)
})
