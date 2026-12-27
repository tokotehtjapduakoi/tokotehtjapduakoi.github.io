/* Cetakan Hidup (22 Des 2026): video gerak diputar tepat di kotak foto terakhir pada cetakannya, lalu tamu bisa
   merekam video 9:16 dan membagikannya. Semua berjalan di HP tamu; tidak ada data baru yang dikirim ke server. */
(function(g){
"use strict";
const I=g.BoothInti;
// Kotak foto terakhir (klip Motion Memory direkam di pose terakhir), dalam pecahan lebar/tinggi cetakan.
function kotakVideo(layout){let L;try{L=I.tataLetak(layout)}catch(e){return null}
  const s=L.slots[L.slots.length-1];return {x:s.x/L.w,y:s.y/L.h,w:s.w/L.w,h:s.h/L.h}}
// Struk berbingkai (2-4 foto, booth/struk-bingkai.js) ukurannya lain dari struk lama: letak fotonya tidak diketahui halaman ini,
// jadi video tidak ditempel di atas cetakannya.
function cocok(layout,w,h){let L;try{L=I.tataLetak(layout)}catch(e){return false}return !(w>0&&h>0)||(Math.abs(w/h-L.w/L.h)<0.004&&(layout!=="receipt"||w%L.w===0))} // Mixtape 58 mm kebetulan juga 1:3, jadi lebar ikut dicek
/* Video kenangan ada tiga macam, dibedakan dari bentuknya: "story" = Struk Hidup 9:16 (sudah jadi, langsung dibagikan),
   "penuh" = video seluruh cetakan (sebentuk dengan fotonya), "slot" = klip kamera saja (ditempel di kotak foto terakhir). */
function macam(layout,vw,vh,fw,fh){const v=vw/vh;if(!(v>0))return "pisah";if(Math.abs(v-9/16)<0.004)return "story";
  if(fw>0&&fh>0&&Math.abs(v-fw/fh)<0.012)return "penuh";return cocok(layout,fw,fh)?"slot":"pisah"}
// Klip diputar dua kali; 4–10 detik (cukup untuk Story, tidak terlalu berat di HP).
const lamaRekam=d=>Number.isFinite(d)&&d>0?Math.min(10,Math.max(4,Math.round(d*2))):8;
const mimeRekam=()=>typeof MediaRecorder==="undefined"?null:
  ["video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9","video/webm"].find(m=>{try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}})||null;
const bisaRekam=()=>!!(mimeRekam()&&g.HTMLCanvasElement&&HTMLCanvasElement.prototype.captureStream);

// Salinan foto & video dengan izin baca piksel (CORS). Gagal = penyimpanan belum mengizinkan; pemanggil memberi cadangan.
const muatGambar=src=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin="anonymous";i.onload=()=>ok(i);i.onerror=()=>no(new Error("cors"));i.src=src});
const muatVideo=src=>new Promise((ok,no)=>{const v=document.createElement("video");v.crossOrigin="anonymous";v.muted=true;v.playsInline=true;v.loop=true;
  v.setAttribute("playsinline","");v.onloadeddata=()=>ok(v);v.onerror=()=>no(new Error("cors"));v.src=src;v.load()});

function tutupi(x,src,X,Y,W,H,cermin){const sw=src.videoWidth||src.width,sh=src.videoHeight||src.height,k=Math.max(W/sw,H/sh),w=W/k,h=H/k;
  x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();if(cermin){x.translate(X+W,Y);x.scale(-1,1);X=0;Y=0}
  x.drawImage(src,(sw-w)/2,(sh-h)/2,w,h,X,Y,W,H);x.restore()}

