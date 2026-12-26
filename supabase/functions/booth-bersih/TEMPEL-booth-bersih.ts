// TEMPEL KE SUPABASE: Edge Functions > Deploy a new function > nama "booth-bersih", tempel semua isi ini ke index.ts,
// matikan "Verify JWT", lalu Deploy. Dibuat dari index.ts + r2.ts di folder ini (jangan diedit di sini).
// Edge Function booth-bersih: hapus foto/video booth yang sudah kedaluwarsa lewat Storage API.
// Dipanggil tiap jam oleh pg_cron (booth/hapus-otomatis.sql). Deploy dengan verify_jwt = false;
// pemicu dicek lewat header x-kunci yang cocok dengan rahasia di Vault.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";

// Pilih berkas R2 booth toko (folder koi-booth/) yang boleh dihapus dari satu halaman ListObjectsV2.
// Dihapus hanya bila tidak dipakai kenangan aktif DAN berumur > 3 jam (sesi booth terbuka paling lama 2 jam).
// Foto yang dicabut tamu (cabut) dihapus tanpa menunggu 3 jam.
// Waktu yang tidak terbaca = tidak dihapus. Berkas di luar koi-booth/ (Kenari) tidak pernah dipilih.
const AWAL = 'koi-booth/';
const xmlTeks = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function pilihHapus(xml: string, hidup: Set<string>, sekarang: number, cabut: Set<string> = new Set()): { hapus: string[]; lanjut: string } {
  const hapus: string[] = [];
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = xmlTeks(/<Key>([^<]*)<\/Key>/.exec(m[1])?.[1] ?? '');
    const waktu = Date.parse(/<LastModified>([^<]*)<\/LastModified>/.exec(m[1])?.[1] ?? '');
    if (!key.startsWith(AWAL) || hidup.has(key.slice(AWAL.length))) continue;
    if (cabut.has(key.slice(AWAL.length)) || sekarang - waktu > 3 * 3600e3) hapus.push(key);
  }
  return { hapus, lanjut: xmlTeks(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1] ?? '') };
}


// Foto booth baru ada di Cloudflare R2 (folder koi-booth/ di bucket media bersama). Rahasia R2 sama dengan r2-sign.
// Tanpa R2_ACCOUNT_ID bagian R2 dilewati (hanya Storage yang dibersihkan).
const R2 = { akun: Deno.env.get("R2_ACCOUNT_ID") ?? "", bucket: Deno.env.get("R2_BUCKET") || "dua-kenari-media" };
const aws = new AwsClient({ accessKeyId: Deno.env.get("R2_ACCESS_KEY_ID") ?? "", secretAccessKey: Deno.env.get("R2_SECRET_ACCESS_KEY") ?? "", service: "s3", region: "auto" });
async function bersihR2(hidup: Set<string>, cabut: Set<string>): Promise<number> {
  if (!R2.akun) return 0;
  const dasar = `https://${R2.akun}.r2.cloudflarestorage.com/${R2.bucket}`;
  let lanjut = "", n = 0;
  do {
    const q = new URLSearchParams({ "list-type": "2", prefix: "koi-booth/", "max-keys": "1000" });
    if (lanjut) q.set("continuation-token", lanjut);
    const r = await aws.fetch(`${dasar}?${q}`);
    if (!r.ok) throw new Error("R2 daftar " + r.status);
    const hal = pilihHapus(await r.text(), hidup, Date.now(), cabut);
    for (const key of hal.hapus) {
      const d = await aws.fetch(`${dasar}/${key.split("/").map(encodeURIComponent).join("/")}`, { method: "DELETE" });
      if (!d.ok && d.status !== 404) throw new Error("R2 hapus " + d.status);
      n++;
    }
    lanjut = hal.lanjut;
  } while (lanjut);
  return n;
}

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

  // R2: daftar berkas yang masih dipakai diambil dulu; kalau gagal, tidak ada yang dihapus.
  const { data: hidup, error: eHidup } = await sb.rpc("booth__r2_hidup");
  if (eHidup || !Array.isArray(hidup)) return gagal("r2 hidup", eHidup);
  // Dicabut 1 hari terakhir. Gagal dibaca = kembali ke aturan 3 jam, pembersihan tetap jalan.
  const { data: dicabut, error: eCabut } = await sb.from("booth_memories").select("photo_path, motion_path")
    .eq("photo_sig", "r2").gt("revoked_at", new Date(Date.now() - 864e5).toISOString());
  if (eCabut) console.error("r2 cabut", eCabut);
  const cabut = new Set<string>((dicabut ?? []).flatMap((m) => [m.photo_path, m.motion_path]).filter(Boolean));
  let r2 = 0;
  try { r2 = await bersihR2(new Set(hidup), cabut); } catch (e) { return gagal("r2", e); }
  const { data: r2Tanda, error: eR2 } = await sb.rpc("booth__r2_tandai");
  if (eR2) return gagal("r2 tandai", eR2);
  return Response.json({ berkas: dihapus, kenangan: purged ?? 0, r2, r2_kenangan: r2Tanda ?? 0 });
});
