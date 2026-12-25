// Email dengan satu gambar PNG tempelan (cid) lewat SMTP Gmail. denomailer terlalu lambat untuk gambar (base64 per 75 huruf).
// Pola sama dengan kirim-kenangan/surat.ts. Tanpa Deno/npm supaya bisa diuji di Node.
import { Buffer } from "node:buffer";
export type Sambungan = { read: (b: Uint8Array) => Promise<number | null>; write: (b: Uint8Array) => Promise<number>; close: () => void };
export type SuratGambar = { dari: string; ke: string; subjek: string; html: string; text: string; gambar: Uint8Array; cid: string };
const b64 = (b: Uint8Array | string) => Buffer.from(b as Uint8Array).toString("base64").replace(/.{76}(?=.)/g, "$&\r\n");
const kepalaAman = (s: string) => /^[\x20-\x7e]*$/.test(s) ? s : `=?utf-8?B?${Buffer.from(s).toString("base64")}?=`;

export function susun(m: SuratGambar, kini = new Date(), acak = crypto.randomUUID()) {
  if (/[\r\n]/.test(m.dari + m.ke + m.subjek + m.cid)) throw new Error("kepala surat tidak sah");
  const A = "gambar-" + acak, B = "isi-" + acak, bag = (tipe: string, isi: Uint8Array | string, x = "") => `Content-Type: ${tipe}\r\nContent-Transfer-Encoding: base64\r\n${x}\r\n${b64(isi)}\r\n`;
  return `From: ${m.dari}\r\nTo: ${m.ke}\r\nSubject: ${kepalaAman(m.subjek)}\r\nDate: ${kini.toUTCString().replace("GMT", "+0000")}\r\nMessage-ID: <${acak}@koi.dkandco.id>\r\nMIME-Version: 1.0\r\n` +
    `Content-Type: multipart/related; type="multipart/alternative"; boundary="${A}"\r\n\r\n--${A}\r\nContent-Type: multipart/alternative; boundary="${B}"\r\n\r\n` +
    `--${B}\r\n${bag("text/plain; charset=utf-8", m.text)}--${B}\r\n${bag("text/html; charset=utf-8", m.html)}--${B}--\r\n` +
    `--${A}\r\n${bag('image/png; name="nota.png"', m.gambar, `Content-ID: <${m.cid}>\r\nContent-Disposition: inline; filename="nota.png"\r\n`)}--${A}--\r\n`;
}

export async function kirimSmtp(c: Sambungan, akun: { user: string; sandi: string }, m: SuratGambar) {
  if (/[<>\s]/.test(m.ke + akun.user)) throw new Error("alamat tidak sah");
  const surat = susun(m), enc = new TextEncoder(), dec = new TextDecoder(), buf = new Uint8Array(4096);
  let sisa = "";
  const tulis = async (s: string) => { let b = enc.encode(s); while (b.length) b = b.subarray(await c.write(b)); };
  const jawab = async (mau: number) => {
    for (;;) {
      const x = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/.exec(sisa);
      if (x) { const isi = x[0].trim(); sisa = sisa.slice(x[0].length); if (+x[1] !== mau) throw new Error("SMTP " + isi.split("\n").pop()); return; }
      const n = await c.read(buf); if (!n) throw new Error("SMTP terputus"); sisa += dec.decode(buf.subarray(0, n));
    }
  };
  const suruh = async (s: string, mau: number) => { await tulis(s + "\r\n"); await jawab(mau); };
  const b = (s: string) => Buffer.from(s).toString("base64");
  await jawab(220); await suruh("EHLO koi.dkandco.id", 250);
  await suruh("AUTH LOGIN", 334); await suruh(b(akun.user), 334); await suruh(b(akun.sandi), 235);
  await suruh(`MAIL FROM:<${akun.user}>`, 250); await suruh(`RCPT TO:<${m.ke}>`, 250); await suruh("DATA", 354);
  await tulis(surat); await suruh(".", 250);
  await tulis("QUIT\r\n").catch(() => {});
}
