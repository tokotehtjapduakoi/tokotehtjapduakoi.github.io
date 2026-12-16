/* Kasir · tampilan HP ini (tanpa server): tema terang/gelap manual, kunci layar ber-PIN saat ditinggal, dan
   pembersihan data lokal bila HP diblokir pemilik. Semua setelan per HP (localStorage "kasir.tema" / "kasir.kunci").
   Kunci layar BAWAAN MATI: baru aktif setelah kru membuat PIN di Nota > Kunci layar. Login Supabase tidak disentuh. */
(function(g){
"use strict";
const d=g.document,KT="kasir.tema",KK="kasir.kunci";
const baca=(k,b)=>{try{return JSON.parse(localStorage.getItem(k)||"null")||b}catch(e){return b}};
const tulis=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};

/* ---------- Tema: otomatis (ikut HP) -> terang -> gelap. Cetak tetap hitam-putih (cetak.js tidak memakai tema). ---------- */
const TEMA=["auto","light","dark"],NAMA_TEMA={auto:"Auto",light:"Terang",dark:"Gelap"};
const tema=()=>{const t=baca(KT,"auto");return TEMA.includes(t)?t:"auto"};
function pasangTema(t){if(t==="auto")delete d.documentElement.dataset.theme;else d.documentElement.dataset.theme=t}
function siklusTema(){const t=TEMA[(TEMA.indexOf(tema())+1)%TEMA.length];tulis(KT,t);pasangTema(t);return t}
pasangTema(tema());

/* ---------- Kunci layar ---------- */
const kunci=()=>{const k=baca(KK,{});return {aktif:!!(k.hash&&k.garam),menit:[3,5,10].includes(k.menit)?k.menit:5}};
async function hashPin(pin,garam){const b=await g.crypto.subtle.digest("SHA-256",new TextEncoder().encode(garam+":"+pin));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
const pinSah=p=>/^\d{4,6}$/.test(String(p||""));
async function aturPin(pin,menit){if(!pinSah(pin))throw new Error("PIN harus 4 sampai 6 angka.");
  const garam=[...g.crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,"0")).join("");
  tulis(KK,{garam,hash:await hashPin(pin,garam),menit:[3,5,10].includes(menit)?menit:5})}
function hapusPin(){try{localStorage.removeItem(KK)}catch(e){}buka()}
function aturMenit(m){const k=baca(KK,{});if(k.hash){k.menit=m;tulis(KK,k)}}

let terkunci=false,gagal=0,tahanSampai=0,aktif=Date.now(),boleh=()=>false,keluar=()=>{};
// boleh(): kasir.js memberi tahu apakah ada kru yang sedang masuk (layar login tidak dikunci).
function pasang(o){boleh=o.boleh||boleh;keluar=o.keluar||keluar}
["pointerdown","keydown"].forEach(ev=>g.addEventListener(ev,()=>{if(!terkunci)aktif=Date.now()},{capture:true,passive:true}));
function tutupLayar(){const app=d.getElementById("app");if(app){app.inert=true;app.setAttribute("aria-hidden","true")}}
function bukaLayar(){const app=d.getElementById("app");if(app){app.inert=false;app.removeAttribute("aria-hidden")}}
function kunciSekarang(){if(terkunci||!kunci().aktif||!boleh())return;terkunci=true;tutupLayar();
  const el=d.createElement("div");el.id="kunci-layar";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","kunci-judul");
  el.innerHTML=`<form class="kunci-kartu" novalidate><h2 id="kunci-judul">Layar terkunci</h2><p class="small">Masukkan PIN kasir HP ini.</p>
    <input id="kunci-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" aria-label="PIN" required>
    <p class="err small" id="kunci-galat" role="alert"></p><button class="btn" type="submit">Buka</button>
    <button class="btn ghost" type="button" id="kunci-keluar">Lupa PIN: keluar akun</button></form>`;
  d.body.appendChild(el);const pin=el.querySelector("#kunci-pin"),pesan=el.querySelector("#kunci-galat");setTimeout(()=>pin.focus(),50);
  el.querySelector("form").onsubmit=async e=>{e.preventDefault();
    if(Date.now()<tahanSampai){pesan.textContent=`Terlalu banyak salah. Coba lagi ${Math.ceil((tahanSampai-Date.now())/1000)} detik lagi.`;return}
    const k=baca(KK,{});if(k.hash&&await hashPin(pin.value,k.garam)===k.hash){gagal=0;buka();return}
    gagal++;pin.value="";if(gagal>=5){tahanSampai=Date.now()+30000;gagal=0}pesan.textContent="PIN salah.";pin.focus()};
  el.querySelector("#kunci-keluar").onclick=()=>{buka();keluar()}}
function buka(){terkunci=false;aktif=Date.now();const el=d.getElementById("kunci-layar");if(el)el.remove();bukaLayar()}
g.setInterval(()=>{const k=kunci();if(k.aktif&&!terkunci&&Date.now()-aktif>=k.menit*60000)kunciSekarang()},10000);

/* ---------- HP diblokir pemilik: hapus data lokal yang sudah aman di server ---------- */
// Nota yang BELUM terkirim (antrean IndexedDB) TIDAK dihapus: pemilik yang memutuskan (kasir.js menampilkan jumlahnya).
async function hapusLokal(){const simpan=new Set(["kasir.tema"]);
  try{for(const k of Object.keys(localStorage))if((k.startsWith("kasir.")||k.startsWith("kasir-"))&&!simpan.has(k))localStorage.removeItem(k)}catch(e){}
  try{sessionStorage.clear()}catch(e){}
  try{if(g.caches)for(const n of await caches.keys())if(n.startsWith("kasir-"))await caches.delete(n)}catch(e){}}

g.KasirTampilan={tema,siklusTema,NAMA_TEMA,kunci,aturPin,hapusPin,aturMenit,pinSah,pasang,kunciSekarang,hapusLokal,
  terkunci:()=>terkunci};
})(typeof window!=="undefined"?window:globalThis);
