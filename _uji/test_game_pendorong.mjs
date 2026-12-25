// Uji pendorong belanja: nota 24 jam membuka semua tampilan, coba sekali, kabar dekat (kosmetik.js hak()), jam server (jatah.js), GameSemeja (semeja.js).
// Halaman, jam, dan Supabase ditiru di sini. Tidak menyentuh Supabase.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const butuh = createRequire(import.meta.url), G = globalThis;
const SEGAR = ["jatah", "kosmetik", "semeja"].map((f) => butuh.resolve("../kolam/game-bersama/" + f + ".js"));
const JAM = 3600e3, T0 = Date.UTC(2026, 11, 23, 2); // 23 Des 10.00 WITA
const D = [{ id: "polos", nama: "Polos", butuh: 0 }, { id: "koi", nama: "Koi", butuh: 3 }, { id: "emas", nama: "Emas", butuh: 30 }];
const GR = { kunci: "dm-arena", awalan: "gm-a-", sebutan: "Arena", daftar: D };
const asliNow = Date.now, lewat = () => new Promise((r) => setImmediate(r));
let gudang, jamHp, jamServer, S, amati, papan;

beforeEach(() => {
  gudang = {}; jamHp = jamServer = T0; papan = null; amati = null;
  S = { uid: "u1", nota: null, galat: false, baca: 0, rpc: [], jawab: () => ({ data: true, error: null }) };
  Date.now = () => jamHp;
  const badan = new Set();
  Object.assign(G, {
    localStorage: { getItem: (k) => gudang[k] ?? null, setItem: (k, v) => { if (S.penuh) throw new Error("penuh"); gudang[k] = v; }, removeItem: (k) => delete gudang[k] },
    location: { pathname: "/kolam/dam/", protocol: "https:" },
    fetch: async () => { if (S.tanpaJam) throw new Error("putus"); return { headers: { get: () => new Date(jamServer).toUTCString() } }; },
    MutationObserver: class { constructor(f) { amati = f; } observe() {} },
    document: { getElementById: () => ({}), querySelector: (q) => (q === "#app .gm-hasil" ? papan : null),
      body: { classList: { contains: (k) => badan.has(k), toggle: (k, v) => (v ? badan.add(k) : badan.delete(k)) } } },
    GameCap: { klien: () => ({ auth: { getSession: async () => ({ data: { session: S.uid ? { user: { id: S.uid } } : null } }) },
      rpc: async (...a) => { if (a[0] === "kk_tiket_saya") return { data: null, error: { code: "PGRST202" } }; S.rpc.push(a); return S.jawab(); },
      from: () => { S.baca++; let sejak; const r = { select: () => r, eq: () => r, order: () => r, limit: () => r, gt: (_, v) => ((sejak = Date.parse(v)), r),
        then: (f, x) => Promise.resolve(S.galat ? { error: { message: "putus" }, data: null } : { error: null, data: S.nota && S.nota > sejak ? [{ at: new Date(S.nota).toISOString() }] : [] }).then(f, x) }; return r; } }) },
    GameRangka: { muat: (k) => { try { return JSON.parse(gudang[k] ?? null); } catch { return null; } }, simpan: (k, v) => { if (S.penuh) return false; gudang[k] = JSON.stringify(v); return true; }, hapus: (k) => delete gudang[k],
      Bunyi: { salah() {}, bagus() {} }, umumkan() {}, el: (t, k, x) => ({ t, className: k, textContent: x, setAttribute() {} }) },
  });
});
test.after(() => { Date.now = asliNow; });

