/* Nama tiap bentuk cetakan (pemilik 27 Des 2026: "Nanti namain semua bentuknya ok"). Memanjang ke bawah = benda tinggi, ke samping = benda lebar.
   Nomor = nomor frame di struk-bingkai.js. Struk 58 dan 80 mm bentuknya sama, jadi namanya sama dan dibedakan "kecil"/"besar". 36 nama, 44 cetakan. */
"use strict";(function(g){
const NAMA={
  struk:{v:{1:["Lampion","Lantern"],2:["Dua Lantai","Two Storeys"],3:["Rantang","Tiffin Box"],4:["Menara","Tower"]},
    h:{1:["Spanduk","Banner"],2:["Perahu","Long Boat"],3:["Becak","Trishaw"],4:["Gerbong Kereta","Train Cars"]}},
  st:{v:{2:["Sumpit","Chopsticks"],3:["Lampu Merah","Traffic Light"],4:["Tangga","Ladder"]},
    h:{2:["Dasi Kupu-kupu","Bow Tie"],3:["Tusuk Sate","Satay Skewer"],4:["Pita Film","Film Reel"]}},
  "4r":{v:{1:["Poster","Poster"],2:["Kulkas Dua Pintu","Two-Door Fridge"],3:["Rak Buku","Bookshelf"],4:["Lemari Laci","Chest of Drawers"]},
    h:{1:["Kartu Pos","Postcard"],2:["Buku Terbuka","Open Book"],3:["Panggung","Stage"],4:["Meja Makan","Dinner Table"]}},
  pt:{v:{2:["Kartu Nama","Name Cards"],3:["Induk Ayam","Mother Hen"],4:["Domino","Dominoes"],5:["Perangko","Stamps"],6:["Komik","Comic Strip"],7:["Paket Lengkap","Full Set"],8:["Pantulan Air","Water Reflection"]},
    h:{2:["Kartu Remi","Playing Cards"],3:["Poci Dua Cangkir","Teapot for Two"],4:["Roti Tangkup","Toast Sandwich"],5:["Kue Kotak","Petits Fours"],6:["Nasi Campur","Mixed Rice"],7:["Kotak Bekal","Lunch Box"],8:["Sandal Jepit","Flip-Flops"]}}};
const nama=(kertas,arah,n,lang)=>{const x=((NAMA[kertas]||{})[arah==="h"?"h":"v"]||{})[n];return x?x[lang==="en"?1:0]:""};
/* Satu baris per cetakan: struk dihitung dua kali karena ada dua lebar kertas. */
const semua=()=>Object.keys(NAMA).flatMap(k=>(k==="struk"?[58,80]:[0]).flatMap(mm=>["v","h"].flatMap(a=>Object.keys(NAMA[k][a]).map(n=>({kertas:k,mm,arah:a,n:+n,nama:nama(k,a,n)})))));
g.BoothBentuk={NAMA,nama,semua};
if(typeof module!=="undefined"&&module.exports)module.exports=g.BoothBentuk;
})(typeof window!=="undefined"?window:globalThis);
