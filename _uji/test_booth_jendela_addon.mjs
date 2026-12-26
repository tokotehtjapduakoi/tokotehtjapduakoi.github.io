// Jendela Tangan sebagai add-on berbayar di booth (pemilik 26 Des 2026: +Rp5.000 rata, untuk semua frame). Jalankan dari _uji/.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), b = baca('booth/booth.js').replace(/\r/g, '')
const potong = (a, z) => b.slice(b.indexOf(a), b.indexOf(z, b.indexOf(a)))
const paket = (produk, S = {}) => new Function('S', 'window', 'esc', 'ta', 'rupiah', `const BoothJendelaSesi=1;let st;const SB={FOTO:["4r","st","pt"]},mmStruk=()=>80,kertasFoto=()=>false;${potong('const kertasDari=', '\n// Ukuran yang dijual')};return{dijual,produkFoto,produkStruk,denganJendela,pilihAkhir,tombolJendela,jendela}`)({ kiosk: { produk }, kertas: 'st', ...S }, { BoothJendelaSesi: {} }, x => x, k => k, n => 'Rp' + n)
const P = (id, price, ...layouts) => ({ id, price, name: 'p' + id, layouts })
const dasar = [P(1, 8000, 'receipt', 'mm58'), P(2, 10000, 'receipt', 'hidup', 'mm58'), P(3, 18000, 'strip2', 'strip3', 'strip4'), P(4, 28000, 'strip2', 'strip3', 'strip4', 'kembar'), P(5, 28000, 'single'), P(6, 3000, 'cetak', 'mm58')]
const tambahan = dasar.slice(0, 5).map(p => P(p.id + 10, p.price + 5000, 'jendela', ...p.layouts))
test('tiap paket menemukan add-on miliknya sendiri; paket add-on tidak ikut tampil sebagai paket biasa', () => {
  const f = paket([...tambahan, ...dasar])
  for (const p of dasar.slice(0, 5)) assert.equal(f.denganJendela(p).id, p.id + 10)
  assert.equal(f.denganJendela(dasar[5]), null)
  assert.equal(f.produkFoto('st').id, 3); assert.equal(f.produkFoto('st', true).id, 4); assert.equal(f.produkFoto('4r').id, 5); assert.deepEqual(f.produkStruk().map(p => p.id), [1, 2])
})
test('add-on tidak pernah gratis: hanya terpakai kalau tamu menyalakannya, dan harganya harus lebih mahal', () => {
  assert.equal(paket([...dasar, ...tambahan]).pilihAkhir(dasar[4]).price, 28000)
  assert.equal(paket([...dasar, ...tambahan], { mauJendela: true }).pilihAkhir(dasar[4]).price, 33000)
  assert.equal(paket([...dasar, P(15, 28000, 'single', 'jendela')], { mauJendela: true }).pilihAkhir(dasar[4]).id, 5) // harga sama = salah atur, jangan dipakai
  const f = paket(dasar, { mauJendela: true }); assert.equal(f.tombolJendela(dasar[4]), ''); assert.equal(f.pilihAkhir(dasar[4]).id, 5) // belum dijual = tidak muncul
  assert.equal(paket(dasar, { tiketGaya: ['single'] }).jendela(), false); assert.equal(paket(dasar, { tiketGaya: null }).jendela(), false); assert.equal(paket(dasar, { tiketGaya: ['single', 'jendela'] }).jendela(), true)
  assert.doesNotMatch(potong('const pilihanVoucher=', 'function isiTiket'), /jendela/) // voucher gratis tidak membawa add-on
})
test('kasir: 7 paket mendapat add-on +Rp5.000, diulang tidak menimpa harga pemilik, batal mematikan', async () => {
  const db = new PGlite({ extensions: { pgcrypto } }); for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/tambah-cetak.sql', 'kasir/cabang-c1.sql', 'booth/antrean-cetak.sql', 'booth/antrean-printer.sql', 'booth/paket-foto.sql', 'booth/strip-kembar.sql']) await db.exec(baca(f))
  await db.exec('update pos_items set active = true where id = (select kasir_item_id from booth_settings where id = 1)')
  const A = async () => (await db.query('select booth__produk(false) p')).rows[0].p, pasang = () => db.exec(baca('booth/jendela-tangan.sql'))
  const lama = await A(), jual = lama.filter(p => !p.layouts.includes('cetak') && p.layouts.some(l => ['receipt', 'strip2', 'single'].includes(l))); assert.ok(jual.length >= 5, String(jual.length))
  await pasang(); const kini = await A(), baru = kini.filter(p => p.layouts.includes('jendela')); assert.equal(baru.length, jual.length)
  assert.deepEqual(kini.filter(p => !p.layouts.includes('jendela')), lama)
  for (const p of jual) { const q = baru.find(x => x.name === p.name + ' + Jendela Tangan'); assert.equal(Number(q.price), Number(p.price) + 5000); assert.deepEqual(q.layouts, [...p.layouts, 'jendela']); assert.equal(q.points, p.points == null ? null : p.points + 8) }
  await db.exec(`update pos_variants set price = 40000 where id = ${baru[0].id}`); await pasang(); const ulang = await A(); assert.equal(ulang.length, kini.length); assert.equal(Number(ulang.find(p => p.id === baru[0].id).price), 40000)
  assert.equal((await db.query(`select count(*)::int n from pos_price_history where variant_id = ${baru[0].id}`)).rows[0].n, 1)
  await db.exec(baca('booth/jendela-tangan-batal.sql')); assert.deepEqual(await A(), lama)
})
test('Salah Masuk Lukisan memakai foto biasa saat ada jendela; klip mentah tanpa jendela tidak ikut terkirim', () => {
  assert.match(baca('booth/komposisi.js'), /o\.struk&&!o\.jendela&&g\.BoothLukisan/); assert.match(b, /LK\.aktif\(S\.struk\)&&!jendela\(\)/); assert.match(b, /jendela:jendela\(\)/)
  assert.match(b, /bingkai\|\|\(kertasFoto\(\)\|\|jendela\(\)\?null:S\.motion\)/)
})
test('halaman booth memuat semua berkas jendela dan mengizinkan mesinnya', () => {
  const h = baca('booth/index.html'); assert.match(h, /script-src 'self' 'wasm-unsafe-eval'"/); const u = ['jendela/jendela.js', 'jendela/sesi.js', 'booth.js'].map(f => h.indexOf('src="' + f)); assert.ok(u[0] > 0 && u[0] < u[1] && u[1] < u[2])
  for (const f of ['pelacak.mjs', 'contoh.webp', 'mesin/hand_landmarker.task', 'mesin/vision_bundle.mjs']) assert.ok(existsSync(new URL('../booth/jendela/' + f, import.meta.url)), f)
  assert.match(b, /jendelaPilih:SJAWAL\(\),jendelaIsi:\[\],ulangi/) // tamu berikutnya mulai dari awal
})
test('video hidup: latar dicerminkan, tetapi jendela dan tulisannya digambar tegak (tidak ikut terbalik)', async () => {
  const kanvas = (width, height) => { let m = 1, simpan = []; const x = { translate() {}, scale(a) { m *= a }, save() { simpan.push(m) }, restore() { m = simpan.pop() }, setTransform(a) { m = a }, drawImage() { x.latar ??= m }, get arah() { return m } }; return { width, height, getContext: () => x } }
  const arah = [], w = { BoothJendela: { kanvas, olah: c => c, lukis: x => arah.push([x.latar, x.arah]) } }
  new Function('window', 'document', baca('booth/jendela/sesi.js'))(w, {})
  await w.BoothJendelaSesi.tempelKlip([kanvas(640, 360)], { rasio: .75, D: [{ nyambung: true, efek: 'koran' }, { efek: 'uang' }], isi: [null, kanvas(9, 9)] }, true)
  assert.deepEqual(arah, [[-1, 1], [-1, 1]])
})
