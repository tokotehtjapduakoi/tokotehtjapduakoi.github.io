/* Jendela Tangan · iPadBooth Koi (23 Des 2026). Tamu membentuk jendela dengan dua tangan (atau menarik jari di layar);
   tiap jendela difoto sendiri, jadi satu orang bisa muncul berkali-kali. Semua koordinat 0..1 dari gambar yang dilihat tamu. */
"use strict";(function(g){
const EFEK=["jendela","koran","uang","saset"],MAKS=7,TAHAN=2500,GOYANG=.05,HILANG=500,LUAS_MIN=.018;
const jarak=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const luas=q=>Math.abs(q.reduce((s,p,i)=>{const n=q[(i+1)%4];return s+p.x*n.y-n.x*p.y},0))/2;
/* Empat titik acak -> kiri atas, kanan atas, kanan bawah, kiri bawah (tidak pernah bersilang). */
function urut(t){const cx=t.reduce((s,p)=>s+p.x,0)/4,cy=t.reduce((s,p)=>s+p.y,0)/4,a=t.slice().sort((p,q)=>Math.atan2(p.y-cy,p.x-cx)-Math.atan2(q.y-cy,q.x-cx));
  let k=0;a.forEach((p,i)=>{if(p.x+p.y<a[k].x+a[k].y)k=i});return a.slice(k).concat(a.slice(0,k)).map(p=>({x:p.x,y:p.y}))}
/* Titik tangan MediaPipe (21 per tangan, 0..1 dari yang dilihat tamu): 4 ujung jempol, 8 ujung telunjuk. */
function dariTangan(T){if(!T||T.length<2)return null;const pas=p=>({x:Math.min(1,Math.max(0,p.x)),y:Math.min(1,Math.max(0,p.y))}),[a,b]=T;
  return urut([a[4],a[8],b[4],b[8]].map(pas))}
/* Seberapa terbuka jempol dan telunjuk, dibanding besar telapak: [tangan yang lebih menutup, yang lebih terbuka]. Bentuk L sekitar 1, dicubit mendekati 0. */
const bukaan=T=>T&&T.length>1?T.slice(0,2).map(t=>jarak(t[4],t[8])/(jarak(t[0],t[9])||1)).sort((a,b)=>a-b):null;
/* Mesin mengecilkan gambar jadi 192 px sebelum mencari tangan, jadi tangan tamu yang agak jauh hilang di gambar utuh.
   Karena itu dicari per potongan: [lebar terhadap sisi pendek gambar, letak atas 0..1]. */
const POTONG=[[.8,.6],[.67,1],[.8,0],[.67,.35],[1,.5]];
function potong(i,kanan,w,h){const s=Math.min(w,h)*POTONG[i][0];return{x:kanan?w-s:0,y:(h-s)*POTONG[i][1],w:s,h:s}}
/* Gabung hasil sisi kiri dan kanan; tangan yang sama (pangkal jarinya berdekatan) dihitung sekali. */
function satukan(A,B){const r=[];for(const t of[A[0],B[0],...A.slice(1),...B.slice(1)])if(t&&r.length<2&&!r.some(q=>jarak(q[9],t[9])<.1))r.push(t);return r}
/* Penentu kunci: cubit dua tangan (langsung), atau tahan diam 2,5 detik. Tangan yang hilang sekejap (kabur, tertutup) tidak mengulang hitungan.
   Sesudah terkunci, tangan harus berpindah dulu sebelum jendela berikutnya. */
/* Cubit: jari yang menutup ikut menyeret sudut, jadi yang dikunci adalah bentuk terakhir selagi jari masih terbuka lebar. */
function penahan(){let h=null,jangkar=null,sejak=0,lama=null,lihat=0,jejak=[],cubit=0;return{
  langkah(q,t,buka){if(buka){jejak=jejak.filter(j=>t-j.t<1000);const lebar=Math.max(0,...jejak.map(j=>j.buka));
      if(buka[1]<.38&&lebar>.6){if(++cubit>1){const j=jejak.filter(j=>j.buka>=lebar*.92).pop();jejak=[];cubit=0;h=lama=j.h;jangkar=null;return{q:urut(j.h),maju:1,kunci:true,cubit:true}}return{q:null,maju:0,kunci:false}}cubit=0}
    const r=this.tahan(q,t);if(r.kunci)jejak=[];else if(r.q&&buka){const dekat=jejak.filter(j=>t-j.t<600),lebar=Math.max(0,...dekat.map(j=>j.buka)),utuh=dekat.filter(j=>j.buka>=lebar*.92).pop();jejak.push({t,buka:buka[0],h});
      if(utuh&&buka[0]<lebar*.85)return{q:urut(utuh.h),maju:0,kunci:false}} // jari sedang menutup: jendela di layar ditahan, tidak ikut mengecil
    return r},
  tahan(q,t){if(!q||luas(q)<LUAS_MIN){if(h&&t-lihat<HILANG)return{q:lama?null:urut(h),maju:lama?0:Math.min(.98,(t-sejak)/TAHAN),kunci:false};h=null;jangkar=null;lama=null;return{q:null,maju:0,kunci:false}}
    lihat=t;if(h){let k=0,m=9;for(let r=0;r<4;r++){const d=h.reduce((s,p,i)=>s+jarak(p,q[(i+r)%4]),0);if(d<m){m=d;k=r}}h=h.map((p,i)=>lerp(p,q[(i+k)%4],.4))}else h=q; // k: sudut dicocokkan dengan yang terdekat, bukan urutannya
    if(lama){if(h.some((p,i)=>jarak(p,lama[i])>.12)){lama=null;jangkar=null}else return{q:null,maju:0,kunci:false}}
    if(!jangkar||h.some((p,i)=>jarak(p,jangkar[i])>GOYANG)){jangkar=h;sejak=t}
    const maju=Math.min(1,(t-sejak)/TAHAN);if(maju<1)return{q:urut(h),maju,kunci:false};lama=h;return{q:urut(h),maju:1,kunci:true}},
  ulang(){h=jangkar=lama=null;jejak=[]}}}
/* Jari/telunjuk di layar: dari sudut ke sudut, dimiringkan sedikit supaya terasa ditempel tangan. */
function dariTarik(a,b,n){const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),m=(n%2?-1:1)*.035*(x1-x0);
  const q=[{x:x0,y:y0+m},{x:x1,y:y0-m},{x:x1,y:y1-m},{x:x0,y:y1+m}];return luas(q)<LUAS_MIN?null:q}

const W={merah:"#C4281F",krem:"#F3E7CB",tinta:"#1B1410",emas:"#F2B632",hijau:"#0E4D32",putih:"#FFFDF4"};
const kanvas=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const NAMA={jendela:"kita_lagi.exe",koran:"KABAR SORE",uang:"SERIBU TAWA",saset:"TEH SASET"};
/* Isi jendela sesuai efek. src = foto utuh; hasil kanvas seukuran W0xH0. */
function olah(src,jenis,w,h){const c=kanvas(w,h),x=c.getContext("2d");
  if(jenis==="jendela"){x.drawImage(src,0,0,w,h);return c} // tanpa filter: foto apa adanya
  if(jenis==="saset"){x.drawImage(src,0,0,w,h);const D=x.getImageData(0,0,w,h),d=D.data;for(let i=0;i<d.length;i+=4){const l=.21*d[i]+.72*d[i+1]+.07*d[i+2];for(let k=0;k<3;k++)d[i+k]=((l+(d[i+k]-l)*1.7)-128)*1.15+128}x.putImageData(D,0,0);return c} // per piksel: Safari tidak mengenal ctx.filter
  const u=Math.max(4,Math.round(w/(jenis==="koran"?150:190))),nx=Math.ceil(w/u),ny=Math.ceil(h/u),k=kanvas(nx,ny),y=k.getContext("2d",{willReadFrequently:true});y.drawImage(src,0,0,nx,ny);
  const d=y.getImageData(0,0,nx,ny).data;let lo=255,hi=0;const L=new Float32Array(nx*ny);for(let i=0;i<L.length;i++){L[i]=.21*d[i*4]+.72*d[i*4+1]+.07*d[i*4+2];lo=Math.min(lo,L[i]);hi=Math.max(hi,L[i])}
  const g0=v=>1-Math.min(1,Math.max(0,(v-lo)/Math.max(30,hi-lo)));
  if(jenis==="koran"){x.fillStyle=W.emas;x.fillRect(0,0,w,h);x.fillStyle=W.hijau;x.beginPath();for(let r=0;r<ny;r++)for(let q=0;q<nx;q++){const R=Math.sqrt(g0(L[r*nx+q]))*u*.72;if(R>.4){const X=(q+.5)*u+(r%2?u/2:0),Y=(r+.5)*u;x.moveTo(X+R,Y);x.arc(X,Y,R,0,6.283)}}x.fill()}
  else{x.fillStyle=W.putih;x.fillRect(0,0,w,h);x.fillStyle=W.merah;for(let r=0;r<ny;r++){for(let q=0;q<nx;q++){const T=g0(L[r*nx+q])*u*1.05;if(T>.35)x.fillRect(q*u,(r+.5)*u-T/2,u+.5,T)}}}
  return c}
const jalur=(x,p)=>{x.beginPath();p.forEach((a,i)=>i?x.lineTo(a.x,a.y):x.moveTo(a.x,a.y));x.closePath()};
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
/* Satu jendela: isi terpotong segi empat + bingkai menurut efek. isi=null -> jendela kosong berarsir (belum difoto). */
function lukis(x,w,h,j,isi,o){o=o||{};const q=j.q.map(p=>({x:p.x*w,y:p.y*h})),u=w/640,tinggi=(jarak(q[0],q[3])+jarak(q[1],q[2]))/2,lebar=(jarak(q[0],q[1])+jarak(q[3],q[2]))/2;
  const bar=Math.min(tinggi*.24,21*u),sab=(a,b)=>[lerp(q[0],q[3],a),lerp(q[1],q[2],a),lerp(q[1],q[2],b),lerp(q[0],q[3],b)];
  const cx=(q[0].x+q[1].x+q[2].x+q[3].x)/4,cy=(q[0].y+q[1].y+q[2].y+q[3].y)/4,luar=m=>q.map(p=>{const d=Math.hypot(p.x-cx,p.y-cy)||1;return{x:p.x+(p.x-cx)/d*m,y:p.y+(p.y-cy)/d*m}});
  x.save();x.lineJoin="miter";
  jalur(x,luar(8*u));x.fillStyle=W.krem;x.fill();x.strokeStyle=W.tinta;x.lineWidth=2.2*u;x.stroke();
  x.save();jalur(x,q);x.clip();
  if(isi)x.drawImage(isi,0,0,w,h);else{x.fillStyle="rgba(243,231,203,.42)";x.fillRect(0,0,w,h);x.strokeStyle="rgba(27,20,16,.5)";x.lineWidth=1.4*u;x.beginPath();for(let i=-h;i<w;i+=8*u){x.moveTo(i,h);x.lineTo(i+h,0)}x.stroke()}
  x.restore();
  const teks=(a,b,s,warna,f,tengah)=>{const p=lerp(lerp(q[0],q[3],a),lerp(q[0],q[3],b),.5),r=lerp(lerp(q[1],q[2],a),lerp(q[1],q[2],b),.5),z=bar*f;x.save();x.translate(p.x,p.y);x.rotate(Math.atan2(r.y-p.y,r.x-p.x));x.fillStyle=warna;x.textBaseline="middle";x.textAlign=tengah?"center":"left";let k=z;x.font=`700 ${k}px 'Pixelify Sans',monospace`;const l=jarak(p,r),m=tengah?l*.92:Math.min(l*.68,l-bar*2.9);k*=Math.min(1,m/x.measureText(s).width);x.font=`700 ${k}px 'Pixelify Sans',monospace`;x.fillText(s,tengah?l/2:bar*.35,bar*.04);x.restore()};
  const t=bar/tinggi;
  if(j.efek==="saset"){for(const[a,b]of[[0,t*.42],[1-t*.42,1]]){jalur(x,sab(a,b));x.fillStyle=W.putih;x.fill();x.save();x.clip();const s=sab(a,b);x.strokeStyle=W.merah;x.lineWidth=1.6*u;x.beginPath();for(let i=0;i<=lebar/(4*u);i++){const k=i/(lebar/(4*u)),p=lerp(s[0],s[1],k),r=lerp(s[3],s[2],k);x.moveTo(p.x,p.y);x.lineTo(r.x,r.y)}x.stroke();x.restore()}
    jalur(x,sab(1-t*1.75,1-t*.42));x.fillStyle=W.merah;x.fill();teks(1-t*1.75,1-t*.42,"TEH SASET · ISI 1 ORANG",W.emas,.74,1)}
  else{const bawah=j.efek==="uang",A=bawah?1-t:0;jalur(x,sab(A,A+t));x.fillStyle=j.efek==="koran"?W.tinta:W.merah;x.fill();teks(A,A+t,o.nama||NAMA[j.efek],j.efek==="koran"?W.emas:"#fff",.72,j.efek!=="jendela");
    if(j.efek==="jendela"&&lebar>90*u){const a=lerp(q[0],q[3],t/2),b=lerp(q[1],q[2],t/2),s=bar*.66;x.save();x.translate(b.x,b.y);x.rotate(Math.atan2(b.y-a.y,b.x-a.x));for(let i=0;i<3;i++){const X=-(i+1)*(s+2*u)-2*u;x.fillStyle=W.krem;x.fillRect(X,-s/2,s,s);x.strokeStyle=W.tinta;x.lineWidth=1.5*u;x.strokeRect(X,-s/2,s,s);x.beginPath();if(i===0){x.moveTo(X+s*.28,-s*.22);x.lineTo(X+s*.72,s*.22);x.moveTo(X+s*.72,-s*.22);x.lineTo(X+s*.28,s*.22)}else if(i===1)x.rect(X+s*.25,-s*.22,s*.5,s*.44);else{x.moveTo(X+s*.25,s*.24);x.lineTo(X+s*.75,s*.24)}x.stroke()}x.restore()}}
  jalur(x,q);x.strokeStyle=W.tinta;x.lineWidth=2*u;x.stroke();
  if(o.aktif){jalur(x,luar(13*u));x.strokeStyle=W.emas;x.lineWidth=4*u;x.stroke()}
  if(o.sudut){for(const p of q){const s=11*u;x.fillStyle=W.putih;x.fillRect(p.x-s/2,p.y-s/2,s,s);x.strokeStyle=W.tinta;x.lineWidth=2*u;x.strokeRect(p.x-s/2,p.y-s/2,s,s)}}
  if(o.maju>0&&o.maju<1){const a=lerp(q[3],q[2],0),b=lerp(q[3],q[2],o.maju);x.strokeStyle=W.tinta;x.lineWidth=12*u;x.lineCap="butt";x.beginPath();x.moveTo(a.x,a.y);x.lineTo(q[2].x,q[2].y);x.stroke();x.strokeStyle=W.emas;x.lineWidth=7*u;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}
  x.restore()}
/* Gambar jadi: latar + tiap jendela dengan fotonya sendiri. */
function susun(latar,jendela,foto){const w=latar.width,h=latar.height,c=kanvas(w,h),x=c.getContext("2d");x.drawImage(latar,0,0);jendela.forEach((j,i)=>lukis(x,w,h,j,foto[i]?olah(foto[i],j.efek,w,h):null));return c}
g.BoothJendela={EFEK,MAKS,TAHAN,luas,urut,dariTangan,bukaan,satukan,POTONG,potong,dariTarik,penahan,olah,lukis,susun,kanvas};
if(typeof module!=="undefined"&&module.exports)module.exports=g.BoothJendela;
})(typeof window!=="undefined"?window:globalThis);
