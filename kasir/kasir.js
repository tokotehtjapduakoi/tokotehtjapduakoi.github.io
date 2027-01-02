/* Kasir Tjap Dua Koi: login staf, persetujuan perangkat, logout otomatis, layar jual, mode offline. */
(function(){
"use strict";
const CFG=window.KASIR_CONFIG||{};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* ---------- Umpan balik: toast berwarna, getar, goyang, tombol sibuk ---------- */
// getar singkat (aksi utama) atau pola (galat); HP tanpa getar diam saja.
const getar=p=>{try{navigator.vibrate&&navigator.vibrate(p||12)}catch(e){}};
// jenis: "ok" (hijau), "galat" (merah, + getar pola), "info" (gelap). Tanpa jenis: ditebak dari kalimatnya.
const KATA_OK=/tercatat|tersimpan|disimpan|diterima|terkirim|dicatat|berhasil|ditandai|diunduh|selamat/i;
function toast(m,jenis){const t=$("toast");jenis=jenis||(KATA_OK.test(m)&&!/gagal|tidak|belum|tapi/i.test(m)?"ok":"info");
  t.textContent=m;t.className="toast "+jenis;t.hidden=false;
  t.style.animation="none";void t.offsetWidth;t.style.animation=""; // toast baru: animasi masuk diulang
  if(jenis==="galat")getar([40,60,40]);
  clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,Math.max(3200,m.length*65))} // kalimat panjang tampil lebih lama
function goyang(el){if(!el)return;el.classList.remove("goyang");void el.offsetWidth;el.classList.add("goyang");
  clearTimeout(el._goyang);el._goyang=setTimeout(()=>el.classList.remove("goyang"),450)}
// Pemuat "Tehnya lagi ditarik" selama data dimuat (salinan Gerak.pemuat di assets/gerak.js; kasir tidak memuat gerak.js).
// n diabaikan (dulu jumlah baris kerangka), tetap diterima supaya pemanggil lama tidak berubah.
const GELAS_TEH = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    '<defs><clipPath id="g-pm-klip"><path d="M21 33h22l-2.6 19.4a2.5 2.5 0 0 1-2.5 2.1H26.1a2.5 2.5 0 0 1-2.5-2.1z"/></clipPath></defs>' +
    '<g clip-path="url(#g-pm-klip)"><rect x="18" y="40" width="28" height="18" fill="#D9822B"/>' +
    '<rect class="pm-busa" x="18" y="37" width="28" height="4" rx="2" fill="#F6EFDF" stroke="#C9A24B" stroke-width="1"/></g>' +
    '<rect class="pm-aliran" x="30.6" y="13" width="2.8" height="27" rx="1.4" fill="#D9822B"/>' +
    '<g class="pm-atas"><path d="M29 6l15-6 5 11.5a2.5 2.5 0 0 1-1.3 3.2l-6.6 2.8a2.5 2.5 0 0 1-3.2-1.3z" fill="#F6EFDF" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M29.6 6.5l2.6 6.4" stroke="#D9822B" stroke-width="2.4" stroke-linecap="round"/></g>' +
    '<path d="M21 33h22l-2.6 19.4a2.5 2.5 0 0 1-2.5 2.1H26.1a2.5 2.5 0 0 1-2.5-2.1z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path d="M16 58h32" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".35"/></svg>';
const kerangka=(n,teks="Tehnya lagi ditarik…")=>`<div class="g-pemuat" role="status" aria-live="polite">${GELAS_TEH}<p>${esc(teks)}</p></div>`;
// Kabar kecil: gambar garis + judul + langkah berikutnya, untuk layar kosong, tanpa sinyal, dan gagal.
const GB={nota:`<path d="M17 8h30v46l-5-4-5 4-5-4-5 4-5-4-5 4z" fill="#F6EFDF"/><path d="M24 19h16M24 27h16M24 35h9"/>`,
  gelas:`<path d="M20 22h24l-3 31a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#F6EFDF"/><path d="M22 40h20l-1.3 13a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#D9822B" stroke="none"/><path d="M20 22h24l-3 31a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3zM16 22h32M35 22l4-15h6"/>`,
  lampion:`<path d="M32 3v7M24 10h16M24 46h16M32 46v5M28 51v8M32 51v10M36 51v8"/><rect x="11" y="11" width="42" height="34" rx="16" fill="#F6EFDF"/><path d="M24 12c-6 10-6 22 0 32M40 12c6 10 6 22 0 32"/>`,
  printer:`<path d="M20 26V8h24v18" fill="#F6EFDF"/><rect x="10" y="24" width="44" height="22" rx="5" fill="#F6EFDF"/><path d="M19 38h26M26 15h12"/><path d="M24 52l16 8M40 52l-16 8" stroke="#D9822B"/>`,
  cari:`<circle cx="28" cy="27" r="17" fill="#F6EFDF"/><path d="M41 40l13 14M22 27h12"/>`};
const kabar=(gb,judul,teks="",aksi="",gagal=false)=>`<div class="kabar${gagal?" gagal":""}"${gagal?' role="alert"':""}><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${GB[gb]}</svg><div><p class="kabar-judul">${esc(judul)}</p>${teks?`<p class="small muted">${esc(teks)}</p>`:""}</div>${aksi}</div>`;
// Tombol yang sedang diketuk ikut "sibuk" (spinner + disabled) selama RPC yang dipanggil dari ketukan itu berjalan:
// proses terlihat dan ketuk dobel tertahan. Hanya RPC yang dipanggil langsung saat ketukan (bukan poll latar belakang).
let tombolKetuk=null;
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("button");
  if(!b||b.closest("#tab"))return;tombolKetuk=b;setTimeout(()=>{if(tombolKetuk===b)tombolKetuk=null},0)},true);
document.addEventListener("submit",e=>{const b=e.submitter||(e.target.querySelector&&e.target.querySelector("button:not([type=button])"));
  if(b){tombolKetuk=b;setTimeout(()=>{if(tombolKetuk===b)tombolKetuk=null},0)}},true);
// Gambar ulang dari latar (pengecekan berkala) menunggu jari diangkat: tombol yang diganti saat sedang ditekan membuat ketukannya hilang.
// boleh = syarat layar, diperiksa lagi saat benar-benar digambar. Dilepas juga saat pindah aplikasi, atau sesudah 5 detik bila pointerup tidak pernah datang.
// jariH terisi = jari masih menekan atau kliknya belum selesai (klik datang sesudah pointerup, jadi ditunggu 100 ms).
const jari=new Set();let latar=[],jariH=null;
// Penjelasan: satu kalimat pendek di layar, sisanya di balik "?". Yang sedang dibuka tetap terbuka saat layar digambar ulang.
const tanyaBuka=new Set();
document.addEventListener("toggle",e=>{const t=e.target.dataset&&e.target.dataset.tanya;if(t)tanyaBuka[e.target.open?"add":"delete"](t)},true);
const tanya=(ringkas,panjang)=>{const kunci=esc((ringkas+panjang).replace(/<[^>]*>/g,"").slice(0,60));
  return `<details class="tanya${ringkas?"":" polos"}" data-tanya="${kunci}"${tanyaBuka.has((ringkas+panjang).replace(/<[^>]*>/g,"").slice(0,60))?" open":""}><summary><span${ringkas?"":' class="sr"'}>${ringkas||"Penjelasan"}</span><i aria-hidden="true">?</i></summary><div>${panjang}</div></details>`};
// Gambar penjelas kecil di samping kalimat (assets/adegan/k-*.svg).
const gbr=n=>`<img src="../assets/adegan/k-${n}.svg?v=1" width="96" height="78" alt="">`;
// Gambar barang dari namanya; nama yang belum dikenal memakai kardus.
const BARANG=[[/konsentrat/,"konsentrat"],[/matcha/,"matcha"],[/hou?jicha/,"houjicha"],[/milo|coklat|cokelat/,"milo"],[/gula|sirup/,"gula"],[/evapor|krimer/,"evaporasi"],[/skm|kental/,"skm"],[/susu|milk/,"kotak-susu"],[/sedotan/,"sedotan"],[/seal|segel/,"seal"],[/\bes\b/,"es"],[/\b(cup|gelas)\b/,"cup"],[/\b(teh|tea)\b/,"teh"]];
const gambarBarang=nama=>{const n=String(nama).toLowerCase(),x=BARANG.find(([r])=>r.test(n));return `<svg class="barang" aria-hidden="true" focusable="false"><use href="../assets/barang/stok.svg#${x?x[1]:"lain"}"/></svg>`};
function gambarLatar(boleh=()=>true){if(jariH)latar.push(boleh);else if(boleh())render(true)}
function lepasJari(){jari.clear();clearTimeout(jariH);jariH=null;const l=latar;latar=[];if(l.some(f=>f()))render(true);else ukurPesanan()}
const tundaLepas=ms=>{clearTimeout(jariH);jariH=setTimeout(lepasJari,ms)};
document.addEventListener("pointerdown",e=>{jari.add(e.pointerId);tundaLepas(5000)},{capture:true,passive:true});
["pointerup","pointercancel"].forEach(ev=>document.addEventListener(ev,e=>{jari.delete(e.pointerId);if(jariH&&!jari.size)tundaLepas(100)},{capture:true,passive:true}));
addEventListener("blur",lepasJari);document.addEventListener("visibilitychange",()=>{if(document.hidden)lepasJari()});
// Ketuk: kilau emas dari titik sentuh (CSS .kilap) + getar 10 ms. Hanya umpan balik: tidak menahan atau menunda klik.
document.addEventListener("pointerdown",e=>{const b=e.target.closest&&e.target.closest("button,a.btn");if(!b||b.disabled||b.closest("#tab"))return;
  const r=b.getBoundingClientRect();b.style.setProperty("--rx",(e.clientX-r.left)+"px");b.style.setProperty("--ry",(e.clientY-r.top)+"px");
  b.classList.remove("kilap");void b.offsetWidth;b.classList.add("kilap");clearTimeout(b._kilap);b._kilap=setTimeout(()=>b.classList.remove("kilap"),320)},{capture:true,passive:true});
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("button,a.btn,summary");if(b&&!b.disabled)getar(10)},true);
function tandaSibuk(){const b=tombolKetuk;if(!b||!b.isConnected)return ()=>{};
  b._sibuk=(b._sibuk||0)+1;if(b._sibuk===1){b._dis=b.disabled;b.disabled=true;b.setAttribute("aria-busy","true")}
  return ()=>{if(--b._sibuk)return;b.removeAttribute("aria-busy");b.disabled=b._dis}}
// Setiap RPC dibatasi BATAS_RPC; lewat batas = dianggap sinyal putus (pesan jelas, tidak memuat tanpa akhir).
const BATAS_RPC=25000,SINYAL="Sinyal lemah, coba lagi.";
const putus=e=>/Failed to fetch|NetworkError|Load failed|network error|Sinyal lemah/i.test((e&&e.message)||String(e));
const errMsg=e=>{if(KoiMfa.sesiHabis(e)){sesiHabis();return KoiMfa.PESAN_HABIS}
  return putus(e)?"Sinyal lemah atau internet putus. Coba lagi.":((e&&e.message)||String(e))};
/* ---------- Draf: isian tidak hilang saat aplikasi ditutup/di-refresh/pindah app ---------- */
// Isian form (hitung stok, belanja, resep, catatan, alasan, jumlah kas, ...) disimpan per HP & akun saat diketik dan
// dipulihkan bila kolom yang sama tampil kosong lagi. Dihapus bila dikosongkan sendiri, bila tombol di kartu yang sama
// berhasil menyimpan ke server, bila Batal/Tidak jadi diketuk, atau setelah 12 jam. Keranjang punya draf sendiri (drafKeranjang).
const ISIAN_LEWAT=new Set(["em","pw","kd","kn","kh","nm","cari-menu","uang","campur","vc","nama-gelas","mfa-kode","hp-member","kode-promo","email-bayar","wa-bayar","mc-kode"]);
const ISIAN_UMUR=12*36e5;
const kunciIsian=()=>"kasir.isian."+(S.user?S.user.id:"");
function bacaIsian(){const x=bacaJson(kunciIsian())||{},t=Date.now();for(const k in x)if(!x[k]||t-x[k].t>ISIAN_UMUR)delete x[k];return x}
const bolehIsian=el=>!!(S.user&&el&&el.id&&el.closest&&el.closest("#app")&&(el.tagName==="TEXTAREA"||(el.tagName==="INPUT"&&!/^(password|file|checkbox|radio|search|hidden|date)$/.test(el.type)))&&!ISIAN_LEWAT.has(el.id));
function kunciKolom(el){const c=el.closest("section,.card,form"),j=c&&c.querySelector("h2,h3");
  return (j?j.textContent.replace(/[\d(),.·…]+/g,"").trim().slice(0,40):"")+(c&&c.dataset.draf||"")+"|"+el.id} // data-draf: kartu yang judulnya hanya beda angka
document.addEventListener("input",e=>{const el=e.target;if(pulihJalan||!bolehIsian(el))return;const x=bacaIsian(),k=kunciKolom(el);
  if(el.value==="")delete x[k];else x[k]={v:el.value.slice(0,2000),t:Date.now()};tulisJson(kunciIsian(),x)},true);
let pulihJalan=false,kartuKlik=[],kartuKlikT=0;
function pulihkanIsian(){if(pulihJalan||!S.user)return;const x=bacaIsian();if(!Object.keys(x).length)return;pulihJalan=true;
  try{for(const el of document.querySelectorAll("#app input[id],#app textarea[id]")){if(el.value!==""||el.disabled||el.readOnly||!bolehIsian(el))continue;
    const d=x[kunciKolom(el)];if(!d)continue;el.value=d.v;el.dispatchEvent(new Event("input",{bubbles:true}))}}
  finally{pulihJalan=false}}
const kolomKartu=b=>{const c=b&&b.closest("section,.card,form");return c?[...c.querySelectorAll("input[id],textarea[id]")].filter(bolehIsian).map(kunciKolom):[]};
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("button");if(!b||!S.user)return;
  kartuKlik=kolomKartu(b);kartuKlikT=Date.now();catatIsiKartu(b);
  if(/^(Batal|Tidak jadi)/i.test(b.textContent.trim())){hapusIsianKartu()}},true);
function hapusIsianKartu(){if(!kartuKlik.length||Date.now()-kartuKlikT>60000)return;const x=bacaIsian();
  for(const k of kartuKlik)delete x[k];tulisJson(kunciIsian(),x);kartuKlik=[]}
// Kolom yang sudah berisi angka lama (jam buka, batas laci, upah): bila gambar ulang di latar tiba saat pemilik mengetik di Atur,
// yang sudah diubah tetap. Tersimpan ke server = dianggap bersih, jadi sesudahnya kolom mengikuti jawaban server.
const kolomAtur=el=>!!el.id&&!/^(file|password|search|radio)$/.test(el.type);
const nilaiKolom=el=>el.type==="checkbox"?el.checked:el.value;
const nilaiAwal=el=>el.type==="checkbox"?el.defaultChecked:el.tagName==="SELECT"?([...el.options].find(o=>o.defaultSelected)||el.options[0]||{value:""}).value:el.defaultValue;
const ambilKetikan=app=>[...app.querySelectorAll("input[id],textarea[id],select[id]")].filter(el=>kolomAtur(el)&&nilaiKolom(el)!==nilaiAwal(el)).map(el=>[el.id,el.tagName,nilaiKolom(el)]);
function pasangKetikan(l){for(const [id,tag,v] of l){const el=$(id);if(!el||el.tagName!==tag)continue;if(el.type==="checkbox")el.checked=v;else if(el.value!==v)el.value=v}}
let isiKartu=[];
function catatIsiKartu(b){const c=S.tab==="atur"&&b.closest("section,.card,form");isiKartu=c?[...c.querySelectorAll("input[id],textarea[id],select[id]")].filter(kolomAtur).map(el=>[el.id,nilaiKolom(el)]):[]}
function bersihkanKartu(){for(const [id,v] of isiKartu){const el=$(id);if(!el||nilaiKolom(el)!==v)continue; // diketik lagi sesudah Simpan ditekan: tetap dijaga
    if(el.type==="checkbox")el.defaultChecked=v;else if(el.tagName==="SELECT")for(const o of el.options)o.defaultSelected=o.value===v;else el.defaultValue=v}isiKartu=[]}
const DIAM_MAKS=30*60*1000; // logout otomatis setelah 30 menit tanpa sentuhan/ketikan

const S={sb:null,user:null,me:null,catalog:null,device:null,screen:"masuk",antre:[],tab:"jual",tutup:null};
let galat="",sibuk=false,emailTerakhir="";
// RPC baca saja (poll, daftar): berhasil tidak menghapus draf isian. Selain itu = menyimpan sesuatu.
const RPC_BACA=/(_list|_status|_me|_queue|_catalog|_catalog_all|_pending|_report|_report_range|_report_extra|_notas|_work|_extra|_summary|_history|_tickets|_backup|_export_notas|_old_photos|_margin|_payroll|_log|_rekap|_week|_setoran|_setoran_saya|_malam_ini|_untuk_kasir|_pengumuman|_larang|_absen_catatan|_pulang_cepat|_masih_masuk|_lama_data|_lama_cari|_member_cari|_member_scan|_member_sakelar|pos_masuk|_masuk_daftar)$/;
// Laporan/backup besar boleh lebih lama.
const BATAS_BESAR=/backup|export|report_range|old_photos|margin|payroll/;
async function rpc(fn,a){const selesai=tandaSibuk(),ac=new AbortController(),h=setTimeout(()=>ac.abort(),BATAS_BESAR.test(fn)?90000:BATAS_RPC);
  try{const q=S.sb.rpc(fn,a||{}),{data,error}=await(q.abortSignal?q.abortSignal(ac.signal):q);
    if(ac.signal.aborted)throw new Error(SINYAL);if(error)throw error;
    if(!RPC_BACA.test(fn)&&!(fn==="pos_aturan_tutup"&&!(a&&a.p))){hapusIsianKartu();bersihkanKartu()}return data}
  catch(e){if(ac.signal.aborted)throw new Error(SINYAL);if(S.me&&S.me.role!=="pemilik"&&fn!=="pos_masuk"&&/^Khusus (kasir|kru|karyawan|staf)/.test(e.message||""))setTimeout(cekIzin,0);throw e}
  finally{clearTimeout(h);selesai()}}
// Nota kasir ini yang masih menunggu dikirim (yang ditolak server tidak dihitung: tetap tersimpan untuk pemilik).
const antrean=async()=>{try{return await window.Antrean.jumlah(S.user&&S.user.id)}catch(e){return 0}};
const BATAS_LUNAS=8000; // Lunas menunggu kiriman paling lama ini, lalu layar Selesai tampil dari data HP
const daring=()=>navigator.onLine!==false;

/* ---------- Simpanan untuk buka tanpa internet ---------- */
const bacaJson=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
const tulisJson=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
function simpanSiap(){tulisJson("kasir.me",{uid:S.user.id,me:S.me,habis:IZ.r&&IZ.r.habis||null});if(S.catalog)tulisJson("kasir.catalog",S.catalog)}
// Kasir yang sama, HP sudah disetujui, katalog ada: boleh berjualan offline dengan data terakhir.
// Persetujuan masuk (kasir/masuk-acc.sql): izin yang sudah habis tidak membuka Kasir, kecuali tokonya masih buka.
function siapOffline(){const m=bacaJson("kasir.me"),c=bacaJson("kasir.catalog");if(!(m&&S.user&&m.uid===S.user.id&&m.me&&m.me.device==="approved"&&c))return null;
  if(m.habis&&!m.me.shift&&Date.now()>new Date(m.habis))return null;
  return {me:m.me,catalog:c}}

/* ---------- Perangkat ---------- */
function deviceId(){let id=localStorage.getItem("kasir.device");
  if(!/^[0-9a-f]{32}$/.test(id||"")){const b=new Uint8Array(16);crypto.getRandomValues(b);
    id=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");localStorage.setItem("kasir.device",id)}
  return id}
function labelUA(){const u=navigator.userAgent;
  const os=(u.match(/Android [\d.]+|iPhone|iPad|Windows|Mac OS X|CrOS|Linux/)||["Perangkat"])[0];
  const b=u.match(/(Edg|OPR|SamsungBrowser|Firefox|CriOS|Chrome|Version)\/(\d+)/);
  const nama=b&&({Edg:"Edge",OPR:"Opera",CriOS:"Chrome",Version:"Safari"}[b[1]]||b[1]);
  return (nama?nama+" "+b[2]+" · ":"")+os}
const sudahDiminta=()=>localStorage.getItem("kasir.device.diminta")==="1";

/* ---------- Layar ---------- */
// Karyawan baru (Tahap 14): daftar akun sendiri + kode undangan 8 angka dari pemilik, langsung jadi kasir.
let modeBaru=false,isiBaru={};
const MG=window.MasukGoogle||null;
function vMasuk(){return `<div class="head masuk-atas"><img class="masuk-karavan" src="../assets/adegan/karavan.svg" alt="" width="830" height="450"><h1 class="merek"><img src="../assets/logo.png" alt="" width="40" height="40">Kasir</h1><span class="small muted">Tjap Dua Koi</span></div>
  <section class="card"><div class="metode" role="group" aria-label="Masuk atau karyawan baru"><button type="button" id="md-masuk" aria-pressed="${!modeBaru}">Sudah punya akun</button><button type="button" id="md-baru" aria-pressed="${modeBaru}">Karyawan baru</button></div>
  <h2>${modeBaru?"Karyawan baru":"Masuk"}</h2>
  ${perluMasuk&&!modeBaru?kabar("lampion","Kamu perlu masuk lagi.","Nota yang belum terkirim tetap aman di HP ini."):""}
  ${modeBaru?`${tanya(`Minta kode 8 angka ke pemilik.`,`Pakai emailmu sendiri dan buat kata sandi baru. Jangan dibagi ke siapa pun.`)}`:""}
  <form id="af">${modeBaru?`<label for="kn">Nama kamu<input id="kn" maxlength="60" autocomplete="name" required value="${esc(isiBaru.nama||"")}"></label><label for="kh">Nomor HP kamu<input id="kh" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="0812 3456 7890" required value="${esc(isiBaru.hp||"")}"></label><label for="kd">Kode undangan<input id="kd" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="8 angka" required value="${esc(isiBaru.kode||"")}"></label>`:""}
  ${MG?MG.blok(CFG.googleClientId,modeBaru?"Daftar dengan Google":"",modeBaru?"":"HP atau iPad bersama? Jangan pakai akun pemilik."):""}<label for="em">Email<input id="em" type="email" autocomplete="username" required value="${esc(emailTerakhir)}"></label>
  <label for="pw">Kata sandi${modeBaru?" (minimal 10 huruf)":""}<input id="pw" type="password" autocomplete="${modeBaru?"new-password":"current-password"}" required${modeBaru?' minlength="10"':""}></label>
  ${sudahDiminta()?"":`<label for="nm">Nama HP ini (opsional)<input id="nm" maxlength="40" autocomplete="off" placeholder="mis. HP kasir depan"></label>`}
  ${galat?`<p class="err" role="alert">${esc(galat)}</p>`:""}
  <button type="submit" class="btn" id="ab">${modeBaru?"Daftar & masuk":"Masuk"}</button></form>
  ${modeBaru?"":`<a class="ke-admin" href="../kolam/admin/">Pemilik? Masuk lewat Admin</a>`}${MG?MG.lepas():""}</section>`}
async function daftarBaru(email,sandi){
  // Akun baru; kalau emailnya sudah pernah daftar (atau konfirmasi email menyala), coba masuk biasa.
  const d=await S.sb.auth.signUp({email,password:sandi});
  if(d.data&&d.data.session)return d.data.user;
  const m=await S.sb.auth.signInWithPassword({email,password:sandi});
  if(!m.error)return m.data.user;
  if(d.error&&!/registered|exists/i.test(d.error.message))throw d.error;
  throw new Error(/not confirmed/i.test(m.error.message)?"Buka email kamu dan klik tautan konfirmasi dulu. Setelah itu kembali ke sini dan isi lagi dengan kode yang sama."
    :"Email ini sudah terdaftar dengan kata sandi lain. Pakai tab Masuk, atau pakai email lain.")}
async function gabung(kode,nama,hp){let h;try{h=await rpc("pos_staff_join",{p_code:kode,p_name:nama,p_phone:hp})}
  catch(x){if(putus(x))throw x;await S.sb.auth.signOut({scope:"local"}).catch(()=>{});S.user=null; // database belum punya fungsi Tahap 14
    throw new Error("Pendaftaran karyawan baru belum aktif. Minta pemilik menjalankan SQL Kasir Koi terbaru.")}
  if(h!=="ok"&&h!=="sudah"){await S.sb.auth.signOut({scope:"local"}).catch(()=>{});S.user=null;
    throw new Error(h==="hp"?"Nomor HP belum benar. Contoh: 0812 3456 7890.":h==="tunggu"?"Terlalu banyak percobaan. Coba lagi 1 jam lagi.":"Kode undangan salah atau sudah kedaluwarsa. Minta kode baru ke pemilik.")}
  modeBaru=false;isiBaru={};toast("Selamat bergabung. Minta pemilik menyetujui HP ini.")}
// Kembali dari Google. Di Kasir biasa sesi ini TIDAK dicatat sebagai sesi pemilik (alat dipakai bersama), jadi pemilik tetap diminta kode.
async function dariGoogle(){const b=MG.hasil.bawa||{};let masuk=false;if(b.baru){modeBaru=true;isiBaru=b}
  try{S.user=await MG.masukkan(S.sb);masuk=true;if(DARI_ADMIN)await rpc("kk_sesi_catat").catch(()=>{});
    if(b.baru&&!await rpc("booth_me"))await MG.amankan(S.sb); // yang sudah karyawan: sandinya miliknya sendiri, tetap
    if(b.baru)await gabung(b.kode,b.nama,b.hp);
    baruMasuk=true;try{await mulai(b.alat||"")}finally{baruMasuk=false}}
  catch(e){if(masuk||!S.user){await S.sb.auth.signOut({scope:"local"}).catch(()=>{});S.user=null;galat=errMsg(e);render()}
    else{toast(errMsg(e),"galat");await mulai("")}}} // batal di Google padahal masih ada yang masuk: tetap di akun itu
function bindMasuk(){if(MG)MG.ikat(CFG.googleClientId,()=>{if(!modeBaru)return {alat:$("nm")?$("nm").value.trim():""};
    for(const id of ["kn","kh","kd"])if(!$(id).reportValidity())return null;return {baru:true,nama:$("kn").value.trim(),hp:$("kh").value,kode:$("kd").value}},m=>{galat=m;render()});
  const ganti=b=>()=>{modeBaru=b;galat="";render()};$("md-masuk").onclick=ganti(false);$("md-baru").onclick=ganti(true);
  $("af").onsubmit=async e=>{e.preventDefault();if(sibuk)return;sibuk=true;$("ab").disabled=true;galat="";
  const nama=$("nm")?$("nm").value.trim():"";emailTerakhir=$("em").value.trim();
  try{if(modeBaru){isiBaru={nama:$("kn").value.trim(),hp:$("kh").value,kode:$("kd").value};
      S.user=await daftarBaru(emailTerakhir,$("pw").value);await gabung(isiBaru.kode,isiBaru.nama,isiBaru.hp)}
    else{const r=await S.sb.auth.signInWithPassword({email:emailTerakhir,password:$("pw").value});
      if(r.error)throw r.error;S.user=r.data.user}
    baruMasuk=true;try{await mulai(nama)}finally{baruMasuk=false}}
  catch(err){galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":errMsg(err);render()}
  finally{sibuk=false;const b=$("ab");if(b)b.disabled=false}}}

/* ---------- Persetujuan masuk: karyawan menunggu pemilik (kasir/masuk-acc.sql) ---------- */
// IZ.r = jawaban server; null = fitur belum dipasang, dimatikan, atau akun pemilik. Penjaganya di database, layar ini hanya memberi tahu.
const IZ={r:null,galat:"",sibuk:false,cek:false};
const LAYAR_IZIN={tunggu:["tunggu","Tunggu pemilik menyetujui","Layar ini terbuka sendiri begitu disetujui."],
  ditolak:["tolak","Belum boleh masuk","Tanya pemilik dulu, baru minta lagi."],
  dikeluarkan:["kunci","Kamu dikeluarkan pemilik","Hubungi pemilik kalau ini keliru."],
  blokir:["kunci","HP ini diblokir pemilik","Minta pemilik membukanya di Atur, Perangkat."],
  pulang:["selesai","Sudah absen pulang","Hati-hati di jalan!"],
  tutup:["selesai","Toko sudah tutup","Terima kasih untuk hari ini."],
  habis:["selesai","Izin hari ini sudah habis","Masih kerja? Minta izin lagi."]};
async function mintaIzin(lagi=false,nama=""){try{const r=await rpc("pos_masuk",{p_device:S.device,p_label:((nama?nama+" · ":"")+labelUA()).slice(0,80),p_lagi:lagi});
    IZ.r=r&&r.nyala?r:null;return !r||r.status==="boleh"}
  catch(e){if(/PGRST202|schema cache|could not find the function/i.test((e.code||"")+(e.message||""))){IZ.r=null;return true}throw e}}
function layarIzin(){S.me={name:IZ.r.nama,role:"kasir",device:"pending"};S.screen="izin";try{localStorage.removeItem("kasir.me")}catch(e){}render();kirimAntrean()}
// Tiap menit, saat aplikasi dibuka lagi, dan begitu server menolak: izin dicabut = kembali ke layar tunggu. Keranjang tersimpan sebagai draf.
async function cekIzin(){if(IZ.cek||!S.user||document.hidden||!daring()||J.sibuk)return;IZ.cek=true;const dulu=S.screen;
  try{const boleh=await mintaIzin();if(!S.user)return;
    if(!boleh){if(dulu!=="izin")simpanDraf();const baru=JSON.stringify(IZ.r);if(dulu!=="izin"||baru!==cekIzin.sidik)layarIzin();cekIzin.sidik=baru}
    else if(dulu==="izin"){J=J0();await mulai("");if(S.screen!=="izin"){getar([30,50,30]);toast("Sudah disetujui. Selamat kerja!","ok")}}}
  catch(e){}finally{IZ.cek=false}}
setInterval(()=>{if(S.screen==="izin"&&IZ.r&&IZ.r.status==="tunggu")cekIzin()},8000);setInterval(()=>{if(IZ.r)cekIzin()},60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&IZ.r)cekIzin()});
function vIzin(){const r=IZ.r,[g,judul,teks]=LAYAR_IZIN[r.status]||LAYAR_IZIN.tunggu,tunggu=r.status==="tunggu",n=S.antre.filter(it=>!it.error&&Antrean.milik(it)===S.user.id).length,
    kode=S.device.slice(0,4).toUpperCase()+"-"+S.device.slice(4,8).toUpperCase(),wa=["tunggu","ditolak","blokir"].includes(r.status)&&linkLaporWa(`Halo, saya ${r.nama||"karyawan"} mau masuk Kasir. Tolong disetujui ya. Kode HP ${kode}.`);
  return `<div class="head"><h1>Kasir</h1><button type="button" class="btn sm ghost" id="out">Keluar</button></div>
  <section class="card izin" data-izin="${esc(r.status)}"><img src="../assets/adegan/masuk-${g}.svg?v=1" width="780" height="440" alt=""><h2 role="status">${esc(judul)}</h2><p>${esc(teks)}</p>
  ${tunggu?`<p class="izin-jam"><b>${esc(waktuHP(r.diminta))}</b><span>${esc(r.nama||"")}, permintaanmu sudah sampai</span></p>${tanya("Tidak dihitung telat kalau langsung absen begitu disetujui.","Jam permintaanmu yang dipakai untuk absen masuk, asal absennya paling lambat 15 menit sesudah disetujui.")}`:""}
  ${n?`<p class="warn" role="status">${n} nota masih dikirim. Jangan hapus aplikasi ini.</p>`:""}${IZ.galat?`<p class="err" role="alert">${esc(IZ.galat)}</p>`:""}
  ${wa?`<a class="btn${tunggu?"":" ghost"}" id="izin-wa" target="_blank" rel="noopener" href="${esc(wa)}">Ingatkan lewat WhatsApp</a>`:""}
  ${tunggu||r.status==="blokir"?`<button type="button" class="btn ghost" id="izin-cek"${IZ.sibuk?" disabled":""}>Cek lagi</button>`:`<button type="button" class="btn${r.status==="habis"?"":" ghost"}" id="izin-lagi"${IZ.sibuk?" disabled":""}>Minta izin lagi</button>`}
  <p class="small muted">Kode HP <span class="kode">${esc(kode)}</span></p>${MG?MG.lepas():""}</section>`}
function bindIzin(){const kerja=async lagi=>{if(IZ.sibuk)return;IZ.sibuk=true;IZ.galat="";render();
    try{if(await mintaIzin(lagi))await mulai("");else{layarIzin();if(!lagi&&IZ.r.status==="tunggu")toast("Belum disetujui. Tunggu sebentar.","info")}}catch(e){IZ.galat=errMsg(e)}finally{IZ.sibuk=false;render()}};
  const c=$("izin-cek"),l=$("izin-lagi");if(c)c.onclick=()=>kerja(false);if(l)l.onclick=()=>kerja(true)}

function vTunggu(){const dicabut=S.me.device==="revoked";
  return `<div class="head"><h1>Kasir</h1><button type="button" class="btn sm ghost" id="out">Keluar</button></div>
  <section class="card"><h2>${dicabut?"HP ini diblokir pemilik":"Menunggu persetujuan pemilik"}</h2>
  <p class="muted">${dicabut?"Minta pemilik membuka blokir HP ini di menu Perangkat.":"HP ini belum boleh dipakai berjualan. Minta pemilik menyetujui perangkat ini, lalu tekan Cek lagi."}</p>
  <p class="small muted">Kode HP: <span class="kode">${esc(S.device.slice(0,4).toUpperCase())}-${esc(S.device.slice(4,8).toUpperCase())}</span> · ${esc(S.me.name||S.user.email)}</p>
  ${dicabut?`<p class="err small" id="sisa-nota" role="alert"></p>`:""}<button type="button" class="btn" id="cek">Cek lagi</button></section>`}
function bindTunggu(){
  if(S.me.device==="revoked"&&!bindTunggu.bersih&&window.KasirTampilan){bindTunggu.bersih=1;(async()=>{
    const n=await antrean().catch(()=>0);
    if(n>0){const p=$("sisa-nota");if(p)p.textContent=`Ada ${n} nota belum terkirim di HP ini. Jangan hapus aplikasi; minta pemilik membuka blokir sebentar supaya nota terkirim.`;return}
    await keluar(true);await KasirTampilan.hapusLokal();toast("HP ini diblokir pemilik. Data kasir di HP ini sudah dibersihkan.")})()}
  $("cek").onclick=async()=>{if(sibuk)return;sibuk=true;$("cek").disabled=true;
  try{await muatMe();if(S.me.device!=="approved")toast("Belum disetujui.")}catch(err){toast(errMsg(err),"galat")}finally{sibuk=false;render()}}}

/* ---------- Jual: menu -> keranjang -> bayar -> foto -> lunas -> QR/WA ---------- */
const rp=n=>KasirKode.rp(n);
const J0=()=>({tahap:"menu",cart:[],sheet:null,opsi:[],online:null,cari:"",nama:"",notaId:null,metode:null,uang:"",campur:"",disc:"",voucher:"",hp:"",pkode:"",email:"",mt:null,wa:"",kirim:"email",waLewat:"",waCat:"",
  foto:null,fotoUrl:null,fotoKunci:false,kode:null,pesan:"",sibuk:false,selesai:null});
let J=J0();
// Draf keranjang (per HP & akun): keranjang/Bayar yang belum Lunas kembali setelah aplikasi ditutup atau di-refresh.
// Foto bukti tidak ikut (diambil lagi). Nota yang sudah masuk antrean offline tidak dipulihkan (sudah Lunas).
const kunciDraf=()=>"kasir.draf."+(S.user?S.user.id:"");
function simpanDraf(){if(!S.user||S.screen!=="jual")return;
  if(!J.cart.length||J.tahap==="selesai"){try{localStorage.removeItem(kunciDraf())}catch(e){}return}
  tulisJson(kunciDraf(),{t:Date.now(),tahap:J.tahap==="bayar"?"bayar":"menu",cart:J.cart,nama:J.nama,metode:J.metode,disc:J.disc,voucher:J.voucher,hp:J.hp,pkode:J.pkode,email:J.email,wa:J.wa,kirim:J.kirim,waLewat:J.waLewat,waCat:J.waCat,
    uang:J.uang,campur:J.campur,online:J.online,notaId:J.notaId,kode:J.kode})}
async function pulihkanDraf(){const d=bacaJson(kunciDraf());if(!d||J.cart.length)return;
  if(!Array.isArray(d.cart)||!d.cart.length||Date.now()-d.t>24*36e5){try{localStorage.removeItem(kunciDraf())}catch(e){}return}
  if(d.notaId&&await Antrean.ambil(d.notaId).catch(()=>null)){try{localStorage.removeItem(kunciDraf())}catch(e){}return}
  J=Object.assign(J0(),{cart:d.cart,nama:d.nama||"",metode:d.metode??null,disc:d.disc||"",voucher:d.voucher||"",hp:d.hp||"",pkode:d.pkode||"",email:d.email||"",wa:d.wa||"",kirim:["scan","email","wa","tolak"].includes(d.kirim)?d.kirim:"email",waLewat:d.waLewat||"",waCat:d.waCat||"",uang:d.uang||"",campur:d.campur||"",
    online:d.online||null,notaId:d.notaId||null,kode:d.kode||null,tahap:d.tahap==="bayar"?"bayar":"menu"});
  toast("Keranjang terakhir dipulihkan.","info")}
const digit=s=>String(s||"").replace(/\D/g,"");
const cat=()=>S.catalog||{items:[],methods:[],discounts:[]};
const metodeAktif=()=>cat().methods.find(m=>String(m.id)===String(J.metode));
// Voucher TK- hanya bisa dicek server: saat offline tidak dipakai.
const voucherDipakai=()=>daring()?J.voucher.trim():"";
// Tahap 23: jenis voucher dari namanya (sama dengan pos__voucher_jenis di server) dan barang yang harus diketuk pertama.
const VC={kode:"",item:null,pakai:null,galat:""};
const jenisVoucher=t=>!t?"bebas":/struk kenangan|photo receipt/i.test(t)?"booth":/\broti\b/i.test(t)?"roti":/^upgrade/i.test(t)?"upgrade":
  /gratis/i.test(t)&&/es teh|size m|teh tarik|minuman/i.test(t)&&!/size l/i.test(t)?"minuman":"bebas";
