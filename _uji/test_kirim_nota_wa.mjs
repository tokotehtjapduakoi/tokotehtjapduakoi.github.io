// Uji Edge Function kirim-nota-wa dengan Meta & database PALSU (tidak pernah menghubungi graph.facebook.com/Supabase).
// Jalankan dari _uji/: node --test test_kirim_nota_wa.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { handle, WAJIB_KIRIM, WAJIB_HOOK, badanPesan } from '../supabase/functions/kirim-nota-wa/inti.ts'

const RAHASIA = { WHATSAPP_TOKEN: 'TOKENPALSU123', WHATSAPP_PHONE_ID: '999', WHATSAPP_TEMPLATE: 'nota_pembelian', WA_VERIFY_TOKEN: 'verif-palsu',
  WA_APP_SECRET: 'appsecret-palsu', WA_CRON_SECRET: 'cron-palsu' }
const BARIS = { id: 7, phone: '6281234567890', kode: 'ABCDE23456', no: 'K261218-004', total: 37000, attempts: 0 }

function siapkan({ env = RAHASIA, rows = [BARIS], alasan = null, jawab, cek = false } = {}) {
  const panggil = [], kirim = [], log = []
  const db = { rpc: async (fn, args) => { panggil.push([fn, args]); return fn === 'pos_wa_ambil' ? { data: { rows, alasan }, error: null } : fn === 'pos_wa_cron_cek' ? { data: cek, error: null } : { data: 'ok', error: null } } }
  const fetch = async (url, init) => { kirim.push({ url, init }); if (jawab instanceof Error) throw jawab; return jawab ? jawab() : Response.json({ messages: [{ id: 'wamid.SATU' }] }) }
  return { d: { env: k => env[k] ?? '', db: () => db, fetch, log: s => log.push(s) }, panggil, kirim, log }
}
const cron = (s = 'cron-palsu') => new Request('https://x.supabase.co/functions/v1/kirim-nota-wa', { method: 'POST', headers: { 'x-cron-secret': s } })
const hasil = p => p.filter(([f]) => f === 'pos_wa_hasil').map(([, a]) => a)

test('sukses: template utility dikirim ke Graph API, hasil dicatat, token & nomor tidak di log', async () => {
  const { d, panggil, kirim, log } = siapkan()
  const r = await handle(cron(), d)
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { kirim: 1, ulang: 0, gagal: 0, alasan: null })
  assert.equal(kirim[0].url, 'https://graph.facebook.com/v23.0/999/messages')
  assert.equal(kirim[0].init.headers.authorization, 'Bearer TOKENPALSU123')
  const b = JSON.parse(kirim[0].init.body)
  assert.equal(b.type, 'template'); assert.equal(b.template.name, 'nota_pembelian'); assert.equal(b.template.language.code, 'id')
  assert.deepEqual(b.template.components, [
    { type: 'body', parameters: [{ type: 'text', text: 'K261218-004' }, { type: 'text', text: 'Rp37.000' }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'ABCDE-23456' }] }])
  assert.deepEqual(hasil(panggil), [{ p_id: 7, p_ok: true, p_wamid: 'wamid.SATU', p_error: null, p_ulang: false }])
  assert.ok(!log.join('\n').includes('TOKENPALSU123') && !log.join('\n').includes('6281234567890'))
})

test('4xx (nomor bukan WA / template ditolak): gagal tanpa ulang, galat tanpa token & nomor lengkap', async () => {
  const { d, panggil, log } = siapkan({ jawab: () => Response.json({ error: { code: 131026, message: 'Recipient 6281234567890 not on WhatsApp TOKENPALSU123' } }, { status: 400 }) })
  const r = await (await handle(cron(), d)).json()
  assert.deepEqual(r, { kirim: 0, ulang: 0, gagal: 1, alasan: null })
  const [h] = hasil(panggil)
  assert.equal(h.p_ok, false); assert.equal(h.p_ulang, false)
  assert.match(h.p_error, /^400 131026/)
  for (const s of [h.p_error, log.join('\n')]) { assert.ok(!s.includes('TOKENPALSU123')); assert.ok(!s.includes('6281234567890')); assert.ok(s.includes('7890')) }
})

test('5xx, 429, dan jaringan putus: diulang (backoff diatur database)', async () => {
  for (const jawab of [() => new Response('x', { status: 503 }), () => Response.json({ error: { code: 4 } }, { status: 429 }), new TypeError('fetch failed')]) {
    const { d, panggil } = siapkan({ jawab })
    assert.deepEqual(await (await handle(cron(), d)).json(), { kirim: 0, ulang: 1, gagal: 0, alasan: null })
    assert.equal(hasil(panggil)[0].p_ulang, true)
  }
})

test('batas harian/bulanan tercapai: database tidak memberi baris, tidak ada yang dikirim', async () => {
  const { d, kirim } = siapkan({ rows: [], alasan: 'batas_harian' })
  assert.deepEqual(await (await handle(cron(), d)).json(), { kirim: 0, ulang: 0, gagal: 0, alasan: 'batas_harian' })
  assert.equal(kirim.length, 0)
})

