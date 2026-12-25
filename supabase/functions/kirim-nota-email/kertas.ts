// Kertas nota email: digambar di server untuk tiap pembeli (pemilik 25 Des: "sebagus itu juga"). Tanpa Deno/npm supaya bisa diuji di Node.
// Satuan 1000 = lebar email. Teks dari database: hanya huruf yang ada di font, lalu di-escape.
import { HURUF, LEBAR as L, PNG } from "./kertas-aset.ts";
import { dataNota, esc as escH, GAMBAR, kepala, pantun, rupiah, type Baris } from "./inti.ts";
export const huruf = () => HURUF.map((h) => Uint8Array.from(atob(h), (c) => c.charCodeAt(0)));
export const CID = "kertas-nota@koi.dkandco.id";
export const MAKS_BARIS = 12; // nota lebih panjang memakai desain teks: gambar terlalu berat untuk batas CPU server
// Supabase mematikan mesin setelah 2 detik CPU, dan satu mesin melayani beberapa panggilan cron. Ukuran server 25 Des:
// mesin gambar +-200 ms, nota 2 baris 455-667 ms; nota 12 baris +-1,5x (diukur di laptop). Sisanya untuk sambungan & SMTP.
export const cukupJatah = (terpakaiMs: number, baris: number) => terpakaiMs + 400 + 50 * baris <= 1300;
const G = Object.fromEntries(Object.entries(PNG).map(([k, v]) => [k, "data:image/png;base64," + v]));
const aman = (s: unknown) => [...String(s ?? "").replace(/\s+/g, " ")].filter((c) => L.i[c] !== undefined && L.o[c] !== undefined).join("").trim();
const T = "#1F2A25", H = "#0E4D32", MR = "#B3262E", M = "#7A1F2B", E = "#C9A24B", K = "#FBF3DF", KN = "#F2D79A", TUA = "#0A3826", MUDA = "#1B7450", MU = "#5E5345";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lebar = (s: string, u: number, f = "i", ls = 0) => [...String(s)].reduce((a, c) => a + (L[f][c] ?? 600) * u / 1000 + ls, 0);
const muat = (s: string, u: number, w: number, f: string, ls = 0) => Math.min(u, u * w / lebar(s, u, f, ls));
function baris(s: string, u: number, w: number, f = "i") { const o = [""]; for (const k of String(s).split(/ (?![ML]\b)/)) { const c = (o[o.length - 1] + " " + k).trim(); if (lebar(c, u, f) <= w || !o[o.length - 1]) o[o.length - 1] = c; else o.push(k); } return o; }
const FN: Record<string, string> = { o: "Oswald", c: "Cinzel", s: "Kaushan Script", i: "Barlow Semi Condensed SemiBold" }, FW: Record<string, number> = { o: 700, c: 700, s: 400, i: 600 };
const t = (x: number, y: number, s: string, u: number, f = "i", w = T, a = "start", x2 = "") => `<text x="${x}" y="${y}" font-family="${FN[f]}" font-weight="${FW[f]}" font-size="${u}" fill="${w}" text-anchor="${a}" ${x2}>${esc(s)}</text>`;
const im = (n: string, x: number, y: number, w: number, h: number, r = 0, x2 = "") => `<image href="${G[n]}" x="${x}" y="${y}" width="${w}" height="${h}" ${r ? `transform="rotate(${r} ${x + w / 2} ${y + h / 2})"` : ""} ${x2}/>`;
const putus = (y: number, w = M) => `<path d="M110 ${y}H890" stroke="${w}" stroke-width="4" stroke-dasharray="4 11" stroke-linecap="round"/>`;
const centang = (x: number, y: number, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="-19" y="-19" width="38" height="38" rx="7" stroke="${MR}" stroke-width="5"/><path d="M-13 -2L-2 11L24 -25" stroke="${H}" stroke-width="9"/></g>`;
const judul = (y: number, s: string, u = 124) => { const z = muat(s, u, 770, "o", 1); return `<g letter-spacing="1">${t(505, y + 6, s, z, "o", KN, "middle")}${t(500, y, s, z, "o", MR, "middle")}</g>`; };
const lunas = (x: number, y: number) => `<g transform="translate(${x} ${y}) rotate(-10)" fill="none" stroke="${MR}"><rect x="-134" y="-62" width="268" height="124" rx="16" stroke-width="9"/><rect x="-119" y="-47" width="238" height="94" rx="9" stroke-width="3.500"/>${`<text x="0" y="27" font-family="Oswald" font-weight="700" font-size="72" letter-spacing="5" text-anchor="middle" fill="${MR}" stroke="none">LUNAS</text>`}</g>`;
const capKoi = (x: number, y: number, minum: boolean) => `<g transform="translate(${x} ${y}) rotate(9)" opacity=".92"><circle r="101" fill="none" stroke="${H}" stroke-width="6"/><circle r="70" fill="none" stroke="${H}" stroke-width="3"/><path id="ca" d="M-78 0A78 78 0 0 1 78 0" fill="none"/><path id="cb" d="M-91 0A91 91 0 0 0 91 0" fill="none"/>
<g font-family="Oswald" font-weight="700" font-size="23" fill="${H}" letter-spacing="3.500" text-anchor="middle"><text><textPath href="#ca" startOffset="50%">${minum ? "DITARIK DULU" : "TOKO TEH"}</textPath></text><text><textPath href="#cb" startOffset="50%">${minum ? "BARU DIMINUM" : "TJAP DUA KOI"}</textPath></text></g>
<path d="M-34 -30H34L25 44Q24 51 17 51H-17Q-24 51 -25 44Z" fill="${H}"/><path d="M-40 -42H40V-30H-40Z" fill="${H}"/><path d="M6 -42L20 -66" stroke="${H}" stroke-width="8" stroke-linecap="round"/><path d="M-22 6Q-11 -5 0 6T22 6" fill="none" stroke="${K}" stroke-width="6" stroke-linecap="round"/></g>`;
const noda = (x: number, y: number, r = 62) => `<g fill="none" stroke="#C98F4E" opacity=".34"><circle cx="${x}" cy="${y}" r="${r}" stroke-width="7"/><circle cx="${x + 3}" cy="${y + 2}" r="${r - 8}" stroke-width="2.500" stroke-dasharray="120 26 60 14"/></g><circle cx="${x + r + 16}" cy="${y + 30}" r="5" fill="#C98F4E" opacity=".3"/>`;
const tiket = (y: number, s: string) => `<g transform="translate(140 ${y}) scale(1.125)"><path d="M22 6H618a16 16 0 0 0 16 16V52a18 18 0 0 0 0 36V118a16 16 0 0 0-16 16H22A16 16 0 0 0 6 118V88a18 18 0 0 0 0-36V22A16 16 0 0 0 22 6Z" fill="${MR}" stroke="${E}" stroke-width="6"/><path d="M122 18V122" stroke="${K}" stroke-width="4" stroke-dasharray="9 9"/><g transform="translate(66 70) rotate(-9)"><rect x="-24" y="-33" width="48" height="66" rx="6" fill="${H}" stroke="${KN}" stroke-width="4"/><text y="16" font-family="Oswald" font-weight="700" font-size="44" fill="${KN}" text-anchor="middle">?</text></g><text x="374" y="90" font-family="Oswald" font-weight="700" font-size="${muat(s, 58, 460, "o", 2)}" letter-spacing="2" fill="#FFF6E0" text-anchor="middle">${esc(s)}</text></g>`;
const kartu = (x: number, y: number, r: number, k = 1, isi = "") => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><rect x="-118" y="-156" width="236" height="318" rx="18" fill="#000" opacity=".25" transform="translate(9 11)"/>${isi || `<clipPath id="kk"><rect x="-118" y="-157" width="236" height="315" rx="18"/></clipPath><image href="${G.kartu}" x="-118" y="-157" width="236" height="315" clip-path="url(#kk)"/>`}<rect x="-118" y="-157" width="236" height="315" rx="18" fill="none" stroke="${T}" stroke-width="5"/></g>`;
const rahasia = `<rect x="-118" y="-157" width="236" height="315" rx="18" fill="${TUA}"/><circle r="104" fill="#F1D48A" opacity=".14"/><circle r="74" fill="#F1D48A" opacity=".18"/><rect x="-104" y="-143" width="208" height="287" rx="11" fill="none" stroke="${E}" stroke-width="5"/><text y="62" font-family="Oswald" font-weight="700" font-size="180" fill="#F1D48A" text-anchor="middle">?</text>`;

type Kertas = { nama: string; no: string; waktu: string; item: { qty: number; nama: string; opsi?: string; harga: number; cup?: string; gratis?: boolean }[]; potongan: number; total: number; tarikan: number; kalimat: string; cap: boolean; kode: string; sampai: string; pantun: string[]; rp: (n: number) => string };
export function gambarNota(n: Kertas) { // n: { nama, no, waktu, item[{qty,nama,opsi,harga,cup,gratis}], potongan, total, tarikan, kalimat, cap, kode, sampai, pantun[] }
  let y = 0, k = ""; const minum = n.item.some((l) => l.cup), jangkar: number[] = [], nm = String(n.nama || "").trim().toUpperCase(), sebut = nm.length > 11 ? nm.split(/\s+/)[0].slice(0, 14) : nm;
  // kepala toko
  k += `<path d="M96 84H904V214${Array.from({ length: 16 }, () => "q-25.250 34 -50.500 0").join("")}V84Z" fill="${H}" stroke="${T}" stroke-width="5" stroke-linejoin="round"/><path d="M112 98H888" stroke="${E}" stroke-width="4"/>${im("koi-terang", 116, 112, 178, 96, 6)}${im("koi-gelap", 712, 110, 176, 104, -4)}${t(504, 142, "TOKO TEH", 31, "c", K, "middle", 'letter-spacing="9"')}${t(501, 194, "TJAP DUA KOI", 47, "c", K, "middle", 'letter-spacing="3"')}`;
  y = 304; k += t(110, y, "NOTA PESANAN", 40, "o", M, "start", 'letter-spacing="3"') + t(890, y, "makasih, ya!", 47, "s", H, "end") + putus(y + 26);
  y += 158; k += noda(172, y + 96) + judul(y, sebut ? `PESANAN ${sebut}` : "PESANAN KAMU") ; y += 128; k += judul(y, minum ? "SIAP DISERUPUT!" : "SUDAH LUNAS!");
  y += 60; k += t(500, y, `No. ${n.no}`, 37, "i", T, "middle") + t(500, y + 44, n.waktu, 37, "i", MU, "middle"); y += 84;
  // pesanan
  for (const l of n.item) {
    const ket = l.gratis ? "gratis pakai voucher" : l.opsi ?? "", brs = baris(l.nama, 50, l.cup ? 345 : 520), h = l.cup ? 262 : 60 + brs.length * 54 + (l.opsi || l.gratis ? 42 : 0), x = l.cup ? 300 : 206; k += putus(y, "#D9BE8E");
    const m = y + h / 2; if (l.cup) { k += `<ellipse cx="190" cy="${m + 104}" rx="82" ry="13" fill="#7A4B22" opacity=".25"/><circle cx="190" cy="${m + 4}" r="102" fill="${KN}" opacity=".55"/>` + im("cup-" + l.cup, 114, m - 114, 152, 222, -3); }
    const bx = l.cup ? 262 : 146, by = l.cup ? m - 78 : m; k += `<circle cx="${bx}" cy="${by}" r="38" fill="${MR}" stroke="${T}" stroke-width="4"/>` + t(bx, by + 16, `${l.qty}×`, muat(`${l.qty}×`, 43, 62, "o"), "o", "#FFF6E0", "middle");
    const tot = brs.length * 54 + (l.opsi || l.gratis ? 42 : 0); let yy = m - tot / 2 + 43; for (const b of brs) { k += t(x + 18, yy, b, muat(b, 50, l.cup ? 345 : 520, "i")); yy += 54; } if (l.opsi || l.gratis) k += t(x + 18, yy - 7, ket, muat(ket, 38, l.cup ? 345 : 520, "i"), "i", MU);
    k += t(890, m + 17, l.gratis ? "Gratis" : n.rp(l.harga), 49, "o", T, "end"); y += h;
  }
  if (n.potongan) { k += putus(y, "#D9BE8E") + t(110, y + 58, "Potongan", 44, "i", MU) + t(890, y + 58, "−" + n.rp(n.potongan), 46, "o", MU, "end"); y += 88; }
  // total
  y += 6; k += `<path d="M96 ${y}H904V${y + 196}H96Z" fill="${KN}"/><path d="M96 ${y}H904M96 ${y + 196}H904" stroke="${T}" stroke-width="5"/>` + t(128, y + 60, "TOTAL", 40, "o", M, "start", 'letter-spacing="4"') + t(124, y + 163, n.rp(n.total), muat(n.rp(n.total), 112, 430, "o"), "o", H) + lunas(740, y + 98); y += 196;
  { y += 72; const c = minum ? ["Ditarik dulu, baru dituang", "Dituang pakai senyum", "Tinggal diminum"] : ["Pesanan dicatat", "Pembayaran beres", "Tinggal dinikmati"]; c.forEach((s, i) => { k += centang(140, y + i * 66) + t(188, y + 16 + i * 66, s, 44); }); k += capKoi(774, y + 64, minum); y += 200; }
  if (n.tarikan > 0) {
    k += `<path d="M80 ${y}H920" stroke="${M}" stroke-width="5" stroke-dasharray="18 14"/><g fill="#115238"><circle cx="80" cy="${y}" r="26"/><circle cx="920" cy="${y}" r="26"/></g><g fill="none" stroke="${T}" stroke-width="5"><path d="M80 ${y - 26}A26 26 0 0 1 80 ${y + 26}"/><path d="M920 ${y - 26}A26 26 0 0 0 920 ${y + 26}"/></g>`; jangkar.push(y);
    y += 74; k += t(110, y, "BONUS NOTA INI", 40, "o", M, "start", 'letter-spacing="3"') + t(890, y, "jangan dibuang!", 45, "s", H, "end");
    y += 140; k += judul(y, "KOI MANA YANG", 116); y += 120; k += judul(y, "KAMU DAPAT?", 116);
    y += 236; k += kartu(290, y + 14, -11) + kartu(710, y + 14, 11) + kartu(500, y, 0, 1.12, rahasia) + `<g fill="${E}">${[[140, -90, 1], [862, -110, 1.200], [156, 150, .8], [850, 150, .9]].map(([a, b, s]) => `<path d="M0-24Q4-4 24 0Q4 4 0 24Q-4 4-24 0Q-4-4 0-24Z" transform="translate(${a} ${y + b}) scale(${s})"/>`).join("")}</g>`;
    y += 212; k += `<g transform="rotate(-2 500 ${y})"><rect x="250" y="${y - 44}" width="500" height="84" rx="12" fill="${H}" stroke="${T}" stroke-width="5"/>${t(500, y + 18, `${n.tarikan} TARIKAN KARTU`, 50, "o", KN, "middle", 'letter-spacing="2"')}</g>`; y += 98;
    for (const b of baris(n.kalimat, 43, 610)) { k += t(500, y, b, 43, "i", T, "middle"); y += 52; } if (n.cap) { k += t(500, y + 2, "Dapat juga 1 cap kunjungan", 43, "i", MR, "middle"); y += 54; }
    y += 2; k += tiket(y, "TARIK KARTU KOIMU"); y += 214; k += t(500, y, "KODE  " + n.kode, 50, "o", T, "middle", 'letter-spacing="3"') + (n.sampai ? t(500, y + 50, `Berlaku sampai ${n.sampai}`, 37, "i", MU, "middle") : ""); y += n.sampai ? 92 : 44;
  }
  k += putus(y); y += 74; for (const b of n.pantun) { k += t(500, y, b, muat(b, 45, 740, "s"), "s", H, "middle"); y += 60; } y += 6;
  const HH = y, gg = Array.from({ length: 40 }, (_, i) => `l-21 ${i % 2 ? -20 : 20}`).join(""), Z = HH + 104;
  // kolam di kiri-kanan, koi berenang di bawah kertas
  let a = `<rect width="1000" height="${Z}" fill="#115238"/>`; for (let i = 0, q = 260; q < Z; q += 430, i++) a += `<g fill="none" stroke="#5E9A78" stroke-width="3" opacity=".5"><ellipse cx="${i % 2 ? 985 : 15}" cy="${q}" rx="120" ry="52"/><ellipse cx="${i % 2 ? 985 : 15}" cy="${q}" rx="210" ry="92"/><ellipse cx="${i % 2 ? 985 : 15}" cy="${q}" rx="300" ry="132"/></g>`;
  const kertas = `<path d="M80 -40H920V${HH}${gg}Z"`;
  const om = (dx: number, yy: number, c: string, e = 0) => `<path d="M${-100 + dx} 0${"q25 -29 50 0t50 0".repeat(12)}V-140H-140Z" transform="translate(0 ${yy})" fill="${c}"/>${e ? `<path d="M${-100 + dx} 0${"q25 -29 50 0t50 0".repeat(12)}" transform="translate(0 ${yy})" fill="none" stroke="#E0BE6E" stroke-width="4"/>` : ""}`;
  let atas = om(25, 44, MUDA, 1) + om(0, 18, TUA) + im("daun", -40, 6, 170, 78) + im("daun", 850, 40, 190, 87) + im("bunga", 838, 6, 126, 77);
  for (let i = 0, q = 800; q < Z - 200; q += 620, i++) atas += i % 2 ? im("daun", -60, q, 160, 73, -8) + im("bunga", -8, q - 26, 92, 56) : im("daun", 896, q, 170, 78, 10);
  for (let i = 0, q = 470; q < Z - 260; q += 620, i++) atas += i % 2 ? im("koi-gelap", 874, q, 186, 110, 84) : im("koi-terang", -58, q, 186, 100, -84);
  const pensil = minum ? `<g transform="translate(946 ${jangkar[0] ? jangkar[0] - 330 : HH - 420}) rotate(6)" stroke="${T}" stroke-width="4" stroke-linejoin="round"><path d="M-14 0H14V190L0 226L-14 190Z" fill="#E9B65A"/><path d="M-14 190L0 226L14 190Q0 180 -14 190Z" fill="${K}"/><path d="M-14 0V-30Q0 -42 14 -30V0Z" fill="${MR}"/><path d="M0 4V184" stroke-width="3"/></g>` : "";
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${Z}" width="880" height="${Math.round(Z * .88)}">${a}${kertas} transform="translate(12 14)" opacity=".3"/>${kertas} fill="${K}" stroke="${T}" stroke-width="5" stroke-linejoin="round"/>${k}${atas}${pensil}${`<path d="M-100 0${"q25 -29 50 0t50 0".repeat(12)}V80H-140Z" transform="translate(0 ${Z - 18})" fill="${TUA}"/>`}</svg>`, tinggi: Z };
}

// SVG kertas dari baris nota; null = pakai desain teks (nota terlalu panjang atau tanpa barang)
export function svgKertas(b: Baris) {
  const d = dataNota(b);
  if (!d.it.length || d.it.length > MAKS_BARIS) return null;
  return gambarNota({ nama: aman(b.nama), no: aman(b.no), waktu: aman(d.wkt), rp: rupiah, potongan: Math.max(0, d.pot), total: b.total, tarikan: d.tarikan,
    item: d.it.map((l) => ({ qty: Math.max(1, Math.floor(Number(l.qty) || 1)), nama: aman(l.nama) || "Pesanan", opsi: aman(l.opsi), harga: l.j, gratis: l.gratis, cup: l.cup ? l.cup.slice(6, -4) : "" })),
    kalimat: aman(d.kalimat), cap: !!b.cap, kode: d.kode, sampai: aman(d.hb), pantun: pantun(b.no) });
}

// HTML email: pembuka, kertas (gambar tempelan), penutup. Kode, total, dan tautan tetap teks hidup supaya terbaca tanpa gambar dan bisa disalin.
export function htmlKertas(b: Baris) {
  const d = dataNota(b), S = "-apple-system,'Helvetica Neue',Roboto,Arial,sans-serif", H = "#115238";
  const g = (src: string, alt: string, st = "") => `<img src="${src}" width="440" alt="${escH(alt)}" border="0" style="display:block;width:100%;max-width:440px;height:auto;border:0;font:16px/24px ${S};color:#FBF3DF;text-align:center;${st}">`;
  const r = (isi: string) => `<tr><td bgcolor="${H}" align="center" style="background:${H};line-height:0;font-size:0">${isi}</td></tr>`;
  const alt = `Nota ${b.no}. ${d.it.map((l) => `${l.qty}x ${l.nama} ${rupiah(l.j)}`).join(", ")}. Total ${rupiah(b.total)}, lunas.${d.tarikan > 0 ? ` Dapat ${d.tarikan} tarikan kartu koi.` : ""}`;
  return kepala("#EFE5CE", d.pra) + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#EFE5CE" style="background:#EFE5CE"><tr><td align="center" style="padding:0 0 24px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:440px">
${r(g(GAMBAR + d.pembuka, "Toko Teh Tjap Dua Koi. Terima kasih!"))}
${r(`<a href="${escH(d.url)}" style="display:block;text-decoration:none">${g("cid:" + CID, alt)}</a>`)}
${r(g(GAMBAR + "n-tutup.jpg", "Sampai ketemu lagi!"))}
<tr><td align="center" style="padding:20px 18px 0;font:16px/25px ${S};color:#2B2118"><a href="${escH(d.url)}" style="font-weight:bold;color:#0E4D32">${d.tarikan > 0 ? "Tarik kartu koimu" : "Lihat nota online"}</a>${d.tarikan > 0 ? `<br>Kode <b style="letter-spacing:1px">${d.kode}</b>` : ""}</td></tr>
<tr><td align="center" style="padding:14px 18px 0;font:14px/21px ${S};color:#6B5A48">Mahakam Lampion Garden, Samarinda<br>WhatsApp 0856-0929-9888</td></tr>
<tr><td align="center" style="padding:14px 18px 0;font:12px/18px ${S};color:#6B5A48">Kamu menerima email ini karena memberikan alamat email di kasir untuk menerima nota. Bukan email promosi.</td></tr>
</table></td></tr></table></body></html>`;
}
