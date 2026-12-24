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
    ? { s: "Your Tjap Dua Koi photos are ready", j: "Your photos are ready", a: "Thanks for stopping by. Open the link to save your photos and video to your phone.", b: "Open my photos", g: "A photo envelope from the Tjap Dua Koi caravan", h: `Photos can be downloaded until ${tgl}.`, k: "Anyone with this link can see your photos, so share it only with people you want." }
    : { s: "Foto kalian di Tjap Dua Koi sudah siap", j: "Foto kalian sudah siap", a: "Makasih sudah mampir. Buka tautannya, lalu simpan foto dan videonya ke HP.", b: "Buka foto kami", g: "Amplop cetak foto dari karavan Tjap Dua Koi", h: `Foto bisa diunduh sampai ${tgl}.`, k: "Siapa pun yang punya tautan ini bisa melihat foto kalian, jadi bagikan ke orang yang kalian mau saja." };
  const e = url.replace(/&/g, "&amp;");
  // Gmail iPhone mode gelap membalik semua warna CSS, gambar tidak. Jadi warna merek hanya ada di gambar; bagian teks memakai latar bawaan aplikasi email.
  const G = "https://koi.dkandco.id/assets/email/", F = "font-family:Arial,Helvetica,sans-serif";
  return { subjek: T.s, text: `${T.j}\n\n${T.a}\n\n${url}\n\n${T.h}\n${T.k}\n\n${NAMA}`,
    html: `<!doctype html><html lang="${en ? "en" : "id"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>@media (prefers-color-scheme:dark){.t{color:#F6EFDF!important}.k{color:#D5CCB8!important}}</style></head><body style="margin:0;padding:0;${F}">
<div style="max-width:500px;margin:0 auto;text-align:center"><a href="${e}" style="text-decoration:none"><img src="${G}foto-amplop.jpg" alt="${T.g}" width="500" style="display:block;width:100%;height:auto;border:0;border-radius:14px;font:bold 18px/28px Arial,sans-serif;color:#B3262E"></a>
<div style="padding:24px 20px 26px"><h1 class="t" style="margin:0 0 10px;font-size:28px;line-height:1.2;color:#1F2A25">${T.j}</h1>
<p class="t" style="margin:0 0 20px;font-size:17px;line-height:1.5;color:#1F2A25">${T.a}</p>
<a href="${e}" style="text-decoration:none"><img src="${G}foto-tombol-${en ? "en" : "id"}.png" alt="${T.b}" width="320" style="display:block;margin:0 auto;width:320px;max-width:100%;height:auto;border:0;font:bold 20px/48px Arial,sans-serif;color:#B3262E;text-decoration:underline"></a>
<p class="t" style="margin:22px 0 14px;padding:12px 8px;border-top:2px dashed #C9A24B;border-bottom:2px dashed #C9A24B;font-size:16px;line-height:1.45;color:#1F2A25"><b>${T.h.replace(tgl, tgl.replace(/ /g, "&nbsp;"))}</b></p>
<p class="k" style="margin:0;font-size:14px;line-height:1.55;color:#4A5A50">${T.k}</p></div>
<img src="${G}foto-klise.png" alt="" width="500" style="display:block;width:100%;height:auto;border:0"><p class="k" style="margin:0;padding:12px 16px 24px;font-size:13px;color:#4A5A50">${NAMA}, Samarinda</p></div></body></html>` };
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
