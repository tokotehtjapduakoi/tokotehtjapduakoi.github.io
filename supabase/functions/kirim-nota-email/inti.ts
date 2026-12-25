// Inti Edge Function "kirim-nota-email" (Kasir Tahap 34). Tanpa Deno/npm supaya bisa diuji di Node dengan SMTP & database
// palsu (_uji/test_kirim_nota_email.mjs). Satu pintu: POST dengan header x-cron-secret (pg_cron tiap menit).
// Urutan (pemilik 25 Des, supaya nota tidak masuk spam): 1) Resend dari nota@dkandco.id bila RESEND_API_KEY ada, 2) SMTP Gmail
// (index.ts menyuntikkan d.kirim), 3) WA lewat kasir (bukan di sini). Tanpa RESEND_API_KEY: Gmail saja, seperti sebelumnya.
// Jeda antar-email supaya akun tidak ditandai spam.
// Gagal tertutup: tanpa Gmail (GMAIL_USER + GMAIL_APP_PASSWORD) dan tanpa RESEND_API_KEY -> 503; rahasia cron salah -> 401. Semua teks dari database di-escape;
// tautan nota dibangun di sini dari kode klaim yang sudah divalidasi. Log tanpa sandi atau alamat lengkap.

import { Buffer } from "node:buffer";

export type Db = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
export type Surat = { dari: string; ke: string; subjek: string; html: string; text: string; gambar?: Uint8Array; cid?: string };
export type Deps = { env: (k: string) => string; db: () => Db; kirim: (m: Surat) => Promise<void>;
  kertas?: (b: Baris) => Promise<{ html: string; gambar: Uint8Array; cid: string } | null>; fetch?: typeof fetch;
  tidur?: (ms: number) => Promise<void>; selesai?: () => Promise<void>; log?: (s: string) => void };
type Item = { qty: number; item: string; varian: string; opsi?: string; harga: number; gratis?: boolean };
export type Baris = { id: number; email: string; kode: string; no: string; total: number; at?: string; nama?: string; baris?: Item[];
  tarikan?: number; sampai?: string | null; cap?: boolean; hadiah?: { poin: number; nama: string } | null }; // Tahap 35 (boleh tidak ada)

const adaGmail = (d: Deps) => !!(d.env("GMAIL_USER") && d.env("GMAIL_APP_PASSWORD"));
const adaResend = (d: Deps) => !!(d.env("RESEND_API_KEY") && d.fetch);
const RESEND = "https://api.resend.com/emails";
const DARI_RESEND = "Toko Teh Tjap Dua Koi <nota@dkandco.id>";
export const JEDA_MS = 1500;
const NOTA = "https://koi.dkandco.id/nota/?kode=";
export const GAMBAR = "https://koi.dkandco.id/assets/email/";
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

// nama menu di katalog ditulis HURUF BESAR; di email: huruf awal kata saja
const judul = (s: string) => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : s;
const bulat = (n: unknown) => Math.max(0, Math.floor(Number(n) || 0));

// gambar minuman sesuai pesanan; menu lain (roti, booth, hadiah) tanpa gambar
const gambarCup = (m: string) => /milo/i.test(m) ? "minum-milo-teh-tarik.png" : /matcha/i.test(m) ? "minum-matcha-teh-tarik.png"
  : /houjicha|hojicha/i.test(m) ? "minum-houjicha-teh-tarik.png" : /teh tarik/i.test(m) ? "minum-teh-tarik.png" : "";