// "Membuka halaman": modul dimuat dari nol, seperti memuat ulang di HP. cap = angka dari server atau null.
async function buka(cap = 0, grup = [GR]) {
  for (const f of SEGAR) delete butuh.cache[f];
  const acara = new EventTarget(); G.addEventListener = acara.addEventListener.bind(acara); G.dispatchEvent = acara.dispatchEvent.bind(acara); // halaman lama sudah tidak ada
  G.GameJatah = butuh(SEGAR[0]); const K = butuh(SEGAR[1]); let ganti = 0; papan = null;
  const H = K.hak({ grup, efek: [{ nama: "Percik", butuh: 3 }], cap: () => cap, berubah: () => ganti++ });
  for (let i = 0; i < 12; i++) await lewat();
  return { K, H, id: () => H.aktif(GR).id, get ganti() { return ganti; } };
}
const el = (hidden, kelas = "") => { const isi = []; return { hidden, isi, classList: { contains: (k) => k === kelas }, querySelector: (q) => isi.find((p) => "." + p.className.split(" ")[0] === q) || null, insertBefore: (p) => isi.push(p), appendChild: (p) => isi.push(p) }; };
const papanBaru = () => { papan = el(true); amati(); }, tamat = () => { papan.hidden = false; amati(); }, lobi = () => { papan = null; amati(); };
const mulai = (sampai = null) => { G.dispatchEvent(new CustomEvent("gm-mulai", { detail: { sampai } })); papanBaru(); };
const cobaTekan = (H, a) => { const b = H.tombolCoba(GR, a, () => {}); if (b) b.onclick(); return !!b; };

