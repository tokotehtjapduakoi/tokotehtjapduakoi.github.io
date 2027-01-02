/* iPadBooth kiosk · Tjap Dua Koi.
   Alur: staf masuk sekali → iPad disetujui pemilik → layar sambut (pelanggan, tanpa login) →
   persetujuan → katalog → bayar/tiket → bentuk struk → frame → kamera (+ Motion) → tinjau/ulang → unggah → QR. */
(function(){
"use strict";
const MG=window.MasukGoogle||null,CFG=window.BOOTH_CONFIG||{},I=window.BoothInti,K=window.BoothKamera,R=window.BoothKomposisi;
const $=id=>document.getElementById(id);
// Umpan balik ketukan (assets/gerak.js). Gagal dimuat = semua no-op.
const G=window.Gerak||{goyang(){},stempel(){},centang(){},getar(){},layar(){},pop(){}};
/* Rasa: bunyi kecil (WebAudio, tanpa file) + getar. Android: navigator.vibrate lewat Gerak. iPhone/iPad tidak punya vibrate:
   klik label <input switch> tersembunyi memicu haptic sistem (iOS 18), hanya bisa di dalam ketukan. Bisu diingat di perangkat. */
const Rasa=(()=>{let ac=null,bisu=false,sakelar=null;try{bisu=localStorage.getItem("booth.bisu")==="1"}catch(e){}
  const ctx=()=>{if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;try{ac=new A()}catch(e){return null}}
    if(ac.state==="suspended")ac.resume().catch(()=>{});return ac};
  function nada(f,ms,vol,mulai,tipe){const c=ctx();if(!c)return;const t0=c.currentTime+(mulai||0),o=c.createOscillator(),g=c.createGain();
    o.type=tipe||"sine";o.frequency.setValueAtTime(f,t0);g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(vol,t0+.006);
    g.gain.exponentialRampToValueAtTime(.0001,t0+ms/1000);o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+ms/1000+.03)}
  function rana(){const c=ctx();if(!c)return;const n=Math.floor(c.sampleRate*.09),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;f.type="bandpass";f.frequency.value=2400;g.gain.value=.14;
    s.connect(f);f.connect(g);g.connect(c.destination);s.start();nada(1700,35,.035,0,"square")}
  const BUNYI={tik:()=>nada(880,70,.05),rana,sukses:()=>{nada(660,160,.05);nada(990,260,.05,.12)},
    galat:()=>{nada(240,130,.06,0,"triangle");nada(180,180,.06,.15,"triangle")}};
  const GETAR={tik:12,rana:20,sukses:"sukses",galat:"galat"};
  function haptik(){if(navigator.vibrate)return;
    if(!sakelar){sakelar=document.createElement("label");sakelar.setAttribute("aria-hidden","true");
      sakelar.style.cssText="position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      sakelar.innerHTML='<input type="checkbox" switch tabindex="-1">';document.body.appendChild(sakelar)}
    try{sakelar.click()}catch(e){}}
  return{haptik,siap:ctx,get bisu(){return bisu},
    atur(v){bisu=!!v;try{localStorage.setItem("booth.bisu",bisu?"1":"0")}catch(e){}},
    bunyi(j){if(!bisu)try{BUNYI[j]&&BUNYI[j]()}catch(e){}},
    rasa(j){this.bunyi(j);G.getar(GETAR[j]||10)}};
})();
// Ketukan tombol: haptic iPhone/iPad + buka kunci audio (iOS hanya mengizinkan bunyi setelah ketukan pertama).
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("button,[role=button],.ajak,.layar-penuh.sambut")){Rasa.siap();Rasa.haptik()}},true);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tunda=ms=>new Promise(ok=>setTimeout(ok,ms));
const putus=e=>/Failed to fetch|NetworkError|Load failed|network error/i.test((e&&e.message)||String(e));
// Pesan dari server (RAISE, bahasa Indonesia) ditampilkan apa adanya; galat teknis (Postgres/JS, bahasa Inggris) diganti kalimat umum.
const teknis=m=>/duplicate key|violates|constraint|syntax|relation |column |function |permission denied|undefined|null|TypeError|JWT|PGRST|is not a function/i.test(m);
const pesanGalat=e=>{const m=(e&&e.message)||String(e);if(putus(e))return "Koneksi internet bermasalah.";
  if(teknis(m)){console.error(e);return "Ada gangguan di sistem. Coba sekali lagi, atau panggil kru kami."}return m};
const SJAWAL=()=>window.BoothJendelaSesi?BoothJendelaSesi.awal():null;
const HASIL_DETIK=90,HITUNG_DETIK=7; // hitung mundur tiap foto: pemilik 23 Des "dilamain jadi 7 detik"

const S={jepret:null,ukuran:null,flash:null,tercetak:false,sisaCetak:0,tiketCetak:null,antre:null,sb:null,user:null,device:null,kiosk:null,screen:"muat",lang:"id",galat:"",sibuk:false,
  layout:null,tema:null,overlay:null,sesi:null,shots:[],klip:[],motion:null,motionMime:null,
  atur:{filter:null,brightness:1,contrast:1,saturation:1},teks:"",tglFoto:false,setuju:false,izin:{tv:false,ig:false},produk:null,sesiUntuk:null,
  hasil:null,fotoUrl:null,videoUrl:null,tambah:false,mauJendela:false,jendelaPilih:SJAWAL(),jendelaIsi:[],jalan:false,hadap:"user",giliran:0,muka:[],cermin:[],motionCermin:false,
  struk:"kop2",arah:"v",strukMm:80,kertas:"struk",stiker:[],batas:{},terpilih:false,lihat:null,kelompok:"",calon:[]};
// Cermin hanya untuk kamera depan (seperti kaca); kamera belakang tidak pernah dibalik.
const cerminAktif=()=>S.hadap==="user"&&st().mirror!==false;
let logo=null,diamSejak=Date.now(),hasilSampai=0;
const t=(k,isi)=>I.t(S.lang,k,isi);
const st=()=>(S.kiosk&&S.kiosk.settings)||{};
// Setelan cetak pemilik (booth_settings.print). Server lama tanpa kolom: cetak struk tetap ada, otomatis mati, 4R disembunyikan.
const cetakAtur=()=>{const p={aktif:true,otomatis:false,salinan:1,struk_mm:80,foto:false,mutu:"tajam",...(st().print||{})};window.BOOTH_STRUK_MM=p.struk_mm;window.BOOTH_MUTU=p.mutu;return p};
// TV Karavan: tamu memilih sendiri tampil di TV toko / boleh diunggah ke IG (bawaan: tidak). Izin terpisah, bisa dicabut dari halaman QR.
const IZIN={id:{tanya:"Kami minta izin share wajah kakak yang cantik dan ganteng di platform kami, ya",tv:"Boleh di TV karavan",ig:"Boleh di IG @tokoteh.tjapduakoi"},
  en:{tanya:"May we share your lovely faces on our platforms?",tv:"Yes, on the caravan TV",ig:"Yes, on IG @tokoteh.tjapduakoi"}};
const tz=k=>(IZIN[S.lang]||IZIN.id)[k];
/* Alur baru (pemilik 23 Des): katalog + harga -> bayar -> bentuk struk -> frame -> foto -> ulang yang kurang suka -> tulisan & tanggal. */
const ALUR={id:{bentuk:"Mau utuh atau dipotong?",utuh:"Utuh",utuhIsi:"Satu foto besar 10 x 15 cm",potong:"Dipotong",potongIsi:"Jadi 2 sampai 4 kartu, bisa dibagi",ptJudul:"Mau dipotong jadi apa?",ptIsi:"Semuanya dari satu lembar. Tiap kartu ada QR-nya.",ptV:"Kartu rebahan",ptH:"Kartu berdiri",pt:{2:["2 kartu","1 foto tiap kartu, 2 kali jepret"],3:["3 kartu","1 besar, 2 kecil, 3 kali jepret"],4:["2 kartu","2 foto tiap kartu, 2 kali jepret"],5:["4 kartu kecil","1 foto tiap kartu, 4 kali jepret"],6:["2 kartu","3 foto tiap kartu, 3 kali jepret"],7:["1 strip dan 2 kartu","4 kali jepret"],8:["Sepasang kartu","gambarnya bersambung, 2 kali jepret"]},jenisKertas:"Mau dicetak di apa?",kStruk:"Struk",kSt:"Strip foto",kStIsi:"5 x 15 cm",k4r:"Foto 4R",k4rIsi:"10 x 15 cm",judulSt:"1 strip foto",isiSt:"Isi 2, 3, atau 4 foto. Kalian yang pilih.",judulSt2:"2 strip kembar",isiSt2:"Dua strip yang sama, satu buat temanmu.",strip:"Mau berapa strip?",strip1:"1 strip",strip2:"2 strip",jatah:n=>`Ambil ${n} strip kalian di printer.`,judul4r:"Satu lembar penuh",isi4r:"Kertas foto 10 x 15 cm, pas buat dipajang.",hidupFoto:"Foto Hidup",hidupFotoIkut:"Sudah termasuk",hidupFotoIsi:"Foto kalian jadi video bergerak 15 detik, pas buat Story.",fotoCetak:"Foto cetak",arahFoto:"Fotonya mau bentuk apa?",arah:"Struknya mau bentuk apa?",arahIsi:"Ketuk salah satu.",v:"Memanjang ke bawah",h:"Memanjang ke samping",jepret:"Mau berapa kali jepret?",jepretIsi:"Semua jepretannya masuk ke frame kalian.",kali:n=>n+" kali",nFrame:n=>`${n} pilihan frame`,frame:"Pilih frame-nya",frameIsi:"Geser ke samping, lalu ketuk yang kalian suka.",frameKetuk:"Ketuk yang kalian suka.",kiri:"Geser ke kiri",kanan:"Geser ke kanan",
    namaUltah:"Nama di bingkai",namaIsi:"Yang ulang tahun",qrJalan:"Fotonya lagi dikirim. QR-nya sebentar lagi muncul di sini.",qrGagal:"Sinyalnya putus. Jangan ditutup dulu, fotonya belum terkirim.",qrLagi:"Kirim lagi",panggil:"Panggil kru sebentar ya",panggilKode:"Kode kalian aman. Sesudah kru membuka booth, kalian lanjut dari sini.",panggilBelum:"Belum ada yang dibayar. Kru kami perlu membuka booth dulu.",panggilKru:"Khusus kru",qrJadi:"QR sudah siap",antreFoto:"Fotonya dikirim dulu, habis itu langsung dicetak.",kameraIzinWin:"Kameranya belum diizinkan. Panggil kru ya.",cetakDriver:"Struknya lagi keluar dari printer. Belum keluar? Panggil kru ya.",puas:"Udah suka fotonya?",terang:"Terangkan foto",redup:"Terlalu gelap. Panggil kru buat nyalain lampu, terus foto ulang ya.",puasUlang:"Ulang",puasYa:"Udah puas",puasSisa:n=>`Lanjut sendiri dalam ${n} detik`,semua:"Foto ulang semua",tulis:"Tambah tulisan & tanggal",tulisan:"Tulisan di foto (boleh kosong)",contohTulis:"Ngeteh bareng Rani",tgl:"Pakai tanggal hari ini",pakai:"Pakai yang ini",lain:"Lihat yang lain",voucher:"Vouchernya mau jadi apa?",voucherIsi:"Dua-duanya gratis. Ketuk salah satu.",voucherSemua:"Semuanya gratis. Ketuk salah satu.",strukBiasa:"Struk biasa",flashOn:"Flash nyala",flashOff:"Flash mati",antreKirim:"Sebentar, cetakan kalian lagi masuk antrean…",antreTunggu:n=>n>0?`${n} lagi sebelum kalian.`:"Sebentar lagi giliran kalian.",antreNomor:"Nomor kalian",antrePrinter:n=>`Printer nomor ${n}.`,antreSiap:"Kru kami lagi menyiapkan printernya.",antreJalan:"Lagi dicetak sekarang.",antreJadi:"Sudah jadi. Ambil di meja cetak, ya.",antreBatal:"Cetakan ini dibatalkan. Tanya kru kami, ya.",antreGagal:"Cetakannya belum masuk antrean. Ketuk tombol cetak sekali lagi.",tc:"Tambah cetak",tcTanya:"Mau tambah cetak?",tcIsi:rp=>`${rp} per lembar, fotonya sama persis.`,tcSekali:rp=>`Sekali bayar ${rp}, bebas mau berapa lembar sampai 8. Pilih sekarang, ya.`,tcKurang:"Kurangi lembar",tcTambah:"Tambah lembar",tcNanti:"Nggak dulu",tcBayar:rp=>`Bayar ${rp}`,tcOk:"Sudah tercetak. Mau lagi buat teman?",tcCetak:n=>`Cetak ${n} lembar`,tcLunas:"Sudah lunas. Ketuk tombol cetak, ya.",tcTolak:"Pembayarannya belum bisa diterima. Tanya kasir, ya.",tcGagal:"Belum tersambung. Coba lagi, ya.",ukuran:"Ukuran struk",uk58:"Kecil",uk80:"Besar",lebar:n=>`lebar ${n} cm`,mulai:"mulai ",email:"Kirim ke email",emailJudul:"Kirim foto ke email",emailIsi:"Buat jaga-jaga kalau QR-nya hilang. Alamatnya cuma dipakai buat kirim foto ini.",emailLampir:"Sudah terkirim, berkas fotonya ikut terlampir. Cek kotak masuk, atau folder spam.",emailAlamat:"Alamat email",emailKirim:"Kirim",emailTutup:"Tutup",emailTebak:"Maksudnya",emailJalan:"Fotonya lagi dikirim, bisa sampai 1 menit",emailRagu:"Fotonya mungkin sudah terkirim. Cek kotak masuk atau folder spam 2 menit lagi. Belum ada? Pakai QR-nya, fotonya sama.",emailOk:"Sudah terkirim. Cek kotak masuk, atau folder spam.",emailSalah:"Alamat emailnya belum benar. Contoh: nama@gmail.com",emailBatas:"Foto ini sudah beberapa kali dikirim. Pakai QR-nya, atau panggil kru.",emailGagal:"Belum terkirim. Coba lagi, atau pakai QR-nya.",strukCetak:"Struk cetak",strukHidup:"Struk Hidup",hidupSiap:"Menyiapkan video kalian",tambah:"Tambah Struk Hidup",lanjutRp:rp=>"Lanjut, "+rp,
    keluar:"Keluar",yakin:"Keluar tanpa menyimpan foto?",yakinIsi:"Foto kalian akan dihapus. Kode tiketnya masih bisa dipakai lagi.",voucherTutup:"Cetakan untuk voucher ini lagi tutup. Kode kalian masih berlaku, simpan dulu ya.",tiketLama:"Tiket ini belum bisa dipakai di sini. Tolong panggil kru, ya.",tetap:"Tidak jadi",ya:"Ya, keluar",
    harga:"Pilih dulu, bayarnya di langkah berikutnya.",bayar:rp=>"Bayar QRIS "+rp,receipt:"Foto kalian dicetak jadi struk. Versi berwarnanya masuk ke HP.",hidup:"Struk cetak, ditambah video bergerak buat Story.",tambahIsi:"Foto kalian jadi video bergerak 15 detik, pas buat Story.",tj:"Tambah Jendela Tangan",tjIsi:"Bikin jendela pakai tangan, lalu foto lagi di dalamnya. Bisa sampai 7 jendela tiap foto."},
  en:{bentuk:"One big photo or cut into cards?",utuh:"One big photo",utuhIsi:"A single 10 x 15 cm print",potong:"Cut into cards",potongIsi:"2 to 4 cards to share",ptJudul:"How should we cut it?",ptIsi:"All from one sheet. Every card has its own QR.",ptV:"Wide cards",ptH:"Tall cards",pt:{2:["2 cards","1 photo on each, 2 shots"],3:["3 cards","1 big, 2 small, 3 shots"],4:["2 cards","2 photos on each, 2 shots"],5:["4 small cards","1 photo on each, 4 shots"],6:["2 cards","3 photos on each, 3 shots"],7:["1 strip and 2 cards","4 shots"],8:["A pair of cards","one picture across both, 2 shots"]},jenisKertas:"What should we print on?",kStruk:"Receipt",kSt:"Photo strips",kStIsi:"5 x 15 cm",k4r:"4R photo",k4rIsi:"10 x 15 cm",judulSt:"1 photo strip",isiSt:"With 2, 3, or 4 photos. You choose.",judulSt2:"2 matching strips",isiSt2:"Two of the same strip, one for a friend.",strip:"How many strips?",strip1:"1 strip",strip2:"2 strips",jatah:n=>`Pick up your ${n} strip${n>1?"s":""} at the printer.`,judul4r:"One full sheet",isi4r:"10 x 15 cm photo paper, ready to display.",hidupFoto:"Living Photo",hidupFotoIkut:"Included",hidupFotoIsi:"Your photos become a 15-second moving video for your Story.",fotoCetak:"Printed photo",arahFoto:"What shape should your photo be?",arah:"What shape would you like?",arahIsi:"Tap one.",v:"Long and tall",h:"Long and wide",jepret:"How many shots?",jepretIsi:"Every shot goes into your frame.",kali:n=>n+(n===1?" shot":" shots"),nFrame:n=>`${n} frames to choose from`,frame:"Pick your frame",frameIsi:"Swipe sideways, then tap the one you like.",frameKetuk:"Tap the one you like.",kiri:"Scroll left",kanan:"Scroll right",
    namaUltah:"Name on the frame",namaIsi:"Birthday person",qrJalan:"Sending your photo. The QR will show up here soon.",qrGagal:"The signal dropped. Please don't close this yet, your photo hasn't been sent.",qrLagi:"Send again",panggil:"Please call our crew",panggilKode:"Your code is safe. Once our crew unlocks the booth, you can continue from here.",panggilBelum:"Nothing has been paid yet. Our crew needs to unlock the booth first.",panggilKru:"Crew only",qrJadi:"The QR is ready",antreFoto:"Sending your photo first, then it prints.",kameraIzinWin:"The camera is not allowed yet. Please call our crew.",cetakDriver:"Your receipt is coming out of the printer. Nothing yet? Please call our crew.",puas:"Happy with this one?",terang:"Brighten photo",redup:"It's too dark. Ask our crew to turn on the light, then retake it.",puasUlang:"Retake",puasYa:"Keep it",puasSisa:n=>`Continues by itself in ${n} seconds`,semua:"Retake all",tulis:"Add text & date",tulisan:"Text on the photo (optional)",contohTulis:"Tea with Rani",tgl:"Add today's date",pakai:"Use this one",lain:"See the others",voucher:"What would you like for your voucher?",voucherIsi:"Both are free. Tap one.",voucherSemua:"All of them are free. Tap one.",strukBiasa:"Regular receipt",flashOn:"Flash on",flashOff:"Flash off",antreKirim:"One moment, adding your print to the queue…",antreTunggu:n=>n>0?`${n} ahead of you.`:"You're up next.",antreNomor:"Your number",antrePrinter:n=>`Printer number ${n}.`,antreSiap:"Our crew is getting the printer ready.",antreJalan:"Printing now.",antreJadi:"It's ready. Pick it up at the print desk.",antreBatal:"This print was cancelled. Please ask our crew.",antreGagal:"Your print isn't in the queue yet. Tap print again.",tc:"Extra prints",tcTanya:"Want extra prints?",tcIsi:rp=>`${rp} each, exactly the same photo.`,tcSekali:rp=>`Pay ${rp} once and choose up to 8 copies. Pick the number now.`,tcKurang:"Fewer copies",tcTambah:"More copies",tcNanti:"Not now",tcBayar:rp=>`Pay ${rp}`,tcOk:"Printed. More for your friends?",tcCetak:n=>`Print ${n}`,tcLunas:"Paid. Tap the print button.",tcTolak:"The payment was not accepted. Please ask the cashier.",tcGagal:"No connection. Please try again.",ukuran:"Receipt size",uk58:"Small",uk80:"Large",lebar:n=>`${n} cm wide`,mulai:"from ",email:"Send to email",emailJudul:"Send the photos to email",emailIsi:"Handy if you lose the QR. We only use the address to send this photo.",emailLampir:"Sent, with the photo file attached. Check your inbox or spam folder.",emailAlamat:"Email address",emailKirim:"Send",emailTutup:"Close",emailTebak:"Did you mean",emailJalan:"Sending your photo, this can take up to a minute",emailRagu:"Your photo may already be on its way. Check your inbox or spam folder in 2 minutes. Nothing there? Use the QR, it is the same photo.",emailOk:"Sent. Check your inbox or spam folder.",emailSalah:"That address does not look right. Example: name@gmail.com",emailBatas:"These photos have been sent a few times already. Use the QR, or call our crew.",emailGagal:"Not sent yet. Try again, or use the QR.",strukCetak:"Printed receipt",strukHidup:"Living Receipt",hidupSiap:"Getting your video ready",tambah:"Add Living Receipt",lanjutRp:rp=>"Continue, "+rp,
    keluar:"Leave",yakin:"Leave without saving?",yakinIsi:"Your photos will be deleted. Your ticket code can still be used.",voucherTutup:"Prints for this voucher are paused. Your code is still valid, please keep it.",tiketLama:"This ticket can't be used here yet. Please call our crew.",tetap:"Stay",ya:"Yes, leave",
    harga:"Pick one first. You pay on the next step.",bayar:rp=>"Pay QRIS "+rp,receipt:"Your photo printed as a receipt, with a colour copy on your phone.",hidup:"The printed receipt plus a moving video for your Story.",tambahIsi:"Your photos become a 15-second moving video for your Story.",tj:"Add Hand Windows",tjIsi:"Make a window with your hands, then take another photo inside it. Up to 7 windows per photo."}};
const ta=k=>(ALUR[S.lang]||ALUR.id)[k];
// Struk Hidup = tambahan di atas struk biasa (pemilik 23 Des: "anggap kayak addon"). Hanya bila tepat satu paket biasa dan satu paket Struk Hidup dijual.
const paketTambah=(mm=ukuranKini())=>{const p=produkStruk().filter(x=>!mm||mmPaket(x.layouts)===mm),h=p.filter(x=>jenisProduk(x)==="hidup"),d=p.filter(x=>jenisProduk(x)!=="hidup");return h.length===1&&d.length===1&&h[0].price>d[0].price?{dasar:d[0],hidup:h[0]}:null};
const CONTOH={receipt:["kar","kop","kal"],hidup:["pes","luk","kon"]},KIPAS_ARAH=["kar","kon","kap"];
const contohStruk=j=>`<span class="contoh" aria-hidden="true">${(CONTOH[j]||CONTOH.receipt).map(x=>`<img src="struk/${SB.contoh(x,"v",80,"kecil")}.webp" alt="">`).join("")}</span>`;
const jenisProduk=p=>(p.layouts||[]).includes("hidup")?"hidup":"receipt";
const awalFoto=()=>S.voucher&&pilihanVoucher().length>1?"voucher":st().pay_enabled?"tiket":"setuju";
// Cetakan Hidup (22 Des 2026): QR kenangan ikut tercetak di semua cetakan; video gerak disimpan lebih lama dari foto.
const HIDUP={id:{qr:"Scan, foto kalian bergerak",struk:"Scan: foto kalian bergerak",setuju:n=>`Video gerak disimpan ${n} hari supaya cetakan kalian tetap bisa bergerak saat QR-nya di-scan.`},
  en:{qr:"Scan to see it move",struk:"Scan: see your photo move",setuju:n=>`The motion clip is kept for ${n} days so your print still moves when its QR is scanned.`}};
const th=k=>(HIDUP[S.lang]||HIDUP.id)[k];
// Beranda booth (pemilik 19 Des): "kamera" = cermin langsung + hiasan koi; "hemat" = layar koi tanpa kamera. Disimpan per iPad.
const CERMIN={id:"Cermin saja, belum ada foto yang diambil.",en:"Just a mirror. No photo has been taken yet."};
const beranda=()=>{try{return localStorage.getItem("booth.beranda")==="hemat"?"hemat":"kamera"}catch(e){return "kamera"}};
function aturCermin(){const m=$("mulai");if(S.screen!=="sambut"||!m||beranda()==="hemat"||document.visibilityState==="hidden")return BoothCermin.mati();
  BoothCermin.nyala($("cermin"),hidup=>{const x=$("mulai");if(x)x.classList.toggle("hidup",hidup)})}
async function rpc(fn,a){const {data,error}=await S.sb.rpc(fn,a||{});if(error)throw error;return data}

