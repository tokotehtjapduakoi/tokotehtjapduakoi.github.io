// Uji kolam/admin/juara.js: bagian "Hadiah Papan Juara" di Admin Kolam. Murni teks, tanpa DOM, tanpa Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const J = createRequire(import.meta.url)("../kolam/admin/juara.js");
const h = (id, peringkat, nama, jumlah, o = {}) => ({ id, peringkat, nama, jumlah, berlaku_hari: 30, hpp: null, aktif: false, ...o });

test("jawaban bukan daftar (SQL belum dipasang, galat): bagian tidak tampil", () => {
  for (const d of [null, undefined, "x", {}]) assert.equal(J.html(d, {}), "");
});
test("daftar kosong: bilang hadiah masih mati, formulir tetap ada", () => {
  const t = J.html([], {});
  assert.match(t, /Hadiah Papan Juara/);
  assert.match(t, /Belum ada hadiah/);
  assert.match(t, /id="jr-form"/);
});
test("baris: peringkat, jumlah, nama, masa berlaku, status tampil", () => {
  const t = J.html([h(7, 1, "Teh Tarik", 4, { aktif: true }), h(8, 0, "Es Teh", 1)], {});
  assert.match(t, /Juara 1/);
  assert.match(t, /4 Teh Tarik/);
  assert.match(t, /berlaku 30 hari/);
  assert.match(t, /Juara Minggu/);
  assert.match(t, /data-jr-ubah="7"/);
  assert.match(t, /data-jr-hapus="8"/);
  assert.match(t, /tampil di Papan Juara/);
  assert.match(t, /disembunyikan/);
});
test("nama hadiah berisi kode: tampil sebagai teks, juga di kotak isian", () => {
  const jahat = '"><img src=x onerror=alert(1)>';
  const t = J.html([h(7, 1, jahat, 1)], { ubah: 7 });
  assert.ok(!t.includes("<img"));
  assert.ok(t.includes("&lt;img"));
});
test("id dan angka dari server yang bukan bilangan bulat tidak masuk ke HTML", () => {
  const t = J.html([h('1" onclick="x', 1, "Teh", 1), h(9, "<b>", "Kopi", "<i>")], {});
  assert.ok(!t.includes("onclick"));
  assert.ok(!t.includes("<b>") && !t.includes("<i>"));
  assert.ok(!t.includes("Kopi")); // baris yang bentuknya rusak tidak digambar
});
test("HPP dan biaya hanya muncul untuk pemilik dengan 2 langkah", () => {
  const d = [h(1, 1, "Teh Tarik", 4, { aktif: true, hpp: 3000 }), h(2, 0, "Es Teh", 1, { aktif: true, hpp: 2000 }), h(3, 2, "Kopi", 2, { hpp: 5000 })];
  const pemilik = J.html(d, { hpp: true });
  assert.match(pemilik, /id="jr-hpp"/);
  assert.match(pemilik, /Rp\s?22\.000/); // 4×3000 + 5 minggu × 1×2000; baris mati tidak dihitung
  const manajer = J.html(d, {});
  assert.ok(!manajer.includes("jr-hpp"));
  assert.ok(!/Rp/.test(manajer));
});
test("biaya: ada hadiah tampil tanpa HPP → peringatan, bukan angka yang kurang", () => {
  const t = J.html([h(1, 1, "Teh Tarik", 4, { aktif: true, hpp: 3000 }), h(2, 2, "Kopi", 1, { aktif: true })], { hpp: true });
  assert.match(t, /belum diisi HPP/);
});
test("mode ubah: formulir terisi baris itu dan ada tombol Batal", () => {
  const t = J.html([h(7, 2, "Teh Tarik", 4, { berlaku_hari: 14, aktif: true })], { ubah: 7 });
  assert.match(t, /value="Teh Tarik"/);
  assert.match(t, /id="jr-hari"[^>]*value="14"/);
  assert.match(t, /<option value="2" selected>/);
  assert.match(t, /id="jr-aktif"[^>]*checked/);
  assert.match(t, /id="jr-batal"/);
});
test("baca isian: bentuk yang dikirim ke kk_juara_hadiah_simpan", () => {
  const r = J.baca({ id: "7", peringkat: "1", nama: "  Teh Tarik ", jumlah: "4", hari: "30", hpp: "3.000", aktif: true }, true);
  assert.deepEqual(r, { ok: true, p: { p_id: 7, p_peringkat: 1, p_nama: "Teh Tarik", p_jumlah: 4, p_berlaku_hari: 30, p_hpp: 3000, p_aktif: true } });
  const baru = J.baca({ id: "", peringkat: "0", nama: "Es Teh", jumlah: "", hari: "", hpp: "", aktif: false }, false);
  assert.deepEqual(baru.p, { p_id: null, p_peringkat: 0, p_nama: "Es Teh", p_jumlah: 1, p_berlaku_hari: 30, p_hpp: null, p_aktif: false });
});
test("baca isian: yang di luar batas ditolak dengan kalimat, tidak dikirim", () => {
  const dasar = { id: "", peringkat: "1", nama: "Teh", jumlah: "1", hari: "30", hpp: "", aktif: false };
  for (const [ubah, pola] of [[{ nama: "   " }, /Nama hadiah/], [{ nama: "x".repeat(81) }, /80 huruf/], [{ jumlah: "11" }, /1 sampai 10/], [{ jumlah: "0" }, /1 sampai 10/],
    [{ hari: "91" }, /1 sampai 90/], [{ peringkat: "51" }, /Peringkat/], [{ peringkat: "abc" }, /Peringkat/], [{ hpp: "1000001" }, /HPP/]]) {
    const r = J.baca({ ...dasar, ...ubah }, true);
    assert.equal(r.ok, false, JSON.stringify(ubah));
    assert.match(r.pesan, pola);
  }
});
test("manajer: HPP tidak pernah ikut terkirim walau isian diselipkan", () => {
  const r = J.baca({ id: "", peringkat: "1", nama: "Teh", jumlah: "1", hari: "30", hpp: "9999", aktif: false }, false);
  assert.equal(r.p.p_hpp, null);
});
