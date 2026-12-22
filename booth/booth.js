/* iPadBooth kiosk · Tjap Dua Koi.
   Alur: staf masuk sekali → iPad disetujui pemilik → layar sambut (pelanggan, tanpa login) →
   persetujuan → gaya → tema → kamera (+ Motion) → tinjau/ulang → unggah → QR. */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{},I=window.BoothInti,K=window.BoothKamera,R=window.BoothKomposisi;
const $=id=>document.getElementById(id);
// Umpan balik ketukan (assets/gerak.js). Gagal dimuat = semua no-op.
const G=window.Gerak||{goyang(){},stempel(){},centang(){},getar(){},layar(){},pop(){}};
/* Rasa: bunyi kecil (WebAudio, tanpa file) + getar. Android: navigator.vibrate lewat Gerak. iPhone/iPad tidak punya vibrate:
   klik label <input switch> tersembunyi memicu haptic sistem (iOS 18), hanya bisa di dalam ketukan. Bisu diingat di perangkat. */
const Rasa=(()=>{let ac=null,bisu=false,sakelar=null;try{bisu=localStorage.getItem("booth.bisu")==="1"}catch(e){}
  const ctx=()=>{if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;try{ac=new A()}catch(e){return null}}
    if(ac.state==="suspended")ac.resume().catch(()=>{});return ac};
  function nada(f,ms,vol,mulai,tipe){const c=ctx();if(!c)return;const t0=c.currentTime+(mulai||0),o=c.createOscillator(),g=c.createGain();
    o.type=tipe||"sine";o.frequency.setValueAtTime(f,t0);g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(vol,t0+.006);
    g.gain.exponentialRampToValueAtTime(.0001,t0+ms/1000);o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+ms/1000+.03)}
  function rana(){const c=ctx();if(!c)return;const n=Math.floor(c.sampleRate*.09),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;f.type="bandpass";f.frequency.value=2400;g.gain.value=.14;
    s.connect(f);f.connect(g);g.connect(c.destination);s.start();nada(1700,35,.035,0,"square")}
  const BUNYI={tik:()=>nada(880,70,.05),rana,sukses:()=>{nada(660,160,.05);nada(990,260,.05,.12)},
    galat:()=>{nada(240,130,.06,0,"triangle");nada(180,180,.06,.15,"triangle")}};
  const GETAR={tik:12,rana:20,sukses:"sukses",galat:"galat"};
  function haptik(){if(navigator.vibrate)return;
    if(!sakelar){sakelar=document.createElement("label");sakelar.setAttribute("aria-hidden","true");
      sakelar.style.cssText="position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      sakelar.innerHTML='<input type="checkbox" switch tabindex="-1">';document.body.appendChild(sakelar)}
    try{sakelar.click()}catch(e){}}
  return{haptik,siap:ctx,get bisu(){return bisu},
    atur(v){bisu=!!v;try{localStorage.setItem("booth.bisu",bisu?"1":"0")}catch(e){}},
    bunyi(j){if(!bisu)try{BUNYI[j]&&BUNYI[j]()}catch(e){}},
    rasa(j){this.bunyi(j);G.getar(GETAR[j]||10)}};
})();
// Ketukan tombol: haptic iPhone/iPad + buka kunci audio (iOS hanya mengizinkan bunyi setelah ketukan pertama).
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("button,[role=button],.ajak,.layar-penuh.sambut")){Rasa.siap();Rasa.haptik()}},true);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tunda=ms=>new Promise(ok=>setTimeout(ok,ms));
const putus=e=>/Failed to fetch|NetworkError|Load failed|network error/i.test((e&&e.message)||String(e));
// Pesan dari server (RAISE, bahasa Indonesia) ditampilkan apa adanya; galat teknis (Postgres/JS, bahasa Inggris) diganti kalimat umum.
const teknis=m=>/duplicate key|violates|constraint|syntax|relation |column |function |permission denied|undefined|null|TypeError|JWT|PGRST|is not a function/i.test(m);
const pesanGalat=e=>{const m=(e&&e.message)||String(e);if(putus(e))return "Koneksi internet bermasalah.";
  if(teknis(m)){console.error(e);return "Ada gangguan di sistem. Coba sekali lagi, atau panggil kru kami."}return m};
const HASIL_DETIK=90;

const S={sb:null,user:null,device:null,kiosk:null,screen:"muat",lang:"id",galat:"",sibuk:false,
  layout:null,tema:null,overlay:null,sesi:null,shots:[],motion:null,motionMime:null,
  atur:{filter:null,brightness:1,contrast:1,saturation:1},teks:"",tanggal:true,setuju:false,
  hasil:null,fotoUrl:null,jalan:false,hadap:"user",giliran:0,muka:[],cermin:[],motionCermin:false,
  struk:"kop",arah:"v",strukMm:80,kartu:null,kartuNama:"",elemen:"air",judul:"",pemeran:"",artis:"",lagu:""};
// Cermin hanya untuk kamera depan (seperti kaca); kamera belakang tidak pernah dibalik.
const cerminAktif=()=>S.hadap==="user"&&st().mirror!==false;
let logo=null,diamSejak=Date.now(),hasilSampai=0;
const t=(k,isi)=>I.t(S.lang,k,isi);
const st=()=>(S.kiosk&&S.kiosk.settings)||{};
// Setelan cetak pemilik (booth_settings.print). Server lama tanpa kolom: cetak struk tetap ada, otomatis mati, 4R disembunyikan.
const cetakAtur=()=>{const p={aktif:true,otomatis:false,salinan:1,struk_mm:80,foto:false,mutu:"tajam",...(st().print||{})};window.BOOTH_STRUK_MM=p.struk_mm;window.BOOTH_MUTU=p.mutu;return p};
// TV Karavan: tamu memilih sendiri tampil di TV toko / boleh diunggah ke IG (bawaan: tidak). Izin terpisah, bisa dicabut dari halaman QR.
const IZIN={id:{tanya:"Mau ikut tampil?",tv:"Tampil di TV karavan",ig:"Boleh masuk IG @tjapduakoi"},
  en:{tanya:"Want to be featured?",tv:"Show me on the caravan TV",ig:"OK to post on IG @tjapduakoi"}};
const tz=k=>(IZIN[S.lang]||IZIN.id)[k];
// Cetakan Hidup (22 Des 2026): QR kenangan ikut tercetak di semua cetakan; video gerak disimpan lebih lama dari foto.
const HIDUP={id:{qr:"Scan, fotomu bergerak",struk:"Scan: fotomu bergerak",setuju:n=>`Video gerak disimpan ${n} hari supaya cetakanmu tetap bisa bergerak saat QR-nya di-scan.`},
  en:{qr:"Scan to see it move",struk:"Scan: see your photo move",setuju:n=>`The motion clip is kept for ${n} days so your print still moves when its QR is scanned.`}};
const th=k=>(HIDUP[S.lang]||HIDUP.id)[k];
// Beranda booth (pemilik 19 Des): "kamera" = cermin langsung + hiasan koi; "hemat" = layar koi tanpa kamera. Disimpan per iPad.
const CERMIN={id:"Cermin saja, belum ada foto yang diambil.",en:"Just a mirror. No photo has been taken yet."};
const beranda=()=>{try{return localStorage.getItem("booth.beranda")==="hemat"?"hemat":"kamera"}catch(e){return "kamera"}};
function aturCermin(){const m=$("mulai");if(S.screen!=="sambut"||!m||beranda()==="hemat"||document.visibilityState==="hidden")return BoothCermin.mati();
  BoothCermin.nyala($("cermin"),hidup=>{const x=$("mulai");if(x)x.classList.toggle("hidup",hidup)})}
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}

