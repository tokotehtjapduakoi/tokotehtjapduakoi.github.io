/* Meja cetak: satu alat memegang satu printer (nomor 1-4) dan ikut mencetak antrean dari semua iPad booth (pemilik 25 Des 2026).
   Aturan urutan, cetak dobel, cabang, dan siapa pemegang printer ada di server: booth/antrean-cetak.sql + antrean-printer.sql. */
(function(){
"use strict";
const MG=window.MasukGoogle||null,CFG=window.BOOTH_CONFIG||{},C=window.BoothCetak,$=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const simpan=(k,v)=>{try{v==null?localStorage.removeItem("meja."+k):localStorage.setItem("meja."+k,v)}catch(e){}},ambil=k=>{try{return localStorage.getItem("meja."+k)}catch(e){return null}};
const jam=s=>new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit"}).format(new Date(s));
// "Khusus staf" = belum disetujui, izinnya habis, atau dikeluarkan (persetujuan masuk). Sesi Meja sama dengan Kasir, jadi mintanya di sana.
const IZIN="Tunggu disetujui dulu. Buka Kasir, sesudah disetujui kembali ke sini.";
const pesan=e=>/Khusus staf/.test((e&&e.message)||"")?IZIN:/decoded|r2-sign/i.test((e&&e.message)||"")?"Fotonya belum bisa diambil. Cek internet, lalu ketuk Lanjut cetak.":/Failed to fetch|NetworkError|Load failed|abort/i.test((e&&e.message)||"")?"Internet terputus. Antrean tetap aman, alat ini mencoba lagi sendiri.":((e&&e.message)||String(e));
function toast(m,k){const t=$("toast");t.textContent=m;t.className="toast "+(k||"");t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,4000)}
const ALAT=ambil("alat")||(()=>{const a=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join("");simpan("alat",a);return a})();
const S={sb:null,layar:"muat",data:null,galat:"",net:"",jeda:false,kini:null,foto:new Map(),mm:[58,102].includes(Number(ambil("mm")))?Number(ambil("mm")):80,detik:Number(ambil("detik"))||40,siapFoto:ambil("siapfoto")==="1",no:Number(ambil("no"))||1,cabang:Number(ambil("cabang"))||null,sibuk:false};
// 102 = lembar foto 4R lewat printer Windows (Epson, DNP). Browser tidak tahu printernya siap atau tidak, jadi kru yang menyatakan siap.
const foto4=()=>S.mm===102,siap=()=>foto4()?S.siapFoto:C.tersambung(),KERTAS={80:"Struk 80 mm",58:"Struk 58 mm",102:"Foto 4R (Epson, DNP)"},benda=()=>foto4()?"foto":"struk";
async function rpc(f,a){const {data,error}=await S.sb.rpc(f,a);if(error)throw error;return data}
const uji=()=>/^(localhost|127\.0\.0\.1)$/.test(location.hostname);

/* ---------- Gambar kecil: kru mencocokkan wajah dengan nomornya ---------- */
function gambarKecil(j){const w=C.KERTAS[j.mm],bit=C.dariBase64(j.bit),h=Math.min(j.tinggi,Math.round(w*1.7)),bw=w/8,c=document.createElement("canvas");c.width=w;c.height=h;
  const x=c.getContext("2d"),im=x.createImageData(w,h);for(let i=0;i<w*h;i++){const v=bit[((i/w)|0)*bw+((i%w)>>3)]&(0x80>>(i%w&7))?0:255;im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v;im.data[i*4+3]=255}
  x.putImageData(im,0,0);const k=document.createElement("canvas");k.width=176;k.height=Math.round(176*h/w);k.getContext("2d").drawImage(c,0,0,k.width,k.height);return k}

/* ---------- Tampilan ---------- */
const daftar=s=>(S.data&&S.data.daftar||[]).filter(x=>s.includes(x.status));
function kini(){const n=daftar(["menunggu"]).length,k=S.kini;
  if(k)return [`Mencetak${k.lembar>1?` lembar ${k.ke} dari ${k.lembar}`:""}`,k.nomor,""];
  if(!S.data)return ["Memuat antrean…","…","diam"];
  if(!S.data.jaga)return [`Printer ${S.no} sudah dipegang alat lain`,"","diam"];
  if(!siap())return [foto4()?`Cetak uji dulu${n?`. ${n} foto menunggu.`:"."}`:n?`Sambungkan printer. ${n} struk menunggu.`:"Sambungkan printer dulu",n?daftar(["menunggu"])[0].nomor:"","diam"];
  if(S.jeda)return [`Dijeda. ${n} ${benda()} menunggu.`,n?daftar(["menunggu"])[0].nomor:"","diam"];
  return n?["Berikutnya",daftar(["menunggu"])[0].nomor,""]:["Siap. Menunggu foto berikutnya.","","diam"]}
const aktif=()=>S.data&&S.data.printer||[],kosong=()=>[1,2,3,4].find(n=>!aktif().some(x=>x.no===n)); // nomor printer yang belum dipakai
const foto=id=>S.foto.has(id)?`<img class="kecil-foto" src="${S.foto.get(id)}" alt="">`:"";
const lagi=x=>x.bisa?Array.from({length:x.lembar},(_,i)=>x.lembar-i).map(n=>`<button type="button" class="btn sm ghost" data-ulang="${x.id}" data-n="${n}">Cetak ${x.lembar>1?n+" ":""}lagi</button>`).join(""):`<span class="small muted">Cetak ulang lewat Kasir</span>`;
const gambar=n=>`<img class="meja-gambar" src="../aset/kru-meja-${n}.svg" alt="" width="780" height="330">`;
const langkahKertas=()=>`<h2>Kertas habis?</h2><ol class="ganti-kertas">${["Jeda","Ganti kertas","Lanjut cetak"].map((x,i)=>`<li><img src="../aset/kru-kertas-${i+1}.svg" alt="" width="160" height="120">${x}</li>`).join("")}</ol>`;
const V={
  muat:()=>`<p class="muted">Membuka Meja cetak…</p>`,
  masuk:()=>`<div class="head"><h1>Meja cetak</h1></div><section class="card">${gambar("siap")}<div><h2>Masuk</h2><p class="muted">Cetakan semua iPad keluar di sini. Pakai akun kasir kamu.</p></div><form id="fm">${MG?MG.blok(CFG.googleClientId,"","Alat ini dipakai bersama. Pakai akun karyawan, jangan akun pemilik."):""}<label>Email<input id="em" type="email" autocomplete="username" required></label>
    <label>Kata sandi<input id="pw" type="password" autocomplete="current-password" required></label>${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}<button class="btn" id="fb">Masuk</button></form>${MG?MG.lepas():""}</section>`,
  pilih:()=>`<div class="head"><h1>Meja cetak</h1></div><section class="card"><h2>Printer ini di cabang mana?</h2><div class="aksi">${S.pilih.map(c=>`<button type="button" class="btn ghost" data-cabang="${c.id}">${esc(c.nama)}</button>`).join("")}</div></section>`,
  meja(){const d=S.data,[ket,no,kls]=kini(),cek=daftar(["cek"]),tunggu=daftar(["menunggu"]).filter(x=>!S.kini||x.id!==S.kini.id),sudah=daftar(["selesai","batal"]),sb=siap();
    return `<div class="head"><h1>Meja cetak · printer ${S.no}</h1><span class="lencana ${sb?"hijau":"merah"}">${foto4()?sb?"Printer foto siap":"Printer foto belum siap":sb?"Printer tersambung":"Printer belum tersambung"}</span></div>
    ${S.galat||S.net?`<p class="err penuh" role="alert">${esc(S.net||S.galat)}${S.net===IZIN?` <a class="btn sm" href="/kasir/">Buka Kasir</a>`:""}</p>`:""}
    <section class="card"><div class="kini ${kls}" role="status"><p class="ket">${esc(ket)}</p>${no?`<p class="nomor">${esc(no)}</p>`:d&&d.jaga&&!S.kini?gambar(sb||foto4()?"siap":"sambung"):""}${S.kini?`<canvas id="fk" width="176" height="300" aria-hidden="true"></canvas>`:""}</div>
      <div class="aksi">${d&&!d.jaga?`${kosong()?`<button type="button" class="btn" id="tambah" data-no="${kosong()}">Jadikan printer ${kosong()}</button>`:""}<button type="button" class="btn ghost" id="rebut">Ambil alih printer ${S.no}</button>`
        :foto4()&&!sb?`<button type="button" class="btn ghost" id="uji">Cetak uji 4R</button><button type="button" class="btn" id="siap-foto">Hasilnya pas, mulai cetak</button>`
        :!sb?(C.didukung()?`<button type="button" class="btn" id="sambung">Sambungkan printer</button>`:`<p class="err">Browser ini tidak bisa memakai Bluetooth. Di iPhone atau iPad, buka halaman ini di aplikasi Bluefy. Di Android atau laptop, pakai Chrome.</p>`)
        :`<button type="button" class="btn${S.jeda?"":" ghost"}" id="jeda">${S.jeda?"Lanjut cetak":"Jeda"}</button><button type="button" class="btn ghost" id="uji"${S.kini?" disabled":""}>Cetak uji</button><button type="button" class="btn ghost" id="lepas"${S.kini?" disabled":""}>${foto4()?"Berhenti dulu":"Lepas printer"}</button>`}</div>
      ${d&&d.jaga&&sb?langkahKertas():""}<p class="small muted">Biarkan layar ini terbuka.</p></section>
    ${cek.length?`<section class="card cek-list"><h2>Cek dulu: sudah keluar atau belum?</h2><p class="small">Cetakan ini terputus di tengah. Lihat kertasnya, lalu pilih.</p>${cek.map(x=>`<div class="baris">${foto(x.id)}<span class="no">${esc(x.nomor)}</span>${x.printer>1||aktif().length>1?`<span class="small muted">printer ${x.printer}</span>`:""}<span class="tombol"><button type="button" class="btn sm" data-sudah="${x.id}">Sudah keluar</button>${lagi(x)}</span></div>`).join("")}</section>`:""}
    <section class="card"><h2>Menunggu (${tunggu.length})</h2>${d&&d.lain?`<p class="small err">${foto4()?`${d.lain} struk juga menunggu. Itu butuh printer struk.`:`${d.lain} struk ${S.mm===80?58:80} mm juga menunggu. Itu butuh printer dengan kertas ${S.mm===80?58:80} mm.`}</p>`:""}${d&&d.lain_foto?`<p class="small err">${d.lain_foto} foto 4R juga menunggu. Itu butuh printer foto.</p>`:""}
      ${tunggu.length?tunggu.slice(0,10).map(x=>`<div class="baris"><span class="no">${esc(x.nomor)}</span><span class="isi small muted">${jam(x.dibuat)}${x.lembar>1?` · ${x.lembar} lembar`:""}</span><button type="button" class="btn sm ghost" data-batal="${x.id}" aria-label="Batalkan ${esc(x.nomor)}">Batalkan</button></div>`).join("")+(tunggu.length>10?`<p class="small muted">dan ${tunggu.length-10} lagi</p>`:""):`<p class="muted">Tidak ada antrean.</p>`}</section>
    <section class="card"><h2>Terakhir dicetak</h2>${sudah.length?sudah.map(x=>`<div class="baris">${foto(x.id)}<span class="no">${esc(x.nomor)}</span><span class="isi small muted">${x.status==="batal"?"dibatalkan":"selesai"}${x.printer>1||aktif().length>1?` · printer ${x.printer}`:""}</span><span class="tombol">${lagi(x)}</span></div>`).join(""):`<p class="muted">Belum ada.</p>`}</section>
    <section class="card"><h2>Hari ini</h2>${d&&d.hari_ini.length?d.hari_ini.map(x=>`<div class="baris"><span class="isi">iPad ${esc(x.huruf)}</span><span>${x.lembar} lembar${x.ulang?` · ${x.ulang} cetak ulang`:""} · tunggu ±${Math.max(1,Math.round(x.tunggu/60))} menit</span></div>`).join(""):`<p class="muted">Belum ada struk hari ini.</p>`}
</section>
    <section class="card"><h2>Setelan printer</h2>
      <fieldset class="kertas nomor-printer"><legend>Alat ini memegang printer nomor</legend>${[1,2,3,4].map(n=>{const x=aktif().find(y=>y.no===n);return `<button type="button" class="btn sm${S.no===n?"":" ghost"}" data-no="${n}" aria-pressed="${S.no===n}"${S.kini||x&&!x.saya?" disabled":""}>${n}${x&&!x.saya?"<small>dipakai</small>":S.no===n?"<small>alat ini</small>":""}</button>`}).join("")}</fieldset>
      <p class="small muted">Ada printer kedua? Buka halaman ini di alat lain, lalu pilih nomor lain. Antreannya terbagi sendiri.</p>
      <fieldset class="kertas"><legend>Kertas di printer ini</legend>${[80,58,102].map(m=>`<button type="button" class="btn sm${S.mm===m?"":" ghost"}" data-mm="${m}" aria-pressed="${S.mm===m}"${S.kini?" disabled":""}>${KERTAS[m].replace(" mm","\u00a0mm")}</button>`).join("")}</fieldset>
      ${foto4()?`<label>Lama satu foto keluar (detik)<input id="detik" type="number" inputmode="numeric" min="10" max="180" value="${S.detik}"></label><p class="small muted">Ukur dari cetak uji. Foto berikutnya baru diambil sesudah waktu ini, supaya printer lain kebagian.</p>`:""}
      ${d?`<p class="small muted">Cabang: ${esc(d.cabang_nama)}${S.cabang?` <button type="button" class="btn sm ghost" id="ganti-cabang">Ganti</button>`:""}</p>`:""}${MG?MG.lepas():""}</section>`}
};
let lama="";
function render(paksa){const h=V[S.layar]();if(h===lama&&!paksa)return;lama=h; // tombol tidak hilang dari bawah jari saat tidak ada yang berubah
  const f=document.activeElement&&document.activeElement.id,isi=S.layar==="masuk"&&$("em")?[$("em").value,$("pw").value]:null;
  $("app").className="app"+(S.layar==="meja"?" dua":"");$("app").innerHTML=h;if(isi){$("em").value=isi[0];$("pw").value=isi[1]}
  if(S.kini&&$("fk")){const k=S.kini.kecil;$("fk").height=k.height;$("fk").getContext("2d").drawImage(k,0,0)}
  if(f&&$(f))$(f).focus();ikat()}
function ikat(){const klik=(id,f)=>{if($(id))$(id).onclick=f},semua=(d,f)=>document.querySelectorAll(`[data-${d}]`).forEach(b=>b.onclick=()=>f(b.dataset[d],b));
  if($("fm")&&MG)MG.ikat(CFG.googleClientId,null,m=>{S.galat=m;render(true)});
  if($("fm"))$("fm").onsubmit=async e=>{e.preventDefault();$("fb").disabled=true;S.galat="";try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});if(r.error)throw r.error;S.layar="meja"}
    catch(x){S.galat=/Invalid login/i.test(x.message)?"Email atau kata sandi salah.":pesan(x)}render(true);denyut()};
  klik("sambung",async()=>{const p=C.mulai();try{await p;S.galat="";toast("Printer tersambung.","ok")}catch(e){S.galat=pesan(e).replace("ke HP","ke alat ini").replace(/ Kalau tetap gagal.*/," Pastikan printernya tidak sedang dipakai alat lain.")}render(true);jalan()});
  klik("rebut",()=>{if(confirm(`Ambil alih printer ${S.no}? Alat yang lama berhenti mencetak.`))denyut(true)});
  klik("jeda",()=>{S.jeda=!S.jeda;render(true);jalan()});
  klik("siap-foto",()=>{S.siapFoto=true;simpan("siapfoto","1");render(true);jalan()});
  if($("detik"))$("detik").onchange=e=>{S.detik=Math.min(180,Math.max(10,Number(e.target.value)||40));simpan("detik",S.detik);render(true)};
  klik("lepas",()=>{if(foto4()){S.siapFoto=false;simpan("siapfoto",null);render(true);return}C.lepas();render(true);toast("Printer dilepas. Alat lain sudah bisa menyambung.")});
  klik("uji",async()=>{if(foto4()){try{await C.cetakLembar(lembarUji(),"single",1);toast("Cetak uji terkirim. Garis tepinya harus utuh di empat sisi.","ok")}catch(e){S.galat=pesan(e);render(true)}return}
    const c=document.createElement("canvas");c.width=C.KERTAS[S.mm];c.height=120;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,120);x.fillStyle="#000";x.font="600 34px system-ui";x.textAlign="center";x.fillText("Meja cetak siap",c.width/2,70);
    try{await C.cetakAntre({...await C.untukAntre(c,null,"",S.mm),nomor:"UJI",lembar:1});toast("Cetak uji terkirim. Pastikan nomornya terbaca.","ok")}catch(e){S.galat=pesan(e)}render(true)});
  klik("ganti-cabang",()=>{S.cabang=null;simpan("cabang",null);S.data=null;denyut()});
  semua("cabang",v=>{S.cabang=Number(v);simpan("cabang",v);S.layar="meja";render(true);denyut()});
  semua("mm",v=>{S.mm=Number(v);simpan("mm",v);S.data=null;render(true);denyut()});
  semua("no",v=>{S.no=Number(v);simpan("no",v);S.data=null;render(true);denyut()});
  semua("sudah",id=>tandai(id,"selesai"));semua("ulang",(id,b)=>tandai(id,"ulang",Number(b.dataset.n)));
  semua("batal",id=>{const x=daftar(["menunggu"]).find(y=>y.id===id);if(x&&confirm(`Batalkan cetakan ${x.nomor}?`))tandai(id,"batal")})}
