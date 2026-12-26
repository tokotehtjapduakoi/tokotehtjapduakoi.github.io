// Pengenal tangan Jendela Tangan, dipakai halaman coba dan booth. Semua hitungan di perangkat; gambar tidak dikirim ke mana pun.
const J=window.BoothJendela,TANGAN={runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.4,minHandPresenceConfidence:.4,minTrackingConfidence:.4};
let sisi=null,janji=null,lagi=0,terakhir=-1;
export const info={alat:"",cadangan:false,siapSejak:0,pernah:false,get sisi(){return sisi}};
/* Tidak pernah gagal: tanpa pelacak, tarik jari di layar tetap jalan (info.cadangan). Panggilan berikutnya mencoba memuat lagi. */
export const siapkan=(urutan=["GPU","CPU"])=>janji||(info.cadangan=false,janji=(async()=>{const V=await import("./mesin/vision_bundle.mjs"),alamat=n=>new URL("mesin/"+n,import.meta.url).href,files={wasmLoaderPath:alamat("vision_wasm_internal.js"),wasmBinaryPath:alamat("vision_wasm_internal.wasm")};
  for(const delegate of urutan)try{const baru=[];for(let n=0;n<2;n++){const m=await V.HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:alamat("hand_landmarker.task"),delegate},...TANGAN}),c=J.kanvas(256,256);c.getContext("2d").fillRect(0,0,256,256);m.detectForVideo(c,performance.now());baru.push({m,c,i:0})} // pemanasan: deteksi pertama bisa beberapa detik
      sisi=baru;info.alat=delegate;info.siapSejak=performance.now();return}catch(e){console.warn(delegate,e)}
  throw new Error("Pelacak tangan tidak bisa dibuka")})().catch(e=>{console.warn(e);info.cadangan=true;janji=null}));
export function lepas(){const L=sisi;sisi=null;janji=null;info.alat="";info.pernah=false;try{L&&L.forEach(s=>s.m.close())}catch(e){console.warn(e)}}
// Satu sisi gambar, hasilnya 0..1 dari yang dilihat tamu. Tidak ketemu: gambar berikutnya memakai potongan lain.
const satu=(s,n,v,b,cermin)=>{const q=J.potong(s.i,n,b.sw,b.sh),c=s.c,p=Math.round(Math.min(640,q.w));if(c.width!==p)c.width=c.height=p;c.getContext("2d").drawImage(v,b.sx+q.x,b.sy+q.y,q.w,q.h,0,0,p,p);
  const T=s.m.detectForVideo(c,performance.now()).landmarks;if(!T.length)s.i=(s.i+1)%J.POTONG.length;return T.map(T=>T.map(r=>{const x=(q.x+r.x*q.w)/b.sw;return{x:cermin?1-x:x,y:(q.y+r.y*q.h)/b.sh}}))};
/* b = potongan video yang tampil {sx,sy,sw,sh}. null = belum giliran (gambar sama, atau perangkat perlu jeda). */
export function cari(v,b,t,cermin=true){if(!sisi||v.currentTime===terakhir||t<lagi)return null;terakhir=v.currentTime;const t0=performance.now();let H=[[],[]];
  try{H=sisi.map((s,n)=>satu(s,n,v,b,cermin))}catch(e){console.warn(e);sisi=null;info.cadangan=true}
  lagi=t+Math.min(120,(performance.now()-t0)*1.6); // perangkat lambat: beri jeda supaya gambar kamera tetap lancar
  const T=J.satukan(...H);if(T.length)info.pernah=true;return T}
// GPU sebagian iPad/HP bisa jalan tanpa galat tapi tidak pernah menemukan tangan: sekali saja, pindah ke CPU.
export function gantiBilaButa(t,mulai){if(info.alat!=="GPU"||info.pernah||t-Math.max(mulai,info.siapSejak)<=8000)return;const L=sisi;sisi=null;janji=null;info.alat="";siapkan(["CPU"]).then(()=>{try{L&&L.forEach(s=>s.m.close())}catch(_){}})}
