/* Mahjong 4 Pemain (aturan Hong Kong, 2-4 kursi: member dan komputer). Semua aturan & tangan lawan ada di server (mh_*). */
(function(){
"use strict";
const CFG=window.KOLAM_CONFIG||{},U=window.MjUbin;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rupiah=n=>"Rp"+Math.round(n||0).toLocaleString("id-ID");
const tgl=t=>new Date(t).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3400)}
const errMsg=e=>{const j=window.Gerak&&Gerak.pesanJaringan(e);if(j)return j;const m=(e&&e.message)||String(e);if(/Failed to fetch|NetworkError|Load failed/i.test(m))return "Koneksi internet bermasalah. Coba lagi.";return m};
const newId=()=>crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16));
const ANGIN=["Timur","Selatan","Barat","Utara"],AKSI={menang:"Menang!",pung:"Pung",kong:"Kong",chow:"Chow",lewat:"Lewat"};

let pilihSaat=0,putus=false,sb=null,uid=null,me=null,V=null,pilih=null,pilihI=-1,busy=false,poll=0,jam=0,belum=false,tanyaPoin=false,geser=0;
const URL_ROOM=(()=>{try{return (new URLSearchParams(location.search).get("room")||"").toUpperCase().slice(0,12)}catch(e){return ""}})();

/* ---------- gerak: animasi sekali per kejadian (meja digambar ulang tiap ada perubahan) ---------- */
const gerak=(f,...a)=>{const g=window.Gerak;if(g&&g[f])g[f](...a)};
const sudah=new Set(),sekali=k=>!sudah.has(k)&&!!sudah.add(k);
let nanti=[];   // efek (konfeti, getar) yang dijalankan setelah HTML terpasang
/* ---------- bunyi (game-bersama/rangka.js): beda keadaan lama dan baru dari server menentukan bunyinya ---------- */
const bunyi=(f,...a)=>{const R=window.GameRangka,A=navigator.userActivation;if(R&&(!A||A.hasBeenActive))R.Bunyi[f](...a)};   // sebelum sentuhan pertama diam, supaya bunyi tidak menumpuk lalu keluar bersamaan
const tombolBunyi=()=>window.GameRangka?GameRangka.tombolBisu("bisu"):"";
let buangKu=false;   // buanganku sudah berbunyi saat diketuk
const giliranKu=v=>v.hand.phase==="buang"&&v.seats.some(s=>s.me&&s.seat===v.hand.turn);
const tawaran=v=>v.hand.phase==="klaim"&&(v.actions||[]).some(x=>x.a!=="buang")?[v.hand.wall_left,v.hand.discard_seat,v.hand.discard]+"":"";
function suara(a,b){if(!a||!a.room||a.room.id!==b.room.id)return;
  if(b.room.status==="selesai"){if(a.room.status!=="selesai")bunyi(b.seats.slice().sort((x,y)=>y.score-x.score)[0].me?"menang":"bagus");return}
  if(b.room.status!=="main"||!b.hand)return;
  if(!a.hand||a.room.hand_no!==b.room.hand_no){buangKu=false;bunyi("bagi",6,90);if(giliranKu(b))setTimeout(()=>bunyi("tik"),900);return}
  const r=b.hand.phase==="selesai"&&b.hand.result;
  if(r){if(a.hand.phase!=="selesai")bunyi(r.seri?"taruh":b.seats.some(s=>s.me&&s.seat===r.winner)?"menang":"kalah");return}
  const naik=k=>b.seats.filter(s=>{const l=a.seats.find(x=>x.seat===s.seat);return l&&s[k].length>l[k].length}),dibuang=naik("discards");
  if(naik("melds").length)bunyi("bagus");
  else if(dibuang.some(s=>!s.me||!buangKu))bunyi("taruh");
  if(dibuang.some(s=>s.me))buangKu=false;
  if(tawaran(b)&&tawaran(b)!==tawaran(a))[220,360].forEach(t=>setTimeout(()=>bunyi("tik"),t));   // bisa pung/kong/chow/menang: dua ketukan
  else if(giliranKu(b)&&!giliranKu(a))setTimeout(()=>bunyi("tik"),220)}
