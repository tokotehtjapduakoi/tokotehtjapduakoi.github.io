// Kabar milik lawan tidak boleh menyapa "kamu"; kata biasa yang berakhiran -mu (tamu) tidak berubah. Kedua versi Juragan.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const w = {}, dok = { body: { insertAdjacentHTML() {} } }; const muat = (f) => new Function("window", "globalThis", "module", "document", readFileSync(new URL("../kolam/juragan-mahakam/" + f, import.meta.url), "utf8"))(w, w, undefined, dok);
["inti.js", "gambar.js", "inti-klasik.js"].forEach(muat);
const ubah = w.JuraganGambar.kabarLawan, semua = [...w.JuraganInti.KABAR, ...w.JuraganKlasik.KABAR, ...w.JuraganKlasik.TITIPAN];
assert.ok(semua.length >= 35);
for (const K of semua) {
  const asli = JSON.stringify(K), h = ubah(K, "Lampion"), t = h.judul + " " + h.teks;
  assert.doesNotMatch(t.replace(/\b[Tt]amu\b/g, ""), /\bkamu\b|[a-z]mu\b/i, t);
  assert.equal(JSON.stringify(K), asli, "teks asli ikut berubah");
  if (process.argv[2]) console.log(h.judul + ": " + h.teks);
}
const arisan = w.JuraganInti.KABAR.find((k) => k.judul === "Arisan kampung");
assert.equal(ubah(arisan, "Lampion").teks, "Nama Lampion keluar. Tiap juragan memberi Lampion 10 keping.");
assert.match(ubah(w.JuraganInti.KABAR[1], "Teko").teks, /^Tamu memenuhi/);
assert.match(ubah(arisan, "$& <b>").teks, /memberi \$& <b> 10/); // nama aneh tidak merusak
console.log("lulus: " + semua.length + " kabar");
