/* Halaman QR iPadBooth: buka satu kenangan lewat token di fragmen (#token). Tanpa login, tanpa data pribadi. */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{},I=window.BoothInti;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* Bahasa ikut pilihan tamu di booth (?lang=en), bukan bahasa HP: banyak HP pelanggan berbahasa Inggris. */
const en=/(^|[?&])lang=en\b/i.test(location.search||"");
/* Tautan cabut izin hanya untuk tamu yang mengizinkan tampil di TV/IG (?tampil=1 dari QR booth). */
const tampilTv=/(^|[?&])tampil=1\b/.test(location.search||"");
const G=window.Gerak||{stempel(){},centang(){},toast(){},getar(){},layar(){}};
const T=en?{tunggu:"Your photo is on its way",tungguIsi:"Just taken? The booth is still sending it. This page checks again by itself.",tidak:"This memory can't be found",tidakIsi:"Check that the QR was scanned completely.",habis:"This memory has expired",
  habisIsi:"Memories are stored for a limited time, then deleted for your privacy.",tutup:"Photo pages are closed for a moment",tutupIsi:"Your photo is still stored. Open this page again later, or ask our crew.",cabut:"This memory is no longer available",cabutIsi:"Our shop has withdrawn this memory. Ask our crew if you need help.",sinyal:"Your connection dropped. Try again once you are back online.",
  galat:"Couldn't open the memory",cobaLagi:"Try again",fotoGagal:"The photo hasn't loaded yet.",foto:"Download photo",video:"Download video",putar:"Replay",bagikan:"Share link",lain:"More options",
  disalin:"Link copied",sampai:"Available until",gerak:"Motion Memory",judul:"Your memory",notaJudul:"Save your photo",notaVideo:"Save your video",brsFoto:"Photo",brsVideo:"Video",sampaiTgl:"until",ke:"Visit our shop site",hidup:"Your photo, moving",fotonya:"Your photo",rekam:"Record & share",merekam:n=>`Recording… ${n}`,rekamOk:"Saved. Post it and tag @tokoteh.tjapduakoi",rekamGagal:"Couldn't record on this phone. Download the motion video instead.",
  emJudul:"Send it to your email",emIsi:"Handy if you lose this page. We only use the address to send this photo.",emLampir:"Sent, with the photo file attached. Check your inbox, then the spam folder if it isn't there.",emAlamat:"Email address",emKirim:"Send",emTebak:"Did you mean",emSalah:"That email looks incomplete. Example: name@gmail.com",emJalan:"Sending your photo. This can take up to a minute, so keep this page open.",emRagu:"Your photo may already be on its way, but this phone didn't get the reply. Check your inbox and spam folder in 2 minutes. Nothing there? Send it again.",emOk:"Sent. Check your inbox, then the spam folder if it isn't there.",emBatas:"This photo can't be emailed any more. Please download it here.",emGagal:"Not sent yet. Check your connection and try again.",
  judulRekam:"A memory at Tjap Dua Koi",fotoHabis:"The photo has been deleted automatically. Your motion video is kept until",privasi:"After that, the files are deleted. Anyone with this link can open this page, so share it with people you trust."}
 :{tunggu:"Fotonya masih di jalan",tungguIsi:"Baru difoto? Booth-nya masih mengirim. Halaman ini cek lagi sendiri.",tidak:"Kenangan tidak ditemukan",tidakIsi:"Pastikan QR terpindai utuh.",habis:"Kenangan ini sudah kedaluwarsa",
  habisIsi:"Kenangan disimpan terbatas lalu dihapus untuk menjaga privasi kalian.",tutup:"Halaman foto ditutup sebentar",tutupIsi:"Foto kalian masih tersimpan. Buka lagi halaman ini nanti, atau tanya kru kami.",cabut:"Kenangan ini sudah tidak tersedia",cabutIsi:"Kenangan ini sudah ditarik oleh toko. Tanya kru kami kalau butuh bantuan.",sinyal:"Sinyalnya putus. Coba lagi saat internet sudah tersambung.",
  galat:"Kenangan gagal dibuka",cobaLagi:"Coba lagi",fotoGagal:"Fotonya belum termuat.",foto:"Unduh foto",video:"Unduh video",putar:"Putar ulang",bagikan:"Bagikan tautan",lain:"Pilihan lain",
  disalin:"Tautan disalin",sampai:"Tersedia sampai",gerak:"Foto bergerak",judul:"Kenangan kalian",notaJudul:"Simpan foto kalian",notaVideo:"Simpan video kalian",brsFoto:"Foto",brsVideo:"Video",sampaiTgl:"sampai",ke:"Lihat website toko",hidup:"Foto kalian bergerak",fotonya:"Fotonya",rekam:"Rekam & bagikan",merekam:n=>`Merekam… ${n}`,rekamOk:"Tersimpan. Posting dan tag @tokoteh.tjapduakoi",rekamGagal:"HP ini belum bisa merekam. Unduh video geraknya saja.",
  emJudul:"Kirim ke email kalian",emIsi:"Jaga-jaga kalau halaman ini hilang. Alamatnya cuma dipakai buat kirim foto ini.",emLampir:"Terkirim, berkas fotonya ikut terlampir. Cek kotak masuk, kalau belum ada lihat folder spam.",emAlamat:"Alamat email",emKirim:"Kirim",emTebak:"Maksudnya",emSalah:"Alamat emailnya belum lengkap. Contoh: nama@gmail.com",emJalan:"Fotonya lagi dikirim, bisa sampai 1 menit. Halamannya jangan ditutup dulu ya.",emRagu:"Fotonya mungkin sudah terkirim, tapi kabarnya belum sampai ke HP ini. Cek kotak masuk dan folder spam 2 menit lagi. Kalau belum ada, baru kirim ulang.",emOk:"Terkirim. Cek kotak masuk, kalau belum ada lihat folder spam.",emBatas:"Foto ini sudah tidak bisa dikirim ke email. Unduh fotonya di sini saja.",emGagal:"Belum terkirim. Cek sinyal, lalu coba lagi.",
  judulRekam:"Kenangan di Tjap Dua Koi",fotoHabis:"Fotonya sudah dihapus otomatis. Video geraknya masih tersimpan sampai",privasi:"Lewat tanggal itu berkasnya dihapus. Siapa pun yang punya tautan ini bisa membukanya, jadi bagikan ke orang yang kalian percaya."};
