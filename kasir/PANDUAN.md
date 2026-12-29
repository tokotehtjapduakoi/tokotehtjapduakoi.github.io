# Kasir Koi: cara memasang dan memakai

- Halaman kasir & pemilik: **https://koi.dkandco.id/kasir/**
- Admin Kolam Koi (staf, nota ESB): **https://koi.dkandco.id/kolam/admin/**
- Salin SQL dari HP: **https://koi.dkandco.id/kolam/admin/sql.html**

Kasir Koi memakai database Supabase yang sama dengan Kolam Koi. Langkah 0 sampai 6 cukup sekali. Semua bisa dikerjakan dari HP.

## 0. Kapan memasang
Pindah dari ESB pelan-pelan, tanpa tanggal pasti. Jadi:
- **Pasang kapan saja.** Database baru (langkah 1) dan website baru tidak mengganggu cara kerja sekarang. Website baru tampil setelah perubahan digabung ke branch `main` di GitHub (minta Claude kalau perlu).
- **Selama masa transisi**, kasir tetap mendaftarkan nota ESB di **Admin Kolam Koi → Nota** seperti biasa. Sakelar **Nota manual oleh kasir** menyala dari awal, jadi kasir tidak perlu apa-apa yang baru.
- **Satu pembelian, satu jalan:** kalau penjualan diketik di Kasir Koi, berikan kode klaim dari Kasir Koi dan **jangan** daftarkan nota ESB-nya. Kalau penjualan hanya di ESB, daftarkan nota ESB seperti biasa.
- **Saat ESB berhenti dipakai**, pemilik membuka **Admin Kolam Koi → Nota** dan mematikan **dua** sakelar: **Nota manual oleh kasir** dan **Klaim nomor nota lama (ESB)**. Sesudah itu pelanggan hanya bisa klaim dengan kode dari Kasir Koi.

## 1. Pasang database
1. Di HP, buka **/kolam/admin/sql.html**. Ketuk **1. Kolam Koi** → tombol hijau **Salin semua SQL Kolam Koi**.
2. Buka Supabase → project Kolam Koi → **SQL Editor** → **New query**. Tekan lama di area kosong → **Paste** → **Run**. Harus muncul "Success".
3. Kembali ke halaman salin SQL, ketuk **2. Kasir Koi** → **Salin semua SQL Kasir Koi**. Di Supabase: **New query** → **Paste** → **Run**. Harus muncul "Success".

Urutannya harus: Kolam Koi dulu, baru Kasir Koi. Keduanya aman dijalankan ulang. Kalau suatu hari Kolam Koi dijalankan ulang, jalankan Kasir Koi lagi sesudahnya.

