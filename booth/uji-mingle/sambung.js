/* Uji mingle · sambungan langsung dua alat (WebRTC). iPhone = pemotret (memimpin), iPad = layar tamu (mengikuti).
   Saluran siaran Supabase hanya dipakai untuk saling menemukan; gambar dan foto lewat langsung antar alat, tidak ada yang disimpan di server.
   Kunci ruang 128 bit ada di belakang tanda # pada QR, jadi tidak terkirim sebagai alamat halaman. */
(function(g){
"use strict";
const POTONG=16384,MAKS=25e6,DETAK=1000,BATAS=3500;
const kunciSah=k=>/^[0-9a-f]{32}$/.test(String(k||""));
const acak=n=>[...g.crypto.getRandomValues(new Uint8Array(n))].map(b=>b.toString(16).padStart(2,"0")).join("");
const median=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),t=b.length>>1;return b.length%2?b[t]:(b[t-1]+b[t])/2};

/* Selisih jam dua alat, dari pesan bolak-balik tercepat. Yang lambat diabaikan, tapi patokannya pelan-pelan dilonggarkan. */
function buatJam(){let cepat=Infinity,beda=0,akhir=null;return{
  catat(t0,lawan,t2){const r=t2-t0;if(!(r>=0)||!Number.isFinite(lawan))return;akhir=r;if(r<=cepat){cepat=r;beda=lawan-(t0+t2)/2}else cepat+=.5},
  keSini:t=>t-beda,get siap(){return cepat<Infinity},get bolakBalik(){return akhir}}}

/* Ukur telat: pasangkan tiap kedip (jam pengirim, sudah diubah ke jam sini) dengan perubahan warna pertama yang terlihat sesudahnya. */
function cocokkan(kedip,lihat){const o=[];for(let i=0;i<kedip.length;i++){const k=kedip[i],sampai=i+1<kedip.length?kedip[i+1].t+400:k.t+1500;
  const l=lihat.find(x=>x.putih===k.putih&&x.t>=k.t-20&&x.t<sampai);if(l)o.push(Math.max(0,l.t-k.t))}return o}

/* Pilihan lebar kamera. Angka 0,5x hanya kalau kameranya memang bisa: lewat zoom di bawah 1, atau kamera ultra lebar terpisah (iPhone).
   Selain itu yang terlebar disebut "Lebar" tanpa angka. null = kamera tidak bisa diatur. */
const cariUltra=(kamera,arah)=>kamera.find(k=>/ultra/i.test(k.label)&&/front|depan/i.test(k.label)===(arah==="user"))||null;
function lensa(z,ultra){
  if(z&&z.min<1&&z.max>z.min)return{cara:"zoom",lebar:z.min,standar:Math.min(1,z.max),angka:true};
  if(ultra)return{cara:"alat",lebar:.5,standar:1,angka:true};
  if(z&&z.max>z.min)return{cara:"zoom",lebar:z.min,standar:Math.min(z.max,z.min*1.5),angka:false};
  return null}

function bacaJalur(r){const cari=id=>r.find(x=>x.id===id),pas=r.filter(x=>x.type==="candidate-pair"),t=r.find(x=>x.type==="transport"&&x.selectedCandidatePairId);
  const a=t&&cari(t.selectedCandidatePairId)||pas.find(x=>x.selected)||pas.find(x=>x.nominated&&x.state==="succeeded")||pas.find(x=>x.state==="succeeded")||null;
  const ujung=a?[cari(a.localCandidateId),cari(a.remoteCandidateId)].filter(Boolean):[];
  const v=r.filter(x=>(x.type==="inbound-rtp"||x.type==="outbound-rtp")&&(x.kind||x.mediaType)==="video"&&x.frameWidth>0).sort((x,y)=>(y.framesPerSecond||0)-(x.framesPerSecond||0))[0];
  return{langsung:ujung.length?!ujung.some(c=>/srflx|relay/.test(c.candidateType)):null,lebar:v?v.frameWidth:0,tinggi:v&&v.frameHeight||0,fps:v&&v.framesPerSecond||0}}

/* Menyusun foto dari potongan. Berkas yang ukurannya tidak masuk akal ditolak. */
function buatPerakit(selesai){let m=null,isi=[],n=0;return{
  terima(d){if(typeof d==="string"){m=null;isi=[];n=0;try{const x=JSON.parse(d);if(typeof x.id==="string"&&x.ukuran>0&&x.ukuran<=MAKS)m=x}catch(e){}return}
    if(!m)return;isi.push(d);n+=d.byteLength;if(n>m.ukuran){m=null;isi=[];return}
    if(n===m.ukuran){const x=m,b=isi;m=null;isi=[];n=0;selesai(x,b)}}}}

