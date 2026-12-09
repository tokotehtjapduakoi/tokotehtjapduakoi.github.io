/* Dipakai Kolam Koi (10 Des 2026): sama dengan koi Struk Hidup "kolam koi" pilihan pemilik. Tambahan: o.warna (palet per jenis), o.kasar (jaring lebih jarang untuk ukuran kecil).
   Koi gaya B (Jaring): dilihat dari atas, digambar dengan kode meniru gaya koi brand Tjap Dua Koi
   (badan krem, jaring sisik belah ketupat hijau, totol emas, bercak merah kohaku, sirip kipas & ekor menjuntai bergaris emas).
   gambarKoi(x, {L, t, jenis:"kohaku"|"emas", belok}) : kepala di (0,0), menghadap ke atas (-y). t = detik (gerak renang). */
(function(g){
let KREM="#F4ECD8",HIJAU="#0E4D32",EMAS="#C9A24B",EMAS2="#E8CD86",MERAH="#B8202A";
// profil lebar badan (proporsi L) terhadap s (0 = moncong, 1 = pangkal ekor)
const PROFIL=[[0,0],[0.03,0.15],[0.08,0.25],[0.15,0.31],[0.28,0.335],[0.42,0.30],[0.56,0.235],[0.70,0.155],[0.82,0.09],[0.9,0.068],[1,0.062]];
function lebar(s){for(let i=1;i<PROFIL.length;i++)if(s<=PROFIL[i][0]){const a=PROFIL[i-1],b=PROFIL[i],u=(s-a[0])/(b[0]-a[0]),e=u*u*(3-2*u);return a[1]+(b[1]-a[1])*e}return 0.062}
function tulang(L,t,belok){const N=60,pts=[];let x=0,y=0,arah=Math.PI/2; // arah = kepala -> ekor (awal: ke bawah)
  for(let i=0;i<=N;i++){const s=i/N;pts.push({x,y,s,a:arah});
    arah+=Math.sin(t*6-s*6.2)*0.04*Math.pow(s,1.2)+belok*0.03*s; // gelombang renang makin besar ke arah ekor
    x+=Math.cos(arah)*L/N;y+=Math.sin(arah)*L/N}
  return pts}
const normal=p=>[-Math.sin(p.a),Math.cos(p.a)];
function sirip(x,px,py,sudut,pjg,leb,garis){x.save();x.translate(px,py);x.rotate(sudut); // sirip kipas membulat, sumbu +x
  x.beginPath();x.moveTo(0,0);x.bezierCurveTo(pjg*0.2,-leb*1.15,pjg*0.95,-leb*1.05,pjg,leb*0.05);x.bezierCurveTo(pjg*0.82,leb*0.85,pjg*0.3,leb*0.7,0,0);
  x.fillStyle=KREM;x.globalAlpha=0.9;x.fill();x.globalAlpha=1;x.clip();x.strokeStyle=EMAS;x.lineWidth=Math.max(1.1,pjg*0.012);
  for(let k=0;k<garis;k++){const f=k/(garis-1),ang=-0.85+f*1.15;x.beginPath();x.moveTo(pjg*0.04,0);
    x.quadraticCurveTo(pjg*0.45*Math.cos(ang*0.5),pjg*0.45*Math.sin(ang*0.5),pjg*0.9*Math.cos(ang),pjg*0.9*Math.sin(ang)*0.85);x.stroke()}
  x.restore()}
function ekor(x,p,L,t){const pj=L*0.52;x.save();x.translate(p.x,p.y);x.rotate(p.a-Math.PI/2+Math.sin(t*6-6.8)*0.3); // sumbu +y = arah ekor
  for(const sisi of [-1,1]){x.save();x.rotate(sisi*0.06+Math.sin(t*6-7.6+sisi)*0.07);x.beginPath();x.moveTo(0,0); // cuping lebar bergelombang
    x.bezierCurveTo(sisi*pj*0.25,pj*0.15,sisi*pj*0.62,pj*0.42,sisi*pj*0.55,pj*0.82);
    x.bezierCurveTo(sisi*pj*0.5,pj*0.98,sisi*pj*0.36,pj*0.9,sisi*pj*0.3,pj*1.0);
    x.bezierCurveTo(sisi*pj*0.22,pj*0.86,sisi*pj*0.12,pj*0.92,sisi*pj*0.05,pj*0.74);
    x.bezierCurveTo(sisi*pj*0.02,pj*0.5,0,pj*0.3,0,0);x.closePath();x.fillStyle=KREM;x.globalAlpha=0.9;x.fill();x.globalAlpha=1;
    x.strokeStyle=EMAS;x.lineWidth=Math.max(1.2,L*0.0045);
    for(let k=0;k<9;k++){const f=k/8;x.beginPath();x.moveTo(0,pj*0.04);
      x.bezierCurveTo(sisi*pj*(0.05+0.2*f),pj*0.3,sisi*pj*(0.1+0.4*f),pj*(0.5+0.1*f),sisi*pj*(0.08+0.45*f),pj*(0.78+0.15*Math.sin(f*3)));x.stroke()}
    x.restore()}
  x.restore()}
function gambarKoi(x,o){const w0=o.warna||{};KREM=w0.krem||"#F4ECD8";HIJAU=w0.jaring||"#0E4D32";EMAS=w0.emas||"#C9A24B";EMAS2=w0.emas2||"#E8CD86";MERAH=w0.bercak||"#B8202A";
  const L=o.L||400,t=o.t||0,kohaku=o.jenis!=="emas",pola=w0.pola||"kohaku",pts=tulang(L,t,o.belok||0),at=s=>{const f=Math.max(0,Math.min(1,s))*(pts.length-1),i=Math.min(pts.length-2,Math.floor(f)),u=f-i,a=pts[i],b=pts[i+1];return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,a:a.a+(b.a-a.a)*u,s}};
  const ki=pts.map(p=>{const [nx,ny]=normal(p),w=lebar(p.s)*L/2;return [p.x+nx*w,p.y+ny*w]}),ka=pts.map(p=>{const [nx,ny]=normal(p),w=lebar(p.s)*L/2;return [p.x-nx*w,p.y-ny*w]});
  x.save();x.lineJoin="round";x.lineCap="round";
  ekor(x,pts[pts.length-1],L,t);
  const fl=Math.sin(t*5)*0.3,pd=at(0.22),pp=at(0.62);
  for(const sisi of [-1,1]){const [nx,ny]=normal(pd),[mx,my]=normal(pp);
    sirip(x,pd.x+nx*sisi*L*0.12,pd.y+ny*sisi*L*0.12,pd.a+sisi*(Math.PI/2-0.45)+sisi*fl*0.5,L*0.27,L*0.13,7);     // sirip dada
    sirip(x,pp.x+mx*sisi*L*0.07,pp.y+my*sisi*L*0.07,pp.a+sisi*(Math.PI/2-0.75)-sisi*fl*0.3,L*0.14,L*0.07,4)}       // sirip perut
  // badan
  x.beginPath();ki.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));for(let i=ka.length-1;i>=0;i--)x.lineTo(ka[i][0],ka[i][1]);x.closePath();
  x.fillStyle=KREM;x.shadowColor="rgba(0,0,0,.35)";x.shadowBlur=o.kasar?0:L*0.05;x.shadowOffsetY=L*0.03;x.fill();x.shadowColor="transparent";
  x.save();x.clip();
  // bercak (di bawah jaring sisik, seperti koi brand)
  const gumpal=(s,dx,rx,ry)=>{const p=at(s),[nx,ny]=normal(p);x.beginPath();x.ellipse(p.x+nx*dx*L,p.y+ny*dx*L,rx*L,ry*L,p.a,0,Math.PI*2);x.fill()};
  if(kohaku){x.fillStyle=MERAH;x.globalAlpha=0.93;if(pola!=="polos")gumpal(0.1,0,0.07,0.085);
    if(pola==="kohaku")[[0.32,-0.04,0.11,0.09],[0.38,0.05,0.1,0.08],[0.45,-0.02,0.09,0.07],[0.62,0.03,0.075,0.06],[0.67,-0.03,0.06,0.045]].forEach(v=>gumpal(...v));
    if(pola==="sanke"){x.fillStyle=w0.bercak2||"#1d1d1d";[[0.4,0.07,0.035,0.03],[0.55,-0.06,0.03,0.025],[0.72,0.04,0.025,0.02]].forEach(v=>gumpal(...v))}}
  else{x.fillStyle=EMAS;x.globalAlpha=0.5;[[0.34,0.03,0.06,0.05],[0.5,-0.04,0.055,0.045],[0.64,0.02,0.045,0.035]].forEach(v=>gumpal(...v))}
  x.globalAlpha=1;
  // jaring sisik belah ketupat: dua keluarga garis miring dalam koordinat badan (panjang lintasan, jarak ke tengah)
  x.strokeStyle=HIJAU;x.lineWidth=Math.max(1.2,L*0.0048);const jar=L*(o.kasar?0.05:0.034),miring=0.9;
  const pjBadan=L;for(const arah of [-1,1])for(let c0=-L*1.2;c0<=L*1.2;c0+=jar){x.beginPath();let baru=true;
    for(let s=0.19;s<=0.93;s+=(o.kasar?0.012:0.004)){const p=at(s),w=lebar(s)*L/2-1,c=c0+arah*s*pjBadan*miring;if(Math.abs(c)>w){baru=true;continue}
      const [nx,ny]=normal(p),X=p.x+nx*c,Y=p.y+ny*c;if(baru){x.moveTo(X,Y);baru=false}else x.lineTo(X,Y)}x.stroke()}
  for(const q of [ki,ka]){x.strokeStyle="rgba(14,77,50,.16)";x.lineWidth=L*0.03;x.beginPath();q.forEach((v,i)=>i?x.lineTo(v[0],v[1]):x.moveTo(v[0],v[1]));x.stroke()} // bayangan tepi: badan terasa bulat
  x.restore();
  // kepala: dua totol emas (seperti koi brand)
  const h=at(0.075),[nx,ny]=normal(h);
  for(const sisi of [-1,1]){x.fillStyle=EMAS;x.beginPath();x.arc(h.x+nx*sisi*L*0.072,h.y+ny*sisi*L*0.072,L*0.03,0,Math.PI*2);x.fill();
    x.fillStyle=EMAS2;x.beginPath();x.arc(h.x+nx*sisi*L*0.072-L*0.007,h.y+ny*sisi*L*0.072-L*0.008,L*0.01,0,Math.PI*2);x.fill()}
  x.restore()}
g.gambarKoiJaring=gambarKoi;
})(typeof window!=="undefined"?window:globalThis);