async function rpc(fn,a){const {data,error}=await sb.rpc(fn,a||{});if(error)throw error;return data}

/* ---------- ubin ---------- */
const ubin=(t,cls="",attr="")=>`<span class="u4 ${cls}" ${attr} title="${t?esc(U.label(t)):"tertutup"}">${t?U.wajah(t):""}</span>`;
const set=m=>{const k=m.k;if(!k)return `<span class="set">${ubin(null,"kecil tutup")}${ubin(null,"kecil tutup")}${ubin(null,"kecil tutup")}${ubin(null,"kecil tutup")}</span>`;
  const n=+k.slice(1),s=k[0],ts=m.t==="C"?[k,s+(n+1),s+(n+2)]:Array(m.t==="K"?4:3).fill(k);
  return `<span class="set">${ts.map(t=>ubin(t,"kecil")).join("")}</span>`};

const kom=s=>s.bot?` <span class="small muted">· komputer</span>`:"";   // kursi komputer selalu ditandai

/* ---------- data ---------- */
function ambil(v){if(!v||v.same)return false;if(v.now)geser=Date.now()-new Date(v.now).getTime();
  if(!V||!v.room||V.room.version!==v.room.version){pilih=null;pilihI=-1}if(v.room)suara(V,v);V=v;return true}   // meja berubah: pilihan lama tidak berlaku
async function muatMe(){me=await rpc("mh_me")}
async function segarkan(){if(!V||!V.room||!V.room.id)return;
  try{const v=await rpc("mh_state",{p_room:V.room.id,p_version:V.room.version});if(ambil(v))render()}
  catch(e){if(/tidak ada di room/i.test(errMsg(e))){V=null;await muatMe().catch(()=>{});render()}}}
function mulaiPoll(){clearInterval(poll);poll=setInterval(()=>{if(!document.hidden&&!busy)segarkan()},1300)}
async function bukaRoom(id){const v=await rpc("mh_state",{p_room:id,p_version:0});ambil(v);mulaiPoll();render()}
async function aksi(a,t){if(busy||!V)return;busy=true;
  try{const v=await rpc("mh_act",{p_room:V.room.id,p_version:V.room.version,p:t?{a,t}:{a}});pilih=null;pilihI=-1;ambil(v);if(v.stale)toast("Meja baru saja berubah. Lihat lagi, lalu pilih.")}
  catch(e){buangKu=false;bunyi("salah");toast(errMsg(e));segarkan()}finally{busy=false;render()}}
const buang=t=>{if(busy)return;buangKu=true;bunyi("taruh");aksi("buang",t)};
// Jangan render ulang sebelum fn jalan: isi kolom (kode, pilihan room) akan hilang.
// Setelah render berikutnya, gulir ke kartu "Jadi tuan rumah".
const keAtas=()=>setTimeout(()=>scrollTo({top:0,behavior:"smooth"}),0);
async function jalan(fn){if(busy)return;busy=true;document.querySelectorAll("#app button").forEach(b=>b.disabled=true);try{await fn()}catch(e){toast(errMsg(e))}finally{busy=false;render()}}

/* ---------- kredit room (poin / QRIS / kode) ---------- */
const pilihFoto=()=>new Promise((ok,gagal)=>{const i=document.createElement("input");i.type="file";i.accept="image/*";i.style.display="none";
  document.body.appendChild(i);i.addEventListener("change",()=>{const f=i.files&&i.files[0];i.remove();f?ok(f):gagal(new Error("Tidak ada foto"))});
  i.addEventListener("cancel",()=>{i.remove();gagal(new Error("batal"))});i.click()});
const kirimBukti=()=>jalan(async()=>{let f;try{f=await pilihFoto()}catch(e){return}
  const foto=await window.KasirFoto.kecilkan(f),path=`${uid}/${newId()}.jpg`;
  const {error}=await sb.storage.from("bukti-game").upload(path,foto,{contentType:"image/jpeg",upsert:false});if(error)throw error;
  await rpc("mj_unlock_qris",{p_id:newId(),p_game:"mahjong4",p_proof:path});toast("Bukti terkirim. Tunggu kasir mengecek.");await muatMe()});
