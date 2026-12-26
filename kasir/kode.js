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
  const teks=`Halo Kak, ini notanya dari Toko Teh Tjap Dua Koi.

${no?`Nota: *${no}*
`:""}Total: *${rp(total)}* (lunas)`+(kode?`

Lihat nota & tarik kartu koi:
${urlNota(kode)}`:"");
  return `https://wa.me/${/^62\d{8,13}$/.test(n)?n:""}?text=${encodeURIComponent(teks)}`}
function qrSvg(text){if(g.qrKoi)return g.qrKoi(text,"QR kode klaim");const q=g.qrcode(0,"M");q.addData(text);q.make();
  return q.createSvgTag({cellSize:4,margin:2,scalable:true,alt:"QR kode klaim"})}
const rp=n=>"Rp"+Math.round(Number(n)||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
// Teks yang terisi di WhatsApp pelanggan (chat ke nomor WA toko). no kosong = nota masih antre offline.
// lines: [{qty, item, variant}]. kode kosong atau total 0 = tanpa baris "Tarik kartu koi".
function teksNotaToko({no,lines,total,kode}){
  const baris=(lines||[]).map(l=>`${l.qty}× ${l.item} ${l.variant}`).join(", ");
  const kepala=`Halo Tjap Dua Koi! Nota saya ${no||"nota baru"} · ${baris} · ${rp(total)}.`;
  return Number(total)>0&&kode?kepala+"\nTarik kartu koi: "+urlKlaim(kode):kepala}
// Nomor antrean = urutan nota harian per cabang (K261125-007 -> 7; awalan = kode cabang). Nota uji/antre offline: null.
const antrean=no=>{const m=/^[A-Z0-9]{1,3}\d{6}-(\d+)$/.exec(String(no||""));return m?parseInt(m[1],10):null};
const linkWaToko=teks=>`https://wa.me/${(g.KASIR_CONFIG||{}).waNomor||""}?text=${encodeURIComponent(teks)}`;
const waNomorAda=()=>!!((g.KASIR_CONFIG||{}).waNomor);
// Uang yang biasa diberikan pembeli: total dibulatkan ke atas ke 5rb, 10rb, 20rb, 50rb, 100rb (tanpa yang sama dengan uang pas), maks 4.
function nominalCepat(total){const t=Math.max(0,Number(total)||0),out=[];
  for(const k of [5000,10000,20000,50000,100000]){let n=Math.ceil(t/k)*k;if(n<=t)n=t+k;if(!out.includes(n))out.push(n)} // total sudah bulat: pecahan berikutnya
  return out.sort((a,b)=>a-b).slice(0,4)}
// Lencana tombol menu: "habis" bila semua ukuran habis, "tipis" bila ada ukuran yang stoknya tinggal sedikit (data server).
const ada=(daftar,id)=>(daftar||[]).some(x=>String(x)===String(id));
function lencanaMenu(item,soldOut,lowStock){const vs=(item&&item.variants)||[];
  if(vs.length&&vs.every(v=>ada(soldOut,v.id)))return "habis";
  return vs.some(v=>ada(lowStock,v.id)&&!ada(soldOut,v.id))?"tipis":""}
// Takaran: resep gram per ukuran ({variant_id: [{name, qty, unit}]}).
const teksResep=r=>(r||[]).map(x=>`${x.name} ${x.qty} ${x.unit}`).join(" · ");
function daftarLatihan(items,recipes){const R=recipes||{},out=[];
  for(const it of items||[])for(const v of it.variants||[])if((R[v.id]||[]).length)out.push({nama:`${it.name} ${v.name}`,teks:teksResep(R[v.id])});
  return out}
// Stok kasir dimuat di latar: gambar ulang layar hanya bila datanya berubah, daftar menu sedang tampil, dan kru tidak sedang mengetik
// (gambar ulang di tengah form Buka/Tutup toko menghapus isian kru).
function perluGambarStok(lama,baru,o){return !!(o&&o.adaMenu&&!o.mengetik)&&JSON.stringify(lama)!==JSON.stringify(baru)}
// Perpanjang malam ini (pos_malam_ini): jam WITA "02.00", tengah malam ditulis "24.00" seperti cara toko menyebutnya.
const jamMalam=t=>{const s=new Date(new Date(t).getTime()+8*36e5).toISOString().slice(11,16).replace(":",".");return s==="00.00"?"24.00":s};
// Pilihan jam untuk kru yang dicentang: tambah = satu jam sesudah jam selesai paling malam; pilihan = jam bulat sesudah jadwal, maks 6.
function pilihanMalam(orang,batas,kini){const J=36e5,b=new Date(batas).getTime(),ms=t=>t?new Date(t).getTime():0,bulat=t=>Math.floor(t/J)*J;
  const jadwal=Math.max(0,...orang.map(o=>ms(o.jadwal_sampai)))||bulat(kini),akhir=Math.max(jadwal,...orang.map(o=>ms(o.sampai)));
  const pilihan=[];for(let t=bulat(jadwal)+J;t<=b&&pilihan.length<6;t+=J)pilihan.push(new Date(t).toISOString());
  const t=bulat(akhir)+J;return {tambah:t<=b?new Date(t).toISOString():null,pilihan}}
const K={jamMalam,pilihanMalam,buat,tampil,normal,urlKlaim,urlNota,linkWaPelanggan,qrSvg,teksNotaToko,linkWaToko,waNomorAda,rp,antrean,nominalCepat,lencanaMenu,teksResep,daftarLatihan,perluGambarStok};
g.KasirKode=K;
if(typeof module==="object"&&module.exports)module.exports=K;
})(typeof globalThis!=="undefined"?globalThis:window);
