/* Tab Stok pemilik Kasir Tjap Dua Koi: sisa stok, belanja masuk, produksi bahan olahan, resep per menu (versi C),
   selisih hitung stok, dan hitung stok pemilik. Dimuat sesudah kasir.js, sebelum pemilik.js (yang memanggil
   window.KasirStok untuk tab "stok"). Semua lewat sb.rpc; semua teks dari server lewat esc(). */
(function(){
"use strict";
const A=window.KasirApp,S=A.S,esc=A.esc,rp=A.rp;
const $=id=>document.getElementById(id);
const digit=s=>String(s||"").replace(/\D/g,"");
const ribuan=d=>String(d||"").replace(/\B(?=(\d{3})+(?!\d))/g,".");
const acakHex=()=>{const b=new Uint8Array(8);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,"0")).join("")};
// Angka desimal ala Indonesia: koma, paling banyak 2 angka di belakang koma.
const fmt=n=>Number(n||0).toLocaleString("id-ID",{maximumFractionDigits:2});
const fmtTanda=n=>(Number(n)>0?"+":Number(n)<0?"−":"")+fmt(Math.abs(Number(n)));
const SATUAN={g:"g",ml:"ml",pcs:"pcs",porsi:"porsi"};
const sat=u=>SATUAN[u]||u||"";
// Ketikan desimal (koma atau titik) -> teks dengan koma; ke angka -> titik. Paling banyak 4 angka di belakang koma (harga per gram).
const desimal=v=>{let t=String(v||"").replace(/[^\d.,]/g,"").replace(/\./g,",");const i=t.indexOf(",");
  if(i>=0)t=t.slice(0,i+1)+t.slice(i+1).replace(/,/g,"").slice(0,4);return t.slice(0,12)};
const angkaOk=t=>/^\d+(,\d+)?$/.test(t||"");
const keAngka=t=>Number(String(t||"").replace(",","."));
const keTeks=t=>String(t||"").replace(",",".");
const rpTanda=n=>(n<0?"−":n>0?"+":"")+rp(Math.abs(n));
const SEKSI=[["sisa","Sisa stok"],["daftar","Daftar belanja"],["belanja","Belanja masuk"],["produksi","Produksi"],["resep","Resep"],["selisih","Selisih"],["hitung","Hitung"],["laporan","Laporan"]];
const hariIni=()=>new Date(Date.now()+2*36e5).toISOString().slice(0,10); // hari toko berganti jam 06.00 WITA
const geser=(s,n)=>{const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const tglJam=iso=>{const d=new Date(iso);if(isNaN(d))return "";
  return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false}).format(d).replace(".",":")};

const M0=()=>({bahan:"",jumlah:"",pakaiKemasan:true,harga:"",catatan:"",foto:null,fotoUrl:null,fotoPath:null,sibuk:false,pesan:""});
const R0=()=>({hasil:"",jumlah:"",inputs:[{bahan:"",qty:""}],catatan:"",sibuk:false,pesan:""});
const T0=()=>({sec:"sisa",st:null,cat:null,memuat:false,galat:"",hasil:"",edit:null,baru:{nama:"",unit:"g"},
  masuk:M0(),prod:R0(),resep:{vid:"",rows:null,tambah:{bahan:"",qty:""},rasa:"",yakin:null,sibuk:false,pesan:""},
  sel:{dari:"",sampai:"",data:null,memuat:false,galat:""},
  hit:{isi:{},foto:null,fotoUrl:null,fotoPath:null,sibuk:false,pesan:"",hasil:null},
  draf:null,utang:null,retur:null,drSibuk:false,drPesan:"",lok:null,daftar:null,promo:null,pin:{qty:"",dari:"gudang"},gud:"",setel:null,riw:{},pakai:null,lap:null,batch:{bahan:"",qty:"",dibuat:"",exp:""},uji:{bahan:"",qty:"",cat:""},csv:""});
let T=T0();
const segar=()=>{if(S.screen==="jual"&&S.tab==="stok")A.render(true)};
const bahanList=()=>(T.st&&T.st.ingredients)||[];
const bahan=id=>bahanList().find(b=>String(b.id)===String(id));
const aktif=()=>bahanList().filter(b=>b.active);
const opsiBahan=(pilih,daftar,kosong)=>`<option value="">${esc(kosong||"Pilih bahan")}</option>`+(daftar||aktif()).map(b=>
  `<option value="${esc(b.id)}"${String(b.id)===String(pilih)?" selected":""}>${esc(b.name)} (${esc(sat(b.unit))})</option>`).join("");

async function muat(){T.memuat=true;T.galat="";segar();
  try{[T.st,T.cat]=await Promise.all([A.rpc("pos_stock_status"),A.rpc("pos_catalog_all")])}
  catch(e){T.galat=A.errMsg(e)}
  await muatDraf();T.memuat=false;segar()}
// Draf terima barang (gelombang a). Bila SQL-nya belum dipasang, kartu draf tidak tampil.
async function muatDraf(){try{T.draf=await A.rpc("pos_stok_draf_list")}catch(e){T.draf=null}
  try{T.utang=await A.rpc("pos_stok_utang_list")}catch(e){T.utang=null}
  try{const L=await A.rpc("pos_stok_lokasi");T.lok={};L.forEach(x=>T.lok[x.id]=x)}catch(e){T.lok=null}
  try{T.daftar=await A.rpc("pos_stok_belanja")}catch(e){T.daftar=null}
  try{T.setel=await A.rpc("pos_stok_setelan_hitung",{p:{}})}catch(e){T.setel=null}
  try{T.lewat=await A.rpc("pos_stok_lewati",{p_hari:14})}catch(e){T.lewat=null}
  try{T.faktor=await A.rpc("pos_stok_faktor")}catch(e){T.faktor=null}}
const lok=id=>T.lok&&T.lok[id];
const JENIS={bahan:"Bahan",kemasan:"Kemasan",hadiah:"Hadiah",habis_pakai:"Habis pakai"};
async function muatStatus(){try{T.st=await A.rpc("pos_stock_status")}catch(e){T.galat=A.errMsg(e)}}
async function unggah(foto,awal){const path=`${S.user.id}/${awal}-${acakHex()}.jpg`;
  const {error}=await S.sb.storage.from("bukti").upload(path,foto,{contentType:"image/jpeg",upsert:false});
  if(error)throw error;return path}
async function ambilFoto(o){try{const x=await KasirFoto.ambil();const k=await KasirFoto.kecilkan(x);
    if(o.fotoUrl)URL.revokeObjectURL(o.fotoUrl);o.foto=k;o.fotoUrl=URL.createObjectURL(k);o.fotoPath=null;o.pesan="";A.render()}
  catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))A.toast(A.errMsg(e),"galat")}}

/* ---------- Sisa stok + atur bahan ---------- */
// Angka besar = hitungan yang dilihat di rak (bungkus, kaleng); gram kecil di bawahnya. "bungkus 80 g" cukup ditulis "bungkus".
function besar(b){const isi=Number(b.buy_qty),dasar=`${esc(fmt(b.level))} ${esc(sat(b.unit))}`;if(!b.buy_unit||!(isi>1))return dasar;
  return `${esc((Number(b.level)/isi).toLocaleString("id-ID",{maximumFractionDigits:1}))} ${esc(b.buy_unit.replace(/\s+\d.*$/,""))}<span class="small muted">${dasar}</span>`}
function keterangan(b){const l=lok(b.id);return [b.processed?"Bahan olahan":"",l&&l.etalase?"Etalase":"",b.in_recipe?"Dipakai di resep":"Belum dipakai di resep",b.last_count_at?`Dihitung ${tglJam(b.last_count_at)}`:"Belum pernah dihitung"].filter(Boolean).join(" · ")}
function vSisa(){const L=aktif(),tipis=L.filter(b=>b.low),mati=bahanList().filter(b=>!b.active);
  const baris=b=>`<button type="button" class="stok-baris nota-baris${b.low?" tipis":""}" data-edit="${esc(b.id)}" aria-label="Atur ${esc(b.name)}">
    ${A.gambarBarang(b.name)}<span class="nama">${esc(b.name)}${b.low?` <span class="lencana merah">menipis</span>`:""}</span>
    <b>${besar(b)}</b></button>${String(T.edit)===String(b.id)?vEdit(b):""}`;
  return `${tipis.length?`<section class="card peringatan" role="alert" id="stok-tipis"><h2>Stok menipis</h2>${tipis.map(b=>
      `<p class="warn">${esc(b.name)}: sisa ${esc(fmt(b.level))} ${esc(sat(b.unit))} (batas ${esc(fmt(b.min_qty))})</p>`).join("")}</section>`:""}
  ${(T.lewat||[]).length?`<section class="card peringatan" role="alert" id="stok-lewati"><h2>Dilewati kru saat buka (14 hari)</h2>${T.lewat.map(x=>
      `<p class="warn">${esc(x.bahan)}: ${esc(x.alasan)}${x.catatan?` (${esc(x.catatan)})`:""} · ${esc(x.oleh)}, ${esc(tglJam(x.at))}</p>`).join("")}</section>`:""}
  ${T.st&&!T.st.required?`<section class="card">${A.tanya(`Belum ada resep. Stok belum berkurang sendiri.`,`Atur di bagian Resep. Sesudah itu stok berkurang tiap menu terjual, dan kasir wajib hitung stok saat tutup toko.`)}</section>`:""}
  <section class="card" id="stok-sisa"><h3>Sisa stok</h3>${L.length?L.map(baris).join(""):`<p class="muted">Belum ada bahan.</p>`}</section>
  ${mati.length?`<section class="card"><details><summary>${esc(mati.length)} bahan nonaktif</summary>${mati.map(baris).join("")}</details></section>`:""}
  <section class="card"><h3>Bahan baru</h3>
    <label for="bb-nama">Nama bahan<input id="bb-nama" autocomplete="off" value="${esc(T.baru.nama)}"></label>
    <label for="bb-unit">Satuan dasar<select id="bb-unit">${["g","ml","pcs","porsi"].map(u=>`<option value="${u}"${T.baru.unit===u?" selected":""}>${u}</option>`).join("")}</select></label>
    <button type="button" class="btn" id="bb-tambah">Tambah bahan</button></section>`}
