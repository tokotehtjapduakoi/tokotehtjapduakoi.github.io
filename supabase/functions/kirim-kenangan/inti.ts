// Inti "kirim-kenangan", tanpa Deno/npm supaya bisa diuji di Node. Alamat email hanya lewat: tidak disimpan, tidak masuk log.
export type Db = { rpc: (fn: string, a?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
export type Surat = { dari: string; ke: string; subjek: string; html: string; text: string; lampiran?: Lampiran[]; gambar?: Uint8Array; simpan?: boolean };
export type Lampiran = { nama: string; tipe: string; isi: Uint8Array };
export const CID = "foto-kalian@koi.dkandco.id"; // pratinjau foto di isi surat
type Ikut = { foto: boolean; tampil?: boolean; video: "" | "lampir" | "tautan" }; // apa yang benar-benar terlampir; teks email mengikuti ini
export type Deps = { env: (k: string) => string; db: (auth: string) => Db; kirim: (m: Surat) => Promise<void>; log?: (s: string) => void; ambil?: typeof fetch; sesudah?: () => void; belakang?: (p: Promise<unknown>) => void };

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

export function isi(token: string, habis: string, en: boolean, tampil: boolean, ikut: Ikut = { foto: false, video: "" }) {
  const q = [en ? "lang=en" : "", tampil ? "tampil=1" : ""].filter(Boolean).join("&"), url = HALAMAN + (q ? "?" + q : "") + "#" + token;
  const tgl = new Intl.DateTimeFormat(en ? "en-GB" : "id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "long", year: "numeric" }).format(new Date(habis));
  const F1 = ikut.foto, vL = ikut.video === "lampir", vT = F1 && ikut.video === "tautan";
  const T = en
    ? { s: F1 ? "Your photos from Tjap Dua Koi" : "Your Tjap Dua Koi photos are ready", b: "Open my photos", z: "The cat can finally take a nap.",
        j: F1 ? "Your photos are in here!" : "Your photos are ready!",
        a: F1 ? "The files are attached, just save them to your phone." : "Open the link, then save your photos and video to your phone.",
        l: vL ? "Attached: photo and video." : vT ? "Your photo is attached. Open the video from the button above." : F1 ? "Your photo is attached." : "",
        i: F1 ? "They stay in your inbox, even after the link expires." : `You can save them until ${tgl}.`,
        h: F1 ? `The link works until ${tgl}.` : `Photos can be downloaded until ${tgl}.`,
        k: F1 ? "If you forward this email, the photo goes with it. Share it only with people you want." : "Anyone with this link can see your photos, so share it only with people you want." }
    : { s: F1 ? "Foto kalian dari Tjap Dua Koi" : "Foto kalian di Tjap Dua Koi sudah siap", b: "Buka foto kami", z: "Kucingnya sudah boleh tidur.",
        j: F1 ? "Foto kalian ada di sini!" : "Foto kalian sudah siap!",
        a: F1 ? "Berkasnya ikut terlampir, tinggal simpan ke HP." : "Buka tautannya, lalu simpan foto dan videonya ke HP.",
        l: vL ? "Terlampir: foto dan video." : vT ? "Foto kalian terlampir. Videonya dibuka lewat tombol di atas." : F1 ? "Foto kalian terlampir." : "",
        i: F1 ? "Tetap tersimpan di email kalian, walau tautannya sudah habis." : `Bisa disimpan ke HP sampai ${tgl}.`,
        h: F1 ? `Tautannya bisa dibuka sampai ${tgl}.` : `Foto bisa diunduh sampai ${tgl}.`,
        k: F1 ? "Kalau email ini diteruskan, fotonya ikut terkirim. Bagikan ke orang yang kalian mau saja." : "Siapa pun yang punya tautan ini bisa melihat foto kalian, jadi bagikan ke orang yang kalian mau saja." };
  const e = url.replace(/&/g, "&amp;");
  // Gmail iPhone mode gelap membalik semua warna CSS, gambar tidak. Jadi warna merek hanya ada di gambar; bagian teks memakai latar bawaan aplikasi email.
  const G = "https://koi.dkandco.id/assets/email/", F = "font-family:Arial,Helvetica,sans-serif", l = en ? "en" : "id", GB = 'width="500" style="display:block;width:100%;height:auto;border:0"';
  return { subjek: T.s, text: `${T.j}\n\n${T.a}${T.l ? "\n" + T.l : ""}\n\n${url}\n\n${T.h}\n${T.k}\n\n${NAMA}`,
    html: `<!doctype html><html lang="${en ? "en" : "id"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>@media (prefers-color-scheme:dark){.t{color:#F6EFDF!important}.k{color:#D5CCB8!important}}</style></head><body style="margin:0;padding:0;${F}">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px">${T.i}</div>
<div style="max-width:500px;margin:0 auto;text-align:center"><a href="${e}" style="text-decoration:none"><h1 style="margin:0;font-size:0;line-height:0"><img src="${G}foto-nota-${F1 ? "" : "tautan-"}${l}.jpg" alt="${T.j} ${T.a}" width="500" style="display:block;width:100%;height:auto;border:0;font:bold 20px/30px Arial,sans-serif;color:#B3262E"></h1>${ikut.tampil ? `<img src="cid:${CID}" alt="${en ? "Your photo" : "Foto kalian"}" ${GB}>` : ""}<img src="${G}foto-isi-${l}.jpg" alt="" ${GB}><img src="${G}foto-buka-${l}.png" alt="${T.b}" width="500" style="display:block;width:100%;height:auto;border:0;font:bold 20px/48px Arial,sans-serif;color:#B3262E;text-decoration:underline"></a>
<p class="t" style="margin:0;padding:18px 20px 8px;font-size:19px;line-height:1.4;color:#1F2A25">${T.l ? `<b>${T.l}</b><br>` : ""}${T.h.replace(tgl, tgl.replace(/ /g, "&nbsp;"))}</p>
<p class="k" style="margin:0;padding:0 24px 24px;font-size:15px;line-height:1.55;color:#4A5A50">${T.k}</p>
<img src="${G}foto-tutup-${l}.jpg" alt="${T.z}" width="500" style="display:block;width:100%;height:auto;border:0;font:16px/28px Arial,sans-serif;color:#4A5A50"><p class="k" style="margin:0;padding:12px 16px 24px;font-size:13px;color:#4A5A50">${NAMA}, Samarinda</p></div></body></html>` };
}

// Berkas diambil server memakai token yang SUDAH lolos database, bukan dari alamat kiriman HP. Hanya host penyimpanan kita, tanpa ikut pengalihan.
// Batas 14 MB sebelum dikodekan = ±19 MB di email: masih di bawah 25 MB Gmail. Foto (maks 10 MB) selalu muat; video ikut bila sisa tempatnya cukup.
export const MAKS = 14e6;
async function unduh(ambil: typeof fetch, url: string, asal: string, maks: number): Promise<Uint8Array | "besar"> {
  const u = new URL(url); if (u.protocol !== "https:" || u.origin !== asal && !/^[0-9a-f]+\.r2\.cloudflarestorage\.com$/.test(u.host)) throw new Error("host berkas");
  const r = await ambil(url, { redirect: "error", signal: AbortSignal.timeout(30e3) });
  if (!r.ok || !r.body) throw new Error("berkas " + r.status);
  if (+(r.headers.get("content-length") ?? 0) > maks) { await r.body.cancel(); return "besar"; }
  const p: Uint8Array[] = []; let n = 0;
  for await (const x of r.body as unknown as AsyncIterable<Uint8Array>) { n += x.length; if (n > maks) return "besar"; p.push(x); }
  if (!n) throw new Error("berkas kosong");
  const o = new Uint8Array(n); n = 0; for (const x of p) { o.set(x, n); n += x.length; } return o;
}
// Pratinjau titipan booth (booth/pratinjau.js) di segmen APP15 foto. Foto lama tidak punya: emailnya tampil tanpa pratinjau.
export function petik(f: Uint8Array): Uint8Array | undefined {
  const T = "DKPRATINJAU\0", p: Uint8Array[] = []; let n = 0;
  if (f[0] !== 0xff || f[1] !== 0xd8) return;
  for (let i = 2; i + 4 <= f.length && f[i] === 0xff && f[i + 1] !== 0xda;) {
    const l = f[i + 2] * 256 + f[i + 3], a = i + 4, z = i + 2 + l; if (l < 2 || z > f.length) return;
    if (f[i + 1] === 0xef && String.fromCharCode(...f.subarray(a, Math.min(a + T.length, z))) === T) { p.push(f.subarray(a + T.length, z)); n += l - 2 - T.length; }
    i = z;
  }
  if (!n || n > 6e5 || p[0][0] !== 0xff || p[0][1] !== 0xd8) return;
  const o = new Uint8Array(n); n = 0; for (const x of p) { o.set(x, n); n += x.length; } return o;
}
async function berkas(d: Deps, db: Db, token: string): Promise<{ lampiran: Lampiran[]; ikut: Ikut; gambar?: Uint8Array }> {
  const ambil = d.ambil ?? fetch, asal = new URL(d.env("SUPABASE_URL")).origin, kunci = d.env("SUPABASE_ANON_KEY"), lampiran: Lampiran[] = [], ikut: Ikut = { foto: false, video: "" }; let gambar: Uint8Array | undefined;
  const coba = async <X>(f: () => Promise<X>): Promise<X> => { try { return await f(); } catch { return await f(); } };
  try {
    const { foto, video } = await coba(async () => {
      const r = await ambil(asal + "/functions/v1/r2-sign", { method: "POST", signal: AbortSignal.timeout(15e3), headers: { "content-type": "application/json", apikey: kunci, authorization: "Bearer " + kunci },
        body: JSON.stringify({ mode: "koi", op: "kenangan", token }) });
      if (r.ok) return await r.json();
      if (r.status !== 404) throw new Error("r2-sign " + r.status);
      const { data: m, error } = await db.rpc("booth_memory", { p_token: token }); // R2 sempat mati saat difoto: berkasnya di Supabase Storage
      if (error || m?.status !== "ok" || m.photo_expired) throw new Error("kenangan");
      const alamat = (p: string, sig: string) => `${asal}/storage/v1/object/sign/booth/${p.split("/").map(encodeURIComponent).join("/")}?token=${encodeURIComponent(sig)}`;
      return { foto: alamat(m.photo_path, m.photo_sig), video: m.motion_path ? alamat(m.motion_path, m.motion_sig) : null };
    });
    if (video) ikut.video = "tautan";
    const f = await coba(() => unduh(ambil, foto, asal, MAKS)); if (f === "besar") return { lampiran, ikut };
    lampiran.push({ nama: "foto-tjap-dua-koi.jpg", tipe: "image/jpeg", isi: f }); ikut.foto = true; gambar = petik(f); ikut.tampil = !!gambar;
    if (video) {
      const v = await coba(() => unduh(ambil, video, asal, MAKS - f.length)), webm = /\.webm$/.test(new URL(video).pathname);
      if (v !== "besar") { lampiran.push({ nama: "video-tjap-dua-koi." + (webm ? "webm" : "mp4"), tipe: webm ? "video/webm" : "video/mp4", isi: v }); ikut.video = "lampir"; }
    }
  } catch (e) { d.log?.("kirim-kenangan: berkas tidak terlampir, " + String((e as Error)?.message ?? e).replace(/[0-9a-f]{32}/g, "***").replace(/https?:\S+/g, "***").slice(0, 120)); }
  return { lampiran, ikut, gambar };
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
  const db = d.db(auth), p_sidik = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token + "\n" + email))), (x) => x.toString(16).padStart(2, "0")).join("");
  if (b?.cek === true) { // halaman bertanya hasil kiriman yang berjalan di belakang; tidak pernah mengirim
    const { data: s, error: e } = await db.rpc("booth_email_status", { p_token: token, p_sidik });
    return e ? jawab(req, { ok: false }, 503) : jawab(req, { ok: true, status: s?.status ?? "gagal", terlampir: s?.terlampir === true });
  }
  const { data: c, error } = await db.rpc("booth_email_mulai", { p_token: token, p_sidik, p_tamu: b?.hp === true }); // hp = tamu dari halaman QR
  if (error || !c) { d.log?.("kirim-kenangan: ditolak database"); return jawab(req, { ok: false, galat: "foto" }, 404); }
  if (c.aksi === "jalan") return jawab(req, { ok: true, status: "jalan" }); // foto + alamat yang sama masih dikirim: tidak dobel
  if (c.aksi === "sudah") return jawab(req, { ok: true, status: "terkirim", terlampir: c.terlampir === true });
  if (!c.boleh) return jawab(req, { ok: false, galat: "batas" }, 429);
  const selesai = async (p_ok: boolean, p_terlampir: boolean) => { for (let i = 0; i < 2; i++) try { if (!(await db.rpc("booth_email_selesai", { p_token: token, p_sidik, p_ok, p_terlampir })).error) return; } catch { /* dicoba sekali lagi */ } };
  const kerja = async (): Promise<Response> => { try {
    const { lampiran, ikut, gambar } = await berkas(d, db, token), surat = (i?: Ikut) => ({ dari: `${NAMA} <${d.env("GMAIL_USER")}>`, ke: email, ...isi(token, c.habis, b?.lang === "en", b?.tampil === true, i) });
    try { await d.kirim({ ...surat(ikut), lampiran, gambar }); }
    catch (err) { // hanya "terlalu besar" (552/523) yang diulang tanpa lampiran; galat lain bisa berarti suratnya sudah terkirim
      if (!lampiran.length || !/^SMTP (552|523)\b/.test(String((err as Error)?.message))) throw err;
      ikut.foto = false; await d.kirim(surat());
    }
    await selesai(true, ikut.foto);
    try { d.sesudah?.(); } catch { /* suratnya sudah sampai; penghapusan salinan diulang tiap jam */ }
    return jawab(req, { ok: true, terlampir: ikut.foto });
  } catch (err) {
    d.log?.("kirim-kenangan: gagal " + String((err as Error)?.message ?? err).replace(/[^\s@]+@[^\s@]+/g, "***@***").replace(/[0-9a-f]{32}/g, "***").slice(0, 200));
    await selesai(false, false);
    return jawab(req, { ok: false, galat: "kirim" }, 502);
  } };
  if (b?.antre === true && d.belakang) { d.belakang(kerja()); return jawab(req, { ok: true, status: "jalan" }); } // dijawab segera: Gmail butuh ±1 menit untuk berkas besar
  return await kerja(); // halaman lama yang masih tersimpan di HP
}
