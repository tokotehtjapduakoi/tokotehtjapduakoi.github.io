/* Pemilik Booth · Tjap Dua Koi: Ringkasan (analitik), Tema (Theme Engine + pratinjau), Perangkat, Memori (QR), Atur.
   Wajib pemilik + verifikasi 2 langkah (aal2); server memeriksa ulang di setiap fungsi booth_* (kk_owner_mfa). */
(function(){
"use strict";
const CFG=window.BOOTH_CONFIG||{},I=window.BoothInti,R=window.BoothKomposisi;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const angka=n=>Number(n||0).toLocaleString("id-ID");
const mb=b=>(Number(b||0)/1048576).toFixed(1)+" MB";
const waktu=s=>s?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(s)):"-";
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3200)}
const errMsg=e=>/Failed to fetch|NetworkError|Load failed/i.test((e&&e.message)||"")?"Koneksi internet bermasalah.":((e&&e.message)||String(e));
const KATEGORI={originals:"Tjap Dua Koi Originals",music:"Music Universe",movie:"Movie & Series",anime:"Anime & Animation",gaming:"Gaming",
  retro:"Retro & Nostalgia",fantasy:"Fantasy",seasonal:"Seasonal Collection",event:"Special Event",custom:"Custom Customer"};
const RARITY=["Common","Uncommon","Rare","Super Rare","Ultra Rare","Epic","Legendary","Secret Rare"];
const TABS0=[["ringkas","Ringkasan"],["tiket","Tiket"],["ultah","Ulang tahun"],["bentuk","Bentuk"],["tema","Tema"],["perangkat","Perangkat"],["memori","Memori"],["atur","Atur"]];
// Admin (kolam/hub-admin.sql): Atur (harga, poin, cetak) dan Perangkat (setujui iPad) khusus pemilik; server juga menolak.
const KHUSUS=["perangkat","atur","ultah"];let peranSaya="pemilik";
const TABS_=()=>peranSaya==="admin"?TABS0.filter(t=>!KHUSUS.includes(t[0])):TABS0;
const rp=n=>"Rp "+angka(n);
const CARA={poin:"Poin",qris:"QRIS",voucher:"Voucher",kasir:"Kasir"};

const S={sb:null,user:null,screen:"muat",tab:"ringkas",galat:"",sibuk:false,hari:7,
  ov:null,tema:null,edit:null,dev:null,mem:null,tk:null,vbaru:null,mfa:{tahap:null,faktor:null,enroll:null,kode:"",pesan:""}};
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}