function deviceId(){let id=null;try{id=localStorage.getItem("booth.device")}catch(e){}
  if(!/^[0-9a-f]{32}$/.test(id||"")){const b=new Uint8Array(16);crypto.getRandomValues(b);
    id=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");try{localStorage.setItem("booth.device",id)}catch(e){}}
  return id}

/* ---------- Render ---------- */
function ke(layar){S.screen=layar;if(layar!=="sambut")BoothCermin.mati();diamSejak=Date.now();render()}
// Cubit-perbesar hanya di layar kru. Di layar tamu dikunci: kalau tidak, tamu berikutnya mendapat layar yang masih membesar.
function kunciUkuran(){const m=document.querySelector("meta[name=viewport]"),isi="width=device-width,initial-scale=1,viewport-fit=cover"+(["masuk","tunggu","izin","staf"].includes(S.screen)?"":",maximum-scale=1,user-scalable=no");if(m.content!==isi)m.content=isi}
function render(){kunciUkuran();const a=$("app");a.dataset.layar=S.screen;a.dataset.kertas=S.kertas==="pt"?"4r":S.kertas;
  mulaiWaktu();const v=V[S.screen];a.innerHTML=(v?v():"")+(berwaktu()?`<p class="visually-hidden" id="sisa-suara" role="status"></p>`:"");const b=B[S.screen];if(b)b();detakWaktu();
  a.querySelectorAll(".kipas img").forEach(i=>i.decode().catch(()=>{}).then(()=>i.classList.add("siap"))); // tanpa ini sempat tampil bayangan kosong
  const bb=$("bunyi");if(bb)bb.onclick=e=>{e.stopPropagation();Rasa.atur(!Rasa.bisu);const on=!Rasa.bisu;bb.setAttribute("aria-pressed",String(on));
    bb.innerHTML=ikon(on?"suara":"bisu");G.pop(bb);if(on)Rasa.bunyi("tik")};
  if(S.screen==="sambut"||S.screen==="setuju")siapkanKipas();
  if(S.screen==="galat")Rasa.rasa("galat");
  const f=a.querySelector("[autofocus]");if(f)f.focus()}
/* Gambar contoh "Mau foto apa?" dulu, sesudahnya frame yang tampil di kipas. Safari mengunduh semuanya bersamaan, jadi jangan minta frame yang belum tampil. Dipegang di sini supaya tidak dibuang peramban. */
let stokKipas=null;
const siapkanKipas=()=>{if(stokKipas)return;const ambil=u=>{const i=new Image();i.src=`struk/${u}.webp`;return i};stokKipas=[...CONTOH.receipt,...CONTOH.hidup].map(j=>ambil(SB.contoh(j,"v",80,"kecil")));Promise.allSettled(stokKipas.map(i=>i.decode())).then(()=>stokKipas.push(...[...new Set([...KIPAS_ARAH,...SB.jumlah().flatMap(n=>SB.untuk(n).slice(0,3))])].flatMap(j=>["v","h"].map(a=>ambil(SB.contoh(j,a))))))};
const brand=()=>`<div class="merek"><span class="merek-logo stempel-teh" id="logo-staf" aria-hidden="true">茶</span><span>iPadBooth<small>Tjap Dua Koi</small></span></div>`;
/* Ikon garis sederhana (24x24, warna ikut teks). */
const IKON={kiri:'<path d="M15 5l-7 7 7 7"/>',kanan:'<path d="M9 5l7 7-7 7"/>',
  kamera:'<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  bintang:'<path d="M12 3.5l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.2l-5.1 2.7 1.1-5.6-4.2-3.9 5.7-.7z"/>',
  qr:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5M20 14v6h-6M17 18h.01"/>',
  perisai:'<path d="M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/><path d="M9 12.2l2.1 2.1 4-4.2"/>',
  petir:'<path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z"/>',
  jam:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  hapus:'<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>',
  bingkai:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><rect x="8" y="6" width="8" height="8"/><path d="M9.5 17.5h5"/>',
  tiket:'<path d="M3.5 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4V18h17v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6h-17z"/><path d="M14.5 6v12" stroke-dasharray="2 2"/>',
  palet:'<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.6-1 1-2-.7-1.2 0-2.5 1.5-2.5H17a3.8 3.8 0 0 0 3.5-3.8c0-4.8-3.8-8.7-8.5-8.7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.3" r="1"/><circle cx="14.8" cy="7.6" r="1"/>',
  pena:'<path d="M4.5 19.5l4-1 10.5-10.5-3-3L5.5 15.5z"/><path d="M14 7l3 3"/>',
  seru:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.3v.2"/>',
  kru:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
  suara:'<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  bisu:'<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 10l4 4M20 10l-4 4"/>'
};
const ikon=n=>`<svg class="ik" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[n]||""}</svg>`;
// Logo koi asli (gambar tangan) berenang pelan di belakang judul layar sambut. Bukan ilustrasi baru dari kode.
const sepasangKoi=()=>`<div class="koi-renang" aria-hidden="true"><img src="../assets/logo.png" alt=""></div>`;
// Harga produk termurah (sudah ada di data kiosk; tanpa panggilan server baru).
const hargaMulai=()=>{if(!st().pay_enabled)return 0;const hs=(S.kiosk&&S.kiosk.produk||[]).filter(p=>!(p.layouts||[]).includes("cetak")).map(p=>Number(p.price)).filter(n=>n>0);return hs.length?Math.min(...hs):0};
/* Jejak langkah pelanggan: setuju → (tiket) → struk → foto → QR. */
function jejak(kini,ringkas){const L=["setuju",...(st().pay_enabled?["tiket"]:[]),"tema","foto","qr"];
  const i=L.indexOf(kini);if(i<0)return "";const nama={setuju:"jejakSetuju",tiket:"jejakTiket",tema:"jejakStruk",foto:"jejakFoto",qr:"jejakQr"};
  return `<ol class="jejak${ringkas?" ringkas":""}" aria-label="${esc(t("jejakLabel",{i:i+1,n:L.length}))}">${L.map((k,j)=>`<li class="${j<i?"lewat":j===i?"kini":""}"${j===i?' aria-current="step"':""}>
    <span class="titik">${j<i?"✓":j+1}</span><span class="nama">${esc(k==="tema"&&kertasFoto()?"Frame":t(nama[k]))}</span></li>`).join("")}</ol>`}
// Harga singkat untuk badge bulat: 8000 → "8rb" (EN "8k"), 12500 → "12,5rb".
const rb=n=>{n=Math.round(Number(n)||0);if(n<1000)return String(n);const k=Math.round(n/100)/10;return S.lang==="en"?k+"k":String(k).replace(".",",")+"rb"};
const badgeHarga=(n,mulai)=>`<span class="badge-harga" aria-label="${esc(mulai?t("qrisAjakMulai",{rp:rupiah(n)}):rupiah(n))}">${mulai?`<small aria-hidden="true">${esc(t("hargaMulaiKecil"))}</small>`:""}<span aria-hidden="true">${esc(rb(n))}</span></span>`;
const kepala=kini=>`<div class="atas">${brand()}${jejak(kini)}${waktu()}<button type="button" class="g-bisu" data-g-bisu aria-label="Bunyi"></button></div>`;
const sisaQris=()=>{const q=S.qris;if(!q||!q.sejak)return "15:00";const d=Math.max(0,Math.ceil((15*60e3-(Date.now()-q.sejak))/1000));
  return Math.floor(d/60)+":"+String(d%60).padStart(2,"0")};
const tombolBunyi=()=>{const en=S.lang==="en",on=!Rasa.bisu;
  return `<button type="button" class="chip bunyi" id="bunyi" aria-pressed="${on}" aria-label="${en?"Sound":"Bunyi"}">${ikon(on?"suara":"bisu")}</button>`};
// Flash (pemilik 23 Des): layar putih penuh sesaat sebelum jepret, kamera depan saja. Bawaan: ikut gelapnya ruangan sampai tamu memilih sendiri.
const WINDOWS=!!window.BoothCetak&&BoothCetak.windows(),ALAT=WINDOWS?"laptop":"iPad"; // laptop Windows: kata di layar kru dan jalur cetaknya beda
const izinKamera=WINDOWS?"Kamera belum diizinkan. Klik ikon di kiri alamat situs, izinkan kamera,":"Kamera belum diizinkan. Buka Pengaturan iPad, izinkan kamera untuk browser ini,";
const flashLuar=()=>{try{return localStorage.getItem("booth.flash")==="luar"}catch(e){return false}}; // lampu luar menyala terus: layar tidak perlu ikut
const nyala=n=>(st().saklar||{})[n]!==false; // sakelar fitur dari Pemilik Booth; tidak ada = menyala
const flashBisa=()=>nyala("flash")&&S.hadap==="user"&&!flashLuar();
const tombolEmail=()=>nyala("email")?`<button class="btn ghost" id="ke-email">${esc(ta("email"))}</button>`:"";
/* ---------- Alur lengkap (pemilik 29 Des 2026): timer memilih, jepret lebih lalu pilih, filter standar, stiker. Sakelar dan angkanya di Pemilik Booth, Sakelar. ---------- */
const ANGKA={detik_bingkai:120,detik_pilih:45,detik_cek:60,detik_hias:90,detik_tambah:30,stiker_maks:8,jepret_lebih:2},angka=k=>(st().saklar||{})[k]||ANGKA[k];
const HIAS={id:{pilihkan:"Pilihkan buat kami",semua:"Semua",lukisan:"Lukisan",main:"Permainan",jalan:"Jalan-jalan",dulu:"Nostalgia",canda:"Candaan",pilih:n=>`Pilih ${n} foto`,pilihIsi:"Ketuk yang paling kalian suka. Sisanya kami hapus.",lanjut:"Lanjut",keHias:"Lanjut menghias",hias:"Hias fotonya",filter:"Warna",stiker:"Stiker",isi:(n,m)=>`${n} dari ${m}`,buang:"Buang stiker",kosong:"Ketuk stikernya, lalu geser.",sisa:n=>`Sisa ${n} detik`,plus:n=>`+${n} detik`,tambah:n=>`Tambah ${n} detik`,foto:n=>n+" foto",dari:(n,m)=>`Jepret ${m}, pilih ${n}`,lebih:"Jepretnya dilebihkan, nanti kalian pilih yang paling bagus.",asli:"Asli",mono:"Hitam putih",hangat:"Hangat",sejuk:"Dingin",film:"Film"},
  en:{pilihkan:"Pick one for us",semua:"All",lukisan:"Paintings",main:"Games",jalan:"Travel",dulu:"Nostalgia",canda:"Jokes",pilih:n=>`Pick ${n} photo${n>1?"s":""}`,pilihIsi:"Tap the ones you love. We delete the rest.",lanjut:"Next",keHias:"Decorate",hias:"Decorate your photos",filter:"Colour",stiker:"Stickers",isi:(n,m)=>`${n} of ${m}`,buang:"Remove sticker",kosong:"Tap a sticker, then drag it.",sisa:n=>`${n} seconds left`,plus:n=>`+${n} sec`,tambah:n=>`Add ${n} seconds`,foto:n=>n+(n>1?" photos":" photo"),dari:(n,m)=>`Take ${m}, pick ${n}`,lebih:"We take a few extra, then you pick the best.",asli:"Original",mono:"Black & white",hangat:"Warm",sejuk:"Cool",film:"Film"}};
const tl=k=>(HIAS[S.lang]||HIAS.id)[k];
const KELOMPOK={lukisan:["luk","mus","oli","adm","omb","ter","kep"],main:["kar","kdk","cat","mah"],jalan:["pos","pes","kap","kam","ber","mej","pas"],dulu:["tv","kon","kas","jen","kop","res"],canda:["dek","srt","klh","kal","kor","ins","rap","ban","gru"]};
const BATAS={bentuk:"bingkai",arah:"bingkai",jepret:"bingkai",struk:"bingkai",pilih:"pilih",tinjau:"cek",hias:"hias"},berwaktu=()=>nyala("timer")&&!!BATAS[S.screen];
const menit=ms=>{const d=Math.max(0,Math.ceil(ms/1000));return Math.floor(d/60)+":"+String(d%60).padStart(2,"0")};
// Lampion yang minyaknya turun: isinya = sisa waktu. Tidak ada saat timer dimatikan pemilik.
const waktu=()=>berwaktu()?`<span class="waktu-baris"><span class="waktu" role="timer" aria-live="off"><svg viewBox="0 0 24 28" aria-hidden="true"><path class="tali" d="M12 0v4M12 24v4"/><path class="badan" d="M12 4c6 0 9 4 9 10s-3 10-9 10-9-4-9-10 3-10 9-10Z"/><g clip-path="inset(var(--habis,0%) 0 0 0)"><path class="isi" d="M12 4c6 0 9 4 9 10s-3 10-9 10-9-4-9-10 3-10 9-10Z"/></g><path class="tali" d="M8 4h8M8 24h8"/></svg><b>${menit((S.batas[BATAS[S.screen]]||Date.now()+angka("detik_"+BATAS[S.screen])*1000)-Date.now())}</b></span>${nyala("tambah")&&!S.batas["+"+BATAS[S.screen]]?`<button type="button" data-tambah-waktu aria-label="${esc(tl("tambah")(angka("detik_tambah")))}">${esc(tl("plus")(angka("detik_tambah")))}</button>`:""}</span>`:"";
// Tambahan waktu: sekali per kelompok layar (memilih bingkai, foto, cek, hias), supaya antrean tetap jalan.
document.addEventListener("click",e=>{const b=e.target.closest("[data-tambah-waktu]"),k=BATAS[S.screen];if(!b||!S.batas[k]||S.batas["+"+k])return;S.batas["+"+k]=1;S.batas[k]+=angka("detik_tambah")*1000;document.querySelectorAll("[data-tambah-waktu]").forEach(x=>{x.disabled=true;x.style.visibility="hidden"});detakWaktu()});
function mulaiWaktu(){const k=BATAS[S.screen];if(!berwaktu())return;const kini=Date.now();S.batas[k]=S.batas[k]?Math.max(S.batas[k],kini+30000):kini+angka("detik_"+k)*1000} // kembali ke layar yang sama: sisanya diteruskan, paling sedikit 30 detik
let detikLalu=0;
function detakWaktu(){const k=BATAS[S.screen];if(!berwaktu()||!S.batas[k])return;const sisa=S.batas[k]-Date.now(),d=Math.max(0,Math.ceil(sisa/1000)),penuh=angka("detik_"+k)*1000;
  document.querySelectorAll(".waktu").forEach(e=>{e.querySelector("b").textContent=menit(sisa);e.style.setProperty("--habis",Math.min(100,Math.max(0,100-sisa/penuh*100)).toFixed(1)+"%");e.classList.toggle("mepet",d<=10)});
  if(d!==detikLalu){detikLalu=d;if(d===30||d===10){const s=$("sisa-suara");if(s)s.textContent=tl("sisa")(d)}if(d>0&&d<=5)Rasa.bunyi("tik")}
  if(sisa<=0&&!S.sibuk&&!S.siapkanStruk){S.batas[k]=Date.now()+6000;waktuHabis(k)}} // belum pindah layar (gambar masih dimuat): dicoba lagi 6 detik kemudian
/* Waktu habis = lanjut dengan pilihan terakhir. Tidak pernah membatalkan sesi atau tiketnya. */
function waktuHabis(k){if(k==="cek")return lanjutCek();if(k==="hias")return simpan();if(k==="pilih"){for(const i of semuaIndeks())if(S.calon.length<tataSesi().shots&&!S.calon.includes(i))S.calon.push(i);return pakaiPilihan()}
  let d=document.querySelector(".lihat-frame");
  if(!d){if(S.screen==="bentuk")S.kertas="4r";const n=jumlahSini();if(!n.includes(S.jepret))S.jepret=n.includes(2)?2:n[0];if(S.screen!=="struk")ke("struk");const a=frameSini(S.jepret);lihatFrame(a.includes(S.lihat)?S.lihat:acak(a),document.querySelector(".layar"));d=document.querySelector(".lihat-frame")}
  const b=d&&d.querySelector("[data-pakai]");if(b)b.click()}
const janjiLebih=()=>nyala("lebih")&&!jendela();
const acak=a=>a[Math.floor(Math.random()*a.length)];
// Jepret lebih: tidak untuk lukisan dan Jendela Tangan, yang tiap fotonya sudah punya tempat sendiri.
const lebihAktif=()=>nyala("lebih")&&!S.terpilih&&berbingkai()&&!bergilir(),jumlahJepret=()=>tataSesi().shots+(lebihAktif()?angka("jepret_lebih"):0);
const bisaStiker=()=>nyala("stiker")&&!!window.BoothStiker&&berbingkai(),bisaWarna=()=>nyala("filter")&&!lukisan(),adaHias=()=>bisaStiker()||bisaWarna();
function pakaiPilihan(){const a=S.calon,buang=S.shots.filter((_,i)=>!a.includes(i)),ada=S.klip.some(Boolean);for(const k of ["shots","cermin","klip"])S[k]=a.map(i=>S[k][i]);
  buang.forEach(c=>{if(c)c.width=c.height=0});S.calon=[];S.terpilih=true; // yang tidak dipilih langsung dihapus dari memori
  const k=S.klip.filter(Boolean).pop();S.motion=k?k.b:null;S.motionCermin=!!(k&&k.cermin);S.motionTidak=ada&&!k;ke("tinjau")}
const lanjutCek=()=>adaHias()?ke("hias"):simpan();
function lukisHias(){const pv=$("pv");if(!pv||S.screen!=="hias")return;const L=tataSesi(),w=pv.parentElement.clientWidth||400,c=R.rangkai(Object.assign(opsiRangkai(Math.min(1,w*Math.min(2,window.devicePixelRatio||1)/(L.w*2))),{stiker:[]}));pv.width=c.width;pv.height=c.height;pv.getContext("2d").drawImage(c,0,0)}
const tombolFlash=()=>`<button type="button" class="chip flash${S.flash?" on":""}" id="flash" role="switch" aria-checked="${!!S.flash}"${flashBisa()?"":" hidden"}>${ikon("petir")}<span>${esc(ta(S.flash?"flashOn":"flashOff"))}</span></button>`;
function segarkanFlash(){const b=$("flash");if(!b)return;b.hidden=!flashBisa();b.classList.toggle("on",!!S.flash);b.setAttribute("aria-checked",String(!!S.flash));b.querySelector("span").textContent=ta(S.flash?"flashOn":"flashOff")}
const tombolKembali=k=>`<button type="button" class="btn ghost" id="kembali" data-ke="${k}">${esc(t("kembali"))}</button>`;

const V={
  muat:()=>`<div class="layar-penuh pemuat" role="status"><div class="tinta" aria-hidden="true"><img src="../assets/logo.png" alt=""></div><p class="muted">Membuka iPadBooth…</p></div>`,
  masuk:()=>`<div class="panel-staf">${brand()}<img class="kru-gambar" src="../assets/adegan/booth.svg" alt="" width="780" height="440"><h1>Masuk kru</h1>
    <p class="muted">Cukup sekali. Setelah itu ${ALAT} siap dipakai pelanggan.</p>
    <form id="fm">${MG?MG.blok(CFG.googleClientId,"","Alat ini dipakai bersama. Pakai akun karyawan, jangan akun pemilik."):""}<label>Email<input id="em" name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
    <label>Kata sandi<input id="pw" name="password" type="password" autocomplete="current-password" required></label>
    <label>Nama perangkat (opsional)<input id="nm" name="perangkat" maxlength="40" autocomplete="off" placeholder="mis. iPad Lampion / HP kru…"></label>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <button class="btn" id="fb">Masuk</button>
    <p class="small muted minta-akun">Butuh akun? Minta ke pemilik (Kasir Koi → Atur → Karyawan).</p>${MG?MG.lepas():""}</form></div>`,
  tunggu:()=>{const cabut=S.kiosk&&S.kiosk.device==="revoked";
    return `<div class="panel-staf">${brand()}<h1>${cabut?ALAT+" ini diblokir":"Menunggu persetujuan pemilik"}</h1>
    <p class="muted">${cabut?"Minta pemilik membuka blokir di Pemilik Booth → Perangkat.":`Minta pemilik menyetujui ${ALAT} ini di Pemilik Booth → Perangkat, lalu tekan Cek lagi.`}</p>
    <p class="kode">Kode ${ALAT}: ${esc(S.device.slice(0,4).toUpperCase())}-${esc(S.device.slice(4,8).toUpperCase())}</p>
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <div class="baris"><button class="btn" id="cek">Cek lagi</button><button class="btn ghost" id="keluar">Keluar</button></div>${MG?MG.lepas():""}</div>`},
  izin:()=>{const r=IZ.r||{},[g,judul,teks]=(LAYAR_IZIN[r.status]||LAYAR_IZIN.tunggu)(esc(r.nama||"Akun ini")),cek=!r.status||!LAYAR_IZIN[r.status]||["tunggu","blokir"].includes(r.status),pulang=r.status==="pulang",mati=IZ.sibuk?" disabled":"";
    return `<div class="panel-staf izin" data-izin="${esc(r.status||"")}">${brand()}<img class="kru-gambar" src="../assets/adegan/masuk-${g}.svg?v=1" alt="" width="780" height="440"><h1 role="status">${judul}</h1><p class="muted">${teks}</p>
    ${r.status==="tunggu"&&r.diminta?`<p class="izin-jam"><b>${esc(jamToko(r.diminta))}</b><span>Permintaan ${esc(r.nama||"kru")} sudah sampai</span></p>`:""}
    ${S.galat?`<p class="err" role="alert">${esc(S.galat)}</p>`:""}
    <div class="baris">${cek?`<button type="button" class="btn" id="izin-cek"${mati}>Cek lagi</button>`:`<button type="button" class="btn${pulang?" ghost":""}" id="izin-lagi"${mati}>Minta lagi</button>`}<button type="button" class="btn${pulang?"":" ghost"}" id="izin-ganti"${mati}>Ganti akun</button></div>
    <p class="small muted">Kode ${ALAT} ${esc(S.device.slice(0,4).toUpperCase())}-${esc(S.device.slice(4,8).toUpperCase())}</p>${MG?MG.lepas():""}</div>`},
  panggil:()=>`<div class="layar-penuh sambut galat-layar panggil-layar">${brand()}<img class="kru-gambar" src="../assets/adegan/masuk-tunggu.svg?v=1" alt="" width="780" height="440"><h1 role="status">${esc(ta("panggil"))}</h1>
    ${IZ.kode?`<p class="kode-qris" aria-label="${esc(IZ.kode.split("").join(" "))}">${esc(IZ.kode)}</p>`:""}<p class="muted galat-bantu">${esc(ta(IZ.kode?"panggilKode":"panggilBelum"))}</p>
    <div class="baris"><button type="button" class="btn ghost" id="panggil-batal">${esc(t("batal"))}</button><button type="button" class="btn" id="panggil-kru">${esc(ta("panggilKru"))}</button></div></div>`,
  rawat:()=>`<div class="layar-penuh sambut">${brand()}<h1 class="judul-besar">${esc(t("rawat"))}</h1>
    <p class="muted">${esc(st().maintenance_note||"")}</p><button class="btn ghost kecil" id="cek">Cek lagi</button></div>`,
  sambut:()=>{const mulaiRp=hargaMulai();return `<div class="layar-penuh sambut" id="mulai">
    <video class="cermin-video" id="cermin" playsinline muted aria-hidden="true" tabindex="-1"></video>
    <div class="cermin-hias" aria-hidden="true"><img class="ch-awan a" src="aset/sambut-awan.webp" alt=""><img class="ch-awan b" src="aset/sambut-awan.webp" alt="">
      <img class="ch-koi atas" src="aset/sambut-koi-atas.webp" alt=""><img class="ch-koi bawah" src="aset/sambut-koi-bawah.webp" alt=""></div>
    <div class="sambut-atas">${brand()}<div class="bahasa" role="group" aria-label="Bahasa">
      ${(nyala("inggris")?["id","en"]:[]).map(l=>`<button type="button" class="chip${S.lang===l?" on":""}" data-lang="${l}">${l.toUpperCase()}</button>`).join("")}${tombolBunyi()}</div></div>
    ${sepasangKoi()}
    <div class="sambut-isi"><p class="slogan">${esc(t("slogan"))}</p><h1 class="judul-besar">${esc(t("sambut"))}</h1>
    <p class="sambut-moto">${esc(t("sambutSlogan"))}</p>
    <button type="button" class="ajak"><span class="denyut" aria-hidden="true"></span>${esc(t("mulai"))}</button>
    <ol class="sambut-langkah">${[["bingkai","sambutLangkah1"],["kamera","sambutLangkah2"],["qr","sambutLangkah3"]].map(([ik,k],i)=>
      `<li><span class="sl-ikon">${ikon(ik)}</span><span><small>0${i+1}</small>${esc(t(k))}</span></li>`).join("")}</ol>
    ${mulaiRp?`<p class="sambut-harga">${badgeHarga(mulaiRp,true)}</p>`:""}
    <p class="cermin-ket">${esc(CERMIN[S.lang]||CERMIN.id)}</p></div>
    <div class="sambut-bawah" aria-hidden="true"><span>写</span><span>体</span><span>集</span></div></div>`},
  setuju:()=>{const hari=st().retention_days||14;return `<div class="layar langkah">${kepala("setuju")}
    <div class="setuju-kartu">
      <span class="lencana-ikon">${ikon("perisai")}</span><h1>${esc(t("setuju"))}</h1>
      <p class="lead">${esc(t("setujuLead"))}</p>
      <ul class="fakta">${[["jam","setujuFakta1","setujuFakta1b"],["qr","setujuFakta2","setujuFakta2b"],["hapus","setujuFakta3","setujuFakta3b"]].map(([ik,a,b])=>
        `<li><span class="fakta-ikon">${ikon(ik)}</span><span><b>${esc(t(a,{hari}))}</b><small>${esc(t(b,{hari}))}</small></span></li>`).join("")}</ul>
      ${st().motion_enabled!==false?`<p class="small muted setuju-video">${esc(th("setuju")(st().motion_retention_days||90))}</p>`:""}
      <label class="cek cek-kotak"><input type="checkbox" id="ok" ${S.setuju?"checked":""}><span>${esc(t("setujuCek"))}</span></label>
      <fieldset class="izin-depan"><legend>${esc(tz("tanya"))}</legend>${["tv","ig"].map(k=>`<label class="cek"><input type="checkbox" data-izin="${k}" ${S.izin[k]?"checked":""}><span>${esc(tz(k))}</span></label>`).join("")}</fieldset></div>
    <div class="baris">${tombolKembali("sambut")}<button class="btn" id="lanjut" ${S.setuju?"":"disabled"}>${esc(t("lanjut"))}</button></div></div>`},
  tiket:()=>{const min=hargaMulai(),qris=!!st().pay_qris,no=qris?[1,2,3]:[0,1,2];
    // Poin per produk hanya ditampilkan bila datanya ikut terkirim ke kiosk (tanpa panggilan server baru).
    const poin=(S.kiosk&&S.kiosk.produk||[]).map(p=>Number(p.points)).filter(n=>n>0),minPoin=st().pay_points!==false&&poin.length?Math.min(...poin):0;
    const nomor=n=>`<span class="bulat" aria-hidden="true">${n}</span>`;
    return `<div class="layar langkah layar-tiket">${kepala("tiket")}
    <h1>${esc(t("tiketPilih"))}</h1><p class="lead">${esc(t("tiketPilihIsi"))}</p>
    <div class="pilihan-tiket${qris?"":" dua"}">
    ${qris?`<section class="opsi opsi-utama ajak-qris" aria-labelledby="qris-ajak-judul">
      <div class="opsi-kepala">${nomor(no[0])}<span class="opsi-ikon">${ikon("qr")}</span>${S.produk?badgeHarga(S.produk.price):min?badgeHarga(min,true):""}</div>
      <h2 id="qris-ajak-judul">${esc(S.produk?S.produk.name:t("qrisAjak"))}</h2>
      <ol class="langkah-bulat kecil">${(S.produk?["qrisLangkah2","qrisLangkah3"]:["qrisLangkah1","qrisLangkah2","qrisLangkah3"]).map((k,i)=>`<li><span class="bulat">${i+1}</span><span>${esc(t(k))}</span></li>`).join("")}</ol>
      <button type="button" class="btn lebar" id="qris-sini">${esc(S.produk?ta("bayar")(rupiah(S.produk.price)):t("qrisSini"))}</button></section>`:""}
    <section class="opsi opsi-kode" aria-labelledby="kode-judul">
      <div class="opsi-kepala">${nomor(no[1])}<span class="opsi-ikon">${ikon("tiket")}</span></div>
      <h2 id="kode-judul">${esc(t("tiketAtau"))}</h2><p class="opsi-isi">${esc(t("tiketKodeIsi"))}</p>
      <form id="ftk" class="kolom" autocomplete="off">
        <label><span class="visually-hidden">${esc(t("tiketKode"))}</span><input id="kode" class="kode-tiket" maxlength="6" autocapitalize="characters" spellcheck="false"
          placeholder="••••••" value="${esc(S.tiket||"")}" aria-describedby="tkerr" autofocus></label>
        <p class="err" id="tkerr" role="alert">${esc(S.tiketGalat||"")}</p>
        <button class="btn lebar" id="tkok">${esc(t("tiketCek"))}</button></form></section>
    <section class="opsi opsi-member" aria-labelledby="member-judul">
      <div class="opsi-kepala">${nomor(no[2])}<span class="opsi-logo stempel-teh" aria-hidden="true">茶</span>${minPoin?`<span class="chip-mini">${esc(t("tiketMemberPoin",{n:minPoin}))}</span>`:""}</div>
      <h2 id="member-judul">${esc(t("tiketMemberJudul"))}</h2>
      <div class="opsi-member-isi"><div class="qr" id="qrbeli" aria-hidden="true"></div><p class="opsi-isi">${esc(t("tiketMemberIsi"))}</p></div></section>
    </div>
    <div class="baris">${tombolKembali(produkSini().length?"produk":"setuju")}</div></div>`},
  produk:()=>{const pt=paketTambah(),contoh=contohStruk,J=kertasJual();if(S.kertas==="pt")S.kertas="4r";if(!J.some(x=>x[0]===S.kertas))S.kertas=J[0][0];
    const pilih=J.length>1?`<div class="pilih-ukuran pilih-kertas" role="radiogroup" aria-label="${esc(ta("jenisKertas"))}">${J.map(([k,p])=>`<button type="button" role="radio" aria-checked="${k===S.kertas}" data-kertas-jual="${k}"><i class="k-${k}" aria-hidden="true"></i><span><b>${esc(ta({struk:"kStruk",st:"kSt","4r":"k4r"}[k]))}</b>${k==="struk"?"":`<small>${esc(ta(k==="st"?"kStIsi":"k4rIsi"))}</small>`}</span><em>${esc((k==="struk"&&produkStruk().length>1?ta("mulai"):"")+rupiah(p.price))}</em></button>`).join("")}</div>`:"";
    if(kertasFoto()){const p=produkPilih(),st2=S.kertas==="st",dua=st2&&p===produkFoto("st",true);return `<div class="layar langkah">${kepala("tiket")}<h1>${esc(t("produkJudul"))}</h1>${pilih}
    ${st2&&produkFoto("st",true)?`<div class="pilih-ukuran" role="radiogroup" aria-label="${esc(ta("strip"))}">${[false,true].map(k=>`<button type="button" role="radio" aria-checked="${k===dua}" data-kembar="${k?1:""}"><i class="k-st" aria-hidden="true"></i>${k?`<i class="k-st" aria-hidden="true"></i>`:""}<span><b>${esc(ta(k?"strip2":"strip1"))}</b></span><em>${esc(rupiah(produkFoto("st",k).price))}</em></button>`).join("")}</div>`:""}
    <div class="kisi-produk berukuran"><div class="kartu-produk receipt dasar">${kipas(st2?["dek3","klh3","srt3"]:["pos2","dek4","tv1"],"v")}<span class="isi"><span>${esc(ta(dua?"judulSt2":st2?"judulSt":"judul4r"))}</span><b>${esc(rupiah(p.price))}</b><small>${esc(ta(dua?"isiSt2":st2?"isiSt":"isi4r"))}</small></span></div>
      <div class="kartu-produk hidup dasar">${kipas(st2?["tv3","kam3","kdk3"]:["kam2","kdk4","jen1"],"v")}<span class="isi"><span>${esc(ta("hidupFoto"))}</span><b>${esc(ta("hidupFotoIkut"))}</b><small>${esc(ta("hidupFotoIsi"))}</small></span></div></div>
    ${tombolJendela(p)}
    <div class="baris">${tombolKembali("setuju")}<button type="button" class="btn" id="lanjut-foto">${esc(ta("lanjutRp")(rupiah(pilihAkhir(p).price)))}</button></div></div>`}
    if(pt)return `<div class="layar langkah">${kepala("tiket")}<h1>${esc(t("produkJudul"))}</h1>${pilih}
    ${ukuranJual().length>1?`<div class="pilih-ukuran" role="radiogroup" aria-label="${esc(ta("ukuran"))}">${ukuranJual().map(m=>{const on=m===ukuranKini(),q=paketTambah(m);return `<button type="button" role="radio" aria-checked="${on}" data-ukuran="${m}"><i class="mm${m}" aria-hidden="true"></i><span><b>${esc(ta("uk"+m))}</b><small>${esc(ta("lebar")(S.lang==="en"?m/10:String(m/10).replace(".",",")))}</small></span>${q?`<em>${esc(ta("mulai")+rupiah(q.dasar.price))}</em>`:""}</button>`}).join("")}</div>`:""}
    <div class="kisi-produk${ukuranJual().length>1?" berukuran":""}"><div class="kartu-produk receipt dasar">${contoh("receipt")}<span class="isi"><span>${esc(ta("strukBiasa"))}</span><b id="harga-dasar">${esc(rupiah(pt.dasar.price))}</b><small>${esc(ta("receipt"))}</small></span></div>
      <button type="button" class="kartu-produk hidup tambahan" id="tambah" role="switch" aria-checked="${!!S.tambah}">${contoh("hidup")}<span class="isi"><span>${esc(ta("tambah"))}</span><b id="harga-tambah">+${esc(rupiah(pt.hidup.price-pt.dasar.price))}</b><small>${esc(ta("tambahIsi"))}</small></span><span class="saklar" aria-hidden="true"></span></button></div>
    ${tombolJendela(pt.dasar)}
    <div class="baris">${tombolKembali("setuju")}<button type="button" class="btn" id="lanjut-paket">${esc(ta("lanjutRp")(rupiah(pilihAkhir(S.tambah?pt.hidup:pt.dasar).price)))}</button></div></div>`;
    return `<div class="layar langkah">${kepala("tiket")}<h1>${esc(t("produkJudul"))}</h1>${pilih}
    <p class="lead">${esc(ta("harga"))}</p>
    <div class="kisi-produk">${produkStruk().map(p=>{const j=jenisProduk(p);return `<button type="button" class="kartu-produk ${j}" data-produk="${esc(p.id)}">
      <span class="contoh" aria-hidden="true">${(CONTOH[j]||CONTOH.receipt).map(x=>`<img src="struk/${SB.contoh(x,"v",80,"kecil")}.webp" alt="">`).join("")}</span>
      <span class="isi"><span>${esc(p.name)}</span><b>${esc(rupiah(p.price))}</b><small>${esc(ta(j))}</small></span></button>`}).join("")}</div>
    <div class="baris">${tombolKembali("setuju")}</div></div>`},
  qris:()=>{const q=S.qris||{};return `<div class="layar langkah">${kepala("tiket")}<h1>${esc(t("qrisJudul",{rp:rupiah(q.amount)}))}</h1><p class="lead">${esc(q.name||"")}</p>
    <div class="qris-kiosk"><div class="qris-bingkai"><img class="qris-gambar" src="aset/qris.png" alt="QRIS Toko Teh Tjap Dua Koi" width="784" height="785">
        <p class="qris-total"><small>${esc(t("qrisTotal"))}</small><b>${esc(rupiah(q.amount))}</b></p></div>
      <div class="kolom"><p>${esc(t("qrisIsi"))}</p>
        <div class="kode-stempel"><p class="muted small">${esc(t("qrisKode"))}</p>
        <p class="kode-qris" aria-label="${esc(t("qrisKode"))} ${esc((q.code||"").split("").join(" "))}">${esc(q.code||"······")}</p></div>
        <p class="qris-tunggu"><span class="denyut" aria-hidden="true"></span><span class="small" id="qris-status" role="status">${esc(q.pesan||t("qrisTunggu"))}</span></p>
        <p class="small muted" id="qris-sisa">${esc(t("qrisSisa",{w:sisaQris()}))}</p></div></div>
    <div class="baris"><button type="button" class="btn ghost" id="qris-batal">${esc(t("batal"))}</button></div></div>`},
  // Pemegang voucher bebas memilih, dua-duanya gratis (pemilik 23 Des: "B aja"). Yang membeli tetap membayar Struk Hidup sebagai tambahan.
  voucher:()=>`<div class="layar langkah">${kepala("tiket")}<h1>${esc(ta("voucher"))}</h1><p class="lead">${esc(ta(pilihanVoucher().length>2?"voucherSemua":"voucherIsi"))}</p>
    <div class="kisi-produk${pilihanVoucher().length>2?" empat":""}" style="--n:${pilihanVoucher().length}">${pilihanVoucher().filter(k=>!SB.FOTO.includes(k)).map(j=>`<button type="button" class="kartu-produk ${j}" data-voucher="${j}">${contohStruk(j)}<span class="isi"><span>${esc(ta(j==="hidup"?"strukHidup":"strukBiasa"))}</span><small>${esc(ta(j))}</small></span></button>`).join("")}${pilihanVoucher().filter(k=>SB.FOTO.includes(k)).map(k=>`<button type="button" class="kartu-produk receipt" data-voucher="${k}">${kipas(k==="st"?["dek3","klh3","srt3"]:["pos2","dek4","tv1"],"v",k)}<span class="isi"><span>${esc(ta(k==="st"?"kSt":"k4r"))}</span><small>${esc(ta(k==="st"?"isiSt":"isi4r"))}</small></span></button>`).join("")}</div>
    <div class="baris">${tombolKembali("tiket")}</div></div>`,
  // Lembar 4R: utuh, atau dipotong jadi kartu (pemilik 26 Des). Harga dan kertasnya sama, jadi ditanya sesudah bayar.
  bentuk:()=>`<div class="layar langkah">${kepala("tema")}<h1>${esc(ta("bentuk"))}</h1><p class="lead">${esc(ta("arahIsi"))}</p>
    <div class="kisi-arah">${[["4r","utuh",["pos2","dek4","tv1"]],["pt","potong",["pos3","luk2","kam4"]]].map(([k,n,j])=>`<button type="button" class="kartu-arah" data-bentuk="${k}">${kipas(contohSini(j,k),"v",k)}<span>${esc(ta(n))}</span><small>${esc(ta(n+"Isi"))}</small></button>`).join("")}</div>
    <div class="baris">${tombolKembali(awalFoto())}</div></div>`,
  arah:()=>`<div class="layar langkah">${kepala("tema")}<h1>${esc(ta(kertasFoto()?"arahFoto":"arah"))}</h1><p class="lead">${esc(ta("arahIsi"))}</p>
    <div class="kisi-arah">${["v","h"].map(a=>`<button type="button" class="kartu-arah ${a}" data-arah="${a}">${kipas(contohSini(kertasFoto()?["pos2","dek2","tv2"]:KIPAS_ARAH),a)}<span>${esc(ta(S.kertas==="pt"?a==="v"?"ptV":"ptH":a))}</span></button>`).join("")}</div>
    <div class="baris">${tombolKembali(S.kertas==="4r"||S.kertas==="pt"?"bentuk":awalFoto())}</div></div>`,
  // Berapa kali jepret = berapa foto di frame (pemilik 26 Des): layar berikutnya hanya menampilkan frame yang pas.
  jepret:()=>`<div class="layar langkah">${kepala("tema")}<h1>${esc(ta(S.kertas==="pt"?"ptJudul":"jepret"))}</h1><p class="lead">${esc(S.kertas==="pt"?ta("ptIsi"):janjiLebih()?tl("lebih"):ta("jepretIsi"))}</p>
    <div class="kisi-jepret${S.arah==="h"?" mendatar":""}${S.kertas==="pt"?" enam":""}">${jumlahSini().map(n=>`<button type="button" class="kartu-jepret" data-jepret="${n}">${kipas(frameSini(n),S.arah)}<em>${esc(namaBentuk(n))}</em><b>${esc(S.kertas==="pt"?ta("pt")[n][0]:janjiLebih()?tl("foto")(n):ta("kali")(n))}</b><small>${esc(S.kertas==="pt"?ta("pt")[n][1]:janjiLebih()?tl("dari")(n,n+angka("jepret_lebih")):ta("nFrame")(frameSini(n).length))}</small></button>`).join("")}</div>
    <div class="baris">${tombolKembali("arah")}</div></div>`,
  // Struk Kenangan: pelanggan cukup memilih jenis struk (tema warna tidak berpengaruh ke struk, jadi dilewati). Lapor pemilik 8 Des.
  struk:()=>`<div class="layar langkah">${kepala("tema")}<h1>${esc(ta("frame"))}</h1>
    <p class="lead">${namaBentuk(S.jepret)?`<b class="nama-bentuk">${esc(namaBentuk(S.jepret))}</b> `:""}<span>${esc(ta("frameIsi"))}</span></p>
    ${frameSini(S.jepret).length>7?`<div class="chips kelompok" role="group">${["",...Object.keys(KELOMPOK).filter(k=>frameSini(S.jepret).some(j=>KELOMPOK[k].includes(SB.konsep(j))))].map(k=>`<button type="button" class="chip${S.kelompok===k?" on":""}" aria-pressed="${S.kelompok===k}" data-kelompok="${k}">${esc(tl(k||"semua"))}</button>`).join("")}</div>`:""}
    <div class="kisi-tema kisi-struk kisi-frame${S.arah==="h"?" mendatar":""}" id="rel" tabindex="-1">${(frameSini(S.jepret).length?frameSini(S.jepret):frameSini(2)).map(j=>{const n=SB.DESAIN[j][2];return `<button type="button" class="kartu-tema" data-struk-pilih="${j}">
        <img style="aspect-ratio:${rasioStruk(j)}" src="${gambarBesar(j)}" alt="" loading="lazy" decoding="async"><span>${esc(namaStruk(j))}</span><small>${esc(isiFrame(n))}</small></button>`}).join("")}</div>
    <div class="baris baris-geser"><button type="button" class="btn ghost panah" data-geser="-1" aria-label="${esc(ta("kiri"))}">${ikon("kiri")}</button>${tombolKembali("jepret")}<button type="button" class="btn" id="pilihkan">${esc(tl("pilihkan"))}</button><button type="button" class="btn ghost panah" data-geser="1" aria-label="${esc(ta("kanan"))}">${ikon("kanan")}</button></div></div>`,
  kamera:()=>`<div class="layar-kamera"><canvas id="luas" aria-hidden="true"></canvas><div class="bidik${lukisan()?" lukisan":""}" id="bidik" style="--rasio:${rasioSlot(0)}"><video id="vid" playsinline muted autoplay class="${cerminAktif()?"cermin":""}"></video><canvas id="lensa" aria-hidden="true"></canvas>${jendela()?`<canvas id="jcv" aria-label="${esc(SJ.kata(S.lang).tarik)}"></canvas>`:""}
      ${lukisan()?`<img id="lubang" alt="" src="${LK.berkas(S.giliran)}">`:`<div class="lebar-kam" id="lebar" role="radiogroup" aria-label="${esc(t("lebarKamera"))}" hidden></div>`}</div>
    <div class="kamera-atas"><span class="label" id="ke"></span><span class="kamera-kanan"><span class="label" id="rek" hidden><span aria-hidden="true">● </span>MOTION</span>${tombolFlash()}${tombolBunyi()}</span></div>
    <div class="hitung" id="hitung" aria-live="assertive"></div><div class="kilat" id="kilat"></div>
    ${jendela()?`<p class="j-kata" id="jkata" role="status" aria-live="polite"></p>`:""}
    <p class="kamera-petunjuk" id="kpetunjuk">${ikon("kamera")}<span>${esc(t(lukisan()?"lukisanPetunjuk":"kameraPetunjuk",{d:HITUNG_DETIK}))}</span></p>
    ${lukisan()?`<div class="kamera-gaya" id="kgaya"><label class="besar-wajah"><span>${esc(t("besarWajah"))}</span><input type="range" id="besar" min="${LK.Z[0]}" max="${LK.Z[1]}" step="0.05" value="1"></label></div>`:jendela()?SJ.panel(S.jendelaPilih,S.lang):window.BoothFisheye&&nyala("lensa")?`<div class="kamera-gaya" id="kgaya">${chipLensa()}${chipSuasana()}</div>`:""}
    <div class="kamera-bawah" id="kbawah"><button class="btn ghost" id="batal">${esc(t("kembali"))}</button>
      <button class="tombol-jepret" id="jepret" aria-label="${esc(t("ambil"))}"></button>
      <span class="ruang"><button class="btn ghost" id="ganti" hidden><span aria-hidden="true">⟲ </span>${esc(t("ganti"))}</button></span></div></div>`,
  tinjau:()=>`<div class="layar tinjau"><div class="tinjau-pratinjau${kelasDua(bisaHidup())}"><figure class="cetak-pv"><canvas id="pv"></canvas>${bisaHidup()?`<figcaption>${esc(ta(kertasFoto()?"fotoCetak":"strukCetak"))}</figcaption>`:""}</figure>
      ${bisaHidup()?`<figure class="hidup-bingkai"><canvas id="pvh" width="540" height="960" aria-label="${esc(ta(kertasFoto()?"hidupFoto":"strukHidup"))}" role="img"></canvas><span class="hidup-tunggu" role="status">${esc(ta("hidupSiap"))}</span><figcaption>${esc(ta(kertasFoto()?"hidupFoto":"strukHidup"))}</figcaption></figure>`:""}</div>
    <div class="tinjau-atur"><div class="tinjau-gulir"><div class="tinjau-kepala">${waktu()}${jejak("foto",true)}<h1>${esc(t("tinjau"))}</h1></div>
      ${S.ultah?`<section class="grup"><h2 class="grup-judul">${ikon("pena")}${esc(ta("namaUltah"))}</h2><label>${esc(ta("namaIsi"))}<input id="nama-ultah" class="tulis-tangan" maxlength="18" value="${esc(S.ultah.nama)}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label></section>`:!nyala("tulisan")?"":`<details class="grup lipat"${S.teks||S.tglFoto?" open":""}><summary class="grup-judul">${ikon("pena")}${esc(ta("tulis"))}</summary>
      <label>${esc(ta("tulisan"))}<input id="teks" class="tulis-tangan" placeholder="${esc(ta("contohTulis"))}" maxlength="28" value="${esc(S.teks)}" autocomplete="off" enterkeyhint="done"></label>
      <label class="cek tgl-chip"><input type="checkbox" id="tgl" ${S.tglFoto?"checked":""}><span>${esc(ta("tgl"))}</span></label></details>`}
      <section class="grup"><h2 class="grup-judul">${ikon("kamera")}${esc(t("grpJepretan"))}</h2>
      <div class="jepretan">${S.shots.map((s,i)=>`<button type="button" class="mini" data-ulang="${i}" aria-label="${esc(t("ulang"))} ${i+1}"><canvas data-mini="${i}"></canvas><span><span aria-hidden="true">⟲ </span>${esc(t("ulang"))}</span></button>`).join("")}</div>
      ${S.shots.length>1&&!bergilir()?`<button type="button" class="btn ghost kecil" id="ulang-semua">${esc(ta("semua"))}</button>`:""}</section>
      ${lukisan()||bisaWarna()&&!(window.BoothFisheye&&nyala("lensa")&&!jendela())?"":`<details class="grup lipat"><summary class="grup-judul">${ikon("palet")}${esc(t("grpWarna"))}</summary>
      ${window.BoothFisheye&&nyala("lensa")&&!jendela()?`<p class="lbl">${esc(t("lensa"))}</p>${chipLensa()}<p class="lbl">${esc(t("suasana"))}</p>${chipSuasana()}
        <label class="geser"><span>${esc(t("gelap"))}</span><input type="range" min="0" max="1" step="0.05" value="${S.atur.gelap||0}" data-atur="gelap"></label>`:""}
      ${bisaWarna()?"":`<p class="lbl">${esc(t("filter"))}</p><div class="chips">${FILTER_BOOTH.map(f=>`<button type="button" class="chip${filterAktif()===f?" on":""}" data-filter="${f}">${esc(t(f))}</button>`).join("")}</div>`}</details>`}
      ${S.motion?`<p class="small chip-gerak"><span aria-hidden="true">✦ </span>${esc(t("gerak"))}</p>`:(S.motionTidak?`<p class="small muted">${esc(t("tanpaGerak"))}</p>`:"")}</div>
      <div class="baris tinjau-aksi"><button class="btn ghost" id="batal">${esc(ta("keluar"))}</button><button class="btn" id="simpan">${ikon("bintang")}${esc(adaHias()?tl("keHias"):t("simpan"))}</button></div></div></div>`,
  pilih:()=>`<div class="layar langkah">${kepala("foto")}<h1>${esc(tl("pilih")(tataSesi().shots))}</h1><p class="lead">${esc(tl("pilihIsi"))}</p>
    <div class="kisi-calon" style="--n:${S.shots.length};--k:${S.shots.length===4||S.shots.length<3?2:3};--rasio:${rasioSlot(0)}">${S.shots.map((_,i)=>`<button type="button" class="calon" data-calon="${i}" aria-pressed="false" aria-label="${esc(t("fotoKe",{i:i+1,n:S.shots.length}))}"><canvas></canvas><i aria-hidden="true"></i></button>`).join("")}</div>
    <div class="baris"><button type="button" class="btn" id="pilih-lanjut" disabled>${esc(tl("lanjut"))}</button></div></div>`,
  hias:()=>`<div class="layar hias"><div class="hias-meja" id="meja"><div class="hias-kertas${S.arah==="h"?" mendatar":""}" style="--rasio:${tataSesi().w/tataSesi().h}"><canvas id="pv"></canvas><div class="hias-lapis" id="lapis"></div></div></div>
    <div class="hias-alat"><div class="hias-kepala"><h1>${esc(tl("hias"))}</h1>${waktu()}</div>
      ${bisaWarna()?`<section><h2>${esc(tl("filter"))}</h2><div class="warna-pilih" role="radiogroup" aria-label="${esc(tl("filter"))}">${daftarFilter().map(f=>`<button type="button" role="radio" aria-checked="${filterAktif()===f}" data-filter="${f}"><canvas></canvas><span>${esc(tl(f))}</span></button>`).join("")}</div></section>`:""}
      ${bisaStiker()?`<section class="bagian-stiker" id="bagian-stiker"><h2>${esc(tl("stiker"))} <small id="stiker-isi" role="status"></small></h2><div class="laci-stiker">${BoothStiker.untuk(S.struk).map(k=>`<button type="button" data-stiker="${k}" aria-label="${esc(BoothStiker.NAMA[k][S.lang==="en"?1:0])}"><span class="gbr" style="${BoothStiker.petak(k)}"></span></button>`).join("")}</div></section>`:""}
      <div class="baris tinjau-aksi"><button type="button" class="btn ghost" id="kembali" data-ke="tinjau">${esc(t("kembali"))}</button><button type="button" class="btn" id="simpan">${ikon("bintang")}${esc(t("simpan"))}</button></div></div></div>`,
  proses:()=>`<div class="layar-penuh sambut proses"><div class="mesin" id="mesin" aria-hidden="true"><span class="celah"></span><div class="kertas-keluar"><span class="tinta"><img src="../assets/logo.png" alt=""></span></div></div><h1>${esc(t("proses"))}</h1>
    <p class="muted">${esc(t("prosesIsi"))}</p><p class="kode small" id="prog"></p></div>`,
  hasil:()=>`<div class="layar hasil"><div class="hasil-foto${kelasDua(!!S.videoUrl)}" id="hfoto"><div class="cetak-bingkai"><div class="printer-mini" aria-hidden="true"><span class="led"></span></div><img id="hf" alt="" src="${esc(S.fotoUrl)}"></div>${S.videoUrl?`<figure class="hidup-bingkai siap"><video id="hv" src="${esc(S.videoUrl)}" autoplay muted loop playsinline aria-label="${esc(ta(kertasFoto()?"hidupFoto":"strukHidup"))}"></video><figcaption>${esc(ta(kertasFoto()?"hidupFoto":"strukHidup"))}</figcaption></figure>`:""}</div>
    <div class="hasil-qr"><h1>${esc(t("hasil"))}</h1>
      <div class="qr-bingkai"><div class="qr" id="qr" aria-label="${esc(t("pindai"))}"></div></div><p class="visually-hidden" id="qr-info" role="status"></p>
      <ol class="langkah-bulat sebaris">${["hasilLangkah1","hasilLangkah2","hasilLangkah3"].map((k,i)=>`<li><span class="bulat">${i+1}</span><span>${esc(t(k))}</span></li>`).join("")}</ol>
      <p class="small muted qr-tgl">${ikon("jam")} <span id="berlaku"></span></p>
      ${S.motion&&!S.videoUrl?`<p class="small chip-gerak"><span aria-hidden="true">✦ </span>${esc(t("gerak"))}</p>`:""}
      ${S.layout!=="receipt"&&S.cv&&cetakAtur().aktif&&(kertasFoto()||cetakAtur().foto)?`<div class="dua-tombol"><button class="btn ghost" id="${antreAktif()?"cetak":"cetak-foto"}">${esc(t("cetakFoto"))}</button>${tombolEmail()}</div>${S.kertas==="st"?`<p class="small">${esc(ta("jatah")(jatahStrip()))}</p>`:""}<p class="small" id="cetak-info" role="status"></p>`:""}
      ${S.layout==="receipt"&&S.cv&&cetakAtur().aktif?`<div class="dua-tombol"><button class="btn ghost" id="cetak">${esc(t(antreAktif()||lewatDriver()||window.BoothCetak&&BoothCetak.didukung()?"cetak":"cetakSimpan"))}</button>${tombolEmail()}</div>
      <p class="small muted kertas-ket">${esc(t("kertas"))}${mmPaket(S.tiketGaya)?" "+mmPaket(S.tiketGaya)+" mm":""} · ${esc(t("salinan",{n:cetakAtur().salinan}))}</p>
      ${mmPaket(S.tiketGaya)?"":`<div class="chips kertas" role="radiogroup" aria-label="${esc(t("kertas"))}">${[80,58].map(mm=>`<button type="button" class="chip${BoothCetak.kertas()===mm?" on":""}" role="radio" aria-checked="${BoothCetak.kertas()===mm}" data-kertas="${mm}">${mm} mm</button>`).join("")}</div>`}
      <p class="small" id="cetak-info" role="status"></p>`:""}
      ${S.cv&&cetakAtur().aktif&&(S.layout==="receipt"||kertasFoto()||cetakAtur().foto)||!nyala("email")?"":`<div class="dua-tombol">${tombolEmail()}</div>`}
      <p class="small acara-ajak">${esc(t("acara"))}</p>
      <button class="btn" id="selesai">${esc(t("selesai"))} <span id="sisa"></span></button>
      <p class="small muted">${esc(t("hasilKembali"))}</p></div></div>`,
  galat:()=>`<div class="layar-penuh sambut galat-layar">${brand()}<span class="lencana-ikon marun">${ikon("seru")}</span><h1>${esc(t("gagal"))}</h1>
    <p class="err galat-kotak">${esc(S.galat)}</p><p class="muted galat-bantu">${ikon("kru")} ${esc(t("galatBantu"))}</p>
    <div class="baris"><button class="btn ghost" id="awal">${esc(t("batal"))}</button>${S.ulangi?`<button class="btn" id="ulangi">${esc(t("cobaLagi"))}</button>`:""}</div></div>`,
  staf:()=>`<div class="panel-staf">${brand()}<h1>Menu kru</h1><p class="muted">${esc(S.user&&S.user.email)} · ${ALAT} ${esc(S.device.slice(0,4).toUpperCase())}</p>
    <div class="pilih-beranda" role="group" aria-labelledby="lb-beranda"><p id="lb-beranda">Halaman depan</p>
      <div class="chips">${[["kamera","Cermin kamera"],["hemat","Hemat baterai"]].map(([k,n])=>`<button type="button" class="chip${beranda()===k?" on":""}" data-beranda="${k}" aria-pressed="${beranda()===k}">${n}</button>`).join("")}</div>
      <p class="small muted" role="status">${beranda()==="hemat"?"Kamera mati di halaman depan. Baru menyala saat pelanggan mulai foto.":BoothCermin.gagal()?izinKamera+" lalu ketuk Cermin kamera lagi.":"Pelanggan melihat dirinya di layar. Mati sendiri setelah 5 menit sepi."}</p></div>
    <div class="pilih-beranda" role="group" aria-labelledby="lb-kamera"><p id="lb-kamera">Kamera depan yang dipakai</p>
      <div class="chips" id="daftar-kamera">${[["","Kamera "+ALAT],...[...new Set([K.pilihanLuar(),...(S.kameraAda||[])])].filter(Boolean).map(n=>[n,n])].map(([k,n])=>`<button type="button" class="chip${K.pilihanLuar()===k?" on":""}" data-kamera="${esc(k)}" aria-pressed="${K.pilihanLuar()===k}">${esc(n)}</button>`).join("")}<button type="button" class="chip" id="cari-kamera">Cari kamera luar</button><button type="button" class="chip" id="cek-tajam">Cek ketajaman</button><button type="button" class="chip" id="cek-cahaya">Cek cahaya</button></div>
      <div id="cahaya-hasil"></div>
      <p class="small muted" id="kamera-ket" role="status">${esc(S.kameraKet||`Colok kamera ke lubang ${WINDOWS?"USB laptop":"USB-C iPad"}, lalu ketuk Cari kamera luar. Kalau kabelnya lepas, booth kembali ke kamera ${ALAT}.`)}</p></div>
    <div class="pilih-beranda" role="group" aria-labelledby="lb-flash"><p id="lb-flash">Flash</p>
      <div class="chips">${[["layar","Layar "+ALAT],["luar","Lampu luar"]].map(([k,n])=>`<button type="button" class="chip${(k==="luar")===flashLuar()?" on":""}" data-flash="${k}" aria-pressed="${(k==="luar")===flashLuar()}">${n}</button>`).join("")}</div>
      <p class="small muted" role="status">${flashLuar()?`Nyalakan lampunya terus selama booth buka. Layar ${ALAT} tidak ikut berkedip putih.`:"Layar jadi putih sebentar sebelum foto. Tamu bisa menyalakan atau mematikannya di layar kamera."}</p></div>
    <div class="pilih-beranda" role="group" aria-labelledby="lb-lewat"><p id="lb-lewat">Cetak struk</p>
      <div class="chips">${[["",WINDOWS?"Bluetooth":"Langsung dari iPad ini"],...(WINDOWS?[["driver","Printer Windows"]]:[]),["antre","Lewat Meja cetak"]].map(([k,n])=>`<button type="button" class="chip${k===lewatKini()?" on":""}" data-lewat="${k}" aria-pressed="${k===lewatKini()}">${n}</button>`).join("")}</div>
      <p class="small muted" role="status">${antreAktif()?"Cetakan masuk antrean dan tamu dapat nomor. Di alat dekat printer, buka koi.dkandco.id/booth/meja":lewatDriver()?"Struk keluar dari printer utama di Windows (kabel USB atau Bluetooth yang sudah terpasang). Atur printer utamanya di Pengaturan Windows → Printer.":`Pakai ini kalau satu printer untuk satu ${ALAT}. Untuk beberapa ${ALAT}, pilih Lewat Meja cetak.`}</p></div>
    <div class="kolom"><button class="btn" id="segar">Muat ulang tema & pengaturan</button>
    <button class="btn ghost" id="tutupstaf">Kembali ke layar pelanggan</button><button class="btn ghost bahaya" id="keluar">Keluar akun</button></div></div>`
};

const SB=window.StrukBingkai;
// Tempat gambar dipesan sebelum gambarnya tiba, supaya deretan tidak melompat saat digeser.
const kertasFoto=()=>SB.FOTO.includes(S.kertas),gambarBesar=(j,a=S.arah,k=S.kertas)=>`struk/${SB.contoh(j,a,k)}.webp`;
// Voucher ulang tahun membuka bingkai ulang tahun saja; gayanya dipilih pemilik. Semua dimatikan = tetap tampil keempatnya supaya tamu tidak buntu.
const frameSini=(n,k=S.kertas)=>{if(!S.ultah)return SB.untuk(n,k);const a=SB.untukUltah(n,k),b=a.filter(j=>(S.ultah.gaya||[]).includes(j.replace(/\d$/,"")));return b.length?b:a},
  jumlahSini=(k=S.kertas)=>S.ultah?[1,2,3,4,5,6,7,8].filter(n=>frameSini(n,k).length):SB.jumlah(k),contohSini=(j,k=S.kertas)=>S.ultah?frameSini(2,k).slice(0,3):j;
const isiFrame=n=>S.kertas==="pt"?ta("pt")[n].join(", "):n+(S.lang==="en"?n===1?" photo":" photos":" foto");
const mulaiFrame=()=>ke(S.kertas==="4r"||S.kertas==="pt"?"bentuk":"arah");
const rasioStruk=(j,a=S.arah,k=S.kertas)=>{const m=SB.tata(SB.kini(j),a,SB.FOTO.includes(k)?k:80);return m?`${m.w}/${m.h}`:k==="4r"||k==="pt"?a==="h"?"3/2":"2/3":a==="h"?"25/6":"6/25"};
const kipas=(jj,a,k=S.kertas)=>`<span class="kipas ${a}" aria-hidden="true">${jj.slice(0,3).reverse().map(j=>`<img src="${gambarBesar(j,a,k)}" style="aspect-ratio:${rasioStruk(j,a,k)}" alt="" decoding="async">`).join("")}</span>`; // tumpukan frame asli, yang pertama paling atas
// Pemilik 23-24 Des 2026: "hapus aja semua frame kita yang lama" + klasik "Tetap hapus". Pilihan struk hanya SB.URUT; struk lama masih bisa digambar komposisi.js.
const LK=window.BoothLukisan,lukisan=()=>!!S.struk&&!!LK&&LK.aktif(S.struk)&&!jendela(),bergilir=()=>lukisan()||jendela(); // tamu bergantian: tiap foto menunggu ketukan sendiri
const berbingkai=()=>(S.layout==="receipt"||kertasFoto())&&SB.ada(S.struk),mmStruk=()=>window.BoothCetak?BoothCetak.kertas():80;
// Susunan foto sesi ini: struk berbingkai punya 1-4 foto sendiri, lainnya mengikuti layout.
// Kertas dibaca dari isi paket/tiket: receipt = struk, single = lembar 4R utuh, strip2-4 = strip, 1 lembar; ditambah "kembar" = 2 strip (pemilik 26 Des 2026). Paket lama yang isinya campur tidak dijual di sini.
const kertasDari=l=>{const a=l||[],s=a.includes("strip2"),r=a.includes("single");return a.includes("receipt")?"struk":r===s?null:r?"4r":"st"};
const kembar=l=>(l||[]).includes("kembar"),jatahStrip=()=>kembar(S.tiketGaya)?2:1,
  berjendela=l=>(l||[]).includes("jendela"),dijual=()=>(S.kiosk.produk||[]).filter(p=>!berjendela(p.layouts)&&!(p.layouts||[]).includes("cetak")),
  produkFoto=(k,dua=false)=>dijual().find(p=>kertasDari(p.layouts)===k&&kembar(p.layouts)===dua)||null,produkPilih=()=>S.kertas==="st"&&S.kembar&&produkFoto("st",true)||produkFoto(S.kertas),kertasJual=()=>[["struk",produkStruk()[0]],["st",produkFoto("st")],["4r",produkFoto("4r")]].filter(x=>x[1]);
const produkStruk=()=>dijual().filter(p=>kertasDari(p.layouts)==="struk"),produkSini=()=>dijual().filter(p=>kertasDari(p.layouts));
/* Jendela Tangan = add-on untuk semua frame (pemilik 26 Des). Di kasir ia paket sendiri dengan isi yang sama + penanda "jendela"; paket itu tidak dijual = tombolnya tidak muncul. */
const denganJendela=p=>{const isi=l=>(l||[]).filter(x=>x!=="jendela").sort().join();return p&&window.BoothJendelaSesi&&(S.kiosk.produk||[]).find(q=>berjendela(q.layouts)&&isi(q.layouts)===isi(p.layouts)&&q.price>p.price)||null};
const pilihAkhir=p=>S.mauJendela&&denganJendela(p)||p;
const jendela=()=>!!window.BoothJendelaSesi&&berjendela(S.tiketGaya),SJ=window.BoothJendelaSesi;
const tombolJendela=p=>{const q=denganJendela(p);return q?`<button type="button" class="tambah-jendela" id="tambah-jendela" role="switch" aria-checked="${!!S.mauJendela}"><img src="jendela/contoh.webp" alt="" width="132" height="88"><span class="isi"><span>${esc(ta("tj"))}</span><small>${esc(ta("tjIsi"))}</small></span><b>+${esc(rupiah(q.price-p.price))}</b><span class="saklar" aria-hidden="true"></span></button>`:""};
// Ukuran yang dijual = paket aktif di dasbor (pemilik 23 Des: 58 dan 80 beda harga, jangan dicampur). Satu ukuran saja = pemilih tidak muncul.
const mmPaket=l=>[58,80].find(m=>(l||[]).includes("mm"+m)),ukuranJual=()=>[58,80].filter(m=>produkStruk().some(p=>mmPaket(p.layouts)===m));
const ukuranKini=()=>{const u=ukuranJual();return u.includes(S.ukuran)?S.ukuran:u.includes(mmStruk())?mmStruk():u[0]};
// Tambah cetak berbayar (pemilik 23 Des; strip dan 4R 29 Des, cetak-foto-lagi.sql): ditawarkan di layar hasil setelah cetakan pertama keluar. Harga dan nyala/matinya diatur pemilik.
// Struk: sekali bayar, 1-8 lembar (pemilik 26 Des; server: cetak-sekali.sql). Lembar foto: dibayar per lembar.
const sekaliBayar=p=>!!mmPaket(p.layouts),MAKS_CETAK=8,cetakSini=()=>{const struk=S.layout==="receipt",mm=mmPaket(S.tiketGaya)||window.BoothCetak.kertas();if(!struk&&!kertasFoto())return null;
  return st().pay_enabled&&st().pay_qris&&(S.kiosk&&S.kiosk.produk||[]).find(p=>(p.layouts||[]).includes("cetak")&&(struk?mmPaket(p.layouts)===mm:kertasDari(p.layouts)===S.kertas))||null};
// Isi voucher dipilih pemilik saat membuatnya: struk, strip, 4R, atau campuran (voucher-jenis.sql). Server menolak kertas di luar isinya.
// Kertas yang "Dijual"-nya dimatikan pemilik juga hilang dari pilihan voucher; kodenya tidak hangus. Daftar kosong = harga belum terbuka, jangan disaring.
const tersedia=k=>!produkSini().length||produkSini().some(p=>kertasDari(p.layouts)===k);
const pilihanVoucher=(l=S.isiVoucher||["receipt"])=>[...(l.includes("receipt")&&tersedia("struk")?["receipt","hidup"]:[]),...(l.includes("strip2")&&tersedia("st")?["st"]:[]),...(l.includes("single")&&tersedia("4r")?["4r"]:[])];
function pakaiVoucher(k){S.kertas=SB.FOTO.includes(k)?k:"struk";S.tiketGaya={hidup:["receipt","hidup"],st:["strip2","strip3","strip4"],"4r":["single"]}[k]||["receipt"]}
function isiTiket(l){S.tiketGaya=S.isiVoucher=l;S.kertas=kertasDari(l)||"struk";window.BOOTH_MM_TIKET=mmPaket(l)||null;if(jendela())SJ.muat()} // pengenal tangan dimuat selagi tamu memilih frame
const tataSesi=()=>(berbingkai()&&SB.tata(S.struk,S.arah,S.strukMm))||I.tataLetak(S.layout);
const namaBentuk=(n,a=S.arah,k=S.kertas)=>window.BoothBentuk?BoothBentuk.nama(k,a,n,S.lang):"";
const namaStruk=j=>SB.DESAIN[j][S.lang==="en"?1:0];
function muatMenuStruk(items){const m=[];for(const i of Array.isArray(items)?items:[])for(const v of i.variants||[])
  if(!v.sold_out&&v.price>0)m.push([(String(i.name||"")+" "+String(v.name||"")).trim().slice(0,26),Number(v.price)]);
  I.STRUK_DATA.makanan={id:m,en:m}}
// Pemilik 6 Des 2026: hanya Asli + hitam putih. Menyalakan lagi: isi FILTER_BOOTH dengan nama dari I.FILTER_URUT.
// Lensa & suasana (fisheye.js): dipilih di layar kamera, masih bisa diganti di layar cek hasil karena foto aslinya disimpan.
const LENSA=["biasa","penuh","bulat"],SUASANA=[0,.5,1];
const chipLensa=()=>`<div class="chips" role="radiogroup" aria-label="${esc(t("lensa"))}">${LENSA.map(l=>{const on=(S.atur.lensa||"biasa")===l;return `<button type="button" class="chip${on?" on":""}" role="radio" aria-checked="${on}" data-lensa="${l}">${esc(t("lensa_"+l))}</button>`}).join("")}</div>`;
const chipSuasana=()=>`<div class="chips" role="radiogroup" aria-label="${esc(t("suasana"))}">${SUASANA.map((n,i)=>{const on=(S.atur.gelap||0)===n;return `<button type="button" class="chip${on?" on":""}" role="radio" aria-checked="${on}" data-suasana="${n}">${esc(t("suasana_"+i))}</button>`}).join("")}</div>`;
function ikatLensa(ubah){const tandai=()=>{document.querySelectorAll("[data-lensa],[data-suasana]").forEach(b=>{const on=b.dataset.lensa?(S.atur.lensa||"biasa")===b.dataset.lensa:(S.atur.gelap||0)===Number(b.dataset.suasana);b.classList.toggle("on",on);b.setAttribute("aria-checked",String(on))});
    const g=document.querySelector("[data-atur=gelap]");if(g&&Number(g.value)!==S.atur.gelap)g.value=S.atur.gelap||0};
  document.querySelectorAll("[data-lensa]").forEach(b=>b.onclick=()=>{S.atur.lensa=b.dataset.lensa==="biasa"?null:b.dataset.lensa;tandai();ubah()});
  document.querySelectorAll("[data-suasana]").forEach(b=>b.onclick=()=>{S.atur.gelap=Number(b.dataset.suasana);tandai();ubah()});return tandai}
/* Pratinjau langsung: kanvas di atas video dengan rumus yang sama dengan hasil cetak. Berhenti sendiri saat layar berganti. */
function putarLensa(){const cv=$("lensa"),v=$("vid"),F=window.BoothFisheye;if(!cv||!F||cv.jalan)return;let mesin=null;try{mesin=F.buat(cv)}catch(e){}if(!mesin)return;cv.jalan=true;
  (function putar(){if(!cv.isConnected)return;const a=S.atur,on=!!(v.videoWidth&&(F.aktif(a)||a.gelap>0));cv.classList.toggle("on",on);
    if(on){const z=Math.min(2,devicePixelRatio||1),W=cv.clientWidth*z,H=cv.clientHeight*z,gaya=F.aktif(a)?a.lensa:"datar";
      if(W&&H)mesin.gambar(v,W,H,{gaya,gelap:a.gelap,cermin:cerminAktif(),potong:F.bidang(v.videoWidth,v.videoHeight,W,H,gaya)})}
    requestAnimationFrame(putar)})()}
/* Luar bingkai (pemilik 23 Des): kamera tetap terlihat, 20% lebih gelap; hanya isi bingkai yang dicetak. Bidang kamera yang lebih lebar dari
   bingkai diteruskan tajam dengan skala yang sama; sisa layar yang tidak tertangkap kamera diisi gambar yang sama, sangat lembut. */
const GELAP_LUAR=.2;
function putarLuas(){const cv=$("luas"),v=$("vid"),b=$("bidik"),x=cv&&cv.getContext("2d");if(!x)return;const kecil=document.createElement("canvas"),k=kecil.getContext("2d");let ganjil=false;
  (function putar(){if(!cv.isConnected)return;requestAnimationFrame(putar);const w=v.videoWidth,h=v.videoHeight,W=cv.clientWidth,H=cv.clientHeight;if((ganjil=!ganjil)||!w||!W||v.readyState<2)return;
    if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
    if(kecil.width!==28){kecil.width=28;kecil.height=21}
    const m=Math.max(W/w,H/h),cermin=cerminAktif();k.drawImage(v,0,0,28,21);x.save();if(cermin){x.translate(W,0);x.scale(-1,1)}x.imageSmoothingQuality="high";
    x.drawImage(kecil,(W-w*m)/2,(H-h*m)/2,w*m,h*m);
    if(!lukisan()&&!S.atur.lensa){const r=b.getBoundingClientRect(),o=cv.getBoundingClientRect(),z=Math.max(r.width/w,r.height/h),cx=r.left-o.left+r.width/2,cy=r.top-o.top+r.height/2;
      x.drawImage(v,(cermin?W-cx:cx)-w*z/2,cy-h*z/2,w*z,h*z)}
    x.restore();x.fillStyle=`rgba(0,0,0,${Math.min(.75,GELAP_LUAR+.45*(S.atur.gelap||0))})`;x.fillRect(0,0,W,H)})()}
const FILTER_BOOTH=["asli","mono"],FILTER_HIAS=["asli","mono","hangat","sejuk","film"],daftarFilter=()=>nyala("filter")?FILTER_HIAS:FILTER_BOOTH;
const filterAktif=()=>{const f=S.atur.filter||I.temaCfg(S.tema&&S.tema.config).filter;return daftarFilter().includes(f)?f:FILTER_BOOTH[0]};
// Versi printer thermal: struk digambar ulang hitam murni + foto hitam-putih (isi acak sama karena benih sama).
const kanvasCetak=()=>S.layout==="receipt"?R.rangkai((o=>Object.assign(o,{cetak:true,struk:Object.assign({},o.struk,{mm:mmStruk()})}))(opsiRangkai(1))):S.cv;

/* ---------- Pengikat ---------- */
const B={
  masuk(){if(MG)MG.ikat(CFG.googleClientId,()=>({alat:$("nm").value.trim()}),m=>{S.galat=m;render()});$("fm").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;S.sibuk=true;const fb=$("fb");fb.disabled=true;fb.classList.add("g-sibuk");fb.setAttribute("aria-busy","true");S.galat="";
    try{const r=await S.sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});
      if(r.error)throw r.error;S.user=r.data.user;IZ.nama=$("nm").value.trim();await segarkan()}
    catch(err){S.galat=/invalid login|credentials/i.test(err.message)?"Email atau kata sandi salah.":pesanGalat(err);render()}
    finally{S.sibuk=false;const b=$("fb");if(b){b.disabled=false;b.classList.remove("g-sibuk");b.removeAttribute("aria-busy")}}}},
  tunggu(){$("cek").onclick=()=>segarkan().catch(e=>{S.galat=pesanGalat(e);render()});$("keluar").onclick=keluar},
  izin(){const c=$("izin-cek"),l=$("izin-lagi"),kerja=async lagi=>{if(IZ.sibuk)return;IZ.sibuk=true;S.galat="";render();
      try{if(await mintaIzin(lagi))await segarkan()}catch(e){S.galat=pesanGalat(e)}finally{IZ.sibuk=false;if(S.screen==="izin")render()}};
    if(c)c.onclick=()=>kerja(false);if(l)l.onclick=()=>kerja(true);$("izin-ganti").onclick=keluar},
  panggil(){$("panggil-batal").onclick=()=>{IZ.lanjut=null;batalkan()};
    $("panggil-kru").onclick=async()=>{$("panggil-kru").disabled=true;try{await segarkan()}catch(e){S.galat=pesanGalat(e);ke("izin")}}},
  rawat(){$("cek").onclick=()=>segarkan().catch(()=>{})},
  sambut(){const m=$("mulai");
    m.onclick=e=>{if(e.target.closest("[data-lang]")||e.target.closest("#logo-staf"))return;S.setuju=false;S.izin={tv:false,ig:false};ke("setuju")};
    m.querySelectorAll("[data-lang]").forEach(b=>b.onclick=()=>{S.lang=b.dataset.lang;document.documentElement.lang=S.lang;render()});
    tahanStaf($("logo-staf"));aturCermin()},
  setuju(){$("ok").onchange=e=>{S.setuju=e.target.checked;$("lanjut").disabled=!S.setuju};
    document.querySelectorAll("[data-izin]").forEach(c=>c.onchange=()=>{S.izin[c.dataset.izin]=c.checked});
    $("lanjut").onclick=()=>{if(!S.setuju)return;if(st().pay_enabled)ke(produkSini().length?"produk":"tiket");else mulaiFrame()};kembali()},
  tiket(){const q=window.qrcode(0,"M");q.addData(new URL("bayar/",location.href).href);q.make();
    $("qrbeli").innerHTML=QrTema.svg(q);
    const inp=$("kode");inp.oninput=()=>{inp.value=inp.value.toUpperCase().replace(/[^A-Z0-9]/g,"")};
    $("ftk").onsubmit=async e=>{e.preventDefault();if(S.sibuk)return;const kode=inp.value.trim().toUpperCase();
      if(kode.length!==6){S.tiketGalat=t("tiket_tidak_ada");$("tkerr").textContent=S.tiketGalat;G.goyang(inp);Rasa.bunyi("galat");return}
      S.sibuk=true;$("tkok").disabled=true;$("tkok").classList.add("g-sibuk");
      try{const r=await rpc("booth_ticket_check",{p_device:S.device,p_code:kode});
        if(r.ok&&r.layouts&&!(r.method==="voucher"?pilihanVoucher(r.layouts).length:kertasDari(r.layouts))){S.tiketGalat=ta(r.method==="voucher"?"voucherTutup":"tiketLama");$("tkerr").textContent=S.tiketGalat;Rasa.bunyi("galat")}
        else if(r.ok){G.centang();Rasa.bunyi("sukses");S.tiket=kode;isiTiket(r.layouts||["receipt"]);S.tiketGalat="";S.ultah=r.ultah||null;if(S.ultah){S.ultah.nama=SB.rapikanNama(S.ultah.nama);S.izin={tv:false,ig:false}}S.voucher=r.method==="voucher";if(S.voucher&&pilihanVoucher().length===1){pakaiVoucher(pilihanVoucher()[0]);return mulaiFrame()}S.voucher?ke("voucher"):mulaiFrame()} // tiket tanpa isi paket (voucher lama) = struk biasa; Struk Hidup dibayar terpisah
        else{S.tiketGalat=t("tiket_"+r.why);$("tkerr").textContent=S.tiketGalat;G.goyang(inp);Rasa.bunyi("galat")}}
      catch(err){if(tertahan(err))return panggilKru(()=>{ke("tiket");$("kode").value=kode;$("ftk").requestSubmit()},kode);S.tiketGalat=pesanGalat(err);$("tkerr").textContent=S.tiketGalat;G.goyang(inp);Rasa.bunyi("galat")}
      finally{S.sibuk=false;const b=$("tkok");if(b){b.disabled=false;b.classList.remove("g-sibuk")}}};
    const qs=$("qris-sini");if(qs)qs.onclick=()=>{
      if(!produkSini().length){S.tiketGalat=t("produkKosong");$("tkerr").textContent=S.tiketGalat;return}if(!S.produk)return ke("produk");qs.classList.add("g-sibuk");mulaiQris(Number(S.produk.id))};
    kembali()},
  produk(){let pt=paketTambah();
    document.querySelectorAll("[data-kertas-jual]").forEach(b=>b.onclick=()=>{if(b.dataset.kertasJual===S.kertas)return;S.kertas=b.dataset.kertasJual;S.produk=null;render();const f=document.querySelector(`[data-kertas-jual="${S.kertas}"]`);if(f)f.focus({preventScroll:true})});
    if(kertasFoto()){document.querySelectorAll("[data-kembar]").forEach(b=>b.onclick=()=>{S.kembar=!!b.dataset.kembar;render();const f=document.querySelector(`[data-kembar][aria-checked=true]`);if(f)f.focus({preventScroll:true})});$("lanjut-foto").onclick=()=>{S.produk=pilihAkhir(produkPilih());ke("tiket")};if($("tambah-jendela"))$("tambah-jendela").onclick=()=>{S.mauJendela=!S.mauJendela;$("tambah-jendela").setAttribute("aria-checked",String(S.mauJendela));$("lanjut-foto").textContent=ta("lanjutRp")(rupiah(pilihAkhir(produkPilih()).price))};return kembali()}
    const tb=$("tambah"),harga=()=>{$("harga-dasar").textContent=rupiah(pt.dasar.price);$("harga-tambah").textContent="+"+rupiah(pt.hidup.price-pt.dasar.price);$("lanjut-paket").textContent=ta("lanjutRp")(rupiah(pilihAkhir(S.tambah?pt.hidup:pt.dasar).price))};
    if($("tambah-jendela"))$("tambah-jendela").onclick=()=>{S.mauJendela=!S.mauJendela;$("tambah-jendela").setAttribute("aria-checked",String(S.mauJendela));harga()};
    // paket ukuran itu tidak lengkap (mis. tambahannya dimatikan): layar digambar ulang sebagai daftar paket
    document.querySelectorAll("[data-ukuran]").forEach(b=>b.onclick=()=>{S.ukuran=Number(b.dataset.ukuran);const ada=!!$("tambah-jendela");pt=paketTambah();if(!pt||!tb||ada!==!!denganJendela(pt.dasar))return ke("produk");harga();document.querySelectorAll("[data-ukuran]").forEach(x=>x.setAttribute("aria-checked",String(x===b)))});
    if(pt){tb.onclick=()=>{S.tambah=!S.tambah;tb.setAttribute("aria-checked",String(S.tambah));harga()};
      $("lanjut-paket").onclick=()=>{S.produk=pilihAkhir(S.tambah?pt.hidup:pt.dasar);ke("tiket")}}
    document.querySelectorAll("[data-produk]").forEach(b=>b.onclick=()=>{S.produk=produkSini().find(p=>String(p.id)===b.dataset.produk)||null;b.classList.add("dipilih");ke("tiket")});kembali()},
  qris(){$("qris-batal").onclick=()=>batalQris()},
  struk(){
    const rel=$("rel"),panah=[...document.querySelectorAll("[data-geser]")],tepi=()=>{const m=rel.scrollWidth-rel.clientWidth;panah[0].disabled=rel.scrollLeft<4;panah[1].disabled=rel.scrollLeft>m-4;panah.forEach(b=>b.hidden=m<4);const l=rel.parentElement.querySelector(".lead span");if(l)l.textContent=ta(m<4?"frameKetuk":"frameIsi")};
    panah.forEach(b=>b.onclick=()=>rel.scrollBy({left:b.dataset.geser*rel.clientWidth*.75,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"}));
    rel.scrollLeft=S.geserFrame||0; // kembali dari kamera: tetap di frame tadi; tamu baru mulai dari yang pertama
    rel.onscroll=tepi;tepi();new ResizeObserver(tepi).observe(rel);rel.querySelectorAll("img").forEach(i=>i.addEventListener("load",tepi)); // lebar kartu baru diketahui sesudah gambarnya masuk
    const saring=()=>{document.querySelectorAll("[data-kelompok]").forEach(b=>{const on=b.dataset.kelompok===S.kelompok;b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on))});rel.querySelectorAll("[data-struk-pilih]").forEach(b=>b.hidden=!!S.kelompok&&!KELOMPOK[S.kelompok].includes(SB.konsep(b.dataset.strukPilih)));tepi()};
    if(!document.querySelector(`[data-kelompok="${S.kelompok}"]`))S.kelompok="";saring();document.querySelectorAll("[data-kelompok]").forEach(b=>b.onclick=()=>{S.kelompok=b.dataset.kelompok;rel.scrollLeft=0;saring()});
    $("pilihkan").onclick=()=>{const a=[...rel.querySelectorAll("[data-struk-pilih]:not([hidden])")].map(b=>b.dataset.strukPilih),lain=a.filter(j=>j!==S.lihat);S.geserFrame=rel.scrollLeft;lihatFrame(acak(lain.length?lain:a),rel.parentElement)};
    document.querySelectorAll("[data-struk-pilih]").forEach(b=>b.onclick=()=>{S.geserFrame=rel.scrollLeft;lihatFrame(b.dataset.strukPilih,rel.parentElement)});
    kembali()},
  voucher(){document.querySelectorAll("[data-voucher]").forEach(b=>b.onclick=()=>{pakaiVoucher(b.dataset.voucher);b.classList.add("dipilih");mulaiFrame()});kembali()},
  bentuk(){document.querySelectorAll("[data-bentuk]").forEach(b=>b.onclick=()=>{S.kertas=b.dataset.bentuk;S.jepret=null;S.geserFrame=0;ke("arah")});kembali()},
  arah(){document.querySelectorAll("[data-arah]").forEach(b=>b.onclick=()=>{S.arah=b.dataset.arah;ke("jepret")});kembali()},
  jepret(){document.querySelectorAll("[data-jepret]").forEach(b=>b.onclick=()=>{S.jepret=Number(b.dataset.jepret);S.geserFrame=0;ke("struk")});kembali()},
  kamera(){$("batal").onclick=()=>mundurKamera();$("jepret").onclick=()=>(!jendela()||bingkaiKini)&&jalankanFoto(bergilir()?[S.giliran]:S.sisaFoto||semuaIndeks());if(lukisan())ikatWajah();
    $("flash").onclick=()=>{S.flash=!S.flash;segarkanFlash();Rasa.bunyi("tik")};
    $("ganti").onclick=async()=>{if(S.jalan)return;S.hadap=S.hadap==="user"?"environment":"user";await bukaKamera()};
    if(jendela())SJ.ikat($("kgaya"),S.jendelaPilih,()=>{if(bingkaiKini)bingkaiKini.sesuaikan()});else{ikatLensa(segarkanLebar);putarLensa()}putarLuas()},
  tinjau(){gambarMini();pratinjau();const tandai=ikatLensa(()=>pratinjau());
    document.querySelectorAll("[data-ulang]").forEach(b=>b.onclick=()=>ulangFoto(Number(b.dataset.ulang)));
    document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{S.atur.filter=b.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("on",x===b));pratinjau()});
    document.querySelectorAll("[data-atur]").forEach(r=>r.oninput=()=>{S.atur[r.dataset.atur]=Number(r.value);tandai();pratinjau()});
    if($("nama-ultah"))$("nama-ultah").oninput=e=>{S.ultah.nama=e.target.value;pratinjau()};
    if($("teks")){$("teks").oninput=e=>{S.teks=e.target.value;pratinjau()};$("tgl").onchange=e=>{S.tglFoto=e.target.checked;pratinjau()}}
    if($("ulang-semua"))$("ulang-semua").onclick=()=>ulangSemua();$("batal").onclick=()=>tanyaKeluar();$("simpan").onclick=()=>lanjutCek()},
  pilih(){const n=tataSesi().shots,kartu=[...document.querySelectorAll("[data-calon]")],tandai=()=>{kartu.forEach((b,i)=>{const k=S.calon.indexOf(i);b.setAttribute("aria-pressed",String(k>=0));b.lastElementChild.textContent=k<0?"":k+1});$("pilih-lanjut").disabled=S.calon.length!==n};
    kartu.forEach((b,i)=>{const c=b.firstElementChild,r=Number(rasioSlot(i));c.width=Math.round(r>1?520:520*r);c.height=Math.round(c.width/r);R.gambarSlot(c.getContext("2d"),opsiRangkai(1),{filter:"none"},{x:0,y:0,w:c.width,h:c.height},i,1);
      b.onclick=()=>{const k=S.calon.indexOf(i);if(k>=0)S.calon.splice(k,1);else{if(S.calon.length>=n)S.calon.pop();S.calon.push(i)}Rasa.bunyi("tik");tandai()}}); // sudah cukup: ketukan baru mengganti yang terakhir
    tandai();$("pilih-lanjut").onclick=()=>{if(S.calon.length===n)pakaiPilihan()}},
  hias(){lukisHias();const kecil=[...document.querySelectorAll("[data-filter]")],L=tataSesi();
    kecil.forEach(b=>{const c=b.firstElementChild;c.width=132;c.height=132;R.gambarSlot(c.getContext("2d"),Object.assign(opsiRangkai(1),{ringan:true,atur:Object.assign({},S.atur,{filter:b.dataset.filter,rapi:false})}),{filter:b.dataset.filter},{x:0,y:0,w:132,h:132},0,1);
      b.onclick=()=>{S.atur.filter=b.dataset.filter;kecil.forEach(x=>x.setAttribute("aria-checked",String(x===b)));lukisHias()}});
    if(bisaStiker()){const maks=angka("stiker_maks"),isi=()=>{$("stiker-isi").textContent=S.stiker.length?tl("isi")(S.stiker.length,maks):tl("kosong");document.querySelectorAll("[data-stiker]").forEach(b=>b.setAttribute("aria-disabled",String(S.stiker.length>=maks)))};
      BoothStiker.muat().then(()=>{if(!$("lapis"))return;const E=BoothStiker.sunting({lapis:$("lapis"),m:L,daftar:S.stiker,maks,kata:{buang:tl("buang"),en:S.lang==="en"},ubah:isi});isi();
        document.querySelectorAll("[data-stiker]").forEach(b=>b.onclick=()=>{const m=$("meja").getBoundingClientRect(),k=$("lapis").getBoundingClientRect(),n=S.stiker.length,y=(Math.max(m.top,k.top)+Math.min(m.bottom,k.bottom))/2-k.top; // ditaruh di tengah bagian yang sedang terlihat
          if(E.tambah(b.dataset.stiker,.5+((n%3)-1)*.16,y/k.height+((n%2)?.02:-.02)))Rasa.bunyi("tik");else G.goyang($("stiker-isi"))})}).catch(()=>{const b=$("bagian-stiker");if(b)b.remove()})} // gambar stiker gagal dimuat: tamu tetap bisa lanjut
    $("simpan").onclick=()=>simpan();kembali()},
  hasil(){const q=buatQr();segarkanKirim();
    $("selesai").onclick=()=>selesaikan();if($("ke-email"))$("ke-email").onclick=()=>kirimEmail();hasilSampai=Date.now()+HASIL_DETIK*1000;
    if($("cetak")){$("cetak").onclick=()=>S.tercetak&&!S.sisaCetak&&cetakSini()?tambahCetak(q):S.layout!=="receipt"&&!antreAktif()?cetakLembar($("cetak"),q):cetakStruk(q);
      // Cetak otomatis hanya bila pemilik menyalakannya DAN printer Bluetooth sudah tersambung (tanpa dialog pilih printer).
      if(cetakAtur().otomatis&&(antreAktif()||lewatDriver()||BoothCetak.tersambung()))cetakStruk(q)}
    const cetakLembar=async(b,q)=>{const info=$("cetak-info");hasilSampai=Date.now()+HASIL_DETIK*1000;if(S.tercetak&&!S.sisaCetak&&cetakSini())return tambahCetak(q);
      b.disabled=true;try{const cara=await BoothCetak.cetakFoto(S.cv,S.layout,"tjapduakoi-"+S.layout,berbingkai()?null:{url:urlQr(),teks:th("qr")},S.kertas==="st"?jatahStrip():2);info.textContent=t("cetakFoto_"+cara);S.tercetak=true;S.sisaCetak=Math.max(0,S.sisaCetak-1);if(cetakSini())b.textContent=S.sisaCetak?ta("tcCetak")(S.sisaCetak):ta("tc")}
      catch(e){info.textContent=e&&e.name==="AbortError"?"":String(e.message||e)}finally{b.disabled=false}};
    if($("cetak-foto"))$("cetak-foto").onclick=()=>cetakLembar($("cetak-foto"),q);
    document.querySelectorAll("[data-kertas]").forEach(b=>b.onclick=()=>{BoothCetak.aturKertas(Number(b.dataset.kertas));hasilSampai=Date.now()+HASIL_DETIK*1000;
      document.querySelectorAll("[data-kertas]").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-checked",String(on))})})},
  galat(){$("awal").onclick=()=>batalkan();if($("ulangi"))$("ulangi").onclick=()=>{const f=S.ulangi;S.ulangi=null;f()}},
  staf(){document.querySelectorAll("[data-beranda]").forEach(b=>b.onclick=()=>{try{localStorage.setItem("booth.beranda",b.dataset.beranda)}catch(e){}BoothCermin.cobaLagi();render()});
    const simpanKru=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}K.tutup();render()};
    document.querySelectorAll("[data-kamera]").forEach(b=>b.onclick=()=>{try{localStorage.removeItem("booth.fotoPenuh")}catch(e){}S.kameraKet="";simpanKru("booth.kameraLuar",b.dataset.kamera)}); // kamera lain: cek ketajaman diulang
    document.querySelectorAll("[data-lewat]").forEach(b=>b.onclick=()=>{if(b.dataset.lewat)BoothCetak.lepas();simpanKru("booth.cetakLewat",b.dataset.lewat)});
    document.querySelectorAll("[data-flash]").forEach(b=>b.onclick=()=>simpanKru("booth.flash",b.dataset.flash==="luar"?"luar":""));
    $("cari-kamera").onclick=async()=>{$("kamera-ket").textContent="Mencari kamera…";const v=document.createElement("video");v.muted=true;v.playsInline=true;
      try{await K.buka(v,"user");S.kameraAda=(await K.daftarKamera()).map(d=>d.label).filter(Boolean);S.kameraKet=S.kameraAda.length?"Ketuk nama kamera yang dicolok.":"Tidak ada kamera yang terbaca. Cek kabelnya, lalu cari lagi."}
      catch(e){S.kameraKet=izinKamera+" lalu cari lagi."}
      K.tutup();if(S.screen==="staf")render()};
    $("cek-tajam").onclick=async()=>{$("kamera-ket").textContent="Mengecek kamera, arahkan ke benda diam sebentar…";const v=document.createElement("video");v.muted=true;v.playsInline=true;
      try{await K.buka(v,"user");const h=await K.cekTajam(v),mp=(h.foto[0]*h.foto[1]/1e6).toFixed(1).replace(".",",");S.kameraKet=h.penuh?`Foto penuh menyala: ${h.foto.join(" × ")} (${mp} MP).`:`Paling tajam lewat browser ini: ${h.foto.join(" × ")} (${mp} MP). Foto penuh tidak lolos cek di kamera ini.`}
      catch(e){S.kameraKet=izinKamera+" lalu cek lagi."}
      K.tutup();if(S.screen==="staf")render()};
    $("cek-cahaya").onclick=async()=>{$("cahaya-hasil").replaceChildren();$("kamera-ket").textContent="Mengukur cahaya, arahkan ke orang yang berdiri di tempat foto…";const v=document.createElement("video");v.muted=true;v.playsInline=true;let ket,gambar=[];
      try{await K.buka(v,"user");await tunda(1200);const f=K.jepret(v),kuat=bolehTerang();
        gambar=[["Dari kamera",false],["Hasil foto",kuat]].map(([n,cerah])=>{const c=R.kanvas(360,270),b=document.createElement("figure"),k=document.createElement("figcaption");R.gambarSlot(c.getContext("2d"),{shots:[f],mirror:[cerminAktif()],cerah,atur:{rapi:false}},{filter:"none"},{x:0,y:0,w:360,h:270},0,1);k.textContent=n;b.append(c,k);return b});
        ket=I.terlaluGelap(f)?"Terlalu gelap, nyalakan lampu booth.":I.cahaya(f)>=I.CUKUP_TERANG?"Cahayanya cukup.":kuat?"Agak gelap, fotonya diterangkan otomatis. Lampu booth tetap lebih bagus.":"Agak gelap dan terang otomatis sedang mati. Nyalakan lampu booth."}
      catch(e){ket=izinKamera+" lalu cek lagi."}
      K.tutup();if(S.screen==="staf"){$("kamera-ket").textContent=ket;$("cahaya-hasil").replaceChildren(...gambar)}};
    $("segar").onclick=()=>segarkan().catch(e=>alert(pesanGalat(e)));$("tutupstaf").onclick=()=>ke("sambut");$("keluar").onclick=keluar}
};
function kembali(){const k=$("kembali");if(k)k.onclick=()=>ke(k.dataset.ke)}
// Tahan logo 3 detik di layar sambut = menu kru (tidak terlihat oleh pelanggan).
function tahanStaf(el){if(!el)return;let h=null;const lepas=()=>clearTimeout(h);
  el.addEventListener("pointerdown",e=>{e.stopPropagation();h=setTimeout(()=>ke("staf"),3000)});
  el.addEventListener("pointerup",lepas);el.addEventListener("pointerleave",lepas);el.addEventListener("pointercancel",lepas)}