function selisihUpgrade(){const f=J.cart[0];if(!f||!/^size l/i.test(f.variant))return 0;const it=cat().items.find(i=>i.name===f.item);
  const l=it&&(it.variants||[]).find(v=>v.name===f.variant),m=it&&(it.variants||[]).find(v=>/^size m/i.test(v.name));return l&&m?Math.max(l.price-m.price,0):0}
function cocokVoucher(){if(!voucherDipakai()||VC.kode!==J.voucher.trim().toUpperCase())return "";if(VC.galat)return VC.galat;
  const f=J.cart[0],j=jenisVoucher(VC.item);if(!f)return "";
  if(j==="booth"&&!/struk kenangan/i.test(f.variant))return "Ketuk iPadBooth · Struk Kenangan paling dulu.";
  if(j==="roti"&&f.item!=="Roti (hadiah)")return "Ketuk Roti (hadiah) paling dulu.";
  if(j==="minuman"&&(/^size l|struk kenangan/i.test(f.variant)||f.item==="Roti (hadiah)"||/ipadbooth/i.test(f.item)))return "Ketuk minuman SIZE M (atau Es teh (hadiah)) paling dulu.";
  if(j==="upgrade"&&!selisihUpgrade())return "Ketuk minuman SIZE L paling dulu. Pembeli bayar harga SIZE M.";
  return ""}
let vcTunda;function cekVoucher(){clearTimeout(vcTunda);const k=J.voucher.trim().toUpperCase();if(!/^TK-\S{3,}$/.test(k)||!daring()){VC.kode="";VC.item=null;VC.galat="";return}
  vcTunda=setTimeout(async()=>{try{const v=await rpc("kk_check_voucher",{p_code:k});if(J.voucher.trim().toUpperCase()!==k)return;
    VC.kode=k;VC.item=v&&v.item||null;VC.galat=!v?"Kode voucher tidak ada.":v.used_at?"Voucher ini sudah dipakai.":""}catch(e){VC.kode="";VC.item=null;VC.galat=""}
    if($("vc"))segarBayar()},400)}
// Hitungan sama dengan server: voucher menggratiskan satu porsi baris pertama, lalu diskon dari sisanya.
function hitung(){const sub=J.cart.reduce((a,l)=>a+l.qty*l.price,0);
  const up=voucherDipakai()&&VC.kode===J.voucher.trim().toUpperCase()&&jenisVoucher(VC.item)==="upgrade";
  const vc=voucherDipakai()&&J.cart.length?Math.min(up?selisihUpgrade():J.cart[0].price,sub):0;
  const d=cat().discounts.find(x=>String(x.id)===String(J.disc));
  const dasar=sub-vc;
  const pot0=!d?0:d.kind==="persen"?Math.floor(dasar*d.value/100):Math.min(d.value,dasar);
  // Tahap 27: promo Kolam (dicek server) vs diskon manual: yang lebih besar menang, tidak digabung (sama dengan server)
  const pr=promoData(dasar),pu=pr&&pr.uang&&pr.uang.diskon>pot0?pr.uang:null,pot=pu?0:pot0,pdisk=pu?pu.diskon:0;
  const total=dasar-pot-pdisk,tunai=!!metodeAktif()&&metodeAktif().kind==="tunai",uang=parseInt(digit(J.uang)||"0",10);
  const campur=tunai?0:parseInt(digit(J.campur)||"0",10);
  return {sub,vc,pot,total,tunai,uang,kembali:uang-total,d:pu?null:d,campur,dasar,pu,pdisk,hadiah:pr?pr.hadiah||[]:[]}}
// Tunai tanpa foto bila pemilik mengaturnya (kasir/foto-tunai.sql). Database yang belum punya setelan ini tetap meminta foto.
const perluFoto=()=>(metodeAktif()||{}).kind!=="tunai"||aturanKu().foto_tunai!==false;
function bisaLunas(){const h=hitung();
  return !J.sibuk&&J.cart.length>0&&!!metodeAktif()&&(!!J.foto||!perluFoto())&&(!h.tunai||h.uang>=h.total)&&(h.campur===0||h.campur<h.total)&&promoSiap(h)&&waSiap()}
/* ---------- Tahap 34: nota ke pelanggan wajib (pemilik 19 Des: "email aja utama ... Wa cadangan").
   Urutan: email -> (tidak punya/tidak mau) WA -> (tidak mau juga) alasan, tercatat atas nama kasir. ---------- */
const SCAN="Scan QR sendiri";
const ALASAN_WA={menolak:"Tidak mau kasih email/WA",tidak_punya:"Tidak punya email & WA",lainnya:"Lainnya"};
// Nomor HP WhatsApp seperti server (pos__wa_hp): 628xxxxxxxx; selain itu null.
const waNorm=s=>{const h=hpNorm(s);return h&&/^628\d{7,12}$/.test(h)?h:null};
const waSamar=h=>"0"+h.slice(2,5)+"••••"+h.slice(-3);
// Email seperti server (pos__email): huruf kecil, tanpa spasi.
const emailNorm=s=>{const e=String(s||"").trim().toLowerCase();return e.length<=254&&/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(e)?e:null};
// Pesanan online: tujuan nota datang dari pesanan, kolom di sini boleh kosong.
function waSiap(){if(ujiAktif())return true;
  if(J.kirim==="scan")return true;
  if(J.kirim==="tolak")return !!ALASAN_WA[J.waLewat]&&(J.waLewat!=="lainnya"||J.waCat.trim().length>=3);
  if(J.kirim==="wa")return !!waNorm(J.wa)||!!J.online&&!J.wa.trim();
  return !!J.mt||!!emailNorm(J.email)||!!J.online&&!J.email.trim()}
function vWaInfo(){const v=J.kirim==="wa"?J.wa:J.email;
  if(!v.trim())return J.online?`<span class="muted">Kosong = nota ke kontak di pesanan online.</span>`
    :"";
  if(J.kirim==="wa"){const h=waNorm(J.wa);return h?`<span class="muted">Nota dikirim ke WA ${esc(waSamar(h))} setelah Lunas.</span>`:`<span class="err">Nomor WA belum benar. Contoh: 0812 3456 7890.</span>`}
  const e=emailNorm(J.email),mb=e&&memberEmail.get(e);if(!e&&mcOn("sebut")&&!J.email.includes("@"))return "";
  return e?(mb?`<span class="member-cocok"><b>Member: ${esc(mb)}</b> · nota masuk kartunya saat diklaim</span>`:`<span class="muted">Cek ejaannya bersama pembeli.</span>`):`<span class="err">Email belum benar. Contoh: nama@gmail.com</span>`}
/* Tahap 36: email di Bayar milik member Kolam? Server hanya menjawab nama (tidak pernah email/nomor). Gagal/offline = diam. */
const memberEmail=new Map();let memberEmailT=null;
function cekMemberEmail(){clearTimeout(memberEmailT);const e=emailNorm(J.email);if(!e||memberEmail.has(e)||J.kirim==="wa"||ujiAktif())return;
  memberEmailT=setTimeout(async()=>{try{const r=await rpc("pos_member_email",{p_email:e});if(memberEmail.size>50)memberEmail.clear();memberEmail.set(e,r&&r.nama||"");
    if(emailNorm(J.email)===e){const wi=$("wa-info");if(wi)wi.innerHTML=vWaInfo()}}catch(x){}},450)}
// Isi email cepat: tombol akhiran + tebakan salah ketik (kasir/email-cepat.js). Hanya saran, tidak mengganti diam-diam.
function vEmailBantu(){const E=window.EmailCepat;if(!E)return "";const a=E.akhiran(J.email),t=E.tebak(J.email);
  return (a.length?`<div class="cepat akhir" role="group" aria-label="Lengkapi akhiran email">${a.map(d=>`<button type="button" data-akhir="${esc(d)}">@${esc(d)}</button>`).join("")}</div>`:"")
    +(t&&J.tebakTolak!==J.email.trim().toLowerCase()?`<div class="tebak" role="status"><p>Maksudnya <b>${esc(t)}</b>?</p><div class="cepat"><button type="button" data-tebak="ya">Ya, ganti</button><button type="button" data-tebak="tidak">Sudah benar</button></div></div>`:"")}
/* ---------- Nota member (kasir/nota-member.sql): sebut 4 huruf email atau scan kartu Kolam. Yang disimpan di HP ini hanya
   tiket acak, nama pendek, dan email tersamar. Dua sakelar pemilik; mati atau belum dipasang = layar seperti biasa. ---------- */
const mcOn=x=>!!(S.member&&S.member[x])&&!J.online;
const MC0=()=>({awal:"",hasil:null,banyak:false,galat:""});let MC=MC0(),mcT=null;
async function muatMember(){try{S.member=await rpc("pos_member_sakelar")}catch(e){if(!putus(e))S.member=null}}
const IK_SCAN='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h3v3H8zM14 14h2M14 9h2"/></svg>';
const mcKabar=(g,j,t)=>`<div class="mc-kabar"><img src="../assets/adegan/${g}.svg" alt="" width="64" height="64"><div><b>${j}</b><p>${t}</p></div></div>`;
const mcKoi=i=>`<img src="../assets/koi/kolam/${["kohaku","tancho","ogon"][i]}.webp" alt="" width="28" height="50">`;
function mcCari(){clearTimeout(mcT);const t=J.email.trim().toLowerCase(),lain=()=>{MC=MC0();mcGambar()};
  if(!mcOn("sebut")||t.split("@")[0].length<4||emailNorm(t))return lain();
  if(MC.awal&&t.startsWith(MC.awal)&&!MC.banyak)return; // sudah ketemu, atau pasti tidak ada: tidak menghabiskan jatah cari
  lain();mcT=setTimeout(async()=>{let r;try{r={...await rpc("pos_member_cari",{p_awal:t}),galat:""}}
    catch(e){r={hasil:null,banyak:false,galat:putus(e)?"Tidak ada sinyal. Ketik email lengkap, nota terkirim sendiri nanti.":errMsg(e)}}
    if(J.mt||J.kirim!=="email"||!J.email.trim().toLowerCase().startsWith(t)||emailNorm(J.email))return;MC={awal:t,...r};mcGambar()},500)}
function vMcHasil(){const h=MC.hasil;if(MC.galat)return `<p class="err small">${esc(MC.galat)}</p>`;if(MC.banyak)return `<p class="small">Banyak yang mirip. Ketik satu huruf lagi.</p>`;
  if(!h)return "";if(!h.length)return `<p class="small muted">Belum ada member "${esc(MC.awal)}". Lanjut ketik emailnya.</p>`;
  return `<ul class="mc-daftar">${h.map((x,i)=>`<li><button type="button" data-mc="${i}">${mcKoi(i)}<span><b>${esc(x.nama)}</b>${esc(x.samar)}</span><i>Pilih</i></button></li>`).join("")}</ul>
    ${new Set(h.map(x=>x.nama)).size<h.length?mcKabar("kucing-duduk","Namanya mirip",'Tanya: "Huruf atau angka terakhir sebelum @ apa, Kak?"'):""}<p class="small muted">Belum member? Lanjut ketik emailnya.</p>`}
function mcGambar(){const x=$("mc-hasil");if(x)x.innerHTML=vMcHasil()}
function mcPilih(x,cara){J.mt={tiket:x.tiket,nama:x.nama,samar:x.samar||"",cara};J.kirim="email";J.email="";MC=MC0();render();const g=$("mc-ganti");if(g)g.focus()}
const vMcPilih=()=>`<div class="mc-pilih">${mcKoi(0)}<div><b>${esc(J.mt.nama)}</b>${J.mt.samar?`<span>${esc(J.mt.samar)}</span>`:""}</div><button type="button" id="mc-ganti" aria-label="Ganti, bukan ${esc(J.mt.nama)}">Ganti</button></div>
  <p class="small muted" role="status">${J.mt.cara==="scan"?`${J.mt.samar?"Nota ke emailnya, dan tarikannya":"Notanya"} menunggu di Kolamnya sesudah Lunas.`:"Nota dikirim ke emailnya sesudah Lunas."}</p>`;
function bindMember(){const h=$("mc-hasil"),g=$("mc-ganti"),s=$("mc-scan");
  if(h)h.onclick=e=>{const b=e.target.closest("[data-mc]");if(b)mcPilih(MC.hasil[b.dataset.mc],"sebut")};
  if(g)g.onclick=()=>{J.mt=null;J.email="";MC=MC0();render();const x=$("email-bayar");if(x)x.focus()};
  if(s)s.onclick=scanKartu}
// Pembaca QR: bawaan browser (Chrome Android), atau jsQR (iPhone, Bluefy) yang baru dimuat saat Scan ditekan.
async function pembacaQr(){if("BarcodeDetector" in window){const m=new BarcodeDetector({formats:["qr_code"]});return async v=>(await m.detect(v)).map(x=>x.rawValue)}
  if(!window.jsQR)await new Promise((ok,no)=>{const s=document.createElement("script");s.src="../kolam/vendor/jsqr-1.4.0.js";s.onload=ok;s.onerror=()=>{s.remove();no(new Error("Failed to fetch"))};document.head.append(s)});
  const L=480,c=document.createElement("canvas");c.width=c.height=L;const x=c.getContext("2d",{willReadFrequently:true});
  return v=>{const w=v.videoWidth,h=v.videoHeight,s=Math.min(w,h);if(!s)return [];x.drawImage(v,(w-s)/2,(h-s)/2,s,s,0,0,L,L);const r=jsQR(x.getImageData(0,0,L,L).data,L,L,{inversionAttempts:"dontInvert"});return r?[r.data]:[]}}
async function scanKartu(){const kamera=navigator.mediaDevices&&navigator.mediaDevices.getUserMedia;
  const d=document.createElement("dialog");let arus=null,sibuk=false;d.className="mc-lembar";d.setAttribute("aria-labelledby","mc-judul");
  d.innerHTML=`<form class="sheet" method="dialog"><h2 id="mc-judul" tabindex="-1"${kamera?" autofocus":""}>Scan kartu member</h2><p class="small">Minta pembeli buka Kolam, tab Akun, lalu "Tunjukkan ke kasir".</p>
    <div id="mc-kamera">${kamera?`<div class="mc-lensa"><img class="kc" src="../assets/adegan/kucing-duduk.svg" alt="" width="112" height="112"><video muted playsinline aria-label="Kamera pemindai"></video><u></u><u></u><u></u><u></u></div>`:""}</div>
    <label class="mc-kode" for="mc-kode">${kamera?"Atau ketik":"Ketik"} kode di bawah QR<input id="mc-kode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="7KQ 4MD"></label>
    <p class="err" role="alert"></p><button type="submit" class="btn">Pakai kode ini</button><button type="button" class="sheet-batal">Batal, ketik email saja</button></form>`;
  document.body.append(d);const v=d.querySelector("video"),kode=d.querySelector("#mc-kode"),err=d.querySelector(".err"),tutup=()=>{if(d.open)d.close()};
  const pakai=async k=>{if(sibuk||!k.trim())return;sibuk=true;err.textContent="";
    try{const r=await rpc("pos_member_scan",{p_kode:k});if(!d.open)return;if(r&&r.ok){tutup();getar(15);mcPilih(r,"scan");return}err.textContent="Kode tidak cocok atau sudah ganti. Minta pembeli tunjukkan kode yang baru."}
    catch(e){err.textContent=putus(e)?"Tidak ada sinyal. Batal, lalu ketik emailnya.":errMsg(e)}finally{sibuk=false}};
  d.addEventListener("close",()=>{if(arus)arus.getTracks().forEach(t=>t.stop());arus=null;d.remove();const s=$("mc-scan");if(s)s.focus()});
  d.querySelector("form").onsubmit=e=>{e.preventDefault();pakai(kode.value)};d.querySelector(".sheet-batal").onclick=tutup;d.onclick=e=>{if(e.target===d)tutup()};
  d.showModal();if(!kamera){kode.focus();return}
  try{const a=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"environment"}});if(!d.open){a.getTracks().forEach(t=>t.stop());return}arus=a;v.srcObject=a;v.play().catch(()=>{})}
  catch(e){if(d.open){d.querySelector("#mc-kamera").innerHTML=mcKabar("kucing-nota","Kamera belum diizinkan","Ketik saja kode di HP pembeli.");kode.focus()}return}
  let baca,gagal="";try{baca=await pembacaQr()}catch(e){if(arus)arus.getTracks().forEach(t=>t.stop());arus=null;if(d.open){d.querySelector("#mc-kamera").innerHTML=mcKabar("kucing-nota","Pembaca QR belum termuat","Ketik saja kode di HP pembeli.");kode.focus()}return}
  while(d.open){try{const q=(await baca(v)).find(x=>/^KOI:[0-9a-f]{32}$/.test(x)&&x!==gagal);if(q){await pakai(q);gagal=q}}catch(e){}
    await new Promise(ok=>setTimeout(ok,250))}}
function vWaWajib(){if(ujiAktif())return "";const k=J.kirim;
  const isi=k==="scan"?`<p class="small muted">QR nota muncul sesudah Lunas.</p>`:k==="tolak"?`
    <div class="metode" role="group" aria-label="Alasan tanpa email dan WA">${Object.entries(ALASAN_WA).map(([x,n])=>`<button type="button" data-walewat="${x}" aria-pressed="${J.waLewat===x}">${esc(n)}</button>`).join("")}</div>
    ${J.waLewat==="lainnya"?`<label for="wa-catatan">Alasan singkat (wajib)<input id="wa-catatan" maxlength="80" autocomplete="off" value="${esc(J.waCat)}"></label>`:""}
    <p class="small muted">Dicatat atas nama kamu. Minta pembeli scan QR nota.</p>
    ${J.online?`<button type="button" class="btn sm ghost" data-kirim="email">← Isi email saja</button>`:""}`
  :k==="wa"?`<label for="wa-bayar">No. WhatsApp pelanggan<input id="wa-bayar" type="tel" inputmode="tel" autocomplete="off" maxlength="20" placeholder="0812 3456 7890" value="${esc(J.wa)}"></label>
    <p class="small" id="wa-info" aria-live="polite">${vWaInfo()}</p>
    ${J.online?`<button type="button" class="btn sm ghost" data-kirim="email">← Pakai email</button>`:`<button type="button" class="btn sm ghost" data-kirim="tolak">Tidak bisa semuanya</button>`}`
  :J.mt?vMcPilih():`${mcOn("scan")?`<div class="mc-baris">`:""}<label for="email-bayar">Email pelanggan<input id="email-bayar" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="254" placeholder="${mcOn("sebut")?"mis. rina":"nama@gmail.com"}" value="${esc(J.email)}"></label>${mcOn("scan")?`<button type="button" class="mc-scan" id="mc-scan"${daring()?"":" disabled"}>${IK_SCAN}Scan kartu</button></div>`:""}
    ${mcOn("sebut")?`<div id="mc-hasil" aria-live="polite">${vMcHasil()}</div>`:""}
    <div id="email-bantu">${vEmailBantu()}</div>
    <p class="small" id="wa-info" aria-live="polite">${vWaInfo()}</p>
    ${J.online?`<button type="button" class="btn sm ghost" data-kirim="wa">Tidak punya / tidak mau email → kirim ke WA</button>`:""}`;
  const pilih=J.online?"":`<p class="small">${mcOn("sebut")?`Tanya: "Notanya ke email ya, Kak? Emailnya apa?"`:`Tanya: "Notanya dikirim ke email ya, Kak?" Tidak mau? Tawarkan scan.`}</p><div class="metode kirim-pilih" role="group" aria-label="Cara kirim nota">${[["email","Email"],["scan",mcOn("scan")?"Scan nota":"Scan saja"],["wa","WA"]].map(([x,t])=>`<button type="button" data-kirim="${x}" aria-pressed="${k===x}">${t}</button>`).join("")}</div>`;
  return `<fieldset class="member wa-wajib" id="wa-wajib"><legend>Nota ke pelanggan${J.online?"":" (wajib)"}</legend>${pilih}${isi}</fieldset>`}
/* ---------- Tahap 27: member (opsional) + promo Kolam di layar bayar. Hanya bila pemilik menyalakan member_di_kasir. ---------- */
const promoAktif=()=>!!(S.aturan&&S.aturan.member_di_kasir);
// Nomor HP seperti server: "" = kosong, null = belum benar
function hpNorm(s){let d=digit(s);if(!d)return "";if(d[0]==="0")d="62"+d.slice(1);else if(d[0]==="8")d="62"+d;return /^62\d{8,13}$/.test(d)?d:null}
const kodePromo=()=>J.pkode.toUpperCase().replace(/\s/g,"");
const PR={kunci:"",mau:"",data:null,tunda:null};
const kunciPromo=dasar=>[J.notaId,hpNorm(J.hp),kodePromo(),dasar].join("|");
function promoData(dasar){return promoAktif()&&PR.kunci===kunciPromo(dasar)&&PR.data?PR.data.promo:null}
// Lunas menunggu cek promo selesai (online), supaya total HP sama dengan server
function promoSiap(h){if(!promoAktif())return true;if(J.hp.trim()&&hpNorm(J.hp)===null)return false;return !daring()||PR.kunci===kunciPromo(h.dasar)}
function cekPromo(){if(!promoAktif()||J.tahap!=="bayar")return;const dasar=hitung().dasar,k=kunciPromo(dasar);if(PR.kunci===k||PR.mau===k)return;
  PR.mau=k;clearTimeout(PR.tunda);
  const selesai=d=>{if(PR.mau!==k)return;PR.kunci=k;PR.data=d;PR.mau="";if($("member-info"))segarBayar()};
  if(!daring())return selesai(null);
  PR.tunda=setTimeout(async()=>{let d=null;try{d=await rpc("pos_promo_cek",{p_phone:hpNorm(J.hp)||"",p_kode:kodePromo()||null,p_total:dasar})}catch(e){}selesai(d)},400)}
function vMember(h){if(!promoAktif())return "";if(J.hp.trim()&&hpNorm(J.hp)===null)return `<span class="err">Nomor HP belum benar.</span>`;
  if(daring()&&PR.kunci!==kunciPromo(h.dasar))return `<span class="small muted">Mengecek member & promo...</span>`;
  const d=PR.data||{},m=d.member,p=d.promo||{};
  return `${m?`<p><b>${esc(m.nama)}</b>${m.sahabat?` <span class="lencana kuning">Sahabat Kolam</span>`:""}</p>
    ${m.catatan?`<p class="lencana kuning">Catatan: ${esc(m.catatan)}</p>`:""}
    ${(m.favorit||[]).length?`<div class="small muted">Favorit (ketuk untuk cari di menu)</div><div class="cepat">${m.favorit.map(f=>`<button type="button" data-fav="${esc(f.menu)}">${esc(f.menu)}</button>`).join("")}</div>`:""}`
    :hpNorm(J.hp)&&d.terdaftar===false?`<span class="small muted">Nomor ini belum terdaftar member Kolam Koi.</span>`:""}
  ${h.pu?`<p class="small">Promo <b>${esc(h.pu.nama)}</b> dipakai (−${rp(h.pdisk)})${J.disc?", diskon manual tidak dipakai":""}.</p>`:p.uang?`<p class="small muted">Promo ${esc(p.uang.nama)} lebih kecil dari diskon manual, tidak dipakai.</p>`:""}
  ${h.hadiah.length?`<p class="small">Hadiah: ${h.hadiah.map(x=>esc(x.jenis==="produk"?x.produk:x.nama)).join(", ")}</p>`:""}`}

// Tanda stok habis dari server (bahan tercatat kurang); tetap bisa dijual.
const habis=id=>(cat().sold_out||[]).some(x=>String(x)===String(id));
// Ditandai kru lewat "Habis hari ini" (kasir/menu-mandiri.sql): hilang sendiri saat ganti hari toko. Server lama = tombolnya tidak ada.
let HB=null;const ditandai=id=>!!HB&&(HB.habis||[]).some(x=>String(x)===String(id));
async function muatHabis(){if(!S.user||S.screen!=="jual")return;
  try{const r=await rpc("pos_habis_kini"),b=r&&Array.isArray(r.habis)?r:null;if(JSON.stringify(b)===JSON.stringify(HB))return;HB=b;await muatUlangMenu().catch(()=>{});gambarLatar(()=>diMenuJual()&&!sedangKetik())}catch(e){}}
setInterval(muatHabis,60*1000);
async function setHabis(id){const n=!ditandai(id);try{HB=await rpc("pos_habis_set",{p_variant:Number(id),p_habis:n});await muatUlangMenu().catch(()=>{});toast(n?"Ditandai habis. Besok ada lagi sendiri.":"Ada lagi.")}catch(e){toast(errMsg(e),"galat")}render()}
// Pilihan pesanan (less sugar, extra shot, ...): hanya untuk menu yang memakainya. single = satu per grup.
const opsiKatalog=()=>cat().options||[];
const opsiMenu=it=>it&&it.has_options?opsiKatalog():[];
const opsiHarga=ids=>ids.reduce((a,id)=>{const o=opsiKatalog().find(x=>String(x.id)===String(id));return a+(o?o.price:0)},0);
const opsiLabel=ids=>opsiKatalog().filter(o=>ids.some(id=>String(id)===String(o.id))).map(o=>o.name).join(", ");
function pilihOpsi(id){const o=opsiKatalog().find(x=>String(x.id)===String(id));if(!o)return;
  const ada=J.opsi.some(x=>String(x)===String(o.id));
  if(ada){J.opsi=J.opsi.filter(x=>String(x)!==String(o.id));return}
  if(o.single)J.opsi=J.opsi.filter(x=>{const y=opsiKatalog().find(z=>String(z.id)===String(x));return !(y&&y.grp===o.grp&&y.single)});
  J.opsi.push(o.id)}
function vOpsi(it){const os=opsiMenu(it);if(!os.length)return "";const grp=[...new Set(os.map(o=>o.grp))];
  return grp.map(g=>`<div class="small muted">${esc(g)}</div><div class="metode opsi" role="group" aria-label="${esc(g)}">${os.filter(o=>o.grp===g)
    .map(o=>`<button type="button" data-opsi="${esc(o.id)}" aria-pressed="${J.opsi.some(x=>String(x)===String(o.id))}">${esc(o.name)}${o.price?" +"+rp(o.price):""}</button>`).join("")}</div>`).join("")}
function vSheet(){const it=cat().items.find(i=>String(i.id)===String(J.sheet));if(!it)return "";
  return `<div class="tirai${J.sheetMasuk&&!(J.sheetMasuk=false)?" masuk":""}"><div class="sheet" role="dialog" aria-label="${itemBooth(it)?"Pilih produk":"Pilih ukuran"} ${esc(it.name)}"><h2>${esc(it.name)}</h2>
  ${J.tandai?`<p class="varian-ket">Ketuk yang habis hari ini</p><div class="varian tandai">${(it.variants||[]).map(v=>`<button type="button" data-tandai="${esc(v.id)}" aria-pressed="${ditandai(v.id)}"><b>${esc(v.name)}</b> <span>${ditandai(v.id)?"Habis hari ini":"Ada"}</span></button>`).join("")}</div><button type="button" class="sheet-batal" id="tandai-x">Selesai</button></div></div>`:`${vOpsi(it)}${(it.variants||[]).length?`<p class="varian-ket">Ketuk ${itemBooth(it)?"satu":"ukuran"}, langsung masuk keranjang</p>`:""}<div class="varian">${(it.variants||[]).map(v=>`<button type="button" data-var="${esc(v.id)}"><b>${esc(v.name)}</b> <span>${rp(v.price+opsiHarga(J.opsi))}</span>${ditandai(v.id)?` <span class="lencana merah">habis hari ini</span>`:habis(v.id)?` <span class="lencana merah">stok habis?</span>`:""}</button>`).join("")||`<p class="muted">Belum ada ukuran.</p>`}</div>
  <div class="sheet-kaki">${HB&&(it.variants||[]).length&&!itemBooth(it)?`<button type="button" class="sheet-batal" id="tandai">Tandai habis</button>`:""}<button type="button" class="sheet-batal" id="sheet-x">Batal</button></div></div></div>`}`}
function vKeranjang(){if(!J.cart.length)return `<p class="muted">Keranjang kosong. Pilih menu dulu.</p>`;
  const pop=J.pop;J.pop=null; // baris yang baru ditambah "pop" sekali
  return J.cart.map((l,i)=>`<div class="baris${i===pop?" pop":""}"><div><b>${esc(l.item)}</b> <span class="uk">${esc(l.variant)}</span>${l.opsiLabel?`<div class="small">${esc(l.opsiLabel)}</div>`:""}${l.note?`<div class="small catatan">“${esc(l.note)}”</div>`:""}<div class="small muted">${rp(l.price)} × ${l.qty} = ${rp(l.price*l.qty)}</div></div>
  <div class="qty"><button type="button" data-min="${i}" aria-label="Kurangi satu"${l.qty<=1?" disabled":""}>−</button><span aria-label="Jumlah">${l.qty}</span><button type="button" data-plus="${i}" aria-label="Tambah satu">+</button></div></div>
  <div class="aksi-item"><button type="button" data-note="${i}">Catatan</button><button type="button" data-pisah="${i}">Pisah bill</button><button type="button" data-del="${i}">Hapus</button></div>`).join("")}
// Pesanan online (/menu/, atas nama, WAJIB bayar QRIS dulu): dicek tiap 8 detik saat tab Jual terbuka (20 detik bila
// layar/tab tidak aktif), dan langsung saat Jual dibuka. Pesanan yang pelanggannya sudah ketuk "Saya sudah bayar" di atas
// (bunyi/getar/notifikasi hanya untuk ini); yang belum bayar tampil samar dan kedaluwarsa sendiri setelah 15 menit.
// Terima = cocokkan uang masuk QRIS, lalu isi keranjang (pilihan ikut, struktur sama dengan tambah()) + nama, metode QRIS terkunci.
// Tolak = dua ketuk: Tolak lalu alasan (pelanggan melihat "ditolak" + alasan).
const PO_VER=2; // versi layar kasir untuk pos_preorder_list/take (versi lama diminta memuat ulang)
let PO={data:[],teks:"",tolak:null,baru:"",jalan:false,ts:0};
const ALASAN_TOLAK=[["tidak_dibayar","Pembayaran tidak ditemukan"],["habis_refund","Menu habis — uang dikembalikan"],["iseng","Iseng/salah"],["habis","Habis"],["lainnya","Lainnya"]];
const petaVarian=()=>{const p={};for(const i of cat().items)for(const v of i.variants||[])p[v.id]={i,v};return p};
const poBuka=()=>PO.data.filter(x=>!x.taken_at);           // belum diterima (sudah/menunggu bayar)
const poBayar=()=>PO.data.filter(x=>x.paid_at&&!x.taken_at);
// Sudah diterima <= 2 jam tapi belum ada notanya (mis. jawaban Terima tidak sampai). Disembunyikan bila sedang di keranjang,
// di pesanan tersimpan, atau notanya masih di antrean HP ini.
const poGantung=()=>{const ada=new Set([J.online&&J.online.id,...daftarTahan().map(t=>t.online&&t.online.id),
    ...S.antre.map(it=>it.payload&&it.payload.preorder_id)].filter(Boolean).map(Number));
  return PO.data.filter(x=>x.taken_at&&!ada.has(Number(x.id)))};
// Pemberitahuan "ada yang masuk" (dipakai pesanan online): bunyi WebAudio (setelah sentuhan pertama, bisa dibisukan), getar,
// judul tab berkedip bila tab tidak aktif, notifikasi sistem lewat service worker bila pemilik HP mengizinkan (tombol, tidak otomatis).
const NT={bisu:bacaJson("kasir.po.bisu")===true,dilihat:new Set(bacaJson("kasir.po.dilihat")||[]),audio:null,kedip:null,judul:document.title};
document.addEventListener("pointerdown",()=>{if(NT.audio)return;try{NT.audio=new (window.AudioContext||window.webkitAudioContext)();NT.audio.resume&&NT.audio.resume()}catch(e){}},true);
function bunyiNotif(){if(NT.bisu||!NT.audio)return;
  try{const c=NT.audio,g=c.createGain();g.gain.value=.18;g.connect(c.destination);
    [[988,0],[1319,.22]].forEach(([f,t])=>{const o=c.createOscillator();o.frequency.value=f;o.connect(g);o.start(c.currentTime+t);o.stop(c.currentTime+t+.18)})}catch(e){}}
// Bunyi kasir: "ting" saat item masuk keranjang, dua nada naik saat Lunas. Ikut sakelar Bunyi (NT.bisu) yang sama.
function ting(lunas){if(NT.bisu||!NT.audio||NT.audio.state!=="running")return;
  try{const c=NT.audio,t0=c.currentTime;(lunas?[[1047,0,.18],[1568,.09,.42]]:[[1568,0,.3],[3136,0,.16]]).forEach(([f,t,d])=>{
    const o=c.createOscillator(),g=c.createGain();o.frequency.value=f;g.gain.setValueAtTime(.0001,t0+t);g.gain.exponentialRampToValueAtTime(.08,t0+t+.008);
    g.gain.exponentialRampToValueAtTime(.0001,t0+t+d);o.connect(g);g.connect(c.destination);o.start(t0+t);o.stop(t0+t+d+.02)})}catch(e){}}
function kedipJudul(teks){if(!document.hidden)return;clearInterval(NT.kedip);let on=false;
  NT.kedip=setInterval(()=>{on=!on;document.title=on?teks:NT.judul},1000)}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&NT.kedip){clearInterval(NT.kedip);NT.kedip=null;document.title=NT.judul}});
const notifBisa=()=>"Notification" in window&&"serviceWorker" in navigator;
async function notifSistem(judul,isi){try{if(!notifBisa()||Notification.permission!=="granted"||!document.hidden)return;
  const r=await navigator.serviceWorker.getRegistration();if(r)await r.showNotification(judul,{body:isi,tag:"kasir-masuk",renotify:true,icon:"ikon-192.png"})}catch(e){}}
function beriTahu(judul,isi,n){try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}
  bunyiNotif();kedipJudul(`(${n}) ${judul}`);notifSistem(judul,isi)}
// Poll dengan batas waktu 15 detik supaya PO.jalan selalu kembali false walau jaringan menggantung.
const batasWaktu=(p,ms)=>{let h;return Promise.race([p,new Promise((_,t)=>{h=setTimeout(()=>t(new Error(SINYAL)),ms)})]).finally(()=>clearTimeout(h))};
const diMenuJual=()=>S.tab==="jual"&&J.tahap==="menu";
async function muatPesananMeja(){if(!S.user||!S.me||!S.me.shift||!daring()||PO.jalan)return;PO.jalan=true;PO.ts=Date.now();
  try{const d=await batasWaktu(rpc("pos_preorder_list",{p_ver:PO_VER}),15000),t=JSON.stringify(d);if(t!==PO.teks){
    // hanya pesanan yang sudah ditandai bayar & belum pernah dilihat di HP ini yang berbunyi
    const baru=d.filter(x=>x.paid_at&&!x.taken_at&&!NT.dilihat.has(x.id));PO.data=d;PO.teks=t;if(PO.tolak!=null&&!d.some(x=>x.id===PO.tolak))PO.tolak=null;
    const diMenu=diMenuJual();
    if(baru.length){for(const x of baru)NT.dilihat.add(x.id);tulisJson("kasir.po.dilihat",[...NT.dilihat].slice(-300));
      PO.baru=baru.map(x=>x.name+" ("+x.code+")").join(", ");clearTimeout(PO.h);
      PO.h=setTimeout(()=>{PO.baru="";gambarLatar(diMenuJual)},15000);
      beriTahu("Pesanan sudah dibayar",PO.baru,baru.length);if(!diMenu)toast("Pesanan online sudah dibayar: "+PO.baru)}
    renderTab();if(diMenu)gambarLatar(diMenuJual)}}catch(e){}finally{PO.jalan=false}}
setInterval(()=>{if(S.tab==="jual"&&(!document.hidden||Date.now()-PO.ts>=20000))muatPesananMeja()},8000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S.tab==="jual")muatPesananMeja()});
function hargaBaris(l,m){const ids=(l.options||[]).filter(id=>opsiKatalog().some(o=>String(o.id)===String(id)));return m?(m.v.price+opsiHarga(ids))*(Number(l.qty)||0):0}
function barisPesanan(l,peta){const m=peta[l.variant_id];
  const o=(l.options||[]).map(id=>{const x=opsiKatalog().find(y=>String(y.id)===String(id));return x?x.name:"pilihan tidak ada"});
  return `${esc(l.qty)}× ${esc(m?m.i.name+" "+m.v.name:"menu tidak ada")}${o.length?` (${esc(o.join(", "))})`:""}${habis(l.variant_id)?` <span class="lencana merah">habis?</span>`:""}`}
const notifPerlu=()=>notifBisa()&&Notification.permission==="default";
// ringkas (tidak ada pesanan): hanya tombol yang memang perlu ditekan
const vKontrolPO=ringkas=>`<div class="po-kontrol small"><span class="muted">Pesanan online</span>${ringkas&&!NT.bisu?"":`<button type="button" id="po-suara" aria-pressed="${!NT.bisu}">${NT.bisu?"Suara mati":"Suara nyala"}</button>`}${notifPerlu()?`<button type="button" id="po-notif">Aktifkan notifikasi</button>`:""}</div>`;
const jam=t=>t?esc(new Date(t).toTimeString().slice(0,5)):"";
const vGantung=()=>{const g=poGantung();if(!g.length)return "";const peta=petaVarian();
  return `<section class="card" id="pesanan-gantung"><h2>Diterima tapi belum lunas (${g.length})</h2>${g.map(p=>`<div class="baris"><div><b>${esc(p.name)}</b> <span class="po-kode-kecil">${esc(p.code)}</span>
    <div class="small muted">Diterima ${jam(p.taken_at)} · Total ${rp((p.lines||[]).reduce((a,l)=>a+hargaBaris(l,peta[l.variant_id]),0))} · QRIS</div></div>
    <button type="button" class="btn sm" data-po-lagi="${esc(p.id)}">Muat lagi</button></div>`).join("")}</section>`};
