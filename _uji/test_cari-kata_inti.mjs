// Aturan & pembuat kisi Cari Kata Teh (kolam/cari-kata/inti.js). Jalankan: node --test _uji/test_cari-kata_inti.mjs
// API: CONFIG, TEMA, LARANGAN, baru(tingkat, benih)->s, lintasan(a,b,baris,kolom)->[i]|null, jepit(a,r,c,baris,kolom)->i,
// tandai(s,a,b)->{ok,i,sel}, petunjuk(s)->i, bintang(s)->1..3, selesai(s), ulang(s), simpanan(s), dariSimpanan(d)->s|null.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const C = createRequire(import.meta.url)("../kolam/cari-kata/inti.js");
const TINGKAT = ["mudah", "sedang", "sulit"];
const D8 = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
const balik = (w) => w.split("").reverse().join("");

// Pemindai milik uji ini sendiri (tidak memakai kode game): semua kemunculan `kata` di 8 arah, sebagai daftar sel.
function cari(s, kata) {
  const out = [];
  for (let r = 0; r < s.baris; r++) for (let c = 0; c < s.kolom; c++) for (const [dr, dc] of D8) {
    const sel = [];
    for (let k = 0; k < kata.length; k++) {
      const y = r + dr * k, x = c + dc * k;
      if (y < 0 || x < 0 || y >= s.baris || x >= s.kolom || s.huruf[y * s.kolom + x] !== kata[k]) break;
      sel.push(y * s.kolom + x);
    }
    if (sel.length === kata.length) out.push(sel);
  }
  return out;
}
const selKata = (s, k) => Array.from(k.kata, (_, j) => (k.r + k.dr * j) * s.kolom + k.c + k.dc * j);

test("hadiah mati", () => assert.equal(C.CONFIG.hadiah, false));

test("bank kata: 3 tema, minimal 90 kata, 3-9 huruf A-Z, tanpa kembar, tanpa palindrom, tanpa kata terlarang", () => {
  const tema = Object.keys(C.TEMA); assert.equal(tema.length, 3);
  const semua = tema.flatMap((t) => C.TEMA[t].kata);
  assert.ok(semua.length >= 90, "jumlah " + semua.length);
  assert.equal(new Set(semua).size, semua.length, "ada kata kembar: " + semua.filter((w, i) => semua.indexOf(w) !== i));
  for (const t of tema) {
    assert.ok(C.TEMA[t].nama.length > 3);
    assert.ok(C.TEMA[t].kata.length >= 30, t + " " + C.TEMA[t].kata.length);
    assert.ok(C.TEMA[t].kata.filter((w) => w.length <= 8).length >= 20, t + ": kata pendek untuk kisi 8 x 8");
  }
  for (const w of semua) {
    assert.match(w, /^[A-Z]{3,9}$/, w);
    assert.notEqual(w, balik(w), "palindrom " + w);
    assert.ok(!C.LARANGAN.includes(w) && !C.LARANGAN.includes(balik(w)), "terlarang " + w);
    assert.ok(!/OZ$|^OZ/.test(w), w);
  }
  for (const w of ["TEH", "TARIK", "MAHAKAM", "PESUT", "KOI", "TERATAI"]) assert.ok(semua.includes(w), w);
});

test("daftar larangan: pendek, huruf besar, berisi makian umum", () => {
  assert.ok(C.LARANGAN.length >= 15 && C.LARANGAN.length <= 60);
  for (const w of C.LARANGAN) assert.match(w, /^[A-Z]{3,9}$/);
  for (const w of ["ANJING", "BABI", "TAI", "GOBLOK"]) assert.ok(C.LARANGAN.includes(w), w);
});

