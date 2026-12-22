// Inti Edge Function "kode-email" (Kasir Tahap 36): kode masuk/daftar Kolam Koi 6 angka ke email pelanggan, lewat Gmail
// nota yang sama. Tanpa Deno/npm supaya bisa diuji di Node (_uji/test_kode_email.mjs).
// Alur: kk_kode_email_catat (batas 3/15 menit per email, 10/15 menit per IP; keadaan akun) -> siapkan akun auth
//   (baru: dibuat; buatan alur ini (app_metadata.daftar='email') tanpa member: DIHAPUS lalu dibuat ulang, jadi sesi lama
//   mati; akun lain di project yang sama (Kenari, signUp biasa) TIDAK pernah dihapus/diubah: dikirimi saran email lain;
//   app_metadata.daftar='email' + daftar_at, hanya service role yang bisa menulisnya) -> admin.generateLink magiclink ->
//   properties.email_otp dikirim sendiri. Klien: verifyOtp({email, token, type:'email'}).
// Akun staf: tidak disentuh; dikirimi email "pakai email pribadi lain". Jawaban sama untuk akun baru/lama/staf
// (tidak membocorkan siapa yang terdaftar). Log tanpa alamat atau kode.

export type Db = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
export type Admin = {
  createUser: (a: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
  updateUserById: (id: string, a: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
  deleteUser: (id: string) => PromiseLike<{ data: any; error: any }>;
  generateLink: (a: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
};
export type Surat = { dari: string; ke: string; subjek: string; html: string; text: string };
export type Deps = { env: (k: string) => string; db: () => Db; admin: () => Admin; kirim: (m: Surat) => Promise<void>;
  acak: () => string; sekarang?: () => number; selesai?: () => Promise<void>; log?: (s: string) => void };

const ASAL = ["https://koi.dkandco.id", "https://tokotehtjapduakoi.github.io"];
const NAMA = "Toko Teh Tjap Dua Koi";
export const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;

const cors = (req: Request): Record<string, string> => {
  const o = req.headers.get("origin") ?? "";
  return ASAL.includes(o) ? { "access-control-allow-origin": o, "access-control-allow-headers": "content-type, apikey, authorization",
    "access-control-allow-methods": "POST, OPTIONS", vary: "origin" } : {};
};
const jawab = (req: Request, o: unknown, status = 200) =>
  Response.json(o, { status, headers: { ...cors(req), "cache-control": "no-store", "x-content-type-options": "nosniff" } });

// IP klien: header yang dipasang gerbang Supabase (bukan isian pengirim di body).
export const ipDari = (req: Request) =>
  (req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0] || "").trim().slice(0, 64);

export function isiKode(kode: string) {
  const k = String(kode);
  if (!/^\d{6,10}$/.test(k)) throw new Error("kode");
  const subjek = `${k} kode masuk Kolam Koi`;
  const text = `Kode masuk Kolam Koi kamu: ${k}\n\nKetik kode ini di halaman Kolam Koi. Berlaku 10 menit.\n` +
    `Tidak merasa minta kode? Abaikan email ini, akunmu tetap aman.\n\n${NAMA}`;
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F6F1E4;font-family:Arial,Helvetica,sans-serif;color:#1E2A22">
<div style="max-width:420px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 6px;font-size:15px">Kode masuk Kolam Koi kamu:</p>
<p style="margin:0 0 14px;font-size:34px;font-weight:700;letter-spacing:6px;color:#0E4D32">${k}</p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.5">Ketik kode ini di halaman Kolam Koi. Berlaku 10 menit.</p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#4A5A50">Tidak merasa minta kode? Abaikan email ini, akunmu tetap aman.<br>${NAMA}</p>
</div></body></html>`;
  return { subjek, text, html };
}

export function isiLain() {
  const subjek = "Email ini sudah dipakai akun lain";
  const text = `Email ini sudah dipakai akun lain di sistem ${NAMA}, jadi belum bisa dipakai daftar member Kolam Koi.\n` +
    `Daftar pakai email lain, atau chat toko lewat WhatsApp kalau ini emailmu.\n\n${NAMA}`;
  return { subjek, text, html: `<!doctype html><html lang="id"><body style="font-family:Arial,Helvetica,sans-serif;color:#1E2A22;padding:24px">` +
    `<p>Email ini sudah dipakai akun lain di sistem ${NAMA}, jadi belum bisa dipakai daftar member Kolam Koi.</p>` +
    `<p>Daftar pakai email lain, atau chat toko lewat WhatsApp kalau ini emailmu.</p><p style="color:#4A5A50">${NAMA}</p></body></html>` };
}

export function isiStaf() {
  const subjek = "Email ini dipakai akun staf";
  const text = `Email ini sudah dipakai untuk akun staf Kasir, jadi tidak bisa dipakai daftar member Kolam Koi.\n` +
    `Daftar member pakai email pribadi lain, ya.\n\n${NAMA}`;
  return { subjek, text, html: `<!doctype html><html lang="id"><body style="font-family:Arial,Helvetica,sans-serif;color:#1E2A22;padding:24px">` +
    `<p>Email ini sudah dipakai untuk akun staf Kasir, jadi tidak bisa dipakai daftar member Kolam Koi.</p>` +
    `<p>Daftar member pakai email pribadi lain, ya.</p><p style="color:#4A5A50">${NAMA}</p></body></html>` };
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return jawab(req, { ok: false }, 405);
  if (!d.env("GMAIL_USER") || !d.env("GMAIL_APP_PASSWORD")) { d.log?.("kode-email belum diatur: GMAIL_USER + GMAIL_APP_PASSWORD"); return jawab(req, { ok: false, galat: "belum_diatur" }, 503); }
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return jawab(req, { ok: false, galat: "email" }, 400);

  const db = d.db();
  const { data: c, error } = await db.rpc("kk_kode_email_catat", { p_email: email, p_ip: ipDari(req) });
  if (error || !c) { d.log?.("kode-email: catat gagal"); return jawab(req, { ok: false, galat: "server" }, 500); }
  if (!c.boleh) return jawab(req, { ok: false, galat: "batas" }, 429);

  const dari = `${(d.env("EMAIL_FROM") || NAMA).replace(/[<>"\r\n]/g, "")} <${d.env("GMAIL_USER")}>`;
  try {
    if (c.staf) {
      await d.kirim({ dari, ke: email, ...isiStaf() });
      return jawab(req, { ok: true });
    }
    if (c.uid && !c.member && !c.dari_kode) {
      // bukan buatan alur ini (mis. akun Kenari): jangan pernah dihapus/diubah dari permintaan tanpa login
      await d.kirim({ dari, ke: email, ...isiLain() });
      return jawab(req, { ok: true });
    }
    const admin = d.admin();
    const app = { provider: "email", providers: ["email"], daftar: "email", daftar_at: Math.floor((d.sekarang?.() ?? Date.now()) / 1000) };
    if (c.uid && !c.member) {
      // akun buatan alur ini tanpa member (kode diminta tapi daftar belum selesai): hapus, sesi lama ikut mati.
      const r = await admin.deleteUser(c.uid);
      if (r.error) { d.log?.("kode-email: akun lama gagal dibersihkan"); return jawab(req, { ok: false, galat: "server" }, 500); }
    }
    if (!c.uid || !c.member) {
      const r = await admin.createUser({ email, email_confirm: true, password: d.acak(), app_metadata: app });
      if (r.error) { d.log?.("kode-email: akun gagal dibuat"); return jawab(req, { ok: false, galat: "server" }, 500); }
    } else {
      const r = await admin.updateUserById(c.uid, { app_metadata: app });  // member email masuk lagi
      if (r.error) { d.log?.("kode-email: akun gagal disiapkan"); return jawab(req, { ok: false, galat: "server" }, 500); }
    }
    const { data: l, error: e2 } = await admin.generateLink({ type: "magiclink", email });
    const kode = l?.properties?.email_otp;
    if (e2 || !kode) { d.log?.("kode-email: kode gagal dibuat"); return jawab(req, { ok: false, galat: "server" }, 500); }
    await d.kirim({ dari, ke: email, ...isiKode(kode) });
    return jawab(req, { ok: true });
  } catch (err) {
    d.log?.("kode-email: kirim gagal " + String((err as Error)?.message ?? err).replace(/[^\s@]+@[^\s@]+/g, "***@***").replace(/\b\d{6,10}\b/g, "******").slice(0, 200));
    return jawab(req, { ok: false, galat: "kirim" }, 502);
  } finally { await d.selesai?.(); }
}
