/* TV Karavan: putar foto booth yang tamunya memilih "Tampil di TV karavan" (RPC booth_tv, tanpa login).
   Ambil ulang tiap 20 dtk (hanya yang baru), ganti foto tiap 7 dtk, buang foto yang izinnya dicabut.
   ?contoh=1 = mode pratinjau tanpa server. Klik layar = layar penuh. */
(function(){
"use strict";
const $=id=>document.getElementById(id),CFG=window.BOOTH_CONFIG||{},I=window.BoothInti;
const GANTI=7000,AMBIL=20000,contoh=new URLSearchParams(location.search).has("contoh");
let antre=[],ke=0,since=null,lapis=0;
$("tgl").textContent=I.tglWita(new Date(),"id");
const sb=!contoh&&CFG.supabaseUrl&&window.supabase?window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false}}):null;
const url=x=>x.contoh||x.r2url||I.urlBerkas(CFG.supabaseUrl,x.photo_path,x.photo_sig);
const siap=x=>x.contoh||x.photo_sig!=="r2"||x.r2url; // foto R2 tampil setelah URL sementaranya ada
async function ambil(){
  if(contoh){antre=[1,2,3].map(n=>({id:"c"+n,contoh:"../../assets/og-image.jpg"}));return}
  if(!sb)return;
  try{const {data,error}=await sb.rpc("booth_tv",{p_since:since});if(error)throw error;
    since=data.now;const buang=new Set(data.hidden||[]);
    antre=antre.filter(x=>!buang.has(x.id));
    for(const x of data.items||[])if(!antre.some(y=>y.id===x.id))antre.push(x);
    antre=antre.slice(-60);
    const perlu=antre.filter(x=>x.photo_sig==="r2"&&(!x.r2url||Date.now()-x.r2t>5*3600e3)); // URL R2 berlaku 6 jam
    if(perlu.length&&window.BoothR2){const u=await BoothR2.tv(CFG,perlu.map(x=>x.id));for(const x of perlu)if(u[x.id]){x.r2url=u[x.id];x.r2t=Date.now()}}
  }catch(e){console.error(e)} // sinyal putus: tetap putar antrean yang ada
}
function tampil(){
  const daftar=antre.filter(siap),ada=daftar.length>0;$("poster").hidden=!ada;$("kosong").hidden=ada;if(!ada)return;
  ke=ke%daftar.length;const x=daftar[ke++],img=lapis?$("f1"):$("f2"),lama=lapis?$("f2"):$("f1");lapis^=1;
  img.onload=()=>{img.classList.add("on");lama.classList.remove("on")};img.src=url(x);
  $("no").textContent=`Bintang #${ke} malam ini`;
  const n=daftar.length,sisi=n>=3;$("kiri").hidden=$("kanan").hidden=!sisi; // dinding galeri bila foto cukup
  if(sisi){$("pk").src=url(daftar[(ke-2+n)%n]);$("pn").src=url(daftar[ke%n])}
}
document.addEventListener("click",()=>document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{}));
if(navigator.wakeLock)navigator.wakeLock.request("screen").catch(()=>{});
ambil().then(tampil);setInterval(ambil,AMBIL);setInterval(tampil,GANTI);

/* Antrean pesanan (?antrean=1): nomor yang SIAP besar + dipanggil suara, nomor yang sedang dibuat kecil. Hanya nomor (RPC
   pos_antrean_tv, kasir/antrean-tv.sql); tanpa nama pembeli. RPC belum dipasang / sinyal putus = strip disembunyikan. */
if(sb&&new URLSearchParams(location.search).has("antrean")){
  const dipanggil=new Set();let pertama=true;
  const panggil=n=>{try{const u=new SpeechSynthesisUtterance(`Nomor ${n}, pesanan siap`);u.lang="id-ID";speechSynthesis.speak(u)}catch(e){}};
  async function antrean(){try{const {data,error}=await sb.rpc("pos_antrean_tv");if(error)throw error;
      const siap=(data.siap||[]).map(x=>x.nomor),dibuat=data.dibuat||[];
      $("antrean").hidden=!siap.length&&!dibuat.length;
      $("siap-no").textContent=siap.length?siap.join("  ·  "):"-";
      $("dibuat-no").textContent=dibuat.length?"Sedang dibuat: "+dibuat.join(", "):"";
      for(const n of siap)if(!dipanggil.has(n)){dipanggil.add(n);if(!pertama)panggil(n)} // nomor lama saat TV baru dibuka tidak dipanggil
      pertama=false}
    catch(e){$("antrean").hidden=true}}
  antrean();setInterval(antrean,8000)}
})();
