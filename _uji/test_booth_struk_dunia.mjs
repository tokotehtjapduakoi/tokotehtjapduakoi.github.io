// Tiap desain struk wajib punya dunia Struk Hidup sendiri beserta semua berkasnya (pemilik, 23 Des 2026).
import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import {createRequire} from "node:module";
const B=new URL("../booth/",import.meta.url),baca=f=>fs.readFileSync(new URL(f,B),"utf8"),ada=f=>fs.existsSync(new URL(f,B));
const D=createRequire(import.meta.url)("../booth/struk-dunia.js"),daftar=JSON.parse(baca("struk/daftar.json")),tema=[...new Set(Object.keys(daftar).map(k=>k.split("-")[0]))];
const ADA=JSON.parse(baca("struk-hidup.js").match(/ADA=(\[[^\]]+\])/)[1]);
test("semua desain struk punya dunia sendiri",()=>{assert.equal(tema.length,11);assert.deepEqual([...ADA].sort(),[...tema].sort());for(const t of tema)if(t!=="kop")assert.ok(D[t],t)});
test("berkas gerak dan aset dunia lengkap",()=>{for(const t of tema){const G=JSON.parse(baca(`struk/hidup/gerak-${t}.json`));for(const a of ["v","h"]){const k=`${t}-${a}`;assert.ok(ada(`struk/hidup/${k}-dasar.webp`),k);G[k].s.forEach((m,i)=>{assert.ok(ada(`struk/hidup/${k}-${i}.webp`),`${k}-${i}`);if(m.j==="koi")assert.ok(G[k].pusat,k)})}for(const n of D[t]?.aset||[])assert.ok(ada(`struk/dunia/${n}.webp`),n)}});
test("cetakan berakhir diam di tengah, foto berakhir di tempatnya",()=>{for(const [t,d] of Object.entries(D)){const m=d.masuk(1),nol=(v,n)=>assert.ok(Math.abs(v||0)<1e-6,`${t} ${n}`);nol(m.x,"x");nol(m.y,"y");nol(m.r,"r");nol((m.s??1)-1,"s");nol((m.sx??1)-1,"sx");for(let i=0;i<4;i++){const f=d.foto(i,1);nol(f.x,"fx");nol(f.y,"fy");nol(f.r,"fr");nol((f.s??1)-1,"fs")}}});
