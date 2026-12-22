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
const $=id=>document.getElementById(id),v=$("v"),MP="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0",jeda=ms=>new Promise(r=>setTimeout(r,ms));
const UA=navigator.userAgent,iPad=/iPad/.test(UA)||/Macintosh/.test(UA)&&navigator.maxTouchPoints>1,diSafari=!/iPhone|iPad/.test(UA)&&!iPad||/Version\/[\d.]+.*Safari/.test(UA);
let sisi="depan",gaya="biasa",mauLebar=true,pandu=true,timer=false; // pilihan
let aliran=null,trek=null,sesi=0,lensa=null,adaLebar={},zoomPakai=0,sibuk=false,henti=false,ctx=null,detektor=null,janjiDet=null,langsung=null,pembuat=null,terakhirKata="",terakhirWaktu=0;
let mentah=[],foto=[],pilihFoto=0,cermin=false,gayaHasil="biasa",urutan=0,sapuanJadi=false;
const catatan={},koma=n=>String(Math.round(n*100)/100).replace(".",",");
const catat=(k,t)=>{catatan[k]=t;$("log").textContent=laporan()};
const laporan=()=>[UA,"Safari asli: "+(diSafari?"ya":"TIDAK (peramban dalam aplikasi)"),"Bingkai: "+(window.top===window?"tidak":"YA"),"Alamat: "+location.host,...Object.entries(catatan).map(([k,t])=>k+": "+t)].join("\n");
/* ---------- suara dan tanda ---------- */
function bukaSuara(){try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){}try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();ctx.resume()}catch(e){}}
function tulis(t){$("aba").textContent=t}
function ucap(t,paksa){const kini=Date.now();if(!paksa&&(t===terakhirKata?kini-terakhirWaktu<3800:kini-terakhirWaktu<1500))return;terakhirKata=t;terakhirWaktu=kini;tulis(t);
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang="id-ID";u.rate=1.08;const s=speechSynthesis.getVoices().find(x=>/^id/i.test(x.lang));if(s)u.voice=s;speechSynthesis.speak(u)}catch(e){}}
function bunyi(hz,ms){if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz;g.gain.setValueAtTime(.35,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+ms/1000);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+ms/1000)}
function kilat(){const k=$("kilat");k.classList.remove("ya");void k.offsetWidth;k.classList.add("ya")}
// applyConstraints menimpa setelan lama, jadi zoom selalu disertakan. Lampu belakang menghadap pemakai: tanda yang terlihat walau HP senyap.
async function lampu(on){try{if(trek&&trek.getCapabilities&&trek.getCapabilities().torch)await trek.applyConstraints({advanced:[{...(zoomPakai?{zoom:zoomPakai}:{}),torch:on}]})}catch(e){}}
/* ---------- kamera ---------- */
const UKURAN={width:{ideal:4032},height:{ideal:3024}},kap=()=>trek&&trek.getCapabilities?trek.getCapabilities():{};
const lepas=()=>{if(aliran)aliran.getTracks().forEach(t=>{t.onended=null;t.stop()});aliran=trek=null};
function matikan(){sesi++;lepas();v.srcObject=null;$("efek").hidden=$("kuat").hidden=true;v.style.cssText="";$("rana").disabled=true;try{speechSynthesis.cancel()}catch(e){}}
async function buka(video){lepas();aliran=await navigator.mediaDevices.getUserMedia({video,audio:false});trek=aliran.getVideoTracks()[0]}
async function setZoom(z){try{await trek.applyConstraints({advanced:[{zoom:z}]});zoomPakai=z;await jeda(200);return true}catch(e){catat("Zoom ditolak ("+sisi+")",e.name+" "+e.message);return false}}
async function terlebar(){const c=kap();if(c.width&&c.height)try{await trek.applyConstraints({width:{ideal:c.width.max},height:{ideal:c.height.max}})}catch(e){}
  zoomPakai=0;if(c.zoom&&c.zoom.min<1)await setZoom(c.zoom.min);return nilaiLensa(trek.label,trek.getSettings())}
