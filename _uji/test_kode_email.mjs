// Uji Edge Function kode-email dengan Gmail, admin auth & database PALSU (tidak pernah menghubungi Gmail/Supabase).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, isiKode, ipDari } from '../supabase/functions/kode-email/inti.ts'

const ENV = { GMAIL_USER: 'nota.uji@gmail.com', GMAIL_APP_PASSWORD: 'abcdefghijklmnop' }

function siapkan({ env = ENV, catat = { boleh: true, uid: null, member: false, staf: false }, kode = '481920', galatKirim } = {}) {
  const rpc = [], admin = [], surat = [], log = []
  const d = {
    env: k => env[k] ?? '',
    db: () => ({ rpc: async (fn, a) => { rpc.push([fn, a]); return { data: catat, error: null } } }),
    admin: () => ({
      createUser: async a => { admin.push(['create', a]); return { data: { user: { id: 'u1' } }, error: null } },
      updateUserById: async (id, a) => { admin.push(['update', id, a]); return { data: {}, error: null } },
      deleteUser: async id => { admin.push(['hapus', id]); return { data: {}, error: null } },
      generateLink: async a => { admin.push(['link', a]); return { data: { properties: { email_otp: kode } }, error: null } },
    }),
    kirim: async m => { surat.push(m); if (galatKirim) throw new Error(galatKirim) },
    acak: () => 'ACAK' + admin.length, sekarang: () => 1766370000000, log: s => log.push(s),
  }
  return { d, rpc, admin, surat, log }
}
const minta = (email, h = {}) => new Request('https://x.supabase.co/functions/v1/kode-email',
  { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://koi.dkandco.id', 'x-forwarded-for': '9.8.7.6, 10.0.0.1', ...h }, body: JSON.stringify({ email }) })

test('akun baru: dibuat dengan daftar=email + sandi acak, kode dikirim lewat Gmail, alamat & kode tidak di log', async () => {
  const s = siapkan()
  const r = await handle(minta('  Rina@Gmail.com '), s.d)
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true })
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://koi.dkandco.id')
  assert.deepEqual(s.rpc, [['kk_kode_email_catat', { p_email: 'rina@gmail.com', p_ip: '9.8.7.6' }]])
  const [, a] = s.admin[0]
  assert.equal(a.email, 'rina@gmail.com'); assert.equal(a.password, 'ACAK0'); assert.equal(a.email_confirm, true)
  assert.deepEqual(a.app_metadata, { provider: 'email', providers: ['email'], daftar: 'email', daftar_at: 1766370000 })
  assert.deepEqual(s.admin[1], ['link', { type: 'magiclink', email: 'rina@gmail.com' }])
  assert.equal(s.surat[0].ke, 'rina@gmail.com'); assert.equal(s.surat[0].dari, 'Toko Teh Tjap Dua Koi <nota.uji@gmail.com>')
  assert.ok(s.surat[0].subjek.startsWith('481920') && s.surat[0].html.includes('481920') && s.surat[0].text.includes('10 menit'))
})

test('akun buatan alur kode tanpa member: dihapus lalu dibuat ulang', async () => {
  const s = siapkan({ catat: { boleh: true, uid: 'u9', member: false, staf: false, dari_kode: true } })
  await handle(minta('korban@gmail.com'), s.d)
  assert.deepEqual(s.admin[0], ['hapus', 'u9'])
  assert.equal(s.admin[1][0], 'create'); assert.equal(s.admin[1][1].app_metadata.daftar, 'email')
  assert.equal(s.surat.length, 1)
})

test('akun lain di project (mis. Kenari) atau signUp biasa: TIDAK dihapus/diubah, jawaban sama, saran email lain', async () => {
  const s = siapkan({ catat: { boleh: true, uid: 'k1', member: false, staf: false, dari_kode: false } })
  const r = await handle(minta('klien.kenari@gmail.com'), s.d)
  assert.deepEqual(await r.json(), { ok: true })
  assert.deepEqual(s.admin, [])
  assert.ok(/sudah dipakai/i.test(s.surat[0].subjek) && !/\d{6}/.test(s.surat[0].text))
})

test('member email masuk lagi: sandi tidak diubah, kode baru dikirim', async () => {
  const s = siapkan({ catat: { boleh: true, uid: 'u2', member: true, staf: false } })
  await handle(minta('rina@gmail.com'), s.d)
  assert.deepEqual(s.admin[0], ['update', 'u2', { app_metadata: { provider: 'email', providers: ['email'], daftar: 'email', daftar_at: 1766370000 } }])
  assert.equal(s.surat.length, 1)
})

test('akun staf boleh dapat kode (jadi member): tidak dihapus, sandi tidak diubah', async () => {
  const s = siapkan({ catat: { boleh: true, uid: 'u3', member: false, staf: true, dari_kode: false } })
  const r = await handle(minta('ocha@gmail.com'), s.d)
  assert.deepEqual(await r.json(), { ok: true })
  assert.deepEqual(s.admin[0], ['update', 'u3', { app_metadata: { provider: 'email', providers: ['email'], daftar: 'email', daftar_at: 1766370000 } }])
  assert.deepEqual(s.admin[1], ['link', { type: 'magiclink', email: 'ocha@gmail.com' }])
  assert.ok(s.surat[0].subjek.startsWith('481920'))
})

test('batas laju, email salah, metode salah, rahasia belum diatur', async () => {
  let s = siapkan({ catat: { boleh: false } })
  let r = await handle(minta('rina@gmail.com'), s.d)
  assert.equal(r.status, 429); assert.deepEqual(s.admin, []); assert.deepEqual(s.surat, [])
  s = siapkan()
  r = await handle(minta('rina@gmail.com\r\nBcc: x@y.id'), s.d)
  assert.equal(r.status, 400); assert.deepEqual(s.rpc, [])
  r = await handle(new Request('https://x/kode-email'), s.d); assert.equal(r.status, 405)
  r = await handle(minta('rina@gmail.com'), siapkan({ env: {} }).d); assert.equal(r.status, 503)
})

test('CORS hanya untuk situs toko', async () => {
  const s = siapkan()
  const r = await handle(new Request('https://x/kode-email', { method: 'OPTIONS', headers: { origin: 'https://jahat.id' } }), s.d)
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), null)
  const r2 = await handle(minta('a@gmail.com', { origin: 'https://jahat.id' }), s.d)
  assert.equal(r2.headers.get('access-control-allow-origin'), null)
})

test('Gmail gagal: 502 tanpa alamat/kode di log', async () => {
  const s = siapkan({ galatKirim: '550 rina@gmail.com 481920 rejected' })
  const r = await handle(minta('rina@gmail.com'), s.d)
  assert.equal(r.status, 502)
  const l = s.log.join(' ')
  assert.ok(!l.includes('rina@gmail.com') && !l.includes('481920'))
})

test('isi kode menolak kode aneh; IP dari header gerbang', () => {
  assert.throws(() => isiKode('<b>'))
  assert.equal(ipDari(new Request('https://x', { headers: { 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' } })), '1.1.1.1')
})
