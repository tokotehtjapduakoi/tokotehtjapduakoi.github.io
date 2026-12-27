// Pengaturan Cek Barang untuk Toko Teh Tjap Dua Koi. URL & kunci publik dibaca dari kasir/config.js (tanpa kunci rahasia).
// cek.js dan cek.css SAMA dengan salinan di repo Atelier Dua Kenari (produk/cek-barang/); ubah keduanya bersamaan.
window.CEK = {
  mode: 'koi',
  url: (window.KASIR_CONFIG || {}).supabaseUrl,
  key: (window.KASIR_CONFIG || {}).supabaseKey,
  masuk: '../',
  // Halaman pemilik memakai login Admin Kolam Koi (pintu pemilik: satu login + satu kode 2 langkah; admin dengan modul Cek Barang juga boleh).
  kunciPemilik: 'kolamkoi-admin-auth',
  masukPemilik: '../../kolam/admin/',
  teksMasukPemilik: 'Masuk dengan kode 2 langkah, lalu buka lagi halaman ini.',
  tombolMasukPemilik: 'Buka Admin Kolam Koi',
  gambarAtur: { src: 'gambar-atur.svg?v=1', langkah: ['Isi barangnya', 'Foto lengkap', 'Hilang? Ketahuan'] },
  sw: null, // halaman ini sudah dilayani service worker Kasir (lingkup kasir/)
};
