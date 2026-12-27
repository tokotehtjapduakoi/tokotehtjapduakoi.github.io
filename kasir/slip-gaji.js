/* Slip gaji bergambar (Atur → Gaji): satu gambar untuk satu kru, digambar di HP pemilik. Tidak ada yang dikirim ke server;
   pemilik membagikannya sendiri. Dimuat pemilik.js saat pertama dipakai. */
(function(){"use strict";
const W=1080,KX=96,KW=888,X=152,R=928; // kertas dan isinya
const F={c:"Chonburi, serif",p:"'Patrick Hand', sans-serif",m:"'Courier Prime', monospace"};
const HURUF="https://fonts.googleapis.com/css2?family=Chonburi&family=Courier+Prime:wght@700&family=Patrick+Hand&display=swap";
const rp=n=>(n<0?"-":"")+"Rp"+Math.abs(Math.round(n)).toLocaleString("id-ID"),jam=n=>Number(n).toLocaleString("id-ID",{maximumFractionDigits:2});
const BLN=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"],tgl=d=>`${Number(d.slice(8))} ${BLN[Number(d.slice(5,7))-1]}`;

// Baris slip. Jumlah barisnya harus sama dengan total dari database; kalau tidak, slip tidak dibuat.
function isi(k,d){const N=x=>Number(x)||0,cat=j=>k.catatan.filter(c=>c.jenis===j&&!c.absen),
    hari=a=>[...new Set(a.map(c=>tgl(c.day)))].join(", "),nama=(c,umum)=>c.ket&&c.ket.length<=22?[c.ket,""]:[umum,c.ket||""];
  const atas=[["Gaji pokok",N(k.pokok),k.hari_kerja<k.hari_bulan?`${k.hari_kerja} dari ${k.hari_bulan} hari`:""]];
  for(const c of cat("tambahan")){const [a,z]=nama(c,"Tambahan");atas.push([a,N(c.nilai),[c.dari?`${c.kali} dari ${c.dari} kali`:tgl(c.day),z].filter(Boolean).join(", ")])}
  if(N(k.lembur))atas.push([`Lembur ${jam(k.lembur_jam)} jam`,N(k.lembur),Math.round(k.lembur_jam*d.tarif_lembur)===N(k.lembur)?`${rp(d.tarif_lembur)} per jam`:""]);
  if(N(k.bonus))atas.push(["Bonus omzet",N(k.bonus),""]);
  if(N(k.tip))atas.push(["Tip",N(k.tip),hari(cat("tip"))]);
  if(N(k.potong))atas.push([`Libur lebih ${k.libur_lebih} hari`,-N(k.potong),`libur ${k.libur.length} hari, jatahnya ${k.jatah}`]);
  const bawah=cat("ambil").map(c=>["Sudah diambil",-N(c.nilai),[tgl(c.day),c.ket].filter(Boolean).join(", ")]);
  const jml=a=>a.reduce((t,b)=>t+b[1],0);
  if(jml(atas)!==N(k.total)||jml(bawah)!==-N(k.ambil))throw new Error("Rincian slip tidak sama dengan totalnya. Muat ulang lalu coba lagi.");
  if(N(k.bayar)!==N(k.sisa))bawah.push(["Dibulatkan ke ribuan",N(k.bayar)-N(k.sisa),""]);
  return {atas,bawah}}

function kalender(k,bulan){const [y,m]=bulan.split("-").map(Number),n=new Date(Date.UTC(y,m,0)).getUTCDate(),out=Array((new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7).fill(null);
  const lembur={},raya=new Set();for(const c of k.catatan)if(!c.absen){if(c.jenis==="lembur")lembur[c.day]=c.jam;if(c.jenis==="libur_raya")raya.add(c.day)}
  for(let i=1;i<=n;i++){const h=`${bulan}-${String(i).padStart(2,"0")}`;
    out.push(k.masuk&&h<k.masuk?[i,"belum",""]:raya.has(h)?[i,"raya","hari raya"]:k.libur.includes(h)?[i,"libur","libur"]:lembur[h]?[i,"lembur",`+${jam(lembur[h])} jam`]:[i,"",""])}
  return {hari:out,lain:Math.round((Number(k.lembur_jam)-Object.values(lembur).reduce((a,b)=>a+Number(b),0))*100)/100}}

const gambarMuat=u=>new Promise((ya,no)=>{const i=new Image();i.onload=()=>ya(i);i.onerror=()=>no(new Error("Gambar slip belum termuat. Cek sinyal lalu coba lagi."));i.src=u});
async function huruf(){if(!document.querySelector("link[data-slip]"))await new Promise(ya=>{const l=document.createElement("link");l.rel="stylesheet";l.href=HURUF;l.dataset.slip="1";l.onload=ya;l.onerror=()=>{l.remove();ya()};document.head.append(l)});
  await Promise.all(["40px Chonburi","40px 'Patrick Hand'","700 40px 'Courier Prime'"].map(f=>document.fonts.load(f,"Rp0123 Aa").catch(()=>{})))} // gagal = huruf cadangan, slip tetap jadi

async function buat(k,d,surat,judulBulan){
  const {atas,bawah}=isi(k,d),kal=kalender(k,d.bulan),lunas=!!k.dibayar_at,bulan=judulBulan.split(" ")[0];
  const [lampion,karavan,kucing,segel]=await Promise.all(["../assets/karavan/lampion.svg","../assets/adegan/karavan.svg","../assets/adegan/kucing-duduk.svg","../assets/koi/yinyang.webp"].map(gambarMuat).concat(huruf()));
  const cv=document.createElement("canvas"),g=cv.getContext("2d");
  const tulis=(t,x,y,font,warna,rata="left")=>{g.font=font;g.fillStyle=warna;g.textAlign=rata;g.fillText(t,x,y)};
  const potong=(t,font,lebar)=>{g.font=font;const out=[];let b="";
    for(const kata of String(t).split(/\s+/)){let s=kata;const c=b?b+" "+s:s;if(g.measureText(c).width<=lebar){b=c;continue}if(b)out.push(b);
      while(g.measureText(s).width>lebar){let n=s.length-1;while(n>1&&g.measureText(s.slice(0,n)).width>lebar)n--;out.push(s.slice(0,n));s=s.slice(n)}b=s}
    if(b)out.push(b);return out};
  // ukur dulu: tinggi gambar mengikuti isi
  const fNama=g=>`${g}px ${F.p}`;let besar=78;g.font=fNama(besar);while(besar>26&&g.measureText("Untuk "+k.nama).width>540)g.font=fNama(besar-=4);
  const sBaris=potong(surat,`36px ${F.p}`,626),siap=a=>a.map(([t,n,z])=>({t,n,z:z?potong(z,`29px ${F.p}`,R-X):[]})),A1=siap(atas),B1=siap(bawah);
  const tinggi=a=>a.reduce((t,b)=>t+58+b.z.length*35,0),KY=671;
  const yGaris=KY+148+sBaris.length*47+18,yTotal=yGaris+22+tinggi(A1)+10,yJudul=yTotal+92+tinggi(B1)+58,yKal=yJudul+62,barisKal=Math.ceil(kal.hari.length/7);
  const yKalAkhir=yKal+barisKal*90+(kal.lain>0?44:0),yDepan=yKalAkhir+34,yBawah=yDepan+470,yKaki=yBawah+66,H=yKaki+76+(lunas?0:76);
  cv.width=W;cv.height=H;
  // malam bersisik
  const r=g.createRadialGradient(540,500,0,540,500,760);r.addColorStop(0,"#2f6b45");r.addColorStop(.45,"#0E4D32");r.addColorStop(1,"#062417");g.fillStyle=r;g.fillRect(0,0,W,770);
  g.save();g.globalAlpha=.16;g.strokeStyle="#F6D98A";g.lineWidth=2;for(let b=0;b*20<800;b++)for(let x=(b%2)*40;x<=W+40;x+=80)for(const q of [38,26,14]){g.beginPath();g.arc(x,b*20,q,Math.PI,0);g.stroke()}g.restore();
  // meja kayu
  for(let y=770,i=0;y<H;y+=122,i++){g.fillStyle=i%2?"#744328":"#6b3b22";g.fillRect(0,y,W,122);g.fillStyle="#552b17";g.fillRect(0,y+118,W,4)}
  g.fillStyle="#C9A24B";g.fillRect(0,760,W,14);
  const lt=92*lampion.height/lampion.width;g.drawImage(lampion,34,-14,92,lt);g.drawImage(lampion,W-126,-14,92,lt);
  tulis("Hari Gajian!",540,156,`104px ${F.c}`,"#7A1F2B","center");tulis("Hari Gajian!",540,150,`104px ${F.c}`,"#F6D98A","center");
  tulis(`${judulBulan}, dari karavan Tjap Dua Koi`,540,217,`38px ${F.p}`,"#F6EFDF","center");
  g.drawImage(karavan,130,252,820,820*karavan.height/karavan.width);
  // amplop belakang, kertas
  g.fillStyle="#5a141e";g.beginPath();g.moveTo(40,yDepan);g.lineTo(KX+34,yDepan-150);g.lineTo(W-KX-34,yDepan-150);g.lineTo(W-40,yDepan);g.lineTo(W-40,yBawah-10);g.lineTo(40,yBawah-10);g.fill();
  g.save();g.shadowColor="#0008";g.shadowBlur=30;g.shadowOffsetY=10;g.fillStyle="#FBF5E6";g.fillRect(KX,KY,KW,yDepan+96-KY);g.restore();
  g.fillStyle="#d9c9a066";for(let y=KY+13;y<yDepan+96;y+=26)for(let x=KX+13;x<KX+KW;x+=26){g.beginPath();g.arc(x,y,1.7,0,7);g.fill()}
  g.drawImage(kucing,KX+KW-236,KY-92,210,210*kucing.height/kucing.width);
  tulis("Untuk "+k.nama,X,KY+112,fNama(besar),"#7A1F2B");
  sBaris.forEach((t,i)=>tulis(t,X,KY+172+i*47,`36px ${F.p}`,"#2b3a33"));
  const garis=(y,t)=>{g.fillStyle="#0E4D32";g.fillRect(X,y,R-X,t)};garis(yGaris,4);
  const barisUang=(b,y,warna,uk=32,un=36)=>{const angka=rp(b.n);tulis(b.t,X,y+36,`700 ${uk}px ${F.m}`,warna);const a=X+g.measureText(b.t).width+16;tulis(angka,R,y+36,`700 ${un}px ${F.m}`,warna,"right");const z=R-g.measureText(angka).width-14;
    g.fillStyle="#b9a677";for(let x=a;x<z;x+=9){g.beginPath();g.arc(x,y+33,2,0,7);g.fill()}
    (b.z||[]).forEach((t,i)=>tulis(t,X,y+74+i*35,`29px ${F.p}`,"#5b5140"));return y+58+(b.z||[]).length*35};
  let y=yGaris+22;for(const b of A1)y=barisUang(b,y,b.n<0?"#8d1f28":"#1F2A25");
  garis(yTotal,3);barisUang({t:"Total gaji",n:Number(k.total)},yTotal+20,"#0E4D32",36,42);y=yTotal+92;for(const b of B1)y=barisUang(b,y,b.n<0&&b.t!=="Dibulatkan ke ribuan"?"#8d1f28":"#1F2A25");
  // kalender
  tulis(`${bulan}mu di karavan`,X,yJudul,`38px ${F.c}`,"#7A1F2B");
  const lb=(R-X-48)/7;["Sen","Sel","Rab","Kam","Jum","Sab","Min"].forEach((t,i)=>tulis(t,X+i*(lb+8)+lb/2,yKal-16,`27px ${F.p}`,"#5b5140","center"));
  const GAYA={"":["#efe3c6",null,"#1F2A25"],lembur:["#0E4D32",null,"#F6D98A"],libur:["#fff",["#B3262E",4],"#B3262E"],raya:["#B3262E",null,"#fff"],belum:[null,["#d5c49a",2],"#8a7c5c"]};
  kal.hari.forEach((h,i)=>{if(!h)return;const x=X+(i%7)*(lb+8),t=yKal+Math.floor(i/7)*90,[isiW,tepi,tinta]=GAYA[h[1]];g.beginPath();const s=tepi?tepi[1]/2:0;
    if(g.roundRect)g.roundRect(x+s,t+s,lb-2*s,82-2*s,12);else g.rect(x+s,t+s,lb-2*s,82-2*s);
    if(isiW){g.fillStyle=isiW;g.fill()}if(tepi){g.strokeStyle=tepi[0];g.lineWidth=tepi[1];g.stroke()}
    tulis(String(h[0]),x+lb/2,t+(h[2]?38:52),`700 34px ${F.m}`,tinta,"center");if(h[2])tulis(h[2],x+lb/2,t+67,`25px ${F.p}`,tinta,"center")});
  if(kal.lain>0)tulis(`Ditambah lembur ${jam(kal.lain)} jam dari absen Kasir.`,X,yKal+barisKal*90+28,`29px ${F.p}`,"#5b5140");
  // amplop depan
  g.save();g.shadowColor="#0007";g.shadowBlur=14;g.shadowOffsetY=-8;g.fillStyle="#7A1F2B";g.beginPath();g.moveTo(40,yDepan);g.lineTo(540,yDepan+160);g.lineTo(1040,yDepan);g.lineTo(1040,yBawah);g.lineTo(40,yBawah);g.fill();g.restore();
  g.strokeStyle="#5a141e";g.lineWidth=5;g.beginPath();g.moveTo(50,yBawah-10);g.lineTo(370,yDepan+226);g.moveTo(1030,yBawah-10);g.lineTo(710,yDepan+226);g.stroke();
  g.strokeStyle="#C9A24B";g.lineWidth=6;g.beginPath();g.moveTo(40,yDepan);g.lineTo(540,yDepan+160);g.lineTo(1040,yDepan);g.stroke();
  const sy=yDepan+146;for(const [q,w,dy] of [[84,"#4d1018",7],[84,"#C9A24B",0],[77,"#B3262E",0]]){g.fillStyle=w;g.beginPath();g.arc(540,sy+dy,q,0,7);g.fill()}
  g.drawImage(segel,471,sy-69,138,138*segel.height/segel.width);
  const wt=lunas?new Date(new Date(k.dibayar_at).getTime()+288e5).toISOString().slice(0,10):"";
  tulis(lunas?`Dibayar ${tgl(wt)} ${wt.slice(0,4)}`:k.bayar<0?"Kelebihan diambil":"Akan dibayar",540,yDepan+280,`37px ${F.p}`,"#F6EFDF","center");
  tulis(rp(Math.abs(k.bayar)),540,yDepan+380,`92px ${F.c}`,"#F6D98A","center");
  tulis("Ada yang nggak cocok? Bilang saja ke kami, ya.",540,yKaki,`32px ${F.p}`,"#F6EFDF","center");tulis(`Rincian ini cuma untuk ${k.nama}.`,540,yKaki+43,`32px ${F.p}`,"#F6EFDF","center");
  if(!lunas){g.fillStyle="#F2C24E";g.fillRect(0,H-68,W,68);tulis("CONTOH, ANGKA BELUM FINAL",540,H-24,`700 30px ${F.m}`,"#1F2A25","center")}
  return new Promise((ya,no)=>cv.toBlob(b=>b?ya(b):no(new Error("Slip belum bisa dibuat. Coba lagi.")),"image/png"))}
window.KasirSlipGaji={isi,kalender,buat};
})();
