// Aturan papan Mahjong Koi di HP (kolam/mahjong/inti.js), dibandingkan dengan tiruan algoritma server (mahjong/setup.sql).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const M = createRequire(import.meta.url)("../kolam/mahjong/inti.js");

// Tata letak sama dengan mj__grid: urut z, y, x.
function layout() {
  const c = [];
  const add = (xs, ys, z) => { for (const y of ys) for (const x of xs) c.push([x, y, z]); };
  const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  add(r(0, 5), r(0, 7), 0); add(r(1, 4), r(1, 6), 1); add(r(2, 3), r(2, 5), 2);
  return c;
}

// Tiruan mj__deal: lepas pasangan bebas acak dari papan penuh, urutan lepas = jawaban.
function deal(rand) {
  const pos = layout(), n = pos.length, probe = pos.map((p) => [...p, "x"]), g = M.grid(probe);
  for (let tries = 1; tries <= 200; tries++) {
    const alive = pos.map(() => true), sol = [];
    let ok = true;
    for (let k = 0; k < n / 2; k++) {
      const free = [];
      for (let i = 0; i < n; i++) if (M.isFree(g, alive, i)) free.push(i);
      if (free.length < 2) { ok = false; break; }
      free.sort(() => rand() - 0.5);
      const [a, b] = free; alive[a] = alive[b] = false; sol.push([a, b]);
    }
    if (ok) {
      const board = pos.map((p) => [...p, ""]);
      sol.forEach(([a, b], k) => { board[a][3] = board[b][3] = "f" + (k % 34); });
      return { board, sol, tries };
    }
  }
  throw new Error("gagal");
}

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test("tata letak 80 ubin, 36 ubin bebas di awal (tepi tiap lapis)", () => {
  const b = layout().map((p) => [...p, "x"]);
  assert.equal(b.length, 80);
  const g = M.grid(b), alive = b.map(() => true);
  assert.equal(b.filter((_, i) => M.isFree(g, alive, i)).length, 16 + 12 + 8);
});

test("papan dari algoritma server selalu bisa diselesaikan dengan jawabannya", () => {
  const rand = rng(7);
  let maxTries = 0;
  for (let i = 0; i < 300; i++) {
    const { board, sol, tries } = deal(rand);
    maxTries = Math.max(maxTries, tries);
    const r = M.replay(board, sol);
    assert.ok(r.ok);
    assert.equal(r.pairs, 40);
  }
  assert.ok(maxTries < 50, "percobaan bagi papan terlalu sering gagal: " + maxTries);
});

test("langkah tidak sah ditolak: ubin tertutup, beda gambar, sama indeks, di luar papan", () => {
  const { board, sol } = deal(rng(3));
  const g = M.grid(board), alive = board.map(() => true);
  const tertutup = board.findIndex((_, i) => !M.isFree(g, alive, i));
  const pasangan = board.findIndex((t, i) => i !== tertutup && t[3] === board[tertutup][3]);
  assert.equal(M.replay(board, [[tertutup, pasangan]]).ok, false);
  const [a] = sol[0];
  const beda = board.findIndex((t, i) => M.isFree(g, alive, i) && t[3] !== board[a][3]);
  assert.equal(M.replay(board, [[a, beda]]).ok, false);
  assert.equal(M.replay(board, [[a, a]]).ok, false);
  assert.equal(M.replay(board, [[a, 999]]).ok, false);
  assert.equal(M.replay(board, [sol[0], sol[0]]).ok, false, "ubin yang sudah diambil tidak bisa diambil lagi");
});

test("freePairs hanya pasangan bebas dengan gambar sama", () => {
  const { board } = deal(rng(11));
  const g = M.grid(board), alive = board.map(() => true);
  for (const [a, b] of M.freePairs(board, g, alive)) {
    assert.equal(board[a][3], board[b][3]);
    assert.ok(M.isFree(g, alive, a) && M.isFree(g, alive, b));
  }
});

test("label & skor", () => {
  assert.equal(M.label("b3"), "Bambu 3");
  assert.equal(M.label("w1"), "Angin Timur");
  assert.equal(M.label("n2"), "Naga Hijau");
  assert.equal(M.score(40, 40, 300), 400 + 1000 + 1200);
  assert.equal(M.score(40, 40, 2000), 1400);
  assert.equal(M.score(12, 40, 100), 120);
});