async function bukaSisi(){
  const arah={facingMode:{ideal:sisi==="depan"?"user":"environment"},...UKURAN};await buka(arah);const awal=trek.getSettings().deviceId,z=kap().zoom;let l=await terlebar();
  if(!l.lebar){const semua=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="videoinput");catat("Daftar kamera",semua.map(d=>d.label||"(tanpa nama)").join(" | "));
    const calon=semua.filter(d=>d.deviceId!==awal&&sisiKamera(d.label)===sisi&&/ultra|dual wide|ganda lebar|triple|tiga/i.test(d.label)).sort((a,b)=>/ultra/i.test(b.label)-/ultra/i.test(a.label));
    for(const d of calon){try{await buka({deviceId:{exact:d.deviceId},...UKURAN});l=await terlebar();if(l.lebar)break}catch(e){catat("Gagal "+d.label,e.name)}}
    if(!l.lebar&&calon.length){await buka(arah);l=await terlebar()}}
  adaLebar[sisi]=l.lebar;let s=trek.getSettings();catat("Kamera "+sisi,`${trek.label||"(tanpa nama)"}, ${s.width}x${s.height}, zoom ${s.zoom??"?"}, rentang ${z?z.min+" sampai "+z.max:"tidak diberi"}, 0,5x: ${l.lebar?"ADA":"tidak ada"}`);
  if(!mauLebar&&l.lebar){const c=kap().zoom;if(c&&c.max>=1){await setZoom(1);l=nilaiLensa(trek.label,trek.getSettings())}else{await buka(arah);l={lebar:false}}}
  lensa=l}
async function nyala(){
  matikan();const id=sesi;$("salah").hidden=true;tulis("");if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia))return gagal("Buka di Safari","Kamera tidak bisa dipakai di dalam aplikasi ini. Ketuk ikon bagikan, lalu pilih Buka di Safari.");
  try{await bukaSisi()}catch(e){if(id!==sesi)return;catat("Gagal membuka "+sisi,e.name+" "+e.message);
    if(e.name==="NotAllowedError")return gagal("Kamera belum diizinkan",diSafari?"Ketuk ikon di kiri alamat web, pilih Pengaturan Situs Web, lalu izinkan Kamera.":"Buka halaman ini di Safari, lalu izinkan kamera.");
    return gagal("Kamera tidak menyala",e.name==="NotReadableError"?"Kamera sedang dipakai aplikasi lain. Tutup dulu aplikasinya.":"Tutup halaman ini, buka lagi, lalu coba sekali lagi.")}
  if(id!==sesi)return lepas();
  trek.onended=()=>gagal("Kamera terputus","Mungkin ada telepon masuk atau aplikasi lain memakai kamera.");
  v.srcObject=aliran;cermin=sisi==="depan";v.classList.toggle("balik",cermin);await v.play().catch(()=>{});if(id!==sesi)return;$("rana").disabled=false;gambarTombol();pratinjau(id)}
// Efek langsung di layar. Kalau WebGL tidak ada, video biasa tetap tampil dan efek dipasang sesudah foto.
function pratinjau(id){const f=gaya==="penuh"||gaya==="bulat";$("efek").hidden=!f;$("kuat").hidden=!f;v.style.cssText=f?"position:absolute;width:2px;height:2px;opacity:.01":"";if(!f)return;
  try{langsung=langsung||Lensa.buatFisheye($("efek"))}catch(e){catat("WebGL",e.message)}if(!langsung){$("efek").hidden=$("kuat").hidden=true;v.style.cssText="";return}
  const g=gaya,ulang=()=>{if(id!==sesi||g!==gaya)return;if(v.readyState>1)langsung.gambar(v,v.videoWidth,v.videoHeight,{gaya:g,derajat:+$("lengkung").value,cermin,maks:900});requestAnimationFrame(ulang)};ulang()}