test("ukuran kisi, jumlah kata, dan arah per tingkat", () => {
  const mau = { mudah: [8, 8, 6, 2], sedang: [10, 10, 8, 4], sulit: [12, 10, 10, 8] };
  for (const t of TINGKAT) {
    const s = C.baru(t, 12345), [b, k, n, arah] = mau[t];
    assert.deepEqual([s.baris, s.kolom, s.kata.length, C.CONFIG.tingkat[t].arah.length], [b, k, n, arah], t);
    assert.equal(s.huruf.length, b * k); assert.match(s.huruf, /^[A-Z]+$/);
    assert.ok(C.TEMA[s.tema]); assert.deepEqual(s.ketemu, []); assert.equal(s.petunjuk, 0); assert.equal(s.detik, 0);
  }
  assert.deepEqual(C.CONFIG.tingkat.mudah.arah, [[0, 1], [1, 0]]);
});

test("benih sama = kisi sama; benih lain = kisi lain", () => {
  for (const t of TINGKAT) {
    assert.deepEqual(C.baru(t, 777), C.baru(t, 777));
    assert.notEqual(C.baru(t, 777).huruf, C.baru(t, 778).huruf);
  }
});

test("300 benih per tingkat: kata tepat di tempat yang dicatat, muncul sekali, arah sesuai tingkat, tanpa kata kasar", () => {
  const temaTerpakai = new Set(), arahTerpakai = { mudah: new Set(), sedang: new Set(), sulit: new Set() };
  for (const t of TINGKAT) for (let b = 1; b <= 300; b++) {
    const s = C.baru(t, b * 2654435761 >>> 0), id = t + " benih " + b, boleh = C.CONFIG.tingkat[t].arah.map(String);
    temaTerpakai.add(s.tema);
    const milik = [];
    for (const k of s.kata) {
      assert.ok(C.TEMA[s.tema].kata.includes(k.kata), id + " " + k.kata + " bukan dari tema");
      assert.ok(boleh.includes(String([k.dr, k.dc])), id + " arah " + k.kata); arahTerpakai[t].add(String([k.dr, k.dc]));
      const sel = selKata(s, k); milik.push(sel);
      sel.forEach((i, j) => { assert.ok(i >= 0 && i < s.huruf.length && (k.c + k.dc * j) >= 0 && (k.c + k.dc * j) < s.kolom, id + " keluar kisi"); assert.equal(s.huruf[i], k.kata[j], id + " " + k.kata); });
      const ada = cari(s, k.kata);
      assert.equal(ada.length, 1, id + ": " + k.kata + " muncul " + ada.length + " kali"); assert.deepEqual(ada[0], sel);
    }
    assert.equal(new Set(s.kata.map((k) => k.kata)).size, s.kata.length, id + " kata kembar");
    // kata kasar: tidak boleh ada di arah mana pun. Satu-satunya pengecualian: seluruhnya di dalam SATU kata daftar (TAI di dalam TERATAI).
    for (const kasar of C.LARANGAN) for (const sel of cari(s, kasar))
      assert.ok(milik.some((m) => sel.every((i) => m.includes(i))), id + ": kata kasar " + kasar + " di sel " + sel);
  }
  assert.equal(temaTerpakai.size, 3, "ketiga tema terpakai");
  assert.equal(arahTerpakai.mudah.size, 2); assert.equal(arahTerpakai.sedang.size, 4); assert.equal(arahTerpakai.sulit.size, 8);
});

test("kotor: menemukan kata kasar di semua arah, kecuali yang seluruhnya di dalam satu kata daftar", () => {
  const kosong = "X".repeat(64).split("");
  const taruh = (w, r, c, dr, dc) => { const g = kosong.slice(); for (let j = 0; j < w.length; j++) g[(r + dr * j) * 8 + c + dc * j] = w[j]; return g.join(""); };
  assert.equal(C.kotor(kosong.join(""), 8, 8, []), null);
  for (const [dr, dc] of D8) assert.equal(C.kotor(taruh("BABI", 4, 4, dr, dc), 8, 8, []), "BABI", "arah " + dr + "," + dc);
  const g = taruh("TERATAI", 0, 0, 0, 1);
  assert.equal(C.kotor(g, 8, 8, []), "TAI");
  assert.equal(C.kotor(g, 8, 8, [{ kata: "TERATAI", r: 0, c: 0, dr: 0, dc: 1 }]), null);
  assert.equal(C.kotor(g, 8, 8, [{ kata: "TERA", r: 0, c: 0, dr: 0, dc: 1 }]), "TAI");
});

