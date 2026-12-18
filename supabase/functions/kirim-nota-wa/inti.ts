// Inti Edge Function "kirim-nota-wa" (Kasir Tahap 32). Tanpa Deno/npm supaya bisa diuji di Node dengan fetch & database
// palsu (_uji/test_kirim_nota_wa.mjs). index.ts hanya menyambungkan Deno.serve, env, dan klien Supabase service role.
//
// Dua pintu:
//   POST /kirim-nota-wa            header x-cron-secret = WA_CRON_SECRET atau rahasia Vault (pg_cron tiap menit): kirim antrean.
//   GET  /kirim-nota-wa/webhook    verifikasi webhook Meta (hub.verify_token = WA_VERIFY_TOKEN).
//   POST /kirim-nota-wa/webhook    status pesan dari Meta, wajib X-Hub-Signature-256 (HMAC WA_APP_SECRET).
// Semua rahasia hanya dari env (Supabase secrets), gagal tertutup per pintu: pintu kirim butuh WHATSAPP_TOKEN,
// WHATSAPP_PHONE_ID (+ rahasia cron); webhook (opsional) butuh WA_VERIFY_TOKEN, WA_APP_SECRET hanya untuk permintaannya sendiri.
// WHATSAPP_TEMPLATE (bawaan nota_pembelian). Isi "hello_world" untuk uji sebelum template nota disetujui Meta.
// Log tidak pernah memuat token atau nomor lengkap (hanya 4 digit terakhir).

export type Db = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
export type Deps = { env: (k: string) => string; db: () => Db; fetch: typeof fetch; log?: (s: string) => void };
type Baris = { id: number; phone: string; kode: string; no: string; total: number; attempts: number };

// WA_CRON_SECRET opsional: tanpa itu, header x-cron-secret dicocokkan dengan rahasia di Vault database (Tahap 33,
// dibuat acak di database dan dikirim pg_cron), jadi tidak ada manusia yang perlu memegang rahasia ini.
export const WAJIB_KIRIM = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID"];
export const WAJIB_HOOK = ["WA_VERIFY_TOKEN", "WA_APP_SECRET"];
const GRAPH = "https://graph.facebook.com/v23.0"; // shortcut: versi Graph tetap, naikkan bila Meta mengumumkan versi ini usang
const BATAS_BADAN = 256 * 1024;

const teks = (s: string, status = 200) => new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
const json = (o: unknown, status = 200) => Response.json(o, { status });

export const samaAman = (a: string, b: string) => {
  if (!a || !b || a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
};
export const samar = (hp: string) => "…" + String(hp || "").slice(-4);
export const rupiah = (n: number) => "Rp" + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const kodeTampil = (k: string) => k.slice(0, 5) + "-" + k.slice(5);
// pesan galat dari Meta: buang token & deret angka panjang (nomor) sebelum disimpan/ditulis ke log
const bersih = (s: string, token: string) =>
  String(s).split(token || "\u0000").join("***").replace(/\d{5,}(\d{4})/g, "…$1").slice(0, 300);

// Template "nota_pembelian" (Utility, id) yang diajukan ke Meta: body {{1}} nomor nota, {{2}} total; footer tetap;
// tombol URL "Lihat nota" https://koi.dkandco.id/nota/?kode={{1}} dengan {{1}} = kode klaim tampilan (XXXXX-XXXXX).
export function badanPesan(b: Baris, template: string) {
  const p = (t: string) => ({ type: "text", text: t });
  // mode uji: template bawaan Meta, tanpa variabel (bisa dipakai sebelum nota_pembelian disetujui)
  if (template === "hello_world") {
    return { messaging_product: "whatsapp", to: b.phone, type: "template", template: { name: "hello_world", language: { code: "en_US" } } };
  }
  return {
    messaging_product: "whatsapp", to: b.phone, type: "template",
    template: {
      name: template, language: { code: "id" },
      components: [
        { type: "body", parameters: [p(b.no), p(rupiah(b.total))] },
        { type: "button", sub_type: "url", index: "0", parameters: [p(kodeTampil(b.kode))] },
      ],
    },
  };
}

async function hmacHex(rahasia: string, isi: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(rahasia), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, isi));
  return Array.from(sig, (x) => x.toString(16).padStart(2, "0")).join("");
}

