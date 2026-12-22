/* Selfie 0,5: kamera BELAKANG ultra-lebar + panduan suara + jepret otomatis. Semua diproses di HP. */
"use strict";
/* ---------- logika murni (diuji di _uji/test_selfie.mjs) ---------- */
// Kamera belakang menghadap pemakai: sisi kiri gambar = sisi KANAN pemakai. Wajah di kiri gambar -> HP digeser ke kanan pemakai.
// wajah: [{x,y,w,h}] ternormalkan 0..1. Mengembalikan {kode, kata}.
function arahan(wajah,butuh){
  if(!wajah.length)return{kode:"cari",kata:"Wajah belum terlihat. Arahkan punggung HP ke wajahmu"};
  if(wajah.length<butuh)return{kode:"kurang",kata:butuh===2?"Baru satu wajah. Merapat":"Baru "+wajah.length+" wajah. Merapat"};
  const k=Math.min(...wajah.map(f=>f.x)),n=Math.max(...wajah.map(f=>f.x+f.w)),a=Math.min(...wajah.map(f=>f.y)),b=Math.max(...wajah.map(f=>f.y+f.h));
  const tx=(k+n)/2,ty=(a+b)/2,tepi=.03;
  if(n-k>.94||b-a>.8)return{kode:"mundur",kata:"Jauhkan HP sedikit"};
  if(k<tepi||tx<.36)return{kode:"kanan",kata:"Geser HP ke kanan"};
  if(n>1-tepi||tx>.64)return{kode:"kiri",kata:"Geser HP ke kiri"};
  if(a<tepi||ty<.24)return{kode:"naik",kata:"Naikkan HP sedikit"};
  if(b>1-tepi||ty>.72)return{kode:"turun",kata:"Turunkan HP sedikit"};
  return{kode:"pas",kata:"Pas. Tahan"};
}
// Lensa aktif: zoom di bawah 1 = ultra-lebar pada kamera gabungan; atau kamera bernama "ultra".
function nilaiLensa(label,setelan){
  const z=setelan&&typeof setelan.zoom==="number"?setelan.zoom:null;
  if(z!==null&&z<=.65)return{lebar:true,teks:"Lensa 0,5x aktif"};
  if(/ultra/i.test(label||"")&&(z===null||z<=1.05))return{lebar:true,teks:"Lensa ultra-lebar aktif"};
  return{lebar:false,teks:"BUKAN lensa 0,5x. HP memberi lensa biasa"+(z!==null?" ("+String(z).replace(".",",")+"x)":"")};
}
if(typeof module!=="undefined")module.exports={arahan,nilaiLensa};
/* ---------- halaman ---------- */
if(typeof document!=="undefined")(()=>{
const $=id=>document.getElementById(id),v=$("v"),MP="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
const pilih={orang:1,foto:3,cara:"wajah"};
let aliran=null,trek=null,sesi=0,detektor=null,janjiDet=null,ctx=null,lensa=null,foto=[],sibuk=false,kunci=null,zoomPakai=0,terakhirKata="",terakhirWaktu=0;
const jeda=ms=>new Promise(r=>setTimeout(r,ms));
const catat=t=>{$("log").textContent+=t+"\n"};
const tampil=id=>{for(const s of["awal","layar","hasil","salah"])$(s).hidden=s!==id};
document.querySelectorAll(".pil").forEach(g=>g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));const n=g.dataset.nama;pilih[n]=n==="cara"?b.dataset.v:+b.dataset.v}));
/* suara */
function ucap(t,paksa){const kini=Date.now();if(!paksa&&(t===terakhirKata?kini-terakhirWaktu<3800:kini-terakhirWaktu<1500))return;
  terakhirKata=t;terakhirWaktu=kini;$("aba").textContent=t;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang="id-ID";u.rate=1.08;const s=speechSynthesis.getVoices().find(x=>/^id/i.test(x.lang));if(s)u.voice=s;speechSynthesis.speak(u)}catch(e){}}
