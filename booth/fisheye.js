/* iPadBooth · lensa fisheye + suasana gelap (WebGL). Rumus yang sama untuk pratinjau kamera, foto jadi, dan video.
   Seluruh bidang sumber dipertahankan (kepala tidak terpotong): tengah membesar, tepi memadat. Tidak menambah sudut lensa.
   opsi: {gaya:"datar"|"penuh"|"bulat", gelap:0..1, cermin, luar:[r,g,b] warna di luar lingkaran, potong:{sx,sy,sw,sh} bagian sumber} */
"use strict";(g=>{
const VS="attribute vec2 p;varying vec2 u;void main(){u=p;gl_Position=vec4(p,0.,1.);}";
const FS=`precision highp float;varying vec2 u;uniform sampler2D t;uniform vec2 rasio;uniform vec2 ukuran;uniform vec4 potong;uniform float gaya;uniform float cermin;uniform float gelap;uniform vec3 luar;
void main(){vec2 n=u;float tepi=1.;float r=length(u*vec2(.92,.8)-vec2(0.,.06));
  if(gaya>1.5){vec2 q=u*ukuran/min(ukuran.x,ukuran.y);float d=length(q);vec2 a=abs(d>1e-4?q/d:vec2(1.,0.))/rasio;
    float B=pow(pow(a.x,5.)+pow(a.y,5.),-.2),m=.62;float k=min(d,1.);n=(d>1e-4?q/d:vec2(0.))*(m*k+(B-m)*k*k*k)/rasio;
    tepi=1.-smoothstep(.988,.996,d);r=d*.92;}
  else if(gaya>.5){vec2 s=u*u;n=u*(.6+.4*(s.x+s.y-s.x*s.y));}
  n.x*=cermin;vec3 c=texture2D(t,potong.xy+(n*vec2(.5,-.5)+.5)*potong.zw).rgb;
  float v=smoothstep(.3,1.08,r);
  c=mix(c,c*c*(3.-2.*c),.55*gelap);c*=1.+.1*gelap*(1.-v);c*=1.-.8*gelap*v;
  if(gaya>1.5){c*=1.-.3*smoothstep(.82,1.,length(u*ukuran/min(ukuran.x,ukuran.y)));c=mix(luar,c,tepi);}
  gl_FragColor=vec4(c,1.);}`;
const GAYA={datar:0,penuh:1,bulat:2},jepit=n=>Math.min(1,Math.max(0,+n||0));
/* Pasang ke satu kanvas. null = WebGL tidak ada: pemanggil memakai gambar asli. */
function buat(cv){
  const gl=cv.getContext("webgl",{alpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)return null;
  const sh=(j,s)=>{const x=gl.createShader(j);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x};
  const P=gl.createProgram();gl.attachShader(P,sh(gl.VERTEX_SHADER,VS));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(P);gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const l=gl.getAttribLocation(P,"p");gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const U={};for(const n of ["rasio","ukuran","potong","gaya","cermin","gelap","luar"])U[n]=gl.getUniformLocation(P,n);
  return{hilang:()=>gl.isContextLost(),gambar(sumber,W,H,o){o=o||{};const w=sumber.videoWidth||sumber.width,h=sumber.videoHeight||sumber.height,p=o.potong||{sx:0,sy:0,sw:w,sh:h},m=Math.min(p.sw,p.sh);
    W=Math.max(1,Math.round(W));H=Math.max(1,Math.round(H));if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}gl.viewport(0,0,W,H);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,sumber);
    gl.uniform2f(U.rasio,p.sw/m,p.sh/m);gl.uniform2f(U.ukuran,W,H);gl.uniform4f(U.potong,p.sx/w,p.sy/h,p.sw/w,p.sh/h);gl.uniform1f(U.gaya,GAYA[o.gaya]||0);
    gl.uniform1f(U.cermin,o.cermin?-1:1);gl.uniform1f(U.gelap,jepit(o.gelap));gl.uniform3fv(U.luar,o.luar||[0,0,0]);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return cv}};
}
/* Bagian sumber untuk satu kotak foto. Bulat memakai bidang kamera selebar mungkin (paling lebar 3:2), lainnya sama dengan foto biasa. */
function bidang(w,h,W,H,gaya){const cover=r=>w/h>r?{sx:(w-h*r)/2,sy:0,sw:h*r,sh:h}:{sx:0,sy:(h-w/r)/2,sw:w,sh:w/r};
  return cover(gaya==="bulat"?Math.min(1.5,Math.max(1/1.5,w/h)):W/H)}
/* Gambar ke kanvas bersama; langsung salin hasilnya sebelum dipanggil lagi. null = tidak bisa. */
let mesin=null;
function terapkan(sumber,W,H,o){
  if(!mesin||mesin.hilang()){try{mesin=buat(document.createElement("canvas"))}catch(e){mesin=null}if(!mesin)return null}
  return mesin.gambar(sumber,W,H,Object.assign({potong:bidang(sumber.videoWidth||sumber.width,sumber.videoHeight||sumber.height,W,H,o.gaya)},o))}
const aktif=a=>!!(a&&(a.lensa==="penuh"||a.lensa==="bulat")),GELAP_CETAK=.3; // kertas thermal: lebih gelap dari ini wajah menjadi blok hitam
g.BoothFisheye={buat,bidang,terapkan,aktif,GELAP_CETAK};
})(window);
