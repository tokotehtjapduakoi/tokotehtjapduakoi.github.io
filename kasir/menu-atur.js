/* Atur pemilik: Menu (foto, nama, kategori, urutan, ukuran, harga, riwayat), sakelar Antrean, dan Tutup pesanan online.
   Dipakai pemilik.js lewat KasirMenuAtur(alat). Server: kasir/menu-mandiri.sql. */
window.KasirMenuAtur=function(alat){
"use strict";
const {A,ik,br,G,pergi,mundur,muatAtur,vOpsi}=alat,S=A.S,esc=A.esc,rp=A.rp;
const $=id=>document.getElementById(id),semua=(s,f)=>document.querySelectorAll(s).forEach(b=>b.onclick=()=>f(b));
const digit=s=>String(s||"").replace(/\D/g,""),nilai=id=>{const e=$(id);return e?e.value.trim():""};
const FOTO=/^[0-9a-f]{32}\.jpg$/,urlFoto=f=>`${(window.KASIR_CONFIG||{}).supabaseUrl}/storage/v1/object/public/menu-foto/${f}`;
// Gambar bawaan, sama dengan yang dilihat pembeli di /menu.
const CUP=[[/milo/i,"milo-teh-tarik"],[/matcha/i,"matcha-teh-tarik"],[/houjicha|hojicha/i,"houjicha-teh-tarik"],[/teh tarik/i,"teh-tarik"]];
const gambar=i=>{const c=CUP.find(x=>x[0].test(i.name||""));return FOTO.test(i.foto||"")?`<img class="mn-ft" src="${esc(urlFoto(i.foto))}" alt="" width="60" height="60" loading="lazy">`:c?`<img class="mn-ft cup" src="../assets/nota/${c[1]}.webp" alt="" width="60" height="60" loading="lazy">`:`<span class="mn-ft">${ik("gelas")}</span>`};
const sistem=i=>/^(booth|hadiah)$/i.test((i.category||"").trim()); // nama dan ukurannya dibaca booth dan hadiah, jadi dikunci
const item=()=>((G().cat||{}).items||[]).find(i=>String(i.id)===String(G().bag));
const kategori=()=>[...new Set((G().cat.items||[]).filter(i=>!sistem(i)).map(i=>(i.category||"").trim()).filter(Boolean))];
const galat=t=>{G().galat=t;A.render(true);scrollTo(0,0)};
const saklar=(attr,nyala,nama,ket="")=>`<button type="button" class="mn-sk" role="switch" aria-checked="${!!nyala}" ${attr}><span class="at-tx"><b>${nama}</b>${ket?`<small>${ket}</small>`:""}</span><i aria-hidden="true"></i></button>`;
// Semua simpanan lewat sini: satu pada satu waktu (ketuk dua kali = satu simpanan), lalu daftar dan katalog kasir dimuat ulang.
let sibuk=false,RW={id:null,data:null};
async function kerja(fn,teks,sesudah){if(sibuk)return false;sibuk=true;G().galat="";RW={id:null,data:null};
  try{const r=await fn();await Promise.all([muatAtur(),A.muatMe().catch(()=>{})]);A.toast(teks);if(sesudah)sesudah(r);return true}
  catch(e){galat(A.errMsg(e));return false}finally{sibuk=false}}
const simpan=(fn,p,teks)=>kerja(()=>A.rpc(fn,p),teks);
async function unggah(blob){const n=crypto.randomUUID().replace(/-/g,"")+".jpg";
  const {error}=await S.sb.storage.from("menu-foto").upload(n,blob,{contentType:"image/jpeg",cacheControl:"31536000",upsert:false});if(error)throw error;return n}
const ambilFoto=async()=>KasirFoto.kecilkan(await KasirFoto.ambil(true));
const pilihKat=(id,kini)=>{const k=kategori();if(kini&&!k.includes(kini))k.unshift(kini);
  return `<label for="${id}">Kategori<select id="${id}">${kini?"":`<option value="">Pilih...</option>`}${k.map(x=>`<option${x===kini?" selected":""}>${esc(x)}</option>`).join("")}<option value="+">Kategori baru...</option></select></label>
  <label for="${id}-baru" id="${id}-kotak" hidden>Nama kategori baru<input id="${id}-baru" maxlength="40" autocomplete="off" placeholder="mis. Makanan"></label>`};
const isiKat=id=>nilai(id)==="+"?nilai(id+"-baru"):nilai(id);
const ikatKat=(id,ubah)=>{const s=$(id);if(!s)return;const f=()=>{$(id+"-kotak").hidden=s.value!=="+"};f();s.onchange=()=>{f();if(s.value==="+")$(id+"-baru").focus();if(ubah)ubah()}};

/* ---------- Daftar ---------- */
const harga=i=>{const h=i.variants.filter(v=>v.active).map(v=>v.price);return h.length?Math.min(...h)===Math.max(...h)?rp(h[0]):`${rp(Math.min(...h))} sampai ${rp(Math.max(...h))}`:""};
const tanda=i=>!i.active?`<span class="lencana abu">Disembunyikan</span>`:!harga(i)?`<span class="lencana kuning">Belum tampil, isi ukurannya</span>`:i.variants.filter(v=>v.active).every(v=>v.habis)?`<span class="lencana merah">Habis hari ini</span>`:i.variants.some(v=>v.active&&v.habis)?`<span class="lencana kuning">Sebagian habis</span>`:"";
const barisMenu=i=>`<button type="button" class="at-br" data-menu="${esc(i.id)}" data-nama-menu="${esc(i.name)}">${gambar(i)}<span class="at-tx"><b>${esc(i.name)}</b><small>${harga(i)||"Belum ada harga"}</small>${tanda(i)}</span><i class="at-pn"></i></button>`;
const cocok=n=>n.toLowerCase().includes((G().cari||"").trim().toLowerCase());
function vDaftar(c){const it=c.items,kats=[...new Set(it.map(i=>i.category||"Lainnya"))];
  return `<section class="card at-satu"><button type="button" class="btn at-utama" data-bagian="baru">${ik("plus")}Tambah menu</button></section>
  ${it.length>6?`<label class="at-cr">${ik("cari")}<input id="cari-atur" type="search" autocomplete="off" placeholder="Cari menu..." aria-label="Cari menu untuk diubah" value="${esc(G().cari||"")}"></label><p class="muted" id="cari-kosong" role="status" hidden>Menu tidak ditemukan.</p>`:""}
  ${kats.map(k=>`<section class="card at-kl" data-kat><h2>${esc(k)}</h2>${it.filter(i=>(i.category||"Lainnya")===k).map(barisMenu).join("")}</section>`).join("")}
  <section class="card at-kl"><h2>Lainnya</h2>${it.filter(i=>!sistem(i)).length>1?tombol("urut","naik","Atur urutan","Geser menu ke atas atau ke bawah"):""}${tombol("opsi","diskon","Pilihan pesanan","Gula, es, extra, dan harganya")}${tombol("qr","cetak","QR menu untuk meja","Pembeli melihat menu terbaru")}</section>`}
const tombol=(b,i,j,t)=>`<button type="button" class="at-br" data-bagian="${b}">${ik(i)}<span class="at-tx"><b>${j}</b><small>${t}</small></span><i class="at-pn"></i></button>`;
function saring(){let ada=false;document.querySelectorAll("[data-kat]").forEach(k=>{let n=0;k.querySelectorAll("[data-nama-menu]").forEach(e=>{e.hidden=!cocok(e.dataset.namaMenu);if(!e.hidden)n++});k.hidden=!n;ada=ada||n>0});const x=$("cari-kosong");if(x)x.hidden=ada}

/* ---------- Satu menu ---------- */
// Harga berubah lebih dari 30% ditanya dulu: 28000 salah ketik jadi 2800 tidak langsung dipakai jualan.
const hargaJauh=(lama,baru)=>lama>0&&Math.abs(baru-lama)>lama*.3;
const tanyaHarga=v=>{const y=G().yakin;return y&&y.harga===String(v.id)?y:null};
const teksNilai=(k,v)=>k==="price"?rp(v):k==="foto"?v?"foto":"gambar bawaan":typeof v==="boolean"?v?"ya":"tidak":v||"kosong";
function vUkuran(i,v){const y=tanyaHarga(v),n=`${esc(i.name)} ${esc(v.name)}`,kunci=sistem(i);
  return `<section class="mn-uk"><div class="mn-dua"><label for="un-${esc(v.id)}">Ukuran<input id="un-${esc(v.id)}" maxlength="40" autocomplete="off" value="${esc(v.name)}"${kunci?" disabled":""}></label>
    <label for="hrg-${esc(v.id)}">Harga<input id="hrg-${esc(v.id)}" inputmode="numeric" autocomplete="off" value="${esc((y||{baru:v.price}).baru)}" aria-label="Harga ${n}"></label></div>
    ${y?`<div class="tebak" id="tanya-harga" role="alert"><p>${n}: ganti dari <b>${rp(v.price)}</b> jadi <b>${rp(y.baru)}</b>?</p><div class="cepat"><button type="button" data-ganti-harga="ya">Ya, ganti</button><button type="button" data-ganti-harga="tidak">Tidak jadi</button></div></div>`
      :`<button type="button" class="btn sm" data-harga="${esc(v.id)}" aria-label="Simpan harga ${n}">Simpan ${esc(v.name)}</button>`}
    ${v.active?saklar(`data-habis="${esc(v.id)}" aria-label="Habis hari ini ${n}"`,v.habis,"Habis hari ini","Besok ada lagi sendiri"):""}${saklar(`data-var="${esc(v.id)}" aria-label="Dijual ${n}"`,v.active,"Dijual")}</section>`}
// Sama dengan riwayat di Isi Website dan Cek Barang: satu baris = satu perubahan, hanya baris itu yang dibatalkan.
function vBaris(r){const beda=r.perubahan.filter(u=>JSON.stringify(u.sekarang)!==JSON.stringify(u.sebelum)),t=u=>[u.sebelum,u.sesudah,u.sekarang].map(v=>esc(teksNilai(u.kunci,v)));
  return `<div class="mn-rw"><span><small>${[esc(A.waktuHP(r.pada)),r.oleh?esc(r.oleh):"",r.dikembalikan_dari?"dikembalikan":""].filter(Boolean).join(" · ")}</small>${r.tambah?`<b>${r.perubahan[0].nama==="Tampil di menu"?"Menu ditambahkan":"Ukuran ditambahkan"}</b>`:r.perubahan.map(u=>`<b>${esc(u.nama)}</b> ${t(u)[0]} → ${t(u)[1]}`).join("<br>")}
    ${r.tambah?"":beda.filter(u=>JSON.stringify(u.sekarang)!==JSON.stringify(u.sesudah)).map(u=>`<small>${esc(u.nama)} sekarang ${t(u)[2]}, jadi ${t(u)[0]}</small>`).join("")}</span>
    ${beda.length?`<button type="button" class="btn sm ghost" data-kembali="${esc(r.id)}">${r.tambah?"Sembunyikan":"Kembalikan"}</button>`:`<small>${r.tambah?"Sudah disembunyikan":"Isinya sudah kembali"}</small>`}</div>`}
function vRiwayat(i){const d=RW.id===i.id?RW.data:null;
  return `<section class="card" id="mn-riwayat"><h3>Kembalikan yang lama</h3>${!d?`<button type="button" class="btn ghost" id="rw-muat">Lihat perubahan terakhir</button>`:d.length?d.map(vBaris).join(""):`<p class="muted">Belum pernah diubah.</p>`}</section>`}
function vSatu(){const i=item();if(!i)return `<section class="card"><p>Menu ini sudah tidak ada.</p></section>`;const kunci=sistem(i);
  return `<section class="card mn-atas">${gambar(i)}<div><button type="button" class="btn" id="ft-ganti">${i.foto?"Ganti foto":"Pasang foto"}</button>${i.foto?`<button type="button" class="btn ghost" id="ft-lepas">Pakai gambar bawaan</button>`:""}</div></section>
  <section class="card">${saklar(`data-item="${esc(i.id)}" aria-label="Tampilkan ${esc(i.name)}"`,i.active,"Tampil di menu","Mati = disembunyikan, tidak dihapus")}
    ${kunci?`<p class="small muted">Nama dan kategorinya dipakai sistem, jadi dikunci.</p>`:`<label for="ed-nama">Nama menu<input id="ed-nama" maxlength="60" autocomplete="off" value="${esc(i.name)}"></label>${pilihKat("ed-kat",(i.category||"").trim())}`}
    <label for="ds-${esc(i.id)}">Keterangan singkat (boleh kosong)<input id="ds-${esc(i.id)}" maxlength="120" autocomplete="off" value="${esc(i.description||"")}" placeholder="mis. Teh susu kental, dikocok berbusa"></label>
    <button type="button" class="btn" id="ed-simpan">Simpan</button></section>
  <section class="card"><h3>Ukuran dan harga</h3>${i.variants.map(v=>vUkuran(i,v)).join("")||`<p class="muted">Isi satu ukuran supaya menunya tampil.</p>`}
    ${kunci?"":`<section class="mn-uk"><div class="mn-dua"><label for="vn-baru">Ukuran baru<input id="vn-baru" maxlength="40" autocomplete="off" placeholder="mis. SIZE L"></label><label for="vh-baru">Harga<input id="vh-baru" inputmode="numeric" autocomplete="off" placeholder="mis. 18000"></label></div><button type="button" class="btn sm ghost" id="uk-tambah">Tambah ukuran</button></section>`}</section>
  <section class="card">${saklar(`id="ed-opsi" aria-label="Pakai pilihan pesanan untuk ${esc(i.name)}"`,i.has_options,"Pakai pilihan pesanan","Pembeli memilih gula, es, atau extra")}</section>${vRiwayat(i)}`}
function ikatSatu(){const i=item();if(!i)return;const klik=(id,f)=>{const b=$(id);if(b)b.onclick=f};
  ikatKat("ed-kat");
  klik("ft-ganti",async()=>{let f;try{f=await ambilFoto()}catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))galat(A.errMsg(e));return}
    kerja(async()=>A.rpc("pos_item_save",{p:{id:i.id,foto:await unggah(f),lama:{foto:i.foto}}}),"Foto terpasang.")});
  klik("ft-lepas",()=>simpan("pos_item_save",{p:{id:i.id,foto:null,lama:{foto:i.foto}}},"Kembali ke gambar bawaan."));
  klik("ed-simpan",()=>{const p={id:i.id,description:nilai("ds-"+i.id)},lama={description:i.description||null};
    if($("ed-nama")){p.name=nilai("ed-nama");p.category=isiKat("ed-kat");lama.name=i.name;lama.category=i.category;if(!p.name)return galat("Isi nama menunya.");if(!p.category)return galat("Pilih kategorinya.")}
    simpan("pos_item_save",{p:{...p,lama}},"Menu disimpan.")});
  semua("[data-item]",()=>simpan("pos_item_save",{p:{id:i.id,active:!i.active}},i.active?"Disembunyikan dari menu.":"Tampil lagi di menu."));
  klik("ed-opsi",()=>simpan("pos_item_save",{p:{id:i.id,has_options:!i.has_options}},i.has_options?"Pilihan pesanan dimatikan.":"Pilihan pesanan dipakai."));
  const uk=id=>i.variants.find(v=>String(v.id)===String(id)),kirimHarga=(v,baru)=>simpan("pos_menu_ukuran",{p:{id:v.id,...(sistem(i)?{}:{name:nilai("un-"+v.id)||v.name}),price:baru,lama:{name:v.name,price:v.price}}},"Harga tersimpan.");
  semua("[data-harga]",b=>{const v=uk(b.dataset.harga),h=digit(nilai("hrg-"+v.id));if(h===""||h.length>8)return galat("Harga harus berupa angka.");
    if(hargaJauh(v.price,Number(h))){G().yakin={harga:String(v.id),baru:Number(h)};A.render(true);return}G().yakin=null;kirimHarga(v,Number(h))});
  semua("[data-ganti-harga]",b=>{const y=G().yakin;G().yakin=null;if(b.dataset.gantiHarga!=="ya"||!y){A.render();return}kirimHarga(uk(y.harga),y.baru)});
  semua("[data-habis]",b=>{const v=uk(b.dataset.habis);simpan("pos_habis_set",{p_variant:v.id,p_habis:!v.habis},v.habis?`${v.name} ada lagi.`:`${v.name} habis hari ini.`)});
  semua("[data-var]",b=>{const v=uk(b.dataset.var);simpan("pos_menu_ukuran",{p:{id:v.id,active:!v.active}},v.active?`${v.name} tidak dijual.`:`${v.name} dijual lagi.`)});
  klik("uk-tambah",()=>{const n=nilai("vn-baru"),h=digit(nilai("vh-baru"));if(!n||h==="")return galat("Isi nama ukuran dan harganya.");simpan("pos_menu_ukuran",{p:{item_id:i.id,name:n,price:Number(h)}},"Ukuran ditambah.")});
  klik("rw-muat",async()=>{try{RW={id:i.id,data:await A.rpc("pos_menu_riwayat",{p_item:i.id})};A.render(true)}catch(e){galat(A.errMsg(e))}});
  semua("[data-kembali]",b=>kerja(async()=>{await A.rpc("pos_menu_kembalikan",{p_audit:Number(b.dataset.kembali)});RW={id:i.id,data:await A.rpc("pos_menu_riwayat",{p_item:i.id})}},"Dikembalikan."))}

