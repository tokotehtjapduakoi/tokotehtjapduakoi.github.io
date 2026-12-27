/* Kolam Koi · Toko Teh Tjap Dua Koi
   Aplikasi member: tarik kartu dari nota, koleksi kolam, tukar hadiah, peringkat.
   Semua undian & penukaran dihitung di server (Supabase, lihat setup.sql). */
(function(){
"use strict";
const CFG=window.KOLAM_CONFIG||{};
const $=id=>document.getElementById(id);
// Gerak (../assets/gerak.js): animasi & umpan balik bersama. Kalau gagal dimuat, semua jadi no-op.
const G=window.Gerak||{sibuk:(b,f)=>typeof f==="function"?f():f,bungkus:(b,f)=>f,getar(){},centang(){},goyang(){},layar(){},pop(){},bump(){},gembira(){},skel:()=>""};
/* MODE RINGAN otomatis dari kit bersama (assets/gerak.js: Gerak.ringan(), event "gerak-ringan"). */
const RINGAN={get aktif(){return !!(window.Gerak&&Gerak.ringan&&Gerak.ringan())}};
const rp=n=>"Rp"+Math.round(n).toLocaleString("id-ID");
const rb=n=>n>=1000&&n%1000===0?"Rp"+n/1000+"rb":rp(n);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(m){if(document.querySelector(".reveal:not(.keluar)")){toast.pending=m;return}const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3200)}

/* ===== aturan (diperbarui dari database saat dibuka) ===== */
const RULE={rate:{R:.80,SR:.17,UR:.03},pts:{R:1,SR:5,UR:25},pitySR:10,pityUR:40,
  pulls:[[100000,5],[80000,4],[60000,3],[45000,2],[20000,1]],
  rewards:[[300,"Hadiah Koi Emas","Tumbler Tjap Dua Koi + 1 minuman gratis tiap bulan selama 3 bulan + nama di Kolam Kehormatan"],[120,"2 minuman SIZE L + merchandise","Stiker atau gantungan koi"],[60,"Paket Teman Tarik","2 minuman SIZE M + 1 Chinese meat bread"],[30,"1 minuman SIZE M gratis","Teh Tarik Tjap Dua Koi, Milo, Matcha atau Houjicha Teh Tarik"],[12,"Upgrade ke SIZE L","Untuk 1 minuman"]]};
const persen=x=>(Math.round(x*1000)/10).toLocaleString("id-ID")+"%";
const pullsFor=t=>{for(const[min,n]of RULE.pulls)if(t>=min)return n;return 0};

/* ===== 12 karakter + 1 rahasia ===== */
const CARDS=[
 {id:"kohaku",t:"R",nm:"Kohaku",bg:"#e9e1cc",p:{b:"#fbf8f1",s:[["#d3352c",.1,-.05,.28],["#d3352c",-.25,.08,.22]]}},
 {id:"showa",t:"R",nm:"Showa",bg:"#dfe6dc",p:{b:"#1d1d1d",s:[["#d3352c",.05,-.02,.3],["#f8f5ee",-.28,.05,.2]]}},
 {id:"sanke",t:"R",nm:"Sanke",bg:"#e6dfd0",p:{b:"#fbf8f1",s:[["#d3352c",0,-.04,.3],["#1d1d1d",-.22,.06,.09],["#1d1d1d",.2,.07,.07]]}},
 {id:"asagi",t:"R",nm:"Asagi",bg:"#dde5e6",p:{b:"#7c95a8",s:[["#e2672f",-.1,.12,.32]]}},
 {id:"ogon",t:"R",nm:"Ogon",bg:"#e8e0cc",p:{b:"#e3b64c",s:[["#f4d88a",.0,-.06,.22]]}},
 {id:"tancho",t:"R",nm:"Tancho",bg:"#e4e8e1",p:{b:"#fbf8f1",s:[["#d3352c",.36,-.01,.09]]}},
 {id:"api",t:"SR",el:"api",nm:"Koi Api",scene:"api",bg:"#2a0c06",p:{b:"#ff7a2f",s:[["#ffd23f",.05,-.05,.26],["#c81d11",-.25,.06,.18]]}},
 {id:"listrik",t:"SR",el:"listrik",nm:"Koi Listrik",scene:"listrik",bg:"#140f2e",p:{b:"#3fd0ff",s:[["#fff36b",.0,-.04,.24]]}},
 {id:"air",t:"SR",el:"air",nm:"Koi Air",scene:"air",bg:"#06344d",p:{b:"#8fe3ff",s:[["#2a8fd6",.05,-.03,.26]]}},
 {id:"batu",t:"SR",el:"batu",nm:"Koi Batu",scene:"batu",bg:"#3a3632",p:{b:"#9a948a",s:[["#5f5a52",.1,-.05,.22],["#c9c2b4",-.2,.06,.14]]}},
 {id:"bulan",t:"UR",el:"bulan",nm:"Koi Bulan",scene:"bulan",bg:"#0b1230",p:{b:"#e9eef8",s:[["#aab8d6",.05,-.05,.2]]}},
 {id:"matahari",t:"UR",el:"matahari",nm:"Koi Matahari",scene:"matahari",bg:"#3a1a02",p:{b:"#ffc83d",s:[["#ff7a1a",.0,-.04,.25],["#fff2b0",.25,-.08,.08]]}}
];
const SECRET={id:"tjap",t:"UR",nm:"Koi Yin-Yang",scene:"tjap",bg:"#0E4D32",p:{b:"#f6efdf",s:[["#7a1f2b",.0,-.04,.22]]}};
const byId=Object.fromEntries([...CARDS,SECRET].map(c=>[c.id,c]));
[...CARDS,SECRET].forEach(c=>c.p.v=c.id);

/* ilustrasi koi: gambar tangan koi brand (stiker caravan), diwarnai ulang per jenis di assets/koi/ (skrip pembuatnya di catatan sesi).
   Kepala gambar menghadap 144 derajat; diputar supaya kepala ke +x (arah renang). Ekor gambar terpisah dan berayun di pangkalnya. */
const KOI_DIR="../assets/koi/";
/* koi = koi Struk Hidup pilihan pemilik (kolam/koi-jaring.js): lurus, simetris, tampak atas, jaring sisik, ekor menjuntai. Palet per jenis. */
const KJ={kohaku:{},showa:{krem:"#2A2622",jaring:"#EFE7D3",bercak:"#C8302A"},sanke:{pola:"sanke"},
 asagi:{krem:"#A9BFCF",jaring:"#3E5568",bercak:"#E2672F",emas:"#E2672F",emas2:"#F4B08A"},ogon:{krem:"#EBC45C",jaring:"#8A5B12",pola:"polos",emas:"#FFF1B8",emas2:"#ffffff"},tancho:{pola:"tancho"},
 api:{krem:"#FFB872",jaring:"#8A1C06",bercak:"#FF3D0F",emas:"#FFE066",emas2:"#FFF6C9"},listrik:{krem:"#D9F4FF",jaring:"#123E7A",bercak:"#22A8F0",emas:"#F2D84B",emas2:"#FFF6A0"},
 air:{krem:"#E4F7FF",jaring:"#155A86",bercak:"#2E92D6",emas:"#9BE3FF",emas2:"#ffffff"},batu:{krem:"#CFC9BD",jaring:"#35312C",bercak:"#6B655C",emas:"#8F887C",emas2:"#C9C2B4"},
 bulan:{krem:"#F2F5FC",jaring:"#4E5D80",bercak:"#9FAFD2",emas:"#DCE4F4",emas2:"#ffffff"},
 yang:{krem:"#F8F4EA",jaring:"#1F2A25",bercak:"#C8302A"},yin:{krem:"#1D1B18",jaring:"#EFE7D3",bercak:"#C8302A"},matahari:{krem:"#FFE08A",jaring:"#9A4A06",bercak:"#FF7A1A",emas:"#FFF6C9",emas2:"#ffffff"}};
// kanvas koi: kepala di atas (W/2, 0.06L), pusat badan di (W/2, 0.56L)
function kjGambar(v,L,t,kasar,belok){const W=Math.ceil(L*(belok?1.25:.95)),H=Math.ceil(L*1.62),c=document.createElement("canvas");c.width=W;c.height=H;
  if(window.gambarKoiJaring){const x=c.getContext("2d");x.translate(W/2,L*.06);window.gambarKoiJaring(x,{L,t,warna:KJ[v]||{},kasar,belok:belok||0})}return c}
const kjMemo={};const kjURL=v=>kjMemo[v]||(kjMemo[v]=kjGambar(v,300,.4,false).toDataURL());
function koi(cx,cy,L,rot,p,id){const v=p.v||"kohaku",w=L*.95,h=L*1.62;
  return `<g transform="translate(${cx} ${cy}) rotate(${rot}) rotate(90)"><g class="kb"><image href="${kjURL(v)}" x="${(-w/2).toFixed(1)}" y="${(-L*.56).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/></g></g>`}
const YINYANG=(x,y,w,cls)=>`<image class="${cls||"yy"}" href="${KOI_DIR}yinyang.webp" x="${x}" y="${y}" width="${w}" height="${w}" style="transform-box:fill-box;transform-origin:center"/>`;
function scene(c){const W=300,H=400;let bg=`<rect width="${W}" height="${H}" fill="${c.bg}"/>`,extra="",body="";
  const ripple=(n,col)=>Array.from({length:n},(_,i)=>`<ellipse cx="${150+Math.sin(i*2.1)*90}" cy="${70+i*60}" rx="${40+i*6}" ry="${8+i}" fill="none" stroke="${col}" stroke-width="2" opacity=".35"/>`).join("");
  if(c.t==="R"){/* gaya lukisan tinta di kertas krem: sapuan riak, daun teratai tinta, stempel merah */
    bg=`<rect width="${W}" height="${H}" fill="#F1E8D2"/>`+Array.from({length:14},(_,i)=>`<path d="M${(i*53)%300} ${(i*97)%400} l${18+i%5*6} ${(i%3)-1}" stroke="#c9b896" stroke-width="1" opacity=".6"/>`).join("")
     +[[150,150,120,.16],[95,250,80,.12],[220,265,95,.1]].map(([x,y,r,o],i)=>`<path d="M${x-r} ${y} A${r} ${r*.28} 0 0 1 ${x+r*.7} ${y-r*.12}" fill="none" stroke="#0E4D32" stroke-width="${7-i*2}" stroke-linecap="round" opacity="${o}"/><path d="M${x-r*.6} ${y+r*.12} A${r*.7} ${r*.2} 0 0 0 ${x+r} ${y+r*.04}" fill="none" stroke="#0E4D32" stroke-width="${4-i}" stroke-linecap="round" opacity="${o*.8}"/>`).join("")
     +`<g opacity=".55"><circle cx="248" cy="128" r="24" fill="#2f6a4b"/><path d="M248 128 L272 120 L270 136Z" fill="#F1E8D2"/><circle cx="58" cy="282" r="17" fill="#2f6a4b"/><path d="M58 282 L75 290 L71 298Z" fill="#F1E8D2"/></g>`
     +`<g transform="rotate(-6 46 132)"><rect x="28" y="114" width="36" height="36" rx="3" fill="#B3261E" opacity=".9"/><rect x="31.5" y="117.5" width="29" height="29" fill="none" stroke="#F1E8D2" stroke-width="1.5"/><text x="46" y="130" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="9" fill="#F1E8D2">TJAP</text><text x="46" y="142" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="8" fill="#F1E8D2">2 KOI</text></g>`;
    body=koi(170,205,162,-8,c.p,c.id)}
  else if(c.scene==="api"){for(let i=0;i<9;i++){const x=20+i*33,h=90+(i*53)%90;bg+=`<path d="M${x} 400 Q ${x-18} ${400-h*.6} ${x} ${400-h} Q ${x+18} ${400-h*.6} ${x} 400Z" fill="${i%2?"#ff5a1f":"#ffb23f"}" opacity=".75"/>`}
    for(let i=0;i<16;i++)bg+=`<circle cx="${(i*67)%300}" cy="${(i*41)%300}" r="${1+i%3}" fill="#ffd23f" opacity=".7"/>`;body=koi(170,200,162,-8,c.p,c.id)}
  else if(c.scene==="listrik"){bg+=`<path d="M60 0 L40 120 L80 120 L50 260" stroke="#fff36b" stroke-width="5" fill="none" opacity=".85"/><path d="M250 30 L230 140 L265 140 L235 290" stroke="#7fe8ff" stroke-width="4" fill="none" opacity=".8"/>`;
    for(let i=0;i<5;i++)bg+=`<circle cx="150" cy="200" r="${60+i*28}" fill="none" stroke="#3fd0ff" stroke-width="1.5" stroke-dasharray="6 10" opacity="${.5-i*.08}"/>`;body=koi(170,205,162,-8,c.p,c.id)}
  else if(c.scene==="air"){for(let i=0;i<22;i++)bg+=`<circle cx="${(i*71)%300}" cy="${(i*97)%400}" r="${3+(i%4)*3}" fill="none" stroke="#bff0ff" stroke-width="1.5" opacity=".55"/>`;
    bg+=`<path d="M0 320 Q 75 300 150 320 T 300 320 V400 H0Z" fill="#0b5a7d" opacity=".7"/>`;body=koi(170,190,162,-8,c.p,c.id)}
  else if(c.scene==="batu"){for(let i=0;i<7;i++){const x=(i*61)%300,y=260+(i*37)%120;bg+=`<ellipse cx="${x}" cy="${y}" rx="${40+i*5}" ry="${22+i*3}" fill="${i%2?"#57524b":"#6b665d"}"/>`}
    bg+=`<path d="M40 60 l30 20 l-10 30 M230 90 l-20 25 l15 30" stroke="#8a847a" stroke-width="3" fill="none"/>`;body=koi(170,180,162,-8,c.p,c.id)+`<path d="M120 170 l15 10 l-6 12 M175 185 l10 -8" stroke="#3a3632" stroke-width="3" fill="none" transform="rotate(-18 150 180)"/>`}
  else if(c.scene==="bulan"){for(let i=0;i<40;i++)bg+=`<circle cx="${(i*73)%300}" cy="${(i*131)%400}" r="${(i%3)+.6}" fill="#fff" opacity="${.3+(i%4)*.15}"/>`;
    bg+=`<circle cx="150" cy="150" r="95" fill="#f3f1e6"/><circle cx="120" cy="125" r="14" fill="#dcd8c6"/><circle cx="180" cy="175" r="20" fill="#dcd8c6"/><circle cx="165" cy="110" r="8" fill="#dcd8c6"/>`;body=koi(170,290,150,-8,c.p,c.id)}
  else if(c.scene==="matahari"){for(let i=0;i<16;i++){const a=i*Math.PI/8;bg+=`<path d="M150 170 L${150+Math.cos(a-.09)*260} ${170+Math.sin(a-.09)*260} L${150+Math.cos(a+.09)*260} ${170+Math.sin(a+.09)*260}Z" fill="#ffb23f" opacity=".28"/>`}
    bg+=`<circle cx="150" cy="170" r="80" fill="#ffd45c"/><circle cx="150" cy="170" r="62" fill="#ffe89a"/>`;body=koi(170,250,158,-8,c.p,c.id)}
  else if(c.scene==="tjap"){/* Yin-Yang: sepasang koi terang & gelap saling mengejar dalam cincin emas */bg+=`<circle cx="150" cy="161" r="118" fill="#0a3a26"/>`;body=YINYANG(40,51,220)}
  return extra+bg+body}
/* Bingkai kartu gaya TCG (desain sendiri): papan nama, jendela gambar, baris jenis, kotak cerita, nilai POIN. */
const LORE={kohaku:["Koi pertama di kolam Tjap.","Merah-putihnya setia menemani","teh tarik sore pertamamu."],
 showa:["Hitam pekat bertabur merah.","Kalem di luar, kental di dalam,","seperti teh tarik kesukaannya."],
 sanke:["Tiga warna, satu hati.","Paling ramai kalau kolam","sedang penuh teman."],
 asagi:["Sisik biru seperti langit","Mahakam menjelang senja.","Datang awal, pulang terakhir."],
 ogon:["Kilau emasnya kata orang","membawa rezeki. Kata kasir,","membawa antrean."],
 tancho:["Satu bulatan merah di kepala,","seperti stempel di cup","Tjap Dua Koi."],
 api:["Lahir dari bara tungku teh.","Siripnya hangat, ekornya","meninggalkan percik api."],
 listrik:["Bergerak secepat tarikan teh","dari gelas ke gelas.","Sentuh, rasakan setrumnya."],
 air:["Penjaga arus Mahakam.","Gelembungnya membawa sejuk","di siang paling terik."],
 batu:["Sabar dan keras kepala.","Diam di dasar kolam bertahun-","tahun menunggu teman setia."],
 bulan:["Muncul saat lampion menyala.","Cahayanya menuntun pulang","pelanggan yang lupa waktu."],
 matahari:["Raja kolam di siang hari.","Sinarnya cukup untuk","menghangatkan satu kota."],
 tjap:["Terang dan gelap, saling mengejar","tanpa akhir. Hanya muncul bagi","yang mengenal ke-12 koi lainnya."]};
const FOCUS={bulan:150,matahari:135,tjap:60};
/* bingkai per elemen (Rare tetap hijau Tjap): [terang, gelap, garis] */
const FRAME={R:["#1d6b47","#0E4D32","#C9A24B"],SR:["#b8c2cc","#5d6b78","#eef2f5"],UR:["#f3d27a","#9a6a1c","#fff4c8"],
 api:["#ff8a3d","#7a1a08","#ffd23f"],listrik:["#5fd8ff","#1a1550","#fff36b"],air:["#8fe3ff","#06405f","#e0f7ff"],batu:["#b9b2a6","#3a3632","#ece6da"],
 bulan:["#e2e8f6","#1b2450","#ffffff"],matahari:["#ffcf4d","#7a3a04","#fff2b0"],tjap:["#efe7d3","#1d1b18","#C9A24B"]};
/* Kartu bergambar: adegan jadi dari garis koi asli (pembuatnya di vault RANCANGAN/koi/kartu-ikan). R = jendela, SR = koinya menerobos bingkai, UR = adegan memenuhi kartu. */
const ADEGAN={kohaku:1,api:1,bulan:1};
function artAdegan(c){const [a,b,hl]=FRAME[c.el||c.t],g="fr"+c.id,no=[...CARDS,SECRET].indexOf(c)+1,pips=c.t==="R"?1:c.t==="SR"?3:5,UR=c.t==="UR",U="../assets/kartu/"+c.id,emas="#E3BE68";
  const type=(c.el?"KOI "+ELN[c.el]:"KOI KOLAM")+" · "+(c.t==="R"?"RARE":c.t==="SR"?"SUPER RARE":"ULTRA RARE"),pelat=UR?"#0B1038":"#F6EFDF",teks=UR?"#FFF6DC":"#1F2A25",tepi=UR?emas:"#1F2A25",op=UR?".82":"1";
  const gbr=`<image href="${U}.webp" width="300" height="400"/>`;
  return `<svg viewBox="0 0 300 400" role="img" aria-label="${c.nm}, ${c.t}"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient><clipPath id="j${g}"><rect x="15" y="46" width="270" height="218" rx="7"/></clipPath></defs>
  ${UR?gbr+`<rect x="6" y="6" width="288" height="388" rx="9" fill="none" stroke="${emas}" stroke-width="3"/><rect x="10.500" y="10.500" width="279" height="379" rx="6" fill="none" stroke="${emas}" stroke-width="1"/>`
   :`<rect width="300" height="400" fill="url(#${g})"/><rect x="5" y="5" width="290" height="390" rx="8" fill="none" stroke="${hl}" stroke-width="2"/><g clip-path="url(#j${g})">${gbr}</g><rect x="15" y="46" width="270" height="218" rx="7" fill="none" stroke="#1F2A25" stroke-width="2.500"/>${c.t==="SR"?`<image href="${U}-ikan.webp" width="300" height="400"/>`:""}`}
  <rect x="13" y="12" width="274" height="30" rx="5" fill="${pelat}" fill-opacity="${op}" stroke="${tepi}" stroke-width="2"/>
  <text x="23" y="33.500" font-family="Cinzel,'Times New Roman',serif" font-weight="700" font-size="18" letter-spacing=".5" fill="${teks}">${esc(c.nm.toUpperCase())}</text>
  <circle cx="270" cy="27" r="12.500" fill="${UR?emas:b}" stroke="${UR?"#FFF6DC":hl}" stroke-width="2"/><text x="270" y="32" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="${c.t==="R"?14:12.500}" fill="${UR?"#1F2A25":"#F6EFDF"}">${c.t}</text>
  <g fill="${UR?emas:hl}" stroke="#1F2A25" stroke-width="1">${Array.from({length:pips},(_,i)=>`<path d="M${247-i*13} 21.500l5.500 5.500l-5.500 5.500l-5.500 -5.500z"/>`).join("")}</g>
  <rect x="13" y="${UR?272:268}" width="274" height="20" rx="4" fill="${UR?pelat:b}" fill-opacity="${op}" stroke="${UR?emas:hl}" stroke-width="1.500"/><text x="150" y="${UR?286.500:282.500}" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="600" font-size="12.500" letter-spacing="1.300" fill="#F6EFDF">${type}</text>
  <rect x="13" y="${UR?296:292}" width="274" height="70" rx="5" fill="${pelat}" fill-opacity="${op}" stroke="${tepi}" stroke-width="${UR?1.5:2}"/>
  <text font-family="'Source Serif 4',Georgia,serif" font-style="italic" font-size="15" fill="${teks}">${(LORE[c.id]||[]).map((l,i)=>`<tspan x="23" y="${(UR?317:313)+i*20}">${esc(l)}</tspan>`).join("")}</text>
  <text x="18" y="384" font-family="Oswald,sans-serif" font-weight="500" font-size="11.500" letter-spacing=".8" fill="${UR?"#FFF6DC":"#F6EFDF"}">TJAP DUA KOI · ${String(no).padStart(2,"0")}/13</text>
  <rect x="198" y="369" width="89" height="21" rx="4" fill="${UR?emas:"#1F2A25"}" stroke="${UR?"#FFF6DC":hl}" stroke-width="1.500"/><text x="242.500" y="384.500" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="13.500" letter-spacing=".8" fill="${UR?"#1F2A25":"#F6EFDF"}">POIN ${RULE.pts[c.t]}</text></svg>`}
function art(c){if(ADEGAN[c.id])return artAdegan(c);const [a,b,hl]=FRAME[c.el||(c.id==="tjap"?"tjap":c.t)],g="fr"+c.id,no=[...CARDS,SECRET].indexOf(c)+1,pips=c.t==="R"?1:c.t==="SR"?3:5;
  const type=(c.el?"KOI "+ELN[c.el]:c.id==="tjap"?"KOI RAHASIA":"KOI KOLAM")+" / "+(c.t==="R"?"RARE":c.t==="SR"?"SUPER RARE":"ULTRA RARE");
  return `<svg viewBox="0 0 300 400" role="img" aria-label="${c.nm}, ${c.t}"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
  <rect width="300" height="400" fill="url(#${g})"/><rect x="5" y="5" width="290" height="390" rx="8" fill="none" stroke="${hl}" stroke-width="2"/>
  <rect x="11" y="11" width="278" height="30" rx="4" fill="#F6EFDF" stroke="#1F2A25" stroke-width="2"/>
  <text x="20" y="33" font-family="Cinzel,'Times New Roman',serif" font-weight="700" font-size="17" letter-spacing=".5" fill="#1F2A25">${esc(c.nm.toUpperCase())}</text>
  <circle cx="272" cy="26" r="12" fill="${b}" stroke="${hl}" stroke-width="2"/><text x="272" y="31" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="${c.t==="R"?13:11}" fill="#F6EFDF">${c.t}</text>
  <g fill="${hl}" stroke="#1F2A25" stroke-width="1">${Array.from({length:pips},(_,i)=>`<path d="M${280-i*14} 45 l5 5 l-5 5 l-5 -5z"/>`).join("")}</g>
  <rect x="15" y="58" width="270" height="182" fill="#1F2A25"/><svg x="16" y="59" width="268" height="180" viewBox="0 ${FOCUS[c.id]??100} 300 202" preserveAspectRatio="xMidYMid slice">${scene(c)}</svg>
  <rect x="11" y="246" width="278" height="18" rx="3" fill="${b}" stroke="${hl}" stroke-width="1.5"/>
  <text x="150" y="259" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="600" font-size="11" letter-spacing="1.5" fill="#F6EFDF">[ ${type} ]</text>
  <rect x="11" y="268" width="278" height="94" rx="3" fill="#F6EFDF" stroke="#1F2A25" stroke-width="2"/>
  <text font-family="'Source Serif 4',Georgia,serif" font-style="italic" font-size="14.5" fill="#24302A">${(LORE[c.id]||[]).map((l,i)=>`<tspan x="22" y="${293+i*21}">${esc(l)}</tspan>`).join("")}</text>
  <text x="16" y="384" font-family="Oswald,sans-serif" font-size="10" letter-spacing="1" fill="${hl}">TJAP DUA KOI · ${String(no).padStart(2,"0")}/13</text>
  <rect x="200" y="368" width="89" height="22" rx="3" fill="#1F2A25" stroke="${hl}" stroke-width="1.5"/><text x="244" y="384" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="13" letter-spacing="1" fill="#F6EFDF">POIN ${RULE.pts[c.t]}</text></svg>`}
const ELN={api:"API",listrik:"LISTRIK",air:"AIR",batu:"BATU",bulan:"BULAN",matahari:"MATAHARI"};
/* kartu SR/UR miring & berkilau mengikuti jari/kursor */
if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
  document.addEventListener("pointermove",e=>{const k=e.target.closest&&e.target.closest(".kc.SR,.kc.UR");if(!k||k.closest(".pick"))return;const r=k.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    k.classList.add("miring");k.style.setProperty("--mx",(x*100).toFixed(0)+"%");k.style.setProperty("--my",(y*100).toFixed(0)+"%");k.style.transform=`perspective(600px) rotateY(${((x-.5)*12).toFixed(1)}deg) rotateX(${((.5-y)*12).toFixed(1)}deg)`},{passive:true});
  const lepas=e=>{const k=e.target.closest&&e.target.closest(".kc.miring");if(k&&!(e.relatedTarget&&k.contains(e.relatedTarget))){k.classList.remove("miring");k.style.transform=""}};
  document.addEventListener("pointerout",lepas);document.addEventListener("pointercancel",lepas)}
/* kilau holo ikut kemiringan HP: kartu SR/UR berkilau & miring mengikuti sensor gerak. iPhone meminta izin sekali saat kartu disentuh. */
(()=>{if(matchMedia("(prefers-reduced-motion: reduce)").matches||typeof DeviceOrientationEvent==="undefined")return;
  let aktif=false,raf=0,gx=50,gy=50;const root=document.documentElement;
  const dengar=()=>{if(aktif)return;aktif=true;addEventListener("deviceorientation",e=>{if(e.gamma==null)return;
    gx=Math.max(0,Math.min(100,50+e.gamma*1.6));gy=Math.max(0,Math.min(100,50+(e.beta-40)*1.4));
    if(!raf)raf=requestAnimationFrame(()=>{raf=0;root.classList.add("gyro");root.style.setProperty("--gx",gx.toFixed(0)+"%");root.style.setProperty("--gy",gy.toFixed(0)+"%");
      root.style.setProperty("--ry",((gx-50)*.24).toFixed(1)+"deg");root.style.setProperty("--rx",((50-gy)*.2).toFixed(1)+"deg")})},{passive:true})};
  if(typeof DeviceOrientationEvent.requestPermission==="function"){addEventListener("pointerup",function minta(e){if(!e.target.closest||!e.target.closest(".kc,.flip"))return;removeEventListener("pointerup",minta);
    DeviceOrientationEvent.requestPermission().then(r=>{if(r==="granted")dengar()}).catch(()=>{})})}
  else dengar()})();
const cardHTML=(c,cls,count)=>`<div class="kc ${c.t} ${cls||""}">${art(c)}${count>1?`<span class="cnt">×${count}</span>`:""}</div>`;

/* ===== state: dari server + pilihan tampilan di HP ini ===== */
let sb=null,S=null,phone="",legacy=false,legacyOpen=false,tab=(()=>{try{const h=history.state&&history.state.tab;if(["tarik","kolam","tukar","game","foto","peringkat","akun"].includes(h))return h;const t=new URLSearchParams(location.search).get("tab");return ["game","foto"].includes(t)?t:"tarik"}catch(e){return "tarik"}})(),sel={},lbCat="tukar",queue=[],board=null,busy=false;
const LKEY=()=>"kolamkoi-v1-"+phone;
const LOCAL=["skin","customBg","avatar","avatarPos","wait"];
function save(){if(!S)return;const o={};LOCAL.forEach(k=>{if(S[k]!==undefined)o[k]=S[k]});try{localStorage.setItem(LKEY(),JSON.stringify(o))}catch(e){toast("Penyimpanan HP penuh. Foto kolam tidak tersimpan.")}}
function loadLocal(){try{return JSON.parse(localStorage.getItem(LKEY()))||{}}catch(e){return {}}}
const owned=()=>Object.entries(S.inv).filter(([,n])=>n>0);
const distinct=()=>S.ever.filter(x=>x!=="tjap").length;
const totalPts=()=>owned().reduce((s,[id,n])=>s+RULE.pts[byId[id].t]*n,0);

async function rpc(fn,args){const {data,error}=await sb.rpc(fn,args||{});if(error)throw error;return data}
const errMsg=e=>{const j=window.Gerak&&Gerak.pesanJaringan(e);if(j)return j;const m=(e&&e.message)||String(e);if(/Failed to fetch|NetworkError|network/i.test(m))return "Koneksi internet bermasalah. Coba lagi.";if(/JWT|session/i.test(m))return "Sesi habis. Silakan masuk lagi.";return m};

