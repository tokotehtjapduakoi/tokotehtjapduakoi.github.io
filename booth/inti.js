/* iPadBooth · logika murni (tanpa DOM): layout cetak, filter piksel, bahasa, util.
   Dipakai kiosk (booth.js, komposisi.js), halaman QR, dan uji Node (_uji/test_booth_inti.mjs). */
(function(g){
"use strict";

/* ---------- Layout cetak 300 dpi ----------
   strip = 2x6 inci (600x1800), single/grid = 4x6 inci (1200x1800). Footer = area merek. */
const LAYOUT={
  single:{shots:1,w:1200,h:1800},
  strip2:{shots:2,w:600,h:1800},
  strip3:{shots:3,w:600,h:1800},
  strip4:{shots:4,w:600,h:1800},
  grid4:{shots:4,w:1200,h:1800},
  receipt:{shots:1,w:600,h:1300}, // struk thermal 2 inci
  card:{shots:1,w:744,h:1039},    // kartu 63x88 mm @300dpi
  poster:{shots:1,w:1200,h:1800}, // Koi Scene Memory: poster film 4x6
  tiket:{shots:1,w:1800,h:700}    // Koi Music Memory: tiket konser 6x2.3 inci
};
const LAYOUT_URUT=["single","strip2","strip3","strip4","grid4","receipt","card","poster","tiket"];
const LAYOUT_PENUH=["poster","tiket"]; // foto memenuhi area; teks ditumpuk di atas foto

function tataLetak(nama){
  const L=LAYOUT[nama];if(!L)throw new Error("Layout tidak dikenal: "+nama);
  if(nama==="receipt")return {w:L.w,h:L.h,shots:1,margin:36,slots:[{x:56,y:250,w:488,h:488}],footer:{x:0,y:770,w:L.w,h:L.h-770}};
  if(nama==="poster")return {w:L.w,h:L.h,shots:1,margin:0,slots:[{x:0,y:0,w:1200,h:1800}],footer:{x:0,y:1100,w:L.w,h:700}};
  if(nama==="tiket")return {w:L.w,h:L.h,shots:1,margin:40,slots:[{x:40,y:40,w:560,h:620}],footer:{x:640,y:40,w:1120,h:620}};
  if(nama==="card")return {w:L.w,h:L.h,shots:1,margin:34,slots:[{x:58,y:122,w:628,h:500}],footer:{x:0,y:640,w:L.w,h:L.h-640}};
  const strip=L.w===600,m=strip?36:60,gap=strip?18:30,footer=strip?300:320;
  const slots=[];const areaH=L.h-m-footer;
  if(nama==="grid4"){
    const sw=(L.w-2*m-gap)/2,sh=(areaH-gap)/2;
    for(let r=0;r<2;r++)for(let c=0;c<2;c++)slots.push({x:m+c*(sw+gap),y:m+r*(sh+gap),w:sw,h:sh});
  }else{
    const n=L.shots,sh=(areaH-(n-1)*gap)/n,sw=L.w-2*m;
    for(let i=0;i<n;i++)slots.push({x:m,y:m+i*(sh+gap),w:sw,h:sh});
  }
  const bulat=r=>({x:Math.ceil(r.x),y:Math.ceil(r.y),w:Math.floor(r.w),h:Math.floor(r.h)}); // tak pernah melewati footer
  return {w:L.w,h:L.h,shots:L.shots,margin:m,slots:slots.map(bulat),footer:bulat({x:0,y:L.h-footer,w:L.w,h:footer})};
}

/* Potongan sumber supaya gambar sw x sh menutupi kotak tujuan tanpa gepeng (object-fit: cover). */
function potongCover(sw,sh,dw,dh){
  const rs=sw/sh,rd=dw/dh;
  if(rs>rd){const w=sh*rd;return {sx:(sw-w)/2,sy:0,sw:w,sh:sh}}
  const h=sw/rd;return {sx:0,sy:(sh-h)/2,sw:sw,sh:h};
}

/* ---------- Filter ----------
   Diproses per piksel (Safari iPad belum andal mendukung ctx.filter). */
/* Gaya "galeri" (referensi IG pemilik, sama dengan booth Atelier Dua Kenari) memakai kolom tambahan:
   hitam = titik hitam diangkat (matte), putih = batas sorot, bayang/sorot = rona [r,g,b], merah/hijau = kekuatan warna itu.
   Efek kanvas (efekKanvas): glow, vinyet, grain, bocor (cahaya bocor hangat di pojok), beralur (kaca beralur). */
const FILTER={
  asli:{},
  teh:{c:1.06,s:0.88,hitam:28,putih:236,bayang:[6,2,-4],sorot:[18,1,-19],merah:1.05,hijau:0.85,vinyet:0.25,grain:0.035},
  kolam:{c:1.16,s:0.95,hitam:4,putih:232,bayang:[-4,6,2],sorot:[17,-1,-15],merah:0.95,hijau:1.08,vinyet:0.35,grain:0.04},
  galerimono:{s:0,c:1.28,br:1.02,hitam:10,putih:248,sorot:[5,3,0],vinyet:0.3,grain:0.08},
  jendela:{br:1.04,c:0.9,s:0.8,hitam:24,putih:249,sorot:[10,0,-10],bayang:[2,4,0],glow:0.42,bocor:0.3,grain:0.03},
  karavan:{br:0.9,c:1.22,s:0.95,hitam:6,putih:222,bayang:[-4,6,4],sorot:[25,-7,-18],merah:1.1,hijau:0.9,vinyet:0.5,grain:0.05},
  kaca:{br:1.03,c:0.92,s:0.8,hitam:14,putih:250,sorot:[4,4,6],beralur:0.045,grain:0.02},
  hangat:{r:1.07,b:0.9,s:1.05},
  sejuk:{r:0.93,b:1.08,s:0.95},
  mono:{s:0,c:1.08},
  sepia:{sepia:1,c:1.02},
  pudar:{c:0.86,s:0.82,lift:22},
  cerah:{br:1.07,c:1.08,s:1.15}
};
const FILTER_URUT=["teh","kolam","galerimono","jendela","karavan","kaca","asli","hangat","sejuk","mono","sepia","pudar","cerah"];
const FILTER_GALERI=["teh","kolam","karavan","galerimono","asli"]; // yang ditawarkan di layar booth
const jepit=v=>v<0?0:v>255?255:v;

/* data: Uint8ClampedArray RGBA. atur: {filter, brightness, contrast, saturation} dengan 1 = netral (0.5..1.5). */
function filterPiksel(data,atur){
  const f=FILTER[(atur&&atur.filter)||"asli"]||FILTER.asli;
  const br=(f.br||1)*((atur&&atur.brightness)||1),c=(f.c||1)*((atur&&atur.contrast)||1);
  const s=(f.s===undefined?1:f.s)*((atur&&atur.saturation)||1);
  const rk=f.r||1,bk=f.b||1,sep=f.sepia||0,lift=f.lift||0;
  const hitam=f.hitam||0,putih=f.putih||255,by=f.bayang,so=f.sorot,mr=f.merah||1,hj=f.hijau||1;
  const galeri=hitam||putih!==255||by||so||mr!==1||hj!==1,rentang=(putih-hitam)/255;
  const lk=f.kulit!==undefined?f.kulit:(galeri&&f.s!==0?0.6:0); // filter galeri: kulit tidak ikut memerah
  if(br===1&&c===1&&s===1&&rk===1&&bk===1&&!sep&&!lift&&!galeri)return data;
  for(let i=0;i<data.length;i+=4){
    const r0=data[i],g0=data[i+1],b0=data[i+2];let r=data[i]*br,gg=data[i+1]*br,b=data[i+2]*br;
    r=(r-128)*c+128;gg=(gg-128)*c+128;b=(b-128)*c+128;
    const y=0.299*r+0.587*gg+0.114*b;
    let sat=s;
    if(mr!==1||hj!==1){const wm=(r-(gg>b?gg:b))/255,wh=(gg-(r>b?r:b))/255;
      if(wm>0)sat*=1+(mr-1)*Math.min(1,wm*2.5);if(wh>0)sat*=1+(hj-1)*Math.min(1,wh*3)}
    r=y+(r-y)*sat;gg=y+(gg-y)*sat;b=y+(b-y)*sat;
    r*=rk;b*=bk;
    if(sep){const r0=r,g0=gg,b0=b;
      r=r0*(1-0.607*sep)+g0*0.769*sep+b0*0.189*sep;
      gg=r0*0.349*sep+g0*(1-0.314*sep)+b0*0.168*sep;
      b=r0*0.272*sep+g0*0.534*sep+b0*(1-0.869*sep)}
    if(lift){r=lift+r*(255-lift)/255;gg=lift+gg*(255-lift)/255;b=lift+b*(255-lift)/255}
    if(galeri){const l=(y<0?0:y>255?255:y)/255,wb=(1-l)*(1-l),ws=l*l;
      if(by){r+=by[0]*wb;gg+=by[1]*wb;b+=by[2]*wb}
      if(so){r+=so[0]*ws;gg+=so[1]*ws;b+=so[2]*ws}
      r=hitam+jepit(r)*rentang;gg=hitam+jepit(gg)*rentang;b=hitam+jepit(b)*rentang}
    if(lk&&r0>g0&&g0>b0&&r0>60&&r0-b0>15&&r0-g0<130){ // lindungi kulit: rona kulit asli, terang dari filter
      const k=Math.min(1,(r0-b0-15)/40)*lk,yo=0.299*r+0.587*gg+0.114*b,s2=yo/(0.299*r0+0.587*g0+0.114*b0||1);
      r+=(r0*s2-r)*k;gg+=(g0*s2-gg)*k;b+=(b0*s2-b)*k}
    data[i]=jepit(r);data[i+1]=jepit(gg);data[i+2]=jepit(b);
  }
  return data;
}

/* Rapikan otomatis (sebelum filter): terang/kontras otomatis dari histogram, kulit dihaluskan, sisanya ditajamkan.
   Tanpa ctx.filter (Safari): blur = kecilkan lalu besarkan. kekuatan 0..1. */
function rapikan(ctx,w,h,buatKanvas,kekuatan){
  const kk=kekuatan===undefined?1:kekuatan;if(!kk||w<8||h<8)return;
  const d=ctx.getImageData(0,0,w,h),p=d.data,n=w*h,hist=new Uint32Array(256);
  for(let i=0;i<p.length;i+=4)hist[(p[i]*77+p[i+1]*150+p[i+2]*29)>>8]++;
  let lo=0,hi=255,c=0;while(lo<128&&(c+=hist[lo])<n*0.005)lo++;c=0;while(hi>128&&(c+=hist[hi])<n*0.002)hi--;
  hi=Math.max(hi,lo+60);const sk=Math.min(1.2,255/(hi-lo));
  let m=0;for(let v=0;v<256;v++)m+=hist[v]*Math.min(255,Math.max(0,(v-lo)*sk));m/=n;
  const gam=Math.min(1.1,Math.max(0.85,Math.log(0.4)/Math.log(Math.max(0.05,m/255)))); // gelap -> diangkat
  const lut=new Uint8ClampedArray(256);
  for(let v=0;v<256;v++){const a=Math.min(1,Math.max(0,(v-lo)*sk/255)),b=255*Math.pow(a,gam);lut[v]=v+(b-v)*kk}
  const kabur=f=>{const k=buatKanvas(Math.max(4,Math.round(w/f)),Math.max(4,Math.round(h/f)));
    k.getContext("2d").drawImage(ctx.canvas,0,0,w,h,0,0,k.width,k.height);
    const b=buatKanvas(w,h),bx=b.getContext("2d");bx.imageSmoothingQuality="high";bx.drawImage(k,0,0,w,h);return bx.getImageData(0,0,w,h).data};
  const halus=kabur(Math.max(4,w/180)),tajam=kabur(2);
  for(let i=0;i<p.length;i+=4){
    const r=p[i],g=p[i+1],b=p[i+2];
    let kulit=(r>g&&g>b&&r>60&&r-b>15&&r-g<90)?Math.min(1,(r-b-15)/40):0; // rona kulit kira-kira
    const ah=0.8*kulit*kk,at=0.6*(1-kulit)*kk;
    for(let j=0;j<3;j++){const v=p[i+j];let x=v+(halus[i+j]-v)*ah;x+= (v-tajam[i+j])*at;p[i+j]=lut[x<0?0:x>255?255:x|0]}
  }
  ctx.putImageData(d,0,0);
}

/* Efek setelah warna, di kanvas w x h (tanpa ctx.filter: Safari). ringan = lewati grain (video, tiap frame). */
function efekKanvas(ctx,w,h,nama,buatKanvas,acak,ringan){
  const f=FILTER[nama]||{};acak=acak||Math.random;
  if(f.beralur){ // kaca beralur: tiap alur memampatkan irisan lebih lebar di belakangnya + kilap tepi
    const salin=buatKanvas(w,h),sx=salin.getContext("2d");sx.drawImage(ctx.canvas,0,0,w,h,0,0,w,h);
    const kecil=buatKanvas(Math.max(8,w>>3),Math.max(8,h>>3));kecil.getContext("2d").drawImage(salin,0,0,kecil.width,kecil.height);
    sx.globalAlpha=0.55;sx.drawImage(kecil,0,0,w,h);sx.globalAlpha=1; // sedikit buram
    const a=Math.max(6,Math.round(w*f.beralur)),ambil=a*1.9;
    const kilap=ctx.createLinearGradient(0,0,a,0);
    kilap.addColorStop(0,"rgba(255,255,255,0)");kilap.addColorStop(0.78,"rgba(255,255,255,0.16)");
    kilap.addColorStop(0.9,"rgba(0,0,0,0.12)");kilap.addColorStop(1,"rgba(255,255,255,0)");
    for(let x0=0;x0<w;x0+=a){const lb=Math.min(a,w-x0),s0=Math.max(0,Math.min(w-ambil,x0+lb/2-ambil/2));
      ctx.drawImage(salin,s0,0,ambil,h,x0,0,lb,h);
      ctx.save();ctx.translate(x0,0);ctx.fillStyle=kilap;ctx.fillRect(0,0,lb,h);ctx.restore()}
  }
  if(f.glow){
    const k=buatKanvas(Math.max(8,Math.round(w/24)),Math.max(8,Math.round(h/24))),kx=k.getContext("2d");
    kx.drawImage(ctx.canvas,0,0,w,h,0,0,k.width,k.height);
    ctx.save();ctx.globalCompositeOperation="screen";ctx.globalAlpha=f.glow;ctx.imageSmoothingQuality="high";
    ctx.drawImage(k,0,0,w,h);ctx.restore();
  }
  if(f.bocor){ // cahaya jendela bocor dari pojok kanan atas
    const g=ctx.createRadialGradient(w*0.95,h*0.05,0,w*0.95,h*0.05,Math.hypot(w,h)*0.6);
    g.addColorStop(0,`rgba(255,196,120,${f.bocor})`);g.addColorStop(1,"rgba(255,196,120,0)");
    ctx.save();ctx.globalCompositeOperation="screen";ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.restore();
  }
  if(f.vinyet){
    const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*0.35,w/2,h/2,Math.hypot(w,h)/2);
    g.addColorStop(0,"rgba(0,0,0,0)");g.addColorStop(1,`rgba(8,16,10,${f.vinyet})`);
    ctx.save();ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.restore();
  }
  if(f.grain&&!ringan){
    const d=ctx.getImageData(0,0,w,h),p=d.data,a=f.grain*255;
    for(let i=0;i<p.length;i+=4){const n=(acak()-0.5)*a;p[i]=jepit(p[i]+n);p[i+1]=jepit(p[i+1]+n);p[i+2]=jepit(p[i+2]+n)}
    ctx.putImageData(d,0,0);
  }
}

/* ---------- Receipt Studio (kenangan, BUKAN bukti bayar) ---------- */
const STRUK={
  klasik:{id:"Struk Kenangan",en:"Memory Receipt",item:{id:["Teh tarik hangat","Tawa lepas","Momen spesial"],en:["Warm teh tarik","Free laughter","A special moment"]}},
  sahabat:{id:"Struk Persahabatan",en:"Friendship Receipt",item:{id:["Teman setia","Cerita tanpa ujung","Lelucon rahasia"],en:["Loyal friend","Endless stories","Inside jokes"]}},
  ultah:{id:"Struk Ulang Tahun",en:"Birthday Receipt",item:{id:["Kue & lilin","Doa terbaik","Satu tahun lagi"],en:["Cake & candles","Best wishes","One more year"]}},
  kencan:{id:"Struk Kencan",en:"Date Receipt",item:{id:["Senyum curi-curi","Obrolan sampai malam","Janji ketemu lagi"],en:["Stolen smiles","Late-night talks","A promise to meet again"]}}
};
const STRUK_URUT=["klasik","sahabat","ultah","kencan"];

/* ---------- Kartu Koi (TCG original Koi Universe) ---------- */
const ELEMEN={
  air:{id:"Air",en:"Water",warna:"#3d6fb6",kekuatan:{id:"Arus Tenang: memulihkan semangat teman satu kolam.",en:"Calm Current: restores the spirit of pond-mates."}},
  api:{id:"Api",en:"Fire",warna:"#b3262e",kekuatan:{id:"Sisik Bara: menghangatkan suasana paling dingin.",en:"Ember Scales: warms the coldest room."}},
  angin:{id:"Angin",en:"Wind",warna:"#4c9b78",kekuatan:{id:"Riak Angin: selalu datang tepat waktu.",en:"Wind Ripple: always arrives right on time."}},
  tanah:{id:"Tanah",en:"Earth",warna:"#8a6d2c",kekuatan:{id:"Batu Kolam: teguh menjaga janji.",en:"Pond Stone: keeps every promise."}},
  bulan:{id:"Bulan",en:"Moon",warna:"#5b5f8f",kekuatan:{id:"Cahaya Bulan: bersinar paling terang di malam hari.",en:"Moonlight: shines brightest at night."}},
  matahari:{id:"Matahari",en:"Sun",warna:"#C9A24B",kekuatan:{id:"Fajar Emas: membawa keberuntungan pagi.",en:"Golden Dawn: brings morning luck."}}
};
const ELEMEN_URUT=["air","api","angin","tanah","bulan","matahari"];
const RARITY_WARNA={"Common":"#8f9993","Uncommon":"#4c9b78","Rare":"#3d6fb6","Super Rare":"#7b4fb3","Ultra Rare":"#C9A24B",
  "Epic":"#b3262e","Legendary":"#e0b84f","Secret Rare":"#d8d2c4"};

/* ---------- Tema ---------- */
const TEMA_DASAR={paper:"#F6EFDF",ink:"#0E4D32",accent:"#C9A24B",pattern:"fret",font:"serif",
  title:"Tjap Dua Koi",subtitle:"",showLogo:true,filter:"teh"};
const temaCfg=c=>Object.assign({},TEMA_DASAR,c||{});
const FONT={serif:'"Shippori Mincho","Noto Serif JP",Georgia,serif',sans:'"Inter",system-ui,sans-serif',
  mono:'"JetBrains Mono",ui-monospace,monospace'};

/* ---------- Bahasa ---------- */
const TEKS={
  id:{mulai:"Sentuh untuk mulai",slogan:"Create. Experience. Collect.",sambut:"Ciptakan kenangan di atelier kami",
    setuju:"Sebelum mulai",setujuIsi:"Foto dan video gerak kamu disimpan aman selama {hari} hari, hanya bisa dibuka lewat QR milikmu. Setelah itu dihapus otomatis.",
    setujuCek:"Saya setuju difoto dan hasilnya disimpan sesuai aturan di atas",lanjut:"Lanjut",kembali:"Kembali",
    pilihGaya:"Pilih gaya foto",pilihTema:"Pilih tema",
    single:"Satu Foto",strip2:"Strip 2 Foto",strip3:"Strip 3 Foto",strip4:"Strip 4 Foto",grid4:"Kolase 2×2",
    receipt:"Struk Kenangan",card:"Kartu Koi",jenisStruk:"Jenis struk",namaKartu:"Nama karakter",elemen:"Elemen",
    bukanBayar:"BUKAN BUKTI PEMBAYARAN",kartuAsli:"Kartu asli Koi Universe",
    poster:"Poster Film",tiket:"Tiket Konser",judulAdegan:"Judul film / momen",pemeran:"Dibintangi",artis:"Artis / band",lagu:"Lagu favorit",
    fotoKe:"Foto {i} dari {n}",siap:"Siap?",senyum:"Senyum!",ambil:"Ambil foto",
    tinjau:"Cek hasilnya",ulang:"Ulang",filter:"Filter",terang:"Terang",kontras:"Kontras",saturasi:"Warna",
    pesan:"Tulisan (opsional)",tanggal:"Tampilkan tanggal",simpan:"Jadikan kenangan",
    proses:"Merangkai kenanganmu…",unggah:"Mengunggah {p}%",hasil:"Kenanganmu siap",
    pindai:"Pindai QR dengan HP untuk unduh, putar ulang, dan bagikan",berlaku:"Berlaku sampai {tgl}",
    selesai:"Selesai",cetak:"Cetak struk",cetakFoto:"Cetak foto (4R)",cetakFoto_bagikan:"Pilih Print atau aplikasi printer foto.",cetakFoto_cetak:"Pilih printer foto, kertas 4R / 4x6.",cetakFoto_unduh:"Gambar disimpan; cetak lewat aplikasi printer foto.",kertas:"Lebar kertas printer",cetakJalan:"Mencetak…",cetakOk:"Struk tercetak. Sobek pelan ke samping.",cetakQr:"Scan: simpan foto & video",cetakSimpan:"Simpan gambar struk",cetakTanpaBt:"Browser ini tidak bisa Bluetooth. Gambar struk disimpan; cetak lewat aplikasi printer, atau buka booth di browser Bluefy (iPad) / Chrome (Android).",acara:"Mau booth seperti ini di pernikahan atau acaramu? Atelier Dua Kenari, saudara Tjap Dua Koi. Info ada di halaman QR.",gerak:"Motion Memory ikut tersimpan",tanpaGerak:"Video gerak tidak tersedia di perangkat ini; foto tetap tersimpan",
    kameraGagal:"Kamera tidak bisa dibuka. Panggil kru kami ya.",kameraIzin:"Izinkan kamera di Pengaturan iPad → Safari → Kamera.",
    gagal:"Ada kendala. Coba lagi atau panggil kru.",cobaLagi:"Coba lagi",rawat:"Sedang dirapikan sebentar",
    batal:"Batal",habis:"Waktu habis, kembali ke awal",ganti:"Ganti kamera",
    tiketJudul:"Masukkan kode tiket",tiketIsi:"Kode 6 huruf dari halaman tiket di HP kamu.",tiketKode:"Kode tiket",tiketCek:"Pakai kode",
    tiketBeli:"Belum punya tiket? Pindai untuk beli dengan poin Kolam Koi atau QRIS.",
    qrisSini:"Bayar QRIS di sini",qrisAjak:"Mau foto di booth ini? Bayar langsung di sini",qrisAjakMulai:"mulai {rp}",qrisLangkah1:"Pilih jenis foto",qrisLangkah2:"Scan QRIS & bayar (semua e-wallet / m-banking)",qrisLangkah3:"Kasir konfirmasi, langsung mulai foto",tiketAtau:"Sudah punya kode tiket?",produkJudul:"Mau foto apa?",produkKosong:"Belum ada produk booth yang dijual. Hubungi kasir.",qrisJudul:"{produk} · bayar {rp} lewat QRIS",qrisIsi:"Scan QRIS ini dengan aplikasi bank/e-wallet. Setelah bayar, tunjukkan kode di bawah ke kasir.",qrisKode:"Kode untuk kasir",qrisTunggu:"Menunggu kasir menerima pembayaran… Layar ini lanjut sendiri.",qrisDitolak:"Pembayaran QRIS tidak diterima kasir.",
    tiket_tidak_ada:"Kode tidak ditemukan. Cek lagi hurufnya.",tiket_dipakai:"Kode ini sudah dipakai.",
    tiket_menunggu:"Pembayaranmu masih dicek kasir. Tunggu sebentar ya.",tiket_ditolak:"Kode ini tidak berlaku. Hubungi kasir.",
    kenangan:"KARTU KENANGAN · TANPA NILAI TUKAR",kenanganIsi:"Kartu kenang-kenangan: tidak bisa ditukar, dijual, atau dipakai di Kolam Koi.",
    tiketPilih:"Pilih cara mulai",hargaMulaiKecil:"mulai",tiketPilihIsi:"Tiga cara, hasil fotonya sama. Pilih yang paling gampang buatmu.",tiketKodeIsi:"Kode 6 huruf dari kasir atau dari halaman tiket di HP kamu.",tiketMemberJudul:"Member Kolam Koi: tukar poin",tiketMemberIsi:"Pindai dengan HP, tukar poin jadi tiket (bisa juga bayar QRIS dari HP). Lalu ketik kodenya di kotak 2.",tiketMemberPoin:"{n} poin per tiket",
    jejakLabel:"Langkah {i} dari {n}",jejakSetuju:"Setuju",jejakTiket:"Tiket",jejakGaya:"Gaya",jejakTema:"Tema",jejakFoto:"Foto",jejakQr:"QR",
    sambutSlogan:"Sepasang koi, secangkir teh",sambutLangkah1:"Pilih gaya",sambutLangkah2:"Berpose",sambutLangkah3:"Pindai QR",sambutMulaiRp:"mulai {rp}",
    setujuLead:"Privasimu kami jaga. Begini foto kamu disimpan:",setujuFakta1:"Aman {hari} hari",setujuFakta1b:"Foto & video gerak tersimpan rapi",
    setujuFakta2:"Hanya lewat QR milikmu",setujuFakta2b:"Kamu yang pilih mau dibagi ke siapa",setujuFakta3:"Lalu dihapus otomatis",setujuFakta3b:"Tanpa perlu minta ke kru",
    produkIsi:"Pilih satu, lalu bayar QRIS di layar berikutnya.",produkGaya:"{n} pilihan gaya",produkLangkah:"Langkah 1 dari 3",
    qrisLangkahIni:"Langkah 2 dari 3",qrisTotal:"Total bayar",qrisSisa:"Sisa waktu {w}",
    gayaIsi:"Tiap gaya punya bingkai sendiri. Ketuk satu untuk lanjut.",gayaTiket:"Sesuai tiketmu",fotoN:"{n} foto",fotoN1:"1 foto",
    temaIsi:"Pratinjau sudah memakai gaya {gaya} pilihanmu.",kameraPetunjuk:"Ketuk tombol emas. Hitung mundur 3 detik, lalu senyum!",
    tinjauIsi:"Atur sesukamu, lalu jadikan kenangan.",grpJepretan:"Jepretan",grpWarna:"Warna & cahaya",grpTulisan:"Tulisan di bingkai",
    hasilLangkah1:"Buka kamera HP",hasilLangkah2:"Pindai QR ini",hasilLangkah3:"Unduh & bagikan",hasilKembali:"Layar kembali ke awal sendiri",
    galatBantu:"Tidak apa-apa, coba sekali lagi. Kalau masih gagal, panggil kru kami ya.",prosesIsi:"Sebentar ya, bingkai & tulisan sedang dirangkai.",
    asli:"Asli",teh:"Teh Hangat",kolam:"Hijau Kolam",galerimono:"Hitam Putih Film",jendela:"Cahaya Jendela",karavan:"Malam Karavan",kaca:"Kaca Beralur",hangat:"Hangat",sejuk:"Sejuk",mono:"Monokrom",sepia:"Sepia",pudar:"Pudar",cerah:"Cerah"},
  en:{mulai:"Touch to begin",slogan:"Create. Experience. Collect.",sambut:"Craft a memory in our atelier",
    setuju:"Before we begin",setujuIsi:"Your photos and motion clip are stored securely for {hari} days and can only be opened with your own QR. After that they are deleted automatically.",
    setujuCek:"I agree to be photographed and to have the result stored as described above",lanjut:"Continue",kembali:"Back",
    pilihGaya:"Choose your format",pilihTema:"Choose a theme",
    single:"Single Photo",strip2:"2-Photo Strip",strip3:"3-Photo Strip",strip4:"4-Photo Strip",grid4:"2×2 Collage",
    receipt:"Memory Receipt",card:"Koi Card",jenisStruk:"Receipt type",namaKartu:"Character name",elemen:"Element",
    bukanBayar:"NOT A PROOF OF PAYMENT",kartuAsli:"Genuine Koi Universe card",
    poster:"Movie Poster",tiket:"Concert Ticket",judulAdegan:"Film / moment title",pemeran:"Starring",artis:"Artist / band",lagu:"Favourite song",
    fotoKe:"Photo {i} of {n}",siap:"Ready?",senyum:"Smile!",ambil:"Take photo",
    tinjau:"Review",ulang:"Retake",filter:"Filter",terang:"Brightness",kontras:"Contrast",saturasi:"Colour",
    pesan:"Caption (optional)",tanggal:"Show date",simpan:"Make it a memory",
    proses:"Crafting your memory…",unggah:"Uploading {p}%",hasil:"Your memory is ready",
    pindai:"Scan the QR with your phone to download, replay and share",berlaku:"Available until {tgl}",
    selesai:"Done",cetak:"Print receipt",cetakFoto:"Print photo (4x6)",cetakFoto_bagikan:"Choose Print or the photo printer app.",cetakFoto_cetak:"Choose the photo printer, 4x6 paper.",cetakFoto_unduh:"Image saved; print it from the photo printer app.",kertas:"Printer paper width",cetakJalan:"Printing…",cetakOk:"Printed. Tear gently sideways.",cetakQr:"Scan: save your photo & video",cetakSimpan:"Save receipt image",cetakTanpaBt:"This browser has no Bluetooth. The receipt image was saved; print it from the printer app, or open the booth in Bluefy (iPad) / Chrome (Android).",acara:"Want a booth like this at your wedding or event? Atelier Dua Kenari, our sister studio. Details on the QR page.",gerak:"Motion Memory saved too",tanpaGerak:"Motion video isn't available on this device; your photo is saved",
    kameraGagal:"The camera couldn't start. Please call our crew.",kameraIzin:"Allow camera in iPad Settings → Safari → Camera.",
    gagal:"Something went wrong. Try again or call our crew.",cobaLagi:"Try again",rawat:"We'll be right back",
    batal:"Cancel",habis:"Time's up, back to start",ganti:"Switch camera",
    tiketJudul:"Enter your ticket code",tiketIsi:"The 6-letter code from the ticket page on your phone.",tiketKode:"Ticket code",tiketCek:"Use code",
    tiketBeli:"No ticket yet? Scan to buy with Kolam Koi points or QRIS.",
    qrisSini:"Pay with QRIS here",qrisAjak:"Want a photo here? Pay right on this screen",qrisAjakMulai:"from {rp}",qrisLangkah1:"Choose your photo",qrisLangkah2:"Scan QRIS & pay (any e-wallet / mobile banking)",qrisLangkah3:"Our cashier confirms, then start shooting",tiketAtau:"Already have a ticket code?",produkJudul:"What would you like?",produkKosong:"No booth products on sale yet. Please see our cashier.",qrisJudul:"{produk} · pay {rp} with QRIS",qrisIsi:"Scan this QRIS with your bank/e-wallet app. After paying, show the code below to our cashier.",qrisKode:"Code for the cashier",qrisTunggu:"Waiting for the cashier to confirm… This screen continues by itself.",qrisDitolak:"The cashier did not confirm this QRIS payment.",
    tiket_tidak_ada:"Code not found. Check the letters.",tiket_dipakai:"This code has already been used.",
    tiket_menunggu:"Your payment is still being checked by our cashier.",tiket_ditolak:"This code isn't valid. Please see our cashier.",
    kenangan:"SOUVENIR CARD · NO EXCHANGE VALUE",kenanganIsi:"Souvenir card: it can't be exchanged, sold or used in Kolam Koi.",
    tiketPilih:"Choose how to start",hargaMulaiKecil:"from",tiketPilihIsi:"Three ways, the same great photo. Pick whichever is easiest.",tiketKodeIsi:"The 6-letter code from our cashier or from the ticket page on your phone.",tiketMemberJudul:"Kolam Koi members: use points",tiketMemberIsi:"Scan with your phone and turn points into a ticket (or pay QRIS from your phone). Then type the code in box 2.",tiketMemberPoin:"{n} points per ticket",
    jejakLabel:"Step {i} of {n}",jejakSetuju:"Agree",jejakTiket:"Ticket",jejakGaya:"Format",jejakTema:"Theme",jejakFoto:"Photo",jejakQr:"QR",
    sambutSlogan:"A pair of koi, a cup of tea",sambutLangkah1:"Pick a format",sambutLangkah2:"Strike a pose",sambutLangkah3:"Scan the QR",sambutMulaiRp:"from {rp}",
    setujuLead:"Your privacy matters. Here's how your photos are kept:",setujuFakta1:"Safe for {hari} days",setujuFakta1b:"Photos & motion clip stored neatly",
    setujuFakta2:"Only via your own QR",setujuFakta2b:"You decide who to share it with",setujuFakta3:"Then deleted automatically",setujuFakta3b:"No need to ask our crew",
    produkIsi:"Pick one, then pay with QRIS on the next screen.",produkGaya:"{n} formats",produkLangkah:"Step 1 of 3",
    qrisLangkahIni:"Step 2 of 3",qrisTotal:"Amount to pay",qrisSisa:"Time left {w}",
    gayaIsi:"Each format has its own frame. Tap one to continue.",gayaTiket:"Included in your ticket",fotoN:"{n} photos",fotoN1:"1 photo",
    temaIsi:"The preview already uses your {gaya} format.",kameraPetunjuk:"Tap the gold button. 3-second countdown, then smile!",
    tinjauIsi:"Adjust it your way, then make it a memory.",grpJepretan:"Your shots",grpWarna:"Colour & light",grpTulisan:"Text on the frame",
    hasilLangkah1:"Open your phone camera",hasilLangkah2:"Scan this QR",hasilLangkah3:"Download & share",hasilKembali:"This screen returns to the start by itself",
    galatBantu:"No worries, try once more. If it still fails, please call our crew.",prosesIsi:"Hang on, we're adding your frame and text.",
    asli:"Original",teh:"Warm Tea",kolam:"Pond Green",galerimono:"Film B&W",jendela:"Window Light",karavan:"Caravan Night",kaca:"Fluted Glass",hangat:"Warm",sejuk:"Cool",mono:"Mono",sepia:"Sepia",pudar:"Faded",cerah:"Vivid"}
};
function t(lang,kunci,isi){
  let s=(TEKS[lang]&&TEKS[lang][kunci])||TEKS.id[kunci]||kunci;
  if(isi)for(const k of Object.keys(isi))s=s.split("{"+k+"}").join(String(isi[k]));
  return s;
}

/* ---------- Util ---------- */
// Tanggal WITA (Samarinda), mis. "30 Nov 2026".
function tglWita(d,lang){
  try{return new Intl.DateTimeFormat(lang==="en"?"en-GB":"id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",year:"numeric"}).format(d)}
  catch(e){return d.toISOString().slice(0,10)}
}
// Jenis video yang bisa direkam (iPad Safari: mp4; Chrome: webm). null = tidak bisa (fallback foto saja).
function pilihMime(bisa){
  for(const m of ["video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"])
    if(bisa(m))return m;
  return null;
}
const mimeDasar=m=>String(m||"").split(";")[0].trim();
const ekstensi=m=>mimeDasar(m)==="video/mp4"?"mp4":"webm";
const jalur=(uid,sesi,nama)=>uid+"/"+sesi+"/"+nama;
// Ambil token tanda tangan dari URL bertanda tangan Supabase.
function tandaTangan(url){const m=/[?&]token=([A-Za-z0-9._~-]+)/.exec(String(url||""));return m?m[1]:null}
// URL berkas bertanda tangan untuk halaman QR. unduh = nama berkas (opsional).
function urlBerkas(supabaseUrl,path,sig,unduh){
  const p=String(path).split("/").map(encodeURIComponent).join("/");
  return supabaseUrl.replace(/\/+$/,"")+"/storage/v1/object/sign/booth/"+p+"?token="+encodeURIComponent(sig)
    +(unduh?"&download="+encodeURIComponent(unduh):"");
}
const tokenSah=s=>/^[0-9a-f]{32}$/.test(String(s||""));
// Halaman QR memakai fragmen (#token): token tidak terkirim ke server web/log/referer.
const urlMemori=(dasar,token)=>String(dasar).replace(/#.*$/,"")+"#"+token;

/* Ikon bentuk frame (SVG) dari tata letak: kertas, kotak foto, garis judul. Dipakai kiosk, halaman member, pemilik. */
function ikonLayout(l){const L=tataLetak(l);
  return `<svg viewBox="0 0 ${L.w} ${L.h}" class="ikon-layout" aria-hidden="true"><rect width="${L.w}" height="${L.h}" rx="24" class="kertas"/>
  ${L.slots.map(r=>`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="8" class="slot"/>`).join("")}
  <rect x="${L.w*0.3}" y="${L.footer.y+L.footer.h*0.35}" width="${L.w*0.4}" height="${L.footer.h*0.12}" rx="6" class="slot"/></svg>`.replace(/\s+/g," ")}
// Gaya yang mewakili satu produk (Strip Foto → strip 3).
const gayaWakil=ls=>{const a=Array.isArray(ls)&&ls.length?ls:["strip3"];return a.includes("strip3")?"strip3":a[0]};
const BoothInti={ikonLayout,gayaWakil,LAYOUT,LAYOUT_URUT,LAYOUT_PENUH,tataLetak,potongCover,FILTER,FILTER_URUT,FILTER_GALERI,filterPiksel,efekKanvas,rapikan,TEMA_DASAR,temaCfg,FONT,
  STRUK,STRUK_URUT,ELEMEN,ELEMEN_URUT,RARITY_WARNA,
  TEKS,t,tglWita,pilihMime,mimeDasar,ekstensi,jalur,tandaTangan,urlBerkas,tokenSah,urlMemori};
if(typeof module!=="undefined"&&module.exports)module.exports=BoothInti;else g.BoothInti=BoothInti;
})(typeof window!=="undefined"?window:globalThis);
