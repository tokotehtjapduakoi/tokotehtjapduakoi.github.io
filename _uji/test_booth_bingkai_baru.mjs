// Bingkai baru 44 bentuk (pemilik 31 Des 2026). Gambarnya dipasang RANCANGAN/koi/booth-desain-cetak/cetak-foto/dua-belas/panggang_baru.py di nama berkas yang sama dengan bingkai lama.
// Konsep yang sudah baru dikenali dari qr.d (warna kertas di belakang QR) di struk/daftar.json.
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const R = createRequire(import.meta.url), SB = R('../booth/struk-bingkai.js'), T = R('../booth/qr-tema.js'), baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const D = JSON.parse(baca('booth/struk/daftar.json')), MENYUSUL = ['ins', 'rap', 'ber', 'ban', 'gru', 'pas', 'mej', 'kep']
const satu = q => [].concat(q)[0], baru = [...new Set(Object.keys(D).filter(k => satu(D[k].qr).d).map(k => k.split('-')[0].replace(/\d$/, '')))]

test('tanggal turunan: semua angka kalender mengikuti hari foto di Samarinda', () => {
  const isi = (s, iso, l = 'id') => SB.isiTeks(s, new Date(iso), '0001', l), jumat = '2027-05-07T04:00:00Z' // Jumat 7 Mei 2027
  assert.equal(isi('{a@d+0} {n@d-1} {h@d+1} {h3@d+2} {p@d+0}', jumat), '07 6 SABTU MIN 07.05.27')
  assert.equal(isi('{h@s+0} {n@s+0}, {h@m} {n@m}', jumat), 'SENIN 10, MINGGU 9') // Senin dan Minggu berikutnya
  assert.equal(isi('{n@a} {b@a}, {n@w} {b@w}', jumat), '31 MEI, 1 JUNI') // akhir bulan, awal bulan depan
  assert.equal(isi('{p@t+1} {t1@d+0}|{t2@d+0} {b3@b+2} {B@b-5}', jumat), '07.05.28 20|27 JUL Desember')
  assert.equal(isi('{n@b+1} {b@b+1}', '2027-01-31T04:00:00Z'), '28 FEBRUARI') // tanggal 31 tidak meloncat dua bulan
  assert.equal(isi('{h@d+0}', '2026-12-27T17:00:00Z'), 'SENIN'); assert.equal(isi('{h@d+0} {b@d+0}', jumat, 'en'), 'FRIDAY MAY')
})

const kanvas = catat => (w, h) => { const x = new Proxy({ measureText: s => ({ width: s.length * 10 }), getTransform: () => ({ a: 1 }) }, { get: (o, k) => k in o ? o[k] : (...a) => { catat.push([k, ...a, o.fillStyle, o.strokeStyle, o.lineWidth]) } }); return { width: w, height: h, getContext: () => x } }
// Mesin dengan daftar buatan, tanpa jaringan dan tanpa layar.
async function mesin(daftar, tambah = {}) {
  const g = { document: { fonts: { load: async () => [] } }, URL: { createObjectURL: () => '', revokeObjectURL() {} }, Image: class { set src(_) { queueMicrotask(() => this.onload()) } }, fetch: async u => ({ ok: true, json: async () => daftar, blob: async () => u }), ...tambah }; g.window = g
  new Function('window', 'document', 'fetch', 'Image', 'URL', 'module', baca('booth/struk-bingkai.js'))(g, g.document, g.fetch, g.Image, g.URL, undefined); await g.StrukBingkai.muatDaftar(); return g }
const LEMBAR = { w: 100, h: 200, foto: [{ x: 50, y: 50, w: 30, h: 40, r: 0 }], qr: { x: 10, y: 100, s: 60, k: 1, d: '#ABCDEF' }, teks: [{ t: '{dmy}', x: 50, y: 190, f: '700 20px Oswald', c: '#111111', ls: 0, a: 'center', g: '#FFEEDD', gw: 6 }] }

