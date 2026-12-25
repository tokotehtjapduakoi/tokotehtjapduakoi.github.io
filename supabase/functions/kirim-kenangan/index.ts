// Edge Function "kirim-kenangan": berkas foto booth terlampir + tautannya dikirim ke email tamu (pemilik 23 & 25 Des).
// Logika di inti.ts (diuji di _uji/test_kirim_kenangan.mjs). Secrets sama dengan kirim-nota-email: GMAIL_USER, GMAIL_APP_PASSWORD.
// Pasang: supabase functions deploy kirim-kenangan --no-verify-jwt (pintunya di database: booth_email_catat untuk staf pemilik sesi, booth_email_tamu untuk pemegang token foto).
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle } from "./inti.ts";
import { kirimSmtp, type Sambungan } from "./surat.ts";
import { sapu } from "./kotak.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
declare const EdgeRuntime: { waitUntil: (p: Promise<unknown>) => void };
// Salinan di folder Terkirim Gmail toko dihapus. Gagal di sini = diulang booth-bersih tiap jam.
async function bersihkan() {
  let c: Deno.TlsConn | null = null; const macet = setTimeout(() => { try { c?.close(); } catch { /* sudah tutup */ } }, 40e3);
  try { await new Promise((r) => setTimeout(r, 4000)); c = await Deno.connectTls({ hostname: "imap.gmail.com", port: 993 });
    console.log("salinan Gmail", JSON.stringify(await sapu(c as Sambungan, { user: env("GMAIL_USER"), sandi: env("GMAIL_APP_PASSWORD") }, 2))); }
  catch (e) { console.error("salinan Gmail belum terhapus, dicoba lagi tiap jam:", String((e as Error)?.message ?? e).slice(0, 120)); }
  finally { clearTimeout(macet); try { c?.close(); } catch { /* sudah tutup */ } }
}
Deno.serve((req) => {
  let c: Deno.TlsConn | null = null;
  return handle(req, {
    env,
    // memakai kunci publik + token login iPad, bukan service role: hak akses tetap diperiksa database
    db: (auth: string) => createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } }),
    kirim: async (m) => {
      const macet = setTimeout(() => { try { c?.close(); } catch { /* sudah tutup */ } }, 80e3); // sinyal ke Gmail macet: menyerah sebelum batas waktu fungsi
      try {
        c = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 });
        await kirimSmtp(c as Sambungan, { user: env("GMAIL_USER"), sandi: env("GMAIL_APP_PASSWORD") }, m);
      } finally { clearTimeout(macet); try { c?.close(); } catch { /* sudah tutup */ } }
    },
    sesudah: () => EdgeRuntime.waitUntil(bersihkan()), // di belakang: tamu tidak menunggu, dan gagal menghapus tidak menggagalkan kiriman
    belakang: (p) => EdgeRuntime.waitUntil(p), // surat dikirim sesudah HP dijawab
    log: (s) => console.log(s),
  });
});
