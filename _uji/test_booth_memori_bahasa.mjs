// Halaman QR /booth/m/: bahasa ikut pilihan tamu di booth (?lang=en), bukan bahasa HP.
import {test} from "node:test";import assert from "node:assert/strict";
import fs from "node:fs";import vm from "node:vm";import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const kode=fs.readFileSync(new URL("../booth/m/memori.js",import.meta.url),"utf8");
const BoothInti=require("../booth/inti.js");
function buka({bahasaHp,search}){
  const app={innerHTML:""},html={lang:"id"};
  const ctx={window:{BOOTH_CONFIG:{},addEventListener(){}},navigator:{language:bahasaHp,onLine:true},
    location:{hash:"",search},document:{documentElement:html,getElementById:id=>id==="app"?app:{}},console};
  ctx.window.BoothInti=BoothInti;ctx.globalThis=ctx;
  vm.runInNewContext(kode,ctx);return {app,html};
}
test("HP berbahasa Inggris, tautan tanpa lang: tetap bahasa Indonesia",()=>{
  const {app,html}=buka({bahasaHp:"en-US",search:""});
  assert.match(app.innerHTML,/Kenangan tidak ditemukan/);assert.match(app.innerHTML,/Pastikan QR terpindai utuh/);
  assert.equal(html.lang,"id");
});
test("tamu memilih EN di booth (?lang=en): bahasa Inggris",()=>{
  const {app,html}=buka({bahasaHp:"id-ID",search:"?lang=en"});
  assert.match(app.innerHTML,/can&#39;t be found/);assert.equal(html.lang,"en");
});

// Layar izin: foto dan video punya lama simpan berbeda; kalimat foto tidak boleh ikut menjanjikan video (24 Des 2026).
test("layar izin: lama simpan foto tidak menyebut video",()=>{for(const l of ["id","en"])assert.doesNotMatch(BoothInti.t(l,"setujuIsi",{hari:4}),/video|motion/i)});
