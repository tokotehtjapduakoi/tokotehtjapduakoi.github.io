// Penghapus salinan email booth, diuji dengan Gmail TIRUAN (IMAP di memori). Tidak menyentuh Gmail asli.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sapu } from '../supabase/functions/kirim-kenangan/kotak.ts'
import { susun } from '../supabase/functions/kirim-kenangan/surat.ts'

const KITA = 'X-Koi-Booth: foto-booth-v1\r\n\r\n', AKUN = { user: 'toko@gmail.com', sandi: 'a"b\\c' }, KINI = Date.UTC(2026, 11, 25)
// Tiap surat: id, kepala X-Koi-Booth (atau kosong), folder. Semua Email = semua yang tidak di Sampah, seperti Gmail.
function gmail(surat, { uidplus = true, gagal = '', pecah = 7 } = {}) {
  let keluar = Buffer.from('* OK siap\r\n'), masuk = '', pilih = '', baca = false; const log = [], S = surat.map((x, i) => ({ id: i + 1, h: '', f: 'Terkirim', del: false, ...x }))
  const isi = f => S.filter(x => f === 'Semua' ? x.f !== 'Sampah' : x.f === f), jawab = s => { keluar = Buffer.concat([keluar, Buffer.from(s, 'latin1')]) }
  const jalan = l => { log.push(l); const [t, ...r] = l.split(' '), p = r.join(' '), sel = a => { const u = a.split(',').map(Number); return isi(pilih).filter(x => u.includes(x.id)) }
    if (gagal && p.startsWith(gagal)) return jawab(`${t} NO tidak bisa\r\n`)
    let m
    if (p.startsWith('LOGIN')) { if (p !== 'LOGIN "toko@gmail.com" "a\\"b\\\\c"') return jawab(`${t} NO sandi\r\n`) }
    else if (p === 'CAPABILITY') jawab(`* CAPABILITY IMAP4rev1 MOVE ${uidplus ? 'UIDPLUS ' : ''}X-GM-EXT-1\r\n`)
    else if (p.startsWith('LIST')) jawab('* LIST (\\HasNoChildren) "/" "INBOX"\r\n* LIST (\\All \\HasNoChildren) "/" "[Gmail]/Semua Email"\r\n* LIST (\\HasNoChildren \\Sent) "/" "[Gmail]/Surat Terkirim"\r\n* LIST (\\HasNoChildren \\Trash) "/" "[Gmail]/Sampah"\r\n')
    else if ((m = /^(SELECT|EXAMINE) "\[Gmail\]\/(.*)"$/.exec(p))) { pilih = { 'Semua Email': 'Semua', 'Surat Terkirim': 'Terkirim', Sampah: 'Sampah' }[m[2]]; baca = m[1] === 'EXAMINE'; jawab('* 3 EXISTS\r\n') }
    else if ((m = /^UID SEARCH SINCE (\S+)$/.exec(p))) { assert.match(m[1], /^\d+-[A-Z][a-z]{2}-2026$/); jawab(`* SEARCH${isi(pilih).map(x => ' ' + x.id).join('')}\r\n`) }
    else if ((m = /^UID FETCH (\S+)/.exec(p))) for (const x of sel(m[1])) { const h = x.h || '\r\n'; jawab(`* ${x.id} FETCH (UID ${x.id} BODY[HEADER.FIELDS (X-Koi-Booth)] {${h.length}}\r\n${h})\r\n`) }
    else if ((m = /^UID MOVE (\S+) "\[Gmail\]\/Sampah"$/.exec(p))) { assert.ok(!baca); for (const x of sel(m[1])) x.f = 'Sampah' }
    else if ((m = /^UID STORE (\S+) \+FLAGS.SILENT \(\\Deleted\)$/.exec(p))) { assert.ok(!baca && pilih === 'Sampah'); for (const x of sel(m[1])) x.del = true }
    else if ((m = /^UID EXPUNGE (\S+)$/.exec(p))) { assert.ok(uidplus && pilih === 'Sampah'); for (const x of sel(m[1])) if (x.del) S.splice(S.indexOf(x), 1) }
    else if (p !== 'LOGOUT') return jawab(`${t} BAD ${p}\r\n`)
    jawab(`${t} OK beres\r\n`) }
  return { S, log, c: { close() {}, read: async b => { if (!keluar.length) return null; const n = Math.min(pecah, keluar.length, b.length); b.set(keluar.subarray(0, n)); keluar = keluar.subarray(n); return n },
    write: async b => { masuk += Buffer.from(b).toString('latin1'); let i; while ((i = masuk.indexOf('\r\n')) >= 0) { const l = masuk.slice(0, i); masuk = masuk.slice(i + 2); jalan(l) } return b.length } } }
}
const LAIN = [{ nama: 'nota' }, { nama: 'mirip', h: 'X-Koi-Booth: foto-booth-v10\r\n\r\n' }, { nama: 'lipat', h: 'X-Koi-Booth: lain\r\n foto-booth-v1\r\n\r\n' }, { nama: 'sampah pemilik', f: 'Sampah' }, { nama: 'sampah bertanda', f: 'Sampah', del: true }, { nama: 'masuk', f: 'Masuk' }]

