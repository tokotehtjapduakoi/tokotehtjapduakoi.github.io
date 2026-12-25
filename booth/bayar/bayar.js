/* Tiket iPadBooth untuk member Kolam Koi: tukar poin (langsung siap) atau QRIS + foto bukti (dicek kasir).
   Memakai sesi login Kolam Koi (storageKey sama). Semua aturan diperiksa ulang di server (booth_*). */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{};
const $=id=>document.getElementById(id);
const G=window.Gerak||{sibuk:(b,f)=>typeof f==="function"?f():f,goyang(){},stempel(){},centang(){},pop(){},layar(){},getar(){}};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rp=n=>"Rp "+Number(n||0).toLocaleString("id-ID");
// Harga dalam badge bulat, format singkat: 15000 -> "15rb".
const rb=n=>{n=Math.round(Number(n)||0);return n>=1000?String(Math.round(n/100)/10).replace(".",",")+"rb":String(n)};
const badge=(n,kecil)=>`<span class="badge-harga" aria-label="${esc(rp(n))}">${kecil?`<small aria-hidden="true">${esc(kecil)}</small>`:""}<span aria-hidden="true">${esc(rb(n))}</span></span>`;
const waktu=s=>s?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(s)):"";
const errMsg=e=>/Failed to fetch|NetworkError|Load failed/i.test((e&&e.message)||"")?"Koneksi internet bermasalah.":((e&&e.message)||String(e));
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3500)}
const PT={R:1,SR:5,UR:25}; // sama dengan Kolam Koi
const NMID="ID1026609311711";

// Pilihan produk diingat di tab ini: iOS sering memuat ulang halaman setelah pelanggan pindah ke aplikasi e-wallet.
const S={sb:null,uid:null,info:null,galat:"",sibuk:false,bukti:null,pratinjau:null,produk:Number(sessionStorage.getItem("booth-produk"))||null};
/* Produk booth yang dipilih (harga rupiah & poin beda per produk). Tanpa daftar produk (server lama) = harga umum. */
function produk(){const d=(S.info&&S.info.produk)||[];return d.find(p=>p.id===S.produk)||d[0]||null}
const hargaPoin=()=>{const p=produk();return p&&p.points?p.points:S.info.pay.price_points};
const hargaRp=()=>{const p=produk();return p?p.price:S.info.pay.price_rupiah};
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}

const BACK=`<a class="back" href="../../kolam/" aria-label="Kembali ke Kolam Koi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></a>`;
const kepala=()=>`<header class="top"><div class="brand">${BACK}<div><span class="tjap">TJAP DUA KOI</span><h1>Tiket iPadBooth</h1></div></div>
  ${S.info?`<p class="small" style="opacity:.85">Halo ${esc(S.info.nickname)}. Satu tiket = satu sesi foto di booth.</p>`:""}</header>`;

/* Rencana tukar: saldo dulu, lalu kartu bernilai terkecil (R → SR → UR). Sisa poin kembali ke saldo. */
function rencana(){const i=S.info,harga=hargaPoin();let kurang=harga-(i.bank||0);const sel={};
  for(const c of [...i.cards].sort((a,b)=>PT[a.tier]-PT[b.tier])){if(kurang<=0)break;
    const n=Math.min(c.qty,Math.ceil(kurang/PT[c.tier]));if(n>0){sel[c.id]=n;kurang-=n*PT[c.tier]}}
  const total=(i.bank||0)+i.cards.reduce((s,c)=>s+c.qty*PT[c.tier],0);
  return {sel,cukup:kurang<=0,total,sisa:-Math.min(0,kurang)}}

function kartuTiket(t){
  if(t.status==="siap")return `<li class="tiket siap"><span class="stempel-siap" aria-hidden="true">茶</span><span class="pill">Siap dipakai</span><b class="kode-besar" aria-label="Kode tiket ${esc(t.code.split("").join(" "))}">${esc(t.code)}</b>
    <span class="tiket-sobek" aria-hidden="true"></span><span class="small">${t.note?`${esc(t.note)} · `:""}Ketik kode ini di iPad booth. ${t.method==="poin"?`${t.points} poin`:t.method==="qris"?rp(t.amount):"Voucher"} · ${waktu(t.created_at)}</span></li>`;
  if(t.status==="menunggu")return `<li class="tiket"><span class="pill tunggu">Menunggu dicek kasir</span><span class="small">QRIS ${rp(t.amount)} · dikirim ${waktu(t.created_at)}. Kode muncul di sini setelah diterima.</span></li>`;
  if(t.status==="ditolak")return `<li class="tiket"><span class="pill tolak">Ditolak</span><span class="small">${esc(t.note||"Hubungi kasir.")} · ${waktu(t.decided_at)}</span></li>`;
  return `<li class="tiket bekas"><span class="small">Sudah dipakai ${waktu(t.used_at)} · ${esc(t.code||"")}</span></li>`}

