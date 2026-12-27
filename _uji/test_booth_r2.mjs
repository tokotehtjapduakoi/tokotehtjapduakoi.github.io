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
    'booth/cetak-foto.sql', 'booth/tv.sql', 'booth/hapus-otomatis.sql', 'booth/r2.sql']) {
    let s = baca(f)
    if (f.endsWith('hapus-otomatis.sql')) { // pg_cron, pg_net, dan Vault tidak ada di PGlite: bagian jadwal dilewati
      const a = s.indexOf('-- Kunci acak di Vault'), b = s.indexOf('-- Fungsi pembantu'), c = s.indexOf('revoke all on function public.booth__berkas_kedaluwarsa')
      s = (s.slice(0, a) + s.slice(b, c)).replace(/create extension if not exists pg_(cron|net);/g, '')
    }
    await db.exec(s)
    // server asli tidak memberi service_role hak otomatis atas fungsi baru: harus lewat grant tertulis
    if (f.endsWith('supabase_tiruan.sql')) await db.exec('alter default privileges in schema public revoke all on functions from service_role')
  }
  for (const [id, peran] of [[PEMILIK, 'pemilik'], [KRU, 'kasir'], [KRU2, 'kasir'], [ORANG, null]]) {
    await db.query(`insert into auth.users(id, email) values ($1, $2)`, [id, id.slice(0, 4) + '@uji.id'])
    if (peran) await db.query(`insert into kk_staff(user_id, role, name) values ($1, $2, $3)`, [id, peran, peran + id.slice(0, 2)])
  }
})

test('unggah: kru hanya ke folder sesinya sendiri yang masih terbuka; bukan staf & tamu ditolak', async () => {
  const s = await sesi(KRU), p = `${KRU}/${s}/photo.jpg`
  const ok = async (uid, path) => (await sebagai(uid, 'select public.booth__r2_unggah_ok($1) ok', [path]))[0].ok
  assert.equal(await ok(KRU, p), true)
  assert.equal(await ok(KRU, `${KRU}/${s}/motion.mp4`), true)
  assert.equal(await ok(KRU2, p), false, 'kru lain tidak boleh menulis ke sesi orang')
  assert.equal(await ok(KRU, `${KRU}/${s}/lain.jpg`), false)
  assert.equal(await ok(ORANG, `${ORANG}/${s}/photo.jpg`), false, 'akun bukan staf')
  const lama = await sesi(KRU, 150)
  assert.equal(await ok(KRU, `${KRU}/${lama}/photo.jpg`), false, 'sesi lebih dari 2 jam')
  await assert.rejects(sebagai(null, 'select public.booth__r2_unggah_ok($1)', [p]), /permission denied/)
})

test('selesai sesi R2: tanpa berkas di Storage, ukuran dibatasi, video wajib ikut R2; jalur Storage lama tetap diperiksa', async () => {
  const s = await sesi(KRU), dasar = `${KRU}/${s}/`
  await assert.rejects(sebagai(KRU, 'select public.booth_finish($1)', [{ session: s, photo_path: dasar + 'photo.jpg', photo_sig: 'r2', motion_path: dasar + 'motion.mp4', motion_sig: 'x'.repeat(20), shots: 1 }]), /penyimpanan yang sama/)
  const [r] = await sebagai(KRU, 'select public.booth_finish($1) h', [{ session: s, photo_path: dasar + 'photo.jpg', photo_sig: 'r2', motion_path: dasar + 'motion.mp4', motion_sig: 'r2', shots: 1, bytes: 9e12 }])
  assert.match(r.h.token, /^[0-9a-f]{32}$/)
  const [m] = (await db.query(`select photo_sig, motion_sig, bytes from booth_memories where session_id = $1`, [s])).rows
  assert.deepEqual([m.photo_sig, m.motion_sig, Number(m.bytes)], ['r2', 'r2', 52428800])
  const s2 = await sesi(KRU)
  await assert.rejects(sebagai(KRU, 'select public.booth_finish($1)', [{ session: s2, photo_path: `${KRU}/${s2}/photo.jpg`, photo_sig: 'a'.repeat(20), shots: 1 }]), /belum terunggah/)
})

