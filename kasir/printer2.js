/* Kasir · printer Bluetooth KEDUA untuk label stiker gelas (nota tetap di printer pertama, ../booth/cetak.js).
   Sambungan sendiri supaya dua printer bisa menyala bersamaan; laju kirim memakai BoothCetak.kirimKe yang sudah teruji.
   Printer diingat per HP (localStorage "kasir.printer2"). Gagal = pesan jelas, transaksi tidak pernah tertahan. */
(function(g){
"use strict";
const LAYANAN=["000018f0-0000-1000-8000-00805f9b34fb","0000ff00-0000-1000-8000-00805f9b34fb","0000ffe0-0000-1000-8000-00805f9b34fb","0000fee7-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb","e7810a71-73ae-499d-8c15-faa9aef0c3f2","49535343-fe7d-4ae5-8fa9-9fafd205e455"];
const KUNCI="kasir.printer2",PESAN="Printer label belum tersambung. Nyalakan printer label, dekatkan ke HP, lalu ketuk Sambungkan printer label di Nota > Printer.";
let tulis=null,alat=null;
const didukung=()=>!!(g.navigator&&navigator.bluetooth&&navigator.bluetooth.requestDevice);
const nama=()=>{try{return alat&&alat.name||localStorage.getItem(KUNCI+".nama")||""}catch(e){return ""}};
async function pilihTulis(srv){for(const l of await srv.getPrimaryServices())for(const c of await l.getCharacteristics())
  if(c.properties.writeWithoutResponse||c.properties.write)return c;return null}
async function pasang(a){alat=a;if(!a.__p2){a.__p2=1;a.addEventListener("gattserverdisconnected",()=>{tulis=null})}
  try{localStorage.setItem(KUNCI,a.id);localStorage.setItem(KUNCI+".nama",a.name||"Printer label")}catch(e){}
  try{tulis=await pilihTulis(await a.gatt.connect())}catch(e){tulis=null}
  if(!tulis)throw new Error(PESAN);return a.name||"Printer label"}
// Dipanggil langsung dari ketukan (izin Bluetooth hilang setelah await).
function sambung(){if(!didukung())return Promise.reject(new Error("Browser ini tidak bisa Bluetooth. Pakai Chrome (Android) atau Bluefy (iPhone)."));
  let p;try{p=navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:LAYANAN})}catch(e){p=Promise.reject(e)}
  return p.then(pasang,()=>{throw new Error(PESAN)})}
async function kirim(data){
  if(!tulis){if(!alat)throw new Error(PESAN);await pasang(alat)} // printer label yang diingat: sambung ulang tanpa ketukan
  const K=g.BoothCetak;if(!K||!K.kirimKe)throw new Error("Modul printer belum termuat. Muat ulang halaman.");
  await K.kirimKe(tulis,data)}
// Printer label terakhir disiapkan saat halaman dibuka (bila browser mengizinkan getDevices).
try{const id=localStorage.getItem(KUNCI);if(id&&didukung()&&navigator.bluetooth.getDevices)
  navigator.bluetooth.getDevices().then(ds=>{const a=ds.find(d=>d.id===id);if(a&&!alat)alat=a}).catch(()=>{})}catch(e){}
g.KasirPrinter2={didukung,sambung,kirim,nama};
})(typeof globalThis!=="undefined"?globalThis:window);
