// Inti "laporan-pemilik": email laporan tutup toko, harian, dan bulanan untuk pemilik. Tanpa Deno/npm supaya bisa diuji di Node.
// Judul tidak memuat rupiah (terlihat di layar kunci HP). Alamat dan angka tidak masuk log. Semua teks dari database di-escape.
import { EMAIL, type Db, type Surat } from "../kirim-kenangan/inti.ts";
type Hal = { n: number; rp: number; biasa: number | null; tanda: boolean; per: { nama: string; n: number }[] };
export type Isi = { omzet: number; notas: number; lalu: number; bayar: { name: string; count: number; total: number }[]; laris: { item: string; variant: string; qty: number }[];
  kode?: string; kontrol: null | { tanda: number; batal: Hal; laci: Hal; ulang: Hal; gratis: Hal; diskon: Hal }; tutup: { at: string; oleh: string } | null; belanja: { nama: string; hari: number | null; beli: number; kemasan: string }[] };
export type Baris = { id: string; email: string; jenis: "tutup" | "harian" | "bulanan" | "kode" | "masuk"; tanggal: string; isi: Isi & Partial<Masuk> };
export type Masuk = { nama: string; hp: string; hp_baru: boolean; jam: string; luar: boolean };
export type Deps = { env: (k: string) => string; db: () => Db; kirim: (m: Surat) => Promise<void>; log?: (s: string) => void };
const NAMA = "Toko Teh Tjap Dua Koi", BUKA = "https://koi.dkandco.id/kolam/admin/#beranda", G = "https://koi.dkandco.id/assets/email/";
const polos = (s: unknown) => String(s ?? "").replace(/[\p{C}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
const esc = (s: unknown) => polos(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const rp = (n: unknown) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID"), angka = (n: unknown) => Number(n).toLocaleString("id-ID", { maximumFractionDigits: 1 });
const tgl = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...o }).format(new Date(d + "T00:00:00Z"));
const jam = (t: string) => new Date(new Date(t).getTime() + 8 * 36e5).toISOString().slice(11, 16).replace(":", ".");
const siapa = (h: Hal) => h.per.slice(0, 3).map((p) => `${polos(p.nama) || "tanpa nama"} ${p.n}`).join(", ");

/** Yang di luar kebiasaan saja: [judul, keterangan, nilai]. */
export function perluDicek(k: Isi["kontrol"]): [string, string, string][] {
  if (!k) return [];
  const L: [string, string, string][] = [];
  if (k.batal.tanda) L.push(["Nota dibatalkan", `${siapa(k.batal)} · ${rp(k.batal.rp)}`, `${k.batal.n} nota`]);
  if (k.laci.tanda) L.push(["Laci kurang", siapa(k.laci), rp(k.laci.rp)]);
  if (k.ulang.tanda) L.push(["Struk dicetak ulang", siapa(k.ulang), `${k.ulang.n} kali`]);
  if (k.gratis.tanda) L.push(["Hadiah dan gratis", `${k.gratis.n} porsi, biasanya ${rp(k.gratis.biasa)}`, rp(k.gratis.rp)]);
  if (k.diskon.tanda) L.push(["Diskon", `${k.diskon.n} nota, biasanya ${rp(k.diskon.biasa)}`, rp(k.diskon.rp)]);
  return L;
}

export function surat(b: Baris): { subjek: string; text: string; html: string } {
  if (b.jenis === "kode") { // surat bukti alamat: tanpa angka uang apa pun
    const k = polos(b.isi.kode), t = "Ketik kode ini di Admin Koi, Beranda, Kontrol uang. Berlaku 30 menit. Kalau kamu tidak merasa memintanya, abaikan saja email ini.";
    return { subjek: "Kode penerima laporan Koi", text: `${k}\n\n${t}`, html: `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:32px 20px;background:#F6EFDF;font-family:Arial,Helvetica,sans-serif;color:#1F2A25;text-align:center"><p style="margin:0 0 14px;font-size:36px;font-weight:bold;letter-spacing:6px">${esc(k)}</p><p style="margin:0 auto;max-width:360px;font-size:16px;line-height:1.5">${t}</p></body></html>` };
  }
  if (b.jenis === "masuk") { // karyawan minta masuk Kasir: jam WITA, tombol ke tab Setujui
    const m = b.isi, nama = polos(m.nama) || "Karyawan", tanda = [m.luar ? "di luar jadwal" : "", m.hp_baru ? "HP baru" : ""].filter(Boolean).join(", "), url = "https://koi.dkandco.id/kasir/?dari=admin#setujui";
    return { subjek: `${nama} mau masuk Kasir${tanda && ", " + tanda}`, text: `${nama} minta masuk Kasir jam ${jam(m.jam ?? "")}${tanda && ` (${tanda})`}.\nHP: ${polos(m.hp)}\n\nSetujui atau tolak: ${url}`,
      html: `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:28px 20px;background:#F6EFDF;font-family:Arial,Helvetica,sans-serif;color:#1F2A25;text-align:center"><img src="${G}laporan-karavan.png" alt="" width="220" style="width:220px;max-width:70%;height:auto;background:#1D2344;border-radius:14px;padding:12px 12px 0"><h1 style="margin:16px 0 4px;font:bold 24px/1.25 Georgia,serif">${esc(nama)} mau masuk</h1><p style="margin:0;font-size:32px;font-weight:bold">${esc(jam(m.jam ?? ""))}</p>${tanda ? `<p style="margin:6px 0 0;font-size:16px;font-weight:bold;color:#B3262E">${esc(tanda)}</p>` : ""}<p style="margin:6px 0 18px;font-size:15px;color:#56615B">${esc(m.hp)}</p><a href="${url}" style="display:block;max-width:320px;margin:0 auto;background:#0E4D32;color:#FFFDF7;border-radius:12px;padding:15px;font-size:17px;font-weight:bold;text-decoration:none">Buka Setujui</a></body></html>` };
  }
  const x = b.isi, C = perluDicek(x.kontrol), bulan = b.jenis === "bulanan";
  const hari = tgl(b.tanggal, { weekday: "long" }), kapan = bulan ? tgl(b.tanggal, { month: "long", year: "numeric" }) : tgl(b.tanggal, { weekday: "long", day: "numeric", month: "long" });
  const cek = C.length ? `${C.length} hal perlu dicek` : x.kontrol ? "semua wajar" : "";
  const subjek = b.jenis === "tutup" ? `Koi sudah tutup${cek && ", " + cek}` : `Laporan Koi ${kapan}${cek && ", " + cek}`;
  const judul = b.jenis === "tutup" ? "Selamat istirahat" : bulan ? `Bulan ${kapan}` : "Selamat pagi";
  const sub = bulan ? "Rekap satu bulan" : kapan + (x.tutup ? ` · tutup ${jam(x.tutup.at)}${polos(x.tutup.oleh) ? " oleh " + polos(x.tutup.oleh) : ""}` : "");
  const banding = Number(x.lalu) > 0 ? ` · ${bulan ? "bulan sebelumnya" : hari + " lalu"} ${rp(x.lalu)}` : "";
  const uang = bulan ? "Omzet" : b.jenis === "tutup" ? "Hari ini" : "Kemarin";
  const bayar = x.bayar.slice(0, 4).map((m): [string, string, string] => [m.name, `${m.count} nota`, rp(m.total)]);
  const laris = x.laris.map((l, i): [string, string, string] => [`${i + 1}. ${polos([l.item, l.variant].filter(Boolean).join(" "))}`, "", `${angka(l.qty)} porsi`]);
  const beli = x.belanja.map((l): [string, string, string] => [l.nama, l.hari == null ? "di bawah batas" : l.hari <= 0 ? "habis" : `cukup ${angka(l.hari)} hari`, `${angka(l.beli)} ${polos(l.kemasan)}`]);
  const teks = (j: string, L: [string, string, string][]) => L.length ? `\n${j}\n${L.map(([a, k, n]) => `- ${polos(a)}${k ? ` (${k})` : ""}: ${n}`).join("\n")}\n` : "";
  const baris = (L: [string, string, string][], merah = false) => L.map(([a, k, n], i) => `<tr><td class="g" style="padding:11px 0;${i ? "border-top:1px solid #DCCFB4;" : ""}"><b class="t" style="font-size:16px;color:${merah ? "#B3262E" : "#1F2A25"}">${esc(a)}</b>${k ? `<br><span class="k" style="font-size:14px;color:#56615B">${esc(k)}</span>` : ""}</td><td class="t g" align="right" valign="top" style="padding:11px 0 11px 10px;${i ? "border-top:1px solid #DCCFB4;" : ""}white-space:nowrap;font-size:16px;font-weight:bold;color:#1F2A25">${esc(n)}</td></tr>`).join("");
  const kotak = (j: string, dalam: string) => `<tr><td style="padding:0 16px 14px"><table role="presentation" class="p" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFDF7;border:2px solid #1F2A25;border-radius:14px"><tr><td style="padding:16px"><h2 class="t" style="margin:0 0 6px;font:bold 18px/1.25 Georgia,serif;color:#1F2A25;border-left:7px solid #7A1F2B;padding-left:9px">${j}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dalam}</table></td></tr></table></td></tr>`;
  return { subjek,
    text: `${judul}\n${sub}\n\n${uang}: ${rp(x.omzet)} (${x.notas} nota${banding})\n${teks("Cara bayar", bayar)}${C.length ? teks("Perlu dicek", C) : !x.kontrol ? "" : "\nTidak ada yang di luar kebiasaan.\n"}${teks("Paling laku", bulan ? laris : [])}${teks("Beli besok", beli)}\nBuka Beranda: ${BUKA}\n\nLaporan ini hanya untuk pemilik. Mematikannya: Admin, Beranda, Kontrol uang.`,
    html: `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>@media (prefers-color-scheme:dark){.b{background:#0B1F16!important}.p{background:#132B20!important;border-color:#000!important}.t{color:#F3ECDB!important}.k{color:#B5C2B9!important}.u{color:#E2C15A!important}.g{border-color:#2A4437!important}}</style></head>
<body class="b" style="margin:0;padding:0;background:#F6EFDF;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px">Buka untuk melihat rinciannya.</div>
<table role="presentation" class="b" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EFDF"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td align="center" style="background:#1D2344;padding:20px 16px 0"><h1 style="margin:0 0 4px;font:bold 24px/1.2 Georgia,serif;color:#FFF8E8">${esc(judul)}</h1><p style="margin:0 0 8px;font-size:15px;line-height:1.4;color:#F0E6CF">${esc(sub)}</p><img src="${G}laporan-karavan.png" alt="" width="260" style="display:block;width:260px;max-width:80%;height:auto;border:0"></td></tr>
<tr><td style="height:16px;font-size:0;line-height:0">&nbsp;</td></tr>
${kotak(uang, `<tr><td colspan="2" style="padding:6px 0 10px"><span class="u" style="font-size:34px;line-height:1.1;font-weight:bold;color:#0E4D32">${rp(x.omzet)}</span><br><span class="k" style="font-size:15px;color:#56615B">${angka(x.notas)} nota${banding}</span></td></tr>${baris(bayar)}`)}
${C.length ? kotak("Perlu dicek", baris(C, true)) : !x.kontrol ? "" : `<tr><td class="k" align="center" style="padding:0 16px 16px;font-size:15px;color:#56615B">Tidak ada yang di luar kebiasaan.</td></tr>`}
${bulan && laris.length ? kotak("Paling laku", baris(laris)) : ""}${beli.length ? kotak("Beli besok", baris(beli)) : ""}
<tr><td align="center" style="padding:4px 16px 18px"><a href="${BUKA}" style="display:block;background:#0E4D32;color:#FFFDF7;border:2px solid #1F2A25;border-radius:12px;padding:14px;font-size:17px;font-weight:bold;text-decoration:none">Buka Beranda</a></td></tr>
<tr><td class="k" align="center" style="padding:0 20px 26px;font-size:13px;line-height:1.5;color:#56615B">Hanya untuk pemilik. Mematikannya: Admin, Beranda, Kontrol uang.</td></tr>
</table></td></tr></table></body></html>` };
}
// Salinan di "Terkirim" Gmail toko disapu booth-bersih (omzet tidak tertinggal di sana). Pemilik yang akunnya Gmail toko itu sendiri: jangan ditandai, nanti laporannya ikut terhapus.
const kotakSurat = (e: string) => { const [n, d] = e.trim().toLowerCase().split("@"); return /^(gmail|googlemail)\.com$/.test(d ?? "") ? n.split("+")[0].replace(/\./g, "") : `${n}@${d}`; };
const sama = (a: string, b: string) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

export async function handle(req: Request, d: Deps): Promise<Response> {
  const jawab = (o: unknown, status = 200) => Response.json(o, { status, headers: { "cache-control": "no-store" } });
  if (req.method !== "POST") return jawab({ ok: false }, 405);
  const db = d.db(), hdr = req.headers.get("x-cron-secret") ?? ""; let boleh = false; // rahasia cron yang sama dengan kirim-nota-email
  if (d.env("WA_CRON_SECRET")) boleh = sama(hdr, d.env("WA_CRON_SECRET"));
  else if (/^[0-9a-f]{64}$/.test(hdr)) { const { data, error } = await db.rpc("pos_wa_cron_cek", { p_secret: hdr }); boleh = !error && data === true; }
  if (!boleh) return jawab({ ok: false }, 401);
  if (!d.env("GMAIL_USER") || !d.env("GMAIL_APP_PASSWORD")) return jawab({ ok: false }, 503);
  const { data, error } = await db.rpc("keu_laporan_ambil", { p_max: 5 });
  if (error) { d.log?.("laporan-pemilik: antrean tidak terbaca"); return jawab({ ok: false }, 503); }
  let terkirim = 0, gagal = 0;
  const m = await db.rpc("pos_masuk_kabar_ambil", { p_max: 5 }); // belum dipasang di database: dilewati
  for (const b of [...(m.error ? [] : m.data ?? []), ...(data ?? [])] as Baris[]) {
    let ok = false; const ke = String(b.email ?? "").trim().toLowerCase();
    try { if (!EMAIL.test(ke)) throw new Error("alamat"); await d.kirim({ dari: `"${NAMA}" <${d.env("GMAIL_USER")}>`, ke, simpan: kotakSurat(ke) === kotakSurat(d.env("GMAIL_USER")), ...surat(b) }); ok = true; terkirim++; }
    catch (e) { gagal++; d.log?.("laporan-pemilik: gagal, " + String((e as Error)?.message ?? e).replace(/\S+@\S+/g, "***").slice(0, 100)); }
    await db.rpc(b.jenis === "masuk" ? "pos_masuk_kabar_hasil" : "keu_laporan_hasil", { p_id: b.id, p_ok: ok });
  }
  return jawab({ ok: true, terkirim, gagal });
}