/* ---------- 1. nota hari ini ---------- */
test("batas 24 jam: sebelum terbuka, tepat 24 jam dan sesudahnya terkunci", async () => {
  for (const [lama, ya] of [[1, true], [24 * JAM - 1, true], [24 * JAM, false], [24 * JAM + 1, false]]) {
    S.nota = T0 - lama; const { H } = await buka(0);
    assert.equal(H.boleh(D[2]), ya, lama + " ms sejak klaim"); assert.equal(H.penuh(), ya);
  }
});
test("tulisan batas: jam WITA, dan 'besok' kalau hari WITA sudah berganti", async () => {
  S.nota = T0 - 20 * JAM; let { H } = await buka(0); assert.equal(H.ket(GR, D[2]), "Terbuka sampai pukul 14.00 WITA.");
  S.nota = T0 - JAM; ({ H } = await buka(0)); assert.equal(H.ket(GR, D[2]), "Terbuka sampai besok pukul 09.00 WITA.");
  S.nota = T0 - 10 * JAM - 1; ({ H } = await buka(0)); assert.match(H.ket(GR, D[2]), /sampai pukul 23\.59 WITA/, "masih hari yang sama menurut WITA");
  assert.equal(H.ket(GR, D[0]), "Sedang dipakai"); assert.equal(H.ketEfek({ nama: "x", butuh: 9 }), "Terbuka sampai pukul 23.59 WITA.");
});
test("habis masa nota: kembali ke tampilan permanen terakhir, tetapi tidak di tengah permainan", async () => {
  S.nota = T0 - 23 * JAM; const h = await buka(3);
  h.H.pakai(GR, D[1]); assert.equal(gudang["dm-arena"], '"koi"');
  h.H.pakai(GR, D[2]); assert.equal(h.id(), "emas"); assert.equal(gudang["dm-arena"], '"koi"', "pilihan permanen tidak tertimpa");
  mulai(S.nota + 24 * JAM); jamHp = jamServer = T0 + 2 * JAM;
  assert.equal(h.id(), "emas", "permainan ini diselesaikan dengan tampilan yang sama");
  assert.equal(h.H.pakai(GR, D[2]), false, "tetapi memilih yang terkunci sudah ditolak");
  tamat(); mulai(null); assert.equal(h.id(), "koi");
  assert.equal((await buka(3)).id(), "koi");
  S.nota = jamServer - 1; assert.equal((await buka(3)).id(), "emas", "nota baru: pilihan kemarin kembali");
});
test("nota dibatalkan: permainan berikutnya kembali ke tampilan permanen", async () => {
  S.nota = T0 - JAM; const h = await buka(0); h.H.pakai(GR, D[2]); S.nota = null;
  G.dispatchEvent(new CustomEvent("gm-nota", { detail: { sampai: null } })); assert.equal(h.id(), "polos"); assert.equal(h.H.boleh(D[2]), false);
});
test("jam HP salah: batas memakai jam server, maju atau mundur dua hari", async () => {
  for (const geser of [48 * JAM, -48 * JAM]) {
    jamHp = T0 + geser;
    S.nota = T0 - JAM; assert.equal((await buka(0)).H.boleh(D[2]), true, "nota satu jam lalu tetap berlaku");
    S.nota = T0 - 30 * JAM; assert.equal((await buka(0)).H.boleh(D[2]), false, "nota 30 jam lalu tidak hidup lagi");
  }
});
test("tanpa akun: tidak ada pembacaan, semua kembali ke bawaan", async () => {
  S.uid = null; S.nota = T0 - 1; gudang["dm-arena"] = '"emas"'; gudang["dm-arena-24"] = '"emas"';
  const h = await buka(null); assert.equal(h.id(), "polos"); assert.equal(S.baca, 0); assert.match(h.H.kepala(), /^Masuk ke Kolam Koi dulu/);
});
test("sinyal putus: saat dibuka = terkunci tanpa galat; di tengah masa nota = hak yang sudah diketahui tetap dipakai", async () => {
  S.nota = T0 - JAM; S.galat = true; S.tanpaJam = true; assert.equal((await buka(0)).id(), "polos");
  S.galat = false; await buka(0); S.galat = true; jamHp += 11e3;
  assert.equal(await G.GameJatah.bebas(), T0 + 23 * JAM);
  jamHp = T0 + 24 * JAM; assert.equal(await G.GameJatah.bebas(), null, "tetapi tidak melewati batasnya");
  S.uid = "u2"; jamHp = T0 + JAM; assert.equal(await G.GameJatah.bebas(), null, "akun lain tidak mewarisi");
});
test("pembacaan pertama gagal: ditanya lagi saat dialog dibuka, dan hanya kalau memang gagal", async () => {
  S.nota = T0 - JAM; S.galat = true; const { K, H } = await buka(0); assert.equal(H.boleh(D[2]), false); S.galat = false; const n = S.baca;
  const dialog = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => ({ focus() {} }) }; let isi = 0;
  K.ikuti(dialog, () => isi++); for (let i = 0; i < 12; i++) await lewat();
  assert.equal(S.baca, n + 1); assert.equal(H.boleh(D[2]), true); assert.equal(isi, 1, "isi dialog diperbarui");
  K.ikuti(dialog, () => {}); for (let i = 0; i < 12; i++) await lewat(); assert.equal(S.baca, n + 1, "sesudah berhasil tidak membaca lagi");
});
test("satu pembacaan dipakai bersama lobi, dialog, dan tombol mulai yang berdekatan", async () => {
  S.nota = T0 - JAM; await buka(0); await G.GameJatah.cek("dam"); await G.GameJatah.pakai("dam"); assert.equal(S.baca, 1);
  jamHp += 10e3; await G.GameJatah.cek("dam"); assert.equal(S.baca, 2, "lewat 10 detik membaca lagi");
});
test("simpanan HP diubah: tidak membuka apa pun dan tidak membuat galat", async () => {
  for (const isi of ['"emas"', "{rusak", "[]", '{"id":"emas"}', "9"]) { gudang = { "dm-arena": isi, "dm-arena-24": isi }; assert.equal((await buka(0)).id(), "polos", isi); }
  for (const isi of ["{rusak", "[]", "5", '{"kini":7,"sudah":"x"}', '{"kini":{"dam:dm-arena":{"id":"emas","f":9}}}', '{"kini":{"dam:dm-arena":{"id":"__proto__","f":1}}}', '{"kini":{"dam:dm-arena":null}}']) {
    gudang = { kk_game_coba: isi }; const h = await buka(0); assert.equal(h.id(), "polos", isi); mulai(); tamat(); lobi();
  }
});