function vEdit(b){return `<div class="card" id="stok-edit" data-draf="${esc(b.id)}"><h3>Atur ${esc(b.name)}</h3><p class="small muted">${esc(keterangan(b))}</p>
  <label for="ed-nama">Nama bahan<input id="ed-nama" maxlength="80" autocomplete="off" value="${esc(b.name)}"></label>
  <label for="ed-min">Batas menipis (${esc(sat(b.unit))})<input id="ed-min" inputmode="decimal" autocomplete="off" value="${esc(fmt(b.min_qty).replace(/\./g,""))}"></label>
  <label for="ed-harga">Harga per ${esc(sat(b.unit))} (Rp, sudah termasuk buffer)<input id="ed-harga" inputmode="decimal" autocomplete="off" value="${esc(String(Number(b.cost_per_unit)).replace(".",","))}"></label>
  <div class="aksi2"><label for="ed-kemasan">Kemasan belanja<input id="ed-kemasan" autocomplete="off" placeholder="mis. kaleng" value="${esc(b.buy_unit)}"></label>
  <label for="ed-isi">Isi kemasan (${esc(sat(b.unit))})<input id="ed-isi" inputmode="decimal" autocomplete="off" value="${esc(String(Number(b.buy_qty)).replace(".",","))}"></label></div>
  <div class="aksi2"><button type="button" class="btn" id="ed-simpan">Simpan</button>
  <button type="button" class="btn ghost" id="ed-aktif" data-aktif="${b.active?"0":"1"}">${b.active?"Nonaktifkan":"Aktifkan"}</button></div>${vLokasi(b)}</div>`}
function vLokasi(b){const l=lok(b.id);if(!l)return "";const P=T.pin;
  return `<h4>Jenis &amp; tempat</h4><div class="aksi2"><label for="ed-jenis">Jenis<select id="ed-jenis">${Object.entries(JENIS).map(([k,v])=>`<option value="${k}"${l.jenis===k?" selected":""}>${v}</option>`).join("")}</select></label>
    <label class="cek"><input type="checkbox" id="ed-etalase"${l.etalase?" checked":""}> Makanan siap jual di etalase</label></div>
    <button type="button" class="btn sm ghost" id="ed-jenis-simpan">Simpan jenis</button>
    <p class="small">Karavan <b>${esc(fmt(l.karavan))} ${esc(sat(b.unit))}</b> · Gudang <b>${esc(fmt(l.gudang))} ${esc(sat(b.unit))}</b></p>
    <div class="aksi2"><label for="pin-qty">Pindah (${esc(sat(b.unit))})<input id="pin-qty" inputmode="decimal" autocomplete="off" value="${esc(P.qty)}"></label>
    <label for="pin-dari">Arah<select id="pin-dari"><option value="gudang"${P.dari==="gudang"?" selected":""}>Gudang → karavan</option><option value="karavan"${P.dari==="karavan"?" selected":""}>Karavan → gudang</option></select></label></div>
    <button type="button" class="btn sm ghost" id="pin-kirim">Pindahkan</button>
    <label for="gud-hitung">Hitung gudang (${esc(sat(b.unit))}, angka pasti)<input id="gud-hitung" inputmode="decimal" autocomplete="off" value="${esc(T.gud)}"></label>
    <button type="button" class="btn sm ghost" id="gud-kirim">Simpan hitung gudang</button>${vHitungBahan(b)}${vRiwayat(b)}`}
const KIND={masuk:"masuk",jual:"terjual",produksi_masuk:"hasil produksi",produksi_keluar:"dipakai produksi",hitung:"hitung",koreksi:"koreksi",batal:"batal nota",waste:"waste"};
function vHitungBahan(b){if(!T.setel)return "";return `<h4>Hitung kru</h4><div class="aksi2"><label class="cek"><input type="checkbox" id="ed-kunci"${(lok(b.id)||{}).kunci?" checked":""}> Ditimbang kru saat buka toko</label>
    <label for="ed-urut">Urutan hitung (kecil = duluan)<input id="ed-urut" inputmode="numeric" autocomplete="off" value="${esc((lok(b.id)||{}).urut==null?"":String(lok(b.id).urut))}"></label></div>
    <button type="button" class="btn sm ghost" id="ed-hitung-simpan">Simpan setelan hitung</button>`}
function vRiwayat(b){return `<div id="ed-riwayat" data-unit="${esc(b.unit)}">${isiRiwayat(b)}</div>`}
function isiRiwayat(b){const R=T.riw[b.id];if(!R)return "";return `<details><summary>Riwayat gerak</summary><ul>${R.map(m=>`<li><span class="small muted">${esc(tglJam(m.at))}</span> ${esc(KIND[m.kind]||m.kind)} <b>${esc(fmtTanda(m.qty))} ${esc(sat(b.unit))}</b>${m.lokasi&&m.lokasi!=="karavan"?` · ${esc(m.lokasi)}`:""}${m.note?` · <span class="small">${esc(m.note)}</span>`:""}${m.source==="claude"?` <span class="lencana abu">Claude</span>`:""}</li>`).join("")||"<li>Belum ada.</li>"}</ul></details>`}
async function aksiStok(fn,args,teks){T.galat="";try{await A.rpc(fn,args);await Promise.all([muatStatus(),muatDraf()]);A.toast(teks)}catch(e){T.galat=A.errMsg(e)}A.render()}
/* riwayat diisi di tempatnya saja: gambar ulang penuh menghapus isian yang sedang diketik pemilik */
function bindLokasi(){const id=Number(T.edit),P=T.pin;
  if(T.riw[id]===undefined){T.riw[id]=null;A.rpc("pos_stok_riwayat",{p_ing:id,p_limit:30}).then(x=>{T.riw[id]=x;const el=$("ed-riwayat");if(el&&Number(T.edit)===id)el.innerHTML=isiRiwayat({id,unit:el.dataset.unit})},()=>{})}
  const hs=$("ed-hitung-simpan");if(hs)hs.onclick=()=>{const u=digit($("ed-urut").value).slice(0,4);
    aksiStok("pos_stok_setelan_hitung",{p:{bahan:{id,kunci:$("ed-kunci").checked,urut:u}}},"Setelan hitung tersimpan.")};
  const js=$("ed-jenis-simpan");if(js)js.onclick=()=>aksiStok("pos_stok_jenis_set",{p_ing:id,p_jenis:$("ed-jenis").value,p_etalase:$("ed-etalase").checked},"Jenis tersimpan.");
  const pq=$("pin-qty");if(pq)pq.oninput=()=>{P.qty=desimal(pq.value);pq.value=P.qty};
  const pd=$("pin-dari");if(pd)pd.onchange=()=>{P.dari=pd.value};
  const pk=$("pin-kirim");if(pk)pk.onclick=()=>{if(!angkaOk(P.qty)||keAngka(P.qty)<=0){T.galat="Isi jumlah pindah.";A.render();return}
    const ke=P.dari==="gudang"?"karavan":"gudang";aksiStok("pos_stok_pindah",{p_ing:id,p_qty:keTeks(P.qty),p_dari:P.dari,p_ke:ke},"Stok dipindah.").then(()=>{if(!T.galat)P.qty=""})};
  const gh=$("gud-hitung");if(gh)gh.oninput=()=>{T.gud=desimal(gh.value);gh.value=T.gud};
  const gk=$("gud-kirim");if(gk)gk.onclick=()=>{if(!angkaOk(T.gud)){T.galat="Isi hitungan gudang.";A.render();return}
    aksiStok("pos_stok_hitung_gudang",{p_items:[{ingredient_id:id,counted:keTeks(T.gud)}]},"Hitung gudang tersimpan.").then(()=>{if(!T.galat)T.gud=""})}}
/* ---------- Laporan stok pemilik (gelombang e): nilai, harga & margin, perkiraan, batch, uji resep, tren, rekap, CSV, label ---------- */
async function muatLaporan(){const L={};const c=async(k,fn,a)=>{try{L[k]=await A.rpc(fn,a)}catch(e){L[k]=null}};
  await Promise.all([c("nilai","pos_stok_nilai"),c("harga","pos_stok_peringatan_harga"),c("kira","pos_stok_perkiraan"),c("batch","pos_stok_batch_list"),
    c("tren","pos_stok_tren_waste",{p_bulan:6}),c("rekap","pos_stok_rekap_belanja",{p_bulan:hariIni()})]);T.lap=L;segar()}
