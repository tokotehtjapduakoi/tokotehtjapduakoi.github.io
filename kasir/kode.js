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
// QR lampion: satu susunan bentuk dipakai struk (hitam pekat) dan layar (berwarna). Satuan = satu kotak QR.
// Bentuk [x,y,lebar,tinggi,[radius kiri-atas,kanan-atas,kanan-bawah,kiri-bawah],warna]; yang belakangan menutupi yang depan.
const WQ={tinta:"#1F2A25",marun:"#7A1F2B",emas:"#C9A24B",dasar:"#FFFDF6"};
function qrBentuk(text,polos,R=.5){const q=g.qrcode(0,"M");q.addData(text);q.make();
  const n=q.getModuleCount(),T=polos?0:.7,dx=4+T,W=n+2*dx,B=[],kot=(x,y,w,h,r,c)=>B.push([x,y,w,h,[].concat(r).length>1?r:[r,r,r,r],c]);
  let dy=dx,H=W;
  if(!polos){const m=W/2,b=3.6,t=W+3,k=b+t;dy=b+1.5+dx;H=k+7.4; // tali, tutup bertingkat, badan gembung, alas, rumbai
    const tengah=(l,y,h,r,w)=>kot(m-l/2,y,l,h,r,w);
    tengah(.8,0,2,.4,"marun");tengah(W*.24,1.2,1.3,.6,"emas");tengah(W*.42,2.3,1.8,[.9,.9,0,0],"marun");
    kot(0,b,W,t,9,"marun");kot(T,b+T,W-2*T,t-2*T,9-T,"dasar");
    tengah(W*.42,k-.5,1.8,[0,0,.9,.9],"marun");tengah(W*.24,k+1.1,1.3,.6,"emas");
    tengah(1.8,k+2.2,1.8,.9,"marun");for(const [x,h] of [[-1.5,2.6],[-.5,3.4],[.5,3.4],[1.5,2.6]])kot(m+x-.3,k+3.8,.6,h,.3,x*x<1?"marun":"emas")}
  const mata=[[0,0],[n-7,0],[0,n-7]],diMata=(r,c)=>mata.some(([x,y])=>c>=x&&c<x+7&&r>=y&&r<y+7),
    D=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&!diMata(r,c)&&q.isDark(r,c);
  for(const [x,y] of mata){kot(dx+x,dy+y,7,7,1.4,"tinta");kot(dx+x+1,dy+y+1,5,5,1.2,"dasar");kot(dx+x+2,dy+y+2,3,3,1,"marun")}
  // titik bersebelahan menyatu; sudut membulat hanya bila kedua sisinya kosong
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(D(r,c)){const a=D(r-1,c),b=D(r+1,c),k=D(r,c-1),l=D(r,c+1),u=(p,z)=>p||z?0:R;
    kot(dx+c,dy+r,1,1,[u(a,k),u(a,l),u(b,l),u(b,k)],"tinta")}
  return {B,W,H,dx,dy}}
// Hitam-putih untuk printer: s titik per kotak, sudut lebih rapat supaya titik tunggal tetap tebal.
function qrTitik(text,s,polos){const {B,W,H,dx,dy}=qrBentuk(text,polos,.3),w=Math.ceil(W*s),h=Math.ceil(H*s),D=new Uint8Array(w*h);
  for(const [x,y,l,t,R,c] of B)for(let py=Math.max(0,Math.floor(y*s));py<Math.min(h,(y+t)*s);py++)for(let px=Math.max(0,Math.floor(x*s));px<Math.min(w,(x+l)*s);px++){
    const u=(px+.5)/s-x,v=(py+.5)/s-y;if(u<0||v<0||u>l||v>t)continue;
    const kn=u>l/2,bw=v>t/2,r=R[bw?(kn?2:3):(kn?1:0)],a=r-(kn?l-u:u),b=r-(bw?t-v:v);
    if(a>0&&b>0&&a*a+b*b>r*r)continue;D[py*w+px]=c==="dasar"?0:1}
  return {w,h,kiri:dx*s,atas:dy*s,hitam:(x,y)=>x>=0&&y>=0&&x<w&&y<h&&!!D[y*w+x]}}
function qrSvg(text,o){const {B,W,H}=qrBentuk(text,(o||{}).polos),f=z=>+z.toFixed(2),P={};let isi="",akhir="";
  const tutup=()=>{if(akhir)isi+=`<path fill="${akhir}" d="${P.d}"/>`;P.d=""};P.d="";
  for(const [x,y,l,t,[a,b,c,d],w] of B){const warna=(o||{}).hitam?(w==="dasar"?"#fff":"#000"):WQ[w];if(warna!==akhir){tutup();akhir=warna}
    const bs=(r,ex,ey)=>r?`a${r} ${r} 0 0 1 ${f(ex*r)} ${f(ey*r)}`:"";
    P.d+=`M${f(x+a)} ${f(y)}H${f(x+l-b)}${bs(b,1,1)}V${f(y+t-c)}${bs(c,-1,1)}H${f(x+d)}${bs(d,-1,-1)}V${f(y+a)}${bs(a,1,-1)}z`}
  tutup();return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}" role="img" aria-label="QR nota dan kartu koi">${isi}</svg>`}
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
const K={jamMalam,pilihanMalam,buat,tampil,normal,urlKlaim,urlNota,linkWaPelanggan,qrSvg,qrTitik,teksNotaToko,linkWaToko,waNomorAda,rp,antrean,nominalCepat,lencanaMenu,teksResep,daftarLatihan,perluGambarStok};
g.KasirKode=K;
if(typeof module==="object"&&module.exports)module.exports=K;
})(typeof globalThis!=="undefined"?globalThis:window);
