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

async function muat(){
  if(kode.length!==10){app.innerHTML=kepala+`<p class="tengah">Tautan nota tidak lengkap. Scan lagi QR di nota atau di layar kasir.</p>`;return}
  app.innerHTML=kepala+`<p class="muted tengah">Membuka nota…</p>`;
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),12000);
  let d;
  try{const r=await fetch(`${C.supabaseUrl}/rest/v1/rpc/pos_nota_publik`,{method:"POST",signal:ctl.signal,
      headers:{"content-type":"application/json",apikey:C.supabaseKey,authorization:"Bearer "+C.supabaseKey},body:JSON.stringify({p_kode:kode})});
    // Fungsi nota online belum ada di database (SQL belum dijalankan): langsung ke klaim kartu koi supaya pelanggan tidak buntu.
    if(r.status===404){location.replace("../kolam/?kode="+tampil(kode));return}
    if(!r.ok)throw new Error("server "+r.status);d=await r.json()}
  catch(e){app.innerHTML=kepala+`<div class="struk"><p>Nota belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.</p><button type="button" class="btn" id="ulang">Buka nota lagi</button></div>`;
    $("ulang").onclick=muat;return}
  finally{clearTimeout(t)}
  if(!d){app.innerHTML=kepala+`<p class="tengah">Nota tidak ditemukan. Periksa kodenya, atau tanyakan ke kasir.</p>`;return}
  tampilkan(d)}

function tampilkan(d){
  const baris=(d.lines||[]).map(l=>{const nama=[l.item,l.variant,l.options?`(${l.options})`:""].filter(Boolean).join(" ");
    return `<div class="rg"><span>${esc(l.qty)}× ${esc(nama)}</span><span>${l.free||!l.price?"gratis":rp(l.qty*l.price)}</span></div>`}).join("");
  const sub=d.subtotal!=null?d.subtotal:d.total,disk=d.diskon||0;
  const link=location.origin+location.pathname+"?kode="+tampil(kode);
  const teksWa=`Nota ${d.no} · Teh Tarik Tjap Dua Koi · Total ${rp(d.total)}\n${link}`;
  app.innerHTML=kepala+`${d.status!=="lunas"?`<p class="batal" role="status">Nota ini sudah dibatalkan kasir.</p>`:""}
  <section class="struk" aria-label="Rincian nota"><h2>Nota ${esc(d.no)}</h2><span class="small muted">${esc(waktu(d.at))}</span><hr class="garis">
    ${baris}<hr class="garis">
    ${disk>0?`<div class="rg"><span>Subtotal</span><span>${rp(sub)}</span></div><div class="rg"><span>Diskon</span><span>${rp(-disk)}</span></div>`:""}
    <div class="rg total"><span>Total</span><span>${rp(d.total)}</span></div>
    <div class="rg small"><span>Bayar</span><span>${esc(d.metode||"-")}</span></div>
    ${d.tunai?`<div class="rg small"><span>Diterima</span><span>${rp(d.tunai)}</span></div><div class="rg small"><span>Kembalian</span><span>${rp(d.kembali||0)}</span></div>`:""}
  </section>
  <section class="klaim"><h2>Kartu Koi</h2><p>${esc(KLAIM[d.klaim]||"")}</p>
    ${d.klaim==="siap"?`<a class="btn" href="../kolam/?kode=${esc(tampil(kode))}">Tarik kartu koi</a><p class="small muted">Kode: <span class="kode">${esc(tampil(kode))}</span></p>`:""}
  </section>
  ${!["dipakai","kedaluwarsa","batal"].includes(d.klaim)?`<p class="small muted tengah-teks">Tarik kartu koi dulu. Setelah itu, nota ini aman dibagikan.</p>` // tautan diteruskan = kartu bisa diambil orang lain
    :`<a class="btn ghost" href="https://wa.me/?text=${encodeURIComponent(teksWa)}" target="_blank" rel="noopener">Bagikan nota ke WhatsApp</a>`}
  <p class="small muted tengah-teks">Terima kasih · @tokoteh.tjapduakoi</p>`}

muat();
})();