async function tandai(id,hasil,n=null){if(S.sibuk)return;S.sibuk=true;try{await rpc("booth_antre_tandai",{p_alat:ALAT,p_id:id,p_hasil:hasil,p_lembar:n});S.galat=""}catch(e){S.galat=pesan(e)}S.sibuk=false;await denyut()}

// Lembar uji 4R: garis di keempat tepi (kertas dan tanpa tepi sudah benar) dan garis tengah untuk yang dibagi 2.
function lembarUji(){const c=document.createElement("canvas");c.width=1200;c.height=1800;const x=c.getContext("2d");x.fillStyle="#F6EFDF";x.fillRect(0,0,1200,1800);x.strokeStyle="#0E4D32";x.lineWidth=12;x.strokeRect(36,36,1128,1728);
  x.setLineDash([24,18]);x.lineWidth=4;x.beginPath();x.moveTo(600,60);x.lineTo(600,1740);x.stroke();["#0E4D32","#B3262E","#C9A24B","#1F2A25","#F1C7A5"].forEach((w,i)=>{x.fillStyle=w;x.fillRect(150+i*180,1240,180,200)});
  x.fillStyle="#1F2A25";x.textAlign="center";x.font="700 110px system-ui";x.fillText("Printer "+S.no,600,620);x.font="500 52px system-ui";x.fillText("Cetak uji 4R",600,720);return c.toDataURL("image/png")}