function vKredit(){const g=me.credit;if(!g||!g.locked||g.open)return "";
  if(g.pending)return `<section class="card tanya"><h2>Bukti bayar sedang dicek</h2><p class="small">Bukti ${rupiah(g.pending.amount_rp)} terkirim ${tgl(g.pending.at)}. Setelah kasir menyetujui, kamu bisa membuat room.</p><button type="button" class="btn gold" id="cek"${busy?" disabled":""}>Cek lagi</button></section>`;
  let h=`<section class="card"><h2>Buka 1 room</h2><p class="small">Tuan rumah membayar 1 room. Teman yang kamu undang main gratis.</p>${g.rejected?`<p class="small bad">Bukti sebelumnya ditolak: ${esc(g.rejected.note||"-")}.</p>`:""}`;
  if(g.price_points){const cukup=me.bank>=g.price_points;
    h+=tanyaPoin?`<div class="card tanya" style="box-shadow:none"><p class="small"><b>Pakai ${g.price_points} poin untuk 1 room?</b> Poin tidak kembali.</p><div class="row"><button type="button" class="btn" style="flex:1" id="ya-poin">Ya, pakai poin</button><button type="button" class="btn ghost" style="flex:1" id="batal-poin">Batal</button></div></div>`
      :`<button type="button" class="btn gold" id="poin"${cukup&&!busy?"":" disabled"}>${cukup?`Pakai ${g.price_points} poin (punya ${me.bank})`:`Poin belum cukup (punya ${me.bank} dari ${g.price_points})`}</button>`}
  if(g.price_rp)h+=`<h3 style="margin:6px 0 0">Bayar QRIS ${rupiah(g.price_rp)}</h3><ol class="steps"><li>Simpan gambar QRIS, buka dari galeri di aplikasi bank/e-wallet.</li><li><span>Bayar tepat <b>${rupiah(g.price_rp)}</b>.</span></li><li>Kirim screenshot bukti berhasil. Kasir mengecek.</li></ol>
    <div id="qris-box"><img class="qris" id="qris" src="../../booth/aset/qris.png" alt="QRIS toko"><a class="btn ghost sm" href="../../booth/aset/qris.png" download="QRIS-Tjap-Dua-Koi.png" style="display:grid;place-items:center;text-decoration:none">Simpan gambar QRIS</a></div>
    <button type="button" class="btn gold" id="bukti"${busy?" disabled":""}>Kirim screenshot bukti bayar</button>`;
  h+=`<label for="kode">Punya kode dari toko?<input id="kode" class="txt" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="MJ-XXXXXXXX"></label><button type="button" class="btn ghost" id="pakai-kode"${busy?" disabled":""}>Pakai kode</button></section>`;
  return h}

/* ---------- tampilan ---------- */
const kepala=judul=>`<header class="top"><div class="brand"><a class="back" href="../?tab=game" aria-label="Kembali ke Kolam Koi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a><div><span class="tjap">TJAP DUA KOI</span><h1>${judul}</h1></div>${tombolBunyi()}</div></header>`;