function deviceId(){let id=null;try{id=localStorage.getItem("booth.device")}catch(e){}
  if(!/^[0-9a-f]{32}$/.test(id||"")){const b=new Uint8Array(16);crypto.getRandomValues(b);
    id=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");try{localStorage.setItem("booth.device",id)}catch(e){}}
  return id}

/* ---------- Render ---------- */
function ke(layar){S.screen=layar;if(layar!=="sambut")BoothCermin.mati();diamSejak=Date.now();render()}
function render(){const a=$("app");a.dataset.layar=S.screen;
  const v=V[S.screen];a.innerHTML=v?v():"";const b=B[S.screen];if(b)b();
  const bb=$("bunyi");if(bb)bb.onclick=e=>{e.stopPropagation();Rasa.atur(!Rasa.bisu);const on=!Rasa.bisu;bb.setAttribute("aria-pressed",String(on));
    bb.innerHTML=ikon(on?"suara":"bisu");G.pop(bb);if(on)Rasa.bunyi("tik")};
  if(S.screen==="galat")Rasa.rasa("galat");
  const f=a.querySelector("[autofocus]");if(f)f.focus()}
const brand=()=>`<div class="merek"><span class="merek-logo stempel-teh" id="logo-staf" aria-hidden="true">茶</span><span>iPadBooth<small>Tjap Dua Koi</small></span></div>`;
/* Ikon garis sederhana (24x24, warna ikut teks). */
const IKON={
  kamera:'<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  bintang:'<path d="M12 3.5l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.2l-5.1 2.7 1.1-5.6-4.2-3.9 5.7-.7z"/>',
  qr:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5M20 14v6h-6M17 18h.01"/>',
  perisai:'<path d="M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/><path d="M9 12.2l2.1 2.1 4-4.2"/>',
  jam:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  hapus:'<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>',
  bingkai:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><rect x="8" y="6" width="8" height="8"/><path d="M9.5 17.5h5"/>',
  tiket:'<path d="M3.5 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4V18h17v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6h-17z"/><path d="M14.5 6v12" stroke-dasharray="2 2"/>',
  palet:'<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.6-1 1-2-.7-1.2 0-2.5 1.5-2.5H17a3.8 3.8 0 0 0 3.5-3.8c0-4.8-3.8-8.7-8.5-8.7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.3" r="1"/><circle cx="14.8" cy="7.6" r="1"/>',
  pena:'<path d="M4.5 19.5l4-1 10.5-10.5-3-3L5.5 15.5z"/><path d="M14 7l3 3"/>',
  seru:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.3v.2"/>',
  kru:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
  suara:'<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  bisu:'<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 10l4 4M20 10l-4 4"/>'
};
const ikon=n=>`<svg class="ik" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[n]||""}</svg>`;
// Logo koi asli (gambar tangan) berenang pelan di belakang judul layar sambut. Bukan ilustrasi baru dari kode.
const sepasangKoi=()=>`<div class="koi-renang" aria-hidden="true"><img src="../assets/logo.png" alt=""></div>`;
// Harga produk termurah (sudah ada di data kiosk; tanpa panggilan server baru).
const hargaMulai=()=>{if(!st().pay_enabled)return 0;const hs=(S.kiosk&&S.kiosk.produk||[]).map(p=>Number(p.price)).filter(n=>n>0);return hs.length?Math.min(...hs):0};
/* Jejak langkah pelanggan: setuju → (tiket) → gaya → (tema) → foto → QR. */
function jejak(kini,ringkas){const L=["setuju",...(st().pay_enabled?["tiket"]:[]),"gaya",...(S.layout==="receipt"||(S.kiosk&&S.kiosk.themes||[]).length>1?["tema"]:[]),"foto","qr"];
  const i=L.indexOf(kini);if(i<0)return "";const nama={setuju:"jejakSetuju",tiket:"jejakTiket",gaya:"jejakGaya",tema:S.layout==="receipt"?"jejakStruk":"jejakTema",foto:"jejakFoto",qr:"jejakQr"};
  return `<ol class="jejak${ringkas?" ringkas":""}" aria-label="${esc(t("jejakLabel",{i:i+1,n:L.length}))}">${L.map((k,j)=>`<li class="${j<i?"lewat":j===i?"kini":""}"${j===i?' aria-current="step"':""}>
    <span class="titik">${j<i?"✓":j+1}</span><span class="nama">${esc(t(nama[k]))}</span></li>`).join("")}</ol>`}
// Harga singkat untuk badge bulat: 8000 → "8rb" (EN "8k"), 12500 → "12,5rb".
const rb=n=>{n=Math.round(Number(n)||0);if(n<1000)return String(n);const k=Math.round(n/100)/10;return S.lang==="en"?k+"k":String(k).replace(".",",")+"rb"};
const badgeHarga=(n,mulai)=>`<span class="badge-harga" aria-label="${esc(mulai?t("qrisAjakMulai",{rp:rupiah(n)}):rupiah(n))}">${mulai?`<small aria-hidden="true">${esc(t("hargaMulaiKecil"))}</small>`:""}<span aria-hidden="true">${esc(rb(n))}</span></span>`;
const kepala=kini=>`<div class="atas">${brand()}${jejak(kini)}<button type="button" class="g-bisu" data-g-bisu aria-label="Bunyi"></button></div>`;
const sisaQris=()=>{const q=S.qris;if(!q||!q.sejak)return "15:00";const d=Math.max(0,Math.ceil((15*60e3-(Date.now()-q.sejak))/1000));
  return Math.floor(d/60)+":"+String(d%60).padStart(2,"0")};
const tombolBunyi=()=>{const en=S.lang==="en",on=!Rasa.bisu;
  return `<button type="button" class="chip bunyi" id="bunyi" aria-pressed="${on}" aria-label="${en?"Sound":"Bunyi"}">${ikon(on?"suara":"bisu")}</button>`};
const tombolKembali=k=>`<button type="button" class="btn ghost" id="kembali" data-ke="${k}">${esc(t("kembali"))}</button>`;

const V={
  muat:()=>`<div class="layar-penuh pemuat" role="status"><div class="tinta" aria-hidden="true"><img src="../assets/logo.png" alt=""></div><p class="muted">Membuka iPadBooth…</p></div>`,
  masuk:()=>`<div class="panel-staf">${brand()}<h1>Masuk kru</h1>
    <p class="muted">Login sekali dengan akun staf. Setelah itu iPad siap dipakai pelanggan.</p>
    <form id="fm"><label>Email<input id="em" name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
    <label>Kata sandi<input id="pw" name="password" type="password" autocomplete="current-password" required></label>
    <label>Nama perangkat (opsional)<input id="nm" name="perangkat" maxlength="40" autocomplete="off" placeholder="mis. iPad Lampion / HP kru…"></label>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <button class="btn" id="fb">Masuk</button>
    <p class="small muted minta-akun">Butuh akun? Minta ke pemilik (Kasir Koi → Atur → Staf).</p></form></div>`,
  tunggu:()=>{const cabut=S.kiosk&&S.kiosk.device==="revoked";
    return `<div class="panel-staf">${brand()}<h1>${cabut?"iPad ini diblokir":"Menunggu persetujuan pemilik"}</h1>
    <p class="muted">${cabut?"Minta pemilik membuka blokir di Pemilik Booth → Perangkat.":"Minta pemilik menyetujui iPad ini di Pemilik Booth → Perangkat, lalu tekan Cek lagi."}</p>
    <p class="kode">Kode iPad: ${esc(S.device.slice(0,4).toUpperCase())}-${esc(S.device.slice(4,8).toUpperCase())}</p>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <div class="baris"><button class="btn" id="cek">Cek lagi</button><button class="btn ghost" id="keluar">Keluar</button></div></div>`},
  rawat:()=>`<div class="layar-penuh sambut">${brand()}<h1 class="judul-besar">${esc(t("rawat"))}</h1>
    <p class="muted">${esc(st().maintenance_note||"")}</p><button class="btn ghost kecil" id="cek">Cek lagi</button></div>`,
  sambut:()=>{const mulaiRp=hargaMulai();return `<div class="layar-penuh sambut" id="mulai">
    <video class="cermin-video" id="cermin" playsinline muted aria-hidden="true" tabindex="-1"></video>
    <div class="cermin-hias" aria-hidden="true"><img class="ch-awan a" src="aset/sambut-awan.webp" alt=""><img class="ch-awan b" src="aset/sambut-awan.webp" alt="">
      <img class="ch-koi atas" src="aset/sambut-koi-atas.webp" alt=""><img class="ch-koi bawah" src="aset/sambut-koi-bawah.webp" alt=""></div>
    <div class="sambut-atas">${brand()}<div class="bahasa" role="group" aria-label="Bahasa">
      ${["id","en"].map(l=>`<button type="button" class="chip${S.lang===l?" on":""}" data-lang="${l}">${l.toUpperCase()}</button>`).join("")}${tombolBunyi()}</div></div>
    ${sepasangKoi()}
    <div class="sambut-isi"><p class="slogan">${esc(t("slogan"))}</p><h1 class="judul-besar">${esc(t("sambut"))}</h1>
    <p class="sambut-moto">${esc(t("sambutSlogan"))}</p>
    <button type="button" class="ajak"><span class="denyut" aria-hidden="true"></span>${esc(t("mulai"))}</button>
    <ol class="sambut-langkah">${[["bingkai","sambutLangkah1"],["kamera","sambutLangkah2"],["qr","sambutLangkah3"]].map(([ik,k],i)=>
      `<li><span class="sl-ikon">${ikon(ik)}</span><span><small>0${i+1}</small>${esc(t(k))}</span></li>`).join("")}</ol>
    ${mulaiRp?`<p class="sambut-harga">${badgeHarga(mulaiRp,true)}</p>`:""}
    <p class="cermin-ket">${esc(CERMIN[S.lang]||CERMIN.id)}</p></div>
    <div class="sambut-bawah" aria-hidden="true"><span>写</span><span>体</span><span>集</span></div></div>`},
  setuju:()=>{const hari=st().retention_days||14;return `<div class="layar langkah">${kepala("setuju")}
    <div class="setuju-kartu">
      <span class="lencana-ikon">${ikon("perisai")}</span><h1>${esc(t("setuju"))}</h1>
      <p class="lead">${esc(t("setujuLead"))}</p>
      <ul class="fakta">${[["jam","setujuFakta1","setujuFakta1b"],["qr","setujuFakta2","setujuFakta2b"],["hapus","setujuFakta3","setujuFakta3b"]].map(([ik,a,b])=>
        `<li><span class="fakta-ikon">${ikon(ik)}</span><span><b>${esc(t(a,{hari}))}</b><small>${esc(t(b,{hari}))}</small></span></li>`).join("")}</ul>
      ${st().motion_enabled!==false?`<p class="small muted setuju-video">${esc(th("setuju")(st().motion_retention_days||90))}</p>`:""}
      <label class="cek cek-kotak"><input type="checkbox" id="ok" ${S.setuju?"checked":""}><span>${esc(t("setujuCek"))}</span></label></div>
    <div class="baris">${tombolKembali("sambut")}<button class="btn" id="lanjut" ${S.setuju?"":"disabled"}>${esc(t("lanjut"))}</button></div></div>`},
  tiket:()=>{const min=hargaMulai(),qris=!!st().pay_qris,no=qris?[1,2,3]:[0,1,2];
    // Poin per produk hanya ditampilkan bila datanya ikut terkirim ke kiosk (tanpa panggilan server baru).
    const poin=(S.kiosk&&S.kiosk.produk||[]).map(p=>Number(p.points)).filter(n=>n>0),minPoin=st().pay_points!==false&&poin.length?Math.min(...poin):0;
    const nomor=n=>`<span class="bulat" aria-hidden="true">${n}</span>`;
    return `<div class="layar langkah layar-tiket">${kepala("tiket")}
    <h1>${esc(t("tiketPilih"))}</h1><p class="lead">${esc(t("tiketPilihIsi"))}</p>
    <div class="pilihan-tiket${qris?"":" dua"}">
    ${qris?`<section class="opsi opsi-utama ajak-qris" aria-labelledby="qris-ajak-judul">
      <div class="opsi-kepala">${nomor(no[0])}<span class="opsi-ikon">${ikon("qr")}</span>${min?badgeHarga(min,true):""}</div>
      <h2 id="qris-ajak-judul">${esc(t("qrisAjak"))}</h2>
      <ol class="langkah-bulat kecil">${["qrisLangkah1","qrisLangkah2","qrisLangkah3"].map((k,i)=>`<li><span class="bulat">${i+1}</span><span>${esc(t(k))}</span></li>`).join("")}</ol>
      <button type="button" class="btn lebar" id="qris-sini">${esc(t("qrisSini"))}</button></section>`:""}
    <section class="opsi opsi-kode" aria-labelledby="kode-judul">
      <div class="opsi-kepala">${nomor(no[1])}<span class="opsi-ikon">${ikon("tiket")}</span></div>
      <h2 id="kode-judul">${esc(t("tiketAtau"))}</h2><p class="opsi-isi">${esc(t("tiketKodeIsi"))}</p>
      <form id="ftk" class="kolom" autocomplete="off">
        <label><span class="visually-hidden">${esc(t("tiketKode"))}</span><input id="kode" class="kode-tiket" maxlength="6" autocapitalize="characters" spellcheck="false"
          placeholder="••••••" value="${esc(S.tiket||"")}" aria-describedby="tkerr" autofocus></label>
        <p class="err" id="tkerr" role="alert">${esc(S.tiketGalat||"")}</p>
        <button class="btn lebar" id="tkok">${esc(t("tiketCek"))}</button></form></section>
    <section class="opsi opsi-member" aria-labelledby="member-judul">
      <div class="opsi-kepala">${nomor(no[2])}<span class="opsi-logo stempel-teh" aria-hidden="true">茶</span>${minPoin?`<span class="chip-mini">${esc(t("tiketMemberPoin",{n:minPoin}))}</span>`:""}</div>
      <h2 id="member-judul">${esc(t("tiketMemberJudul"))}</h2>
      <div class="opsi-member-isi"><div class="qr" id="qrbeli" aria-hidden="true"></div><p class="opsi-isi">${esc(t("tiketMemberIsi"))}</p></div></section>
    </div>
    <div class="baris">${tombolKembali("setuju")}</div></div>`},
  produk:()=>`<div class="layar langkah">${kepala("tiket")}<p class="chip-info">${esc(t("produkLangkah"))}</p><h1>${esc(t("produkJudul"))}</h1>
    <p class="lead">${esc(t("produkIsi"))}</p>
    <div class="kisi-produk">${produkSini().map(p=>{const n=I.gayaPaket(p.layouts).length;return `<button type="button" class="kartu-produk" data-produk="${esc(p.id)}">
      ${I.ikonLayout(I.gayaWakil(p.layouts))}<span class="isi"><span>${esc(p.name)}</span><b>${esc(rupiah(p.price))}</b>
      ${n>1?`<span class="chip-mini">${esc(t("produkGaya",{n}))}</span>`:""}
      <small>${esc((p.layouts||[]).map(l=>t(l)).join(" · "))}</small></span></button>`}).join("")}</div>
    <div class="baris">${tombolKembali("tiket")}</div></div>`,
  qris:()=>{const q=S.qris||{};return `<div class="layar langkah">${kepala("tiket")}<p class="chip-info">${esc(t("qrisLangkahIni"))}</p>
    <h1>${esc(t("qrisJudul",{rp:rupiah(q.amount),produk:q.name||""}))}</h1>
    <div class="qris-kiosk"><div class="qris-bingkai"><img class="qris-gambar" src="aset/qris.png" alt="QRIS Toko Teh Tjap Dua Koi" width="784" height="785">
        <p class="qris-total"><small>${esc(t("qrisTotal"))}</small><b>${esc(rupiah(q.amount))}</b></p></div>
      <div class="kolom"><p>${esc(t("qrisIsi"))}</p>
        <div class="kode-stempel"><p class="muted small">${esc(t("qrisKode"))}</p>
        <p class="kode-qris" aria-label="${esc(t("qrisKode"))} ${esc((q.code||"").split("").join(" "))}">${esc(q.code||"······")}</p></div>
        <p class="qris-tunggu"><span class="denyut" aria-hidden="true"></span><span class="small" id="qris-status" role="status">${esc(q.pesan||t("qrisTunggu"))}</span></p>
        <p class="small muted" id="qris-sisa">${esc(t("qrisSisa",{w:sisaQris()}))}</p></div></div>
    <div class="baris"><button type="button" class="btn ghost" id="qris-batal">${esc(t("batal"))}</button></div></div>`},
  gaya:()=>`<div class="layar langkah">${kepala("gaya")}<h1>${esc(t("pilihGaya"))}</h1>
    <p class="lead">${esc(t("gayaIsi"))}${S.tiketGaya?` <span class="chip-mini">${esc(t("gayaTiket"))}</span>`:""}</p>
    <div class="kisi-gaya">${I.LAYOUT_URUT.filter(l=>!S.tiketGaya||S.tiketGaya.includes(l)).map(l=>{const n=I.tataLetak(l).shots;
      return `<button type="button" class="kartu-gaya" data-layout="${l}">
      ${ikonLayout(l)}<span>${esc(t(l))}</span><span class="chip-mini" aria-hidden="true">${ikon("kamera")}${esc(n===1?t("fotoN1"):t("fotoN",{n}))}</span></button>`}).join("")}</div>
    <div class="baris">${tombolKembali("setuju")}</div></div>`,
  // Struk Kenangan: pelanggan cukup memilih jenis struk (tema warna tidak berpengaruh ke struk, jadi dilewati). Lapor pemilik 8 Des.
  struk:()=>`<div class="layar langkah">${kepala("tema")}<h1>${esc(t("pilihStruk"))}</h1>
    <p class="lead">${S.lang==="en"?"Choose the orientation, then a frame.":"Pilih arahnya, lalu pilih frame-nya."}</p>
    <div class="chips arah-struk" role="radiogroup" aria-label="${S.lang==="en"?"Orientation":"Arah"}">${[["v","Tegak","Portrait"],["h","Mendatar","Landscape"]].map(([a,id,en])=>`<button type="button" class="chip${S.arah===a?" on":""}" role="radio" aria-checked="${S.arah===a}" data-arah="${a}">${S.lang==="en"?en:id}</button>`).join("")}</div>
    <div class="kisi-tema kisi-struk kisi-frame${S.arah==="h"?" mendatar":""}">${SB.URUT.map(j=>{const n=SB.DESAIN[j][2];return `<button type="button" class="kartu-tema" data-struk-pilih="${j}">
        <img src="struk/${j}-${S.arah}-kecil.webp" alt="" loading="lazy"><span>${esc(namaStruk(j))}</span><small>${n}${S.lang==="en"?n===1?" photo":" photos":" foto"}</small></button>`}).join("")}</div>
    <div class="baris">${tombolKembali("gaya")}</div></div>`,
  tema:()=>{const tm=(S.kiosk.themes||[]);
    return `<div class="layar langkah">${kepala("tema")}<h1>${esc(t("pilihTema"))}</h1>
    <p class="lead">${ikon("bingkai")} ${esc(t("temaIsi",{gaya:t(S.layout)}))}</p>
    <div class="kisi-tema">${tm.map(x=>`<button type="button" class="kartu-tema" data-tema="${esc(x.id)}">
        <canvas data-pv="${esc(x.id)}" aria-hidden="true"></canvas><span>${esc(x.name)}</span></button>`).join("")}</div>
    <div class="baris">${tombolKembali("gaya")}</div></div>`},
  kamera:()=>`<div class="layar-kamera"><div class="bidik${lukisan()?" lukisan":""}" id="bidik" style="--rasio:${rasioSlot(0)}"><video id="vid" playsinline muted autoplay class="${cerminAktif()?"cermin":""}"></video><canvas id="lensa" aria-hidden="true"></canvas>
      ${lukisan()?`<img id="lubang" alt="" src="${LK.berkas(S.giliran)}">`:`<span class="garis-mata" aria-hidden="true"><span>${esc(t("bidikMata"))}</span></span>`}</div>
    <div class="kamera-atas"><span class="label" id="ke"></span><span class="kamera-kanan"><span class="label" id="rek" hidden><span aria-hidden="true">● </span>MOTION</span>${tombolBunyi()}</span></div>
    <div class="hitung" id="hitung" aria-live="assertive"></div><div class="kilat" id="kilat"></div>
    <p class="kamera-petunjuk" id="kpetunjuk">${ikon("kamera")}<span>${esc(t(lukisan()?"lukisanPetunjuk":"kameraPetunjuk"))}</span></p>
    ${lukisan()?`<div class="kamera-gaya" id="kgaya"><label class="besar-wajah"><span>${esc(t("besarWajah"))}</span><input type="range" id="besar" min="${LK.Z[0]}" max="${LK.Z[1]}" step="0.05" value="1"></label></div>`:window.BoothFisheye?`<div class="kamera-gaya" id="kgaya">${chipLensa()}${chipSuasana()}</div>`:""}
    <div class="kamera-bawah" id="kbawah"><button class="btn ghost" id="batal">${esc(t("batal"))}</button>
      <button class="tombol-jepret" id="jepret" aria-label="${esc(t("ambil"))}"></button>
      <span class="ruang"><button class="btn ghost" id="ganti" hidden><span aria-hidden="true">⟲ </span>${esc(t("ganti"))}</button></span></div></div>`,
  tinjau:()=>`<div class="layar tinjau"><div class="tinjau-pratinjau"><canvas id="pv"></canvas></div>
    <div class="tinjau-atur"><div class="tinjau-kepala">${jejak("foto",true)}<h1>${esc(t("tinjau"))}</h1><p class="lead">${esc(t("tinjauIsi"))}</p></div>
      <section class="grup"><h2 class="grup-judul">${ikon("kamera")}${esc(t("grpJepretan"))}</h2>
      <div class="jepretan">${S.shots.map((s,i)=>`<div class="mini"><canvas data-mini="${i}"></canvas>
        <button type="button" class="btn ghost kecil" data-ulang="${i}">${esc(t("ulang"))}</button></div>`).join("")}</div></section>
      ${lukisan()?"":`<section class="grup"><h2 class="grup-judul">${ikon("palet")}${esc(t("grpWarna"))}</h2>
      ${window.BoothFisheye?`<p class="lbl">${esc(t("lensa"))}</p>${chipLensa()}<p class="lbl">${esc(t("suasana"))}</p>${chipSuasana()}
        <label class="geser"><span>${esc(t("gelap"))}</span><input type="range" min="0" max="1" step="0.05" value="${S.atur.gelap||0}" data-atur="gelap"></label>`:""}
      <p class="lbl">${esc(t("filter"))}</p><div class="chips">${FILTER_BOOTH.map(f=>`<button type="button" class="chip${filterAktif()===f?" on":""}" data-filter="${f}">${esc(t(f))}</button>`).join("")}</div>
      ${S.layout==="receipt"?"":["brightness:terang","contrast:kontras"].map(p=>{const [k,l]=p.split(":");
        return `<label class="geser"><span>${esc(t(l))}</span><input type="range" min="0.7" max="1.3" step="0.05" value="${S.atur[k]}" data-atur="${k}"></label>`}).join("")}</section>`}
      ${S.layout==="receipt"?`<p class="small muted">${esc(berbingkai()?"Frame: "+namaStruk(S.struk):t("strukDipilih",{nama:namaStruk(S.struk)}))}</p>`:`
      <section class="grup"><h2 class="grup-judul">${ikon("pena")}${esc(t("grpTulisan"))}</h2>
      ${S.layout==="card"?`<label>${esc(t("namaKartu"))}<input id="nama" maxlength="20" value="${esc(S.kartuNama)}" autocomplete="off"></label>
        <p class="lbl">${esc(t("elemen"))}</p><div class="chips">${I.ELEMEN_URUT.map(e=>`<button type="button" class="chip${S.elemen===e?" on":""}" data-elemen="${e}">${esc(I.ELEMEN[e][S.lang])}</button>`).join("")}</div>
        ${S.kartu?`<p class="small muted">${esc(S.kartu.rarity)} · ${esc(S.kartu.serial)}</p>`:""}`:""}
      ${S.layout==="poster"?`<label>${esc(t("judulAdegan"))}<input id="judul" maxlength="40" value="${esc(S.judul)}" autocomplete="off"></label>
        <label>${esc(t("pemeran"))}<input id="pemeran" maxlength="40" value="${esc(S.pemeran)}" autocomplete="off"></label>`:""}
      ${S.layout==="tiket"?`<label>${esc(t("artis"))}<input id="artis" maxlength="40" value="${esc(S.artis)}" autocomplete="off"></label>
        <label>${esc(t("lagu"))}<input id="lagu" maxlength="40" value="${esc(S.lagu)}" autocomplete="off"></label>`:""}
      <label>${esc(t("pesan"))}<input id="teks" maxlength="40" value="${esc(S.teks)}" autocomplete="off"></label>
      <label class="cek"><input type="checkbox" id="tgl" ${S.tanggal?"checked":""}><span>${esc(t("tanggal"))}</span></label></section>`}
      ${S.motion?`<p class="small chip-gerak"><span aria-hidden="true">✦ </span>${esc(t("gerak"))}</p>`:(S.motionTidak?`<p class="small muted">${esc(t("tanpaGerak"))}</p>`:"")}
      <div class="baris tinjau-aksi"><button class="btn ghost" id="batal">${esc(t("batal"))}</button><button class="btn" id="simpan">${ikon("bintang")}${esc(t("simpan"))}</button></div></div></div>`,
  proses:()=>`<div class="layar-penuh sambut proses"><div class="tinta" aria-hidden="true"><img src="../assets/logo.png" alt=""></div><h1>${esc(t("proses"))}</h1>
    <p class="muted">${esc(t("prosesIsi"))}</p><p class="kode small" id="prog">${esc(t("unggah",{p:0}))}</p></div>`,
  hasil:()=>`<div class="layar hasil"><div class="hasil-foto" id="hfoto"><div class="cetak-bingkai"><div class="printer-mini" aria-hidden="true"><span class="led"></span></div><img id="hf" alt="" src="${esc(S.fotoUrl)}"></div></div>
    <div class="hasil-qr"><h1>${esc(t("hasil"))}</h1>
      <div class="qr-bingkai"><div class="qr" id="qr" aria-label="${esc(t("pindai"))}"></div></div>
      <ol class="langkah-bulat sebaris">${["hasilLangkah1","hasilLangkah2","hasilLangkah3"].map((k,i)=>`<li><span class="bulat">${i+1}</span><span>${esc(t(k))}</span></li>`).join("")}</ol>
      <p class="small muted">${ikon("jam")} ${esc(t("berlaku",{tgl:I.tglWita(new Date(S.hasil.expires_at),S.lang)}))}</p>
      ${S.motion?`<p class="small chip-gerak"><span aria-hidden="true">✦ </span>${esc(t("gerak"))}</p>`:""}
      <div class="izin-tv"><p class="small">${esc(tz("tanya"))}</p><div class="chips">${["tv","ig"].map(k=>`<button type="button" class="chip" data-izin="${k}" aria-pressed="false">${esc(tz(k))}</button>`).join("")}</div></div>
      ${S.layout!=="receipt"&&S.cv&&cetakAtur().aktif&&cetakAtur().foto?`<button class="btn ghost" id="cetak-foto">${esc(t("cetakFoto"))}</button><p class="small" id="cetak-info" role="status"></p>`:""}
      ${S.layout==="receipt"&&S.cv&&cetakAtur().aktif?`<button class="btn ghost" id="cetak">${esc(t(window.BoothCetak&&BoothCetak.didukung()?"cetak":"cetakSimpan"))}</button>
      <p class="small muted kertas-ket">${esc(t("kertas"))} · ${esc(t("salinan",{n:cetakAtur().salinan}))}</p>
      <div class="chips kertas" role="radiogroup" aria-label="${esc(t("kertas"))}">${[80,58].map(mm=>`<button type="button" class="chip${BoothCetak.kertas()===mm?" on":""}" role="radio" aria-checked="${BoothCetak.kertas()===mm}" data-kertas="${mm}">${mm} mm</button>`).join("")}</div>
      <p class="small" id="cetak-info" role="status"></p>`:""}
      <p class="small acara-ajak">${esc(t("acara"))}</p>
      <button class="btn" id="selesai">${esc(t("selesai"))} <span id="sisa"></span></button>
      <p class="small muted">${esc(t("hasilKembali"))}</p></div></div>`,
  galat:()=>`<div class="layar-penuh sambut galat-layar">${brand()}<span class="lencana-ikon marun">${ikon("seru")}</span><h1>${esc(t("gagal"))}</h1>
    <p class="err galat-kotak">${esc(S.galat)}</p><p class="muted galat-bantu">${ikon("kru")} ${esc(t("galatBantu"))}</p>
    <div class="baris"><button class="btn ghost" id="awal">${esc(t("batal"))}</button>${S.ulangi?`<button class="btn" id="ulangi">${esc(t("cobaLagi"))}</button>`:""}</div></div>`,
  staf:()=>`<div class="panel-staf">${brand()}<h1>Menu kru</h1><p class="muted">${esc(S.user&&S.user.email)} · iPad ${esc(S.device.slice(0,4).toUpperCase())}</p>
    <div class="pilih-beranda" role="group" aria-labelledby="lb-beranda"><p id="lb-beranda">Halaman depan</p>
      <div class="chips">${[["kamera","Cermin kamera"],["hemat","Hemat baterai"]].map(([k,n])=>`<button type="button" class="chip${beranda()===k?" on":""}" data-beranda="${k}" aria-pressed="${beranda()===k}">${n}</button>`).join("")}</div>
      <p class="small muted" role="status">${beranda()==="hemat"?"Kamera mati di halaman depan. Baru menyala saat pelanggan mulai foto.":BoothCermin.gagal()?"Kamera belum diizinkan. Buka Pengaturan iPad, izinkan kamera untuk browser ini, lalu ketuk Cermin kamera lagi.":"Pelanggan melihat dirinya di layar. Mati sendiri setelah 5 menit sepi."}</p></div>
    <div class="kolom"><button class="btn" id="segar">Muat ulang tema & pengaturan</button>
    <button class="btn ghost" id="tutupstaf">Kembali ke layar pelanggan</button><button class="btn ghost bahaya" id="keluar">Keluar akun</button></div></div>`
};

const ikonLayout=l=>I.ikonLayout(l);
const SB=window.StrukBingkai;
// Pemilik 23-24 Des 2026: "hapus aja semua frame kita yang lama" + klasik "Tetap hapus". Pilihan struk hanya SB.URUT; struk lama masih bisa digambar komposisi.js.
const LK=window.BoothLukisan,lukisan=()=>S.layout==="receipt"&&!!LK&&LK.aktif(S.struk); // tamu bergantian: tiap foto menunggu ketukan sendiri
const berbingkai=()=>S.layout==="receipt"&&SB.ada(S.struk),mmStruk=()=>window.BoothCetak?BoothCetak.kertas():80;
// Susunan foto sesi ini: struk berbingkai punya 1-4 foto sendiri, lainnya mengikuti layout.
const produkSini=()=>(S.kiosk.produk||[]).filter(p=>I.cocokKertas(p.layouts,mmStruk())); // hanya paket yang kertasnya terpasang
const tataSesi=()=>(berbingkai()&&SB.tata(S.struk,S.arah,S.strukMm))||I.tataLetak(S.layout);
const namaStruk=j=>SB.DESAIN[j][S.lang==="en"?1:0];
function muatMenuStruk(items){const m=[];for(const i of Array.isArray(items)?items:[])for(const v of i.variants||[])
  if(!v.sold_out&&v.price>0)m.push([(String(i.name||"")+" "+String(v.name||"")).trim().slice(0,26),Number(v.price)]);
  I.STRUK_DATA.makanan={id:m,en:m}}
// Pemilik 6 Des 2026: hanya Asli + hitam putih. Menyalakan lagi: isi FILTER_BOOTH dengan nama dari I.FILTER_URUT.
// Lensa & suasana (fisheye.js): dipilih di layar kamera, masih bisa diganti di layar cek hasil karena foto aslinya disimpan.
const LENSA=["biasa","penuh","bulat"],SUASANA=[0,.5,1];
const chipLensa=()=>`<div class="chips" role="radiogroup" aria-label="${esc(t("lensa"))}">${LENSA.map(l=>{const on=(S.atur.lensa||"biasa")===l;return `<button type="button" class="chip${on?" on":""}" role="radio" aria-checked="${on}" data-lensa="${l}">${esc(t("lensa_"+l))}</button>`}).join("")}</div>`;
const chipSuasana=()=>`<div class="chips" role="radiogroup" aria-label="${esc(t("suasana"))}">${SUASANA.map((n,i)=>{const on=(S.atur.gelap||0)===n;return `<button type="button" class="chip${on?" on":""}" role="radio" aria-checked="${on}" data-suasana="${n}">${esc(t("suasana_"+i))}</button>`}).join("")}</div>`;
function ikatLensa(ubah){const tandai=()=>{document.querySelectorAll("[data-lensa],[data-suasana]").forEach(b=>{const on=b.dataset.lensa?(S.atur.lensa||"biasa")===b.dataset.lensa:(S.atur.gelap||0)===Number(b.dataset.suasana);b.classList.toggle("on",on);b.setAttribute("aria-checked",String(on))});
    const g=document.querySelector("[data-atur=gelap]");if(g&&Number(g.value)!==S.atur.gelap)g.value=S.atur.gelap||0};
  document.querySelectorAll("[data-lensa]").forEach(b=>b.onclick=()=>{S.atur.lensa=b.dataset.lensa==="biasa"?null:b.dataset.lensa;tandai();ubah()});
  document.querySelectorAll("[data-suasana]").forEach(b=>b.onclick=()=>{S.atur.gelap=Number(b.dataset.suasana);tandai();ubah()});return tandai}
/* Pratinjau langsung: kanvas di atas video dengan rumus yang sama dengan hasil cetak. Berhenti sendiri saat layar berganti. */
function putarLensa(){const cv=$("lensa"),v=$("vid"),F=window.BoothFisheye;if(!cv||!F||cv.jalan)return;let mesin=null;try{mesin=F.buat(cv)}catch(e){}if(!mesin)return;cv.jalan=true;
  (function putar(){if(!cv.isConnected)return;const a=S.atur,on=!!(v.videoWidth&&(F.aktif(a)||a.gelap>0));cv.classList.toggle("on",on);
    if(on){const z=Math.min(2,devicePixelRatio||1),W=cv.clientWidth*z,H=cv.clientHeight*z,gaya=F.aktif(a)?a.lensa:"datar";
      if(W&&H)mesin.gambar(v,W,H,{gaya,gelap:a.gelap,cermin:cerminAktif(),potong:F.bidang(v.videoWidth,v.videoHeight,W,H,gaya)})}
    requestAnimationFrame(putar)})()}
const FILTER_BOOTH=["asli","mono"];
const filterAktif=()=>{const f=S.atur.filter||I.temaCfg(S.tema&&S.tema.config).filter;return FILTER_BOOTH.includes(f)?f:FILTER_BOOTH[0]};
// Versi printer thermal: struk digambar ulang hitam murni + foto hitam-putih (isi acak sama karena benih sama).
const kanvasCetak=()=>S.layout==="receipt"?R.rangkai((o=>Object.assign(o,{cetak:true,struk:Object.assign({},o.struk,{mm:mmStruk()})}))(opsiRangkai(1))):S.cv;

/* ---------- Pengikat ---------- */
const B={
  masuk(){$("fm").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;S.sibuk=true;const fb=$("fb");fb.disabled=true;fb.classList.add("g-sibuk");fb.setAttribute("aria-busy","true");S.galat="";
    try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});
      if(r.error)throw r.error;S.user=r.data.user;await rpc("booth_device_request",{p_device:S.device,p_label:("iPadBooth · "+($("nm").value.trim()||labelUA())).slice(0,80)});
      await segarkan()}
    catch(err){S.galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":pesanGalat(err);render()}
    finally{S.sibuk=false;const b=$("fb");if(b){b.disabled=false;b.classList.remove("g-sibuk");b.removeAttribute("aria-busy")}}}},
  tunggu(){$("cek").onclick=()=>segarkan().catch(e=>{S.galat=pesanGalat(e);render()});$("keluar").onclick=keluar},
  rawat(){$("cek").onclick=()=>segarkan().catch(()=>{})},
  sambut(){const m=$("mulai");
    m.onclick=e=>{if(e.target.closest("[data-lang]")||e.target.closest("#logo-staf"))return;S.setuju=false;ke("setuju")};
    m.querySelectorAll("[data-lang]").forEach(b=>b.onclick=()=>{S.lang=b.dataset.lang;document.documentElement.lang=S.lang;render()});
    tahanStaf($("logo-staf"));aturCermin()},
  setuju(){$("ok").onchange=e=>{S.setuju=e.target.checked;$("lanjut").disabled=!S.setuju};
    $("lanjut").onclick=()=>{if(S.setuju)ke(st().pay_enabled?"tiket":"gaya")};kembali()},
  tiket(){const q=window.qrcode(0,"M");q.addData(new URL("bayar/",location.href).href);q.make();
    $("qrbeli").innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});
    const inp=$("kode");inp.oninput=()=>{inp.value=inp.value.toUpperCase().replace(/[^A-Z0-9]/g,"")};
    $("ftk").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;const kode=inp.value.trim().toUpperCase();
      if(kode.length!==6){S.tiketGalat=t("tiket_tidak_ada");$("tkerr").textContent=S.tiketGalat;G.goyang(inp);Rasa.bunyi("galat");return}
      S.sibuk=true;$("tkok").disabled=true;$("tkok").classList.add("g-sibuk");
      try{const r=await rpc("booth_ticket_check",{p_device:S.device,p_code:kode});
        if(r.ok){G.centang();Rasa.bunyi("sukses");S.tiket=kode;S.tiketGaya=r.layouts||null;S.tiketGalat="";ke("gaya")}
        else{S.tiketGalat=t("tiket_"+r.why);$("tkerr").textContent=S.tiketGalat;G.goyang(inp);Rasa.bunyi("galat")}}
      catch(err){S.tiketGalat=pesanGalat(err);$("tkerr").textContent=S.tiketGalat;G.goyang(inp);Rasa.bunyi("galat")}
      finally{S.sibuk=false;const b=$("tkok");if(b){b.disabled=false;b.classList.remove("g-sibuk")}}};
    const qs=$("qris-sini");if(qs)qs.onclick=()=>{
      if(!produkSini().length){S.tiketGalat=t("produkKosong");$("tkerr").textContent=S.tiketGalat;return}ke("produk")};
    kembali()},
  produk(){document.querySelectorAll("[data-produk]").forEach(b=>b.onclick=()=>{if(!S.sibuk)b.classList.add("g-sibuk");mulaiQris(Number(b.dataset.produk))});kembali()},
  qris(){$("qris-batal").onclick=()=>batalQris()},
  gaya(){document.querySelectorAll("[data-layout]").forEach(b=>b.onclick=()=>{S.layout=b.dataset.layout;b.classList.add("dipilih");
    const tm=S.kiosk.themes||[];if(S.layout==="receipt")ke("struk");else if(tm.length===1){pilihTema(tm[0])}else ke("tema")});kembali()},
  struk(){
    document.querySelectorAll("[data-struk-pilih]").forEach(b=>b.onclick=async()=>{const j=b.dataset.strukPilih;if(S.siapkanStruk)return;b.classList.add("dipilih");
      S.siapkanStruk=true;b.setAttribute("aria-busy","true"); // semua gambar dimuat SEBELUM foto: sinyal putus nanti tidak mengganggu
        try{S.strukMm=mmStruk();await Promise.all([80,58].map(m=>SB.pakai(j,S.arah,m)));if(window.StrukHidup&&I.bolehHidup(S.tiketGaya,"receipt"))StrukHidup.siapkan(j,S.arah).catch(()=>{})}
        catch(e){console.error(e);b.classList.remove("dipilih");b.removeAttribute("aria-busy");b.querySelector("small").textContent=S.lang==="en"?"Could not load. Tap again.":"Gagal dimuat. Ketuk lagi.";return}finally{S.siapkanStruk=false}
      S.struk=j;pilihTema((S.kiosk.themes||[])[0])});
    document.querySelectorAll("[data-arah]").forEach(b=>b.onclick=()=>{S.arah=b.dataset.arah;ke("struk")});
    kembali()},
  tema(){const tm=S.kiosk.themes||[];
    document.querySelectorAll("[data-tema]").forEach(b=>b.onclick=()=>{b.classList.add("dipilih");pilihTema(tm.find(x=>x.id===b.dataset.tema))});
    // Pratinjau nyata: gaya yang dipilih + tema (tanpa foto), digambar setelah layar tampil.
    requestAnimationFrame(()=>document.querySelectorAll("[data-pv]").forEach(cv=>{const x=tm.find(y=>y.id===cv.dataset.pv);if(!x)return;
      const c=R.rangkai({layout:S.layout,shots:[],config:x.config,logo,tanggal:true,lang:S.lang,teks:"",skala:0.22});
      cv.width=c.width;cv.height=c.height;cv.getContext("2d").drawImage(c,0,0)}));
    kembali()},
  kamera(){$("batal").onclick=()=>batalkan();$("jepret").onclick=()=>jalankanFoto(lukisan()?[S.giliran]:semuaIndeks());if(lukisan())ikatWajah();
    $("ganti").onclick=async()=>{if(S.jalan)return;S.hadap=S.hadap==="user"?"environment":"user";await bukaKamera()};
    ikatLensa(()=>K.lebarkan(!!S.atur.lensa));putarLensa()},
  tinjau(){gambarMini();pratinjau();const tandai=ikatLensa(()=>pratinjau());
    const pilih=(attr,kunci)=>document.querySelectorAll(`[data-${attr}]`).forEach(b=>b.onclick=()=>{S[kunci]=b.dataset[attr];
      document.querySelectorAll(`[data-${attr}]`).forEach(x=>x.classList.toggle("on",x===b));pratinjau()});
    pilih("struk","struk");pilih("elemen","elemen");
    for(const [id,k] of [["nama","kartuNama"],["judul","judul"],["pemeran","pemeran"],["artis","artis"],["lagu","lagu"]]){
      const el=$(id);if(el)el.oninput=()=>{S[k]=el.value;pratinjau()}}
    document.querySelectorAll("[data-ulang]").forEach(b=>b.onclick=()=>ulangFoto(Number(b.dataset.ulang)));
    document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{S.atur.filter=b.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("on",x===b));pratinjau()});
    document.querySelectorAll("[data-atur]").forEach(r=>r.oninput=()=>{S.atur[r.dataset.atur]=Number(r.value);tandai();pratinjau()});
    if($("teks")){$("teks").oninput=e=>{S.teks=e.target.value;pratinjau()};$("tgl").onchange=e=>{S.tanggal=e.target.checked;pratinjau()}}
    $("batal").onclick=()=>batalkan();$("simpan").onclick=()=>simpan()},
  hasil(){const q=window.qrcode(0,"M");q.addData(urlQr());q.make();$("qr").innerHTML=q.createSvgTag({cellSize:6,margin:2,scalable:true});
    $("selesai").onclick=()=>selesaikan();hasilSampai=Date.now()+HASIL_DETIK*1000;
    const sesi=S.sesi,izin={tv:false,ig:false};
    document.querySelectorAll("[data-izin]").forEach(b=>b.onclick=async()=>{const k=b.dataset.izin;izin[k]=!izin[k];
      b.classList.toggle("on",izin[k]);b.setAttribute("aria-pressed",String(izin[k]));hasilSampai=Date.now()+HASIL_DETIK*1000;
      try{await rpc("booth_izin",{p_session:sesi,p_tv:izin.tv,p_ig:izin.ig})}
      catch(e){izin[k]=!izin[k];b.classList.toggle("on",izin[k]);b.setAttribute("aria-pressed",String(izin[k]));console.error(e)}});
    if($("cetak")){$("cetak").onclick=()=>cetakStruk(q);
      // Cetak otomatis hanya bila pemilik menyalakannya DAN printer Bluetooth sudah tersambung (tanpa dialog pilih printer).
      if(cetakAtur().otomatis&&BoothCetak.tersambung())cetakStruk(q)}
    if($("cetak-foto"))$("cetak-foto").onclick=async()=>{const b=$("cetak-foto"),info=$("cetak-info");hasilSampai=Date.now()+HASIL_DETIK*1000;
      b.disabled=true;try{const cara=await BoothCetak.cetakFoto(S.cv,S.layout,"tjapduakoi-"+S.layout,S.hasil?{url:urlQr(),teks:th("qr")}:null);info.textContent=t("cetakFoto_"+cara)}
      catch(e){info.textContent=e&&e.name==="AbortError"?"":String(e.message||e)}finally{b.disabled=false}};
    document.querySelectorAll("[data-kertas]").forEach(b=>b.onclick=()=>{BoothCetak.aturKertas(Number(b.dataset.kertas));hasilSampai=Date.now()+HASIL_DETIK*1000;
      document.querySelectorAll("[data-kertas]").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-checked",String(on))})})},
  galat(){$("awal").onclick=()=>batalkan();if($("ulangi"))$("ulangi").onclick=()=>{const f=S.ulangi;S.ulangi=null;f()}},
  staf(){document.querySelectorAll("[data-beranda]").forEach(b=>b.onclick=()=>{try{localStorage.setItem("booth.beranda",b.dataset.beranda)}catch(e){}BoothCermin.cobaLagi();render()});
    $("segar").onclick=()=>segarkan().catch(e=>alert(pesanGalat(e)));$("tutupstaf").onclick=()=>ke("sambut");$("keluar").onclick=keluar}
};
function kembali(){const k=$("kembali");if(k)k.onclick=()=>ke(k.dataset.ke)}
// Tahan logo 3 detik di layar sambut = menu kru (tidak terlihat oleh pelanggan).
function tahanStaf(el){if(!el)return;let h=null;const lepas=()=>clearTimeout(h);
  el.addEventListener("pointerdown",e=>{e.stopPropagation();h=setTimeout(()=>ke("staf"),3000)});
  el.addEventListener("pointerup",lepas);el.addEventListener("pointerleave",lepas);el.addEventListener("pointercancel",lepas)}
function labelUA(){const u=navigator.userAgent;return /iPad|Macintosh/.test(u)&&navigator.maxTouchPoints>1?"iPad":(u.match(/Android|iPhone|Windows|Mac OS X|Linux/)||["Perangkat"])[0]}

/* ---------- Alur ---------- */
async function segarkan(){
  S.kiosk=await rpc("booth_kiosk",{p_device:S.device});S.galat="";
  rpc("pos_public_order_menu").then(muatMenuStruk).catch(()=>{}); // gagal/sinyal buruk = Struk Makanan disembunyikan saja
  if(S.kiosk.device!=="approved")return ke("tunggu");
  if(st().maintenance)return ke("rawat");
  if(!(S.kiosk.themes||[]).length){S.galat="Belum ada tema aktif. Pemilik perlu menyalakan minimal satu tema.";return ke("tunggu")}
  ke("sambut");
}
async function keluar(){await S.sb.auth.signOut().catch(()=>{});S.user=null;S.kiosk=null;ke("masuk")}

async function pilihTema(x){if(!x)return;S.tema=x;S.atur={filter:null,brightness:1,contrast:1,saturation:1,lensa:null,gelap:0};S.overlay=null;
  if(x.overlay_path)S.overlay=await R.muatGambar(CFG.supabaseUrl.replace(/\/+$/,"")+"/storage/v1/object/public/booth-aset/"+
    x.overlay_path.split("/").map(encodeURIComponent).join("/")).catch(()=>null);
  const a={p_device:S.device,p_layout:S.layout,p_theme:x.id,p_lang:S.lang};if(S.tiket)a.p_ticket=S.tiket;
  try{S.sesi=await rpc("booth_session_start",a);try{sessionStorage.setItem("booth.sesi",S.sesi)}catch(e){}}
  catch(e){S.galat=pesanGalat(e);S.ulangi=null;return ke("galat")}
  S.shots=[];S.motion=null;S.motionTidak=false;S.giliran=0;S.muka=[];
  ke("kamera");await bukaKamera();
}
/* Bidik = persis area yang dicetak: kotak berasio slot + object-fit:cover (= potongCover saat merangkai). Lapor pemilik 8 Des: terpotong. */
const rasioSlot=i=>{const L=tataSesi(),s=L.slots[i]||L.slots[0];return (s.w/s.h).toFixed(4)};
const aturBidik=i=>{const b=$("bidik");if(b)b.style.setProperty("--rasio",rasioSlot(i))};
async function bukaKamera(){
  try{await K.buka($("vid"),S.hadap);const v=$("vid");if(v)v.classList.toggle("cermin",cerminAktif());if(S.atur.lensa)await K.lebarkan(true);
    K.jumlahKamera().then(n=>{const g=$("ganti");if(g)g.hidden=n<2})}
  catch(e){catat("fail");S.galat=e.kode==="izin"?t("kameraIzin"):t("kameraGagal")+" ("+(e.message||e)+")";S.ulangi=()=>{ke("kamera");bukaKamera()};ke("galat");return false}
  $("ke").textContent=t("fotoKe",{i:(lukisan()?S.giliran:0)+1,n:tataSesi().shots});if(lukisan())pasangGiliran(S.giliran);return true;
}
/* Salah Masuk Lukisan: video ditaruh persis di belakang lubang wajah (LK.petakan, rumus yang sama dengan hasil jadi). */
function letakWajah(){const v=$("vid"),i=S.giliran;if(!v||!v.videoWidth)return;const p=LK.petakan(v.videoWidth,v.videoHeight,i,S.muka[i]),q=(n,x)=>v.style.setProperty(n,(x*100).toFixed(3)+"%");q("left",p.x);q("top",p.y/LK.TINGGI);q("width",p.w);q("height",p.h/LK.TINGGI)}
function pasangGiliran(i){S.giliran=i;S.muka[i]=S.muka[i]||{x:0,y:0,z:1};$("lubang").src=LK.berkas(i);$("besar").value=S.muka[i].z;$("ke").textContent=t("fotoKe",{i:i+1,n:tataSesi().shots});aturBidik(i);letakWajah()}
function ikatWajah(){const b=$("bidik"),v=$("vid");let dari=null;v.addEventListener("resize",letakWajah);v.addEventListener("loadedmetadata",letakWajah);
  $("besar").oninput=e=>{if(S.jalan)return;S.muka[S.giliran].z=Number(e.target.value);letakWajah()};
  b.onpointerdown=e=>{if(S.jalan||!v.videoWidth)return;const m=S.muka[S.giliran],p=LK.petakan(v.videoWidth,v.videoHeight,S.giliran,m),d=LK.DAFTAR[S.giliran];dari={X:e.clientX,Y:e.clientY,x:p.x+p.w/2-d.x,y:p.y+p.h/2-d.y};b.setPointerCapture(e.pointerId)}; // mulai dari letak nyata, bukan geseran yang sudah mentok
  b.onpointermove=e=>{if(!dari||S.jalan)return;const m=S.muka[S.giliran];m.x=dari.x+(e.clientX-dari.X)/b.clientWidth;m.y=dari.y+(e.clientY-dari.Y)/b.clientWidth;letakWajah()};
  b.onpointerup=b.onpointercancel=()=>{dari=null}}
const semuaIndeks=()=>Array.from({length:tataSesi().shots},(_,i)=>i);
function catat(jenis){if(S.sesi)rpc("booth_session_event",{p_session:S.sesi,p_kind:jenis}).catch(()=>{})}

async function jalankanFoto(daftar){
  if(S.jalan)return;S.jalan=true;const n=tataSesi().shots,akhir=n-1;
  const bawah=$("kbawah");if(bawah)bawah.hidden=true;const pt=$("kpetunjuk");if(pt)pt.hidden=true;const kg=$("kgaya");if(kg)kg.hidden=true;
  try{
    const gelap=K.terang($("vid"))<0.3; // dari booth acara: ruang gelap (karavan malam) -> layar jadi lampu saat selfie
    for(const i of daftar){
      $("ke").textContent=t("fotoKe",{i:i+1,n});aturBidik(i);
      const motion=i===akhir&&st().motion_enabled!==false;let rek=null;
      for(let d=3;d>=1;d--){
        if(S.screen!=="kamera")return;
        $("hitung").textContent=String(d);$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");Rasa.rasa("tik");
        if(motion&&d===3){rek=K.rekam();if(rek)$("rek").hidden=false} // ±4 dtk: encoder perlu pemanasan, klip pendek bisa kosong
        diamSejak=Date.now();await tunda(1000);
      }
      $("hitung").textContent=t("senyum");$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");
      const lampu=gelap&&cerminAktif();if(lampu){$("kilat").classList.add("lampu");await tunda(250)} // cahaya putih menerangi wajah
      let c;try{c=K.jepret($("vid"))}catch(e){catat("fail");throw e}finally{$("kilat").classList.remove("lampu")}
      Rasa.rasa("rana");S.shots[i]=c;S.cermin[i]=cerminAktif();if(motion)S.motionCermin=cerminAktif();$("kilat").classList.remove("anim");void $("kilat").offsetWidth;$("kilat").classList.add("anim");
      if(rek){await tunda(900);const b=await rek.selesai();$("rek").hidden=true;
        if(b){S.motion=b;S.motionMime=rek.mime;S.motionTidak=false}else if(!S.motion)S.motionTidak=true}
      else if(motion&&!S.motion)S.motionTidak=true;
      await tunda(600);$("hitung").textContent="";
    }
    const lanjut=lukisan()?LK.berikut(S.shots,n):-1; // orang berikutnya: kamera tetap menyala, menunggu ketukan
    if(lanjut>=0){if(S.screen!=="kamera")return;pasangGiliran(lanjut);for(const id of ["kbawah","kpetunjuk","kgaya"]){const e=$(id);if(e)e.hidden=false}$("kpetunjuk").lastElementChild.textContent=t("lukisanGanti",{i:lanjut+1});Rasa.rasa("tik");return}
    K.tutup();
    if(S.layout==="card"&&!S.kartu){ // rarity & serial diundi server, sekali per sesi
      try{S.kartu=await rpc("booth_card_draw",{p_session:S.sesi})}
      catch(e){S.galat=pesanGalat(e);S.ulangi=null;ke("galat");return}}
    ke("tinjau");
  }catch(e){K.tutup();S.galat=t("kameraGagal");S.ulangi=()=>{ke("kamera");bukaKamera()};ke("galat")}
  finally{S.jalan=false}
}
async function ulangFoto(i){catat("retake");if(lukisan())S.giliran=i;ke("kamera");if(await bukaKamera()&&!lukisan())jalankanFoto([i])}

let antri=0;
function pratinjau(){cancelAnimationFrame(antri);antri=requestAnimationFrame(()=>{
  const pv=$("pv");if(!pv)return;const L=tataSesi();
  const sk=Math.min(1,(pv.parentElement.clientHeight||900)*1.6/L.h,(pv.parentElement.clientWidth||600)*1.6/L.w);
  const c=R.rangkai(opsiRangkai(sk));pv.width=c.width;pv.height=c.height;pv.getContext("2d").drawImage(c,0,0)})}
function gambarMini(){document.querySelectorAll("[data-mini]").forEach(cv=>{const s=S.shots[Number(cv.dataset.mini)];if(!s)return;
  const w=160,h=Math.round(160*s.height/s.width);cv.width=w;cv.height=h;const x=cv.getContext("2d");
  if(S.cermin[Number(cv.dataset.mini)]){x.translate(w,0);x.scale(-1,1)}x.drawImage(s,0,0,w,h)})}
const opsiRangkai=sk=>({layout:S.layout,shots:S.shots,config:S.tema&&S.tema.config,overlay:S.overlay,logo,
  atur:Object.assign({},S.atur,{filter:filterAktif()}),mirror:S.shots.map((_,i)=>!!S.cermin[i]),muka:S.muka,teks:S.teks,tanggal:S.tanggal,lang:S.lang,skala:sk,
  struk:{jenis:S.struk,benih:S.sesi,arah:S.arah,mm:S.strukMm},kolamUrl:new URL("../kolam/",location.href).href,adegan:{judul:S.judul,pemeran:S.pemeran},musik:{artis:S.artis,lagu:S.lagu},kartu:Object.assign({nama:S.kartuNama.trim()||"Koi",elemen:S.elemen},S.kartu||{})});

// Foto & video baru ke R2 (booth/r2.js). Satu sesi selalu satu tempat: kalau foto gagal ke R2, sesi itu memakai
// Supabase Storage seperti dulu; kalau foto sudah di R2, video wajib ikut R2 (gagal = video dilewati, foto tetap jadi).
async function unggah(path,blob,tipe){
  if(S.tempat!=="storage"&&window.BoothR2&&CFG.r2!==false){
    try{const {data}=await S.sb.auth.getSession();await BoothR2.unggah(CFG,data.session.access_token,path,blob);S.tempat="r2";return "r2"}
    catch(e){if(S.tempat==="r2")throw e;console.warn("R2 gagal, pakai Supabase Storage:",e);S.tempat="storage"}
  }
  const {error}=await S.sb.storage.from("booth").upload(path,blob,{contentType:tipe,upsert:false,cacheControl:"3600"});
  if(error&&!/exists|duplicate|409/i.test(error.message||String(error.statusCode||"")))throw error;
  const detik=((st().retention_days||14)+1)*86400;
  const r=await S.sb.storage.from("booth").createSignedUrl(path,detik);if(r.error)throw r.error;
  const sig=I.tandaTangan(r.data.signedUrl);if(!sig)throw new Error("Tanda tangan URL tidak terbaca");return sig;
}
/* Video kenangan = Struk Hidup 9:16 (booth/struk-hidup.js): cetakan apa pun tampil utuh, siap jadi Story/Reels.
   Gagal/tidak didukung -> null (klip mentah dipakai). */
const KLIP_DI_SLOT=["single","strip2","strip3","strip4","grid4","receipt"]; // gaya lain punya tulisan di atas fotonya
async function buatStory(maju){
  if(!S.motion||!window.StrukHidup||!I.bolehHidup(S.tiketGaya,S.layout))return null; // paket tanpa Struk Hidup: klip biasa
  const pKlip=StrukHidup.ambilKlip(S.motion); // diputar langsung dari ketukan Simpan: iOS mengizinkan
  try{const klip=await pKlip;await document.fonts.ready.catch(()=>{});
    const v=await StrukHidup.susun({jenis:berbingkai()?S.struk:S.layout,arah:S.arah,opsi:opsiRangkai(1),klip,cerminKlip:!!S.motionCermin,slot:tataSesi(),
      klipDiSlot:!berbingkai()&&KLIP_DI_SLOT.includes(S.layout),rangkai:R.rangkai,gambarSlot:R.gambarSlot});
    const b=await StrukHidup.rekam(v,maju);return b&&b.size>1000?b:null}
  catch(e){console.warn("Struk Hidup gagal, pakai klip mentah:",e);return null}
}
async function simpan(){
  const pBingkai=buatStory(p=>{const e=$("prog");if(e)e.textContent=(S.lang==="en"?"Making your video ":"Membuat videomu ")+Math.round(p*100)+"%"}); // mulai sebelum await pertama (gestur ketuk)
  ke("proses");const prog=p=>{const e=$("prog");if(e)e.textContent=t("unggah",{p})};
  try{
    await document.fonts.ready.catch(()=>{});
    const bingkai=await pBingkai;prog(10); // selesai dulu sebelum foto dirangkai supaya frame video tidak tersendat
    const cv=R.rangkai(opsiRangkai(1));S.cv=cv;const foto=await R.keJpeg(cv,0.9);prog(20);
    const uid=S.user.id,dasar=uid+"/"+S.sesi+"/";S.tempat=null;let ukuran=foto.size;
    const photo_sig=await unggah(dasar+"photo.jpg",foto,"image/jpeg");prog(S.motion?40:85);
    let motion_path=null,motion_sig=null,cermin=!!S.motionCermin;
    if(S.motion){prog(60);
      const klip=bingkai||S.motion,tipe=bingkai?I.mimeDasar(bingkai.type):S.motionMime;if(bingkai)cermin=false; // cermin sudah dibakar
      try{motion_path=dasar+"motion."+I.ekstensi(tipe);motion_sig=await unggah(motion_path,klip,tipe);ukuran+=klip.size}
      catch(e){motion_path=null;motion_sig=null;S.motion=null;S.motionTidak=true}} // video gagal: foto tetap jadi
    prog(90);
    if(!S.tokenSesi)S.tokenSesi=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join(""); // sama saat dikirim ulang
    S.hasil=await rpc("booth_finish",{p:{token:S.tokenSesi,session:S.sesi,photo_path:dasar+"photo.jpg",photo_sig,motion_path,motion_sig,
      shots:berbingkai()?1:S.shots.length,mirror:!!(motion_path&&cermin),bytes:ukuran}}); // server menghitung struk sebagai 1 hasil walau berisi 2-4 foto; mirror = cara memutar video gerak; bytes dipakai bila R2
    prog(100);S.fotoUrl=URL.createObjectURL(foto);ke("hasil");G.stempel();Rasa.rasa("sukses");
  }catch(e){S.galat=pesanGalat(e);S.ulangi=()=>simpan();ke("galat")}
}
const urlQr=()=>{const u=new URL(CFG.memoriUrl||new URL("m/",location.href).href);if(S.lang==="en")u.searchParams.set("lang","en");return I.urlMemori(u.href,S.hasil.token)};

/* Struk ke printer thermal Bluetooth (cetak.js), QR kenangan ikut tercetak di bawahnya.
   Tanpa Bluetooth di browser: gambar struk diunduh untuk dicetak lewat aplikasi printer. */
async function cetakStruk(q){
  const b=$("cetak"),info=$("cetak-info"),C=window.BoothCetak;hasilSampai=Date.now()+HASIL_DETIK*1000;
  if(S.mencetak)return;S.mencetak=true;if(b)b.disabled=true; // ketuk dua kali / cetak otomatis + ketuk = satu cetakan
  if(C.didukung())C.mulai(); // pilih/sambung printer SEKARANG, sebelum await (Bluefy menolak requestDevice setelah menunggu)
  C.log("cetak struk diketuk",C.didukung()?"bluetooth":"gambar");
  const qr=new Image();qr.src="data:image/svg+xml,"+encodeURIComponent(q.createSvgTag({cellSize:6,margin:2}));
  await qr.decode().catch(()=>{});
  b.disabled=true;info.textContent=t("cetakJalan");
  // Animasi: struk keluar dari printer baris demi baris, selama perkiraan waktu kirim BLE (±4,5 KB/dtk). Hanya tampilan: cetak tidak menunggu animasi.
  const bingkai=$("hfoto"),kv=kanvasCetak(),bait=C.lebar()/8*(kv.height*C.lebar()/kv.width+300)*Math.max(1,cetakAtur().salinan);
  const animasi=on=>{if(!bingkai)return;const img=$("hf");if(on){bingkai.classList.remove("tercetak");bingkai.style.setProperty("--durasi",Math.max(6,Math.round(bait/4500))+"s");bingkai.classList.add("mencetak")}
    else if(bingkai.classList.contains("mencetak")){
      // Sisa animasi dipercepat jadi ±0,45 dtk. (Mengubah animation-duration saja membuat gambar melompat ke akhir.)
      const a=img&&img.getAnimations?img.getAnimations()[0]:null,akhir=()=>{bingkai.classList.remove("mencetak");bingkai.classList.add("tercetak")};
      if(a&&a.playState==="running"){const sisa=a.effect.getComputedTiming().duration-a.currentTime;a.updatePlaybackRate(Math.max(1,sisa/450));a.finished.then(akhir,akhir)}else akhir()}};
  try{
    if(C.didukung()){animasi(true);await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))); // animasi tampil dulu, olah gambar berat sesudahnya
      await C.cetak(kv,qr,th("struk"),cetakAtur().salinan);info.textContent=t("cetakOk")}
    else{ // iPad Safari / tanpa Bluetooth: gambar struk hitam-putih (dithering sama dengan printer) -> Bagikan -> app printer / AirPrint
      const cara=await C.bagikan(await C.gambarStruk(kanvasCetak(),qr,th("struk")),"struk-tjapduakoi.png");
      info.textContent=cara==="batal"?"":t(cara==="bagikan"?"cetakBagikan":"cetakTanpaBt")}
    C.log("cetak struk selesai")
  }catch(e){C.log("cetak struk gagal",e);info.textContent=String(e&&e.message||e)} // pesan BLE jelas (printer klasik/SPP tidak terjangkau Web Bluetooth)
  finally{S.mencetak=false;if(b)b.disabled=false;animasi(false);hasilSampai=Date.now()+HASIL_DETIK*1000}
}
/* Bayar QRIS langsung di iPad: tiket "menunggu" dibuat server, pelanggan bayar lalu menunjukkan kode ke kasir.
   Kasir menerima di /booth/kasir/; layar ini memantau tiap 3 dtk dan lanjut sendiri. Batas 15 menit. */