async function loadRules(){try{
  const [t,r,k,g]=await Promise.all([sb.from("kk_tiers").select("*").order("min_total",{ascending:false}),sb.from("kk_rewards").select("*").order("points",{ascending:false}),sb.from("kk_skins").select("*"),sb.from("kk_program").select("key,value").like("key","gacha_%")]);
  // gacha-per10rb.sql: peluang & jaminan dari kk_program (permil = per 1000); tanpa baris itu angka lama tetap dipakai
  const G1=g.data&&Object.fromEntries(g.data.map(x=>[x.key,Number(x.value)]));
  if(G1&&G1.gacha_ur_permil!=null&&G1.gacha_sr_permil!=null){const u=G1.gacha_ur_permil/1000,sr=G1.gacha_sr_permil/1000;RULE.rate={R:1-u-sr,SR:sr,UR:u};
    RULE.pitySR=G1.gacha_pity_sr||RULE.pitySR;RULE.pityUR=G1.gacha_pity_ur||RULE.pityUR;
    if(G1.gacha_per)RULE.gacha={per:G1.gacha_per,bmin:G1.gacha_bonus_min,bonus:G1.gacha_bonus,maks:G1.gacha_maks}}
  if(t.data&&t.data.length)RULE.pulls=t.data.map(x=>[x.min_total,x.pulls]);
  if(r.data&&r.data.length)RULE.rewards=r.data.map(x=>[x.points,x.name,x.detail]);
  if(k.data)k.data.forEach(x=>{const s=SKINS.find(z=>z.id===x.id);if(s){s.cost=x.cost;s.nm=x.name;s.how="Tukar "+x.cost+" poin"}});
}catch(e){}
  // Paket Sambutan & perk mingguan (kolam/sambutan.sql). Belum dipasang / gagal dibaca = tidak ditampilkan.
  try{const [g,pk]=await Promise.all([sb.from("kk_program").select("key,value").in("key",["sambutan_poin","sambutan_tarikan","sambutan_kartu","sambutan_sampai"]),
      sb.from("kk_perk").select("hari,jenis,judul,detail,aktif").order("hari")]);
    if(g.data&&g.data.length){const v=Object.fromEntries(g.data.map(x=>[x.key,x.value]));RULE.sambutan=sambutanBerlaku(v)?v:null}
    if(pk.data)RULE.perk=gabungPerk(pk.data.filter(x=>x.aktif))}catch(e){}}
// Satu perk bisa datang sebagai satu baris per hari: tampilkan sekali dengan nama harinya.
const gabungPerk=L=>[...L.reduce((m,x)=>{const k=x.jenis+"|"+x.judul,y=m.get(k);if(y)y.h.push(x.hari);else m.set(k,{...x,h:[x.hari]});return m},new Map()).values()];
const namaHari=h=>h.length===7?"Setiap hari":h.map(x=>HARI[x]).join(", ");
const HARI=["","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
const hariIni=()=>{const d=new Date(Date.now()+8*36e5).getUTCDay();return d===0?7:d}; // WITA
const tglAngka=()=>Number(new Date(Date.now()+8*36e5).toISOString().slice(0,10).replace(/-/g,""));
const sambutanBerlaku=v=>v.sambutan_sampai>0&&tglAngka()<=v.sambutan_sampai&&(v.sambutan_poin>0||v.sambutan_tarikan>0||v.sambutan_kartu>0);
const tglTeks=n=>new Date(String(n).replace(/(\d{4})(\d\d)(\d\d)/,"$1-$2-$3")+"T00:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});
const isiSambutan=v=>[v.sambutan_poin>0?`<b>${v.sambutan_poin} poin</b>`:"",v.sambutan_tarikan>0?`<b>${v.sambutan_tarikan} tarikan gacha gratis</b>`:"",v.sambutan_kartu>0?`<b>kartu Kohaku</b> pembuka koleksi`:""].filter(Boolean).join(", ");

/* Klaim lama (nomor nota + total) bisa dimatikan pemilik di Admin. Gagal dibaca = dianggap mati. */
async function loadLegacy(){legacy=false;try{const {data,error}=await sb.from("kk_settings").select("legacy_nota_claim").eq("id",1).maybeSingle();legacy=!error&&!!data&&data.legacy_nota_claim===true}catch(e){}}
async function loadMe(){const me=await rpc("kk_me");if(!me){S=null;return false}
  await loadLegacy();
  let pk=null;try{pk=await rpc("kk_perk_saya")}catch(e){pk=null}
  let cp=null;try{cp=await rpc("kk_cap_saya")}catch(e){cp=null} // cap.sql belum dipasang = tanpa kartu cap
  let kb=null;try{kb=await rpc("kk_kabar_saya")}catch(e){kb=null} // kabar.sql belum dipasang = tanpa izin kabar
  let ps=null;try{ps=await rpc("kk_pesanan_saya")}catch(e){ps=null} // nota-hidup.sql belum dipasang = tanpa status pesanan
  let pr=null;try{pr=await rpc("kk_promo_saya")}catch(e){pr=null} // promo.sql belum dipasang = tanpa daftar promo
  let pel=null;try{pel=await rpc("kk_pelanggan_saya")}catch(e){pel=null} // pelanggan.sql belum dipasang = tanpa kartu pelanggan
  if(pel&&pel.hadiah_baru>0)setTimeout(()=>toast(`Hadiah buat kamu: +${pel.hadiah_baru} tarikan bonus. Tarik di tab Tarik.`,"ok"),500);
  await loadUltah(); // sambutan.sql belum dipasang = tanpa kartu perk
  let kt=null;try{kt=await rpc("kk_kontak_saya")}catch(e){kt=null} // Tahap 36 belum dipasang = member nomor saja
  const id=me.phone||phone; // member email: kunci lokal = email
  const L=S&&S._phone===id?S:loadLocal();
  S={_phone:id,kontak:kt,name:me.nickname,show:me.show_on_board,inv:me.inv||{},ever:me.ever||[],pity:{sr:me.pity_sr,ur:me.pity_ur},bank:me.bank,trx:me.trx,spent:Number(me.spent),
     exchanged:me.exchanged,exMonth:me.ex_month,skinsBought:me.skins||[],vouchers:me.vouchers||[],
     ref:{code:me.ref_code||"",month:me.ref_month||0,total:me.ref_total||0,pending:me.ref_pending||0,max:me.ref_max||15,min:me.ref_min||20000,by:me.referred_by||"",done:!!me.ref_done,canUse:!!me.can_use_ref},
     bonus:me.bonus_pulls||0,postToday:me.post_today||0,postMin:me.post_min||20000,postBoothMin:me.post_booth_min||0,
     perk:pk,cap:cp,pel:pel,kabar:kb,promo:pr?pr.promo||[]:null,pesanan:ps||[],catatan:pr?pr.catatan||"":"",
     skin:L.skin||"klasik",customBg:L.customBg,avatar:L.avatar,avatarPos:L.avatarPos,wait:(L.wait||[]).filter(w=>!w.kode||!w.t||Date.now()-w.t<864e5),_seen:S&&S._seen};
  if(!SKINS.some(k=>k.id===S.skin&&unlocked(k)))S.skin="klasik";
  return true}

/* ===== tarik ===== */
/* buka kartu: partikel elemen meledak dari kartu (kanvas sekali pakai, berhenti sendiri). Tidak mengubah hasil tarikan. */
const PALET_RV={api:["#ff7a1f","#ffd23f","#ff3d0f","#fff1b8"],listrik:["#7fe8ff","#fff36b","#ffffff","#3fd0ff"],air:["#bff0ff","#9be3ff","#ffffff","#2e92d6"],batu:["#c9c2b4","#9a948a","#ece6da","#6b655c"],
  bulan:["#fff7d6","#e9eef8","#cfd8ec","#ffffff"],matahari:["#ffd45c","#fff2b0","#ffb23f","#ffffff"],biasa:["#ffb3c9","#ffd9a8","#ffffff","#C9A24B"],tjap:["#ffffff","#1d1b18","#f6efdf","#C9A24B"]};
function ledakanKartu(ov,f,c){if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const cv=document.createElement("canvas");cv.className="partikel-rv";cv.setAttribute("aria-hidden","true");ov.append(cv);
  const dpr=Math.min(RINGAN.aktif?1:2,devicePixelRatio||1),W=innerWidth,H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;const x=cv.getContext("2d");x.scale(dpr,dpr);
  const r=f.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,el=c.el||(c.id==="tjap"?"tjap":"biasa"),pal=PALET_RV[el];
  const n=Math.round((c.t==="UR"?260:c.t==="SR"?150:60)*(RINGAN.aktif?.25:1)),umur=c.t==="UR"?3600:c.t==="SR"?2600:1800,ps=[];
  const buat=(ledak)=>{const a=Math.random()*6.283,v=ledak?(2+Math.random()*(c.t==="UR"?9:6)):(.4+Math.random()*1.4);
    return {x:ledak?cx:cx+(Math.random()-.5)*r.width,y:ledak?cy:cy+r.height*.4,vx:Math.cos(a)*v,vy:ledak?Math.sin(a)*v:-(1+Math.random()*2),hidup:1,laju:.006+Math.random()*.012,ukur:(2+Math.random()*(c.t==="R"?3:6))*(RINGAN.aktif?1:1.5),warna:pal[Math.floor(Math.random()*pal.length)],putar:Math.random()*6}};
  for(let i=0;i<n;i++)ps.push(buat(true));
  const t0=performance.now();let akhir=t0;
  const gambar=(p)=>{x.fillStyle=p.warna;x.strokeStyle=p.warna;const s=p.ukur;
    if(!RINGAN.aktif){x.globalAlpha=Math.max(0,p.hidup)*.22;x.beginPath();x.arc(p.x,p.y,s*2.6,0,6.283);x.fill()}   // pendar
    x.globalAlpha=Math.max(0,p.hidup);
    if(el==="api"){x.beginPath();x.moveTo(p.x,p.y-s*1.6);x.quadraticCurveTo(p.x+s,p.y,p.x,p.y+s);x.quadraticCurveTo(p.x-s,p.y,p.x,p.y-s*1.6);x.fill()}
    else if(el==="listrik"){x.lineWidth=1.6;x.beginPath();x.moveTo(p.x-s,p.y-s);x.lineTo(p.x+s*.3,p.y);x.lineTo(p.x-s*.3,p.y+s*.3);x.lineTo(p.x+s,p.y+s);x.stroke()}
    else if(el==="air"){x.lineWidth=1.3;x.beginPath();x.arc(p.x,p.y,s,0,6.283);x.stroke()}
    else if(el==="bulan"||el==="matahari"){x.save();x.translate(p.x,p.y);x.rotate(p.putar);x.beginPath();for(let k=0;k<8;k++){const rr=k%2?s*.35:s*1.4,a=k*Math.PI/4;x.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}x.fill();x.restore()}
    else if(el==="biasa"){x.save();x.translate(p.x,p.y);x.rotate(p.putar);x.beginPath();x.ellipse(0,0,s*1.2,s*.6,0,0,6.283);x.fill();x.restore()}
    else{x.beginPath();x.arc(p.x,p.y,s*.8,0,6.283);x.fill()}};
  const langkah=t=>{const lama=t-t0;x.clearRect(0,0,W,H);x.globalCompositeOperation=RINGAN.aktif?"source-over":"lighter";
    if(c.t!=="R"&&lama<umur-900&&t-akhir>(RINGAN.aktif?90:40)){akhir=t;ps.push(buat(false))}   // percikan terus naik untuk kartu langka
    for(const p of ps){p.x+=p.vx;p.y+=p.vy;p.vx*=.97;p.vy=p.vy*.97+(el==="batu"?.25:el==="api"?-.05:.04);p.putar+=.08;p.hidup-=p.laju;if(p.hidup>0)gambar(p)}
    for(let i=ps.length-1;i>=0;i--)if(ps[i].hidup<=0)ps.splice(i,1);
    if(lama<umur||ps.length)requestAnimationFrame(langkah);else cv.remove()};
  requestAnimationFrame(langkah)}
function showReveal(){if(!queue.length){render();scrollTo(0,0); // Kartu Tjap & cap barunya ada di atas
    if(toast.pending){const m=toast.pending;toast.pending=null;toast(m)}return}
  const c=queue.shift();const isNew=!S._seen||!S._seen.includes(c.id);S._seen=[...(S._seen||[]),c.id];
  const ov=document.createElement("div");ov.className="reveal r-"+c.t;ov.setAttribute("role","dialog");ov.setAttribute("aria-label","Hasil tarikan");
  const terakhir=!queue.length,koiBaru=everLama&&c.id!=="tjap"&&!everLama.has(c.id);
  ov.innerHTML=`<div class="sinar-rv el-${c.el||(c.id==="tjap"?"tjap":"biasa")}" aria-hidden="true"></div><div class="gelombang-rv" aria-hidden="true"></div><div class="gulir-rv"><div class="rv"><p class="small" style="opacity:.8">Ketuk kartu untuk membuka · sisa ${queue.length}</p>${queue.length>=3?`<button type="button" class="btn ghost semua" style="color:#fff;border-color:#fff;background:transparent">Buka semua (${queue.length+1} kartu)</button>`:""}
   <div class="flip" tabindex="0"><div class="riak-bocor rb-${c.t}" aria-hidden="true"><i></i><i></i><i></i></div><div class="in"><div class="face back"><svg viewBox="0 0 300 400" width="100%" height="100%"><rect width="300" height="400" fill="#0e4d32"/><circle cx="150" cy="200" r="90" fill="none" stroke="#b58a3c" stroke-width="6"/>${koi(150,175,120,0,{v:"tancho"},"bk1")}${koi(150,228,120,180,{v:"kohaku"},"bk2")}<text x="150" y="350" text-anchor="middle" font-family="Georgia,serif" font-size="20" letter-spacing="6" fill="#b58a3c">TJAP DUA KOI</text></svg></div>
   <div class="face front glow-${c.t}">${cardHTML(c)}${c.t!=="R"?'<span class="holo" aria-hidden="true"></span>':""}</div></div></div>
   <div class="rl ${c.t}" hidden>${c.t==="R"?"RARE":c.t==="SR"?"SUPER RARE":"ULTRA RARE"}</div>
   <p class="nmx" hidden><b>${c.nm}</b> · +${RULE.pts[c.t]} poin<br><span style="opacity:.75;font-size:13px">${koiBaru?"Koi BARU di koleksimu!":"Sudah masuk ke kolam"}</span></p>
   ${terakhir?`<div class="akhir-rv" hidden>${meterPoin()}${albumKoleksi()}</div>`:""}
   <button class="btn gold" hidden>${queue.length?"Tarik berikutnya":"Selesai"}</button>
   <button type="button" class="btn ghost shr" style="color:#fff;border-color:#fff;background:transparent" hidden>Bagikan ke Story</button></div></div>`;
  latarWaktu(ov);ov.insertAdjacentHTML("beforeend",tombolBisu());
  document.body.append(ov);ikatBisu(ov);holo(ov);const f=ov.querySelector(".flip"),b=ov.querySelector("button.gold"),sh=ov.querySelector(".shr");sh.onclick=()=>shareCard(c,sh);
  const sm=ov.querySelector(".semua");if(sm)sm.onclick=()=>{const semua=[c,...queue];queue=[];ov.remove();showRingkas(semua)};
  const open=()=>{if(f.classList.contains("open"))return;f.classList.add("open");ov.classList.add("open");ov.querySelector(".rv>.small").style.visibility="hidden";setTimeout(()=>ledakanKartu(ov,f,c),640);G.getar(c.t==="UR"?"hore":c.t==="SR"?"sukses":"ketuk");
    BUNYI.main(c.t==="R"?"kring":"lonceng");latarElemen(ov,c);
    if(c.t!=="R"&&!PENTAS.ringan){f.insertAdjacentHTML("beforeend",'<span class="lampion-naik" aria-hidden="true"><i></i></span>');}   // 8. lampion membawa kartu langka lalu meletus
    if(c.t==="UR")setTimeout(()=>pentasUR(c),900);
    setTimeout(()=>{ov.querySelector(".rl").hidden=false;ov.querySelector(".nmx").hidden=false;b.hidden=false;sh.hidden=false;const ak=ov.querySelector(".akhir-rv");if(ak)ak.hidden=false;b.focus({preventScroll:true});
      if(c.t!=="R")G.gembira(f,{bintang:true,n:c.t==="UR"?30:18,jarak:c.t==="UR"?150:90,warna:c.t==="UR"?["#ffd77a","#fff3c4","#C9A24B","#ffffff"]:["#ff9aa8","#ffd1d8","#ffffff"]})},650)};
  f.addEventListener("click",open);f.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}});
  // Kartu lama langsung tidak bisa disentuh & bukan dialog lagi (pudar di belakang); kartu berikutnya langsung tampil di atasnya.
  b.addEventListener("click",()=>{ov.inert=true;ov.style.pointerEvents="none";ov.removeAttribute("role");ov.classList.add("keluar");
    if(G.tutup)G.tutup(ov,{ke:"scale(1.04)",hapus:true});else ov.remove();showReveal()});
  if(G.buka){G.buka(ov,{dari:"none"});G.buka(ov.querySelector(".rv"),{dari:"bawah",ms:700})}f.focus()}

/* ===== Pertunjukan gacha (15 Des, 12 ide pemilik). HP lambat / kurangi gerak: versi sederhana tanpa animasi berat. ===== */
const PENTAS={get ringan(){return RINGAN.aktif||matchMedia("(prefers-reduced-motion: reduce)").matches}};
let everLama=null,poinKlaim=0;   // koleksi & poin sebelum klaim: untuk tanda BARU dan meter poin
const siapKlaim=()=>{everLama=new Set(S.ever||[])};
const catatPoin=()=>{poinKlaim=queue.reduce((a,c)=>a+(RULE.pts[c.t]||0),0)};
const mulaiTarik=()=>{catatPoin();if(queue.length>=2&&!PENTAS.ringan)pembuka(queue.length,showReveal);else showReveal()};
// 7. bunyi gacha sendiri (WebAudio, tanpa file), ikut sakelar bisu situs "koi.bunyi.bisu"
const BUNYI={ac:null,get bisu(){try{return localStorage.getItem("koi.bunyi.bisu")==="1"}catch(e){return false}},
  main(j){if(this.bisu)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const a=this.ac||(this.ac=new A());if(a.state==="suspended")a.resume();const t=a.currentTime;
    const o=(f,ty,v,d,st=0)=>{const x=a.createOscillator(),g=a.createGain();x.type=ty;x.frequency.value=f;g.gain.setValueAtTime(0,t+st);g.gain.linearRampToValueAtTime(v,t+st+.01);g.gain.exponentialRampToValueAtTime(.0001,t+st+d);x.connect(g);g.connect(a.destination);x.start(t+st);x.stop(t+st+d+.05)};
    if(j==="lonceng"){o(1568,"sine",.05,.4);o(3136,"sine",.025,.25)}
    else if(j==="kring"){o(2093,"sine",.03,.12)}
    else if(j==="gong"){o(98,"sine",.22,2.4);o(196,"sine",.1,1.8);o(293.7,"triangle",.04,1.2)}
    else if(j==="dug"){o(62,"sine",.35,.3);o(124,"square",.03,.07)}
    else if(j==="sobek"){const n=a.createBufferSource(),b=a.createBuffer(1,a.sampleRate*.3,a.sampleRate),d=b.getChannelData(0);for(let k=0;k<d.length;k++)d[k]=(Math.random()*2-1)*(1-k/d.length);
      const hp=a.createBiquadFilter(),g=a.createGain();hp.type="highpass";hp.frequency.value=1800;g.gain.value=.12;n.buffer=b;n.connect(hp);hp.connect(g);g.connect(a.destination);n.start(t)}}catch(e){}}};
const tombolBisu=()=>`<button type="button" class="bisu-rv" aria-pressed="${BUNYI.bisu}" aria-label="${BUNYI.bisu?"Bunyi mati, ketuk untuk menyalakan":"Bunyi nyala, ketuk untuk membisukan"}">${BUNYI.bisu?"Bunyi mati":"Bunyi"}</button>`;
function ikatBisu(ov){const b=ov.querySelector(".bisu-rv");if(b)b.onclick=e=>{e.stopPropagation();try{localStorage.setItem("koi.bunyi.bisu",BUNYI.bisu?"0":"1")}catch(x){}b.outerHTML=tombolBisu();ikatBisu(ov)}}
// 11. latar ikut jam & cuaca Samarinda (cuaca dari cache beranda di tab yang sama; tanpa cache = tanpa hujan)
function latarWaktu(ov){const t=new Date(Date.now()+8*3600e3),j=t.getUTCHours()+t.getUTCMinutes()/60;ov.classList.add(j>=16&&j<18?"w-senja":(j>=18||j<5)?"w-malam":"w-siang");
  try{const c=JSON.parse(sessionStorage.getItem("koi-cuaca")||"null");if(c&&c.hujan)ov.classList.add("w-hujan")}catch(e){}
  ov.insertAdjacentHTML("afterbegin",'<div class="latar-w" aria-hidden="true"><i></i><i></i></div><div class="latar-el" aria-hidden="true"><b class="kaustik-rv"></b>'+Array.from({length:10},(_,i)=>`<i style="--i:${i}"></i>`).join("")+'</div>');ov.classList.add("el-kolam")}
// latar ikut elemen kartu (pemilik 15 Des: efek berputar bikin pusing -> latar tenang sesuai elemen)
const ELEMEN=c=>c.el||(c.id==="tjap"?"tjap":"kolam");
function latarElemen(ov,c){ov.className=ov.className.replace(/\bel-[a-z]+/g,"").trim()+" el-"+ELEMEN(c)}
// 5. kilau holo ikut jari / miring HP (Android); satu pendengar per layar
function holo(ov){if(PENTAS.ringan)return;const set=(x,y)=>{ov.style.setProperty("--hx",(x*100).toFixed(1)+"%");ov.style.setProperty("--hy",(y*100).toFixed(1)+"%")};
  ov.addEventListener("pointermove",e=>set(e.clientX/innerWidth,e.clientY/innerHeight),{passive:true});
  const d=e=>{if(!ov.isConnected)return removeEventListener("deviceorientation",d);if(e.gamma!=null)set(.5+e.gamma/60,.5+(e.beta-45)/60)};addEventListener("deviceorientation",d,{passive:true})}
// 1. pembuka: nota disobek, kartu menyebar seperti kipas
function pembuka(n,lanjut){const ov=document.createElement("div");ov.className="reveal pembuka";ov.setAttribute("role","dialog");ov.setAttribute("aria-label","Membuka "+n+" kartu");latarWaktu(ov);
  const k=Math.min(n,9);
  ov.insertAdjacentHTML("beforeend",`${tombolBisu()}<div class="rv"><div class="nota-sobek" aria-hidden="true"><div class="ns-a"><b>TJAP DUA KOI</b><span>NOTA · ${n} TARIKAN</span></div><div class="ns-b"><span>terima kasih</span></div></div>
   <div class="kipas" aria-hidden="true">${Array.from({length:k},(_,i)=>`<i style="--i:${i};--k:${k}"></i>`).join("")}</div>
   <p class="pembuka-teks"><b>${n} kartu</b> menunggu dibuka</p><button type="button" class="btn ghost lewati">Lewati</button></div>`);
  document.body.append(ov);ikatBisu(ov);setTimeout(()=>BUNYI.main("sobek"),350);G.getar("ketuk");
  const selesai=()=>{if(!ov.isConnected)return;ov.remove();lanjut()};ov.querySelector(".lewati").onclick=selesai;setTimeout(selesai,2300)}
// 4 + 12. pertunjukan Ultra Rare: lampion menyala, sepasang koi emas berputar, kembang api, kucing kopitiam menangkap kartu, cap 茶 menghentak
const KUCING=`<svg viewBox="-14 -40 100 50" aria-hidden="true"><path d="M8 0 C8 -22 62 -24 66 0 Z"/><path d="M64 -2 C82 -2 84 -16 74 -20" fill="none" stroke-width="5" stroke-linecap="round"/><circle cx="10" cy="-9" r="10"/><path d="M2 -15 L3 -25 L10 -18 Z M12 -18 L19 -25 L19 -14 Z"/></svg>`;
function pentasUR(c,lanjut){if(PENTAS.ringan){if(lanjut)lanjut();return}
  const ov=document.createElement("div");ov.className="pentas-ur";ov.setAttribute("role","dialog");ov.setAttribute("aria-label","Ultra Rare: "+c.nm);
  ov.innerHTML=`<div class="pu-lampu" aria-hidden="true">${Array.from({length:7},(_,i)=>`<i style="--i:${i}"></i>`).join("")}</div>
   <div class="pu-koi" aria-hidden="true"><svg viewBox="0 0 300 300">${koi(150,92,120,90,{v:"ogon"},"pu1")}${koi(150,208,120,270,{v:"ogon"},"pu2")}</svg></div>
   <canvas class="pu-api" aria-hidden="true"></canvas><div class="pu-kartu">${cardHTML(c)}</div><div class="pu-kucing" aria-hidden="true">${KUCING}</div>
   <div class="pu-cap" aria-hidden="true">茶</div><p class="pu-teks">ULTRA RARE</p><p class="pu-ketuk">ketuk untuk lanjut</p>`;
  document.body.append(ov);BUNYI.main("gong");setTimeout(()=>BUNYI.main("dug"),1650);G.getar("hore");
  const cv=ov.querySelector(".pu-api"),x=cv.getContext("2d"),W=cv.width=innerWidth,H=cv.height=innerHeight,ps=[],WR=["#ffd77a","#fff3c4","#C9A24B","#ff9aa8","#ffffff"];let raf=0,ledak=0;
  const tambah=()=>{const cx=W*(.15+Math.random()*.7),cy=H*(.12+Math.random()*.35),w=WR[ledak++%WR.length];for(let k=0;k<40;k++){const a=k/40*6.283,v=1.5+Math.random()*2;ps.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,h:1,w})}};
  const gambar=()=>{x.clearRect(0,0,W,H);for(let k=ps.length-1;k>=0;k--){const b=ps[k];b.x+=b.vx;b.y+=b.vy;b.vy+=.04;b.h-=.014;if(b.h<=0){ps.splice(k,1);continue}x.globalAlpha=b.h;x.fillStyle=b.w;x.beginPath();x.arc(b.x,b.y,2.4,0,6.283);x.fill()}x.globalAlpha=1;raf=ov.isConnected?requestAnimationFrame(gambar):0};
  const iv=setInterval(tambah,420);tambah();raf=requestAnimationFrame(gambar);
  const tutup=()=>{if(!ov.isConnected)return;clearInterval(iv);cancelAnimationFrame(raf);ov.remove();if(lanjut)lanjut()};
  ov.addEventListener("click",tutup);setTimeout(tutup,4200)}
// 6. meter poin menuju minuman gratis + 9. koleksi menuju kartu rahasia
function meterPoin(){const r=(RULE.rewards||[]).map(x=>x[0]).filter(x=>x>0).sort((a,b)=>a-b),tgt=r.find(x=>x>=30)||30,bank=S.bank||0,awal=Math.max(0,bank-poinKlaim);
  const isi=Math.min(1,bank/tgt),dari=Math.min(1,awal/tgt);
  return `<div class="meter-poin" style="--dari:${dari};--isi:${isi}"><div class="mp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${tgt}" aria-valuenow="${Math.min(bank,tgt)}" aria-label="Poin menuju 1 minuman gratis"><i></i></div>
   <p>${bank>=tgt?`<b>Poinmu ${bank}: cukup untuk 1 minuman gratis!</b> Tukar di tab Tukar.`:`Poinmu <b>${bank}</b>. Kurang <b>${tgt-bank} poin</b> lagi untuk 1 minuman gratis.`}</p></div>`}
function albumKoleksi(){const punya=CARDS.filter(c=>S.ever.includes(c.id)),baru=everLama?punya.filter(c=>!everLama.has(c.id)):[],sisa=CARDS.length-punya.length;
  return `<div class="album-mini" aria-label="Koleksi ${punya.length} dari ${CARDS.length} koi">${CARDS.map(c=>`<i class="${S.ever.includes(c.id)?"ada":""}${baru.includes(c)?" baru":""}" title="${esc(c.nm)}"></i>`).join("")}</div>
   <p class="small">${S.ever.includes("tjap")?"Kartu Rahasia sudah terbuka.":sisa?`Koleksi ${punya.length}/${CARDS.length}. Tinggal <b>${sisa} koi</b> lagi menuju Kartu Rahasia.`:"Koleksi lengkap!"}</p>`}
