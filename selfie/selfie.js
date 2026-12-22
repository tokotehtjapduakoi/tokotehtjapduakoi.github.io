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
  return{lebar:false,teks:"BUKAN 0,5x. Kamera ini paling lebar "+(z!==null?String(z).replace(".",",")+"x":"segini")};
}
// Sisi kamera dari namanya (Inggris/Indonesia), supaya cadangan kamera belakang tidak mengambil kamera depan atau sebaliknya.
const sisiKamera=l=>/front|depan|facetime|truedepth/i.test(l||"")?"depan":/back|rear|belakang/i.test(l||"")?"belakang":null;
if(typeof module!=="undefined")module.exports={arahan,nilaiLensa,sisiKamera};
/* ---------- halaman ---------- */
if(typeof document!=="undefined")(()=>{
const $=id=>document.getElementById(id),v=$("v"),MP="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
const pilih={kamera:"belakang",gaya:"penuh",gayaHasil:"penuh",orang:1,foto:3,cara:"wajah"};
let aliran=null,trek=null,sesi=0,detektor=null,janjiDet=null,ctx=null,lensa=null,foto=[],mentah=[],sibuk=false,langsung=null,pembuat=null,urutan=0,kunci=null,zoomPakai=0,terakhirKata="",terakhirWaktu=0;
const jeda=ms=>new Promise(r=>setTimeout(r,ms));
const catat=t=>{$("log").textContent+=t+"\n"};
const tampil=id=>{for(const s of["awal","layar","hasil","salah","banding"])$(s).hidden=s!==id};
document.querySelectorAll(".pil").forEach(g=>g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));const n=g.dataset.nama,w=b.dataset.v;pilih[n]=isNaN(w)?w:+w;
  if(n==="kamera"){$("cermin").checked=depan()}
  if(n==="gaya")$("bukanSapuan").hidden=pilih.gaya==="sapuan";
  if(n==="gayaHasil")susun()}));
function tekan(nama,nilai){pilih[nama]=nilai;document.querySelectorAll(`[data-nama=${nama}] button`).forEach(b=>b.setAttribute("aria-pressed",b.dataset.v===nilai))}
const depan=()=>pilih.kamera==="depan",fisheye=()=>["bulat","penuh"].includes(pilih.gaya),opsi=(gaya,maks)=>({gaya,derajat:+$("lengkung").value,cermin:$("cermin").checked,maks});
/* suara */
function ucap(t,paksa){const kini=Date.now();if(!paksa&&(t===terakhirKata?kini-terakhirWaktu<3800:kini-terakhirWaktu<1500))return;
  terakhirKata=t;terakhirWaktu=kini;$("aba").textContent=t;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang="id-ID";u.rate=1.08;const s=speechSynthesis.getVoices().find(x=>/^id/i.test(x.lang));if(s)u.voice=s;speechSynthesis.speak(u)}catch(e){}}
function bunyi(hz,ms){if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz;g.gain.setValueAtTime(.35,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+ms/1000);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+ms/1000)}
// Lampu belakang menghadap pemakai: kedip = tanda terlihat walau HP senyap.
// applyConstraints menimpa setelan lama, jadi zoom lebar selalu disertakan.
async function lampu(on){try{if(trek&&trek.getCapabilities&&trek.getCapabilities().torch)await trek.applyConstraints({advanced:[{...(zoomPakai?{zoom:zoomPakai}:{}),torch:on}]})}catch(e){}}
/* kamera */
function matikan(){sesi++;pratinjauMati();if(aliran)aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=trek=null;v.srcObject=null;try{speechSynthesis.cancel()}catch(e){}if(kunci){kunci.release().catch(()=>{});kunci=null}}
const UKURAN={width:{ideal:4032},height:{ideal:3024}};
async function buka(video){if(aliran)aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=await navigator.mediaDevices.getUserMedia({video,audio:false});trek=aliran.getVideoTracks()[0]}
async function lebarkan(){zoomPakai=0;const c=trek.getCapabilities?trek.getCapabilities():{};
  if(c.zoom&&c.zoom.min<1){try{await trek.applyConstraints({advanced:[{zoom:c.zoom.min}]});zoomPakai=c.zoom.min}catch(e){catat("zoom gagal: "+e.message)}await jeda(250)}
  return nilaiLensa(trek.label,trek.getSettings())}
