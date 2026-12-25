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
if (!hasil.tertahan || !hasil.bangkrut) throw new Error("simpanan contoh tidak ketemu");
console.log(JSON.stringify(hasil));
