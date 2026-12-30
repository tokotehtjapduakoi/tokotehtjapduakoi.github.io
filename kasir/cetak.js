/* Kasir · cetak nota thermal 58 mm (32 kolom) / 80 mm (48 kolom). Setelan per HP (localStorage "kasir.cetak").
   Cara "browser": jendela cetak biasa dengan @page selebar kertas (printer terpasang di HP/laptop, AirPrint, RawBT di Android).
   Cara "bt": langsung ke printer thermal Bluetooth (ESC/POS lewat Web Bluetooth, hanya Chrome Android / laptop).
   Cara "gambar": nota jadi PNG hitam-putih selebar kertas, lalu menu Bagikan -> app printer bawaan printer (iPhone & Android).
   Cetak tidak pernah menghentikan transaksi: cetak() tidak melempar error, hasilnya {ok, pesan}. */
(function(g){
"use strict";
const KOLOM={58:32,80:48},TITIK={58:384,80:576},KUNCI="kasir.cetak",KUNCI_ARSIP="kasir.struk";
const TOKO=["Teh Tarik Tjap Dua Koi","Caravan Toko Teh","Mahakam Lampion Garden, Samarinda"];
const IKAN="><(((o>"; // hiasan koi ASCII (aman di semua printer thermal)
// Logo hitam-putih (nota-logo.png, 232x232, 1 bit) dimuat sekali. Belum termuat / gagal = nota tanpa logo, tetap tercetak.
let LOGO=null,KARAVAN=null; // KARAVAN = bingkai QR struk (qr-karavan.png, 344x436, 1 bit); belum termuat = QR polos, tetap terbaca
try{if(g.document&&g.Image){const sk=document.currentScript&&document.currentScript.src,muat=(nama,jadi)=>{const im=new Image();
  im.onload=()=>{try{const c=document.createElement("canvas");c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext("2d");
    x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height).data,hitam=new Uint8Array(c.width*c.height);
    for(let i=0;i<hitam.length;i++)hitam[i]=d[i*4]<128?1:0;jadi({w:c.width,h:c.height,hitam,src:im.src})}catch(e){}};
  im.src=new URL(nama,sk||location.href).href};
  muat("nota-logo.png",x=>{LOGO=x});muat("qr-karavan.png",x=>{KARAVAN=x})}}catch(e){}

// Cara: "gambar" (PNG -> Bagikan -> app printer; bawaan bila HP bisa membagikan file), "bt" (Bluetooth langsung), "browser" (Print).
// Bawaan: Bluetooth langsung bila browser bisa (Chrome Android, Bluefy iPhone), lalu Gambar bila bisa Bagikan, terakhir Print.
function setelan(){let s={};try{s=JSON.parse(localStorage.getItem(KUNCI)||"{}")||{}}catch(e){}
  return {mm:KOLOM[s.mm]?s.mm:58,cara:["gambar","bt","browser"].includes(s.cara)?s.cara:(btBisa()?"bt":bisaBagi()?"gambar":"browser"),otomatis:!!s.otomatis,
    // Struk: ringkas (hemat kertas), bagian yang disembunyikan, pesan kaki sendiri. Label gelas: mati / printer yang sama /
    // gambar ke app printer label / printer Bluetooth kedua (kasir/printer2.js). Bawaan mati sampai printer label ada.
    ringkas:!!s.ringkas,sembunyi:Array.isArray(s.sembunyi)?s.sembunyi.filter(x=>BAGIAN.includes(x)):[],kaki:typeof s.kaki==="string"?s.kaki.slice(0,120):"",
    label:["mati","sama","gambar","bt2"].includes(s.label)?s.label:"mati"}}
const BAGIAN=["logo","alamat","kasir","kartu","ig"];
const opsiStruk=()=>{const s=setelan();return {ringkas:s.ringkas,sembunyi:s.sembunyi,kaki:s.kaki}};
function simpan(p){const s={...setelan(),...p};try{localStorage.setItem(KUNCI,JSON.stringify(s))}catch(e){}return s}

/* ---------- Arsip isi nota (per HP) untuk cetak ulang lengkap: kode klaim, uang diterima, diskon tidak ada di server ---------- */
function arsip(){try{return JSON.parse(localStorage.getItem(KUNCI_ARSIP)||"{}")||{}}catch(e){return {}}}
function arsipkan(d){if(!d||!d.id)return;const a=arsip();a[d.id]={...a[d.id],...d,t:Date.now()};
  const k=Object.keys(a).sort((x,y)=>a[y].t-a[x].t);for(const x of k.slice(60))delete a[x]; // 60 nota terakhir
  try{localStorage.setItem(KUNCI_ARSIP,JSON.stringify(a))}catch(e){}}
const dariArsip=id=>arsip()[id]||null;

/* ---------- Teks nota (murni, diuji di _uji/test_kode_js.mjs) ---------- */
const rp=n=>(n<0?"-":"")+"Rp"+Math.abs(Math.round(Number(n)||0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
// Printer thermal hanya ASCII aman: huruf berakses dilepas, tanda kutip/× diganti, sisanya dibuang.
const ascii=t=>String(t==null?"":t).normalize("NFKD").replace(/[̀-ͯ]/g,"").replace(/[“”]/g,'"').replace(/[‘’]/g,"'")
  .replace(/×/g,"x").replace(/[·•]/g,"-").replace(/[–—]/g,"-").replace(/[^\x20-\x7e]/g,"").replace(/\s+/g," ").trim();
// Bungkus per kata; kata yang lebih panjang dari baris dipecah (tidak pernah dipotong/hilang). Baris lanjutan diberi indent.
function bungkus(t,w,indent=""){const out=[];let cur="";
  const muat=()=>out.length?w-indent.length:w,dorong=()=>{out.push((out.length?indent:"")+cur);cur=""};
  for(let k of ascii(t).split(" ").filter(Boolean)){
    if(cur&&cur.length+1+k.length>muat())dorong();
    while(k.length>muat()){const m=muat();cur=k.slice(0,m);k=k.slice(m);dorong()}
    if(k)cur=cur?cur+" "+k:k}
  if(cur||!out.length)dorong();return out}
const tengah=(t,w)=>bungkus(t,w).map(s=>" ".repeat(Math.floor((w-s.length)/2))+s);
// Kiri dibungkus, kanan (harga) rata kanan di baris terakhir; tidak muat = baris sendiri.
function kiriKanan(a,b,w,indent="   "){b=ascii(b);const L=bungkus(a,w,indent),i=L.length-1;
  if(L[i].length+1+b.length<=w)L[i]=L[i]+" ".repeat(w-L[i].length-b.length)+b;else L.push(" ".repeat(w-b.length)+b);return L}
const tgl=iso=>{const d=new Date(iso||Date.now());if(isNaN(d))return "";
  const p=new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(d);
  const v=k=>(p.find(x=>x.type===k)||{}).value||"";return `${v("day")}/${v("month")}/${v("year")} ${v("hour")}:${v("minute")}`};

/* d: {no, at, kasir, nama, antre, baris:[{qty,item,variant,price}], sub, diskon, total, metode, uang, kembali, kode, urlKlaim, ulang, uji}
   Hasil: blok [{t, tebal?, besar?} | {qr:url}] — sama untuk tampilan cetak browser dan ESC/POS. */
// Nota pembatalan: tanpa ajakan, kartu koi, QR, atau ucapan terima kasih. d.batal = {jumlah, selesai, teks}
function blokBatal(d,mm){const w=KOLOM[mm]||32,B=[],T=(t,x)=>B.push({t,...x}),garis="-".repeat(w),ganda="=".repeat(w),b=d.batal;
  tengah(TOKO[0],w).forEach(t=>T(t,{tebal:true}));T(ganda);
  tengah("BATAL",Math.floor(w/2)).forEach(t=>T(t,{tebal:true,besar:true,lebar:true}));T(ganda);
  for(const [k,v] of [["No",d.no],["Tanggal",tgl(d.at)],["Bayar",d.metode]])if(v)bungkus(v,w-9).forEach((t,i)=>T((i?"":k.padEnd(7)+": ").padStart(i?9:0)+t));
  T(garis);for(const l of d.baris||[])kiriKanan(`${l.qty}x ${[l.item,l.variant].filter(Boolean).join(" ")}`,l.price?rp(l.qty*l.price):"gratis",w).forEach(t=>T(t));T(garis);
  const sub=(d.baris||[]).reduce((a,l)=>a+l.qty*l.price,0);if(sub>d.total)kiriKanan("Diskon",rp(d.total-sub),w).forEach(t=>T(t));
  kiriKanan("Total nota",rp(d.total),w).forEach(t=>T(t));
  kiriKanan("Uang kembali tunai",rp(b.jumlah),w).forEach(t=>T(t,{tebal:true,besar:true}));
  if(b.selesai)kiriKanan("Diserahkan",tgl(b.selesai),w).forEach(t=>T(t));T(ganda);
  tengah(b.teks||"Maaf ya, nota ini dibatalkan.",w).forEach(t=>T(t));return B}
function blok(d,mm,o){if(d.batal)return blokBatal(d,mm);o=o||opsiStruk();const sem=new Set(o.sembunyi||[]),r=!!o.ringkas;
  const w=KOLOM[mm]||32,B=[],garis={t:"-".repeat(w)},ganda={t:(r?"-":"=").repeat(w)},T=(t,x)=>B.push({t,...x});
  if(!d.uji&&!sem.has("logo"))B.push({logo:true});
  if(d.uji)tengah("*** NOTA UJI - BUKAN TRANSAKSI ***",w).forEach(t=>T(t,{tebal:true}));
  tengah(TOKO[0],w).forEach(t=>T(t,{tebal:true}));if(!r&&!sem.has("alamat"))TOKO.slice(1).forEach(s=>tengah(s,w).forEach(t=>T(t)));
  if(d.ulang)tengah("** CETAK ULANG **",w).forEach(t=>T(t));
  B.push(ganda);
  const info=[["No",d.no||"(belum terkirim)"],["Tanggal",tgl(d.at)],["Kasir",r||sem.has("kasir")?null:d.kasir],["Nama",d.nama],["Antrean",d.antre]].filter(x=>x[1]!=null&&x[1]!=="");
  for(const [k,v] of info)bungkus(v,w-9).forEach((t,i)=>T((i?"":k.padEnd(7)+": ").padStart(i?9:0)+t));
  B.push(garis);
  for(const l of d.baris||[]){const nama=[l.item,l.variant].filter(Boolean).join(" ");
    kiriKanan(`${l.qty}x ${nama}`,l.price?rp(l.qty*l.price):"gratis",w).forEach(t=>T(t))}
  const n=(d.baris||[]).reduce((a,l)=>a+(Number(l.qty)||0),0);
  B.push(garis);
  const sub=d.sub!=null?d.sub:(d.baris||[]).reduce((a,l)=>a+l.qty*l.price,0),disk=d.diskon!=null?d.diskon:Math.max(0,sub-d.total);
  if(disk>0){kiriKanan("Subtotal",rp(sub),w).forEach(t=>T(t));kiriKanan(d.promo?"Promo "+ascii(d.promo):"Diskon",rp(-disk),w).forEach(t=>T(t))}
  if(d.hadiah&&d.hadiah.length)kiriKanan("Hadiah",ascii(d.hadiah.join(", ")),w).forEach(t=>T(t));
  // TOTAL huruf ganda (lebar & tinggi) di setengah kolom; tidak muat = tinggi ganda saja
  const w2=Math.floor(w/2),tot=kiriKanan("TOTAL",rp(d.total),w2);
  if(tot.length===1)T(tot[0],{tebal:true,besar:true,lebar:true});else kiriKanan("TOTAL",rp(d.total),w).forEach(t=>T(t,{tebal:true,besar:true}));
  if(n&&!r)T(" ".repeat(Math.max(0,w-`${n} item`.length))+`${n} item`);
  if(d.metode)kiriKanan("Bayar",d.metode,w).forEach(t=>T(t));
  if(d.uang!=null&&d.uang>0){kiriKanan("Diterima",rp(d.uang),w).forEach(t=>T(t));kiriKanan("Kembalian",rp(d.kembali||0),w).forEach(t=>T(t))}
  if(d.kode&&d.urlKlaim&&!d.uji&&!sem.has("kartu")){B.push(garis);tengah(r?"Scan QR: nota + kartu koi gratis":"Scan QR, tarik kartu koi gratis",w).forEach(t=>T(t));
    if(!r)tengah("Berlaku 24 jam",w).forEach(t=>T(t));B.push({qr:d.urlKlaim,polos:r});
    tengah("Kode: "+d.kode,w).forEach(t=>T(t,{tebal:true}));if(!r){tengah("QR pudar? Ketik kodenya di",w).forEach(t=>T(t));tengah("Kolam Koi, tab Tarik",w).forEach(t=>T(t))}}
  B.push(ganda);
  const kaki=ascii(o.kaki||"").slice(0,90);
  if(kaki)tengah(kaki,w).slice(0,3).forEach(t=>T(t,{tebal:true,kaki:true}));else tengah("Terima kasih sudah mampir!",w).forEach(t=>T(t,{tebal:true}));
  if(!sem.has("ig"))tengah("@tokoteh.tjapduakoi",w).forEach(t=>T(t));
  if(!r)tengah(`~ ~  ${IKAN}  ~ ~`,w).forEach(t=>T(t));
  return B}

/* ---------- Label stiker gelas: satu label per cup, otomatis dari isi nota (tanpa ketukan tambahan) ---------- */
// d.baris[].variant sudah memuat ukuran, pilihan "(...)" dan catatan "“...”" (barisNota di kasir.js).
function labelBlok(d,mm){if(!d||d.uji)return [];const w=KOLOM[mm]||32,cup=[];
  for(const l of d.baris||[])for(let i=0;i<(Number(l.qty)||0);i++)cup.push(l);
  const jam=tgl(d.at).slice(-5),siapa=[d.antre!=null&&d.antre!==""?"#"+d.antre:"",ascii(d.nama||"").toUpperCase()].filter(Boolean).join(" ")||jam;
  return cup.map((l,i)=>{const B=[],T=(t,x)=>B.push({t,...x}),urut=`${i+1}/${cup.length}`;
    kiriKanan(siapa,urut,Math.floor(w/2),"").forEach(t=>T(t,{tebal:true,lebar:true}));
    bungkus(l.item,w).forEach(t=>T(t,{tebal:true}));
    bungkus(l.variant||"",w,"  ").filter(t=>t.trim()).forEach(t=>T(t));
    if(siapa!==jam)T(jam);
    return B})}
const teks=(d,mm)=>blok(d,mm).filter(b=>!b.logo).map(b=>b.qr?"[QR]":b.t);

/* ---------- Cara 1: jendela cetak browser ---------- */
// QR sebagai PNG hitam-putih, titik yang sama dengan printer Bluetooth (8 titik = 1 mm).
function qrImg(b){const q=qrGambar(b),c=document.createElement("canvas");c.width=q.w;c.height=q.h;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,q.w,q.h);x.fillStyle="#000";
  for(let r=0;r<q.h;r++)for(let k=0;k<q.w;k++)if(q.hitam(k,r))x.fillRect(k,r,1,1);return `<img class="kode-qr" style="width:${q.w/8}mm" src="${c.toDataURL()}" alt="">`}
const html=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function cetakBrowser(d,mm){
  const lama=document.getElementById("struk-cetak");if(lama)lama.remove();
  const el=document.createElement("div");el.id="struk-cetak";el.className="mm"+mm;
  el.innerHTML=blok(d,mm).map(b=>b.logo?(LOGO?`<img class="logo" src="${html(LOGO.src)}" alt="">`:""):b.qr?qrImg(b):`<pre class="${b.tebal?"tebal":""}${b.lebar?" lebar":b.besar?" besar":""}">${html(b.t)||" "}</pre>`).join("");
  const st=document.createElement("style");st.id="struk-gaya";
  // Area cetak 48 mm (58) / 72 mm (80); satu karakter = lebar/kolom, huruf mono ±0,6 em per karakter.
  st.textContent=`@page{size:${mm}mm auto;margin:0}#struk-cetak{display:none}
@media print{body>*:not(#struk-cetak){display:none!important}html,body{background:#fff!important;margin:0;padding:0}
#struk-cetak{display:block;width:${mm===80?72:48}mm;margin:0 auto;padding:2mm 0 6mm;color:#000}
#struk-cetak pre{margin:0;font:400 2.5mm/1.25 "Courier New",monospace;white-space:pre}#struk-cetak .tebal{font-weight:700}
#struk-cetak .besar{transform:scaleY(2);transform-origin:top;margin-bottom:1.25em}#struk-cetak .lebar{font-size:5mm}
#struk-cetak img{display:block;width:30mm;height:30mm;margin:1.5mm auto}#struk-cetak img.logo{width:26mm;height:26mm;margin:0 auto 1.5mm}#struk-cetak img.kode-qr{height:auto;image-rendering:pixelated}}`;
  const gl=document.getElementById("struk-gaya");if(gl)gl.remove();document.head.appendChild(st);document.body.appendChild(el);
  const bersih=()=>{el.remove();st.remove();removeEventListener("afterprint",bersih)};addEventListener("afterprint",bersih);
  g.print();setTimeout(()=>{if(el.isConnected)bersih()},60000)}

/* ---------- Cara 2: Bluetooth ESC/POS (teks + QR sebagai gambar raster) ---------- */
// Bluetooth memakai modul yang sama dengan booth (../booth/cetak.js: printer terakhir, prioritas 18f0/2af1, log ?debug=1).
const B=()=>g.BoothCetak||{};
const btBisa=()=>!!(B().didukung&&B().didukung());
const sambung=()=>B().sambung?B().sambung():Promise.reject(new Error("Modul printer belum termuat. Muat ulang halaman."));
const namaPrinter=()=>B().nama?B().nama():"";
const log=(...a)=>{if(B().log)B().log(...a)};
// 6 titik (0,75 mm) per kotak untuk tautan nota; tautan lebih panjang mengecil sampai muat.
// Struk penuh: QR di jendela karavan. Struk ringkas: QR polos supaya hemat kertas.
function qrGambar(b){let s=6,q;do q=g.KasirKode.qrTitik(b.qr,s);while(q.w>288&&--s>1);return b.polos?q:diKaravan(q,KARAVAN)}
// Jendela bingkai: 246x246 titik mulai (49,114). QR yang lebih besar dari jendela dicetak polos.
function diKaravan(q,K){if(!K||q.w>246)return q;const x0=49+((246-q.w)>>1),y0=114+((246-q.h)>>1);
  return {w:K.w,h:K.h,kiri:x0,atas:y0,hitam:(x,y)=>x>=0&&y>=0&&x<K.w&&y<K.h&&(!!K.hitam[y*K.w+x]||q.hitam(x-x0,y-y0))}}
function qrRaster(qr,lebarTitik){const q=qrGambar(qr),kiri=Math.floor((lebarTitik-q.w)/2),bw=lebarTitik/8,out=[0x1d,0x76,0x30,0,bw&255,bw>>8,q.h&255,q.h>>8];
  for(let y=0;y<q.h;y++)for(let bx=0;bx<bw;bx++){let b=0;for(let k=0;k<8;k++)if(q.hitam(bx*8+k-kiri,y))b|=0x80>>k;out.push(b)}
  return out}
// Logo di tengah kertas (GS v 0), lebar asli 232 titik.
function logoRaster(L){const bw=L/8,kiri=Math.floor((L-LOGO.w)/2),out=[0x1d,0x76,0x30,0,bw&255,bw>>8,LOGO.h&255,LOGO.h>>8];
  for(let y=0;y<LOGO.h;y++)for(let bx=0;bx<bw;bx++){let b=0;for(let k=0;k<8;k++){const x=bx*8+k-kiri;if(x>=0&&x<LOGO.w&&LOGO.hitam[y*LOGO.w+x])b|=0x80>>k}out.push(b)}
  out.push(0x0a);return out}
function escpos(d,mm){return escposDari(blok(d,mm),mm)}
function escposDari(BL,mm,awal=true){const out=awal?[0x1b,0x40]:[]; // ESC @
  for(const b of BL){
    if(b.logo){if(LOGO)out.push(...logoRaster(TITIK[mm]));continue}
    if(b.qr){out.push(...qrRaster(b,TITIK[mm]));continue}
    const uk=b.lebar?0x11:b.besar?0x01:0; // GS ! : 0x01 tinggi ganda, 0x11 tinggi & lebar ganda (baris sudah dipotong setengah kolom)
    if(b.tebal)out.push(0x1b,0x45,1);if(uk)out.push(0x1d,0x21,uk);
    for(const ch of b.t)out.push(ch.charCodeAt(0));out.push(0x0a);
    if(uk)out.push(0x1d,0x21,0);if(b.tebal)out.push(0x1b,0x45,0)}
  if(!awal)return out;out.push(0x1b,0x64,4);return new Uint8Array(out)} // majukan 4 baris untuk disobek
// Label: tiap label dipisah garis potong (printer 58 mm tanpa pisau), di akhir maju kertas.
function escposLabel(d,mm){const L=labelBlok(d,mm),out=[0x1b,0x40],potong=tengah("- - potong - -",KOLOM[mm]||32)[0];
  L.forEach((B,i)=>{if(i)out.push(0x0a,...escposDari([{t:potong}],mm,false),0x0a);out.push(...escposDari(B,mm,false))});
  out.push(0x1b,0x64,4);return new Uint8Array(out)}

/* ---------- Cara 3: gambar PNG hitam-putih (384/576 px) lalu menu Bagikan -> app printer bawaan printer (iPhone & Android) ---------- */
function bisaBagi(){try{return !!(g.navigator&&navigator.canShare&&navigator.canShare({files:[new File([""],"n.png",{type:"image/png"})]}))}catch(e){return false}}
function gambar(d,mm){return gambarDari(blok(d,mm),mm)}
function gambarDari(B,mm){const W=TITIK[mm],cols=KOLOM[mm],G=new Map(B.filter(b=>b.qr).map(b=>[b,qrGambar(b)]));
  const c=document.createElement("canvas"),x=c.getContext("2d");
  let fs=Math.floor(W/cols/0.6);x.font=`700 ${fs}px "Courier New",monospace`;
  const lebarTeks=x.measureText("M".repeat(cols)).width;if(lebarTeks>W)fs=Math.floor(fs*W/lebarTeks); // huruf mono HP lebih lebar: kecilkan
  const lh=Math.round(fs*1.3);let h=20;for(const b of B)h+=b.logo?(LOGO?LOGO.h+12:0):b.qr?G.get(b).h+16:lh*(b.besar||b.lebar?2:1);h+=48;
  c.width=W;c.height=h;x.fillStyle="#fff";x.fillRect(0,0,W,h);x.fillStyle="#000";x.textBaseline="top";let y=20;
  for(const b of B){
    if(b.logo){if(LOGO){const kiri=Math.floor((W-LOGO.w)/2);for(let i=0;i<LOGO.hitam.length;i++)if(LOGO.hitam[i])x.fillRect(kiri+i%LOGO.w,y+Math.floor(i/LOGO.w),1,1);y+=LOGO.h+12}continue}
    if(b.qr){const q=G.get(b),kiri=Math.floor((W-q.w)/2);
      for(let r=0;r<q.h;r++)for(let k=0;k<q.w;k++)if(q.hitam(k,r))x.fillRect(kiri+k,y+8+r,1,1);y+=q.h+16;continue}
    x.font=`${b.tebal?700:500} ${fs}px "Courier New",monospace`;
    if(b.besar||b.lebar){x.save();x.translate(0,y);x.scale(b.lebar?2:1,2);x.fillText(b.t,0,0);x.restore();y+=lh*2}else{x.fillText(b.t,0,y);y+=lh}}
  const im=x.getImageData(0,0,W,h),a=im.data; // ambang: murni hitam/putih supaya tajam di kertas thermal
  for(let i=0;i<a.length;i+=4){const v=a[i]<160?0:255;a[i]=a[i+1]=a[i+2]=v;a[i+3]=255}
  x.putImageData(im,0,0);return c}
async function cetakGambar(d,mm){const c0=gambar(d,mm),blob=await new Promise((ok,no)=>c0.toBlob(b=>b?ok(b):no(new Error("gambar nota gagal dibuat")),"image/png"));
  const f=new File([blob],`nota-${String(d.no||"koi").replace(/[^A-Za-z0-9-]/g,"")}.png`,{type:"image/png"});
  if(B().bagikan){await B().bagikan(c0,f.name);return} // Bagikan; tanpa Bagikan (Bluefy) gambar ditampilkan besar, tidak diam
  if(bisaBagi()){try{await navigator.share({files:[f],title:f.name});return}catch(e){if(e&&e.name==="AbortError")return}} // dibatalkan kasir = bukan galat
  // Bagikan tidak bisa (izin habis / browser lama): unduh gambarnya, lalu buka dari app printer.
  const u=URL.createObjectURL(blob),el=document.createElement("a");el.href=u;el.download=f.name;document.body.appendChild(el);el.click();
  setTimeout(()=>{URL.revokeObjectURL(u);el.remove()},10000)}

/* ---------- Pintu utama ---------- */
// Dipanggil langsung dari handler klik: untuk Bluetooth, pilih/sambung printer dimulai SEBELUM await apa pun.
async function cetak(d){const s=setelan();
  const awal=s.cara==="bt"&&btBisa()?B().mulai():null;log("cetak nota",s.cara,s.mm+"mm");
  try{if(s.cara==="bt"){if(!btBisa())throw new Error("Browser ini tidak bisa Bluetooth. Pakai Chrome (Android) atau Bluefy (iPhone), atau pilih cara Gambar.");
      await awal;await Promise.race([B().kirim(escpos(d,s.mm)),new Promise((_,no)=>setTimeout(()=>no(new Error("Printer tidak menjawab. Cek printer menyala dan dekat.")),120000))])}
    else if(s.cara==="gambar")await cetakGambar(d,s.mm);
    else cetakBrowser(d,s.mm);
    return {ok:true}}
  catch(e){log("cetak nota gagal",e);return {ok:false,pesan:"Nota tidak tercetak: "+String((e&&e.message)||"printer bermasalah").replace(/\.$/,"")+". Transaksi tetap tersimpan."}}}

// Label gelas setelah nota (dipanggil kasir.js setelah cetak nota / Lunas). Tidak pernah melempar; label gagal tidak menahan transaksi.
async function cetakLabel(d){const s=setelan();if(s.label==="mati"||!d||d.uji)return {ok:true,lewat:true};
  const L=labelBlok(d,s.mm);if(!L.length)return {ok:true,lewat:true};
  try{if(s.label==="bt2"){const P=g.KasirPrinter2;if(!P)throw new Error("Modul printer label belum termuat");await P.kirim(escposLabel(d,s.mm))}
    else if(s.label==="sama"&&s.cara==="bt"&&btBisa()){await B().mulai();await B().kirim(escposLabel(d,s.mm))}
    else{const garisPotong=[{t:"- - - - potong - - - -"}],semua=L.flatMap((x,i)=>i?[...garisPotong,...x]:x),c=gambarDari(semua,s.mm);
      if(B().bagikan)await B().bagikan(c,`label-${String(d.no||"koi").replace(/[^A-Za-z0-9-]/g,"")}.png`);else throw new Error("Bagikan gambar tidak didukung browser ini")}
    return {ok:true}}
  catch(e){log("cetak label gagal",e);return {ok:false,pesan:"Label tidak tercetak: "+String((e&&e.message)||"printer bermasalah").replace(/\.$/,"")+". Nota tetap tersimpan."}}}

const K={setelan,simpan,arsipkan,dariArsip,blok,teks,bungkus,cetak,sambung,btBisa,bisaBagi,namaPrinter,escpos,gambar,KOLOM,BAGIAN,labelBlok,escposLabel,cetakLabel,gambarDari,diKaravan};
g.KasirCetak=K;
if(typeof module==="object"&&module.exports)module.exports=K;
})(typeof globalThis!=="undefined"?globalThis:window);
