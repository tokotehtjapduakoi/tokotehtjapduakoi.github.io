/* Nota online Teh Tarik Tjap Dua Koi: /nota/?kode=XXXXX-XXXXX (kode klaim acak dari nota). Satu RPC baca saja
   (pos_nota_publik, anon): hanya nota pemilik kode ini, tanpa data pribadi. Dari sini pelanggan menarik kartu koi. */
(function(){
"use strict";
const C=window.KASIR_CONFIG||{},$=id=>document.getElementById(id),app=$("app");
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rp=n=>(n<0?"-":"")+"Rp"+Math.abs(Math.round(Number(n)||0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
const kode=(()=>{try{return (new URLSearchParams(location.search).get("kode")||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10)}catch(e){return ""}})();
const tampil=k=>k.slice(0,5)+"-"+k.slice(5);
const waktu=iso=>{const d=new Date(iso);if(!iso||isNaN(d))return "";
  return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}).format(d)+" WITA"};
const kepala=`<header class="kepala"><h1>Toko Teh Tjap Dua Koi</h1><span class="small muted">Caravan Toko Teh · Mahakam Lampion Garden, Samarinda</span></header>`;
const KLAIM={
  siap:"Nota ini punya kartu koi yang belum kamu tarik.",
  dipakai:"Kartu koi dari nota ini sudah ditarik.",
  ditahan:"Kartu koi dari nota ini sedang dicek toko. Coba lagi nanti.",
  kedaluwarsa:"Waktu tarik kartu koi untuk nota ini sudah lewat.",
  batal:"Nota ini dibatalkan, jadi tidak ada kartu koi."};

// Pantun & gambar minuman sama dengan email nota (supabase/functions/kirim-nota-email/inti.ts).
const PANTUN=[
  ["Ke Mahakam naik perahu,", "singgah sebentar beli teh tarik.", "Senang sekali bertemu kamu,", "besok lusa mampir balik."],
  ["Burung enggang terbang ke hulu,", "hinggap sebentar di dahan meranti.", "Habiskan dulu teh tarikmu,", "lain hari kita jumpa lagi."],
  ["Lampion merah di tepi taman,", "koi berenang berkejar-kejaran.", "Makasih sudah jadi teman,", "semoga harimu penuh senyuman."],
  ["Sore-sore keliling taman,", "lihat koi di bawah jembatan.", "Kalau tehnya terasa nyaman,", "ajak kawan datang bergantian."],
  ["Es berdenting di dalam gelas,", "diaduk pelan sampai rata.", "Semoga rezekimu makin deras,", "terima kasih sudah percaya."],
  ["Jalan-jalan di hari Minggu,", "duduk santai di bawah lampu.", "Kursi kosong masih menunggu,", "kapan mampir ke karavanku?"],
];
const pantun=no=>PANTUN[[...String(no)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7)%PANTUN.length];
const MINUM=[[/milo/i,"milo-teh-tarik",["#8A5A43","#B98A70","#5E3A2A"]],[/matcha/i,"matcha-teh-tarik",["#8DB04C","#C3D98E","#64852F"]],
  [/houjicha|hojicha/i,"houjicha-teh-tarik",["#A9835C","#D2B391","#7C5B3A"]],[/teh tarik/i,"teh-tarik",["#D9A066","#FFE9CC","#B97B42"]]];
const minum=m=>MINUM.find(x=>x[0].test(m||""));
const diam=matchMedia("(prefers-reduced-motion: reduce)");
const judul=s=>{s=String(s||"");return s===s.toUpperCase()?s.toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase()):s};

// Kolam pembuka: minuman di nota dituang ke cup-nya (warna ikut menu); pesanan campur = dua cup. Hanya hiasan.
function kolam(d){const ada=[...new Set((d.lines||[]).map(l=>minum(l.item)).filter(Boolean))].slice(0,2),M=ada.length?ada:[MINUM[3]];
  const batal=d.status!=="lunas"; // nota batal: kolam tenang, tanpa teh dituang dan tanpa ucapan terima kasih
  return `<header class="kolam${batal?" tenang":M.length>1?" dua":""}" id="kolam"><div class="riak" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="tali" aria-hidden="true">${"<i></i>".repeat(5)}</div><div class="ombak" aria-hidden="true"></div>
  <div class="panggung"><img class="logo" src="../assets/logo.png" width="132" height="132" alt="Toko Teh Tjap Dua Koi">
  <p class="makasih">${batal?"Nota ini <span>batal</span>":"Terima <span>kasih!</span>"}</p>
  ${batal?"":M.map((m,i)=>`<div class="gelas g${i+1}"><img class="cup" src="../assets/nota/${m[1]}.webp" width="400" height="587" alt="">
  <svg class="tuang" viewBox="0 0 120 140" aria-hidden="true"><polygon fill="${m[2][0]}"/><polyline fill="none" stroke="${m[2][2]}" stroke-width="2.2" opacity=".55"/><polyline fill="none" stroke="${m[2][1]}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="26 18 9 22"/><g fill="${m[2][1]}"></g></svg>
  <svg class="penuang" viewBox="0 0 120 104" width="120" height="104" aria-hidden="true"><image href="../assets/nota/penuang.svg" width="120" height="104"/><ellipse cx="54" cy="15" rx="35" ry="6.2" fill="${m[2][0]}"/></svg></div>`).join("")}
  <img class="daun d1" src="../assets/nota/daun.webp" alt=""><img class="daun d2" src="../assets/nota/daun.webp" alt=""><img class="teratai" src="../assets/nota/teratai.webp" alt="">
  <img class="koi k1" src="../assets/koi/logo-koi-terang.webp" alt=""><img class="koi k2" src="../assets/koi/logo-koi-gelap.webp" alt=""></div><div class="ombak depan" aria-hidden="true"></div></header>`}
// Teh mengalir: hanya digambar saat kolam terlihat; gerak dikurangi = satu gambar diam.
function tuang(){const k=$("kolam");if(!k)return;let raf=0;
  const alir=[...k.querySelectorAll(".tuang")].map((v,n)=>{const [b,c]=v.querySelectorAll("polyline");return satu(v.querySelector("polygon"),b,c,v.querySelector("g"),n*700)});
  function satu(a,b,c,p,geser){const bintik=Array.from({length:8},()=>p.appendChild(document.createElementNS("http://www.w3.org/2000/svg","circle")));
  return ms=>{const t=(ms+geser)/1000,L=[],R=[],X=[],Y=[];for(let i=0;i<=34;i++){const q=i/34,y=4+q*122,x=56+4*(1-Math.pow(1-q,4))+1.4*Math.sin(6.283*(1.4*q-t*.7)),
      w=8.5-4.2*Math.sin(Math.PI*Math.min(1,q*1.05))+1.7*Math.sin(6.283*(2.5*q-t*1.5))+2.5*Math.pow(q,6);L.push([x-w,y]);R.push([x+w,y]);X.push([x+w*.6,y]);Y.push([x-w*.36,y])}
    const P=z=>z.map(v=>v[0].toFixed(1)+","+v[1].toFixed(1)).join(" ");a.setAttribute("points",P(L.concat(R.reverse())));b.setAttribute("points",P(X));c.setAttribute("points",P(Y));c.setAttribute("stroke-dashoffset",(-t*95%75).toFixed(1));
    bintik.forEach((o,i)=>{const q=(t*1.4+i*.37)%1,s=((i*47)%150-75)*.0175;o.setAttribute("cx",(60+Math.sin(s)*46*q).toFixed(1));o.setAttribute("cy",(127-Math.cos(s)*58*q+62*q*q).toFixed(1));o.setAttribute("r",(3.1-(i%3)*.5)*(1-.35*q));o.setAttribute("opacity",Math.min(1,(1-q)*3).toFixed(2))})}}
  const gambar=ms=>alir.forEach(f=>f(ms));
  const jalan=ms=>{gambar(ms);raf=requestAnimationFrame(jalan)},henti=()=>{cancelAnimationFrame(raf);raf=0};
  gambar(400);if(diam.matches)return;
  new IntersectionObserver(e=>{if(e[0].isIntersecting){if(!raf)raf=requestAnimationFrame(jalan)}else henti()}).observe(k);
  // ketuk kolam = riak di titik itu
  k.addEventListener("pointerdown",e=>{const r=k.getBoundingClientRect(),i=document.createElement("b");i.className="ketuk";i.style.left=e.clientX-r.left+"px";i.style.top=e.clientY-r.top+"px";k.append(i);setTimeout(()=>i.remove(),1000)})}
// Kartu tertutup miring mengikuti jari/kursor; tidak membocorkan isi.
function miring(){const k=document.querySelector(".kartu.siap");if(!k||diam.matches)return;
  k.addEventListener("pointermove",e=>{const r=k.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;k.classList.add("pegang");k.style.setProperty("--ry",(x*26).toFixed(1)+"deg");k.style.setProperty("--rx",(-y*20).toFixed(1)+"deg");k.style.setProperty("--kx",(x*100+50).toFixed(0)+"%")});
  k.addEventListener("pointerleave",()=>{k.classList.remove("pegang");k.style.removeProperty("--rx");k.style.removeProperty("--ry")})}

/* ---------- Nota hidup (nota/hidup.js): status antrean + satu ajakan utama ---------- */
const H=window.NotaHidup,KUNCI="nota.ingat",JEDA=15e3;
const ingat=()=>{try{return JSON.parse(localStorage.getItem(KUNCI))||{}}catch(e){return {}}};
const catat=o=>{try{localStorage.setItem(KUNCI,JSON.stringify({...ingat(),...o}))}catch(e){}};
const wa=t=>`https://wa.me/${encodeURIComponent(C.waNomor||"6285609299888")}?text=${encodeURIComponent(t)}`;
const rpc=(f,signal,lain)=>fetch(`${C.supabaseUrl}/rest/v1/rpc/${f}`,{method:"POST",signal,headers:{"content-type":"application/json",apikey:C.supabaseKey,authorization:"Bearer "+C.supabaseKey},body:JSON.stringify({p_kode:kode,...lain})});
async function cekHidup(){const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
  try{const r=await rpc("pos_nota_hidup",c.signal);if(r.status===404)return null;if(!r.ok)throw new Error("server "+r.status);const j=await r.json();if(j&&j.salah===true)salah();return H.rapikan(j)}finally{clearTimeout(t)}}
// "Pesanan salah?" hanya tampil bila sakelar pemilik menyala.
let notaIni=null;
function salah(){const p=$("nh-salah");if(p&&p.hidden){p.innerHTML=`<a class="tautan" href="${esc(wa(`Halo Koi, pesanan di nota ${notaIni.no} ada yang salah: `))}" target="_blank" rel="noopener">Pesanan salah? Chat kami</a>`;p.hidden=false}}
const tandaiUlasan=buka=>rpc("pos_nota_ulasan",undefined,{p_buka:buka}).catch(()=>{});
let jadwal=0,cekOke=0,tanda="";
// Dicek ulang hanya selama halaman terbuka dan minuman belum diambil.
function pantau(d,h){clearTimeout(jadwal);document.onvisibilitychange=null;if(!h||!["menunggu","siap"].includes(H.tahap(h,d,ingat(),Date.now())))return;
  jadwal=setTimeout(()=>{if(document.hidden)return;perbarui(d,h)},JEDA);
  document.onvisibilitychange=()=>{if(!document.hidden)perbarui(d,h)}}
let sedang=false;
async function perbarui(d,h){if(sedang)return;sedang=true;clearTimeout(jadwal);
  try{const b=await cekHidup();cekOke=Date.now();const p=$("nh-putus");if(p)p.hidden=true;if(b)h=b;pasangHidup(d,h)}
  catch(e){const p=$("nh-putus");if(p){p.hidden=false;p.textContent=`Sinyal putus, terakhir dicek ${new Date(cekOke).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}.`}}
  finally{sedang=false;pantau(d,h)}}
function pasangHidup(d,h){const now=Date.now(),{t,a}=H.ajakan(h,d,ingat(),now),baru=JSON.stringify([t,a,h]);
  if(baru===tanda)return;tanda=baru;d.judul=judul;
  const antre=t==="menunggu"||t==="siap",isi=a.map((k,i)=>k==="kartu"?vKartu(d):H.V[k](h,d,i===0,wa)).join("");
  $("nh-atas").innerHTML=antre?H.vAntre(h,t):isi;$("nh-bawah").innerHTML=antre?isi:"";
  const k=$("kolam"),m=k.querySelector(".makasih");k.classList.toggle("jadi",t!=="menunggu");m.innerHTML=t==="siap"?"Sudah <span>siap!</span>":t==="besok"?"Ketemu <span>lagi!</span>":"Terima <span>kasih!</span>";
  miring();
  const am=$("nh-ambil");if(am)am.onclick=()=>{catat({ambil:d.no});clearTimeout(jadwal);pasangHidup(d,h);scrollTo({top:0,behavior:diam.matches?"auto":"smooth"})};
  const ul=$("nh-ulasan");if(ul){if(ingat().ulasan!==d.no)tandaiUlasan(false);catat({ulasan:d.no});ul.onclick=()=>{catat({ditulis:true});tandaiUlasan(true);setTimeout(()=>pasangHidup(d,h),800)}}
  const lg=$("nh-lagi");if(lg)lg.onclick=()=>{try{sessionStorage.setItem("menu.lagi",JSON.stringify(H.barisLagi(d)))}catch(e){}};
  const kv=$("nh-story");if(kv)story(d,h,kv)}
async function story(d,h,kv){const b=$("nh-simpan"),ada=[...new Set((d.lines||[]).map(l=>minum(l.item)).filter(Boolean))].slice(0,2);b.disabled=true;
  const NAMA={"milo-teh-tarik":"Milo","matcha-teh-tarik":"Matcha","houjicha-teh-tarik":"Houjicha","teh-tarik":"Teh Tarik"},nm=ada.map(m=>NAMA[m[1]]);
  try{if(!window.NotaStory)await new Promise((ok,no)=>{const s=document.createElement("script");s.src="story.js?v=1";s.onload=ok;s.onerror=no;document.head.append(s)});
    await NotaStory.gambar(kv,{kartu:h.kartu,cups:ada.map(m=>m[1]),minum:nm.length===1&&nm[0]!=="Teh Tarik"?nm[0]+" Teh Tarik":nm.join(" & ")});kv.dataset.jadi="1";b.disabled=false;b.onclick=()=>NotaStory.bagikan(kv).catch(()=>{b.textContent="Belum bisa, coba lagi"})}
  catch(e){kv.closest("section").remove()}}
// Kembali dari Kolam sesudah menarik kartu: baca ulang supaya ajakannya berganti.
addEventListener("pageshow",e=>{if(e.persisted)location.reload()});

async function muat(){
  if(kode.length!==10){app.innerHTML=kepala+`<section class="klaim galat-nota" aria-labelledby="gn-j"><img class="adegan" src="/assets/adegan/nota.svg" alt="" width="780" height="440"><h2 id="gn-j">Notanya belum terbaca</h2><p>Kode di tautan ini terpotong, jadi notamu belum bisa dibuka.</p><ol><li>Scan lagi QR di nota kertas atau di layar kasir.</li><li>Pastikan seluruh kotak QR masuk ke kamera.</li></ol><a class="btn" href="/kolam/">Buka Kolam Koi</a><a class="btn ghost" href="https://wa.me/${encodeURIComponent(C.waNomor||"6285609299888")}?text=${encodeURIComponent("Halo Koi, QR notaku tidak terbaca.")}" target="_blank" rel="noopener">Tanya lewat WhatsApp</a></section>`;return}
  app.innerHTML=kepala+`<div class="pemuat-teh" role="status"><span class="pt-gelas" aria-hidden="true"><i class="pt-tuang"></i><i class="pt-isi"></i></span><p class="muted">Menarik notamu…</p></div>`;
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),12000);
  let d;const hidup=H?rpc("pos_nota_hidup",ctl.signal).then(r=>r.ok?r.json():null).catch(()=>null):null;
  try{const r=await rpc("pos_nota_publik",ctl.signal);
    // Fungsi nota online belum ada di database (SQL belum dijalankan): langsung ke klaim kartu koi supaya pelanggan tidak buntu.
    if(r.status===404){location.replace("../kolam/?kode="+tampil(kode));return}
    if(!r.ok)throw new Error("server "+r.status);d=await r.json()}
  catch(e){app.innerHTML=kepala+`<section class="klaim galat-nota" aria-labelledby="gn-j"><img class="adegan" src="/assets/adegan/nota.svg" alt="" width="780" height="440"><h2 id="gn-j">Notamu belum sampai</h2><p>Sinyalnya sedang lemah. Notamu aman, dan terbuka sendiri begitu internet kembali.</p><button type="button" class="btn" id="ulang">Buka nota lagi</button></section>`;
    const lagi=()=>{removeEventListener("online",lagi);muat()};$("ulang").onclick=lagi;addEventListener("online",lagi);return}
  finally{clearTimeout(t)}
  if(!d){app.innerHTML=kepala+`<section class="klaim galat-nota" aria-labelledby="gn-j"><img class="adegan" src="/assets/adegan/nota.svg" alt="" width="780" height="440"><h2 id="gn-j">Notanya tidak ketemu</h2><p>Periksa lagi kodenya: <b>${esc(tampil(kode))}</b>. Kalau sudah benar, tunjukkan notamu ke kasir.</p><a class="btn" href="/kolam/">Buka Kolam Koi</a><a class="btn ghost" href="https://wa.me/${encodeURIComponent(C.waNomor||"6285609299888")}?text=${encodeURIComponent("Halo Koi, notaku tidak ketemu. Kodenya "+tampil(kode)+".")}" target="_blank" rel="noopener">Tanya lewat WhatsApp</a></section>`;return}
  tampilkan(d);if(d.status==="batal")uangKembali();
  const j=d.status==="lunas"&&await hidup,h=j&&H.rapikan(j);notaIni=d;if(j&&j.salah===true)salah();if(h){cekOke=Date.now();app.classList.add("hidup");pasangHidup(d,h);pantau(d,h)}}