test('surat booth memakai tanda yang dikenali penghapus', () => {
  const s = [...susun({ dari: 'a', ke: 'b', subjek: 'c', html: '', text: '' })].join('').split('\r\n\r\n')[0]; assert.match(s + '\r\n', /\r\nX-Koi-Booth: foto-booth-v1\r\n/)
})
test('hanya email booth yang hilang permanen; nota, email mirip, dan isi Sampah milik pemilik utuh', async () => {
  const g = gmail([{ nama: 'booth1', h: KITA }, ...LAIN, { nama: 'booth2', h: KITA }, { nama: 'booth sisa', h: KITA, f: 'Sampah' }])
  assert.deepEqual(await sapu(g.c, AKUN, 2, KINI), { dipindah: 2, dihapus: 3, tersisa: 0 })
  assert.deepEqual(g.S.map(x => [x.nama, x.f]), LAIN.map(x => [x.nama, x.f ?? 'Terkirim'])); assert.ok(g.log.some(l => l.includes('SINCE 23-Dec-2026')))
})
test('tidak ada email booth: tidak ada perintah yang mengubah apa pun', async () => {
  const g = gmail(LAIN); assert.deepEqual(await sapu(g.c, AKUN, 2, KINI), { dipindah: 0, dihapus: 0, tersisa: 0 }); assert.ok(!g.log.some(l => /MOVE|STORE|EXPUNGE/.test(l)))
})
test('ratusan email: dibaca per 200, yang booth saja dihapus', async () => {
  const g = gmail([...Array(450)].map((_, i) => ({ nama: 'n' + i, h: i % 50 ? '' : KITA })), { pecah: 4000 }); const r = await sapu(g.c, AKUN, 30, KINI)
  assert.equal(r.dihapus, 9); assert.equal(g.S.length, 441)
})
test('putus di tengah: galat, tidak salah hapus, lalu percobaan berikutnya menuntaskan', async () => {
  for (const gagal of ['UID MOVE', 'UID STORE', 'UID EXPUNGE', 'LOGIN']) {
    const g = gmail([{ nama: 'booth', h: KITA }, ...LAIN], { gagal }); await assert.rejects(sapu(g.c, AKUN, 2, KINI), e => /^IMAP/.test(e.message) && !e.message.includes('b\\c')); assert.equal(g.S.length, 1 + LAIN.length)
    const h = gmail(g.S.map(({ id, ...x }) => x)); assert.equal((await sapu(h.c, AKUN, 30, KINI)).tersisa, 0); assert.equal(h.S.length, LAIN.length) }
})
test('server tanpa UIDPLUS: tidak memakai EXPUNGE biasa, melaporkan yang masih di Sampah', async () => {
  const g = gmail([{ nama: 'booth', h: KITA }, ...LAIN], { uidplus: false }); assert.deepEqual(await sapu(g.c, AKUN, 2, KINI), { dipindah: 1, dihapus: 0, tersisa: 1 }); assert.ok(!g.log.some(l => l.includes('EXPUNGE')))
})
