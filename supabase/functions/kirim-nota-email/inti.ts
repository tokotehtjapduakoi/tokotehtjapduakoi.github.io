// Inti Edge Function "kirim-nota-email" (Kasir Tahap 34). Tanpa Deno/npm supaya bisa diuji di Node dengan SMTP & database
// palsu (_uji/test_kirim_nota_email.mjs). Satu pintu: POST dengan header x-cron-secret (pg_cron tiap menit).
// Urutan (pemilik 19 Des): 1) SMTP Gmail (index.ts menyuntikkan d.kirim), 2) Resend bila Gmail gagal/kuota habis dan
// RESEND_API_KEY ada, 3) WA lewat kasir (bukan di sini). Jeda antar-email supaya akun tidak ditandai spam.
// Gagal tertutup: tanpa Gmail (GMAIL_USER + GMAIL_APP_PASSWORD) dan tanpa RESEND_API_KEY -> 503; rahasia cron salah -> 401. Semua teks dari database di-escape;
// tautan nota dibangun di sini dari kode klaim yang sudah divalidasi. Log tanpa sandi atau alamat lengkap.

export type Db = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
export type Surat = { dari: string; ke: string; subjek: string; html: string; text: string };
export type Deps = { env: (k: string) => string; db: () => Db; kirim: (m: Surat) => Promise<void>; fetch?: typeof fetch;
  tidur?: (ms: number) => Promise<void>; selesai?: () => Promise<void>; log?: (s: string) => void };
type Item = { qty: number; item: string; varian: string; opsi?: string; harga: number; gratis?: boolean };
type Baris = { id: number; email: string; kode: string; no: string; total: number; at?: string; nama?: string; baris?: Item[] };

const adaGmail = (d: Deps) => !!(d.env("GMAIL_USER") && d.env("GMAIL_APP_PASSWORD"));
const adaResend = (d: Deps) => !!(d.env("RESEND_API_KEY") && d.fetch);
const RESEND = "https://api.resend.com/emails";
const DARI_RESEND = "Toko Teh Tjap Dua Koi <nota@dkandco.id>";
export const JEDA_MS = 1500;
const NOTA = "https://koi.dkandco.id/nota/?kode=";
const NAMA = "Toko Teh Tjap Dua Koi";

