/* Halaman QR iPadBooth: buka satu kenangan lewat token di fragmen (#token). Tanpa login, tanpa data pribadi. */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{},I=window.BoothInti;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const en=/^en\b/i.test(navigator.language||"");
const G=window.Gerak||{stempel(){},centang(){},toast(){},getar(){},layar(){}};
const T=en?{tidak:"This memory can't be found",tidakIsi:"Check that the QR was scanned completely.",habis:"This memory has expired",
  habisIsi:"Memories are stored for a limited time, then deleted for your privacy.",cabut:"This memory is no longer available",cabutIsi:"Our shop has withdrawn this memory. Ask our crew if you need help.",sinyal:"Your connection dropped. Try again once you are back online.",
  galat:"Couldn't open the memory",cobaLagi:"Try again",foto:"Download photo",video:"Download motion",putar:"Replay",bagikan:"Share",
  disalin:"Link copied",sampai:"Available until",gerak:"Motion Memory",judul:"Your memory",simpan:"Save it before",lama:n=>`Photos are stored for ${n} day${n>1?"s":""}, then deleted automatically. Download yours soon.`,langkah:["Download the photo","Share with friends","Come back for more tea"],ke:"Visit our shop site",privasi:"Anyone with this link can see this memory. Share it only with people you trust."}
 :{tidak:"Kenangan tidak ditemukan",tidakIsi:"Pastikan QR terpindai utuh.",habis:"Kenangan ini sudah kedaluwarsa",
  habisIsi:"Kenangan disimpan terbatas lalu dihapus untuk menjaga privasimu.",cabut:"Kenangan ini sudah tidak tersedia",cabutIsi:"Kenangan ini sudah ditarik oleh toko. Tanya kru kami kalau butuh bantuan.",sinyal:"Sinyalmu putus. Coba lagi saat internet sudah tersambung.",
  galat:"Kenangan gagal dibuka",cobaLagi:"Coba lagi",foto:"Unduh foto",video:"Unduh video gerak",putar:"Putar ulang",bagikan:"Bagikan",
  disalin:"Tautan disalin",sampai:"Tersedia sampai",gerak:"Motion Memory",judul:"Kenanganmu",simpan:"Simpan sebelum",lama:n=>`Foto tersimpan ${n} hari, lalu dihapus otomatis. Segera unduh.`,langkah:["Unduh fotonya","Bagikan ke teman","Mampir lagi, seduh lagi"],ke:"Lihat website toko",privasi:"Siapa pun yang punya tautan ini bisa melihat kenangan ini. Bagikan hanya ke orang yang kamu percaya."};
if(en)document.documentElement.lang="en";

const kosong=(judul,isi,ulang)=>{$("app").innerHTML=`<div class="kosong"><span class="stempel-besar" aria-hidden="true">茶</span><h1>${esc(judul)}</h1>${isi?`<p>${esc(isi)}</p>`:""}
  ${ulang?`<button class="btn" id="ulang">${esc(T.cobaLagi)}</button>`:`<a class="btn ghost" href="../../">${esc(T.ke)}</a>`}</div>`;if(ulang)$("ulang").onclick=muat};

async function muat(){
  const token=decodeURIComponent((location.hash||"").slice(1));
  if(!I.tokenSah(token))return kosong(T.tidak,T.tidakIsi);
  try{
    const sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:Gerak.fetchBatas(20000)}}:{})});
    const {data,error}=await sb.rpc("booth_memory",{p_token:token});if(error)throw error;
    if(data.status==="not_found")return kosong(T.tidak,T.tidakIsi);
    if(data.status==="expired")return kosong(T.habis,T.habisIsi);
    if(data.status!=="ok")return kosong(T.cabut,T.cabutIsi);
    if(data.photo_sig==="r2")data.r2=await BoothR2.kenangan(CFG,token,"tjapduakoi-"+token.slice(0,6)); // berkas di Cloudflare R2
    tampil(data,token,sb);
  }catch(e){console.error(e);kosong(T.galat,/Failed to fetch|NetworkError|Load failed/i.test((e&&e.message)||"")||!navigator.onLine?T.sinyal:"",true)}
}

