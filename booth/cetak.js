/* iPadBooth · cetak struk ke printer thermal Bluetooth 80 mm / 58 mm (ESC/POS, mis. iWare portable).
   Web Bluetooth: Chrome Android/laptop, dan iPad lewat browser Bluefy (Safari iPad tidak mendukung Bluetooth di web).
   Gambar diubah ke hitam-putih selebar area cetak (80 mm = 576 titik, 58 mm = 384 titik @203 dpi) dengan dithering,
   lalu dikirim sebagai GS v 0. Ukuran kertas: BOOTH_CONFIG.kertasMm (bawaan 80). */
(function(g){
"use strict";
const KERTAS={80:576,58:384};
// Ukuran kertas: pilihan kru di layar hasil (diingat di alat ini) → BOOTH_CONFIG.kertasMm → 80 mm.
const KUNCI_KERTAS="booth.kertasMm";
function kertas(){let m=null;try{m=Number(localStorage.getItem(KUNCI_KERTAS))}catch(e){}
  if(KERTAS[m])return m;const o=Number(g.BOOTH_STRUK_MM);if(KERTAS[o])return o; // setelan pemilik (booth_settings.print.struk_mm)
  const c=Number(((typeof window!=="undefined"&&window.BOOTH_CONFIG)||{}).kertasMm);return KERTAS[c]?c:80}
function aturKertas(mm){if(!KERTAS[mm])return;try{localStorage.setItem(KUNCI_KERTAS,String(mm))}catch(e){}}
const lebar=()=>KERTAS[kertas()];
// Layanan BLE yang umum dipakai printer thermal murah. Printer lain: tambahkan UUID di sini.
const LAYANAN=[0x18f0,0xff00,0xffe0,0xfee7,0xae30,"e7810a71-73ae-499d-8c15-faa9aef0c3f2","49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb"];
let tulis=null,alat=null;

const didukung=()=>!!(navigator.bluetooth&&navigator.bluetooth.requestDevice);

/* rgba (Uint8ClampedArray) w x h → byte ESC/POS: reset, gambar raster per 24 baris, majukan kertas. */
function dither(rgba,w,h){
  const abu=new Float32Array(w*h);
  for(let i=0;i<w*h;i++){const a=rgba[i*4+3]/255;let v=255-(255-(0.299*rgba[i*4]+0.587*rgba[i*4+1]+0.114*rgba[i*4+2]))*a;
    v=v>=228?255:255*Math.pow(Math.min(1,Math.max(0,(v/255-0.5)*1.15+0.5)),0.85); // kontras +15% & sedikit terang: wajah tidak gosong di kertas thermal
    abu[i]=v} // kertas krem/hampir putih = putih bersih, bukan taburan titik
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){ // Floyd–Steinberg: gradasi foto jadi titik, bukan blok hitam
    const i=y*w+x,lama=abu[i],baru=lama<128?0:255,e=lama-baru;abu[i]=baru;
    if(x+1<w)abu[i+1]+=e*7/16;
    if(y+1<h){if(x>0)abu[i+w-1]+=e*3/16;abu[i+w]+=e*5/16;if(x+1<w)abu[i+w+1]+=e/16}
  }
  return abu}
function escpos(rgba,w,h){const abu=dither(rgba,w,h);
  const bw=Math.ceil(w/8),keluar=[0x1b,0x40]; // ESC @
  for(let y0=0;y0<h;y0+=24){const n=Math.min(24,h-y0);
    keluar.push(0x1d,0x76,0x30,0,bw&255,bw>>8,n&255,n>>8); // GS v 0
    for(let y=y0;y<y0+n;y++)for(let bx=0;bx<bw;bx++){let b=0;
      for(let k=0;k<8;k++){const x=bx*8+k;if(x<w&&abu[y*w+x]===0)b|=0x80>>k}keluar.push(b)}
  }
  keluar.push(0x1b,0x64,4); // ESC d 4: majukan 4 baris supaya bisa disobek
  return new Uint8Array(keluar);
}

/* Kanvas struk (+ QR di bawahnya) → kanvas 384 titik. qrSvgUrl: data URL gambar QR (opsional). */
async function siapkan(cv,qrGambar,teksQr,mm){
  const L=KERTAS[mm]||lebar(),k=L/384,s=L/cv.width,h1=Math.round(cv.height*s),q=qrGambar?Math.round(240*k):0,h=h1+(q?q+Math.round(70*k):0);
  const c=document.createElement("canvas");c.width=L;c.height=h;const x=c.getContext("2d");
  x.fillStyle="#fff";x.fillRect(0,0,L,h);x.drawImage(cv,0,0,L,h1);
  if(q){x.imageSmoothingEnabled=false;x.drawImage(qrGambar,(L-q)/2,h1+10,q,q);
    x.fillStyle="#000";x.font=`600 ${Math.round(20*k)}px system-ui,sans-serif`;x.textAlign="center";x.fillText(teksQr||"",L/2,h1+q+Math.round(44*k),L-20)}
  return c;
}

// Deteksi fitur, bukan OS: iPhone/iPad dengan browser Bluefy punya navigator.bluetooth dan boleh memakai jalur ini.
const PESAN_BLE="Printer tidak ditemukan atau gagal tersambung. Printer ini mungkin tidak mendukung Bluetooth Low Energy (banyak printer murah hanya Bluetooth klasik). Pakai 'Gambar ke app printer'.";
const KUNCI_ALAT="booth.printerId";
async function pasang(a){alat=a;alat.addEventListener("gattserverdisconnected",()=>{tulis=null});
  try{localStorage.setItem(KUNCI_ALAT,a.id)}catch(e){}
  let srv;try{srv=await alat.gatt.connect()}catch(e){throw new Error(PESAN_BLE)}
  for(const l of await srv.getPrimaryServices())for(const c of await l.getCharacteristics())
    if(c.properties.writeWithoutResponse||c.properties.write){tulis=c;return alat.name||"Printer"}
  throw new Error(PESAN_BLE)}
async function sambung(){
  if(!didukung())throw new Error("Browser ini tidak bisa Bluetooth. Di iPhone/iPad pakai browser Bluefy; di Android pakai Chrome.");
  let a;try{a=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:LAYANAN})}
  catch(e){throw new Error(PESAN_BLE)} // daftar kosong / dibatalkan
  return pasang(a);
}
// Printer terakhir (bila browser mengizinkan getDevices): cetak berikutnya tanpa memilih ulang.
async function printerLama(){try{const id=localStorage.getItem(KUNCI_ALAT);if(!id||!navigator.bluetooth.getDevices)return null;
  return (await navigator.bluetooth.getDevices()).find(d=>d.id===id)||null}catch(e){return null}}
