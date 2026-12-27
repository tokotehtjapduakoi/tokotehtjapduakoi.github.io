// Uji booth/gif.js: titipan di dalam JPEG tidak merusak foto atau pratinjau email, dan GIF yang dirakit bisa dibuka pembaca lain (Pillow).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../booth/pratinjau.js'
import '../booth/gif.js'
const G = globalThis.BoothGif, f = n => new Uint8Array(readFileSync(new URL('../assets/email/' + n, import.meta.url)))
const gabung = async (foto, { p, seg }) => new Uint8Array(await new Blob([foto.slice(0, p), ...seg, foto.slice(p)]).arrayBuffer())

test('titipan GIF: dipetik utuh, berdampingan dengan pratinjau email, berkas rusak ditolak', async () => {
  const foto = f('foto-nota-id.jpg'), a = f('foto-tutup-id.jpg'), b = f('foto-nota-id.jpg')
  assert.ok(a.length > 65533) // lebih dari satu segmen
  const jadi = await gabung(await gabung(foto, BoothPratinjau.sisip(foto, a)), G.sisip(foto, [a, b, a], 70)), x = G.petik(jadi)
  assert.equal(x.jeda, 70); assert.equal(x.gambar.length, 3)
  assert.deepEqual(new Uint8Array(await x.gambar[0].arrayBuffer()), a); assert.deepEqual(new Uint8Array(await x.gambar[1].arrayBuffer()), b)
  assert.equal(G.petik(foto), null)
  for (const rusak of [new Uint8Array(9), jadi.slice(0, 70000), new Uint8Array([0xff, 0xd8, 0xff, 0xef, 0, 0])]) assert.equal(G.petik(rusak), null)
})
test('urutan: beberapa foto bergiliran, satu foto maju lalu mundur', () => {
  assert.deepEqual(G.urutan(3), [0, 1, 2]); assert.deepEqual(G.urutan(4, true), [0, 1, 2, 3, 2, 1]); assert.deepEqual(G.urutan(2, true), [0, 1])
})
test('GIF asli: terbaca Pillow, berulang terus, jeda dan warnanya benar', async () => {
  const w = 161, h = 203, D = [0, 1, 2].map(k => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, dalam = x > 40 && y > 40
    d.set(dalam ? [(x * 7 + k * 90) & 255, (y * 5 + k * 40) & 255, (x * y + k * 30) & 255, 255] : [94, 28, 38, 255], i) } return d })
  const dir = mkdtempSync(join(tmpdir(), 'gif-')), p = join(dir, 'a.gif')
  try {
    writeFileSync(p, new Uint8Array(await (await G.rakit(D, w, h, 70)).arrayBuffer())); D.forEach((d, i) => writeFileSync(join(dir, i + '.raw'), d))
    const o = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', `
import sys,json
from PIL import Image,ImageChops,ImageStat
g=Image.open(sys.argv[1]);r=[]
for i in range(g.n_frames):
    g.seek(i);a=g.convert("RGB");b=Image.frombytes("RGBA",g.size,open(sys.argv[2]+"/%d.raw"%i,"rb").read()).convert("RGB")
    r.append([max(ImageStat.Stat(ImageChops.difference(a,b)).mean),g.info["duration"],a.getpixel((5,5))])
print(json.dumps([g.size,g.info.get("loop"),r]))`, p, dir]).toString())
    assert.deepEqual(o[0], [w, h]); assert.equal(o[1], 0); assert.equal(o[2].length, 3)
    for (const [beda, jeda, tepi] of o[2]) { assert.ok(beda < 22, 'beda ' + beda); assert.equal(jeda, 700); assert.ok(Math.abs(tepi[0] - 94) < 12, tepi.join()) }
  } finally { rmSync(dir, { recursive: true }) }
})