/* ---------- Menu baru: ketikan dijaga kasir.js seperti isian lain ---------- */
const kosong=()=>({name:"",kat:"",katBaru:"",description:"",opsi:false,uk:[["SIZE M",""],["SIZE L",""]]});
let MB=kosong(),fotoBaru=null,fotoUrl=null,terputus="";
const lepasFoto=()=>{if(fotoUrl)URL.revokeObjectURL(fotoUrl);fotoBaru=fotoUrl=null};
function vBaru(){return `<section class="mn-form"><section class="card mn-atas">${fotoUrl?`<img class="mn-ft" src="${esc(fotoUrl)}" alt="Foto yang dipilih" width="60" height="60">`:gambar({name:MB.name})}<div><button type="button" class="btn${fotoUrl?" ghost":""}" id="mb-foto">${fotoUrl?"Ganti foto":"Pilih foto (boleh nanti)"}</button></div></section>
  <section class="card"><label for="im-nama">Nama menu<input id="im-nama" maxlength="60" autocomplete="off" value="${esc(MB.name)}" placeholder="mis. Kopi Tarik"></label>${pilihKat("im-kat",MB.kat==="+"?"":MB.kat)}
    <label for="im-ket">Keterangan singkat (boleh kosong)<input id="im-ket" maxlength="120" autocomplete="off" value="${esc(MB.description)}" placeholder="mis. Kopi susu, dikocok berbusa"></label></section>
  <section class="card"><h3>Ukuran dan harga</h3>${MB.uk.map((u,n)=>`<div class="mn-dua"><label for="bu-${n}">Ukuran<input id="bu-${n}" maxlength="40" autocomplete="off" value="${esc(u[0])}"></label><label for="bh-${n}">Harga<input id="bh-${n}" inputmode="numeric" autocomplete="off" value="${esc(u[1])}" placeholder="mis. 18000"></label></div>`).join("")}
    ${MB.uk.length<8?`<button type="button" class="btn sm ghost" id="bu-tambah">Tambah baris ukuran</button>`:""}<p class="small muted">Harga yang kosong tidak ikut disimpan.</p>
    ${saklar(`id="im-opsi" aria-label="Pakai pilihan pesanan"`,MB.opsi,"Pakai pilihan pesanan","Pembeli memilih gula, es, atau extra")}</section>
  <button type="button" class="btn" id="im-tambah">Simpan dan tampilkan</button></section>`}
