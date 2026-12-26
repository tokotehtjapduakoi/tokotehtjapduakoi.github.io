// Edge Function "kirim-ultah": dipanggil pg_cron (booth/ultah.sql). Logika di inti.ts (diuji di _uji/test_kirim_ultah.mjs).
// Secrets sama dengan kirim-kenangan: GMAIL_USER, GMAIL_APP_PASSWORD. Verify JWT menyala: jadwalnya mengirim apikey publik; pintu sebenarnya x-cron-secret.
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle } from "./inti.ts";
import { kirimSmtp, type Sambungan } from "../kirim-kenangan/surat.ts";
const env = (k: string) => Deno.env.get(k) ?? "";
const kunci = env("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return String(Object.values(JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}"))[0] ?? ""); } catch { return ""; } })();
Deno.serve((req) => {
  const sb = createClient(env("SUPABASE_URL"), kunci, { auth: { persistSession: false } });
  return handle(req, {
    env, db: () => sb, log: (s) => console.log(s),
    kirim: async (m) => { // satu sambungan per surat; salinannya disapu booth-bersih tiap jam
      const c = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 }), tutup = () => { try { c.close(); } catch { /* sudah tutup */ } }, macet = setTimeout(tutup, 20e3);
      try { await kirimSmtp(c as Sambungan, { user: env("GMAIL_USER"), sandi: env("GMAIL_APP_PASSWORD") }, m); } finally { clearTimeout(macet); tutup(); }
    },
    hapus: async (nama) => { const { error } = await sb.storage.from("booth-bukti").remove(nama); if (error) throw error; },
  });
});