Object.assign(T,en?{gfJudul:"Your photos, taking turns",gfSatu:"Your pose, on repeat",gfTunggu:"Getting your GIF ready",gfSimpan:"Save GIF",gfVideo:"Save as video",gfMerekam:"Making the video",gfSiap:"Ready, tap once more",gfOk:"Saved. For Instagram Story, use the video.",gfGagal:"This phone couldn't make it. Your photo above is still safe."}
 :{gfJudul:"Foto kalian gantian tampil",gfSatu:"Gaya kalian, diulang terus",gfTunggu:"GIF kalian lagi disiapkan",gfSimpan:"Simpan GIF",gfVideo:"Simpan jadi video",gfMerekam:"Videonya lagi dibuat",gfSiap:"Siap, ketuk sekali lagi",gfOk:"Tersimpan. Buat Story Instagram, pakai yang video.",gfGagal:"HP ini belum bisa membuatnya. Foto kalian di atas tetap aman."});
if(en)document.documentElement.lang="en";

const kosong=(judul,isi,ulang)=>{$("app").innerHTML=`<div class="kosong"><img class="adegan" src="../../assets/adegan/kenangan.svg" alt="" width="780" height="440"><h1>${esc(judul)}</h1>${isi?`<p>${esc(isi)}</p>`:""}
  ${ulang?`<button class="btn" id="ulang">${esc(T.cobaLagi)}</button>`:`<a class="btn ghost" href="../../">${esc(T.ke)}</a>`}</div>`;if(ulang)$("ulang").onclick=window.supabase?muat:()=>location.reload()}; // pustaka gagal dimuat: hanya muat ulang yang bisa menolong