// Belum masuk: adegan booth, cara pakai tiket, lalu daftar/masuk. Kolam mengantar balik ke sini (kolam/masuk-google.js memeriksa alamatnya).
function pintu(){const asal="kembali="+encodeURIComponent(location.pathname+(/^\?[\w=&.-]*$/.test(location.search)?location.search:""));
  return `<section class="card pintu"><img class="adegan" src="../../assets/adegan/booth.svg" width="780" height="440" alt="">
    <h2>Foto bareng, bawa pulang struknya</h2><p>Satu tiket untuk satu kali sesi foto. Bayar pakai poin Kolam Koi atau QRIS.</p>
    <ol class="cara"><li>Beli tiketnya di halaman ini.</li><li>Kode tiketmu muncul di sini.</li><li>Ketik kodenya di iPad booth, lalu bergaya.</li></ol>
    <a class="btn gold" href="../../kolam/?daftar=1&amp;${asal}">Daftar gratis</a><a class="btn ghost" href="../../kolam/?${asal}">Sudah punya akun? Masuk</a>
    <p class="small muted">Tiketnya disimpan di akun Kolam Koi. Setelah masuk, kamu langsung kembali ke halaman ini.</p></section>`}

function render(){const a=$("app");
  if(!S.uid){a.innerHTML=kepala()+pintu();return}
  const i=S.info;if(!i){a.innerHTML=kepala()+(S.galat?`<section class="card"><p class="err" role="alert">${esc(S.galat)}</p><button class="btn ghost" id="ulang">Coba lagi</button></section>`:`<p class="muted" style="text-align:center">Memuat...</p>`);
    const u=$("ulang");if(u)u.onclick=muat;return}
  const tk=i.tickets||[],aktif=tk.filter(t=>t.status!=="dipakai"),bekas=tk.filter(t=>t.status==="dipakai").slice(0,5);
  let h=kepala();
  if(i.pay.enabled)h+=`<ol class="alur-tiket" aria-label="Cara pakai tiket booth">
    <li><span class="no">1</span><b>Pilih foto</b><small>strip, struk, dll.</small></li>
    <li><span class="no">2</span><b>Tukar / bayar</b><small>poin atau QRIS</small></li>
    <li><span class="no">3</span><b>Ketik kode</b><small>di iPad booth</small></li></ol>`;
  if(!i.pay.enabled)h+=`<section class="card"><h2>Booth sedang gratis</h2><p>Belum perlu tiket. Langsung datang ke iPadBooth di toko.</p></section>`;
  if(aktif.length||bekas.length)h+=`<section class="card"><h2>Tiketmu</h2><ul class="tiket-list">${aktif.map(kartuTiket).join("")}${bekas.map(kartuTiket).join("")}</ul></section>`;
  const daftar=i.produk||[],pilih=produk();
  if(i.pay.enabled&&daftar.length)h+=`<section class="card"><h2>Pilih foto</h2><div class="produk-pilih" role="radiogroup" aria-label="Produk booth">
    ${daftar.map(p=>`<button type="button" class="produk${pilih&&pilih.id===p.id?" on":""}" role="radio" aria-checked="${!!(pilih&&pilih.id===p.id)}" data-produk="${p.id}">
      ${window.BoothInti?BoothInti.ikonLayout(BoothInti.gayaWakil(p.layouts)):""}<span class="isi"><b>${esc(p.name)}</b><span>${p.points?`${p.points} poin · `:""}${rp(p.price)}</span>${pilih&&pilih.id===p.id?`<span class="centang-pilih" aria-hidden="true">✓</span>`:""}
      <small>${esc((p.layouts||[]).map(l=>BoothInti?BoothInti.t("id",l):l).join(" · "))}</small></span></button>`).join("")}</div></section>`;
  if(i.pay.enabled&&i.pay.points){const r=rencana(),nama=Object.fromEntries(i.cards.map(c=>[c.id,c.name]));
    const dipakai=[(i.bank?`saldo ${Math.min(i.bank,hargaPoin())}`:""),...Object.entries(r.sel).map(([id,n])=>`${esc(nama[id]||id)} ×${n}`)].filter(Boolean);
    const persen=Math.max(0,Math.min(100,Math.round(r.total/hargaPoin()*100)));
    h+=`<section class="card"><div class="row"><h2>Tukar poin${pilih?` · ${esc(pilih.name)}`:""}</h2><span class="badge-harga emas" aria-label="${hargaPoin()} poin"><span aria-hidden="true">${hargaPoin()}</span><small aria-hidden="true">poin</small></span></div>
      <div class="poin-bar" role="img" aria-label="Poinmu ${r.total} dari ${hargaPoin()}"><i style="width:${persen}%"></i></div>
      <p class="small poin-ket"><b>${r.total}</b> / ${hargaPoin()} poin${r.cukup?" · cukup!":""}</p>
      ${r.cukup?`<p class="small">Dipakai: ${dipakai.join(", ")||"-"}${r.sisa?` · sisa ${r.sisa} poin masuk saldo`:""}</p>
        <button class="btn${S.sibuk?" g-sibuk":""}" id="tukar"${S.sibuk?" disabled":""}>Tukar jadi tiket</button>`
      :`<p class="small muted">Poinmu ${r.total}. Kurang ${hargaPoin()-r.total} poin lagi. Kumpulkan dari nota belanja di Kolam Koi.</p>`}</section>`}
  if(i.pay.enabled&&i.pay.qris)h+=`<section class="card"><div class="row"><h2>Bayar QRIS${pilih?` · ${esc(pilih.name)}`:""}</h2>${badge(hargaRp())}</div>
    <figure class="qris-kartu">
      <div class="qris-kepala"><img src="../../assets/logo.png" alt="" width="44" height="44"><div><span class="tjap">TJAP DUA KOI</span><b>iPadBooth</b></div></div>
      <img class="qris-kode" src="../aset/qris.png" alt="Kode QRIS Toko Teh Tjap Dua Koi" width="784" height="785">
      <figcaption><b class="qris-nominal">${rp(hargaRp())}</b><span class="qris-kaki"><span class="qris-logo">QRIS</span>NMID ${NMID}</span></figcaption>
    </figure>
    <ol class="langkah-bayar langkah-nomor small">
      <li>Bayar <b>tepat ${rp(hargaRp())}</b>: pindai QR di kasir/booth, atau <a href="../aset/qris.png" download="QRIS-Tjap-Dua-Koi.png">simpan gambar QR</a> lalu pilih dari galeri di aplikasi e-wallet/bank.</li>
      <li>Nama penerima di aplikasi: <b>TOKO TEH TJAP DUA KOI - FOOD</b> (rekening toko kami).</li>
      <li>Kirim screenshot bukti bayar di bawah. Kasir mengecek, lalu kode tiket muncul di halaman ini.</li></ol>
    <label class="pilih-bukti"><span class="pilih-bukti-ikon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/></svg></span><span>Foto bukti bayar<small>Ketuk untuk pilih screenshot</small></span><input type="file" id="bukti" accept="image/*"></label>
    ${S.pratinjau?`<img class="bukti-pv" src="${esc(S.pratinjau)}" alt="Pratinjau bukti bayar">`:""}
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <button class="btn gold" id="kirim"${S.bukti&&!S.sibuk?"":" disabled"}>Kirim bukti</button></section>`;
  h+=`<p class="small muted" style="text-align:center">Kartu Koi dari booth adalah kenang-kenangan: tidak bisa ditukar, dijual, atau dipakai di Kolam Koi.</p>`;
  a.innerHTML=h;ikat()}

