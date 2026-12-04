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
    const d=tx.getImageData(0,0,sw,sh);// c.paksa: mono cetak / gaya tema struk menang atas pilihan pelanggan
    I.filterPiksel(d.data,Object.assign({filter:c.filter},o.atur||{},c.paksa?{filter:c.filter}:{}));tx.putImageData(d,0,0);
  }else{tx.fillStyle="rgba(0,0,0,.08)";tx.fillRect(0,0,sw,sh)}
  x.drawImage(tmp,s.x,s.y,s.w,s.h);
}
function garisPutus(x,y,w,warna){x.save();x.strokeStyle=warna;x.lineWidth=2;x.setLineDash([8,6]);x.beginPath();x.moveTo(36,y);x.lineTo(w-36,y);x.stroke();x.restore()}

/* Receipt Studio: struk kenangan. Selalu bertanda BUKAN BUKTI PEMBAYARAN.
   o.cetak = versi printer thermal (hitam murni, foto hitam-putih). Tanpa o.cetak = versi HP/video: berwarna (hijau-marun-emas, foto berwarna).
   Jenis (I.STRUK): daftar kenangan (klasik/sahabat/ultah/kencan), makanan, ramalan, lagu (playlist/hindia/perunggu).
   Isi diacak per sesi (benih = id sesi), jadi pratinjau = hasil simpan = hasil cetak. Dirancang untuk 58 mm (600 px -> 384 titik). */
