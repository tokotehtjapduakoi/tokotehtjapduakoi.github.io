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
function klien({ sesi = { user: { id: "u1" } }, nota = null, galat = false, rpc, tiket } = {}) {
  const panggil = [], kirim = [];
  return { panggil, kirim, auth: { getSession: async () => ({ data: { session: sesi || null } }) },
    from(tabel) { const q = { tabel, saring: [] }; panggil.push(q);
      const r = { select(k) { q.pilih = k; return r; }, eq(a, b) { q.saring.push(["eq", a, b]); return r; }, gt(a, b) { q.saring.push(["gt", a, b]); return r; },
        order() { return r; }, limit() { return r; },
        then(f) { return Promise.resolve(galat ? { error: {}, data: null } : { error: null, data: nota ? [{ at: new Date(nota).toISOString() }] : [] }).then(f); } };
      return r; },
    rpc(nama, isi) { if (nama === "kk_tiket_saya") return tiket instanceof Error ? Promise.reject(tiket) : Promise.resolve(tiket === undefined ? { data: null, error: { code: "PGRST202" } } : { data: tiket && new Date(tiket).toISOString(), error: null });
      kirim.push([nama, isi]); return Promise.resolve(rpc ? rpc(nama, isi) : { data: { ok: true, skor: 3 }, error: null }); } };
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

// ---- tanda permainan + kabar Skor Juara di layar hasil + sisa main di lobi ----
test("tandai: tanda baru per permainan, sah untuk server, tersimpan per game", () => {
  const g = gudang(), o = { gudang: g };
  const a = J.tandai("dam", o), b = J.tandai("catur", o);
  assert.match(a, /^[A-Za-z0-9_-]{8,40}$/); assert.notEqual(a, b);
  assert.notEqual(J.tandai("dam", o), a, "permainan baru = tanda baru");
  assert.equal(J.tandai("bukan-game", o), null);
});
test("juara: menang di masa bebas main → skor terkirim sekali dengan tanda permainan itu", async () => {
  const g = gudang(), k = klien({ nota: T0 - JAM }), o = { gudang: g, klien: k, kini: T0 };
  const t = J.tandai("dam", o);
  assert.equal(await J.juara("dam", 2, o), "+3 Skor Juara masuk Papan Juara.");
  assert.deepEqual(k.kirim, [["kk_juara_catat", { p_permainan: t, p_game: "dam", p_tingkat: 2 }]]);
  assert.equal(await J.juara("dam", 2, o), null, "layar hasil dibuka lagi: tidak mengirim ulang");
  assert.equal(k.kirim.length, 1);
});
test("juara: tanpa tanda (halaman dibuka di tengah jalan) tidak mengirim apa pun", async () => {
  const k = klien();
  assert.equal(await J.juara("dam", 1, { gudang: gudang(), klien: k, kini: T0 }), null);
  assert.equal(k.kirim.length, 0);
});
test("juara: belum masuk akun atau belum klaim nota → ajakan, bukan janji", async () => {
  const ajak = "Klaim nota belanja hari ini di Kolam Koi, lalu menang seperti ini dapat 5 Skor Juara.";
  let g = gudang(), o = { gudang: g, klien: klien({ sesi: false }), kini: T0 }; J.tandai("sudoku", o);
  assert.equal(await J.juara("sudoku", 3, o), ajak);
  g = gudang(); o = { gudang: g, klien: klien({ rpc: () => ({ data: { ok: false, alasan: "nota" }, error: null }) }), kini: T0 }; J.tandai("sudoku", o);
  assert.equal(await J.juara("sudoku", 3, o), ajak);
});
test("juara: sinyal hilang → diantre dan pemain diberi tahu; batas harian → diberi tahu; kru → diam; terlalu cepat → diantre", async () => {
  const coba = async (rpc) => { const g = gudang(), o = { gudang: g, klien: klien({ rpc }), kini: T0 }; J.tandai("ludo", o); return [await J.juara("ludo", 1, o), g]; };
  const [antre, g] = await coba(() => ({ data: null, error: {} }));
  assert.equal(antre, "Skor Juara tersimpan di HP ini dan dikirim begitu sinyal kembali.");
  assert.equal(JSON.parse(g.d.kk_game_antre).length, 1);
  assert.equal((await coba(() => ({ data: { ok: false, alasan: "batas-game" }, error: null })))[0], "Skor Juara dari game ini sudah penuh untuk hari ini. Besok bisa menambah lagi.");
  assert.equal((await coba(() => ({ data: { ok: false, alasan: "batas-hari" }, error: null })))[0], "Skor Juara hari ini sudah penuh. Besok bisa menambah lagi.");
  assert.equal((await coba(() => ({ data: { ok: false, alasan: "kru" }, error: null })))[0], null);
  assert.equal((await coba(() => ({ data: { ok: false, alasan: "cepat" }, error: null })))[0], antre, "jeda 20 detik: diantre seperti sinyal hilang");
  assert.equal((await coba(() => ({ data: { ok: true, ulang: true }, error: null })))[0], null);
});
test("juara: tingkat di luar 1..3 ditolak tanpa mengirim", async () => {
  const k = klien(), o = { gudang: gudang(), klien: k, kini: T0 }; J.tandai("dam", o);
  assert.equal(await J.juara("dam", 4, o), null); assert.equal(k.kirim.length, 0);
});
test("teksSisa: sisa gratis, habis, dan bebas main sampai jam tertentu (WITA)", () => {
  assert.equal(J.teksSisa({ boleh: true, bebas: false, sisa: 2, sampai: null }, T0), "Main gratis hari ini: sisa 2 dari 3.");
  assert.equal(J.teksSisa({ boleh: false, bebas: false, sisa: 0, sampai: null }, T0), "Main gratis hari ini sudah habis. Besok terisi lagi.");
  assert.equal(J.teksSisa({ boleh: true, bebas: true, sisa: 3, sampai: T0 + 4.5 * JAM }, T0), "Bebas main sampai pukul 14.30 WITA.");
  assert.equal(J.teksSisa({ boleh: true, bebas: true, sisa: 3, sampai: T0 + 22 * JAM }, T0), "Bebas main sampai besok pukul 08.00 WITA.");
});

// ---- jeda 20 detik server ("cepat"): skor tidak boleh hilang ----
test("server menjawab 'cepat' (jeda 20 detik): skor masuk antrean, bukan dibuang", async () => {
  const g = gudang(), k = klien({ rpc: () => ({ data: { ok: false, alasan: "cepat" }, error: null }) });
  assert.deepEqual(await J.kirim("p-12345678", "dam", 2, { gudang: g, klien: k, kini: T0 }), { ok: false, alasan: "antre" });
  assert.equal(JSON.parse(g.d.kk_game_antre).length, 1);
});
test("antrean berisi dua skor: yang kedua kena jeda server tetap disimpan untuk dicoba lagi", async () => {
  const dua = [{ p: "p-aaaaaaaa", g: "dam", t: 1, w: T0 }, { p: "p-bbbbbbbb", g: "catur", t: 2, w: T0 }];
  const g = gudang({ kk_game_antre: JSON.stringify(dua) });
  let n = 0;
  const k = klien({ rpc: () => ({ data: n++ === 0 ? { ok: true, skor: 1 } : { ok: false, alasan: "cepat" }, error: null }) });
  assert.equal(await J.kirimAntre({ gudang: g, klien: k, kini: T0 }), 1);
  assert.deepEqual(JSON.parse(g.d.kk_game_antre).map((x) => x.p), ["p-bbbbbbbb"]);
});

test("Tiket Main: membuka 24 jam tanpa nota, batas paling akhir yang dipakai, tiket mati tidak dihitung", async () => {
  const sampai = (x) => J.bebasSampai({ kini: T0, klien: klien(x) });
  assert.equal(await sampai({ tiket: T0 + 5 * JAM }), T0 + 5 * JAM);
  assert.equal(await sampai({ tiket: T0 + 5 * JAM, nota: T0 - 4 * JAM }), T0 + 20 * JAM, "nota lebih lama");
  assert.equal(await sampai({ tiket: T0 + 30 * JAM, nota: T0 - 4 * JAM }), T0 + 30 * JAM, "tiket lebih lama");
  assert.equal(await sampai({ tiket: T0 - 1 }), null);
  assert.equal(await sampai({ tiket: null }), null);
});
test("Tiket Main: SQL belum dipasang atau sinyal putus tidak merusak hak dari nota", async () => {
  assert.equal(await J.bebasSampai({ kini: T0, klien: klien({ nota: T0 - 4 * JAM }) }), T0 + 20 * JAM);
  assert.equal(await J.bebasSampai({ kini: T0, klien: klien({ nota: T0 - 4 * JAM, tiket: new Error("putus") }) }), T0 + 20 * JAM);
  assert.equal(await J.bebasSampai({ kini: T0, klien: klien({ galat: true, tiket: T0 + 3 * JAM }) }), T0 + 3 * JAM);
});
test("pukul: hari ini, besok, dan lusa disebut benar (WITA)", () => {
  assert.equal(J.pukul(T0 + JAM, T0), "pukul 11.00 WITA");
  assert.equal(J.pukul(T0 + 24 * JAM, T0), "besok pukul 10.00 WITA");
  assert.equal(J.pukul(T0 + 48 * JAM, T0), "25/12 pukul 10.00 WITA");
});
