// Aturan Ludo Karavan (kolam/ludo/inti.js): papan, keluar kandang, makan, petak aman, rumah pas, giliran, komputer.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const L = createRequire(import.meta.url)("../kolam/ludo/inti.js");
const P = (...jenis) => jenis.map((j) => ({ jenis: j }));
// state siap pakai: bidak[i] = 4 langkah pemain i
const buat = (bidak, o = {}) => { const s = L.mulai(P(...bidak.map(() => "orang"))); bidak.forEach((b, i) => { s.pemain[i].bidak = b.slice(); }); return Object.assign(s, o); };

test("hadiah mati", () => { assert.equal(L.CONFIG.hadiah, false); });

test("lintasan: 52 petak berbeda, bersambung, di dalam lengan silang 15 x 15", () => {
  assert.equal(L.LINTAS.length, 52);
  assert.equal(new Set(L.LINTAS.map(String)).size, 52);
  L.LINTAS.forEach(([r, c], i) => {
    const [r2, c2] = L.LINTAS[(i + 1) % 52];
    assert.ok(Math.abs(r - r2) <= 1 && Math.abs(c - c2) <= 1, `petak ${i} bersambung`);
    assert.ok(r >= 0 && r < 15 && c >= 0 && c < 15);
    assert.ok((r >= 6 && r <= 8) || (c >= 6 && c <= 8), `petak ${i} di lengan`);
    assert.ok(!(r >= 6 && r <= 8 && c >= 6 && c <= 8), `petak ${i} bukan di tengah`);
  });
});

test("tiap kursi: mulai berjarak 13, lorong 5 petak + rumah di tengah, bersambung dari langkah 50", () => {
  for (let k = 0; k < 4; k++) {
    assert.equal(L.petak(k, 0), k * 13);
    assert.deepEqual(L.letak(k, 0), L.LINTAS[k * 13]);
    assert.equal(L.LORONG[k].length, 6);
    let [r, c] = L.letak(k, 50);
    for (let p = 51; p <= 56; p++) { const [r2, c2] = L.letak(k, p); assert.equal(Math.abs(r - r2) + Math.abs(c - c2), 1, `kursi ${k} langkah ${p}`); r = r2; c = c2; }
    assert.ok(r >= 6 && r <= 8 && c >= 6 && c <= 8, "rumah di tengah");
    L.LORONG[k].forEach((x) => assert.ok(!L.LINTAS.some((y) => String(y) === String(x)), "lorong bukan lintasan"));
  }
  assert.deepEqual(L.KURSI[2], [0, 2]);
});

test("petak aman: 4 petak mulai + 4 bintang, dan seluruh lorong rumah", () => {
  assert.equal(L.AMAN.length, 8);
  for (let k = 0; k < 4; k++) { assert.ok(L.aman(k, 0)); assert.ok(L.aman(k, 8)); assert.ok(!L.aman(k, 1)); assert.ok(L.aman(k, 51)); }
  assert.ok(L.aman(0, 13)); // petak mulai kursi 1 aman juga untuk kursi 0
});

test("mulai: 2 sampai 4 pemain, semua bidak di kandang", () => {
  assert.throws(() => L.mulai(P("orang")));
  assert.throws(() => L.mulai(P("a", "b", "c", "d", "e")));
  const s = L.mulai(P("orang", "komputer", "komputer"));
  assert.deepEqual(s.pemain.map((p) => p.kursi), [0, 1, 2]);
  assert.ok(s.pemain.every((p) => p.bidak.every((x) => x === -1)));
  assert.ok(L.cekState(s));
});

