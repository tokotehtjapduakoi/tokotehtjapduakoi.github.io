// Simulasi Juragan Klasik komputer lawan komputer. Jalankan: node _uji/simulasi_juragan_klasik.mjs [jumlah] [tingkat]
import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../kolam/juragan-mahakam/inti-klasik.js");
const N = +process.argv[2] || 500, G = process.argv[3] || "sedang";
for (const mode of ["putaran", "bangkrut"]) for (const n of [2, 3, 4]) {
  const menang = Array(n).fill(0), urutMenang = Array(n).fill(0); let giliran = 0, bangkrut = 0, adaBangkrut = 0, keputusan = 0, selisih = 0, lengkap = 0, bangunan = 0, putaran = 0;
  for (let b = 1; b <= N; b++) {
    let s = K.mulai(b * 2654435761 % 4294967296, n, mode);
    while (!s.tamat) { if (s.fase !== "lempar" || s.pemain[s.giliran].tahan) keputusan++; s = K.jalankan(s, K.pikir(s, G)).s; }
    const r = K.peringkat(s), k = r.map((i) => K.kekayaan(s, i).total), x = s.pemain.filter((p) => p.keluar).length;
    menang[r[0]]++; urutMenang[(r[0] - s.awal + n) % n]++; giliran += s.urut; putaran += s.putaran; bangkrut += x; adaBangkrut += x ? 1 : 0; selisih += k[0] - k[1];
    lengkap += [0, 1, 2, 3, 4, 5, 6, 7].filter((g) => K.lengkap(s, g)).length; bangunan += s.milik.reduce((a, m) => a + (m ? m.t : 0), 0);
  }
  const pc = (a) => a.map((x) => (x / N * 100).toFixed(0) + "%").join(" ");
  console.log(`${mode} ${n} pemain (${G}): giliran rata-rata ${(giliran / N).toFixed(1)}, putaran ${(putaran / N).toFixed(1)}, menang per kursi ${pc(menang)}, menang per urutan jalan ${pc(urutMenang)}, permainan dengan bangkrut ${adaBangkrut} dari ${N} (${bangkrut} juragan), kelompok lengkap ${(lengkap / N).toFixed(2)}, bangunan ${(bangunan / N).toFixed(1)}, selisih juara ${(selisih / N).toFixed(0)}`);
}
