// Halaman coba Jendela Tangan: 3 foto -> struk Kopitiam 98. Tanpa akun, tanpa kirim data: semua gambar tetap di perangkat ini.
const J=BoothJendela,K=BoothKamera,SB=StrukBingkai,app=document.getElementById("app"),$=i=>document.getElementById(i),tunda=ms=>new Promise(r=>setTimeout(r,ms));
const FW=1280,FH=960,S={layar:"mulai",foto:[],hasil:[],ke:0,arah:"v",banyak:2,foto3:true,filter:"campur",jendela:[],isi:[],sibuk:false,sesi:0};
const jumlah=()=>S.foto3?3:1;
let pelacak=null,janji=null,cadangan=false,alat="",pernahTangan=false,siapSejak=0;
const TANGAN={runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.4,minHandPresenceConfidence:.4,minTrackingConfidence:.4};
const siapkanPelacak=(urutan=["GPU","CPU"])=>janji||(janji=(async()=>{const V=await import("./mesin/vision_bundle.mjs"),files={wasmLoaderPath:new URL("mesin/vision_wasm_internal.js",import.meta.url).href,wasmBinaryPath:new URL("mesin/vision_wasm_internal.wasm",import.meta.url).href};
  for(const delegate of urutan)try{const sisi=[];for(let n=0;n<2;n++){const m=await V.HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL("mesin/hand_landmarker.task",import.meta.url).href,delegate},...TANGAN}),c=J.kanvas(256,256);c.getContext("2d").fillRect(0,0,256,256);m.detectForVideo(c,performance.now());sisi.push({m,c,i:0})} // pemanasan: deteksi pertama bisa beberapa detik, jadi dilakukan selagi pemuat tampil
      pelacak=sisi;alat=delegate;siapSejak=performance.now();return}catch(e){console.warn(delegate,e)}
  cadangan=true})().catch(e=>{console.warn(e);cadangan=true})); // pelacak gagal: tarik jari di layar tetap jalan