async function cetakFoto4(j){if(!j.foto)throw new Error("Fotonya sudah dihapus");
  const sesi=(await S.sb.auth.getSession()).data.session;let url;if(j.r2)url=await window.BoothR2.lihat(CFG,sesi.access_token,j.foto);
  else{const r=await S.sb.storage.from("booth").createSignedUrl(j.foto,900);if(r.error)throw r.error;url=r.data.signedUrl}
  return C.cetakLembar(url,j.layout,j.lembar,j.strip||2)}

/* ---------- Denyut (lapor + daftar) dan putaran cetak ---------- */
let berdenyut=false;
async function denyut(rebut=false){if(S.layar!=="meja"||berdenyut&&!rebut)return;berdenyut=true;
  try{const d=await rpc("booth_antre_meja",{p_alat:ALAT,p_cabang:S.cabang,p_mm:S.mm,p_rebut:rebut,p_no:S.no});
    if(d.pilih){S.pilih=d.pilih;S.layar="pilih"}else S.data=d;S.net=""}
  catch(e){if(/tidak bertugas/i.test(e.message||"")&&S.cabang){S.cabang=null;simpan("cabang",null)}S.net=pesan(e)}
  berdenyut=false;render();jalan()}
// Laporan "selesai" yang gagal terkirim disimpan dulu: sebelum terkirim, tugas berikutnya tidak diambil.
async function laporTunda(){const id=ambil("lapor");if(!id)return true;try{await rpc("booth_antre_tandai",{p_alat:ALAT,p_id:id,p_hasil:"selesai",p_lembar:null});simpan("lapor",null);return true}catch(e){if(/tidak ada/.test(e.message||"")){simpan("lapor",null);return true}S.net=pesan(e);return false}}
let berjalan=false;
async function jalan(){if(berjalan)return;berjalan=true;
  try{while(S.layar==="meja"&&S.data&&S.data.jaga&&!S.jeda&&siap()){
    if(!await laporTunda())break;
    if(!daftar(["menunggu"]).length)break;
    const j=await rpc("booth_antre_ambil",{p_alat:ALAT,p_cabang:S.cabang,p_mm:S.mm});if(!j){await segar();break}
    if(j.mm===102){S.kini={id:j.id,nomor:j.nomor,lembar:j.lembar,ke:1,kecil:document.createElement("canvas")};render(true);
      try{const k=await cetakFoto4(j);S.kini.kecil=k;S.foto.set(j.id,k.toDataURL("image/jpeg",.8));if(S.foto.size>14)S.foto.delete(S.foto.keys().next().value);render(true);
        await new Promise(ok=>setTimeout(ok,S.detik*1000*j.lembar));simpan("lapor",j.id);S.kini=null;await laporTunda();await segar();continue} // browser tidak diberi tahu kapan kertas keluar: ditunggu selama hasil ukur
      catch(e){S.kini=null;if(j.foto)S.jeda=true; // penyimpanan terganggu: berhenti di sini, antrean di belakangnya jangan ikut gagal
        S.galat=`${j.nomor} belum tercetak. ${pesan(e)}`;await rpc("booth_antre_tandai",{p_alat:ALAT,p_id:j.id,p_hasil:"cek",p_lembar:null}).catch(()=>{});await segar();break}}
    const kecil=gambarKecil(j);S.kini={id:j.id,nomor:j.nomor,lembar:j.lembar,ke:1,kecil};S.foto.set(j.id,kecil.toDataURL("image/png"));if(S.foto.size>14)S.foto.delete(S.foto.keys().next().value);render(true);
    try{await C.cetakAntre(j,ke=>{S.kini.ke=ke;render(true)});simpan("lapor",j.id);S.kini=null;await laporTunda()}
    catch(e){S.kini=null;S.galat=`${j.nomor} terputus saat dicetak. Sambungkan printer lagi, lalu jawab bagian "Cek dulu".`;
      await rpc("booth_antre_tandai",{p_alat:ALAT,p_id:j.id,p_hasil:"cek",p_lembar:null}).catch(()=>{});await segar();break}
    await segar()}}
  catch(e){S.kini=null;S.net=pesan(e)}
  berjalan=false;render()}