function sinyal(nama,terima,siap){
  const C=g.BOOTH_CONFIG||{},lokal=/^(localhost|127\.0\.0\.1)$/.test(g.location.hostname);
  if(lokal){const b=new BroadcastChannel(nama);b.onmessage=e=>terima(e.data);setTimeout(()=>siap(true),0);return{kirim:m=>b.postMessage(m),tutup:()=>b.close()}} // uji di laptop: server asli tidak disentuh
  const sb=g.supabase.createClient(C.supabaseUrl,C.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"uji-mingle"}});
  const ch=sb.channel(nama,{config:{broadcast:{self:false}}});
  ch.on("broadcast",{event:"s"},e=>terima(e.payload)).subscribe(s=>siap(s==="SUBSCRIBED"));
  return{kirim:m=>{ch.send({type:"broadcast",event:"s",payload:m})},tutup:()=>sb.removeChannel(ch)}}

/* o: {kunci, pemotret:bool, status(bool), pesan(obj), video(MediaStream), foto(info, Blob), internet(bool)} */
function buat(o){
  const aku=acak(6),jam=buatJam(),antre=[];
  let pc=null,ken=null,ber=null,kirimVideo=null,trek=null,sesi=null,lawan=null,mulai=0,seru=0,dengar=0,sejak=0,total=0,ada=false,putus=0,pernah=false,mati=false,daring=false,sibuk=false,tunggu=null;
  const bilang=m=>{if(ken&&ken.readyState==="open")try{ken.send(JSON.stringify(m));return true}catch(e){}return false};
  const s=sinyal("mingle-"+o.kunci,m=>{terimaSinyal(m).catch(e=>console.warn("sambung",e))},ok=>{daring=ok;o.internet&&o.internet(ok);if(ok)panggil()});
  const panggil=()=>{seru=Date.now();if(!mati)s.kirim({t:o.pemotret?"halo":"siap",dari:aku})};

  function buang(){if(!pc)return;const p=pc;pc=null;ken=ber=kirimVideo=null;p.ontrack=p.ondatachannel=null;try{p.close()}catch(e){}}
  function pasang(){buang();mulai=Date.now();const p=pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.cloudflare.com:3478"}]});
    p.ontrack=e=>{try{e.receiver.jitterBufferTarget=0}catch(x){}try{e.receiver.playoutDelayHint=0}catch(x){}o.video(new MediaStream([e.track]))};return p}
  function pakaiKen(c){ken=c;c.onmessage=e=>{if(c===ken)terimaKen(e.data)};c.onopen=()=>{dengar=Date.now();bilang({j:"detak",t0:Date.now()})}}
  function pakaiBer(c){ber=c;c.binaryType="arraybuffer";c.bufferedAmountLowThreshold=POTONG*8;const r=buatPerakit((m,b)=>{bilang({j:"terima",id:m.id});o.foto(m,new Blob(b,{type:"image/jpeg"}))});
    c.onmessage=e=>r.terima(e.data);c.onopen=()=>pompa()}
  const kumpul=p=>p.iceGatheringState==="complete"?Promise.resolve():new Promise(ok=>{const h=setTimeout(ok,1500);p.addEventListener("icegatheringstatechange",()=>{if(p.iceGatheringState==="complete"){clearTimeout(h);ok()}})});
  async function mutu(){try{const x=kirimVideo.getParameters();if(!x.encodings||!x.encodings.length)return;x.encodings[0].maxBitrate=5e6;x.encodings[0].scaleResolutionDownBy=1.5;await kirimVideo.setParameters(x)}catch(e){}}

  async function tawarkan(){const p=pasang(),id=sesi=acak(6);pakaiKen(p.createDataChannel("kendali"));pakaiBer(p.createDataChannel("berkas"));
    const t=p.addTransceiver("video",{direction:"sendrecv"});kirimVideo=t.sender;if(trek)await kirimVideo.replaceTrack(trek);
    await p.setLocalDescription(await p.createOffer());await kumpul(p);if(p===pc)s.kirim({t:"tawar",dari:aku,sesi:id,sdp:p.localDescription.sdp})}
  async function terimaSinyal(m){
    if(mati||!m||typeof m!=="object"||typeof m.dari!=="string"||m.dari===aku)return;
    if(o.pemotret){
      if(m.t==="siap"&&(m.dari!==lawan||!ada)&&(m.dari!==lawan||Date.now()-mulai>5000)){lawan=m.dari;await tawarkan()}
      else if(m.t==="jawab"&&m.sesi===sesi&&pc&&pc.signalingState==="have-local-offer"){await pc.setRemoteDescription({type:"answer",sdp:String(m.sdp)});await mutu()}
    }else if(m.t==="halo")panggil();
    else if(m.t==="tawar"){lawan=m.dari;const p=pasang();p.ondatachannel=e=>(e.channel.label==="kendali"?pakaiKen:pakaiBer)(e.channel);
      await p.setRemoteDescription({type:"offer",sdp:String(m.sdp)});const t=p.getTransceivers()[0];
      if(t){t.direction="sendrecv";kirimVideo=t.sender;if(trek)await kirimVideo.replaceTrack(trek)}
      await p.setLocalDescription(await p.createAnswer());await kumpul(p);if(p===pc){s.kirim({t:"jawab",dari:aku,sesi:m.sesi,sdp:p.localDescription.sdp});await mutu()}}
  }
  function terimaKen(d){let m;try{m=JSON.parse(d)}catch(e){return}if(!m||typeof m!=="object")return;dengar=Date.now();
    if(m.j==="detak")bilang({j:"balas",t0:m.t0,t1:Date.now()});
    else if(m.j==="balas")jam.catat(m.t0,m.t1,Date.now());
    else if(m.j==="terima"){if(tunggu&&tunggu.id===m.id)tunggu.ok(true)}
    else o.pesan(m)}

  // Foto menunggu di alat pengirim sampai alat satunya bilang "terima". Putus di tengah = dikirim ulang dari awal.
  async function pompa(){if(sibuk)return;sibuk=true;try{while(antre.length&&ber&&ber.readyState==="open"){const x=antre[0],c=ber;
      const terima=new Promise(ok=>{tunggu={id:x.id,ok}});let gagal=null;const lepas=new Promise(ok=>{gagal=setInterval(()=>{if(c!==ber||c.readyState!=="open")ok(false)},300)});
      let sampai=false;try{const isi=await x.blob.arrayBuffer();c.send(JSON.stringify({...x.info,id:x.id,ukuran:isi.byteLength}));
        for(let i=0;i<isi.byteLength;i+=POTONG){if(c.bufferedAmount>POTONG*32)await Promise.race([new Promise(ok=>c.addEventListener("bufferedamountlow",ok,{once:true})),lepas]);
          if(c!==ber||c.readyState!=="open")break;c.send(isi.slice(i,i+POTONG))}
        sampai=await Promise.race([terima,lepas])}catch(e){}
      clearInterval(gagal);tunggu=null;if(!sampai)break;antre.shift();x.beres()}}finally{sibuk=false}}

  const nadi=setInterval(()=>{bilang({j:"detak",t0:Date.now()});
    const kini=!!ken&&ken.readyState==="open"&&Date.now()-dengar<BATAS;
    if(kini!==ada){ada=kini;if(ada){pernah=true;sejak=Date.now();pompa()}else{total+=Date.now()-sejak;if(pernah)putus++}o.status(ada)}
    if(!ada&&daring&&Date.now()-Math.max(mulai,seru)>5000)panggil()},DETAK/2);

  // Laporan tiap browser berbeda bentuk: jalur dan gambar dibaca terpisah, yang tidak ada = null (bukan menggagalkan semuanya).
  async function jalur(){if(!pc)return null;return bacaJalur([...(await pc.getStats()).values()])}

  return{bilang,jam,jalur,get ada(){return ada},get putus(){return putus},get lama(){return total+(ada?Date.now()-sejak:0)},get antre(){return antre.length},
    async video(t){trek=t;if(kirimVideo)await kirimVideo.replaceTrack(t).catch(()=>{})},
    foto(blob,info){return new Promise(beres=>{antre.push({id:acak(6),blob,info:info||{},beres});pompa()})},
    tutup(){mati=true;clearInterval(nadi);buang();s.tutup()}}}

const api={bacaJalur,lensa,cariUltra,kunciSah,acak,median,buatJam,cocokkan,buatPerakit,buat,POTONG,MAKS};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else g.MingleSambung=api;
})(typeof window!=="undefined"?window:globalThis);