function ikatBaru(){const baca=()=>{G().galat="";Object.assign(MB,{name:$("im-nama").value,kat:$("im-kat").value,katBaru:$("im-kat-baru").value,description:$("im-ket").value,uk:MB.uk.map((u,n)=>[$("bu-"+n).value,$("bh-"+n).value])})};
  if(MB.kat==="+"){$("im-kat").value="+"}$("im-kat-baru").value=MB.katBaru;ikatKat("im-kat",baca);
  document.querySelectorAll("#app input").forEach(e=>e.addEventListener("input",baca));
  $("im-opsi").onclick=()=>{baca();MB.opsi=!MB.opsi;A.render()};
  const t=$("bu-tambah");if(t)t.onclick=()=>{baca();MB.uk.push(["",""]);A.render();$("bu-"+(MB.uk.length-1)).focus()};
  $("mb-foto").onclick=async()=>{try{const f=await ambilFoto();lepasFoto();fotoBaru=f;fotoUrl=URL.createObjectURL(f);baca();A.render()}catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))galat(A.errMsg(e))}};
  $("im-tambah").onclick=()=>{baca();const nama=MB.name.trim(),uk=MB.uk.map(u=>({name:u[0].trim(),price:digit(u[1])})).filter(u=>u.price!=="");
    if(!nama)return galat("Isi nama menunya.");if(!isiKat("im-kat"))return galat("Pilih kategorinya.");if(!uk.length)return galat("Isi harga minimal satu ukuran.");if(uk.some(u=>!u.name))return galat("Ada harga tanpa nama ukuran.");
    if(sibuk)return;const p={name:nama,category:isiKat("im-kat"),description:MB.description.trim(),has_options:MB.opsi,variants:uk.map(u=>({...u,price:Number(u.price)}))};$("im-tambah").disabled=true;
    kerja(async()=>{if(fotoBaru&&typeof fotoBaru!=="string")fotoBaru=await unggah(fotoBaru); // sudah terunggah = tidak diunggah dua kali
        try{return await A.rpc("pos_menu_tambah",{p:{...p,...(fotoBaru?{foto:fotoBaru}:{})}})}
        catch(e){if(terputus===nama&&/sudah ada/.test(e.message))return null; // sinyal putus sesudah server menyimpan: simpanan pertama sudah masuk
          terputus=A.putus(e)?nama:"";throw e}},
      `${nama} sudah tampil di menu.`,()=>{MB=kosong();terputus="";lepasFoto();mundur()})}}

