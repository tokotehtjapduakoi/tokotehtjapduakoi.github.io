/* Catur Kopitiam: pekerja latar (Web Worker). Komputer tingkat Sedang berpikir di sini supaya layar tidak tersendat.
   Masuk: { id, langkah: [kode...], tingkat, ms }. Keluar: { id, kode } (kode -1 = tidak ada langkah). */
importScripts("inti.js?v=1");
onmessage = function (e) {
  var d = e.data, s = CaturInti.dariLangkah(d.langkah), m = s ? CaturInti.langkahKomputer(s, d.tingkat, Math.random, d.ms) : null;
  postMessage({ id: d.id, kode: m ? m.kode : -1 });
};