// 3. Buka semua: kartu terbuka beruntun sendiri (makin cepat), layar meredup sebelum Super/Ultra Rare
function showRingkas(list){const urut={UR:0,SR:1,R:2},L=list.slice().sort((x,y)=>urut[x.t]-urut[y.t]);
  const n={R:0,SR:0,UR:0};L.forEach(c=>n[c.t]++);const poin=L.reduce((a,c)=>a+(RULE.pts[c.t]||0),0);
  const unik=[...new Map(L.map(c=>[c.id,c])).values()];
  const ov=document.createElement("div");ov.className="reveal ringkas"+(n.UR?" r-UR":n.SR?" r-SR":" r-R");ov.setAttribute("role","dialog");ov.setAttribute("aria-label","Hasil "+L.length+" tarikan");latarWaktu(ov);
  ov.insertAdjacentHTML("beforeend",`${tombolBisu()}<div class="rv"><h2>Hasil ${L.length} tarikan</h2>
   <p class="ringkas-hitung">${["UR","SR","R"].filter(k=>n[k]).map(k=>`<span class="${k}"><b>${n[k]}</b> ${TIERNM[k].toLowerCase().replace(/^./,x=>x.toUpperCase())}</span>`).join("")}</p>
   <p class="small">+${poin} poin · semua sudah masuk ke kolam</p>
   <ul class="ringkas-daftar">${unik.map((c,i)=>{const k=L.filter(x=>x.id===c.id).length,bar=everLama&&!everLama.has(c.id);
     return `<li class="t-${c.t}${PENTAS.ringan?" buka":""}" style="--i:${i}"><div class="rk-balik" aria-hidden="true"></div>${cardHTML(c,"",k)}${c.t!=="R"?'<span class="holo" aria-hidden="true"></span>':""}${bar?'<em class="baru">BARU!</em>':""}<span>${esc(c.nm)}</span></li>`}).join("")}</ul>
   <div class="ringkas-akhir"${PENTAS.ringan?"":" hidden"}>${meterPoin()}${albumKoleksi()}
   <button type="button" class="btn ghost story-rv" style="color:#fff;border-color:#fff;background:transparent">Bagikan hasil ke Story</button>
   <button type="button" class="btn gold">Selesai</button></div>
   <button type="button" class="btn ghost lewati"${PENTAS.ringan?" hidden":""}>Buka semua sekarang</button></div>`);
  document.body.append(ov);ikatBisu(ov);holo(ov);latarElemen(ov,L[0]);const b=ov.querySelector("button.gold"),ak=ov.querySelector(".ringkas-akhir"),lw=ov.querySelector(".lewati");
  b.onclick=()=>{ov.remove();showReveal()};ov.querySelector(".story-rv").onclick=e=>shareSVG(storyHasilSVG(L),"kolam-koi-hasil-"+L.length,"Hasil "+L.length+" tarikan di Kolam Koi @tokoteh.tjapduakoi",e.currentTarget);
  // tanpa fade masuk: layar ringkas langsung menutup halaman (tidak ada kilasan halaman di belakang)
  const akhir=()=>{if(!ak.hidden)return;lw.hidden=true;ak.hidden=false;G.getar(n.UR?"hore":n.SR?"sukses":"ketuk");b.focus({preventScroll:true});
    ak.scrollIntoView({behavior:PENTAS.ringan?"auto":"smooth",block:"end"})};
  if(PENTAS.ringan)return akhir();
  // urutan buka: Rare dulu, lalu Super Rare, Ultra Rare paling akhir (puncak)
  const li=[...ov.querySelectorAll(".ringkas-daftar li")],urutBuka=li.map((e,i)=>[e,unik[i]]).sort((a,b)=>urut[b[1].t]-urut[a[1].t]);let k=0,jalan=true;
  const buka1=()=>{if(!jalan||!ov.isConnected)return;if(k>=urutBuka.length)return akhir();const [e,c]=urutBuka[k++];
    const lakukan=()=>{e.classList.add("buka");ov.classList.remove("redup");BUNYI.main(c.t==="R"?"kring":"lonceng");
      if(c.t!=="R")G.gembira(e,{bintang:true,n:c.t==="UR"?26:14,jarak:c.t==="UR"?110:70});
      if(c.t==="UR")setTimeout(()=>pentasUR(c,()=>setTimeout(buka1,200)),550);else setTimeout(buka1,Math.max(140,420-k*45))};
    if(c.t==="R")lakukan();else{ov.classList.add("redup");G.getar("ketuk");setTimeout(lakukan,c.t==="UR"?900:600)}};
  lw.onclick=()=>{jalan=false;li.forEach(e=>e.classList.add("buka"));ov.classList.remove("redup");akhir()};
  setTimeout(buka1,500)}

