// Uji kolam/game-bersama/jatah.js dengan klien dan gudang tiruan. Tidak menyentuh Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const J = createRequire(import.meta.url)("../kolam/game-bersama/jatah.js");

const JAM = 3600e3;
const T0 = Date.UTC(2026, 11, 23, 2, 0, 0); // 23 Des 10.00 WITA
function gudang(awal = {}) {
  const d = { ...awal };
  return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } };
}
// nota: waktu klaim nota terakhir (ms) atau null; rpc: fungsi (nama, isi) → { data, error }
function klien({ sesi = { user: { id: "u1" } }, nota = null, galat = false, rpc } = {}) {
  const panggil = [], kirim = [];
  return { panggil, kirim, auth: { getSession: async () => ({ data: { session: sesi || null } }) },
    from(tabel) { const q = { tabel, saring: [] }; panggil.push(q);
      const r = { select(k) { q.pilih = k; return r; }, eq(a, b) { q.saring.push(["eq", a, b]); return r; }, gt(a, b) { q.saring.push(["gt", a, b]); return r; },
        order() { return r; }, limit() { return r; },
        then(f) { return Promise.resolve(galat ? { error: {}, data: null } : { error: null, data: nota ? [{ at: new Date(nota).toISOString() }] : [] }).then(f); } };
      return r; },
    rpc(nama, isi) { kirim.push([nama, isi]); return Promise.resolve(rpc ? rpc(nama, isi) : { data: { ok: true, skor: 3 }, error: null }); } };
}

test("tanpa akun: 3 kali gratis per game per hari, yang keempat ditolak", async () => {
  const g = gudang(), o = { gudang: g, klien: klien({ sesi: false }), kini: T0 };
  assert.deepEqual(await J.cek("dam", o), { boleh: true, bebas: false, sisa: 3, sampai: null });
  for (const sisa of [2, 1, 0]) assert.deepEqual(await J.pakai("dam", o), { boleh: true, bebas: false, sisa, sampai: null });
  assert.deepEqual(await J.pakai("dam", o), { boleh: false, bebas: false, sisa: 0, sampai: null });
  assert.equal((await J.cek("catur", o)).sisa, 3, "game lain punya jatah sendiri");
});
test("hari berganti menurut WITA: jatah terisi lagi", async () => {
  const g = gudang(), k = klien({ sesi: false });
  for (let i = 0; i < 3; i++) await J.pakai("dam", { gudang: g, klien: k, kini: T0 });
  assert.equal((await J.cek("dam", { gudang: g, klien: k, kini: T0 + 13 * JAM })).sisa, 0, "23.00 WITA masih hari yang sama");
  assert.equal((await J.cek("dam", { gudang: g, klien: k, kini: T0 + 14 * JAM })).sisa, 3, "00.00 WITA hari baru");
});
test("nota diklaim kurang dari 24 jam: bebas main, jatah gratis tidak terpakai", async () => {
  const g = gudang(), k = klien({ nota: T0 - 2 * JAM }), o = { gudang: g, klien: k, kini: T0 };
  for (let i = 0; i < 5; i++) assert.deepEqual(await J.pakai("dam", o), { boleh: true, bebas: true, sisa: 3, sampai: T0 + 22 * JAM });
  const q = k.panggil[0];
  assert.equal(q.tabel, "kk_cap_log"); assert.equal(q.pilih, "at");
  assert.deepEqual(q.saring, [["eq", "member_id", "u1"], ["gt", "at", new Date(T0 - 24 * JAM).toISOString()]]);
});
test("masuk akun tanpa nota baru, atau server galat: kembali ke jatah gratis", async () => {
  assert.deepEqual(await J.pakai("dam", { gudang: gudang(), klien: klien(), kini: T0 }), { boleh: true, bebas: false, sisa: 2, sampai: null });
  assert.deepEqual(await J.pakai("dam", { gudang: gudang(), klien: klien({ galat: true }), kini: T0 }), { boleh: true, bebas: false, sisa: 2, sampai: null });
});
test("simpanan jatah rusak atau diisi aneh: dianggap belum main, game tak dikenal ditolak", async () => {
  const k = klien({ sesi: false });
  for (const isi of ["{bukan json", '{"hari":"2026-12-23","n":{"dam":-9}}', '{"hari":"2026-12-23","n":"x"}', "[]"])
    assert.equal((await J.cek("dam", { gudang: gudang({ kk_game_jatah: isi }), klien: k, kini: T0 })).sisa, 3, isi);
  assert.equal((await J.pakai("__proto__", { gudang: gudang(), klien: k, kini: T0 })).boleh, false);
});
test("gudang HP tidak bisa ditulis (mode pribadi): tetap boleh main", async () => {
  const g = { getItem: () => null, setItem: () => { throw new Error("penuh"); }, removeItem() {} };
  assert.equal((await J.pakai("dam", { gudang: g, klien: klien({ sesi: false }), kini: T0 })).boleh, true);
});

