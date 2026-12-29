// Edge Function "laporan-pemilik": dipanggil pg_cron (kolam/kontrol-uang.sql). Logika di inti.ts (diuji di _uji/test_laporan_pemilik.mjs).
// Secrets sama dengan email nota: GMAIL_USER, GMAIL_APP_PASSWORD. Verify JWT menyala (jadwal mengirim apikey publik); pintu sebenarnya x-cron-secret.
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle } from "./inti.ts";
import { kirimSmtp, type Sambungan } from "../kirim-kenangan/surat.ts";
const env = (k: string) => Deno.env.get(k) ?? "";
const kunci = env("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return String(Object.values(JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}"))[0] ?? ""); } catch { return ""; } })();
Deno.serve((req) => handle(req, {
  env, db: () => createClient(env("SUPABASE_URL"), kunci, { auth: { persistSession: false } }), log: (s) => console.log(s),
  kirim: async (m) => {
    const c = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 }), tutup = () => { try { c.close(); } catch { /* sudah tutup */ } }, macet = setTimeout(tutup, 20e3);
    try { await kirimSmtp(c as Sambungan, { user: env("GMAIL_USER"), sandi: env("GMAIL_APP_PASSWORD") }, m); } finally { clearTimeout(macet); tutup(); }
  },
}));