const rupiah=n=>"Rp"+Math.round(Number(n)||0).toLocaleString("id-ID");
let qrisDetak=null;
async function mulaiQris(produk){if(S.sibuk)return;S.sibuk=true;
  try{const r=await rpc("booth_kiosk_qris",{p_device:S.device,p_variant:produk});S.qris={id:r.id,code:r.code,amount:r.amount,name:r.name,sejak:Date.now()};ke("qris");pantauQris()}
  catch(e){S.tiketGalat=pesanGalat(e);ke("tiket")}finally{S.sibuk=false}}
function pantauQris(){clearTimeout(qrisDetak);
  qrisDetak=setTimeout(async()=>{const q=S.qris;if(!q||S.screen!=="qris")return;
    if(Date.now()-q.sejak>15*60e3)return batalQris();
    try{const r=await rpc("booth_kiosk_qris_status",{p_device:S.device,p_id:q.id});
      if(r.status==="siap"){G.stempel();Rasa.rasa("sukses");S.qris=null;S.tiket=r.code;S.tiketGaya=r.layouts||null;S.tiketGalat="";ke("gaya");return}
      if(r.status==="ditolak"){S.qris=null;S.tiketGalat=t("qrisDitolak")+(r.note?" ("+r.note+")":"");ke("tiket");return}}
    catch(e){} // sinyal putus: coba lagi
    diamSejak=Date.now();pantauQris()},3000)}
