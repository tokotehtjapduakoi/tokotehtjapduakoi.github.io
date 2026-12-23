// Login = sesi Admin Kolam Koi di perangkat ini (kunci simpanan yang sama dengan modul Booth/Kasir). Tidak ada login kedua.
// Izin sebenarnya diputuskan database (channel__pemilik: akun Koi berperan pemilik).
import { contoh } from './klien.js';
const K = window.KOLAM_CONFIG || {};
const sb = contoh ? null : window.supabase.createClient(K.supabaseUrl, K.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kolamkoi-admin-auth' } });
export async function tokenPemilik() {
  if (contoh) return 'contoh';
  const { data } = await sb.auth.getSession().catch(() => ({ data: null })); // token yang hampir habis diperpanjang di sini
  return data?.session?.access_token || null;
}
