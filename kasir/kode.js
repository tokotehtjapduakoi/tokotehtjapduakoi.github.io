/* Kode klaim Kolam Koi: dibuat di HP, ditampilkan XXXXX-XXXXX, dibuat QR dan teks nota ke WA toko. */
(function(g){
"use strict";
const ALFABET="ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 31 karakter
const BATAS=248; // 31*8: byte >= 248 dibuang supaya sebaran sama rata
function buat(){let k="";
  while(k.length<10){const b=new Uint8Array(16);g.crypto.getRandomValues(b);
    for(const x of b){if(x<BATAS&&k.length<10)k+=ALFABET[x%31]}}
  return k}
const normal=s=>String(s??"").toUpperCase().replace(/[^A-Z0-9]/g,"");
const tampil=k=>{const n=normal(k);return n.slice(0,5)+"-"+n.slice(5)};
const urlKlaim=k=>((g.KASIR_CONFIG||{}).kolamUrl||"")+"?kode="+tampil(k);
// Nota online (/nota/, di sebelah /kolam/): rincian nota + tombol tarik kartu koi, dibuka dengan kode klaim yang sama.
const urlNota=k=>((g.KASIR_CONFIG||{}).kolamUrl||"").replace(/kolam\/?$/,"nota/")+"?kode="+tampil(k);
// WhatsApp ke pelanggan (bukan ke toko): nomor opsional (08.. / 62..), tanpa nomor = pelanggan memilih kontak di WhatsApp.
function linkWaPelanggan(hp,{no,total,kode}){const n=String(hp||"").replace(/\D/g,"").replace(/^0/,"62");
  const teks=`Nota ${no||"Teh Tarik Tjap Dua Koi"} · Teh Tarik Tjap Dua Koi · Total ${rp(total)}`+(kode?`
Lihat nota & tarik kartu koi: ${urlNota(kode)}`:"");
  return `https://wa.me/${/^62\d{8,13}$/.test(n)?n:""}?text=${encodeURIComponent(teks)}`}
function qrSvg(text){const q=g.qrcode(0,"M");q.addData(text);q.make();
  return q.createSvgTag({cellSize:4,margin:2,scalable:true,alt:"QR kode klaim"})}
const rp=n=>"Rp"+Math.round(Number(n)||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
// Teks yang terisi di WhatsApp pelanggan (chat ke nomor WA toko). no kosong = nota masih antre offline.
// lines: [{qty, item, variant}]. kode kosong atau total 0 = tanpa baris "Tarik kartu koi".
function teksNotaToko({no,lines,total,kode}){
  const baris=(lines||[]).map(l=>`${l.qty}× ${l.item} ${l.variant}`).join(", ");
  const kepala=`Halo Tjap Dua Koi! Nota saya ${no||"nota baru"} · ${baris} · ${rp(total)}.`;
  return Number(total)>0&&kode?kepala+"\nTarik kartu koi: "+urlKlaim(kode):kepala}
// Nomor antrean = urutan nota harian (K261125-007 -> 7). Nota uji/antre offline: null.
const antrean=no=>{const m=/^K\d{6}-(\d+)$/.exec(String(no||""));return m?parseInt(m[1],10):null};
const linkWaToko=teks=>`https://wa.me/${(g.KASIR_CONFIG||{}).waNomor||""}?text=${encodeURIComponent(teks)}`;
const waNomorAda=()=>!!((g.KASIR_CONFIG||{}).waNomor);
const K={buat,tampil,normal,urlKlaim,urlNota,linkWaPelanggan,qrSvg,teksNotaToko,linkWaToko,waNomorAda,rp,antrean};
g.KasirKode=K;
if(typeof module==="object"&&module.exports)module.exports=K;
})(typeof globalThis!=="undefined"?globalThis:window);