/* o: {foto, video, layout, cermin, koi:[img,img], logo, judul, kaki, kemajuan(detik sisa)} → Promise<Blob> */
async function rekam(o){
  const mime=mimeRekam();if(!mime)throw new Error("tidak-didukung");
  let [foto,video]=await Promise.all([o.foto?muatGambar(o.foto).catch(()=>null):null,muatVideo(o.video)]);
  const koi=await Promise.all((o.koi||[]).map(s=>muatGambar(s).catch(()=>null))),logo=o.logo?await muatGambar(o.logo).catch(()=>null):null;
  if(foto&&!cocok(o.layout,foto.width,foto.height))foto=null; // struk berbingkai: videonya saja
  const W=1080,H=1920,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");
  const kotak=foto&&(macam(o.layout,video.videoWidth,video.videoHeight,foto.width,foto.height)==="penuh"?{x:0,y:0,w:1,h:1}:kotakVideo(o.layout));
  // tempat cetakan: muat di 900x1240, di tengah
  const bw=940,bh=1400,sk=foto?Math.min(bw/foto.width,bh/foto.height):1,pw=foto?foto.width*sk:bw,ph=foto?foto.height*sk:bw*1.25,px=(W-pw)/2,py=350+(bh-ph)/2;
  const lama=lamaRekam(video.duration)*1000;
  function gambar(t){
    x.fillStyle="#08301F";x.fillRect(0,0,W,H);
    x.strokeStyle="#C9A24B";x.lineWidth=3;x.strokeRect(36,36,W-72,H-72);x.lineWidth=1.5;x.strokeRect(48,48,W-96,H-96);
    if(logo)x.drawImage(logo,W/2-70,92,140,140);
    x.fillStyle="#F6EFDF";x.textAlign="center";x.font="700 56px Oswald, 'Arial Narrow', sans-serif";x.fillText(o.judul||"",W/2,300,W-160);
    x.save();x.shadowColor="rgba(0,0,0,.45)";x.shadowBlur=40;x.shadowOffsetY=18;x.fillStyle="#fff";x.fillRect(px,py,pw,ph);x.restore();
    if(foto){x.drawImage(foto,px,py,pw,ph);tutupi(x,video,px+kotak.x*pw,py+kotak.y*ph,kotak.w*pw,kotak.h*ph,o.cermin)}
    else tutupi(x,video,px,py,pw,ph,o.cermin);
    const ay=Math.sin(t/900)*10;
    if(koi[0])x.drawImage(koi[0],W-330,Math.max(340,py-60)+ay,300,300*koi[0].height/koi[0].width);
    if(koi[1])x.drawImage(koi[1],30,Math.min(H-420,py+ph-140)-ay,300,300*koi[1].height/koi[1].width);
    x.fillStyle="#C9A24B";x.font="600 34px Inter, system-ui, sans-serif";x.fillText(o.kaki||"",W/2,H-110);
  }
  gambar(0);await video.play().catch(()=>{});
  const s=c.captureStream(30),rec=new MediaRecorder(s,{mimeType:mime,videoBitsPerSecond:6e6}),potong=[];
  rec.ondataavailable=e=>{if(e.data&&e.data.size)potong.push(e.data)};
  const selesai=new Promise(ok=>{rec.onstop=ok});
  const mulai=performance.now();let jalan=true;
  (function loop(){if(!jalan)return;const t=performance.now()-mulai;gambar(t);if(o.kemajuan)o.kemajuan(Math.max(0,Math.ceil((lama-t)/1000)));
    if(t>=lama){jalan=false;rec.stop();return}requestAnimationFrame(loop)})();
  rec.start(500);await selesai;video.pause();s.getTracks().forEach(t=>t.stop());
  const jadi=new Blob(potong,{type:mime.split(";")[0]});if(jadi.size<1000)/* rekaman pertama di Edge bisa 0 byte tanpa galat */throw new Error("video kosong");return jadi;
}
// Gambar diam 9:16 dari video Story, diambil saat cetakannya utuh (±1,6 detik sebelum akhir).
async function gambarStory(blob){const u=URL.createObjectURL(blob);try{const v=await muatVideo(u);v.pause();await new Promise((ok,no)=>{v.onseeked=ok;v.onerror=no;v.currentTime=Math.max(0,v.duration-1.6)});
  const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d").drawImage(v,0,0);return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error("gambar")),"image/jpeg",.92))}finally{URL.revokeObjectURL(u)}}
// Bagikan berkas (lembar share HP: IG, TikTok, WA); tidak bisa = unduh.
async function bagikan(blob,nama){const ext=blob.type.includes("jpeg")?"jpg":blob.type.includes("gif")?"gif":blob.type.includes("mp4")?"mp4":"webm",f=new File([blob],nama+"."+ext,{type:blob.type});
  if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return "bagikan"}
  const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),60000);return "unduh"}
g.BoothHidup={kotakVideo,cocok,macam,lamaRekam,mimeRekam,bisaRekam,rekam,bagikan,gambarStory};
})(typeof window!=="undefined"?window:globalThis);
