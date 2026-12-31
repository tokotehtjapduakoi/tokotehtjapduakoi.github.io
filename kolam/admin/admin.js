/* Admin Kolam Koi = pintu pemilik ekosistem Tjap Dua Koi (Beranda: ringkasan pagi + modul Kolam, Booth, Kasir, Cek Barang, Mahjong).
   Kasir: daftar nota (masa transisi ESB) & voucher. Pemilik: semua. Admin (karyawan kepercayaan): hanya modul yang dicentang pemilik;
   server yang memutuskan (kolam/hub-admin.sql: kk_is_owner per modul + kode 2 langkah), tampilan hanya menyembunyikan. */
(function(){
"use strict";
const CFG=window.KOLAM_CONFIG||{};
const $=id=>document.getElementById(id);
// Gerak (../../assets/gerak.js): animasi & umpan balik bersama. Kalau gagal dimuat, semua jadi no-op.
const G=window.Gerak||{sibuk:(b,f)=>typeof f==="function"?f():f,bungkus:(b,f)=>f,getar(){},centang(){},goyang(){},layar(){}};
const rp=n=>"Rp"+Math.round(n).toLocaleString("id-ID");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=v=>Number(String(v).replace(/\D/g,""))||0;
const hp=p=>p?"0"+String(p).slice(2):"";
const jam=t=>new Date(t).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3200)}
// Sesi login habis (HP lama didiamkan): keluar lokal, tampilkan layar masuk. Jangan pernah menampilkan galat Inggris mentah.
const errMsg=e=>{if(KoiMfa.sesiHabis(e)){sesiHabis();return KoiMfa.PESAN_HABIS}
  const j=window.Gerak&&Gerak.pesanJaringan(e);if(j)return j;const m=(e&&e.message)||String(e);if(/Failed to fetch|NetworkError/i.test(m))return "Koneksi internet bermasalah.";return m};
let sb=null,user=null,sum=null,peran=null,tab="voucher",authMode="masuk",tiers=[[100000,5],[80000,4],[60000,3],[45000,2],[20000,1]],busy=false;
let hakKeu=null;   // keu_hak_saya (kolam/keuangan-f.sql): admin dengan hak keuangan aktif melihat laporan bulan yang ditutup
const pullsFor=t=>{for(const[m,n]of tiers)if(t>=m)return n;return 0};
// "Lihat sebagai" (RANCANGAN/koi/pantauan-pemilik): pemilik melihat menu orang lain. Hanya tampilan; data tetap pakai akun pemilik.
// Selama pratinjau hanya fungsi baca yang boleh jalan (daftar tetap, gagal-tertutup): tidak ada yang tersimpan atas nama orang lain.
let lihat=null,asli=null;
const BACA=/^(keu_(analisa|awas|cocok_hari|dokumen_daftar|draf_daftar|gabungan|dua_usaha|hak_saya|janji_daftar|kas_status|laba_rugi|laporan_baca|mingguan|modal_daftar|pagi|papan|pinjam_daftar|rencana|settings_get|simulasi|skor)|kk_(todo_daftar|main_laporan|tiket_daftar|admin_summary|biaya_promo|juara_hadiah_baca|check_voucher|corong|kabar_kelompok|kabar_ringkas|kritik_daftar|member_lookup|peran_log|peran_saya|perk_status|posting_status|promo_daftar|sumber_ringkas|ultah_minggu|voucher_report)|mj_(admin|pass_list)|pos_(menu_margin|void_pending))$/;
async function rpc(fn,a){if(lihat&&!BACA.test(fn))throw new Error("Ini pratinjau \u201clihat sebagai\u201d: tidak ada yang disimpan. Ketuk Kembali dulu.");
  const {data,error}=await sb.rpc(fn,a||{});if(error)throw error;return data}
async function q(p){const {data,error}=await p;if(error)throw error;return data}
const owner=()=>sum&&sum.role==="pemilik";
const admin=()=>sum&&sum.role==="admin";
// Modul yang boleh dibuka: pemilik semua; admin sesuai centang pemilik (kk_peran_saya). Server memeriksa ulang.
const modul=m=>!!owner()||(!!admin()&&!!peran&&(peran.modules||[]).includes(m));
const kolam=()=>modul("kolam");
const mfaOk=()=>!!(sum&&sum.mfa);
// Masuk lewat Google (kolam/admin-google.sql): mfa = pekerjaan harian terbuka, kode = kode Authenticator sudah diketik di sesi ini.
// Database lama tidak mengirim "kode": di sana mfa memang berarti kode sudah diketik.
const kodeOk=()=>mfaOk()&&sum.kode!==false;
let mintaKode=false;const perluKode=()=>!!hub()&&(!mfaOk()||(!kodeOk()&&(mintaKode||tab==="staf")));
// Tab Nota (daftar/hapus nota ESB): untuk semua staf selama "Nota manual oleh kasir" menyala (masa transisi ESB),
// sesudahnya hanya pemilik dengan verifikasi 2 langkah (server menolak yang lain).
const ownerMfa=()=>kolam()&&mfaOk();
// Tab bawah (maks. 5 supaya muat di layar 280 px). Staf dan Mahjong dibuka dari ubin di Beranda.
const hub=()=>owner()||admin();
const tabs=()=>[...(hub()?[["beranda","Beranda"]]:[]),...(ownerMfa()||(sum&&sum.nota_manual)?[["nota","Nota"]]:[]),
  ...(!admin()||kolam()?[["voucher","Voucher"]]:[]),...(kolam()?[["posting","Posting"]]:[]),...(!admin()||kolam()?[["member","Member"]]:[]),...(ownerMfa()?[["pelanggan","Pelanggan"]]:[])];
const keuHak=()=>!!(hakKeu&&hakKeu.tingkat>0);
// Hadiah Papan Juara (juara.js): pemilik lewat Game, Mahjong; supervisor (admin dengan Booth + Cek Barang) lewat pintu di Beranda. Server yang memutuskan.
const juaraSpv=()=>!!admin()&&modul("booth")&&modul("cek");
// Catatan pemilik (catatan.js): hanya pemilik. Server (kolam/todo.sql) menolak yang lain.
const catatanBoleh=()=>!!owner()&&mfaOk()&&!!window.CatatanAdmin;
const tabLain=()=>[...(ownerMfa()&&window.IsiAdmin?[["isi","Isi Website"]]:[]),...(catatanBoleh()?[["catatan","Catatan"]]:[]),...(ownerMfa()&&owner()&&window.SakelarAdmin?[["sakelar","Semua sakelar"]]:[]),...(ownerMfa()&&window.TiketAdmin?[["tiket","Tiket Main"]]:[]),...(ownerMfa()&&window.MainAdmin?[["main","Game ramai"]]:[]),...(juaraSpv()?[["juara","Hadiah Juara"]]:[]),...(owner()?[["staf","Karyawan"]]:[]),...(owner()||keuHak()?[["keuangan","Keuangan"]]:[]),...(modul("mahjong")?[["game","Game"],["mahjong","Mahjong"]]:[]),...(ownerMfa()&&window.IsiAdmin?[["game-tutup","Buka tutup game"]]:[]),...(hub()?[["menu","Semua menu"]]:[]),["akun","Akun"]];
// Tab Game: angka semua game, buka tutup, Mahjong. Admin dengan modul Mahjong hanya mendapat bagian Mahjong, jadi tanpa pilihan.
const bagian=()=>tab!=="game"?tab:ownerMfa()&&window.MainAdmin?"main":"mahjong";
const pilGame=()=>ownerMfa()&&window.MainAdmin&&window.IsiAdmin?`<nav class="pil-game" aria-label="Bagian Game">${[["main","Ramai"],["game-tutup","Buka tutup"],["mahjong","Mahjong"]].map(([k,l])=>`<a href="#${k}"${k===bagian()?' aria-current="page"':""}>${l}</a>`).join("")}</nav>`:"";

// Bilah bawah pemilik dan admin: Beranda, Kolam (Nota, Voucher, Posting, Member, Pelanggan), Kasir, Keuangan, Menu (semua pintu).
let kolamAkhir="";
const pecahan=()=>tabs().filter(t=>t[0]!=="beranda");
// Admin tanpa modul Kolam hanya punya Nota: tabnya bernama dan bergambar Nota.
const kunciKolam=()=>pecahan().length===1?pecahan()[0][0]:"kolam";
const bawah=()=>[["beranda","Beranda"],...(pecahan().length?[[kunciKolam(),pecahan().length>1?"Kolam":pecahan()[0][1]]]:[]),...(owner()?[["kasir","Kasir","../../kasir/?dari=admin"]]:[]),...(owner()||keuHak()?[["keuangan","Keuangan"]]:[]),["menu","Menu"]];
const pilKolam=()=>hub()&&pecahan().length>1&&pecahan().some(t=>t[0]===tab)?`<nav class="pil-game pil-kolam" style="--n:${pecahan().length}" aria-label="Bagian Kolam">${pecahan().map(([k,l])=>`<a href="#${k}" data-pil${k===tab?' aria-current="page"':""}>${l}</a>`).join("")}</nav>`:"";
function nav(){const n=$("tabs");document.body.classList.toggle("di-catatan",tab==="catatan"&&catatanBoleh());if(!sum){n.hidden=true;return}n.hidden=false;
  const T=tabs();if(![...T,...tabLain()].some(t=>t[0]===tab))tab=T[0][0];
  const B=hub()?bawah():T,aktif=!hub()?tab:pecahan().some(t=>t[0]===tab)?kunciKolam():B.some(t=>t[0]===tab)?tab:"menu";
  if(aktif==="kolam")kolamAkhir=tab;n.style.setProperty("--n",B.length);n.dataset.n=B.length;
  n.innerHTML=B.map(([k,l,h])=>h?`<a data-k="${k}" href="${h}">${l}</a>`:`<button type="button" data-k="${k}" ${k===aktif?'aria-current="page"':""}>${l}</button>`).join("");
  n.querySelectorAll("button").forEach(b=>b.onclick=()=>pindah(b.dataset.k==="kolam"?kolamAkhir||pecahan()[0][0]:b.dataset.k))}
