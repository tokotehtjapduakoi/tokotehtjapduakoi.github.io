// Uji kirim tautan foto booth ke email: Edge Function dengan Gmail & database PALSU, dan SQL di PGlite (tidak menyentuh Supabase).
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { handle, isi, MAKS, petik } from '../supabase/functions/kirim-kenangan/inti.ts'
import '../booth/pratinjau.js'
import { kirimSmtp, susun } from '../supabase/functions/kirim-kenangan/surat.ts'

const T = 'ab'.repeat(16), ENV = { GMAIL_USER: 'nota.uji@gmail.com', GMAIL_APP_PASSWORD: 'x', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }
function siap({ env = ENV, catat = { aksi: 'kirim', boleh: true, habis: '2026-12-27T10:00:00Z' }, galatDb = null, galatKirim, ambil = async () => new Response('', { status: 500 }) } = {}) {
  const rpc = [], surat = [], log = []
  return { rpc, surat, log, d: { env: k => env[k] ?? '', db: a => ({ rpc: async (f, x) => { rpc.push([a, f, x]); return { data: galatDb ? null : f === 'booth_email_mulai' ? catat : null, error: galatDb } } }),
    kirim: async m => { surat.push(m); if (galatKirim) throw new Error(galatKirim) }, log: s => log.push(s), ambil } }
}
const SIDIK = e => createHash('sha256').update(T + '\n' + e).digest('hex')
const minta = (b, h = {}) => new Request('https://x.supabase.co/functions/v1/kirim-kenangan', { method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://koi.dkandco.id', authorization: 'Bearer tok', ...h }, body: JSON.stringify(b) })

test('terkirim: login iPad diteruskan ke database, tautan benar, alamat dan token tidak masuk log', async () => {
  const s = siap(), r = await handle(minta({ email: ' Rina@Gmail.com ', token: T, tampil: true }), s.d)
  assert.equal(r.status, 200); assert.deepEqual(s.rpc[0], ['Bearer tok', 'booth_email_mulai', { p_token: T, p_sidik: SIDIK('rina@gmail.com'), p_tamu: false }]); assert.equal(s.rpc[1][1], 'booth_email_selesai')
  assert.equal(s.surat[0].ke, 'rina@gmail.com'); assert.ok(s.surat[0].text.includes('https://koi.dkandco.id/booth/m/?tampil=1#' + T))
  assert.match(s.surat[0].text, /27 Desember 2026/); assert.ok(!s.log.join().includes('rina') && !s.log.join().includes(T))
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
  let s = siap(); assert.equal((await handle(minta({ email: 'a@b.co', token: T, hp: true }), s.d)).status, 200); assert.equal(s.rpc[0][2].p_tamu, true); assert.equal(s.surat.length, 1)
  s = siap(); await handle(minta({ email: 'a@b.co', token: T, hp: 'ya' }), s.d); assert.equal(s.rpc[0][2].p_tamu, false)
})
test('Gmail gagal: 502, log menyamarkan alamat dan token', async () => {
  const s = siap({ galatKirim: `gagal rina@gmail.com ${T}` }), r = await handle(minta({ email: 'rina@gmail.com', token: T }), s.d)
  assert.equal(r.status, 502); assert.ok(!s.log[0].includes('rina') && !s.log[0].includes(T))
})
const R2 = 'https://abc123.r2.cloudflarestorage.com/b/koi-booth/u/s/'
const gudang = (fotoN, videoN, ubah = {}) => { const minta = [], f = async (u, o = {}) => { minta.push([String(u), o])
  if (String(u).endsWith('/r2-sign')) return Response.json(ubah.alamat ?? { foto: R2 + 'photo.jpg?X=1', video: videoN ? R2 + 'motion.mp4?X=1' : undefined })
  const n = String(u).includes('photo.jpg') ? fotoN : videoN; if (!n) return new Response('', { status: 500 })
  return new Response(new Uint8Array(n).fill(7), { headers: { 'content-length': String(n) } }) }; f.minta = minta; return f }
const kirimDengan = async (ambil, lain = {}) => { const s = siap({ ambil, ...lain }), r = await handle(minta({ email: 'a@b.co', token: T, hp: true }), s.d); return { s, r, j: await r.json() } }
test('foto dan video terlampir, teks menyebut yang terlampir, tautan tetap ada', async () => {
  const g = gudang(3e6, 4e6), { s, j } = await kirimDengan(g), m = s.surat[0]
  assert.deepEqual(m.lampiran.map(l => [l.nama, l.tipe, l.isi.length]), [['foto-tjap-dua-koi.jpg', 'image/jpeg', 3e6], ['video-tjap-dua-koi.mp4', 'video/mp4', 4e6]])
  assert.equal(j.terlampir, true); assert.match(m.text, /Terlampir: foto dan video/); assert.ok(m.text.includes('#' + T)); assert.match(m.html, /foto-nota-id\.jpg/)
  assert.deepEqual(JSON.parse(g.minta[0][1].body), { mode: 'koi', op: 'kenangan', token: T }); assert.equal(s.rpc.length, 2)
})
test('video tidak muat: foto terbesar tetap terlampir, video lewat tombol', async () => {
  const { s } = await kirimDengan(gudang(10485760, 9e6)), m = s.surat[0]; assert.equal(m.lampiran.length, 1); assert.ok(10485760 < MAKS)
  assert.match(m.text, /Foto kalian terlampir\. Videonya dibuka lewat tombol/)
})
test('berkas gagal diambil atau alamatnya bukan gudang kita: email tetap terkirim, teks tidak mengaku ada lampiran', async () => {
  for (const g of [gudang(0, 0), gudang(9, 9, { alamat: { foto: 'https://jahat.example/photo.jpg' } }), gudang(9, 9, { alamat: { foto: 'https://x.r2.cloudflarestorage.com.jahat.example/photo.jpg' } })]) {
    const { s, r, j } = await kirimDengan(g); assert.equal(r.status, 200); assert.equal(j.terlampir, false); assert.equal(s.surat[0].lampiran.length, 0)
    assert.doesNotMatch(s.surat[0].text, /terlampir/i); assert.match(s.surat[0].html, /foto-nota-tautan-id/); assert.ok(!g.minta.some(([u]) => u.includes('jahat'))); assert.ok(!s.log.join().includes(T)) }
})
test('foto ditolak database: berkas tidak pernah diambil', async () => { const g = gudang(9, 9), { r } = await kirimDengan(g, { galatDb: { message: 'x' } }); assert.equal(r.status, 404); assert.equal(g.minta.length, 0) })
test('Gmail bilang terlalu besar: diulang sekali tanpa lampiran; galat lain tidak diulang', async () => {
  let a = await kirimDengan(gudang(9, 9), { galatKirim: 'SMTP 552 5.3.4 besar' }); assert.equal(a.s.surat.length, 2); assert.equal(a.s.surat[1].lampiran, undefined); assert.doesNotMatch(a.s.surat[1].text, /terlampir/i)
  a = await kirimDengan(gudang(9, 9), { galatKirim: 'SMTP terputus' }); assert.equal(a.s.surat.length, 1); assert.equal(a.r.status, 502)
})
test('surat SMTP: berkas 14 MB sampai utuh, baris pendek, ringan di CPU', async () => {
  const isiFoto = new Uint8Array(14e6).map((_, i) => (i * 7919) >> 3), masuk = [], jwb = ['220 siap\r\n']; let data = false, akhir = ''
  const c = { close() {}, read: async b => { const x = jwb.shift(); if (!x) return null; return new TextEncoder().encodeInto(x, b).written },
    write: async b => { const n = Math.min(b.length, 300000), s = Buffer.from(b.subarray(0, n)).toString('latin1'); masuk.push(s); akhir = (akhir + s).slice(-9)
      if (data) { if (akhir.endsWith('\r\n.\r\n')) { data = false; jwb.push('250 ok\r\n') } }
      else if (/^EHLO/.test(s)) jwb.push('250-smtp\r\n250-AUTH LOGIN\r\n', '250 SMTPUTF8\r\n'); else if (/^AUTH/.test(s)) jwb.push('334 a\r\n'); else if (s === 'dQ==\r\n') jwb.push('334 b\r\n'); else if (s === 'cA==\r\n') jwb.push('235 ok\r\n')
      else if (/^DATA/.test(s)) { data = true; jwb.push('354 kirim\r\n') } else if (!/^QUIT/.test(s)) jwb.push('250 ok\r\n'); return n } }
  const t = process.cpuUsage(); await kirimSmtp(c, { user: 'u', sandi: 'p' }, { dari: 'Koi <a@b.co>', ke: 'c@d.co', subjek: 'Foto', html: '<p>é</p>', text: 'é', lampiran: [{ nama: 'foto.jpg', tipe: 'image/jpeg', isi: isiFoto }] })
  const ms = process.cpuUsage(t).user / 1000, semua = masuk.join(''), b = /filename="foto\.jpg"\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--campur/.exec(semua)[1]
  assert.ok(Buffer.from(b, 'base64').equals(Buffer.from(isiFoto))); assert.ok(b.split('\r\n').every(x => x.length <= 76)); assert.ok(ms < 1500, 'CPU ' + ms); assert.ok(semua.length < 20e6); console.log('CPU ms (termasuk server palsu)', Math.round(ms))
  await assert.rejects(kirimSmtp({ close() {}, read: async b => new TextEncoder().encodeInto('220 x\r\n250 x\r\n334 x\r\n334 x\r\n535 salah\r\n', b).written, write: async b => b.length }, { user: 'u', sandi: 'p' }, { dari: 'a', ke: 'b', subjek: 'c', html: '', text: '' }), /SMTP 535/)
})
test('email tahan mode gelap Gmail: tanpa latar CSS, gambar ada di repo, terbaca saat gambar diblokir', () => {
  for (const en of [false, true]) for (const ikut of [undefined, { foto: true, video: 'lampir' }]) { const h = isi(T, '2026-12-27T10:00:00Z', en, false, ikut).html
    assert.doesNotMatch(h, /background|cap\.png/); const g = [...h.matchAll(/assets\/email\/([\w.-]+)/g)].map(x => x[1]); assert.equal(g.length, 4)
    for (const n of g) assert.ok(existsSync(new URL('../assets/email/' + n, import.meta.url)), n)
    assert.match(h, en ? /alt="Open my photos"/ : /alt="Buka foto kami"/); assert.match(h, en ? /alt="Your photos are/ : /alt="Foto kalian/); assert.match(h, /2026/); assert.equal(h.split('#' + T).length - 1, 1) } })
test('versi Inggris memakai tautan Inggris', () => { const x = isi(T, '2026-12-27T10:00:00Z', true, false); assert.ok(x.text.includes('/m/?lang=en#' + T)); assert.match(x.subjek, /ready/) })

const KRU = '22222222-2222-4222-8222-222222222222', KRU2 = '33333333-3333-4333-8333-333333333333', ORANG = '44444444-4444-4444-8444-444444444444'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
let db
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/email-kenangan.sql', 'booth/email-kenangan.sql', 'booth/email-tamu.sql', 'booth/email-tamu.sql', 'booth/email-status.sql', 'booth/email-status.sql']) await db.exec(baca(f))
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
const anon = async (q, p) => { await db.exec(`select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '{"role":"anon"}', false); set role anon`)
  try { return (await db.query(q, p)).rows[0]?.r } finally { await db.exec('reset role') } }
const mulai = (tok, e) => anon('select booth_email_mulai($1, $2, true) r', [tok, createHash('sha256').update(tok + e).digest('hex')])
test('SQL status: ketukan kedua tidak dikirim lagi, alamat lain tetap jalan, gagal boleh diulang, sesudah 10 menit boleh lagi', async () => {
  const F = '7a'.repeat(16), sd = createHash('sha256').update(F + 'a').digest('hex'); await foto(F)
  const kali = async () => (await db.query('select email_kirim n from booth_memories where photo_path = $1', [F + '.jpg'])).rows[0].n, st = () => anon('select booth_email_status($1, $2) r', [F, sd])
  const selesai = (ok, l) => anon('select booth_email_selesai($1, $2, $3, $4) r', [F, sd, ok, l])
  assert.equal((await mulai(F, 'a')).aksi, 'kirim'); assert.equal((await mulai(F, 'a')).aksi, 'jalan'); assert.equal((await mulai(F, 'b')).aksi, 'kirim'); assert.equal(await kali(), 2)
  await selesai(false, false); assert.equal((await st()).status, 'gagal'); assert.equal((await mulai(F, 'a')).aksi, 'kirim')
  await selesai(true, true); assert.deepEqual(await st(), { status: 'terkirim', terlampir: true }); assert.deepEqual(await mulai(F, 'a'), { aksi: 'sudah', terlampir: true }); assert.equal(await kali(), 3)
  await db.exec(`update booth_email_kiriman set selesai = now() - interval '11 minutes'`); assert.equal((await mulai(F, 'a')).aksi, 'kirim')
  await db.exec(`update booth_email_kiriman set mulai = now() - interval '6 minutes'`); assert.equal((await mulai(F, 'a')).aksi, 'kirim') // server mati di tengah jalan: tidak macet selamanya
  await db.query('update booth_memories set email_kirim = 50 where photo_path = $1', [F + '.jpg']); assert.equal((await mulai(F, 'c')).aksi, 'batas')
})
test('SQL status: tanpa token yang benar tidak ada apa-apa; tabel tertutup; alamat tidak tersimpan; kedaluwarsa dan pintu kru tetap dijaga', async () => {
  const L = '8b'.repeat(16); await foto(L, '-1 day'); await assert.rejects(mulai(L, 'a'), /tidak ditemukan/); await assert.rejects(mulai('9c'.repeat(16), 'a'), /tidak ditemukan/)
  assert.equal(await anon('select booth_email_status($1, $2) r', ['9c'.repeat(16), 'a'.repeat(64)]), null); await assert.rejects(anon('select count(*) r from booth_email_kiriman'), /permission denied/)
  assert.equal((await db.query(`select string_agg(column_name, ',' order by column_name) k from information_schema.columns where table_name = 'booth_email_kiriman'`)).rows[0].k, 'memory_id,mulai,selesai,sidik,status,terlampir')
  const M = '9d'.repeat(16); await foto(M); await assert.rejects(anon('select booth_email_mulai($1, $2, false) r', [M, 'a'.repeat(64)]), /staf/)
})
test('kiriman besar: HP dijawab sebelum Gmail selesai; HP putus dan menekan lagi tetap satu surat; hasilnya bisa ditanya', async () => {
  const K = 'ae'.repeat(16); await foto(K); let lepas; const gmail = new Promise(r => { lepas = r }), belakang = []; const s = siap({ ambil: gudang(9e6, 0) })
  s.d.db = () => ({ rpc: async (f, x) => { try { const k = Object.keys(x); return { data: await anon(`select ${f}(${k.map((n, i) => n + ' => $' + (i + 1)).join(', ')}) r`, Object.values(x)), error: null } } catch (e) { return { data: null, error: e } } } })
  s.d.kirim = async m => { s.surat.push(m); await gmail }; s.d.belakang = p => belakang.push(p)
  const tekan = async (lain = {}) => (await handle(minta({ email: 'a@b.co', token: K, hp: true, antre: true, ...lain }), s.d)).json()
  assert.deepEqual(await tekan(), { ok: true, status: 'jalan' }) // jawaban ini boleh hilang di jalan
  assert.deepEqual(await tekan(), { ok: true, status: 'jalan' }); assert.equal((await tekan({ cek: true })).status, 'jalan')
  lepas(); await Promise.all(belakang); assert.deepEqual(await tekan({ cek: true }), { ok: true, status: 'terkirim', terlampir: true })
  assert.deepEqual(await tekan(), { ok: true, status: 'terkirim', terlampir: true }); assert.equal(s.surat.length, 1); assert.equal(belakang.length, 1)
})
test('SQL: anon tidak boleh memanggil; berkas batal mengembalikan semula', async () => {
  assert.equal((await db.query(`select has_function_privilege('anon', 'public.booth_email_catat(text)', 'execute') a`)).rows[0].a, false)
  await db.exec(baca('booth/email-status-batal.sql')); assert.equal((await db.query(`select to_regclass('public.booth_email_kiriman') f`)).rows[0].f, null)
  await db.exec(baca('booth/email-tamu-batal.sql')); assert.equal((await db.query(`select to_regprocedure('public.booth_email_tamu(text)') f`)).rows[0].f, null)
  await db.exec(baca('booth/email-kenangan-batal.sql'))
  assert.equal((await db.query(`select count(*)::int n from information_schema.columns where table_name = 'booth_memories' and column_name = 'email_kirim'`)).rows[0].n, 0)
})
test('booth: foto apa adanya dari kamera, cetakan thermal tetap diterangkan, sensor utuh', () => {
  assert.match(baca('booth/booth.js'), /filter:filterAktif\(\),rapi:false/); assert.match(baca('booth/komposisi.js'), /o\.cetak\|\|atur\.rapi!==false/)
  assert.match(baca('booth/kamera.js'), /height:\{ideal:1440\},frameRate:\{ideal:30\}\}\}\);/)
})

