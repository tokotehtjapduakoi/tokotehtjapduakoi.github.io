// Kertas nota email: isi benar, teks jahat tidak menembus SVG/HTML, dan surat SMTP utuh.
import test from "node:test"; import assert from "node:assert/strict";
import { svgKertas, htmlKertas, cukupJatah, MAKS_BARIS, CID } from "../supabase/functions/kirim-nota-email/kertas.ts";
import { susun, kirimSmtp } from "../supabase/functions/kirim-nota-email/surat.ts";
const B = { id: 1, email: "a@b.co", nama: "Rina", no: "K1-004", kode: "ABCDE23456", total: 80000, tarikan: 8, cap: true, at: "2026-12-25T03:00:00Z", sampai: "2026-12-31T00:00:00Z",
  hadiah: { poin: 30, nama: "1 minuman SIZE M gratis" }, baris: [{ qty: 2, item: "TEH TARIK", varian: "14 oz", harga: 15000 }, { qty: 2, item: "MATCHA TEH TARIK", varian: "SIZE M", harga: 25000 }] };
test("isi nota tampil, ukuran SIZE bukan oz", () => {
  const { svg } = svgKertas(B); for (const x of ["PESANAN RINA", "SIAP DISERUPUT!", "Rp80.000", "8 TARIKAN KARTU", "ABCDE-23456", "Rp30.000"]) assert.ok(svg.includes(x), x);
  assert.match(svg, /SIZE M</); assert.doesNotMatch(svg, />M( gratis)?\.?</); assert.doesNotMatch(svg + htmlKertas(B), /\boz\b/i);
});
test("nama dan menu jahat, emoji, sangat panjang", () => {
  const { svg } = svgKertas({ ...B, nama: '"><script>x</script>&😀', baris: [{ qty: 999, item: "<image href='http://x'/>\u0000" + "A".repeat(80), varian: "", opsi: "😀😀", harga: 9999999 }] });
  assert.doesNotMatch(svg, /<script|http:\/\/x'\/>|\u0000|😀|NaN|undefined/);
  assert.doesNotMatch(htmlKertas({ ...B, no: '"><script>', nama: "<b>" }), /<script/);
  assert.match(svgKertas({ ...B, nama: "😀" }).svg, /PESANAN KAMU/);
});
test("tanpa kartu: tanpa kupon; nota terlalu panjang/kosong kembali ke desain teks", () => {
  assert.doesNotMatch(svgKertas({ ...B, tarikan: 0 }).svg, /TARIKAN|KODE/);
  assert.equal(svgKertas({ ...B, baris: Array(MAKS_BARIS + 1).fill(B.baris[0]) }), null); assert.equal(svgKertas({ ...B, baris: [] }), null);
});
test("foto pesanan: cup sesuai jumlah dan jenis, lebih dari 5 jadi stiker, tanpa minuman tanpa foto; tanpa lapisan opacity", () => {
  const { svg } = svgKertas(B); assert.match(svg, /Punya Rina, jangan ketuker!/); assert.equal(svg.match(/<image/g).length - svgKertas({ ...B, baris: B.baris.map((l) => ({ ...l, qty: 1 })) }).svg.match(/<image/g).length, 2);
  assert.match(svgKertas({ ...B, baris: [{ ...B.baris[0], qty: 999 }] }).svg, />\+94</); assert.match(svgKertas({ ...B, nama: "" }).svg, /Punyamu, jangan/);
  assert.doesNotMatch(svgKertas({ ...B, baris: [{ qty: 1, item: "ROTI BEEF", varian: "", harga: 8000 }] }).svg, /ketuker/);
  assert.doesNotMatch(svg, /[^-]opacity=/); assert.doesNotMatch(svg, /NaN|undefined/);
});
test("jatah CPU: dua nota kecil muat, nota ketiga atau sesudah nota besar pakai teks", () => {
  assert.ok(cukupJatah(0, MAKS_BARIS)); assert.ok(cukupJatah(700, 2)); assert.ok(!cukupJatah(1200, 1)); assert.ok(!cukupJatah(1000, 2));
});
const m = { dari: "T <t@x.co>", ke: "a@b.co", subjek: "Nota é", html: "<p>.\r\n.</p>", text: "hai", gambar: new Uint8Array(5000).fill(7), cid: CID };
test("surat: gambar utuh, kepala tidak bisa disisipi", () => {
  const s = susun(m); assert.ok(s.split("\r\n").every((l) => l.length < 998 && !l.startsWith(".")));
  const g = s.split("filename=\"nota.png\"\r\n\r\n")[1].split("\r\n--")[0]; assert.deepEqual(new Uint8Array(Buffer.from(g, "base64")), m.gambar);
  assert.throws(() => susun({ ...m, ke: "a@b.co\r\nBcc: z@z.co" })); assert.throws(() => susun({ ...m, subjek: "a\nb" }));
});
test("SMTP: berhasil, dan penolakan dilempar", async () => {
  const buat = (j) => { const q = [...j]; let tulis = ""; return { c: { read: async (b) => { const x = q.shift(); if (!x) return null; const e = new TextEncoder().encode(x + "\r\n"); b.set(e); return e.length; }, write: async (b) => { tulis += new TextDecoder().decode(b); return b.length; }, close() {} }, isi: () => tulis }; };
  const a = buat(["220 a", "250-x\r\n250 y", "334 a", "334 b", "235 ok", "250 ok", "250 ok", "354 go", "250 terima"]); await kirimSmtp(a.c, { user: "t@x.co", sandi: "s" }, m); assert.match(a.isi(), /RCPT TO:<a@b\.co>/);
  await assert.rejects(kirimSmtp(buat(["220 a", "250 y", "334 a", "334 b", "535 tolak"]).c, { user: "t@x.co", sandi: "s" }, m), /535/);
});
