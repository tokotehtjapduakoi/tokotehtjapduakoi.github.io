import {test} from "node:test";import assert from "node:assert/strict";import {createRequire} from "node:module";
const {arahan,nilaiLensa,sisiKamera}=createRequire(import.meta.url)("../selfie/selfie.js");
const f=(x,y,w=.2,h=.2)=>({x,y,w,h}),k=(...a)=>arahan(...a).kode;
test("arah dari sudut pandang pemakai (kamera menghadapnya)",()=>{
  assert.equal(k([],1),"cari");assert.equal(k([f(.4,.35)],1),"pas");
  assert.equal(k([f(.05,.35)],1),"kanan");assert.equal(k([f(.75,.35)],1),"kiri");
  assert.equal(k([f(.4,0)],1),"naik");assert.equal(k([f(.4,.78)],1),"turun");
});
test("rombongan: tunggu semua, jangan memotong tepi",()=>{
  assert.equal(k([f(.4,.35)],2),"kurang");assert.equal(k([f(.2,.35),f(.6,.35)],2),"pas");
  assert.equal(k([f(0,.35),f(.78,.35)],2),"mundur");assert.equal(k([f(.1,.4),f(.4,.4),f(.7,.4),f(.25,.2)],3),"pas");
});
test("lensa: tidak pernah mengaku 0,5 kalau bukan",()=>{
  assert.ok(nilaiLensa("Back Triple Camera",{zoom:.5}).lebar);assert.ok(nilaiLensa("Kamera Ultra Lebar Belakang",{}).lebar);
  assert.ok(!nilaiLensa("Back Camera",{zoom:1}).lebar);assert.ok(!nilaiLensa("Back Camera",{}).lebar);assert.ok(!nilaiLensa("Back Ultra Wide Camera",{zoom:2}).lebar);
});
test("cadangan lensa tidak menyeberang sisi",()=>{
  assert.equal(sisiKamera("Front Ultra Wide Camera"),"depan");assert.equal(sisiKamera("Kamera Ultra Lebar Belakang"),"belakang");assert.equal(sisiKamera("USB"),null);
});
