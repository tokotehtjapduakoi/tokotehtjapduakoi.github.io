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
  /* tata = {w,h,slots} dari booth. Struk mendatar (1,6:1 sampai 3:1; 4R mendatar 1,5:1 tidak) terlalu kecil di layar HP, jadi tiap fotonya ikut ditempel besar di bawahnya. */
  function susun(cw,ch,tata){
    const r=cw/ch,lebarStruk=r>1.55,w=Math.min(lebarStruk?860:660,1250*r),h=w/r,T=[{w,h,x:500,y:0,rot:lebarStruk?-.012:r>1?-.035:.022,sx:cw/2,sy:ch/2,sw:cw,sh:ch,sr:0}];let y=h;
    const S=lebarStruk&&tata&&tata.slots||[],n=Math.min(4,S.length);
    if(n){const k=cw/tata.w,baris=[[1],[2],[1,2],[2,2]][n-1];y+=62;let i=0;
      for(const per of baris){const [mw,mh]=per>1?[375,n>2?440:500]:[560,n>2?460:600],B=S.slice(i,i+per).map(s=>{const z=Math.min(mw/s.w,mh/s.h);return {s,w:s.w*z,h:s.h*z}}),L=B.reduce((a,b)=>a+b.w,0)+44*(B.length-1),t=Math.max(...B.map(b=>b.h));let x=500-L/2;
        B.forEach((b,j)=>{const s=b.s;T.push({w:b.w,h:b.h,x:x+b.w/2,y:y+(t-b.h)/2,rot:((i+j+(per>1&&i>1?1:0))%2?1:-1)*.018,slot:i+j,sx:(s.x+s.w/2)*k,sy:(s.y+s.h/2)*k,sw:s.w*k,sh:s.h*k,sr:s.r||0});x+=b.w+44});y+=t+58;i+=per}
      y-=58}
    const H=Math.ceil((y+110)/92)*92,geser=(H-y)/2+4;T.forEach(t=>t.y+=t.h/2+geser);return {H,T}
  }
  function panel(cv,tata,lukis,lebar=800){ // lukis(x,kotak,urutan) = foto bersih tanpa stiker bingkai; tanpa itu dipotong dari struk
    const {H,T}=susun(cv.width,cv.height,tata),o=document.createElement("canvas");o.width=lebar;o.height=Math.round(H*lebar/1000);
    const x=o.getContext("2d"),k=lebar/1000;x.scale(k,k);x.imageSmoothingQuality="high";
    x.fillStyle="#8E5A34";x.fillRect(0,0,1000,H+2);x.fillStyle="#6F4325";
    for(let y=12,i=0;y<H;y+=92,i++){x.fillRect(0,y-2,1000,4);if(y+92<H)x.fillRect((i%2?958:40)-2,y,4,92)}
    x.fillStyle="rgba(0,0,0,.3)";x.fillRect(104,0,820,H+2);x.fillStyle="#1F2A25";x.fillRect(87.5,0,825,H+2);x.fillStyle="#F6EFDF";x.fillRect(92.5,0,815,H+2);
    const sisi=(820-T[0].w)/2;x.fillStyle="rgba(14,77,50,.2)"; // kucing lewat di kiri kanan foto
    if(sisi>60)for(let y=H-70,i=0;y>50;y-=92,i++){const s=Math.min(.8,sisi/110),d=i%2?22*s:-22*s;tapak(x,90+sisi/2-6+d,y,s,i%2?.18:-.1);tapak(x,910-sisi/2+6+d,y-46>50?y-46:y,s,i%2?.1:-.18)}
    T.forEach(({w,h,rot,sx,sy,sw,sh,sr,slot,x:X,y:Y},i)=>{const g=i?9:14;x.save();x.translate(X,Y);x.rotate(rot);
      x.save();x.shadowColor="rgba(31,42,37,.45)";x.shadowBlur=22*k;x.shadowOffsetX=8*k;x.shadowOffsetY=12*k;x.fillStyle="#fff";x.fillRect(-w/2-g,-h/2-g,w+g*2,h+g*2);x.restore();
      x.strokeStyle="#1F2A25";x.lineWidth=4;x.strokeRect(-w/2-g,-h/2-g,w+g*2,h+g*2);
      x.save();x.beginPath();x.rect(-w/2,-h/2,w,h);x.clip();if(lukis&&slot>=0)lukis(x,{x:-w/2,y:-h/2,w,h},slot);else{const z=w/sw;x.scale(z,z);x.rotate(-sr);x.drawImage(cv,-sx,-sy)}x.restore();
      for(const [a,b,c] of i?[[0,-1,i%2?-.06:.05]]:[[-1,-1,-.7],[1,-1,.7]]){x.save();x.translate(a*(w/2+4),b*(h/2+(i?8:4)));x.rotate(c);const p=i?44:62;x.fillStyle="rgba(240,196,92,.88)";x.fillRect(-p,-19,p*2,38);x.fillStyle="rgba(179,38,46,.75)";for(let j=8-p;j<p-6;j+=22)x.fillRect(j,-19,8,38);x.restore()}
      x.restore()});return o;
  }
  // Gagal di sini tidak boleh mengganggu foto: kembalikan foto apa adanya, emailnya nanti tanpa pratinjau.
  async function titip(foto,cv,tata,maks,lukis){
    try{const b=await new Promise(ok=>panel(cv,tata,lukis).toBlob(ok,"image/jpeg",.84)),a=new Uint8Array(await b.arrayBuffer()),{p,seg}=sisip(new Uint8Array(await foto.slice(0,64).arrayBuffer()),a);
      const isi=new Blob([foto.slice(0,p),...seg,foto.slice(p)],{type:"image/jpeg"});return isi.size>maks?foto:isi}
    catch(e){console.warn("Pratinjau email dilewati:",e);return foto}
  }
  g.BoothPratinjau={sisip,susun,panel,titip};
})(typeof window!=="undefined"?window:globalThis);
