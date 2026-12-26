/* Mahjong Koi (halaman member). Login sama dengan Kolam Koi. Semua skor & hadiah ditentukan server. */
(function(){
"use strict";
const CFG=window.KOLAM_CONFIG||{},M=window.MjInti;
const $=id=>document.getElementById(id);
const gerak=(f,...a)=>{const g=window.Gerak;if(g&&g[f])g[f](...a)}; // assets/gerak.js (umpan balik), aman bila tidak ada
const rasa=k=>{const r=window.MjRasa;if(r)r[k]()}; // rasa.js: bunyi + getar (Android & iPhone)
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const mmss=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
const rupiah=n=>"Rp"+Math.round(n||0).toLocaleString("id-ID");
const tgl=t=>new Date(t).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3400)}
const errMsg=e=>{const j=window.Gerak&&Gerak.pesanJaringan(e);if(j)return j;const m=(e&&e.message)||String(e);if(/Failed to fetch|NetworkError|Load failed/i.test(m))return "Koneksi internet bermasalah. Coba lagi.";return m};
const simpan=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const baca=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
const newId=()=>crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16));

let putus=false,belum=false,sb=null,uid=null,bukaId=null,me=null,board=null,view="lobi",tanya=null,G=null,hasil=null,busy=false,timer=0;

const wajah=window.MjUbin.wajah;

/* ---------- data ---------- */
async function rpc(fn,a){const {data,error}=await sb.rpc(fn,a||{});if(error)throw error;return data}
async function muat(){me=await rpc("mj_me");board=null;rpc("mj_board").then(b=>{board=b;if(view==="lobi")render()}).catch(()=>{})}

/* ---------- permainan ---------- */
function pasang(g){const simpanan=baca("mj-game");
  const moves=simpanan&&simpanan.id===g.id&&Array.isArray(simpanan.moves)?simpanan.moves:[];
  const geser=Date.now()-new Date(g.now).getTime();   // jam HP vs server
  const r=M.replay(g.board,moves);
  G={id:g.id,mode:g.mode,board:g.board,grid:M.grid(g.board),moves:r.ok?moves:[],alive:r.ok?r.alive:g.board.map(()=>true),
     mulai:new Date(g.started_at).getTime()+geser,pilih:-1,petunjuk:[]};
  simpan("mj-game",{id:G.id,moves:G.moves});view="main";hasil=null;render()}
const detik=()=>G?(Date.now()-G.mulai)/1000:0;
async function mulai(mode){if(busy)return;busy=true;
  let req=baca("mj-mulai");if(!req||req.mode!==mode)req={id:newId(),mode};simpan("mj-mulai",req);  // kiriman ulang memakai id yang sama
  try{const g=await rpc("mj_start",{p_id:req.id,p_mode:mode});simpan("mj-mulai",null);tanya=null;busy=false;pasang(g)}
  catch(e){toast(errMsg(e));if(!/Koneksi/.test(errMsg(e)))simpan("mj-mulai",null);render()}finally{busy=false}}
async function akhiri(menyerah){if(busy||!G)return;busy=true;render();
  try{const r=await rpc("mj_finish",{p_id:G.id,p_moves:G.moves,p_give_up:!!menyerah});
    simpan("mj-game",null);hasil=r;G=null;view="hasil";await muat().catch(()=>{})}
  catch(e){toast(errMsg(e))}finally{busy=false;render()}}
