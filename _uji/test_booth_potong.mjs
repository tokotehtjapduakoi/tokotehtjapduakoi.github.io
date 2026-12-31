// Lembar 4R yang dipotong jadi kartu (pemilik 26 Des 2026: "bikinkan itu semua"). Jalankan dari _uji/.
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), SB = createRequire(import.meta.url)('../booth/struk-bingkai.js')
const D = JSON.parse(baca('booth/struk/daftar.json')), b = baca('booth/booth.js'), JEPRET = { 2: 2, 3: 3, 4: 2, 5: 4, 6: 3, 7: 4 }, KARTU = { 2: 2, 3: 3, 4: 2, 5: 4, 6: 2, 7: 3 }, KOTAK = { 5: [4], 7: [6, 8] }
const KONSEP = new Set(SB.URUT.map(SB.konsep)).size // 25 lama + konsep baru yang sudah dipasang
test('semua konsep lengkap: enam cara potong (5 = 4 kartu kecil, 7 = 1 strip + 2 kartu), kartu rebahan dan berdiri, berkasnya ada', () => {
  assert.deepEqual(SB.jumlah('pt'), [2, 3, 4, 5, 6, 7, 8])
  for (const n of [2, 3, 4, 5, 6, 7]) { const J = SB.untuk(n, 'pt'); assert.equal(J.length, KONSEP); assert.equal(new Set(J.map(j => SB.DESAIN[j][0])).size, KONSEP)
    for (const j of J) for (const a of ['v', 'h']) { const k = `${j}-${a}-pt`, m = D[k + '-w']; assert.ok(m, k)
      assert.deepEqual([m.w, m.h], a === 'v' ? [1200, 1800] : [1800, 1200], k); assert.ok((KOTAK[n] || [n]).includes(m.foto.length), `${k} isi ${m.foto.length}`); assert.equal(SB.jepret(j, 'pt'), JEPRET[n], k)
      assert.deepEqual(m.foto.slice(0, JEPRET[n]).map(f => f.i), [0, 1, 2, 3].slice(0, JEPRET[n]), `${k}: kotak pertama harus foto pertama`)
      m.foto.forEach(f => { const r = f.w / f.h, x = m.foto[f.i]; assert.ok(Math.min(Math.abs(r - .75), Math.abs(r - 4 / 3)) < .02, `${k} rasio ${r}`); assert.equal(r > 1, x.w > x.h, `${k}: foto kembar beda bentuk`) })
      assert.equal(m.qr.length, KARTU[n], `${k} QR`); assert.equal(m.label.length, KARTU[n], k); for (const q of m.qr) assert.ok(q.s >= 100, `${k} QR ${q.s}`)
      for (const f of [`${k}-w`, `${k}-besar`]) assert.ok(existsSync(new URL(`../booth/struk/${f}.webp`, import.meta.url)), f) } }
})
test('1 strip + 2 kartu: nomor foto di kartu mengikuti labelnya', () => {
  const nomor = k => D[`${k}-pt-w`].foto.slice(4).map(f => f.i), baru = k => D[`${k}-pt-w`].qr[0].d
  for (const [k, mau] of [['luk7-h', [1, 2]], ['dek7-h', [2, 3, 0, 1]]]) if (!baru(k)) assert.deepEqual(nomor(k), mau)
  for (const j of SB.untuk(7, 'pt')) for (const a of ['v', 'h']) if (baru(`${j}-${a}`)) { const F = D[`${j}-${a}-pt-w`].foto, N = nomor(`${j}-${a}`) // foto kembar tidak dobel dan sebentuk dengan jepretannya
    assert.equal(new Set(N).size, N.length, j); F.slice(4).forEach(f => assert.equal(f.w > f.h, F[f.i].w > F[f.i].h, `${j}-${a} kembar beda bentuk`)) }
  if (!baru('luk7-v')) for (const f of D['luk7-v-pt-w'].foto) assert.equal(f.l, f.i)
})
test('kertas lain tidak ikut berubah: nomor 5-7 hanya ada di lembar potong', () => {
  assert.deepEqual(SB.jumlah('4r'), [1, 2, 3, 4]); assert.deepEqual(SB.jumlah('st'), [2, 3, 4]); assert.deepEqual(SB.jumlah(), [1, 2, 3, 4]); assert.equal(SB.jepret('pos4'), 4); assert.equal(SB.jepret('kar1', '4r'), 1)
})
test('foto dipindah ke kotaknya tanpa mengubah aslinya', () => {
  const o = { shots: ['A', 'B'], mirror: [true, false], muka: [{ z: 2 }, null] }, p = SB.opsiKotak(o, 0, 3)
  assert.equal(p.shots[3], 'A'); assert.equal(p.mirror[3], true); assert.deepEqual(p.muka[3], { z: 2 }); assert.deepEqual(o.shots, ['A', 'B']); assert.equal(SB.opsiKotak(o, 1, 1), o)
})
test('booth: tamu 4R ditanya utuh atau dipotong, server tetap menerima paket yang sama', () => {
  for (const x of ['bentuk:()=>', 'bentuk(){', 'S.kertas==="4r"||S.kertas==="pt"?"single"']) assert.ok(b.includes(x), x)
  assert.ok(!/ke\([^()]*"arah"\)/.test(b.replace(/bentuk\(\)\{[^\n]*/, '').replace(/const mulaiFrame=[^\n]*/, '')), 'semua jalan ke arah lewat mulaiFrame')
  const f = new Function('S', 'ke', b.match(/const mulaiFrame=[^\n]*/)[0] + ';mulaiFrame()'), ke = k => { let l; f({ kertas: k }, x => l = x); return l }
  assert.equal(ke('4r'), 'bentuk'); assert.equal(ke('pt'), 'bentuk'); assert.equal(ke('st'), 'arah'); assert.equal(ke('struk'), 'arah')
})
test('daftar struk memakai nomor versi yang sama dengan mesinnya (peramban menyimpan berkas 10 menit; daftar lama + mesin baru = frame gagal dimuat)', () => {
  const v = baca('booth/index.html').match(/struk-bingkai\.js\?v=(\d+)/)[1]; assert.ok(baca('booth/struk-bingkai.js').includes(`fetch("struk/daftar.json?v=${v}")`), `daftar.json?v=${v}`); assert.match(baca('booth/struk-bingkai.js'), /\.webp",\{cache:"no-cache"\}/, 'gambar bingkai selalu dicek ke server')
})
test('laju kirim ke printer: bawaan tetap menunggu balasan; hanya halaman uji yang boleh tanpa balasan', async () => {
  createRequire(import.meta.url)('../booth/cetak.js'); const C = globalThis.BoothCetak, D = Uint8Array.from({ length: 700 }, (_, i) => i & 255)
  const P = () => { const o = { jalur: [], isi: [], properties: { write: true, writeWithoutResponse: true } }; o.writeValueWithResponse = async p => { o.jalur.push('w'); o.isi.push(...p) }; o.writeValueWithoutResponse = async p => { o.jalur.push('t'); o.isi.push(...p) }; return o }
  const a = P(), b = P(); await C.kirimKe(a, D); await C.kirimKe(b, D, { tanpaBalas: true, jeda: 1 })
  assert.deepEqual([...new Set(a.jalur)], ['w']); assert.deepEqual([...new Set(b.jalur)], ['t']); assert.deepEqual(a.isi, [...D]); assert.deepEqual(b.isi, [...D])
})
test('2 kartu berpasangan (nomor 8): kartu atas terbalik, foto, tulisan, dan QR-nya ikut terbalik', () => {
  const J = [...SB.untuk(8, 'pt'), ...SB.untukUltah(8, 'pt')]; assert.equal(J.length, KONSEP + 4)
  for (const j of J) { assert.equal(SB.jepret(j, 'pt'), 2)
    for (const a of ['v', 'h']) { const k = `${j}-${a}-pt`, m = D[k + '-w']; assert.ok(m, k); assert.deepEqual([m.w, m.h], a === 'v' ? [1200, 1800] : [1800, 1200], k)
      assert.deepEqual(m.foto.map(f => f.i), [0, 1], k); assert.deepEqual(m.label, [0, 1], k); assert.equal(m.qr.length, 2, k); for (const q of m.qr) assert.ok(q.s >= 100, `${k} QR ${q.s}`)
      if (a === 'v') for (const q of m.qr) assert.ok(Math.min(q.y, 1800 - q.y - q.s) > (q.d ? 22 : 40), `${k} QR mepet tepi: ${q.y}`)
      const lama = !m.qr[0].d, miring = lama ? .01 : .09, // foto di bingkai baru boleh sedikit miring
         balik = a !== 'v' ? [0, 0] : lama ? [0, Math.PI] : m.foto.map(f => Math.abs(f.r) > 3 ? Math.PI : 0); // bingkai baru (qr.d, kotaknya sudah termasuk kertas): kartu atas boleh tegak atau terbalik, asal QR-nya searah fotonya
      m.foto.forEach((f, i) => { assert.ok(Math.abs(Math.abs(f.r) - balik[i]) < miring, `${k} foto ${i}`); assert.ok(Math.abs(Math.abs(m.qr[i].r || 0) - balik[i]) < miring, `${k} QR ${i}`); const r = f.w / f.h; assert.ok(Math.min(Math.abs(r - .75), Math.abs(r - 4 / 3)) < .02, `${k} rasio ${r}`) })
      if (a === 'v' && !lama) assert.ok((m.foto[0].y - 900) * (m.foto[1].y - 900) < 0, k); if (a === 'v' && lama) { assert.ok(m.foto[0].y > 900 && m.foto[1].y < 900, k); assert.ok(m.qr[0].y > 900 && m.qr[1].y < 900, k); assert.ok(m.teks.some(t => Math.abs((t.r || 0) - Math.PI) < .01), k + ' tulisan') }
      for (const f of [`${k}-w`, `${k}-besar`]) assert.ok(existsSync(new URL(`../booth/struk/${f}.webp`, import.meta.url)), f) } }
  for (const l of b.match(/pt:\{2:\[.*?\]\}/g)) assert.match(l, /8:\["/)
})
test('semua konsep punya 44 bentuk: struk 16, 4R 8, strip 6, potong 14', () => {
  const T = [...new Set([...SB.URUT, ...Object.keys(SB.DESAIN).filter(SB.ultah)].filter(j => /\d$/.test(j)).map(j => j.slice(0, -1)))]; assert.equal(T.length, KONSEP + 4)
  for (const t of T) { let n = 0; for (const a of ['v', 'h']) { for (const j of [1, 2, 3, 4]) for (const m of ['58p', '80p', '4r', 'st']) n += !!(D[`${t}${j}-${a}-${m}-w`] || (m.endsWith('p') && D[`${t}-${a}-${m}-w`])); for (const j of [2, 3, 4, 5, 6, 7, 8]) n += !!D[`${t}${j}-${a}-pt-w`] } assert.equal(n, 44, t) }
})
test('nomor 8: Salah Masuk Lukisan memakai lukisannya masing-masing, nama yang ulang tahun hanya di kartu yang tegak', () => {
  for (const a of ['v', 'h']) { if (!D[`luk8-${a}-pt-w`].qr[0].d) assert.deepEqual(D[`luk8-${a}-pt-w`].foto.map(f => f.l), [0, 1])
    for (const u of ['ulk', 'ulp', 'ull', 'uld']) { const m = D[`${u}8-${a}-pt-w`]; assert.equal(m.nama.length, 1, u); const n = m.nama[0]; assert.ok(a === 'v' ? n.y > 900 && n.y + n.h < 1800 : n.x + n.w < 900, `${u} ${a}`) } }
})
