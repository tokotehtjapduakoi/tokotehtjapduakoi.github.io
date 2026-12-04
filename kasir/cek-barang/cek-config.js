// Pengaturan Cek Barang untuk Toko Teh Tjap Dua Koi. URL & kunci publik dibaca dari kasir/config.js (tanpa kunci rahasia).
// cek.js dan cek.css SAMA dengan salinan di repo Atelier Dua Kenari (produk/cek-barang/); ubah keduanya bersamaan.
window.CEK = {
  mode: 'koi',
  url: (window.KASIR_CONFIG || {}).supabaseUrl,
  key: (window.KASIR_CONFIG || {}).supabaseKey,
  masuk: '../',
  sw: null, // halaman ini sudah dilayani service worker Kasir (lingkup kasir/)
};
