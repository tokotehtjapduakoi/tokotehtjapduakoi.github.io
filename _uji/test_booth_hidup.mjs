// Uji booth/cetakan-hidup.sql (video gerak disimpan lebih lama dari foto) di PGlite; dasar sama dengan test_booth_r2.mjs.
// Uji booth/r2.sql di PGlite (tanpa Postgres sistem, tanpa Supabase asli): izin unggah/lihat R2, kenangan QR,
// selesai sesi tanpa storage.objects, dan pembersihan. Jalankan dari _uji/: node --test test_booth_r2.mjs
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { test, before } from 'node:test'
import assert from 'node:assert/strict'

const akar = new URL('../', import.meta.url)
const baca = (f) => readFileSync(new URL(f, akar), 'utf8')
const PEMILIK = '11111111-1111-4111-8111-111111111111', KRU = '22222222-2222-4222-8222-222222222222'
const KRU2 = '33333333-3333-4333-8333-333333333333', ORANG = '44444444-4444-4444-8444-444444444444'
let db

// Jalankan sebagai pengguna login (auth.uid() = uid). aal2 hanya untuk pemilik yang sudah verifikasi 2 langkah.
async function sebagai(uid, sql, args = [], aal = 'aal1') {
  return db.transaction(async (tx) => {
    if (uid === null) await tx.exec('set local role anon')
    else await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, aal, role: 'authenticated' })]).then(() => tx.exec('set local role authenticated'))
    return (await tx.query(sql, args)).rows
  })
}
const server = async (sql, args = []) => db.transaction(async (tx) => { await tx.exec('set local role service_role'); return (await tx.query(sql, args)).rows })
const sesi = async (uid, umurMenit = 0) => (await db.query(
  `insert into booth_sessions(device, started_by, layout, created_at) values ('ipad-uji', $1, 'single', now() - make_interval(mins => $2)) returning id`,
  [uid, umurMenit])).rows[0].id

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/perbaikan-keamanan.sql',
    'booth/cetak-foto.sql', 'booth/tv.sql', 'booth/hapus-otomatis.sql', 'booth/r2.sql', 'booth/cetakan-hidup.sql']) {
    let s = baca(f)
    if (f.endsWith('cetakan-hidup.sql')) s = s.replace(/^begin;|^commit;/gm, '')
    if (f.endsWith('hapus-otomatis.sql')) { // pg_cron, pg_net, dan Vault tidak ada di PGlite: bagian jadwal dilewati
      const a = s.indexOf('-- Kunci acak di Vault'), b = s.indexOf('-- Fungsi pembantu'), c = s.indexOf('revoke all on function public.booth__berkas_kedaluwarsa')
      s = (s.slice(0, a) + s.slice(b, c)).replace(/create extension if not exists pg_(cron|net);/g, '')
    }
    await db.exec(s)
  }
  for (const [id, peran] of [[PEMILIK, 'pemilik'], [KRU, 'kasir'], [KRU2, 'kasir'], [ORANG, null]]) {
    await db.query(`insert into auth.users(id, email) values ($1, $2)`, [id, id.slice(0, 4) + '@uji.id'])
    if (peran) await db.query(`insert into kk_staff(user_id, role, name) values ($1, $2, $3)`, [id, peran, peran + id.slice(0, 2)])
  }
})


const selesai = async (motion = true) => {
  const s = await sesi(KRU), d = `${KRU}/${s}/`
  const [r] = await sebagai(KRU, 'select public.booth_finish($1) h', [{ session: s, photo_path: d + 'photo.jpg', photo_sig: 'r2', ...(motion ? { motion_path: d + 'motion.mp4', motion_sig: 'r2' } : {}), shots: 1 }])
  return { s, t: r.h.token, foto: d + 'photo.jpg', video: d + 'motion.mp4' }
}
const umur = (s, hari) => db.query(`update booth_memories set created_at = now() - make_interval(days => $2), expires_at = expires_at - make_interval(days => $2),
  motion_expires_at = motion_expires_at - make_interval(days => $2) where session_id = $1`, [s, hari])