// Efek langsung di layar (WebGL); kalau tidak tersedia, video biasa tetap tampil.
function pratinjau(){const id=sesi;v.classList.toggle("balik",$("cermin").checked);if(!fisheye())return;try{langsung=langsung||Lensa.buatFisheye($("efek"))}catch(e){catat("webgl: "+e.message)}if(!langsung)return;
  $("efek").hidden=false;v.style.cssText="position:absolute;width:2px;height:2px;opacity:.01";const ulang=()=>{if(id!==sesi)return;if(v.readyState>1)langsung.gambar(v,v.videoWidth,v.videoHeight,opsi(pilih.gaya,720));requestAnimationFrame(ulang)};ulang()}
function pratinjauMati(){$("efek").hidden=true;v.style.cssText="";v.classList.remove("balik")}
async function nyalakan(){await bukaSisi(pilih.kamera,pilih.gaya!=="biasa");
  $("lensa").textContent=lensa.teks;$("lensa").className=lensa.lebar||pilih.gaya==="biasa"?"ya":"tidak";
  const lain=depan()?"belakang":"depan";$("pindah").hidden=lensa.lebar||pilih.gaya==="biasa";$("pindah").textContent="Coba kamera "+lain;
  trek.onended=()=>gagal("Kamera terputus","Mungkin ada telepon masuk atau aplikasi lain memakai kamera.");
  v.srcObject=aliran;await v.play();pratinjau()}
async function bukaSisi(sisi,lebar){
  const arah={facingMode:{ideal:sisi==="depan"?"user":"environment"},...UKURAN},kap=()=>trek.getCapabilities?trek.getCapabilities():{};
  const penuh=async()=>{const c=kap();if(c.width&&c.height)try{await trek.applyConstraints({width:{ideal:c.width.max},height:{ideal:c.height.max}})}catch(e){}return lebarkan()};
  await buka(arah);const bawaan=trek.getSettings().deviceId;
  if(!lebar){const z=kap().zoom;if(z&&z.min<=1&&z.max>=1)try{await trek.applyConstraints({advanced:[{zoom:1}]});zoomPakai=1}catch(e){}const s=trek.getSettings();lensa={lebar:false,teks:"Kamera "+sisi+", lensa biasa"+(s.zoom?" ("+String(s.zoom).replace(".",",")+"x)":"")}}
  else{lensa=await penuh();
    if(!lensa.lebar){ // cadangan: lensa lain di sisi yang sama
      const semua=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="videoinput");
      const calon=semua.filter(d=>d.deviceId!==bawaan&&sisiKamera(d.label)===sisi&&/ultra|dual wide|ganda lebar|triple|tiga/i.test(d.label)).sort((a,b)=>/ultra/i.test(b.label)-/ultra/i.test(a.label));
      for(const d of calon){try{await buka({deviceId:{exact:d.deviceId},...UKURAN});lensa=await penuh();if(lensa.lebar)break}catch(e){catat(d.label+": "+e.name)}}
      if(!lensa.lebar&&calon.length){await buka(arah);lensa=await penuh()}}}
  const s=trek.getSettings();catat(sisi.toUpperCase()+": "+trek.label+" | "+lensa.teks+" | zoom "+s.zoom+" rentang "+JSON.stringify(kap().zoom||null)+" | "+s.width+"x"+s.height);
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
function ambil(){return new Promise((ok,no)=>{const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d").drawImage(v,0,0);c.toBlob(b=>{c.width=c.height=0;b?ok(b):no(new Error("foto kosong"))},"image/jpeg",.95)})}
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
    sesi++;pratinjauMati();aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=trek=null;v.srcObject=null;if(kunci){kunci.release().catch(()=>{});kunci=null}
    tunjukkan(h,l);
  }catch(e){gagal("Foto gagal diambil",e.message)}finally{sibuk=false;$("hitung").textContent=""}
}
function buang(){foto.forEach(f=>URL.revokeObjectURL(f.url));foto=[]}
function tunjukkan(b,l,sapuan){mentah=b;tekan("gayaHasil",sapuan||!fisheye()?"biasa":pilih.gaya);$("atur").hidden=!!sapuan;$("galeri").classList.toggle("satu",b.length===1);
  $("judulHasil").textContent=b.length+" foto jadi";$("lensaHasil").textContent=l.teks;$("lensaHasil").className=l.lebar?"":"tidak";tampil("hasil");susun()}
const muat=b=>new Promise((ok,no)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>no(new Error("foto rusak"));i.src=u});
// Susun ulang semua foto dari aslinya, jadi gaya dan lengkung bisa diganti sesudah memotret.
async function susun(){const u=++urutan,gaya=pilih.gayaHasil,S=$("simpan");$("labelLengkung").hidden=gaya==="biasa";S.disabled=true;S.textContent="Menyiapkan foto…";
  const w=new Date().toISOString().slice(0,19).replace(/[:T]/g,"-"),baru=[];
  try{for(let i=0;i<mentah.length;i++){const im=await muat(mentah[i]);if(u!==urutan)return;const c=document.createElement("canvas");let k=c;
      if(gaya==="biasa"){c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext("2d");if($("cermin").checked){g.translate(c.width,0);g.scale(-1,1)}g.drawImage(im,0,0)}
      else{if(!pembuat){pembuat=Lensa.buatFisheye(c);if(!pembuat)throw new Error("Efek fisheye tidak didukung di HP ini");pembuat.cv=c}k=pembuat.cv;pembuat.gambar(im,im.naturalWidth,im.naturalHeight,opsi(gaya,2600))}
      const x=await new Promise(r=>k.toBlob(r,"image/jpeg",.94));if(u!==urutan)return;if(!x)throw new Error("foto kosong");
      baru.push({url:URL.createObjectURL(x),file:new File([x],`selfie-${w}-${i+1}.jpg`,{type:"image/jpeg"})})}
    buang();foto=baru;$("galeri").textContent="";foto.forEach((f,i)=>{const im=new Image();im.src=f.url;im.alt="Foto "+(i+1);$("galeri").appendChild(im)});S.disabled=false;S.textContent="Simpan / bagikan semua"}
  catch(e){if(u!==urutan)return;catat("susun: "+e.message);if(gaya!=="biasa"){tekan("gayaHasil","biasa");return susun()}S.textContent="Foto gagal disiapkan"}}
