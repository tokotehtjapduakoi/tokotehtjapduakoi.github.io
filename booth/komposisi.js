/* iPadBooth · perangkai hasil akhir di kanvas (layout + filter + bingkai tema + merek).
   Satu fungsi untuk pratinjau (skala kecil) dan ekspor cetak 300 dpi (skala 1) supaya hasilnya sama persis. */
(function(g){
"use strict";
const I=g.BoothInti;

function kanvas(w,h){const c=document.createElement("canvas");c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}

function rgba(hex,a){const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}

/* ---------- Pola (geometris, tipis, di area tepi/footer) ---------- */
function polaFret(x,c,y0,lebar,s){ // meander/key-fret satu baris
  x.save();x.strokeStyle=rgba(c.accent,0.75);x.lineWidth=Math.max(1.5,s*0.09);x.lineJoin="miter";x.beginPath();
  for(let px=0;px+s<=lebar;px+=s){const X=px,Y=y0;
    x.moveTo(X,Y+s);x.lineTo(X,Y);x.lineTo(X+s*0.8,Y);x.lineTo(X+s*0.8,Y+s*0.6);x.lineTo(X+s*0.3,Y+s*0.6);
    x.lineTo(X+s*0.3,Y+s*0.3);x.lineTo(X+s*0.55,Y+s*0.3);x.moveTo(X,Y+s);x.lineTo(X+s,Y+s)}
  x.stroke();x.restore();
}
function polaSeigaiha(x,c,area,r){
  x.save();x.beginPath();x.rect(area.x,area.y,area.w,area.h);x.clip();
  x.strokeStyle=rgba(c.accent,0.22);x.lineWidth=Math.max(1,r*0.06);
  for(let row=0,y=area.y+r;y<area.y+area.h+r;row++,y+=r*0.5)
    for(let xx=area.x+(row%2?r:0)-r;xx<area.x+area.w+r;xx+=r*2)
      for(const k of [1,0.72,0.44]){x.beginPath();x.arc(xx,y,r*k,Math.PI,2*Math.PI);x.stroke()}
  x.restore();
}
function polaGelombang(x,c,area,s){
  x.save();x.beginPath();x.rect(area.x,area.y,area.w,area.h);x.clip();
  x.strokeStyle=rgba(c.accent,0.3);x.lineWidth=Math.max(1,s*0.08);
  for(let y=area.y+s;y<area.y+area.h;y+=s*1.2){x.beginPath();
    for(let xx=area.x;xx<=area.x+area.w;xx+=4)x.lineTo(xx,y+Math.sin(xx/s*Math.PI)*s*0.25);x.stroke()}
  x.restore();
}
function polaTitik(x,c,L,s){
  x.save();x.fillStyle=rgba(c.accent,0.55);const m=L.margin;
  for(let xx=m/2;xx<L.w;xx+=s){x.beginPath();x.arc(xx,m/2,s*0.12,0,7);x.fill()}
  for(let yy=m/2+s;yy<L.footer.y;yy+=s){for(const xx of [m/2,L.w-m/2]){x.beginPath();x.arc(xx,yy,s*0.12,0,7);x.fill()}}
  x.restore();
}

/* ---------- Footer merek ---------- */
function footer(x,c,L,o){
  const F=L.footer,strip=L.w===600,font=I.FONT[c.font]||I.FONT.serif;
  if(c.pattern==="seigaiha")polaSeigaiha(x,c,F,strip?34:46);
  if(c.pattern==="wave")polaGelombang(x,c,F,strip?26:34);
  if(c.pattern==="fret")polaFret(x,c,F.y+6,L.w,strip?22:28);
  x.save();x.textBaseline="alphabetic";x.fillStyle=c.ink;
  const logo=c.showLogo&&o.logo;
  const tanggal=o.tanggal?I.tglWita(o.waktu||new Date(),o.lang):"";
  const pesan=(o.teks||"").trim();
  if(strip){ // tengah, bertumpuk
    let y=F.y+(c.pattern==="fret"?48:30);
    if(logo){const s=96;x.drawImage(o.logo,(L.w-s)/2,y,s,s);y+=s+14}
    x.textAlign="center";
    x.font=`600 40px ${font}`;y+=36;x.fillText(c.title||"",L.w/2,y,L.w-60);
    if(c.subtitle){x.font=`400 20px ${font}`;x.fillStyle=rgba(c.ink,0.8);y+=28;x.fillText(c.subtitle,L.w/2,y,L.w-60)}
    x.fillStyle=c.ink;
    if(pesan){x.font=`italic 400 22px ${font}`;y+=30;x.fillText(pesan,L.w/2,Math.min(y,F.y+F.h-34),L.w-60)}
    if(tanggal){x.font=`500 16px ${I.FONT.mono}`;x.fillStyle=rgba(c.ink,0.75);x.fillText(tanggal.toUpperCase(),L.w/2,F.y+F.h-18)}
  }else{ // logo kiri, teks kanan
    const top=F.y+(c.pattern==="fret"?54:34),s=logo?190:0,kiri=L.margin+(logo?s+36:0);
    if(logo)x.drawImage(o.logo,L.margin,top,s,s);
    x.textAlign="left";
    x.font=`600 64px ${font}`;x.fillText(c.title||"",kiri,top+70,L.w-kiri-L.margin);
    let y=top+70;
    if(c.subtitle){x.font=`400 30px ${font}`;x.fillStyle=rgba(c.ink,0.8);y+=46;x.fillText(c.subtitle,kiri,y,L.w-kiri-L.margin)}
    x.fillStyle=c.ink;
    if(pesan){x.font=`italic 400 34px ${font}`;y+=50;x.fillText(pesan,kiri,y,L.w-kiri-L.margin)}
    if(tanggal){x.font=`500 22px ${I.FONT.mono}`;x.fillStyle=rgba(c.ink,0.75);x.textAlign="right";
      x.fillText(tanggal.toUpperCase(),L.w-L.margin,F.y+F.h-28)}
  }
  x.restore();
}

/* o: {layout, shots:[CanvasImageSource], config, overlay?:Image, logo?:Image, atur:{filter,brightness,contrast,saturation},
       mirror, teks, tanggal, lang, waktu, skala} -> HTMLCanvasElement */
function rangkai(o){
  const L=I.tataLetak(o.layout),c=I.temaCfg(o.config),sk=o.skala||1;
  const cv=kanvas(L.w*sk,L.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  x.fillStyle=c.paper;x.fillRect(0,0,L.w,L.h);
  if(c.pattern==="dots")polaTitik(x,c,L,L.w===600?24:32);
  if(c.pattern==="fret"){polaFret(x,c,L.margin*0.25,L.w,L.margin*0.5)}
  L.slots.forEach((s,i)=>{
    const src=o.shots[i];
    const sw=Math.round(s.w*sk),sh=Math.round(s.h*sk);
    const tmp=kanvas(sw,sh),tx=tmp.getContext("2d");
    if(src){const W=src.videoWidth||src.width,H=src.videoHeight||src.height,p=I.potongCover(W,H,sw,sh);
      if(Array.isArray(o.mirror)?o.mirror[i]:o.mirror){tx.translate(sw,0);tx.scale(-1,1)} // per foto: depan dicermin, belakang tidak
      tx.drawImage(src,p.sx,p.sy,p.sw,p.sh,0,0,sw,sh);
      tx.setTransform(1,0,0,1,0,0);
      const atur=Object.assign({filter:c.filter},o.atur||{});
      const d=tx.getImageData(0,0,sw,sh);I.filterPiksel(d.data,atur);tx.putImageData(d,0,0);
    }else{tx.fillStyle=rgba(c.ink,0.08);tx.fillRect(0,0,sw,sh)}
    x.drawImage(tmp,s.x,s.y,s.w,s.h);
    x.strokeStyle=rgba(c.accent,0.9);x.lineWidth=L.w===600?2:3;x.strokeRect(s.x+0.5,s.y+0.5,s.w-1,s.h-1);
  });
  footer(x,c,L,o);
  if(o.overlay)x.drawImage(o.overlay,0,0,L.w,L.h);
  return cv;
}

const keJpeg=(cv,q)=>new Promise((ok,gagal)=>cv.toBlob(b=>b?ok(b):gagal(new Error("Gagal membuat JPEG")),"image/jpeg",q||0.9));
function muatGambar(src){return new Promise((ok,gagal)=>{const im=new Image();im.crossOrigin="anonymous";
  im.onload=()=>ok(im);im.onerror=()=>gagal(new Error("Gambar gagal dimuat: "+src));im.src=src})}

g.BoothKomposisi={rangkai,keJpeg,muatGambar,kanvas};
})(window);
