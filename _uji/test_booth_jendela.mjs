// Jendela Tangan: urutan sudut, kunci tahan diam, tarik jari, dan titik badan yang tidak yakin.
import test from "node:test";import assert from "node:assert/strict";import {createRequire} from "node:module";import {readFileSync} from "node:fs";
const J=createRequire(import.meta.url)("../booth/jendela/jendela.js");
const Q=[{x:.2,y:.2},{x:.6,y:.25},{x:.62,y:.6},{x:.18,y:.55}],geser=(q,d)=>q.map(p=>({x:p.x+d,y:p.y}));
test("urutan sudut selalu kiri atas searah jarum jam, dari urutan apa pun",()=>{
  for(const o of[[0,1,2,3],[2,0,3,1],[3,2,1,0],[1,3,0,2]])assert.deepEqual(J.urut(o.map(i=>Q[i])),Q)});
test("terkunci setelah diam, tidak mengunci dua kali di tempat yang sama, lalu bisa bikin lagi setelah pindah",()=>{
  const p=J.penahan();let n=0;for(let t=0;t<=4000;t+=50)if(p.langkah(Q,t).kunci)n++;assert.equal(n,1);
  for(let t=4050;t<=7000;t+=50)if(p.langkah(geser(Q,.3),t).kunci)n++;assert.equal(n,2)});
test("tangan yang terus bergerak tidak pernah mengunci",()=>{const p=J.penahan();for(let t=0;t<6000;t+=50)assert.equal(p.langkah(geser(Q,.12*Math.sin(t/300)),t).kunci,false)});
test("tangan hilang lama = hitungan diulang; jendela terlalu kecil diabaikan",()=>{const p=J.penahan();for(let t=0;t<1300;t+=50)p.langkah(Q,t);p.langkah(null,1300);p.langkah(null,2000);assert.equal(p.langkah(Q,2050).kunci,false);
  assert.equal(p.langkah(Q.map(q=>({x:q.x*.1,y:q.y*.1})),2700).q,null);assert.equal(J.dariTarik({x:.5,y:.5},{x:.52,y:.51},0),null)});
test("tarik jari dari arah mana pun jadi jendela yang sama",()=>assert.deepEqual(J.dariTarik({x:.7,y:.8},{x:.2,y:.3},0),J.dariTarik({x:.2,y:.3},{x:.7,y:.8},0)));
// Satu tangan 21 titik: hanya ujung jempol (4), telunjuk (8), pergelangan (0), dan pangkal jari tengah (9) yang dipakai.
const tangan=(jempol,telunjuk,pangkal)=>{const t=Array.from({length:21},()=>({...pangkal}));t[0]={x:pangkal.x,y:pangkal.y+.1};t[9]={x:pangkal.x,y:pangkal.y-.05};t[4]=jempol;t[8]=telunjuk;return t};
const KIRI=tangan({x:.25,y:.7},{x:.25,y:.3},{x:.15,y:.55}),KANAN=tangan({x:.7,y:.7},{x:.7,y:.3},{x:.8,y:.55});
test("dua tangan: empat ujung jari jadi empat sudut, badan tidak perlu terlihat",()=>{const q=J.dariTangan([KIRI,KANAN]);assert.deepEqual(q,[{x:.25,y:.3},{x:.7,y:.3},{x:.7,y:.7},{x:.25,y:.7}]);assert.deepEqual(J.dariTangan([KANAN,KIRI]),q)});
test("satu tangan atau tidak ada tangan: belum ada jendela",()=>{assert.equal(J.dariTangan([KIRI]),null);assert.equal(J.dariTangan([]),null);assert.equal(J.dariTangan(null),null)});
// Bingkai terbuka, lalu kedua tangan mencubit: jempol dan telunjuk bertemu di tengah dalam 300 ms.
const cubitan=k=>[tangan({x:.25,y:.7-.2*k},{x:.25,y:.3+.2*k},{x:.15,y:.55}),tangan({x:.7,y:.7-.2*k},{x:.7,y:.3+.2*k},{x:.8,y:.55})],LEBAR=[{x:.25,y:.3},{x:.7,y:.3},{x:.7,y:.7},{x:.25,y:.7}];
const main=(p,T,t)=>p.langkah(J.dariTangan(T),t,J.bukaan(T));
test("cubit dua tangan langsung mengunci bentuk sebelum jari menutup, sekali saja walau tetap dicubit",()=>{const p=J.penahan();let K=[];for(let t=0;t<=2200;t+=50){const r=main(p,cubitan(Math.min(1,Math.max(0,(t-800)/300))),t);if(r.kunci)K.push([t,r.q]);else if(!K.length&&r.q)r.q.forEach((q,i)=>assert.ok(Math.hypot(q.x-LEBAR[i].x,q.y-LEBAR[i].y)<.03,`jendela di layar ikut mengecil pada ${t} ms`))}
  assert.equal(K.length,1);assert.ok(K[0][0]<=1250,"terkunci pada "+K[0][0]);K[0][1].forEach((q,i)=>assert.ok(Math.hypot(q.x-LEBAR[i].x,q.y-LEBAR[i].y)<.02,JSON.stringify(q)))});
