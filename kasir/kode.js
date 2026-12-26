/* Kode klaim Kolam Koi: dibuat di HP, ditampilkan XXXXX-XXXXX, dibuat QR dan teks nota ke WA toko. */
(function(g){
"use strict";
const ALFABET="ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 31 karakter
const BATAS=248; // 31*8: byte >= 248 dibuang supaya sebaran sama rata
function buat(){let k="";
  while(k.length<10){const b=new Uint8Array(16);g.crypto.getRandomValues(b);
    for(const x of b){if(x<BATAS&&k.length<10)k+=ALFABET[x%31]}}
  return k}
const normal=s=>String(s??"").toUpperCase().replace(/[^A-Z0-9]/g,"");
const tampil=k=>{const n=normal(k);return n.slice(0,5)+"-"+n.slice(5)};
const urlKlaim=k=>((g.KASIR_CONFIG||{}).kolamUrl||"")+"?kode="+tampil(k);
// Nota online (/nota/, di sebelah /kolam/): rincian nota + tombol tarik kartu koi, dibuka dengan kode klaim yang sama.
const urlNota=k=>((g.KASIR_CONFIG||{}).kolamUrl||"").replace(/kolam\/?$/,"nota/")+"?kode="+tampil(k);
// WhatsApp ke pelanggan (bukan ke toko): nomor opsional (08.. / 62..), tanpa nomor = pelanggan memilih kontak di WhatsApp.
function linkWaPelanggan(hp,{no,total,kode}){const n=String(hp||"").replace(/\D/g,"").replace(/^0/,"62");
  const teks=`Halo Kak, ini notanya dari Toko Teh Tjap Dua Koi.

${no?`Nota: *${no}*
`:""}Total: *${rp(total)}* (lunas)`+(kode?`

Lihat nota & tarik kartu koi:
${urlNota(kode)}`:"");
  return `https://wa.me/${/^62\d{8,13}$/.test(n)?n:""}?text=${encodeURIComponent(teks)}`}
// QR nota: jendela karavan malam di layar (berwarna), karavan garis hitam di struk (bingkai qr-karavan.png, lihat cetak.js).
// Ruang kosong 4 kotak di tiap sisi selalu bersih. BAWAH digambar sebelum QR, ATAS (tenda dan papan nama) sesudahnya.
const KARAVAN=[`<defs><linearGradient id="kq-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1236"/><stop offset=".5" stop-color="#4a2150"/><stop offset="1" stop-color="#7a3140"/></linearGradient><radialGradient id="kq-c"><stop offset="0" stop-color="#FFC860" stop-opacity=".6"/><stop offset="1" stop-color="#FFC860" stop-opacity="0"/></radialGradient><clipPath id="kq-k"><rect width="340" height="496" rx="22"/></clipPath><g id="kq-l"><path d="M20 0V7" stroke="#E9BE55" stroke-width="2.4"/><ellipse cx="20" cy="23" rx="17" ry="15.5" fill="#F04A32" stroke="#1F2A25" stroke-width="2.2"/><ellipse cx="20" cy="23" rx="8.5" ry="15.5" fill="#FFD070"/><path d="M20 8V38M11.5 10Q4 23 11.5 36M28.5 10Q36 23 28.5 36" stroke="#C2331F" stroke-width="1.5" fill="none"/><path d="M12 6h16v4.5H12zM12 35.5h16V40H12z" fill="#E9BE55" stroke="#1F2A25" stroke-width="1.5"/><path d="M16 40v8M20 40v11M24 40v8" stroke="#E9BE55" stroke-width="2.2"/><ellipse cx="20" cy="23" rx="5" ry="11" fill="#FFF3C4"/></g><path id="kq-t" d="M813 762Q819 770 826 781Q834 792 839 798Q844 803 848 803Q854 803 879 782Q904 761 926 738Q948 715 948 708Q945 692 922 692H712V665Q713 656 713 644L716 617Q713 605 684 596Q656 586 618 586Q595 586 595 606Q597 615 600 656V692H391V663Q392 654 392 640L395 612Q392 600 363 590Q334 581 299 581Q276 581 276 601Q278 612 281 655V692H205Q140 691 67 678L43 729Q98 723 176 721H281Q281 805 273 854Q353 836 384 826Q414 815 414 808Q414 805 407 800L391 789V721H600Q600 805 592 854Q674 836 705 826Q736 815 736 808Q736 805 729 800L712 789V721H786ZM43 234 38 246Q125 292 207 364Q289 436 347 516Q405 596 424 664L596 622Q594 612 583 606Q572 601 549 599Q608 520 720 469Q832 418 961 394V379Q926 368 903 336Q880 304 873 266Q750 316 663 396Q576 476 534 588Q467 477 333 380Q199 283 43 234ZM636 330Q641 336 648 347Q656 358 660 363Q665 368 669 368Q675 368 700 348Q724 329 746 308Q768 286 768 279Q764 263 741 263H553V155Q556 20 560 -54Q554 -65 522 -77Q491 -89 462 -89Q447 -89 440 -83Q432 -77 432 -69Q439 28 441 145V263H368Q306 262 236 249L211 300Q266 294 344 292H441Q441 378 433 427Q513 409 544 398Q575 388 575 381Q575 378 568 373L553 363V292H610ZM358 188Q414 161 414 151Q414 146 404 144L386 140Q339 81 266 28Q192 -25 109 -54L102 -42Q149 -5 194 53Q225 93 250 142Q275 192 284 233ZM596 201Q686 188 744 159Q803 130 830 94Q856 59 856 25Q856 -2 840 -20Q825 -37 801 -37Q785 -37 763 -26Q740 29 690 88Q641 148 588 194Z"/></defs><g clip-path="url(#kq-k)"><path fill="url(#kq-g)" d="M0 0h340v496H0z"/><g fill="#FFE9B8"><circle cx="240.3" cy="67" r="0.9" opacity="0.4"/><circle cx="233.1" cy="79.6" r="1.5" opacity="1"/><circle cx="187.4" cy="36.5" r="1.3" opacity="0.5"/><circle cx="28" cy="57.6" r="1.3" opacity="0.7"/><circle cx="335.6" cy="10.8" r="1.4" opacity="0.9"/><circle cx="83.4" cy="53.4" r="1.6" opacity="1"/><circle cx="162.6" cy="14.7" r="1.3" opacity="0.6"/><circle cx="291.3" cy="90.9" r="0.9" opacity="0.9"/><circle cx="335.7" cy="29.4" r="0.9" opacity="0.8"/><circle cx="105.5" cy="74.8" r="1.2" opacity="0.8"/><circle cx="300.6" cy="32.4" r="1.1" opacity="0.9"/><circle cx="248" cy="7" r="0.7" opacity="1"/><circle cx="237.2" cy="53.1" r="1" opacity="0.8"/><circle cx="272.4" cy="46" r="1.3" opacity="0.6"/><circle cx="334.6" cy="11.7" r="0.8" opacity="0.6"/><circle cx="254.7" cy="13.4" r="1.6" opacity="0.8"/><circle cx="113.6" cy="68.4" r="0.8" opacity="0.7"/><circle cx="87.8" cy="3" r="1.3" opacity="0.5"/><circle cx="208.4" cy="6" r="0.9" opacity="0.7"/><circle cx="155.3" cy="43.5" r="1.4" opacity="0.8"/><circle cx="31.2" cy="40.6" r="1.6" opacity="0.5"/><circle cx="152.2" cy="43.8" r="0.7" opacity="1"/><circle cx="251" cy="42.1" r="0.9" opacity="0.5"/><circle cx="82.6" cy="25.7" r="1.2" opacity="0.8"/><circle cx="324.4" cy="56.9" r="1.3" opacity="0.6"/><circle cx="58.7" cy="24.9" r="1.4" opacity="0.9"/><circle cx="253.7" cy="48.7" r="0.8" opacity="1"/><circle cx="112.1" cy="80.2" r="0.9" opacity="0.5"/><circle cx="261.9" cy="24.5" r="1.1" opacity="0.6"/><circle cx="335.9" cy="85.3" r="1.1" opacity="0.7"/><circle cx="47.2" cy="44.3" r="0.9" opacity="0.8"/><circle cx="106.8" cy="7.5" r="0.9" opacity="0.9"/><circle cx="188.4" cy="20.4" r="1.1" opacity="0.5"/><circle cx="226.9" cy="77.7" r="1.1" opacity="0.6"/></g><path d="M-5 26Q170 72 345 26" fill="none" stroke="#2A1410" stroke-width="2.5"/><path fill="#2b1a1e" d="M0 458h340v38H0z"/><path d="M0 478H340" stroke="#C9A24B" stroke-width="2" stroke-dasharray="16 10" opacity=".5"/><g fill="#1d1416" stroke="#2A1410" stroke-width="3"><circle cx="78" cy="454" r="24"/><circle cx="262" cy="454" r="24"/><rect x="16" y="122" width="308" height="326" rx="16" fill="#7A1F2B"/><rect x="16" y="398" width="308" height="50" rx="12" fill="#F6EFDF"/></g><path fill="#C9A24B" d="M67 449h22a11 11 0 0 1-22 0zM251 449h22a11 11 0 0 1-22 0z"/><circle cx="34" cy="54" r="30" fill="url(#kq-c)"/><use href="#kq-l" transform="translate(17 33) scale(.85 .92)"/><circle cx="102" cy="67" r="30" fill="url(#kq-c)"/><use href="#kq-l" transform="translate(85 46) scale(.85 .92)"/><circle cx="170" cy="72" r="30" fill="url(#kq-c)"/><use href="#kq-l" transform="translate(153 51) scale(.85 .92)"/><circle cx="238" cy="67" r="30" fill="url(#kq-c)"/><use href="#kq-l" transform="translate(221 46) scale(.85 .92)"/><circle cx="306" cy="54" r="30" fill="url(#kq-c)"/><use href="#kq-l" transform="translate(289 33) scale(.85 .92)"/><path d="M35 156v26" stroke="#C9A24B" stroke-width="2"/><g transform="translate(21 178) scale(.235 .26)"><path d="M60 0V24" fill="none" stroke="#C9A24B" stroke-width="4"/><path d="M42 158V212M51 158V212M60 158V212M69 158V212M78 158V212" fill="none" stroke="#C9A24B" stroke-width="3"/><ellipse cx="60" cy="90" rx="56" ry="62" fill="#B3261E"/><path d="M60 28V152M38 31Q16 90 38 149M82 31Q104 90 82 149" fill="none" stroke="#7E1A15" stroke-width="3"/><path d="M36 22H84V36H36ZM36 146H84V160H36Z" fill="#C9A24B"/><use href="#kq-t" transform="translate(33 109) scale(.054 -.054)" fill="#EBCF8E"/></g><path d="M27 268h16v104h-16z" fill="#5c141e" stroke="#C9A24B" stroke-width="1.5"/><use href="#kq-t" transform="translate(28 325.5) scale(.015 -.015)" fill="#F6DFA0"/><path d="M304 156v26" stroke="#C9A24B" stroke-width="2"/><g transform="translate(290 178) scale(.235 .26)"><path d="M60 0V24" fill="none" stroke="#C9A24B" stroke-width="4"/><path d="M42 158V212M51 158V212M60 158V212M69 158V212M78 158V212" fill="none" stroke="#C9A24B" stroke-width="3"/><ellipse cx="60" cy="90" rx="56" ry="62" fill="#B3261E"/><path d="M60 28V152M38 31Q16 90 38 149M82 31Q104 90 82 149" fill="none" stroke="#7E1A15" stroke-width="3"/><path d="M36 22H84V36H36ZM36 146H84V160H36Z" fill="#C9A24B"/><use href="#kq-t" transform="translate(33 109) scale(.054 -.054)" fill="#EBCF8E"/></g><path d="M296 268h16v104h-16z" fill="#5c141e" stroke="#C9A24B" stroke-width="1.5"/><use href="#kq-t" transform="translate(297 325.5) scale(.015 -.015)" fill="#F6DFA0"/><rect x="6" y="116" width="328" height="15" rx="7.5" fill="#C9A24B" stroke="#2A1410" stroke-width="2.5"/><rect x="48" y="157" width="244" height="244" rx="13" fill="#0E4D32" stroke="#2A1410" stroke-width="2.5"/><rect x="57" y="166" width="226" height="226" rx="7" fill="#FFF6DD"/>`,
  `<g stroke="#2A1410" stroke-width="2.5"><path fill="#B3262E" d="M12 126h35.1v24a17.6 11 0 0 1-35.1 0zM82.2 126h35.1v24a17.6 11 0 0 1-35.1 0zM152.4 126h35.1v24a17.6 11 0 0 1-35.1 0zM222.7 126h35.1v24a17.6 11 0 0 1-35.1 0zM292.9 126h35.1v24a17.6 11 0 0 1-35.1 0z"/><path fill="#F6EFDF" d="M47.1 126h35.1v24a17.6 11 0 0 1-35.1 0zM117.3 126h35.1v24a17.6 11 0 0 1-35.1 0zM187.6 126h35.1v24a17.6 11 0 0 1-35.1 0zM257.8 126h35.1v24a17.6 11 0 0 1-35.1 0z"/></g><text x="170" y="431" text-anchor="middle" font-family="Oswald,Arial Narrow,sans-serif" font-weight="700" font-size="22" letter-spacing="1.5" fill="#7A1F2B">TOKO TEH TJAP DUA KOI</text></g>`];
// Isi QR, satuan satu kotak: titik bersebelahan menyatu, sudut membulat hanya bila kedua sisinya kosong.
function qrIsi(text,R=.5){const q=g.qrcode(0,"M");q.addData(text);q.make();const n=q.getModuleCount(),mata=[[0,0],[n-7,0],[0,n-7]],
    diMata=(r,c)=>mata.some(([x,y])=>c>=x&&c<x+7&&r>=y&&r<y+7),D=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&!diMata(r,c)&&q.isDark(r,c),B=[];
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(D(r,c)){const a=D(r-1,c),b=D(r+1,c),k=D(r,c-1),l=D(r,c+1),u=(p,z)=>p||z?0:R;
    B.push([c,r,1,1,[u(a,k),u(a,l),u(b,l),u(b,k)],1])}
  for(const [x,y] of mata)B.push([x,y,7,7,[1.4,1.4,1.4,1.4],1],[x+1,y+1,5,5,[1,1,1,1],0],R<.5?[x+2,y+2,3,3,[.6,.6,.6,.6],2]:[x+1.9,y+1.9,3.2,3.2,[1.6,1.6,1.6,1.6],2]); // struk: tengah kotak, tahan tinta pudar
  return {n,B}}
// Hitam-putih untuk printer: s titik per kotak, sudut lebih rapat supaya titik tunggal tetap tebal.
function qrTitik(text,s){const {n,B}=qrIsi(text,.3),w=(n+8)*s,D=new Uint8Array(w*w);
  for(const [x0,y0,l,t,R,c] of B){const x=x0+4,y=y0+4;for(let py=Math.floor(y*s);py<(y+t)*s;py++)for(let px=Math.floor(x*s);px<(x+l)*s;px++){
    const u=(px+.5)/s-x,v=(py+.5)/s-y;if(u<0||v<0||u>l||v>t)continue;
    const kn=u>l/2,bw=v>t/2,r=R[bw?(kn?2:3):(kn?1:0)],a=r-(kn?l-u:u),b=r-(bw?t-v:v);
    if(a>0&&b>0&&a*a+b*b>r*r)continue;D[py*w+px]=c?1:0}}
  return {w,h:w,hitam:(x,y)=>x>=0&&y>=0&&x<w&&y<w&&!!D[y*w+x]}}
function qrSvg(text){const {n,B}=qrIsi(text),f=z=>+z.toFixed(2),bs=(r,ex,ey)=>r?`a${r} ${r} 0 0 1 ${f(ex*r)} ${f(ey*r)}`:"",
    d=w=>B.filter(b=>w(b)).map(([x,y,l,t,[a,b,c,e]])=>`M${f(x+a)} ${f(y)}H${f(x+l-b)}${bs(b,1,1)}V${f(y+t-c)}${bs(c,-1,1)}H${f(x+e)}${bs(e,-1,-1)}V${f(y+a)}${bs(a,1,-1)}z`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 496" role="img" aria-label="QR nota dan kartu koi">${KARAVAN[0]}<g transform="translate(57 166) scale(${226/(n+8)}) translate(4 4)"><path fill="#2A1410" d="${d(b=>b[5]===1)}"/><path fill="#FFF6DD" d="${d(b=>!b[5])}"/><path fill="#B3262E" d="${d(b=>b[5]===2)}"/></g>${KARAVAN[1]}</svg>`}
const rp=n=>"Rp"+Math.round(Number(n)||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,".");
// Teks yang terisi di WhatsApp pelanggan (chat ke nomor WA toko). no kosong = nota masih antre offline.
// lines: [{qty, item, variant}]. kode kosong atau total 0 = tanpa baris "Tarik kartu koi".
function teksNotaToko({no,lines,total,kode}){
  const baris=(lines||[]).map(l=>`${l.qty}× ${l.item} ${l.variant}`).join(", ");
  const kepala=`Halo Tjap Dua Koi! Nota saya ${no||"nota baru"} · ${baris} · ${rp(total)}.`;
  return Number(total)>0&&kode?kepala+"\nTarik kartu koi: "+urlKlaim(kode):kepala}
// Nomor antrean = urutan nota harian per cabang (K261125-007 -> 7; awalan = kode cabang). Nota uji/antre offline: null.
const antrean=no=>{const m=/^[A-Z0-9]{1,3}\d{6}-(\d+)$/.exec(String(no||""));return m?parseInt(m[1],10):null};
const linkWaToko=teks=>`https://wa.me/${(g.KASIR_CONFIG||{}).waNomor||""}?text=${encodeURIComponent(teks)}`;
const waNomorAda=()=>!!((g.KASIR_CONFIG||{}).waNomor);
// Uang yang biasa diberikan pembeli: total dibulatkan ke atas ke 5rb, 10rb, 20rb, 50rb, 100rb (tanpa yang sama dengan uang pas), maks 4.
function nominalCepat(total){const t=Math.max(0,Number(total)||0),out=[];
  for(const k of [5000,10000,20000,50000,100000]){let n=Math.ceil(t/k)*k;if(n<=t)n=t+k;if(!out.includes(n))out.push(n)} // total sudah bulat: pecahan berikutnya
  return out.sort((a,b)=>a-b).slice(0,4)}
// Lencana tombol menu: "habis" bila semua ukuran habis, "tipis" bila ada ukuran yang stoknya tinggal sedikit (data server).
const ada=(daftar,id)=>(daftar||[]).some(x=>String(x)===String(id));
function lencanaMenu(item,soldOut,lowStock){const vs=(item&&item.variants)||[];
  if(vs.length&&vs.every(v=>ada(soldOut,v.id)))return "habis";
  return vs.some(v=>ada(lowStock,v.id)&&!ada(soldOut,v.id))?"tipis":""}
// Takaran: resep gram per ukuran ({variant_id: [{name, qty, unit}]}).
const teksResep=r=>(r||[]).map(x=>`${x.name} ${x.qty} ${x.unit}`).join(" · ");
function daftarLatihan(items,recipes){const R=recipes||{},out=[];
  for(const it of items||[])for(const v of it.variants||[])if((R[v.id]||[]).length)out.push({nama:`${it.name} ${v.name}`,teks:teksResep(R[v.id])});
  return out}
// Stok kasir dimuat di latar: gambar ulang layar hanya bila datanya berubah, daftar menu sedang tampil, dan kru tidak sedang mengetik
// (gambar ulang di tengah form Buka/Tutup toko menghapus isian kru).
function perluGambarStok(lama,baru,o){return !!(o&&o.adaMenu&&!o.mengetik)&&JSON.stringify(lama)!==JSON.stringify(baru)}
// Perpanjang malam ini (pos_malam_ini): jam WITA "02.00", tengah malam ditulis "24.00" seperti cara toko menyebutnya.
const jamMalam=t=>{const s=new Date(new Date(t).getTime()+8*36e5).toISOString().slice(11,16).replace(":",".");return s==="00.00"?"24.00":s};
// Pilihan jam untuk kru yang dicentang: tambah = satu jam sesudah jam selesai paling malam; pilihan = jam bulat sesudah jadwal, maks 6.
function pilihanMalam(orang,batas,kini){const J=36e5,b=new Date(batas).getTime(),ms=t=>t?new Date(t).getTime():0,bulat=t=>Math.floor(t/J)*J;
  const jadwal=Math.max(0,...orang.map(o=>ms(o.jadwal_sampai)))||bulat(kini),akhir=Math.max(jadwal,...orang.map(o=>ms(o.sampai)));
  const pilihan=[];for(let t=bulat(jadwal)+J;t<=b&&pilihan.length<6;t+=J)pilihan.push(new Date(t).toISOString());
  const t=bulat(akhir)+J;return {tambah:t<=b?new Date(t).toISOString():null,pilihan}}
const K={jamMalam,pilihanMalam,buat,tampil,normal,urlKlaim,urlNota,linkWaPelanggan,qrSvg,qrTitik,teksNotaToko,linkWaToko,waNomorAda,rp,antrean,nominalCepat,lencanaMenu,teksResep,daftarLatihan,perluGambarStok};
g.KasirKode=K;
if(typeof module==="object"&&module.exports)module.exports=K;
})(typeof globalThis!=="undefined"?globalThis:window);