test('tanggal bergaris tepi: garis dilukis dulu, isi hurufnya di atasnya', async () => {
  const g = await mesin({ 'ter1-v-4r-w': LEMBAR }), c = []; await g.StrukBingkai.pakai('ter1', 'v', '4r')
  g.StrukBingkai.rangkai({ struk: { jenis: 'ter1', arah: 'v', mm: '4r' }, shots: [], ringan: true, waktu: new Date('2027-05-07T04:00:00Z') }, () => {}, kanvas(c))
  const s = c.findIndex(x => x[0] === 'strokeText'), f = c.findIndex(x => x[0] === 'fillText'); assert.ok(s >= 0 && s < f); assert.deepEqual(c[s].slice(1, 4), ['07.05.27', 50, 190]); assert.deepEqual(c[s].slice(-2), ['#FFEEDD', 6]); assert.equal(c[f].at(-3), '#111111')
})
test('dasar QR memakai warna kertas bendanya; bingkai lama tetap memakai warna temanya', async () => {
  for (const [d, mau] of [['#ABCDEF', '#ABCDEF'], [undefined, T.GAYA.ter[4]]]) {
    const g = await mesin({ 'ter1-v-4r-w': { ...LEMBAR, qr: { ...LEMBAR.qr, d } } }, { qrcode: () => ({ addData() {}, make() {}, getModuleCount: () => 25, isDark: () => false }), QrTema: { gaya: T.gaya, gambar() {} } }), c = []
    await g.StrukBingkai.pakai('ter1', 'v', '4r'); g.StrukBingkai.rangkai({ struk: { jenis: 'ter1', arah: 'v', mm: '4r' }, shots: [], ringan: true }, () => {}, kanvas(c))
    assert.equal(c.find(x => x[0] === 'fillRect' && x[1] === 10 && x[2] === 100)[5], mau) }
})
test('Salah Masuk Lukisan versi baru: lubangnya sudah oval di bingkai, jadi lukisan lama tidak dilukis lagi', async () => {
  for (const [o, mau] of [[[10, 14], false], [undefined, true]]) { const w = {}; new Function('window', baca('booth/lukisan.js'))(w)
    await mesin({ 'luk1-v-4r-w': { ...LEMBAR, foto: [{ ...LEMBAR.foto[0], o }] } }, { BoothLukisan: w.BoothLukisan }); assert.equal(w.BoothLukisan.aktif('luk1'), mau); assert.equal(w.BoothLukisan.aktif('ter1'), false) }
})
test('konsep yang belum dipasang tidak pernah tampil, tetapi tempatnya sudah ada', () => {
  const tampil = new Set(SB.URUT.map(SB.konsep)), punya = new Set(Object.keys(D).map(k => k.split('-')[0].replace(/\d$/, '')))
  for (const k of tampil) assert.ok(punya.has(k), `${k} tampil tanpa gambar`)
  for (const k of MENYUSUL) { assert.equal(tampil.has(k), punya.has(k), k); assert.ok(T.GAYA[k], `${k} gaya QR`); assert.equal(SB.MENYUSUL[k].length, 2, k); assert.match(baca('booth/booth.js').match(/const KELOMPOK=.*/)[0], new RegExp(`"${k}"`)) }
})
test('tiap konsep baru lengkap 44 bentuk: foto 3:4 atau 4:3, QR cukup besar, dan tanggal di tiap kartu', () => {
  assert.ok(baru.includes('ter'))
  for (const t of baru) { let n = 0
    for (const a of ['v', 'h']) for (const [mm, isi] of [['80p', [1, 2, 3, 4]], ['58p', [1, 2, 3, 4]], ['4r', [1, 2, 3, 4]], ['st', [2, 3, 4]], ['pt', [2, 3, 4, 5, 6, 7, 8]]]) for (const j of isi) { n++
      for (const w of mm.endsWith('p') ? ['w', 'c'] : ['w']) { const k = `${t}${j}-${a}-${mm}-${w}`, m = D[k]; assert.ok(m, k); assert.ok(existsSync(new URL(`../booth/struk/${k}.webp`, import.meta.url)), k); assert.ok(!m.mini, k)
        for (const f of m.foto) { const r = f.w / f.h; assert.ok(Math.min(Math.abs(r - .75), Math.abs(r - 4 / 3)) < .02, `${k} rasio ${r}`) }
        for (const q of [].concat(m.qr)) { assert.match(q.d, /^#[0-9a-f]{6}$/i, k); assert.ok(q.s >= (mm.endsWith('p') ? 132 : 100), `${k} QR ${q.s}`) } // struk: 25+7,5 kotak x 4 titik; kertas foto: batas yang sama dengan bingkai lama
        assert.ok(m.teks.filter(x => /\{(dmy|p@)/.test(x.t)).length >= [].concat(m.qr).length, `${k} tanggal`) } }
    assert.equal(n, 44, t) }
})
