// Uji aturan Perang Kapal Mahakam (kolam/perang-kapal/inti.js): menaruh kapal, menembak, lawan komputer, dan main jauh yang terkunci hash.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const I = createRequire(import.meta.url)("../kolam/perang-kapal/inti.js");

// acak berbenih supaya hasil uji tetap
function dadu(b) { return () => { b |= 0; b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// 8x8: kapal 4,3,3,2 berjajar di kolom kiri baris 0,2,4,6
const S8 = [[0, 0], [16, 0], [32, 0], [48, 0]], S8B = [[8, 0], [24, 0], [40, 0], [56, 0]];
const sel = (n, sus) => sus.flatMap(([p, a], k) => I.petak(n, I.armada(n)[k].panjang, p, a));

test("hadiah mati", () => assert.equal(I.CONFIG.hadiah, false));

test("armada: 10x10 = 5,4,3,3,2 dan 8x8 = 4,3,3,2", () => {
  assert.deepEqual(I.armada(10).map((k) => k.panjang), [5, 4, 3, 3, 2]);
  assert.deepEqual(I.armada(8).map((k) => k.panjang), [4, 3, 3, 2]);
});

test("petak kapal: mendatar, tegak, dan keluar papan", () => {
  assert.deepEqual(I.petak(8, 3, 9, 0), [9, 10, 11]);
  assert.deepEqual(I.petak(8, 3, 9, 1), [9, 17, 25]);
  assert.equal(I.petak(8, 3, 6, 0), null); // tidak menyambung ke baris berikutnya
  assert.equal(I.petak(8, 3, 48, 1), null);
  assert.equal(I.petak(8, 3, -1, 0), null);
  assert.equal(I.petak(8, 3, 1.5, 0), null);
  assert.equal(I.petak(8, 3, 1, 2), null);
});

test("pas: kapal yang kepanjangan digeser masuk papan", () => {
  assert.equal(I.pas(8, 3, 7, 0), 5);
  assert.equal(I.pas(8, 3, 63, 1), 47);
  assert.equal(I.pas(8, 3, 9, 0), 9);
});

test("kapal tidak boleh menumpuk, boleh bersebelahan", () => {
  const s = [[0, 0], null, null, null];
  assert.equal(I.bisa(8, s, 1, 3, 1), "tumpuk");
  assert.equal(I.bisa(8, s, 1, 8, 0), "ok");
  assert.equal(I.bisa(8, s, 1, 6, 0), "keluar");
  assert.equal(I.bisa(8, s, 0, 1, 0), "ok"); // memindah kapal sendiri tidak menabrak tempat lamanya
});

test("susunan sah: lengkap, di dalam papan, tidak menumpuk, bentuk benar", () => {
  assert.ok(I.sah(8, S8));
  for (const x of [null, {}, [], S8.slice(1), [...S8, [60, 0]], [[0, 0], [1, 0], [32, 0], [48, 0]], [[0, 0], null, [32, 0], [48, 0]], [["0", 0], [16, 0], [32, 0], [48, 0]], [[0, 0, 1], [16, 0], [32, 0], [48, 0]]])
    assert.ok(!I.sah(8, x), JSON.stringify(x));
  assert.ok(!I.sah(9, S8));
});

test("acak: 400 susunan selalu sah dan bervariasi", () => {
  const r = dadu(5), beda = new Set();
  for (let i = 0; i < 400; i++) { const n = i % 2 ? 8 : 10, s = I.acak(n, r); assert.ok(I.sah(n, s)); beda.add(JSON.stringify(s)); }
  assert.ok(beda.size > 390);
});

test("tembakan: meleset, kena, tenggelam membawa letak kapal", () => {
  const p = I.papanBaru(8), t = (x) => { const j = I.jawab(p, S8, x); assert.ok(I.catat(p, x, j)); return j; };
  assert.deepEqual(t(63), { h: 0 });
  assert.deepEqual(t(48), { h: 1 });
  assert.deepEqual(t(49), { h: 2, k: [3, 48, 0] });
  assert.deepEqual([p.sel[63], p.sel[48], p.sel[49], p.sel[0]], [1, 3, 3, 0]);
  assert.deepEqual(p.karam, [[3, 48, 0]]);
});

test("jawaban mustahil ditolak dan papan tidak berubah", () => {
  const p = I.papanBaru(8); I.catat(p, 0, { h: 1 }); I.catat(p, 9, { h: 0 });
  const sebelum = JSON.stringify(p);
  for (const [x, j] of [[0, { h: 0 }], [64, { h: 0 }], [-1, { h: 0 }], ["1", { h: 0 }], [1, null], [1, { h: 3 }], [1, { h: 2 }],
    [1, { h: 2, k: [0, 0, 0] }],      // belum semua petaknya kena
    [1, { h: 2, k: [3, 1, 1] }],      // memakai petak yang meleset
    [8, { h: 2, k: [3, 0, 0] }],      // kapal tidak melewati petak yang ditembak
    [1, { h: 2, k: [9, 0, 0] }], [1, { h: 2, k: "x" }]]) assert.ok(!I.catat(p, x, j), JSON.stringify([x, j]));
  assert.equal(JSON.stringify(p), sebelum);
  assert.ok(I.catat(p, 1, { h: 2, k: [3, 0, 0] }));
  I.catat(p, 20, { h: 1 }); assert.ok(!I.catat(p, 21, { h: 2, k: [3, 20, 0] }), "kapal yang sama tidak karam dua kali");
});

test("giliran: satu tembakan lalu gantian, kena maupun tidak", () => {
  const s = I.baru(8, false, S8, S8B);
  assert.equal(s.giliran, 1);
  assert.equal(I.tembak(s, 8).h, 1); assert.equal(s.giliran, 2);
  assert.equal(I.tembak(s, 63).h, 0); assert.equal(s.giliran, 1);
  assert.equal(I.tembak(s, 8), null); // petak yang sama
  assert.equal(s.giliran, 1);
});

test("pilihan kena boleh tembak lagi", () => {
  const s = I.baru(8, true, S8, S8B);
  I.tembak(s, 8); assert.equal(s.giliran, 1);
  I.tembak(s, 63); assert.equal(s.giliran, 2);
});

test("menang saat semua kapal lawan tenggelam, lalu permainan berhenti", () => {
  const s = I.baru(8, true, S8, S8B); let h;
  for (const p of sel(8, S8B)) h = I.tembak(s, p);
  assert.equal(h.h, 2); assert.equal(s.pemenang, 1);
  assert.equal(I.tembak(s, 63), null);
});

test("dariLangkah: memulihkan simpanan, menolak yang rusak", () => {
  const s = I.baru(10, false, I.acak(10, dadu(1)), I.acak(10, dadu(2)));
  for (const p of [5, 9, 55, 2]) I.tembak(s, p);
  const u = I.dariLangkah(10, false, s.susun[1], s.susun[2], s.langkah);
  assert.deepEqual(u, s);
  for (const l of [null, "x", [5, 9, 5], [100], [1.5], new Array(300).fill(0)]) assert.equal(I.dariLangkah(10, false, s.susun[1], s.susun[2], l), null);
  assert.equal(I.dariLangkah(8, false, S8, [[0, 0]], []), null);
});

/* ---------- lawan komputer ---------- */
function habiskan(n, level, r) { const sus = I.acak(n, r), p = I.papanBaru(n); let k = 0; while (!I.habis(p)) { const x = I.pilihTembakan(p, level, r); assert.equal(p.sel[x], 0, "hanya petak yang belum ditembak"); assert.ok(I.catat(p, x, I.jawab(p, sus, x))); k++; } return k; }

test("komputer tidak mengintip: pemilih hanya membaca n, sel, dan karam dari papan tembakan", () => {
  for (const level of ["mudah", "sedang", "sulit"]) {
    const p = I.papanBaru(8); I.catat(p, 27, { h: 1 });
    const dibaca = new Set(), intip = new Proxy(p, { get(o, k) { dibaca.add(k); return o[k]; }, ownKeys() { throw new Error("menyisir isi papan"); } });
    I.pilihTembakan(intip, level, dadu(3));
    for (const k of dibaca) assert.ok(["n", "sel", "karam"].includes(k), level + " membaca " + String(k));
  }
  assert.equal(I.pilihTembakan.length, 3); // papan, tingkat, dadu: tidak ada jalan untuk susunan kapal
  const s = I.baru(8, false, S8, S8B);
  assert.deepEqual(Object.keys(s.papan[2]).sort(), ["karam", "n", "sel"]);
  const t = I.baru(8, false, [[4, 1], [16, 0], [40, 0], [62, 0]], S8B); // susunanku berbeda, pilihan komputer harus sama
  for (const level of ["mudah", "sedang", "sulit"]) assert.equal(I.pilihTembakan(s.papan[2], level, dadu(8)), I.pilihTembakan(t.papan[2], level, dadu(8)));
});

test("Sedang memburu di sekitar yang kena, lalu meneruskan garisnya", () => {
  for (let b = 0; b < 40; b++) {
    const p = I.papanBaru(8); I.catat(p, 27, { h: 1 });
    assert.ok([19, 35, 26, 28].includes(I.pilihTembakan(p, "sedang", dadu(b))));
    I.catat(p, 28, { h: 1 });
    assert.ok([26, 29].includes(I.pilihTembakan(p, "sedang", dadu(b))));
  }
});

test("Sulit juga menyelesaikan kapal yang sudah kena", () => {
  const p = I.papanBaru(8); I.catat(p, 27, { h: 1 }); I.catat(p, 28, { h: 1 });
  for (let b = 0; b < 20; b++) assert.ok([26, 29].includes(I.pilihTembakan(p, "sulit", dadu(b))));
});

test("tingkat komputer benar-benar berurutan (rata-rata tembakan sampai habis)", () => {
  for (const n of [8, 10]) {
    const rata = {}; for (const l of ["mudah", "sedang", "sulit"]) { const r = dadu(11); let j = 0; for (let i = 0; i < 120; i++) j += habiskan(n, l, r); rata[l] = j / 120; }
    assert.ok(rata.mudah > rata.sedang + 5 && rata.sedang > rata.sulit + 2, n + ": " + JSON.stringify(rata));
  }
});

/* ---------- main jauh ---------- */
const KODE = "ABCDE", G1 = "0".repeat(31) + "1", G2 = "f".repeat(32);
async function mulaiJauh(s1 = S8, s2 = S8B, lagi = 0) {
  const j = I.jBaru();
  assert.ok(I.jLangkah(j, { t: "atur", n: 8, l: lagi }));
  assert.ok(I.jLangkah(j, { t: "ikat", h: await I.ikat(KODE, 1, 8, s1, G1) }));
  assert.ok(I.jLangkah(j, { t: "ikat", h: await I.ikat(KODE, 2, 8, s2, G2) }));
  return j;
}
function tembakJauh(j, p, sus) { assert.ok(I.jLangkah(j, { t: "tembak", p }), "tembak " + p); assert.ok(I.jLangkah(j, { t: "jawab", ...I.jawab(j.papan[j.giliran], sus[3 - j.giliran], p) }), "jawab " + p); }
// 1 menembaki semua kapal 2; 2 menembak petak kosong baris bawah ke atas
async function sampaiHabis(j, jawabDua) {
  const kosong = [...Array(64).keys()].reverse(); const sus = [0, S8, jawabDua || S8B];
  for (const p of sel(8, S8B)) { if (j.fase !== "tembak") break; tembakJauh(j, p, sus); if (j.fase === "tembak") tembakJauh(j, kosong.shift(), sus); }
}

test("jauh: urutan pelaku tetap dan permainan jujur dinyatakan sah", async () => {
  const j = await mulaiJauh();
  assert.deepEqual([j.fase, j.siapa, j.giliran], ["tembak", 1, 1]);
  await sampaiHabis(j);
  assert.deepEqual([j.fase, j.siapa, j.pemenang], ["buka", 1, 1]);
  assert.ok(I.jLangkah(j, { t: "buka", s: S8, g: G1 })); assert.ok(I.jLangkah(j, { t: "buka", s: S8B, g: G2 }));
  assert.equal(j.fase, "selesai");
  assert.equal(await I.jPeriksa(j, KODE), true);
  assert.equal(await I.jPeriksa(j, "ABCDF"), false, "ikatan terkunci ke kode ruang");
});

test("jauh: tidak ada langkah sebelum akhir yang memuat susunan atau garam", async () => {
  const j = await mulaiJauh(); await sampaiHabis(j);
  assert.ok(!j.langkah.some((e) => e.t === "buka" || "s" in e || "g" in e));
  assert.match(j.langkah[1].h, /^[0-9a-f]{64}$/);
  assert.notEqual(j.langkah[1].h, await I.ikat(KODE, 1, 8, S8, G2), "garam ikut dikunci");
});

test("jauh: susunan yang diganti di akhir ketahuan", async () => {
  const j = await mulaiJauh(); await sampaiHabis(j);
  I.jLangkah(j, { t: "buka", s: S8, g: G1 });
  assert.ok(I.jLangkah(j, { t: "buka", s: [[8, 0], [24, 0], [40, 0], [58, 0]], g: G2 })); // sah bentuknya, bukan yang dikunci
  assert.equal(await I.jPeriksa(j, KODE), false);
});

test("jauh: jawaban bohong ketahuan walau susunannya cocok dengan ikatan", async () => {
  const j = await mulaiJauh(); const sus = [0, S8, S8B];
  assert.ok(I.jLangkah(j, { t: "tembak", p: 8 })); assert.ok(I.jLangkah(j, { t: "jawab", h: 0 })); // sebenarnya kena
  tembakJauh(j, 63, sus);
  for (let i = 62; j.fase === "tembak"; i--) { // semua petak lain ditembak dan dijawab jujur
    const p = j.papan[1].sel.findIndex((v) => !v); tembakJauh(j, p, sus); if (j.fase === "tembak") tembakJauh(j, i, sus);
    assert.ok(i >= 0);
  }
  assert.equal(j.pemenang, 0, "kapal tidak bisa habis: tidak ada pemenang");
  I.jLangkah(j, { t: "buka", s: S8, g: G1 }); I.jLangkah(j, { t: "buka", s: S8B, g: G2 });
  assert.equal(await I.jPeriksa(j, KODE), false);
});

test("jauh: tamu tidak bisa menyalin ikatan dan bukaan pembuat ruang", async () => {
  const h = await I.ikat(KODE, 1, 8, S8, G1);
  assert.notEqual(h, await I.ikat(KODE, 2, 8, S8, G1));
});

test("jauh: kapal dipindah di tengah tetap menghasilkan jawaban yang bisa dicatat, lalu tidak sah", async () => {
  const j = await mulaiJauh(); const pindah = [[8, 0], [24, 0], [40, 0], [57, 1 - 1]];
  await sampaiHabis(j, pindah);
  for (let i = 0; j.fase === "tembak"; i++) { const w = j.papan[j.giliran]; tembakJauh(j, w.sel.findIndex((v) => !v), [0, S8, pindah]); assert.ok(i < 130); }
  I.jLangkah(j, { t: "buka", s: S8, g: G1 }); assert.ok(I.jLangkah(j, { t: "buka", s: pindah, g: G2 }));
  assert.equal(await I.jPeriksa(j, KODE), false);
});

test("jauh: pesan yang salah bentuk atau salah urutan ditolak tanpa mengubah keadaan", async () => {
  const awal = I.jBaru();
  for (const e of [null, 1, "x", [], {}, { t: "atur" }, { t: "atur", n: 9, l: 0 }, { t: "atur", n: 8, l: "ya" }, { t: "ikat", h: "a".repeat(64) }, { t: "tembak", p: 1 }]) assert.ok(!I.jLangkah(awal, e), JSON.stringify(e));
  assert.deepEqual(awal, I.jBaru());
  I.jLangkah(awal, { t: "atur", n: 8, l: 0 });
  for (const h of ["A".repeat(64), "a".repeat(63), "<img src=x>", 5, null]) assert.ok(!I.jLangkah(awal, { t: "ikat", h }));
  const j = await mulaiJauh(), foto = JSON.stringify(j);
  for (const e of [{ t: "tembak", p: 64 }, { t: "tembak", p: -1 }, { t: "tembak", p: "3" }, { t: "tembak", p: 1.5 }, { t: "jawab", h: 0 }, { t: "buka", s: S8, g: G1 }, { t: "__proto__" }]) assert.ok(!I.jLangkah(j, e));
  assert.equal(JSON.stringify(j), foto);
  I.jLangkah(j, { t: "tembak", p: 8 });
  for (const e of [{ t: "tembak", p: 9 }, { t: "jawab", h: 2 }, { t: "jawab", h: 2, k: [0, 8, 0] }, { t: "jawab", h: "1" }]) assert.ok(!I.jLangkah(j, e));
  await (async () => { const a = await mulaiJauh(); await sampaiHabis(a); for (const e of [{ t: "buka", s: S8, g: "x" }, { t: "buka", s: [[0, 0]], g: G1 }, { t: "buka", s: "x", g: G1 }]) assert.ok(!I.jLangkah(a, e)); })();
});

test("jauh: isi tambahan dari lawan dibuang, tidak ikut tersimpan", () => {
  const j = I.jBaru(); I.jLangkah(j, { t: "atur", n: 8, l: 1, html: "<b>x</b>" });
  assert.deepEqual(j.langkah, [{ t: "atur", n: 8, l: 1 }]);
});

test("jauh: daftar lengkap bisa diputar ulang, daftar rusak ditolak", async () => {
  const j = await mulaiJauh(); await sampaiHabis(j);
  assert.deepEqual(I.jDari(JSON.parse(JSON.stringify(j.langkah))), j);
  for (const l of [null, {}, [{ t: "tembak", p: 1 }], [...j.langkah, { t: "jawab", h: 0 }], new Array(5000).fill({ t: "atur", n: 8, l: 0 })]) assert.equal(I.jDari(l), null);
});

test("garam: 32 tanda heksa dan selalu baru", () => {
  const a = I.garam(); assert.match(a, /^[0-9a-f]{32}$/); assert.notEqual(a, I.garam());
});