function labelUA(){const u=navigator.userAgent;return /iPad|Macintosh/.test(u)&&navigator.maxTouchPoints>1?"iPad":(u.match(/Android|iPhone|Windows|Mac OS X|Linux/)||["Perangkat"])[0]}

/* ---------- Alur ---------- */
/* Izin masuk karyawan (kasir/masuk-acc.sql): penjaganya di database, layar ini hanya memberi tahu. IZ.r = jawaban server; null = belum dipasang,
   dimatikan, atau akun pemilik. Sesi foto yang sudah jalan tidak diganggu; IZ.lanjut menyimpan langkah tamu yang tertahan supaya diteruskan sesudah diizinkan. */
const IZ={r:null,nama:"",kode:"",lanjut:null,sibuk:false,cek:false,terakhir:0};
const LAYAR_IZIN={tunggu:()=>["tunggu","Tunggu pemilik menyetujui","Booth terbuka sendiri begitu disetujui."],
  ditolak:()=>["tolak","Belum boleh dipakai","Tanya pemilik dulu, baru minta lagi."],
  dikeluarkan:n=>["kunci",n+" dikeluarkan pemilik","Hubungi pemilik, atau ganti ke akun kru yang jaga."],
  blokir:()=>["kunci",ALAT+" ini diblokir pemilik","Minta pemilik membukanya di Kasir → Atur → Perangkat."],
  pulang:n=>["selesai",n+" sudah absen pulang","Ganti ke akun kru yang jaga sekarang."],
  tutup:()=>["selesai","Toko sudah tutup","Sampai besok! Masih buka? Minta izin lagi."],
  habis:()=>["selesai","Izin hari ini sudah habis","Masih buka? Minta izin lagi."]};