test('rahasia kirim kurang satu saja: 503, tidak membaca database, tidak mengirim', async () => {
  for (const k of WAJIB_KIRIM) {
    const { d, panggil, kirim } = siapkan({ env: { ...RAHASIA, [k]: '' } })
    assert.equal((await handle(cron(), d)).status, 503, k)
    assert.equal(panggil.length + kirim.length, 0, k)
  }
})

test('pintu kirim tanpa x-cron-secret yang benar: 401', async () => {
  for (const s of ['', 'cron-salah', 'cron-palsuX']) {
    const { d, panggil } = siapkan()
    assert.equal((await handle(cron(s), d)).status, 401)
    assert.equal(panggil.length, 0)
  }
})

const hook = (badan, tanda) => new Request('https://x.supabase.co/functions/v1/kirim-nota-wa/webhook', { method: 'POST', body: badan, headers: tanda == null ? {} : { 'x-hub-signature-256': tanda } })
const tandai = (s, k = 'appsecret-palsu') => 'sha256=' + createHmac('sha256', k).update(s).digest('hex')
const STATUS = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [
  { id: 'wamid.SATU', status: 'delivered' }, { id: 'wamid.DUA', status: 'failed', errors: [{ code: 131049, title: 'Ecosystem limit' }] }] } }] }] })

test('webhook: tanda tangan salah/kosong/kunci lain ditolak 401 tanpa menyentuh database', async () => {
  for (const t of [null, '', 'sha256=00', tandai(STATUS, 'kunci-lain'), tandai(STATUS + ' ')]) {
    const { d, panggil } = siapkan()
    assert.equal((await handle(hook(STATUS, t), d)).status, 401)
    assert.equal(panggil.length, 0)
  }
})

test('webhook: tanda tangan benar -> status sampai/gagal dicatat', async () => {
  const { d, panggil } = siapkan()
  const r = await handle(hook(STATUS, tandai(STATUS)), d)
  assert.equal(r.status, 200)
  assert.deepEqual(panggil, [['pos_wa_status', { p_wamid: 'wamid.SATU', p_status: 'delivered', p_error: null }],
    ['pos_wa_status', { p_wamid: 'wamid.DUA', p_status: 'failed', p_error: '131049 Ecosystem limit' }]])
})

test('webhook GET: verifikasi hanya dengan verify token yang benar', async () => {
  const get = (t, c = '12345') => new Request(`https://x.supabase.co/functions/v1/kirim-nota-wa/webhook?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=${c}`)
  const { d } = siapkan()
  const ok = await handle(get('verif-palsu'), d)
  assert.equal(ok.status, 200); assert.equal(await ok.text(), '12345')
  assert.equal((await handle(get('salah'), d)).status, 403)
  assert.equal((await handle(get('verif-palsu', '<script>'), d)).status, 403)
})

test('teks template tidak pernah memakai oz', () => {
  assert.ok(!/\boz\b/i.test(JSON.stringify(badanPesan(BARIS, 'nota_pembelian'))))
})

test('webhook belum diatur: pengirim tetap jalan, webhook sendiri ditolak 503', async () => {
  const env = { ...RAHASIA, WA_VERIFY_TOKEN: '', WA_APP_SECRET: '' }
  const { d, kirim } = siapkan({ env })
  assert.equal((await handle(cron(), d)).status, 200)
  assert.equal(kirim.length, 1)
  for (const k of WAJIB_HOOK) {
    const { d: d2, panggil } = siapkan({ env: { ...RAHASIA, [k]: '' } })
    assert.equal((await handle(hook(STATUS, tandai(STATUS)), d2)).status, 503, k)
    assert.equal(panggil.length, 0)
  }
})

test('WHATSAPP_TEMPLATE=hello_world: template uji Meta en_US tanpa variabel; kosong = nota_pembelian', async () => {
  const { d, kirim } = siapkan({ env: { ...RAHASIA, WHATSAPP_TEMPLATE: 'hello_world' } })
  await handle(cron(), d)
  assert.deepEqual(JSON.parse(kirim[0].init.body).template, { name: 'hello_world', language: { code: 'en_US' } })
  const x = siapkan({ env: { ...RAHASIA, WHATSAPP_TEMPLATE: '' } })
  await handle(cron(), x.d)
  const t = JSON.parse(x.kirim[0].init.body).template
  assert.equal(t.name, 'nota_pembelian'); assert.equal(t.language.code, 'id')
})

test('tanpa WA_CRON_SECRET: header dicocokkan dengan rahasia Vault lewat pos_wa_cron_cek', async () => {
  const VAULT = 'a'.repeat(64)
  const env = { ...RAHASIA, WA_CRON_SECRET: '' }
  let x = siapkan({ env, cek: true })
  assert.equal((await handle(cron(VAULT), x.d)).status, 200)
  assert.deepEqual(x.panggil[0], ['pos_wa_cron_cek', { p_secret: VAULT }])
  assert.equal(x.kirim.length, 1)
  x = siapkan({ env, cek: false })
  assert.equal((await handle(cron(VAULT), x.d)).status, 401)
  assert.equal(x.kirim.length, 0)
  for (const s of ['', 'cron-palsu', 'A'.repeat(64), 'a'.repeat(63)]) {
    x = siapkan({ env, cek: true })
    assert.equal((await handle(cron(s), x.d)).status, 401, s)
    assert.equal(x.panggil.length, 0, s)
  }
})
