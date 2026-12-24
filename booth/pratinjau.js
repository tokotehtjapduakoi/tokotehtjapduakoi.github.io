/* Pratinjau foto untuk email (pemilik 25 Des: "ngasih liat juga preview photo nya"): foto jadi ditempel di potongan kertas nota, lalu dititipkan
   di dalam photo.jpg sebagai segmen APP15. Pembaca JPEG melewati segmen itu; kirim-kenangan memetiknya (petik di inti.ts). Tanpa penyimpanan baru.
   Kertas dan papan sama persis dengan assets/email/foto-nota & foto-isi (gambar2.py): lebar 1000, papan tiap 92, jadi tinggi panel selalu kelipatan 92. */
(function(g){
  "use strict";
  const TANDA="DKPRATINJAU\0",MAKS_SEGMEN=65533-TANDA.length;
  function sisip(foto,panel){ // Uint8Array -> daftar potongan untuk Blob
    if(foto[0]!==0xff||foto[1]!==0xd8)throw new Error("bukan JPEG");
    const p=foto[2]===0xff&&foto[3]===0xe0?4+foto[4]*256+foto[5]:2,seg=[],t=new TextEncoder().encode(TANDA); // sesudah APP0 (JFIF)
    for(let i=0;i<panel.length;i+=MAKS_SEGMEN){const d=panel.subarray(i,i+MAKS_SEGMEN),n=d.length+t.length+2;seg.push(new Uint8Array([0xff,0xef,n>>8,n&255]),t,d)}
    return {p,seg};
  }
  function tapak(x,cx,cy,s,r){x.save();x.translate(cx,cy);x.rotate(r);x.scale(s,s);x.beginPath();x.ellipse(0,14,24,19,0,0,7);x.fill();
    for(const [a,b,c] of [[-31,-4,-.4],[-12,-22,-.14],[12,-22,.14],[31,-4,.4]]){x.beginPath();x.ellipse(a,b,8.5,12,c,0,7);x.fill()}x.restore()}
  function panel(cv,lebar=800){
    const r=cv.width/cv.height,w=Math.min(660,1090*r),h=w/r,H=Math.ceil((h+110)/92)*92,o=document.createElement("canvas");o.width=lebar;o.height=Math.round(H*lebar/1000);
    const x=o.getContext("2d");x.scale(lebar/1000,lebar/1000);
    x.fillStyle="#8E5A34";x.fillRect(0,0,1000,H+2);x.fillStyle="#6F4325";
    for(let y=12,i=0;y<H;y+=92,i++){x.fillRect(0,y-2,1000,4);if(y+92<H)x.fillRect((i%2?958:40)-2,y,4,92)}
    x.fillStyle="rgba(0,0,0,.3)";x.fillRect(104,0,820,H+2);x.fillStyle="#1F2A25";x.fillRect(87.5,0,825,H+2);x.fillStyle="#F6EFDF";x.fillRect(92.5,0,815,H+2);
    x.fillStyle="rgba(14,77,50,.2)"; // kucing lewat di kiri kanan foto
    const sisi=(820-w)/2;for(let y=H-70,i=0;y>50;y-=92,i++){const s=Math.min(.8,sisi/110),d=i%2?22*s:-22*s;tapak(x,90+sisi/2-6+d,y,s,i%2?.18:-.1);tapak(x,910-sisi/2+6+d,y-46>50?y-46:y,s,i%2?.1:-.18)}
    x.save();x.translate(500,H/2+4);x.rotate(r>1?-.035:.022);
    x.save();x.shadowColor="rgba(31,42,37,.45)";x.shadowBlur=22*lebar/1000;x.shadowOffsetX=8*lebar/1000;x.shadowOffsetY=12*lebar/1000;x.fillStyle="#fff";x.fillRect(-w/2-14,-h/2-14,w+28,h+28);x.restore();
    x.strokeStyle="#1F2A25";x.lineWidth=4;x.strokeRect(-w/2-14,-h/2-14,w+28,h+28);
    x.imageSmoothingQuality="high";x.drawImage(cv,-w/2,-h/2,w,h);
    for(const [a,b,c] of [[-1,-1,-.7],[1,-1,.7]]){x.save();x.translate(a*(w/2+4),b*(h/2+4));x.rotate(c);x.fillStyle="rgba(240,196,92,.88)";x.fillRect(-62,-19,124,38);x.fillStyle="rgba(179,38,46,.75)";for(let i=-54;i<56;i+=22)x.fillRect(i,-19,8,38);x.restore()}
    x.restore();return o;
  }
  // Gagal di sini tidak boleh mengganggu foto: kembalikan foto apa adanya, emailnya nanti tanpa pratinjau.
  async function titip(foto,cv,maks){
    try{const b=await new Promise(ok=>panel(cv).toBlob(ok,"image/jpeg",.84)),a=new Uint8Array(await b.arrayBuffer()),{p,seg}=sisip(new Uint8Array(await foto.slice(0,64).arrayBuffer()),a);
      const isi=new Blob([foto.slice(0,p),...seg,foto.slice(p)],{type:"image/jpeg"});return isi.size>maks?foto:isi}
    catch(e){console.warn("Pratinjau email dilewati:",e);return foto}
  }
  g.BoothPratinjau={sisip,panel,titip};
})(typeof window!=="undefined"?window:globalThis);
