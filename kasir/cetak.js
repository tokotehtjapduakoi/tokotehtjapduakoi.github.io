/* Kasir · cetak nota thermal 58 mm (32 kolom) / 80 mm (48 kolom). Setelan per HP (localStorage "kasir.cetak").
   Cara "browser": jendela cetak biasa dengan @page selebar kertas (printer terpasang di HP/laptop, AirPrint, RawBT di Android).
   Cara "bt": langsung ke printer thermal Bluetooth (ESC/POS lewat Web Bluetooth, hanya Chrome Android / laptop).
   Cara "gambar": nota jadi PNG hitam-putih selebar kertas, lalu menu Bagikan -> app printer bawaan printer (iPhone & Android).
   Cetak tidak pernah menghentikan transaksi: cetak() tidak melempar error, hasilnya {ok, pesan}. */
(function(g){
"use strict";
const KOLOM={58:32,80:48},TITIK={58:384,80:576},KUNCI="kasir.cetak",KUNCI_ARSIP="kasir.struk";
const TOKO=["Teh Tarik Tjap Dua Koi","Caravan Toko Teh","Mahakam Lampion Garden, Samarinda"];

// Cara: "gambar" (PNG -> Bagikan -> app printer; bawaan bila HP bisa membagikan file), "bt" (Bluetooth langsung), "browser" (Print).
function setelan(){let s={};try{s=JSON.parse(localStorage.getItem(KUNCI)||"{}")||{}}catch(e){}
  return {mm:KOLOM[s.mm]?s.mm:58,cara:["gambar","bt","browser"].includes(s.cara)?s.cara:(bisaBagi()?"gambar":"browser"),otomatis:!!s.otomatis}}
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
function blok(d,mm){const w=KOLOM[mm]||32,B=[],garis={t:"-".repeat(w)},T=(t,o)=>B.push({t,...o});
  if(d.uji)tengah("*** NOTA UJI - BUKAN TRANSAKSI ***",w).forEach(t=>T(t,{tebal:true}));
  tengah(TOKO[0],w).forEach(t=>T(t,{tebal:true}));TOKO.slice(1).forEach(s=>tengah(s,w).forEach(t=>T(t)));
  if(d.ulang)tengah("** CETAK ULANG **",w).forEach(t=>T(t));
  B.push(garis);
  const info=[["No",d.no||"(belum terkirim)"],["Tanggal",tgl(d.at)],["Kasir",d.kasir],["Nama",d.nama],["Antrean",d.antre]].filter(x=>x[1]!=null&&x[1]!=="");
  for(const [k,v] of info)bungkus(v,w-9).forEach((t,i)=>T((i?"":k.padEnd(7)+": ").padStart(i?9:0)+t));
  B.push(garis);
  for(const l of d.baris||[]){const nama=[l.item,l.variant].filter(Boolean).join(" ");
    kiriKanan(`${l.qty}x ${nama}`,l.price?rp(l.qty*l.price):"gratis",w).forEach(t=>T(t))}
  B.push(garis);
  const sub=d.sub!=null?d.sub:(d.baris||[]).reduce((a,l)=>a+l.qty*l.price,0),disk=d.diskon!=null?d.diskon:Math.max(0,sub-d.total);
  if(disk>0){kiriKanan("Subtotal",rp(sub),w).forEach(t=>T(t));kiriKanan("Diskon",rp(-disk),w).forEach(t=>T(t))}
  kiriKanan("TOTAL",rp(d.total),w).forEach(t=>T(t,{tebal:true,besar:true}));
  if(d.metode)kiriKanan("Bayar",d.metode,w).forEach(t=>T(t));
  if(d.uang!=null&&d.uang>0){kiriKanan("Diterima",rp(d.uang),w).forEach(t=>T(t));kiriKanan("Kembalian",rp(d.kembali||0),w).forEach(t=>T(t))}
  if(d.kode&&d.urlKlaim&&!d.uji){B.push(garis);tengah("Scan: nota online + kartu koi",w).forEach(t=>T(t));B.push({qr:d.urlKlaim});
    tengah("Kode: "+d.kode,w).forEach(t=>T(t,{tebal:true}))}
  B.push(garis);tengah("Terima kasih - @tokoteh.tjapduakoi",w).forEach(t=>T(t));
  return B}
const teks=(d,mm)=>blok(d,mm).map(b=>b.qr?"[QR]":b.t);

/* ---------- Cara 1: jendela cetak browser ---------- */
function qrUrl(t){const q=g.qrcode(0,"M");q.addData(t);q.make();
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(q.createSvgTag({cellSize:4,margin:1,scalable:true}))}
const html=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function cetakBrowser(d,mm){
  const lama=document.getElementById("struk-cetak");if(lama)lama.remove();
  const el=document.createElement("div");el.id="struk-cetak";el.className="mm"+mm;
  el.innerHTML=blok(d,mm).map(b=>b.qr?`<img src="${qrUrl(b.qr)}" alt="">`:`<pre${b.tebal?' class="tebal"':""}>${html(b.t)||" "}</pre>`).join("");
  const st=document.createElement("style");st.id="struk-gaya";
  // Area cetak 48 mm (58) / 72 mm (80); satu karakter = lebar/kolom, huruf mono ±0,6 em per karakter.
  st.textContent=`@page{size:${mm}mm auto;margin:0}#struk-cetak{display:none}
@media print{body>*:not(#struk-cetak){display:none!important}html,body{background:#fff!important;margin:0;padding:0}
#struk-cetak{display:block;width:${mm===80?72:48}mm;margin:0 auto;padding:2mm 0 6mm;color:#000}
#struk-cetak pre{margin:0;font:400 2.5mm/1.25 "Courier New",monospace;white-space:pre}#struk-cetak .tebal{font-weight:700}
#struk-cetak img{display:block;width:30mm;height:30mm;margin:1.5mm auto}}`;
  const gl=document.getElementById("struk-gaya");if(gl)gl.remove();document.head.appendChild(st);document.body.appendChild(el);
  const bersih=()=>{el.remove();st.remove();removeEventListener("afterprint",bersih)};addEventListener("afterprint",bersih);
  g.print();setTimeout(()=>{if(el.isConnected)bersih()},60000)}

/* ---------- Cara 2: Bluetooth ESC/POS (teks + QR sebagai gambar raster) ---------- */
// Layanan BLE printer thermal murah yang umum (sama dengan booth/cetak.js).
const LAYANAN=[0x18f0,0xff00,0xffe0,0xfee7,0xae30,"e7810a71-73ae-499d-8c15-faa9aef0c3f2","49535343-fe7d-4ae5-8fa9-9fafd205e455"];
let tulis=null,alat=null;
const btBisa=()=>!!(g.navigator&&navigator.bluetooth&&navigator.bluetooth.requestDevice);
async function cariTulis(srv){for(const l of await srv.getPrimaryServices())for(const c of await l.getCharacteristics())
  if(c.properties.writeWithoutResponse||c.properties.write)return c;return null}
// Deteksi fitur, bukan OS: iPhone dengan browser Bluefy punya navigator.bluetooth dan boleh memakai jalur ini.
const PESAN_BLE="Printer tidak ditemukan lewat Bluetooth LE atau gagal tersambung. Kalau printer hanya Bluetooth klasik: di iPhone pakai 'Gambar ke app printer', di Android pakai RawBT (cara Print). Pastikan printer menyala dan tidak sedang tersambung ke HP lain.";
async function pasang(a){alat=a;alat.addEventListener("gattserverdisconnected",()=>{tulis=null});
  try{tulis=await cariTulis(await alat.gatt.connect())}catch(e){tulis=null}
  if(!tulis)throw new Error(PESAN_BLE);
  try{localStorage.setItem(KUNCI+".nama",alat.name||"Printer");localStorage.setItem(KUNCI+".id",alat.id)}catch(e){}return alat.name||"Printer"}
async function sambung(){if(!btBisa())throw new Error("Browser ini tidak bisa Bluetooth. Pakai Chrome (Android) atau Bluefy (iPhone), atau pilih cara Gambar.");
  let a;try{a=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:LAYANAN})}catch(e){throw new Error(PESAN_BLE)}
  return pasang(a)}