function ketuk(i){if(!G||busy)return;const el=document.querySelector(`[data-i="${i}"]`);
  if(!M.isFree(G.grid,G.alive,i)){el&&el.classList.remove("goyang");void(el&&el.offsetWidth);el&&el.classList.add("goyang");rasa("salah");toast("Ubin ini masih terkunci. Pilih ubin di tepi yang terbuka.");return}
  G.petunjuk=[];
  if(G.pilih===i){G.pilih=-1;rasa("urung");gambarPapan();return}
  if(G.pilih>=0&&G.board[G.pilih][3]===G.board[i][3]){const a=G.pilih;
    const kotak=k=>{const e=document.querySelector(`[data-i="${k}"]`);return e&&e.getBoundingClientRect()},ra=kotak(a),rb=kotak(i);   // posisi ubin sebelum papan digambar ulang (untuk efek)
    G.pilih=-1;G.alive[a]=G.alive[i]=false;G.moves.push([a,i]);rasa(G.moves.length===G.board.length/2?"menang":"cocok");
    if(window.MjEfek){if(G.moves.length===G.board.length/2)MjEfek.menang(document.querySelector(".papan"));else MjEfek.cocok(ra,rb,G.board[i][3])}
    simpan("mj-game",{id:G.id,moves:G.moves});gambarPapan();kesan([a,i],"lepas");gerak("bump",$("psg"));
    gerak("gembira",document.querySelector(`[data-i="${i}"]`),{n:8,jarak:24,bintang:true});
    if(G.moves.length===G.board.length/2)akhiri(false);return}
  G.pilih=i;rasa("tik");gambarPapan()}
function urungkan(){if(!G||!G.moves.length)return toast("Belum ada langkah untuk diurungkan.");const [a,b]=G.moves.pop();G.alive[a]=G.alive[b]=true;G.pilih=-1;G.petunjuk=[];simpan("mj-game",{id:G.id,moves:G.moves});gambarPapan();kesan([a,b],"balik");gerak("bump",$("psg"));rasa("urung")}
// Kelas animasi sekali jalan pada ubin tertentu (dibuang lagi supaya bisa diulang).
function kesan(ids,k){ids.forEach(i=>{const el=document.querySelector(`[data-i="${i}"]`);if(!el)return;el.classList.remove(k);void el.offsetWidth;el.classList.add(k);clearTimeout(el["_"+k]);el["_"+k]=setTimeout(()=>el.classList.remove(k),400)})}
function petunjuk(){if(!G)return;const p=M.freePairs(G.board,G.grid,G.alive);if(!p.length)return toast("Tidak ada pasangan bebas. Urungkan langkah.");
  G.petunjuk=p[Math.floor(Math.random()*p.length)];gambarPapan();rasa("tik")}

/* ---------- kunci game: tukar poin atau bayar QRIS (dicek kasir) ---------- */
async function bukaPoin(){if(busy)return;busy=true;bukaId=bukaId||newId();render();   // kiriman ulang memakai id yang sama
  try{await rpc("mj_unlock_points",{p_id:bukaId,p_game:"mahjong"});bukaId=null;tanya=null;toast("Mahjong Koi terbuka. Selamat main!");await muat()}
  catch(e){toast(errMsg(e));if(!/Koneksi/.test(errMsg(e)))bukaId=null}finally{busy=false;render()}}
// Dari galeri (screenshot bukti bayar), bukan kamera.
const pilihFoto=()=>new Promise((ok,gagal)=>{const i=document.createElement("input");i.type="file";i.accept="image/*";i.style.display="none";
  document.body.appendChild(i);i.addEventListener("change",()=>{const f=i.files&&i.files[0];i.remove();f?ok(f):gagal(new Error("Tidak ada foto"))});
  i.addEventListener("cancel",()=>{i.remove();gagal(new Error("batal"))});i.click()});
async function pakaiKode(){if(busy)return;const v=($("kode").value||"").trim();if(v.length<4)return toast("Ketik kode dari toko.");
  busy=true;render();try{await rpc("mj_code_use",{p_code:v});toast("Kode diterima. Mahjong Koi terbuka!");await muat()}
  catch(e){toast(errMsg(e))}finally{busy=false;render()}}
async function kirimBukti(){if(busy)return;let file;try{file=await pilihFoto()}catch(e){return}
  busy=true;render();toast("Mengirim bukti…");
  try{const foto=await window.KasirFoto.kecilkan(file),path=`${uid}/${newId()}.jpg`;
    const {error}=await sb.storage.from("bukti-game").upload(path,foto,{contentType:"image/jpeg",upsert:false});if(error)throw error;
    await rpc("mj_unlock_qris",{p_id:newId(),p_game:"mahjong",p_proof:path});toast("Bukti terkirim. Tunggu kasir mengecek.");await muat()}
  catch(e){toast(errMsg(e))}finally{busy=false;render()}}

