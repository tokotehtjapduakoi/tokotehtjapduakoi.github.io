/* Halaman QR iPadBooth: buka satu kenangan lewat token di fragmen (#token). Tanpa login, tanpa data pribadi. */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{},I=window.BoothInti;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const en=/^en\b/i.test(navigator.language||"");
const T=en?{tidak:"This memory can't be found",tidakIsi:"Check that the QR was scanned completely.",habis:"This memory has expired",
  habisIsi:"Memories are stored for a limited time, then deleted for your privacy.",cabut:"This memory is no longer available",
  galat:"Couldn't open the memory",cobaLagi:"Try again",foto:"Download photo",video:"Download motion",putar:"Replay",bagikan:"Share",
  disalin:"Link copied",sampai:"Available until",gerak:"Motion Memory",judul:"Your memory",privasi:"Anyone with this link can see this memory. Share it only with people you trust."}
 :{tidak:"Kenangan tidak ditemukan",tidakIsi:"Pastikan QR terpindai utuh.",habis:"Kenangan ini sudah kedaluwarsa",
  habisIsi:"Kenangan disimpan terbatas lalu dihapus untuk menjaga privasimu.",cabut:"Kenangan ini sudah tidak tersedia",
  galat:"Kenangan gagal dibuka",cobaLagi:"Coba lagi",foto:"Unduh foto",video:"Unduh video gerak",putar:"Putar ulang",bagikan:"Bagikan",
  disalin:"Tautan disalin",sampai:"Tersedia sampai",gerak:"Motion Memory",judul:"Kenanganmu",privasi:"Siapa pun yang punya tautan ini bisa melihat kenangan ini. Bagikan hanya ke orang yang kamu percaya."};
if(en)document.documentElement.lang="en";

const kosong=(judul,isi,ulang)=>{$("app").innerHTML=`<div class="kosong"><h1>${esc(judul)}</h1>${isi?`<p>${esc(isi)}</p>`:""}
  ${ulang?`<button class="btn" id="ulang">${esc(T.cobaLagi)}</button>`:""}</div>`;if(ulang)$("ulang").onclick=muat};

async function muat(){
  const token=decodeURIComponent((location.hash||"").slice(1));
  if(!I.tokenSah(token))return kosong(T.tidak,T.tidakIsi);
  try{
    const sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await sb.rpc("booth_memory",{p_token:token});if(error)throw error;
    if(data.status==="not_found")return kosong(T.tidak,T.tidakIsi);
    if(data.status==="expired")return kosong(T.habis,T.habisIsi);
    if(data.status!=="ok")return kosong(T.cabut,T.habisIsi);
    tampil(data,token);
  }catch(e){kosong(T.galat,(e&&e.message)||"",true)}
}

function tampil(m,token){
  const nama="tjapduakoi-"+token.slice(0,6),u=CFG.supabaseUrl;
  const foto=I.urlBerkas(u,m.photo_path,m.photo_sig),fotoUnduh=I.urlBerkas(u,m.photo_path,m.photo_sig,nama+".jpg");
  const ext=m.motion_path?m.motion_path.split(".").pop():"";
  const video=m.motion_path?I.urlBerkas(u,m.motion_path,m.motion_sig):null;
  const videoUnduh=m.motion_path?I.urlBerkas(u,m.motion_path,m.motion_sig,nama+"."+ext):null;
  const k=m.card;
  $("ajak-acara").hidden=false;$("ajak-member").hidden=false; // ajakan Atelier Dua Kenari hanya di bawah kenangan yang terbuka
  $("app").innerHTML=`<h1>${esc(T.judul)}</h1>
    <p class="meta">${esc(m.theme_name||"")} · ${esc(T.sampai)} ${esc(I.tglWita(new Date(m.expires_at),en?"en":"id"))}</p>
    ${k?`<p class="asli"><b>✓ ${esc(I.t(en?"en":"id","kartuAsli"))}</b><br>${esc(k.rarity)} · ${esc(k.serial)} · ATK ${esc(k.power)} · DEF ${esc(k.defense)}<br><small>${esc(I.t(en?"en":"id","kenanganIsi"))}</small></p>`:""}
    <figure class="foto"><img id="img" src="${esc(foto)}" alt="${esc(T.judul)}"></figure>
    <div class="aksi"><a class="btn" href="${esc(fotoUnduh)}" download="${esc(nama)}.jpg">${esc(T.foto)}</a>
      <button class="btn ghost" id="bagi">${esc(T.bagikan)}</button></div>
    ${video?`<h2>✦ ${esc(T.gerak)}</h2><figure class="video"><video id="vid" src="${esc(video)}" playsinline muted autoplay loop preload="metadata" class="${m.mirror?"cermin":""}"></video></figure>
      <div class="aksi"><button class="btn ghost" id="putar">${esc(T.putar)}</button><a class="btn ghost" href="${esc(videoUnduh)}" download="${esc(nama)}.${esc(ext)}">${esc(T.video)}</a></div>`:""}
    <p class="catatan">${esc(T.privasi)}</p>`;
  $("bagi").onclick=async()=>{const url=location.href;
    try{if(navigator.share)await navigator.share({title:"Tjap Dua Koi",url});
      else{await navigator.clipboard.writeText(url);$("bagi").textContent=T.disalin}}catch(e){}};
  if(video)$("putar").onclick=()=>{const v=$("vid");v.currentTime=0;v.play().catch(()=>{})};
}
window.addEventListener("hashchange",muat);
muat();
})();