const jamToko=s=>new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit"}).format(new Date(s));
const labelAlat=()=>("iPadBooth · "+(IZ.nama||labelUA())).slice(0,80);
async function mintaIzin(lagi){IZ.terakhir=Date.now();
  try{const r=await rpc("pos_masuk",{p_device:S.device,p_label:labelAlat(),p_lagi:!!lagi});IZ.r=r&&r.nyala?r:null}
  catch(e){if(!/PGRST202|schema cache|could not find the function|Khusus kasir/i.test((e.code||"")+(e.message||"")))throw e;IZ.r=null} // belum dipasang, atau bukan karyawan: booth_kiosk yang menjawab
  return !IZ.r||IZ.r.status==="boleh"}
const tertahan=e=>/Khusus staf/.test((e&&e.message)||"");
function panggilKru(lanjut,kode){IZ.lanjut=lanjut;IZ.kode=kode||S.tiket||"";ke("panggil")}
// Hanya di halaman depan dan layar izin: tamu yang sedang memilih, membayar, atau berfoto tidak direbut layarnya.
async function cekIzin(){const dulu=S.screen;if(IZ.cek||IZ.sibuk||S.sibuk||!S.user||document.hidden||!["sambut","izin"].includes(dulu))return;IZ.cek=true;
  try{const lama=JSON.stringify(IZ.r),boleh=await mintaIzin();if(S.screen!==dulu||IZ.sibuk)return;
    if(!boleh){if(dulu==="sambut"||lama!==JSON.stringify(IZ.r))ke("izin")}else if(dulu==="izin")await segarkan()}
  catch(e){}finally{IZ.cek=false}} // tanpa sinyal: coba lagi nanti
