// Email dengan lampiran lewat SMTP. Dipakai menggantikan denomailer: denomailer mengirim base64 per 75 huruf (±190 ribu tulisan untuk 14 MB),
// terlalu berat untuk batas CPU 2 detik Edge Function. Tanpa Deno/npm supaya bisa diuji di Node.
import { Buffer } from "node:buffer";
import type { Surat } from "./inti.ts";
import { CID } from "./inti.ts";
import { KEPALA, TANDA } from "./kotak.ts";
export type Sambungan = { read: (b: Uint8Array) => Promise<number | null>; write: (b: Uint8Array) => Promise<number>; close: () => void };

const b64 = (b: Uint8Array) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64").replace(/.{76}(?=.)/g, "$&\r\n");
const teks = (s: string) => b64(new TextEncoder().encode(s));
const judul = (s: string) => /^[\x20-\x7e]*$/.test(s) ? s : `=?utf-8?B?${Buffer.from(s).toString("base64")}?=`;
const POTONG = 57 * 8192; // kelipatan 57 bita = baris base64 76 huruf pas

// Isi email dipecah supaya berkas 14 MB tidak pernah ada dua kali di memori. Semua bagian base64: tidak ada baris yang diawali titik.
export function* susun(m: Surat, kini = new Date(), acak = crypto.randomUUID()) {
  if (/[\r\n]/.test(m.dari + m.ke + m.subjek)) throw new Error("kepala surat tidak sah");
  const A = "campur-" + acak, B = "isi-" + acak, C = "gambar-" + acak;
  yield `From: ${m.dari}\r\nTo: ${m.ke}\r\nSubject: ${judul(m.subjek)}\r\nDate: ${kini.toUTCString().replace("GMT", "+0000")}\r\nMessage-ID: <${acak}@koi.dkandco.id>\r\n${m.simpan ? "" : `${KEPALA}: ${TANDA}\r\n`}MIME-Version: 1.0\r\n` +
    `Content-Type: multipart/mixed; boundary="${A}"\r\n\r\n--${A}\r\n${m.gambar ? `Content-Type: multipart/related; type="multipart/alternative"; boundary="${C}"\r\n\r\n--${C}\r\n` : ""}Content-Type: multipart/alternative; boundary="${B}"\r\n\r\n` +
    `--${B}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${teks(m.text)}\r\n` +
    `--${B}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${teks(m.html)}\r\n--${B}--\r\n`;
  if (m.gambar) yield `--${C}\r\nContent-Type: image/jpeg\r\nContent-ID: <${CID}>\r\nContent-Disposition: inline\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(m.gambar)}\r\n--${C}--\r\n`; // tampil di isi surat; foto aslinya tetap lampiran sendiri
  for (const l of m.lampiran ?? []) {
    yield `--${A}\r\nContent-Type: ${l.tipe}; name="${l.nama}"\r\nContent-Disposition: attachment; filename="${l.nama}"\r\nContent-Transfer-Encoding: base64\r\n\r\n`;
    for (let i = 0; i < l.isi.length; i += POTONG) yield b64(l.isi.subarray(i, i + POTONG)) + "\r\n";
  }
  yield `--${A}--\r\n`;
}

export async function kirimSmtp(c: Sambungan, akun: { user: string; sandi: string }, m: Surat) {
  const enc = new TextEncoder(), dec = new TextDecoder(), buf = new Uint8Array(4096);
  let sisa = "";
  const tulis = async (s: string) => { let b = enc.encode(s); while (b.length) b = b.subarray(await c.write(b)); };
  const jawab = async (mau: number) => {
    for (;;) {
      const x = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/.exec(sisa); // jawaban bisa beberapa baris: "250-..." lalu "250 ..."
      if (x) { const isi = x[0].trim(); sisa = sisa.slice(x[0].length); if (+x[1] !== mau) throw new Error("SMTP " + isi.split("\n").pop()); return; }
      const n = await c.read(buf); if (!n) throw new Error("SMTP terputus"); sisa += dec.decode(buf.subarray(0, n));
    }
  };
  const suruh = async (s: string, mau: number) => { await tulis(s + "\r\n"); await jawab(mau); };
  const b = (s: string) => Buffer.from(s).toString("base64");
  await jawab(220); await suruh("EHLO koi.dkandco.id", 250);
  await suruh("AUTH LOGIN", 334); await suruh(b(akun.user), 334); await suruh(b(akun.sandi), 235);
  await suruh(`MAIL FROM:<${akun.user}>`, 250); await suruh(`RCPT TO:<${m.ke}>`, 250); await suruh("DATA", 354);
  for (const s of susun(m)) await tulis(s);
  await suruh(".", 250);
  await tulis("QUIT\r\n").catch(() => {}); // surat sudah diterima; putus di sini bukan kegagalan
}
