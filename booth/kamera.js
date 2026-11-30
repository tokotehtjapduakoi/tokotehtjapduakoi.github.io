/* iPadBooth · layanan kamera + Motion Capture (dipakai semua pengalaman, tidak dibuat ulang per tema).
   Motion = klip pendek MediaRecorder di sekitar jepretan terakhir. Bila perangkat tidak bisa merekam,
   rekam() mengembalikan null dan foto tetap jalan (fallback). Ini BUKAN format Apple Live Photo. */
(function(g){
"use strict";
const I=g.BoothInti;
let stream=null,hadapAktif=null;

class GalatKamera extends Error{constructor(kode,pesan){super(pesan);this.kode=kode}}

/* hadap: "user" (depan, selfie) atau "environment" (belakang). "ideal" = tetap jalan di perangkat berkamera satu. */
async function buka(video,hadap){
  hadap=hadap==="environment"?"environment":"user";
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)
    throw new GalatKamera("tidak-didukung","Browser ini tidak mendukung kamera (butuh HTTPS + Safari/Chrome terbaru)");
  if(stream&&stream.active&&hadapAktif===hadap){video.srcObject=stream;await video.play().catch(()=>{});return stream}
  tutup(); // iOS tidak bisa membuka dua kamera sekaligus
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,
      video:{facingMode:{ideal:hadap},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}}});
    hadapAktif=hadap;
  }catch(e){
    const n=e&&e.name;
    throw new GalatKamera(n==="NotAllowedError"||n==="SecurityError"?"izin":n==="NotFoundError"||n==="OverconstrainedError"?"tidak-ada":"lain",
      (e&&e.message)||String(e));
  }
  video.setAttribute("playsinline","");video.muted=true;video.srcObject=stream;
  await video.play().catch(()=>{});
  if(!video.videoWidth)await new Promise(ok=>{video.onloadedmetadata=()=>ok();setTimeout(ok,2500)});
  return stream;
}
function tutup(){if(stream){for(const t of stream.getTracks())t.stop();stream=null;hadapAktif=null}}
// Jumlah kamera (label baru lengkap setelah izin diberikan). Gagal = 1.
async function jumlahKamera(){try{return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="videoinput").length}catch(e){return 1}}

/* Jepret bingkai video saat ini ke kanvas resolusi asli (belum dicerminkan; cermin diterapkan saat merangkai). */
function jepret(video){
  const w=video.videoWidth,h=video.videoHeight;
  if(!w||!h)throw new GalatKamera("kosong","Kamera belum memberi gambar");
  const c=document.createElement("canvas");c.width=w;c.height=h;c.getContext("2d").drawImage(video,0,0,w,h);return c;
}

const mimeRekam=()=>typeof MediaRecorder==="undefined"?null:I.pilihMime(m=>{try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}});

/* Mulai rekam; kembalikan {selesai():Promise<Blob|null>} atau null bila tidak bisa. */
function rekam(){
  const mime=mimeRekam();
  if(!mime||!stream||!stream.active)return null;
  let rec;
  try{rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2500000})}catch(e){return null}
  const potong=[];let gagal=false;
  rec.ondataavailable=e=>{if(e.data&&e.data.size)potong.push(e.data)};
  rec.onerror=()=>{gagal=true};
  try{rec.start(250)}catch(e){return null}
  return {mime:I.mimeDasar(mime),
    selesai(){return new Promise(ok=>{
      if(rec.state==="inactive")return ok(null);
      const batas=setTimeout(()=>ok(null),4000);
      rec.onstop=()=>{clearTimeout(batas);const b=new Blob(potong,{type:I.mimeDasar(mime)});ok(gagal||b.size<1000?null:b)};
      try{rec.stop()}catch(e){clearTimeout(batas);ok(null)}})},
    batal(){try{if(rec.state!=="inactive")rec.stop()}catch(e){}}};
}

g.BoothKamera={buka,tutup,jepret,rekam,mimeRekam,jumlahKamera,GalatKamera};
})(window);
