// Uji kolam/papan-juara.js: gambar Papan Juara dari jawaban kk_juara_papan. Murni teks, tanpa DOM, tanpa Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../kolam/papan-juara.js");
const baris = (urut, nama, skor, aku = false) => ({ urut, nama, skor, hari_main: 2, aku });

test("jawaban bukan bentuk papan (SQL belum dipasang, galat): tidak menggambar apa pun", () => {
  for (const d of [null, undefined, "x", {}, { papan: "x" }, []]) assert.equal(P.html(d, "bulan"), "");
});
test("papan kosong: ajakan menjadi yang pertama, tanpa daftar", () => {
  const h = P.html({ lingkup: "bulan", peserta: 0, papan: [], aku: null, hadiah: [] }, "bulan");
  assert.match(h, /Belum ada nama di papan bulan ini\./); assert.doesNotMatch(h, /<ol/);
  assert.match(P.html({ papan: [] }, "minggu"), /Belum ada nama di papan minggu ini\./);
});
test("nama member tidak pernah menjadi HTML", () => {
  const h = P.html({ papan: [baris(1, '<img src=x onerror="alert(1)">&', 9)] }, "bulan");
  assert.doesNotMatch(h, /<img/); assert.match(h, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;&amp;/);
});
test("urut dan skor yang bukan angka dibuang, bukan ditampilkan", () => {
  const h = P.html({ papan: [baris(1, "Andi", 9), baris("<b>", "Jahat", "<i>"), baris(2, "Budi", 4)] }, "bulan");
  assert.doesNotMatch(h, /Jahat|<b>|<i>/); assert.match(h, /Andi/); assert.match(h, /Budi/);
});
test("hanya 10 teratas; barisku ditandai", () => {
  const papan = Array.from({ length: 14 }, (_, i) => baris(i + 1, "Member" + (i + 1), 50 - i, i === 2));
  const h = P.html({ papan, aku: { urut: 3, skor: 48 } }, "bulan");
  assert.equal((h.match(/<li/g) || []).length, 10);
  assert.match(h, /<li class="pj-aku"[^>]*>.*Member3.*\(kamu\)/s); assert.doesNotMatch(h, /Member11/);
  assert.doesNotMatch(h, /Posisimu/, "sudah terlihat di 10 teratas");
});
test("aku di luar 10 teratas: posisiku ditulis di bawah daftar", () => {
  const papan = Array.from({ length: 14 }, (_, i) => baris(i + 1, "Member" + (i + 1), 50 - i, i === 12));
  assert.match(P.html({ papan, aku: { urut: 13, skor: 38 } }, "bulan"), /Posisimu sekarang ke-13 dengan 38 Skor(&nbsp;| )Juara\./);
});
test("belum punya skor: ajakan klaim nota; pil minggu/bulan menandai yang aktif", () => {
  const h = P.html({ papan: [baris(1, "Andi", 9)], aku: null }, "minggu");
  assert.match(h, /Klaim nota belanja, lalu menang game dalam 24 jam supaya namamu masuk\./);
  assert.match(h, /data-pj="minggu" aria-pressed="true"/); assert.match(h, /data-pj="bulan" aria-pressed="false"/);
});
test("hadiah: hanya tampil kalau server mengirim baris hadiah aktif", () => {
  assert.doesNotMatch(P.html({ papan: [baris(1, "Andi", 9)], hadiah: [] }, "bulan"), /Hadiah/);
  const h = P.html({ papan: [baris(1, "Andi", 9)], hadiah: [{ peringkat: 1, nama: "Teh Tarik <SIZE M>", jumlah: 4 }, { peringkat: 2, nama: "Roti beef", jumlah: 1 }] }, "bulan");
  assert.match(h, /Hadiah bulan ini/); assert.match(h, /Juara 1: 4 Teh Tarik &lt;SIZE M&gt;/); assert.match(h, /Juara 2: Roti beef/);
  assert.doesNotMatch(P.html({ papan: [], hadiah: [{ peringkat: 1, nama: "X", jumlah: 1 }] }, "minggu"), /Hadiah/, "hadiah peringkat hanya untuk papan bulan");
});
test("hadiah Juara Minggu (peringkat 0): hanya di papan minggu, tidak pernah ditulis Juara 0", () => {
  const hadiah = [{ peringkat: 0, nama: "Es Teh", jumlah: 1 }, { peringkat: 1, nama: "Teh Tarik", jumlah: 4 }];
  const bulan = P.html({ papan: [baris(1, "Andi", 9)], hadiah }, "bulan");
  assert.ok(!bulan.includes("Juara 0") && !bulan.includes("Es Teh"));
  assert.match(bulan, /Juara 1: 4 Teh Tarik/);
  const minggu = P.html({ papan: [baris(1, "Andi", 9)], hadiah }, "minggu");
  assert.match(minggu, /Hadiah minggu ini/);
  assert.match(minggu, /Juara Minggu: Es Teh/);
  assert.ok(!minggu.includes("Teh Tarik"));
});