test('salinan Gmail dibersihkan hanya sesudah surat terkirim; gagal membersihkan tidak menggagalkan kiriman', async () => {
  for (const [galatKirim, kali, st] of [[undefined, 1, 200], ['SMTP terputus', 0, 502]]) { const s = siap({ galatKirim }); let n = 0; s.d.sesudah = () => { n++; throw new Error('x') }
    assert.equal((await handle(minta({ email: 'a@b.co', token: T }), s.d)).status, st); assert.equal(n, kali) }
})

test('pratinjau foto: dititipkan booth di dalam JPEG, dipetik server, tampil di isi surat, foto asli tetap terlampir', async () => {
  const foto = new Uint8Array(readFileSync(new URL('../assets/email/foto-nota-id.jpg', import.meta.url))), panel = new Uint8Array(readFileSync(new URL('../assets/email/foto-tutup-id.jpg', import.meta.url)))
  assert.ok(panel.length > 65533) // lebih dari satu segmen
  const { p, seg } = BoothPratinjau.sisip(foto, panel), jadi = new Uint8Array(await new Blob([foto.slice(0, p), ...seg, foto.slice(p)]).arrayBuffer())
  assert.deepEqual(petik(jadi), panel); assert.equal(petik(foto), undefined)
  for (const rusak of [new Uint8Array(9), jadi.slice(0, 70000), new Uint8Array([0xff, 0xd8, 0xff, 0xef, 0, 0])]) assert.equal(petik(rusak), undefined)
  const s = siap({ ambil: async u => String(u).includes('r2-sign') ? Response.json({ foto: 'https://abc.r2.cloudflarestorage.com/f/photo.jpg', video: null }) : new Response(jadi) })
  assert.equal((await handle(minta({ email: 'a@b.co', token: T }), s.d)).status, 200)
  const m = s.surat[0]; assert.match(m.html, /src="cid:foto-kalian@koi\.dkandco\.id"/); assert.deepEqual(m.lampiran[0].isi, jadi)
  const e = [...susun(m, new Date(0), 'z')].join(''), urut = ['multipart/mixed', 'multipart/related', 'multipart/alternative', 'text/plain', 'text/html', '--isi-z--', 'Content-ID: <foto-kalian@koi.dkandco.id>', '--gambar-z--', 'Content-Disposition: attachment', '--campur-z--'].map(x => e.indexOf(x))
  assert.ok(urut.every((x, i) => x > (urut[i - 1] ?? -1)), urut.join()); assert.doesNotMatch([...susun({ ...m, gambar: undefined })].join(''), /related/)
})