const teks = (s: string, status = 200) => new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
const json = (o: unknown, status = 200) => Response.json(o, { status });
export const samaAman = (a: string, b: string) => {
  if (!a || !b || a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
};
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const samar = (e: string) => { const [a, d] = String(e || "").split("@"); return (a || "").slice(0, 1) + "***@" + (d || ""); };
export const rupiah = (n: number) => "Rp" + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const kodeTampil = (k: string) => k.slice(0, 5) + "-" + k.slice(5);
// aturan pemilik: pelanggan tidak pernah melihat "14 oz/22 oz", hanya SIZE M/L
export const ukuran = (s: string) => String(s ?? "").replace(/\b14\s?oz\b/gi, "SIZE M").replace(/\b22\s?oz\b/gi, "SIZE L");
const bersih = (s: string, kunci: string) => String(s).split(kunci || "\u0000").join("***").replace(/\s+/g, " ").replace(/[^\s@]+@[^\s@]+/g, "***@***").slice(0, 300);
const waktu = (iso?: string) => { try { return new Date(iso!).toLocaleString("id-ID", { timeZone: "Asia/Makassar", dateStyle: "medium", timeStyle: "short" }) + " WITA"; } catch { return ""; } };

export function isiEmail(b: Baris) {
  if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/.test(b.kode)) throw new Error("kode tidak valid");
  const url = NOTA + kodeTampil(b.kode);
  const items = (b.baris ?? []).map((l) => ({
    nama: ukuran(`${l.item} ${l.varian}`.trim()) + (l.opsi ? ` (${l.opsi})` : "") + (l.gratis ? " (voucher)" : ""),
    qty: l.qty, jumlah: (l.gratis ? 0 : l.harga * l.qty),
  }));
  const subjek = `Nota ${b.no} · Toko Teh Tjap Dua Koi`;
  const baris = items.map((l) => `<tr><td style="padding:4px 0">${esc(l.qty)}× ${esc(l.nama)}</td><td style="padding:4px 0;text-align:right">${esc(rupiah(l.jumlah))}</td></tr>`).join("");
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#f6f1e7;font-family:Arial,sans-serif;color:#2b2118">
<div style="max-width:480px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:12px;padding:20px">
<p style="margin:0 0 4px;font-size:18px;font-weight:bold">Toko Teh Tjap Dua Koi</p>
<p style="margin:0 0 16px;color:#6b5a48;font-size:14px">Terima kasih${b.nama ? ", " + esc(b.nama) : ""}! Ini nota pembelianmu.</p>
<p style="margin:0;font-size:14px">Nota <b>${esc(b.no)}</b>${b.at ? " · " + esc(waktu(b.at)) : ""}</p>
<table role="presentation" style="width:100%;border-collapse:collapse;margin:12px 0;font-size:14px">${baris}
<tr><td style="padding-top:8px;border-top:1px solid #e5dccd;font-weight:bold">Total</td><td style="padding-top:8px;border-top:1px solid #e5dccd;text-align:right;font-weight:bold">${esc(rupiah(b.total))}</td></tr></table>
<p style="text-align:center;margin:20px 0 8px"><a href="${esc(url)}" style="display:inline-block;background:#b5392b;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">Lihat nota &amp; klaim kartu koi</a></p>
<p style="margin:0;text-align:center;color:#6b5a48;font-size:12px">Kode klaim: ${esc(kodeTampil(b.kode))}</p>
</div><p style="color:#8a7a68;font-size:11px;text-align:center;margin:12px 0 0">Email ini dikirim karena kamu memberikan alamat email di kasir untuk menerima nota. Bukan email promosi.</p></div></body></html>`;
  const text = [`Toko Teh Tjap Dua Koi - Nota ${b.no}`, ...items.map((l) => `${l.qty}x ${l.nama}  ${rupiah(l.jumlah)}`),
    `Total ${rupiah(b.total)}`, "", `Lihat nota & klaim kartu koi: ${url}`].join("\n");
  return { subjek, html, text };
}

// SMTP: kode 4xx = sementara (diulang); 5.4.5 = kuota harian Gmail (diulang besok); 535/534 = sandi salah (gagal);
// 5xx lain = alamat ditolak (gagal); tanpa kode = jaringan/TLS putus (diulang).
export function golongkan(pesan: string) {
  const kode = /\b([45])\d\d\b/.exec(pesan)?.[1];
  if (/5\.4\.5|daily (user )?sending (quota|limit)/i.test(pesan)) return true;
  if (!kode) return true;
  return kode === "4";
}

type Hasil = { ok: boolean; msg: string | null; galat: string | null; ulang: boolean };

async function lewatGmail(b: Baris, e: ReturnType<typeof isiEmail>, d: Deps): Promise<Hasil> {
  try {
    const dari = `${(d.env("EMAIL_FROM") || NAMA).replace(/[<>"\r\n]/g, "")} <${d.env("GMAIL_USER")}>`;
    await d.kirim({ dari, ke: b.email, subjek: e.subjek, html: e.html, text: e.text });
    return { ok: true, msg: "gmail", galat: null, ulang: false };
  } catch (err) {
    const m = String((err as Error)?.message ?? err);
    return { ok: false, msg: null, galat: "gmail: " + bersih(m, d.env("GMAIL_APP_PASSWORD")), ulang: golongkan(m) };
  }
}

// ok | ulang (5xx/429/jaringan) | gagal (4xx lain: alamat ditolak, domain belum diverifikasi, kunci salah)
async function lewatResend(b: Baris, e: ReturnType<typeof isiEmail>, d: Deps): Promise<Hasil> {
  const kunci = d.env("RESEND_API_KEY");
  try {
    const r = await d.fetch!(RESEND, {
      method: "POST",
      headers: { authorization: `Bearer ${kunci}`, "content-type": "application/json", "idempotency-key": `nota-${b.id}` },
      body: JSON.stringify({ from: d.env("EMAIL_FROM_RESEND") || DARI_RESEND, to: [b.email], subject: e.subjek, html: e.html, text: e.text }),
      signal: AbortSignal.timeout(15000),
    });
    const isi = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, msg: "resend:" + String(isi?.id ?? "").slice(0, 100), galat: null, ulang: false };
    return { ok: false, msg: null, galat: "resend: " + bersih(`${r.status} ${isi?.name ?? ""} ${isi?.message ?? ""}`.trim(), kunci), ulang: r.status === 429 || r.status >= 500 };
  } catch (err) {
    return { ok: false, msg: null, galat: "resend: jaringan " + ((err as Error)?.name ?? "galat"), ulang: true };
  }
}

async function kirimSatu(b: Baris, d: Deps): Promise<Hasil> {
  let e: ReturnType<typeof isiEmail>;
  try { e = isiEmail(b); } catch { return { ok: false, msg: null, galat: "kode tidak valid", ulang: false }; }
  let g: Hasil | null = null;
  if (adaGmail(d)) { g = await lewatGmail(b, e, d); if (g.ok) return g; }
  if (!adaResend(d)) return g!;
  const r = await lewatResend(b, e, d);
  if (r.ok || !g) return r;
  // keduanya gagal: diulang bila salah satunya sementara; galat keduanya dicatat
  return { ok: false, msg: null, galat: `${g.galat} | ${r.galat}`.slice(0, 300), ulang: g.ulang || r.ulang };
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (!adaGmail(d) && !adaResend(d)) { d.log?.("kirim-nota-email belum diatur: GMAIL_USER + GMAIL_APP_PASSWORD atau RESEND_API_KEY"); return teks("Belum diatur", 503); }
  if (req.method !== "POST") return teks("Metode tidak didukung", 405);
  const hdr = req.headers.get("x-cron-secret") ?? "";
  const db = d.db();
  let boleh = false;
  if (d.env("WA_CRON_SECRET")) boleh = samaAman(hdr, d.env("WA_CRON_SECRET"));
  else if (/^[0-9a-f]{64}$/.test(hdr)) {
    const { data, error } = await db.rpc("pos_wa_cron_cek", { p_secret: hdr });
    boleh = !error && data === true;
  }
  if (!boleh) return teks("Tidak diizinkan", 401);
  // maks 20 per menit dengan jeda 1,5 detik: muat dalam satu panggilan cron (batas 60 detik)
  const { data, error } = await db.rpc("pos_email_ambil", { p_max: 20 });
  if (error) return json({ galat: "database" }, 500);
  const hasil = { kirim: 0, ulang: 0, gagal: 0, alasan: data?.alasan ?? null };
  try {
    let pertama = true;
    for (const b of (data?.rows ?? []) as Baris[]) {
      if (!pertama) await d.tidur?.(JEDA_MS);
      pertama = false;
      const r = await kirimSatu(b, d);
      const { error: e2 } = await db.rpc("pos_email_hasil", { p_id: b.id, p_ok: r.ok, p_msg: r.msg, p_error: r.galat, p_ulang: r.ulang });
      if (e2) d.log?.(`nota ${b.no}: hasil gagal dicatat`);
      if (r.ok) hasil.kirim++; else if (r.ulang) hasil.ulang++; else hasil.gagal++;
      if (!r.ok) d.log?.(`nota ${b.no} ke ${samar(b.email)}: ${r.galat}`);
    }
  } finally { await d.selesai?.(); }
  d.log?.(`kirim-nota-email: ${hasil.kirim} terkirim, ${hasil.ulang} diulang, ${hasil.gagal} gagal${hasil.alasan ? ", " + hasil.alasan : ""}`);
  return json(hasil);
}