function vLobi(){const g=me.credit,bisa=!g||!g.locked||g.open;
  const masuk=`<section class="card"><h2>Diundang teman?</h2><p class="small muted">Isi kalau temanmu sudah membuat room dan memberimu kodenya. Tuan rumah tidak perlu mengisi ini.</p><label for="kode-room">Kode room<input id="kode-room" class="txt" autocomplete="off" autocapitalize="characters" maxlength="10" placeholder="R-XXXXX" value="${esc(URL_ROOM)}"></label><button type="button" class="btn" id="masuk"${busy?" disabled":""}>Masuk room</button></section>`;
  return kepala("Mahjong 4 Pemain")+(URL_ROOM?masuk:"")+`<section class="card"><h2>Jadi tuan rumah</h2><p class="small">Kamu membuat room, lalu mengundang 1–3 teman member. ${me.komputer?"Kursi kosong bisa diisi komputer, jadi kamu juga bisa main tanpa teman. ":""}Mahjong aturan Hong Kong.</p>
   ${bisa?`<label for="tangan">Jumlah tangan<select id="tangan"><option value="4">4 tangan (±30 menit)</option><option value="8">8 tangan</option><option value="16">16 tangan (putaran penuh)</option></select></label>
   <label for="faan">Faan minimal untuk menang<select id="faan"><option value="0">0 · bebas (cocok untuk pemula)</option><option value="1">1</option><option value="3">3 · aturan rumah Hong Kong</option></select></label>
   <button type="button" class="btn gold" id="buat"${busy?" disabled":""}>Buat room</button>`:""}</section>
  ${vKredit()}
  ${URL_ROOM?"":masuk}
  <section class="card"><h2>Cara main singkat</h2><ol class="steps"><li>Tiap giliran kamu mendapat 1 ubin, lalu buang 1 ubin.</li><li>Menang: 4 set (3 ubin berurutan atau 3 ubin sama) + 1 pasang.</li><li>Ubin buangan orang lain bisa diambil: Pung (3 sama), Kong (4 sama), Chow (urutan, hanya dari pemain sebelummu, khusus 4 pemain), atau langsung Menang.</li><li>Bunga langsung disisihkan dan diganti. Faan menambah nilai tangan.</li></ol><a class="btn" style="display:grid;place-items:center;text-decoration:none" href="cara-main.html">Baca cara main lengkap</a></section>
  <p class="catatan">Tanpa taruhan. Skor hanya angka di dalam game: tidak bisa ditukar poin, voucher, atau uang.</p>`}

function vRuang(){const r=V.room,S=V.seats,bisaKom=r.host&&"bot" in S[0],nKom=S.filter(s=>s.bot).length,link=location.origin+location.pathname+"?room="+r.code;
  const wa="https://wa.me/?text="+encodeURIComponent(`Main Mahjong bareng di Kolam Koi! Kode room: ${r.code}\n${link}`);
  return kepala("Room "+esc(r.code))+`<section class="card"><h2>Undang teman</h2><div class="kode-room${sekali(r.id+":kode")?" anim":""}">${esc(r.code)}</div>
   <p class="small muted">Teman harus member Kolam Koi. Mereka masuk lewat link ini atau ketik kodenya.</p>
   <a class="btn gold" style="display:grid;place-items:center;text-decoration:none" href="${esc(wa)}" target="_blank" rel="noopener">Kirim lewat WhatsApp</a></section>
  <section class="card"><h2>Pemain (${S.length}/4)</h2><ol class="peringkat">${[0,1,2,3].map(i=>{const s=S.find(x=>x.seat===i);return `<li class="${s&&s.me?"aku":""}"><span class="no">${i+1}</span><span>${s?esc(s.name)+(s.host?" · tuan rumah":"")+kom(s):`<span class="muted">kosong</span>`}</span><b></b></li>`}).join("")}</ol>
   <p class="small muted">${r.max_hands} tangan · faan minimal ${r.min_faan}. ${S.length<4?"Kalau mulai dengan 2-3 pemain dipakai aturan 3 pemain (Sanma): Karakter 2-8 tidak dipakai dan tidak ada Chow.":"4 pemain: aturan Hong Kong penuh."}</p>
   ${bisaKom?`<div class="aksi">${S.length<4?`<button type="button" class="btn ghost" id="tambah-kom"${busy?" disabled":""}>Tambah komputer</button>`:""}${nKom?`<button type="button" class="btn ghost" id="lepas-kom"${busy?" disabled":""}>Lepas komputer</button>`:""}</div>${S.length===4&&nKom?`<p class="small muted">Teman masih bisa masuk lewat kode. Ia mengganti satu komputer.</p>`:""}`:""}
   <p class="small">Belum pernah main? <a href="cara-main.html" target="_blank" rel="noopener">Baca cara main lengkap</a> sebelum mulai.</p>
   ${r.host?`<button type="button" class="btn gold" id="mulai"${S.length>=2&&!busy?"":" disabled"}>${S.length>=2?"Mulai main":bisaKom?"Butuh minimal 2 pemain":"Tunggu minimal 1 teman"}</button>`:`<p class="small">Menunggu tuan rumah memulai…</p>`}
   <button type="button" class="btn ghost" id="keluar"${busy?" disabled":""}>${r.host?"Batalkan room":"Keluar dari room"}</button></section>`}

