/* Jendela Tangan · iPadBooth Koi (23 Des 2026). Tamu membentuk jendela dengan dua tangan (atau menarik jari di layar);
   tiap jendela difoto sendiri, jadi satu orang bisa muncul berkali-kali. Semua koordinat 0..1 dari gambar yang dilihat tamu. */
"use strict";(function(g){
const EFEK=["jendela","koran","uang","saset"],MAKS=2,TAHAN=1500,GOYANG=.03,LUAS_MIN=.018;
const jarak=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const luas=q=>Math.abs(q.reduce((s,p,i)=>{const n=q[(i+1)%4];return s+p.x*n.y-n.x*p.y},0))/2;
/* Empat titik acak -> kiri atas, kanan atas, kanan bawah, kiri bawah (tidak pernah bersilang). */
function urut(t){const cx=t.reduce((s,p)=>s+p.x,0)/4,cy=t.reduce((s,p)=>s+p.y,0)/4,a=t.slice().sort((p,q)=>Math.atan2(p.y-cy,p.x-cx)-Math.atan2(q.y-cy,q.x-cx));
  let k=0;a.forEach((p,i)=>{if(p.x+p.y<a[k].x+a[k].y)k=i});return a.slice(k).concat(a.slice(0,k)).map(p=>({x:p.x,y:p.y}))}
/* Titik badan MediaPipe: 15/16 pergelangan, 19/20 telunjuk, 21/22 jempol. Model memberi pangkal jari, jadi dipanjangkan sampai ujungnya. */
function dariBadan(b,cermin){if(!b)return null;const yakin=i=>b[i]&&(b[i].visibility==null||b[i].visibility>.45);if(![15,16,19,20,21,22].every(yakin))return null;
  const ujung=(w,j)=>{const x=b[w].x+(b[j].x-b[w].x)*1.5,y=b[w].y+(b[j].y-b[w].y)*1.5;return{x:cermin?1-x:x,y}};
  const t=[ujung(15,19),ujung(15,21),ujung(16,20),ujung(16,22)];return t.every(p=>p.x>-.05&&p.x<1.05&&p.y>-.05&&p.y<1.05)?urut(t):null}
/* Penentu kunci: tahan diam 1,5 detik. Sesudah terkunci, tangan harus berpindah dulu sebelum jendela berikutnya. */
function penahan(){let h=null,jangkar=null,sejak=0,lama=null;return{
  langkah(q,t){if(!q||luas(q)<LUAS_MIN){h=null;jangkar=null;lama=null;return{q:null,maju:0,kunci:false}}
    h=h?h.map((p,i)=>({x:p.x+(q[i].x-p.x)*.4,y:p.y+(q[i].y-p.y)*.4})):q;
    if(lama){if(h.some((p,i)=>jarak(p,lama[i])>.12)){lama=null;jangkar=null}else return{q:null,maju:0,kunci:false}}
    if(!jangkar||h.some((p,i)=>jarak(p,jangkar[i])>GOYANG)){jangkar=h;sejak=t}
    const maju=Math.min(1,(t-sejak)/TAHAN);if(maju<1)return{q:h,maju,kunci:false};const jadi=h.map(p=>({x:p.x,y:p.y}));lama=jadi;return{q:jadi,maju:1,kunci:true}},
  ulang(){h=jangkar=lama=null}}}
/* Jari/telunjuk di layar: dari sudut ke sudut, dimiringkan sedikit supaya terasa ditempel tangan. */
function dariTarik(a,b,n){const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),m=(n%2?-1:1)*.035*(x1-x0);
  const q=[{x:x0,y:y0+m},{x:x1,y:y0-m},{x:x1,y:y1-m},{x:x0,y:y1+m}];return luas(q)<LUAS_MIN?null:q}

const W={merah:"#C4281F",krem:"#F3E7CB",tinta:"#1B1410",emas:"#F2B632",hijau:"#0E4D32",putih:"#FFFDF4"};
const kanvas=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const NAMA={jendela:"kita_lagi.exe",koran:"KABAR SORE",uang:"SERIBU TAWA",saset:"TEH SASET"};
/* Isi jendela sesuai efek. src = foto utuh; hasil kanvas seukuran W0xH0. */
function olah(src,jenis,w,h){const c=kanvas(w,h),x=c.getContext("2d");
  if(jenis==="jendela"||jenis==="saset"){x.filter=jenis==="saset"?"saturate(1.7) contrast(1.15)":"contrast(1.08) brightness(1.06)";x.drawImage(src,0,0,w,h);return c}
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
  const teks=(a,b,s,warna,f,tengah)=>{const p=lerp(lerp(q[0],q[3],a),lerp(q[0],q[3],b),.5),r=lerp(lerp(q[1],q[2],a),lerp(q[1],q[2],b),.5),z=bar*f;x.save();x.translate(p.x,p.y);x.rotate(Math.atan2(r.y-p.y,r.x-p.x));x.fillStyle=warna;x.textBaseline="middle";x.textAlign=tengah?"center":"left";let k=z;x.font=`700 ${k}px 'Pixelify Sans',monospace`;const l=jarak(p,r),m=l*(tengah?.92:.68);k*=Math.min(1,m/x.measureText(s).width);x.font=`700 ${k}px 'Pixelify Sans',monospace`;x.fillText(s,tengah?l/2:bar*.35,bar*.04);x.restore()};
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
g.BoothJendela={EFEK,MAKS,TAHAN,luas,urut,dariBadan,dariTarik,penahan,olah,lukis,susun,kanvas};
if(typeof module!=="undefined"&&module.exports)module.exports=g.BoothJendela;
})(typeof window!=="undefined"?window:globalThis);
