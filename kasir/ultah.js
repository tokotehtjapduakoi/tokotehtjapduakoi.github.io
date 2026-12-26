/* Kasir · aktifkan voucher ulang tahun booth (booth/ultah.sql). Kru mengetik tanggal lahir dari kartu identitas dan memotret NOTA.
   Kartu identitas tidak pernah difoto. Jawaban server hanya cocok atau tidak; tanggal aslinya tidak pernah sampai ke layar ini. */
(function(){
"use strict";
const A=window.KasirApp,{S,rpc,esc,rp,errMsg}=A,BLN=["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const tgl=s=>new Intl.DateTimeFormat("id-ID",{timeZone:"UTC",day:"numeric",month:"long"}).format(new Date(s+"T00:00:00Z"));
const SALAH={tidak_ada:"Kode ini bukan voucher ulang tahun. Cek lagi hurufnya.",siap:"Voucher ini sudah aktif. Tamu tinggal mengetik kodenya di iPad booth.",dipakai:"Voucher ini sudah dipakai.",ditolak:"Voucher ini sudah lewat masa berlakunya.",
  terkunci:"Tanggal lahir sudah tiga kali tidak cocok. Minta pemilik membuka kuncinya di halaman Pemilik booth.",penuh:"Jatah hadiah ulang tahun hari ini sudah habis. Vouchernya masih bisa dipakai besok selama belum lewat tanggalnya."};
function buka(){
  const d=document.createElement("dialog");d.className="ultah-dialog";d.setAttribute("aria-labelledby","ul-judul");document.body.appendChild(d);d.onclose=()=>{if(url)URL.revokeObjectURL(url);d.remove()};
  let v=null,foto=null,path="",url="",sibuk=false;const q=s=>d.querySelector(s),pesan=t=>{q(".err").textContent=t||""};
  const kunci=(b,t)=>{sibuk=b;const x=q("button.btn:not(.ghost)");if(x){x.disabled=b;if(t)x.textContent=t}};
  const tutup=()=>{q("[data-tutup]").onclick=()=>d.close()};
  function kode(awal){d.innerHTML=`<form novalidate><h2 id="ul-judul">Voucher ulang tahun</h2><label>Kode dari email atau akun Kolam Koi tamu<input id="ul-kode" class="kode-ul" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(awal||"")}"></label>
      <p class="err" role="alert"></p><button class="btn">Cek kode</button><button type="button" class="btn ghost" data-tutup>Tutup</button></form>`;tutup();const i=q("#ul-kode");i.focus();i.oninput=()=>{i.value=i.value.toUpperCase().replace(/[^A-Z0-9]/g,"")};
    q("form").onsubmit=async e=>{e.preventDefault();if(sibuk)return;if(i.value.length!==6)return pesan("Kodenya 6 huruf atau angka.");kunci(true,"Mengecek…");
      try{const r=await rpc("booth_ultah_lihat",{p_code:i.value});if(!r.ok)pesan(SALAH[r.why]||SALAH.tidak_ada);else if(r.status!=="menunggu")pesan(SALAH[r.status]);else{v=r;sibuk=false;return isi()}}catch(x){pesan(errMsg(x))}kunci(false,"Cek kode")}}
  function isi(){d.innerHTML=`<form novalidate><h2 id="ul-judul">${esc(v.nama)}, berlaku sampai ${esc(tgl(v.sampai))}</h2><p>Hadiah: <b>${esc(v.hadiah)}</b></p>
      <fieldset><legend>1. Tanggal lahir di KTP, kartu pelajar, atau KIA</legend><div class="ul-tgl"><label>Tanggal<select id="ul-t"><option value="">-</option>${Array.from({length:31},(_,i)=>`<option>${i+1}</option>`).join("")}</select></label>
        <label>Bulan<select id="ul-b"><option value="">-</option>${BLN.map((b,i)=>`<option value="${i+1}">${b}</option>`).join("")}</select></label><label>Tahun<input id="ul-y" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="2001"></label></div><p class="small muted">Kartunya cukup dilihat. Jangan difoto. Sisa kesempatan: ${v.sisa}.</p></fieldset>
      <fieldset><legend>2. Nota belanja hari ini</legend><label>Total di nota${v.min?` (minimal ${rp(v.min)})`:""}<input id="ul-total" inputmode="numeric" autocomplete="off" placeholder="${v.min||0}"></label>${v.min?`<button type="button" class="btn ghost" id="ul-foto">Foto notanya</button><img id="ul-lihat" alt="Foto nota" hidden>`:""}</fieldset>
      <p class="err" role="alert"></p><button class="btn">Aktifkan voucher</button><button type="button" class="btn ghost" data-tutup>Batal</button></form>`;tutup();
    const f=q("#ul-foto"),angka=i=>{i.oninput=()=>{i.value=i.value.replace(/\D/g,"")}};angka(q("#ul-y"));angka(q("#ul-total"));
    if(f)f.onclick=async()=>{try{foto=await KasirFoto.kecilkan(await KasirFoto.ambil())}catch(x){if(!/dibatalkan|Tidak ada foto/.test(x.message))pesan(errMsg(x));return}
      if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(foto);const g=q("#ul-lihat");g.src=url;g.hidden=false;f.textContent="Foto ulang";path="ultah/"+crypto.randomUUID()+".jpg";S.ulTerkirim="";pesan("")};
    q("form").onsubmit=async e=>{e.preventDefault();if(sibuk)return;const n=k=>Number(q(k).value);
      if(!n("#ul-t")||!n("#ul-b")||q("#ul-y").value.length!==4)return pesan("Isi tanggal, bulan, dan tahun lahirnya.");
      if(v.min&&n("#ul-total")<v.min)return pesan(`Belanjanya belum sampai ${rp(v.min)}.`);if(v.min&&!foto)return pesan("Foto notanya dulu.");
      kunci(true,"Mengirim…");pesan("");
      try{if(foto&&S.ulTerkirim!==path){const {error}=await S.sb.storage.from("booth-bukti").upload(path,foto,{contentType:"image/jpeg",upsert:false});if(error)throw error;S.ulTerkirim=path}
        const r=await rpc("booth_ultah_aktif",{p:{code:v.code,tgl:n("#ul-t"),bln:n("#ul-b"),thn:n("#ul-y"),total:n("#ul-total"),foto:foto?path:""}});sibuk=false;
        if(r.ok)return jadi(r);if(r.why==="beda"){v.sisa=r.sisa;pesan(`Tanggalnya tidak cocok dengan akunnya. Sisa ${r.sisa} kesempatan.`)}else if(r.why==="kurang")pesan(`Belanjanya belum sampai ${rp(r.min)}.`);else return kodeGalat(SALAH[r.why])}
      catch(x){pesan(errMsg(x))}kunci(false,"Aktifkan voucher")}}
  function kodeGalat(t){kode(v.code);pesan(t)}
  function jadi(r){A.getar(15);d.innerHTML=`<div class="ul-jadi"><h2 id="ul-judul">Aktif. Selamat ulang tahun, ${esc(r.nama)}!</h2><p class="kode-ul">${esc(r.code)}</p><ol>${r.minuman?`<li>Kasih <b>1 ${esc(r.minuman)}</b> sekarang.</li>`:""}<li>Tamu mengetik kode ini di iPad booth.</li></ol><button type="button" class="btn" data-tutup>Selesai</button></div>`;tutup();q("[data-tutup]").focus()}
  kode();d.showModal();q("#ul-kode").focus()}
window.KasirUltah={buka};
})();