const hidup = async () => (await server('select public.booth__r2_hidup() h'))[0].h

test('video gerak disimpan 90 hari, foto tetap mengikuti masa simpan foto', async () => {
  const k = await selesai()
  const [m] = (await db.query(`select round(extract(epoch from motion_expires_at - created_at) / 86400) v, round(extract(epoch from expires_at - created_at) / 86400) f from booth_memories where session_id = $1`, [k.s])).rows
  assert.deepEqual([Number(m.v), Number(m.f)], [90, 4])
  const tanpa = await selesai(false)
  assert.equal((await db.query(`select motion_expires_at from booth_memories where session_id = $1`, [tanpa.s])).rows[0].motion_expires_at, null)
})

test('hari ke-5: foto dihapus, video tetap; halaman QR tetap terbuka dengan tanda foto sudah dihapus', async () => {
  const k = await selesai(); await umur(k.s, 5)
  const h = await hidup()
  assert.ok(!h.includes(k.foto), 'berkas foto boleh dihapus pembersih')
  assert.ok(h.includes(k.video), 'video masih dipakai')
  const [q] = await sebagai(null, 'select public.booth_memory($1) m', [k.t])
  assert.equal(q.m.status, 'ok'); assert.equal(q.m.photo_expired, true); assert.ok(q.m.motion_expires_at)
  assert.ok((await server('select public.booth__r2_kenangan($1) k', [k.t]))[0].k, 'r2-sign masih bisa menandatangani video')
  await server('select public.booth__r2_tandai()')
  assert.equal((await db.query(`select purged_at from booth_memories where session_id = $1`, [k.s])).rows[0].purged_at, null, 'belum purged selama video hidup')
})

test('hari ke-91: semuanya kedaluwarsa lalu ditandai purged; dicabut pemilik langsung tertutup', async () => {
  const k = await selesai(); await umur(k.s, 91)
  const h = await hidup()
  assert.ok(!h.includes(k.foto) && !h.includes(k.video))
  assert.equal((await sebagai(null, 'select public.booth_memory($1) m', [k.t]))[0].m.status, 'expired')
  assert.ok((await server('select public.booth__r2_tandai() n'))[0].n >= 1)
  const c = await selesai(); await db.query(`update booth_memories set revoked_at = now() where session_id = $1`, [c.s])
  assert.equal((await sebagai(null, 'select public.booth_memory($1) m', [c.t]))[0].m.status, 'revoked')
  assert.ok(!(await hidup()).includes(c.video))
})

test('kenangan lama di Supabase Storage tidak ikut diperpanjang', async () => {
  const s = await sesi(KRU), p = `${KRU}/${s}/photo.jpg`, v = `${KRU}/${s}/motion.mp4`
  await db.query(`insert into storage.objects(bucket_id, name, owner, metadata) values ('booth', $1, $3, '{"size": 10}'), ('booth', $2, $3, '{"size": 10}')`, [p, v, KRU])
  await sebagai(KRU, 'select public.booth_finish($1)', [{ session: s, photo_path: p, photo_sig: 'a'.repeat(20), motion_path: v, motion_sig: 'b'.repeat(20), shots: 1 }])
  assert.equal((await db.query(`select motion_expires_at from booth_memories where session_id = $1`, [s])).rows[0].motion_expires_at, null)
})

test('batal: kembali seperti semula, kenangan tetap terbuka', async () => {
  const k = await selesai()
  await db.exec(baca('booth/cetakan-hidup-batal.sql').replace(/^begin;|^commit;/gm, ''))
  assert.equal((await sebagai(null, 'select public.booth_memory($1) m', [k.t]))[0].m.status, 'ok')
  assert.equal((await db.query(`select count(*)::int n from information_schema.columns where column_name = 'motion_expires_at'`)).rows[0].n, 0)
  await db.exec(baca('booth/cetakan-hidup.sql').replace(/^begin;|^commit;/gm, '')) // pasang lagi tetap aman
})
