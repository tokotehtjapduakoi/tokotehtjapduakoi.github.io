// Uji Edge Function kirim-nota-email dengan Resend & database PALSU (tidak pernah menghubungi api.resend.com/Supabase).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, isiEmail } from '../supabase/functions/kirim-nota-email/inti.ts'

const ENV = { RESEND_API_KEY: 're_PALSU123', WA_CRON_SECRET: 'cron-palsu' }
const BARIS = { id: 7, email: 'rina@gmail.com', kode: 'ABCDE23456', no: 'K261219-004', total: 37000, at: '2026-12-19T05:00:00Z',
  nama: '<b>Rina</b>', baris: [{ qty: 2, item: 'Teh Tarik', varian: '14 oz', harga: 15000 }, { qty: 1, item: 'Es <script>', varian: 'SIZE L', harga: 7000, gratis: true }] }

function siapkan({ env = ENV, rows = [BARIS], jawab, cek = false } = {}) {
  const panggil = [], kirim = [], log = []
  const db = { rpc: async (fn, args) => { panggil.push([fn, args]); return fn === 'pos_email_ambil' ? { data: { rows, alasan: null }, error: null } : fn === 'pos_wa_cron_cek' ? { data: cek, error: null } : { data: 'ok', error: null } } }
  const fetch = async (url, init) => { kirim.push({ url, init }); if (jawab instanceof Error) throw jawab; return jawab ? jawab() : Response.json({ id: 'msg_1' }) }
  return { d: { env: k => env[k] ?? '', db: () => db, fetch, log: s => log.push(s) }, panggil, kirim, log }
}
const cron = (s = 'cron-palsu') => new Request('https://x.supabase.co/functions/v1/kirim-nota-email', { method: 'POST', headers: { 'x-cron-secret': s } })
const hasil = p => p.filter(([f]) => f === 'pos_email_hasil').map(([, a]) => a)

test('sukses: email ke Resend dengan kunci idempoten, hasil dicatat, kunci & alamat tidak di log', async () => {
  const { d, panggil, kirim, log } = siapkan({ jawab: () => new Response('{"message":"x"}', { status: 422 }) })
  const ok = siapkan()
  const r = await handle(cron(), ok.d)
  assert.deepEqual(await r.json(), { kirim: 1, ulang: 0, gagal: 0, alasan: null })
  assert.equal(ok.kirim[0].url, 'https://api.resend.com/emails')
  assert.equal(ok.kirim[0].init.headers.authorization, 'Bearer re_PALSU123')
  assert.equal(ok.kirim[0].init.headers['idempotency-key'], 'nota-7')
  const b = JSON.parse(ok.kirim[0].init.body)
  assert.deepEqual(b.to, ['rina@gmail.com']); assert.equal(b.from, 'Toko Teh Tjap Dua Koi <nota@dkandco.id>')
  assert.ok(b.html.includes('https://koi.dkandco.id/nota/?kode=ABCDE-23456'))
  assert.deepEqual(hasil(ok.panggil), [{ p_id: 7, p_ok: true, p_msg: 'msg_1', p_error: null, p_ulang: false }])
  await handle(cron(), d)
  assert.equal(hasil(panggil)[0].p_ulang, false)
  assert.ok(!log.join(' ').includes('rina@gmail.com') && !log.join(' ').includes('re_PALSU123'))
  assert.ok(log.join(' ').includes('r***@gmail.com'))
})

test('isi email: teks di-escape, tanpa "oz", voucher Rp0', () => {
  const e = isiEmail(BARIS)
  assert.ok(!e.html.includes('<script>') && e.html.includes('Es &lt;script&gt;'))
  assert.ok(!e.html.includes('<b>Rina</b>') && e.html.includes('&lt;b&gt;Rina'))
  assert.ok(!/oz/i.test(e.html + e.text) && e.html.includes('Teh Tarik SIZE M'))
  assert.ok(e.text.includes('1x Es <script> SIZE L (voucher)  Rp0'))
  assert.throws(() => isiEmail({ ...BARIS, kode: 'x"><a' }))
})

test('gagal tertutup: tanpa kunci 503, rahasia salah 401, GET 405', async () => {
  assert.equal((await handle(cron(), siapkan({ env: { WA_CRON_SECRET: 'cron-palsu' } }).d)).status, 503)
  const s = siapkan()
  assert.equal((await handle(cron('salah-salah'), s.d)).status, 401)
  assert.equal(s.kirim.length, 0)
  assert.equal((await handle(new Request('https://x/kirim-nota-email'), s.d)).status, 405)
  const v = siapkan({ env: { RESEND_API_KEY: 'k' }, cek: true })
  assert.equal((await handle(cron('a'.repeat(64)), v.d)).status, 200)       // tanpa WA_CRON_SECRET: dicek ke Vault
  assert.equal((await handle(cron('bukan-hex'), siapkan({ env: { RESEND_API_KEY: 'k' }, cek: true }).d)).status, 401)
})

test('429/5xx/jaringan diulang, 4xx lain gagal', async () => {
  for (const [jawab, ulang] of [[() => new Response('{}', { status: 429 }), true], [() => new Response('{}', { status: 503 }), true],
    [new TypeError('fetch failed'), true], [() => new Response('{"name":"validation_error","message":"bad to rina@gmail.com"}', { status: 422 }), false]]) {
    const s = siapkan({ jawab })
    await handle(cron(), s.d)
    const h = hasil(s.panggil)[0]
    assert.equal(h.p_ok, false); assert.equal(h.p_ulang, ulang)
    assert.ok(!String(h.p_error).includes('rina@gmail.com'))
  }
})