async function segar(){try{const d=await rpc("booth_antre_meja",{p_alat:ALAT,p_cabang:S.cabang,p_mm:S.mm,p_rebut:false,p_no:S.no});if(!d.pilih)S.data=d}catch(e){S.net=pesan(e)}render()}

let kunci=null;const jagaLayar=async()=>{try{if(navigator.wakeLock&&document.visibilityState==="visible"&&!kunci){kunci=await navigator.wakeLock.request("screen");kunci.addEventListener("release",()=>{kunci=null})}}catch(e){}};
document.addEventListener("visibilitychange",()=>{jagaLayar();if(document.visibilityState==="visible")denyut()});document.addEventListener("click",jagaLayar);
(async()=>{S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kasir-auth",detectSessionInUrl:false}});
  const {data}=await S.sb.auth.getSession();S.layar=data&&data.session?"meja":"masuk";
  if(MG&&MG.hasil)try{await MG.masukkanBersama(S.sb);S.layar="meja"}catch(e){S.galat=pesan(e);S.layar=(await S.sb.auth.getSession()).data.session?"meja":"masuk"}
  S.sb.auth.onAuthStateChange((e,s)=>{if(!s&&S.layar!=="masuk"){S.layar="masuk";render(true)}});
  render(true);jagaLayar();denyut();setInterval(denyut,4000)})();
if(uji())window.MEJA=S;
})();
