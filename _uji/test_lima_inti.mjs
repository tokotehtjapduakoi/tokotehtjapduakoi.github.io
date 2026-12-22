// Aturan & lawan komputer Lima Lampion (kolam/lima-lampion/inti.js). Jalankan: node --test _uji/test_lima_inti.mjs
// WIP: inti.js belum dibuat; uji ini sengaja masih merah (TDD).
// API yang diharapkan: baru(n), taruh(s,i)->{ok,menang:{pemain,garis}|null,seri}, urungkan(s,k)->jumlah,
// dariLangkah(n,langkah)->s|null, langkahKomputer(s,"mudah"|"sedang",acak)->i, CONFIG.hadiah.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const L = createRequire(import.meta.url)("../kolam/lima-lampion/inti.js");
const N = 13, at = (r, c, n = N) => r * n + c;

function posisi(merah, emas, giliran = 1, n = N) {
  const s = L.baru(n);
  for (const [r, c] of merah) s.papan[at(r, c, n)] = 1;
  for (const [r, c] of emas) s.papan[at(r, c, n)] = 2;
  s.giliran = giliran;
  return s;
}
function main(langkah, n = N) {
  const s = L.baru(n);
  let h;
  for (const [r, c] of langkah) h = L.taruh(s, at(r, c, n));
  return { s, h };
}
const garis = (a, b) => {
  const dr = Math.sign(b[0] - a[0]), dc = Math.sign(b[1] - a[1]), k = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  return Array.from({ length: k + 1 }, (_, i) => [a[0] + dr * i, a[1] + dc * i]);
};
// Merah memakai sel di garis; emas diisi di tempat jauh supaya tidak mengganggu.
function selang(merahList, emasJauh) {
  const out = [];
  merahList.forEach((m, i) => { out.push(m); if (i < merahList.length - 1) out.push(emasJauh[i]); });
  return out;
}
const emasJauh = [[12, 0], [12, 2], [12, 4], [12, 6], [12, 8], [12, 10]];

test("menang datar di tepi kiri", () => {
  const { h } = main(selang(garis([0, 0], [0, 4]), emasJauh));
  assert.equal(h.menang.pemain, 1);
  assert.deepEqual([...h.menang.garis].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
});
test("menang tegak di tepi kanan bawah", () => {
  const { h } = main(selang(garis([8, 12], [12, 12]), [[0, 0], [0, 2], [0, 4], [0, 6]]));
  assert.equal(h.menang.pemain, 1);
  assert.equal(h.menang.garis.length, 5);
});
test("menang miring turun", () => {
  const { h } = main(selang(garis([2, 3], [6, 7]), emasJauh));
  assert.equal(h.menang.pemain, 1);
});
test("menang miring naik sampai pojok", () => {
  const { h } = main(selang(garis([12, 8], [8, 12]), [[0, 0], [0, 2], [0, 4], [0, 6]]));
  assert.equal(h.menang.pemain, 1);
  assert.ok(h.menang.garis.includes(at(8, 12)) && h.menang.garis.includes(at(12, 8)));
});
test("enam sejajar menang (gomoku bebas), garis berisi enam", () => {
  const m = [[5, 0], [5, 1], [5, 2], [5, 4], [5, 5], [5, 3]];
  const { s, h } = main(selang(m, emasJauh));
  assert.equal(h.menang.pemain, 1);
  assert.equal(h.menang.garis.length, 6);
  assert.ok(s.selesai);
});
test("empat sejajar belum menang", () => {
  const { h } = main(selang(garis([3, 3], [3, 6]), emasJauh));
  assert.equal(h.ok, true);
  assert.equal(h.menang, null);
});
test("sel terisi ditolak dan giliran tidak berubah", () => {
  const s = L.baru(N);
  L.taruh(s, at(6, 6));
  const h = L.taruh(s, at(6, 6));
  assert.equal(h.ok, false);
  assert.equal(s.giliran, 2);
  assert.equal(s.langkah.length, 1);
});
test("tidak bisa menaruh setelah permainan selesai", () => {
  const { s } = main(selang(garis([0, 0], [0, 4]), emasJauh));
  assert.equal(L.taruh(s, at(9, 9)).ok, false);
});
test("papan penuh tanpa lima = seri", () => {
  // pola 2x2 berselang -> tidak ada lima di arah mana pun (papan 5x5)
  const n = 5, s = L.baru(n), urut = [], m = [], e = [];
  const warna = (r, c) => ((Math.floor(c / 2) + r) % 2 === 0 ? 1 : 2);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) (warna(r, c) === 1 ? m : e).push(at(r, c, n));
  for (let i = 0; i < m.length; i++) { urut.push(m[i]); if (e[i] != null) urut.push(e[i]); }
  let h;
  for (const i of urut) { h = L.taruh(s, i); assert.equal(h.ok, true); }
  assert.equal(h.menang, null);
  assert.equal(h.seri, true);
  assert.ok(s.selesai);
});
test("urungkan mengembalikan sel dan giliran", () => {
  const s = L.baru(N);
  L.taruh(s, at(6, 6)); L.taruh(s, at(6, 7));
  assert.equal(L.urungkan(s, 1), 1);
  assert.equal(s.papan[at(6, 7)], 0);
  assert.equal(s.giliran, 2);
  assert.equal(L.urungkan(s, 5), 1);
  assert.equal(s.giliran, 1);
  assert.equal(L.urungkan(s, 1), 0);
});
test("urungkan setelah menang membuka permainan lagi", () => {
  const { s } = main(selang(garis([0, 0], [0, 4]), emasJauh));
  L.urungkan(s, 1);
  assert.equal(s.selesai, null);
  assert.equal(L.taruh(s, at(9, 9)).ok, true);
});
test("ulang dari daftar langkah (lanjut setelah refresh)", () => {
  const { s } = main([[6, 6], [6, 7], [7, 7]]);
  const t = L.dariLangkah(N, s.langkah);
  assert.deepEqual([...t.papan], [...s.papan]);
  assert.equal(t.giliran, s.giliran);
  assert.equal(L.dariLangkah(N, [0, 0]), null); // langkah rusak
});

