/* =====================================================================
   PENGATURAN iPADBOOTH
   Sama dengan kasir/config.js: Project URL dan kunci "publishable" Supabase.
   Kunci ini memang boleh publik; keamanan diatur di database (booth/setup.sql).
   JANGAN menaruh kunci "secret" / "service_role" di sini.
   memoriUrl: alamat halaman QR (hasil pelanggan). Kosongkan = otomatis.
   ===================================================================== */
window.BOOTH_CONFIG = {
  supabaseUrl: "https://trqjrhgtvvfviwcdhccp.supabase.co",
  supabaseKey: "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr",
  memoriUrl: "https://koi.dkandco.id/booth/m/",
  googleClientId: "510893375435-e9k5qogupigk6l2k4ngb7i4hn4d1rp1k.apps.googleusercontent.com", // sama dengan kolam/config.js; kosongkan = tombol Google hilang
  kertasMm: 80 // lebar kertas printer struk bawaan (80 atau 58); kru bisa mengganti di layar hasil
};