/* ---------- tombol ---------- */
const tekan=(wadah,atr,nilai)=>document.querySelectorAll(`#${wadah} button`).forEach(b=>b.setAttribute("aria-pressed",b.dataset[atr]===nilai));
const seberang=()=>sisi==="depan"?"belakang":"depan";
function gambarTombol(){tekan("gaya","g",gaya);const ada=adaLebar[sisi];$("lensa").hidden=!ada;tekan("lensa","z",mauLebar?"lebar":"biasa");$("lebih").hidden=ada||gaya==="sapuan"||!trek;
  const blk=sisi==="belakang",b=$("bantu"),on=blk?pandu:timer;b.hidden=gaya==="sapuan";b.setAttribute("aria-pressed",on);b.setAttribute("aria-label",blk?"Panduan suara":"Timer 3 detik");$("ikonBantu").setAttribute("href",blk?"#i-suara":"#i-timer");$("ketBantu").textContent=!blk&&on?"3":"";
  tulis(gaya==="sapuan"?"Tekan, lalu putar HP pelan":blk&&pandu?"Tekan, lalu balik HP ke wajahmu":"")}
function gantiGaya(g){gaya=g;gambarTombol();if(trek)pratinjau(sesi)}
async function ganti(k){if(sibuk)return;sisi=k;$("lebih").hidden=$("lensa").hidden=true;await nyala()}
$("gaya").onclick=e=>{const b=e.target.closest("button");if(b&&!sibuk)gantiGaya(b.dataset.g)};
$("lensa").onclick=async e=>{const b=e.target.closest("button");if(!b||sibuk)return;mauLebar=b.dataset.z==="lebar";tekan("lensa","z",b.dataset.z);await nyala()};
$("balik").onclick=()=>ganti(seberang());
$("bantu").onclick=()=>{if(sisi==="belakang")pandu=!pandu;else timer=!timer;gambarTombol()};
$("lengkungLangsung").oninput=e=>{$("lengkung").value=e.target.value};
$("lebih").onclick=()=>{const k=seberang(),t=adaLebar[k];$("pakaiSeberang").hidden=t===false;$("jSeberang").textContent="Kamera "+k+(t===false?"":" 0,5");$("kSeberang").textContent=k==="belakang"?"Balik HP, suara memandu posisimu":"Lensa depan lebih lebar di alat ini";$("lembarLebar").showModal()};
$("pakaiSapuan").onclick=()=>{$("lembarLebar").close();gantiGaya("sapuan")};
$("pakaiSeberang").onclick=()=>{$("lembarLebar").close();mauLebar=true;if(gaya==="sapuan")gaya="biasa";ganti(seberang())};
document.querySelectorAll("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d)d.close()}));
$("info").onclick=()=>{const R=$("ringkas");R.textContent="";for(const k of["depan","belakang"]){const p=document.createElement("p"),b=document.createElement("b");b.textContent="Kamera "+k;p.append(b,adaLebar[k]===undefined?"Belum dicoba":adaLebar[k]?"Punya 0,5":"Tidak punya 0,5");R.append(p)}
  if(!diSafari){const p=document.createElement("p");p.textContent="Halaman ini tidak dibuka di Safari. Buka di Safari supaya semua lensa terbaca.";R.append(p)}$("log").textContent=laporan();$("salin").textContent="Salin laporan";$("periksa").textContent="Periksa semua kamera";$("lembarInfo").showModal()};
// Bukti dari alat asli: tiap kamera dibuka sebentar, lalu dicatat apa yang benar-benar diberi peramban.
async function periksa(){if(sibuk)return;const B=$("periksa");B.disabled=true;B.textContent="Memeriksa…";matikan();
  const coba=async(nama,video)=>{try{await buka({...video,...UKURAN});const c=kap(),s=trek.getSettings();if(c.width&&c.height)try{await trek.applyConstraints({width:{ideal:c.width.max},height:{ideal:c.height.max}})}catch(e){}const t=trek.getSettings();
      catat("Periksa "+nama,`${trek.label||"(tanpa nama)"} | arah ${s.facingMode||"?"} | zoom ${s.zoom??"?"}, rentang ${c.zoom?c.zoom.min+" sampai "+c.zoom.max:"tidak diberi"} | ${s.width}x${s.height}, terbesar ${t.width}x${t.height} | lampu ${c.torch?"ada":"tidak"}`)}
    catch(e){catat("Periksa "+nama,"gagal dibuka ("+e.name+")")}finally{lepas()}};
  await coba("depan",{facingMode:{exact:"user"}});await coba("belakang",{facingMode:{exact:"environment"}});
  let d=[];try{d=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==="videoinput")}catch(e){}
  for(let i=0;i<d.length&&i<8;i++)await coba("kamera "+(i+1)+" dari "+d.length,{deviceId:{exact:d[i].deviceId}});
  document.querySelector("#lembarInfo details").open=true;B.disabled=false;B.textContent="Sudah diperiksa. Tangkap layar ini";if($("hasil").hidden)await nyala()}