/* Gambar Story 1080×1920 dari kartu, lalu bagikan (HP) atau unduh (komputer). */
const TIERNM={R:"RARE",SR:"SUPER RARE",UR:"ULTRA RARE"};
function storySVG(c){const col={R:"#0E4D32",SR:"#C9A24B",UR:"#7A1F2B"}[c.t],inner=art(c).replace(/^<svg /,'<svg x="190" y="420" width="700" height="933" ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#F6EFDF"/>
  <rect x="40" y="40" width="1000" height="1840" fill="none" stroke="#1F2A25" stroke-width="8"/>
  <text x="540" y="200" text-anchor="middle" font-family="Georgia,serif" font-size="44" letter-spacing="14" fill="${col}">TJAP DUA KOI</text>
  <text x="540" y="320" text-anchor="middle" font-family="Impact,'Arial Narrow',sans-serif" font-size="84" fill="#1F2A25">AKU DAPAT ${TIERNM[c.t]}!</text>
  <rect x="176" y="406" width="728" height="961" fill="${col}"/>${inner}
  <text x="540" y="1500" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="88" fill="#1F2A25">${esc(c.nm)}</text>
  <text x="540" y="1600" text-anchor="middle" font-family="Arial,sans-serif" font-size="44" fill="#1F2A25">Belanja, tarik kartu koi, tukar minuman gratis</text>
  <text x="540" y="1760" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="52" fill="${col}">@tokoteh.tjapduakoi</text></svg>`}
function shareCard(c,btn){shareSVG(storySVG(c),"kolam-koi-"+c.id,"Aku dapat "+c.nm+" di Kolam Koi @tokoteh.tjapduakoi",btn)}
// 10. Story hasil banyak tarikan: kisi kartu + jumlah + kode ajak teman
function storyHasilSVG(L){const unik=[...new Map(L.map(c=>[c.id,c])).values()].slice(0,9),n={R:0,SR:0,UR:0};L.forEach(c=>n[c.t]++);
  const sel=unik.map((c,i)=>{const x=95+(i%3)*310,y=420+Math.floor(i/3)*400,k=L.filter(z=>z.id===c.id).length;
    return art(c).replace(/^<svg /,`<svg x="${x}" y="${y}" width="270" height="360" `)+(k>1?`<rect x="${x+180}" y="${y+12}" width="80" height="46" rx="23" fill="#1F2A25"/><text x="${x+220}" y="${y+45}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="28" fill="#F6EFDF">×${k}</text>`:"")}).join("");
  const kode=S.ref&&S.ref.code?`<text x="540" y="1770" text-anchor="middle" font-family="Georgia,serif" font-size="40" fill="#7A1F2B">Pakai kode ajak ${esc(S.ref.code)}, dapat es teh gratis</text>`:"";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#F6EFDF"/><rect x="40" y="40" width="1000" height="1840" fill="none" stroke="#1F2A25" stroke-width="8"/>
  <text x="540" y="190" text-anchor="middle" font-family="Georgia,serif" font-size="44" letter-spacing="14" fill="#0E4D32">TJAP DUA KOI</text>
  <text x="540" y="290" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="76" fill="#1F2A25">${L.length} TARIKAN</text>
  <text x="540" y="360" text-anchor="middle" font-family="Georgia,serif" font-size="38" fill="#7A1F2B">${[n.UR?n.UR+" Ultra Rare":"",n.SR?n.SR+" Super Rare":"",n.R+" Rare"].filter(Boolean).join(" · ")}</text>
  ${sel}<text x="540" y="1700" text-anchor="middle" font-family="Georgia,serif" font-size="40" fill="#1F2A25">Kolam Koi · koi.dkandco.id</text>${kode}</svg>`}
function shareSVG(svg,nama,teks,btn){btn.disabled=true;const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"})),im=new Image();
  const done=()=>{URL.revokeObjectURL(url);btn.disabled=false};
  im.onerror=()=>{done();toast("Gambar belum bisa dibuat di HP ini.")};
  im.onload=()=>{const cv=document.createElement("canvas");cv.width=1080;cv.height=1920;cv.getContext("2d").drawImage(im,0,0);
    cv.toBlob(async blob=>{done();if(!blob)return toast("Gambar belum bisa dibuat di HP ini.");
      const file=new File([blob],nama+".png",{type:"image/png"});
      if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],text:teks})}catch(e){}return}
      const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      toast("Gambar tersimpan. Unggah ke Story dan tag @tokoteh.tjapduakoi.")},"image/png")};
  im.src=url}

/* ===== tampilan ===== */
const ICON={foto:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',game:'<rect x="2" y="7" width="20" height="11" rx="4"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r="1"/><circle cx="18" cy="14" r="1"/>',tarik:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',kolam:'<path d="M3 12c3-4 6-4 9 0s6 4 9 0M3 17c3-4 6-4 9 0s6 4 9 0M7 7c2-2 4-2 6 0"/>',tukar:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',peringkat:'<path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',akun:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'};
const TABS=[["tarik","Tarik"],["kolam","Kolam"],["tukar","Tukar"],["game","Game"],["foto","Foto"],["peringkat","Juara"],["akun","Akun"]];
function nav(){const n=$("tabs");n.hidden=!S;if(!S){n.innerHTML="";return}
  n.innerHTML=TABS.map(([k,l])=>`<button type="button" class="t-${k}" data-k="${k}" ${k===tab?'aria-current="page"':""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>${l}</button>`).join("");
  n.querySelectorAll("button").forEach(b=>b.onclick=()=>{if(tab!==b.dataset.k)history.pushState({tab:b.dataset.k},"");tab=b.dataset.k;sel={};if(tab==="tukar")booth=null;render();scrollTo(0,0);G.layar($("app"))})}
const LAMP=`<svg class="lamp" viewBox="0 0 96 64" aria-hidden="true"><path d="M0 4q48 16 96 0" fill="none" stroke="#C9A24B" stroke-width="1.5"/>${[[22,9],[52,13],[80,8]].map(([x,y],i)=>`<g transform="translate(${x} ${y})"><line x1="0" y1="0" x2="0" y2="6" stroke="#C9A24B" stroke-width="1.5"/><rect x="-5" y="5" width="10" height="3" rx="1" fill="#1F2A25"/><ellipse cx="0" cy="17" rx="9" ry="11" fill="${i===1?"#D9822B":"#B3262E"}" stroke="#1F2A25" stroke-width="1.5"/><path d="M0 6v22M-5 8q-3 9 0 18M5 8q3 9 0 18" stroke="#1F2A25" stroke-width="1" fill="none" opacity=".5"/><rect x="-4" y="27" width="8" height="3" rx="1" fill="#1F2A25"/></g>`).join("")}</svg>`;
const BACK=`<a class="back" href="../" aria-label="Kembali ke website toko"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a>`;
// Logo koi asli (gambar tangan) berenang pelan melintasi kepala kartu member. Hiasan, bukan tombol.
const KOI_RENANG=`<img class="koi-renang" src="../assets/logo.png" alt="" aria-hidden="true" width="56" height="56">`;
function top(inner){return `<header class="top"><div class="hero-air" aria-hidden="true"><i class="cahaya"></i></div>${LAMP}${KOI_RENANG}<div class="brand">${BACK}<div><span class="tjap">TJAP DUA KOI</span><h1>Kolam Koi</h1></div></div>${inner||""}</header>`}
function header(){return top(`<p class="hi">Halo, <b>${esc(S.name)}</b></p>
 <div class="wallet">${[
   [`<b>${totalPts()}</b><span>poin kartu</span>`,"Tukar poin jadi minuman atau tiket booth di tab Tukar."],
   [`<b>${Math.min(distinct(),12)}<small style="font-size:16px;opacity:.7">/12</small></b><span>koleksi</span>`,"Kumpulkan 12 jenis koi. Lihat semuanya di tab Kolam."],
   [`<b>${S.exchanged}</b><span>ditukar${S.bank?`<br>saldo&nbsp;${S.bank}`:""}</span>`,"Hadiah yang sudah kamu tukar. Sisa poin masuk saldo."]
  ].map(([d,b],i)=>`<button type="button" class="wflip" data-wflip="${i}" aria-pressed="false"><span class="wmuka">${d}</span><span class="wbalik">${b}</span></button>`).join("")}</div>`)}
// Kotak dompet bisa dibalik (ketuk) untuk penjelasan singkat; poin "berjalan" naik sekali tiap buka halaman.
let dompetDihitung=false;
function ikatDompet(){document.querySelectorAll("[data-wflip]").forEach(b=>b.onclick=()=>{const on=b.getAttribute("aria-pressed")!=="true";
    b.setAttribute("aria-pressed",String(on));b.classList.toggle("balik",on)});
  if(!dompetDihitung&&document.querySelector(".wallet")){dompetDihitung=true;if(G.hitungSemua)G.hitungSemua(document.querySelector(".wallet"),".wmuka b")}}
// Level member dari total belanja (tampilan & penyemangat; tidak memberi diskon). Batas bisa diubah pemilik.
const LEVEL=[[0,"Perunggu"],[300000,"Perak"],[1000000,"Emas"],[3000000,"Koi Raja"]];
function vLevel(){const sp=S.spent||0,i=LEVEL.filter(([m])=>sp>=m).length-1,[,nm]=LEVEL[i],nx=LEVEL[i+1];
  return `<section class="card" style="gap:8px"><div class="row"><h2>Level ${esc(nm)}</h2><span class="small muted">${S.trx} transaksi</span></div>`+
    (nx?`<div class="bar u"><i style="width:${Math.min(100,(sp-LEVEL[i][0])/(nx[0]-LEVEL[i][0])*100)}%"></i></div><p class="small muted">Belanja ${rp(nx[0]-sp)} lagi untuk naik ke <b>${esc(nx[1])}</b>.</p>`
       :`<p class="small muted">Level tertinggi. Terima kasih sudah setia di Tjap Dua Koi.</p>`)+`</section>`}
let ultah=null; // {birthday, bonus, can_claim, claimed_this_year}; null = belum dimuat / database lama
const BULAN=["","Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const tglPendek=d=>new Date(d+"T00:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"long"});
// Pilihan tanggal + bulan (tahun opsional). idp = awalan id supaya bisa dipakai di form Gabung dan di Akun.
const pilihUltah=(idp,tahun)=>`<div class="ultah-pilih"><label for="${idp}-t">Tanggal<select id="${idp}-t"><option value="">-</option>${Array.from({length:31},(_,i)=>`<option>${i+1}</option>`).join("")}</select></label>
  <label for="${idp}-b">Bulan<select id="${idp}-b"><option value="">-</option>${BULAN.slice(1).map((b,i)=>`<option value="${i+1}">${b}</option>`).join("")}</select></label>
  ${tahun?`<label for="${idp}-y">Tahun (opsional)<input id="${idp}-y" class="txt" inputmode="numeric" maxlength="4" autocomplete="bday-year" placeholder="mis. 1998"></label>`:""}</div>`;
const hadiahUltah=u=>[u.voucher?esc(u.voucher):"",u.bonus>0?`${u.bonus} tarikan kartu gratis`:""].filter(Boolean).join(" + ");
// Sesudah daftar: tanya ulang tahun di tab Tarik (1 langkah, boleh "Nanti saja"; diingat di HP ini).
const KULT=()=>"kolamkoi-ultah-nanti-"+phone;
// Hadiah ulang tahun booth (booth/ultah.sql): foto + minuman, kode dibuat server di hari ulang tahun. null = belum dipasang / dimatikan = layar lama.
let ultahBooth=null; // {min, berlaku, hadiah, voucher: null | {code, status, sampai, min, hadiah}}
function vUltahBooth(){const v=ultahBooth&&ultahBooth.voucher;if(!v||(v.status!=="menunggu"&&v.status!=="siap"))return "";const siap=v.status==="siap";
  return `<section class="card sambutan ultah-booth"><h2>Selamat ulang tahun!</h2><p class="small">Hadiahmu: <b>${esc(v.hadiah)}</b></p>
    <ul class="booth-tiket"><li><span class="small muted">${siap?"Kode sudah aktif":"Kode hadiah"}</span><b class="kode-booth" aria-label="Kode hadiah ${esc(String(v.code).split("").join(" "))}">${esc(v.code)}</b><span class="small">Berlaku sampai ${esc(tglPendek(v.sampai))}</span></li></ul>
    <p class="small">${siap?"Ketik kodenya di iPad booth.":`${v.min>0?`Belanja minimal ${rp(v.min)}, lalu tunjukkan`:"Tunjukkan"} kode ini ke kasir bersama KTP, kartu pelajar, atau KIA. Kartunya cukup dilihat, tidak difoto.`}</p></section>`}
function vTanyaUltah(){if(!ultah||ultah.birthday)return "";try{if(localStorage.getItem(KULT()))return ""}catch(e){}
  const b=ultahBooth,h=b?esc(b.hadiah):hadiahUltah(ultah);
  return `<section class="card tanya-ultah"><h2>Kapan ulang tahunmu?</h2><p class="small">${h?`Isi sekali, dapat <b>${h}</b> ${b?"di hari":"menjelang"} ulang tahunmu.${b&&b.min>0?` Syaratnya belanja minimal ${rp(b.min)}.`:""}`:"Isi sekali saja, tahun tidak perlu."}</p>
    ${pilihUltah("ul",false)}<div class="row" style="gap:8px"><button class="btn gold" id="uls" type="button" style="flex:1">Simpan</button><button class="btn ghost" id="ul-nanti" type="button" style="flex:1">Nanti saja</button></div></section>`}
// Kartu ambil hadiah: tampil di tab Tarik dan Akun selama jendela H-7 sampai H+6.
const vUltahKlaim=()=>ultah&&ultah.can_claim?`<section class="card sambutan"><h2>Hadiah ulang tahun</h2><p class="small">Selamat ulang tahun (${esc(tglPendek(ultah.hari))})! Ambil ${hadiahUltah(ultah)} dari Tjap Dua Koi. Berlaku sampai ${esc(tglPendek(ultah.sampai))}.</p><button class="btn gold" id="ulc" type="button">Ambil hadiah</button></section>`:"";
function vUltah(){if(!ultah)return "";const aktif=ultah.bonus>0||!!ultah.voucher,b=ultahBooth,kartu=vUltahBooth();
  if(!ultah.birthday)return `<section class="card"><h2>Ulang tahun</h2><p class="small muted">${b?`Dapat <b>${esc(b.hadiah)}</b> di hari ulang tahunmu. ${b.min>0?`Syaratnya belanja minimal ${rp(b.min)}. `:""}`:aktif?`Dapat <b>${hadiahUltah(ultah)}</b> menjelang ulang tahunmu. `:""}Tahun tidak wajib.</p>
    ${pilihUltah("ul",true)}<button class="btn" id="uls" type="button">Simpan ulang tahun</button></section>`;
  if(ultah.can_claim)return kartu+vUltahKlaim();
  const tgl=`${ultah.tanggal} ${BULAN[ultah.bulan]}`;
  const tb=!b||kartu?"":b.voucher?(b.voucher.status==="dipakai"?"Hadiah ulang tahunmu tahun ini sudah dipakai.":"Hadiah ulang tahunmu tahun ini sudah tidak berlaku.")
    :`Hadiahnya <b>${esc(b.hadiah)}</b>. Kodenya datang di hari ulang tahunmu, berlaku ${+b.berlaku} hari.${b.min>0?` Syaratnya belanja minimal ${rp(b.min)}.`:""}`;
  return kartu+`<section class="card"><h2>Ulang tahun</h2><p class="small">Ulang tahunmu: <b>${esc(tgl)}</b>. Ubah lewat WhatsApp toko.</p>${tb?`<p class="small muted">${tb}</p>`:""}${!aktif?"":`<p class="small muted">${ultah.claimed_this_year?"Hadiah tahun ini sudah diambil."
    :ultah.syarat?`Hadiah (${hadiahUltah(ultah)}) bisa diambil ${esc(tglPendek(ultah.mulai))} sampai ${esc(tglPendek(ultah.sampai))}.`
    :"Hadiah ulang tahun untuk member yang sudah pernah belanja dan terdaftar minimal 30 hari."}</p>`}</section>`}
async function loadUltah(){[ultah,ultahBooth]=await Promise.all([rpc("kk_ultah").catch(()=>null),rpc("booth_ultah_saya").then(b=>b&&b.aktif?b:null).catch(()=>null)])}
const isiUltah=idp=>{const t=$(idp+"-t"),b=$(idp+"-b"),y=$(idp+"-y");return {t:t&&+t.value||0,b:b&&+b.value||0,y:y&&y.value.trim()?+y.value.trim():null}};
const REF_URL=c=>location.origin+location.pathname.replace(/[^/]*$/,"")+"?ref="+encodeURIComponent(c);
const refText=()=>`Halo! Daftar Kolam Koi di Toko Teh Tjap Dua Koi pakai kodeku ${S.ref.code}. Belanja minimal ${rp(S.ref.min)}, kamu dapat es teh gratis + 5 cap gratis di Kartu Tjap. Daftar di sini: ${REF_URL(S.ref.code)}`;
const ICO_ES=`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6h12l-1.6 13.2a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8z"/><path d="M5 6h14M13 6l2-4"/></svg>`;
function vBonus(){return S.bonus?`<section class="card utama"><h2>Tarikan bonus: ${S.bonus}</h2><p class="small muted">Langsung tarik, tidak perlu nota.</p><button class="btn gold" id="bp">Tarik kartu bonus</button></section>`:""}
/* Paket Sambutan: ditampilkan sekali di HP ini setelah daftar (tombol "Siap" menutupnya). */
const KSAMBUT=()=>"kolamkoi-sambutan-"+phone;
function vSambutanMasuk(){const s=S.perk&&S.perk.sambutan;let lihat=false;try{lihat=localStorage.getItem(KSAMBUT())==="1"}catch(e){}
  if(!s||lihat)return "";
  const isi=isiSambutan({sambutan_poin:s.poin,sambutan_tarikan:s.tarikan,sambutan_kartu:s.kartu?1:0});
  return `<section class="card sambutan" aria-labelledby="sb-judul"><h2 id="sb-judul">Paket Sambutan masuk</h2><p class="small">${isi||"Hadiah sambutan"} sudah ada di akunmu.</p>
    <ul class="small sambutan-langkah">${s.tarikan>0?`<li>Tarikan gratis: tekan <b>Tarik kartu bonus</b> di bawah.</li>`:""}${s.kartu?`<li>Kohaku sudah berenang di tab <b>Kolam</b>.</li>`:""}${s.poin>0?`<li>Poin terkumpul untuk hadiah pertama di tab <b>Tukar</b>.</li>`:""}${tanpaPin()?`<li>Mau masuk dari HP lain? Buat PIN di tab <b>Akun</b> (opsional).</li>`:""}</ul>
    <button type="button" class="btn ghost sm" id="sb-tutup">Siap</button></section>`}
// Perk minggu ini (Senin-Minggu, WITA). Hari ini ditandai; sudah dipakai = dicoret.
/* ---------- Kartu Tjap Kunjungan (kolam/cap.sql): hitungan di server, HP hanya menampilkan ---------- */
const KCAP=()=>"kolamkoi-cap-"+S._phone;
const STEMPEL=`<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.5" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="20" cy="20" r="13.5" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1"/><text x="20" y="23.2" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="8" fill="currentColor">TJAP</text></svg>`;
function vCap(){const c=S.cap;if(!c||!c.aktif)return "";
  let lama=null;try{lama=JSON.parse(localStorage.getItem(KCAP()))}catch(e){}
  // cap baru sejak terakhir dilihat ditekan satu per satu; pertama kali: 5 cap hadiah ikut ditekan
  const dari=!lama?0:lama.kartu===c.kartu?Math.min(lama.cap,c.cap):0;
  const P1=c.kartu===0&&Array.isArray(c.putaran1)?c.putaran1:null,p1=n=>P1&&P1.find(x=>x.cap===n);
  if(lama&&c.kartu>lama.kartu)toast(`Kartu cap penuh! ${c.hadiah} masuk ke Hadiahku (tab Tukar).`);
  else if(P1&&lama&&lama.kartu===c.kartu){const t=P1.find(x=>x.cap>lama.cap&&x.cap<=c.cap&&x.cap<c.target);if(t)toast(`Cap ke-${t.cap}! ${t.hadiah} masuk ke Hadiahku (tab Tukar). Tunjukkan ke kasir.`)}
  try{localStorage.setItem(KCAP(),JSON.stringify({cap:c.cap,kartu:c.kartu}))}catch(e){}
  const sisa=c.target-c.cap,rot=i=>[-8,5,-3,9,-6,4,-10,7,-2,6][i%10];
  const IKC={6:"gelas",8:"strip",10:"paket"},LBL={6:"Es teh",8:"Foto struk",10:"Teh + roti"},nx=P1&&P1.find(x=>x.cap>c.cap),sx=nx?nx.cap-c.cap:0;
  const teks=nx?`<b>${sx===1?"Datang sekali lagi":`Tinggal ${sx} cap lagi`}!</b> Cap ke-${nx.cap} = <b>${esc(nx.cap===c.target?c.hadiah+" + "+nx.hadiah:nx.hadiah)}</b>${nx.cap===6?", langsung bisa dipakai hari itu juga":""}.`
    :sisa<=3?`<b>Tinggal ${sisa} cap lagi!</b> Cap ke-${c.target} = <b>${esc(c.hadiah)}</b>.`:`Kumpulkan ${c.target} cap, dapat <b>${esc(c.hadiah)}</b>.`;
  return `<section class="card utama cap-kartu${P1?" cap-pertama":""}"><div class="row"><h2>Kartu Tjap${P1?` <span class="cap-pita">Kartu pertama</span>`:""}</h2><span class="cap-hitung"><b>${c.cap}</b>/${c.target}</span></div>
  <ol class="cap-baris" aria-label="${c.cap} dari ${c.target} cap terkumpul">${Array.from({length:c.target},(_,i)=>{const isi=i<c.cap,baru=isi&&i>=dari;
    const h=p1(i+1);
    return `<li class="${isi?"isi":""}${baru?" baru":""}${i===c.target-1?" akhir":""}${h&&!isi?" hadiah":""}" style="--rot:${rot(i)}deg;--k:${i-dari}"${h&&!isi?` aria-label="Cap ke-${i+1}: ${esc(h.hadiah)}"`:""}>${isi?STEMPEL:h?gbr(IKC[i+1]||"gelas")+`<span>${LBL[i+1]||"Hadiah"}</span>`:i===c.target-1?"<span>Gratis</span>":`<span>${i+1}</span>`}</li>`}).join("")}</ol>
  <p class="inti">${teks}</p>
  <p class="small muted">${c.hari_ini?"Cap hari ini sudah masuk. Datang lagi besok.":`1 cap tiap kunjungan: klaim nota minimal ${rb(c.min)}, 1x sehari.`}${c.awal?` ${c.awal} cap pertama hadiah dari kami.`:c.kartu===0?" 5 cap pertama hadiah dari kami.":""}</p>${P1?`<details class="lipat"><summary>Hadiah kartu pertama</summary><ul class="cap-daftar">${P1.map(x=>`<li${x.sudah?' class="sudah"':""}><b>Cap ke-${x.cap}</b> ${esc(x.cap===c.target?c.hadiah+" + "+x.hadiah:x.hadiah)}${x.sudah?" (sudah masuk Hadiahku)":""}</li>`).join("")}</ul><p class="small muted">Hanya untuk kartu pertama. Kartu kedua langsung mulai dengan 3 cap gratis; ${c.target} cap = ${esc(c.hadiah)}.</p></details>`:""}</section>`}
function vPerk(){const P=S.perk;if(!P||!P.minggu||!P.minggu.length)return "";
  const li=x=>{const now=x.hari===P.hari_ini,pakai=now&&(x.dipakai??P.dipakai);
    return `<li class="${now?"hari-ini":""}${pakai?" dipakai":""}"${now?' aria-current="date"':""}><span class="perk-hari">${HARI[x.hari]}${now?" · hari ini":""}</span><b>${esc(x.judul)}</b><span class="small muted">${pakai?"Sudah dipakai hari ini.":x.habis?"Habis untuk bulan ini.":esc(x.detail)}</span></li>`};
  const kini=P.minggu.filter(x=>x.hari===P.hari_ini),lain=P.minggu.filter((x,i,L)=>x.hari!==P.hari_ini&&(x.id==null||!kini.some(y=>y.id===x.id)&&L.findIndex(y=>y.id===x.id&&y.hari!==P.hari_ini)===i));
  return `<section class="card"><h2>Perk minggu ini</h2>${kini.length?`<ol class="perk">${kini.map(li).join("")}</ol>`:`<p class="small muted">Hari ini tidak ada perk.</p>`}${lain.length?`<details class="lipat"><summary>Perk hari lain (${lain.length})</summary><ol class="perk">${lain.map(li).join("")}</ol></details>`:""}</section>`}
function vAjak(){const R=S.ref;if(!R.code)return "";/* database belum diperbarui */const penuh=R.month>=R.max;
  let pakai="";
  if(R.by&&!R.done)pakai=`<section class="card" style="border-color:var(--gold)"><h2>Kamu diajak ${esc(R.by)}</h2><p class="small">Belanja minimal <b>${rp(R.min)}</b>, lalu masukkan kode dari notanya di atas. Kamu langsung dapat <b>es teh gratis</b> di Hadiahku, dan ${esc(R.by)} dapat <b>Struk Kenangan gratis</b>.</p></section>`;
  else if(R.canUse)pakai=`<section class="card"><h2>Punya kode dari teman?</h2><p class="small muted">Masukkan sebelum belanja pertama. Belanja minimal ${rp(R.min)}: kamu dapat es teh gratis, temanmu dapat Struk Kenangan gratis.</p>
   <label for="rc">Kode teman<input id="rc" class="txt" autocomplete="off" autocapitalize="characters" placeholder="mis. RINA-7KQ"></label><button type="button" class="btn" id="rcb">Pakai kode</button></section>`;
  return pakai+`<section class="card"><div class="row"><h2>Ajak Teman Tarik</h2>${ICO_ES}</div>
  <p class="inti">Teman baru pakai kodemu dan belanja, <b>kamu dapat Struk Kenangan gratis</b> (photo receipt). Temanmu dapat es teh gratis.</p>
  <div class="voucher" style="align-items:center"><span class="small muted">Kode ajakmu</span><code style="font-size:24px;letter-spacing:.06em">${esc(R.code)}</code></div>
  <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn gold" style="flex:1;display:grid;place-items:center;text-decoration:none;min-width:150px" target="_blank" rel="noopener" id="rwa" href="https://wa.me/?text=${encodeURIComponent(refText())}">Kirim WA</a>
  <button type="button" class="btn ghost" style="flex:1;min-width:120px" id="rsh">${navigator.share?"Bagikan":"Salin ajakan"}</button></div>
  <div class="small" style="display:grid;gap:4px"><div>Berhasil bulan ini: <b>${R.month}/${R.max}</b>${penuh?` · <span style="color:var(--sr)">batas bulan ini tercapai, temanmu tetap dapat es teh</span>`:""}</div><div class="bar"><i style="width:${Math.min(100,R.month/R.max*100)}%"></i></div>
  ${R.pending?`<div class="muted">${R.pending} teman sudah daftar, menunggu belanja pertama.</div>`:""}${R.total?`<div class="muted">Total teman berhasil: ${R.total}</div>`:""}</div>
  <details class="lipat"><summary>Syarat lengkap</summary><ul class="small syarat"><li>Teman harus <b>baru daftar</b> dan memakai kodemu sebelum belanja pertama.</li><li>Struk Kenangan keluar setelah teman belanja minimal <b>${rp(R.min)}</b>.</li><li>Kamu dapat maksimal ${R.max} Struk Kenangan per bulan. Temanmu tetap dapat es teh.</li></ul></details></section>
  <section class="card"><h2>Bonus posting</h2><p class="inti">Posting minuman kami + tag <b>@tokoteh.tjapduakoi</b>, dapat <b>es teh gratis</b> atau <b>1 tarikan</b>.</p>
  <details class="lipat"><summary>Syarat lengkap</summary><ol class="small syarat"><li>Belanja minimal <b>${rp(S.postMin)}</b> dan masukkan notanya di sini.</li><li>Posting foto atau story minuman kami, tag <b>@tokoteh.tjapduakoi</b>.</li><li>Kirim bukti lewat WhatsApp, paling lambat 3 hari setelah belanja.</li><li>Setelah dicek, hadiah masuk ke akunmu. 1 nota untuk 1 bonus.</li>${S.postBoothMin?`<li>Belanja <b>${rp(S.postBoothMin)}</b> ke atas: dapat juga <b>1 foto booth Receipt gratis</b> (tiket muncul di tab Tukar).</li>`:""}</ol></details>
  <a class="btn" style="display:grid;place-items:center;text-decoration:none" target="_blank" rel="noopener" href="${waLink(`Halo Toko Teh Tjap Dua Koi! Aku sudah posting & tag @tokoteh.tjapduakoi.\nAkun Kolam Koi: ${kontakTeks()}\nNota belanja: \nLink postingan: \nAku pilih: es teh gratis / 1 tarikan kartu`)}">Kirim bukti lewat WhatsApp</a>${S.postToday?`<p class="small" style="color:var(--koi)">Bonus posting hari ini sudah kamu terima.</p>`:""}</section>`}
function waitRows(){return S.wait.map((w,i)=>w.nota&&!legacy?"":`<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><div><b style="font-family:var(--f-mono)">${esc(w.kode||w.nota)}</b>${w.total?`<div class="small muted">${rp(w.total)}</div>`:""}</div><div class="row" style="gap:6px"><button type="button" class="btn sm" data-w="${i}">Cek lagi</button><button type="button" class="btn sm ghost" data-x="${i}" aria-label="Hapus ${esc(w.kode||w.nota)}">Hapus kode</button></div></div>`).join("")}
// Tab Game: satu kartu Mahjong Koi, diketuk -> pilih main sendiri (mahjong/) atau ber-4 (mahjong4/). Tab Foto: iPadBooth (pemilik 17 Des).
const vGame=()=>header()+(window.RakGame?RakGame.hari():"")+`<section class="card info"><h2>Game</h2><p class="small muted">Main gratis, tanpa taruhan. Skor tidak bisa ditukar poin atau uang.</p></section>`+(window.TiketMain?`<div id="wadah-tiket"></div>`:"")+(window.RakGame?RakGame.html(vMahjong(),sb):vMahjong());
const bindGame=()=>{if(window.TiketMain)TiketMain.pasang($("wadah-tiket"),rpc,toast,errMsg)};
const tabAwal=()=>window.TiketMain&&TiketMain.tertunda()?"game":"tarik"; // tautan tiket dibuka sebelum masuk akun: sesudah masuk langsung ke kotak tukarnya
/* Tamu belum daftar yang datang dari panah kembali sebuah game: tetap melihat rak game, bukan langsung formulir daftar. Mahjong butuh akun, jadi tidak ikut. */
const vGameTamu=()=>top(`<p class="hi">Main dulu, daftar belakangan.</p>`)+`<section class="card info"><h2>Game</h2><p class="small muted">Main gratis, tanpa taruhan. ${window.TiketMain&&TiketMain.tertunda()?"<b>Tiket Main-mu sudah tersimpan.</b> Daftar atau masuk dulu, lalu tukar di sini.":"Daftar kalau mau kumpul poin dan kartu koi dari notamu."}</p><button type="button" class="btn" id="tamu-daftar">Daftar gratis</button></section>`+RakGame.hari()+RakGame.html("",sb);
const vMahjong=()=>`<details class="card mj-pilih"><summary class="kartu-aksi"><div><h3>Mahjong Koi</h3><p class="small muted">Cocokkan ubin sendirian, atau main bareng teman member.</p></div><span class="btn" aria-hidden="true">Main Mahjong Koi</span></summary>
  <div class="mj-mode"><a class="btn gold" href="mahjong/">Main sendiri</a><a class="btn ghost" href="mahjong4/">Main ber-4</a></div></details>`;
const vFoto=()=>header()+vBooth();
/* Jenis cetakan: sesudah daftar jualan dari server datang, hanya yang benar-benar dijual yang tampil, dengan harga dari server. Kalimatnya sama dengan /menu. */
const CETAK={kenangan:"Foto di booth, langsung dicetak di kertas struk.",hidup:"Struk yang sama, plus video fotomu yang bergerak.",strip:"Foto berderet di kertas foto, berwarna.","4r":"Satu lembar besar di kertas foto, berwarna."};
const BINGKAI=[["kdk2","Kartu Dua Koi"],["tv4","Siaran Kolam"],["mah3","Meja Mahjong"],["kar2","Kartu Langka"],["cat2","Klub Catur"],["klh3","Kalah Traktir"],["kam4","Jendela Kampung"],["omb2","Sedang Pasang"]];
const vCetak=()=>{const d=(booth&&booth.produk)||[],pay=(booth&&booth.pay)||{},isi=B_JENIS.map(([,nama,k],n)=>{const l=d.filter(x=>bJenis(x)===n);if(d.length&&!l.length)return"";
    const rupiah=l.map(x=>x.price).filter(x=>x>0),harga=pay.enabled&&l.length?[pay.qris&&rupiah.length?rp(Math.min(...rupiah)):"",pay.points?Math.min(...l.map(bPoin))+" poin":""].filter(Boolean).join(" atau "):"";
    return `<li><img src="../assets/foto-contoh/cetak-${k}.webp?v=1" alt="" width="480" height="660" loading="lazy" decoding="async"><b>${nama}</b><span class="small muted">${CETAK[k]}</span>${harga?`<span class="small cetak-harga">Mulai ${harga}</span>`:""}</li>`}).join("");
  return isi?`<section class="card info"><h2>Pilihan cetaknya</h2><ul class="jenis-cetak">${isi}</ul></section>`:""};
const vBooth=()=>`<section class="card foto-booth"><img class="foto-adegan" src="../assets/adegan/booth.svg" alt="" width="800" height="440">
  <h2>Foto di iPadBooth</h2><p class="small">Bayar satu sesi foto pakai poin kartu, lalu bawa pulang cetakannya.</p>
  <ol class="langkah-foto"><li>Pilih kartu yang mau ditukar.</li><li>Kode tiketmu muncul di tab Tukar.</li><li>Ketik kodenya di iPad booth, lalu bergaya.</li></ol>
  <button type="button" class="btn gold" data-ke-booth>Tukar poin jadi tiket</button>
  <a class="btn ghost" href="../booth/bayar/">Bayar pakai QRIS</a></section>
  ${vCetak()}
  <section class="card info rak-bingkai"><h2>Bingkai di booth</h2><p class="small muted">Dipilih di iPad sebelum bergaya. Kucing kami sudah coba duluan.</p>
  <ul class="geser-bingkai" tabindex="0" aria-label="Contoh bingkai, geser ke samping">${BINGKAI.map(([k,n])=>`<li><img src="../assets/foto-contoh/rak-${k}.webp?v=1" alt="" width="320" height="480" loading="lazy" decoding="async"><b>${n}</b></li>`).join("")}</ul></section>`;
function bindFoto(){if(!booth)muatBooth();const b=document.querySelector("[data-ke-booth]");if(b)b.onclick=()=>{history.pushState({tab:"tukar"},"");tab="tukar";sel={};render();
  requestAnimationFrame(()=>{const s=$("booth-tukar");if(s)s.scrollIntoView({block:"start"})})}}
/* ===== pelanggan (kolam/pelanggan.sql): tahu dari mana, kritik, ulasan, misi, Sahabat Kolam. Semua dinyalakan pemilik. ===== */
const TAHU=[["karavan","Lewat karavan"],["teman","Teman"],["ig","Instagram"],["tiktok","TikTok"],["maps","Google Maps"],["lain","Lainnya"]];
const KKRIT=n=>"kolamkoi-kritik-nanti-"+n;
let bintangPilih=0;
function vPelAtas(){const P=S.pel||{},K=S.kabar;let h=vPesanan();
  if(K&&K.aktif&&K.izin==null&&S.trx>0)h+=`<section class="card pel"><h2>Mau dikabari lewat WA?</h2><p class="small muted">Misalnya kartu capmu tinggal sedikit atau hadiahmu belum diambil. Paling banyak 2 pesan seminggu, bisa berhenti kapan saja di tab Akun.</p>
    <div class="row" style="gap:8px"><button type="button" class="btn gold" data-kabar="1">Boleh</button><button type="button" class="btn ghost" data-kabar="0">Tidak usah</button></div></section>`;
  if(P.tanya_tahu)h+=`<section class="card pel"><h2>Tahu Koi dari mana?</h2><p class="small muted">Satu ketuk saja, boleh dilewati.</p>
    <div class="pil-tahu" role="group" aria-label="Tahu Koi dari mana">${TAHU.map(([k,n])=>`<button type="button" class="pil" data-tahu="${k}">${n}</button>`).join("")}</div>
    <button type="button" class="btn sm ghost" data-tahu="lewati">Lewati</button></section>`;
  let nanti=false;try{nanti=!!P.kritik_nota&&sessionStorage.getItem(KKRIT(P.kritik_nota))==="1"}catch(e){}
  if(P.kritik_nota&&!nanti)h+=`<section class="card pel"><h2>Gimana pesananmu tadi?</h2>
    <div class="bintang" role="radiogroup" aria-label="Nilai 1 sampai 5">${[1,2,3,4,5].map(i=>`<button type="button" role="radio" aria-checked="${i===bintangPilih}" aria-label="${i} bintang" data-bintang="${i}" class="${i<=bintangPilih?"on":""}">★</button>`).join("")}</div>
    <label for="krit-isi" class="small">Ada yang kurang? (boleh kosong)<textarea id="krit-isi" class="txt" rows="2" maxlength="500" placeholder="mis. tehnya kemanisan"></textarea></label>
    <button type="button" class="btn gold" id="krit-kirim">Kirim ke pemilik</button>
    <p class="small muted" style="margin:0">Masuk langsung ke pemilik Koi, bukan ke kru. <a href="#" id="krit-nanti">Nanti saja</a></p></section>`;
  if(P.ulasan_url)h+=`<section class="card pel"><h2>Suka sama Koi?</h2><p class="small muted">Ceritakan di Google Maps, biar orang lain bisa nemu karavan kami.</p>
    <a class="btn" id="ul-buka" href="${esc(P.ulasan_url)}" target="_blank" rel="noopener noreferrer" style="display:grid;place-items:center;text-decoration:none">Tulis ulasan di Google</a>
    <button type="button" class="btn sm ghost" id="ul-tutup">Nanti saja</button></section>`;
  return h}
const MISI={dua_kali:"Datang 2 kali minggu ini",menu_baru:"Coba 1 menu yang belum pernah kamu pesan"};
function vMisi(){const M=S.pel&&S.pel.misi;if(!M||!M.length)return "";
  return `<section class="card pel"><h2>Misi minggu ini</h2><ul class="misi">${M.map(m=>`<li class="${m.selesai?"beres":""}"><span>${esc(MISI[m.kode]||m.kode)}</span><b>${m.selesai?"Selesai ✓":`+${m.tarikan} tarikan`}</b></li>`).join("")}</ul>
  <p class="small muted" style="margin:0">Hadiah masuk otomatis sebagai tarikan bonus. Misi baru tiap Senin.</p></section>`}
const HARI_P=["","Sen","Sel","Rab","Kam","Jum","Sab","Min"];
const hadiahP=p=>p.jenis==="persen"?`diskon ${p.nilai}%`:p.jenis==="rupiah"?`potongan ${rp(p.nilai)}`:p.jenis==="produk"?esc(p.produk||""):p.jenis==="tarikan"?`+${p.nilai} tarikan koi`:`+${p.nilai} poin`;
const syaratP=p=>[p.hari&&p.hari.length?p.hari.map(h=>HARI_P[h]).join(", "):"",p.jam_dari!=null&&p.jam_sampai!=null?`${p.jam_dari}.00–${p.jam_sampai}.00`:"",p.kelipatan?`tiap ${rb(p.kelipatan)}`:p.min?`min ${rb(p.min)}`:""].filter(Boolean).join(" · ");
function vPromo(){const L=S.promo;if(!L||!L.length)return "";
  return `<section class="card pel"><h2>Promo yang lagi jalan</h2><ul class="misi">${L.map(p=>`<li><span><b>${esc(p.nama)}</b><br><span class="small muted">${syaratP(p)||"tanpa syarat"}</span></span><b>${hadiahP(p)}</b></li>`).join("")}</ul>
  <p class="small muted" style="margin:0">Terpasang otomatis di kasir kalau syaratnya pas. Sebutkan nomor HP membermu waktu bayar.</p></section>`}
// catatan barista disembunyikan (pemilik 17 Des): karavan masih ESB, kru tidak melihatnya. Nyalakan lagi saat Kasir Koi dipakai.
const CATATAN_TAMPIL=false;
let kodeHasil=null;
function vKodePromo(){if(!S.promo)return "";const K=kodeHasil;
  return `<section class="card pel"><h2>Punya kode promo?</h2><label for="kp-kode">Kode<input id="kp-kode" class="txt" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16" placeholder="mis. KOIIG"></label>
  <button type="button" class="btn ghost" id="kp-cek">Cek kode</button>
  ${K?K.ok?`<p class="small" role="status"><b>${esc(K.nama)}</b>: ${hadiahP(K)}${K.min?` (min ${rb(K.min)})`:""}. Sebutkan kode <b>${esc(K.kode)}</b> ke kasir waktu bayar.</p>`:`<p class="small err" role="status">Kode tidak berlaku atau sudah habis.</p>`:""}
  ${CATATAN_TAMPIL?`<label for="catatan-b">Catatan untuk barista (muncul di kasir)<input id="catatan-b" class="txt" maxlength="80" placeholder="mis. gula setengah, es sedikit" value="${esc(S.catatan||"")}"></label>
  <button type="button" class="btn ghost" id="catatan-simpan">Simpan catatan</button>`:""}</section>`}
/* ===== nota hidup (kolam/nota-hidup.sql): status pesanan memeriksa sendiri tiap 20 detik selama halaman terbuka ===== */
const STATE_P={antre:["Sedang dibuat","Kru sedang meracik pesananmu."],siap:["Siap diambil","Silakan ambil di karavan."],diambil:["Sudah diambil","Selamat menikmati."]};
let pantauP=null;
function vPesanan(){const L=(S.pesanan||[]).filter(x=>x.state!=="diambil");if(!L.length)return "";
  return `<section class="card pel pesanan" aria-live="polite"><h2>Pesananmu</h2>${L.map(x=>{const [j,k]=STATE_P[x.state]||STATE_P.antre;
    return `<div class="status-p ${x.state}"><b>${j}</b><span class="small muted">${k} · ${esc(x.nota)}</span></div>`}).join("")}</section>`}
function pantauPesanan(){clearTimeout(pantauP);if(!S||!(S.pesanan||[]).some(x=>x.state!=="diambil"))return;
  pantauP=setTimeout(async()=>{if(document.visibilityState==="visible"&&tab==="tarik"&&!busy&&!document.querySelector(".reveal:not(.keluar)")){
      try{const L=await rpc("kk_pesanan_saya");const lama=JSON.stringify(S.pesanan);S.pesanan=L||[];
        if(JSON.stringify(S.pesanan)!==lama){if(S.pesanan.some(x=>x.state==="siap")&&navigator.vibrate)navigator.vibrate([120,60,120]);render()}}catch(e){}}
    pantauPesanan()},20000)}
const pushBisa=()=>!!(CFG.vapidPublicKey&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window);
const iosBukanLayar=()=>/iPhone|iPad/.test(navigator.userAgent)&&!(navigator.standalone||matchMedia("(display-mode: standalone)").matches);
let notifNyala=null;
function vNotifHp(){if(!CFG.vapidPublicKey||!S.kabar)return "";
  if(iosBukanLayar())return `<section class="card pel"><h2>Notif pesanan siap</h2><p class="small muted">Di iPhone, notif hanya bisa setelah Kolam Koi ditambahkan ke Layar Utama (tombol Bagikan › Tambah ke Layar Utama). Tanpa itu, status pesanan tetap muncul sendiri di tab Tarik.</p></section>`;
  if(!pushBisa())return "";
  return `<section class="card pel"><h2>Notif pesanan siap</h2><p class="small muted">HP ini bergetar waktu pesananmu siap diambil. Bisa dimatikan kapan saja.</p>
  <button type="button" class="btn ${notifNyala?"ghost":"gold"}" id="notif-hp">${notifNyala?"Matikan notif di HP ini":"Nyalakan notif di HP ini"}</button></section>`}
const b64u=s=>{const p="=".repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(b,c=>c.charCodeAt(0))};
async function cekNotif(){if(!pushBisa())return;try{const r=await navigator.serviceWorker.getRegistration("./");const sub=r&&await r.pushManager.getSubscription();const lama=notifNyala;notifNyala=!!sub;if(lama!==notifNyala&&tab==="akun")render()}catch(e){}}
async function aturNotif(){if(notifNyala){const r=await navigator.serviceWorker.getRegistration("./");const sub=r&&await r.pushManager.getSubscription();
    if(sub){await rpc("kk_push_hapus",{p_endpoint:sub.endpoint}).catch(()=>{});await sub.unsubscribe()}notifNyala=false;toast("Notif dimatikan.");render();return}
  if(await Notification.requestPermission()!=="granted"){toast("Izin notif ditolak. Status pesanan tetap muncul di tab Tarik.");return}
  const r=await navigator.serviceWorker.register("sw-kabar.js",{scope:"./"});await navigator.serviceWorker.ready;
  const sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(CFG.vapidPublicKey)}),j=sub.toJSON();
  await rpc("kk_push_simpan",{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});notifNyala=true;toast("Notif menyala di HP ini.","ok");render()}
function vKabarAkun(){const K=S.kabar;if(!K||(!K.aktif&&K.izin==null))return "";
  return `<section class="card pel"><h2>Kabar dari Koi</h2><label class="row sakelar" for="kabar-izin" style="justify-content:flex-start;gap:10px"><input id="kabar-izin" type="checkbox"${K.izin?" checked":""}><span>Boleh kirim kabar lewat WA (maks 2 pesan seminggu)</span></label></section>`}
function vSahabat(){const H=S.pel&&S.pel.sahabat;if(!H)return "";
  return H.ya?`<section class="card pel"><h2>Sahabat Kolam</h2><p class="small muted">${H.kunjungan} kunjungan dalam ${H.hari} hari terakhir. Terima kasih sudah sering mampir.</p></section>`
    :`<section class="card pel"><h2>Teman Kolam</h2><div class="bar"><i style="width:${Math.min(100,H.kunjungan/H.syarat*100)}%"></i></div>
      <p class="small muted">${H.kunjungan} dari ${H.syarat} kunjungan dalam ${H.hari} hari terakhir untuk jadi <b>Sahabat Kolam</b>. Satu hari dihitung satu kunjungan.</p></section>`}
function bindPel(){
  const kabar=async v=>{try{await rpc("kk_kabar_set",{p_izin:v});S.kabar.izin=v;toast(v?"Oke, nanti kami kabari.":"Oke, tidak akan dikabari.","ok");render()}catch(x){toast(errMsg(x))}};
  document.querySelectorAll("[data-kabar]").forEach(b=>b.onclick=e=>G.sibuk(e.currentTarget,()=>kabar(b.dataset.kabar==="1")));
  const ki=$("kabar-izin");if(ki)ki.onchange=()=>kabar(ki.checked);
  const nh=$("notif-hp");if(nh)nh.onclick=e=>G.sibuk(e.currentTarget,async()=>{try{await aturNotif()}catch(x){toast(errMsg(x))}});
  const kc=$("kp-cek");if(kc)kc.onclick=e=>G.sibuk(e.currentTarget,async()=>{const v=$("kp-kode").value.trim();if(!v)return;try{kodeHasil=await rpc("kk_promo_kode_cek",{p_kode:v});render()}catch(x){toast(errMsg(x))}});
  const cs=$("catatan-simpan");if(cs)cs.onclick=e=>G.sibuk(e.currentTarget,async()=>{try{await rpc("kk_catatan_set",{p_catatan:$("catatan-b").value});S.catatan=$("catatan-b").value.trim();toast("Catatan tersimpan.","ok")}catch(x){toast(errMsg(x))}});
  document.querySelectorAll("[data-tahu]").forEach(b=>b.onclick=e=>G.sibuk(e.currentTarget,async()=>{let d=null;try{d=localStorage.getItem("kolamkoi-dari")}catch(x){}
    try{await rpc("kk_tahu_dari_set",{p_tahu:b.dataset.tahu,p_dari:d});S.pel.tanya_tahu=false;if(b.dataset.tahu!=="lewati")toast("Makasih!","ok");render()}catch(x){toast(errMsg(x))}}));
  document.querySelectorAll("[data-bintang]").forEach(b=>b.onclick=()=>{bintangPilih=Number(b.dataset.bintang);
    document.querySelectorAll("[data-bintang]").forEach(x=>{const n=Number(x.dataset.bintang);x.classList.toggle("on",n<=bintangPilih);x.setAttribute("aria-checked",String(n===bintangPilih))})});
  const kk=$("krit-kirim");if(kk)kk.onclick=e=>G.sibuk(e.currentTarget,async()=>{if(!bintangPilih){toast("Pilih bintangnya dulu.");return}
    try{await rpc("kk_kritik_kirim",{p_nota:S.pel.kritik_nota,p_bintang:bintangPilih,p_isi:$("krit-isi").value});S.pel.kritik_nota=null;bintangPilih=0;toast("Terkirim. Makasih sudah cerita.","ok");render()}catch(x){toast(errMsg(x))}});
  const kn=$("krit-nanti");if(kn)kn.onclick=e=>{e.preventDefault();try{sessionStorage.setItem(KKRIT(S.pel.kritik_nota),"1")}catch(x){}render()};
  const tutupUl=()=>{S.pel.ulasan_url=null;rpc("kk_ulasan_tutup").catch(()=>{})};
  const ub=$("ul-buka");if(ub)ub.onclick=()=>{tutupUl();setTimeout(render,300)};
  const ut=$("ul-tutup");if(ut)ut.onclick=()=>{tutupUl();render()}}
function vTarik(){const tiers=RULE.pulls.slice().reverse();
  return header()+vCap()+vPelAtas()+vSambutanMasuk()+vUltahBooth()+vUltahKlaim()+vBonus()+`<section class="card utama"><h2>Masukkan kode</h2><p class="small muted">Kode 10 huruf/angka di struk atau WhatsApp kasir.</p>
  <label for="kode">Kode<input id="kode" class="txt" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="11" placeholder="XXXXX-XXXXX"></label>
  <button class="btn gold" id="go">Cek kode & tarik</button>
  ${legacy?`<p class="small muted" style="margin:0"><a href="#" id="lama">Punya nota lama? Masukkan nomor &amp; total</a></p>
  <div id="lamaf" style="display:${legacyOpen?"grid":"none"};gap:12px"><label for="nota">Nomor nota<input id="nota" class="txt" autocomplete="off" autocapitalize="characters" placeholder="mis. POS-1123-0303"></label>
  <label for="tot">Total belanja di struk (Rp)<input id="tot" inputmode="numeric" autocomplete="off" placeholder="0"></label>
  <button class="btn" id="go-lama">Cek nota & tarik</button></div>`:""}
  ${RULE.gacha?`<p class="aturan-tarik"><b>Tiap ${rb(RULE.gacha.per)} = 1 tarikan.</b>${RULE.gacha.bonus?` Tiap kelipatan ${rb(RULE.gacha.bmin)} dapat bonus +${RULE.gacha.bonus} tarikan.`:""} Maksimal ${RULE.gacha.maks} tarikan per nota.</p>
  <div class="tarikan" role="list" aria-label="Contoh jumlah tarikan menurut total belanja">${[1,5,10,30].map(x=>x*RULE.gacha.per).map(m=>`<div role="listitem"><b>${pullsFor(m)}×</b><span>${rb(m)}</span></div>`).join("")}</div>`
  :`<p class="small muted">Total belanja mulai dari:</p>
  <div class="tarikan" role="list" aria-label="Jumlah tarikan menurut total belanja, mulai dari">${tiers.map(([m,n])=>`<div role="listitem"><b>${n}×</b><span>${rb(m).replace("Rp","")}</span></div>`).join("")}</div>`}</section>${vTanyaUltah()}${vPerk()}${vPromo()}${vMisi()}
  ${S.wait.some(w=>w.kode||legacy)?`<section class="card"><h2>Belum bisa dipakai</h2><p class="small muted">Toko belum mendaftarkan nota ini, atau notanya sedang diperiksa. Biasanya tercatat beberapa menit setelah bayar. Tarikanmu tidak hilang.</p>${waitRows()}</section>`:""}
  <section class="card info"><h2>Peluang</h2><div class="odds">${[["R","Rare"],["SR","Super Rare"],["UR","Ultra Rare"]].map(([k,n])=>`<div class="${k}"><b>${persen(RULE.rate[k])}</b><span>${n}</span></div>`).join("")}</div>
  <div class="pity"><div>Super Rare dijamin dalam <b>${Math.max(1,RULE.pitySR-S.pity.sr)}</b> tarikan lagi</div><div class="bar"><i style="width:${S.pity.sr/RULE.pitySR*100}%"></i></div>
  <div>Ultra Rare dijamin dalam <b>${Math.max(1,RULE.pityUR-S.pity.ur)}</b> tarikan lagi</div><div class="bar u"><i style="width:${S.pity.ur/RULE.pityUR*100}%"></i></div></div>
  <p class="small muted">Setiap tarikan pasti dapat kartu dan poin. Tidak ada zonk.</p></section>`.replace(/(<section class="card info"><h2>Peluang)/,vAjak()+"$1")}
const num=v=>Number(String(v).replace(/\D/g,""))||0;
/* Hadiah Teman Tarik dari klaim pertama (nota lama atau kode): pesan di depan toast. */
const ajakMsg=r=>r&&r.ajak&&r.ajak.code?`${r.ajak.hadiah||"Hadiah"} dari ajakan ${r.ajak.oleh} masuk ke Hadiahku (kode ${r.ajak.code}). `:"";
function claimOk(r,pesan){const before=SKINS.filter(unlocked).length;siapKlaim();return loadMe().then(()=>{queue=r.cards.map(id=>byId[id]).filter(Boolean);if(r.secret)queue.push(SECRET);save();
  const after=SKINS.filter(unlocked);toast(ajakMsg(r)+(after.length>before?`Skin kolam baru terbuka: ${after[after.length-1].nm}!`:pesan));mulaiTarik()})}
async function claim(nota,total){nota=String(nota||"").trim().toUpperCase();total=num(total);
  if(!nota)return toast("Isi nomor nota dulu.");if(!total)return toast("Isi total belanja dari struk.");if(busy)return;busy=true;
  const go=$("go-lama")||$("go");if(go){go.disabled=true;go.textContent="Mengecek nota…"}
  try{const r=await rpc("kk_claim",{p_nota:nota,p_total:total});
    const drop=()=>{S.wait=S.wait.filter(w=>w.nota!==nota)};
    if(r.status==="ok"){drop();await claimOk(r,`Nota ${nota}: belanja ${rp(r.total)} → ${r.pulls} tarikan`)}
    else if(r.status==="not_found"){if(!S.wait.some(w=>w.nota===nota))S.wait.push({nota,total});save();render();toast(r.left!=null&&r.left<=3?`Nota belum tercatat atau total tidak cocok. Sisa ${r.left} percobaan hari ini.`:"Nota belum tercatat atau total tidak cocok. Coba lagi beberapa menit lagi.")}
    else if(r.status==="used"){if(r.mine)await loadMe().catch(()=>{});drop();save();render();toast(r.mine?`Nota ${nota} sudah kamu pakai.`:`Nota ${nota} sudah dipakai akun lain. Tanyakan ke kasir.`)}
    else if(r.status==="too_small"){drop();await loadMe();save();render();toast(ajakMsg(r)+`Belanja ${rp(r.total)} belum cukup untuk tarikan (minimal ${rp(RULE.pulls[RULE.pulls.length-1][0])}).`)}
    else if(r.status==="blocked"){render();toast("Terlalu banyak percobaan salah hari ini. Coba lagi besok, atau tanyakan ke kasir.")}
  }catch(e){toast(errMsg(e));render()}finally{busy=false}}
async function pullBonus(){if(busy)return;busy=true;const b=$("bp");if(b){b.disabled=true;b.textContent="Menarik…"}
  try{siapKlaim();const r=await rpc("kk_pull_bonus");await loadMe();queue=r.cards.map(id=>byId[id]).filter(Boolean);if(r.secret)queue.push(SECRET);save();mulaiTarik()}
  catch(e){toast(errMsg(e));render()}finally{busy=false}}
function bindAjak(){const bp=$("bp");if(bp)bp.onclick=()=>G.sibuk(bp,pullBonus);
  const sh=$("rsh");if(sh)sh.onclick=async()=>{const t=refText();
    if(navigator.share){try{await navigator.share({title:"Kolam Koi · Toko Teh Tjap Dua Koi",text:t})}catch(e){}return}
    try{await navigator.clipboard.writeText(t);toast("Ajakan tersalin. Tempel di chat temanmu.")}catch(e){toast("Kodemu: "+S.ref.code)}};
  const rcb=$("rcb");if(rcb)rcb.onclick=async()=>{const c=$("rc").value.trim().toUpperCase();if(!c)return toast("Isi kode dari temanmu.");if(busy)return;busy=true;rcb.disabled=true;
    try{const n=await rpc("kk_use_ref",{p_code:c});await loadMe();toast(`Kode ${n} terpasang. Belanja minimal ${rp(S.ref.min)} untuk es teh gratismu.`);render()}catch(e){toast(errMsg(e));rcb.disabled=false}finally{busy=false}}}

/* Kode dari kasir: XXXXX-XXXXX (10 huruf/angka). Sama seperti claim(), hasil "ok" memakai animasi tarikan yang sama. */
const fmtKode=v=>{const k=String(v||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10);return k.length>5?k.slice(0,5)+"-"+k.slice(5):k};
const MSG_KODE={expired:"Kode sudah kedaluwarsa (kode struk berlaku 24 jam). Tunjukkan struknya ke kasir kalau perlu bantuan.",wrong_phone:"Kode ini untuk akun member lain. Masuk dengan email atau nomor HP yang kamu sebut ke kasir, atau tunjukkan struknya ke kasir.",
  pending:"Nota sedang diperiksa toko. Coba lagi nanti.",void:"Nota ini dibatalkan.",staff_own:"Kode dari nota yang kamu buat sendiri tidak bisa diklaim.",
  blocked:"Terlalu banyak percobaan salah hari ini. Coba lagi besok, atau tanyakan ke kasir."};
async function claimCode(kode){kode=fmtKode(kode);
  if(kode.length!==11){toast("Kode terdiri dari 10 huruf dan angka, contoh ABCDE-23456.");G.goyang($("kode"));return true}if(busy)return true;busy=true;
  const go=$("go");if(go){go.disabled=true;go.textContent="Mengecek kode…"}
  try{const r=await rpc("kk_claim_code",{p_code:kode});drafKode("");
    const drop=()=>{S.wait=S.wait.filter(w=>w.kode!==kode)};
    const tunggu=()=>{if(!S.wait.some(w=>w.kode===kode))S.wait.push({kode,t:Date.now()});save()};
    if(r.status==="ok"){drop();await claimOk(r,`Belanja ${rp(r.total)} → ${r.pulls} tarikan`)}
    else if(r.status==="not_found"){tunggu();render();G.goyang($("kode"));toast(r.left!=null&&r.left<=3?`Kode belum dikenali. Periksa lagi hurufnya. Sisa ${r.left} percobaan hari ini.`:"Kode belum dikenali. Periksa lagi hurufnya, atau coba lagi beberapa menit lagi.")}
    else if(r.status==="pending"){tunggu();render();toast(MSG_KODE.pending)}
    else if(r.status==="used"){if(r.mine)await loadMe().catch(()=>{});drop();save();render();toast(r.mine?"Kode ini sudah kamu pakai.":"Kode ini sudah dipakai akun lain. Tanyakan ke kasir.")}
    else if(r.status==="too_small"){drop();await loadMe();save();render();toast(ajakMsg(r)+`Belanja ${rp(r.total)} belum cukup untuk tarikan (minimal ${rp(RULE.pulls[RULE.pulls.length-1][0])}).`)}
    else if(MSG_KODE[r.status]){if(r.status!=="blocked")drop();save();render();toast(MSG_KODE[r.status])}
    else{render();toast("Kode belum bisa dipakai. Coba lagi nanti.")}
    return true
  }catch(e){toast(errMsg(e));render();return false}finally{busy=false}}

/* ?kode= dari tautan WhatsApp: disimpan di sessionStorage dan dibuang dari URL; diklaim begitu member sudah masuk. */
const KKEY="kolamkoi-kode";
/* QR asal (?dari=cup/meja/...) diingat sampai daftar, supaya pemilik tahu QR mana yang menghasilkan member. */
function simpanDari(){try{const d=(new URLSearchParams(location.search).get("dari")||"").toLowerCase();if(/^[a-z0-9_-]{1,24}$/.test(d)&&d!=="admin")localStorage.setItem("kolamkoi-dari",d)}catch(e){}}
function simpanKodeUrl(){simpanDari();try{const u=new URL(location.href),k=u.searchParams.get("kode");if(k===null)return;
  const f=fmtKode(k);if(f.length===11)localStorage.setItem(KKEY,JSON.stringify({k:f,t:Date.now()}));else setTimeout(()=>toast("Kode di tautan tidak lengkap. Ketik kodenya sendiri di bawah."),300);
  u.searchParams.delete("kode");history.replaceState(null,"",u.pathname+(u.search||"")+u.hash)}catch(e){}}
/* Disimpan 24 jam (masa berlaku kode struk) supaya tidak hilang saat tab ditutup / pindah dari browser IG-WA ke Chrome. */
const kodeTertunda=()=>{try{const v=JSON.parse(localStorage.getItem(KKEY)||"null");if(v&&v.k&&Date.now()-v.t<864e5)return v.k;localStorage.removeItem(KKEY)}catch(e){}return ""};
function lupakanKode(){try{localStorage.removeItem(KKEY);sessionStorage.removeItem(KKEY)}catch(e){}}
/* Kode tertunda dihapus hanya setelah server menjawab (status apa pun). Gagal jaringan atau sibuk: masuk daftar tunggu supaya bisa "Cek lagi". */
async function klaimTertunda(){const k=kodeTertunda();if(!k||!S)return;tab="tarik";
  if(busy){tunggu(k);return}
  lupakanKode();render();if(!(await claimCode(k)))tunggu(k)}
function tunggu(k){if(!S.wait.some(w=>w.kode===k))S.wait.push({kode:k,t:Date.now()});save();render()}
// Draf isian kode di HP ini: tidak hilang saat app ditutup/di-refresh. Dibuang begitu server menjawab.
const DKODE="kolamkoi-draf-kode",drafKode=v=>{try{v?localStorage.setItem(DKODE,v):localStorage.removeItem(DKODE)}catch(e){}};
function bindTarik(){bindAjak();bindUltah();bindPel();pantauPesanan();const st=$("sb-tutup");if(st)st.onclick=()=>{try{localStorage.setItem(KSAMBUT(),"1")}catch(e){}render()};const k=$("kode");if(!k.value)try{k.value=fmtKode(localStorage.getItem(DKODE)||"")}catch(e){}
  k.oninput=()=>{k.value=fmtKode(k.value);drafKode(k.value)};
  k.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();claimCode(k.value)}};
  $("go").onclick=e=>G.sibuk(e.currentTarget,()=>claimCode(k.value));
  const lama=$("lama");if(lama){const t=$("tot");t.oninput=()=>{const v=num(t.value);t.value=v?v.toLocaleString("id-ID"):""};
    lama.onclick=e=>{e.preventDefault();legacyOpen=!legacyOpen;$("lamaf").style.display=legacyOpen?"grid":"none"};
    $("go-lama").onclick=e=>G.sibuk(e.currentTarget,()=>claim($("nota").value,$("tot").value))}
  document.querySelectorAll("[data-w]").forEach(b=>b.onclick=()=>{const w=S.wait[+b.dataset.w];if(!w)return;if(w.kode)claimCode(w.kode);else claim(w.nota,w.total)});
  document.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>{S.wait.splice(+b.dataset.x,1);save();render()})}

