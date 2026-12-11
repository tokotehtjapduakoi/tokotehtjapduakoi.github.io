// Edge Function booth-bersih: hapus foto/video booth yang sudah kedaluwarsa lewat Storage API.
// Dipanggil tiap jam oleh pg_cron (booth/hapus-otomatis.sql). Deploy dengan verify_jwt = false;
// pemicu dicek lewat header x-kunci yang cocok dengan rahasia di Vault.
import { createClient } from "npm:@supabase/supabase-js@2";

// Bandingkan kunci tanpa bocor lewat waktu respons.
const sama = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
};
const gagal = (tahap: string, e: unknown) => { console.error(tahap, e); return new Response("gagal", { status: 500 }); };

// Proyek baru kadang hanya diberi kunci jenis baru (SUPABASE_SECRET_KEYS, JSON).
const KUNCI_SERVER = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => {
  try { return String(Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"))[0] ?? ""); } catch { return ""; }
})();

Deno.serve(async (req) => {
  if (!KUNCI_SERVER) return gagal("kunci server kosong", null);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, KUNCI_SERVER, { auth: { persistSession: false } });

  const { data: kunci, error: eKunci } = await sb.rpc("booth__kunci_bersih");
  if (eKunci || !kunci || !sama(req.headers.get("x-kunci") ?? "", kunci)) return new Response("ditolak", { status: 403 });

  const { data: daftar, error: eDaftar } = await sb.rpc("booth__berkas_kedaluwarsa");
  if (eDaftar) return gagal("daftar", eDaftar);

  const nama: string[] = daftar ?? [];
  let dihapus = 0;
  for (let i = 0; i < nama.length; i += 100) {
    const { data, error } = await sb.storage.from("booth").remove(nama.slice(i, i + 100));
    if (error) return gagal("hapus", error);
    dihapus += data?.length ?? 0;
  }
  const { data: purged, error: eTanda } = await sb.rpc("booth__tandai_purged");
  if (eTanda) return gagal("tandai", eTanda);
  return Response.json({ berkas: dihapus, kenangan: purged ?? 0 });
});