test('pratinjau pas untuk semua bingkai booth: tegak dan mendatar, 1 sampai 4 foto', () => {
  const daftar = JSON.parse(readFileSync(new URL('../booth/struk/daftar.json', import.meta.url))), W = Object.entries(daftar).filter(([k]) => k.endsWith('-w')); assert.ok(W.length >= 44)
  for (const [k, m] of W) {
    const slots = m.foto.map(f => ({ x: f.x - f.w / 2, y: f.y - f.h / 2, w: f.w, h: f.h, r: f.r })), { H, T } = BoothPratinjau.susun(m.w, m.h, { w: m.w, h: m.h, slots })
    assert.equal(H % 92, 0, k); assert.equal(T.length, m.w > m.h * 1.55 ? 1 + slots.length : 1, k) // 4R mendatar (1,5:1) cukup besar sendiri
    for (const t of T) assert.ok(t.x - t.w / 2 > 50 && t.x + t.w / 2 < 950 && t.y - t.h / 2 > 20 && t.y + t.h / 2 < H - 20, k)
  }
  assert.equal(BoothPratinjau.susun(1200, 1800, null).T.length, 1)
})

test('layar tidak mengaku foto terlampir sebelum server menjawab terlampir: true', () => {
  for (const [f, isi, pilih] of [['booth/booth.js', /emailIsi:"([^"]*)"/g, /lampir:"emailLampir",ok:"emailOk"/], ['booth/m/memori.js', /emIsi:"([^"]*)"/g, /h==="lampir"\?T\.emLampir:T\.emOk/]]) {
    const k = baca(f), x = [...k.matchAll(isi)]; assert.equal(x.length, 2); for (const m of x) assert.doesNotMatch(m[1], /terlampir|attached/i); assert.match(k, pilih) }
})