let cek=0;
async function muat(){
  let token="";try{token=decodeURIComponent((location.hash||"").slice(1))}catch(e){} // QR rusak ("%" tanggung): tampilkan pesan, jangan macet di pemuat
  if(!I.tokenSah(token))return kosong(T.tidak,T.tidakIsi);
  try{
    const sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:((biasa,lama)=>(u,o)=>(String(u).includes("/kirim-kenangan")?lama:biasa)(u,o))(Gerak.fetchBatas(20000),Gerak.fetchBatas(120000))}}:{})}); // email membawa berkas foto: diberi waktu lebih lama
    const {data,error}=await sb.rpc("booth_memory",{p_token:token});if(error)throw error;
    if(data.status==="not_found"){ // QR di struk bisa dipindai sebelum booth selesai mengirim: cek tiap 5 detik selama 3 menit
      if(cek++>=36)return kosong(T.tidak,T.tidakIsi);if(cek===1)kosong(T.tunggu,T.tungguIsi);setTimeout(muat,5000);return}
    if(data.status==="expired")return kosong(T.habis,T.habisIsi);
    if(data.status==="tutup")return kosong(T.tutup,T.tutupIsi,true); // pemilik menutup semua halaman foto; fotonya tidak dihapus
    if(data.status!=="ok")return kosong(T.cabut,T.cabutIsi);
    if(data.photo_sig==="r2")data.r2=await BoothR2.kenangan(CFG,token,"tjapduakoi-"+token.slice(0,6)); // berkas di Cloudflare R2
    tampil(data,token,sb);
  }catch(e){console.error(e);kosong(T.galat,/Failed to fetch|NetworkError|Load failed/i.test((e&&e.message)||"")||!navigator.onLine?T.sinyal:"",true)}
}

/* Tamu mengirim tautan fotonya ke email sendiri (selama fotonya masih tersimpan; dijaga booth_email_tamu di server). */
function formEmail(token,sb){
  const E=window.EmailCepat,sah=/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/,f=document.createElement("form");f.id="ke-email";f.className="ke-email";f.noValidate=true;f.setAttribute("aria-labelledby","ke-judul");
  f.innerHTML=`<h2 id="ke-judul">${esc(T.emJudul)}</h2><p id="ke-isi">${esc(T.emIsi)}</p>
    <label for="ke-alamat">${esc(T.emAlamat)}</label><div class="ke-baris"><input id="ke-alamat" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="254" placeholder="nama@gmail.com" aria-describedby="ke-isi ke-info"><button class="btn">${esc(T.emKirim)}</button></div>
    <div class="ke-bantu"></div><p id="ke-info" role="status"></p>`;
  const inp=f.querySelector("input"),info=f.querySelector("#ke-info"),bantu=f.querySelector(".ke-bantu"),kirim=f.querySelector("button.btn");
  const saran=()=>{info.textContent="";inp.removeAttribute("aria-invalid");const a=E?E.akhiran(inp.value):[],x=E?E.tebak(inp.value):null;
    bantu.innerHTML=a.map(k=>`<button type="button" data-isi="${esc(E.lengkapi(inp.value,k))}">@${esc(k)}</button>`).join("")+(x?`<button type="button" data-isi="${esc(x)}">${esc(T.emTebak)} ${esc(x)}?</button>`:"")};
  inp.oninput=saran;bantu.onclick=e=>{const b=e.target.closest("[data-isi]");if(b){inp.value=b.dataset.isi;saran();kirim.focus()}};
  const salah=()=>{info.textContent=T.emSalah;inp.setAttribute("aria-invalid","true");inp.focus()};
  f.onsubmit=async e=>{e.preventDefault();if(kirim.disabled)return;const email=inp.value.trim().toLowerCase();if(!sah.test(email))return salah();
    kirim.disabled=true;info.textContent=T.emJalan;
    try{const h=await window.KirimEmail.kirim(sb,{token,email,hp:true,lang:en?"en":"id",tampil:tampilTv});
      if(h==="lampir"||h==="ok"){inp.value="";bantu.innerHTML="";info.textContent=h==="lampir"?T.emLampir:T.emOk;G.centang()}
      else if(h==="salah")salah();else info.textContent=h==="batas"?T.emBatas:h==="ragu"?T.emRagu:T.emGagal}
    catch(err){info.textContent=T.emGagal}
    finally{kirim.disabled=false}};
  return f}

