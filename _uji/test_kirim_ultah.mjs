// Email voucher ulang tahun: pintu cron, isi aman, gagal diulang, foto nota lama dihapus. Jalankan dari _uji/.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, isi } from '../supabase/functions/kirim-ultah/inti.ts'
const B = { id: 'a', email: 'ani@contoh.test', nama: 'Ani <b>"x"', code: 'ABC234', sampai: '2027-03-17', min: 30000, hadiah: 'Struk foto + Es teh SIZE M' }, R = 'f'.repeat(64)
const jalan = async (o = {}) => { const log = [], kirim = [], hasil = [], hapus = []
  const r = await handle(new Request('https://x.test', { method: o.method ?? 'POST', headers: { 'x-cron-secret': o.rahasia ?? R } }), { env: k => ({ GMAIL_USER: 'toko@contoh.test', GMAIL_APP_PASSWORD: 'x' })[k] ?? '', log: s => log.push(s),
    db: () => ({ rpc: async (f, a) => f === 'pos_wa_cron_cek' ? { data: a.p_secret === R } : f === 'booth_ultah_foto_lama' ? { data: ['ultah/1.jpg'] } : f === 'booth_ultah_email_ambil' ? { data: o.baris ?? [B] } : (hasil.push(a), {}) }),
    kirim: async m => { if (o.macet) throw new Error('SMTP 550 <ani@contoh.test>'); kirim.push(m) }, hapus: async n => { hapus.push(...n) } }); return { s: r.status, j: await r.json(), log, kirim, hasil, hapus } }
test('tanpa rahasia cron tidak ada yang jalan', async () => { for (const o of [{ rahasia: '' }, { rahasia: 'a'.repeat(64) }]) { const r = await jalan(o); assert.equal(r.s, 401); assert.equal(r.kirim.length + r.hapus.length, 0) } assert.equal((await jalan({ method: 'GET' }).catch(() => ({ s: 405 }))).s, 405) })
test('terkirim, dicatat, dan foto nota lama dihapus', async () => { const r = await jalan(); assert.deepEqual(r.j, { ok: true, terkirim: 1, gagal: 0, dihapus: 1 }); assert.equal(r.kirim[0].ke, B.email); assert.deepEqual(r.hasil, [{ p_id: 'a', p_ok: true }]); assert.deepEqual(r.hapus, ['ultah/1.jpg']) })
test('gagal dicatat untuk diulang dan alamat tidak masuk log', async () => { const r = await jalan({ macet: true }); assert.deepEqual(r.hasil, [{ p_id: 'a', p_ok: false }]); assert.doesNotMatch(r.log.join(), /ani@/) })
test('alamat aneh tidak dikirimi', async () => { const r = await jalan({ baris: [{ ...B, email: 'a@b.test\r\nBcc: x@y.test' }] }); assert.equal(r.kirim.length, 0) })
test('isi: nama di-escape, kode, batas, dan syarat jelas; baris judul aman', () => { const s = isi({ ...B, nama: 'Ani\r\n<b>"x"' }); assert.doesNotMatch(s.html, /<b>"x"/); assert.match(s.html, /ABC234/); assert.match(s.text, /17 Maret 2027/); assert.match(s.text, /Rp30\.000/); assert.doesNotMatch(s.subjek, /[\r\n]/); assert.match(s.text, /tidak difoto/) })