async function batalQris(){clearTimeout(qrisDetak);const q=S.qris;S.qris=null;
  if(q)rpc("booth_kiosk_qris_cancel",{p_device:S.device,p_id:q.id}).catch(()=>{});ke("tiket")}
const lupaSesi=id=>{try{if(sessionStorage.getItem("booth.sesi")===id)sessionStorage.removeItem("booth.sesi")}catch(e){}};
function bersihkan(){K.tutup();if(S.fotoUrl)URL.revokeObjectURL(S.fotoUrl);if(S.hasil)lupaSesi(S.sesi);
  document.querySelectorAll("[data-booth-bagikan]").forEach(x=>x.querySelector("button").click()); // struk tamu sebelumnya tidak boleh tertinggal
  Object.assign(S,{layout:null,tema:null,overlay:null,sesi:null,shots:[],motion:null,motionMime:null,motionTidak:false,
    hadap:"user",giliran:0,muka:[],cermin:[],motionCermin:false,struk:"kop",arah:"v",strukMm:80,kartu:null,kartuNama:"",elemen:"air",judul:"",pemeran:"",artis:"",lagu:"",
    atur:{filter:null,brightness:1,contrast:1,saturation:1,lensa:null,gelap:0},teks:"",tanggal:true,setuju:false,hasil:null,fotoUrl:null,ulangi:null,galat:"",
    tiket:null,tiketGaya:null,tiketGalat:"",cv:null,qris:null,tokenSesi:null});
  S.lang="id";document.documentElement.lang="id"}