// Tombol Back HP: kembali ke tab sebelumnya, bukan keluar dari admin.
addEventListener("popstate",e=>{if(!user||!sum)return;tab=(e.state&&e.state.tab)||location.hash.slice(1)||tabs()[0][0];render()});
const NAMA_PERAN={pemilik:"Pemilik",admin:"Admin",kasir:"Kasir"};
const KUNCI=`<svg class="gembok" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
// Fitur yang dikunci untuk admin: tampil abu-abu dengan gembok. Server tetap menolak (kolam/hub-admin.sql: kk__khusus_pemilik).
const terkunci=(judul,ket="")=>`<section class="card terkunci" aria-disabled="true"><h3>${KUNCI} ${esc(judul)}</h3><p class="small muted">${ket?esc(ket)+" · ":""}khusus pemilik</p></section>`;
// Beranda satu layar (beranda.js): khusus pemilik yang sudah memasukkan kode 2 langkah.
// Karyawan yang minta masuk (masuk.js): hanya pemilik + 2 langkah, tidak ikut pratinjau "lihat sebagai".
const masukBoleh=()=>owner()&&mfaOk()&&!lihat&&!!window.MasukAdmin;
const satuLayar=()=>owner()&&mfaOk()&&!!pagi&&!!window.KoiBeranda;
const angkaKolam=()=>`<div class="stats"><div class="stat"><b>${sum.receipts_today}</b><span>nota hari ini</span></div><div class="stat"><b>${sum.claimed_today}</b><span>diklaim hari ini</span></div><div class="stat"><b>${sum.members}</b><span>member (+${sum.members_today})</span></div></div>${sum.ajak_today!=null?`<p class="small muted">Hari ini: ${sum.ajak_today} teman baru dari kode ajak · ${sum.posts_today} bonus posting</p>`:""}`;
const judulKepala=()=>pecahan().some(t=>t[0]===tab)?hub()?"Kolam Koi":"Admin Kolam Koi":["main","game-tutup","mahjong"].includes(tab)?"Game":tab==="beranda"?"Admin Koi":([...tabs(),...tabLain()].find(t=>t[0]===tab)||["","Admin Koi"])[1];
function head(){return `${lihat?`<div class="lihat-pita" role="status"><span>Kamu melihat sebagai <b>${esc(lihat.nama)}</b> · hanya pratinjau, tidak menyimpan</span><button type="button" class="btn sm" data-lihat-keluar>Kembali</button></div>`:""}<header class="kepala"><h1>${esc(judulKepala())}</h1><a class="kepala-akun" href="#akun" data-pil aria-label="Akun ${esc(NAMA_PERAN[sum.role]||sum.role)}"${tab==="akun"?' aria-current="page"':""}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.400 3.700-6.500 8-6.500s7.200 2.100 8 6.500"/></svg></a></header>${pilKolam()}
  ${tab==="beranda"&&!satuLayar()?angkaKolam():""}${perluKode()||(hub()&&mf.tahap==="daftar")?vMfa():""}`}

/* ---------- Verifikasi 2 langkah (pemilik) ---------- */
// Panggilan ke Supabase ada di ../mfa.js (dipakai bersama dengan Kasir); di sini hanya tampilan.
const mf0=()=>({tahap:null,faktor:null,enroll:null,kode:"",pesan:"",sibuk:false});
let mf=mf0();
async function muatMfa(){if(mf.tahap)return;mf.tahap="memuat";
  try{mf.faktor=await KoiMfa.faktor(sb);mf.tahap=mf.faktor?"kode":"belum"}catch(e){mf.tahap="galat";mf.pesan=errMsg(e)}
  render()}
// Atur ulang authenticator (sesi aal2): faktor lama dihapus, lalu langsung tampil QR baru di kepala halaman.
async function aturUlangMfa(b){if(mf.sibuk||!confirm("Atur ulang authenticator? Kode lama di semua HP berhenti berlaku. Siapkan aplikasi autentikator untuk memindai QR baru."))return;
  await G.sibuk(b,(async()=>{try{await KoiMfa.aturUlang(sb);await refresh();mf=mf0();mf.tahap="belum";toast("Authenticator lama dihapus. Pindai QR baru.")}
    catch(e){toast(errMsg(e));return}
    await mulaiDaftar();scrollTo(0,0)})())}
async function mulaiDaftar(){if(mf.sibuk)return;mf.sibuk=true;mf.pesan="";render();
  try{mf.enroll=await KoiMfa.daftar(sb,"Admin Kolam");mf.tahap="daftar"}catch(e){if(e.faktorId){mf.faktor=e.faktorId;mf.tahap="kode"}mf.pesan=errMsg(e)}
  mf.sibuk=false;render()}
async function kirimKode(){if(mf.sibuk||mf.kode.length!==6)return;mf.sibuk=true;mf.pesan="";render();
  try{await KoiMfa.buktikan(sb,{daftar:mf.tahap==="daftar"?mf.enroll:null,faktorId:mf.faktor,kode:mf.kode});
    await refresh();if(!kodeOk())throw new Error("Verifikasi belum diterima server. Coba lagi.");
    const kk=$("mfa-kode");if(kk)kk.closest("section").innerHTML=`<h2>Kode benar</h2>${G.pemuat?G.pemuat("Membuka Admin..."):"<p>Membuka Admin...</p>"}`; // ringkasan bisa lama dimuat: jangan sampai kotak kode terlihat seperti menolak
    mf=mf0();mintaKode=false;amankan=null;await rpc("kk_sesi_catat").catch(()=>{}); // sesi Google yang belum terkunci: dikunci dengan kode ini
    toast("Verifikasi 2 langkah berhasil.")}
  catch(e){mf.pesan=KoiMfa.kodeSalah(e)?"Kode salah atau sudah kedaluwarsa. Coba kode yang baru.":errMsg(e);mf.kode=""}
  mf.sibuk=false;render()}
function vMfa(){const pesan=`<p class="err small" role="alert">${esc(mf.pesan)}</p>`;
  const kode=`<label for="mfa-kode">Kode 6 angka dari aplikasi autentikator<input id="mfa-kode" class="txt" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${esc(mf.kode)}"></label>${pesan}
    <button type="button" class="btn" id="mfa-kirim"${mf.kode.length===6&&!mf.sibuk?"":" disabled"}>Verifikasi</button>`;
  const kepala=`<h2>Verifikasi 2 langkah</h2>`;
  if(mf.tahap==="daftar"&&mf.enroll)return `<section class="card">${kepala}<p class="small muted">Pindai gambar ini dengan aplikasi autentikator (Google Authenticator, Authy, dan sejenisnya), lalu ketik kode 6 angkanya.</p>
    <div style="text-align:center"><img src="${esc(mf.enroll.qr)}" alt="QR verifikasi 2 langkah" width="200" height="200"></div>
    <p class="small muted">Tidak bisa memindai? Ketik kode rahasia ini di aplikasi: <span class="mono" id="mfa-rahasia">${esc(mf.enroll.secret)}</span></p>${kode}</section>`;
  if(mf.tahap==="kode"&&mfaOk())return `<section class="card">${kepala}<p class="small muted">Untuk mengatur karyawan, mengunduh cadangan, mengubah pembayaran Booth, dan mengeluarkan perangkat. Cukup sekali sampai kamu keluar.</p>${kode}</section>`;
  if(mf.tahap==="kode")return `<section class="card">${kepala}<p class="small muted">Beranda dan semua modul (Kolam, Booth, Kasir, Cek Barang, Mahjong) butuh kode dari aplikasi autentikator. Satu kode berlaku untuk semuanya.</p>${kode}</section>`;
  if(mf.tahap==="belum")return `<section class="card">${kepala}<p class="small muted">Beranda dan semua modul wajib memakai verifikasi 2 langkah. Pasang sekali saja; berlaku untuk Kolam, Booth, Kasir, Cek Barang, dan Mahjong.</p>${pesan}
    <button type="button" class="btn" id="mfa-daftar"${mf.sibuk?" disabled":""}>Pasang verifikasi 2 langkah</button></section>`;
  return `<section class="card">${kepala}<p class="small muted">${mf.tahap==="memuat"?"Memeriksa...":"Belum bisa memeriksa verifikasi."}</p>${mf.tahap==="galat"?pesan+`<button type="button" class="btn" id="mfa-ulang">Periksa verifikasi lagi</button>`:""}</section>`}
function bindMfa(){const k=$("mfa-kode");
  if(k){k.oninput=()=>{mf.kode=k.value.replace(/\D/g,"").slice(0,6);k.value=mf.kode;$("mfa-kirim").disabled=mf.kode.length!==6||mf.sibuk};k.focus()}
  const b=$("mfa-kirim");if(b)b.onclick=kirimKode;
  const d=$("mfa-daftar");if(d)d.onclick=mulaiDaftar;
  const u=$("mfa-ulang");if(u)u.onclick=()=>{mf.tahap=null;mf.pesan="";muatMfa()}}

/* Penjelasan ringkas: gambar + satu kalimat, sisanya di balik "?". Lampu = sakelar dengan lampion yang menyala bersama centangnya. */
const tanya=(k,isi,gbr)=>`<details class="tanya${gbr?" jelas":""}"><summary>${gbr?`<img src="../../assets/adegan/${gbr}.svg" alt="" width="150" height="88">`:""}<span>${k}</span><i aria-hidden="true">?</i></summary><div>${isi}</div></details>`;
const lampu=(id,n,ket,on,atr="")=>`<label class="lampu" for="${id}">${window.SakelarAdmin?SakelarAdmin.LAMPION:""}<span><b>${n}</b>${ket?`<small>${ket}</small>`:""}</span><input id="${id}" type="checkbox" ${atr}${on?" checked":""}></label>`;

/* ---------- Nota ---------- */
let recent=null,legacyOn=null;
async function vNota(){if(legacyOn===null)legacyOn=((await q(sb.from("kk_settings").select("legacy_nota_claim").eq("id",1).maybeSingle()))||{}).legacy_nota_claim===true;
  recent=recent||await q(sb.from("kk_receipts").select("nota,total,created_at,claimed_at").order("created_at",{ascending:false}).limit(60));
  // sakelar hanya untuk pemilik dengan 2 langkah (fungsinya di server juga begitu)
  return head()+(admin()?terkunci("Masa transisi ESB","Klaim nota lama, nota manual, hapus nota, unggah CSV"):"")+(owner()&&mfaOk()?`<section class="card"><h2>Masa transisi ESB</h2>
  ${lampu("lg","Klaim nota ESB","Pelanggan mengetik nomor notanya sendiri di Kolam.",legacyOn)}
  ${lampu("nm","Nota manual oleh kasir","Kasir boleh mendaftarkan dan menghapus nota di sini.",sum.nota_manual)}
  ${tanya("ESB sudah berhenti dipakai? Matikan keduanya.","Kalau \"Nota manual oleh kasir\" mati, hanya pemilik yang bisa mendaftarkan dan menghapus nota.")}</section>`:"")+`
  <section class="card"><h2>Daftarkan nota</h2>
  ${tanya("Ketik nomor dan total persis seperti di struk.","Lakukan sesudah pelanggan bayar di ESB. Pelanggan lalu memasukkan nomor dan total yang sama di HP-nya.","nota-daftar")}
  <form id="rf" style="display:grid;gap:12px"><label for="rn">Nomor nota<input id="rn" class="txt" autocomplete="off" autocapitalize="characters" placeholder="POS-1123-0310"></label>
  <label for="rt">Total belanja (Rp)<input id="rt" inputmode="numeric" autocomplete="off" placeholder="0"></label>
  <p class="small muted" id="ri">&nbsp;</p><button type="submit" class="btn" id="rb">Daftarkan</button></form></section>
  <section class="card"><div class="row"><h2>Nota terbaru</h2><button type="button" class="btn sm ghost" id="rr">Muat ulang nota</button></div>
  <div class="list">${recent.length?recent.map(r=>`<div class="row"><div><b class="mono" style="font-size:13.5px">${esc(r.nota)}</b><div class="small muted">${rp(r.total)} · ${pullsFor(r.total)} tarikan · ${jam(r.created_at)}</div></div>${r.claimed_at?`<span class="pill ok">diklaim</span>`:`<span class="row" style="gap:6px"><span class="pill wait">belum</span><button type="button" class="btn sm ghost" data-del="${esc(r.nota)}" aria-label="Hapus nota ${esc(r.nota)}">Hapus nota</button></span>`}</div>`).join(""):`<p class="small muted">Belum ada nota.</p>`}</div></section>
  <section class="card"><h2>Daftarkan banyak sekaligus</h2>
  ${tanya("Unggah laporan ESB, semua notanya langsung terdaftar.","Ambil laporan per transaksi (CSV) dari backoffice ESB. Harus ada kolom nomor nota dan total. Nota yang sudah terdaftar dilewati.","k-impor")}
  <label for="csvf">File CSV dari ESB<input id="csvf" type="file" accept=".csv,text/csv" style="font:500 14px var(--f-body);text-align:left"></label><p class="small muted" id="ci"></p></section>`}
function parseCSV(txt){const lines=txt.trim().split(/\r?\n/).filter(Boolean);if(lines.length<2)return {err:"File kosong."};const sep=lines[0].includes(";")?";":",";
  const h=lines[0].split(sep).map(x=>x.trim().replace(/^"|"$/g,"").toLowerCase());const iN=h.findIndex(x=>/nota|receipt|bill|invoice|no\.? ?trans|kode/.test(x)),iT=h.findIndex(x=>/grand|total|jumlah|amount/.test(x));
  if(iN<0||iT<0)return {err:"Kolom nomor nota atau total tidak ditemukan. Kolom yang terbaca: "+h.join(", ")};
  return {rows:lines.slice(1).map(l=>{const c=l.split(sep).map(x=>x.trim().replace(/^"|"$/g,""));return {nota:(c[iN]||"").toUpperCase(),total:num(String(c[iT]||"").replace(/[.,]00$/,""))}}).filter(r=>r.nota&&r.total>0)}}
function bindNota(){const rn=$("rn"),rt=$("rt"),ri=$("ri");rn.focus();
  const lg=$("lg");if(lg)lg.onchange=async e=>{const on=e.target.checked;e.target.disabled=true;
    try{await rpc("kk_set_legacy_claim",{p_on:on});legacyOn=on;toast(on?"Klaim nomor nota lama dinyalakan.":"Klaim nomor nota lama dimatikan.")}
    catch(err){e.target.checked=!on;toast(errMsg(err))}finally{e.target.disabled=false}};
  const nm=$("nm");if(nm)nm.onchange=async e=>{const on=e.target.checked;e.target.disabled=true;
    try{await rpc("kk_set_kasir_nota_manual",{p_on:on});await refresh();toast(on?"Nota manual oleh kasir dinyalakan.":"Nota manual oleh kasir dimatikan.")}
    catch(err){e.target.checked=!on;toast(errMsg(err))}finally{e.target.disabled=false}};
  rt.oninput=()=>{const t=num(rt.value);rt.value=t?t.toLocaleString("id-ID"):"";ri.textContent=t?(pullsFor(t)?`Pelanggan akan dapat ${pullsFor(t)} tarikan`:`Di bawah ${rp(tiers[tiers.length-1][0])}: tidak dapat tarikan`):" "};
  $("rf").onsubmit=G.bungkus($("rb"),async e=>{e.preventDefault();if(busy)return;const n=rn.value.trim().toUpperCase(),t=num(rt.value);if(!n){rn.focus();G.goyang(rn);return toast("Isi nomor nota.")}if(!t){rt.focus();G.goyang(rt);return toast("Isi total belanja.")}
    busy=true;$("rb").disabled=true;try{await rpc("kk_add_receipt",{p_nota:n,p_total:t});lupaDraf("rn","rt");toast(`Terdaftar: ${n} · ${rp(t)}`);G.getar("sukses");recent=null;await refresh()}catch(err){toast(errMsg(err))}finally{busy=false;render()}});
  $("rr").onclick=async()=>{recent=null;await refresh();render()};
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin?";return}try{await rpc("kk_delete_receipt",{p_nota:b.dataset.del});toast("Nota dihapus.");recent=null;await refresh();render()}catch(err){toast(errMsg(err))}});
  $("csvf").onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=async()=>{const p=parseCSV(r.result);if(p.err){$("ci").textContent=p.err;return}
    try{const k=await rpc("kk_add_receipts",{p_rows:p.rows});toast(`${k} nota baru terdaftar dari ${p.rows.length} baris.`);recent=null;await refresh();render()}catch(err){$("ci").textContent=errMsg(err)}};r.readAsText(f)}}

/* ---------- Voucher ---------- */
let vc=null,openV=null;
async function vVoucher(){openV=openV||(!kolam()?[]:await q(sb.from("kk_exchanges").select("code,item,created_at,kk_members(nickname,phone)").in("kind",["hadiah","bonus"]).is("used_at",null).order("created_at",{ascending:false}).limit(50)));
  return head()+`<section class="card"><h2>Cek kode hadiah</h2>${tanya("Ketik kode dari HP pelanggan, hadiahnya langsung terlihat.","Kode berawalan TK-. Voucher yang sudah dipakai tampil bersama jam dan nomor notanya.","voucher-cek")}<form id="vf" style="display:grid;gap:12px"><label for="vcode">Kode dari HP pelanggan<input id="vcode" class="txt" autocomplete="off" autocapitalize="characters" placeholder="TK-XXXXX" value="${esc(vc&&vc.code||"")}"></label><button type="submit" class="btn">Cek kode hadiah</button></form>
  ${vc===false?`<p class="err small">Kode tidak ditemukan. Periksa lagi hurufnya.</p>`:vc?`<div class="voucher"><b>${esc(vc.item)}</b><code>${esc(vc.code)}</code><span class="small muted">${esc(vc.nickname)} · ${hp(vc.phone)}</span><span class="small muted">${jam(vc.created_at)}</span></div>
   ${vc.used_at?`<p class="pill bad" style="justify-self:start">Sudah dipakai ${jam(vc.used_at)}${vc.used_nota?` · nota POS ${esc(vc.used_nota)}`:""}${vc.used_by_name?` · oleh ${esc(vc.used_by_name)}`:""}</p>`:`${tanya("Di Kasir Koi, ketik kode ini di kolom voucher.","Lakukan saat bayar. Voucher langsung hangus dan tercatat dengan nomor nota Kasir Koi.")}
   ${ownerMfa()||sum.nota_manual?`${tanya("Bayar di ESB? Catat dulu Rp0, lalu isi notanya.",`<ol style="margin:0;padding-left:18px;display:grid;gap:4px"><li>Catat minumannya di ESB sebagai transaksi <b>Voucher Kolam Koi</b> (diskon 100% / Rp0).</li><li>Ketik nomor nota ESB transaksi itu di bawah.</li><li>Berikan minumannya.</li></ol>`)}
   <label for="vn">Nomor nota ESB<input id="vn" class="txt" autocomplete="off" autocapitalize="characters" placeholder="POS-1123-0311"></label>
   <button type="button" class="btn gold" id="use">Pakai voucher</button><p class="small" style="margin:0">Sesudah ditekan, voucher langsung hangus.</p>`:""}`}`:""}</section>
  ${await vQris()}
  ${ownerMfa()?await vLaporan():""}
  ${ownerMfa()?await vSumber():""}
  <section class="card"${kolam()?"":" hidden"}><h2>Hadiah belum diambil (${openV.length})</h2><div class="list">${openV.length?openV.map(v=>`<div class="row"><div><b>${esc(v.item)}</b><div class="small muted">${esc(v.kk_members&&v.kk_members.nickname)} · ${hp(v.kk_members&&v.kk_members.phone)} · ${jam(v.created_at)}</div></div><code class="mono small">${esc(v.code)}</code></div>`).join(""):`<p class="small muted">Semua hadiah sudah diambil.</p>`}</div></section>`}
function bindVoucher(){bindQris();$("vf").onsubmit=async e=>{e.preventDefault();const c=$("vcode").value.trim().toUpperCase();if(!c)return;try{vc=(await rpc("kk_check_voucher",{p_code:c}))||false}catch(err){toast(errMsg(err))}render()};
  const lh=$("lh");if(lh)lh.onchange=()=>{lapDay=lh.value;lap=null;render()};
  const sr=$("sr");if(sr)sr.onclick=()=>{sumberData=null;render()};
  const u=$("use");if(u)u.onclick=async()=>{if(busy)return;const nota=$("vn").value.trim().toUpperCase();if(nota.length<3){$("vn").focus();return toast("Isi nomor nota POS transaksi voucher ini.")}busy=true;u.disabled=true;try{await rpc("kk_use_voucher",{p_code:vc.code,p_nota:nota});lupaDraf("vcode","vn");toast(`Voucher dipakai · nota POS ${nota}.`);lap=null;vc=await rpc("kk_check_voucher",{p_code:vc.code});openV=null;await refresh()}catch(err){toast(errMsg(err))}finally{busy=false;render()}}}

/* ---------- Bukti QRIS buka kunci game (semua staf). Butuh mahjong/setup.sql terbaru. ---------- */
let qr=null;
async function vQris(){try{qr=await rpc("mj_pass_list")}catch(e){qr=null;if(KoiMfa.sesiHabis(e))throw e;return ""}   // SQL belum dipasang: bagian ini tidak tampil
  const P=qr.pending,url={};
  if(P.length){try{const {data}=await sb.storage.from("bukti-game").createSignedUrls(P.map(x=>x.proof),600);(data||[]).forEach(d=>{if(d.signedUrl)url[d.path]=d.signedUrl})}catch(e){}}
  const hasil=x=>x.via==="poin"?`${x.points} poin`:`${rp(x.amount_rp)} QRIS`;
  return `<section class="card"><h2>Bukti bayar game (${P.length})</h2>
   ${P.length?`${tanya("Setujui hanya kalau uangnya sudah masuk.","Buka aplikasi QRIS toko. Nominal dan jamnya harus sama dengan foto bukti.","bukti-kecil")}<div class="list">${P.map(x=>`<div style="display:grid;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)">
     <div class="row"><span><b>${esc(x.nickname)}</b> <span class="small muted">${hp(x.phone)} · ${jam(x.at)}</span></span><b>${rp(x.amount_rp)}</b></div>
     <span class="small">${esc(x.game)}</span>
     ${url[x.proof]?`<a href="${esc(url[x.proof])}" target="_blank" rel="noopener"><img src="${esc(url[x.proof])}" alt="Bukti bayar ${esc(x.nickname)}" style="max-width:100%;max-height:320px;border-radius:10px;border:1px solid var(--line)"></a>`:`<p class="small err">Foto bukti tidak bisa dimuat.</p>`}
     <div class="row" style="gap:8px"><button type="button" class="btn" style="flex:1" data-qok="${esc(x.id)}">Setujui</button><button type="button" class="btn ghost" style="flex:1" data-qno="${esc(x.id)}">Tolak</button></div></div>`).join("")}</div>`:`<p class="small muted">Tidak ada bukti yang menunggu.</p>`}
   ${qr.recent.length?`<details><summary class="small">Riwayat terakhir</summary><div class="list">${qr.recent.map(x=>`<div class="row"><span><b>${esc(x.nickname)}</b> <span class="small muted">${jam(x.at)}${x.by?" · "+esc(x.by):""}</span></span><span class="small">${hasil(x)} ${x.status==="aktif"?`<span class="pill ok">disetujui</span>`:`<span class="pill bad">ditolak</span>`}${x.note?" · "+esc(x.note):""}</span></div>`).join("")}</div></details>`:""}</section>`}
function bindQris(){const putus=async(id,ok)=>{if(busy)return;let note="";
    if(!ok){note=prompt("Alasan ditolak (dibaca pelanggan), misalnya: nominal tidak cocok, uang belum masuk.")||"";if(note.trim().length<3)return toast("Tulis alasan penolakan.")}
    else if(!confirm("Uang sudah masuk di QRIS toko dengan nominal yang sama?"))return;
    busy=true;try{await rpc("mj_pass_decide",{p_id:id,p_ok:ok,p_note:note.trim()});toast(ok?"Disetujui. Game terbuka untuk pelanggan.":"Ditolak. Pelanggan diminta kirim ulang.")}catch(e){toast(errMsg(e))}finally{busy=false;render()}};
  document.querySelectorAll("[data-qok]").forEach(b=>b.onclick=()=>putus(b.dataset.qok,true));
  document.querySelectorAll("[data-qno]").forEach(b=>b.onclick=()=>putus(b.dataset.qno,false))}

/* ---------- Laporan voucher (pemilik) ---------- */
/* ---------- Pelanggan (kolam/pelanggan.sql): sakelar, corong, kritik, biaya promo. Pemilik + login 2 langkah. ---------- */
let pelAtur=null,pelCorong=null,pelKritik=null,pelBiaya=null,kabarR=null,kabarK="lama",kabarL=null,promoD=null,promoEdit=null,hadiahD=null,hadiahEdit=null,antreD=null,notaD=null;
const SAKELAR=[["tahu_dari_aktif","Tanya asal member","Sesudah daftar: tahu Koi dari mana?"],["kritik_aktif","Kritik dan saran","Muncul sesudah klaim nota."],
  ["ulasan_aktif","Ajakan ulasan Google","Mulai kunjungan kedua, sekali per orang, tanpa hadiah."],["sahabat_aktif","Sahabat Kolam","Tingkat untuk yang sering mampir."],["misi_aktif","Misi mingguan","Tarikan bonus kalau datang lagi."]];
const ANGKA=[["sahabat_kunjungan","Kunjungan untuk jadi Sahabat"],["sahabat_hari","Dihitung dalam (hari)"],["sahabat_tenggang","Masa tenggang (hari)"],
  ["sahabat_tarikan","Hadiah naik Sahabat (tarikan, 0 = tanpa)"],["misi_dua_kali_tarikan","Misi datang 2x (tarikan)"],["misi_menu_baru_tarikan","Misi menu baru (tarikan)"]];
const TAHU_N={karavan:"Lewat karavan",teman:"Teman",ig:"Instagram",tiktok:"TikTok",maps:"Google Maps",lain:"Lainnya",lewati:"Dilewati",belum:"Belum menjawab",tanpa_qr:"Tanpa QR"};
const tglId=d=>new Date(d).toLocaleDateString("id-ID",{day:"numeric",month:"short"});
async function vPelanggan(){if(!ownerMfa())return head()+terkunci("Pelanggan","butuh login 2 langkah");
  try{[pelAtur,pelCorong,pelKritik]=await Promise.all([pelAtur||rpc("kk_pelanggan_atur"),pelCorong||rpc("kk_corong",{p_minggu:8}),pelKritik||rpc("kk_kritik_daftar",{p_selesai:false})])}
  catch(e){if(KoiMfa.sesiHabis(e))throw e;return head()+`<section class="card"><h2>Pelanggan</h2><p class="small muted">Jalankan kolam/pelanggan.sql di Supabase untuk membuka bagian ini.</p></section>`}
  if(owner())try{pelBiaya=pelBiaya||await rpc("kk_biaya_promo")}catch(e){pelBiaya=null}
  if(owner())try{promoD=promoD||await rpc("kk_promo_daftar")}catch(e){promoD=null}
  if(owner())try{antreD=antreD||Object.fromEntries((await q(sb.from("kk_program").select("key,value").in("key",["antrean_online","antrean_online_menit"]))).map(x=>[x.key,x.value]))}catch(e){antreD=null}
  if(owner())try{notaD=notaD||Object.fromEntries((await q(sb.from("kk_program").select("key,value").in("key",NOTA_ISI.map(x=>x[0])))).map(x=>[x.key,x.value]))}catch(e){notaD=null}
  if(owner())try{hadiahD=hadiahD||await q(sb.from("kk_rewards").select("points,name,detail").order("points"))}catch(e){hadiahD=null}
  try{kabarR=kabarR||await rpc("kk_kabar_ringkas");kabarL=kabarL||await rpc("kk_kabar_kelompok",{p_kelompok:kabarK})}catch(e){kabarR=null;kabarL=null}
  const P=pelAtur.program||{},W=pelCorong.minggu||[],mx=Math.max(1,...W.map(w=>w.nota));
  const daftarAsal=(o)=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div class="row"><span>${esc(TAHU_N[k]||k)}</span><b>${n}</b></div>`).join("")||`<p class="small muted">Belum ada member baru 30 hari ini.</p>`;
  return head()+`<section class="card"><h2>Sakelar pelanggan</h2>
  ${SAKELAR.map(([k,n,s])=>lampu("pl-"+k,n,s,P[k],`data-pl-sakelar="${k}"`)).join("")}
  <details class="lipat"><summary>Atur angka Sahabat dan misi</summary><div style="display:grid;gap:12px;margin-top:10px"><div class="grid2">${ANGKA.map(([k,n])=>`<label for="pl-${k}">${esc(n)}<input id="pl-${k}" class="txt" inputmode="numeric" data-pl-angka="${k}" value="${esc(P[k]??"")}"></label>`).join("")}</div>
  <button type="button" class="btn" id="pl-simpan">Simpan angka</button></div></details>
  <label for="pl-url">Link ulasan Google Maps<input id="pl-url" class="txt" style="text-transform:none" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://g.page/r/.../review" value="${esc(pelAtur.ulasan_url||"")}"></label>
  ${tanya("Tanpa link ini, ajakan ulasan tidak tampil.","Ambil dari Google Business Profile, tombol \"Minta ulasan\", lalu tempel di sini.")}
  <button type="button" class="btn ghost" id="pl-url-simpan">Simpan link ulasan</button></section>
  ${vAntreOnline()}${vNotaIsi()}
  <section class="card"><h2>Corong mingguan</h2>${tanya("Berapa orang yang klaim, daftar, lalu balik lagi.","Nota = nota diklaim. Daftar = member baru. Balik = datang lagi dalam 14 hari. Kartu = kartu cap selesai. Minggu mulai Senin.","pelanggan-corong")}
  <table class="tiers sumber"><thead><tr><th scope="col">Minggu</th><th scope="col">Nota</th><th scope="col">Daftar</th><th scope="col">Balik</th><th scope="col">Kartu</th></tr></thead><tbody>
  ${W.map(w=>`<tr><td><b>${esc(tglId(w.senin))}</b><span class="batang" style="--p:${Math.round(w.nota/mx*100)}%" aria-hidden="true"></span></td><td>${w.nota}</td><td>${w.daftar}</td><td>${w.balik}</td><td>${w.kartu}</td></tr>`).join("")}</tbody></table>
  <div class="grid2"><div><h3>QR asal daftar (30 hari)</h3>${daftarAsal(pelCorong.daftar_dari)}</div><div><h3>Tahu dari mana (30 hari)</h3>${daftarAsal(pelCorong.tahu_dari)}</div></div></section>
  <section class="card"><div class="row"><h2>Kritik & saran</h2><span class="small muted">${pelKritik.length} belum selesai</span></div>
  ${pelKritik.length?pelKritik.map(k=>`<div class="kritik${k.bintang<=2?" buruk":""}"><div class="row"><b>${"★".repeat(k.bintang)}${"☆".repeat(5-k.bintang)}</b><span class="small muted">${esc(k.nama)} · ${esc(k.nota)} · ${esc(tglId(k.at))}</span></div>
    ${k.isi?`<p style="margin:4px 0">${esc(k.isi)}</p>`:`<p class="small muted" style="margin:4px 0">(tanpa tulisan)</p>`}<button type="button" class="btn sm ghost" data-kritik-beres="${k.id}">Tandai selesai</button></div>`).join("")
    :`<p class="small muted">Belum ada kritik baru.</p>`}</section>
  ${owner()?vHadiahAtur():""}${owner()?vMesinPromo():""}${vKabar()}${owner()?vBiayaPromo():""}`}
