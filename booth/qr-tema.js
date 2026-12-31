/* QR serasi benda di bingkainya (pemilik 27 Des 2026: "bikin seunik semaksimal mungkin"). QRIS pembayaran TIDAK lewat sini.
   Gambar bendanya (dadu, TV, jendela kapal, ...) sudah ada di berkas bingkai; di sini hanya titik dan mata QR-nya, sama dengan RANCANGAN/koi/booth-desain-cetak/qr-tema/benda.js.
   Tiap tema: [tinta, warna mata, bentuk titik, isi mata, warna dasar]. Tinta minimal 7:1 dan mata 4,5:1 terhadap dasarnya (diuji test_booth_qr_tema.mjs). */
"use strict";(function(g){
const GAYA={koi:["#0E4D32","#7A1F2B","bulat","cincin","#FFFFFF"],
  pos:["#1F3A6B","#B3262E","bulat","cincin","#FFFBF0"],jen:["#000060","#0B6B5A","piksel","kotak","#FFFFFF"],tv:["#2B140A","#B23A12","mendatar","tv","#FFF8E8"],kam:["#2A2350","#A83A22","tegak","rumah","#FFF6DF"],
  klh:["#1B1240","#B8440A","bulat","dadu","#FFFFFF"],kdk:["#1D2F5E","#B3262E","wajik","cincin","#FFFDF6"],dek:["#1A1020","#C2185B","bulat","hati","#FFFFFF"],srt:["#4A1512","#9A1F1A","kotak","kotak","#FFF8E4"],
  kar:["#2B1A66","#8A1F9E","wajik","bintang","#FFFFFF"],kop:["#0E4028","#B3262E","bulat","daun","#FFF9E8"],kon:["#2A0E08","#B3261A","tegak","cincin","#FFF6E4"],pes:["#0D4A55","#B8480F","mendatar","segi8","#FFFDF7"],
  kap:["#173A6E","#8A5A08","bulat","cincin","#FFFDF5"],kor:["#141210","#8E1F14","kotak","kotak","#FBF4E0"],kas:["#2E150C","#B0420E","bulat","cincin","#FFF6E0"],res:["#0C5140","#C0262E","mendatar","salib","#FFFFFF"],
  mus:["#4A0F18","#8A5A08","bulat","kelopak","#FFFBEF"],kal:["#1F1410","#B3262E","kotak","daun","#FFFDF6"],luk:["#1E3F8A","#A8321E","bulat","kelopak","#FFFCF2"],
  cat:["#16110D","#A3222B","kotak","kotak","#FFF8E6"],mah:["#0B3B2C","#B3222A","bulat","kelopak","#FFFDF2"],oli:["#1C1410","#7A1F12","tegak","segi8","#FFFBF0"],adm:["#1D1826","#7A1D1A","bulat","cincin","#FFF8E6"],omb:["#10264A","#A92B18","mendatar","cincin","#FBF3DF"],ter:["#17223F","#A63512","titik","cincin","#FBF0D8"],
  ins:["#14204F","#B52A1C","bulat","cincin","#FFFDF6"],rap:["#0A3329","#A02A1B","mendatar","kotak","#FFFDF6"],ber:["#14211D","#B12A18","bulat","bintang","#FFFDF4"],ban:["#16173A","#A93418","tegak","kelopak","#FFFDF4"],
  gru:["#24120D","#A83A1A","titik","dadu","#FFFAF2"],pas:["#2A160C","#8E140E","wajik","kotak","#FFFAF0"],mej:["#2B1A12","#97301F","tegak","rumah","#FFFEF8"],kep:["#1D0D07","#7A1D18","bulat","berlian","#FFFAF0"],
  ulk:["#6A1238","#C2185B","titik","hati","#FFFFFF"],ulp:["#3A0F1C","#8A5A08","bulat","berlian","#FFFBF2"],ull:["#231266","#C22A22","piksel","kotak","#FFFFFF"],uld:["#1F3A6B","#B3262E","bulat","dadu","#FFFFFF"]};
const gaya=j=>GAYA[String(j||"").replace(/\d+$/,"")]||GAYA.koi;
const kot=(x,y,w,h,r)=>r?`M${x+r} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+h-r}Q${x+w} ${y+h} ${x+w-r} ${y+h}H${x+r}Q${x} ${y+h} ${x} ${y+h-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`:`M${x} ${y}h${w}v${h}h${-w}Z`;
/* searah jarum jam, sama dengan bentuk lain: bentuk bertumpuk yang berlawanan arah saling melubangi */
const bulatan=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 1 ${2*r} 0a${r} ${r} 0 1 1 ${-2*r} 0Z`;
/* satu jalur SVG/canvas untuk semua titik gelap di luar tiga mata */
function jalur(q,j){const n=q.getModuleCount(),mata=(r,c)=>(r<7&&(c<7||c>=n-7))||(r>=n-7&&c<7),D=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&!mata(r,c)&&q.isDark(r,c);let p="";
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(D(r,c)){
    if(j==="mendatar"){if(D(r,c-1))continue;let e=c;while(D(r,e+1))e++;p+=kot(c+.03,r+.08,e-c+.94,.84,.42)}
    else if(j==="tegak"){if(D(r-1,c))continue;let e=r;while(D(e+1,c))e++;p+=kot(c+.08,r+.03,.84,e-r+.94,.42)}
    else if(j==="titik")p+=kot(c+.03,r+.03,.94,.94,.47);
    else if(j==="wajik")p+=`M${c+.5} ${r-.12}L${c+1.12} ${r+.5}L${c+.5} ${r+1.12}L${c-.12} ${r+.5}Z`;
    else if(j==="piksel")p+=kot(c+.05,r+.05,.9,.9,0);
    else if(j==="bulat"){const R=.5,a=D(r-1,c),b=D(r,c+1),d=D(r+1,c),e=D(r,c-1),[i,k,l,m]=[a||e?0:R,a||b?0:R,d||b?0:R,d||e?0:R];
      p+=`M${c+i} ${r}H${c+1-k}${k?`Q${c+1} ${r} ${c+1} ${r+k}`:""}V${r+1-l}${l?`Q${c+1} ${r+1} ${c+1-l} ${r+1}`:""}H${c+m}${m?`Q${c} ${r+1} ${c} ${r+1-m}`:""}V${r+i}${i?`Q${c} ${r} ${c+i} ${r}`:""}Z`}
    else p+=kot(c,r,1,1,0)}
  return p}
/* mata 7x7: [cincin luar, isi]. Cincin digambar bolong (evenodd), isi terpisah karena bentuknya boleh bertumpuk */
const cincin={kotak:0,rumah:.9,cincin:3.5,kelopak:3.1,hati:2.5,tv:2.1,dadu:1.9,bintang:2.1,salib:1.9},
  segi=(a,s,p)=>`M${a+p} ${a}H${a+s-p}L${a+s} ${a+p}V${a+s-p}L${a+s-p} ${a+s}H${a+p}L${a} ${a+s-p}V${a+p}Z`,
  daun=(a,s,p)=>`M${a} ${a+p}Q${a} ${a} ${a+p} ${a}H${a+s}V${a+s-p}Q${a+s} ${a+s} ${a+s-p} ${a+s}H${a}Z`,
  isi={cincin:()=>bulatan(3.5,3.5,1.6),kotak:()=>kot(2,2,3,3,0),tv:()=>kot(1.9,2,3.2,3,.9),rumah:()=>"M3.5 1.7L5.2 3V5.1H1.8V3Z",dadu:()=>kot(2,2,3,3,.7),
    hati:()=>{const s=1.55,x=3.5,y=3.55;return`M${x} ${y+s}C${x-s*1.7} ${y-s*.1} ${x-s*.9} ${y-s*1.2} ${x} ${y-s*.35}C${x+s*.9} ${y-s*1.2} ${x+s*1.7} ${y-s*.1} ${x} ${y+s}Z`},
    bintang:()=>bulatan(3.5,3.5,1.4)+"M"+Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,r=i%2?.98:2.15;return`${(3.5+r*Math.cos(a)).toFixed(3)} ${(3.55+r*Math.sin(a)).toFixed(3)}`}).join("L")+"Z",
    daun:()=>"M2 3.5Q2 2 3.5 2H5V3.5Q5 5 3.500 5H2Z",segi8:()=>segi(1.9,3.2,.9),salib:()=>"M2.7 1.8H4.3V2.7H5.2V4.3H4.3V5.2H2.7V4.3H1.8V2.7H2.7Z",
    kelopak:()=>bulatan(3.5,3.5,1)+Array.from({length:6},(_,i)=>bulatan(+(3.5+.95*Math.cos(i*Math.PI/3)).toFixed(3),+(3.5+.95*Math.sin(i*Math.PI/3)).toFixed(3),.8)).join(""),berlian:()=>"M3.5 1.5L5.5 3.5L3.5 5.5L1.5 3.5Z"};
const luar=j=>j==="segi8"||j==="berlian"?segi(0,7,1.7)+segi(1,5,1.3):j==="daun"?daun(0,7,2.8)+daun(1,5,2):kot(0,0,7,7,cincin[j])+kot(1,1,5,5,Math.max(0,cincin[j]-1));
const letak=n=>[[0,0],[n-7,0],[0,n-7]];
/* cetak = kertas termal: hitam murni tanpa abu. Titik kurang dari 4 px digambar kotak supaya tidak pecah. */
function gambar(x,q,X,Y,u,jenis,cetak){const n=q.getModuleCount(),px=u*x.getTransform().a;let[t,m,J,M]=gaya(jenis);
  const lukis=(c,a,b,k)=>{c.save();c.translate(a,b);c.scale(k,k);c.fillStyle=t;c.fill(new Path2D(jalur(q,J)));c.fillStyle=m;for(const[i,j]of letak(n)){c.save();c.translate(i,j);c.fill(new Path2D(luar(M)),"evenodd");c.fill(new Path2D(isi[M]()));c.restore()}c.restore()};
  if(!cetak)return lukis(x,X,Y,u);
  t=m="#000";if(px<4)J=M="kotak";const s=Math.round(n*px),k=g.document.createElement("canvas");k.width=k.height=s;const c=k.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,s,s);lukis(c,0,0,px);
  const d=c.getImageData(0,0,s,s);for(let i=0;i<d.data.length;i+=4)d.data[i]=d.data[i+1]=d.data[i+2]=d.data[i]<128?0:255;c.putImageData(d,0,0);x.save();x.imageSmoothingEnabled=false;x.drawImage(k,X,Y,n*u,n*u);x.restore()}
/* pengganti createSvgTag({scalable:true}) untuk QR di layar; ruang kosong 4 titik */
function svg(q,jenis){const n=q.getModuleCount(),[t,m,J,M,d]=gaya(jenis);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n+8} ${n+8}"><rect x="-4" y="-4" width="${n+8}" height="${n+8}" fill="${d}"/><path d="${jalur(q,J)}" fill="${t}"/>${letak(n).map(([i,j])=>`<g transform="translate(${i} ${j})" fill="${m}"><path d="${luar(M)}" fill-rule="evenodd"/><path d="${isi[M]()}"/></g>`).join("")}</svg>`}
g.QrTema={GAYA,gaya,jalur,isi,luar,gambar,svg};if(typeof module!=="undefined"&&module.exports)module.exports=g.QrTema;
})(typeof window!=="undefined"?window:globalThis);
