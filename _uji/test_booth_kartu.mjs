// booth/kartu-cetak.sql (pemilik 29 Des 2026): cetak ulang gratis sekali, dan kartu sekali pakai saat printer mati.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, PEMILIK = U(1), KRU = U(2), KRU2 = U(3), TAMU = U(4)
let db, foto = []
const q = async (s, a = []) => (await db.query(s, a)).rows
const sbg = async (uid, s, a = []) => { await q(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(uid ? { sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' } : { role: 'anon' })]); return Object.values((await q(s, a))[0])[0] }
const buat = (id, u = KRU) => sbg(u, 'select booth_kartu_buat($1)', [id]), pakai = (k, u = KRU) => sbg(u, 'select booth_kartu_pakai($1)', [k]), ulang = (id, u = KRU) => sbg(u, 'select booth_cetak_ulang_mulai($1)', [id]), boleh = (p, u = KRU) => sbg(u, 'select booth__cetak_ok($1)', [p])
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/perbaikan-keamanan.sql', 'booth/cetak-foto.sql', 'booth/tv.sql', 'booth/hapus-otomatis.sql', 'booth/r2.sql', 'booth/cetakan-hidup.sql', 'booth/email-kenangan.sql', 'booth/email-tamu.sql', 'booth/email-status.sql', 'booth/gif.sql', 'booth/terang.sql'])
    try { await db.exec(baca(f)) } catch (e) { if (!/cron|pg_net|vault/.test(e.message)) throw new Error(f + ': ' + e.message); await db.exec('rollback') }
  await db.exec(`create or replace function kk__kode() returns boolean language sql stable as $$ select kk_owner_mfa() $$`)
  for (const [u, p] of [[PEMILIK, 'pemilik'], [KRU, 'kasir'], [KRU2, 'kasir'], [TAMU, null]]) { await q('insert into auth.users(id, email) values ($1, $2)', [u, u[0] + '@uji.id']); if (p) await q('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p + u[0]]) }
  await db.exec(baca('booth/sakelar.sql')); for (let i = 0; i < 2; i++) await db.exec(baca('booth/kartu-cetak.sql'))
  const tema = (await q('select id from booth_themes limit 1'))[0].id
  for (let i = 0; i < 6; i++) { const s = (await q(`insert into booth_sessions(theme_id, layout, started_by, device, status) values ($1, 'receipt', $2, $3, 'done') returning id`, [tema, KRU, 'ab'.repeat(16)]))[0].id
    foto.push((await q(`insert into booth_memories(session_id, token_hash, photo_path, photo_sig, mirror, bytes, theme_name, layout, expires_at) values ($1, $2, $3, 'r2', false, 1, 'x', 'receipt', now() + interval '2 days') returning id`, [s, 'h' + i, `a/${i}.jpg`]))[0].id) }
})
test('cetak ulang gratis hanya sekali per foto; printer gagal mengembalikan jatahnya, bukan oleh orang lain', async () => {
  await ulang(foto[0]); await assert.rejects(ulang(foto[0]), /sudah dicetak ulang/); await assert.rejects(ulang(foto[0], KRU2), /sudah dicetak ulang/)
  await sbg(KRU2, 'select booth_cetak_ulang_batal($1)', [foto[0]]); await assert.rejects(ulang(foto[0]), /sudah dicetak ulang/)
  await sbg(KRU, 'select booth_cetak_ulang_batal($1)', [foto[0]]); await ulang(foto[0])
  await q(`update booth_cetak_ulang set at = now() - interval '11 minutes'`); await sbg(KRU, 'select booth_cetak_ulang_batal($1)', [foto[0]]); await assert.rejects(ulang(foto[0]), /sudah dicetak ulang/)
  assert.equal((await sbg(KRU, 'select booth_print_list()')).find(x => x.id === foto[0]).ulang, true)
})
test('kartu: satu kode per foto, foto disimpan sampai kartunya habis, dipakai sekali saja', async () => {
  const k = await buat(foto[1]); assert.match(k.code, /^[A-Z0-9]{6}$/); assert.equal((await buat(foto[1], KRU2)).code, k.code)
  assert.equal((await q(`select expires_at > now() + interval '6 days 23 hours' a from booth_memories where id = $1`, [foto[1]]))[0].a, true)
  await q(`update booth_memories set created_at = now() - interval '3 days' where id = $1`, [foto[1]]); assert.equal(await boleh('a/1.jpg'), false)
  const r = await pakai(' ' + k.code.toLowerCase()); assert.equal(r.photo_path, 'a/1.jpg'); assert.equal(await boleh('a/1.jpg'), true); assert.equal(await boleh('a/1.jpg', KRU2), false)
  await assert.rejects(pakai(k.code), /sudah dipakai/); await assert.rejects(pakai(k.code, KRU2), /sudah dipakai/)
  await sbg(KRU2, 'select booth_kartu_batal($1)', [k.code]); await assert.rejects(pakai(k.code), /sudah dipakai/)
  await sbg(KRU, 'select booth_kartu_batal($1)', [k.code]); await pakai(k.code)
  await q(`update booth_kartu_cetak set used_at = now() - interval '16 minutes'`); assert.equal(await boleh('a/1.jpg'), false); await sbg(KRU, 'select booth_kartu_batal($1)', [k.code]); await assert.rejects(pakai(k.code), /sudah dipakai/)
})
test('gratisnya satu saja: sudah dicetak ulang = tanpa kartu, sudah punya kartu = tanpa cetak ulang', async () => {
  await assert.rejects(buat(foto[0]), /sudah dicetak ulang/); const s = (await q(`insert into booth_sessions(theme_id, layout, started_by, device, status) select theme_id, layout, started_by, device, status from booth_sessions limit 1 returning id`))[0].id
  const b = (await q(`insert into booth_memories(session_id, token_hash, photo_path, photo_sig, mirror, bytes, theme_name, layout, expires_at) values ($1, 'hx', 'a/x.jpg', 'r2', false, 1, 'x', 'receipt', now() + interval '2 days') returning id`, [s]))[0].id
  await buat(b); await assert.rejects(ulang(b), /sudah punya kartu/)
})
test('cetak ulang gagal dihitung dan dibatasi tiga kali per foto; sesudah itu kartu tetap bisa dibuat', async () => {
  const s = (await q(`insert into booth_sessions(theme_id, layout, started_by, device, status) select theme_id, layout, started_by, device, status from booth_sessions limit 1 returning id`))[0].id
  const b = (await q(`insert into booth_memories(session_id, token_hash, photo_path, photo_sig, mirror, bytes, theme_name, layout, expires_at) values ($1, 'hy', 'a/y.jpg', 'r2', false, 1, 'x', 'receipt', now() + interval '2 days') returning id`, [s]))[0].id
  for (let i = 0; i < 3; i++) { await ulang(b); await sbg(KRU, 'select booth_cetak_ulang_batal($1)', [b]); await sbg(KRU, 'select booth_cetak_ulang_batal($1)', [b]) }
  await assert.rejects(ulang(b), /gagal 3 kali/); await assert.rejects(ulang(b, KRU2), /gagal 3 kali/); assert.equal((await sbg(KRU, 'select booth_print_list()')).find(x => x.id === b).ulang, false); assert.ok((await buat(b)).code)
})
test('kartu yang gagal dicetak dihitung, dibatasi tiga kali, lalu diarahkan ke pemilik', async () => {
  const k = (await sbg(KRU, 'select booth_print_list()')).find(x => x.photo_path === 'a/y.jpg').kartu
  for (let i = 0; i < 3; i++) { await pakai(k); await sbg(KRU, 'select booth_kartu_batal($1)', [k]); await sbg(KRU, 'select booth_kartu_batal($1)', [k]) }
  await assert.rejects(pakai(k), /gagal dicetak 3 kali.*pemilik/); await assert.rejects(pakai(k, KRU2), /gagal dicetak 3 kali/)
})
test('pemilik melihat jumlah cetak gratis; kru dan tamu tidak', async () => {
  const r = await sbg(PEMILIK, 'select booth_cetak_gratis()'); assert.deepEqual(r, { ulang: 1, gagal: 8, kartu: 3, terpakai: 1 })
  for (const u of [KRU, TAMU, null]) await assert.rejects(sbg(u, 'select booth_cetak_gratis()'), /Khusus pemilik|permission/)
})
test('masa berlaku diatur pemilik; kartu lewat masa dan kode asal ditolak', async () => {
  const atur = h => sbg(PEMILIK, 'select booth_settings_save($1)', [JSON.stringify({ saklar: { kartu_hari: h } })]); await atur(14)
  const k = await buat(foto[2]); assert.equal((await q(`select round(extract(epoch from expires_at - now()) / 86400)::int d from booth_kartu_cetak where code = $1`, [k.code]))[0].d, 14)
  await q(`update booth_kartu_cetak set expires_at = now() where code = $1`, [k.code]); await assert.rejects(pakai(k.code), /lewat masanya/); await assert.rejects(pakai('SALAH1'), /tidak ada/); await assert.rejects(pakai(null), /tidak ada/)
  for (const h of [0, 31, '7', 1.5]) await assert.rejects(atur(h), /tidak sah/)
})
test('sakelar kartu mati: tidak ada kartu baru, kartu yang sudah dipegang tamu tetap berlaku', async () => {
  const k = await buat(foto[3]), nyala = v => sbg(PEMILIK, 'select booth_settings_save($1)', [JSON.stringify({ saklar: { kartu: v } })]); await nyala(false)
  await assert.rejects(buat(foto[4]), /dimatikan pemilik/); assert.equal((await pakai(k.code)).id, foto[3]); await nyala(true)
})
test('hanya kru: tamu dan anonim ditolak, foto dicabut dan foto lama ditolak, tabel tertutup', async () => {
  for (const u of [TAMU, null]) for (const f of [() => buat(foto[4], u), () => ulang(foto[4], u), () => pakai('AAAAAA', u)]) await assert.rejects(f(), /Khusus staf/)
  await q('update booth_memories set revoked_at = now() where id = $1', [foto[4]]); await assert.rejects(buat(foto[4]), /tidak ada di daftar/)
  await q(`update booth_memories set created_at = now() - interval '25 hours' where id = $1`, [foto[5]]); await assert.rejects(ulang(foto[5]), /tidak ada di daftar/)
  for (const t of ['booth_kartu_cetak', 'booth_cetak_ulang']) for (const p of ['anon', 'authenticated']) assert.equal((await q(`select has_table_privilege($1, $2, 'select,insert,update,delete') a`, [p, t]))[0].a, false)
  for (const f of ['booth_kartu_buat(uuid)', 'booth_kartu_pakai(text)', 'booth_kartu_batal(text)', 'booth_cetak_ulang_mulai(uuid)', 'booth_cetak_ulang_batal(uuid)']) assert.equal((await q(`select has_function_privilege('anon', $1, 'execute') a`, [f]))[0].a, false)
})
test('batal: kembali seperti semula', async () => {
  await db.exec(baca('booth/kartu-cetak-batal.sql')); assert.equal((await sbg(KRU, 'select booth_print_list()'))[0].kartu, undefined); assert.equal(await boleh('a/0.jpg'), true)
  assert.equal((await q(`select to_regclass('public.booth_kartu_cetak') t`))[0].t, null)
})