setInterval(()=>{const j=Date.now()-IZ.terakhir;if(S.screen==="izin"?j>(IZ.r&&IZ.r.status==="tunggu"?8e3:6e4):j>(IZ.r?6e4:6e5))cekIzin()},2000);
async function segarkan(){
  if(!await mintaIzin())return ke("izin");
  S.kiosk=await rpc("booth_kiosk",{p_device:S.device}).catch(e=>{throw tertahan(e)?Error("Akun ini bukan akun kru. Minta pemilik menambahkannya di Kasir → Atur → Karyawan."):e});S.galat="";
  if(S.kiosk.device==="unknown"){await rpc("booth_device_request",{p_device:S.device,p_label:labelAlat()});S.kiosk=await rpc("booth_kiosk",{p_device:S.device})}SB.matikan((st().saklar||{}).bingkai);
  rpc("pos_public_order_menu").then(muatMenuStruk).catch(()=>{}); // gagal/sinyal buruk = Struk Makanan disembunyikan saja
  if(S.kiosk.device!=="approved")return ke("tunggu");
  if(st().maintenance)return ke("rawat");
  if(!(S.kiosk.themes||[]).length){S.galat="Belum ada tema aktif. Pemilik perlu menyalakan minimal satu tema.";return ke("tunggu")}
  const f=IZ.lanjut;IZ.lanjut=null;if(f)return f();
  ke("sambut");
}
// local: akun kru yang sama di HP-nya (Kasir) tidak ikut keluar
async function keluar(){await S.sb.auth.signOut({scope:"local"}).catch(()=>{});S.user=null;S.kiosk=null;IZ.r=null;S.galat="";ke("masuk")}

