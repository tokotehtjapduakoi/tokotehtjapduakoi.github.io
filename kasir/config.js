/* =====================================================================
   PENGATURAN KASIR
   Sama dengan kolam/config.js: Project URL dan kunci "publishable"
   Supabase (Project Settings > API). Kunci ini memang boleh publik;
   keamanan diatur di database. JANGAN menaruh kunci "secret" di sini.
   ===================================================================== */
window.KASIR_CONFIG = {
  supabaseUrl: "https://trqjrhgtvvfviwcdhccp.supabase.co",
  supabaseKey: "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr",
  kolamUrl: "https://koi.dkandco.id/kolam/",
  googleClientId: "510893375435-e9k5qogupigk6l2k4ngb7i4hn4d1rp1k.apps.googleusercontent.com", // sama dengan kolam/config.js; kosongkan = tombol Google hilang
  waNomor: "6285609299888" // WhatsApp pemilik (laporan nota gagal)
};
