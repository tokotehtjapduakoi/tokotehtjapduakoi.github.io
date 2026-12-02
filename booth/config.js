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
  memoriUrl: "https://tokotehtjapduakoi.github.io/booth/m/",
  kertasMm: 80 // lebar kertas printer struk bawaan (80 atau 58); kru bisa mengganti di layar hasil
};