async function pilihTema(x){if(!x)return;S.tema=x;S.atur={filter:null,brightness:1,contrast:1,saturation:1,lensa:null,gelap:0};S.overlay=null;
  if(x.overlay_path)S.overlay=await R.muatGambar(CFG.supabaseUrl.replace(/\/+$/,"")+"/storage/v1/object/public/booth-aset/"+
    x.overlay_path.split("/").map(encodeURIComponent).join("/")).catch(()=>null);
  const a={p_device:S.device,p_layout:S.layout,p_theme:x.id,p_lang:S.lang};if(S.tiket)a.p_ticket=S.tiket;
  const untuk=S.layout+"|"+x.id; // ganti frame setelah kembali dari kamera: sesi (dan tiketnya) yang sama dipakai terus
  if(!S.sesi||S.sesiUntuk!==untuk)try{if(S.sesi)await rpc("booth_session_abandon",{p_session:S.sesi});S.sesi=null;S.sesiUntuk=untuk;S.sesi=await rpc("booth_session_start",a);try{sessionStorage.setItem("booth.sesi",S.sesi)}catch(e){}}
  catch(e){if(tertahan(e))return panggilKru(()=>pilihTema(x));S.galat=pesanGalat(e);S.ulangi=putus(e)?()=>pilihTema(x):null;return ke("galat")}
  S.terpilih=false;S.stiker=[];S.calon=[];delete S.batas.pilih;delete S.batas.cek;delete S.batas.hias;if(window.BoothStiker&&nyala("stiker"))BoothStiker.muat().catch(()=>{});
  S.sisaFoto=null;S.shots=[];S.klip=[];S.motion=null;S.motionTidak=false;S.giliran=0;S.muka=[];
  ke("kamera");await bukaKamera();
}
/* Bidik = persis area yang dicetak: kotak berasio slot + object-fit:cover (= potongCover saat merangkai). Lapor pemilik 8 Des: terpotong. */
const rasioSlot=i=>{const L=tataSesi(),s=L.slots[i]||L.slots[0];return (s.w/s.h).toFixed(4)};
const aturBidik=i=>{const b=$("bidik");if(b)b.style.setProperty("--rasio",rasioSlot(i))};
// Satu per satu: tamu bisa menekan Kembali saat kamera masih menyala. Layarnya sudah pergi = kamera dimatikan lagi, bukan dibiarkan hidup.
let antreKamera=Promise.resolve();
const bukaKamera=()=>{const v=$("vid");return antreKamera=antreKamera.then(()=>bukaUntuk(v))};
K.saatPutus(()=>{S.kameraPutus=true;if(S.screen==="kamera")bukaKamera()});
async function bukaUntuk(v){const pergi=()=>{if(v&&v.isConnected)return false;if(S.screen!=="kamera")K.tutup();return true};if(pergi())return false;
  try{await K.buka(v,S.hadap);if(pergi())return false;
    if(K.perluCek()){const h=await K.cekTajam(v).catch(()=>null);if(pergi())return false;if(!h||!h.penuh){K.tutup();await K.buka(v,S.hadap);if(pergi())return false}} // sekali per alat, ±3 dtk; hitungan foto menunggu lewat antreKamera. Gagal = kamera dibuka ulang supaya pasti hidup
    v.classList.toggle("cermin",cerminAktif());await segarkanLebar();if(pergi())return false;
    K.jumlahKamera().then(n=>{const g=$("ganti");if(g)g.hidden=n<2});segarkanFlash();
    if(S.flash==null)setTimeout(()=>{if(S.flash==null&&$("vid")===v&&v.videoWidth){S.flash=K.terang(v)<0.3;segarkanFlash()}},1200)}
  catch(e){if(pergi())return false;catat("fail");S.galat=e.kode==="izin"?(WINDOWS?ta("kameraIzinWin"):t("kameraIzin")):t("kameraGagal")+" ("+(e.message||e)+")";S.ulangi=()=>{ke("kamera");bukaKamera()};ke("galat");return false}
  const mulaiDari=bergilir()?S.giliran:S.sisaFoto?S.sisaFoto[0]:0;$("ke").textContent=t("fotoKe",{i:mulaiDari+1,n:jumlahJepret()});aturBidik(mulaiDari);if(lukisan())pasangGiliran(S.giliran);else if(jendela()&&!S.jalan)mulaiBingkai(S.giliran);return true;
}
/* Lebar / standar (0,5x / 1x). Belum dipilih = seperti biasanya. Fisheye selalu memakai yang terlebar, jadi tombolnya disembunyikan. */
async function segarkanLebar(){const k=$("lebar"),p=K.pilihanLebar(),fish=!!S.atur.lensa,standar=p&&(S.lebar||(p.angka?"standar":"lebar"))==="standar";
  if(k){k.hidden=!p||fish;const angka=n=>n.toFixed(1).replace(/\.0$/,"").replace(".",S.lang==="en"?".":",")+"×";
    if(p)k.innerHTML=["lebar","standar"].map(x=>{const on=(x==="standar")===standar;return `<button type="button" role="radio" aria-checked="${on}" class="${on?"on":""}" data-lebar="${x}" aria-label="${esc(t("kam_"+x))}">${p.angka?angka(p[x]):esc(t("kam_"+x))}</button>`}).join("");
    k.querySelectorAll("button").forEach(b=>b.onclick=()=>{if(S.jalan)return;S.lebar=b.dataset.lebar;Rasa.bunyi("tik");segarkanLebar();const f=k.querySelector(`[data-lebar=${S.lebar}]`);if(f)f.focus()})}
  await K.lebarkan(fish||!!p&&!standar&&!lukisan(),p&&!lukisan()?p.standar:0)}
/* Salah Masuk Lukisan: video ditaruh persis di belakang lubang wajah (LK.petakan, rumus yang sama dengan hasil jadi). */
function letakWajah(){const v=$("vid"),i=S.giliran;if(!v||!v.videoWidth)return;const p=LK.petakan(v.videoWidth,v.videoHeight,i,S.muka[i]),q=(n,x)=>v.style.setProperty(n,(x*100).toFixed(3)+"%");q("left",p.x);q("top",p.y/LK.TINGGI);q("width",p.w);q("height",p.h/LK.TINGGI)}
function pasangGiliran(i){S.giliran=i;S.muka[i]=S.muka[i]||{x:0,y:0,z:1};$("lubang").src=LK.berkas(i);$("besar").value=S.muka[i].z;$("ke").textContent=t("fotoKe",{i:i+1,n:tataSesi().shots});aturBidik(i);letakWajah()}
function ikatWajah(){const b=$("bidik"),v=$("vid");let dari=null;v.addEventListener("resize",letakWajah);v.addEventListener("loadedmetadata",letakWajah);
  $("besar").oninput=e=>{if(S.jalan)return;S.muka[S.giliran].z=Number(e.target.value);letakWajah()};
  b.onpointerdown=e=>{if(S.jalan||!v.videoWidth)return;const m=S.muka[S.giliran],p=LK.petakan(v.videoWidth,v.videoHeight,S.giliran,m),d=LK.DAFTAR[S.giliran];dari={X:e.clientX,Y:e.clientY,x:p.x+p.w/2-d.x,y:p.y+p.h/2-d.y};b.setPointerCapture(e.pointerId)}; // mulai dari letak nyata, bukan geseran yang sudah mentok
  b.onpointermove=e=>{if(!dari||S.jalan)return;const m=S.muka[S.giliran];m.x=dari.x+(e.clientX-dari.X)/b.clientWidth;m.y=dari.y+(e.clientY-dari.Y)/b.clientWidth;letakWajah()};
  b.onpointerup=b.onpointercancel=()=>{dari=null}}
/* Jendela Tangan: tiap foto dibingkai dulu, difoto belakangnya, lalu tiap jendela "Foto baru" diisi satu jepretan. */
let bingkaiKini=null;
function mulaiBingkai(i){const lama=bingkaiKini&&bingkaiKini.berhenti(),awal=lama&&bingkaiKini.video===$("vid")?lama:[];S.giliran=i; // kamera dibuka ulang di layar yang sama: jendela yang sudah terkunci tetap ada
 $("ke").textContent=t("fotoKe",{i:i+1,n:tataSesi().shots});aturBidik(i);
  for(const id of ["kbawah","kgaya"]){const e=$(id);if(e)e.hidden=false}
  const v=$("vid");bingkaiKini=SJ.bingkai({layar:$("bidik").parentElement,video:v,kanvas:$("jcv"),kataEl:$("jkata"),rasio:Number(rasioSlot(i)),cermin:cerminAktif,bahasa:S.lang,pilihan:S.jendelaPilih,awal,foto:i,hidup:()=>v.isConnected&&S.screen==="kamera",gerak:()=>{diamSejak=Date.now()},penuh:()=>jalankanFoto([i])})}
