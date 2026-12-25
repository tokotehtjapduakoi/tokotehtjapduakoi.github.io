/* Kirim foto ke email (halaman QR di HP tamu dan layar booth). Hasil: lampir | ok | salah | batas | gagal | ragu.
   "ragu" = jawaban server tidak sampai. Kiriman besar butuh ±1 menit dan Safari iPhone memutusnya lebih dulu, padahal emailnya tetap terkirim. */
(function(akar){"use strict";
  const tidur=ms=>new Promise(r=>setTimeout(r,ms)),tahan=new Map(); // alamat yang masih ragu: ditahan supaya tidak terkirim dua kali
  async function minta(sb,body){
    let data,error;try{({data,error}=await sb.functions.invoke("kirim-kenangan",{body}))}catch(e){return "ragu"}
    if(!error)return !data||!data.ok?"gagal":data.status==="jalan"||data.status==="gagal"?data.status:data.terlampir===true?"lampir":"ok";
    const r=error.context,st=r&&r.status;if(st===400)return "salah";if(st===429)return "batas";if(!st)return "ragu";
    if(st<500)return "gagal";
    try{return (await r.json()).galat?"gagal":"ragu"}catch(e){return "ragu"} // 5xx tanpa pesan kita = diputus di tengah jalan, bukan ditolak Gmail
  }
  async function kirim(sb,body,o){
    o=Object.assign({jeda:3000,batas:240000,tahan:120000,online:typeof navigator==="undefined"||navigator.onLine!==false},o);
    const k=body.token+" "+body.email;
    if(!o.online)return "gagal";
    if((tahan.get(k)||0)>Date.now())return "ragu";
    let h=await minta(sb,Object.assign({antre:true},body));
    if(h==="jalan"){const akhir=Date.now()+o.batas;
      do{await tidur(o.jeda);h=await minta(sb,Object.assign({cek:true},body))}while((h==="jalan"||h==="ragu")&&Date.now()<akhir); // "cek" hanya dikirim ke server yang sudah menjawab "jalan"
      if(h==="jalan")h="ragu"}
    if(h==="ragu")tahan.set(k,Date.now()+o.tahan);else tahan.delete(k);
    return h}
  akar.KirimEmail={kirim};if(typeof module!=="undefined"&&module.exports)module.exports=akar.KirimEmail;
})(typeof window!=="undefined"?window:globalThis);