const JENIS_P={rupiah:"Potongan Rp",persen:"Diskon %",produk:"Produk gratis / khusus",tarikan:"Tarikan koi",poin:"Poin"};
const SASARAN_P={semua:"Semua pembeli",baru:"Member baru (30 hari)",sahabat:"Sahabat Kolam",ultah:"Ulang tahun (±7 hari)",kelompok:"Harga kelompok (sakelar mati)"};
const HARI_A=["Sen","Sel","Rab","Kam","Jum","Sab","Min"];
function ringkasPromo(p){return [p.hari&&p.hari.length?p.hari.map(h=>HARI_A[h-1]).join(","):"tiap hari",p.jam_dari!=null&&p.jam_sampai!=null?`${p.jam_dari}–${p.jam_sampai}`:"",
  p.kelipatan?`tiap ${rp(p.kelipatan)}`:p.min_belanja?`min ${rp(p.min_belanja)}`:"",p.kode?`kode ${p.kode}`:"",SASARAN_P[p.sasaran]||p.sasaran].filter(Boolean).join(" · ")}
function vMesinPromo(){const D=promoD;if(!D)return `<section class="card"><h2>Mesin promo</h2><p class="small muted">Jalankan kolam/promo.sql di Supabase untuk membuka bagian ini.</p></section>`;
  const e=promoEdit||{},v=k=>esc(e[k]??"");
  return `<section class="card"><h2>Mesin promo</h2>
  ${lampu("promo-mesin","Mesin promo","Tiap promo tetap punya sakelar sendiri.",D.mesin)}
  ${tanya("Berhenti sendiri kalau kuota atau anggaran habis.","Promo yang menyala terpasang otomatis di Kasir.")}
  <div class="row"><span class="small muted">Biaya promo bulan ini</span><b>${rp(D.biaya_bulan)} dari ${D.anggaran?rp(D.anggaran):"anggaran belum diisi"}</b></div>
  ${(D.promo||[]).map(p=>`<div class="row kabar-baris"><span><b>${esc(p.nama)}</b> · ${esc(JENIS_P[p.hadiah_jenis])} ${p.hadiah_jenis==="produk"?esc(p.hadiah_produk):p.hadiah_nilai}<br><span class="small muted">${esc(ringkasPromo(p))} · terpakai ${p.terpakai}/${p.kuota_bulan} bulan ini${p.biaya_per_pakai?` · biaya ${rp(p.biaya_per_pakai)}/pakai`:""}</span></span>
    <span class="row" style="gap:6px"><label class="row" style="gap:6px"><input type="checkbox" data-promo-aktif="${p.id}"${p.aktif?" checked":""}><span class="small">Nyala</span></label><button type="button" class="btn sm ghost" data-promo-ubah="${p.id}">Ubah</button></span></div>`).join("")||`<p class="small muted">Belum ada promo.</p>`}
  <details${promoEdit?" open":""}><summary class="btn ghost" style="display:grid;place-items:center">${e.id?"Ubah promo":"Tambah promo"}</summary>
  <div style="display:grid;gap:10px;margin-top:10px">
  <label for="pm-nama">Nama promo<input id="pm-nama" class="txt" maxlength="60" value="${v("nama")}" placeholder="mis. Sore Santai"></label>
  <div class="grid2"><label for="pm-jenis">Hadiah<select id="pm-jenis">${Object.entries(JENIS_P).map(([k,n])=>`<option value="${k}"${e.hadiah_jenis===k?" selected":""}>${n}</option>`).join("")}</select></label>
  <label for="pm-nilai">Nilai (Rp / % / jumlah)<input id="pm-nilai" class="txt" inputmode="numeric" value="${v("hadiah_nilai")}"></label></div>
  <label for="pm-produk">Produk (kalau hadiah produk)<input id="pm-produk" class="txt" maxlength="80" value="${v("hadiah_produk")}" placeholder="mis. Es teh SIZE L harga SIZE M"></label>
  <fieldset class="row" style="flex-wrap:wrap;gap:8px;border:0;padding:0"><legend class="small">Hari (kosong = tiap hari)</legend>${HARI_A.map((h,i)=>`<label class="row" style="gap:4px"><input type="checkbox" data-pm-hari="${i+1}"${(e.hari||[]).includes(i+1)?" checked":""}>${h}</label>`).join("")}</fieldset>
  <div class="grid2"><label for="pm-jd">Jam mulai (0–23, kosong = sepanjang hari)<input id="pm-jd" class="txt" inputmode="numeric" value="${v("jam_dari")}"></label>
  <label for="pm-js">Jam selesai (1–24)<input id="pm-js" class="txt" inputmode="numeric" value="${v("jam_sampai")}"></label>
  <label for="pm-min">Minimum belanja (Rp)<input id="pm-min" class="txt" inputmode="numeric" value="${v("min_belanja")}"></label>
  <label for="pm-kel">Kelipatan (Rp, hadiah dikali)<input id="pm-kel" class="txt" inputmode="numeric" value="${v("kelipatan")}"></label>
  <label for="pm-kode">Kode (kosong = otomatis)<input id="pm-kode" class="txt" style="text-transform:uppercase" maxlength="16" value="${v("kode")}"></label>
  <label for="pm-sas">Untuk<select id="pm-sas">${Object.entries(SASARAN_P).map(([k,n])=>`<option value="${k}"${(e.sasaran||"semua")===k?" selected":""}>${n}</option>`).join("")}</select></label>
  <label for="pm-kuota">Kuota per bulan<input id="pm-kuota" class="txt" inputmode="numeric" value="${v("kuota_bulan")}"></label>
  <label for="pm-pm">Maks per member per bulan<input id="pm-pm" class="txt" inputmode="numeric" value="${e.per_member_bulan??1}"></label>
  <label for="pm-maks">Maks potongan (Rp, opsional)<input id="pm-maks" class="txt" inputmode="numeric" value="${v("maks_diskon")}"></label>
  <label for="pm-biaya">Biaya per pakai (Rp, hanya pemilik)<input id="pm-biaya" class="txt" inputmode="numeric" value="${v("biaya_per_pakai")}"></label></div>
  <label class="row" for="pm-aktif" style="justify-content:flex-start;gap:10px"><input id="pm-aktif" type="checkbox"${e.aktif?" checked":""}><span>Langsung nyala</span></label>
  <div class="row" style="gap:8px"><button type="button" class="btn" id="pm-simpan">Simpan promo</button>${e.id?`<button type="button" class="btn ghost" id="pm-batal">Batal ubah</button>`:""}</div></div></details></section>`}
function bindMesinPromo(){const ulang=async()=>{promoD=null;await render()};const D=promoD;if(!D)return;
  const m=$("promo-mesin");if(m)m.onchange=async()=>{try{await rpc("kk_promo_set",{p_key:"promo_aktif",p_value:m.checked?1:0});toast(m.checked?"Mesin promo nyala.":"Mesin promo mati.")}catch(e){m.checked=!m.checked;toast(errMsg(e))}};
  const byId=id=>(D.promo||[]).find(p=>String(p.id)===String(id));
  document.querySelectorAll("[data-promo-aktif]").forEach(c=>c.onchange=async()=>{try{await rpc("kk_promo_simpan",{p:{...byId(c.dataset.promoAktif),aktif:c.checked}});await ulang()}catch(e){c.checked=!c.checked;toast(errMsg(e))}});
  document.querySelectorAll("[data-promo-ubah]").forEach(b=>b.onclick=()=>{promoEdit={...byId(b.dataset.promoUbah)};render()});
  const bt=$("pm-batal");if(bt)bt.onclick=()=>{promoEdit=null;render()};
  const s=$("pm-simpan");if(s)s.onclick=e=>G.sibuk(e.currentTarget,async()=>{const n=id=>$(id).value.replace(/\D/g,"");
    const p={id:promoEdit&&promoEdit.id||"",nama:$("pm-nama").value,hadiah_jenis:$("pm-jenis").value,hadiah_nilai:n("pm-nilai"),hadiah_produk:$("pm-produk").value,
      hari:[...document.querySelectorAll("[data-pm-hari]:checked")].map(x=>+x.dataset.pmHari),jam_dari:n("pm-jd"),jam_sampai:n("pm-js"),min_belanja:n("pm-min"),kelipatan:n("pm-kel"),
      kode:$("pm-kode").value,sasaran:$("pm-sas").value,kuota_bulan:n("pm-kuota"),per_member_bulan:n("pm-pm"),maks_diskon:n("pm-maks"),biaya_per_pakai:n("pm-biaya"),aktif:$("pm-aktif").checked};
    if(!p.nama.trim())return toast("Nama promo belum diisi.");if(!+p.kuota_bulan)toast("Kuota per bulan 0: promo belum akan berlaku.");
    try{await rpc("kk_promo_simpan",{p});promoEdit=null;toast("Promo tersimpan.");await ulang()}catch(x){toast(errMsg(x))}})}
/* ---------- Hadiah tukar poin (kk_rewards), pemilik isi sendiri: kolam/hadiah-atur.sql ---------- */
function vHadiahAtur(){const D=hadiahD;if(!D)return "";const e=hadiahEdit;
  const form=`<div style="display:grid;gap:10px;margin-top:10px">
  <label for="hd-nama">Nama hadiah<input id="hd-nama" class="txt" style="text-transform:none" maxlength="60" value="${esc(e&&e.name||"")}" placeholder="mis. Paket Teman Tarik"></label>
  <label for="hd-isi">Isi hadiah (yang dilihat pelanggan)<input id="hd-isi" class="txt" style="text-transform:none" maxlength="160" value="${esc(e&&e.detail||"")}" placeholder="mis. 2 minuman SIZE M + 1 roti"></label>
  <label for="hd-poin">Harga dalam poin<input id="hd-poin" class="txt" inputmode="numeric" value="${esc(e&&e.points||"")}"></label>
  <div class="row" style="gap:8px"><button type="button" class="btn" id="hd-simpan">${e&&e.points?"Simpan perubahan":"Tambah hadiah"}</button>${e&&e.points?`<button type="button" class="btn ghost" id="hd-batal">Batal ubah</button>`:""}</div></div>`;
  return `<section class="card"><h2>Hadiah tukar poin</h2>
  ${tanya("Tiap hadiah itu biaya. Hitung HPP dan kuotanya dulu.","Daftar ini tampil di tab Tukar Kolam Koi. Voucher yang sudah ditukar tidak ikut berubah.","pelanggan-tukar")}
  <div class="list">${D.map(r=>`<div class="row kabar-baris"><span><b>${esc(r.name)}</b> · ${r.points} poin<br><span class="small muted">${esc(r.detail)}</span></span>
    <span class="row" style="gap:6px"><button type="button" class="btn sm ghost" data-hd-ubah="${r.points}">Ubah</button><button type="button" class="btn sm ghost" data-hd-hapus="${r.points}" aria-label="Hapus hadiah ${esc(r.name)}">Hapus</button></span></div>`).join("")||`<p class="small muted">Belum ada hadiah.</p>`}</div>
  <details${e?" open":""}><summary class="btn ghost" style="display:grid;place-items:center">${e&&e.points?"Ubah hadiah":"Tambah hadiah"}</summary>${form}</details></section>`}
function bindHadiahAtur(){if(!hadiahD)return;const ulang=async()=>{hadiahD=null;await render()};
  const pesan=x=>/kk_hadiah_|function|schema cache/i.test(String(x&&x.message))?"Alat hadiah belum dipasang. Jalankan kolam/hadiah-atur.sql di Supabase.":errMsg(x);
  document.querySelectorAll("[data-hd-ubah]").forEach(b=>b.onclick=()=>{hadiahEdit={...hadiahD.find(r=>String(r.points)===b.dataset.hdUbah)};render()});
  document.querySelectorAll("[data-hd-hapus]").forEach(b=>b.onclick=e=>{const r=hadiahD.find(x=>String(x.points)===b.dataset.hdHapus);if(!r||!confirm(`Hapus hadiah "${r.name}" (${r.points} poin)? Voucher yang sudah ditukar tetap berlaku.`))return;
    G.sibuk(e.currentTarget,async()=>{try{await rpc("kk_hadiah_hapus",{p_poin:r.points});hadiahEdit=null;toast("Hadiah dihapus.");await ulang()}catch(x){toast(pesan(x))}})});
  const bt=$("hd-batal");if(bt)bt.onclick=()=>{hadiahEdit=null;render()};
  const s=$("hd-simpan");if(s)s.onclick=e=>G.sibuk(e.currentTarget,async()=>{const poin=+$("hd-poin").value.replace(/\D/g,""),nama=$("hd-nama").value.trim(),isi=$("hd-isi").value.trim();
    if(nama.length<2)return toast("Nama hadiah belum diisi.");if(!poin)return toast("Harga poin diisi angka.");
    try{await rpc("kk_hadiah_simpan",{p_lama:hadiahEdit&&hadiahEdit.points||null,p_poin:poin,p_nama:nama,p_isi:isi});hadiahEdit=null;toast("Hadiah tersimpan.");await ulang()}catch(x){toast(pesan(x))}})}
const KABAR_K={lama:"Lama tidak datang (14-60 hari)",cap_hampir:"Kartu cap tinggal sedikit",hadiah:"Hadiah belum diambil",sahabat:"Sahabat Kolam"};
const KABAR_PESAN={lama:n=>`Halo ${n}, sudah lama nggak mampir ke karavan Tjap Dua Koi. Kartu capmu masih nunggu. Kalau lewat, mampir ya.`,
  cap_hampir:(n,s)=>`Halo ${n}, kartu cap Kolam Koi kamu tinggal ${s} cap lagi buat dapat hadiah. Ditunggu di karavan Tjap Dua Koi.`,
  hadiah:n=>`Halo ${n}, ada hadiah Kolam Koi yang belum kamu ambil. Buka Kolam Koi dan tunjukkan voucher-nya ke kru waktu mampir ke karavan Tjap Dua Koi.`,
  sahabat:n=>`Halo ${n}, makasih sudah sering mampir ke Tjap Dua Koi. Kamu sekarang Sahabat Kolam.`};
const KABAR_KAKI="\n\nBalas STOP kalau tidak mau dikabari lagi.";
function vKabar(){const R=kabarR;if(!R)return `<section class="card"><h2>Kirim kabar</h2><p class="small muted">Jalankan kolam/kabar.sql di Supabase untuk membuka bagian ini.</p></section>`;
  return `<section class="card"><h2>Kirim kabar lewat WA</h2>
  ${lampu("kabar-aktif","Tanya izin kabar","Muncul sesudah klaim nota pertama.",R.aktif)}
  <div class="stats"><div class="stat"><b>${R.setuju}</b><span>setuju</span></div><div class="stat"><b>${R.menolak}</b><span>menolak</span></div><div class="stat"><b>${R.belum}</b><span>belum ditanya</span></div></div>
  ${tanya("Hanya yang setuju, paling banyak 2 kabar per 7 hari.","Pesannya sudah terisi di WA dan boleh diubah sebelum dikirim. Kalau member membalas STOP, tekan \"Balas STOP\" supaya tidak muncul lagi.","pelanggan-kabar")}
  <div class="seg kelompok" role="group" aria-label="Kelompok">${Object.entries(KABAR_K).map(([k,n])=>`<button type="button" data-kabar-k="${k}" aria-pressed="${k===kabarK}">${esc(n)} (${(R.kelompok||{})[k]||0})</button>`).join("")}</div>
  ${(kabarL||[]).length?(kabarL||[]).map(x=>{const t=encodeURIComponent(KABAR_PESAN[kabarK](x.nama,x.sisa)+KABAR_KAKI);
    return `<div class="row kabar-baris"><span><b>${esc(x.nama)}</b> <span class="small muted">${esc(hp(x.phone))}</span></span><span class="row" style="gap:6px">
      <a class="btn sm" href="https://wa.me/${esc(x.phone)}?text=${t}" target="_blank" rel="noopener noreferrer" data-kabar-kirim="${esc(x.id)}">Kirim WA</a>
      <button type="button" class="btn sm ghost" data-kabar-stop="${esc(x.id)}">Balas STOP</button></span></div>`}).join("")
    :`<p class="small muted">Belum ada yang bisa dikabari di kelompok ini.</p>`}</section>`}
