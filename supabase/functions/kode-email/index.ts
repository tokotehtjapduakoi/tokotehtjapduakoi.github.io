// Edge Function "kode-email" (Kasir Tahap 36): kode masuk/daftar member Kolam Koi lewat email. Logika di inti.ts
// (diuji di _uji/test_kode_email.mjs). Secrets sama dengan kirim-nota-email: GMAIL_USER, GMAIL_APP_PASSWORD (EMAIL_FROM pilihan).
// Pasang (setelah pemilik "oke naik"): supabase functions deploy kode-email --no-verify-jwt
//   (dipanggil halaman Kolam tanpa login; pintunya dijaga batas laju kk_kode_email_catat + CORS koi.dkandco.id).
// Setelan Supabase Auth yang perlu dicek: Email OTP expiry 600 detik, panjang OTP 6.
import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { handle, type Surat } from "./inti.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const sb = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const acak = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, "0")).join("");

Deno.serve((req) => {
  let smtp: SMTPClient | null = null;
  return handle(req, {
    env,
    db: sb,
    admin: () => sb().auth.admin,
    kirim: async (m: Surat) => {
      smtp ??= new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true,
        auth: { username: env("GMAIL_USER"), password: env("GMAIL_APP_PASSWORD") } } });
      await smtp.send({ from: m.dari, to: m.ke, subject: m.subjek, content: m.text, html: m.html });
    },
    acak,
    selesai: async () => { try { await smtp?.close(); } catch { /* sambungan sudah putus */ } },
    log: (s) => console.log(s),
  });
});