$("periksa").onclick=periksa;
$("salin").onclick=async()=>{try{await navigator.clipboard.writeText(laporan());$("salin").textContent="Tersalin"}catch(e){document.querySelector("#lembarInfo details").open=true;$("salin").textContent="Tidak bisa disalin, tangkap layar saja"}};
/* ---------- wajah dan panduan suara (kamera belakang) ---------- */
function siapkanDetektor(){return janjiDet||(janjiDet=(async()=>{const m=await import(MP+"/vision_bundle.mjs"),f=await m.FilesetResolver.forVisionTasks(MP+"/wasm");
  detektor=await m.FaceDetector.createFromOptions(f,{baseOptions:{modelAssetPath:new URL("wajah.tflite",location.href).href,delegate:"CPU"},runningMode:"VIDEO",minDetectionConfidence:.45})})().catch(e=>{janjiDet=null;catat("Deteksi wajah",e&&e.message||String(e));throw e}))}
function lihatWajah(){const W=v.videoWidth,H=v.videoHeight;return detektor.detectForVideo(v,performance.now()).detections.map(d=>d.boundingBox).map(b=>({x:b.originX/W,y:b.originY/H,w:b.width/W,h:b.height/H}))}
async function tungguPas(id){let tenang=0,lalu=null,jumlah=0;
  while(id===sesi&&!henti){if(v.readyState<2){await jeda(150);continue}const w=lihatWajah(),a=arahan(w,1);
    if(a.kode==="pas"){const t=w.reduce((s,f)=>({x:s.x+f.x/w.length,y:s.y+f.y/w.length}),{x:0,y:0}),diam=lalu&&w.length===jumlah&&Math.hypot(t.x-lalu.x,t.y-lalu.y)<.02;lalu=t;jumlah=w.length;tenang=diam?tenang+1:0;ucap(a.kata);if(tenang>=6)return true}
    else{tenang=0;lalu=null;ucap(a.kata)}await jeda(130)}return false}