/* GIF dari cetakan kecil yang dititipkan booth di dalam fotonya (../gif.js). Foto lama atau GIF dimatikan pemilik: bagian ini tidak muncul. */
let gif=null; // satu kali per kenangan; tampil() bisa menyusun ulang halaman
function siapkanGif(alamat,nama){
  if(!gif||gif.alamat!==alamat){gif={alamat,el:null};const ini=gif;
    ini.janji=fetch(alamat,{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error("foto "+r.status);return r.arrayBuffer()}).then(async a=>{const isi=BoothGif.petik(new Uint8Array(a));if(!isi)return;
      const satu=isi.jeda<40,bisa=!!window.StrukHidup&&(typeof VideoEncoder!=="undefined"||BoothHidup.bisaRekam()),s=document.createElement("section");s.className="gif";s.setAttribute("aria-labelledby","gif-judul");ini.el=s;
      s.innerHTML=`<h2 id="gif-judul">${esc(satu?T.gfSatu:T.gfJudul)}</h2><figure class="foto"><img alt="${esc(satu?T.gfSatu:T.gfJudul)}"></figure>
        <div class="aksi"><button class="btn lebar" disabled>${esc(T.gfTunggu)}</button>${bisa?`<button class="btn ghost lebar">${esc(T.gfVideo)}</button>`:""}</div><p class="catatan" role="status" aria-live="polite"></p>`;
      const im=s.querySelector("img"),[bs,bv]=s.querySelectorAll("button"),info=s.querySelector(".catatan");im.src=URL.createObjectURL(isi.gambar[0]);pasangGif();
      const simpan=async(b,blob,asal)=>{try{await BoothHidup.bagikan(blob,nama+(b===bs?"-gif":"-gerak"));b.textContent=asal;info.textContent=T.gfOk;G.centang()}
        catch(e){if(e&&e.name==="NotAllowedError")b.textContent=T.gfSiap;else{b.textContent=asal;if(!(e&&e.name==="AbortError")){console.error(e);info.textContent=T.gfGagal}}}};
      let vid=null;if(bv)bv.onclick=async()=>{G.getar("ketuk");if(!vid){bv.disabled=true;bv.textContent=T.gfMerekam;try{vid=await BoothGif.video(isi,p=>{bv.textContent=`${T.gfMerekam} ${Math.round(p*100)}%`})}catch(e){console.error(e);bv.remove();info.textContent=T.gfGagal;return}bv.disabled=false}await simpan(bv,vid,T.gfVideo)};
      try{const b=await BoothGif.buat(isi);im.src=URL.createObjectURL(b);bs.textContent=T.gfSimpan;bs.disabled=false;bs.onclick=()=>{G.getar("ketuk");simpan(bs,b,T.gfSimpan)}}
      catch(e){console.error(e);bs.remove();info.textContent=T.gfGagal}
    }).catch(e=>{console.warn("GIF:",e);if(gif===ini)gif=null})}
  pasangGif()}
function pasangGif(){const n=document.querySelector(".nota");if(gif&&gif.el&&n&&gif.el.nextElementSibling!==n)n.before(gif.el)}