test("lintasan: hanya 8 arah lurus", () => {
  assert.deepEqual(C.lintasan(0, 3, 8, 8), [0, 1, 2, 3]);
  assert.deepEqual(C.lintasan(3, 0, 8, 8), [3, 2, 1, 0]);
  assert.deepEqual(C.lintasan(0, 27, 8, 8), [0, 9, 18, 27]);
  assert.deepEqual(C.lintasan(24, 3, 8, 8), [24, 17, 10, 3]);
  assert.deepEqual(C.lintasan(5, 5, 8, 8), [5]);
  assert.equal(C.lintasan(0, 10, 8, 8), null); // langkah kuda
  assert.equal(C.lintasan(0, 64, 8, 8), null); assert.equal(C.lintasan(-1, 3, 8, 8), null); assert.equal(C.lintasan(0, 1.5, 8, 8), null);
  assert.deepEqual(C.lintasan(0, 110, 12, 10), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110]); // kisi 12 baris x 10 kolom
});

test("jepit: jari yang melenceng ditarik ke arah lurus terdekat dan tetap di dalam kisi", () => {
  const at = (r, c) => r * 8 + c;
  assert.equal(C.jepit(at(2, 2), 2, 6, 8, 8), at(2, 6));
  assert.equal(C.jepit(at(2, 2), 3, 6, 8, 8), at(2, 6)); // hampir mendatar
  assert.equal(C.jepit(at(2, 2), 5, 6, 8, 8), at(6, 6)); // hampir miring -> diagonal sepanjang 4
  assert.equal(C.jepit(at(2, 2), 7, 3, 8, 8), at(7, 2)); // hampir tegak
  assert.equal(C.jepit(at(2, 2), 2, 2, 8, 8), at(2, 2));
  assert.equal(C.jepit(at(6, 6), 9, 12, 8, 8), at(7, 7)); // di luar kisi: dipotong
  assert.equal(C.jepit(at(1, 1), -4, -3, 8, 8), at(0, 0));
  for (let a = 0; a < 64; a += 7) for (let r = -2; r < 10; r++) for (let c = -2; c < 10; c++) assert.ok(C.lintasan(a, C.jepit(a, r, c, 8, 8), 8, 8), a + " " + r + " " + c);
});

test("tandai: kata ketemu dari dua arah seret, sekali saja; yang bukan kata ditolak", () => {
  const s = C.baru("sedang", 42), k = s.kata[0], sel = selKata(s, k);
  let h = C.tandai(s, sel[0], sel[sel.length - 1]);
  assert.deepEqual(h, { ok: true, i: 0, sel }); assert.deepEqual(s.ketemu, [0]);
  assert.equal(C.tandai(s, sel[0], sel[sel.length - 1]).ok, false); // sudah ketemu
  const s2 = C.baru("sedang", 42), sel1 = selKata(s2, s2.kata[1]);
  h = C.tandai(s2, sel1[sel1.length - 1], sel1[0]); // diseret dari huruf terakhir
  assert.equal(h.ok, true); assert.equal(h.i, 1); assert.deepEqual(h.sel, sel1);
  assert.equal(C.tandai(s2, sel1[0], sel1[1]).ok, false); // sepotong kata
  assert.equal(C.tandai(s2, 0, 12).ok, false); // tidak lurus
  assert.equal(C.tandai(s2, "0", 3).ok, false);
  assert.deepEqual(s2.ketemu, [1]);
});

test("selesai saat semua kata ketemu; sesudah itu tandai ditolak", () => {
  const s = C.baru("mudah", 9);
  s.kata.forEach((k, i) => { assert.equal(C.selesai(s), false); const sel = selKata(s, k); assert.equal(C.tandai(s, sel[0], sel[sel.length - 1]).i, i); });
  assert.equal(C.selesai(s), true); assert.equal(s.ketemu.length, 6);
});

