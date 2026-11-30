# iPadBooth — status & lanjut sesi

Modul di repo website yang sudah ada (JS murni + Supabase yang sama, GitHub Pages). Tidak ada backend/DB baru.

## Selesai (Phase 0–1 inti)
- `setup.sql`: booth_settings, booth_themes (4 tema Originals), booth_sessions, booth_memories, booth_devices (terpisah dari pos_devices: iPad booth tidak bisa jadi kasir). Bucket privat `booth` + publik `booth-aset` (aset resmi). Semua lewat RPC, RLS + revoke, pemilik wajib aal2, audit ke pos_audit.
- Kiosk `/booth/`: login kru sekali → iPad disetujui → sambut (ID/EN) → persetujuan → 5 gaya (single, strip 2/3/4, 2×2) → tema (pratinjau nyata) → kamera hitung mundur → tinjau (ulang per foto, 7 filter, terang/kontras/warna, tulisan, tanggal) → JPEG 300 dpi → unggah → QR. Motion Memory (MediaRecorder, fallback foto). Timeout diam, wake lock, menu kru (tahan logo 3 dtk).
- QR `/booth/m/#token`: token 128-bit (hanya hash di DB), URL bertanda tangan, kedaluwarsa/cabut, unduh, putar ulang, bagikan.
- Pemilik `/booth/pemilik/`: ringkasan analitik, tema (CRUD, jadwal, overlay PNG, pratinjau), perangkat, memori (cabut, bersihkan storage), atur (retensi, timeout, motion, cermin, perawatan, batas sesi).
- Uji: `_uji/test_booth_inti.mjs` (lolos lokal), `_uji/test_booth.py` (17 uji SQL), `_uji/e2e/booth.spec.mjs` — dua terakhir BELUM pernah jalan (butuh Postgres Linux, jalan di CI GitHub).
- Flow kiosk diverifikasi manual lokal dengan backend tiruan + kamera palsu.

## Selesai (Phase 2 sebagian)
- HP juga bisa jadi booth; kamera depan/belakang (cermin hanya kamera depan, dicatat per foto).
- Receipt Studio (gaya `receipt`): 4 jenis (Kenangan, Persahabatan, Ulang Tahun, Kencan) + pesan; selalu tercetak "BUKAN BUKTI PEMBAYARAN", bukan nomor POS.
- Kartu Koi / TCG (gaya `card`): nama, 6 elemen, rarity 8 tingkat + serial + ATK/DEF diundi SERVER (`booth_card_draw`, bobot di Pemilik → Atur). Halaman QR menampilkan verifikasi kartu asli.
- Koi Scene Memory (gaya `poster`): poster film original — judul momen, dibintangi, tagline; tanpa logo/aset film asli.
- Koi Music Memory (gaya `tiket`): tiket konser suvenir — artis, lagu favorit, kursi hiasan, "BUKAN TIKET SAH"; tanpa memutar lagu berhak cipta.
- Aksesibilitas kiosk: tombol mulai asli, hitung mundur tidak dibacakan berulang.

## Pasang (pemilik)
1. Supabase SQL Editor: jalankan `booth/setup.sql` (setelah kolam & kasir).
2. iPad: buka `https://tokotehtjapduakoi.github.io/booth/`, Add to Home Screen, aktifkan Guided Access. Pakai akun kru khusus.
3. Setujui iPad di `/booth/pemilik/` → Perangkat.

## Berikutnya
1. Cek hasil CI branch `claude/ipadbooth`, perbaiki bila gagal.
2. Uji di iPad nyata (kamera Safari, mp4 MediaRecorder, ukuran file).
3. Phase 2 sisa: katalog Scene/Music dari pemilik, Reference Upload + Customer Submission (butuh bucket & moderasi), Vinyl Player di halaman QR.
4. Uji: CI hijau penuh (pytest + e2e kasir/kolam/booth) sejak merge `claude/uji-kasir`. Catatan: server tiruan
   kini menyajikan config uji sendiri — permintaan service worker tidak lewat context.route Playwright, dulu
   halaman yang dimuat ulang di uji memakai config PRODUKSI.
4. Phase 3: integrasi member (kk_members), arsip, paspor.

## Risiko diketahui
- Repo publik (GitHub Pages gratis): kode terlihat; tidak ada secret di dalamnya.
- Akun kru tersimpan di iPad: wajib Guided Access.
- Statistik member = 0 sampai integrasi member dibuat.
