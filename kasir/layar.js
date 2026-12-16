/* Kasir · layar tambahan, BAWAAN MATI (pemilik yang menyalakan per HP di Nota > Printer > Layar tambahan).
   1. Layar pelanggan: keranjang, total, dan QRIS tampil di layar kedua (laptop + monitor/tablet HDMI, satu perangkat)
      lewat BroadcastChannel; halaman kasir/layar-pelanggan.html. Tidak ada data yang dikirim ke server.
   2. Mode layar dapur: HP/tablet ini langsung membuka tab Antrean dengan huruf besar (untuk barista). */
(function(g){
"use strict";
const KUNCI="kasir.layar",SALURAN="kasir-layar-pelanggan";
const baca=()=>{try{return JSON.parse(localStorage.getItem(KUNCI)||"{}")||{}}catch(e){return {}}};
const setelan=()=>{const s=baca();return {pelanggan:s.pelanggan===true,dapur:s.dapur===true}};
function simpan(p){const s={...setelan(),...p};try{localStorage.setItem(KUNCI,JSON.stringify(s))}catch(e){}return s}
let ch=null;const kanal=()=>ch||(ch=g.BroadcastChannel?new BroadcastChannel(SALURAN):null);
let terakhir="";
// Hanya isi yang memang dilihat pembeli: nama menu, jumlah, harga, total, QRIS, nomor antrean. Tanpa data kasir/pemilik.
function kirim(d){if(!setelan().pelanggan)return;const s=JSON.stringify(d);if(s===terakhir)return;terakhir=s;
  try{const k=kanal();if(k)k.postMessage(d)}catch(e){}}
g.KasirLayar={setelan,simpan,kirim,SALURAN};
})(typeof globalThis!=="undefined"?globalThis:window);
