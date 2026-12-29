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
  // Ilustrasi penjelas; pembuatnya ada di vault pemilik, RANCANGAN/ringkas-teks/pembuat-gambar.
  gambar: {
    atur: { src: 'gambar/atur.svg', langkah: ['Isi barangnya', 'Foto lengkap', 'Hilang? Ketahuan'], kalimat: 'Satu tas berisi barang yang dicek bersama, boleh juga kotak atau rak.' },
    patokan: { src: 'gambar/patokan.svg', langkah: ['Foto lengkap', 'Pembanding foto kru'], kalimat: 'Di Ringkasan, foto kru tampil di samping foto ini.' },
    jadwal: { src: 'gambar/jadwal.svg', langkah: ['Dicek', 'Terlewat', 'Muncul di Ringkasan'], kalimat: 'Jadwal wajib yang terlewat muncul di Belum dicek.' },
    foto: 'gambar/foto.svg', kosong: 'gambar/kosong.svg', sinyal: 'gambar/sinyal.svg', beres: 'gambar/beres.svg',
  },
  sw: null, // halaman ini sudah dilayani service worker Kasir (lingkup kasir/)
};