function bindKabar(){const ulang=async()=>{kabarR=null;kabarL=null;await render()};
  const a=$("kabar-aktif");if(a)a.onchange=async()=>{try{await rpc("kk_kabar_aktif_set",{p_value:a.checked?1:0});toast(a.checked?"Dinyalakan.":"Dimatikan.");kabarR=null}catch(e){a.checked=!a.checked;toast(errMsg(e))}};
  document.querySelectorAll("[data-kabar-k]").forEach(b=>b.onclick=()=>{kabarK=b.dataset.kabarK;kabarL=null;render()});
  document.querySelectorAll("[data-kabar-kirim]").forEach(l=>l.onclick=()=>{rpc("kk_kabar_catat",{p_member:l.dataset.kabarKirim,p_kelompok:kabarK}).then(()=>setTimeout(ulang,800)).catch(e=>toast(errMsg(e)))});
  document.querySelectorAll("[data-kabar-stop]").forEach(b=>b.onclick=e=>G.sibuk(e.currentTarget,async()=>{if(!confirm("Cabut izin kabar member ini?"))return;try{await rpc("kk_kabar_cabut",{p_member:b.dataset.kabarStop});toast("Izin dicabut.");await ulang()}catch(x){toast(errMsg(x))}}))}
function vBiayaPromo(){const B=pelBiaya;if(!B)return `<section class="card"><h2>Biaya promo bulan ini</h2><p class="small muted">Belum termuat.</p></section>`;
  const pc=B.persen==null?null:Number(B.persen);
  return `<section class="card"><h2>Biaya promo bulan ini</h2>${tanya("Voucher terpakai dikali biaya yang kamu isi.","Hanya kamu yang melihat angka di kartu ini.")}
  <div class="stats uang"><div class="stat"><b>${rp(B.total)}</b><span>terpakai</span></div><div class="stat"><b>${B.anggaran?rp(B.anggaran):"-"}</b><span>anggaran</span></div><div class="stat"><b>${pc==null?"-":pc+"%"}</b><span>dari anggaran</span></div></div>
  ${pc!=null&&pc>=80?`<p class="err small" role="alert">${pc>=100?"Anggaran bulan ini sudah habis.":"Sudah lewat 80% anggaran."} Pertimbangkan mematikan sebagian promo.</p>`:""}
  <table class="tiers sumber"><thead><tr><th scope="col">Hadiah</th><th scope="col">Dipakai</th><th scope="col">Biaya per voucher (Rp)</th></tr></thead><tbody>
  ${(B.baris||[]).map((r,i)=>`<tr><td>${esc(r.item)}</td><td>${r.dipakai}</td><td><input class="txt" style="max-width:110px" inputmode="numeric" aria-label="Biaya ${esc(r.item)}" data-biaya-item="${esc(r.item)}" value="${r.biaya??""}"></td></tr>`).join("")}</tbody></table>
  <label for="pl-anggaran">Anggaran promo per bulan (Rp)<input id="pl-anggaran" class="txt" inputmode="numeric" value="${B.anggaran||""}"></label>
  <button type="button" class="btn" id="pl-biaya-simpan">Simpan biaya &amp; anggaran</button></section>`}
// Status antrean di kartu pesanan /menu (kasir/antrean-online.sql). Belum dipasang = bagian ini tidak tampil.
/* Isi halaman nota (kasir/nota-isi.sql). Belum terpasang = kartunya tidak tampil. */
const NOTA_ISI=[["nota_antrean_aktif","Nomor antrean dan ajakan","Sakelar induk. Mati = ajakan di bawahnya ikut hilang."],["nota_booth_aktif","Ajakan iPadBooth","Selama menunggu, hilang kalau booth ditutup."],
  ["nota_ulasan_aktif","Ulasan Google","Sesudah kartu ditarik, sekali per orang. Butuh link ulasan."],["nota_story_aktif","Kartu Story","Syarat dan hadiah ikut Bonus posting."],
  ["nota_lagi_aktif","Pesan ini lagi","Tampil di hari lain."],["nota_ramai_aktif","Pesan untuk ramai-ramai","Tampil di hari lain, menuju WA toko."],["nota_salah_aktif","Pesanan salah? Chat kami","Tidak ikut sakelar induk."]];
function vNotaIsi(){if(!owner()||!notaD||!("nota_antrean_aktif" in notaD))return "";
  return `<section class="card" id="nota-isi"><h2>Isi nota</h2><p class="small muted">Yang dilihat pembeli saat membuka notanya.</p>
  ${NOTA_ISI.map(([k,n,s])=>lampu("ni-"+k,esc(n),esc(s),notaD[k],`data-nota-isi="${k}"`)).join("")}
  <p class="small" id="ni-link"${notaD.nota_ulasan_aktif&&!pelAtur.ulasan_url?"":" hidden"}>Link ulasan masih kosong. Isi di kotak paling atas, baru ajakannya tampil.</p></section>`}
function vAntreOnline(){if(!owner()||!antreD||!("antrean_online" in antreD))return "";
  return `<section class="card" id="antre-online"><h2>Antrean pesanan online</h2>${tanya("Nyalakan kalau kru rutin menekan SIAP dan DIAMBIL.","Pemesan lewat koi.dkandco.id/menu melihat nomor antrean, jumlah pesanan di depannya, lalu \"Siap diambil\", mengikuti dua tombol itu di Kasir.","pelanggan-antre")}
  <label class="row" for="ao-aktif" style="justify-content:flex-start;gap:10px"><input id="ao-aktif" type="checkbox"${antreD.antrean_online?" checked":""}><span>Tampilkan status antrean ke pemesan online</span></label>
  <label for="ao-menit">Dianggap lupa ditandai sesudah (menit)<input id="ao-menit" class="txt" inputmode="numeric" value="${esc(antreD.antrean_online_menit)}"></label>
  <button type="button" class="btn" id="ao-simpan">Simpan antrean</button></section>`}
function bindPelanggan(){{const s=$("ao-simpan");if(s)s.onclick=e=>G.sibuk(e.currentTarget,async()=>{const m=$("ao-menit").value.trim();
    if(!/^\d+$/.test(m)||+m<5||+m>120){$("ao-menit").focus();return toast("Isi 5 sampai 120 menit.")}
    try{const a=$("ao-aktif").checked;await rpc("pos_antrean_online_set",{p_aktif:a,p_menit:+m});antreD={antrean_online:a?1:0,antrean_online_menit:+m};toast(a?"Tersimpan. Status antrean tampil.":"Tersimpan. Status antrean mati.")}catch(x){toast(errMsg(x))}})}
  document.querySelectorAll("[data-nota-isi]").forEach(c=>c.onchange=async()=>{const k=c.dataset.notaIsi;c.disabled=true;
    try{await rpc("pos_nota_isi_set",{p_kunci:k,p_nyala:c.checked});notaD[k]=c.checked?1:0;$("ni-link").hidden=!(notaD.nota_ulasan_aktif&&!pelAtur.ulasan_url);toast(c.checked?"Dinyalakan.":"Dimatikan.")}
    catch(e){c.checked=!c.checked;toast(errMsg(e))}finally{c.disabled=false}});
  bindKabar();bindMesinPromo();bindHadiahAtur();const ulang=async()=>{pelAtur=pelCorong=pelKritik=pelBiaya=null;await render()};
  const angka=v=>{const t=String(v).replace(/\D/g,"");return t===""?NaN:+t};
  document.querySelectorAll("[data-pl-sakelar]").forEach(c=>c.onchange=async()=>{try{await rpc("kk_pelanggan_set",{p_key:c.dataset.plSakelar,p_value:c.checked?1:0});(pelAtur.program=pelAtur.program||{})[c.dataset.plSakelar]=c.checked?1:0;toast(c.checked?"Dinyalakan.":"Dimatikan.")}catch(e){c.checked=!c.checked;toast(errMsg(e))}});
  const s=$("pl-simpan");if(s)s.onclick=e=>G.sibuk(e.currentTarget,async()=>{try{for(const i of document.querySelectorAll("[data-pl-angka]")){const v=angka(i.value);if(isNaN(v))throw new Error("Isi angka saja.");
      if(v!==Number((pelAtur.program||{})[i.dataset.plAngka]))await rpc("kk_pelanggan_set",{p_key:i.dataset.plAngka,p_value:v})}toast("Tersimpan.");await ulang()}catch(x){toast(errMsg(x))}});
  const u=$("pl-url-simpan");if(u)u.onclick=e=>G.sibuk(e.currentTarget,async()=>{try{await rpc("kk_ulasan_url_set",{p_url:$("pl-url").value});toast("Link ulasan tersimpan.");await ulang()}catch(x){toast(errMsg(x))}});
  document.querySelectorAll("[data-kritik-beres]").forEach(b=>b.onclick=e=>G.sibuk(e.currentTarget,async()=>{try{await rpc("kk_kritik_selesai",{p_id:+b.dataset.kritikBeres});await ulang()}catch(x){toast(errMsg(x))}}));
  const bs=$("pl-biaya-simpan");if(bs)bs.onclick=e=>G.sibuk(e.currentTarget,async()=>{try{
      for(const i of document.querySelectorAll("[data-biaya-item]")){if(i.value.trim()==="")continue;const v=angka(i.value);if(isNaN(v))throw new Error("Biaya diisi angka saja.");await rpc("kk_biaya_promo_set",{p_item:i.dataset.biayaItem,p_biaya:v})}
      const a=$("pl-anggaran").value.trim();if(a!==""){const v=angka(a);if(isNaN(v))throw new Error("Anggaran diisi angka saja.");await rpc("kk_anggaran_promo_set",{p_rp:v})}
      toast("Tersimpan.");await ulang()}catch(x){toast(errMsg(x))}})}
/* ---------- Scan per sumber (pemilik): ?dari=cup / poster / meja ... dari kolam/sumber.sql ---------- */
let sumberData=null;
async function vSumber(){try{sumberData=sumberData||await rpc("kk_sumber_ringkas")}catch(e){return `<section class="card"><h2>Scan per sumber</h2><p class="small muted">Jalankan kolam/sumber.sql di Supabase untuk membuka hitungan ini.</p></section>`}
  const L=(sumberData||[]).filter(x=>x.h30||x.kode!=="lain"),tot=k=>L.reduce((a,x)=>a+x[k],0),max=Math.max(1,...L.map(x=>x.h30));
  return `<section class="card"><div class="row"><h2>Scan per sumber</h2><button type="button" class="btn sm ghost" id="sr">Muat ulang angka scan</button></div>
  ${tanya("Dari mana orang membuka website kita.",`Satu HP dihitung sekali sehari untuk tiap sumber, tanpa data pribadi. Link untuk dicetak: koi.dkandco.id/?dari=<i>kode</i>. Kode yang dikenal: ${(sumberData||[]).map(x=>`<code>${esc(x.kode)}</code>`).join(" ")}.`,"voucher-scan")}
  <div class="stats"><div class="stat"><b>${tot("hari_ini")}</b><span>hari ini</span></div><div class="stat"><b>${tot("h7")}</b><span>7 hari</span></div><div class="stat"><b>${tot("h30")}</b><span>30 hari</span></div></div>
  <table class="tiers sumber"><thead><tr><th scope="col">Sumber</th><th scope="col">Hari ini</th><th scope="col">7 hari</th><th scope="col">30 hari</th></tr></thead><tbody>
  ${L.map(x=>`<tr><td><b>${esc(x.nama)}</b><span class="batang" style="--p:${Math.round(x.h30/max*100)}%" aria-hidden="true"></span></td><td>${x.hari_ini}</td><td>${x.h7}</td><td><b>${x.h30}</b></td></tr>`).join("")}</tbody></table></section>`}
let lap=null,lapDay=new Date(Date.now()+8*36e5).toISOString().slice(0,10);
async function vLaporan(){try{lap=lap||await rpc("kk_voucher_report",{p_day:lapDay})}catch(e){return `<section class="card"><h2>Laporan voucher</h2><p class="small muted">Jalankan SQL terbaru di Supabase untuk membuka laporan ini.</p></section>`}
  const L=lap.dipakai||[];
  return `<section class="card"><div class="row"><h2>Laporan voucher</h2><input type="date" id="lh" value="${esc(lapDay)}" aria-label="Tanggal laporan" style="font:600 16px var(--f-body);min-height:44px;padding:6px 10px;border-radius:8px;border:1px solid var(--line)"></div>
  ${tanya("Gelas terpakai = yang dijual + voucher di sini.","Ini minuman gratis yang keluar lewat voucher. Cocokkan jumlahnya dengan stok gelas dan teh.","voucher-stok")}
  <div class="stats"><div class="stat"><b>${L.length}</b><span>voucher dipakai</span></div><div class="stat"><b>${lap.terbit}</b><span>voucher terbit</span></div><div class="stat"><b>${(lap.per_kasir||[]).length}</b><span>kasir</span></div></div>
  ${(lap.per_kasir||[]).map(k=>`<div class="row"><span>${esc(k.kasir)}</span><b>${k.jumlah}</b></div>`).join("")}
  <div class="list">${L.length?L.map(v=>`<div class="row"><div><b>${esc(v.item)}</b><div class="small muted">${jam(v.at)} · ${esc(v.kasir||"-")} · ${esc(v.member)}</div></div><div style="text-align:right"><code class="mono small">${esc(v.nota||"(tanpa nota)")}</code><div class="small muted mono">${esc(v.code)}</div></div></div>`).join(""):`<p class="small muted">Belum ada voucher dipakai di tanggal ini.</p>`}</div></section>`}

/* ---------- Bonus posting (pemilik) ---------- */
let pm=null,pres=null;
function vPosting(){if(!mfaOk())return head()+`<section class="card"><h2>Terbitkan bonus posting</h2><p class="small muted">Selesaikan verifikasi 2 langkah di atas dulu.</p></section>`;
  const N=pm&&pm.nota||[];return head()+`<section class="card"><h2>Terbitkan bonus posting</h2>${tanya("Cek postingannya di Instagram dulu, baru beri bonus.",`Pelanggan mengirim lewat WA: nomor Kolam Koi, nota belanja, dan link post atau story yang men-tag <b>@tokoteh.tjapduakoi</b>. Satu nota hanya untuk satu bonus.`,"posting-cek")}
  <p class="small muted">Nota minimal ${rp(pm&&pm.min||20000)}, paling lama ${pm&&pm.hari||3} hari, 1&nbsp;bonus per hari.${pm&&pm.booth_min?` Nota ${rp(pm.booth_min)} ke atas dapat 1 tiket foto booth Receipt juga.`:""}</p>
  <form id="pf2" style="display:grid;gap:12px"><label for="pp">Nomor HP atau email member<input id="pp" class="txt" autocapitalize="off" autocorrect="off" spellcheck="false" style="text-transform:none" placeholder="0812... atau rina@gmail.com" value="${esc(pm&&hp(pm.phone)||"")}"></label><button type="submit" class="btn">Cari</button></form>
  ${pm===false?`<p class="err small">Nomor atau email itu belum terdaftar sebagai member.</p>`:pm?`<div class="list"><div class="row"><span class="muted small">Nama</span><b>${esc(pm.nickname)}</b></div><div class="row"><span class="muted small">Bonus posting hari ini</span><b>${pm.today?`<span class="pill bad">${pres&&pres.kuota_habis?"tercatat":"sudah dapat"}</span>`:`<span class="pill ok">belum</span>`}</b></div></div>
   ${pm.today?"":N.length?`<fieldset style="border:none;padding:0;margin:0;display:grid;gap:6px"><legend class="small" style="font-weight:600;margin-bottom:4px">Pilih notanya</legend>${N.map((n,i)=>`<label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="radio" name="pn" value="${esc(n.nota)}" ${i?"":"checked"} style="width:20px;height:20px"><span><b class="mono">${esc(n.nota)}</b> · ${rp(n.total)} · ${jam(n.at)}${pm.booth_min&&n.total>=pm.booth_min?` · <b>+ foto booth Receipt</b>`:""}</span></label>`).join("")}</fieldset>
   <label for="pl">Link postingan<input id="pl" class="txt" style="text-transform:none" autocomplete="off" placeholder="https://instagram.com/..."></label>
   <p class="small" style="font-weight:600">Pelanggan memilih apa?</p><div class="pilih-bonus">${[["esteh","Voucher es teh"],["tarik","+1 tarikan kartu"]].map(([k,n])=>`<button type="button" class="btn" data-pc="${k}"><img src="../../assets/adegan/posting-${k}.svg" alt="" width="150" height="88"><span>${n}</span></button>`).join("")}</div>`
   :`<p class="small err">Belum ada nota yang bisa dipakai.</p>${tanya("Minta pelanggan memasukkan notanya di Kolam Koi dulu.","Nota yang sudah dipakai untuk bonus, lewat batas hari, atau di bawah minimal tidak muncul di sini.")}`}`:""}
  ${pres&&pres.kuota_habis?`<div class="voucher hasil"><b>${esc(pres.nickname)}: tercatat, tanpa hadiah</b><span class="small muted">Kuota bonus bulan ini habis. Kuota baru mulai tanggal 1.</span></div>`:pres?`<div class="voucher hasil"><b>${esc(pres.nickname)}: ${pres.choice==="esteh"?"voucher es teh gratis":"+1 tarikan kartu"}</b>${pres.code?`<code>${esc(pres.code)}</code><span class="small muted">Sudah masuk Hadiahku pelanggan. Balas WA-nya: tunjukkan kode ini ke kasir.</span>`:`<span class="small muted">Sudah muncul di tab Tarik pelanggan.</span>`}${pres.booth_code?`<b>+ tiket foto booth Receipt</b><code>${esc(pres.booth_code)}</code><span class="small muted">Sudah ada di tab Tukar pelanggan. Kode ini diketik di iPad booth.</span>`:""}</div>`:""}</section>`}
