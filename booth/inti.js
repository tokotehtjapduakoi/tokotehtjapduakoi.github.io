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
  receipt:{shots:1,w:600,h:1800}, // struk thermal 2 inci (isi ramai, tanpa bidang kosong)
  card:{shots:1,w:744,h:1039},    // kartu 63x88 mm @300dpi
  poster:{shots:1,w:1200,h:1800}, // Koi Scene Memory: poster film 4x6
  tiket:{shots:1,w:1800,h:700}    // Koi Music Memory: tiket konser 6x2.3 inci
};
const LAYOUT_URUT=["single","strip2","strip3","strip4","grid4","receipt","card","poster","tiket"];
const LAYOUT_PENUH=["poster","tiket"]; // foto memenuhi area; teks ditumpuk di atas foto

function tataLetak(nama){
  const L=LAYOUT[nama];if(!L)throw new Error("Layout tidak dikenal: "+nama);
  if(nama==="receipt")return {w:L.w,h:L.h,shots:1,margin:36,slots:[{x:36,y:250,w:528,h:528}],footer:{x:0,y:810,w:L.w,h:L.h-810}}; // foto selebar mungkin di 58 mm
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
const FILTER={
  asli:{},
  hangat:{r:1.07,b:0.9,s:1.05},
  sejuk:{r:0.93,b:1.08,s:0.95},
  mono:{s:0,c:1.22,br:1.02}, // hitam lebih pekat, putih bersih (audit 8 Des)
  sepia:{sepia:1,c:1.02},
  pudar:{c:0.86,s:0.82,lift:22},
  cerah:{br:1.07,c:1.08,s:1.15}
};
const FILTER_URUT=["asli","hangat","sejuk","mono","sepia","pudar","cerah"];
const jepit=v=>v<0?0:v>255?255:v;

/* data: Uint8ClampedArray RGBA. atur: {filter, brightness, contrast, saturation} dengan 1 = netral (0.5..1.5). */
function filterPiksel(data,atur){
  const f=FILTER[(atur&&atur.filter)||"asli"]||FILTER.asli;
  const br=(f.br||1)*((atur&&atur.brightness)||1),c=(f.c||1)*((atur&&atur.contrast)||1);
  const s=(f.s===undefined?1:f.s)*((atur&&atur.saturation)||1);
  const rk=f.r||1,bk=f.b||1,sep=f.sepia||0,lift=f.lift||0;
  if(br===1&&c===1&&s===1&&rk===1&&bk===1&&!sep&&!lift)return data;
  for(let i=0;i<data.length;i+=4){
    let r=data[i]*br,gg=data[i+1]*br,b=data[i+2]*br;
    r=(r-128)*c+128;gg=(gg-128)*c+128;b=(b-128)*c+128;
    const y=0.299*r+0.587*gg+0.114*b;
    r=y+(r-y)*s;gg=y+(gg-y)*s;b=y+(b-y)*s;
    r*=rk;b*=bk;
    if(sep){const r0=r,g0=gg,b0=b;
      r=r0*(1-0.607*sep)+g0*0.769*sep+b0*0.189*sep;
      gg=r0*0.349*sep+g0*(1-0.314*sep)+b0*0.168*sep;
      b=r0*0.272*sep+g0*0.534*sep+b0*(1-0.869*sep)}
    if(lift){r=lift+r*(255-lift)/255;gg=lift+gg*(255-lift)/255;b=lift+b*(255-lift)/255}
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
  let m=0,m0=0;for(let v=0;v<256;v++){m+=hist[v]*Math.min(255,Math.max(0,(v-lo)*sk));m0+=hist[v]*v}m/=n;m0/=n;
  const gam=Math.min(1,Math.max(0.82,Math.log(Math.max(0.45,m0/255))/Math.log(Math.max(0.05,m/255)))); // gelap -> diangkat
  const lut=new Uint8ClampedArray(256);
  for(let v=0;v<256;v++){const a=Math.min(1,Math.max(0,(v-lo)*sk/255)),b=255*Math.pow(a,gam);lut[v]=v+(b-v)*kk}
  const kabur=f=>{const k=buatKanvas(Math.max(4,Math.round(w/f)),Math.max(4,Math.round(h/f)));
    k.getContext("2d").drawImage(ctx.canvas,0,0,w,h,0,0,k.width,k.height);
    const b=buatKanvas(w,h),bx=b.getContext("2d");bx.imageSmoothingQuality="high";bx.drawImage(k,0,0,w,h);return bx.getImageData(0,0,w,h).data};
  const halus=kabur(Math.max(4,w/180)),tajam=kabur(2);
  for(let i=0;i<p.length;i+=4){
    const r=p[i],g=p[i+1],b=p[i+2];
    let kulit=(r>g&&g>b&&r>60&&r-b>15&&r-g<90)?Math.min(1,(r-b-15)/40):0; // rona kulit kira-kira
    const ah=0.8*kulit*kk,at=0.85*(1-kulit)*kk;
    for(let j=0;j<3;j++){const v=p[i+j];let x=v+(halus[i+j]-v)*ah;x+= (v-tajam[i+j])*at;p[i+j]=lut[x<0?0:x>255?255:x|0]}
  }
  ctx.putImageData(d,0,0);
}

/* ---------- Receipt Studio (kenangan, BUKAN bukti bayar) ---------- */
const STRUK={
  klasik:{id:"Struk Kenangan",en:"Memory Receipt",item:{id:["Teh tarik hangat","Tawa lepas","Momen spesial"],en:["Warm teh tarik","Free laughter","A special moment"]}},
  sahabat:{id:"Struk Persahabatan",en:"Friendship Receipt",item:{id:["Teman setia","Cerita tanpa ujung","Lelucon rahasia"],en:["Loyal friend","Endless stories","Inside jokes"]}},
  ultah:{id:"Struk Ulang Tahun",en:"Birthday Receipt",item:{id:["Kue & lilin","Doa terbaik","Satu tahun lagi"],en:["Cake & candles","Best wishes","One more year"]}},
  kencan:{id:"Struk Kencan",en:"Date Receipt",item:{id:["Senyum curi-curi","Obrolan sampai malam","Janji ketemu lagi"],en:["Stolen smiles","Late-night talks","A promise to meet again"]}},
  // Kategori khas (isi diacak per sesi). jenis: makanan = menu & harga ala kopitiam; ramalan = 3 ramalan; lagu = playlist.
  makanan:{id:"Struk Makanan",en:"Food Receipt",jenis:"makanan",hias:"makanan"},
  ramalan:{id:"Struk Ramalan",en:"Fortune Receipt",jenis:"ramalan",hias:"ramalan"},
  playlist:{id:"Struk Playlist",en:"Playlist Receipt",jenis:"lagu",hias:"musik",lagu:"campur"},
  hindia:{id:"Struk Lagu Hindia",en:"Hindia Songs Receipt",jenis:"lagu",hias:"musik",lagu:"hindia"},
  perunggu:{id:"Struk Lagu Perunggu",en:"Perunggu Songs Receipt",jenis:"lagu",hias:"musik",lagu:"perunggu"},
  // Tiket & surat ala-ala (jenis "form": data di STRUK_DATA.form). Tambahan 9 Des 2026 (ide pemilik: tema bandara).
  bandara:{id:"Boarding Pass",en:"Boarding Pass",jenis:"form",form:"bandara"},
  bioskop:{id:"Tiket Bioskop",en:"Cinema Ticket",jenis:"form",form:"bioskop"},
  kapal:{id:"Tiket Kapal Mahakam",en:"Mahakam Boat Ticket",jenis:"form",form:"kapal"},
  resep:{id:"Resep Bahagia",en:"Happiness Prescription",jenis:"form",form:"resep"},
  saldo:{id:"Mutasi Saldo Kenangan",en:"Memory Bank Statement",jenis:"form",form:"saldo"}
};
// Data acak struk khas. Judul lagu & nama musisi saja (tanpa lirik, tanpa durasi); judul dicek dari daftar rilis (Des 2026).
const STRUK_DATA={
  makanan:{id:[["Teh Tarik Tjap Dua Koi",18000],["Teh Tarik Es",20000],["Kopi O Kopitiam",15000],["Roti Kaya Bakar",16000],["Bagel Telur Keju",28000],
    ["Wrap Ayam Sambal Matah",30000],["Teh Susu Gula Aren",22000],["Roti Bakar Srikaya",15000],["Es Teh Leci",18000],["Kentang Goreng Garam Laut",20000],
    ["Kue Lapis Legit",12000],["Teh Melati Hangat",12000],["Kopi Susu Karavan",20000],["Pisang Goreng Madu",15000],["Martabak Mini Coklat",18000]],
    en:[["Tjap Dua Koi Pulled Tea",18000],["Iced Pulled Tea",20000],["Kopitiam Black Coffee",15000],["Kaya Toast",16000],["Egg & Cheese Bagel",28000],
    ["Sambal Matah Chicken Wrap",30000],["Palm Sugar Milk Tea",22000],["Srikaya Toast",15000],["Iced Lychee Tea",18000],["Sea Salt Fries",20000],
    ["Layered Spice Cake",12000],["Warm Jasmine Tea",12000],["Caravan Milk Coffee",20000],["Honey Banana Fritters",15000],["Mini Chocolate Martabak",18000]]},
  ramalan:{id:[["CINTA",["Ada yang diam-diam menyimpan fotomu.","Hatimu sedang dirawat orang yang tepat.","Pesan yang kamu tunggu akan datang.","Cinta datang lewat obrolan sederhana."]],
    ["REZEKI",["Rezeki datang dari arah tak terduga minggu ini.","Tabunganmu tumbuh pelan tapi pasti.","Peluang baru datang dari teman lama.","Keputusan beranimu akan dibalas manis."]],
    ["KESEHATAN",["Tidur cukup malam ini, besok kamu bersinar.","Minum air putih lebih banyak, kulitmu berterima kasih.","Jalan kaki sore membawa ide bagus.","Tawa hari ini obat paling ampuh."]]],
    en:[["LOVE",["Someone quietly keeps your photo.","Your heart is cared for by the right person.","The message you're waiting for is coming.","Love arrives through a simple chat."]],
    ["FORTUNE",["Luck comes from an unexpected place this week.","Your savings grow slowly but surely.","A new chance comes from an old friend.","Your brave choice will be sweetly rewarded."]],
    ["HEALTH",["Sleep well tonight, you'll shine tomorrow.","Drink more water, your skin will thank you.","An evening walk brings a good idea.","Today's laughter is the best medicine."]]]},
  warna:{id:["Hijau Teh","Merah Lentera","Emas Koi","Biru Mahakam","Putih Melati","Jingga Senja"],en:["Tea Green","Lantern Red","Koi Gold","Mahakam Blue","Jasmine White","Sunset Orange"]},
  lagu:{
    hindia:["Evaluasi","Secukupnya","Besok Mungkin Kita Sampai","Rumah ke Rumah","Membasuh","Untuk Apa / Untuk Apa?",
      "Belum Tidur","Evakuasi","Jam Makan Siang","Dehidrasi","Apapun Yang Terjadi","Mata Air"].map(j=>[j,"Hindia"]),
    perunggu:["33x","Biang Lara","Tarung Bebas","Pastikan Riuh Akhiri Malammu","Ini Abadi","Kalibata, 2012","Pikiran Yang Matang"].map(j=>[j,"Perunggu"]),
    lain:[["Hati-Hati di Jalan","Tulus"],["Monokrom","Tulus"],["Bertaut","Nadin Amizah"],["Rumpang","Nadin Amizah"],["Sial","Mahalini"],
      ["Gala Bunga Matahari","Sal Priadi"],["Kita Usahakan Rumah Itu","Sal Priadi"],["Sampai Jadi Debu","Banda Neira"],["Melukis Senja","Budi Doremi"],
      ["Dan","Sheila on 7"],["Sephia","Sheila on 7"],["Kangen","Dewa 19"],["Komang","Raim Laode"],["Tak Segampang Itu","Anggi Marito","3:58"]]}
};

/* Struk "form": judul, besar (kode asal → tujuan), baris [label, pilihan] atau pasang (acak n pasangan), catatan, barcode hias.
   Token nilai: #JAM = jam sekarang, # = angka acak, @ = huruf acak. */
STRUK_DATA.form={
  bandara:{judul:{id:"BOARDING PASS · KOI AIR",en:"BOARDING PASS · KOI AIR"},
    besar:{asal:["AAP",{id:"Samarinda",en:"Samarinda"}],tujuan:{id:[["BHG","Bahagia"],["RDU","Rindu"],["MSD","Masa Depan"],["LBR","Liburan"],["MPI","Mimpi"],["PLG","Pulang"]],en:[["HPY","Happiness"],["HME","Home"],["DRM","Dreams"],["FTR","The Future"],["HOL","Holiday"]]}},
    baris:[[{id:"PENERBANGAN",en:"FLIGHT"},["KA-###"]],[{id:"GERBANG",en:"GATE"},["A#","B#","C#"]],[{id:"KURSI",en:"SEAT"},["#@"]],
      [{id:"KELAS",en:"CLASS"},{id:["Bisnis Kenangan","Ekonomi Bahagia","Utama Tawa"],en:["Memory Business","Happy Economy","First Laugh"]}],
      [{id:"BOARDING",en:"BOARDING"},["#JAM"]],[{id:"BAGASI",en:"BAGGAGE"},{id:["Penuh cerita","Oleh-oleh senyum","Rindu 20 kg"],en:["Full of stories","Souvenir smiles","20 kg of longing"]}]],
    catatan:{id:["Pintu ditutup kalau kamu belum senyum.","Kenakan sabuk pengaman, perjalanan ini seru.","Penumpang wajib bawa teman foto."],en:["Gate closes until you smile.","Fasten your seatbelt: fun ride ahead.","Passengers must bring a photo buddy."]},barcode:true},
  kapal:{judul:{id:"TIKET KAPAL SUNGAI MAHAKAM",en:"MAHAKAM RIVER BOAT TICKET"},
    besar:{asal:["SMD",{id:"Samarinda",en:"Samarinda"}],tujuan:{id:[["TGR","Tenggarong"],["MLK","Melak"],["SNJ","Senja"],["BHG","Bahagia"]],en:[["TGR","Tenggarong"],["MLK","Melak"],["SST","Sunset"],["HPY","Happiness"]]}},
    baris:[[{id:"KAPAL",en:"BOAT"},{id:["KM Koi Berenang","KM Teh Tarik","KM Lampion"],en:["MV Swimming Koi","MV Teh Tarik","MV Lantern"]}],[{id:"DERMAGA",en:"PIER"},["#"]],
      [{id:"DEK",en:"DECK"},{id:["Atas, dekat jendela","Bawah, dekat teh"],en:["Upper, by the window","Lower, by the tea"]}],[{id:"BERANGKAT",en:"DEPARTS"},["#JAM"]],
      [{id:"BAWAAN",en:"CARRY-ON"},{id:["Bekal tawa","Cerita panjang","Foto kenangan"],en:["Packed laughs","Long stories","Memory photos"]}]],
    catatan:{id:["Lihat matahari tenggelam di Mahakam, jangan lupa foto.","Kapal berangkat tepat waktu, kenangan tidak."],en:["Watch the Mahakam sunset, and take a photo.","The boat leaves on time; memories don't."]},barcode:true},
  bioskop:{judul:{id:"TIKET BIOSKOP · STUDIO KOI",en:"CINEMA TICKET · STUDIO KOI"},
    besar:{teks:{id:["Kisah Kita","Teh Sore di Mahakam","Dua Koi Satu Cerita","Senyum Terakhir di Karavan"],en:["Our Story","Tea Time on the Mahakam","Two Koi, One Story","Last Smile at the Caravan"]}},
    baris:[[{id:"STUDIO",en:"STUDIO"},["#"]],[{id:"KURSI",en:"SEAT"},["@#"]],[{id:"JAM TAYANG",en:"SHOWTIME"},["#JAM"]],
      [{id:"GENRE",en:"GENRE"},{id:["Komedi Romantis","Drama Persahabatan","Petualangan"],en:["Rom-com","Friendship Drama","Adventure"]}],
      [{id:"RATING",en:"RATING"},["SU"]],[{id:"CAMILAN",en:"SNACK"},{id:["Popcorn + teh tarik","Roti bakar + es teh"],en:["Popcorn + teh tarik","Toast + iced tea"]}]],
    catatan:{id:["Matikan ponsel, nyalakan senyum.","Kamu pemeran utamanya hari ini."],en:["Phones off, smiles on.","You're the lead role today."]},barcode:true},
  resep:{judul:{id:"APOTEK KOI · RESEP BAHAGIA",en:"KOI PHARMACY · HAPPY Rx"},
    baris:[[{id:"DOKTER",en:"DOCTOR"},{id:["dr. Koi, Sp.B (Bahagia)"],en:["Dr. Koi, MD (Joy)"]}],[{id:"PASIEN",en:"PATIENT"},{id:["Kamu yang lagi senyum"],en:["You, smiling"]}]],
    pasang:{n:5,id:[["R/ Tertawa lepas","3x sehari"],["R/ Teh tarik hangat","1 gelas sore"],["R/ Peluk teman","Sesuai perlu"],["R/ Tidur cukup","8 jam"],["R/ Jalan sore","15 menit"],["R/ Foto bareng","Setiap ketemu"],["R/ Bilang terima kasih","Sebanyaknya"]],
      en:[["Rx Big laughs","3x a day"],["Rx Warm teh tarik","1 cup at dusk"],["Rx Hug a friend","As needed"],["Rx Good sleep","8 hours"],["Rx Evening walk","15 minutes"],["Rx Group photo","Every meetup"],["Rx Say thank you","Often"]]},
    catatan:{id:["Tidak ada efek samping selain pipi pegal.","Habiskan, jangan dibagi setengah."],en:["No side effects except sore cheeks.","Finish the dose; share the joy."]}},
  saldo:{judul:{id:"MUTASI SALDO KENANGAN",en:"MEMORY BANK STATEMENT"},
    baris:[[{id:"NO. REK",en:"ACCOUNT"},["####-####-##"]],[{id:"NAMA",en:"NAME"},{id:["Tamu Spesial"],en:["Special Guest"]}]],
    pasang:{n:5,id:[["CR Tawa lepas","+1.000"],["CR Teman baru","+500"],["CR Teh tarik","+250"],["DB Galau","-0"],["CR Pelukan","+750"],["CR Foto bareng","+999"],["DB Drama","-0"]],
      en:[["CR Big laugh","+1,000"],["CR New friend","+500"],["CR Teh tarik","+250"],["DB Blues","-0"],["CR Hug","+750"],["CR Group photo","+999"],["DB Drama","-0"]]},
    total:{id:["SALDO AKHIR","∞"],en:["CLOSING BALANCE","∞"]},
    catatan:{id:["Saldo kenangan tidak bisa ditarik, hanya bisa ditambah.","Bunga: 100% bahagia per kunjungan."],en:["Memories can't be withdrawn, only added.","Interest: 100% joy per visit."]}}
};
// Isi acak per struk (unik tiap sesi, tetap sama selama satu sesi): pesanan tambahan, ramalan koi, koi pelindung.
const STRUK_ACAK={
  item:{id:["Hoki koi","Pelukan wangi teh","Foto tanpa kedip","Gaya andalan","Senyum lebar","Rambut paling rapi","Pose candid","Tawa kecil",
              "Mata berbinar","Cerita lucu","Momen langka","Teman terbaik","Gula aren cinta","Uap teh pagi","Lampion menyala","Angin Mahakam"],
        en:["Koi luck","Tea-scented hug","No-blink photo","Signature pose","Big smile","Best hair day","Candid pose","Little laugh",
              "Sparkling eyes","Funny story","Rare moment","Best friend","Palm sugar love","Morning tea steam","Glowing lanterns","Mahakam breeze"]},
  ramal:{id:["Rezekimu mengalir seperti teh tarik: pelan, manis, dan tidak berhenti.","Hari ini ada kabar baik dari arah yang tidak kamu duga.",
              "Seseorang diam-diam mengagumi senyummu.","Langkah kecil hari ini jadi cerita besar bulan depan.","Koi berenang melawan arus, kamu juga bisa.",
              "Teman lama akan menghubungimu dalam waktu dekat.","Simpan struk ini: keberuntunganmu sedang naik.","Kesabaranmu minggu ini dibalas manis.",
              "Ada pintu baru terbuka, beranikan diri mengetuk.","Tawa hari ini menyembuhkan lelah seminggu.","Hal yang kamu tunggu sudah dekat.",
              "Jadilah koi: tenang di permukaan, kuat di dalam.","Rencana yang tertunda akan menemukan waktunya.","Senyummu hari ini menular ke tiga orang.",
              "Keberanian kecil membawa hadiah besar.","Malam ini tidurmu nyenyak, besok harimu cerah.","Ada rezeki di gelas teh berikutnya.",
              "Orang di sebelahmu beruntung punya kamu.","Doamu sedang dalam perjalanan pulang.","Hari baik dimulai dari foto ini."],
         en:["Your fortune flows like teh tarik: slow, sweet and unstoppable.","Good news is coming from an unexpected direction.",
              "Someone quietly admires your smile.","Today's small step becomes next month's big story.","Koi swim against the current, so can you.",
              "An old friend will reach out soon.","Keep this receipt: your luck is rising.","Your patience this week will be sweetly rewarded.",
              "A new door is opening, be brave and knock.","Today's laughter heals a whole week of tiredness.","What you're waiting for is close.",
              "Be like a koi: calm on the surface, strong inside.","Delayed plans will find their moment.","Your smile today spreads to three people.",
              "Small courage brings big rewards.","Tonight you'll sleep well, tomorrow will be bright.","There's luck in your next cup of tea.",
              "The person beside you is lucky to have you.","Your prayers are on their way home.","A good day starts with this photo."]},
  koi:["Kohaku","Showa","Sanke","Tancho","Asagi","Ogon","Shusui","Bekko","Utsuri","Kujaku"]
};
// Acak berbenih (mulberry32 dari teks benih): benih sama = struk sama (pratinjau = hasil akhir).
function acak(benih){let h=1779033703^String(benih||"").length;for(const c of String(benih||""))h=Math.imul(h^c.charCodeAt(0),3432918353),h=h<<13|h>>>19;
  let a=h>>>0;return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const STRUK_URUT=["klasik","makanan","ramalan","playlist","hindia","perunggu","sahabat","ultah","kencan","bandara","kapal","bioskop","resep","saldo"];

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
  title:"Tjap Dua Koi",subtitle:"",showLogo:true,filter:"asli"};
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
    receipt:"Struk Kenangan",hidup:"Struk Hidup (video)",card:"Kartu Koi",jenisStruk:"Jenis struk",namaKartu:"Nama karakter",elemen:"Elemen",
    bukanBayar:"BUKAN BUKTI PEMBAYARAN",kartuAsli:"Kartu asli Koi Universe",
    poster:"Poster Film",tiket:"Tiket Konser",judulAdegan:"Judul film / momen",pemeran:"Dibintangi",artis:"Artis / band",lagu:"Lagu favorit",
    fotoKe:"Foto {i} dari {n}",siap:"Siap?",senyum:"Senyum!",ambil:"Ambil foto",
    tinjau:"Cek hasilnya",ulang:"Ulang",filter:"Filter",terang:"Terang",kontras:"Kontras",saturasi:"Warna",
    pesan:"Tulisan (opsional)",tanggal:"Tampilkan tanggal",simpan:"Jadikan kenangan",
    proses:"Merangkai kenanganmu…",unggah:"Mengunggah {p}%",hasil:"Kenanganmu siap",
    pindai:"Pindai QR dengan HP untuk unduh, putar ulang, dan bagikan",berlaku:"Berlaku sampai {tgl}",
    selesai:"Selesai",cetak:"Cetak struk",cetakFoto:"Cetak foto (4R)",cetakFoto_bagikan:"Pilih Print atau aplikasi printer foto.",cetakFoto_cetak:"Pilih printer foto, kertas 4R / 4x6.",cetakFoto_unduh:"Gambar disimpan; cetak lewat aplikasi printer foto.",kertas:"Lebar kertas printer",salinan:"Salinan: {n}",cetakJalan:"Mencetak…",cetakOk:"Struk tercetak. Sobek pelan ke samping.",cetakQr:"Scan: simpan foto & video",cetakSimpan:"Cetak struk (app printer)",cetakBagikan:"Pilih app printer thermal (mis. iPrint / Thermer) atau Print.",cetakTanpaBt:"Gambar struk siap: simpan/bagikan lalu cetak lewat aplikasi printer. Untuk cetak langsung, buka booth di Bluefy (iPhone/iPad) atau Chrome (Android).",acara:"Mau booth seperti ini di pernikahan atau acaramu? Atelier Dua Kenari, saudara Tjap Dua Koi. Info ada di halaman QR.",gerak:"Motion Memory ikut tersimpan",tanpaGerak:"Video gerak tidak tersedia di perangkat ini; foto tetap tersimpan",
    kameraGagal:"Kamera tidak bisa dibuka. Panggil kru kami ya.",kameraIzin:"Izinkan kamera di Pengaturan iPad → Safari → Kamera.",
    gagal:"Ada kendala. Coba lagi atau panggil kru.",cobaLagi:"Coba lagi",rawat:"Sedang dirapikan sebentar",
    batal:"Batal",habis:"Waktu habis, kembali ke awal",ganti:"Ganti kamera",
    tiketJudul:"Masukkan kode tiket",tiketIsi:"Kode 6 huruf dari halaman tiket di HP kamu.",tiketKode:"Kode tiket",tiketCek:"Pakai kode",
    tiketBeli:"Belum punya tiket? Pindai untuk beli dengan poin Kolam Koi atau QRIS.",
    qrisSini:"Bayar QRIS di sini",qrisAjak:"Mau foto di booth ini? Bayar langsung di sini",qrisAjakMulai:"mulai {rp}",qrisLangkah1:"Pilih jenis foto",qrisLangkah2:"Scan QRIS & bayar (semua e-wallet / m-banking)",qrisLangkah3:"Kasir konfirmasi, langsung mulai foto",tiketAtau:"Sudah punya kode tiket?",produkJudul:"Mau foto apa?",produkKosong:"Belum ada produk booth yang dijual. Hubungi kasir.",qrisJudul:"{produk} · bayar {rp} lewat QRIS",qrisIsi:"Scan QRIS ini dengan aplikasi bank/e-wallet. Setelah bayar, tunjukkan kode di bawah ke kasir.",qrisKode:"Kode untuk kasir",qrisTunggu:"Menunggu kasir menerima pembayaran… Layar ini lanjut sendiri.",qrisDitolak:"Pembayaran QRIS tidak diterima kasir.",
    tiket_tidak_ada:"Kode tidak ditemukan. Cek lagi hurufnya.",tiket_dipakai:"Kode ini sudah dipakai.",
    tiket_menunggu:"Pembayaranmu masih dicek kasir. Tunggu sebentar ya.",tiket_ditolak:"Kode ini tidak berlaku. Hubungi kasir.",
    kenangan:"KARTU KENANGAN · TANPA NILAI TUKAR",kenanganIsi:"Kartu kenang-kenangan: tidak bisa ditukar, dijual, atau dipakai di Kolam Koi.",
    tiketPilih:"Pilih cara mulai",hargaMulaiKecil:"mulai",tiketPilihIsi:"Tiga cara, hasil fotonya sama. Pilih yang paling gampang buatmu.",tiketKodeIsi:"Kode 6 huruf dari kasir atau dari halaman tiket di HP kamu.",tiketMemberJudul:"Member Kolam Koi: tukar poin",tiketMemberIsi:"Pindai dengan HP, tukar poin jadi tiket (bisa juga bayar QRIS dari HP). Lalu ketik kodenya di kotak kode.",tiketMemberPoin:"{n} poin per tiket",
    jejakLabel:"Langkah {i} dari {n}",jejakSetuju:"Setuju",jejakTiket:"Tiket",jejakGaya:"Gaya",jejakTema:"Tema",jejakFoto:"Foto",jejakQr:"QR",
    sambutSlogan:"Sepasang koi, secangkir teh",sambutLangkah1:"Pilih gaya",sambutLangkah2:"Berpose",sambutLangkah3:"Pindai QR",sambutMulaiRp:"mulai {rp}",
    setujuLead:"Privasimu kami jaga. Begini foto kamu disimpan:",setujuFakta1:"Aman {hari} hari",setujuFakta1b:"Foto & video gerak tersimpan rapi",
    setujuFakta2:"Hanya lewat QR milikmu",setujuFakta2b:"Kamu yang pilih mau dibagi ke siapa",setujuFakta3:"Lalu dihapus otomatis",setujuFakta3b:"Tanpa perlu minta ke kru",
    produkIsi:"Pilih satu, lalu bayar QRIS di layar berikutnya.",produkGaya:"{n} pilihan gaya",produkLangkah:"Langkah 1 dari 3",
    qrisLangkahIni:"Langkah 2 dari 3",qrisTotal:"Total bayar",qrisSisa:"Sisa waktu {w}",
    gayaIsi:"Tiap gaya punya bingkai sendiri. Ketuk satu untuk lanjut.",gayaTiket:"Sesuai tiketmu",fotoN:"{n} foto",fotoN1:"1 foto",
    temaIsi:"Pratinjau sudah memakai gaya {gaya} pilihanmu.",pilihStruk:"Pilih struk kamu",pilihStrukIsi:"Pilih kategori dulu, lalu satu struk. Fotomu di atas, isinya diacak tiap foto.",kategoriStruk:"Kategori struk",kat_musik:"Musik",kat_momen:"Momen",kat_seru:"Seru-seruan",ketStruk_sahabat:"Buat foto bareng teman",ketStruk_ultah:"Buat yang lagi ulang tahun",ketStruk_kencan:"Buat kamu berdua",kat_tiket:"Tiket & Surat",ketStruk_bandara:"Terbang ke Bahagia dari Samarinda",ketStruk_bioskop:"Kursi, studio, dan film kalian",ketStruk_kapal:"Menyusuri Sungai Mahakam",ketStruk_resep:"Obat tertawa 3x sehari",ketStruk_saldo:"Saldo kenangan yang terus bertambah",jejakStruk:"Struk",strukDipilih:"Jenis struk: {nama} · isinya diacak tiap foto",ketStruk_klasik:"Pesanan lucu: tawa lepas, momen spesial",ketStruk_makanan:"Menu & harga ala kopitiam",ketStruk_ramalan:"Ramalan cinta, rezeki, kesehatan",ketStruk_playlist:"5 lagu Indonesia, seperti pemutar musik",ketStruk_hindia:"Daftar lagu Hindia",ketStruk_perunggu:"Daftar lagu Perunggu",kameraPetunjuk:"Ketuk tombol emas. Hitung mundur 3 detik, lalu senyum!",bidikMata:"Mata di garis · kotak = yang dicetak",
    tinjauIsi:"Atur sesukamu, lalu jadikan kenangan.",grpJepretan:"Jepretan",grpWarna:"Warna & cahaya",grpTulisan:"Tulisan di bingkai",
    hasilLangkah1:"Buka kamera HP",hasilLangkah2:"Pindai QR ini",hasilLangkah3:"Unduh & bagikan",hasilKembali:"Layar kembali ke awal sendiri",
    galatBantu:"Tidak apa-apa, coba sekali lagi. Kalau masih gagal, panggil kru kami ya.",prosesIsi:"Sebentar ya, bingkai & tulisan sedang dirangkai.",
    asli:"Asli",hangat:"Hangat",sejuk:"Sejuk",mono:"Monokrom",sepia:"Sepia",pudar:"Pudar",cerah:"Cerah"},
  en:{mulai:"Touch to begin",slogan:"Create. Experience. Collect.",sambut:"Craft a memory in our atelier",
    setuju:"Before we begin",setujuIsi:"Your photos and motion clip are stored securely for {hari} days and can only be opened with your own QR. After that they are deleted automatically.",
    setujuCek:"I agree to be photographed and to have the result stored as described above",lanjut:"Continue",kembali:"Back",
    pilihGaya:"Choose your format",pilihTema:"Choose a theme",
    single:"Single Photo",strip2:"2-Photo Strip",strip3:"3-Photo Strip",strip4:"4-Photo Strip",grid4:"2×2 Collage",
    receipt:"Memory Receipt",hidup:"Living Receipt (video)",card:"Koi Card",jenisStruk:"Receipt type",namaKartu:"Character name",elemen:"Element",
    bukanBayar:"NOT A PROOF OF PAYMENT",kartuAsli:"Genuine Koi Universe card",
    poster:"Movie Poster",tiket:"Concert Ticket",judulAdegan:"Film / moment title",pemeran:"Starring",artis:"Artist / band",lagu:"Favourite song",
    fotoKe:"Photo {i} of {n}",siap:"Ready?",senyum:"Smile!",ambil:"Take photo",
    tinjau:"Review",ulang:"Retake",filter:"Filter",terang:"Brightness",kontras:"Contrast",saturasi:"Colour",
    pesan:"Caption (optional)",tanggal:"Show date",simpan:"Make it a memory",
    proses:"Crafting your memory…",unggah:"Uploading {p}%",hasil:"Your memory is ready",
    pindai:"Scan the QR with your phone to download, replay and share",berlaku:"Available until {tgl}",
    selesai:"Done",cetak:"Print receipt",cetakFoto:"Print photo (4x6)",cetakFoto_bagikan:"Choose Print or the photo printer app.",cetakFoto_cetak:"Choose the photo printer, 4x6 paper.",cetakFoto_unduh:"Image saved; print it from the photo printer app.",kertas:"Printer paper width",salinan:"Copies: {n}",cetakJalan:"Printing…",cetakOk:"Printed. Tear gently sideways.",cetakQr:"Scan: save your photo & video",cetakSimpan:"Print receipt (printer app)",cetakBagikan:"Choose the thermal printer app (e.g. iPrint / Thermer) or Print.",cetakTanpaBt:"This browser has no Bluetooth. The receipt image was saved; print it from the printer app, or open the booth in Bluefy (iPad) / Chrome (Android).",acara:"Want a booth like this at your wedding or event? Atelier Dua Kenari, our sister studio. Details on the QR page.",gerak:"Motion Memory saved too",tanpaGerak:"Motion video isn't available on this device; your photo is saved",
    kameraGagal:"The camera couldn't start. Please call our crew.",kameraIzin:"Allow camera in iPad Settings → Safari → Camera.",
    gagal:"Something went wrong. Try again or call our crew.",cobaLagi:"Try again",rawat:"We'll be right back",
    batal:"Cancel",habis:"Time's up, back to start",ganti:"Switch camera",
    tiketJudul:"Enter your ticket code",tiketIsi:"The 6-letter code from the ticket page on your phone.",tiketKode:"Ticket code",tiketCek:"Use code",
    tiketBeli:"No ticket yet? Scan to buy with Kolam Koi points or QRIS.",
    qrisSini:"Pay with QRIS here",qrisAjak:"Want a photo here? Pay right on this screen",qrisAjakMulai:"from {rp}",qrisLangkah1:"Choose your photo",qrisLangkah2:"Scan QRIS & pay (any e-wallet / mobile banking)",qrisLangkah3:"Our cashier confirms, then start shooting",tiketAtau:"Already have a ticket code?",produkJudul:"What would you like?",produkKosong:"No booth products on sale yet. Please see our cashier.",qrisJudul:"{produk} · pay {rp} with QRIS",qrisIsi:"Scan this QRIS with your bank/e-wallet app. After paying, show the code below to our cashier.",qrisKode:"Code for the cashier",qrisTunggu:"Waiting for the cashier to confirm… This screen continues by itself.",qrisDitolak:"The cashier did not confirm this QRIS payment.",
    tiket_tidak_ada:"Code not found. Check the letters.",tiket_dipakai:"This code has already been used.",
    tiket_menunggu:"Your payment is still being checked by our cashier.",tiket_ditolak:"This code isn't valid. Please see our cashier.",
    kenangan:"SOUVENIR CARD · NO EXCHANGE VALUE",kenanganIsi:"Souvenir card: it can't be exchanged, sold or used in Kolam Koi.",
    tiketPilih:"Choose how to start",hargaMulaiKecil:"from",tiketPilihIsi:"Three ways, the same great photo. Pick whichever is easiest.",tiketKodeIsi:"The 6-letter code from our cashier or from the ticket page on your phone.",tiketMemberJudul:"Kolam Koi members: use points",tiketMemberIsi:"Scan with your phone and turn points into a ticket (or pay QRIS from your phone). Then type the code in the code box.",tiketMemberPoin:"{n} points per ticket",
    jejakLabel:"Step {i} of {n}",jejakSetuju:"Agree",jejakTiket:"Ticket",jejakGaya:"Format",jejakTema:"Theme",jejakFoto:"Photo",jejakQr:"QR",
    sambutSlogan:"A pair of koi, a cup of tea",sambutLangkah1:"Pick a format",sambutLangkah2:"Strike a pose",sambutLangkah3:"Scan the QR",sambutMulaiRp:"from {rp}",
    setujuLead:"Your privacy matters. Here's how your photos are kept:",setujuFakta1:"Safe for {hari} days",setujuFakta1b:"Photos & motion clip stored neatly",
    setujuFakta2:"Only via your own QR",setujuFakta2b:"You decide who to share it with",setujuFakta3:"Then deleted automatically",setujuFakta3b:"No need to ask our crew",
    produkIsi:"Pick one, then pay with QRIS on the next screen.",produkGaya:"{n} formats",produkLangkah:"Step 1 of 3",
    qrisLangkahIni:"Step 2 of 3",qrisTotal:"Amount to pay",qrisSisa:"Time left {w}",
    gayaIsi:"Each format has its own frame. Tap one to continue.",gayaTiket:"Included in your ticket",fotoN:"{n} photos",fotoN1:"1 photo",
    temaIsi:"The preview already uses your {gaya} format.",pilihStruk:"Pick your receipt",pilihStrukIsi:"Pick a category, then one receipt. Your photo sits on top; the rest is shuffled every photo.",kategoriStruk:"Receipt category",kat_musik:"Music",kat_momen:"Moments",kat_seru:"Just for fun",ketStruk_sahabat:"For photos with friends",ketStruk_ultah:"For the birthday person",ketStruk_kencan:"For the two of you",kat_tiket:"Tickets & Papers",ketStruk_bandara:"Fly from Samarinda to Happiness",ketStruk_bioskop:"Your seat, studio and film",ketStruk_kapal:"Cruise the Mahakam River",ketStruk_resep:"Laugh 3 times a day",ketStruk_saldo:"A memory balance that keeps growing",jejakStruk:"Receipt",strukDipilih:"Receipt type: {nama} · shuffled every photo",ketStruk_klasik:"Funny order: free laughter, a special moment",ketStruk_makanan:"Kopitiam-style menu & prices",ketStruk_ramalan:"Fortunes for love, luck, health",ketStruk_playlist:"5 Indonesian songs, like a music player",ketStruk_hindia:"Hindia song list",ketStruk_perunggu:"Perunggu song list",kameraPetunjuk:"Tap the gold button. 3-second countdown, then smile!",bidikMata:"Eyes on the line · frame = what prints",
    tinjauIsi:"Adjust it your way, then make it a memory.",grpJepretan:"Your shots",grpWarna:"Colour & light",grpTulisan:"Text on the frame",
    hasilLangkah1:"Open your phone camera",hasilLangkah2:"Scan this QR",hasilLangkah3:"Download & share",hasilKembali:"This screen returns to the start by itself",
    galatBantu:"No worries, try once more. If it still fails, please call our crew.",prosesIsi:"Hang on, we're adding your frame and text.",
    asli:"Original",hangat:"Warm",sejuk:"Cool",mono:"Mono",sepia:"Sepia",pudar:"Faded",cerah:"Vivid"}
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
const BoothInti={ikonLayout,gayaWakil,LAYOUT,LAYOUT_URUT,LAYOUT_PENUH,tataLetak,potongCover,FILTER,FILTER_URUT,filterPiksel,rapikan,TEMA_DASAR,temaCfg,FONT,
  STRUK,STRUK_URUT,STRUK_ACAK,STRUK_DATA,acak,ELEMEN,ELEMEN_URUT,RARITY_WARNA,
  TEKS,t,tglWita,pilihMime,mimeDasar,ekstensi,jalur,tandaTangan,urlBerkas,tokenSah,urlMemori};
if(typeof module!=="undefined"&&module.exports)module.exports=BoothInti;else g.BoothInti=BoothInti;
})(typeof window!=="undefined"?window:globalThis);