function render(){$("app").innerHTML=(V[S.screen]||(()=>""))();(B[S.screen]||(()=>{}))()}
// Kepala = karavan malam (pemilik 27 Des: "nda mirip karavan ku"). Penuh di Ringkasan dan layar masuk, pendek di tab kerja.
const G=d=>`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IKON={ringkas:G('<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'),tiket:G('<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2"/>'),
  ultah:G('<path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15c2 2 4 2 5.3 0 1.400 2 4 2 5.400 0 1.300 2 3.300 2 5.300 0M12 11V7M12 4v.5"/>'),bentuk:G('<rect x="4" y="3" width="6" height="18" rx="1"/><rect x="13" y="7" width="8" height="10" rx="1"/>'),
  tema:G('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4M15.500 8.500h.01"/>'),perangkat:G('<rect x="5" y="2.500" width="14" height="19" rx="2"/><path d="M10.500 18.500h3"/>'),
  memori:G('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-6v-2"/>'),atur:G('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'),
  meja:G('<path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 13h10v8H7z"/>')};
const adegan=(penuh,kanan="")=>`<header class="kepala-booth${penuh?" penuh":""}"><h1>Pemilik Booth</h1>${kanan}</header>`;
const kepala=()=>adegan(S.screen!=="utama"||S.tab==="ringkas",'<button type="button" class="btn sm" id="out">Keluar</button>')+`<a class="ke-meja" href="../meja/">${IKON.meja}<span><b>Meja cetak</b><small>Antrean struk, jumlah cetak hari ini</small></span><i aria-hidden="true">›</i></a>`;

const V={
  muat:()=>`<p class="muted tengah">Memuat...</p>`,
  masuk:()=>`${adegan(true)}
    <section class="card"><h2>Masuk</h2><form id="af"><label>Email<input id="em" type="email" autocomplete="username" required></label>
    <label>Kata sandi<input id="pw" type="password" autocomplete="current-password" required></label>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}<button class="btn" id="ab">Masuk</button></form></section>`,
  mfa:()=>{const m=S.mfa,pesan=m.pesan?`<p class="err" role="alert">${esc(m.pesan)}</p>`:"";
    const kode=`<label>Kode 6 angka dari aplikasi autentikator<input id="mk" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${esc(m.kode)}"></label>${pesan}
      <button class="btn" id="mb">Verifikasi</button>`;
    if(m.tahap==="daftar")return kepala()+`<section class="card"><h2>Verifikasi 2 langkah</h2><p class="muted">Pindai dengan aplikasi autentikator, lalu ketik kodenya.</p>
      <div class="qr"><img src="${esc(m.enroll.qr)}" alt="QR verifikasi" width="220" height="220"></div><p class="small muted">Kode rahasia: <span class="kode">${esc(m.enroll.secret)}</span></p>${kode}</section>`;
    if(m.tahap==="belum")return kepala()+`<section class="card"><h2>Verifikasi 2 langkah</h2><p class="muted">Menu pemilik wajib verifikasi 2 langkah (sama seperti Kasir).</p>${pesan}
      <button class="btn" id="md">Pasang verifikasi 2 langkah</button></section>`;
    return kepala()+`<section class="card"><h2>Verifikasi 2 langkah</h2>${kode}</section>`},
  bukan:()=>kepala()+`<section class="card"><h2>Khusus pemilik</h2><p class="muted">Akun ini bukan pemilik. Pengelolaan kru tetap di Kasir → Atur → Staf.</p>${S.galat?`<p class="err">${esc(S.galat)}</p>`:""}</section>`,
  utama:()=>kepala()+`<nav class="tabs" role="tablist" style="--n:${TABS_().length>5?4:TABS_().length}">${TABS_().map(([k,l])=>`<button type="button" role="tab" data-tab="${k}" class="${S.tab===k?"on":""}" aria-selected="${S.tab===k}">${IKON[k]}<span>${l}</span></button>`).join("")}</nav>
    ${peranSaya==="admin"?`<p class="small muted">🔒 Atur (harga, poin, cetak), Perangkat, tiket gratis &amp; batal tiket: khusus pemilik.</p>`:""}
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}${(T[S.tab]||(()=>""))()}`
};

/* ---------- Tab ---------- */
const batang=(rows,label,nilai)=>{const maks=Math.max(1,...rows.map(nilai));
  return rows.length?`<ul class="batang-list">${rows.map(r=>`<li><span>${esc(label(r))}</span><span class="isi" style="width:${Math.round(nilai(r)/maks*100)}%"></span><span class="n">${angka(nilai(r))}</span></li>`).join("")}</ul>`
    :`<p class="muted small">Belum ada data di rentang ini.</p>`};
/* Daftar semua bentuk cetakan + namanya (pemilik 27 Des: "Nanti di masukkin ke pemilik booth maybe biar enak aku enda lupa"). Harga dari paket yang dijual. */
const KERTAS=[["struk","Struk","Panjang 30 cm. Kecil lebar 58 mm, besar lebar 80 mm."],["st","Strip foto","Kertas foto 5 x 15 cm."],["4r","Foto 4R utuh","Kertas foto 10 x 15 cm."],["pt","Foto 4R dipotong","Satu lembar 10 x 15 cm dipotong jadi kartu."]],
  JADI={2:"2 kartu, isi 1 foto",3:"1 kartu besar, 2 kecil",4:"2 kartu, isi 2 foto",5:"4 kartu kecil",6:"2 kartu, isi 3 foto",7:"1 strip, 2 kartu",8:"2 kartu yang gambarnya bersambung"};
function hargaBentuk(k){const J=(S.produk||[]).filter(p=>p.active&&!(p.layouts||[]).some(l=>l==="cetak"||l==="jendela"||l==="hidup")),ada=(p,...l)=>l.every(x=>p.layouts.includes(x)),h=(n,p)=>p?`${n} ${rp(p.price)}`:"";
  if(k==="struk")return [h("Kecil",J.find(p=>ada(p,"receipt","mm58"))),h("Besar",J.find(p=>ada(p,"receipt","mm80")))].filter(Boolean).join(" · ");
  if(k==="st")return [h("1 strip",J.find(p=>ada(p,"strip2")&&!ada(p,"single")&&!ada(p,"kembar"))),h("2 strip",J.find(p=>ada(p,"strip2","kembar")&&!ada(p,"single")))].filter(Boolean).join(" · ");
  return h("Satu lembar",J.find(p=>ada(p,"single")&&!ada(p,"strip2")&&!ada(p,"receipt")))}
const T={
  bentuk(){const B=window.BoothBentuk,SB=window.StrukBingkai;if(!B||!SB)return `<p class="muted">Daftar bentuk gagal dimuat. Muat ulang halaman ini.</p>`;
    const tema=(k,n)=>SB.untuk(n,k==="struk"?80:k),nm=j=>SB.DESAIN[j][0];
    return `<section class="card"><h2>Bentuk cetakan</h2><p class="muted">${B.semua().length} cetakan, ${new Set(B.semua().map(x=>x.nama)).size} nama. Nama ini juga yang dibaca tamu di iPad.</p></section>
    ${KERTAS.map(([k,judul,ket],i)=>{const isi=["v","h"].flatMap(a=>Object.keys(B.NAMA[k][a]).map(n=>({a,n:+n}))),harga=hargaBentuk(k),penuh=[...new Set(tema(k,2).map(nm))];
      return `<section class="card bentuk-grup"><h2>${judul}</h2><p class="small muted">${ket}</p>${harga?`<p class="bentuk-harga">${harga.split(" · ").map(x=>`<span>${esc(x)}</span>`).join("")}</p>`:""}
      <ul class="bentuk-kisi">${isi.map(({a,n},x)=>{const J=tema(k,n),j=J[(x*5+i*3)%J.length],sedikit=J.length<penuh.length;
        return `<li class="${a}"><span class="bentuk-foto"><img src="../struk/${SB.contoh(j,a,k==="struk"?80:k)}.webp" alt="Contoh ${esc(B.nama(k,a,n))}, tema ${esc(nm(j))}" loading="lazy" decoding="async"></span>
          <b>${esc(B.nama(k,a,n))}</b><span>${k==="pt"?esc(JADI[n])+"<br>":""}${k==="pt"?SB.jepret(j,"pt"):n} kali jepret</span>${sedikit?`<small>Baru di ${J.length} tema: ${esc(J.map(nm).join(", "))}</small>`:""}</li>`}).join("")}</ul>
      <details><summary>Ada di ${penuh.length} tema</summary><p class="small">${esc(penuh.join(", "))}</p></details></section>`}).join("")}`},
  ringkas(){const o=S.ov;if(!o)return `<p class="muted">Memuat ringkasan...</p>`;const x=o.totals;
    // Angka utama jadi kalimat ("11 dari 14 sesi selesai"); angka teknis jadi daftar ringkas (pemilik membaca sekilas di HP)
    const persen=x.sessions?Math.min(100,Math.round(x.done/x.sessions*100)):0;
    return `<section class="card ringkas"><h2>Ringkasan</h2>
      <div class="segmen" role="group" aria-label="Rentang waktu">${[1,7,30].map(d=>`<button type="button" class="${S.hari===d?"on":""}" aria-pressed="${S.hari===d}" data-hari="${d}">${d===1?"Hari ini":d+" hari"}</button>`).join("")}</div>
      ${Number(x.sessions)?`<div class="cerita"><p><b>${angka(x.done)}</b><span>dari ${angka(x.sessions)} sesi selesai</span></p><div class="ukur" role="img" aria-label="${persen} persen sesi selesai"><i style="width:${persen}%"></i></div></div>
      <div class="angka-utama"><div><b>${angka(x.photos)}</b><span>foto jadi</span></div><div${Number(x.abandoned)?' class="awas"':""}><b>${angka(x.abandoned)}</b><span>ditinggal di tengah jalan</span></div></div>`:`<p class="kosong-booth">${S.hari===1?"Belum ada yang foto hari ini.":`Belum ada yang foto dalam ${S.hari} hari terakhir.`}</p>`}
      <dl class="angka-kecil">${[["Video gerak",x.motion],["Ulang foto",x.retakes],["Kamera gagal",x.capture_fails],
        ["Lama rata-rata",`${angka(x.avg_seconds)} detik`],["Kenangan masih bisa diunduh",o.memories.active],["Dibuka pelanggan lewat QR",o.memories.views]]
        .map(([l,v])=>`<div><dt>${l}</dt><dd>${typeof v==="string"?esc(v):angka(v)}</dd></div>`).join("")}</dl>
      <p class="small muted">Tamu ${angka(x.guest)} · Member ${angka(x.member)}. Ruang simpan foto terpakai ${mb(o.storage_bytes)} dari 1 GB gratis.</p></section>
      <section class="card"><h2>Per hari</h2>${batang(o.daily,r=>/^\d{4}-\d\d-\d\d/.test(r.day)?new Intl.DateTimeFormat("id-ID",{timeZone:"UTC",weekday:"short",day:"numeric",month:"short"}).format(new Date(r.day.slice(0,10)+"T00:00:00Z")):r.day,r=>r.sessions)}</section>
      <section class="card"><h2>Tema terpopuler</h2>${batang(o.by_theme,r=>r.theme,r=>r.sessions)}</section>
      <section class="card"><h2>Gaya terpopuler</h2>${batang(o.by_layout,r=>I.t("id",r.layout),r=>r.sessions)}</section>`},
  tiket(){const d=S.tk,s=S.ov&&S.ov.settings;if(!d)return `<p class="muted">Memuat tiket...</p>`;const x=d.summary;
    return `<section class="card"><h2>Bayar booth ${s&&s.pay_enabled?`<span class="status active">menyala</span>`:`<span class="status revoked">mati (booth gratis)</span>`}</h2>
      <p class="small muted">Nyalakan/atur harga di tab Atur. Kasir mengecek bukti QRIS di <a href="../kasir/">/booth/kasir/</a>. Member membeli tiket di <a href="../bayar/">/booth/bayar/</a>.</p>
      <div class="angka-kisi">${[["QRIS diterima (30 hari)",rp(x.qris_rupiah)],["Tiket QRIS",angka(x.qris)],["Bukti menunggu",angka(x.qris_waiting)],
        ["Tiket poin",angka(x.poin)],["Poin terpakai",angka(x.points)],["Voucher terpakai",angka(x.voucher_used)],["Tiket belum dipakai",angka(x.unused)]]
        .map(([l,v])=>`<div><b>${v}</b><span>${l}</span></div>`).join("")}</div></section>
      <section class="card"><h2>Buat voucher</h2><p class="small muted">Voucher = kode tiket gratis sekali pakai, diketik pelanggan di iPad booth. Centang lebih dari satu = pelanggan yang memilih. Struk termasuk Struk Hidup.</p>
      <form id="fv" class="form-tema"><label>Jumlah (1-50)<input id="v-n" type="number" min="1" max="50" value="1" required></label>
        <label>Catatan<input id="v-cat" maxlength="200" placeholder="mis. hadiah IG giveaway"></label><fieldset class="v-jenis"><legend>Voucher ini untuk</legend>${[["struk","Struk"],["strip","Strip foto"],["4r","Foto 4R"]].map(([k,n],i)=>`<label><input type="checkbox" name="v-jenis" value="${k}"${i?"":" checked"}> ${n}</label>`).join("")}</fieldset><button class="btn penuh">Buat voucher</button></form>
      ${S.vbaru?`<p class="small">Kode baru (salin sekarang):</p><p class="kode">${S.vbaru.map(esc).join(" · ")}</p>`:""}</section>
      <section class="card"><h2>Tiket terbaru</h2>${d.tickets.length?`<ul class="daftar">${d.tickets.map(t=>`<li><span><span class="kode">${esc(t.code)}</span> · ${CARA[t.method]||t.method}${t.method==="qris"?" "+rp(t.amount):t.method==="poin"?" "+t.points+" poin":""}${t.nickname?" · "+esc(t.nickname):""}<br>
        <span class="small muted">${waktu(t.created_at)}${t.used_at?" · dipakai "+waktu(t.used_at):""}${t.note?" · "+esc(t.note):""}</span></span>
        <span><span class="status ${t.status==="ditolak"?"revoked":t.status==="siap"?"active":""}">${esc(t.status)}</span>${t.status==="siap"||t.status==="menunggu"?` <button class="btn sm ghost" data-batal="${esc(t.id)}">Batalkan</button>`:""}</span></li>`).join("")}</ul>`
        :`<p class="muted">Belum ada tiket.</p>`}</section>`},
  ultah(){const d=S.ul;if(!d)return `<p class="muted">Memuat hadiah ulang tahun...</p>`;const a=d.atur,cek=(n,o,v)=>o.map(([k,l])=>`<label><input type="checkbox" name="${n}" value="${k}"${v.includes(k)?" checked":""}> ${l}</label>`).join(""),ST={menunggu:"belum aktif",siap:"aktif",dipakai:"terpakai",ditolak:"lewat / batal",terkunci:"terkunci"};
    return `<section class="card"><h2>Hadiah ulang tahun <span class="status ${a.aktif?"active":"revoked"}">${a.aktif?"menyala":"mati"}</span></h2><p class="small muted">Di hari ulang tahunnya, member Kolam Koi otomatis dapat kode lewat email dan akunnya. Kru mengaktifkannya di Kasir, tab Booth.</p>
      <p class="small">${angka(d.berisi)} dari ${angka(d.member)} member sudah mengisi ulang tahun.</p>
      <form id="ful" class="form-tema"><label class="saklar-baris"><input type="checkbox" id="u-aktif"${a.aktif?" checked":""}> Nyalakan hadiah ulang tahun</label>${a.aktif?"":`<p class="small muted saklar-baris">Kalau dinyalakan, voucher Teh Tarik ulang tahun yang lama ikut mati, supaya hadiahnya tidak dobel.</p>`}
        <label>Belanja minimal (Rp)<input id="u-min" type="number" inputmode="numeric" min="0" max="1000000" step="1000" value="${esc(a.min_belanja)}" required></label><label>Berlaku berapa hari<input id="u-hari" type="number" min="1" max="60" value="${esc(a.berlaku_hari)}" required></label>
        <label>Hadiah minuman (kosong = tanpa minuman)<input id="u-minum" maxlength="40" value="${esc(a.minuman)}"></label><label>Paling banyak per hari<input id="u-batas" type="number" min="1" max="200" value="${esc(a.batas_harian)}" required></label>
        <fieldset class="v-jenis"><legend>Hadiah foto, boleh lebih dari satu</legend>${cek("u-jenis",[["struk","Struk"],["strip","Strip foto"],["4r","Foto 4R"]],a.jenis)}</fieldset>
        <fieldset class="v-jenis"><legend>Bingkai yang boleh dipilih</legend>${cek("u-gaya",[["ulk","Kue Bertingkat"],["ulp","Eau de Kamu"],["ull","Naik Level"],["uld","Kado Rapi"]],a.gaya)}</fieldset>
        <label class="saklar-baris"><input type="checkbox" id="u-email"${a.email?" checked":""}> Kirim kodenya lewat email</label><label>Foto nota dihapus setelah (hari)<input id="u-foto" type="number" min="1" max="90" value="${esc(a.foto_hari)}" required></label><button class="btn penuh">Simpan</button></form></section>
      <section class="card"><h2>Voucher ulang tahun</h2>${d.daftar.length?`<ul class="daftar">${d.daftar.map(x=>`<li><span><b>${esc(x.nama)}</b> <span class="kode">${esc(x.code)}</span><br><span class="small muted">${esc(x.hadiah)} · sampai ${esc(x.sampai)}${x.kru?`<br>Diaktifkan ${esc(x.kru)}, ${waktu(x.jam)}, nota ${rp(x.total)}`:""}${x.email==="gagal"?"<br>Email gagal terkirim":""}</span></span>
        <span><span class="status ${x.status==="siap"?"active":x.status==="terkunci"||x.status==="ditolak"?"revoked":""}">${ST[x.status]||esc(x.status)}</span>${x.foto?` <button class="btn sm ghost" data-nota="${esc(x.foto)}">Lihat nota</button>`:""}${x.status==="terkunci"?` <button class="btn sm" data-buka="${esc(x.id)}">Buka kunci</button>`:""}</span></li>`).join("")}</ul>`:`<p class="muted">Belum ada yang ulang tahun sejak ini dinyalakan.</p>`}</section>`},
  tema(){if(S.edit)return formTema();const tm=S.tema;if(!tm)return `<p class="muted">Memuat tema...</p>`;
    return `<section class="card"><div class="baris"><h2>Tema</h2><button class="btn sm" id="baru">+ Tema baru</button></div>
      <ul class="daftar">${tm.map(x=>`<li><span><b>${esc(x.name)}</b><br><span class="small muted">${esc(KATEGORI[x.category]||x.category)} · ${esc(x.id)}${x.starts_at||x.ends_at?` · ${waktu(x.starts_at)} → ${waktu(x.ends_at)}`:""}</span></span>
        <span><span class="status ${x.live?"active":"revoked"}">${x.live?"tayang":x.active?"terjadwal":"mati"}</span> <button class="btn sm ghost" data-edit="${esc(x.id)}">Ubah</button></span></li>`).join("")}</ul></section>`},
  perangkat(){const d=S.dev;if(!d)return `<p class="muted">Memuat perangkat...</p>`;
    return `<section class="card"><h2>iPad booth</h2><p class="small muted">iPad meminta izin saat kru pertama kali masuk di /booth/. iPad booth tidak bisa dipakai sebagai kasir.</p>
      ${d.length?`<ul class="daftar">${d.map(x=>`<li><span><b>${esc(x.label||"iPad")}</b><br><span class="small muted">Kode ${esc(x.id.slice(0,4).toUpperCase())}-${esc(x.id.slice(4,8).toUpperCase())} · ${esc(x.by_name||"")} · ${waktu(x.requested_at)}</span></span>
        <span><span class="status ${esc(x.status)}">${esc(x.status)}</span> ${x.status!=="approved"?`<button class="btn sm" data-dev="${esc(x.id)}" data-ok="1">Setujui</button>`:`<button class="btn sm ghost" data-dev="${esc(x.id)}" data-ok="0">Blokir</button>`}</span></li>`).join("")}</ul>`:`<p class="muted">Belum ada iPad yang meminta izin.</p>`}</section>`},
  memori(){const m=S.mem;if(!m)return `<p class="muted">Memuat memori...</p>`;
    return `<section class="card"><div class="baris"><h2>Memori terbaru</h2><button class="btn sm" id="bersih">Bersihkan berkas kedaluwarsa</button></div>
      <p class="small muted">Token QR tidak disimpan (hanya hash-nya), jadi tautan tidak bisa dibuka ulang dari sini. Cabut = QR langsung tidak bisa dibuka.</p>
      ${m.length?`<ul class="daftar">${m.map(x=>`<li><span>${waktu(x.created_at)} · ${esc(x.theme_name)} · ${esc(I.t("id",x.layout))}${x.motion?" · ✦ Motion":""}<br>
        <span class="small muted">${mb(x.bytes)} · dibuka ${angka(x.views)}× · habis ${waktu(x.expires_at)}</span></span>
        <span><span class="status ${esc(x.status)}">${esc(x.status)}</span>${x.status==="active"?` <button class="btn sm ghost" data-cetak-ulang="${esc(x.id)}">Cetak ulang</button> <button class="btn sm ghost" data-cabut="${esc(x.id)}">Cabut</button>`:""}</span></li>`).join("")}</ul>`:`<p class="muted">Belum ada memori.</p>`}</section>`},
  atur(){const s=S.ov&&S.ov.settings;if(!s||!S.produk)return `<p class="muted">Memuat pengaturan...</p>`; // form tampil sekali setelah data lengkap
    return `<section class="card"><h2>Pengaturan booth</h2><form id="fs" class="form-tema">
      <label>Simpan hasil (hari)<input id="s-ret" type="number" min="1" max="90" value="${s.retention_days}"></label>
      <label>Kembali ke awal bila diam (detik)<input id="s-idle" type="number" min="30" max="600" value="${s.idle_seconds}"></label>
      <label>Batas sesi per iPad / 10 menit<input id="s-max" type="number" min="1" max="500" value="${s.max_sessions_10min}"></label>
      <label class="cek"><input type="checkbox" id="s-mot" ${s.motion_enabled?"checked":""}> Motion Memory (video gerak)</label>
      ${"gif_enabled" in s?`<label class="cek"><input type="checkbox" id="s-gif" ${s.gif_enabled?"checked":""}> GIF di halaman QR tamu</label>`:""}
      <label class="cek"><input type="checkbox" id="s-cer" ${s.mirror?"checked":""}> Cerminkan foto (seperti kaca)</label>
      <label class="cek"><input type="checkbox" id="s-raw" ${s.maintenance?"checked":""}> Mode perawatan (booth berhenti menerima pelanggan)</label>
      <label class="penuh">Catatan perawatan<input id="s-cat" maxlength="200" value="${esc(s.maintenance_note)}"></label>
      <p class="penuh small muted">Peluang rarity Kartu Koi (bobot relatif, diundi di server):</p>
      ${RARITY.map((r,i)=>`<label>${r}<input type="number" min="0" max="1000" data-rate="${r}" value="${Number((s.card_rates||{})[r]||0)}"></label>`).join("")}
      <p class="penuh small muted">Bayar booth (Kartu Koi dari booth tetap kenang-kenangan, tidak bernilai tukar):</p>
      <label class="cek penuh"><input type="checkbox" id="s-bayar" ${s.pay_enabled?"checked":""}> Wajib tiket (pelanggan mengetik kode tiket di iPad)</label>
      <label class="cek"><input type="checkbox" id="s-poin" ${s.pay_points?"checked":""}> Boleh tukar poin Kolam Koi</label>
      <label class="cek"><input type="checkbox" id="s-qris" ${s.pay_qris?"checked":""}> Boleh bayar QRIS + bukti</label>
      ${(()=>{const c={aktif:true,otomatis:false,salinan:1,struk_mm:80,foto:false,mutu:"tajam",...(s.print||{})};
        return `<p class="penuh small muted">Cetak hasil foto (struk Receipt ke printer thermal; gagal cetak tidak menghambat pelanggan, QR tetap tampil):</p>
      <label class="cek"><input type="checkbox" id="c-aktif" ${c.aktif?"checked":""}> Tampilkan tombol Cetak di iPad</label>
      <label class="cek"><input type="checkbox" id="c-oto" ${c.otomatis?"checked":""}> Cetak otomatis setelah foto jadi (butuh printer Bluetooth tersambung)</label>
      <label>Lebar kertas struk<select id="c-mm">${[58,80].map(m=>`<option value="${m}"${c.struk_mm===m?" selected":""}>${m} mm</option>`).join("")}</select></label>
      <label>Mutu foto di struk<select id="c-mutu">${[["tajam","Tajam (bawaan, wajah paling jelas)"],["halus","Halus (gradasi kulit lembut)"],["kontras","Kontras (foto gelap / latar ramai)"]].map(([v,n])=>`<option value="${v}"${c.mutu===v?" selected":""}>${n}</option>`).join("")}</select></label>
      <label>Jumlah salinan struk<select id="c-sal">${[1,2].map(n=>`<option value="${n}"${c.salinan===n?" selected":""}>${n}</option>`).join("")}</select></label>
      <label class="cek penuh"><input type="checkbox" id="c-foto" ${c.foto?"checked":""}> Printer foto 4R sudah ada (tampilkan Cetak foto 4R untuk strip/kartu/poster/tiket)${c.foto?"":` <span class="small muted">· belum ada printer foto</span>`}</label>`})()}
      <h3 class="penuh">Harga struk</h3><p class="penuh small muted">Hilangkan centang untuk berhenti menjual. Ukuran yang kertasnya tidak ada di karavan sebaiknya dimatikan. Perubahan juga masuk ke Kasir.</p>
      ${(S.produk||[]).filter(diJual).map(p=>`<div class="harga-baris"><label>${esc(p.name)}${(p.layouts||[]).includes("cetak")?(p.layouts.some(l=>l==="mm58"||l==="mm80")?" (sekali bayar, 1-8 lembar)":" (per lembar)"):""} · Rp<input type="number" inputmode="numeric" min="500" max="1000000" step="500" required data-harga="${p.id}" value="${Number(p.price)}"></label>
        <label class="cek"><input type="checkbox" data-jual="${p.id}" ${p.active?"checked":""}> Dijual</label></div>`).join("")}
      <p class="penuh small muted">Poin Kolam Koi per produk:</p>
      ${(S.produk||[]).filter(p=>!(p.layouts||[]).includes("cetak")).map(p=>`<label>${esc(p.name)}${p.active?"":" (mati)"} · ${rp(p.price)}<input type="number" min="1" max="10000" data-poin="${p.id}" value="${Number(p.points||0)||""}"></label>`).join("")||`<p class="penuh small muted">Produk booth belum ada. Jalankan ulang booth/setup.sql.</p>`}
      <label>Harga poin cadangan (tanpa produk)<input id="s-hpoin" type="number" min="1" max="10000" value="${s.price_points}"></label>
      <label>Harga QRIS cadangan (Rp)<input id="s-hrp" type="number" min="1000" max="10000000" step="500" value="${s.price_rupiah}"></label>
      <label>Simpan foto bukti (hari)<input id="s-bukti" type="number" min="1" max="365" value="${s.proof_days}"></label>
      <button class="btn penuh">Simpan pengaturan</button></form>
      <p class="small muted">Retensi baru berlaku untuk hasil berikutnya. Berkas kedaluwarsa dihapus otomatis tiap jam; tombol Memori → Bersihkan tetap bisa dipakai.</p></section>`}
};

function formTema(){const e=S.edit,c=I.temaCfg(e.config);const opsi=(arr,v)=>arr.map(([k,l])=>`<option value="${k}"${k===v?" selected":""}>${esc(l)}</option>`).join("");
  const lokal=s=>s?new Date(new Date(s).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16):"";
  return `<section class="card"><h2>${e.baru?"Tema baru":"Ubah tema"}</h2><form id="ft" class="form-tema">
    <label>Kode (huruf kecil, minus)<input id="t-id" value="${esc(e.id||"")}" ${e.baru?"":"readonly"} required pattern="[a-z0-9][a-z0-9-]{1,39}"></label>
    <label>Nama<input id="t-nama" maxlength="60" value="${esc(e.name||"")}" required></label>
    <label>Kategori<select id="t-kat">${opsi(Object.entries(KATEGORI),e.category||"originals")}</select></label>
    <label>Urutan<input id="t-urut" type="number" value="${Number(e.sort||0)}"></label>
    <label>Warna kertas<input id="t-paper" type="color" value="${esc(c.paper)}"></label>
    <label>Warna tinta<input id="t-ink" type="color" value="${esc(c.ink)}"></label>
    <label>Warna aksen<input id="t-acc" type="color" value="${esc(c.accent)}"></label>
    <label>Pola<select id="t-pola">${opsi([["none","Polos"],["fret","Meander (kaminari)"],["seigaiha","Seigaiha (ombak)"],["wave","Gelombang"],["dots","Titik"]],c.pattern)}</select></label>
    <label>Huruf<select id="t-font">${opsi([["serif","Mincho (serif)"],["sans","Sans"],["mono","Mono"]],c.font)}</select></label>
    <label>Filter bawaan<select id="t-fil">${opsi(I.FILTER_URUT.map(f=>[f,I.t("id",f)]),c.filter)}</select></label>
    <label>Judul (≤40)<input id="t-judul" maxlength="40" value="${esc(c.title)}"></label>
    <label>Subjudul (≤40)<input id="t-sub" maxlength="40" value="${esc(c.subtitle||"")}"></label>
    <label class="cek"><input type="checkbox" id="t-logo" ${c.showLogo?"checked":""}> Tampilkan logo koi</label>
    <label class="cek"><input type="checkbox" id="t-aktif" ${e.active!==false?"checked":""}> Aktif</label>
    <label>Mulai tayang (opsional)<input id="t-mulai" type="datetime-local" value="${lokal(e.starts_at)}"></label>
    <label>Berhenti tayang (opsional)<input id="t-akhir" type="datetime-local" value="${lokal(e.ends_at)}"></label>
    <label class="penuh">Overlay bingkai PNG transparan 1200×1800 / 600×1800 (opsional, ≤3 MB)<input id="t-ov" type="file" accept="image/png"></label>
    <p class="small muted penuh">${e.overlay_path?`Overlay: ${esc(e.overlay_path)} <button type="button" class="btn sm ghost" id="t-ovhapus">Lepas overlay</button>`:"Tanpa overlay: bingkai dibuat dari warna & pola."}</p>
    <div class="penuh"><p class="small muted">Pratinjau pemilik (foto contoh kosong):</p><div class="pratinjau-tema" id="pv"></div></div>
    ${S.galat?`<p class="err penuh">${esc(S.galat)}</p>`:""}
    <div class="baris penuh"><button type="button" class="btn ghost" id="t-batal">Batal</button><button class="btn" id="t-simpan">Simpan tema</button></div></form></section>`}

function bacaForm(){const v=id=>$(id).value,iso=s=>s?new Date(s).toISOString():"";
  return {id:v("t-id").trim().toLowerCase(),name:v("t-nama").trim(),category:v("t-kat"),sort:Number(v("t-urut")||0),active:$("t-aktif").checked,
    starts_at:iso(v("t-mulai")),ends_at:iso(v("t-akhir")),overlay_path:S.edit.overlay_path||"",
    config:{paper:v("t-paper").toUpperCase(),ink:v("t-ink").toUpperCase(),accent:v("t-acc").toUpperCase(),pattern:v("t-pola"),font:v("t-font"),
      filter:v("t-fil"),title:v("t-judul"),subtitle:v("t-sub"),showLogo:$("t-logo").checked}}}
let logo=null,overlayImg=null;
function pratinjauTema(){const pv=$("pv");if(!pv)return;const f=bacaForm();pv.innerHTML="";
  for(const l of ["strip4","single","grid4"]){const c=R.rangkai({layout:l,shots:[],config:f.config,logo,overlay:overlayImg,tanggal:true,lang:"id",teks:"",skala:0.2});pv.appendChild(c)}}

/* ---------- Pengikat ---------- */
const B={
  masuk(){$("af").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;S.sibuk=true;$("ab").disabled=true;S.galat="";
    try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});if(r.error)throw r.error;S.user=r.data.user;await siap()}
    catch(err){S.galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":errMsg(err);render()}finally{S.sibuk=false;const b=$("ab");if(b)b.disabled=false}}},
  mfa(){keluarBtn();const k=$("mk");
    if(k){k.oninput=()=>{S.mfa.kode=k.value.replace(/\D/g,"").slice(0,6);k.value=S.mfa.kode};k.focus();
      $("mb").onclick=async()=>{if(S.mfa.kode.length!==6)return;try{await KoiMfa.buktikan(S.sb,{daftar:S.mfa.tahap==="daftar"?S.mfa.enroll:null,faktorId:S.mfa.faktor,kode:S.mfa.kode});S.mfa={tahap:null};await siap()}
        catch(e){S.mfa.pesan=KoiMfa.kodeSalah(e)?"Kode salah atau kedaluwarsa.":errMsg(e);S.mfa.kode="";render()}}}
    const d=$("md");if(d)d.onclick=async()=>{try{S.mfa.enroll=await KoiMfa.daftar(S.sb,"Booth");S.mfa.tahap="daftar"}catch(e){if(e.faktorId){S.mfa.faktor=e.faktorId;S.mfa.tahap="kode"}S.mfa.pesan=errMsg(e)}render()}},
  bukan(){keluarBtn()},
  utama(){keluarBtn();document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{S.tab=b.dataset.tab;S.edit=null;S.galat="";render();muatTab()});
    ({ringkas:bRingkas,tiket:bTiket,ultah:bUltah,tema:bTema,perangkat:bDev,memori:bMem,atur:bAtur}[S.tab]||(()=>{}))()}
};
function keluarBtn(){const o=$("out");if(o)o.onclick=async()=>{await S.sb.auth.signOut().catch(()=>{});S.user=null;S.screen="masuk";render()}}
const coba=async(f,pesan)=>{try{S.galat="";await f();if(pesan)toast(pesan)}catch(e){S.galat=errMsg(e)}render()};
function bRingkas(){document.querySelectorAll("[data-hari]").forEach(b=>b.onclick=()=>{S.hari=Number(b.dataset.hari);S.ov=null;render();muatTab()})}
function bTema(){
  if(!S.edit){const n=$("baru");if(n)n.onclick=()=>{S.edit={baru:true,config:{},active:true};overlayImg=null;render()};
    document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=async()=>{S.edit=Object.assign({},S.tema.find(x=>x.id===b.dataset.edit));
      overlayImg=S.edit.overlay_path?await R.muatGambar(urlAset(S.edit.overlay_path)).catch(()=>null):null;render()});return}
  $("ft").oninput=pratinjauTema;pratinjauTema();
  $("t-batal").onclick=()=>{S.edit=null;S.galat="";render()};
  const lepas=$("t-ovhapus");if(lepas)lepas.onclick=()=>{S.edit.overlay_path="";overlayImg=null;render()};
  $("t-ov").onchange=async e=>{const f=e.target.files[0];if(!f)return;
    if(f.type!=="image/png"||f.size>3145728){toast("Overlay harus PNG ≤ 3 MB");e.target.value="";return}
    const id=$("t-id").value.trim().toLowerCase();if(!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)){toast("Isi kode tema dulu");e.target.value="";return}
    const b=new Uint8Array(8);crypto.getRandomValues(b);const path="tema/"+id+"/"+Array.from(b,x=>x.toString(16).padStart(2,"0")).join("")+".png";
    const {error}=await S.sb.storage.from("booth-aset").upload(path,f,{contentType:"image/png",upsert:false});
    if(error){toast(errMsg(error));return}
    const simpan=bacaForm();S.edit=Object.assign(S.edit,simpan,{overlay_path:path});overlayImg=await R.muatGambar(URL.createObjectURL(f)).catch(()=>null);toast("Overlay terunggah");render()};
  $("ft").onsubmit=e=>{e.preventDefault();const f=bacaForm();
    coba(async()=>{await rpc("booth_theme_save",{p:f});S.edit=null;S.tema=await rpc("booth_admin_themes")},"Tema tersimpan")}}
const urlAset=p=>CFG.supabaseUrl.replace(/\/+$/,"")+"/storage/v1/object/public/booth-aset/"+p.split("/").map(encodeURIComponent).join("/");
function bDev(){document.querySelectorAll("[data-dev]").forEach(b=>b.onclick=()=>{const ok=b.dataset.ok==="1";
  if(!ok&&!confirm("Blokir iPad ini? Booth di iPad itu langsung berhenti."))return;
  coba(async()=>{await rpc("booth_device_decide",{p_device:b.dataset.dev,p_approve:ok});S.dev=await rpc("booth_devices_list")},ok?"iPad disetujui":"iPad diblokir")})}
// Foto booth untuk dicetak ulang: berkas lama di Supabase Storage, berkas baru di Cloudflare R2 (booth/r2.js).
async function urlFotoBooth(p){
  const {data,error}=await S.sb.storage.from("booth").createSignedUrl(p,300);if(!error&&data)return data.signedUrl;
  if(!window.BoothR2)throw error;const {data:s}=await S.sb.auth.getSession();return BoothR2.lihat(CFG,s.session.access_token,p);
}
function bMem(){
  document.querySelectorAll("[data-cetak-ulang]").forEach(b=>b.onclick=()=>{const x=(S.mem||[]).find(m=>m.id===b.dataset.cetakUlang);if(!x)return;
    if(x.layout==="receipt"&&BoothCetak.didukung())BoothCetak.mulai(); // sebelum await: izin ketukan
    b.disabled=true;(async()=>{try{const fotoUrl=await urlFotoBooth(x.photo_path);
      const c={struk_mm:80,salinan:1,...((S.ov&&S.ov.settings&&S.ov.settings.print)||{})};
      const cara=await BoothCetak.cetakUlang(fotoUrl,x.layout,{struk_mm:c.struk_mm,salinan:c.salinan,bt:true});
      if(cara==="unduh")toast("Gambar disimpan; cetak lewat app printer.")}
    catch(e){if(!e||e.name!=="NotFoundError")toast("Belum tercetak: "+((e&&e.message)||e))}finally{b.disabled=false}})()});document.querySelectorAll("[data-cabut]").forEach(b=>b.onclick=()=>{if(!confirm("Cabut memori ini? QR pelanggan langsung tidak bisa dibuka. Tidak bisa dibatalkan."))return;
    coba(async()=>{await rpc("booth_memory_revoke",{p_id:b.dataset.cabut});S.mem=await rpc("booth_admin_memories",{p_limit:100})},"Memori dicabut")});
  const c=$("bersih");if(c)c.onclick=()=>coba(async()=>{const daftar=await rpc("booth_cleanup_list"),bukti=await rpc("booth_proof_cleanup_list");
    if(!daftar.length&&!bukti.length){toast("Tidak ada berkas yang perlu dihapus");return}
    if(!confirm(`Hapus permanen ${daftar.length} berkas foto kedaluwarsa/dicabut/yatim dan ${bukti.length} foto bukti bayar lama? Tidak bisa dikembalikan.`))return;
    for(const [bucket,isi] of [["booth",daftar],["booth-bukti",bukti]])
      for(let i=0;i<isi.length;i+=100){const {error}=await S.sb.storage.from(bucket).remove(isi.slice(i,i+100));if(error)throw error}
    const n=await rpc("booth_cleanup_done");await rpc("booth_proof_cleanup_done");S.mem=await rpc("booth_admin_memories",{p_limit:100});
    toast(`${daftar.length+bukti.length} berkas dihapus, ${n} memori ditandai`)})}
function bTiket(){const f=$("fv");if(f)f.onsubmit=e=>{e.preventDefault();const jenis=[...f.querySelectorAll("[name=v-jenis]:checked")].map(x=>x.value);if(!jenis.length)return toast("Pilih dulu voucher ini untuk apa.");
    coba(async()=>{S.vbaru=await rpc("booth_voucher_create",{p_count:Number($("v-n").value),p_note:$("v-cat").value,p_jenis:jenis});S.tk=await rpc("booth_admin_tickets",{p_limit:100})},"Voucher dibuat")};
  document.querySelectorAll("[data-batal]").forEach(b=>b.onclick=()=>{const alasan=prompt("Alasan membatalkan tiket ini? (min. 3 huruf)");if(!alasan)return;
    coba(async()=>{await rpc("booth_ticket_cancel",{p_id:b.dataset.batal,p_note:alasan});S.tk=await rpc("booth_admin_tickets",{p_limit:100})},"Tiket dibatalkan")})}
function bUltah(){const f=$("ful");if(!f)return;const pilih=n=>[...f.querySelectorAll(`[name=${n}]:checked`)].map(x=>x.value);
  f.onsubmit=e=>{e.preventDefault();const jenis=pilih("u-jenis"),gaya=pilih("u-gaya");if(!jenis.length||!gaya.length)return toast("Pilih minimal satu hadiah foto dan satu bingkai.");
    coba(async()=>{S.ul=await rpc("booth_ultah_simpan",{p:{aktif:$("u-aktif").checked,min_belanja:Number($("u-min").value),berlaku_hari:Number($("u-hari").value),minuman:$("u-minum").value.trim(),batas_harian:Number($("u-batas").value),jenis,gaya,email:$("u-email").checked,foto_hari:Number($("u-foto").value)}})},"Hadiah ulang tahun tersimpan")};
  document.querySelectorAll("[data-buka]").forEach(b=>b.onclick=()=>coba(async()=>{await rpc("booth_ultah_buka",{p_id:b.dataset.buka});S.ul=await rpc("booth_ultah_admin")},"Kunci dibuka"));
  document.querySelectorAll("[data-nota]").forEach(b=>b.onclick=async()=>{const {data,error}=await S.sb.storage.from("booth-bukti").createSignedUrl(b.dataset.nota,300);if(error||!data)return toast("Foto notanya tidak bisa dibuka.");
    const g=document.createElement("img");g.src=data.signedUrl;g.alt="Foto nota";g.className="foto-nota";b.replaceWith(g)})}
const diJual=p=>(p.layouts||[]).some(l=>l==="receipt"||l==="cetak"||l==="single"||l==="strip2");
function bAtur(){const f=$("fs");if(!f)return;f.onsubmit=e=>{e.preventDefault();
  coba(async()=>{const s=await rpc("booth_settings_save",{p:{retention_days:Number($("s-ret").value),idle_seconds:Number($("s-idle").value),
    max_sessions_10min:Number($("s-max").value),motion_enabled:$("s-mot").checked,...($("s-gif")?{gif_enabled:$("s-gif").checked}:{}),mirror:$("s-cer").checked,maintenance:$("s-raw").checked,
    maintenance_note:$("s-cat").value,
    card_rates:Object.fromEntries([...document.querySelectorAll("[data-rate]")].map(e=>[e.dataset.rate,Number(e.value||0)])),
    pay_enabled:$("s-bayar").checked,pay_points:$("s-poin").checked,pay_qris:$("s-qris").checked,
    price_points:Number($("s-hpoin").value),price_rupiah:Number($("s-hrp").value),proof_days:Number($("s-bukti").value),
    variant_points:Object.fromEntries([...document.querySelectorAll("[data-poin]")].filter(e=>e.value).map(e=>[e.dataset.poin,Number(e.value)])),
    print:{mutu:$("c-mutu").value,aktif:$("c-aktif").checked,otomatis:$("c-oto").checked,struk_mm:Number($("c-mm").value),salinan:Number($("c-sal").value),foto:$("c-foto").checked}}});
    S.ov.settings=s;
    // Harga lewat fungsi menu Kasir: khusus pemilik, tercatat di riwayat harga. Hanya yang berubah yang dikirim.
    for(const p of (S.produk||[]).filter(diJual)){const h=Number(f.querySelector(`[data-harga="${p.id}"]`).value),j=f.querySelector(`[data-jual="${p.id}"]`).checked;
      if(h!==Number(p.price)||j!==p.active)await rpc("pos_variant_save",{p:{id:p.id,price:h,active:j}})}
    S.produk=await rpc("booth_admin_produk")},"Pengaturan tersimpan")}}

async function muatTab(){
  try{if(S.tab==="ringkas"||S.tab==="atur"){if(!S.ov||S.tab==="ringkas")S.ov=await rpc("booth_admin_overview",{p_days:S.hari});
      if(S.tab==="atur"&&!S.produk)S.produk=await rpc("booth_admin_produk").catch(()=>[])}
    else if(S.tab==="tiket"){S.tk=await rpc("booth_admin_tickets",{p_limit:100});if(!S.ov)S.ov=await rpc("booth_admin_overview",{p_days:S.hari})}
    else if(S.tab==="bentuk"){if(!S.produk)S.produk=await rpc("booth_admin_produk").catch(()=>[])}
    else if(S.tab==="ultah")S.ul=await rpc("booth_ultah_admin");
    else if(S.tab==="tema")S.tema=await rpc("booth_admin_themes");
    else if(S.tab==="perangkat")S.dev=await rpc("booth_devices_list");
    else if(S.tab==="memori")S.mem=await rpc("booth_admin_memories",{p_limit:100});
  }catch(e){S.galat=errMsg(e)}
  if(S.screen==="utama")render();
}

/* Sudah login: pastikan aal2, lalu pastikan pemilik (server yang memutuskan). */
async function siap(){
  // pemilik, atau admin (kolam/hub-admin.sql); modul Booth admin diperiksa server di tiap booth_* (kk_owner_mfa)
  peranSaya=await rpc("booth_me");if(!["pemilik","admin"].includes(peranSaya)){S.galat="";S.screen="bukan";return render()}
  if(peranSaya==="admin"&&KHUSUS.includes(S.tab))S.tab="ringkas";
  const {data:a}=await S.sb.auth.mfa.getAuthenticatorAssuranceLevel();
  // sesi Google pemilik (kolam/admin-google.sql) tidak ber-aal2: tanya server
  if((!a||a.currentLevel!=="aal2")&&!((await rpc("kk_peran_saya").catch(()=>null))||{}).mfa){S.mfa.faktor=await KoiMfa.faktor(S.sb);S.mfa.tahap=S.mfa.faktor?"kode":"belum";S.screen="mfa";return render()}
  try{S.ov=await rpc("booth_admin_overview",{p_days:S.hari})}
  catch(e){S.galat=errMsg(e);S.screen=/Khusus pemilik/.test(S.galat)?"bukan":"utama";if(S.screen==="bukan")S.galat="";return render()}
  S.screen="utama";render();
}
async function mulai(){
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-admin-auth"},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:Gerak.fetchBatas(20000)}}:{})}); // login Admin Kolam Koi: satu login + satu kode 2 langkah
  logo=await R.muatGambar("../../assets/logo.png").catch(()=>null);
  const {data}=await S.sb.auth.getSession();
  if(!data||!data.session){S.screen="masuk";return render()}
  S.user=data.session.user;
  try{await siap()}catch(e){S.galat=errMsg(e);S.screen="masuk";render()}
}
mulai();
})();