function vKolam(){const all=[...CARDS,...(S.ever.includes("tjap")?[SECRET]:[])];
  const sec=t=>{const list=all.filter(c=>c.t===t);return `<h3 style="margin-top:4px">${t==="R"?"Rare":t==="SR"?"Super Rare":"Ultra Rare"} <span class="small muted">· ${RULE.pts[t]} poin</span></h3><div class="grid${t==="R"?"":" langka"}">${list.map(c=>{const n=S.inv[c.id]||0,ever=S.ever.includes(c.id);return cardHTML(c,n?"":ever?"past":"none",n)}).join("")}</div>`};
  return header()+`<div class="pond-wrap"><svg class="pond" id="pond" viewBox="0 0 360 250" role="img" aria-label="Kolam berisi koi milikmu"></svg>${owned().length?`<span class="cap">${owned().length} koi · ketuk ikannya</span>`:`<div class="pond-sepi"><b>Kolammu masih sepi</b><span>Belanja minimal ${rp(RULE.pulls[RULE.pulls.length-1][0])}, tarik kartu, koi pertamamu langsung berenang di sini.</span><button type="button" class="ke-tarik" id="sepi-kode">Masukkan kode nota</button></div>`}</div>
  <section class="card" style="gap:8px"><div class="row"><h2>Skin kolam</h2><span class="small muted">${S.trx} transaksi · ${rp(S.spent)}</span></div>
  <div class="skin-rak">${SKINS.map(k=>{const u=unlocked(k),aktif=S.skin===k.id,siap=u||k.photo;return `<button type="button" class="skin-k${siap?"":" kunci"}" data-skin="${k.id}" aria-pressed="${aktif}"><span class="skin-air s-${k.id}"${k.photo&&S.customBg?` style="background-image:url(&quot;${esc(S.customBg)}&quot;)"`:""} aria-hidden="true">${siap?k.photo&&!S.customBg?IK_FOTO:"":IK_KUNCI}</span><b>${k.nm.replace("Kolam ","")}</b><span class="small muted">${aktif?"Dipakai":u?"Pakai":k.photo?"Pilih foto":k.cost?k.cost+" poin":k.id==="lampion"?"Belanja Rp300rb":k.how.replace("Terbuka setelah ","")}</span></button>`}).join("")}</div>
  <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="btn sm ghost" id="pbg">${S.customBg?"Ganti foto kolam":"Pakai foto galeri jadi kolam"}</button><button type="button" class="btn sm ghost" id="pav">${S.avatar?"Ganti ikon foto":"Tambah ikon foto"}</button>${S.avatar?`<button type="button" class="btn sm ghost" id="pdel" style="border-color:var(--muted);color:var(--muted)">Hapus ikon</button>`:""}</div>
  <p class="small muted">${(()=>{const nx=SKINS.find(k=>!unlocked(k)&&!k.cost&&!k.photo);return nx?`Berikutnya: ${nx.nm} · ${nx.prog()}`:"Semua skin dari transaksi sudah terbuka."})()}. Foto kolam & ikon hanya tersimpan di HP ini.</p></section>
  <section class="card"><div class="row"><h2>Koleksiku</h2><span class="cap-hitung"><b>${Math.min(distinct(),12)}</b>/12</span></div><div class="bar u"><i style="width:${Math.min(distinct(),12)/12*100}%"></i></div><p class="small muted">Gelap = belum punya. Pudar = pernah punya, sudah ditukar.</p>
  ${sec("R")}${sec("SR")}${sec("UR")}
  ${S.ever.includes("tjap")?"":`<p class="small" style="color:var(--sr)">Kumpulkan 12 koi, buka koi rahasia ke-13.</p>`}</section>
  <section class="card info"><h2>Riwayat tarikan</h2><div id="hist"><button type="button" class="btn sm ghost" id="hb">Lihat 50 tarikan terakhir</button></div></section>`}
/* kk_pulls boleh dibaca pemilik barisnya (policy baca di setup.sql) */
async function loadHist(){const box=$("hist");if(!box)return;box.innerHTML=(G.pemuat?G.pemuat("Membuka riwayat…"):`<p class="small muted">Memuat…</p>`);
  const {data,error}=await sb.from("kk_pulls").select("nota,card_id,tier,created_at").order("created_at",{ascending:false}).limit(50);
  if(!box.isConnected)return;if(error){box.innerHTML=`<p class="small muted">${esc(errMsg(error))}</p>`;return}
  if(!data.length){box.innerHTML=`<div class="k-sunyi k-kartu"><p><b>Belum ada tarikan</b><span>Belanja minimal ${rp(RULE.pulls[RULE.pulls.length-1][0])} dapat 1 tarikan. Semua kartumu tercatat di sini.</span></p></div>`;return}
  const groups=[];data.forEach(p=>{const g=groups[groups.length-1];if(g&&g.nota===p.nota&&Math.abs(new Date(g.at)-new Date(p.created_at))<6e4)g.c.push(p);else groups.push({nota:p.nota,at:p.created_at,c:[p]})});
  box.innerHTML=groups.map(g=>`<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row"><b class="small" style="font-family:var(--f-mono)">${({"BONUS-POSTING":"Bonus posting","SAMBUTAN":"Paket Sambutan","PERK-TARIKAN":"Perk tarikan ekstra","ULTAH":"Hadiah ulang tahun"})[g.nota]||esc(g.nota)}</b><span class="small muted">${new Date(g.at).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</span></div>
   <div class="small">${g.c.map(p=>`<span style="white-space:nowrap">${esc((byId[p.card_id]||{nm:p.card_id}).nm)} <b>${esc(p.tier)}</b></span>`).join(" · ")}</div></div>`).join("")}

const selPts=()=>(S.bank||0)+Object.entries(sel).reduce((s,[id,n])=>s+RULE.pts[byId[id].t]*n,0);
const IK_KUNCI=`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,IK_FOTO=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg>`;
/* gambar kecil hadiah & cap: satu gaya garis hitam, warna dari token */
const GLS=(x,y,k=1,isi="#C98A4B")=>`<g transform="translate(${x} ${y}) scale(${k})"><path d="M13 6l2-6" stroke-width="2.4"/><path d="M1 8h18l-2.2 22a2 2 0 0 1-2 1.8H5.2a2 2 0 0 1-2-1.8z" fill="${isi}"/><path d="M0 5h20v4H0z" fill="#F6EFDF"/></g>`;
const GBR={size:GLS(8,10,.8)+GLS(27,3,1.15)+`<path d="M28 44h14" stroke="#C9A24B"/>`,gelas:GLS(17,8,1.15),paket:GLS(3,12,.95)+GLS(19,12,.95,"#6B3F22")+`<ellipse cx="42" cy="37" rx="9" ry="6" fill="#E2A85A"/><path d="M37 36l3-3M42 37l3-3"/>`,
  merch:GLS(3,12,.95)+GLS(19,12,.95)+`<circle cx="42" cy="16" r="7.5" fill="#B3262E"/><path d="M42 8.5a3.7 3.7 0 0 1 0 7.5 3.7 3.7 0 0 0 0 7.5" stroke="#F6EFDF"/>`,emas:`<path d="M14 8h20l-2.500 32a3 3 0 0 1-3 2.600h-9a3 3 0 0 1-3-2.600z" fill="#C9A24B"/><path d="M12 5h24v5H12z" fill="#0E4D32"/><path d="M17 24h14" stroke="#7A1F2B" stroke-width="5"/>`,
  strip:`<path d="M14 4h20v38l-3.300-2.500L27.300 42 24 39.500 20.700 42l-3.400-2.500L14 42z" fill="#FFFDF7"/><path d="M18 9h12v9H18zM18 22h12v9H18z" fill="#0E4D32"/>`};
const gbr=k=>`<svg class="gbr" viewBox="0 0 48 48" aria-hidden="true">${GBR[k]}</svg>`;
/* rak hadiah: tiap hadiah dengan gambar + sudah cukup / kurang berapa (kartu + saldo) */
function vRakHadiah(rw){const punya=totalPts()+(S.bank||0),L=RULE.rewards.slice().sort((a,b)=>a[0]-b[0]),nx=L.find(([m])=>m>punya),gb=["size","gelas","paket","merch","emas"];
  return `<section class="card rak-hadiah"><h2>Daftar hadiah</h2><p class="small">Poinmu <b>${punya}</b>${S.bank?` (termasuk saldo ${S.bank})`:""}.${nx?` Kurang <b>${nx[0]-punya}</b> lagi untuk ${esc(nx[1])}.`:" Semua hadiah sudah bisa kamu ambil."}</p>
  <ul class="rel-hadiah" tabindex="0" aria-label="Daftar hadiah, geser ke samping">${L.map(([m,n,d],i)=>`<li class="${punya>=m?"cukup":""}${rw&&rw[0]===m?" pilih":""}">${gbr(gb[i]||"gelas")}<span class="lencana"><b>${m}</b> poin</span><b class="nm">${esc(n)}</b>${d?`<span class="small muted">${esc(d)}</span>`:""}<span class="ket">${punya>=m?"Poinmu cukup":`Kurang ${m-punya} poin`}</span></li>`).join("")}</ul></section>`}
function vTukar(){const list=owned().sort((a,b)=>RULE.pts[byId[b[0]].t]-RULE.pts[byId[a[0]].t]);
  const bank=S.bank||0,pts=selPts(),rw=RULE.rewards.find(([m])=>pts>=m),next=RULE.rewards.slice().reverse().find(([m])=>pts<m);
  const quick=t=>list.filter(([id])=>byId[id].t===t).reduce((s,[,k])=>s+k,0)>=12;
  const ada=S.vouchers.some(v=>!v.used_at),HK=`<section class="card"><h2>Hadiahku</h2>${S.vouchers.length?S.vouchers.map(v=>`<div class="voucher" style="${v.used_at?"opacity:.55;border-style:solid;border-color:var(--line)":""}"><b>${esc(v.nm)}</b><code>${esc(v.code)}</code><span class="small muted">${v.used_at?"Sudah dipakai "+new Date(v.used_at).toLocaleDateString("id-ID",{day:"numeric",month:"short"}):"Tunjukkan kode ke kasir"}</span><span class="small muted">${new Date(v.at).toLocaleDateString("id-ID",{day:"numeric",month:"short"})}</span></div>`).join(""):`<div class="k-sunyi k-hadiah"><p><b>Belum ada hadiah</b><span>Tukar poin kartumu. Kode hadiahnya muncul di sini, tinggal ditunjukkan ke kasir.</span></p></div>`}</section>`;
  return header()+(ada?HK:"")+vRakHadiah(rw)+`<section class="card utama"><h2>Tukar kartu</h2><p class="small muted">Pilih kartu, poinnya dijumlah. Sisa poin masuk saldo.</p>
  <div class="chips"${list.length?"":" hidden"}>${["R","SR","UR"].map(t=>`<button type="button" class="chip" data-q="${t}" ${quick(t)?"":"disabled"}>Pilih 12 ${t}</button>`).join("")}<button type="button" class="chip" data-q="clear">Kosongkan</button></div>
  <div>${list.length?list.map(([id,n])=>{const c=byId[id];return `<div class="pick">${cardHTML(c)}<div><b style="font-size:14px">${c.nm}</b><div class="small muted">${c.t} · ${RULE.pts[c.t]} poin · punya ${n}</div></div><div class="step"><button type="button" data-d="-1" data-id="${id}" aria-label="Kurangi ${c.nm}">−</button><b>${sel[id]||0}</b><button type="button" data-d="1" data-id="${id}" aria-label="Tambah ${c.nm}">+</button></div></div>`}).join(""):`<div class="k-sunyi k-kartu"><p><b>Belum ada kartu</b><span>Masukkan kode nota dulu, lalu tarik kartu pertamamu.</span></p><button type="button" class="ke-tarik">Masukkan kode nota</button></div>`}</div></section>
  ${vBoothTukar(pts)}
  <section class="card"><h2>Tukar ke skin kolam</h2><p class="small muted">Pakai kartu yang dipilih di atas${bank?" dan saldo poinmu":""}.</p>
  ${SKINS.filter(k=>k.cost).map(k=>`<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><div><b>${k.nm}</b><div class="small muted">${k.cost} poin</div></div>${S.skinsBought.includes(k.id)?`<span class="pill ok">sudah dimiliki</span>`:`<button type="button" class="btn sm" data-buy="${k.id}" ${pts>=k.cost?"":"disabled"}>Tukar poin</button>`}</div>`).join("")}</section>
  ${ada?"":HK}
  <div class="sum${Object.values(sel).some(Boolean)?" nempel":""}"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="small muted">Dipilih${bank?` (termasuk saldo ${bank})`:""}</span><b style="font:700 20px var(--f-mono)">${pts} poin</b></div>
  <div class="small">${rw?`Dapat: <b>${esc(rw[1])}</b>${pts-rw[0]?` · sisa ${pts-rw[0]} poin masuk saldo`:""}`:next?`Kurang ${next[0]-pts} poin lagi untuk ${esc(next[1])}`:"Pilih kartu dulu"}</div>
  <button class="btn" id="ex" ${rw?"":"disabled"}>Tukar sekarang</button></div>`}
/* ---------- Tiket iPadBooth dari tab Tukar (RPC sama dengan /booth/bayar/: booth_member + booth_buy_points) ---------- */
let booth=null,boothPil=null,boothBaru=null,boothMemuat=false;
async function muatBooth(){if(boothMemuat)return;boothMemuat=true;
  try{booth=await rpc("booth_member")}catch(e){booth={galat:errMsg(e)}}finally{boothMemuat=false}
  if((tab==="tukar"||tab==="foto")&&S)render()}
const boothProduk=()=>{const d=(booth&&booth.produk)||[];return d.find(p=>p.id===boothPil)||d[0]||null};
const daftarId=id=>((booth&&booth.produk)||[]).find(p=>String(p.id)===id);
const boothHarga=()=>{const p=boothProduk();return p&&p.points?p.points:booth.pay.price_points};
/* Pilihan: jenis -> ukuran -> Jendela Tangan. Semua tombol menunjuk id produk dari server, jadi yang tidak dijual tidak bisa terpilih.
   Istilah ukurannya sama dengan /menu (menu/menu.js, BOOTH & ukBooth). Produk yang belum dikenal masuk "Lainnya". */
const B_JENIS=[[/^struk kenangan\b/i,"Struk Kenangan","kenangan"],[/^struk hidup\b/i,"Struk Hidup","hidup"],[/^strip foto\b/i,"Strip Foto","strip"],[/^foto 4r\b/i,"Foto 4R","4r"]];
const B_JENDELA=/ \+ jendela tangan$/i,bJenis=x=>B_JENIS.findIndex(b=>b[0].test(x.name.trim())),bDasar=x=>x.name.replace(B_JENDELA,"").trim();
const bUkuran=x=>{const n=bDasar(x);return /58 ?mm$/i.test(n)?["Kertas kecil","lebar 58 mm"]:/80 ?mm$/i.test(n)?["Kertas besar","lebar 80 mm"]:/^strip foto$/i.test(n)?["1 strip",""]:/^strip foto kembar$/i.test(n)?["2 strip kembar","satu buatmu, satu buat temanmu"]:/^foto 4r$/i.test(n)?["1 lembar","10 × 15 cm"]:[n,""]};
const bPoin=x=>x.points||booth.pay.price_points;
function vPilihBooth(daftar,p,pts){
  const jenis=bJenis(p),jt=B_JENDELA.test(p.name),kel=daftar.filter(x=>bJenis(x)===jenis);
  const cari=(l,dasar,nyala)=>l.find(x=>bDasar(x)===dasar&&B_JENDELA.test(x.name)===nyala);
  const baris=[...new Set(kel.map(bDasar))].map(d=>cari(kel,d,jt)||cari(kel,d,!jt)),pasangan=cari(kel,bDasar(p),!jt),beda=pasangan?Math.abs(bPoin(p)-bPoin(pasangan)):0;
  const semua=[...B_JENIS.keys(),-1].filter(n=>daftar.some(x=>bJenis(x)===n));
  return `<div class="b-jenis" role="group" aria-label="Pilih jenis foto">${semua.map(n=>{const l=daftar.filter(x=>bJenis(x)===n),tuju=n===jenis?p:l.find(x=>B_JENDELA.test(x.name)===jt)||l[0];
      return `<button type="button" data-booth-produk="${esc(String(tuju.id))}" data-b="j${n}" aria-pressed="${n===jenis}">${n<0?"":`<img src="../assets/adegan/contoh-${B_JENIS[n][2]}.svg" alt="" width="36" height="56">`}<span><b>${n<0?"Lainnya":B_JENIS[n][1]}</b><small>mulai ${Math.min(...l.map(bPoin))} poin</small></span></button>`}).join("")}</div>
  <div class="b-ukuran" role="group" aria-label="Pilih ukuran">${baris.map((x,k)=>{const [a,b]=bUkuran(x),h=bPoin(x),kurang=h-pts;
      return `<button type="button" data-booth-produk="${esc(String(x.id))}" data-b="u${k}" aria-pressed="${x.id===p.id}"><span class="b-nama"><b>${esc(a)}</b>${b?`<small>${esc(b)}</small>`:""}${B_JENDELA.test(x.name)&&!pasangan?`<small>+ Jendela Tangan</small>`:""}</span><span class="b-poin"><b>${h} poin</b><small class="${kurang>0?"":"ok"}">${kurang>0?`kurang ${kurang}`:"poin cukup"}</small></span></button>`}).join("")}</div>
  ${pasangan?`<button type="button" class="b-jendela" role="switch" aria-checked="${jt}" data-booth-produk="${esc(String(pasangan.id))}" data-b="jt"><b>Jendela Tangan</b>${beda?`<b class="b-tambah">+${beda} poin</b>`:""}<i aria-hidden="true"></i><small>Bikin bingkai pakai tanganmu, lalu foto lagi di dalamnya.</small></button>`:""}`}
function vBoothTukar(pts){
  const kepala=`<section class="card booth-tukar" id="booth-tukar"><div class="row"><h2>Tiket iPadBooth</h2>`;
  if(!booth)return kepala+`</div>${G.pemuat?G.pemuat("Membuka foto booth…",true):`<p class="small muted">Memuat…</p>`}</section>`;
  if(booth.galat)return kepala+`</div><p class="small muted">${esc(booth.galat)}</p><button type="button" class="btn sm ghost" id="booth-ulang">Muat ulang foto</button></section>`;
  const siap=(booth.tickets||[]).filter(t=>t.status==="siap");
  const daftarSiap=siap.length?`<ul class="booth-tiket">${siap.map(t=>`<li class="${t.code===boothBaru?"baru":""}"><span class="small muted">${esc(t.note||"Tiket booth")}</span><b class="kode-booth" aria-label="Kode tiket ${esc((t.code||"").split("").join(" "))}">${esc(t.code)}</b><span class="small">Ketik kode ini di iPad booth.</span></li>`).join("")}</ul>`:"";
  if(!booth.pay.enabled)return kepala+`</div><p class="small">Booth sedang gratis. Belum perlu tiket, langsung datang ke iPadBooth di toko.</p>${daftarSiap}<button type="button" class="btn" disabled>Tukar jadi tiket</button></section>`;
  if(!booth.pay.points)return kepala+`</div><p class="small">Tukar poin untuk booth sedang ditutup.${booth.pay.qris?` Tiket masih bisa dibayar QRIS di <a href="../booth/bayar/">halaman Tiket iPadBooth</a>.`:""}</p>${daftarSiap}<button type="button" class="btn" disabled>Tukar jadi tiket</button></section>`;
  const daftar=booth.produk||[],p=boothProduk(),harga=boothHarga(),cukup=pts>=harga;
  return kepala+`<span class="badge-poin"><b>${harga}</b> poin</span></div>
  <p class="small muted">1 tiket = 1 sesi foto. Pakai kartu yang dipilih di atas${S.bank?` + saldo ${S.bank} poin`:""}.</p>
  ${daftarSiap}
  ${daftar.length>1?vPilihBooth(daftar,p,pts):p?`<p class="small"><b>${esc(p.name)}</b></p>`:""}
  <p class="small">${cukup?`Poin dipilih <b>${pts}</b>, cukup${pts-harga?` · sisa ${pts-harga} poin masuk saldo`:""}.`:`Poin dipilih <b>${pts}</b>. Kurang ${harga-pts} poin, pilih kartu di atas.`}</p>
  <button type="button" class="btn gold" id="booth-tukar-btn" ${cukup?"":"disabled"}>Tukar jadi tiket</button>
  ${booth.pay.qris?`<p class="small muted" style="margin:0">Mau bayar QRIS? <a href="../booth/bayar/">Buka halaman Tiket iPadBooth</a>.</p>`:""}</section>`}
async function doBooth(btn){if(busy)return;
  if(!btn.dataset.ok){btn.dataset.ok=1;btn.textContent="Ketuk lagi untuk yakin";setTimeout(()=>{if(btn.isConnected&&btn.dataset.ok){delete btn.dataset.ok;btn.textContent="Tukar jadi tiket"}},4000);return}
  busy=true;btn.disabled=true;btn.textContent="Menukar…";const p=boothProduk();
  try{const x=await rpc("booth_buy_points",p?{p_cards:sel,p_variant:p.id}:{p_cards:sel});sel={};boothBaru=x.code;
    if(G.stempel)G.stempel();toast(`Tiket siap: ${x.code}. Ketik kode ini di iPad booth.`);
    await loadMe();booth=null;busy=false;await muatBooth();render();
    requestAnimationFrame(()=>{const s=$("booth-tukar");if(s)s.scrollIntoView({block:"center"})})}
  catch(e){toast(errMsg(e));await loadMe().catch(()=>{});render()}finally{busy=false}}
async function doExchange(skin,btn){if(busy)return;
  if(!btn.dataset.ok){btn.dataset.ok=1;btn.textContent="Ketuk lagi untuk yakin";setTimeout(()=>{if(btn.isConnected&&btn.dataset.ok){delete btn.dataset.ok;btn.textContent=skin?"Tukar":"Tukar sekarang"}},4000);return}
  busy=true;btn.disabled=true;btn.textContent="Menukar…";
  try{const r=await rpc("kk_exchange",{p_cards:sel,p_skin:skin||null});sel={};await loadMe();
    if(skin){S.skin=skin;save();toast(`${(SKINS.find(k=>k.id===skin)||{}).nm} jadi milikmu. Sudah dipasang di kolam.`)}
    else toast(`Ditukar: ${r.item}. Kode ${r.code} ada di Hadiahku.`);render();G.centang()}
  catch(e){toast(errMsg(e));await loadMe().catch(()=>{});render()}finally{busy=false}}