function tampil(m,token,sb){
  const nama="tjapduakoi-"+token.slice(0,6),u=CFG.supabaseUrl;
  const r=m.r2; // URL sementara dari r2-sign (6 jam); tanpa r2 = berkas lama di Supabase Storage
  const foto=r?r.foto:I.urlBerkas(u,m.photo_path,m.photo_sig),fotoUnduh=r?r.fotoUnduh:I.urlBerkas(u,m.photo_path,m.photo_sig,nama+".jpg");
  const ext=m.motion_path?m.motion_path.split(".").pop():"";
  const video=m.motion_path?(r?r.video:I.urlBerkas(u,m.motion_path,m.motion_sig)):null;
  const videoUnduh=m.motion_path?(r?r.videoUnduh:I.urlBerkas(u,m.motion_path,m.motion_sig,nama+"."+ext)):null;
  const k=m.card;
  $("ajak-acara").hidden=false;$("ajak-member").hidden=false; // ajakan Atelier Dua Kenari hanya di bawah kenangan yang terbuka
  const tgl=I.tglWita(new Date(m.expires_at),en?"en":"id");
  $("app").innerHTML=`<h1>${esc(T.judul)}</h1>
    <p class="meta">${m.theme_name?`<span class="chip-tema">${esc(m.theme_name)}</span>`:""}<span>${esc(T.sampai)} ${esc(tgl)}</span></p>
    ${k?`<p class="asli"><b>✓ ${esc(I.t(en?"en":"id","kartuAsli"))}</b><br>${esc(k.rarity)} · ${esc(k.serial)} · ATK ${esc(k.power)} · DEF ${esc(k.defense)}<br><small>${esc(I.t(en?"en":"id","kenanganIsi"))}</small></p>`:""}
    <figure class="foto"><img id="img" src="${esc(foto)}" alt="${esc(T.judul)}"></figure>
    <ol class="tiga-langkah">${T.langkah.map((x,i)=>`<li><span>${i+1}</span>${esc(x)}</li>`).join("")}</ol>
    <div class="aksi"><a class="btn" href="${esc(fotoUnduh)}" download="${esc(nama)}.jpg">${esc(T.foto)}</a>
      <button class="btn ghost" id="bagi">${esc(T.bagikan)}</button></div>
    ${video?`<h2>✦ ${esc(T.gerak)}</h2><figure class="video"><video id="vid" src="${esc(video)}" playsinline muted autoplay loop preload="metadata" class="${m.mirror?"cermin":""}"></video></figure>
      <div class="aksi"><button class="btn ghost" id="putar">${esc(T.putar)}</button><a class="btn ghost" href="${esc(videoUnduh)}" download="${esc(nama)}.${esc(ext)}">${esc(T.video)}</a></div>`:""}
    <p class="stiker-simpan">${esc(T.simpan)} <b>${esc(tgl)}</b></p>
    <p class="catatan">${esc(T.lama(Math.max(1,Math.round((new Date(m.expires_at)-new Date(m.created_at))/864e5))))}</p>
    <p class="catatan">${esc(T.privasi)}</p>
    <p class="catatan"><button class="btn ghost kecil" id="cabut-tv">${esc(en?"Don't show me on the caravan TV or IG":"Jangan tampilkan saya di TV karavan & IG")}</button></p>`;
  G.layar($("app"));
  document.querySelector(".aksi a[download]").addEventListener("click",()=>G.stempel());
  $("bagi").onclick=async()=>{const url=location.href;
    try{if(navigator.share)await navigator.share({title:"Tjap Dua Koi",url});
      else{await navigator.clipboard.writeText(url);$("bagi").textContent=T.disalin;G.centang()}}catch(e){}};
  $("cabut-tv").onclick=async()=>{const b=$("cabut-tv");b.disabled=true; // UU PDP: tamu mencabut izin TV/IG kapan saja
    try{const {error}=await sb.rpc("booth_izin_tamu",{p_token:token,p_tv:false,p_ig:false});if(error)throw error;b.textContent=en?"Done, you won't be shown":"Beres, kamu tidak ditampilkan";G.centang()}
    catch(e){b.disabled=false;console.error(e)}};
  if(video)$("putar").onclick=()=>{const v=$("vid");v.currentTime=0;v.play().catch(()=>{});G.getar("ketuk")};
}
window.addEventListener("hashchange",muat);
muat();
})();