const koi=`<svg class="langkah" viewBox="0 0 64 40" aria-hidden="true" shape-rendering="crispEdges">`;
const L1=koi+`<path d="M6 34V16h5V8h4v12h9v14zM58 34V16h-5V8h-4v12h-9v14z" fill="#F2B632" stroke="#1B1410" stroke-width="2"/></svg>`,L2=koi+`<path d="M15 6h34v24H15z" fill="#fff" stroke="#1B1410" stroke-width="2"/><path d="M15 6h34v6H15z" fill="#C4281F"/><path d="M4 36V20h8v16zM60 36V20h-8v16z" fill="#F2B632" stroke="#1B1410" stroke-width="2"/></svg>`,L3=koi+`<path d="M6 4h52v32H6z" fill="#0E4D32" stroke="#1B1410" stroke-width="2"/><path d="M32 9h20v16H32z" fill="#fff" stroke="#1B1410" stroke-width="2"/><path d="M39 13h6v6h-6zM36 19h12v6H36zM16 17h7v7h-7zM12 24h15v12H12z" fill="#F2B632"/></svg>`;
// Jendela Tangan fitur berbayar (pemilik 26 Des 2026): halaman coba tidak memberi hasil bersih dan tidak punya tombol simpan.
function capContoh(c){const x=c.getContext("2d"),tegak=c.height>c.width,s=Math.min(c.width,c.height),n=Math.max(1,Math.round(Math.max(c.width,c.height)/s));x.save();x.setTransform(1,0,0,1,0,0);x.textAlign="center";x.textBaseline="middle";x.font=`700 ${s*.22}px Oswald,sans-serif`;x.fillStyle="rgba(196,40,31,.62)";x.strokeStyle="rgba(255,253,244,.8)";x.lineWidth=s*.012;x.lineJoin="round";for(let i=0;i<n;i++){const k=(i+.5)/n;x.save();x.translate(c.width*(tegak?.5:k),c.height*(tegak?k:.5));x.rotate(-.35);x.strokeText("CONTOH",0,0);x.fillText("CONTOH",0,0);x.restore()}x.restore()}
const kotak=n=>{const b=n<4?1:2,a=Math.ceil(n/b),w=n<4?12:9,t=n<4?18:13;return`<svg viewBox="0 0 64 40" aria-hidden="true" shape-rendering="crispEdges"><path d="M3 3h58v34H3z" fill="#0E4D32" stroke="#1B1410" stroke-width="2"/>${Array.from({length:n},(_,i)=>{const r=Math.floor(i/a),m=r?n-a:a,X=Math.round(32-(m*(w+4)-4)/2+(i-r*a)*(w+4)),Y=b<2?11:6+r*16;return`<path d="M${X} ${Y}h${w}v${t}h-${w}z" fill="#F2B632" stroke="#1B1410" stroke-width="2"/><path d="M${X} ${Y}h${w}v4h-${w}z" fill="#C4281F"/>`}).join("")}</svg>`};
const FILTER=[["jendela","Tanpa filter"],["koran","Koran"],["uang","Uang"],["saset","Saset"],["campur","Campur"]];
const pilihan=(judul,data,isi,kini)=>`<fieldset><legend>${judul}</legend><div class="pilih">${isi.map(([v,t,g])=>`<button type="button" data-${data}="${v}" aria-pressed="${String(v)===String(kini)}">${g||""}<span>${t}</span></button>`).join("")}</div></fieldset>`;
const pasang=(data,ubah)=>document.querySelectorAll(`[data-${data}]`).forEach(b=>b.onclick=()=>{ubah(b.dataset[data]);document.querySelectorAll(`[data-${data}]`).forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
const jendelaUI=(judul,isi,k="")=>`<section class="w ${k}"><h1>${judul}</h1><div class="isi">${isi}</div></section>`;
function ke(l){S.layar=l;S.sesi++;TAMPIL[l]()}
const TAMPIL={
mulai(){K.tutup();app.innerHTML=jendelaUI("Jendela Tangan",`<ol class="tiga"><li>${L1}<b>Angkat dua tangan</b><span>Telapak menghadap kamera.</span></li><li>${L2}<b>Bentuk jendela, lalu cubit</b><span>Tempelkan jempol dan telunjuk kalian untuk mengunci.</span></li><li>${L3}<b>Foto bergantian</b><span>Pertama di luar, lalu masuk ke tiap jendela.</span></li></ol>
<div class="tujuh">${pilihan("Mau berapa jendela?","banyak",[1,2,3,4,5,6,7].map(n=>[n,n,kotak(n)]),S.banyak)}</div><fieldset><legend>Mau berapa foto?</legend><div class="dua"><button type="button" data-foto="1" aria-pressed="${!S.foto3}">1 foto besar</button><button type="button" data-foto="3" aria-pressed="${S.foto3}">3 foto dalam 1 frame</button></div></fieldset><fieldset id="bentuk"><legend>Bentuk struknya</legend><div class="dua"><button type="button" data-arah="v" aria-pressed="${S.arah==="v"}">Memanjang ke bawah</button><button type="button" data-arah="h" aria-pressed="${S.arah==="h"}">Memanjang ke samping</button></div></fieldset><button type="button" class="utama" id="mulai">Buka kamera</button>`,"buka");
  document.querySelectorAll("[data-arah]").forEach(b=>b.onclick=()=>{S.arah=b.dataset.arah;document.querySelectorAll("[data-arah]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
  pasang("banyak",v=>S.banyak=+v);const ket=()=>$("bentuk").disabled=!S.foto3;ket();pasang("foto",v=>{S.foto3=v==="3";ket()});
  $("mulai").onclick=()=>{S.hasil=[];S.ke=0;ke("kamera")}},
async kamera(){const sesi=S.sesi;S.jendela=[];S.isi=[];S.sibuk=false;
  app.innerHTML=`<section class="w kam"><h1><span id="jdl">Foto ${S.ke+1} dari ${jumlah()}</span></h1><div class="badan"><div class="layar"><video id="vid" playsinline muted></video><canvas id="cv" width="${FW}" height="${FH}" aria-label="Kamera. Tarik jari di sini untuk membuat jendela."></canvas><div id="hitung" aria-hidden="true"></div><div id="muat"><i></i><p>Teh sedang ditarik, sebentar ya</p></div></div><div class="samping"><p class="sudah" id="sudah"></p>${pilihan("Isi jendela berikutnya","filter",FILTER.map(([v,t])=>[v,t,`<canvas data-contoh="${v}" width="96" height="72" aria-hidden="true"></canvas>`]),S.filter)}</div></div>
<p class="kata" id="kata" role="status" aria-live="polite"></p><div class="tombol"><button type="button" id="balik">Kembali</button><button type="button" id="hapus" disabled>Hapus jendela</button><button type="button" class="utama" id="jepret">Foto sekarang</button></div></section>`;
  const v=$("vid"),x=$("cv").getContext("2d"),tahan=J.penahan();let tarik=null,sentuh=null,terakhir=-1,mulai=0,hidup=null,tangan=[],lagi=0;
  const hidupkan=()=>sesi===S.sesi&&v.isConnected,kata=s=>{const k=$("kata");if(k&&k.textContent!==s)k.textContent=s};
  $("balik").onclick=()=>{if(!S.sibuk)ke(S.hasil.filter(Boolean).length===jumlah()?"jadi":"mulai")};$("hapus").onclick=()=>{S.jendela.pop();tahan.ulang();segar()};
  const segar=()=>{$("hapus").disabled=!S.jendela.length||S.sibuk;$("jepret").disabled=S.sibuk;$("balik").disabled=S.sibuk;$("jepret").textContent=S.jendela.length?"Foto sekarang":"Foto tanpa jendela";$("sudah").textContent=`Jendela ${S.jendela.length} dari ${S.banyak}`;document.querySelectorAll("[data-filter]").forEach(b=>b.disabled=S.sibuk)};segar();pasang("filter",v=>S.filter=v);
  try{await K.buka(v,"user");if(!hidupkan()){if(S.layar!=="kamera")K.tutup();return}await K.lebarkan(true)}catch(e){if(hidupkan())galat("Kamera belum bisa dibuka. Izinkan kamera di pengaturan browser, lalu coba lagi.");return}
  siapkanPelacak().then(()=>{if(hidupkan())$("muat").hidden=true});
  const bingkai=()=>{const w=v.videoWidth,h=v.videoHeight,r=Math.max(FW/w,FH/h),sw=FW/r,sh=FH/r;return{sx:(w-sw)/2,sy:(h-sh)/2,sw,sh,w,h}};
  const potret=()=>{const c=J.kanvas(FW,FH),y=c.getContext("2d"),b=bingkai();y.translate(FW,0);y.scale(-1,1);y.drawImage(v,b.sx,b.sy,b.sw,b.sh,0,0,FW,FH);return c};
  // Satu sisi gambar, hasilnya dalam 0..1 dari yang dilihat tamu (sudah dicermin). Tidak ketemu: bingkai berikutnya pakai potongan lain.
  const cari=(s,n,b)=>{const q=J.potong(s.i,n,b.sw,b.sh),c=s.c,p=Math.round(Math.min(640,q.w));if(c.width!==p)c.width=c.height=p;c.getContext("2d").drawImage(v,b.sx+q.x,b.sy+q.y,q.w,q.h,0,0,p,p);
    const T=s.m.detectForVideo(c,performance.now()).landmarks;if(!T.length)s.i=(s.i+1)%J.POTONG.length;return T.map(T=>T.map(r=>({x:1-(q.x+r.x*q.w)/b.sw,y:(q.y+r.y*q.h)/b.sh})))};
  const efekBaru=()=>S.filter==="campur"?J.EFEK[(S.ke*S.banyak+S.jendela.length)%J.EFEK.length]:S.filter;
  // Tombol filter memperlihatkan muka tamu sendiri; satu tombol per giliran supaya gambar kamera tetap lancar.
  let giliran=0,contohPada=0;const contoh=t=>{if(t-contohPada<350)return;contohPada=t;const L=document.querySelectorAll("[data-contoh]"),k=L[giliran++%L.length];if(!k)return;const b=bingkai(),a=J.kanvas(96,72),y=a.getContext("2d");y.translate(96,0);y.scale(-1,1);y.drawImage(v,b.sx,b.sy,b.sw,b.sh,0,0,96,72);const z=k.getContext("2d");if(k.dataset.contoh!=="campur")return z.drawImage(J.olah(a,k.dataset.contoh,96,72),0,0);J.EFEK.forEach((e,i)=>z.drawImage(J.olah(a,e,96,72),i*24,0,24,72,i*24,0,24,72))};
  const tambah=q=>{if(S.jendela.length>=S.banyak||S.sibuk)return;S.jendela.push({q,efek:efekBaru()});segar();if(S.jendela.length===S.banyak)foto()};
  const titik=e=>{const r=$("cv").getBoundingClientRect();return{x:(e.clientX-r.x)/r.width,y:(e.clientY-r.y)/r.height}},c=$("cv");
  c.onpointerdown=e=>{if(S.sibuk||S.jendela.length>=S.banyak)return;tarik=titik(e);c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(tarik)sentuh=J.dariTarik(tarik,titik(e),S.jendela.length)};c.onpointerup=c.onpointercancel=()=>{const q=sentuh;tarik=sentuh=null;if(q)tambah(q)};
  async function hitung(n){for(let i=n;i>0;i--){if(!hidupkan())return false;$("hitung").textContent=i;$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");await tunda(1000)}if(!hidupkan())return false;$("hitung").textContent="";return true}
  async function kilat(){const k=$("cv").parentElement;k.classList.add("kilat");await tunda(160);k.classList.remove("kilat")}
  async function foto(){if(S.sibuk||!v.videoWidth)return;S.sibuk=true;S.aktif=-1;S.latar=null;S.isi=[];segar();
    kata(S.jendela.length?"Foto pertama di luar jendela dulu ya.":"Siap ya!");if(!await hitung(S.jendela.length?4:3))return;S.latar=potret();await kilat();
    for(let i=0;i<S.jendela.length;i++){S.aktif=i;kata(`Sekarang masuk ke jendela ${i+1}. Paskan muka kalian di dalamnya.`);if(!await hitung(S.banyak>3?3:4))return;S.isi[i]=J.olah(potret(),S.jendela[i].efek,FW,FH);await kilat()}
    S.aktif=-1;const jadi=J.kanvas(FW,FH),y=jadi.getContext("2d");y.drawImage(S.latar,0,0);S.jendela.forEach((j,i)=>J.lukis(y,FW,FH,j,S.isi[i]));S.hasil[S.ke]=jadi;kata("Dapat!");hidup=jadi;await tunda(1500);if(!hidupkan())return;
    let n=0;while(S.hasil[n])n++;if(n<jumlah()){S.ke=n;ke("kamera")}else ke("jadi")}
  $("jepret").onclick=foto;mulai=performance.now();
  (function putar(t){if(!hidupkan())return;requestAnimationFrame(putar);if(!v.videoWidth)return;
    if(hidup){x.drawImage(hidup,0,0);return}
    const b=bingkai();if(S.latar&&S.sibuk)x.drawImage(S.latar,0,0);else{x.save();x.translate(FW,0);x.scale(-1,1);x.drawImage(v,b.sx,b.sy,b.sw,b.sh,0,0,FW,FH);x.restore()}
    // latar sudah difoto: gambar langsung hanya tampil di dalam jendela yang sedang diisi
    S.jendela.forEach((j,i)=>{let isi=S.isi[i]||null;if(i===S.aktif&&!isi){if(!S.kini||t-S.kini.t>70||S.kini.i!==i)S.kini={i,t,c:J.olah(potret(),j.efek,640,480)};isi=S.kini.c}J.lukis(x,FW,FH,j,isi,{aktif:i===S.aktif})});
    if(S.sibuk)return;contoh(t);if(S.jendela.length>=S.banyak)return;
    if(sentuh){J.lukis(x,FW,FH,{q:sentuh,efek:efekBaru()},null,{sudut:1});return}
    if(pelacak&&v.currentTime!==terakhir&&t>=lagi){terakhir=v.currentTime;const t0=performance.now();let H=[[],[]];try{H=pelacak.map((s,n)=>cari(s,n,b))}catch(e){console.warn(e);pelacak=null;cadangan=true}
      lagi=t+Math.min(120,(performance.now()-t0)*1.6); // perangkat lambat: beri jeda supaya gambar kamera tetap lancar
      tangan=J.satukan(...H);if(tangan.length)pernahTangan=true;
      S.lacak=tahan.langkah(J.dariTangan(tangan),t,J.bukaan(tangan));if(S.lacak.kunci){const q=S.lacak.q;S.lacak=null;tambah(q);return}}
    // GPU sebagian iPad/HP bisa jalan tanpa galat tapi tidak pernah menemukan tangan: sekali saja, pindah ke CPU.
    if(alat==="GPU"&&!pernahTangan&&t-Math.max(mulai,siapSejak)>8000){const L=pelacak;pelacak=null;alat="";janji=null;siapkanPelacak(["CPU"]).then(()=>{try{L&&L.forEach(s=>s.m.close())}catch(_){}})}
    if(S.lacak&&S.lacak.q)J.lukis(x,FW,FH,{q:S.lacak.q,efek:efekBaru()},null,{sudut:1,maju:S.lacak.maju});
    for(const T of tangan)for(const i of[4,8]){x.beginPath();x.arc(T[i].x*FW,T[i].y*FH,15,0,7);x.fillStyle="#F2B632";x.fill();x.lineWidth=5;x.strokeStyle="#1B1410";x.stroke()} // tanda: ujung jari sudah terbaca
    kata(S.lacak&&S.lacak.q?"Pas? Cubit jempol dan telunjuk untuk mengunci":cadangan?"Tarik jari di layar untuk bikin jendela":tangan.length===1?"Satu tangan sudah kelihatan. Angkat satu lagi.":tangan.length>1&&!S.jendela.length?"Jauhkan kedua tangan sampai jadi kotak":S.jendela.length?"Bikin satu jendela lagi, atau tekan Foto sekarang":siapSejak&&t-Math.max(mulai,siapSejak)>12000&&!pernahTangan?"Tangannya belum kelihatan. Coba di tempat yang lebih terang, atau tarik jari di layar.":"Angkat dua tangan, bentuk kotak dengan jempol dan telunjuk")
  })(performance.now())},
async jadi(){K.tutup();app.innerHTML=jendelaUI(jumlah()>1?"Struk kalian":"Foto kalian",`<div class="susun ${jumlah()>1?S.arah:"h satu"}"><div class="lihat" id="lihat"></div><div class="sisi"><p>Kurang suka satu foto? Ketuk untuk mengulang.</p><div class="mini" id="mini"></div><button type="button" class="utama" id="lagi">Main lagi</button></div></div>`,"akhir");
  S.hasil.forEach((c,i)=>{const b=document.createElement("button");b.type="button";b.setAttribute("aria-label","Ulangi foto "+(i+1));const k=J.kanvas(320,240);k.getContext("2d").drawImage(c,0,0,320,240);b.append(k,Object.assign(document.createElement("span"),{textContent:"Ulangi foto "+(i+1)}));b.onclick=()=>{S.hasil[i]=null;S.ke=i;ke("kamera")};$("mini").append(b)});
  $("lagi").onclick=()=>ke("mulai");
  if(jumlah()<2){const c=J.kanvas(FW,FH);c.getContext("2d").drawImage(S.hasil[0],0,0);capContoh(c);c.setAttribute("role","img");c.setAttribute("aria-label",`Satu foto berisi ${S.banyak} jendela`);$("lihat").append(c);return}
  try{await SB.pakai("jen",S.arah,80);S.struk=SB.rangkai({struk:{jenis:"jen",arah:S.arah,mm:80,benih:String(Date.now())},shots:S.hasil,waktu:new Date(),lang:"id"},(x,o,a,s,i)=>{const c=o.shots[i],r=Math.max(s.w/c.width,s.h/c.height),w=s.w/r,h=s.h/r;x.drawImage(c,(c.width-w)/2,(c.height-h)/2,w,h,s.x,s.y,s.w,s.h)},J.kanvas);capContoh(S.struk);S.struk.setAttribute("role","img");S.struk.setAttribute("aria-label","Struk Kopitiam 98 berisi tiga foto");if(!$("lihat"))return;$("lihat").append(S.struk)}
  catch(e){console.error(e);return galat("Bingkai struknya gagal dimuat. Fotonya masih ada, coba lagi.","jadi")}}};
function galat(s,balik="kamera"){K.tutup();S.sesi++;S.layar="galat";app.innerHTML=jendelaUI("Sebentar",`<p class="besar" role="alert"></p><button type="button" class="utama" id="coba">Coba lagi</button>`,"buka");app.querySelector("[role=alert]").textContent=s;$("coba").onclick=()=>ke(balik)}
window.CobaJendela={S,ke,get pelacak(){return pelacak},get alat(){return alat},get cadangan(){return cadangan}};
SB.muatDaftar().catch(()=>{});ke("mulai");