test("keluar kandang perlu 6; selain 6 giliran lewat", () => {
  const s = L.mulai(P("orang", "orang"));
  const a = L.lempar(s, 3);
  assert.deepEqual(a.sah, []); assert.equal(a.s.giliran, 1); assert.equal(a.s.dadu, null);
  assert.equal(s.giliran, 0, "state lama tidak diubah");
  const b = L.lempar(s, 6);
  assert.deepEqual(b.sah, [0, 1, 2, 3]); assert.equal(b.s.dadu, 6); assert.equal(b.s.giliran, 0);
  assert.throws(() => L.lempar(b.s, 2), /pilih bidak/);
  const c = L.jalan(b.s, 2);
  assert.ok(c.keluar); assert.deepEqual(c.jalur, [0]); assert.equal(c.s.pemain[0].bidak[2], 0);
  assert.ok(c.lagi); assert.equal(c.s.giliran, 0); assert.equal(c.s.enam, 1); assert.equal(c.s.dadu, null);
});

test("angka 6 = lempar lagi; 6 ketiga berturut-turut hangus", () => {
  let s = L.mulai(P("orang", "orang"));
  s = L.jalan(L.lempar(s, 6).s, 0).s;
  s = L.jalan(L.lempar(s, 6).s, 0).s;
  assert.equal(s.enam, 2); assert.equal(s.pemain[0].bidak[0], 6);
  const h = L.lempar(s, 6);
  assert.ok(h.hangus); assert.equal(h.s.giliran, 1); assert.equal(h.s.enam, 0);
  assert.deepEqual(h.s.pemain[0].bidak, [6, -1, -1, -1], "bidak tidak bergerak");
  // bukan 6 pada lemparan ketiga: jalan biasa lalu giliran pindah
  const n = L.jalan(L.lempar(s, 2).s, 0);
  assert.equal(n.s.pemain[0].bidak[0], 8); assert.equal(n.s.giliran, 1); assert.equal(n.s.enam, 0);
});

test("makan: mendarat di bidak lawan, lawan pulang ke kandang", () => {
  // pemain 0 (kursi 0) langkah 10 = petak 10; pemain 1 (kursi 2) langkah 39 = petak (26+39)%52 = 13? pakai langkah 38 = petak 12
  const s = buat([[10, -1, -1, -1], [38, -1, -1, -1]]);
  assert.equal(L.petak(2, 38), 12);
  const ev = L.jalan(L.lempar(s, 2).s, 0);
  assert.deepEqual(ev.makan, [{ pemain: 1, bidak: 0 }]);
  assert.equal(ev.s.pemain[1].bidak[0], -1); assert.equal(ev.s.pemain[0].bidak[0], 12);
  assert.equal(ev.s.giliran, 1, "makan tidak memberi lemparan tambahan");
});

test("petak aman: tidak bisa makan di petak mulai dan petak bintang", () => {
  // petak 13 = mulai kursi 1 (aman); pemain 1 (kursi 2) langkah 39 = petak 13
  const s = buat([[11, -1, -1, -1], [39, -1, -1, -1]]);
  const ev = L.jalan(L.lempar(s, 2).s, 0);
  assert.deepEqual(ev.makan, []); assert.equal(ev.s.pemain[1].bidak[0], 39);
  // petak bintang 8: pemain 1 langkah 34 = petak 8
  const t = buat([[5, -1, -1, -1], [34, -1, -1, -1]]);
  assert.equal(L.jalan(L.lempar(t, 3).s, 0).makan.length, 0);
  assert.ok(L.cekState(L.jalan(L.lempar(t, 3).s, 0).s));
});

test("bidak sendiri boleh sepetak, tidak saling makan", () => {
  const s = buat([[10, 12, -1, -1], [-1, -1, -1, -1]]);
  const ev = L.jalan(L.lempar(s, 2).s, 0);
  assert.deepEqual(ev.makan, []); assert.deepEqual(ev.s.pemain[0].bidak, [12, 12, -1, -1]);
});

