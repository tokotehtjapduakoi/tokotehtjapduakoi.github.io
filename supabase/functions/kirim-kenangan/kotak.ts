// Salinan email foto booth di Gmail toko dihapus permanen (pemilik 25 Des 2026: "Iya boleh yang ipadbootb itu"): foto dan alamat tamu tidak boleh tertinggal.
// Yang dihapus HANYA email berkepala X-Koi-Booth buatan surat.ts, dicocokkan ulang di sini huruf demi huruf. Nota dan email lain tidak pernah cocok.
// Dipanggil sesudah tiap kiriman, dan tiap jam oleh booth-bersih sebagai percobaan ulang. Tanpa Deno/npm supaya bisa diuji di Node.
import type { Sambungan } from "./surat.ts";
export const KEPALA = "X-Koi-Booth", TANDA = "foto-booth-v1";
const COCOK = new RegExp(`^${KEPALA}: ${TANDA}\\r\\n\\r\\n$`, "i");
const BULAN = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export async function sapu(c: Sambungan, akun: { user: string; sandi: string }, hari: number, kini = Date.now()) {
  const enc = new TextEncoder(), dec = new TextDecoder("latin1"), buf = new Uint8Array(65536); let sisa = "", no = 0;
  const baca = async () => { const n = await c.read(buf); if (!n) throw new Error("IMAP terputus"); sisa += dec.decode(buf.subarray(0, n)); };
  const suruh = async (s: string, sebut = s.split(" ")[0]) => {
    const t = "k" + ++no; let b = enc.encode(`${t} ${s}\r\n`); while (b.length) b = b.subarray(await c.write(b));
    const akhir = new RegExp(`(^|\\r\\n)${t} (OK|NO|BAD)[^\\r\\n]*\\r\\n`);
    for (;;) { const x = akhir.exec(sisa); if (x) { const isi = sisa.slice(0, x.index + x[1].length); sisa = sisa.slice(x.index + x[0].length); if (x[2] !== "OK") throw new Error("IMAP " + sebut + " " + x[2]); return isi; } await baca(); }
  };
  const kutip = (s: string) => { if (/[\r\n]/.test(s)) throw new Error("IMAP teks"); return `"${s.replace(/[\\"]/g, "\\$&")}"`; };
  while (!sisa.includes("\r\n")) await baca();
  if (!/^\* OK/.test(sisa)) throw new Error("IMAP sambutan"); sisa = sisa.slice(sisa.indexOf("\r\n") + 2);
  await suruh(`LOGIN ${kutip(akun.user)} ${kutip(akun.sandi)}`, "LOGIN");
  const mampu = await suruh("CAPABILITY"), daftar = await suruh('LIST "" "*"');
  // Nama folder ikut bahasa Gmail ("Sent Mail"/"Surat Terkirim"), jadi dicari lewat tandanya.
  const folder = (tanda: string) => { const x = new RegExp(`^\\* LIST \\([^)]*\\\\${tanda}\\b[^)]*\\) (?:"[^"]*"|NIL) ("(?:[^"\\\\]|\\\\.)*"|[^\\s"]+)\\r$`, "mi").exec(daftar); if (!x) throw new Error("IMAP folder " + tanda); return x[1]; };
  const terkirim = folder("Sent"), sampah = folder("Trash"), semua = folder("All");
  const d = new Date(kini - hari * 864e5), sejak = `${d.getUTCDate()}-${BULAN[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
  const milikKita = async (f: string, perintah = "SELECT") => {
    await suruh(`${perintah} ${f}`);
    const uid = (/^\* SEARCH([\d ]*)\r$/m.exec(await suruh(`UID SEARCH SINCE ${sejak}`, "SEARCH"))?.[1] ?? "").trim().split(/\s+/).filter(Boolean), dapat: string[] = [];
    for (let i = 0; i < uid.length; i += 200) {
      const r = await suruh(`UID FETCH ${uid.slice(i, i + 200).join(",")} (UID BODY.PEEK[HEADER.FIELDS (${KEPALA})])`, "FETCH");
      for (const x of r.matchAll(/^\* \d+ FETCH \(UID (\d+) BODY\[[^\]\r\n]*\] \{(\d+)\}\r\n/gm)) { const a = x.index! + x[0].length; if (COCOK.test(r.slice(a, a + +x[2]))) dapat.push(x[1]); }
    }
    return dapat;
  };
  const kirim = await milikKita(terkirim);
  if (kirim.length) await suruh(`UID MOVE ${kirim.join(",")} ${sampah}`, "MOVE"); // Gmail: pindah ke Sampah = lepas dari Semua Email
  const buang = await milikKita(sampah); let dihapus = 0;
  if (buang.length && /\bUIDPLUS\b/i.test(mampu)) { // tanpa UIDPLUS, EXPUNGE bisa ikut membuang email lain: biarkan Gmail mengosongkannya sendiri (30 hari)
    await suruh(`UID STORE ${buang.join(",")} +FLAGS.SILENT (\\Deleted)`, "STORE"); await suruh(`UID EXPUNGE ${buang.join(",")}`, "EXPUNGE"); dihapus = buang.length;
  }
  const tersisa = (await milikKita(semua, "EXAMINE")).length + (await milikKita(sampah, "EXAMINE")).length; // bukti, hanya membaca
  await suruh("LOGOUT").catch(() => {});
  return { dipindah: kirim.length, dihapus, tersisa };
}