async function sambungLagi(){if(tulis)return;if(!alat)alat=await printerLama();
  if(alat&&alat.gatt){try{await pasang(alat);return}catch(e){}}
  if(!tulis)await sambung()}

async function kirim(data){
  await sambungLagi();
  const cepat=!!tulis.properties.writeWithoutResponse,ukuran=cepat?180:100;
  for(let i=0;i<data.length;i+=ukuran){const p=data.slice(i,i+ukuran);
    if(cepat){await tulis.writeValueWithoutResponse(p);await new Promise(ok=>setTimeout(ok,12))} // jeda: buffer printer kecil
    else await tulis.writeValue(p)}
}

async function cetak(cv,qrGambar,teksQr,salinan=1,mm){
  const c=await siapkan(cv,qrGambar,teksQr,mm),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,data=escpos(d,c.width,c.height);
  for(let i=0;i<Math.max(1,Math.min(2,salinan|0));i++)await kirim(data);
}
/* Struk sebagai gambar hitam-putih (titik dithering sama persis dengan yang dikirim ke printer) untuk app printer / AirPrint. */
async function gambarStruk(cv,qrGambar,teksQr,mm){
  const c=await siapkan(cv,qrGambar,teksQr,mm),x=c.getContext("2d"),im=x.getImageData(0,0,c.width,c.height),abu=dither(im.data,c.width,c.height);
  for(let i=0;i<abu.length;i++){const v=abu[i]===0?0:255;im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v;im.data[i*4+3]=255}
  x.putImageData(im,0,0);return c}
/* Menu Bagikan (iPad/iPhone/Android: AirPrint atau app printer); tidak bisa = unduh. Hasil: "bagikan" | "batal" | "unduh". */
async function bagikan(c,nama,tipe="image/png"){const b=await new Promise((ok,no)=>c.toBlob(x=>x?ok(x):no(new Error("Gambar gagal dibuat")),tipe,0.95));
  const f=new File([b],nama,{type:tipe});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return "bagikan"}catch(e){if(e&&e.name==="AbortError")return "batal"}}
  const u=URL.createObjectURL(b),a=document.createElement("a");a.href=u;a.download=nama;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},10000);return "unduh"}
const tersambung=()=>!!tulis;
const nama=()=>alat&&alat.name||"";

/* ---------- Cetak foto (printer foto 4R / 4x6 inci, AirPrint) ----------
   Tiap frame ditata supaya satu kertas 4x6 @300 dpi terpakai penuh, tanpa sisa terbuang:
   strip = 2 strip berdampingan (gunting tengah), kartu = 2 kartu ukuran asli 63x88 mm berdampingan (kertas mendatar),
   tiket = 2 tiket bertumpuk (kertas mendatar), 1 foto/kolase/poster = penuh. Dua salinan = untuk berdua. */