let tundaan;$("lengkung").oninput=()=>{clearTimeout(tundaan);tundaan=setTimeout(susun,250)};
/* ---------- sapuan lebar (kamera depan) ---------- */
function bingkai(){const c=document.createElement("canvas"),k=Math.min(1,2000/Math.max(v.videoWidth,v.videoHeight));c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext("2d").drawImage(v,0,0,c.width,c.height);return c}
async function sapuan(id){
  $("jepret").hidden=true;
  try{ucap("Lihat ke kamera, senyum",true);await jeda(1800);
  for(let i=3;i>0&&id===sesi;i--){$("hitung").textContent=i;ucap(String(i),true);bunyi(660,140);await jeda(850)}$("hitung").textContent="";if(id!==sesi)return;
  const tengah=bingkai(),sisi={};bunyi(1320,90);const W=v.videoWidth,H=v.videoHeight,t=Lensa.kecil(v,W,H);
  ucap("Badan diam. Putar HP di tempat, pelan ke satu sisi",true);const mulai=Date.now();let lama=0;
  while(id===sesi&&Date.now()-mulai<25000&&!(sisi.a&&sisi.b)){const k=Lensa.geser(t,Lensa.kecil(v,W,H)),r=k.dx/t.w;lama=k.skor>.5?0:lama+1;
    if(k.skor>.5&&Math.abs(r)>.42&&Math.abs(r)<.68){const s=r<0?"a":"b";if(!sisi[s]){sisi[s]=bingkai();bunyi(1320,90);if(!(sisi.a&&sisi.b))ucap("Bagus. Sekarang ke sisi satunya",true)}}
    else if(lama>12){lama=0;ucap("Terlalu jauh atau terlalu cepat. Kembali pelan ke tengah")}
    await jeda(60)}
  if(id!==sesi)return;const l=lensa,b=Object.values(sisi);matikan();ucap("Menyambung foto",true);await jeda(80);
  const h=b.length?Lensa.sambung(tengah,b):null;if(!h)return gagal("Foto tidak bisa disambung","Coba lagi di tempat yang terang dengan latar yang tidak polos, dan putar HP lebih pelan.");
  catat("sapuan: "+JSON.stringify(h.info));const x=await new Promise(r=>h.toBlob(r,"image/jpeg",.94));tunjukkan([x],{lebar:true,teks:"Sapuan "+(b.length+1)+" bingkai, "+String(h.info.lebar).replace(".",",")+" kali lebih lebar"},true);ucap("Selesai",true)
  }catch(e){gagal("Sapuan gagal",e.message)}finally{$("jepret").hidden=false;$("hitung").textContent=""}}
