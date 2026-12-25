// Uji Edge Function kirim-nota-email dengan SMTP & database PALSU (tidak pernah menghubungi smtp.gmail.com/Supabase).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, isiEmail, PANTUN, golongkan, JEDA_MS } from '../supabase/functions/kirim-nota-email/inti.ts'

const ENV = { GMAIL_USER: 'nota.uji@gmail.com', GMAIL_APP_PASSWORD: 'abcdefghijklmnop', WA_CRON_SECRET: 'cron-palsu' }
const BARIS = { id: 7, email: 'rina@gmail.com', kode: 'ABCDE23456', no: 'K261219-004', total: 37000, at: '2026-12-19T05:00:00Z',
  nama: '<b>Rina</b>', baris: [{ qty: 2, item: 'Teh Tarik', varian: '14 oz', harga: 15000 }, { qty: 1, item: 'Es <script>', varian: 'SIZE L', harga: 7000, gratis: true }] }

function siapkan({ env = ENV, rows = [BARIS], galat, cek = false, jawab } = {}) {
  const panggil = [], surat = [], log = [], tidur = [], api = []
  let ditutup = 0
  const db = { rpc: async (fn, args) => { panggil.push([fn, args]); return fn === 'pos_email_ambil' ? { data: { rows, alasan: null }, error: null } : fn === 'pos_wa_cron_cek' ? { data: cek, error: null } : { data: 'ok', error: null } } }
  const kirim = async (m) => { surat.push(m); if (galat) throw new Error(galat) }
  const fetch = async (url, init) => { api.push({ url, init }); if (jawab instanceof Error) throw jawab; return jawab ? jawab() : Response.json({ id: 'msg_1' }) }
  return { d: { env: k => env[k] ?? '', db: () => db, kirim, fetch, tidur: async ms => { tidur.push(ms) }, selesai: async () => { ditutup++ }, log: s => log.push(s) },
    panggil, surat, log, tidur, api, ditutup: () => ditutup }
}
const cron = (s = 'cron-palsu') => new Request('https://x.supabase.co/functions/v1/kirim-nota-email', { method: 'POST', headers: { 'x-cron-secret': s } })
const hasil = p => p.filter(([f]) => f === 'pos_email_hasil').map(([, a]) => a)

test('sukses: email lewat Gmail, jeda antar-email, sambungan ditutup, sandi & alamat tidak di log', async () => {
  const s = siapkan({ rows: [BARIS, { ...BARIS, id: 8, email: 'budi@gmail.com' }] })
  const r = await handle(cron(), s.d)
  assert.deepEqual(await r.json(), { kirim: 2, ulang: 0, gagal: 0, alasan: null })
  assert.equal(s.surat[0].dari, 'Toko Teh Tjap Dua Koi <nota.uji@gmail.com>')
  assert.equal(s.surat[0].ke, 'rina@gmail.com')
  assert.ok(s.surat[0].html.includes('https://koi.dkandco.id/nota/?kode=ABCDE-23456'))
  assert.deepEqual(s.tidur, [JEDA_MS])
  assert.equal(s.ditutup(), 1)
  assert.deepEqual(hasil(s.panggil)[0], { p_id: 7, p_ok: true, p_msg: 'gmail', p_error: null, p_ulang: false })
  const g = siapkan({ galat: '535 5.7.8 Username and Password not accepted abcdefghijklmnop rina@gmail.com' })
  await handle(cron(), g.d)
  const h = hasil(g.panggil)[0]
  assert.equal(h.p_ok, false); assert.equal(h.p_ulang, false)
  const semua = g.log.join(' ') + h.p_error
  assert.ok(!semua.includes('abcdefghijklmnop') && !semua.includes('rina@gmail.com'))
  assert.ok(g.log.join(' ').includes('r***@gmail.com'))
})

