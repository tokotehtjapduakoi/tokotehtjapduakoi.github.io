// Teks yang diisi booth (tanggal, nomor) harus jatuh di dalam lembar sesudah diputar. Pos bentuk 8: tanggal cap tengah dulu ikut terputar ke tepi atas dan terpotong.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'
const D = JSON.parse(readFileSync(new URL('../booth/struk/daftar.json', import.meta.url), 'utf8'))
test('semua teks bingkai berada di dalam lembarnya', () => {
  const luar = []
  for (const [k, v] of Object.entries(D)) for (const t of v.teks || []) {
    if (/@(?!d\+0)/.test(t.t)) continue // Kalender: angka besok dan bulan tetangga sengaja terpotong tepi; tanggal hari ini tetap diperiksa
    const r = t.r || 0, px = t.px ?? t.x, py = t.py ?? t.y, dx = t.x - px, dy = t.y - py
    const x = px + dx * Math.cos(r) - dy * Math.sin(r), y = py + dx * Math.sin(r) + dy * Math.cos(r), z = parseFloat(t.f.match(/([\d.]+)px/)[1])
    // puncak huruf = 0,8 ukuran di atas garis dasar, ikut arah putaran
    const X = x + .8 * z * Math.sin(r), Y = y - .8 * z * Math.cos(r)
    if ([[x, y], [X, Y]].some(([a, b]) => a < 4 || b < 4 || a > v.w - 4 || b > v.h - 4)) luar.push(`${k} "${t.t}" ${Math.round(x)},${Math.round(y)}`)
  }
  assert.deepEqual(luar, [])
})