async function hitungMundur(id,n,suara){for(let i=n;i>0&&id===sesi&&!henti;i--){$("hitung").textContent=i;if(suara)ucap(String(i),true);bunyi(660,140);lampu(true);await jeda(170);await lampu(false);await jeda(780)}$("hitung").textContent="";return id===sesi&&!henti}
/* ---------- jepret ---------- */
function ambil(){return new Promise((ok,no)=>{const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d").drawImage(v,0,0);c.toBlob(b=>{c.width=c.height=0;b?ok(b):no(new Error("foto kosong"))},"image/jpeg",.95)})}
const rekam=on=>{sibuk=on;$("kamera").classList.toggle("rekam",on);$("rana").classList.toggle("jalan",on);$("rana").setAttribute("aria-label",on?"Berhenti":"Ambil foto")};
$("rana").onclick=async()=>{if(sibuk){henti=true;return}if(!trek)return;bukaSuara();henti=false;const id=sesi;
  if(gaya==="sapuan")return sapuan(id);
  const blk=sisi==="belakang"&&pandu;rekam(true);
  try{
    if(blk){ucap("Balik HP ke wajahmu",true);let ada=true;try{await Promise.race([siapkanDetektor(),jeda(20000).then(()=>{throw new Error("sinyal lambat")})])}catch(e){ada=false}
      if(id!==sesi||henti)return;await jeda(900);if(ada){if(!await tungguPas(id))return}else{ucap("Panduan belum termuat. Foto dalam lima detik",true);await jeda(2600)}
      if(!await hitungMundur(id,ada?3:5,true))return}
    else if(timer&&!await hitungMundur(id,3,false))return;
    if(lensa.lebar&&!nilaiLensa(trek.label,trek.getSettings()).lebar)await terlebar(); // HP bisa pindah lensa sendiri
    const h=[],n=blk?3:1;for(let i=0;i<n&&id===sesi;i++){h.push(await ambil());kilat();bunyi(1320,90);if(i<n-1)await jeda(700)}
    if(id!==sesi)return;if(blk)ucap("Selesai",true);tunjukkan(h,false)
  }catch(e){catat("Jepret",e.message);if(id===sesi)gagal("Foto gagal diambil","Coba sekali lagi.")}
  finally{rekam(false);$("hitung").textContent="";if(id===sesi)gambarTombol()}};
/* ---------- sapuan ---------- */
function bingkai(){const c=document.createElement("canvas"),k=Math.min(1,2000/Math.max(v.videoWidth,v.videoHeight));c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext("2d").drawImage(v,0,0,c.width,c.height);return c}
async function sapuan(id){
  rekam(true);const K=$("jalur"),[ki,ka]=K.querySelectorAll("i"),ucapkan=sisi==="belakang"?t=>ucap(t,true):tulis;
  try{const tengah=bingkai(),sis={},W=v.videoWidth,H=v.videoHeight,t=Lensa.kecil(v,W,H),j=$("jalurTengah"),g=j.getContext("2d");kilat();bunyi(1320,90);
    j.height=168;j.width=Math.round(168*W/H);if(cermin){g.translate(j.width,0);g.scale(-1,1)}g.drawImage(v,0,0,j.width,j.height);for(const i of[ki,ka]){i.className="";i.style.setProperty("--isi",0)}K.hidden=false;
    ucapkan("Badan diam. Putar HP pelan ke samping");const mulai=Date.now();let hilang=0,diUjung=0;
    while(id===sesi&&!henti&&Date.now()-mulai<30000&&!(sis.a&&sis.b)){const k=Lensa.geser(t,Lensa.kecil(v,W,H)),r=k.skor>.5?k.dx/t.w:null;
      if(r===null){if(++hilang>14){hilang=0;ucapkan("Terlalu jauh. Kembali pelan ke tengah")}}
      else{hilang=0;const s=r<0?"a":"b",el=(r<0)!==cermin?ki:ka;if(!sis[s]&&Math.abs(r)>.06)el.style.setProperty("--isi",Math.min(1,Math.abs(r)/.46).toFixed(2));
        if(!sis[s]&&Math.abs(r)>.44&&Math.abs(r)<.68){sis[s]=bingkai();el.className="jadi";kilat();bunyi(1320,90);if(!(sis.a&&sis.b)){ucapkan("Bagus. Sekarang ke sisi satunya");diUjung=Date.now()}}}
      await jeda(50)}
    if(id!==sesi)return;const b=Object.values(sis);if(henti&&!b.length)return;tulis("Menyambung…");await jeda(60);const h=b.length?Lensa.sambung(tengah,b):null;
    if(!h){tulis("Belum tersambung. Putar lebih pelan, latar jangan polos");bunyi(220,260);await jeda(3200);return}
    catat("Sapuan",JSON.stringify(h.info));const x=await new Promise(r=>h.toBlob(r,"image/jpeg",.94));if(sisi==="belakang")ucap("Selesai",true);tunjukkan([x],true)
  }catch(e){catat("Sapuan gagal",e.message);tulis("Sapuan gagal. Coba lagi")}
  finally{K.hidden=true;rekam(false);if(id===sesi&&$("hasil").hidden)gambarTombol()}}
/* ---------- hasil ---------- */
const muat=b=>new Promise((ok,no)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>no(new Error("foto rusak"));i.src=u});
let cerminHasil=false;
function tunjukkan(b,sap){mentah=b;sapuanJadi=sap;cerminHasil=cermin;gayaHasil=sap?"biasa":gaya;pilihFoto=0;$("atur").hidden=sap;$("besar").removeAttribute("src");$("hasil").hidden=false;matikan();susun();$("simpan").focus({preventScroll:true})}
// Selalu disusun dari foto asli, jadi gaya dan lengkung bisa diganti sesudah memotret.
async function susun(){const u=++urutan,S=$("simpan");tekan("gayaHasil","g",gayaHasil);$("lengkungBaris").hidden=gayaHasil==="biasa";S.disabled=true;$("besar").classList.add("tunggu");const w=new Date().toISOString().slice(0,19).replace(/[:T]/g,"-"),baru=[];
  try{for(let i=0;i<mentah.length;i++){const im=await muat(mentah[i]);if(u!==urutan)return;let k;
      if(gayaHasil==="biasa"){k=document.createElement("canvas");k.width=im.naturalWidth;k.height=im.naturalHeight;const g=k.getContext("2d");if(cerminHasil){g.translate(k.width,0);g.scale(-1,1)}g.drawImage(im,0,0)}
      else{if(!pembuat){const c=document.createElement("canvas");pembuat=Lensa.buatFisheye(c);if(!pembuat)throw new Error("tanpa WebGL");pembuat.cv=c}k=pembuat.cv;pembuat.gambar(im,im.naturalWidth,im.naturalHeight,{gaya:gayaHasil,derajat:+$("lengkung").value,cermin:cerminHasil,maks:2600})}
      const x=await new Promise(r=>k.toBlob(r,"image/jpeg",.94));if(u!==urutan)return;if(!x)throw new Error("foto kosong");baru.push({url:URL.createObjectURL(x),file:new File([x],`selfie-${w}-${i+1}.jpg`,{type:"image/jpeg"})})}
    foto.forEach(f=>URL.revokeObjectURL(f.url));foto=baru;S.disabled=false;gambarHasil()}
  catch(e){if(u!==urutan)return;catat("Susun",e.message);if(gayaHasil!=="biasa"){gayaHasil="biasa";susun()}}}
function gambarHasil(){$("besar").src=foto[pilihFoto].url;$("besar").classList.remove("tunggu");$("strip").textContent="";if(foto.length>1)foto.forEach((f,i)=>{const b=document.createElement("button"),m=new Image();b.type="button";b.setAttribute("aria-label","Foto "+(i+1));b.setAttribute("aria-pressed",i===pilihFoto);m.src=f.url;m.alt="";b.append(m);b.onclick=()=>{pilihFoto=i;gambarHasil()};$("strip").append(b)});
  $("terakhir").hidden=false;$("terakhir").firstElementChild.src=foto[pilihFoto].url}
$("gayaHasil").onclick=e=>{const b=e.target.closest("button");if(b){gayaHasil=b.dataset.g;susun()}};
let tunda;$("lengkung").oninput=()=>{clearTimeout(tunda);tunda=setTimeout(susun,180)};
$("simpan").onclick=async()=>{const files=foto.map(f=>f.file);try{if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files});return}}catch(e){if(e.name==="AbortError")return}for(const f of foto){const a=document.createElement("a");a.href=f.url;a.download=f.file.name;a.click();await jeda(300)}};
$("ulangi").onclick=()=>{$("hasil").hidden=true;nyala()};
$("terakhir").onclick=()=>{if(!foto.length||sibuk)return;matikan();$("hasil").hidden=false;gambarHasil()};
/* ---------- alur ---------- */
function gagal(j,i){matikan();$("judulSalah").textContent=j;$("isiSalah").textContent=i;$("salah").hidden=false}
$("cobaLagi").onclick=nyala;
document.addEventListener("visibilitychange",()=>{if(document.hidden){if(aliran)matikan()}else if($("hasil").hidden&&$("salah").hidden)nyala()});
addEventListener("beforeunload",e=>{if(!$("hasil").hidden)e.preventDefault()});
nyala().then(()=>{if(/[?&]cek\b/.test(location.search)){$("info").click();periksa()}});
})();