function struk(o){
  const L=I.tataLetak("receipt"),sk=o.skala||1,lang=o.lang==="en"?"en":"id",en=lang==="en",kode=(o.struk&&o.struk.jenis)||"klasik",T=I.STRUK[kode]||I.STRUK.klasik;
  const cv=kanvas(L.w*sk,L.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  const cetak=!!o.cetak,mono=I.FONT.mono,W=L.w,KI=44,KA=W-44;
  const GY=I.GAYA_STRUK[(o.struk&&o.struk.gaya)||T.gaya]||null; // gaya bertema (mis. Hindia): palet, filter foto, ornamen, hiasan video
  const P=cetak?{kertas:"#FFFFFF",tinta:"#000000",hijau:"#000000",marun:"#000000",emas:"#000000",terang:"#FFFFFF"}
               :GY?Object.assign({terang:GY.kertas},GY):{kertas:"#FBF4E4",tinta:"#14261C",hijau:"#0E4D32",marun:"#7A1F2B",emas:"#B8902F",terang:"#FBF4E4"};
  x.fillStyle="#FFFFFF";x.fillRect(0,0,W,L.h);
  x.fillStyle=P.kertas;x.beginPath();x.moveTo(0,10); // tepi bergerigi atas & bawah
  for(let i=0;i<=W;i+=20)x.lineTo(i,i%40?0:10);
  for(let i=W;i>=0;i-=20)x.lineTo(i,L.h-(i%40?0:10));x.closePath();x.fill();
  if(!cetak&&GY&&GY.ornamen==="film"){const rr=I.acak("butir");x.save();x.fillStyle="#5A3A1E"; // butiran film tipis di kertas sepia
    for(let i=0;i<1400;i++){x.globalAlpha=0.04+rr()*0.08;x.fillRect(rr()*W,rr()*L.h,1+rr()*2,1+rr()*2)}x.restore()}
  const warna=c=>{x.fillStyle=c;x.strokeStyle=c};warna(P.tinta);
  const teks=(t,X,Y,f,al="center",maks)=>{x.font=f;x.textAlign=al;x.fillText(t,X,Y,maks||W-2*KI)};
  const baris=(kiri,kanan,Y,f,wk)=>{teks(kiri,KI,Y,f,"left",KA-KI-150);if(wk)warna(wk);teks(kanan,KA,Y,f,"right",150);warna(P.tinta)};
  const garisTebal=(Y,c)=>{warna(c||P.tinta);x.fillRect(KI,Y,KA-KI,4);warna(P.tinta)};
  const putus=(Y,c)=>{warna(c||P.tinta);garisPutus(x,Y,W,c||P.tinta);warna(P.tinta)};
  const orn=GY&&GY.ornamen;
  const ombak=(Y,c)=>{x.save();x.strokeStyle=c||P.tinta;x.fillStyle=c||P.tinta;x.lineWidth=3;x.beginPath();
    if(orn==="film"){x.fillRect(KI,Y-9,KA-KI,18);x.fillStyle=cetak?"#fff":P.kertas;for(let X=KI+8;X<KA-10;X+=24)x.fillRect(X,Y-5,12,10)} // pita film berlubang
    else if(orn==="detak"){x.moveTo(KI,Y);for(let X=KI;X<=KA;X+=2){const f=((X-KI)%130);x.lineTo(X,Y+(f>52&&f<58?-16:f>58&&f<64?14:f>64&&f<68?-6:0))}x.stroke()} // garis detak jantung
    else{for(let X=KI;X<=KA;X+=2)x.lineTo(X,Y+Math.sin((X-KI)/9)*5);x.stroke()}x.restore()};
  const bungkus=(t,f,lebar)=>{x.font=f;const out=[];let cur="";for(const k of t.split(" ")){const c=cur?cur+" "+k:k;if(x.measureText(c).width>lebar&&cur){out.push(cur);cur=k}else cur=c}if(cur)out.push(cur);return out};
  const bintang=(n,X,Y,uk)=>{x.font=`800 ${uk}px ${mono}`;x.textAlign="left";for(let i=0;i<5;i++){warna(i<n?P.emas:P.tinta);x.globalAlpha=i<n?1:0.35;x.fillText("★",X+i*uk*0.95,Y)}x.globalAlpha=1;warna(P.tinta)};
  const w=o.waktu||new Date(),jam=w.toLocaleTimeString("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit"}).replace(".",":");
  const benih=(o.struk&&o.struk.benih)||"contoh",rnd=I.acak(benih),pilih=a=>a[Math.floor(rnd()*a.length)],A=I.STRUK_ACAK,D=I.STRUK_DATA;
  const ambil=(a,n)=>{const s=a.slice(),out=[];while(out.length<n&&s.length)out.push(s.splice(Math.floor(rnd()*s.length),1)[0]);return out};
  const no="KN-"+Array.from({length:6},()=>"ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(rnd()*31)]).join("");
  const rp=n=>"Rp"+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,".");
  // ---- kepala
  if(o.logo)x.drawImage(o.logo,(W-84)/2,22,84,84);
  teks("TOKO TEH · TJAP DUA KOI",W/2,134,`800 30px ${mono}`);
  warna(P.hijau);teks(en?"Caravan · Mahakam Lampion Garden":"Karavan · Mahakam Lampion Garden",W/2,162,`700 20px ${mono}`);
  warna(cetak?P.tinta:(P.pita||P.marun));x.fillRect(KI+40,172,KA-KI-80,32);warna(cetak?P.kertas:(P.teksPita||"#F6E7B8"));teks("★ "+T[lang].toUpperCase()+" ★",W/2,196,`800 21px ${mono}`,"center",KA-KI-100);warna(P.tinta);
  baris("No. "+no,I.tglWita(w,lang).toUpperCase()+" "+jam,229,`700 19px ${mono}`);
  garisTebal(238,P.hijau);
  // ---- foto + sudut bidik
  gambarSlot(x,o,cetak?{filter:"mono",paksa:true}:GY?{filter:GY.filter,paksa:true}:{filter:(o.atur&&o.atur.filter)||"none"},L.slots[0],0,sk);
  const s=L.slots[0],k=22;x.save();x.lineWidth=5;x.strokeStyle=cetak?P.tinta:P.emas;
  for(const [cx,cy,dx,dy] of [[s.x-8,s.y-8,1,1],[s.x+s.w+8,s.y-8,-1,1],[s.x-8,s.y+s.h+8,1,-1],[s.x+s.w+8,s.y+s.h+8,-1,-1]]){
    x.beginPath();x.moveTo(cx+dx*k,cy);x.lineTo(cx,cy);x.lineTo(cx,cy+dy*k);x.stroke()}x.restore();
  if(orn==="film"&&!cetak)for(const [tx,ty,rt] of [[s.x+18,s.y+14,-0.6],[s.x+s.w-18,s.y+14,0.6]]){x.save();x.translate(tx,ty);x.rotate(rt); // selotip kertas di sudut foto
    x.fillStyle="rgba(232,212,170,.85)";x.fillRect(-36,-11,72,22);x.fillStyle="rgba(120,90,50,.15)";for(let i=-34;i<36;i+=6)x.fillRect(i,-11,2,22);x.restore()}
  teks(en?"PHOTO 01 · ISO 400 · F/2.0 · SMILE MODE":"FOTO 01 · ISO 400 · F/2.0 · MODE SENYUM",W/2,s.y+s.h+42,`700 18px ${mono}`);
  ombak(s.y+s.h+58,P.emas);
  let y=s.y+s.h+100;
  const ramalKotak=()=>{const bar=bungkus(pilih(A.ramal[lang]),`700 21px ${mono}`,KA-KI-40),tinggi=64+bar.length*28+40;
    x.save();x.lineWidth=4;x.strokeStyle=P.hijau;x.strokeRect(KI,y-30,KA-KI,tinggi);x.lineWidth=2;x.strokeStyle=P.emas;x.strokeRect(KI+7,y-23,KA-KI-14,tinggi-14);x.restore();
    warna(P.hijau);teks(en?"~ TODAY'S KOI FORTUNE ~":"~ RAMALAN KOI HARI INI ~",W/2,y+4,`800 21px ${mono}`);warna(P.tinta);y+=38;
    for(const b of bar){teks(b,W/2,y,`700 21px ${mono}`);y+=28}
    teks((en?"Lucky no. ":"Angka hoki ")+(1+Math.floor(rnd()*99))+(en?" · Guardian koi: ":" · Koi pelindung: ")+pilih(A.koi),W/2,y+6,`600 18px ${mono}`);y+=36};
  // ---- isi per jenis
  if(T.jenis==="makanan"){
    teks(en?"QTY  MENU":"QTY  MENU",KI,y,`800 21px ${mono}`,"left");teks(en?"PRICE":"HARGA",KA,y,`800 21px ${mono}`,"right");y+=12;putus(y,P.emas);y+=32;
    let sub=0;for(const [nama,harga] of ambil(D.makanan[lang],5)){const q=1+Math.floor(rnd()*2);sub+=q*harga;baris(q+"x  "+nama,rp(q*harga),y,`600 22px ${mono}`,P.marun);y+=34}
    putus(y-8,P.emas);y+=24;
    baris("SUBTOTAL",rp(sub),y,`600 21px ${mono}`);y+=30;
    baris(en?"HAPPINESS TAX":"PAJAK BAHAGIA","0%",y,`600 21px ${mono}`);y+=30;
    baris(en?"FRIEND DISCOUNT":"DISKON SAHABAT","-"+rp(sub),y,`600 21px ${mono}`,P.marun);y+=10;
    garisTebal(y,P.hijau);y+=38;
    baris("TOTAL","Rp0",y,`800 30px ${mono}`,P.marun);y+=34;
    baris(en?"PAID WITH":"DIBAYAR DENGAN",en?"SMILES":"SENYUM",y,`700 21px ${mono}`);y+=26;
    ombak(y,P.emas);y+=42;ramalKotak();
  }else if(T.jenis==="ramalan"){
    warna(P.hijau);teks(en?"~ YOUR FORTUNE TODAY ~":"~ RAMALANMU HARI INI ~",W/2,y,`800 24px ${mono}`);warna(P.tinta);y+=14;putus(y,P.emas);y+=36;
    for(const [judul,daftar] of D.ramalan[lang]){teks(judul,KI,y,`800 23px ${mono}`,"left");bintang(3+Math.floor(rnd()*3),KA-150,y,30);y+=30;
      for(const b of bungkus(pilih(daftar),`600 20px ${mono}`,KA-KI))  {teks(b,KI,y,`600 20px ${mono}`,"left");y+=26}y+=14}
    putus(y-6,P.emas);y+=28;
    baris(en?"LUCKY NUMBER":"ANGKA HOKI",String(1+Math.floor(rnd()*99)),y,`700 21px ${mono}`,P.marun);y+=30;
    baris(en?"LUCKY COLOUR":"WARNA HOKI",pilih(D.warna[lang]),y,`700 21px ${mono}`,P.marun);y+=30;
    baris(en?"GUARDIAN KOI":"KOI PELINDUNG",pilih(A.koi),y,`700 21px ${mono}`,P.marun);y+=30;
    baris(en?"LUCKY MENU":"MENU HOKI",pilih(D.makanan[lang])[0],y,`700 21px ${mono}`,P.marun);y+=20;
    ombak(y,P.emas);y+=40;
  }else if(T.jenis==="lagu"){
    const sumber=T.lagu==="campur"?[...D.lagu.lain,...D.lagu.hindia.slice(0,4),...D.lagu.perunggu.slice(0,3)]:D.lagu[T.lagu],daftar=ambil(sumber,orn==="film"?4:5); // gaya film: 4 lagu, ada ruang untuk voice note & catatan
    if(orn==="film"){ // gaya Bayangan (Hindia): gelembung voice note + lagu yang diputar, bukan pemutar musik
      warna(P.hijau);teks(en?"VOICE NOTE FOR YOU":"VOICE NOTE UNTUKMU",KI,y,`800 20px ${mono}`,"left");warna(P.tinta);y+=16;
      const bx=KI,bw=KA-KI,bh=74;x.save();x.fillStyle=cetak?"#fff":P.pita;x.strokeStyle=P.tinta;x.lineWidth=cetak?3:0;
      x.beginPath();x.roundRect?x.roundRect(bx,y,bw,bh,37):x.rect(bx,y,bw,bh);x.fill();if(cetak)x.stroke();
      x.fillStyle=cetak?"#000":P.teksPita;x.beginPath();x.arc(bx+40,y+bh/2,20,0,Math.PI*2);x.fill(); // tombol putar
      x.fillStyle=cetak?"#fff":P.pita;x.beginPath();x.moveTo(bx+34,y+bh/2-10);x.lineTo(bx+50,y+bh/2);x.lineTo(bx+34,y+bh/2+10);x.closePath();x.fill();
      x.fillStyle=cetak?"#000":P.teksPita;for(let i=0,X=bx+78;X<bx+bw-80;i++,X+=8){const hh=6+Math.abs(Math.sin(i*0.7+rnd()*2))*30;x.fillRect(X,y+bh/2-hh/2,4,hh)} // gelombang suara
      x.font=`700 18px ${mono}`;x.textAlign="right";x.fillText("0:"+String(10+Math.floor(rnd()*50)),bx+bw-22,y+bh/2+6);x.restore();y+=bh+40;
      teks((en?"Now playing: ":"Sedang diputar: ")+daftar[0][0],KI,y,`700 21px ${mono}`,"left",KA-KI);y+=26;teks(daftar[0][1],KI,y,`600 18px ${mono}`,"left");y+=36;
    }else{
    // kotak "sedang diputar" + bilah putar
    x.save();x.lineWidth=4;x.strokeStyle=P.hijau;x.strokeRect(KI,y-30,KA-KI,150);x.restore();
    warna(P.hijau);teks(en?"♪ NOW PLAYING":"♪ SEDANG DIPUTAR",KI+16,y,`800 20px ${mono}`,"left");warna(P.tinta);
    teks(daftar[0][0],KI+16,y+32,`800 25px ${mono}`,"left",KA-KI-32);teks(daftar[0][1],KI+16,y+58,`600 19px ${mono}`,"left",KA-KI-32);
    const bx=KI+16,bw=KA-KI-32,maju=0.25+rnd()*0.5;warna(P.tinta);x.globalAlpha=0.3;x.fillRect(bx,y+76,bw,6);x.globalAlpha=1;warna(P.marun);x.fillRect(bx,y+76,bw*maju,6);
    x.beginPath();x.arc(bx+bw*maju,y+79,9,0,Math.PI*2);x.fill();warna(P.tinta);
    for(const [i,dx] of [[0,-60],[1,0],[2,60]]){const cx=W/2+dx,cy=y+104;x.beginPath(); // ⏮ ⏯ ⏭ digambar (tidak bergantung font)
      if(i===1){x.moveTo(cx-6,cy-9);x.lineTo(cx+9,cy);x.lineTo(cx-6,cy+9);x.closePath()}
      else{const a=i===0?-1:1;x.moveTo(cx-6*a,cy-8);x.lineTo(cx+6*a,cy);x.lineTo(cx-6*a,cy+8);x.closePath();x.rect(a>0?cx+7:cx-10,cy-8,3,16)}
      x.fill()}
    y+=154;}
    teks(en?"#   SONG":"#   LAGU",KI,y,`800 20px ${mono}`,"left");y+=10;putus(y,P.emas);y+=30;
    daftar.forEach(([judul,artis],i)=>{warna(P.marun);teks(String(i+1).padStart(2,"0"),KI,y,`800 22px ${mono}`,"left");warna(P.tinta);
      teks(judul,KI+48,y,`700 22px ${mono}`,"left",KA-KI-48);teks(artis,KI+48,y+24,`600 17px ${mono}`,"left",KA-KI-48);y+=52});
    putus(y-12,P.emas);y+=22;
    baris(en?"TOTAL SONGS":"TOTAL LAGU",String(daftar.length),y,`800 24px ${mono}`,P.marun);y+=28;
    teks(en?"Played at the Tjap Dua Koi caravan":"Diputar di karavan Tjap Dua Koi",W/2,y,`600 18px ${mono}`);y+=16;ombak(y,P.emas);y+=40;
    if(orn==="film"){ // catatan tulisan tangan (kalimat buatan sendiri, bukan lirik)
      const catatan=en?["Take it slow, you are enough.","Come home when you're tired.","Thank you for holding on this far.","Today can be simple.","You are not alone."]
                      :["Pelan-pelan saja, kamu sudah cukup.","Pulanglah kalau lelah.","Terima kasih sudah bertahan sejauh ini.","Hari ini boleh sederhana.","Kamu tidak sendirian."];
      x.save();x.translate(W/2,y+4);x.rotate(-0.03);warna(P.marun);x.font=`italic 600 30px "Snell Roundhand","Segoe Script","Bradley Hand",cursive`;x.textAlign="center";
      x.fillText(pilih(catatan),0,0,KA-KI);x.restore();warna(P.tinta);y+=40}
  }else{ // daftar kenangan
    teks(en?"QTY  ITEM":"QTY  PESANAN",KI,y,`800 21px ${mono}`,"left");teks(en?"PRICE":"HARGA",KA,y,`800 21px ${mono}`,"right");y+=12;putus(y,P.emas);y+=32;
    const sisa=A.item[lang].slice(),item=[...T.item[lang]];
    while(item.length<5)item.push(sisa.splice(Math.floor(rnd()*sisa.length),1)[0]);
    for(const it of item){baris("1x  "+it,"∞",y,`600 24px ${mono}`,P.marun);y+=36}
    putus(y-8,P.emas);y+=26;
    baris("SUBTOTAL","∞",y,`600 21px ${mono}`);y+=30;
    baris(en?"FRIENDSHIP DISC.":"DISKON PERSAHABATAN","100%",y,`600 21px ${mono}`,P.marun);y+=10;
    garisTebal(y,P.hijau);y+=38;
    baris(en?"TOTAL MEMORY":"TOTAL KENANGAN","∞",y,`800 28px ${mono}`,P.marun);y+=36;
    baris(en?"PAID WITH":"DIBAYAR DENGAN",en?"SMILES":"SENYUM",y,`700 21px ${mono}`);y+=30;
    baris(en?"CHANGE":"KEMBALIAN",en?"MEMORIES":"KENANGAN",y,`700 21px ${mono}`);y+=24;
    ombak(y,P.emas);y+=42;ramalKotak();
  }
  const pesan=(o.teks||"").trim();
  if(pesan){y+=6;x.save();x.lineWidth=3;x.strokeStyle=P.marun;x.strokeRect(KI,y-28,KA-KI,60);x.restore();teks("“"+pesan+"”",W/2,y+10,`italic 600 22px ${mono}`,"center",KA-KI-24)}
  // ---- kaki: QR asli ke Kolam Koi (kamera HP membaca QR, bukan barcode) + ajakan
  const kaki=L.h-290;
  teks("*** "+I.t(lang,"bukanBayar")+" ***",W/2,kaki,`800 20px ${mono}`);
  teks(en?"Thank you for the memory":"Terima kasih untuk kenangannya",W/2,kaki+30,`700 20px ${mono}`);
  const kolam=o.kolamUrl||"https://tokotehtjapduakoi.github.io/kolam/",Q=196,qx=KI-8,qy=kaki+50;
  // QR koreksi L = modul besar (≥5 titik di 58 mm): terbaca kamera HP walau di kertas thermal
  if(g.qrcode){const q=g.qrcode(0,"L");q.addData(kolam);q.make();const n=q.getModuleCount(),m=Math.floor(Q/n),o2=(Q-m*n)/2;
    x.fillStyle="#fff";x.fillRect(qx,qy,Q,Q);x.fillStyle=cetak?"#000":P.hijau;
    for(let r2=0;r2<n;r2++)for(let c=0;c<n;c++)if(q.isDark(r2,c))x.fillRect(qx+o2+c*m,qy+o2+r2*m,m,m);warna(P.tinta)}
  else{x.save();x.lineWidth=3;x.strokeRect(qx,qy,Q,Q);x.restore()}
  const tx=qx+Q+14;
  warna(P.hijau);teks(en?"SCAN: JOIN":"SCAN: GABUNG",tx,qy+34,`800 24px ${mono}`,"left",KA-tx);
  teks(en?"KOI POND":"KOLAM KOI",tx,qy+64,`800 24px ${mono}`,"left",KA-tx);warna(P.tinta);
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
  if(o.layout==="receipt")return struk(o);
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
/* Struk Hidup (paket video, bukan cetak): satu struk berwarna utuh meluncur masuk dari bawah ke kanvas Story 9:16,
   lalu hiasan setema masuk dari kiri, kanan, dan bawah. Foto di struk = klip Live/Motion yang bergerak.
   Koi memakai gambar koi brand (assets/koi-*.png), ekornya dikibaskan. o.hidup = {t: detik, koi:[gambar...]}. */
const TEMA_HIDUP={
  koi:{latar:["#06382a","#0E4D32","#0a2b22"],emoji:["✨"],lentera:5,koi:3},
  makanan:{latar:["#f6d9a6","#e9a65a","#b8562f"],emoji:["🍵","🧋","🥐","🍞","🍡","🥟","☕"],lentera:2,koi:1},
  ramalan:{latar:["#1b1640","#3a2470","#0d0b24"],emoji:["🔮","🍀","⭐","✨","🌙"],lentera:3,koi:2},
  musik:{latar:["#14141c","#3a1630","#0b0b12"],emoji:["🎵","🎶","🎧","🎤"],lentera:0,koi:1,piringan:true}
};
const mulus=p=>p<=0?0:p>=1?1:1-Math.pow(1-p,3);
// Kamera Struk Hidup (12 detik): [detik, zoom, titik fokus (0 = atas struk, 1 = bawah)].
// Masuk utuh -> dekati foto -> turun ke isi -> mundur, lalu ±5 detik struk utuh diam untuk dilihat (hiasan tetap bergerak).
const DURASI_HIDUP=12;
const KAMERA=[[0,1,0.5],[1.3,1,0.5],[2.3,1.85,0.3],[4.3,1.85,0.3],[5.3,1.6,0.63],[6.6,1.6,0.63],[7.4,1,0.5],[12,1,0.5]];
function kamera(t){for(let i=1;i<KAMERA.length;i++)if(t<=KAMERA[i][0]){const a=KAMERA[i-1],b=KAMERA[i],p=(t-a[0])/(b[0]-a[0]),e=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
  return [a[1]+(b[1]-a[1])*e,a[2]+(b[2]-a[2])*e]}const z=KAMERA[KAMERA.length-1];return [z[1],z[2]]}
function koiBerenang(x,im,cx,cy,lebar,sudut,t,arah){if(!im||!im.width)return;const h=lebar*im.height/im.width,sw=im.width,sh=im.height;
  x.save();x.translate(cx,cy);x.rotate(sudut);x.scale(arah,1);x.shadowColor="rgba(0,0,0,.35)";x.shadowBlur=18;
  // gambar koi menghadap kanan: bagian kiri = ekor (dikibas), kanan = kepala & badan
  const pot=0.5;x.save();x.translate(-lebar*0.02,0);x.rotate(Math.sin(t*9)*0.16);
  x.drawImage(im,0,0,sw*pot,sh,-lebar*pot,-h/2,lebar*pot+1,h);x.restore();
  x.drawImage(im,sw*pot,0,sw*(1-pot),sh,0,-h/2,lebar*(1-pot),h);x.restore()}
// Siluet sosok menari (digambar sederhana; diburamkan jadi bayangan). s = skala, t = detik.
function sosokMenari(x,cx,cy,s,t){const a=Math.sin(t*2.2),b=Math.sin(t*2.2+1.6);x.save();x.translate(cx,cy);x.scale(s,s);x.rotate(a*0.08);
  x.beginPath();x.arc(0,-92,16,0,Math.PI*2);x.fill();x.beginPath();x.ellipse(0,-40,20,40,0,0,Math.PI*2);x.fill();
  const tungkai=(px,py,sudut,pj,tb)=>{x.save();x.translate(px,py);x.rotate(sudut);x.fillRect(-tb/2,0,tb,pj);x.restore()};
  tungkai(-14,-68,2.4+a*0.9,58,11);tungkai(14,-68,-2.4-b*0.9,58,11);tungkai(-8,-6,0.25+b*0.35,72,14);tungkai(8,-6,-0.25+a*0.35,72,14);x.restore()}
/* Suasana video untuk gaya bertema (GAYA_STRUK). depan=false: latar di belakang struk; depan=true: lapisan di depan. */
function suasanaGaya(x,W,H,t,hias,depan){const rr=I.acak("suasana-"+hias);
  if(hias==="bayangan"){ // ruang berdebu, cahaya jendela miring, bayangan lewat, film lama
    if(!depan){const gr=x.createLinearGradient(0,0,W*0.4,H);["#2a1a0e","#4a2e17","#160d07"].forEach((c,i)=>gr.addColorStop(i/2,c));x.fillStyle=gr;x.fillRect(0,0,W,H);
      x.save();x.globalCompositeOperation="lighter";for(let i=0;i<3;i++){const a=0.07+0.04*Math.sin(t*1.7+i*2);x.fillStyle=`rgba(255,196,120,${a})`;
        x.beginPath();x.moveTo(-60+i*170,-40);x.lineTo(60+i*170,-40);x.lineTo(W*0.55+i*170,H+40);x.lineTo(W*0.25+i*170,H+40);x.fill()}x.restore();
      // bayangan sosok menari di dinding (samar, bergerak pelan kiri-kanan)
      x.save();x.filter="blur(14px)";x.fillStyle="rgba(10,5,2,.55)";sosokMenari(x,W*0.5+Math.sin(t*0.5)*W*0.32,H*0.5,2.2,t);x.restore();
      // tirai jendela berayun di sorot cahaya
      x.save();x.globalAlpha=0.22;x.fillStyle="#f3d9a6";for(let k=0;k<2;k++){x.beginPath();const X0=20+k*120;x.moveTo(X0,0);
        for(let Y=0;Y<=H*0.7;Y+=20)x.lineTo(X0+Math.sin(Y/90+t*1.4+k)*18+Y*0.05,Y);for(let Y=H*0.7;Y>=0;Y-=20)x.lineTo(X0+90+Math.sin(Y/80+t*1.2+k)*22+Y*0.07,Y);x.fill()}x.restore();
      // lampu bohlam menggantung, bergoyang
      const ay=Math.sin(t*1.1)*0.22,lx=W*0.8,panjang=H*0.2;x.save();x.translate(lx,0);x.rotate(ay);x.strokeStyle="#1a100a";x.lineWidth=3;x.beginPath();x.moveTo(0,0);x.lineTo(0,panjang);x.stroke();
      const cg=x.createRadialGradient(0,panjang+22,4,0,panjang+22,160);cg.addColorStop(0,"rgba(255,214,150,.55)");cg.addColorStop(1,"rgba(255,214,150,0)");x.fillStyle=cg;x.fillRect(-160,panjang-140,320,320);
      x.fillStyle="#ffe7b0";x.beginPath();x.arc(0,panjang+22,18,0,Math.PI*2);x.fill();x.fillStyle="#2a1a0e";x.fillRect(-9,panjang-2,18,12);x.restore()}
    for(let i=0;i<(depan?22:50);i++){const px=rr()*W,py=rr()*H,kec=10+rr()*25;const X=(px+Math.sin(t*0.6+i)*30+t*kec*0.4)%W,Y=(py-t*kec+H*5)%H;
      x.fillStyle=`rgba(255,214,150,${0.25+0.4*Math.abs(Math.sin(t*2+i))})`;x.beginPath();x.arc(X,Y,depan?2.4:1.6,0,Math.PI*2);x.fill()}
    if(depan){for(let i=0;i<500;i++){x.fillStyle=`rgba(${rr()<0.5?"0,0,0":"255,230,190"},${0.05+rr()*0.06})`;x.fillRect(rr()*W,(rr()*H+t*997)%H,1.5,1.5)} // butir film
      const v=x.createRadialGradient(W/2,H/2,H*0.3,W/2,H/2,H*0.75);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,0,.55)");x.fillStyle=v;x.fillRect(0,0,W,H);
      x.fillStyle=`rgba(255,230,190,${Math.max(0,Math.sin(t*23))*0.035})`;x.fillRect(0,0,W,H)}} // kedip film
  else if(hias==="cahaya"){ // biru berkabut, sorot cahaya dari atas, butiran cahaya naik, garis detak jantung
    if(!depan){const gr=x.createLinearGradient(0,0,0,H);["#0d2a44","#081c30","#04101b"].forEach((c,i)=>gr.addColorStop(i/2,c));x.fillStyle=gr;x.fillRect(0,0,W,H);
      const nyala=0.16+0.05*Math.sin(t*1.3);const g2=x.createLinearGradient(0,0,0,H*0.8);g2.addColorStop(0,`rgba(210,235,255,${nyala*1.6})`);g2.addColorStop(1,"rgba(210,235,255,0)");
      x.fillStyle=g2;x.beginPath();x.moveTo(W*0.42,-20);x.lineTo(W*0.58,-20);x.lineTo(W*0.95,H*0.8);x.lineTo(W*0.05,H*0.8);x.fill();
      x.save();x.globalAlpha=0.18;x.fillStyle="#9fc4dd";x.filter="blur(40px)";for(let i=0;i<4;i++){x.beginPath();x.ellipse((i*260+t*20)%(W+300)-150,H*(0.3+0.15*i),220,60,0,0,Math.PI*2);x.fill()}x.restore()}
    for(let i=0;i<(depan?10:26);i++){const per=6+rr()*4,f=((t+rr()*per)%per)/per,X=rr()*W+Math.sin(t+i)*20,Y=H+30-f*(H+60),rad=(depan?5:3)+rr()*4;
      x.save();x.globalAlpha=(f<0.1?f/0.1:f>0.8?(1-f)/0.2:1)*0.85;x.shadowColor="#cfe8ff";x.shadowBlur=16;x.fillStyle="#e6f4ff";x.beginPath();x.arc(X,Y,rad,0,Math.PI*2);x.fill();x.restore()}
    if(depan){const Y=H*0.9,maju=(t*260)%(W+300);x.save();x.lineWidth=3;x.strokeStyle="rgba(150,220,255,.35)";x.beginPath();
      for(let X=0;X<=W;X+=3){const f=(X%180);x.lineTo(X,Y+(f>70&&f<78?-38:f>78&&f<86?30:f>86&&f<92?-10:0))}x.stroke();
      x.shadowColor="#9fe0ff";x.shadowBlur=14;x.strokeStyle="#bff0ff";x.lineWidth=4;x.beginPath(); // denyut berjalan
      for(let X=Math.max(0,maju-160);X<=Math.min(W,maju);X+=3){const f=(X%180);x.lineTo(X,Y+(f>70&&f<78?-38:f>78&&f<86?30:f>86&&f<92?-10:0))}x.stroke();x.restore()}}}
