/* iPadBooth · fisheye (WebGL) + gelap (low exposure). Mesin saja: belum dipasang ke layar booth.
   Hanya melengkungkan gambar yang ada; tidak menambah sudut lensa dan tidak mengarang pinggir.
   Radius sumber = R * tan(r*a)/tan(a). bulat: lingkaran berpinggir hitam; penuh: memenuhi bingkai.
   opsi: {gaya:"bulat"|"penuh", lengkung:35..78 (derajat), gelap:0..1, cermin:boolean, maks:sisi terpanjang hasil (px)} */
"use strict";(g=>{
const VS="attribute vec2 p;varying vec2 u;void main(){u=p;gl_Position=vec4(p,0.,1.);}";
const FS=`precision highp float;varying vec2 u;uniform sampler2D t;uniform vec2 src;uniform vec2 keluar;uniform float a;uniform float bulat;uniform float cermin;uniform float gelap;
void main(){vec2 q=u*keluar;float R=bulat>.5?1.:length(keluar);float r=length(q)/R;
  float s=r<1e-4?a/tan(a):tan(min(r,1.)*a)/tan(a)/r;
  vec2 k=q/R*s*(bulat>.5?vec2(min(src.x,src.y)):vec2(length(src)));
  vec2 n=k/src;n.x*=cermin;vec3 c=texture2D(t,vec2(n.x*.5+.5,n.y*.5+.5)).rgb;
  c*=1.-.62*gelap;c=mix(c,c*c*(3.-2.*c),.5*gelap);c*=1.-.45*gelap*smoothstep(.45,1.,r);
  if(bulat>.5){float e=1.-smoothstep(.985,.995,r);c*=e*(1.-.35*smoothstep(.8,1.,r));}
  gl_FragColor=vec4(c,1.);}`;
const jepit=(n,a,b)=>Math.min(b,Math.max(a,Number.isFinite(+n)?+n:a));
/* Pasang ke satu kanvas (untuk pratinjau langsung). Mengembalikan null bila WebGL tidak ada: pemanggil memakai gambar asli. */
function buat(cv){
  const gl=cv.getContext("webgl",{alpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)return null;
  const sh=(j,s)=>{const x=gl.createShader(j);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x};
  const P=gl.createProgram();gl.attachShader(P,sh(gl.VERTEX_SHADER,VS));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(P);gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const l=gl.getAttribLocation(P,"p");gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);const U=n=>gl.getUniformLocation(P,n);
  return{gambar(sumber,w,h,o){o=o||{};
    const b=o.gaya!=="penuh",sk=Math.min(1,(o.maks||2600)/Math.max(w,h)),W=Math.round((b?Math.min(w,h):w)*sk),H=Math.round((b?Math.min(w,h):h)*sk);
    if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}gl.viewport(0,0,W,H);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,sumber);
    gl.uniform2f(U("src"),w/Math.max(w,h),h/Math.max(w,h));gl.uniform2f(U("keluar"),b?1:w/Math.max(w,h),b?1:h/Math.max(w,h));
    gl.uniform1f(U("a"),jepit(o.lengkung===undefined?64:o.lengkung,35,78)*Math.PI/180);gl.uniform1f(U("bulat"),b?1:0);gl.uniform1f(U("cermin"),o.cermin?-1:1);gl.uniform1f(U("gelap"),jepit(o.gelap,0,1));
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return cv}};
}
/* Foto jadi: kanvas 2D BARU (bisa dipakai getImageData oleh filter warna). Tanpa WebGL: null. */
let mesin=null;
function terapkan(sumber,w,h,opsi){
  if(!mesin){const c=document.createElement("canvas");try{mesin=buat(c)}catch(e){mesin=null}if(!mesin)return null}
  const hasil=mesin.gambar(sumber,w,h,opsi),k=document.createElement("canvas");k.width=hasil.width;k.height=hasil.height;k.getContext("2d").drawImage(hasil,0,0);return k;
}
g.BoothFisheye={buat,terapkan};
})(window);
