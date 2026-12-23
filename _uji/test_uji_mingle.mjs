import test from "node:test";import assert from "node:assert/strict";import {createRequire} from "node:module";
const M=createRequire(import.meta.url)("../booth/uji-mingle/sambung.js");
test("kunci ruang: hanya 32 huruf hex",()=>{assert.ok(M.kunciSah(M.acak(16)));for(const k of ["","abc","g".repeat(32),"a".repeat(33),null,"../"+"a".repeat(29)])assert.equal(M.kunciSah(k),false)});
test("selisih jam memakai jawaban tercepat, yang lambat diabaikan",()=>{const j=M.buatJam();assert.equal(j.siap,false);j.catat(1000,6010,1020);j.catat(2000,7400,2500);assert.equal(j.keSini(6000),1000);j.catat(5000,4000,4000);assert.equal(j.keSini(6000),1000)});
test("ukur telat: kedip dipasangkan ke perubahan warna sesudahnya, yang hilang tidak dihitung",()=>{
  const k=[{putih:true,t:1000},{putih:false,t:1700},{putih:true,t:2400}];assert.deepEqual(M.cocokkan(k,[{putih:false,t:500},{putih:true,t:1120},{putih:false,t:1830},{putih:true,t:2510}]),[120,130,110]);
  assert.deepEqual(M.cocokkan(k,[{putih:true,t:1120}]),[120]);assert.equal(M.median([130,110,120]),120);assert.equal(M.median([]),null)});
test("foto disusun utuh; ukuran tidak wajar atau kelebihan ditolak",()=>{const dapat=[],r=M.buatPerakit((m,b)=>dapat.push([m.id,b.length]));
  r.terima(new ArrayBuffer(5));r.terima(JSON.stringify({id:"a",ukuran:10}));r.terima(new ArrayBuffer(6));r.terima(new ArrayBuffer(4));assert.deepEqual(dapat,[["a",2]]);
  r.terima(JSON.stringify({id:"b",ukuran:10}));r.terima(new ArrayBuffer(6));r.terima(JSON.stringify({id:"b",ukuran:4}));r.terima(new ArrayBuffer(4));assert.deepEqual(dapat[1],["b",1]); // putus lalu dikirim ulang
  r.terima(JSON.stringify({id:"c",ukuran:M.MAKS+1}));r.terima(new ArrayBuffer(4));r.terima(JSON.stringify({id:"d",ukuran:3}));r.terima(new ArrayBuffer(4));r.terima("bukan json");assert.equal(dapat.length,2)});
test("lebar kamera: 0,5x hanya kalau kameranya memang bisa",()=>{const u={label:"Back Ultra Wide Camera"},d=[{label:"Front Camera"},{label:"Back Camera"},u];
  assert.deepEqual(M.lensa({min:.5,max:10},u),{cara:"zoom",lebar:.5,standar:1,angka:true});assert.equal(M.lensa({min:1,max:10},u).cara,"alat");assert.equal(M.lensa(null,u).angka,true);
  assert.deepEqual(M.lensa({min:1,max:4},null),{cara:"zoom",lebar:1,standar:1.5,angka:false});assert.equal(M.lensa(null,null),null);assert.equal(M.lensa({min:1,max:1},null),null);
  assert.equal(M.cariUltra(d,"environment"),u);assert.equal(M.cariUltra(d,"user"),null);assert.equal(M.cariUltra([{label:"Kamera Ultra Lebar Depan"}],"environment"),null)});
test("jalur dibaca dari bentuk laporan Chrome maupun Safari; bagian yang hilang tidak menggagalkan sisanya",()=>{
  const l={id:"l",type:"local-candidate",candidateType:"host"},q={id:"q",type:"remote-candidate",candidateType:"prflx"},v={id:"v",type:"outbound-rtp",kind:"video",frameWidth:960,frameHeight:720,framesPerSecond:30};
  const pas={id:"p",type:"candidate-pair",state:"succeeded",nominated:true,localCandidateId:"l",remoteCandidateId:"q"};
  assert.deepEqual(M.bacaJalur([l,q,pas,v]),{langsung:true,lebar:960,tinggi:720,fps:30});
  assert.equal(M.bacaJalur([l,q,{...pas,state:"in-progress",nominated:false},{id:"t",type:"transport",selectedCandidatePairId:"p"}]).langsung,true);
  assert.equal(M.bacaJalur([{...l,candidateType:"srflx"},q,pas]).langsung,false);assert.deepEqual(M.bacaJalur([v]),{langsung:null,lebar:960,tinggi:720,fps:30})});
