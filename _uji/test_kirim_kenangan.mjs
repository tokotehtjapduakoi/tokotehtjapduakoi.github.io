// Uji kirim tautan foto booth ke email: Edge Function dengan Gmail & database PALSU, dan SQL di PGlite (tidak menyentuh Supabase).
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { handle, isi } from '../supabase/functions/kirim-kenangan/inti.ts'

const T = 'ab'.repeat(16), ENV = { GMAIL_USER: 'nota.uji@gmail.com', GMAIL_APP_PASSWORD: 'x' }
function siap({ env = ENV, catat = { boleh: true, habis: '2026-12-27T10:00:00Z' }, galatDb = null, galatKirim } = {}) {
  const rpc = [], surat = [], log = []
  return { rpc, surat, log, d: { env: k => env[k] ?? '', db: a => ({ rpc: async (f, x) => { rpc.push([a, f, x]); return { data: galatDb ? null : catat, error: galatDb } } }),
    kirim: async m => { surat.push(m); if (galatKirim) throw new Error(galatKirim) }, log: s => log.push(s) } }
}
const minta = (b, h = {}) => new Request('https://x.supabase.co/functions/v1/kirim-kenangan', { method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://koi.dkandco.id', authorization: 'Bearer tok', ...h }, body: JSON.stringify(b) })

test('terkirim: login iPad diteruskan ke database, tautan benar, alamat dan token tidak masuk log', async () => {
  const s = siap(), r = await handle(minta({ email: ' Rina@Gmail.com ', token: T, tampil: true }), s.d)
  assert.equal(r.status, 200); assert.deepEqual(s.rpc, [['Bearer tok', 'booth_email_catat', { p_token: T }]])
  assert.equal(s.surat[0].ke, 'rina@gmail.com'); assert.ok(s.surat[0].text.includes('https://koi.dkandco.id/booth/m/?tampil=1#' + T))
  assert.match(s.surat[0].text, /27 Desember 2026/); assert.deepEqual(s.log, [])
})
test('ditolak: tanpa login, email salah atau disisipi baris, token salah, foto orang lain, batas, asal lain', async () => {
  for (const [b, h, st] of [[{ email: 'a@b.co', token: T }, { authorization: '' }, 401], [{ email: 'a@b.co\nBcc: c@d.co', token: T }, {}, 400],
    [{ email: 'bukan', token: T }, {}, 400], [{ email: 'a@b.co', token: 'x' }, {}, 404]]) {
    const s = siap(), r = await handle(minta(b, h), s.d); assert.equal(r.status, st); assert.equal(s.surat.length, 0); assert.equal(s.rpc.length, 0)
  }
  let s = siap({ galatDb: { message: 'x' } }); assert.equal((await handle(minta({ email: 'a@b.co', token: T }), s.d)).status, 404); assert.equal(s.surat.length, 0)
  s = siap({ catat: { boleh: false } }); assert.equal((await handle(minta({ email: 'a@b.co', token: T }), s.d)).status, 429); assert.equal(s.surat.length, 0)
  const r = await handle(minta({ email: 'a@b.co', token: T }, { origin: 'https://jahat.example' }), siap().d); assert.equal(r.headers.get('access-control-allow-origin'), null)
})
test('dari HP tamu: pintu database yang lain, tanpa login kru; selain hp:true tetap pintu kru', async () => {
  let s = siap(); assert.equal((await handle(minta({ email: 'a@b.co', token: T, hp: true }), s.d)).status, 200); assert.equal(s.rpc[0][1], 'booth_email_tamu'); assert.equal(s.surat.length, 1)
  s = siap(); await handle(minta({ email: 'a@b.co', token: T, hp: 'ya' }), s.d); assert.equal(s.rpc[0][1], 'booth_email_catat')
})
test('Gmail gagal: 502, log menyamarkan alamat dan token', async () => {
  const s = siap({ galatKirim: `gagal rina@gmail.com ${T}` }), r = await handle(minta({ email: 'rina@gmail.com', token: T }), s.d)
  assert.equal(r.status, 502); assert.ok(!s.log[0].includes('rina') && !s.log[0].includes(T))
})
test('email tahan mode gelap Gmail: tanpa latar CSS, gambar ada di repo, terbaca saat gambar diblokir', () => {
  for (const en of [false, true]) { const h = isi(T, '2026-12-27T10:00:00Z', en, false).html
    assert.doesNotMatch(h, /background|cap\.png/); const g = [...h.matchAll(/assets\/email\/([\w.-]+)/g)].map(x => x[1]); assert.equal(g.length, 3)
    for (const n of g) assert.ok(existsSync(new URL('../assets/email/' + n, import.meta.url)), n)
    assert.match(h, en ? /alt="Open my photos"/ : /alt="Buka foto kami"/); assert.match(h, /2026/); assert.equal(h.split('#' + T).length - 1, 2) } })
test('versi Inggris memakai tautan Inggris', () => { const x = isi(T, '2026-12-27T10:00:00Z', true, false); assert.ok(x.text.includes('/m/?lang=en#' + T)); assert.match(x.subjek, /ready/) })

const KRU = '22222222-2222-4222-8222-222222222222', KRU2 = '33333333-3333-4333-8333-333333333333', ORANG = '44444444-4444-4444-8444-444444444444'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
let db
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/email-kenangan.sql', 'booth/email-kenangan.sql', 'booth/email-tamu.sql', 'booth/email-tamu.sql']) await db.exec(baca(f))
  for (const [id, p] of [[KRU, 'kasir'], [KRU2, 'kasir'], [ORANG, null]]) {
    await db.query('insert into auth.users(id, email) values ($1, $2)', [id, id.slice(0, 4) + '@uji.id'])
    if (p) await db.query('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [id, p, p + id[0]])
  }
})
const foto = async (tok, habis = '4 days') => {
  const s = (await db.query(`insert into booth_sessions(device, started_by, layout) values ('ipad-uji', $1, 'single') returning id`, [KRU])).rows[0].id
  await db.query(`insert into booth_memories(session_id, token_hash, photo_path, photo_sig, layout, expires_at) values ($1, encode(extensions.digest($2::text, 'sha256'), 'hex'), $3, 'r2', 'single', now() + $4::interval)`, [s, tok, tok + '.jpg', habis])
}
const catat = async (uid, tok) => { await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [uid, JSON.stringify({ sub: uid, role: 'authenticated' })])
  return (await db.query('select booth_email_catat($1) r', [tok])).rows[0].r }

