// Edge Function "kirim-nota-email" (Kasir Tahap 34): kirim nota ke email pelanggan lewat SMTP Gmail khusus nota
// (pemilik 19 Des: "Gmail aja"). Logika di inti.ts (diuji di _uji/test_kirim_nota_email.mjs).
// Secrets (Supabase > Edge Functions > Secrets, JANGAN di repo):
//   utama: GMAIL_USER (alamat Gmail nota), GMAIL_APP_PASSWORD (sandi aplikasi 16 huruf, butuh verifikasi 2 langkah Gmail)
//   cadangan: RESEND_API_KEY (dipakai bila Gmail gagal/kuota habis; tanpa itu langsung ke WA lewat kasir),
//             EMAIL_FROM_RESEND (bawaan "Toko Teh Tjap Dua Koi <nota@dkandco.id>", domain harus terverifikasi di Resend)
//   pilihan: EMAIL_FROM (nama tampilan Gmail, bawaan "Toko Teh Tjap Dua Koi"), WA_CRON_SECRET (bawaan: rahasia Vault Tahap 33).
// Port 465 (SSL): Supabase Edge Functions memblokir keluar ke port 25 dan 587.
// Pasang (izin pemilik dulu): supabase functions deploy kirim-nota-email --no-verify-jwt (pintu dijaga x-cron-secret).
import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { handle, type Surat } from "./inti.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve((req) => {
  let smtp: SMTPClient | null = null;
  return handle(req, {
    env,
    db: () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } }),
    kirim: async (m: Surat) => {
      // satu sambungan untuk semua email dalam satu panggilan cron
      smtp ??= new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true,
        auth: { username: env("GMAIL_USER"), password: env("GMAIL_APP_PASSWORD") } } });
      await smtp.send({ from: m.dari, to: m.ke, subject: m.subjek, content: m.text, html: m.html });
    },
    fetch,
    tidur: (ms) => new Promise((r) => setTimeout(r, ms)),
    selesai: async () => { try { await smtp?.close(); } catch { /* sambungan sudah putus */ } },
    log: (s) => console.log(s),
  });
});
