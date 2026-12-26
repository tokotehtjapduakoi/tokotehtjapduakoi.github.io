/* iPadBooth · layanan kamera + Motion Capture (dipakai semua pengalaman, tidak dibuat ulang per tema).
   Motion = klip pendek MediaRecorder di sekitar jepretan terakhir. Bila perangkat tidak bisa merekam,
   rekam() mengembalikan null dan foto tetap jalan (fallback). Ini BUKAN format Apple Live Photo. */
(function(g){
"use strict";
const I=g.BoothInti;
let stream=null,hadapAktif=null,putus=()=>{};

class GalatKamera extends Error{constructor(kode,pesan){super(pesan);this.kode=kode}}

/* Kamera luar (USB-C) dipilih kru sekali per iPad, menggantikan kamera depan. Disimpan namanya: Safari mengganti deviceId tiap izin baru. */
const pilihanLuar=()=>{try{return localStorage.getItem("booth.kameraLuar")||""}catch(e){return ""}};
const daftarKamera=async()=>{try{return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="videoinput")}catch(e){return []}};
const minta=v=>navigator.mediaDevices.getUserMedia({audio:false,video:{...v,width:{ideal:1920},height:{ideal:1440},frameRate:{ideal:30}}}); // 4:3 = sensor utuh seperti aplikasi Kamera; 16:9 memotongnya
const cariLuar=async()=>{const nama=pilihanLuar();return nama?(await daftarKamera()).find(d=>d.label===nama)||null:null};
async function bukaAliran(hadap){
  const nama=hadap==="user"?pilihanLuar():"",cari=async()=>nama?cariLuar():null;
  let luar=await cari(),s=null;
  if(!luar){s=await minta({facingMode:{ideal:hadap}});luar=await cari();if(!luar)return s; // nama kamera baru terbaca setelah izin; kabel dicabut = kamera iPad
    if(s.getVideoTracks()[0].label===nama)return s;
    for(const t of s.getTracks())t.stop()}
  try{return await minta({deviceId:{exact:luar.deviceId}})}catch(e){return minta({facingMode:{ideal:hadap}})}
}

/* hadap: "user" (depan, selfie) atau "environment" (belakang). "ideal" = tetap jalan di perangkat berkamera satu. */
async function buka(video,hadap){
  hadap=hadap==="environment"?"environment":"user";
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)
    throw new GalatKamera("tidak-didukung","Browser ini tidak mendukung kamera (butuh HTTPS + Safari/Chrome terbaru)");
  if(stream&&stream.active&&hadapAktif===hadap&&await tidakBeku()){video.srcObject=stream;await video.play().catch(()=>{});return stream}
  tutup(); // iOS tidak bisa membuka dua kamera sekaligus
  try{
    stream=await bukaAliran(hadap);
    hadapAktif=hadap;
    // Kabel kamera lepas: "ended" datang dari alat, bukan dari tutup(). Aliran dibuang supaya buka() berikutnya mencari kamera lain.
    const s=stream;for(const k of s.getVideoTracks())if(k.addEventListener){k.addEventListener("ended",()=>{if(stream===s){tutup();putus()}});
      k.addEventListener("mute",()=>setTimeout(()=>{if(stream===s&&k.muted)putus()},400))}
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
/* Kamera beku: iPadOS menahan gambarnya (telepon masuk, aplikasi lain, layar dikunci) tanpa menutup kamera. Ditunggu 3 detik selama halaman tampil; tetap beku = false, kamera dibuka ulang. */
async function tidakBeku(){const s=stream,k=s.getVideoTracks()[0];for(let n=0;k.muted&&n<30;){await new Promise(ok=>setTimeout(ok,100));if(typeof document==="undefined"||!document.hidden)n++}return stream===s&&s.active&&!k.muted}
function tutup(){if(stream){for(const t of stream.getTracks())t.stop();stream=null;hadapAktif=null}}
// Lensa fisheye memakai bidang kamera selebar mungkin: sensor 4:3 utuh dan zoom terkecil. Kamera yang menolak tetap jalan seperti biasa.
async function lebarkan(ya,standar){const k=stream&&stream.getVideoTracks()[0];if(!k||!k.applyConstraints)return;
  try{await k.applyConstraints({width:{ideal:1920},height:{ideal:1440},frameRate:{ideal:30}});
    const z=ya&&k.getCapabilities&&k.getCapabilities().zoom;if(z&&z.max>z.min)await k.applyConstraints({advanced:[{zoom:z.min}]});
    else if(standar)await k.applyConstraints({advanced:[{zoom:standar}]});
    else if(!ya&&k.getSettings&&k.getSettings().zoom<1)await k.applyConstraints({advanced:[{zoom:1}]})}catch(e){}}
/* Tombol lebar/standar seperti aplikasi Kamera, memakai zoom kamera sendiri supaya foto dan video ikut sama. null = kamera tidak punya zoom.
   angka: kamera benar-benar menyebut zoom di bawah 1 (0,5x). Selain itu yang terlebar disebut "Lebar", tanpa angka yang mengaku-ngaku. */
function pilihanLebar(){let z=null;try{z=stream.getVideoTracks()[0].getCapabilities().zoom}catch(e){}
  if(!z||!(z.min>0)||z.max<z.min*1.5)return null;
  return z.min<1?{lebar:z.min,standar:Math.min(1,z.max),angka:true}:{lebar:z.min,standar:z.min*1.5,angka:false}}
// Jumlah kamera (label baru lengkap setelah izin diberikan). Gagal = 1.
async function jumlahKamera(){return (await daftarKamera()).length||1}

/* Jepret bingkai video saat ini ke kanvas resolusi asli (belum dicerminkan; cermin diterapkan saat merangkai). */
function jepret(video){
  const w=video.videoWidth,h=video.videoHeight;
  if(!w||!h)throw new GalatKamera("kosong","Kamera belum memberi gambar");
  const c=document.createElement("canvas");c.width=w;c.height=h;c.getContext("2d").drawImage(video,0,0,w,h);return c;
}

/* Foto penuh dari sensor (ImageCapture), bukan bingkai video. Dicek sekali otomatis di alat ini sebelum foto pertama (perluCek), atau lewat tombol kru "Cek ketajaman".
   Gambar video tetap diambil lebih dulu: foto penuh yang gagal, lambat, tidak lebih besar, atau bidangnya beda = pakai gambar video. */
const KUNCI_PENUH="booth.fotoPenuh",sisiMaks=n=>n>3?2560:n>2?3200:4032; // frame 1-2 foto memakai seluruh 12 MP; 3 foto 3200 dan 4 foto 2560 (terukur per desain, total memori tidak lebih dari 2 foto penuh)
const penuhAktif=()=>{try{return localStorage.getItem(KUNCI_PENUH)==="1"}catch(e){return false}};
// Gagal bisa karena tamu bergerak, jadi dicoba sampai 3 kali ("-1".."-3"). Sesudah itu alat ini memakai gambar video sampai kru menekan "Cek ketajaman".
const perluCek=()=>{try{return typeof ImageCapture!=="undefined"&&!penuhAktif()&&Number(localStorage.getItem(KUNCI_PENUH)||0)>-3}catch(e){return false}};
const kecil=(s,w,h)=>{const c=document.createElement("canvas");c.width=32;c.height=24;const x=c.getContext("2d");x.drawImage(s,0,0,w,h,0,0,32,24);const d=x.getImageData(0,0,32,24).data,v=[];for(let i=0;i<d.length;i+=4)v.push(d[i]*.3+d[i+1]*.59+d[i+2]*.11);return v};
function mirip(a,b){const r=v=>v.reduce((x,y)=>x+y,0)/v.length,ra=r(a),rb=r(b);let s=0,p=0,q=0;for(let i=0;i<a.length;i++){const x=a[i]-ra,y=b[i]-rb;s+=x*y;p+=x*x;q+=y*y}return p&&q?s/Math.sqrt(p*q):0}
async function jepretPenuh(video,paksa,banyak=1){const c=jepret(video);if(!(paksa||penuhAktif())||typeof ImageCapture==="undefined"||!stream)return c;
  let im;try{const ic=new ImageCapture(stream.getVideoTracks()[0]),batas=ms=>new Promise((_,no)=>setTimeout(()=>no(new Error("lambat")),ms));
    let atur={};try{const p=await Promise.race([ic.getPhotoCapabilities(),batas(700)]);if(p&&p.imageWidth&&p.imageHeight&&p.imageWidth.max>0)atur={imageWidth:p.imageWidth.max,imageHeight:p.imageHeight.max}}catch(e){}
    im=await createImageBitmap(await Promise.race([ic.takePhoto(atur),batas(2500)]));
    const w=im.width,h=im.height;if(w<=c.width*1.1||Math.abs(w/h/(c.width/c.height)-1)>.03||mirip(kecil(im,w,h),kecil(c,c.width,c.height))<.8)return c;
    const k=Math.min(1,sisiMaks(banyak)/Math.max(w,h)),o=document.createElement("canvas");o.width=Math.round(w*k);o.height=Math.round(h*k);const x=o.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(im,0,0,o.width,o.height);o.asli=[w,h];return o}
  catch(e){return c}finally{if(im&&im.close)im.close()}}
/* Cek di alat ini: foto penuh harus lebih besar, kamera tetap hidup, dan rekaman gerak (Struk Hidup) tetap jadi. Hasilnya diingat. */
async function cekSekali(video){const r=rekam();await new Promise(ok=>setTimeout(ok,1200));const c=await jepretPenuh(video,true);await new Promise(ok=>setTimeout(ok,900));
  const klip=r?await r.selesai():null,t=video.currentTime;await new Promise(ok=>setTimeout(ok,500));
  return {c,ok:!!c.asli&&!!(stream&&stream.active)&&video.currentTime>t&&(!r||!!klip)}}
// Dua kali coba: rekaman pertama bisa kosong saat perangkat baru panas atau sibuk (terukur 25 Des, juga tanpa foto penuh).
async function cekTajam(video){let h=await cekSekali(video);if(!h.ok&&h.c.asli)h=await cekSekali(video);const {c,ok}=h;
  try{localStorage.setItem(KUNCI_PENUH,ok?"1":String(Math.max(-3,Math.min(0,Number(localStorage.getItem(KUNCI_PENUH))||0)-1)))}catch(e){}
  return {penuh:ok,foto:ok?c.asli:[video.videoWidth,video.videoHeight]}}

const mimeRekam=()=>typeof MediaRecorder==="undefined"?null:I.pilihMime(m=>{try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}});

/* Mulai rekam; kembalikan {selesai():Promise<Blob|null>} atau null bila tidak bisa. */
function rekam(){
  const mime=mimeRekam();
  if(!mime||!stream||!stream.active)return null;
  let rec;
  try{rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000})}catch(e){return null}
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

// Cahaya redup: terang rata-rata gambar kecil 0..1 (<0.3 = gelap). Dipakai untuk layar-lampu saat selfie.
function terang(src){try{const c=document.createElement("canvas");c.width=c.height=24;const x=c.getContext("2d");
  x.drawImage(src,0,0,24,24);const d=x.getImageData(0,0,24,24).data;let s=0;for(let i=0;i<d.length;i+=4)s+=0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2];
  return s/(d.length/4)/255}catch(e){return 0.5}}

g.BoothKamera={saatPutus(fn){putus=fn},buka,lebarkan,pilihanLebar,tutup,jepret,jepretPenuh,cekTajam,penuhAktif,perluCek,rekam,mimeRekam,jumlahKamera,daftarKamera,pilihanLuar,cariLuar,GalatKamera,terang};
})(window);