function vPesananMeja(){const buka=poBuka();if(!buka.length)return vGantung()+(NT.bisu||notifPerlu()?vKontrolPO(true):"");const peta=petaVarian(),nb=poBayar().length;
  return vGantung()+`<section class="card" id="pesanan-meja"><h2>Pesanan online (${nb} sudah bayar${buka.length>nb?` · ${buka.length-nb} menunggu bayar`:""})</h2>${PO.baru?`<p class="po-baru" role="status">Sudah bayar: ${esc(PO.baru)}</p>`:""}${buka.map(p=>`<div class="po${p.paid_at?"":" samar"}"><div class="baris"><div>
    <div class="po-nama">${esc(p.name||"(tanpa nama)")}</div><div class="po-kode" aria-label="Kode pesanan ${esc(p.code)}">${esc(p.code)}</div>
    <div class="small muted">Masuk ${jam(p.at)}${p.paid_at?" · ditandai bayar "+jam(p.paid_at):""} · Total ${rp((p.lines||[]).reduce((a,l)=>a+hargaBaris(l,peta[l.variant_id]),0))}</div>
    ${p.paid_at?`<div><span class="lencana kuning">QRIS — cocokkan dengan bunyi speaker / akun merchant</span></div>`:`<div><span class="lencana abu">menunggu bayar</span></div>`}
    <div class="small">${(p.lines||[]).map(l=>barisPesanan(l,peta)).join("<br>")}</div></div>
    <div class="po-aksi">${p.paid_at?`<button type="button" class="btn sm" data-po="${esc(p.id)}">Terima</button>`:""}<button type="button" class="btn sm ghost" data-po-tolak="${esc(p.id)}" aria-expanded="${PO.tolak===p.id}">Tolak</button></div></div>
    ${PO.tolak===p.id?`<p class="small muted">Alasan menolak:</p><div class="metode" role="group" aria-label="Alasan menolak pesanan ${esc(p.name)}">${ALASAN_TOLAK.map(a=>`<button type="button" data-po-alasan="${esc(a[0])}" data-id="${esc(p.id)}">${esc(a[1])}</button>`).join("")}<button type="button" data-po-batal>Batal</button></div>`:""}</div>`).join("")}${vKontrolPO()}</section>`}
// Keranjang bukan lagi pesanan online (kosong atau diganti keranjang lain): lepas kunci metode QRIS.
// Tahan/Pisah bill menyimpan tautannya bersama keranjang (lihat tahanKeranjang).
function lepasOnline(){if(J.online){J.online=null;J.metode=null}}
// Isi keranjang dari pesanan online yang diterima: keranjang lama disimpan (dengan tautannya), metode QRIS terkunci.
function isiPesananOnline(r,qr){if(J.cart.length)tahanKeranjang(J.cart,"Keranjang "+new Date().toTimeString().slice(0,5),J.online);J.cart=[];
  J.berubah=muatBarisPesanan(r.lines||[]);
  J.nama=r.name||"";J.online={id:r.id,code:r.code};J.metode=qr.id;J.disc="";J.voucher="";
  PO.data=PO.data.filter(x=>x.id!==r.id);PO.teks="";PO.tolak=null;renderTab()}
// Baris pesanan online -> keranjang. Menu/pilihan yang sudah tidak ada dibuang dan dilaporkan (true).
function muatBarisPesanan(lines){const peta=petaVarian();let berubah=false;J.naik=true;
  for(const l of lines){const m=peta[l.variant_id];if(!m){berubah=true;continue}
    const asal=(l.options||[]).map(Number);
    const ids=m.i.has_options?asal.filter(id=>opsiKatalog().some(o=>Number(o.id)===id)).sort((a,b)=>a-b):[];
    if(ids.length!==asal.length)berubah=true;
    const note=String(l.note||"").replace(/\s+/g," ").trim().slice(0,60),qty=Math.max(1,Math.min(999,Number(l.qty)||1)),kunci=ids.join(",");
    const ada=!note&&J.cart.find(x=>String(x.vid)===String(m.v.id)&&(x.opsi||[]).join(",")===kunci&&!x.note);
    if(ada)ada.qty=Math.min(ada.qty+qty,999);
    else J.cart.push({vid:m.v.id,item:m.i.name,variant:m.v.name,price:m.v.price+opsiHarga(ids),qty,opsi:ids,opsiLabel:opsiLabel(ids),...(note?{note}:{})})}
  return berubah}
// Pesanan terakhir yang Lunas (untuk tombol Ulangi), per kasir di HP ini.
const pesananTerakhir=()=>{try{return JSON.parse(localStorage.getItem("kasir.terakhir."+(S.user?S.user.id:""))||"[]")}catch(e){return []}};
// Pesanan tersimpan (bayar nanti) & pisah bill: keranjang disimpan di HP ini per kasir (bukan nota, belum dibayar).
const kunciTahan=()=>"kasir.tahan."+(S.user?S.user.id:"");
const daftarTahan=()=>{try{return JSON.parse(localStorage.getItem(kunciTahan())||"[]")}catch(e){return []}};
const simpanDaftarTahan=x=>{try{localStorage.setItem(kunciTahan(),JSON.stringify(x))}catch(e){toast("Penyimpanan HP penuh.")}};
// online = tautan pesanan online ({id, code}) ikut disimpan, supaya metode QRIS & preorder_id tidak hilang.
function tahanKeranjang(baris,nama,online){if(!baris.length)return;const x=daftarTahan(),ada=x.find(t=>t.nama===nama);
  if(ada){ada.cart.push(...baris);if(online&&!ada.online)ada.online=online}else x.push({nama,cart:baris,at:Date.now(),...(online?{online}:{})});simpanDaftarTahan(x)}
const vTahanan=()=>{const x=daftarTahan();if(!x.length)return "";
  return `<section class="card" id="tahanan"><h2>Pesanan tersimpan (${x.length})</h2>${x.map((t,i)=>`<div class="baris"><div><b>${esc(t.nama)}</b><div class="small muted">${t.cart.reduce((a,l)=>a+l.qty,0)} item · ${rp(t.cart.reduce((a,l)=>a+l.qty*l.price,0))}${t.online?` · online ${esc(t.online.code)} (QRIS)`:""}</div></div>
    <div class="qty"><button type="button" class="btn sm" data-tahan-ambil="${i}">Buka</button><button type="button" data-tahan-hapus="${i}" aria-label="Hapus pesanan ${esc(t.nama)}">✕</button></div></div>`).join("")}</section>`};
// Tombol menu; cari = saring nama (tanpa beda huruf besar/kecil); Terlaris = 6 menu terlaris 14 hari (dari server).
// Lencana: habis (pos__sold_out) atau stok tipis (pos_catalog.low_stock, bila server sudah mengirim).
// Stok tipis + resep gram untuk kru: RPC khusus staf pos_stok_untuk_kasir (chat Cek Barang), tanpa rupiah.
// Belum ada / gagal = kosong: lencana stok tipis dan takaran tidak tampil, kasir tetap jalan. Diperbarui tiap 5 menit.
const SK={low_stock:[],recipes:{}};
const sedangKetik=()=>{const f=document.activeElement;return !!f&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)};
async function muatStokKasir(){if(!S.user||S.screen!=="jual")return;
  try{const r=await rpc("pos_stok_untuk_kasir"),lama={low_stock:SK.low_stock,recipes:SK.recipes};
    SK.low_stock=Array.isArray(r&&r.low_stock)?r.low_stock:[];SK.recipes=r&&typeof r.recipes==="object"&&r.recipes||{};
    gambarLatar(()=>KasirKode.perluGambarStok(lama,SK,{adaMenu:diMenuJual()&&!!document.querySelector("#app [data-item]"),mengetik:sedangKetik()}))}catch(e){}}
setInterval(muatStokKasir,5*60*1000);
const tombolMenu=i=>{const l=KasirKode.lencanaMenu(i,cat().sold_out,SK.low_stock);
  // Harga di ubin (hanya tampilan): satu harga, atau "dari" harga termurah bila ukurannya lebih dari satu harga.
  const hs=(i.variants||[]).map(v=>v.price).filter(x=>x!=null),hm=hs.length?Math.min(...hs):null,hg=hm==null?"":`<span class="harga">${hs.some(x=>x!==hm)?"dari ":""}${rp(hm)}</span>`;
  return `<button type="button" data-item="${esc(i.id)}"><span class="nm">${esc(i.name)}</span>${hg}${l==="habis"?` <span class="lencana merah">${i.variants.every(v=>ditandai(v.id))?"habis hari ini":"habis?"}</span>`:l==="tipis"?` <span class="lencana kuning">stok tipis</span>`:""}</button>`};
// Pesanan terakhir (Tahap 26): N menit sebelum jam tutup, pesanan online ditutup server; kasir diberi tahu.
// Jam izin kru malam ini (pemilik menekan Perpanjang malam ini). Dicek tiap menit; server hanya mengirim jamnya sendiri.
let MLM=null;
async function muatMalam(){if(!S.user||!S.me||S.me.role==="pemilik"||document.hidden||!daring())return;
  try{const t=(await rpc("pos_malam_ini",{})).sampai||null;if(t===MLM)return;MLM=t;
    S.aturan=await rpc("pos_aturan_tutup",{}); // jam tutup toko ikut bergeser
    gambarLatar(()=>!sedangKetik())}catch(e){}}
setInterval(muatMalam,60*1000);
const vMalamKru=()=>MLM?`<p class="malam-kru-info" role="status">Malam ini sampai <b>${esc(KasirKode.jamMalam(MLM))}</b></p>`:"";
function vPesanTerakhir(){const a=S.aturan;if(!a||!a.jam_tutup||!a.pesan_terakhir_menit)return "";const t=new Date(a.jam_tutup).getTime(),n=Date.now();
  if(n<t-a.pesan_terakhir_menit*6e4||n>=t)return "";const jam=new Date(t).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Makassar"});
  return `<p class="warn" role="status" id="pesan-terakhir">Pesanan terakhir: pesanan online sudah ditutup. Toko tutup pukul ${esc(jam)}.</p>`}
function vMenu(){const q=J.cari.trim().toLowerCase(),semua=cat().items, // tiket booth ikut di grid (kategori Booth paling bawah): teh + tiket satu keranjang
  items=q?semua.filter(i=>i.name.toLowerCase().includes(q)):semua,kats=[...new Set(items.map(i=>i.category||"Lainnya"))].sort((a,b)=>(/^booth$/i.test(a.trim()))-(/^booth$/i.test(b.trim())));
  const total=J.cart.reduce((a,l)=>a+l.qty*l.price,0);
  const laris=q||semua.length<=6?[]:(cat().popular||[]).map(id=>semua.find(i=>String(i.id)===String(id))).filter(Boolean);
  const tg=S.me&&S.me.target_pct;
  const tk=J.takaran?`<section class="card takaran" role="status" aria-live="polite"><div class="head"><h2>Takaran: ${esc(J.takaran.nama)}</h2><button type="button" class="btn sm ghost" id="tutup-takaran" aria-label="Tutup takaran">Tutup</button></div><p class="takaran-isi">${esc(KasirKode.teksResep(J.takaran.resep))}</p></section>`:"";
  const n=J.cart.reduce((a,l)=>a+l.qty,0);
  // total + Bayar = satu blok yang menempel di atas tab bawah selama ada isi keranjang (kasir.css .kaki)
  return tk+(HB&&HB.online_ditutup?`<p class="warn" role="status" id="online-ditutup">Pesanan online sedang ditutup pemilik.</p>`:"")+vPesananMeja()+vMalamKru()+vPesanTerakhir()+`<div class="jual"><section class="card"><div class="menu-atas"><h2>Menu</h2>${semua.length>6?`<input id="cari-menu" type="search" autocomplete="off" placeholder="Cari menu..." aria-label="Cari menu" value="${esc(J.cari)}">`:""}</div>${tg!=null?`<div class="target" aria-label="Target hari ini ${tg} persen"><span class="small">Target hari ini ${esc(tg)}%</span><span class="batang-luar"><span class="batang" style="width:${Math.min(100,tg)}%"></span></span></div>`:""}
  ${laris.length?`<h3>Terlaris</h3><div class="menu">${laris.map(tombolMenu).join("")}</div>`:""}
  ${items.length?kats.map(k=>`<h3>${esc(k)}</h3><div class="menu">${items.filter(i=>(i.category||"Lainnya")===k)
    .map(tombolMenu).join("")}</div>`).join(""):q?kabar("cari","Menu tidak ditemukan.","Coba satu kata saja, misalnya “milo”.",`<button type="button" class="btn sm ghost" id="hapus-cari">Hapus pencarian</button>`)
    :kabar("gelas","Belum ada menu.","Pemilik menambah menu di halaman pengaturan.")}</section>
  <div class="pesanan"><section class="card"><h2>Keranjang</h2>${vKeranjang()}
  ${J.cart.length?`<button type="button" class="btn ghost" id="tahan">Simpan pesanan (bayar nanti)</button>`:pesananTerakhir().length?`<button type="button" class="btn ghost" id="ulangi">Ulangi pesanan terakhir</button>`:""}</section>
  <div class="card kaki${n?" lekat":""}"><div class="total"><span>Total${n?` (${n})`:""}</span><b${J.naik&&!(J.naik=false)?' class="naik"':""}>${rp(total)}</b></div>
  <button type="button" class="btn" id="bayar"${J.cart.length?"":" disabled"}>Bayar</button></div></div></div>${vTahanan()}${vSheet()}`}

function vBayar(){const c=cat(),h=hitung();
  return `<section class="card"><div class="head"><h2>Bayar</h2><button type="button" class="btn sm ghost" id="balik">← Keranjang</button></div>
  <div id="ringkas">${vRingkas(h)}</div>
  <label for="nama-gelas">Nama di gelas (untuk antrean)<input id="nama-gelas" maxlength="30" autocomplete="off" autocapitalize="words" value="${esc(J.nama)}" placeholder="mis. Budi"></label>
  ${vWaWajib()}
  <div><div class="small muted">Cara bayar</div><div class="metode">${c.methods.map(m=>`<button type="button" data-metode="${esc(m.id)}" aria-pressed="${String(m.id)===String(J.metode)}"${J.online&&m.kind!=="qris"?" disabled":""}>${esc(m.name)}</button>`).join("")}</div>${J.online?`<p class="small">Pesanan online ${esc(J.online.code)}: pastikan uang QRIS sudah masuk sebelum Lunas.</p>`:""}
  ${!J.online&&(metodeAktif()||{}).kind==="qris"?`<figure class="qris-tampil"><img id="qris-toko" src="../menu/qris.png" alt="QRIS Toko Teh Tjap Dua Koi" loading="lazy"><figcaption class="small muted">Hadapkan ke pembeli. Cocokkan uang masuk di aplikasi merchant sebelum Lunas.</figcaption></figure>`:""}</div>
  ${h.tunai?`<div class="tunai"><label for="uang">Uang diterima<input id="uang" inputmode="numeric" autocomplete="off" value="${esc(J.uang)}"></label>
  <div class="cepat"><button type="button" data-cepat="pas">Uang pas</button>${KasirKode.nominalCepat(h.total).map(n=>`<button type="button" data-cepat="${n}">${n/1000}rb</button>`).join("")}</div>
  <p id="kembali" class="kembali">${vKembali(h)}</p></div>`:metodeAktif()?`<div class="tunai"><label for="campur">Sebagian tunai? (opsional, Rp)<input id="campur" inputmode="numeric" autocomplete="off" value="${esc(J.campur)}" placeholder="0"></label>
  <p id="sisa-campur" class="small">${vCampur(h)}</p></div>`:""}
  ${promoAktif()?`<fieldset class="member"><legend>Member (opsional, boleh dikosongkan)</legend>
    <label for="hp-member">No. HP member<input id="hp-member" inputmode="tel" autocomplete="off" placeholder="08..." value="${esc(J.hp)}"></label>
    <label for="kode-promo">Kode promo<input id="kode-promo" autocomplete="off" autocapitalize="characters" value="${esc(J.pkode)}"${daring()?"":" disabled"}></label>
    <div id="member-info" aria-live="polite">${vMember(h)}</div></fieldset>`:""}
  ${c.discounts.some(diskonJam)?`<label for="dk">Diskon (opsional)<select id="dk"><option value="">Tanpa diskon</option>${c.discounts.filter(diskonJam).map(d=>`<option value="${esc(d.id)}"${String(d.id)===String(J.disc)?" selected":""}>${esc(d.name)} (${d.kind==="persen"?esc(d.value)+"%":rp(d.value)})</option>`).join("")}</select></label>
  <div class="cepat diskon-cepat" role="group" aria-label="Diskon cepat">${c.discounts.filter(diskonJam).slice(0,4).map(d=>`<button type="button" data-disc-cepat="${esc(d.id)}" aria-pressed="${String(d.id)===String(J.disc)}">${esc(d.name)}</button>`).join("")}</div>`:""}
  <label for="vc">Voucher TK- (opsional)<input id="vc" autocomplete="off" autocapitalize="characters" placeholder="TK-..." value="${esc(J.voucher)}"${daring()?"":" disabled"}></label>
  <p class="small" id="vc-info" aria-live="polite">${vInfoVoucher()}</p>
  ${daring()?"":`<span class="small muted">Voucher TK- tidak bisa dipakai saat offline.</span>`}
  ${perluFoto()?`<div class="fotobox"><button type="button" class="btn ghost" id="foto"${J.fotoKunci?" disabled":""}>${J.fotoKunci?"Foto terkunci":J.foto?"Ganti foto bukti":"Ambil foto bukti"}</button>
  ${J.fotoKunci?`<span class="small muted">Foto sudah terunggah sebagai bukti nota ini, tidak bisa diganti.</span>`:""}
  ${petunjukFoto()?`<p class="small petunjuk" id="foto-petunjuk">${esc(petunjukFoto())}</p>`:""}
  ${J.fotoUrl?`<img class="prat" src="${esc(J.fotoUrl)}" alt="Pratinjau foto bukti">`:`<span class="small muted">Foto bukti wajib sebelum Lunas.</span>`}</div>`:""}
  <p class="err" id="pesan" role="alert">${esc(J.pesan)}</p>
  <button type="button" class="btn lunas" id="lunas">Lunas</button></section>`}
// Happy hour: diskon berjam tampil hanya di jamnya (WITA). Server memeriksa lagi.
function diskonJam(d){if(d.hour_from==null||d.hour_to==null||d.hour_from===d.hour_to)return true;
  const h=new Date(Date.now()+8*36e5).getUTCHours();return d.hour_from<d.hour_to?h>=d.hour_from&&h<d.hour_to:h>=d.hour_from||h<d.hour_to}
// Apa yang difoto sebagai bukti, menurut jenis metode bayar.
const PETUNJUK_FOTO={tunai:"Foto uang + pesanan di meja",qris:"Foto layar pembayaran berhasil",transfer:"Foto bukti transfer"};
const petunjukFoto=()=>{const m=metodeAktif();return m?PETUNJUK_FOTO[m.kind]||"":""};
function vRingkas(h){return `${h.vc?`<div class="rg"><span>Voucher (1 porsi gratis)</span><span>−${rp(h.vc)}</span></div>`:""}
  ${h.pot?`<div class="rg"><span>Diskon ${esc(h.d.name)}</span><span>−${rp(h.pot)}</span></div>`:""}
  ${h.pdisk?`<div class="rg"><span>Promo ${esc(h.pu.nama)}</span><span>−${rp(h.pdisk)}</span></div>`:""}
  <div class="total"><span>Total</span><b>${rp(h.total)}</b></div>`}
// Bayar campur: tunai diterima pas (tanpa kembalian), sisanya lewat metode non-tunai yang dipilih.
function vCampur(h){if(!h.campur)return "";if(h.campur>=h.total)return `<span class="err">Bagian tunai harus lebih kecil dari total.</span>`;
  return `Tunai ${rp(h.campur)} + ${esc(metodeAktif().name)} ${rp(h.total-h.campur)}`}
function vKembali(h){if(!h.uang)return "";return h.kembali>=0?`Kembalian ${rp(h.kembali)}`:`Kurang ${rp(-h.kembali)}`}
function vInfoVoucher(){if(!voucherDipakai()||VC.kode!==J.voucher.trim().toUpperCase())return "";const m=cocokVoucher();
  return m?`<span class="err">${esc(m)}</span>`:VC.item?`Voucher: ${esc(VC.item)}`:""}
function segarBayar(){const h=hitung();simpanDraf();const vi=$("vc-info");if(vi)vi.innerHTML=vInfoVoucher();
  $("ringkas").innerHTML=vRingkas(h);const k=$("kembali");if(k)k.textContent=vKembali(h);const c=$("sisa-campur");if(c)c.innerHTML=vCampur(h);
  const mi=$("member-info");if(mi)mi.innerHTML=vMember(h);const wi=$("wa-info");if(wi)wi.innerHTML=vWaInfo();const ebt=$("email-bantu");if(ebt)ebt.innerHTML=vEmailBantu();cekMemberEmail();
  $("lunas").disabled=!bisaLunas()||!!cocokVoucher();cekPromo()}

// Mode uji HP ini (dinyalakan pemilik, terbatas waktu): nota latihan, tidak dihitung di mana pun.
const ujiAktif=()=>!!(S.me&&S.me.test_until&&new Date(S.me.test_until).getTime()>Date.now());
const vBannerUji=()=>ujiAktif()?`<p class="uji-banner" role="status">MODE UJI sampai ${esc(waktuHP(S.me.test_until))}: nota ini latihan, tidak dihitung. Laporan bahan tidak perlu.</p>`:"";
// Centang sukses (SVG digambar) hanya pada tampilan pertama layar Lunas; render ulang (nomor, tiket) tidak mengulanginya.
function vCentang(s){const main=!s.centang;s.centang=true;
  return `<div class="centang${main?" main":""}" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg></div>`}
// Tahap 34: status kirim nota (dari server: r.kirim = email:antre, wa:mati, lewat, ...).
// Email/WA otomatis mati atau gagal: kasir menekan "Kirim nota ke WA" (bila ada nomor) atau minta pembeli scan QR.
const kirimOk=r=>/^(email|wa):(antre|sudah|besok)$/.test(r.kirim||"");
const perluWaManual=(s,r)=>!!waNorm(s.wa||"")&&!s.antre&&!kirimOk(r)&&r.kirim!=="online";
function vWaStatus(s,r){const t=x=>`<p class="small wa-status" id="wa-status" role="status">${x}</p>`;
  if(s.scan)return t("Minta pembeli scan QR di atas.");
  if(s.waLewat)return t(`Tanpa email/WA (${esc(ALASAN_WA[s.waLewat]||"")}), sudah tercatat. Minta pembeli scan QR di atas.`);
  if(s.mt){const n=esc(s.mt.nama);if(s.antre)return t("Nota dikirim setelah nota tersimpan di server.");
    if(r.kirim==="member_habis")return t(`<b>Pilihan member sudah kedaluwarsa.</b> Notanya tetap jadi. Minta pembeli scan QR di atas.`);
    if(r.kirim==="kartu")return t(`<b>Nota menunggu di Kolam ${n}.</b>`);
    if(r.kirim==="email:antre"||r.kirim==="email:sudah")return t(`<b>Nota dikirim otomatis ke email ${n}</b> (±1 menit).${s.mt.cara==="scan"?" Tarikannya menunggu di Kolam.":""}`)}
  if(r.kirim==="email:besok")return t(`<b>Nota masuk antrean email.</b> Kuota email hari ini habis, jadi nota terkirim besok pagi. Pembeli juga bisa scan QR di atas.`);
  if(kirimOk(r))return t(`<b>Nota dikirim otomatis ke ${r.kirim.startsWith("email")?"email":"WA"} pelanggan</b> (±1 menit).`);
  if(r.kirim==="online")return t(`Nota dikirim ke kontak yang diisi pelanggan di pesanan online.`);
  if(r.kirim==="email:penuh")return t(`<b>Kuota email hari ini penuh.</b> Minta nomor WA, isi di bawah, lalu tekan "Kirim nota ke WA". Atau minta pembeli scan QR.`);
  if(s.antre&&(s.email||waNorm(s.wa||"")))return t(`Nota dikirim setelah nota tersimpan di server.`);
  if(perluWaManual(s,r))return t(`<b>Tekan "Kirim nota ke WA"</b> sekarang. Kirim otomatis toko sedang tidak jalan.`);
  if(s.email||s.mt)return t(`<b>Email otomatis sedang tidak jalan.</b> Minta pembeli scan QR di atas.`);
  return ""}
function vSelesai(){const s=J.selesai,r=s.hasil,K=KasirKode;
  if(s.uji)return `<section class="card selesai">${vCentang(s)}<h2>Nota UJI</h2><p class="small muted">${r.no?`Nota <b class="kode">${esc(r.no)}</b>`:"Tersimpan di HP, akan terkirim otomatis"}</p>
  <div class="total"><span>Total</span><b>${rp(r.total)}</b></div>
  ${s.tunai&&r.change!=null?`<p class="kembali besar">Kembalian ${rp(r.change)}</p>`:""}
  <p class="muted">Latihan saja: tidak masuk omzet, kas, stok, atau kartu koi.</p>
  <div class="aksi">${tombolCetak()}<button type="button" class="btn" id="baru">Nota baru</button></div></section>`;
  // QR = nota online (/nota/): rincian nota + tarik kartu koi dengan kode yang sama. Tanpa kode (Rp0): tanpa nota online.
  const ada=r.code_status==="aktif"||r.code_status==="ditahan",tautan=ada?K.urlNota(s.kode):"";
  const na=K.antrean(r.no);
  return `<section class="card selesai">${vCentang(s)}<h2>Lunas</h2>${na!=null?`<p class="no-antre" aria-label="Nomor antrean ${na}">Antrean <b>${na}</b>${s.nama?` <span class="nama-antre">${esc(s.nama)}</span>`:""}</p>`:""}${s.antre?`<p class="antre">Tersimpan di HP, akan terkirim otomatis</p>`:`<p class="small muted">Nota <b class="kode">${esc(r.no)}</b></p>`}
  <div class="total"><span>Total</span><b>${rp(r.total)}</b></div>
  ${s.tunai&&r.change!=null?`<p class="kembali besar">Kembalian ${rp(r.change)}</p>`:""}
  ${s.tiket&&s.tiket.length?`<div class="tiket-booth" role="status"><p class="small">Tiket iPadBooth (${s.tiket.length} sesi), tunjukkan ke pelanggan:</p>
    <p class="kode besar">${s.tiket.map(esc).join(" · ")}</p><p class="small muted">Pelanggan mengetik kode ini di iPad booth.</p></div>`:""}
  ${s.tunggu!=null?`<p class="small" id="tunggu">Perkiraan siap ± ${esc(s.tunggu)} menit (${esc(s.depan)} pesanan di depan)</p>`:""}
  ${tautan?`<div class="qr" aria-label="QR nota online dan tarik kartu koi" data-link="${esc(tautan)}">${K.qrSvg(tautan)}</div>
  ${ada?`<p class="tengah-teks small">Kode: <span class="kode" id="kode-klaim">${esc(K.tampil(s.kode))}</span></p>`:""}
  <p class="small muted tengah-teks">Hadapkan layar ke pembeli: <b>"Kak, scan QR-nya ya. Poinnya bisa ditukar minuman gratis."</b></p>
  <div class="kirim-wa">${vWaStatus(s,r)}<label for="wa-pelanggan">No. WhatsApp pelanggan<input id="wa-pelanggan" type="tel" inputmode="tel" autocomplete="off" maxlength="20" placeholder="08..." value="${esc(s.wa||"")}"></label>
  <a class="btn${perluWaManual(s,r)?"":" ghost"}" id="kirim-wa" target="_blank" rel="noopener" href="${esc(K.linkWaPelanggan(s.wa||"",{no:r.no,total:r.total,kode:s.kode}))}">Kirim nota ke WA</a>
  <div class="aksi2"><button type="button" class="btn ghost" id="bagi-nota" data-link="${esc(tautan)}">Bagikan tautan nota</button>
  <a class="btn ghost" id="email-nota" href="mailto:?subject=${encodeURIComponent("Nota Tjap Dua Koi "+(r.no||""))}&amp;body=${encodeURIComponent("Nota kamu: "+tautan)}">Kirim lewat email</a></div></div>`:""}
  ${r.code_status==="ditahan"?`<p class="muted">Kartu muncul setelah pemilik melepas tahanan.</p>`:""}
  ${r.code_status==="tidak_ada"?`<p class="muted">Total Rp0: tidak ada kartu koi untuk nota ini.</p>`:""}
  <div class="aksi">${tombolCetak()}<button type="button" class="btn" id="baru">Nota baru</button></div></section>`}

// Setelan jarang dipakai + Keluar di balik satu tombol, supaya tidak tersenggol saat melayani. Tertutup bila mengetuk di luar.
let alatBuka=false;
document.addEventListener("toggle",e=>{if(e.target.id==="alat")alatBuka=e.target.open},true);
const tutupAlat=()=>{const a=$("alat");if(a&&a.open){a.open=false;alatBuka=false}};
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#alat"))tutupAlat()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")tutupAlat()});
// iPad: tinggi panel pesanan ikut posisi gulir, jadi total + Bayar selalu terlihat utuh.
const ukurPesanan=()=>{const j=document.querySelector(".jual");if(j)j.style.setProperty("--atas",Math.max(12,Math.round(j.getBoundingClientRect().top))+"px")};
// Selama jari menekan tidak diukur ulang: panel yang memanjang memindahkan Bayar dari bawah jari. Disusul oleh lepasJari.
const ukurGulir=()=>{if(!jariH)ukurPesanan()};
addEventListener("scroll",ukurGulir,{passive:true});addEventListener("resize",ukurGulir);
function vJual(){
  const de=document.documentElement.classList,T=window.KasirTampilan,al=(id,teks,on)=>`<button type="button" id="${id}"${on==null?"":` aria-pressed="${on}"`}>${teks}</button>`;
  const kepala=`<div class="head"><h1>Kasir</h1><span class="kru">${esc(S.me.name||S.user.email)}</span><details class="alat" id="alat"${alatBuka?" open":""}><summary>Lainnya</summary><div class="alat-isi">
    <a href="panduan/">Panduan</a>${al("huruf","Huruf besar",de.contains("besar"))}${al("cepat","Tanpa animasi",de.contains("cepat"))}${al("bunyi","Bunyi",!NT.bisu)}${T?al("tema",`Tema: ${T.NAMA_TEMA[T.tema()]}`):""}${al("out","Keluar")}</div></details></div>${vSkema()}${vBannerUji()}`;
  // Laporan bahan buka: Jual terkunci sampai selesai (tab "bahan" hanya ada selama perlu).
  if(S.me.shift&&S.tab==="jual"&&perluBuka())S.tab="bahan";else if(S.tab==="bahan"&&!perluBuka())S.tab="jual";
  const P=window.KasirPemilik,h=P&&P.view(S.tab);if(h!=null)return kepala+h; // layar pemilik (pemilik.js)
  if(S.tab==="booth")return kepala+vBooth();
  if(S.tab==="antrean")return kepala+vAntrean();
  if(!S.me.shift)return kepala+`<div class="aksi"><button type="button" class="btn ghost" id="ke-antrean">Lihat antrean pesanan</button></div>`+vUang()+vTanpaShift();
  if(S.tab==="nota")return kepala+vSpot()+vUang()+vNota();
  if(S.tab==="kas")return kepala+vSpot()+vUang()+vKas();
  if(S.tab==="bahan")return kepala+vSpot()+vUang()+vBuka();
  return kepala+vSpot()+(J.tahap==="menu"?vUang():"")+(J.tahap==="bayar"?vBayar():J.tahap==="selesai"?vSelesai():vMenu())}

// Takaran: resep gram per ukuran ({variant_id: [{name, qty, unit}]}) dari katalog kasir bila server sudah mengirimnya.
const resepUkuran=vid=>((SK.recipes||{})[vid])||null;
function tambah(v,it,opsi){J.naik=true;getar(12);ting();{const r=resepUkuran(v.id);J.takaran=r&&r.length?{nama:`${it.name} ${v.name}`,resep:r}:null}const ids=[...(opsi||[])].map(Number).sort((a,b)=>a-b),kunci=ids.join(",");
  const l=J.cart.find(x=>String(x.vid)===String(v.id)&&(x.opsi||[]).join(",")===kunci&&!x.note);
  if(l){l.qty=Math.min(l.qty+1,999);J.pop=J.cart.indexOf(l)}
  else{J.cart.push({vid:v.id,item:it.name,variant:v.name,price:v.price+opsiHarga(ids),qty:1,opsi:ids,opsiLabel:opsiLabel(ids)});J.pop=J.cart.length-1}}
// Harga/menu berubah di server: muat ulang katalog, hitung ulang harga keranjang, buang baris yang sudah tidak ada.
async function muatUlangMenu(){S.catalog=await rpc("pos_catalog");tulisJson("kasir.catalog",S.catalog);
  const peta={};for(const i of S.catalog.items)for(const v of i.variants||[])peta[v.id]={i,v};
  if(J.disc&&!S.catalog.discounts.some(d=>String(d.id)===String(J.disc)))J.disc="";
  if(J.metode&&!S.catalog.methods.some(m=>String(m.id)===String(J.metode)))J.metode=J.online?null:S.catalog.methods.length?S.catalog.methods[0].id:null;
  const opsiAda=l=>(l.opsi||[]).every(id=>opsiKatalog().some(o=>String(o.id)===String(id)))&&(!(l.opsi||[]).length||peta[l.vid].i.has_options);
  J.cart=J.cart.filter(l=>peta[l.vid]&&opsiAda(l)).map(l=>{const {i,v}=peta[l.vid];
    return {...l,item:i.name,variant:v.name,price:v.price+opsiHarga(l.opsi||[]),opsiLabel:opsiLabel(l.opsi||[])}})}

function bangunPayload(){const h=hitung(),m=metodeAktif();
  return {id:J.notaId,device:S.device,client_at:new Date().toISOString(),offline:false,
    lines:J.cart.map(l=>({variant_id:l.vid,qty:l.qty,options:l.opsi&&l.opsi.length?l.opsi:undefined,note:l.note||undefined})),discount_id:J.disc&&!h.pu?Number(J.disc):null,
    voucher_code:voucherDipakai()||null,method_id:m.id,total:h.total,cash_received:h.tunai?h.uang:null,cash_part:h.campur||0,
    photo_path:perluFoto()?`${S.user.id}/${J.notaId}.jpg`:null,customer_phone:promoAktif()&&hpNorm(J.hp)||null,code:J.kode,test:ujiAktif(),customer_name:J.nama.trim().slice(0,30),
    ...(J.online?{preorder_id:J.online.id}:{}),
    ...(ujiAktif()?{}:J.kirim==="scan"?{kirim_lewat:"lainnya",kirim_catatan:SCAN}:J.kirim==="tolak"?{kirim_lewat:J.waLewat,kirim_catatan:J.waLewat==="lainnya"?J.waCat.trim().slice(0,80):""}
      :J.kirim==="wa"?{wa_phone:waNorm(J.wa)||null}:J.mt?{member_tiket:J.mt.tiket}:{email:emailNorm(J.email)||null}),
    ...(promoAktif()&&PR.kunci===kunciPromo(h.dasar)&&PR.data?{promo:true,promo_kode:kodePromo()||null}:{})}}
// Baris untuk teks nota ke WA toko: seperti nota di server (voucher = 1 porsi baris pertama gratis).
function barisNota(){const l=J.cart.map(x=>({qty:x.qty,item:x.item,variant:x.variant+(x.opsiLabel?" ("+x.opsiLabel+")":"")+(x.note?" “"+x.note+"”":""),price:x.price}));
  if(voucherDipakai()&&l.length){const f=l[0],up=VC.kode===J.voucher.trim().toUpperCase()&&jenisVoucher(VC.item)==="upgrade",
    v={...f,qty:1,variant:f.variant+(up?" (upgrade voucher)":" (voucher)"),price:up?Math.max(f.price-selisihUpgrade(),0):0};
    if(f.qty>1){l[0]={...f,qty:f.qty-1};l.push(v)}else l[0]=v}
  return l}
// Lunas: nota (dengan kode klaim dan foto) selalu masuk antrean dulu, lalu dicoba dikirim.
// Gagal jaringan: layar Selesai tetap tampil dari data HP. Ditolak server: nota dibuang dari antrean, kasir memperbaiki.
async function lunas(){if(!bisaLunas())return;J.sibuk=true;J.pesan="";segarBayar();$("lunas").textContent="Menyimpan...";$("lunas").setAttribute("aria-busy","true");
  const p=bangunPayload(),h=hitung(),m=metodeAktif();
  const s={id:p.id,tunai:h.tunai,baris:barisNota(),metode:m.name,kode:p.code,antre:true,uji:p.test,nama:p.customer_name,wa:p.wa_phone||"",email:p.email||"",mt:p.member_tiket?J.mt:null,waLewat:p.kirim_lewat||"",scan:p.kirim_catatan===SCAN,
    at:new Date().toISOString(),sub:h.sub-h.vc,diskon:h.pot+h.pdisk,promo:h.pu?h.pu.nama:null,hadiah:h.hadiah.map(x=>x.jenis==="produk"?x.produk:x.nama),uang:h.tunai?h.uang:null,
    hasil:{no:null,total:h.total,change:h.tunai?h.uang-h.total:null,code_status:h.total>0&&!p.test?"aktif":"tidak_ada"}};
  try{await Antrean.simpan({id:p.id,uid:S.user.id,payload:p,foto:p.photo_path?J.foto:null,fotoPath:p.photo_path,dibuat:Date.now()})}
  catch(err){J.sibuk=false;J.pesan="Nota gagal disimpan di HP: "+errMsg(err);render();return}
  J.fotoKunci=!!p.photo_path; // sejak masuk antrean, foto ini bukti nota ini
  // Nota baru dikirim lebih dulu dari sisa antrean. Bila lama (sinyal lemah), jangan tahan kasir:
  // layar Selesai tampil dari data HP, kiriman tetap jalan dan memperbarui layar setelah selesai.
  let setelahDulu;const dulu=new Promise(ok=>{setelahDulu=ok});
  const jalan=Antrean.kirimSemua(S.sb,{uid:S.user.id,dulu:p.id,setelahDulu});
  jalan.then(terapkanHasil,()=>{}).then(segarBilah);
  const r=await Promise.race([dulu,jalan,new Promise(ok=>setTimeout(()=>ok(null),BATAS_LUNAS))]).catch(()=>null)||{hasil:{},ditolak:{}};
  const tolak=r.ditolak[p.id];
  if(tolak){await Antrean.hapus(p.id).catch(()=>{});
    if(/Harga berubah|muat ulang menu/i.test(tolak)){try{await muatUlangMenu();J.pesan="Harga menu berubah. Menu sudah dimuat ulang dan total dihitung ulang. Periksa lagi, lalu tekan Lunas.";
      if(!J.cart.length)J.tahap="menu"}catch(e2){J.pesan=errMsg(e2)}}
    else J.pesan=tolak}
  else{const ok=r.hasil[p.id];
    if(ok)Object.assign(s,{hasil:ok.hasil,kode:ok.kode,antre:false});
    // pesanan online: nomor WA yang diisi pelanggan di /menu/ (khusus staf, hanya setelah Lunas terkirim), tidak disimpan di HP
    if(J.online&&!s.uji&&!s.antre)rpc("pos_preorder_phone",{p_id:J.online.id}).then(hp=>{
      if(J.selesai===s&&typeof hp==="string"&&hp&&!s.wa){s.wa=hp;render(true)}}).catch(()=>{});
    else{const it=await Antrean.ambil(p.id).catch(()=>null);if(it)s.kode=it.payload.code}
    J.selesai=s;J.tahap="selesai";getar(15);ting(true);KasirCetak.arsipkan(dataStruk(s));
    {const c=KasirCetak.setelan();
      if(c.otomatis&&!s.uji)setTimeout(()=>{if(J.selesai===s)cetakStruk(dataStruk(s))},400);
      else if(c.label!=="mati"&&!s.uji)setTimeout(()=>{if(J.selesai===s)cetakLabel(dataStruk(s))},400)}
    try{localStorage.setItem("kasir.terakhir."+S.user.id,JSON.stringify(J.cart.map(l=>({...l,note:""}))))}catch(e){}
    // perkiraan tunggu: pesanan yang belum siap di antrean × ±3 menit (rata-rata kasar)
    // tiket iPadBooth dibuat server saat nota lunas memuat item booth (booth/setup.sql)
    if(!s.uji&&!s.antre&&daring())rpc("booth_tiket_nota",{p_nota:s.id}).then(t=>{
      if(J.selesai===s&&Array.isArray(t)&&t.length){s.tiket=t.map(x=>x.code);render(true)}}).catch(()=>{});
    if(!s.uji&&daring())rpc("pos_queue",{}).then(q=>{const depan=q.filter(o=>o.state!=="siap"&&o.id!==s.id).length;
      if(J.selesai===s){s.depan=depan;s.tunggu=Math.max(2,(depan+1)*3);render(true)}}).catch(()=>{});
    if(J.fotoUrl)URL.revokeObjectURL(J.fotoUrl);J.fotoUrl=null;J.foto=null}
  J.sibuk=false;await segarBilah();render()}