const daftarRp=o=>Object.entries(o||{}).map(([k,v])=>`<div class="rg"><span>${esc(JENIS[k]||k)}</span><span>${rp(v)}</span></div>`).join("");
function vLaporan(){const L=T.lap;if(!L)return A.kerangka(4);const B=T.batch,U=T.uji;
  const nilai=L.nilai?`<section class="card"><h3>Nilai stok · ${rp(L.nilai.total)}</h3>${daftarRp(L.nilai.per_tempat)}${daftarRp(L.nilai.per_jenis)}</section>`:"";
  const harga=L.harga&&(L.harga.harga_naik.length||L.harga.margin.length)?`<section class="card peringatan"><h3>Perlu dicek</h3>
    ${L.harga.harga_naik.map(x=>`<p class="warn">${esc(x.nama)} naik ${esc(fmt(x.naik_persen))}% di ${esc(x.toko)} (${rp(x.lama)} → ${rp(x.baru)} per satuan)</p>`).join("")}
    ${L.harga.margin.map(x=>`<p class="warn">${esc(x.menu)}: HPP ${rp(x.hpp)} = ${esc(fmt(x.persen))}% dari harga ${rp(x.harga)}. Patokan margin 65%: minimal ${rp(x.harga_minimal)}.</p>`).join("")}</section>`:"";
  const kira=L.kira&&L.kira.length?`<section class="card"><h3>Perkiraan 7 hari</h3>${L.kira.map(x=>`<div class="rg"><span>${esc(x.nama)}${x.olahan?" (racik "+esc(fmt(x.per_hari))+"/hari)":""}</span><span>butuh ${esc(fmt(x.butuh_7_hari))} ${esc(sat(x.satuan))}${Number(x.kurang)?` · kurang <b>${esc(fmt(x.kurang))}</b>`:""}</span></div>`).join("")}</section>`:"";
  const batch=`<section class="card"><h3>Batch &amp; kedaluwarsa</h3>${(L.batch||[]).map(x=>`<div class="stok-baris${x.segera?" tipis":""}"><span class="nama">${esc(x.nama)} · ${esc(fmt(x.qty))} ${esc(sat(x.satuan))}<span class="small muted"> · dibuat ${esc(x.dibuat)} · ${x.lewat?"LEWAT ":""}kedaluwarsa ${esc(x.kedaluwarsa)}</span></span>
      <span><button type="button" class="btn sm ghost" data-label="${x.id}">Label</button> <button type="button" class="btn sm ghost" data-habis="${x.id}">Habis</button></span></div>`).join("")||`<p class="muted">Belum ada batch.</p>`}
    <div class="aksi2"><label for="bt-bahan">Bahan<select id="bt-bahan">${opsiBahan(B.bahan)}</select></label><label for="bt-qty">Jumlah<input id="bt-qty" inputmode="decimal" autocomplete="off" value="${esc(B.qty)}"></label></div>
    <div class="aksi2"><label for="bt-dibuat">Dibuat<input id="bt-dibuat" type="date" value="${esc(B.dibuat||hariIni())}"></label><label for="bt-exp">Kedaluwarsa<input id="bt-exp" type="date" value="${esc(B.exp)}"></label></div>
    <button type="button" class="btn sm" id="bt-simpan">Catat batch</button></section>`;
  const uji=`<section class="card"><h3>Uji resep (R&amp;D)</h3>${A.tanya(``,`Bahan untuk mencoba resep baru dicatat di sini, supaya tidak terhitung sebagai selisih.`)}
    <div class="aksi2"><label for="uj-bahan">Bahan<select id="uj-bahan">${opsiBahan(U.bahan)}</select></label><label for="uj-qty">Jumlah<input id="uj-qty" inputmode="decimal" autocomplete="off" value="${esc(U.qty)}"></label></div>
    <label for="uj-cat">Resep yang diuji<input id="uj-cat" maxlength="200" autocomplete="off" value="${esc(U.cat)}"></label><button type="button" class="btn sm" id="uj-simpan">Catat uji</button></section>`;
  const tren=L.tren&&L.tren.length?`<section class="card"><h3>Waste per bulan</h3>${L.tren.map(x=>`<div class="rg"><span>${esc(x.bulan)}</span><span>${rp(x.waste)}${x.persen!=null?` (${esc(fmt(x.persen))}%)`:""}${x.uji?` · uji ${rp(x.uji)}`:""}</span></div>`).join("")}</section>`:"";
  const rekap=L.rekap?`<section class="card"><h3>Belanja bulan ini · ${rp(L.rekap.total)}</h3>${Object.entries(L.rekap.per_toko).map(([k,v])=>`<div class="rg"><span>${esc(k)}</span><span>${rp(v)}</span></div>`).join("")}${daftarRp(L.rekap.per_jenis)}${L.rekap.retur?`<div class="rg"><span>Retur</span><span>${rp(-L.rekap.retur)}</span></div>`:""}</section>`:"";
  const csv=`<section class="card"><h3>Excel / CSV</h3><div class="aksi2"><button type="button" class="btn sm ghost" id="csv-stok">Unduh stok (CSV)</button><button type="button" class="btn sm ghost" id="csv-menu">Unduh menu (CSV)</button></div>
    <label for="csv-isi">Tempel daftar stok masuk<textarea id="csv-isi" rows="4" placeholder="nama bahan;jumlah;satuan;harga">${esc(T.csv)}</textarea></label>${A.tanya(`Satu baris satu bahan.`,`Urutannya: nama bahan;jumlah;satuan;harga. Hasilnya jadi draf di Belanja masuk.`)}
    <button type="button" class="btn sm" id="csv-impor">Jadikan draf</button></section>`;
  return harga+nilai+kira+batch+uji+tren+rekap+csv}
