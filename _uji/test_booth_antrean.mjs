// Antrean cetak: satu printer untuk beberapa iPad (pemilik 25 Des 2026). Database tiruan, tidak menyentuh Supabase asli.
import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const U = n => `${`${n}`.repeat(8)}-1111-4111-8111-111111111111`, PEMILIK = U(1), KASIR = U(2), IPAD = U(3), LAIN = U(4), TAMU = U(5)
const A = 'aa'.repeat(16), B = 'bb'.repeat(16), M1 = '11'.repeat(16), M2 = '22'.repeat(16)
let db
const q = async (s, a = []) => (await db.query(s, a)).rows
const sbg = async (uid, s, a) => { await q(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', aal: uid === PEMILIK ? 'aal2' : 'aal1' })]); return Object.values((await q(s, a))[0])[0] }
const BIT = (mm = 80, t = 10) => Buffer.alloc((mm === 80 ? 72 : 48) * t, 170).toString('base64')
const sesi = async (dev = A, status = 'done', layout = 'receipt', uid = IPAD) => (await q(`insert into booth_sessions(device, started_by, layout, status, finished_at) values ($1,$2,$3,$4,now()) returning id`, [dev, uid, layout, status]))[0].id
const kirim = (s, { dev = A, uid = IPAD, tiket = null, mm = 80, t = 10, bit } = {}) => sbg(uid, 'select booth_antre_kirim($1,$2,$3,$4,$5,$6)', [dev, s, tiket, mm, t, bit ?? BIT(mm, t)])
const meja = (alat = M1, { mm = 80, rebut = false, uid = KASIR, cabang = null, no } = {}) => no ? sbg(uid, 'select booth_antre_meja($1,$2,$3,$4,$5)', [alat, cabang, mm, rebut, no]) : sbg(uid, 'select booth_antre_meja($1,$2,$3,$4)', [alat, cabang, mm, rebut])
const ambil = (alat = M1, { mm = 80, uid = KASIR } = {}) => sbg(uid, 'select booth_antre_ambil($1,null,$2)', [alat, mm])
const tandai = (id, h, { alat = M1, uid = KASIR, n = null } = {}) => sbg(uid, 'select booth_antre_tandai($1,$2,$3,$4)', [alat, id, h, n])
const status = async id => (await q('select status from booth_antre where id=$1', [id]))[0].status

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  for (const f of ['_uji/supabase_tiruan.sql', 'kolam/setup.sql', 'kasir/setup.sql', 'booth/setup.sql', 'booth/paket-struk.sql', 'booth/tambah-cetak.sql', 'kasir/cabang-c1.sql', 'booth/antrean-cetak.sql', 'booth/antrean-cetak.sql', 'booth/antrean-printer.sql', 'booth/antrean-printer.sql']) await db.exec(baca(f))
  for (const [u, p] of [[PEMILIK, 'pemilik'], [KASIR, 'kasir'], [IPAD, 'kasir'], [LAIN, 'kasir'], [TAMU, null]]) {
    await q('insert into auth.users(id, email) values ($1, $2)', [u, u[0] + '@uji.id']); if (p) await q('insert into kk_staff(user_id, role, name) values ($1, $2, $3)', [u, p, p + u[0]])
  }
  for (const d of [A, B]) { await sbg(IPAD, 'select booth_device_request($1, $2)', [d, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [d]) }
  await db.exec(`update booth_devices set approved_at = now() - interval '2 hours' where id = '${A}'`)
})
beforeEach(() => db.exec('delete from booth_antre; delete from booth_meja'))

test('nomor per iPad, urut, dan tamu tahu berapa lagi', async () => {
  const a1 = await kirim(await sesi()), b1 = await kirim(await sesi(B), { dev: B }), a2 = await kirim(await sesi())
  assert.deepEqual([a1.nomor, b1.nomor, a2.nomor], ['A-1', 'B-1', 'A-2']); assert.deepEqual([a1.di_depan, b1.di_depan, a2.di_depan], [0, 1, 2]); assert.equal(a1.meja, false)
  await meja(); const j = await ambil(); assert.equal(j.nomor, 'A-1'); assert.equal(j.bit, BIT()); assert.equal(j.lembar, 1)
  assert.equal((await sbg(IPAD, 'select booth_antre_status($1,$2)', [A, a2.id])).di_depan, 2); await tandai(j.id, 'selesai')
  const s = await sbg(IPAD, 'select booth_antre_status($1,$2)', [A, a2.id]); assert.deepEqual([s.status, s.di_depan, s.meja], ['menunggu', 1, true])
})
test('ketuk dua kali atau kirim ulang = satu tugas', async () => {
  const s = await sesi(), r = [await kirim(s), await kirim(s), await kirim(s)]
  assert.equal(new Set(r.map(x => x.id)).size, 1); assert.equal((await q('select count(*)::int n from booth_antre'))[0].n, 1)
})
test('30 tugas dari 3 iPad: urut, tanpa dobel, dua meja berebut hanya satu yang jalan', async () => {
  const C = 'cc'.repeat(16); await sbg(IPAD, 'select booth_device_request($1, $2)', [C, 'iPad']); await sbg(PEMILIK, 'select booth_device_decide($1, true)', [C])
  const urut = []; for (let i = 0; i < 30; i++) { const d = [A, B, C][i % 3]; urut.push((await kirim(await sesi(d), { dev: d })).nomor) }
  assert.equal((await meja(M1)).jaga, true); assert.equal((await meja(M2)).jaga, false); await assert.rejects(ambil(M2), /dipegang alat lain/)
  const keluar = []; for (;;) { const j = await ambil(); if (!j) break; keluar.push(j.nomor); await tandai(j.id, 'selesai') }
  assert.deepEqual(keluar, urut); assert.equal(new Set(keluar).size, 30)
  await sbg(PEMILIK, 'select booth_device_decide($1, false)', [C])
})
test('putus di tengah: perlu dicek, tidak pernah dicetak ulang sendiri', async () => {
  const t = await kirim(await sesi()); await meja(); await ambil() // alat mati di sini
  assert.equal(await ambil(), null); assert.equal(await status(t.id), 'cek')
  assert.equal((await meja()).daftar.find(x => x.id === t.id).status, 'cek')
  await tandai(t.id, 'ulang'); const j = await ambil(); assert.equal(j.id, t.id); assert.equal(j.lembar, 1); await tandai(t.id, 'selesai')
  assert.equal((await q('select ulang from booth_antre'))[0].ulang, 1)
  await tandai(t.id, 'selesai'); assert.equal(await status(t.id), 'selesai') // laporan kiriman ulang aman
  assert.equal((await q(`select count(*)::int n from pos_audit where tbl='booth_antre'`))[0].n, 1)
})
test('pindah meja: alat baru mengambil alih, yang lama berhenti', async () => {
  const a = await kirim(await sesi()), b = await kirim(await sesi()); await meja(M1); await ambil(M1)
  assert.equal((await meja(M2, { rebut: true })).jaga, true); assert.equal((await meja(M1)).jaga, false); await assert.rejects(ambil(M1), /dipegang alat lain/)
  assert.equal((await ambil(M2)).id, b.id); assert.equal(await status(a.id), 'cek'); await tandai(a.id, 'selesai', { alat: M1 }); assert.equal(await status(a.id), 'selesai')
  await db.exec(`update booth_meja set dilihat = now() - interval '2 minutes'`); assert.equal((await meja(M1)).jaga, true) // meja lama ditinggal
})
test('ukuran kertas tidak tercampur', async () => {
  await kirim(await sesi(), { mm: 58 }); await meja(M1); assert.equal(await ambil(M1), null); assert.equal((await meja(M1)).lain, 1)
  await meja(M2, { mm: 58 }); assert.equal((await ambil(M2, { mm: 58 })).mm, 58)
})
test('jumlah lembar dari server: awal ikut setelan, tambahan ikut tiket lunas dan hanya sekali', async () => {
  const s = await sesi(), tk = async (o = {}) => (await q(`insert into booth_tickets(code, method, status, amount, kiosk_device, created_by, cetak) values ($1,'qris',$2,12000,$3,$4,3) returning id`, [o.code, o.status || 'dipakai', o.dev || A, IPAD]))[0].id
  const t = await tk({ code: 'ABCDE2' }), x = await kirim(s, { tiket: t }), y = await kirim(s, { tiket: t }); assert.equal(x.id, y.id); assert.equal(x.lembar, 3)
  assert.equal((await kirim(s)).lembar, 1)
  await assert.rejects(kirim(s, { tiket: null, uid: LAIN }), /Sesi foto/)
  for (const o of [{ code: 'ABCDE3', status: 'menunggu' }, { code: 'ABCDE4', dev: B }]) await assert.rejects(kirim(s, { tiket: await tk(o) }), /belum lunas/)
})
test('kiriman tidak sah ditolak', async () => {
  const s = await sesi()
  await assert.rejects(kirim(await sesi(A, 'open')), /Sesi foto/); await assert.rejects(kirim(await sesi(B)), /Sesi foto/); await assert.rejects(kirim(await sesi(A, 'done', 'single')), /Sesi foto/)
  await assert.rejects(kirim(s, { dev: 'dd'.repeat(16) }), /belum disetujui/); await assert.rejects(kirim(s, { uid: TAMU }), /Khusus staf/)
  for (const o of [{ t: 0 }, { t: 9000 }, { t: 11, bit: BIT(80, 10) }, { mm: 70 }, { bit: '!!!' }]) await assert.rejects(kirim(s, o), /Gambar struk/)
  await q(`update booth_sessions set finished_at = now() - interval '2 hours' where id=$1`, [s]); await assert.rejects(kirim(s), /Sesi foto/)
})
test('akses: bukan staf, anon, dan tabel tertutup; tugas iPad lain tidak terbaca', async () => {
  const t = await kirim(await sesi())
  await assert.rejects(sbg(IPAD, 'select booth_antre_status($1,$2)', [B, t.id]), /tidak ada/)
  for (const f of [() => meja(M1, { uid: TAMU }), () => ambil(M1, { uid: TAMU }), () => tandai(t.id, 'batal', { uid: TAMU }), () => sbg(TAMU, 'select booth_antre_status($1,$2)', [A, t.id])]) await assert.rejects(f(), /Khusus staf/)
  const f = await q(`select p.proname n, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') b from pg_proc p where p.proname ~ '^booth_(_)?antre' and p.pronamespace='public'::regnamespace`)
  assert.equal(f.length, 6); for (const x of f) assert.deepEqual([x.a, x.b], [false, !x.n.startsWith('booth__')], x.n)
  for (const tb of ['booth_antre', 'booth_meja']) for (const r of ['anon', 'authenticated']) assert.equal((await q(`select has_table_privilege($1,$2,'select') x`, [r, tb]))[0].x, false)
})
test('cabang: staf cabang lain tidak melihat, mengambil, atau menandai', async () => {
  const t = await kirim(await sesi()); await db.exec(`insert into pos_cabang(id, kode, nama) values (2, 'B2', 'Dua')`)
  await q('insert into kk_staff_cabang(user_id, cabang_id) values ($1, 2), ($2, 1)', [LAIN, KASIR])
  await assert.rejects(meja(M2, { uid: LAIN, cabang: 1 }), /cabang/i); await assert.rejects(tandai(t.id, 'batal', { alat: M2, uid: LAIN }), /tidak ada/)
  const m = await meja(M2, { uid: LAIN }); assert.equal(m.cabang, 2); assert.deepEqual(m.daftar, []); assert.equal((await meja()).daftar.length, 1)
  assert.deepEqual((await meja(M1, { uid: PEMILIK })).pilih.map(x => x.id), [1, 2]); assert.equal((await meja(M1, { uid: PEMILIK, cabang: 1 })).cabang, 1)
  await db.exec('delete from booth_antre; delete from booth_meja; delete from kk_staff_cabang; delete from pos_cabang where id = 2')
})
test('batal, sisa lembar, dan gambar lama dihapus', async () => {
  const s = await sesi(), t = await kirim(s); await tandai(t.id, 'batal'); await meja(); assert.equal(await ambil(), null)
  await tandai(t.id, 'ulang'); await assert.rejects(tandai(t.id, 'ngawur'), /tidak dikenal/)
  await ambil(); await tandai(t.id, 'selesai'); await q(`update booth_antre set selesai_pada = now() - interval '3 hours'`); await kirim(await sesi())
  assert.equal((await q('select bit is null x from booth_antre where id=$1', [t.id]))[0].x, true); await assert.rejects(tandai(t.id, 'ulang'), /Kasir/)
  const x = await kirim(await sesi()); await q('update booth_antre set lembar = 3 where id=$1', [x.id]); await tandai(x.id, 'batal'); await tandai(x.id, 'ulang', { n: 2 }); assert.equal((await q('select sisa from booth_antre where id=$1', [x.id]))[0].sisa, 2)
  await tandai(x.id, 'batal'); await assert.rejects(tandai(x.id, 'ulang', { n: 4 }), /Jumlah lembar/)
})
test('dua printer: struk terbagi, tidak ada yang dobel, tamu tahu ambil di printer mana', async () => {
  const id = []; for (let i = 0; i < 9; i++) id.push((await kirim(await sesi())).id)
  assert.equal((await meja(M1, { no: 1 })).jaga, true); const d = await meja(M2, { no: 2 }); assert.equal(d.jaga, true); assert.deepEqual(d.printer, [{ no: 1, saya: false }, { no: 2, saya: true }])
  const keluar = [[], []]; let a = await ambil(M1), b = await ambil(M2); assert.notEqual(a.id, b.id)
  assert.deepEqual([await status(a.id), await status(b.id)], ['diambil', 'diambil']) // yang satu mengambil tidak mengganggu yang lain
  const s = async x => (await sbg(IPAD, 'select booth_antre_status($1,$2)', [A, x])).printer; assert.deepEqual([await s(a.id), await s(b.id), await s(id[8])], [1, 2, null])
  while (a || b) { if (a) { keluar[0].push(a.id); await tandai(a.id, 'selesai'); a = await ambil(M1) } for (let i = 0; i < 2 && b; i++) { keluar[1].push(b.id); await tandai(b.id, 'selesai', { alat: M2 }); b = await ambil(M2) } }
  assert.ok(keluar[0].length && keluar[1].length > keluar[0].length); assert.deepEqual(keluar.flat().sort(), id.sort()) // yang cepat dapat lebih banyak
})
test('satu printer mati di tengah: struknya masuk "cek", printer lain tetap jalan', async () => {
  const x = await kirim(await sesi()), y = await kirim(await sesi()); await meja(M1, { no: 1 }); await meja(M2, { no: 2 }); await ambil(M2)
  await db.exec(`update booth_meja set dilihat = now() - interval '3 minutes' where no = 2; update booth_antre set diambil_pada = now() - interval '3 minutes' where printer = 2`)
  const d = await meja(M1, { no: 1 }); assert.equal(await status(x.id), 'cek'); assert.deepEqual(d.daftar.find(z => z.id === x.id).printer, 2); assert.equal((await ambil(M1)).id, y.id)
  await meja(M1, { no: 1 }); assert.equal(await status(y.id), 'diambil') // yang sedang dicetak tidak ikut dianggap putus
})
test('nomor printer: satu alat satu nomor, nomor terpakai ditolak kecuali diambil alih, di luar 1-4 ditolak', async () => {
  await meja(M1, { no: 1 }); assert.equal((await meja(M2, { no: 1 })).jaga, false); assert.equal((await meja(M2, { no: 2 })).jaga, true)
  assert.equal((await meja(M1, { no: 3 })).jaga, true); assert.deepEqual((await q('select no from booth_meja order by no')).map(x => x.no), [2, 3])
  for (const no of [0, 5].filter(Boolean).concat(-1)) await assert.rejects(meja(M1, { no }), /tidak sah/)
})
test('Epson 4R: foto asli dari penyimpanan, dua printer berbagi, struk tidak tercampur, foto yang dicabut tidak keluar', async () => {
  const foto = async (layout = 'strip3') => { const s = await sesi(A, 'done', layout); await q(`insert into booth_memories(session_id, token_hash, photo_path, photo_sig, layout, expires_at) values ($1::uuid, md5($1::text) || md5($1::text), $1::text || '/photo.jpg', 'r2', $2, now() + interval '4 days')`, [s, layout]); return s }
  const k = (s, o = {}) => sbg(IPAD, 'select booth_antre_kirim($1,$2,$3,102,null,null)', [A, s, null])
  await assert.rejects(k(await sesi(A, 'done', 'single')), /belum sampai/); await assert.rejects(k(await sesi()), /Sesi foto/); await assert.rejects(kirim(await foto()), /Sesi foto/)
  const s = [await foto(), await foto('single'), await foto()], id = []; for (const x of s) id.push((await k(x)).id); assert.equal((await k(s[0])).id, id[0])
  const st = await kirim(await sesi()); assert.equal(await status(id[0]), 'menunggu') // kiriman struk tidak membatalkan antrean foto
  await meja(M1, { mm: 102, no: 1 }); const d = await meja(M2, { mm: 102, no: 2 }); assert.equal(d.lain, 1); assert.equal(d.daftar.length, 3); assert.equal((await meja('33'.repeat(16), { no: 1 })).lain_foto, 3)
  const a = await ambil(M1, { mm: 102 }), b = await ambil(M2, { mm: 102 }); assert.deepEqual([a.id, b.id], [id[0], id[1]]); assert.deepEqual([a.foto, a.layout, a.r2, a.lembar, a.bit], [s[0] + '/photo.jpg', 'strip3', true, 1, undefined])
  await tandai(a.id, 'selesai'); await q('update booth_memories set revoked_at = now() where session_id = $1', [s[2]]); const c = await ambil(M1, { mm: 102 }); assert.equal(c.id, id[2]); assert.equal(c.foto, null); await tandai(c.id, 'cek')
  await tandai(a.id, 'ulang'); assert.equal(await status(a.id), 'menunggu'); await q(`update booth_antre set dibuat = now() - interval '25 hours' where id = $1`, [a.id]); await kirim(await sesi()); assert.equal(await status(a.id), 'batal'); await assert.rejects(tandai(a.id, 'ulang'), /Kasir/)
  assert.equal(await status(st.id), 'menunggu')
})
test('batal printer: kembali satu printer per ukuran', async () => {
  await db.exec(baca('booth/antrean-printer-batal.sql')); const x = await kirim(await sesi()); assert.equal((await meja(M1)).jaga, true); assert.equal((await meja(M2)).jaga, false); assert.equal((await ambil(M1)).id, x.id)
})
test('batal pasang: tabel dan fungsi hilang, booth lama utuh', async () => {
  await db.exec(baca('booth/antrean-cetak-batal.sql')); assert.equal((await q(`select count(*)::int n from pg_proc where proname ~ '^booth_(_)?antre'`))[0].n, 0)
  assert.ok((await q('select count(*)::int n from booth_sessions'))[0].n > 0)
})