test('EMAIL_FROM tidak bisa menyisipkan header', async () => {
  const s = siapkan({ env: { ...ENV, EMAIL_FROM: 'Koi\r\nBcc: x@y.id <a>' } })
  await handle(cron(), s.d)
  assert.ok(!/[\r\n<>]/.test(s.surat[0].dari.split(' <')[0]))
})

test('isi email: teks di-escape, tanpa "oz", voucher Rp0', () => {
  const e = isiEmail(BARIS)
  assert.ok(!e.html.includes('<script>') && e.html.includes('Es &lt;script&gt;'))
  assert.ok(!e.html.includes('<b>Rina</b>') && e.html.includes('&lt;b&gt;Rina'))
  assert.ok(!/oz/i.test(e.html + e.text) && e.html.includes('Teh Tarik SIZE&nbsp;M'))
  assert.ok(e.text.includes('1x Es <script> SIZE L (voucher)  Rp0'))
  assert.throws(() => isiEmail({ ...BARIS, kode: 'x"><a' }))
})

test('gagal tertutup: tanpa sandi 503, rahasia salah 401, GET 405', async () => {
  assert.equal((await handle(cron(), siapkan({ env: { GMAIL_USER: 'a@gmail.com', WA_CRON_SECRET: 'cron-palsu' } }).d)).status, 503)
  assert.equal((await handle(cron(), siapkan({ env: { RESEND_API_KEY: 're_x', WA_CRON_SECRET: 'cron-palsu' } }).d)).status, 200)  // Resend saja: jalan
  const s = siapkan()
  assert.equal((await handle(cron('salah-salah'), s.d)).status, 401)
  assert.equal(s.surat.length, 0)
  assert.equal((await handle(new Request('https://x/kirim-nota-email'), s.d)).status, 405)
  const v = siapkan({ env: { GMAIL_USER: 'a@gmail.com', GMAIL_APP_PASSWORD: 'p' }, cek: true })
  assert.equal((await handle(cron('a'.repeat(64)), v.d)).status, 200)
  assert.equal((await handle(cron('bukan-hex'), siapkan({ env: { GMAIL_USER: 'a', GMAIL_APP_PASSWORD: 'p' }, cek: true }).d)).status, 401)
})

test('kertas bergambar: dipakai bila ada; gagal atau jatah habis tetap terkirim sebagai teks', async () => {
  const gambar = new Uint8Array([1]), s = siapkan({ rows: [BARIS, { ...BARIS, id: 8 }, { ...BARIS, id: 9 }] })
  const isi = [async () => ({ html: 'kertas', gambar, cid: 'c' }), async () => null, async () => { throw new Error('rina@gmail.com') }]
  await handle(cron(), { ...s.d, kertas: () => isi.shift()() })
  assert.deepEqual(s.surat.map(m => [m.html === 'kertas', m.gambar]), [[true, gambar], [false, undefined], [false, undefined]])
  assert.deepEqual(hasil(s.panggil).map(h => [h.p_ok, h.p_msg]), [[true, 'gmail-kertas'], [true, 'gmail'], [true, 'gmail']])
  assert.ok(!s.log.join().includes('rina@'))
})

test('golongan galat SMTP', () => {
  assert.equal(golongkan('421 4.7.0 Try again later'), true)
  assert.equal(golongkan('550 5.4.5 Daily user sending quota exceeded'), true)
  assert.equal(golongkan('connection reset'), true)
  assert.equal(golongkan('535 5.7.8 Username and Password not accepted'), false)
  assert.equal(golongkan('550 5.1.1 The email account that you tried to reach does not exist'), false)
})

const RESEND = { ...ENV, RESEND_API_KEY: 're_PALSU123' }

const galatResend = (status, name = '') => () => Response.json({ name, message: 'rina@gmail.com re_PALSU123' }, { status })

