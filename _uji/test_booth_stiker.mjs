// booth/stiker.js: stiker tamu tidak pernah menutup QR, di ukuran cetak mana pun; dan sakelar + angka alur di database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), D = JSON.parse(baca('booth/struk/daftar.json'))
const T = createRequire(import.meta.url)('../booth/stiker.js')
const kena = (m, s) => { const j = T.setengah(m, s); return [].concat(m.qr).some(q => { const dx = Math.max(q.x - s.x * m.w, 0, s.x * m.w - q.x - q.s), dy = Math.max(q.y - s.y * m.h, 0, s.y * m.h - q.y - q.s); return Math.hypot(dx, dy) < j - 0.5 }) }
test('stiker yang ditaruh tepat di QR digeser keluar atau tidak digambar, di semua cetakan', () => {
  let n = 0, hilang = 0
  for (const [k, m] of Object.entries(D)) for (const q of [].concat(m.qr)) for (const [dx, dy] of [[.5, .5], [0, 0], [1, .3]]) for (const z of [.2, .45, .9]) {
    const s = T.jepit(m, { id: 'hati', x: (q.x + dx * q.s) / m.w, y: (q.y + dy * q.s) / m.h, z, r: 0 }); n++; if (!s) { hilang++; continue }
    assert.ok(!kena(m, s), `${k} ${z}`); assert.ok(s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1, k)
  }
  assert.ok(n > 5000, String(n)); assert.ok(hilang / n < .05, `${hilang} dari ${n} hilang`)
})
test('stiker jauh dari QR tidak berubah tempat', () => { const s = { id: 'hati', x: .5, y: .1, z: .3, r: .4 }; assert.deepEqual(T.jepit(D['kar1-v-80p-w'], s), s) })
test('tiap konsep punya stiker temanya sendiri lebih dulu, tanpa kembar, semua ada gambarnya', () => {
  const SB = createRequire(import.meta.url)('../booth/struk-bingkai.js'); for (const j of SB.URUT) { const d = T.untuk(j); assert.equal(new Set(d).size, d.length, j); assert.ok(d.every(x => T.URUT.includes(x)), j); assert.ok(d.length >= 14, j); assert.ok(T.TEMA[SB.konsep(j)], j) }
})
test('urutan gambar sama dengan pembuatnya, dan berkasnya ada', () => { assert.equal(T.URUT.length, 32); for (const n of ['w', 'c']) assert.equal(readFileSync(new URL(`../booth/aset/stiker-${n}.webp`, import.meta.url)).subarray(8, 12).toString(), 'WEBP') })