function ikat(){
  document.querySelectorAll("[data-produk]").forEach(b=>b.onclick=()=>{S.produk=Number(b.dataset.produk);sessionStorage.setItem("booth-produk",S.produk);render();G.pop(document.querySelector(`[data-produk="${S.produk}"]`))});
  const t=$("tukar");if(t)t.onclick=async()=>{const r=rencana(),p=produk();
    if(!confirm(`Tukar ${hargaPoin()} poin jadi 1 tiket ${p?p.name:"booth"}? Kartu yang dipakai hilang dari koleksi duplikatmu.`))return;
    S.sibuk=true;render();
    try{const x=await rpc("booth_buy_points",p?{p_cards:r.sel,p_variant:p.id}:{p_cards:r.sel});G.stempel();toast("Tiket siap: "+x.code);await muat()}
    catch(e){toast(errMsg(e))}finally{S.sibuk=false;render()}};
  const f=$("bukti");if(f)f.onchange=async()=>{S.galat="";const file=f.files[0];if(!file)return;
    try{S.bukti=await jadiJpeg(file);if(S.pratinjau)URL.revokeObjectURL(S.pratinjau);S.pratinjau=URL.createObjectURL(S.bukti)}
    catch(e){S.bukti=null;S.galat=e.message}render();if(S.galat)G.goyang(document.querySelector(".pilih-bukti"))};
  const k=$("kirim");if(k)k.onclick=()=>G.sibuk(k,kirim)}

