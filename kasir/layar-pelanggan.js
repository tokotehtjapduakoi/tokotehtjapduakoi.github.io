/* Layar pelanggan (kasir/layar-pelanggan.html): menampilkan keranjang dari kasir di perangkat yang sama (BroadcastChannel). */
(function(){
"use strict";
const $=id=>document.getElementById(id),rp=n=>"Rp"+Math.round(Number(n)||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function tampil(d){
  if(!d||!d.baris||!d.baris.length&&d.tahap!=="selesai"){$("isi").innerHTML=`<p class="sambut">Selamat datang di<br><b>Teh Tarik Tjap Dua Koi</b></p>`;return}
  if(d.tahap==="selesai"){$("isi").innerHTML=`<p class="sambut">Terima kasih!</p>${d.antre!=null?`<p class="antre">Nomor antrean<br><b>${esc(d.antre)}</b></p>`:""}<p class="kecil">Scan QR di layar kasir untuk nota dan kartu koi gratis.</p>`;return}
  $("isi").innerHTML=`<ul class="baris">${d.baris.map(l=>`<li><span>${esc(l.qty)}× ${esc(l.item)} <small>${esc(l.variant)}</small></span><b>${l.price?rp(l.qty*l.price):"gratis"}</b></li>`).join("")}</ul>
    <p class="total"><span>Total</span><b>${rp(d.total)}</b></p>
    ${d.qris?`<figure class="qris"><img src="../menu/qris.png" alt="QRIS Toko Teh Tjap Dua Koi"><figcaption>Scan untuk bayar</figcaption></figure>`:""}`}
tampil(null);
try{const k=new BroadcastChannel(window.KasirLayar?KasirLayar.SALURAN:"kasir-layar-pelanggan");k.onmessage=e=>tampil(e.data)}
catch(e){$("isi").innerHTML=`<p class="kecil">Browser ini tidak mendukung layar pelanggan. Pakai Chrome atau Edge terbaru.</p>`}
document.addEventListener("click",()=>document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{}));
})();
