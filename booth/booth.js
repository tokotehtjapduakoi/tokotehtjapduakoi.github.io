/* iPadBooth kiosk · Tjap Dua Koi.
   Alur: staf masuk sekali → iPad disetujui pemilik → layar sambut (pelanggan, tanpa login) →
   persetujuan → gaya → tema → kamera (+ Motion) → tinjau/ulang → unggah → QR. */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{},I=window.BoothInti,K=window.BoothKamera,R=window.BoothKomposisi;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tunda=ms=>new Promise(ok=>setTimeout(ok,ms));
const putus=e=>/Failed to fetch|NetworkError|Load failed|network error/i.test((e&&e.message)||String(e));
const pesanGalat=e=>putus(e)?"Koneksi internet bermasalah.":((e&&e.message)||String(e));
const HASIL_DETIK=90;

const S={sb:null,user:null,device:null,kiosk:null,screen:"muat",lang:"id",galat:"",sibuk:false,
  layout:null,tema:null,overlay:null,sesi:null,shots:[],motion:null,motionMime:null,
  atur:{filter:null,brightness:1,contrast:1,saturation:1},teks:"",tanggal:true,setuju:false,
  hasil:null,fotoUrl:null,jalan:false,hadap:"user",cermin:[],motionCermin:false,
  struk:"klasik",kartu:null,kartuNama:"",elemen:"air",judul:"",pemeran:"",artis:"",lagu:""};
// Cermin hanya untuk kamera depan (seperti kaca); kamera belakang tidak pernah dibalik.
const cerminAktif=()=>S.hadap==="user"&&st().mirror!==false;
let logo=null,diamSejak=Date.now(),hasilSampai=0;
const t=(k,isi)=>I.t(S.lang,k,isi);
const st=()=>(S.kiosk&&S.kiosk.settings)||{};
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}