test('SQL: hanya kru yang memulai sesi itu, foto masih berlaku, 50 kali per foto', async () => {
  await foto(T); await foto('cd'.repeat(16), '-1 day')
  await assert.rejects(catat(ORANG, T), /staf/); await assert.rejects(catat(KRU2, T), /tidak ditemukan/); await assert.rejects(catat(KRU, 'cd'.repeat(16)), /tidak ditemukan/)
  for (let i = 0; i < 50; i++) assert.equal((await catat(KRU, T)).boleh, true)
  assert.equal((await catat(KRU, T)).boleh, false)
})
test('SQL: tanpa batas harian (pemilik 24 Des)', async () => {
  await foto('ef'.repeat(16)); await db.query('update booth_memories set email_kirim = 5000 where photo_path = $1', ['ef'.repeat(16) + '.jpg'])
  await foto('12'.repeat(16)); assert.equal((await catat(KRU, '12'.repeat(16))).boleh, true); assert.equal((await tamu('12'.repeat(16))).boleh, true)
})
const tamu = async tok => { await db.exec(`select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '{"role":"anon"}', false); set role anon`)
  try { return (await db.query('select booth_email_tamu($1) r', [tok])).rows[0].r } finally { await db.exec('reset role') } }
test('SQL tamu: cukup token fotonya, 50 kali per foto dihitung bersama kiriman kru', async () => {
  const A = '1a'.repeat(16); await db.exec('delete from booth_memories'); await foto(A)
  for (let i = 0; i < 48; i++) assert.equal((await tamu(A)).boleh, true)
  for (let i = 0; i < 2; i++) assert.equal((await catat(KRU, A)).boleh, true)
  assert.deepEqual(await tamu(A), { boleh: false }); assert.equal((await catat(KRU, A)).boleh, false)
})
test('SQL tamu: token salah, kedaluwarsa, ditarik, atau dihapus ditolak dengan pesan yang sama', async () => {
  const B = '2b'.repeat(16), C = '3c'.repeat(16), D = '4d'.repeat(16); await foto(B, '-1 day'); await foto(C); await foto(D)
  await db.query('update booth_memories set revoked_at = now() where photo_path = $1', [C + '.jpg']); await db.query('update booth_memories set purged_at = now() where photo_path = $1', [D + '.jpg'])
  for (const t of [B, C, D, '5e'.repeat(16), 'x', '']) await assert.rejects(tamu(t), /Foto tidak ditemukan/)
})
test('SQL tamu: foto yang lebih tua dari sehari tetap bisa dikirim selama belum dihapus', async () => {
  const E = '6f'.repeat(16); await foto(E); await db.query(`update booth_memories set created_at = now() - interval '3 days' where photo_path = $1`, [E + '.jpg']); assert.equal((await tamu(E)).boleh, true)
})
test('SQL: anon tidak boleh memanggil; berkas batal mengembalikan semula', async () => {
  assert.equal((await db.query(`select has_function_privilege('anon', 'public.booth_email_catat(text)', 'execute') a`)).rows[0].a, false)
  await db.exec(baca('booth/email-tamu-batal.sql')); assert.equal((await db.query(`select to_regprocedure('public.booth_email_tamu(text)') f`)).rows[0].f, null)
  await db.exec(baca('booth/email-kenangan-batal.sql'))
  assert.equal((await db.query(`select count(*)::int n from information_schema.columns where table_name = 'booth_memories' and column_name = 'email_kirim'`)).rows[0].n, 0)
})
test('booth: foto apa adanya dari kamera, cetakan thermal tetap diterangkan, sensor utuh', () => {
  assert.match(baca('booth/booth.js'), /filter:filterAktif\(\),rapi:false/); assert.match(baca('booth/komposisi.js'), /o\.cetak\|\|atur\.rapi!==false/)
  assert.match(baca('booth/kamera.js'), /height:\{ideal:1440\},frameRate:\{ideal:30\}\}\}\);/)
})