function tampil(m,token,sb,macam){
  const story=macam==="story"; // undefined = bentuk video belum diketahui
  const nama="tjapduakoi-"+token.slice(0,6),u=CFG.supabaseUrl;
  const r=m.r2; // URL sementara dari r2-sign (6 jam); tanpa r2 = berkas lama di Supabase Storage
  const foto=r?r.foto:I.urlBerkas(u,m.photo_path,m.photo_sig),fotoUnduh=r?r.fotoUnduh:I.urlBerkas(u,m.photo_path,m.photo_sig,nama+".jpg");
  const ext=m.motion_path?m.motion_path.split(".").pop():"";
  const video=m.motion_path?(r?r.video:I.urlBerkas(u,m.motion_path,m.motion_sig)):null;
  const videoUnduh=m.motion_path?(r?r.videoUnduh:I.urlBerkas(u,m.motion_path,m.motion_sig,nama+"."+ext)):null;
  const k=m.card;
  $("ajak-acara").hidden=false;$("ajak-member").hidden=false;const tutup=$("penutup");tutup.hidden=false;if(en){tutup.src="../../assets/email/foto-tutup-en.jpg";tutup.alt="The cat can finally take a nap."} // ajakan Atelier Dua Kenari hanya di bawah kenangan yang terbuka
  const H=window.BoothHidup,fotoAda=!m.photo_expired,kotak=video&&fotoAda&&H&&(!macam||macam==="slot")?H.kotakVideo(m.layout):macam==="penuh"&&fotoAda?{x:0,y:0,w:1,h:1}:null;
  const tgl=I.tglWita(new Date(m.expires_at),en?"en":"id"),tglVideo=m.motion_expires_at?I.tglWita(new Date(m.motion_expires_at),en?"en":"id"):tgl;
  // Susun ulang (macam sudah diketahui): foto dan video yang sudah termuat dipindah, bukan diunduh lagi (sinyal buruk: foto sempat hilang).
  const lamaEmail=macam?$("ke-email"):null,fokusEmail=lamaEmail&&lamaEmail.contains(document.activeElement)?document.activeElement:null,emailBoleh=!m.photo_expired&&m.email!==false;
  const lamaFoto=macam?$("img"):null,lamaVid=macam?$("vid"):null,sumber=(lama,u)=>lama?"":`src="${esc(u)}"`;
  const vidTag=c=>`<video id="vid" ${sumber(lamaVid,video)} playsinline muted autoplay loop preload="metadata" class="${c}${m.mirror?" cermin":""}" aria-label="${esc(T.gerak)}"></video>`;
  const ruang=kotak?`style="left:${kotak.x*100}%;top:${kotak.y*100}%;width:${kotak.w*100}%;height:${kotak.h*100}%"`:"";
  $("app").innerHTML=`<h1>${esc(T.judul)}</h1>
    <p class="meta">${m.theme_name?`<span class="chip-tema">${esc(m.theme_name)}</span>`:""}<span>${esc(T.sampai)} ${esc(fotoAda?tgl:tglVideo)}</span></p>
    ${k?`<p class="asli"><b>✓ ${esc(I.t(en?"en":"id","kartuAsli"))}</b><br>${esc(k.rarity)} · ${esc(k.serial)} · ATK ${esc(k.power)} · DEF ${esc(k.defense)}<br><small>${esc(I.t(en?"en":"id","kenanganIsi"))}</small></p>`:""}
    ${story?`<h2 class="judul-hidup">✦ ${esc(en?"Ready for Story & Reels":"Siap jadi Story & Reels")}</h2><figure class="video story">${vidTag("")}</figure>
      <div class="aksi"><button class="btn lebar" id="bagi-story">${esc(en?"Share to Story":"Bagikan ke Story")}</button></div><p class="catatan rekam-info" id="story-info" role="status" aria-live="polite">${esc(en?"Add music in Instagram, then tag @tokoteh.tjapduakoi":"Tambah lagu di Instagram, lalu tag @tokoteh.tjapduakoi")}</p>
      <details class="lain"><summary>${esc(T.lain)}</summary><div class="aksi"><a class="btn ghost" href="${esc(videoUnduh)}" download="${esc(nama)}.${esc(ext)}">${esc(T.video)}</a><button class="btn ghost" id="gambar-story">${esc(en?"9:16 picture":"Gambar 9:16")}</button></div></details>`:""}
    ${kotak?`<h2 class="judul-hidup">✦ ${esc(T.hidup)}</h2><figure class="foto hidup"><img id="img" ${sumber(lamaFoto,foto)} alt="${esc(T.judul)}">${vidTag("di-cetakan").replace("<video ",`<video ${ruang} `)}</figure>`
      :fotoAda?`<figure class="foto"><img id="img" ${sumber(lamaFoto,foto)} alt="${esc(T.judul)}"></figure>`
      :video?`<p class="foto-habis">${esc(T.fotoHabis)} <b>${esc(tglVideo)}</b>.</p>${story?"":`<figure class="video bingkai-hidup">${vidTag("")}</figure>`}`:""}
    ${video&&!story&&H&&H.bisaRekam()?`<div class="aksi"><button class="btn rekam" id="rekam">${esc(T.rekam)}</button></div><p class="catatan rekam-info" id="rekam-info" role="status" aria-live="polite"></p>`:""}
    ${kotak?`<h2>${esc(T.fotonya)}</h2><figure class="foto" id="foto-diam"><img src="${esc(foto)}" alt="${esc(T.fotonya)}"></figure>`:""}
    ${video&&!story?`${kotak||!fotoAda?"":`<h2>✦ ${esc(T.gerak)}</h2><figure class="video">${vidTag("")}</figure>`}
      <div class="aksi"><button class="btn ghost" id="putar">${esc(T.putar)}</button><a class="btn ghost" href="${esc(videoUnduh)}" download="${esc(nama)}.${esc(ext)}">${esc(T.video)}</a></div>`:""}
    <section class="nota"><img class="nota-kucing" src="../../assets/adegan/kucing-duduk.svg" alt="" width="220" height="200"><div class="nota-kertas"><h2>${esc(fotoAda?T.notaJudul:T.notaVideo)}</h2>
    <div class="aksi">${fotoAda?`<a class="btn${video&&!story?" ghost":""}" href="${esc(fotoUnduh)}" download="${esc(nama)}.jpg">${esc(T.foto)}</a>`:""}
      <button class="btn ghost" id="bagi">${esc(T.bagikan)}</button></div>
    <dl class="nota-baris">${[[fotoAda,T.brsFoto,tgl],[video,T.brsVideo,tglVideo]].filter(x=>x[0]).map(x=>`<div><dt>${esc(x[1])}</dt><dd>${esc(T.sampaiTgl)} ${esc(x[2])}</dd></div>`).join("")}</dl>
    ${emailBoleh?'<div id="tempat-email"></div>':""}
    <p class="nota-kaki">${esc(T.privasi)}</p></div></section>
    ${tampilTv?`<p class="catatan"><button type="button" class="tautan" id="cabut-tv">${esc(en?"Changed your mind? Stop showing me on TV & IG":"Berubah pikiran? Jangan tampilkan foto kami lagi")}</button></p>`:""}`;
  if($("tempat-email")){$("tempat-email").replaceWith(lamaEmail||formEmail(token,sb));if(fokusEmail)fokusEmail.focus({preventScroll:true})} // disusun ulang: alamat yang sedang diketik tidak hilang
  if(lamaFoto&&$("img"))$("img").replaceWith(lamaFoto);
  if(lamaVid&&$("vid")){const b=$("vid");lamaVid.className=b.className;lamaVid.style.cssText=b.style.cssText;b.replaceWith(lamaVid);lamaVid.play().catch(()=>{})} // dipindah = berhenti, jadi diputar lagi
  if(!macam&&$("img")){const im=$("img");let n=0;im.addEventListener("load",()=>{const d=document.querySelector("#foto-diam img");if(d&&d.complete&&!d.naturalWidth)d.src=foto});im.addEventListener("error",()=>{if(n<2)return setTimeout(()=>{im.src=foto},[1200,3500][n++]); // sinyal putus sebentar: coba lagi sendiri
    if($("foto-ulang")||!im.isConnected)return;const p=document.createElement("p");p.className="catatan";p.setAttribute("role","status");p.innerHTML=`${esc(T.fotoGagal)} <button type="button" class="btn ghost" id="foto-ulang">${esc(T.cobaLagi)}</button>`;im.closest("figure").before(p);$("foto-ulang").onclick=muat})}
  if(fotoAda&&window.BoothGif)siapkanGif(foto,nama);
  G.layar($("app"));
  // Bentuk video dan foto baru diketahui setelah dimuat: susun ulang sekali sesuai macamnya.
  if(video&&H&&!macam){const v=$("vid"),im=$("img");let sudah=false;const cek=()=>{if(sudah||!v.videoWidth||(im&&!im.naturalWidth)||!v.isConnected)return;const x=H.macam(m.layout,v.videoWidth,v.videoHeight,im?im.naturalWidth:0,im?im.naturalHeight:0);sudah=true;if(x==="slot")v.style.opacity="";else tampil(m,token,sb,x)};
    if(kotak)v.style.opacity=0;v.addEventListener("loadedmetadata",cek);if(im)im.addEventListener("load",cek);cek()}
  const unduh=document.querySelector(".aksi a[download]");if(unduh)unduh.addEventListener("click",()=>G.stempel());
  if(story){let berkas=null;const info=$("story-info"),ambil=async()=>berkas||(berkas=await fetch(video).then(r=>{if(!r.ok)throw new Error("video "+r.status);return r.blob()}));
    const aksi=(id,buat,akhir)=>{let siap=null;const b=$(id),asal=b.textContent;b.onclick=async()=>{b.disabled=true;G.getar("ketuk");if(!siap)b.textContent=en?"Preparing…":"Menyiapkan…";
      try{siap=siap||await buat(await ambil());await H.bagikan(siap,nama+akhir);info.textContent=T.rekamOk;b.textContent=asal;G.centang()}
      catch(e){if(e&&e.name==="NotAllowedError"){b.textContent=en?"Ready, tap once more":"Siap, ketuk sekali lagi"} // iOS: izin ketukan habis saat mengunduh
        else{b.textContent=asal;if(!(e&&e.name==="AbortError")){console.error(e);info.textContent=en?"Couldn't prepare it here. Use Download video.":"Belum bisa dari sini. Pakai tombol Unduh video."}}}
      finally{b.disabled=false}}};
    aksi("bagi-story",async b=>new Blob([b],{type:ext==="mp4"?"video/mp4":"video/webm"}),"-story");aksi("gambar-story",H.gambarStory,"-story")}
  const rk=$("rekam");if(rk)rk.onclick=async()=>{const info=$("rekam-info");rk.disabled=true;G.getar("ketuk");
    try{const blob=await H.rekam({foto:fotoAda?foto:null,video,layout:m.layout,cermin:!!m.mirror,judul:T.judulRekam,kaki:"koi.dkandco.id · @tokoteh.tjapduakoi",
        logo:"../../assets/logo.png",koi:["../aset/sambut-koi-atas.webp","../aset/sambut-koi-bawah.webp"],kemajuan:n=>{rk.textContent=T.merekam(n)}});
      rk.textContent=T.rekam;await H.bagikan(blob,nama+"-hidup");info.textContent=T.rekamOk;G.centang()}
    catch(e){console.error(e);rk.textContent=T.rekam;if(!(e&&e.name==="AbortError"))info.textContent=T.rekamGagal}
    finally{rk.disabled=false}};
  $("bagi").onclick=async()=>{const url=location.href;
    try{if(navigator.share)await navigator.share({title:"Tjap Dua Koi",url});
      else{await navigator.clipboard.writeText(url);$("bagi").textContent=T.disalin;G.centang()}}catch(e){}};
  if($("cabut-tv"))$("cabut-tv").onclick=async()=>{const b=$("cabut-tv");b.disabled=true; // UU PDP: tamu mencabut izin TV/IG kapan saja
    try{const {error}=await sb.rpc("booth_izin_tamu",{p_token:token,p_tv:false,p_ig:false});if(error)throw error;b.textContent=en?"Done, you won't be shown":"Beres, foto kalian tidak ditampilkan";G.centang()}
    catch(e){b.disabled=false;console.error(e)}};
  if($("putar"))$("putar").onclick=()=>{const v=$("vid");v.currentTime=0;v.play().catch(()=>{});G.getar("ketuk")};
}
window.addEventListener("hashchange",muat);
muat();
})();
