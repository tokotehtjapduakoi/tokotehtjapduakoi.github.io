// Pilih berkas R2 booth toko (folder koi-booth/) yang boleh dihapus dari satu halaman ListObjectsV2.
// Dihapus hanya bila tidak dipakai kenangan aktif DAN berumur > 3 jam (sesi booth terbuka paling lama 2 jam).
// Waktu yang tidak terbaca = tidak dihapus. Berkas di luar koi-booth/ (Kenari) tidak pernah dipilih.
const AWAL = 'koi-booth/';
const xmlTeks = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
export function pilihHapus(xml: string, hidup: Set<string>, sekarang: number): { hapus: string[]; lanjut: string } {
  const hapus: string[] = [];
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = xmlTeks(/<Key>([^<]*)<\/Key>/.exec(m[1])?.[1] ?? '');
    const waktu = Date.parse(/<LastModified>([^<]*)<\/LastModified>/.exec(m[1])?.[1] ?? '');
    if (!key.startsWith(AWAL) || hidup.has(key.slice(AWAL.length))) continue;
    if (sekarang - waktu > 3 * 3600e3) hapus.push(key);
  }
  return { hapus, lanjut: xmlTeks(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1] ?? '') };
}
