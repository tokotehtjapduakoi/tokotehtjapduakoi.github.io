/* Isi nota hidup (30 Des 2026, pratinjau): nomor antrean, siap, lalu SATU ajakan utama menurut keadaan.
   Data dari pos_nota_hidup(p_kode), baca saja, hanya untuk pemegang kode nota itu. Fungsinya belum ada / dimatikan = null = halaman lama.
   h = {aktif, keadaan: dibuat|siap|diambil|lewat|tanpa_minum, nomor, depan, lama, booth, ulasan: tautan|null,
        story, story_min, kartu: {id,nama}|null, lagi, ramai, salah}. Tiap ajakan = satu sakelar pemilik. */
(function(g){
"use strict";
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tgl=x=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Makassar"}).format(x);
const KEADAAN=["dibuat","siap","diambil","lewat","tanpa_minum"];
const angka=x=>Number.isInteger(x)&&x>=0?x:null;
// Hanya tautan Google yang boleh jadi tombol ulasan.
const urlUlasan=u=>{try{const x=new URL(u);return x.protocol==="https:"&&/(^|\.)(google\.com|g\.page|goo\.gl)$/.test(x.hostname)?x.href:null}catch(e){return null}};
function rapikan(r){if(!r||r.aktif!==true||!KEADAAN.includes(r.keadaan))return null;
  const k=r.kartu&&/^[a-z]{2,20}$/.test(r.kartu.id)?{id:r.kartu.id,nama:String(r.kartu.nama||"").slice(0,30)}:null;
  return {k:r.keadaan,no:angka(r.nomor),depan:angka(r.depan),lama:r.lama===true,booth:r.booth===true,ulasan:urlUlasan(r.ulasan),
    story:r.story===true,min:Number(r.story_min)||0,kartu:k,lagi:r.lagi===true,ramai:r.ramai===true}}
/* Tahap halaman: menunggu | siap | selesai | besok. ingat = {ambil: nota yang ditandai sendiri, ulasan: nota yang pernah diajak} di HP ini.
   Ganti hari baru dihitung sesudah minuman beres: pesanan 23.55 yang diambil 00.05 tetap melihat nomornya. */
function tahap(h,d,ingat,kini){const lain=tgl(new Date(d.at))!==tgl(new Date(kini)),jam=(kini-new Date(d.at))/3600e3;
  if((h.k==="dibuat"||h.k==="siap")&&ingat.ambil!==d.no&&jam<4)return h.k==="siap"?"siap":"menunggu";
  return lain?"besok":"selesai"}
// Ajakan berurutan, yang pertama jadi tombol utama.
function ajakan(h,d,ingat,kini){const t=tahap(h,d,ingat,kini),a=[];
  if(d.klaim==="siap"||d.klaim==="ditahan")a.push("kartu");
  if(t==="selesai"&&d.klaim==="dipakai"){if(h.ulasan&&(!ingat.ulasan||ingat.ulasan===d.no)&&!ingat.ditulis)a.push("ulasan");if(h.story)a.push("story")}
  if(t==="besok"){if(h.lagi&&barisLagi(d).length)a.push("lagi");if(h.ramai)a.push("ramai")}
  return {t,a}}
// Pesan lagi: hanya barang yang dibayar; harga, stok, dan jam buka dicek halaman Menu hari itu.
// Tambah cetak hanya dibayar di layar booth sesudah foto, jadi tidak dipesan lagi (sama dengan CETAK_LAGI di menu/menu.js).
const barisLagi=d=>(d.lines||[]).filter(l=>!l.free&&l.price>0&&!/^tambah cetak\b/i.test(String(l.variant||"").trim())).map(l=>({item:l.item,variant:l.variant||"",options:l.options||"",qty:l.qty}));
const GELAS='<img src="../assets/nota/teh-tarik.webp" width="400" height="587" alt="">';
function vAntre(h,t){const siap=t==="siap",no=h.no;
  const judul=siap?"Sudah siap, ambil ya!":h.lama?`Tanya kasir ya${no!=null?`, sebut nomor\u00a0${no}`:""}`
    :h.depan==null?"Sedang dibuat":h.depan?`Sedang dibuat, ${h.depan}\u00a0pesanan lagi`:"Sedang dibuat, habis ini\u00a0kamu";
  return `<section class="antre${siap?" siap":""}" aria-label="Antrean">
    ${no!=null?`<div class="karcis"><span>Nomor</span><b>${esc(no)}</b></div>`:""}
    ${!siap&&!h.lama&&h.depan?`<div class="barisan" aria-hidden="true">${h.depan>5?`<span>+${h.depan-5}</span>`:""}${GELAS.repeat(Math.min(h.depan,5))}<i>${GELAS}</i></div>`:""}
    <p class="antre-teks" role="status">${esc(judul)}</p>
    <p class="antre-putus" id="nh-putus" hidden></p>
    ${siap?`<button type="button" class="tautan" id="nh-ambil">Sudah kuambil</button>`:""}
    ${!siap&&!h.lama&&h.booth?`<p class="booth-baris"><img src="/assets/adegan/booth.svg" width="830" height="470" alt=""><span>Sambil nunggu, foto dulu di iPadBooth.</span></p>`:""}</section>`}
const btn=(utama,isi)=>`class="btn${utama?"":" ghost"}" ${isi}`;
const V={
  ulasan:(h,d,u)=>`<section class="klaim ulasan"><img src="/assets/adegan/kucing-duduk.svg" width="200" height="190" alt=""><h2>Gimana minumannya?</h2><p>Ceritakan di Google, biar yang lain ikut nyoba.</p>
    <a ${btn(u,`id="nh-ulasan" href="${esc(h.ulasan)}" target="_blank" rel="noopener noreferrer"`)}>Tulis di Google</a></section>`,
  story:(h,d,u)=>`<section class="klaim story"><canvas id="nh-story" width="1080" height="1920" role="img" aria-label="Kartu Story: minumanmu${h.kartu?` dan ${esc(h.kartu.nama)}`:""}"></canvas>
    <div><h2>Kartu buat Story-mu</h2>${d.total>=h.min?`<p>Posting dan tag <b>@tokoteh.tjapduakoi</b>, dapat es teh gratis atau 1 tarikan.</p>`:""}
    <button type="button" ${btn(u,'id="nh-simpan"')}>Bagikan</button>${d.total>=h.min?`<a class="tautan" href="../kolam/">Syarat bonus</a>`:""}</div></section>`,
  lagi:(h,d,u)=>`<section class="klaim lagi"><h2>Kangen yang ini?</h2><p>${barisLagi(d).map(l=>`${esc(l.qty)}× ${esc(d.judul(l.item))} ${esc(l.variant).replace(" ","\u00a0")}`).join("<br>")}</p>
    <a ${btn(u,'id="nh-lagi" href="../menu/?lagi=1"')}>Pesan ini lagi</a><p class="small">Harga dan stok ikut hari ini.</p></section>`,
  ramai:(h,d,u,wa)=>`<a ${btn(u,`href="${esc(wa(`Halo Koi, aku mau pesan untuk ramai-ramai. Terakhir aku pesan di nota ${d.no}.`))}" target="_blank" rel="noopener"`)}>Pesan untuk ramai-ramai</a>`};
g.NotaHidup={rapikan,tahap,ajakan,barisLagi,vAntre,V,urlUlasan};
if(typeof module!=="undefined")module.exports=g.NotaHidup;
})(typeof window!=="undefined"?window:globalThis);
