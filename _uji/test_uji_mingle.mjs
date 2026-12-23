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