// Printer terakhir (bila browser mengizinkan getDevices): cetak berikutnya tanpa memilih ulang.
async function printerLama(){try{const id=localStorage.getItem(KUNCI+".id");if(!id||!navigator.bluetooth.getDevices)return null;
  return (await navigator.bluetooth.getDevices()).find(d=>d.id===id)||null}catch(e){return null}}
const namaPrinter=()=>alat&&alat.name||(()=>{try{return localStorage.getItem(KUNCI+".nama")||""}catch(e){return ""}})();
async function kirim(data){
  if(!tulis&&!alat)alat=await printerLama();
  if(!tulis&&alat&&alat.gatt)await pasang(alat);
  if(!tulis)await sambung(); // pertama kali: kasir memilih printer
  const cepat=!!tulis.properties.writeWithoutResponse,n=cepat?180:100;
  for(let i=0;i<data.length;i+=n){const p=data.slice(i,i+n);
    if(cepat){await tulis.writeValueWithoutResponse(p);await new Promise(ok=>setTimeout(ok,12))}else await tulis.writeValue(p)}}
function qrRaster(t,lebarTitik){const q=g.qrcode(0,"M");q.addData(t);q.make();const n=q.getModuleCount()+2,
  s=Math.max(2,Math.floor(Math.min(240,lebarTitik)/n)),px=n*s,kiri=Math.floor((lebarTitik-px)/2),bw=lebarTitik/8,out=[0x1d,0x76,0x30,0,bw&255,bw>>8,px&255,px>>8];
  for(let y=0;y<px;y++)for(let bx=0;bx<bw;bx++){let b=0;for(let k=0;k<8;k++){const x=bx*8+k-kiri,r=Math.floor(y/s)-1,c=Math.floor(x/s)-1;
    if(x>=0&&x<px&&r>=0&&c>=0&&r<n-2&&c<n-2&&q.isDark(r,c))b|=0x80>>k}out.push(b)}
  return out}
