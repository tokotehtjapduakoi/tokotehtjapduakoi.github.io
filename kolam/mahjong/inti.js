/* Mahjong Koi: aturan papan (dipakai halaman dan uji Node). Server tetap memeriksa ulang semua langkah. */
(function (root) {
  "use strict";
  // board: [[x, y, z, ubin], ...] dari server. Ubin bebas = tidak tertutup ubin tepat di atasnya
  // DAN sisi kiri atau kanan (lapis yang sama) kosong. Sama dengan mj__free di mahjong/setup.sql.
  function grid(board) {
    const at = new Map(board.map((t, i) => [t[0] + "," + t[1] + "," + t[2], i]));
    const get = (x, y, z) => (at.has(x + "," + y + "," + z) ? at.get(x + "," + y + "," + z) : -1);
    return board.map(([x, y, z]) => ({ up: get(x, y, z + 1), left: get(x - 1, y, z), right: get(x + 1, y, z) }));
  }
  function isFree(g, alive, i) {
    if (!alive[i]) return false;
    const n = g[i];
    if (n.up >= 0 && alive[n.up]) return false;
    return !(n.left >= 0 && alive[n.left] && n.right >= 0 && alive[n.right]);
  }
  function freePairs(board, g, alive) {
    const free = [];
    for (let i = 0; i < board.length; i++) if (isFree(g, alive, i)) free.push(i);
    const out = [];
    for (let a = 0; a < free.length; a++)
      for (let b = a + 1; b < free.length; b++)
        if (board[free[a]][3] === board[free[b]][3]) out.push([free[a], free[b]]);
    return out;
  }
  // Putar ulang langkah seperti server. Mengembalikan {alive, ok, pairs}.
  function replay(board, moves) {
    const g = grid(board), alive = board.map(() => true);
    let pairs = 0;
    for (const [a, b] of moves) {
      if (a === b || !(a in board) || !(b in board) || board[a][3] !== board[b][3] ||
          !isFree(g, alive, a) || !isFree(g, alive, b)) return { alive, ok: false, pairs };
      alive[a] = alive[b] = false; pairs++;
    }
    return { alive, ok: true, pairs };
  }
  const SUIT = { k: "Karakter", b: "Bambu", d: "Bulat" };
  const ANGIN = ["Timur", "Selatan", "Barat", "Utara"], NAGA = ["Naga Merah", "Naga Hijau", "Naga Putih"];
  function label(f) {
    const s = f[0], v = +f.slice(1);
    if (SUIT[s]) return SUIT[s] + " " + v;
    if (s === "w") return "Angin " + ANGIN[v - 1];
    return NAGA[v - 1];
  }
  // Skor sama dengan server (untuk tampilan sebelum hasil resmi datang).
  const score = (pairs, total, secs) => pairs * 10 + (pairs === total ? 1000 + Math.max(0, 900 - secs) * 2 : 0);
  const api = { grid, isFree, freePairs, replay, label, score };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MjInti = api;
})(typeof window !== "undefined" ? window : globalThis);
