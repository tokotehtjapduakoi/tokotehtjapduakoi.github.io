/* Jendela Tangan di dalam booth: add-on berbayar untuk semua frame (pemilik 26 Des 2026). booth.js memegang kamera, hitung mundur, dan jepretan;
   berkas ini membingkai jendela, menampilkan pengisiannya, dan menempelkan jendela ke foto serta klip Struk Hidup. */
(function(g){const J=g.BoothJendela;let P=null;
const KATA={id:{banyak:"Berapa jendela?",baru:"Foto baru",nyambung:"Nyambung",hapus:"Hapus jendela",isi:"Isi jendela berikutnya",f:{jendela:"Tanpa filter",koran:"Koran",uang:"Uang",saset:"Saset",campur:"Campur"},
    siap:"Sebentar, kameranya lagi belajar kenal tangan kalian",angkat:"Angkat dua tangan, bentuk kotak dengan jempol dan telunjuk",satu:"Satu tangan sudah kelihatan. Angkat satu lagi.",jauh:"Jauhkan kedua tangan sampai jadi kotak",cubit:"Pas? Cubit jempol dan telunjuk untuk mengunci",lagi:"Bikin satu jendela lagi, atau tekan tombol foto",tarik:"Tarik jari di layar untuk bikin jendela",gelap:"Tangannya belum kelihatan. Coba di tempat yang lebih terang, atau tarik jari di layar.",
    luar:"Foto belakang dulu. Berdiri di luar jendela, ya.",polos:"Siap ya!",masuk:(k,n)=>n>1?`Sekarang masuk ke jendela ${k} dari ${n}`:"Sekarang masuk ke jendelanya",jumlah:(a,b)=>`Jendela ${a} dari ${b}`},
  en:{banyak:"How many windows?",baru:"New photo",nyambung:"Blend in",hapus:"Remove window",isi:"Next window shows",f:{jendela:"No filter",koran:"Newspaper",uang:"Banknote",saset:"Sachet",campur:"Mixed"},
    siap:"One moment, the camera is learning to see your hands",angkat:"Raise both hands and make a box with your thumbs and index fingers",satu:"I can see one hand. Raise the other one.",jauh:"Move your hands apart to make a box",cubit:"Looks right? Pinch to lock it",lagi:"Make another window, or tap the photo button",tarik:"Drag on the screen to make a window",gelap:"I can't see your hands yet. Try a brighter spot, or drag on the screen.",
    luar:"Background photo first. Stay outside the windows.",polos:"Get ready!",masuk:(k,n)=>n>1?`Now step into window ${k} of ${n}`:"Now step into the window",jumlah:(a,b)=>`Window ${a} of ${b}`}};
const kata=l=>KATA[l]||KATA.id,awal=()=>({banyak:2,filter:"campur",nyambung:false});
const muat=()=>(P?Promise.resolve(P):import("./pelacak.mjs?v=1").then(m=>P=m)).then(m=>m.siapkan()).catch(e=>console.warn("Pelacak tangan:",e)),lepas=()=>{if(P)P.lepas()};

/* Bagian video/foto yang tampil di kotak berasio r (sama dengan object-fit:cover). */
const potong=(W,H,r)=>{const sw=Math.min(W,H*r),sh=sw/r;return{sx:(W-sw)/2,sy:(H-sh)/2,sw,sh}};
function datar(src,r,cermin,maks){const b=potong(src.videoWidth||src.width,src.videoHeight||src.height,r),k=Math.min(1,maks/Math.max(b.sw,b.sh)),c=J.kanvas(Math.round(b.sw*k),Math.round(b.sh*k)),x=c.getContext("2d");x.imageSmoothingQuality="high";if(cermin){x.translate(c.width,0);x.scale(-1,1)}x.drawImage(src,b.sx,b.sy,b.sw,b.sh,0,0,c.width,c.height);x.setTransform(1,0,0,1,0,0);return c}
const kecil=(c,maks)=>datar(c,c.width/c.height,false,maks);

const chip=(data,v,t,on,isi="")=>`<button type="button" class="chip${on?" on":""}" role="radio" aria-checked="${on}" data-${data}="${v}">${isi}<span>${t}</span></button>`;
const panel=(s,l)=>{const k=kata(l);return`<div class="kamera-gaya jendela-panel" id="kgaya"><div class="chips j-banyak" role="radiogroup" aria-label="${k.banyak}"><b>${k.banyak}</b>${[1,2,3,4,5,6,7].map(n=>chip("jbanyak",n,n,n===s.banyak)).join("")}</div>
  <div class="j-isi"><div class="chips" role="radiogroup" aria-label="${k.isi}">${chip("jisi","baru",k.baru,!s.nyambung)}${chip("jisi","nyambung",k.nyambung,s.nyambung)}</div><button type="button" class="chip" id="jhapus" disabled>${k.hapus}</button></div>
  <div class="chips j-filter" role="radiogroup" aria-label="Filter">${[...J.EFEK,"campur"].map(f=>chip("jfilter",f,k.f[f],f===s.filter,`<canvas data-jcontoh="${f}" width="96" height="72" aria-hidden="true"></canvas>`)).join("")}</div></div>`};

/* Tombol panel hidup sejak layar kamera tampil: ketukan tamu selagi kamera baru dibuka tetap tercatat. */
function ikat(layar,s,sesudah){const pilih=(data,ubah)=>layar.querySelectorAll(`[data-${data}]`).forEach(b=>b.onclick=()=>{ubah(b.dataset[data]);layar.querySelectorAll(`[data-${data}]`).forEach(z=>{const on=z===b;z.classList.toggle("on",on);z.setAttribute("aria-checked",String(on))});sesudah()});
  pilih("jbanyak",n=>s.banyak=Number(n));pilih("jisi",n=>s.nyambung=n==="nyambung");pilih("jfilter",n=>s.filter=n)}

/* Membingkai. o = {layar, video, kanvas, kataEl, rasio, cermin(), bahasa, pilihan, foto, hidup(), gerak(), penuh()}. penuh() dipanggil saat jendela terakhir terkunci. */
function bingkai(o){const k=kata(o.bahasa),s=o.pilihan,v=o.video,cv=o.kanvas,D=o.awal||[],x=cv.getContext("2d"),tahan=J.penahan(),W=o.rasio>1?1280:Math.round(1280*o.rasio),H=Math.round(W/o.rasio),mulai=performance.now(),langsung={};
  let jalan=true,siap=false,tarik=null,sentuh=null,lacak=null,tangan=[],giliran=0,contohPada=0,langsungPada=0;cv.width=W;cv.height=H;muat().then(()=>{siap=true});
  const kecilan=(maks=640)=>datar(v,o.rasio,o.cermin(),maks),bilang=t=>{if(o.kataEl.textContent!==t)o.kataEl.textContent=t},efekBaru=()=>s.filter==="campur"?J.EFEK[(o.foto*s.banyak+D.length)%J.EFEK.length]:s.filter;
  // Nyambung: selagi membingkai isinya kamera langsung; satu efek per giliran supaya ringan.
  const isiLangsung=(efek,t)=>{const a=langsung[efek];if(!a||(t-langsungPada>90&&t-a.t>90)){langsungPada=t;return(langsung[efek]={t,c:J.olah(kecilan(),efek,W>>1,H>>1)}).c}return a.c};
  const lukisBakal=(q,t,opsi)=>{const efek=efekBaru();J.lukis(x,W,H,{q,efek},s.nyambung?isiLangsung(efek,t):null,opsi)};
  const segar=()=>{const h=o.layar.querySelector("#jhapus");if(h)h.disabled=!D.length};
  const tambah=q=>{if(!jalan||D.length>=s.banyak)return;D.push({q,efek:efekBaru(),nyambung:s.nyambung});segar();o.gerak();if(D.length===s.banyak)o.penuh()};
  o.layar.querySelector("#jhapus").onclick=()=>{D.pop();tahan.ulang();segar()};segar();
  const titik=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.x)/r.width,y:(e.clientY-r.y)/r.height}};
  cv.onpointerdown=e=>{if(!jalan||D.length>=s.banyak)return;tarik=titik(e);cv.setPointerCapture(e.pointerId)};cv.onpointermove=e=>{if(tarik)sentuh=J.dariTarik(tarik,titik(e),D.length)};cv.onpointerup=cv.onpointercancel=()=>{const q=sentuh;tarik=sentuh=null;if(q)tambah(q)};
  const contoh=t=>{if(t-contohPada<350)return;contohPada=t;const L=o.layar.querySelectorAll("[data-jcontoh]"),c=L[giliran++%L.length];if(!c)return;const a=datar(v,4/3,o.cermin(),96),z=c.getContext("2d"),f=c.dataset.jcontoh;if(f!=="campur")return z.drawImage(J.olah(a,f,96,72),0,0);J.EFEK.forEach((e,i)=>z.drawImage(J.olah(a,e,96,72),i*24,0,24,72,i*24,0,24,72))};
  (function putar(t){if(!jalan||!o.hidup())return;requestAnimationFrame(putar);if(!v.videoWidth)return;x.clearRect(0,0,W,H);
    D.forEach(j=>J.lukis(x,W,H,j,j.nyambung?isiLangsung(j.efek,t):null));contoh(t);if(D.length>=s.banyak)return;
    if(sentuh)return lukisBakal(sentuh,t,{sudut:1});
    if(P){const T=P.cari(v,potong(v.videoWidth,v.videoHeight,o.rasio),t,o.cermin());if(T){tangan=T;if(T.length)o.gerak();lacak=tahan.langkah(J.dariTangan(T),t,J.bukaan(T));if(lacak.kunci){const q=lacak.q;lacak=null;return tambah(q)}}P.gantiBilaButa(t,mulai)}
    if(lacak&&lacak.q)lukisBakal(lacak.q,t,{sudut:1,maju:lacak.maju});
    for(const T of tangan)for(const i of[4,8]){x.beginPath();x.arc(T[i].x*W,T[i].y*H,15,0,7);x.fillStyle="#F2B632";x.fill();x.lineWidth=5;x.strokeStyle="#1B1410";x.stroke()} // ujung jari sudah terbaca
    const awas=P&&P.info;bilang(lacak&&lacak.q?k.cubit:awas&&awas.cadangan||siap&&!P?k.tarik:!siap?k.siap:tangan.length===1?k.satu:tangan.length>1&&!D.length?k.jauh:D.length?`${k.jumlah(D.length,s.banyak)}. ${k.lagi}`:!awas.pernah&&t-Math.max(mulai,awas.siapSejak)>12000?k.gelap:k.angkat)
  })(performance.now());
  return{daftar:D,video:v,sesuaikan(){if(D.length>=s.banyak){D.length=Math.max(0,s.banyak-1);segar()}},berhenti(){jalan=false;cv.onpointerdown=cv.onpointermove=cv.onpointerup=cv.onpointercancel=null;return D},bersih(){x.clearRect(0,0,W,H)}}}