/* ---------- tampilan ---------- */
const kepala=judul=>`<header class="top"><div class="brand"><a class="back" href="${view==="main"?"#":"../?tab=game"}" id="kembali" aria-label="${view==="main"?"Kembali ke lobi":"Kembali ke Kolam Koi"}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a><div><span class="tjap">TJAP DUA KOI</span><h1>${judul}</h1></div></div></header>`;

function vLobi(){const s=me,sisa=Math.max(0,s.ranked_per_day-s.ranked_today);
  if(!s.enabled)return kepala("Mahjong Koi")+`<section class="card"><h2>Sedang ditutup</h2><p class="small muted">Mahjong Koi sedang tidak dibuka. Coba lagi nanti.</p></section>`;
  if(s.blocked)return kepala("Mahjong Koi")+`<section class="card"><h2>Akses dihentikan</h2><p class="small muted">Akses Mahjong Koi untuk akun ini dihentikan sementara. Hubungi toko lewat WhatsApp.</p></section>`;
  if(s.gate&&!s.gate.open)return vKunci();
  const open=s.open?`<section class="card tanya"><h2>Permainan belum selesai</h2><p class="small muted">${s.open.mode==="harian"?"Main harian":"Latihan"} dimulai ${tgl(s.open.started_at)}. Lanjutkan sebelum ${Math.round(s.max_seconds/60)} menit sejak mulai.</p><button type="button" class="btn gold" id="lanjut">Lanjutkan</button></section>`:"";
  const hadiah=s.reward_on?`<div class="hadiah-panel"><span class="lbl">Hadiah bulan ini</span><b class="item">${esc(s.reward_item)}</b><div class="syarat"><span>Skor min. <b>${s.reward_min_score}</b></span><span>Sisa kuota <b>${s.reward_left_month}</b></span></div><p class="small">Selesaikan papan harian dengan skor itu. Selama kuota ada, pasti dapat. Maksimal sekali sebulan.</p>${s.eligible?"":`<p class="small bad">Hadiah khusus member yang sudah pernah memasukkan nota belanja di Kolam Koi.</p>`}</div>`:`<p class="small muted">Saat ini belum ada hadiah. Skor tetap masuk peringkat bulan ini.</p>`;
  const konfirmasi=tanya==="harian"?`<div class="card tanya" style="box-shadow:none"><p class="small"><b>Pakai 1 jatah main harian?</b> Gratis. Tidak memotong poin, kartu, atau voucher. Sisa jatah setelah ini: ${sisa-1}.</p><div class="row"><button type="button" class="btn" style="flex:1" id="ya">Ya, mulai</button><button type="button" class="btn ghost" style="flex:1" id="batal">Batal</button></div></div>`:"";
  const rows=board&&board.rows||[];
  return kepala("Mahjong Koi")+open+`<section class="card"><h2>Main harian</h2>
   <div class="angka3 dua"><div><b>${sisa}<small>/${s.ranked_per_day}</small></b><span>jatah hari ini</span></div><div><b>${s.best_month??"–"}</b><span>skor terbaik bulan ini</span></div></div>${hadiah}
   ${konfirmasi||`<button type="button" class="btn gold" id="harian"${sisa&&!busy?"":" disabled"}>${sisa?"Main harian":"Jatah hari ini habis"}</button>`}</section>
  <section class="card"><h2>Latihan</h2><p class="small muted">Main sepuasnya. Tidak masuk peringkat dan tidak ada hadiah.</p><button type="button" class="btn ghost" id="latihan"${busy?" disabled":""}>Main latihan</button></section>
  <section class="card"><h2>Cara main</h2><ol class="steps"><li>Ketuk dua ubin yang gambarnya sama untuk mengambilnya.</li><li>Ubin hanya bisa diambil kalau tidak tertutup ubin lain di atasnya, dan sisi kiri atau kanannya kosong. Ubin yang terkunci tampak lebih gelap.</li><li>Ambil semua 80 ubin. Papan selalu bisa diselesaikan; kalau buntu, pakai Urungkan.</li><li>Skor: 10 per pasangan. Papan selesai +1.000, ditambah bonus waktu kalau selesai di bawah 15 menit.</li></ol></section>
  <section class="card"><h2>Peringkat bulan ini</h2>${rows.length?`<ol class="peringkat">${rows.map((r,i)=>`<li class="${r.me?"aku":""}"><span class="no">${i+1}</span><span>${esc(r.n)}</span><b>${r.v}</b></li>`).join("")}</ol>`:(board||!(window.Gerak&&Gerak.pemuat)?`<p class="small muted">${board?"Belum ada yang menyelesaikan papan harian bulan ini.":"Memuat…"}</p>`:Gerak.pemuat("Menghitung peringkat…",true))}</section>
  ${s.recent.length?`<section class="card"><h2>Riwayat</h2><ol class="peringkat">${s.recent.map(r=>`<li><span class="no">${r.mode==="harian"?"H":"L"}</span><span class="small">${tgl(r.started_at)} · ${({selesai:"selesai",menyerah:"berhenti",kedaluwarsa:"waktu habis",ditolak:"ditolak"})[r.status]||r.status}${r.reward_code?" · dapat hadiah":""}</span><b>${r.score??"-"}</b></li>`).join("")}</ol></section>`:""}
  ${s.gate&&s.gate.locked?`<p class="catatan">Mahjong Koi terbuka untukmu ${s.gate.until?"sampai "+tgl(s.gate.until):"selamanya"}.</p>`:""}
  <p class="catatan">Tanpa taruhan, tanpa undian. Hadiah ditentukan skor dan kuota toko.</p>`}