// Uang kembali dari kasir (pos_nota_batal). Belum dipasang, dimatikan, atau nota lama: halaman tetap seperti biasa.
async function uangKembali(){try{const r=await rpc("pos_nota_batal"),b=r.ok?await r.json():null,e=$("nb-uang");if(!b||!e)return;
  e.innerHTML=`<div class="nb-uang"><span>Uang kembali tunai</span><b>${rp(b.jumlah)}</b><span>${b.diserahkan?`Diserahkan ${esc(waktu(b.diserahkan))}`:"Ambil di kasir, tunjukkan nota ini"}</span></div>${b.teks?`<p>${esc(b.teks)}</p>`:""}`}catch(x){}}
function vKartu(d){const siap=d.klaim==="siap",ke="../kolam/?kode="+tampil(kode);return `<section class="klaim${siap?" siap":""}">${siap?`<a class="kartu siap" href="${esc(ke)}" tabindex="-1" aria-hidden="true"><img src="../assets/nota/kartu.webp" width="360" height="480" alt=""></a><h2>Koi mana yang kamu dapat?</h2>`:`<h2>Kartu Koi</h2>`}<p>${esc(KLAIM[d.klaim]||"")}</p>
    ${siap?`<a class="btn" href="${esc(ke)}">Tarik kartu koi</a><p class="small">Kode: <span class="kode">${esc(tampil(kode))}</span></p>`:""}
  </section>`}