function hidupStory(out,o){const x=out.getContext("2d"),W=out.width,H=out.height,t=o.hidup.t||0,kode=(o.struk&&o.struk.jenis)||"klasik",T=I.STRUK[kode]||I.STRUK.klasik;
  const GY=I.GAYA_STRUK[(o.struk&&o.struk.gaya)||T.gaya]||null;
  const tema=GY?{latar:["#000","#000"],emoji:[],lentera:0,koi:0}:TEMA_HIDUP[T.hias==="makanan"?"makanan":T.hias==="ramalan"?"ramalan":T.hias==="musik"?"musik":"koi"],rnd=I.acak((o.struk&&o.struk.benih||"contoh")+"-hidup"),koi=o.hidup.koi||[];
  x.save();x.setTransform(1,0,0,1,0,0);
  const gr=x.createLinearGradient(0,0,W*0.3,H);tema.latar.forEach((c,i,a)=>gr.addColorStop(i/(a.length-1),c));x.fillStyle=gr;x.fillRect(0,0,W,H);
  // riak / cahaya lembut di latar
  if(GY)suasanaGaya(x,W,H,t,GY.hias,false);
  else{x.globalAlpha=0.12;x.strokeStyle="#fff";x.lineWidth=2;for(let i=0;i<4;i++){const r=((t*60+i*140)%560);x.beginPath();x.ellipse(W*0.5,H*0.78,r,r*0.35,0,0,Math.PI*2);x.stroke()}x.globalAlpha=1}
  const lapisan=(depan)=>{
    // koi berenang di jalur lengkung dari kiri/kanan
    for(let i=0;i<tema.koi;i++){if((i%2===1)!==depan)continue;const im=koi[i%koi.length],per=5.5,f=((t+i*1.9)%per)/per,arah=i%2?-1:1;
      const X=arah>0?-180+f*(W+360):W+180-f*(W+360),Y=H*(0.2+0.25*i)+Math.sin(f*Math.PI*2+i)*60,dY=Math.cos(f*Math.PI*2+i)*60*2*Math.PI/(W+360);
      koiBerenang(x,im,X,Y,i===0?300:240,Math.atan(dY*arah)*0.8,t+i,arah)}
    // lentera naik dari bawah
    for(let i=0;i<tema.lentera;i++){if((i%2===1)!==depan)continue;const per=4.2,f=((t+i*per/Math.max(1,tema.lentera))%per)/per,a=f<0.1?f/0.1:f>0.85?(1-f)/0.15:1;
      lentera(x,(i%2?W*0.82:W*0.16)+Math.sin(t*1.3+i)*20,H+60-f*(H+160),26+(i%3)*6,Math.sin(t*2+i)*0.14,Math.max(0,Math.min(1,a)))}
    // hiasan emoji tema masuk dari bawah, kiri, kanan
    x.textAlign="center";x.textBaseline="middle";
    for(let i=0;i<(tema.emoji.length?9:0);i++){if((i%3===0)!==depan)continue;const e=tema.emoji[i%tema.emoji.length],per=3.6+(i%4)*0.5,f=((t+i*0.7)%per)/per,sisi=i%3;
      const X=sisi===0?W*(0.1+0.8*((i*0.37)%1)):sisi===1?-40+f*W*0.45:W+40-f*W*0.45,Y=sisi===0?H+40-f*(H*0.7):H*(0.15+0.7*((i*0.29)%1))-f*120;
      x.globalAlpha=f<0.15?f/0.15:f>0.8?(1-f)/0.2:1;x.font=`${34+(i%3)*12}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`;x.fillText(e,X,Y)}
    x.globalAlpha=1};
  lapisan(false);
  // piringan hitam (tema musik) berputar masuk dari kanan
  if(tema.piringan&&!GY){const masuk=mulus(Math.min(1,t/1.4)),cx=W+160-masuk*300,cy=H*0.16,r=150;x.save();x.translate(cx,cy);x.rotate(t*2.2);
    x.fillStyle="#111";x.beginPath();x.arc(0,0,r,0,Math.PI*2);x.fill();x.strokeStyle="rgba(255,255,255,.12)";x.lineWidth=2;
    for(let k=r-14;k>40;k-=10){x.beginPath();x.arc(0,0,k,0,Math.PI*2);x.stroke()}x.fillStyle="#7A1F2B";x.beginPath();x.arc(0,0,40,0,Math.PI*2);x.fill();
    x.fillStyle="#C9A24B";x.beginPath();x.arc(0,0,6,0,Math.PI*2);x.fill();x.restore();
    // equalizer di bawah
    for(let i=0;i<14;i++){const hh=30+Math.abs(Math.sin(t*6+i*0.9))*90;x.fillStyle=i%2?"#C9A24B":"#e0402f";x.globalAlpha=0.8;x.fillRect(40+i*((W-80)/14),H-30-hh,(W-80)/14-8,hh)}x.globalAlpha=1}
  // struk: meluncur dari bawah (seperti keluar dari printer), sedikit miring, lalu mengapung pelan
  // struk digambar tajam (skala 1) karena kamera mendekat sampai ±1,9x
  const rc=struk(Object.assign({},o,{skala:o.hidup.skala||1})),masuk=mulus(Math.min(1,t/1.2)),[z,fy]=kamera(t);
  const tinggiTampil=H*0.86,lebarTampil=rc.width*tinggiTampil/rc.height;
  const rot=(-6+masuk*4+Math.sin(t*1.2)*0.8)*Math.PI/180/z;
  x.save();x.translate(W/2,H*0.5+(1-masuk)*H*0.95);x.rotate(rot);x.scale(z,z);x.translate(0,-(fy-0.5)*tinggiTampil+Math.sin(t*1.6)*4);
  x.shadowColor="rgba(0,0,0,.45)";x.shadowBlur=40;x.shadowOffsetY=18;
  x.drawImage(rc,-lebarTampil/2,-tinggiTampil/2,lebarTampil,tinggiTampil);
  if(GY&&GY.ornamen==="film"){x.shadowColor="transparent";for(const sx of [-1,1]){x.save();x.translate(sx*lebarTampil*0.38,-tinggiTampil/2+4);x.rotate(sx*0.35); // struk ditempel selotip di dinding
    x.fillStyle="rgba(232,212,170,.9)";x.fillRect(-40,-12,80,24);x.restore()}}
  x.restore();
  lapisan(true);if(GY)suasanaGaya(x,W,H,t,GY.hias,true);
  // keterangan musik di bawah (lagu orisinal brand; lagu artis ditambahkan pelanggan lewat stiker Musik IG yang berlisensi)
  const ket=o.hidup.judulLagu?"♪ "+o.hidup.judulLagu:T.jenis==="lagu"?"♪ Tambah lagunya lewat stiker Musik IG":"";
  if(ket){x.font=`600 22px ${I.FONT.mono}`;x.textAlign="center";x.textBaseline="middle";const lk=Math.min(W-40,x.measureText(ket).width+40);
  x.fillStyle="rgba(0,0,0,.55)";x.beginPath();x.roundRect?x.roundRect((W-lk)/2,H-70,lk,44,22):x.rect((W-lk)/2,H-70,lk,44);x.fill();
  x.fillStyle="#fff";x.fillText(ket,W/2,H-48,W-60)}
  x.restore();return out}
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

g.BoothKomposisi={rangkai,keJpeg,muatGambar,kanvas,hidupStory,DURASI_HIDUP};
})(window);
