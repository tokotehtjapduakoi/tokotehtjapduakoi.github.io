(function(){
// Gerak (assets/gerak.js): animasi & umpan balik. Kalau gagal dimuat, semua jadi no-op.
const G=window.Gerak||{sibuk:(b,f)=>typeof f==="function"?f():f,getar(){},centang(){},goyang(){},layar(){},pop(){},bump(){},gembira(){},skel:()=>""};
const C=window.KASIR_CONFIG||{},$=id=>document.getElementById(id),el=$("menu"),bar=$("bar"),stEl=$("status");
// Mode ringan: pakai Gerak.ringan() bersama bila ada (mencakup hardwareConcurrency<4 + fps dinamis); cek LANGSUNG tiap animasi. Fallback lokal sampai kit itu mendarat.
const ringan=()=>(window.Gerak&&typeof Gerak.ringan==="function")?Gerak.ringan():(matchMedia("(prefers-reduced-motion:reduce)").matches||(navigator.deviceMemory&&navigator.deviceMemory<=3)||!!(navigator.connection&&navigator.connection.saveData));
const MAKS_BARIS=10,MAKS_ITEM=20,MAKS_SIMPAN=3,WA=/^\d{8,15}$/.test(C.waNomor||"")?C.waNomor:"6285609299888";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rp=n=>"Rp"+Math.round(Number(n)||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
// Harga dalam badge bulat, format singkat "15rb" (harga lengkap tetap dibacakan pembaca layar).
const rb=n=>{n=Math.round(Number(n)||0);return n>=1000?String(Math.round(n/100)/10).replace(".",",")+"rb":String(n)};
const badge=n=>`<span class="badge-harga"><span class="sr">${rp(n)}</span><span aria-hidden="true">${rb(n)}</span></span>`;
const baca=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
const tulis=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const acak=n=>{const a="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",b=new Uint8Array(n);crypto.getRandomValues(b);return [...b].map(x=>a[x%62]).join("")};
const uuid=()=>{if(crypto.randomUUID)return crypto.randomUUID();const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=b[6]&15|64;b[8]=b[8]&63|128;
  const h=[...b].map(x=>x.toString(16).padStart(2,"0")).join("");return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`};
// Token acak HP ini (bukan data pribadi): batas pesanan per HP & "Saya sudah bayar" hanya untuk pesanan sendiri.
let HP=baca("menu.hp");if(typeof HP!=="string"||!/^[A-Za-z0-9]{24}$/.test(HP)){HP=acak(24);tulis("menu.hp",HP)}
// Pelanggan ikut menjaga: tiap pembelian harus ada nota/QR. Tautan lapor hanya bila nomor WA toko diatur.
if(/^\d{8,15}$/.test(C.waNomor||""))$("lapor").innerHTML=` Belum dapat juga? <a href="https://wa.me/${C.waNomor}?text=${encodeURIComponent("Halo Tjap Dua Koi, saya beli tapi belum dapat QR nota/kartu koi.")}" target="_blank" rel="noopener">Kabari kami lewat WhatsApp</a>.`;
const OFFLINE="Tidak ada internet, coba lagi",PUTUS="Belum tersambung ke toko, coba lagi sebentar"; // PUTUS: HP merasa punya internet, tetapi server tidak terjangkau
// Batas waktu 15 detik: sinyal lemah tidak membuat layar menunggu tanpa akhir (kirim ulang aman: id kirim sama).
const LEMAH="Sinyal lemah, coba lagi",ambil=G.fetchBatas?G.fetchBatas(15000):fetch.bind(window);
async function rpc(f,b){if(navigator.onLine===false)throw new Error(OFFLINE);let r;
  try{r=await ambil(C.supabaseUrl+"/rest/v1/rpc/"+f,{method:"POST",headers:{apikey:C.supabaseKey,"Content-Type":"application/json"},body:JSON.stringify(b||{})})}
  catch(e){throw new Error(e&&e.name==="SinyalLemah"?LEMAH:navigator.onLine===false?OFFLINE:PUTUS)}
  const j=await r.json().catch(()=>null);if(!r.ok){const e=new Error((j&&j.message)||("Ada gangguan ("+r.status+"), coba lagi"));e.code=j&&j.code;throw e}return j}

// Pesan online WAJIB bayar QRIS dulu: tanpa gambar QRIS toko (menu/qris.png atau .jpg) pemesanan dimatikan, menu tetap tampil.
let QRIS,QRIS_GAGAL=false; // QRIS: undefined = sedang dicek, null = tidak ada, string = alamat gambar. QRIS_GAGAL = jaringan putus saat cek
// Cek pakai HEAD tanpa cache (404 = memang tidak ada; gagal jaringan = dicoba sekali lagi, lalu lewat <img>).
async function adaGambar(u){for(let coba=0;coba<2;coba++){
    try{const r=await ambil(u,{method:"HEAD",cache:"no-store"});if(r.ok)return true;if(r.status===404||r.status===410)return false}catch(e){}
    if(coba===0)await new Promise(t=>setTimeout(t,800))}
  return new Promise(ok=>{const im=new Image();im.onload=()=>ok(true);im.onerror=()=>ok(null);im.src=u+"?t="+Date.now()})}
(async function cariQris(){let gagal=false;
  for(const u of ["qris.png","qris.jpg"]){const a=await adaGambar(u);if(a){QRIS=u;segar();tampilStatus();return}if(a===null)gagal=true}
  QRIS=null;QRIS_GAGAL=gagal;tampilTutup();segar();tampilStatus()})();
// Toko tidak menerima pesanan online (kasir/pesan-online-jam.sql): kartu tampil sebelum pelanggan memilih, menu & pesanan lama tetap ada.
// Pesannya harus benar juga saat karavan buka tapi shift Kasir belum dibuka. Gagal dicek / SQL belum dipasang = anggap buka, server tetap menjaga.
let TUTUP=null;
const tglLibur=d=>/^\d{4}-\d\d-\d\d$/.test(d||"")?new Date(d+"T12:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"long"}):"";
// "Buka lagi pukul 19.30" hanya untuk hari yang sama; besok dan seterusnya mengikuti jam buka, jadi tidak dijanjikan.
const jamLagi=t=>{const d=new Date(t||NaN),f=x=>x.toLocaleDateString("id-ID",{timeZone:"Asia/Makassar"});return isNaN(d)||f(d)!==f(new Date())?"":"pukul "+d.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Makassar"})};
function tampilTutup(){const t=$("tutup-online"),libur=TUTUP&&TUTUP.sebab==="libur"&&tglLibur(TUTUP.libur_sampai);t.hidden=!TUTUP&&QRIS!==null;document.querySelector(".alur").hidden=!t.hidden;if(t.hidden)return;
  const lagi=TUTUP&&TUTUP.sebab==="ditutup"&&jamLagi(TUTUP.buka_lagi);
  t.innerHTML=TUTUP?vSuasana(libur?`Kami libur sampai ${libur}`:TUTUP.sebab==="terakhir"?"Pesan online hari ini sudah ditutup":"Pesan online sedang tutup",
      (libur?"Menunya tetap bisa kamu lihat.":(TUTUP.pesan?esc(TUTUP.pesan)+(/[.!?…]$/.test(TUTUP.pesan)?"":".")+"<br>":"")+(lagi?`Buka lagi ${lagi}. Mau sekarang? Pesan di kasir ya.`:"Karavannya buka? Pesan di kasir ya."))+(L.length?" Pilihanmu tetap tersimpan.":""))
    :QRIS_GAGAL?vSuasana("Gambar QRIS belum muncul","Muat ulang, atau pesan di kasir.",'<div class="aksi"><button type="button" id="ulang-qris">Muat ulang</button></div>')
    :vSuasana("Pesan di kasir dulu ya","Pesan online belum tersedia.");
  if($("ulang-qris"))$("ulang-qris").onclick=()=>location.reload()}
async function cekBuka(){let d;try{d=await rpc("pos_pesan_online")}catch(e){return}
  const baru=d&&d.buka===false?d:null;if(JSON.stringify(baru)===JSON.stringify(TUTUP))return;
  const mulai=baru&&!TUTUP;TUTUP=baru;if(baru)panel=null;tampilTutup();segar();
  if(mulai&&L.length)window.scrollTo(0,0)} // bilah pesanan baru saja hilang: tunjukkan sebabnya
// Penjelasan panjang di balik "?" (sudut kanan atas kartu), supaya layar utama cukup satu kalimat pendek
const vTanya=(tentang,isi)=>`<details class="tanya"><summary aria-label="Penjelasan ${tentang}">?</summary><p>${isi}</p></details>`;
/* Keadaan yang jarang muncul (tutup, sinyal putus, menu kosong/habis): kucing karavan + sebab + langkah berikutnya */
const vSuasana=(judul,ket,isi="")=>`<img src="../assets/adegan/kucing-duduk.svg" width="220" height="200" alt=""><div><b>${judul}</b><p>${ket}</p></div>${isi}`;
const bisaPesan=()=>typeof QRIS==="string"&&!TUTUP;

/* ---------- Menu & keranjang ---------- */
let V={},L=[],panel=null,kirimId=null,ITEMS=[]; // V: id ukuran -> info; L: baris {vid,opts,qty}; panel: pilihan yang sedang dibuka
const kunci=l=>l.vid+"|"+l.opts.join(",");
const nItem=()=>L.reduce((a,l)=>a+l.qty,0);
const hargaBaris=l=>{const v=V[l.vid];return v?v.price+l.opts.reduce((a,id)=>{const o=v.options.find(x=>x.id===id);return a+(o?o.price:0)},0):0};
const total=()=>L.reduce((a,l)=>a+l.qty*hargaBaris(l),0);
const labelOpsi=l=>{const v=V[l.vid];return l.opts.map(id=>{const o=v&&v.options.find(x=>x.id===id);return o?o.name:""}).filter(Boolean).join(", ")};
// Keranjang berubah: kirim berikutnya dianggap pesanan baru (id kirim baru).
function ubah(){kirimId=null;$("pesan").textContent="";segar()}
/* Draf keranjang + nama + id kirim di HP ini: tidak hilang saat app ditutup, di-refresh, atau tombol Back.
   Dipulihkan hati-hati (bentuk dicek); menu yang sudah tidak ada / habis dibuang saat menu dimuat. */
const DRAF="menu.draf",UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function simpanDraf(){tulis(DRAF,L.length||$("nama").value?{L,nama:$("nama").value.slice(0,30),kirimId,at:Date.now()}:null)}
(function pulihkanDraf(){const d=baca(DRAF);if(!d||typeof d!=="object"||!(Date.now()-d.at<24*3600e3))return;
  const bulat=x=>Number.isInteger(x)&&x>0;
  if(Array.isArray(d.L))for(const l of d.L.slice(0,MAKS_BARIS)){if(!l||!bulat(l.vid)||!bulat(l.qty)||!Array.isArray(l.opts)||!l.opts.every(bulat))continue;
    if(nItem()+l.qty>MAKS_ITEM)break;L.push({vid:l.vid,opts:[...new Set(l.opts)].slice(0,10).sort((a,c)=>a-c),qty:l.qty})}
  if(typeof d.nama==="string")$("nama").value=d.nama.slice(0,30);
  if(L.length&&typeof d.kirimId==="string"&&UUID.test(d.kirimId))kirimId=d.kirimId})();
function tambahBaris(vid,opts){const p=$("pesan");
  if(nItem()>=MAKS_ITEM){p.textContent=`Maksimal ${MAKS_ITEM} item per pesanan.`;G.goyang(p);return false}
  const b={vid,opts:[...opts].sort((a,c)=>a-c),qty:1},ada=L.find(l=>kunci(l)===kunci(b));
  if(ada)ada.qty++;else{if(L.length>=MAKS_BARIS){p.textContent=`Maksimal ${MAKS_BARIS} jenis pesanan.`;G.goyang(p);return false}L.push(b)}
  ubah();return true}
// Umpan balik "masuk keranjang": baris menu pop, tombol kirim (total) bump, getar singkat.
function sorot(vid){const b=el.querySelector(`[data-p="${vid}"],[data-pilih="${vid}"]`);G.pop(b&&b.closest(".var"));{const r=b&&b.closest(".rasa"),c=r&&r.querySelector(".cup");if(c){c.classList.remove("loncat");void c.offsetWidth;c.classList.add("loncat")}}G.bump($("kirim"));G.getar(12);G.bunyi&&G.bunyi("ting")}
function vPanel(v){const g=[...new Set(v.options.map(o=>o.grp))];
  return `<div class="panel" id="panel">${g.map(n=>`<div class="muted" style="font-size:14px">${esc(n)}</div><div class="chips" role="group" aria-label="${esc(n)}">${v.options.filter(o=>o.grp===n).map(o=>
    `<button type="button" data-opsi="${esc(o.id)}" aria-pressed="${panel.opts.includes(o.id)}">${esc(o.name)}${o.price?" +"+rp(o.price):""}</button>`).join("")}</div>`).join("")}
    <div class="aksi"><button type="button" id="panel-x">Batal</button><button type="button" class="utama" id="panel-ok">Masukkan · ${rp(hargaBaris({vid:panel.vid,opts:panel.opts}))}</button></div></div>`}
// Keterangan tampilan saja (nama di DB tidak diubah).
const KET={"Struk Kenangan":"Foto booth + cetak 1 lembar"};
const ketItem=n=>KET[n]?`<small class="ket">${esc(KET[n])}</small>`:"";
// Isi satu menu (varian + tombol). Dipakai kartu biasa dan grup "satu base, empat rasa".
function vIsi(i,ukuran=i.variants||[],label=v=>esc(v.name)+ketItem(v.name)){const aktif=bisaPesan();
  return ukuran.map(v=>{const nm=`${esc(i.name)} ${esc(v.name)}`,n=L.filter(l=>l.vid===v.id).reduce((a,l)=>a+l.qty,0);
      return `<div class="var${v.sold_out?" habis":""}${n&&!v.sold_out?" dipilih":""}"><span class="ukuran">${badge(v.price)}<span>${label(v)}</span></span>${v.sold_out?`<span class="lencana" aria-label="${nm} habis">Habis</span>`
        :!aktif?""
        :(i.options||[]).length?`<span class="step">${n?`<output>${n}</output>`:""}<button type="button" class="tambah" data-pilih="${esc(v.id)}" aria-label="Tambah ${nm}">Tambah</button></span>`
        :n?`<span class="step"><button type="button" data-m="${esc(v.id)}" aria-label="Kurangi ${nm}">−</button><output>${n}</output><button type="button" data-p="${esc(v.id)}" aria-label="Tambah ${nm}">+</button></span>`
        :`<span class="step"><button type="button" class="plus-awal" data-p="${esc(v.id)}" aria-label="Tambah ${nm}">+</button></span>`}</div>
      ${panel&&panel.vid===v.id?vPanel(V[v.id]):""}`}).join("")}
const ketDb=i=>i.description?`<small class="ket">${esc(i.description)}</small>`:ketItem(i.name);
// Satu base, empat rasa: TEH TARIK TJAP DUA KOI + "<RASA> TEH TARIK" tampil sebagai satu kartu. Nama di DB/nota tidak berubah.
const BASE=/^teh tarik tjap dua koi$/i,RASA=/^(\S+) teh tarik$/i;
// Gambar cup per rasa, sama dengan halaman /nota (assets/nota/*.webp). Hanya hiasan.
const CUP=[[/milo/i,"milo-teh-tarik"],[/matcha/i,"matcha-teh-tarik"],[/houjicha|hojicha/i,"houjicha-teh-tarik"],[/teh tarik/i,"teh-tarik"]];
// Foto dari pemilik (Kasir, Atur, Menu) menggantikan gambar cup; foto yang gagal dimuat kembali ke gambar cup.
const gagalFoto=new Set(),adaFoto=i=>/^[0-9a-f]{32}\.jpg$/.test(i.foto||"")&&!gagalFoto.has(i.foto);
el.addEventListener("error",e=>{const f=e.target.dataset&&e.target.dataset.foto;if(f){gagalFoto.add(f);segar()}},true);
const cup=i=>{if(adaFoto(i))return `<img class="cup foto" data-foto="${i.foto}" src="${C.supabaseUrl}/storage/v1/object/public/menu-foto/${i.foto}" width="400" height="400" alt="" loading="lazy" decoding="async">`;
  const c=CUP.find(x=>x[0].test(i.name||""));return c?`<img class="cup" src="../assets/nota/${c[1]}.webp" width="400" height="587" alt="" loading="lazy" decoding="async">`:""};
const labelRasa=n=>BASE.test(n.trim())?"Original":"+ "+n.trim().match(RASA)[1].toLowerCase().replace(/^./,c=>c.toUpperCase());
function vGrup(g){const d=g.find(i=>BASE.test(i.name.trim()));return `<div class="item grup"><b>Teh Tarik Tjap Dua Koi</b><small class="ket">${esc(d&&d.description||"Teh susu kental ala kopitiam, dikocok berbusa")}</small>
  ${g.map(i=>`<div class="rasa">${cup(i)}<div class="isi"><h3>${esc(labelRasa(i.name))}</h3>${BASE.test(i.name.trim())?"":ketDb(i)}${vIsi(i)}</div></div>`).join("")}</div>`}
// Booth: varian dikelompokkan per produk dengan gambar contoh; Jendela Tangan jadi satu tombol tambahan per produk. Nama di DB/nota tidak berubah.
// Varian yang belum dikenal tetap tampil di bawah kelompoknya, jadi varian baru dari Kasir tidak pernah hilang atau merusak kelompok.
const BOOTH=[[/^struk kenangan (58|80) ?mm\b/i,"Struk Kenangan","Dicetak di kertas struk.","kenangan"],
  [/^struk hidup (58|80) ?mm\b/i,"Struk Hidup","Struk plus video fotomu lewat QR.","hidup"],
  [/^strip foto\b/i,"Strip Foto","Foto berderet di kertas foto, berwarna.","strip"],
  [/^foto 4r\b/i,"Foto 4R","Satu lembar foto besar, berwarna.","4r"]];
const JENDELA=/ \+ jendela tangan$/i,CETAK_LAGI=/^tambah cetak\b/i; // cetak lagi dibayar di layar booth sesudah foto keluar, bukan di sini
const ukBooth=v=>{const n=v.name.replace(JENDELA,"").trim(),[a,b]=/58 ?mm$/i.test(n)?["Kertas kecil","lebar 58 mm"]:/80 ?mm$/i.test(n)?["Kertas besar","lebar 80 mm"]:/^strip foto$/i.test(n)?["1 strip",""]:/^strip foto kembar$/i.test(n)?["2 strip kembar","satu buatmu, satu buat temanmu"]:/^foto 4r$/i.test(n)?["1 lembar","10 × 15 cm"]:[esc(n),""];
  return `${a}${b?`<small class="ket">${b}</small>`:""}${JENDELA.test(v.name)?`<small class="ket">+ Jendela Tangan</small>`:""}`};
const jenisBooth=v=>BOOTH.findIndex(b=>b[0].test(v.name.trim()));
const pakaiJendela=new Set();
function vBooth(i){const lain=i.variants.filter(v=>jenisBooth(v)<0&&!CETAK_LAGI.test(v.name.trim()));
  return `<div class="item grup booth"><b>${esc(i.name)}</b><small class="ket">${esc(i.description||"Foto bareng, hasilnya langsung dicetak.")}</small>${vTanya("iPadBooth",`${i.variants.some(v=>JENDELA.test(v.name))?"<b>Jendela Tangan:</b> bikin bingkai pakai tanganmu, lalu foto lagi di dalamnya.<br>":""}<b>Mau cetak lagi?</b> Pilih di layar booth sesudah foto.`)}
  ${BOOTH.map((b,n)=>{const v=i.variants.filter(x=>jenisBooth(x)===n);if(!v.length)return "";
    const jt=v.filter(x=>JENDELA.test(x.name)),polos=v.filter(x=>!jt.includes(x)),nyala=jt.length>0&&(pakaiJendela.has(n)||!polos.length);
    const dasar=jt.length&&polos.find(x=>x.name.trim().toLowerCase()===jt[0].name.replace(JENDELA,"").trim().toLowerCase()),beda=dasar?jt[0].price-dasar.price:0;
    // yang sudah masuk keranjang selalu terlihat, apa pun posisi tombolnya
    const tampil=v.filter(x=>jt.includes(x)===nyala||L.some(l=>l.vid===x.id));
    return `<div class="rasa"><img class="cup" src="../assets/adegan/contoh-${b[3]}.svg" width="184" height="${n===3?276:420}"${n===3?` style="aspect-ratio:184/276"`:""} alt="" loading="lazy" decoding="async"><div class="isi"><h3>${b[1]}</h3><small class="ket">${b[2]}</small>${vIsi(i,tampil,ukBooth)}${jt.length&&polos.length?`<button type="button" class="jendela" data-jendela="${n}" aria-pressed="${nyala}" aria-label="Jendela Tangan untuk ${b[1]}"><span>Jendela Tangan${beda>0?` <b>+${rp(beda)}</b>`:""}</span><i aria-hidden="true"></i></button>`:""}</div></div>`}).join("")}${lain.length?`<div class="lain">${vIsi(i,lain)}</div>`:""}</div>`}
function vMenu(items){const kats=[...new Set(items.map(i=>i.category||"Menu"))];
  return kats.map(k=>{const isi=items.filter(i=>(i.category||"Menu")===k);
    const g=isi.filter(i=>BASE.test(i.name.trim())||RASA.test(i.name.trim())).sort((a,b)=>BASE.test(b.name.trim())-BASE.test(a.name.trim()));
    const pakaiGrup=g.length>1&&g.some(i=>BASE.test(i.name.trim()));
    return `<h2><span>${esc(k)}</span></h2><div class="kat">`+(pakaiGrup?vGrup(g):"")
      +isi.filter(i=>!pakaiGrup||!g.includes(i)).map(i=>(i.variants||[]).some(v=>jenisBooth(v)>=0)?vBooth(i):adaFoto(i)?`<div class="item grup"><div class="rasa polos">${cup(i)}<div class="isi"><h3>${esc(i.name)}</h3>${ketDb(i)}${vIsi(i)}</div></div></div>`:`<div class="item"><b>${esc(i.name)}</b>${ketDb(i)}${vIsi(i)}</div>`).join("")+`</div>`}).join("")}
const habisSemua=()=>bisaPesan()&&ITEMS.length>0&&ITEMS.every(i=>(i.variants||[]).every(v=>v.sold_out));
// Jarak bawah halaman = tinggi bilah pesanan yang sebenarnya; bilah hilang = jarak biasa (bilah mengecil dulu saat keranjang kosong, jadi pengamat ini ikut terpanggil saat mulai menutup)
if(window.ResizeObserver)new ResizeObserver(()=>document.querySelector("main").style.setProperty("--bilah",(bar.hidden||bar._gTutup?0:bar.offsetHeight)+"px")).observe(bar,{box:"border-box"});
function segar(){const tanya=!!el.querySelector(".tanya[open]");if(ITEMS.length)el.innerHTML=(habisSemua()?`<div class="item suasana">${vSuasana("Semua menu sedang habis","Tanya ke kasir kapan ada lagi ya.",'<div class="aksi"><button type="button" data-muat>Cek lagi</button></div>')}</div>`:"")+vMenu(ITEMS);
  if(tanya){const t=el.querySelector(".tanya");if(t)t.open=true} // menambah pesanan tidak menutup penjelasan yang sedang dibaca
  const n=nItem(),sembunyi=n===0||!bisaPesan()||!ITEMS.length;
  // keranjang naik/turun halus (pegas); tanpa gerak.js langsung tampil/hilang
  if(!G.buka)bar.hidden=sembunyi;else if(sembunyi&&!bar.hidden&&!bar._gTutup)G.tutup(bar,{ke:"bawah"});else if(!sembunyi&&(bar.hidden||bar._gTutup))G.buka(bar,{dari:"bawah"});simpanDraf();
  $("keranjang").innerHTML=L.map((l,i)=>{const v=V[l.vid],o=labelOpsi(l);return `<div class="baris"><div><b>${esc(v?v.item+" "+v.name:"")}</b>${o?` · ${esc(o)}`:""}<div class="muted">${rp(hargaBaris(l))} × ${l.qty}</div></div>
    <span class="step"><button type="button" data-bk="${i}" aria-label="Kurangi baris ${i+1}">−</button><output>${l.qty}</output><button type="button" data-bt="${i}" aria-label="Tambah baris ${i+1}">+</button></span></div>`}).join("");
  $("kirim").textContent=`Kirim pesanan (${n} item · ${rp(total())})`;muatSaran();pakaiTitip()}
el.onclick=e=>{const b=e.target.closest("button");if(b&&b.hasAttribute("data-muat")){muatMenu();return}
  if(b&&b.dataset.jendela){const n=Number(b.dataset.jendela);pakaiJendela.has(n)?pakaiJendela.delete(n):pakaiJendela.add(n);segar();const t=el.querySelector(`[data-jendela="${n}"]`);if(t)t.focus({preventScroll:true});return}
  if(!b||!bisaPesan())return;
  if(b.dataset.p){if(tambahBaris(Number(b.dataset.p),[]))sorot(b.dataset.p);return}
  if(b.dataset.m){const id=Number(b.dataset.m),l=L.find(x=>x.vid===id&&!x.opts.length);if(l){l.qty--;if(!l.qty)L.splice(L.indexOf(l),1);ubah();G.bump($("kirim"))}return}
  if(b.dataset.pilih){panel={vid:Number(b.dataset.pilih),opts:[]};if(!(history.state&&history.state.panel))history.pushState({panel:1},"");segar();G.buka&&G.buka($("panel"),{dari:"atas"});return}
  if(b.dataset.opsi&&panel){const v=V[panel.vid],o=v.options.find(x=>x.id===Number(b.dataset.opsi));if(!o)return;
    if(panel.opts.includes(o.id))panel.opts=panel.opts.filter(x=>x!==o.id);
    else{if(o.single)panel.opts=panel.opts.filter(x=>{const y=v.options.find(z=>z.id===x);return !(y&&y.single&&y.grp===o.grp)});panel.opts.push(o.id)}segar();return}
  if(b.id==="panel-x"){tutupPanel();return}
  if(b.id==="panel-ok"&&panel){const vid=panel.vid;if(tambahBaris(panel.vid,panel.opts)){tutupPanel();sorot(vid)}}};
// Pilihan (gula/es) terbuka = satu langkah riwayat: tombol Back HP menutup pilihan, bukan meninggalkan menu.
// Panel turun halus dulu (Gerak.tutup), baru menu digambar ulang.
function lipatPanel(){const p=$("panel");panel=null;(p&&G.tutup?G.tutup(p,{ke:"atas"}):Promise.resolve()).then(()=>{if(!panel)segar()})}
function tutupPanel(){lipatPanel();if(history.state&&history.state.panel)history.back()}
addEventListener("popstate",()=>{if(panel)lipatPanel()});
$("keranjang").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.bt){const l=L[Number(b.dataset.bt)];if(l){if(nItem()>=MAKS_ITEM){$("pesan").textContent=`Maksimal ${MAKS_ITEM} item per pesanan.`;G.goyang($("pesan"));return}l.qty++;ubah();G.bump($("kirim"));G.getar(12);G.bunyi&&G.bunyi("ting")}}
  if(b.dataset.bk){const i=Number(b.dataset.bk),l=L[i];if(l){l.qty--;if(!l.qty)L.splice(i,1);ubah();G.bump($("kirim"))}}};
/* Titipan "Pesan ini lagi" dari nota: sessionStorage menu.lagi = [{item,variant,options,qty}], dibuka lewat ?lagi=1.
   Dicocokkan ke menu hari ini lewat nama; harga dan stok selalu dari menu. Menunggu sampai toko benar-benar bisa dipesan, lalu dihapus. */
let TITIP=null,LAGI=null,bukaDicek=false;
function buangTitip(){TITIP=null;try{sessionStorage.removeItem("menu.lagi")}catch(e){}}
(function(){let t=null;try{t=JSON.parse(sessionStorage.getItem("menu.lagi")||"null")}catch(e){}
  if(!Array.isArray(t)||new URLSearchParams(location.search).get("lagi")!=="1"){buangTitip();return}
  TITIP=t.filter(b=>b&&typeof b.item==="string"&&Number.isInteger(b.qty)&&b.qty>0).slice(0,30)
    .map(b=>({item:b.item.slice(0,80),variant:String(b.variant||"").slice(0,80),options:String(b.options||"").slice(0,300),qty:Math.min(b.qty,MAKS_ITEM)}));
  if(!TITIP.length)buangTitip()})();
const samakan=t=>t.trim().replace(/\s+/g," ").toLowerCase();
function cocokkan(titip){const r={ada:[],habis:[],hilang:[],tanpa:[]};
  for(const b of titip){const nama=(b.item+" "+b.variant).trim(),i=ITEMS.find(x=>samakan(x.name)===samakan(b.item)),v=i&&(i.variants||[]).find(x=>samakan(x.name)===samakan(b.variant));
    if(!v){r.hilang.push(nama);continue}
    if(v.sold_out){r.habis.push(nama);continue}
    const opts=[];for(const o of b.options.split(",").map(x=>x.trim()).filter(Boolean)){const y=(i.options||[]).find(x=>samakan(x.name)===samakan(o));y?opts.push(y.id):r.tanpa.push(o)}
    r.ada.push({vid:v.id,opts:[...new Set(opts)].sort((a,c)=>a-c),qty:b.qty})}
  return r}
// Isi keranjang dari titipan; mengembalikan true bila ada yang tidak muat.
function masukkanLagi(ada){let lebih=false;
  for(const b of ada){const n=Math.min(b.qty,MAKS_ITEM-nItem()),l=L.find(x=>kunci(x)===kunci(b));if(n<b.qty)lebih=true;
    if(n<1)continue;if(l)l.qty+=n;else if(L.length<MAKS_BARIS)L.push({...b,qty:n});else lebih=true}
  return lebih}
const vKurang=(r,lebih)=>[["Habis",r.habis],["Tidak ada di menu",r.hilang]].filter(x=>x[1].length).map(x=>`${x[0]}: ${esc([...new Set(x[1])].join(", "))}.`)
  .concat(r.tanpa.length?`Tanpa ${esc([...new Set(r.tanpa)].join(", "))}, pilihannya sudah tidak ada.`:[],lebih?`Maksimal ${MAKS_ITEM} item dan ${MAKS_BARIS} jenis, sisanya tidak masuk.`:[]).join("<br>");
const tombolLagi=(k,t,utama)=>`<button type="button"${utama?' class="utama"':""} data-lagi="${k}">${t}</button>`;
function tampilLagi(html){LAGI=html||null;$("lagi").innerHTML=html||"";$("lagi").hidden=!html||!bisaPesan()}
function terapkanLagi(titip,kosongkan){const r=cocokkan(titip);if(kosongkan&&r.ada.length)L=[];
  const k=vKurang(r,masukkanLagi(r.ada));tampilLagi(k&&vSuasana(r.ada.length?"Sebagian tidak bisa masuk":"Yang itu sedang tidak ada",k,`<div class="aksi">${tombolLagi("tutup","Oke",1)}</div>`));ubah()}
function pakaiTitip(){$("lagi").hidden=!LAGI||!bisaPesan();if(!TITIP||!bukaDicek||!ITEMS.length||!bisaPesan())return;
  const titip=TITIP,r=cocokkan(titip);buangTitip();
  if(!L.length||!r.ada.length){terapkanLagi(titip);return}
  tampilLagi(vSuasana("Tambahkan pesanan dari nota?",r.ada.map(b=>`${b.qty}× ${esc(V[b.vid].item+" "+V[b.vid].name)}`).join("<br>")+"<br>Keranjangmu sudah ada isinya.",
    `<div class="aksi">${tombolLagi("tambah","Tambahkan",1)}${tombolLagi("ganti","Ganti isinya")}${tombolLagi("tutup","Tidak jadi")}</div>`));
  $("lagi").onclick=e=>{const b=e.target.closest("[data-lagi]");if(!b)return;if(b.dataset.lagi==="tutup")tampilLagi();else terapkanLagi(titip,b.dataset.lagi==="ganti")}}
$("lagi").onclick=e=>{if(e.target.closest("[data-lagi]"))tampilLagi()};
/* #27 saran "Biasanya dipesan bareng": satu sakelar di server (kk_program saran_bareng_aktif, Admin Kolam > Pelanggan); mati = balasan kosong = kartu tersembunyi */
let saranTutup=false,saranUntuk="";
async function muatSaran(){const s=$("saran");if(!s)return;
  if(saranTutup||!L.length){s.hidden=true;return}
  const items=[...new Set(L.map(l=>V[l.vid]&&V[l.vid].item).filter(Boolean))],k=items.slice().sort().join("|");
  if(k===saranUntuk)return;saranUntuk=k;
  try{const r=await rpc("koi_saran_bareng",{p_items:items});
    const nm=(Array.isArray(r)?r:[]).map(x=>x&&x.nama).filter(Boolean).slice(0,2);
    if(!nm.length){s.hidden=true;return}
    s.innerHTML=`<div class="jdl"><span>Biasanya dipesan bareng</span><button type="button" class="x" aria-label="Tutup saran" data-saranx>\u00d7</button></div><div class="chips2">${nm.map(n=>`<button type="button" data-saran="${esc(n)}">+ ${esc(n)}</button>`).join("")}</div>`;
    s.hidden=false}catch(e){s.hidden=true}}
$("saran").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-saranx")){saranTutup=true;$("saran").hidden=true;return}
  if(b.dataset.saran){const it=ITEMS.find(i=>i.name===b.dataset.saran),t=it&&(it.variants||[]).map(v=>el.querySelector(`[data-p="${v.id}"],[data-pilih="${v.id}"]`)).find(Boolean);
    if(t){const vv=t.closest(".var");if(vv)G.pop(vv);t.scrollIntoView({behavior:"smooth",block:"center"})}}};
$("nama").oninput=()=>{kirimId=null;simpanDraf()};
let menuPutus=false; // menu gagal karena sinyal: dimuat sendiri begitu internet kembali
function muatMenu(){menuPutus=false;el.innerHTML=G.pemuat?G.pemuat("Tehnya lagi ditarik, menu segera muncul…"):'<p class="muted">Memuat menu…</p>';
  rpc("pos_public_order_menu").then(items=>{ITEMS=Array.isArray(items)?items:[];V={};
    for(const i of ITEMS)for(const v of i.variants||[])V[v.id]={item:i.name,name:v.name,price:v.price,sold_out:!!v.sold_out,options:i.options||[]};
    L=L.filter(l=>V[l.vid]&&!V[l.vid].sold_out);
    if(!ITEMS.length){el.innerHTML=`<div class="item suasana">${vSuasana("Menu belum tersedia","Tanya ke kasir dulu, atau cek lagi sebentar.",'<div class="aksi"><button type="button" data-muat>Cek lagi</button></div>')}</div>`;return}segar();G.layar(el)})
  .catch(x=>{menuPutus=[OFFLINE,LEMAH,PUTUS].includes(x.message);
    el.innerHTML=`<div class="item suasana">${vSuasana("Menunya belum sampai",(menuPutus?x.message:"Menu belum bisa dimuat. Coba lagi sebentar")+(L.length||daftarPesanan().length?". Pesananmu tetap tersimpan.":"."),'<div class="aksi"><button type="button" class="utama" data-muat>Coba lagi</button></div>')}</div>`})}
window.addEventListener("online",()=>{if(menuPutus)muatMenu()});

/* ---------- Kirim ---------- */
// Animasi koi "pesanan terkirim" (dilewati di mode ringan; kartu status + G.centang tetap jadi umpan balik).
let koiSiap=false;function siapkanKoi(){if(koiSiap)return;koiSiap=true;const i=new Image();i.src="../assets/koi-1.png"}
function pesananTerkirim(){if(ringan())return;
  const o=document.createElement("div");o.id="g-kirim";o.setAttribute("aria-hidden","true");
  o.innerHTML='<i class="riak"></i><img class="koi" src="../assets/koi-1.png" alt=""><span class="teks">Pesanan terkirim</span>';
  const pergi=()=>{o.remove()};o.addEventListener("animationend",e=>{if(e.animationName==="g-kirim-bg")pergi()});
  setTimeout(pergi,2000);document.body.appendChild(o)}
const daftarPesanan=()=>{const x=baca("menu.pesanan");return Array.isArray(x)?x.filter(o=>o&&typeof o.code==="string"):[]};
$("kirim").onclick=e=>G.sibuk(e.currentTarget,()=>kirimPesanan(e));
// Galat tepat di bawah kolomnya (aria-invalid + aria-describedby); hilang saat diketik ulang
function galatKolom(id,t){const i=$(id),g=$("galat-"+id);if(!i||!g)return;g.textContent=t;g.hidden=!t;if(t)i.setAttribute("aria-invalid","true");else i.removeAttribute("aria-invalid")}
$("nama").addEventListener("input",()=>galatKolom("nama",""));
$("hp").oninput=()=>{galatKolom("hp","");const w=$("promo-wrap"),ada=!!$("hp").value.trim();w.hidden=!ada;if(!ada)$("promo").checked=false};
async function kirimPesanan(e){const b=e.currentTarget,p=$("pesan"),nama=$("nama").value.replace(/\s+/g," ").trim();p.textContent="";
  if(!bisaPesan())return;
  galatKolom("nama","");galatKolom("hp","");
  if(nama.length<2||nama.length>30){galatKolom("nama","Isi nama 2 sampai 30 huruf.");$("nama").focus();G.goyang($("nama"));return}
  // No. WA opsional, hanya untuk kirim nota (izin promo terpisah, bawaannya mati)
  const hpIsi=$("hp").value.trim(),hp=hpIsi.replace(/\D/g,"").replace(/^0/,"62");
  if(hpIsi&&!/^628\d{7,12}$/.test(hp)){galatKolom("hp","Nomor WhatsApp belum benar. Contoh 0812xxxxxxx, atau kosongkan saja.");$("hp").focus();G.goyang($("hp"));return}
  if(!L.length)return;b.disabled=true;kirimId=kirimId||uuid();simpanDraf();
  const dasar={p_lines:L.map(l=>({variant_id:l.vid,qty:l.qty,...(l.opts.length?{options:l.opts}:{})})),p_name:nama,p_device:HP,p_client_id:kirimId};
  try{const r=await rpc("pos_preorder_create",hp?{...dasar,p_phone:hp,p_promo_ok:$("promo").checked}:dasar)
      // database belum kenal kolom nomor (PGRST202 = fungsi tidak ditemukan, pesanan belum dibuat): kirim tanpa nomor
      .catch(x=>{if(hp&&x.code==="PGRST202")return rpc("pos_preorder_create",dasar);throw x});
    // simpan sampai 3 pesanan terakhir (terbaru di atas)
    const x=daftarPesanan().filter(o=>o.code!==r.code);x.unshift({code:r.code,total:r.total,nama,at:Date.now(),status:"menunggu_bayar"});
    tulis("menu.pesanan",x.slice(0,MAKS_SIMPAN));L=[];kirimId=null;tampilLagi();segar();tampilStatus();window.scrollTo(0,0);
    G.centang();G.pop(stEl.querySelector(".kartu-pesanan"));pesananTerkirim()}
  catch(x){p.textContent=x.message;G.goyang(p);if(/habis|tidak valid/i.test(x.message))muatMenu();else cekBuka()}
  finally{b.disabled=false}}

/* ---------- Status pesanan: menunggu bayar -> menunggu dicek kasir -> diterima / ditolak / kedaluwarsa ---------- */
const TEKS={menunggu_bayar:"Menunggu bayar",menunggu_cek:"Sudah bayar · menunggu dicek kasir",diterima:"Diterima kasir. Tunggu namamu dipanggil ya.",
  ditolak:"Pesanan ditolak",kedaluwarsa:"Waktu bayar habis, pesanan batal."};
const ALASAN={tidak_dibayar:"pembayaran tidak ditemukan.",habis_refund:"menu habis.",
  habis:"menu habis.",iseng:"pesanan tidak valid."};
// Satu langkah berikutnya untuk tiap keadaan; kunci = alasan tolak atau status
const LANJUT={menunggu_cek:"Tunggu saja, kartu ini berubah sendiri.",kedaluwarsa:"Terlanjur bayar? Tunjukkan buktinya ke kasir.",
  tidak_dibayar:"Sudah bayar? Tunjukkan buktinya ke kasir.",habis_refund:"Uangmu dikembalikan. Temui kasir ya.",habis:"Pilih menu lain, yuk.",iseng:"Tanya ke kasir kalau ini keliru.",lainnya:"Silakan tanya ke kasir."};
const AKHIR=new Set(["diterima","ditolak","kedaluwarsa"]);
// "Diterima" dulu (kasir ambil pesanan), kode nota/kartu baru ada setelah Lunas: tetap cek sampai 3 jam.
const perluNota=o=>o.status==="diterima"&&!o.claim&&!o.uji&&Date.now()-o.at<3*3600e3;
/* Status antrean sesudah diterima (kasir/antrean-online.sql): nomor & keadaan sama dengan TV antrean, hanya untuk HP pemesan.
   o.antre = {k: keadaan, no, depan, lama}. SQL belum dipasang / sakelar pemilik mati = kartu berhenti di "Diterima kasir" seperti dulu. */
let antreAda=true,putus=0,cekOke=Date.now(); // putus = jam terakhir status berhasil dicek, diisi hanya selama sinyal putus
const HIDUP=new Set(["menunggu_nota","dibuat","siap"]),SELESAI=new Set(["diambil","batal","lewat"]);
const perluAntre=o=>antreAda&&o.status==="diterima"&&!(o.antre&&(o.antre.k==="mati"||SELESAI.has(o.antre.k)))&&Date.now()-o.at<8*3600e3;
const perluCek=o=>!AKHIR.has(o.status)||perluNota(o)||perluAntre(o);
const bulat=x=>Number.isInteger(x)&&x>=0?x:null;
const antreDari=r=>!r||r.aktif!==true||!(HIDUP.has(r.keadaan)||SELESAI.has(r.keadaan))?{k:"mati"}
  :{k:r.keadaan,no:bulat(r.nomor),depan:bulat(r.depan),lama:r.lama===true};
const kAntre=o=>o.status==="diterima"&&o.antre&&(HIDUP.has(o.antre.k)||SELESAI.has(o.antre.k))?o.antre.k:"";
function teksAntre(a){const no=a.no!=null;
  return {menunggu_nota:["Diterima kasir. Nomor antreanmu segera muncul."],
    dibuat:[a.depan==null?"Sedang dibuat":a.depan?`Sedang dibuat, ${a.depan}\u00a0pesanan di\u00a0depanmu`:"Sedang dibuat, tidak\u00a0ada antrean di\u00a0depanmu",
      a.lama?`Sudah dipanggil? Ambil saja. Belum? Sebutkan ${no?"nomor "+a.no:"namamu"} ke kasir.`:`Tunggu ${no?"nomor atau ":""}namamu dipanggil ya.`],
    siap:["Siap diambil!",`Sebutkan ${no?"nomor "+a.no:"namamu"} ke kasir.`],
    diambil:["Sudah diambil. Selamat menikmati!"],batal:["Pesanan ini dibatalkan kasir. Tanya ke kasir ya."],lewat:["Pesanan ini sudah selesai."]}[a.k]}
// Barisan gelas: yang di depan pudar (maks 5 gelas, sisanya angka), punyamu utuh. Hiasan; jumlahnya sudah ada di teks.
const GELAS='<img src="../assets/nota/teh-tarik.webp" width="400" height="587" alt="">';
const vBaris=a=>a.k!=="dibuat"||!a.depan?"":`<div class="barisan" aria-hidden="true">${a.depan>5?`<span>+${a.depan-5}</span>`:""}${GELAS.repeat(Math.min(bulat(a.depan)||0,5))}<i>${GELAS}</i></div>`;
function vAntre(o){const a=o.antre,[judul,ket]=teksAntre(a),karcis=a.no!=null&&(a.k==="dibuat"||a.k==="siap");
  return `${karcis?`<div class="karcis${a.k==="siap"?" siap":""}"><span>Nomor antrean</span><b>${esc(a.no)}</b></div>`:""}${vBaris(a)}
    <p class="status-teks" role="status"><b>${esc(judul)}</b></p>${ket?`<p class="ket-antre">${esc(ket)}</p>`:""}
    ${putus&&HIDUP.has(a.k)?`<p class="ket-antre putus">Sinyal putus, terakhir dicek pukul ${new Date(putus).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}.</p>`:""}
    ${a.k==="siap"?`<div class="aksi"><button type="button" data-ambil="${esc(o.code)}">Sudah kuambil</button></div>`:""}
    ${a.k==="diambil"&&a.sendiri?`<button type="button" class="balikkan" data-belum="${esc(o.code)}">Salah pencet? Tampilkan lagi</button>`:""}`}
const urlNota=k=>(C.kolamUrl||"../kolam/").replace(/kolam\/?$/,"nota/")+"?kode="+encodeURIComponent(k); // sama dengan kasir/kode.js
let tCek=null,tDetik=null;
const BATAS_BAYAR=15*60e3,MEPET=3*60e3; // < 3 menit: hitung mundur berubah warna
const JUDUL=document.title,statusLalu=new Map(); // kode -> status yang terakhir tampil (untuk animasi pergantian status)
const waBukti=o=>`https://wa.me/${WA}?text=${encodeURIComponent(`Bukti bayar pesanan ${o.code} a.n. ${o.nama}, total ${rp(o.total)}, (lampirkan screenshot bukti bayar)`)}`;
const waHubungi=o=>`https://wa.me/${WA}?text=${encodeURIComponent(`Halo Tjap Dua Koi, soal pesanan online ${o.code} a.n. ${o.nama}, total ${rp(o.total)}. Saya sudah bayar QRIS.`)}`;
const sisaBayar=o=>BATAS_BAYAR-(Date.now()-o.at);
const mmss=ms=>{const d=Math.max(0,Math.ceil(ms/1000));return Math.floor(d/60)+":"+String(d%60).padStart(2,"0")};
// Garis tahap: Pesan, Bayar, Dicek kasir, Diterima (hanya untuk pesanan yang masih berjalan / diterima)
// Sesudah kasir menerima dan antrean menyala, garis berganti: Diterima, Dibuat, Siap, Diambil.
const TAHAP=["Pesan","Bayar","Dicek kasir","Diterima"],POS={menunggu_bayar:1,menunggu_cek:2,diterima:3};
const TAHAP2=["Diterima","Dibuat","Siap","Diambil"],POS2={menunggu_nota:0,dibuat:1,siap:2,diambil:3};
const vTahap=(st,k)=>{const dua=k in POS2,T=dua?TAHAP2:TAHAP,p=dua?POS2[k]:POS[st],tuntas=dua?k==="diambil"||k==="menunggu_nota":st==="diterima";
  return p==null||SELESAI.has(k)&&k!=="diambil"?"":`<ol class="tahap" aria-label="Tahap pesanan">${T.map((t,i)=>`<li class="${i<p||(i===p&&tuntas)?"sudah":""}"${i===p?' aria-current="step"':""}>${t}</li>`).join("")}</ol>`};
function vKartu(o){const st=TEKS[o.status]?o.status:"menunggu_bayar",bayar=st==="menunggu_bayar",sisa=sisaBayar(o),mepet=sisa<60e3,ka=kAntre(o),nota=st==="diterima"&&ka!=="batal",gagal=st==="ditolak"||st==="kedaluwarsa",lanjut=st==="ditolak"?LANJUT[o.reason]||LANJUT.lainnya:LANJUT[st];
  return `<div class="item kartu-pesanan${AKHIR.has(st)&&st!=="diterima"?" samar":""}${st==="diterima"?" diterima":""}${ka?" antre":""}${ka==="diambil"||(ka==="dibuat"||ka==="siap")&&o.antre.no!=null?" bernomor":""}" data-kode="${esc(o.code)}" data-status="${st}"><p style="margin:0">Pesanan atas nama <b>${esc(o.nama)}</b></p>
    <p class="kode" aria-label="Kode pesanan">${esc(o.code)}</p><p style="margin:0">Total <b>${rp(o.total)}</b></p>
    ${vTahap(st,ka)}${gagal?`<div class="kabar"><img src="../assets/adegan/kucing-${st==="kedaluwarsa"?"jam":"nota"}.svg" width="220" height="200" alt=""><div>`:""}${ka?vAntre(o):`<p class="status-teks" role="status"><b>${esc(TEKS[st])}${st==="ditolak"?ALASAN[o.reason]?": "+esc(ALASAN[o.reason]):".":""}</b></p>${lanjut?`<p class="ket-lanjut">${esc(lanjut)}</p>`:""}`}${gagal?"</div></div>":""}
    ${bayar&&(QRIS||QRIS_GAGAL)?`<div class="qris">${mepet?`<p class="peringatan"><b>Waktu hampir habis. Belum bayar? Pesan ulang.</b></p>`
        :QRIS?`<p class="sisa${sisa<MEPET?" mepet":""}">Batal otomatis dalam <b class="hitung" data-at="${Number(o.at)||0}">${mmss(sisa)}</b></p><img src="${esc(QRIS)}" alt="QRIS Tjap Dua Koi"><a class="simpan-qris" href="${esc(QRIS)}" download="QRIS-Tjap-Dua-Koi${QRIS.slice(QRIS.lastIndexOf("."))}">Simpan gambar QRIS</a><p class="tip-qris">Bayar di HP ini? Simpan, lalu scan dari galeri.</p><p class="tip-qris penerima">Penerima: <b>TOKO TEH TJAP DUA KOI - FOOD</b></p>`
        :`<p class="peringatan">Gambar QRIS gagal dimuat.</p>`}
      ${QRIS&&!mepet?`<img class="adegan-bayar" src="../assets/adegan/bayar-kirim.svg?v=1" width="360" height="172" alt=""><ol class="langkah-bayar"><li><span>Bayar <b>tepat ${rp(o.total)}</b></span></li><li>Screenshot buktinya</li><li>Kirim ke WA toko</li></ol>`:`<p class="ket-lanjut">Sudah bayar? Kirim screenshot buktinya.</p>`}
      ${vTanya("cara bayar",`Tombol di bawah membuka WhatsApp toko. Lampirkan screenshot bukti bayar, lalu Kirim. Saat ambil, sebutkan nama dan kode <b>${esc(o.code)}</b> ke kasir.`)}
      <div class="aksi"><button type="button" class="utama" data-sudah="${esc(o.code)}">Sudah bayar, kirim bukti ke WA</button></div></div>`:""}
    ${st==="menunggu_cek"?`<a class="wa" href="${esc(waBukti(o))}">Kirim ulang bukti ke WA</a>`:""}
    ${st==="kedaluwarsa"||(st==="ditolak"&&o.reason==="tidak_dibayar")?`<a class="wa" href="${esc(waHubungi(o))}">Hubungi toko lewat WA</a>`:""}
    ${nota&&o.claim?`<a class="nota-btn" href="${esc(urlNota(o.claim))}">Lihat nota</a><a class="klaim" href="${esc((C.kolamUrl||"../kolam/"))}?kode=${encodeURIComponent(o.claim)}">Tarik kartu koimu + main gacha</a>`:""}
    ${st==="diterima"&&o.uji?`<p class="muted nota-tunggu">Nota latihan, tanpa kartu koi.</p>`:""}
    ${nota&&!o.claim&&!o.uji&&ka!=="lewat"?`<p class="muted nota-tunggu">Nota &amp; kartu koi muncul di sini. Belum? Minta QR di kasir.</p>`:""}
    <p class="galat"></p>${gagal?`<div class="aksi">${st==="kedaluwarsa"||o.reason==="habis"||o.reason==="habis_refund"?`<button type="button" data-lagi>Pilih menu lagi</button>`:""}<button type="button" data-tutup="${esc(o.code)}">Tutup</button></div>`:""}</div>`}
function tampilStatus(){clearTimeout(tCek);clearInterval(tDetik);const x=daftarPesanan().filter(o=>Date.now()-o.at<24*3600e3);
  stEl.innerHTML=x.map(vKartu).join("");
  {const kk=$("kartu-koi");if(kk)kk.hidden=x.some(o=>o.status==="diterima"&&o.claim)}
  // Status berubah sejak terakhir tampil: kartu masuk dengan transisi; "Diterima" = konfeti kecil + getar.
  for(const k of stEl.querySelectorAll(".kartu-pesanan")){const o=x.find(o=>o.code===k.dataset.kode);if(!o)continue;
    const lalu=statusLalu.get(o.code),kini=o.status+"|"+kAntre(o),pindah=!!lalu&&lalu!==kini;statusLalu.set(o.code,kini);
    if(pindah){G.layar(k);if(kAntre(o)==="siap"){G.gembira(k.querySelector(".karcis")||k);G.getar("hore");G.bunyi&&G.bunyi("ting")}
      else if(o.status==="diterima"&&!lalu.startsWith("diterima")){if(G.stempel)G.stempel();G.gembira(k.querySelector(".status-teks")||k);G.getar("hore")}}}
  stEl.querySelectorAll("[data-tutup]").forEach(b=>b.onclick=()=>{tulis("menu.pesanan",daftarPesanan().filter(o=>o.code!==b.dataset.tutup));tampilStatus()});
  stEl.querySelectorAll("[data-lagi]").forEach(b=>b.onclick=()=>el.scrollIntoView({block:"start",behavior:ringan()?"auto":"smooth"}));
  // "Sudah kuambil" hanya merapikan kartu di HP ini; antrean kasir tidak berubah.
  const antreHP=(kode,a)=>{tulis("menu.pesanan",daftarPesanan().map(o=>o.code===kode?{...o,antre:a}:o));tampilStatus()};
  stEl.querySelectorAll("[data-ambil]").forEach(b=>b.onclick=()=>antreHP(b.dataset.ambil,{k:"diambil",sendiri:true}));
  stEl.querySelectorAll("[data-belum]").forEach(b=>b.onclick=()=>{antreHP(b.dataset.belum,undefined);cekStatus()});
  document.title=(x.some(o=>kAntre(o)==="siap")?"Siap diambil! · ":"")+JUDUL;
  stEl.querySelectorAll("[data-sudah]").forEach(b=>b.onclick=()=>G.sibuk(b,async()=>{const g=b.closest(".kartu-pesanan").querySelector(".galat");g.textContent="";b.disabled=true;G.getar("ketuk");
    try{await rpc("pos_preorder_paid",{p_code:b.dataset.sudah,p_device:HP});simpanStatus(b.dataset.sudah,"menunggu_cek",null);tampilStatus();stEl.querySelector(`[data-kode="${CSS.escape(b.dataset.sudah)}"]`)?.scrollIntoView({block:"start"});G.centang();
      const o=daftarPesanan().find(o=>o.code===b.dataset.sudah);if(o)location.href=waBukti(o)}
    catch(e){b.disabled=false;g.textContent=e.message;G.goyang(g);cekStatus()}}));
  // hitung mundur waktu bayar; < 1 menit: QR disembunyikan (gambar ulang kartu)
  if(stEl.querySelector(".hitung"))tDetik=setInterval(()=>{for(const h of stEl.querySelectorAll(".hitung")){const s=BATAS_BAYAR-(Date.now()-Number(h.dataset.at));
      if(s<60e3){tampilStatus();return}h.textContent=mmss(s);const sp=h.closest(".sisa");if(sp)sp.classList.toggle("mepet",s<MEPET)}},1000);
  if(x.some(perluCek))tCek=setTimeout(cekStatus,10000)}
function simpanStatus(code,status,reason,claim,uji){tulis("menu.pesanan",daftarPesanan().map(o=>o.code===code?{...o,status,reason,...(claim?{claim}:{}),...(uji?{uji:true}:{})}:o))}
// Cek status pesanan yang belum selesai tiap 10 detik (hanya status + alasan tolak, tanpa data lain).
async function cekStatus(){clearTimeout(tCek);if(document.hidden){tCek=setTimeout(cekStatus,10000);return}
  const jejak=()=>JSON.stringify(daftarPesanan().map(o=>[o.code,o.status,o.reason||null,o.claim||null,!!o.uji,o.antre||null]))+putus,lalu=jejak();let gagal=false;
  for(const o of daftarPesanan().filter(o=>!AKHIR.has(o.status)||perluNota(o))){
    try{const r=await rpc("pos_preorder_status",{p_code:o.code,p_device:HP}).catch(()=>rpc("pos_preorder_status",{p_code:o.code}));if(r&&TEKS[r.status])simpanStatus(o.code,r.status,r.reason||null,r.claim_code||null,r.uji===true)}catch(e){}}
  for(const o of daftarPesanan().filter(perluAntre)){
    try{const a=antreDari(await rpc("pos_preorder_antrean",{p_code:o.code,p_device:HP}));cekOke=Date.now();
      // "Sudah kuambil" yang diketuk selama menunggu jawaban tidak ditimpa
      tulis("menu.pesanan",daftarPesanan().map(q=>q.code===o.code&&!(q.antre&&q.antre.sendiri)?{...q,antre:a}:q))}
    catch(e){if(e.code==="PGRST202"){antreAda=false;break}gagal=true}}
  putus=gagal?(putus||cekOke):0;
  // Status tidak berubah: jangan gambar ulang kartu (tombol yang sedang diketuk ikut terganti dan ketukannya hilang).
  if(jejak()===lalu){tCek=setTimeout(cekStatus,10000);return}
  tampilStatus()}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){cekStatus();cekBuka()}});
muatMenu();cekBuka().then(()=>{bukaDicek=true;pakaiTitip()});tampilStatus();if(daftarPesanan().length)cekStatus();if(!ringan())siapkanKoi();
})();