// Catatan sesi baru dihapus setelah server menjawab: saat halaman dimuat ulang permintaan ini bisa terputus, mulai() mengulanginya.
function batalkan(){const id=S.sesi;if(id&&!S.hasil)rpc("booth_session_abandon",{p_session:id}).then(()=>lupaSesi(id),()=>{});bersihkan();ke("sambut")}
function selesaikan(){bersihkan();ke("sambut")}

/* ---------- Batas waktu diam ---------- */
const LAYAR_DIAM=new Set(["setuju","tiket","produk","gaya","tema","kamera","tinjau","galat"]);
["pointerdown","keydown","input"].forEach(ev=>document.addEventListener(ev,()=>{diamSejak=Date.now()},{passive:true,capture:true}));
setInterval(()=>{
  if(S.screen==="hasil"&&S.mencetak)hasilSampai=Math.max(hasilSampai,Date.now()+HASIL_DETIK*1000); // jangan tutup saat printer masih jalan
  if(S.screen==="hasil"){const sisa=Math.max(0,Math.round((hasilSampai-Date.now())/1000));const e=$("sisa");if(e)e.textContent="("+sisa+")";
    if(sisa<=0)selesaikan();return}
  if(S.screen==="qris"){const e=$("qris-sisa");if(e)e.textContent=t("qrisSisa",{w:sisaQris()})}
  if(!LAYAR_DIAM.has(S.screen)||S.jalan)return;
  if(Date.now()-diamSejak>(st().idle_seconds||90)*1000)batalkan();
},1000);
// Layar tetap menyala (Safari 16.4+); dicoba ulang saat tab kembali tampil.
async function jagaLayar(){try{if(navigator.wakeLock)await navigator.wakeLock.request("screen")}catch(e){}}
document.addEventListener("visibilitychange",()=>{aturCermin();if(document.visibilityState==="visible")jagaLayar();else if(S.screen==="kamera"&&!S.jalan)batalkan()});

