// Kirim foto ke email dari HP tamu dan iPad booth. 25 Des 2026: Gmail butuh ±60 detik untuk berkas besar, Safari iPhone memutus tanpa jawaban,
// layar menulis "Belum terkirim" padahal emailnya sampai.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { kirim } = createRequire(import.meta.url)('../booth/email-kirim.js')
const sb = (...jawab) => { const minta = []; return { minta, functions: { invoke: async (f, { body }) => { minta.push([f, body]); const j = jawab.length > 1 ? jawab.shift() : jawab[0]; if (j instanceof Error) throw j; return j } } } }
const putus = { data: null, error: { name: 'FunctionsFetchError', context: new TypeError('Load failed') } }
const http = (status, isi) => ({ data: null, error: { name: 'FunctionsHttpError', context: new Response(JSON.stringify(isi ?? {}), { status }) } })
const B = { token: 'ab'.repeat(16), email: 'a@b.co' }, cepat = { jeda: 1, batas: 60, tahan: 0 }

test('sambungan putus sebelum jawaban datang: ragu, bukan gagal, dan tidak dikirim ulang sendiri', async () => {
  const s = sb(putus); assert.equal(await kirim(s, B, cepat), 'ragu'); assert.equal(s.minta.length, 1)
  assert.equal(await kirim(sb(new TypeError('Load failed')), { ...B, email: 'z@b.co' }, cepat), 'ragu')
})
test('sesudah ragu, alamat yang sama ditahan sebentar supaya emailnya tidak dobel; alamat lain tetap jalan', async () => {
  const s = sb(putus, { data: { ok: true, terlampir: true }, error: null }), o = { ...cepat, tahan: 80 }, C = { ...B, email: 'c@b.co' }
  assert.equal(await kirim(s, C, o), 'ragu'); assert.equal(await kirim(s, C, o), 'ragu'); assert.equal(s.minta.length, 1)
  assert.equal(await kirim(s, { ...B, email: 'd@b.co' }, o), 'lampir'); await new Promise(r => setTimeout(r, 100)); assert.equal(await kirim(s, C, o), 'lampir'); assert.equal(s.minta.length, 3)
})
test('server menjawab: terlampir, tanpa lampiran, salah alamat, batas, Gmail menolak', async () => {
  for (const [j, mau] of [[{ data: { ok: true, terlampir: true }, error: null }, 'lampir'], [{ data: { ok: true, terlampir: false }, error: null }, 'ok'], [http(400, { galat: 'email' }), 'salah'], [http(429, { galat: 'batas' }), 'batas'],
    [http(502, { ok: false, galat: 'kirim' }), 'gagal'], [http(404, { galat: 'foto' }), 'gagal'], [http(504), 'ragu'], [http(546), 'ragu']]) assert.equal(await kirim(sb(j), { ...B, email: mau + '@b.co' }, cepat), mau)
})
test('server mengirim di belakang: ditanya sampai selesai, tahan putus di tengah, yang ditanya tidak pernah mengirim lagi', async () => {
  const jalan = { data: { ok: true, status: 'jalan' }, error: null }, s = sb(jalan, jalan, putus, putus, { data: { ok: true, status: 'terkirim', terlampir: true }, error: null })
  assert.equal(await kirim(s, B, cepat), 'lampir'); assert.equal(s.minta[0][1].antre, true); assert.ok(s.minta.slice(1).every(([, b]) => b.cek === true)); assert.equal(s.minta[0][1].cek, undefined)
  assert.equal(await kirim(sb(jalan, { data: { ok: true, status: 'gagal' }, error: null }), B, cepat), 'gagal'); assert.equal(await kirim(sb(jalan), { ...B, email: 'lama@b.co' }, cepat), 'ragu')
})
test('HP tidak ada sinyal: tidak mengirim apa pun', async () => { const s = sb(putus); assert.equal(await kirim(s, B, { ...cepat, online: false }), 'gagal'); assert.equal(s.minta.length, 0) })