function sisa(){const d=V.hand&&V.hand.deadline;if(!d)return "";const s=Math.max(0,Math.round((new Date(d).getTime()+geser-Date.now())/1000));return s+" dtk"}
function vMeja(){const r=V.room,h=V.hand,S=V.seats,aku=S.find(s=>s.me),lain=[];
  for(let i=1;i<4;i++){const s=S.find(x=>x.seat===(aku.seat+i)%4);if(s)lain.push(s)}
  const nama=n=>{const s=S.find(x=>x.seat===n);return s?esc(s.name):"-"};
  const kunci=V.room.id+":"+r.hand_no+":",akhir=(arr,k)=>arr.map((t,i)=>ubin(t,"mini"+(i===arr.length-1&&sekali(k+arr.length)?" jatuh":""))).join("");
  const kursi=s=>`<section class="lawan${h.turn===s.seat?" giliran":""}${h.discard_seat===s.seat&&h.phase==="klaim"?" buang":""}">
     <div class="row"><b>${esc(s.name)} <span class="small muted">${ANGIN[s.wind-1]||""}${s.seat===r.dealer?" · bandar":""}${s.bot?" · komputer":""}</span></b><span class="small">${s.score} · ${s.count} ubin${s.flowers.length?` · ${s.flowers.length} bunga`:""}</span></div>
     ${s.melds.length?`<div class="sets">${s.melds.map(set).join("")}</div>`:""}
     <div class="buangan">${akhir(s.discards,kunci+"x"+s.seat+":")}</div></section>`;
  const tengah=h.phase==="klaim"?`<div class="tengah">${ubin(h.discard,"besar"+(sekali(kunci+"b"+h.wall_left+h.discard_seat+h.discard)?" jatuh":""))}<div><b>${nama(h.discard_seat)}</b> ${h.kind==="rampok"?"menambah kong":"membuang"} <b>${esc(U.label(h.discard))}</b><br><span class="small muted">Menunggu ${h.waiting} pemain · <span data-sisa>${sisa()}</span></span></div></div>`
    :h.phase==="buang"?`<div class="tengah"><div>${h.turn===aku.seat?`<b>Giliranmu.</b> Pilih ubin, lalu ketuk lagi untuk membuang.`:`Giliran <b>${nama(h.turn)}</b>`}<br><span class="small muted">Sisa tembok ${h.wall_left} · <span data-sisa>${sisa()}</span></span></div></div>`:"";
  const A=V.actions||[],klaim=A.filter(x=>x.a!=="buang"),baruKlaim=klaim.length&&sekali(kunci+"a"+V.room.version);
  if(baruKlaim)nanti.push(()=>gerak("getar",klaim.some(x=>x.a==="menang")?"hore":[15,40,15]));
  const tombol=klaim.map(x=>`<button type="button" class="btn${x.a==="menang"?" gold":x.a==="lewat"?" ghost":""}${baruKlaim?" muncul":""}" data-a="${x.a}" data-t="${esc(x.t||"")}"${busy?" disabled":""}>${AKSI[x.a]}${x.t&&x.a==="chow"?" "+chowTeks(x.t):x.t&&x.a==="kong"?" "+esc(U.label(x.t)):""}</button>`).join("");
  const bolehBuang=A.some(x=>x.a==="buang"),tangan=(V.mine||[]).slice(),ld=h.last_draw,i0=ld?tangan.lastIndexOf(ld):-1;
  if(i0>=0)tangan.splice(i0,1);
  const giliranBaru=h.phase==="buang"&&h.turn===aku.seat&&sekali(kunci+"g"+h.wall_left);if(giliranBaru)nanti.push(()=>gerak("getar",[15,40,15]));
  const datang=ld&&i0>=0&&sekali(kunci+"d"+h.wall_left+ld);
  return `<div class="meja-atas"><span>Angin ronde <b>${ANGIN[r.round_wind-1]}</b></span><span>Tangan <b>${r.hand_no}/${r.max_hands}</b></span><a href="cara-main.html" target="_blank" rel="noopener" class="small">Aturan</a>${tombolBunyi()}</div>
   ${lain.map(kursi).join("")}
   ${tengah}
   <section class="aku${h.turn===aku.seat?" giliran":""}${giliranBaru?" baru-giliran":""}"><div class="row"><b>${esc(aku.name)} <span class="small muted">${ANGIN[aku.wind-1]||""}${aku.seat===r.dealer?" · bandar":""}</span></b><span class="small">${aku.score} poin game</span></div>
     ${aku.melds.length||aku.flowers.length?`<div class="sets">${aku.melds.map(set).join("")}${aku.flowers.map(t=>ubin(t,"kecil")).join("")}</div>`:""}
     <div class="tangan${bolehBuang?" bisa":""}">${tangan.map((t,i)=>ubin(t,pilihI===i?"naik":"",`data-t="${t}" data-i="${i}" role="button" tabindex="0"`)).join("")}${ld&&i0>=0?`<span class="jarak"></span>${ubin(ld,"diambil"+(pilihI===99?" naik":"")+(datang?" datang":""),`data-t="${ld}" data-i="99" role="button" tabindex="0"`)}`:""}</div>
     ${tombol?`<div class="aksi">${tombol}</div>`:""}
     ${bolehBuang&&pilih?`<button type="button" class="btn" id="buang" style="width:100%">Buang ${esc(U.label(pilih))}</button>`:""}
     <div class="buangan">${akhir(aku.discards,kunci+"x"+aku.seat+":")}</div></section>
   ${vHasil()}
   ${S.every(s=>s.me||s.bot)?`<button type="button" class="btn ghost" id="keluar"${busy?" disabled":""}>Akhiri room</button>`:""}`}