function bunyi(hz,ms){if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz;g.gain.setValueAtTime(.35,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+ms/1000);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+ms/1000)}
// Lampu belakang menghadap pemakai: kedip = tanda terlihat walau HP senyap.
// applyConstraints menimpa setelan lama, jadi zoom lebar selalu disertakan.
async function lampu(on){try{if(trek&&trek.getCapabilities&&trek.getCapabilities().torch)await trek.applyConstraints({advanced:[{...(zoomPakai?{zoom:zoomPakai}:{}),torch:on}]})}catch(e){}}
/* kamera */
function matikan(){sesi++;if(aliran)aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=trek=null;v.srcObject=null;try{speechSynthesis.cancel()}catch(e){}if(kunci){kunci.release().catch(()=>{});kunci=null}}
const UKURAN={width:{ideal:4032},height:{ideal:3024}};
async function buka(video){if(aliran)aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=await navigator.mediaDevices.getUserMedia({video,audio:false});trek=aliran.getVideoTracks()[0]}
async function lebarkan(){zoomPakai=0;const c=trek.getCapabilities?trek.getCapabilities():{};
  if(c.zoom&&c.zoom.min<1){try{await trek.applyConstraints({advanced:[{zoom:c.zoom.min}]});zoomPakai=c.zoom.min}catch(e){catat("zoom gagal: "+e.message)}await jeda(250)}
  return nilaiLensa(trek.label,trek.getSettings())}
async function nyalakan(){
  await buka({facingMode:{ideal:"environment"},...UKURAN});const bawaan=trek.getSettings().deviceId;lensa=await lebarkan();
  catat("bawaan: "+trek.label+" zoom="+JSON.stringify((trek.getCapabilities?trek.getCapabilities():{}).zoom||null));
  if(!lensa.lebar){ // cadangan: cari kamera lain yang lebih lebar
    const semua=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="videoinput");catat("daftar: "+semua.map(d=>d.label||"?").join(" | "));
    const calon=semua.filter(d=>d.deviceId!==bawaan&&/ultra|dual wide|ganda lebar|triple|tiga/i.test(d.label)).sort((a,b)=>/ultra/i.test(b.label)-/ultra/i.test(a.label));
    for(const d of calon){try{await buka({deviceId:{exact:d.deviceId},...UKURAN});lensa=await lebarkan();catat("coba "+d.label+": "+lensa.teks);if(lensa.lebar)break}catch(e){catat(d.label+": "+e.name)}}
    if(!lensa.lebar){await buka({facingMode:{ideal:"environment"},...UKURAN});lensa=nilaiLensa(trek.label,trek.getSettings())}
  }
  const s=trek.getSettings();catat("DIPAKAI: "+trek.label+" | "+lensa.teks+" | zoom "+s.zoom+" | "+s.width+"x"+s.height);
  $("lensa").textContent=lensa.teks;$("lensa").className=lensa.lebar?"ya":"tidak";
  trek.onended=()=>gagal("Kamera terputus","Mungkin ada telepon masuk atau aplikasi lain memakai kamera.");
  v.srcObject=aliran;await v.play();
}
// HP bisa pindah lensa sendiri: periksa tepat sebelum jepret, kembalikan bila perlu.
async function pastikanLebar(){if(!lensa.lebar||!trek)return;const k=nilaiLensa(trek.label,trek.getSettings());if(!k.lebar)lensa=await lebarkan();$("lensa").textContent=lensa.teks;$("lensa").className=lensa.lebar?"ya":"tidak"}
/* wajah */
function siapkanDetektor(){return janjiDet||(janjiDet=(async()=>{const m=await import(MP+"/vision_bundle.mjs"),f=await m.FilesetResolver.forVisionTasks(MP+"/wasm");
  detektor=await m.FaceDetector.createFromOptions(f,{baseOptions:{modelAssetPath:new URL("wajah.tflite",location.href).href,delegate:"CPU"},runningMode:"VIDEO",minDetectionConfidence:.45})})().catch(e=>{janjiDet=null;catat("deteksi wajah: "+(e&&e.message||e));throw e}))}
function lihatWajah(){const r=detektor.detectForVideo(v,performance.now()),W=v.videoWidth,H=v.videoHeight;return r.detections.map(d=>d.boundingBox).map(b=>({x:b.originX/W,y:b.originY/H,w:b.width/W,h:b.height/H}))}
async function pandu(id){
  let tenang=0,lalu=null;
  while(id===sesi){
    if(sibuk||v.readyState<2){await jeda(150);continue}
    let a;const w=lihatWajah();a=arahan(w,pilih.orang);
    if(a.kode==="pas"){const t=w.reduce((s,f)=>({x:s.x+f.x/w.length,y:s.y+f.y/w.length}),{x:0,y:0});
      const diam=lalu&&Math.hypot(t.x-lalu.x,t.y-lalu.y)<.02;lalu=t;tenang=diam?tenang+1:0;ucap(a.kata);
      if(tenang>=5){await jepret(id,3);return}}
    else{tenang=0;lalu=null;ucap(a.kata)}
    await jeda(130);
  }
}
/* jepret */
function ambil(){return new Promise((ok,no)=>{const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;const g=c.getContext("2d");
  if($("cermin").checked){g.translate(c.width,0);g.scale(-1,1)}g.drawImage(v,0,0);c.toBlob(b=>{c.width=c.height=0;b?ok(b):no(new Error("foto kosong"))},"image/jpeg",.95)})}