const URUT = ["teh-tarik", "milo-teh-tarik", "matcha-teh-tarik", "houjicha-teh-tarik"]; // urutan nama berkas pembuka dua cup
// pantun penutup: bergiliran menurut nomor nota, jadi kiriman ulang nota yang sama memakai pantun yang sama
export const PANTUN = [
  ["Ke Mahakam naik perahu,", "singgah sebentar beli teh tarik.", "Senang sekali bertemu kamu,", "besok lusa mampir balik."],
  ["Burung enggang terbang ke hulu,", "hinggap sebentar di dahan meranti.", "Habiskan dulu teh tarikmu,", "lain hari kita jumpa lagi."],
  ["Lampion merah di tepi taman,", "koi berenang berkejar-kejaran.", "Makasih sudah jadi teman,", "semoga harimu penuh senyuman."],
  ["Sore-sore keliling taman,", "lihat koi di bawah jembatan.", "Kalau tehnya terasa nyaman,", "ajak kawan datang bergantian."],
  ["Es berdenting di dalam gelas,", "diaduk pelan sampai rata.", "Semoga rezekimu makin deras,", "terima kasih sudah percaya."],
  ["Jalan-jalan di hari Minggu,", "duduk santai di bawah lampu.", "Kursi kosong masih menunggu,", "kapan mampir ke karavanku?"],
];
export const pantun = (no: string) => PANTUN[[...String(no)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PANTUN.length];

export function dataNota(b: Baris) {
  const it = (b.baris ?? []).map((l) => ({ ...l, nama: ukuran(`${judul(String(l.item ?? ""))} ${l.varian ?? ""}`.trim()), j: l.gratis ? 0 : l.harga * l.qty, cup: gambarCup(String(l.item ?? "")) }));
  const tarikan = bulat(b.tarikan), h = b.hadiah && bulat(b.hadiah.poin) > 0 && b.hadiah.nama ? b.hadiah : null;
  const kode = kodeTampil(b.kode);
  let hb = "";
  if (b.sampai && !isNaN(Date.parse(b.sampai))) {
    const t = new Date(b.sampai), z = { timeZone: "Asia/Makassar" } as const;
    hb = t.toLocaleDateString("id-ID", { ...z, weekday: "long", day: "numeric", month: "short" }) + " pukul " + t.toLocaleTimeString("id-ID", { ...z, hour: "2-digit", minute: "2-digit" });
  }
  // kartu paling rendah bernilai 1 poin, jadi tarikan >= poin hadiah = pasti cukup
  const kalimat = !h ? "Tiap kartu ada poinnya." : tarikan >= bulat(h.poin) ? `Poinmu pasti cukup untuk ${ukuran(h.nama)}. Tarik kartunya sekarang.`
    : `Tiap kartu ada poinnya. Kumpulkan ${bulat(h.poin)} poin, tukar jadi ${ukuran(h.nama)}.`;
  // pembuka: satu cup, atau dua cup bila pesanannya campur (dua jenis pertama di nota); tanpa minuman = teh tarik
  const jenis = [...new Set(it.map((l) => l.cup).filter(Boolean))].slice(0, 2).map((c) => c.slice(6, -4)).sort((a, b) => URUT.indexOf(a) - URUT.indexOf(b));
  const pembuka = `pembuka-${jenis.join("_") || "teh-tarik"}.gif`;
  return { it, pembuka, tarikan, kode, hb, kalimat, url: NOTA + kode, wkt: waktu(b.at), pot: it.reduce((a, l) => a + l.j, 0) - b.total,
    pra: `Total ${rupiah(b.total)}, lunas. ${tarikan > 0 ? `Nota ini dapat ${tarikan} tarikan kartu koi.` : "Terima kasih sudah mampir."}` };
}

// Desain "Kolam Dua Koi" (pemilik 19 Des: ramai, bergerak, tanpa maskot). Susunan tabel + CSS inline. Bagian hijau = gambar,
// supaya tidak dibalik warnanya oleh mode gelap Gmail iPhone; semua teks ada di latar terang yang aman dibalik.
const TB = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
const img = (f: string, w: number | string, h: number, alt: string, st = "") => `<img src="${GAMBAR}${f}" width="${w}" height="${h}" alt="${esc(alt)}" border="0" style="display:block;border:0;${st}">`;
export const kepala = (bg: string, pra: string) => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"></head>
<body style="margin:0;padding:0;background:${bg}"><div style="display:none;max-height:0;overflow:hidden;font-size:1px;color:${bg}">${esc(pra)}</div>`;
function htmlNota(b: Baris, d: ReturnType<typeof dataNota>) {
  const F = "Georgia,'Noto Serif',serif", S = "-apple-system,'Helvetica Neue',Roboto,Arial,sans-serif",ink='#2B2118',mu='#6B5A48',P='#FFFBF1',ln='#DCCDAF',HJ='#0E4D32',KR='#F5E7C6'
  const gbr = (f: string, alt: string, st = "") => `<img src="${GAMBAR}${f}" width="440" alt="${esc(alt)}" border="0" style="display:block;width:100%;max-width:440px;height:auto;border:0;${st}">`
  const adaCup = d.it.some((l) => l.cup);
  // tepi air tembus pandang: kertas di bawahnya warna CSS, jadi tetap menyambung saat Gmail membalik warna di mode gelap
  const air = (f: string) => `<tr><td bgcolor="${P}" style="background:${P};line-height:0;font-size:0">${gbr(f, '')}</td></tr>`;
  const row = (l: ReturnType<typeof dataNota>["it"][number], i: number) => { const t=i?`border-top:1px dashed ${ln};`:'';return `<tr><td valign="middle" width="${adaCup ? 62 : 0}" style="padding:10px 0;${t}">${l.cup ? img(l.cup, 48, 70, '') : ''}</td><td valign="middle" style="padding:12px 10px 12px 0;${t}font:16px/22px ${S};color:${ink};word-break:break-word"><b style="color:#B3262E">${esc(l.qty)}×</b> ${esc(l.nama).replace(/SIZE ([ML])\b/g, 'SIZE&nbsp;$1')}${l.opsi?`<br><span style="font-size:14px;color:${mu}">${esc(l.opsi)}</span>`:''}${l.gratis?`<br><span style="font-size:14px;color:${mu}">gratis pakai voucher</span>`:''}</td><td valign="middle" align="right" style="padding:12px 0;${t}font:16px/22px ${S};color:${ink};white-space:nowrap">${rupiah(l.j)}</td></tr>`}
  return kepala('#EFE5CE', d.pra) + `
<table ${TB} width="100%" bgcolor="#EFE5CE" style="background:#EFE5CE"><tr><td align="center" style="padding:0 0 24px">
<table ${TB} width="100%" style="max-width:440px">
<tr><td bgcolor="${HJ}" align="center" style="background:${HJ}">${gbr(d.pembuka,'Toko Teh Tjap Dua Koi. Terima kasih!',`font:bold 24px/34px ${F};color:#F6EFDF;text-align:center`)}</td></tr>
${air('n-air-turun.png')}
<tr><td bgcolor="${P}" align="center" style="background:${P};padding:2px 20px 14px;font:bold 22px/29px ${F};color:${HJ};word-break:break-word">${!b.nama?'Ini nota pesananmu':b.nama.length>12?`${esc(b.nama)}<br>Ini nota pesananmu`:`${esc(b.nama)}, ini nota pesananmu`}</td></tr>
<tr><td bgcolor="${P}" style="background:${P};padding:0 20px 10px"><table ${TB} width="100%"><tr><td style="font:14px/20px ${S};color:${mu};white-space:nowrap">No. <b style="color:${ink}">${esc(b.no)}</b></td><td align="right" style="font:14px/20px ${S};color:${mu}">${esc(d.wkt)}</td></tr></table></td></tr>
<tr><td bgcolor="${P}" style="background:${P};padding:0 20px"><table ${TB} width="100%" style="border-top:2px solid ${HJ}">${d.it.map(row).join('')}${d.pot>0?`<tr><td colspan="2" style="padding:12px 0;border-top:1px dashed ${ln};font:16px/22px ${S};color:${mu}">Potongan</td><td align="right" style="padding:12px 0;border-top:1px dashed ${ln};font:16px/22px ${S};color:${mu}">−${rupiah(d.pot)}</td></tr>`:''}</table></td></tr>
<tr><td bgcolor="${P}" style="background:${P};padding:4px 12px 20px"><table ${TB} width="100%" bgcolor="${KR}" style="background:${KR};border-radius:12px"><tr>
<td valign="middle" style="padding:12px 0 14px 10px"><span style="font:15px/20px ${S};color:${mu}">Total</span><br><span style="font:bold 30px/36px ${S};letter-spacing:-.5px;color:${HJ};white-space:nowrap">${rupiah(b.total)}</span></td>
<td valign="middle" align="right" width="126" style="padding:8px 6px 8px 0">${img('cap.png',122,66,'LUNAS',`font:bold 20px/26px ${S};color:#B3262E`)}</td></tr></table></td></tr>
${d.tarikan > 0 ? `${air('n-air-naik.png')}<tr><td bgcolor="${HJ}" style="background:${HJ}">${gbr('f-kartu.gif','Kartu koi tertutup. Koi mana yang kamu dapat?',`font:15px/22px ${S};color:#F6EFDF;text-align:center`)}</td></tr>${air('n-air-turun.png')}
<tr><td bgcolor="${P}" align="center" style="background:${P};padding:0 20px 26px">
<p style="margin:0;font:bold 21px/29px ${F};color:${HJ}">Koi mana yang kamu dapat?</p>
<p style="margin:8px 0 0;font:bold 17px/24px ${S};color:#B3262E">${d.tarikan} tarikan kartu koi menunggumu</p>
<p style="margin:8px 0 18px;font:16px/24px ${S};color:${ink}">${esc(d.kalimat)}${b.cap ? '<br><b style="color:#B3262E">+ 1 cap kunjungan</b> (maksimal 1 sehari)' : ''}</p>
<a href="${esc(d.url)}" style="display:block;background:#B3262E;border-radius:14px;text-decoration:none">${gbr('f-tombol.png','Tarik kartu koimu',`max-width:400px;border-radius:14px;font:bold 18px/54px ${S};color:#FFFFFF;text-align:center`)}</a>
<p style="margin:14px 0 0;font:14px/21px ${S};color:${mu}">Kode <b style="color:${ink};letter-spacing:1px">${d.kode}</b>${d.hb ? `<br>Berlaku sampai ${esc(d.hb)}` : ''}</p></td></tr>`:
`<tr><td bgcolor="${P}" align="center" style="background:${P};padding:20px 20px 26px"><a href="${esc(d.url)}" style="font:bold 16px/22px ${S};color:${HJ}">Lihat nota online</a></td></tr>`}
<tr><td bgcolor="${P}" align="center" style="background:${P};padding:0 20px 24px"><table ${TB} width="100%"><tr><td align="center" style="border-top:1px dashed ${ln};padding:22px 0 0;font:italic 18px/29px ${F};color:${HJ}">${pantun(b.no).map(esc).join('<br>')}</td></tr></table></td></tr>
${air('n-air-naik.png')}
<tr><td bgcolor="${HJ}" align="center" style="background:${HJ}">${gbr('n-tutup.jpg','Sampai ketemu lagi!',`font:bold 20px/40px ${F};color:#F6EFDF;text-align:center`)}</td></tr>
<tr><td align="center" style="padding:20px 18px 0;font:14px/21px ${S};color:${mu}">Mahakam Lampion Garden, Samarinda<br>WhatsApp 0856-0929-9888</td></tr>
<tr><td align="center" style="padding:14px 18px 0;font:12px/18px ${S};color:${mu}">Kamu menerima email ini karena memberikan alamat email di kasir untuk menerima nota. Bukan email promosi.</td></tr>
</table></td></tr></table></body></html>`
}

export function isiEmail(b: Baris) {
  if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/.test(b.kode)) throw new Error("kode tidak valid");
  const d = dataNota(b);
  // nomor nota di judul: tanpa itu Gmail menumpuk dua nota dengan total sama jadi satu percakapan
  const subjek = `Nota ${rupiah(b.total)} dari Tjap Dua Koi${d.tarikan > 0 ? `, dapat ${d.tarikan} kartu koi` : ""} (${b.no})`;
  const text = [`Toko Teh Tjap Dua Koi - Nota ${b.no}`, ...d.it.map((l) => `${l.qty}x ${l.nama}${l.opsi ? ` (${l.opsi})` : ""}${l.gratis ? " (voucher)" : ""}  ${rupiah(l.j)}`),
    ...(d.pot > 0 ? [`Potongan -${rupiah(d.pot)}`] : []), `Total ${rupiah(b.total)}, lunas`, "",
    d.tarikan > 0 ? `Kamu dapat ${d.tarikan} tarikan kartu koi. Buka nota & tarik kartunya: ${d.url}` : `Lihat nota online: ${d.url}`,
    ...(d.tarikan > 0 && d.hb ? [`Kode berlaku sampai ${d.hb}.`] : []), "", ...pantun(b.no), "", "Mahakam Lampion Garden, Samarinda. WhatsApp 0856-0929-9888.",
    "Kamu menerima email ini karena memberikan alamat email di kasir untuk menerima nota. Bukan email promosi."].join("\n");
  return { subjek, html: htmlNota(b, d), text };
}

// SMTP: kode 4xx = sementara (diulang); 5.4.5 = kuota harian Gmail (diulang besok); 535/534 = sandi salah (gagal);
// 5xx lain = alamat ditolak (gagal); tanpa kode = jaringan/TLS putus (diulang).
export function golongkan(pesan: string) {
  const kode = /\b([45])\d\d\b/.exec(pesan)?.[1];
  if (/5\.4\.5|daily (user )?sending (quota|limit)/i.test(pesan)) return true;
  if (!kode) return true;
  return kode === "4";
}

// ragu = tidak jelas terkirim atau tidak: jangan pindah jalur, ulangi jalur yang sama
type Hasil = { ok: boolean; msg: string | null; galat: string | null; ulang: boolean; ragu?: boolean };
type Kertas = Awaited<ReturnType<NonNullable<Deps["kertas"]>>>;

async function lewatGmail(b: Baris, e: ReturnType<typeof isiEmail>, k: Kertas, d: Deps): Promise<Hasil> {
  try {
    const dari = `${(d.env("EMAIL_FROM") || NAMA).replace(/[<>"\r\n]/g, "")} <${d.env("GMAIL_USER")}>`;
    await d.kirim({ dari, ke: b.email, subjek: e.subjek, html: e.html, text: e.text, ...k });
    return { ok: true, msg: k ? "gmail-kertas" : "gmail", galat: null, ulang: false };
  } catch (err) {
    const m = String((err as Error)?.message ?? err);
    return { ok: false, msg: null, galat: "gmail: " + bersih(m, d.env("GMAIL_APP_PASSWORD")), ulang: golongkan(m) };
  }
}

// Jawaban 4xx = pasti tidak terkirim, aman pindah ke Gmail (kuota habis, domain belum diverifikasi, kunci salah).
// Timeout, jaringan putus, atau 5xx = ragu: nota diulang lewat Resend dengan Idempotency-Key yang sama (berlaku 24 jam).
export async function lewatResend(b: Baris, e: ReturnType<typeof isiEmail>, k: Kertas, d: Deps): Promise<Hasil> {
  const kunci = d.env("RESEND_API_KEY"), balas = d.env("GMAIL_USER"); // nota@dkandco.id belum punya kotak masuk
  try {
    const r = await d.fetch!(RESEND, {
      method: "POST",
      headers: { authorization: `Bearer ${kunci}`, "content-type": "application/json", "idempotency-key": `nota-${b.id}` },
      body: JSON.stringify({ from: d.env("EMAIL_FROM_RESEND") || DARI_RESEND, to: [b.email], ...(balas && { reply_to: balas }), subject: e.subjek,
        html: k?.html ?? e.html, text: e.text,
        ...(k && { attachments: [{ filename: "nota.png", content: Buffer.from(k.gambar).toString("base64"), content_type: "image/png", content_id: k.cid }] }) }),
      signal: AbortSignal.timeout(15000),
    });
    const isi = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, msg: (k ? "resend:kertas:" : "resend:") + String(isi?.id ?? "").slice(0, 100), galat: null, ulang: false };
    // kunci nota ini sudah pernah diterima dengan isi lain (mis. dulu bergambar, sekarang teks): jangan kirim dua kali
    if (r.status === 409 && isi?.name === "invalid_idempotent_request") return { ok: true, msg: "resend:sudah-diterima", galat: null, ulang: false };
    const ragu = r.status === 409 || r.status >= 500;
    return { ok: false, msg: null, galat: "resend: " + bersih(`${r.status} ${isi?.name ?? ""} ${isi?.message ?? ""}`.trim(), kunci), ulang: ragu || r.status === 429, ragu };
  } catch (err) {
    return { ok: false, msg: null, galat: "resend: jaringan " + ((err as Error)?.name ?? "galat"), ulang: true, ragu: true };
  }
}

async function kirimSatu(b: Baris, d: Deps): Promise<Hasil> {
  let e: ReturnType<typeof isiEmail>;
  try { e = isiEmail(b); } catch { return { ok: false, msg: null, galat: "kode tidak valid", ulang: false }; }
  // kertas bergambar hanya hiasan: gagal atau jatah habis -> desain teks, nota tetap terkirim
  let k: Kertas = null;
  try { k = await d.kertas?.(b) ?? null; } catch (err) { d.log?.(`nota ${b.no}: kertas gagal (${(err as Error)?.name ?? "galat"}), pakai desain teks`); }
  let r: Hasil | null = null;
  if (adaResend(d)) { r = await lewatResend(b, e, k, d); if (r.ok || r.ragu || !adaGmail(d)) return r; }
  const g = await lewatGmail(b, e, k, d);
  if (g.ok || !r) return g;
  // keduanya gagal: diulang bila salah satunya sementara; galat keduanya dicatat
  return { ok: false, msg: null, galat: `${r.galat} | ${g.galat}`.slice(0, 300), ulang: g.ulang || r.ulang };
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
      // shortcut: Resend tidak menjawab -> sisa antrean dilepas dan diambil lagi 10 menit kemudian (taken_at), supaya
      // panggilan ini tidak menunggu 20 x 15 detik; kirim hitungan percobaan dari database bila ini sering terjadi.
      if (r.ragu) break;
    }
  } finally { await d.selesai?.(); }
  d.log?.(`kirim-nota-email: ${hasil.kirim} terkirim, ${hasil.ulang} diulang, ${hasil.gagal} gagal${hasil.alasan ? ", " + hasil.alasan : ""}`);
  return json(hasil);
}
