/* Lensa digital: fisheye WebGL + penyambung sapuan (panorama 3 bingkai). Tanpa server, tanpa AI: tidak ada pinggir yang dikarang. */
"use strict";(g=>{
/* ---------- fisheye ----------
   Radius sumber = R * tan(r*a)/tan(a). a = kekuatan lengkung (derajat). bulat: lingkaran penuh di sisi pendek; penuh: sudut bertemu sudut. */
const VS="attribute vec2 p;varying vec2 u;void main(){u=p;gl_Position=vec4(p,0.,1.);}";
const FS=`precision highp float;varying vec2 u;uniform sampler2D t;uniform vec2 src;uniform vec2 keluar;uniform float a;uniform float bulat;uniform float cermin;
void main(){vec2 q=u*keluar;float R=bulat>.5?1.:length(keluar);float r=length(q)/R;
  float s=r<1e-4?a/tan(a):tan(min(r,1.)*a)/tan(a)/r;
  vec2 k=q/R*s*(bulat>.5?vec2(min(src.x,src.y)):vec2(length(src)));
  vec2 n=k/src;n.x*=cermin;vec3 c=texture2D(t,vec2(n.x*.5+.5,n.y*.5+.5)).rgb;
  if(bulat>.5){float e=1.-smoothstep(.985,.995,r);c*=e*(1.-.35*smoothstep(.8,1.,r));}
  gl_FragColor=vec4(c,1.);}`;
function buatFisheye(cv){
  const gl=cv.getContext("webgl",{alpha:false,antialias:false});if(!gl)return null;
  const sh=(j,s)=>{const x=gl.createShader(j);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x};
  const P=gl.createProgram();gl.attachShader(P,sh(gl.VERTEX_SHADER,VS));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(P);gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const l=gl.getAttribLocation(P,"p");gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);const U=n=>gl.getUniformLocation(P,n);
  return{gambar(sumber,w,h,{gaya,derajat,cermin,maks}){
    const b=gaya==="bulat",sk=Math.min(1,maks/Math.max(w,h)),W=Math.round((b?Math.min(w,h):w)*sk),H=Math.round((b?Math.min(w,h):h)*sk);
    if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}gl.viewport(0,0,W,H);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,sumber);
    gl.uniform2f(U("src"),w/Math.max(w,h),h/Math.max(w,h));gl.uniform2f(U("keluar"),b?1:w/Math.max(w,h),b?1:h/Math.max(w,h));
    gl.uniform1f(U("a"),derajat*Math.PI/180);gl.uniform1f(U("bulat"),b?1:0);gl.uniform1f(U("cermin"),cermin?-1:1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}};
}
/* ---------- sapuan ----------
   Bingkai diluruskan ke silinder, lalu geseran dicari dengan korelasi. Bingkai TENGAH selalu di atas, jadi wajah tidak bisa dobel. */
const kv=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const fokus=(w,h)=>.5315*Math.hypot(w,h); // ±23 mm setara (kamera depan iPhone)
function silinder(src,w,h,tinggi){const W=Math.round(w*tinggi/h),H=tinggi,f=fokus(W,H),lb=2*Math.floor(f*Math.atan(W/2/f)),c=kv(lb,H),x=c.getContext("2d");x.imageSmoothingQuality="high";
  const lang=tinggi>400?2:1;for(let i=0;i<lb;i+=lang){const t=(i+lang/2-lb/2)/f,sx=(f*Math.tan(t)+W/2)*w/W,hh=H*Math.cos(t),sw=lang/Math.cos(t)**2*w/W;x.drawImage(src,Math.max(0,sx-sw/2),0,Math.max(.5,sw),h,i,(H-hh)/2,lang,hh)}return c}
