// Email laporan pemilik: pintu cron, judul tanpa rupiah, isi di-escape, gagal diulang. Jalankan dari _uji/.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, surat } from '../supabase/functions/laporan-pemilik/inti.ts'
import { susun } from '../supabase/functions/kirim-kenangan/surat.ts'
const R = 'f'.repeat(64), nol = { n: 0, rp: 0, biasa: 0, tanda: false, per: [] }
export const B = (o = {}, k = {}) => ({ id: 'a', email: 'pemilik@contoh.test', jenis: 'tutup', tanggal: '2026-12-29', ...o, isi: { omzet: 512000, notas: 24, lalu: 468000,
  bayar: [{ name: 'QRIS', count: 17, total: 363000 }, { name: 'Tunai', count: 7, total: 149000 }], laris: [{ item: 'Teh Tarik', variant: 'SIZE M', qty: 9 }],
  kontrol: { tanda: 1, batal: nol, laci: { n: 1, rp: 12000, biasa: 0, tanda: true, per: [{ nama: 'Budi', n: 1 }] }, ulang: nol, gratis: nol, diskon: nol, ...k },
  tutup: { at: '2026-12-29T15:58:00Z', oleh: 'Budi' }, belanja: [{ nama: 'Teh hitam', hari: 1.8, beli: 2, kemasan: 'bungkus' }, { nama: 'Susu evaporasi', hari: 0, beli: 1, kemasan: 'dus' }] } })
const jalan = async (o = {}) => { const log = [], kirim = [], hasil = [], rpc = []
  const r = await handle(new Request('https://x.test', { method: o.method ?? 'POST', headers: { 'x-cron-secret': o.rahasia ?? R } }), { env: k => o.tanpaGmail ? '' : ({ GMAIL_USER: o.gmail ?? 'toko@contoh.test', GMAIL_APP_PASSWORD: 'x' })[k] ?? '', log: s => log.push(s),
    db: () => ({ rpc: async (f, a) => { rpc.push(f); return f === 'pos_wa_cron_cek' ? { data: a.p_secret === R } : f === 'keu_laporan_ambil' ? { data: o.baris ?? [B()] } : (hasil.push(a), { data: null }) } }),
    kirim: async m => { if (o.macet) throw new Error('SMTP 550 <pemilik@contoh.test> Rp512.000'); kirim.push(m) } }); return { s: r.status, j: await r.json(), log, kirim, hasil, rpc } }
test('tanpa rahasia cron: tidak membaca antrean, tidak mengirim', async () => { for (const rahasia of ['', 'a'.repeat(64), "' or 1=1"]) { const r = await jalan({ rahasia }); assert.equal(r.s, 401); assert.ok(!r.rpc.includes('keu_laporan_ambil')); assert.equal(r.kirim.length, 0) } assert.equal((await jalan({ method: 'PUT' })).s, 405) })
test('terkirim ke alamat akun pemilik dan dicatat', async () => { const r = await jalan(); assert.deepEqual(r.j, { ok: true, terkirim: 1, gagal: 0 }); assert.equal(r.kirim[0].ke, 'pemilik@contoh.test'); assert.deepEqual(r.hasil, [{ p_id: 'a', p_ok: true }]) })
test('gagal diulang, alamat tidak masuk log', async () => { const r = await jalan({ macet: true }); assert.deepEqual(r.hasil, [{ p_id: 'a', p_ok: false }]); assert.doesNotMatch(r.log.join(), /pemilik@/) })
test('alamat aneh dan tanpa Gmail tidak dikirimi', async () => { assert.equal((await jalan({ baris: [B({ email: 'a@b.test\r\nBcc: x@y.test' })] })).kirim.length, 0); assert.equal((await jalan({ tanpaGmail: true })).s, 503) })
test('judul dan cuplikan tidak memuat rupiah', () => { for (const jenis of ['tutup', 'harian', 'bulanan']) { const s = surat(B({ jenis, tanggal: '2026-12-01' })); assert.doesNotMatch(s.subjek, /Rp|512/); assert.doesNotMatch(s.html.match(/display:none[^>]*>([^<]*)/)[1], /Rp/) } assert.equal(surat(B()).subjek, 'Koi sudah tutup, 1 hal perlu dicek') })
test('isi tutup toko lengkap', () => { const s = surat(B()); for (const x of ['Rp512.000', '24 nota', 'Selasa lalu Rp468.000', 'tutup 23.58 oleh Budi', 'Laci kurang', 'Rp12.000', 'cukup 1,8 hari', '2 bungkus', 'habis']) { assert.ok(s.html.includes(x), x); assert.ok(s.text.includes(x), x) } })
test('nama jahat di-escape dan baris judul aman', () => { const s = surat(B({}, { batal: { n: 6, rp: 128000, biasa: 1, tanda: true, per: [{ nama: '<img src=x onerror=alert(1)>\r\nBcc: a', n: 6 }] } })); assert.doesNotMatch(s.html, /<img src=x/); assert.doesNotMatch(s.subjek, /[\r\n]/); assert.match(s.subjek, /2 hal/) })
test('tidak ada yang janggal: dikatakan, tanpa kotak merah', () => { const s = surat(B({}, { tanda: 0, laci: nol })); assert.equal(s.subjek, 'Koi sudah tutup, semua wajar'); assert.match(s.html, /Tidak ada yang di luar kebiasaan/) })
test('salinan di Gmail toko disapu, kecuali pemiliknya memakai Gmail toko itu sendiri', async () => {
  const biasa = (await jalan()).kirim[0], sendiri = (await jalan({ gmail: 'Toko.Koi@gmail.com', baris: [B({ email: 'tokokoi@gmail.com' })] })).kirim[0]
  assert.equal(biasa.simpan, false); assert.equal(sendiri.simpan, true)
  assert.match([...susun(biasa)].join(''), /X-Koi-Booth: foto-booth-v1\r\nMIME/); assert.doesNotMatch([...susun(sendiri)].join(''), /X-Koi-Booth/); assert.match([...susun(sendiri)].join(''), /koi\.dkandco\.id>\r\nMIME-Version/) })
test('kontrol dimatikan: laporan tetap jalan tanpa menyebut wajar', () => { const s = surat(B({}, {})); const b = B(); b.isi.kontrol = null; const m = surat(b); assert.match(s.subjek, /1 hal/); assert.equal(m.subjek, 'Koi sudah tutup'); assert.doesNotMatch(m.html + m.text, /wajar|kebiasaan|Perlu dicek/); assert.match(m.html, /Rp512\.000/) })
test('kode penerima: hanya kodenya, tanpa angka uang', async () => { const r = await jalan({ baris: [B({ jenis: 'kode', email: 'istri@contoh.test' })].map(b => ({ ...b, isi: { kode: '482913' } })) }); const m = r.kirim[0]; assert.equal(m.ke, 'istri@contoh.test'); assert.doesNotMatch(m.subjek, /482913/); assert.match(m.text, /482913/); assert.match(m.html, /482913/); assert.doesNotMatch(m.html + m.text, /Rp\d|undefined|omzet/i) })