test("masuk rumah harus angka pas", () => {
  const s = buat([[53, 56, 56, 56], [-1, -1, -1, -1]]);
  const lebih = L.lempar(s, 4);
  assert.deepEqual(lebih.sah, []); assert.equal(lebih.s.giliran, 1);
  const enam = L.lempar(s, 6);   // 6 tanpa langkah sah: tetap lempar lagi
  assert.deepEqual(enam.sah, []); assert.ok(enam.lagi); assert.equal(enam.s.giliran, 0); assert.equal(enam.s.enam, 1);
  const pas = L.lempar(s, 3);
  assert.deepEqual(pas.sah, [0]);
  const ev = L.jalan(pas.s, 0);
  assert.ok(ev.rumah && ev.menang); assert.ok(ev.s.selesai); assert.equal(ev.s.pemenang, 0);
  assert.throws(() => L.lempar(ev.s, 1), /selesai/);
  assert.throws(() => L.jalan(pas.s, 1), /tidak bisa jalan/);
});

test("lorong rumah: lewat langkah 50 masuk lorong, tidak terus memutar", () => {
  const s = buat([[49, -1, -1, -1], [-1, -1, -1, -1]]);
  const ev = L.jalan(L.lempar(s, 4).s, 0);
  assert.deepEqual(ev.jalur, [50, 51, 52, 53]);
  assert.deepEqual(L.letak(0, 53), [7, 3]);
  assert.deepEqual(L.korban(ev.s, 1, 0), []);
});

test("peringkat: pemenang dulu, lalu langkah terbanyak", () => {
  const s = buat([[10, -1, -1, -1], [56, 56, 56, 56], [40, 40, -1, -1]], { selesai: true, pemenang: 1 });
  assert.deepEqual(L.peringkat(s), [1, 2, 0]);
  assert.equal(L.diRumah(s, 1), 4);
});

test("komputer sedang: makan > rumah > keluar kandang > lari dari bahaya", () => {
  // bidak 0 bisa makan (10 -> 12), bidak 1 bisa masuk rumah (54 -> 56)
  let s = buat([[10, 54, -1, -1], [38, -1, -1, -1]], { dadu: 2 });
  assert.equal(L.pilih(s, "sedang"), 0);
  // rumah lebih utama daripada maju biasa
  s = buat([[20, 54, -1, -1], [-1, -1, -1, -1]], { dadu: 2 });
  assert.equal(L.pilih(s, "sedang"), 1);
  // 6: keluar kandang lebih utama daripada maju
  s = buat([[20, -1, -1, -1], [-1, -1, -1, -1]], { dadu: 6 });
  assert.equal(L.pilih(s, "sedang"), 1);
  // bidak 0 (petak 20) dikejar lawan di petak 18; bidak 1 tidak terancam -> bidak 0 lari
  s = buat([[20, 30, -1, -1], [44, -1, -1, -1]], { dadu: 3 });
  assert.equal(L.petak(2, 44), 18);
  assert.ok(L.bahaya(s, 0, 20)); assert.ok(!L.bahaya(s, 0, 30));
  assert.equal(L.pilih(s, "sedang"), 0);
  // tidak ada langkah sah
  assert.equal(L.pilih(buat([[-1, -1, -1, -1], [-1, -1, -1, -1]], { dadu: 3 }), "sedang"), null);
});

test("komputer mudah: selalu salah satu langkah sah", () => {
  const s = buat([[20, 54, -1, 3], [38, -1, -1, -1]], { dadu: 2 });
  const r = L.rng(7);
  for (let k = 0; k < 40; k++) assert.ok([0, 1, 3].includes(L.pilih(s, "mudah", r)));
});