/* Mengisi: foto belakang ditahan, kamera langsung hanya tampil di jendela yang sedang diisi. */
function pengisi(o,latar,D){const cv=o.kanvas,W=cv.width,H=cv.height,x=cv.getContext("2d"),kecilLatar=kecil(latar,1280),L=D.map(j=>j.nyambung?J.olah(kecilLatar,j.efek,W,H):null);let aktif=-1,jalan=true,kini=null;
  (function putar(t){if(!jalan||!o.hidup())return;requestAnimationFrame(putar);x.drawImage(kecilLatar,0,0,W,H);
    D.forEach((j,i)=>{let isi=L[i];if(i===aktif&&!isi&&o.video.videoWidth){if(!kini||t-kini.t>70)kini={t,c:J.olah(datar(o.video,o.rasio,o.cermin(),640),j.efek,W>>1,H>>1)};isi=kini.c}J.lukis(x,W,H,j,isi,{aktif:i===aktif})})})(performance.now());
  return{isi:L,masuk(i){aktif=i;kini=null},jadi(i,c){L[i]=kecil(c,1280);aktif=-1},berhenti(){jalan=false;x.clearRect(0,0,W,H)}}}

/* Klip Struk Hidup: foto belakangnya bergerak, jendelanya ikut tampil. Dikerjakan bertahap supaya layar tidak membeku. */
async function tempelKlip(K,h,cermin){const R=[];for(let n=0;n<K.length;n++){const c=datar(K[n],h.rasio,cermin,640),x=c.getContext("2d"),asli=h.D.some(j=>j.nyambung)?kecil(c,640):null,E={};K[n].width=K[n].height=0;
    h.D.forEach((j,i)=>J.lukis(x,c.width,c.height,j,j.nyambung?E[j.efek]||(E[j.efek]=J.olah(asli,j.efek,c.width,c.height)):h.isi[i]));R.push(c);if(n%6===5)await new Promise(ok=>setTimeout(ok,0))}return R}
g.BoothJendelaSesi={kata,awal,muat,lepas,potong,datar,kecil,panel,ikat,bingkai,pengisi,tempelKlip};
})(window);
