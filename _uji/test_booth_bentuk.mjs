// Nama tiap bentuk cetakan (pemilik 27 Des 2026). Jalankan dari _uji/.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const R = createRequire(import.meta.url), B = R('../booth/bentuk.js'), SB = R('../booth/struk-bingkai.js'), baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
test('44 cetakan bernama, 36 nama, tidak ada yang kembar di kedua bahasa', () => {
  assert.equal(B.semua().length, 44)
  for (const l of ['id', 'en']) { const a = Object.keys(B.NAMA).flatMap(k => ['v', 'h'].flatMap(x => Object.keys(B.NAMA[k][x]).map(n => B.nama(k, x, n, l)))); assert.equal(a.length, 36); assert.equal(new Set(a).size, 36, l); assert.ok(a.every(Boolean)) }
})
test('setiap bentuk yang bisa dipilih di booth punya nama, dan sebaliknya', () => {
  for (const k of ['struk', 'st', '4r', 'pt']) for (const a of ['v', 'h']) assert.deepEqual(Object.keys(B.NAMA[k][a]).map(Number), SB.jumlah(k === 'struk' ? 80 : k), k + a)
})
test('tamu tidak membaca kata teknis, bentuk tak dikenal tidak menulis undefined', () => {
  assert.ok(B.semua().every(x => !/vertikal|horizontal|tegak|rebah|landscape|portrait/i.test(x.nama))); assert.equal(B.nama('struk', 'v', 9), ''); assert.equal(B.nama('x', 'v', 1), '')
})
test('nama tampil di layar pilih booth dan di halaman Pemilik', () => {
  const b = baca('booth/booth.js'), p = baca('booth/pemilik/pemilik.js')
  assert.equal(b.split('namaBentuk(').length - 1, 3); for (const f of ['booth/index.html', 'booth/pemilik/index.html']) assert.match(baca(f), /bentuk\.js\?v=/); assert.match(p, /\["bentuk","Bentuk cetakan",/)
})