function bindTukar(){document.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>G.sibuk(b,()=>doExchange(b.dataset.buy,b)));
  document.querySelectorAll(".step button").forEach(b=>b.onclick=()=>{const id=b.dataset.id,max=S.inv[id]||0;sel[id]=Math.max(0,Math.min(max,(sel[id]||0)+ +b.dataset.d));if(!sel[id])delete sel[id];render()});
  document.querySelectorAll(".chip[data-q]").forEach(b=>b.onclick=()=>{const t=b.dataset.q;sel={};if(t!=="clear"){let need=12;owned().filter(([id])=>byId[id].t===t).forEach(([id,n])=>{const k=Math.min(n,need);if(k){sel[id]=k;need-=k}})}render()});
  const ex=$("ex");if(ex)ex.onclick=()=>G.sibuk(ex,()=>doExchange(null,ex));
  if(!booth)muatBooth();
  const bu=$("booth-ulang");if(bu)bu.onclick=()=>{booth=null;render()};
  document.querySelectorAll("[data-booth-produk]").forEach(b=>b.onclick=()=>{const d=daftarId(b.dataset.boothProduk);if(d)boothPil=d.id;const k=b.dataset.b;render();const f=document.querySelector(`#booth-tukar [data-b="${k}"]`);if(f)f.focus({preventScroll:true})});
  const bt=$("booth-tukar-btn");if(bt)bt.onclick=()=>G.sibuk(bt,()=>doBooth(bt))}

$("app").addEventListener("click",e=>{if(e.target.closest(".ke-tarik"))document.querySelector("#tabs .t-tarik").click()});
const DAY=864e5;
async function loadBoard(){const now=new Date(),prev=new Date(now.getFullYear(),now.getMonth()-1,1);
  const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-01";
  const [a,b]=await Promise.all([rpc("kk_board"),rpc("kk_board",{p_month:iso(prev)})]);board={now:a,prev:b,prevName:prev.toLocaleDateString("id-ID",{month:"long",year:"numeric"})}}
let juaraSisi="kolam"; // tab Juara: "kolam" = Kolam Kehormatan (poin & koleksi), "game" = Papan Juara game
const adaPapanGame=()=>!!(window.RakGame&&RakGame.papan&&window.PapanJuara);
const segJuara=()=>adaPapanGame()?`<div class="seg seg-juara" role="group" aria-label="Pilih papan juara">${[["kolam","Kolam"],["game","Game"]].map(([k,l])=>`<button type="button" data-sisi="${k}" aria-pressed="${k===juaraSisi}">${l}</button>`).join("")}</div>`:"";
if(window.RakGame)RakGame.keJuara=()=>{juaraSisi="game";if(tab!=="peringkat"){if(!(history.state&&history.state.tab))history.replaceState({tab},"");history.pushState({tab:"peringkat"},"")}tab="peringkat";render();scrollTo(0,0)}; // replaceState: datang langsung dari ?tab=game, tombol kembali tetap pulang ke Game
/* tiga besar naik panggung; sisanya tetap daftar. Kurang dari 4 nama: daftar biasa saja. */
const podium=(rows,med,isi)=>rows.length<4?"":`<ol class="podium">${rows.slice(0,3).map((r,i)=>`<li class="p${i+1}${r.me?" me":""}"><span class="medal" style="background:${med[i]}">${i+1}</span><b>${esc(r.n)}</b>${r.me?`<span class="small">kamu</span>`:""}<span class="tiang"><b>${isi(r)}</b>${i===0&&r.v>0?`<span class="small">calon pemenang</span>`:""}</span></li>`).join("")}</ol>`;
function vPeringkat(){if(juaraSisi==="game"&&adaPapanGame())return header()+segJuara()+RakGame.papan(sb,G.pemuat?G.pemuat("Memuat Papan Juara…"):"");
  if(!board){loadBoard().then(render).catch(e=>toast(errMsg(e)));return header()+segJuara()+`<section class="card"><h2>Kolam Kehormatan</h2>${G.pemuat?G.pemuat("Menghitung peringkat…"):`<p class="small muted">Memuat peringkat…</p>`}</section>`}
  const now=new Date(),end=new Date(now.getFullYear(),now.getMonth()+1,1),left=Math.ceil((end-now)/DAY),bln=now.toLocaleDateString("id-ID",{month:"long",year:"numeric"}),start=new Date(now.getFullYear(),now.getMonth(),1).getTime();
  const fmtDur=t=>{t=new Date(t).getTime();const d=Math.floor((t-start)/DAY),h=Math.floor((t-start)%DAY/36e5);return `${d} hari ${h} jam`};
  const N=board.now.total_cards||12;
  let rows=(board.now[lbCat]||[]).map(r=>({...r}));
  if(!rows.some(r=>r.me))rows.push({n:S.name,v:lbCat==="tukar"?S.exMonth:0,me:true,t:null});
  const med=["#e0b860","#c9cfd3","#c98a4b"];
  const val=r=>lbCat==="koleksi"?(r.t?`<span style="color:var(--koi)">${N}/${N}</span><div class="small muted" style="font-family:var(--f-body);font-weight:500">lengkap dalam ${fmtDur(r.t)}</div>`:`${r.v}/${N}`):`${r.v} <span class="small muted">poin</span>`;
  const desc={tukar:"Poin yang ditukar bulan ini.",koleksi:`Paling cepat lengkap ${N} koi bulan ini.`}[lbCat];
  const top=k=>{const r=(board.prev[k]||[])[0];return r?esc(r.n):"–"};
  return header()+segJuara()+`<section class="card"><div class="row"><h2>Kolam Kehormatan</h2><span class="pill wait">reset ${left} hari lagi</span></div>
  <div class="prize"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 9h20l-2.4 24a2 2 0 0 1-2 1.8H14.4a2 2 0 0 1-2-1.8z" fill="#F6EFDF" stroke="#1F2A25" stroke-width="2"/><path d="M9 9h22M22 9l3-6" stroke="#1F2A25" stroke-width="2" stroke-linecap="round"/><path d="M12 17h16" stroke="#C9A24B" stroke-width="3"/></svg><span>Juara 1 tiap kategori dapat <b>1 minuman gratis</b>. Papan kembali ke nol tiap tanggal 1.</span></div><p class="small muted">${bln}</p>
  <div class="seg" role="group" aria-label="Kategori">${[["tukar","Penukar"],["koleksi","Kolektor"]].map(([k,l])=>`<button type="button" data-c="${k}" aria-pressed="${k===lbCat}">${l}</button>`).join("")}</div>
  <p class="small">${desc}</p>${rows.some(r=>r.v)?"":`<p><b>Kursi juara masih kosong.</b> ${lbCat==="tukar"?"Yang pertama menukar kartu bulan ini langsung memimpin.":"Koi pertamamu bulan ini langsung membuka papan."}</p>`}
  ${podium(rows,med,lbCat==="koleksi"?r=>r.v+"/"+N:r=>r.v+" poin")}<div>${rows.map((r,i)=>i<3&&rows.length>3?"":`<div class="lb ${r.me?"me":""}"><div class="rk">${!r.v?"–":i<3?`<span class="medal" style="background:${med[i]}">${i+1}</span>`:i+1}</div><div>${r.me&&S.avatar?`<img src="${esc(S.avatar)}" alt="" style="width:26px;height:26px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:6px;border:2px solid var(--gold)">`:""}<b>${esc(r.n)}${r.me?" (kamu)":""}</b>${i===0&&(r.v>0)?`<div class="small" style="color:var(--t-tarik)">Calon pemenang minuman gratis</div>`:""}</div><div class="v" style="text-align:right">${val(r)}</div></div>`).join("")}</div>
  <p class="small muted">Sembunyikan namamu di tab Akun.</p></section>
  <section class="card info"><h2>Juara ${board.prevName}</h2><div class="small" style="display:grid;gap:4px"><div>Penukar terbanyak: <b>${top("tukar")}</b></div><div>Kolektor tercepat: <b>${top("koleksi")}</b></div></div><p class="small muted">Pemenang diumumkan di Story Instagram setiap tanggal 1.</p></section>`}
function bindPeringkat(){document.querySelectorAll(".seg button[data-c]").forEach(b=>b.onclick=()=>{lbCat=b.dataset.c;render()});
  document.querySelectorAll("[data-sisi]").forEach(b=>b.onclick=()=>{juaraSisi=b.dataset.sisi;render();const s=document.querySelector(`[data-sisi="${juaraSisi}"]`);if(s)s.focus()})}

/* lokasi & jam dari config situs utama (../config.js), kosong kalau belum diisi */
function vToko(){const C=((window.KOI_CONFIG||{}).cabang||[]).filter(c=>c.status==="buka");if(!C.length)return "";
  return `<section class="card info"><h2>Lokasi toko</h2>${C.map(c=>`<div><b>${esc(c.nama)}</b><div class="small muted">${esc(c.alamat)}${c.kota?", "+esc(c.kota):""}${c.jam?`<br>Buka ${esc(c.jam)}`:""}</div>${c.maps&&/^https:\/\//.test(c.maps)?`<a class="small tautan-ketuk" target="_blank" rel="noopener" href="${esc(c.maps)}">Buka di Google Maps</a>`:""}</div>`).join("")}</section>`}
function waLink(t){return "https://wa.me/"+(CFG.waNomor||"6285609299888")+"?text="+encodeURIComponent(t)}
const akunEmail=()=>!!(S&&S.kontak&&S.kontak.email&&!S.kontak.phone),nomorSah=()=>/^62\d+$/.test(S._phone||""); // kontak gagal dimuat: member email jangan ditulis sebagai nomor
const kontakTeks=()=>akunEmail()?S.kontak.email:nomorSah()?"0"+S._phone.slice(2):S._phone||"";
function vAkun(){return header()+vLevel()+`<section class="card"><h2>Akunku</h2>
  <p class="small muted">${akunEmail()||!nomorSah()?"Email":"Nomor HP"}: <b style="font-family:var(--f-mono)">${esc(kontakTeks())}</b></p>
  ${akunEmail()&&S.kontak.nama_lengkap?`<p class="small muted">Nama lengkap: <b>${esc(S.kontak.nama_lengkap)}</b></p>`:""}
  <label for="nn">Nama panggilan (tampil di peringkat)<input id="nn" class="txt" style="text-transform:none" maxlength="24" value="${esc(S.name)}"></label>
  <label class="sakelar" style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="show" ${S.show?"checked":""}> Tampilkan namaku di Kolam Kehormatan</label>
  <button type="button" class="btn" id="sv">Simpan perubahan</button></section>`+vSahabat()+vKodePromo()+vKabarAkun()+vNotifHp()+`<div id="ultah-box">${vUltah()}</div>`+`
  ${akunEmail()?`<section class="card info"><h2>Masuk dari HP lain</h2><p class="small muted">Kamu tidak perlu sandi atau PIN. Buka Kolam Koi, pilih Masuk, isi emailmu, lalu ketik kode yang masuk ke email.</p></section>`:tanpaPin()?`<section class="card"><h2>Buat PIN (opsional)</h2><p class="small muted">Akunmu sekarang hanya tersimpan di HP ini. Buat PIN 6 angka supaya bisa masuk dari HP lain. Jangan beri tahu siapa pun, termasuk kasir.</p>
  <label for="np">PIN baru (6 angka)<input id="np" class="txt" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••••"></label>
  <label for="np2">Ulangi PIN baru<input id="np2" class="txt" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••••"></label>
  <button type="button" class="btn" id="bp-pin">Simpan PIN</button></section>`:`<section class="card"><h2>Ganti PIN</h2>
  <label for="op">PIN lama<input id="op" class="txt" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" placeholder="••••••"></label>
  <label for="np">PIN baru (6 angka)<input id="np" class="txt" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••••"></label>
  <label for="np2">Ulangi PIN baru<input id="np2" class="txt" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••••"></label>
  <button type="button" class="btn" id="cp">Ganti PIN</button></section>`}
  ${akunEmail()||!adaGoogle()?"":S.kontak&&S.kontak.email?`<section class="card info"><h2>Google tersambung</h2><p class="small muted">Masuk dari HP mana pun dengan <b>${esc(S.kontak.email)}</b>. Nomor HP + PIN tetap bisa dipakai.</p></section>`
    :MG.dalamAplikasi(navigator.userAgent)?"":`<section class="card"><h2>Sambungkan Google</h2><p class="small muted">Supaya lain kali masuk tanpa PIN. Kartu, poin, dan voucher tetap di akun ini. Yang kami terima hanya nama dan email.</p>${MG.tombol("google-sambung","Sambungkan dengan Google")}</section>`}
  ${akunEmail()?"":`<section class="card info"><h2>Lupa PIN?</h2><p class="small muted">Chat toko dari nomor yang terdaftar, PIN direset pemilik.</p>
  <a class="btn ghost" style="display:grid;place-items:center;text-decoration:none" target="_blank" rel="noopener" href="${waLink("Halo Toko Teh Tjap Dua Koi! Aku mau reset PIN Kolam Koi untuk nomor 0"+S._phone.slice(2))}">Chat WhatsApp toko</a></section>`}
  ${vToko()}
  <section class="card info"><h2>Data & privasi</h2><p class="small muted">Datamu tidak dijual. <a href="../privasi/">Baca kebijakan privasi</a></p>
  <details class="lipat"><summary>Apa saja yang disimpan</summary><p class="small muted">${akunEmail()?"Email, nama lengkap, nama panggilan, nomor WhatsApp (kalau diisi)":"Nomor HP, nama panggilan, PIN (terenkripsi, toko pun tidak bisa melihatnya)"}, kartu, poin, voucher, dan nomor nota yang kamu klaim.</p></details>
  <a class="btn ghost" style="display:grid;place-items:center;text-decoration:none" target="_blank" rel="noopener" href="${waLink("Halo Toko Teh Tjap Dua Koi! Aku mau HAPUS akun Kolam Koi "+kontakTeks()+". Aku paham kartu, poin, dan voucher ikut hilang.")}">Minta hapus akun lewat WhatsApp</a></section>
  <section class="card info"><h2>Aturan</h2><details class="lipat"><summary>Baca 9 aturan</summary><ul class="small syarat">
  <li>Satu nota hanya bisa dipakai satu kali oleh satu akun.</li><li>Jumlah tarikan mengikuti total belanja di nota.</li><li>Kode hadiah ditunjukkan ke kasir dan berlaku sekali.</li><li>Kartu, poin, dan hadiah tidak bisa diuangkan.</li><li>Kode ajak hanya untuk member baru, dipakai sebelum belanja pertama. Satu nomor HP satu akun.</li><li>Es teh ajak teman berlaku setelah teman belanja minimal ${rp(S.ref.min)}. Pengajak maksimal ${S.ref.max} es teh per bulan.</li><li>Bonus posting: kirim bukti lewat WhatsApp, diterbitkan toko setelah dicek. 1 nota belanja minimal ${rp(S.postMin)} untuk 1 bonus, maksimal 3 hari setelah belanja.</li><li>Voucher hangus setelah dipakai di kasir.</li><li>Toko berhak membatalkan kartu dari nota yang tidak sah.</li></ul></details></section>
  <button type="button" class="btn ghost" id="out">Keluar dari akun</button>`}
function bindUltah(){const nt=$("ul-nanti");if(nt)nt.onclick=()=>{try{localStorage.setItem(KULT(),"1")}catch(e){}toast("Bisa diisi kapan saja di tab Akun.");render()};const us=$("uls");if(us)us.onclick=async()=>{const v=isiUltah("ul");if(!v.t||!v.b){G.goyang(us.closest(".card"));return toast("Pilih tanggal dan bulan ulang tahunmu.")}
    if(v.y!==null&&!/^\d{4}$/.test(String(v.y)))return toast("Tahun 4 angka, atau kosongkan.");us.disabled=true;
    try{await rpc("kk_ultah_set",{p_tanggal:v.t,p_bulan:v.b,p_tahun:v.y});await loadUltah();toast("Ulang tahun tersimpan.");render()}catch(e){us.disabled=false;toast(errMsg(e))}};
  const uc=$("ulc");if(uc)uc.onclick=async()=>{uc.disabled=true;try{const up=ultah&&ultah.voucher,n=await rpc("kk_ultah_claim");await loadMe();await loadUltah();G.centang();toast(`Hadiah ulang tahun masuk: ${[n>0?n+" tarikan bonus (tab Tarik)":"",up?"voucher di Hadiahku (tunjukkan ke kasir)":""].filter(Boolean).join(" + ")}.`);render()}catch(e){uc.disabled=false;toast(errMsg(e))}};}
function bindAkun(){ikatGoogle("google-sambung","sambung");bindPel();cekNotif();if(!ultah)loadUltah().then(()=>{const b=$("ultah-box");if(ultah&&b){b.innerHTML=vUltah();bindUltah()}});bindUltah();
  $("sv").onclick=G.bungkus($("sv"),async()=>{const n=$("nn").value.trim();if(!n){G.goyang($("nn"));return toast("Nama panggilan tidak boleh kosong.")}
    try{await rpc("kk_update_profile",{p_nickname:n,p_show:$("show").checked});await loadMe();board=null;toast("Tersimpan.");render()}catch(e){toast(errMsg(e))}});
  const bpin=$("bp-pin");if(bpin)bpin.onclick=G.bungkus(bpin,async()=>{const np=$("np").value.trim();
    if(!/^\d{6}$/.test(np))return toast("PIN harus 6 angka.");if($("np2").value.trim()!==np)return toast("PIN tidak sama. Ulangi.");if(weakPin(np))return toast("PIN terlalu mudah ditebak. Pilih yang lain.");
    try{const {error}=await sb.auth.updateUser({password:np});if(error)throw error;try{localStorage.removeItem(KPIN(S._phone))}catch(e){}G.centang();toast("PIN tersimpan. Pakai nomor HP + PIN ini untuk masuk dari HP lain.");render()}
    catch(e){toast(errMsg(e)+" Kalau tetap gagal, chat toko lewat WhatsApp.")}});
  if($("cp"))$("cp").onclick=G.bungkus($("cp"),async()=>{const op=$("op").value.trim(),np=$("np").value.trim();
    if(!/^\d{6}$/.test(op))return toast("Isi PIN lama (6 angka).");if(!/^\d{6}$/.test(np))return toast("PIN baru harus 6 angka.");
    if($("np2").value.trim()!==np)return toast("PIN baru tidak sama. Ulangi.");if(np===op)return toast("PIN baru sama dengan PIN lama.");
    if(weakPin(np))return toast("PIN terlalu mudah ditebak. Pilih yang lain.");if(busy)return;busy=true;const b=$("cp");b.disabled=true;b.textContent="Mengganti…";
    try{// cek PIN lama dulu: updateUser sendiri tidak memeriksanya
      const v=await sb.auth.signInWithPassword({email:mail(S._phone),password:op});if(v.error)throw new Error(/invalid login|credentials/i.test(v.error.message)?"PIN lama salah.":v.error.message);
      const {error}=await sb.auth.updateUser({password:np});if(error)throw error;
      ["op","np","np2"].forEach(i=>$(i).value="");toast("PIN berhasil diganti. Pakai PIN baru saat masuk berikutnya.")}
    catch(e){toast(errMsg(e))}finally{busy=false;if(b.isConnected){b.disabled=false;b.textContent="Ganti PIN"}}});
  $("out").onclick=async()=>{await sb.auth.signOut().catch(()=>{});S=null;board=null;booth=null;boothBaru=null;tab="tarik";authMode="masuk";langkah="isi";render()}}

/* ===== masuk / daftar ===== */
const URL_REF=(()=>{try{return (new URLSearchParams(location.search).get("ref")||"").trim().toUpperCase().slice(0,16)}catch(e){return ""}})();
let authMode=URL_REF||new URLSearchParams(location.search).has("daftar")?"daftar":"masuk";
function normPhone(v){let d=String(v||"").replace(/\D/g,"");if(d.startsWith("0"))d="62"+d.slice(1);else if(d.startsWith("8"))d="62"+d;return /^62\d{8,13}$/.test(d)?d:null}
const mail=p=>p+"@member.tjapduakoi.id";
const weakPin=p=>/^(\d)\1{5}$|^123456$|^654321$/.test(p);
// Dibuka dari QR poster (?daftar=1): form Gabung di atas supaya selesai ±20 detik tanpa menggulir.
const DARI_POSTER=new URLSearchParams(location.search).has("daftar");
function vAuth(){const d=authMode==="daftar",h=vHero(d),f=vFormAuth(d);return (d&&DARI_POSTER?f+h:h+f)+vCaraMain()}
/* latar hero bergerak: cahaya air, riak, tiga koi brand berenang di belakang (hanya transform & opacity; diam saat tak terlihat / reduced-motion) */
const heroIkan=()=>["kohaku","showa","ogon"].map((v,i)=>`<div class="ikan i${i+1}"><div class="badan"><img src="${kjURL(v)}" alt=""></div></div>`).join("");
/* logo hidup: logo bulat asli (dasar tanpa koi) + pasangan koi stiker caravan (terang & hitam, aksen merah) di tempat koi logo.
   Ekor tiap koi berkibas di pangkalnya, badan bergoyang pelan dari kepala. Posisi & engsel dalam persen (catatan sesi 9 Des). */
// logo yin-yang (pemilik 17 Des): dasar logo + dua koi dari gambar garis asli pemilik (teh-tjap-2-koi/logo/koi-asli), diwarnai yin-yang, terus berenang pelan; ekor dipotong lewat clip-path dan dikibas terpisah supaya gerak luwes
const LOGO_KOI=`<div class="logo-yy" role="img" aria-label="Logo Toko Teh Tjap Dua Koi">${[["terang",380,205],["gelap",330,195]].map(([n,w,h])=>`<div class="ky ${n}"><img class="ekor" src="../assets/koi/logo-koi-${n}.webp" alt="" width="${w}" height="${h}"><img class="kepala" src="../assets/koi/logo-koi-${n}.webp" alt="" width="${w}" height="${h}"></div>`).join("")}</div>`;
const heroAir=()=>`<div class="hero-air" aria-hidden="true"><div class="cahaya"></div>${[1,2,3].map(i=>`<span class="riak r${i}"></span>`).join("")}${heroIkan()}</div>`;
let airIO=null;
function airHero(){const h=document.querySelector(".hero,.top");if(airIO)airIO.disconnect();if(h&&window.AirKolam)AirKolam.pasang(h);if(!h||!("IntersectionObserver"in window))return;
  airIO=new IntersectionObserver(es=>es.forEach(e=>h.classList.toggle("diam",!e.isIntersecting)));airIO.observe(h)}
function vCaraMain(){return `<section class="card cara"><h2>Cara main</h2>
  <div class="contoh" aria-label="Contoh kartu yang bisa kamu dapat">${[["kohaku","Biasa"],["api","Langka"],["matahari","Emas"]].map(([id,l])=>`<figure>${cardHTML(byId[id])}<figcaption>${l}</figcaption></figure>`).join("")}</div>
  <ol class="steps"><li>Belanja di Toko Teh Tjap Dua Koi</li><li>Tarik kartu koi dari notamu</li><li>Kumpulkan poin, tukar minuman gratis</li></ol></section>`}
function vHero(d){
  return `<section class="card hero">${heroAir()}<span class="tjap">TJAP DUA KOI</span><h1>Kolam Koi</h1>
  ${LOGO_KOI}
  <p class="janji">Tiap belanja Rp10rb, tarik 1 kartu koi. Kumpulkan poin, tukar minuman gratis.</p>
  <div class="hero-aksi"><button type="button" class="btn gold" data-m="daftar">Daftar gratis</button><button type="button" class="btn ghost" data-m="masuk">Sudah punya akun? Masuk</button></div>
  ${kodeTertunda()?`<p class="small" id="info-kode">${d?`<b>Notamu menunggu.</b> Daftar sekali (1 menit), kodenya langsung dipakai: tarik kartu koi + 5 cap pertama di kartu kunjunganmu. Sudah punya akun? Pilih Masuk.`:`<b>Masuk dulu.</b> Kodemu sudah tersimpan dan langsung dipakai setelah itu. Belum punya akun? Pilih Daftar baru.`}</p>`:""}
  ${RULE.sambutan&&!d?`<p class="sambut-banner"><b>Daftar sebelum ${esc(tglTeks(RULE.sambutan.sambutan_sampai))}:</b> ${isiSambutan(RULE.sambutan)}.</p>`:""}
  ${RULE.perk&&RULE.perk.length?`<div class="hero-perk"><b id="jdl-perk">Bonus tiap minggu</b><ul aria-labelledby="jdl-perk">${RULE.perk.map(x=>`<li><b>${namaHari(x.h)}</b>${esc(x.judul)}</li>`).join("")}</ul></div>`:""}
  ${URL_REF?`<p class="small" style="background:var(--gold);color:#1b1408;padding:10px 12px;border-radius:12px;border:2px solid var(--ink)">Kamu diajak teman! Daftar dengan kode <b>${esc(URL_REF)}</b>, lalu belanja minimal Rp20.000: dapat <b>es teh gratis</b> + 5 cap gratis.</p>`:""}</section>`}
function vFormAuth(d){return cara==="email"?vFormEmail(d):vFormHp(d)}
/* ===== Tahap 40: Google (masuk-google.js). Tombol hanya tampil kalau Client ID terisi; di browser Instagram/TikTok Google menolak masuk, jadi diganti petunjuk. ===== */
const MG=window.MasukGoogle||null,adaGoogle=()=>!!(MG&&CFG.googleClientId);
function vGoogle(){if(!adaGoogle())return "";
  if(MG.dalamAplikasi(navigator.userAgent))return `<p class="small info-google">Kamu membuka ini di dalam aplikasi lain. Masuk pakai kode email di sini, atau buka menu ⋯ lalu pilih <b>Buka di browser</b> untuk memakai Google.</p>`;
  return MG.tombol("google","Lanjutkan dengan Google")+`<p class="atau" aria-hidden="true"><span>atau</span></p>`}
function ikatGoogle(id,mode){const b=$(id);if(!b)return;b.onclick=async()=>{if(b.disabled)return;b.disabled=true;b.querySelector("span").textContent="Membuka Google…";
  try{await MG.mulai(CFG.googleClientId,mode)}catch(e){toast("Google belum bisa dibuka. Pakai kode email dulu, ya.");render()}}}
addEventListener("pageshow",e=>{if(e.persisted&&(!S||tab==="akun"))render()}); // kembali dari Google lewat tombol Back: tombol hidup lagi
// Halaman asal (game, booth) sesudah berhasil masuk. Nota yang menunggu diklaim lebih dulu.
function pulang(){if(!MG||kodeTertunda())return false;const p=MG.asal();if(!p)return false;location.replace(p);return true}
async function hasilGoogle(h){
  if(h.galat){toast(h.galat);return}
  if(h.mode==="sambung")return sambungGoogle(h);
  const {data,error}=await sb.auth.signInWithIdToken({provider:"google",token:h.token,nonce:h.nonce});
  if(error||!data.user){toast("Google belum bisa dipakai masuk. Coba lagi, atau pakai kode email.");return}
  const u=data.user,m=u.user_metadata||{};phone=draf.email=(u.email||"").toLowerCase();
  if(phone.endsWith("@member.tjapduakoi.id"))phone=phone.split("@")[0]; // Google yang disambungkan ke akun nomor HP lama
  if(await loadMe()){if(pulang())return;tab="tarik";G.centang();toast("Selamat datang lagi, "+S.name+"!");return}
  Object.assign(draf,{google:true,nama:String(m.full_name||m.name||"").replace(/\s+/g," ").trim().slice(0,60),panggilan:"",wa:""});cara="email";langkah="nama";authMode="daftar"}
/* Member nomor HP: sesi akun lama tetap di sb. Google masuk lewat klien sementara yang tidak disimpan, jadi batal di tengah tidak mengeluarkan siapa pun. */
async function sambungGoogle(h){if(!S){toast("Masuk ke akunmu dulu, lalu sambungkan Google di tab Akun.");return}tab="akun";
  const t=await rpc("kk_sambung_mulai"),k=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"kolamkoi-sambung"}});
  const a=await k.auth.signInWithIdToken({provider:"google",token:h.token,nonce:h.nonce});if(a.error)throw new Error("Google belum tersambung. Coba lagi sebentar lagi.");
  const r=await k.rpc("kk_sambung_selesai",{p_tiket:t});if(r.error)throw r.error;
  await loadMe();G.centang();toast("Google tersambung. Lain kali cukup ketuk Lanjutkan dengan Google.")}