function vKunci(){const g=me.gate,lama=g.days?`selama ${g.days} hari`:"selamanya",cukup=me.bank>=g.price_points;
  let h=kepala(g.name||"Mahjong Koi")+`<section class="card"><h2>Game ini terkunci</h2><p class="small">Buka sekali, lalu main ${lama}: main harian, latihan, dan peringkat.</p>${g.rejected?`<p class="small bad">Bukti bayar sebelumnya ditolak kasir: ${esc(g.rejected.note||"-")}. Kirim bukti yang benar di bawah.</p>`:""}</section>`;
  if(g.pending)return h+`<section class="card tanya"><h2>Bukti sedang dicek</h2><p class="small">Bukti bayar ${rupiah(g.pending.amount_rp)} terkirim ${tgl(g.pending.at)}. Kasir mencocokkan dengan uang masuk di QRIS toko. Setelah disetujui, game langsung terbuka.</p><button type="button" class="btn gold" id="cek"${busy?" disabled":""}>Cek lagi</button></section>`;
  if(g.price_points)h+=`<section class="card"><h2>Tukar poin</h2><p class="small">Pakai <b>${g.price_points} poin</b> Kolam Koi. Poinmu sekarang: <b>${me.bank}</b>.</p>${tanya==="poin"?`<div class="card tanya" style="box-shadow:none"><p class="small"><b>Pakai ${g.price_points} poin untuk membuka Mahjong Koi ${lama}?</b> Poin yang sudah dipakai tidak kembali.</p><div class="row"><button type="button" class="btn" style="flex:1" id="ya-poin"${busy?" disabled":""}>Ya, buka</button><button type="button" class="btn ghost" style="flex:1" id="batal">Batal</button></div></div>`:`<button type="button" class="btn gold" id="poin"${cukup&&!busy?"":" disabled"}>${cukup?`Buka dengan ${g.price_points} poin`:"Poin belum cukup"}</button>`}</section>`;
  if(g.price_rp)h+=`<section class="card"><h2>Bayar QRIS ${rupiah(g.price_rp)}</h2><ol class="steps"><li>Simpan gambar QRIS di bawah, lalu buka dari galeri di aplikasi bank atau e-wallet. Bisa juga scan dari HP lain.</li><li><span>Bayar tepat <b>${rupiah(g.price_rp)}</b>.</span></li><li>Screenshot layar "pembayaran berhasil", lalu kirim di sini.</li><li>Kasir mengecek uang masuk, lalu game terbuka.</li></ol>
   <div id="qris-box"><img class="qris" id="qris" src="../../booth/aset/qris.png" alt="QRIS Toko Teh Tjap Dua Koi"><a class="btn ghost sm" href="../../booth/aset/qris.png" download="QRIS-Tjap-Dua-Koi.png" style="display:grid;place-items:center;text-decoration:none">Simpan gambar QRIS</a></div>
   <button type="button" class="btn gold" id="bukti"${busy?" disabled":""}>Kirim screenshot bukti bayar</button></section>`;
  h+=`<section class="card"><h2>Punya kode dari toko?</h2><label for="kode">Kode akses<input id="kode" class="txt" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="MJ-XXXXXXXX"></label><button type="button" class="btn ghost" id="pakai-kode"${busy?" disabled":""}>Pakai kode</button></section>`;
  return h}