const unduh=(nama,baris)=>{const t="\ufeff"+baris.map(r=>r.map(x=>{const v=String(x==null?"":x);return /[";\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v}).join(";")).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download=nama;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
function cetakLabel(x){const w=window.open("","label","width=320,height=320");if(!w){A.toast("Izinkan pop-up untuk mencetak label.");return}
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Label</title><style>@page{size:58mm auto;margin:2mm}body{font:600 13px system-ui;margin:0}b{font-size:16px}</style><b>${esc(x.nama)}</b><br>Dibuat: ${esc(x.dibuat)}<br>Pakai sebelum: <b>${esc(x.kedaluwarsa)}</b><br>${esc(fmt(x.qty))} ${esc(sat(x.satuan))}`);
  w.document.close();w.focus();w.print()}
function bindLaporan(){const L=T.lap;if(!L)return;const B=T.batch,U=T.uji;
  document.querySelectorAll("[data-habis]").forEach(b=>b.onclick=()=>aksiLap("pos_stok_batch_habis",{p_id:Number(b.dataset.habis)},"Batch ditandai habis."));
  document.querySelectorAll("[data-label]").forEach(b=>b.onclick=()=>{const x=(L.batch||[]).find(y=>String(y.id)===b.dataset.label);if(x)cetakLabel(x)});
  const set=(id,o,k,f)=>{const e=$(id);if(e)e[e.tagName==="SELECT"||e.type==="date"?"onchange":"oninput"]=()=>{o[k]=f?f(e.value):e.value;if(f)e.value=o[k]}};
  set("bt-bahan",B,"bahan");set("bt-qty",B,"qty",desimal);set("bt-dibuat",B,"dibuat");set("bt-exp",B,"exp");
  set("uj-bahan",U,"bahan");set("uj-qty",U,"qty",desimal);set("uj-cat",U,"cat");
  const bs=$("bt-simpan");if(bs)bs.onclick=()=>{if(!B.bahan||!angkaOk(B.qty)||!B.exp){T.galat="Isi bahan, jumlah, dan kedaluwarsa.";A.render();return}
    aksiLap("pos_stok_batch_tambah",{p_ing:Number(B.bahan),p_qty:keTeks(B.qty),p_dibuat:B.dibuat||hariIni(),p_kedaluwarsa:B.exp,p_catatan:null},"Batch tercatat.").then(()=>{if(!T.galat)T.batch={bahan:"",qty:"",dibuat:"",exp:""}})};
  const us=$("uj-simpan");if(us)us.onclick=()=>{if(!U.bahan||!angkaOk(U.qty)){T.galat="Isi bahan dan jumlah uji.";A.render();return}
    aksiLap("pos_stok_uji",{p_items:[{ingredient_id:Number(U.bahan),qty:keTeks(U.qty)}],p_catatan:U.cat.trim()},"Uji resep tercatat.").then(()=>{if(!T.galat)T.uji={bahan:"",qty:"",cat:""}})};
  const cs=$("csv-stok");if(cs)cs.onclick=()=>unduh(`stok-${hariIni()}.csv`,[["nama","satuan","sisa","karavan","gudang","batas menipis","jenis"],...bahanList().map(b=>{const l=lok(b.id)||{};return [b.name,b.unit,b.level,l.karavan,l.gudang,b.min_qty,l.jenis]})]);
  const cm=$("csv-menu");if(cm)cm.onclick=()=>unduh(`menu-${hariIni()}.csv`,[["menu","ukuran","harga"],...((T.cat&&T.cat.items)||[]).flatMap(i=>i.variants.map(v=>[i.name,v.name,v.price]))]);
  const ci=$("csv-isi");if(ci)ci.oninput=()=>{T.csv=ci.value};
  const cx=$("csv-impor");if(cx)cx.onclick=()=>{const baris=[];let salah=0;
    for(const t of T.csv.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){const [nama,jml,satu,hrg]=t.split(/[;,\t]/).map(x=>(x||"").trim());
      const b=bahanList().find(x=>x.name.toLowerCase()===String(nama).toLowerCase()),n=keAngka(desimal(jml));
      if(!nama||!(n>0)){salah++;continue}
      const y={jumlah_kemasan:1,isi_per_kemasan:keTeks(desimal(jml))};if(b)y.bahan_id=b.id;else{y.nama_baru=nama;y.satuan=["g","ml","pcs","porsi"].includes(satu)?satu:"g"}
      const h=digit(hrg);if(h)y.harga_total=Number(h);baris.push(y)}
    if(!baris.length){T.galat="Tidak ada baris yang bisa dibaca.";A.render();return}
    aksiLap("pos_stok_draf_tambah",{p:{toko:"Impor CSV",tanggal:hariIni(),baris}},`Draf impor dibuat (${baris.length} baris${salah?`, ${salah} dilewati`:""}). Cek di Belanja masuk.`).then(()=>{if(!T.galat)T.csv=""})}}
async function aksiLap(fn,args,teks){T.galat="";try{await A.rpc(fn,args);A.toast(teks);await Promise.all([muatLaporan(),muatDraf(),muatStatus()])}catch(e){T.galat=A.errMsg(e)}A.render()}
/* ---------- Daftar belanja per toko (saran 1, 18, 20, 21) ---------- */
function vDaftar(){const D=T.daftar;if(!D)return `<section class="card"><p class="muted">Daftar belanja belum tersedia.</p></section>`;
  if(!D.length)return `<section class="card" id="stok-daftar"><h3>Daftar belanja</h3>${vFaktor()}<div class="kosong-gambar">${A.gbr("beres")}<p class="kabar-judul">Semua stok aman.</p></div></section>`;
  return `<section class="card" id="stok-daftar"><h3>Daftar belanja</h3>${A.tanya(``,`Berisi bahan di bawah batas menipis atau yang cukup kurang dari 2 hari. Jumlah beli sudah dikurangi yang sedang dipesan.`)}${vFaktor()}
    ${D.map((g,i)=>`<div class="draf"><div class="head"><h4>${esc(g.toko)}</h4>${g.wa?`<a class="btn sm ghost" href="https://wa.me/${esc(String(g.wa).replace(/\D/g,"").replace(/^0/,"62"))}?text=${encodeURIComponent(teksPesan(g))}" target="_blank" rel="noopener">Pesan lewat WA</a>`:""}</div>
      <ul>${g.barang.map(x=>`<li><b>${esc(x.nama)}</b>: sisa ${esc(fmt(x.sisa))} ${esc(sat(x.satuan))}${x.hari!=null?` (±${esc(fmt(x.hari))} hari)`:""}
        ${x.beli?` → beli <b>${esc(fmt(x.beli))} ${esc(x.kemasan||"")}</b>`:" → cukup, sudah dipesan"}${Number(x.dipesan)?` · dipesan ${esc(fmt(x.dipesan))} ${esc(sat(x.satuan))}`:""}
        ${x.terakhir?`<br><span class="small muted">terakhir ${esc(x.terakhir.toko)} ${esc(x.terakhir.tanggal)}: ${esc(rp(x.terakhir.per_satuan))}/${esc(sat(x.satuan))}</span>`:""}</li>`).join("")}</ul>
      <button type="button" class="btn sm ghost" data-salin="${i}">Salin daftar</button></div>`).join("")}</section>`}
const teksPesan=g=>"Halo, mau pesan:\n"+g.barang.filter(x=>x.beli).map(x=>`- ${x.nama} ${fmt(x.beli)} ${x.kemasan||""}`).join("\n");
function vFaktor(){if(T.faktor==null)return "";return `<div class="aksi2"><label for="fk-isi">Batas menipis Kamis–Sabtu (× biasa)<input id="fk-isi" inputmode="decimal" autocomplete="off" value="${esc(fmt(T.faktor))}"></label><button type="button" class="btn sm ghost" id="fk-simpan">Simpan</button></div>`}
function bindDaftar(){const fk=$("fk-simpan");if(fk)fk.onclick=()=>{const v=desimal($("fk-isi").value);if(!angkaOk(v)){T.galat="Isi angka 1–3.";A.render();return}
    aksiStok("pos_stok_faktor_set",{p_faktor:keTeks(v)},"Batas akhir pekan tersimpan.")};document.querySelectorAll("[data-salin]").forEach(b=>b.onclick=async()=>{const g=T.daftar[Number(b.dataset.salin)];
  try{await navigator.clipboard.writeText(teksPesan(g));A.toast("Daftar disalin.")}catch(e){A.toast("Gagal menyalin.")}})}
async function simpanBahan(p,teks){T.galat="";
  try{await A.rpc("pos_ingredient_save",{p});await muatStatus();A.toast(teks||"Tersimpan.")}
  catch(e){T.galat=A.errMsg(e)}
  A.render()}
function bindSisa(){
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{T.edit=String(T.edit)===b.dataset.edit?null:b.dataset.edit;T.pin.qty="";T.gud="";A.render()});
  const n=$("bb-nama");if(n)n.oninput=()=>{T.baru.nama=n.value};
  const u=$("bb-unit");if(u)u.onchange=()=>{T.baru.unit=u.value};
  const t=$("bb-tambah");if(t)t.onclick=()=>{if(!T.baru.nama.trim()){T.galat="Isi nama bahan.";A.render();return}
    const p={name:T.baru.nama.trim(),unit:T.baru.unit};T.baru={nama:"",unit:"g"};simpanBahan(p,"Bahan ditambah.")};
  const s=$("ed-simpan");if(s)s.onclick=()=>{const v=id=>desimal($(id).value);
    const min=v("ed-min"),hrg=v("ed-harga"),isi=v("ed-isi");
    if(![min,hrg,isi].every(angkaOk)||keAngka(isi)<=0){T.galat="Isi angka yang benar (isi kemasan lebih dari 0).";A.render();return}
    const nama=$("ed-nama").value.trim();if(!nama){T.galat="Isi nama bahan.";A.render();return}
    simpanBahan({id:Number(T.edit),name:nama,min_qty:keTeks(min),cost_per_unit:keTeks(hrg),buy_qty:keTeks(isi),buy_unit:$("ed-kemasan").value.trim()},"Bahan tersimpan.")};
  const a=$("ed-aktif");if(a)a.onclick=()=>simpanBahan({id:Number(T.edit),active:a.dataset.aktif==="1"});
  if(T.edit)bindLokasi()}

/* ---------- Belanja masuk ---------- */
const pakaiKemasan=b=>!!b&&!!b.buy_unit&&Number(b.buy_qty)!==1;
function jumlahDasar(){const m=T.masuk,b=bahan(m.bahan);if(!b||!angkaOk(m.jumlah))return 0;
  return keAngka(m.jumlah)*(m.pakaiKemasan&&pakaiKemasan(b)?Number(b.buy_qty):1)}
const bisaMasuk=()=>!T.masuk.sibuk&&!!bahan(T.masuk.bahan)&&jumlahDasar()>0;
function teksKonversi(){const m=T.masuk,b=bahan(m.bahan);if(!b)return "";const n=jumlahDasar();if(!n)return "";
  return `= ${fmt(n)} ${sat(b.unit)} · sisa jadi ${fmt(Number(b.level)+n)} ${sat(b.unit)}`}
function vBelanja(){const m=T.masuk,b=bahan(m.bahan),kem=pakaiKemasan(b);
  return vDraf()+`<section class="card" id="stok-belanja"><h3>Belanja masuk</h3>
    <p class="small muted">Hanya pemilik (atau Claude lewat chat) yang mencatat belanja.</p>
    <label for="bm-bahan">Bahan<select id="bm-bahan">${opsiBahan(m.bahan)}</select></label>
    ${kem?`<div class="metode" role="group" aria-label="Satuan jumlah"><button type="button" data-bm-sat="1" aria-pressed="${m.pakaiKemasan}">${esc(b.buy_unit)} (${esc(fmt(b.buy_qty))} ${esc(sat(b.unit))})</button>
      <button type="button" data-bm-sat="0" aria-pressed="${!m.pakaiKemasan}">${esc(sat(b.unit))}</button></div>`:""}
    <label for="bm-jumlah">Jumlah${b?` (${esc(kem&&m.pakaiKemasan?b.buy_unit:sat(b.unit))})`:""}<input id="bm-jumlah" inputmode="decimal" autocomplete="off" value="${esc(m.jumlah)}"></label>
    <p class="small muted" id="bm-konversi">${esc(teksKonversi())}</p>
    <label for="bm-harga">Harga dibayar (Rp, opsional)<input id="bm-harga" inputmode="numeric" autocomplete="off" value="${esc(ribuan(m.harga))}"></label>
    <label for="bm-catatan">Catatan (opsional)<input id="bm-catatan" maxlength="200" autocomplete="off" placeholder="mis. toko tempat beli" value="${esc(m.catatan)}"></label>
    <div class="fotobox"><button type="button" class="btn ghost" id="bm-foto"${m.sibuk?" disabled":""}>${m.foto?"Ganti foto nota belanja":"Foto nota belanja (opsional)"}</button>
    ${m.fotoUrl?`<img class="prat" src="${esc(m.fotoUrl)}" alt="Pratinjau foto nota belanja">${m.fotoPath?`<span class="small muted">Nota yang sama dipakai untuk bahan berikutnya.</span>`:""}`:""}</div>
    <p class="err" id="bm-pesan" role="alert">${esc(m.pesan)}</p>
    <button type="button" class="btn" id="bm-kirim"${bisaMasuk()?"":" disabled"}>Catat belanja</button></section>`}
/* ---------- Draf terima barang dari Claude: setujui / ubah bahan / tolak ---------- */
const namaBaris=x=>x.bahan_id?((bahan(x.bahan_id)||{}).name||"Bahan #"+x.bahan_id):x.nama_baru;
function vDraf(){const D=T.draf;if(!D)return "";const L=(D.draf||[]).filter(d=>d.status==="draf"||d.status==="dipesan"),selesai=(D.draf||[]).filter(d=>d.status==="disetujui");
  const cara=`<div class="metode" role="group" aria-label="Cara hitung harga per satuan"><button type="button" data-hpp="rata" aria-pressed="${D.hpp_cara!=="terakhir"}">Rata-rata</button><button type="button" data-hpp="terakhir" aria-pressed="${D.hpp_cara==="terakhir"}">Harga terakhir</button></div>`;
  const kartu=d=>`<div class="draf" data-draf="${d.id}"><div class="head"><h4>${esc(d.toko)} · ${esc(d.tanggal)}</h4><span class="small muted">${d.status==="dipesan"?`dipesan${d.perkiraan_tiba?" · tiba "+esc(d.perkiraan_tiba):""}`:d.source==="claude"?"dari Claude":"dari pemilik"}${d.bayar==="utang"?` · utang${d.jatuh_tempo?" s/d "+esc(d.jatuh_tempo):""}`:""}</span></div>
    ${d.catatan?`<p class="small muted">${esc(d.catatan)}</p>`:""}
    <ul>${d.baris.map((x,i)=>`<li><b>${esc(namaBaris(x))}</b>${x.bahan_id?"":` <span class="small muted">(bahan baru, ${esc(sat(x.satuan))})</span>`}${x.merek?` · ${esc(x.merek)}`:""}<br>
      <span class="small">${esc(fmt(x.jumlah_kemasan))} ${esc(x.kemasan||"kemasan")} × ${esc(fmt(x.isi_per_kemasan))} ${esc(sat(x.satuan))} = <b>${esc(fmt(x.jumlah_kemasan*x.isi_per_kemasan))} ${esc(sat(x.satuan))}</b>${x.harga_total!=null?` · ${esc(rp(x.harga_total))}`:""}</span>
      ${x.bahan_id?"":`<label class="small">Sama dengan bahan yang sudah ada?<select data-dr-sama="${i}">${opsiBahan("",aktif().filter(b=>b.unit===x.satuan),"Tidak, buat bahan baru")}</select></label>`}</li>`).join("")}</ul>
    <div class="aksi">${d.status==="dipesan"?`<button type="button" class="btn ghost" data-dr-tiba${T.drSibuk?" disabled":""}>Barang tiba (cek jumlah dulu)</button>`:""}<button type="button" class="btn" data-dr-ok${T.drSibuk?" disabled":""}>Setujui, masukkan ke stok</button><button type="button" class="btn ghost" data-dr-tolak${T.drSibuk?" disabled":""}>Tolak</button></div></div>`;
  return `<section class="card" id="stok-draf"><h3>Draf terima barang</h3>
    ${A.tanya(`${A.gbr("masuk")}Stok berubah setelah kamu setujui.`,`Kirim foto nota ke Claude di chat, drafnya muncul di sini. Harga per satuan ditambah cadangan 8%.`)}${cara}
    ${L.length?L.map(kartu).join(""):`<p class="muted">Tidak ada draf menunggu.</p>`}
    ${vUtang()}${vRetur(selesai)}
    <p class="err" role="alert" id="dr-pesan">${esc(T.drPesan)}</p></section>`}
function vUtang(){const U=T.utang;if(!U||!(U.baris||[]).length)return "";
  return `<h4>Utang ke pemasok · ${esc(rp(U.total))}</h4><ul>${U.baris.map(u=>`<li>${esc(u.toko)} · ${esc(u.tanggal)}: <b>${esc(rp(u.sisa))}</b>${u.jatuh_tempo?` · jatuh tempo ${esc(u.jatuh_tempo)}`:""}${u.lewat?` <span class="warn">lewat</span>`:""}
    <button type="button" class="btn sm ghost" data-lunas="${u.id}"${T.drSibuk?" disabled":""}>Tandai lunas</button></li>`).join("")}</ul>`}
const R1=()=>({id:"",bahan:"",qty:"",nilai:"",alasan:""});
function vRetur(selesai){if(!selesai.length)return "";const R=T.retur||(T.retur=R1()),d=selesai.find(x=>String(x.id)===R.id);
  const bisa=d&&R.bahan&&angkaOk(R.qty)&&keAngka(R.qty)>0&&R.alasan.trim().length>=3;
  return `<details${R.id?" open":""}><summary>Retur ke pemasok</summary>
    <label for="rt-draf">Belanja<select id="rt-draf"><option value="">Pilih belanja</option>${selesai.map(x=>`<option value="${x.id}"${String(x.id)===R.id?" selected":""}>${esc(x.toko)} · ${esc(x.tanggal)}</option>`).join("")}</select></label>
    ${d?`<label for="rt-bahan">Bahan<select id="rt-bahan"><option value="">Pilih bahan</option>${d.baris.filter(x=>x.bahan_id).map(x=>`<option value="${x.bahan_id}"${String(x.bahan_id)===R.bahan?" selected":""}>${esc(namaBaris(x))}</option>`).join("")}</select></label>
    <label for="rt-qty">Jumlah dikembalikan (${esc(sat((bahan(R.bahan)||{}).unit))})<input id="rt-qty" inputmode="decimal" autocomplete="off" value="${esc(R.qty)}"></label>
    <label for="rt-nilai">Uang kembali / potong utang (Rp)<input id="rt-nilai" inputmode="numeric" autocomplete="off" value="${esc(ribuan(R.nilai))}"></label>
    <label for="rt-alasan">Alasan<input id="rt-alasan" maxlength="200" autocomplete="off" value="${esc(R.alasan)}"></label>
    <button type="button" class="btn" id="rt-kirim"${bisa&&!T.drSibuk?"":" disabled"}>Catat retur</button>`:""}</details>`}
async function aksiDraf(fn,args,teks){T.drSibuk=true;T.drPesan="";A.render();
  try{await A.rpc(fn,args);if(teks)T.hasil=teks;await Promise.all([muatDraf(),muatStatus()])}catch(e){T.drPesan=A.errMsg(e)}
  T.drSibuk=false;A.render()}
function bindDraf(){if(!T.draf)return;
  document.querySelectorAll("[data-lunas]").forEach(b=>b.onclick=()=>aksiDraf("pos_stok_utang_lunas",{p_id:Number(b.dataset.lunas)},"Utang ditandai lunas."));
  const R=T.retur,ub=()=>{const k=$("rt-kirim");if(k)k.disabled=!(R.bahan&&angkaOk(R.qty)&&keAngka(R.qty)>0&&R.alasan.trim().length>=3)||T.drSibuk};
  const rd=$("rt-draf");if(rd)rd.onchange=()=>{Object.assign(R,R1(),{id:rd.value});A.render()};
  const rb=$("rt-bahan");if(rb)rb.onchange=()=>{R.bahan=rb.value;A.render()};
  const rq=$("rt-qty");if(rq)rq.oninput=()=>{R.qty=desimal(rq.value);rq.value=R.qty;ub()};
  const rn=$("rt-nilai");if(rn)rn.oninput=()=>{R.nilai=digit(rn.value).replace(/^0+/,"").slice(0,10);rn.value=ribuan(R.nilai)};
  const ra=$("rt-alasan");if(ra)ra.oninput=()=>{R.alasan=ra.value;ub()};
  const rk=$("rt-kirim");if(rk)rk.onclick=async()=>{await aksiDraf("pos_stok_retur",{p_draft:Number(R.id),p_baris:[{bahan_id:Number(R.bahan),qty:keTeks(R.qty)}],p_nilai:Number(R.nilai||0),p_alasan:R.alasan.trim()},"Retur tercatat. Stok sudah dikurangi.");if(!T.drPesan)T.retur=R1();A.render()};
  document.querySelectorAll("[data-hpp]").forEach(b=>b.onclick=()=>{if(b.getAttribute("aria-pressed")==="true")return;
    aksiDraf("pos_stok_hpp_cara_set",{p_cara:b.dataset.hpp},b.dataset.hpp==="rata"?"Harga per satuan: rata-rata stok lama dan belanja baru.":"Harga per satuan: harga beli terakhir.")});
  document.querySelectorAll("[data-draf]").forEach(k=>{const id=Number(k.dataset.draf),d=(T.draf.draf||[]).find(x=>x.id===id);if(!d)return;
    const tb=k.querySelector("[data-dr-tiba]");if(tb)tb.onclick=()=>aksiDraf("pos_stok_po_tiba",{p_id:id},`Pesanan ${d.toko} tiba. Cek jumlahnya, lalu setujui.`);
    k.querySelector("[data-dr-ok]").onclick=()=>aksiDraf("pos_stok_draf_setujui",{p_id:id},`Draf ${d.toko} masuk ke stok.`);
    k.querySelector("[data-dr-tolak]").onclick=()=>aksiDraf("pos_stok_draf_tolak",{p_id:id},`Draf ${d.toko} ditolak.`);
    k.querySelectorAll("[data-dr-sama]").forEach(s=>s.onchange=()=>{if(!s.value)return;
      const baris=d.baris.map((x,i)=>{if(i!==Number(s.dataset.drSama))return x;const y={...x,bahan_id:Number(s.value)};delete y.nama_baru;delete y.satuan;return y});
      aksiDraf("pos_stok_draf_ubah",{p_id:id,p_baris:baris},"")})})}
function bindBelanja(){const m=T.masuk;bindDraf();
  const segarTombol=()=>{$("bm-kirim").disabled=!bisaMasuk();$("bm-konversi").textContent=teksKonversi()};
  const b=$("bm-bahan");if(b)b.onchange=()=>{m.bahan=b.value;m.pakaiKemasan=true;A.render()};
  document.querySelectorAll("[data-bm-sat]").forEach(x=>x.onclick=()=>{m.pakaiKemasan=x.dataset.bmSat==="1";A.render()});
  const j=$("bm-jumlah");if(j)j.oninput=()=>{m.jumlah=desimal(j.value);j.value=m.jumlah;segarTombol()};
  const h=$("bm-harga");if(h)h.oninput=()=>{m.harga=digit(h.value).replace(/^0+/,"").slice(0,10);h.value=ribuan(m.harga)};
  const c=$("bm-catatan");if(c)c.oninput=()=>{m.catatan=c.value};
  const f=$("bm-foto");if(f)f.onclick=()=>ambilFoto(m);
  const k=$("bm-kirim");if(k)k.onclick=catatBelanja}
async function catatBelanja(){const m=T.masuk;if(!bisaMasuk())return;const b=bahan(m.bahan),n=jumlahDasar();
  m.sibuk=true;m.pesan="";A.render();
  try{if(m.foto&&!m.fotoPath)m.fotoPath=await unggah(m.foto,"belanja");
    const r=await A.rpc("pos_stock_in",{p_ingredient:b.id,p_qty:n,p_cost:m.harga?Number(m.harga):null,p_note:m.catatan.trim()||null,p_photo_path:m.fotoPath});
    T.hasil=`${b.name} +${fmt(n)} ${sat(b.unit)} tercatat. Sisa sekarang ${fmt(r.level)} ${sat(b.unit)}.`;
    // foto nota belanja tetap dipakai untuk bahan berikutnya dari nota yang sama
    Object.assign(m,{bahan:"",jumlah:"",harga:"",catatan:"",pakaiKemasan:true,sibuk:false});await muatStatus()}
  catch(e){m.pesan=A.errMsg(e);m.sibuk=false}
  A.render()}

/* ---------- Produksi bahan olahan ---------- */
const PRESET={konsentrat:{hasil:"Konsentrat teh",jumlah:"",inputs:[["Teh daun",""],["Air konsentrat",""]]},
  gula:{hasil:"Gula cair",jumlah:"",inputs:[["Gula pasir",""]]}};
const idNama=n=>{const b=bahanList().find(x=>x.name===n);return b?String(b.id):""};
const bisaProduksi=()=>{const p=T.prod;return !p.sibuk&&!!bahan(p.hasil)&&angkaOk(p.jumlah)&&keAngka(p.jumlah)>0&&
  p.inputs.length>0&&p.inputs.every(i=>bahan(i.bahan)&&angkaOk(i.qty)&&keAngka(i.qty)>0)};
function vProduksi(){const p=T.prod,olah=aktif().filter(b=>b.processed),h=bahan(p.hasil);
  return `<section class="card" id="stok-produksi"><h3>Produksi bahan olahan</h3>
    ${A.tanya(`${A.gbr("produksi")}Contoh: teh daun + air jadi konsentrat.`,`Isi jumlah yang dipakai dan yang jadi. Stok bahan mentah berkurang, stok olahan bertambah.`)}
    <div class="metode" role="group" aria-label="Contoh produksi"><button type="button" data-preset="konsentrat">Konsentrat teh</button><button type="button" data-preset="gula">Gula cair</button></div>
    <label for="pr-hasil">Hasil<select id="pr-hasil">${opsiBahan(p.hasil,olah.length?olah:aktif(),"Pilih bahan olahan")}</select></label>
    <label for="pr-jumlah">Jumlah hasil${h?` (${esc(sat(h.unit))})`:""}<input id="pr-jumlah" inputmode="decimal" autocomplete="off" value="${esc(p.jumlah)}"></label>
    <div class="small muted">Bahan mentah yang dipakai</div>
    ${p.inputs.map((i,k)=>{const b=bahan(i.bahan);return `<div class="resep-baris"><select data-pr-bahan="${k}" aria-label="Bahan mentah ${k+1}">${opsiBahan(i.bahan)}</select>
      <input data-pr-qty="${k}" inputmode="decimal" autocomplete="off" aria-label="Jumlah bahan mentah ${k+1}${b?" ("+esc(sat(b.unit))+")":""}" value="${esc(i.qty)}">
      <button type="button" class="btn sm ghost" data-pr-hapus="${k}" aria-label="Hapus bahan mentah ${k+1}">✕</button></div>`}).join("")}
    <button type="button" class="btn sm ghost" id="pr-tambah">Tambah bahan mentah</button>
    <label for="pr-catatan">Catatan (opsional)<input id="pr-catatan" maxlength="200" autocomplete="off" value="${esc(p.catatan)}"></label>
    <p class="err" id="pr-pesan" role="alert">${esc(p.pesan)}</p>
    <button type="button" class="btn" id="pr-kirim"${bisaProduksi()?"":" disabled"}>Catat produksi</button></section>`}
function bindProduksi(){const p=T.prod;const tombol=()=>{$("pr-kirim").disabled=!bisaProduksi()};
  document.querySelectorAll("[data-preset]").forEach(b=>b.onclick=()=>{const x=PRESET[b.dataset.preset];
    Object.assign(p,{hasil:idNama(x.hasil),jumlah:x.jumlah,inputs:x.inputs.map(([n,q])=>({bahan:idNama(n),qty:q})),pesan:""});A.render()});
  const h=$("pr-hasil");if(h)h.onchange=()=>{p.hasil=h.value;A.render()};
  const j=$("pr-jumlah");if(j)j.oninput=()=>{p.jumlah=desimal(j.value);j.value=p.jumlah;tombol()};
  document.querySelectorAll("[data-pr-bahan]").forEach(s=>s.onchange=()=>{p.inputs[s.dataset.prBahan].bahan=s.value;A.render()});
  document.querySelectorAll("[data-pr-qty]").forEach(s=>s.oninput=()=>{const i=p.inputs[s.dataset.prQty];i.qty=desimal(s.value);s.value=i.qty;tombol()});
  document.querySelectorAll("[data-pr-hapus]").forEach(b=>b.onclick=()=>{p.inputs.splice(Number(b.dataset.prHapus),1);A.render()});
  const t=$("pr-tambah");if(t)t.onclick=()=>{p.inputs.push({bahan:"",qty:""});A.render()};
  const c=$("pr-catatan");if(c)c.oninput=()=>{p.catatan=c.value};
  const k=$("pr-kirim");if(k)k.onclick=async()=>{if(!bisaProduksi())return;p.sibuk=true;p.pesan="";A.render();const hb=bahan(p.hasil);
    try{const r=await A.rpc("pos_stock_produce",{p_output:Number(p.hasil),p_output_qty:keTeks(p.jumlah),
        p_inputs:p.inputs.map(i=>({ingredient_id:Number(i.bahan),qty:keTeks(i.qty)})),p_note:p.catatan.trim()||null});
      T.hasil=`Produksi ${hb.name} +${fmt(keAngka(p.jumlah))} ${sat(hb.unit)} tercatat. Sisa sekarang ${fmt(r.level)} ${sat(hb.unit)}.`;
      T.prod=R0();await muatStatus()}
    catch(e){p.pesan=A.errMsg(e);p.sibuk=false}
    A.render()}}

/* ---------- Resep per ukuran menu ---------- */
function varianList(){const c=T.cat;if(!c)return [];const out=[];
  for(const i of c.items)for(const v of i.variants)out.push({id:v.id,label:`${i.name} · ${v.name}`,aktif:i.active&&v.active,nama:`${i.name} ${v.name}`});
  return out}
function resepServer(vid){const r=((T.st&&T.st.recipes)||[]).find(x=>String(x.variant_id)===String(vid));
  return r?r.items.map(x=>({bahan:String(x.ingredient_id),qty:String(Number(x.qty)).replace(".",",")})):[]}
const tebakUkuran=nama=>/22|SIZE L/i.test(nama)?"22":"14"; // nama varian live: SIZE M / SIZE L (10 Des)
const tebakRasa=nama=>/milo/i.test(nama)?"milo":/matcha/i.test(nama)?"matcha":/houji/i.test(nama)?"houjicha":"";
function vResep(){const R=T.resep,vs=varianList(),v=vs.find(x=>String(x.id)===String(R.vid));
  const pilih=`<label for="rs-varian">Menu dan ukuran<select id="rs-varian"><option value="">Pilih menu</option>${vs.map(x=>
    `<option value="${esc(x.id)}"${String(x.id)===String(R.vid)?" selected":""}>${esc(x.label)}${x.aktif?"":" (nonaktif)"}${resepServer(x.id).length?"":" · belum ada resep"}</option>`).join("")}</select></label>`;
  if(!v)return `<section class="card" id="stok-resep"><h3>Resep</h3>${A.tanya(`${A.gbr("resep")}Bahan untuk satu porsi.`,`Stok bahannya berkurang sendiri setiap menu ini terjual.`)}${pilih}</section>`;
  const rows=R.rows||resepServer(v.id),ada=resepServer(v.id).length>0;
  const yakin=k=>R.yakin===k;
  return `<section class="card" id="stok-resep"><h3>Resep</h3>${pilih}
    ${rows.length?rows.map((r,k)=>{const b=bahan(r.bahan);return `<div class="resep-baris"><span class="nama">${esc(b?b.name:"Bahan")}</span>
      <input data-rs-qty="${k}" inputmode="decimal" autocomplete="off" aria-label="Jumlah ${esc(b?b.name:"bahan")}${b?" ("+esc(sat(b.unit))+")":""}" value="${esc(r.qty)}">
      <button type="button" class="btn sm ghost" data-rs-hapus="${k}" aria-label="Hapus ${esc(b?b.name:"bahan")} dari resep">✕</button></div>`}).join("")
      :`<p class="muted">Belum ada resep untuk ${esc(v.label)}.</p>`}
    <div class="resep-baris"><select id="rs-bahan" aria-label="Bahan baru di resep">${opsiBahan(R.tambah.bahan)}</select>
      <input id="rs-qty" inputmode="decimal" autocomplete="off" aria-label="Jumlah bahan baru" value="${esc(R.tambah.qty)}">
      <button type="button" class="btn sm ghost" id="rs-tambah">Tambah</button></div>
    <p class="err" id="rs-pesan" role="alert">${esc(R.pesan)}</p>
    <button type="button" class="btn" id="rs-simpan"${R.rows&&!R.sibuk?"":" disabled"}>Simpan resep</button></section>
  <section class="card"><h3>Isi resep versi C</h3>
    ${A.tanya(`Cek angkanya di daftar bahan di atas.`,`Takaran dasar teh tarik terisi sendiri, lengkap dengan cup dan es.`)}
    <label for="rs-rasa">Rasa tambahan<select id="rs-rasa">${[["","Tanpa (teh tarik biasa)"],["milo","Milo"],["matcha","Matcha"],["houjicha","Houjicha"]].map(([k,n])=>
      `<option value="${k}"${R.rasa===k?" selected":""}>${n}</option>`).join("")}</select></label>
    <div class="aksi2"><button type="button" class="btn${yakin("14")?" lunas":" ghost"}" data-templat="14"${R.sibuk?" disabled":""}>${yakin("14")?"Ganti resep? Ketuk lagi":"Isi resep versi C 14 oz"}</button>
    <button type="button" class="btn${yakin("22")?" lunas":" ghost"}" data-templat="22"${R.sibuk?" disabled":""}>${yakin("22")?"Ganti resep? Ketuk lagi":"Isi resep versi C 22 oz"}</button></div>
    ${ada?`<p class="small muted">Resep yang ada akan diganti.</p>`:""}</section>`}
function bindResep(){const R=T.resep;
  const v=$("rs-varian");if(v)v.onchange=()=>{const x=varianList().find(y=>String(y.id)===v.value);
    Object.assign(R,{vid:v.value,rows:null,yakin:null,pesan:"",tambah:{bahan:"",qty:""},rasa:x?tebakRasa(x.nama):""});A.render()};
  const ubah=()=>{if(!R.rows)R.rows=resepServer(R.vid)};
  document.querySelectorAll("[data-rs-qty]").forEach(i=>i.oninput=()=>{ubah();const r=R.rows[i.dataset.rsQty];r.qty=desimal(i.value);i.value=r.qty;$("rs-simpan").disabled=R.sibuk});
  document.querySelectorAll("[data-rs-hapus]").forEach(b=>b.onclick=()=>{ubah();R.rows.splice(Number(b.dataset.rsHapus),1);A.render()});
  const tb=$("rs-bahan");if(tb)tb.onchange=()=>{R.tambah.bahan=tb.value};
  const tq=$("rs-qty");if(tq)tq.oninput=()=>{R.tambah.qty=desimal(tq.value);tq.value=R.tambah.qty};
  const ta=$("rs-tambah");if(ta)ta.onclick=()=>{ubah();const t=R.tambah;
    if(!bahan(t.bahan)||!angkaOk(t.qty)||keAngka(t.qty)<=0){R.pesan="Pilih bahan dan isi jumlahnya.";A.render();return}
    if(R.rows.some(r=>r.bahan===t.bahan)){R.pesan="Bahan itu sudah ada di resep.";A.render();return}
    R.rows.push({bahan:t.bahan,qty:t.qty});R.tambah={bahan:"",qty:""};R.pesan="";A.render()};
  const rs=$("rs-rasa");if(rs)rs.onchange=()=>{R.rasa=rs.value;R.yakin=null;A.render()};
  const sm=$("rs-simpan");if(sm)sm.onclick=async()=>{if(!R.rows)return;
    if(!R.rows.every(r=>angkaOk(r.qty)&&keAngka(r.qty)>0)){R.pesan="Jumlah setiap bahan harus lebih dari 0.";A.render();return}
    await kirimResep("pos_recipe_set",{p_variant:Number(R.vid),p_items:R.rows.map(r=>({ingredient_id:Number(r.bahan),qty:keTeks(r.qty)}))},"Resep tersimpan.")};
  document.querySelectorAll("[data-templat]").forEach(b=>b.onclick=()=>{const k=b.dataset.templat;
    if(resepServer(R.vid).length&&R.yakin!==k){R.yakin=k;A.render();return}
    kirimResep("pos_recipe_template_c",{p_variant:Number(R.vid),p_size:k,p_powder:R.rasa||null},`Resep versi C ${k} oz terisi.`)})}
async function kirimResep(fn,args,teks){const R=T.resep;R.sibuk=true;R.pesan="";R.yakin=null;A.render();
  try{await A.rpc(fn,args);R.rows=null;await muatStatus();T.hasil=teks}
  catch(e){R.pesan=A.errMsg(e)}
  R.sibuk=false;A.render()}

/* ---------- Selisih (laporan stok rentang) ---------- */
const CEPAT=[["hari","Hari ini",t=>[t,t]],["7h","7 hari",t=>[geser(t,-6),t]],["bulan","Bulan ini",t=>[t.slice(0,8)+"01",t]]];
async function muatSelisih(dari,sampai){const L=T.sel;if(dari!==undefined){L.dari=dari;L.sampai=sampai}
  if(!L.dari||!L.sampai){const t=hariIni();L.dari=geser(t,-6);L.sampai=t}
  if(L.dari>L.sampai){L.galat="Tanggal Sampai tidak boleh sebelum tanggal Dari.";L.data=null;segar();return}
  L.memuat=true;L.galat="";segar();
  try{L.data=await A.rpc("pos_stock_report",{p_from:L.dari,p_to:L.sampai})}catch(e){L.galat=A.errMsg(e);L.data=null}
  try{T.promo=await A.rpc("pos_stok_biaya_promo",{p_dari:L.dari,p_sampai:L.sampai})}catch(e){T.promo=null}
  try{T.pakai=await A.rpc("pos_stok_pemakaian",{p_dari:L.dari,p_sampai:L.sampai})}catch(e){T.pakai=null}
  L.memuat=false;segar()}
const teksCup=c=>c==null?"":`≈ ${fmtTanda(c)} cup`;
// Selisih tak terjelaskan = kekurangan hitung ÷ pemakaian seharusnya (terjual setelah batal + dipakai produksi).
// Waste tercatat sudah mengurangi stok seharusnya, jadi tidak ikut selisih. Batas dari setelan pemilik (bawaan 3% / 5%).
const pakai=r=>Math.max(0,-(Number(r.jual)+Number(r.batal)))+Math.max(0,-Number(r.produksi));
const persen=(a,b)=>b>0?a*100/b:null;
function status(kurang,pk,d){const warn=Number(d.selisih_warn)||3,max=Number(d.selisih_max)||5;
  if(!(kurang>0))return {kelas:"ok",teks:"wajar",pct:0};
  const pct=persen(kurang,pk);
  return pct!=null&&pct<=warn?{kelas:"ok",teks:"wajar",pct}:pct!=null&&pct<=max?{kelas:"kuning",teks:"perhatikan",pct}:{kelas:"merah",teks:"periksa",pct}}
const statusBaris=(r,d)=>status(r.counts>0?-Number(r.selisih):0,pakai(r),d);
const teksPct=p=>p==null?"tanpa pemakaian":`${fmt(Math.round(p*10)/10)}%`;
const ALASAN_WASTE={tumpah:"Tumpah",basi:"Basi",tester:"Tester / sampel",gagal:"Gelas gagal",lainnya:"Lainnya"};
function peringatanSelisih(rows,d){return rows.filter(r=>statusBaris(r,d).kelas==="merah").sort((a,b)=>a.value-b.value||a.selisih-b.selisih).map(r=>
  `${esc(r.name)} kurang ${esc(fmt(-r.selisih))} ${esc(sat(r.unit))} tanpa catatan waste (${esc(teksPct(statusBaris(r,d).pct))} dari pemakaian)${r.cups!=null?`, ≈ ${esc(fmt(-r.cups))} cup 14 oz`:""}${r.value?`, senilai ${rp(-r.value)}`:""}.`)}
// Waste tercatat: per alasan, per kasir, per hari, catatan terakhir.
function vWaste(d){if(!(d.waste_list||[]).length)return `<section class="card" id="waste-tercatat"><h3>Waste tercatat</h3><p class="muted">Belum ada catatan waste di rentang ini.</p></section>`;
  const al=a=>esc(ALASAN_WASTE[a]||a);
  return `<section class="card" id="waste-tercatat"><h3>Waste tercatat</h3>
    <div class="small muted">Per alasan</div>${d.waste_by_reason.map(x=>`<div class="rg"><span>${al(x.reason)} · ${esc(x.n)}×</span><span>${rp(x.value)}</span></div>`).join("")}
    <div class="small muted">Per kasir</div>${d.waste_by_cashier.map(x=>`<div class="rg"><span>${esc(x.cashier||"-")} · ${esc(x.n)}× · paling sering ${al(x.top_reason)}</span><span>${rp(x.value)}</span></div>`).join("")}
    ${d.waste_by_day.length>1?`<div class="small muted">Per hari</div>${d.waste_by_day.map(x=>`<div class="rg"><span>${esc(String(x.day).slice(5))} · ${esc(x.n)}×</span><span>${rp(x.value)}</span></div>`).join("")}`:""}
    <details><summary class="small">Catatan terakhir</summary>${d.waste_list.map(x=>`<div class="rg"><span>${esc(A.waktuHP(x.at))} · ${esc(x.cashier||"-")} · ${al(x.reason)}${x.note?` · ${esc(x.note)}`:""}
      <span class="small muted">${x.items.map(i=>`${esc(i.name)} ${esc(fmt(i.qty))} ${esc(sat(i.unit))}`).join(", ")}</span></span><span>${rp(x.value)}</span></div>`).join("")}</details></section>`}
function vSelisih(){const L=T.sel,d=L.data;
  const kepala=`<section class="card"><h3>Selisih hitung stok</h3>
    ${A.tanya(`${A.gbr("selisih")}Minus = bahan hilang atau terpakai tanpa nota.`,`Selisih = hitungan di rak dikurangi stok seharusnya. Stok seharusnya = belanja + produksi − terjual + batal + koreksi.`)}
    <div class="cepat" role="group" aria-label="Pilih cepat rentang stok">${CEPAT.map(c=>`<button type="button" data-sel-cepat="${c[0]}">${c[1]}</button>`).join("")}</div>
    <div class="aksi2"><label for="sel-dari">Dari<input id="sel-dari" type="date" value="${esc(L.dari)}"></label>
    <label for="sel-sampai">Sampai<input id="sel-sampai" type="date" value="${esc(L.sampai)}"></label></div>
    ${L.galat?`<p class="err" role="alert">${esc(L.galat)}</p>`:""}</section>`;
  if(!d)return kepala+(L.memuat?A.kerangka(4):"");
  const rows=d.rows.filter(r=>r.counts>0||Number(r.masuk)||Number(r.jual)||Number(r.produksi)||Number(r.koreksi)||Number(r.batal)),w=peringatanSelisih(rows,d),st=status(-Number(d.selisih_minus),Number(d.pakai_hitung_value),d),pw=persen(Number(d.waste_value),Number(d.pakai_value));
  return kepala+`${w.length?`<section class="card peringatan" role="alert" id="sel-peringatan"><h2>Perlu diperiksa (selisih di atas ${esc(fmt(d.selisih_max))}%)</h2>${w.map(x=>`<p class="warn">${x}</p>`).join("")}</section>`:""}
  <section class="card" id="sel-ringkas">
    ${T.promo&&T.promo.porsi?`<div class="rg"><span>Porsi gratis (biaya promo)</span><span>${esc(fmt(T.promo.porsi))} porsi · ${rp(T.promo.nilai)}</span></div>`:""}
    <div class="rg"><span>Waste tercatat</span><span>${d.waste_value?`${esc(teksPct(pw))} · ${rp(d.waste_value)}`:"Rp0"}</span></div>
    <div class="rg"><span>Selisih tak terjelaskan</span><span class="waste-${st.kelas}">${d.counts?`${esc(teksPct(st.pct))} · ${esc(rpTanda(d.selisih_minus))} · ${esc(st.teks)}`:"belum dihitung"}</span></div>
    <div class="total"><span>Kekurangan</span><b${d.selisih_minus<0?' class="minus"':""}>${esc(rpTanda(d.selisih_minus))}</b></div>
    <div class="rg"><span>Nilai selisih bersih (kurang + lebih)</span><span>${esc(rpTanda(d.selisih_value))}</span></div>
    <p class="small muted">${esc(d.counts)} kali hitung stok dalam rentang ini.</p></section>
  <section class="card"><h3>Per bahan</h3>${rows.length?`<div class="tabel-wrap"><table class="selisih-tabel" id="sel-tabel"><thead><tr><th>Bahan</th><th>Seharusnya</th><th>Hitung</th><th>Waste tercatat</th><th>Selisih</th><th>Rp</th><th>Status</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${esc(r.name)}<div class="small muted">${esc(sat(r.unit))}</div></td><td>${esc(fmt(r.expected_end))}</td>
      <td>${r.last_counted==null?"-":esc(fmt(r.last_counted))}</td>
      <td>${Number(r.waste)?`${esc(fmt(-r.waste))}<div class="small">${esc(teksPct(persen(-Number(r.waste),pakai(r))))}</div>`:"-"}</td>
      <td class="${Number(r.selisih)<0?"minus":""}">${r.counts?esc(fmtTanda(r.selisih)):"-"}${r.cups!=null&&Number(r.selisih)!==0?`<div class="small">${esc(teksCup(r.cups))}</div>`:""}</td>
      <td class="${r.value<0?"minus":""}">${r.counts&&r.value?esc(rpTanda(r.value)):"-"}</td>
      <td>${r.counts?(x=>`<span class="waste-${x.kelas}">${esc(teksPct(x.pct))}</span><div class="small">${esc(x.teks)}</div>`)(statusBaris(r,d)):"-"}</td></tr>`).join("")}</tbody></table></div>`
    :`<p class="muted">Belum ada pergerakan stok di rentang ini.</p>`}
    <p class="small muted">Seharusnya = stok akhir sebelum koreksi hitung. Hitung = hitungan terakhir di rentang. ≈ cup = setara berapa cup 14 oz resep versi C.
    Seharusnya sudah dikurangi waste tercatat, jadi selisih = bahan hilang tanpa catatan. Persen dari pemakaian seharusnya:
    sampai ${esc(fmt(d.selisih_warn))}% wajar, sampai ${esc(fmt(d.selisih_max))}% perhatikan, di atasnya periksa.</p></section>
  ${vWaste(d)}
  <section class="card" id="selisih-atur"><details><summary class="small">Batas selisih tak terjelaskan</summary><div class="aksi2">
    <label for="sb-warn">Kuning mulai (%)<input id="sb-warn" inputmode="decimal" autocomplete="off" value="${esc(fmt(d.selisih_warn))}"></label>
    <label for="sb-max">Merah mulai (%)<input id="sb-max" inputmode="decimal" autocomplete="off" value="${esc(fmt(d.selisih_max))}"></label></div>
    <button type="button" class="btn sm ghost" id="sb-simpan">Simpan batas</button></details></section>`}
function vPakai(){const P=T.pakai;if(!P||!P.length)return "";const d=T.sel.data||{},max=Number(d.selisih_max)||5,warn=Number(d.selisih_warn)||3;
  const kelas=p=>p==null?"":p>max?" merah":p>warn?" kuning":"";
  return `<section class="card" id="sel-pakai"><h3>Pemakaian nyata vs resep (buka → tutup)</h3>${A.tanya(``,`Nyata = timbang buka + tambahan − timbang tutup. Selisih = nyata − resep − waste.`)}
    ${P.map(x=>`<div class="stok-baris${kelas(x.persen)}"><span class="nama">${esc(x.nama)}<span class="small muted"> · ${esc(tglJam(x.buka_at))} ${esc(x.kasir)}${x.terlambat?" · hitung tutup terlambat":""} · resep ${esc(fmt(x.resep))}, nyata ${esc(fmt(x.nyata))} ${esc(sat(x.satuan))}</span></span>
      <b>${esc(fmtTanda(x.selisih))} ${esc(sat(x.satuan))}${x.persen!=null?` (${esc(fmt(x.persen))}%)`:""}<span class="small muted"> ${rp(x.nilai)}</span></b></div>`).join("")}</section>`}
function bindSelisih(){const a=$("sel-dari"),b=$("sel-sampai");const ubah=()=>{if(a.value&&b.value)muatSelisih(a.value,b.value)};
  if(a)a.onchange=ubah;if(b)b.onchange=ubah;
  const sb=$("sb-simpan");if(sb)sb.onclick=async()=>{const w=keAngka(desimal($("sb-warn").value)),m=keAngka(desimal($("sb-max").value));
    if(!(w>0&&w<m&&m<=50)){A.toast("Kuning harus di atas 0 dan di bawah merah; merah paling tinggi 50%.");return}
    sb.disabled=true;try{await A.rpc("pos_selisih_batas_set",{p_warn:w,p_max:m});A.toast("Batas selisih disimpan.");muatSelisih()}catch(e){A.toast(A.errMsg(e),"galat");sb.disabled=false}};
  document.querySelectorAll("[data-sel-cepat]").forEach(x=>x.onclick=()=>{const c=CEPAT.find(c=>c[0]===x.dataset.selCepat);const [d1,d2]=c[2](hariIni());muatSelisih(d1,d2)})}

/* ---------- Hitung stok pemilik ---------- */
const terisi=()=>Object.entries(T.hit.isi).filter(([,v])=>v!=="");
const bisaHitung=()=>!T.hit.sibuk&&terisi().length>0&&terisi().every(([,v])=>angkaOk(v));
const HARI=["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
const LAPORAN=[["laporan_buka","Wajib laporan bahan saat buka","Kru mengisi laporan bahan dulu, baru bisa jualan.","Mati. Kru langsung bisa jualan. HP kru yang sudah terbuka perlu dimuat ulang."],
  ["laporan_tengah","Hitung 2 bahan di tengah shift","Diminta otomatis sekali tiap shift.","Mati. Kamu tetap bisa meminta hitung sendiri."],
  ["laporan_tutup","Wajib hitung stok saat tutup toko","Laci baru bisa ditutup sesudah stok dihitung.","Mati. Selisih stok shift itu tidak terhitung."]];
function vSetelHitung(){const S2=T.setel;if(!S2)return "";
  return `<section class="card" id="stok-setel"><h3>Jadwal hitung kru</h3>
    ${A.tanya(``,`Buka: timbang bahan kunci. Tengah shift: 2 bahan acak. Tutup: semua bahan beresep, layarnya terbuka 30 menit sebelum jam tutup.`)}
    <div class="aksi2"><label for="st-jam">Lama shift (jam)<input id="st-jam" inputmode="decimal" autocomplete="off" value="${esc(fmt(S2.shift_jam))}"></label>
    <label for="st-penuh">Hitung semua bahan tiap<select id="st-penuh"><option value="">Tidak ada</option>${HARI.map((h,i)=>`<option value="${i}"${S2.hari_hitung_penuh===i?" selected":""}>${h}</option>`).join("")}</select></label></div>
    <button type="button" class="btn sm ghost" id="st-simpan">Simpan jadwal</button>
    ${typeof S2.laporan_buka==="boolean"?LAPORAN.map(([k,label,nyala,mati])=>`<label class="cek"><input type="checkbox" data-lapor="${k}"${S2[k]?" checked":""}> ${label}</label>
    <p class="small muted">${S2[k]?nyala:mati}</p>`).join(""):""}</section>`}
function vHitung(){const H=T.hit,L=aktif();
  return vSetelHitung()+`<section class="card" id="stok-hitung"><h3>Hitung stok (pemilik)</h3>
    ${A.tanya(`${A.gbr("timbang")}Isi bahan yang kamu hitung saja.`,`Kasir menghitung semua bahan resep setiap tutup toko, tanpa melihat angka seharusnya.`)}
    ${L.map(b=>`<label for="hp-${esc(b.id)}" class="hs-baris"><span>${esc(b.name)} <span class="small muted">(${esc(sat(b.unit))})</span></span>
      <input id="hp-${esc(b.id)}" data-hp="${esc(b.id)}" inputmode="decimal" autocomplete="off" value="${esc(H.isi[b.id]||"")}"></label>`).join("")}
    <div class="fotobox"><button type="button" class="btn ghost" id="hp-foto"${H.sibuk?" disabled":""}>${H.foto?"Ganti foto rak":"Foto rak (opsional)"}</button>
    ${H.fotoUrl?`<img class="prat" src="${esc(H.fotoUrl)}" alt="Pratinjau foto rak pemilik">`:""}</div>
    <p class="err" id="hp-pesan" role="alert">${esc(H.pesan)}</p>
    <button type="button" class="btn" id="hp-kirim"${bisaHitung()?"":" disabled"}>Simpan hitungan</button></section>
  ${H.hasil?`<section class="card hasil" id="hp-hasil"><h3>Hasil hitung</h3>${H.hasil.map(x=>{const b=bahan(x.ingredient_id)||{name:"Bahan",unit:""};
    return `<div class="stok-baris${Number(x.selisih)<0?" tipis":""}"><span class="nama">${esc(b.name)}<span class="small muted"> · seharusnya ${esc(fmt(x.expected))}, hitung ${esc(fmt(x.counted))}</span></span><b>${esc(fmtTanda(x.selisih))} ${esc(sat(b.unit))}</b></div>`}).join("")}</section>`:""}`}
function bindHitung(){const H=T.hit;
  document.querySelectorAll("[data-lapor]").forEach(c=>c.onchange=async()=>{c.disabled=true;T.galat="";
    try{T.setel=await A.rpc("pos_stok_setelan_hitung",{p:{[c.dataset.lapor]:c.checked}});A.toast("Tersimpan.")}catch(e){T.galat=A.errMsg(e)}A.render()});
  const ss=$("st-simpan");if(ss)ss.onclick=()=>{const jam=desimal($("st-jam").value),h=$("st-penuh").value;
    if(!angkaOk(jam)){T.galat="Isi lama shift.";A.render();return}
    aksiStok("pos_stok_setelan_hitung",{p:{shift_jam:keTeks(jam),hari_hitung_penuh:h===""?null:Number(h)}},"Jadwal hitung tersimpan.")};
  document.querySelectorAll("[data-hp]").forEach(i=>i.oninput=()=>{H.isi[i.dataset.hp]=desimal(i.value);i.value=H.isi[i.dataset.hp];$("hp-kirim").disabled=!bisaHitung()});
  const f=$("hp-foto");if(f)f.onclick=()=>ambilFoto(H);
  const k=$("hp-kirim");if(k)k.onclick=async()=>{if(!bisaHitung())return;H.sibuk=true;H.pesan="";A.render();
    try{if(H.foto&&!H.fotoPath)H.fotoPath=await unggah(H.foto,"rak");
      const r=await A.rpc("pos_stock_count_owner",{p_items:terisi().map(([id,v])=>({ingredient_id:Number(id),counted:keTeks(v)})),p_photo_path:H.fotoPath});
      if(H.fotoUrl)URL.revokeObjectURL(H.fotoUrl);
      T.hit={isi:{},foto:null,fotoUrl:null,fotoPath:null,sibuk:false,pesan:"",hasil:r.items};T.hasil="Hitungan stok tersimpan.";
      T.sel.data=null;await muatStatus()}
    catch(e){H.pesan=A.errMsg(e);H.sibuk=false}
    A.render()}}

/* ---------- Penghubung ke pemilik.js ---------- */
function view(){
  const seksi=`<div class="metode" role="group" aria-label="Bagian stok">${SEKSI.map(s=>`<button type="button" data-stok-seksi="${s[0]}" aria-pressed="${T.sec===s[0]}">${s[1]}</button>`).join("")}</div>`;
  const kepala=`<section class="card"><div class="head"><h2>Stok</h2><button type="button" class="btn sm ghost" id="stok-muat"${T.memuat?" disabled":""}>Muat ulang</button></div>${seksi}
    ${T.galat?`<p class="err" role="alert">${esc(T.galat)}</p>`:""}
    ${T.hasil?`<p class="hasil" role="status" id="stok-hasil"><b>${esc(T.hasil)}</b></p>`:""}</section>`;
  if(T.sec==="selisih")return kepala+vSelisih()+vPakai();
  if(!T.st)return kepala+(T.memuat?A.kerangka(4):"");
  return kepala+({sisa:vSisa,daftar:vDaftar,laporan:vLaporan,belanja:vBelanja,produksi:vProduksi,resep:vResep,hitung:vHitung}[T.sec])()}
function bind(){
  const m=$("stok-muat");if(m)m.onclick=()=>{T.hasil="";if(T.sec==="selisih")muatSelisih();else muat()};
  document.querySelectorAll("[data-stok-seksi]").forEach(b=>b.onclick=()=>{if(T.sec===b.dataset.stokSeksi)return;
    T.sec=b.dataset.stokSeksi;T.hasil="";T.galat="";T.edit=null;A.render();if(T.sec==="selisih"&&!T.sel.data)muatSelisih();if(T.sec==="laporan")muatLaporan()});
  if(!T.st&&T.sec!=="selisih")return;
  ({sisa:bindSisa,daftar:bindDaftar,laporan:bindLaporan,belanja:bindBelanja,produksi:bindProduksi,resep:bindResep,selisih:bindSelisih,hitung:bindHitung}[T.sec])()}
function masuk(){if(!T.memuat)muat();if(T.sec==="selisih")muatSelisih()}
window.KasirStok={view,bind,masuk,reset(){T=T0()},fmt,fmtTanda,sat,status,persen,teksPct,ALASAN_WASTE};
})();