test('lihat: pemilik (2 langkah), kasir untuk cetak < 24 jam, kru pemotret < 2 jam; lainnya ditolak', async () => {
  const s = await sesi(KRU), p = `${KRU}/${s}/photo.jpg`
  await sebagai(KRU, 'select public.booth_finish($1)', [{ session: s, photo_path: p, photo_sig: 'r2', shots: 1 }])
  const ok = async (uid, aal = 'aal1') => (await sebagai(uid, 'select public.booth__r2_lihat_ok($1) ok', [p], aal))[0].ok
  assert.equal(await ok(PEMILIK, 'aal2'), true)
  assert.equal(await ok(KRU), true)
  assert.equal(await ok(KRU2), true, 'kasir lain boleh untuk cetak (booth__cetak_ok)')
  assert.equal(await ok(ORANG), false)
  await db.query(`update booth_memories set created_at = now() - interval '2 days' where session_id = $1`, [s])
  await db.query(`update booth_sessions set created_at = now() - interval '2 days' where id = $1`, [s])
  assert.equal(await ok(KRU2), false, 'lewat 24 jam: hanya pemilik')
  assert.equal(await ok(PEMILIK, 'aal2'), true)
  assert.equal(await ok(PEMILIK, 'aal1'), false, 'pemilik tanpa verifikasi 2 langkah')
})

test('kenangan QR: hanya kenangan R2 yang aktif, tidak menambah hitungan dilihat, tamu tidak bisa memanggil langsung', async () => {
  const s = await sesi(KRU), p = `${KRU}/${s}/photo.jpg`
  const [r] = await sebagai(KRU, 'select public.booth_finish($1) h', [{ session: s, photo_path: p, photo_sig: 'r2', motion_path: `${KRU}/${s}/motion.webm`, motion_sig: 'r2', shots: 1 }])
  const t = r.h.token
  const [k] = await server('select public.booth__r2_kenangan($1) k', [t])
  assert.deepEqual(k.k, { photo_path: p, motion_path: `${KRU}/${s}/motion.webm` })
  assert.equal((await db.query(`select views from booth_memories where session_id = $1`, [s])).rows[0].views, 0)
  assert.equal((await server('select public.booth__r2_kenangan($1) k', ['0'.repeat(32)]))[0].k, null)
  await assert.rejects(sebagai(null, 'select public.booth__r2_kenangan($1)', [t]), /permission denied/)
  await assert.rejects(sebagai(KRU, 'select public.booth__r2_kenangan($1)', [t]), /permission denied/)
  await db.query(`update booth_memories set revoked_at = now() where session_id = $1`, [s])
  assert.equal((await server('select public.booth__r2_kenangan($1) k', [t]))[0].k, null, 'kenangan dicabut')
})

test('pembersihan: berkas R2 kedaluwarsa keluar dari daftar hidup lalu ditandai purged; penanda Storage tidak menyentuh R2', async () => {
  const s = await sesi(KRU), p = `${KRU}/${s}/photo.jpg`
  await sebagai(KRU, 'select public.booth_finish($1)', [{ session: s, photo_path: p, photo_sig: 'r2', shots: 1 }])
  const hidup = async () => (await server('select public.booth__r2_hidup() h'))[0].h
  assert.ok((await hidup()).includes(p))
  await db.query(`update booth_memories set expires_at = now() - interval '1 minute' where session_id = $1`, [s])
  assert.ok(!(await hidup()).includes(p))
  await server('select public.booth__tandai_purged()')
  assert.equal((await db.query(`select purged_at from booth_memories where session_id = $1`, [s])).rows[0].purged_at, null,
    'penanda Storage tidak boleh menandai kenangan R2 sebelum berkas R2 dihapus')
  assert.ok((await server('select public.booth__r2_tandai() n'))[0].n >= 1)
  assert.notEqual((await db.query(`select purged_at from booth_memories where session_id = $1`, [s])).rows[0].purged_at, null)
  await assert.rejects(sebagai(PEMILIK, 'select public.booth__r2_hidup()', [], 'aal2'), /permission denied/)
})

test('TV: item R2 ditandai photo_sig r2 supaya TV minta URL ke r2-sign', async () => {
  const s = await sesi(KRU), p = `${KRU}/${s}/photo.jpg`
  await sebagai(KRU, 'select public.booth_finish($1)', [{ session: s, photo_path: p, photo_sig: 'r2', shots: 1 }])
  await db.query(`update booth_memories set tv_ok = true, izin_at = now() where session_id = $1`, [s])
  const [tv] = await sebagai(null, 'select public.booth_tv(null) t')
  const x = tv.t.items.find((i) => i.photo_path === p)
  assert.equal(x?.photo_sig, 'r2')
  const [srv] = await server('select public.booth_tv(null) t') // r2-sign memanggilnya dengan kunci server
  assert.ok(srv.t.items.some((i) => i.photo_path === p))
})