function tampilkan(d){
  const baris=(d.lines||[]).map(l=>{const nama=[judul(l.item),String(l.variant||"").replace(/SIZE ([ML])\b/,"SIZE\u00a0$1"),l.options?`(${l.options})`:""].filter(Boolean).join(" "),m=minum(l.item);
    return `<div class="rg item">${m?`<img src="../assets/nota/${m[1]}.webp" width="40" height="59" alt="">`:""}<span>${esc(l.qty)}× ${esc(nama)}</span><span>${l.free||!l.price?"gratis":rp(l.qty*l.price)}</span></div>`}).join("");
  const sub=d.subtotal!=null?d.subtotal:d.total,disk=d.diskon||0;
  const link=location.origin+location.pathname+"?kode="+tampil(kode);
  const teksWa=`Nota ${d.no} · Teh Tarik Tjap Dua Koi · Total ${rp(d.total)}\n${link}`;
  const lunas=d.status==="lunas";
  app.classList.add("ada");
  const tanya=`Halo Koi, aku mau tanya soal nota ${d.no} yang dibatalkan.`;
  app.innerHTML=kolam(d)+`
  <div id="nh-atas"></div>
  <div class="cetak"><section class="struk" aria-label="Rincian nota"><h1>Nota ${esc(d.no)}</h1><span class="small muted">${esc(waktu(d.at))}</span><hr class="garis">
    ${baris}<hr class="garis">
    ${disk>0?`<div class="rg"><span>Subtotal</span><span>${rp(sub)}</span></div><div class="rg"><span>Diskon</span><span>${rp(-disk)}</span></div>`:""}
    <div class="jumlah${lunas?"":" coret"}"><div><span>Total</span><b>${rp(d.total)}</b></div>${lunas?`<img class="cap" src="../assets/email/cap.png" width="132" height="72" alt="Lunas">`:`<strong class="cap cap-batal">Batal</strong>`}</div>
    <div class="rg small"><span>Bayar</span><span>${esc(d.metode||"-")}</span></div>
    ${d.tunai?`<div class="rg small"><span>Diterima</span><span>${rp(d.tunai)}</span></div><div class="rg small"><span>Kembalian</span><span>${rp(d.kembali||0)}</span></div>`:""}
  </section></div>
  ${!lunas?`<section class="klaim" role="status"><h2>Kasir sudah membatalkan nota ini</h2><div id="nb-uang"></div><p>Kartu koinya ikut batal. Kalau ada yang keliru atau uangmu belum kembali, kabari kami.</p>
    <a class="btn" href="https://wa.me/${encodeURIComponent(C.waNomor||"6285609299888")}?text=${encodeURIComponent(tanya)}" target="_blank" rel="noopener">Tanya lewat WhatsApp</a></section>`:`<div id="nh-bawah">${vKartu(d)}</div>
  ${!["dipakai","kedaluwarsa","batal"].includes(d.klaim)?`<p class="small muted tengah-teks">Tarik kartu koi dulu. Setelah itu, nota ini aman dibagikan.</p>` // tautan diteruskan = kartu bisa diambil orang lain
    :`<a class="btn ghost" href="https://wa.me/?text=${encodeURIComponent(teksWa)}" target="_blank" rel="noopener">Bagikan nota ke WhatsApp</a>`}
  <p class="tengah-teks" id="nh-salah" hidden></p>
  <p class="pantun">${pantun(d.no).map(esc).join("<br>")}</p>`}
  <p class="small muted tengah-teks">Mahakam Lampion Garden, Samarinda<br>@tokoteh.tjapduakoi</p>`;
  tuang();miring()}

muat();
})();
