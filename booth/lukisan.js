/* iPadBooth Koi · Salah Masuk Lukisan (ide pemilik, 23 Des 2026): wajah tamu masuk lubang wajah lukisan terkenal, satu orang satu lukisan.
   Lukisan domain publik (Wikimedia Commons), dipanggang RANCANGAN/koi/booth-desain-cetak/salah-masuk-lukisan/panggang_lukisan.py.
   Angka lubang: pusat x,y dan jari-jari a,b dalam satuan LEBAR lukisan (3:4), r = miring; rata/sebar = warna kulit asli di lukisan. */
"use strict";(function(g){
const TINGGI=4/3,Z=[.65,1.8],LONGGAR=1.15; // LONGGAR: tepi lubang yang lembut juga harus tertutup kamera
const DAFTAR=[{n:"mona",x:.4944,y:.5222,a:.1741,b:.2556,r:0,rata:[183,140,67],sebar:[37,38,23]},{n:"mutiara",x:.3789,y:.7158,a:.1825,b:.2807,r:.1396,rata:[151,126,108],sebar:[52,49,44]},
  {n:"gogh",x:0.5362,y:0.5913,a:0.2638,b:0.4058,r:0.2094,rata:[158,122,85],sebar:[43,44,36]},{n:"leyster",x:.5033,y:.4417,a:.1967,b:.2583,r:-.1047,rata:[181,135,100],sebar:[38,31,26]}];
let bolong=false;const lubangi=v=>{bolong=v}; // bingkai baru: lukisannya sudah tercetak di bingkai dan lubang wajahnya oval, jadi fotonya dipasang biasa
const aktif=j=>!bolong&&/^luk\d?$/.test(j),jepit=(v,a,b)=>Math.min(b,Math.max(a,v)),angka=(v,d)=>Number.isFinite(v)?v:d,berkas=(i,cetak)=>`struk/lukisan-${DAFTAR[i].n}-${cetak?"c":"w"}.webp`;
const gambarAda={};let janji=null;
const muat=()=>janji||(janji=Promise.all(DAFTAR.flatMap((_,i)=>[0,1].map(c=>new Promise((ok,no)=>{const im=new Image(),u=berkas(i,c);im.onload=()=>{gambarAda[u]=im;ok()};im.onerror=()=>no(new Error("Lukisan gagal dimuat"));im.src=u})))).catch(e=>{janji=null;throw e}));
/* Letak gambar kamera utuh (W x H) di atas lukisan ke-i. muka = geseran & besar dari tamu. Dipakai layar kamera DAN hasil jadi. */
function petakan(W,H,i,muka){const d=DAFTAR[i],m=muka||{},z=jepit(angka(m.z,1),...Z),q=2*d.b*z/(.55*Math.min(W,H)),w=W*q,h=H*q,X=Math.max(0,w/2-d.a*LONGGAR),Y=Math.max(0,h/2-d.b*LONGGAR);
  return{x:d.x+jepit(angka(m.x,0),-X,X)-w/2,y:d.y+jepit(angka(m.y,0),-Y,Y)-h/2,w,h}}
const berikut=(shots,n)=>{for(let i=0;i<n;i++)if(!shots[i])return i;return -1};
/* Pengganti gambarSlot: kamera -> warna mendekati lukisan -> lukisan berlubang di atasnya. */
function gambar(x,o,s,i,sk,kanvas){
  const src=o.shots[i],d=DAFTAR[i],w=Math.round(s.w*sk),h=Math.round(s.h*sk),c=kanvas(w,h),t=c.getContext("2d");
  if(src){const p=petakan(src.videoWidth||src.width,src.videoHeight||src.height,i,(o.muka||[])[i]),X=p.x*w,Y=p.y*w,L=p.w*w,T=p.h*w;
    t.imageSmoothingQuality="high";t.save();if(Array.isArray(o.mirror)?o.mirror[i]:o.mirror){t.translate(2*X+L,0);t.scale(-1,1)}t.drawImage(src,X,Y,L,T);t.restore();
    const a=d.a*LONGGAR*w,b=d.b*LONGGAR*w,kx=Math.max(0,Math.floor(d.x*w-a*1.1)),ky=Math.max(0,Math.floor(d.y*w-b*1.1)),kw=Math.min(w-kx,Math.ceil(a*2.2)),kh=Math.min(h-ky,Math.ceil(b*2.2)),px=t.getImageData(kx,ky,kw,kh),D=px.data;
    const n=[0,0,0],n2=[0,0,0];let N=0;if(o.cetak)for(let k=0;k<D.length;k+=4)D[k]=D[k+1]=D[k+2]=.299*D[k]+.587*D[k+1]+.114*D[k+2];
    for(let y=0;y<kh;y+=2)for(let u=0;u<kw;u+=2){const ex=(u+kx-d.x*w)/(d.a*w*.8),ey=(y+ky-d.y*w)/(d.b*w*.8);if(ex*ex+ey*ey>1)continue;const k=(y*kw+u)*4;N++;for(let q=0;q<3;q++){n[q]+=D[k+q];n2[q]+=D[k+q]*D[k+q]}}
    // kertas thermal: wajah dibuat terang dan kontras supaya mata & mulut terbaca; HP: 75% ke warna lukisan, sisanya warna kulit asli
    const rata=o.cetak?[172,172,172]:d.rata,sebar=o.cetak?[56,56,56]:d.sebar,campur=o.cetak?1:.75;
    for(let q=0;q<3&&N;q++){const m=n[q]/N,sd=Math.max(8,Math.sqrt(Math.max(0,n2[q]/N-m*m))),kuat=o.cetak?jepit(sebar[q]/sd,.8,2.2):.35+.65*jepit(sebar[q]/sd,.5,1.6);
      for(let k=q;k<D.length;k+=4){const v=(D[k]-m)*kuat+rata[q],atas=rata[q]+sebar[q];D[k]+=campur*((v>atas?atas+(v-atas)*.4:v)-D[k])}} // kilap dahi diredam
    t.putImageData(px,kx,ky)}
  else{t.fillStyle="#2F9E5B";t.fillRect(0,0,w,h)}
  const im=gambarAda[berkas(i,o.cetak)];if(!im)throw new Error("Lukisan belum dimuat");t.drawImage(im,0,0,w,h);x.drawImage(c,s.x,s.y,s.w,s.h)}
g.BoothLukisan={lubangi,DAFTAR,TINGGI,Z,aktif,muat,petakan,berikut,berkas,gambar};
})(window);
