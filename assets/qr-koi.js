/* QR bergaya Koi: titik membulat hijau tua, mata QR marun, cap teh di tengah. Bukan untuk QRIS pembayaran.
   Perlu kolam/vendor/qrcode-generator. Dasar terang dan ruang kosong 4 kotak sudah termasuk; jangan dibalik warnanya. */
(function(g){
const TEH="M33 -40Q34 -41 35 -42Q35 -43 36 -44Q37 -45 37 -45Q38 -45 40 -42Q43 -40 45 -38Q48 -35 48 -35Q47 -33 45 -33H23V-30Q23 -29 23 -28L23 -25Q23 -24 20 -23Q17 -22 13 -22Q10 -22 10 -24Q10 -25 11 -29V-33H-12V-30Q-11 -29 -11 -27L-11 -24Q-11 -23 -14 -22Q-18 -21 -21 -21Q-24 -21 -24 -23Q-23 -24 -23 -29V-33H-31Q-38 -33 -46 -31L-48 -37Q-43 -36 -34 -36H-23Q-23 -45 -24 -50Q-16 -48 -12 -47Q-9 -46 -9 -45Q-9 -45 -10 -44L-12 -43V-36H11Q11 -45 10 -50Q19 -48 22 -47Q25 -46 25 -45Q25 -45 24 -44L23 -43V-36H30ZM-48 16 -49 14Q-40 10 -31 2Q-22 -6 -16 -14Q-10 -23 -8 -30L10 -25Q10 -24 9 -24Q8 -23 5 -23Q12 -15 23 -9Q35 -4 49 -1V0Q45 2 43 5Q40 8 40 12Q27 7 17 -1Q8 -10 4 -22Q-3 -10 -18 0Q-32 11 -48 16ZM14 6Q15 5 16 4Q17 3 17 2Q18 2 18 2Q19 2 21 4Q24 6 26 8Q28 10 28 11Q28 13 26 13H6V24Q6 38 6 46Q6 47 2 49Q-1 50 -4 50Q-6 50 -6 49Q-7 49 -7 48Q-6 38 -6 25V13H-14Q-21 13 -28 14L-31 9Q-25 9 -16 10H-6Q-6 0 -7 -5Q1 -3 5 -2Q8 -1 8 0Q8 0 7 1L6 2V10H12ZM-15 21Q-9 23 -9 25Q-9 25 -10 25L-12 26Q-17 32 -25 38Q-33 43 -41 46L-42 45Q-37 41 -32 35Q-29 31 -26 25Q-24 20 -23 16ZM10 19Q20 21 26 24Q32 27 35 31Q38 34 38 38Q38 41 36 43Q35 44 32 44Q30 44 28 43Q26 37 20 31Q15 25 9 20Z";
g.qrKoi=function(teks,alt){
  const q=g.qrcode(0,"Q");q.addData(teks);q.make();const n=q.getModuleCount(),m=4,L=n+2*m,t=n/2,s=n<45?2.5:0; // QR 45 kotak ke atas punya pola penanda di tengah: tanpa cap
  const mata=(r,c)=>(r<7&&(c<7||c>=n-7))||(r>=n-7&&c<7),cap=(r,c)=>Math.abs(r+.5-t)<=s&&Math.abs(c+.5-t)<=s;
  const D=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&!mata(r,c)&&!cap(r,c)&&q.isDark(r,c);
  let p="";
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(D(r,c)){const a=D(r-1,c),b=D(r,c+1),d=D(r+1,c),k=D(r,c-1),R=.46,x=c+m,y=r+m,
    tl=a||k?0:R,tr=a||b?0:R,br=d||b?0:R,bl=d||k?0:R,q=(e,h,v)=>e?`a${R} ${R} 0 0 1 ${h} ${v}`:"";
    p+=`M${x+tl} ${y}H${x+1-tr}${q(tr,R,R)}V${y+1-br}${q(br,-R,R)}H${x+bl}${q(bl,-R,-R)}V${y+tl}${q(tl,R,-R)}Z`}
  const M=(x,y)=>`<rect x="${x+.5}" y="${y+.5}" width="6" height="6" rx="1.9" fill="none" stroke="#6E1C26"/><rect x="${x+2}" y="${y+2}" width="3" height="3" rx="1" fill="#6E1C26"/>`;
  const o=t+m;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${L}" role="img" aria-label="${alt||"Kode QR"}"><rect width="${L}" height="${L}" fill="#FFFDF8"/><path d="${p}" fill="#0E4D32"/>${M(m,m)}${M(m+n-7,m)}${M(m,m+n-7)}${s?`<rect x="${o-2.1}" y="${o-2.1}" width="4.2" height="4.2" rx=".9" fill="#B3261E"/><path transform="translate(${o} ${o}) scale(.031)" d="${TEH}" fill="#F6EFDF"/>`:""}</svg>`};
})(typeof window!=="undefined"?window:globalThis);