const chowTeks=t=>{const s=t[0],n=+t.slice(1);return `${n}-${n+1}-${n+2}`};
function vHasil(){const h=V.hand;if(h.phase!=="selesai"||!h.result)return "";const x=h.result,S=V.seats,nama=n=>{const s=S.find(y=>y.seat===n);return s?esc(s.name):"-"};
  const aku=S.find(s=>s.me),pertama=sekali(V.room.id+":"+V.room.hand_no+":h");
  if(pertama)nanti.push(x.seri?()=>gerak("getar","ketuk"):x.winner===aku.seat?()=>{window.MjEfek&&MjEfek.menang(document.querySelector(".hasil-tangan"));gerak("gembira",document.querySelector(".hasil-tangan h2"),{n:28});gerak("stempel","和");gerak("getar","hore")}:()=>gerak("getar",[30,60,30]));
  const anim=pertama?" anim":"";
  if(x.seri)return `<section class="card hasil-tangan seri${anim}"><h2>Seri</h2><p class="small">Tembok habis, tidak ada yang menang. Bandar tetap.</p><p class="small muted">Tangan berikutnya <span data-sisa>${sisa()}</span></p></section>`;
  return `<section class="card hasil-tangan ${x.winner===aku.seat?"menang":"kalah"}${anim}"><h2>${x.winner===aku.seat?"Kamu menang!":nama(x.winner)+" menang"}</h2><p class="small">${x.self?"Menang sendiri (ambil dari tembok)":`Dari buangan ${nama(x.from)}`} · <b>${x.faan} faan</b> = ${x.points} poin game</p>
   <div class="sets">${(x.melds||[]).map(set).join("")}</div><div class="tangan">${(x.hand||[]).map(t=>ubin(t,"kecil")).join("")}</div>
   <ul class="faan">${x.items.map(([n,f])=>`<li><span>${esc(n)}</span><b>${f}</b></li>`).join("")}</ul>
   <p class="small">${S.map(s=>`${esc(s.name)} ${x.pay[s.seat]>0?"+":""}${x.pay[s.seat]}`).join(" · ")}</p>
   <p class="small muted">${V.room.hand_no>=V.room.max_hands?"Room selesai":"Tangan berikutnya"} <span data-sisa>${sisa()}</span></p></section>`}