test('ada RESEND_API_KEY: Resend dulu, Gmail tidak disentuh; kertas ikut, balasan ke Gmail nota, kunci per nota', async () => {
  const s = siapkan({ env: RESEND }), gambar = new Uint8Array([1, 2, 3])
  await handle(cron(), { ...s.d, kertas: async () => ({ html: '<img src="cid:c1">', gambar, cid: 'c1' }) })
  assert.equal(s.surat.length, 0); assert.equal(s.api.length, 1)
  assert.equal(s.api[0].url, 'https://api.resend.com/emails')
  assert.equal(s.api[0].init.headers.authorization, 'Bearer re_PALSU123')
  assert.equal(s.api[0].init.headers['idempotency-key'], 'nota-7')
  const b = JSON.parse(s.api[0].init.body)
  assert.deepEqual([b.to, b.from, b.reply_to], [['rina@gmail.com'], 'Toko Teh Tjap Dua Koi <nota@dkandco.id>', 'nota.uji@gmail.com'])
  assert.equal(b.html, '<img src="cid:c1">')
  assert.deepEqual(b.attachments, [{ filename: 'nota.png', content: 'AQID', content_type: 'image/png', content_id: 'c1' }])
  assert.equal(hasil(s.panggil)[0].p_msg, 'resend:kertas:msg_1')
  const t = siapkan({ env: RESEND })   // tanpa kertas: desain teks, tanpa lampiran
  await handle(cron(), t.d)
  const c = JSON.parse(t.api[0].init.body)
  assert.ok(c.html.includes('Ini nota pesananmu') || c.html.includes('ini nota pesananmu')); assert.ok(!('attachments' in c))
  assert.equal(hasil(t.panggil)[0].p_msg, 'resend:msg_1')
})

test('tanpa RESEND_API_KEY: hanya Gmail, Resend tidak pernah dipanggil', async () => {
  for (const galat of [undefined, '550 5.1.1 does not exist']) {
    const s = siapkan({ galat })
    await handle(cron(), s.d)
    assert.equal(s.api.length, 0); assert.equal(s.surat.length, 1)
    assert.equal(hasil(s.panggil)[0].p_ok, !galat)
  }
})

test('Resend menolak dengan jelas (kuota habis, domain belum diverifikasi, kunci salah): jatuh ke Gmail dengan kertas yang sama', async () => {
  for (const jawab of [galatResend(429, 'daily_quota_exceeded'), galatResend(429, 'monthly_quota_exceeded'), galatResend(403, 'validation_error'), galatResend(401, 'validation_error')]) {
    let gambar2 = 0
    const s = siapkan({ env: RESEND, jawab })
    await handle(cron(), { ...s.d, kertas: async () => { gambar2++; return { html: 'kertas', gambar: new Uint8Array([1]), cid: 'c' } } })
    assert.equal(s.surat.length, 1); assert.equal(s.surat[0].html, 'kertas'); assert.equal(gambar2, 1)
    assert.deepEqual([hasil(s.panggil)[0].p_ok, hasil(s.panggil)[0].p_msg], [true, 'gmail-kertas'])
  }
})

test('Resend tidak jelas (timeout, jaringan, 5xx, masih diproses): TIDAK lewat Gmail, diulang dengan kunci yang sama, sisa antrean dilepas', async () => {
  for (const jawab of [Object.assign(new Error('x'), { name: 'TimeoutError' }), new TypeError('fetch failed'), galatResend(500, 'application_error'), galatResend(409, 'concurrent_idempotent_requests')]) {
    const s = siapkan({ env: RESEND, jawab, rows: [BARIS, { ...BARIS, id: 8 }] })
    assert.deepEqual(await (await handle(cron(), s.d)).json(), { kirim: 0, ulang: 1, gagal: 0, alasan: null })
    assert.equal(s.surat.length, 0); assert.equal(s.api.length, 1); assert.equal(s.ditutup(), 1)
    const h = hasil(s.panggil)
    assert.deepEqual(h.map(x => [x.p_id, x.p_ok, x.p_ulang]), [[7, false, true]])
    assert.ok(!/re_PALSU123|rina@/.test(h[0].p_error + s.log.join()))
    const u = siapkan({ env: RESEND })
    await handle(cron(), u.d)
    assert.equal(u.api[0].init.headers['idempotency-key'], s.api[0].init.headers['idempotency-key'])
  }
})