## 2. Pasang verifikasi 2 langkah (pemilik)
Menu pemilik (Staf, Nota, reset PIN, Laporan, Setujui, Atur) wajib memakai verifikasi 2 langkah. Pasang dulu sebelum mengatur staf.
1. Supabase → **Authentication** → **Sign In / Providers** (atau **Multi-Factor**). Nyalakan **TOTP**. Simpan.
2. Di HP pemilik, pasang **Google Authenticator** dari Play Store / App Store.
3. Buka **/kolam/admin/** → masuk dengan email dan sandi pemilik. Muncul kotak **Verifikasi 2 langkah** → ketuk **Pasang verifikasi 2 langkah**.
4. Di Google Authenticator ketuk **+** → **Pindai kode QR**, arahkan ke gambar di layar. (Kalau di HP yang sama: salin kode rahasia di bawah gambar, lalu pilih **Masukkan kunci penyiapan** di Google Authenticator.)
5. Ketik 6 angka dari Google Authenticator → **Verifikasi**.

Cukup sekali. Setiap kali masuk lagi, halaman meminta 6 angka yang baru dari Google Authenticator. **/kasir/** memakai verifikasi yang sama.

## 3. Daftarkan staf dan nomor HP
**Cara mudah (Tahap 14, sejak 1 Des 2026):**
1. Pemilik: **/kasir/** → **Atur** → **Staf** → **Buat kode undangan** → kirim kodenya lewat WhatsApp. Satu kode untuk satu orang, berlaku 24 jam.
2. Karyawan: buka **/kasir/** → **Karyawan baru** → isi nama, nomor HP, email, kata sandi sendiri (minimal 10 huruf), dan kode. Dia langsung jadi **Kasir**.
3. Pemilik menyetujui HP-nya di tab **Setujui**.
4. Kalau karyawan keluar: **Atur** → **Staf** → **Keluarkan**. Aksesnya langsung mati, shiftnya ditutup paksa, HP yang dia daftarkan diblokir.

Layar **Atur → Staf** juga menampilkan kartu **Keamanan**: daftar hal yang masih perlu dibereskan (misalnya shift atas nama pemilik, jam buka belum diisi).

**Cara lama (tetap bisa, dan dipakai untuk menambah pemilik):**
1. Setiap kasir mendaftar dulu di **/kolam/admin/** → **Daftar akun staf** dengan email dan kata sandi sendiri (sandi minimal 10 karakter).
2. Pemilik membuka **/kolam/admin/** → **Staf** (setelah verifikasi 2 langkah), isi email, nama, nomor HP (contoh 0812 3456 7890), dan peran **Kasir**. Ketuk **Simpan**.
3. **Isi juga untuk dirimu sendiri:** email pemilik, nama, nomor HP-mu, peran **Pemilik**. Nomor HP staf dipakai supaya staf tidak bisa mengklaim kartu dari nota buatannya sendiri.

## 4. Pemilik: masuk dan setujui HP sendiri
1. Buka **/kasir/** → masuk dengan email dan sandi pemilik.
2. Buka tab **Laporan**, **Setujui**, atau **Atur** → ketik 6 angka dari Google Authenticator.
3. Tab **Setujui** → di bawah **Perangkat menunggu**, ketuk **Setujui** untuk HP sendiri.

## 5. Isi menu, harga, metode bayar, diskon
Buka tab **Atur**:
1. **Menu**: tambah menu dan ukurannya, isi harga (angka saja), ketuk simpan.
2. **Metode bayar**: cek daftar yang ada (tunai, QRIS, dan sebagainya). Nanti kalau sudah daftar, tambahkan **QRIS GoPay** dan **QRIS ShopeePay** di sini.
3. **Diskon**: tambah diskon (persen atau rupiah) kalau perlu.
4. **Pilihan pesanan** (di bawah daftar menu): Less sugar, Tanpa gula, Less ice, Tanpa es, Extra shot (+Rp3.000) sudah disiapkan. Menu yang namanya berisi "Tarik" otomatis **Pakai pilihan**. Ketuk **Jangan pakai** di menu lain yang tidak perlu (bagel, wrap). Harga tambahan bisa diubah, pilihan bisa dinonaktifkan, atau tambah pilihan baru (mis. grup Topping). Supaya extra shot ikut memotong stok, minta Claude lewat chat: "extra shot pakai konsentrat teh 30 ml".

Setiap perubahan harga, menu, metode bayar, diskon, dan perangkat tercatat otomatis.

## 6. Kasir: login dan pasang di HP
1. Kasir membuka **/kasir/** di HP masing-masing, masuk dengan email dan sandi, boleh isi nama HP (contoh "HP kasir depan").
2. Layar menampilkan **Menunggu persetujuan pemilik**. Pemilik membuka tab **Setujui** dan ketuk **Setujui** untuk HP itu. Kasir ketuk **Cek lagi**.
3. Pasang ke layar utama supaya seperti aplikasi:
   - **Android (Chrome):** ketuk **⋮** → **Tambahkan ke layar utama**.
   - **iPhone (Safari):** ketuk **Bagikan** → **Tambah ke Layar Utama**.

Kasir otomatis keluar kalau 30 menit tidak dipakai. Keluar ditolak selama masih ada nota yang belum terkirim.

## 7. Alur harian
1. **Buka toko:** kasir masuk, ketik modal awal (uang di laci), ketuk **Buka toko**.
2. **Jual:** tab **Jual** → ketuk menu → pilih metode bayar (dan diskon bila ada) → ambil foto bukti (wajib) → **Lunas**. Yang difoto: **Tunai** = uang dari pelanggan + pesanan di meja; **QRIS** = layar pembayaran berhasil; **Transfer** = bukti transfer (petunjuknya tampil di layar Bayar). Layar menampilkan **QR**; kode klaim `XXXXX-XXXXX` tampil kecil di bawahnya.
3. **Pelanggan klaim kartu (SOP tiap nota, 10 Des):** kasir menghadapkan layar QR ke pembeli dan mengucapkan satu kalimat: *"Kak, scan QR-nya ya. Poinnya bisa ditukar minuman gratis."* Ini sopan santun dasar seperti terima kasih, bukan target jualan dan tanpa bonus. Pemilik melihat **QR diklaim per kasir** (persen, per hari dan rentang) di Laporan. Kartu SOP bergambar Koh Koi ada di `sop.html`. Kasir menunjukkan QR di layar. Pelanggan scan dengan kamera HP-nya: WhatsApp terbuka ke nomor WhatsApp toko dengan teks nota yang sudah terisi, pelanggan tinggal ketuk **Kirim**, lalu ketuk tautan **Tarik kartu koi** di teks itu untuk membuka Kolam Koi. Kode berlaku 24 jam kalau tidak terikat nomor HP, 7 hari kalau terikat nomor HP.
4. **Salah input:** kasir mengajukan batal di tab **Nota**. Pemilik memutuskan di tab **Setujui** (**Pengajuan batal**).
5. **Ganti kasir:** tab **Kas** → ketuk **Serah terima ke kasir berikutnya** → hitung uang, foto laci → **Serahkan laci**. Kasir berikutnya masuk di HP-nya, menghitung uang, lalu ketuk **Terima laci**.
6. **Tutup toko:** kasir terakhir → tab **Kas** → **Tutup toko** → **hitung stok dulu** (lihat bagian Stok di bawah) → hitung uang, foto laci → **Tutup toko sekarang**.
7. **Pemilik:** tab **Laporan** menampilkan omzet, rata-rata nota, menu terlaris, selisih kas tiap shift, dan hal yang perlu diperiksa.

**Kalau pemilik ikut jualan:** pemilik memakai tab **Jual** seperti kasir. Tab **Kas** dan **Nota** untuk pemilik ada di **Atur** → tombol **Kas shift saya** dan **Nota shift ini** (muncul setelah toko dibuka).

**Ambil / tambah uang laci (pemilik):** misalnya setor ke bank, ambil untuk keperluan pribadi, atau menambah uang kecil untuk kembalian.
1. Buka **Atur → Laci kas**. Terlihat uang yang **seharusnya** ada di laci sekarang.
2. Ketuk **Ambil kas** atau **Tambah kas**, ketik jumlahnya, pilih alasan (**Setor ke bank**, **Ambil pribadi**, **Tambah uang kecil**) atau tulis sendiri.
3. **Ambil kas wajib foto** uang yang diambil (tambah kas boleh tanpa foto).
4. Ketuk **Catat**, lalu ketuk sekali lagi untuk yakin. Layar menampilkan uang yang seharusnya ada di laci sesudahnya. Ambil kas tidak bisa lebih besar dari uang yang seharusnya ada.
- Bisa dicatat saat toko buka (shift kasir siapa pun) atau **setelah tutup toko** sebelum toko dibuka lagi. Kalau dicatat setelah tutup, modal awal besok = hitungan tutup toko − ambil + tambah, jadi tidak muncul peringatan modal awal yang salah.
- Tidak bisa dicatat saat laci sedang diserahterimakan antar kasir (tunggu sampai diterima).
- **Uang yang ditinggal di laci:** isi jumlahnya di **Atur → Laci kas**. Sesudah tutup toko, layar kru menulis berapa yang ditinggal dan berapa yang diserahkan ke kamu. Buka tab **Setujui**, cocokkan uangnya, ketuk **Sudah kuterima** dua kali. Itu langsung tercatat sebagai ambil kas, tanpa foto lagi. Yang diterima kurang: ketik jumlah aslinya, bedanya hanya kamu yang lihat. Kosongkan isiannya untuk mematikan.
- Kasir tidak melihat jumlahnya; di tab **Kas** kasir hanya melihat tulisan "Pemilik mencatat ambil/tambah kas hari ini". Hitungan laci kasir tetap tanpa contekan.
- Semua catatan muncul di **Laporan** (Harian: bagian **Ambil / tambah kas** dan baris shift; Rentang: bagian **Catatan**).

**Nota ditahan:** nota yang dibuat saat offline di HP yang kemudian dicabut muncul di **Setujui → Nota ditahan**. Periksa rinciannya dan fotonya, lalu ketuk **Lepas tahanan** dua kali. Kode klaimnya langsung bisa dipakai lagi.

**Antrean & pengamanan (Tahap 7–8):** tab **Antrean** (buka di HP karyawan mana pun): kartu #nomor + NAMA, takaran resep per gelas, **SIAP** (HP mengucapkan "Nomor 12, Budi, pesanan siap") lalu **DIAMBIL**; HP berbunyi saat pesanan baru. Isi **Nama di gelas** saat Bayar. Laporan pemilik: **Minta hitung sekarang** (3 bahan acak, kasir hitung buta + foto dalam 5 menit), **Jejak & kecepatan** (rata-rata waktu buat, item yang dihapus sebelum Lunas per kasir, jeda > 60 menit tanpa nota, nota di luar jam buka — cocokkan dengan CCTV). Jam buka diatur di Atur → Laci kas → Pengaturan toko. Kasbon sudah dihapus.

**Karyawan (Tahap 6):** kasir absen **masuk/pulang dengan selfie** (lokasi ikut bila HP mengizinkan) di layar Buka toko atau tab Kas, dan melihat jadwal 7 hari serta jam kerja bulan ini. Pemilik: **Atur → Karyawan**: pilih tanggal, isi upah per jam, atur jadwal per hari. Gaji = jam kerja × upah per jam. Tidak ada kasbon.

**SDM (Tahap 19, 10 Des):** jam dibayar = jam absen yang jatuh **di dalam jadwal** × upah per jam. Jam di luar jadwal (datang lebih cepat, closing molor) muncul di tab **Setujui** sebagai lembur: tanpa persetujuan tidak dibayar; disetujui = sampai 8 jam/hari upah biasa, di atasnya Rp5.000/jam. **Atur → Karyawan**: pola jadwal mingguan per kru (4 minggu terisi otomatis, ubahan per hari tetap), kalender 7 hari semua kru (merah = kurang orang atau jam buka tanpa kru), tandai hari khusus, bonus omzet harian (≥ Rp1,6 jt 2%, ≥ Rp2 jt 5%, dibagi menurut jam kerja, gugur bila kas kurang atau selisih stok merah; skema "tanpa lompatan" bisa dipilih), ringkasan kru (terlambat, QR diklaim, kas kurang, waste), dan **Setelan SDM** untuk semua angka itu. Kru mengajukan libur di tab Kas → **Ajukan libur / sakit**: hari biasa H-3, Sabtu/Minggu & hari khusus H-7, maksimal 1 kru libur per hari; terlambat/bentrok tetap terkirim dengan tanda; sakit/darurat boleh mendadak dengan foto atau keterangan. Batalkan: `kasir/batal-tahap19.sql`.

**Biaya promo (Tahap 20, 10 Des):** semua yang gratis dihitung sebagai biaya promo dengan HPP-nya: voucher TK- yang ditukar di Kasir (tukar poin/gacha, kartu cap, ajak teman, bonus posting, ulang tahun), waste alasan tester, dan tiket booth gratis (× biaya per struk yang diisi pemilik). Laporan harian & rentang punya kartu **Biaya promo** (per sumber, % omzet, anggaran bawaan 4% omzet, bisa diubah). Beranda Admin menampilkan biaya promo bulan ini; kuning/merah bila mendekati/lewat anggaran. Peluang dan jumlah hadiah tidak diubah. Batalkan: `kasir/batal-tahap20.sql`.

**Lubang promo ditutup (Tahap 21, 10 Des):** menu tersembunyi **Es teh (hadiah)** untuk voucher es teh (ajak teman, bonus posting, Mahjong): taruh di baris pertama lalu isi kode voucher; tanpa voucher ditolak; tidak tampil di menu online; resepnya perkiraan (ubah di Stok → Resep). Tester maksimal 5 per shift; tester berikutnya menunggu persetujuan pemilik di tab Setujui (ditolak = jadi selisih). Bonus posting maksimal 30 hadiah per bulan; di atasnya posting tetap dicatat tanpa hadiah dan pelanggan diberi tahu. Biaya per struk booth bawaan Rp250 (perkiraan). Batas tester & struk diubah di kartu Biaya promo; kuota posting di `kk_program.posting_kuota_bulan`. Batalkan: `kasir/batal-tahap21.sql`.

**Pesanan online (/menu/, Des 2026) — wajib bayar QRIS dulu:** pelanggan memesan atas **NAMA**, langsung melihat QRIS toko + **total pas** + **kode 4 huruf**, membayar, lalu mengetuk **Saya sudah bayar — kirim bukti**: pesanan ditandai bayar dan WhatsApp toko (0856-0929-9888) terbuka dengan pesan berisi kode, nama, dan total; pelanggan melampirkan screenshot bukti bayar lalu Kirim. Tanpa gambar `menu/qris.png` (atau `.jpg`) pemesanan online mati otomatis ("Pesan online belum tersedia").
- Di tab **Jual**, kartu **Pesanan online** (dicek ±8 detik): yang sudah ditandai bayar ada di atas dengan tanda **QRIS — cocokkan dengan bunyi speaker / akun merchant**; HP berbunyi & bergetar hanya untuk ini (suara: **Lainnya → Bunyi**; tombol **Aktifkan notifikasi** muncul bila belum dinyalakan). Yang belum bayar tampil samar ("menunggu bayar") dan hilang sendiri setelah 15 menit.
- **Sebelum Terima: patokan kasir adalah uang masuk di Shopee Partner (akun karyawan) atau bunyi speaker QRIS** — cocokkan nominal & jamnya. Foto bukti di WA dan layar HP pelanggan **bukan** patokan (bisa palsu/lama); foto WA hanya arsip untuk pemilik. Lalu **Terima** → keranjang terisi, metode **QRIS terkunci** → foto bukti (wajib) → **Lunas**.
- Uang tidak masuk: **Tolak → Pembayaran tidak ditemukan**. Menu ternyata habis padahal sudah dibayar: **Tolak → Menu habis — uang dikembalikan**, lalu **kembalikan uangnya atau tawarkan menu pengganti**. Alasan lain: Iseng/salah, Habis, Lainnya. Pelanggan melihat "ditolak" + alasannya.
- **Diterima tapi belum lunas:** kalau setelah Terima notanya belum tersimpan (sinyal putus, aplikasi tertutup, keranjang tertimpa), pesanan muncul di bagian ini selama 2 jam. Ketuk **Muat lagi** → keranjang terisi lagi (QRIS terkunci) → **Lunas**. Simpan pesanan / Pisah bill tetap membawa tanda "online" dan kunci QRIS.
- Pelanggan bisa menekan tombol bayar sampai 20 menit (kelonggaran 5 menit untuk yang membayar di detik terakhir); di layar pelanggan ada hitung mundur 15 menit, dan QR disembunyikan di menit terakhir. Kalau pesanan sudah kedaluwarsa/ditolak "pembayaran tidak ditemukan", pelanggan diarahkan ke tombol **Hubungi toko lewat WA** — cek mutasinya, lalu layani manual di kasir.
- **Catatan pemilik (batas spam):** tiap HP maks 3 pesanan aktif; tiap jaringan (IP dari Cloudflare) maks 5 belum dibayar & 6 batal/ditolak per jam; **batas global 60 pesanan / 10 menit adalah pengaman terakhir** — kalau tercapai (mis. diserang), pemesanan online berhenti untuk semua orang sampai reda; pelanggan tetap bisa pesan langsung di kasir.
- **Setelah pembaruan aplikasi, muat ulang kasir** (tutup lalu buka lagi). Kasir versi lama menampilkan kartu "Muat ulang aplikasi kasir".

**Tahap 5 (30 Nov):** simpan pesanan (bayar nanti) & pisah bill (tombol ⇥ di keranjang) · menu digital untuk QR meja: Atur → Menu → QR menu · perkiraan omzet besok & daftar belanja di laporan harian · diskon happy hour (isi jam dari/sampai saat membuat diskon).

**Tahap 2 (30 Nov):** Tutup shift otomatis jam 03.00 (ubah/matikan di Atur → Laci kas) · tanda "stok habis?" di menu bila bahan tercatat kurang (tetap bisa dijual) · catatan per item (tombol ✎ di keranjang, mis. nama di cup) · Laporan: HPP, saran harga & untung per menu 30 hari, jam ramai, tombol **Kirim ringkasan ke WhatsApp** (termasuk stok menipis) · Atur → Backup → **Hapus foto lama** (> 3 bulan, permanen, unduh backup dulu).

**Backup data (minimal seminggu sekali):** buka **Atur → Backup → Unduh backup sekarang**. File `backup-koi-TANGGAL.json` berisi semua data kasir & Kolam Koi (tanpa foto). Simpan di Google Drive. Laporan harian mengingatkan bila lebih dari 7 hari belum backup.
- Backup otomatis mingguan (opsional): di GitHub repo toko → Settings → Secrets and variables → Actions, tambah `SUPABASE_SECRET` (kunci secret Supabase kolam-koi) dan `BACKUP_SANDI` (sandi buatan sendiri, catat di tempat aman). Tiap Senin 00.00 WITA backup terenkripsi tersimpan 90 hari di tab Actions → Backup. Tanpa dua secret itu tidak terjadi apa-apa.

**Unduh daftar nota (Excel):** di **Laporan → Rentang**, pilih tanggal, lalu ketuk **Unduh daftar nota (Excel)**. File `.csv` bisa dibuka di Excel atau Google Sheets (satu baris per nota: waktu, kasir, metode, item, total).

**Bayar campur:** di layar Bayar, pilih QRIS atau transfer, lalu isi **Sebagian tunai** dengan uang tunai yang diterima (pas, tanpa kembalian). Sisanya dibayar lewat QRIS/transfer. Bagian tunai masuk hitungan laci dan baris Tunai di laporan.

**Pengeluaran kecil kasir (es batu, gas, plastik):** kasir buka tab **Kas → Pengeluaran kecil**, isi jumlah (maks Rp200.000), untuk apa, dan foto nota/barangnya. Uangnya langsung dianggap keluar dari laci. Pemilik memutuskan di tab **Setujui → Pengeluaran kasir**: **Setujui** = sah; **Tolak** = tidak diakui, jadi muncul sebagai selisih kas shift kasir itu.

**Mode uji (latihan kasir):** buka **Atur → Perangkat**, ketuk **Mode uji** di HP yang mau dipakai latihan. Selama 2 jam HP itu menampilkan tulisan kuning **MODE UJI**. Semua nota bernomor **U...** dan tidak masuk omzet, kas laci, stok, atau kartu koi. Ketuk **Matikan** kalau sudah selesai. Laporan harian menyebut berapa nota UJI dibuat hari itu. Untuk membersihkan nota UJI: di **Atur → Perangkat** ketuk **Hapus nota uji**, lalu ketuk **Ya, hapus** sekali lagi. Hanya nota U... yang terhapus; nota asli tidak tersentuh. **Buka toko** dan absen di HP yang sedang mode uji otomatis dicatat sebagai **latihan**: modal awal shift asli berikutnya tidak dibandingkan dengan tutup toko latihan, dan absen latihan tidak masuk jam kerja/gaji. Shift latihan tetap tersimpan (tidak dihapus).

**Tutup paksa shift (kasir lupa tutup shift / lupa keluar):** buka **Atur → Laci kas**. Selama shift berjalan ada tombol **Tutup paksa shift ...**. Tulis alasan, lalu ketuk **Tutup paksa sekarang** dua kali. Bisa dari mana saja, tidak harus di toko.
- Shift langsung ditutup. HP kasir itu keluar sendiri dalam ±1 menit (saat online). Nota offline yang belum terkirim dikirim dulu, baru HP keluar.
- Uang laci belum dihitung. Kasir berikutnya (boleh kasir yang sama) harus **menghitung laci** dulu sebelum bisa jual. Selisihnya dicatat untuk shift yang ditutup paksa.
- Hitung stok tutup toko dilewati; selisih stok tertangkap di hitung stok berikutnya.
- Di **Laporan**, shift itu bertanda **DITUTUP PAKSA** beserta alasan, siapa, dan jamnya.

**Booth (cek bayar QRIS iPadBooth):** dulu di halaman terpisah `/booth/kasir/`, sekarang ada di Kasir Koi. Tautan lama otomatis membuka Kasir Koi → Booth.
- Ketuk tab **Booth** di bawah layar. Angka merah di tombol itu = jumlah bukti bayar yang menunggu dicek. Bisa dibuka kasir maupun pemilik, juga sebelum buka toko.
- Kasir mengecek sendiri tiap 15 detik selama aplikasi terbuka. Bukti baru berbunyi/bergetar sekali (dan notifikasi HP bila diizinkan), sama seperti pesanan online.
- Tiap bukti menampilkan nominal, nama member + 4 angka terakhir HP, dan foto bukti (ketuk foto untuk memperbesar). Bayar QRIS dari iPad tidak punya foto: yang tampil **kode di iPad**, cocokkan dengan pelanggan.
- **Cocokkan dulu dengan uang masuk** di aplikasi bank/merchant QRIS toko (nominal dan jam). Foto bisa diedit orang, jadi jangan terima hanya dari foto.
- Uang sudah masuk: ketuk **Uang masuk, terima** lalu **OK**. Tiket langsung aktif (iPad lanjut sendiri / kode muncul di HP member).
- Uang tidak ada atau kurang: ketuk **Tolak**, tulis alasannya (wajib, minimal 3 huruf, mis. "nominal kurang"), lalu **Tolak bukti**. Member melihat alasannya.
- Bagian **24 jam terakhir** menunjukkan siapa menerima/menolak dan jam berapa.
- Staf tidak bisa memeriksa bukti miliknya sendiri, dan QRIS dari iPad harus diterima akun kasir (bukan akun yang login di iPad). Ini dijaga server.

**Tombol Lainnya** (kanan atas): huruf besar, tanpa animasi, bunyi, tema, dan **Keluar**.

**Gerak & getar:** tombol mengecil sebentar saat diketuk, tombol yang menunggu server menampilkan putaran kecil dan tidak bisa diketuk dua kali. HP bergetar singkat saat menu masuk keranjang, Bayar, Lunas, dan Terima. Pesan hijau = berhasil, merah = gagal (HP bergetar dan kotaknya bergoyang), gelap = info. Lunas menampilkan tanda centang. HP lambat: nyalakan **Lainnya → Tanpa animasi** di kepala kasir untuk mematikan semua animasi (getar dan warna tetap). HP yang diatur "kurangi gerakan/animasi" juga otomatis tanpa animasi.

**Kalau sinyal lemah, HP diputar, atau aplikasi tertutup:**
- Permintaan ke server yang terlalu lama (lebih dari ±25 detik) dihentikan dengan pesan **"Sinyal lemah atau internet putus. Coba lagi."** Bilah di atas menunjukkan **Online/Offline**. Jualan tetap jalan offline seperti biasa.
- **Keranjang dan isian tidak hilang:** keranjang (juga layar Bayar), hitung laci, pengeluaran, hitung stok, belanja, resep, catatan, dan alasan tersimpan di HP saat diketik. Kalau aplikasi tertutup atau di-refresh, isian kembali sendiri ("Keranjang terakhir dipulihkan."). Foto bukti perlu diambil lagi. Isian dibuang setelah berhasil disimpan, setelah **Batal/Tidak jadi**, setelah keluar akun, atau setelah 12 jam.
- **Tombol Kembali** di HP mundur satu langkah di dalam kasir (Bayar → Keranjang, detail nota → daftar, tab lain → Jual). Kalau keranjang masih terisi, tekan Kembali **dua kali** untuk benar-benar keluar; keranjangnya tetap tersimpan.
- Tombol Lunas, Terima, dan Simpan terkunci selama proses berjalan, jadi ketuk dua kali tidak membuat dua nota.

## 8. Stok bahan
Stok berkurang sendiri setiap menu terjual, sesuai **resep** menu itu. Kalau ada minuman yang dibuat tanpa nota, bahannya tetap terpakai, jadi akan kelihatan sebagai **selisih** saat stok dihitung.

**Siapa mencatat apa**
- **Belanja (stok masuk) hanya pemilik atau Claude.** Kasir tidak bisa menambah stok, supaya selisih tidak bisa ditutupi.
- **Kasir wajib hitung stok setiap tutup toko.** Ini SOP harian.
- Serah terima ke kasir berikutnya **tidak** perlu hitung stok.

**SOP hitung stok saat tutup toko (kasir)**
1. Tab **Kas** → **Tutup toko**. Muncul layar **Hitung stok** berisi daftar bahan dan satuannya (gram, ml, pcs, porsi).
2. Hitung sisa setiap bahan di rak, ketik angkanya. Boleh pakai koma, misalnya `1,5`. Bahan yang habis diisi `0`.
3. Ketuk **Ambil foto rak** (wajib), foto rak bahan yang baru dihitung.
4. Ketuk **Kirim hitung stok**. Sesudah itu baru muncul hitung uang laci seperti biasa.
- Kasir **tidak** melihat angka stok yang seharusnya, dan tidak diberi tahu selisihnya. Hitung apa adanya.
- Kalau sesudah hitung stok masih ada penjualan, hitung stok lagi sebelum tutup toko.
- Hitung stok baru wajib setelah pemilik mengatur resep. Selama belum ada resep, tutup toko seperti biasa.

**Pemilik: tab Stok** (perlu verifikasi 2 langkah)
- **Sisa stok:** sisa setiap bahan. Bahan di bawah batas menipis ditandai merah. Ketuk bahan untuk mengatur batas menipis, harga per satuan, dan kemasan belanja (mis. kaleng = 490 g).
- **Belanja masuk:** pilih bahan, ketik jumlah dalam kemasan (mis. 2 kaleng) atau satuan dasar; layar menunjukkan jumlah dalam gram/ml. Harga dan catatan boleh diisi. Foto nota belanja boleh; satu foto nota dipakai untuk semua barang dari nota yang sama.
- **Produksi:** untuk bahan olahan. Contoh **Konsentrat teh**: teh daun + air → konsentrat. **Gula cair**: gula pasir yang dipakai → ml gula cair yang jadi. Stok bahan mentah berkurang, stok olahan bertambah. Harga per ml bahan olahan dihitung otomatis dari harga bahan mentahnya, jadi **isi dulu harga Teh daun** (Sisa stok → ketuk Teh daun → Harga per g); kalau tidak, nilai rupiah selisih konsentrat tetap Rp0. Harga bahan lain yang masih Rp0 juga perlu diisi.
- **Resep:** pilih menu dan ukuran → ubah jumlah bahan, tambah/hapus bahan → **Simpan resep**. Untuk teh tarik ketuk **Isi resep versi C 14 oz** atau **22 oz** (pilih rasa Milo/Matcha/Houjicha bila perlu). Paket diisi gabungan bahan isinya. Bagel dan wrap diisi sendiri.
- **Resep versi C:** takarannya disimpan di database (tabel `pos_resep_dasar`), tidak ditulis di sini karena berkas ini publik. Ukuran besar = bahan cair dan bubuk × 1,6.
- **Selisih:** pilih tanggal. **Kekurangan** = jumlah rupiah bahan yang kurang (kelebihan bahan lain tidak menutupinya). Tabel per bahan: stok seharusnya, hitungan terakhir, selisih (≈ berapa cup 14 oz) dan nilainya dalam rupiah. Minus = bahan hilang atau terpakai tanpa nota.
- **Waste tercatat & selisih tak terjelaskan (Tahap 18):** kasir menekan **Catat waste** di tab Kas untuk minuman/bahan yang dibuang (tumpah, basi/kedaluwarsa, tester, gelas gagal, lainnya) dengan foto wajib. Stok seharusnya ikut berkurang, jadi waste tercatat tidak jadi selisih. Selisih tak terjelaskan = bahan hilang tanpa catatan, dalam persen dari pemakaian: sampai 3% wajar (hijau), 3–5% perhatikan (kuning), di atas 5% periksa (merah) dan masuk daftar **Perlu diperiksa**. Layar Selisih dan Laporan menampilkan keduanya berdampingan; rincian waste per alasan, per kasir, per hari ada di bawah tabel Selisih. Batas diubah di **Batas selisih tak terjelaskan** (bawah layar Selisih). Batalkan: `kasir/batal-tahap18.sql`.
- **Hitung:** pemilik juga bisa menghitung sendiri bahan mana saja (tidak harus semua). Pemilik melihat stok seharusnya dan selisihnya.
- **Laporan** harian dan rentang menampilkan ringkasan stok: berapa kali hitung, kekurangan (rupiah), nilai selisih bersih, dan 5 selisih terbesar.
- **Batal disetujui setelah hitung stok** (mis. kasir sudah hitung saat tutup, pemilik menyetujui batal malamnya): bahan nota itu tidak dikembalikan ke stok seharusnya, karena rak sudah dihitung tanpa porsi itu. Jadi hitungan besok tidak menunjukkan kekurangan palsu.

**Lewat chat dengan Claude:** pemilik bisa menulis misalnya "belanja 2 kaleng SKM Tiga Sapi Rp27.400" atau "hitung stok: konsentrat 3 liter". Claude mencatatnya (tercatat sebagai sumber **Claude** di catatan perubahan).

## 9. Kalau ada masalah
- **Kasir lupa kata sandi:** pemilik membuka Supabase → **SQL Editor** → **New query**, tempel lalu **Run** (ganti sandi baru minimal 10 karakter dan emailnya):
  ```sql
  update auth.users set encrypted_password = extensions.crypt('SANDI_BARU', extensions.gen_salt('bf'))
  where email = 'emailkasir@gmail.com';
  ```
  Beri tahu kasir sandi barunya, lalu minta ia menggantinya sendiri bila bisa.
- **HP hilang atau diganti:** pemilik buka **Atur → Perangkat**, ketuk **Cabut** di HP itu (ketuk sekali lagi untuk yakin). HP itu langsung tidak bisa dipakai jualan. HP baru cukup masuk dan disetujui lagi.
- **Internet putus:** tetap jualan seperti biasa. Nota tersimpan di HP ("Tersimpan di HP, akan terkirim otomatis") dan terkirim sendiri begitu internet kembali. Jangan keluar akun sebelum antrean kosong.
- **Nota ditolak server:** muncul di tab **Nota** dengan alasannya. Jangan diulang sendiri. Ketuk tombol laporan untuk mengirim ke pemilik lewat WhatsApp, lalu pemilik memeriksanya.
- **"Jam HP tidak sesuai":** atur jam HP ke otomatis (Pengaturan → Tanggal & waktu → Otomatis), lalu coba lagi.
- **Harga berubah saat jualan:** menu dimuat ulang otomatis, cek total lalu simpan lagi.
- **Layar bilang "butuh verifikasi 2 langkah":** buka Google Authenticator, ketik 6 angkanya.
- **"Hitung stok dulu sebelum tutup toko":** buka lagi **Kas → Tutup toko**, isi layar **Hitung stok**, lalu tutup toko.
