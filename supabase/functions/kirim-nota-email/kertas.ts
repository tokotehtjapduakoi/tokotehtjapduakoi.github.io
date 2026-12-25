// Kertas nota email: digambar di server untuk tiap pembeli (pemilik 25 Des: "sebagus itu juga"). Tanpa Deno/npm supaya bisa diuji di Node.
// Jangan pakai atribut opacity biasa: tiap satu membuat lapisan sendiri dan menggandakan waktu gambar (1223 -> 779 ms). Pakai fill-/stroke-opacity.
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
const T = "#1F2A25", H = "#0E4D32", MR = "#B3262E", M = "#7A1F2B", E = "#C9A24B", K = "#FBF3DF", KN = "#F2D79A", TUA = "#0A3826", MUDA = "#1B7450", MU = "#5E5345", KU = "#F7DD9E", KY = "#8A5127";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lebar = (s: string, u: number, f = "i", ls = 0) => [...String(s)].reduce((a, c) => a + (L[f][c] ?? 600) * u / 1000 + ls, 0);
const muat = (s: string, u: number, w: number, f: string, ls = 0) => Math.min(u, u * w / lebar(s, u, f, ls));
function baris(s: string, u: number, w: number, f = "i") { const o = [""]; for (const k of String(s).split(/ (?![ML]\b)/)) { const c = (o[o.length - 1] + " " + k).trim(); if (lebar(c, u, f) <= w || !o[o.length - 1]) o[o.length - 1] = c; else o.push(k); } return o; }
const FN: Record<string, string> = { o: "Oswald", c: "Cinzel", s: "Kaushan Script", i: "Barlow Semi Condensed SemiBold" }, FW: Record<string, number> = { o: 700, c: 700, s: 400, i: 600 };
const t = (x: number, y: number, s: string, u: number, f = "i", w = T, a = "start", x2 = "") => `<text x="${x}" y="${y}" font-family="${FN[f]}" font-weight="${FW[f]}" font-size="${u}" fill="${w}" text-anchor="${a}" ${x2}>${esc(s)}</text>`;
const im = (n: string, x: number, y: number, w: number, h: number, r = 0, x2 = "") => `<image href="${G[n]}" x="${x}" y="${y}" width="${w}" height="${h}" ${r ? `transform="rotate(${r} ${x + w / 2} ${y + h / 2})"` : ""} ${x2}/>`;
const putus = (y: number, w = M) => `<path d="M110 ${y}H890" stroke="${w}" stroke-width="4" stroke-dasharray="4 11" stroke-linecap="round"/>`;
const centang = (x: number, y: number, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="-19" y="-19" width="38" height="38" rx="7" stroke="${MR}" stroke-width="5"/><path d="M-13 -2L-2 11L24 -25" stroke="${H}" stroke-width="9"/></g>`;
const judul = (y: number, s: string, u = 124, b = KN) => { const z = muat(s, u, 770, "o", 1); return `<g letter-spacing="1">${t(505, y + 6, s, z, "o", b, "middle")}${t(500, y, s, z, "o", MR, "middle")}</g>`; };
const lunas = (x: number, y: number) => `<g transform="translate(${x} ${y}) rotate(-10)" fill="none" stroke="${MR}"><rect x="-134" y="-62" width="268" height="124" rx="16" stroke-width="9"/><rect x="-119" y="-47" width="238" height="94" rx="9" stroke-width="3.500"/>${`<text x="0" y="27" font-family="Oswald" font-weight="700" font-size="72" letter-spacing="5" text-anchor="middle" fill="${MR}" stroke="none">LUNAS</text>`}</g>`;
const capKoi = (x: number, y: number, minum: boolean) => `<g transform="translate(${x} ${y}) rotate(9)" fill-opacity=".92" stroke-opacity=".92"><circle r="101" fill="none" stroke="${H}" stroke-width="6"/><circle r="70" fill="none" stroke="${H}" stroke-width="3"/><path id="ca" d="M-78 0A78 78 0 0 1 78 0" fill="none"/><path id="cb" d="M-91 0A91 91 0 0 0 91 0" fill="none"/>
<g font-family="Oswald" font-weight="700" font-size="23" fill="${H}" letter-spacing="3.500" text-anchor="middle"><text><textPath href="#ca" startOffset="50%">${minum ? "DITARIK DULU" : "TOKO TEH"}</textPath></text><text><textPath href="#cb" startOffset="50%">${minum ? "BARU DIMINUM" : "TJAP DUA KOI"}</textPath></text></g>
<path d="M-34 -30H34L25 44Q24 51 17 51H-17Q-24 51 -25 44Z" fill="${H}"/><path d="M-40 -42H40V-30H-40Z" fill="${H}"/><path d="M6 -42L20 -66" stroke="${H}" stroke-width="8" stroke-linecap="round"/><path d="M-22 6Q-11 -5 0 6T22 6" fill="none" stroke="${K}" stroke-width="6" stroke-linecap="round"/></g>`;
const noda = (x: number, y: number, r = 62) => `<g fill="none" stroke="#C98F4E" fill-opacity=".34" stroke-opacity=".34"><circle cx="${x}" cy="${y}" r="${r}" stroke-width="7"/><circle cx="${x + 3}" cy="${y + 2}" r="${r - 8}" stroke-width="2.500" stroke-dasharray="120 26 60 14"/></g><circle cx="${x + r + 16}" cy="${y + 30}" r="5" fill="#C98F4E" fill-opacity=".3" stroke-opacity=".3"/>`;
const tiket = (y: number, s: string) => `<g transform="translate(140 ${y}) scale(1.125)"><path d="M22 6H618a16 16 0 0 0 16 16V52a18 18 0 0 0 0 36V118a16 16 0 0 0-16 16H22A16 16 0 0 0 6 118V88a18 18 0 0 0 0-36V22A16 16 0 0 0 22 6Z" fill="${MR}" stroke="${E}" stroke-width="6"/><path d="M122 18V122" stroke="${K}" stroke-width="4" stroke-dasharray="9 9"/><g transform="translate(66 70) rotate(-9)"><rect x="-24" y="-33" width="48" height="66" rx="6" fill="${H}" stroke="${KN}" stroke-width="4"/><text y="16" font-family="Oswald" font-weight="700" font-size="44" fill="${KN}" text-anchor="middle">?</text></g><text x="374" y="90" font-family="Oswald" font-weight="700" font-size="${muat(s, 58, 460, "o", 2)}" letter-spacing="2" fill="#FFF6E0" text-anchor="middle">${esc(s)}</text></g>`;
const kartu = (x: number, y: number, r: number, k = 1, isi = "") => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><rect x="-118" y="-156" width="236" height="318" rx="18" fill="#000" fill-opacity=".25" stroke-opacity=".25" transform="translate(9 11)"/>${isi || `<clipPath id="kk"><rect x="-118" y="-157" width="236" height="315" rx="18"/></clipPath><image href="${G.kartu}" x="-118" y="-157" width="236" height="315" clip-path="url(#kk)"/>`}<rect x="-118" y="-157" width="236" height="315" rx="18" fill="none" stroke="${T}" stroke-width="5"/></g>`;
const rahasia = `<rect x="-118" y="-157" width="236" height="315" rx="18" fill="${TUA}"/><circle r="104" fill="#F1D48A" fill-opacity=".14" stroke-opacity=".14"/><circle r="74" fill="#F1D48A" fill-opacity=".18" stroke-opacity=".18"/><rect x="-104" y="-143" width="208" height="287" rx="11" fill="none" stroke="${E}" stroke-width="5"/><text y="62" font-family="Oswald" font-weight="700" font-size="180" fill="#F1D48A" text-anchor="middle">?</text>`;

const lampion = (x: number, y: number) => `<g transform="translate(${x} ${y})" stroke="${T}" stroke-width="3.500"><path d="M0 -46V-24M0 28V54" stroke="${E}"/><ellipse rx="33" ry="27" fill="${MR}"/><path d="M-13 -25Q-20 0 -13 25M13 -25Q20 0 13 25" fill="none" stroke="${E}" stroke-width="2.500"/><path d="M-14 -31H14V-23H-14ZM-14 23H14V31H-14Z" fill="${E}"/></g>`;
const selotip = (x: number, y: number, r: number) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-68" y="-21" width="136" height="42" fill="#F0B84E"/><path d="M-52 21L-36 -21M-22 21L-6 -21M8 21L24 -21M38 21L54 -21" stroke="${MR}" stroke-width="10" fill-opacity=".75" stroke-opacity=".75"/></g>`;
// foto pesanan pembeli: cup sebanyak dan sejenis yang ia beli, SIZE L lebih tinggi; lebih dari 5 cup = stiker "+n"
const foto = (y: number, cups: { c: string; besar: boolean }[], pesan: string) => {
  const n = Math.min(5, cups.length), jarak = n < 2 ? 0 : Math.min(172, 452 / (n - 1)), w0 = [0, 196, 184, 172, 160, 144][n];
  const isi = cups.slice(0, n).map((c, i) => { const w = c.besar ? w0 : w0 * .88, h = w * 249 / 170, x = (i - (n - 1) / 2) * jarak; return `<ellipse cx="${x}" cy="142" rx="${w * .43}" ry="11" fill="#3B1D0C" fill-opacity=".5" stroke-opacity=".5"/>` + im("cup-" + c.c, x - w / 2, 146 - h, w, h); }).join("");
  return `<g transform="translate(500 ${y + 262}) rotate(-2.200)"><rect x="-338" y="-248" width="676" height="496" rx="6" fill="#000" fill-opacity=".2" stroke-opacity=".2" transform="translate(12 14)"/><rect x="-338" y="-248" width="676" height="496" rx="6" fill="#FFFDF6" stroke="${T}" stroke-width="5"/>
<clipPath id="fo"><rect x="-308" y="-218" width="616" height="376"/></clipPath><g clip-path="url(#fo)"><rect x="-308" y="-218" width="616" height="376" fill="#E9AE4C"/><circle cy="20" r="250" fill="#F6CF7C"/><circle cy="30" r="170" fill="#FBE3A6"/>
<rect x="-308" y="104" width="616" height="60" fill="${KY}"/><path d="M-308 104H308" stroke="${T}" stroke-width="5"/><path d="M-308 134H308" stroke="#6B3C1A" stroke-width="3"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${-308 + i * 56} -222h56v52a28 24 0 0 1-56 0Z" fill="${i % 2 ? K : MR}" stroke="${T}" stroke-width="4"/>`).join("")}${n < 3 ? lampion(-256, -82) + lampion(256, -82) : ""}${isi}</g>
<rect x="-308" y="-218" width="616" height="376" fill="none" stroke="${T}" stroke-width="4"/>${t(0, 214, pesan, muat(pesan, 50, 590, "s"), "s", H, "middle")}${cups.length > n ? `<circle cx="292" cy="-104" r="48" fill="${H}" stroke="${KN}" stroke-width="5"/>` + t(292, -88, `+${cups.length - n}`, 50, "o", KN, "middle") : ""}${selotip(-318, -236, -40)}${selotip(318, -236, 40)}</g>`;
};
// barang tanpa gambar cup: kantong kertas, atau lembar foto untuk iPadBooth
const barang = (y: number, nama: string) => /booth|foto|struk/i.test(nama)
  ? `<g transform="translate(152 ${y}) rotate(-6)" stroke="${T}" stroke-width="4"><rect x="-27" y="-46" width="54" height="92" rx="4" fill="${H}"/><path d="M-18 -37H18V-13H-18ZM-18 -7H18V17H-18Z" fill="${KN}" stroke="none"/><path d="M-14 28H14M-14 36H6" stroke="${KN}"/></g>`
  : `<g transform="translate(152 ${y}) rotate(-4)" stroke="${T}" stroke-width="4" stroke-linejoin="round"><path d="M-33 -36L-22 -44L-11 -36L0 -44L11 -36L22 -44L33 -36V44H-33Z" fill="#D9A25A"/><circle cy="6" r="19" fill="${H}" stroke="none"/><path d="M-11 8Q-5 0 0 8T11 8" fill="none" stroke="${K}"/></g>`;

type Kertas = { nama: string; no: string; waktu: string; item: { qty: number; nama: string; opsi?: string; harga: number; cup?: string; gratis?: boolean }[]; potongan: number; total: number; tarikan: number; kalimat: string; cap: boolean; kode: string; sampai: string; pantun: string[]; rp: (n: number) => string };
export function gambarNota(n: Kertas) { // n: { nama, no, waktu, item[{qty,nama,opsi,harga,cup,gratis}], potongan, total, tarikan, kalimat, cap, kode, sampai, pantun[] }
  let y = 0, k = ""; const minum = n.item.some((l) => l.cup), jangkar: number[] = [], nm = String(n.nama || "").trim().toUpperCase(), sebut = nm.length > 11 ? nm.split(/\s+/)[0].slice(0, 14) : nm;
  // kepala toko
  k += `<path d="M96 84H904V214${Array.from({ length: 16 }, () => "q-25.250 34 -50.500 0").join("")}V84Z" fill="${H}" stroke="${T}" stroke-width="5" stroke-linejoin="round"/><path d="M112 98H888" stroke="${E}" stroke-width="4"/>${im("koi-terang", 116, 112, 178, 96, 6)}${im("koi-gelap", 712, 110, 176, 104, -4)}${t(504, 142, "TOKO TEH", 31, "c", K, "middle", 'letter-spacing="9"')}${t(501, 194, "TJAP DUA KOI", 47, "c", K, "middle", 'letter-spacing="3"')}`;
  y = 304; k += t(110, y, "NOTA PESANAN", 40, "o", M, "start", 'letter-spacing="3"') + t(890, y, "makasih, ya!", 47, "s", H, "end") + putus(y + 26);
  y += 158; k += judul(y, sebut ? `PESANAN ${sebut}` : "PESANAN KAMU") ; y += 128; k += judul(y, minum ? "SIAP DISERUPUT!" : "SUDAH LUNAS!");
  y += 60; k += t(500, y, `No. ${n.no}`, 37, "i", T, "middle") + t(500, y + 44, n.waktu, 37, "i", MU, "middle"); y += 84;
  // foto pesanan
  if (minum) {
    const nl = String(n.nama || "").trim().split(/\s+/)[0].slice(0, 14), panggil = nl && nl === nl.toUpperCase() ? nl[0] + nl.slice(1).toLowerCase() : nl;
    y -= 34; k += foto(y, n.item.flatMap((l) => l.cup ? Array.from({ length: Math.min(l.qty, 99) }, () => ({ c: l.cup!, besar: /SIZE L\b/.test(l.nama) })) : []), `${panggil ? "Punya " + panggil : "Punyamu"}, jangan ketuker!`); y += 560;
  }
  // pesanan
  for (const l of n.item) {
    const ket = l.gratis ? "gratis pakai voucher" : l.opsi ?? "", W = 385, brs = baris(l.nama, 48, W), tot = brs.length * 54 + (ket ? 42 : 0), h = Math.max(148, tot + 40), m = y + h / 2; k += putus(y, "#D9BE8E");
    k += l.cup ? `<circle cx="152" cy="${m}" r="56" fill="${KN}" fill-opacity=".6" stroke-opacity=".6"/>` + im("cup-" + l.cup, 109, m - 63, 86, 126, -3) : barang(m, l.nama);
    k += `<circle cx="224" cy="${m}" r="33" fill="${MR}" stroke="${T}" stroke-width="4"/>` + t(224, m + 14, `${l.qty}×`, muat(`${l.qty}×`, 38, 54, "o"), "o", "#FFF6E0", "middle");
    let yy = m - tot / 2 + 42; for (const b of brs) { k += t(274, yy, b, muat(b, 48, W, "i")); yy += 54; } if (ket) k += t(274, yy - 7, ket, muat(ket, 38, W, "i"), "i", MU);
    k += t(890, m + 17, l.gratis ? "Gratis" : n.rp(l.harga), muat(l.gratis ? "Gratis" : n.rp(l.harga), 49, 215, "o"), "o", T, "end"); y += h;
  }
  if (n.potongan) { k += putus(y, "#D9BE8E") + t(110, y + 58, "Potongan", 44, "i", MU) + t(890, y + 58, "−" + n.rp(n.potongan), 46, "o", MU, "end"); y += 88; }
  // total
  y += 6; k += `<path d="M96 ${y}H904V${y + 196}H96Z" fill="${KN}"/><path d="M96 ${y}H904M96 ${y + 196}H904" stroke="${T}" stroke-width="5"/>` + t(128, y + 60, "TOTAL", 40, "o", M, "start", 'letter-spacing="4"') + t(124, y + 163, n.rp(n.total), muat(n.rp(n.total), 112, 430, "o"), "o", H) + lunas(740, y + 98); y += 196;
  { y += 72; const c = minum ? ["Ditarik dulu, baru dituang", "Dituang pakai senyum", "Tinggal diminum"] : ["Pesanan dicatat", "Pembayaran beres", "Tinggal dinikmati"]; c.forEach((s, i) => { k += centang(140, y + i * 66) + t(188, y + 16 + i * 66, s, 44); }); k += capKoi(774, y + 64, minum); y += 200; }
  if (n.tarikan > 0) {
    jangkar.push(y); y += 26;
    y += 74; k += t(110, y, "BONUS NOTA INI", 40, "o", M, "start", 'letter-spacing="3"') + t(890, y, "jangan dibuang!", 45, "s", H, "end");
    y += 140; k += judul(y, "KOI MANA YANG", 116, K); y += 120; k += judul(y, "KAMU DAPAT?", 116, K);
    y += 236; k += kartu(290, y + 14, -11) + kartu(710, y + 14, 11) + kartu(500, y, 0, 1.12, rahasia) + `<g fill="${E}">${[[140, -90, 1], [862, -110, 1.200], [156, 150, .8], [850, 150, .9]].map(([a, b, s]) => `<path d="M0-24Q4-4 24 0Q4 4 0 24Q-4 4-24 0Q-4-4 0-24Z" transform="translate(${a} ${y + b}) scale(${s})"/>`).join("")}</g>`;
    y += 212; k += `<g transform="rotate(-2 500 ${y})"><rect x="250" y="${y - 44}" width="500" height="84" rx="12" fill="${H}" stroke="${T}" stroke-width="5"/>${t(500, y + 18, `${n.tarikan} TARIKAN KARTU`, 50, "o", KN, "middle", 'letter-spacing="2"')}</g>`; y += 98;
    for (const b of baris(n.kalimat, 43, 610)) { k += t(500, y, b, 43, "i", T, "middle"); y += 52; } if (n.cap) { k += t(500, y + 2, "Dapat juga 1 cap kunjungan", 43, "i", MR, "middle"); y += 54; }
    y += 2; k += tiket(y, "TARIK KARTU KOIMU"); y += 214; k += t(500, y, "KODE  " + n.kode, 50, "o", T, "middle", 'letter-spacing="3"') + (n.sampai ? t(500, y + 50, `Berlaku sampai ${n.sampai}`, 37, "i", MU, "middle") : ""); y += n.sampai ? 116 : 74;
  }
  if (!n.tarikan) y += 36;
  k += `<path d="M110 ${y}H420M580 ${y}H890" stroke="${M}" stroke-width="4" stroke-dasharray="4 11" stroke-linecap="round"/>` + im("bunga", 442, y - 40, 116, 71) + noda(862, y + 150, 46); y += 96; for (const b of n.pantun) { k += t(500, y, b, muat(b, 45, 740, "s"), "s", H, "middle"); y += 60; } y += 6;
  const HH = y, zg = (w: number) => Array.from({ length: 40 }, (_, i) => `l-${w / 40} ${i % 2 ? -20 : 20}`).join(""), Z = HH + 104;
  // kolam di kiri-kanan, koi berenang di bawah kertas
  let a = `<rect width="1000" height="${Z}" fill="#115238"/>`; for (let i = 0, q = 260; q < Z; q += 430, i++) a += `<g fill="none" stroke="#5E9A78" stroke-width="3" fill-opacity=".5" stroke-opacity=".5"><ellipse cx="${i % 2 ? 985 : 15}" cy="${q}" rx="120" ry="52"/><ellipse cx="${i % 2 ? 985 : 15}" cy="${q}" rx="210" ry="92"/><ellipse cx="${i % 2 ? 985 : 15}" cy="${q}" rx="300" ry="132"/></g>`;
  const lembar = (x: number, b: number, w: string) => { const p = `<path d="M${x} -40H${1000 - x}V${b}${zg(1000 - 2 * x)}Z"`; return `${p} transform="translate(10 14)" fill-opacity=".3" stroke-opacity=".3"/>${p} fill="${w}" stroke="${T}" stroke-width="5" stroke-linejoin="round"/>`; };
  const kertas = jangkar.length ? lembar(72, HH, KU) + lembar(82, jangkar[0], K) : lembar(80, HH, K);
  const om = (dx: number, yy: number, c: string, e = 0) => `<path d="M${-100 + dx} 0${"q25 -29 50 0t50 0".repeat(12)}V-140H-140Z" transform="translate(0 ${yy})" fill="${c}"/>${e ? `<path d="M${-100 + dx} 0${"q25 -29 50 0t50 0".repeat(12)}" transform="translate(0 ${yy})" fill="none" stroke="#E0BE6E" stroke-width="4"/>` : ""}`;
  let atas = om(25, 44, MUDA, 1) + om(0, 18, TUA) + im("daun", -40, 6, 170, 78) + im("daun", 850, 40, 190, 87) + im("bunga", 838, 6, 126, 77);
  for (let i = 0, q = 800; q < Z - 200; q += 620, i++) atas += i % 2 ? im("daun", -60, q, 160, 73, -8) + im("bunga", -8, q - 26, 92, 56) : im("daun", 896, q, 170, 78, 10);
  for (let i = 0, q = 470; q < Z - 260; q += 620, i++) atas += i % 2 ? im("koi-gelap", 884, q, 148, 87, 78) : im("koi-terang", -32, q, 148, 80, -78);
  const pensil = minum ? `<g transform="translate(946 ${jangkar[0] ? jangkar[0] - 330 : HH - 420}) rotate(6)" stroke="${T}" stroke-width="4" stroke-linejoin="round"><path d="M-14 0H14V190L0 226L-14 190Z" fill="#E9B65A"/><path d="M-14 190L0 226L14 190Q0 180 -14 190Z" fill="${K}"/><path d="M-14 0V-30Q0 -42 14 -30V0Z" fill="${MR}"/><path d="M0 4V184" stroke-width="3"/></g>` : "";
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${Z}" width="880" height="${Math.round(Z * .88)}">${a}${kertas}${k}${atas}${pensil}${`<path d="M-100 0${"q25 -29 50 0t50 0".repeat(12)}V80H-140Z" transform="translate(0 ${Z - 18})" fill="${TUA}"/>`}</svg>`, tinggi: Z };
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
