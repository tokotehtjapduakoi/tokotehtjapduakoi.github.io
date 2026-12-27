/* Uji garis putih di cetakan struk (pemilik 26 Des 2026: "Ada garis garis itu bisakah dibagusin ?").
   Satu gambar yang sama dicetak 6 kali dengan cara kirim berbeda; pemilik menyebut nomor yang paling bersih.
   Tidak menyentuh server dan tidak mengubah setelan booth. */
"use strict";(function(g){
const C=g.BoothCetak,ESC7=(titik,panas,jeda)=>[0x1b,0x37,titik,panas,jeda]; // ESC 7: jumlah titik menyala, lama panas, jeda (perintah umum printer thermal kecil)
/* blok = tinggi tiap GS v 0; atur = laju kirim (lihat KIRIM di cetak.js) */
/* Putaran 1 (27 Des 2026, iPhone + Bluefy, 58 mm), garis putih di bidang hitam: 1,7 KB/dtk = 5, 2,3 = 4, 3,5 = 2, 5 = 2.
   Makin cepat makin bersih: kertas berhenti saat data habis. Putaran 2 mencari kecepatan yang bersih tetapi belum membuat
   memori printer meluap (5 Des: 180 byte tiap 10 ms = huruf acak). */
const RATA={jedaTiap:0,tanpaBalas:true};
const CARA=[
  {n:1,nama:"nomor 4 kemarin",blok:256,atur:{...RATA,jeda:14}},
  {n:2,nama:"agak cepat",blok:256,atur:{...RATA,potong:140,jeda:14}},
  {n:3,nama:"cepat",blok:256,atur:{...RATA,potong:180,jeda:14}},
  {n:4,nama:"cepat, kepala pelan",blok:256,atur:{...RATA,potong:180,jeda:14},awal:ESC7(3,120,4),akhir:ESC7(7,80,2)},
  {n:5,nama:"lebih cepat",blok:256,atur:{...RATA,potong:180,jeda:11}},
  {n:6,nama:"paling cepat",blok:256,atur:{...RATA,potong:180,jeda:8}}]; // paling berisiko huruf acak, jadi terakhir
const TINGGI=300;
/* Nomor besar, bidang hitam, garis tipis di kedua tepi, lalu gradasi seperti kulit di foto. */
function gambar(w,n,nama){const c=document.createElement("canvas");c.width=w;c.height=TINGGI;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,w,TINGGI);
  x.fillStyle="#000";x.font="700 40px sans-serif";x.textBaseline="top";x.fillText("NO. "+n,4,4);x.font="600 20px sans-serif";x.fillText(nama,150,16);
  x.fillRect(0,52,w,132);x.fillStyle="#fff";x.font="700 104px sans-serif";x.textAlign="center";x.fillText(n,w/2,68);
  const f=x.createRadialGradient(w/2,240,6,w/2,240,w*.55);f.addColorStop(0,"#e2e2e2");f.addColorStop(.5,"#8c8c8c");f.addColorStop(1,"#1c1c1c");x.fillStyle=f;x.fillRect(0,192,w,96);return c}
// `ulang` = gambar yang sama disambung ke bawah: memori printer baru terbukti cukup pada struk sepanjang aslinya (30 cm).
function data(cara,w,ulang=1){const x=gambar(w,cara.n,cara.nama).getContext("2d"),bit=C.raster(x.getImageData(0,0,w,TINGGI).data,w,TINGGI),bw=w/8,k=[0x1b,0x40,...(cara.awal||[])];
  for(let u=0;u<ulang;u++)
  for(let y=0;y<TINGGI;y+=cara.blok){const t=Math.min(cara.blok,TINGGI-y);const isi=bit.subarray(y*bw,(y+t)*bw);
    k.push(0x1d,0x76,0x30,0,bw&255,bw>>8,t&255,t>>8,...isi)}
  k.push(...(cara.akhir||[]),0x1b,0x64,ulang>1||cara.n===CARA.length?4:1);return new Uint8Array(k)}
async function jalan(w,maju,daftar=CARA,ulang=1){const hasil=[];for(const c of daftar){maju(c);const d=data(c,w,ulang),t=performance.now();await C.kirim(d,c.atur);const s=(performance.now()-t)/1000;hasil.push({n:c.n,byte:d.length,detik:+s.toFixed(1),kbps:+(d.length/1024/s).toFixed(1)});await new Promise(r=>setTimeout(r,2500))}return hasil}
g.UjiCetak={CARA,TINGGI,data,jalan,gambar};
const app=document.getElementById("app");if(!app)return;
let w=C.KERTAS[C.kertas()];
function layar(isi){app.innerHTML=`<div class="potret"><h1>Uji garis cetak</h1>${isi}</div>`}
function awal(salah=""){
  if(!C.didukung())return layar(`<p>Browser ini tidak bisa menyambung ke printer. Buka halaman ini di aplikasi Bluefy (iPad/iPhone) atau Chrome (Android/laptop).</p>`);
  layar(`<p>Printer mencetak 6 kotak bernomor, panjangnya sekitar 25 cm. Cari nomor yang hitamnya paling rata, tanpa garis putih dan tanpa huruf aneh.</p>
    <div class="pilih" role="radiogroup" aria-label="Lebar kertas">${[[384,"58 mm"],[576,"80 mm"]].map(([l,t])=>`<button type="button" role="radio" aria-checked="${l===w}" data-l="${l}">${t}</button>`).join("")}</div>
    <p class="salah" role="alert">${salah}</p><div class="baris"><button type="button" class="utama" id="mulai">Sambungkan dan cetak</button></div>`);
  app.querySelectorAll("[data-l]").forEach(b=>b.onclick=()=>{w=Number(b.dataset.l);awal()});
  document.getElementById("mulai").onclick=()=>cetakLalu([],CARA,1)}
function cetakLalu(sudah,daftar,ulang){const siap=C.mulai(); // harus langsung di ketukan: izin Bluetooth hilang setelah menunggu
  layar(`<p id="info" role="status">Menyambungkan printer…</p>`);const info=document.getElementById("info");
  siap.then(()=>jalan(w,c=>{info.textContent=ulang>1?`Mencetak nomor ${c.n} versi panjang…`:`Mencetak nomor ${c.n} dari ${CARA.length}…`},daftar,ulang)).then(h=>selesai(sudah.concat(h.map(x=>({...x,panjang:ulang>1})))),e=>awal(String(e&&e.message||e).replace(/[<>&]/g,"")))}
function selesai(h){layar(`<h2>Nomor berapa yang paling bersih?</h2><p>Ketuk nomor itu. Printer mencetaknya sekali lagi sepanjang struk asli, sekitar 30 cm.</p><div class="pilih">${CARA.map(c=>`<button type="button" data-n="${c.n}">${c.n}</button>`).join("")}</div><p>Lalu kirim foto dua cetakannya dan tangkapan layar ini ke Claude.</p>
  <table><caption>Catatan kirim (${w===384?58:80} mm, ${C.cara()||"terputus"})</caption><tbody>${h.map(x=>`<tr><th scope="row">No. ${x.n}${x.panjang?" panjang":""}</th><td>${x.detik} detik, ${x.kbps} KB/detik</td></tr>`).join("")}</tbody></table>
  <div class="baris"><button type="button" id="lagi">Cetak lagi</button></div>`);document.getElementById("lagi").onclick=()=>awal();
  app.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>cetakLalu(h,CARA.filter(c=>c.n===Number(b.dataset.n)),8))}
awal();
})(typeof window!=="undefined"?window:globalThis);
