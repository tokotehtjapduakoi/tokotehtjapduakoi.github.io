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

/* Foto ke slot: cover-crop, cermin per foto, filter piksel. */
function gambarSlot(x,o,c,s,i,sk){
  const src=o.shots[i],sw=Math.round(s.w*sk),sh=Math.round(s.h*sk);
  const tmp=kanvas(sw,sh),tx=tmp.getContext("2d");
  if(src){const W=src.videoWidth||src.width,H=src.videoHeight||src.height,p=I.potongCover(W,H,sw,sh);
    if(Array.isArray(o.mirror)?o.mirror[i]:o.mirror){tx.translate(sw,0);tx.scale(-1,1)}
    tx.drawImage(src,p.sx,p.sy,p.sw,p.sh,0,0,sw,sh);tx.setTransform(1,0,0,1,0,0);
    const d=tx.getImageData(0,0,sw,sh);I.filterPiksel(d.data,Object.assign({filter:c.filter},o.atur||{}));tx.putImageData(d,0,0);
  }else{tx.fillStyle="rgba(0,0,0,.08)";tx.fillRect(0,0,sw,sh)}
  x.drawImage(tmp,s.x,s.y,s.w,s.h);
}
function garisPutus(x,y,w,warna){x.save();x.strokeStyle=warna;x.lineWidth=2;x.setLineDash([8,6]);x.beginPath();x.moveTo(36,y);x.lineTo(w-36,y);x.stroke();x.restore()}

/* Receipt Studio: struk thermal kenangan. Selalu bertanda BUKAN BUKTI PEMBAYARAN.
   Dirancang untuk kertas 58 mm (600 px -> 384 titik): teks mono besar, garis tebal, tidak ada bidang kosong panjang. */
