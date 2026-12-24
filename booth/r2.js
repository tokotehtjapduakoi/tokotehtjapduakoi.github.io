/* Penyimpanan foto & video booth toko di Cloudflare R2 (folder koi-booth/), lewat Edge Function r2-sign mode "koi".
   Izin tetap diputuskan database (booth/r2.sql). Semua fungsi melempar galat bila gagal; pemanggil yang memilih cadangan. */
(function(g){
  "use strict";
  const alamat=c=>String(c.supabaseUrl).replace(/\/+$/,"")+"/functions/v1/r2-sign";
  const batas=ms=>typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(ms):undefined;
  async function panggil(c,isi,token){
    const r=await fetch(alamat(c),{method:"POST",body:JSON.stringify(Object.assign({mode:"koi"},isi)),signal:batas(20e3),
      headers:{"content-type":"application/json",apikey:c.supabaseKey,authorization:"Bearer "+(token||c.supabaseKey)}});
    if(!r.ok)throw new Error("r2-sign "+r.status);
    return r.json();
  }
  // Ukuran & tipe ikut ditandatangani server, jadi berkas lain tidak bisa diselipkan lewat URL yang sama.
  async function unggah(c,token,path,blob){
    const u=await panggil(c,{op:"unggah",path,size:blob.size},token);
    const r=await fetch(u.url,{method:"PUT",headers:{"content-type":u.headers["content-type"]},body:blob,signal:batas(240e3)}); // sinyal macet: menyerah lalu dicoba lagi
    if(!r.ok)throw new Error("R2 "+r.status);
  }
  const lihat=(c,token,path)=>panggil(c,{op:"lihat",path},token).then(x=>x.url);
  const kenangan=(c,token,nama)=>panggil(c,{op:"kenangan",token,nama});
  const tv=(c,ids)=>panggil(c,{op:"tv",ids}).then(x=>x.urls||{});
  g.BoothR2={unggah,lihat,kenangan,tv};
})(typeof window!=="undefined"?window:globalThis);
