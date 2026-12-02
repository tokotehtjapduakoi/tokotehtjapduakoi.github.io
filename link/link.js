/* Halaman tautan (pengganti link-in-bio). Tautan diambil dari config.js (satu sumber), HTML sudah berisi cadangan.
   GoFood/GrabFood hanya muncul bila linknya sudah diisi di config.js. */
(function(){
"use strict";
const C=window.KOI_CONFIG||{},$=id=>document.getElementById(id);
const aman=u=>typeof u==="string"&&/^https:\/\//.test(u);
const set=(id,u)=>{const a=$(id);if(a&&aman(u))a.href=u};
if(C.whatsapp&&/^\d{8,15}$/.test(C.whatsapp.nomor||""))set("l-wa","https://wa.me/"+C.whatsapp.nomor+(C.whatsapp.pesanUmum?"?text="+encodeURIComponent(C.whatsapp.pesanUmum):""));
if(C.instagram){set("l-ig",C.instagram.link);set("kaki-ig",C.instagram.link)}
if(C.tiktok)set("l-tt",C.tiktok.link);
const cab=(C.cabang||[]).find(c=>c.status==="buka"&&aman(c.maps));if(cab)set("l-maps",cab.maps);
const nav=document.querySelector(".tautan"),antar=(C.pesanAntar||{});
[["gofood","GoFood"],["grabfood","GrabFood"]].forEach(([k,nama])=>{if(!aman(antar[k]))return;
  const a=document.createElement("a");a.className="tombol";a.href=antar[k];a.target="_blank";a.rel="noopener";
  const l=document.createElement("span");l.className="lambang";l.setAttribute("aria-hidden","true");l.textContent=nama.slice(0,2).toUpperCase();
  const t=document.createElement("span"),b=document.createElement("b"),s=document.createElement("small");b.textContent="Pesan antar "+nama;s.textContent="Diantar ke rumahmu";
  t.append(b,s);a.append(l,t);nav.insertBefore(a,nav.children[1])});
// Urutan tuang: tiap tombol mengisi dari atas, satu per satu.
nav.querySelectorAll(".tombol").forEach((a,i)=>a.style.setProperty("--i",i));
// Ketuk: tombol bergoyang halus seperti cangkir disenggol.
nav.addEventListener("pointerdown",e=>{const a=e.target.closest(".tombol");if(!a)return;a.classList.remove("goyang");void a.offsetWidth;a.classList.add("goyang")});
})();