function vSelesai(){const S=V.seats.slice().sort((a,b)=>b.score-a.score),baru=sekali(V.room.id+":selesai");
  if(baru)nanti.push(S[0].me?()=>{gerak("gembira",document.querySelector(".hasil h2"),{n:32});gerak("getar","hore")}:()=>gerak("getar","sukses"));
  return kepala("Room "+esc(V.room.code))+`<section class="card hasil"><h2>Room selesai</h2><ol class="peringkat" style="width:100%">${S.map((s,i)=>`<li class="${baru?"masuk":""}${s.me?" aku":""}" style="animation-delay:${i*.08}s"><span class="no">${i+1}</span><span>${esc(s.name)}${kom(s)}</span><b>${s.score}</b></li>`).join("")}</ol>
   <p class="small muted">${V.history.length} tangan dimainkan. Skor hanya untuk seru-seruan.</p><button type="button" class="btn gold" id="lagi" style="width:100%">Kembali ke lobi</button></section>`}

function render(){const app=$("app");clearInterval(jam);tampil(app);const ef=nanti;nanti=[];setTimeout(()=>ef.forEach(f=>f()),0)}
function tampil(app){const lyr=(V&&V.room&&V.room.status)||"lobi";if(app.dataset.v!==lyr){app.dataset.v=lyr;gerak("layar",app)}
  if((!sb&&!putus)||belum){app.innerHTML=kepala("Mahjong 4 Pemain")+`<section class="card"><h2>Segera dibuka</h2><p class="small muted">Mahjong 4 Pemain belum disambungkan.</p></section>`;return}
  if(!me&&putus){app.innerHTML=kepala("Mahjong 4 Pemain")+`<section class="card"><h2>Sinyal lemah</h2><p class="small">Akunmu belum termuat. Jatah main dan poinmu aman.</p><button type="button" class="btn gold" id="ulang-muat">Muat ulang meja</button></section>`;$("ulang-muat").onclick=()=>{if(!window.supabase)return location.reload();putus=false;$("app").innerHTML=kepala("Mahjong 4 Pemain")+`<p class="small muted" style="text-align:center;padding:30px 0">Memuat…</p>`;boot()};return}
  if(!me){app.innerHTML=kepala("Mahjong 4 Pemain")+`<section class="card">${PintuKolam.isi({judul:"Masuk dulu",teks:"<p>Mahjong 4 Pemain memakai akun Kolam Koi. Masuk pakai email atau nomor HP, lalu kembali ke sini. Kursimu masih kosong.</p>",benda:PintuKolam.ubin(["w1","w2","x","w3","w4"])})}</section>`;return}
  const st=V&&V.room&&V.room.status;
  if(st==="lobi"){app.innerHTML=vRuang();ikat();return}
  if(st==="main"){app.innerHTML=vMeja();ikat();const detak=()=>document.querySelectorAll("[data-sisa]").forEach(el=>{const t=sisa();el.textContent=t;el.classList.toggle("mepet",parseInt(t,10)<=10)});detak();jam=setInterval(detak,1000);return}
  if(st==="selesai"){app.innerHTML=vSelesai();ikat();return}
  if(st==="batal"){toast("Room dibatalkan tuan rumah.");V=null;clearInterval(poll)}
  app.innerHTML=vLobi();ikat()}