function bindJual(){bindUang();
  if(window.KasirPemilik&&window.KasirPemilik.bind(S.tab))return;
  if(S.tab==="booth"){bindBooth();return}
  if(S.tab==="antrean"){bindAntrean();return}
  const ka=$("ke-antrean");if(ka)ka.onclick=()=>pindahTab("antrean");
  if(!S.me.shift){bindTanpaShift();return}
  bindSpot();bindBuka();
  if(S.tab==="nota"){bindNota();return}
  if(S.tab==="kas"){bindKas();bindKirim();return}
  if(S.tab==="bahan")return; // tab Laporan bahan: hanya isian bahan
  if(J.tahap==="selesai"){$("baru").onclick=()=>{J=J0();render()};bindCetak(()=>dataStruk(J.selesai));
    const wi=$("wa-pelanggan"),wl=$("kirim-wa");
    const bn=$("bagi-nota");if(bn)bn.onclick=async()=>{const u=bn.dataset.link; // nomor/email pelanggan tidak disimpan
      try{if(navigator.share){await navigator.share({title:"Nota Tjap Dua Koi",url:u});return}await navigator.clipboard.writeText(u);toast("Tautan nota disalin","ok")}
      catch(e){if(!e||e.name!=="AbortError")toast("Tautan: "+u,"ok")}};
    if(wi&&wl)wi.oninput=()=>{const s=J.selesai,r=s.hasil||{};s.wa=wi.value;wl.href=KasirKode.linkWaPelanggan(wi.value,{no:r.no,total:r.total,kode:s.kode})};
    return}
  if(J.tahap==="bayar"){bindBayar();return}
  if(J.online&&!J.cart.length)lepasOnline();
  document.querySelectorAll("[data-item]").forEach(b=>b.onclick=()=>{J.sheet=b.dataset.item;J.opsi=[];J.tandai=false;J.sheetMasuk=true;render()});
  const tn=$("tandai");if(tn)tn.onclick=()=>{J.tandai=true;render()};const tx=$("tandai-x");if(tx)tx.onclick=()=>{J.tandai=false;J.sheet=null;render()};
  document.querySelectorAll("[data-tandai]").forEach(b=>b.onclick=()=>setHabis(b.dataset.tandai));
  document.querySelectorAll("[data-opsi]").forEach(b=>b.onclick=()=>{pilihOpsi(b.dataset.opsi);render()});
  document.querySelectorAll("[data-po]").forEach(b=>b.onclick=async()=>{b.disabled=true;
    try{const qr=cat().methods.find(m=>m.kind==="qris");if(!qr)throw new Error("Metode QRIS belum aktif. Minta pemilik menyalakannya di Atur.");
      const r=await rpc("pos_preorder_take",{p_id:Number(b.dataset.po),p_ver:PO_VER});isiPesananOnline(r,qr);getar(15);
      toast(J.berubah?"Pesanan diterima, tapi ada menu/pilihan yang sudah tidak ada. Periksa lagi.":"Pesanan diterima. Periksa lalu Bayar (QRIS).")}
    catch(e){toast(errMsg(e),"galat");PO.teks="";muatPesananMeja()}render()});
  document.querySelectorAll("[data-po-lagi]").forEach(b=>b.onclick=async()=>{b.disabled=true;
    try{const qr=cat().methods.find(m=>m.kind==="qris");if(!qr)throw new Error("Metode QRIS belum aktif. Minta pemilik menyalakannya di Atur.");
      isiPesananOnline(await rpc("pos_preorder_reload",{p_id:Number(b.dataset.poLagi),p_ver:PO_VER}),qr);toast("Pesanan dimuat lagi. Periksa lalu Bayar (QRIS).")}
    catch(e){toast(errMsg(e),"galat");PO.teks="";muatPesananMeja()}render()});
  document.querySelectorAll("[data-po-tolak]").forEach(b=>b.onclick=()=>{const id=Number(b.dataset.poTolak);PO.tolak=PO.tolak===id?null:id;render()});
  const pos=$("po-suara");if(pos)pos.onclick=()=>{NT.bisu=!NT.bisu;tulisJson("kasir.po.bisu",NT.bisu);render()};
  const pon=$("po-notif");if(pon)pon.onclick=async()=>{try{await Notification.requestPermission()}catch(e){}render()};
  const pob=document.querySelector("[data-po-batal]");if(pob)pob.onclick=()=>{PO.tolak=null;render()};
  document.querySelectorAll("[data-po-alasan]").forEach(b=>b.onclick=async()=>{b.disabled=true;const id=Number(b.dataset.id);
    try{await rpc("pos_preorder_reject",{p_id:id,p_reason:b.dataset.poAlasan});PO.data=PO.data.filter(x=>x.id!==id);PO.teks="";renderTab();toast("Pesanan ditolak.")}
    catch(e){toast(errMsg(e),"galat");PO.teks="";muatPesananMeja()}PO.tolak=null;render()});
  const ul=$("ulangi");if(ul)ul.onclick=()=>{lepasOnline();J.cart=pesananTerakhir();muatUlangMenu().catch(()=>{}).then(render)};
  const th=$("tahan");if(th)th.onclick=()=>{const n=prompt("Nama pesanan (mis. Meja 3 / Budi):","Meja "+(daftarTahan().length+1));if(n===null)return;
    tahanKeranjang(J.cart,(n.trim()||"Pesanan").slice(0,30),J.online);J.cart=[];lepasOnline();toast("Pesanan disimpan.");render()};
  document.querySelectorAll("[data-pisah]").forEach(b=>b.onclick=()=>{const i=Number(b.dataset.pisah),l=J.cart[i];if(!l)return;
    const n=prompt("Pindahkan ke bill/pesanan bernama:","Bill 2");if(n===null)return;
    tahanKeranjang([l],(n.trim()||"Bill 2").slice(0,30),J.online);J.cart.splice(i,1);toast("Item dipindah ke pesanan "+(n.trim()||"Bill 2")+".");render()});
  document.querySelectorAll("[data-tahan-ambil]").forEach(b=>b.onclick=()=>{const x=daftarTahan(),t=x[Number(b.dataset.tahanAmbil)];if(!t)return;
    x.splice(Number(b.dataset.tahanAmbil),1);simpanDaftarTahan(x);
    if(J.cart.length)tahanKeranjang(J.cart,"Keranjang "+new Date().toTimeString().slice(0,5),J.online); // keranjang sekarang ikut disimpan
    lepasOnline();J.cart=t.cart;
    if(t.online){const qr=cat().methods.find(m=>m.kind==="qris");J.online=t.online;J.metode=qr?qr.id:null}
    muatUlangMenu().catch(()=>{}).then(render)});
  document.querySelectorAll("[data-tahan-hapus]").forEach(b=>b.onclick=()=>{const x=daftarTahan(),i=Number(b.dataset.tahanHapus);
    if(!confirm(`Hapus pesanan tersimpan "${x[i]&&x[i].nama}"?`))return;x.splice(i,1);simpanDaftarTahan(x);render()});
  const hc=$("hapus-cari");if(hc)hc.onclick=()=>{J.cari="";render();const c=$("cari-menu");if(c)c.focus()};
  const cm=$("cari-menu");if(cm)cm.oninput=()=>{J.cari=cm.value;const pos=cm.selectionStart;render();const c2=$("cari-menu");if(c2){c2.focus();c2.setSelectionRange(pos,pos)}};
  // Catatan per item (mis. nama di cup): maks 60 huruf (sama dengan catatan dari pesanan online)
  document.querySelectorAll("[data-note]").forEach(b=>b.onclick=()=>{const l=J.cart[Number(b.dataset.note)];if(!l)return;
    const t=prompt("Catatan untuk item ini (mis. nama di cup):",l.note||"");if(t===null)return;l.note=t.replace(/\s+/g," ").trim().slice(0,60);render()});
  document.querySelectorAll("[data-var]").forEach(b=>b.onclick=()=>{const it=cat().items.find(i=>String(i.id)===String(J.sheet));
    const v=it&&(it.variants||[]).find(x=>String(x.id)===b.dataset.var);if(v)tambah(v,it,opsiMenu(it).length?J.opsi:[]);J.sheet=null;J.opsi=[];render()});
  const sx=$("sheet-x");if(sx)sx.onclick=()=>{J.sheet=null;render()};
  document.querySelectorAll("[data-min]").forEach(b=>b.onclick=()=>{const l=J.cart[b.dataset.min];if(l&&l.qty>1){l.qty--;jejakKeranjang("kurang",l,1)}render()});
  document.querySelectorAll("[data-plus]").forEach(b=>b.onclick=()=>{const l=J.cart[b.dataset.plus];if(l){l.qty=Math.min(l.qty+1,999);J.pop=Number(b.dataset.plus);J.naik=true}render()});
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{const l=J.cart[Number(b.dataset.del)];if(l)jejakKeranjang("hapus",l,l.qty);J.cart.splice(Number(b.dataset.del),1);if(!J.cart.length)lepasOnline();render()});
  $("bayar").onclick=()=>{if(!J.cart.length)return;getar(12);if(!J.notaId){J.notaId=crypto.randomUUID();J.kode=KasirKode.buat()}
    if(!J.metode&&cat().methods.length)J.metode=cat().methods[0].id;J.pesan="";J.tahap="bayar";render()}}
function bindBayar(){
  $("balik").onclick=()=>{J.tahap="menu";render()};
  const qi=$("qris-toko");if(qi)qi.onerror=()=>{qi.closest("figure").hidden=true}; // gambar QRIS belum diunggah: sembunyikan
  document.querySelectorAll("[data-metode]").forEach(b=>b.onclick=()=>{const m=cat().methods.find(x=>String(x.id)===b.dataset.metode);
    if(J.online&&(!m||m.kind!=="qris"))return;J.metode=b.dataset.metode;render()});
  const u=$("uang");if(u)u.oninput=()=>{J.uang=u.value;segarBayar()};
  const ng=$("nama-gelas");if(ng)ng.oninput=()=>{J.nama=ng.value;simpanDraf()};
  const cp=$("campur");if(cp)cp.oninput=()=>{J.campur=digit(cp.value).slice(0,9);segarBayar()};
  document.querySelectorAll("[data-cepat]").forEach(b=>b.onclick=()=>{
    J.uang=String(b.dataset.cepat==="pas"?hitung().total:b.dataset.cepat);$("uang").value=J.uang;segarBayar()});
  const dk=$("dk");if(dk)dk.onchange=()=>{J.disc=dk.value;segarBayar();tandaiDiskon()};
  const tandaiDiskon=()=>document.querySelectorAll("[data-disc-cepat]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.discCepat===String(J.disc))));
  document.querySelectorAll("[data-disc-cepat]").forEach(b=>b.onclick=()=>{J.disc=String(J.disc)===b.dataset.discCepat?"":b.dataset.discCepat; // ketuk lagi = lepas
    if(dk)dk.value=J.disc;segarBayar();tandaiDiskon()});
  const hm=$("hp-member");if(hm)hm.oninput=()=>{J.hp=hm.value.slice(0,20);segarBayar()};
  const wb=$("wa-bayar");if(wb)wb.oninput=()=>{J.wa=wb.value.slice(0,20);segarBayar()};
  bindMember();const eb=$("email-bayar");if(eb)eb.oninput=()=>{J.email=eb.value.slice(0,254);segarBayar();mcCari()};
  const ebt=$("email-bantu");if(ebt)ebt.onclick=e=>{const b=e.target.closest("button");if(!b||!window.EmailCepat)return;
    if(b.dataset.akhir)J.email=EmailCepat.lengkapi(J.email,b.dataset.akhir);
    else if(b.dataset.tebak==="ya")J.email=EmailCepat.tebak(J.email)||J.email;
    else J.tebakTolak=J.email.trim().toLowerCase();
    const x=$("email-bayar");if(x){x.value=J.email;x.focus()}segarBayar();mcCari()};
  document.querySelectorAll("[data-kirim]").forEach(b=>b.onclick=()=>{J.kirim=b.dataset.kirim;if(J.kirim!=="tolak"){J.waLewat="";J.waCat=""}render();
    const x=$(J.kirim==="wa"?"wa-bayar":"email-bayar");if(x)x.focus()});
  document.querySelectorAll("[data-walewat]").forEach(b=>b.onclick=()=>{J.waLewat=b.dataset.walewat;render();const c=$("wa-catatan");if(c)c.focus()});
  const wc=$("wa-catatan");if(wc)wc.oninput=()=>{J.waCat=wc.value.slice(0,80);segarBayar()};
  const kp=$("kode-promo");if(kp)kp.oninput=()=>{J.pkode=kp.value.slice(0,20);segarBayar()};
  const mi=$("member-info");if(mi)mi.onclick=e=>{const b=e.target.closest("[data-fav]");if(!b)return;J.cari=b.dataset.fav;J.tahap="menu";render()};
  $("vc").oninput=e=>{J.voucher=e.target.value;cekVoucher();segarBayar()};
  if($("foto"))$("foto").onclick=async()=>{try{const f=await KasirFoto.ambil();const k=await KasirFoto.kecilkan(f);
      if(J.fotoUrl)URL.revokeObjectURL(J.fotoUrl);J.foto=k;J.fotoUrl=URL.createObjectURL(k);J.pesan="";render()}
    catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat")}};
  $("lunas").onclick=lunas;segarBayar()}

/* ---------- Shift: buka toko, terima laci ---------- */
const B0=()=>({modal:"",hitung:"",sibuk:false,pesan:"",hasil:null});
let B=B0();
const angka=s=>parseInt(digit(s)||"0",10);
// Absen masuk/pulang (selfie wajib, lokasi bila diizinkan HP), jadwal 7 hari, jam kerja bulan ini.
let AB={data:null,sibuk:false,muat:false,pesan:"",gagal:false};
async function muatAbsen(){if(AB.muat||AB.gagal||!daring())return;AB.muat=true;await kirimAntreAbsen();const a=S.aturan||{};
  try{const[d,l,k,pg]=await Promise.all([rpc("pos_my_work",{}),rpc("pos_libur_larang",{}).catch(()=>[]),rpc("pos_absen_koreksi_list",{}).catch(()=>null),
      a.pengumuman_on?rpc("pos_pengumuman",{}).catch(()=>null):null]);
    AB.larang=l||[];AB.kor=k;AB.pg=pg;AB.data=d;if(d.last)try{localStorage.setItem("kasir.absenAkhir."+S.user.id,d.last.kind)}catch(e){}}catch(e){AB.gagal=true}AB.muat=false;if(AB.data)render(true)}
/* Absen tanpa sinyal (Tahap 29, sakelar absen_offline): absen + foto disimpan di HP, terkirim sendiri saat ada sinyal.
   Server mengoreksi jam HP yang salah (selisih > 5 menit ditandai untuk pemilik). shortcut: foto di localStorage (maks 6 absen); IndexedDB bila perlu lebih. */
const AQ_KEY=()=>"kasir.absenAntre."+(S.user&&S.user.id);
const aqAmbil=()=>{try{return JSON.parse(localStorage.getItem(AQ_KEY())||"[]")}catch(e){return []}};
const aqSimpan=l=>{try{localStorage.setItem(AQ_KEY(),JSON.stringify(l));return true}catch(e){return false}};
const aturanKu=()=>S.aturan||(()=>{try{return JSON.parse(localStorage.getItem("kasir.aturan")||"null")||{}}catch(e){return {}}})();
const putusJaringan=e=>!daring()||/fetch|network|Load failed|NetworkError|timeout/i.test(String(e&&e.message||e));
function jenisAbsen(){const q=aqAmbil();if(q.length)return q[q.length-1].kind==="masuk"?"pulang":"masuk";
  let last=AB.data&&AB.data.last?AB.data.last.kind:null;if(!last)try{last=localStorage.getItem("kasir.absenAkhir."+S.user.id)}catch(e){}
  return last==="masuk"?"pulang":"masuk"}
async function simpanAbsenHP(kind,foto){const c=await lokasi(),url=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(foto)});
  const l=aqAmbil();if(l.length>=6){AB.pesan="Sudah 6 absen menunggu sinyal. Cari sinyal dulu.";return}
  l.push({kind,t:Date.now(),foto:url,lat:c?Math.round(c.latitude*1e5)/1e5:null,lng:c?Math.round(c.longitude*1e5)/1e5:null});
  if(!aqSimpan(l)){AB.pesan="Memori HP penuh, absen belum tersimpan. Hapus foto lama atau cari sinyal.";return}
  try{localStorage.setItem("kasir.absenAkhir."+S.user.id,kind)}catch(e){}
  toast(`Tanpa sinyal: absen ${kind} disimpan di HP, terkirim sendiri saat ada sinyal.`)}
// data: URL -> Blob tanpa fetch (CSP connect-src tidak mengizinkan data:).
const dataKeBlob=u=>{const b=atob(u.slice(u.indexOf(",")+1)),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:"image/jpeg"})};
let AQ_KIRIM=false;
async function kirimAntreAbsen(){if(AQ_KIRIM||!S.user||!daring())return;const l=aqAmbil();if(!l.length)return;AQ_KIRIM=true;
  try{while(l.length){const x=l[0],blob=dataKeBlob(x.foto),path=`${S.user.id}/absen-${acak()}.jpg`;
      const {error}=await S.sb.storage.from("bukti").upload(path,blob,{contentType:"image/jpeg",upsert:false});if(error)throw error;
      try{const r=await rpc("pos_attend_offline",{p_kind:x.kind,p_photo_path:path,p_lat:x.lat,p_lng:x.lng,p_device:S.device,p_at_hp:new Date(x.t).toISOString(),p_hp_now:new Date().toISOString()});
        toast(`Absen ${x.kind} tanpa sinyal terkirim${r&&r.jam_hp_beda?" (jam HP beda, ditandai untuk pemilik)":""}.`)}
      catch(e){if(putusJaringan(e))throw e;toast(`Absen ${x.kind} tanpa sinyal ditolak: ${errMsg(e)}. Minta koreksi absen.`,"galat")}
      l.shift();aqSimpan(l)}
    AB.data=null;AB.gagal=false}catch(e){}
  AQ_KIRIM=false;render()}
window.addEventListener("online",()=>setTimeout(kirimAntreAbsen,2000));
function vAntreAbsen(){const q=aqAmbil();if(!q.length)return "";
  return `<p class="warn" id="absen-antre" role="status">${q.length} absen menunggu sinyal: ${q.map(x=>`${esc(x.kind)} ${esc(new Date(x.t).toTimeString().slice(0,5))}`).join(", ")}</p>`}
// Pemilik 22 Des: tidak ada tombol alasan telat untuk kru; menit telat tercatat otomatis untuk pemilik.
function vPengumuman(){const p=AB.pg;if(!p||!aturanKu().pengumuman_on)return "";
  return `<section class="card" id="pengumuman" role="status"><div class="head"><h3>Pengumuman dari pemilik</h3><span class="small muted">${esc(waktuHP(p.at))}</span></div>
    <p>${esc(p.isi)}</p><button type="button" class="btn sm" id="pengumuman-baca">Sudah dibaca</button></section>`}
const lokasi=()=>new Promise(ok=>{if(!navigator.geolocation)return ok(null);
  navigator.geolocation.getCurrentPosition(p=>ok(p.coords),()=>ok(null),{timeout:6000,maximumAge:60000})});
function vAbsen(){const d=AB.data;
  if(!d&&!daring()&&aturanKu().absen_offline){const ps=jenisAbsen()==="pulang";
    return `<section class="card" id="absen"><div class="head"><h3>Absen</h3><span class="small muted">Tanpa sinyal</span></div>
    ${AB.pesan?`<p class="err">${esc(AB.pesan)}</p>`:""}
    <button type="button" class="btn${ps?" ghost":""}" id="absen-btn"${AB.sibuk?" disabled":""}>${AB.sibuk?"Menyimpan...":ps?"Absen pulang (selfie)":"Absen masuk (selfie)"}</button>
    ${vAntreAbsen()}<p class="small muted">Absen disimpan di HP dan terkirim sendiri saat ada sinyal.</p></section>`}
  if(!d){if(!AB.muat&&!AB.gagal)setTimeout(muatAbsen,0);return ""}
  const masuk=jenisAbsen()==="pulang",hari=["Min","Sen","Sel","Rab","Kam","Jum","Sab"];
  return `${vPengumuman()}<section class="card" id="absen"><div class="head"><h3>Absen</h3><span class="small muted">${d.last?`${masuk?"Masuk":"Pulang"} ${esc(waktuHP(d.last.at))}`:"Belum pernah absen"}</span></div>
  ${AB.pesan?`<p class="err">${esc(AB.pesan)}</p>`:""}
  ${IZ.r&&!masuk?`<p class="warn">Absen dalam 15 menit sesudah disetujui, supaya tidak dihitung telat.</p>`:""}
  <button type="button" class="btn${masuk?" ghost":""}" id="absen-btn"${AB.sibuk?" disabled":""}>${AB.sibuk?"Menyimpan...":masuk?"Absen pulang (selfie)":"Absen masuk (selfie)"}</button>
  ${vAntreAbsen()}
  ${vMalamKru()}
  <p class="small muted">Jam kerja bulan ini ${esc(d.hours_month)} jam</p>
  ${(d.schedule||[]).length?`<div class="small">Jadwal: ${d.schedule.map(s=>`${hari[new Date(s.day+"T00:00:00").getDay()]} ${esc(s.day.slice(8))} ${s.off?"<b>libur</b>":`${esc(s.start)}-${esc(s.end)}`}`).join(" · ")}</div>`:""}
  ${vLiburSaya(d)}${vKoreksi()}</section>`}
/* Layar sesudah tutup toko atau serah laci: yang masih tercatat masuk absen pulang di sini, tanpa membuka toko lagi. */
function vPulang(){const d=AB.data,q=vAntreAbsen();if(!d&&!AB.muat&&!AB.gagal&&daring())setTimeout(muatAbsen,0);
  if(jenisAbsen()!=="pulang"){const l=d&&d.last;
    return l&&l.kind==="pulang"&&Date.now()-new Date(l.at)<12*36e5?`<section class="card" id="absen"><p role="status"><b>Sudah absen pulang ${esc(jamPulang(l.at))}.</b> Hati-hati di jalan!</p></section>`:q&&`<section class="card" id="absen">${q}</section>`}
  return `<section class="card" id="absen"><h2>Absen pulang dulu</h2>${AB.pesan?`<p class="err" role="alert">${esc(AB.pesan)}</p>`:""}
    <button type="button" class="btn" id="absen-btn"${AB.sibuk?" disabled":""}>${AB.sibuk?"Menyimpan...":"Absen pulang (selfie)"}</button>${q}</section>`}
const jamPulang=t=>new Date(t).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"});
const bolehKeluar=()=>jenisAbsen()==="pulang"?"":" Kamu bisa keluar.";
/* ---------- Ajukan libur (kru): hari biasa H-3, Sabtu/Minggu & hari khusus H-7 (angka dari setelan pemilik).
   Terlambat atau bentrok tetap terkirim dengan tanda; sakit/darurat boleh mendadak dengan foto atau keterangan. ---------- */
const LB0=()=>({buka:false,hari:"",jenis:"libur",alasan:"",foto:null,fotoUrl:null,sibuk:false,pesan:""});
let LB=LB0();
const STATUS_LIBUR={menunggu:"menunggu pemilik",ok:"disetujui",ditolak:"ditolak"};
function batasLibur(d,hari){if(!hari)return null;const r=d.rules||{},t=new Date(Date.now()+8*36e5).toISOString().slice(0,10);
  const dow=new Date(hari+"T00:00:00Z").getUTCDay(),ramai=dow===0||dow===6||(d.special||[]).includes(hari);
  const selisih=Math.round((new Date(hari+"T00:00:00Z")-new Date(t+"T00:00:00Z"))/864e5),butuh=ramai?r.h_ramai:r.h_biasa;
  return {ramai,butuh,telat:LB.jenis==="libur"&&selisih<butuh}}
// Jatah libur per bulan (Tahap 22). null = tanpa batas / data lama.
function jatahLibur(d,hari){const q=d.kuota;if(!q)return null;const b=(hari||new Date(Date.now()+8*36e5).toISOString()).slice(0,7),x=(q.bulan||{})[b];if(!x||!x.maks)return null;
  return {maks:x.maks,pakai:Number(x.pakai||0),bulan:b,sakit:!!q.sakit,potong:Number(x.potong??q.potong??0)}}
const teksBulan=b=>new Date(b+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});
function vLiburSaya(d){const saya=(d.leave||[]).map(l=>`<div class="rg"><span>${esc(l.day.slice(5))} · ${esc(l.kind)}${l.late?" · terlambat":""}${l.clash?" · bentrok":""}</span>
    <span class="lencana ${l.status==="ditolak"?"merah":l.status==="menunggu"?"kuning":"hijau"}">${esc(STATUS_LIBUR[l.status]||l.status)}</span></div>`).join("");
  const jn=jatahLibur(d),jatah=jn?`<p class="small" id="libur-jatah">Libur bulan ini: <b>${esc(jn.pakai)} dari ${esc(jn.maks)}</b>${jn.potong?`. Libur lebih dari jatah memotong gaji ${rp(jn.potong)} per hari.`:""}</p>`:"";
  const ll=(AB.larang||[]).slice(0,5),larang=ll.length?`<p class="small" id="libur-larang">Tidak boleh libur: ${ll.map(x=>`${esc(x.day.slice(8))}/${esc(x.day.slice(5,7))}${x.note?` (${esc(x.note)})`:""}`).join(", ")}</p>`:"";
  if(!LB.buka)return `${jatah}${larang}${saya?`<div id="libur-saya"><div class="small muted">Pengajuan libur</div>${saya}</div>`:""}<button type="button" class="btn sm ghost" id="libur-buka">Ajukan libur / sakit</button>`;
  const lr=LB.jenis==="libur"&&(AB.larang||[]).find(x=>x.day===LB.hari);
  const b=batasLibur(d,LB.hari),r=d.rules||{},jh=jatahLibur(d,LB.hari),lebih=!!(jh&&LB.hari&&(LB.jenis==="libur"||jh.sakit)&&jh.pakai>=jh.maks),penuh=lebih&&!jh.potong;
  return `<div id="libur-form"><h3>Ajukan libur</h3>
    <div class="metode" role="group" aria-label="Jenis"><button type="button" data-ljenis="libur" aria-pressed="${LB.jenis==="libur"}">Libur</button><button type="button" data-ljenis="sakit" aria-pressed="${LB.jenis==="sakit"}">Sakit / darurat</button></div>
    <label for="libur-hari">Tanggal<input id="libur-hari" type="date" value="${esc(LB.hari)}"></label>
    <p class="small muted">${LB.jenis==="sakit"?"Untuk hari ini atau besok. Lampirkan foto (surat dokter, dll.) atau tulis keterangan.":`Hari biasa minimal H-${esc(r.h_biasa)}, Sabtu/Minggu & hari khusus H-${esc(r.h_ramai)}. Maksimal ${esc(r.maks)} kru libur per hari.`}</p>
    ${jh&&LB.hari?`<p class="${penuh?"err":"small"}">Libur ${esc(teksBulan(jh.bulan))}: ${esc(jh.pakai)} dari ${esc(jh.maks)}${penuh?". Jatah bulan itu sudah habis, pilih tanggal di bulan lain atau bicarakan dengan pemilik.":""}</p>`:""}
    ${lebih&&!penuh?`<p class="warn">Jatah bulan itu sudah habis. Kalau libur ini disetujui, gaji dipotong ${rp(jh.potong)}.</p>`:""}
    ${lr?`<p class="err">Tanggal ini tidak boleh libur${lr.note?` (${esc(lr.note)})`:""}. Bicarakan dengan pemilik.</p>`:""}
    ${b&&b.telat?`<p class="warn">Kurang dari H-${esc(b.butuh)}${b.ramai?" (hari ramai)":""}: tetap bisa dikirim, ditandai terlambat, pemilik yang memutuskan.</p>`:""}
    <label for="libur-alasan">Keterangan${LB.jenis==="sakit"?" (minimal 10 huruf bila tanpa foto)":" (opsional)"}<input id="libur-alasan" maxlength="200" autocomplete="off" value="${esc(LB.alasan)}"></label>
    ${LB.jenis==="sakit"?`<div class="fotobox"><button type="button" class="btn ghost" id="libur-foto"${LB.sibuk?" disabled":""}>${LB.foto?"Ganti foto":"Foto bukti (opsional)"}</button>
      ${LB.fotoUrl?`<img class="prat" src="${esc(LB.fotoUrl)}" alt="Pratinjau bukti sakit">`:""}</div>`:""}
    <p class="err" role="alert">${esc(LB.pesan)}</p>
    <button type="button" class="btn" id="libur-kirim"${LB.sibuk||!LB.hari||penuh||lr?" disabled":""}>${LB.sibuk?"Mengirim...":"Kirim pengajuan"}</button>
    <button type="button" class="btn ghost" id="libur-batal">Tidak jadi</button></div>`}
function bindLibur(){const tutup=()=>{if(LB.fotoUrl)URL.revokeObjectURL(LB.fotoUrl);LB=LB0();render()};
  const bk=$("libur-buka");if(bk)bk.onclick=()=>{LB.buka=true;render()};
  const bt=$("libur-batal");if(bt)bt.onclick=tutup;
  document.querySelectorAll("[data-ljenis]").forEach(b=>b.onclick=()=>{LB.jenis=b.dataset.ljenis;render()});
  const h=$("libur-hari");if(h)h.onchange=()=>{LB.hari=h.value;render()};
  const a=$("libur-alasan");if(a)a.oninput=()=>{LB.alasan=a.value};
  const f=$("libur-foto");if(f)f.onclick=async()=>{try{const x=await KasirFoto.kecilkan(await KasirFoto.ambil());if(LB.fotoUrl)URL.revokeObjectURL(LB.fotoUrl);
      LB.foto=x;LB.fotoUrl=URL.createObjectURL(x);render()}catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat")}};
  const k=$("libur-kirim");if(k)k.onclick=async()=>{if(LB.sibuk||!LB.hari)return;LB.sibuk=true;LB.pesan="";render();
    try{let path=null;if(LB.foto&&LB.jenis==="sakit"){path=`${S.user.id}/libur-${acak()}.jpg`;
        const {error}=await S.sb.storage.from("bukti").upload(path,LB.foto,{contentType:"image/jpeg",upsert:false});if(error)throw error}
      const r=await rpc("pos_leave_request",{p_day:LB.hari,p_kind:LB.jenis,p_reason:LB.alasan.trim(),p_photo_path:path});
      toast(`Pengajuan terkirim${r.late?" (ditandai terlambat)":""}${r.clash?" (bentrok dengan kru lain)":""}${r.lebih?` (lebih dari jatah: bila disetujui gaji dipotong ${rp(r.potong)})`:""}. Tunggu keputusan pemilik.`);
      if(LB.fotoUrl)URL.revokeObjectURL(LB.fotoUrl);LB=LB0();AB.data=null;AB.gagal=false}
    catch(e){LB.sibuk=false;LB.pesan=errMsg(e)}render()}}
/* Koreksi absen (Tahap 28): lupa absen masuk/pulang, maks 7 hari ke belakang; pemilik yang menyetujui. */
const KR0=()=>({buka:false,jenis:"pulang",jam:"",alasan:"",sibuk:false,pesan:""});
let KR=KR0();
function vKoreksi(){const k=AB.kor;if(!k)return "";
  const saya=(k.saya||[]).slice(0,5).map(x=>`<div class="rg"><span>${esc(x.kind)} ${esc(waktuHP(x.at))}</span><span class="lencana ${x.status==="ditolak"?"merah":x.status==="menunggu"?"kuning":"hijau"}">${esc(STATUS_LIBUR[x.status]||x.status)}</span></div>`).join("");
  const daftar=saya?`<div id="koreksi-saya"><div class="small muted">Koreksi absen</div>${saya}</div>`:"";
  if(!KR.buka)return `${daftar}<button type="button" class="btn sm ghost" id="koreksi-buka">Lupa absen? Minta koreksi</button>`;
  const now=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16);
  return `${daftar}<div id="koreksi-form"><h3>Minta koreksi absen</h3>
    <div class="metode" role="group" aria-label="Absen yang terlewat"><button type="button" data-kjenis="masuk" aria-pressed="${KR.jenis==="masuk"}">Lupa absen masuk</button><button type="button" data-kjenis="pulang" aria-pressed="${KR.jenis==="pulang"}">Lupa absen pulang</button></div>
    <label for="koreksi-jam">Jam sebenarnya<input id="koreksi-jam" type="datetime-local" max="${now}" value="${esc(KR.jam)}"></label>
    <label for="koreksi-alasan">Alasan<input id="koreksi-alasan" maxlength="200" autocomplete="off" placeholder="mis. HP mati" value="${esc(KR.alasan)}"></label>
    <p class="small muted">Paling lama 7 hari ke belakang. Dihitung setelah disetujui.</p>
    <p class="err" role="alert">${esc(KR.pesan)}</p>
    <button type="button" class="btn" id="koreksi-kirim"${KR.sibuk||!KR.jam?" disabled":""}>${KR.sibuk?"Mengirim...":"Kirim ke pemilik"}</button>
    <button type="button" class="btn ghost" id="koreksi-batal">Tidak jadi</button></div>`}
function bindKoreksi(){const bk=$("koreksi-buka");if(bk)bk.onclick=()=>{KR.buka=true;render()};
  const bt=$("koreksi-batal");if(bt)bt.onclick=()=>{KR=KR0();render()};
  document.querySelectorAll("[data-kjenis]").forEach(b=>b.onclick=()=>{KR.jenis=b.dataset.kjenis;render()});
  const j=$("koreksi-jam");if(j)j.onchange=()=>{KR.jam=j.value;render()};
  const a=$("koreksi-alasan");if(a)a.oninput=()=>{KR.alasan=a.value};
  const k=$("koreksi-kirim");if(k)k.onclick=async()=>{if(KR.sibuk||!KR.jam)return;KR.sibuk=true;KR.pesan="";render();
    try{await rpc("pos_absen_koreksi_minta",{p_kind:KR.jenis,p_at:new Date(KR.jam).toISOString(),p_reason:KR.alasan.trim()});
      toast("Koreksi terkirim. Tunggu keputusan pemilik.");KR=KR0();AB.data=null;AB.gagal=false}
    catch(e){KR.sibuk=false;KR.pesan=errMsg(e)}render()}}
function bindAbsen(){bindLibur();bindKoreksi();
  const pb=$("pengumuman-baca");if(pb)pb.onclick=async()=>{pb.disabled=true;try{await rpc("pos_pengumuman_baca",{p_id:AB.pg.id});AB.pg=null}catch(e){toast(errMsg(e),"galat");pb.disabled=false}render()};
  const b=$("absen-btn");if(!b)return;b.onclick=async()=>{if(AB.sibuk)return;const kind=jenisAbsen();
  let foto;try{foto=await KasirFoto.kecilkan(await KasirFoto.ambil())}catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat");return}
  AB.sibuk=true;AB.pesan="";render();
  if(!daring()&&aturanKu().absen_offline){try{await simpanAbsenHP(kind,foto)}catch(e){AB.pesan=errMsg(e)}AB.sibuk=false;render();return}
  try{const c=await lokasi(),path=`${S.user.id}/absen-${acak()}.jpg`;
    const {error}=await S.sb.storage.from("bukti").upload(path,foto,{contentType:"image/jpeg",upsert:false});if(error)throw error;
    await rpc("pos_attend",{p_kind:kind,p_photo_path:path,p_lat:c?Math.round(c.latitude*1e5)/1e5:null,p_lng:c?Math.round(c.longitude*1e5)/1e5:null,p_device:S.device});
    try{localStorage.setItem("kasir.absenAkhir."+S.user.id,kind)}catch(e){}
    toast(kind==="masuk"?"Absen masuk tercatat.":"Absen pulang tercatat.");AB.data=null}
  catch(e){if(aturanKu().absen_offline&&putusJaringan(e)){try{await simpanAbsenHP(kind,foto)}catch(x){AB.pesan=errMsg(x)}}else AB.pesan=errMsg(e)}AB.sibuk=false;render()}}