// Satu kiriman: ok | ulang (5xx/429/jaringan) | gagal (4xx lain: nomor salah, template belum disetujui, token salah).
async function kirimSatu(b: Baris, d: Deps) {
  const token = d.env("WHATSAPP_TOKEN");
  try {
    const r = await d.fetch(`${GRAPH}/${encodeURIComponent(d.env("WHATSAPP_PHONE_ID"))}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(badanPesan(b, d.env("WHATSAPP_TEMPLATE") || "nota_pembelian")),
      signal: AbortSignal.timeout(15000),
    });
    const isi = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, wamid: String(isi?.messages?.[0]?.id ?? ""), galat: null, ulang: false };
    const e = isi?.error ?? {};
    const galat = bersih(`${r.status} ${e.code ?? ""} ${e.message ?? ""}`.trim(), token);
    return { ok: false, wamid: null, galat, ulang: r.status === 429 || r.status >= 500 };
  } catch (err) {
    return { ok: false, wamid: null, galat: bersih("jaringan: " + ((err as Error)?.name ?? "galat"), token), ulang: true };
  }
}

async function kirimAntrean(req: Request, d: Deps) {
  const hdr = req.headers.get("x-cron-secret") ?? "";
  const db = d.db();
  let boleh = false;
  if (d.env("WA_CRON_SECRET")) boleh = samaAman(hdr, d.env("WA_CRON_SECRET"));
  else if (/^[0-9a-f]{64}$/.test(hdr)) {
    const { data, error } = await db.rpc("pos_wa_cron_cek", { p_secret: hdr });
    boleh = !error && data === true;
  }
  if (!boleh) return teks("Tidak diizinkan", 401);
  const { data, error } = await db.rpc("pos_wa_ambil", { p_max: 20 });
  if (error) return json({ galat: "database" }, 500);
  const hasil = { kirim: 0, ulang: 0, gagal: 0, alasan: data?.alasan ?? null };
  for (const b of (data?.rows ?? []) as Baris[]) {
    const r = await kirimSatu(b, d);
    const { error: e2 } = await db.rpc("pos_wa_hasil", { p_id: b.id, p_ok: r.ok, p_wamid: r.wamid, p_error: r.galat, p_ulang: r.ulang });
    if (e2) d.log?.(`nota ${b.no}: hasil gagal dicatat`);
    if (r.ok) hasil.kirim++; else if (r.ulang) hasil.ulang++; else hasil.gagal++;
    if (!r.ok) d.log?.(`nota ${b.no} ke ${samar(b.phone)}: ${r.galat}`);
  }
  d.log?.(`kirim-nota-wa: ${hasil.kirim} terkirim, ${hasil.ulang} diulang, ${hasil.gagal} gagal${hasil.alasan ? ", " + hasil.alasan : ""}`);
  return json(hasil);
}

async function webhook(req: Request, d: Deps) {
  const u = new URL(req.url);
  if (req.method === "GET") {
    const ch = u.searchParams.get("hub.challenge") ?? "";
    if (u.searchParams.get("hub.mode") === "subscribe" && samaAman(u.searchParams.get("hub.verify_token") ?? "", d.env("WA_VERIFY_TOKEN"))
        && /^[A-Za-z0-9_-]{1,128}$/.test(ch)) return teks(ch);
    return teks("Ditolak", 403);
  }
  if (req.method !== "POST") return teks("Metode tidak didukung", 405);
  if (Number(req.headers.get("content-length") ?? 0) > BATAS_BADAN) return teks("Terlalu besar", 413);
  // tanda tangan dihitung dari byte mentah persis seperti dikirim Meta (sebelum JSON.parse)
  const mentah = new Uint8Array(await req.arrayBuffer());
  if (mentah.length > BATAS_BADAN) return teks("Terlalu besar", 413);
  const tanda = req.headers.get("x-hub-signature-256") ?? "";
  if (!samaAman(tanda, "sha256=" + await hmacHex(d.env("WA_APP_SECRET"), mentah))) return teks("Tanda tangan salah", 401);
  let isi: any;
  try { isi = JSON.parse(new TextDecoder().decode(mentah)); } catch { return teks("JSON salah", 400); }
  const db = d.db();
  for (const en of Array.isArray(isi?.entry) ? isi.entry : []) {
    for (const ch of Array.isArray(en?.changes) ? en.changes : []) {
      for (const s of Array.isArray(ch?.value?.statuses) ? ch.value.statuses : []) {
        if (typeof s?.id !== "string" || typeof s?.status !== "string") continue;
        const e = s.errors?.[0];
        const galat = e ? bersih(`${e.code ?? ""} ${e.title ?? ""}`.trim(), d.env("WHATSAPP_TOKEN")) : null;
        await db.rpc("pos_wa_status", { p_wamid: s.id.slice(0, 200), p_status: s.status.slice(0, 20), p_error: galat });
      }
    }
  }
  return teks("ok"); // 200 supaya Meta tidak mengulang kiriman yang sudah diproses
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  const hook = new URL(req.url).pathname.replace(/\/+$/, "").endsWith("/webhook");
  const kurang = (hook ? WAJIB_HOOK : WAJIB_KIRIM).filter((k) => !d.env(k));
  if (kurang.length) {
    d.log?.("kirim-nota-wa belum diatur: " + kurang.join(", "));
    return teks("Belum diatur", 503);
  }
  if (hook) return webhook(req, d);
  if (req.method === "POST") return kirimAntrean(req, d);
  return teks("Metode tidak didukung", 405);
}