async function jepret(id,hitung){
  if(sibuk||id!==sesi)return;sibuk=true;
  try{
    for(let i=hitung;i>0&&id===sesi;i--){$("hitung").textContent=i;ucap(String(i),true);bunyi(660,140);lampu(true);await jeda(180);await lampu(false);await jeda(770)}
    $("hitung").textContent="";if(id!==sesi)return;
    await pastikanLebar();const h=[],n=pilih.foto;
    for(let i=0;i<n&&id===sesi;i++){h.push(await ambil());bunyi(1320,90);if(i<n-1)await jeda(n>3?180:900)}
    if(id!==sesi)return;
    ucap(n>1?"Selesai, "+n+" foto":"Selesai",true);const l=lensa;await jeda(50);
    // matikan kamera tanpa memotong ucapan "Selesai"
    sesi++;aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=trek=null;v.srcObject=null;if(kunci){kunci.release().catch(()=>{});kunci=null}
    tunjukkan(h,l);
  }catch(e){gagal("Foto gagal diambil",e.message)}finally{sibuk=false;$("hitung").textContent=""}
}
function buang(){foto.forEach(f=>URL.revokeObjectURL(f.url));foto=[];$("galeri").textContent=""}
function tunjukkan(b,l){buang();const w=new Date().toISOString().slice(0,19).replace(/[:T]/g,"-");
  foto=b.map((x,i)=>({url:URL.createObjectURL(x),file:new File([x],`selfie-${w}-${i+1}.jpg`,{type:"image/jpeg"})}));
  foto.forEach((f,i)=>{const im=new Image();im.src=f.url;im.alt="Foto "+(i+1);$("galeri").appendChild(im)});
  $("judulHasil").textContent=foto.length+" foto jadi";$("lensaHasil").textContent=l.teks;$("lensaHasil").className=l.lebar?"":"tidak";tampil("hasil")}
$("simpan").onclick=async()=>{const files=foto.map(f=>f.file);
  try{if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files});return}}catch(e){if(e.name==="AbortError")return}
  for(const f of foto){const a=document.createElement("a");a.href=f.url;a.download=f.file.name;a.click();await jeda(300)}};
/* alur */
function gagal(j,i){matikan();sibuk=false;$("judulSalah").textContent=j;$("isiSalah").textContent=i;tampil("salah")}
async function mulai(){
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia))return gagal("Kamera tidak bisa dibuka di sini","Buka halaman ini di Safari, bukan dari dalam aplikasi lain.");
  matikan();const id=sesi;$("log").textContent=navigator.userAgent+"\n";
  // dibuka saat tombol ditekan supaya iPhone mengizinkan suara; "playback" = tetap bunyi walau HP senyap
  try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){}
  try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();ctx.resume()}catch(e){}
  tampil("layar");$("lensa").textContent="";ucap("Menyiapkan kamera",true);
  try{await nyalakan()}catch(e){if(id!==sesi)return;catat(e.name+": "+e.message);
    return e.name==="NotAllowedError"?gagal("Izin kamera ditolak","Ketuk tombol di kiri kolom alamat Safari, buka Pengaturan Situs Web, lalu izinkan Kamera."):gagal("Kamera tidak menyala",e.name==="NotReadableError"?"Kamera sedang dipakai aplikasi lain. Tutup dulu, lalu coba lagi.":e.message)}
  if(id!==sesi)return;
  try{kunci=await navigator.wakeLock.request("screen")}catch(e){}
  if(!lensa.lebar)ucap("Perhatian, lensa lebar tidak didapat",true);
  if(pilih.cara==="timer"){await jeda(lensa.lebar?300:2200);return jepret(id,5)}
  try{await Promise.race([siapkanDetektor(),jeda(20000).then(()=>{throw new Error("sinyal lambat")})])}
  catch(e){if(id!==sesi)return;ucap("Panduan wajah gagal dimuat. Pakai timer lima detik",true);await jeda(3500);return jepret(id,5)}
  if(id!==sesi)return;pandu(id).catch(e=>{catat("pandu: "+e.message);if(id===sesi)jepret(id,5)});
}
$("mulai").onclick=$("ulang").onclick=$("cobaLagi").onclick=mulai;
$("jepret").onclick=()=>{if(trek)jepret(sesi,3)};
$("henti").onclick=()=>{matikan();tampil("awal")};
document.addEventListener("visibilitychange",()=>{if(document.hidden&&aliran){matikan();tampil("awal")}});
addEventListener("beforeunload",e=>{if(foto.length&&!$("hasil").hidden)e.preventDefault()});
})();