for (const lv of ["mudah", "sedang"]) {
  test(`${lv}: komputer selalu menyelesaikan empatnya sendiri`, () => {
    for (let k = 0; k < 20; k++) {
      // emas (komputer) punya empat tertutup kiri; merah punya tiga terbuka (godaan untuk diblok)
      const s = posisi([[2, 2], [2, 3], [2, 4], [6, 0]], [[6, 1], [6, 2], [6, 3], [6, 4]], 2);
      assert.equal(L.langkahKomputer(s, lv), at(6, 5));
    }
  });
  test(`${lv}: komputer memotong empat lawan (juga empat berlubang)`, () => {
    for (let k = 0; k < 20; k++) {
      const s = posisi([[4, 4], [4, 5], [4, 6], [4, 7]], [[4, 3], [9, 9], [9, 11]], 2);
      assert.equal(L.langkahKomputer(s, lv), at(4, 8));
      const t = posisi([[3, 2], [3, 3], [3, 5], [3, 6]], [[9, 9], [9, 11], [10, 3]], 2);
      assert.equal(L.langkahKomputer(t, lv), at(3, 4));
    }
  });
  test(`${lv}: komputer memotong empat terbuka lawan`, () => {
    for (let k = 0; k < 20; k++) {
      const s = posisi([[7, 3], [7, 4], [7, 5], [7, 6]], [[0, 0], [0, 12], [12, 0]], 2);
      assert.ok([at(7, 2), at(7, 7)].includes(L.langkahKomputer(s, lv)));
    }
  });
}
test("sedang: komputer memotong tiga terbuka lawan", () => {
  for (let k = 0; k < 20; k++) {
    const s = posisi([[6, 4], [6, 5], [6, 6]], [[0, 0], [12, 12]], 2);
    assert.ok([at(6, 3), at(6, 7)].includes(L.langkahKomputer(s, "sedang")));
    const t = posisi([[3, 3], [4, 4], [5, 5]], [[0, 12], [12, 0]], 2);
    assert.ok([at(2, 2), at(6, 6)].includes(L.langkahKomputer(t, "sedang")));
  }
});
test("langkah pertama komputer di tengah papan kosong", () => {
  assert.equal(L.langkahKomputer(L.baru(N), "sedang"), at(6, 6));
});
test("komputer menjawab di bawah 200 ms (13x13, papan ramai)", () => {
  const s = L.baru(N);
  let r = 7;
  const acak = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 60 && !s.selesai; k++) {
    const t0 = performance.now();
    const i = L.langkahKomputer(s, k % 3 ? "sedang" : "mudah", acak);
    assert.ok(performance.now() - t0 < 200, "terlalu lama");
    L.taruh(s, i);
  }
});
test("komputer tidak pernah memilih sel terisi", () => {
  const s = L.baru(N);
  for (let k = 0; k < 120 && !s.selesai; k++) {
    const i = L.langkahKomputer(s, k % 2 ? "mudah" : "sedang");
    assert.equal(s.papan[i], 0);
    L.taruh(s, i);
  }
});
test("config hadiah mati", () => {
  assert.equal(L.CONFIG.hadiah, false);
});