/* ---------- Hitung stok mendadak (diminta pemilik): hitung buta + foto rak sebelum batas waktu ---------- */
let SP={data:null,n:{},foto:null,fotoUrl:null,sibuk:false,pesan:""};
// Tengah shift (stok c): server membuat satu cek cepat per shift; dicek paling sering tiap 10 menit. "Nanti 15 menit" maks 2x.
let TG_T=0;
const tunda=id=>{try{return JSON.parse(localStorage.getItem("kasir.tunda."+id)||"null")||{n:0,until:0}}catch(e){return {n:0,until:0}}};
async function cekSpot(){if(!S.user||!S.me||!S.me.shift||!daring())return;cekBuka();
  try{let d=await rpc("pos_spot_pending",{});
    if(!d&&SP.data&&SP.data.tengah&&Date.now()-TG_T<10*6e4)return;
    if(!d&&Date.now()-TG_T>=10*6e4){TG_T=Date.now();try{d=await rpc("pos_stok_tengah",{});if(d)d.tengah=true}catch(e){d=null}}
    if(d&&d.tengah&&tunda(d.id).until>Date.now())d=null;
    const baru=d&&(!SP.data||SP.data.id!==d.id);
    if(!d&&SP.data){SP={data:null,n:{},foto:null,fotoUrl:null,sibuk:false,pesan:""};gambarLatar();return}
    if(baru){SP={data:d,n:{},foto:null,fotoUrl:null,sibuk:false,pesan:""};try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}gambarLatar()}}
  catch(e){}}
setInterval(cekSpot,30*1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)cekSpot()});
/* ---------- Laporan bahan saat buka shift (stok c + f): tab sendiri, Jual terkunci sampai selesai ---------- */
// Semua bahan aktif; yang tidak bisa ditimbang boleh dilewati dengan alasan. Kru tidak pernah melihat angka seharusnya/kemarin.
let BK={shift:null,list:null,isi:{},at:{},lewat:{},pilih:null,sibuk:false,pesan:"",antre:false};
async function cekBuka(){const sh=S.me&&S.me.shift;if(!sh||BK.shift===sh.id||!daring())return;
  BK={shift:sh.id,list:null,isi:{},at:{},lewat:{},pilih:null,sibuk:false,pesan:"",antre:false};render();
  try{BK.list=await rpc("pos_stok_buka_list",{})}catch(e){BK.list={sudah:true,items:[]}} // fungsi belum ada di database: dilewati
  const l=bacaIsi("buka");if(l){if(l.uji)BK.list={sudah:true,items:[]}; // Mode uji: selesai di HP ini saja
    BK.isi=l.isi||{};BK.at=l.at||{};BK.lewat=l.lewat||{};if(l.antre&&!BK.list.sudah){BK.antre=true;kirimBuka();return}}render()}
const bkMemuat=()=>!!(S.me&&S.me.shift&&BK.shift===S.me.shift.id&&!BK.list);
// Mode uji (pemilik 19 Des): laporan bahan buka tidak perlu, Jual langsung terbuka.
const perluBuka=()=>!ujiAktif()&&(bkMemuat()||!!(BK.list&&!BK.list.sudah&&(BK.list.items||[]).length&&!BK.antre&&S.me&&S.me.shift&&BK.shift===S.me.shift.id));
const ALASAN_LEWAT=["timbangan rusak","tidak ada di karavan","lainnya"];
const bkLewatSah=x=>!!x&&ALASAN_LEWAT.includes(x.alasan)&&(x.alasan!=="lainnya"||(x.catatan||"").trim().length>=3);
const bkBeres=b=>BK.lewat[b.id]?bkLewatSah(BK.lewat[b.id]):/^\d+(,\d+)?$/.test(BK.isi[b.id]||"");
const bkHitung=()=>{const L=(BK.list&&BK.list.items)||[];return [L.filter(bkBeres).length,L.length]};
const bisaBuka=()=>!BK.sibuk&&!!BK.list&&bkHitung()[0]===bkHitung()[1];
const bkSimpan=()=>simpanIsi("buka",{isi:BK.isi,at:BK.at,lewat:BK.lewat});
// Dikelompokkan per jenis (urutan server dipertahankan di dalam kelompok).
const JENIS_BK={kemasan:"Kemasan",hadiah:"Hadiah",habis_pakai:"Habis pakai",bahan:"Bahan"};
function bkBaris(b){const id=esc(b.id),lw=BK.lewat[b.id],sat=esc(SATUAN[b.unit]||b.unit);
  if(lw)return `<div class="bk-baris dilewati" id="bk-baris-${id}"><span>${esc(b.name)} <span class="small muted">(${sat})</span></span>
    <p class="bk-tanda">Dilewati: ${esc(lw.alasan)}</p>
    ${lw.alasan==="lainnya"?`<label for="bk-cat-${id}" class="bk-cat">Tulis singkat kenapa (wajib)<input id="bk-cat-${id}" data-bk-cat="${id}" maxlength="120" autocomplete="off" value="${esc(lw.catatan||"")}"></label>`:""}
    <button type="button" class="btn sm ghost" data-bk-batal="${id}">Batal lewati</button></div>`;
  return `<div class="bk-baris" id="bk-baris-${id}"><label for="bk-${id}" class="hs-baris"><span>${esc(b.name)} <span class="small muted">(${sat})</span></span>
    <input id="bk-${id}" data-bk="${id}" inputmode="decimal" autocomplete="off" value="${esc(BK.isi[b.id]||"")}"></label>
    ${String(BK.pilih)===String(b.id)?`<div class="metode bk-alasan" role="group" aria-label="Alasan tidak bisa ditimbang: ${esc(b.name)}">${ALASAN_LEWAT.map(a=>
      `<button type="button" data-bk-alasan="${esc(a)}" data-bk-id="${id}">${esc(a[0].toUpperCase()+a.slice(1))}</button>`).join("")}<button type="button" data-bk-tutup="${id}">Batal</button></div>`
    :`<button type="button" class="btn sm ghost bk-lewat" data-bk-lewat="${id}" aria-expanded="false">Tidak bisa ditimbang</button>`}</div>`}
function vBuka(){if(!perluBuka())return "";
  if(bkMemuat())return `<section class="card" id="timbang-buka"><h2>Laporan bahan</h2>${kerangka(0,"Membuka daftar bahan…")}</section>`;
  const [n,t]=bkHitung(),KJ=Object.keys(JENIS_BK),jn=b=>KJ.includes(b.jenis)?b.jenis:"bahan";
  return `<section class="card" id="timbang-buka"><h2>Laporan bahan</h2>
  <p class="muted">Timbang, ketik angkanya. Kasir terbuka setelah semua terisi.</p>
  <p class="bk-hitung" id="bk-hitung" aria-live="polite"><b>${esc(n)}</b> dari ${esc(t)} terisi</p>
  ${KJ.map(j=>[j,BK.list.items.filter(b=>jn(b)===j)]).filter(g=>g[1].length).map(([j,L])=>`<h3 class="bk-jenis">${esc(JENIS_BK[j])}</h3>`+L.map(bkBaris).join("")).join("")}
  <p class="err" role="alert">${esc(BK.pesan)}</p><button type="button" class="btn lunas" id="bk-kirim"${bisaBuka()?"":" disabled"}>${BK.sibuk?"Mengirim...":"Selesai, buka kasir"}</button></section>`}
function bkSegar(){const [n,t]=bkHitung(),h=$("bk-hitung");if(h)h.innerHTML=`<b>${esc(n)}</b> dari ${esc(t)} terisi`;const k=$("bk-kirim");if(k)k.disabled=!bisaBuka()}
function bindBuka(){if(!perluBuka()||bkMemuat())return;
  document.querySelectorAll("[data-bk]").forEach(i=>i.oninput=()=>{BK.isi[i.dataset.bk]=desimal(i.value);i.value=BK.isi[i.dataset.bk];
    BK.at[i.dataset.bk]=new Date().toISOString();bkSimpan();bkSegar()});
  document.querySelectorAll("[data-bk-lewat]").forEach(b=>b.onclick=()=>{BK.pilih=b.dataset.bkLewat;render();
    const c=document.querySelector(`[data-bk-id="${BK.pilih}"]`);if(c)c.focus()});
  document.querySelectorAll("[data-bk-alasan]").forEach(b=>b.onclick=()=>{const id=b.dataset.bkId;
    BK.lewat[id]={alasan:b.dataset.bkAlasan,catatan:""};delete BK.isi[id];delete BK.at[id];BK.pilih=null;bkSimpan();render();
    const f=$("bk-cat-"+id)||document.querySelector(`[data-bk-batal="${id}"]`);if(f)f.focus()});
  document.querySelectorAll("[data-bk-tutup]").forEach(b=>b.onclick=()=>{const id=b.dataset.bkTutup;BK.pilih=null;render();const i=$("bk-"+id);if(i)i.focus()});
  document.querySelectorAll("[data-bk-cat]").forEach(i=>i.oninput=()=>{const x=BK.lewat[i.dataset.bkCat];if(x){x.catatan=i.value.slice(0,120);bkSimpan();bkSegar()}});
  document.querySelectorAll("[data-bk-batal]").forEach(b=>b.onclick=()=>{const id=b.dataset.bkBatal;delete BK.lewat[id];bkSimpan();render();
    const i=$("bk-"+id);if(i)i.focus()});
  const k=$("bk-kirim");if(k)k.onclick=kirimBuka}
async function kirimBuka(){if(BK.sibuk||!BK.list)return;BK.sibuk=true;BK.pesan="";render();
  const items=(BK.list.items||[]).map(b=>{const lw=BK.lewat[b.id];
    return lw?{ingredient_id:b.id,lewati:lw.alasan,catatan:(lw.catatan||"").trim()}:{ingredient_id:b.id,counted:(BK.isi[b.id]||"").replace(",","."),at:atSah(BK.at[b.id])}});
  try{const r=await rpc("pos_stok_hitung_buka",{p_items:items});BK.list={sudah:true,items:[]};BK.antre=false;
    if(r&&r.uji){simpanIsi("buka",{uji:true});toast("Mode uji: laporan tidak masuk stok.")}else{hapusIsi("buka");toast("Laporan bahan tersimpan. Kasir terbuka.")}
    if(S.tab==="bahan"){S.tab="jual";scrollTo(0,0)}}
  catch(e){if(putus(e)){BK.antre=true;simpanIsi("buka",{isi:BK.isi,at:BK.at,lewat:BK.lewat,antre:true});if(S.tab==="bahan")S.tab="jual";toast("Tersimpan di HP, terkirim otomatis saat sinyal kembali.")}
    else{BK.antre=false;BK.pesan=errMsg(e)}}
  BK.sibuk=false;render()}
window.addEventListener("online",()=>{if(BK.antre)kirimBuka()});
function vSpot(){const d=SP.data;if(!d)return "";const sisa=Math.round((new Date(d.due_at).getTime()-Date.now())/60000);
  const fotoSaja=!(d.items||[]).length;
  return `<section class="card spot" id="spot" role="alert"><h2>${fotoSaja?"Pemilik minta foto laci & caravan sekarang":"Pemilik minta hitung stok sekarang"}</h2>
  <p class="small">${sisa>0?`Sisa ±${sisa} menit`:"Batas waktu lewat, tetap kirim sekarang"}. ${fotoSaja?"Foto laci terbuka dan meja kerja dalam satu foto.":"Hitung isi rak, ketik angkanya, lalu foto rak."}</p>
  ${(d.items||[]).map(i=>`<label for="sp-${esc(i.id)}">${esc(i.name)} (${esc(i.unit)})<input id="sp-${esc(i.id)}" data-sp="${esc(i.id)}" inputmode="decimal" autocomplete="off" value="${esc(SP.n[i.id]||"")}"></label>`).join("")}
  <div class="fotobox"><button type="button" class="btn ghost" id="sp-foto"${SP.sibuk?" disabled":""}>${SP.foto?"Ganti foto":(d.items||[]).length?"Foto rak":"Foto laci & caravan"}</button>
  ${SP.fotoUrl?`<img class="prat" src="${esc(SP.fotoUrl)}" alt="Pratinjau foto rak">`:""}</div>
  ${SP.pesan?`<p class="err">${esc(SP.pesan)}</p>`:""}
  ${d.tengah&&tunda(d.id).n<2?`<button type="button" class="btn ghost" id="sp-tunda">Nanti 15 menit</button>`:""}
  <button type="button" class="btn lunas" id="sp-kirim"${SP.sibuk?" disabled":""}>${SP.sibuk?"Mengirim...":"Kirim"}</button></section>`}
function bindSpot(){if(!SP.data)return;
  const td=$("sp-tunda");if(td)td.onclick=()=>{const t=tunda(SP.data.id);try{localStorage.setItem("kasir.tunda."+SP.data.id,JSON.stringify({n:t.n+1,until:Date.now()+15*6e4}))}catch(e){}
    if(SP.fotoUrl)URL.revokeObjectURL(SP.fotoUrl);SP={data:null,n:{},foto:null,fotoUrl:null,sibuk:false,pesan:""};TG_T=0;render()};
  document.querySelectorAll("[data-sp]").forEach(e=>e.oninput=()=>{SP.n[e.dataset.sp]=e.value.replace(",",".").replace(/[^0-9.]/g,"")});
  const f=$("sp-foto");if(f)f.onclick=async()=>{try{const x=await KasirFoto.kecilkan(await KasirFoto.ambil());if(SP.fotoUrl)URL.revokeObjectURL(SP.fotoUrl);
      SP.foto=x;SP.fotoUrl=URL.createObjectURL(x);render()}catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat")}};
  const k=$("sp-kirim");if(k)k.onclick=async()=>{const items=(SP.data.items||[]).map(i=>({ingredient_id:i.id,counted:SP.n[i.id]||""}));
    if(items.some(x=>x.counted==="")){SP.pesan="Isi semua hitungan.";render();return}if(!SP.foto){SP.pesan="Foto wajib.";render();return}
    SP.sibuk=true;SP.pesan="";render();
    try{const path=`${S.user.id}/cek-${acak()}.jpg`;const {error}=await S.sb.storage.from("bukti").upload(path,SP.foto,{contentType:"image/jpeg",upsert:false});if(error)throw error;
      await rpc("pos_spot_submit",{p_id:SP.data.id,p_items:items,p_photo_path:path});if(SP.fotoUrl)URL.revokeObjectURL(SP.fotoUrl);
      SP={data:null,n:{},foto:null,fotoUrl:null,sibuk:false,pesan:""};toast("Hitungan terkirim ke pemilik.")}
    catch(e){SP.sibuk=false;SP.pesan=errMsg(e)}render()}}
// Jejak keranjang untuk pemilik: item dihapus/dikurangi/keranjang dikosongkan sebelum Lunas. Tidak menghalangi kasir.
function jejakKeranjang(kind,l,qty){if(!S.user||!daring()||!l)return;
  rpc("pos_cart_event",{p_kind:kind,p_item:`${l.item} ${l.variant}`,p_qty:qty,p_amount:(l.price||0)*qty,p_device:S.device}).catch(()=>{})}
// Versi database yang dibutuhkan aplikasi ini (sama dengan 'schema' di pos_me, kasir/setup.sql).
const SKEMA=13;
const vSkema=()=>!S.me||(S.me.schema||0)>=SKEMA?"":`<p class="uji-banner" role="status" id="skema-lama">${S.me.role==="pemilik"
  ?"Database belum diperbarui. Jalankan ulang SQL Kolam Koi lalu Kasir Koi (Admin Kolam Koi → Salin SQL), lalu muat ulang aplikasi."
  :"Aplikasi baru, database lama: minta pemilik menjalankan ulang SQL. Jualan tetap bisa."}</p>`;
/* ---------- Antrean pesanan (layar pembuat minuman, juga di HP karyawan lain) ---------- */
// Nota Lunas otomatis masuk; dicek tiap 5 detik selama tab ini terbuka. SIAP -> panggil; DIAMBIL -> hilang.
let AQ={data:null,teks:"",galat:"",ts:0};
// Bunyi singkat + getar saat ada pesanan baru; suara "Nomor 12, Budi" saat SIAP (fitur bawaan HP, gratis).
function bunyiBaru(){try{navigator.vibrate&&navigator.vibrate(200)}catch(e){}
  try{const c=new (window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.frequency.value=880;g.gain.value=.15;
    o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.25)}catch(e){}}
function panggil(o){try{const na=KasirKode.antrean(o.no),u=new SpeechSynthesisUtterance(`Nomor ${na!=null?na:""}${o.name?", "+o.name:""}, pesanan siap`);
  u.lang="id-ID";speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}
async function muatAntrean(){if(!S.user||!daring()||AQ.jalan)return;AQ.jalan=true; // sinyal lambat: jangan menumpuk permintaan
  try{const d=await rpc("pos_queue",{}),t=JSON.stringify(d);AQ.galat="";AQ.ts=Date.now();
    if(t!==AQ.teks){const lama=new Set((AQ.data||[]).map(o=>o.id));if(AQ.data&&d.some(o=>!lama.has(o.id)))bunyiBaru();AQ.teks=t;AQ.data=d;gambarLatar(()=>S.tab==="antrean")}}
  catch(e){AQ.galat=errMsg(e);gambarLatar(()=>S.tab==="antrean")}finally{AQ.jalan=false}}
setInterval(()=>{if(S.tab==="antrean"&&!document.hidden)muatAntrean()},5000);
const menitLalu=t=>Math.max(0,Math.floor((Date.now()-new Date(t).getTime())/60000));
function kartuAntrean(o){const m=menitLalu(o.at),na=KasirKode.antrean(o.no);
  return `<section class="card antrean-kartu${o.state==="siap"?" siap":m>=5?" lama":""}" data-q="${esc(o.id)}"><div class="head"><h2>${na!=null?"#"+na:esc(o.no)} ${esc((o.name||"").toUpperCase())}</h2><span class="small">${esc(waktuHP(o.at).slice(-5))} · ${m} mnt${o.test?" · UJI":""}</span></div>
  ${(o.lines||[]).map(l=>`<div class="baris-q"><b>${esc(l.qty)}×</b> ${esc(l.item)} ${esc(l.variant)}${l.options?`<div class="small">${esc(l.options)}</div>`:""}${l.note?`<div class="small catatan">“${esc(l.note)}”</div>`:""}${(l.recipe||[]).length&&o.state!=="siap"?`<div class="small muted resep-q">${l.recipe.map(r=>`${esc(r.name)} ${esc(r.qty)}${esc(r.unit)}`).join(" · ")} /gelas</div>`:""}</div>`).join("")}
  <div class="aksi2">${o.state==="siap"?`<button type="button" class="btn lunas" data-q-ambil="${esc(o.id)}">DIAMBIL ✓</button><button type="button" class="btn ghost" data-q-balik="${esc(o.id)}">Belum siap</button>`
    :`<button type="button" class="btn lunas" data-q-siap="${esc(o.id)}">SIAP ✓</button>`}${o.state==="siap"?`<button type="button" class="btn ghost" data-q-panggil="${esc(o.id)}">Panggil lagi</button>`:""}</div></section>`}
function vAntrean(){const d=AQ.data;if(!d){setTimeout(muatAntrean,0);return kerangka(3)}
  const buat=d.filter(o=>o.state!=="siap"),siap=d.filter(o=>o.state==="siap"),jml={};
  for(const o of buat)for(const l of o.lines||[]){const k=`${l.item} ${l.variant}`;jml[k]=(jml[k]||0)+l.qty}
  const ringkas=Object.entries(jml).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<b>${n}×</b> ${esc(k)}`).join(" · ");
  const panjang=buat.length>=8?`<p class="uji-banner" role="status" id="antre-panjang">Antrean panjang (${buat.length} pesanan). Minta bantuan teman${CFG.waNomor?`, atau <a href="https://wa.me/${esc(CFG.waNomor)}?text=${encodeURIComponent("Antrean panjang di caravan ("+buat.length+" pesanan), butuh bantuan")}" target="_blank" rel="noopener">kabari pemilik</a>`:""}.</p>`:"";
  return `${AQ.galat?`<p class="err">${esc(AQ.galat)}</p>`:""}${panjang}${ringkas?`<p class="card small" id="ringkas-antre"><span>Total dibuat: ${ringkas}</span></p>`:""}<h2>Dibuat (${buat.length})</h2>${buat.map(kartuAntrean).join("")||kabar("gelas","Tidak ada pesanan.","Pesanan baru muncul sendiri di sini.")}
  ${siap.length?`<h2>Siap diambil (${siap.length})</h2>${siap.map(kartuAntrean).join("")}`:""}
  ${S.me.shift?"":`<div class="aksi"><button type="button" class="btn ghost" id="ke-jual">Kembali</button></div>`}`}
// 26 kabar "pesanan siap" ke HP member (Edge Function kabar-siap, chat Poles UI). Gagal/belum dipasang: diabaikan, kasir tidak terhalang.
const kabarSiap=id=>{try{S.sb.functions.invoke("kabar-siap",{body:{nota_id:id}}).catch(()=>{})}catch(e){}};
function bindAntrean(){const tandai=async(id,st)=>{try{await rpc("pos_queue_mark",{p_nota:id,p_state:st});if(st==="siap")kabarSiap(id);await muatAntrean()}catch(e){toast(errMsg(e),"galat")}};
  document.querySelectorAll("[data-q-siap]").forEach(b=>b.onclick=()=>{b.disabled=true;const o=(AQ.data||[]).find(x=>x.id===b.dataset.qSiap);if(o)panggil(o);tandai(b.dataset.qSiap,"siap")});
  document.querySelectorAll("[data-q-panggil]").forEach(b=>b.onclick=()=>{const o=(AQ.data||[]).find(x=>x.id===b.dataset.qPanggil);if(o)panggil(o)});
  document.querySelectorAll("[data-q-ambil]").forEach(b=>b.onclick=()=>{b.disabled=true;tandai(b.dataset.qAmbil,"diambil")});
  document.querySelectorAll("[data-q-balik]").forEach(b=>b.onclick=()=>{b.disabled=true;tandai(b.dataset.qBalik,"antre")});
  const kj=$("ke-jual");if(kj)kj.onclick=()=>pindahTab("jual")}
// Checklist buka/tutup toko (pengingat, tidak menghalangi). Centang disimpan di HP ini per hari.
const CEKLIS={buka:["Gas & kompor aman","Es batu cukup","Konsentrat teh siap","Meja & caravan bersih","Uang kecil di laci"],
  tutup:["Matikan kompor dan gas","Cuci semua alat","Simpan bahan di kulkas","Buang sampah","Kunci karavan"]};
const kunciCeklis=j=>"kasir.ceklis."+j+"."+new Date(Date.now()+8*36e5).toISOString().slice(0,10);
const ceklis=j=>{try{return JSON.parse(localStorage.getItem(kunciCeklis(j))||"[]")}catch(e){return []}};
const vCeklis=j=>{const c=ceklis(j);return `<div class="ceklis" id="ceklis-${j}"><div class="small muted">Checklist ${j==="buka"?"buka":"tutup"} toko (${c.length}/${CEKLIS[j].length})</div>
  ${CEKLIS[j].map((t,i)=>`<label class="cek"><input type="checkbox" data-ceklis="${j}" data-i="${i}"${c.includes(i)?" checked":""}> ${esc(t)}</label>`).join("")}</div>`};
function bindCeklis(){document.querySelectorAll("[data-ceklis]").forEach(e=>e.onchange=()=>{const j=e.dataset.ceklis,i=Number(e.dataset.i);
  let c=ceklis(j).filter(x=>x!==i);if(e.checked)c.push(i);try{localStorage.setItem(kunciCeklis(j),JSON.stringify(c))}catch(x){}
  const h=document.querySelector(`#ceklis-${j} .small`);if(h)h.textContent=`Checklist ${j==="buka"?"buka":"tutup"} toko (${c.length}/${CEKLIS[j].length})`})}
// Hitung laci per pecahan (bantuan): jumlah lembar/keping x nilai, totalnya mengisi kolom "Uang di laci".
const PECAHAN=[100000,50000,20000,10000,5000,2000,1000,500,200,100];
let PC={buka:false,n:{}};
const vPecahan=()=>!PC.buka?`<button type="button" class="btn sm ghost" id="pec-buka">Hitung per lembar</button>`:
  `<div class="pecahan" id="pecahan">${PECAHAN.map(v=>`<label>${v>=1000?v/1000+"rb":v}<input inputmode="numeric" autocomplete="off" data-pec="${v}" value="${esc(PC.n[v]||"")}" aria-label="Jumlah ${v>=1000?v/1000+" ribu":v}"></label>`).join("")}</div>`;
function bindPecahan(){if(!$("hitung")){PC={buka:false,n:{}};return}const b=$("pec-buka");if(b)b.onclick=()=>{PC={buka:true,n:{}};render()};
  document.querySelectorAll("[data-pec]").forEach(e=>e.oninput=()=>{PC.n[e.dataset.pec]=digit(e.value).slice(0,4);e.value=PC.n[e.dataset.pec];
    const t=PECAHAN.reduce((a,v)=>a+v*angka(PC.n[v]),0),h=$("hitung");if(h){h.value=String(t);h.dispatchEvent(new Event("input"))}})}
const selisihTeks=n=>(n<0?"−":"+")+rp(Math.abs(n));
function vTanpaShift(){const w=S.me.handover_waiting;
  if(B.hasil){// kru hanya melapor; selisihnya hanya di laporan pemilik
    return `<section class="card"><h2>Laci diterima</h2>
    <p role="status">Hitunganmu ${rp(B.hasil.n)} terkirim ke pemilik.</p>
    <button type="button" class="btn" id="mulai-jual">Mulai jual</button></section>`}
  if(S.tutup&&S.tutup.setoran)return vSerahUang(S.tutup.setoran)+vPulang()+BUKA_LAGI;
  if(S.tutup)return `<section class="card lk">${gambarLangkah(S.tutup.handover?"ganti":"tutup")}<h2>${S.tutup.handover?"Laci diserahkan":"Toko ditutup"}</h2>
    <p class="lk-cara">${S.tutup.handover?"Menunggu kasir berikutnya menerima laci."+bolehKeluar():"Shift sudah ditutup. Terima kasih!"}</p></section>`+vPulang()+(S.tutup.handover?"":BUKA_LAGI);
  const pesan=`<p class="err" id="pesan" role="alert">${esc(B.pesan)}</p>`;
  if(w&&w.is_mine&&!w.forced)return `<section class="card"><h2>Laci sudah diserahkan</h2><p class="muted">Menunggu kasir berikutnya menerima laci.${bolehKeluar()}</p></section>`+vPulang();
  if(w)return `<section class="card"><h2>${w.forced?`Laci ditutup paksa oleh pemilik`:`Terima laci dari ${esc(w.cashier_name||"kasir sebelumnya")}`}</h2>
    <p class="muted">${w.forced?`Shift ${esc(w.cashier_name||"kasir")} ditutup pemilik sebelum laci dihitung. `:""}Hitung uang di laci sekarang, lalu ketik jumlahnya.</p>
    <label for="hitung">Uang di laci (Rp)<input id="hitung" inputmode="numeric" autocomplete="off" value="${esc(B.hitung)}"></label>${vPecahan()}${pesan}
    <button type="button" class="btn" id="terima"${B.sibuk||B.hitung===""?" disabled":""}>Terima laci</button>
    <button type="button" class="btn ghost" id="cek-shift">Cek lagi</button></section>`;
  return vAbsen()+`<section class="card"><h2>Buka toko</h2>${vCeklis("buka")}${S.me.role==="pemilik"&&!S.me.mfa?`<p class="err" id="buka-mfa">Akun pemilik butuh verifikasi 2 langkah untuk buka toko.</p><button type="button" class="btn ghost" id="ke-mfa">Verifikasi 2 langkah</button>`:""}<p class="muted">Ketik modal awal: uang yang ada di laci sekarang.</p>
    <label for="modal">Modal awal di laci (Rp)<input id="modal" inputmode="numeric" autocomplete="off" value="${esc(B.modal)}"></label>${pesan}
    <button type="button" class="btn" id="buka"${B.sibuk||B.modal===""?" disabled":""}>Buka toko</button>
    <button type="button" class="btn ghost" id="cek-shift">Cek lagi</button></section>`}
// Sesudah tutup toko: kru melihat berapa yang ditinggal dan berapa yang diserahkan (pos_setoran_saya; null = fitur mati).
const vSerahUang=u=>`<section class="card lk" id="serah-uang">${gambarLangkah("ganti")}
  <h2>${u.serah?"Serahkan uangnya ke pemilik":"Toko ditutup"}</h2>
  <div class="total"><span>Tinggalkan di laci</span><b>${rp(u.tinggal)}</b></div>
  ${u.serah?`<div class="total"><span>Kasih ke pemilik</span><b>${rp(u.serah)}</b></div>`:`<p class="lk-cara">Semua uang tetap di laci.</p>`}</section>`;
// Paling bawah dan tidak mencolok: kru yang mau pulang tidak salah membuka toko lagi.
const BUKA_LAGI=`<button type="button" class="btn ghost" id="buka-lagi">Buka toko lagi</button>`;
// Aplikasi dibuka ulang sesudah tutup toko: jumlah serahnya muncul lagi. Sekali per akun.
let setoranCek=null;
async function pulihSetoran(){if(setoranCek===S.user.id||S.tutup||!daring())return;setoranCek=S.user.id;
  const u=await rpc("pos_setoran_saya").catch(()=>null);if(u&&u.serah&&!S.me.shift&&!S.tutup){S.tutup={handover:false,setoran:u};render(true)}}
function bindTanpaShift(){pulihSetoran();bindPecahan();bindCeklis();bindAbsen();
  const cs=$("cek-shift");if(cs)cs.onclick=async()=>{cs.disabled=true;try{await muatMe()}catch(e){toast(errMsg(e),"galat")}render()};
  const ml=$("mulai-jual");if(ml)ml.onclick=async()=>{B=B0();try{await muatMe()}catch(e){toast(errMsg(e),"galat")}render()};
  const bl=$("buka-lagi");if(bl)bl.onclick=()=>{S.tutup=null;render()};
  const isi=(id,kunci,tombol)=>{const e=$(id);if(e)e.oninput=()=>{B[kunci]=digit(e.value);e.value=B[kunci];$(tombol).disabled=B.sibuk||B[kunci]===""}};
  isi("modal","modal","buka");isi("hitung","hitung","terima");
  const kerja=(id,fn)=>{const b=$(id);if(b)b.onclick=async()=>{if(B.sibuk)return;B.sibuk=true;B.pesan="";b.disabled=true;
    try{await fn()}catch(e){B.pesan=errMsg(e)}B.sibuk=false;render()}};
  {const m=$("ke-mfa");if(m)m.onclick=()=>pindahTab("setujui")}
  kerja("buka",async()=>{await rpc("pos_shift_open",{p_device:S.device,p_cash_start:angka(B.modal)});S.tutup=null;B=B0();await muatMe()});
  kerja("terima",async()=>{const n=angka(B.hitung);await rpc("pos_shift_receive",{p_device:S.device,p_count:n});
    S.tutup=null;B={...B0(),hasil:{n}}})}

/* ---------- Kas: serah terima / tutup toko ---------- */
const K0=()=>({mode:null,hitung:"",alasan:"",foto:null,fotoUrl:null,fotoPath:null,sibuk:false,pesan:"",langkah:0,wJenis:"menu",wId:"",catatan:""});
let K=K0();
const acak=()=>{const b=new Uint8Array(4);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,"0")).join("")};
const nPending=()=>S.antre.filter(it=>!it.error&&Antrean.milik(it)===S.user.id).length;
const pesanAntre=n=>`Masih ada ${n} nota belum terkirim. Sambungkan internet dulu.`;
function bisaTutup(){return !K.sibuk&&K.hitung!==""&&!!K.foto}
function vKas(){const sh=S.me.shift,n=nPending(),kunci=n>0;
  const mulaiDari=sh.opened_at?waktuHP(sh.opened_at):"";
  const kepala=`<section class="card"><h2>Mau lapor apa?</h2><p class="small muted">Mulai ${esc(mulaiDari)} · uang awal ${rp(sh.cash_start)}</p>
    ${S.me.cash_moves_today?`<p class="small muted" id="kas-pemilik">Pemilik mencatat ambil/tambah kas hari ini.</p>`:""}
    ${kunci?kabar("lampion",pesanAntre(n),"Serah terima dan Tutup toko terbuka sendiri begitu nota terkirim.",tombolKirim(),true):""}
    <div class="ubin">${[["keluar","Ambil uang laci","beli es, gas",0],["waste","Buang barang","tumpah, basi",0],["serah","Ganti kasir","serahkan laci",1],["tutup","Tutup toko","hitung, lalu pulang",1]].map(([m,j,t,k])=>`<button type="button" id="m-${m}"${k&&kunci?" disabled":""}><img src="../assets/adegan/k-${{serah:"ganti",waste:"buang"}[m]||m}.svg?v=1" width="138" height="112" alt=""><b>${j}</b><span class="small muted">${t}</span></button>`).join("")}</div>
    <div class="aksi">    ${CFG.waNomor?`<a class="btn ghost" id="lapor-masalah" target="_blank" rel="noopener" href="https://wa.me/${esc(CFG.waNomor)}?text=${encodeURIComponent("Masalah di caravan Tjap Dua Koi ("+(S.me.name||"kasir")+"): ")}">Ada masalah? WA pemilik</a>`:""}</div>${vPengeluaranSaya()}</section>`+vAbsen();
  if(!K.mode||kunci&&K.mode!=="keluar"&&K.mode!=="waste")return kepala;
  if(K.mode==="tutup"&&perluHitung())return vHitungStok();
  return vLangkahKas()}
/* ---------- Laporan kru satu pertanyaan per layar: gambar, satu pertanyaan, satu tombol ---------- */
const vFotoLangkah=(id,o,label)=>`<div class="lk-foto">${o.fotoUrl?`<img src="${esc(o.fotoUrl)}" alt="Foto yang kamu ambil">`:""}<button type="button" class="btn${o.foto?" ghost":""}" id="${id}"${o.sibuk?" disabled":""}>${o.foto?"Foto ulang":label}</button></div>`;
const L_UANG={j:"Hitung uang di laci",c:"Keluarkan semua uang, hitung, lalu ketik totalnya.",g:"laci",isi:()=>`<label for="hitung">Uang di laci (Rp)<input id="hitung" class="lk-angka" inputmode="numeric" autocomplete="off" value="${esc(K.hitung)}"></label>${vPecahan()}`,
  kurang:()=>K.hitung===""?"Ketik dulu uangnya. Laci kosong? Ketik 0.":"",ringkas:()=>["Uang di laci",rp(angka(K.hitung))]};
const L_FOTO=(j,c,g,label)=>({j,c,g,foto:true,isi:()=>vFotoLangkah("foto-laci",K,label),kurang:()=>K.foto?"":"Ambil fotonya dulu."});
const LANGKAH={
  tutup:{kirim:["kirim-tutup","Tutup toko sekarang"],isi:[{j:"Sudah beres semua?",c:"Kerjakan dulu, lalu centang satu per satu.",g:"beres",isi:()=>vBesok()+vCeklis("tutup"),kurang:()=>"",ringkas:()=>["Beres-beres",`${ceklis("tutup").length} dari ${CEKLIS.tutup.length}`]},L_UANG,L_FOTO("Foto lacinya","Buka laci, foto dari atas sampai uangnya kelihatan.","foto-laci","Ambil foto laci")]},
  serah:{kirim:["kirim-tutup","Serahkan laci"],isi:[L_UANG,L_FOTO("Foto lacinya","Buka laci, foto dari atas sampai uangnya kelihatan.","foto-laci","Ambil foto laci")]},
  keluar:{kirim:["kirim-keluar","Kirim ke pemilik"],isi:[
    {j:"Berapa uang yang diambil?",c:"Ketik sesuai harga di nota.",g:"laci",isi:()=>`<label for="hitung">Jumlah (Rp), paling banyak 200.000<input id="hitung" class="lk-angka" inputmode="numeric" autocomplete="off" value="${esc(K.hitung)}"></label>`,
      kurang:()=>!angka(K.hitung)?"Ketik dulu jumlahnya.":angka(K.hitung)>200000?"Paling banyak Rp200.000.":"",ringkas:()=>["Uang diambil",rp(angka(K.hitung))]},
    {j:"Buat beli apa?",c:"Pilih satu. Tidak ada? Ketik di bawah.",g:"keluar",isi:()=>`<div class="metode lk-pilih" role="group" aria-label="Buat beli apa">${ALASAN_KELUAR.map(a=>`<button type="button" data-keluar-alasan="${esc(a)}" aria-pressed="${K.alasan===a}">${esc(a)}</button>`).join("")}</div>
      <label for="keluar-alasan">Lainnya<input id="keluar-alasan" maxlength="200" autocomplete="off" value="${esc(K.alasan)}"></label>`,kurang:()=>K.alasan.trim().length<3?"Pilih satu, atau ketik barangnya.":"",ringkas:()=>["Buat beli",K.alasan]},
    L_FOTO("Foto nota atau barangnya","Taruh di meja, pastikan tulisannya terbaca.","keluar","Ambil foto")]},
  waste:{kirim:["kirim-waste","Kirim ke pemilik"],isi:[
    {j:"Apa yang dibuang?",c:"Pilih minuman jadi atau bahan, lalu pilih namanya.",g:"buang",isi:()=>{const menu=K.wJenis==="menu";return `<div class="metode lk-pilih" role="group" aria-label="Yang dibuang"><button type="button" data-wjenis="menu" aria-pressed="${menu}">Minuman</button><button type="button" data-wjenis="bahan" aria-pressed="${!menu}">Bahan</button></div>
      <label for="w-id">${menu?"Menu":"Bahan"}<select id="w-id"><option value="">${menu?"Pilih menu":bahanWaste?"Pilih bahan":"Memuat bahan..."}</option>${pilihanWaste().map(([id,n])=>`<option value="${esc(id)}"${String(id)===K.wId?" selected":""}>${esc(n)}</option>`).join("")}</select></label>`},
      kurang:()=>K.wId?"":"Pilih dulu yang dibuang.",ringkas:()=>["Dibuang",(pilihanWaste().find(x=>String(x[0])===K.wId)||["","-"])[1]]},
    {j:"Berapa banyak?",c:"Ketik angkanya saja.",barang:()=>(pilihanWaste().find(x=>String(x[0])===K.wId)||["",""])[1],isi:()=>`<label for="hitung">Jumlah (${esc(satuanWaste())})<input id="hitung" class="lk-angka" inputmode="decimal" autocomplete="off" value="${esc(K.hitung)}"></label>`,
      kurang:()=>jumlahWaste()>0?"":"Ketik dulu jumlahnya.",ringkas:()=>["Jumlah",`${K.hitung} ${satuanWaste()}`]},
    {j:"Kenapa dibuang?",c:"Pilih yang paling cocok.",g:"buang",isi:()=>`<div class="metode lk-pilih" role="group" aria-label="Alasan">${ALASAN_WASTE.map(([k,n])=>`<button type="button" data-walasan="${k}" aria-pressed="${K.alasan===k}">${esc(n)}</button>`).join("")}</div>
      ${K.alasan==="lainnya"?`<label for="w-catatan">Ceritakan sedikit<input id="w-catatan" maxlength="200" autocomplete="off" value="${esc(K.catatan)}"></label>`:""}`,
      kurang:()=>!K.alasan?"Pilih satu alasan.":K.alasan==="lainnya"&&K.catatan.trim().length<3?"Tulis dulu alasannya.":"",ringkas:()=>["Kenapa",K.alasan==="lainnya"?K.catatan:(ALASAN_WASTE.find(x=>x[0]===K.alasan)||["",""])[1]]},
    L_FOTO("Foto dulu, baru buang","Barangnya harus kelihatan jelas di foto.","buang","Ambil foto")]}};
const pilihanWaste=()=>K.wJenis==="menu"?S.catalog.items.flatMap(i=>(i.variants||[]).map(v=>[v.id,`${i.name} ${v.name}`])):(bahanWaste||[]).map(x=>[x.id,x.name]);
const satuanWaste=()=>{if(K.wJenis==="menu")return "gelas";const b=(bahanWaste||[]).find(x=>String(x.id)===K.wId);return b?SATUAN[b.unit]||b.unit:""};
// Kerangka satu layar. n = nomor mulai 0; kaki = tombol utama.
function kartuLangkah({id,judul,cara,gambar,n,dari,isi,pesan,idPesan,utama}){return `<section class="card lk" id="${id}">
  <div class="lk-atas"><button type="button" class="btn sm ghost" id="lk-kembali">${n?"Kembali":"Tidak jadi"}</button><span class="small muted">${n+1} dari ${dari}</span></div>
  <div class="lk-jalur" aria-hidden="true"><i style="transform:scaleX(${(n+1)/dari})"></i></div>
  ${gambar}<h2 id="lk-judul" tabindex="-1">${judul}</h2><p class="lk-cara">${cara}</p>${isi}
  <p class="err" id="${idPesan}" role="alert">${esc(pesan)}</p>${utama}</section>`}
const gambarLangkah=g=>`<img class="lk-gambar" src="../assets/adegan/k-${g}.svg?v=1" width="276" height="224" alt="">`;
function vLangkahKas(){const L=LANGKAH[K.mode],n=Math.min(K.langkah||0,L.isi.length),s=L.isi[n],dari=L.isi.length+1;
  if(s)return kartuLangkah({id:"kas-langkah",judul:s.j,cara:s.c,gambar:s.barang?`<div class="lk-barang">${gambarBarang(K.wJenis==="menu"?"cup":s.barang())}<b>${esc(s.barang())}</b></div>`:gambarLangkah(s.g),n,dari,isi:s.isi(),pesan:K.pesan,idPesan:"pesan",utama:s.foto&&!K.foto?"":`<button type="button" class="btn lk-utama" id="lk-lanjut">Lanjut</button>`});
  return kartuLangkah({id:"kas-langkah",judul:"Sudah benar?",cara:"Cek lagi. Ada yang salah? Tekan Ubah.",gambar:"",n,dari,pesan:K.pesan,idPesan:"pesan",
    isi:`${vPengingatPulang()}${K.fotoUrl?`<img class="lk-bukti" src="${esc(K.fotoUrl)}" alt="Foto yang dikirim">`:""}<div class="lk-ringkas">${L.isi.map((x,i)=>{const [a,b]=x.foto?["Foto","Lihat di atas"]:x.ringkas();return `<button type="button" data-lk="${i}" aria-label="Ubah ${esc(a)}: ${esc(b)}"><span>${esc(a)}</span><b>${esc(b)}</b><i>Ubah</i></button>`}).join("")}</div>`,
    utama:`<button type="button" class="btn lunas lk-utama" id="${L.kirim[0]}"${K.sibuk?" disabled":""}>${K.sibuk?"Mengirim…":L.kirim[1]}</button>`})}
// Pindah langkah: gulir ke atas, lalu fokus ke isian (papan angka HP tetap terbuka) atau ke judul.
function sampaiLangkah(){scrollTo(0,0);const e=document.querySelector(".lk .lk-angka")||$("lk-judul");if(e)e.focus({preventScroll:true})}
function keLangkahKas(n){K.pesan="";if(n<0){if(K.fotoUrl)URL.revokeObjectURL(K.fotoUrl);K=K0()}else K.langkah=n;render();sampaiLangkah()}
function lanjutKas(){const p=LANGKAH[K.mode].isi[K.langkah||0].kurang();if(p){K.pesan=p;render();goyang($("pesan"));return}keLangkahKas((K.langkah||0)+1)}
function bindLangkahKas(){const kb=$("lk-kembali"),lj=$("lk-lanjut");if(kb)kb.onclick=()=>{if(!K.sibuk)keLangkahKas((K.langkah||0)-1)};if(lj)lj.onclick=lanjutKas;
  document.querySelectorAll("[data-lk]").forEach(b=>b.onclick=()=>{if(!K.sibuk)keLangkahKas(Number(b.dataset.lk))});
  const a=document.querySelector(".lk .lk-angka");if(a)a.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();if(lj)lj.click()}}}
