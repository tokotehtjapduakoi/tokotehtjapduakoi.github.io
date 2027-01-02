/* iPadBooth Koi · struk berbingkai (23 Des 2026): 11 desain, 1-4 foto, tegak/mendatar, 58/80 mm.
   Gambar jadi ada di struk/*.webp (dipanggang dari RANCANGAN/koi/booth-desain-cetak/contoh-3/struk-v5.html lewat panggang.py):
   lubang foto transparan; tanggal, jam, nomor bon, dan QR digambar di sini. Berkas "-w" = berwarna untuk HP (2x), "-c" = cetak hitam murni. */
"use strict";(function(g){
const DESAIN={kar:["Kartu Langka","Rare Card",1],kop:["Papan Kopitiam","Kopitiam Board",2],kon:["Live at Karavan","Live at Karavan",3],pes:["Koi Airlines","Koi Airlines",4],kap:["Kapal Kenangan","Memory Ship",4],kor:["Kabar Kolam","Pond News",3],kas:["Mixtape Kolam","Pond Mixtape",2],res:["Apotek Koi","Koi Pharmacy",4],mus:["Museum Koi","Koi Museum",3],kal:["Kalender Sobek","Tear-off Calendar",1],luk:["Salah Masuk Lukisan","Wrong Painting",4]};
const URUT_KONSEP=["pos","jen","tv","kam","klh","kdk","dek","srt","kar","kop","kon","pes","kap","kor","kas","res","mus","kal","luk","cat","mah","oli","adm","omb","ter"];
/* Konsep 31 Des 2026 yang gambarnya menyusul. Konsep muncul di booth sesudah idnya ditulis di PASANG (dikerjakan panggang_baru.py bersama gambarnya). */
const MENYUSUL={ins:["Insomnia","Insomnia"],rap:["Rapat Penting","Important Meeting"],ber:["Berangkat Dulu","Just Go"],ban:["Bangun Siang","Slept In"],gru:["Grup Chat","Group Chat"],pas:["Pasar Tersesat","Lost at the Market"],mej:["Meja Panjang","Long Table"],kep:["Kepala Tegak","Head High"]};
const PASANG=["ins", "ber", "mej", "kep", "rap", "ban", "gru", "pas"];URUT_KONSEP.push(...PASANG);for(const j of PASANG)for(const n of [1,2,3,4])DESAIN[j+n]=[...MENYUSUL[j],n];
/* Konsep 26 Des 2026: tiap konsep punya frame sendiri untuk 1, 2, 3, dan 4 foto (pos1..pos4), dipanggang dua-belas/panggang_booth.py. */
for(const [j,id,en] of [["pos","Pos Kolam","Pond Post"],["jen","Kopitiam 98","Kopitiam 98"],["tv","Siaran Kolam","Pond TV"],["kam","Jendela Kampung","Village Windows"],["klh","Kalah Traktir","Loser Treats"],["kdk","Kartu Dua Koi","Two Koi Card"],["dek","Seberapa Deket?","How Close?"],["srt","Anti Wacana","No Empty Plans"],
  /* 27 Des 2026 */["cat","Klub Catur","Chess Club"],["mah","Meja Mahjong","Mahjong Table"],["oli","Olimpus Kopitiam","Kopitiam Olympus"],["adm","Seujung Jari","A Fingertip Away"],["omb","Sedang Pasang","High Tide"],["ter","Teriak Dalam Diam","Silent Scream"]])for(const n of [1,2,3,4])DESAIN[j+n]=[id,en,n];
/* 11 konsep pertama dilengkapi (pemilik 26 Des 2026): gambar aslinya tetap untuk jumlah fotonya sendiri; jumlah lain dan semua kertas foto memakai kar1..kar4 dst. Isian ke-4 = hanya kertas foto. */
for(const j of ["kar","kop","kon","pes","kap","kor","kas","res","mus","kal","luk"])for(const n of [1,2,3,4])DESAIN[j+n]=[DESAIN[j][0],DESAIN[j][1],n,n===DESAIN[j][2]];
/* Nomor 5-7 hanya ada di lembar 4R yang dipotong ("pt", pemilik 26 Des 2026): 2 = 2 kartu isi 1 foto, 3 = 1 besar + 2 kecil, 4 dan 6 = 2 kartu dengan foto yang sama, 5 = 4 kartu kecil, 7 = 1 strip isi 4 + 2 kartu kecil. */
/* Bingkai ulang tahun (pemilik 26 Des 2026: gratis, tetapi terkunci voucher ulang tahun). Tidak ikut daftar biasa: hanya muncul lewat untukUltah(). */
/* Disimpan di luar booth (pemilik 31 Des 2026): gambarnya di RANCANGAN/koi/booth-desain-cetak/arsip/bingkai-lama-31des2026.zip. Kembalikan gambar + barisnya di daftar.json, lalu isi lagi: ["ulk","ulp","ull","uld"]. */
const ULTAH=[],ultah=j=>/^ul[kpld]\d$/.test(j);
for(const [j,id,en] of [["ulk","Kue Bertingkat","Layer Cake"],["ulp","Eau de Kamu","Eau de You"],["ull","Naik Level","Level Up"],["uld","Kado Rapi","Neat Gift"]])if(ULTAH.includes(j))for(const n of [1,2,3,4])DESAIN[j+n]=[id,en,n];
for(const j of [...URUT_KONSEP,...ULTAH])for(const n of [5,6,7])DESAIN[j+n]=[DESAIN[j+1][0],DESAIN[j+1][1],n];
/* 8 = 2 kartu berpasangan: gambarnya bersambung di garis potong, foto 2 di kartu yang terbalik ("v"). Semua konsep punya sejak 29 Des 2026. */
for(const j of [...URUT_KONSEP,...ULTAH])DESAIN[j+8]=[DESAIN[j+1][0],DESAIN[j+1][1],8];
/* Semua struk panjangnya tetap 30 cm (pemilik 26 Des 2026: isi 1 foto jangan terasa rugi). Struk lama yang panjangnya beda-beda dikeluarkan 2 Jan 2027, cadangannya di arsip yang sama.
   Menyalakannya lagi: kembalikan berkas dan barisnya di daftar.json, lalu ganti PANJANG jadi "". */
const PANJANG="p",kini=j=>PANJANG&&!/\d$/.test(j)?j+DESAIN[j][2]:j;
const SEMUA=Object.keys(DESAIN),URUT=SEMUA.filter(j=>!ultah(j));let D=null,janji=null;const gambar={};
const muatDaftar=()=>janji||(janji=fetch("struk/daftar.json?v=58").then(r=>{if(!r.ok)throw new Error("daftar struk "+r.status);return r.json()}).then(d=>{D=d;if(g.BoothLukisan)g.BoothLukisan.lubangi(Object.keys(d).some(k=>/^luk\d-/.test(k)&&d[k].foto.some(f=>f.o)));return d}).catch(e=>{janji=null;throw e}));
// no-cache: gambar sisa 10 menit di peramban + letak QR baru = QR rusak. Jangan pakai ?v= di gambar: muatan pertama gagal di Edge.
const muatGambar=n=>gambar[n]||(gambar[n]=fetch("struk/"+n+".webp",{cache:"no-cache"}).then(r=>{if(!r.ok)throw 0;return r.blob()}).then(b=>new Promise((ok,no)=>{const i=new Image(),u=URL.createObjectURL(b);i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>{URL.revokeObjectURL(u);no(0)};i.src=u})).catch(()=>{delete gambar[n];throw new Error("Gambar struk gagal dimuat")}));
/* mm = kertas: 58/80 = struk; "4r" = lembar 10x15 utuh, "st" = strip 5x15 (dicetak kembar dua di satu lembar 10x15), "pt" = lembar 10x15 yang dipotong jadi 2-4 kartu. Kertas foto hanya punya gambar berwarna. */
const FOTO=["4r","st","pt"],kunci=(j,arah,mm)=>`${j}-${arah==="h"?"h":"v"}-${FOTO.includes(mm)?mm:(mm===58?58:80)+PANJANG}`;
const contoh=(j,arah,mm,ukuran="besar")=>`${kini(j)}-${arah==="h"?"h":"v"}${FOTO.includes(mm)?"-"+mm:PANJANG&&"-30"}-${ukuran}`; // gambar kecil untuk layar pilih
// Bingkai yang dimatikan pemilik (Pemilik Booth, Sakelar). Kalau semua mati, daftar penuh dipakai supaya booth tidak kosong.
let mati=new Set();const konsep=j=>j.replace(/\d$/,""),matikan=a=>{mati=new Set(Array.isArray(a)?a:[])};
const ada=j=>!!DESAIN[j],pilih=(daftar,n,mm)=>daftar.filter(j=>DESAIN[j][2]===n&&(mm==="pt"?/[2-8]$/.test(j):n<5&&(FOTO.includes(mm)||PANJANG?/\d$/.test(j)&&(mm!=="st"||n>1):!DESAIN[j][3]))),untuk=(n,mm)=>{const a=pilih(URUT,n,mm),b=a.filter(j=>!mati.has(konsep(j)));return b.length?b:a},untukUltah=(n,mm)=>{const a=pilih(SEMUA.filter(ultah),n,mm);return a.length?a:untuk(n,mm)},jepret=(j,mm)=>mm==="pt"?{2:2,3:3,4:2,5:4,6:3,7:4,8:2}[DESAIN[j][2]]:DESAIN[j][2];
const jumlah=mm=>[...new Set(URUT.map(j=>DESAIN[j][2]))].filter(n=>untuk(n,mm).length).sort((a,b)=>a-b),siap=()=>!!D;
// Dipanggil sebelum sesi foto: sinyal putus setelah ini tidak mengganggu tamu.
async function siapkan(j,arah,mm){await muatDaftar();if(g.BoothLukisan&&g.BoothLukisan.aktif(j))await g.BoothLukisan.muat();const k=kunci(j,arah,mm),[w,c]=await Promise.all([muatGambar(k+"-w"),FOTO.includes(mm)?null:muatGambar(k+"-c")]);
  const huruf=[...new Set([...D[k+"-w"].teks.map(t=>t.f),...(D[k+"-w"].nama||[]).map(n=>`400 40px "${n.t}"`),"700 20px Oswald","600 20px Oswald",'400 20px "Kaushan Script"'])];await Promise.all(huruf.map(f=>document.fonts.load(f,"0129").catch(()=>{})));return {k,w,c}}
const jadi={};const pakai=async(j,a,mm)=>jadi[kunci(j,a,mm)]=await siapkan(j,a,mm);
function tata(j,arah,mm){const m=D&&D[kunci(j,arah,mm)+"-w"];if(!m)return null;const kotak=f=>({x:f.x-f.w/2,y:f.y-f.h/2,w:f.w,h:f.h,r:f.r,...(f.i===undefined?{}:{i:f.i,l:f.l})});return{w:m.w,h:m.h,qr:m.qr,shots:new Set(m.foto.map((f,k)=>f.i??k)).size,label:m.label,margin:0,slots:m.foto.map(kotak),mini:(m.mini||[]).map(kotak)}}
/* Kalender Sobek: hari & bulan penuh, peruntungan berganti tiap hari (Minggu..Sabtu). */
const HARI={id:["MINGGU","SENIN","SELASA","RABU","KAMIS","JUMAT","SABTU"],en:["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"]},
  BULAN={id:["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"],en:["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"]},
  NASIB=["santai dulu, teh masih hangat","awal minggu, awal cerita","rezeki datang bareng teh","tengah minggu butuh tawa","ada kabar baik, tunggu ya","traktiran sudah dekat","malam panjang, teman lengkap"],
  /* 3 "Baik untuk" + 3 "Hindari" per hari, Minggu..Sabtu. Maksimal 12 huruf supaya muat di kolom 58 mm. */
  SARAN=[["bangun siang","jalan sore","ngobrol lama","mikir Senin","buru-buru","mager total"],["senyum dulu","mulai pelan","teh dingin","ngeluh dulu","muka kusut","skip ngeteh"],["foto bareng","teh tarik","ketawa","pulang dulu","jaim","gelas kosong"],["curhat","ngemil","tawa lepas","overthinking","lembur","muka tegang"],["kirim kabar","pose konyol","traktir teh","balas nanti","ghosting","diam-diaman"],["kumpul geng","dandan","cerita seru","batal janji","bilang otw","main HP"],["nongkrong","gaya bebas","foto lagi","rebahan","galau","pulang cepat"]];
/* {isi@acuan} = tanggal turunan dari hari foto, ditulis pemanggang (Kalender Sobek). acuan: d+n hari, b+n bulan, t+n tahun, s+n = Senin berikutnya + n hari, m = Minggu berikutnya, a = akhir bulan, w = awal bulan depan. */
const turunan=(p,k,n)=>{const [y,b,d]=[+p.year,p.month-1,+p.day],U=(...a)=>new Date(Date.UTC(...a)),akhir=(y,b)=>U(y,b+1,0).getUTCDate(),h=U(y,b,d).getUTCDay();
  return k==="d"?U(y,b,d+n):k==="b"?U(y,b+n,Math.min(d,akhir(y,b+n))):k==="t"?U(y+n,b,d):k==="s"?U(y,b,d+((8-h)%7||7)+n):k==="m"?U(y,b,d+((7-h)%7||7)):k==="a"?U(y,b+1,0):U(y,b+1,1)};
function isiTeks(t,w,no,lang){const z={timeZone:"Asia/Makassar"},p=new Intl.DateTimeFormat("en-GB",{...z,day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(w).reduce((a,x)=>(a[x.type]=x.value,a),{});
  const bl=(lang==="en"?["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"]:["JAN","FEB","MAR","APR","MEI","JUN","JUL","AGU","SEP","OKT","NOV","DES"])[p.month-1];
  const hr=new Date(Date.UTC(p.year,p.month-1,p.day)).getUTCDay(),L=lang==="en"?"en":"id",d2=n=>String(n).padStart(2,"0");
  t=t.replace(/\{(\w+)@([dbtsmaw])([+-]\d+)?\}/g,(_,isi,k,n)=>{const d=turunan(p,k,+(n||0)),H=HARI[L][d.getUTCDay()],B=BULAN[L][d.getUTCMonth()],T=String(d.getUTCFullYear()),D=d.getUTCDate();
    return{n:String(D),a:d2(D),h:H,h3:H.slice(0,3),b:B,b3:B.slice(0,3),B:B[0]+B.slice(1).toLowerCase(),t:T,t1:T.slice(0,2),t2:T.slice(2),p:[d2(D),d2(d.getUTCMonth()+1),T.slice(2)].join(".")}[isi]});
  t=t.replace(/\{(tgl|hari)([+-]1)\}/g,(_,k,n)=>{const d=new Date(Date.UTC(p.year,p.month-1,+p.day+ +n));return k==="tgl"?String(d.getUTCDate()):HARI[L][d.getUTCDay()]}).replace("{Bulan}",BULAN[L][p.month-1][0]+BULAN[L][p.month-1].slice(1).toLowerCase()); // Kalender Sobek isi 2-4: kemarin dan besok
  return t.replace("{tgl}",String(+p.day)).replace("{hari}",HARI[L][hr]).replace("{bulan}",BULAN[L][p.month-1]).replace("{thn}",p.year).replace("{nasib}",NASIB[hr]).replace(/\{([bh])([123])\}/,(_,k,n)=>SARAN[hr][(k==="h"?3:0)+ +n-1]).replace("{dmY}",`${p.day}.${p.month}.${p.year}`).replace("{dmy}",`${p.day}.${p.month}.${p.year.slice(2)}`).replace("{dMY}",`${p.day} ${bl} ${p.year}`).replace("{dm}",`${p.day}.${p.month}`).replace("{jam}",`${p.hour==="24"?"00":p.hour}:${p.minute}`).replace("{no}",no)}
/* Nama yang ulang tahun: kotak dan gayanya dari daftar.json, ukurannya dicari supaya nama sepanjang apa pun muat. d = tebal ke samping, sw = garis tepi. */
function tulisNama(x,n,nama){const s=n.up?nama.toUpperCase():nama,ukur=(z,b)=>{x.font=`400 ${z}px "${n.t}"`;return x.measureText(b).width},tebal=(n.d||0)+(n.sw||0);if(!s)return;
  const besar=B=>Math.min(n.m||999,n.h*(n.g?.8:.86)/(1+(B.length-1)*1.02),n.w*.94/(Math.max(...B.map(b=>ukur(100,b)))/100+tebal)); // nama beberapa kata boleh dua baris bila jadi lebih besar
  const kata=s.split(" "),baris=[[s],...kata.slice(1).map((_,i)=>[kata.slice(0,i+1).join(" "),kata.slice(i+1).join(" ")])].reduce((a,b)=>besar(b)>besar(a)*1.15?b:a),z=besar(baris),d=Math.round(z*(n.d||0));x.save();x.translate(n.x+n.w/2,n.y+n.h/2);x.rotate((n.r||0)*Math.PI/180);x.textAlign="center";x.textBaseline="alphabetic";ukur(z,s);const Y=baris.map((_,i)=>z*.34+(i-(baris.length-1)/2)*z*.95);
  if(n.g){x.strokeStyle=x.fillStyle=n.g;x.lineWidth=z*n.sw;x.lineJoin="round";for(let i=d;i>=0;i--)baris.forEach((b,k)=>{x.strokeText(b,i-d/2,Y[k]+i-d/2);x.fillText(b,i-d/2,Y[k]+i-d/2)})}
  x.fillStyle=n.k;baris.forEach((b,k)=>x.fillText(b,n.g?-d/2:0,n.g?Y[k]-d/2:Y[k]));x.restore()}
const rapikanNama=s=>String(s||"").replace(/[\p{C}<>]/gu,"").replace(/\s+/g," ").trim().slice(0,18).trim()||"Kamu";
/* Tulisan & tanggal pilihan tamu: tulisan tangan putih di tepi bawah foto terbesar, tanpa kotak (pemilik 23 Des: kotaknya "kurang bagus").
   Dipakai cetakan dan Struk Hidup dengan rumus yang sama. Bayangan gelapnya lebih pekat di cetakan thermal supaya huruf putihnya terbaca. */
const slotLabel=ss=>ss.reduce((a,s,i)=>s.w*s.h>=ss[a].w*ss[a].h-1?i:a,0);
function label(x,o,s){const teks=String(o.teks||"").trim(),tgl=o.tanggal?isiTeks("{dMY}",o.waktu||new Date(),"",o.lang):"";if(!teks&&!tgl)return;
  x.save();x.textAlign="center";x.textBaseline="alphabetic";const maks=s.w*.88,X=s.x+s.w/2,bawah=s.y+s.h;
  let z=s.w*.125;x.font=`400 ${z}px "Kaushan Script",cursive`;if(teks)z=Math.max(16,z*Math.min(1,maks/x.measureText(teks).width));const d=Math.max(13,s.w*(teks?.05:.062)); /* minimal 13 titik: masih terbaca di printer 58 mm */
  const H=(teks?z*1.35:0)+(tgl?d*1.5:0)+s.w*.1,gr=x.createLinearGradient(0,bawah-H,0,bawah),pekat=o.cetak?.96:.72;gr.addColorStop(0,"rgba(0,0,0,0)");gr.addColorStop(o.cetak?.3:.5,`rgba(0,0,0,${o.cetak?.8:.45})`);gr.addColorStop(1,`rgba(0,0,0,${pekat})`);x.fillStyle=gr;x.fillRect(s.x-1,bawah-H,s.w+2,H+1);
  x.fillStyle="#fff";let y=bawah-s.w*.045;if(tgl){x.font=`600 ${d}px Oswald,sans-serif`;if("letterSpacing" in x)x.letterSpacing=`${d*.12}px`;x.fillText(tgl,X,y);if("letterSpacing" in x)x.letterSpacing="0px";y-=d*1.35}
  if(teks){x.font=`400 ${z}px "Kaushan Script",cursive`;x.fillText(teks,X,y-z*.08)}x.restore()}
/* Skala hasil unduhan: tiap titik kamera di foto tetap ada (dulu selalu 2x, foto kecil di struk isi 4 kehilangan lebih dari separuh detailnya).
   Batas 4x dan 16,7 juta titik = batas kanvas iPad. */
function skalaTajam(L,shots,min=2){const m=Math.max(0,...L.slots.map((s,i)=>{const f=shots[i]||shots[0];return f&&f.width?Math.min(f.width/s.w,f.height/s.h):0}));
  return Math.max(min,Math.min(4,m,Math.sqrt(16.7e6/(L.w*L.h))))}
/* Struk isi 1 foto: 4 kotak mini memakai foto yang sama. Di Salah Masuk Lukisan tiap kotak mini lukisan yang lain, jadi nomor fotonya ikut lukisannya. */
/* opsiKotak: foto ke-dari dilukis sebagai nomor ke. Dipakai kotak mini dan kartu potong, yang satu fotonya bisa muncul di dua kartu (dan di dua lukisan). */
const opsiKotak=(o,dari,ke)=>{if(dari===ke)return o;const pindah=v=>{if(!Array.isArray(v))return v;const a=[];a[ke]=v[dari];return a};return Object.assign({},o,{shots:pindah(o.shots),mirror:pindah(o.mirror),muka:pindah(o.muka)})};
const nomorMini=k=>(k+1)%4,opsiMini=(o,k)=>opsiKotak(o,0,nomorMini(k)),nomorKotak=(f,k)=>f.l??f.i??k,adaLabel=(L,k)=>L.label?L.label.includes(k):k===slotLabel(L.slots||L.foto);
/* o = opsi rangkai() + struk:{jenis,arah,mm,benih}. gambarSlot = pelukis foto milik komposisi.js (filter, cermin, rapikan). */
function rangkai(o,gambarSlot,kanvas){
  const st=o.struk,P=jadi[kunci(st.jenis,st.arah,st.mm)];if(!P)throw new Error("Struk belum siap");
  const cetak=!!o.cetak&&!!P.c,m=D[P.k+(cetak?"-c":"-w")],sk=(cetak||o.ringan?1:o.penuh?skalaTajam(tata(st.jenis,st.arah,st.mm),o.shots):2)*(o.skala||1),cv=kanvas(m.w*sk,m.h*sk),x=cv.getContext("2d");x.scale(sk,sk);
  if(cetak&&o.atur&&!/^(asli|mono)$/.test(o.atur.filter||"asli"))o=Object.assign({},o,{atur:Object.assign({},o.atur,{filter:"asli"})}); // warna pilihan tamu hanya di unduhan: di struk hitam putih hanya membuat fotonya pudar
  if(!o.dasar){x.fillStyle="#fff";x.fillRect(0,0,m.w,m.h)}
  if(!o.dasar)[...m.foto,...(m.mini||[])].forEach((f,k)=>{const mini=k-m.foto.length,i=mini<0?nomorKotak(f,k):nomorMini(mini),oo=mini<0?opsiKotak(o,f.i??k,i):opsiMini(o,mini),n=oo.shots[i]?i:-1;x.save();x.translate(f.x,f.y);x.rotate(f.r);const s={x:-f.w/2-1,y:-f.h/2-1,w:f.w+2,h:f.h+2};
    if(n<0&&!o.jendela&&g.BoothLukisan&&g.BoothLukisan.aktif(st.jenis))g.BoothLukisan.gambar(x,{shots:[],cetak},s,i,sk,kanvas); // belum difoto: lukisan berlubang hijau
    else if(n<0){x.fillStyle=cetak?"#999":"#2F7A55";x.fillRect(s.x,s.y,s.w,s.h)}else gambarSlot(x,oo,{filter:cetak?"mono":((o.atur&&o.atur.filter)||"none")},s,i,sk);if(mini<0&&adaLabel(m,k))label(x,o,{x:-f.w/2,y:-f.h/2,w:f.w,h:f.h});x.restore()});
  x.imageSmoothingQuality="high";x.drawImage(cetak?P.c:o.dasar||P.w,0,0,m.w,m.h); // o.dasar = lapisan Struk Hidup: tanpa foto dan elemen bergerak
  let h=0;for(const c of String(st.benih||"contoh"))h=(h*31+c.charCodeAt(0))>>>0;const no=String(h%10000).padStart(4,"0"),w=m.nama&&o.ultah&&o.ultah.hari?new Date(o.ultah.hari+"T12:00:00+08:00"):o.waktu||new Date();x.textBaseline="alphabetic";x.textAlign="left";
  for(const t of m.teks){x.save();if(t.r){x.translate(t.px,t.py);x.rotate(t.r);x.translate(-t.px,-t.py)}x.font=t.f;x.fillStyle=t.c;x.textAlign=t.a||"left";const s=isiTeks(t.t,w,no,o.lang);
    const tulis=f=>{if(!t.ls)return t.m?x[f](s,t.x,t.y,t.m):x[f](s,t.x,t.y);let X=t.x;x.textAlign=t.a||"left";if(t.a==="center"){x.textAlign="left";X-=(x.measureText(s).width+t.ls*(s.length-1))/2}for(const c of s){x[f](c,X,t.y);X+=x.measureText(c).width+t.ls}};
    if(t.g){x.strokeStyle=t.g;x.lineWidth=t.gw;x.lineJoin="round";tulis("strokeText")}tulis("fillText");x.restore()}
  for(const n of m.nama||[])tulisNama(x,n,rapikanNama(o.ultah&&o.ultah.nama));
  if(!o.dasar&&o.stiker&&g.BoothStiker)g.BoothStiker.gambar(x,m,o.stiker,cetak); // stiker tamu di atas segalanya kecuali QR; di Struk Hidup dilukis struk-hidup.js di atas fotonya
  if(g.qrcode)for(const z of [].concat(m.qr)){const q=g.qrcode(0,"L");q.addData(o.kolamUrl||"https://koi.dkandco.id/kolam/");q.make();const n=q.getModuleCount(),u=z.k&&!cetak?z.s/(n+8):Math.floor(z.s*sk/(n+(z.k?7.5:0)))/sk,/* kertas foto dan HP: memenuhi kotaknya, tidak perlu titik utuh */d=(z.s-u*n)/2,bulat=v=>Math.round(v*sk)/sk,qx=bulat(z.x+d),qy=bulat(z.y+d); /* titik utuh: posisi setengah titik membuat QR kabur di printer thermal */ x.save();if(z.r){x.translate(z.x+z.s/2,z.y+z.s/2);x.rotate(z.r);x.translate(-z.x-z.s/2,-z.y-z.s/2)}x.fillStyle=z.k&&!cetak&&g.QrTema?z.d||g.QrTema.gaya(st.jenis)[4]:"#fff";x.fillRect(z.x,z.y,z.s,z.s);if(g.QrTema){g.QrTema.gambar(x,q,qx,qy,u,st.jenis,cetak);x.restore();continue}x.fillStyle="#000";
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))x.fillRect(qx+c*u,qy+r*u,u,u);x.restore()}
  return cv}
g.StrukBingkai={MENYUSUL,matikan,konsep,FOTO,PANJANG,kini,contoh,nomorMini,opsiMini,opsiKotak,nomorKotak,adaLabel,jepret,ULTAH,ultah,untuk,untukUltah,rapikanNama,jumlah,skalaTajam,DESAIN,URUT,ada,siap,muatDaftar,pakai,tata,rangkai,isiTeks,label,slotLabel};
if(typeof module!=="undefined"&&module.exports)module.exports=g.StrukBingkai;
})(typeof window!=="undefined"?window:globalThis);