function bindPosting(){if(!$("pf2"))return;$("pf2").onsubmit=async e=>{e.preventDefault();pres=null;const p=kontakMember($("pp").value);if(!p)return toast("Nomor HP atau email belum benar.");
    try{pm=(await rpc("kk_posting_status",{p_phone:p}))||false}catch(err){toast(errMsg(err))}render()};
  document.querySelectorAll("[data-pc]").forEach(b=>b.onclick=async()=>{if(busy)return;const r=document.querySelector("input[name=pn]:checked");if(!r)return toast("Pilih nota belanjanya.");
    const link=($("pl").value||"").trim();if(!/instagram\.com|tiktok\.com|instagr\.am/i.test(link)&&!b.dataset.ok){b.dataset.ok=1;b.querySelector("span").textContent="Tanpa link? Ketuk lagi";return}
    busy=true;b.disabled=true;
    try{pres=await rpc("kk_posting_bonus",{p_phone:pm.kunci||pm.phone,p_choice:b.dataset.pc,p_nota:r.value,p_link:link});pm=await rpc("kk_posting_status",{p_phone:pm.kunci||pm.phone});openV=null;lap=null;toast(pres&&pres.kuota_habis?pres.pesan:"Bonus posting diterbitkan.");await refresh()}catch(err){toast(errMsg(err))}finally{busy=false;render()}})}

/* ---------- Member ---------- */
let mem=null,memPerk=null,prog=null;
// Nomor HP, nomor WA, atau email member (member Google/email tidak punya nomor login)
function kontakMember(v){const s=String(v||"").trim().toLowerCase();return /^[^@\s]+@[^@\s]+\.[a-z]{2,24}$/.test(s)?s:normPhone(s)}
function normPhone(v){let d=String(v||"").replace(/\D/g,"");if(d.startsWith("0"))d="62"+d.slice(1);else if(d.startsWith("8"))d="62"+d;return /^62\d{8,13}$/.test(d)?d:null}
async function vMember(){return head()+`<section class="card"><h2>Cari member</h2><form id="mf" style="display:grid;gap:12px"><label for="mp">Nomor HP atau email<input id="mp" class="txt" autocapitalize="off" autocorrect="off" spellcheck="false" style="text-transform:none" placeholder="0812... atau rina@gmail.com" value="${esc(mem&&hp(mem.phone)||"")}"></label><button type="submit" class="btn">Cari</button></form>
  ${mem===false?`<p class="err small">Nomor atau email itu belum terdaftar sebagai member.</p>`:mem?`<div class="list"><div class="row"><span class="muted small">Nama</span><b>${esc(mem.nickname)}</b></div>${mem.kontak?`<div class="row"><span class="muted small">Kontak</span><b>${esc(mem.kontak)}</b></div>`:""}<div class="row"><span class="muted small">Transaksi</span><b>${mem.trx} · ${rp(mem.spent)}</b></div><div class="row"><span class="muted small">Saldo poin</span><b>${mem.bank}</b></div><div class="row"><span class="muted small">Kode ajak</span><b class="mono">${esc(mem.ref_code||"-")}</b></div><div class="row"><span class="muted small">Diajak oleh</span><b>${mem.referred_by?(mem.ref_done_at?"sudah dapat es teh":"belum belanja min."):"-"}</b></div>${mem.bonus_pulls?`<div class="row"><span class="muted small">Tarikan bonus</span><b>${mem.bonus_pulls}</b></div>`:""}<div class="row"><span class="muted small">Daftar</span><b>${jam(mem.created_at)}</b></div></div>
   ${!mem.phone?`<p class="small muted">Member ini masuk pakai email atau Google, jadi tidak memakai PIN.</p>`:kolam()&&mfaOk()?`<form id="pf" style="display:grid;gap:10px;margin-top:6px"><label for="np">PIN baru (6 angka) · beri tahu pelanggan lewat WA<input id="np" class="txt" inputmode="numeric" maxlength="6" placeholder="••••••"></label><button type="submit" class="btn ghost">Reset PIN</button></form>`:`<p class="small muted">${kolam()?"Reset PIN butuh verifikasi 2 langkah (lihat bagian atas halaman).":"Reset PIN hanya bisa dilakukan pemilik."}</p>`}${vPerkMember()}`:""}</section>${await vUltahMinggu()}${await vProgram()}`}
function bindMember(){$("mf").onsubmit=async e=>{e.preventDefault();const p=kontakMember($("mp").value);if(!p)return toast("Nomor HP atau email belum benar.");try{const r=await rpc("kk_member_lookup",{p_phone:p});mem=r||false;memPerk=mem?await rpc("kk_perk_status",{p_phone:mem.kunci||p}).catch(()=>null):null}catch(err){toast(errMsg(err))}render()};
  const up=$("perk-pakai");if(up)up.onclick=()=>{if(!up.dataset.ok){up.dataset.ok=1;up.textContent="Yakin? Ketuk lagi";return}
    G.sibuk(up,(async()=>{try{await rpc("kk_perk_pakai",{p_phone:mem.kunci||mem.phone});G.getar("sukses");toast("Upsize gratis dicatat untuk "+mem.nickname+".");memPerk=await rpc("kk_perk_status",{p_phone:mem.kunci||mem.phone})}catch(err){toast(errMsg(err))}render()})())};
  document.querySelectorAll("[data-perk-pakai]").forEach(b=>b.onclick=()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin? Ketuk lagi";return}
    const k=mem.kunci||mem.phone;G.sibuk(b,(async()=>{try{await rpc("kk_perk_pakai",{p_phone:k,p_nota:null,p_perk:Number(b.dataset.perkPakai)});G.getar("sukses");toast("Perk dicatat untuk "+mem.nickname+".");memPerk=await rpc("kk_perk_status",{p_phone:k})}catch(err){toast(errMsg(err))}render()})())});
  if(window.PerkAdmin)PerkAdmin.ikat($("app"),{rpc,galat:errMsg,toast,segarkan:async()=>{G.getar("sukses");await render()}});
  const ps=$("prog-simpan");if(ps)ps.onclick=()=>G.sibuk(ps,simpanProgram());
  const pf=$("pf");if(pf)pf.onsubmit=async e=>{e.preventDefault();const pin=$("np").value.trim();if(!/^\d{6}$/.test(pin))return toast("PIN harus 6 angka.");try{await rpc("kk_reset_pin",{p_phone:mem.phone,p_pin:pin});toast("PIN direset. Kirim PIN baru ke pelanggan lewat WA.");$("np").value=""}catch(err){toast(errMsg(err))}}}

