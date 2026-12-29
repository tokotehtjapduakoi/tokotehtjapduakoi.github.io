/* Cek bukti QRIS tiket iPadBooth (kasir/admin/pemilik). Server memeriksa peran staf di setiap fungsi.
   Wajib: cocokkan dengan mutasi/notifikasi uang masuk di aplikasi bank sebelum menekan Terima. */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rp=n=>"Rp "+Number(n||0).toLocaleString("id-ID");
const waktu=s=>s?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(s)):"";
const errMsg=e=>/Failed to fetch|NetworkError|Load failed/i.test((e&&e.message)||"")?"Koneksi internet bermasalah.":((e&&e.message)||String(e));
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3200)}

const S={sb:null,user:null,screen:"muat",galat:"",sibuk:false,daftar:null,url:{},tolak:null};
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}
const kepala=()=>`<div class="head"><h1>Cek bukti booth</h1>${S.user?`<button type="button" class="btn sm ghost" id="out">Keluar</button>`:""}</div>`;

function render(){const a=$("app");
  if(S.screen==="masuk"){a.innerHTML=kepala()+`<section class="card"><h2>Masuk karyawan</h2><form id="af">
    <label>Email<input id="em" type="email" autocomplete="username" required></label>
    <label>Kata sandi<input id="pw" type="password" autocomplete="current-password" required></label>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}<button class="btn" id="ab">Masuk</button></form></section>`;
    $("af").onsubmit=masuk;return}
  if(S.screen!=="utama"){a.innerHTML=`<p class="muted tengah">Memuat...</p>`;return}
  const d=S.daftar||[],tunggu=d.filter(x=>x.status==="menunggu"),putus=d.filter(x=>x.status!=="menunggu");
  a.innerHTML=kepala()+`${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <section class="card"><div class="baris-judul"><h2>Menunggu (${tunggu.length})</h2><button class="btn sm ghost" id="segar">Muat ulang</button></div>
      <p class="small muted">Cocokkan nominal dan jam dengan uang masuk di aplikasi bank/QRIS toko. Foto bisa diedit orang, jadi jangan terima hanya dari foto.</p>
      ${tunggu.length?`<ul class="bukti-list">${tunggu.map(x=>`<li class="bukti">
        ${x.ipad?`<div class="bukti-foto bukti-ipad"><span class="small">Kode di iPad</span><b class="kode-ipad">${esc(x.code||"")}</b></div>`
          :`<a href="${esc(S.url[x.proof_path]||"#")}" target="_blank" rel="noopener" class="bukti-foto">${S.url[x.proof_path]?`<img src="${esc(S.url[x.proof_path])}" alt="Bukti bayar ${esc(x.nickname||"")}">`:`<span class="muted small">Memuat foto...</span>`}</a>`}
        <div class="bukti-isi"><b class="nominal">${rp(x.amount)}</b><span>${x.ipad?"Bayar QRIS di iPad booth · cocokkan kode dengan pelanggan":`${esc(x.nickname||"Member")} · HP …${esc(x.phone4||"")}`}</span><span class="small muted">${x.ipad?"Dibuat":"Dikirim"} ${waktu(x.created_at)}</span>
          ${S.tolak===x.id?`<form class="tolak" data-tolak="${esc(x.id)}"><label>Alasan tolak<input id="alasan" maxlength="200" required minlength="3" placeholder="mis. nominal kurang / uang belum masuk"></label>
            <div class="aksi"><button type="button" class="btn sm ghost" id="batal">Batal</button><button class="btn sm merah">Tolak</button></div></form>`
          :`<div class="aksi"><button class="btn sm ghost" data-t="${esc(x.id)}">Tolak</button><button class="btn sm" data-ok="${esc(x.id)}">Uang masuk, terima</button></div>`}</div></li>`).join("")}</ul>`
      :`<p class="muted">Tidak ada bukti yang menunggu.</p>`}</section>
    <section class="card"><h2>24 jam terakhir</h2>${putus.length?`<ul class="daftar">${putus.map(x=>`<li><span>${rp(x.amount)} · ${x.ipad?"iPad "+esc(x.code||""):esc(x.nickname||"Member")}<br>
      <span class="small muted">${waktu(x.decided_at)} oleh ${esc(x.by_name||"-")}${x.note?` · ${esc(x.note)}`:""}</span></span>
      <span class="status ${x.status==="ditolak"?"revoked":"active"}">${x.status==="ditolak"?"ditolak":"diterima"}</span></li>`).join("")}</ul>`:`<p class="muted small">Belum ada.</p>`}</section>`;
  ikat()}

function ikat(){
  $("out").onclick=async()=>{await S.sb.auth.signOut().catch(()=>{});S.user=null;S.screen="masuk";render()};
  $("segar").onclick=muat;
  document.querySelectorAll("[data-ok]").forEach(b=>b.onclick=()=>{
    if(!confirm("Uang sudah masuk di aplikasi bank dengan nominal yang sama?"))return;putuskan(b.dataset.ok,true,"")});
  document.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{S.tolak=b.dataset.t;render();const i=$("alasan");if(i)i.focus()});
  const bt=$("batal");if(bt)bt.onclick=()=>{S.tolak=null;render()};
  const f=document.querySelector("[data-tolak]");if(f)f.onsubmit=e=>{e.preventDefault();putuskan(f.dataset.tolak,false,$("alasan").value)}}

async function putuskan(id,ok,alasan){if(S.sibuk)return;S.sibuk=true;
  try{await rpc("booth_qris_decide",{p_id:id,p_ok:ok,p_note:alasan});S.tolak=null;toast(ok?"Diterima: tiket aktif (iPad lanjut sendiri / kode muncul di HP member)":"Ditolak");await muat()}
  catch(e){toast(errMsg(e))}finally{S.sibuk=false}}

async function muat(){
  try{S.daftar=await rpc("booth_qris_list");S.galat="";
    const perlu=S.daftar.filter(x=>x.status==="menunggu"&&x.proof_path&&!S.url[x.proof_path]).map(x=>x.proof_path);
    if(perlu.length){const {data}=await S.sb.storage.from("booth-bukti").createSignedUrls(perlu,900);
      for(const r of data||[])if(r.signedUrl)S.url[r.path]=r.signedUrl}}
  catch(e){S.galat=errMsg(e);if(/Khusus staf/.test(S.galat))S.galat="Ini bukan akun karyawan toko."}
  S.screen="utama";render()}

async function masuk(e){e.preventDefault();if(S.sibuk)return;S.sibuk=true;$("ab").disabled=true;S.galat="";
  try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});if(r.error)throw r.error;
    S.user=r.data.user;await muat()}
  catch(err){S.galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":errMsg(err);render()}
  finally{S.sibuk=false;const b=$("ab");if(b)b.disabled=false}}

async function mulai(){
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"booth.kasir.auth"}});
  const {data}=await S.sb.auth.getSession();
  if(!data||!data.session){S.screen="masuk";return render()}
  S.user=data.session.user;await muat();
  setInterval(()=>{if(S.screen==="utama"&&!S.sibuk&&!S.tolak&&document.visibilityState==="visible")muat()},10000); // 10 dtk: pelanggan iPad menunggu di depan kasir
}
mulai();
})();