function abu(c){const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,o=new Float32Array(c.width*c.height);for(let i=0;i<o.length;i++)o[i]=.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2];return{d:o,w:c.width,h:c.height}}
// Geseran isi B terhadap A (piksel). Dicocokkan per petak LATAR saja: badan pemakai di tengah A diabaikan, dan petak terburuk dibuang
// (di situ biasanya badan pemakai pada B). hanya: batasi pencarian di sekitar taksiran {dx,dy,r}.
function geser(A,B,hanya){const{w,h}=A,s=Math.round(h/12),lk=Math.max(1,Math.round(s/6)),M=Math.round(w*.72),V=Math.max(2,Math.round(h*.07));let best={skor:-2,dx:0,dy:0};
  const P=[];for(let y=Math.round(h*.09);y+s<h*.92;y+=s)for(let x=0;x+s<=w;x+=s>>1){const u=((x+s/2)/w-.5)/.3,t=((y+s/2)/h-.62)/.5;if(u*u+t*t<1)continue;
    let n=0,m=0,q=0;for(let j=0;j<s;j+=lk)for(let i=0;i<s;i+=lk){const a=A.d[(y+j)*w+x+i];n++;m+=a;q+=a*a}const va=q-m*m/n;if(va>n*30)P.push([x,y,m,va,n])}
  if(P.length<6)return best;
  const xa=hanya?Math.round(hanya.dx-hanya.r):-M,xb=hanya?Math.round(hanya.dx+hanya.r):M,ya=hanya?Math.round(hanya.dy-hanya.r):-V,yb=hanya?Math.round(hanya.dy+hanya.r):V;
  for(let dy=ya;dy<=yb;dy++)for(let dx=xa;dx<=xb;dx++){const S=[];
    for(const[x,y,m,va,n]of P){const X=x-dx,Y=y-dy;if(X<0||X+s>w||Y<0||Y+s>h)continue;let sb=0,bb=0,ab=0;
      for(let j=0;j<s;j+=lk)for(let i=0;i<s;i+=lk){const b=B.d[(Y+j)*w+X+i];sb+=b;bb+=b*b;ab+=b*A.d[(y+j)*w+x+i]}
      const vb=bb-sb*sb/n;S.push(vb>n*4?(ab-m*sb/n)/Math.sqrt(va*vb):0)}
    if(S.length<6)continue;S.sort((p,q)=>q-p);const k=Math.ceil(S.length*.6);let t=0;for(let i=0;i<k;i++)t+=S[i];t/=k;if(t>best.skor)best={skor:t,dx,dy}}
  return best}
const kecil=(src,w,h)=>abu(silinder(src,w,h,120));
// tengah/sisi: {c:canvas sumber}; hasil canvas persegi tanpa pinggir kosong.
function sambung(tengah,sisi,tinggi=1600){
  const w=tengah.width,h=tengah.height,T=silinder(tengah,w,h,tinggi),tk=kecil(tengah,w,h),t2=abu(silinder(tengah,w,h,288)),L=[];
  for(const s of sisi){const k=geser(tk,kecil(s,w,h));if(k.skor<.4)continue;const r=geser(t2,abu(silinder(s,w,h,288)),{dx:k.dx*2.4,dy:k.dy*2.4,r:4});if(r.skor<.6||Math.abs(r.dx)<t2.w*.12)continue;
    L.push({c:silinder(s,w,h,tinggi),dx:Math.round(r.dx*tinggi/288),dy:Math.round(r.dy*tinggi/288),skor:r.skor})}
  if(!L.length)return null;
  const kiri=Math.min(0,...L.map(s=>s.dx)),kanan=Math.max(0,...L.map(s=>s.dx)),O=kv(T.width+kanan-kiri,tinggi),x=O.getContext("2d");
  const rata=(c,a,b)=>{const m=kv(16,16),y=m.getContext("2d");y.drawImage(c,a,c.height*.2,Math.max(1,b-a),c.height*.6,0,0,16,16);const d=y.getImageData(0,0,16,16).data;let r=[0,0,0];for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++)r[j]+=d[i+j];return r};
  for(const s of L){ // samakan terang di daerah tumpang tindih
    const p=Math.max(0,s.dx),q=Math.min(T.width,T.width+s.dx),a=rata(T,p,q),b=rata(s.c,p-s.dx,q-s.dx),k=a.map((v,i)=>Math.min(1.6,Math.max(.6,v/Math.max(1,b[i])))),y=s.c.getContext("2d"),d=y.getImageData(0,0,s.c.width,s.c.height);
    for(let i=0;i<d.data.length;i+=4)for(let j=0;j<3;j++)d.data[i+j]*=k[j];y.putImageData(d,0,0);x.drawImage(s.c,s.dx-kiri,s.dy)}
  const F=Math.round(T.width*.07),y=T.getContext("2d");y.globalCompositeOperation="destination-in";const gr=y.createLinearGradient(0,0,T.width,0),u=F/T.width;
  gr.addColorStop(0,kiri<0?"transparent":"#000");gr.addColorStop(u,"#000");gr.addColorStop(1-u,"#000");gr.addColorStop(1,kanan>0?"transparent":"#000");y.fillStyle=gr;y.fillRect(0,0,T.width,T.height);x.drawImage(T,-kiri,0);
  const f=fokus(w*tinggi/h,tinggi),lekuk=tinggi*(1-Math.cos(T.width/2/f))/2,atas=Math.ceil(lekuk+Math.max(0,...L.map(s=>s.dy))),bawah=Math.floor(tinggi-lekuk+Math.min(0,...L.map(s=>s.dy))),H=kv(O.width-4,bawah-atas-2);
  H.getContext("2d").drawImage(O,2,atas+1,H.width,H.height,0,0,H.width,H.height);H.info={sisi:L.length,skor:L.map(s=>+s.skor.toFixed(2)),lebar:+(O.width/T.width).toFixed(2)};return H}
g.Lensa={buatFisheye,sambung,kecil,geser};
})(window);
