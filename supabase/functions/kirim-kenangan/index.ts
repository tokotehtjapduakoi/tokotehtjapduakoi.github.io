// Edge Function "kirim-kenangan": tautan foto booth dikirim ke email tamu, cadangan bila QR tidak terbaca (pemilik 23 Des).
// Logika di inti.ts (diuji di _uji/test_kirim_kenangan.mjs). Secrets sama dengan kirim-nota-email: GMAIL_USER, GMAIL_APP_PASSWORD.
// Pasang: supabase functions deploy kirim-kenangan --no-verify-jwt (pintunya di database: booth_email_catat untuk staf pemilik sesi, booth_email_tamu untuk pemegang token foto).
import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { handle, type Surat } from "./inti.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve((req) => {
  let smtp: SMTPClient | null = null;
  return handle(req, {
    env,
    // memakai kunci publik + token login iPad, bukan service role: hak akses tetap diperiksa database
    db: (auth: string) => createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } }),
    kirim: async (m: Surat) => {
      smtp = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true,
        auth: { username: env("GMAIL_USER"), password: env("GMAIL_APP_PASSWORD") } } });
      await smtp.send({ from: m.dari, to: m.ke, subject: m.subjek, content: m.text, html: m.html });
    },
    selesai: async () => { try { await smtp?.close(); } catch { /* sambungan sudah putus */ } },
    log: (s) => console.log(s),
  });
});
