/* Bilah pintu pemilik: satu baris di atas halaman modul (Pemilik Booth, Cek Barang pemilik, Kasir dari Admin) supaya terasa
   satu aplikasi dengan Admin Kolam Koi. Hanya tautan; hak akses tetap diperiksa server di tiap modul.
   Pasang: <script src="/kolam/admin/bilah.js" data-aktif="booth"></script> (otomatis), atau KoiBilah.pasang("kasir").
   Tab yang tampil = izin peran yang disimpan Admin Kolam Koi di HP ini (KoiBilah.izin); belum ada izin → hanya Admin + halaman ini.
   Ini hanya merapikan tampilan (kru/admin tidak melihat Keuangan/Kasir); penjaga sebenarnya tetap di server. */
(function(){
"use strict";
const MODUL=[["beranda","Beranda","/kolam/admin/#beranda"],["kolam","Kolam Koi","/kolam/admin/#member"],["booth","Booth","/booth/pemilik/"],
  ["kasir","Kasir","/kasir/?dari=admin"],["cek","Cek Barang","/kasir/cek-barang/pemilik.html"],["musik","Musik","/siaran/"],
  ["keuangan","Keuangan","/kolam/admin/#keuangan"],["mahjong","Mahjong","/kolam/admin/#mahjong"]];
const CSS=`.koi-bilah{position:sticky;top:0;z-index:60;display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;
  padding:6px max(10px,env(safe-area-inset-right,0px)) 6px max(10px,env(safe-area-inset-left,0px));padding-top:max(6px,env(safe-area-inset-top,0px));
  background:#7A1F2B;color:#F6EFDF;font:600 14px/1.2 Inter,system-ui,sans-serif;border-bottom:2px solid #1F2A25}
.koi-bilah::-webkit-scrollbar{display:none}
.koi-bilah a{flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:999px;color:inherit;text-decoration:none;white-space:nowrap;touch-action:manipulation}
.koi-bilah a:focus-visible{outline:3px solid #C9A24B;outline-offset:-3px}
.koi-bilah a[aria-current="page"]{background:#F6EFDF;color:#7A1F2B}
.koi-bilah .kembali{font-weight:700;padding-left:6px}
.koi-bilah .kembali::before{content:"\\2190";margin-right:6px;font-size:18px}
@media (prefers-reduced-motion:no-preference){.koi-bilah a:active{transform:scale(.96)}}`;
const KUNCI="koi.bilah.izin";
const bacaIzin=()=>{try{const a=JSON.parse(localStorage.getItem(KUNCI));return Array.isArray(a)?a:null}catch(e){return null}};
function izin(daftar){try{daftar?localStorage.setItem(KUNCI,JSON.stringify(daftar)):localStorage.removeItem(KUNCI)}catch(e){}}
function isi(n,aktif){const boleh=bacaIzin();
  n.innerHTML=MODUL.filter(([k],i)=>i===0||k===aktif||(boleh&&boleh.includes(k)))
    .map(([k,l,h],i)=>`<a href="${h}" data-k="${k}"${i===0?' class="kembali"':""}${k===aktif?' aria-current="page"':""}>${i===0?"Admin":l}</a>`).join("")
  // tab aktif di ujung kanan (Keuangan, Mahjong) digeser seperlunya supaya terlihat; "Admin" tetap di kiri bila semuanya muat
  const c=n.querySelector("[aria-current]");if(c&&n.isConnected)n.scrollLeft=Math.max(0,c.offsetLeft+c.offsetWidth-n.clientWidth+12)}
function pasang(aktif){const ada=document.querySelector(".koi-bilah");if(ada){isi(ada,aktif);return ada}
  const gaya=document.createElement("style");gaya.textContent=CSS;document.head.appendChild(gaya);
  const n=document.createElement("nav");n.className="koi-bilah";n.setAttribute("aria-label","Modul pemilik");isi(n,aktif);
  document.body.insertBefore(n,document.body.firstChild);isi(n,aktif);return n} // tanpa gulir otomatis: tombol "Admin" (kembali) selalu terlihat di kiri
function lepas(){const n=document.querySelector(".koi-bilah");if(n)n.remove()}
window.KoiBilah={pasang,izin,lepas};
const s=document.currentScript;
if(s&&s.dataset.aktif){const jalan=()=>pasang(s.dataset.aktif);document.body?jalan():document.addEventListener("DOMContentLoaded",jalan)}
})();