/* ---------- Urutan ---------- */
let UR=null;
const susun=()=>{const m=new Map();for(const i of G().cat.items){const k=i.category||"Lainnya";m.has(k)||m.set(k,[]);m.get(k).push(i)}return [...m]};
const panah=(k,n,arah,mati,nama)=>`<button type="button" class="mn-ph" data-geser="${k}|${n}|${arah}" aria-label="${arah<0?"Naikkan":"Turunkan"} ${esc(nama)}"${mati?" disabled":""}>${ik(arah<0?"naik":"turun")}</button>`;
function vUrut(){UR=UR||susun();const tampil=UR.filter(([,x])=>!sistem(x[0]));
  return tampil.map(([k,x],a)=>`<section class="card at-kl"><div class="mn-ur jdl"><h2>${esc(k)}</h2>${tampil.length>1?panah(a,-1,-1,a===0,k)+panah(a,-1,1,a===tampil.length-1,k):""}</div>${x.map((i,n)=>`<div class="mn-ur">${gambar(i)}<b>${esc(i.name)}</b>${panah(a,n,-1,n===0,i.name)+panah(a,n,1,n===x.length-1,i.name)}</div>`).join("")}</section>`).join("")+`<button type="button" class="btn" id="ur-simpan">Simpan urutan</button>`}
