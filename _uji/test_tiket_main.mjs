// Uji kotak Tiket Main (kolam/tiket.js) dan bagian Admin (kolam/admin/tiket.js). Murni teks, tanpa DOM, tanpa Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const rq = createRequire(import.meta.url), T = rq("../kolam/tiket.js"), A = rq("../kolam/admin/tiket.js");
const KINI = Date.UTC(2026, 11, 26, 12, 0, 0); // 20.00 WITA
const t = (o = {}) => ({ kode: "ABCD2345", jenis: "hadiah", catatan: "", dibuat_at: "2026-12-26T00:00:00Z", hangus_at: "2027-02-24T00:00:00Z", batal_at: null, dipakai_at: null, nama: null, ...o });

test("kode: huruf kecil, strip, dan spasi dirapikan; huruf yang tidak dipakai dibuang", () => {
  assert.equal(T.rapikan(" abcd-2345 "), "ABCD2345");
  assert.equal(T.rapikan("O0I1ABCD2345"), "ABCD2345");
  assert.equal(T.tulisKode("abcd2345"), "ABCD-2345");
});
test("batas waktu disebut dengan hari WITA", () => {
  assert.equal(T.kapan(KINI + 3600e3, KINI), "hari ini pukul 21.00 WITA");
  assert.equal(T.kapan(KINI + 24 * 3600e3, KINI), "besok pukul 20.00 WITA");
  assert.equal(T.kapan(KINI + 48 * 3600e3, KINI), "28/12 pukul 20.00 WITA");
});
test("kotak: status bebas main hanya saat masih berlaku; isian tidak bisa disisipi kode", () => {
  assert.match(T.html(KINI + 3600e3, KINI, ""), /Bebas main sampai/);
  assert.doesNotMatch(T.html(KINI - 1, KINI, ""), /Bebas main sampai/);
  const sisip = T.html(0, KINI, '"><img src=x>');
  assert.ok(!sisip.includes("src=x") && (sisip.match(/<img/g) || []).length === 1, "hanya gambar penjelas milik kita");
});
test("Admin: jawaban rusak tidak digambar, catatan dan nama jadi teks biasa", () => {
  for (const d of [null, "x", {}, { daftar: 1 }]) assert.equal(A.html(d, [], KINI), "");
  const h = A.html({ rekap: {}, daftar: [t({ catatan: "<img src=x>", dipakai_at: "2026-12-26T01:00:00Z", nama: "<b>Rina</b>" }), t({ kode: '"><i>' })] }, [], KINI);
  assert.ok(!h.includes("<img") && !h.includes("<b>Rina") && !h.includes("<i>"));
  assert.ok(!h.includes("data-tk-batal"), "tiket yang sudah ditukar tidak bisa dibatalkan");
});
test("Admin: hanya tiket hidup yang bisa disalin atau dibatalkan", () => {
  const h = (o) => A.html({ rekap: {}, daftar: [t(o)] }, [], KINI).includes("data-tk-batal");
  assert.equal(h({}), true);
  assert.equal(h({ batal_at: "2026-12-26T01:00:00Z" }), false);
  assert.equal(h({ hangus_at: "2026-12-25T00:00:00Z" }), false);
});
test("pesan berisi kode, tautan, dan batas menukar", () => {
  assert.equal(A.pesan("ABCD2345", "2027-02-24T00:00:00Z"), "Tiket Main Kolam Koi: 24 jam bebas main semua game. Kodenya ABCD-2345, tukar di https://koi.dkandco.id/kolam/?tab=game&tiket=ABCD2345 paling lambat 24/2/2027.");
});
