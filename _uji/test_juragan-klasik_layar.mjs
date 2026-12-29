// Layar Juragan Mahakam Klasik: gambar papan (kolam/juragan-mahakam/gambar-klasik.js) dan pemasangannya di halaman. Tanpa browser.
// Jalankan: node --test _uji/test_juragan-klasik_layar.mjs     Uji layar sungguhan: python _uji/uji_juragan_klasik_layar.py
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
const baca = (f) => readFileSync(new URL("../kolam/juragan-mahakam/" + f, import.meta.url), "utf8");
const win = { document: { body: { insertAdjacentHTML() {} } } }; win.window = win; vm.createContext(win);
for (const f of ["inti.js", "inti-klasik.js", "gambar.js", "tempat.js", "gambar-klasik.js", "papan-kotak.js"]) vm.runInContext(baca(f), win, { filename: f });
const K = win.JuraganKlasik, G = win.JuraganGambarKlasik, PK = win.JuraganPapanKotak, TP = win.JuraganTempat, I = win.JuraganInti;
// keadaan contoh: permainan sungguhan yang dijalankan komputer beberapa puluh langkah
function contoh(n, langkah) { let s = K.mulai(7, n, "putaran"); for (let i = 0; i < langkah && !s.tamat; i++) s = K.jalankan(s, K.pikir(s, "sedang")).s; return s; }
const huruf = (svg) => [...svg.matchAll(/<text[^>]*font-size="([\d.]+)"/g)].map((m) => +m[1]);

