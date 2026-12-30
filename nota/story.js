/* Kartu Story 1080×1920: jendela karavan malam, kucing menyodorkan kartu koi yang didapat, minuman pembeli di meja.
   Digambar di HP pembeli dari gambar yang sudah ada; tidak ada yang dikirim ke server. */
(function(){
"use strict";
const muat=s=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error("gambar "+s));i.src=s});
async function gambar(kanvas,{kartu,cups,minum}){
  const [lam,kuc,krt,...cup]=await Promise.all(["../assets/nota/lampion.webp","../assets/adegan/kucing-duduk.svg",kartu?`../assets/kartu/${kartu.id}.webp`:"../assets/nota/kartu.webp",...cups.map(c=>`../assets/nota/${c}.webp`)].map(muat));
  await Promise.all(['700 100px "Oswald"','400 60px "Kaushan Script"','700 40px "Atkinson Hyperlegible Next"'].map(f=>document.fonts.load(f)));
  const x=kanvas.getContext("2d"),L=1080,T=1920,meja=1330;
  // dinding dalam karavan: papan kayu hijau + cahaya lampu
  x.fillStyle="#0C4029";x.fillRect(0,0,L,T);
  for(let i=0;i<12;i++){x.fillStyle=i%2?"#0E472E":"#0B3B26";x.fillRect(i*90,0,90,meja);x.fillStyle="#08301F";x.fillRect(i*90,0,3,meja)}
  let b=7;const acak=()=>(b=(b*16807)%2147483647)/2147483647;
  for(let i=0;i<520;i++){x.fillStyle=acak()>.5?"rgba(255,244,220,.05)":"rgba(0,0,0,.13)";x.fillRect(acak()*L,acak()*meja,2,20+acak()*90)}
  const cahaya=x.createRadialGradient(430,820,40,430,820,760);cahaya.addColorStop(0,"#F2B45C");cahaya.addColorStop(.35,"#8A5A22");cahaya.addColorStop(1,"#000");
  x.globalCompositeOperation="screen";x.fillStyle=cahaya;x.fillRect(0,0,L,meja);x.globalCompositeOperation="source-over";
  // tali lampion
  x.strokeStyle="#C9A24B";x.lineWidth=6;x.beginPath();x.moveTo(-20,30);x.quadraticCurveTo(540,150,1100,30);x.stroke();
  [[90,48,112],[320,78,124],[540,88,128],[760,78,124],[990,48,112]].forEach(([cx,y,w])=>x.drawImage(lam,cx-w/2,y,w,w*lam.naturalHeight/lam.naturalWidth));
  // judul di atas batas aman Story (250 px dari atas)
  x.textAlign="center";x.fillStyle="#FFF4DC";x.shadowColor="#072a1b";x.shadowOffsetY=6;
  const tulis=(t,f,uk,y,maks=940)=>{do{x.font=f.replace("#",uk);uk-=4}while(x.measureText(t).width>maks&&uk>30);x.fillText(t,540,y)};
  tulis(minum?`Minum ${minum},`:"Mampir ke karavan,",'400 #px "Kaushan Script"',84,425);
  tulis(kartu?`dapat ${kartu.nama}`.toUpperCase():"KETEMU DUA KOI",'700 #px "Oswald"',132,563);
  x.shadowColor="transparent";x.shadowOffsetY=0;
  // kucing di belakang kartu
  const kw=600,kh=kw*kuc.height/kuc.width;x.drawImage(kuc,375-kw*.44,548,kw,kh);
  // meja karavan
  x.fillStyle="#7A1F2B";x.fillRect(0,meja,L,T-meja);x.fillStyle="#5B141E";x.fillRect(0,meja+118,L,T-meja-118);
  for(let i=0;i<260;i++){x.fillStyle=acak()>.5?"rgba(255,220,170,.07)":"rgba(0,0,0,.12)";x.fillRect(acak()*L,meja+acak()*(T-meja),60+acak()*160,2)}
  x.fillStyle="#C9A24B";x.fillRect(0,meja,L,7);x.fillRect(0,meja+112,L,5);x.fillRect(0,meja+176,L,5);
  x.strokeStyle="#C9A24B";x.lineWidth=4;for(let i=-10;i<L;i+=48){x.beginPath();x.moveTo(i,meja+168);x.lineTo(i,meja+127);x.lineTo(i+36,meja+127);x.lineTo(i+36,meja+156);x.lineTo(i+14,meja+156);x.lineTo(i+14,meja+142);x.lineTo(i+24,meja+142);x.stroke()}
  // kartu miring + dua kaki kucing memegangnya
  x.save();x.translate(375,1100);x.rotate(-.06);const w=480,h=w*krt.naturalHeight/krt.naturalWidth;
  x.shadowColor="rgba(0,0,0,.5)";x.shadowBlur=36;x.shadowOffsetY=18;x.drawImage(krt,-w/2,-h/2,w,h);x.shadowColor="transparent";x.shadowBlur=0;x.shadowOffsetY=0;
  x.fillStyle="#11140f";x.strokeStyle="#C9A24B";x.lineWidth=6;for(const px of [-150,150]){x.beginPath();x.ellipse(px,-h/2-4,48,31,0,0,7);x.fill();x.stroke();x.lineWidth=4;for(const j of [-18,18]){x.beginPath();x.moveTo(px+j,-h/2+4);x.lineTo(px+j,-h/2+22);x.stroke()}x.lineWidth=6}
  x.restore();
  // minuman pembeli, berdiri di meja
  cup.forEach((c,i)=>{const cw=cup.length>1?312:384,ch=cw*c.naturalHeight/c.naturalWidth,cx=cup.length>1?[700,892][i]:822,dasar=meja+86+(i?18:0);
    x.fillStyle="rgba(0,0,0,.38)";x.beginPath();x.ellipse(cx,dasar-8,cw*.4,20,0,0,7);x.fill();x.drawImage(c,cx-cw/2,dasar-ch,cw,ch)});
  // papan nama, di atas batas aman bawah
  x.fillStyle="#FFF4DC";tulis("TOKO TEH TJAP DUA KOI",'700 #px "Oswald"',58,meja+246);
  x.fillStyle="#EBCF8E";tulis("@tokoteh.tjapduakoi",'700 #px "Atkinson Hyperlegible Next"',44,meja+308);
  tulis("Mahakam Lampion Garden, Samarinda",'400 #px "Atkinson Hyperlegible Next"',36,meja+360)}
async function bagikan(kanvas){const blob=await new Promise(ok=>kanvas.toBlob(ok,"image/png")),f=new File([blob],"koi-story.png",{type:"image/png"});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=="AbortError")throw e}return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}
window.NotaStory={gambar,bagikan};
})();
