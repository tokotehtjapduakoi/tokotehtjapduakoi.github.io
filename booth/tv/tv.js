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
const url=x=>x.contoh||I.urlBerkas(CFG.supabaseUrl,x.photo_path,x.photo_sig);
async function ambil(){
  if(contoh){antre=[1,2,3].map(n=>({id:"c"+n,contoh:"../../assets/og-image.jpg"}));return}
  if(!sb)return;
  try{const {data,error}=await sb.rpc("booth_tv",{p_since:since});if(error)throw error;
    since=data.now;const buang=new Set(data.hidden||[]);
    antre=antre.filter(x=>!buang.has(x.id));
    for(const x of data.items||[])if(!antre.some(y=>y.id===x.id))antre.push(x);
    antre=antre.slice(-60);
  }catch(e){console.error(e)} // sinyal putus: tetap putar antrean yang ada
}
function tampil(){
  const ada=antre.length>0;$("poster").hidden=!ada;$("kosong").hidden=ada;if(!ada)return;
  ke=ke%antre.length;const x=antre[ke++],img=lapis?$("f1"):$("f2"),lama=lapis?$("f2"):$("f1");lapis^=1;
  img.onload=()=>{img.classList.add("on");lama.classList.remove("on")};img.src=url(x);
  $("no").textContent=`Bintang #${ke} malam ini`;
  const n=antre.length,sisi=n>=3;$("kiri").hidden=$("kanan").hidden=!sisi; // dinding galeri bila foto cukup
  if(sisi){$("pk").src=url(antre[(ke-2+n)%n]);$("pn").src=url(antre[ke%n])}
}
document.addEventListener("click",()=>document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{}));
if(navigator.wakeLock)navigator.wakeLock.request("screen").catch(()=>{});
ambil().then(tampil);setInterval(ambil,AMBIL);setInterval(tampil,GANTI);
})();