function vMain(){const total=G.board.length/2;
  return kepala(G.mode==="harian"?"Main harian":"Latihan")+`<section class="card meja" style="gap:10px">
   <div class="bar-main"><div class="info"><span>Waktu <b id="jam">${mmss(detik())}</b></span><span>Pasangan <b id="psg">${G.moves.length}/${total}</b></span></div>${tombolBisu()}</div>
   <div class="progres" aria-hidden="true"><i id="progres" style="transform:scaleX(${G.moves.length/total})"></i></div>
   <div class="alat"><button type="button" class="btn sm ghost" id="urung">Urungkan</button><button type="button" class="btn sm ghost" id="tunjuk">Petunjuk</button><button type="button" class="btn sm ghost" id="henti"${busy?" disabled":""}>Berhenti</button></div>
   <div id="macet" role="status" aria-live="polite"></div>
   <div class="papan" id="papan" role="group" aria-label="Papan ubin"></div></section>`}

const SPK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/>';
function tombolBisu(){const b=!!(window.MjRasa&&MjRasa.bisu);
  return `<button type="button" class="bisu" id="bisu" aria-pressed="${b}" aria-label="${b?"Nyalakan bunyi":"Matikan bunyi"}">${SPK}${b?'<path d="M17 9l5 6M22 9l-5 6"/>':'<path d="M17 9.5a4 4 0 0 1 0 5M19.5 7a7.5 7.5 0 0 1 0 10"/>'}</svg></button>`}
function gambarPapan(){const el=$("papan");if(!el||!G)return;
  const ps=getComputedStyle(el.parentElement),lebar=Math.min(el.parentElement.clientWidth-parseFloat(ps.paddingLeft)-parseFloat(ps.paddingRight)-2*parseFloat(getComputedStyle(el).paddingLeft),560),lebarW=Math.floor((lebar-6)/6.5),
    // HP mendatar: papan dibatasi tinggi layar supaya muat tanpa banyak menggulir (ubin tetap >= 44px agar mudah diketuk).
    lega=innerWidth>699&&innerHeight>699, // tablet: papan pas satu layar di bawah kepala halaman
    W=lega?Math.min(lebarW,Math.floor((innerHeight-(innerWidth>innerHeight?210:330))/10.6)):innerWidth>innerHeight?Math.min(lebarW,Math.max(44,Math.floor((innerHeight-110)/10.6))):lebarW,H=Math.round(W*1.3),d=Math.max(4,Math.round(W*.14));
  el.style.width=(6*W+2*d+4)+"px";el.style.height=(8*H+2*d+6)+"px";
  if(!el.childElementCount)el.innerHTML=G.board.map(([x,y,z,f],i)=>`<button type="button" class="ubin" data-i="${i}" style="left:${x*W-z*d+2*d}px;top:${y*H-z*d+2*d}px;width:${W-3}px;height:${H-4}px;z-index:${z*100+y*8+x}">${wajah(f)}</button>`).join("");
  el.querySelectorAll(".ubin").forEach(b=>{const i=+b.dataset.i,ada=G.alive[i],bebas=ada&&M.isFree(G.grid,G.alive,i);
    b.classList.toggle("hilang",!ada);b.classList.toggle("terkunci",ada&&!bebas);b.classList.toggle("pilih",i===G.pilih);
    b.classList.toggle("petunjuk",G.petunjuk.includes(i));b.tabIndex=ada?0:-1;b.disabled=!ada;
    b.setAttribute("aria-label",M.label(G.board[i][3])+(bebas?"":", terkunci")+(i===G.pilih?", dipilih":""));
    b.onclick=()=>ketuk(i)});
  $("psg").textContent=`${G.moves.length}/${G.board.length/2}`;$("progres").style.transform=`scaleX(${G.moves.length/(G.board.length/2)})`;
  const habis=G.moves.length<G.board.length/2&&!M.freePairs(G.board,G.grid,G.alive).length;
  $("macet").innerHTML=habis?`<div class="card macet" style="box-shadow:none;padding:12px"><p class="small"><b>Buntu: tidak ada pasangan bebas.</b> Urungkan beberapa langkah, atau berhenti dan simpan skor ${M.score(G.moves.length,G.board.length/2,detik())}.</p></div>`:""}