test("cekState menolak simpanan rusak", () => {
  const baik = buat([[10, -1, 56, 51], [3, -1, -1, -1]]);
  assert.ok(L.cekState(baik));
  const ubah = (f) => { const s = JSON.parse(JSON.stringify(baik)); f(s); return L.cekState(s); };
  assert.ok(!L.cekState(null)); assert.ok(!L.cekState({}));
  assert.ok(!ubah((s) => { s.pemain[0].bidak[0] = 57; }));
  assert.ok(!ubah((s) => { s.pemain[0].bidak[0] = 1.5; }));
  assert.ok(!ubah((s) => { s.pemain[0].bidak.push(1); }));
  assert.ok(!ubah((s) => { s.pemain[0].bidak = [56, 56, 56, 56]; }), "sudah menang tapi belum selesai");
  assert.ok(!ubah((s) => { s.pemain[1].kursi = 1; }));
  assert.ok(!ubah((s) => { s.giliran = 2; }));
  assert.ok(!ubah((s) => { s.enam = 3; }));
  assert.ok(!ubah((s) => { s.dadu = 7; }));
  assert.ok(!ubah((s) => { s.dadu = 6; s.pemain[0].bidak = [55, 55, 56, 56]; }), "dadu menunggu tapi tidak ada langkah sah");
  assert.ok(!ubah((s) => { s.selesai = true; }));
  assert.ok(!ubah((s) => { s.pemain[1].bidak[0] = 36; }), "dua warna sepetak di petak biasa"); // kursi 2 langkah 36 = petak 10
  assert.ok(ubah((s) => { s.dadu = 2; }));
});

test("1000 permainan acak (2-4 pemain) selesai, state selalu sah, pemenang punya 4 bidak di rumah", () => {
  const r = L.rng(2026);
  for (let g = 0; g < 1000; g++) {
    let s = L.mulai(P(...Array(2 + (g % 3)).fill("komputer"))), n = 0;
    while (!s.selesai) {
      assert.ok(L.cekState(s), "state sah di tengah permainan");
      const ev = L.lempar(s, L.dadu(r)); s = ev.s;
      if (s.dadu != null) s = L.jalan(s, L.pilih(s, g % 2 ? "sedang" : "mudah", r)).s;
      assert.ok(++n < 20000, "permainan berakhir");
    }
    assert.equal(L.diRumah(s, s.pemenang), 4);
    assert.equal(L.peringkat(s)[0], s.pemenang);
  }
});

test("komputer sedang lebih sering menang daripada mudah (400 permainan berdua, gantian jalan duluan)", () => {
  const r = L.rng(99); let menang = 0;
  for (let g = 0; g < 400; g++) {
    let s = L.mulai(P("a", "b")); const sedang = g % 2;
    while (!s.selesai) { s = L.lempar(s, L.dadu(r)).s; if (s.dadu != null) s = L.jalan(s, L.pilih(s, s.giliran === sedang ? "sedang" : "mudah", r)).s; }
    if (s.pemenang === sedang) menang++;
  }
  assert.ok(menang > 240, `sedang menang ${menang} dari 400`);
});

test("dadu: rng berbiji selalu sama, hasil 1..6", () => {
  const a = L.rng(5), b = L.rng(5);
  for (let k = 0; k < 200; k++) { const d = L.dadu(a); assert.equal(d, L.dadu(b)); assert.ok(d >= 1 && d <= 6); }
  for (let k = 0; k < 200; k++) { const d = L.daduAcak(); assert.ok(d >= 1 && d <= 6); }
});

test("daring: langkah berupa angka (1-6 dadu, 10-13 bidak), diperiksa aturan; niat tidak bisa memilih dadu sendiri", () => {
  const A = L.daring, s = A.mulai(3); assert.equal(A.giliran(s), 0);
  const t = A.langkah(s, 6); assert.equal(t.dadu, 6); assert.equal(A.langkah(t, 12).pemain[0].bidak[2], 0);
  for (const x of [0, 7, 1.5, "6", null, 10]) assert.throws(() => A.langkah(s, x));
  for (const x of [9, 14, "10", 3]) assert.throws(() => A.langkah(t, x));
  for (let i = 0; i < 50; i++) { const d = A.niat(s, "lempar"); assert.ok(d >= 1 && d <= 6); }
  for (const x of [6, "x", 10, null]) assert.equal(A.niat(s, x), null);
  assert.equal(A.niat(t, 11), 11); assert.equal(A.niat(t, "lempar"), null); assert.equal(A.niat(t, 14), null);
  let g = s, n = 0; while (A.giliran(g) >= 0) { g = A.langkah(g, A.otomatis(g)); assert.ok(++n < 5000); } assert.ok(g.selesai);
});
