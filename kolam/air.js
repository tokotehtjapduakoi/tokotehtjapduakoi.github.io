/* Air beriak di halaman pembuka Kolam Koi (hanya latar; tulisan, logo, dan tombol ada di atasnya).
   Rumus pantulan cahaya airnya dari shader "Water", Paper Shaders 0.0.84 (@paper-design/shaders),
   Copyright 2026 Paper, Apache License 2.0, https://shaders.paper.design. Diubah: tanpa gambar, warna Koi, WebGL 1.
   Tanpa WebGL, di mode ringan, atau saat pengunjung mematikan gerakan: kanvas tidak dibuat, latar tetap seperti biasa. */
(function (g) {
  "use strict";
  var SHADER = "precision highp float;uniform vec2 u_ukuran;uniform float u_skala,u_t;" +
    "vec3 permute(vec3 x){return mod(((x*34.)+1.)*x,289.);}" +
    "float snoise(vec2 v){const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);" +
    "vec2 i=floor(v+dot(v,C.yy)),x0=v-i+dot(i,C.xx),i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.);" +
    "vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.)),m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;" +
    "vec3 x=2.*fract(p*C.www)-1.,h=abs(x)-.5,ox=floor(x+.5),a0=x-ox;m*=1.79284291400159-.85373472095314*(a0*a0+h*h);" +
    "vec3 k;k.x=a0.x*x0.x+h.x*x0.y;k.yz=a0.yz*x12.xz+h.yz*x12.yw;return 130.*dot(m,k);}" +
    "float kaustik(vec2 uv,float t,float s){vec2 n=vec2(.1),N=vec2(.1);float c=cos(.5),d=sin(.5);mat2 m=mat2(c,d,-d,c);" +
    "for(int j=0;j<6;j++){float f=float(j);uv*=m;n*=m;vec2 q=uv*s+f+n+(.5+.5*f)*(mod(f,2.)-1.)*t;n+=sin(q);N+=cos(q)/s;s*=1.1;}return N.x+N.y+1.;}" +
    "void main(){vec2 uv=gl_FragCoord.xy/u_ukuran,p=(gl_FragCoord.xy-.5*u_ukuran)/u_skala/34.;" +
    "float w=snoise((.3+.1*sin(u_t))*.1*p+vec2(0.,.4*u_t));vec2 o=.35*vec2(1.,-1.)*w;" +
    "float k=kaustik(p+o,2.*u_t,1.5)+.5*kaustik(p+2.*o,1.5*u_t,2.);k*=k;" +
    "float c=smoothstep(4.,18.,k),a=(.04+.3*c*c)*mix(.42,1.,smoothstep(.28,.55,uv.y))*mix(1.,.12,smoothstep(.78,.90,uv.y));" + // lebih tenang di belakang judul, tulisan, dan tombol
    "gl_FragColor=vec4(mix(vec3(.42,.82,.66),vec3(.93,.96,.78),c)*a,a);}";
  var kanvas = null, gl, uUkuran, uSkala, uT, waktu = 0, lalu = 0, raf = 0, terlihat = false, mati = false, mata = null, ukur = null;
  function ringan() { return matchMedia("(prefers-reduced-motion: reduce)").matches || !!(g.Gerak && g.Gerak.ringan && g.Gerak.ringan()); }
  function buat() {
    kanvas = document.createElement("canvas"); kanvas.className = "air-riak";
    gl = kanvas.getContext("webgl", { antialias: false, depth: false, stencil: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    var pr = gl.createProgram();
    [[gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"], [gl.FRAGMENT_SHADER, SHADER]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); gl.attachShader(pr, s);
    });
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    uUkuran = gl.getUniformLocation(pr, "u_ukuran"); uSkala = gl.getUniformLocation(pr, "u_skala"); uT = gl.getUniformLocation(pr, "u_t");
    kanvas.addEventListener("webglcontextlost", padam);
    g.addEventListener("gerak-ringan", padam); // HP ternyata lambat: kembali ke latar biasa
    document.addEventListener("visibilitychange", atur);
    return true;
  }
  function padam() { mati = true; cancelAnimationFrame(raf); raf = 0; if (mata) mata.disconnect(); if (ukur) ukur.disconnect(); if (kanvas) kanvas.remove(); }
  function ubahUkuran() {
    var l = kanvas.clientWidth, t = kanvas.clientHeight; if (!l || !t) return;
    var s = Math.min(1, Math.sqrt(120000 / (l * t))); // cukup 120 ribu titik: cahaya air memang lembut, HP tetap dingin
    kanvas.width = Math.round(l * s); kanvas.height = Math.round(t * s);
    gl.viewport(0, 0, kanvas.width, kanvas.height); gl.uniform2f(uUkuran, kanvas.width, kanvas.height); gl.uniform1f(uSkala, s); gambar();
  }
  function gambar() { gl.uniform1f(uT, 20 + waktu * 0.00022); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function langkah(t) {
    raf = requestAnimationFrame(langkah);
    if (t - lalu < 31) return; // 30 gambar per detik
    waktu += Math.min(t - lalu, 100); lalu = t; gambar();
  }
  function atur() {
    var jalan = !mati && terlihat && !document.hidden && kanvas.isConnected;
    if (jalan && !raf) { lalu = performance.now(); raf = requestAnimationFrame(langkah); }
    if (!jalan && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  // Dipanggil tiap halaman pembuka digambar ulang; satu kanvas dipakai terus supaya WebGL tidak menumpuk.
  function pasang(hero) {
    var air = hero && hero.querySelector(".hero-air"); if (!air || mati || ringan()) return;
    try {
      if (!kanvas && !buat()) { mati = true; return; }
      air.insertBefore(kanvas, air.querySelector(".cahaya").nextSibling);
      if (mata) mata.disconnect(); if (ukur) ukur.disconnect();
      mata = new IntersectionObserver(function (e) { terlihat = e[e.length - 1].isIntersecting; atur(); }); mata.observe(kanvas);
      ukur = new ResizeObserver(ubahUkuran); ukur.observe(kanvas);
    } catch (e) { padam(); }
  }
  g.AirKolam = { pasang: pasang, jalan: function () { return !!raf; } };
})(window);