function ikatUrut(){semua("[data-geser]",b=>{const [k,n,d]=b.dataset.geser.split("|").map(Number),tampil=UR.filter(([,x])=>!sistem(x[0])),lain=UR.filter(([,x])=>sistem(x[0])),l=n<0?tampil:tampil[k][1],p=n<0?k:n;[l[p],l[p+d]]=[l[p+d],l[p]];UR=[...tampil,...lain];
    A.render();const t=document.querySelector(`[data-geser="${n<0?`${k+d}|-1`:`${k}|${n+d}`}|${d}"]`);if(t&&!t.disabled)t.focus({preventScroll:true})});
  $("ur-simpan").onclick=()=>kerja(()=>A.rpc("pos_menu_urut",{p_ids:UR.flatMap(x=>x[1].map(i=>i.id))}),"Urutan disimpan.",()=>{UR=null;mundur()})}
const vQr=()=>{const u=new URL("../menu/",location.href).href;return `<section class="card" id="qr-menu"><p>Cetak dan tempel di meja.</p><div class="qr">${KasirKode.qrSvg(u)}</div><p class="small tengah-teks"><a href="../menu/" target="_blank" rel="noopener">${esc(u)}</a></p></section>`};

/* ---------- Sakelar antrean dan tutup pesanan online ---------- */
let SK=null,skMuat=false,skGalat="",TITIK=null;
async function muatSakelar(){if(skMuat)return;skMuat=true;skGalat="";
  try{const r=await A.rpc("pos_sakelar",{});if(!r||!r.antrean||!r.online)throw new Error("Status sakelar belum terbaca.");SK=r}catch(e){skGalat=A.errMsg(e)}
  if(G().sec==="antrean")try{TITIK=await A.rpc("antre_daftar",{})}catch(e){TITIK=null} // antre foto belum terpasang = barisnya tidak tampil
  skMuat=false;A.render(true)}
