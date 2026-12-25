// Edge Function "kirim-nota-email" (Kasir Tahap 34): kirim nota ke email pelanggan. Resend dulu bila kuncinya ada
// (pemilik 25 Des: "biar nota nda masuk spam"), lalu SMTP Gmail khusus nota. Logika di inti.ts (diuji di _uji/test_kirim_nota_email.mjs).
// Secrets (Supabase > Edge Functions > Secrets, JANGAN di repo):
//   Gmail: GMAIL_USER (alamat Gmail nota), GMAIL_APP_PASSWORD (sandi aplikasi 16 huruf, butuh verifikasi 2 langkah Gmail)
//   Resend: RESEND_API_KEY (bila ada, dicoba sebelum Gmail; cabut kuncinya = kembali ke Gmail saja; balasan ke GMAIL_USER),
//             EMAIL_FROM_RESEND (bawaan "Toko Teh Tjap Dua Koi <nota@dkandco.id>", domain harus terverifikasi di Resend)
//   pilihan: EMAIL_FROM (nama tampilan Gmail, bawaan "Toko Teh Tjap Dua Koi"), WA_CRON_SECRET (bawaan: rahasia Vault Tahap 33).
// Port 465 (SSL): Supabase Edge Functions memblokir keluar ke port 25 dan 587.
// Pasang (izin pemilik dulu): supabase functions deploy kirim-nota-email --no-verify-jwt (pintu dijaga x-cron-secret).
import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { initWasm, Resvg } from "npm:@resvg/resvg-wasm@2.6.2";
import { type Baris, handle, type Surat } from "./inti.ts";
import { CID, cukupJatah, htmlKertas, huruf, svgKertas } from "./kertas.ts";
import { kirimSmtp } from "./surat.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const WASM = "https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm", SIDIK = "22bf6e9f9a100d972da0411a69c5ba504367fc1fa87b3b64e3f35e53926d2d70";
let siap: Promise<void> | null = null, terpakai = 0; // terpakai = ms menggambar di mesin ini, lintas panggilan cron
const mesin = () => siap ??= (async () => {
  const b = await (await fetch(WASM, { signal: AbortSignal.timeout(8000) })).arrayBuffer();
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (h !== SIDIK) throw new Error("mesin gambar tidak cocok");
  const t = Date.now(); await initWasm(b); terpakai += Date.now() - t;
})();
async function kertas(b: Baris) {
  if (!cukupJatah(terpakai, b.baris?.length ?? 0)) return null;
  const s = svgKertas(b); if (!s) return null;
  await mesin();
  const t = Date.now();
  try {
    const gambar = new Resvg(s.svg, { font: { fontBuffers: huruf(), loadSystemFonts: false }, fitTo: { mode: "width", value: 880 } }).render().asPng();
    return { html: htmlKertas(b), gambar, cid: CID };
  } finally { terpakai += Date.now() - t; }
}
async function kirimGambar(m: Surat) {
  const c = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 });
  const tutup = () => { try { c.close(); } catch { /* sudah putus */ } }, batas = setTimeout(tutup, 20000);
  try { await kirimSmtp(c, { user: env("GMAIL_USER"), sandi: env("GMAIL_APP_PASSWORD") }, { ...m, gambar: m.gambar!, cid: m.cid! }); }
  finally { clearTimeout(batas); tutup(); }
}
Deno.serve((req) => {
  let smtp: SMTPClient | null = null;
  return handle(req, {
    env,
    db: () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } }),
    kertas,
    kirim: async (m: Surat) => {
      if (m.gambar) return await kirimGambar(m);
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