test("tampilan mendekat: keempat sisi dan tiap sudut, 5 dan 6 petak, nama dan harga tertulis minimal 14", () => {
  const s = contoh(4, 120);
  for (let pos = 0; pos < 40; pos++) for (const n of [5, 6]) {
    const v = { milik: s.milik, pemain: s.pemain.map((p, i) => (i ? p : { ...p, pos })) }, urut = G.jendela(pos, n);
    assert.equal(urut.length, n); assert.equal(urut[n - 1], pos); assert.equal(urut[0], (pos + n - 1) % 40);
    const svg = G.dekat(v, { W: n === 6 ? 380 : 299, tinggi: n === 6 ? 240 : 96, pos, n, tuju: { [(pos + 2) % 40]: 2 }, dadu: [2, 5], fokus: 0, aku: 0 });
    assert.match(svg, /^<svg[^>]*viewBox="0 0 (380|299) /); assert.doesNotMatch(svg, /NaN|undefined/);
    for (const t of urut) for (const kata of K.PETAK[t].nama.split(" ")) assert.ok(svg.includes(kata), `${K.PETAK[t].nama} tertulis saat bidak di ${pos}`);
    assert.ok(huruf(svg).length >= n * 2); assert.ok(Math.min(...huruf(svg)) >= 14, "huruf papan minimal 14");
  }
});

test("pita bawah petak menyebut akibatnya: beli, sewa, milikmu, bayar, kartu", () => {
  const s = contoh(3, 90), o = { aku: 0 };
  const kosong = s.milik.findIndex((m, t) => !m && K.PETAK[t].jenis === "lapak"), punyaku = s.milik.findIndex((m) => m && m.p === 0 && !m.g), punyaLawan = s.milik.findIndex((m, t) => m && m.p === 1 && !m.g && K.PETAK[t].jenis === "lapak");
  assert.equal(G.ketPetak(s, kosong, o), "Beli " + K.PETAK[kosong].harga); assert.equal(G.ketPetak(s, punyaku, o), "Milikmu");
  assert.equal(G.ketPetak(s, punyaLawan, o), "Sewa " + K.sewa(s, punyaLawan, 7)); assert.equal(G.ketPetak(s, 4, o), "Bayar 20"); assert.equal(G.ketPetak(s, 2, o), "Kartu"); assert.equal(G.ketPetak(s, 0, o), "Upah 40");
});

test("tiap petak kedua papan punya gambar tempatnya sendiri", () => {
  for (const p of [...K.PETAK, ...I.TEMPAT]) assert.ok(TP.gambar(p.nama, 0, 0, 40, 40).includes("<path"), p.nama + " bergambar");
  const usaha = [...K.PETAK.filter((p) => p.jenis === "lapak"), ...I.TEMPAT.filter((p) => p.jenis === "usaha")].map((p) => p.nama), beda = new Set(usaha);
  assert.equal(new Set([...beda].map((n) => TP.gambar(n, 0, 0, 40, 40))).size, beda.size, "tidak ada dua tempat bergambar sama");
});

test("seluruh papan Klasik: rumah berdiri begitu petak dibeli, kartu petak dan kartu rumah baru, huruf minimal 14", () => {
  const s = contoh(4, 200), nama = (p) => ["Kamu", "Teko", "<b>", "Lampion"][p], milik = s.milik.filter(Boolean).length, rumah = (v) => (v.match(/class="jd-benda/g) || []).length;
  for (const W of [299, 377, 700]) {
    const v = PK.klasik(s, { W, tuju: {}, fokus: 1, nama }); assert.doesNotMatch(v, /NaN|undefined/); assert.equal(rumah(v), milik, "satu rumah tiap petak berpemilik");
    const k = PK.klasik(s, { W, tuju: { 5: 2 }, fokus: 1, nama }); assert.ok(k.includes("jk-ket-petak") && k.includes("Dermaga Melak")); assert.ok(Math.min(...huruf(k)) >= 14);
  }
  const t = s.milik.findIndex((m) => m && m.p === 2), v = PK.klasik(s, { W: 377, baru: t, fokus: 2, nama });
  assert.ok(v.includes("jk-baru") && v.includes(K.PETAK[t].nama)); assert.ok(!v.includes("<b>") && v.includes("&#60;b&#62;"), "nama pemain tidak menjadi HTML");
  const sumber = baca("gambar-klasik.js"), karavan = sumber.slice(sumber.indexOf("function karavan"), sumber.indexOf("function bianglala"));
  assert.match(karavan, /bd = "#6E1C26"/, "karavan marun, sama dengan yang asli");
});

test("papan kotak Cepat: rumah, harga, dan bidak sepetak tidak bertumpuk di tiap ukuran", () => {
  let s = I.mulai(7, 4, 6); for (let i = 0; i < 160 && !s.tamat; i++) s = I.jalankan(s, I.pikir(s, "sedang")).s;
  for (const W of [280, 330, 377, 700]) {
    PK.ukur(W); const v = PK.gambar("kotak", s, { tuju: { 3: 4 }, nama: String }); assert.doesNotMatch(v, /NaN|undefined/); assert.ok(Math.min(...huruf(v)) >= 14);
    assert.equal((v.match(/class="jd-benda/g) || []).length, s.lapak.filter(Boolean).length); assert.equal((v.match(/class="jd-harga"/g) || []).length, 12);
    for (let t = 0; t < 24; t++) { const a = [0, 1, 2, 3].map((p) => PK.tempatBidak([t, t, t, t], p)); for (let i = 1; i < 4; i++) assert.ok(Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]) > 8, `bidak terpisah di petak ${t}, lebar ${W}`); }
  }
});

test("terpasang di halaman: Klasik bawaan, pilihan Cepat diingat, simpanan Klasik di kunci sendiri, berkas baru bersih", () => {
  const h = baca("index.html"), cepat = baca("juragan.js"), klasik = baca("klasik.js");
  const urut = ["inti.js", "gambar.js", "inti-klasik.js", "tempat.js", "gambar-klasik.js", "papan-kotak.js", "klasik.js", "juragan.js"].map((f) => h.indexOf('src="' + f + "?v="));
  assert.ok(urut.every((x, i) => x > 0 && (!i || x > urut[i - 1])), "urutan skrip"); assert.match(h, /klasik\.css\?v=\d/);
  assert.match(cepat, /versi: a\.versi === "cepat" \|\| \(a\.versi !== "klasik" && R\.muat\(K_SIMPAN\)\) \? "cepat" : "klasik"/);
  assert.match(klasik, /K_SIMPAN = "jm-klasik-simpan"/); assert.match(cepat, /K_SIMPAN = "jm-simpan"/);
  // satu permainan baru = satu jatah dengan id game yang sama; mode sampai bangkrut tidak ditawarkan
  assert.match(klasik, /R\.gerbang\(ID\)/); assert.match(klasik, /ID = "juragan-mahakam"/); assert.doesNotMatch(klasik, /I\.mulai\([^)]*"bangkrut"/);
  for (const f of ["klasik.js", "klasik.css", "gambar-klasik.js", "tempat.js", "papan-kotak.js"]) {
    const isi = baca(f);
    assert.doesNotMatch(isi, /monopol|penjara|dana umum|kesempatan|parkir bebas|hotel/i, f);
    assert.doesNotMatch(isi, /[\u2014\u2013]|\p{Extended_Pictographic}/u, f + ": tanpa tanda pisah panjang dan emoji");
    // komentar selalu di baris sendiri
    isi.split("\n").forEach((b, i) => assert.doesNotMatch(b, /\S.*[;{},)]\s*\/\/ /, `${f}:${i + 1} komentar di tengah baris`));
  }
});