test("petunjuk: huruf pertama kata yang belum ketemu, dihitung; habis = -1", () => {
  const s = C.baru("mudah", 5);
  const i = C.petunjuk(s); assert.equal(s.petunjuk, 1);
  assert.ok(s.kata.some((k) => k.r * s.kolom + k.c === i));
  s.kata.forEach((k) => { const sel = selKata(s, k); C.tandai(s, sel[0], sel[sel.length - 1]); });
  assert.equal(C.petunjuk(s), -1); assert.equal(s.petunjuk, 1);
  const t = C.baru("mudah", 5), sel0 = selKata(t, t.kata[0]); C.tandai(t, sel0[0], sel0[sel0.length - 1]);
  const j = C.petunjuk(t); assert.ok(t.kata.some((k, x) => x > 0 && k.r * t.kolom + k.c === j), "petunjuk menunjuk kata yang belum ketemu");
});

test("bintang 1-3 dari waktu dan petunjuk", () => {
  const s = C.baru("mudah", 1), batas = C.CONFIG.tingkat.mudah.detik;
  assert.equal(C.bintang(s), 3);
  s.detik = batas; assert.equal(C.bintang(s), 3);
  s.detik = batas + 1; assert.equal(C.bintang(s), 2);
  s.petunjuk = 1; assert.equal(C.bintang(s), 1);
  s.petunjuk = 9; assert.equal(C.bintang(s), 1);
  s.detik = 0; s.petunjuk = 1; assert.equal(C.bintang(s), 2);
  s.petunjuk = 2; assert.equal(C.bintang(s), 1);
  assert.ok(C.CONFIG.tingkat.mudah.detik < C.CONFIG.tingkat.sedang.detik && C.CONFIG.tingkat.sedang.detik < C.CONFIG.tingkat.sulit.detik);
});

test("ulang: kisi sama, temuan, petunjuk, dan waktu kembali nol", () => {
  const s = C.baru("sulit", 31), sel = selKata(s, s.kata[2]); C.tandai(s, sel[0], sel[sel.length - 1]); C.petunjuk(s); s.detik = 50;
  const u = C.ulang(s);
  assert.equal(u.huruf, s.huruf); assert.deepEqual(u.kata, s.kata); assert.deepEqual([u.ketemu, u.petunjuk, u.detik], [[], 0, 0]);
});

test("simpanan: bolak-balik utuh, kisi dihitung ulang dari benih", () => {
  const s = C.baru("sulit", 2024), sel = selKata(s, s.kata[3]); C.tandai(s, sel[0], sel[sel.length - 1]); C.petunjuk(s); s.detik = 77;
  const d = JSON.parse(JSON.stringify(C.simpanan(s)));
  assert.deepEqual(Object.keys(d).sort(), ["benih", "detik", "ketemu", "petunjuk", "tema", "tingkat", "v"]);
  assert.deepEqual(C.dariSimpanan(d), s);
});

test("simpanan rusak atau diubah = null", () => {
  const baik = C.simpanan(C.baru("mudah", 88));
  assert.ok(C.dariSimpanan(baik));
  const rusak = [null, undefined, 5, "x", [], {}, { ...baik, v: 2 }, { ...baik, tingkat: "dewa" }, { ...baik, tingkat: "__proto__" }, { ...baik, benih: -1 }, { ...baik, benih: 1.5 }, { ...baik, benih: "88" },
    { ...baik, benih: 2 ** 32 }, { ...baik, tema: "<img src=x onerror=alert(1)>" }, { ...baik, tema: Object.keys(C.TEMA).find((t) => t !== baik.tema) },
    { ...baik, ketemu: "0" }, { ...baik, ketemu: [6] }, { ...baik, ketemu: [-1] }, { ...baik, ketemu: [0, 0] }, { ...baik, ketemu: [0.5] }, { ...baik, ketemu: [0, 1, 2, 3, 4, 5, 6] },
    { ...baik, petunjuk: -1 }, { ...baik, petunjuk: "1" }, { ...baik, petunjuk: 1000 }, { ...baik, detik: -5 }, { ...baik, detik: 1e9 }, { ...baik, detik: null }];
  rusak.forEach((d, i) => assert.equal(C.dariSimpanan(d), null, "kasus " + i));
});