// Begitu isian diketik, teguran merah langkah itu hilang.
document.addEventListener("input",e=>{const k=e.target.closest(".lk"),p=k&&k.querySelector(".err");if(p){K.pesan=HS.pesan="";p.textContent=""}});
/* Pengingat absen pulang (Tahap 29, sakelar pengingat_pulang): kru yang masih tercatat masuk saat serah terima/tutup. */
function vPengingatPulang(){if(!aturanKu().pengingat_pulang)return "";
  if(K.masih===undefined){K.masih=null;rpc("pos_absen_masih_masuk",{}).then(l=>{K.masih=l||[];render(true)},()=>{K.masih=[]})}
  const l=K.masih||[];if(!l.length)return "";
  return `<p class="warn" id="pengingat-pulang" role="alert">Belum absen pulang: ${l.map(x=>x.saya?"<b>kamu</b>":esc(x.name||"kru")).join(", ")}. Absen dulu sebelum pergi.</p>`}
/* ---------- Pengeluaran kecil dari laci (kasir): foto wajib, menunggu persetujuan pemilik ---------- */
const ALASAN_KELUAR=["Es batu","Gas","Plastik / cup","Air galon"];
const STATUS_KELUAR={menunggu:"menunggu pemilik",ok:"disetujui",ditolak:"ditolak"};
function vPengeluaranSaya(){const x=S.me.my_expenses||[];if(!x.length)return "";
  return `<div id="keluar-saya"><div class="small muted">Pengeluaran shift ini</div>${x.map(e=>`<div class="rg"><span>${esc(e.reason)} · <span class="lencana ${e.status==="ditolak"?"merah":e.status==="menunggu"?"kuning":"abu"}">${esc(STATUS_KELUAR[e.status]||e.status)}</span></span><span>${rp(e.amount)}</span></div>`).join("")}</div>`}
const bisaKeluar=()=>!K.sibuk&&angka(K.hitung)>0&&K.alasan.trim().length>=3&&!!K.foto;
function bindKeluar(){
  const h=$("hitung");if(h)h.oninput=()=>{K.hitung=digit(h.value).slice(0,6);h.value=K.hitung};
  const a=$("keluar-alasan");if(a)a.oninput=()=>{K.alasan=a.value};
  document.querySelectorAll("[data-keluar-alasan]").forEach(b=>b.onclick=()=>{K.alasan=b.dataset.keluarAlasan;lanjutKas()});
  const k=$("kirim-keluar");if(k)k.onclick=()=>{if(bisaKeluar())catatKeluar()}}
async function catatKeluar(){K.sibuk=true;K.pesan="";render();
  try{// foto terunggah sekali; bila pencatatan gagal lalu diulang, foto yang sama dipakai lagi
    if(!K.fotoPath){const path=`${S.user.id}/keluar-${acak()}.jpg`;
      const {error}=await S.sb.storage.from("bukti").upload(path,K.foto,{contentType:"image/jpeg",upsert:false});
      if(error)throw error;K.fotoPath=path}
    const r=await rpc("pos_cash_expense",{p_amount:angka(K.hitung),p_reason:K.alasan.trim(),p_photo_path:K.fotoPath});
    if(K.fotoUrl)URL.revokeObjectURL(K.fotoUrl);K=K0();toast(`Pengeluaran ${rp(r.amount)} tercatat, menunggu pemilik.`);
    await muatMe().catch(()=>{})}
  catch(e){K.pesan=errMsg(e)}
  K.sibuk=false;render()}
/* ---------- Catat waste (kasir): bahan/menu yang dibuang, foto wajib. Stok seharusnya ikut berkurang, tidak jadi selisih. ---------- */
const ALASAN_WASTE=[["tumpah","Tumpah"],["basi","Basi"],["tester","Tester / sampel"],["gagal","Gelas gagal"],["lainnya","Lainnya"]];
let bahanWaste=null;
async function muatBahanWaste(){if(bahanWaste)return;try{bahanWaste=await rpc("pos_stock_count_list")}catch(e){K.pesan=errMsg(e);render();return}
  if(!(K.mode==="waste"&&K.wJenis==="menu"))render()} // mode Minuman tidak memakai daftar bahan: jangan ganti formulir, daftar menu yang sedang dibuka kru ikut tertutup
const jumlahWaste=()=>Number(String(K.hitung||"").replace(/\./g,"").replace(",",".")); // gaya Indonesia: titik ribuan, koma desimal
const bisaWaste=()=>!K.sibuk&&!!K.wId&&jumlahWaste()>0&&!!K.alasan&&(K.alasan!=="lainnya"||K.catatan.trim().length>=3)&&!!K.foto;
function bindWasteKasir(){const segar=()=>{const k=$("kirim-waste");if(k)k.disabled=!bisaWaste()};
  document.querySelectorAll("[data-wjenis]").forEach(b=>b.onclick=()=>{if(K.wJenis!==b.dataset.wjenis){K.wJenis=b.dataset.wjenis;K.wId="";K.hitung=""}render()});
  document.querySelectorAll("[data-walasan]").forEach(b=>b.onclick=()=>{K.alasan=b.dataset.walasan;if(K.alasan==="lainnya"){render();const c=$("w-catatan");if(c)c.focus()}else lanjutKas()});
  const s=$("w-id");if(s)s.onchange=()=>{K.wId=s.value;render()};
  const h=$("hitung");if(h)h.oninput=()=>{K.hitung=K.wJenis==="menu"?digit(h.value).slice(0,2):h.value.replace(/[^\d.,]/g,"").slice(0,9);h.value=K.hitung;segar()};
  const c=$("w-catatan");if(c)c.oninput=()=>{K.catatan=c.value;segar()};
  const k=$("kirim-waste");if(k)k.onclick=catatWaste}
async function catatWaste(){if(!bisaWaste())return;K.sibuk=true;K.pesan="";render();
  try{if(!K.fotoPath){const path=`${S.user.id}/waste-${acak()}.jpg`;
      const {error}=await S.sb.storage.from("bukti").upload(path,K.foto,{contentType:"image/jpeg",upsert:false});
      if(error)throw error;K.fotoPath=path}
    const menu=K.wJenis==="menu",r=await rpc("pos_waste_record",{p_variant:menu?Number(K.wId):null,p_ingredient:menu?null:Number(K.wId),
      p_qty:jumlahWaste(),p_reason:K.alasan,p_note:K.catatan.trim()||null,p_photo_path:K.fotoPath});
    if(K.fotoUrl)URL.revokeObjectURL(K.fotoUrl);K=K0();toast(r.pending?"Tester sudah lewat batas shift ini: menunggu persetujuan pemilik.":"Waste tercatat.")}
  catch(e){K.pesan=errMsg(e)}
  K.sibuk=false;render()}
