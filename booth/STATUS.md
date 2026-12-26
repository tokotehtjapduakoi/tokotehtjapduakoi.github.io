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

## Selesai (Tahap 3: bayar booth) — branch `claude/booth-bayar`
- Mati secara bawaan (booth tetap gratis). Pemilik menyalakan di Pemilik Booth → Atur → "Wajib tiket", atur harga poin/QRIS.
- Kiosk: setelah persetujuan, pelanggan mengetik **kode tiket 6 huruf**; layar itu juga menampilkan QR ke `/booth/bayar/`.
  Sesi yang ditinggal/batal mengembalikan tiket (bisa dicoba lagi).
- Member (`/booth/bayar/`, login Kolam Koi, tombol di Kolam → Tukar): tukar poin (saldo + kartu duplikat, aturan sama
  dengan Kolam) → tiket langsung siap; atau QRIS toko (gambar QR asli dipotong, didesain Tjap Dua Koi) + **foto bukti wajib**.
- Kasir/admin (`/booth/kasir/`, akun staf): lihat foto bukti, cocokkan dengan uang masuk, Terima / Tolak (alasan wajib).
  Tidak bisa memeriksa bukti milik sendiri. Semua keputusan tercatat di pos_audit.
- Pemilik → Tiket: ringkasan 30 hari, buat voucher (kode tiket gratis), batalkan tiket. Foto bukti dihapus lewat
  Memori → Bersihkan setelah `proof_days` (bawaan 30).
- Kartu Koi dari booth = kenang-kenangan, tidak bernilai tukar (tercetak di kartu + halaman QR).
- QRIS atas nama merchant "TOKO TEH TJAP DUA KOI - FOOD" (NMID ID1026609311711). Ganti: timpa `booth/aset/qris.png`
  dan NMID di `booth/bayar/bayar.js`.

## Booth di menu kasir + ajakan Atelier Dua Kenari — branch `claude/booth-menu` (2026-12-02)
- Item **"iPadBooth (1 sesi)"** (kategori Booth, Rp15.000) dibuat `booth/setup.sql` dalam keadaan NONAKTIF. Pemilik menyalakan
  dan mengatur harga di Kasir → Atur → Menu. Setelah aktif, item ikut muncul di `/menu/` (pesan dari meja).
- Nota LUNAS yang memuat item ini otomatis membuat tiket booth siap pakai (1 per porsi, metode `kasir`, trigger di
  pos_nota_lines). Nota batal = tiket yang belum dipakai ikut batal. Nota uji tidak membuat tiket.
- Layar Lunas kasir menampilkan kode tiket (RPC `booth_tiket_nota`, khusus staf). Nota offline: kode muncul setelah terkirim.
- Kiosk perlu "Wajib tiket" dinyalakan supaya kode diminta. Tanpa itu booth tetap gratis.
- Halaman QR `/booth/m/` dan layar hasil kiosk menampilkan ajakan "Mau booth seperti ini di acaramu?" ke
  kenari.dkandco.id (?dari=booth-koi).
- Standing A5 dekat kasir: `booth/standing.html` (QR ke /menu/?dari=standing, harga booth dibaca dari menu publik, 4 langkah, ajakan Dua Kenari). Desainnya lantai tegel kopitiam; pembuat QR bersama di `booth/qr-benda.js`. QR meja (meja mahjong, 10,4 cm, isi 2 per A4, ?dari=meja) ada di `booth/qr-meja.html`; selama belum dipasang di meja, pesan lewat standing ini atau link /menu/ di bio IG.
- Uji: `test_booth.py::test_tiket_dari_nota_kasir` (CI); dicoba juga di PGlite lokal (12 cek lulus).

## Cetak struk ke printer thermal Bluetooth 80 mm (2026-12-02, branch `claude/booth-menu`)
- `booth/cetak.js`: gaya Struk → tombol "Cetak struk" di layar hasil. Gambar struk + QR kenangan diubah
  selebar kertas (pilihan 80 mm | 58 mm di layar hasil, diingat per alat; bawaan `kertasMm` di booth/config.js; 80 = 576 titik, 58 = 384), dithering, ESC/POS GS v 0 lewat Web Bluetooth (BLE). Printer pemilik: iWare portable 80 mm.
- Web Bluetooth: Chrome Android/laptop, iPad lewat browser **Bluefy** (Safari iPad tidak bisa). Tanpa Bluetooth:
  tombol jadi "Simpan gambar struk" (PNG) untuk dicetak lewat aplikasi printer.
- Belum diuji dengan printer asli. Bila printer tidak muncul/tidak mencetak: printer mungkin hanya Bluetooth klasik
  (bukan BLE) atau UUID layanannya lain; tambahkan di `LAYANAN` cetak.js.

## Bayar QRIS langsung di iPad (2026-12-02)
- Layar tiket kiosk: tombol "Bayar QRIS di sini · Rp…" (bila Wajib tiket + QRIS aktif). iPad menampilkan QRIS toko + kode 6 huruf;
  tiket `qris` status menunggu (`kiosk_device`, tanpa member/foto). Satu tiket menunggu per iPad (baru = lama batal), batas 15 menit.
- Kasir: `/booth/kasir/` (tombol "Booth" di kepala Kasir) menampilkan "Kode di iPad" + nominal; cocokkan dengan uang masuk lalu
  Terima. iPad memantau tiap 3 dtk dan lanjut sendiri ke pilih gaya. Ditolak = kembali ke layar tiket dengan alasan.
- RPC: booth_kiosk_qris, booth_kiosk_qris_status, booth_kiosk_qris_cancel. Uji: test_booth.py::test_qris_di_ipad.