// Satu jepretan untuk isi jendela. null = tamu keluar atau kameranya tidak kembali.
async function jepretIsi(n){for(;;){await antreKamera;S.kameraPutus=false;if(S.screen!=="kamera")return null;
  for(let d=HITUNG_DETIK;d>=1;d--){if(S.screen!=="kamera")return null;if(S.kameraPutus)break;
    $("hitung").textContent=String(d);$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");Rasa.rasa("tik");diamSejak=Date.now();await tunda(1000)}
  if(S.kameraPutus){$("hitung").textContent="";continue}
  const lampu=flashBisa()&&(S.flash==null?K.terang($("vid"))<0.3:S.flash);if(lampu){$("kilat").classList.add("lampu");await tunda(800)}
  if(S.kameraPutus){$("kilat").classList.remove("lampu");$("hitung").textContent="";continue}
  let c;try{c=await K.jepretPenuh($("vid"),false,n)}catch(e){catat("fail");throw e}finally{const k=$("kilat");if(k)k.classList.remove("lampu")}
  if(S.screen!=="kamera")return null;Rasa.rasa("rana");$("hitung").textContent="";$("kilat").classList.remove("anim");void $("kilat").offsetWidth;$("kilat").classList.add("anim");return c}}
const SISI_JENDELA=2400; // cukup untuk kotak foto terbesar di 4R (1200 x 1800 titik) dan unduhan tajam
async function isiJendela(i,n,D){if(!D.length)return true;const r=Number(rasioSlot(i)),k=SJ.kata(S.lang),J=window.BoothJendela,latar=SJ.datar(S.shots[i],r,S.cermin[i],SISI_JENDELA),w=latar.width,h=latar.height,jadi=SJ.kecil(latar,SISI_JENDELA),x=jadi.getContext("2d"),baru=D.filter(j=>!j.nyambung).length;
  const o={kanvas:$("jcv"),video:$("vid"),rasio:r,cermin:cerminAktif,hidup:()=>S.screen==="kamera"&&!!$("jcv")},tv=SJ.pengisi(o,latar,D);let ke=0;
  try{for(let a=0;a<D.length;a++){const j=D[a];let isi;
      if(j.nyambung)isi=J.olah(latar,j.efek,w,h);
      else{$("jkata").textContent=k.masuk(++ke,baru);tv.masuk(a);const f=await jepretIsi(n);if(!f)return false;const d=SJ.datar(f,r,cerminAktif(),SISI_JENDELA);isi=J.olah(d,j.efek,w,h);f.width=f.height=d.width=d.height=0;tv.jadi(a,isi)}
      J.lukis(x,w,h,j,isi);isi.width=isi.height=0;await tunda(0)}
    S.shots[i].width=S.shots[i].height=0;S.shots[i]=jadi;S.cermin[i]=false;S.jendelaIsi[i]={D,isi:tv.isi.map((c,a)=>D[a].nyambung?null:SJ.kecil(c,640)),rasio:r};await tunda(500);return true}
  finally{tv.berhenti();latar.width=latar.height=0}}
const semuaIndeks=()=>Array.from({length:jumlahJepret()},(_,i)=>i);
function catat(jenis){if(S.sesi)rpc("booth_session_event",{p_session:S.sesi,p_kind:jenis}).catch(()=>{})}

/* Sesudah tiap jepretan (pemilik 23 Des): fotonya ditahan di layar, tamu memilih Ulang atau Udah puas.
   30 detik tanpa jawaban = lanjut, supaya antrean jalan. true = lanjut, false = ulang. */
const PUAS_DETIK=30,PUAS_LEBIH=8; // jepretannya dilebihkan: tamu masih memilih lagi sesudahnya
function tanyaPuas(i){return new Promise(ok=>{const layar=$("bidik").parentElement,beku=document.createElement("canvas"),s=S.shots[i],p=document.createElement("div");beku.id="beku";
  if(lukisan()){const v=$("vid");beku.width=s.width;beku.height=s.height;beku.getContext("2d").drawImage(s,0,0);beku.className=v.className;beku.style.cssText=v.style.cssText;v.after(beku)}
  const lukis=()=>{const r=Number(rasioSlot(i));beku.width=Math.round(r>1?1100:1100*r);beku.height=Math.round(beku.width/r);R.gambarSlot(beku.getContext("2d"),opsiRangkai(1),{filter:filterAktif()||"none"},{x:0,y:0,w:beku.width,h:beku.height},i,1)};
  if(!lukisan()){lukis();$("bidik").appendChild(beku)}
  p.className="puas";p.setAttribute("role","group");p.setAttribute("aria-labelledby","puas-judul");
  p.innerHTML=`<h2 id="puas-judul">${esc(ta("puas"))}</h2><div class="baris"><button type="button" class="btn ghost" data-puas="ulang"><span aria-hidden="true">⟲ </span>${esc(ta("puasUlang"))}</button><button type="button" class="btn" data-puas="ya">${esc(ta("puasYa"))}</button></div><p class="small"></p>`;
  if(I.terlaluGelap(s))p.querySelector("h2").insertAdjacentHTML("afterend",`<p class="redup" role="status">${esc(ta("redup"))}</p>`);
  if(!lukisan()&&bolehTerang()&&I.cahaya(s)<I.CUKUP_TERANG){p.querySelector(".baris").insertAdjacentHTML("beforebegin",`<button type="button" class="sakelar-terang" id="terang" role="switch" aria-checked="${terangNyala()}"><span>${esc(ta("terang"))}</span><span class="saklar" aria-hidden="true"></span></button>`);
    p.querySelector("#terang").onclick=e=>{S.terang=!terangNyala();e.currentTarget.setAttribute("aria-checked",String(S.terang));lukis()}}
  layar.appendChild(p);const kata=p.querySelector("p.small"),akhir=Date.now()+(lebihAktif()?PUAS_LEBIH:PUAS_DETIK)*1000;
  const selesai=ya=>{clearInterval(detak);p.remove();beku.remove();ok(ya)},lihat=()=>{if(!p.isConnected)return selesai(true);const n=Math.ceil((akhir-Date.now())/1000);if(n<=0)return selesai(true);kata.textContent=ta("puasSisa")(n)},detak=setInterval(lihat,250);lihat();
  p.querySelector("[data-puas=ulang]").onclick=()=>selesai(false);p.querySelector("[data-puas=ya]").onclick=()=>selesai(true);p.querySelector("[data-puas=ya]").focus({preventScroll:true})})}

async function jalankanFoto(daftar){
  if(S.jalan)return;S.jalan=true;const n=jumlahJepret(),akhir=n-1,lebih=lebihAktif();
  const Dj=jendela()&&bingkaiKini?bingkaiKini.berhenti():null;if(Dj){bingkaiKini.bersih();bingkaiKini=null;S.jendelaIsi[daftar[0]]=null;$("jkata").textContent=SJ.kata(S.lang)[Dj.some(j=>!j.nyambung)?"luar":"polos"]}
  const bawah=$("kbawah");if(bawah)bawah.hidden=true;const pt=$("kpetunjuk");if(pt)pt.hidden=true;const kg=$("kgaya");if(kg)kg.hidden=true;
  try{
    const gelap=K.terang($("vid"))<0.3; // dari booth acara: ruang gelap (karavan malam) -> layar jadi lampu saat selfie
    const semuaGerak=!!window.StrukHidup&&I.bolehHidup(S.tiketGaya,S.layout); // Struk Hidup: tiap foto punya geraknya sendiri
    for(let urut=0;urut<daftar.length;urut++){const i=daftar[urut];S.sisaFoto=bergilir()?null:daftar.slice(urut); // kamera gagal di tengah jalan: foto yang sudah jadi tidak diulang
      $("ke").textContent=t("fotoKe",{i:i+1,n});aturBidik(i);
      const motion=(semuaGerak||lebih||i===akhir)&&st().motion_enabled!==false;let rek=null;
      await antreKamera;S.kameraPutus=false;
      for(let d=HITUNG_DETIK;d>=1;d--){
        if(S.screen!=="kamera")return;if(S.kameraPutus)break;
        $("hitung").textContent=String(d);$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");Rasa.rasa("tik");
        if(motion&&d===3){rek=K.rekam();if(rek)$("rek").hidden=false} // ±4 dtk: encoder perlu pemanasan, klip pendek bisa kosong
        diamSejak=Date.now();await tunda(1000);
      }
      if(S.kameraPutus){if(rek)rek.batal();$("rek").hidden=true;$("hitung").textContent="";urut--;continue} // kabel kamera lepas: tunggu kamera pengganti, hitung ulang dari awal
      $("hitung").textContent=t("senyum");$("hitung").classList.remove("anim");void $("hitung").offsetWidth;$("hitung").classList.add("anim");
      const lampu=flashBisa()&&(S.flash==null?gelap:S.flash);if(lampu){$("kilat").classList.add("lampu");await tunda(800)} // cahaya putih menerangi wajah; 0,8 dtk supaya kamera sempat menyesuaikan terangnya
      if(S.kameraPutus){$("kilat").classList.remove("lampu");if(rek)rek.batal();$("rek").hidden=true;$("hitung").textContent="";urut--;continue}
      let c;try{c=await K.jepretPenuh($("vid"),false,n)}catch(e){catat("fail");throw e}finally{const k=$("kilat");if(k)k.classList.remove("lampu")}
      if(S.screen!=="kamera"){if(rek)rek.batal();return} // foto penuh bisa makan waktu; tamu mungkin sudah keluar
      Rasa.rasa("rana");S.shots[i]=c;S.cermin[i]=cerminAktif();if(motion)S.motionCermin=cerminAktif();$("kilat").classList.remove("anim");void $("kilat").offsetWidth;$("kilat").classList.add("anim");
      if(rek){await tunda(900);const b=await rek.selesai();$("rek").hidden=true;
        S.klip[i]=b?{b,cermin:S.cermin[i]}:null;if(b){S.motion=b;S.motionMime=rek.mime;S.motionTidak=false}else if(!S.motion)S.motionTidak=true}
      else if(motion&&!S.motion)S.motionTidak=true;
      await tunda(600);$("hitung").textContent="";
      if(Dj){if(!await isiJendela(i,n,Dj))return;if(S.screen!=="kamera")return;$("jkata").textContent=""}
      const puas=await tanyaPuas(i);if(S.screen!=="kamera")return;diamSejak=Date.now();
      if(!puas){catat("retake");if(!bergilir()){urut--;continue}
        if(jendela())return mulaiBingkai(i);
        pasangGiliran(i);for(const id of ["kbawah","kpetunjuk","kgaya"]){const e=$(id);if(e)e.hidden=false}return} // lukisan: tamu bisa menggeser wajahnya dulu
    }
    S.sisaFoto=null;const lanjut=bergilir()?LK.berikut(S.shots,n):-1; // orang berikutnya: kamera tetap menyala, menunggu ketukan
    if(lanjut>=0){if(S.screen!=="kamera")return;if(jendela())return mulaiBingkai(lanjut);pasangGiliran(lanjut);for(const id of ["kbawah","kpetunjuk","kgaya"]){const e=$(id);if(e)e.hidden=false}$("kpetunjuk").lastElementChild.textContent=t("lukisanGanti",{i:lanjut+1});Rasa.rasa("tik");return}
    K.tutup();if(jendela())SJ.lepas(); // memori iPad dipakai untuk merangkai foto dan video
    S.calon=[];ke(lebih?"pilih":"tinjau");
  }catch(e){K.tutup();S.galat=t("kameraGagal");S.ulangi=()=>{ke("kamera");bukaKamera()};ke("galat")}
  finally{S.jalan=false}
}
const lengkap=()=>semuaIndeks().every(i=>S.shots[i]);
/* Kembali dari kamera: foto sudah lengkap (sedang mengulang) = balik ke cek hasil, foto lama tetap ada; belum ada foto = pilih frame lagi. */
function mundurKamera(){if(S.jalan)return;if(!lengkap()&&S.shots.some(Boolean))return tanyaKeluar();
  K.tutup();ke(lengkap()?"tinjau":"struk")}
/* Frame dibuka besar dulu (pemilik 23 Des: "customer kan nda liat detailnya padahal bagus"). Struk tegak bergulir pelan sendiri sampai disentuh.
   Dialog ditaruh di dalam layarnya: layar berganti karena waktu habis = dialog ikut hilang. */
function lihatFrame(j,layar){const d=document.createElement("dialog"),n=SB.DESAIN[j][2],mendatar=S.arah==="h";S.lihat=j;d.className="lihat-frame"+(mendatar?" mendatar":"");d.setAttribute("aria-labelledby","lf-nama");
  d.innerHTML=`<div class="lf-gulir"${kertasFoto()?` style="--lf-rasio:${{"4r":1.5,pt:1.5,st:3}[S.kertas]||4.17}"`:""} tabindex="0" role="group" aria-label="${esc(namaStruk(j))}"><img src="${gambarBesar(j)}" alt="" style="aspect-ratio:${rasioStruk(j)}"></div>
    ${waktu()}<div class="lf-sisi"><h2 id="lf-nama">${esc(namaStruk(j))}</h2><p>${esc(isiFrame(n))}</p><p class="err" role="alert"></p>
      <button type="button" class="btn" data-pakai>${esc(ta("pakai"))}</button><button type="button" class="btn ghost" data-lain>${esc(ta("lain"))}</button></div>`;
  layar.appendChild(d);d.showModal();detakWaktu();const gulir=d.querySelector(".lf-gulir"),pakai=d.querySelector("[data-pakai]"),salah=d.querySelector(".err");pakai.focus({preventScroll:true});
  d.onclose=()=>d.remove();d.querySelector("[data-lain]").onclick=()=>d.close();
  // semua gambar dimuat SEBELUM foto: sinyal putus nanti tidak mengganggu. Begitu siap, gambarnya diganti versi tajam.
  const mmLihat=kertasFoto()?S.kertas:80,muat=()=>{S.strukMm=kertasFoto()?S.kertas:mmStruk();return Promise.all((kertasFoto()?[S.kertas]:[80,58]).map(m=>SB.pakai(j,S.arah,m)))};let siap=muat();
  siap.then(()=>{if(!d.isConnected)return;const c=SB.rangkai({shots:[],ultah:S.ultah,jendela:jendela(),lang:S.lang,struk:{jenis:j,arah:S.arah,mm:mmLihat}},null,(w,h)=>{const k=document.createElement("canvas");k.width=Math.round(w);k.height=Math.round(h);return k});c.setAttribute("aria-hidden","true");gulir.firstElementChild.replaceWith(c)}).catch(e=>console.warn("Frame besar:",e));
  if(!mendatar&&!matchMedia("(prefers-reduced-motion:reduce)").matches){let y=0,lalu=0,henti=false;["pointerdown","wheel","keydown"].forEach(ev=>gulir.addEventListener(ev,()=>{henti=true},{passive:true}));
    setTimeout(()=>requestAnimationFrame(function geser(w){if(henti||!d.isConnected||y>=gulir.scrollHeight-gulir.clientHeight)return;y+=lalu?Math.min(50,w-lalu)*.13:0;lalu=w;gulir.scrollTop=y;requestAnimationFrame(geser)}),900)}
  pakai.onclick=async()=>{if(S.siapkanStruk)return;S.siapkanStruk=true;pakai.classList.add("g-sibuk");salah.textContent="";
    try{await siap;if(window.StrukHidup&&I.bolehHidup(S.tiketGaya,"receipt"))StrukHidup.siapkan(j,S.arah,mmLihat).catch(()=>{})}
    catch(e){console.error(e);siap=muat();siap.catch(()=>{});pakai.classList.remove("g-sibuk");salah.textContent=S.lang==="en"?"Could not load. Tap again.":"Gagal dimuat. Ketuk lagi.";return}finally{S.siapkanStruk=false}
    if(!d.isConnected)return;S.struk=j;S.layout=S.kertas==="4r"||S.kertas==="pt"?"single":S.kertas==="st"?"strip"+n:"receipt";pilihTema((S.kiosk.themes||[])[0])}}
/* Cadangan QR (pemilik 23 & 25 Des): berkas foto + tautan yang sama dikirim ke email lewat Edge Function kirim-kenangan. Alamat hanya hidup di kotak ini.
   Dialog di dalam layarnya: waktu habis = ikut hilang, tamu berikutnya tidak melihat alamat tamu sebelumnya. */
function kirimEmail(){const d=document.createElement("dialog"),E=window.EmailCepat,sah=/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;d.className="tanya-keluar kirim-email";d.setAttribute("aria-labelledby","ke-judul");
  d.innerHTML=`<form novalidate><h2 id="ke-judul">${esc(ta("emailJudul"))}</h2><p>${esc(ta("emailIsi"))}</p>
    <label>${esc(ta("emailAlamat"))}<input type="email" inputmode="email" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="254" placeholder="nama@gmail.com" aria-describedby="ke-info"></label>
    <div class="ke-bantu"></div><p id="ke-info" role="status"></p>
    <div class="baris"><button type="button" class="btn ghost" data-tutup>${esc(ta("emailTutup"))}</button><button class="btn" data-kirim>${esc(ta("emailKirim"))}</button></div></form>`;
  document.querySelector(".layar.hasil").appendChild(d);d.showModal();const inp=d.querySelector("input"),info=d.querySelector("#ke-info"),bantu=d.querySelector(".ke-bantu"),kirim=d.querySelector("[data-kirim]");
  const hidupkan=()=>{hasilSampai=Date.now()+HASIL_DETIK*1000};hidupkan();inp.focus();
  const saran=()=>{hidupkan();info.textContent="";if(!E)return;const a=E.akhiran(inp.value),x=E.tebak(inp.value);
    bantu.innerHTML=a.map(k=>`<button type="button" class="chip" data-isi="${esc(E.lengkapi(inp.value,k))}">@${esc(k)}</button>`).join("")+(x?`<button type="button" class="chip" data-isi="${esc(x)}">${esc(ta("emailTebak"))} ${esc(x)}?</button>`:"")};
  inp.oninput=saran;bantu.onclick=e=>{const b=e.target.closest("[data-isi]");if(b){inp.value=b.dataset.isi;saran();kirim.focus()}};
  d.onclose=()=>{d.remove();const b=$("ke-email");if(b)b.focus()};d.querySelector("[data-tutup]").onclick=()=>d.close();
  d.querySelector("form").onsubmit=async e=>{e.preventDefault();if(kirim.disabled)return;const email=inp.value.trim().toLowerCase();hidupkan();
    if(!sah.test(email)){info.textContent=ta("emailSalah");G.goyang(inp);inp.focus();return}
    kirim.disabled=true;kirim.classList.add("g-sibuk");info.textContent=ta("emailJalan");
    try{const h=await window.KirimEmail.kirim(S.sb,{token:S.hasil.token,email,lang:S.lang,tampil:!!(S.izin.tv||S.izin.ig)});
      info.textContent=ta({lampir:"emailLampir",ok:"emailOk",batas:"emailBatas",salah:"emailSalah",ragu:"emailRagu"}[h]||"emailGagal");
      if(h==="lampir"||h==="ok"){inp.value="";bantu.innerHTML="";Rasa.bunyi("sukses")}else if(h!=="ragu")Rasa.bunyi("galat")}
    catch(err){info.textContent=ta("emailGagal");Rasa.bunyi("galat")}
    finally{kirim.disabled=false;kirim.classList.remove("g-sibuk");hidupkan()}}}
function tanyaKeluar(){const d=document.createElement("dialog");d.className="tanya-keluar";d.setAttribute("aria-labelledby","tk-judul");
  d.innerHTML=`<h2 id="tk-judul">${esc(ta("yakin"))}</h2><p>${esc(ta("yakinIsi"))}</p><div class="baris"><button type="button" class="btn ghost" data-ya>${esc(ta("ya"))}</button><button type="button" class="btn" data-tetap autofocus>${esc(ta("tetap"))}</button></div>`;
  d.onclose=()=>d.remove();d.querySelector("[data-tetap]").onclick=()=>d.close();d.querySelector("[data-ya]").onclick=()=>{d.close();batalkan()};
  $("app").appendChild(d);d.showModal()} // di dalam #app: ikut hilang kalau layar berganti sendiri
async function ulangSemua(){catat("retake");S.sisaFoto=null;ke("kamera");await bukaKamera()}
async function ulangFoto(i){catat("retake");S.sisaFoto=bergilir()?null:[i];if(bergilir())S.giliran=i;ke("kamera");if(await bukaKamera()&&!bergilir())jalankanFoto([i])}

let antri=0;
function pratinjau(){cancelAnimationFrame(antri);antri=requestAnimationFrame(()=>{
  const pv=$("pv");if(!pv)return;const L=tataSesi();
  const wadah=WINDOWS?pv.closest(".tinjau-pratinjau"):pv.parentElement; // figure setinggi isinya: di layar besar pratinjaunya jadi kecil
  const sk=Math.min(1,(wadah.clientHeight||900)*1.6/L.h,(wadah.clientWidth||600)*1.6/L.w);
  const c=R.rangkai(opsiRangkai(sk));pv.width=c.width;pv.height=c.height;pv.getContext("2d").drawImage(c,0,0)});pratinjauHidup()}
function gambarMini(){document.querySelectorAll("[data-mini]").forEach(cv=>{const s=S.shots[Number(cv.dataset.mini)];if(!s)return;
  const w=160,h=Math.round(160*s.height/s.width);cv.width=w;cv.height=h;const x=cv.getContext("2d");
  if(S.cermin[Number(cv.dataset.mini)]){x.translate(w,0);x.scale(-1,1)}x.drawImage(s,0,0,w,h)})}
/* Struk Hidup diputar langsung di Cek Hasil (pemilik 23 Des: "yang livenya mana"). Gerak tiap foto dibaca sekali, dipakai lagi untuk video akhirnya. */
const bisaHidup=()=>!!S.motion&&!!window.StrukHidup&&I.bolehHidup(S.tiketGaya,S.layout),kelasDua=ada=>ada?" dua"+(S.arah==="h"?" datar":""):"";
const bacaKlip=()=>{const n=tataSesi().shots;return Promise.all(Array.from({length:n},async(_,i)=>{const k=S.klip[i];if(!k)return[];if(!k.K){const h=S.jendelaIsi[i];k.K=StrukHidup.ambilKlip(k.b,StrukHidup.jatah(n)).then(K=>h?SJ.tempelKlip(K,h,k.cermin):K)}const K=await k.K;if(!K.length)k.K=null;return I.samakanTerang(K)}))};
const lepasKlip=()=>S.klip.forEach(k=>{if(k&&k.K){k.K.then(K=>K.forEach(c=>{c.width=c.height=0}));k.K=null}});
const susunHidup=async(pKlip,kecil)=>{const klip=await pKlip;await document.fonts.ready.catch(()=>{});
  return StrukHidup.susun({jenis:berbingkai()?S.struk:S.layout,arah:S.arah,opsi:opsiRangkai(1),klip,cerminKlip:S.klip.map((k,i)=>!!(k&&k.cermin)&&!S.jendelaIsi[i]),slot:tataSesi(),kecil,
    klipDiSlot:!berbingkai()&&KLIP_DI_SLOT.includes(S.layout),rangkai:R.rangkai,gambarSlot:R.gambarSlot})};
let hidupNomor=0,hidupTampil=0,hidupJeda;
function pratinjauHidup(){const c=$("pvh");if(!c)return;const no=++hidupNomor;clearTimeout(hidupJeda);
  hidupJeda=setTimeout(async()=>{let v;try{v=await susunHidup(bacaKlip(),true)}catch(e){console.warn("Pratinjau Struk Hidup gagal:",e);if(c.isConnected&&!c.parentElement.classList.contains("siap"))c.parentElement.hidden=true;return}
    if(no!==hidupNomor||!c.isConnected)return v.lepas();
    hidupTampil=no;c.parentElement.classList.add("siap");const x=c.getContext("2d",{alpha:false}),mulai=performance.now(),tenang=matchMedia("(prefers-reduced-motion:reduce)").matches;let lalu=-1;
    (function putar(w){if(no!==hidupTampil||!c.isConnected)return v.lepas();requestAnimationFrame(putar);const b=Math.floor((w-mulai)*.03);if(b===lalu||tenang&&lalu!==-1)return;lalu=b;v.gambar(x,tenang?9:Math.max(0,w-mulai)/1000%v.lama)})(mulai)},500)}
// Terang otomatis: sakelar pemilik (Pemilik Booth), lalu sakelar tamu di layar foto (S.terang). Foto asli di S.shots tidak pernah ditimpa.
const bolehTerang=()=>st().auto_bright!==false,terangNyala=()=>bolehTerang()&&S.terang!==false;
const opsiRangkai=sk=>({layout:S.layout,shots:S.shots,cerah:terangNyala(),config:S.tema&&S.tema.config,overlay:S.overlay,logo,
  atur:Object.assign({},S.atur,{filter:filterAktif(),rapi:false}),mirror:S.shots.map((_,i)=>!!S.cermin[i]),muka:S.muka,jendela:jendela(),teks:S.teks,tanggal:S.tglFoto,stiker:bisaStiker()?S.stiker:[],ultah:S.ultah,lang:S.lang,skala:sk,
  struk:{jenis:S.struk,benih:S.sesi,arah:S.arah,mm:S.strukMm},kolamUrl:kertasFoto()&&S.tokenSesi?urlQr():new URL("../kolam/",location.href).href}); // kertas foto: "Fotonya di QR ini", jadi QR-nya membuka kenangan mereka

// Foto & video baru ke R2 (booth/r2.js). Satu sesi selalu satu tempat: kalau foto gagal ke R2, sesi itu memakai
// Supabase Storage seperti dulu; kalau foto sudah di R2, video wajib ikut R2 (gagal = video dilewati, foto tetap jadi).
async function unggah(path,blob,tipe){
  if(S.tempat!=="storage"&&window.BoothR2&&CFG.r2!==false){
    try{const {data}=await S.sb.auth.getSession();await BoothR2.unggah(CFG,data.session.access_token,path,blob);S.tempat="r2";return "r2"}
    catch(e){if(S.tempat==="r2")throw e;console.warn("R2 gagal, pakai Supabase Storage:",e);S.tempat="storage"}
  }
  const {error}=await S.sb.storage.from("booth").upload(path,blob,{contentType:tipe,upsert:false,cacheControl:"3600"});
  if(error&&!/exists|duplicate|409/i.test(error.message||String(error.statusCode||"")))throw error;
  const detik=((st().retention_days||14)+1)*86400;
  const r=await S.sb.storage.from("booth").createSignedUrl(path,detik);if(r.error)throw r.error;
  const sig=I.tandaTangan(r.data.signedUrl);if(!sig)throw new Error("Tanda tangan URL tidak terbaca");return sig;
}
/* Video kenangan = Struk Hidup 9:16 (booth/struk-hidup.js): cetakan apa pun tampil utuh, siap jadi Story/Reels.
   Gagal/tidak didukung -> null (klip mentah dipakai). */
const KLIP_DI_SLOT=["single","strip2","strip3","strip4","grid4","receipt"]; // gaya lain punya tulisan di atas fotonya
async function buatStory(maju){
  if(!bisaHidup())return null; // paket tanpa Struk Hidup: klip biasa
  const pKlip=bacaKlip(); // diputar langsung dari ketukan Simpan: iOS mengizinkan
  try{const v=await susunHidup(pKlip);
    const b=await StrukHidup.rekam(v,maju);v.lepas();return b&&b.size>1000?b:null}
  catch(e){console.warn("Struk Hidup gagal, pakai klip mentah:",e);return null}
}
/* GIF di halaman QR (booth/gif.js): foto bergiliran pindah kotak; satu foto memakai klip geraknya, maju lalu mundur. */
const gifAktif=()=>!!window.BoothGif&&st().gif_enabled!==false;
async function titipGif(foto,ops,pKlip){
  const n=Math.min(tataSesi().shots,S.shots.length),dasar=Object.assign({},ops,{penuh:false,ringan:true});
  if(n>1){const putar=(v,k)=>Array.isArray(v)?Array.from({length:n},(_,i)=>v[(i+k)%n]):v;
    return BoothGif.titip(foto,k=>R.rangkai(Object.assign({},dasar,{shots:putar(S.shots,k),mirror:putar(ops.mirror,k),muka:putar(ops.muka,k)})),n,BoothGif.JEDA_FOTO,10e6)}
  const K=pKlip&&(await pKlip.catch(()=>[]))[0]||[],m=Math.min(8,K.length);if(m<4)return foto; // tanpa klip gerak: tidak ada yang bisa digerakkan
  const jarak=K.length>=16?2:1,awal=K.length-1-(m-1)*jarak;
  return BoothGif.titip(foto,k=>R.rangkai(Object.assign({},dasar,{shots:[K[awal+k*jarak]],mirror:[!!(S.klip[0]&&S.klip[0].cermin)&&!S.jendelaIsi[0]]})),m,BoothGif.JEDA_KLIP,10e6)}
async function simpan(){
  if(!S.tokenSesi)S.tokenSesi=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join(""); // alamat QR sudah pasti sebelum foto dirangkai
  const pKlipGif=gifAktif()&&S.motion&&window.StrukHidup&&tataSesi().shots===1?bacaKlip():null; // sama seperti buatStory: langsung dari ketukan
  const pBingkai=buatStory(p=>{const e=$("prog"),m=$("mesin");if(m){m.style.setProperty("--p",Math.max(18,Math.round(p*100)));m.classList.toggle("utuh",p>=1)}if(e)e.textContent=(S.lang==="en"?"Making your video ":"Membuat video kalian ")+Math.round(p*100)+"%"}); // mulai sebelum await pertama (gestur ketuk)
  const pv=$("pv");if(pv&&S.screen==="hias"&&S.stiker.length&&pv.width){const L=tataSesi(),x=pv.getContext("2d");x.setTransform(pv.width/L.w,0,0,pv.height/L.h,0,0);BoothStiker.gambar(x,L,S.stiker)}ke("proses");
  if(pv&&pv.width){pv.removeAttribute("id");$("mesin").classList.add("isi");$("mesin").lastElementChild.replaceChildren(pv)} // struk tamu sendiri yang keluar dari mesin
  try{
    await document.fonts.ready.catch(()=>{});
    const bingkai=await pBingkai; // selesai dulu sebelum foto dirangkai supaya frame video tidak tersendat
    const ops=Object.assign(opsiRangkai(berbingkai()?1:SB.skalaTajam(tataSesi(),S.shots,1)),{penuh:true}),cv=R.rangkai(ops);S.cv=cv;let foto=await R.keJpeg(cv,0.95);if(foto.size>10e6)foto=await R.keJpeg(cv,0.88); // batas server 10 MB
    foto=await BoothPratinjau.titip(foto,cv,tataSesi(),10e6,berbingkai()&&((x,s,i)=>R.gambarSlot(x,ops,{filter:(ops.atur&&ops.atur.filter)||"none"},s,i,1.5))); // gambar kecil untuk isi email
    if(gifAktif())foto=await titipGif(foto,ops,pKlipGif);
    S.fotoUrl=URL.createObjectURL(foto);S.videoUrl=bingkai?URL.createObjectURL(bingkai):null;lepasKlip();
    const klip=S.motion?bingkai||(kertasFoto()||jendela()?null:S.motion):null;if(S.motion&&!klip){S.motion=null;S.motionTidak=true} // klip mentah tidak cocok dengan lubang foto bingkai 4R/strip di halaman kenangan
    kirimFoto({foto,klip,bingkai:!!bingkai,tipe:klip&&(bingkai?I.mimeDasar(bingkai.type):S.motionMime),cermin:!!S.motionCermin&&!bingkai}); // cermin sudah dibakar di bingkai
    ke("hasil");G.stempel();Rasa.rasa("sukses");
  }catch(e){S.galat=pesanGalat(e);S.ulangi=()=>simpan();ke("galat")}
}
/* Foto dikirim di belakang layar hasil (pemilik 25 Des: mutu tidak dibatasi, jadi tamu yang tidak boleh menunggu). QR & email terbuka setelah server menyimpannya.
   Tiga kali coba, lalu tombol "Kirim lagi"; layar tidak bisa ditutup selama masih mengirim. */
function kirimFoto(k){const sesi=S.sesi;S.kiriman=k;S.kirim="jalan";segarkanKirim();
  return S.janjiKirim=(async()=>{for(let i=0;;i++){
    try{const hasil=await kirimSekali(k,i>1);if(S.sesi!==sesi)return false;S.hasil=hasil;S.kiriman=null;S.kirim="jadi";break}
    catch(e){console.warn("Kirim foto gagal:",e);if(S.sesi!==sesi)return false;if(i>1){k.ulang=true;S.kirim="gagal";break}await tunda(2000*(i+1))}}
    hasilSampai=Date.now()+(S.hasil?HASIL_DETIK:180)*1000;segarkanKirim();return !!S.hasil})()}
async function kirimSekali(k,akhir){
  const dasar=S.user.id+"/"+S.sesi+"/";
  if(!k.sig){S.tempat=null;k.sig=await unggah(dasar+"photo.jpg",k.foto,"image/jpeg")}
  if(k.klip&&!k.klipSig){const p=dasar+"motion."+I.ekstensi(k.tipe);
    try{k.klipSig=await unggah(p,k.klip,k.tipe);k.klipPath=p}
    catch(e){if(!akhir||k.bingkai&&!k.ulang)throw e;k.klip=null;S.motion=null;S.motionTidak=true;S.videoUrl=null;const v=document.querySelector(".hidup-bingkai");if(v)v.remove()}} // Struk Hidup dibayar: videonya baru dilewati setelah "Kirim lagi" pun gagal
  const hasil=await rpc("booth_finish",{p:{token:S.tokenSesi,session:S.sesi,photo_path:dasar+"photo.jpg",photo_sig:k.sig,motion_path:k.klipPath||null,motion_sig:k.klipSig||null,
    shots:berbingkai()&&S.kertas!=="st"?1:S.shots.length,mirror:!!(k.klipPath&&k.cermin),bytes:k.foto.size+(k.klipPath?k.klip.size:0)}}); // server menghitung struk sebagai 1 hasil walau berisi 2-4 foto; mirror = cara memutar video gerak; bytes dipakai bila R2
  // Izin TV/IG dipilih di layar persetujuan. Gagal tersimpan = dianggap tidak mengizinkan.
  if(S.izin.tv||S.izin.ig)try{await rpc("booth_izin",{p_session:S.sesi,p_tv:S.izin.tv,p_ig:S.izin.ig})}catch(e){console.error(e);S.izin={tv:false,ig:false}}
  return hasil}
const buatQr=()=>{const q=window.qrcode(0,"L");q.addData(urlQr());q.make();return q};
function segarkanKirim(){const el=$("qr");if(!el||S.screen!=="hasil")return;const jadi=!!S.hasil,gagal=S.kirim==="gagal",layar=el.closest(".hasil-qr");
  layar.classList.toggle("menyusul",!jadi);$("selesai").disabled=S.kirim==="jalan";if($("ke-email"))$("ke-email").disabled=!jadi;
  el.classList.toggle("tunggu",!jadi);
  if(jadi){el.innerHTML=QrTema.svg(buatQr(),berbingkai()?S.struk:"");$("berlaku").textContent=t("berlaku",{tgl:I.tglWita(new Date(S.hasil.expires_at),S.lang)});$("qr-info").textContent=ta("qrJadi")}
  else{el.innerHTML=`${gagal?"":'<span class="qr-koi" aria-hidden="true"><img src="../assets/logo.png" alt=""></span>'}<p>${esc(ta(gagal?"qrGagal":"qrJalan"))}</p>${gagal?`<button type="button" class="btn" id="kirim-lagi">${esc(ta("qrLagi"))}</button>`:""}`;$("qr-info").textContent=ta(gagal?"qrGagal":"qrJalan");
    if(gagal)$("kirim-lagi").onclick=kirimLagi}}
const kirimLagi=()=>{if(S.kirim==="gagal"&&S.kiriman)kirimFoto(S.kiriman)};
addEventListener("online",kirimLagi);
const urlQr=()=>{const u=new URL(CFG.memoriUrl||new URL("m/",location.href).href);if(S.lang==="en")u.searchParams.set("lang","en");if(S.izin.tv||S.izin.ig)u.searchParams.set("tampil","1");return I.urlMemori(u.href,S.tokenSesi)};

/* Struk ke printer thermal Bluetooth (cetak.js), QR kenangan ikut tercetak di bawahnya.
   Tanpa Bluetooth di browser: gambar struk diunduh untuk dicetak lewat aplikasi printer. */
// Satu printer untuk beberapa iPad (pemilik 25 Des 2026): kru memilih "Lewat Meja cetak" di Menu kru, iPad mengirim ke antrean, /booth/meja/ yang mencetak.
const cetakLewat=()=>{try{return localStorage.getItem("booth.cetakLewat")||""}catch(e){return ""}},antreAktif=()=>cetakLewat()==="antre"&&Date.now()>antreMati;
let antreMati=0; // pemilik mematikan antrean ("Cetak foto booth"): 10 menit mencetak langsung dari iPad, lalu antrean dicoba lagi
// Printer yang terpasang di Windows (USB atau driver). Browser tanpa Bluetooth di Windows otomatis memakai jalur ini.
const lewatDriver=()=>WINDOWS&&!antreAktif()&&(cetakLewat()==="driver"||!BoothCetak.didukung()),lewatKini=()=>antreAktif()?"antre":lewatDriver()?"driver":"";
async function cetakAntrean(q){const b=$("cetak"),info=$("cetak-info"),C=window.BoothCetak,sesi=S.sesi,tiket=S.tiketCetak;hasilSampai=Date.now()+HASIL_DETIK*1000;
  if(S.mencetak)return;S.mencetak=true;b.disabled=true;info.textContent=ta(S.hasil?"antreKirim":"antreFoto");let r=null;
  try{if(!S.hasil&&!await S.janjiKirim)throw new Error("foto belum terkirim");if(info.isConnected)info.textContent=ta("antreKirim"); // server hanya menerima cetakan dari sesi yang fotonya sudah tersimpan
    let g={mm:102,tinggi:null,bit:null}; // 4R: Meja cetak mengambil foto aslinya dari penyimpanan
    if(S.layout==="receipt"){const qr=new Image();qr.src="data:image/svg+xml,"+encodeURIComponent(q.createSvgTag({cellSize:6,margin:2}));await qr.decode().catch(()=>{});
      g=await C.untukAntre(kanvasCetak(),qr,th("struk"))}
    // Kirim ulang aman: server mengenali sesi/tiket yang sama dan tidak membuat tugas kedua.
    for(let i=0;!r;i++)try{r=await rpc("booth_antre_kirim",{p_device:S.device,p_sesi:sesi,p_tiket:tiket,p_mm:g.mm,p_tinggi:g.tinggi,p_bit:g.bit})}catch(e){if(i>1||!/fetch|network|load failed|abort|timeout/i.test(String(e&&e.message)))throw e;await new Promise(ok=>setTimeout(ok,1500))}
  }catch(e){C.log("antrean gagal",e);if(/Antrean cetak sedang dimatikan/.test(String(e&&e.message)))antreMati=Date.now()+6e5;if(info.isConnected)info.textContent=ta("antreGagal")}
  S.mencetak=false;if(!b.isConnected||S.sesi!==sesi)return;b.disabled=false;hasilSampai=Date.now()+HASIL_DETIK*1000;
  if(!r)return;
  S.tercetak=true;S.sisaCetak=0;S.tiketCetak=null;S.antre=r.id;if(cetakSini())b.textContent=ta("tc");else b.hidden=true; // tanpa tambahan berbayar tidak ada yang bisa dicetak lagi
  let lama="";
  for(;;){let kata=r.status==="selesai"?ta("antreJadi"):r.status==="batal"?ta("antreBatal"):r.status==="diambil"?ta("antreJalan"):r.status==="cek"||!r.meja?ta("antreSiap"):ta("antreTunggu")(r.di_depan);
    if(r.printer&&(r.status==="diambil"||r.status==="selesai"))kata+=" "+ta("antrePrinter")(r.printer);
    if(kata!==lama){lama=kata;info.innerHTML=`<span class="antre-nomor"><small>${esc(ta("antreNomor"))}</small> <b>${esc(r.nomor)}</b></span> ${esc(kata)}`}
    if(r.status==="selesai"||r.status==="batal")return;
    await new Promise(ok=>setTimeout(ok,3000));if(!info.isConnected||S.antre!==r.id)return;
    try{r=await rpc("booth_antre_status",{p_device:S.device,p_id:r.id})}catch(e){}}
}
async function cetakStruk(q){
  if(antreAktif())return cetakAntrean(q);
  const b=$("cetak"),info=$("cetak-info"),C=window.BoothCetak;hasilSampai=Date.now()+HASIL_DETIK*1000;
  if(S.mencetak)return;S.mencetak=true;if(b)b.disabled=true; // ketuk dua kali / cetak otomatis + ketuk = satu cetakan
  const driver=lewatDriver();if(!driver&&C.didukung())C.mulai(); // pilih/sambung printer SEKARANG, sebelum await (Bluefy menolak requestDevice setelah menunggu)
  C.log("cetak struk diketuk",driver?"windows":C.didukung()?"bluetooth":"gambar");
  const qr=new Image();qr.src="data:image/svg+xml,"+encodeURIComponent(q.createSvgTag({cellSize:6,margin:2}));
  await qr.decode().catch(()=>{});
  b.disabled=true;info.textContent=t("cetakJalan");
  // Animasi: struk keluar dari printer baris demi baris, selama perkiraan waktu kirim BLE (±4,5 KB/dtk). Hanya tampilan: cetak tidak menunggu animasi.
  const n=S.sisaCetak||cetakAtur().salinan,bingkai=$("hfoto"),kv=kanvasCetak(),bait=C.lebar()/8*(kv.height*C.lebar()/kv.width+300)*Math.max(1,n);
  const animasi=on=>{if(!bingkai)return;const img=$("hf");if(on){bingkai.classList.remove("tercetak");bingkai.style.setProperty("--durasi",Math.max(6,Math.round(bait/4500))+"s");bingkai.classList.add("mencetak")}
    else if(bingkai.classList.contains("mencetak")){
      // Sisa animasi dipercepat jadi ±0,45 dtk. (Mengubah animation-duration saja membuat gambar melompat ke akhir.)
      const a=img&&img.getAnimations?img.getAnimations()[0]:null,akhir=()=>{bingkai.classList.remove("mencetak");bingkai.classList.add("tercetak")};
      if(a&&a.playState==="running"){const sisa=a.effect.getComputedTiming().duration-a.currentTime;a.updatePlaybackRate(Math.max(1,sisa/450));a.finished.then(akhir,akhir)}else akhir()}};
  let tuntas=false;
  try{
    if(driver){animasi(true);await C.cetakDriver(kv,qr,th("struk"),n);info.textContent=ta("cetakDriver");tuntas=true}
    else if(C.didukung()){animasi(true);await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))); // animasi tampil dulu, olah gambar berat sesudahnya
      await C.cetak(kv,qr,th("struk"),n);info.textContent=t("cetakOk");tuntas=true}
    else{ // iPad Safari / tanpa Bluetooth: gambar struk hitam-putih (dithering sama dengan printer) -> Bagikan -> app printer / AirPrint
      const cara=await C.bagikan(await C.gambarStruk(kanvasCetak(),qr,th("struk")),"struk-tjapduakoi.png");
      info.textContent=cara==="batal"?"":t(cara==="bagikan"?"cetakBagikan":"cetakTanpaBt");tuntas=cara!=="batal"}
    C.log("cetak struk selesai")
  }catch(e){C.log("cetak struk gagal",e);info.textContent=String(e&&e.message||e)} // pesan BLE jelas (printer klasik/SPP tidak terjangkau Web Bluetooth)
  finally{S.mencetak=false;if(b)b.disabled=false;animasi(false);
    if(tuntas){S.tercetak=true;S.sisaCetak=0;if(b&&cetakSini()){b.textContent=ta("tc");info.textContent=ta("tcOk")}} // gagal di tengah: lembar yang sudah dibayar tetap bisa dicetak lagi
    hasilSampai=Date.now()+HASIL_DETIK*1000}
}
/* Dialog di layar hasil: pilih jumlah, lalu QRIS. Kasir menerima di tab Booth seperti tiket biasa; begitu diterima iPad langsung mencetak. */
function tambahCetak(q){const p=cetakSini(),b=$("cetak")||$("cetak-foto"),info=$("cetak-info");if(!p||document.querySelector(".tambah-cetak"))return;
  const d=document.createElement("dialog");d.className="tanya-keluar tambah-cetak";d.setAttribute("aria-labelledby","tc-judul");const sekali=sekaliBayar(p);let n=1,tiket=null,jam=null,sibuk=false;
  const sabar=()=>{hasilSampai=Date.now()+HASIL_DETIK*1000};sabar();
  d.innerHTML=`<h2 id="tc-judul">${esc(ta("tcTanya"))}</h2><p>${esc(ta(sekali?"tcSekali":"tcIsi")(rupiah(p.price)))}</p>
    <div class="tc-jumlah"><button type="button" id="tc-kurang" aria-label="${esc(ta("tcKurang"))}">−</button><output id="tc-n" aria-live="polite">1</output><button type="button" id="tc-tambah" aria-label="${esc(ta("tcTambah"))}">+</button></div>
    <p class="tc-info" role="status"></p><div class="baris"><button type="button" class="btn ghost" data-tutup>${esc(ta("tcNanti"))}</button><button type="button" class="btn" id="tc-bayar"></button></div>`;
  const kata=x=>{d.querySelector(".tc-info").textContent=x},tulis=()=>{d.querySelector("#tc-n").textContent=n;d.querySelector("#tc-kurang").disabled=n<2;d.querySelector("#tc-tambah").disabled=n>=MAKS_CETAK;d.querySelector("#tc-bayar").textContent=ta("tcBayar")(rupiah(sekali?p.price:n*p.price));sabar()};
  d.querySelector("#tc-kurang").onclick=()=>{n=Math.max(1,n-1);tulis()};d.querySelector("#tc-tambah").onclick=()=>{n=Math.min(MAKS_CETAK,n+1);tulis()};d.querySelector("[data-tutup]").onclick=()=>d.close();
  d.onclose=()=>{clearTimeout(jam);if(tiket)rpc("booth_kiosk_qris_cancel",{p_device:S.device,p_id:tiket.id}).catch(()=>{});tiket=null;d.remove()};
  const pantau=sejak=>{jam=setTimeout(async()=>{if(!tiket)return;if(Date.now()-sejak>5*60e3)return d.close(); // tamu pergi: layar kembali ke hitungan biasa
    try{const r=await rpc("booth_kiosk_qris_status",{p_device:S.device,p_id:tiket.id});if(!tiket)return;
      if(r.status==="dipakai"){S.sisaCetak=n;S.tiketCetak=tiket.id;tiket=null;d.close();Rasa.rasa("sukses");b.textContent=ta("tcCetak")(n);info.textContent=ta("tcLunas");sabar();if(b.id==="cetak"&&(antreAktif()||lewatDriver()||BoothCetak.tersambung()))cetakStruk(q);return}
      if(r.status==="ditolak"){tiket=null;d.close();info.textContent=ta("tcTolak");return}}catch(e){} // sinyal putus: coba lagi
    sabar();pantau(sejak)},3000)};
  d.querySelector("#tc-bayar").onclick=async()=>{if(sibuk)return;sibuk=true;d.querySelector("#tc-bayar").disabled=true;sabar();
    try{const r=await rpc("booth_kiosk_qris",{p_device:S.device,p_variant:p.id,p_cetak:n});
      if(!d.isConnected){rpc("booth_kiosk_qris_cancel",{p_device:S.device,p_id:r.id}).catch(()=>{});return}
      tiket=r;d.classList.add("bayar");
      d.innerHTML=`<img class="qris-gambar" src="aset/qris.png" alt="QRIS Toko Teh Tjap Dua Koi" width="784" height="785"><div><h2 id="tc-judul">${esc(ta("tcBayar")(rupiah(r.amount)))}</h2><p>${esc(t("qrisIsi"))}</p>
        <p class="kode-qris" aria-label="${esc(t("qrisKode"))} ${esc(r.code.split("").join(" "))}">${esc(r.code)}</p><p class="qris-tunggu"><span class="denyut" aria-hidden="true"></span><span class="small" role="status">${esc(t("qrisTunggu"))}</span></p>
        <button type="button" class="btn ghost" data-tutup>${esc(t("batal"))}</button></div>`;
      d.querySelector("[data-tutup]").onclick=()=>d.close();pantau(Date.now())}
    catch(e){sibuk=false;d.querySelector("#tc-bayar").disabled=false;kata(ta("tcGagal"))}};
  document.querySelector(".layar.hasil").appendChild(d);tulis();d.showModal()}