const belum=()=>{if(!SK&&!skGalat)setTimeout(muatSakelar,0);return skGalat?`<section class="card"><p class="err" role="alert">${esc(skGalat)}</p><button type="button" class="btn ghost" id="sk-ulang">Coba lagi</button></section>`:SK?"":A.kerangka(2)};
const ANTRE=[["antrean_minuman","Minuman di TV","Nomor yang dibuat dan siap diambil"],["antrean_online","Pesanan online","Pembeli melihat nomor dan sisa antrean di HP-nya"],["antrean_cetak","Cetak foto booth","Mati: di iPad pilih “Langsung dari iPad ini”"]];
const vAntrean=()=>belum()||`<section class="card at-kl mn-skl">${ANTRE.map(([k,j,t])=>saklar(`data-sakelar="${k}" aria-label="${j}"`,SK.antrean[k],j,t)).join("")}${(TITIK||[]).map(t=>saklar(`data-titik="${esc(t.id)}" aria-label="${esc(t.judul)}"`,t.aktif,esc(t.judul),"Tamu mengambil nomor untuk foto")).join("")}</section>`;
const jamBuka=t=>new Date(t).toLocaleString("id-ID",{weekday:"long",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Makassar"});
// "Besok" = pergantian hari toko 06.00 WITA; sesudah itu pesanan mengikuti buka shift seperti biasa.
const besok=()=>{const w=new Date(Date.now()+2*36e5);return new Date(Date.UTC(w.getUTCFullYear(),w.getUTCMonth(),w.getUTCDate()+1,6)-8*36e5).toISOString()};
const SEBAB={belum_buka:"Tutup dulu, karena belum ada shift yang buka.",terakhir:"Tutup, karena sudah dekat jam tutup toko.",libur:"Tutup, karena toko libur."};
function vOnline(){const b=belum();if(b)return b;const o=SK.online,s=o.kini&&o.kini.sebab;
  return `<section class="card" id="online-kartu"><h3>Pesanan online</h3>${o.ditutup?`<p role="status"><b>Kamu tutup.</b> ${o.sampai?`Buka lagi ${esc(jamBuka(o.sampai))}.`:"Buka lagi kalau kamu tekan tombolnya."}</p><button type="button" class="btn" data-online="buka">Buka pesanan online</button>
      <div class="cepat" role="group" aria-label="Kapan buka lagi">${[["nanti","Kubuka sendiri",!o.sampai],["jam","1 jam lagi",0],["besok","Besok",0]].map(([k,j,x])=>`<button type="button" data-online="${k}" aria-pressed="${!!x}">${j}</button>`).join("")}</div>
      <label for="ol-pesan">Pesan untuk pembeli (boleh kosong)<input id="ol-pesan" maxlength="80" autocomplete="off" value="${esc(o.pesan||"")}" placeholder="mis. Teh sedang diseduh ulang"></label><button type="button" class="btn sm ghost" data-online="pesan">Simpan pesan</button>`
    :`<p role="status">${s?esc(SEBAB[s]||"Sedang tutup."):"Sedang menerima pesanan."}</p><button type="button" class="btn lunas" data-online="tutup">Tutup pesanan online</button><p class="small muted">Pesanan yang sudah masuk tetap jalan.</p>`}</section>`}
async function setSakelar(fn,p,teks){if(sibuk)return;sibuk=true;
  try{const r=await A.rpc(fn,p);if(r&&r.online)SK=r;else await muatSakelar();A.toast(teks)}catch(e){A.toast(A.errMsg(e),"galat")}sibuk=false;A.render(true)}
function ikatSakelar(){const u=$("sk-ulang");if(u)u.onclick=()=>{skGalat="";muatSakelar();A.render()};
  semua("[data-sakelar]",b=>{const k=b.dataset.sakelar,n=!SK.antrean[k];setSakelar("pos_sakelar_set",{p_kunci:k,p_nyala:n},n?"Dinyalakan.":"Dimatikan.")});
  semua("[data-titik]",b=>{const t=TITIK.find(x=>x.id===b.dataset.titik);setSakelar("antre_atur",{p_id:t.id,p_aktif:!t.aktif,p_menit:null,p_maks:null,p_judul:null},t.aktif?"Dimatikan.":"Dinyalakan.")});
  semua("[data-online]",b=>{const m=b.dataset.online,o=SK.online,pesan=nilai("ol-pesan")||null,sampai={jam:()=>new Date(Date.now()+36e5).toISOString(),besok,pesan:()=>o.sampai}[m];
    setSakelar("pos_online_tutup_set",{p_tutup:m!=="buka",p_sampai:sampai?sampai():null,p_pesan:m==="buka"?null:pesan},m==="buka"?"Pesanan online dibuka.":m==="tutup"?"Pesanan online ditutup.":"Disimpan.")})}

const BAG={baru:"Menu baru",urut:"Atur urutan",opsi:"Pilihan pesanan",qr:"QR menu untuk meja"};
return {
  judul:()=>BAG[G().bag]||(item()||{}).name||"Menu",
  vMenu:c=>{const b=G().bag;if(b!=="urut")UR=null;return b==="baru"?vBaru():b==="urut"?vUrut():b==="opsi"?vOpsi(c):b==="qr"?vQr():b?vSatu():vDaftar(c)},
  vAntrean,vOnline,muat:()=>{SK=null;skGalat="";muatSakelar()},reset:()=>{SK=TITIK=UR=null;RW={id:null,data:null}},
  bind(){const s=G().sec,b=G().bag;if(s==="antrean"||s==="jam")ikatSakelar();if(s!=="menu"||!G().cat)return;
    semua("[data-bagian]",x=>pergi("menu",null,x.dataset.bagian));semua("[data-menu]",x=>pergi("menu",null,x.dataset.menu));
    const c=$("cari-atur");if(c){c.oninput=()=>{G().cari=c.value;saring()};saring()}
    if(b==="baru")ikatBaru();else if(b==="urut")ikatUrut();else if(b&&!BAG[b])ikatSatu()}};
};