function vFormHp(d){return `<section class="card"><div class="seg" role="group" aria-label="Pilih"><button type="button" data-m="masuk" aria-pressed="${!d}">Masuk</button><button type="button" data-m="daftar" aria-pressed="${d}">Daftar baru</button></div>
  ${RULE.sambutan&&d?`<p class="sambut-banner"><b>Hadiah gabung (sampai ${esc(tglTeks(RULE.sambutan.sambutan_sampai))}):</b> ${isiSambutan(RULE.sambutan)}.</p>`:""}
  ${vGoogle()}
  <form id="af" style="display:grid;gap:12px" novalidate>
  ${d?`<label for="nk">Nama panggilan<input id="nk" class="txt" style="text-transform:none" maxlength="24" autocomplete="nickname" placeholder="mis. Rina K." required></label>`:""}
  <label for="hp">Nomor HP (WhatsApp)<input id="hp" class="txt" inputmode="tel" autocomplete="tel" placeholder="0812 3456 7890" required></label>
  ${d?"":`<label for="pin">PIN 6 angka<input id="pin" class="txt" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" placeholder="••••••" required></label>`}
  ${d?`<p class="small muted">Tanpa sandi: akunmu tersimpan di HP ini. Mau masuk dari HP lain? Buat PIN nanti di tab Akun (opsional).</p>
  ${URL_REF?`<input id="rf" type="hidden" value="${esc(URL_REF)}">`:""}`:""}
  <button class="btn gold" id="ab" type="submit">${d?"Buat akun":"Masuk ke kolam"}</button></form>
  ${d?"":`<div class="lupa"><span class="small muted">Lupa PIN? Toko bisa reset lewat WhatsApp.</span><a class="btn ghost sm" href="${waLink("Halo Toko Teh Tjap Dua Koi! Aku lupa PIN Kolam Koi.")}" target="_blank" rel="noopener">Chat WhatsApp toko</a></div>`}</section>
  <p class="ganti-cara"><button type="button" class="tautan" data-cara="email">Punya email? ${d?"Daftar":"Masuk"} pakai email saja</button></p>`}
/* ===== Tahap 36: daftar/masuk pakai email + kode dari email (project ini: 8 angka, dicek 22 Des) (Edge Function kode-email). Nomor HP + PIN = jalan kedua. ===== */
let cara="email",langkah="isi",kirimLagi=0,detikT=null;
const draf={email:"",nama:"",panggilan:"",wa:""};
const emailSah=v=>/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(v)&&v.length<=254;
const samarEm=e=>{const i=e.indexOf("@");return i<1?e:e[0]+"•••"+e.slice(i)};
const panggilDari=n=>String(n||"").trim().split(/\s+/)[0].slice(0,24);
function vEmBantu(){const E=window.EmailCepat;if(!E)return "";const v=draf.email,a=E.akhiran(v),t=E.tebak(v);
  return (a.length?`<div class="akhiran" role="group" aria-label="Lengkapi email">${a.map(x=>`<button type="button" data-akhir="${esc(x)}">@${esc(x)}</button>`).join("")}</div>`:"")+
    (t?`<p class="tebak small">Maksudnya <b>${esc(t)}</b>? <button type="button" class="tautan" data-tebak="ya">Ya, ganti</button></p>`:"")}
function vNamaIsi(){const pg=draf.panggilan||panggilDari(draf.nama);return `
  <label for="nl">Nama lengkap<input id="nl" class="txt" style="text-transform:none" maxlength="60" autocomplete="name" placeholder="mis. Rina Putri Lestari" value="${esc(draf.nama)}" required></label>
  <p class="small muted bantu">Supaya kasir tidak tertukar kalau ada nama yang sama. Satu kata juga boleh.</p>
  <p class="small panggil" id="pg-baris"${draf.google?" hidden":""}>Dipanggil: <b id="pg-teks">${esc(pg||"…")}</b> <button type="button" class="tautan" id="pg-ubah">ubah</button></p>
  <label for="pg" id="pg-isi"${draf.google?"":" hidden"}>Nama panggilan<input id="pg" class="txt" style="text-transform:none" maxlength="24" autocomplete="nickname" value="${esc(draf.google?pg:draf.panggilan)}"></label>
  <label for="wa">No. WhatsApp <span class="muted">(boleh kosong)</span><input id="wa" class="txt" inputmode="tel" autocomplete="tel" placeholder="0812 3456 7890" value="${esc(draf.wa)}"></label>`}
function vFormEmail(d){
  if(langkah==="kode")return `<section class="card cek-email" aria-live="polite"><h2>Cek emailmu</h2>
    <p>Kode dikirim ke <b>${esc(samarEm(draf.email))}</b> dari Toko Teh Tjap Dua Koi.</p>
    <form id="kf" style="display:grid;gap:12px" novalidate><label for="kd">Kode dari email<input id="kd" class="txt kode-email" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="••••••••" required></label>
    <button class="btn gold" id="kb" type="submit">${d?"Masuk & tarik kartu":"Masuk ke kolam"}</button></form>
    <div class="kode-aksi"><button type="button" class="tautan" id="kirim-lagi"${kirimLagi>Date.now()?" disabled":""}>${teksKirimLagi()}</button><button type="button" class="tautan" id="ganti-em">Ganti email</button></div>
    <p class="small">Tidak ada di Kotak Masuk? Cek folder Spam atau Promosi.</p></section>`;
  if(langkah==="nama")return `<section class="card"><h2>Satu langkah lagi</h2><p class="small muted">Email <b>${esc(draf.email)}</b> sudah benar. Isi namamu untuk kartu member.</p>
    <form id="nf" style="display:grid;gap:12px" novalidate>${vNamaIsi()}<button class="btn gold" id="nb" type="submit">Simpan & masuk</button></form>
    ${draf.google?`<p class="small info-google">Dulu daftar pakai nomor HP? Pilih <b>Pakai email lain</b>, masuk pakai nomor + PIN, lalu sambungkan Google di tab Akun. Kartu dan poinmu tetap di akun lama.</p>`:""}
    <p class="ganti-cara"><button type="button" class="tautan" id="em-lain">Pakai email lain</button></p></section>`;
  return `<section class="card"><div class="seg" role="group" aria-label="Pilih"><button type="button" data-m="masuk" aria-pressed="${!d}">Masuk</button><button type="button" data-m="daftar" aria-pressed="${d}">Daftar baru</button></div>
  ${RULE.sambutan&&d?`<p class="sambut-banner"><b>Hadiah gabung (sampai ${esc(tglTeks(RULE.sambutan.sambutan_sampai))}):</b> ${isiSambutan(RULE.sambutan)}.</p>`:""}
  ${vGoogle()}
  <form id="ef" style="display:grid;gap:12px" novalidate>
  <label for="em">Email kamu<input id="em" class="txt" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" style="text-transform:none" placeholder="mis. rina@gmail.com" value="${esc(draf.email)}" required></label>
  <div id="em-bantu">${vEmBantu()}</div>
  ${d?vNamaIsi():""}
  <button class="btn gold" id="eb" type="submit">Kirim kode ke email</button>
  <p class="small muted">Tanpa sandi. Kode masuk dikirim ke emailmu.</p></form></section>
  <p class="ganti-cara"><button type="button" class="tautan" data-cara="hp">${d?"Tidak punya email? Daftar pakai nomor HP":"Daftar dulu pakai nomor HP? Masuk pakai nomor + PIN"}</button></p>`}
const teksKirimLagi=()=>{const s=Math.ceil((kirimLagi-Date.now())/1000);return s>0?`Kirim ulang kode (0:${String(s).padStart(2,"0")})`:"Kirim ulang kode"};
function detikKirimLagi(){clearInterval(detikT);detikT=setInterval(()=>{const b=$("kirim-lagi");if(!b){clearInterval(detikT);return}b.textContent=teksKirimLagi();b.disabled=kirimLagi>Date.now();if(!b.disabled)clearInterval(detikT)},1000)}
function ambilNama(){const n=$("nl");if(!n)return true;draf.nama=n.value.replace(/\s+/g," ").trim();draf.panggilan=($("pg").value||"").trim();draf.wa=($("wa").value||"").trim();
  if(!draf.nama){G.goyang(n);n.focus();toast("Isi nama lengkapmu. Satu kata juga boleh.");return false}
  if(draf.wa&&!normPhone(draf.wa)){G.goyang($("wa"));toast("Nomor WhatsApp belum benar. Contoh: 0812 3456 7890, atau kosongkan.");return false}return true}
function ikatNama(){const n=$("nl");if(!n)return;const upd=()=>{const t=$("pg-teks");if(t)t.textContent=($("pg").value.trim()||panggilDari(n.value))||"…"};
  n.oninput=upd;$("pg").oninput=upd;$("pg-ubah").onclick=()=>{$("pg-isi").hidden=false;$("pg-baris").hidden=true;$("pg").value=$("pg").value||panggilDari(n.value);$("pg").focus()}}
async function mintaKode(){let r;
  try{r=await fetch(CFG.supabaseUrl+"/functions/v1/kode-email",{method:"POST",headers:{"content-type":"application/json",apikey:CFG.supabaseKey},body:JSON.stringify({email:draf.email})})}
  catch(e){throw new Error("Sinyal lemah. Kodenya belum terkirim, coba lagi.")}
  if(r.status===429)throw new Error("Kode sudah diminta beberapa kali. Tunggu 15 menit, lalu coba lagi.");
  if(r.status===400)throw new Error("Email belum benar. Periksa lagi, ya.");
  if(!r.ok)throw new Error("Kode belum terkirim. Coba lagi sebentar lagi, atau daftar pakai nomor HP.");
  kirimLagi=Date.now()+60000}
async function selesaiMasuk(d){phone=draf.email;let ok=await loadMe();
  if(!ok&&draf.nama){await rpc("kk_daftar_email",{p:{nama_lengkap:draf.nama,panggilan:draf.panggilan,wa:draf.wa,ref:URL_REF||""}});ok=await loadMe()}
  if(!ok){langkah="nama";authMode="daftar";render();return}
  langkah="isi";draf.google=false;if(pulang())return;tab=tabAwal();if(!kodeTertunda())G.centang();if(d||draf.nama)toast("Selamat datang di Kolam Koi, "+S.name+"!"+(S.ref.by?` Kamu diajak ${S.ref.by}.`:""));
  if(URL_REF)history.replaceState(null,"",location.pathname);render();setTimeout(klaimTertunda,0)}
function bindEmail(){const d=authMode==="daftar";ikatNama();
  const ef=$("ef");if(ef){const em=$("em"),bt=$("em-bantu");
    em.oninput=()=>{draf.email=em.value.trim().toLowerCase();bt.innerHTML=vEmBantu()};
    bt.onclick=e=>{const b=e.target.closest("button");if(!b||!window.EmailCepat)return;
      draf.email=b.dataset.akhir?EmailCepat.lengkapi(draf.email,b.dataset.akhir):(EmailCepat.tebak(draf.email)||draf.email);em.value=draf.email;bt.innerHTML=vEmBantu();em.focus()};
    ef.onsubmit=G.bungkus($("eb"),async e=>{e.preventDefault();if(busy)return;draf.email=em.value.trim().toLowerCase();
      if(!emailSah(draf.email)){G.goyang(em);em.focus();return toast("Email belum benar. Contoh: rina.putri@gmail.com")}
      if(d&&!ambilNama())return;if(!d){draf.nama="";draf.panggilan="";draf.wa=""}
      busy=true;const b=$("eb");b.disabled=true;b.textContent="Mengirim kode…";
      try{if(d&&URL_REF){const who=await rpc("kk_ref_check",{p_code:URL_REF}).catch(()=>"?");if(!who)throw new Error("Kode teman "+URL_REF+" tidak ditemukan.")}
        await mintaKode();langkah="kode";render();toast("Kode sudah dikirim. Buka emailmu.","ok")}
      catch(err){toast(errMsg(err));G.goyang(ef)}finally{busy=false;if(b.isConnected){b.disabled=false;b.textContent="Kirim kode ke email"}}})}
  const kf=$("kf");if(kf){const kd=$("kd");setTimeout(()=>kd.focus(),50);detikKirimLagi();
    kd.oninput=()=>{kd.value=kd.value.replace(/\D/g,"").slice(0,10)};
    kf.onsubmit=G.bungkus($("kb"),async e=>{e.preventDefault();if(busy)return;const k=kd.value.replace(/\D/g,"");
      if(!/^\d{6,10}$/.test(k)){G.goyang(kd);kd.focus();return toast("Ketik kode angka dari email.")}
      busy=true;const b=$("kb");b.disabled=true;b.textContent="Memeriksa…";
      try{const {error}=await sb.auth.verifyOtp({email:draf.email,token:k,type:"email"});
        if(error)throw new Error(/expired|invalid|otp/i.test(error.message)?"Kode salah atau sudah kedaluwarsa. Periksa lagi, atau minta kode baru.":error.message);
        await selesaiMasuk(d)}
      catch(err){toast(errMsg(err));G.goyang(kf)}finally{busy=false;if(b.isConnected){b.disabled=false;b.textContent=d?"Masuk & tarik kartu":"Masuk ke kolam"}}});
    $("kirim-lagi").onclick=G.bungkus($("kirim-lagi"),async()=>{if(kirimLagi>Date.now())return;try{await mintaKode();toast("Kode baru sudah dikirim.","ok");detikKirimLagi()}catch(err){toast(errMsg(err))}});
    $("ganti-em").onclick=()=>{langkah="isi";render();const em=$("em");if(em)em.focus()}}
  const nf=$("nf");if(nf){nf.onsubmit=G.bungkus($("nb"),async e=>{e.preventDefault();if(busy||!ambilNama())return;busy=true;
      try{await selesaiMasuk(true)}catch(err){toast(errMsg(err))}finally{busy=false}});
    $("em-lain").onclick=async()=>{await sb.auth.signOut().catch(()=>{});draf.email="";draf.google=false;langkah="isi";render()}}}

/* Gabung tanpa sandi: HP membuat sandi acak panjang (tidak bisa ditebak, tidak disimpan); sesi login tersimpan di HP ini.
   Nomor HP unik di server, jadi daftar ganda ditolak. PIN dibuat belakangan (opsional) di tab Akun untuk masuk dari HP lain. */
function sandiAcak(){const b=new Uint8Array(24);crypto.getRandomValues(b);return btoa(String.fromCharCode(...b)).replace(/[+/=]/g,"x")}
const KPIN=ph=>"kolamkoi-tanpa-pin-"+ph;
function tandaiTanpaPin(ph){try{localStorage.setItem(KPIN(ph),"1")}catch(e){}}
const tanpaPin=()=>{try{return localStorage.getItem(KPIN(S._phone))==="1"}catch(e){return false}};
function bindAuth(){document.querySelectorAll("[data-m]").forEach(b=>b.onclick=()=>{authMode=b.dataset.m;langkah="isi";render();if(b.closest(".hero")){const f=$("af")||$("ef");if(f)f.scrollIntoView({block:"center"})}});
  document.querySelectorAll("[data-cara]").forEach(b=>b.onclick=()=>{cara=b.dataset.cara;langkah="isi";render();const f=$("af")||$("ef");if(f)f.scrollIntoView({block:"center"})});
  ikatGoogle("google","masuk");
  if(cara==="email")return bindEmail();
  $("af").onsubmit=G.bungkus($("ab"),async e=>{e.preventDefault();if(busy)return;const d=authMode==="daftar",p=normPhone($("hp").value),pin=d?sandiAcak():$("pin").value.trim();
    if(!p){G.goyang($("hp"));return toast("Nomor HP belum benar. Contoh: 0812 3456 7890")}if(!d&&!/^\d{6}$/.test(pin)){G.goyang($("pin"));return toast("PIN harus 6 angka.")}
    let nk="";
    let rf="";if(d){rf=($("rf")?$("rf").value:"").trim().toUpperCase();nk=$("nk").value.trim();if(!nk){G.goyang($("nk"));return toast("Isi nama panggilan.")}}
    busy=true;const ab=$("ab");ab.disabled=true;ab.textContent=d?"Bergabung…":"Masuk…";
    try{let res;
      if(d&&rf){const who=await rpc("kk_ref_check",{p_code:rf}).catch(e=>/function|schema cache/i.test(e.message||"")?"?":Promise.reject(e));if(!who)throw new Error("Kode teman "+rf+" tidak ditemukan. Periksa lagi, atau kosongkan.")}
      if(d){res=await sb.auth.signUp({email:mail(p),password:pin,options:{data:rf?{nickname:nk,ref:rf}:{nickname:nk}}});
        if(res.error){if(/already|registered|exists/i.test(res.error.message))throw new Error("Nomor ini sudah terdaftar. Pilih Masuk (pakai PIN), atau chat toko kalau belum punya PIN.");throw res.error}
        tandaiTanpaPin(p)
        if(!res.data.session)res=await sb.auth.signInWithPassword({email:mail(p),password:pin})}
      else res=await sb.auth.signInWithPassword({email:mail(p),password:pin});
      if(res.error){if(/invalid login|credentials/i.test(res.error.message))throw new Error("Nomor HP atau PIN salah.");if(/not confirmed/i.test(res.error.message))throw new Error("Akun belum aktif. Chat toko lewat WhatsApp, ya.");throw res.error}
      phone=p;const ok=await loadMe();if(!ok){await sb.auth.signOut();throw new Error("Akun ini bukan akun member.")}
      if(pulang())return;
      tab=tabAwal();if(!kodeTertunda())G.centang();if(d)toast("Selamat datang di Kolam Koi, "+nk+"!"+(S.ref.by?` Kamu diajak ${S.ref.by}.`:""));if(URL_REF)history.replaceState(null,"",location.pathname);render();setTimeout(klaimTertunda,0)}
    catch(err){toast(errMsg(err));G.goyang($("af"))}finally{busy=false;if(ab.isConnected){ab.disabled=false;ab.textContent=d?"Buat akun":"Masuk ke kolam"}}})}

/* ===== foto dari galeri ===== */
function pickImage(max,cb){const i=document.createElement("input");i.type="file";i.accept="image/*";i.onchange=()=>{const f=i.files[0];if(!f)return;const url=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);
    try{cb(c.toDataURL("image/jpeg",.78))}catch(e){toast("Foto tidak bisa dibaca. Coba foto lain.")}};im.onerror=()=>toast("Foto tidak bisa dibaca. Coba foto lain.");im.src=url};i.click()}
/* ===== skin kolam ===== */
const SKINS=[
 {id:"klasik",nm:"Kolam Klasik",how:"Gratis",ok:()=>true},
 {id:"foto",nm:"Kolam Fotoku",how:"Pakai foto dari galerimu",ok:()=>!!S.customBg,photo:true},
 {id:"teh",nm:"Kolam Teh Tarik",how:"Terbuka setelah 5 transaksi",ok:()=>S.trx>=5,prog:()=>`${Math.min(S.trx,5)}/5 transaksi`},
 {id:"lampion",nm:"Kolam Lampion Malam",how:"Terbuka setelah total belanja Rp300.000",ok:()=>S.spent>=300000,prog:()=>`${rp(Math.min(S.spent,300000))} / Rp300.000`},
 {id:"hujan",nm:"Kolam Hujan Samarinda",how:"Tukar 30 poin",cost:30},
 {id:"bintang",nm:"Kolam Malam Berbintang",how:"Tukar 60 poin",cost:60},
 {id:"mahakam",nm:"Kolam Senja Mahakam",how:"Terbuka setelah 20 transaksi",ok:()=>S.trx>=20,prog:()=>`${Math.min(S.trx,20)}/20 transaksi`}];
const unlocked=k=>k.cost?S.skinsBought.includes(k.id):k.ok();
function pondBG(id,W,H){const g=(a,b,c)=>`<defs><radialGradient id="wt" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="${a}"/><stop offset=".7" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#wt)"/>`;
  const rip=col=>Array.from({length:5},(_,i)=>`<ellipse class="rip" style="animation-delay:${i*.8}s" cx="${40+i*70}" cy="${40+(i*67)%170}" rx="30" ry="10" fill="none" stroke="${col}" stroke-width="1.5"/>`).join("");
  const daun=(x,y,r,a,col)=>{const p=t=>`${(r*Math.cos(t)).toFixed(1)} ${(r*Math.sin(t)).toFixed(1)}`,d=`M0 0L${p(.13)}A${r} ${r} 0 1 1 ${p(-.27)}Z`;return `<g transform="translate(${x} ${y})"><ellipse cx="4" cy="8" rx="${r}" ry="${r*.95}" fill="#02140d" opacity=".35"/><g transform="rotate(${a})"><path d="${d}" fill="${col}" stroke="#0b2c1f" stroke-width="1.600" stroke-linejoin="round"/><path d="${Array.from({length:12},(_,i)=>{const t=i*.524+.3;return `M0 0L${(r*.86*Math.cos(t)).toFixed(1)} ${(r*.86*Math.sin(t)).toFixed(1)}`}).join("")}" stroke="#d8f0c4" stroke-width="1" opacity=".4" fill="none" stroke-linecap="round"/><path d="M${p(.5)}A${r} ${r} 0 0 1 ${p(2.6)}" fill="none" stroke="#d8f0c4" stroke-width="1.500" opacity=".35" transform="scale(.93)"/></g></g>`};
  const bunga=(x,y,r,fl)=>`<g transform="translate(${x} ${y})" stroke="#8d3a4a" stroke-width=".7">${[[1,9,.34,fl],[.72,8,.3,"#fff1ee"],[.45,6,.24,"#ffffff"]].map(([k,n,w,f],m)=>Array.from({length:n},(_,i)=>`<path transform="rotate(${i*360/n+m*17})" d="M0 0C${-r*w} ${-r*k*.35} ${-r*w*.8} ${-r*k*.8} 0 ${-r*k}C${r*w*.8} ${-r*k*.8} ${r*w} ${-r*k*.35} 0 0Z" fill="${f}"/>`).join("")).join("")}<circle r="${r*.17}" fill="#e3b23c"/></g>`;
  const pads=(col,fl)=>daun(8,168,42,-35,col)+daun(50,200,17,150,col)+daun(338,30,40,140,col)+daun(292,14,17,60,col)+daun(350,226,24,-120,col)+bunga(24,160,18,fl)+bunga(330,24,14,fl);
  const dasar=(a,c2)=>Array.from({length:52},(_,i)=>{const x=(i*.618%1*W).toFixed(0),y=(i*.755%1*H).toFixed(0),r=7+(i*7)%15;return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r*.7}" transform="rotate(${(i*37)%180} ${x} ${y})" fill="${i%3?a:c2}" opacity="${.16+(i%4)*.05}"/>`}).join("");
  let b="",top="";
  if(id==="teh"){b=g("#d9a46a","#b9783f","#7a4a22")+rip("#fff1d6");top=`<circle cx="55" cy="200" r="34" fill="none" stroke="#f6efdf" stroke-width="8" opacity=".5"/><circle cx="310" cy="60" r="20" fill="#3a2414" opacity=".5"/><circle cx="290" cy="80" r="12" fill="#3a2414" opacity=".5"/>`}
  else if(id==="lampion"){b=g("#3a1c1c","#20100f","#0d0606")+rip("#ffcf6e");for(let i=0;i<5;i++){const x=30+i*75;top+=`<line x1="${x}" y1="0" x2="${x}" y2="${14+(i%2)*10}" stroke="#d9b25e"/><ellipse cx="${x}" cy="${30+(i%2)*10}" rx="13" ry="17" fill="#e23b2e"/><ellipse cx="${x}" cy="${30+(i%2)*10}" rx="13" ry="17" fill="#ffcf6e" opacity=".3"/>`;b+=`<ellipse cx="${x}" cy="${190+(i%3)*15}" rx="14" ry="5" fill="#ff8a3a" opacity=".25"/>`}}
  else if(id==="hujan"){b=g("#2f5a58","#1d3d3c","#0e2524")+rip("#cfeee8");for(let i=0;i<40;i++){const x=(i*47)%W,y=(i*89)%H;top+=`<line x1="${x}" y1="${y}" x2="${x-5}" y2="${y+14}" stroke="#cfeee8" stroke-width="1.5" opacity=".4"/>`}top+=pads("#2f7a4f","#cfe9ff")}
  else if(id==="bintang"){b=g("#1a2c52","#0f1d38","#060c1c");for(let i=0;i<45;i++)b+=`<circle cx="${(i*73)%W}" cy="${(i*131)%H}" r="${(i%3)*.6+.5}" fill="#fff" opacity="${.3+(i%4)*.15}"/>`;b+=`<circle cx="290" cy="60" r="26" fill="#f6efdf" opacity=".9"/><circle cx="300" cy="54" r="24" fill="#0f1d38"/>`+rip("#8fb0d8")}
  else if(id==="foto"&&S.customBg){b=`<image href="${esc(S.customBg)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/><rect width="${W}" height="${H}" fill="#06301f" opacity=".28"/>`+rip("#ffffff")}
  else if(id==="mahakam"){b=`<defs><linearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f29b4b"/><stop offset=".45" stop-color="#b5523a"/><stop offset="1" stop-color="#3a1f3a"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#wt)"/><circle cx="180" cy="70" r="34" fill="#ffd27a" opacity=".85"/>`;for(let i=0;i<6;i++)b+=`<rect x="${120+i*4-i*i}" y="${110+i*18}" width="${120-i*8+2*i*i}" height="3" fill="#ffd27a" opacity="${.5-i*.07}"/>`;top=`<path d="M0 30 L60 22 L120 30 L200 18 L260 28 L360 20 V0 H0Z" fill="#2a1430" opacity=".7"/>`}
  else{b=g("#2a8268","#125140","#082a20")+dasar("#0a3527","#4f9a80")+rip("#9fd8c2");top=pads("#3f8a4c","#f2b7c6")}
  return [b,top]}
const AURA={api:"#ff6a1f",listrik:"#7fe8ff",air:"#8fe3ff",batu:"#c9c2b4",bulan:"#e9eef8",matahari:"#ffc83d"};
/* ===== kolam animasi ===== */
let pondRAF=0;
function startPond(){cancelAnimationFrame(pondRAF);const svg=$("pond");if(!svg)return;
  if(!RINGAN.aktif)addEventListener("gerak-ringan",()=>{if(tab==="kolam"&&$("pond"))startPond()},{once:true});   // fps awal rendah -> kolam diulang dalam mode ringan
const W=360,H=250;
  const [bg,top]=pondBG(S.skin,W,H);
  const fishes=owned().map(([id])=>byId[id]).slice(0,13);
  /* koi kolam: 8 pose renang tiap jenis dibuat sekali (koi-jaring.js), lalu tiap bingkai cukup ditempel di <canvas> (ringan) */
  const DPR=Math.min(RINGAN.aktif?1:2,window.devicePixelRatio||1),POSE=RINGAN.aktif?4:8;
  const ramai=fishes.length>8?1.1:fishes.length>4?1.45:1.7,ukuranKoi=c=>(c.t==="UR"?42:c.t==="SR"?38:34)*ramai;   // panjang badan (satuan kolam 360x250)
  const glowMemo={},glow=col=>glowMemo[col]||(glowMemo[col]=(()=>{const g=document.createElement("canvas");g.width=g.height=64;const x=g.getContext("2d"),r=x.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,col);r.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=r;x.fillRect(0,0,64,64);return g})());
  // pose: 8 fase renang x 3 lengkung badan (belok kiri / lurus / kanan); dibuat saat pertama dibutuhkan
  const poseMemo={},pose=(v,L,k,b)=>{const key=v+"|"+L+"|"+k+"|"+b;return poseMemo[key]||(poseMemo[key]=Array.from({length:POSE},(_,i)=>kjGambar(v,L*k*DPR,i/POSE*(2*Math.PI/6),true,b*.8)))};
  const bayang=glow("rgba(0,10,5,.9)");
  const AV=S.avatar?`<g id="ava" style="cursor:grab"><defs><clipPath id="avc"><circle r="22"/></clipPath></defs><circle r="26" fill="#f6efdf"/><circle r="24.5" fill="none" stroke="#b58a3c" stroke-width="2"/><image href="${esc(S.avatar)}" x="-22" y="-22" width="44" height="44" clip-path="url(#avc)" preserveAspectRatio="xMidYMid slice"/></g>`:"";
  /* ringan: latar & hiasan atas di SVG diam terpisah (digambar sekali); SVG #pond hanya berisi koi & efek yang bergerak */
  svg.parentNode.querySelectorAll(".pond-lapis").forEach(e=>e.remove());
  const lapis=(isi,cls)=>{const e=document.createElementNS("http://www.w3.org/2000/svg","svg");e.setAttribute("viewBox",`0 0 ${W} ${H}`);e.setAttribute("class","pond-lapis "+cls);e.setAttribute("aria-hidden","true");e.innerHTML=isi;return e};
  svg.before(lapis(bg,"pond-bawah"));
  if(!RINGAN.aktif){const ka=document.createElement("div");ka.className="pond-lapis kaustik";ka.setAttribute("aria-hidden","true");ka.innerHTML="<i></i><i></i>";svg.before(ka)}   // cahaya air bergerak (GPU)
  svg.after(lapis(top+`<rect width="${W}" height="${H}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="6"/>`,"pond-atas"));
  svg.innerHTML=`<g id="fxl"></g>`+AV;
  const kanvas=document.createElement("canvas");kanvas.className="pond-lapis pond-ikan";svg.after(kanvas);kanvas.after(lapis(`<g id="fxa"></g>`,"pond-efek"));
  const wrap=svg.parentNode,cx2=kanvas.getContext("2d");let kk=1;
  const ukurKanvas=()=>{kk=wrap.clientWidth/W;kanvas.width=Math.round(W*kk*DPR);kanvas.height=Math.round(H*kk*DPR)};ukurKanvas();
  const fxl=document.getElementById("fxl"),fxa=document.getElementById("fxa"),NS="http://www.w3.org/2000/svg";let parts=[];
  /* efek di air sesuai elemen: api=bara naik, listrik=percik kilat, air=gelembung, batu=debu turun, bulan=kilau, matahari=lingkar cahaya, koi biasa=riak */
  /* partikel bentuk bebas untuk efek ketuk: d = path SVG di sekitar (0,0); o = {isi, garis, umur, g (gravitasi), putar, besar, skala} */
  const bentuk=(x,y,d,o)=>{if(parts.length>(RINGAN.aktif?60:170)||(RINGAN.aktif&&Math.random()<.45))return;const e=document.createElementNS(NS,"path");e.setAttribute("d",d);
    if(o.garis){e.setAttribute("fill","none");e.setAttribute("stroke",o.garis);e.setAttribute("stroke-width",o.tebal||1.4);e.setAttribute("stroke-linecap","round");e.setAttribute("stroke-linejoin","round");e.setAttribute("vector-effect","non-scaling-stroke")}else e.setAttribute("fill",o.isi||"#fff");
    fxa.append(e);const L=o.umur||50;parts.push({e,x,y,vx:o.vx||0,vy:o.vy||0,life:L,max:L,kind:"b",rot:o.rot!=null?o.rot:Math.random()*360,g:o.g||0,putar:o.putar||0,s0:(o.skala||1)*1.6,besar:(o.besar||0)*1.6,redup:o.redup!=null?o.redup:1})};
  const spawn=(x,y,col,kind,vx0,vy0,teks,atas)=>{if(parts.length>170)return;const tag=kind==="nama"?"text":kind==="heart"||kind==="zap"||kind==="kilau"?"path":kind==="riak"||kind==="sinar"||kind==="cincin"?"ellipse":"circle",e=document.createElementNS(NS,tag);
    if(kind==="nama"){e.textContent=teks;e.setAttribute("text-anchor","middle");e.setAttribute("font-family","Cinzel,serif");e.setAttribute("font-weight","700");e.setAttribute("font-size","11");e.setAttribute("paint-order","stroke");e.setAttribute("stroke","rgba(0,0,0,.55)");e.setAttribute("stroke-width","3")}
    if(kind==="heart")e.setAttribute("d","M0 3 C -6 -3, -3 -8, 0 -4 C 3 -8, 6 -3, 0 3Z");
    else if(kind==="zap")e.setAttribute("d","M-4 -5 L1 -1 L-2 0 L4 5");
    else if(kind==="kilau")e.setAttribute("d","M0 -4 L1 -1 L4 0 L1 1 L0 4 L-1 1 L-4 0 L-1 -1Z");
    else if(tag==="circle")e.setAttribute("r",kind==="bub"?2.5:kind==="debu"?1.4:kind==="tetes"?1.6:kind==="pelet"?1.8:1.8);
    const garis=kind==="bub"||kind==="zap"||kind==="riak"||kind==="sinar"||kind==="cincin";e.setAttribute("fill",garis?"none":col);if(garis){e.setAttribute("stroke",col);e.setAttribute("stroke-width",kind==="zap"||kind==="cincin"?"1.4":"1")}(atas||kind==="nama"||kind==="cincin"||kind==="tetes"?fxa:fxl).append(e);
    const L={heart:60,bub:45,spark:45,ember:50,zap:12,debu:70,kilau:40,sinar:40,riak:70,cincin:46,tetes:34,nama:70,pelet:120}[kind]||45;
    parts.push({e,x,y,vx:vx0!=null?vx0:(Math.random()-.5)*(kind==="heart"?1.4:kind==="ember"?.5:.4),vy:vy0!=null?vy0:kind==="heart"?-1-Math.random():kind==="bub"?-.5:kind==="ember"?-.5-Math.random()*.5:kind==="debu"||kind==="pelet"?.12:kind==="nama"?-.45:kind==="riak"||kind==="sinar"||kind==="zap"||kind==="cincin"?0:-.2-Math.random()*.4,life:L,max:L,kind,rot:Math.random()*360})};
  /* ketuk koi: koi melesat kabur, cincin air, cipratan, ledakan efek elemennya, namanya muncul. Ketuk air: riak + koi dekat datang (seperti diberi makan). */
  const warnaKoi=c=>c.el?AURA[c.el]:c.id==="tjap"?"#f6efdf":"#ffd9a8";
  const BTK={api:"M0 -9C4 -4 5 1 0 6C-5 1 -4 -4 0 -9Z",tetes:"M0 -5C3 -1 3 3 0 4C-3 3 -3 -1 0 -5Z",hati:"M0 3C-6 -3 -3 -8 0 -4C3 -8 6 -3 0 3Z",kelopak:"M0 -5C3 -3 3 3 0 5C-3 3 -3 -3 0 -5Z",
    bintang:"M0 -6L1.8 -1.9 6 -1.9 2.6 .7 3.7 5 0 2.4 -3.7 5 -2.6 .7 -6 -1.9 -1.8 -1.9Z",kilau:"M0 -5L1.2 -1.2 5 0 1.2 1.2 0 5 -1.2 1.2 -5 0 -1.2 -1.2Z",sabit:"M3 -6A6 6 0 1 0 3 6A4.5 4.5 0 1 1 3 -6Z",
    kerikil:"M-3 0a3 2.2 0 1 0 6 0a3 2.2 0 1 0 -6 0",retak:"M0 0L4 -3 7 1 11 -2 14 1",sinar:"M0 -4L0 -16",koin:"M-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0",yin:"M0 -5A5 5 0 0 1 0 5A2.5 2.5 0 0 1 0 0A2.5 2.5 0 0 0 0 -5Z",bulat:"M-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0"};
  const tebar=(x,y,d,n,o)=>{n=Math.round(n*(RINGAN.aktif?.8:1.8));for(let k=0;k<n;k++){const a=k/n*6.283+Math.random()*.3,v=(o.v||1.2)*(.6+Math.random()*.7);bentuk(x,y,d,Object.assign({},o,{vx:Math.cos(a)*v,vy:Math.sin(a)*v+(o.naik||0),rot:a*57.3+90}))}};
  const hujan=(d,n,o)=>{for(let k=0;k<n;k++)setTimeout(()=>bentuk(Math.random()*W,-8,d,Object.assign({vy:.6+Math.random()*.8,vx:(Math.random()-.5)*.5,umur:110,putar:(Math.random()-.5)*6},o)),k*45)};
  const kilat=(warna,cls)=>{const d=document.createElement("div");d.className="kilat-kolam "+(cls||"");d.style.setProperty("--k",warna);wrap.append(d);setTimeout(()=>d.remove(),1200)};
  const petir=(x,y,warna)=>{let px=x+(Math.random()-.5)*60,py=-10,d=`M${(px-x).toFixed(0)} ${(py-y).toFixed(0)}`;while(py<y-6){py+=14+Math.random()*10;px+=(x-px)*.35+(Math.random()-.5)*22;d+=` L${(px-x).toFixed(0)} ${(Math.min(py,y)-y).toFixed(0)}`}
    bentuk(x,y,d,{garis:warna,tebal:2.4,umur:16,rot:0});bentuk(x,y,d,{garis:"#ffffff",tebal:1,umur:16,rot:0})};
  const goyangKolam=()=>{wrap.classList.remove("gempa");void wrap.offsetWidth;wrap.classList.add("gempa")};
  const kejut=(x,y,warna)=>{for(let r=0;r<3;r++)setTimeout(()=>bentuk(x,y,BTK.bulat,{garis:r?warna:"#ffffff",tebal:3-r*.7,umur:30,skala:.4,besar:7+r*2,rot:0,redup:.8}),r*90)};   // gelombang kejut
  const LANGKA=(x,y,c)=>{spawn(x,y-36,"#fff1b8","nama",0,-.3,"✦ LANGKA ✦");const t=parts[parts.length-1];if(t&&t.kind==="nama"){t.e.setAttribute("font-size","19");t.max=t.life=95}
    kejut(x,y,warnaKoi(c));bentuk(x,y,BTK.bulat,{isi:"#ffffff",umur:9,skala:.6,besar:2.2,rot:0,redup:.7});try{navigator.vibrate&&navigator.vibrate([25,40,25,40,60])}catch(e){}};
  const EFEK={
    api:[(x,y)=>tebar(x,y,BTK.api,12,{isi:"#ff7a1f",naik:-1.2,v:.7,umur:46,besar:-.4}),
         (x,y)=>tebar(x,y,BTK.api,16,{isi:"#ffd23f",v:2,umur:36,skala:1.2,besar:-.6}),
         (x,y,c)=>{LANGKA(x,y,c);kilat("#ff6a1f");for(let r=0;r<3;r++)setTimeout(()=>tebar(x,y,BTK.api,20,{isi:r%2?"#ffd23f":"#ff3d0f",v:1.6+r*.9,umur:55,skala:1.4}),r*150);hujan(BTK.api,24,{isi:"#ff9a3c",vy:-1,umur:80})}],
    listrik:[(x,y)=>{for(let k=0;k<12;k++)spawn(x+(Math.random()-.5)*30,y+(Math.random()-.5)*30,"#7fe8ff","zap",0,0,null,true)},
         (x,y)=>{petir(x,y,"#7fe8ff");tebar(x,y,BTK.kilau,8,{isi:"#fff36b",v:1.4,umur:30})},
         (x,y,c)=>{LANGKA(x,y,c);kilat("#bff4ff","kedip");for(let k=0;k<5;k++)setTimeout(()=>petir(x+(Math.random()-.5)*120,y+(Math.random()-.5)*60,k%2?"#fff36b":"#7fe8ff"),k*120);tebar(x,y,BTK.kilau,24,{isi:"#fff36b",v:2.4,umur:45,besar:.6})}],
    air:[(x,y)=>{for(let k=0;k<14;k++)spawn(x+(Math.random()-.5)*24,y+(Math.random()-.5)*16,"#bff0ff","bub",(Math.random()-.5)*.6,-.4-Math.random()*.7,null,true)},
         (x,y)=>tebar(x,y,BTK.tetes,16,{isi:"#9be3ff",v:2,naik:-1.6,g:.1,umur:44}),
         (x,y,c)=>{LANGKA(x,y,c);kilat("#2e92d6");for(let r=0;r<4;r++)setTimeout(()=>spawn(x,y,"#e0f7ff","cincin"),r*120);for(let k=0;k<30;k++){const a=k*.42,v=.6+k*.06;bentuk(x,y,BTK.tetes,{isi:k%2?"#9be3ff":"#ffffff",vx:Math.cos(a)*v,vy:Math.sin(a)*v,umur:60,putar:8})}hujan(BTK.tetes,26,{isi:"#bfefff",vy:1.6})}],
    batu:[(x,y)=>tebar(x,y,BTK.kerikil,10,{isi:"#9a948a",v:1.8,naik:-1.8,g:.12,umur:46}),
         (x,y)=>tebar(x,y,BTK.retak,8,{garis:"#c9c2b4",tebal:1.6,v:.15,umur:50,besar:.6}),
         (x,y,c)=>{LANGKA(x,y,c);goyangKolam();kilat("#8f887c");tebar(x,y,BTK.retak,14,{garis:"#ece6da",tebal:2,v:.2,umur:70,besar:1.4});tebar(x,y,BTK.kerikil,26,{isi:"#b9b2a6",v:2.6,naik:-2,g:.12,umur:60})}],
    bulan:[(x,y)=>tebar(x,y,BTK.kilau,12,{isi:"#e9eef8",v:1,umur:50,putar:6}),
         (x,y)=>tebar(x,y,BTK.sabit,6,{isi:"#dfe6f5",v:1.1,umur:55,putar:4}),
         (x,y,c)=>{LANGKA(x,y,c);kilat("#1b2450","malam");hujan(BTK.bintang,34,{isi:"#fff7d6",vy:.15,vx:0,umur:120,putar:2});bentuk(x,y,BTK.sabit,{isi:"#fff4c8",umur:90,skala:1,besar:5,putar:1,redup:.6})}],
    matahari:[(x,y)=>tebar(x,y,BTK.sinar,12,{garis:"#ffd45c",tebal:2,v:.25,umur:36,besar:.8}),
         (x,y)=>{for(let r=0;r<3;r++)setTimeout(()=>spawn(x,y,"#ffd45c","sinar",0,0,null,true),r*120)},
         (x,y,c)=>{LANGKA(x,y,c);kilat("#ffc83d");tebar(x,y,BTK.sinar,36,{garis:"#fff2b0",tebal:2.4,v:.4,umur:50,besar:1.4});hujan(BTK.koin,22,{isi:"#f3c74b",garis:null,vy:1.4,putar:12})}],
    biasa:[(x,y)=>tebar(x,y,BTK.hati,8,{isi:"#ff8fa8",naik:-1,v:.8,umur:50}),
         (x,y)=>tebar(x,y,BTK.kelopak,12,{isi:"#ffc1d4",v:1.2,g:.03,umur:60,putar:5}),
         (x,y,c)=>{LANGKA(x,y,c);kilat("#ffd1e0");hujan(BTK.kelopak,40,{isi:"#ffb3c9",vy:.9});hujan(BTK.koin,14,{isi:"#f3c74b",vy:1.3,putar:10});tebar(x,y,BTK.hati,16,{isi:"#ff6f91",v:1.8,umur:55,besar:.6})}],
    tjap:[(x,y)=>{tebar(x,y,BTK.bulat,8,{isi:"#f6efdf",v:1.1,umur:45});tebar(x,y,BTK.yin,8,{isi:"#1d1b18",v:1.1,umur:45,putar:8})},
         (x,y)=>{tebar(x,y,BTK.kilau,10,{isi:"#ffffff",v:1.3,umur:40});tebar(x,y,BTK.kilau,10,{isi:"#1d1b18",v:.9,umur:40})},
         (x,y,c)=>{LANGKA(x,y,c);kilat("#f6efdf","yinyang");for(let k=0;k<24;k++){const a=k*.52,v=.5+k*.07;bentuk(x,y,k%2?BTK.yin:BTK.bulat,{isi:k%2?"#1d1b18":"#f6efdf",vx:Math.cos(a)*v,vy:Math.sin(a)*v,umur:70,putar:10})}}]};
  const efekKoi=(x,y,c)=>{const set=EFEK[c.el||(c.id==="tjap"?"tjap":"biasa")],r=Math.random(),i=r<.1?2:r<.55?0:1;set[i](x,y,c)};
  const ledak=(x,y,c)=>{for(let k=0;k<3;k++)setTimeout(()=>spawn(x,y,"rgba(255,255,255,.9)","cincin"),k*110);
    for(let k=0;k<10;k++){const a=k/10*6.283+Math.random()*.4,v=1.2+Math.random()*1.3;spawn(x,y,"#e6f6ff","tetes",Math.cos(a)*v,Math.sin(a)*v-1)}
    efekKoi(x,y,c);
    spawn(x,y-22,"#fff4d6","nama",0,null,c.nm)};
  const JEJAK={api:["ember",5],listrik:["zap",14],air:["bub",16],batu:["debu",12],bulan:["kilau",16],matahari:["sinar",34]};
  const st=fishes.map((c,i)=>({c,x:40+Math.random()*280,y:40+Math.random()*170,a:Math.random()*6.28,v:.3+Math.random()*.25,boost:0,next:60+Math.random()*200,fase:Math.random()*6.28,ph:Math.random(),tx:30+Math.random()*300,ty:30+Math.random()*190,t:0,off:i*7}));
  const getar=()=>{try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}};
  const ketukKoi=f=>{getar();ledak(f.x,f.y,f.c);
    f.boost=2.6;const lari=f.a+(Math.random()<.5?1:-1)*(1+Math.random());f.a=lari;f.tx=Math.max(30,Math.min(330,f.x+Math.cos(lari)*160));f.ty=Math.max(30,Math.min(220,f.y+Math.sin(lari)*160));f.t=0};
  wrap.addEventListener("pointerdown",e=>{if(e.target.closest&&e.target.closest("#ava"))return;const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*W,y=(e.clientY-r.top)/r.height*H;
    let dekat=null,jd=24;st.forEach(f=>{const d=Math.hypot(f.x-x,f.y-y);if(d<jd){jd=d;dekat=f}});if(dekat)return ketukKoi(dekat);
    spawn(x,y,"rgba(255,255,255,.85)","cincin");for(let k=0;k<5;k++)spawn(x+(Math.random()-.5)*10,y+(Math.random()-.5)*10,"#c99a52","pelet");
    st.forEach(f=>{if(Math.hypot(f.x-x,f.y-y)<150){f.tx=x+(Math.random()-.5)*16;f.ty=y+(Math.random()-.5)*16;f.t=0;f.boost=Math.max(f.boost,1)}})});
  const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;let tick=0;
  const av=document.getElementById("ava");let ap=S.avatarPos||{x:300,y:190},drag=null,bounce=0;
  if(av){const toSvg=e=>{const r=svg.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}};
    av.addEventListener("pointerdown",e=>{drag={moved:false};av.setPointerCapture(e.pointerId);e.preventDefault()});
    av.addEventListener("pointermove",e=>{if(!drag)return;const q=toSvg(e);ap={x:Math.max(26,Math.min(W-26,q.x)),y:Math.max(26,Math.min(H-26,q.y))};drag.moved=true});
    av.addEventListener("pointerup",()=>{if(drag&&!drag.moved){bounce=40;for(let k=0;k<6;k++)spawn(ap.x,ap.y-20,"#ff8fa8","heart")}else if(drag){S.avatarPos=ap;save()}drag=null})}
  let terakhir=0;
  const step=now=>{if(now&&now-terakhir<(RINGAN.aktif?48:30)){if(tab==="kolam"&&document.getElementById("pond"))pondRAF=requestAnimationFrame(step);return}terakhir=now||0;   // 30 fps cukup untuk kolam, separuh beban HP
    tick++;if(tick%60===1&&Math.abs(wrap.clientWidth/W-kk)>.01)ukurKanvas();cx2.setTransform(1,0,0,1,0,0);cx2.clearRect(0,0,kanvas.width,kanvas.height);const D=kk*DPR;st.forEach(f=>{
      if(--f.next<=0){f.boost=Math.max(f.boost,.9+Math.random()*.8);f.next=120+Math.random()*260}   // sesekali mengibas kuat lalu meluncur
      f.boost*=.975;const sp=f.v*(1+f.boost);if(!reduce)f.ph=(f.ph+.035*(1+f.boost*1.6))%1;   // pose renang: makin cepat saat melesat
      const dx=f.tx-f.x,dy=f.ty-f.y;if(Math.hypot(dx,dy)<20||++f.t>600){f.tx=30+Math.random()*300;f.ty=30+Math.random()*190;f.t=0}
      const sudut=v=>{while(v>Math.PI)v-=6.283;while(v<-Math.PI)v+=6.283;return v};
      // seperti ikan sungguhan: belok berkelok (acak halus), menjauhi tepi, kadang diam mengambang, badan melengkung saat belok
      f.wa=((f.wa||0)+(Math.random()-.5)*.06)*.97;
      let putar=sudut(Math.atan2(dy,dx)-f.a)*(.018+f.boost*.012)+f.wa*.025;
      const tepi=30;if(f.x<tepi||f.x>W-tepi||f.y<tepi||f.y>H-tepi)putar+=sudut(Math.atan2(H/2-f.y,W/2-f.x)-f.a)*.05;
      if(f.hover>0)f.hover--;else if(f.boost<.3&&Math.random()<.002)f.hover=70+Math.random()*90;
      const lambat=f.hover>0?.2+.8*Math.max(0,1-f.hover/20):1;
      f.a+=putar;f.lengkung=(f.lengkung||0)*.88+putar*.12;
      if(!reduce){f.x+=Math.cos(f.a)*sp*lambat;f.y+=Math.sin(f.a)*sp*lambat;f.x=Math.max(6,Math.min(W-6,f.x));f.y=Math.max(6,Math.min(H-6,f.y))}
      if(lambat<1)f.ph=(f.ph-.035*(1+f.boost*1.6)*(1-lambat)*.7+1)%1;   // saat mengambang, ekor mengibas pelan
      const liuk=reduce?0:Math.sin(tick*(.1+sp*.2)+f.fase)*(1.5+f.boost*3);
      let rot=f.a*57.3+liuk,sc=reduce?1:1+Math.sin(tick*.012+f.fase)*.05,oy=0;
      if(!reduce&&!RINGAN.aktif){const [jn,tiap]=f.c.el?JEJAK[f.c.el]:f.c.id==="tjap"?["kilau",20]:["riak",90];if((tick+f.off)%tiap===0){const ek=f.c.el?22:-4,tx=f.x-Math.cos(f.a)*ek,ty=f.y-Math.sin(f.a)*ek;spawn(tx+(jn==="zap"?(Math.random()-.5)*14:0),ty+(jn==="zap"?(Math.random()-.5)*14:0),f.c.el?AURA[f.c.el]:f.c.id==="tjap"?"#f6efdf":"#cfeee2",jn)}}
      cx2.setTransform(D*sc,0,0,D*sc,f.x*D,(f.y+oy)*D);
      if(f.c.el&&!RINGAN.aktif){const g=glow(AURA[f.c.el]),gw=ukuranKoi(f.c)*1.3;cx2.globalAlpha=.55;cx2.drawImage(g,-gw,-gw*.7,gw*2,gw*1.4);cx2.globalAlpha=1}
      const b=f.lengkung>.006?1:f.lengkung<-.006?-1:0;
      const gambar=(v,L,arah,ph,bb)=>{const pp=pose(v,L,kk,bb),im=pp[Math.floor(ph*POSE)%POSE],w=L*(bb?1.25:.95);cx2.save();cx2.rotate(arah);
        if(!RINGAN.aktif){cx2.globalAlpha=.28;cx2.drawImage(bayang,-L*.42+3,-L*.1+5,L*.84,L*1.2);cx2.globalAlpha=1}   // bayangan di dasar kolam
        cx2.drawImage(im,-w/2,-L*.56,w,L*1.62);cx2.restore()};
      if(f.c.id==="tjap"){   // Yin-Yang = dua koi (putih & hitam) saling mengejar melingkar
        const th=reduce?0:tick*.035;for(const [v,b] of [["yang",0],["yin",Math.PI]]){const a=th+b;cx2.save();cx2.translate(Math.cos(a)*15,Math.sin(a)*15);gambar(v,33,a+Math.PI,(f.ph+b/6.283)%1,-1);cx2.restore()}}
      else gambar(f.c.id,ukuranKoi(f.c),rot*Math.PI/180+Math.PI/2,f.ph,b)});
    if(av){let oy=Math.sin(tick/40)*3,sc=1;if(bounce>0){bounce--;oy-=Math.sin((40-bounce)/40*Math.PI)*16;sc=1+Math.sin((40-bounce)/40*Math.PI)*.15}av.setAttribute("transform",`translate(${ap.x.toFixed(1)} ${(ap.y+oy).toFixed(1)}) scale(${sc.toFixed(2)})`)}
    parts=parts.filter(q=>{q.life--;if(q.kind==="b"){q.vy+=q.g;q.x+=q.vx;q.y+=q.vy;q.rot+=q.putar;const p=1-q.life/q.max;
        q.e.setAttribute("transform",`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${q.rot.toFixed(0)}) scale(${(q.s0+p*q.besar).toFixed(2)})`);
        q.e.setAttribute("opacity",Math.min(1,(q.life/q.max)*2*q.redup).toFixed(2));if(q.life<=0){q.e.remove();return false}return true}
      if(q.kind==="tetes")q.vy+=.09;else if(q.kind==="pelet"||q.kind==="cincin"){q.vx*=.9}q.x+=q.vx;q.y+=q.vy;const p=1-q.life/q.max,X=q.x.toFixed(1),Y=q.y.toFixed(1);
      if(q.kind==="heart"||q.kind==="zap"||q.kind==="kilau")q.e.setAttribute("transform",`translate(${X} ${Y})${q.kind==="kilau"?` rotate(${(q.rot+p*90).toFixed(0)}) scale(${(.6+Math.sin(p*Math.PI)*.9).toFixed(2)})`:q.kind==="zap"?` rotate(${q.rot.toFixed(0)})`:""}`);
      else if(q.kind==="nama"){q.e.setAttribute("x",X);q.e.setAttribute("y",Y)}
      else if(q.kind==="riak"||q.kind==="sinar"||q.kind==="cincin"){const r=(q.kind==="sinar"?4:3)+p*(q.kind==="sinar"?20:q.kind==="cincin"?34:16);q.e.setAttribute("cx",X);q.e.setAttribute("cy",Y);q.e.setAttribute("rx",r.toFixed(1));q.e.setAttribute("ry",(r*(q.kind==="riak"||q.kind==="cincin"?.5:1)).toFixed(1))}
      else{q.e.setAttribute("cx",X);q.e.setAttribute("cy",Y)}
      q.e.setAttribute("opacity",(q.kind==="riak"?(1-p)*.5:q.kind==="cincin"?(1-p)*.8:q.kind==="nama"?Math.min(1,(1-p)*2.5):q.kind==="zap"?(q.life%4<2?1:.3):q.life/q.max).toFixed(2));if(q.kind==="pelet"&&st.some(f=>Math.hypot(f.x-q.x,f.y-q.y)<8))q.life=0;if(q.life<=0){q.e.remove();return false}return true});
    if(tab==="kolam"&&document.getElementById("pond"))pondRAF=requestAnimationFrame(step)};step();
  const setBg=()=>pickImage(900,d=>{S.customBg=d;S.skin="foto";try{save();render()}catch(e){toast("Foto terlalu besar untuk disimpan.")}});
  const setAv=()=>pickImage(200,d=>{S.avatar=d;save();render();toast("Ikonmu sekarang mengapung di kolam. Geser untuk memindahkan.")});
  $("hb")&&($("hb").onclick=loadHist);
  $("pbg")&&($("pbg").onclick=setBg);$("pav")&&($("pav").onclick=setAv);
  $("pdel")&&($("pdel").onclick=()=>{delete S.avatar;delete S.avatarPos;save();render()});
  document.querySelectorAll("[data-skin]").forEach(b=>b.onclick=()=>{const k=SKINS.find(x=>x.id===b.dataset.skin);if(k.photo&&!S.customBg)return setBg();if(!unlocked(k))return toast(k.cost?`Tukar di tab Tukar (${k.cost} poin).`:k.how+" · "+k.prog());S.skin=k.id;save();render()})}