/* Bukti diubah jadi JPEG ≤1600 px: kecil, tanpa metadata lokasi kamera, format pasti diterima bucket. */
async function jadiJpeg(file){
  if(!/^image\//.test(file.type||"image/"))throw new Error("Pilih foto/screenshot bukti bayar.");
  let img;try{img=await createImageBitmap(file)}catch(e){img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);
    i.onerror=()=>no(new Error("Foto tidak terbaca. Kirim screenshot (PNG/JPG)."));i.src=URL.createObjectURL(file)})}
  const sk=Math.min(1,1600/Math.max(img.width,img.height)),cv=document.createElement("canvas");
  cv.width=Math.round(img.width*sk);cv.height=Math.round(img.height*sk);
  const x=cv.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,cv.width,cv.height);x.drawImage(img,0,0,cv.width,cv.height);
  const b=await new Promise(ok=>cv.toBlob(ok,"image/jpeg",0.85));
  if(!b)throw new Error("Foto tidak terbaca. Kirim screenshot (PNG/JPG).");
  if(b.size>5242880)throw new Error("Foto terlalu besar.");
  return b}

async function kirim(){if(!S.bukti||S.sibuk)return;S.sibuk=true;S.galat="";render();
  try{const h=[...new Uint8Array(await crypto.subtle.digest("SHA-256",await S.bukti.arrayBuffer()))].map(b=>b.toString(16).padStart(2,"0")).join("");
    const path=S.uid+"/"+h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20,32)+".jpg"; // foto sama = nama sama
    const {error}=await S.sb.storage.from("booth-bukti").upload(path,S.bukti,{contentType:"image/jpeg",upsert:false});
    if(error&&!/exist|duplicate/i.test(error.message||""))throw error; // kirim ulang setelah sinyal putus: berkas sudah ada
    const p=produk();
    try{await rpc("booth_buy_qris",p?{p_proof:path,p_variant:p.id}:{p_proof:path})}
    catch(e){if(!(error&&/sudah dipakai/.test(e.message||"")))throw e} // kiriman pertama ternyata sudah masuk
    S.bukti=null;if(S.pratinjau)URL.revokeObjectURL(S.pratinjau);S.pratinjau=null;
    G.centang();toast("Bukti terkirim. Tunggu kasir mengecek ya.");await muat()}
  catch(e){S.galat=errMsg(e)}finally{S.sibuk=false;render()}}

async function muat(){try{S.info=await rpc("booth_member");S.galat=""}
  catch(e){S.galat=/member Kolam Koi/.test(e.message||"")?"Akun ini belum terdaftar sebagai member Kolam Koi.":errMsg(e)}
  render()}

async function mulai(){
  if(!CFG.supabaseUrl||!CFG.supabaseKey){$("app").innerHTML=`<section class="card"><h2>Belum dipasang</h2></section>`;return}
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-auth"},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:Gerak.fetchBatas(20000)}}:{})});
  const {data}=await S.sb.auth.getSession();
  S.uid=data&&data.session?data.session.user.id:null;
  if(!S.uid)return render();
  await muat();
  // Ada bukti menunggu: cek ulang tiap 15 detik (tidak mengganggu saat member sedang memilih foto).
  setInterval(()=>{if(document.visibilityState==="visible"&&!S.sibuk&&!S.bukti&&S.info&&(S.info.tickets||[]).some(t=>t.status==="menunggu"))muat()},15000);
}
mulai();
})();
