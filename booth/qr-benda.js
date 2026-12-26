/* QR yang menjadi benda: dipakai standing.html (lantai tegel) dan qr-meja.html (meja mahjong).
   Beda terang di dalam satu warna (celah, kilau, hiasan mata) dijaga di bawah 20 dari 255; lebih dari itu QR gagal dibaca dari dekat. */
const Q=u=>{const q=qrcode(0,"Q");q.addData(u);q.make();const n=q.getModuleCount(),t=(n-7)/2;const mata=(r,c)=>(r<7&&(c<7||c>=n-7))||(r>=n-7&&c<7),cap=(r,c)=>r>=t&&r<t+7&&c>=t&&c<t+7;
 return {n,t,D:(r,c)=>r>=0&&c>=0&&r<n&&c<n&&q.isDark(r,c)&&!mata(r,c)&&!cap(r,c)}};
const acak=(a,b)=>{const x=Math.sin(a*127.1+b*311.7)*43758.5453;return x-Math.floor(x)};
const cap=(n,w)=>`<rect x="${n/2-w/2}" y="${n/2-w/2}" width="${w}" height="${w}" rx="1.1" fill="#B3261E"/><text x="${n/2}" y="${n/2+1.62}" text-anchor="middle" font-family="Shippori Mincho" font-weight="700" font-size="4.6" fill="#FFFDF8">\u8336</text>`;
const sudut=n=>[[0,0],[n-7,0],[0,n-7]];
