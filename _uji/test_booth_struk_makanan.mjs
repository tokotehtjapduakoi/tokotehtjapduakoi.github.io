// Struk Makanan: butir & harga tidak dikarang di kode; diambil dari menu Kasir (pemilik 22 Des).
import {test} from "node:test";import assert from "node:assert/strict";
import fs from "node:fs";import vm from "node:vm";import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const I=require("../booth/inti.js");
const booth=fs.readFileSync(new URL("../booth/booth.js",import.meta.url),"utf8");
test("inti.js tidak memuat daftar makanan/harga tulisan tangan",()=>{
  assert.deepEqual(I.STRUK_DATA.makanan,{id:[],en:[]});
  const inti=fs.readFileSync(new URL("../booth/inti.js",import.meta.url),"utf8");
  assert.doesNotMatch(inti,/bagel|wrap ayam|chicken wrap|meat bread/i);
});
test("muatMenuStruk: ambil dari menu Kasir, lewati yang habis/tanpa harga",()=>{
  const m=booth.match(/function muatMenuStruk\(items\)\{[\s\S]*?I\.STRUK_DATA\.makanan=\{id:m,en:m\}\}/);
  assert.ok(m,"fungsi muatMenuStruk ada");
  const ctx={I:{STRUK_DATA:{makanan:{id:[],en:[]}}},String,Number,Array};
  vm.runInNewContext(m[0]+";muatMenuStruk(items)",Object.assign(ctx,{items:[
    {name:"Teh Tarik",variants:[{name:"SIZE M",price:18000},{name:"SIZE L",price:22000,sold_out:true}]},
    {name:"Gratis",variants:[{name:"",price:0}]}]}));
  assert.equal(JSON.stringify(ctx.I.STRUK_DATA.makanan.id),JSON.stringify([["Teh Tarik SIZE M",18000]]));
  vm.runInNewContext(m[0]+";muatMenuStruk(null)",ctx);
  assert.equal(JSON.stringify(ctx.I.STRUK_DATA.makanan.id),JSON.stringify([]));
});
