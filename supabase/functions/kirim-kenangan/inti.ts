// Inti "kirim-kenangan", tanpa Deno/npm supaya bisa diuji di Node. Alamat email hanya lewat: tidak disimpan, tidak masuk log.
export type Db = { rpc: (fn: string, a?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
export type Surat = { dari: string; ke: string; subjek: string; html: string; text: string };
export type Deps = { env: (k: string) => string; db: (auth: string) => Db; kirim: (m: Surat) => Promise<void>; selesai?: () => Promise<void>; log?: (s: string) => void };

const ASAL = ["https://koi.dkandco.id", "https://tokotehtjapduakoi.github.io"];
const NAMA = "Toko Teh Tjap Dua Koi";
const HALAMAN = "https://koi.dkandco.id/booth/m/";
export const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;

const cors = (req: Request): Record<string, string> => {
  const o = req.headers.get("origin") ?? "";
  return ASAL.includes(o) ? { "access-control-allow-origin": o, "access-control-allow-headers": "content-type, apikey, authorization, x-client-info",
    "access-control-allow-methods": "POST, OPTIONS", vary: "origin" } : {};
};
const jawab = (req: Request, o: unknown, status = 200) =>
  Response.json(o, { status, headers: { ...cors(req), "cache-control": "no-store", "x-content-type-options": "nosniff" } });

export function isi(token: string, habis: string, en: boolean, tampil: boolean) {
  const q = [en ? "lang=en" : "", tampil ? "tampil=1" : ""].filter(Boolean).join("&"), url = HALAMAN + (q ? "?" + q : "") + "#" + token;
  const tgl = new Intl.DateTimeFormat(en ? "en-GB" : "id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "long", year: "numeric" }).format(new Date(habis));
  const T = en
    ? { s: "Your Tjap Dua Koi photos are ready", j: "Your photos are ready", a: "Thanks for stopping by. Open the link to save your photos and video to your phone.", b: "Open my photos", h: `Photos can be downloaded until ${tgl}.`, k: "Anyone with this link can see your photos, so share it only with people you want." }
    : { s: "Foto kalian di Tjap Dua Koi sudah siap", j: "Foto kalian sudah siap", a: "Makasih sudah mampir. Buka tautannya, lalu simpan foto dan videonya ke HP.", b: "Buka foto kami", h: `Foto bisa diunduh sampai ${tgl}.`, k: "Siapa pun yang punya tautan ini bisa melihat foto kalian, jadi bagikan ke orang yang kalian mau saja." };
  const e = url.replace(/&/g, "&amp;");
  return { subjek: T.s, text: `${T.j}\n\n${T.a}\n\n${url}\n\n${T.h}\n${T.k}\n\n${NAMA}`,
    html: `<!doctype html><html lang="${en ? "en" : "id"}"><body style="margin:0;background:#0E4D32;font-family:Arial,Helvetica,sans-serif;color:#1F2A25">
<div style="max-width:460px;margin:0 auto;padding:28px 16px"><div style="background:#F6EFDF;border:3px solid #C9A24B;border-radius:18px;padding:30px 24px;text-align:center">
<img src="https://koi.dkandco.id/assets/email/cap.png" alt="${NAMA}" width="84" style="display:block;margin:0 auto 16px;width:84px;height:auto">
<h1 style="margin:0 0 10px;font-size:26px;line-height:1.2;color:#0E4D32">${T.j}</h1>
<p style="margin:0 0 22px;font-size:16px;line-height:1.5">${T.a}</p>
<a href="${e}" style="display:inline-block;background:#B3262E;color:#ffffff;text-decoration:none;font-size:18px;font-weight:700;padding:16px 30px;border-radius:999px">${T.b}</a>
<p style="margin:22px 0 6px;font-size:15px;line-height:1.5"><b>${T.h}</b></p><p style="margin:0;font-size:14px;line-height:1.5;color:#4A5A50">${T.k}</p>
</div><p style="margin:16px 0 0;text-align:center;font-size:13px;color:#F6EFDF">${NAMA}, Samarinda</p></div></body></html>` };
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return jawab(req, { ok: false }, 405);
  const auth = req.headers.get("authorization") ?? "";
  if (!/^Bearer \S+$/.test(auth)) return jawab(req, { ok: false, galat: "masuk" }, 401);
  if (!d.env("GMAIL_USER") || !d.env("GMAIL_APP_PASSWORD")) return jawab(req, { ok: false, galat: "belum_diatur" }, 503);
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email ?? "").trim().toLowerCase(), token = String(b?.token ?? "");
  if (email.length > 254 || !EMAIL.test(email)) return jawab(req, { ok: false, galat: "email" }, 400);
  if (!/^[0-9a-f]{32}$/.test(token)) return jawab(req, { ok: false, galat: "foto" }, 404);
  const { data: c, error } = await d.db(auth).rpc(b?.hp === true ? "booth_email_tamu" : "booth_email_catat", { p_token: token }); // hp = tamu dari halaman QR
  if (error || !c) { d.log?.("kirim-kenangan: ditolak database"); return jawab(req, { ok: false, galat: "foto" }, 404); }
  if (!c.boleh) return jawab(req, { ok: false, galat: "batas" }, 429);
  try {
    await d.kirim({ dari: `${NAMA} <${d.env("GMAIL_USER")}>`, ke: email, ...isi(token, c.habis, b?.lang === "en", b?.tampil === true) });
    return jawab(req, { ok: true });
  } catch (err) {
    d.log?.("kirim-kenangan: gagal " + String((err as Error)?.message ?? err).replace(/[^\s@]+@[^\s@]+/g, "***@***").replace(/[0-9a-f]{32}/g, "***").slice(0, 200));
    return jawab(req, { ok: false, galat: "kirim" }, 502);
  } finally { await d.selesai?.(); }
}