test('kunci nota sudah pernah diterima Resend dengan isi lain: dianggap terkirim, tidak dikirim dua kali', async () => {
  const s = siapkan({ env: RESEND, jawab: galatResend(409, 'invalid_idempotent_request') })
  await handle(cron(), s.d)
  assert.equal(s.surat.length, 0)
  assert.deepEqual([hasil(s.panggil)[0].p_ok, hasil(s.panggil)[0].p_msg], [true, 'resend:sudah-diterima'])
})

test('Resend dan Gmail sama-sama gagal: galat keduanya dicatat tanpa kunci/alamat; diulang bila salah satu sementara', async () => {
  for (const [galat, jawab, ulang] of [
    ['535 5.7.8 Username and Password not accepted', galatResend(403, 'validation_error'), false],
    ['535 5.7.8 bad', galatResend(429, 'rate_limit_exceeded'), true],
    ['421 4.7.0 later', galatResend(422), true]]) {
    const s = siapkan({ env: RESEND, galat, jawab })
    await handle(cron(), s.d)
    const h = hasil(s.panggil)[0]
    assert.equal(h.p_ok, false); assert.equal(h.p_ulang, ulang)
    assert.ok(h.p_error.startsWith('resend: ') && h.p_error.includes('| gmail: '))
    assert.ok(!h.p_error.includes('re_PALSU123') && !h.p_error.includes('rina@gmail.com'))
  }
})

const KARTU = { ...BARIS, tarikan: 2, sampai: '2026-12-20T05:14:00Z', cap: true, hadiah: { poin: 30, nama: '1 minuman SIZE M gratis' } }

test('Tahap 35: kartu koi sesuai data database (jumlah, batas waktu, hadiah, cap)', () => {
  const e = isiEmail(KARTU)
  assert.equal(e.subjek, 'Nota Rp37.000 dari Tjap Dua Koi, dapat 2 kartu koi (K261219-004)')
  for (const x of ['2 tarikan kartu koi', 'Koi mana yang kamu dapat?', 'alt="Tarik kartu koimu"', 'minum-teh-tarik.png', 'Kumpulkan 30 poin, tukar jadi 1 minuman SIZE M gratis.', '+ 1 cap kunjungan', 'Berlaku sampai Minggu, 20 Des pukul 13.14', 'pembuka-teh-tarik.gif', 'f-kartu.gif']) assert.ok(e.html.includes(x), x)
  assert.ok(e.text.includes('Kamu dapat 2 tarikan kartu koi') && e.text.includes('Kode berlaku sampai Minggu'))
  assert.ok(isiEmail({ ...KARTU, tarikan: 30 }).html.includes('Poinmu pasti cukup untuk 1 minuman SIZE M gratis.'))
  assert.ok(!isiEmail({ ...KARTU, tarikan: 29 }).html.includes('pasti cukup'))
  assert.ok(!isiEmail({ ...KARTU, cap: false }).html.includes('cap kunjungan'))
  assert.ok(!isiEmail({ ...KARTU, hadiah: null }).html.includes('gratis.'))
})

test('tanpa tarikan (belanja kecil / SQL Tahap 35 belum ada): tidak menjanjikan kartu', () => {
  for (const b of [BARIS, { ...KARTU, tarikan: 0 }]) {
    const e = isiEmail(b)
    assert.ok(!/tarikan|f-kartu|f-tombol|undefined|NaN|null/.test(e.html + e.text + e.subjek))
    assert.ok(e.html.includes('Lihat nota online'))
  }
})