function bindKas(){bindPecahan();bindCeklis();bindAbsen();bindLangkahKas();
  const grup=x=>x==="keluar"||x==="waste"?x:"laci"; // pindah antar-form berfoto: form lama dikosongkan
  const m=(id,mode)=>{const b=$(id);if(b)b.onclick=()=>{if(K.mode!==null&&grup(K.mode)!==grup(mode)){if(K.fotoUrl)URL.revokeObjectURL(K.fotoUrl);K=K0()}K.mode=mode;K.langkah=0;K.pesan="";render();sampaiLangkah();if(mode==="tutup"&&perluHitung())muatDaftarStok();if(mode==="waste")muatBahanWaste()}};m("m-serah","serah");m("m-tutup","tutup");m("m-keluar","keluar");m("m-waste","waste");
  if(K.mode==="tutup"&&perluHitung()){bindHitungStok();return}
  if(K.mode==="keluar")bindKeluar();else if(K.mode==="waste")bindWasteKasir();
  else{const h=$("hitung");if(h)h.oninput=()=>{K.hitung=digit(h.value);h.value=K.hitung}}
  const f=$("foto-laci");if(f)f.onclick=async()=>{try{const x=await KasirFoto.ambil();const k=await KasirFoto.kecilkan(x);
      if(K.fotoUrl)URL.revokeObjectURL(K.fotoUrl);K.foto=k;K.fotoUrl=URL.createObjectURL(k);K.fotoPath=null;K.pesan="";render()}
    catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat")}};
  const t=$("kirim-tutup");if(t)t.onclick=tutupShift}
async function tutupShift(){if(!bisaTutup())return;K.sibuk=true; // kunci dulu: ketuk dobel tidak menutup shift dua kali
  const n=await antrean();if(n>0){K.sibuk=false;K.pesan=pesanAntre(n);render();return}
  K.pesan="";$("kirim-tutup").disabled=true;
  const serah=K.mode==="serah",sid=S.me.shift.id;
  try{// Foto laci terunggah sekali; kalau tutup shift gagal lalu diulang, foto yang sama dipakai lagi.
    if(!K.fotoPath){const path=`${S.user.id}/laci-${sid}-${acak()}.jpg`;
      const {error}=await S.sb.storage.from("bukti").upload(path,K.foto,{contentType:"image/jpeg",upsert:false});
      if(error)throw error;K.fotoPath=path}
    await rpc("pos_shift_close",{p_cash_counted:angka(K.hitung),p_photo_path:K.fotoPath,p_handover:serah});
    if(K.fotoUrl)URL.revokeObjectURL(K.fotoUrl);
    K=K0();J=J0();N=N0();B=B0();HS=H0();BESOK=null;S.tab="jual";S.tutup={handover:serah,shift:sid};setoranCek=S.user.id;
    if(!serah){const u=await rpc("pos_setoran_saya").catch(()=>null);if(u&&!u.diterima)S.tutup.setoran=u}
    await muatMe().catch(()=>{S.me={...S.me,shift:null}})}
  catch(e){K.pesan=errMsg(e);
    // Jawaban bisa hilang setelah server menutup shift: cocokkan ulang dengan server.
    // Ditolak karena hitung stok belum ada / basi: perbarui tanda dari server supaya layar Hitung stok tampil.
    if(putus(e)||/Hitung stok|hitung stok/.test(K.pesan))await muatMe().catch(()=>{});
    if(K.mode==="tutup"&&perluHitung()){K.pesan="";muatDaftarStok()}}
  K.sibuk=false;render()}

/* ---------- Hitung stok (buta) sebelum tutup toko ---------- */
// Wajib bila pemilik sudah mengatur resep. Kasir hanya melihat nama bahan + satuan, tidak pernah angka seharusnya.
const H0=()=>({daftar:null,isi:{},at:{},foto:null,fotoUrl:null,fotoPath:null,sibuk:false,memuat:false,pesan:"",jendela:null});
// Isian hitung disimpan di HP per shift (tutup aplikasi lalu buka lagi: isian kembali). Saran stok 34.
const kunciIsi=j=>S.me&&S.me.shift?`kasir.stok.${j}.${S.me.shift.id}`:null;
const simpanIsi=(j,o)=>{const k=kunciIsi(j);if(k)try{localStorage.setItem(k,JSON.stringify(o))}catch(e){}};
const bacaIsi=j=>{const k=kunciIsi(j);try{return k&&JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
const hapusIsi=j=>{const k=kunciIsi(j);if(k)try{localStorage.removeItem(k)}catch(e){}};
// 'at' lebih dari 3 jam ditolak server: kirim tanpa jam (dihitung jam kirim).
const atSah=a=>a&&Date.now()-new Date(a).getTime()<3*36e5?a:undefined;
let BESOK=null; // "Besok perlu beli" setelah hitung tutup
let HS=H0();
const perluHitung=()=>{const c=S.me&&S.me.shift&&S.me.shift.stock_count;return !!(c&&c.required&&!c.done)};
const SATUAN={g:"gram",ml:"ml",pcs:"pcs",porsi:"porsi"};
// Angka desimal: koma atau titik, paling banyak 3 angka di belakang koma.
const desimal=v=>{let t=String(v||"").replace(/[^\d.,]/g,"").replace(/\./g,",");const i=t.indexOf(",");
  if(i>=0)t=t.slice(0,i+1)+t.slice(i+1).replace(/,/g,"").slice(0,3);return t.slice(0,12)};
const bisaKirimStok=()=>jendelaTutup()&&!!HS.daftar&&HS.daftar.length>0&&!HS.sibuk&&!!HS.foto&&HS.daftar.every(b=>/^\d+(,\d+)?$/.test(HS.isi[b.id]||""));
// simpanPesan: pesan galat kiriman tetap tampil (daftar dimuat ulang karena berubah di server).
async function muatDaftarStok(simpanPesan){if(HS.memuat)return;HS.memuat=true;if(!simpanPesan)HS.pesan="";
  try{HS.daftar=await rpc("pos_stock_count_list");const l=bacaIsi("tutup");if(l){HS.isi={...l.isi,...HS.isi};HS.at={...l.at,...HS.at}}}catch(e){HS.pesan=errMsg(e)}
  // Jendela hitung tutup (Tahap stok c). Fungsi belum ada di database = selalu terbuka seperti dulu.
  try{HS.jendela=await rpc("pos_stok_jendela",{})}catch(e){HS.jendela={ada:false}}
  HS.memuat=false;if(S.screen==="jual"&&S.tab==="kas")render()}
const jendelaTutup=()=>{const w=HS.jendela;return !w||!w.ada||w.buka||w.lewat};
const jamJendela=t=>String(t||"").slice(11,16);
const isiStokSah=b=>/^\d+(,\d+)?$/.test(HS.isi[b.id]||"");
function keLangkahStok(n){HS.pesan="";if(n<0){K=K0();HS.langkah=null}else HS.langkah=n;render();sampaiLangkah()}
function vHitungStok(){const d=HS.daftar,w=HS.jendela||{};
  if(w.ada&&!w.buka&&!w.lewat)return `<section class="card" id="hitung-stok"><h2>Timbang semua bahan</h2><p class="muted" id="hs-jendela">Hitung stok dibuka pukul ${esc(jamJendela(w.mulai))}.</p></section>`;
  if(d&&d.length&&!HS.semua){if(HS.langkah==null){const x=d.findIndex(b=>!isiStokSah(b));HS.langkah=x<0?d.length:x}
    const n=Math.min(HS.langkah,d.length),b=d[n],dari=d.length+1;
    return kartuLangkah({id:"hitung-stok",n,dari,pesan:HS.pesan,idPesan:"hs-pesan",
      judul:b?`${/^(g|ml)$/.test(b.unit)?"Timbang":"Hitung"} ${esc(b.name)}`:"Foto rak bahannya",
      cara:b?(/^(g|ml)$/.test(b.unit)?"Taruh di timbangan, ketik angkanya. Boleh koma: 1,5.":"Hitung satu-satu, ketik jumlahnya."):"Foto semua bahan di rak dalam satu gambar.",
      gambar:b?`<div class="lk-barang">${gambarBarang(b.name)}</div>`:gambarLangkah("foto-rak"),
      isi:b?`<label for="hs-${esc(b.id)}">Berapa ${esc(SATUAN[b.unit]||b.unit)}?<input id="hs-${esc(b.id)}" class="lk-angka" data-hs="${esc(b.id)}" inputmode="decimal" autocomplete="off" value="${esc(HS.isi[b.id]||"")}"></label>`:vFotoLangkah("foto-rak",HS,"Ambil foto rak"),
      utama:(b?`<button type="button" class="btn lk-utama" id="lk-lanjut">Lanjut</button>`:!HS.foto?"":`<button type="button" class="btn lunas lk-utama" id="hs-kirim"${HS.sibuk?" disabled":""}>${HS.sibuk?"Mengirim…":"Simpan, lanjut ke kas"}</button>`)+`<button type="button" class="btn sm ghost" id="hs-semua">Isi semua sekaligus</button>`})}
  return `<section class="card" id="hitung-stok"><h2>${w.penuh?"Hitung penuh mingguan":"Timbang semua bahan"}</h2>
    ${d&&d.length?`<button type="button" class="btn sm ghost" id="hs-satu">Satu per satu</button>`:""}
    ${tanya(gbr("timbang")+"Timbang, ketik angkanya. Boleh koma: 1,5.","Hitung cadangan dan kemasan dulu, bahan yang sedang dipakai terakhir.")}
    ${w.lewat?`<p class="small muted">Sudah lewat 30 menit dari jam tutup.</p>`:""}
    ${!d?`${HS.memuat?kerangka(0,"Membuka daftar bahan…"):"<p class=\"muted\"></p>"}${HS.memuat?"":`<button type="button" class="btn ghost" id="hs-muat">${HS.pesan?"Muat ulang daftar":"Muat daftar bahan"}</button>`}`
      :d.length?d.map(b=>`<label for="hs-${esc(b.id)}" class="hs-baris"><span>${esc(b.name)} <span class="small muted">(${esc(SATUAN[b.unit]||b.unit)})</span></span>
        <input id="hs-${esc(b.id)}" data-hs="${esc(b.id)}" inputmode="decimal" autocomplete="off" value="${esc(HS.isi[b.id]||"")}"></label>`).join("")
      :`<p class="muted">Belum ada bahan yang perlu dihitung.</p>`}
    <div class="fotobox"><button type="button" class="btn ghost" id="foto-rak"${HS.sibuk?" disabled":""}>${HS.foto?"Ganti foto rak":"Ambil foto rak"}</button>
    ${HS.fotoUrl?`<img class="prat" src="${esc(HS.fotoUrl)}" alt="Pratinjau foto rak">`:`<span class="small muted">Foto rak bahan wajib.</span>`}</div>
    <p class="err" id="hs-pesan" role="alert">${esc(HS.pesan)}</p>
    <button type="button" class="btn lunas" id="hs-kirim"${bisaKirimStok()?"":" disabled"}>Simpan, lanjut ke kas</button></section>`}
const vBesok=()=>BESOK?`<section class="card" id="besok-beli"><h2>Stok tersimpan</h2><p>${BESOK.length?`Besok perlu beli: ${BESOK.map(esc).join(", ")}.`:"Stok aman untuk besok."}</p></section>`:"";
function bindHitungStok(){
  const mu=$("hs-muat");if(mu)mu.onclick=()=>muatDaftarStok();
  document.querySelectorAll("[data-hs]").forEach(i=>i.oninput=()=>{HS.isi[i.dataset.hs]=desimal(i.value);i.value=HS.isi[i.dataset.hs];
    HS.at[i.dataset.hs]=new Date().toISOString();simpanIsi("tutup",{isi:HS.isi,at:HS.at});if(HS.semua)$("hs-kirim").disabled=!bisaKirimStok()});
  const n=HS.langkah||0,kb=$("lk-kembali"),lj=$("lk-lanjut"),sm=$("hs-semua"),st=$("hs-satu");
  if(kb)kb.onclick=()=>{if(!HS.sibuk)keLangkahStok(n-1)};
  if(lj)lj.onclick=()=>{if(!isiStokSah(HS.daftar[n])){HS.pesan="Ketik dulu angkanya. Habis? Ketik 0.";render();goyang($("hs-pesan"));return}keLangkahStok(n+1)};
  const an=document.querySelector(".lk .lk-angka");if(an)an.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();lj.click()}};
  if(sm)sm.onclick=()=>{HS.semua=true;render()};if(st)st.onclick=()=>{HS.semua=false;HS.langkah=null;render()};
  const f=$("foto-rak");if(f)f.onclick=async()=>{try{const x=await KasirFoto.ambil();const k=await KasirFoto.kecilkan(x);
      if(HS.fotoUrl)URL.revokeObjectURL(HS.fotoUrl);HS.foto=k;HS.fotoUrl=URL.createObjectURL(k);HS.fotoPath=null;HS.pesan="";render()}
    catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat")}};
  const t=$("hs-kirim");if(t)t.onclick=kirimHitungStok}
async function kirimHitungStok(){if(!bisaKirimStok()){if(!HS.semua&&!HS.sibuk){HS.pesan=HS.foto?"Masih ada bahan yang belum diisi.":"Ambil fotonya dulu.";if(HS.foto)HS.langkah=null;render()}return}HS.sibuk=true;HS.pesan="";render();
  try{// Foto rak terunggah sekali; bila kiriman gagal lalu diulang, foto yang sama dipakai lagi.
    if(!HS.fotoPath){const path=`${S.user.id}/rak-${S.me.shift.id}-${acak()}.jpg`;
      const {error}=await S.sb.storage.from("bukti").upload(path,HS.foto,{contentType:"image/jpeg",upsert:false});
      if(error)throw error;HS.fotoPath=path}
    await rpc("pos_stock_count_submit",{p_items:HS.daftar.map(b=>({ingredient_id:b.id,counted:HS.isi[b.id].replace(",","."),at:atSah(HS.at[b.id])})),p_photo_path:HS.fotoPath});
    hapusIsi("tutup");if(HS.fotoUrl)URL.revokeObjectURL(HS.fotoUrl);HS=H0();
    try{BESOK=await rpc("pos_stok_besok_beli",{})}catch(e){BESOK=null}await muatMe();toast("Hitung stok tersimpan.")}
  catch(e){HS.pesan=errMsg(e);HS.sibuk=false;
    // Jawaban bisa hilang setelah server menyimpan: cocokkan ulang dengan server.
    if(putus(e))await muatMe().catch(()=>{});
    if(!perluHitung()){if(HS.fotoUrl)URL.revokeObjectURL(HS.fotoUrl);HS=H0()}
    // Daftar bahan berubah di server (pemilik mengubah resep): muat ulang daftar, isian yang sama tetap.
    else if(/daftar hitung|semua bahan|Belum ada bahan/.test(HS.pesan)){HS.sibuk=false;await muatDaftarStok(true);
      HS.langkah=null;if(HS.daftar)HS.pesan="Daftar bahan berubah. Periksa dan isi lagi, lalu kirim."}}
  HS.sibuk=false;render()}

/* ---------- Nota: nota shift ini + antrean, ajukan batal ---------- */
const N0=()=>({server:null,galat:"",memuat:false,sel:null,foto:null,fotoMuat:null,batal:null,hapusTap:null,lama:null,no:"",hari:null,pesanCari:"",mencari:false,buka:false});
let N=N0();
/* ---------- Nota lama dan layar tidak tidur (kasir/nota-lama.sql; sakelar di Atur > Nota lama dan layar) ---------- */
// Setelan terakhir disimpan di HP supaya layar tetap dijaga saat dibuka tanpa sinyal. Kosong = SQL belum dipasang: seperti dulu.
const setelanLama=()=>S.notaLama||bacaJson("kasir.notalama")||{};
function pakaiSetelanLama(d){S.notaLama=d;try{if(d)localStorage.setItem("kasir.notalama",JSON.stringify(d));else localStorage.removeItem("kasir.notalama")}catch(e){}jagaLayar()}
async function muatSetelanLama(){try{const d=await rpc("pos_nota_lama_data");pakaiSetelanLama(d);if(S.tab==="nota")gambarLatar()}catch(e){if(!putus(e))pakaiSetelanLama(null)}}
let kunciLayar=null,mintaLayar=false;
async function jagaLayar(){if(!(S.user&&S.me&&S.me.shift&&setelanLama().layar&&!document.hidden)){const k=kunciLayar;kunciLayar=null;if(k)k.release().catch(()=>{});return}
  if(kunciLayar||mintaLayar||!navigator.wakeLock)return;mintaLayar=true;let k=null;
  try{k=await navigator.wakeLock.request("screen");kunciLayar=k;k.addEventListener("release",()=>{if(kunciLayar===k)kunciLayar=null})}catch(e){}
  mintaLayar=false;if(k)jagaLayar()} // shift bisa tertutup selagi menunggu
document.addEventListener("visibilitychange",jagaLayar);
const cariNotaServer=id=>(N.server||[]).find(x=>x.id===id)||(N.lama&&N.lama.id===id?N.lama:null);
// Hari di nomor nota memakai jam WITA. i = berapa hari ke belakang.
const hariNota=i=>{const d=new Date(Date.now()-i*864e5),f=o=>d.toLocaleDateString("id-ID",{timeZone:"Asia/Makassar",...o}),tgl={day:"numeric",month:"short"};
  return {no:d.toLocaleDateString("en-CA",{timeZone:"Asia/Makassar"}).slice(2).replace(/-/g,""),nama:i===0?`Hari ini, ${f(tgl)}`:i===1?`Kemarin, ${f(tgl)}`:f({weekday:"short",...tgl})}};
const daftarHari=()=>Array.from({length:setelanLama().hari+1},(_,i)=>hariNota(i));
const hariPilih=()=>{const h=daftarHari();return h.find(x=>x.no===N.hari)||h[1]};
// "14" + hari pilihan = 261230-014; nomor lengkap juga boleh. Tanpa kode cabang, server memakai cabang shift ini.
const rapiNo=t=>{const s=t.trim().toUpperCase();if(/^\d{1,4}$/.test(s))return `${hariPilih().no}-${s.padStart(3,"0")}`;
  const m=/^(\d{6})[\s-]*(\d{3,})$/.exec(s);return m?`${m[1]}-${m[2]}`:s};
function vCariLama(){const c=setelanLama();if(!c.cari||!S.me||!S.me.shift&&S.me.role!=="pemilik")return "";
  return `<details class="card cetak-lipat nl"${N.buka?" open":""}><summary>Cari nota lama</summary><form id="nl-form"><div class="uk-atas"><p>Pilih harinya, lalu ketik angka paling belakang di nomor nota.</p><img src="../assets/adegan/kucing-nota.svg" alt="" width="220" height="200"></div>
  <div class="nl-isi"><label for="nl-hari-nota">Hari<select id="nl-hari-nota">${daftarHari().map(h=>`<option value="${h.no}"${h.no===hariPilih().no?" selected":""}>${esc(h.nama)}</option>`).join("")}</select></label>
  <label for="nl-no">Nomor<input id="nl-no" type="text" inputmode="numeric" maxlength="24" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="014" aria-describedby="nl-pesan" value="${esc(N.no)}"></label></div>
  <p class="err" id="nl-pesan" role="alert">${esc(N.pesanCari)}</p><button type="submit" class="btn" id="nl-cari"${N.mencari?" disabled":""}>${N.mencari?"Mencari...":"Cari nota"}</button></form></details>`}
async function cariLama(){const n=N,no=rapiNo(n.no),hari=hariPilih().nama;if(n.mencari)return;if(!no){n.pesanCari="Isi angka nomor notanya dulu.";render();return}
  n.mencari=true;n.pesanCari="";render();
  try{const d=await rpc("pos_nota_lama_cari",{p_no:no});if(d){n.lama=d;n.no="";n.sel={tipe:"server",id:d.id}}else n.pesanCari=/^\d{1,4}$/.test(n.no.trim())?`Nota ${n.no.trim()} tidak ketemu di ${hari}. Coba hari lain atau cek angkanya.`:`Nota ${no} tidak ketemu. Cek lagi nomornya.`}
  catch(e){n.pesanCari=errMsg(e)}
  n.mencari=false;if(N===n&&S.tab==="nota")render()}
// Sesudah bayar, batal hanya karena kesalahan kita (pemilik 30 Des 2026: "Kalu udah bayar tidak boleh").
const ALASAN=[["Salah input","input"],["Salah buat","buat"],["Bahan habis","habis"],["Bayar dua kali","dobel"],["Lainnya","lain"]];
const gbBatal=g=>`<img src="../assets/adegan/b-${g}.svg?v=1" width="138" height="112" alt="">`;
// Alasan yang diketik sendiri (Lainnya) dan alasan lama memakai gambar kertas dan pensil.
const gambarAlasan=a=>gbBatal((ALASAN.find(x=>x[0]===a)||["","lain"])[1]);
/* ---------- Batal nota: uang kembali (kasir/uang-kembali.sql; sakelar di Atur > Batal nota) ---------- */
// S.batal = {aktif, manajer, teks, daftar}. null = SQL belum dipasang: alur batal lama.
let UK={yakin:null,galat:"",beres:null};
const batalAktif=()=>!!(S.batal&&S.batal.aktif);
const uangTunggu=()=>((S.batal||{}).daftar||[]).filter(x=>!x.selesai);
const adaManajer=()=>!!(window.KasirPemilik&&S.batal&&S.batal.manajer&&S.me&&S.me.role==="kasir");
async function muatUang(){if(!S.user||!daring()||document.hidden)return;const siapa=S.user.id,dulu=JSON.stringify(S.batal),n=uangTunggu().length;let d;
  try{d=await rpc("pos_batal_data")}catch(e){if(putus(e))return;d=null}
  if(!S.user||S.user.id!==siapa)return;S.batal=d;
  if(uangTunggu().length>n)ting();if(adaManajer())await window.KasirPemilik.segarManajer();
  if(JSON.stringify(S.batal)!==dulu){renderTab();gambarLatar(()=>S.screen==="jual"&&["jual","nota","kas","bahan"].includes(S.tab)&&!(S.tab==="jual"&&J.tahap!=="menu"))}}
setInterval(()=>{if(S.screen==="jual")muatUang()},60*1000);
// Isi nota pembatalan untuk printer. u = satu baris S.batal.daftar.
const dataBatal=u=>({id:u.nota_id,no:u.no,at:u.at,total:u.total,metode:u.metode,batal:{jumlah:u.jumlah,selesai:u.selesai,teks:S.batal.teks},
  baris:(u.lines||[]).map(l=>({qty:l.qty,item:l.item,variant:[l.variant,l.options?"("+l.options+")":""].filter(Boolean).join(" "),price:l.free?0:l.price}))});
async function cetakBatal(u,b){b.disabled=true;const r=await KasirCetak.cetak(dataBatal(u));if(b.isConnected)b.disabled=false;if(!r.ok)toast(r.pesan,"galat")}
// Tampil di Jual, Nota, Kas, dan layar tanpa shift. Di langkah tutup toko: hanya langkah pertama dan terakhir, supaya isiannya tidak terdorong.
function vUang(){const L=K.mode&&S.tab==="kas"&&LANGKAH[K.mode];if(L&&K.langkah>0&&K.langkah<L.isi.length)return "";
  const beres=((S.batal||{}).daftar||[]).find(x=>x.id===UK.beres&&x.selesai);
  return (beres?`<section class="card uk uk-beres" role="status"><div class="uk-atas"><div><h2>${rp(beres.jumlah)} sudah dikembalikan</h2><p class="small muted">Nota ${esc(beres.no)}. Kasih nota pembatalannya ke pembeli.</p></div>${gbBatal("beres")}</div>
    <button type="button" class="btn" data-uk-cetak="${esc(beres.id)}">Cetak nota pembatalan</button><button type="button" class="btn ghost" id="uk-tutup">Selesai</button></section>`:"")
  +uangTunggu().map(u=>{const y=UK.yakin===u.id;return `<section class="card uk"><div class="uk-atas"><div><h2>Kembalikan ${rp(u.jumlah)} tunai</h2>
    <p>${(u.lines||[]).map(l=>`${esc(l.qty)}× ${esc(l.item)} ${esc(l.variant)}`).join(", ")}</p><p class="small muted">Nota ${esc(u.no)} batal · ${esc(u.metode)} · ${esc(waktuHP(u.at))}</p></div>${gbBatal("kembali")}</div>
    ${UK.galat&&UK.galatId===u.id?`<p class="err" role="alert">${esc(UK.galat)}</p>`:""}
    ${S.me.shift?`<button type="button" class="btn${y?" lunas":""}" data-uk="${esc(u.id)}">${y?`${rp(u.jumlah)} sudah di tangan pembeli? Ketuk lagi`:"Uang sudah dikembalikan"}</button>`:`<p class="small"><b>Buka toko dulu.</b> Uangnya diambil dari laci.</p>`}</section>`}).join("")}
function bindUang(){const cari=id=>S.batal.daftar.find(x=>String(x.id)===id);
  document.querySelectorAll("[data-uk]").forEach(b=>b.onclick=async()=>{const u=cari(b.dataset.uk);UK.galat="";
    if(UK.yakin!==u.id){UK.yakin=u.id;render();return}
    b.disabled=true; // server mencatat sekali walau tertekan dua kali atau terkirim ulang
    try{const r=await rpc("pos_uang_kembali",{p_req:u.id});u.selesai=r.selesai;UK={yakin:null,galat:"",beres:u.id}}
    catch(e){UK={...UK,yakin:null,galatId:u.id,galat:putus(e)?"Belum tercatat karena internet putus. Tekan lagi, tidak akan dobel.":errMsg(e)}}
    render()});
  document.querySelectorAll("[data-uk-cetak]").forEach(b=>b.onclick=()=>cetakBatal(cari(b.dataset.ukCetak),b));
  const t=$("uk-tutup");if(t)t.onclick=()=>{UK.beres=null;render()}}
const waktuHP=iso=>{const d=new Date(iso);if(isNaN(d))return "";
  return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit",hour12:false}).format(d).replace(".",":")};
const lapor=()=>bacaJson("kasir.lapor")||[];
const sudahLapor=id=>lapor().includes(id);
const catatLapor=id=>{const a=lapor();if(!a.includes(id)){a.push(id);tulisJson("kasir.lapor",a.slice(-200))}};
const antreKu=()=>S.antre.filter(it=>S.user&&Antrean.milik(it)===S.user.id).slice().sort((a,b)=>b.dibuat-a.dibuat);
const namaMetode=id=>{const m=cat().methods.find(x=>String(x.id)===String(id));return m?m.name:"-"};
function barisAntre(it){const p=it.payload||{},peta={};
  for(const i of cat().items)for(const v of i.variants||[])peta[v.id]={item:i.name,variant:v.name,price:v.price};
  return (p.lines||[]).map(l=>{const m=peta[l.variant_id]||{item:"Menu",variant:"",price:0},o=l.options||[];
    return {qty:l.qty,...m,variant:m.variant+(o.length?" ("+opsiLabel(o)+")":""),price:m.price+opsiHarga(o)}})}
const linkLaporWa=t=>CFG.waNomor?"https://wa.me/"+CFG.waNomor+"?text="+encodeURIComponent(t):"";
function teksLaporAntre(it){const p=it.payload||{};
  return ["Nota kasir gagal terkirim ke server.",`Kasir: ${S.me&&S.me.name||""}`,`ID: ${it.id}`,`Waktu di HP: ${p.client_at||"-"}`,
    `Total: ${rp(p.total)} (${namaMetode(p.method_id)})`,...barisAntre(it).map(l=>`${l.qty}× ${l.item} ${l.variant}`),`Alasan: ${it.error}`].join("\n")}
async function muatNota(){if(N.memuat||!S.user)return;N.memuat=true;
  try{N.server=await rpc("pos_my_notas");N.galat=""}
  catch(e){N.galat=putus(e)?"Daftar nota dari server butuh internet.":errMsg(e)}
  N.memuat=false;if(S.screen==="jual"&&S.tab==="nota")render()}
function ketukBaris(tipe,id){N.sel={tipe,id};N.foto=null;N.fotoMuat=null;N.batal=null;N.hapusTap=null;render()}
function vBaris(){const q=antreKu(),sv=N.server||[];
  const baris=[...q.map(it=>{const p=it.payload||{};
      return `<button type="button" class="nota-baris" data-q="${esc(it.id)}"><span><b>${rp(p.total)}</b> · ${esc(namaMetode(p.method_id))}<span class="small muted"> · ${esc(waktuHP(p.client_at))}</span></span>
      <span class="lencana ${it.error?"merah":"kuning"}">${it.error?"Ditolak server":"Belum terkirim"}</span></button>`}),
    ...sv.map(n=>`<button type="button" class="nota-baris" data-n="${esc(n.id)}"><span><b>${esc(n.no)}</b> · ${rp(n.total)}<span class="small muted"> · ${esc(n.method)} · ${esc(waktuHP(n.client_at))}</span></span>
      ${n.status==="uji"?`<span class="lencana kuning">UJI</span>`:n.status==="batal"?`<span class="lencana abu">Batal</span>`:n.has_void_request?`<span class="lencana kuning">Menunggu persetujuan</span>`:""}</button>`)];
  return baris.length?baris.join(""):(N.memuat?kerangka(3):kabar("nota","Belum ada nota di shift ini.","Nota muncul di sini begitu pesanan lunas."))}
/* ---------- Cetak nota thermal 58/80 mm (kasir/cetak.js). Setelan per HP; gagal cetak tidak pernah menahan transaksi. ---------- */
function dataStruk(s){const r=s.hasil||{},K=KasirKode,ada=!s.uji&&(r.code_status==="aktif"||r.code_status==="ditahan")&&!!s.kode;
  return {id:s.id,no:r.no,at:s.at,kasir:S.me&&S.me.name||"",nama:s.nama,antre:K.antrean(r.no),baris:s.baris,sub:s.sub,diskon:s.diskon,promo:s.promo,hadiah:s.hadiah,
    total:r.total,metode:s.metode,uang:s.uang,kembali:s.uang!=null?s.uang-r.total:null,kode:ada?K.tampil(s.kode):null,urlKlaim:ada?K.urlNota(s.kode):null,uji:s.uji}}
// Cetak ulang: isi lengkap dari arsip HP ini (kode klaim, uang diterima); tanpa arsip = isi dari server, tanpa QR.
function dataUlang(sel){const a=KasirCetak.dariArsip(sel.id)||{};
  if(sel.tipe!=="server")return {...a,ulang:true};
  const n=cariNotaServer(sel.id)||{};
  return {...a,id:n.id,no:n.no||a.no,at:a.at||n.client_at,kasir:a.kasir||n.kasir||S.me.name||"",metode:n.method||a.metode,total:n.total,uji:n.status==="uji",ulang:true,
    baris:a.baris||(n.lines||[]).map(l=>({qty:l.qty,item:l.item,variant:[l.variant,l.options?"("+l.options+")":"",l.note?"“"+l.note+"”":""].filter(Boolean).join(" "),price:l.free?0:l.price}))}}
const NAMA_CARA={gambar:"Gambar ke app printer",bt:"Bluetooth",browser:"Print"};
const ringkasCetak=()=>{const c=KasirCetak.setelan();return `${c.mm} mm · ${NAMA_CARA[c.cara]}${c.otomatis?" · otomatis":""}`};
const tombolCetak=(label="Cetak nota")=>`<button type="button" class="btn ghost" id="cetak-nota">${label}</button><p class="small muted tengah-teks cetak-ket">Printer: ${esc(ringkasCetak())}</p>`;
// Selama mencetak: printer kecil mengeluarkan struk pelan (hanya tampil selama menunggu; diam bila kurangi gerak/Mode Cepat).
const PRINTER=`<div class="cetak-anim" role="status" aria-live="polite"><div class="pr" aria-hidden="true"><span class="pr-struk"><i></i><i></i><i></i><b></b></span><span class="pr-badan"></span></div><p>Mencetak nota…</p></div>`;
async function cetakStruk(d){const b=$("cetak-nota");let anim=null;
  tombolKetuk=null; // tombol cetak diatur di sini; kalau ikut tandaSibuk, cetak yang langsung gagal membuatnya mati terus
  if(b){b.disabled=true;b.textContent="Mencetak…";b.insertAdjacentHTML("afterend",PRINTER);anim=b.nextElementSibling}
  KasirCetak.arsipkan(d);let r;try{r=await KasirCetak.cetak(d)}finally{if(anim)anim.remove()}
  // shortcut: cetak ulang saat offline tidak tercatat (tanpa antrean); tambah antrean bila celah ini dipakai
  if(d.ulang&&d.id&&!d.uji)rpc("pos_cetak_ulang_catat",{p_nota:d.id,p_device:S.device}).catch(()=>{});
  if(b&&b.isConnected){b.disabled=false;b.textContent=d.ulang?"Cetak ulang":"Cetak nota"}
  const lama=$("cetak-gagal");if(lama)lama.remove();
  if(!r.ok){if(b&&b.isConnected){b.textContent="Coba cetak lagi";getar([40,60,40]); // menetap di dekat tombol: tidak hilang sebelum terbaca
      b.insertAdjacentHTML("beforebegin",`<div id="cetak-gagal">${kabar("printer","Nota tidak tercetak.",r.pesan.replace(/^Nota tidak tercetak: /,""),"",true)}</div>`)}
    else toast(r.pesan,"galat")}
  if(!d.ulang)await cetakLabel(d)} // label gelas ikut otomatis setelah nota (setelan Label)
const LABEL_SUDAH=new Set(); // satu nota = satu kali label (Lunas otomatis atau setelah cetak nota), cetak ulang nota tidak menggandakan label
async function cetakLabel(d){if(d.id&&LABEL_SUDAH.has(d.id))return {ok:true,lewat:true};
  const r=await KasirCetak.cetakLabel(d);if(r.ok&&!r.lewat&&d.id)LABEL_SUDAH.add(d.id);if(!r.ok)toast(r.pesan,"galat");return r}
function bindCetak(data){const b=$("cetak-nota");if(b)b.onclick=()=>cetakStruk(data())}
function vAturCetak(){const C=KasirCetak,bt=C.btBisa();if(!bt&&C.setelan().cara==="bt")C.simpan({cara:"browser"});
  const s=C.setelan(),nm=C.namaPrinter();
  return `<div class="cetak-atur"><p class="small muted">Setelan ini hanya untuk HP ini.</p>
  <div><div class="small muted">Lebar kertas</div><div class="metode" role="group" aria-label="Lebar kertas">${[58,80].map(m=>`<button type="button" data-cetak-mm="${m}" aria-pressed="${s.mm===m}">${m} mm</button>`).join("")}</div></div>
  <div><div class="small muted">Cara cetak</div><div class="metode" role="group" aria-label="Cara cetak"><button type="button" data-cetak-cara="gambar" aria-pressed="${s.cara==="gambar"}"${C.bisaBagi()?"":" disabled"}>Gambar ke app printer</button><button type="button" data-cetak-cara="bt" aria-pressed="${s.cara==="bt"}"${bt?"":" disabled"}>Bluetooth langsung</button><button type="button" data-cetak-cara="browser" aria-pressed="${s.cara==="browser"}">Print</button></div></div>
  ${s.cara==="bt"?`<p class="small">Printer: <b>${nm?esc(nm):"belum disambungkan"}</b></p><button type="button" class="btn ghost" id="cetak-sambung">${nm?"Sambungkan ulang":"Sambungkan printer Bluetooth"}</button>`
    :s.cara==="gambar"?tanya("Tekan Cetak nota, lalu pilih app printernya.","App printer ada di menu Bagikan, misalnya iPrint atau Thermer. Nota sudah hitam-putih selebar kertas.")
    :tanya("Memakai jendela cetak HP.","Android: pasang RawBT, lalu pilih RawBT sebagai printer. iPhone dan iPad: pakai printer AirPrint.")}
  ${tanya("Bingung pilih cara cetak?",`<ul class="small panduan-cetak"><li><b>iPhone:</b> buka Kasir di browser Bluefy untuk "Bluetooth langsung", atau pakai "Gambar ke app printer" di Safari.</li>
  <li><b>Android:</b> paling cepat "Bluetooth langsung" di Chrome; kalau printer tidak mau tersambung, pakai "Gambar ke app printer".</li></ul>`)}
  <label class="saklar" for="cetak-otomatis"><input type="checkbox" id="cetak-otomatis"${s.otomatis?" checked":""}> Cetak otomatis setelah Lunas</label>
  <fieldset class="cetak-struk"><legend class="small muted">Isi nota</legend>
  <label class="saklar" for="struk-ringkas"><input type="checkbox" id="struk-ringkas"${s.ringkas?" checked":""}> Nota ringkas (hemat kertas)</label>
  ${[["logo","Logo"],["alamat","Alamat toko"],["kasir","Nama kasir"],["kartu","QR kartu koi"],["ig","Instagram"]].map(([k,n])=>`<label class="saklar" for="tampil-${k}"><input type="checkbox" data-struk-bagian="${k}" id="tampil-${k}"${s.sembunyi.includes(k)?"":" checked"}> Tampilkan ${n}</label>`).join("")}
  <label for="struk-kaki">Pesan di kaki nota (kosong = "Terima kasih sudah mampir!")<input id="struk-kaki" maxlength="90" autocomplete="off" value="${esc(s.kaki)}" placeholder="mis. Sampai jumpa di karavan!"></label></fieldset>
  <fieldset class="cetak-label"><legend class="small muted">Label stiker gelas (otomatis tiap Lunas)</legend>
  <div class="metode" role="group" aria-label="Cara cetak label">${[["mati","Mati"],["sama","Printer nota"],["gambar","Gambar ke app label"],["bt2","Printer label Bluetooth"]].map(([k,n])=>`<button type="button" data-label-cara="${k}" aria-pressed="${s.label===k}"${k==="bt2"&&!(window.KasirPrinter2&&KasirPrinter2.didukung())?" disabled":""}>${n}</button>`).join("")}</div>
  ${s.label==="bt2"?`<p class="small">Printer label: <b>${esc((window.KasirPrinter2&&KasirPrinter2.nama())||"belum disambungkan")}</b></p><button type="button" class="btn ghost" id="label-sambung">Sambungkan printer label</button>`:""}
  ${s.label!=="mati"?`<button type="button" class="btn ghost" id="label-contoh">Cetak label contoh</button>`:""}</fieldset>
  <button type="button" class="btn ghost" id="cetak-contoh">Cetak contoh</button>
  <button type="button" class="btn ghost" id="cetak-qris">Cetak QRIS toko (untuk meja)</button>
  ${(()=>{const L=window.KasirLayar?KasirLayar.setelan():{};return `<fieldset class="cetak-layar"><legend class="small muted">Layar tambahan (bawaan mati)</legend>
  <label class="saklar" for="layar-pelanggan"><input type="checkbox" id="layar-pelanggan"${L.pelanggan?" checked":""}> Layar pelanggan (di layar kedua)</label>
  ${L.pelanggan?`<a class="btn ghost" href="layar-pelanggan.html" target="_blank" rel="noopener">Buka layar pelanggan</a><p class="small muted">Geser jendelanya ke monitor yang menghadap pembeli.</p>`:""}
  <label class="saklar" for="layar-dapur"><input type="checkbox" id="layar-dapur"${L.dapur?" checked":""}> Layar dapur (langsung buka Antrean, huruf besar)</label></fieldset>`})()}</div>`}
function bindAturCetak(){const C=KasirCetak,ul=()=>{N.printer=true;render()};
  document.querySelectorAll("[data-cetak-mm]").forEach(b=>b.onclick=()=>{C.simpan({mm:Number(b.dataset.cetakMm)});ul()});
  document.querySelectorAll("[data-cetak-cara]").forEach(b=>b.onclick=()=>{C.simpan({cara:b.dataset.cetakCara});ul()});
  const o=$("cetak-otomatis");if(o)o.onchange=()=>C.simpan({otomatis:o.checked});
  const lp2=$("layar-pelanggan");if(lp2)lp2.onchange=()=>{KasirLayar.simpan({pelanggan:lp2.checked});ul()};
  const ld=$("layar-dapur");if(ld)ld.onchange=()=>{KasirLayar.simpan({dapur:ld.checked});render.dapur=0;ul()};
  const rk=$("struk-ringkas");if(rk)rk.onchange=()=>C.simpan({ringkas:rk.checked});
  document.querySelectorAll("[data-struk-bagian]").forEach(x=>x.onchange=()=>C.simpan({sembunyi:[...document.querySelectorAll("[data-struk-bagian]")].filter(y=>!y.checked).map(y=>y.dataset.strukBagian)}));
  const kk=$("struk-kaki");if(kk)kk.onchange=()=>C.simpan({kaki:kk.value.trim()});
  document.querySelectorAll("[data-label-cara]").forEach(b=>b.onclick=()=>{C.simpan({label:b.dataset.labelCara});ul()});
  const ls=$("label-sambung");if(ls)ls.onclick=async()=>{ls.disabled=true;try{toast("Tersambung: "+await KasirPrinter2.sambung(),"ok")}catch(e){toast(errMsg(e),"galat")}ul()};
  const lc=$("label-contoh");if(lc)lc.onclick=()=>cetakLabel({no:"CONTOH",at:new Date().toISOString(),nama:"Rina",antre:7,
    baris:[{qty:1,item:"Teh Tarik Tjap Dua Koi",variant:"SIZE L (Less sugar)",price:22000}],total:22000});
  const cq=$("cetak-qris");if(cq)cq.onclick=async()=>{const c=C.setelan(); // QRIS toko dicetak untuk ditempel di meja (gambar menu/qris.png)
    try{const cara=await BoothCetak.cetakUlang(new URL("../menu/qris.png",location.href).href,"receipt",{struk_mm:c.mm,salinan:1,bt:c.cara==="bt"});
      if(cara==="unduh")toast("Gambar QRIS disimpan; cetak lewat app printer.","ok")}catch(e){if(!e||e.name!=="NotFoundError")toast("QRIS belum tercetak: "+errMsg(e),"galat")}};
  const lp=document.querySelector(".cetak-lipat:not(.nl)");if(lp)lp.ontoggle=()=>{N.printer=lp.open};
  const sb=$("cetak-sambung");if(sb)sb.onclick=async()=>{sb.disabled=true;
    try{toast("Tersambung: "+await C.sambung(),"ok")}catch(e){toast(errMsg(e),"galat")}ul()};
  const ct=$("cetak-contoh");if(ct)ct.onclick=async()=>{const r=await C.cetak({no:"CONTOH",at:new Date().toISOString(),kasir:S.me&&S.me.name||"",
    baris:[{qty:1,item:"Teh Tarik Tjap Dua Koi",variant:"Reguler",price:18000}],total:18000,metode:"Tunai",uang:20000,kembali:2000});
    if(!r.ok)toast(r.pesan,"galat")}}
function vNota(){
  if(N.sel){const d=N.sel.tipe==="server"?vDetailServer():vDetailAntre();if(d)return d;N.sel=null}
  return `${vCariLama()}<section class="card"><div class="head"><h2>Nota shift ini</h2><button type="button" class="btn sm ghost" id="muat-nota"${N.memuat?" disabled":""}>Muat ulang</button></div><p class="small muted bantu">Ketuk nota untuk lihat isinya, tampilkan QR lagi, atau ajukan batal.</p>
  ${N.galat?`<p class="err small" role="alert">${esc(N.galat)}</p>`:""}${vBaris()}</section>
  <details class="card cetak-lipat"${N.printer?" open":""}><summary>Printer nota · ${esc(ringkasCetak())}</summary>${vAturCetak()}</details>${vKunci()}${vLatihan()}`}
// Mode latihan takaran: tebak dulu, lalu ketuk untuk melihat gram yang benar (hanya bila katalog membawa resep).
function vLatihan(){const daftar=KasirKode.daftarLatihan(cat().items,SK.recipes);
  if(!daftar.length)return "";
  return `<details class="card latihan-lipat"><summary>Latihan takaran (${daftar.length} ukuran)</summary><p class="small muted">Sebutkan takarannya dulu, lalu ketuk menu untuk mencocokkan.</p>
  ${daftar.map(x=>`<details class="latihan"><summary>${esc(x.nama)}</summary><p class="takaran-isi">${esc(x.teks)}</p></details>`).join("")}</details>`}
const uangNota=n=>((S.batal||{}).daftar||[]).find(x=>x.nota_id===n.id);
function vDetailServer(){const n=cariNotaServer(N.sel.id);if(!n)return "";
  const lines=(n.lines||[]).map(l=>`<div class="rg"><span>${esc(l.qty)}× ${esc(l.item)} ${esc(l.variant)}${l.options?" ("+esc(l.options)+")":""}${l.note?" “"+esc(l.note)+"”":""}${l.free?" (gratis)":""}</span><span>${rp(l.price*l.qty)}</span></div>`).join("");
  const status=n.status==="uji"?"UJI (latihan)":n.status==="batal"?"Batal":n.has_void_request?"Menunggu persetujuan":"Lunas";
  return `<section class="card"><div class="head"><h2>Nota ${esc(n.no)}</h2><button type="button" class="btn sm ghost" id="balik-nota">← Daftar</button></div>
  <p class="small muted">${n===N.lama?new Date(n.client_at).toLocaleDateString("id-ID",{day:"numeric",month:"short",timeZone:"Asia/Makassar"})+", ":""}${esc(waktuHP(n.client_at))} · ${esc(n.method)}${n.kasir?` · ${esc(n.kasir)}`:""}${n.offline?" · dibuat offline":""}</p>
  ${lines}<div class="total"><span>Total</span><b>${rp(n.total)}</b></div>
  <p>Status: <b id="status-nota">${esc(status)}</b></p>
  ${n.status!=="batal"?`<div class="aksi">${tombolCetak("Cetak ulang")}</div>`:uangNota(n)?`<div class="aksi"><button type="button" class="btn ghost" data-uk-cetak="${esc(uangNota(n).id)}">Cetak nota pembatalan</button></div>`:""}
  ${n.photo_path?(N.foto&&N.foto.id===n.id?(N.foto.url?`<img class="foto-nota" src="${esc(N.foto.url)}" alt="Foto bukti nota">`:`<p class="small muted">Foto tidak bisa dimuat.</p>`):`<p class="small muted">Memuat foto...</p>`):""}
  ${n===N.lama?`<p class="small muted">Nota lama hanya bisa dilihat dan dicetak ulang. Ada yang salah? Hubungi pemilik.</p>`:n.status==="lunas"&&!n.has_void_request?(N.batal?vBatal():`<button type="button" class="btn ghost" id="ajukan">Ajukan batal</button>`):""}</section>`}
const siapBatal=()=>alasanBatal().length>=5&&(!batalAktif()||N.batal.dibuat!=null);
function vBatal(){const b=N.batal,ok=siapBatal(),baru=batalAktif();
  return `<div class="batal"><h3>Apa yang salah dari kita?</h3><p class="small muted">Pembeli berubah pikiran sesudah bayar: tidak bisa batal.</p><div class="ubin ubin-pilih" role="group" aria-label="Alasan batal">${ALASAN.map(([a,g])=>`<button type="button" data-alasan="${esc(a)}" aria-pressed="${b.alasan===a}">${gbBatal(g)}<b>${esc(a)}</b></button>`).join("")}</div>
  ${b.alasan==="Lainnya"?`<label for="alasan-teks">Tulis alasan (minimal 5 huruf)<textarea id="alasan-teks" rows="3" maxlength="300">${esc(b.teks)}</textarea></label>`:""}
  ${baru?`<h3>Minumannya sudah dibuat?</h3><div class="ubin ubin-pilih" role="group" aria-label="Minumannya sudah dibuat?">${[["1","Sudah dibuat","sudah"],["0","Belum dibuat","belum"]].map(([k,t,g])=>`<button type="button" data-dibuat="${k}" aria-pressed="${b.dibuat===(k==="1")}">${gbBatal(g)}<b>${t}</b></button>`).join("")}</div>`:""}
  <p class="err" id="pesan" role="alert">${esc(b.pesan)}</p>
  <button type="button" class="btn lunas" id="kirim-batal"${ok&&!b.sibuk?"":" disabled"}>Kirim pengajuan</button>
  <button type="button" class="btn ghost" id="batal-x">Tidak jadi</button></div>`}
const alasanBatal=()=>{const b=N.batal;return !b||!b.alasan?"":b.alasan==="Lainnya"?b.teks.trim():b.alasan};
// Nota menunggu: kirim sekarang tanpa menunggu 30 detik. Hanya tampil bila HP merasa online.
const tombolKirim=()=>daring()?`<button type="button" class="btn sm ghost" id="kirim-antre">Kirim sekarang</button>`:"";
function bindKirim(){const b=$("kirim-antre");if(!b)return;b.onclick=async()=>{const n=nPending(),dulu=S.antre.filter(it=>it.error).length;b.disabled=true;b.setAttribute("aria-busy","true");
  await kirimAntrean();const sisa=nPending(),tolak=S.antre.filter(it=>it.error).length>dulu;
  toast(!sisa&&!tolak?`${n} nota terkirim.`:sisa?"Belum terkirim. Sinyal masih lemah, nota tetap aman di HP.":"Ada nota yang ditolak server. Buka tab Nota.",!sisa&&!tolak?"ok":"info");
  if(N.sel&&N.sel.tipe==="antre"&&!S.antre.some(x=>x.id===N.sel.id)){N.sel=null;muatNota()}render()}}
function vDetailAntre(){const it=S.antre.find(x=>x.id===N.sel.id);if(!it)return "";const p=it.payload||{};
  const lines=barisAntre(it).map(l=>`<div class="rg"><span>${esc(l.qty)}× ${esc(l.item)} ${esc(l.variant)}</span><span>${rp(l.price*l.qty)}</span></div>`).join("");
  const lap=sudahLapor(it.id),yakin=N.hapusTap===it.id;
  return `<section class="card"><div class="head"><h2>Nota di HP</h2><button type="button" class="btn sm ghost" id="balik-nota">← Daftar</button></div>
  <p class="small muted">${esc(waktuHP(p.client_at))} · ${esc(namaMetode(p.method_id))}</p>${lines}
  <div class="total"><span>Total</span><b>${rp(p.total)}</b></div>
  ${KasirCetak.dariArsip(it.id)?`<div class="aksi">${tombolCetak("Cetak ulang")}</div>`:""}
  ${it.error?`${kabar("nota","Ditolak server: "+it.error,"Laporkan ke pemilik dulu, jangan diinput ulang, supaya tidak tercatat dobel.","",true)}
    ${linkLaporWa("x")?`<a class="btn" id="lapor" data-lapor="${esc(it.id)}" target="_blank" rel="noopener" href="${esc(linkLaporWa(teksLaporAntre(it)))}">Laporkan ke pemilik</a>`:`<p class="small muted">Nomor pemilik belum diatur. Hubungi pemilik langsung.</p>`}
    <button type="button" class="btn ${yakin?"":"ghost"}" id="hapus-hp"${lap?"":" disabled"}>${yakin?"Yakin? Ketuk lagi untuk menghapus":"Hapus dari HP"}</button>
    ${lap||!linkLaporWa("x")?"":`<p class="small muted">Laporkan ke pemilik dulu, baru nota ini bisa dihapus dari HP.</p>`}`
   :kabar("lampion","Belum terkirim.","Nota aman di HP ini dan terkirim sendiri saat ada internet.",tombolKirim())}</section>`}
async function muatFoto(n){if(N.fotoMuat===n.id)return;N.fotoMuat=n.id;let url=null;
  try{const r=await S.sb.storage.from("bukti").createSignedUrl(n.photo_path,300);if(!r.error&&r.data)url=r.data.signedUrl}catch(e){}
  if(N.sel&&N.sel.id===n.id){N.foto={id:n.id,url};if(S.tab==="nota")render()}}
function bindNota(){
  const nl=$("nl-form");if(nl){nl.parentElement.ontoggle=()=>{N.buka=nl.parentElement.open};$("nl-no").oninput=e=>{N.no=e.target.value};$("nl-hari-nota").onchange=e=>{N.hari=e.target.value};nl.onsubmit=e=>{e.preventDefault();cariLama()}}
  bindKirim();const mn=$("muat-nota");if(mn)mn.onclick=()=>muatNota();
  document.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>ketukBaris("server",b.dataset.n));
  document.querySelectorAll("[data-q]").forEach(b=>b.onclick=()=>ketukBaris("antre",b.dataset.q));
  const bk=$("balik-nota");if(bk)bk.onclick=()=>{N.sel=null;N.batal=null;N.hapusTap=null;render()};
  if(N.sel)bindCetak(()=>dataUlang(N.sel));else{bindAturCetak();bindKunci()}
  if(N.sel&&N.sel.tipe==="server"){const n=cariNotaServer(N.sel.id);if(n&&n.photo_path)muatFoto(n)}
  const aj=$("ajukan");if(aj)aj.onclick=()=>{N.batal={alasan:"",teks:"",pesan:"",sibuk:false};render()};
  document.querySelectorAll("[data-alasan]").forEach(b=>b.onclick=()=>{N.batal.alasan=b.dataset.alasan;N.batal.pesan="";render()});
  const at=$("alasan-teks");if(at)at.oninput=()=>{N.batal.teks=at.value;$("kirim-batal").disabled=!siapBatal()};
  document.querySelectorAll("[data-dibuat]").forEach(b=>b.onclick=()=>{N.batal.dibuat=b.dataset.dibuat==="1";render()});
  const bx=$("batal-x");if(bx)bx.onclick=()=>{N.batal=null;render()};
  const kb=$("kirim-batal");if(kb)kb.onclick=async()=>{if(N.batal.sibuk||!siapBatal())return;N.batal.sibuk=true;kb.disabled=true;
    try{const p={p_nota:N.sel.id,p_reason:alasanBatal()};
      if(batalAktif())await rpc("pos_batal_ajukan",{...p,p_dibuat:N.batal.dibuat});else await rpc("pos_void_request",p);
      N.batal=null;toast(`Pengajuan batal terkirim. ${batalAktif()?"Uangnya dikembalikan sesudah disetujui.":"Tunggu keputusan pemilik."}`,"ok");
      N.server=await rpc("pos_my_notas")}
    catch(e){if(N.batal){N.batal.pesan=errMsg(e);N.batal.sibuk=false}}
    render()};
  const hp=$("hapus-hp");if(hp)hp.onclick=async()=>{const id=N.sel.id;if(!sudahLapor(id))return;
    if(N.hapusTap!==id){N.hapusTap=id;render();return}
    try{await Antrean.hapus(id)}catch(e){toast(errMsg(e),"galat");return}
    N.sel=null;N.hapusTap=null;await segarBilah();render()}}

/* ---------- Booth: cek bukti bayar QRIS iPadBooth (dulu halaman /booth/kasir/) ---------- */
// RPC booth_qris_list, booth_qris_decide (tolak) & booth_qris_terima (booth/setup.sql). Server memeriksa peran staf dan menolak
// Terima tiket berproduk (x.nota: QRIS iPad / member beli produk) = foto layar uang masuk oleh kasir (bucket nota "bukti",
// <uid>/<nota>.jpg) + nota LUNAS QRIS lewat pos_checkout, jadi masuk laporan harian. Tiket lama tanpa produk: terima biasa.
// bukti milik sendiri / QRIS iPad yang dibuat akun yang sama. Foto bukti: bucket privat booth-bukti, dibuka lewat
// signed URL 15 menit (https://<project>.supabase.co/storage/..., sudah diizinkan img-src CSP).
// Dicek tiap 15 detik selama aplikasi terbuka dan terlihat (badge di tombol Booth). Bukti baru berbunyi sekali per id.
const BT0=()=>({data:null,galat:"",jalan:false,mati:false,tolak:null,alasan:"",pesan:"",url:{},sibuk:false,nota:{}});
let BT=BT0();
const btDilihat=new Set(bacaJson("kasir.booth.dilihat")||[]);
const btTunggu=()=>(BT.data||[]).filter(x=>x.status==="menunggu");
const waktuTgl=iso=>{const d=new Date(iso);if(!iso||isNaN(d))return "";
  return new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false}).format(d)};
// Tab Booth: selalu untuk pemilik; untuk kasir bila ada item booth di menu atau fungsi bukti QRIS ada (sesi ini).
// Bendera lama "kasir.booth.ada" (bisa tersimpan false selamanya) dibuang.
try{localStorage.removeItem("kasir.booth.ada")}catch(e){}
let btAda=true;
const itemBooth=i=>/^booth$/i.test(String(i&&i.category||"").trim());
const menuBooth=()=>{const c=S.catalog;return c&&Array.isArray(c.items)?c.items.filter(itemBooth):[]};
const tabBooth=()=>adaPemilik()||btAda||menuBooth().length>0||S.tab==="booth";
async function fotoBooth(){for(const x of btTunggu()){const u=BT.url[x.proof_path];if(!x.proof_path||(u&&u.exp>Date.now()))continue;
  try{const r=await S.sb.storage.from("booth-bukti").createSignedUrl(x.proof_path,900);
    BT.url[x.proof_path]=r.error||!r.data?{u:null,exp:Date.now()+60000}:{u:r.data.signedUrl,exp:Date.now()+600000}}catch(e){}}}
async function muatBooth(){if(!S.user||!S.me||S.screen!=="jual"||!daring()||BT.jalan||BT.mati)return;BT.jalan=true;
  try{const d=await batasWaktu(rpc("booth_qris_list"),15000);BT.data=Array.isArray(d)?d:[];BT.galat="";btAda=true;
    const baru=btTunggu().filter(x=>!btDilihat.has(x.id));
    if(baru.length){for(const x of baru)btDilihat.add(x.id);tulisJson("kasir.booth.dilihat",[...btDilihat].slice(-300));
      const isi=baru.map(x=>rp(x.amount)+(x.ipad?" (iPad "+x.code+")":"")).join(", ");
      beriTahu("Bukti bayar booth masuk",isi,baru.length);if(S.tab!=="booth")toast("Bukti bayar booth masuk: "+isi,"info")}
    await fotoBooth()}
  catch(e){const m=(e&&e.message)||"";
    // Database tanpa fungsi booth (SQL iPadBooth belum dijalankan): berhenti mengecek sampai aplikasi dibuka lagi.
    if(/Could not find the function|function [^ ]*booth_qris_list[^ ]* does not exist/i.test(m)){BT.mati=true;btAda=false}
    BT.galat=/Khusus staf/.test(m)?"Belum ada izin masuk. Tunggu disetujui pemilik.":BT.mati?"Fitur Booth belum aktif di database. Minta pemilik menjalankan SQL iPadBooth.":errMsg(e)}
  finally{BT.jalan=false}
  // Di layar Booth: render ulang hanya bila isi/foto berubah (gambar tidak berkedip tiap 15 detik).
  const sidik=JSON.stringify([BT.data,BT.galat,Object.values(BT.url).map(u=>u.u)]);
  if(S.screen==="jual"&&S.tab==="booth"){if(!BT.tolak&&!BT.sibuk&&sidik!==BT.sidik)gambarLatar(()=>S.screen==="jual"&&S.tab==="booth"&&!BT.tolak&&!BT.sibuk&&(BT.sidik=sidik,true))}else BT.sidik="";renderTab()}
setInterval(()=>{if(!document.hidden)muatBooth()},15000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)muatBooth()});
function vBukti(x){const u=BT.url[x.proof_path],tolak=BT.tolak===x.id;
  const foto=x.ipad?`<div class="bukti-foto bukti-ipad"><span class="small">Kode di iPad</span><b class="kode-ipad">${esc(x.code||"")}</b></div>`
    :u&&u.u?`<a href="${esc(u.u)}" target="_blank" rel="noopener" class="bukti-foto"><img src="${esc(u.u)}" alt="Bukti bayar ${esc(x.nickname||"member")}"></a>`
    :`<div class="bukti-foto">${u?`<span class="small muted">Foto tidak bisa dimuat.</span>`:`<span class="tulang foto"></span>`}</div>`;
  return `<li class="bukti" data-bukti="${esc(x.id)}">${foto}<div class="bukti-isi"><b class="nominal">${rp(x.amount)}</b>
    ${x.produk?`<span class="small">${esc(x.produk)}</span>`:""}
    <span>${x.ipad?"Bayar QRIS di iPad booth · cocokkan kode dengan pelanggan":`${esc(x.nickname||"Member")} · HP …${esc(x.phone4||"")}`}</span>
    <span class="small muted">${x.ipad?"Dibuat":"Dikirim"} ${esc(waktuTgl(x.created_at))}</span>
    ${tolak?`<form class="tolak-booth" data-tolak="${esc(x.id)}" novalidate><label for="bt-alasan">Alasan tolak (wajib)<input id="bt-alasan" maxlength="200" autocomplete="off" value="${esc(BT.alasan)}" placeholder="mis. nominal kurang / uang belum masuk"></label>
      <p class="err" role="alert">${esc(BT.pesan)}</p>
      <div class="bukti-aksi"><button type="button" class="btn sm ghost" id="bt-batal">Batal</button><button type="submit" class="btn sm merah">Tolak bukti</button></div></form>`
    :`<div class="bukti-aksi"><button type="button" class="btn sm ghost" data-bt-tolak="${esc(x.id)}">Tolak</button><button type="button" class="btn sm" data-bt-ok="${esc(x.id)}"${BT.sibuk?" disabled":""}>${x.nota?"Uang masuk, foto bukti":"Uang masuk, terima"}</button></div>`}</div></li>`}
// Cetak ulang foto booth 24 jam terakhir (booth_print_list + foto lewat URL bertanda tangan, booth/cetak.js).
const BF={data:null,galat:"",sibuk:null};
async function muatFotoBooth(){if(!daring())return;try{BF.data=await batasWaktu(rpc("booth_print_list"),15000);BF.galat=""}
  catch(e){BF.galat=/booth_print_list|Could not find/i.test(errMsg(e))?"Cetak ulang foto belum aktif di database (SQL booth/cetak-foto.sql).":errMsg(e)}
  gambarLatar(()=>S.screen==="jual"&&S.tab==="booth"&&!BT.tolak)}
// Foto booth untuk dicetak: berkas lama di Supabase Storage, berkas baru di Cloudflare R2 (../booth/r2.js).
async function urlFotoBooth(p){
  const {data,error}=await S.sb.storage.from("booth").createSignedUrl(p,300);if(!error&&data)return data.signedUrl;
  if(!window.BoothR2)throw error;const {data:ss}=await S.sb.auth.getSession();return BoothR2.lihat(CFG,ss.session.access_token,p);
}
function vFotoBooth(){const d=BF.data;
  return `<section class="card" id="foto-booth"><div class="head"><h2>Cetak ulang foto booth</h2>${d&&d.some(x=>"ulang" in x)?`<button type="button" class="btn sm ghost" id="kartu-pakai">Pakai kartu</button>`:""}</div>${tanya(``,`Foto sejak kemarin di jam yang sama. Cetak ulang gratis satu kali per foto. Printer mati? Buatkan kartu, tamu mencetaknya di lain hari.`)}
  ${BF.galat?`<p class="small muted">${esc(BF.galat)}</p>`:!d?kerangka(0,"Membuka bukti booth…"):!d.length?`<p class="small muted">Belum ada foto hari ini.</p>`
   :d.map(x=>`<div class="baris"><div>${esc(waktuTgl(x.created_at))}<div class="small muted">${esc(x.theme_name||"")} · ${x.layout==="receipt"?"Struk":"Foto 4R ("+esc(x.layout)+")"}</div></div>
     <span class="aksi-foto">${x.ulang?`<span class="small muted">Sudah dicetak ulang</span>`:x.kartu?"":`<button type="button" class="btn sm ghost" data-cetak-foto="${esc(x.id)}"${BF.sibuk===x.id?" disabled":""}>${BF.sibuk===x.id?"Mencetak...":"Cetak ulang"}</button>`}${"ulang" in x?x.kartu_dipakai?`<span class="small muted">Kartu terpakai</span>`:x.ulang&&!x.kartu?"":`<button type="button" class="btn sm ghost" data-kartu="${esc(x.id)}">${x.kartu?"Lihat kartu":"Buat kartu"}</button>`:""}</span></div>`).join("")}</section>`}
async function cetakFotoBooth(x){const fotoUrl=await urlFotoBooth(x.photo_path),c=KasirCetak.setelan(),cara=await BoothCetak.cetakUlang(fotoUrl,x.layout,{struk_mm:c.mm,salinan:1,bt:c.cara==="bt"});
  if(cara==="unduh")toast("Gambar disimpan; cetak lewat app printer.")}
const izinPrinter=x=>{if(x.layout==="receipt"&&KasirCetak.setelan().cara==="bt"&&BoothCetak.didukung())BoothCetak.mulai()}; // sebelum await: izin ketukan
// Kartu cetak (booth/kartu-cetak.sql): kode sekali pakai saat printer mati. Kodenya dipotret tamu, lalu diketik kru di lain hari.
function dialogKartu(isi){const d=document.createElement("dialog");d.className="ultah-dialog";d.setAttribute("aria-labelledby","kc-judul");d.innerHTML=isi;document.body.appendChild(d);d.onclose=()=>d.remove();d.querySelector("[data-tutup]").onclick=()=>d.close();d.showModal();return d}
async function buatKartu(x){try{const r=await rpc("booth_kartu_buat",{p_id:x.id});x.kartu=r.code;render();
    dialogKartu(`<div class="ul-jadi"><div class="kartu-cetak"><img src="../assets/adegan/karavan.svg" alt="" width="240" height="150"><h2 id="kc-judul">Kartu cetak foto</h2><p class="kode-ul">${esc(r.code)}</p><p>Toko Teh Tjap Dua Koi, berlaku sampai <b>${esc(new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"long"}).format(new Date(r.expires_at)))}</b></p></div><p>Minta tamu memotret kartu ini. Satu kartu untuk satu kali cetak. Fotonya ikut disimpan sampai tanggal itu.</p><button type="button" class="btn" data-tutup>Selesai</button></div>`)}
  catch(e){toast(errMsg(e),"galat")}}