function struk(o){
  const L=I.tataLetak("receipt"),sk=o.skala||1,lang=o.lang==="en"?"en":"id",en=lang==="en",T=I.STRUK[(o.struk&&o.struk.jenis)]||I.STRUK.klasik;
  const cv=kanvas(L.w*sk,L.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  const kertas="#FBFAF6",tinta="#000000",mono=I.FONT.mono,W=L.w,KI=44,KA=W-44; // tinta hitam murni: tajam di kertas thermal
  x.fillStyle="#FFFFFF";x.fillRect(0,0,W,L.h); // di luar gerigi: putih, bukan hitam di JPEG
  x.fillStyle=kertas;x.beginPath();x.moveTo(0,10); // tepi bergerigi atas & bawah
  for(let i=0;i<=W;i+=20)x.lineTo(i,i%40?0:10);
  for(let i=W;i>=0;i-=20)x.lineTo(i,L.h-(i%40?0:10));x.closePath();x.fill();
  x.fillStyle=tinta;x.strokeStyle=tinta;
  const teks=(t,X,Y,f,al="center",maks)=>{x.font=f;x.textAlign=al;x.fillText(t,X,Y,maks||W-2*KI)};
  const baris=(kiri,kanan,Y,f)=>{teks(kiri,KI,Y,f,"left",KA-KI-140);teks(kanan,KA,Y,f,"right",140)};
  const garisTebal=Y=>{x.fillRect(KI,Y,KA-KI,4)};
  const ombak=Y=>{x.save();x.lineWidth=3;x.beginPath();for(let X=KI;X<=KA;X+=2)x.lineTo(X,Y+Math.sin((X-KI)/9)*5);x.stroke();x.restore()}; // riak kolam
  const w=o.waktu||new Date(),jam=w.toLocaleTimeString("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit"}).replace(".",":");
  // Unik per sesi: benih = id sesi (pratinjau tanpa sesi = "contoh"). Benih sama -> isi sama, jadi pratinjau = hasil cetak.
  const benih=(o.struk&&o.struk.benih)||"contoh",rnd=I.acak(benih),pilih=a=>a[Math.floor(rnd()*a.length)],A=I.STRUK_ACAK;
  const no="KN-"+Array.from({length:6},()=>"ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(rnd()*31)]).join("");
  // kepala
  if(o.logo){x.drawImage(o.logo,(W-84)/2,22,84,84)}
  teks("TOKO TEH · TJAP DUA KOI",W/2,134,`800 30px ${mono}`);
  teks(en?"Caravan · Mahakam Lampion Garden":"Karavan · Mahakam Lampion Garden",W/2,162,`700 20px ${mono}`);
  x.fillRect(KI+60,172,KA-KI-120,32);x.fillStyle=kertas;teks("★ "+T[lang].toUpperCase()+" ★",W/2,196,`800 21px ${mono}`);x.fillStyle=tinta;
  baris("No. "+no,I.tglWita(w,lang).toUpperCase()+" "+jam,229,`700 19px ${mono}`);
  garisTebal(238);
  // foto + sudut bidik
  gambarSlot(x,o,{filter:"mono"},L.slots[0],0,sk);
  const s=L.slots[0],k=22;x.save();x.lineWidth=5;
  for(const [cx,cy,dx,dy] of [[s.x-8,s.y-8,1,1],[s.x+s.w+8,s.y-8,-1,1],[s.x-8,s.y+s.h+8,1,-1],[s.x+s.w+8,s.y+s.h+8,-1,-1]]){
    x.beginPath();x.moveTo(cx+dx*k,cy);x.lineTo(cx,cy);x.lineTo(cx,cy+dy*k);x.stroke()}x.restore();
  teks(en?"PHOTO 01 · ISO 400 · F/2.0 · SMILE MODE":"FOTO 01 · ISO 400 · F/2.0 · MODE SENYUM",W/2,s.y+s.h+42,`700 18px ${mono}`);
  ombak(s.y+s.h+58);
  // pesanan kenangan
  let y=s.y+s.h+100;teks(en?"QTY  ITEM":"QTY  PESANAN",KI,y,`800 21px ${mono}`,"left");teks(en?"PRICE":"HARGA",KA,y,`800 21px ${mono}`,"right");y+=12;
  garisPutus(x,y,W,tinta);y+=32;
  const sisa=A.item[lang].slice(),item=[...T.item[lang]];
  while(item.length<5)item.push(sisa.splice(Math.floor(rnd()*sisa.length),1)[0]);
  for(const it of item){baris("1x  "+it,"∞",y,`600 24px ${mono}`);y+=36}
  garisPutus(x,y-8,W,tinta);y+=26;
  baris("SUBTOTAL","∞",y,`600 21px ${mono}`);y+=30;
  baris(en?"FRIENDSHIP DISC.":"DISKON PERSAHABATAN","100%",y,`600 21px ${mono}`);y+=10;
  garisTebal(y);y+=38;
  baris(en?"TOTAL MEMORY":"TOTAL KENANGAN","∞",y,`800 28px ${mono}`);y+=36;
  baris(en?"PAID WITH":"DIBAYAR DENGAN",en?"SMILES":"SENYUM",y,`700 21px ${mono}`);y+=30;
  baris(en?"CHANGE":"KEMBALIAN",en?"MEMORIES":"KENANGAN",y,`700 21px ${mono}`);y+=24;
  ombak(y);y+=42;
  const pesan=(o.teks||"").trim();
  if(pesan){x.save();x.lineWidth=3;x.strokeRect(KI,y-28,KA-KI,64);x.restore();teks("“"+pesan+"”",W/2,y+12,`italic 600 22px ${mono}`,"center",KA-KI-24);y+=64}
  // Ramalan koi: kotak bertepi ganda, isi dibungkus per kata, plus angka hoki & koi pelindung
  y+=pesan?18:0;const ram=pilih(A.ramal[lang]),kata=ram.split(" "),bar=[];let cur="";x.font=`700 21px ${mono}`;
  for(const k of kata){const c=cur?cur+" "+k:k;if(x.measureText(c).width>KA-KI-40&&cur){bar.push(cur);cur=k}else cur=c}if(cur)bar.push(cur);
  const tinggi=64+bar.length*28+40;x.save();x.lineWidth=4;x.strokeRect(KI,y-30,KA-KI,tinggi);x.lineWidth=2;x.strokeRect(KI+7,y-23,KA-KI-14,tinggi-14);x.restore();
  teks(en?"~ TODAY'S KOI FORTUNE ~":"~ RAMALAN KOI HARI INI ~",W/2,y+4,`800 21px ${mono}`);y+=38;
  for(const b of bar){teks(b,W/2,y,`700 21px ${mono}`);y+=28}
  teks((en?"Lucky no. ":"Angka hoki ")+(1+Math.floor(rnd()*99))+(en?" · Guardian koi: ":" · Koi pelindung: ")+pilih(A.koi),W/2,y+6,`600 18px ${mono}`);y+=36
  // kaki: QR asli ke Kolam Koi (kamera HP membaca QR, bukan barcode) + ajakan
  const kaki=L.h-290;
  teks("*** "+I.t(lang,"bukanBayar")+" ***",W/2,kaki,`800 20px ${mono}`);
  teks(en?"Thank you for the memory":"Terima kasih untuk kenangannya",W/2,kaki+30,`700 20px ${mono}`);
  const kolam=o.kolamUrl||"https://tokotehtjapduakoi.github.io/kolam/",Q=196,qx=KI-8,qy=kaki+50;
  // QR koreksi L = modul besar (≥5 titik di 58 mm): terbaca kamera HP walau di kertas thermal
  if(g.qrcode){const q=g.qrcode(0,"L");q.addData(kolam);q.make();const n=q.getModuleCount(),m=Math.floor(Q/n),o2=(Q-m*n)/2;
    x.fillStyle="#fff";x.fillRect(qx,qy,Q,Q);x.fillStyle=tinta;
    for(let r2=0;r2<n;r2++)for(let c=0;c<n;c++)if(q.isDark(r2,c))x.fillRect(qx+o2+c*m,qy+o2+r2*m,m,m)}
  else{x.save();x.lineWidth=3;x.strokeRect(qx,qy,Q,Q);x.restore()}
  const tx=qx+Q+14;
  teks(en?"SCAN: JOIN":"SCAN: GABUNG",tx,qy+34,`800 24px ${mono}`,"left",KA-tx);
  teks(en?"KOI POND":"KOLAM KOI",tx,qy+64,`800 24px ${mono}`,"left",KA-tx);
  teks(en?"collect koi cards,":"kumpulkan kartu koi,",tx,qy+96,`600 18px ${mono}`,"left",KA-tx);
  teks(en?"swap for free tea":"tukar teh gratis",tx,qy+120,`600 18px ${mono}`,"left",KA-tx);
  teks("IG @tokoteh.tjapduakoi",tx,qy+146,`700 17px ${mono}`,"left",KA-tx);
  teks(no,W/2,qy+Q+28,`700 18px ${mono}`);
  return cv;
}

/* Kartu Koi (TCG original Koi Universe): bingkai warna rarity, foto, nama, elemen, kekuatan, serial dari server. */
function kartu(o){
  const L=I.tataLetak("card"),sk=o.skala||1,lang=o.lang==="en"?"en":"id",k=o.kartu||{},c=I.temaCfg(o.config);
  const el=I.ELEMEN[k.elemen]||I.ELEMEN.air,warnaR=I.RARITY_WARNA[k.rarity]||"#8f9993",judul=I.FONT.serif,mono=I.FONT.mono;
  const cv=kanvas(L.w*sk,L.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  const bulat=(X,Y,W,H,r)=>{x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+W,Y,X+W,Y+H,r);x.arcTo(X+W,Y+H,X,Y+H,r);x.arcTo(X,Y+H,X,Y,r);x.arcTo(X,Y,X+W,Y,r);x.closePath()};
  // bingkai luar warna rarity (Legendary/Secret: gradasi)
  let bingkai=warnaR;
  if(k.rarity==="Legendary"||k.rarity==="Secret Rare"){const g=x.createLinearGradient(0,0,L.w,L.h);
    (k.rarity==="Legendary"?["#8a6d2c","#f3d98a","#C9A24B","#fff1c4","#8a6d2c"]:["#b9c7d6","#f6d6e8","#d4f0e4","#efe6b8","#c9c2e8"])
      .forEach((w,i,a)=>g.addColorStop(i/(a.length-1),w));bingkai=g}
  x.fillStyle=bingkai;x.fillRect(0,0,L.w,L.h); // bingkai penuh sampai sudut (JPEG tanpa transparansi: tidak ada sudut putih)
  bulat(22,22,L.w-44,L.h-44,24);x.fillStyle=c.paper;x.fill();
  // kepala: nama + elemen
  x.fillStyle=c.ink;x.textAlign="left";x.font=`600 40px ${judul}`;x.fillText((k.nama||"Koi").slice(0,20),58,90,470);
  bulat(L.w-212,52,154,48,24);x.fillStyle=el.warna;x.fill();
  x.fillStyle="#fff";x.textAlign="center";x.font=`600 20px ${I.FONT.sans}`;x.fillText(el[lang].toUpperCase(),L.w-135,83);
  gambarSlot(x,o,c,L.slots[0],0,sk);
  const s=L.slots[0];x.strokeStyle=warnaR;x.lineWidth=5;x.strokeRect(s.x,s.y,s.w,s.h);
  // rarity + kekuatan
  x.textAlign="left";x.fillStyle=c.ink;x.font=`600 24px ${mono}`;x.fillText((k.rarity||"").toUpperCase(),58,676);
  x.textAlign="right";x.fillText("ATK "+(k.power??"—")+"  DEF "+(k.defense??"—"),L.w-58,676);
  x.textAlign="left";x.font=`400 24px ${I.FONT.sans}`;
  const teks=el.kekuatan[lang];let baris="",yy=726;
  for(const kata of teks.split(" ")){const uji=baris?baris+" "+kata:kata;
    if(x.measureText(uji).width>L.w-116){x.fillText(baris,58,yy);yy+=34;baris=kata}else baris=uji}
  if(baris)x.fillText(baris,58,yy);
  const pesan=(o.teks||"").trim();
  if(pesan){x.font=`italic 400 22px ${judul}`;x.fillStyle=c.ink;x.globalAlpha=0.8;x.fillText("“"+pesan+"”",58,yy+48,L.w-116);x.globalAlpha=1}
  // kaki: logo + koleksi + serial
  if(o.logo)x.drawImage(o.logo,58,L.h-120,64,64);
  x.fillStyle=c.ink;x.font=`600 18px ${mono}`;x.fillText(I.t(lang,"kenangan"),138,L.h-90,L.w-196); // opsi A: suvenir, bukan aset bernilai
  x.font=`500 18px ${mono}`;x.fillText(k.serial||"",138,L.h-62);
  x.textAlign="right";x.fillText(I.tglWita(o.waktu||new Date(),lang).toUpperCase(),L.w-58,L.h-62);
  return cv;
}

// Bungkus teks ke maksimal n baris dalam lebar w; kembalikan daftar baris.
function bungkus(x,teks,w,n){const out=[];let b="";
  for(const kata of String(teks).split(/\s+/).filter(Boolean)){const u=b?b+" "+kata:kata;
    if(x.measureText(u).width>w&&b){out.push(b);b=kata}else b=u}
  if(b)out.push(b);return out.slice(0,n)}

/* Koi Scene Memory: poster film original (tanpa logo studio/film asli). */
function poster(o){
  const L=I.tataLetak("poster"),sk=o.skala||1,lang=o.lang==="en"?"en":"id",c=I.temaCfg(o.config),a=o.adegan||{};
  const cv=kanvas(L.w*sk,L.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  x.fillStyle="#0b0f0d";x.fillRect(0,0,L.w,L.h);
  gambarSlot(x,o,c,L.slots[0],0,sk);
  const g=x.createLinearGradient(0,900,0,L.h);g.addColorStop(0,"rgba(5,8,6,0)");g.addColorStop(0.45,"rgba(5,8,6,.82)");g.addColorStop(1,"rgba(5,8,6,.96)");
  x.fillStyle=g;x.fillRect(0,900,L.w,900);
  const atas=x.createLinearGradient(0,0,0,220);atas.addColorStop(0,"rgba(5,8,6,.7)");atas.addColorStop(1,"rgba(5,8,6,0)");x.fillStyle=atas;x.fillRect(0,0,L.w,220);
  x.textAlign="center";x.fillStyle="#F6EFDF";
  x.font=`500 26px ${I.FONT.mono}`;x.fillText(lang==="en"?"TJAP DUA KOI PICTURES PRESENTS":"TJAP DUA KOI PICTURES MEMPERSEMBAHKAN",L.w/2,90,L.w-120);
  const pemeran=(a.pemeran||"").trim();
  if(pemeran){x.font=`500 34px ${I.FONT.sans}`;x.fillText(pemeran.toUpperCase(),L.w/2,1240,L.w-120)}
  x.font=`600 120px ${I.FONT.serif}`;const baris=bungkus(x,(a.judul||"Kenangan Kita").trim(),L.w-140,2);
  let y=1400;for(const b of baris){x.fillText(b,L.w/2,y,L.w-120);y+=128}
  const pesan=(o.teks||"").trim();
  if(pesan){x.font=`italic 400 36px ${I.FONT.serif}`;x.fillStyle=c.accent;x.fillText(pesan,L.w/2,y+10,L.w-160);x.fillStyle="#F6EFDF";y+=60}
  x.font=`500 22px ${I.FONT.mono}`;x.globalAlpha=0.75;
  x.fillText((lang==="en"?"A MEMORY CRAFTED AT ":"SEBUAH KENANGAN DARI ")+"TOKO TEH TJAP DUA KOI · SAMARINDA",L.w/2,L.h-110,L.w-120);
  x.globalAlpha=1;x.font=`600 30px ${I.FONT.mono}`;x.fillStyle=c.accent;
  x.fillText((lang==="en"?"NOW SHOWING · ":"TAYANG · ")+I.tglWita(o.waktu||new Date(),lang).toUpperCase(),L.w/2,L.h-60);
  if(o.logo)x.drawImage(o.logo,L.w-150,L.h-190,100,100);
  return cv;
}

/* Koi Music Memory: tiket konser original. Info lagu hanya teks (tanpa memutar lagu berhak cipta). */
function tiket(o){
  const L=I.tataLetak("tiket"),sk=o.skala||1,lang=o.lang==="en"?"en":"id",c=I.temaCfg(o.config),m=o.musik||{};
  const cv=kanvas(L.w*sk,L.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  x.fillStyle=c.paper;x.fillRect(0,0,L.w,L.h);
  x.strokeStyle=c.accent;x.lineWidth=6;x.strokeRect(14,14,L.w-28,L.h-28);
  gambarSlot(x,o,c,L.slots[0],0,sk);
  const potong=1440;x.save();x.strokeStyle=c.ink;x.globalAlpha=0.5;x.lineWidth=3;x.setLineDash([10,10]);
  x.beginPath();x.moveTo(potong,30);x.lineTo(potong,L.h-30);x.stroke();x.restore();
  for(const yy of [0,L.h]){x.fillStyle="#FFFFFF";x.beginPath();x.arc(potong,yy,34,0,7);x.fill()} // takik sobek
  const w=o.waktu||new Date(),kiri=650,lebar=potong-kiri-50;
  x.fillStyle=c.ink;x.textAlign="left";
  x.font=`500 24px ${I.FONT.mono}`;x.fillText(lang==="en"?"KOI MUSIC MEMORY · LIVE":"KOI MUSIC MEMORY · LIVE",kiri,110);
  x.font=`600 96px ${I.FONT.serif}`;const art=bungkus(x,(m.artis||"Tjap Dua Koi").trim(),lebar,2);
  let y=220;for(const b of art){x.fillText(b,kiri,y,lebar);y+=100}
  x.font=`italic 400 44px ${I.FONT.serif}`;x.fillStyle=c.accent;x.fillText("“"+((m.lagu||"Teh Tarik Sore").trim())+"”",kiri,y+10,lebar);
  x.fillStyle=c.ink;x.font=`500 26px ${I.FONT.mono}`;
  x.fillText("TOKO TEH TJAP DUA KOI · SAMARINDA",kiri,L.h-140,lebar);
  x.fillText(I.tglWita(w,lang).toUpperCase()+" · "+w.toLocaleTimeString("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit"}),kiri,L.h-100,lebar);
  const pesan=(o.teks||"").trim();if(pesan){x.font=`italic 400 28px ${I.FONT.serif}`;x.fillText(pesan,kiri,L.h-190,lebar)}
  // potongan tiket: kursi dari waktu (hiasan, bukan tiket sah)
  const kursi=`${"ABCDEFGH"[w.getMinutes()%8]}${(w.getSeconds()%20)+1}`;
  x.textAlign="center";x.font=`600 34px ${I.FONT.mono}`;x.fillText(lang==="en"?"ADMIT ONE":"MASUK 1",(potong+L.w)/2,150);
  x.font=`600 80px ${I.FONT.serif}`;x.fillText(kursi,(potong+L.w)/2,300);
  x.font=`500 22px ${I.FONT.mono}`;x.fillText(lang==="en"?"SEAT":"KURSI",(potong+L.w)/2,340);
  if(o.logo)x.drawImage(o.logo,(potong+L.w)/2-60,L.h-200,120,120);
  x.font=`500 16px ${I.FONT.mono}`;x.globalAlpha=0.7;x.fillText(lang==="en"?"SOUVENIR · NOT A VALID TICKET":"SUVENIR · BUKAN TIKET SAH",(potong+L.w)/2,L.h-50,L.w-potong-40);x.globalAlpha=1;
  return cv;
}

/* o: {layout, shots:[CanvasImageSource], config, overlay?:Image, logo?:Image, atur:{filter,brightness,contrast,saturation},
       mirror, teks, tanggal, lang, waktu, skala, struk:{jenis}, kartu:{nama,elemen,rarity,serial,power,defense}} -> HTMLCanvasElement */
function rangkai(o){
  if(o.layout==="receipt"){const c=struk(o);return o.hidup?hidup(c,o):c}
  if(o.layout==="poster")return poster(o);
  if(o.layout==="tiket")return tiket(o);
  if(o.layout==="card"){const cv=kartu(o);if(o.overlay){const x=cv.getContext("2d");x.setTransform(o.skala||1,0,0,o.skala||1,0,0);x.drawImage(o.overlay,0,0,744,1039)}return cv}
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
/* Struk Hidup (hanya video simpanan, bukan cetak/foto diam): koi brand (assets/koi-*.png) berenang menyeberang
   dan lentera menyala naik masuk ke bingkai foto. o.hidup = {t: detik, koi: [gambar, gambar]}. */
function hidup(cv,o){const L=I.tataLetak("receipt"),sk=o.skala||1,x=cv.getContext("2d"),s=L.slots[0],W=L.w,t=o.hidup.t||0,koi=o.hidup.koi||[];
  x.save();x.setTransform(sk,0,0,sk,0,0);x.beginPath();x.rect(s.x,s.y,s.w,s.h);x.clip(); // animasi di dalam bingkai foto saja: teks struk tetap terbaca
  const kolom=[44,112,s.w-112,s.w-44]; // lentera di pinggir kiri-kanan: wajah di tengah tidak tertutup
  for(let i=0;i<4;i++){const per=3.2,f=((t+i*per/4)%per)/per,a=f<0.12?f/0.12:f>0.85?(1-f)/0.15:1;
    const cx=s.x+kolom[i]+Math.sin(t*1.3+i*2)*12,cy=s.y+s.h+50-f*(s.h+140);
    lentera(x,cx,cy,i%2?30:24,Math.sin(t*2+i)*0.14,Math.max(0,Math.min(1,a)))}
  koi.forEach((im,i)=>{if(!im||!im.width)return;const per=3.6,f=((t+i*1.8)%per)/per,arah=i%2?-1:1,lebar=280,tinggi=lebar*im.height/im.width;
    const cx=arah>0?s.x-lebar/2+f*(s.w+lebar):s.x+s.w+lebar/2-f*(s.w+lebar),cy=(i?s.y+110:s.y+s.h-110)+Math.sin(t*2.4+i)*22;
    x.save();x.translate(cx,cy);x.rotate(Math.sin(t*2.4+i)*0.09);x.scale(arah,1);x.shadowColor="rgba(0,0,0,.35)";x.shadowBlur=12;
    x.drawImage(im,-lebar/2,-tinggi/2,lebar,tinggi);x.restore()});
  x.restore();return cv}
function lentera(x,cx,cy,r,ayun,a){if(a<=0)return;x.save();x.globalAlpha=a;x.translate(cx,cy);x.rotate(ayun);
  x.shadowColor="rgba(255,190,80,.95)";x.shadowBlur=28;
  const gr=x.createRadialGradient(0,-r*0.2,r*0.15,0,0,r*1.2);gr.addColorStop(0,"#ffd98a");gr.addColorStop(0.45,"#e0402f");gr.addColorStop(1,"#7a1f2b");
  x.fillStyle=gr;x.beginPath();x.ellipse(0,0,r,r*1.15,0,0,Math.PI*2);x.fill();x.shadowBlur=0;
  x.strokeStyle="rgba(110,20,25,.55)";x.lineWidth=1.5;for(const k of [0.35,0.7]){x.beginPath();x.ellipse(0,0,r*k,r*1.12,0,0,Math.PI*2);x.stroke()}
  x.fillStyle="#C9A24B";x.fillRect(-r*0.55,-r*1.28,r*1.1,r*0.24);x.fillRect(-r*0.55,r*1.04,r*1.1,r*0.24);
  x.strokeStyle="#C9A24B";x.lineWidth=2;x.beginPath();x.moveTo(0,-r*1.28);x.lineTo(0,-r*1.9);x.moveTo(0,r*1.28);x.lineTo(0,r*1.95);x.stroke();
  x.restore()}

function muatGambar(src){return new Promise((ok,gagal)=>{const im=new Image();im.crossOrigin="anonymous";
  im.onload=()=>ok(im);im.onerror=()=>gagal(new Error("Gambar gagal dimuat: "+src));im.src=src})}

g.BoothKomposisi={rangkai,keJpeg,muatGambar,kanvas};
})(window);
