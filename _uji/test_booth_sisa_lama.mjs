// Berkas bingkai lama keluar dari website (pemilik 2 Jan 2027: "Takedown aja sisa file lama nya"). Salinannya di arsip laptop pemilik.
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readdirSync, readFileSync } from 'node:fs'
const B = new URL('../booth/', import.meta.url), baca = f => readFileSync(new URL(f, B), 'utf8'), ada = f => existsSync(new URL(f, B))
test('gambar gerak lama, lukisan lama, dan bingkai lama halaman coba sudah tidak ada', () => {
  for (const f of ['struk/hidup', 'jendela/struk', 'jendela/struk-coba.js', 'lukisan.js']) assert.ok(!ada(f), f)
  assert.deepEqual(readdirSync(new URL('struk/', B)).filter(f => /^lukisan-/.test(f)), [])
})
test('tidak ada kode yang masih memanggilnya', () => {
  for (const f of ['booth.js', 'booth.css', 'index.html', 'm/index.html', 'jendela.html', 'jendela/coba.js', 'komposisi.js', 'struk-bingkai.js', 'struk-hidup.js', 'struk-dunia.js', 'gif.js'])
    assert.doesNotMatch(baca(f), /struk\/hidup|jendela\/struk|struk-coba|BoothLukisan|lukisan\.js|lukisan-\$|\bLK\b|lukisan\(\)|id="lubang"/, f)
})
test('video hidup: dunia kolam memakai gambar yang ada, dan cetakannya gambar bingkai itu sendiri', () => {
  const s = baca('struk-hidup.js'), n = [...s.match(/const dunia=\[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1])
  assert.equal(n.length, 3); for (const f of n) assert.ok(ada(f), f)
  assert.match(s, /P\.dasar=\(await g\.StrukBingkai\.pakai\(j,arah,mm\)\)\.w/)
})
test('halaman coba Jendela Tangan memakai bingkai yang sama dengan booth', () => {
  assert.match(baca('jendela.html'), /<script src="struk-bingkai\.js\?v=\d+">/)
  const j = baca('jendela/coba.js').match(/const BINGKAI="(\w+)"/)?.[1], d = JSON.parse(baca('struk/daftar.json'))
  for (const a of ['v', 'h']) assert.equal(new Set(d[`${j}-${a}-80p-w`].foto.map((f, i) => f.i ?? i)).size, 3, a)
})
test('pratinjau besar: frame rebahan tidak melebar keluar layar', () => {
  // --r milik :root = sudut 18px; dipakai sebagai perbandingan, seluruh width batal dan kanvas 2400 titik tampil selebar aslinya
  const css = baca('booth.css'); assert.match(css, /\.mendatar \.lf-gulir>\*\{width:min\(100%,\(100dvh - 200px\)\*var\(--lf-rasio,2\.5\),1500px\)/); assert.equal((css.match(/--lf-rasio:/g) || []).length, 0)
  assert.match(baca('booth.js'), /style="--lf-rasio:\$\{\{"4r":1\.5,pt:1\.5,st:3\}\[S\.kertas\]\|\|4\.17\}"/)
})