/* ---------- Perk mingguan & Paket Sambutan (kolam/sambutan.sql) ---------- */
const HARI=["","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
const JENIS=[["","Tanpa perk"],["upsize","Upsize gratis (kasir menandai)"],["poin_ganda","Poin ganda (otomatis saat klaim nota)"],["tarikan_ekstra","Tarikan ekstra (otomatis saat klaim nota)"]];
// Kasir: perk hari ini untuk member yang dicari. Yang diberi kasir ditandai di sini; yang lain otomatis.
function vPerkMember(){const P=memPerk;if(!P)return "";
  if(Array.isArray(P.perks))return P.perks.length?`<div class="perk-kasir"><p class="small"><b>Perk hari ini</b></p>${P.perks.map(x=>`<div class="perk-satu"><p><b>${esc(x.judul)}</b><br><span class="small muted">${esc(x.detail)}</span></p>${x.dipakai?`<p class="pill ok">Sudah dipakai${x.dipakai_at?" "+jam(x.dipakai_at):""}</p>`:x.habis?`<p class="pill">Habis bulan ini</p>`:x.otomatis?`<p class="small muted">Otomatis saat nota diklaim.</p>`:`<button type="button" class="btn gold" data-perk-pakai="${esc(x.id)}">Tandai sudah diberi</button>`}</div>`).join("")}</div>`:`<p class="small muted">Hari ini tidak ada perk member.</p>`;
  if(!P.perk)return `<p class="small muted">Hari ini tidak ada perk member.</p>`;
  const kepala=`<div class="perk-kasir"><p class="small"><b>Perk hari ini: ${esc(P.perk.judul)}</b><br><span class="muted">${esc(P.perk.detail)}</span></p>`;
  if(P.dipakai)return kepala+`<p class="pill ok" style="justify-self:start">Sudah dipakai ${jam(P.dipakai_at)}</p></div>`;
  if(P.otomatis)return kepala+`<p class="small muted">Otomatis saat ${esc(P.nickname)} mengklaim nota hari ini.</p></div>`;
  return kepala+`<button type="button" class="btn gold" id="perk-pakai">Tandai upsize gratis dipakai</button></div>`}
// Pemilik + 2 langkah: member yang ulang tahun 7 hari ke depan (atau masih dalam jendela hadiah) + teks WA siap kirim.
// WhatsApp dibuka manual per orang; tidak ada pengiriman otomatis.
async function vUltahMinggu(){if(!owner()||!mfaOk())return "";let L;
  try{L=await rpc("kk_ultah_minggu")}catch(e){if(KoiMfa.sesiHabis(e))throw e;return ""} // kolam/ultah.sql belum dijalankan
  const tg=d=>new Date(d+"T00:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"long"});
  const teks=x=>`Halo ${x.nickname}! Sebentar lagi ulang tahunmu (${tg(x.hari)}). Ada hadiah ulang tahun dari Toko Teh Tjap Dua Koi di Kolam Koi, bisa diambil sampai ${tg(x.sampai)}: buka koi.dkandco.id/kolam lalu tab Tarik. Selamat ulang tahun!`;
  return `<section class="card"><h2>Ulang tahun minggu ini (${L.length})</h2>${L.length?`<div class="list">${L.map(x=>`<div class="row"><div><b>${esc(x.nickname)}</b>
    <div class="small muted">${tg(x.hari)} · ${x.diambil?"hadiah sudah diambil":x.syarat?"hadiah belum diambil":"belum memenuhi syarat (belanja / 30 hari)"}</div></div>
    ${x.diambil||!x.syarat||!x.phone?"":`<a class="btn sm ghost" href="https://wa.me/${esc(x.phone)}?text=${encodeURIComponent(teks(x))}" target="_blank" rel="noopener" aria-label="Kirim ucapan WhatsApp ke ${esc(x.nickname)}">WhatsApp</a>`}</div>`).join("")}</div>`
    :`<p class="small muted">Tidak ada dalam 7 hari ke depan.</p>`}</section>`}
// Pemilik + 2 langkah: angka Paket Sambutan dan perk tiap hari. Semua angka di sini draf sampai pemilik menyimpan.
async function vProgram(){if(!owner()||!mfaOk())return "";
  try{const [g,pk]=await Promise.all([q(sb.from("kk_program").select("key,value").in("key",["sambutan_poin","sambutan_tarikan","sambutan_kartu","sambutan_sampai","ultah_tarikan","ultah_voucher"])),
      q(sb.from("kk_perk").select("hari,jenis,judul,detail,aktif").order("hari"))]);
    // nama hadiah ulang tahun (kolam/ultah.sql); belum dipasang = null
    const st=await q(sb.from("kk_settings").select("ultah_hadiah").eq("id",1).maybeSingle()).catch(()=>null);
    prog={v:Object.fromEntries(g.map(x=>[x.key,x.value])),hadiah:st&&st.ultah_hadiah,perk:Object.fromEntries(pk.filter(x=>x.aktif).map(x=>[x.hari,x]))}}
  catch(e){if(KoiMfa.sesiHabis(e))throw e;return `<section class="card"><h2>Program member</h2><p class="small muted">Jalankan kolam/sambutan.sql di Supabase untuk membuka Paket Sambutan dan perk mingguan.</p></section>`}
  if(!("sambutan_poin" in prog.v))return `<section class="card"><h2>Program member</h2><p class="small muted">Jalankan kolam/sambutan.sql di Supabase untuk membuka Paket Sambutan dan perk mingguan.</p></section>`;
  const perkBaru=!!window.PerkAdmin&&await PerkAdmin.muat(rpc);
  const v=prog.v,tgl=v.sambutan_sampai>0?String(v.sambutan_sampai).replace(/(\d{4})(\d\d)(\d\d)/,"$1-$2-$3"):"";
  return `${perkBaru?PerkAdmin.html():""}<section class="card" id="program"><h2>Program member</h2>
  <h3>Paket Sambutan</h3>${tanya("Member baru langsung dapat ini, sekali saja.","Masuk otomatis begitu selesai daftar. Untuk mematikannya, kosongkan tanggal di bawah lalu simpan.","member-sambutan")}
  <ul class="smb-ringkas" aria-label="Yang didapat member baru sekarang">${v.sambutan_sampai>0?[v.sambutan_poin>0&&v.sambutan_poin+" poin",v.sambutan_tarikan>0&&v.sambutan_tarikan+" tarikan gratis",v.sambutan_kartu>0&&"Kartu Kohaku"].filter(Boolean).map(x=>`<li>${x}</li>`).join(""):"<li>Sedang mati</li>"}</ul>
  <div class="dua"><label for="pg-poin">Poin awal<input id="pg-poin" inputmode="numeric" autocomplete="off" value="${v.sambutan_poin}"></label>
  <label for="pg-tarik">Tarikan gratis<input id="pg-tarik" inputmode="numeric" autocomplete="off" value="${v.sambutan_tarikan}"></label></div>
  <label class="row" for="pg-kartu" style="justify-content:flex-start;gap:10px"><input id="pg-kartu" type="checkbox"${v.sambutan_kartu>0?" checked":""}><span>Beri kartu Kohaku</span></label>
  <label for="pg-sampai">Daftar paling lambat (kosong = mati)<input id="pg-sampai" type="date" value="${tgl}"></label>
  ${"ultah_voucher" in v?`<h3>Hadiah ulang tahun</h3>${tanya("Bisa diambil mulai 7 hari sebelum ulang tahun.","Berlaku 14 hari, sekali setahun. Untuk member yang sudah pernah belanja dan terdaftar minimal 30 hari.","member-ultah")}
  <label for="pg-ul">Tarikan gratis (0 = tidak ada)<input id="pg-ul" inputmode="numeric" autocomplete="off" value="${v.ultah_tarikan||0}"></label>
  <label class="row" for="pg-ulup" style="justify-content:flex-start;gap:10px"><input id="pg-ulup" type="checkbox"${v.ultah_voucher>0?" checked":""}><span>Beri voucher hadiah (kode TK-)</span></label>
  <label for="pg-ulnama">Nama hadiah yang dibaca member<input id="pg-ulnama" class="txt" style="text-transform:none" maxlength="60" autocomplete="off" value="${esc(prog.hadiah||"")}"></label>`:""}
  ${perkBaru?"":`<h3>Perk mingguan</h3><p class="small muted">Tampil di halaman member sebagai "Perk minggu ini". Biaya upsize: cek di file HPP pribadimu.</p>
  ${[1,2,3,4,5,6,7].map(h=>{const x=prog.perk[h]||{};return `<fieldset class="perk-hari-atur"><legend>${HARI[h]}</legend>
    <label for="pk-j-${h}">Jenis<select id="pk-j-${h}">${JENIS.map(([k,l])=>`<option value="${k}"${(x.jenis||"")===k?" selected":""}>${l}</option>`).join("")}</select></label>
    <label for="pk-t-${h}">Judul<input id="pk-t-${h}" class="txt" autocomplete="off" style="text-transform:none" maxlength="40" value="${esc(x.judul||"")}"></label>
    <label for="pk-d-${h}">Keterangan untuk member<input id="pk-d-${h}" class="txt" autocomplete="off" style="text-transform:none" maxlength="160" value="${esc(x.detail||"")}"></label></fieldset>`}).join("")}`}
  <button type="button" class="btn" id="prog-simpan">Simpan program</button>
  <a class="btn ghost" href="../poster.html" target="_blank" rel="noopener">Cetak poster QR daftar (A6)</a></section>`}
async function simpanProgram(){const n=id=>{const t=$(id).value.trim();return /^\d+$/.test(t)?+t:NaN};
  const tg=$("pg-sampai").value,nilai={sambutan_poin:n("pg-poin"),sambutan_tarikan:n("pg-tarik"),sambutan_kartu:$("pg-kartu").checked?1:0,sambutan_sampai:tg?+tg.replace(/-/g,""):0};
  if($("pg-ul")){nilai.ultah_tarikan=n("pg-ul");nilai.ultah_voucher=$("pg-ulup").checked?1:0}
  const nmUl=$("pg-ulnama")?$("pg-ulnama").value.trim():null;if(nmUl!==null&&(nmUl.length<3||nmUl.length>60)){$("pg-ulnama").focus();return toast("Nama hadiah 3 sampai 60 huruf.")}
  if(Object.values(nilai).some(Number.isNaN)){G.goyang($("program"));return toast("Isi angka bulat untuk poin dan tarikan.")}
  const hariLama=$("pk-j-1")?[1,2,3,4,5,6,7]:[];
  for(const h of hariLama)if($("pk-j-"+h).value&&!$("pk-t-"+h).value.trim()){$("pk-t-"+h).focus();return toast("Isi judul perk hari "+HARI[h]+".")}
  try{for(const [k,val] of Object.entries(nilai))if(prog.v[k]!==val)await rpc("kk_program_set",{p_key:k,p_value:val});
    for(const h of hariLama){const x=prog.perk[h]||{},j=$("pk-j-"+h).value,t=$("pk-t-"+h).value.trim(),d=$("pk-d-"+h).value.trim();
      if(j!==(x.jenis||"")||(j&&(t!==x.judul||d!==(x.detail||""))))await rpc("kk_perk_set",{p_hari:h,p_jenis:j,p_judul:t,p_detail:d})}
    if(nmUl!==null&&nmUl!==prog.hadiah)await rpc("kk_ultah_hadiah_set",{p_nama:nmUl});
    G.getar("sukses");toast("Program member tersimpan.");render()}
  catch(e){toast(errMsg(e))}}

/* ---------- Staf (pemilik) ---------- */
let staff=null,perLog=null,atur=null; // atur = user_id karyawan yang sedang dibuka centang modulnya
// Jabatan siap pakai (kolam/jabatan.sql); peta peran+modul dikunci di server, ini hanya label + urutan hak.
const JABATAN=[["kasir_karavan","Kasir karavan","App Kasir: jualan, nota, cek bukti booth.",0],["kru_booth","Kru booth","Sama dengan kasir; tugasnya di booth.",0],
  ["manajer","Manajer","Kasir yang boleh menyetujui batal nota.",0],["admin_booth","Admin booth","Admin Kolam Koi: modul Booth.",2],["supervisor","Supervisor","Booth + Cek Barang + setujui batal nota kecil.",3]];
const hakOrang=s=>s.role==="admin"?1+(s.modules||[]).length:0;
async function vStaf(){staff=staff||await q(sb.from("kk_staff").select("user_id,role,name,modules,jabatan")).catch(()=>q(sb.from("kk_staff").select("user_id,role,name,modules"))).catch(()=>q(sb.from("kk_staff").select("user_id,role,name")));
  if(!kodeOk())return head()+`<section class="card"><h2>Karyawan</h2><p class="small muted">Mengatur karyawan butuh verifikasi 2 langkah (lihat bagian atas halaman).</p></section>`;
  return head()+`<section class="card"><h2>Karyawan (${staff.length})</h2>${tanya("Kamu yang menentukan siapa boleh membuka apa.","<b>Admin</b> = karyawan kepercayaan yang boleh membuka modul pilihanmu di Admin Kolam Koi. Admin wajib memasang kode 2 langkah sendiri.<br><br><b>Selalu khusus pemilik</b> (tidak bisa diberikan): Kasir (laporan keuangan & omzet, HPP, ekspor & cadangan, harga menu, diskon, metode bayar, void & batal nota, kas), setelan hadiah/poin/harga/program, kode akses gratis, karyawan & peran, keamanan.","karyawan-hak")}
  <p class="small muted">Uang, harga, dan hadiah selalu khusus pemilik.</p>
  <div class="list">${staff.map(vOrang).join("")}</div></section>
  <details class="sepi"><summary><b>Tambah karyawan</b><span>Akun baru</span></summary><section class="card">${tanya("Karyawan mendaftar dulu, lalu kamu simpan di sini.","Minta karyawan membuka halaman ini di HP-nya, pilih <b>Karyawan baru</b>, dan memakai emailnya sendiri. Setelah itu ketik email yang sama di bawah.","karyawan-daftar")}
  <form id="sf" style="display:grid;gap:12px"><label for="se">Email kasir<input id="se" class="txt" style="text-transform:none" type="email" autocomplete="off"></label><label for="sn">Nama<input id="sn" class="txt" style="text-transform:none" autocomplete="off"></label>
  <label for="sp">Nomor HP (WhatsApp)<input id="sp" class="txt" inputmode="tel" autocomplete="off" placeholder="0812..."></label>
  <label for="sr">Peran<select id="sr"><option value="kasir">Kasir (daftar nota, voucher)</option><option value="pemilik">Pemilik (semua, termasuk reset PIN)</option></select></label><button type="submit" class="btn">Simpan karyawan</button></form></section></details>
  <details class="sepi"><summary><b>Hapus akses</b><span>Karyawan keluar</span></summary><section class="card"><p class="small muted">Akunnya langsung tidak bisa membuka Kasir dan Admin.</p>
  <form id="rmf" style="display:grid;gap:10px"><label for="re">Email karyawan<input id="re" class="txt" style="text-transform:none" type="email" autocomplete="off"></label><button type="submit" class="btn ghost">Hapus akses</button></form></section></details>
  <section class="card"><h2>Lihat sebagai</h2>${tanya("Intip layar mereka, tanpa bisa menyimpan.","Kamu melihat Admin Kolam persis seperti yang dilihat jabatan atau orang ini, dengan menu yang sama. Angkanya tetap memakai akunmu.","karyawan-lihat")}
  <div class="lihat-pilih"><h3>Jabatan</h3>${JABATAN.map(([k,n])=>`<button type="button" class="btn ghost sm" data-lihat-j="${k}">${esc(n)}</button>`).join("")}${staff.some(x=>x.role!=="pemilik")?"<h3>Orang</h3>":""}${staff.filter(x=>x.role!=="pemilik").map(x=>`<button type="button" class="btn ghost sm" data-lihat-u="${esc(x.user_id)}">${esc(x.name||"Karyawan")}</button>`).join("")}</div></section>${await vPeranLog()}`}
// Satu baris staf + (bila dibuka) centang modul admin. Pemilik dan diri sendiri tidak bisa diubah di sini.
function vOrang(s){const bisa=s.role!=="pemilik"&&s.user_id!==user.id&&Array.isArray(s.modules),buka=atur===s.user_id,mod=s.modules||[];
  const jb=JABATAN.find(x=>x[0]===s.jabatan),ket=(jb?jb[1]+" · ":"")+(s.role==="admin"?`admin · ${mod.map(m=>MODUL_NAMA[m]||m).join(", ")||"belum ada modul"}`:s.role);
  return `<div class="orang"><div class="row"><div><b>${esc(s.name||"(tanpa nama)")}</b><div class="small muted">${esc(ket)}${s.user_id===user.id?" · kamu":""}</div></div>
    ${bisa?`<button type="button" class="btn sm ghost" data-atur="${esc(s.user_id)}" aria-expanded="${buka}">${buka?"Tutup":"Atur peran"}</button>`:""}</div>
    ${buka&&"jabatan" in s?`<fieldset class="modul-pilih"><legend class="small">Jabatan ${esc(s.name||"")}</legend><div class="jabatan-pilih">
      ${JABATAN.map(([k,n,d])=>`<button type="button" class="btn${s.jabatan===k?"":" ghost"} jabatan-btn" data-jabatan="${k}" data-uid="${esc(s.user_id)}" aria-pressed="${s.jabatan===k}"><b>${esc(n)}</b><span class="small">${esc(d)}</span></button>`).join("")}</div>
      <p class="small muted">Keuangan, harga, karyawan, dan hadiah tetap khusus pemilik.</p></fieldset>`:""}
    ${buka?`<details class="atur-sendiri"${"jabatan" in s?"":" open"}><summary class="small">Atur sendiri (centang modul)</summary><fieldset class="modul-pilih"><legend class="small">Modul yang boleh dibuka ${esc(s.name||"")}</legend>
      ${MODUL.filter(([k])=>MODUL_ADMIN.includes(k)).map(([k,n,d])=>`<label class="cek"><input type="checkbox" name="modul" value="${k}"${mod.includes(k)?" checked":""}><span><b>${esc(n)}</b><span class="small muted">${esc(d)}</span></span></label>`).join("")}
      <div class="row" style="gap:8px"><button type="button" class="btn" style="flex:1" data-simpan="${esc(s.user_id)}">Jadikan admin</button>${s.role==="admin"?`<button type="button" class="btn ghost" style="flex:1" data-cabut="${esc(s.user_id)}">Cabut admin</button>`:""}</div></fieldset></details>`:""}</div>`}
async function vPeranLog(){try{perLog=perLog||await rpc("kk_peran_log")}catch(e){if(KoiMfa.sesiHabis(e))throw e;return `<section class="card"><h2>Riwayat peran</h2><p class="small muted">Jalankan kolam/hub-admin.sql di Supabase untuk membuka peran admin.</p></section>`}
  const peranTeks=x=>x.jabatan?"jadi "+x.jabatan:x.ke==="admin"?"admin: "+((x.modules||[]).map(m=>MODUL_NAMA[m]||m).join(", ")):"kasir (admin dicabut)";
  return `<section class="card"><h2>Riwayat peran</h2>${perLog.length?`<div class="list">${perLog.slice(0,20).map(x=>`<div class="row"><div><b>${esc(x.siapa)}</b><div class="small muted">${esc(peranTeks(x))}</div></div><span class="small muted" style="text-align:right">${jam(x.at)}<br>oleh ${esc(x.oleh)}</span></div>`).join("")}</div>`:`<p class="small muted">Belum ada perubahan peran.</p>`}</section>`}
function bindStaf(){if(!kodeOk())return;
  // sama dengan kk__jabatan_peta (kolam/jabatan.sql)
  const PETA={kasir_karavan:["kasir",[]],kru_booth:["kasir",[]],manajer:["kasir",[]],admin_booth:["admin",["booth"]],supervisor:["admin",["booth","cek"]]};
  document.querySelectorAll("[data-lihat-j]").forEach(b=>b.onclick=()=>{const k=b.dataset.lihatJ,j=JABATAN.find(x=>x[0]===k),m=PETA[k];if(j&&m)lihatPasang({nama:j[1],role:m[0],modules:m[1]})});
  document.querySelectorAll("[data-lihat-u]").forEach(b=>b.onclick=()=>{const x=(staff||[]).find(y=>y.user_id===b.dataset.lihatU);if(x&&x.role!=="pemilik")lihatPasang({nama:x.name||"Karyawan",role:x.role==="admin"?"admin":"kasir",modules:x.role==="admin"?(x.modules||[]):[]})});
  document.querySelectorAll("[data-atur]").forEach(b=>b.onclick=()=>{atur=atur===b.dataset.atur?null:b.dataset.atur;render()});
  const simpanPeran=(b,uid,role)=>G.sibuk(b,(async()=>{const m=[...document.querySelectorAll('input[name="modul"]:checked')].map(x=>x.value);
    if(role==="kasir"&&!confirm("Cabut peran admin? Orang ini kembali jadi kasir biasa."))return;
    try{await rpc("kk_set_peran",{p_user:uid,p_role:role,p_modules:role==="admin"?m:[]});G.getar("sukses");toast(role==="admin"?"Peran admin disimpan.":"Peran admin dicabut.");staff=perLog=atur=null;await render()}
    catch(e){toast(errMsg(e))}})());
  document.querySelectorAll("[data-simpan]").forEach(b=>b.onclick=()=>simpanPeran(b,b.dataset.simpan,"admin"));
  document.querySelectorAll("[data-jabatan]").forEach(b=>b.onclick=()=>{const s=(staff||[]).find(x=>x.user_id===b.dataset.uid),j=JABATAN.find(x=>x[0]===b.dataset.jabatan);if(!s||!j)return;
    if(j[3]<hakOrang(s)&&!b.dataset.ok){b.dataset.ok=1;b.querySelector("b").textContent="Yakin turunkan hak?";return}
    G.sibuk(b,(async()=>{try{await rpc("kk_set_jabatan",{p_user:s.user_id,p_jabatan:j[0]});G.getar("sukses");toast(`${s.name||"Karyawan"} jadi ${j[1]}.`);staff=perLog=atur=null;await render()}catch(e){toast(errMsg(e))}})())});
  document.querySelectorAll("[data-cabut]").forEach(b=>b.onclick=()=>simpanPeran(b,b.dataset.cabut,"kasir"));
  $("sf").onsubmit=async e=>{e.preventDefault();const ph=$("sp").value.trim(),p=ph?normPhone(ph):"";if(ph&&!p)return toast("Nomor HP belum benar. Contoh: 0812 3456 7890");
    try{await rpc("kk_set_staff",{p_email:$("se").value,p_role:$("sr").value,p_name:$("sn").value,p_phone:p||null});toast("Karyawan disimpan.");staff=null;render()}catch(err){toast(errMsg(err))}};
  $("rmf").onsubmit=async e=>{e.preventDefault();try{await rpc("kk_set_staff",{p_email:$("re").value,p_role:null});toast("Akses dihapus.");staff=null;render()}catch(err){toast(errMsg(err))}}}

/* ---------- Masuk ---------- */
// Google (../masuk-google.js): sesudah kembali, server mencatat sesi ini sebagai sesi pemilik (kk_sesi_catat).
// Gagal dicatat, bukan pemilik, atau database lama: tetap masuk seperti dengan sandi, lalu kode diminta seperti biasa.
const MG=window.MasukGoogle||null,adaGoogle=()=>!!(MG&&CFG.googleClientId);
function vGoogle(){if(!adaGoogle())return "";
  if(MG.dalamAplikasi(navigator.userAgent)&&!navigator.standalone)return `<p class="small muted">Untuk masuk dengan Google, buka menu ⋯ lalu pilih <b>Buka di browser</b>.</p>`;
  return `${MG.tombol("google","Lanjutkan dengan Google")}<p class="small muted ket-google">Untuk pemilik, di HP sendiri. Di iPad karavan pakai kata sandi.</p><p class="atau" aria-hidden="true"><span>atau</span></p>`}
function bindGoogle(){const b=$("google");if(b)b.onclick=async()=>{b.disabled=true;b.lastChild.textContent="Membuka Google...";
  try{await MG.mulai(CFG.googleClientId,"masuk")}catch(e){toast("Google belum bisa dibuka. Coba lagi, atau pakai kata sandi.");render()}}}
async function dariGoogle(h){MG.hasil=null;
  if(h.galat)return toast("Masuk dengan Google belum berhasil. Coba lagi, atau pakai kata sandi.");
  const {error}=await sb.auth.signInWithIdToken({provider:"google",token:h.token,nonce:h.nonce});
  if(error)return toast(errMsg(error));
  const r=await rpc("kk_sesi_catat").catch(()=>"");
  if(r==="ulang")toast("Akun Google ini belum cocok dengan yang dikunci. Ketik kode Authenticator untuk lanjut.");
  else if(r==="kode")toast("Ketik kode Authenticator sekali untuk mengunci Google ini lagi.")}
function vAuth(){const d=authMode==="daftar";return `<div class="head"><h1>Admin Kolam Koi</h1><a class="small muted" href="../">Halaman member</a></div>
  <section class="card"><div class="seg" role="group" aria-label="Pilih"><button type="button" data-m="masuk" aria-pressed="${!d}">Masuk</button><button type="button" data-m="daftar" aria-pressed="${d}">Karyawan baru</button></div>
  ${d?"":vGoogle()}<form id="af" style="display:grid;gap:12px"><label for="em">Email<input id="em" class="txt" style="text-transform:none" type="email" autocomplete="username" required></label>
  <label for="pw">Kata sandi${d?" (minimal 10 karakter)":""}<input id="pw" class="txt" style="text-transform:none" type="password" autocomplete="${d?"new-password":"current-password"}" required></label>
  <button type="submit" class="btn" id="ab">${d?"Daftar":"Masuk"}</button></form>
  ${d?`<p class="small muted">Setelah daftar, minta pemilik menambahkan emailmu di menu Karyawan.</p>`:""}</section>`}
function bindAuth(){bindGoogle();document.querySelectorAll("[data-m]").forEach(b=>b.onclick=()=>{authMode=b.dataset.m;render()});
  $("af").onsubmit=G.bungkus($("ab"),async e=>{e.preventDefault();const em=$("em").value.trim(),pw=$("pw").value;if(authMode==="daftar"&&pw.length<10)return toast("Kata sandi minimal 10 karakter.");
    if(/@member\.tjapduakoi\.id$/i.test(em))return toast("Pakai email asli.");
    try{let r=authMode==="daftar"?await sb.auth.signUp({email:em,password:pw}):await sb.auth.signInWithPassword({email:em,password:pw});
      if(r.error)throw r.error;if(authMode==="daftar"&&!r.data.session)r=await sb.auth.signInWithPassword({email:em,password:pw});if(r.error)throw r.error;
      G.centang();await start()}catch(err){G.goyang($("af"));toast(/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":errMsg(err))}})}

// kk_peran_saya ada di kolam/hub-admin.sql; sebelum file itu dijalankan, peran dibaca dari ringkasan (pemilik tetap bisa semua).
async function refresh(){sum=await rpc("kk_admin_summary");try{hakKeu=await rpc("keu_hak_saya")}catch(e){if(KoiMfa.sesiHabis(e))throw e;hakKeu=null}try{peran=await rpc("kk_peran_saya")}catch(e){if(KoiMfa.sesiHabis(e))throw e;peran=null}
  if(lihat){if(sum.role!=="pemilik"){lihat=asli=null;return}asli={sum,peran,hakKeu};terapLihat()}}
function terapLihat(){sum={...asli.sum,role:lihat.role};peran={modules:lihat.modules};hakKeu=null;document.body.classList.add("lihat-sebagai")}
async function lihatPasang(j){if(j){if(!owner())return;asli={sum,peran,hakKeu};lihat=j;terapLihat();tab=tabs()[0][0]}
  else{if(asli)({sum,peran,hakKeu}=asli);lihat=asli=null;document.body.classList.remove("lihat-sebagai");tab="staf"}
  history.pushState({tab},"","#"+tab);await render();G.layar($("app"))}
async function start(){const {data}=await sb.auth.getSession();user=data.session&&data.session.user;sum=null;
  if(user){try{await refresh()}catch(e){sum=null;if(KoiMfa.sesiHabis(e)){await sesiHabis();return}
    // Hanya jawaban "Khusus kasir" berarti bukan staf; sinyal putus atau server gagal tidak boleh dibaca begitu.
    if(!/Khusus kasir/.test((e&&e.message)||"")){$("app").innerHTML=`<div class="head"><h1>Admin Kolam Koi</h1></div><section class="card"><h2>Belum bisa dibuka</h2><p class="muted" role="alert">${esc(errMsg(e))}</p><button class="btn" id="ulangi">Coba lagi</button><button class="btn ghost" id="out2">Keluar dari admin</button></section>`;$("ulangi").onclick=ev=>{ev.currentTarget.disabled=true;start()};$("out2").onclick=logout;nav();return}
    $("app").innerHTML=`<div class="head"><h1>Admin Kolam Koi</h1></div><section class="card"><h2>Akunmu belum terdaftar</h2><p class="muted">Akun <b>${esc(user.email)}</b> sudah masuk, tapi belum ditambahkan sebagai kasir. Minta pemilik menambahkan emailmu di menu Karyawan.</p><button class="btn ghost" id="out2">Keluar dari admin</button></section>`;$("out2").onclick=logout;nav();return}}
  if(sum){const h=location.hash.slice(1);tab=[...tabs(),...tabLain()].some(t=>t[0]===h)?h:tabs()[0][0]}render()}
let habisJalan=false;
async function sesiHabis(){if(!user||habisJalan)return;habisJalan=true;
  try{await sb.auth.signOut({scope:"local"}).catch(()=>{});user=null;sum=null;peran=pagi=perLog=null;atur=null;recent=openV=staff=null;vc=mem=memPerk=prog=null;legacyOn=null;mf=mf0();amankan=null;if(window.MasukAdmin)MasukAdmin.lupa();mintaKode=false;
    toast(KoiMfa.PESAN_HABIS);await render()}finally{habisJalan=false}}
// Saat halaman dibuka lagi: sesi sudah hilang padahal layar masih menampilkan akun yang masuk.
async function cekSesi(){if(!sb||!user||document.hidden)return;
  try{const {data,error}=await sb.auth.getSession();if(!data.session&&!(error&&/Failed to fetch|NetworkError|Load failed/i.test(error.message||"")))await sesiHabis()}catch(e){}}
document.addEventListener("visibilitychange",cekSesi);addEventListener("focus",cekSesi);
const tanyaKeluar=()=>{if(confirm(`Keluar dari Admin?\n\nUntuk membukanya lagi kamu perlu masuk ${adaGoogle()&&owner()?"lewat Google, atau kata sandi + kode 2 langkah":`dengan email dan kata sandi${mfaOk()?", lalu kode 2 langkah":""}`}.`))logout()};
async function logout(){await sb.auth.signOut().catch(()=>{});if(window.KoiBilah)KoiBilah.izin(null);user=null;sum=null;peran=pagi=perLog=null;atur=null;recent=openV=staff=null;vc=mem=memPerk=prog=null;legacyOn=null;mf=mf0();amankan=null;if(window.MasukAdmin)MasukAdmin.lupa();mintaKode=false;render()}
/* ---------- Mahjong Koi (pemilik + 2 langkah). Butuh mahjong/setup.sql. ---------- */
let mj=null;
const MJ_ANGKA=[["reward_min_score","Skor minimal untuk hadiah"],
  ["reward_quota_month","Kuota hadiah sebulan, semua member (0 = tidak ada)"],["reward_per_member_month","Paling banyak per member sebulan"],
  ["ranked_per_day","Main harian per member per hari"],
  ["min_seconds","Periksa kalau selesai lebih cepat dari (detik)"],["max_seconds","Batas waktu satu permainan (detik)"]];
const mjIsian=(s,a)=>a.map(([k,l])=>`<label for="mj-${k}">${l}<input id="mj-${k}" inputmode="numeric" value="${s[k]}"></label>`).join("");
async function vMj(){const kartu=isi=>head()+pilGame()+`<section class="card"><h2>Mahjong Koi</h2>${isi}</section>`;
  if(!mfaOk())return kartu(`<p class="small muted">Pengaturan Mahjong Koi butuh verifikasi 2 langkah (lihat bagian atas halaman).</p>`);
  try{mj=await rpc("mj_admin")}catch(e){mj=null;return kartu(`<p class="small muted">Mahjong Koi belum dipasang. Salin SQL di <a href="sql.html?f=mahjong">Salin SQL → 3. Mahjong Koi</a> lalu jalankan di Supabase (setelah Kolam Koi).</p><p class="small err">${esc(errMsg(e))}</p>`)}
  const s=mj.settings,t=mj.today,m=mj.month,pct=m.games?Math.round(m.cleared/m.games*100):0;
  const daftar=(arr,f,kosong)=>arr.length?`<div class="list">${arr.map(f).join("")}</div>`:`<p class="small muted">${kosong}</p>`;
  return head()+pilGame()+`<section class="card"><h2>Mahjong Koi</h2>
   <div class="stats"><div class="stat"><b>${t.games}</b><span>main hari ini</span></div><div class="stat"><b>${t.players}</b><span>pemain hari ini</span></div><div class="stat"><b>${t.cleared}</b><span>papan selesai</span></div></div>
   <div class="stats"><div class="stat"><b>${m.games}</b><span>main bulan ini (${m.harian} harian, ${m.latihan} latihan)</span></div><div class="stat"><b>${m.players}</b><span>pemain bulan ini</span></div><div class="stat"><b>${pct}%</b><span>selesai · rata-rata ${m.avg_seconds?Math.round(m.avg_seconds/60)+" mnt":"-"}</span></div></div>
   <p class="small muted">Hadiah bulan ini: <b>${m.rewards}</b> dari kuota ${s.reward_quota_month}. Waktu habis: ${m.expired}.</p></section>
  ${admin()?terkunci("Pengaturan, harga & kode akses","Hadiah, kuota, harga kunci game, kode gratis"):`<section class="card"><h2>Pengaturan</h2>
   <label class="row" for="mj-on" style="justify-content:flex-start;gap:10px"><input id="mj-on" type="checkbox"${s.enabled?" checked":""}><span>Mahjong dibuka untuk member</span></label>
   <label class="row" for="mj-rw" style="justify-content:flex-start;gap:10px"><input id="mj-rw" type="checkbox"${s.reward_on?" checked":""}><span>Hadiah menyala</span></label>
   ${tanya("Papan harian selesai dan skornya cukup, member dapat hadiah.","Hadiah hanya untuk main harian yang selesai tanpa tanda, skor cukup, dan member yang pernah memasukkan nota belanja. Hadiah pasti, bukan undian. Hadiah baru keluar kalau kuota sebulan di atas 0.","mahjong-hadiah")}
   <label for="mj-item">Nama hadiah yang dibaca member<input id="mj-item" style="font-size:16px" maxlength="80" value="${esc(s.reward_item)}"></label>
   ${mjIsian(s,MJ_ANGKA.slice(0,3))}
   <p class="small muted">Hanya untuk member yang pernah memasukkan nota belanja.</p>
   <details class="baris-lipat"><summary><b>Aturan main</b><span>${s.ranked_per_day}x sehari</span></summary><div>${mjIsian(s,MJ_ANGKA.slice(3))}</div></details>
   <button type="button" class="btn" id="mj-simpan">Simpan pengaturan</button></section>
  ${vKunciAdmin()}`}
  <section class="card"><h2>Perlu diperiksa</h2>${daftar(mj.flagged,f=>`<div class="row"><span><b>${esc(f.nickname)}</b> <span class="small muted">${hp(f.phone)} · ${jam(f.at)}</span></span><span class="small">${esc(f.flag)} · ${f.score} · ${f.seconds} dtk</span></div>`,"Belum ada permainan yang ditandai.")}</section>
  <section class="card"><h2>Hadiah bulan ini</h2>${daftar(mj.rewards,r=>`<div class="row"><span><b>${esc(r.nickname)}</b> <span class="small muted">${hp(r.phone)} · ${jam(r.at)}</span></span><span class="small"><span class="mono">${esc(r.code)}</span> ${r.used?`<span class="pill ok">dipakai</span>`:`<span class="pill wait">belum</span>`}</span></div>`,"Belum ada hadiah Mahjong bulan ini.")}</section>
  <section class="card"><h2>Hentikan akses member</h2><p class="small muted">Kartu, poin, dan vouchernya tetap aman.</p>
   <label for="mj-hp">Nomor HP member<input id="mj-hp" class="txt" inputmode="tel" placeholder="0812..."></label>
   <label for="mj-al">Alasan (catatan pemilik)<input id="mj-al" style="font-size:16px" maxlength="200"></label>
   <div class="row" style="gap:8px"><button type="button" class="btn" style="flex:1" id="mj-blok">Hentikan</button><button type="button" class="btn ghost" style="flex:1" id="mj-buka">Buka lagi</button></div>
   ${daftar(mj.blocked,b=>`<div class="row"><span><b>${esc(b.nickname)}</b> <span class="small muted">${hp(b.phone)}</span></span><span class="small">${esc(b.reason)}</span></div>`,"Tidak ada member yang dihentikan.")}</section>`}
function vKunciAdmin(){const ps=mj.passes||{},G=mj.gates||[];if(!G.length)return "";
  const harga=g=>!g.locked?"Gratis":[g.price_points!=null&&g.price_points+" poin",g.price_rp!=null&&rp(g.price_rp)].filter(Boolean).join(" atau ")||"Hanya dengan kode";
  const kartu=g=>{const id=g.game;return `<details class="baris-lipat"><summary><b>${esc(g.name)}</b><span>${harga(g)}</span></summary><div>
   ${g.per_room?`<p class="small muted">Tuan rumah membeli 1 kredit per room, temannya gratis.</p>`:""}
   <label class="row" for="gk-on-${id}" style="justify-content:flex-start;gap:10px"><input id="gk-on-${id}" type="checkbox"${g.locked?" checked":""}><span>${g.per_room?"Berbayar per room":"Dikunci"}</span></label>
   <label for="gk-poin-${id}">Harga poin (kosong = tidak bisa pakai poin)<input id="gk-poin-${id}" inputmode="numeric" value="${g.price_points??""}"></label>
   <label for="gk-rp-${id}">Harga QRIS, rupiah (kosong = tidak bisa pakai QRIS)<input id="gk-rp-${id}" inputmode="numeric" value="${g.price_rp??""}"></label>
   ${g.per_room?"":`<label for="gk-hari-${id}">Terbuka berapa hari (kosong = selamanya)<input id="gk-hari-${id}" inputmode="numeric" value="${g.days??""}"></label>`}
   <button type="button" class="btn" data-gk="${id}">Simpan aturan kunci</button></div></details>`};
  return `<section class="card"><h2>Kunci game</h2>${tanya("Member membuka game dengan poin atau bayar QRIS.","Tukar poin langsung terbuka. Kalau bayar QRIS toko, member mengirim screenshot bukti, lalu kasir atau pemilik mengeceknya di tab Voucher. Untuk game per room, tuan rumah membeli 1 kredit (poin, QRIS, atau kode) dan teman yang diundang gratis.","mahjong-kunci")}
   ${G.map(kartu).join("")}
   <p class="small muted">Bulan ini: ${ps.poin_month||0} dibuka dengan poin (${ps.points_month||0} poin), ${ps.qris_month||0} dengan QRIS (${rp(ps.rp_month||0)}). Menunggu dicek: ${ps.pending||0}.</p></section>
  <section class="card"><h2>Kode akses</h2>${tanya("Satu kode membuka game gratis.","Untuk hadiah, tamu, atau tes pemilik (masuk Kolam Koi dengan nomor HP-mu sendiri, lalu pakai kode di layar kunci). Untuk Mahjong 4 Pemain, 1 kode = 1 room.","mahjong-kode")}
   <label for="kd-game">Untuk game<select id="kd-game">${G.map(g=>`<option value="${esc(g.game)}">${esc(g.name)}</option>`).join("")}</select></label>
   <label for="kd-hari">Terbuka berapa hari sesudah dipakai (kosong = selamanya)<input id="kd-hari" inputmode="numeric" value="7"></label>
   <label for="kd-max">Bisa dipakai berapa orang<input id="kd-max" inputmode="numeric" value="1"></label>
   <label for="kd-cat">Catatan (untuk siapa)<input id="kd-cat" style="font-size:16px" maxlength="80" placeholder="tes pemilik"></label>
   <button type="button" class="btn gold" id="kd-buat">Buat kode</button>
   ${(mj.codes||[]).length?`<div class="list">${mj.codes.map(c=>`<div class="row"><span><b class="mono">${esc(c.code)}</b> <span class="small muted">${esc((G.find(g=>g.game===c.game)||{}).name||c.game)} · ${esc(c.note||"")} · ${c.days?c.days+" hari":"selamanya"} · dipakai ${c.used}/${c.max_uses}</span></span>${c.active?`<button type="button" class="btn sm ghost" data-kdoff="${esc(c.code)}">Matikan</button>`:`<span class="pill bad">mati</span>`}</div>`).join("")}</div>`:`<p class="small muted">Belum ada kode.</p>`}</section>`}
function bindMj(){bindJuara();if(!mj)return;
  const kb=$("kd-buat");if(kb)kb.onclick=async()=>{if(busy)return;const n=id=>{const v=$(id).value.replace(/\D/g,"");return v?+v:null};
    busy=true;try{const c=await rpc("mj_code_make",{p_game:$("kd-game").value,p:{days:n("kd-hari"),max_uses:n("kd-max")||1,note:$("kd-cat").value.trim()}});
      try{await navigator.clipboard.writeText(c.code)}catch(e){}toast(`Kode ${c.code} dibuat dan disalin.`);await render()}catch(e){toast(errMsg(e))}finally{busy=false}};
  document.querySelectorAll("[data-kdoff]").forEach(b=>b.onclick=async()=>{if(busy||!confirm(`Matikan kode ${b.dataset.kdoff}? Yang sudah terbuka tetap terbuka.`))return;
    busy=true;try{await rpc("mj_code_off",{p_code:b.dataset.kdoff});toast("Kode dimatikan.");await render()}catch(e){toast(errMsg(e))}finally{busy=false}});
  document.querySelectorAll("[data-gk]").forEach(b=>b.onclick=async()=>{if(busy)return;const id=b.dataset.gk,p={locked:$("gk-on-"+id).checked};
    for(const [k,el] of [["price_points","gk-poin-"],["price_rp","gk-rp-"],["days","gk-hari-"]]){const x=$(el+id);if(!x)continue;const v=x.value.replace(/\D/g,"");p[k]=v?+v:null}
    busy=true;try{await rpc("mj_gate_set",{p_game:id,p});toast("Pengaturan kunci tersimpan.");await render()}catch(e){toast(errMsg(e))}finally{busy=false}});
  const ms=$("mj-simpan");if(ms)ms.onclick=async()=>{if(busy)return;const p={enabled:$("mj-on").checked,reward_on:$("mj-rw").checked,reward_item:$("mj-item").value.trim()};
    for(const [k] of MJ_ANGKA){const v=$("mj-"+k).value.trim();if(!/^\d+$/.test(v)){const d=$("mj-"+k).closest("details");if(d)d.open=true;$("mj-"+k).focus();return toast("Isi angka bulat untuk semua kolom.")}p[k]=+v}
    busy=true;try{await rpc("mj_admin_set",{p});toast("Pengaturan Mahjong tersimpan.");await render()}catch(e){toast(errMsg(e))}finally{busy=false}};
  const blok=on=>async()=>{if(busy)return;const ph=kontakMember($("mj-hp").value);if(!ph)return toast("Nomor HP atau email belum benar.");
    busy=true;try{await rpc("mj_block",{p_phone:ph,p_on:on,p_reason:$("mj-al").value.trim()});toast(on?"Akses Mahjong dihentikan.":"Akses Mahjong dibuka lagi.");await render()}catch(e){toast(errMsg(e))}finally{busy=false}};
  $("mj-blok").onclick=blok(true);$("mj-buka").onclick=blok(false)}

/* ---------- Beranda: pintu pemilik & admin ----------
   Ringkasan pagi memakai fungsi yang sudah ada (pos_report, pos_stock_status, cb_ringkas, booth_qris_list, mj_pass_list).
   Tiap kartu dimuat sendiri: modul yang tidak boleh dibuka (atau SQL-nya belum dipasang) cukup tidak tampil. */
// Modul yang BISA dicentang untuk admin. Kasir, Laporan keuangan, dan Staf selalu khusus pemilik.
const MODUL=[["kolam","Kolam Koi","Member, voucher, bonus posting"],["booth","Booth foto","Ringkasan, tema, memori foto, cek bukti QRIS"],
  ["cek","Cek Barang","Tas & barang karavan, jadwal cek"],["mahjong","Mahjong","Statistik, permainan ditandai, hentikan akses member"]];
const PEMILIK=[["kasir","Kasir","Setujui, stok & HPP, harga menu, diskon, metode bayar, kas"],["musik","Musik","Lagu karavan & website: album, antrean, siaran"],["keuangan","Keuangan","Laba rugi, kas di tangan, biaya bulanan"],["sakelar","Semua sakelar","Lihat yang menyala dan yang mati"],
  ["staf","Karyawan & peran admin","Tambah kasir, beri peran admin, riwayat perubahan"]];
const MODUL_NAMA=Object.fromEntries([...MODUL,...PEMILIK].map(([k,n])=>[k,n]));
// Pemilik 10 Des: admin hanya boleh Booth & Cek Barang (Kolam & Mahjong = hadiah/poin/kuota, khusus pemilik).
// Di Kasir admin selalu boleh menyetujui batal nota kecil (batas nominal & 1 per shift dijaga server).
const MODUL_ADMIN=["booth","cek"];
let vd=null;
async function muatBatal(){try{vd=await rpc("pos_void_pending")}catch(e){if(KoiMfa.sesiHabis(e))throw e;vd={galat:errMsg(e)}}}
function vBatalAdmin(){if(!admin()||!mfaOk())return "";
  if(!vd)return `<section class="card" id="batal-kecil"><h2>Batal nota kecil</h2><p class="small muted">Memuat...</p></section>`;
  if(vd.galat)return `<section class="card" id="batal-kecil"><h2>Batal nota kecil</h2><p class="small muted">${esc(vd.galat)}</p></section>`;
  return `<section class="card" id="batal-kecil"><h2>Batal nota kecil (${vd.length})</h2><p class="small muted">Kamu boleh menyetujui 1 batal per shift untuk nota kecil. Nota besar atau batal kedua: server menolak, pemilik yang memutuskan.</p>
    ${vd.length?vd.map(n=>`<div class="row"><div><b>${esc(n.no)} · ${rp(n.total)}</b><div class="small muted">${esc(n.cashier||"Kasir")} · ${esc(n.reason)}</div></div>
      <span class="row" style="gap:6px"><button type="button" class="btn sm" data-vd="${esc(n.id)}" data-ok="1">Setujui</button><button type="button" class="btn sm ghost" data-vd="${esc(n.id)}" data-ok="0">Tolak</button></span></div>`).join(""):`<p class="small muted">Tidak ada pengajuan batal.</p>`}</section>`}
// hari toko berganti jam 06.00 WITA (sama dengan pos__jam_ganti di server)
const tglWita=(geser=0)=>new Date(Date.now()+2*36e5+geser*864e5).toISOString().slice(0,10);
let pagi=null;
async function muatPagi(){const coba=async(m,fn,a)=>{if(!modul(m))return null;try{return await rpc(fn,a)}catch(e){if(KoiMfa.sesiHabis(e))throw e;return null}};
  const [lap,stok,cek,booth,game,promo]=await Promise.all([coba("keuangan","pos_report",{p_day:tglWita(-1)}),coba("kasir","pos_stock_status"),
    coba("cek","cb_ringkas"),coba("booth","booth_qris_list"),coba("kolam","mj_pass_list"),
    coba("keuangan","pos_promo_report",{p_from:tglWita().slice(0,8)+"01",p_to:tglWita()})]);
  const saran=await muatSaran();
  // Beranda satu layar (beranda.js): hari ini, 7 hari lalu, yang menunggu, belanja. Fungsi lama, khusus pemilik di server.
  const [hari,minggu,batal,hp,draf,spot,,kontrol,surat,batas]=owner()?await Promise.all([coba("keuangan","pos_report",{p_day:tglWita()}),coba("keuangan","pos_report",{p_day:tglWita(-7)}),
    coba("kasir","pos_void_pending"),coba("kasir","pos_devices_list"),coba("kasir","pos_stok_draf_list"),coba("kasir","pos_spot_list"),catatanBoleh()?CatatanAdmin.segarkan(rpc,errMsg):null,
    coba("keuangan","keu_kontrol",{p_rentang:"minggu"}),coba("keuangan","keu_laporan_atur_baca"),coba("keuangan","keu_kontrol_atur_baca")]):[];
  return {at:Date.now(),lap,stok,cek,booth,game,promo,saran,hari,minggu,batal,hp,draf,spot,kontrol,surat,batas}}
function vBerandaIsi(){const P=pagi||{},ubin=[];
  const u=(nilai,ket,href,cls="")=>ubin.push(`<a class="stat pagi${cls}" href="${href}"><b>${nilai}</b><span>${ket}</span></a>`);
  if(P.lap)u(rp(P.lap.omzet||0),`omzet kemarin · ${P.lap.notas||0} nota`,"../../kasir/?dari=admin#laporan");
  if(P.stok){const n=(P.stok.ingredients||[]).filter(x=>x.low).length;u(n,n?"stok kritis":"stok aman","../../kasir/?dari=admin#stok",n?" awas":"")}
  if(P.cek){const n=(P.cek.belum||[]).length,m=(P.cek.masalah||[]).length;if(!satuLayar())u(n,n?"cek barang belum dilakukan":"cek barang hari ini beres","../../kasir/cek-barang/pemilik.html",n?" awas":"");
    if(m)u(m,"barang bermasalah hari ini","../../kasir/cek-barang/pemilik.html"," awas")}
  if(P.booth){const n=P.booth.filter(x=>x.status==="menunggu").length;u(n,"bukti QRIS booth menunggu","../../kasir/?dari=admin#booth",n?" awas":"")}
  if(P.game){const n=(P.game.pending||[]).length;if(n)u(n,"bukti bayar game menunggu","#voucher"," awas")}
  // biaya promo bulan ini (pemilik 10 Des): kuning >= 80% anggaran, merah lewat anggaran
  if(P.promo&&P.promo.total)u(rp(P.promo.total),`biaya promo bulan ini${P.promo.budget?` · ${Math.round(P.promo.total*100/P.promo.budget)}% anggaran`:""}`,"../../kasir/?dari=admin#laporan",P.promo.status==="ok"?"":" awas")
  return `${bon()>0&&!satuLayar()?CatatanAdmin.kartu():""}${satuLayar()?KoiBeranda.html(P,ubin,catatanBoleh()&&bon()<=0?CatatanAdmin.kartu():"",Math.max(0,bon())):""}<section class="card"><div class="row"><h2>${satuLayar()?"Yang lain":"Ringkasan pagi"}</h2><button type="button" class="btn sm ghost" id="pagi-ulang">Muat ulang</button></div>
    ${!mfaOk()?`<p class="small muted">Masukkan kode 2 langkah di atas untuk melihat ringkasan.</p>`:`${ubin.length?`<div class="stats pagi-grid">${ubin.join("")}</div>`:satuLayar()?"":`<p class="small muted">${pagi?"Belum ada angka yang bisa ditampilkan untuk modulmu.":"Memuat..."}</p>`}${satuLayar()?angkaKolam():""}`}</section>
    ${P.saran&&P.saran.saran&&P.saran.saran.length?`<section class="card"><h2>Saran hari ini</h2><ul class="keu-saran">${P.saran.saran.map(x=>`<li class="${x.tingkat==="awas"?"awas":""}"><b>${esc(x.teks)}</b><span class="small">${esc(x.saran)}</span></li>`).join("")}</ul><a class="small" href="#keuangan">Buka Keuangan</a></section>`:""}
    ${vBatalAdmin()}
    ${admin()&&!(peran&&(peran.modules||[]).length)?`<section class="card"><p class="small muted">Belum ada modul Booth/Cek Barang untukmu. Minta pemilik mencentang di Karyawan &amp; peran admin.</p></section>`:""}`}
// Bon masuk yang menunggu pemilik: di atas bila ada, satu baris bila kosong.
const bon=()=>catatanBoleh()?CatatanAdmin.menunggu():-1;
// Semua pintu, dikelompokkan menurut kerjanya. Pintu yang bukan hak peran ini tetap terlihat dengan gembok (server tetap menolak).
function vMenu(){
  const HREF={kolam:"#member",booth:"../../booth/pemilik/",kasir:"../../kasir/?dari=admin#setujui",keuangan:"#keuangan",
    cek:"../../kasir/cek-barang/pemilik.html",mahjong:"#game",staf:"#staf",musik:"../../siaran/",sakelar:"#sakelar"};
  const P=[...MODUL.filter(([k])=>modul(k)),...PEMILIK].map(x=>x[0]==="mahjong"&&owner()?["mahjong","Game"]:x[0]==="staf"?["staf","Karyawan"]:x[0]==="sakelar"?["sakelar","Semua sakelar"]:x[0]==="booth"?["booth","Booth foto"]:[x[0],x[1]]).map(([k,n])=>[k,n,HREF[k],!(owner()||MODUL.some(m=>m[0]===k)||(k==="keuangan"&&keuHak()))]);
  if(juaraSpv())P.push(["juara","Hadiah Juara","#juara"]);if(catatanBoleh())P.push(["catatan","Bon masuk","#catatan"]);
  if(ownerMfa()&&window.IsiAdmin)P.push(["isi","Isi Website","#isi"]);if(ownerMfa()&&window.TiketAdmin)P.push(["tiket","Tiket Main","#tiket"]);
  const satu=([k,n,h,kunci])=>kunci?`<div class="pintu terkunci" data-modul="${k}" aria-disabled="true">${gambarPintu(k)}<b>${KUNCI} ${esc(n)}</b><small>khusus pemilik</small></div>`:`<a class="pintu" data-modul="${k}" href="${h}">${gambarPintu(k)}<b>${esc(n)}</b></a>`;
  return head()+`<div class="pintu-grid">${KELOMPOK.map(([j,isi])=>{const L=isi.map(k=>P.find(p=>p[0]===k)).filter(Boolean);return L.length?`<section aria-label="${j}"><h2>${j}</h2><div>${L.map(satu).join("")}</div></section>`:""}).join("")}</div>`}
const KELOMPOK=[["Jualan",["kasir","keuangan","cek"]],["Pelanggan",["kolam","booth","mahjong","juara","tiket","musik","isi"]],["Pengaturan",["staf","sakelar","catatan"]]];
const GAMBAR_PINTU={kasir:"nota",keuangan:"keu-kas",cek:"k-timbang",staf:"masuk-tunggu",kolam:"member-sambutan",booth:"booth",mahjong:"main-satu-hp",juara:"posting-cek",tiket:"tiket-main",musik:"pelanggan-corong",isi:"karavan",sakelar:"k-tutup",catatan:"nota-daftar"};
const gambarPintu=k=>`<img src="../../assets/adegan/${GAMBAR_PINTU[k]}.svg" alt="" width="150" height="88">`;
function vAkun(){return head()+`<section class="card"><h2>${esc(NAMA_PERAN[sum.role]||sum.role)}</h2><p>${esc(user.email)}</p><div class="akun-aksi"><button type="button" class="btn ghost bisu" data-g-bisu></button><button type="button" class="btn ghost" id="out">Keluar dari Admin</button></div></section>
    ${vAman()}${kodeOk()&&mf.tahap!=="daftar"?`<section class="card"><h2>Aplikasi autentikator</h2>${tanya("Ganti HP? Pindahkan kodenya ke HP baru.","Dipakai juga kalau kode di aplikasi autentikator kacau. Kode lama dihapus, lalu kamu memindai QR baru. Satu kode berlaku untuk semua modul.","akun-ganti-hp")}
      <button type="button" class="btn ghost" id="mfa-atur-ulang">Atur ulang authenticator</button></section>`:""}`}
// Keamanan akun: siapa yang masuk sebagai pemilik, dan tombol darurat (HP hilang, Google dibobol).
let amankan=null;
const muatAman=async()=>{if(owner()&&mfaOk()&&!amankan&&!lihat)amankan=await rpc("kk_keamanan_pemilik").catch(()=>null)};
const tglJam=t=>new Date(t).toLocaleString("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
function vAman(){if(!owner()||!mfaOk()||!amankan)return "";
  return `<section class="card" id="keamanan"><h2>Keamanan akun</h2><ul class="aman-daftar">${amankan.map(o=>`<li><div><b>${esc(o.nama||"Pemilik")}${o.saya?" (kamu)":""}</b><span class="small muted">${o.sesi?`${o.sesi} perangkat atau halaman masih masuk`:"Tidak ada yang masuk"}${o.terakhir?` · terakhir ${esc(tglJam(o.terakhir))}`:""} · Google ${o.google?"terkunci ke akun ini":"belum dikunci"}</span></div>
    ${kodeOk()&&o.sesi?`<button type="button" class="btn sm ghost" data-keluarkan="${esc(o.user_id)}">Keluarkan semua</button>`:""}</li>`).join("")}</ul>
    ${kodeOk()?`${tanya("HP hilang? Ketuk Keluarkan semua.","Pakai juga kalau akun Google dibobol. Semua perangkat langsung keluar. Untuk masuk lagi perlu kata sandi atau Google, ditambah kode Authenticator.","akun-hilang")}`
      :`<p class="small muted">Mengeluarkan perangkat, mengatur karyawan, dan mengunduh cadangan butuh kode Authenticator.</p><button type="button" class="btn ghost" id="minta-kode">Ketik kode Authenticator</button>`}</section>`}
function bindAman(){const m=$("minta-kode");if(m)m.onclick=async()=>{mintaKode=true;await render();scrollTo(0,0)};
  document.querySelectorAll("[data-keluarkan]").forEach(b=>b.onclick=()=>{const o=amankan.find(x=>x.user_id===b.dataset.keluarkan);
    if(!confirm(`Keluarkan ${o.saya?"akunmu":o.nama||"pemilik ini"} dari semua perangkat?\n\nKasir, Admin, dan Kolam yang memakai akun ini ikut keluar.`))return;
    G.sibuk(b,(async()=>{try{await rpc("kk_pemilik_keluarkan",{p_user:o.user_id});if(o.saya)return await sesiHabis();toast("Semua perangkatnya sudah dikeluarkan.");amankan=null;await render()}catch(e){toast(errMsg(e))}})())})}
async function vBeranda(){if(masukBoleh())MasukAdmin.muat(rpc);if(mfaOk()&&(!pagi||Date.now()-pagi.at>5*60e3))pagi=await muatPagi();if(admin()&&mfaOk())await muatBatal();return head()+(masukBoleh()?`<div id="masuk-adm"></div>`:"")+vBerandaIsi()}
function bindBeranda(){bindAman();const mk=$("masuk-adm");if(mk)MasukAdmin.pasang(mk,{rpc,galat:errMsg,toast});if(window.KoiBeranda)KoiBeranda.bind(rpc,errMsg,pagi);document.querySelectorAll("[data-vd]").forEach(b=>b.onclick=()=>G.sibuk(b,(async()=>{const ok=b.dataset.ok==="1";
    if(ok&&!confirm("Setujui batal nota ini? Nota keluar dari omzet."))return;
    try{await rpc("pos_void_decide",{p_req:Number(b.dataset.vd),p_approve:ok});toast(ok?"Batal disetujui.":"Pengajuan ditolak.");vd=null;await render()}catch(e){toast(errMsg(e))}})()));
  const au=$("mfa-atur-ulang");if(au)au.onclick=()=>aturUlangMfa(au);const b=$("pagi-ulang");if(b)b.onclick=e=>G.sibuk(e.currentTarget,(async()=>{pagi=null;await render()})());
  document.querySelectorAll('a[href^="#"]').forEach(a=>a.onclick=e=>{e.preventDefault();pindah(a.getAttribute("href").slice(1))})}
/* Bilah pindah modul (bilah.js), sama dengan di Kasir/Booth/Cek Barang. Hanya untuk pemilik & admin; tabnya sesuai hak
   (admin tanpa hak keuangan tidak melihat Keuangan/Kasir). Izin disimpan di HP ini supaya modul lain menampilkan tab yang sama. */
function bilah(){if(!window.KoiBilah)return;if(!user||!sum||!hub()){KoiBilah.lepas();return}
  KoiBilah.izin([modul("kolam")&&"kolam",modul("booth")&&"booth",owner()&&"kasir",modul("cek")&&"cek",owner()&&"musik",(owner()||keuHak())&&"keuangan",modul("mahjong")&&"mahjong"].filter(Boolean));
  KoiBilah.lepas()}
async function pindah(k){if(tab!==k)history.pushState({tab:k},"","#"+k);tab=k;await render();G.layar($("app"));scrollTo(0,0)}
/* Isian yang diketik SELAGI layar memuat ulang (sinyal lambat) dibawa ke layar baru, bukan terhapus. Yang dihitung hanya
   ketikan sesudah tombol/aksi terakhir, jadi isian form yang baru dikirim tetap kosong seperti biasa. Bukan sandi/berkas. */
const ketik=new Map();let aksiAkhir=0;
document.addEventListener("input",e=>{const el=e.target;if(el&&el.id&&el.closest&&el.closest("#app"))ketik.set(el.id,performance.now())},true);
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("#app button"))aksiAkhir=performance.now()},true);
document.addEventListener("submit",()=>{aksiAkhir=performance.now()},true);
function simpanKetikan(){const a=document.activeElement;
  const isi=[...$("app").querySelectorAll("input[id],textarea[id],select[id]")].filter(el=>el.type!=="password"&&el.type!=="file"&&(ketik.get(el.id)||0)>aksiAkhir)
    .map(el=>({id:el.id,v:el.type==="checkbox"||el.type==="radio"?el.checked:el.value}));
  return {isi,fokus:a&&isi.some(x=>x.id===a.id)?{id:a.id,s:a.selectionStart,e:a.selectionEnd}:null}}
function pulihkanKetikan(k){for(const x of k.isi){const el=$(x.id);if(!el)continue;if(typeof x.v==="boolean")el.checked=x.v;else el.value=x.v}
  if(k.fokus){const el=$(k.fokus.id);if(el){el.focus();try{if(k.fokus.s!=null)el.setSelectionRange(k.fokus.s,k.fokus.e)}catch(e){}}}}
const ikatPil=()=>$("app").querySelectorAll("a[data-pil]").forEach(a=>a.onclick=e=>{e.preventDefault();pindah(a.getAttribute("href").slice(1))});
// Halaman panjang (Pelanggan, Member, Mahjong): daftar bagian di atas supaya tidak perlu menggeser jauh.
function lompat(){if(!["pelanggan","member","mahjong"].includes(bagian()))return;
  const H=[...$("app").querySelectorAll("section.card>h2,section.card>.row>h2")];if(H.length<4)return;
  const w=document.createElement("label");w.className="lompat";w.innerHTML=`<span class="sr">Lompat ke bagian</span><select><option value="">Lompat ke bagian...</option>${H.map((h,i)=>`<option value="${i}">${esc(h.textContent.replace(/\s*\(\d+\)\s*$/,"").trim())}</option>`).join("")}</select>`;
  H[0].closest("section.card").before(w);
  w.querySelector("select").onchange=e=>{const h=H[e.target.value];e.target.value="";if(!h)return;h.tabIndex=-1;
    h.closest("section.card").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});h.focus({preventScroll:true})}}
async function render(){nav();bilah();if(!sb){$("app").innerHTML=`<section class="card"><h2>Belum disambungkan</h2><p class="muted">Isi <code>kolam/config.js</code> dengan Project URL dan kunci publishable Supabase.</p></section>`;return}
  if(!user||!sum){$("app").innerHTML=vAuth();bindAuth();return}
  try{const V={isi:[async()=>{await IsiAdmin.muat(rpc);return head()+IsiAdmin.html()},()=>IsiAdmin.ikat($("app"),{rpc,galat:errMsg,toast,gambar:render})],beranda:[vBeranda,bindBeranda],menu:[async()=>vMenu(),bindBeranda],akun:[async()=>{await muatAman();return vAkun()},bindBeranda],nota:[vNota,bindNota],voucher:[vVoucher,bindVoucher],posting:[vPosting,bindPosting],member:[vMember,bindMember],pelanggan:[vPelanggan,bindPelanggan],staf:[vStaf,bindStaf],mahjong:[async()=>await vMj()+await vJuara(),bindMj],juara:[async()=>head()+(await vJuara()||`<section class="card"><h2>Hadiah Papan Juara</h2><p class="small muted">Bagian ini untuk pemilik dan supervisor. Masukkan kode 2 langkah dulu, lalu buka lagi.</p></section>`),bindJuara],catatan:[async()=>head()+(await CatatanAdmin.muat(rpc,errMsg)),()=>CatatanAdmin.ikat($("app"),rpc,errMsg,pindah)],tiket:[async()=>head()+(await TiketAdmin.muat(rpc)),()=>TiketAdmin.ikat($("app"),rpc,toast,errMsg,render)],main:[async()=>head()+pilGame()+(await MainAdmin.muat(rpc)),()=>{}],"game-tutup":[async()=>{await IsiAdmin.muat(rpc);return head()+pilGame()+IsiAdmin.html(true)},()=>IsiAdmin.ikat($("app"),{rpc,galat:errMsg,toast,gambar:render})],sakelar:[async()=>head()+(await SakelarAdmin.muat(rpc,()=>q(sb.from("cb_setelan").select("nyala").maybeSingle()))),()=>SakelarAdmin.ikat($("app"),pindah)],keuangan:[vKeu,bindKeu]}[bagian()]||[vVoucher,bindVoucher];
    const perluMfa=perluKode();if(perluMfa&&!mf.tahap)muatMfa();
    const t0=tab;const html=await V[0]();if(!user||!sum)return;
    if(tab!==t0)return;   // tab sudah diganti selagi memuat (mis. Beranda lambat): jangan timpa layar baru   // sesi habis selagi memuat: layar masuk sudah tampil, jangan ditimpa
    const kt=simpanKetikan();$("app").innerHTML=html;V[1]();pulihkanKetikan(kt);lompat();if(perluMfa||mf.tahap==="daftar")bindMfa();const ot=$("out");if(ot)ot.onclick=tanyaKeluar;ikatPil();const lk=document.querySelector("[data-lihat-keluar]");if(lk)lk.onclick=()=>lihatPasang(null);drafIsian()}
  catch(e){if(user&&sum){const m=errMsg(e);toast(m);   // gagal memuat (mis. sinyal lemah): jangan "Memuat..." tanpa akhir
    $("app").innerHTML=head()+`<section class="card"><h2>Belum termuat</h2><p class="muted">${esc(m)}</p><button type="button" class="btn" id="ulang-muat">Muat ulang admin</button></section>`;
    ikatPil();$("ulang-muat").onclick=e=>G.sibuk(e.currentTarget,render);const lk=document.querySelector("[data-lihat-keluar]");if(lk)lk.onclick=()=>lihatPasang(null)}}}
/* Draf isian admin (nota, voucher, cari member) di HP ini: tidak hilang saat app ditutup/di-refresh. Bukan sandi/PIN. */
const DRAF_ID=["rn","rt","vcode","vn","mp","pp"],DRAF_K="koi-admin-draf";
const bacaDraf=()=>{try{const o=JSON.parse(localStorage.getItem(DRAF_K));return o&&typeof o==="object"?o:{}}catch(e){return {}}};
function tulisDraf(o){try{localStorage.setItem(DRAF_K,JSON.stringify(o))}catch(e){}}
function lupaDraf(...ids){const o=bacaDraf();ids.forEach(i=>delete o[i]);tulisDraf(o)}
function drafIsian(){const o=bacaDraf();for(const id of DRAF_ID){const el=$(id);if(!el)continue;
  if(!el.value&&typeof o[id]==="string")el.value=o[id].slice(0,60);
  el.addEventListener("input",()=>{const x=bacaDraf();x[id]=el.value;tulisDraf(x)})}}
async function boot(){if(!CFG.supabaseUrl||!CFG.supabaseKey||!window.supabase){render();return}
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-admin-auth"},...(window.Gerak?{global:{fetch:Gerak.fetchBatas(20000)}}:{})}); // batas waktu jaringan: "Sinyal lemah, coba lagi."
  try{const t=await q(sb.from("kk_tiers").select("*").order("min_total",{ascending:false}));if(t.length)tiers=t.map(x=>[x.min_total,x.pulls])}catch(e){}
  if(MG&&MG.hasil)try{await dariGoogle(MG.hasil)}catch(e){toast(errMsg(e))}
  await start()}
const {vJuara,bindJuara}=window.koiJuara({$,rpc,toast,errMsg,render,owner,mfaOk});
const {vKeu,bindKeu,muatSaran}=window.koiKeuangan({$,G,esc,rp,rpc,toast,errMsg,head,render,owner,mfaOk,terkunci,tglWita,tanya,lampu});
boot();
})();
