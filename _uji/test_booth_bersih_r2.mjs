// Uji pemilihan berkas R2 yang dihapus booth-bersih (tanpa R2 asli). Jalankan dari _uji/: node --test test_booth_bersih_r2.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pilihHapus } from '../supabase/functions/booth-bersih/r2.ts'

const SEKARANG = Date.parse('2026-12-11T12:00:00Z')
const isi = (key, waktu) => `<Contents><Key>${key}</Key><LastModified>${waktu}</LastModified><Size>10</Size></Contents>`
const daftar = (...c) => `<?xml version="1.0"?><ListBucketResult>${c.join('')}<IsTruncated>false</IsTruncated></ListBucketResult>`

test('hapus berkas koi-booth/ yang tidak dipakai kenangan aktif dan sudah lebih dari 3 jam', () => {
  const xml = daftar(
    isi('koi-booth/a/s1/photo.jpg', '2026-12-05T10:00:00.000Z'),  // kedaluwarsa: hapus
    isi('koi-booth/a/s2/photo.jpg', '2026-12-10T10:00:00.000Z'),  // masih dipakai kenangan aktif: simpan
    isi('koi-booth/a/s3/motion.mp4', '2026-12-11T11:00:00.000Z'), // baru 1 jam (sesi mungkin masih jalan): simpan
    isi('koi-booth/a/s4/photo.jpg', 'bukan-tanggal'))             // waktu tidak terbaca: jangan hapus
  const r = pilihHapus(xml, new Set(['a/s2/photo.jpg']), SEKARANG)
  assert.deepEqual(r.hapus, ['koi-booth/a/s1/photo.jpg'])
  assert.equal(r.lanjut, '')
})

test('foto yang dicabut tamu dihapus tanpa menunggu 3 jam, foto aktif dan berkas Kenari tetap aman', () => {
  const baru = '2026-12-11T11:55:00.000Z'
  const xml = daftar(isi('koi-booth/a/s5/photo.jpg', baru), isi('koi-booth/a/s6/photo.jpg', baru), isi('koi-booth/a/s7/photo.jpg', baru), isi('events/a/s5/photo.jpg', baru))
  assert.deepEqual(pilihHapus(xml, new Set(['a/s6/photo.jpg']), SEKARANG, new Set(['a/s5/photo.jpg', 'a/s6/photo.jpg'])).hapus, ['koi-booth/a/s5/photo.jpg'])
})

test('tidak pernah menyentuh berkas di luar koi-booth/ (berkas Kenari di bucket yang sama)', () => {
  const xml = daftar(isi('events/laras/ipadbooth-acara/2026-12-01/x.jpg', '2026-01-01T00:00:00Z'), isi('koi-booth-palsu/x.jpg', '2026-01-01T00:00:00Z'))
  assert.deepEqual(pilihHapus(xml, new Set(), SEKARANG).hapus, [])
})

test('halaman berikutnya: token lanjutan dibaca (dengan &amp; dikembalikan)', () => {
  const xml = `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>ab&amp;cd</NextContinuationToken></ListBucketResult>`
  assert.equal(pilihHapus(xml, new Set(), SEKARANG).lanjut, 'ab&cd')
})
