/* =====================================================================
   PENGATURAN KOLAM KOI
   Isi dua baris di bawah dari Supabase: Project Settings > API
   (Project URL dan kunci "publishable" / "anon public").
   Kunci ini memang boleh terlihat publik; keamanan diatur di database.
   JANGAN pernah menaruh kunci "secret" / "service_role" di sini.
   Selama masih kosong, halaman menampilkan "Segera dibuka".
   ===================================================================== */
window.KOLAM_CONFIG = {
  supabaseUrl: "https://trqjrhgtvvfviwcdhccp.supabase.co",
  supabaseKey: "sb_publishable_u1ddXj_2pbs27cqPpJi9Zg_Q78So7lr",
  // Nomor WA toko untuk tombol "Lupa PIN" (pakai 62, tanpa 0 di depan)
  waNomor: "6285609299888",
  // Kunci PUBLIK VAPID untuk notif "pesanan siap" (Edge Function kabar-siap). Kosong = tombol notif tidak tampil.
  vapidPublicKey: "",
  // "Lanjutkan dengan Google": Client ID dari Google Cloud (boleh terlihat publik). Kosong = tombol tidak tampil.
  // Yang TIDAK boleh ditaruh di sini: Client Secret.
  googleClientId: "510893375435-e9k5qogupigk6l2k4ngb7i4hn4d1rp1k.apps.googleusercontent.com"
};
