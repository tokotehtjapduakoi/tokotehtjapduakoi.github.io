// Dari Supabase: Project Settings > API Keys.
// Publishable key memang untuk dipasang di website (pengganti "anon key").
// Data tetap dilindungi aturan akses (RLS) di schema.sql.
// JANGAN pernah menaruh secret key (sb_secret_...) di sini.
window.DOMPET_CONFIG = {
  SUPABASE_URL: "https://fniplnydvtkampqqegjs.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_VtHTKFt0I40rLNxiOx9kEA_siwer4Z3",
  // "Lanjutkan dengan Google": Client ID (boleh terlihat publik). Kosong = tombol tidak tampil. Client Secret TIDAK dipakai dan tidak boleh ditaruh di sini.
  GOOGLE_CLIENT_ID: "510893375435-e9k5qogupigk6l2k4ngb7i4hn4d1rp1k.apps.googleusercontent.com",
  // true = formulir kata sandi hilang. Baru dinyalakan bersama migrasi-6.sql.
  HANYA_GOOGLE: false
};
