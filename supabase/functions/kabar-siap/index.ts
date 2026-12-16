// Edge Function "kabar-siap": kirim notif "Pesananmu siap" ke HP member (Web Push standar, VAPID).
// Dipanggil layar Kasir SESUDAH pos_queue_mark(nota, 'siap'), dengan token login kru (bukan kunci rahasia).
// Kunci VAPID: dari Secrets (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY) bila diisi; kalau kosong dibaca dari
//   Supabase Vault lewat kk__vapid_kunci() (kolam/kabar-kunci.sql, khusus service_role). JANGAN di repo.
//   VAPID_SUBJECT opsional (mis. "mailto:alamat-toko"),
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (otomatis tersedia di Supabase).
// Terpasang 16 Des 2026 (Supabase MCP deploy_edge_function), kunci di Vault.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const ASAL = ["https://koi.dkandco.id", "https://tokotehtjapduakoi.github.io"];
const kepala = (o: string | null) => ({
  "Access-Control-Allow-Origin": o && ASAL.includes(o) ? o : ASAL[0],
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

Deno.serve(async (req) => {
  const h = kepala(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return new Response("Metode tidak didukung", { status: 405, headers: h });
  const env = (k: string) => Deno.env.get(k) ?? "";
  // 1) Pemanggil harus kru (dicek database dengan token pemanggil).
  const auth = req.headers.get("authorization") ?? "";
  const kru = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { authorization: auth } } });
  const { data: staf, error: e1 } = await kru.rpc("kk_is_staff");
  if (e1 || staf !== true) return new Response("Khusus kru", { status: 401, headers: h });

  let nota = "";
  try { nota = String((await req.json()).nota_id ?? ""); } catch { /* badan kosong */ }
  if (!/^[0-9a-f-]{36}$/i.test(nota)) return new Response("nota_id tidak valid", { status: 400, headers: h });

  // 2) Langganan pemilik nota (service role hanya di server).
  const svc = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const { data: tujuan, error: e2 } = await svc.rpc("kk_push_tujuan", { p_pos: nota });
  if (e2) return new Response("Gagal membaca tujuan", { status: 500, headers: h });

  let pub = env("VAPID_PUBLIC_KEY"), priv = env("VAPID_PRIVATE_KEY");
  if (!pub || !priv) {
    const { data: k } = await svc.rpc("kk__vapid_kunci");
    const r = (Array.isArray(k) ? k[0] : k) as { pub?: string; priv?: string } | null;
    pub = r?.pub ?? ""; priv = r?.priv ?? "";
  }
  if (!pub || !priv) return Response.json({ kirim: 0, alasan: "belum diatur" }, { headers: h });
  webpush.setVapidDetails(env("VAPID_SUBJECT") || "mailto:admin@dkandco.id", pub, priv);
  const isi = JSON.stringify({ title: "Pesananmu siap", body: "Silakan ambil di karavan Tjap Dua Koi.", url: "/kolam/" });
  let kirim = 0;
  for (const t of (tujuan ?? []) as { endpoint: string; p256dh: string; auth: string }[]) {
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, isi, { TTL: 1800, urgency: "high" });
      kirim++;
    } catch (err) {
      const kode = (err as { statusCode?: number }).statusCode;
      if (kode === 404 || kode === 410) await svc.from("kk_push_langganan").delete().eq("endpoint", t.endpoint); // HP sudah berhenti langganan
    }
  }
  return Response.json({ kirim }, { headers: h });
});