test("kirim skor: memanggil kk_juara_catat dan meneruskan jawaban server", async () => {
  const k = klien(), g = gudang();
  assert.deepEqual(await J.kirim("p-12345678", "dam", 2, { gudang: g, klien: k, kini: T0 }), { ok: true, skor: 3 });
  assert.deepEqual(k.kirim, [["kk_juara_catat", { p_permainan: "p-12345678", p_game: "dam", p_tingkat: 2 }]]);
  assert.equal(g.d.kk_game_antre, undefined);
});
test("kirim skor ditolak server (mis. tanpa nota): tidak diantre", async () => {
  const g = gudang(), k = klien({ rpc: () => ({ data: { ok: false, alasan: "nota" }, error: null }) });
  assert.deepEqual(await J.kirim("p-12345678", "dam", 2, { gudang: g, klien: k, kini: T0 }), { ok: false, alasan: "nota" });
  assert.equal(g.d.kk_game_antre, undefined);
});
test("sinyal hilang: skor diantre, dikirim lagi nanti, lalu antrean kosong", async () => {
  const g = gudang(); let putus = true;
  const k = klien({ rpc: () => (putus ? { data: null, error: { message: "Failed to fetch" } } : { data: { ok: true, skor: 3 }, error: null }) });
  assert.deepEqual(await J.kirim("p-12345678", "dam", 2, { gudang: g, klien: k, kini: T0 }), { ok: false, alasan: "antre" });
  await J.kirim("p-12345678", "dam", 2, { gudang: g, klien: k, kini: T0 }); // kiriman kembar tidak menggandakan antrean
  assert.equal(JSON.parse(g.d.kk_game_antre).length, 1);
  putus = false;
  assert.equal(await J.kirimAntre({ gudang: g, klien: k, kini: T0 + JAM }), 1);
  assert.deepEqual(JSON.parse(g.d.kk_game_antre), []);
  assert.deepEqual(k.kirim.at(-1), ["kk_juara_catat", { p_permainan: "p-12345678", p_game: "dam", p_tingkat: 2 }]);
});
test("antrean: yang lebih dari 24 jam dibuang, paling banyak 10, isi aneh dibuang", async () => {
  const g = gudang({ kk_game_antre: JSON.stringify([{ p: "p-lama0000", g: "dam", t: 1, w: T0 - 25 * JAM }, { p: "<x>", g: "dam", t: 1, w: T0 }, "aneh"]) });
  const k = klien({ rpc: () => ({ data: null, error: { message: "Failed to fetch" } }) });
  assert.equal(await J.kirimAntre({ gudang: g, klien: k, kini: T0 }), 0); assert.equal(k.kirim.length, 0);
  for (let i = 0; i < 12; i++) await J.kirim("p-1234567" + String.fromCharCode(97 + i), "dam", 1, { gudang: g, klien: k, kini: T0 });
  assert.equal(JSON.parse(g.d.kk_game_antre).length, 10);
});
test("belum masuk akun: skor tidak dikirim dan tidak diantre", async () => {
  const g = gudang(), k = klien({ sesi: false });
  assert.deepEqual(await J.kirim("p-12345678", "dam", 2, { gudang: g, klien: k, kini: T0 }), { ok: false, alasan: "masuk" });
  assert.equal(k.kirim.length, 0); assert.equal(g.d.kk_game_antre, undefined);
});