function vClosed(){return top()+`<section class="k-kecil"><div class="k-adegan" aria-hidden="true"></div><div class="k-isi"><h2>Segera dibuka</h2><p>Kolam Koi sedang disiapkan. Tanggal bukanya kami kabari di Instagram <b>@tokoteh.tjapduakoi</b>.</p><a href="../">Kembali ke halaman utama</a></div></section>`}
/* Poles 22 Des: kartu masuk berurutan + ikon tab melompat, hanya saat tab benar-benar diganti (bukan saat data diperbarui). Mati di mode ringan & reduced-motion (CSS). */
let tabTerakhir=null,tGerak=0;
function gerakTab(){if(tab===tabTerakhir)return;const awal=tabTerakhir===null;tabTerakhir=tab;if(awal||RINGAN.aktif)return;
  const a=$("app");a.classList.remove("masuk");document.body.classList.remove("ganti-tab");void a.offsetWidth;a.classList.add("masuk");document.body.classList.add("ganti-tab");
  clearTimeout(tGerak);tGerak=setTimeout(()=>{a.classList.remove("masuk");document.body.classList.remove("ganti-tab")},700)}
function render(){nav();if(!sb){$("app").innerHTML=vClosed();return}
  if(!S&&gagalMuat){$("app").innerHTML=vGagalMuat();$("ulang-muat").onclick=e=>G.sibuk(e.currentTarget,async()=>{await masukAwal(true);render();await klaimTertunda()});return}
  if(!S&&tab==="game"&&window.RakGame){$("app").innerHTML=vGameTamu();$("tamu-daftar").onclick=()=>{tab="tarik";authMode="daftar";render();scrollTo(0,0)};airHero();return}
  if(!S){$("app").innerHTML=vAuth();bindAuth();airHero();return}
  const v={game:vGame,foto:vFoto,tarik:vTarik,kolam:vKolam,tukar:vTukar,peringkat:vPeringkat,akun:vAkun}[tab]();$("app").innerHTML=v;gerakTab();
  ({game:bindGame,foto:bindFoto,tarik:bindTarik,tukar:bindTukar,peringkat:bindPeringkat,akun:bindAkun,kolam:startPond}[tab]||(()=>{}))();ikatDompet();airHero()}

/* Sesi tersimpan -> muat data member. Gagal (sinyal lemah/putus): tampil kartu "Coba lagi", bukan layar masuk. */
let gagalMuat=null;
async function masukAwal(ulang){gagalMuat=null;
  try{const {data}=await sb.auth.getSession();const em=data.session&&data.session.user.email||"";
    if(em.endsWith("@member.tjapduakoi.id")){phone=em.split("@")[0];await loadMe()}
    else if(em){phone=em;if(!await loadMe()){draf.email=em;cara="email";langkah="nama";authMode="daftar"}}}
  catch(e){gagalMuat=errMsg(e);if(ulang)toast("Masih belum tersambung. Coba lagi sebentar.")}}
addEventListener("online",()=>{const u=$("ulang-muat");if(u)u.click()}); // sinyal kembali: kolam dimuat sendiri
function vGagalMuat(){return top()+`<section class="k-kecil k-putus"><div class="k-adegan" aria-hidden="true"></div><div class="k-isi" role="status"><h2>Kolam belum termuat</h2><p>${esc(gagalMuat)}</p><p><b>Kartu dan poinmu aman.</b></p><button type="button" id="ulang-muat">Muat ulang kolam</button></div></section>`}
async function boot(){
  if(window.TiketMain&&TiketMain.dariTautan()){tab="game";authMode="daftar"}
  simpanKodeUrl();if(kodeTertunda()&&!URL_REF)authMode="daftar"; // scan struk: kemungkinan besar belum member
  if(!CFG.supabaseUrl||!CFG.supabaseKey||!window.supabase){render();return}
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"kolamkoi-auth",detectSessionInUrl:false},...(window.Gerak?{global:{fetch:Gerak.fetchBatas(20000)}}:{})}); // batas waktu jaringan: "Sinyal lemah, coba lagi."
  $("app").innerHTML=G.pemuat?G.pemuat("Membuka kolam…"):`<p class="muted" style="text-align:center;padding:40px 0">Membuka kolam…</p>`;
  await loadRules();
  await masukAwal();const hg=MG&&MG.hasil;
  if(hg){MG.hasil=null;try{await hasilGoogle(hg)}catch(e){toast(errMsg(e))}}else if(S&&MG)MG.asal(); // sudah masuk: tidak perlu diantar ke mana pun
  render();await klaimTertunda();
  // Tombol Back HP: kembali ke tab sebelumnya, bukan keluar. Saat kartu sedang dibuka, Back diabaikan.
  addEventListener("popstate",e=>{if(!S)return;if(document.querySelector(".reveal:not(.keluar)")){history.pushState({tab},"");return}
    const k=(e.state&&e.state.tab)||"tarik";if(!TABS.some(([x])=>x===k))return;tab=k;sel={};render()});
  addEventListener("offline",()=>toast("Sinyal putus. Kartu dan poinmu aman, coba lagi saat online."));addEventListener("online",()=>toast("Online lagi."));
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&S&&!busy&&!document.querySelector(".reveal:not(.keluar)"))loadMe().then(()=>{if(tab!=="kolam")render()}).catch(()=>{})})}
boot();
})();
