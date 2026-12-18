// Uji Edge Function kirim-nota-email dengan SMTP & database PALSU (tidak pernah menghubungi smtp.gmail.com/Supabase).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, isiEmail, golongkan, JEDA_MS } from '../supabase/functions/kirim-nota-email/inti.ts'

const ENV = { GMAIL_USER: 'nota.uji@gmail.com', GMAIL_APP_PASSWORD: 'abcdefghijklmnop', WA_CRON_SECRET: 'cron-palsu' }
const BARIS = { id: 7, email: 'rina@gmail.com', kode: 'ABCDE23456', no: 'K261219-004', total: 37000, at: '2026-12-19T05:00:00Z',
  nama: '<b>Rina</b>', baris: [{ qty: 2, item: 'Teh Tarik', varian: '14 oz', harga: 15000 }, { qty: 1, item: 'Es <script>', varian: 'SIZE L', harga: 7000, gratis: true }] }

function siapkan({ env = ENV, rows = [BARIS], galat, cek = false } = {}) {
  const panggil = [], surat = [], log = [], tidur = []
  let ditutup = 0
  const db = { rpc: async (fn, args) => { panggil.push([fn, args]); return fn === 'pos_email_ambil' ? { data: { rows, alasan: null }, error: null } : fn === 'pos_wa_cron_cek' ? { data: cek, error: null } : { data: 'ok', error: null } } }
  const kirim = async (m) => { surat.push(m); if (galat) throw new Error(galat) }
  return { d: { env: k => env[k] ?? '', db: () => db, kirim, tidur: async ms => { tidur.push(ms) }, selesai: async () => { ditutup++ }, log: s => log.push(s) },
    panggil, surat, log, tidur, ditutup: () => ditutup }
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
  assert.deepEqual(hasil(s.panggil)[0], { p_id: 7, p_ok: true, p_msg: null, p_error: null, p_ulang: false })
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
  assert.ok(!/oz/i.test(e.html + e.text) && e.html.includes('Teh Tarik SIZE M'))
  assert.ok(e.text.includes('1x Es <script> SIZE L (voucher)  Rp0'))
  assert.throws(() => isiEmail({ ...BARIS, kode: 'x"><a' }))
})

test('gagal tertutup: tanpa sandi 503, rahasia salah 401, GET 405', async () => {
  assert.equal((await handle(cron(), siapkan({ env: { GMAIL_USER: 'a@gmail.com', WA_CRON_SECRET: 'cron-palsu' } }).d)).status, 503)
  const s = siapkan()
  assert.equal((await handle(cron('salah-salah'), s.d)).status, 401)
  assert.equal(s.surat.length, 0)
  assert.equal((await handle(new Request('https://x/kirim-nota-email'), s.d)).status, 405)
  const v = siapkan({ env: { GMAIL_USER: 'a@gmail.com', GMAIL_APP_PASSWORD: 'p' }, cek: true })
  assert.equal((await handle(cron('a'.repeat(64)), v.d)).status, 200)
  assert.equal((await handle(cron('bukan-hex'), siapkan({ env: { GMAIL_USER: 'a', GMAIL_APP_PASSWORD: 'p' }, cek: true }).d)).status, 401)
})

test('golongan galat SMTP', () => {
  assert.equal(golongkan('421 4.7.0 Try again later'), true)
  assert.equal(golongkan('550 5.4.5 Daily user sending quota exceeded'), true)
  assert.equal(golongkan('connection reset'), true)
  assert.equal(golongkan('535 5.7.8 Username and Password not accepted'), false)
  assert.equal(golongkan('550 5.1.1 The email account that you tried to reach does not exist'), false)
})