/* ---------- 2. coba sekali ---------- */
test("coba dari lobi: dipakai satu permainan, kembali sendiri, tidak bisa diulang walau dimuat ulang", async () => {
  gudang["dm-arena"] = '"koi"'; let h = await buka(3);
  assert.equal(cobaTekan(h.H, D[2]), true); assert.equal(h.id(), "emas"); assert.equal(h.H.ket(GR, D[2]), "Dicoba untuk 1 permainan");
  mulai(); assert.equal(h.id(), "emas"); tamat(); assert.equal(h.id(), "emas", "kartu hasil masih di papan yang sama");
  mulai(); assert.equal(h.id(), "koi", "main lagi = kembali");
  assert.equal(h.H.tombolCoba(GR, D[2]), null); h = await buka(3); assert.equal(h.H.tombolCoba(GR, D[2]), null); assert.match(h.H.ket(GR, D[2]), /kurang 27\. Sudah pernah dicoba\.$/);
});
test("coba: diulang di tengah jalan, selesai lalu ke lobi, atau selesai lalu dimuat ulang = habis", async () => {
  const awal = async () => { gudang = {}; const h = await buka(0); cobaTekan(h.H, D[2]); mulai(); return h; };
  let h = await awal(); mulai(); assert.equal(h.id(), "polos", "mulai ulang lewat gerbang");
  h = await awal(); papanBaru(); assert.equal(h.id(), "polos", "papan langsung diganti (ulang kocokan yang sama)");
  h = await awal(); tamat(); lobi(); assert.equal(h.id(), "polos", "ke lobi");
  h = await awal(); tamat(); assert.equal((await buka(0)).id(), "polos", "muat ulang sesudah selesai");
});
test("coba: muat ulang atau ke lobi sebelum selesai lalu Lanjutkan = masih permainan yang sama", async () => {
  let h = await buka(0); cobaTekan(h.H, D[2]); mulai(); lobi(); papanBaru(); assert.equal(h.id(), "emas");
  h = await buka(0); assert.equal(h.id(), "emas"); papanBaru(); assert.equal(h.id(), "emas"); tamat(); lobi(); assert.equal(h.id(), "polos");
});
test("coba di tengah permainan berlaku untuk permainan itu; di kartu hasil berlaku untuk berikutnya", async () => {
  let h = await buka(0); mulai(); cobaTekan(h.H, D[1]); tamat(); mulai(); assert.equal(h.id(), "polos");
  h = await buka(0); mulai(); tamat(); cobaTekan(h.H, D[2]); mulai(); assert.equal(h.id(), "emas"); tamat(); lobi(); assert.equal(h.id(), "polos");
});
test("coba: main online tanpa gerbang jatah juga habis sesudah satu permainan; jeda antar ronde Gaple dan langkah yang dibatalkan tidak menghabiskan", async () => {
  let h = await buka(0); cobaTekan(h.H, D[2]); papanBaru(); tamat(); papanBaru(); assert.equal(h.id(), "polos");
  gudang = {}; h = await buka(0); cobaTekan(h.H, D[2]); mulai();
  papan = Object.assign(papan, { classList: { contains: (k) => k === "gp-ronde" } }); tamat(); papan.hidden = true; amati(); assert.equal((await buka(0)).id(), "emas");
  gudang = {}; h = await buka(0); cobaTekan(h.H, D[2]); mulai(); tamat(); papan.hidden = true; amati(); assert.equal(JSON.parse(gudang.kk_game_coba).kini["dam:dm-arena"].f, 1);
});
test("coba: arena yang sama di game lain sudah terhitung; tidak memakai jatah main; HP yang tidak bisa menyimpan ditolak", async () => {
  let h = await buka(0); cobaTekan(h.H, D[2]); assert.equal(gudang.kk_game_jatah, undefined);
  G.location.pathname = "/kolam/ludo/index.html"; h = await buka(0); assert.equal(h.id(), "polos", "tidak ikut terpasang di game lain"); assert.equal(h.H.tombolCoba(GR, D[2]), null);
  gudang = {}; S.penuh = true; h = await buka(0); cobaTekan(h.H, D[2]); assert.equal(h.id(), "polos");
});
test("yang sudah terbuka tidak ditawari coba", async () => {
  let h = await buka(3); assert.equal(h.H.tombolCoba(GR, D[1]), null); S.nota = T0 - 1; h = await buka(0); assert.equal(h.H.tombolCoba(GR, D[2]), null);
});

