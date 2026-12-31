/* Stiker tamu (pemilik 29 Des 2026: "stiker yah pas diakhir bisa di pasang"). Satu daftar {id,x,y,z,r}: x,y = titik tengah (0..1 lembar), z = lebar dibanding sisi pendek, r = radian.
   Dipakai cetakan, unduhan, GIF, dan Struk Hidup dengan rumus yang sama. Gambarnya dibuat RANCANGAN/koi/booth-alur-lengkap/stiker/stiker.py (8 x 4 petak). */
(function(g){
const URUT=["kacamata","kumis","mahkota","telinga","bibir","hati","bintang","petir","bunga","hadeh","sah","gas","catur","mahjong","zaitun","pesawat","jangkar","kaset","demam","tv","prangko","mikrofon","hoaks","pigura","kartuas","gelas","lampion","dompet","ombak","teriak","otw","libur"],UMUM=URUT.slice(0,12),PETAK=300;
const TEMA={kar:["kartuas","lampion"],kop:["gelas","lampion"],kon:["mikrofon","teriak"],pes:["pesawat","otw"],kap:["jangkar","ombak"],kor:["hoaks","prangko"],kas:["kaset","mikrofon"],res:["demam","gelas"],mus:["pigura","zaitun"],kal:["libur","otw"],luk:["pigura","teriak"],pos:["prangko","pesawat"],jen:["gelas","kaset"],tv:["tv","hoaks"],kam:["lampion","gelas"],klh:["dompet","teriak"],kdk:["kartuas","dompet"],dek:["prangko","kaset"],srt:["otw","libur"],cat:["catur","otw"],mah:["mahjong","lampion"],oli:["zaitun","pigura"],adm:["pigura","zaitun"],omb:["ombak","jangkar"],ter:["teriak","demam"],ins:["demam","teriak"],rap:["hoaks","otw"],ber:["otw","pesawat"],ban:["libur","demam"],gru:["hoaks","otw"],pas:["lampion","dompet"],mej:["gelas","dompet"],kep:["pigura","lampion"]};
const NAMA={kacamata:["Kacamata","Sunglasses"],kumis:["Kumis","Moustache"],mahkota:["Mahkota","Crown"],telinga:["Kucing","Cat"],bibir:["Bibir","Lips"],hati:["Hati","Heart"],bintang:["Bintang","Star"],petir:["Petir","Lightning"],bunga:["Bunga","Flower"],hadeh:["Hadeh","Hadeh"],sah:["Sah","Sah"],gas:["Gasss","Gasss"],catur:["Kuda catur","Chess knight"],mahjong:["Mahjong","Mahjong"],zaitun:["Daun zaitun","Laurel"],pesawat:["Pesawat","Plane"],jangkar:["Jangkar","Anchor"],kaset:["Kaset","Cassette"],demam:["Demam","Fever"],tv:["TV","TV"],prangko:["Prangko","Stamp"],mikrofon:["Mikrofon","Microphone"],hoaks:["Koran hoaks","Fake news"],pigura:["Pigura","Picture frame"],kartuas:["Kartu as","Ace"],gelas:["Teh tarik","Teh tarik"],lampion:["Lampion","Lantern"],dompet:["Dompet kosong","Empty wallet"],ombak:["Ombak","Wave"],teriak:["Teriak","Scream"],otw:["OTW","On my way"],libur:["Libur","Day off"]};
const untuk=j=>[...new Set([...(TEMA[String(j||"").replace(/\d$/,"")]||[]),...UMUM])];
const alas=m=>Math.min(m.w,m.h),setengah=(m,s)=>s.z*alas(m)*.62; // setengah sudut-ke-sudut: aman walau diputar
const jarak=(m,s,q)=>Math.hypot(Math.max(q.x-s.x*m.w,0,s.x*m.w-q.x-q.s),Math.max(q.y-s.y*m.h,0,s.y*m.h-q.y-q.s));
/* QR harus selalu terbaca: stiker yang menyentuhnya digeser ke tempat kosong terdekat, dikecilkan bila perlu, dan tidak digambar bila tetap tidak muat. */
function jepit(m,s){const Q=[].concat(m.qr||[]).map(q=>{if(!q.r)return q;const l=q.s*(Math.abs(Math.sin(q.r))+Math.abs(Math.cos(q.r))-1)/2;return{x:q.x-l,y:q.y-l,s:q.s+2*l}}); /* QR miring: kotak pembungkusnya */s=Object.assign({},s,{x:Math.min(1,Math.max(0,s.x)),y:Math.min(1,Math.max(0,s.y))});
  for(;;){const j=setengah(m,s),bebas=c=>c.x>=0&&c.x<=1&&c.y>=0&&c.y<=1&&Q.every(q=>jarak(m,c,q)>=j-.01);if(bebas(s))return s;
    const X=s.x*m.w,Y=s.y*m.h,calon=Q.flatMap(q=>[[q.x-j,Y],[q.x+q.s+j,Y],[X,q.y-j],[X,q.y+q.s+j],...Q.flatMap(p=>[[q.x-j,p.y-j],[q.x-j,p.y+p.s+j],[q.x+q.s+j,p.y-j],[q.x+q.s+j,p.y+p.s+j]])]).map(([x,y])=>Object.assign({},s,{x:x/m.w,y:y/m.h})).filter(bebas).sort((a,b)=>Math.hypot(a.x*m.w-X,a.y*m.h-Y)-Math.hypot(b.x*m.w-X,b.y*m.h-Y));
    if(calon.length)return calon[0];if(s.z<.1)return null;s=Object.assign({},s,{z:s.z*.85})}}
const G={};let janji=null;
const muat=()=>janji||(janji=Promise.all(["w","c"].map(n=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{G[n]=i;ok()};i.onerror=()=>no(new Error("Gambar stiker gagal dimuat"));i.src=`aset/stiker-${n}.webp?v=1`}))).catch(e=>{janji=null;throw e}));
/* m = tata letak {w,h,qr} dari daftar.json; kanvas sudah berskala lembar. */
function gambar(x,m,daftar,cetak){const im=G[cetak?"c":"w"];if(!im)return;for(const a of daftar||[]){const s=jepit(m,a),k=URUT.indexOf(a.id);if(!s||k<0)continue;const w=s.z*alas(m);
  x.save();x.translate(s.x*m.w,s.y*m.h);x.rotate(s.r);x.imageSmoothingQuality="high";x.drawImage(im,k%8*PETAK,(k>>3)*PETAK,PETAK,PETAK,-w/2,-w/2,w,w);x.restore()}}