/* ---------- Mulai ---------- */
async function mulai(){
  if(!CFG.supabaseUrl||!CFG.supabaseKey){$("app").innerHTML=`<div class="panel-staf"><h1>Belum dipasang</h1><p class="muted">Isi booth/config.js.</p></div>`;return}
  S.device=deviceId();
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"booth.auth"},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:Gerak.fetchBatas(20000)}}:{})});
  logo=await R.muatGambar("../assets/logo.png").catch(()=>null);
  jagaLayar();
  const {data}=await S.sb.auth.getSession();
  if(!data||!data.session){ke("masuk");return}
  S.user=data.session.user;
  // Halaman dimuat ulang di tengah sesi: lepas tiketnya sekarang, tidak menunggu 30 menit.
  let lama=null;try{lama=sessionStorage.getItem("booth.sesi");sessionStorage.removeItem("booth.sesi")}catch(e){}
  if(lama)rpc("booth_session_abandon",{p_session:lama}).catch(()=>{}); // sesi yang sudah selesai tidak berubah
  try{await segarkan()}catch(e){S.galat=pesanGalat(e);if(/JWT|session|Auth/i.test(S.galat)){ke("masuk")}else{S.ulangi=()=>segarkan();ke("galat")}}
}
window.BoothApp={S,buatStory};// untuk uji
mulai();
})();

