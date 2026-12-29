// Kata yang dilihat orang di booth: "karyawan", bukan "staf"; petunjuk menunya harus benar-benar ada di Kasir.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'
const baca = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8')
// Yang dibuang: komentar, pola /Khusus staf/ untuk pesan database, nama kelas/id/layar.
const terlihat = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\/Khusus staf\//g, '')
  .replace(/panel-staf|logo-staf|"staf"|\bstaf(?=:\(\)=>|\(\)\{)/g, '')
for (const f of ['booth/booth.js', 'booth/kasir/kasir.js', 'booth/pemilik/pemilik.js', 'booth/meja/meja.js'])
  test(`${f}: tidak ada kata staf yang terlihat`, () => assert.deepEqual(terlihat(baca(f)).match(/.{0,40}\bstaff?\b.{0,20}/gi) || [], []))
test('petunjuk menu: Atur → Karyawan, dan bagian itu ada di Kasir', () => {
  for (const f of ['booth/booth.js', 'booth/pemilik/pemilik.js']) assert.match(baca(f), /Kasir(?: Koi)? → Atur → Karyawan/)
  assert.match(baca('kasir/pemilik.js'), /NAMA_SEKSI\.karyawan="Karyawan"/)
})