## Harga per produk (2026-12-02)
- Item kasir "iPadBooth" punya varian per produk (`booth_settings.kasir_variants` = {varian: [gaya]}): Struk Kenangan Rp8.000,
  Strip Foto Rp15.000 (1 foto/strip 2-4/kolase), Kartu Koi/Poster Film/Tiket Konser NONAKTIF (harga menyusul). Pemilik
  mengatur harga & menyalakan di Kasir -> Atur -> Menu. Install lama ("1 sesi"): varian lama dimatikan otomatis.
- Tiket kasir & QRIS iPad membawa `layouts`: kiosk hanya menampilkan gaya produk itu; server menolak gaya lain
  (booth_session_start). Tiket poin/voucher/lama = semua gaya. QRIS iPad: pelanggan pilih produk dulu (booth_kiosk.produk).
- Harga QRIS di Pemilik Booth -> Atur (price_rupiah) kini hanya untuk /booth/bayar/ (member), bukan iPad.

## Poin per produk + cetak foto 4R (2026-12-02)
- Poin Kolam Koi per produk: `booth_settings.variant_points` {varian: poin} (awal Struk 10, Strip 20, lainnya 25), diatur di
  Pemilik Booth -> Atur. /booth/bayar/: member pilih produk dulu; tukar poin & QRIS+bukti memakai harga produk itu dan tiketnya
  hanya untuk gaya produk itu. booth_buy_points/booth_buy_qris menerima p_variant (tanpa = harga cadangan, semua gaya).
- Cetak: Struk -> printer thermal Bluetooth (cetak.js). Gaya lain -> "Cetak foto (4R)": lembar 4x6 @300 dpi (strip = 2 strip
  berdampingan untuk digunting, kartu 63x88 mm + garis potong, tiket mendatar + garis potong, lainnya penuh) lalu lembar share
  (Print/aplikasi printer foto) -> dialog cetak -> unduh. Cukup 2 alat: printer thermal kecil + printer foto 4R (AirPrint/aplikasi).

## Ikon frame, cetak tanpa sisa, ajakan member, keamanan QRIS iPad (2026-12-02)
- Ikon bentuk frame (I.ikonLayout) di pilihan produk iPad & /booth/bayar/ + daftar gaya yang termasuk.
- Lembar 4R tanpa sisa: kartu = 2 kartu 63x88 mm berdampingan (kertas mendatar), tiket = 2 tiket bertumpuk, strip = 2 strip.
- Struk tercetak otomatis bila printer thermal sudah tersambung sejak struk sebelumnya.
- Halaman QR: ajakan daftar member Kolam Koi (../../kolam/?dari=booth) + ajakan Atelier Dua Kenari, hanya bila kenangan terbuka.
- booth_qris_decide: tiket QRIS dari iPad tidak bisa diterima akun yang membuatnya (akun kru iPad) — harus akun kasir.

## Pasang (pemilik)
1. Supabase SQL Editor: jalankan `booth/setup.sql` (setelah kolam & kasir).
2. iPad: buka `https://koi.dkandco.id/booth/`, Add to Home Screen, aktifkan Guided Access. Pakai akun kru khusus.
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

## Terima QRIS booth = foto bukti kasir + nota lunas (3 Des 2026)
- Tiket QRIS berproduk (bayar di iPad, atau member memilih produk di /booth/bayar/): kasir menekan
  "Uang masuk, foto bukti" di Kasir Koi → Booth, memfoto layar uang masuk (Shopee Partner / aplikasi bank).
  Foto masuk bucket nota `bukti`, lalu `booth_qris_terima` membuat nota LUNAS metode QRIS lewat `pos_checkout`
  (shift terbuka, HP kasir disetujui, nomor nota, laporan harian) dan menautkan tiket yang sama ke nota (tanpa tiket kedua).
- Kode klaim Kolam nota itu muncul di pesan kasir. Batal nota = tiket yang belum dipakai ikut batal.
- `booth_qris_decide` kini hanya untuk Tolak (alasan wajib, tanpa nota) dan tiket lama tanpa produk.
- Harga produk berubah setelah pelanggan bayar = server menolak terima; tolak lalu minta bayar ulang.

## Mesin bersama (9 Des 2026, keputusan pemilik "setuju 1 mesin")

Booth toko Tjap Dua Koi dan booth acara Dua Kenari sekarang memakai **satu mesin**: `inti.js` (layout, filter, teks), `kamera.js`, `komposisi.js` (merangkai bingkai).
- **Sumber utama:** repo Dua Kenari `produk/ipadbooth-acara/`. Penyedia jasa booth = Atelier Dua Kenari.
- **Salinan:** repo Koi `booth/inti.js`, `booth/kamera.js`, `booth/komposisi.js`. Ubah di sumber, lalu jalankan `node produk/ipadbooth-acara/salin-mesin.mjs "<folder website Koi>"`. Jangan ubah salinannya langsung.
- **Merek:** `BOOTH_CONFIG.merek` di config.js. `"dk"` = acara (judul dari tema acara, merek kecil dk, struk ringkas 600x1300). Kosong = tampilan toko Koi (struk 600x1800, tulisan Tjap Dua Koi).
- Isi gabungan: filter galeri + efek kaca/vinyet/grain (dari Kenari), struk 14 jenis + Struk Hidup + rapikan otomatis (dari Koi). Tiap merek hanya menampilkan pilihannya sendiri.
- **Diuji:** 19 gaya dirangkai dengan mesin lama dan mesin gabungan, hasil piksel identik (10 gaya Koi, 9 gaya acara). Halaman booth Koi dan Kenari memuat merek yang benar tanpa galat.
- Milik Koi saja: data tamu, poin & tiket Kolam, kasir, struk bermerek Koi. Alur layar (booth.js Koi vs uji/layar.js acara) tetap terpisah karena bisnisnya beda.
