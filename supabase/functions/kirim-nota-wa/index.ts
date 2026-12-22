// Edge Function "kirim-nota-wa" (Kasir Tahap 32): kirim nota ke WA pelanggan lewat WhatsApp Cloud API resmi + webhook status.
// Logika di inti.ts (diuji di _uji/test_kirim_nota_wa.mjs). Secrets (Supabase > Edge Functions > Secrets, JANGAN di repo):
//   wajib: WHATSAPP_TOKEN (token permanen System User), WHATSAPP_PHONE_ID; WA_CRON_SECRET opsional (bawaan: rahasia Vault, Tahap 33)
//   pilihan: WHATSAPP_TEMPLATE (bawaan nota_pembelian; "hello_world" = uji), WA_VERIFY_TOKEN + WA_APP_SECRET (webhook status)
//   SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY otomatis tersedia di Supabase.
// Pasang (izin pemilik dulu): supabase functions deploy kirim-nota-wa --no-verify-jwt
//   (webhook Meta tidak membawa JWT; pintu kirim dijaga x-cron-secret, webhook dijaga tanda tangan HMAC.)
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