function vHasil(){const r=hasil,ok=r.status==="selesai";
  const judul={selesai:"Papan selesai",menyerah:"Permainan berhenti",kedaluwarsa:"Waktu habis",ditolak:"Hasil ditolak"}[r.status]||"Hasil";
  return kepala("Hasil")+`<section class="card hasil ${ok?"menang":"kalah"}">${ok?`<div class="sepasang" aria-hidden="true"><span class="ubin-hias">${wajah("n1")}</span><span class="ubin-hias">${wajah("n1")}</span></div>`:""}<h2>${judul}</h2>${r.status==="kedaluwarsa"?`<p class="small muted">Permainan melewati batas waktu, jadi tidak dihitung.</p>`:r.status==="ditolak"?`<p class="small muted">Langkah yang terkirim tidak cocok dengan papan. Tidak dihitung.</p>`:`<div class="skor">${r.score}</div><span class="small muted">skor ${r.mode==="harian"?"(masuk peringkat)":"latihan"}</span>
   <div class="angka3"><div><b>${mmss(r.seconds)}</b><span>waktu</span></div><div><b>${r.pairs}/40</b><span>pasangan</span></div><div><b>${ok?"Ya":"Belum"}</b><span>selesai</span></div></div>`}
   ${r.flag?`<p class="small wait">Permainan ini ditandai untuk diperiksa toko (${esc(r.flag)}), jadi tidak masuk peringkat.</p>`:""}
   ${r.reward_code?`<div class="voucher"><b>Hadiahmu</b><code>${esc(r.reward_code)}</code><span class="small muted">Voucher juga muncul di Hadiahku di Kolam Koi. Tunjukkan kode ini ke kasir.</span></div>`:r.reward_note?`<p class="small muted">${esc(r.reward_note)}</p>`:""}
   <button type="button" class="btn gold" id="lobi" style="width:100%">Kembali ke lobi</button></section>`}