const LEMBAR_DATAR=["card","tiket"];
function garisPotong(x,X,Y,W,H){const p=30,g=14;x.save();x.strokeStyle="#9a9a9a";x.lineWidth=2;x.beginPath();
  for(const [cx,cy,dx,dy] of [[X,Y,-1,-1],[X+W,Y,1,-1],[X,Y+H,-1,1],[X+W,Y+H,1,1]]){
    x.moveTo(cx+dx*g,cy);x.lineTo(cx+dx*(g+p),cy);x.moveTo(cx,cy+dy*g);x.lineTo(cx,cy+dy*(g+p))}
  x.stroke();x.restore()}
function lembarFoto(cv,layout){
  const datar=LEMBAR_DATAR.includes(layout),W=datar?1800:1200,H=datar?1200:1800,c=document.createElement("canvas");c.width=W;c.height=H;
  const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,W,H);
  if(/^strip/.test(layout)){x.drawImage(cv,0,0,600,1800);x.drawImage(cv,600,0,600,1800);
    x.strokeStyle="rgba(0,0,0,.25)";x.setLineDash([10,14]);x.beginPath();x.moveTo(600,0);x.lineTo(600,30);x.moveTo(600,1770);x.lineTo(600,1800);x.stroke()}
  else if(layout==="card"){const cw=744,ch=1039,gap=(W-2*cw)/3,Y=(H-ch)/2; // 2 kartu ukuran asli
    for(const X of [gap,2*gap+cw]){x.drawImage(cv,X,Y,cw,ch);garisPotong(x,X,Y,cw,ch)}}
  else if(layout==="tiket"){const th=Math.floor(H/2)-24,tw=Math.round(th*1800/700),X=(W-tw)/2; // 2 tiket bertumpuk
    for(const Y of [12,H/2+12]){x.drawImage(cv,X,Y,tw,th);garisPotong(x,X,Y,tw,th)}}
  else x.drawImage(cv,0,0,W,H);
  return c;
}
/* Kirim ke printer foto: lembar share iOS/Android (pilih Print / aplikasi printer) → dialog cetak → unduh. */
async function cetakFoto(cv,layout,namaFile){
  const c=lembarFoto(cv,layout),b=await new Promise(ok=>c.toBlob(ok,"image/jpeg",0.95));
  const file=new File([b],(namaFile||"foto-booth")+".jpg",{type:"image/jpeg"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return "bagikan"}
  const url=URL.createObjectURL(b),datar=LEMBAR_DATAR.includes(layout),f=document.createElement("iframe");
  f.style.cssText="position:fixed;width:0;height:0;border:0;right:0;bottom:0";document.body.appendChild(f);
  f.srcdoc=`<!doctype html><style>@page{size:${datar?"6in 4in":"4in 6in"};margin:0}html,body{margin:0}img{width:100%;height:auto;display:block}</style><img src="${url}">`;
  await new Promise(ok=>{f.onload=ok;setTimeout(ok,1500)});
  try{f.contentWindow.focus();f.contentWindow.print();return "cetak"}
  catch(e){const a=document.createElement("a");a.href=url;a.download=file.name;a.click();return "unduh"}
  finally{setTimeout(()=>{f.remove();URL.revokeObjectURL(url)},60000)}
}

/* Cetak ulang dari foto hasil yang tersimpan (Kasir tab Booth / Pemilik Booth Memori). url = URL bertanda tangan.
   atur: {struk_mm, salinan, bt}. Receipt: Bluetooth bila diminta & didukung, selain itu gambar hitam-putih -> Bagikan. Lainnya: lembar 4R. */
async function cetakUlang(url,layout,atur={}){
  const im=new Image();im.crossOrigin="anonymous";im.src=url;await im.decode();
  const cv=document.createElement("canvas");cv.width=im.naturalWidth;cv.height=im.naturalHeight;cv.getContext("2d").drawImage(im,0,0);
  if(layout==="receipt"){const mm=KERTAS[atur.struk_mm]?atur.struk_mm:kertas();
    if(atur.bt&&didukung()){await cetak(cv,null,"",atur.salinan||1,mm);return "cetak"}
    return bagikan(await gambarStruk(cv,null,"",mm),"struk-tjapduakoi.png")}
  return cetakFoto(cv,layout,"foto-booth-"+layout)}

g.BoothCetak={cetakUlang,didukung,sambung,cetak,siapkan,escpos,dither,gambarStruk,bagikan,tersambung,nama,lebar,kertas,aturKertas,KERTAS,lembarFoto,cetakFoto};
})(typeof window!=="undefined"?window:globalThis);