const petak=id=>{const k=URUT.indexOf(id);return `background-position:${k%8/7*100}% ${(k>>3)/3*100}%`};
/* Penyunting: satu jari menggeser, dua jari atau gagang sudut membesarkan dan memutar. Papan ketik: panah, + -, [ ], Delete. */
const KECIL=.12,BESAR=.95;
function sunting({lapis,m,daftar,maks,kata,ubah}){let pilih=-1,jari=new Map(),awal=null;
  const rapi=s=>{s.z=Math.min(BESAR,Math.max(KECIL,s.z));s.x=Math.min(1,Math.max(0,s.x));s.y=Math.min(1,Math.max(0,s.y))},taruh=(e,s)=>{e.style.left=s.x*100+"%";e.style.top=s.y*100+"%";e.style.width=s.z*alas(m)/m.w*100+"%";e.style.setProperty("--r",s.r+"rad")};
  const selesai=i=>{const s=daftar[i];if(!s)return;const b=jepit(m,s);if(b)Object.assign(s,b);else daftar.splice(i,1);lukis();ubah()};
  function lukis(){lapis.replaceChildren(...daftar.map((s,i)=>{const e=document.createElement("div");e.className="tempel"+(i===pilih?" on":"");e.dataset.i=i;e.tabIndex=0;e.setAttribute("role","group");e.setAttribute("aria-label",NAMA[s.id][kata.en?1:0]);
      e.innerHTML=`<span class="gbr" style="${petak(s.id)}"></span>${i===pilih?`<button type="button" class="buang" aria-label="${kata.buang}">×</button><span class="gagang" aria-hidden="true"></span>`:""}`;taruh(e,s);return e}))}
  const titik=e=>{const k=lapis.getBoundingClientRect();return{x:(e.clientX-k.left)/k.width*m.w,y:(e.clientY-k.top)/k.height*m.h}};
  const mulai=cara=>{const s=daftar[pilih],p=[...jari.values()];awal={cara,s:Object.assign({},s),p:p.map(q=>Object.assign({},q))}};
  lapis.onpointerdown=e=>{const t=e.target.closest(".tempel");if(e.target.closest(".buang")){daftar.splice(pilih,1);pilih=-1;jari.clear();awal=null;lukis();return ubah()}
    if(!t&&!(jari.size&&pilih>=0)){if(pilih>=0){pilih=-1;lukis()}return}
    e.preventDefault();const gagang=!!e.target.closest(".gagang");if(!jari.size&&+t.dataset.i!==pilih){pilih=+t.dataset.i;lukis()}
    jari.set(e.pointerId,titik(e));try{lapis.setPointerCapture(e.pointerId)}catch(_){}mulai(jari.size>1?"cubit":gagang?"gagang":"geser")};
  lapis.onpointermove=e=>{if(!jari.has(e.pointerId)||!awal||!daftar[pilih])return;jari.set(e.pointerId,titik(e));const s=daftar[pilih],a=awal,p=[...jari.values()],el=lapis.children[pilih];
    if(a.cara==="cubit"&&p.length>1){const d=q=>({x:q[1].x-q[0].x,y:q[1].y-q[0].y}),n=d(p),l=d(a.p);s.z=a.s.z*Math.hypot(n.x,n.y)/(Math.hypot(l.x,l.y)||1);s.r=a.s.r+Math.atan2(n.y,n.x)-Math.atan2(l.y,l.x);s.x=a.s.x+((p[0].x+p[1].x)-(a.p[0].x+a.p[1].x))/2/m.w;s.y=a.s.y+((p[0].y+p[1].y)-(a.p[0].y+a.p[1].y))/2/m.h}
    else if(a.cara==="gagang"){const c={x:a.s.x*m.w,y:a.s.y*m.h},v=q=>({x:q.x-c.x,y:q.y-c.y}),n=v(p[0]),l=v(a.p[0]);s.z=a.s.z*Math.hypot(n.x,n.y)/(Math.hypot(l.x,l.y)||1);s.r=a.s.r+Math.atan2(n.y,n.x)-Math.atan2(l.y,l.x)}
    else{s.x=a.s.x+(p[0].x-a.p[0].x)/m.w;s.y=a.s.y+(p[0].y-a.p[0].y)/m.h}
    rapi(s);if(el)taruh(el,s)};
  lapis.onpointerup=lapis.onpointercancel=e=>{if(!jari.delete(e.pointerId))return;if(jari.size)return mulai("geser");awal=null;selesai(pilih)};
  lapis.onkeydown=e=>{const t=e.target.closest(".tempel");if(!t)return;const i=+t.dataset.i,s=daftar[i],k=e.key,g=.02;if(k==="Delete"||k==="Backspace"){daftar.splice(i,1);pilih=-1;lukis();return ubah()}
    const a={ArrowLeft:["x",-g],ArrowRight:["x",g],ArrowUp:["y",-g*m.w/m.h],ArrowDown:["y",g*m.w/m.h],"+":["z",.04],"=":["z",.04],"-":["z",-.04],"[":["r",-.12],"]":["r",.12]}[k];if(!a)return;e.preventDefault();s[a[0]]+=a[1];rapi(s);pilih=i;selesai(i);const f=lapis.children[i];if(f)f.focus()};
  lukis();
  return{tambah(id,x,y){if(daftar.length>=maks)return false;const n=daftar.length;daftar.push({id,x,y,z:.42,r:(n%2?1:-1)*.09});pilih=n;selesai(n);return true},lukis}}
g.BoothStiker={URUT,TEMA,NAMA,untuk,setengah,jepit,muat,gambar,petak,sunting};
if(typeof module!=="undefined"&&module.exports)module.exports=g.BoothStiker;
})(typeof window!=="undefined"?window:globalThis);