function render(){const app=$("app");clearInterval(timer);
  if((!sb&&!putus)||belum){app.innerHTML=kepala("Mahjong Koi")+`<section class="card"><h2>Segera dibuka</h2><p class="small muted">Mahjong Koi belum disambungkan.</p></section>`;return}
  if(!me&&putus){app.innerHTML=kepala("Mahjong Koi")+`<section class="card"><h2>Sinyal lemah</h2><p class="small">Akunmu belum termuat. Jatah main dan poinmu aman.</p><button type="button" class="btn gold" id="ulang-muat">Muat ulang Mahjong</button></section>`;$("ulang-muat").onclick=()=>{if(!window.supabase)return location.reload();putus=false;$("app").innerHTML=kepala("Mahjong Koi")+`<p class="small muted" style="text-align:center;padding:30px 0">Memuat…</p>`;boot()};return}
  if(!me){app.innerHTML=kepala("Mahjong Koi")+`<section class="card">${PintuKolam.isi({judul:"Masuk dulu",teks:"<p>Mahjong Koi memakai akun Kolam Koi. Masuk pakai email atau nomor HP, lalu kembali ke sini. Ubinnya sudah kami tata.</p>",benda:PintuKolam.ubin(["d1","b3","n1","k8","w1"])})}</section>`;return}
  if(view==="main"&&G){if(app.dataset.v!=="main"){app.dataset.v="main";gerak("layar",app)}app.innerHTML=vMain();gambarPapan();if(!(history.state&&history.state.mj))history.pushState({mj:1},"");
    $("urung").onclick=urungkan;const ubahBisu=()=>{if(!window.MjRasa)return;MjRasa.setBisu(!MjRasa.bisu);$("bisu").outerHTML=tombolBisu();$("bisu").onclick=ubahBisu;$("bisu").focus()};$("bisu").onclick=ubahBisu;$("tunjuk").onclick=petunjuk;$("henti").onclick=()=>{if(confirm("Berhenti sekarang? Skor dihitung dari pasangan yang sudah diambil."+(G.mode==="harian"?" Jatah harian tetap terpakai.":"")))akhiri(true)};
    $("kembali").onclick=e=>{e.preventDefault();if(history.state&&history.state.mj)return history.back();view="lobi";render()};
    timer=setInterval(()=>{const j=$("jam");if(j)j.textContent=mmss(detik())},1000);return}
  if(view==="hasil"&&hasil){app.dataset.v="hasil";app.innerHTML=vHasil();$("lobi").onclick=()=>{view="lobi";render()};
    if(!hasil._hore){hasil._hore=1;if(hasil.status==="selesai"){gerak("gembira",app.querySelector(".hasil h2"),{n:28});gerak("stempel","茶");gerak("hitung",app.querySelector(".skor"))}else gerak("getar",[30,60,30])}return}
  if(app.dataset.v!==view+(me&&me.gate&&!me.gate.open?"k":"")){app.dataset.v=view+(me&&me.gate&&!me.gate.open?"k":"");gerak("layar",app)}
  view="lobi";app.innerHTML=vLobi();
  const on=(id,f)=>{const b=$(id);if(b)b.onclick=f};
  on("lanjut",()=>pasang(me.open));on("harian",()=>{tanya="harian";render()});on("batal",()=>{tanya=null;render()});
  on("ya",()=>mulai("harian"));on("latihan",()=>mulai("latihan"));
  on("poin",()=>{tanya="poin";render()});on("ya-poin",bukaPoin);on("bukti",kirimBukti);on("pakai-kode",pakaiKode);
  on("cek",async()=>{busy=true;render();try{await muat()}catch(e){toast(errMsg(e))}finally{busy=false;render()}});
  const q=$("qris");if(q)q.onerror=()=>{$("qris-box").innerHTML=`<p class="small bad">Gambar QRIS toko belum dipasang. Bayar langsung di kasir, lalu kirim screenshot buktinya di sini.</p>`}}
function ubahUkuran(){const el=$("papan");if(el){el.innerHTML="";gambarPapan()}}

async function boot(){if(!CFG.supabaseUrl||!CFG.supabaseKey){render();return}
  if(!window.supabase){putus=true;render();return} // pustaka gagal dimuat = sinyal, bukan "Segera dibuka"
  // storageKey sama dengan Kolam Koi: sekali masuk di Kolam Koi, langsung bisa main di sini.
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-auth"},...(window.Gerak?{global:{fetch:Gerak.fetchBatas(20000)}}:{})}); // batas waktu jaringan: "Sinyal lemah, coba lagi."
  try{const {data}=await sb.auth.getSession();if(data.session){uid=data.session.user.id;await muat()}}
  catch(e){if(/mj_me|schema cache|does not exist|PGRST202/i.test(errMsg(e)+(e&&e.code||"")))belum=true;else{putus=true;toast(errMsg(e))}}  // sinyal putus: tombol Coba lagi, bukan "Masuk dulu". SQL Mahjong belum dipasang: "Segera dibuka"
  render()}
addEventListener("resize",ubahUkuran);
// Tombol Back HP saat main: kembali ke lobi (langkah tersimpan di HP, bisa dilanjutkan), bukan keluar halaman.
addEventListener("popstate",()=>{if(view==="main"&&G){view="lobi";render();muat().then(render).catch(()=>{})}});
boot();
})();