function escpos(d,mm){const out=[0x1b,0x40]; // ESC @
  for(const b of blok(d,mm)){
    if(b.qr){out.push(...qrRaster(b.qr,TITIK[mm]));continue}
    if(b.tebal)out.push(0x1b,0x45,1);if(b.besar)out.push(0x1d,0x21,0x01); // tebal, tinggi ganda (lebar tetap: kolom aman)
    for(const ch of b.t)out.push(ch.charCodeAt(0));out.push(0x0a);
    if(b.besar)out.push(0x1d,0x21,0);if(b.tebal)out.push(0x1b,0x45,0)}
  out.push(0x1b,0x64,4);return new Uint8Array(out)} // majukan 4 baris untuk disobek

/* ---------- Cara 3: gambar PNG hitam-putih (384/576 px) lalu menu Bagikan -> app printer bawaan printer (iPhone & Android) ---------- */
function bisaBagi(){try{return !!(g.navigator&&navigator.canShare&&navigator.canShare({files:[new File([""],"n.png",{type:"image/png"})]}))}catch(e){return false}}
function gambar(d,mm){const W=TITIK[mm],cols=KOLOM[mm],B=blok(d,mm),qrPx=Math.min(240,W-48);
  const c=document.createElement("canvas"),x=c.getContext("2d");
  let fs=Math.floor(W/cols/0.6);x.font=`700 ${fs}px "Courier New",monospace`;
  const lebarTeks=x.measureText("M".repeat(cols)).width;if(lebarTeks>W)fs=Math.floor(fs*W/lebarTeks); // huruf mono HP lebih lebar: kecilkan
  const lh=Math.round(fs*1.3);let h=20;for(const b of B)h+=b.qr?qrPx+16:lh*(b.besar?2:1);h+=48;
  c.width=W;c.height=h;x.fillStyle="#fff";x.fillRect(0,0,W,h);x.fillStyle="#000";x.textBaseline="top";let y=20;
  for(const b of B){
    if(b.qr){const q=g.qrcode(0,"M");q.addData(b.qr);q.make();const n=q.getModuleCount(),s=Math.floor(qrPx/n),kiri=Math.floor((W-s*n)/2);
      for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(q.isDark(r,k))x.fillRect(kiri+k*s,y+8+r*s,s,s);y+=qrPx+16;continue}
    x.font=`${b.tebal?700:500} ${fs}px "Courier New",monospace`;
    if(b.besar){x.save();x.translate(0,y);x.scale(1,2);x.fillText(b.t,0,0);x.restore();y+=lh*2}else{x.fillText(b.t,0,y);y+=lh}}
  const im=x.getImageData(0,0,W,h),a=im.data; // ambang: murni hitam/putih supaya tajam di kertas thermal
  for(let i=0;i<a.length;i+=4){const v=a[i]<160?0:255;a[i]=a[i+1]=a[i+2]=v;a[i+3]=255}
  x.putImageData(im,0,0);return c}
async function cetakGambar(d,mm){const blob=await new Promise((ok,no)=>gambar(d,mm).toBlob(b=>b?ok(b):no(new Error("gambar nota gagal dibuat")),"image/png"));
  const f=new File([blob],`nota-${String(d.no||"koi").replace(/[^A-Za-z0-9-]/g,"")}.png`,{type:"image/png"});
  if(bisaBagi()){try{await navigator.share({files:[f],title:f.name});return}catch(e){if(e&&e.name==="AbortError")return}} // dibatalkan kasir = bukan galat
  // Bagikan tidak bisa (izin habis / browser lama): unduh gambarnya, lalu buka dari app printer.
  const u=URL.createObjectURL(blob),el=document.createElement("a");el.href=u;el.download=f.name;document.body.appendChild(el);el.click();
  setTimeout(()=>{URL.revokeObjectURL(u);el.remove()},10000)}

/* ---------- Pintu utama ---------- */
async function cetak(d){const s=setelan();
  try{if(s.cara==="bt")await Promise.race([kirim(escpos(d,s.mm)),new Promise((_,no)=>setTimeout(()=>no(new Error("Printer tidak menjawab. Cek printer menyala dan dekat.")),20000))]);
    else if(s.cara==="gambar")await cetakGambar(d,s.mm);
    else cetakBrowser(d,s.mm);
    return {ok:true}}
  catch(e){tulis=s.cara==="bt"?null:tulis;return {ok:false,pesan:"Nota tidak tercetak: "+((e&&e.message)||"printer bermasalah")+". Transaksi tetap tersimpan."}}}

const K={setelan,simpan,arsipkan,dariArsip,blok,teks,bungkus,cetak,sambung,btBisa,bisaBagi,namaPrinter,escpos,gambar,KOLOM};
g.KasirCetak=K;
if(typeof module==="object"&&module.exports)module.exports=K;
})(typeof globalThis!=="undefined"?globalThis:window);
