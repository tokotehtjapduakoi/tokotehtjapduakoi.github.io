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
  if(KERTAS[m])return m;const c=Number(((typeof window!=="undefined"&&window.BOOTH_CONFIG)||{}).kertasMm);return KERTAS[c]?c:80}
function aturKertas(mm){if(!KERTAS[mm])return;try{localStorage.setItem(KUNCI_KERTAS,String(mm))}catch(e){}}
const lebar=()=>KERTAS[kertas()];
// Layanan BLE yang umum dipakai printer thermal murah. Printer lain: tambahkan UUID di sini.
const LAYANAN=[0x18f0,0xff00,0xffe0,0xfee7,0xae30,"e7810a71-73ae-499d-8c15-faa9aef0c3f2","49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb"];
let tulis=null,alat=null;

const didukung=()=>!!(navigator.bluetooth&&navigator.bluetooth.requestDevice);

/* rgba (Uint8ClampedArray) w x h → byte ESC/POS: reset, gambar raster per 24 baris, majukan kertas. */
function escpos(rgba,w,h){
  const abu=new Float32Array(w*h);
  for(let i=0;i<w*h;i++){const a=rgba[i*4+3]/255;let v=255-(255-(0.299*rgba[i*4]+0.587*rgba[i*4+1]+0.114*rgba[i*4+2]))*a;
    abu[i]=v>=228?255:v} // kertas krem/hampir putih = putih bersih, bukan taburan titik
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){ // Floyd–Steinberg: gradasi foto jadi titik, bukan blok hitam
    const i=y*w+x,lama=abu[i],baru=lama<128?0:255,e=lama-baru;abu[i]=baru;
    if(x+1<w)abu[i+1]+=e*7/16;
    if(y+1<h){if(x>0)abu[i+w-1]+=e*3/16;abu[i+w]+=e*5/16;if(x+1<w)abu[i+w+1]+=e/16}
  }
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
async function siapkan(cv,qrGambar,teksQr){
  const L=lebar(),k=L/384,s=L/cv.width,h1=Math.round(cv.height*s),q=qrGambar?Math.round(240*k):0,h=h1+(q?q+Math.round(70*k):0);
  const c=document.createElement("canvas");c.width=L;c.height=h;const x=c.getContext("2d");
  x.fillStyle="#fff";x.fillRect(0,0,L,h);x.drawImage(cv,0,0,L,h1);
  if(q){x.imageSmoothingEnabled=false;x.drawImage(qrGambar,(L-q)/2,h1+10,q,q);
    x.fillStyle="#000";x.font=`600 ${Math.round(20*k)}px system-ui,sans-serif`;x.textAlign="center";x.fillText(teksQr||"",L/2,h1+q+Math.round(44*k),L-20)}
  return c;
}

async function sambung(){
  if(!didukung())throw new Error("Browser ini tidak bisa Bluetooth. Di iPad pakai browser Bluefy; di Android pakai Chrome.");
  alat=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:LAYANAN});
  alat.addEventListener("gattserverdisconnected",()=>{tulis=null});
  const srv=await alat.gatt.connect();
  for(const l of await srv.getPrimaryServices())for(const c of await l.getCharacteristics())
    if(c.properties.writeWithoutResponse||c.properties.write){tulis=c;return alat.name||"Printer"}
  throw new Error("Printer tersambung tapi tidak menerima data. Coba nyalakan ulang printer.");
}
async function sambungLagi(){if(tulis)return;if(alat&&alat.gatt){await alat.gatt.connect();
  for(const l of await alat.gatt.getPrimaryServices())for(const c of await l.getCharacteristics())
    if(c.properties.writeWithoutResponse||c.properties.write){tulis=c;return}}
  if(!tulis)await sambung()}

async function kirim(data){
  await sambungLagi();
  const cepat=!!tulis.properties.writeWithoutResponse,ukuran=cepat?180:100;
  for(let i=0;i<data.length;i+=ukuran){const p=data.slice(i,i+ukuran);
    if(cepat){await tulis.writeValueWithoutResponse(p);await new Promise(ok=>setTimeout(ok,12))} // jeda: buffer printer kecil
    else await tulis.writeValue(p)}
}

async function cetak(cv,qrGambar,teksQr){
  const c=await siapkan(cv,qrGambar,teksQr),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
  await kirim(escpos(d,c.width,c.height));
}
const tersambung=()=>!!tulis;
const nama=()=>alat&&alat.name||"";

g.BoothCetak={didukung,sambung,cetak,siapkan,escpos,tersambung,nama,lebar,kertas,aturKertas,KERTAS};
})(typeof window!=="undefined"?window:globalThis);
