// Edge Function "kirim-nota-email" (Kasir Tahap 34): kirim nota ke email pelanggan lewat Resend. Logika di inti.ts
// (diuji di _uji/test_kirim_nota_email.mjs). Secrets (Supabase > Edge Functions > Secrets, JANGAN di repo):
//   wajib: RESEND_API_KEY; pilihan: EMAIL_FROM (bawaan "Toko Teh Tjap Dua Koi <nota@dkandco.id>"),
//   WA_CRON_SECRET (bawaan: rahasia Vault Tahap 33, sama dengan kirim-nota-wa).
// Pasang (izin pemilik dulu): supabase functions deploy kirim-nota-email --no-verify-jwt (pintu dijaga x-cron-secret).
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle } from "./inti.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve((req) =>
  handle(req, {
    env,
    db: () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } }),
    fetch,
    log: (s) => console.log(s),
  })
);
