/* QR serasi tema bingkai (pemilik 27 Des 2026: "Untuk qr semuanya juga dibikin menarik jangan membosankan"). QRIS pembayaran TIDAK lewat sini.
   Tiap tema: [tinta, warna mata, lengkung titik 0-.5, lengkung mata 0-3]. Tinta minimal 7:1 dan mata 4,5:1 terhadap putih (diuji test_booth_qr_tema.mjs).
   Letak dan ukuran titik sama dengan QR lama; yang berubah hanya warna dan sudutnya. */
"use strict";(function(g){
const GAYA={koi:["#0E4D32","#7A1F2B",.5,2.4],
  pos:["#1F3A6B","#B3262E",.5,3],jen:["#0B3B26","#B3262E",0,0],tv:["#3B1D0C","#B23A12",.35,2],kam:["#2A2350","#A83A22",.4,1.4],
  klh:["#1B1240","#B8440A",.3,1],kdk:["#1D2F5E","#B3262E",.5,3],dek:["#1A1020","#C2185B",.5,2.2],srt:["#4A1512","#9A1F1A",0,.6],
  kar:["#2B1A66","#8A1F9E",.4,1.6],kop:["#0E4028","#B3262E",.3,1.2],kon:["#2A0E08","#B3261A",.25,.8],pes:["#0D4A55","#B8480F",.5,2.4],
  kap:["#173A6E","#8A5A08",.5,3],kor:["#141210","#8E1F14",0,0],kas:["#2E150C","#B0420E",.5,2],res:["#0C5140","#C0262E",.5,1.8],
  mus:["#4A0F18","#8A5A08",.2,.7],kal:["#1F1410","#B3262E",.15,.6],luk:["#1E3F8A","#A8321E",.35,1.2],
  ulk:["#6A1238","#C2185B",.5,3],ulp:["#3A0F1C","#8A5A08",.4,2.6],ull:["#231266","#C22A22",0,0],uld:["#1F3A6B","#B3262E",.5,2]};
const gaya=j=>GAYA[String(j||"").replace(/\d+$/,"")]||GAYA.koi;
/* satu jalur SVG/canvas: titik bersebelahan menyatu, sudut melengkung hanya di sisi yang kosong */
function jalur(q,R){const n=q.getModuleCount(),mata=(r,c)=>(r<7&&(c<7||c>=n-7))||(r>=n-7&&c<7),D=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&!mata(r,c)&&q.isDark(r,c);let p="";
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(D(r,c)){const a=D(r-1,c),b=D(r,c+1),d=D(r+1,c),e=D(r,c-1),[i,j,k,l]=[a||e?0:R,a||b?0:R,d||b?0:R,d||e?0:R];
    p+=`M${c+i} ${r}H${c+1-j}${j?`Q${c+1} ${r} ${c+1} ${r+j}`:""}V${r+1-k}${k?`Q${c+1} ${r+1} ${c+1-k} ${r+1}`:""}H${c+l}${l?`Q${c} ${r+1} ${c} ${r+1-l}`:""}V${r+i}${i?`Q${c} ${r} ${c+i} ${r}`:""}Z`}
  return p}
const kotak=(x,y,s,r)=>r?`M${x+r} ${y}H${x+s-r}Q${x+s} ${y} ${x+s} ${y+r}V${y+s-r}Q${x+s} ${y+s} ${x+s-r} ${y+s}H${x+r}Q${x} ${y+s} ${x} ${y+s-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`:`M${x} ${y}h${s}v${s}h${-s}Z`;
const mata=(q,m)=>{const n=q.getModuleCount();return[[0,0],[n-7,0],[0,n-7]].map(([x,y])=>kotak(x,y,7,m)+kotak(x+1,y+1,5,Math.max(0,m-.6))+kotak(x+2,y+2,3,m/2)).join("")};
/* cetak = kertas termal: hitam murni tanpa abu. Titik kurang dari 4 px digambar kotak supaya tidak pecah. */
function gambar(x,q,X,Y,u,jenis,cetak){const n=q.getModuleCount(),px=u*x.getTransform().a;let[t,m,R,M]=gaya(jenis);
  const lukis=(c,a,b,k)=>{c.save();c.translate(a,b);c.scale(k,k);c.fillStyle=t;c.fill(new Path2D(jalur(q,R)));c.fillStyle=m;c.fill(new Path2D(mata(q,M)),"evenodd");c.restore()};
  if(!cetak)return lukis(x,X,Y,u);
  t=m="#000";if(px<4)R=M=0;const s=Math.round(n*px),k=g.document.createElement("canvas");k.width=k.height=s;const c=k.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,s,s);lukis(c,0,0,px);
  const d=c.getImageData(0,0,s,s);for(let i=0;i<d.data.length;i+=4)d.data[i]=d.data[i+1]=d.data[i+2]=d.data[i]<128?0:255;c.putImageData(d,0,0);x.save();x.imageSmoothingEnabled=false;x.drawImage(k,X,Y,n*u,n*u);x.restore()}
/* pengganti createSvgTag({scalable:true}) untuk QR di layar; ruang kosong 4 titik */
function svg(q,jenis){const n=q.getModuleCount(),[t,m,R,M]=gaya(jenis);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n+8} ${n+8}"><rect x="-4" y="-4" width="${n+8}" height="${n+8}" fill="#fff"/><path d="${jalur(q,R)}" fill="${t}"/><path d="${mata(q,M)}" fill="${m}" fill-rule="evenodd"/></svg>`}
g.QrTema={GAYA,gaya,jalur,mata,gambar,svg};if(typeof module!=="undefined"&&module.exports)module.exports=g.QrTema;
})(typeof window!=="undefined"?window:globalThis);