test('potongan, nama menu huruf besar, isi berbahaya, banyak baris < 102 KB', () => {
  const e = isiEmail({ ...KARTU, total: 25000, baris: [{ qty: 2, item: 'MILO TEH TARIK', varian: 'SIZE M', harga: 15000, opsi: '<i>less</i>' }] })
  assert.ok(e.html.includes('Milo Teh Tarik SIZE&nbsp;M') && e.html.includes('−Rp5.000') && e.text.includes('Potongan -Rp5.000'))
  assert.ok(!e.html.includes('<i>') && !isiEmail({ ...KARTU, hadiah: { poin: 30, nama: '<img src=x>' } }).html.includes('<img src=x>'))
  const b = isiEmail({ ...KARTU, nama: 'W'.repeat(30), baris: Array(60).fill(KARTU.baris[0]) })
  assert.ok(Buffer.byteLength(b.html) < 90000)
})

test('gambar minuman sesuai pesanan, pantun tetap untuk nota yang sama, semua gambar ada di repo', async () => {
  const { existsSync } = await import('node:fs')
  const semua = ['MILO TEH TARIK', 'MATCHA TEH TARIK', 'HOUJICHA TEH TARIK', 'TEH TARIK TJAP DUA KOI', 'Roti (hadiah)'].map(item => ({ qty: 1, item, varian: 'SIZE M', harga: 1000 }))
  const h = isiEmail({ ...KARTU, baris: semua }).html
  for (const x of ['milo-teh-tarik', 'matcha-teh-tarik', 'houjicha-teh-tarik', 'teh-tarik']) assert.equal(h.split(`/minum-${x}.png`).length, 2, x)
  for (const m of (h + isiEmail(BARIS).html).matchAll(/assets\/email\/([\w.-]+)/g)) assert.ok(existsSync(new URL('../assets/email/' + m[1], import.meta.url)), m[1])
  assert.equal(isiEmail(KARTU).html, isiEmail(KARTU).html)
  assert.ok(PANTUN.some(p => isiEmail(KARTU).text.includes(p.join('\n'))) && PANTUN.every(p => p.length === 4))
  assert.ok(new Set([...Array(40)].map((_, i) => isiEmail({ ...KARTU, no: 'K261219-' + i }).text.split('\n').at(-7))).size >= 5)
})

test('cup besar di pembuka ikut pesanan; campur = dua cup; tanpa minuman = teh tarik', async () => {
  const { existsSync } = await import('node:fs')
  const buka = (...m) => isiEmail({ ...KARTU, baris: m.map(item => ({ qty: 1, item, varian: 'SIZE M', harga: 1000 })) }).html.match(/pembuka-([\w-]+)\.gif/)[1]
  assert.equal(buka('MATCHA TEH TARIK', 'TEH TARIK TJAP DUA KOI'), 'teh-tarik_matcha-teh-tarik')
  assert.equal(buka('MILO TEH TARIK', 'MILO TEH TARIK', 'iPadBooth'), 'milo-teh-tarik')
  assert.equal(buka('HOUJICHA TEH TARIK', 'MILO TEH TARIK', 'MATCHA TEH TARIK'), 'milo-teh-tarik_houjicha-teh-tarik')
  const m = ['TEH TARIK TJAP DUA KOI', 'MILO TEH TARIK', 'MATCHA TEH TARIK', 'HOUJICHA TEH TARIK']
  for (const a of m) for (const b of m) assert.ok(existsSync(new URL(`../assets/email/pembuka-${buka(a, b)}.gif`, import.meta.url)), a + b)
  assert.equal(buka('iPadBooth', 'MATCHA TEH TARIK'), 'matcha-teh-tarik')
  assert.equal(buka('HOUJICHA TEH TARIK'), 'houjicha-teh-tarik')
  assert.equal(buka('iPadBooth'), 'teh-tarik')
})