function ikat(){const on=(id,f)=>{const b=$(id);if(b)b.onclick=f};
  on("buat",()=>jalan(async()=>{const v=await rpc("mh_room_create",{p_max_hands:+$("tangan").value,p_min_faan:+$("faan").value});ambil(v);mulaiPoll()}));
  on("masuk",()=>jalan(async()=>{const k=$("kode-room").value.trim();if(k.length<3)throw new Error("Ketik kode room dari temanmu.");const v=await rpc("mh_room_join",{p_code:k});ambil(v);mulaiPoll()}));
  on("mulai",()=>jalan(async()=>{const v=await rpc("mh_room_start",{p_room:V.room.id});ambil(v)}));
  on("tambah-kom",()=>jalan(async()=>ambil(await rpc("mh_room_bot",{p_room:V.room.id,p_tambah:true}))));on("lepas-kom",()=>jalan(async()=>ambil(await rpc("mh_room_bot",{p_room:V.room.id,p_tambah:false}))));
  on("keluar",()=>{if(!confirm(V.room.status==="main"?"Akhiri room sekarang? Permainan ini tidak bisa dilanjutkan."+(me.credit&&me.credit.locked?" Kredit room sudah terpakai.":""):V.room.host?"Batalkan room ini? Kredit belum terpakai.":"Keluar dari room?"))return;jalan(async()=>{await rpc("mh_room_leave",{p_room:V.room.id});V=null;clearInterval(poll);await muatMe()})});
  on("lagi",()=>jalan(async()=>{V=null;clearInterval(poll);await muatMe()}));
  on("cek",()=>jalan(muatMe));on("bukti",kirimBukti);
  on("poin",()=>{tanyaPoin=true;render()});on("batal-poin",()=>{tanyaPoin=false;render()});
  on("ya-poin",()=>jalan(async()=>{await rpc("mj_unlock_points",{p_id:newId(),p_game:"mahjong4"});tanyaPoin=false;toast("1 room terbuka. Buat room sekarang.");await muatMe();keAtas()}));
  on("pakai-kode",()=>jalan(async()=>{const v=($("kode").value||"").trim();if(v.length<4)throw new Error("Ketik kode dari toko.");await rpc("mj_code_use",{p_code:v});toast("Kode diterima. Buat room sekarang.");await muatMe();keAtas()}));
  const q=$("qris");if(q)q.onerror=()=>{$("qris-box").innerHTML=`<p class="small bad">Gambar QRIS belum tersedia. Bayar di kasir.</p>`};
  document.querySelectorAll(".tangan.bisa [data-t]").forEach(el=>{el.onclick=()=>{const t=el.dataset.t,i=+el.dataset.i;if(pilihI===i){if(Date.now()-pilihSaat<300)return;el.classList.add("terbang");window.MjEfek&&MjEfek.satu(el.getBoundingClientRect(),t);buang(t)}else{pilih=t;pilihI=i;pilihSaat=Date.now();bunyi("tik");render()}};
    el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();el.click()}}});
  on("buang",()=>{const n=document.querySelector(".tangan .naik");if(n){n.classList.add("terbang");window.MjEfek&&MjEfek.satu(n.getBoundingClientRect(),pilih)}buang(pilih)});
  // klaim pung/kong/chow/menang: percikan + koi dari ubin di tengah meja (tampilan saja; keputusan tetap di server)
  document.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>{const tg=document.querySelector(".tengah .ubin, .tengah [data-t], .tengah svg");if(window.MjEfek&&tg&&b.dataset.a!=="lewat")MjEfek.satu(tg.getBoundingClientRect(),(V.hand&&V.hand.discard)||b.dataset.t||"",true);bunyi("tik");aksi(b.dataset.a,b.dataset.t||null)})}

async function boot(){if(!CFG.supabaseUrl||!CFG.supabaseKey){render();return}
  if(!window.supabase){putus=true;render();return} // pustaka gagal dimuat = sinyal, bukan "Segera dibuka"
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-auth"},...(window.Gerak?{global:{fetch:Gerak.fetchBatas(20000)}}:{})}); // batas waktu jaringan: "Sinyal lemah, coba lagi."
  try{const {data}=await sb.auth.getSession();if(data.session){uid=data.session.user.id;await muatMe();
      if(me.room&&(me.room.status==="lobi"||me.room.status==="main"))await bukaRoom(me.room.id)}}
  catch(e){if(/mh_me|schema cache|does not exist|PGRST202/i.test(errMsg(e)+(e&&e.code||"")))belum=true;else{putus=true;toast(errMsg(e))}} // sinyal putus: Coba lagi, bukan "Masuk dulu"
  render()}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)segarkan()});
boot();
})();
