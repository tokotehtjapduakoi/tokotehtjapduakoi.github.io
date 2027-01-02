/* Beranda satu layar (pemilik, 2 langkah): uang hari ini, perlu tindakan, putar ulang hari, belanja besok, langkah kru.
   Rancangan: RANCANGAN/koi/admin/BERANDA-SATU-LAYAR.md. Data dari fungsi yang sudah ada (dimuat admin.js muatPagi):
   pos_report (hari ini + 7 hari lalu), pos_void_pending, pos_devices_list, pos_stock_status, pos_stok_draf_list, pos_spot_list;
   kartu Kontrol uang + sakelar email: keu_kontrol, keu_laporan_atur (kolam/kontrol-uang.sql), tidak tampil sebelum SQL itu terpasang.
   Saringan sebenarnya di database (kk_owner_mfa / pos__stock_actor); layar ini hanya menampilkan. */
(function(){
"use strict";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rp=n=>"Rp"+Math.round(Number(n)||0).toLocaleString("id-ID");
const angka=n=>Number(n).toLocaleString("id-ID",{maximumFractionDigits:1});
const HARI=["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
const JAM0=16,JAMN=8; // karavan buka 16.00–24.00
const jamWita=t=>new Date(new Date(t).getTime()+8*36e5).toISOString().slice(11,16).replace(":",".");
let S={nota:[],perJam:[],maks:1,menit:0,batas:480,luar:0,jalan:false,laju:4,akhir:0,raf:0,hari:4,belanja:[]};

// Nota per jam dari by_hour. Urutan di dalam satu jam diratakan (pos_report tidak memberi jam per nota).
function siapkan(lap){const per=Array(JAMN).fill(null).map(()=>({n:0,rp:0}));
  for(const h of (lap&&lap.by_hour)||[]){const i=Number(h.hour)-JAM0;if(i>=0&&i<JAMN){per[i].n=Number(h.count)||0;per[i].rp=Number(h.total)||0}}
  // Hari masih berjalan: garis waktu berhenti di menit sekarang, bukan 24.00.
  const kini=menitKini(),akhirNota=(per.findLastIndex(p=>p.n)+1)*60;
  S.batas=kini>0&&kini<480?Math.max(kini,akhirNota-60>=kini?akhirNota:0):480;
  S.luar=Math.max(0,(Number(lap&&lap.notas)||0)-per.reduce((a,p)=>a+p.n,0));
  const nota=[];per.forEach((p,i)=>{const lama=Math.min(60,S.batas-i*60);for(let k=0;k<p.n;k++)nota.push({m:i*60+Math.floor((k+.5)/p.n*lama),rp:p.rp/p.n,warna:k+i})});
  S.perJam=per;S.nota=nota;S.maks=Math.max(1,...per.map(p=>p.n))}
function menitKini(){const d=new Date(Date.now()+8*36e5);return d.getUTCHours()*60+d.getUTCMinutes()-JAM0*60}
// Banding adil: hanya jam yang sudah lewat penuh, hari ini lawan hari yang sama minggu lalu.
function banding(lap,lalu,hari){if(!lap||!lalu)return "";const jam=JAM0+Math.floor(menitKini()/60);
  if(jam<=JAM0)return `${hari} lalu ${rp(lalu.omzet)} sehari penuh.`;
  const sampai=l=>(l.by_hour||[]).filter(h=>Number(h.hour)<jam).reduce((a,h)=>a+Number(h.total),0);
  return `Sampai jam ${jam}.00: hari ini ${rp(sampai(lap))}, ${hari} lalu ${rp(sampai(lalu))}.`}
// Daftar belanja: pos_report.shopping (habis < 4 hari atau di bawah batas) + isi kemasan dari pos_stock_status + yang sudah dipesan.
function barang(P){const dipesan={};for(const d of (P.draf&&P.draf.draf)||[])if(d.status==="dipesan")for(const b of d.baris||[])dipesan[b.bahan_id]=(dipesan[b.bahan_id]||0)+Number(b.jumlah_kemasan||0)*Number(b.isi_per_kemasan||0);
  const per=Object.fromEntries(((P.stok&&P.stok.ingredients)||[]).map(i=>[i.name,i]));
  return ((P.hari&&P.hari.shopping)||[]).map(b=>{const i=per[b.name]||{},isi=Number(i.buy_qty)||1;
    return {nama:b.name,satuan:b.unit,sisa:Number(b.level),pakai:Number(b.per_day),hari:b.days_left,min:Number(i.min_qty)||0,isi,kemasan:isi>1&&b.buy_unit?b.buy_unit:b.unit,toko:b.supplier||"",dipesan:dipesan[i.id]||0}})}

const sepi=(j,k,isi)=>`<details class="sepi"><summary><b>${j}</b><span>${k}</span></summary>${isi}</details>`;
function html(P,ubin=[],bon="",nBon=0){const lap=P.hari,lalu=P.minggu;siapkan(lap);S.belanja=barang(P);
  const now=new Date(Date.now()+8*36e5),hari=HARI[now.getUTCDay()];
  const tindak=nBon?[[nBon,"Bon masuk","Catatan yang menunggu kamu","#catatan"]]:[];
  const vd=Array.isArray(P.batal)?P.batal:[];if(vd.length)tindak.push([vd.length,"Batal nota menunggu",vd.slice(0,2).map(n=>n.no).join(", "),"../../kasir/?dari=admin#setujui"]);
  const hp=Array.isArray(P.hp)?P.hp.filter(d=>d.status==="pending"&&!(window.MasukAdmin&&MasukAdmin.minta(String(d.id)))):[] /* HP-nya ikut disetujui bersama orangnya */;if(hp.length)tindak.push([hp.length,"HP baru minta izin",hp.slice(0,2).map(d=>d.label||"tanpa nama").join(", "),"../../kasir/?dari=admin#setujui"]);
  if(P.cek&&(P.cek.belum||[]).length)tindak.push(["!","Cek barang belum dilakukan",`${P.cek.belum.length} jadwal hari ini`,"../../kasir/cek-barang/pemilik.html"]);
  for(let i=ubin.length-1;i>=0;i--)if(ubin[i].includes(" awas")){const m=ubin[i].match(/href="([^"]*)"><b>(.*?)<\/b><span>(.*?)<\/span>/);if(m&&!/^Rp/.test(m[2])){tindak.push([m[2],m[3][0].toUpperCase()+m[3].slice(1),"",m[1]]);ubin.splice(i,1)}}
  const kosong=!lap||!Number(lap.notas);
  const shift=((lap&&lap.shifts)||[]).filter(s=>!s.practice);
  const buka=shift.length?shift.reduce((a,b)=>a.opened_at<b.opened_at?a:b):null,tutup=shift.find(s=>s.closed_at&&!shift.some(x=>!x.closed_at));
  const cek=buka&&Array.isArray(P.spot)?P.spot.filter(c=>c.requested_at>=buka.opened_at).pop():null; // daftar terbaru dulu: pop = cek pertama hari ini
  return `<div class="bsl">
  ${tindak.length?`<section class="bsl-perlu" aria-labelledby="bsl-perlu-j"><h2 id="bsl-perlu-j">Perlu kamu</h2><ul class="bsl-tindak">${tindak.map(([n,j,k,h])=>`<li><a href="${h}"><span class="n">${esc(n)}</span><span class="t">${esc(j)}${k?` <small>${esc(k)}</small>`:""}</span><span aria-hidden="true">›</span></a></li>`).join("")}</ul></section>`:""}
  <section class="bsl-utama" aria-labelledby="bsl-uang"><h2 id="bsl-uang">Hari ini, ${esc(hari)}</h2>
    ${lap?`<b class="besar">${rp(lap.omzet)}</b><p>${esc(lap.notas||0)} nota, rata-rata ${rp(lap.avg)}</p>
    <p class="banding">${esc(banding(lap,lalu,hari))}${kosong?" Selama jualan masih di ESB, angka ini kosong.":""}</p>`
    :`<p>Angka uang belum termuat.</p>`}</section>
  ${tindak.length?"":`<p class="sepi beres"><b>Tidak ada yang menunggu kamu</b><span aria-hidden="true">✓</span></p>`}
  ${P.kontrol||P.batas?P.kontrol&&P.kontrol.tanda?vKontrol(P):sepi("Kontrol uang",P.kontrol?"semua wajar":"dimatikan",vKontrol(P)):""}
  ${lap&&P.stok?perluBeli().length?vBelanja():sepi("Belanja besok","tidak ada",vBelanja()):""}${bon}
  ${lap?vPutar(kosong,lap):""}
  ${shift.length?`<section class="card"><h2>Langkah kru hari ini</h2><div class="bsl-langkah">
    <span class="ok">Buka ${esc(jamWita(buka.opened_at))}${buka.cashier?" · "+esc(buka.cashier):""}</span>
    ${cek&&cek.done_at?`<span class="ok">Tengah shift ${esc(jamWita(cek.done_at))}${cek.by?" · "+esc(cek.by):""}</span>`:`<span class="belum">Tengah shift ${cek&&cek.late?"terlewat":"belum"}</span>`}
    ${tutup?`<span class="ok">Tutup ${esc(jamWita(tutup.closed_at))}</span>`:`<span class="belum">Tutup belum</span>`}</div></section>`:""}
  </div>`}

// Kontrol uang (kolam/kontrol-uang.sql): yang di luar kebiasaan dan oleh siapa. "tanda" dan "biasa" dihitung di server.
const IK={batal:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 9l6 6M15 9l-6 6"/>',laci:'<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M3 12h18M10 15.5h4"/>',ulang:'<path d="M7 8V3h10v5M5 8h14v8H5zM8 13h8v8H8z"/>',
  gratis:'<path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C9 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S15 7 12 7"/>',diskon:'<path d="M5 19L19 5"/><circle cx="7.500" cy="7.500" r="2.500"/><circle cx="16.500" cy="16.500" r="2.500"/>'};
function vKonIsi(K){const siapa=h=>(h.per||[]).map(p=>`${p.nama||"tanpa nama"} ${p.n}`).join(", ");
  const baris=(k,j,ket,nilai,biasa)=>{const h=K[k];return `<li class="${h.tanda?"cek":""}"><span class="ik" aria-hidden="true"><svg viewBox="0 0 24 24">${IK[k]}</svg></span><span class="kiri"><b>${j}</b>${ket?`<small>${esc(ket)}</small>`:""}</span>
    <span class="nilai">${esc(nilai)}<small>${h.tanda?(h.biasa==null?"perlu dicek":`biasanya ${esc(biasa(h.biasa))}`):h.biasa==null&&Number(h.n)?"":"wajar"}</small></span></li>`};
  const gab=(...a)=>a.filter(Boolean).join(" · "),n=K.tanda;
  return `<div class="bsl-sapa"><img src="../../assets/adegan/${n?"kucing-nota":"kucing-duduk"}.svg" alt="" width="84" height="84"><div><b>${n?`${n} hal di luar kebiasaan`:"Semua wajar"}</b><small>${n?(n<5?"Lainnya wajar.":""):"Tidak ada yang perlu dicek."}</small></div></div>
    <ul class="bsl-kon">${baris("batal","Nota dibatalkan",gab(siapa(K.batal),K.batal.n?rp(K.batal.rp):""),`${K.batal.n} nota`,angka)}${baris("laci","Laci kurang",gab(siapa(K.laci),K.laci.n?`total ${rp(K.laci.rp)}`:""),`${K.laci.n} shift`,angka)}
    ${baris("ulang","Struk dicetak ulang",siapa(K.ulang),`${K.ulang.n} kali`,angka)}${baris("gratis","Hadiah dan gratis",K.gratis.n?`${angka(K.gratis.n)} porsi`:"",rp(K.gratis.rp),rp)}${baris("diskon","Diskon",K.diskon.n?`${K.diskon.n} nota`:"",rp(K.diskon.rp),rp)}</ul>`}
const jamT=j=>`${String(j).padStart(2,"0")}.00`;
const SURAT=[["tutup","Begitu toko tutup"],["harian","Tiap pagi"],["bulanan","Tanggal 1, rekap bulan"]];
// Pengaturan pemilik: penerima, jam (keu_laporan_atur, keu_laporan_tujuan) dan batas "di luar kebiasaan" (keu_kontrol_atur).
function vSurat(M){return `<p class="small">Ke <b>${esc(M.email)}</b></p>${SURAT.map(([k,j])=>`<label for="bsl-s-${k}"><span>${j}</span><input id="bsl-s-${k}" type="checkbox" data-bsl-surat="${k}"${M[k]?" checked":""}></label>`).join("")}
    ${M.jam?`<label for="bsl-jam"><span>Jam kirim pagi</span><select id="bsl-jam">${Array.from({length:16},(_,i)=>i+5).map(j=>`<option value="${j}"${j===M.jam?" selected":""}>${jamT(j)}</option>`).join("")}</select></label>`:""}
    ${M.calon?`<form id="bsl-sah" class="bsl-isi"><label for="bsl-kode">Kode 6 angka yang masuk ke ${esc(M.calon)}<input id="bsl-kode" class="txt" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><button type="submit" class="btn">Pakai alamat ini</button><button type="button" class="btn ghost" data-bsl-akun>Batal</button></form>`
      :M.jam?`<form id="bsl-ganti" class="bsl-isi"><label for="bsl-tujuan">Ganti penerima<input id="bsl-tujuan" class="txt" type="email" inputmode="email" autocapitalize="off" autocomplete="email" placeholder="nama@contoh.com" required></label><button type="submit" class="btn ghost">Kirim kode ke alamat itu</button>${M.lain?`<button type="button" class="btn ghost" data-bsl-akun>Pakai email akunku lagi</button>`:""}</form>`:""}
    <p class="small" id="bsl-surat-pesan" role="status"></p>`}
const BATAS=[["batal_n","Nota dibatalkan","nota"],["laci_n","Laci kurang","shift"],["laci_rp","Laci kurang, paling sedikit","Rp"],["ulang_n","Struk dicetak ulang","kali"],["gratis_rp","Hadiah dan gratis","Rp"],["diskon_rp","Diskon","Rp"],["kali","Berapa kali lipat dari biasanya","kali"]];
function vBatas(B){const I=B.isi;return `<label for="bsl-b-nyala"><span>Kontrol uang menyala</span><input id="bsl-b-nyala" type="checkbox"${I.nyala?" checked":""}></label>
    <form id="bsl-batas"${I.nyala?"":" hidden"}><p class="small muted">Ditandai kalau sudah sampai angka ini.</p>${BATAS.map(([k,j,u])=>`<label for="bsl-b-${k}"><span>${j}</span><span class="isian">${u==="Rp"?"<small>Rp</small>":""}<input id="bsl-b-${k}" class="txt" inputmode="numeric" autocomplete="off" data-bsl-batas="${k}" value="${angka(I[k])}">${u==="Rp"?"":`<small>${u}</small>`}</span></label>`).join("")}
    <div class="bsl-tombol"><button type="submit" class="btn">Simpan batas</button>${B.bisa_kembali?`<button type="button" class="btn ghost" data-bsl-pakai="kembali">Kembalikan yang tadi</button>`:""}${JSON.stringify(I)===JSON.stringify(B.bawaan)?"":`<button type="button" class="btn ghost" data-bsl-pakai="bawaan">Pakai angka awal</button>`}</div></form>
    <p class="small" id="bsl-batas-pesan" role="status"></p>`}
const MATI=`<p class="small muted">Dimatikan. Nyalakan lagi di bawah.</p>`;
function vKontrol(P){return `<section class="card" aria-labelledby="bsl-kon-j"><div class="bsl-atas"><h2 id="bsl-kon-j">Kontrol uang</h2><div class="bsl-seg" role="group" aria-label="Rentang kontrol uang"${P.kontrol?"":" hidden"}>${[["hari","Hari ini"],["minggu","7 hari"],["bulan","Bulan ini"]]
    .map(([k,j])=>`<button type="button" data-bsl-kon="${k}" aria-pressed="${k==="minggu"}">${j}</button>`).join("")}</div></div>
  <div id="bsl-kon" aria-live="polite">${P.kontrol?vKonIsi(P.kontrol):MATI}</div>
  ${P.surat?`<details class="bsl-surat"><summary>Kirim laporan ke emailku</summary><div id="bsl-surat">${vSurat(P.surat)}</div></details>`:""}
  ${P.batas?`<details class="bsl-surat"><summary>Atur batas dan sakelar</summary><div id="bsl-atur">${vBatas(P.batas)}</div></details>`:""}</section>`}

// Tiga menu paling laku dan cara bayar hari ini (pos_report.top_items, by_method). Rincian lengkap tetap di Kasir › Laporan.
function vRinci(lap){const L=(lap.top_items||[]).slice(0,3),B=lap.by_method||[];if(!L.length&&!B.length)return "";
  const daftar=(j,a)=>a.length?`<div><h3>${j}</h3><ul>${a.map(([k,v])=>`<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join("")}</ul></div>`:"";
  return `<div class="bsl-rinci">${daftar("Paling laku",L.map((x,i)=>[`${i+1}. ${[x.item,x.variant].filter(Boolean).join(" ")}`,`${angka(x.qty)} porsi`]))}${daftar("Cara bayar",B.map(x=>[`${x.name} · ${x.count} nota`,rp(x.total)]))}</div>`}
function vPutar(kosong,lap){return `<section class="card" aria-labelledby="bsl-putar"><h2 id="bsl-putar">Putar ulang hari ini</h2>
  <div class="bsl-panggung" aria-hidden="true"><svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="bsl-langit" x1="0" y1="0" x2="0" y2="1"><stop id="bsl-l1" offset="0" stop-color="#f6a85a"/><stop id="bsl-l2" offset="1" stop-color="#fbe2b0"/></linearGradient>
      <pattern id="bsl-lantai" width="12" height="12" patternUnits="userSpaceOnUse" y="188"><path fill="#f6efdf" d="M0 0h12v12H0z"/><path fill="#0e4d32" d="M0 0h6v6H0zM6 6h6v6H6z"/></pattern><radialGradient id="bsl-cahaya"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>
    <rect width="360" height="200" fill="url(#bsl-langit)"/>
    <g id="bsl-bintang" opacity="0" fill="#fff8e1"><circle cx="24" cy="16" r="1.2"/><circle cx="70" cy="34" r="1"/><circle cx="120" cy="12" r="1.3"/><circle cx="300" cy="26" r="1"/><circle cx="338" cy="12" r="1.2"/><circle cx="200" cy="8" r="1"/></g>
    <circle id="bsl-matahari" cx="310" cy="40" r="14" fill="#ffd27a"/><circle id="bsl-bulan" cx="332" cy="82" r="9" fill="#f4ecd2" opacity="0"/>
    <image id="bsl-lampion" href="../../assets/karavan/tali.svg" x="0" y="0" width="360" height="76" opacity="0"/>
    <path id="bsl-bukit" d="M-4 128Q70 106 150 122T260 116T364 124V200H-4Z" fill="#7fb08a"/>
    <ellipse id="bsl-sinar" cx="180" cy="172" rx="150" ry="14" fill="url(#bsl-cahaya)" opacity="0"/>
    <image href="../../assets/adegan/karavan.svg?v=3" x="40.8" y="30.7" width="256.6" height="139"/>
    <image href="../../assets/adegan/kucing-duduk.svg" x="314" y="142" width="26" height="28"/>
    <rect y="188" width="360" height="12" fill="url(#bsl-lantai)"/><path d="M0 188h360" stroke="#1f2a25" stroke-width="1.5"/>
    <g id="bsl-orang"></g><g id="bsl-struk"></g></svg></div>
  <div class="bsl-kontrol"><button type="button" class="bsl-play" id="bsl-play" aria-label="Putar ulang hari ini"${kosong?" disabled":""}><svg viewBox="0 0 20 20" aria-hidden="true"><path id="bsl-ikon" d="M5 3l12 7-12 7z" fill="currentColor"/></svg></button>
    <span class="bsl-jam" id="bsl-jam">16.00</span><span class="small muted" aria-live="polite"><b id="bsl-omzet">Rp0</b><span><b id="bsl-nota">0</b> nota</span></span>
    <span class="bsl-laju" role="group" aria-label="Kecepatan putar"><button type="button" data-bsl-laju="1" aria-pressed="false">1x</button><button type="button" data-bsl-laju="4" aria-pressed="true">4x</button></span></div>
  <label class="sr" for="bsl-geser">Geser jam</label><input type="range" id="bsl-geser" min="0" max="480" step="1" value="480"${kosong?" disabled":""}>
  <div class="bsl-batang" id="bsl-batang">${S.perJam.map((p,i)=>`<div tabindex="0" role="img" aria-label="Jam ${JAM0+i}.00: ${p.n} nota, ${rp(p.rp)}" data-bsl-jam="${i}"><i></i></div>`).join("")}</div>
  <div class="bsl-sumbu" aria-hidden="true">${S.perJam.map((_,i)=>`<span>${JAM0+i}</span>`).join("")}</div>
  <p class="small muted" id="bsl-tip">${kosong?"Grafik terisi begitu ada nota di Kasir Koi.":`Ketuk batang untuk angka per jam.${S.luar?` ${S.luar} nota di luar jam 16.00–24.00 tidak digambar.`:""}`}</p>${vRinci(lap)}</section>`}

// Rumus sama dengan pos_stok_belanja (kasir/stok-gelombang-e.sql), hanya jumlah harinya bisa 4 atau 7.
function hitungBeli(b){return Math.max(0,Math.ceil((Math.max(b.min*2,b.pakai*S.hari)-b.sisa-b.dipesan)/b.isi))}
const perluBeli=()=>S.belanja.filter(b=>hitungBeli(b)>0);
function vBelanja(){return `<section class="card" aria-labelledby="bsl-bl"><div class="bsl-atas"><h2 id="bsl-bl">Belanja besok</h2>
  <span class="bsl-seg" role="group" aria-label="Cukup untuk"><button type="button" data-bsl-hari="4" aria-pressed="${S.hari===4}">4 hari</button><button type="button" data-bsl-hari="7" aria-pressed="${S.hari===7}">7 hari</button></span></div>
  <ul class="bsl-daftar" id="bsl-daftar">${vBaris()}</ul>
  <p class="small muted">Yang tampil: bahan yang habis dalam 4 hari atau di bawah batas minimum, dikurangi yang sudah dipesan.</p>
  ${S.belanja.length?`<button type="button" class="btn" id="bsl-salin">Salin daftar untuk WA</button>`:""}
  <a class="small" href="../../kasir/?dari=admin#stok">Buka Stok di Kasir</a></section>`}
function vBaris(){const L=perluBeli();if(!L.length)return `<li class="small muted">Tidak ada bahan yang perlu dibeli.</li>`;
  return L.map(b=>`<li class="${b.hari!=null&&b.hari<2?"kritis":""}"><div class="kiri"><div class="nama">${esc(b.nama)}</div>
      <div class="cukup">${b.hari==null?"di bawah batas minimum":b.hari<=0?"habis":`cukup ${angka(b.hari)} hari`}</div>
      <div class="kecil">sisa ${angka(b.sisa)} ${esc(b.satuan)}${b.pakai?` · pakai ${angka(b.pakai)}/hari`:""}${b.dipesan?` · dipesan ${angka(b.dipesan)}`:""}${b.toko?` · ${esc(b.toko)}`:""}</div></div>
      <div class="beli">${angka(hitungBeli(b))}<small>${esc(b.kemasan)}</small></div></li>`).join("")}

function campur(a,b,t){const p=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));const A=p(a),B=p(b);return "#"+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,"0")).join("")}
const BAJU=["#d8b25a","#5aa0c8","#e9e1cf","#7fc79a","#e88a5a","#c47fb8"],KULIT=["#c69468","#8d5a3b","#e0b58c"];
function sosok(x,o,cup){const b=BAJU[o.warna%6],k=KULIT[o.warna%3];return `<g transform="translate(${x.toFixed(1)} 180) scale(1.4)"><circle cy="-23" r="5" fill="${k}"/><rect x="-5.5" y="-18" width="11" height="15" rx="4" fill="${b}" stroke="#1f2a24" stroke-width=".6"/>
  <rect x="-4" y="-3" width="3" height="9" fill="#2d3a4a"/><rect x="1" y="-3" width="3" height="9" fill="#2d3a4a"/>${cup?`<g transform="translate(7 -14)"><path d="M-2.5 0h5l-.8 7h-3.4z" fill="#fffdf7" stroke="#7a1f2b" stroke-width=".7"/><rect x="-2.8" y="-1.4" width="5.6" height="1.4" fill="#0e4d32"/></g>`:""}</g>`}
const $=id=>document.getElementById(id);
function tampil(m){m=Math.min(m,S.batas);S.menit=m;const g=$("bsl-geser");if(!g)return;g.value=m;
  $("bsl-jam").textContent=`${JAM0+Math.floor(m/60)}.${String(Math.floor(m%60)).padStart(2,"0")}`;
  const masuk=S.nota.filter(x=>x.m<=m),jamIni=Math.min(JAMN-1,Math.floor(m/60)),puncak=S.perJam.findIndex(p=>p.n===S.maks);
  [...$("bsl-batang").children].forEach((d,i)=>{const n=masuk.filter(x=>Math.floor(x.m/60)===i).length;d.firstChild.style.height=(n/S.maks*100)+"%";
    d.classList.toggle("jalan",i===jamIni&&m<S.batas);d.classList.toggle("puncak",S.maks>0&&S.perJam[i].n>0&&i===puncak&&(i<jamIni||m>=S.batas))});
  const uang=masuk.reduce((s,x)=>s+x.rp,0);$("bsl-omzet").textContent=rp(m>=S.batas?uang:Math.round(uang/500)*500);$("bsl-nota").textContent=masuk.length;
  const t=Math.max(0,Math.min(1,m/210));
  $("bsl-l1").setAttribute("stop-color",campur("#f6a85a","#071f17",t));$("bsl-l2").setAttribute("stop-color",campur("#fbe2b0","#17603f",t));
  $("bsl-matahari").setAttribute("cy",40+t*120);$("bsl-matahari").setAttribute("opacity",1-t);$("bsl-bulan").setAttribute("opacity",t);
  $("bsl-bintang").setAttribute("opacity",Math.max(0,t*1.2-.2));$("bsl-lampion").setAttribute("opacity",t);$("bsl-sinar").setAttribute("opacity",t);
  $("bsl-bukit").setAttribute("fill",campur("#7fb08a","#0b3a28",t));
  let h="",antre=0;const s=[];
  for(const o of S.nota){const d=m-o.m;if(d<-10||d>8)continue;
    if(d<-3){h+=sosok(-14+(d+10)/7*(164-antre*20),o,false);antre++}else if(d<=0){h+=sosok(150-antre*20,o,false);antre++}else h+=sosok(172+d/8*200,o,true);
    if(d>=0&&d<2.5){const u=d/2.5;s.push(`<g transform="translate(${205+u*6} ${96-u*14})" opacity="${(1-u).toFixed(2)}"><rect width="9" height="12" fill="#fffdf7" stroke="#b8901c" stroke-width=".6"/><path d="M2 3h5M2 6h5M2 9h3" stroke="#5d665f" stroke-width=".7"/></g>`)}}
  $("bsl-orang").innerHTML=h;$("bsl-struk").innerHTML=s.join("")}
function ikon(){const i=$("bsl-ikon");if(!i)return;i.setAttribute("d",S.jalan?"M5 3h4v14H5zM11 3h4v14h-4z":"M5 3l12 7-12 7z");$("bsl-play").setAttribute("aria-label",S.jalan?"Jeda":"Putar ulang hari ini")}
function langkah(t){if(!S.jalan||!$("bsl-geser")){S.jalan=false;return}const dt=S.akhir?t-S.akhir:0;S.akhir=t;let m=S.menit+dt/1000*6*S.laju;
  if(m>=S.batas){m=S.batas;S.jalan=false;ikon()}tampil(m);if(S.jalan)S.raf=requestAnimationFrame(langkah)}
function bind(rpc,errMsg,P){if(!document.querySelector(".bsl"))return;cancelAnimationFrame(S.raf);S.jalan=false;
  const kurang=matchMedia("(prefers-reduced-motion: reduce)").matches;
  if($("bsl-geser")){tampil(S.batas);
    $("bsl-play").onclick=()=>{if(kurang){tampil(S.menit>=S.batas?0:Math.min(S.batas,Math.floor(S.menit/60)*60+60));return}
      if(S.menit>=S.batas)S.menit=0;S.jalan=!S.jalan;S.akhir=0;ikon();if(S.jalan)S.raf=requestAnimationFrame(langkah);else cancelAnimationFrame(S.raf)};
    $("bsl-geser").oninput=e=>{S.jalan=false;ikon();cancelAnimationFrame(S.raf);tampil(+e.target.value)};
    document.querySelectorAll("[data-bsl-laju]").forEach(b=>b.onclick=()=>{S.laju=+b.dataset.bslLaju;document.querySelectorAll("[data-bsl-laju]").forEach(x=>x.setAttribute("aria-pressed",x===b))});
    document.querySelectorAll("[data-bsl-jam]").forEach(d=>d.onclick=d.onfocus=()=>{const i=+d.dataset.bslJam,p=S.perJam[i];$("bsl-tip").textContent=`Jam ${JAM0+i}.00–${JAM0+i+1}.00: ${p.n} nota · ${rp(p.rp)}`})}
  document.querySelectorAll("[data-bsl-hari]").forEach(b=>b.onclick=()=>{S.hari=+b.dataset.bslHari;document.querySelectorAll("[data-bsl-hari]").forEach(x=>x.setAttribute("aria-pressed",x===b));$("bsl-daftar").innerHTML=vBaris()});
  let urut=0;document.querySelectorAll("[data-bsl-kon]").forEach(b=>b.onclick=async()=>{const u=++urut,isi=$("bsl-kon");document.querySelectorAll("[data-bsl-kon]").forEach(x=>x.setAttribute("aria-pressed",x===b));isi.setAttribute("aria-busy","true");
    let h;try{h=vKonIsi(await rpc("keu_kontrol",{p_rentang:b.dataset.bslKon}))}catch(e){h=`<p class="small bsl-galat">${esc(errMsg(e))}</p>`}
    if(u===urut&&isi.isConnected){isi.innerHTML=h;isi.removeAttribute("aria-busy")}});
  ikatSurat(rpc,errMsg,P);ikatBatas(rpc,errMsg,P);
  const sl=$("bsl-salin");if(sl)sl.onclick=async()=>{const isi=`Belanja Koi (cukup ${S.hari} hari)\n`+perluBeli().map(b=>`- ${b.nama}: ${angka(hitungBeli(b))} ${b.kemasan}`).join("\n");
    try{await navigator.clipboard.writeText(isi);const t=$("toast");if(t){t.textContent="Daftar tersalin. Tempel di WA.";t.hidden=false;setTimeout(()=>t.hidden=true,3200)}}catch(e){prompt("Salin daftar ini:",isi)}}}
function ikatSurat(rpc,errMsg,P){const kotak=$("bsl-surat");if(!kotak)return;
  // Berhasil: gambar ulang bagian ini. Gagal: isian tetap, hanya pesannya yang muncul.
  const kirim=async(el,fn,a,pesan)=>{el.disabled=true;$("bsl-surat-pesan").textContent="Menyimpan…";let t;
    try{P.surat=await rpc(fn,a);t=pesan(P.surat)}catch(e){if(el.type==="checkbox")el.checked=!el.checked;else if(el.id==="bsl-jam")el.value=P.surat.jam;el.disabled=false;$("bsl-surat-pesan").textContent=errMsg(e);return}
    if(!kotak.isConnected)return;const f=el.id;kotak.innerHTML=vSurat(P.surat);ikatSurat(rpc,errMsg,P);$("bsl-surat-pesan").textContent=t;if(f&&$(f))$(f).focus({preventScroll:true})};
  kotak.querySelectorAll("[data-bsl-surat]").forEach(c=>c.onchange=()=>kirim(c,"keu_laporan_atur",{p:{[c.dataset.bslSurat]:c.checked}},()=>c.checked?"Menyala.":"Dimatikan."));
  const j=$("bsl-jam");if(j)j.onchange=()=>kirim(j,"keu_laporan_atur",{p:{jam:+j.value}},M=>`Dikirim jam ${jamT(M.jam)}.`);
  const ga=$("bsl-ganti");if(ga)ga.onsubmit=e=>{e.preventDefault();kirim(e.submitter||ga.querySelector("button"),"keu_laporan_tujuan",{p_email:$("bsl-tujuan").value},M=>M.calon?"Kode dikirim, paling lama 5 menit.":"Kembali ke email akunmu.")};
  const sa=$("bsl-sah");if(sa)sa.onsubmit=e=>{e.preventDefault();kirim(e.submitter||sa.querySelector("button"),"keu_laporan_tujuan_sah",{p_kode:$("bsl-kode").value.trim()},M=>!M.salah?"Penerima diganti.":M.calon?"Kodenya belum cocok.":"Kodenya habis. Minta kode baru.")};
  const ak=kotak.querySelector("[data-bsl-akun]");if(ak)ak.onclick=()=>kirim(ak,"keu_laporan_tujuan",{p_email:null},()=>"Kembali ke email akunmu.")}
function ikatBatas(rpc,errMsg,P){const kotak=$("bsl-atur");if(!kotak)return;
  const kirim=async(el,p,pesan)=>{el.disabled=true;$("bsl-batas-pesan").textContent="Menyimpan…";
    try{P.batas=await rpc("keu_kontrol_atur",{p})}catch(e){if(el.type==="checkbox")el.checked=!el.checked;el.disabled=false;$("bsl-batas-pesan").textContent=errMsg(e);return}
    if(!kotak.isConnected)return;kotak.innerHTML=vBatas(P.batas);ikatBatas(rpc,errMsg,P);$("bsl-batas-pesan").textContent=pesan;
    const seg=document.querySelector(".bsl-seg[aria-label='Rentang kontrol uang']");seg.hidden=!P.batas.isi.nyala;if(P.batas.isi.nyala)seg.querySelector("[aria-pressed='true']").click();else $("bsl-kon").innerHTML=MATI};
  const n=$("bsl-b-nyala");n.onchange=()=>kirim(n,{nyala:n.checked},n.checked?"Menyala.":"Dimatikan.");
  $("bsl-batas").onsubmit=e=>{e.preventDefault();const p={};for(const i of kotak.querySelectorAll("[data-bsl-batas]")){const v=i.value.replace(/[.\s]/g,"");if(!/^\d{1,8}$/.test(v)){$("bsl-batas-pesan").textContent="Isi dengan angka saja.";i.focus();return}p[i.dataset.bslBatas]=+v}
    kirim(e.submitter||kotak.querySelector("[type=submit]"),p,"Batas disimpan.")};
  kotak.querySelectorAll("[data-bsl-pakai]").forEach(b=>b.onclick=()=>kirim(b,b.dataset.bslPakai==="kembali"?{kembali:true}:P.batas.bawaan,"Angkanya dikembalikan."))}
window.KoiBeranda={html,bind};
})();
