// Edge Function booth-bersih: hapus foto/video booth yang sudah kedaluwarsa lewat Storage API.
// Dipanggil tiap jam oleh pg_cron (booth/hapus-otomatis.sql). Deploy dengan verify_jwt = false;
// pemicu dicek lewat header x-kunci yang cocok dengan rahasia di Vault.
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } });

  const { data: kunci, error: eKunci } = await sb.rpc("booth__kunci_bersih");
  if (eKunci || !kunci || req.headers.get("x-kunci") !== kunci) return new Response("ditolak", { status: 403 });

  const { data: daftar, error: eDaftar } = await sb.rpc("booth__berkas_kedaluwarsa");
  if (eDaftar) return new Response(eDaftar.message, { status: 500 });

  const nama: string[] = daftar ?? [];
  let dihapus = 0;
  for (let i = 0; i < nama.length; i += 100) {
    const { data, error } = await sb.storage.from("booth").remove(nama.slice(i, i + 100));
    if (error) return new Response(error.message, { status: 500 });
    dihapus += data?.length ?? 0;
  }
  const { data: purged } = await sb.rpc("booth__tandai_purged");
  return Response.json({ berkas: dihapus, kenangan: purged ?? 0 });
});
