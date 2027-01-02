/* Pemilik Booth · Tjap Dua Koi: Ringkasan (analitik), Tema (Theme Engine + pratinjau), Perangkat, Memori (QR), Atur.
   Wajib pemilik + verifikasi 2 langkah (aal2); server memeriksa ulang di setiap fungsi booth_* (kk_owner_mfa). */
(function(){
"use strict";
const MG=window.MasukGoogle||null,CFG=window.BOOTH_CONFIG||{},I=window.BoothInti,R=window.BoothKomposisi;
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
// Menu berkelompok, satu keluarga dengan Atur di Kasir (pemilik 27 Des: "jangan yang nda jelas begini aku bingung"): nama + satu kalimat isi.
const MENU=[["Jualan",[["sakelar","Sakelar","Nyalakan atau matikan fitur dan bingkai"],["atur","Harga dan pengaturan","Harga cetakan, cara bayar, printer, layar iPad"],["tiket","Tiket dan voucher","Siapa yang sudah bayar, kode foto gratis"],["ultah","Hadiah ulang tahun","Foto gratis untuk member yang berulang tahun"]]],
  ["Cetakan",[["bentuk","Bentuk cetakan","Semua ukuran struk, strip, dan 4R beserta namanya"],["tema","Tema bingkai","Warna, judul, dan jadwal tayang"]]],
  ["iPad dan foto",[["memori","Foto tamu","Cetak ulang, tutup QR, bersihkan foto lama"],["perangkat","Perangkat iPad","Izinkan iPad baru, blokir iPad yang hilang"]]]];
// Admin (kolam/hub-admin.sql): Atur (harga, poin, cetak) dan Perangkat (setujui iPad) khusus pemilik; server juga menolak.
const KHUSUS=["sakelar","perangkat","atur","ultah"];let peranSaya="pemilik";
const menuSaya=()=>MENU.map(([j,b])=>[j,b.filter(([k])=>peranSaya!=="admin"||!KHUSUS.includes(k))]).filter(([,b])=>b.length);
const rp=n=>"Rp "+angka(n);
const STATUS={siap:"belum dipakai",dipakai:"sudah dipakai",menunggu:"bukti belum dicek",ditolak:"batal",pending:"menunggu izin",approved:"boleh dipakai",blocked:"diblokir",active:"bisa dibuka",expired:"lewat masanya",revoked:"ditutup",purged:"sudah dihapus"};
const pemuat=t=>window.Gerak&&Gerak.pemuat?Gerak.pemuat(t):`<p class="muted tengah" role="status">${t}</p>`;
const tunggu=t=>S.galat?`<section class="card"><p>Bagian ini belum terbuka.</p><button type="button" class="btn" id="lagi">Coba lagi</button></section>`:pemuat(t);
const CARA={poin:"Poin",qris:"QRIS",voucher:"Voucher",kasir:"Kasir"};

const S={sb:null,user:null,screen:"muat",tab:"ringkas",rinci:false,lipat:"harga",galat:"",sibuk:false,hari:7,
  ov:null,tema:null,edit:null,dev:null,mem:null,tk:null,vbaru:null,mfa:{tahap:null,faktor:null,enroll:null,kode:"",pesan:""}};
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}

function render(){$("app").innerHTML=(V[S.screen]||(()=>""))();(B[S.screen]||(()=>{}))()}
// Kepala = karavan malam (pemilik 27 Des: "nda mirip karavan ku"). Penuh di Ringkasan dan layar masuk, pendek di tab kerja.
const G=d=>`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IKON={sakelar:G('<rect x="2.500" y="4" width="19" height="7" rx="3.500"/><circle cx="18" cy="7.500" r="1.500"/><rect x="2.500" y="14" width="19" height="7" rx="3.500"/><circle cx="6" cy="17.500" r="1.500"/>'),ringkas:G('<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'),tiket:G('<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2"/>'),
  ultah:G('<path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15c2 2 4 2 5.3 0 1.400 2 4 2 5.400 0 1.300 2 3.300 2 5.300 0M12 11V7M12 4v.5"/>'),bentuk:G('<rect x="4" y="3" width="6" height="18" rx="1"/><rect x="13" y="7" width="8" height="10" rx="1"/>'),
  tema:G('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4M15.500 8.500h.01"/>'),perangkat:G('<rect x="5" y="2.500" width="14" height="19" rx="2"/><path d="M10.500 18.500h3"/>'),
  memori:G('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-6v-2"/>'),atur:G('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'),
  meja:G('<path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 13h10v8H7z"/>')};
const adegan=(penuh,kanan="")=>`<header class="kepala-booth${penuh?" penuh":""}"><h1>Pemilik Booth</h1>${kanan}</header>`;
const kepala=()=>{const m=S.screen==="utama"&&MENU.flatMap(x=>x[1]).find(([k])=>k===S.tab);
  return m?`<header class="kepala-booth isi"><button type="button" id="balik" aria-label="Kembali">${G('<path d="m14.500 5-7 7 7 7"/>')}</button><div><h1 tabindex="-1">${m[1]}</h1><p>${m[2]}</p></div></header>`
    :adegan(true,'<button type="button" class="btn sm" id="out">Keluar</button>')};
const baris=(tag,sifat,ikon,nama,ket,angka="")=>`<${tag} ${sifat} class="pintu"><span class="pintu-ikon">${IKON[ikon]}</span><span class="pintu-teks"><b>${nama}</b><small>${ket}</small></span>${angka?`<span class="pintu-angka">${angka}</span>`:""}<i aria-hidden="true">${G('<path d="m9.500 5 7 7-7 7"/>')}</i></${tag}>`;
const pintuMeja=()=>baris("a",'href="../meja/"',"meja","Meja cetak","Antrean struk dan jumlah cetak hari ini");
const menu=()=>menuSaya().map(([j,b],i,a)=>`<nav class="card menu-pintu" aria-label="${j}"><h2>${j}</h2>${b.map(([k,n,t])=>baris("button",`type="button" data-tab="${k}"`,k,n,t)).join("")}${i===a.length-1?pintuMeja():""}</nav>`).join("");

const V={
  muat:()=>`${pemuat("Membuka Pemilik Booth")}`,
  masuk:()=>`${adegan(true)}
    <section class="card"><h2>Masuk</h2><form id="af">${MG?MG.blok(CFG.googleClientId):""}<label>Email<input id="em" type="email" autocomplete="username" required></label>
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
  bukan:()=>kepala()+`<section class="card"><h2>Khusus pemilik</h2><p class="muted">Akun ini bukan pemilik. Pengelolaan kru tetap di Kasir → Atur → Karyawan.</p>${S.galat?`<p class="err">${esc(S.galat)}</p>`:""}</section>`,
  utama:()=>kepala()+(S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:"")+(T[S.tab]||(()=>""))()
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
// Sakelar (pemilik 29 Des 2026: "semua harus ada sakelar"). Tiap ketukan langsung tersimpan. Kolom lama (GIF, video, terang, cermin, tutup booth) tetap di kolomnya sendiri; sisanya di `saklar` (booth/sakelar.sql).
const SAKELAR=[["Darurat",[["maintenance","Booth buka","iPad menerima tamu","iPad menampilkan pesan tutup","Tutup booth? Tamu di iPad tidak bisa mulai foto sampai dinyalakan lagi."],["foto","Halaman foto tamu","QR di struk bisa dibuka","Semua QR ditutup, foto tetap tersimpan","Tutup semua halaman foto tamu? Fotonya tidak dihapus dan bisa dibuka lagi kapan saja."],["email","Kirim foto lewat email","Tamu bisa minta fotonya dikirim","Tidak ada email foto yang dikirim"],["tv","TV karavan","Menampilkan foto yang diizinkan tamu","TV tidak menampilkan foto tamu"]]],
  ["Alur tamu",[["timer","Hitungan waktu memilih","Terlihat dari awal, habis = lanjut sendiri","Tamu memilih tanpa batas waktu"],["tambah","Tombol tambah waktu","Sekali di tiap tahap memilih","Tamu tidak bisa menambah waktu"],["lebih","Jepret lebih, lalu pilih","Tamu memilih foto terbaiknya","Jepret pas sejumlah kotaknya"],["filter","Filter warna","Asli, hitam putih, hangat, dingin, film","Asli dan hitam putih saja"],["stiker","Stiker","Ditempel tamu sebelum dicetak","Tidak ada stiker"]]],
  ["Printer bermasalah",[["kartu","Kartu cetak","Printer mati, tamu dapat kode untuk cetak di lain hari","Karyawan tidak bisa membuat kartu baru"]]],
  ["Kamera dan hasil",[["auto_bright","Terangkan foto gelap","Foto malam dibuat lebih terang","Foto apa adanya"],["flash","Flash layar","Layar jadi putih sebelum foto","Layar tidak ikut menerangi"],["lensa","Lensa dan suasana","Tamu bisa memilih lensa bulat","Lensa biasa saja"],["mirror","Foto dicerminkan","Seperti melihat kaca","Seperti dilihat orang lain"],["motion_enabled","Video gerak","Rekaman singkat di antara foto","Foto diam saja"],["gif_enabled","GIF","Ada di halaman foto tamu","Tidak ada di halaman foto tamu"],["tulisan","Tulisan dan tanggal","Tamu bisa menulis di foto","Tidak ada tulisan tambahan"],["inggris","Pilihan bahasa Inggris","Tombol ID dan EN tampil","Bahasa Indonesia saja"]]]];
/* Angka alur: [kunci, nama, bawaan, langkah, paling kecil, paling besar]. Tampil di bawah sakelarnya. Batas yang sama dijaga booth/sakelar.sql. */
const ANGKA={timer:[["detik_bingkai","Pilih bingkai",120,30,30,600],["detik_pilih","Pilih foto",45,15,30,300],["detik_cek","Cek hasil",60,15,30,300],["detik_hias","Menghias",90,15,30,600]],tambah:[["detik_tambah","Tambahannya",30,10,20,120]],lebih:[["jepret_lebih","Tambahan jepret",2,1,1,4]],stiker:[["stiker_maks","Paling banyak",8,1,1,20]],kartu:[["kartu_hari","Berlaku",7,1,1,30]]};
const tulisAngka=(k,v)=>k.startsWith("detik_")?Math.floor(v/60)+":"+String(v%60).padStart(2,"0"):k==="stiker_maks"?v+" stiker":k==="kartu_hari"?v+" hari":"+"+v+" foto";
const DI_SAKLAR=["kartu","timer","tambah","lebih","filter","stiker","foto","email","tv","flash","lensa","tulisan","inggris"],BALIK=["maintenance"];
const nyala=(s,k)=>DI_SAKLAR.includes(k)?(s.saklar||{})[k]!==false:BALIK.includes(k)?!s[k]:!!s[k],kirimSakelar=(k,v)=>DI_SAKLAR.includes(k)?{saklar:{[k]:v}}:{[k]:BALIK.includes(k)?!v:v};
const konsepBingkai=()=>{const SB=window.StrukBingkai;return SB?[...new Set(SB.URUT.map(SB.konsep))].map(k=>[k,SB.DESAIN[k+"1"][0]]):[]},bingkaiMati=s=>(s.saklar||{}).bingkai||[];
const T={
  sakelar(){const s=(S.ov||{}).settings;if(!s)return tunggu("Membuka sakelar");if(!("saklar" in s))return `<section class="card"><p>Sakelarnya belum dipasang di database.</p></section>`;
    const mati=bingkaiMati(s),B=konsepBingkai(),adaMati=mati.length||SAKELAR.some(([,b])=>b.some(([k])=>k in s||DI_SAKLAR.includes(k)?!nyala(s,k):false));
    const satu=([k,n,on,off])=>{const y=nyala(s,k);return `<button type="button" class="sakelar" role="switch" aria-checked="${y}" data-sakelar="${k}"><span><b>${n}</b><small>${y?on:off}</small></span><i aria-hidden="true"></i></button>${y&&ANGKA[k]?`<div class="angka-alur">${ANGKA[k].map(([a,n,b,l,min,maks])=>{const v=(s.saklar||{})[a]||b;return `<div data-angka="${a}"><span>${n}</span><button type="button" data-kurang ${v<=min?"disabled":""} aria-label="Kurangi ${n}">−</button><b role="status">${tulisAngka(a,v)}</b><button type="button" data-tambah ${v>=maks?"disabled":""} aria-label="Tambah ${n}">+</button></div>`}).join("")}</div>`:""}${k==="kartu"&&S.gratis?`<p class="small muted" id="gratis">30 hari terakhir: ${angka(S.gratis.ulang)} cetak ulang, ${angka(S.gratis.gagal)} gagal cetak, ${angka(S.gratis.kartu)} kartu dibuat, ${angka(S.gratis.terpakai)} terpakai.</p>`:""}`};
    return `${SAKELAR.map(([j,b])=>`<section class="card"><h2>${j}</h2>${b.filter(([k])=>DI_SAKLAR.includes(k)||k in s).map(satu).join("")}</section>`).join("")}
      <section class="card"><h2>Bingkai</h2><p class="small muted">${angka(B.length-mati.filter(m=>B.some(([k])=>k===m)).length)} dari ${angka(B.length)} dipakai. Yang mati hilang dari iPad untuk tamu berikutnya.</p>
      <div class="kisi-konsep">${B.map(([k,n])=>`<button type="button" class="konsep" role="switch" aria-checked="${!mati.includes(k)}" data-konsep="${k}"><span class="konsep-foto"><img src="../struk/${StrukBingkai.contoh(k+"2","v",80)}.webp" alt="" loading="lazy" decoding="async"></span><b>${esc(n)}</b><i aria-hidden="true"></i></button>`).join("")}</div>
      <p class="small muted">Bingkai ulang tahun diatur di Hadiah ulang tahun. Cetakan yang dijual diatur di Harga dan pengaturan.</p></section>
      ${adaMati?`<div class="simpan-lekat"><button type="button" class="btn" id="nyala-semua">Nyalakan semua lagi</button></div>`:""}`},
  bentuk(){const B=window.BoothBentuk,SB=window.StrukBingkai;if(!B||!SB)return `<p class="muted">Daftar bentuk gagal dimuat. Muat ulang halaman ini.</p>`;
    const tema=(k,n)=>SB.untuk(n,k==="struk"?80:k),nm=j=>SB.DESAIN[j][0];
    return `<p class="pengantar">Ada ${B.semua().length} cetakan dengan ${new Set(B.semua().map(x=>x.nama)).size} nama. Tamu membaca nama yang sama di iPad.</p>
    ${KERTAS.map(([k,judul,ket],i)=>{const isi=["v","h"].flatMap(a=>Object.keys(B.NAMA[k][a]).map(n=>({a,n:+n}))),harga=hargaBentuk(k),penuh=[...new Set(tema(k,2).map(nm))];
      return `<section class="card bentuk-grup"><h2>${judul}</h2><p class="small muted">${ket}</p>${harga?`<p class="bentuk-harga">${harga.split(" · ").map(x=>`<span>${esc(x)}</span>`).join("")}</p>`:""}
      <ul class="bentuk-kisi">${isi.map(({a,n},x)=>{const J=tema(k,n),j=J[(x*5+i*3)%J.length],sedikit=J.length<penuh.length;
        return `<li class="${a}"><span class="bentuk-foto"><img src="../struk/${SB.contoh(j,a,k==="struk"?80:k)}.webp" alt="Contoh ${esc(B.nama(k,a,n))}, tema ${esc(nm(j))}" loading="lazy" decoding="async"></span>
          <b>${esc(B.nama(k,a,n))}</b><span>${k==="pt"?esc(JADI[n])+"<br>":""}${k==="pt"?SB.jepret(j,"pt"):n} kali jepret</span>${sedikit?`<small>Baru di ${J.length} tema: ${esc(J.map(nm).join(", "))}</small>`:""}</li>`}).join("")}</ul>
      <details><summary>Ada di ${penuh.length} tema</summary><p class="small">${esc(penuh.join(", "))}</p></details></section>`}).join("")}`},
  ringkas(){const o=S.ov;if(!o)return tunggu("Menghitung sesi")+menu();const x=o.totals;
    // Angka utama jadi kalimat ("11 dari 14 sesi selesai"); angka teknis jadi daftar ringkas (pemilik membaca sekilas di HP)
    const persen=x.sessions?Math.min(100,Math.round(x.done/x.sessions*100)):0;
    return `<section class="card ringkas"><h2>Ringkasan</h2>
      <div class="segmen" role="group" aria-label="Rentang waktu">${[1,7,30].map(d=>`<button type="button" class="${S.hari===d?"on":""}" aria-pressed="${S.hari===d}" data-hari="${d}">${d===1?"Hari ini":d+" hari"}</button>`).join("")}</div>
      ${Number(x.sessions)?`<div class="cerita"><p><b>${angka(x.done)}</b><span>dari ${angka(x.sessions)} sesi selesai</span></p><div class="ukur" role="img" aria-label="${persen} persen sesi selesai"><i style="width:${persen}%"></i></div></div>
      <div class="angka-utama"><div><b>${angka(x.photos)}</b><span>foto jadi</span></div><div${Number(x.abandoned)?' class="awas"':""}><b>${angka(x.abandoned)}</b><span>ditinggal di tengah jalan</span></div></div>`:`<p class="kosong-booth">${S.hari===1?"Belum ada yang foto hari ini.":`Belum ada yang foto dalam ${S.hari} hari terakhir.`}</p>`}
      <details id="rinci"${S.rinci?" open":""}><summary>Angka lengkap</summary><dl class="angka-kecil">${[["Tamu tanpa akun",x.guest],["Member Kolam Koi",x.member],["Video gerak",x.motion],["Ulang foto",x.retakes],["Kamera gagal",x.capture_fails],
        ["Lama rata-rata",`${angka(x.avg_seconds)} detik`],["Kenangan masih bisa diunduh",o.memories.active],["Dibuka pelanggan lewat QR",o.memories.views]]
        .map(([l,v])=>`<div><dt>${l}</dt><dd>${typeof v==="string"?esc(v):angka(v)}</dd></div>`).join("")}</dl>
      <p class="small muted">Ruang simpan foto terpakai ${mb(o.storage_bytes)} dari 1 GB gratis.</p>
      <h3>Per hari</h3>${batang(o.daily,r=>/^\d{4}-\d\d-\d\d/.test(r.day)?new Intl.DateTimeFormat("id-ID",{timeZone:"UTC",weekday:"short",day:"numeric",month:"short"}).format(new Date(r.day.slice(0,10)+"T00:00:00Z")):r.day,r=>r.sessions)}
      <h3>Tema terpopuler</h3>${batang(o.by_theme,r=>r.theme,r=>r.sessions)}
      <h3>Gaya terpopuler</h3>${batang(o.by_layout,r=>I.t("id",r.layout),r=>r.sessions)}</details></section>
      ${peranSaya==="admin"?`<p class="pengantar">Harga, hadiah ulang tahun, dan izin iPad hanya bisa dibuka pemilik.</p>`:""}${menu()}`},
  tiket(){const d=S.tk,s=S.ov&&S.ov.settings;if(!d)return tunggu("Membuka daftar tiket");const x=d.summary,bos=peranSaya!=="admin";
    return `<section class="card"><p class="keadaan ${s&&s.pay_enabled?"nyala":""}">${s&&s.pay_enabled?"Tamu harus punya tiket sebelum foto.":"Booth sedang gratis, tamu tidak perlu tiket."}${bos?" Ubah di Harga dan pengaturan, bagian Cara bayar.":""}</p>
      <div class="cerita uang"><p><b>${rp(x.qris_rupiah)}</b><span>masuk lewat QRIS, 30 hari terakhir</span></p></div>
      <dl class="angka-kecil">${[["Tiket dibayar QRIS",x.qris],["Tiket dibayar poin",x.poin],["Poin yang terpakai",x.points],["Voucher sudah dipakai",x.voucher_used],["Tiket belum dipakai",x.unused]].map(([l,v])=>`<div><dt>${l}</dt><dd>${angka(v)}</dd></div>`).join("")}</dl>
      <div class="menu-pintu">${baris("a",'href="../kasir/"',"tiket","Cek bukti QRIS","Cocokkan bukti bayar dengan mutasi",Number(x.qris_waiting)?angka(x.qris_waiting):"")}${baris("a",'href="../bayar/"',"perangkat","Halaman beli tiket","Yang dibuka member di HP mereka")}</div></section>
      ${bos?`<section class="card"><h2>Buat voucher</h2><p class="small muted">Satu kode untuk satu kali foto gratis. Tamu mengetiknya di iPad. Kalau kamu centang lebih dari satu, tamu yang memilih. Struk sudah termasuk Struk Hidup.</p>
      <form id="fv" class="form-tema"><label>Jumlah (1-50)<input id="v-n" type="number" min="1" max="50" value="1" required></label>
        <label>Catatan<input id="v-cat" maxlength="200" placeholder="Boleh kosong"></label><fieldset class="v-jenis tiga"><legend>Voucher ini untuk</legend>${[["struk","Struk"],["strip","Strip foto"],["4r","Foto 4R"]].map(([k,n],i)=>`<label><input type="checkbox" name="v-jenis" value="${k}"${dijualVoucher(k)?i?"":" checked":" disabled"}> ${n}${dijualVoucher(k)?"":" (tidak dijual)"}</label>`).join("")}</fieldset><button class="btn penuh">Buat voucher</button></form>
      ${S.vbaru?`<p class="small">Kode baru (salin sekarang):</p><p class="kode">${S.vbaru.map(esc).join(" · ")}</p>`:""}</section>`:""}
      <section class="card"><h2>Tiket terbaru</h2>${d.tickets.length?`<ul class="daftar">${d.tickets.map(t=>`<li><div class="d-isi"><b class="kode">${esc(t.code)}</b><span>${CARA[t.method]||esc(t.method)}${t.method==="qris"?" "+rp(t.amount):t.method==="poin"?" "+angka(t.points)+" poin":""}${t.nickname?" · "+esc(t.nickname):""}</span>
        <small>Dibuat ${waktu(t.created_at)}${t.used_at?", dipakai "+waktu(t.used_at):""}${t.note?"<br>"+esc(t.note):""}</small></div>
        <div class="d-aksi"><span class="status ${t.status==="ditolak"?"revoked":t.status==="siap"?"active":""}">${STATUS[t.status]||esc(t.status)}</span>${bos&&(t.status==="siap"||t.status==="menunggu")?`<button class="btn sm ghost" data-batal="${esc(t.id)}">Batalkan</button>`:""}</div></li>`).join("")}</ul>`
        :`<p class="kosong-booth">Belum ada tiket.<small>Tiket muncul di sini sesudah member membayar${bos?" atau kamu membuat voucher":""}.</small></p>`}</section>`},
  ultah(){const d=S.ul;if(!d)return tunggu("Membuka hadiah ulang tahun");const a=d.atur,cek=(n,o,v)=>o.map(([k,l])=>`<label><input type="checkbox" name="${n}" value="${k}"${v.includes(k)?" checked":""}> ${l}</label>`).join(""),ST={menunggu:"belum aktif",siap:"aktif",dipakai:"terpakai",ditolak:"lewat / batal",terkunci:"terkunci"};
    return `<section class="card"><p class="keadaan ${a.aktif?"nyala":""}">${a.aktif?"Hadiah sedang menyala.":"Hadiah sedang mati."} ${angka(d.berisi)} dari ${angka(d.member)} member sudah mengisi tanggal lahir.</p><p class="small muted">Di hari ulang tahunnya, member dapat kode di akunnya${a.email?" dan lewat email":""}. Kru mengaktifkan kode itu di Kasir, tab Booth.</p>
      <form id="ful" class="form-tema"><label class="saklar-baris"><input type="checkbox" id="u-aktif"${a.aktif?" checked":""}> Nyalakan hadiah ulang tahun</label>${a.aktif?"":`<p class="penuh small muted">Kalau dinyalakan, voucher Teh Tarik ulang tahun yang lama ikut mati, supaya hadiahnya tidak dobel.</p>`}
        <label>Belanja minimal (Rp)<input id="u-min" type="number" inputmode="numeric" min="0" max="1000000" step="1000" value="${esc(a.min_belanja)}" required></label><label>Berlaku berapa hari<input id="u-hari" type="number" min="1" max="60" value="${esc(a.berlaku_hari)}" required></label>
        <label>Minuman, boleh kosong<input id="u-minum" maxlength="40" value="${esc(a.minuman)}"></label><label>Batas per hari<input id="u-batas" type="number" min="1" max="200" value="${esc(a.batas_harian)}" required></label>
        <fieldset class="v-jenis tiga"><legend>Hadiah foto</legend>${cek("u-jenis",[["struk","Struk"],["strip","Strip foto"],["4r","Foto 4R"]],a.jenis)}</fieldset>
        <fieldset class="v-jenis" style="display:none"><legend>Bingkai yang boleh dipilih</legend>${cek("u-gaya",[["ulk","Kue Bertingkat"],["ulp","Eau de Kamu"],["ull","Naik Level"],["uld","Kado Rapi"]],a.gaya)}</fieldset>
        <label class="saklar-baris"><input type="checkbox" id="u-email"${a.email?" checked":""}> Kirim kodenya lewat email</label><label class="penuh">Foto nota dihapus setelah (hari)<input id="u-foto" type="number" min="1" max="90" value="${esc(a.foto_hari)}" required></label><button class="btn penuh">Simpan</button></form></section>
      <section class="card"><h2>Voucher ulang tahun</h2>${d.daftar.length?`<ul class="daftar">${d.daftar.map(x=>`<li><div class="d-isi"><b>${esc(x.nama)}</b><span class="kode">${esc(x.code)}</span><small>${esc(x.hadiah)}, berlaku sampai ${esc(x.sampai)}${x.kru?`<br>Diaktifkan ${esc(x.kru)}, ${waktu(x.jam)}, nota ${rp(x.total)}`:""}${x.email==="gagal"?"<br>Email gagal terkirim":""}</small></div>
        <div class="d-aksi"><span class="status ${x.status==="siap"?"active":x.status==="terkunci"||x.status==="ditolak"?"revoked":""}">${ST[x.status]||esc(x.status)}</span>${x.foto?`<button class="btn sm ghost" data-nota="${esc(x.foto)}">Lihat nota</button>`:""}${x.status==="terkunci"?`<button class="btn sm" data-buka="${esc(x.id)}">Buka kunci</button>`:""}</div></li>`).join("")}</ul>`:`<p class="kosong-booth">Belum ada voucher ulang tahun.<small>${a.aktif?"Kodenya muncul di sini pada hari ulang tahun member.":"Nyalakan dulu hadiahnya di atas."}</small></p>`}</section>`},
  tema(){if(S.edit)return formTema();const tm=S.tema;if(!tm)return tunggu("Membuka daftar tema");
    return `<section class="card"><button class="btn" id="baru">+ Tema baru</button>
      ${tm.length?`<ul class="daftar">${tm.map(x=>{const c=I.temaCfg(x.config);return `<li><div class="d-tema"><span class="contoh-warna" aria-hidden="true" style="background:${esc(c.paper)};color:${esc(c.ink)};border-color:${esc(c.accent)}">Aa</span><div class="d-isi"><b>${esc(x.name)}</b><small>${esc(KATEGORI[x.category]||x.category)}${x.starts_at?`<br>Mulai ${waktu(x.starts_at)}`:""}${x.ends_at?`<br>Berhenti ${waktu(x.ends_at)}`:""}</small></div></div>
        <div class="d-aksi"><span class="status ${x.live?"active":x.active?"":"revoked"}">${x.live?"tayang":x.active?"terjadwal":"mati"}</span><button class="btn sm ghost" data-edit="${esc(x.id)}">Ubah</button></div></li>`}).join("")}</ul>`:`<p class="kosong-booth">Belum ada tema.<small>Tekan Tema baru untuk membuat yang pertama.</small></p>`}</section>`},
  perangkat(){const d=S.dev;if(!d)return tunggu("Mencari iPad");
    return `<section class="card"><p class="small muted">iPad booth hanya untuk foto, tidak bisa dipakai jualan di Kasir.</p>
      ${d.length?`<ul class="daftar">${d.map(x=>`<li><div class="d-isi"><b>${esc(x.label||"iPad")}</b><span class="kode">${esc(x.id.slice(0,4).toUpperCase())}-${esc(x.id.slice(4,8).toUpperCase())}</span><small>Diminta ${esc(x.by_name||"kru")}, ${waktu(x.requested_at)}</small></div>
        <div class="d-aksi"><span class="status ${esc(x.status)}">${x.status==="revoked"?STATUS.blocked:STATUS[x.status]||esc(x.status)}</span>${x.status!=="approved"?`<button class="btn sm" data-dev="${esc(x.id)}" data-ok="1">${x.status==="revoked"?"Izinkan lagi":"Setujui"}</button>`:`<button class="btn sm ghost" data-dev="${esc(x.id)}" data-ok="0">Blokir</button>`}</div></li>`).join("")}</ul>`:`<p class="kosong-booth">Belum ada iPad yang minta izin.<small>Buka koi.dkandco.id/booth di iPad, lalu masuk dengan akun kru. Permintaannya muncul di sini.</small></p>`}</section>`},
  memori(){const m=S.mem;if(!m)return tunggu("Membuka foto tamu");
    return `<section class="card"><p class="small muted">Tutup QR kalau tamu minta fotonya tidak bisa dibuka lagi. QR yang sudah ditutup tidak bisa dibuka ulang.</p>
      ${m.length?`<ul class="daftar">${m.map(x=>`<li><div class="d-isi"><b>${esc(I.t("id",x.layout))}</b><span>Tema ${esc(x.theme_name)}${x.motion?", ada video":""}</span><small>${waktu(x.created_at)}, dibuka ${angka(x.views)} kali, ${mb(x.bytes)}<br>${x.status==="active"?"Bisa dibuka sampai":"Batasnya"} ${waktu(x.expires_at)}</small></div>
        <div class="d-aksi"><span class="status ${esc(x.status)}">${STATUS[x.status]||esc(x.status)}</span>${x.status==="active"?`<button class="btn sm ghost" data-cetak-ulang="${esc(x.id)}">Cetak ulang</button><button class="btn sm ghost" data-cabut="${esc(x.id)}">Tutup QR</button>`:""}</div></li>`).join("")}</ul>`:`<p class="kosong-booth">Belum ada foto tamu.<small>Foto muncul di sini begitu satu sesi selesai.</small></p>`}
      <button class="btn ghost" id="bersih">Hapus foto yang lewat masanya</button></section>`},
  atur(){const s=S.ov&&S.ov.settings;if(!s||!S.produk)return tunggu("Membuka pengaturan"); // form tampil sekali setelah data lengkap
    const c={aktif:true,otomatis:false,salinan:1,struk_mm:80,foto:false,mutu:"tajam",...(s.print||{})},cek=(id,on,nama,ket="")=>`<label class="cek penuh"><input type="checkbox" id="${id}" ${on?"checked":""}><span>${nama}${ket?`<small>${ket}</small>`:""}</span></label>`;
    const lipat=(k,j,ket,isi)=>`<details class="card lipat" data-lipat="${k}"${S.lipat===k?" open":""}><summary><span><b>${j}</b><small>${ket}</small></span></summary><div class="form-tema">${isi}</div></details>`;
    const barang=S.produk.filter(p=>diJual(p)||!(p.layouts||[]).includes("cetak"));
    return `<form id="fs" class="atur-form">
      ${lipat("harga","Harga","Rupiah, poin, dan yang sedang dijual",`<p class="penuh small muted">Hilangkan centang Dijual kalau kertasnya sedang tidak ada. Harga di Kasir ikut berubah.</p>
      ${barang.map(p=>{const l=p.layouts||[],jual=diJual(p),poin=!l.includes("cetak");return `<fieldset class="harga penuh"><legend>${esc(p.name)}</legend>${l.includes("cetak")?`<p class="small muted">${l.some(x=>x==="mm58"||x==="mm80")?"Sekali bayar untuk 1 sampai 8 lembar":"Harga per lembar"}</p>`:""}<div>
        ${jual?`<label>Harga (Rp)<input type="number" inputmode="numeric" min="500" max="1000000" step="500" required data-harga="${p.id}" value="${Number(p.price)}"></label>`:`<p>${rp(p.price)}</p>`}${poin?`<label>Poin<input type="number" inputmode="numeric" min="1" max="10000" data-poin="${p.id}" value="${Number(p.points||0)||""}"></label>`:""}
        ${jual?`<label class="cek"><input type="checkbox" data-jual="${p.id}" ${p.active?"checked":""}> Dijual</label>`:""}</div></fieldset>`}).join("")||`<p class="penuh kosong-booth">Daftar harga belum terbuka.<small>Kembali ke menu, lalu buka lagi halaman ini.</small></p>`}
      <label>Harga cadangan (Rp)<input id="s-hrp" type="number" inputmode="numeric" min="1000" max="10000000" step="500" value="${s.price_rupiah}"></label>
      <label>Poin cadangan<input id="s-hpoin" type="number" inputmode="numeric" min="1" max="10000" value="${s.price_points}"></label>
      <p class="penuh small muted">Angka cadangan dipakai kalau tiket dibeli tanpa memilih cetakan.</p>`)}
      ${lipat("bayar","Cara bayar","Tiket, QRIS, dan poin",cek("s-bayar",s.pay_enabled,"Tamu wajib punya tiket","Tamu mengetik kode tiket di iPad. Kalau mati, booth gratis.")+cek("s-qris",s.pay_qris,"Terima QRIS dengan bukti bayar")+cek("s-poin",s.pay_points,"Terima poin Kolam Koi")+
        `<label class="penuh">Hapus foto bukti bayar setelah (hari)<input id="s-bukti" type="number" inputmode="numeric" min="1" max="365" value="${s.proof_days}"></label>`)}
      ${lipat("cetak","Printer dan struk","Lebar kertas, mutu foto, jumlah salinan",cek("c-aktif",c.aktif,"Tampilkan tombol Cetak di iPad")+cek("c-oto",c.otomatis,"Cetak sendiri begitu foto jadi","Printer Bluetooth harus sudah tersambung.")+cek("c-foto",c.foto,"Printer foto 4R sudah ada","Nyalakan sesudah printernya terpasang. Tombol cetak foto baru muncul di iPad.")+
        `<label>Lebar kertas struk<select id="c-mm">${[58,80].map(m=>`<option value="${m}"${c.struk_mm===m?" selected":""}>${m} mm</option>`).join("")}</select></label>
      <label>Salinan struk<select id="c-sal">${[1,2].map(n=>`<option value="${n}"${c.salinan===n?" selected":""}>${n} lembar</option>`).join("")}</select></label>
      <label class="penuh">Mutu foto di struk<select id="c-mutu">${[["tajam","Tajam, wajah paling jelas"],["halus","Halus, kulit lebih lembut"],["kontras","Kontras, untuk foto gelap"]].map(([v,n])=>`<option value="${v}"${c.mutu===v?" selected":""}>${n}</option>`).join("")}</select></label>`)}
      ${lipat("layar","Kamera dan hasil foto","Cermin, video, GIF, terang, lama simpan",cek("s-cer",s.mirror,"Foto dicerminkan","Tamu melihat dirinya seperti di kaca.")+cek("s-mot",s.motion_enabled,"Video gerak","Rekaman singkat di antara jepretan.")+("gif_enabled" in s?cek("s-gif",s.gif_enabled,"GIF di halaman foto tamu"):"")+("auto_bright" in s?cek("s-terang",s.auto_bright,"Terangkan foto gelap","Tamu bisa mematikannya untuk fotonya sendiri."):"")+
        `<label class="penuh">Simpan hasil (hari)<input id="s-ret" type="number" inputmode="numeric" min="1" max="90" value="${s.retention_days}"></label><p class="penuh small muted">Berlaku untuk foto berikutnya. Foto yang lewat masanya terhapus sendiri tiap jam.</p>
      <label class="penuh">Kembali ke awal kalau iPad didiamkan (detik)<input id="s-idle" type="number" inputmode="numeric" min="30" max="600" value="${s.idle_seconds}"></label>
      <label class="penuh">Paling banyak sesi per iPad dalam 10 menit<input id="s-max" type="number" inputmode="numeric" min="1" max="500" value="${s.max_sessions_10min}"></label>`)}
      ${lipat("kartu","Peluang Kartu Koi","Seberapa sering tiap kartu keluar",`<p class="penuh small muted">Makin besar angkanya, makin sering kartu itu keluar. Kartunya kenang-kenangan, tidak bisa ditukar.</p>${RARITY.map(r=>`<label>${r}<input type="number" inputmode="numeric" min="0" max="1000" data-rate="${r}" value="${Number((s.card_rates||{})[r]||0)}"></label>`).join("")}`)}
      ${lipat("tutup","Tutup booth sementara",s.maintenance?"Booth sedang ditutup":"Untuk perbaikan atau kertas habis",cek("s-raw",s.maintenance,"Tutup booth","iPad berhenti menerima tamu sampai centang ini dilepas.")+`<label class="penuh">Pesan untuk tamu<input id="s-cat" maxlength="200" value="${esc(s.maintenance_note)}"></label>`)}
      <div class="simpan-lekat"><button class="btn">Simpan pengaturan</button></div></form>`}
};

function formTema(){const e=S.edit,c=I.temaCfg(e.config);const opsi=(arr,v)=>arr.map(([k,l])=>`<option value="${k}"${k===v?" selected":""}>${esc(l)}</option>`).join("");
  const lokal=s=>s?new Date(new Date(s).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16):"";
  return `<section class="card"><h2>${e.baru?"Tema baru":"Ubah tema"}</h2><form id="ft" class="form-tema">
    <h3 class="penuh">Nama dan jadwal</h3>
    <label class="penuh">Nama<input id="t-nama" maxlength="60" value="${esc(e.name||"")}" required></label>
    <label class="penuh">Kode (huruf kecil, minus)<input id="t-id" value="${esc(e.id||"")}" ${e.baru?"":"readonly"} required pattern="[a-z0-9][a-z0-9-]{1,39}"></label>
    <label class="penuh">Kategori<select id="t-kat">${opsi(Object.entries(KATEGORI),e.category||"originals")}</select></label>
    <label class="penuh">Mulai tayang (boleh kosong)<input id="t-mulai" type="datetime-local" value="${lokal(e.starts_at)}"></label>
    <label class="penuh">Berhenti tayang (boleh kosong)<input id="t-akhir" type="datetime-local" value="${lokal(e.ends_at)}"></label>
    <label class="penuh">Urutan, angka kecil di depan<input id="t-urut" type="number" value="${Number(e.sort||0)}"></label>
    <label class="cek"><input type="checkbox" id="t-aktif" ${e.active!==false?"checked":""}> Tema dipakai</label>
    <h3 class="penuh">Warna dan tulisan</h3>
    <div class="tiga-warna penuh"><label>Kertas<input id="t-paper" type="color" value="${esc(c.paper)}"></label><label>Tulisan<input id="t-ink" type="color" value="${esc(c.ink)}"></label><label>Hiasan<input id="t-acc" type="color" value="${esc(c.accent)}"></label></div>
    <div class="penuh"><p class="small muted">Contoh hasil, foto tamu masih kosong</p><div class="pratinjau-tema" id="pv"></div></div>
    <label class="penuh">Judul, paling panjang 40 huruf<input id="t-judul" maxlength="40" value="${esc(c.title)}"></label>
    <label class="penuh">Tulisan kecil di bawah judul<input id="t-sub" maxlength="40" value="${esc(c.subtitle||"")}"></label>
    <label>Pola latar<select id="t-pola">${opsi([["none","Polos"],["fret","Kunci Cina"],["seigaiha","Sisik ombak"],["wave","Gelombang"],["dots","Titik"]],c.pattern)}</select></label>
    <label>Huruf<select id="t-font">${opsi([["serif","Berkait, klasik"],["sans","Polos, modern"],["mono","Mesin tik"]],c.font)}</select></label>
    <label class="penuh">Warna foto<select id="t-fil">${opsi(I.FILTER_URUT.map(f=>[f,I.t("id",f)]),c.filter)}</select></label>
    <label class="cek"><input type="checkbox" id="t-logo" ${c.showLogo?"checked":""}> Tampilkan logo koi</label>
    <h3 class="penuh">Gambar bingkai sendiri</h3>
    <label class="penuh">PNG transparan, 1200×1800 atau 600×1800, paling besar 3 MB (boleh kosong)<input id="t-ov" type="file" accept="image/png"></label>
    <p class="small muted penuh">${e.overlay_path?`Terpasang: ${esc(e.overlay_path)} <button type="button" class="btn sm ghost" id="t-ovhapus">Lepas gambar</button>`:"Tanpa gambar, bingkai dibuat dari warna dan pola di atas."}</p>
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
  masuk(){if(MG)MG.ikat(CFG.googleClientId,null,m=>{S.galat=m;render()});$("af").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;S.sibuk=true;$("ab").disabled=true;S.galat="";
    try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});if(r.error)throw r.error;S.user=r.data.user;await siap()}
    catch(err){S.galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":errMsg(err);render()}finally{S.sibuk=false;const b=$("ab");if(b)b.disabled=false}}},
  mfa(){keluarBtn();const k=$("mk");
    if(k){k.oninput=()=>{S.mfa.kode=k.value.replace(/\D/g,"").slice(0,6);k.value=S.mfa.kode};k.focus();
      $("mb").onclick=async()=>{if(S.mfa.kode.length!==6)return;try{await KoiMfa.buktikan(S.sb,{daftar:S.mfa.tahap==="daftar"?S.mfa.enroll:null,faktorId:S.mfa.faktor,kode:S.mfa.kode});S.mfa={tahap:null};await siap()}
        catch(e){S.mfa.pesan=KoiMfa.kodeSalah(e)?"Kode salah atau kedaluwarsa.":errMsg(e);S.mfa.kode="";render()}}}
    const d=$("md");if(d)d.onclick=async()=>{try{S.mfa.enroll=await KoiMfa.daftar(S.sb,"Booth");S.mfa.tahap="daftar"}catch(e){if(e.faktorId){S.mfa.faktor=e.faktorId;S.mfa.tahap="kode"}S.mfa.pesan=errMsg(e)}render()}},
  bukan(){keluarBtn()},
  utama(){keluarBtn();document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{history.pushState({tab:b.dataset.tab},"");buka(b.dataset.tab)});
    const k=$("balik");if(k)k.onclick=()=>history.back();
    const l=$("lagi");if(l)l.onclick=()=>{S.galat="";render();muatTab()};
    ({sakelar:bSakelar,ringkas:bRingkas,tiket:bTiket,ultah:bUltah,tema:bTema,perangkat:bDev,memori:bMem,atur:bAtur}[S.tab]||(()=>{}))()}
};
// Tombol kembali HP dan panah di kepala: form tema → daftar tema → menu, tidak keluar dari halaman.
function buka(tab){S.tab=tab;S.edit=null;S.galat="";S.vbaru=null;render();scrollTo(0,0);const h=document.querySelector("h1[tabindex]");if(h)h.focus({preventScroll:true});muatTab()}
addEventListener("popstate",e=>{if(S.screen!=="utama")return;const t=(e.state&&e.state.tab)||"ringkas";buka(peranSaya==="admin"&&KHUSUS.includes(t)?"ringkas":t)});
function keluarBtn(){const o=$("out");if(o)o.onclick=async()=>{await S.sb.auth.signOut().catch(()=>{});S.user=null;S.screen="masuk";render()}}
const coba=async(f,pesan)=>{try{S.galat="";await f();if(pesan)toast(pesan)}catch(e){if(document.querySelector("#app form"))return toast(errMsg(e));S.galat=errMsg(e)}render()}; // ada formulir: jangan digambar ulang, isian yang sudah diketik tetap ada
function bRingkas(){const r=$("rinci");if(r)r.ontoggle=()=>S.rinci=r.open;document.querySelectorAll("[data-hari]").forEach(b=>b.onclick=()=>{S.hari=Number(b.dataset.hari);S.ov=null;render();muatTab()})}
function bTema(){
  if(!S.edit){const n=$("baru");if(n)n.onclick=()=>{history.pushState({tab:"tema"},"");S.edit={baru:true,config:{},active:true};overlayImg=null;render();scrollTo(0,0)};
    document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=async()=>{S.edit=Object.assign({},S.tema.find(x=>x.id===b.dataset.edit));
      overlayImg=S.edit.overlay_path?await R.muatGambar(urlAset(S.edit.overlay_path)).catch(()=>null):null;history.pushState({tab:"tema"},"");render();scrollTo(0,0)});return}
  $("ft").oninput=pratinjauTema;pratinjauTema();
  $("t-batal").onclick=()=>history.back();
  const lepas=$("t-ovhapus");if(lepas)lepas.onclick=()=>{S.edit.overlay_path="";overlayImg=null;render()};
  $("t-ov").onchange=async e=>{const f=e.target.files[0];if(!f)return;
    if(f.type!=="image/png"||f.size>3145728){toast("Gambarnya harus PNG, paling besar 3 MB");e.target.value="";return}
    const id=$("t-id").value.trim().toLowerCase();if(!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)){toast("Isi kode tema dulu");e.target.value="";return}
    const b=new Uint8Array(8);crypto.getRandomValues(b);const path="tema/"+id+"/"+Array.from(b,x=>x.toString(16).padStart(2,"0")).join("")+".png";
    const {error}=await S.sb.storage.from("booth-aset").upload(path,f,{contentType:"image/png",upsert:false});
    if(error){toast(errMsg(error));return}
    const simpan=bacaForm();S.edit=Object.assign(S.edit,simpan,{overlay_path:path});overlayImg=await R.muatGambar(URL.createObjectURL(f)).catch(()=>null);toast("Gambar terpasang");render()};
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
    catch(e){if(!e||e.name!=="NotFoundError")toast("Belum tercetak: "+((e&&e.message)||e))}finally{b.disabled=false}})()});document.querySelectorAll("[data-cabut]").forEach(b=>b.onclick=()=>{if(!confirm("Tutup QR ini? Tamu langsung tidak bisa membuka fotonya, dan ini tidak bisa dibatalkan."))return;
    coba(async()=>{await rpc("booth_memory_revoke",{p_id:b.dataset.cabut});S.mem=await rpc("booth_admin_memories",{p_limit:100})},"QR ditutup")});
  const c=$("bersih");if(c)c.onclick=()=>coba(async()=>{const daftar=await rpc("booth_cleanup_list"),bukti=await rpc("booth_proof_cleanup_list");
    if(!daftar.length&&!bukti.length){toast("Tidak ada berkas yang perlu dihapus");return}
    if(!confirm(`Hapus permanen ${daftar.length} berkas foto yang lewat masanya atau QR-nya ditutup, dan ${bukti.length} foto bukti bayar lama? Tidak bisa dikembalikan.`))return;
    for(const [bucket,isi] of [["booth",daftar],["booth-bukti",bukti]])
      for(let i=0;i<isi.length;i+=100){const {error}=await S.sb.storage.from(bucket).remove(isi.slice(i,i+100));if(error)throw error}
    const n=await rpc("booth_cleanup_done");await rpc("booth_proof_cleanup_done");S.mem=await rpc("booth_admin_memories",{p_limit:100});
    toast(`${daftar.length+bukti.length} berkas dihapus dari ${n} sesi`)})}
// Kertas yang tidak dijual tidak bisa dijadikan voucher baru. Daftar harga belum terbuka = semua boleh.
const dijualVoucher=k=>{const J=(S.produk||[]).filter(p=>!(p.layouts||[]).includes("cetak"));return !J.length||J.some(p=>p.active&&p.layouts.includes({struk:"receipt",strip:"strip2","4r":"single"}[k]))};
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
function bAtur(){const f=$("fs");if(!f)return;
  f.querySelectorAll("[data-lipat]").forEach(d=>d.ontoggle=()=>{if(d.open)S.lipat=d.dataset.lipat;else if(S.lipat===d.dataset.lipat)S.lipat=""});
  f.addEventListener("invalid",e=>{const d=e.target.closest("details");if(d)d.open=true},true); // isian salah di bagian terlipat harus kelihatan, bukan tombol Simpan yang diam
  f.onsubmit=e=>{e.preventDefault();
  coba(async()=>{const s=await rpc("booth_settings_save",{p:{retention_days:Number($("s-ret").value),idle_seconds:Number($("s-idle").value),
    max_sessions_10min:Number($("s-max").value),motion_enabled:$("s-mot").checked,...($("s-gif")?{gif_enabled:$("s-gif").checked}:{}),...($("s-terang")?{auto_bright:$("s-terang").checked}:{}),mirror:$("s-cer").checked,maintenance:$("s-raw").checked,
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

function bSakelar(){const s=(S.ov||{}).settings;if(!s)return;
  const simpan=async(b,p,pesan)=>{if(S.sibuk)return;S.sibuk=true;const pilih=b.dataset.sakelar?`[data-sakelar="${b.dataset.sakelar}"]`:b.dataset.konsep?`[data-konsep="${b.dataset.konsep}"]`:b.closest("[data-angka]")?`[data-angka="${b.closest("[data-angka]").dataset.angka}"] [${"tambah" in b.dataset?"data-tambah":"data-kurang"}]`:"";b.setAttribute("aria-busy","true");
    try{S.ov.settings=await rpc("booth_settings_save",{p});toast(pesan)}catch(e){toast("Belum tersimpan. "+errMsg(e))}
    S.sibuk=false;if(S.tab!=="sakelar")return;const y=scrollY;render();scrollTo(0,y);const f=pilih&&document.querySelector(pilih);if(f)f.focus({preventScroll:true})};
  document.querySelectorAll("[data-sakelar]").forEach(b=>b.onclick=()=>{const k=b.dataset.sakelar,v=!nyala(s,k),d=SAKELAR.flatMap(x=>x[1]).find(x=>x[0]===k);if(!v&&d[4]&&!confirm(d[4]))return;simpan(b,kirimSakelar(k,v),`${d[1]}: ${v?"nyala":"mati"}`)});
  document.querySelectorAll("[data-konsep]").forEach(b=>b.onclick=()=>{const k=b.dataset.konsep,m=bingkaiMati(s),v=m.includes(k),baru=v?m.filter(x=>x!==k):[...m,k];
    if(!v&&konsepBingkai().every(([x])=>baru.includes(x)))return toast("Sisakan minimal satu bingkai.");simpan(b,{saklar:{bingkai:baru}},`${b.querySelector("b").textContent}: ${v?"nyala":"mati"}`)});
  document.querySelectorAll("[data-angka]").forEach(d=>{const [k,n,b,l,min,maks]=Object.values(ANGKA).flat().find(x=>x[0]===d.dataset.angka),ubah=(e,arah)=>{const v=Math.min(maks,Math.max(min,((s.saklar||{})[k]||b)+arah*l));simpan(e.currentTarget,{saklar:{[k]:v}},`${n}: ${tulisAngka(k,v)}`)};
    d.querySelector("[data-kurang]").onclick=e=>ubah(e,-1);d.querySelector("[data-tambah]").onclick=e=>ubah(e,1)});
  const n=$("nyala-semua");if(n)n.onclick=()=>{const p={},q={};for(const [,b] of SAKELAR)for(const [k] of b)if((DI_SAKLAR.includes(k)||k in s)&&!nyala(s,k)){if(DI_SAKLAR.includes(k))q[k]=true;else p[k]=BALIK.includes(k)?false:true}
    if(bingkaiMati(s).length)q.bingkai=[];if(Object.keys(q).length)p.saklar=q;simpan(n,p,"Semua menyala lagi")}}

async function muatTab(){
  try{if(S.tab==="ringkas"||S.tab==="atur"||S.tab==="sakelar"){if(!S.ov||S.tab!=="atur")S.ov=await rpc("booth_admin_overview",{p_days:S.hari});if(S.tab==="sakelar")S.gratis=await rpc("booth_cetak_gratis").catch(()=>null);
      if(S.tab==="atur"&&!S.produk)S.produk=await rpc("booth_admin_produk").catch(()=>[])}
    else if(S.tab==="tiket"){if(!S.produk)S.produk=await rpc("booth_admin_produk").catch(()=>[]);S.tk=await rpc("booth_admin_tickets",{p_limit:100});if(!S.ov)S.ov=await rpc("booth_admin_overview",{p_days:S.hari})}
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
  S.screen="utama";render();if(S.tab!=="ringkas")await muatTab();
}
async function mulai(){
  const h=location.hash.slice(1);if(MENU.some(([,b])=>b.some(([k])=>k===h)))S.tab=h; // dari Admin > Semua sakelar; dibaca sebelum masuk supaya tidak hilang di layar login
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-admin-auth",detectSessionInUrl:false},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:Gerak.fetchBatas(20000)}}:{})}); // login Admin Kolam Koi: satu login + satu kode 2 langkah
  logo=await R.muatGambar("../../assets/logo.png").catch(()=>null);
  const {data}=await S.sb.auth.getSession();
  if(MG&&MG.hasil){ // sama dengan Admin Kolam Koi: server yang memutuskan apakah sesi Google ini sesi pemilik
    try{S.user=await MG.masukkan(S.sb);await rpc("kk_sesi_catat").catch(()=>{});await siap()}catch(e){S.galat=errMsg(e);S.screen="masuk";render()}return}
  if(!data||!data.session){S.screen="masuk";return render()}
  S.user=data.session.user;
  try{await siap()}catch(e){S.galat=errMsg(e);S.screen="masuk";render()}
}
mulai();
})();
