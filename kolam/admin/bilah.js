/* Kepala modul pemilik (Booth, Cek Barang, Kasir dari Admin, Musik), sebentuk dengan kepala Admin: kembali, nama halaman, semua menu.
   Pasang: <script src="/kolam/admin/bilah.js" data-aktif="booth"></script> (otomatis), atau KoiBilah.pasang("kasir").
   Hanya tautan; hak akses tetap diperiksa server di tiap modul. */
(function(){
"use strict";
const NAMA={booth:["Booth","/booth/pemilik/"],kasir:["Kasir","/kasir/?dari=admin"],cek:["Cek Barang","/kasir/cek-barang/pemilik.html"],musik:["Musik","/siaran/"]};
const CSS=`.koi-bilah{position:sticky;top:0;z-index:60;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;box-sizing:border-box;min-height:56px;
  padding:max(6px,env(safe-area-inset-top,0px)) max(10px,env(safe-area-inset-right,0px)) 6px max(10px,env(safe-area-inset-left,0px));
  background:#7A1F2B;color:#F6EFDF;font:600 16px/1.2 "Atkinson Hyperlegible Next",Inter,system-ui,sans-serif;border-bottom:2px solid #C9A24B}
.koi-bilah a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 8px;border-radius:12px;color:inherit;text-decoration:none;white-space:nowrap;touch-action:manipulation}
.koi-bilah a:focus-visible{outline:3px solid #C9A24B;outline-offset:-3px}
.koi-bilah svg{flex:none;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.koi-bilah .kb-ke{justify-self:start}.koi-bilah .kb-menu{justify-self:end}
.koi-bilah a[aria-current]{font-size:19px;font-weight:700}
@media (max-width:360px){.koi-bilah{gap:2px;padding-left:4px;padding-right:4px;font-size:15px}.koi-bilah a{gap:5px;padding:0 5px}.koi-bilah a[aria-current]{font-size:17px}.koi-bilah svg{width:19px;height:19px}}
@media (prefers-reduced-motion:no-preference){.koi-bilah a:active{transform:scale(.96)}}
@media print{.koi-bilah{display:none}}`;
function pasang(aktif){const ada=document.querySelector(".koi-bilah");if(ada)return ada;
  const gaya=document.createElement("style");gaya.textContent=CSS;document.head.appendChild(gaya);
  const [nama,alamat]=NAMA[aktif],n=document.createElement("nav");n.className="koi-bilah";n.setAttribute("aria-label","Modul pemilik");
  n.innerHTML=`<a class="kb-ke" href="/kolam/admin/#beranda"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Admin</a><a href="${alamat}" aria-current="page">${nama}</a><a class="kb-menu" href="/kolam/admin/#menu">Menu<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg></a>`;
  document.body.insertBefore(n,document.body.firstChild);return n}
window.KoiBilah={pasang};
const s=document.currentScript;
if(s&&s.dataset.aktif){const jalan=()=>pasang(s.dataset.aktif);document.body?jalan():document.addEventListener("DOMContentLoaded",jalan)}
})();
