// Inti "kirim-ultah": email voucher ulang tahun + hapus foto nota yang lewat masa simpan. Tanpa Deno/npm supaya bisa diuji di Node.
// Alamat hanya lewat: tidak masuk log. Semua teks dari database di-escape.
import { EMAIL, type Db, type Surat } from "../kirim-kenangan/inti.ts";
export type Baris = { id: string; email: string; nama: string; code: string; sampai: string; min: number; hadiah: string };
export type Deps = { env: (k: string) => string; db: () => Db; kirim: (m: Surat) => Promise<void>; hapus: (nama: string[]) => Promise<void>; sesudah?: () => void; log?: (s: string) => void };
const NAMA = "Toko Teh Tjap Dua Koi", KOLAM = "https://koi.dkandco.id/kolam/", G = "https://koi.dkandco.id/assets/email/";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const polos = (s: unknown) => String(s ?? "").replace(/[\p{C}]/gu, "").replace(/\s+/g, " ").trim();

export function isi(b: Baris) {
  const nama = polos(b.nama).slice(0, 40), tgl = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(b.sampai + "T00:00:00Z"));
  const rp = "Rp" + Number(b.min).toLocaleString("id-ID"), hadiah = polos(b.hadiah);
  const cara = [b.min > 0 ? `Belanja minimal ${rp} di karavan Tjap Dua Koi.` : "Datang ke karavan Tjap Dua Koi.",
    "Tunjukkan kode ini ke kasir, sekalian KTP, kartu pelajar, atau KIA untuk mencocokkan tanggal lahir. Kartunya cukup dilihat, tidak difoto.",
    "Ketik kodenya di iPad booth, lalu pilih bingkai ulang tahunnya. Nama kamu sudah tertulis di situ."];
  return { subjek: `Selamat ulang tahun, ${nama}! Ada foto gratis buat kamu`,
    text: `Selamat ulang tahun, ${nama}!\n\nHadiah dari Tjap Dua Koi: ${hadiah}\nKode: ${b.code}\nBerlaku sampai ${tgl}\n\n${cara.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n\nKodenya juga ada di akun Kolam Koi: ${KOLAM}\n\n${NAMA}, Samarinda`,
    html: `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>@media (prefers-color-scheme:dark){.t{color:#F6EFDF!important}.k{color:#D5CCB8!important}.l{color:#FF9DB5!important}}</style></head><body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px">${esc(hadiah)}, berlaku sampai ${tgl}.</div>
<div style="max-width:500px;margin:0 auto;text-align:center"><img src="${G}ultah-atas.jpg" alt="Selamat ulang tahun!" width="500" style="display:block;width:100%;height:auto;border:0;font:bold 24px/40px Arial,sans-serif;color:#B3262E">
<h1 class="t" style="margin:0;padding:22px 20px 6px;font-size:26px;line-height:1.25;color:#1F2A25">Selamat ulang tahun, ${esc(nama)}!</h1>
<p class="t" style="margin:0;padding:0 20px 16px;font-size:18px;line-height:1.45;color:#1F2A25">Hadiah kamu: <b>${esc(hadiah)}</b></p>
<p class="t" style="margin:0 20px;padding:16px 8px;border:3px dashed #D2163A;border-radius:14px;font:bold 36px/1.1 'Courier New',monospace;letter-spacing:7px;color:#1F2A25">${esc(b.code)}</p>
<p class="k" style="margin:0;padding:10px 20px 4px;font-size:16px;color:#4A5A50">Berlaku sampai <b>${tgl.replace(/ /g, "&nbsp;")}</b></p>
<ol class="k" style="margin:0;padding:12px 24px 18px 44px;font-size:16px;line-height:1.55;text-align:left;color:#4A5A50">${cara.map((x) => `<li style="padding-bottom:8px">${esc(x)}</li>`).join("")}</ol>
<p class="k" style="margin:0;padding:0 20px 22px;font-size:15px;line-height:1.5;color:#4A5A50">Kodenya juga ada di akun <a class="l" href="${KOLAM}" style="color:#D2163A">Kolam Koi</a> kamu.</p>
<p class="k" style="margin:0;padding:0 16px 24px;font-size:13px;color:#4A5A50">${NAMA}, Samarinda</p></div></body></html>` };
}
const sama = (a: string, b: string) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

export async function handle(req: Request, d: Deps): Promise<Response> {
  const jawab = (o: unknown, status = 200) => Response.json(o, { status, headers: { "cache-control": "no-store" } });
  if (req.method !== "POST") return jawab({ ok: false }, 405);
  const db = d.db(), hdr = req.headers.get("x-cron-secret") ?? ""; let boleh = false; // rahasia cron yang sama dengan kirim-nota-email
  if (d.env("WA_CRON_SECRET")) boleh = sama(hdr, d.env("WA_CRON_SECRET"));
  else if (/^[0-9a-f]{64}$/.test(hdr)) { const { data, error } = await db.rpc("pos_wa_cron_cek", { p_secret: hdr }); boleh = !error && data === true; }
  if (!boleh) return jawab({ ok: false }, 401);
  let terkirim = 0, gagal = 0, dihapus = 0;
  const f = await db.rpc("booth_ultah_foto_lama");
  if (!f.error && f.data?.length) try { await d.hapus(f.data); dihapus = f.data.length; } catch { d.log?.("kirim-ultah: foto nota belum terhapus, dicoba lagi"); }
  if (d.env("GMAIL_USER") && d.env("GMAIL_APP_PASSWORD")) {
    const { data, error } = await db.rpc("booth_ultah_email_ambil", { p_max: 10 });
    if (error) return jawab({ ok: false }, 503);
    for (const b of (data ?? []) as Baris[]) {
      let ok = false; const ke = String(b.email ?? "").trim().toLowerCase();
      try { if (!EMAIL.test(ke)) throw new Error("alamat"); const s = isi(b); await d.kirim({ dari: `"${NAMA}" <${d.env("GMAIL_USER")}>`, ke, ...s }); ok = true; terkirim++; }
      catch (e) { gagal++; d.log?.("kirim-ultah: gagal, " + String((e as Error)?.message ?? e).replace(/\S+@\S+/g, "***").slice(0, 100)); }
      await db.rpc("booth_ultah_email_hasil", { p_id: b.id, p_ok: ok });
    }
    if (terkirim) d.sesudah?.();
  }
  return jawab({ ok: true, terkirim, gagal, dihapus });
}