/* ---------- 3. kabar dekat ---------- */
test("kabar dekat: hanya kurang 1 atau 2 cap, yang paling dekat, angka harus dari server", async () => {
  const { K } = await buka(); const d = [{ nama: "Arena A", butuh: 0 }, { nama: "Arena B", butuh: 10 }, { nama: "Set C", butuh: 9 }];
  assert.equal(K.dekat(d, 8), "Kurang 1 cap lagi untuk Set C."); assert.equal(K.dekat(d, 7), "Kurang 2 cap lagi untuk Set C."); assert.equal(K.dekat(d, 9), "Kurang 1 cap lagi untuk Arena B.");
  for (const c of [6, 10, null, undefined, "8", NaN]) assert.equal(K.dekat(d, c), null, String(c));
});
test("kabar dekat: satu baris di kartu hasil, sekali sehari menurut WITA, tamu tidak diberi angka", async () => {
  await buka(2); mulai(); tamat(); assert.deepEqual(papan.isi.map((p) => p.textContent), ["Kurang 1 cap lagi untuk Arena Koi."]);
  mulai(); tamat(); assert.equal(papan.isi.length, 0, "permainan kedua diam");
  await buka(2); mulai(); tamat(); assert.equal(papan.isi.length, 0, "muat ulang tetap diam");
  jamHp = jamServer = T0 + 14 * JAM; await buka(2); mulai(); tamat(); assert.equal(papan.isi.length, 1, "00.00 WITA = hari baru");
  gudang = {}; await buka(2); document.body.classList.toggle("gm-semeja", true); mulai(); tamat(); assert.equal(papan.isi.length, 0, "kartu pesta semeja"); document.body.classList.toggle("gm-semeja", false);
  gudang = {}; await buka(null); mulai(); tamat(); assert.equal(papan.isi.length, 0, "tanpa akun"); assert.equal(gudang.kk_game_dekat, undefined);
});

/* ---------- 4. GameSemeja ---------- */
test("semeja: satu pertanyaan per permainan, hanya jawaban true yang menyalakan", async () => {
  await buka(); const M = butuh(SEGAR[2]), menyala = () => document.body.classList.contains("gm-semeja");
  assert.equal(await M.meja("jendral", "ABCDE", 1), true); assert.equal(menyala(), true); await M.meja("jendral", "ABCDE", 1); assert.equal(S.rpc.length, 1);
  assert.deepEqual(S.rpc[0], ["kk_semeja", { p_game: "jendral", p_kode: "ABCDE" }]);
  M.meja(); assert.equal(menyala(), false);
  for (const j of [{ data: false }, { data: "true" }, { data: null }, { data: { siapa: "x" } }]) { S.jawab = () => ({ error: null, ...j }); assert.equal(await M.periksa({ game: "jendral", kode: "X", ke: JSON.stringify(j) }), false); }
});
test("semeja: sinyal putus = tidak menyala dan boleh ditanya lagi; belum dipasang = berhenti bertanya; tamu = tidak bertanya", async () => {
  await buka(); let M = butuh(SEGAR[2]); const o = { game: "jendral", kode: "ABCDE", ke: 1 };
  S.jawab = () => { throw new Error("putus"); }; assert.equal(await M.periksa(o), false); S.jawab = () => ({ data: true, error: null }); assert.equal(await M.periksa(o), true);
  await buka(); M = butuh(SEGAR[2]); S.rpc = []; S.jawab = () => ({ data: null, error: { code: "PGRST202" } }); await M.periksa(o); await M.periksa(o); assert.equal(S.rpc.length, 1);
  await buka(); M = butuh(SEGAR[2]); S.rpc = []; S.uid = null; assert.equal(await M.periksa(o), false); assert.equal(S.rpc.length, 0);
});