function deviceId(){let id=null;try{id=localStorage.getItem("booth.device")}catch(e){}
  if(!/^[0-9a-f]{32}$/.test(id||"")){const b=new Uint8Array(16);crypto.getRandomValues(b);
    id=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");try{localStorage.setItem("booth.device",id)}catch(e){}}
  return id}

/* ---------- Render ---------- */
function ke(layar){S.screen=layar;diamSejak=Date.now();render()}
function render(){const a=$("app");a.dataset.layar=S.screen;
  const v=V[S.screen];a.innerHTML=v?v():"";const b=B[S.screen];if(b)b();
  const f=a.querySelector("[autofocus]");if(f)f.focus()}
const brand=()=>`<div class="merek"><img src="../assets/logo.png" alt="" class="merek-logo" id="logo-staf"><span>iPadBooth<small>Tjap Dua Koi</small></span></div>`;
const tombolKembali=k=>`<button type="button" class="btn ghost" id="kembali" data-ke="${k}">${esc(t("kembali"))}</button>`;

const V={
  muat:()=>`<div class="tengah layar-penuh"><p class="muted">Memuat…</p></div>`,
  masuk:()=>`<div class="panel-staf">${brand()}<h1>Masuk kru</h1>
    <p class="muted">Login sekali dengan akun staf. Setelah itu iPad siap dipakai pelanggan.</p>
    <form id="fm"><label>Email<input id="em" type="email" autocomplete="username" required></label>
    <label>Kata sandi<input id="pw" type="password" autocomplete="current-password" required></label>
    <label>Nama perangkat (opsional)<input id="nm" maxlength="40" placeholder="mis. iPad Lampion / HP kru"></label>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <button class="btn" id="fb">Masuk</button></form></div>`,
  tunggu:()=>{const cabut=S.kiosk&&S.kiosk.device==="revoked";
    return `<div class="panel-staf">${brand()}<h1>${cabut?"iPad ini diblokir":"Menunggu persetujuan pemilik"}</h1>
    <p class="muted">${cabut?"Minta pemilik membuka blokir di Pemilik Booth → Perangkat.":"Minta pemilik menyetujui iPad ini di Pemilik Booth → Perangkat, lalu tekan Cek lagi."}</p>
    <p class="kode">Kode iPad: ${esc(S.device.slice(0,4).toUpperCase())}-${esc(S.device.slice(4,8).toUpperCase())}</p>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <div class="baris"><button class="btn" id="cek">Cek lagi</button><button class="btn ghost" id="keluar">Keluar</button></div></div>`},
  rawat:()=>`<div class="layar-penuh sambut">${brand()}<h1 class="judul-besar">${esc(t("rawat"))}</h1>
    <p class="muted">${esc(st().maintenance_note||"")}</p><button class="btn ghost kecil" id="cek">Cek lagi</button></div>`,
  sambut:()=>`<div class="layar-penuh sambut" id="mulai">
    <div class="sambut-atas">${brand()}<div class="bahasa" role="group" aria-label="Bahasa">
      ${["id","en"].map(l=>`<button type="button" class="chip${S.lang===l?" on":""}" data-lang="${l}">${l.toUpperCase()}</button>`).join("")}</div></div>
    <div class="sambut-isi"><p class="slogan">${esc(t("slogan"))}</p><h1 class="judul-besar">${esc(t("sambut"))}</h1>
    <button type="button" class="ajak"><span class="denyut" aria-hidden="true"></span>${esc(t("mulai"))}</button></div>
    <div class="sambut-bawah" aria-hidden="true"><span>写</span><span>体</span><span>集</span></div></div>`,
  setuju:()=>`<div class="layar langkah">${brand()}<h1>${esc(t("setuju"))}</h1>
    <p class="isi-setuju">${esc(t("setujuIsi",{hari:st().retention_days||14}))}</p>
    <label class="cek"><input type="checkbox" id="ok" ${S.setuju?"checked":""}><span>${esc(t("setujuCek"))}</span></label>
    <div class="baris">${tombolKembali("sambut")}<button class="btn" id="lanjut" ${S.setuju?"":"disabled"}>${esc(t("lanjut"))}</button></div></div>`,
  tiket:()=>`<div class="layar langkah">${brand()}
    ${st().pay_qris?(()=>{const hs=(S.kiosk&&S.kiosk.produk||[]).map(p=>Number(p.price)).filter(n=>n>0),min=hs.length?Math.min(...hs):0;
      return `<section class="ajak-qris" style="width:100%;border:2px solid #C9A24B;border-radius:20px;padding:20px;margin:8px 0 24px;text-align:left">
      <h2 style="margin:0 0 4px">${esc(t("qrisAjak"))}</h2>${min?`<p style="margin:0 0 12px;opacity:.85">${esc(t("qrisAjakMulai",{rp:rupiah(min)}))}</p>`:""}
      <ol style="margin:0 0 16px;padding-left:1.4em;line-height:1.5"><li>${esc(t("qrisLangkah1"))}</li><li>${esc(t("qrisLangkah2"))}</li><li>${esc(t("qrisLangkah3"))}</li></ol>
      <button type="button" class="btn" id="qris-sini" style="width:100%">${esc(t("qrisSini"))}</button></section>`})():""}
    <p class="muted" style="margin:0">${esc(t("tiketAtau"))}</p><h1>${esc(t("tiketJudul"))}</h1>
    <div class="tiket-kiosk"><form id="ftk" class="kolom" autocomplete="off"><p class="muted">${esc(t("tiketIsi"))}</p>
      <label>${esc(t("tiketKode"))}<input id="kode" class="kode-tiket" maxlength="6" autocapitalize="characters" spellcheck="false"
        value="${esc(S.tiket||"")}" aria-describedby="tkerr" autofocus></label>
      <p class="err" id="tkerr" role="alert">${esc(S.tiketGalat||"")}</p>
      <button class="btn" id="tkok">${esc(t("tiketCek"))}</button></form>
      <div class="tiket-beli"><div class="qr" id="qrbeli" aria-hidden="true"></div><p class="small">${esc(t("tiketBeli"))}</p></div></div>
    <div class="baris">${tombolKembali("setuju")}</div></div>`,
  produk:()=>`<div class="layar langkah">${brand()}<h1>${esc(t("produkJudul"))}</h1>
    <div class="kisi-produk">${(S.kiosk.produk||[]).map(p=>`<button type="button" class="kartu-produk" data-produk="${esc(p.id)}">
      ${I.ikonLayout(I.gayaWakil(p.layouts))}<span class="isi"><span>${esc(p.name)}</span><b>${esc(rupiah(p.price))}</b>
      <small>${esc((p.layouts||[]).map(l=>t(l)).join(" · "))}</small></span></button>`).join("")}</div>
    <div class="baris">${tombolKembali("tiket")}</div></div>`,
  qris:()=>{const q=S.qris||{};return `<div class="layar langkah">${brand()}<h1>${esc(t("qrisJudul",{rp:rupiah(q.amount),produk:q.name||""}))}</h1>
    <div class="qris-kiosk"><img class="qris-gambar" src="aset/qris.png" alt="QRIS Toko Teh Tjap Dua Koi" width="784" height="785">
      <div class="kolom"><p>${esc(t("qrisIsi"))}</p><p class="muted small">${esc(t("qrisKode"))}</p>
        <p class="kode-qris" aria-label="${esc(t("qrisKode"))} ${esc((q.code||"").split("").join(" "))}">${esc(q.code||"······")}</p>
        <p class="small" id="qris-status" role="status">${esc(q.pesan||t("qrisTunggu"))}</p></div></div>
    <div class="baris"><button type="button" class="btn ghost" id="qris-batal">${esc(t("batal"))}</button></div></div>`},
  gaya:()=>`<div class="layar langkah">${brand()}<h1>${esc(t("pilihGaya"))}</h1>
    <div class="kisi-gaya">${I.LAYOUT_URUT.filter(l=>!S.tiketGaya||S.tiketGaya.includes(l)).map(l=>`<button type="button" class="kartu-gaya" data-layout="${l}">
      ${ikonLayout(l)}<span>${esc(t(l))}</span></button>`).join("")}</div>
    <div class="baris">${tombolKembali("setuju")}</div></div>`,
  tema:()=>{const tm=(S.kiosk.themes||[]);
    return `<div class="layar langkah">${brand()}<h1>${esc(t("pilihTema"))}</h1>
    <div class="kisi-tema">${tm.map(x=>`<button type="button" class="kartu-tema" data-tema="${esc(x.id)}">
        <canvas data-pv="${esc(x.id)}" aria-hidden="true"></canvas><span>${esc(x.name)}</span></button>`).join("")}</div>
    <div class="baris">${tombolKembali("gaya")}</div></div>`},
  kamera:()=>`<div class="layar-kamera"><video id="vid" playsinline muted autoplay class="${cerminAktif()?"cermin":""}"></video>
    <div class="kamera-atas"><span class="label" id="ke"></span><span class="label" id="rek" hidden><span aria-hidden="true">● </span>MOTION</span></div>
    <div class="hitung" id="hitung" aria-live="assertive"></div><div class="kilat" id="kilat"></div>
    <div class="kamera-bawah" id="kbawah"><button class="btn ghost" id="batal">${esc(t("batal"))}</button>
      <button class="tombol-jepret" id="jepret" aria-label="${esc(t("ambil"))}"></button>
      <span class="ruang"><button class="btn ghost" id="ganti" hidden><span aria-hidden="true">⟲ </span>${esc(t("ganti"))}</button></span></div></div>`,
  tinjau:()=>`<div class="layar tinjau"><div class="tinjau-pratinjau"><canvas id="pv"></canvas></div>
    <div class="tinjau-atur"><h1>${esc(t("tinjau"))}</h1>
      <div class="jepretan">${S.shots.map((s,i)=>`<div class="mini"><canvas data-mini="${i}"></canvas>
        <button type="button" class="btn ghost kecil" data-ulang="${i}">${esc(t("ulang"))}</button></div>`).join("")}</div>
      <p class="lbl">${esc(t("filter"))}</p><div class="chips">${I.FILTER_URUT.map(f=>`<button type="button" class="chip${filterAktif()===f?" on":""}" data-filter="${f}">${esc(t(f))}</button>`).join("")}</div>
      ${["brightness:terang","contrast:kontras","saturation:saturasi"].map(p=>{const [k,l]=p.split(":");
        return `<label class="geser"><span>${esc(t(l))}</span><input type="range" min="0.7" max="1.3" step="0.05" value="${S.atur[k]}" data-atur="${k}"></label>`}).join("")}
      ${S.layout==="receipt"?`<p class="lbl">${esc(t("jenisStruk"))}</p><div class="chips">${I.STRUK_URUT.map(j=>`<button type="button" class="chip${S.struk===j?" on":""}" data-struk="${j}">${esc(I.STRUK[j][S.lang])}</button>`).join("")}</div>`:""}
      ${S.layout==="card"?`<label>${esc(t("namaKartu"))}<input id="nama" maxlength="20" value="${esc(S.kartuNama)}" autocomplete="off"></label>
        <p class="lbl">${esc(t("elemen"))}</p><div class="chips">${I.ELEMEN_URUT.map(e=>`<button type="button" class="chip${S.elemen===e?" on":""}" data-elemen="${e}">${esc(I.ELEMEN[e][S.lang])}</button>`).join("")}</div>
        ${S.kartu?`<p class="small muted">${esc(S.kartu.rarity)} · ${esc(S.kartu.serial)}</p>`:""}`:""}
      ${S.layout==="poster"?`<label>${esc(t("judulAdegan"))}<input id="judul" maxlength="40" value="${esc(S.judul)}" autocomplete="off"></label>
        <label>${esc(t("pemeran"))}<input id="pemeran" maxlength="40" value="${esc(S.pemeran)}" autocomplete="off"></label>`:""}
      ${S.layout==="tiket"?`<label>${esc(t("artis"))}<input id="artis" maxlength="40" value="${esc(S.artis)}" autocomplete="off"></label>
        <label>${esc(t("lagu"))}<input id="lagu" maxlength="40" value="${esc(S.lagu)}" autocomplete="off"></label>`:""}
      <label>${esc(t("pesan"))}<input id="teks" maxlength="40" value="${esc(S.teks)}" autocomplete="off"></label>
      <label class="cek"><input type="checkbox" id="tgl" ${S.tanggal?"checked":""}><span>${esc(t("tanggal"))}</span></label>
      ${S.motion?`<p class="small muted"><span aria-hidden="true">✦ </span>${esc(t("gerak"))}</p>`:(S.motionTidak?`<p class="small muted">${esc(t("tanpaGerak"))}</p>`:"")}
      <div class="baris"><button class="btn ghost" id="batal">${esc(t("batal"))}</button><button class="btn" id="simpan">${esc(t("simpan"))}</button></div></div></div>`,
  proses:()=>`<div class="layar-penuh sambut"><div class="tinta" aria-hidden="true"></div><h1>${esc(t("proses"))}</h1>
    <p class="muted" id="prog">${esc(t("unggah",{p:0}))}</p></div>`,
  hasil:()=>`<div class="layar hasil"><div class="hasil-foto"><img id="hf" alt="" src="${esc(S.fotoUrl)}"></div>
    <div class="hasil-qr"><h1>${esc(t("hasil"))}</h1><div class="qr" id="qr" aria-label="QR"></div>
      <p>${esc(t("pindai"))}</p><p class="small muted">${esc(t("berlaku",{tgl:I.tglWita(new Date(S.hasil.expires_at),S.lang)}))}</p>
      ${S.motion?`<p class="small"><span aria-hidden="true">✦ </span>${esc(t("gerak"))}</p>`:""}
      ${S.layout!=="receipt"&&S.cv?`<button class="btn ghost" id="cetak-foto">${esc(t("cetakFoto"))}</button><p class="small" id="cetak-info" role="status"></p>`:""}
      ${S.layout==="receipt"&&S.cv?`<button class="btn ghost" id="cetak">${esc(t(window.BoothCetak&&BoothCetak.didukung()?"cetak":"cetakSimpan"))}</button>
      <div class="chips kertas" role="radiogroup" aria-label="${esc(t("kertas"))}">${[80,58].map(mm=>`<button type="button" class="chip${BoothCetak.kertas()===mm?" on":""}" role="radio" aria-checked="${BoothCetak.kertas()===mm}" data-kertas="${mm}">${mm} mm</button>`).join("")}</div>
      <p class="small" id="cetak-info" role="status"></p>`:""}
      <p class="small acara-ajak">${esc(t("acara"))}</p>
      <button class="btn" id="selesai">${esc(t("selesai"))} <span id="sisa"></span></button></div></div>`,
  galat:()=>`<div class="layar-penuh sambut">${brand()}<h1>${esc(t("gagal"))}</h1><p class="err">${esc(S.galat)}</p>
    <div class="baris"><button class="btn ghost" id="awal">${esc(t("batal"))}</button>${S.ulangi?`<button class="btn" id="ulangi">${esc(t("cobaLagi"))}</button>`:""}</div></div>`,
  staf:()=>`<div class="panel-staf">${brand()}<h1>Menu kru</h1><p class="muted">${esc(S.user&&S.user.email)} · iPad ${esc(S.device.slice(0,4).toUpperCase())}</p>
    <div class="kolom"><button class="btn" id="segar">Muat ulang tema & pengaturan</button>
    <button class="btn ghost" id="tutupstaf">Kembali ke layar pelanggan</button><button class="btn ghost bahaya" id="keluar">Keluar akun</button></div></div>`
};

const ikonLayout=l=>I.ikonLayout(l);
const filterAktif=()=>S.atur.filter||(S.layout==="receipt"?"mono":I.temaCfg(S.tema&&S.tema.config).filter); // struk thermal: hitam-putih

/* ---------- Pengikat ---------- */
const B={
  masuk(){$("fm").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;S.sibuk=true;$("fb").disabled=true;S.galat="";
    try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});
      if(r.error)throw r.error;S.user=r.data.user;await rpc("booth_device_request",{p_device:S.device,p_label:("iPadBooth · "+($("nm").value.trim()||labelUA())).slice(0,80)});
      await segarkan()}
    catch(err){S.galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":pesanGalat(err);render()}
    finally{S.sibuk=false;const b=$("fb");if(b)b.disabled=false}}},
  tunggu(){$("cek").onclick=()=>segarkan().catch(e=>{S.galat=pesanGalat(e);render()});$("keluar").onclick=keluar},
  rawat(){$("cek").onclick=()=>segarkan().catch(()=>{})},
  sambut(){const m=$("mulai");
    m.onclick=e=>{if(e.target.closest("[data-lang]")||e.target.closest("#logo-staf"))return;S.setuju=false;ke("setuju")};
    m.querySelectorAll("[data-lang]").forEach(b=>b.onclick=()=>{S.lang=b.dataset.lang;document.documentElement.lang=S.lang;render()});
    tahanStaf($("logo-staf"))},
  setuju(){$("ok").onchange=e=>{S.setuju=e.target.checked;$("lanjut").disabled=!S.setuju};
    $("lanjut").onclick=()=>{if(S.setuju)ke(st().pay_enabled?"tiket":"gaya")};kembali()},
  tiket(){const q=window.qrcode(0,"M");q.addData(new URL("bayar/",location.href).href);q.make();
    $("qrbeli").innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});
    const inp=$("kode");inp.oninput=()=>{inp.value=inp.value.toUpperCase().replace(/[^A-Z0-9]/g,"")};
    $("ftk").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;const kode=inp.value.trim().toUpperCase();
      if(kode.length!==6){S.tiketGalat=t("tiket_tidak_ada");$("tkerr").textContent=S.tiketGalat;return}
      S.sibuk=true;$("tkok").disabled=true;
      try{const r=await rpc("booth_ticket_check",{p_device:S.device,p_code:kode});
        if(r.ok){S.tiket=kode;S.tiketGaya=r.layouts||null;S.tiketGalat="";ke("gaya")}
        else{S.tiketGalat=t("tiket_"+r.why);$("tkerr").textContent=S.tiketGalat}}
      catch(err){S.tiketGalat=pesanGalat(err);$("tkerr").textContent=S.tiketGalat}
      finally{S.sibuk=false;const b=$("tkok");if(b)b.disabled=false}};
    const qs=$("qris-sini");if(qs)qs.onclick=()=>{
      if(!(S.kiosk.produk||[]).length){S.tiketGalat=t("produkKosong");$("tkerr").textContent=S.tiketGalat;return}ke("produk")};
    kembali()},
  produk(){document.querySelectorAll("[data-produk]").forEach(b=>b.onclick=()=>mulaiQris(Number(b.dataset.produk)));kembali()},
  qris(){$("qris-batal").onclick=()=>batalQris()},
  gaya(){document.querySelectorAll("[data-layout]").forEach(b=>b.onclick=()=>{S.layout=b.dataset.layout;
    const tm=S.kiosk.themes||[];if(tm.length===1){pilihTema(tm[0])}else ke("tema")});kembali()},
  tema(){const tm=S.kiosk.themes||[];
    document.querySelectorAll("[data-tema]").forEach(b=>b.onclick=()=>pilihTema(tm.find(x=>x.id===b.dataset.tema)));
    // Pratinjau nyata: gaya yang dipilih + tema (tanpa foto), digambar setelah layar tampil.
    requestAnimationFrame(()=>document.querySelectorAll("[data-pv]").forEach(cv=>{const x=tm.find(y=>y.id===cv.dataset.pv);if(!x)return;
      const c=R.rangkai({layout:S.layout,shots:[],config:x.config,logo,tanggal:true,lang:S.lang,teks:"",skala:0.22});
      cv.width=c.width;cv.height=c.height;cv.getContext("2d").drawImage(c,0,0)}));
    kembali()},
  kamera(){$("batal").onclick=()=>batalkan();$("jepret").onclick=()=>jalankanFoto(semuaIndeks());
    $("ganti").onclick=async()=>{if(S.jalan)return;S.hadap=S.hadap==="user"?"environment":"user";await bukaKamera()}},
  tinjau(){gambarMini();pratinjau();
    const pilih=(attr,kunci)=>document.querySelectorAll(`[data-${attr}]`).forEach(b=>b.onclick=()=>{S[kunci]=b.dataset[attr];
      document.querySelectorAll(`[data-${attr}]`).forEach(x=>x.classList.toggle("on",x===b));pratinjau()});
    pilih("struk","struk");pilih("elemen","elemen");
    for(const [id,k] of [["nama","kartuNama"],["judul","judul"],["pemeran","pemeran"],["artis","artis"],["lagu","lagu"]]){
      const el=$(id);if(el)el.oninput=()=>{S[k]=el.value;pratinjau()}}
    document.querySelectorAll("[data-ulang]").forEach(b=>b.onclick=()=>ulangFoto(Number(b.dataset.ulang)));
    document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{S.atur.filter=b.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("on",x===b));pratinjau()});
    document.querySelectorAll("[data-atur]").forEach(r=>r.oninput=()=>{S.atur[r.dataset.atur]=Number(r.value);pratinjau()});
    $("teks").oninput=e=>{S.teks=e.target.value;pratinjau()};$("tgl").onchange=e=>{S.tanggal=e.target.checked;pratinjau()};
    $("batal").onclick=()=>batalkan();$("simpan").onclick=()=>simpan()},
  hasil(){const q=window.qrcode(0,"M");q.addData(urlQr());q.make();$("qr").innerHTML=q.createSvgTag({cellSize:6,margin:2,scalable:true});
    $("selesai").onclick=()=>selesaikan();hasilSampai=Date.now()+HASIL_DETIK*1000;
    if($("cetak")){$("cetak").onclick=()=>cetakStruk(q);
      if(BoothCetak.tersambung())cetakStruk(q)} // printer struk sudah tersambung sejak struk sebelumnya: cetak otomatis
    if($("cetak-foto"))$("cetak-foto").onclick=async()=>{const b=$("cetak-foto"),info=$("cetak-info");hasilSampai=Date.now()+HASIL_DETIK*1000;
      b.disabled=true;try{const cara=await BoothCetak.cetakFoto(S.cv,S.layout,"tjapduakoi-"+S.layout);info.textContent=t("cetakFoto_"+cara)}
      catch(e){info.textContent=e&&e.name==="AbortError"?"":String(e.message||e)}finally{b.disabled=false}};
    document.querySelectorAll("[data-kertas]").forEach(b=>b.onclick=()=>{BoothCetak.aturKertas(Number(b.dataset.kertas));hasilSampai=Date.now()+HASIL_DETIK*1000;
      document.querySelectorAll("[data-kertas]").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-checked",String(on))})})},
  galat(){$("awal").onclick=()=>batalkan();if($("ulangi"))$("ulangi").onclick=()=>{const f=S.ulangi;S.ulangi=null;f()}},
  staf(){$("segar").onclick=()=>segarkan().catch(e=>alert(pesanGalat(e)));$("tutupstaf").onclick=()=>ke("sambut");$("keluar").onclick=keluar}
};
function kembali(){const k=$("kembali");if(k)k.onclick=()=>ke(k.dataset.ke)}
// Tahan logo 3 detik di layar sambut = menu kru (tidak terlihat oleh pelanggan).
function tahanStaf(el){if(!el)return;let h=null;const lepas=()=>clearTimeout(h);
  el.addEventListener("pointerdown",e=>{e.stopPropagation();h=setTimeout(()=>ke("staf"),3000)});
  el.addEventListener("pointerup",lepas);el.addEventListener("pointerleave",lepas);el.addEventListener("pointercancel",lepas)}
function labelUA(){const u=navigator.userAgent;return /iPad|Macintosh/.test(u)&&navigator.maxTouchPoints>1?"iPad":(u.match(/Android|iPhone|Windows|Mac OS X|Linux/)||["Perangkat"])[0]}

/* ---------- Alur ---------- */
async function segarkan(){
  S.kiosk=await rpc("booth_kiosk",{p_device:S.device});S.galat="";
  if(S.kiosk.device!=="approved")return ke("tunggu");
  if(st().maintenance)return ke("rawat");
  if(!(S.kiosk.themes||[]).length){S.galat="Belum ada tema aktif. Pemilik perlu menyalakan minimal satu tema.";return ke("tunggu")}
  ke("sambut");
}
async function keluar(){await S.sb.auth.signOut().catch(()=>{});S.user=null;S.kiosk=null;ke("masuk")}

async function pilihTema(x){if(!x)return;S.tema=x;S.atur={filter:null,brightness:1,contrast:1,saturation:1};S.overlay=null;
  if(x.overlay_path)S.overlay=await R.muatGambar(CFG.supabaseUrl.replace(/\/+$/,"")+"/storage/v1/object/public/booth-aset/"+
    x.overlay_path.split("/").map(encodeURIComponent).join("/")).catch(()=>null);
  const a={p_device:S.device,p_layout:S.layout,p_theme:x.id,p_lang:S.lang};if(S.tiket)a.p_ticket=S.tiket;
  try{S.sesi=await rpc("booth_session_start",a)}
  catch(e){S.galat=pesanGalat(e);S.ulangi=null;return ke("galat")}
  S.shots=[];S.motion=null;S.motionTidak=false;
  ke("kamera");await bukaKamera();
}
async function bukaKamera(){
  try{await K.buka($("vid"),S.hadap);const v=$("vid");if(v)v.classList.toggle("cermin",cerminAktif());
    K.jumlahKamera().then(n=>{const g=$("ganti");if(g)g.hidden=n<2})}
  catch(e){catat("fail");S.galat=e.kode==="izin"?t("kameraIzin"):t("kameraGagal")+" ("+(e.message||e)+")";S.ulangi=()=>{ke("kamera");bukaKamera()};ke("galat");return false}
  $("ke").textContent=t("fotoKe",{i:1,n:I.tataLetak(S.layout).shots});return true;
}
const semuaIndeks=()=>Array.from({length:I.tataLetak(S.layout).shots},(_,i)=>i);
function catat(jenis){if(S.sesi)rpc("booth_session_event",{p_session:S.sesi,p_kind:jenis}).catch(()=>{})}

async function jalankanFoto(daftar){
  if(S.jalan)return;S.jalan=true;const n=I.tataLetak(S.layout).shots,akhir=n-1;
  const bawah=$("kbawah");if(bawah)bawah.hidden=true;
  try{
    for(const i of daftar){
      $("ke").textContent=t("fotoKe",{i:i+1,n});
      const motion=i===akhir&&st().motion_enabled!==false;let rek=null;
      for(let d=3;d>=1;d--){
        if(S.screen!=="kamera")return;
        $("hitung").textContent=String(d);$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");
        if(motion&&d===3){rek=K.rekam();if(rek)$("rek").hidden=false} // ±4 dtk: encoder perlu pemanasan, klip pendek bisa kosong
        diamSejak=Date.now();await tunda(1000);
      }
      $("hitung").textContent=t("senyum");
      let c;try{c=K.jepret($("vid"))}catch(e){catat("fail");throw e}
      S.shots[i]=c;S.cermin[i]=cerminAktif();if(motion)S.motionCermin=cerminAktif();$("kilat").classList.remove("anim");void $("kilat").offsetWidth;$("kilat").classList.add("anim");
      if(rek){await tunda(900);const b=await rek.selesai();$("rek").hidden=true;
        if(b){S.motion=b;S.motionMime=rek.mime;S.motionTidak=false}else if(!S.motion)S.motionTidak=true}
      else if(motion&&!S.motion)S.motionTidak=true;
      await tunda(600);$("hitung").textContent="";
    }
    K.tutup();
    if(S.layout==="card"&&!S.kartu){ // rarity & serial diundi server, sekali per sesi
      try{S.kartu=await rpc("booth_card_draw",{p_session:S.sesi})}
      catch(e){S.galat=pesanGalat(e);S.ulangi=null;ke("galat");return}}
    ke("tinjau");
  }catch(e){S.galat=t("kameraGagal");S.ulangi=()=>{ke("kamera");bukaKamera()};ke("galat")}
  finally{S.jalan=false}
}
async function ulangFoto(i){catat("retake");ke("kamera");if(await bukaKamera())jalankanFoto([i])}

let antri=0;
function pratinjau(){cancelAnimationFrame(antri);antri=requestAnimationFrame(()=>{
  const pv=$("pv");if(!pv)return;const L=I.tataLetak(S.layout);
  const sk=Math.min(1,(pv.parentElement.clientHeight||900)*1.6/L.h,(pv.parentElement.clientWidth||600)*1.6/L.w);
  const c=R.rangkai(opsiRangkai(sk));pv.width=c.width;pv.height=c.height;pv.getContext("2d").drawImage(c,0,0)})}
function gambarMini(){document.querySelectorAll("[data-mini]").forEach(cv=>{const s=S.shots[Number(cv.dataset.mini)];if(!s)return;
  const w=160,h=Math.round(160*s.height/s.width);cv.width=w;cv.height=h;const x=cv.getContext("2d");
  if(S.cermin[Number(cv.dataset.mini)]){x.translate(w,0);x.scale(-1,1)}x.drawImage(s,0,0,w,h)})}
const opsiRangkai=sk=>({layout:S.layout,shots:S.shots,config:S.tema&&S.tema.config,overlay:S.overlay,logo,
  atur:Object.assign({},S.atur,{filter:filterAktif()}),mirror:S.shots.map((_,i)=>!!S.cermin[i]),teks:S.teks,tanggal:S.tanggal,lang:S.lang,skala:sk,
  struk:{jenis:S.struk},adegan:{judul:S.judul,pemeran:S.pemeran},musik:{artis:S.artis,lagu:S.lagu},kartu:Object.assign({nama:S.kartuNama.trim()||"Koi",elemen:S.elemen},S.kartu||{})});

async function unggah(path,blob,tipe){
  const {error}=await S.sb.storage.from("booth").upload(path,blob,{contentType:tipe,upsert:false,cacheControl:"3600"});
  if(error&&!/exists|duplicate|409/i.test(error.message||String(error.statusCode||"")))throw error;
  const detik=((st().retention_days||14)+1)*86400;
  const r=await S.sb.storage.from("booth").createSignedUrl(path,detik);if(r.error)throw r.error;
  const sig=I.tandaTangan(r.data.signedUrl);if(!sig)throw new Error("Tanda tangan URL tidak terbaca");return sig;
}
/* Motion berbingkai: klip mentah diputar ulang ke kanvas lewat rangkai() (bingkai, tema, filter, tulisan sama dengan
   foto), lalu direkam lagi. Cermin langsung dibakar ke video. Gagal/tidak didukung → null (klip mentah dipakai). */
async function motionBerbingkai(){
  const mime=K.mimeRekam();if(!S.motion||!mime)return null;
  const L=I.tataLetak(S.layout),akhir=L.shots-1,sk=Math.min(1,1080/Math.max(L.w,L.h)),genap=n=>Math.round(n/2)*2;
  const out=R.kanvas(genap(L.w*sk),genap(L.h*sk));if(!out.captureStream)return null;
  const ox=out.getContext("2d"),v=document.createElement("video"),url=URL.createObjectURL(S.motion);
  v.muted=true;v.playsInline=true;v.setAttribute("playsinline","");v.src=url;
  v.style.cssText="position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none";document.body.appendChild(v);
  const pembuka=v.play().catch(()=>{}); // dipanggil langsung dari ketukan Simpan: iOS mengizinkan pemutaran berikutnya
  const opsi=Object.assign(opsiRangkai(sk),{shots:S.shots.map((s,i)=>i===akhir?v:s),
    mirror:S.shots.map((_,i)=>i===akhir?!!S.motionCermin:!!S.cermin[i])});
  let rec=null,jalan=true;const potong=[];
  try{
    await new Promise((ok,no)=>{if(v.readyState>=2)return ok();v.onloadeddata=ok;v.onerror=()=>no(new Error("klip"));setTimeout(()=>no(new Error("klip")),5000)});
    await pembuka;v.pause();
    const gambar=()=>{if(!jalan)return;if(v.videoWidth){const c=R.rangkai(opsi);ox.drawImage(c,0,0,out.width,out.height)}setTimeout(gambar,40)};
    gambar();
    rec=new MediaRecorder(out.captureStream(24),{mimeType:mime,videoBitsPerSecond:3000000});
    rec.ondataavailable=e=>{if(e.data&&e.data.size)potong.push(e.data)};
    const berhenti=new Promise(ok=>{rec.onstop=ok});
    rec.start(250);v.currentTime=0;await v.play();
    await new Promise(ok=>{v.onended=ok;setTimeout(ok,Math.min(10000,((v.duration&&isFinite(v.duration))?v.duration:4)*1000+1500))});
    jalan=false;rec.stop();await berhenti;
    const b=new Blob(potong,{type:I.mimeDasar(mime)});return b.size>1000?b:null;
  }catch(e){console.warn("Motion berbingkai gagal, pakai klip mentah:",e);return null}
  finally{jalan=false;try{if(rec&&rec.state!=="inactive")rec.stop()}catch(e){}v.remove();URL.revokeObjectURL(url)}
}
async function simpan(){
  const pBingkai=S.motion?motionBerbingkai().catch(()=>null):Promise.resolve(null); // mulai sebelum await pertama (gestur ketuk)
  ke("proses");const prog=p=>{const e=$("prog");if(e)e.textContent=t("unggah",{p})};
  try{
    await document.fonts.ready.catch(()=>{});
    const bingkai=await pBingkai;prog(10); // selesai dulu sebelum foto dirangkai supaya frame video tidak tersendat
    const cv=R.rangkai(opsiRangkai(1));S.cv=cv;const foto=await R.keJpeg(cv,0.9);prog(20);
    const uid=S.user.id,dasar=uid+"/"+S.sesi+"/";
    const photo_sig=await unggah(dasar+"photo.jpg",foto,"image/jpeg");prog(S.motion?40:85);
    let motion_path=null,motion_sig=null,cermin=!!S.motionCermin;
    if(S.motion){prog(60);
      const klip=bingkai||S.motion,tipe=bingkai?I.mimeDasar(K.mimeRekam()):S.motionMime;if(bingkai)cermin=false; // cermin sudah dibakar
      try{motion_path=dasar+"motion."+I.ekstensi(tipe);motion_sig=await unggah(motion_path,klip,tipe)}
      catch(e){motion_path=null;motion_sig=null;S.motion=null;S.motionTidak=true}} // video gagal: foto tetap jadi
    prog(90);
    S.hasil=await rpc("booth_finish",{p:{session:S.sesi,photo_path:dasar+"photo.jpg",photo_sig,motion_path,motion_sig,
      shots:S.shots.length,mirror:!!(motion_path&&cermin)}}); // mirror = cara memutar video gerak
    prog(100);S.fotoUrl=URL.createObjectURL(foto);ke("hasil");
  }catch(e){S.galat=pesanGalat(e);S.ulangi=()=>simpan();ke("galat")}
}
const urlQr=()=>I.urlMemori(CFG.memoriUrl||new URL("m/",location.href).href,S.hasil.token);

/* Struk ke printer thermal Bluetooth (cetak.js), QR kenangan ikut tercetak di bawahnya.
   Tanpa Bluetooth di browser: gambar struk diunduh untuk dicetak lewat aplikasi printer. */
async function cetakStruk(q){
  const b=$("cetak"),info=$("cetak-info"),C=window.BoothCetak;hasilSampai=Date.now()+HASIL_DETIK*1000;
  const qr=new Image();qr.src="data:image/svg+xml,"+encodeURIComponent(q.createSvgTag({cellSize:6,margin:2}));
  await qr.decode().catch(()=>{});
  b.disabled=true;info.textContent=t("cetakJalan");
  try{
    if(C.didukung()){await C.cetak(S.cv,qr,t("cetakQr"));info.textContent=t("cetakOk")}
    else{const c=await C.siapkan(S.cv,qr,t("cetakQr")),a=document.createElement("a");
      a.href=c.toDataURL("image/png");a.download="struk-tjapduakoi.png";a.click();info.textContent=t("cetakTanpaBt")}
  }catch(e){info.textContent=e&&e.name==="NotFoundError"?"":String(e.message||e)} // NotFoundError = kru menutup pilihan printer
  finally{b.disabled=false}
}
/* Bayar QRIS langsung di iPad: tiket "menunggu" dibuat server, pelanggan bayar lalu menunjukkan kode ke kasir.
   Kasir menerima di /booth/kasir/; layar ini memantau tiap 3 dtk dan lanjut sendiri. Batas 15 menit. */
const rupiah=n=>"Rp"+Math.round(Number(n)||0).toLocaleString("id-ID");
let qrisDetak=null;
async function mulaiQris(produk){if(S.sibuk)return;S.sibuk=true;
  try{const r=await rpc("booth_kiosk_qris",{p_device:S.device,p_variant:produk});S.qris={id:r.id,code:r.code,amount:r.amount,name:r.name,sejak:Date.now()};ke("qris");pantauQris()}
  catch(e){S.tiketGalat=pesanGalat(e);ke("tiket")}finally{S.sibuk=false}}
function pantauQris(){clearTimeout(qrisDetak);
  qrisDetak=setTimeout(async()=>{const q=S.qris;if(!q||S.screen!=="qris")return;
    if(Date.now()-q.sejak>15*60e3)return batalQris();
    try{const r=await rpc("booth_kiosk_qris_status",{p_device:S.device,p_id:q.id});
      if(r.status==="siap"){S.qris=null;S.tiket=r.code;S.tiketGaya=r.layouts||null;S.tiketGalat="";ke("gaya");return}
      if(r.status==="ditolak"){S.qris=null;S.tiketGalat=t("qrisDitolak")+(r.note?" ("+r.note+")":"");ke("tiket");return}}
    catch(e){} // sinyal putus: coba lagi
    diamSejak=Date.now();pantauQris()},3000)}
async function batalQris(){clearTimeout(qrisDetak);const q=S.qris;S.qris=null;
  if(q)rpc("booth_kiosk_qris_cancel",{p_device:S.device,p_id:q.id}).catch(()=>{});ke("tiket")}
function bersihkan(){K.tutup();if(S.fotoUrl)URL.revokeObjectURL(S.fotoUrl);
  Object.assign(S,{layout:null,tema:null,overlay:null,sesi:null,shots:[],motion:null,motionMime:null,motionTidak:false,
    hadap:"user",cermin:[],motionCermin:false,struk:"klasik",kartu:null,kartuNama:"",elemen:"air",judul:"",pemeran:"",artis:"",lagu:"",
    atur:{filter:null,brightness:1,contrast:1,saturation:1},teks:"",tanggal:true,setuju:false,hasil:null,fotoUrl:null,ulangi:null,galat:"",
    tiket:null,tiketGaya:null,tiketGalat:"",cv:null,qris:null});
  S.lang="id";document.documentElement.lang="id"}
function batalkan(){if(S.sesi&&!S.hasil)rpc("booth_session_abandon",{p_session:S.sesi}).catch(()=>{});bersihkan();ke("sambut")}
function selesaikan(){bersihkan();ke("sambut")}

/* ---------- Batas waktu diam ---------- */
const LAYAR_DIAM=new Set(["setuju","tiket","produk","gaya","tema","kamera","tinjau","galat"]);
["pointerdown","keydown","input"].forEach(ev=>document.addEventListener(ev,()=>{diamSejak=Date.now()},{passive:true,capture:true}));
setInterval(()=>{
  if(S.screen==="hasil"){const sisa=Math.max(0,Math.round((hasilSampai-Date.now())/1000));const e=$("sisa");if(e)e.textContent="("+sisa+")";
    if(sisa<=0)selesaikan();return}
  if(!LAYAR_DIAM.has(S.screen)||S.jalan)return;
  if(Date.now()-diamSejak>(st().idle_seconds||90)*1000)batalkan();
},1000);
// Layar tetap menyala (Safari 16.4+); dicoba ulang saat tab kembali tampil.
async function jagaLayar(){try{if(navigator.wakeLock)await navigator.wakeLock.request("screen")}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")jagaLayar();else if(S.screen==="kamera"&&!S.jalan)batalkan()});

/* ---------- Mulai ---------- */
async function mulai(){
  if(!CFG.supabaseUrl||!CFG.supabaseKey){$("app").innerHTML=`<div class="panel-staf"><h1>Belum dipasang</h1><p class="muted">Isi booth/config.js.</p></div>`;return}
  S.device=deviceId();
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"booth.auth"}});
  logo=await R.muatGambar("../assets/logo.png").catch(()=>null);
  jagaLayar();
  const {data}=await S.sb.auth.getSession();
  if(!data||!data.session){ke("masuk");return}
  S.user=data.session.user;
  try{await segarkan()}catch(e){S.galat=pesanGalat(e);if(/JWT|session|Auth/i.test(S.galat)){ke("masuk")}else{S.ulangi=()=>segarkan();ke("galat")}}
}
window.BoothApp={S,motionBerbingkai};// untuk uji
mulai();
})();

