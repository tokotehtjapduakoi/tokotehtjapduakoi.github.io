// Mencari dua simpanan Juragan Klasik untuk uji layar (_uji/uji_juragan_klasik_layar.py): pemain tertahan di Air Surut, dan pemain menjelang bangkrut.
// Pemain 0 memakai cara main tetap yang juga dipakai uji layar: selalu jumlah dua dadu, selalu beli dan bangun, keping kurang = pilihan terakhir di layar.
// Jalankan: node _uji/simpanan_juragan_klasik.mjs     Keluaran: satu baris JSON { tertahan, bangkrut }
import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../kolam/juragan-mahakam/inti-klasik.js"), L = K.L;
function nekat(s) {
  const sah = K.sah(s);
  if (s.fase === "lempar") return sah.includes(L.BAYAR_TAHAN) ? L.BAYAR_TAHAN : sah.includes(L.KARTU_TAHAN) ? L.KARTU_TAHAN : K.lemparan(s);
  if (s.fase === "pilih") return L.JUMLAH;
  return s.fase === "kurang" ? sah[0] : sah[1];
}
const simpan = (s, n) => ({ ...K.keSimpanan(s), langkah: s.langkah.slice(0, n), level: "sulit" });
const hasil = {};
for (let benih = 1; benih < 4000 && !(hasil.tertahan && hasil.bangkrut); benih++) {
  let s = K.mulai(benih, 2, "putaran"), giliranku = [];
  while (!s.tamat) {
    if (s.giliran === 0 && s.fase === "lempar") { giliranku.push(s.langkah.length); if (!hasil.tertahan && s.pemain[0].tahan === 1) hasil.tertahan = simpan(s, s.langkah.length); }
    s = K.jalankan(s, s.giliran === 0 ? nekat(s) : K.pikir(s, "sulit")).s;
  }
  // mulai dua giliran sebelum pemain bangkrut, supaya layar memutar kejadiannya sendiri
  if (!hasil.bangkrut && s.pemain[0].keluar && giliranku.length > 3) hasil.bangkrut = simpan(s, giliranku[giliranku.length - 2]);
}
// Untuk _uji/uji_juragan_klasik_mode.py: pemain yang menyimpan kartu Air pasang lalu tertahan (airPasang), dan giliran ketiga di Air Surut (wajib).
// Di sini pemain 0 selalu mencoba dadu kembar dan tidak pernah memakai kartunya sendiri.
function sabar(s) { const sah = K.sah(s); return s.fase === "lempar" ? (sah.includes(1) ? K.lemparan(s) : sah[0]) : nekat(s); }
for (let benih = 1; benih < 20000 && !(hasil.airPasang && hasil.wajib); benih++) {
  let s = K.mulai(benih, 2, "putaran");
  while (!s.tamat) {
    const p = s.pemain[0];
    if (s.giliran === 0 && s.fase === "lempar" && p.tahan > 0) {
      if (!hasil.airPasang && p.bebas > 0) hasil.airPasang = simpan(s, s.langkah.length);
      if (!hasil.wajib && p.tahan === 3 && !p.bebas && p.keping >= K.CONFIG.keluar) hasil.wajib = simpan(s, s.langkah.length);
    }
    s = K.jalankan(s, s.giliran === 0 ? sabar(s) : K.pikir(s, "sulit")).s;
  }
}
if (!hasil.tertahan || !hasil.bangkrut || !hasil.airPasang || !hasil.wajib) throw new Error("simpanan contoh tidak ketemu");
console.log(JSON.stringify(hasil));