test("satu tangan saja yang mencubit, atau tangan memang dijepit sejak awal: tidak mengunci",()=>{for(const T of[k=>[cubitan(k)[0],cubitan(0)[1]],()=>cubitan(1)]){const p=J.penahan();for(let t=0;t<=1800;t+=50)assert.equal(main(p,T(Math.min(1,Math.max(0,(t-800)/300))),t).kunci,false)}});
test("sudah terkunci karena ditahan, lalu mencubit di tempat yang sama: tidak jadi dua jendela",()=>{const p=J.penahan();let n=0;for(let t=0;t<=3600;t+=50)if(main(p,cubitan(Math.min(1,Math.max(0,(t-J.TAHAN-100)/300))),t).kunci)n++;assert.equal(n,1)});
test("cubit lalu buka lagi di tempat lain: jendela kedua",()=>{const p=J.penahan(),pindah=T=>T.map(t=>t.map(q=>({x:q.x,y:q.y+.2})));let n=0;for(let t=0;t<=4000;t+=50){const k=u=>Math.min(1,Math.max(0,(u-800)/300)),T=t<2000?cubitan(k(t)):pindah(cubitan(k(t-2000)));if(main(p,T,t).kunci)n++}assert.equal(n,2)});
test("tanpa filter: foto tidak diubah sama sekali; tiap pilihan filter dikenal",()=>{assert.ok(J.EFEK.includes("jendela"));assert.match(J.olah.toString(),/jenis==="jendela"\)\{x\.drawImage\(src,0,0,w,h\);return c\}/);assert.doesNotMatch(J.olah.toString(),/x\.filter=/)});
test("ujung jari sedikit di luar gambar ditarik ke tepi, tidak membuang jendela",()=>{const q=J.dariTangan([tangan({x:-.04,y:.8},{x:-.02,y:.2},{x:.05,y:.5}),KANAN]);assert.ok(q.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))});
test("tangan hilang sekejap (300 ms): hitungan jalan terus",()=>{const p=J.penahan();let n=0;for(let t=0;t<=J.TAHAN-200;t+=50)p.langkah(t>=500&&t<800?null:Q,t);for(let t=J.TAHAN-150;t<=J.TAHAN+400;t+=50)if(p.langkah(Q,t).kunci)n++;assert.equal(n,1)});
test("gemetar wajar tetap mengunci",()=>{const p=J.penahan();let n=0;for(let t=0;t<=3300;t+=50)if(p.langkah(Q.map((q,i)=>({x:q.x+.018*Math.sin(t/40+i),y:q.y+.018*Math.cos(t/55+i)})),t).kunci)n++;assert.equal(n,1)});
test("jendela miring 45 derajat: urutan sudut yang bertukar tidak mengulang hitungan",()=>{const p=J.penahan();let n=0;for(let t=0;t<=3300;t+=50){const e=.004*(t/50%2?1:-1);if(p.langkah(J.urut([{x:.5+e,y:.2},{x:.8,y:.5+e},{x:.5-e,y:.8},{x:.2,y:.5-e}]),t).kunci)n++}assert.equal(n,1)});
test("tangan yang sama terlihat dari potongan kiri dan kanan dihitung satu; dua tangan di satu sisi tetap dua",()=>{const sama=KIRI.map(p=>({x:p.x+.01,y:p.y}));assert.equal(J.satukan([KIRI],[sama]).length,1);assert.equal(J.satukan([KIRI],[KANAN]).length,2);assert.equal(J.satukan([KIRI,KANAN],[]).length,2);assert.equal(J.satukan([],[]).length,0);assert.equal(J.satukan([KIRI,sama],[KANAN]).length,2)});
test("potongan cari: semua di dalam gambar, kiri dan kanan berpasangan, dan tengah tercakup keduanya",()=>{for(const [w,h] of[[1280,960],[960,960],[720,960]])for(let i=0;i<J.POTONG.length;i++){const a=J.potong(i,0,w,h),b=J.potong(i,1,w,h);for(const q of[a,b])assert.ok(q.x>=0&&q.y>=0&&q.x+q.w<=w+1e-6&&q.y+q.h<=h+1e-6&&q.w>0&&q.h>0);assert.ok(Math.abs(a.x-(w-b.x-b.w))<1e-6);assert.equal(a.y,b.y)}});
test("fitur berbayar: halaman coba memberi cap CONTOH dan tidak punya jalan menyimpan gambar",()=>{const c=readFileSync(new URL("../booth/jendela/coba.js",import.meta.url),"utf8");assert.match(c,/capContoh\(S\.struk\);S\.struk\.setAttribute/);assert.doesNotMatch(c,/\.download|toBlob|toDataURL|id="simpan"/)});
test("jendela nyambung diisi dari foto belakang dan tidak minta jepretan sendiri",()=>{const c=readFileSync(new URL("../booth/jendela/coba.js",import.meta.url),"utf8");assert.match(c,/if\(j\.nyambung\)S\.isi\[i\]=J\.olah\(S\.latar,j\.efek/);assert.match(c,/if\(S\.jendela\[i\]\.nyambung\)continue/)});
