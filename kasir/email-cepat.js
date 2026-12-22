/* Isi email nota cepat: tombol akhiran (@gmail.com ...) dan tebakan salah ketik domain.
   Hanya membantu kasir; aturan email sah tetap emailNorm di kasir.js dan pos__email di server. */
(function(g){
"use strict";
const AKHIR=["gmail.com","yahoo.com","icloud.com","outlook.com"];
// Domain yang sering dipakai pembeli; tebakan hanya diarahkan ke sini.
const DIKENAL=["gmail.com","yahoo.com","yahoo.co.id","ymail.com","icloud.com","outlook.com","hotmail.com","live.com"];
const bersih=s=>String(s??"").trim().toLowerCase();
function lengkapi(v,dom){const depan=bersih(v).split("@")[0];return depan?depan+"@"+dom:""}
function akhiran(v){const s=bersih(v);if(!s||/\s/.test(s))return [];
  const i=s.indexOf("@");if(i<0)return AKHIR.slice();if(i===0)return [];
  const d=s.slice(i+1);if(DIKENAL.includes(d))return [];
  return AKHIR.filter(a=>a.startsWith(d)&&a!==d)}
// Jarak Damerau sederhana (tukar dua huruf berdekatan dihitung 1).
function jarakD(a,b){const m=a.length,n=b.length,d=[];
  for(let i=0;i<=m;i++){d[i]=[i];for(let j=1;j<=n;j++)d[i][j]=i?0:j}
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){const c=a[i-1]===b[j-1]?0:1;
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}
  return d[m][n]}
function tebak(v){const s=bersih(v),i=s.lastIndexOf("@");if(i<1)return null;
  const d=s.slice(i+1);if(!d.includes(".")||DIKENAL.includes(d))return null;
  let best=null,bj=3;for(const k of DIKENAL){const j=jarakD(d,k);if(j<bj){bj=j;best=k}}
  // shortcut: batas 2 huruf untuk domain pendek bisa salah tebak (mis. gmx.com); kasir tetap memutuskan
  return best&&bj<=(d.length<8?1:2)?s.slice(0,i+1)+best:null}
const E={AKHIR,lengkapi,akhiran,tebak};
g.EmailCepat=E;
if(typeof module==="object"&&module.exports)module.exports=E;
})(typeof globalThis!=="undefined"?globalThis:window);