/* Bayar QRIS langsung di iPad: tiket "menunggu" dibuat server, pelanggan bayar lalu menunjukkan kode ke kasir.
   Kasir menerima di /booth/kasir/; layar ini memantau tiap 3 dtk dan lanjut sendiri. Batas 15 menit. */
const rupiah=n=>"Rp"+Math.round(Number(n)||0).toLocaleString("id-ID");
let qrisDetak=null;
async function mulaiQris(produk){if(S.sibuk)return;S.sibuk=true;
  try{const r=await rpc("booth_kiosk_qris",{p_device:S.device,p_variant:produk});S.qris={id:r.id,code:r.code,amount:r.amount,name:r.name,sejak:Date.now()};ke("qris");pantauQris()}
  catch(e){if(tertahan(e))return panggilKru(()=>mulaiQris(produk));S.tiketGalat=pesanGalat(e);ke("tiket")}finally{S.sibuk=false}}
function pantauQris(){clearTimeout(qrisDetak);
  qrisDetak=setTimeout(async()=>{const q=S.qris;if(!q||S.screen!=="qris")return;
    if(Date.now()-q.sejak>15*60e3)return batalQris();
    try{const r=await rpc("booth_kiosk_qris_status",{p_device:S.device,p_id:q.id});
      if(r.status==="siap"){G.stempel();Rasa.rasa("sukses");S.qris=null;S.tiket=r.code;isiTiket(r.layouts||["receipt"]);S.tiketGalat="";S.ultah=null;S.voucher=false;mulaiFrame();return}
      if(r.status==="ditolak"){S.qris=null;S.tiketGalat=t("qrisDitolak")+(r.note?" ("+r.note+")":"");ke("tiket");return}}
    catch(e){} // sinyal putus: coba lagi
    diamSejak=Date.now();pantauQris()},3000)}
async function batalQris(){clearTimeout(qrisDetak);const q=S.qris;S.qris=null;
  if(q)rpc("booth_kiosk_qris_cancel",{p_device:S.device,p_id:q.id}).catch(()=>{});ke("tiket")}
const lupaSesi=id=>{try{if(sessionStorage.getItem("booth.sesi")===id)sessionStorage.removeItem("booth.sesi")}catch(e){}};
function bersihkan(){K.tutup();if(bingkaiKini){bingkaiKini.berhenti();bingkaiKini=null}if(SJ)SJ.lepas();if(S.fotoUrl)URL.revokeObjectURL(S.fotoUrl);if(S.videoUrl)URL.revokeObjectURL(S.videoUrl);lepasKlip();if(S.hasil)lupaSesi(S.sesi);
  document.querySelectorAll("[data-booth-bagikan]").forEach(x=>x.querySelector("button").click()); // struk tamu sebelumnya tidak boleh tertinggal
  Object.assign(S,{layout:null,tema:null,overlay:null,sesi:null,terang:null,shots:[],klip:[],motion:null,motionMime:null,motionTidak:false,
    hadap:"user",lebar:null,giliran:0,muka:[],cermin:[],motionCermin:false,sisaFoto:null,struk:"kop2",arah:"v",strukMm:80,kertas:"struk",stiker:[],batas:{},terpilih:false,lihat:null,kelompok:"",calon:[],
    atur:{filter:null,brightness:1,contrast:1,saturation:1,lensa:null,gelap:0},teks:"",tglFoto:false,setuju:false,izin:{tv:false,ig:false},produk:null,jepret:null,ukuran:null,flash:null,tercetak:false,sisaCetak:0,tiketCetak:null,antre:null,sesiUntuk:null,hasil:null,fotoUrl:null,videoUrl:null,tambah:false,mauJendela:false,jendelaPilih:SJAWAL(),jendelaIsi:[],ulangi:null,galat:"",
    tiket:null,tiketGaya:null,voucher:false,ultah:null,kembar:false,tiketGalat:"",cv:null,qris:null,tokenSesi:null,kirim:null,kiriman:null,janjiKirim:null});
  window.BOOTH_MM_TIKET=null;S.lang="id";document.documentElement.lang="id"}
// Catatan sesi baru dihapus setelah server menjawab: saat halaman dimuat ulang permintaan ini bisa terputus, mulai() mengulanginya.
function batalkan(){const id=S.sesi;if(id&&!S.hasil)rpc("booth_session_abandon",{p_session:id}).then(()=>lupaSesi(id),()=>{});bersihkan();ke("sambut");if(IZ.r)cekIzin()}
function selesaikan(){if(S.kirim==="jalan")return;
  if(!S.hasil){if(!S.tercetak)return batalkan();lupaSesi(S.sesi)} // struk sudah keluar: tiketnya tidak dikembalikan
  bersihkan();ke("sambut");if(IZ.r)cekIzin()}

/* ---------- Batas waktu diam ---------- */
const LAYAR_DIAM=new Set(["setuju","tiket","voucher","produk","bentuk","arah","jepret","struk","kamera","pilih","tinjau","hias","galat"]);
["pointerdown","keydown","input"].forEach(ev=>document.addEventListener(ev,()=>{diamSejak=Date.now()},{passive:true,capture:true}));
setInterval(()=>{
  if(S.screen==="hasil"&&(S.mencetak||S.kirim==="jalan"))hasilSampai=Math.max(hasilSampai,Date.now()+HASIL_DETIK*1000); // jangan tutup saat printer masih jalan
  if(S.screen==="hasil"){const sisa=Math.max(0,Math.round((hasilSampai-Date.now())/1000));const e=$("sisa");if(e)e.textContent=S.kirim==="jalan"?"":"("+sisa+")";
    if(sisa<=0)selesaikan();return}
  if(S.screen==="qris"){const e=$("qris-sisa");if(e)e.textContent=t("qrisSisa",{w:sisaQris()})}
  detakWaktu();if(!LAYAR_DIAM.has(S.screen)||S.jalan||berwaktu())return; // layar berwaktu: habis = lanjut, bukan batal
  if(Date.now()-diamSejak>Math.max(st().idle_seconds||90,["pilih","tinjau","hias"].includes(S.screen)?240:0)*1000)batalkan(); // cek hasil: lebih sabar, fotonya sudah jadi
},1000);
/* iPad booth jarang ditutup, jadi bisa berhari-hari memakai halaman lama. Saat sepi, versi booth.js di server dibandingkan;
   berbeda = muat ulang. Sekali per versi supaya tidak berputar kalau cache server belum segar. */
const versiJs=s=>(s.match(/booth\.js\?v=(\d+)/)||[])[1],VERSI=versiJs([...document.scripts].map(s=>s.src).join(" "));
const bolehSegar=()=>["sambut","tunggu","izin","rawat"].includes(S.screen)&&!S.sibuk&&!IZ.lanjut;
async function cekVersi(){if(!bolehSegar())return;
  try{const r=await fetch("./",{cache:"no-store"});if(!r.ok)return;const v=versiJs(await r.text());
    if(!v||v===VERSI||sessionStorage.getItem("booth.versi")===v||!bolehSegar())return;
    sessionStorage.setItem("booth.versi",v);location.reload()}catch(e){}} // tanpa sinyal: coba lagi nanti
setInterval(cekVersi,5*60e3);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")cekVersi()});
// Layar tetap menyala (Safari 16.4+); dicoba ulang saat tab kembali tampil.
async function jagaLayar(){try{if(navigator.wakeLock)await navigator.wakeLock.request("screen")}catch(e){}}
document.addEventListener("visibilitychange",()=>{aturCermin();if(document.visibilityState==="visible")jagaLayar();else if(S.screen==="kamera"&&!S.jalan)batalkan();
  if(document.visibilityState==="visible"&&S.screen==="kamera"&&S.jalan){S.kameraPutus=true;bukaKamera()}}); // kembali di tengah hitungan: gambar disegarkan, hitungan diulang

/* Laptop Windows: tombol papan ketik dan klik kanan tidak boleh membawa tamu keluar dari booth. F11 (layar penuh) dan salin/tempel tetap jalan.
   Alt+F4, Ctrl+W, dan tombol Windows tidak bisa dicegah halaman web: papan ketiknya dijauhkan dari tamu (panduan pasang). */
if(WINDOWS){document.documentElement.classList.add("windows");const tamu=()=>!["masuk","tunggu","izin","staf","galat"].includes(S.screen);
  addEventListener("contextmenu",e=>{if(tamu()&&!(e.target.closest&&e.target.closest("input,textarea")))e.preventDefault()});
  addEventListener("keydown",e=>{const k=(e.key||"").toLowerCase();
    if(tamu()&&(/^f([1-9]|10|12)$|^browser/.test(k)||e.ctrlKey&&!e.altKey&&!["a","c","v","x","z","control"].includes(k)||e.altKey&&!e.ctrlKey&&/^(arrow|home)/.test(k)))e.preventDefault()},true);
  addEventListener("wheel",e=>{if(e.ctrlKey)return e.preventDefault();const r=e.target.closest&&e.target.closest("#rel");if(r&&!e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX))r.scrollLeft+=e.deltaY},{passive:false})}

/* ---------- Mulai ---------- */
async function mulai(){
  if(!CFG.supabaseUrl||!CFG.supabaseKey){$("app").innerHTML=`<div class="panel-staf"><h1>Belum dipasang</h1><p class="muted">Isi booth/config.js.</p></div>`;return}
  S.device=deviceId();
  S.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"booth.auth",detectSessionInUrl:false},...(window.Gerak&&Gerak.fetchBatas?{global:{fetch:((biasa,lama)=>(u,o)=>(String(u).includes("/kirim-kenangan")?lama:biasa)(u,o))(Gerak.fetchBatas(20000),Gerak.fetchBatas(85000))}}:{})}); // email membawa berkas foto: diberi waktu lebih lama
  logo=await R.muatGambar("../assets/logo.png").catch(()=>null);
  jagaLayar();
  const {data}=await S.sb.auth.getSession();
  if(MG&&MG.hasil){const b=MG.hasil.bawa||{};
    try{S.user=await MG.masukkanBersama(S.sb);IZ.nama=b.alat||"";await segarkan()}catch(e){S.galat=pesanGalat(e);await S.sb.auth.signOut({scope:"local"}).catch(()=>{});S.user=null;ke("masuk")}return}
  if(!data||!data.session){ke("masuk");return}
  S.user=data.session.user;
  // Halaman dimuat ulang di tengah sesi: lepas tiketnya sekarang, tidak menunggu 30 menit.
  let lama=null;try{lama=sessionStorage.getItem("booth.sesi");sessionStorage.removeItem("booth.sesi")}catch(e){}
  if(lama)rpc("booth_session_abandon",{p_session:lama}).catch(()=>{}); // sesi yang sudah selesai tidak berubah
  try{await segarkan()}catch(e){S.galat=pesanGalat(e);if(/JWT|session|Auth|bukan akun kru/i.test(S.galat)){ke("masuk")}else{S.ulangi=()=>segarkan();ke("galat")}}
}
window.BoothApp={S,buatStory,tata:tataSesi,opsi:opsiRangkai};// untuk uji
mulai();
})();

