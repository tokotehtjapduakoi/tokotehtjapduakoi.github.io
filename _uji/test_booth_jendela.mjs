// Jendela Tangan: urutan sudut, kunci tahan diam, tarik jari, dan titik badan yang tidak yakin.
import test from "node:test";import assert from "node:assert/strict";import {createRequire} from "node:module";
const J=createRequire(import.meta.url)("../booth/jendela/jendela.js");
const Q=[{x:.2,y:.2},{x:.6,y:.25},{x:.62,y:.6},{x:.18,y:.55}],geser=(q,d)=>q.map(p=>({x:p.x+d,y:p.y}));
test("urutan sudut selalu kiri atas searah jarum jam, dari urutan apa pun",()=>{
  for(const o of[[0,1,2,3],[2,0,3,1],[3,2,1,0],[1,3,0,2]])assert.deepEqual(J.urut(o.map(i=>Q[i])),Q)});
test("terkunci setelah diam, tidak mengunci dua kali di tempat yang sama, lalu bisa bikin lagi setelah pindah",()=>{
  const p=J.penahan();let n=0;for(let t=0;t<=4000;t+=50)if(p.langkah(Q,t).kunci)n++;assert.equal(n,1);
  for(let t=4050;t<=7000;t+=50)if(p.langkah(geser(Q,.3),t).kunci)n++;assert.equal(n,2)});
test("tangan yang terus bergerak tidak pernah mengunci",()=>{const p=J.penahan();for(let t=0;t<6000;t+=50)assert.equal(p.langkah(geser(Q,.12*Math.sin(t/300)),t).kunci,false)});
test("tangan hilang = hitungan diulang; jendela terlalu kecil diabaikan",()=>{const p=J.penahan();for(let t=0;t<1300;t+=50)p.langkah(Q,t);p.langkah(null,1300);assert.equal(p.langkah(Q,1600).kunci,false);
  assert.equal(p.langkah(Q.map(q=>({x:q.x*.1,y:q.y*.1})),1700).q,null);assert.equal(J.dariTarik({x:.5,y:.5},{x:.52,y:.51},0),null)});
test("tarik jari dari arah mana pun jadi jendela yang sama",()=>assert.deepEqual(J.dariTarik({x:.7,y:.8},{x:.2,y:.3},0),J.dariTarik({x:.2,y:.3},{x:.7,y:.8},0)));
test("titik badan: tangan tak terlihat ditolak, cermin dibalik",()=>{const b=Array.from({length:33},()=>({x:.5,y:.5,visibility:.9}));Object.assign(b[15],{x:.7,y:.6});Object.assign(b[19],{x:.68,y:.5});Object.assign(b[21],{x:.66,y:.58});Object.assign(b[16],{x:.3,y:.6});Object.assign(b[20],{x:.32,y:.5});Object.assign(b[22],{x:.34,y:.58});
  const q=J.dariBadan(b,true);assert.equal(q.length,4);assert.ok(q[0].x<q[1].x&&q[0].y<q[3].y);b[20].visibility=.1;assert.equal(J.dariBadan(b,true),null);assert.equal(J.dariBadan(null),null)});
