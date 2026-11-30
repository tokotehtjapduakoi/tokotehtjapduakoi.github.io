/* Gambar ubin mahjong (geometris & huruf, tanpa ilustrasi). Dipakai Mahjong Koi & Mahjong 4 Pemain. */
(function(g){
"use strict";
const POS=[[10,12],[20,12],[30,12],[10,26],[20,26],[30,26],[10,40],[20,40],[30,40]];
const POLA={1:[4],2:[1,7],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8],7:[0,1,2,4,6,7,8],8:[0,1,2,3,5,6,7,8],9:[0,1,2,3,4,5,6,7,8]};
const ANGKA="一二三四五六七八九",ANGIN="東南西北",BUNGA="梅蘭菊竹春夏秋冬";
function wajah(f){const s=f[0],v=+f.slice(1);let isi="";
  if(s==="d")isi=POLA[v].map((p,i)=>`<circle cx="${POS[p][0]}" cy="${POS[p][1]}" r="${v===1?9:4.6}" fill="none" stroke="${["var(--hijau-ubin)","var(--merah-ubin)","var(--biru-ubin)"][(i+v)%3]}" stroke-width="2.6"/>`).join("");
  else if(s==="b")isi=POLA[v].map(p=>`<rect x="${POS[p][0]-2.2}" y="${POS[p][1]-5.5}" width="4.4" height="11" rx="2" fill="${v===1||p===4&&v%2?"var(--merah-ubin)":"var(--hijau-ubin)"}"/>`).join("");
  else if(s==="k")isi=`<text x="20" y="22" text-anchor="middle" font-size="18" font-weight="700" fill="var(--tinta)">${ANGKA[v-1]}</text><text x="20" y="45" text-anchor="middle" font-size="17" font-weight="700" fill="var(--merah-ubin)">萬</text>`;
  else if(s==="w")isi=`<text x="20" y="35" text-anchor="middle" font-size="24" font-weight="700" fill="var(--tinta)">${ANGIN[v-1]}</text>`;
  else if(s==="f")isi=`<text x="20" y="31" text-anchor="middle" font-size="20" font-weight="700" fill="${v<5?"var(--merah-ubin)":"var(--biru-ubin)"}">${BUNGA[v-1]}</text><text x="34" y="47" text-anchor="end" font-size="11" font-weight="700" fill="var(--tinta)">${(v-1)%4+1}</text>`;
  else if(v===3)isi=`<rect x="9" y="10" width="22" height="32" rx="3" fill="none" stroke="var(--biru-ubin)" stroke-width="3"/>`;
  else isi=`<text x="20" y="35" text-anchor="middle" font-size="24" font-weight="700" fill="${v===1?"var(--merah-ubin)":"var(--hijau-ubin)"}">${v===1?"中":"發"}</text>`;
  return `<svg viewBox="0 0 40 52" aria-hidden="true" font-family="'Noto Serif CJK SC','Songti SC','SimSun',serif">${isi}</svg>`}

const SUIT={k:"Karakter",b:"Bambu",d:"Bulat"},NAMA_ANGIN=["Timur","Selatan","Barat","Utara"],NAGA=["Naga Merah","Naga Hijau","Naga Putih"];
function label(f){const s=f[0],v=+f.slice(1);if(SUIT[s])return SUIT[s]+" "+v;if(s==="w")return "Angin "+NAMA_ANGIN[v-1];if(s==="f")return (v<5?"Bunga ":"Musim ")+((v-1)%4+1);return NAGA[v-1]}
g.MjUbin={wajah,label,ANGIN:NAMA_ANGIN};
})(window);
