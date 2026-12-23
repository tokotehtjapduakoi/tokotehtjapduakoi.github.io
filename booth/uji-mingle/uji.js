/* Uji mingle · tampilan dua alat. Halaman uji terpisah dari booth: tanpa pembayaran, tanpa login, foto tidak dikirim ke server. */
(function(){
"use strict";
const M=window.MingleSambung,$=i=>document.getElementById(i),app=$("app"),HITUNG=3,LK="uji-mingle";
const simpan=v=>{try{v?localStorage.setItem(LK,JSON.stringify(v)):localStorage.removeItem(LK)}catch(e){}},ambil=()=>{try{const v=JSON.parse(localStorage.getItem(LK));return v&&M.kunciSah(v.kunci)?v:null}catch(e){return null}};
const tunda=ms=>new Promise(ok=>setTimeout(ok,Math.max(0,ms))),koma=(n,d)=>Number(n).toLocaleString("id-ID",{maximumFractionDigits:d==null?1:d});
const lupa=()=>{simpan(null);location.replace(location.pathname)};
let S=null,aliran=null;

const minta=pilih=>navigator.mediaDevices.getUserMedia({audio:false,video:{...pilih,width:{ideal:1920},height:{ideal:1440},frameRate:{ideal:30}}});
let lensa=null; // {arah, mode:"lebar"|"standar", pilihan} kamera alat ini
async function pasangAliran(pilih){tutupKamera();aliran=await minta(pilih);const t=aliran.getVideoTracks()[0];
  t.onended=()=>{if(aliran&&aliran.getVideoTracks()[0]===t)gangguan("Kameranya berhenti. Nyalakan lagi.")};await S.video(t);return t}
const zoomKe=(t,n)=>t.applyConstraints({advanced:[{zoom:n}]});
async function bukaKamera(arah){const t=await pasangAliran({facingMode:{ideal:arah}});
  const semua=(await navigator.mediaDevices.enumerateDevices().catch(()=>[])).filter(d=>d.kind==="videoinput"),z=t.getCapabilities?t.getCapabilities().zoom:null,ultra=M.cariUltra(semua,arah),p=M.lensa(z,ultra);
  lensa={arah,pilihan:p,mode:p&&!p.angka?"lebar":"standar",ultra:ultra&&ultra.deviceId};
  if(p&&p.cara==="zoom")await zoomKe(t,p[lensa.mode]).catch(()=>{});
  return aliran}
async function pilihLensa(mode){const p=lensa&&lensa.pilihan;if(!p||mode===lensa.mode||(mode!=="lebar"&&mode!=="standar"))return aliran;
  if(p.cara==="zoom")await zoomKe(aliran.getVideoTracks()[0],p[mode]);
  else try{await pasangAliran(mode==="lebar"?{deviceId:{exact:lensa.ultra}}:{facingMode:{ideal:lensa.arah}})}
    catch(e){await pasangAliran({facingMode:{ideal:lensa.arah}});lensa.mode="standar";throw e}
  lensa.mode=mode;return aliran}
const lensaRingkas=()=>lensa&&lensa.pilihan?{mode:lensa.mode,lebar:lensa.pilihan.lebar,standar:lensa.pilihan.standar,angka:lensa.pilihan.angka}:null;
function tutupKamera(){if(aliran){const a=aliran;aliran=null;for(const t of a.getTracks()){t.onended=null;t.stop()}}}
let gangguan=()=>{};
const putar=async(v,s)=>{v.srcObject=s;v.muted=true;await v.play().catch(()=>{})};
async function jaga(){try{if(navigator.wakeLock)await navigator.wakeLock.request("screen")}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")jaga()});

/* Foto penuh dari kamera kalau browsernya bisa; kalau tidak, gambar video saat itu. */
// cermin = hasil sama arahnya dengan yang dilihat tamu di iPad (aturan yang sama dengan kamera depan di booth).
const salin=(sumber,w,h,cermin)=>{const c=document.createElement("canvas"),x=c.getContext("2d");c.width=w;c.height=h;if(cermin){x.translate(w,0);x.scale(-1,1)}x.drawImage(sumber,0,0);return new Promise(ok=>c.toBlob(ok,"image/jpeg",.92))};
async function jepret(video,cermin){const t=aliran&&aliran.getVideoTracks()[0];if(!t)throw new Error("Kamera belum menyala");
  let cara="gambar video",blob=null;
  if(window.ImageCapture)try{const b=await Promise.race([new ImageCapture(t).takePhoto(),tunda(2500)]);if(b&&b.size>10000){const i=await createImageBitmap(b);blob=await salin(i,i.width,i.height,cermin);if(blob){cara="foto penuh";return{blob,cara,w:i.width,h:i.height}}}}catch(e){}
  if(!video.videoWidth)throw new Error("Kamera belum memberi gambar");
  const w=video.videoWidth,h=video.videoHeight;blob=await salin(video,w,h,cermin);
  if(!blob)throw new Error("Foto gagal dibuat");return{blob,cara,w,h}}
// Hitung mundur menuju satu waktu yang sama di dua alat (jam alat ini).
async function mundur(pada,el){for(;;){const sisa=pada-Date.now();if(sisa<=0)break;el.textContent=String(Math.min(HITUNG,Math.ceil(sisa/1000)));await tunda(Math.min(40,sisa))}el.textContent=""}
const kilat=()=>{const k=$("kilat");k.classList.remove("on");void k.offsetWidth;k.classList.add("on")};

/* ---------- iPad: layar tamu ---------- */
function tamu(kunci){
  let urlFoto=null,sumber="iphone",jauh=null,lepasSejak=0,ukur=null,tutupHasil=0;
  const layarQr=()=>{const u=new URL(location.pathname,location.href);u.hash=kunci;const q=window.qrcode(0,"M");q.addData(u.href);q.make();
    app.innerHTML=`<div class="pasang"><div class="qr" id="qr" role="img" aria-label="QR untuk dipindai iPhone"></div><div><h1>Pindai pakai iPhone</h1>
      <ol><li>Buka Kamera di iPhone.</li><li>Arahkan ke QR ini, lalu ketuk tautannya.</li><li>Ketuk "Nyalakan kamera" di iPhone.</li></ol>
      <p class="redup">iPad ini jadi layar tamu. Fotonya cuma lewat di dua alat ini, tidak disimpan ke server.</p><p class="redup" id="net" role="status"></p><button type="button" class="polos" id="baru">Buat QR baru</button></div></div>`;
    $("qr").innerHTML=q.createSvgTag({cellSize:6,margin:0,scalable:true});$("baru").onclick=lupa};
  const layarTamu=()=>{app.innerHTML=`<div class="tamu" id="tamu"><video id="vid" class="cermin" playsinline muted autoplay></video><canvas id="beku" class="cermin" hidden></canvas><img id="hasil" alt="Hasil foto kalian" hidden>
      <div class="sapa" id="sapa"><h1>Sebentar ya, kameranya lagi disiapkan</h1></div><p class="ukuran" id="ukuran" hidden>Lagi mengukur, sebentar ya</p><div class="angka" id="hit" aria-live="off"></div><div class="kilat" id="kilat"></div>
      <div class="kru" id="kru" hidden><button type="button" class="utama" id="sendiri">Pakai kamera iPad</button><button type="button" id="penuh">Layar penuh</button><button type="button" id="ulangpasang">Pasangkan ulang</button><button type="button" id="tutupkru">Tutup</button></div></div>`;
    const v=$("vid"),t=$("tamu");v.onplaying=()=>{if(!v.videoWidth)return;$("sapa").hidden=true;$("beku").hidden=true};v.onresize=v.onplaying;
    let h=null;t.addEventListener("pointerdown",()=>{v.play().catch(()=>{});h=setTimeout(()=>{$("kru").hidden=false},1500)});for(const e of ["pointerup","pointercancel"])t.addEventListener(e,()=>clearTimeout(h));t.addEventListener("contextmenu",e=>e.preventDefault());
    $("tutupkru").onclick=()=>{$("kru").hidden=true};$("ulangpasang").onclick=lupa;$("penuh").onclick=()=>{$("kru").hidden=true;const d=document.documentElement;(d.requestFullscreen||d.webkitRequestFullscreen||(()=>{})).call(d)};
    $("sendiri").onclick=async()=>{$("kru").hidden=true;await pakaiSini();await fotoSendiri()};
    if(jauh&&sumber==="iphone")putar(v,jauh)};
  const pakaiSini=async()=>{sumber="ipad";const a=await bukaKamera("user");await putar($("vid"),a);$("sapa").hidden=true;$("beku").hidden=true};
  const tunjuk=b=>{if(urlFoto)URL.revokeObjectURL(urlFoto);urlFoto=URL.createObjectURL(b);const i=$("hasil");i.src=urlFoto;i.hidden=false;clearTimeout(tutupHasil);tutupHasil=setTimeout(()=>{i.hidden=true},6000)};
  const ambilDiSini=async(pada,cermin=true)=>{$("hasil").hidden=true;await mundur(pada,$("hit"));kilat();const f=await jepret($("vid"),cermin);tunjuk(f.blob);const t0=Date.now();S.foto(f.blob,{cara:f.cara,w:f.w,h:f.h,t:t0}).then(()=>{});return f};
  const fotoSendiri=async()=>{if(!S.ada)await ambilDiSini(Date.now()+HITUNG*1000)};
  const beku=()=>{const v=$("vid"),c=$("beku");if(!v||!v.videoWidth||sumber!=="iphone")return;c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d").drawImage(v,0,0);c.hidden=false}; // sambungan putus: tamu tetap melihat gambar terakhir, bukan layar hitam
  function mulaiUkur(){const v=$("vid"),c=document.createElement("canvas");c.width=c.height=8;const x=c.getContext("2d",{willReadFrequently:true}),u=ukur={lihat:[],kedip:[],stop:false};let lama=null;$("ukuran").hidden=false;
    
    const lihat=()=>{if(u.stop)return;const kini=Date.now();try{x.drawImage(v,0,0,8,8);const p=x.getImageData(4,4,1,1).data[0],w=p>170?true:p<85?false:lama;if(w!==lama){lama=w;u.lihat.push({putih:w,t:kini})}}catch(e){}lagi()};
    const lagi=()=>v.requestVideoFrameCallback?v.requestVideoFrameCallback(lihat):setTimeout(lihat,8);lagi()}
  const pesan=async m=>{
    if(m.j==="jepret"){const pada=S.jam.keSini(Number(m.t));if(!(pada-Date.now()<10000))return;
      if(sumber==="ipad"){try{await ambilDiSini(pada,m.cermin!==false)}catch(e){S.bilang({j:"gagal",pesan:"iPad: "+(e.message||e)})}}else{$("hasil").hidden=true;await mundur(pada,$("hit"));kilat()}}
    else if(m.j==="lanjut")$("hasil").hidden=true;
    else if(m.j==="sumber"){try{if(m.v==="ipad")await pakaiSini();else{sumber="iphone";tutupKamera();await S.video(null);if(jauh)await putar($("vid"),jauh)}S.bilang({j:"sumberok",v:sumber,lensa:sumber==="ipad"?lensaRingkas():null})}catch(e){sumber="iphone";if(jauh)putar($("vid"),jauh);S.bilang({j:"gagal",pesan:"Kamera iPad belum diizinkan. Ketuk Izinkan di iPad, lalu coba lagi."})}}
    else if(m.j==="lensa"&&sumber==="ipad"){try{await putar($("vid"),await pilihLensa(m.v))}catch(e){if(aliran)await putar($("vid"),aliran);S.bilang({j:"gagal",pesan:"Lebar kamera iPad tidak bisa diganti."})}S.bilang({j:"lensaok",lensa:lensaRingkas()})}
    else if(m.j==="ukur")mulaiUkur();else if(m.j==="kedip"&&ukur)ukur.kedip.push({putih:!!m.putih,t:S.jam.keSini(Number(m.t))});
    else if(m.j==="ukurselesai"&&ukur){await tunda(700);ukur.stop=true;const d=M.cocokkan(ukur.kedip,ukur.lihat);S.bilang({j:"hasilukur",ms:M.median(d),n:d.length,dari:ukur.kedip.length});ukur=null;$("ukuran").hidden=true}};
  const siapkan=()=>{if(!$("tamu"))layarTamu()}; // foto yang menunggu bisa tiba sebelum status "tersambung"
  layarQr();
  S=M.buat({kunci,pemotret:false,pesan:m=>{siapkan();pesan(m)},internet:ok=>{const n=$("net");if(n)n.textContent=ok?"Siap dipindai.":"Belum ada internet. Cek sambungan iPad."},
    video:s=>{jauh=s;if($("tamu")&&sumber==="iphone")putar($("vid"),s)},foto:(m,b)=>{siapkan();tunjuk(b)},
    status:ada=>{if(ada){lepasSejak=0;simpan({kunci,peran:"tamu"});siapkan();$("kru").hidden=true;if(sumber==="ipad")S.bilang({j:"sumberok",v:"ipad",lensa:lensaRingkas()});jaga()}else{lepasSejak=Date.now();beku()}}});
  setInterval(()=>{if(lepasSejak&&Date.now()-lepasSejak>10000&&$("kru")&&sumber==="iphone"){lepasSejak=0;$("kru").hidden=false}},1000);
}

/* ---------- iPhone: layar pemotret ---------- */
function pemotret(kunci){
  const H={telat:null,telatN:"",foto:null,kirim:null,jalur:null};let sumber="iphone",sibuk=false,jauh=null,terakhir=null,nyala=false,tungguUkur=null,lensaIpad=null,cermin=true;
  app.innerHTML=`<div class="potret"><div class="stat"><span id="sam" role="status">Mencari iPad…</span><span id="mutu"></span></div>
    <div class="bidik" id="bidik"><video id="vid" playsinline muted autoplay></video><img id="hasil" alt="Foto terakhir" hidden><div class="angka" id="hit"></div><div class="kilat" id="kilat"></div><div class="lensa" id="lensa" role="radiogroup" aria-label="Lebar kamera" hidden></div></div>
    <button type="button" class="utama" id="nyala">Nyalakan kamera</button><button type="button" class="rana" id="rana" aria-label="Ambil foto" hidden></button>
    <div class="baris" id="sesudah" hidden><button type="button" id="ke-foto">Simpan ke Foto</button><button type="button" class="utama" id="lanjut">Lanjut</button></div>
    <p id="ket" role="status" class="redup">Hidupkan mode Fokus supaya telepon masuk tidak mematikan kamera.</p>
    <div class="penuh"><h2 id="lb-sumber">Kamera yang memotret</h2><div class="pilih" role="radiogroup" aria-labelledby="lb-sumber" style="margin-top:8px"><button type="button" role="radio" data-sumber="iphone" aria-checked="true" disabled>iPhone</button><button type="button" role="radio" data-sumber="ipad" aria-checked="false" disabled>iPad</button></div></div>
    <div class="penuh"><h2 id="lb-cermin">Arah hasil foto</h2><div class="pilih" role="radiogroup" aria-labelledby="lb-cermin" style="margin-top:8px"><button type="button" role="radio" data-cermin="1" aria-checked="true">Cermin</button><button type="button" role="radio" data-cermin="" aria-checked="false">Asli</button></div><p class="redup" style="margin-top:8px">Cermin sama dengan yang dilihat tamu di iPad. Asli membuat tulisan di baju tetap terbaca.</p></div>
    <div class="penuh"><table><caption>Hasil uji</caption><tbody id="angka"></tbody></table></div>
    <div class="baris penuh"><button type="button" id="ukur">Ukur telat</button><button type="button" id="salin">Salin hasil</button></div><button type="button" class="polos penuh" id="lupa">Lupakan iPad ini</button></div>`;
  const ket=(t,salah)=>{$("ket").textContent=t;$("ket").className=salah?"salah":"redup"};gangguan=t=>{nyala=false;ket(t,true);$("nyala").hidden=false;$("rana").hidden=true};
  const barisHasil=()=>[["Saat ini",(S.ada?"tersambung":"terputus")+", kamera "+(nyala?"nyala":"mati")],["Telat gambar di iPad",H.telat==null?"belum diukur":koma(H.telat,0)+" ms"+H.telatN],["Putus",S.putus+" kali"],["Lama tersambung",S.lama?koma(S.lama/60000)+" menit":"belum pernah"],
    ["Jalur",H.jalur&&H.jalur.langsung!=null?H.jalur.langsung?"langsung antar alat":"lewat internet":"tidak terbaca"],["Gambar langsung",H.jalur&&H.jalur.lebar?`${H.jalur.lebar}×${H.jalur.tinggi}`+(H.jalur.fps?`, ${koma(H.jalur.fps,0)} gambar/detik`:""):"-"],
    ["Lebar kamera iPhone",!lensa?"-":!lensa.pilihan?"tidak bisa diatur":lensa.pilihan.angka?`bisa 0,5× (${lensa.pilihan.cara==="zoom"?"zoom":"kamera terpisah"})`:"tanpa 0,5×"],["Lebar kamera iPad",lensaIpad===null?"-":!lensaIpad?"tidak bisa diatur":lensaIpad.angka?"bisa 0,5×":"tanpa 0,5×"],["Foto terakhir",H.foto||"-"],["Foto sampai di alat satunya",H.kirim==null?"-":koma(H.kirim/1000)+" detik"],["Foto belum terkirim",String(S.antre)]];
  const gambarLensa=()=>{const l=sumber==="ipad"?lensaIpad:lensaRingkas(),k=$("lensa");k.hidden=!l||!nyala||!$("hasil").hidden;if(!l)return;const kunci=JSON.stringify([l,sibuk]);if(k.dataset.kunci===kunci)return;k.dataset.kunci=kunci;const fokus=k.contains(document.activeElement);k.textContent="";
    for(const m of ["lebar","standar"]){const b=document.createElement("button");b.type="button";b.setAttribute("role","radio");b.setAttribute("aria-checked",String(l.mode===m));b.dataset.lensa=m;b.disabled=sibuk;b.textContent=l.angka?koma(l[m])+"×":m==="lebar"?"Lebar":"Standar";b.onclick=()=>gantiLensa(m);k.append(b);if(fokus&&l.mode===m)b.focus()}};
  async function gantiLensa(m){if(sibuk)return;if(sumber==="ipad"){S.bilang({j:"lensa",v:m});return}
    sibuk=true;segar();try{await putar($("vid"),await pilihLensa(m));ket("")}catch(e){if(aliran)await putar($("vid"),aliran);ket("Lebar kamera tidak bisa diganti.",true)}finally{sibuk=false;segar()}}
  const segar=()=>{gambarLensa();const b=$("angka");b.textContent="";for(const [k,v] of barisHasil()){const r=b.insertRow(),h=document.createElement("th");h.scope="row";h.textContent=k;r.append(h);r.insertCell().textContent=v}
    const ok=S.ada&&nyala&&!sibuk;$("ukur").disabled=sibuk;document.querySelectorAll("[data-sumber]").forEach(x=>{x.disabled=!ok;x.setAttribute("aria-checked",String(x.dataset.sumber===sumber))});$("rana").disabled=sibuk||(sumber==="ipad"&&!S.ada)};
  const catatFoto=f=>{H.kirim=null;H.foto=`${f.w}×${f.h}, ${koma(f.blob.size/1e6)} MB, ${f.cara}`;terakhir=f.blob;const i=$("hasil");if(i.src)URL.revokeObjectURL(i.src);i.src=URL.createObjectURL(f.blob);i.hidden=false;$("rana").hidden=true;$("sesudah").hidden=false};
  $("nyala").onclick=async()=>{$("nyala").disabled=true;try{await putar($("vid"),await bukaKamera("environment"));nyala=true;$("nyala").hidden=true;$("rana").hidden=false;jaga();ket(S.ada?"iPad sudah menampilkan gambar ini ke tamu.":"Kamera nyala. Menunggu iPad.")}
    catch(e){ket(e&&e.name==="NotAllowedError"?"Kamera belum diizinkan. Buka Pengaturan iPhone, Safari, Kamera, lalu pilih Izinkan.":"Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.",true)}finally{$("nyala").disabled=false;segar()}};
  $("rana").onclick=async()=>{if(sibuk)return;sibuk=true;segar();const pada=Date.now()+HITUNG*1000;S.bilang({j:"jepret",t:pada,cermin});
    try{await mundur(pada,$("hit"));kilat();if(sumber==="iphone"){const f=await jepret($("vid"),cermin);catatFoto(f);const t0=Date.now();ket(S.ada?"Mengirim foto ke iPad…":"iPad terputus. Foto aman di sini, dikirim begitu tersambung.");S.foto(f.blob,{w:f.w,h:f.h}).then(()=>{H.kirim=Date.now()-t0;ket("Foto sudah tampil di iPad.");segar()})}else ket("Menunggu foto dari iPad…")}
    catch(e){ket("Foto gagal: "+(e.message||e)+". Coba lagi.",true)}finally{sibuk=false;segar()}};
  $("lanjut").onclick=()=>{$("hasil").hidden=true;$("sesudah").hidden=true;$("rana").hidden=false;S.bilang({j:"lanjut"});ket("");segar()};
  $("ke-foto").onclick=async()=>{const f=new File([terakhir],"uji-mingle.jpg",{type:"image/jpeg"});try{if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f]});else{const a=document.createElement("a");a.href=$("hasil").src;a.download=f.name;a.click()}}catch(e){if(e.name!=="AbortError")ket("Foto belum tersimpan. Coba lagi.",true)}};
  document.querySelectorAll("[data-sumber]").forEach(b=>b.onclick=async()=>{const v=b.dataset.sumber;if(v===sumber||sibuk)return;sibuk=true;segar();ket(v==="ipad"?"Lihat iPad, ketuk Izinkan kalau diminta.":"Pindah ke kamera iPhone…");
    if(v==="iphone"){try{sumber="iphone";await putar($("vid"),await bukaKamera("environment"))}catch(e){ket("Kamera iPhone tidak bisa dibuka.",true)}}S.bilang({j:"sumber",v});sibuk=false;segar()});
  // Ukur telat: kamera diganti sebentar dengan layar hitam-putih yang waktunya diketahui, lalu iPad melaporkan kapan warnanya berubah.
  $("ukur").onclick=async()=>{if(sibuk)return;const belum=!S.ada?"iPad belum tersambung. Tunggu tulisan \"iPad tersambung\" di atas.":!nyala?"Nyalakan kamera dulu.":sumber==="ipad"?"Pindah ke kamera iPhone dulu untuk mengukur.":"";if(belum){ket(belum,true);return}sibuk=true;segar();ket("Mengukur, sekitar 10 detik…");const c=document.createElement("canvas");c.width=640;c.height=480;const x=c.getContext("2d");let putih=false,jalan=true;
    const gambar=()=>{if(!jalan)return;x.fillStyle=putih?"#fff":"#000";x.fillRect(0,0,640,480);requestAnimationFrame(gambar)};gambar();
    try{const t=c.captureStream(30).getVideoTracks()[0];S.bilang({j:"ukur"});await S.video(t);await tunda(1500);for(let i=0;i<10&&S.ada;i++){putih=!putih;S.bilang({j:"kedip",putih,t:Date.now()});await tunda(700)}
      const h=new Promise(ok=>{tungguUkur=ok});S.bilang({j:"ukurselesai"});const r=await Promise.race([h,tunda(4000)]);
      if(r&&r.n>=5){H.telat=r.ms;H.telatN=` (${r.n} dari ${r.dari} kali)`;ket(`Telatnya ${koma(r.ms,0)} ms, belum termasuk waktu kamera dan layar.`)}else ket("Pengukuran gagal, sambungannya terlalu tersendat. Coba lagi.",true);t.stop()}
    catch(e){ket("Pengukuran gagal. Coba lagi.",true)}finally{jalan=false;tungguUkur=null;if(aliran)await S.video(aliran.getVideoTracks()[0]);sibuk=false;segar()}};
  document.querySelectorAll("[data-cermin]").forEach(b=>b.onclick=()=>{cermin=!!b.dataset.cermin;document.querySelectorAll("[data-cermin]").forEach(x=>x.setAttribute("aria-checked",String(!!x.dataset.cermin===cermin)))});
  $("salin").onclick=async()=>{const t="Uji mingle\n"+barisHasil().map(([k,v])=>k+": "+v).join("\n")+"\nAlat: "+navigator.userAgent;try{await navigator.clipboard.writeText(t);ket("Hasil disalin. Tempel di chat.")}catch(e){ket("Tidak bisa menyalin. Kirim foto layar saja.",true)}};
  $("lupa").onclick=lupa;
  const terimaLensa=l=>{lensaIpad=l&&typeof l==="object"&&(l.mode==="lebar"||l.mode==="standar")?{mode:l.mode,lebar:Number(l.lebar)||0,standar:Number(l.standar)||0,angka:!!l.angka}:false};
  S=M.buat({kunci,pemotret:true,internet:()=>{},video:s=>{jauh=s;if(sumber==="ipad")putar($("vid"),s)},
    foto:(m,b)=>{catatFoto({w:Number(m.w)||0,h:Number(m.h)||0,cara:m.cara==="foto penuh"?"foto penuh":"gambar video",blob:b});H.kirim=Math.max(0,Date.now()-S.jam.keSini(Number(m.t)));ket("Foto dari iPad sudah masuk.");segar()},
    pesan:m=>{if(m.j==="sumberok"){sumber=m.v==="ipad"?"ipad":"iphone";if(sumber==="ipad"){terimaLensa(m.lensa);tutupKamera();S.video(null);if(jauh)putar($("vid"),jauh);nyala=true;$("nyala").hidden=true;$("rana").hidden=!$("sesudah").hidden}ket(sumber==="ipad"?"Sekarang kamera iPad yang memotret.":"Sekarang kamera iPhone yang memotret.");segar()}
      else if(m.j==="lensaok"){terimaLensa(m.lensa);segar()}
      else if(m.j==="hasilukur"&&tungguUkur)tungguUkur({ms:Number(m.ms),n:Number(m.n)||0,dari:Number(m.dari)||0});else if(m.j==="gagal")ket(String(m.pesan).slice(0,160),true)},
    status:ada=>{$("sam").textContent=ada?"iPad tersambung":"iPad terputus, menyambung lagi…";$("sam").className=ada?"":"salah";if(ada){simpan({kunci,peran:"pemotret"})}segar()}});
  let sepi=0;segar();setInterval(async()=>{if(S.ada||!nyala)sepi=0;else if(++sepi===10)ket("Belum ketemu iPad. Pastikan iPad tersambung ke hotspot iPhone ini, atau dua-duanya di Wi-Fi yang sama.",true);
    if(S.ada){const j=await S.jalur().catch(e=>{console.warn("jalur",e);return null});if(j)H.jalur=j};const b=S.jam.bolakBalik;$("mutu").textContent=S.ada&&b!=null?koma(b,0)+" ms":"";if(!sibuk)segar()},2000);
}

if(!window.RTCPeerConnection||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){app.innerHTML='<p class="tengah">Browser ini belum bisa. Buka dengan Safari di iPad atau iPhone.</p>';return}
const dariQr=location.hash.slice(1),lama=ambil();
if(M.kunciSah(dariQr)){simpan({kunci:dariQr,peran:"pemotret"});history.replaceState(null,"",location.pathname);pemotret(dariQr)}
else if(lama&&lama.peran==="pemotret")pemotret(lama.kunci);
else{const k=lama?lama.kunci:M.acak(16);simpan({kunci:k,peran:"tamu"});tamu(k)}
})();
