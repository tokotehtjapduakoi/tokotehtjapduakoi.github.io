# Cek Barang Rutin · Toko Teh Tjap Dua Koi

Karyawan mengecek isi tiap tas/kotak/tempat (Ada / Rusak / Hilang), lalu memotret isinya dari kamera. Pemilik melihat foto itu di samping foto patokan. Tanpa stiker atau QR di barang.

## Panduan pemilik (5 langkah)

1. Buka **kasir/cek-barang/pemilik.html** (masuk dulu di Kasir sebagai pemilik dengan kode 2 langkah).
2. Tab **Atur tas** → tulis nama tas/kotak/tempat → **Tambah tas**.
3. Di dalam tas: isi barangnya (nama, jumlah, catatan) satu per satu. Barang yang sudah tidak dipakai: **Arsipkan** (tidak dihapus).
4. Susun isi tas lengkap dan rapi → **Ambil foto** patokan. Karyawan memakai akun Kasir masing-masing, tidak perlu kode baru.
5. Tiap hari buka tab **Ringkasan**: barang rusak/hilang paling atas, tas yang belum dicek, dan foto cek di samping foto patokan. Jadwal bisa diubah di tab **Jadwal**.

## Untuk karyawan

Buka **kasir/cek-barang/ (sudah masuk di Kasir)** → pilih jadwal → pilih tas → tekan Ada / Rusak / Hilang tiap barang → foto isi tas → **Kirim cek**. Tanpa sinyal pun aman: cek tersimpan di HP dan terkirim otomatis nanti (tidak dobel).

## Teknis

- Database: `setup.sql` (tabel `cb_*`, bucket privat `cek-barang`). Jalankan sekali di Supabase SQL Editor. Aman diulang, tidak menghapus apa pun. Matikan: `batal.sql` (data tetap ada).
- Karyawan hanya bisa **menambah** cek lewat fungsi `cb_kirim` (semua diperiksa di server: barang milik tas, jumlah, catatan + foto barang rusak, foto benar-benar terunggah). Nama dan jam diambil server.
- `cek.js` dan `cek.css` sama persis di repo Toko Teh (`kasir/cek-barang/`) dan Dua Kenari (`produk/cek-barang/`); ubah keduanya bersamaan.
- Uji tanpa database asli: `node produk/cek-barang/uji/server.mjs <kenari|koi>` (repo Dua Kenari) lalu buka alamat yang dicetak; uji SQL: `pytest _uji/test_cek_barang.py` (CI).
