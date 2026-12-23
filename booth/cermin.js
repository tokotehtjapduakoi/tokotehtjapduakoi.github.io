/* iPadBooth · cermin layar sambut: kamera depan tampil langsung supaya orang lewat melihat dirinya.
   TIDAK memotret, merekam, atau mengirim. Satu-satunya pembacaan gambar: 32x24 titik di memori untuk tahu ada gerakan.
   Aliran ini terpisah dari BoothKamera (sesi foto, 1080p) dan selalu dimatikan sebelum layar lain tampil. */
(function(g){
"use strict";
const SEPI_MS=5*60e3,INTIP_MS=60e3,W=32,H=24;
let stream=null,video=null,kabar=()=>{},nomor=0,meminta=false,ditolak=false,tampil=false,gerakAkhir=0,contoh=0,lama=null,jam=0,intip=0,kanvas=null;

function lepas(){clearInterval(jam);if(stream)for(const t of stream.getTracks())t.stop();stream=null;lama=null;tampil=false;if(video)video.srcObject=null}
function mati(){nomor++;meminta=false;clearTimeout(intip);lepas()}
function pasang(){video.setAttribute("playsinline","");video.muted=true;video.srcObject=stream;Promise.resolve(video.play()).catch(()=>{})}
function tampilkan(h){if(tampil===h)return;tampil=h;kabar(h)}

function nyala(v,fn){video=v;kabar=fn||kabar;
  if(stream&&stream.active){pasang();if(tampil)kabar(true);return}
  if(!ditolak&&!meminta){clearTimeout(intip);buka(true)}}

async function buka(langsung){const n=++nomor;meminta=true;let s;
  try{const luar=window.BoothKamera&&await BoothKamera.cariLuar();if(n!==nomor)return;s=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(luar?{deviceId:{ideal:luar.deviceId}}:{facingMode:{ideal:"user"}}),width:{ideal:1280},height:{ideal:720},frameRate:{ideal:15,max:20}}})}
  catch(e){if(n===nomor){meminta=false;ditolak=true;kabar(false)}return}
  if(n!==nomor){for(const t of s.getTracks())t.stop();return} // pelanggan sudah mulai: jangan tinggalkan kamera menyala
  meminta=false;stream=s;contoh=0;pasang();
  for(const t of s.getTracks())t.addEventListener("ended",()=>{if(stream===s){tampilkan(false);lepas()}}); // direbut aplikasi lain
  gerakAkhir=langsung?Date.now():Date.now()-SEPI_MS+6000; // mengintip: beri 6 detik untuk melihat gerakan
  if(langsung)tampilkan(true);
  jam=setInterval(periksa,1000)}

function periksa(){
  if(!kanvas){const c=document.createElement("canvas");c.width=W;c.height=H;kanvas=c.getContext("2d",{willReadFrequently:true})}
  try{kanvas.drawImage(video,0,0,W,H);const d=kanvas.getImageData(0,0,W,H).data;let beda=0;
    if(lama)for(let i=0;i<d.length;i+=4)beda+=Math.abs(d[i+1]-lama[i+1]);
    lama=d;contoh++;
    if(contoh>2&&beda/(W*H)>4){gerakAkhir=Date.now();tampilkan(true)}}catch(e){} // 2 contoh pertama: kamera masih menyesuaikan cahaya
  if(Date.now()-gerakAkhir>SEPI_MS){tampilkan(false);lepas();jadwalIntip()}}

// Mengintip hanya bila izin kamera sudah tersimpan, supaya dialog izin tidak muncul sendiri di layar kosong.
function jadwalIntip(){const n=nomor;intip=setTimeout(async()=>{
  let ok=false;try{ok=(await navigator.permissions.query({name:"camera"})).state==="granted"}catch(e){}
  if(ok&&n===nomor)buka(false)},INTIP_MS)}

g.BoothCermin={nyala,mati,gagal:()=>ditolak,cobaLagi:()=>{ditolak=false}};
})(window);