function pakaiKartu(){const d=dialogKartu(`<form novalidate><h2 id="kc-judul">Pakai kartu cetak</h2><label>Kode di kartu tamu<input id="kc-kode" class="kode-ul" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false"></label><p class="err" role="alert"></p><button class="btn">Cetak fotonya</button><button type="button" class="btn ghost" data-tutup>Tutup</button></form>`),
    i=d.querySelector("#kc-kode"),b=d.querySelector("button.btn"),pesan=t=>{d.querySelector(".err").textContent=t};i.focus();i.oninput=()=>{i.value=i.value.toUpperCase().replace(/[^A-Z0-9]/g,"")};
  d.querySelector("form").onsubmit=async e=>{e.preventDefault();if(b.disabled)return;const p_code=i.value;if(p_code.length!==6)return pesan("Kodenya 6 huruf atau angka.");
    izinPrinter({layout:"receipt"});b.disabled=true;pesan("");let r=null;
    try{r=await rpc("booth_kartu_pakai",{p_code});await cetakFotoBooth(r);toast("Foto dari kartu sudah dicetak.");return d.close()}
    catch(x){if(r){await rpc("booth_kartu_batal",{p_code}).catch(()=>{});pesan("Belum tercetak: "+errMsg(x)+". Kartunya belum terpakai, coba lagi.")}else pesan(errMsg(x))}
    b.disabled=false}}
const vUltahBooth=()=>window.KasirUltah&&daring()?`<section class="card" id="ultah-booth"><div class="head"><div><h2>Voucher ulang tahun</h2></div><button type="button" class="btn sm" id="ul-buka">Cek kode</button></div></section>`:"";
function vBooth(){const d=BT.data,tunggu=btTunggu(),sudah=(d||[]).filter(x=>x.status!=="menunggu");
  const kepala=vUltahBooth()+`<section class="card" id="booth"><div class="head"><h2>Booth · menunggu (${d?tunggu.length:"…"})</h2><span><button type="button" class="btn sm ghost" id="bt-segar">Muat ulang</button> <button type="button" class="btn sm ghost" id="bt-kembali">← Kembali</button></span></div>
    ${tunggu.length?tanya(`<img src="../assets/adegan/bukti-kecil.svg?v=1" width="96" height="80" alt="">Cek uangnya sudah masuk dulu, jangan percaya foto.`,`<img class="adegan" src="../assets/adegan/bukti.svg?v=1" width="780" height="400" alt=""><ol class="langkah"><li>Foto bisa diedit</li><li>Cek uang masuk</li><li>Sama? Terima</li></ol><p>Cocokkan nominal dan jam di aplikasi bank atau QRIS toko.</p>`):""}
    ${BT.galat?`<p class="err" role="alert">${esc(BT.galat)}</p>`:""}`;
  if(!d)return kepala+(BT.galat?"":daring()?kerangka(2):kabar("lampion","Cek bukti booth butuh internet.","Coba lagi saat sinyal kembali."))+`</section>`+vFotoBooth();
  return kepala+(tunggu.length?`<ul class="bukti-list">${tunggu.map(vBukti).join("")}</ul>`:`<div class="kosong-gambar"><img src="../assets/adegan/bukti-kosong.svg?v=1" width="252" height="150" alt=""><p class="kabar-judul">Tidak ada bukti yang menunggu.</p></div>`)+`</section>
    ${sudah.length?`<section class="card"><h2>24 jam terakhir</h2>${sudah.map(x=>`<div class="baris"><div>${rp(x.amount)} · ${x.ipad?"iPad "+esc(x.code||""):esc(x.nickname||"Member")}
      <div class="small muted">${esc(waktuTgl(x.decided_at))} oleh ${esc(x.by_name||"-")}${x.note?` · ${esc(x.note)}`:""}</div></div>
      <span class="lencana ${x.status==="ditolak"?"merah":"hijau"}">${x.status==="ditolak"?"ditolak":"diterima"}</span></div>`).join("")}</section>`:""}`+vFotoBooth()}
function bindBooth(){
  $("bt-kembali").onclick=()=>pindahTab("jual");const ul=$("ul-buka");if(ul)ul.onclick=()=>KasirUltah.buka();
  document.querySelectorAll("[data-cetak-foto]").forEach(b=>b.onclick=async()=>{const x=(BF.data||[]).find(y=>y.id===b.dataset.cetakFoto);
    if(!x||BF.sibuk||!window.BoothCetak)return;
    izinPrinter(x);const jatah="ulang" in x;let mulai=false;
    BF.sibuk=x.id;render();
    try{if(jatah){await rpc("booth_cetak_ulang_mulai",{p_id:x.id});mulai=true}await cetakFotoBooth(x);if(jatah)x.ulang=true}
    catch(e){if(mulai)await rpc("booth_cetak_ulang_batal",{p_id:x.id}).catch(()=>{});if(!e||e.name!=="NotFoundError")toast("Foto belum tercetak: "+errMsg(e)+". Foto tetap tersimpan.","galat")}
    BF.sibuk=null;render()});
  document.querySelectorAll("[data-kartu]").forEach(b=>b.onclick=()=>{const x=(BF.data||[]).find(y=>y.id===b.dataset.kartu);if(x)buatKartu(x)});if($("kartu-pakai"))$("kartu-pakai").onclick=pakaiKartu;
  $("bt-segar").onclick=()=>{BT.mati=false;muatBooth()};
  document.querySelectorAll("[data-bt-ok]").forEach(b=>b.onclick=()=>{const x=(BT.data||[]).find(y=>y.id===b.dataset.btOk);
    if(x&&x.nota){terimaBooth(x);return}
    if(!confirm("Uang sudah masuk di aplikasi bank dengan nominal yang sama?"))return;putuskanBooth(b.dataset.btOk,true,"")});
  document.querySelectorAll("[data-bt-tolak]").forEach(b=>b.onclick=()=>{BT.tolak=b.dataset.btTolak;BT.alasan="";BT.pesan="";render();const i=$("bt-alasan");if(i)i.focus()});
  const bt=$("bt-batal");if(bt)bt.onclick=()=>{BT.tolak=null;BT.pesan="";render()};
  const i=$("bt-alasan");if(i)i.oninput=()=>{BT.alasan=i.value};
  const f=document.querySelector("[data-tolak]");if(f)f.onsubmit=e=>{e.preventDefault();const a=BT.alasan.trim();
    if(a.length<3){BT.pesan="Tulis alasan penolakan (minimal 3 huruf).";render();const j=$("bt-alasan");if(j)j.focus();return}
    putuskanBooth(f.dataset.tolak,false,a)}}
async function putuskanBooth(id,ok,alasan){if(BT.sibuk)return;BT.sibuk=true;
  try{await rpc("booth_qris_decide",{p_id:id,p_ok:ok,p_note:alasan});
    const x=(BT.data||[]).find(y=>y.id===id);if(x)Object.assign(x,{status:ok?"siap":"ditolak",note:alasan,decided_at:new Date().toISOString(),by_name:S.me.name||""});
    BT.tolak=null;BT.alasan="";BT.pesan="";if(ok)getar(15);
    toast(ok?"Diterima: tiket aktif (iPad lanjut sendiri / kode muncul di HP member).":"Bukti ditolak. Member melihat alasannya.",ok?"ok":"info")}
  catch(e){const m=errMsg(e);if(BT.tolak)BT.pesan=m;toast(m,"galat")}
  BT.sibuk=false;render();muatBooth()}
// Terima dengan bukti: foto layar uang masuk (Shopee Partner / aplikasi bank) -> unggah -> nota LUNAS QRIS + tiket aktif.
// id nota & kode klaim disimpan per tiket: kirim ulang setelah sinyal putus memakai nota yang sama (server idempoten).
async function terimaBooth(x){if(BT.sibuk)return;
  if(!confirm(`Uang ${rp(x.amount)} sudah masuk di Shopee Partner / aplikasi bank? Berikutnya foto layar uang masuk itu sebagai bukti nota.`))return;
  let foto;try{foto=await KasirFoto.kecilkan(await KasirFoto.ambil())}catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))toast(errMsg(e),"galat");return}
  BT.sibuk=true;render();
  const n=BT.nota[x.id]||(BT.nota[x.id]={id:crypto.randomUUID(),kode:KasirKode.buat()}),path=`${S.user.id}/${n.id}.jpg`;
  const kirim=()=>rpc("booth_qris_terima",{p_id:x.id,p:{id:n.id,device:S.device,photo_path:path,code:n.kode,test:ujiAktif()}});
  try{const up=await S.sb.storage.from("bukti").upload(path,foto,{contentType:"image/jpeg",upsert:false});
    if(up.error&&!/exists|Duplicate/i.test(up.error.message||""))throw up.error; // kiriman ulang: foto sudah terunggah
    let r;try{r=await kirim()}catch(e){if(!/Kode bentrok/i.test(errMsg(e)))throw e;n.kode=KasirKode.buat();r=await kirim()}
    delete BT.nota[x.id];
    Object.assign(x,{status:"siap",note:"",decided_at:new Date().toISOString(),by_name:S.me.name||""});getar(15);
    toast(`Diterima · nota ${r.no||""} lunas QRIS. ${x.ipad?"iPad lanjut sendiri.":"Kode muncul di HP member."} Kode klaim Kolam: ${KasirKode.tampil(n.kode)}`,"ok")}
  catch(e){toast(errMsg(e),"galat")}
  BT.sibuk=false;render();muatBooth()}
// Tautan lama /booth/kasir/ mengalihkan ke /kasir/#booth: buka bagian Booth setelah masuk.
function bacaHash(){if(location.hash!=="#booth")return;try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}
  if(S.screen==="jual"&&S.me)pindahTab("booth");else S.tab="booth"}
addEventListener("hashchange",bacaHash);
bacaHash();

/* ---------- Tab bawah (daftar bisa ditambah, mis. tab pemilik) ---------- */
// Entri: [id, label, badge?, [tab lain yang ikut menyalakan tab ini]?]. Pemilik memakai daftar dari pemilik.js.
const TAB=[["jual","Jual"],["antrean","Antrean"],["nota","Nota"],["kas","Kas"]];
// Kasir dibuka dari Admin Kolam Koi (?dari=admin, diingat selama tab browser ini terbuka).
const DARI_ADMIN=(()=>{try{if(new URLSearchParams(location.search).get("dari")==="admin")sessionStorage.setItem("koi.dariAdmin","1");
  return sessionStorage.getItem("koi.dariAdmin")==="1"}catch(e){return false}})();
// Layar pemilik Kasir: hanya pemilik (admin tidak pernah; kolam/hub-admin.sql menolak semua pos_* untuk admin).
const adaPemilik=()=>!!(window.KasirPemilik&&S.me&&S.me.role==="pemilik");
const daftarTab=()=>{let t=adaPemilik()?window.KasirPemilik.tabs():adaManajer()?[...TAB,window.KasirPemilik.tabManajer()]:TAB,n=btTunggu().length;
  if(S.me&&S.me.shift&&perluBuka())t=[["bahan","Laporan bahan"],...t];
  return tabBooth()?[...t,["booth","Booth",n?String(n):""]]:t};
function renderTab(){let n=$("tab");
  if(!n){n=document.createElement("nav");n.id="tab";n.className="tab";n.setAttribute("aria-label","Menu kasir");document.body.appendChild(n)}
  const tampil=S.screen==="jual"&&!!S.me&&(!!S.me.shift||adaPemilik()||adaManajer()||S.tab==="antrean");n.hidden=!tampil;document.body.classList.toggle("ada-tab",tampil);
  if(!tampil){n.innerHTML="";return}
  // badge Jual = jumlah pesanan online yang sudah ditandai bayar
  const d=daftarTab();n.classList.toggle("enam",d.length>5);
  // Tombol yang ada diperbarui di tempat, tidak diganti: tombol yang diganti saat sedang ditekan membuat ketukannya hilang.
  let tb=[...n.children];
  if(tb.map(b=>b.dataset.tab).join()!==d.map(t=>t[0]).join()){n.innerHTML=d.map(t=>`<button type="button" data-tab="${t[0]}"></button>`).join("");tb=[...n.children];tb.forEach(b=>b.onclick=()=>pindahTab(b.dataset.tab))}
  const pasang=(b,k,v)=>{if(v===null)b.removeAttribute(k);else if(b.getAttribute(k)!==v)b.setAttribute(k,v)};
  d.forEach((t,i)=>{const b=tb[i],bd=t[0]==="jual"&&poBayar().length?String(poBayar().length):t[2],kunci=t[0]==="jual"&&perluBuka();
    const isi=`${t[1]}${bd?`<span class="badge" aria-hidden="true">${esc(bd)}</span>`:""}`;if(b.isi!==isi){b.isi=isi;b.innerHTML=isi}
    pasang(b,"aria-current",S.tab===t[0]||(t[3]||[]).includes(S.tab)?"page":null);
    b.classList.toggle("terkunci",kunci);pasang(b,"aria-disabled",kunci?"true":null);
    pasang(b,"aria-label",kunci?"Jual: terkunci, isi laporan bahan dulu":t[0]==="booth"?"Booth: cek bukti iPadBooth"+(btTunggu().length?`, ${btTunggu().length} menunggu`:""):null)})}
async function pindahTab(t){if(t==="jual"&&S.me&&S.me.shift&&perluBuka()){toast("Isi laporan bahan dulu.","info");t="bahan"}if(S.tab===t){if(t==="atur"&&adaPemilik())window.KasirPemilik.pulang();return}S.tab=t;N.sel=null;N.batal=null;N.hapusTap=null;
  await segarBilah();
  render();if(t==="nota")muatNota();if(t==="jual")muatPesananMeja();if(t==="booth"){muatBooth();muatFotoBooth()}if(adaPemilik()||adaManajer())window.KasirPemilik.masuk(t);
  UK.beres=UK.yakin=null;if(t==="nota"||t==="kas")muatUang();
  // Kas: segarkan tanda "pemilik mencatat ambil/tambah kas" (tanpa jumlah) dari server.
  if(t==="kas"&&daring())muatMe().then(()=>gambarLatar(()=>S.screen==="jual"&&S.tab==="kas"&&!K.mode)).catch(()=>{})}
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("a[data-lapor]");
  if(a){catatLapor(a.dataset.lapor);setTimeout(()=>{if(S.screen==="jual"&&S.tab==="nota")render()},0)}},true);

function vPutus(){return `<div class="head"><h1>Kasir</h1></div><section class="card"><h2>Koneksi internet bermasalah</h2>
  <p class="muted">Belum bisa memeriksa akun dan HP ini. Periksa sinyal, lalu coba lagi.</p><button type="button" class="btn" id="ulang">Coba lagi</button></section>`}
function bindPutus(){$("ulang").onclick=()=>mulai("")}

// Isi layar pelanggan: hanya yang dilihat pembeli (menu, jumlah, harga, total, QRIS, nomor antrean).
function dataLayar(){const sl=J.tahap==="selesai"&&J.selesai,r=sl&&sl.hasil||{};
  return {tahap:J.tahap,baris:sl?[]:barisNota(),total:sl?r.total:hitung().total,qris:!sl&&!J.online&&(metodeAktif()||{}).kind==="qris"&&J.tahap==="bayar",
    antre:sl?KasirKode.antrean(r.no):null}}
function render(latar){const app=$("app");jagaLayar();
  if(latar===true&&jariH){gambarLatar();return} // jari masih menekan: tombolnya jangan diganti dulu
  if(!S.sb){app.innerHTML=`<section class="card"><h2>Belum disambungkan</h2><p class="muted">Isi <code>kasir/config.js</code> dengan Project URL dan kunci publishable Supabase.</p></section>`;return}
  const V={masuk:[vMasuk,bindMasuk],tunggu:[vTunggu,bindTunggu],jual:[vJual,bindJual],putus:[vPutus,bindPutus],izin:[vIzin,bindIzin]}[S.screen];
  const L=window.KasirLayar&&KasirLayar.setelan(); // layar tambahan (bawaan mati): mode dapur membuka Antrean, layar pelanggan ikut keranjang
  if(L&&L.dapur&&S.screen==="jual"&&!render.dapur){render.dapur=1;S.tab="antrean"}
  document.body.classList.toggle("dapur",!!(L&&L.dapur&&S.tab==="antrean"));
  // Render ulang di latar (absen, aturan tutup, stok) saat kasir mengetik: kolom yang sama tetap fokus, ketikan tidak hilang, keyboard HP tidak tertutup.
  const fa=document.activeElement,fid=fa&&fa.id&&app.contains(fa)&&/^(INPUT|TEXTAREA|SELECT)$/.test(fa.tagName)?fa.id:null;
  let fs=null;try{if(fid&&fa.selectionStart!=null)fs=[fa.selectionStart,fa.selectionEnd]}catch(e){}
  const kj=()=>app.querySelector(".pesanan>.card"),kt=kj()?kj().scrollTop:0;
  const ketikan=latar===true&&S.screen==="jual"&&(S.tab==="atur"||S.tab==="stok")?ambilKetikan(app):[];
  app.innerHTML=V[0]();V[1]();pasangKetikan(ketikan);
  ukurPesanan();const kb=kj();if(kb&&kb.scrollHeight>kb.clientHeight){kb.scrollTop=kt;const p=kb.querySelector(".baris.pop"); // baris baru selalu terlihat
    if(p){const a=p.getBoundingClientRect(),z=kb.getBoundingClientRect();if(a.bottom>z.bottom||a.top<z.top)kb.scrollTop+=a.top-z.top-60}}
  if(fid){const e=$(fid);if(e&&e!==document.activeElement&&app.contains(e)){e.focus({preventScroll:true});try{if(fs)e.setSelectionRange(fs[0],fs[1])}catch(x){}}}
  const o=$("out");if(o)o.onclick=()=>keluar(false);
  if(L&&L.pelanggan&&S.screen==="jual")KasirLayar.kirim(dataLayar());
  // Ganti layar/tab: masuk dengan fade+geser singkat (CSS .ganti). Render ulang di layar yang sama tidak beranimasi.
  const kunci=[S.screen,S.tab,S.tab==="jual"?J.tahap:"",N.sel?1:0].join("|");
  if(kunci!==render.kunci){if(render.kunci){app.classList.remove("ganti");void app.offsetWidth;app.classList.add("ganti")}render.kunci=kunci}
  // Pesan galat baru di layar: kartunya goyang ringan + getar pola pendek.
  const g=[...app.querySelectorAll(".err")].filter(e=>e.textContent.trim());const gt=g.map(e=>e.textContent.trim()).join("|");
  if(gt&&gt!==render.galat){goyang(g[0].closest(".card")||g[0]);getar([40,60,40])}render.galat=gt;
  simpanDraf();pulihkanIsian();if(S.screen==="jual")pasangJagaBack();
  const tt=$("tutup-takaran");if(tt)tt.onclick=()=>{J.takaran=null;render()};
  const tm=$("tema");if(tm)tm.onclick=()=>{KasirTampilan.siklusTema();render()};
  const hb=$("huruf");if(hb)hb.onclick=()=>{const on=document.documentElement.classList.toggle("besar");try{localStorage.setItem("kasir.huruf",on?"besar":"")}catch(e){}render()};
  const bb=$("bunyi");if(bb)bb.onclick=()=>{NT.bisu=!NT.bisu;tulisJson("kasir.po.bisu",NT.bisu);if(!NT.bisu)setTimeout(()=>ting(),30);toast(NT.bisu?"Bunyi kasir dimatikan.":"Bunyi kasir dinyalakan.");render()};
  const cb=$("cepat");if(cb)cb.onclick=()=>{const on=document.documentElement.classList.toggle("cepat");try{localStorage.setItem("kasir.cepat",on?"1":"0")}catch(e){}toast(on?"Mode cepat: animasi mati.":"Animasi menyala.");render()};renderBilah();renderTab()}

/* ---------- Tombol Kembali (Android/gesture) ---------- */
// Satu entri riwayat "penjaga": Kembali mundur satu langkah di dalam kasir (tutup pilihan ukuran / form tolak,
// Bayar → Keranjang, detail nota → daftar, Lunas → nota baru, tab lain → Jual), bukan keluar aplikasi.
// Di Jual dengan keranjang terisi: Kembali dua kali (dalam 3 detik) baru keluar; keranjang tetap tersimpan di HP.
let jagaBack=false,backTerakhir=0;
function pasangJagaBack(){if(jagaBack)return;try{history.pushState({kasir:1},"",location.href);jagaBack=true}catch(e){}}
addEventListener("popstate",()=>{jagaBack=false;if(S.screen!=="jual"||!S.me)return;
  if(J.sheet!=null)J.sheet=null;
  else if(S.tab==="booth"&&BT.tolak)BT.tolak=null;
  else if(S.tab==="jual"&&J.tahap==="bayar"){if(J.sibuk){pasangJagaBack();return}J.tahap="menu"}
  else if(S.tab==="jual"&&J.tahap==="selesai")J=J0();
  else if(S.tab==="nota"&&N.sel){N.sel=null;N.batal=null;N.hapusTap=null}
  else if(S.tab==="atur"&&adaPemilik()&&window.KasirPemilik.mundur()){pasangJagaBack();return}
  else if(S.tab!=="jual"){pasangJagaBack();pindahTab("jual");return}
  else if(J.cart.length&&Date.now()-backTerakhir>3000){backTerakhir=Date.now();toast("Keranjang tersimpan di HP. Tekan Kembali sekali lagi untuk keluar.","info")}
  else{history.back();return}
  pasangJagaBack();render()});
// Menutup/memuat ulang halaman saat nota atau foto sedang dikirim: browser bertanya dulu.
addEventListener("beforeunload",e=>{if(J.sibuk||K.sibuk||HS.sibuk||AB.sibuk||SP.sibuk){e.preventDefault();e.returnValue=""}});

/* ---------- Alur ---------- */
async function muatMe(){S.me=await rpc("pos_me",{p_device:S.device});rpc("pos_aturan_tutup",{}).then(a=>{S.aturan=a;try{localStorage.setItem("kasir.aturan",JSON.stringify(a))}catch(e){}gambarLatar()},()=>{});cekBuka();MLM=null;muatMalam();muatUang();muatSetelanLama();muatMember(); // Tahap 26 & 41; DB lama: tanpa banner
  AB={data:null,sibuk:false,muat:false,pesan:"",gagal:false}; // absen dimuat ulang (bisa ganti akun)
  if(S.me.forced_close&&await tutupPaksa(S.me.forced_close))return;
  // Pemilik selalu masuk ke layar kerja: HP-nya sendiri disetujui dari tab Setujui.
  if(S.me.device==="approved"||S.me.role==="pemilik"){S.catalog=await rpc("pos_catalog");S.screen="jual";muatStokKasir();muatHabis()}else S.screen="tunggu";
  simpanSiap();if(adaPemilik())window.KasirPemilik.sesudahMe();
  // Dibuka dari ubin Admin Kolam Koi (…/kasir/?dari=admin#laporan): langsung ke tab itu, sekali saja.
  if(DARI_ADMIN&&!muatMe.hash){muatMe.hash=1;const h=location.hash.slice(1);if(S.screen==="jual"&&h&&daftarTab().some(t=>t[0]===h))setTimeout(()=>pindahTab(h),0)}}
async function mulai(nama){S.device=deviceId();
  try{if(!await mintaIzin(false,nama)){aktif=Date.now();perluMasuk=false;layarIzin();return}
    await rpc("pos_device_request",{p_device:S.device,p_label:((nama?nama+" · ":"")+labelUA()).slice(0,80)});
    localStorage.setItem("kasir.device.diminta","1");await muatMe()}
  catch(err){if(putus(err)){const o=siapOffline();  // jangan keluarkan kasir hanya karena sinyal
      if(o){Object.assign(S,o,{screen:"jual"});aktif=Date.now();await pulihkanDraf();render();kirimAntrean();return}
      S.screen="putus";render();return}
    if(KoiMfa.sesiHabis(err)){await sesiHabis();return}
    const m=errMsg(err);await keluar(true);galat=m==="Khusus kasir"?"Akun ini bukan akun karyawan. Minta pemilik menambahkan emailmu.":m;render();return}
  aktif=Date.now();perluMasuk=false;if(S.screen==="jual")await pulihkanDraf();render();kirimAntrean();muatBooth()}
// otomatis=true: dipanggil sistem (diam/gagal masuk). Keluar manual ditolak selama antrean belum kosong.
async function keluar(otomatis){const n=await antrean();
  if(n===0&&J.cart.length)for(const l of J.cart)jejakKeranjang("kosong",l,l.qty);
  if(n===0)try{localStorage.removeItem(kunciDraf());localStorage.removeItem(kunciIsian())}catch(e){}
  if(n>0){if(!otomatis)toast(`Masih ada ${n} nota belum terkirim. Sambungkan internet dulu.`);return}
  const r=await S.sb.auth.signOut().catch(e=>({error:e}));
  if(r&&r.error)await S.sb.auth.signOut({scope:"local"}).catch(()=>{});
  localStorage.removeItem("kasir.me");
  IZ.r=null;IZ.galat="";S.batal=null;UK={yakin:null,galat:"",beres:null};Object.assign(S,{user:null,me:null,catalog:null,screen:"masuk",antre:[],tab:"jual",tutup:null});J=J0();K=K0();N=N0();B=B0();HS=H0();BT=BT0();HB=null;galat="";if(window.KasirPemilik)window.KasirPemilik.reset();render()}

// Sesi login habis (HP lama didiamkan): keluar lokal dan tampilkan layar masuk. Antrean offline (IndexedDB) tidak disentuh;
// nota menunggu terkirim setelah kasir masuk lagi. Jangan pernah menampilkan galat Inggris mentah.
let habisJalan=false,perluMasuk=false; // perluMasuk: layar masuk menjelaskan kenapa kasir keluar sendiri
async function sesiHabis(){if(!S.user||habisJalan)return;habisJalan=true;
  try{await S.sb.auth.signOut({scope:"local"}).catch(()=>{});localStorage.removeItem("kasir.me");
    S.batal=null;UK={yakin:null,galat:"",beres:null};Object.assign(S,{user:null,me:null,catalog:null,screen:"masuk",tab:"jual",tutup:null});J=J0();K=K0();N=N0();B=B0();HS=H0();BT=BT0();HB=null;galat="";perluMasuk=true;
    if(window.KasirPemilik)window.KasirPemilik.reset();await segarBilah();toast(KoiMfa.PESAN_HABIS);render()}
  finally{habisJalan=false}}
// Halaman dibuka lagi: sesi sudah hilang padahal layar masih menampilkan kasir yang masuk (hanya dicek saat online).
async function cekSesi(){if(!S.sb||!S.user||document.hidden||!daring())return;
  try{const {data,error}=await S.sb.auth.getSession();if(!data.session&&!(error&&putus(error)))await sesiHabis()}catch(e){}}
addEventListener("focus",cekSesi);

try{if(localStorage.getItem("kasir.huruf")==="besar")document.documentElement.classList.add("besar")}catch(e){}
// Mode cepat: pilihan kasir; belum pernah memilih = otomatis nyala di HP lemah (RAM <= 2 GB atau <= 2 inti).
try{const c=localStorage.getItem("kasir.cepat");if(c==="1"||(c===null&&((navigator.deviceMemory||8)<=2||(navigator.hardwareConcurrency||8)<=2)))document.documentElement.classList.add("cepat")}catch(e){}
/* ---------- Tutup paksa oleh pemilik ---------- */
// Shift kasir ditutup paksa pemilik: HP ini keluar. Nota offline yang menunggu dikirim dulu (keluar ditunda
// sampai antrean kosong; nota sebelum jam tutup tetap diterima server). true = sudah keluar.
// Baru masuk dengan sandi (bukan sesi lama di HP): cukup tandai sudah dibaca, tidak dikeluarkan lagi.
let paksaJalan=false,baruMasuk=false;
async function tutupPaksa(f){if(paksaJalan||!S.user||S.me.role==="pemilik")return false;paksaJalan=true;
  try{if(baruMasuk){await rpc("pos_shift_forced_ack",{p_shift:f.shift_id});S.me.forced_close=null;
      toast("Shift sebelumnya ditutup paksa oleh pemilik. Hitung laci dulu.");return false}
    if(await antrean()>0){kirimAntrean();return false}
    await rpc("pos_shift_forced_ack",{p_shift:f.shift_id});
    await keluar(true);if(S.user)return false;
    toast("Shift kamu ditutup paksa oleh pemilik"+(f.reason?": "+f.reason:"")+". Masuk lagi bila perlu.");return true}
  catch(e){return false}finally{paksaJalan=false}}
// Cek ringan tiap menit selama shift berjalan (atau keluar tertunda) dan online (pos_me saja, tanpa memuat katalog).
async function cekPaksa(){if(!S.user||!S.me||!(S.me.shift||S.me.forced_close)||document.hidden||!daring())return;
  try{const me=await rpc("pos_me",{p_device:S.device});if(me.forced_close){S.me=me;if(!await tutupPaksa(me.forced_close))render()}}
  catch(e){}}
setInterval(cekPaksa,60*1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)cekPaksa()});

/* ---------- Kunci layar ber-PIN (kasir/tampilan.js, bawaan mati) ---------- */
if(window.KasirTampilan)KasirTampilan.pasang({boleh:()=>!!S.user&&S.screen==="jual",keluar:()=>keluar(false)});
function vKunci(){const T=window.KasirTampilan;if(!T)return "";const k=T.kunci();
  return `<details class="card kunci-lipat"><summary>Kunci layar HP ini · ${k.aktif?`${k.menit} menit`:"mati"}</summary>
  ${tanya(`Lupa PIN? Keluar, lalu masuk lagi.`,`Layar terkunci sendiri bila HP ditinggal. Dibuka dengan PIN, tanpa keluar akun.`)}
  <label for="kunci-baru">PIN baru (4 sampai 6 angka)<input id="kunci-baru" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6"></label>
  <div class="metode" role="group" aria-label="Kunci setelah">${[3,5,10].map(m=>`<button type="button" data-kunci-menit="${m}" aria-pressed="${k.menit===m}">${m} menit</button>`).join("")}</div>
  <div class="aksi"><button type="button" class="btn" id="kunci-simpan">${k.aktif?"Ganti PIN":"Nyalakan kunci layar"}</button>${k.aktif?`<button type="button" class="btn ghost" id="kunci-mati">Matikan</button>`:""}</div></details>`}
function bindKunci(){const T=window.KasirTampilan;if(!T)return;let menit=T.kunci().menit;
  document.querySelectorAll("[data-kunci-menit]").forEach(b=>b.onclick=()=>{menit=Number(b.dataset.kunciMenit);T.aturMenit(menit);
    document.querySelectorAll("[data-kunci-menit]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
  const sm=$("kunci-simpan");if(sm)sm.onclick=async()=>{try{await T.aturPin($("kunci-baru").value,menit);toast("Kunci layar menyala.","ok");render()}catch(e){toast(errMsg(e),"galat")}};
  const mt=$("kunci-mati");if(mt)mt.onclick=()=>{T.hapusPin();toast("Kunci layar dimatikan.");render()}}

/* ---------- Logout otomatis ---------- */
let aktif=Date.now();
["pointerdown","keydown"].forEach(ev=>addEventListener(ev,()=>{aktif=Date.now()},{capture:true,passive:true}));
let cekDiamJalan=false;
async function cekDiam(){if(cekDiamJalan||!S.user||Date.now()-aktif<DIAM_MAKS)return;cekDiamJalan=true;
  try{if(await antrean()>0)return;await keluar(true);if(!S.user)toast("Keluar otomatis: 30 menit tidak dipakai.")}
  finally{cekDiamJalan=false}}
setInterval(cekDiam,30*1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){cekDiam();cekSesi()}});

/* ---------- Antrean offline & bilah status ---------- */
// Pemicu: aplikasi dibuka, event online, dan tiap 30 detik selama ada nota menunggu.
// Tidak jalan saat Lunas sedang berproses (Lunas mengirim sendiri dan butuh hasilnya).
async function kirimAntrean(){if(!S.user||J.sibuk)return;
  try{terapkanHasil(await Antrean.kirimSemua(S.sb,{uid:S.user.id}))}catch(e){}
  await segarBilah()}
// Nota yang sedang tampil di layar Selesai sebagai "Tersimpan di HP" sudah sampai: tampilkan nomor dari server.
function terapkanHasil(r){const s=J.selesai,ok=s&&s.antre&&r&&r.hasil[s.id];
  if(!ok)return;Object.assign(s,{hasil:ok.hasil,kode:ok.kode,antre:false});KasirCetak.arsipkan(dataStruk(s));gambarLatar(()=>J.tahap==="selesai")}
let sidikAntre="";
async function segarBilah(){try{S.antre=await Antrean.daftar()}catch(e){S.antre=[]}renderBilah();
  // Isi antrean berubah (terkirim/ditolak): perbarui daftar Nota bila sedang terbuka.
  const sidik=S.antre.map(it=>it.id+(it.error?"!":"")).join();
  if(sidik!==sidikAntre){sidikAntre=sidik;if(S.screen==="jual"&&S.tab==="nota"&&!N.sel&&!N.memuat)muatNota();
    gambarLatar(()=>S.screen==="jual"&&S.tab==="kas"&&!K.mode)}} // tombol Serah terima/Tutup toko terbuka begitu antrean kosong
function linkLapor(it){const p=it.payload||{};
  const t=["Nota kasir gagal terkirim ke server.",`ID: ${it.id}`,`Waktu di HP: ${p.client_at||"-"}`,`Total: ${rp(p.total)}`,`Alasan: ${it.error}`].join("\n");
  return linkLaporWa(t)}
function renderBilah(){const b=$("bilah");if(!S.user){b.hidden=true;return}
  const on=daring(),punyaku=it=>Antrean.milik(it)===S.user.id;
  const n=S.antre.filter(it=>!it.error&&punyaku(it)).length,lain=S.antre.filter(it=>!it.error&&!punyaku(it)).length;
  const gagal=S.antre.filter(it=>it.error);
  b.hidden=false;b.className="bilah "+(on?"on":"off");
  b.innerHTML=`<p><span class="titik" aria-hidden="true"></span>${on?"Online":"Offline"}${n?` · ${n} nota menunggu`:""}</p>
  ${lain?`<p class="small">${lain} nota milik kasir lain menunggu. Terkirim saat kasir itu masuk di HP ini.</p>`:""}
  ${gagal.map(it=>`<div class="gagal"><p class="small">Nota ${esc(rp(it.payload&&it.payload.total))} ditolak server: ${esc(it.error)}</p>
    ${linkLapor(it)?`<a class="btn sm" data-lapor="${esc(it.id)}" target="_blank" rel="noopener" href="${esc(linkLapor(it))}">Laporkan ke pemilik</a>`:""}</div>`).join("")}`}
function ubahSinyal(){renderBilah();if(S.screen==="jual"&&J.tahap==="bayar"&&!J.sibuk)render()}
addEventListener("online",()=>{ubahSinyal();kirimAntrean()});
addEventListener("offline",ubahSinyal);
setInterval(()=>{if(S.user&&S.antre.some(it=>!it.error&&Antrean.milik(it)===S.user.id))kirimAntrean()},30*1000);

// Sesi tersimpan di HP (dipakai saat offline, tanpa menunggu percobaan refresh token).
const userTersimpan=()=>{const a=bacaJson("kasir-auth");return a&&a.user||null};
// Versi baru (service worker baru mengambil alih): muat ulang sekali, kecuali ada keranjang/Bayar yang belum selesai.
function pasangPembaruan(){const sw=navigator.serviceWorker;if(!sw)return;
  let sudah=false;const ada=!!sw.controller; // tanpa pengendali lama = pemasangan pertama, tidak perlu muat ulang
  sw.addEventListener("controllerchange",()=>{if(!ada||sudah)return;sudah=true;
    let muat=true;try{const t=Number(sessionStorage.getItem("kasir-reload"))||0;muat=Date.now()-t>10000;if(muat&&!J.cart.length)sessionStorage.setItem("kasir-reload",String(Date.now()))}catch(_){}
    if(!muat)return;
    if(!J.cart.length){try{sessionStorage.setItem("kasir-diperbarui","1")}catch(_){}location.reload();return}
    const b=document.createElement("div");b.className="bilah on";b.id="versi-baru";b.setAttribute("role","status");
    b.innerHTML=`<p>Versi baru siap — muat ulang setelah transaksi ini</p><button type="button" class="btn sm">Muat ulang</button>`;
    b.querySelector("button").onclick=()=>{try{sessionStorage.setItem("kasir-diperbarui","1")}catch(_){}location.reload()};
    document.body.prepend(b)})}
// Cek versi baru juga saat app dibuka lagi dari latar (PWA iPhone/Android jarang memuat ulang halaman) dan tiap 30 menit.
function cekVersi(){const sw=navigator.serviceWorker;if(sw)sw.getRegistration().then(r=>r&&r.update()).catch(()=>{})}
async function boot(){if("serviceWorker" in navigator){pasangPembaruan();navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).catch(()=>{});
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)cekVersi()});setInterval(cekVersi,30*60*1000)}
  try{if(sessionStorage.getItem("kasir-diperbarui")){sessionStorage.removeItem("kasir-diperbarui");setTimeout(()=>toast("Kasir diperbarui","ok"),600)}}catch(_){}
  // Minta browser tidak membersihkan antrean (IndexedDB) saat ruang HP menipis.
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  if(!CFG.supabaseUrl||!CFG.supabaseKey||!window.supabase){render();return}
  // Dari Admin Kolam Koi: login Admin dipakai (satu login + satu kode 2 langkah untuk pemilik/admin). Kasir karyawan tetap "kasir-auth".
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:DARI_ADMIN?"kolamkoi-admin-auth":"kasir-auth",detectSessionInUrl:false}});
  if(DARI_ADMIN&&window.KoiBilah)KoiBilah.pasang("kasir");
  if(!daring()&&userTersimpan())S.user=userTersimpan();
  else{const {data,error}=await S.sb.auth.getSession();S.user=data.session&&data.session.user;
    if(!S.user&&error&&putus(error))S.user=userTersimpan()}
  if(MG&&MG.hasil)await dariGoogle();else if(S.user)await mulai("");else render()}
// Layar pemilik (pemilik.js, dimuat sesudah berkas ini) memakai bagian-bagian ini.
window.KasirApp={S,rpc,esc,rp,toast,errMsg,putus,waktuHP,render,renderTab,pindahTab,muatMe,daring,kerangka,tanya,gbr,gbBatal,gambarAlasan,gambarBarang,getar,goyang,vAturCetak,bindAturCetak,pakaiSetelanLama,muatMember};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
