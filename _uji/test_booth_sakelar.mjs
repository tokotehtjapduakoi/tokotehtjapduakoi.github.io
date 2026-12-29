// booth/sakelar.sql: sakelar darurat pemilik (email foto, semua halaman foto, TV, bingkai, fitur). Ditolak di server, bukan hanya disembunyikan.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, PEMILIK = U(1), IPAD = U(3), DEV = 'ab'.repeat(16), TOKEN = 'cd'.repeat(16), SIDIK = 'e'.repeat(64)
let db
const sbg = async (uid, s, a = []) => { await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(uid ? { sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' } : { role: 'anon' })]); return Object.values((await db.query(s, a)).rows[0])[0] }
const simpan = (u, p) => sbg(u, 'select booth_settings_save($1)', [JSON.stringify(p)]), ipad = async () => (await sbg(IPAD, 'select booth_kiosk($1)', [DEV])).settings
const halaman = () => sbg(null, 'select booth_memory($1)', [TOKEN]), berkas = () => sbg(null, 'select booth__r2_kenangan($1)', [TOKEN]), tv = () => sbg(null, 'select booth_tv(null)'), email = () => sbg(null, 'select booth_email_mulai($1, $2, true)', [TOKEN, SIDIK])
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/perbaikan-keamanan.sql', 'booth/cetak-foto.sql', 'booth/tv.sql', 'booth/hapus-otomatis.sql', 'booth/r2.sql', 'booth/cetakan-hidup.sql', 'booth/email-kenangan.sql', 'booth/email-tamu.sql', 'booth/email-status.sql', 'booth/gif.sql', 'booth/terang.sql'])
    try { await db.exec(baca(f)) } catch (e) { if (!/cron|pg_net|vault/.test(e.message)) throw new Error(f + ': ' + e.message); await db.exec('rollback') }
  await db.exec(`create or replace function kk__kode() returns boolean language sql stable as $$ select kk_owner_mfa() $$`)
  for (const [u, p] of [[PEMILIK, 'pemilik'], [IPAD, 'kasir']]) { await db.query('insert into auth.users(id, email) values ($1, $2)', [u, p + '@uji.id']); await db.query('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p]) }
  await sbg(IPAD, 'select booth_device_request($1, $2)', [DEV, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [DEV])
  await db.exec(baca('booth/sakelar.sql')); await db.exec(baca('booth/sakelar.sql'))
  const tema = (await db.query('select id from booth_themes limit 1')).rows[0].id
  const s = (await db.query(`insert into booth_sessions(theme_id, layout, started_by, device, status) values ($1, 'receipt', $2, $3, 'done') returning id`, [tema, IPAD, DEV])).rows[0].id
  await db.query(`insert into booth_memories(session_id, token_hash, photo_path, photo_sig, mirror, bytes, theme_name, layout, expires_at, tv_ok, izin_at) values ($1, encode(extensions.digest($2, 'sha256'), 'hex'), 'a/photo.jpg', 'r2', false, 1, 'x', 'receipt', now() + interval '7 days', true, now())`, [s, TOKEN])
})
test('bawaan: semua menyala, foto, TV, dan email jalan', async () => {
  assert.deepEqual((await ipad()).saklar, {}); const h = await halaman(); assert.equal(h.status, 'ok'); assert.equal(h.email, true)
  assert.ok(await berkas()); assert.equal((await tv()).items.length, 1); assert.equal((await email()).aksi, 'kirim')
})
test('email mati: server menolak mengirim dan halaman tamu tahu; nyala lagi: jalan', async () => {
  await db.exec('delete from booth_email_kiriman'); await simpan(PEMILIK, { saklar: { email: false } })
  const r = await email(); assert.equal(r.boleh, false); assert.notEqual(r.aksi, 'kirim'); assert.equal((await db.query('select count(*)::int n from booth_email_kiriman')).rows[0].n, 0)
  const h = await halaman(); assert.equal(h.status, 'ok'); assert.equal(h.email, false)
  await simpan(PEMILIK, { saklar: { email: true } }); assert.equal((await email()).aksi, 'kirim')
})
test('semua foto ditutup: halaman, berkas, TV, dan email berhenti; dibuka lagi utuh', async () => {
  await db.exec('delete from booth_email_kiriman'); await simpan(PEMILIK, { saklar: { foto: false } })
  assert.deepEqual(await halaman(), { status: 'tutup' }); assert.equal(await berkas(), null); const t = await tv(); assert.equal(t.items.length, 0); assert.equal(t.hidden.length, 1); assert.equal(t.now, null)
  assert.equal((await email()).boleh, false)
  assert.equal((await db.query('select count(*)::int n from booth_memories where revoked_at is not null or purged_at is not null')).rows[0].n, 0)
  await simpan(PEMILIK, { saklar: { foto: true } }); assert.equal((await halaman()).status, 'ok'); assert.ok(await berkas()); assert.equal((await tv()).items.length, 1)
})
test('TV mati sendiri: halaman foto tamu tetap terbuka', async () => {
  await simpan(PEMILIK, { saklar: { tv: false } }); assert.equal((await tv()).items.length, 0); assert.equal((await halaman()).status, 'ok'); await simpan(PEMILIK, { saklar: { tv: true } })
})
test('bingkai dan fitur: tersimpan digabung, bukan menimpa sakelar lain; setelan lain utuh', async () => {
  const awal = await ipad(); await simpan(PEMILIK, { saklar: { bingkai: ['kar', 'mus'] } }); await simpan(PEMILIK, { saklar: { flash: false } })
  const s = await ipad(); assert.deepEqual(s.saklar.bingkai, ['kar', 'mus']); assert.equal(s.saklar.flash, false); assert.deepEqual({ ...s, saklar: 0 }, { ...awal, saklar: 0 })
  await simpan(PEMILIK, { mirror: awal.mirror }); assert.deepEqual((await ipad()).saklar, s.saklar)
})
test('nilai aneh ditolak', async () => {
  for (const x of [{ hapus: false }, { email: 'mati' }, { bingkai: 'kar' }, { bingkai: ['<b>'] }, { bingkai: [1] }, { bingkai: Array(81).fill('kar') }, []]) await assert.rejects(simpan(PEMILIK, { saklar: x }), /Sakelar tidak sah/, JSON.stringify(x))
})
test('kru, tamu, dan pemilik tanpa langkah kedua tidak bisa mengubah', async () => {
  await assert.rejects(simpan(IPAD, { saklar: { email: false } }), /Khusus pemilik/)
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: PEMILIK, role: 'authenticated', aal: 'aal1' })]); await assert.rejects(db.query('select booth_settings_save($1)', ['{"saklar":{"email":false}}']), /Khusus pemilik/)
  const hak = async f => (await db.query('select has_function_privilege($1, $2, $3) a', ['anon', f, 'execute'])).rows[0].a
  assert.equal(await hak('booth_settings_save(jsonb)'), false); assert.equal(await hak('booth__saklar(text)'), false); assert.equal(await hak('booth__saklar_bersih(jsonb)'), false); assert.equal(await hak('booth__r2_kenangan(text)'), false); assert.equal(await hak('booth_memory(text)'), true); assert.equal(await hak('booth_tv(timestamptz)'), true)
})
test('alur tamu: sakelar dan angkanya tersimpan; angka di luar batas atau bukan angka bulat ditolak', async () => {
  await simpan(PEMILIK, { saklar: { timer: false, stiker: false, filter: false, lebih: false, tambah: false, kartu: false, kartu_hari: 14, detik_tambah: 30, detik_bingkai: 150, detik_pilih: 45, detik_cek: 60, detik_hias: 60, stiker_maks: 8, jepret_lebih: 2 } })
  const s = (await ipad()).saklar; assert.equal(s.detik_bingkai, 150); assert.equal(s.timer, false); assert.equal(s.stiker_maks, 8)
  for (const p of [{ detik_bingkai: 5 }, { detik_bingkai: 9999 }, { detik_hias: '60' }, { stiker_maks: 0 }, { stiker_maks: 2.5 }, { jepret_lebih: 9 }, { timer: 1 }, { detik_lain: 60 }]) await assert.rejects(simpan(PEMILIK, { saklar: p }), /Sakelar tidak sah/, JSON.stringify(p))
  await assert.rejects(simpan(IPAD, { saklar: { detik_bingkai: 60 } }), /Khusus pemilik/)
})
test('batal: kembali seperti semula walau sakelarnya sedang mati', async () => {
  await simpan(PEMILIK, { saklar: { foto: false, email: false } }); await db.exec(baca('booth/sakelar-batal.sql'))
  const h = await halaman(); assert.equal(h.status, 'ok'); assert.equal('email' in h, false); assert.equal('saklar' in await ipad(), false); assert.equal((await tv()).items.length, 1); assert.equal((await ipad()).auto_bright, true)
})