/* ---------- cek kamera: satu layar untuk ditangkap ---------- */
async function cek(){matikan();$("log").textContent=navigator.userAgent+"\n";tampil("banding");const K=$("kartuCek");K.textContent="Memeriksa kamera…";const kartu=[];
  const potret=async()=>{v.srcObject=aliran;await v.play();await jeda(900);const c=document.createElement("canvas"),k=360/Math.max(v.videoWidth,v.videoHeight);c.width=v.videoWidth*k;c.height=v.videoHeight*k;c.getContext("2d").drawImage(v,0,0,c.width,c.height);return c.toDataURL("image/jpeg",.8)};
  const rinci=()=>{const s=trek.getSettings(),z=(trek.getCapabilities?trek.getCapabilities():{}).zoom;return`${trek.label||"tanpa nama"} · ${s.width}×${s.height} · zoom ${s.zoom??"?"} (rentang ${z?z.min+" sampai "+z.max:"tidak tersedia"})`};
  for(const[j,arah,sisi]of[["Belakang","environment","belakang"],["Depan","user","depan"]]){const k={j,isi:[],g:[]};kartu.push(k);
    try{await buka({facingMode:{ideal:arah}});k.isi.push("Bawaan: "+rinci());k.g.push(["Bawaan",await potret()]);await bukaSisi(sisi,true);k.isi.push("Terlebar: "+rinci());k.g.push(["Terlebar",await potret()]);k.isi.push(lensa.teks)}
    catch(e){k.isi.push(e.name+": "+e.message)}}
  try{const d=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==="videoinput");kartu.push({j:"Daftar kamera",isi:[d.map(x=>x.label||"?").join(" | ")],g:[]})}catch(e){}
  matikan();K.textContent="";for(const k of kartu){const D=document.createElement("div");D.className="kartu";const h=document.createElement("h3");h.textContent=k.j;D.append(h);for(const t of k.isi){const p=document.createElement("p");p.textContent=t;D.append(p);catat(k.j+" "+t)}
    if(k.g.length){const g=document.createElement("div");g.className="duaFoto";for(const[t,u]of k.g){const f=document.createElement("div"),i=new Image();i.src=u;i.alt=t;f.append(i,t);g.append(f)}D.append(g)}K.append(D)}}
$("cek").onclick=()=>navigator.mediaDevices?cek():mulai();$("kembali").onclick=()=>{matikan();tampil("awal")};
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
  if(!lensa.lebar&&pilih.gaya!=="biasa"&&pilih.gaya!=="sapuan"){ucap("Kamera ini tidak punya nol koma lima",true);await jeda(2200);if(id!==sesi)return}
  if(pilih.gaya==="sapuan")return sapuan(id);
  if(pilih.cara==="timer"){await jeda(300);return jepret(id,5)}
  try{await Promise.race([siapkanDetektor(),jeda(20000).then(()=>{throw new Error("sinyal lambat")})])}
  catch(e){if(id!==sesi)return;ucap("Panduan wajah gagal dimuat. Pakai timer lima detik",true);await jeda(3500);return jepret(id,5)}
  if(id!==sesi)return;pandu(id).catch(e=>{catat("pandu: "+e.message);if(id===sesi)jepret(id,5)});
}
$("pindah").onclick=()=>{tekan("kamera",depan()?"belakang":"depan");$("cermin").checked=depan();mulai()};
// iPad: kamera depannya yang lebar. iPhone: yang belakang. (iPad mengaku sebagai Mac bersentuhan.)
if(/iPad/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1){tekan("kamera","depan");$("cermin").checked=true}
$("cermin").onchange=()=>v.classList.toggle("balik",$("cermin").checked&&!!aliran);
$("mulai").onclick=$("ulang").onclick=$("cobaLagi").onclick=mulai;
$("jepret").onclick=()=>{if(trek)jepret(sesi,3)};
$("henti").onclick=()=>{matikan();tampil("awal")};
document.addEventListener("visibilitychange",()=>{if(document.hidden&&aliran){matikan();tampil("awal")}});
$("mulai").textContent="Mulai";$("mulai").disabled=$("cek").disabled=false;
addEventListener("beforeunload",e=>{if(foto.length&&!$("hasil").hidden)e.preventDefault()});
})();
