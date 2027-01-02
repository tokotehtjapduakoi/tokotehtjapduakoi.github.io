/* Layar pemilik Kasir Tjap Dua Koi: Laporan, Setujui (batal + nota ditahan + perangkat), Atur (menu, metode, diskon, laci kas, perangkat, karyawan),
   dan verifikasi 2 langkah. Dimuat sesudah kasir.js dan memakai window.KasirApp. Semua RPC lewat sb.rpc, tanpa sb.from().
   Tab pemilik: Jual · Laporan · Setujui · Stok (stok.js) · Atur. Kas dan Nota tetap bisa dibuka dari Atur ("Kas shift saya" / "Nota shift ini"). */
(function(){
"use strict";
const A=window.KasirApp,S=A.S,esc=A.esc,rp=A.rp;
const CFG=window.KASIR_CONFIG||{};
const digit=s=>String(s||"").replace(/\D/g,"");
const $=id=>document.getElementById(id);
const OWNER_TABS=["laporan","setujui","stok","atur"];
const ST=()=>window.KasirStok; // tab Stok (stok.js)
const P0=()=>({
  lap:{mode:"harian",day:null,data:null,memuat:false,galat:"",rg:{dari:"",sampai:"",data:null,memuat:false,galat:""}},
  set:{void:[],tahan:[],dev:[],keluar:[],lembur:[],libur:[],tester:[],memuat:false,galat:"",yakin:null,hasil:[],foto:{}},
  mlm:{data:null,lepas:null,sibuk:false,galat:"",kabar:""},
  atur:{sec:null,org:null,bag:null,jejak:[],tuju:null,q:"",cat:null,devs:[],cab:null,memuat:false,galat:"",yakin:null},
  kas:K0(),
  mfa:{tahap:null,faktor:null,enroll:null,kode:"",pesan:"",sibuk:false},
  badge:0});
let P=P0();
function K0(){return {st:null,memuat:false,galat:"",mode:null,jumlah:"",alasan:"",foto:null,fotoUrl:null,fotoPath:null,yakin:false,sibuk:false,pesan:"",hasil:null,pk:false,pkAlasan:"",pkYakin:false,pkSibuk:false,pkPesan:""}}
const mfaOk=()=>!!(S.me&&S.me.mfa);
const ini=()=>S.tab; // tab yang sedang tampil
const segar=tab=>{if(S.screen==="jual"&&S.tab===tab)A.render(true)};

/* ---------- Verifikasi 2 langkah (TOTP) ---------- */
async function muatMfa(){const m=P.mfa;if(m.tahap)return;m.tahap="memuat";
  try{m.faktor=await KoiMfa.faktor(S.sb);m.tahap=m.faktor?"kode":"belum"}
  catch(e){m.tahap=null;m.pesan=A.errMsg(e)}
  segar(ini())}
async function mulaiDaftar(){const m=P.mfa;if(m.sibuk)return;m.sibuk=true;m.pesan="";A.render();
  try{m.enroll=await KoiMfa.daftar(S.sb,"Kasir");m.tahap="daftar"}
  catch(e){if(e.faktorId){m.faktor=e.faktorId;m.tahap="kode"}m.pesan=A.errMsg(e)}
  m.sibuk=false;A.render()}
async function kirimKode(){const m=P.mfa;if(m.sibuk||m.kode.length!==6)return;m.sibuk=true;m.pesan="";A.render();
  try{await KoiMfa.buktikan(S.sb,{daftar:m.tahap==="daftar"?m.enroll:null,faktorId:m.faktor,kode:m.kode});
    await A.muatMe();
    if(!mfaOk())throw new Error("Verifikasi belum diterima server. Coba lagi.");
    P.mfa=P0().mfa;masuk(S.tab);sesudahMe()}
  catch(e){m.pesan=KoiMfa.kodeSalah(e)?"Kode salah atau sudah kedaluwarsa. Coba kode yang baru.":A.errMsg(e);m.kode=""}
  m.sibuk=false;A.render()}
function vMfa(){const m=P.mfa;
  const pesan=`<p class="err" role="alert">${esc(m.pesan)}</p>`;
  const kode=`<label for="mfa-kode">Kode 6 angka dari aplikasi autentikator<input id="mfa-kode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${esc(m.kode)}"></label>${pesan}
    <button type="button" class="btn" id="mfa-kirim"${m.kode.length===6&&!m.sibuk?"":" disabled"}>Verifikasi</button>`;
  const kepala=`<h2>Verifikasi 2 langkah</h2>`;
  if(m.tahap==="daftar"&&m.enroll)return `<section class="card">${kepala}
    ${A.tanya(`Pindai dengan Google Authenticator, lalu ketik 6 angkanya.`,`Aplikasi autentikator lain seperti Authy juga bisa.`)}
    <div class="qr"><img src="${esc(m.enroll.qr)}" alt="QR verifikasi 2 langkah" width="220" height="220"></div>
    <p class="small muted">Tidak bisa memindai? Ketik kode rahasia ini di aplikasi: <span class="kode" id="mfa-rahasia">${esc(m.enroll.secret)}</span></p>${kode}</section>`;
  if(m.tahap==="kode")return `<section class="card">${kepala}<p class="muted">${manajer()?"Menyetujui batal":"Menu pemilik"} butuh kode dari aplikasi autentikator.</p>${kode}</section>`;
  if(m.tahap==="belum")return `<section class="card">${kepala}
    ${A.tanya(`Pasang sekali saja di HP ini.`,`${manajer()?"Menyetujui batal":"Setujui dan Atur"} wajib memakai verifikasi 2 langkah, supaya hanya kamu yang bisa membukanya.`)}${pesan}
    <button type="button" class="btn" id="mfa-daftar"${m.sibuk?" disabled":""}>Pasang verifikasi 2 langkah</button></section>`;
  return `<section class="card">${kepala}<p class="muted">${m.tahap==="memuat"?"Memeriksa...":"Belum bisa memeriksa verifikasi."}</p>${m.tahap?"":pesan+`<button type="button" class="btn" id="mfa-ulang">Coba lagi</button>`}</section>`}
function bindMfa(){const k=$("mfa-kode");
  if(k){k.oninput=()=>{P.mfa.kode=digit(k.value).slice(0,6);k.value=P.mfa.kode;$("mfa-kirim").disabled=P.mfa.kode.length!==6||P.mfa.sibuk};k.focus()}
  const b=$("mfa-kirim");if(b)b.onclick=kirimKode;
  const d=$("mfa-daftar");if(d)d.onclick=mulaiDaftar;
  const u=$("mfa-ulang");if(u)u.onclick=()=>{P.mfa.tahap=null;P.mfa.pesan="";muatMfa()}}

/* ---------- Laporan ---------- */
async function muatLaporan(day){const L=P.lap;KL.kunci="";PR.kunci="";L.memuat=true;L.galat="";if(day!==undefined)L.day=day;
  try{L.data=await A.rpc("pos_report",L.day?{p_day:L.day}:{});L.day=L.data.day;
    try{L.data.tutup_janggal=await A.rpc("pos_tutup_janggal",{p_day:L.data.day})}catch(e){} // Tahap 26; DB lama: dilewati
    try{L.data.extra=await A.rpc("pos_report_extra",{p_day:L.data.day})}catch(e){L.data.extra=null}
    try{L.data.cetak_ulang=await A.rpc("pos_cetak_ulang_laporan",{p_day:L.data.day})}catch(e){L.data.cetak_ulang=null}} // Tahap 39; DB lama: dilewati
  catch(e){L.galat=A.errMsg(e)}
  L.memuat=false;segar("laporan")}
const daftarBaris=(arr,fn)=>arr&&arr.length?arr.map(fn).join(""):`<p class="small muted">Belum ada.</p>`;
const baris=(a,b)=>`<div class="rg"><span>${a}</span><span>${b}</span></div>`;
const tanda=n=>(n<0?"−":"+")+rp(Math.abs(n));
function peringatan(d){const w=[];
  const cu=d.cetak_ulang&&d.cetak_ulang.per_kasir||[];
  if(cu.length)w.push(`Cetak ulang nota: ${cu.map(x=>`${esc(x.kasir||"-")} ${esc(x.jumlah)}×`).join(", ")}. Cetak ulang berkali-kali bisa berarti struk lama diberikan ke pembeli baru.`);
  for(const v of d.voids||[])w.push(`Nota <s class="coret">${esc(v.no)}</s> dibatalkan (${rp(v.total)}). Alasan: ${esc(v.reason)}. Diajukan ${esc(v.by||"-")}, disetujui ${esc(v.approved_by||"-")}.`);
  if(d.test_notas&&d.test_notas.count>0)w.push(`${esc(d.test_notas.count)} nota UJI (latihan, ${rp(d.test_notas.total)}) tidak dihitung di laporan ini.`);
  // pengingat backup hanya di laporan hari ini (WITA), bukan saat melihat tanggal lama
  if(d.last_backup_at!==undefined&&String(d.day)===new Date(Date.now()+2*36e5).toISOString().slice(0,10)&&(!d.last_backup_at||Date.now()-new Date(d.last_backup_at).getTime()>7*864e5))
    w.push(`Belum backup ${d.last_backup_at?"lebih dari 7 hari":"sama sekali"}. Buka Atur → Backup → Unduh backup sekarang.`);
  if(d.pending_voids>0)w.push(`${esc(d.pending_voids)} pengajuan batal menunggu keputusanmu di tab Setujui.`);
  for(const m of (d.offline&&d.offline.mismatch)||[])w.push(`Nota offline ${esc(m.no)} beda harga: di HP ${rp(m.total)}, hitungan server ${rp(m.server_total)}.`);
  if(d.offline&&d.offline.held>0)w.push(`${esc(d.offline.held)} nota ditahan (kode klaim belum aktif). Periksa di tab Setujui.`);
  for(const x of (d.offline&&d.offline.inactive)||[]){const apa=[x.discount?`diskon "${esc(x.discount)}"`:"",x.method?`metode bayar "${esc(x.method)}"`:""].filter(Boolean).join(" dan ");
    w.push(`Nota offline ${esc(x.no)} (${rp(x.total)}) memakai ${apa} yang sudah nonaktif.`)}
  for(const x of d.tutup_janggal||[])w.push(`Shift ${esc(x.name||"Kasir")} ditutup ${esc(x.menit)} menit ${x.flag==="lewat"?"sesudah":"sebelum"} jam selesai jadwal (${esc(A.waktuHP(x.closed_at))}), di luar jendela tutup. Bukan lembur.`);
  for(const s of d.shifts||[]){const nm=esc(s.cashier||"Kasir");
    if(s.practice)continue;
    if(s.forced)w.push(`Shift ${nm} DITUTUP PAKSA oleh ${esc(s.forced_by||"sistem (otomatis)")} ${esc(A.waktuHP(s.forced_at))}. Alasan: ${esc(s.forced_reason||"-")}. Hitung stok tutup toko dilewati${s.received_count==null?"; laci belum dihitung":""}.`);
    if(s.selisih!=null&&s.selisih!==0)w.push(`Selisih kas shift ${nm}: ${esc(tanda(s.selisih))} (hitungan ${rp(s.forced?s.received_count:s.counted)}${s.forced?" oleh kasir penerima":""}, seharusnya ${rp(s.expected)}).`);
    if(s.selisih_terima!=null&&s.selisih_terima!==0)w.push(`Selisih saat terima laci (kasir penerima setelah ${nm}): ${esc(tanda(s.selisih_terima))}.`);
    if(s.start_mismatch)w.push(`Modal awal shift ${nm} tidak sama dengan hitungan penutupan shift sebelumnya.`)}
  if(d.drawer_over)w.push(`Uang seharusnya di laci ${rp(d.drawer_over)}, melewati batas. Ambil/setor sebagian (Atur → Laci kas).`);
  for(const k of d.selisih_berulang||[])w.push(`Kasir ${esc(k.cashier||"-")}: kas kurang di ${esc(k.shifts)} shift dalam 30 hari (total ${esc(tanda(k.total))}).`);
  for(const x of d.suspicious||[])w.push(`Nota ${esc(x.no)}: ${esc(x.reason)}.`);
  // selisih stok masuk daftar periksa hanya bila melewati batas merah pemilik (bawaan 5% dari pemakaian); waste tercatat tidak
  if(d.stock&&d.stock.selisih_minus<0){const x=selisihStok(d.stock);if(x.kelas==="merah")w.push(`Selisih stok tak terjelaskan ${esc(window.KasirStok.teksPct(x.pct))} dari pemakaian (${esc(tanda(d.stock.selisih_minus))}), di atas batas ${esc(d.stock.selisih_max)}%. Rinciannya di tab Stok → Selisih.`)}
  return w}
// Ringkasan hitung stok (laporan harian/rentang): jumlah hitung, nilai selisih, 5 selisih terbesar.
const selisihStok=st=>window.KasirStok.status(-Number(st.selisih_minus),Number(st.pakai_hitung_value),st);
// SOP QR (pemilik 10 Des): persen nota berkode yang diklaim member, per kasir. Hanya untuk melihat SOP jalan; tanpa bonus.
const KL={kunci:"",data:null};
async function muatKlaim(dari,sampai,k){
  try{const r=await A.rpc("pos_klaim_kasir",{p_from:dari,p_to:sampai});if(KL.kunci===k)KL.data=r}catch(e){if(KL.kunci===k)KL.data={galat:A.errMsg(e)}}
  if(KL.kunci===k)segar("laporan")}
const pctKlaim=x=>x.issued?Math.round(x.claimed*100/x.issued):0;
function vKlaimKasir(dari,sampai,id){if(!dari||!sampai)return "";const k=dari+"|"+sampai;
  if(KL.kunci!==k){KL.kunci=k;KL.data=null;setTimeout(()=>muatKlaim(dari,sampai,k),0)}
  const d=KL.data,kepala=`<section class="card" id="${id}"><h3>QR diklaim per kasir</h3>`;
  if(!d)return kepala+`<p class="small muted">Memuat...</p></section>`;
  if(d.galat)return kepala+`<p class="err">${esc(d.galat)}</p></section>`;
  const harian=dari!==sampai&&d.per_hari.length?`<details><summary class="small">Per hari</summary>${d.per_hari.map(x=>baris(`${esc(tglPendek(x.day))} · ${esc(x.cashier||"-")}`,`${pctKlaim(x)}% · ${esc(x.claimed)}/${esc(x.issued)}`)).join("")}</details>`:"";
  // Tahap 36d (pemilik 22 Des): kasir mengklaim nota buatannya sendiri (hanya QRIS/transfer) disorot supaya buktinya dicek
  const sendiri=(d.staf_sendiri||[]).length?`<div class="sorot-staf" role="note"><b>Diklaim kasir pembuatnya sendiri (${esc(d.staf_sendiri.length)})</b> · cek bukti bayarnya di daftar nota${d.staf_sendiri.map(x=>baris(`${esc(x.no)} · ${esc(x.cashier||"-")} · ${esc(x.metode)}`,`${esc(rp(x.total))}`)).join("")}</div>`:"";
  return kepala+sendiri+(d.per_kasir.length?d.per_kasir.map(x=>baris(`${esc(x.cashier||"-")} · ${esc(x.issued)} nota`,`<b>${pctKlaim(x)}%</b> diklaim`)).join(""):`<p class="muted">Belum ada nota berkode.</p>`)+harian+
    `${A.tanya(`Bukan target.`,`Tiap nota, kasir menunjukkan QR dan mengucapkan satu kalimat. Angka ini memperlihatkan apakah itu dilakukan.`)}</section>`}
// Biaya promo (pemilik 10 Des: semua yang gratis dihitung): HPP voucher yang ditukar, tester, tiket booth gratis.
const PR={kunci:"",data:null};
const SUMBER_PROMO={tukar_poin:"Tukar poin / gacha",cap:"Kartu cap",ajak:"Ajak teman",posting:"Bonus posting",ultah:"Ulang tahun",mahjong:"Hadiah Mahjong",
  tester:"Tester / sampel",booth_voucher:"Tiket booth gratis",booth_poin:"Tiket booth tukar poin",lain:"Lainnya"};
async function muatPromo(dari,sampai,k){try{const r=await A.rpc("pos_promo_report",{p_from:dari,p_to:sampai});if(PR.kunci===k)PR.data=r}
  catch(e){if(PR.kunci===k)PR.data={galat:A.errMsg(e)}}if(PR.kunci===k)segar("laporan")}
function vPromo(dari,sampai,id){if(!dari||!sampai)return "";const k=dari+"|"+sampai;
  if(PR.kunci!==k){PR.kunci=k;PR.data=null;setTimeout(()=>muatPromo(dari,sampai,k),0)}
  const d=PR.data,kepala=`<section class="card" id="${id}"><h3>Biaya promo</h3>`;
  if(!d)return kepala+`<p class="small muted">Memuat...</p></section>`;
  if(d.galat)return kepala+`<p class="err">${esc(d.galat)}</p></section>`;
  const st={ok:"waste-ok",kuning:"waste-kuning",merah:"waste-merah"}[d.status];
  return kepala+baris("<b>Total</b>",`<b class="${st}">${rp(d.total)}</b>${d.pct_omzet!=null?` · ${esc(String(d.pct_omzet).replace(".",","))}% omzet`:""}`)+
    baris(`Anggaran ${esc(d.budget_pct)}% omzet`,`${rp(d.budget)}${d.status!=="ok"?` · <span class="${st}">${d.status==="merah"?"lewat":"hampir habis"}</span>`:""}`)+
    (d.sumber.length?d.sumber.map(x=>baris(`${esc(SUMBER_PROMO[x.sumber]||x.sumber)} · ${esc(x.n)}×`,rp(x.value))).join(""):`<p class="small muted">Belum ada yang gratis di rentang ini.</p>`)+
    `${d.struk_perkiraan?`${A.tanya(`Biaya struk booth ${rp(d.struk_hpp)} masih <b>perkiraan</b>.`,`Isi angka sebenarnya: harga gulungan kertas ÷ panjangnya.`)}`:""}
    <details><summary class="small">Atur anggaran</summary>${A.tanya(`Wajarnya 3–5% omzet.`,`Lebih dari itu, hadiah mulai memakan laba.`)}
      <div class="aksi2"><label for="pr-pct">Anggaran (% omzet)<input id="pr-pct" inputmode="decimal" value="${esc(d.budget_pct)}"></label>
      <label for="pr-struk">Biaya per struk booth (Rp)<input id="pr-struk" inputmode="numeric" value="${esc(d.struk_hpp)}"></label>
      <label for="pr-tester">Tester per shift tanpa persetujuan<input id="pr-tester" inputmode="numeric" value="${esc(d.tester_max_shift??5)}"></label></div>
      <button type="button" class="btn sm ghost" id="pr-simpan">Simpan</button></details>
    ${A.tanya(`Biaya promo = HPP barang gratis.`,`Terpisah dari penjualan dan dari waste biasa.`)}</section>`}
function bindPromo(){const b=$("pr-simpan");if(!b)return;b.onclick=async()=>{const p=Number(String($("pr-pct").value).replace(",",".")),st=Number(digit($("pr-struk").value)||0);
  if(!(p>=0&&p<=50)){A.toast("Anggaran 0 sampai 50%.");return}
  const tm=$("pr-tester")?Number(digit($("pr-tester").value)||0):null;
  try{await A.rpc("pos_promo_set",{p_pct:p,p_struk:st});if(tm!=null)await A.rpc("pos_tester_max_set",{p_max:tm});A.toast("Anggaran promo disimpan.");PR.kunci="";segar("laporan")}catch(e){A.toast(A.errMsg(e),"galat")}}}
function vStokLaporan(st,id){if(!st)return "";const K=window.KasirStok,ss=selisihStok(st),pw=K.persen(Number(st.waste_value),Number(st.pakai_value));
  const w=(st.worst||[]).map(x=>baris(`${esc(x.name)} ${esc(K.fmtTanda(x.selisih))} ${esc(K.sat(x.unit))}${x.cups!=null?`<span class="small muted"> ≈ ${esc(K.fmtTanda(x.cups))} cup</span>`:""}`,
    x.value?esc(tanda(x.value)):"-")).join("");
  return `<section class="card" id="${id}"><h3>Stok</h3>${baris("Hitung stok",`${esc(st.counts)} kali`)}
    ${baris("Waste tercatat",st.waste_value?`${esc(K.teksPct(pw))} · ${rp(st.waste_value)}`:"Rp0")}
    ${(st.waste_by_reason||[]).length?`<div class="small muted">${st.waste_by_reason.map(x=>`${esc(K.ALASAN_WASTE[x.reason]||x.reason)} ${rp(x.value)}`).join(" · ")}</div>`:""}
    ${baris("Selisih tak terjelaskan",st.counts?`<span class="waste-${ss.kelas}">${esc(K.teksPct(ss.pct))} · ${esc(st.selisih_minus?tanda(st.selisih_minus):"Rp0")} · ${esc(ss.teks)}</span>`:"-")}
    ${baris("Nilai selisih (bersih)",st.counts?esc(st.selisih_value?tanda(st.selisih_value):"Rp0"):"-")}${w}</section>`}
// Bagian yang jarang dilihat dilipat; status buka/tutup diingat selama aplikasi terbuka (render ulang tidak menutupnya).
const BUKA={};
const grup=(id,judul,ket,isi)=>isi.trim()?`<details class="grup" data-grup="${id}"${BUKA[id]?" open":""}><summary><span>${judul}<span class="small muted">${ket}</span></span></summary>${isi}</details>`:"";
function vHarian(){const L=P.lap,d=L.data;
  const pilih=`<label for="lap-hari">Tanggal<input id="lap-hari" type="date" value="${esc(L.day||"")}"></label>`;
  const kepala=`<section class="card"><div class="head"><h2>Laporan</h2><button type="button" class="btn sm ghost" id="lap-muat"${L.memuat?" disabled":""}>Muat ulang</button></div><p class="small muted bantu">Satu hari = 06.00 sampai 06.00 besoknya.</p>${saklar()}${pilih}
    ${L.galat?`<p class="err" role="alert">${esc(L.galat)}</p>`:""}</section>`;
  if(!d)return kepala+(L.memuat?A.kerangka(4):"");
  const w=peringatan(d);
  return kepala+`<section class="card"><div class="angka"><div><span class="small muted">Omzet</span><b id="lap-omzet">${rp(d.omzet)}</b></div>
    <div><span class="small muted">Nota</span><b id="lap-nota">${esc(d.notas)}</b></div><div><span class="small muted">Rata-rata</span><b>${rp(d.avg)}</b></div></div>
    ${d.discounts&&d.discounts.count?`<p class="small muted">Diskon: ${esc(d.discounts.count)} nota, total ${rp(d.discounts.total)}</p>`:""}</section>
  ${w.length?`<section class="card peringatan" role="alert"><h2>Perlu diperhatikan</h2>${w.map(x=>`<p class="warn">${x}</p>`).join("")}</section>`:""}
  <h2 class="grup-judul">Uang &amp; laci</h2>
  <section class="card" id="lap-shift"><h3>Shift</h3>${daftarBaris(d.shifts,s=>baris(`${esc(s.cashier||"-")} · ${esc(A.waktuHP(s.opened_at))}${s.closed_at?"–"+esc(A.waktuHP(s.closed_at)):" (berjalan)"}${kasShift(s)}`,
      s.forced?`DITUTUP PAKSA · ${s.received_count==null?"laci belum dihitung":`hitung ${rp(s.received_count)}`} / seharusnya ${rp(s.expected)}`:
      s.counted==null?"belum ditutup":`hitung ${rp(s.counted)} / seharusnya ${rp(s.expected)}`)+tombolLatihan(s))}</section>
  ${vKasLaporan(d.cash)}
  <h2 class="grup-judul">Stok &amp; belanja</h2>
  ${vStokLaporan(d.stock,"lap-stok")}
  ${vKirimRingkasan(d)}
  <h2 class="grup-judul">Lihat lebih banyak</h2>
  ${grup("jual","Penjualan rinci","Per metode, per kasir, menu terlaris, jam ramai, 7 hari, untung",`<section class="card"><h3>Per metode bayar</h3>${daftarBaris(d.by_method,m=>baris(`${esc(m.name)} · ${esc(m.count)} nota`,rp(m.total)))}</section>
  <section class="card"><h3>Per kasir</h3>${daftarBaris(d.by_cashier,c=>baris(`${esc(c.name||"-")} · ${esc(c.count)} nota`,rp(c.total)))}</section>
  ${vKlaimKasir(d.day,d.day,"lap-klaim")}
  ${vPromo(d.day,d.day,"lap-promo")}
  <section class="card" id="lap-menu"><h3>Menu terlaris</h3>${daftarBaris(d.top_items,t=>baris(`${esc(t.item)} ${esc(t.variant)} × ${esc(t.qty)}`,rp(t.total)))}</section>
  ${vJamRamai(d.by_hour,"lap-jam")}
  ${vMinggu(d.week)}
  ${vUntung()}
  ${vExtra(d.extra)}`)}
  ${grup("hari","Target, catatan & kedaluwarsa","Target omzet, catatan hari, spot, tanggal kedaluwarsa, pemasok",`${vTargetHari(d)}
  ${vSpotPemilik()}
  ${vKedaluwarsa()}`)}
  ${grup("kode","Kode klaim & penyimpanan","Kartu koi yang diterbitkan dan diklaim",`<section class="card" id="lap-kode"><h3>Kode klaim kartu</h3>${baris("Diterbitkan",esc(d.codes.issued))}${baris("Sudah diklaim",esc(d.codes.claimed))}${baris("Kedaluwarsa belum diklaim",esc(d.codes.expired_unclaimed))}
    ${d.storage_mb!=null?`<p class="small muted">Foto bukti memakai ${esc(d.storage_mb)} MB${d.db_mb!=null?` · database ${esc(d.db_mb)} MB (batas gratis 500 MB)`:""}.</p>`:""}</section>`)}`}
// Ambil/tambah kas pemilik di baris shift (selama shift = masuk hitungan seharusnya; setelah tutup toko = modal besok).
// Shift hasil coba-coba pemilik: tandai latihan supaya selisih kasnya tidak dihitung (bisa dibatalkan).
const tombolLatihan=s=>s.practice?`<div class="small muted">Latihan: nota & selisih tidak dihitung <button type="button" class="btn sm ghost" data-latihan="${esc(s.id)}" data-on="0">Batalkan</button></div>`:
  s.closed_at?`<button type="button" class="btn sm ghost" data-latihan="${esc(s.id)}" data-on="1">Tandai latihan</button>`:"";
function kasShift(s){const a=[];
  if(s.ambil)a.push(`ambil kas ${rp(s.ambil)}`);if(s.tambah)a.push(`tambah kas ${rp(s.tambah)}`);
  if(s.ambil_setelah_tutup)a.push(`ambil kas ${rp(s.ambil_setelah_tutup)} setelah tutup`);
  if(s.tambah_setelah_tutup)a.push(`tambah kas ${rp(s.tambah_setelah_tutup)} setelah tutup`);
  return a.length?`<span class="small muted kas-shift"> · ${a.join(" · ")}</span>`:""}
const statusGerak=m=>m.status==="menunggu"?` <span class="lencana kuning">menunggu</span>`:m.status==="ditolak"?` <span class="lencana merah">ditolak</span>`:"";
const barisGerak=m=>baris(`${esc(A.waktuHP(m.at))} · ${m.by_cashier?"Pengeluaran kasir":m.kind==="ambil"?"Ambil":"Tambah"} · ${esc(m.reason)}<span class="small muted"> · ${esc(m.by||"-")}</span>${statusGerak(m)}`,
  m.status==="ditolak"?`<s>${rp(m.amount)}</s>`:`${m.kind==="ambil"?"−":"+"}${rp(m.amount)}`);
function vKasLaporan(c){if(!c||!c.count)return "";
  return `<section class="card" id="lap-kas"><h3>Ambil / tambah kas</h3>${baris("Ambil kas","−"+rp(c.ambil_total))}${baris("Tambah kas","+"+rp(c.tambah_total))}
    ${(c.moves||[]).map(barisGerak).join("")}</section>`}
function bindHarian(){const h=$("lap-hari");if(h)h.onchange=()=>{if(h.value)muatLaporan(h.value)};
  const m=$("lap-muat");if(m)m.onclick=()=>muatLaporan()}

/* ---------- Laporan rentang tanggal ---------- */
// Pilihan terakhir (harian/rentang + tanggal) diingat di HP ini saja.
const KUNCI_LAP="kasir.laporan";
function simpanan(){try{const v=JSON.parse(localStorage.getItem(KUNCI_LAP)||"null");if(!v)return;
  if(v.mode==="rentang"||v.mode==="harian")P.lap.mode=v.mode;
  const ok=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x);
  if(ok(v.dari)&&ok(v.sampai)){P.lap.rg.dari=v.dari;P.lap.rg.sampai=v.sampai}}catch(e){}}
function ingat(){const L=P.lap;try{localStorage.setItem(KUNCI_LAP,JSON.stringify({mode:L.mode,dari:L.rg.dari,sampai:L.rg.sampai}))}catch(e){}}
const BULAN=["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const BLN=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const tgl=s=>new Date(s+"T00:00:00Z");
const iso=d=>d.toISOString().slice(0,10);
const geser=(s,n)=>{const d=tgl(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const hariWita=iso=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Makassar",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
// Hari toko berganti jam 06.00 WITA (sama dengan pos__jam_ganti di server): lewat tengah malam masih malam kerja itu.
const hariIni=()=>hariIniWita();
const awalBulan=(s,n=0)=>{const d=tgl(s.slice(0,8)+"01");d.setUTCMonth(d.getUTCMonth()+n);return iso(d)};
const CEPAT=[["7h","7 hari",t=>[geser(t,-6),t]],["ini","Bulan ini",t=>[awalBulan(t),t]],
  ["lalu","Bulan lalu",t=>[awalBulan(t,-1),geser(awalBulan(t),-1)]],["3b","3 bulan",t=>[awalBulan(t,-2),t]]];
const tglPanjang=s=>{const d=tgl(s);return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`};
const tglPendek=s=>{const d=tgl(s);return `${d.getUTCDate()} ${BLN[d.getUTCMonth()]}`};
// "1–14 November 2026", "1 November – 12 Desember 2026", "13 Januari 2026 – 16 Juni 2027"
function teksRentang(a,b){if(a===b)return tglPanjang(a);const x=tgl(a),y=tgl(b);
  if(x.getUTCFullYear()!==y.getUTCFullYear())return `${tglPanjang(a)} – ${tglPanjang(b)}`;
  if(x.getUTCMonth()!==y.getUTCMonth())return `${x.getUTCDate()} ${BULAN[x.getUTCMonth()]} – ${tglPanjang(b)}`;
  return `${x.getUTCDate()}–${tglPanjang(b)}`}
// Rupiah ringkas untuk sumbu grafik: Rp850rb, Rp1,5jt
const rpPendek=n=>n>=1e6?"Rp"+String(Math.round(n/1e5)/10).replace(".",",")+"jt":n>=1000?"Rp"+Math.round(n/1000)+"rb":rp(n);
function atasBulat(m){if(m<=0)return 0;const p=Math.pow(10,Math.floor(Math.log10(m)));
  for(const f of [1,1.5,2,2.5,3,4,5,6,8,10])if(f*p>=m)return f*p;return 10*p}
async function muatRentang(dari,sampai){const R=P.lap.rg;KL.kunci="";PR.kunci="";
  if(dari!==undefined){R.dari=dari;R.sampai=sampai}
  if(!R.dari||!R.sampai){const [a,b]=CEPAT[1][2](hariIni());R.dari=a;R.sampai=b}
  ingat();
  if(R.dari>R.sampai){R.galat="Tanggal Sampai tidak boleh sebelum tanggal Dari.";R.data=null;segar("laporan");return}
  R.memuat=true;R.galat="";segar("laporan");
  try{R.data=await A.rpc("pos_report_range",{p_from:R.dari,p_to:R.sampai})}
  catch(e){R.galat=A.errMsg(e);R.data=null}
  R.memuat=false;segar("laporan")}
// Grafik batang omzet (SVG buatan sendiri). Ember per hari / minggu / bulan mengikuti server.
function grafik(d){const se=d.series||[],n=se.length;if(!n)return "";
  const W=340,H=196,atas=24,bawah=150,kiri=4,lebar=(W-kiri*2)/n,maks=atasBulat(Math.max(...se.map(b=>b.omzet)));
  const t=hariIni(),best=d.best_day&&d.best_day.day,isi=(b,x)=>x&&b.label_start<=x&&x<=b.label_end;
  const namaEmber=b=>d.bucket==="day"?tglPanjang(b.label_start):d.bucket==="week"?`${tglPendek(b.label_start)} – ${tglPendek(b.label_end)}`:`${BULAN[tgl(b.label_start).getUTCMonth()]} ${tgl(b.label_start).getUTCFullYear()}`;
  const satuTahun=se[0].label_start.slice(0,4)===se[n-1].label_end.slice(0,4),langkah=Math.ceil(n/6);
  const label=(b,i)=>{const x=tgl(b.label_start),tg=x.getUTCDate();
    if(d.bucket==="day"){const muncul=[1,5,10,15,20,25].includes(tg);
      return muncul?[String(tg),tg===1||i===0?BLN[x.getUTCMonth()]:""]:i===0?[String(tg),BLN[x.getUTCMonth()]]:null}
    if(d.bucket==="week")return i%langkah===0?[tglPendek(b.label_start),""]:null;
    return [BLN[x.getUTCMonth()],(!satuTahun&&(x.getUTCMonth()===0||i===0))?String(x.getUTCFullYear()):""]};
  let batang="",teks="";
  se.forEach((b,i)=>{const h=maks?(b.omzet/maks)*(bawah-atas):0,x=kiri+i*lebar+lebar*0.15,w=Math.max(lebar*0.7,1);
    const emas=isi(b,best)&&b.omzet>0||isi(b,t);
    batang+=`<rect class="bt${emas?" emas":""}" x="${x.toFixed(1)}" y="${(bawah-h).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h,0).toFixed(1)}" rx="1.5"><title>${esc(namaEmber(b))}: ${esc(rp(b.omzet))}, ${esc(b.notas)} nota</title></rect>`;
    const l=label(b,i);if(l){const cx=(kiri+i*lebar+lebar/2).toFixed(1);
      teks+=`<text x="${cx}" y="164" text-anchor="middle">${esc(l[0])}</text>${l[1]?`<text x="${cx}" y="178" text-anchor="middle">${esc(l[1])}</text>`:""}`}});
  const per={day:"hari",week:"minggu",month:"bulan"}[d.bucket]||"hari";
  const judul=`Grafik omzet per ${per}, ${teksRentang(d.from,d.to)}. Tertinggi ${rpPendek(maks)}.${best?` Hari terbaik ${tglPanjang(best)}: ${rp(d.best_day.omzet)}.`:""}`;
  return `<section class="card"><h3>Omzet per ${per}</h3>
  <svg class="grafik" id="rg-grafik" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="rg-grafik-judul" preserveAspectRatio="xMidYMid meet">
    <title id="rg-grafik-judul">${esc(judul)}</title>
    <line class="garis" x1="${kiri}" x2="${W-kiri}" y1="${atas}" y2="${atas}" stroke-dasharray="3 3"></line>
    <text class="ymax" x="${kiri}" y="${atas-8}">${esc(maks?rpPendek(maks):"Rp0")}</text>
    <line class="garis" x1="${kiri}" x2="${W-kiri}" y1="${bawah}" y2="${bawah}"></line>${batang}${teks}</svg>
  <p class="small muted"><span class="kotak emas"></span> Emas = ${d.bucket==="day"?"hari":d.bucket==="week"?"minggu":"bulan"} terbaik dan hari ini</p></section>`}
function vRentang(){const L=P.lap,R=L.rg,d=R.data;
  const kepala=`<section class="card"><div class="head"><h2>Laporan</h2><button type="button" class="btn sm ghost" id="rg-muat"${R.memuat?" disabled":""}>Muat ulang</button></div>${saklar()}
    <div class="cepat" role="group" aria-label="Pilih cepat">${CEPAT.map(c=>`<button type="button" data-cepat="${c[0]}">${c[1]}</button>`).join("")}</div>
    <div class="aksi2"><label for="rg-dari">Dari<input id="rg-dari" type="date" value="${esc(R.dari)}"></label>
    <label for="rg-sampai">Sampai<input id="rg-sampai" type="date" value="${esc(R.sampai)}"></label></div>
    ${R.galat?`<p class="err" role="alert">${esc(R.galat)}</p>`:""}</section>`;
  if(!d)return kepala+(R.memuat?A.kerangka(4):"");
  const unduh=`<section class="card"><button type="button" class="btn ghost" id="rg-unduh"${R.unduh?" disabled":""}>${R.unduh?"Menyiapkan...":"Unduh daftar nota (Excel)"}</button>
    <button type="button" class="btn ghost" id="rg-cetak">Cetak / simpan PDF</button></section>`;
  const cs=d.cash||{},cat=[];
  if(d.hpp_total!=null){cat.push(baris("HPP bahan (perkiraan)","−"+rp(d.hpp_total)));cat.push(baris("Pengeluaran kasir","−"+rp(d.pengeluaran)));
    cat.push(baris("<b>Laba kasar (perkiraan)</b>",`<b>${rp(d.omzet-d.hpp_total-d.pengeluaran)}</b>`));
    cat.push(baris("PPh final UMKM 0,5% (perkiraan)",rp(d.pajak_umkm)));}
  for(const n of d.notes||[])cat.push(baris(`Catatan ${esc(n.day)}`,esc(n.note)));
  cat.push(baris("Nota batal",`${esc(d.voids.count)} nota · ${rp(d.voids.total)}`));
  cat.push(baris("Diskon",`${esc(d.discounts.count)} nota · ${rp(d.discounts.total)}`));
  cat.push(baris("Selisih kas",cs.shifts_with_selisih?`${esc(tanda(cs.total_selisih))} · ${esc(cs.shifts_with_selisih)} dari ${esc(cs.shifts)} shift`:`tidak ada · ${esc(cs.shifts||0)} shift`));
  if(cs.moves_count){cat.push(baris("Ambil kas","−"+rp(cs.ambil_total)));cat.push(baris("Tambah kas","+"+rp(cs.tambah_total)));
    cat.push(`<details class="kas-rinci"><summary>${esc(cs.moves_count)} catatan ambil/tambah kas${cs.moves_count>(cs.moves||[]).length?` (${esc(cs.moves.length)} terbaru)`:""}</summary>
      ${(cs.moves||[]).map(m=>baris(`${esc(tglPendek(hariWita(m.at)))} ${esc(A.waktuHP(m.at))} · ${m.kind==="ambil"?"Ambil":"Tambah"} · ${esc(m.reason)}<span class="small muted"> · ${esc(m.by||"-")}</span>`,
        `${m.kind==="ambil"?"−":"+"}${rp(m.amount)}`)).join("")}</details>`)}
  else cat.push(baris("Ambil / tambah kas","tidak ada"));
  cat.push(baris("Nota offline",`${esc(d.offline.count)} nota${d.offline.mismatch?` · ${esc(d.offline.mismatch)} beda harga`:""}`));
  cat.push(baris("Kode klaim diklaim",`${esc(d.codes.claimed)} dari ${esc(d.codes.issued)}`));
  if(d.pending_voids>0)cat.push(`<p class="warn">${esc(d.pending_voids)} pengajuan batal menunggu keputusanmu di tab Setujui.</p>`);
  const terbaik=d.best_day?`${esc(tglPendek(d.best_day.day))}<span class="small muted"> ${rp(d.best_day.omzet)}</span>`:"-";
  return kepala+unduh+vJamRamai(d.by_hour,"rg-jam")+`<section class="card"><p class="judul-rentang" id="rg-judul">${esc(teksRentang(d.from,d.to))}</p>
    <div class="angka angka2"><div><span class="small muted">Omzet</span><b id="rg-omzet">${rp(d.omzet)}</b></div>
    <div><span class="small muted">Jumlah nota</span><b id="rg-nota">${esc(d.notas)}</b></div>
    <div><span class="small muted">Rata-rata per nota</span><b id="rg-avg">${rp(d.avg)}</b></div>
    <div><span class="small muted">Rata-rata per hari</span><b id="rg-harian">${rp(d.avg_per_day)}</b></div>
    <div class="lebar"><span class="small muted">Hari terbaik</span><b id="rg-terbaik">${terbaik}</b></div></div>
    <p class="small muted">${esc(d.days_elapsed)} hari${d.days_elapsed<d.days_count?` (dari ${esc(d.days_count)} hari, sisanya belum lewat)`:""}</p></section>
  ${grafik(d)}
  <section class="card"><h3>Per metode bayar</h3>${daftarBaris(d.by_method,m=>baris(`${esc(m.name)} · ${esc(m.count)} nota`,rp(m.total)))}</section>
  <section class="card"><h3>Per kasir</h3>${daftarBaris(d.by_cashier,c=>baris(`${esc(c.name||"-")} · ${esc(c.count)} nota`,rp(c.total)))}</section>
  ${vKlaimKasir(d.from,d.to,"rg-klaim")}
  ${vPromo(d.from,d.to,"rg-promo")}
  <section class="card"><h3>Menu terlaris</h3>${daftarBaris(d.top_items,t=>baris(`${esc(t.item)} ${esc(t.variant)} × ${esc(t.qty)}`,rp(t.total)))}</section>
  <section class="card" id="rg-catatan"><h3>Catatan</h3>${cat.join("")}</section>
  ${vStokLaporan(d.stock,"rg-stok")}`}
function bindRentang(){const a=$("rg-dari"),b=$("rg-sampai");
  const ubah=()=>{if(a.value&&b.value)muatRentang(a.value,b.value)};
  if(a)a.onchange=ubah;if(b)b.onchange=ubah;
  document.querySelectorAll("[data-cepat]").forEach(x=>x.onclick=()=>{const c=CEPAT.find(c=>c[0]===x.dataset.cepat);const [d1,d2]=c[2](hariIni());muatRentang(d1,d2)});
  const m=$("rg-muat");if(m)m.onclick=()=>muatRentang()}
/* Saklar Harian | Rentang */
const saklar=()=>`<div class="metode" role="group" aria-label="Jenis laporan">${[["harian","Harian"],["rentang","Rentang"]].map(m=>
  `<button type="button" data-mode="${m[0]}" aria-pressed="${P.lap.mode===m[0]}">${m[1]}</button>`).join("")}</div>`;
function muatMode(){const L=P.lap;if(L.mode==="rentang"){if(!L.rg.memuat)muatRentang()}else if(!L.memuat)muatLaporan()}
const vLaporan=()=>P.lap.mode==="rentang"?vRentang():vHarian();
// Unduh daftar nota rentang sebagai CSV (dibuka Excel/Google Sheets). Sel diawali = + - @ diberi ' supaya tidak dijalankan sebagai rumus.
const selCsv=v=>{let t=String(v??"");if(/^[=+\-@\t\r]/.test(t))t="'"+t;return /[";\n\r]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
const KOLOM_CSV=[["no","Nota"],["waktu","Waktu (WITA)"],["kasir","Kasir"],["metode","Metode"],["status","Status"],["item","Item"],
  ["subtotal","Subtotal"],["diskon","Diskon"],["total","Total"],["tunai_campur","Bagian tunai (campur)"],["offline","Offline"]];
function csvNota(rows){return "\ufeffsep=;\r\n"+[KOLOM_CSV.map(k=>k[1]),...rows.map(r=>KOLOM_CSV.map(k=>k[0]==="offline"?(r.offline?"ya":""):r[k[0]]))]
  .map(b=>b.map(selCsv).join(";")).join("\r\n")}
async function unduhNota(){const R=P.lap.rg;R.unduh=true;segar("laporan");
  try{const rows=await A.rpc("pos_export_notas",{p_from:R.dari,p_to:R.sampai});
    const url=URL.createObjectURL(new Blob([csvNota(rows)],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download=`nota-${R.dari}-sd-${R.sampai}.csv`;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);A.toast(`${rows.length} nota diunduh.`)}
  catch(e){R.galat=A.errMsg(e)}
  R.unduh=false;segar("laporan")}
/* ---------- Atur → Karyawan (SDM, Tahap 19): gaji dari jadwal, lembur disetujui, bonus omzet, ringkasan kru,
   pola jadwal mingguan, kalender 7 hari semua kru, setelan SDM. Tidak ada kasbon (keputusan pemilik 30 Nov & 10 Des). ---------- */
const hariIniWita=()=>new Date(Date.now()+2*36e5).toISOString().slice(0,10);
const geserTgl=(s,n)=>{const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const HARI=["Sen","Sel","Rab","Kam","Jum","Sab","Min"];
const dowIso=s=>((new Date(s+"T00:00:00Z").getUTCDay()+6)%7)+1;
const KY={dari:hariIniWita().slice(0,8)+"01",sampai:hariIniWita(),data:null,sibuk:false,galat:"",minggu:null,mgDari:hariIniWita(),mgSibuk:false,pola:null,libur:null,lbBulan:hariIniWita().slice(0,7)};
async function muatKaryawan(latar){if(KY.sibuk)return;KY.sibuk=true;KY.latar=latar===true;KY.galat="";if(latar!==true)segar("atur");
  try{[KY.data,KY.minggu]=await Promise.all([A.rpc("pos_payroll",{p_from:KY.dari,p_to:KY.sampai}),A.rpc("pos_schedule_week",{p_from:KY.mgDari})]);KY.libur=await A.rpc("pos_leave_rekap",{p_bulan:KY.lbBulan+"-01"});
    [KY.pc,KY.larang,KY.cat,KY.pg,KY.gj]=await Promise.all([A.rpc("pos_absen_pulang_cepat",{p_from:KY.dari,p_to:KY.sampai}).catch(()=>null),A.rpc("pos_libur_larang").catch(()=>[]),
      A.rpc("pos_absen_catatan",{p_from:KY.dari,p_to:KY.sampai}).catch(()=>undefined),A.rpc("pos_pengumuman").catch(()=>undefined),
      A.rpc("pos_gaji_rekap",{p_bulan:hariIniWita().slice(0,8)+"01"}).catch(()=>null),ambilStaf()]);KY.at=Date.now()}catch(e){KY.galat=A.errMsg(e)}
  KY.sibuk=false;
  // Penyegaran di latar tidak menggambar ulang selama ada kolom yang sedang diketik.
  const a=document.activeElement;if(latar===true&&a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.id!=="cari-apa")return;segar("atur")}
async function muatRekapLibur(){try{KY.libur=await A.rpc("pos_leave_rekap",{p_bulan:KY.lbBulan+"-01"})}catch(e){A.toast(A.errMsg(e),"galat")}A.render(true)}
const bulanTeks=b=>new Date(b+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});
const geserBulan=(b,n)=>{const d=new Date(b+"-01T00:00:00Z");d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)};
// Rekap libur per kru (Tahap 22): terpakai dari jatah bulan itu, tanggal-tanggalnya. Ditolak tidak dihitung.
function vRekapLibur(){const L=KY.libur;if(!L)return "";const ini=hariIniWita().slice(0,7);
  const kru=(L.staff||[]).map(s=>{const habis=s.jatah&&s.terpakai>=s.jatah;
    return `<div class="rg"><span><b>${esc(s.name||"-")}</b> · ${s.hari.length?s.hari.map(h=>`${esc(h.day.slice(8))}${h.kind==="sakit"?" (sakit)":""}${h.status==="menunggu"?"?":""}`).join(", "):"belum ada"}</span>
      <span class="lencana ${habis?"merah":"hijau"}">${s.jatah?`${esc(s.terpakai)} dari ${esc(s.jatah)}`:`${esc(s.terpakai)} libur`}${s.lebih?` · ${esc(s.lebih)} lebih`:""}</span></div>`}).join("");
  const atur=(L.staff||[]).map(s=>`<div class="baris-atur"><label for="jt-${esc(s.user_id)}">${esc(s.name||"-")}<input id="jt-${esc(s.user_id)}" inputmode="numeric" autocomplete="off" placeholder="umum (${esc(L.maks)})" value="${s.jatah_khusus==null?"":esc(s.jatah_khusus)}"></label>
    <button type="button" class="btn sm ghost" data-jatah="${esc(s.user_id)}">Simpan</button></div>`).join("");
  return `<section class="card" id="rekap-libur"><h3>Libur ${esc(bulanTeks(L.bulan))}</h3>
    <div class="aksi2"><button type="button" class="btn sm ghost" data-lb="-1">‹ Bulan lalu</button><button type="button" class="btn sm ghost" data-lb="1"${L.bulan>=geserBulan(ini,2)?" disabled":""}>Bulan depan ›</button></div>
    ${kru||`<p class="muted">Belum ada karyawan.</p>`}
    ${A.tanya(`Tanda ? = menunggu persetujuan.`,`Yang bertanda ? sudah ikut dihitung. ${L.maks?`Jatah umum ${esc(L.maks)} libur per orang per bulan`:"Jatah umum tanpa batas"}; sakit/darurat ${L.sakit_dihitung?"ikut":"tidak"} dihitung; sisa ${L.bawa_sisa?"dibawa ke bulan berikutnya":"hangus di akhir bulan"}. Ubah di Karyawan, bagian Aturan lembur, telat, bonus, dan jatah libur.`)}
    ${atur?`<details><summary>Jatah khusus per orang</summary><p class="small muted">Kosongkan untuk memakai jatah umum. Isi 0 untuk tanpa batas.</p>${atur}</details>`:""}</section>`}
async function muatMinggu(){KY.mgSibuk=true;A.render(); // pindah minggu: tanggal hari khusus ikut minggu yang baru
  try{KY.minggu=await A.rpc("pos_schedule_week",{p_from:KY.mgDari})}catch(e){KY.galat=A.errMsg(e)}KY.mgSibuk=false;A.render(true)}
const jamTeks=h=>`${Number(h||0).toLocaleString("id-ID",{maximumFractionDigits:2})} jam`;
const pct=(c,i)=>i?Math.round(c*100/i)+"%":"-";
// Menit (dari 00:00) yang tidak tertutup jadwal kru di antara jam buka; jadwal lewat tengah malam dipotong di 24:00.
function jamKosong(rows,buka,tutup){if(buka==null||tutup==null)return [];
  const a=buka*60,b=(tutup>buka?tutup:24)*60,m=x=>{const [h,i]=x.split(":").map(Number);return h*60+i};
  const seg=rows.filter(r=>!r.off).map(r=>[m(r.start),m(r.end)<=m(r.start)?1440:m(r.end)]).sort((x,y)=>x[0]-y[0]);
  const gap=[];let t=a;for(const [s,e] of seg){if(s>t&&t<b)gap.push([t,Math.min(s,b)]);t=Math.max(t,e)}if(t<b)gap.push([t,b]);
  const f=x=>`${String(Math.floor(x/60)).padStart(2,"0")}.${String(x%60).padStart(2,"0")}`;return gap.map(([x,y])=>`${f(x)}–${f(y)}`)}
function vJadwalMinggu(){const w=KY.minggu;if(!w)return "";const nama={};for(const s of w.staff)nama[s.user_id]=s.name||"-";
  const st=w.settings,hari=w.days.map(d=>{const kerja=d.rows.filter(r=>!r.off),kosong=jamKosong(d.rows,st.open_from,st.open_to);
    const kurang=kerja.length<st.min_kru,pengajuan=d.leave.filter(l=>l.status==="menunggu");
    return `<div class="mg-hari${kurang||kosong.length?" mg-merah":""}"><div class="head"><b>${HARI[dowIso(d.day)-1]} ${esc(tglPendek(d.day))}</b>
      ${d.special?`<span class="lencana kuning">${esc(d.special)}</span>`:d.ramai?`<span class="lencana abu">ramai</span>`:""}</div>
      ${d.rows.map(r=>`<div class="small">${esc(nama[r.user_id]||"-")}: ${r.off?`<b>LIBUR</b>${r.note?` (${esc(r.note)})`:""}`:`${esc(r.start)}–${esc(r.end)}${r.auto?"":" ✎"}`}</div>`).join("")||`<div class="small muted">Belum ada jadwal.</div>`}
      ${pengajuan.map(l=>`<div class="small warn">${esc(nama[l.user_id]||"-")} minta ${esc(l.kind)} (menunggu, lihat Setujui)</div>`).join("")}
      ${kurang?`<p class="warn">Kurang orang: ${kerja.length} dari minimal ${esc(st.min_kru)}.</p>`:""}${kosong.length?`<p class="warn">Jam buka tanpa kru: ${esc(kosong.join(", "))}</p>`:""}</div>`}).join("");
  return `<section class="card" id="kalender"><div class="head"><h3>Jadwal 7 hari</h3><div class="qty"><button type="button" class="btn sm ghost" data-mg="-7" aria-label="Minggu sebelumnya">‹</button>
    <button type="button" class="btn sm ghost" data-mg="7" aria-label="Minggu berikutnya">›</button></div></div>
    ${KY.mgSibuk?A.kerangka(2):hari}
    ${A.tanya(`Merah = kru kurang. ✎ = diubah manual.`,`Merah bila kurang dari ${esc(st.min_kru)} kru atau ada jam buka tanpa kru. Jadwal bertanda ✎ tidak ditimpa pola mingguan.`)}
    <div class="baris-atur at-khusus"><input id="hk-tgl" type="date" value="${esc(KY.mgDari)}" aria-label="Tanggal hari khusus"><input id="hk-nama" maxlength="60" autocomplete="off" placeholder="mis. Konser, tanggal merah" aria-label="Nama hari khusus">
      <label class="cek"><input type="checkbox" id="hk-larang"> Tidak boleh libur</label><button type="button" class="btn sm ghost" id="hk-simpan">Tandai hari khusus</button><button type="button" class="btn sm ghost" id="hk-hapus">Hapus tanda</button></div>
    ${(KY.larang||[]).length?`<p class="small" id="hk-larang-daftar">Tidak boleh libur: ${KY.larang.map(x=>`${esc(tglPendek(x.day))}${x.note?` (${esc(x.note)})`:""}`).join(", ")}</p>`:""}
    <p class="small muted">Hari khusus & Sabtu/Minggu: libur harus diajukan H-${esc(st.libur_h_ramai)}; hari biasa H-${esc(st.libur_h_biasa)}.</p></section>`}
function vPola(s){const p={};for(const x of KY.pola&&KY.pola.u===s.user_id?KY.pola.rows:((KY.minggu&&KY.minggu.staff.find(z=>z.user_id===s.user_id)||{}).pattern||[]))p[x.dow]=x;
  return `<section class="card pola" data-pola-staf="${esc(s.user_id)}"><h3>Jadwal tiap minggu</h3>
    ${A.tanya(`Jam kosong = libur rutin.`,`Jadwal 4 minggu ke depan terisi sendiri dari pola ini.`)}
    ${HARI.map((h,i)=>`<div class="baris-atur"><span class="pola-hari">${h}</span><input type="time" id="pl-m-${esc(s.user_id)}-${i+1}" value="${esc((p[i+1]||{}).start||"")}" aria-label="Mulai ${h} ${esc(s.name)}">
      <input type="time" id="pl-s-${esc(s.user_id)}-${i+1}" value="${esc((p[i+1]||{}).end||"")}" aria-label="Selesai ${h} ${esc(s.name)}"></div>`).join("")}
    <button type="button" class="btn sm" data-pola="${esc(s.user_id)}">Simpan jadwal mingguan</button></section>`}
// Orang di layar Karyawan = akun Kasir (pos_security_status) + angka kerjanya (pos_payroll) + yang baru ada di Gaji.
function daftarOrang(){const m=new Map();for(const x of (SF.data&&SF.data.staff)||[])m.set(x.user_id,{...x});
  for(const x of (KY.data&&KY.data.staff)||[])m.set(x.user_id,{...m.get(x.user_id),...x,kerja:true});
  const a=[...m.values()].sort((x,y)=>(x.role==="pemilik")-(y.role==="pemilik")),d=KY.gj,rata=t=>String(t||"").trim().toLowerCase();
  if(!d)return a;const henti=new Set((d.berhenti||[]).map(o=>o.orang)),akun=new Set((d.akun||[]).map(x=>rata(x.nama)));
  const belum=(d.kru||[]).filter(k=>!k.user_id&&!henti.has(k.orang)).map(k=>({orang:k.orang,name:k.nama,belum:true,punyaAkun:akun.has(rata(k.nama)),
    undangan:((SF.data&&SF.data.invites)||[]).some(i=>rata(i.name)===rata(k.nama))}));
  return [...a.filter(x=>x.role!=="pemilik"),...belum,...a.filter(x=>x.role==="pemilik")]}
const jamTitik=t=>String(t||"").replace(":",".");
const jamAbsen=t=>jamTitik(A.waktuHP(t).slice(-5));
const hariKerja=t=>new Date(new Date(t).getTime()+2*36e5).toISOString().slice(0,10); // sama dengan hariIniWita: hari berganti jam 6 pagi
// Keadaan hari ini: [tanda, warna, keterangan]
function keadaan(s){const jabatan=s.role==="pemilik"?"Pemilik":"Kasir",l=s.last,jd=(s.schedule||[]).find(x=>x.day===hariIniWita());
  if(l&&l.kind==="masuk")return Date.now()-new Date(l.at)<16*36e5?["Masuk","on",`${jabatan}, masuk ${jamAbsen(l.at)}`]:["Belum absen pulang","tg2",`${jabatan}, masuk ${A.waktuHP(l.at)}`];
  if(l&&hariKerja(l.at)===hariIniWita())return ["Sudah pulang","",`${jabatan}, pulang ${jamAbsen(l.at)}`];
  if(s.role==="pemilik"&&(!jd||jd.off))return ["","",s.me?"Pemilik, akun kamu":"Pemilik"];
  if(jd&&jd.off)return ["Libur","",`${jabatan}, libur hari ini`];
  if(!jd)return ["","",s.kerja?`${jabatan}, hari ini tidak ada jadwal`:jabatan];
  const kini=new Date(Date.now()+8*36e5).toISOString().slice(11,16),teks=`${jabatan}, jadwal ${jamTitik(jd.start)} sampai ${jamTitik(jd.end)}`;
  return kini<jd.start?["Belum mulai","",teks]:["Belum absen","tg2",teks]}
const huruf=(n,k)=>`<span class="at-hr ${k}" aria-hidden="true">${esc((String(n||"?").trim()[0]||"?").toUpperCase())}</span>`;
function brOrang(s){const T=P.atur.tuju;
  if(s.belum){const t=s.punyaAkun?["Belum disambung","Akunnya sudah ada, sambungkan ke Gaji",`Sambungkan ${s.name}`]:s.undangan?["Kode belum dipakai","Kode undangan sudah dibuat",`Buat kode baru untuk ${s.name}`]:["Belum terdaftar","Sudah ada di Gaji, belum punya akun",`Daftarkan ${s.name}`];
    return `<button type="button" class="at-br" data-belum="${esc(s.orang)}">${huruf(s.name,"bt")}<span class="at-tx"><b>${esc(s.name)}</b><small>${t[1]}</small><span class="at-aj">${esc(t[2])}</span></span><span class="at-st tg2">${t[0]}</span></button>`}
  const [tanda,k,ket]=keadaan(s),cab=banyakCabang()&&s.role!=="pemilik"&&!cakupanKru(s.user_id).ada;
  return `<button type="button" class="at-br" data-orang="${esc(s.user_id)}" data-ke="karyawan|${esc(s.user_id)}|${esc(T||"")}">${huruf(s.name,k)}<span class="at-tx"><b>${esc(s.name||"Tanpa nama")}</b><small>${esc(ket)}</small>${cab?`<small class="warn">Cabang kerjanya belum dipilih</small>`:""}</span>${tanda?`<span class="at-st ${k}">${tanda}</span>`:""}<i class="at-pn"></i></button>`}
const TUJU={upah:"Upah siapa?",jadwal:"Jadwal siapa?",jatah:"Jatah libur siapa?",absen:"Absen siapa?",jabatan:"Nomor HP siapa?",keluar:"Siapa yang berhenti?"};
const judulRentang=()=>{const a=KY.dari,b=KY.sampai,bln=a.slice(0,7),utuh=a.slice(8)==="01"&&bln===b.slice(0,7)&&(b===geserTgl(geserBulan(bln,1)+"-01",-1)||b===hariIniWita());
  return utuh?bulanTeks(bln):`${tglPendek(a)} sampai ${tglPendek(b)}`};
// Jam mingguan jadi satu kalimat: "Selasa sampai Minggu, 16.00 sampai 23.00".
const NAMA_HARI=["Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
function ringPola(u){const p=(((KY.minggu&&KY.minggu.staff)||[]).find(x=>x.user_id===u)||{}).pattern||[];if(!p.length)return "Belum diatur";
  const d=p.map(x=>x.dow).sort((a,b)=>a-b),sama=p.every(x=>x.start===p[0].start&&x.end===p[0].end),urut=d.length>2&&d[d.length-1]-d[0]===d.length-1;
  const hari=d.length===7?"Setiap hari":urut?`${NAMA_HARI[d[0]-1]} sampai ${NAMA_HARI[d[d.length-1]-1]}`:d.map(x=>NAMA_HARI[x-1]).join(", ");
  return sama?`${hari}, ${jamTitik(p[0].start)} sampai ${jamTitik(p[0].end)}`:`${hari}, jamnya beda-beda`}
function vCaraGaji(d){const st=d.settings;return `<details class="card at-lipat"><summary><b>Cara hitung gaji</b></summary><div class="at-isi">
    <p><b>Gaji bulanan:</b> sebulan penuh dibayar penuh, sebagian bulan dibagi per hari.</p>
    <p><b>Gaji per jam:</b> jam absen yang jatuh di dalam jadwal × upah per jam.</p>
    <p><b>Lembur:</b> dibayar bila kamu perpanjang atau setujui. Sampai ${esc(st.lembur_jam_normal)} jam sehari upah biasa, di atasnya ${rp(st.lembur_rate)} per jam.</p>
    <p><b>Bonus omzet:</b> dibagi menurut jam kerja hari itu.</p></div></details>`}
function vKaryawan(){const G=P.atur,d=KY.data;if(!d&&!KY.sibuk&&!KY.galat)setTimeout(muatKaryawan,0);
  if(G.bag==="baru")return vBaru();
  if(G.org)return vSatuOrang(G.org,G.bag);
  const galat=KY.galat?`<section class="card"><p class="err" role="alert">${esc(KY.galat)}</p><button type="button" class="btn ghost" data-ky-ulang>Coba lagi</button></section>`:"";
  const L={minggu:vJadwalMinggu,libur:vRekapLibur,catatan:()=>vCatatanAbsen()+(d?vIsiAbsen(d):""),rapor:()=>d?vBonusRapor(d):"",login:()=>{if(!LG.data&&!LG.galat)setTimeout(muatLogin,0);return LG.data||LG.galat?vLogin():A.kerangka(3)}}[G.bag];
  if(L)return galat+(d||G.bag==="login"?L():KY.sibuk?A.kerangka(3):"");
  const O=daftarOrang(),KRU=O.filter(x=>x.role!=="pemilik"),BOS=G.tuju==="keluar"||G.tuju==="jatah"?[]:O.filter(x=>x.role==="pemilik"),tunggu=liburMenunggu();
  const daftar=O.length?`<div class="at-tumpuk" id="staf-daftar">${[[KRU,G.tuju?TUJU[G.tuju]:`${KRU.length} karyawan`],[BOS,"Pemilik"]].map(([x,j])=>x.length?`<section class="card at-kl"><h2>${j}</h2>${x.map(brOrang).join("")}</section>`:"").join("")}</div>`:galat||d?"":A.kerangka(4);
  const atas=G.tuju?"":`<button type="button" class="btn at-utama" data-ke="karyawan||baru">${ik("tambah")}Daftarkan karyawan baru</button>
    ${tunggu.length?`<section class="card at-tg"><b>${tunggu.length} permintaan ${tunggu.every(l=>l.kind==="libur")?"libur":"izin"} menunggu</b><span>${tunggu.slice(0,2).map(l=>`${esc(l.name||"-")}, ${esc(tglPendek(l.day))}`).join("; ")}${tunggu.length>2?", dan lainnya":""}</span><button type="button" class="btn" id="ky-setujui">Putuskan</button></section>`:""}`;
  if(G.tuju)return galat+daftar;
  const kosong=d&&!KRU.length?`<section class="card"><p>Belum ada karyawan. Ketuk tombol merah di atas.</p></section>`:"";
  return `<div class="at-dua"><div>${atas+galat+kosong+daftar+vKeamanan()}</div><div>${d?vBulan(d)+vSemuaKru()+vCaraGaji(d)+vAturanKerja(d)+vAturanAbsen():SF.lama?vAdminKolam():""}</div></div>`}
function vBulan(d){const O=d.staff.filter(s=>s.role!=="pemilik"||s.hadir);if(!O.length)return "";
  const ini=KY.dari.slice(0,7)>=hariIniWita().slice(0,7);
  return `<section class="card at-rk" id="ringkas-bulan"><div class="head"><h2>${esc(judulRentang())}</h2><button type="button" class="btn sm ghost" id="ky-ganti" aria-expanded="${!!KY.ganti}">Ganti bulan</button></div>
    ${KY.ganti?`<div class="at-ganti"><div class="aksi2"><button type="button" class="btn ghost" data-ky-bln="-1">Bulan sebelumnya</button><button type="button" class="btn ghost" data-ky-bln="1"${ini?" disabled":""}>Bulan berikutnya</button></div>
      <div class="aksi2"><label for="ky-dari">Dari<input id="ky-dari" type="date" value="${esc(KY.dari)}"></label><label for="ky-sampai">Sampai<input id="ky-sampai" type="date" value="${esc(KY.sampai)}"></label></div></div>`:""}
    ${KY.sibuk&&!KY.latar?A.kerangka(2):O.map(s=>`<button type="button" class="at-rb" data-ke="karyawan|${esc(s.user_id)}|"><b>${esc(s.name||"-")}</b><span><i>${esc(s.hadir??0)}</i>hadir</span><span><i>${esc(s.late??0)}</i>telat</span><span><i>${esc(s.libur??0)}</i>libur</span></button>`).join("")}
    ${A.tanya(`Ketuk nama untuk rinciannya.`,`Rinciannya: sakit, tidak masuk, dan kas kurang. Kru tidak bisa melihat halaman ini.`)}</section>`}
function vSemuaKru(){const w=KY.minggu,c=KY.cat||{},n=x=>(c[x]||[]).length;
  const kurang=w?w.days.filter(x=>x.rows.filter(r=>!r.off).length<w.settings.min_kru).length:0;
  const absen=[n("belum_pulang")&&`${n("belum_pulang")} belum absen pulang`,n("telat")&&`${n("telat")} kali telat`].filter(Boolean).join(", ");
  return `<section class="card at-kl"><h2>Semua karyawan</h2>
    ${br({i:"jadwal",j:"Jadwal minggu ini",t:kurang?`${kurang} hari masih kurang orang`:"Siapa masuk hari apa, hari khusus",ke:"karyawan||minggu",m:1})}
    ${br({i:"jam",j:"Libur bulan ini",t:"Tanggal libur dan jatah tiap orang",ke:"karyawan||libur",m:1})}
    ${br({i:"absen",j:"Catatan absen",t:absen||"Telat, lupa absen, betulkan jam",ke:"karyawan||catatan",m:1})}
    ${br({i:"topi",j:"Bonus dan rapor",t:"Bonus omzet, hasil kerja 7 hari",ke:"karyawan||rapor",m:1})}
    ${br({i:"hp",j:"Riwayat masuk",t:"Siapa membuka Kasir dari HP mana",ke:"karyawan||login",m:1})}</section>`}
function vBonusRapor(d){const st=d.settings,adaBonus=d.bonus_days.filter(b=>b.pool>0);
  const bonus=`<section class="card" id="bonus-hari"><h3>Bonus omzet</h3>${baris("Skema",st.bonus_on?(st.bonus_mode==="lompat"?`≥ ${rp(st.bonus_t1)} ${esc(st.bonus_p1)}%, ≥ ${rp(st.bonus_t2)} ${esc(st.bonus_p2)}% dari omzet`:`${esc(st.bonus_p1)}% dari kelebihan di atas ${rp(st.bonus_t1)}, ${esc(st.bonus_p2)}% di atas ${rp(st.bonus_t2)}`):"mati")}
    ${adaBonus.length?adaBonus.map(b=>baris(`${esc(tglPendek(b.day))} · omzet ${rp(b.omzet)}`,b.gugur?`<span class="warn">gugur (${esc(b.gugur)})</span>`:rp(b.paid))).join(""):`<p class="small muted">Belum ada hari yang mencapai ${rp(st.bonus_t1)}.</p>`}</section>`;
  const R=KY.rapor;
  const rapor=`<section class="card" id="rapor"><h3>Rapor 7 hari</h3>${!R?`<button type="button" class="btn sm ghost" id="rapor-muat">Lihat rapor</button>`:R.map(x=>`<div class="spot-hasil"><b>${esc(x.name||"-")}</b>
    ${baris("Jam kerja · nota · omzet",`${esc(x.hours)} jam · ${esc(x.notas)} · ${rp(x.omzet)}`)}${x.kas_kurang?baris("Kas kurang",rp(x.kas_kurang)):""}
    ${x.spot_late?baris("Hitung mendadak terlambat",`${esc(x.spot_late)}×`):""}${Number(x.spot_minus)<0?baris("Selisih hitung mendadak",rp(x.spot_minus)):""}
    ${x.cart_removed?baris("Item dihapus sebelum Lunas",rp(x.cart_removed)):""}${x.far?baris("Absen jauh dari caravan",`${esc(x.far)}×`):""}</div>`).join("")}</section>`;
  return bonus+rapor}
function vAturanKerja(d){const st=d.settings;
  const n=(k,label,extra="")=>`<label for="sdm-${k}">${label}<input id="sdm-${k}" inputmode="decimal" autocomplete="off" value="${esc(st[k])}"${extra}></label>`;
  const atur=`<section class="card" id="sdm-atur"><details><summary><b>Aturan lembur, telat, bonus, dan jatah libur</b></summary>
    <div class="aksi2">${n("lembur_rate","Tarif lembur (Rp/jam)")}${n("lembur_jam_normal","Jam normal per hari")}${n("telat_menit","Toleransi telat (menit)")}${n("min_kru","Minimal kru per hari")}</div>
    <label class="cek"><input type="checkbox" id="sdm-bonus_on"${st.bonus_on?" checked":""}> Bonus omzet aktif</label>
    <div class="aksi2">${n("bonus_t1","Batas 1 (Rp)")}${n("bonus_p1","Persen 1 (%)")}${n("bonus_t2","Batas 2 (Rp)")}${n("bonus_p2","Persen 2 (%)")}</div>
    <label for="sdm-bonus_mode">Cara hitung bonus<select id="sdm-bonus_mode"><option value="lompat"${st.bonus_mode==="lompat"?" selected":""}>Lompat: persen dari seluruh omzet (sekarang)</option>
      <option value="kelebihan"${st.bonus_mode==="kelebihan"?" selected":""}>Tanpa lompatan: persen hanya dari kelebihan di atas batas</option></select></label>
    <div class="aksi2">${n("libur_h_biasa","Libur hari biasa: minimal H-")}${n("libur_h_ramai","Libur Sabtu/Minggu & hari khusus: H-")}${n("libur_maks","Maks kru libur per hari")}${n("libur_bulan","Jatah libur per orang per bulan (0 = tanpa batas)")}</div>
    ${n("libur_potong","Potongan gaji per hari libur lebih dari jatah (Rp)")}
    ${A.tanya(`0 = tidak boleh libur melebihi jatah.`,`Diisi angka: kru boleh mengajukan, dan bila disetujui gajinya dipotong sebesar itu per hari. Kru bergaji bulanan: potongannya otomatis gaji ÷ (hari bulan itu − jatah liburnya), dibulatkan ke ribuan. Kru melihat aturan ini di HP-nya sebelum mengajukan.`)}
    <label class="cek"><input type="checkbox" id="sdm-libur_bulan_sakit"${st.libur_bulan_sakit?" checked":""}> Sakit/darurat ikut dihitung dalam jatah libur</label>
    <label class="cek"><input type="checkbox" id="sdm-libur_bawa_sisa"${st.libur_bawa_sisa?" checked":""}> Sisa libur dibawa ke bulan berikutnya (tidak dicentang = hangus)</label>
    <button type="button" class="btn sm" id="sdm-simpan">Simpan aturan</button></details></section>`;
  return atur}
// Setelan absen dulu bercampur di Laci kas; sekarang di Karyawan bersama lokasinya.
function vAturanAbsen(){return `<details class="card at-lipat" id="aturan-absen"><summary><b>Aturan dan lokasi absen</b></summary><div class="at-isi">${saklarAturan(["absen_hp_terdaftar","absen_offline","pengingat_pulang"])}
    <div id="lokasi"><h3>Lokasi karavan</h3>${A.tanya(`${A.gbr("lokasi")}Tekan saat kamu di karavan.`,`Absen lebih dari 200 m dari sini ditandai "jauh".`)}
    <button type="button" class="btn ghost" id="lok-simpan">Simpan lokasi karavan (di sini)</button></div></div></details>`}
// Satu orang: semua yang bisa diatur untuknya, satu baris satu urusan.
const BAG={upah:"Upah",jadwal:"Jadwal",jatah:"Jatah libur",absen:"Absen",jabatan:"Jabatan dan nomor HP",keluar:"Keluarkan"};
function vSatuOrang(u,bag){const s=daftarOrang().find(x=>x.user_id===u),id=esc(u);
  if(!s)return KY.sibuk||!SF.data?A.kerangka(3):`<section class="card"><p>Orang ini sudah tidak ada di daftar.</p></section>`;
  const nama=esc(s.name||"Tanpa nama"),L=((KY.libur&&KY.libur.staff)||[]).find(x=>x.user_id===u),tl=x=>x.name===s.name;
  if(!s.kerja&&bag&&!["jabatan","keluar"].includes(bag))return KY.galat?`<section class="card"><p class="err" role="alert">${esc(KY.galat)}</p><button type="button" class="btn ghost" data-ky-ulang>Coba lagi</button></section>`:A.kerangka(3);
  if(bag==="upah")return `<section class="card"><h3>Pilih salah satu</h3>
      <label for="up-${id}">Upah per jam (Rp)<input id="up-${id}" inputmode="numeric" autocomplete="off" value="${s.hourly==null?"":esc(s.hourly)}" placeholder="belum diisi" aria-label="Upah per jam ${nama}"></label>
      <button type="button" class="btn" data-upah="${id}">Simpan upah</button>
      <label for="gb-${id}">Gaji per bulan (Rp)<input id="gb-${id}" inputmode="numeric" autocomplete="off" value="${s.monthly==null?"":esc(s.monthly)}" placeholder="kosong = dibayar per jam" aria-label="Gaji per bulan ${nama}"></label>
      <button type="button" class="btn" data-gaji-bulan="${id}">Simpan gaji bulanan</button>
      ${A.tanya(`Gaji per bulan yang dipakai bila diisi.`,`Untuk kembali per jam: kosongkan gaji per bulan, lalu simpan.`)}</section>
    <section class="card karyawan" data-staf="${id}"><h3>Hitungan ${esc(judulRentang())}</h3>
      ${s.monthly?baris("Gaji per bulan",`${rp(s.monthly)} · rentang ini ${rp(s.base)}`):""}${baris("Jam di jadwal",jamTeks(s.hours))}${s.worked_hours!==s.hours?baris("Jam absen seluruhnya",jamTeks(s.worked_hours)):""}
      ${s.ot_hours?baris("Lembur disetujui",`${jamTeks(s.ot_hours)}${s.ot_pay?` · tarif lembur ${rp(s.ot_pay)}`:""}`):""}${s.bonus?baris("Bonus omzet",rp(s.bonus)):""}
      ${s.potong_libur?baris(`Potongan libur lebih (${(s.libur_lebih||[]).map(d=>esc(tglPendek(d))).join(", ")})`,`-${rp(s.potong_libur)}`):""}${baris("<b>Gaji menurut absen</b>",`<b>${rp(s.gross)}</b>`)}
      ${s.ot_pending?`<p class="warn">${esc(s.ot_pending)} hari ada jam di luar jadwal menunggu keputusanmu di Setujui.</p>`:""}
      <button type="button" class="btn ghost" data-ke-gaji="${id}">Buka Gaji: tip, uang muka, slip</button></section>`;
  if(bag==="jadwal")return vPola(s)+`<section class="card"><h3>Ubah satu hari saja</h3>
      <label for="jd-h-${id}">Tanggal<input id="jd-h-${id}" type="date" value="${esc(hariIniWita())}" aria-label="Hari jadwal ${nama}"></label>
      <div class="aksi2"><label for="jd-m-${id}">Mulai<input id="jd-m-${id}" type="time" value="16:00" aria-label="Jam mulai ${nama}"></label><label for="jd-s-${id}">Selesai<input id="jd-s-${id}" type="time" value="23:00" aria-label="Jam selesai ${nama}"></label></div>
      <div class="aksi2"><button type="button" class="btn" data-jadwal="${id}">Ubah hari itu</button><button type="button" class="btn ghost" data-jadwal-hapus="${id}">Libur hari itu</button></div></section>
    <section class="card"><h3>7 hari ke depan</h3>${(s.schedule||[]).length?s.schedule.map(j=>baris(`${NAMA_HARI[dowIso(j.day)-1]} ${esc(tglPendek(j.day))}`,j.off?"libur":`${esc(jamTitik(j.start))} sampai ${esc(jamTitik(j.end))}`)).join(""):`<p class="muted">Belum ada jadwal.</p>`}</section>`;
  if(bag==="jatah")return `<section class="card"><h3>Jatah libur ${nama}</h3><label for="jt-${id}">Hari libur per bulan<input id="jt-${id}" inputmode="numeric" autocomplete="off" placeholder="${KY.libur&&KY.libur.maks?`ikut jatah umum: ${esc(KY.libur.maks)} hari`:"ikut jatah umum: tanpa batas"}" value="${!L||L.jatah_khusus==null?"":esc(L.jatah_khusus)}"></label>
      <button type="button" class="btn" data-jatah="${id}">Simpan jatah</button><p class="small muted">Kosongkan untuk ikut jatah umum. Isi 0 untuk tanpa batas.</p></section>
    ${L?`<section class="card"><h3>Dipakai ${esc(bulanTeks(KY.libur.bulan))}</h3><p><b>${esc(L.terpakai)}${L.jatah?` dari ${esc(L.jatah)}`:""} hari.</b></p>${L.hari.length?L.hari.map(h=>baris(`${NAMA_HARI[dowIso(h.day)-1]} ${esc(tglPendek(h.day))}`,`${h.kind==="sakit"?"sakit":"libur"}${h.status==="menunggu"?", menunggu keputusanmu":""}`)).join(""):`<p class="muted">Belum mengambil libur.</p>`}
      ${br({i:"jam",j:"Libur semua orang",t:"Lihat bulan lain dan orang lain",ke:"karyawan||libur",m:1})}</section>`:""}`;
  if(bag==="absen"){const pc=(KY.pc||[]).filter(x=>x.user_id===u);
    return `<section class="card"><h3>${esc(judulRentang())}</h3>${baris("Hadir",`${esc(s.hadir??0)} hari`)}${baris("Terlambat",`${esc(s.late??0)} kali`)}${KY.pc?baris("Pulang cepat",pc.length?`${pc.length} kali (${pc.map(x=>`${esc(tglPendek(x.day))} ${esc(x.menit)} menit`).join(", ")})`:"tidak pernah"):""}
      ${baris("Sakit",`${esc(s.sakit??0)} hari`)}${baris("Tidak masuk tanpa kabar",s.mangkir?`<span class="warn">${esc(s.mangkir)} hari</span>`:"tidak pernah")}</section>
      <section class="card"><h3>Hasil kerja</h3>${baris("Kas kurang di shift-nya",s.kas_kurang?`-${rp(Math.abs(s.kas_kurang))}`:"tidak ada")}${baris("Waste dicatat",rp(s.waste))}${s.claims?baris("QR nota diklaim pembeli",`${pct(s.claims.claimed,s.claims.issued)} (${esc(s.claims.claimed)} dari ${esc(s.claims.issued)})`):""}</section>
      ${vCatatanAbsen(tl)}${vIsiAbsen({staff:[s]},true)}`}
  if(bag==="jabatan")return `<section class="card" data-kartu-orang="${id}">${baris("Jabatan",s.role==="pemilik"?"Pemilik":"Kasir")}${baris("Nomor HP",s.phone?esc(s.phone):`<span class="warn">belum diisi</span>`)}${baris("Terakhir masuk",s.last_seen?esc(A.waktuHP(s.last_seen)):"belum pernah")}${s.open_shift?baris("Shift","sedang terbuka"):""}${vCabangKru(s)}</section>`+vAdminKolam();
  if(bag==="keluar")return s.role!=="kasir"?`<section class="card"><p>Pemilik tidak bisa dikeluarkan dari sini.</p></section>`:`<section class="card" data-kartu-orang="${id}"><p>Akses ${nama} ke Kasir langsung mati dan shift terbukanya ditutup. Nota dan absennya tetap tersimpan.</p>
      <label for="kel-alasan">Alasan<input id="kel-alasan" maxlength="150" autocomplete="off" placeholder="mis. berhenti kerja"></label>
      <label class="cek"><input type="checkbox" id="kel-hp" checked> Blokir juga HP yang dia daftarkan (HP pribadi)</label>
      ${SF.galat?`<p class="err" role="alert">${esc(SF.galat)}</p>`:""}
      <button type="button" class="btn at-utama" data-keluarkan="${id}"${SF.sibuk?" disabled":""}>Ya, keluarkan ${nama}</button><button type="button" class="btn ghost" id="kel-batal">Batal</button></section>`;
  const [tanda,k,ket]=keadaan(s),jt=L&&(L.jatah?`${L.jatah} hari sebulan, sudah dipakai ${L.terpakai}`:`Tanpa batas, sudah dipakai ${L.terpakai}`),it=(i,j,t,b)=>br({i,j,t,ke:`karyawan|${u}|${b}`,m:1});
  return `<div class="at-dua"><div><section class="card at-prf">${huruf(s.name,k+" bs")}<div><b>${s.role==="pemilik"?"Pemilik":"Kasir"}</b><p class="muted">${esc(ket.replace(/^(Pemilik|Kasir), /,"").replace(/^./,c=>c.toUpperCase()))}</p></div>${tanda?`<span class="at-st ${k}">${tanda}</span>`:""}</section>
    ${s.kerja?`<div class="at-tiga" aria-label="${esc(judulRentang())}"><div><b>${esc(s.hadir??0)}</b>hadir</div><div><b>${esc(s.late??0)}</b>telat</div><div><b>${esc(s.libur??0)}</b>libur</div></div>
    ${s.mangkir||s.sakit||s.kas_kurang?`<section class="card">${s.sakit?baris("Sakit",`${esc(s.sakit)} hari`):""}${s.mangkir?baris("Tidak masuk tanpa kabar",`<span class="warn">${esc(s.mangkir)} hari</span>`):""}${s.kas_kurang?baris("Kas kurang",`-${rp(Math.abs(s.kas_kurang))}`):""}</section>`:""}`:""}</div>
    <div><section class="card at-kl"><h2>Atur ${nama}</h2>
    ${it("gaji","Upah",s.monthly?"Dibayar per bulan":s.hourly?"Dibayar per jam":s.kerja?"Belum diisi":"Per jam atau per bulan","upah")}${it("jadwal","Jadwal",ringPola(u),"jadwal")}${it("jam","Jatah libur",jt||"Hari libur per bulan","jatah")}
    ${it("absen","Absen","Riwayat masuk dan pulang, betulkan jam","absen")}${SF.data?it("topi","Jabatan dan nomor HP",`${s.role==="pemilik"?"Pemilik":"Kasir"}, nomor ${s.phone?"sudah diisi":"belum diisi"}`,"jabatan"):""}
    <button type="button" class="at-br" data-ke-gaji="${id}">${ik("nota","mr")}<span class="at-tx"><b>Slip gaji</b><small>Lihat atau kirim slip bulan ini</small></span><i class="at-pn"></i></button></section>
    ${s.role==="kasir"&&SF.data?`<section class="card at-kl"><h2>Kalau sudah berhenti</h2>${br({i:"keluar",j:"Keluarkan dari Kasir",t:"Aksesnya dimatikan, laporannya tetap ada",ke:`karyawan|${u}|keluar`,m:2})}</section>`:""}</div></div>`}
/* ---------- Atur → Gaji: rekap per bulan, isian manual (kru boleh belum punya akun), tanda dibayar. Hitungannya di database
   (pos_gaji_rekap); tidak menulis ke Dompet. ---------- */
const GJ_JENIS=[["lembur","Lembur"],["tip","Tip"],["tambahan","Tambahan"],["ambil","Uang muka"],["libur","Libur"],["libur_raya","Libur hari raya"]];
const gjNama=Object.fromEntries(GJ_JENIS);
// tanggal 1-5 biasanya masih mengurus gaji bulan lalu
const gjBulanAwal=()=>{const h=hariIniWita();return Number(h.slice(8))<=5?geserBulan(h.slice(0,7),-1):h.slice(0,7)};
const gjAkhir=b=>geserTgl(geserBulan(b,1)+"-01",-1);
const gjForm=b=>{const h=hariIniWita();return {id:null,orang:[],jenis:"lembur",day:h.slice(0,7)===b?h:gjAkhir(b),jam:"",jumlah:"",kali:"",dari:"",ket:""}};
const GJ={bulan:gjBulanAwal(),data:null,sibuk:false,galat:"",f:null,buka:{},surat:{},slip:null}; // surat: hanya di layar ini, hilang bila halaman dimuat ulang
const gjSlipTutup=()=>{if(GJ.slip&&GJ.slip.url)URL.revokeObjectURL(GJ.slip.url);GJ.slip=null};
let slipMuat=null;
const muatSlip=()=>slipMuat||(slipMuat=new Promise((ya,no)=>{const s=document.createElement("script");s.src="slip-gaji.js";s.onload=()=>ya(window.KasirSlipGaji);s.onerror=()=>{slipMuat=null;s.remove();no(new Error("Slip belum termuat. Cek sinyal lalu coba lagi."))};document.head.append(s)}));
async function muatGaji(){const b=GJ.bulan;gjSlipTutup();GJ.sibuk=true;GJ.galat="";if(!GJ.f)GJ.f=gjForm(b);A.render();
  try{const d=await A.rpc("pos_gaji_rekap",{p_bulan:b+"-01"});if(b!==GJ.bulan)return;GJ.data=d}
  catch(e){if(b!==GJ.bulan)return;const m=A.errMsg(e);GJ.galat=/pos_gaji_rekap|schema cache/i.test(m+" "+(e&&e.message||""))?"Rekap gaji belum dipasang di database.":m}
  GJ.sibuk=false;A.render();
  if(GJ.tuju){const e=document.querySelector(`[data-gj-orang="${CSS.escape(GJ.tuju)}"]`);GJ.tuju=null;if(e)e.scrollIntoView({block:"start"})}}
const gjAngka=x=>{const v=digit(x);return v===""?null:Number(v)};
const gjJam=n=>Number(n).toLocaleString("id-ID",{maximumFractionDigits:2});
function gjNilai(c){if(c.jenis==="lembur")return `${gjJam(c.jam)} jam`;if(c.jenis==="libur"||c.jenis==="libur_raya")return "";
  return rp(c.nilai)+(c.dari?` (${c.kali} dari ${c.dari} kali × ${rp(c.jumlah)})`:"")}
function gjSlip(k){const c=j=>k.catatan.filter(x=>x.jenis===j&&!x.absen),tg=a=>a.map(x=>tglPendek(x.day)).join(", ");
  return [`Rincian gaji ${bulanTeks(GJ.data.bulan)}`,k.nama,"",
    `Gaji pokok: ${rp(k.pokok)}${k.hari_kerja<k.hari_bulan?` (${k.hari_kerja} dari ${k.hari_bulan} hari)`:""}`,
    k.lembur>0&&`Lembur ${gjJam(k.lembur_jam)} jam: ${rp(k.lembur)}${c("lembur").length?` (${c("lembur").map(x=>`${tglPendek(x.day)}: ${gjJam(x.jam)} jam`).join(", ")})`:""}`,
    k.bonus>0&&`Bonus omzet: ${rp(k.bonus)}`,k.tambahan>0&&`Tambahan: ${rp(k.tambahan)}`,k.tip>0&&`Tip: ${rp(k.tip)}`,
    k.potong>0&&`Potongan ${k.libur_lebih} hari libur lebih dari jatah: -${rp(k.potong)}`,`Total: ${rp(k.total)}`,
    k.ambil>0&&`Sudah diambil: -${rp(k.ambil)} (${tg(c("ambil"))})`,`${k.dibayar_at?"Dibayar":"Akan dibayar"}: ${rp(k.bayar)}`,
    `Libur: ${k.libur.length}${k.jatah?` dari ${k.jatah}`:""} hari${k.libur.length?` (${k.libur.map(tglPendek).join(", ")})`:""}`,
    !k.dibayar_at&&"\nMasih sementara, bisa berubah."].filter(x=>x!==false&&x!==undefined).join("\n").trim()}
function vGajiForm(d){const f=GJ.f,kru=d.kru.filter(k=>!k.dibayar_at&&k.aktif),j=f.jenis;if(!kru.length)return "";
  const isi=j==="lembur"?`<label for="gj-jam">Berapa jam lembur<input id="gj-jam" inputmode="decimal" autocomplete="off" placeholder="mis. 2 atau 1,5" value="${esc(f.jam)}"></label>`
    :j==="libur"||j==="libur_raya"?`<p class="small muted">${j==="libur"?"Memakai jatah libur bulan ini.":"Tidak memakai jatah dan tidak dipotong."}</p>`
    :`<label for="gj-jumlah">${j==="tambahan"?"Jumlah penuh":"Jumlah"} per orang (Rp)<input id="gj-jumlah" inputmode="numeric" autocomplete="off" value="${esc(f.jumlah)}"></label>
    ${j==="tambahan"?`<div class="aksi2"><label for="gj-kali">Sudah berapa kali<input id="gj-kali" inputmode="numeric" autocomplete="off" placeholder="kosong = penuh" value="${esc(f.kali)}"></label><label for="gj-dari">Dari berapa kali<input id="gj-dari" inputmode="numeric" autocomplete="off" placeholder="mis. 9" value="${esc(f.dari)}"></label></div>`:""}`;
  return `<section class="card" id="gaji-catat"><h2>${f.id?"Ubah catatan":"Catat"}</h2>
    <div class="metode" role="group" aria-label="Yang dicatat">${GJ_JENIS.map(([k,l])=>`<button type="button" data-gj-jenis="${k}" aria-pressed="${j===k}">${l}</button>`).join("")}</div>
    ${f.id?`<p><b>${esc((d.kru.find(k=>k.orang===f.orang[0])||{}).nama||"")}</b></p>`:`<fieldset class="gj-kru"><legend>Untuk siapa</legend>${kru.map(k=>`<label class="cek"><input type="checkbox" data-gj-kru="${esc(k.orang)}"${f.orang.includes(k.orang)?" checked":""}> ${esc(k.nama)}</label>`).join("")}</fieldset>`}
    <label for="gj-day">Tanggal buka toko<input id="gj-day" type="date" min="${esc(d.bulan)}-01" max="${esc(gjAkhir(d.bulan))}" value="${esc(f.day)}"></label>${isi}
    <label for="gj-ket">Keterangan (boleh kosong)<input id="gj-ket" maxlength="120" autocomplete="off" value="${esc(f.ket)}"></label>
    <div class="aksi2"><button type="button" class="btn" id="gj-simpan"${GJ.sibuk?" disabled":""}>Simpan</button>${f.id?`<button type="button" class="btn ghost" id="gj-batal">Batal ubah</button>`:""}</div></section>`}
function vGajiOrang(k,d){const u=k?k.orang:"baru",v=k||{nama:"",gaji:null,jatah_orang:null,masuk:null,user_id:null},akun=d.akun||[];
  return `<label for="go-nama-${u}">Nama<input id="go-nama-${u}" maxlength="60" autocomplete="off" value="${esc(v.nama)}"></label>
    <div class="aksi2"><label for="go-gaji-${u}">Gaji per bulan (Rp)<input id="go-gaji-${u}" inputmode="numeric" autocomplete="off" value="${v.gaji==null?"":esc(v.gaji)}"></label>
    <label for="go-jatah-${u}">Jatah libur per bulan<input id="go-jatah-${u}" inputmode="numeric" autocomplete="off" placeholder="umum" value="${v.jatah_orang==null?"":esc(v.jatah_orang)}"></label></div>
    <label for="go-masuk-${u}">Mulai kerja (isi untuk kru baru)<input id="go-masuk-${u}" type="date" value="${esc(v.masuk||"")}"></label>
    ${akun.length||v.user_id?`<label for="go-akun-${u}">Akun Kasir<select id="go-akun-${u}"><option value="">Belum disambungkan</option>${v.user_id?`<option value="${esc(v.user_id)}" selected>Tersambung</option>`:""}${akun.map(a=>`<option value="${esc(a.user_id)}">${esc(a.nama||"-")}</option>`).join("")}</select></label>`:""}
    <button type="button" class="btn sm" data-go-simpan="${u}">${k?"Simpan data kru":"Tambah kru"}</button>`}
function vGajiSlip(k){const u=esc(k.orang),s=GJ.slip&&GJ.slip.orang===k.orang?GJ.slip:null;
  return `<details data-gj-buka="s-${u}"${GJ.buka["s-"+k.orang]?" open":""}><summary>Slip bergambar</summary><div class="gj-data">
    <label for="gj-surat-${u}">Pesan untuk ${esc(k.nama)}<textarea id="gj-surat-${u}" data-gj-surat="${u}" maxlength="200" rows="4" placeholder="${esc(gjSuratAwal(k))}">${esc(GJ.surat[GJ.bulan+k.orang]||"")}</textarea></label>
    <button type="button" class="btn sm" data-gj-slip="${u}"${s&&s.sibuk?" disabled":""}>${s&&s.sibuk?"Menggambar slip…":s?"Gambar ulang":"Buat slip"}</button>
    ${s&&s.url?`<img class="gj-slip" src="${esc(s.url)}" alt="Slip gaji ${esc(k.nama)}, dibayar ${esc(rp(k.bayar))}">
      ${k.dibayar_at?"":`<p class="warn">Bertanda contoh karena gajinya belum ditandai dibayar.</p>`}
      <div class="aksi2"><button type="button" class="btn" data-gj-bagi>Bagikan</button><a class="btn ghost gj-wa" href="${esc(s.url)}" download="${esc(s.nama)}">Simpan gambar</a></div>`:""}</div></details>`}
const gjSuratAwal=k=>`Makasih sudah menjaga karavan bulan ini, ${k.nama}.`;
function vGajiKartu(k,d){const u=esc(k.orang),bayar=!!k.dibayar_at,adaAbsen=k.catatan.some(c=>c.absen);
  return `<section class="card gj-orang" data-gj-orang="${u}"><div class="head"><h2>${esc(k.nama)}</h2><span class="lencana ${bayar?"hijau":"kuning"}">${bayar?`dibayar ${esc(tglPendek(new Date(new Date(k.dibayar_at).getTime()+288e5).toISOString().slice(0,10)))}`:"sementara"}</span></div>
    ${k.gaji==null&&!k.user_id?`<p class="warn">Gaji per bulan belum diisi. Buka "Data kru" di bawah.</p>`:""}
    <div>${baris(`Gaji pokok${k.hari_kerja<k.hari_bulan?` (${esc(k.hari_kerja)} dari ${esc(k.hari_bulan)} hari)`:""}`,rp(k.pokok))}
    ${k.lembur>0?baris(`Lembur ${esc(gjJam(k.lembur_jam))} jam`,rp(k.lembur)):""}${k.bonus>0?baris("Bonus omzet",rp(k.bonus)):""}${k.tambahan>0?baris("Tambahan",rp(k.tambahan)):""}${k.tip>0?baris("Tip",rp(k.tip)):""}
    ${k.potong>0?baris(`Libur lebih ${esc(k.libur_lebih)} hari`,`-${rp(k.potong)}`):""}${k.ambil>0?baris("Total",rp(k.total))+baris("Sudah diambil",`-${rp(k.ambil)}`):""}</div>
    <div class="total"><span>${bayar?"Dibayar":"Sisa dibayar"}</span><b${k.sisa<0?` class="kurang"`:""}>${rp(k.bayar)}</b></div>
    <p class="small muted">Libur ${esc(k.libur.length)}${k.jatah?` dari ${esc(k.jatah)}`:""} hari${k.libur.length?`: ${k.libur.map(x=>esc(tglPendek(x))).join(", ")}`:""}.</p>
    ${k.sisa<0?`<p class="warn">Uang yang diambil sudah melebihi gajinya bulan ini.</p>`:""}
    ${k.catatan.length?`<details data-gj-buka="c-${u}"${GJ.buka["c-"+k.orang]?" open":""}><summary>Catatan (${k.catatan.length})</summary>${k.catatan.map(c=>`<div class="gj-cat"><span><b>${esc(tglPendek(c.day))}</b> ${esc(gjNama[c.jenis])}${gjNilai(c)?` · ${esc(gjNilai(c))}`:""}${c.ket?`<br><span class="small muted">${esc(c.ket)}</span>`:""}${c.absen?`<br><span class="small warn">Tidak dihitung: tanggal ini sudah tercatat di absen.</span>`:""}</span>
      ${bayar?"":`<span class="gj-aksi"><button type="button" class="btn sm ghost" data-gj-ubah="${esc(c.id)}">Ubah</button><button type="button" class="btn sm ghost" data-gj-hapus="${esc(c.id)}" aria-label="Hapus ${esc(gjNama[c.jenis])} ${esc(tglPendek(c.day))} ${esc(k.nama)}">Hapus</button></span>`}</div>`).join("")}</details>`:""}
    ${bayar?"":`<details data-gj-buka="d-${u}"${GJ.buka["d-"+k.orang]?" open":""}><summary>Data kru</summary><div class="gj-data">${vGajiOrang(k,d)}
      <div class="baris-atur"><input id="gj-jt-${u}" inputmode="numeric" autocomplete="off" placeholder="sama seperti biasa" value="${k.jatah_bulan==null?"":esc(k.jatah_bulan)}" aria-label="Jatah libur khusus ${esc(bulanTeks(d.bulan))} untuk ${esc(k.nama)}"><button type="button" class="btn sm ghost" data-gj-jatah="${u}">Simpan jatah bulan ini saja</button></div>
      <button type="button" class="btn sm ghost" data-gj-berhenti="${u}">Sudah tidak bekerja</button></div></details>`}
    ${vGajiSlip(k)}
    <div class="aksi2"><a class="btn ghost gj-wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(gjSlip(k))}">Kirim ke WA</a>
      ${bayar?`<button type="button" class="btn ghost" data-gj-buka-lagi="${u}">Batalkan tanda</button>`:`<button type="button" class="btn" data-gj-bayar="${u}"${GJ.sibuk?" disabled":""}>Sudah dibayar</button>`}</div></section>`}
function vGaji(){const d=GJ.data;if(!d&&!GJ.sibuk&&!GJ.galat)setTimeout(muatGaji,0);
  const ini=hariIniWita().slice(0,7),jm=(f)=>d.kru.reduce((a,k)=>a+Number(f(k)),0),blm=d?d.kru.filter(k=>!k.dibayar_at):[];
  const kepala=`<section class="card" id="gaji-ringkas"><div class="head"><h2>Gaji ${esc(bulanTeks(GJ.bulan))}</h2><div class="qty"><button type="button" class="btn sm ghost" data-gj-bln="-1" aria-label="Bulan sebelumnya">‹</button><button type="button" class="btn sm ghost" data-gj-bln="1" aria-label="Bulan berikutnya"${GJ.bulan>=ini?" disabled":""}>›</button></div></div>
    ${GJ.galat?`<p class="err" role="alert">${esc(GJ.galat)}</p><button type="button" class="btn sm ghost" id="gj-ulang">Coba lagi</button>`:""}
    ${d&&d.kru.length?`<div class="total"><span>Masih harus dibayar</span><b>${rp(blm.reduce((a,k)=>a+Math.max(Number(k.bayar),0),0))}</b></div>
    <div>${d.kru.map(k=>baris(`<b>${esc(k.nama)}</b>${k.dibayar_at?" · dibayar":""}`,`<b>${rp(k.bayar)}</b>`)).join("")}</div>
    <div>${baris("Total gaji semua kru",rp(jm(k=>k.total)))}${jm(k=>k.ambil)?baris("Sudah diambil",rp(jm(k=>k.ambil))):""}${blm.length<d.kru.length?baris("Sudah ditandai dibayar",`${d.kru.length-blm.length} dari ${d.kru.length} kru`):""}${baris("Bonus omzet",d.bonus_on?"menyala, ikut dihitung":"mati, tidak dihitung")}</div>
    <button type="button" class="btn sm ghost" id="gj-bonus">Atur bonus omzet</button>
    ${A.tanya(`${blm.length?"Angka sementara sampai akhir bulan.":"Tidak otomatis masuk Dompet Koi."}`,`Hanya pemilik yang bisa membuka ini. Gaji di sini tidak otomatis tercatat di Dompet Koi.`)}`:""}</section>`;
  if(!d)return kepala+(GJ.sibuk?A.kerangka(3):"");
  return kepala+(d.kru.length?"":`<section class="card">${A.tanya(`Belum ada kru bulan ini. Tambahkan di bawah.`,`Kru tidak perlu punya akun Kasir.`)}</section>`)+vGajiForm(d)+d.kru.map(k=>vGajiKartu(k,d)).join("")
    +`<section class="card" id="gaji-tambah"><details data-gj-buka="baru"${GJ.buka.baru||!d.kru.length?" open":""}><summary>Tambah kru</summary><div class="gj-data">${vGajiOrang(null,d)}</div></details>
    ${d.berhenti.length?`<details data-gj-buka="henti"${GJ.buka.henti?" open":""}><summary>Sudah tidak bekerja (${d.berhenti.length})</summary>${d.berhenti.map(o=>`<div class="gj-cat"><span>${esc(o.nama)}</span></div>`).join("")}</details>`:""}</section>`}
function bindGaji(){const f=GJ.f,d=GJ.data,semua=(q,fn)=>document.querySelectorAll(q).forEach(b=>b.onclick=()=>fn(b)),kru=id=>d.kru.find(k=>k.orang===id);
  const kerja=async(fn,p,teks,sesudah)=>{if(GJ.sibuk)return;GJ.sibuk=true;A.render();
    try{await A.rpc(fn,p);A.toast(teks);if(sesudah)sesudah()}catch(e){A.toast(A.errMsg(e),"galat");GJ.sibuk=false;A.render();return}await muatGaji()};
  semua("[data-gj-bln]",b=>{GJ.bulan=geserBulan(GJ.bulan,Number(b.dataset.gjBln));GJ.data=null;GJ.f=gjForm(GJ.bulan);GJ.buka={};muatGaji()});
  const bo=$("gj-bonus");if(bo)bo.onclick=async()=>{pergi("karyawan");if(!KY.data)await muatKaryawan();bukaLipat("sdm-atur")};
  const ul=$("gj-ulang");if(ul)ul.onclick=muatGaji;
  semua("[data-gj-buka]>summary",b=>{const e=b.parentElement;GJ.buka[e.dataset.gjBuka]=!e.open}); // bukan ontoggle: itu juga menyala saat layar digambar ulang
  if(!d)return;
  for(const k of ["jam","jumlah","kali","dari","ket","day"]){const e=$("gj-"+k);if(e)e.oninput=()=>{f[k]=e.value}}
  document.querySelectorAll("[data-gj-kru]").forEach(c=>c.onchange=()=>{const u=c.dataset.gjKru;f.orang=c.checked?[...f.orang,u]:f.orang.filter(x=>x!==u)});
  document.querySelectorAll("[data-gj-surat]").forEach(t=>t.oninput=()=>{GJ.surat[GJ.bulan+t.dataset.gjSurat]=t.value});
  semua("[data-gj-slip]",async b=>{const k=kru(b.dataset.gjSlip),s={orang:k.orang,sibuk:true};gjSlipTutup();GJ.slip=s;A.render();
    try{const blob=await (await muatSlip()).buat(k,d,(GJ.surat[GJ.bulan+k.orang]||"").trim()||gjSuratAwal(k),bulanTeks(d.bulan));if(GJ.slip!==s)return;
      s.nama=`${k.dibayar_at?"":"CONTOH-"}Gaji-${bulanTeks(d.bulan)}-${k.nama}.png`.replace(/[^\p{L}\p{N}.-]+/gu,"-");s.file=new File([blob],s.nama,{type:"image/png"});s.url=URL.createObjectURL(blob);s.sibuk=false}
    catch(e){if(GJ.slip!==s)return;GJ.slip=null;A.toast(e.message,"galat")}A.render()});
  semua("[data-gj-bagi]",async()=>{const s=GJ.slip;if(!s||!s.file)return;
    if(!(navigator.canShare&&navigator.canShare({files:[s.file]}))){A.toast("HP ini belum bisa membagikan gambar langsung. Tekan Simpan gambar, lalu kirim sendiri.");return}
    try{await navigator.share({files:[s.file]})}catch(e){if(e&&e.name!=="AbortError")A.toast("Belum bisa dibagikan. Tekan Simpan gambar, lalu kirim sendiri.","galat")}});
  semua("[data-gj-jenis]",b=>{f.jenis=b.dataset.gjJenis;A.render()});
  const bt=$("gj-batal");if(bt)bt.onclick=()=>{GJ.f=gjForm(GJ.bulan);A.render()};
  const sp=$("gj-simpan");if(sp)sp.onclick=()=>{const uang=["tip","tambahan","ambil"].includes(f.jenis),jam=Number(String(f.jam).replace(",","."));
    if(!f.orang.length){A.toast("Pilih kru dulu.");return}
    if(!f.day||f.day.slice(0,7)!==GJ.bulan){A.toast("Pilih tanggal di "+bulanTeks(GJ.bulan)+".");return}
    if(f.jenis==="lembur"&&!(jam>0&&jam<=16)){A.toast("Isi jam lembur, paling banyak 16.");return}
    if(uang&&!gjAngka(f.jumlah)){A.toast("Isi jumlah rupiah.");return}
    kerja("pos_gaji_catat",{p_id:f.id,p_orang:f.orang,p_day:f.day,p_jenis:f.jenis,p_jam:f.jenis==="lembur"?jam:null,p_jumlah:uang?gjAngka(f.jumlah):null,
      p_kali:f.jenis==="tambahan"?gjAngka(f.kali):null,p_dari:f.jenis==="tambahan"?gjAngka(f.dari):null,p_ket:f.ket.trim()},f.id?"Catatan diubah.":"Tercatat.",()=>{GJ.f={...gjForm(GJ.bulan),jenis:f.jenis,day:f.day}})};
  const cat=id=>{for(const k of d.kru){const c=k.catatan.find(x=>String(x.id)===id);if(c)return [k,c]}return []};
  semua("[data-gj-ubah]",b=>{const [k,c]=cat(b.dataset.gjUbah);if(!c)return;const t=x=>x==null?"":String(x);
    GJ.f={id:c.id,orang:[k.orang],jenis:c.jenis,day:c.day,jam:t(c.jam).replace(".",","),jumlah:t(c.jumlah),kali:t(c.kali),dari:t(c.dari),ket:c.ket};A.render();
    const e=$("gaji-catat");if(e)e.scrollIntoView({block:"start"})});
  semua("[data-gj-hapus]",b=>{const [k,c]=cat(b.dataset.gjHapus);if(c&&confirm(`Hapus ${gjNama[c.jenis]} ${tglPendek(c.day)} milik ${k.nama}?`))kerja("pos_gaji_catat_hapus",{p_id:c.id},"Catatan dihapus.",()=>{if(GJ.f.id===c.id)GJ.f=gjForm(GJ.bulan)})});
  const simpanOrang=(u,aktif)=>{const v=k=>{const e=$(`go-${k}-${u}`);return e?e.value.trim():""},nama=v("nama");
    if(nama.length<2){A.toast("Isi nama kru.");return}
    kerja("pos_gaji_orang_simpan",{p_id:u==="baru"?null:u,p_nama:nama,p_gaji:gjAngka(v("gaji")),p_jatah:gjAngka(v("jatah")),p_masuk:v("masuk")||null,p_user:v("akun")||null,p_aktif:aktif},u==="baru"?"Kru ditambahkan.":"Data kru disimpan.",()=>{GJ.buka[u==="baru"?"baru":"d-"+u]=false})};
  semua("[data-go-simpan]",b=>simpanOrang(b.dataset.goSimpan,true));
  semua("[data-gj-berhenti]",b=>{const k=kru(b.dataset.gjBerhenti);if(confirm(`${k.nama} tidak muncul lagi di bulan yang belum ada catatannya. Bulan yang sudah ada tetap tersimpan. Lanjut?`))simpanOrang(k.orang,false)});
  semua("[data-gj-jatah]",b=>{const u=b.dataset.gjJatah;kerja("pos_gaji_jatah_bulan",{p_orang:u,p_bulan:GJ.bulan+"-01",p_jatah:gjAngka($("gj-jt-"+u).value)},"Jatah bulan ini disimpan.")});
  semua("[data-gj-bayar]",b=>{const k=kru(b.dataset.gjBayar);if(confirm(`Tandai gaji ${k.nama} ${bulanTeks(GJ.bulan)} sudah dibayar ${rp(k.bayar)}? Angkanya dikunci. Ini hanya tanda, uangnya tidak dikirim dari sini.`))kerja("pos_gaji_bayar",{p_orang:k.orang,p_bulan:GJ.bulan+"-01",p_ya:true,p_sisa:k.sisa},"Ditandai sudah dibayar.")});
  semua("[data-gj-buka-lagi]",b=>{const k=kru(b.dataset.gjBukaLagi);if(confirm(`Batalkan tanda dibayar ${k.nama}? Angkanya akan dihitung ulang.`))kerja("pos_gaji_bayar",{p_orang:k.orang,p_bulan:GJ.bulan+"-01",p_ya:false,p_sisa:null},"Tanda dibayar dibatalkan.")})}
/* Tahap 29: catatan absen (telat + alasan, tanpa sinyal, diisi pemilik, belum pulang), isi absen kru yang lupa, pengumuman. */
function vCatatanAbsen(milik){const c=KY.cat;if(c===undefined)return "";
  const [tl,of,ip,bp]=[c.telat,c.offline,c.diisi_pemilik,c.belum_pulang].map(x=>milik?(x||[]).filter(milik):x||[]);
  if(!tl.length&&!of.length&&!ip.length&&!bp.length)return `<section class="card" id="catatan-absen"><h3>${esc(judulRentang())}</h3><p class="small muted">Tidak ada catatan di rentang ini.</p></section>`;
  return `<section class="card" id="catatan-absen"><h3>${esc(judulRentang())}</h3>
    ${bp.length?`<p class="warn">Belum absen pulang: ${bp.map(x=>`${esc(x.name||"-")} (masuk ${esc(A.waktuHP(x.at))})`).join(", ")}. Isi jam pulangnya di bawah.</p>`:""}
    ${tl.length?`<details><summary>Telat (${tl.length})</summary>${tl.map(x=>baris(`${esc(x.name||"-")} · ${esc(A.waktuHP(x.at))}`,`${esc(x.menit)} mnt`)).join("")}</details>`:""}
    ${of.length?`<details${of.some(x=>x.jam_hp_beda||x.tunda_menit>60)?" open":""}><summary>Absen tanpa sinyal (${of.length})</summary>${of.map(x=>baris(`${esc(x.name||"-")} · ${esc(x.kind)} ${esc(A.waktuHP(x.at))}`,`${x.jam_hp_beda?`<span class="warn">jam HP beda ${esc(Math.abs(x.geser_menit))} mnt</span>`:"jam HP cocok"} · ${x.tunda_menit>60?`<span class="warn">dikirim ${esc(Math.round(x.tunda_menit/60))} jam kemudian, cek</span>`:`dikirim ${esc(x.tunda_menit)} mnt kemudian`}`)).join("")}</details>`:""}
    ${ip.length?`<details><summary>Diisi pemilik (${ip.length})</summary>${ip.map(x=>baris(esc(x.name||"-"),`${esc(x.kind)} ${esc(A.waktuHP(x.at))}`)).join("")}</details>`:""}</section>`}
function vIsiAbsen(d,satu){if(KY.cat===undefined||!d.staff.length)return "";
  const now=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16);
  return `<section class="card" id="isi-absen"><details><summary>${satu?"Betulkan jam absen":"Isi absen kru yang lupa"}</summary>
    ${satu?`<input type="hidden" id="ia-kru" value="${esc(d.staff[0].user_id)}">`:`<label for="ia-kru">Kru<select id="ia-kru">${d.staff.map(s=>`<option value="${esc(s.user_id)}">${esc(s.name||"-")}</option>`).join("")}</select></label>`}
    <div class="metode" role="group" aria-label="Jenis absen"><button type="button" data-iajenis="masuk" aria-pressed="${KY.iaJenis==="masuk"}">Masuk</button><button type="button" data-iajenis="pulang" aria-pressed="${KY.iaJenis!=="masuk"}">Pulang</button></div>
    <label for="ia-jam">Jam sebenarnya<input id="ia-jam" type="datetime-local" max="${now}"></label>
    <label for="ia-ket">Keterangan<input id="ia-ket" maxlength="200" autocomplete="off" placeholder="mis. lupa absen, HP mati"></label>
    ${A.tanya(`Paling lama 7 hari ke belakang.`,`Tercatat sebagai "diisi pemilik", tanpa selfie.`)}
    <button type="button" class="btn sm" id="ia-simpan">Simpan absen</button></details></section>`}
function vPengumumanPemilik(){const p=KY.pg;if(!KY.at&&!KY.sibuk&&!KY.galat)setTimeout(muatKaryawan,0);
  if(p===undefined)return KY.sibuk||!KY.at&&!KY.galat?A.kerangka(2):`<section class="card"><p class="err" role="alert">${esc(KY.galat||"Pengumuman belum bisa dibuka.")}</p><button type="button" class="btn ghost" data-ky-ulang>Coba lagi</button></section>`;
  const mati=aturanKini().pengumuman_on===false;
  return (mati?`<section class="card at-tg"><b>Pengumuman sedang mati</b><span>Kru belum bisa melihatnya.</span><button type="button" class="btn" id="pg-nyala">Nyalakan</button></section>`:"")+`<section class="card" id="pengumuman-pemilik"><h3>${p?"Sedang tampil":"Belum ada pengumuman"}</h3>
    ${p?`<p>${esc(p.isi)}</p><p class="small muted">Dikirim ${esc(A.waktuHP(p.at))}. Sudah dibaca: ${(p.baca||[]).length?p.baca.map(x=>esc(x.name||"-")).join(", "):"belum ada"}${(p.belum||[]).length?`. Belum: ${p.belum.map(x=>esc(x)).join(", ")}`:""}.</p>
      <button type="button" class="btn sm ghost" id="pg-cabut">Cabut pengumuman</button>`:""}
    <label for="pg-isi">${p?"Ganti dengan pengumuman baru":"Tulis pengumuman"}<textarea id="pg-isi" maxlength="300" rows="2" placeholder="mis. Besok buka jam 10, bawa seragam baru"></textarea></label>
    <p class="small muted">Muncul sekali di HP kru saat buka toko, kru menekan "Sudah dibaca".</p>
    <button type="button" class="btn" id="pg-kirim">Kirim ke kru</button>${mati?"":`<button type="button" class="btn sm ghost" id="pg-mati">Matikan pengumuman di HP kru</button>`}</section>`}
function bindKaryawan(){const ul=()=>muatKaryawan();
  document.querySelectorAll("[data-ke-gaji]").forEach(b=>b.onclick=()=>{const k=((KY.gj&&KY.gj.kru)||[]).find(x=>x.user_id===b.dataset.keGaji);if(k)GJ.buka["s-"+k.orang]=true;GJ.tuju=k&&k.orang;pergi("gaji")});
  document.querySelectorAll("[data-belum]").forEach(b=>b.onclick=()=>{const o=daftarOrang().find(x=>x.orang===b.dataset.belum);if(!o)return;
    if(o.punyaAkun){GJ.buka["d-"+o.orang]=true;GJ.tuju=o.orang;pergi("gaji");return}SF.kode=null;SF.nama=o.name;pergi("karyawan",null,"baru")});
  document.querySelectorAll("[data-ky-ulang]").forEach(b=>b.onclick=()=>muatKaryawan());
  document.querySelectorAll("[data-aturan]").forEach(c=>c.onchange=()=>setAturan(c.dataset.aturan,c.checked,c));
  const st=$("ky-setujui");if(st)st.onclick=()=>A.pindahTab("setujui");
  const gb=$("ky-ganti");if(gb)gb.onclick=()=>{KY.ganti=!KY.ganti;A.render()};
  document.querySelectorAll("[data-ky-bln]").forEach(b=>b.onclick=()=>{const x=geserBulan(KY.dari.slice(0,7),Number(b.dataset.kyBln)),akhir=geserTgl(geserBulan(x,1)+"-01",-1),h=hariIniWita();
    KY.dari=x+"-01";KY.sampai=akhir>h?h:akhir;muatKaryawan()});
  const pn=$("pg-nyala");if(pn)pn.onclick=()=>setAturan("pengumuman_on",true,pn);const pm=$("pg-mati");if(pm)pm.onclick=()=>setAturan("pengumuman_on",false,pm);
  document.querySelectorAll("[data-iajenis]").forEach(b=>b.onclick=()=>{KY.iaJenis=b.dataset.iajenis;document.querySelectorAll("[data-iajenis]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
  const ia=$("ia-simpan");if(ia)ia.onclick=async()=>{const jam=$("ia-jam").value;if(!jam){A.toast("Isi jam sebenarnya.");return}ia.disabled=true;
    try{await A.rpc("pos_absen_isi",{p_user:$("ia-kru").value,p_kind:KY.iaJenis==="masuk"?"masuk":"pulang",p_at:new Date(jam).toISOString(),p_reason:$("ia-ket").value.trim()});A.toast("Absen disimpan.");ul()}
    catch(e){A.toast(A.errMsg(e),"galat");ia.disabled=false}};
  const pk=$("pg-kirim");if(pk)pk.onclick=async()=>{const t=$("pg-isi").value.trim();if(t.length<3){A.toast("Tulis pengumumannya dulu.");return}pk.disabled=true;
    try{await A.rpc("pos_pengumuman_set",{p_isi:t});A.toast("Pengumuman terkirim.");ul()}catch(e){A.toast(A.errMsg(e),"galat");pk.disabled=false}};
  const pc=$("pg-cabut");if(pc)pc.onclick=async()=>{pc.disabled=true;try{await A.rpc("pos_pengumuman_set",{p_isi:null});A.toast("Pengumuman dicabut.");ul()}catch(e){A.toast(A.errMsg(e),"galat");pc.disabled=false}};
  const d1=$("ky-dari"),d2=$("ky-sampai");if(d1)d1.onchange=()=>{KY.dari=d1.value;ul()};if(d2)d2.onchange=()=>{KY.sampai=d2.value;ul()};
  const kerja=async(fn,p,teks)=>{try{await A.rpc(fn,p);A.toast(teks);ul()}catch(e){A.toast(A.errMsg(e),"galat")}};
  document.querySelectorAll("[data-mg]").forEach(b=>b.onclick=()=>{KY.mgDari=geserTgl(KY.mgDari,Number(b.dataset.mg));muatMinggu()});
  document.querySelectorAll("[data-lb]").forEach(b=>b.onclick=()=>{KY.lbBulan=geserBulan(KY.lbBulan,Number(b.dataset.lb));muatRekapLibur()});
  document.querySelectorAll("[data-jatah]").forEach(b=>b.onclick=async()=>{const u=b.dataset.jatah,x=$("jt-"+u).value.trim();
    if(x!==""&&!/^\d+$/.test(x)){A.toast("Isi angka 0 sampai 31, atau kosongkan.");return}
    try{await A.rpc("pos_libur_jatah_set",{p_user:u,p_jatah:x===""?null:Number(x)});A.toast("Jatah libur disimpan.");muatRekapLibur()}catch(e){A.toast(A.errMsg(e),"galat")}});
  const hk=(hapus)=>{const t=$("hk-tgl").value,nm=$("hk-nama").value.trim();if(!t){A.toast("Pilih tanggal.");return}
    if(!hapus&&nm.length<2){A.toast("Tulis nama hari khususnya.");return}kerja("pos_special_day_set",{p_day:t,p_note:hapus?null:nm,p_larang:!hapus&&!!($("hk-larang")||{}).checked},hapus?"Tanda hari khusus dihapus.":"Hari khusus ditandai.")};
  const hs=$("hk-simpan");if(hs)hs.onclick=()=>hk(false);const hh=$("hk-hapus");if(hh)hh.onclick=()=>hk(true);
  document.querySelectorAll("[data-pola]").forEach(b=>b.onclick=()=>{const u=b.dataset.pola,rows=[];
    for(let i=1;i<=7;i++){const m=$(`pl-m-${u}-${i}`).value,s=$(`pl-s-${u}-${i}`).value;if(!m&&!s)continue;
      if(!m||!s||m===s){A.toast(`${HARI[i-1]}: isi jam mulai dan selesai, atau kosongkan keduanya.`);return}rows.push({dow:i,start:m,end:s})}
    kerja("pos_pattern_save",{p_user:u,p_days:rows},"Jadwal mingguan disimpan. 4 minggu ke depan ikut berubah.")});
  const ss=$("sdm-simpan");if(ss)ss.onclick=()=>{const p={},v=k=>$("sdm-"+k).value.trim().replace(/\./g,"").replace(",",".");
    for(const k of ["lembur_rate","telat_menit","min_kru","bonus_t1","bonus_t2","libur_h_biasa","libur_h_ramai","libur_maks","libur_bulan","libur_potong"]){const x=v(k);if(!/^\d+$/.test(x)){A.toast("Isi angka bulat.");return}p[k]=Number(x)}
    for(const k of ["lembur_jam_normal","bonus_p1","bonus_p2"]){const x=v(k);if(!/^\d+(\.\d+)?$/.test(x)){A.toast("Isi angka.");return}p[k]=Number(x)}
    if(p.bonus_t1>=p.bonus_t2){A.toast("Batas 1 harus di bawah batas 2.");return}
    p.bonus_on=$("sdm-bonus_on").checked;p.libur_bulan_sakit=$("sdm-libur_bulan_sakit").checked;p.libur_bawa_sisa=$("sdm-libur_bawa_sisa").checked;p.bonus_mode=$("sdm-bonus_mode").value;kerja("pos_sdm_set",{p},"Aturan disimpan.")};
  const rm=$("rapor-muat");if(rm)rm.onclick=async()=>{try{KY.rapor=await A.rpc("pos_weekly_report",{})}catch(e){A.toast(A.errMsg(e),"galat")}A.render()};
  const ls=$("lok-simpan");if(ls)ls.onclick=()=>{if(!navigator.geolocation){A.toast("HP ini tidak memberi lokasi.");return}ls.disabled=true;
    navigator.geolocation.getCurrentPosition(async p=>{try{await A.rpc("pos_site_set",{p_lat:Math.round(p.coords.latitude*1e5)/1e5,p_lng:Math.round(p.coords.longitude*1e5)/1e5,p_radius:200});A.toast("Lokasi karavan disimpan.")}
      catch(e){A.toast(A.errMsg(e),"galat")}ls.disabled=false},()=>{A.toast("Lokasi tidak didapat. Izinkan lokasi untuk aplikasi ini.");ls.disabled=false},{timeout:10000,enableHighAccuracy:true})};
  document.querySelectorAll("[data-upah]").forEach(b=>b.onclick=()=>{const v=digit($("up-"+b.dataset.upah).value);if(v===""){A.toast("Isi upah per jam.");return}
    kerja("pos_pay_rate_save",{p_user:b.dataset.upah,p_hourly:Number(v)},"Upah disimpan.")});
  document.querySelectorAll("[data-gaji-bulan]").forEach(b=>b.onclick=()=>{const v=digit($("gb-"+b.dataset.gajiBulan).value);
    kerja("pos_pay_monthly_save",{p_user:b.dataset.gajiBulan,p_monthly:v===""?null:Number(v)},v===""?"Kembali dibayar per jam.":"Gaji bulanan disimpan.")});
  document.querySelectorAll("[data-jadwal]").forEach(b=>b.onclick=()=>{const u=b.dataset.jadwal;
    kerja("pos_schedule_save",{p_day:$("jd-h-"+u).value,p_user:u,p_start:$("jd-m-"+u).value,p_end:$("jd-s-"+u).value,p_note:""},"Jadwal hari itu diubah.")});
  document.querySelectorAll("[data-jadwal-hapus]").forEach(b=>b.onclick=()=>{const u=b.dataset.jadwalHapus;
    kerja("pos_schedule_save",{p_day:$("jd-h-"+u).value,p_user:u,p_start:null,p_end:null,p_note:"libur"},"Hari itu ditandai libur.")})}
/* ---------- Atur → Nota WA (Tahap 32): nota otomatis dari nomor WA toko (WhatsApp Cloud API resmi, berbayar per pesan) ---------- */
// Sakelar + batas di server (pos_wa_atur, pemilik 2 langkah). Angka bulan ini dari pos_wa_laporan (tanpa nomor pelanggan).
const WA={data:null,sibuk:false,galat:"",hasil:""};
async function muatWa(){WA.sibuk=true;WA.galat="";A.render(true);
  try{WA.data=await A.rpc("pos_wa_laporan",{})}catch(e){WA.galat=A.errMsg(e)}WA.sibuk=false;A.render(true)}
async function simpanWa(p,pesan){WA.sibuk=true;WA.galat="";WA.hasil="";A.render();
  try{WA.data=await A.rpc("pos_wa_atur",{p});WA.hasil=pesan}catch(e){WA.galat=A.errMsg(e)}WA.sibuk=false;A.render()}
function vWaNota(){const d=WA.data;if(!d&&!WA.sibuk&&!WA.galat)setTimeout(muatWa,0);
  const kepala=`<section class="card" id="wa-nota"><h3>Nota otomatis ke WA</h3>${A.tanya(`${A.gbr("nota-wa")}Cadangan bila tidak ada email. Bayar per pesan.`,`Setelah Lunas, nota dikirim dari nomor WA toko lewat layanan resmi Meta. Selama ini mati, kasir diminta menekan tombol "Kirim nota ke WA" dari HP kasir.`)}
    ${WA.galat?`<p class="err" role="alert">${esc(WA.galat)}</p>`:""}${WA.hasil?`<p class="hasil" role="status"><b>${esc(WA.hasil)}</b></p>`:""}`;
  if(!d)return kepala+(WA.sibuk?A.kerangka(2):"")+`</section>`;
  return kepala+`<div class="baris"><span>Kirim otomatis: <b>${d.aktif?"MENYALA":"MATI"}</b></span><button type="button" class="btn sm${d.aktif?" ghost":""}" id="wa-sakelar" data-aktif="${d.aktif?"0":"1"}"${WA.sibuk?" disabled":""}>${d.aktif?"Matikan":"Nyalakan"}</button></div>
  <label>Batas pesan per hari<input id="wa-hari" type="number" inputmode="numeric" min="1" max="1000" value="${esc(d.batas_harian)}"></label>
  <label>Batas biaya per bulan (Rp)<input id="wa-bulan" type="number" inputmode="numeric" min="0" step="1000" value="${esc(d.batas_bulan)}"></label>
  <button type="button" class="btn sm ghost" id="wa-simpan"${WA.sibuk?" disabled":""}>Simpan batas</button>
  <h3>Bulan ini</h3>${baris("Terkirim",esc(d.terkirim))}${baris("Sampai di HP pelanggan",esc(d.sampai))}${baris("Gagal",esc(d.gagal))}${baris("Menunggu dikirim",esc(d.antre))}
  ${baris("Perkiraan biaya",`${esc(rp(d.biaya))} dari batas ${esc(rp(d.batas_bulan))}`)}
  ${A.tanya(`${esc(rp(d.biaya_per_pesan))} per pesan. Batas tercapai = berhenti.`,`Pengiriman lanjut lagi besok atau bulan depan. Tagihan asli ada di Meta Business.`)}
  ${d.gagal_terakhir?`<p class="small muted">Gagal terakhir: ${esc(d.gagal_terakhir)}</p>`:""}
  ${d.email?vEmailNota(d.email):""}
  ${d.lewat!=null?`<h3>Nota tanpa email/WA bulan ini: ${esc(d.lewat)}</h3>${A.tanya(``,`Email atau WA wajib di layar Bayar. Tanpa keduanya kasir harus memilih alasan, dan tercatat atas namanya.`)}
    ${(d.lewat_kasir||[]).map(x=>baris(esc(x.name||"(tanpa nama)"),esc(x.n)+" nota")).join("")}
    ${(d.lewat_terakhir||[]).length?`<details><summary class="small">10 terakhir</summary>${d.lewat_terakhir.map(x=>`<p class="small">${esc(x.no)} · ${esc(x.name||"-")} · ${esc({menolak:"Tidak mau kasih email/WA",tidak_punya:"Tidak punya email & WA",lainnya:"Lainnya",kosong:"Tanpa alasan (aplikasi lama/offline)"}[x.alasan]||x.alasan)}${x.catatan?`: ${esc(x.catatan)}`:""}</p>`).join("")}</details>`:""}`:""}
  <button type="button" class="btn sm ghost" id="wa-muat"${WA.sibuk?" disabled":""}>Muat ulang</button></section>`}
// Tahap 34: nota ke email lewat Gmail khusus nota (±500/hari, batas aman 450). Sakelar mati bawaan sampai sandi aplikasi siap.
function vEmailNota(e){return `<h3>Nota ke email (jalur utama)</h3>
  <div class="baris"><span>Kirim email otomatis: <b>${e.aktif?"MENYALA":"MATI"}</b></span><button type="button" class="btn sm${e.aktif?" ghost":""}" id="email-sakelar" data-aktif="${e.aktif?"0":"1"}"${WA.sibuk?" disabled":""}>${e.aktif?"Matikan":"Nyalakan"}</button></div>
  <label>Batas email per hari<input id="email-hari" type="number" inputmode="numeric" min="1" max="550" value="${esc(e.batas_harian)}"></label>
  <button type="button" class="btn sm ghost" id="email-simpan"${WA.sibuk?" disabled":""}>Simpan batas email</button>
  ${baris("Hari ini",esc(e.hari_ini))}${baris("Terkirim bulan ini",esc(e.terkirim))}${baris("Gagal",esc(e.gagal))}${baris("Menunggu dikirim",esc(e.antre))}
  ${baris("Lewat Resend (cadangan)",esc(e.lewat_resend||0))}${A.tanya(`Gmail dulu, Resend bila Gmail gagal.`,`Gmail gratis, ±500 per hari. Resend 100 per hari bila kuncinya diisi. Kuota penuh: layar kasir meminta kirim lewat WA. Isi lebih dari 450 hanya bila Resend sudah aktif.`)}
  ${e.gagal_terakhir?`<p class="small muted">Gagal terakhir: ${esc(e.gagal_terakhir)}</p>`:""}`}
function bindWaNota(){const t=(i,f)=>{const b=$(i);if(b)b.onclick=f};
  t("email-sakelar",()=>{const on=$("email-sakelar").dataset.aktif==="1";simpanWa({email_auto:on},on?"Email otomatis menyala.":"Email otomatis dimatikan.")});
  t("email-simpan",()=>{const h=digit($("email-hari").value);
    if(h===""||Number(h)<1||Number(h)>550){WA.galat="Batas email per hari 1 sampai 550 (Gmail ±450 + Resend 100).";A.render();return}
    simpanWa({email_daily_limit:Number(h)},"Batas email disimpan.")});
  t("wa-sakelar",()=>{const on=$("wa-sakelar").dataset.aktif==="1";simpanWa({wa_auto:on},on?"Kirim otomatis menyala.":"Kirim otomatis dimatikan.")});
  t("wa-simpan",()=>{const h=digit($("wa-hari").value),b=digit($("wa-bulan").value);
    if(h===""||Number(h)<1||Number(h)>1000){WA.galat="Batas per hari 1 sampai 1000 pesan.";A.render();return}
    if(b===""||Number(b)>10000000){WA.galat="Isi batas biaya per bulan (Rp, maksimal 10 juta).";A.render();return}
    simpanWa({wa_daily_limit:Number(h),wa_monthly_cap:Number(b)},"Batas disimpan.")});
  t("wa-muat",muatWa)}
/* ---------- Atur → Backup: unduh semua data (JSON) ke HP pemilik ---------- */
// Supabase gratis tidak punya pemulihan titik waktu: simpan file ini di Google Drive/WA ke diri sendiri tiap minggu.
const BK={sibuk:false,hasil:"",galat:"",lama:null,yakin:false};
function vBackup(){return `<section class="card" id="backup"><h3>Backup data</h3>
  ${A.tanya(`${A.gbr("cadangan")}Unduh seminggu sekali, simpan di Google Drive.`,`Satu file berisi nota, shift, stok, dan member Kolam Koi. Foto tidak ikut. Boleh juga dikirim ke WA sendiri.`)}
  ${BK.galat?`<p class="err" role="alert">${esc(BK.galat)}</p>`:""}${BK.hasil?`<p class="hasil" role="status"><b>${esc(BK.hasil)}</b></p>`:""}
  <button type="button" class="btn" id="bk-unduh"${BK.sibuk?" disabled":""}>${BK.sibuk?"Menyiapkan...":"Unduh backup sekarang"}</button></section>
  <section class="card" id="foto-lama"><h3>Hapus foto lama</h3>
  ${A.tanya(`${A.gbr("hapus-foto")}<span><b>Tidak bisa dibatalkan.</b> Unduh backup dulu.</span>`,`Yang dihapus foto bukti lebih dari 3 bulan, supaya ruang penyimpanan gratis cukup. Data notanya tetap ada.`)}
  ${BK.lama?`<p>${esc(BK.lama.count)} foto · ${esc(BK.lama.mb)} MB</p>`:""}
  ${!BK.lama?`<button type="button" class="btn ghost" id="fl-cek"${BK.sibuk?" disabled":""}>Cek foto lebih dari 3 bulan</button>`
    :BK.lama.count?`<button type="button" class="btn${BK.yakin?" lunas":" ghost"}" id="fl-hapus"${BK.sibuk?" disabled":""}>${BK.yakin?`Yakin hapus ${BK.lama.paths.length} foto selamanya? Ketuk lagi`:`Hapus ${BK.lama.paths.length} foto`}</button>`:`<p class="small muted">Tidak ada foto lama.</p>`}</section>`}
async function cekFotoLama(){BK.sibuk=true;BK.galat="";A.render();
  try{BK.lama=await A.rpc("pos_old_photos",{})}catch(e){BK.galat=A.errMsg(e)}BK.sibuk=false;A.render()}
async function hapusFotoLama(){const p=(BK.lama&&BK.lama.paths)||[];BK.sibuk=true;BK.galat="";A.render();let n=0;
  try{for(let i=0;i<p.length;i+=100){const {error}=await S.sb.storage.from("bukti").remove(p.slice(i,i+100));if(error)throw error;n+=Math.min(100,p.length-i)}
    BK.hasil=`${n} foto lama dihapus.`}
  catch(e){BK.galat=(n?`${n} foto terhapus, lalu gagal: `:"")+A.errMsg(e)}
  BK.lama=null;BK.yakin=false;BK.sibuk=false;A.render()}
async function unduhBackup(){BK.sibuk=true;BK.galat="";BK.hasil="";A.render();
  try{const d=await A.rpc("pos_backup",{});const tgl=String(d.at||"").slice(0,10);
    const url=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download=`backup-koi-${tgl}.json`;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);BK.hasil=`Backup ${tgl} diunduh (${d.rows} baris). Simpan di Google Drive.`;P.lap.data=null}
  catch(e){BK.galat=A.errMsg(e)}
  BK.sibuk=false;A.render()}
// Untung per menu 30 hari (HPP dari resep & harga bahan). Dimuat saat diminta.
const UM={data:null,sibuk:false,galat:""};
// Jam ramai: batang per jam (nota terbanyak = penuh).
// Ringkasan harian siap kirim lewat WhatsApp (pemilik pilih tujuan sendiri; tanpa layanan berbayar).
function teksRingkasan(d){const L=[`Ringkasan Tjap Dua Koi ${d.day}`,`Omzet ${rp(d.omzet)} · ${d.notas} nota · rata-rata ${rp(d.avg)}`];
  for(const m of d.by_method||[])L.push(`- ${m.name}: ${rp(m.total)} (${m.count})`);
  const top=(d.top_items||[]).slice(0,3).map(t=>`${t.item} ${t.variant} ×${t.qty}`);if(top.length)L.push("Terlaris: "+top.join(", "));
  for(const s of d.shifts||[])if(s.selisih)L.push(`Selisih kas ${s.cashier||"kasir"}: ${s.selisih>0?"+":"−"}${rp(Math.abs(s.selisih))}`);
  if((d.voids||[]).length)L.push(`Nota batal: ${d.voids.length}`);
  // selisih hitung stok hari ini (kekurangan saja) + bahan terburuk
  const sk=d.stock||{};if(sk.selisih_minus<0){const w=(sk.worst||[]).filter(x=>Number(x.value)<0).slice(0,3).map(x=>`${x.name} ${x.selisih} ${x.unit}`);
    L.push(`Selisih stok: −${rp(Math.abs(sk.selisih_minus))}${w.length?" ("+w.join(", ")+")":""}`)}
  const low=d.low_stock||[];if(low.length)L.push("Stok menipis: "+low.map(x=>`${x.name} (${Math.round(Number(x.level))} ${x.unit})`).join(", "));
  if((d.shopping||[]).length)L.push("Belanja: "+d.shopping.map(x=>`${x.name} ${x.buy} ${x.buy_unit||"kemasan"}`).join(", "));
  if(d.forecast)L.push(`Perkiraan omzet besok ${rp(d.forecast)}`);
  return L.join("\n")}
// Daftar belanja: bahan yang hampir habis + saran jumlah beli (7 hari pemakaian).
function linkPemasok(d){const g={};for(const x of d.shopping||[])if(x.supplier_wa)(g[x.supplier_wa]=g[x.supplier_wa]||{nama:x.supplier,isi:[]}).isi.push(`${x.buy} ${x.buy_unit||"kemasan"} ${x.name}`);
  return Object.entries(g).map(([wa,v])=>`<a class="btn sm ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent(`Halo ${v.nama||""}, Tjap Dua Koi mau pesan:\n- ${v.isi.join("\n- ")}\nTerima kasih.`)}">Pesan ke ${esc(v.nama||wa)} via WA</a>`).join("")}
const vBelanja=d=>!(d.shopping||[]).length?"":`<section class="card" id="lap-belanja"><h3>Daftar belanja</h3>${linkPemasok(d)}${d.shopping.map(x=>baris(`${esc(x.name)}<div class="small muted">sisa ${esc(x.level)} ${esc(x.unit)}${x.days_left!=null?` · habis ±${esc(x.days_left)} hari`:""}${x.supplier?` · ${esc(x.supplier)}`:""}</div>`,
  `beli ${esc(x.buy)} ${esc(x.buy_unit||"kemasan")}`)).join("")}</section>`;
const vKirimRingkasan=d=>vBelanja(d)+`<section class="card" id="lap-wa"><a class="btn ghost" id="wa-ringkas" href="https://wa.me/?text=${encodeURIComponent(teksRingkasan(d))}" target="_blank" rel="noopener">Kirim ringkasan ke WhatsApp</a>
  ${(d.low_stock||[]).length?`<p class="small warn">Stok menipis: ${esc(d.low_stock.map(x=>x.name).join(", "))}</p>`:""}</section>`;
// Hitung stok mendadak: minta 3 bahan acak, kasir wajib hitung buta + foto dalam 5 menit; hasil 7 hari.
const SPP={data:null,sibuk:false};
async function muatSpot(){try{SPP.data=await A.rpc("pos_spot_list",{})}catch(e){A.toast(A.errMsg(e),"galat")}A.render(true)}
function vSpotPemilik(){const L=SPP.data;
  return `<section class="card" id="lap-spot"><h3>Hitung stok mendadak</h3>${A.tanya(``,`HP kasir yang memegang shift diminta menghitung 3 bahan acak dan memfoto rak dalam 5 menit, tanpa melihat angka seharusnya.`)}
  <div class="aksi2"><button type="button" class="btn" id="spot-minta"${SPP.sibuk?" disabled":""}>Minta hitung sekarang</button><button type="button" class="btn ghost" id="foto-minta"${SPP.sibuk?" disabled":""}>Minta foto laci</button></div>
  <button type="button" class="btn ghost" id="spot-lihat">Lihat hasil</button>
  ${L?L.length?L.map(c=>`<div class="spot-hasil"><div class="small"><b>${esc(A.waktuHP(c.requested_at))}</b> · ${c.done_at?`${esc(c.by||"-")} ${esc(A.waktuHP(c.done_at).slice(-5))}`:"belum dijawab"}${c.late?` <span class="lencana merah">terlambat</span>`:""}</div>
    ${(c.results||[]).length?"":`<div class="small">${(c.names||[]).length?"":"Foto laci & caravan"}${c.photo_path?" · foto terkirim":""}</div>`}${(c.results||[]).map(x=>baris(`${esc(x.name)} <span class="small muted">hitung ${esc(x.counted)} / seharusnya ${esc(x.expected)} ${esc(x.unit)}</span>`,`${Number(x.selisih)<0?"−":"+"}${esc(Math.abs(Number(x.selisih)))} ${esc(x.unit)}${x.value?` (${rp(x.value)})`:""}`)).join("")||`<div class="small muted">${esc((c.names||[]).join(", "))}</div>`}</div>`).join(""):`<p class="muted">Belum ada.</p>`:""}</section>`}
// Kedaluwarsa bahan (<= 3 hari) + mode libur toko.
const KD={data:null,muat:false};
async function muatKd(){if(KD.muat)return;KD.muat=true;try{KD.data=await A.rpc("pos_expiry_status",{})}catch(e){KD.data={gagal:true}}KD.muat=false;A.render(true)}
function bindLibur(){const lb=$("libur-simpan");if(lb)lb.onclick=async()=>{const t=$("libur-tgl").value;
    try{await A.rpc("pos_holiday_set",{p_until:t||null});A.toast(t?`Toko libur sampai ${t}.`:"Mode libur dimatikan.");KD.data=null;muatKd()}catch(e){A.toast(A.errMsg(e),"galat")}}}
function vKedaluwarsa(){const k=KD.data;if(!k){setTimeout(muatKd,0);return ""}if(k.gagal)return "";
  return `<section class="card" id="lap-kedaluwarsa"><h3>Kedaluwarsa & libur</h3>
  ${(k.soon||[]).map(x=>baris(`${esc(x.name)} <span class="small muted">sisa ${esc(x.level)} ${esc(x.unit)}</span>`,x.days<0?`<b class="warn">lewat ${esc(-x.days)} hari</b>`:x.days===0?`<b class="warn">hari ini</b>`:`${esc(x.days)} hari lagi`)).join("")||`<p class="small muted">Tidak ada bahan yang kedaluwarsa ≤ 3 hari.</p>`}
  <div class="aksi2"><label for="kd-bahan">Bahan<select id="kd-bahan"><option value="">Pilih bahan</option>${(k.ingredients||[]).map(i=>`<option value="${esc(i.id)}">${esc(i.name)}${i.expires_on?` (${esc(i.expires_on)})`:""}</option>`).join("")}</select></label>
  <label for="kd-tgl">Kedaluwarsa<input id="kd-tgl" type="date"></label></div>
  <button type="button" class="btn sm ghost" id="kd-simpan">Simpan tanggal</button>
  <div class="aksi2"><label for="ps-nama">Pemasok bahan itu<input id="ps-nama" maxlength="40" autocomplete="off" placeholder="mis. Toko Sinar"></label>
  <label for="ps-wa">WA pemasok<input id="ps-wa" inputmode="tel" autocomplete="off" placeholder="0812..."></label></div>
  <button type="button" class="btn sm ghost" id="ps-simpan">Simpan pemasok</button>
  <label for="libur-tgl">Toko libur sampai (kosong = buka normal)<input id="libur-tgl" type="date" value="${esc(k.closed_until||"")}"></label>
  <button type="button" class="btn sm ghost" id="libur-simpan">Simpan libur</button></section>`}
// Tahap 8: waktu buat, jeda tanpa nota, keranjang dihapus, nota di luar jam buka.
function vExtra(x){if(!x)return "";const r=[];
  if(x.prep_avg_min!=null)r.push(baris("Rata-rata Lunas → siap",`${esc(x.prep_avg_min)} menit`));
  for(const c of x.cart||[])r.push(baris(`Item dihapus sebelum Lunas · ${esc(c.cashier||"-")}`,`${esc(c.count)}× · ${rp(c.amount)}`));
  for(const g of x.gaps||[])r.push(baris(`Tanpa nota ${esc(A.waktuHP(g.from).slice(-5))}–${esc(A.waktuHP(g.to).slice(-5))}`,`${esc(g.min)} menit`));
  for(const m of x.multi_device||[])r.push(baris(`Akun ${esc(m.name||"-")} masuk dari`,`${esc(m.devices)} HP`));
  for(const c of x.disc_by_cashier||[])r.push(baris(`Diskon/voucher · ${esc(c.cashier||"-")}`,`${esc(c.count)} nota · ${rp(c.amount)}`));
  if(x.outside_hours)r.push(baris(`Nota di luar jam buka (${esc(x.open_from)}.00–${esc(x.open_to)}.00)`,esc(x.outside_hours)));
  return r.length?`<section class="card" id="lap-jejak"><h3>Jejak & kecepatan</h3>${r.join("")}<p class="small muted">Cocokkan jam-jam ini dengan rekaman CCTV bila perlu.</p></section>`:""}
// Target omzet & catatan hari (cuaca/acara).
function vTargetHari(d){const p=d.target?Math.round(d.omzet*100/d.target):null;
  return `<section class="card" id="lap-catatan">${p!=null?`${baris("Target harian",`${rp(d.omzet)} / ${rp(d.target)} · ${p}%`)}`:""}
  ${d.forecast?baris("Perkiraan omzet besok",rp(d.forecast)):""}
  <details><summary class="small">Target per hari (Sen–Min)</summary><div class="pecahan">${["Sen","Sel","Rab","Kam","Jum","Sab","Min"].map((h,i)=>`<label>${h}<input inputmode="numeric" data-th="${i}" value="${esc(((d.weekday_targets||[])[i])||"")}" aria-label="Target ${h}"></label>`).join("")}</div>
  <button type="button" class="btn sm ghost" id="th-simpan">Simpan target per hari</button></details>
  <label for="cat-hari">Catatan hari ini (cuaca, acara)<input id="cat-hari" maxlength="300" autocomplete="off" value="${esc(d.day_note||"")}" placeholder="mis. hujan sore, ada konser"></label>
  <button type="button" class="btn sm ghost" id="cat-simpan">Simpan catatan</button></section>`}
// 7 hari terakhir vs 7 hari sebelumnya.
const persenNaik=(a,b)=>b?Math.round((a-b)*100/b):null;
function vMinggu(w){if(!w)return "";const p=persenNaik(w.omzet,w.omzet_prev);
  return `<section class="card" id="lap-minggu"><h3>7 hari terakhir</h3>${baris(`${esc(w.notas)} nota`,rp(w.omzet))}
  <p class="small muted">7 hari sebelumnya ${rp(w.omzet_prev)} (${esc(w.notas_prev)} nota)${p==null?"":` · ${p>=0?"naik":"turun"} ${Math.abs(p)}%`}</p></section>`}
function vJamRamai(h,id){if(!h||!h.length)return "";const mx=Math.max(...h.map(x=>x.count));
  return `<section class="card" id="${id}"><h3>Jam ramai</h3>${h.map(x=>`<div class="jam-ramai"><span class="small">${String(x.hour).padStart(2,"0")}.00</span><span class="batang" style="width:${Math.max(4,Math.round(x.count*100/mx))}%"></span><span class="small">${esc(x.count)} nota · ${rp(x.total)}</span></div>`).join("")}</section>`}
function vUntung(){const d=UM.data;
  return `<section class="card" id="lap-untung"><h3>Untung per menu (30 hari)</h3>
  ${UM.galat?`<p class="err" role="alert">${esc(UM.galat)}</p>`:""}
  ${!d?`<button type="button" class="btn ghost" id="um-muat"${UM.sibuk?" disabled":""}>${UM.sibuk?"Memuat...":"Lihat HPP & untung per menu"}</button>`:
    d.length?d.map(x=>baris(`${esc(x.item)} ${esc(x.variant)}<div class="small muted">${x.has_recipe?`HPP ${rp(x.hpp)} · margin ${esc(x.margin_pct)}% · ${esc(x.sold)} terjual${x.saran_harga&&x.saran_harga>x.price?` · saran harga ${rp(x.saran_harga)}`:""}`:"Belum ada resep (HPP tidak diketahui)"}</div>`,
      x.has_recipe?rp(x.untung):"–")).join("")+`${A.tanya(`Belum dikurangi sewa dan gaji.`,`Untung = (harga − HPP) × porsi terjual. Saran harga memakai margin 65%.`)}`:`<p class="muted">Belum ada menu aktif.</p>`}</section>`}
async function muatUntung(){UM.sibuk=true;UM.galat="";A.render();
  try{UM.data=await A.rpc("pos_menu_margin",{p_days:30})}catch(e){UM.galat=A.errMsg(e)}
  UM.sibuk=false;A.render()}
function bindLaporan(){bindPromo();document.querySelectorAll("details[data-grup]").forEach(d=>d.ontoggle=()=>{BUKA[d.dataset.grup]=d.open});
  document.querySelectorAll("[data-latihan]").forEach(b=>b.onclick=async()=>{const on=b.dataset.on==="1";
    if(on&&!confirm("Tandai shift ini sebagai latihan? Semua nota di shift ini dibatalkan (alasan: Shift latihan): keluar dari omzet, stok dikembalikan, kode klaim tidak bisa dipakai. Nota tidak bisa dihidupkan lagi. Selisih kasnya juga tidak dihitung."))return;
    try{await A.rpc("pos_shift_practice",{p_shift:Number(b.dataset.latihan),p_on:on});A.toast(on?"Ditandai latihan.":"Tanda latihan dibatalkan.");P.lap.data=null;muatMode()}catch(e){A.toast(A.errMsg(e),"galat")}});
  const ct=$("rg-cetak");if(ct)ct.onclick=()=>window.print();const sm=$("spot-minta");if(sm)sm.onclick=async()=>{SPP.sibuk=true;A.render();
    try{const r=await A.rpc("pos_spot_request",{p_ingredients:null,p_minutes:5});A.toast("Diminta: "+(r.names||[]).join(", "));await muatSpot()}
    catch(e){A.toast(A.errMsg(e),"galat")}SPP.sibuk=false;A.render()};
  const sl=$("spot-lihat");if(sl)sl.onclick=muatSpot;
  const fm=$("foto-minta");if(fm)fm.onclick=async()=>{SPP.sibuk=true;A.render();
    try{await A.rpc("pos_photo_request",{p_minutes:3});A.toast("Kasir diminta foto laci & caravan (3 menit).");await muatSpot()}
    catch(e){A.toast(A.errMsg(e),"galat")}SPP.sibuk=false;A.render()};
  const ks=$("kd-simpan");if(ks)ks.onclick=async()=>{const i=$("kd-bahan").value,t=$("kd-tgl").value;if(!i){A.toast("Pilih bahan.");return}
    try{await A.rpc("pos_expiry_set",{p_ingredient:Number(i),p_date:t||null});A.toast("Tanggal kedaluwarsa disimpan.");KD.data=null;muatKd()}catch(e){A.toast(A.errMsg(e),"galat")}};
  const ps=$("ps-simpan");if(ps)ps.onclick=async()=>{const i=$("kd-bahan").value;if(!i){A.toast("Pilih bahan dulu.");return}
    try{await A.rpc("pos_supplier_set",{p_ingredient:Number(i),p_name:$("ps-nama").value,p_wa:$("ps-wa").value});A.toast("Pemasok disimpan.");KD.data=null;P.lap.data=null;muatKd()}catch(e){A.toast(A.errMsg(e),"galat")}};
  const ts=$("th-simpan");if(ts)ts.onclick=async()=>{const v=[...document.querySelectorAll("[data-th]")].map(e=>{const d=digit(e.value);return d===""?null:Number(d)});
    try{await A.rpc("pos_weekday_targets_set",{p_targets:v.every(x=>x==null)?null:v});A.toast("Target per hari disimpan.");P.lap.data=null;muatMode()}catch(e){A.toast(A.errMsg(e),"galat")}};
  bindLibur();const cs=$("cat-simpan");if(cs)cs.onclick=async()=>{cs.disabled=true;
    try{await A.rpc("pos_day_note_save",{p_day:P.lap.data.day,p_note:$("cat-hari").value});A.toast("Catatan disimpan.");P.lap.data.day_note=$("cat-hari").value}
    catch(e){A.toast(A.errMsg(e),"galat")}cs.disabled=false};const um=$("um-muat");if(um)um.onclick=muatUntung;const u=$("rg-unduh");if(u)u.onclick=unduhNota;document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{if(P.lap.mode===b.dataset.mode)return;
    P.lap.mode=b.dataset.mode;ingat();A.render();muatMode()});
  if(P.lap.mode==="rentang")bindRentang();else bindHarian()}

/* ---------- Setujui: pengajuan batal + perangkat menunggu ---------- */
const FOTO_UMUR=4*60*1000; // tautan foto berlaku 300 detik; muat ulang bila lebih tua dari ini
const bukaFoto=async n=>{const f=P.set.foto,e=f[n.nota_id];if(!n.photo_path||(e&&Date.now()-e.at<FOTO_UMUR))return;f[n.nota_id]={at:Date.now(),url:null};let url=false;
  try{const r=await S.sb.storage.from("bukti").createSignedUrl(n.photo_path,300);if(!r.error&&r.data)url=r.data.signedUrl}catch(x){}
  f[n.nota_id]={at:Date.now(),url};segar("setujui")};
const manajer=()=>!!(S.me&&S.me.role==="kasir"&&S.batal&&S.batal.manajer);
// Karyawan yang minta masuk (kasir/masuk-acc.sql). null = belum dipasang di database.
const MK={data:null,setel:null,isi:null,galat:"",sibuk:false,yakin:null};
const muatMasuk=async()=>{MK.data=await A.rpc("pos_masuk_daftar").catch(()=>null)};
const mintaMasuk=()=>(MK.data&&MK.data.nyala?MK.data.menunggu:null)||[],sedangMasuk=()=>(MK.data&&MK.data.nyala?MK.data.aktif:null)||[];
function vMinta(m){return `<section class="card minta"><div class="minta-atas"><img src="../assets/adegan/masuk-tunggu.svg?v=1" width="156" height="88" alt=""><div><h3>${esc(m.nama)} mau masuk</h3><b class="minta-jam">${esc(A.waktuHP(m.diminta))}</b></div></div>
  ${m.hp_baru||m.luar?`<p>${m.hp_baru?`<span class="lencana">HP baru</span> `:""}${m.luar?`<span class="lencana merah">Di luar jadwal</span>`:""}</p>`:""}
  <p class="small muted">${m.jadwal?`Jadwal ${esc(m.jadwal)} · `:""}${esc(m.hp||"HP")} · <span class="kode">${esc(devKode(m.kode))}</span></p>
  <div class="aksi"><button type="button" class="btn" data-masuk="${esc(m.id)}" data-ok="1" aria-label="Setujui ${esc(m.nama)}">Setujui</button><button type="button" class="btn ghost" data-masuk="${esc(m.id)}" data-ok="0" aria-label="Tolak ${esc(m.nama)}">Tolak</button></div></section>`}
function vSedangMasuk(){const l=sedangMasuk();return l.length?`<section class="card" id="sedang-masuk"><h3>Sedang boleh masuk (${l.length})</h3>${l.map(m=>`<div class="baris"><div><b>${esc(m.nama)}</b><div class="small muted">${m.shift?"Sedang buka toko · ":""}${new Date(m.habis)>new Date()?`sampai ${esc(A.waktuHP(m.habis))}`:"sampai toko tutup"}</div></div>
  <button type="button" class="btn sm ghost${MK.yakin===m.id?" lunas":""}" data-usir="${esc(m.id)}" aria-label="Keluarkan ${esc(m.nama)} sekarang">${MK.yakin===m.id?"Yakin? Ketuk lagi":"Keluarkan"}</button></div>`).join("")}
  ${l.some(m=>m.shift)&&l.some(m=>m.id===MK.yakin&&m.shift)?`<p class="warn">Tokonya masih buka di HP itu. Sesudah ini tutup lacinya di Atur, Laci kas.</p>`:""}</section>`:""}
async function kerjaMasuk(fn,p,teks){try{await A.rpc(fn,p);P.set.hasil.unshift({teks});P.set.hasil=P.set.hasil.slice(0,5);P.set.galat=""}catch(e){P.set.galat=A.errMsg(e)}MK.yakin=null;await muatSetuju()}
function bindMasuk(){document.querySelectorAll("[data-masuk]").forEach(b=>b.onclick=()=>{const m=mintaMasuk().find(x=>x.id===b.dataset.masuk),ok=b.dataset.ok==="1";b.disabled=true;kerjaMasuk("pos_masuk_putus",{p_id:m.id,p_ok:ok},`${m.nama} ${ok?"boleh masuk hari ini.":"ditolak."}`)});
  document.querySelectorAll("[data-usir]").forEach(b=>b.onclick=()=>{const m=sedangMasuk().find(x=>x.id===b.dataset.usir);if(MK.yakin!==m.id){MK.yakin=m.id;A.render();return}b.disabled=true;kerjaMasuk("pos_masuk_keluarkan",{p_id:m.id},`${m.nama} sudah dikeluarkan.`)})}
// Permintaan baru muncul sendiri selama Kasir pemilik terbuka.
setInterval(async()=>{if(!S.user||!S.me||S.me.role!=="pemilik"||!MK.data||document.hidden||!A.daring())return;const n=mintaMasuk().length,s=JSON.stringify(MK.data);await muatMasuk();if(JSON.stringify(MK.data)===s)return;hitungBadge();A.renderTab();segar("setujui");if(mintaMasuk().length>n){A.getar([30,50,30]);A.toast(`${mintaMasuk()[mintaMasuk().length-1].nama} mau masuk. Buka Setujui.`,"info")}},30000);
async function muatSetuju(){const T=P.set;T.memuat=true;T.galat="";
  if(manajer()){await segarManajer();T.memuat=false;segar("setujui");A.renderTab();return}
  try{[T.void,T.tahan,T.dev,T.keluar,T.lembur,T.libur]=await Promise.all([A.rpc("pos_void_pending"),A.rpc("pos_held_list"),A.rpc("pos_devices_list"),A.rpc("pos_cash_expense_pending"),
      A.rpc("pos_overtime_pending"),A.rpc("pos_leave_list")]);T.dev=T.dev.filter(d=>d.status==="pending");
    T.tester=await A.rpc("pos_waste_request_list").catch(()=>[]);T.setoran=await A.rpc("pos_setoran").catch(()=>null);
    P.mlm.data=await A.rpc("pos_malam_ini").catch(()=>null);await muatMasuk();
    const minta=new Set(mintaMasuk().map(m=>m.kode));T.dev=T.dev.filter(d=>!minta.has(d.id.slice(0,8))); // HP-nya ikut disetujui bersama orangnya
    if(T.dev.length)await muatCabang();
    T.koreksi=((await A.rpc("pos_absen_koreksi_list").catch(()=>null))||{}).menunggu||[];
    hitungBadge();fotoSemua()}
  catch(e){T.galat=A.errMsg(e)}
  T.memuat=false;segar("setujui");A.renderTab()}
const liburMenunggu=()=>(P.set.libur||[]).filter(l=>l.status==="menunggu");
// Setoran tutup toko: kru menyerahkan uang di atas uang tinggal. DB lama: null, tidak ditampilkan.
const setoranMenunggu=()=>((P.set.setoran||{}).menunggu)||[];
function vSetoran(u){const T=P.set,k="u"+u.shift_id,isi=(T.setorIsi||{})[k]??String(u.jumlah),yakin=T.yakin&&T.yakin.k===k;
  return `<section class="card kartu-setoran"><div class="head"><h3>Uang dari ${esc(u.kasir||"kasir")}</h3><b>${rp(u.jumlah)}</b></div>
  <p class="small muted">Tutup toko ${esc(A.waktuHP(u.at))}</p>
  <label for="st-${esc(u.shift_id)}">Yang kamu terima (Rp)<input id="st-${esc(u.shift_id)}" data-setor-isi="${k}" inputmode="numeric" autocomplete="off" value="${esc(ribuan(isi))}"></label>
  <button type="button" class="btn${yakin?" lunas":""}" data-setor="${esc(u.shift_id)}"${isi===""?" disabled":""}>${yakin?`Yakin terima ${rp(Number(isi))}? Ketuk lagi`:"Sudah kuterima"}</button></section>`}
async function terimaSetoran(id){const T=P.set,k="u"+id,u=setoranMenunggu().find(x=>String(x.shift_id)===String(id));if(!u)return;
  const n=Number((T.setorIsi||{})[k]??u.jumlah);
  try{const r=await A.rpc("pos_setoran_terima",{p_shift:Number(id),p_jumlah:n});
    T.hasil.unshift({teks:`${rp(n)} dari ${u.kasir||"kasir"} sudah dicatat.${r.selisih<0?` Kurang ${rp(-r.selisih)} dari laporan kru.`:r.selisih>0?` Lebih ${rp(r.selisih)} dari laporan kru.`:""}`});
    T.hasil=T.hasil.slice(0,5);T.yakin=null;P.lap.data=null;P.kas.st=null;await muatSetuju()}
  catch(e){T.galat=A.errMsg(e);T.yakin=null;A.render()}}
function hitungBadge(){P.badge=mintaMasuk().length+setoranMenunggu().length+P.set.void.length+P.set.tahan.length+P.set.dev.length+(P.set.keluar||[]).length+(P.set.lembur||[]).length+liburMenunggu().length+(P.set.tester||[]).length+(P.set.koreksi||[]).length}
// Tester di atas batas per shift: stok baru dipotong kalau disetujui; ditolak = jadi selisih stok.
function vTester(q){const T=P.set,k="w"+q.id,yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null,f=(T.foto["w"+q.id]||{}).url;
  return `<section class="card kartu-tester"><div class="head"><h3>Tester · ${esc(q.name||"-")}</h3><b>${rp(q.value)}</b></div>
  <p class="small muted">${q.items.map(i=>`${esc(i.name)} ${esc(i.qty)} ${esc(i.unit)}`).join(", ")}${q.note?` · ${esc(q.note)}`:""} · ${esc(A.waktuHP(q.created_at))}</p>
  ${f?`<img class="foto-nota" src="${esc(f)}" alt="Foto tester ${esc(q.name)}">`:`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`}
  <div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-tester="${esc(q.id)}" data-setuju="1">${yakin===true?"Yakin setujui? Ketuk lagi":"Setujui (stok dipotong)"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-tester="${esc(q.id)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak (jadi selisih)"}</button></div></section>`}
// Lembur: jam absen di luar jadwal. Tanpa persetujuan tidak dibayar (closing molor / datang sendiri lebih cepat).
const menitTeks=m=>m>=60?`${Math.floor(m/60)} jam ${m%60?`${m%60} menit`:""}`.trim():`${m} menit`;
function vLembur(o){const T=P.set,k=`o${o.user_id}${o.day}`,yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null;
  return `<section class="card kartu-lembur"><div class="head"><h3>${esc(o.name||"-")} · ${esc(tglPendek(o.day))}</h3><b>${esc(menitTeks(o.out_min))}</b></div>
  ${A.tanya(`Jadwal ${esc(menitTeks(o.sched_min))} · absen ${esc(menitTeks(o.worked_min))}`,`Setujui hanya kalau lemburnya kamu minta. Tutup toko yang molor atau datang lebih cepat atas kemauan sendiri tidak dihitung.`)}
  <div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-lembur="${esc(o.user_id)}" data-hari="${esc(o.day)}" data-setuju="1">${yakin===true?"Yakin bayar? Ketuk lagi":"Setujui (dibayar)"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-lembur="${esc(o.user_id)}" data-hari="${esc(o.day)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak (tidak dibayar)"}</button></div></section>`}
// Koreksi absen (Tahap 28): kru lupa absen; setujui = absen ditambahkan pada jam itu (tanpa selfie).
function vKoreksi(x){const T=P.set,k="a"+x.id,yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null;
  return `<section class="card kartu-koreksi"><div class="head"><h3>${esc(x.name||"-")} · lupa absen ${esc(x.kind)}</h3><b>${esc(A.waktuHP(x.at))}</b></div>
  <p>${esc(x.reason)}</p><p class="small muted">Diminta ${esc(A.waktuHP(x.created_at))}. Cocokkan dengan jadwal atau CCTV sebelum menyetujui.</p>
  <div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-koreksi="${esc(x.id)}" data-setuju="1">${yakin===true?"Yakin setujui? Ketuk lagi":"Setujui"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-koreksi="${esc(x.id)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak"}</button></div></section>`}
function vLibur(l){const T=P.set,k="l"+l.id,yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null,f=(T.foto["l"+l.id]||{}).url;
  const tanda=[l.kind==="sakit"?`<span class="lencana kuning">sakit/darurat</span>`:"",l.late?`<span class="lencana merah">terlambat</span>`:"",
    l.clash?`<span class="lencana merah">bentrok: ${esc(l.others)} kru lain libur</span>`:"",l.ramai?`<span class="lencana abu">hari ramai</span>`:"",l.terpakai!=null?`<span class="lencana ${l.jatah&&l.terpakai>l.jatah?"merah":"abu"}">libur ke-${esc(l.terpakai)}${l.jatah?` dari jatah ${esc(l.jatah)}`:""} bulan itu${l.jatah&&l.terpakai>l.jatah&&l.potong?` · potong ${rp(l.potong)}`:""}</span>`:""].join(" ");
  return `<section class="card kartu-libur"><div class="head"><h3>${esc(l.name||"-")} · ${esc(tglPendek(l.day))}</h3>${tanda}</div>
  ${l.reason?`<p>${esc(l.reason)}</p>`:""}${l.photo_path?(f?`<img class="foto-nota" src="${esc(f)}" alt="Bukti ${esc(l.kind)} ${esc(l.name)}">`:`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`):""}
  <p class="small muted">Diajukan ${esc(A.waktuHP(l.created_at))}</p>
  <div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-libur="${esc(l.id)}" data-setuju="1">${yakin===true?"Yakin setujui? Ketuk lagi":"Setujui"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-libur="${esc(l.id)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak"}</button></div></section>`}
const fotoSemua=()=>{P.set.void.forEach(bukaFoto);P.set.tahan.forEach(n=>bukaFoto({nota_id:n.id,photo_path:n.photo_path}));
  (P.set.keluar||[]).forEach(e=>bukaFoto({nota_id:"k"+e.id,photo_path:e.photo_path}));
  liburMenunggu().forEach(l=>bukaFoto({nota_id:"l"+l.id,photo_path:l.photo_path}));
  (P.set.tester||[]).forEach(q=>bukaFoto({nota_id:"w"+q.id,photo_path:q.photo_path}))};
// Pengeluaran kecil kasir: uang sudah keluar dari laci. Tolak = tidak diakui, jadi selisih kas shift itu.
function vKeluarKasir(e){const T=P.set,k="k"+e.id,f=(T.foto[k]||{}).url,yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null;
  return `<section class="card kartu-keluar"><div class="head"><h3>${esc(e.reason)}</h3><b>${rp(e.amount)}</b></div>
  <p class="small muted">${esc(e.cashier||"Kasir")} · ${esc(A.waktuHP(e.at))}</p>
  ${f?`<img class="foto-nota" src="${esc(f)}" alt="Foto pengeluaran ${esc(e.reason)}">`:`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`}
  <div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-keluar="${esc(e.id)}" data-setuju="1">${yakin===true?"Yakin setujui? Ketuk lagi":"Setujui"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-keluar="${esc(e.id)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak"}</button></div></section>`}
async function putusKeluar(id,setuju){const T=P.set,e=(T.keluar||[]).find(x=>String(x.id)===String(id));if(!e)return;
  try{await A.rpc("pos_cash_expense_decide",{p_id:Number(id),p_approve:setuju});
    T.hasil.unshift({teks:setuju?`Pengeluaran ${e.reason} ${rp(e.amount)} disetujui.`:`Pengeluaran ${e.reason} ${rp(e.amount)} ditolak: dihitung sebagai selisih kas shift ${e.cashier||"kasir"}.`});
    T.hasil=T.hasil.slice(0,5);T.yakin=null;P.lap.data=null;await muatSetuju()}
  catch(x){T.galat=A.errMsg(x);T.yakin=null;A.render()}}
// Nota ditahan: dibuat saat offline di HP yang kemudian dicabut. Lepas tahanan = kode klaim aktif.
function vTahan(n){const T=P.set,k="t"+n.id,f=(T.foto[n.id]||{}).url,yakin=T.yakin&&T.yakin.k===k;
  return `<section class="card kartu-tahan" data-nota="${esc(n.no)}"><div class="head"><h3>Nota ${esc(n.no)}</h3><b>${rp(n.total)}</b></div>
  <p class="small muted">${esc(n.cashier||"Kasir")} · ${esc(n.device_label||"HP dicabut")} · ${esc(A.waktuHP(n.client_at))} · ${esc(n.method)}</p>
  ${(n.lines||[]).map(l=>baris(`${esc(l.qty)}× ${esc(l.item)} ${esc(l.variant)}${l.free?" (gratis)":""}`,rp(l.price*l.qty))).join("")}
  ${A.tanya(`Dijual offline di HP yang sudah dicabut.`,`Kode klaimnya belum bisa dipakai pelanggan.`)}
  ${f?`<img class="foto-nota" src="${esc(f)}" alt="Foto bukti nota ${esc(n.no)}">`:n.photo_path?`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`:""}
  <button type="button" class="btn${yakin?"":" ghost"}" data-lepas="${esc(n.id)}">${yakin?"Yakin lepas tahanan? Ketuk lagi":"Lepas tahanan"}</button></section>`}
async function lepasTahan(id){const T=P.set,n=T.tahan.find(x=>x.id===id);if(!n)return;
  try{await A.rpc("pos_hold_release",{p_nota:id});
    T.hasil.unshift({teks:`Tahanan nota ${n.no} dilepas. Kode klaimnya sudah bisa dipakai.`});
    T.hasil=T.hasil.slice(0,5);T.yakin=null;P.lap.data=null;await muatSetuju()}
  catch(e){T.galat=A.errMsg(e);T.yakin=null;A.render()}}
// Manajer (Atur > Batal nota): hanya pengajuan batal. Haknya dijaga server (pos_void_decide).
async function segarManajer(){const T=P.set;if(!mfaOk())return;try{T.void=await A.rpc("pos_void_pending");T.galat="";fotoSemua()}catch(e){T.galat=A.errMsg(e)}
  const n=T.void.filter(x=>x.boleh).length;if(n!==P.badge){P.badge=n;A.renderTab()}}
function vManajer(){const T=P.set;return `<section class="card"><div class="head"><h2>Setujui batal</h2><button type="button" class="btn sm ghost" id="set-muat"${T.memuat?" disabled":""}>Muat ulang</button></div>
  ${T.galat?`<p class="err" role="alert">${esc(T.galat)}</p>`:""}${T.void.length?"":T.memuat?A.kerangka(1):`<div class="kosong-gambar">${A.gbr("beres")}<p class="kabar-judul">Tidak ada yang menunggu.</p></div>`}</section>
  ${T.hasil.map(h=>`<section class="card hasil" role="status"><p><b>${esc(h.teks)}</b></p></section>`).join("")}${T.void.map(vVoid).join("")}`}
function vVoid(n){const T=P.set,k="v"+n.id,f=(T.foto[n.nota_id]||{}).url;
  const yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null;
  return `<section class="card kartu-void" data-nota="${esc(n.no)}"><div class="head"><h3>Nota ${esc(n.no)}</h3><b>${rp(n.total)}</b></div>
  <p class="small muted">${esc(n.cashier||"Kasir")} · ${esc(A.waktuHP(n.client_at))} · ${esc(n.method)}</p>
  ${(n.lines||[]).map(l=>baris(`${esc(l.qty)}× ${esc(l.item)} ${esc(l.variant)}${l.free?" (gratis)":""}`,rp(l.price*l.qty))).join("")}
  ${n.dibuat==null?`<p><b>Alasan:</b> ${esc(n.reason)}</p>`:`<div class="bt-fakta"><div>${A.gambarAlasan(n.reason)}<b>${esc(n.reason)}</b><span class="small muted">alasannya</span></div><div>${A.gbBatal(n.dibuat?"sudah":"belum")}<b>${n.dibuat?"Sudah dibuat":"Belum dibuat"}</b><span class="small muted">${n.dibuat?"bahannya dicatat terbuang":"stok kembali"}</span></div></div>`}
  ${n.claimed?`<p class="warn">Kode klaim sudah dipakai member${n.pulls?` (${esc(n.pulls)} kartu ditarik)`:""}. Menyetujui akan menarik kartunya kembali.</p>`:""}
  ${f?`<img class="foto-nota" src="${esc(f)}" alt="Foto bukti nota ${esc(n.no)}">`:n.photo_path?`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`:""}
  ${n.boleh===false?`<p class="warn">Minta pemilik yang memutuskan. ${n.sendiri?"Ini nota atau pengajuanmu sendiri.":"Jumlahnya di atas batasmu."}</p></section>`:`<div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-void="${esc(n.id)}" data-setuju="1">${yakin===true?"Yakin setujui batal? Ketuk lagi":"Setujui"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-void="${esc(n.id)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak"}</button></div></section>`}`}
const devKode=id=>id.slice(0,4).toUpperCase()+"-"+id.slice(4,8).toUpperCase();
function vDev(d,tolak){return `<div class="baris${d.id===S.device?" hp-ini":""}"><div>${d.id===S.device?`<span class="lencana hijau">HP yang kamu pegang</span> `:""}<b>${esc(d.label||"Perangkat")}</b>
  <div class="small muted kode">${esc(devKode(d.id))}${d.requested_at?` · didaftarkan ${esc(A.waktuHP(d.requested_at))}`:""}</div></div>${tolak}</div>`}
// HP yang sedang dipegang selalu di paling atas.
const hpDulu=l=>[...l].sort((a,b)=>(b.id===S.device)-(a.id===S.device));
// Perpanjang malam ini: jadwal asli tetap; jam di sini = izin lembur, dibayar menurut absen pulang dan paling lama sampai jam itu.
const JM=KasirKode.jamMalam;
const malamCentang=()=>{const M=P.mlm;return M.data.orang.filter(o=>M.lepas?!M.lepas.has(o.user_id):o.status!=="pulang")};
function vMalam(){const M=P.mlm,d=M.data;if(!d||!d.orang||!d.orang.length)return "";
  const ya=malamCentang(),{tambah,pilihan}=KasirKode.pilihanMalam(ya,d.batas,Date.now()),mati=M.sibuk||!ya.length?" disabled":"";
  const kini=ya.length&&ya.every(o=>o.sampai===ya[0].sampai)?ya[0].sampai:null;
  return `<section class="card" id="malam"><div class="head"><h2>Perpanjang malam ini</h2></div>
  ${A.tanya(`Dibayar menurut absen pulang.`,`Paling lama sampai jam yang kamu pilih. Jadwal asli tidak berubah.`)}
  <div class="malam-kru">${d.orang.map(o=>`<label class="cek"><input type="checkbox" data-malam-kru="${esc(o.user_id)}"${ya.includes(o)?" checked":""}><span>${esc(o.name||"-")}</span>
    <span class="malam-jam">${o.sampai?`sampai <b>${JM(o.sampai)}</b>`:o.status==="pulang"?`pulang ${JM(o.pulang_at)}`:o.jadwal_sampai?`jadwal ${JM(o.jadwal_sampai)}`:"tanpa jadwal"}</span></label>`).join("")}</div>
  ${M.galat?`<p class="err" role="alert">${esc(M.galat)}</p>`:""}
  ${tambah?`<button type="button" class="btn" data-malam="${tambah}"${mati}>${M.sibuk?"Menyimpan...":`Tambah 1 jam (sampai ${JM(tambah)})`}</button>`:""}
  ${ya.length?`<div class="malam-pilih" role="group" aria-label="Pilih jam selesai">${pilihan.map(t=>`<button type="button" data-malam="${t}" aria-pressed="${!!kini&&+new Date(kini)===+new Date(t)}"${mati}>${JM(t)}</button>`).join("")}</div>`:`<p class="small muted">Centang kru yang diperpanjang.</p>`}
  <p class="small" role="status" id="malam-kabar">${esc(M.kabar)}</p>
  ${ya.some(o=>o.sampai)?`<button type="button" class="btn ghost" data-malam=""${mati}>Batalkan perpanjangan</button>`:""}</section>`}
async function simpanMalam(sampai){const M=P.mlm,ya=malamCentang();if(M.sibuk||!ya.length)return;M.sibuk=true;M.galat="";M.kabar="";A.render();
  try{M.data=await A.rpc("pos_perpanjang_set",{p_users:ya.map(o=>o.user_id),p_sampai:sampai||null});
    const nama=ya.map(o=>o.name||"-").join(", ");M.kabar=sampai?`${nama} boleh sampai ${JM(sampai)}.`:`Perpanjangan ${nama} dibatalkan.`}
  catch(e){M.galat=A.errMsg(e)}
  M.sibuk=false;A.render()}
function bindMalam(){document.querySelectorAll("[data-malam]").forEach(b=>b.onclick=()=>simpanMalam(b.dataset.malam));
  document.querySelectorAll("[data-malam-kru]").forEach(c=>c.onchange=()=>{const M=P.mlm;
    M.lepas=M.lepas||new Set(M.data.orang.filter(o=>o.status==="pulang").map(o=>o.user_id));
    M.lepas[c.checked?"delete":"add"](c.dataset.malamKru);M.kabar="";A.render()})}
function vSetuju(){const T=P.set;
  return `<section class="card"><div class="head"><h2>Setujui</h2><button type="button" class="btn sm ghost" id="set-muat"${T.memuat?" disabled":""}>Muat ulang</button></div>
  ${T.galat?`<p class="err" role="alert">${esc(T.galat)}</p>`:""}</section>
  ${mintaMasuk().map(vMinta).join("")}
  ${vMalam()}
  ${T.hasil.map(h=>`<section class="card hasil" role="status"><p><b>${esc(h.teks)}</b></p>${h.hilang&&h.hilang.length?`<p class="warn" id="kartu-hilang">Kartu sudah tidak ada di inventori member: ${esc(h.hilang.join(", "))}. Periksa manual.</p>`:""}</section>`).join("")}
  ${setoranMenunggu().map(vSetoran).join("")}
  ${(T.setoran||{}).kurang>0?`<section class="card" id="laci-kurang"><p class="warn">Laci kurang ${rp(T.setoran.kurang)} untuk kembalian besok.</p></section>`:""}
  ${T.void.length||T.memuat?`<h3>Pengajuan batal (${T.void.length})</h3>${T.void.length?T.void.map(vVoid).join(""):A.kerangka(2)}`:""}
  ${T.tahan.length?`<h3>Nota ditahan (${T.tahan.length})</h3>${T.tahan.map(vTahan).join("")}`:""}
  ${(T.keluar||[]).length?`<h3>Pengeluaran kasir (${T.keluar.length})</h3>${T.keluar.map(vKeluarKasir).join("")}`:""}
  ${(T.lembur||[]).length?`<h3>Jam di luar jadwal (${T.lembur.length})</h3>${T.lembur.map(vLembur).join("")}`:""}
  ${(T.tester||[]).length?`<h3>Tester di atas batas (${T.tester.length})</h3>${T.tester.map(vTester).join("")}`:""}
  ${(T.koreksi||[]).length?`<h3>Koreksi absen (${T.koreksi.length})</h3>${T.koreksi.map(vKoreksi).join("")}`:""}
  ${liburMenunggu().length?`<h3>Pengajuan libur (${liburMenunggu().length})</h3>${liburMenunggu().map(vLibur).join("")}`:""}
  ${vSedangMasuk()}
  <h3>Perangkat menunggu (${T.dev.length})</h3>${T.dev.length?hpDulu(T.dev).map(d=>vDev(d,`<div class="dev-aksi"><button type="button" class="btn sm" data-dev="${esc(d.id)}" data-setuju="1" aria-label="Setujui perangkat ${esc(d.label||devKode(d.id))}">Setujui</button>
    ${banyakCabang()?`<label class="small pilih-cabang">untuk cabang ${pilihCabang("sc-"+d.id,SC[d.id]||1,"Cabang untuk "+(d.label||devKode(d.id)))}</label>`:""}<button type="button" class="btn sm ghost" data-dev="${esc(d.id)}" data-setuju="0" aria-label="Tolak perangkat ${esc(d.label||devKode(d.id))}">Tolak</button></div>`)).join(""):(T.memuat?A.kerangka(1):[T.void,T.tahan,T.keluar,T.lembur,T.tester,T.koreksi,liburMenunggu(),mintaMasuk(),sedangMasuk()].some(x=>(x||[]).length)?`<p class="muted">Tidak ada perangkat menunggu.</p>`:`<div class="kosong-gambar">${A.gbr("beres")}<p class="kabar-judul">Tidak ada perangkat menunggu.</p></div>`)}`}
async function putusVoid(id,setuju){const T=P.set,n=T.void.find(x=>String(x.id)===String(id));if(!n)return;
  try{const r=await A.rpc("pos_void_decide",{p_req:Number(id),p_approve:setuju});
    T.hasil.unshift({teks:r.approved?`Nota ${n.no} dibatalkan.${S.batal&&S.batal.aktif&&n.total?` Kasir diminta mengembalikan ${rp(n.total)}.`:""}`:`Pengajuan batal nota ${n.no} ditolak.`,hilang:r.cards_missing||[]});
    T.hasil=T.hasil.slice(0,5);T.yakin=null;P.lap.data=null;await muatSetuju()}
  catch(e){T.galat=A.errMsg(e);T.yakin=null;A.render()}}
async function putusDev(id,setuju){const pil=$("sc-"+id),cab=pil?Number(pil.value):1;
  try{await A.rpc("pos_device_decide",{p_device:id,p_approve:setuju});
    // HP baru masuk cabang 1 (bawaan server); pindahkan kalau pemilik memilih cabang lain.
    if(setuju&&cab!==1){await A.rpc("pos_device_cabang_set",{p_device:id,p_cabang:cab});await muatCabang()}
    await A.muatMe();await Promise.all([muatSetuju(),P.atur.cat?muatAtur():0])}
  catch(e){P.set.galat=A.errMsg(e);A.render()}}
async function putusSdm(fn,args,teks){const T=P.set;
  try{await A.rpc(fn,args);T.hasil.unshift({teks});T.hasil=T.hasil.slice(0,5);T.yakin=null;KY.data=null;await muatSetuju()}
  catch(e){T.galat=A.errMsg(e);T.yakin=null;A.render()}}
function bindSetuju(){
  document.querySelectorAll("[data-setor-isi]").forEach(i=>i.oninput=()=>{const T=P.set,d=digit(i.value);(T.setorIsi=T.setorIsi||{})[i.dataset.setorIsi]=d;i.value=ribuan(d);
    T.yakin=null;const b=document.querySelector(`[data-setor="${i.dataset.setorIsi.slice(1)}"]`);b.disabled=d==="";b.textContent="Sudah kuterima";b.classList.remove("lunas")});
  document.querySelectorAll("[data-setor]").forEach(b=>b.onclick=()=>{const k="u"+b.dataset.setor;
    if(P.set.yakin&&P.set.yakin.k===k){b.disabled=true;terimaSetoran(b.dataset.setor)}else{P.set.yakin={k};A.render()}});
  const m=$("set-muat");if(m)m.onclick=()=>muatSetuju();bindMasuk();bindCabangPilih();bindMalam();
  document.querySelectorAll("[data-lembur]").forEach(b=>b.onclick=()=>{const k=`o${b.dataset.lembur}${b.dataset.hari}`,setuju=b.dataset.setuju==="1",y=P.set.yakin;
    if(y&&y.k===k&&y.setuju===setuju){b.disabled=true;const o=P.set.lembur.find(x=>x.user_id===b.dataset.lembur&&x.day===b.dataset.hari)||{};
      putusSdm("pos_overtime_decide",{p_user:b.dataset.lembur,p_day:b.dataset.hari,p_ok:setuju},`Lembur ${o.name||""} ${tglPendek(b.dataset.hari)} ${setuju?"disetujui (dibayar)":"ditolak (tidak dibayar)"}.`)}
    else{P.set.yakin={k,setuju};A.render()}});
  document.querySelectorAll("[data-tester]").forEach(b=>b.onclick=()=>{const k="w"+b.dataset.tester,setuju=b.dataset.setuju==="1",y=P.set.yakin;
    if(y&&y.k===k&&y.setuju===setuju){b.disabled=true;putusSdm("pos_waste_request_decide",{p_id:Number(b.dataset.tester),p_ok:setuju},setuju?"Tester disetujui, stok dipotong.":"Tester ditolak: dihitung sebagai selisih stok.")}
    else{P.set.yakin={k,setuju};A.render()}});
  document.querySelectorAll("[data-koreksi]").forEach(b=>b.onclick=()=>{const k="a"+b.dataset.koreksi,setuju=b.dataset.setuju==="1",y=P.set.yakin;
    if(y&&y.k===k&&y.setuju===setuju){b.disabled=true;const x=(P.set.koreksi||[]).find(z=>String(z.id)===b.dataset.koreksi)||{};
      putusSdm("pos_absen_koreksi_putus",{p_id:Number(b.dataset.koreksi),p_ok:setuju},`Koreksi absen ${x.name||""} ${setuju?"disetujui":"ditolak"}.`)}
    else{P.set.yakin={k,setuju};A.render()}});
  document.querySelectorAll("[data-libur]").forEach(b=>b.onclick=()=>{const k="l"+b.dataset.libur,setuju=b.dataset.setuju==="1",y=P.set.yakin;
    if(y&&y.k===k&&y.setuju===setuju){b.disabled=true;const l=P.set.libur.find(x=>String(x.id)===b.dataset.libur)||{};
      putusSdm("pos_leave_decide",{p_id:Number(b.dataset.libur),p_ok:setuju},`Libur ${l.name||""} ${l.day?tglPendek(l.day):""} ${setuju?"disetujui":"ditolak"}.`)}
    else{P.set.yakin={k,setuju};A.render()}});
  document.querySelectorAll("[data-void]").forEach(b=>b.onclick=()=>{const k="v"+b.dataset.void,setuju=b.dataset.setuju==="1",y=P.set.yakin;
    if(y&&y.k===k&&y.setuju===setuju){b.disabled=true;putusVoid(b.dataset.void,setuju)}else{P.set.yakin={k,setuju};A.render()}});
  document.querySelectorAll("[data-lepas]").forEach(b=>b.onclick=()=>{const k="t"+b.dataset.lepas,y=P.set.yakin;
    if(y&&y.k===k){b.disabled=true;lepasTahan(b.dataset.lepas)}else{P.set.yakin={k};A.render()}});
  document.querySelectorAll("[data-dev]").forEach(b=>b.onclick=()=>{b.disabled=true;putusDev(b.dataset.dev,b.dataset.setuju==="1")});
  document.querySelectorAll("[data-keluar]").forEach(b=>b.onclick=()=>{const k="k"+b.dataset.keluar,setuju=b.dataset.setuju==="1",y=P.set.yakin;
    if(y&&y.k===k&&y.setuju===setuju){b.disabled=true;putusKeluar(b.dataset.keluar,setuju)}else{P.set.yakin={k,setuju};A.render()}})}

/* ---------- Atur ---------- */
const IKON={orang:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.4-4 3-6 6.5-6s6.100 2 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',tambah:'<circle cx="10" cy="8" r="3.700"/><path d="M3 20c.4-4 3.200-6 7-6 1.500 0 2.800.3 3.900.9M18 14v7M14.500 17.500h7"/>',
  gaji:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.600"/><path d="M6.500 9.500v0M17.500 14.500v0"/>',umum:'<path d="M4 10v4h3l7 4.500v-13L7 10zM17.500 9.500a4 4 0 0 1 0 5"/>',gelas:'<path d="M6 8h12l-1.500 12.500h-9zM5 8h14M13 8l1.500-5H17"/>',
  bayar:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',diskon:'<path d="M4 4h8l8.500 8.500-8 8L4 12zM8.500 8.500v0"/>',laci:'<path d="M4 4h16v7H4zM3 11h18v9H3zM9.500 15.500h5"/>',cabang:'<path d="M4 10l1.500-5h13L20 10M4 10h16M5.500 10v10h13V10M10 20v-5h4v5"/>',
  jam:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',cetak:'<path d="M7 9V3h10v6M5 9h14a2 2 0 0 1 2 2v6h-4M7 17H3v-6a2 2 0 0 1 2-2M7 14h10v7H7z"/>',hp:'<rect x="7" y="2.500" width="10" height="19" rx="2"/><path d="M11 18.500h2"/>',nota:'<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12.500h5"/>',
  simpan:'<path d="M12 3v11M8 10.500l4 4 4-4M4 16v4h16v-4"/>',cari:'<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>',balik:'<path d="M14.500 5l-7 7 7 7"/>',ulang:'<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300M19.500 3.500v4.700h-4.700"/>',jadwal:'<rect x="3.500" y="5" width="17" height="15" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  buku:'<path d="M12 6.500C9.500 4.500 6 4.500 3.500 5.500v13c2.500-1 6-1 8.500 1 2.500-2 6-2 8.500-1v-13c-2.500-1-6-1-8.500 1zM12 6.500v13"/>',absen:'<path d="M4 12.500l5 5L20 6.500"/>',keluar:'<path d="M14 4H5v16h9M10 12h11M17.500 8.500L21 12l-3.500 3.500"/>',plus:'<circle cx="12" cy="12" r="8.500"/><path d="M12 8v8M8 12h8"/>',naik:'<path d="M5 15l7-7 7 7"/>',turun:'<path d="M5 9l7 7 7-7"/>',antre:'<circle cx="5" cy="8" r="2.5"/><circle cx="12" cy="8" r="2.5"/><circle cx="19" cy="8" r="2.5"/><path d="M2.500 18v-4h5v4M9.500 18v-4h5v4M16.500 18v-4h5v4"/>',topi:'<path d="M5 14a7 7 0 0 1 14 0zM3 14h18M12 7V5"/>'};
// Layar Menu, Antrean, dan Tutup pesanan online ada di menu-atur.js.
const ik=(n,k="")=>`<span class="at-ik ${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON[n]}</svg></span>`;
// Satu baris tujuan: s = bagian Atur, ke = "bagian|orang|urusan", m = 1 marun (karyawan), 2 garis merah (mengeluarkan)
const br=b=>`<button type="button" class="at-br" ${b.s?`data-seksi="${b.s}"`:b.ke?`data-ke="${esc(b.ke)}"${b.tuju?` data-tuju="${b.tuju}"`:""}${b.lipat?` data-lipat="${b.lipat}"`:""}`:`id="${b.id}"`}>${ik(b.i,["","mr","hp2"][b.m||0])}<span class="at-tx"><b>${esc(b.j)}</b><small>${esc(b.t)}</small></span>${b.n?`<em>${esc(b.n)}</em>`:""}<i class="at-pn"></i></button>`;
// Isi Atur: empat kelompok. k = kata sehari-hari untuk kotak cari.
const GRUP=[["Karyawan",[{s:"karyawan",i:"orang",j:"Daftar karyawan",t:"Upah, jadwal, absen, jabatan, HP",k:"pegawai staf kru orang nama anak buah",m:1},{s:"gaji",i:"gaji",j:"Gaji",t:"Lembur, tip, uang muka, slip",k:"bayar upah kasbon pinjam gajian",m:1},{s:"umum",i:"umum",j:"Pengumuman",t:"Pesan yang dibaca kru saat buka toko",k:"info kabar beritahu pesan kru",m:1},{s:"panduan",i:"buku",j:"Panduan karyawan",t:"Nyala atau mati, siapa membaca, ubah isi",k:"sop buku lemari cara kerja belajar",m:1}]],
  ["Jualan",[{s:"menu",i:"gelas",j:"Menu",t:"Tambah, foto, harga, urutan, habis",k:"minuman makanan produk teh habis deskripsi topping gambar ukuran pilihan dijual qr"},{s:"metode",i:"bayar",j:"Metode bayar",t:"Tunai, QRIS, dan lainnya",k:"qris transfer cash pembayaran bank dana"},{s:"diskon",i:"diskon",j:"Diskon",t:"Potongan harga dan jam berlakunya",k:"promo murah happy hour potongan"}]],
  ["Toko",[{s:"jam",i:"jam",j:"Jam buka dan libur",t:"Jam toko, libur, tutup pesanan online",k:"tutup operasional tanggal merah pesanan online stop berhenti"},{s:"antrean",i:"antre",j:"Antrean",t:"Nyala atau mati: minuman, online, cetak",k:"antre nomor tv sakelar saklar foto booth"},{s:"laci",i:"laci",j:"Laci kas",t:"Uang di laci, batas, target omzet",k:"kas duit ambil setor tutup paksa shift target"},{s:"batal",i:"ulang",j:"Batal nota",t:"Uang kembali, manajer, teks nota",k:"refund pengembalian void setujui salah pesanan"},{s:"cabang",i:"cabang",j:"Cabang",t:"Tempat jualan dan krunya",k:"lokasi alamat karavan buka baru"}]],
  ["Alat",[{s:"masuk",i:"tambah",j:"Persetujuan masuk",t:"Karyawan menunggu disetujui dulu",k:"login izin acc setujui tolak keluarkan karyawan kru jam kerja sakelar"},{s:"printer",i:"cetak",j:"Printer",t:"Sambungkan dan coba cetak",k:"struk nota kertas bluetooth label"},{s:"notalama",i:"cari",j:"Nota lama dan layar",t:"Kru mencari nota kemarin, layar tetap nyala",k:"struk nomor cetak ulang tidur mati hp redup"},{s:"member",i:"nota",j:"Nota member",t:"Member datang lagi, email tidak dieja",k:"scan kartu cari email pelanggan kolam sakelar sebut"},{s:"perangkat",i:"hp",j:"Perangkat",t:"HP yang boleh dipakai jualan",k:"hp ipad cabut blokir mode uji latihan hapus nota"},{s:"wa",i:"nota",j:"Nota WA dan email",t:"Nota yang dikirim ke pembeli",k:"struk whatsapp kirim pelanggan"},{s:"backup",i:"simpan",j:"Backup",t:"Simpan salinan data ke HP kamu",k:"cadangan unduh data hilang foto lama"}]]];
const LAIN=[{s:"menu",i:"plus",j:"Tambah menu",t:"Foto, nama, ukuran, dan harga",k:"menu baru minuman makanan"},{s:"jam",i:"jam",j:"Tutup pesanan online",t:"Satu tombol, bisa buka sendiri",k:"stop matikan qr meja scan"},
  {ke:"karyawan||baru",i:"tambah",j:"Daftarkan karyawan baru",t:"Buat kode undangan, kirim lewat WhatsApp",k:"daftar tambah undang pegawai staf kru orang akun",m:1},
  {ke:"karyawan||",tuju:"upah",i:"gaji",j:"Ubah upah",t:"Per jam atau per bulan, pilih orangnya",k:"gaji naik bayaran",m:1},{ke:"karyawan||",tuju:"jadwal",i:"jadwal",j:"Ubah jadwal satu orang",t:"Jam kerja mingguan atau satu hari",k:"shift jam kerja masuk tukar",m:1},
  {ke:"karyawan||minggu",i:"jadwal",j:"Jadwal minggu ini",t:"Semua orang, dan hari khusus",k:"shift kru tanggal merah ramai",m:1},{ke:"karyawan||libur",i:"jam",j:"Libur karyawan",t:"Siapa libur tanggal berapa",k:"cuti sakit izin jatah atur",m:1},
  {ke:"karyawan||",tuju:"jatah",i:"jam",j:"Jatah libur satu orang",t:"Berapa hari libur sebulan",k:"cuti atur",m:1},{ke:"karyawan||catatan",i:"absen",j:"Catatan absen",t:"Telat, lupa absen, betulkan jam",k:"terlambat pulang masuk hadir",m:1},
  {ke:"karyawan||",lipat:"sdm-atur",i:"jam",j:"Aturan lembur, telat, bonus, dan libur",t:"Berlaku untuk semua karyawan",k:"tarif setelan sdm toleransi potongan omzet",m:1},{ke:"karyawan||",lipat:"aturan-absen",i:"hp",j:"Aturan dan lokasi absen",t:"HP terdaftar, tanpa sinyal, lokasi karavan",k:"gps jauh",m:1},
  {ke:"karyawan||",tuju:"keluar",i:"keluar",j:"Keluarkan karyawan",t:"Untuk yang sudah berhenti",k:"pecat resign berhenti hapus blokir pegawai staf",m:2}];
const NAMA_SEKSI=Object.fromEntries(GRUP.flatMap(x=>x[1]).map(b=>[b.s,b.j]));NAMA_SEKSI.karyawan="Karyawan";
const cariAtur=q=>{const kata=q.toLowerCase().split(/\s+/).filter(Boolean);return [...GRUP.flatMap(x=>x[1]),...LAIN].filter(b=>{const t=`${b.j} ${b.t} ${b.k}`.toLowerCase();return kata.every(w=>t.includes(w))})};
// Pindah halaman di dalam Atur. Jejaknya disimpan supaya Kembali (tombol layar maupun tombol HP) pulang ke tempat dan gulungan semula.
function pergi(sec,org=null,bag=null,lain={}){const G=P.atur;G.jejak.push({sec:G.sec,org:G.org,bag:G.bag,tuju:G.tuju,y:scrollY});
  Object.assign(G,{sec,org:org||null,bag:bag||null,tuju:lain.tuju||null,yakin:null,galat:""});SF.galat="";
  if(sec==="gaji")GJ.data=null;if(sec==="batal")muatBatal();if(sec==="panduan")muatPanduan();if(sec==="notalama")muatNL();if(sec==="member"){MB.isi=null;muatMB()}if(sec==="masuk"){MK.isi=null;muatSetelMasuk()}if(sec==="laci"||sec==="jam")muatKas();if(sec==="jam"||sec==="antrean")MA.muat();if((sec==="karyawan"||sec==="umum")&&!G.org)segarKaryawan();
  tampilAtas()}
function tampilAtas(){A.render();scrollTo(0,0);const h=document.querySelector(".at-bl h2");if(h)h.focus({preventScroll:true})}
function mundur(){const G=P.atur;if(!G.sec)return false;const j=G.jejak.pop()||{sec:null,org:null,bag:null,y:0};Object.assign(G,{sec:j.sec,org:j.org,bag:j.bag,tuju:j.tuju||null,yakin:null,galat:""});
  if(G.sec==="gaji"&&!GJ.data)muatGaji();tampilAtas();scrollTo(0,j.y||0);return true}
function pulang(){const G=P.atur;if(!G.sec&&!scrollY)return;Object.assign(G,{sec:null,org:null,bag:null,tuju:null,jejak:[],q:"",yakin:null,galat:""});tampilAtas()}
const muatTunggu=async()=>{for(let i=0;i<60&&(KY.sibuk||!KY.data)&&!KY.galat;i++)await new Promise(r=>setTimeout(r,100))};
const segarKaryawan=()=>{if(!KY.sibuk&&(!KY.at||Date.now()-KY.at>6e4)&&A.daring())muatKaryawan(true)};
function bukaLipat(id){const e=$(id),d=e&&(e.tagName==="DETAILS"?e:e.querySelector("details"));if(d){d.open=true;e.scrollIntoView({block:"start"})}}
async function muatAtur(){const G=P.atur;G.memuat=true;G.galat="";
  try{[G.cat,G.devs]=await Promise.all([A.rpc("pos_catalog_all"),A.rpc("pos_devices_list"),muatCabang()])}
  catch(e){G.galat=A.errMsg(e)}
  G.memuat=false;segar("atur")}
// Simpan lewat RPC, lalu muat ulang daftar Atur dan katalog kasir (supaya tab Jual memakai harga baru).
async function simpan(fn,p,teks){const G=P.atur;G.galat="";
  try{await A.rpc(fn,{p});await Promise.all([muatAtur(),A.muatMe()]);A.toast(teks||"Tersimpan.")}
  catch(e){G.galat=A.errMsg(e);A.render()}}
const nilai=id=>{const e=$(id);return e?e.value.trim():""};
const toggle=(attr,id,aktif)=>`<button type="button" class="btn sm ghost" ${attr}="${esc(id)}" data-aktif="${aktif?"0":"1"}">${aktif?"Nonaktifkan":"Aktifkan"}</button>`;
const lencanaOff=a=>a?"":` <span class="lencana abu">Nonaktif</span>`;
// Pilihan pesanan (less sugar, extra shot, ...). Bahan untuk extra diatur lewat chat Claude (pos_option_save).
function vOpsiAtur(c){const os=c.options||[];
  return `<section class="card" id="opsi-atur"><h3>Pilihan pesanan</h3>${A.tanya(``,`Muncul saat kasir memilih menu yang "Pakai pilihan". Grup bertanda "satu saja" hanya boleh dipilih satu, misalnya Gula.`)}
  ${os.length?os.map(o=>`<div class="baris-atur"><span class="nama">${esc(o.grp)}: ${esc(o.name)}${o.single?"":` <span class="small muted">(boleh banyak)</span>`}${o.ingredient?` <span class="small muted">· ${esc(o.ingredient)} ${esc(o.ingredient_qty)}</span>`:""}${lencanaOff(o.active)}</span>
    <input id="oh-${esc(o.id)}" inputmode="numeric" autocomplete="off" value="${esc(o.price)}" aria-label="Harga tambahan ${esc(o.name)}">
    <button type="button" class="btn sm" data-opsi-harga="${esc(o.id)}" aria-label="Simpan harga ${esc(o.name)}">Simpan</button>
    ${toggle("data-opsi-aktif",o.id,o.active)}</div>`).join(""):`<p class="muted">Belum ada pilihan.</p>`}
  <label for="op-grp">Grup<input id="op-grp" autocomplete="off" placeholder="mis. Gula, Es, Extra, Topping"></label>
  <label for="op-nama">Nama pilihan<input id="op-nama" autocomplete="off" placeholder="mis. Extra shot"></label>
  <label for="op-harga">Harga tambahan (Rp)<input id="op-harga" inputmode="numeric" autocomplete="off" value="0"></label>
  <label class="cek"><input type="checkbox" id="op-satu" checked> Satu saja per grup</label>
  <button type="button" class="btn" id="op-tambah">Tambah pilihan</button></section>`}
const jenisMetode=k=>({tunai:"Tunai",qris:"QRIS",transfer:"Transfer"}[k]||k);
function vMetodeAtur(c){return `<section class="card"><h3>Yang bisa dipakai pembeli</h3>${c.methods.map(m=>`<div class="baris"><span>${esc(m.name)} <span class="small muted">(${esc(jenisMetode(m.kind))})</span>${lencanaOff(m.active)}</span>${toggle("data-metode",m.id,m.active)}</div>`).join("")}</section>
  ${"foto_tunai" in aturanKini()?`<section class="card"><h3>Foto bukti</h3><p class="small muted">QRIS dan transfer selalu difoto.</p>${saklarAturan(["foto_tunai"])}</section>`:""}
  <section class="card"><h3>Metode baru</h3><label for="mt-nama">Nama<input id="mt-nama" autocomplete="off"></label>
  <label for="mt-jenis">Jenis<select id="mt-jenis"><option value="tunai">Tunai</option><option value="qris">QRIS</option><option value="transfer">Transfer</option></select></label>
  <button type="button" class="btn" id="mt-tambah">Tambah metode</button></section>`}
const teksDiskon=d=>d.kind==="persen"?esc(d.value)+"%":rp(d.value);
function vDiskonAtur(c){return `<section class="card"><h3>Diskon yang ada</h3>${c.discounts.length?c.discounts.map(d=>`<div class="baris"><span>${esc(d.name)} <span class="small muted">(${teksDiskon(d)}${d.hour_from!=null&&d.hour_to!=null?` · jam ${esc(d.hour_from)}.00-${esc(d.hour_to)}.00`:""})</span>${lencanaOff(d.active)}</span>${toggle("data-diskon",d.id,d.active)}</div>`).join(""):`<p class="muted">Belum ada diskon.</p>`}</section>
  <section class="card"><h3>Diskon baru</h3><label for="dk-nama">Nama<input id="dk-nama" autocomplete="off"></label>
  <label for="dk-jenis">Jenis<select id="dk-jenis"><option value="persen">Persen (%)</option><option value="rupiah">Rupiah</option></select></label>
  <label for="dk-nilai">Nilai<input id="dk-nilai" inputmode="numeric" autocomplete="off"></label>
  <div class="aksi2"><label for="dk-dari">Happy hour dari jam (opsional)<input id="dk-dari" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="mis. 14"></label>
  <label for="dk-sampai">sampai jam<input id="dk-sampai" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="mis. 17"></label></div>
  <button type="button" class="btn" id="dk-tambah">Tambah diskon</button></section>`}
const statusDev={approved:"Disetujui",pending:"Menunggu",revoked:"Dicabut"};
// Mode uji per HP: 2 jam latihan (nota UJI tidak masuk omzet/kas/stok/kartu), bisa dimatikan kapan saja.
const ujiNyala=d=>d.test_until&&new Date(d.test_until).getTime()>Date.now();
function vPerangkatAtur(){const G=P.atur;
  return `<section class="card">${A.tanya(`Mode uji = latihan 2 jam, tidak dihitung.`,`Notanya bertanda UJI dan tidak masuk omzet, kas, stok, atau kartu.`)}${G.devs.length?hpDulu(G.devs).map(d=>{const yakin=G.yakin===d.id,nama=esc(d.label||devKode(d.id));
    return vDev(d,`<div class="dev-aksi at-hp"><span class="lencana ${d.status==="approved"?"":"kuning"}">${esc(statusDev[d.status]||d.status)}</span>${d.status==="approved"
      ?`${ujiNyala(d)?`<button type="button" class="btn sm" data-uji="${esc(d.id)}" data-menit="0" aria-label="Matikan mode uji ${nama}">Uji s/d ${esc(A.waktuHP(d.test_until))} · Matikan</button>`
        :`<button type="button" class="btn sm ghost" data-uji="${esc(d.id)}" data-menit="120" aria-label="Nyalakan mode uji ${nama}">Mode uji</button>`}
      <button type="button" class="btn sm ghost" data-cabut="${esc(d.id)}" aria-label="Cabut perangkat ${nama}">${yakin?"Yakin? Ketuk lagi":"Cabut"}</button>${vCabangHp(d)}`
      :`<button type="button" class="btn sm" data-dev-atur="${esc(d.id)}" aria-label="Setujui perangkat ${esc(d.label||devKode(d.id))}">Setujui</button>`}</div>`)}).join(""):`<p class="muted">Belum ada perangkat.</p>`}${vHapusUji()}</section>`}
// Hapus nota uji (Tahap 30): ketuk pertama menghitung, ketuk kedua menghapus tepat sejumlah itu (server menolak bila berubah).
const HU={n:null,shift:0,sibuk:false};
const vHapusUji=()=>`<div class="hapus-uji" role="status">${HU.n===null?`<button type="button" class="btn sm ghost" id="hu-cek"${HU.sibuk?" disabled":""}>Hapus nota uji</button>`
  :HU.n?`<p class="small">Hapus ${esc(HU.n)} nota uji? Nota asli tidak tersentuh.${HU.shift?` ${esc(HU.shift)} shift latihan tetap disimpan (tidak dihitung).`:""}</p><div class="aksi2"><button type="button" class="btn sm ghost" id="hu-batal">Jangan</button><button type="button" class="btn sm lunas" id="hu-hapus"${HU.sibuk?" disabled":""}>Ya, hapus ${esc(HU.n)} nota uji</button></div>`
  :`<p class="small muted">Tidak ada nota uji.</p>`}</div>`;
async function cekHapusUji(){HU.sibuk=true;A.render();
  try{const r=await A.rpc("pos_uji_hitung",{});HU.n=Number(r.notas);HU.shift=Number(r.shift_latihan)||0}catch(e){A.toast(A.errMsg(e),"galat")}HU.sibuk=false;A.render()}
async function hapusUji(){HU.sibuk=true;A.render();
  try{const n=await A.rpc("pos_uji_hapus",{p_expected:HU.n});A.toast(`${n} nota uji dihapus.`);P.lap.data=null}catch(e){A.toast(A.errMsg(e),"galat")}
  HU.n=null;HU.sibuk=false;A.render()}
// Riwayat masuk 14 hari (sekali per akun per HP per hari).
const LG={data:null,galat:""};
async function muatLogin(){try{LG.data=await A.rpc("pos_login_log",{})}catch(e){LG.galat=A.errMsg(e)}A.render(true)}
const MA=window.KasirMenuAtur({A,ik,br,G:()=>P.atur,pergi:(...x)=>pergi(...x),mundur:()=>mundur(),muatAtur:()=>muatAtur(),vOpsi:c=>vOpsiAtur(c)});
const vLogin=()=>`<section class="card" id="log-masuk"><h3>14 hari terakhir</h3>${LG.galat?`<p class="err">${esc(LG.galat)}</p>`:""}
  ${!LG.data?`<button type="button" class="btn sm ghost" id="lg-muat">Lihat</button>`:LG.data.length?LG.data.map(x=>baris(`${esc(x.name||"-")}<div class="small muted">${esc(x.device)}</div>`,esc(A.waktuHP(x.at)))).join(""):`<p class="muted">Belum ada.</p>`}</section>`;
/* Staf (Tahap 14): yang perlu dibereskan, undang karyawan baru dengan kode 8 angka, keluarkan karyawan.
   Butuh fungsi pos_security_status dkk; bila database belum punya, layar lama ditampilkan. */
const SF0=()=>({data:null,galat:"",lama:false,kode:null,nama:"",sibuk:false});
let SF=SF0();
async function ambilStaf(){
  try{SF.data=await A.rpc("pos_security_status",{});SF.lama=false}
  catch(e){const m=String((e&&(e.message||e.code))||e);
    if(/pos_security_status|schema cache|PGRST202|does not exist/i.test(m))SF.lama=true;else SF.galat=A.errMsg(e)}}
async function muatStaf(){SF.sibuk=true;SF.galat="";segar("atur");await ambilStaf();SF.sibuk=false;segar("atur")}
const KURANG={jam_buka:"Jam buka toko belum diisi (Atur → Jam buka dan libur). Tanpa ini nota di luar jam buka tidak ditandai.",
  lokasi:"Lokasi karavan belum disimpan (Aturan dan lokasi absen, di bawah). Tanpa ini absen dari tempat lain tidak ketahuan.",
  batas_laci:"Batas uang di laci belum diisi (Atur → Laci kas).",target:"Target omzet belum diisi (Atur → Laci kas)."};
function masalahKeamanan(d){const m=[];
  if(!d.kasir_count)m.push("Belum ada akun kasir. Karyawan jangan memakai akun pemilik: ketuk Daftarkan karyawan baru, satu kode untuk satu orang.");
  if(d.owner_open_shift)m.push("Ada shift terbuka atas nama pemilik. Kalau yang berjualan karyawan, tutup shift itu dan minta dia masuk dengan akunnya sendiri.");
  if(d.owner_notas_7d>0)m.push(`${d.owner_notas_7d} nota dalam 7 hari terakhir dijual dengan akun pemilik, jadi tidak ketahuan siapa kasirnya.`);
  for(const x of d.staff||[])if(x.role==="kasir"&&!x.phone)m.push(`${x.name||"Kasir"} belum punya nomor HP. Isi di Admin Kolam Koi → Karyawan, supaya dia tidak bisa mengambil kartu koi dari nota buatannya sendiri.`);
  if(d.old_open_shift)m.push("Ada shift yang terbuka lebih dari 18 jam. Tutup dari Atur → Laci kas → Tutup paksa.");
  for(const s of d.staff||[])if(s.role==="pemilik"&&!s.mfa)m.push(`${s.name||"Pemilik"} belum memasang verifikasi 2 langkah.`);
  for(const k of d.missing||[])if(KURANG[k])m.push(KURANG[k]);
  return m}
// Nama, nomor HP, dan pemilik lain diubah di Admin Kolam Koi (satu tempat untuk semua aplikasi).
function vAdminKolam(){return `<section class="card"><h3>Ubah nama atau nomor HP</h3>${A.tanya(`Di Admin Kolam Koi, bagian Karyawan.`,`Menambah pemilik lain juga di sana.`)}
  ${CFG.kolamUrl?`<a class="btn ghost" id="staf-link" href="${esc(CFG.kolamUrl)}admin/" target="_blank" rel="noopener">Buka Admin Kolam Koi</a>`:`<p class="small muted">Alamat Kolam Koi belum diatur.</p>`}</section>`}
function vKeamanan(){const d=SF.data;if(!d)return SF.galat?`<section class="card"><p class="err" role="alert">${esc(SF.galat)}</p></section>`:"";const m=masalahKeamanan(d);
  if(!m.length)return "";
  return `<details class="card at-lipat at-awas" id="staf-aman"><summary><b>Keamanan: ${m.length} hal perlu dibereskan</b></summary><div class="at-isi"><ol>${m.map(x=>`<li>${esc(x)}</li>`).join("")}</ol></div></details>`}
function vBaru(){const d=SF.data,K=SF.kode,alamat=location.origin+location.pathname;
  if(SF.lama)return `<section class="card"><p>Kode undangan belum aktif di database ini. Tambahkan karyawan lewat Admin Kolam Koi dulu.</p></section>`+vAdminKolam();
  const langkah=(n,j,t)=>`<li><b>${j}</b><span>${t}</span></li>`;
  return `<section class="card" id="staf-undang">${SF.galat?`<p class="err" role="alert">${esc(SF.galat)}</p>`:""}
    ${K?`<h3>Kode untuk ${esc(K.name||"karyawan baru")}</h3><p class="kode at-kode" id="staf-kode">${esc(K.code.slice(0,4))} ${esc(K.code.slice(4))}</p>
      <a class="btn at-utama" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Kode undangan Kasir Tjap Dua Koi${K.name?" untuk "+K.name:""}: ${K.code}\nBuka ${alamat} lalu pilih "Karyawan baru". Isi nama, nomor HP, email, kata sandi, dan kode ini. Berlaku 24 jam.
Sesudah masuk, buka panduannya: ${new URL("panduan/",location.href).href}`)}">Kirim kode lewat WhatsApp</a>
      <p class="small muted">Berlaku 24 jam, untuk satu orang. Kodenya hanya tampil sekarang.</p><button type="button" class="btn ghost" id="staf-lagi">Daftarkan orang lain</button>`
    :`<label for="staf-nama">Nama karyawan<input id="staf-nama" maxlength="60" autocomplete="off" value="${esc(SF.nama||"")}" placeholder="mis. Sari" aria-label="Nama karyawan baru"></label>
      <button type="button" class="btn at-utama" id="staf-buat"${SF.sibuk?" disabled":""}>Buat kode undangan</button>`}</section>
    <section class="card"><h3>Cara kerjanya</h3><ol class="at-langkah">${langkah(1,"Buat kode","Tulis namanya, lalu kirim kodenya lewat WhatsApp.")}${langkah(2,"Dia mendaftar sendiri",'Di HP-nya: buka Kasir, pilih "Karyawan baru", isi nama, nomor HP, email, kata sandi, dan kode.')}${langkah(3,"Atur upah dan jadwalnya","Namanya muncul di daftar karyawan. Kalau HP-nya baru, setujui dulu di Setujui.")}</ol>
    <a class="btn ghost" href="panduan/">Buka panduan karyawan</a></section>
    ${d&&(d.invites||[]).length?`<section class="card"><h3>Kode yang belum dipakai</h3>${d.invites.map(i=>baris(esc(i.name||"tanpa nama"),`sampai ${esc(A.waktuHP(i.expires_at))}`)).join("")}</section>`:""}`}
function bindStaf(){const t=(i,fn)=>{const b=$(i);if(b)b.onclick=fn};
  t("staf-lagi",()=>{SF.kode=null;SF.nama="";A.render()});
  t("staf-buat",async()=>{if(SF.sibuk)return;const nama=$("staf-nama").value.trim();if(!nama){A.toast("Tulis namanya dulu.");$("staf-nama").focus();return}SF.sibuk=true;SF.galat="";SF.nama=nama;
    try{SF.kode=await A.rpc("pos_staff_invite_create",{p_name:nama});SF.data=await A.rpc("pos_security_status",{})}
    catch(e){const m=A.errMsg(e);SF.galat=m==="Khusus pemilik"?"Masukkan kode autentikator dulu (verifikasi 2 langkah), lalu ulangi.":m;A.toast(SF.galat)}
    SF.sibuk=false;A.render()});
  t("kel-batal",mundur);
  document.querySelectorAll("[data-keluarkan]").forEach(b=>b.onclick=async()=>{if(SF.sibuk)return;SF.sibuk=true;b.disabled=true;SF.galat="";
    try{const r=await A.rpc("pos_staff_remove",{p_user:b.dataset.keluarkan,p_reason:$("kel-alasan").value,p_block_devices:$("kel-hp").checked});
      A.toast(`${r.name||"Karyawan"} dikeluarkan.${r.shifts?" Shiftnya ditutup paksa.":""}${r.devices?` ${r.devices} HP diblokir.`:""}`);Object.assign(P.atur,{org:null,bag:null,jejak:[{sec:null,org:null,bag:null,y:0}]});KY.data=null;await ambilStaf()}
    catch(e){const m=A.errMsg(e);SF.galat=m==="Khusus pemilik"?"Masukkan kode autentikator dulu (verifikasi 2 langkah), lalu ulangi.":m;A.toast(SF.galat)}
    SF.sibuk=false;A.render()})}
/* Atur → Cabang (banyak cabang C1, RANCANGAN/koi/banyak-cabang/KONTRAK.md). Hanya memakai fungsi C1:
   pos_cabang_list, pos_cabang_save, pos_device_cabang_set, pos_staff_cabang_set (semua pemilik 2 langkah).
   Selama cabang hanya satu, pilihan cabang di Perangkat, Setujui, dan Karyawan tidak tampil. Saringan sebenarnya di database. */
async function muatCabang(){try{P.atur.cab=await A.rpc("pos_cabang_list",{})}catch(e){P.atur.cab=P.atur.cab||null}}
const daftarCabang=()=>P.atur.cab||[];
const banyakCabang=()=>daftarCabang().length>1;
const namaCabang=c=>`${c.nama} (${c.kode})`;
// Cabang tiap HP disetujui & cakupan tiap kru, dibaca dari pos_cabang_list.
const cabangHp=id=>{const c=daftarCabang().find(c=>(c.perangkat||[]).some(d=>d.id===id));return c?c.id:1};
function cakupanKru(uid){let semua=false;const ids=[];
  for(const c of daftarCabang())for(const s of c.staf||[])if(s.user_id===uid){if(s.semua)semua=true;else ids.push(c.id)}
  return {semua,ids,ada:semua||ids.length>0}}
const pilihCabang=(idSel,pilih,label)=>`<select id="${esc(idSel)}" aria-label="${esc(label)}">${daftarCabang().map(c=>`<option value="${esc(c.id)}"${c.id===pilih?" selected":""}>${esc(namaCabang(c))}${c.aktif?"":" · tutup"}</option>`).join("")}</select>`;
const SC={}; // pilihan cabang HP menunggu, tahan muat ulang Setujui
const CB={ubah:null,yakin:null,sibuk:false,galat:""};
const jamTeks2=c=>c.jam_buka!=null&&c.jam_tutup!=null?`${esc(c.jam_buka)}.00 sampai ${esc(c.jam_tutup)}.00`:"belum diisi";
function kruBelum(){const d=SF.data;if(!d)return null;
  return (d.staff||[]).filter(s=>s.role!=="pemilik"&&!cakupanKru(s.user_id).ada)}
function peringatanBuka(c){const m=[],aktif=daftarCabang().filter(x=>x.aktif).length;
  if(!(c.perangkat||[]).length)m.push("Belum ada HP kasir di cabang ini, jadi belum ada yang bisa berjualan di sana. Pindahkan HP di Atur → Perangkat.");
  if(!c.alamat||c.jam_buka==null||c.jam_tutup==null)m.push("Alamat atau jam buka belum diisi. Beranda hanya akan menampilkan nama cabang. Isi lewat tombol Ubah.");
  if(!(c.staf||[]).length)m.push("Belum ada kru yang dicentang untuk cabang ini. Centang di Atur → Karyawan, ketuk namanya, Jabatan.");
  const b=kruBelum();
  if(aktif>=1&&b&&b.length)m.push(`Begitu dua cabang buka, kru yang belum dicentang ditolak di semua cabang: ${b.map(s=>s.name||"tanpa nama").join(", ")}. Centang dulu di Atur → Karyawan, ketuk namanya, Jabatan.`);
  if(aktif>=1&&!b)m.push("Daftar kru belum termuat. Buka Atur → Karyawan sekali untuk memeriksa kru yang belum dicentang.");
  return m}
function vFormCabang(c){const baru=!c;c=c||{};const k=baru?"cb-baru":"cb-"+c.id;const kodeKunci=!baru&&c.aktif;
  return `<div class="form-cabang" id="${k}">
  <label for="${k}-nama">Nama cabang<input id="${k}-nama" maxlength="60" autocomplete="off" value="${esc(c.nama||"")}" placeholder="mis. Caravan Citra Niaga"></label>
  <label for="${k}-kode">Kode (1 sampai 3 huruf atau angka)<input id="${k}-kode" maxlength="3" autocomplete="off" autocapitalize="characters" value="${esc(c.kode||"")}"${kodeKunci?" readonly":""} placeholder="mis. K2"></label>
  <p class="small muted">${kodeKunci?"Kode cabang yang sedang buka dikunci, karena jadi awalan nomor nota.":"Kode jadi awalan nomor nota cabang ini. Setelah cabang mulai berjualan, jangan diganti lagi."}</p>
  <label for="${k}-cetak">Nama di cetakan booth dan nota <span class="muted">(boleh kosong)</span><input id="${k}-cetak" maxlength="80" autocomplete="off" value="${esc(c.nama_cetak||"")}" placeholder="mis. Caravan · Mahakam Lampion Garden"></label>
  <label for="${k}-alamat">Alamat <span class="muted">(tampil di beranda dan peta)</span><input id="${k}-alamat" maxlength="200" autocomplete="off" value="${esc(c.alamat||"")}"></label>
  ${!c.alamat||c.jam_buka==null||c.jam_tutup==null?`<p class="small warn">Isi alamat dan jam buka, supaya tampil di beranda.</p>`:""}
  <div class="aksi2"><label for="${k}-buka">Jam buka<input id="${k}-buka" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(c.jam_buka??"")}" placeholder="mis. 15"></label>
  <label for="${k}-tutup">Jam tutup<input id="${k}-tutup" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(c.jam_tutup??"")}" placeholder="mis. 23"></label></div>
  <fieldset class="titik"><legend>Titik lokasi untuk absen kru <span class="muted">(boleh nanti)</span></legend>
  <div class="aksi2"><label for="${k}-lat">Lintang<input id="${k}-lat" inputmode="decimal" autocomplete="off" value="${esc(c.lat??"")}"></label>
  <label for="${k}-lng">Bujur<input id="${k}-lng" inputmode="decimal" autocomplete="off" value="${esc(c.lng??"")}"></label></div>
  <label for="${k}-rad">Jarak boleh absen (meter)<input id="${k}-rad" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(c.radius_m??"")}" placeholder="mis. 100"></label>
  <button type="button" class="btn sm ghost" data-cb-lokasi="${esc(k)}">Pakai lokasi HP ini</button></fieldset>
  <div class="aksi2"><button type="button" class="btn" data-cb-simpan="${baru?"":esc(c.id)}"${CB.sibuk?" disabled":""}>${baru?"Buat cabang (masih tutup)":"Simpan"}</button><button type="button" class="btn ghost" data-cb-batal="1">Batal</button></div></div>`}
function vCabangAtur(){const G=P.atur,L=G.cab;
  if(L==null)return `<section class="card"><h3>Cabang</h3>${G.memuat?A.kerangka(2):`<p class="muted">Belum bisa dibuka. Masukkan kode 2 langkah, lalu Muat ulang.</p>`}</section>`;
  if(!SF.data&&!SF.sibuk&&!SF.lama)setTimeout(muatStaf,0);
  const aktif=L.filter(c=>c.aktif).length;
  const kartu=L.map(c=>{const y=CB.yakin===c.id,akhir=c.aktif&&aktif===1,hp=c.perangkat||[],kru=c.staf||[];
    const per=!c.aktif?peringatanBuka(c):[];
    return `<section class="card kartu-cabang" data-cabang="${esc(c.id)}"><div class="head"><h3>${esc(c.nama)}</h3><span class="lencana ${c.aktif?"hijau":"abu"}">${c.aktif?"Buka":"Tutup"}</span></div>
    ${CB.ubah===c.id?vFormCabang(c):`${baris("Kode nota",esc(c.kode))}${baris("Alamat",c.alamat?esc(c.alamat):"belum diisi")}${baris("Jam",jamTeks2(c))}${baris("Di cetakan",esc(c.nama_cetak||c.nama))}
    ${baris("HP kasir",hp.length?esc(hp.map(d=>d.label||devKode(d.id)).join(", ")):"belum ada")}
    ${baris("Kru",kru.length?esc(kru.map(s=>(s.name||"tanpa nama")+(s.semua?" (semua cabang)":"")).join(", ")):aktif===1&&c.aktif?"semua kru, selama hanya satu cabang buka":"belum ada")}
    ${y&&per.length?`<ul class="small warn">${per.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
    ${y&&c.aktif?`<p class="small warn">HP di cabang ini tidak bisa berjualan selama cabang tutup. Data lamanya tetap tersimpan.</p>`:""}
    <div class="aksi2"><button type="button" class="btn sm ghost" data-cb-ubah="${esc(c.id)}">Ubah</button>
    ${akhir?`<span class="small muted">Satu-satunya cabang yang buka, jadi tidak bisa ditutup.</span>`
      :`<button type="button" class="btn sm${y?"":" ghost"}" data-cb-aktif="${esc(c.id)}" data-nyala="${c.aktif?"0":"1"}"${CB.sibuk?" disabled":""}>${y?(c.aktif?"Yakin tutup? Ketuk lagi":"Yakin buka? Ketuk lagi"):(c.aktif?"Tutup cabang":"Buka cabang")}</button>`}</div>`}</section>`}).join("");
  return `<section class="card"><h3>Cabang</h3>${A.tanya(`Cabang tidak bisa dihapus, hanya ditutup.`,`Toko sekarang adalah cabang pertama. Cabang baru dibuat dalam keadaan tutup: siapkan HP dan krunya dulu, baru buka. Selama hanya satu cabang yang buka, layar kasir dan halaman pelanggan tidak berubah.`)}
    ${CB.galat?`<p class="err" role="alert">${esc(CB.galat)}</p>`:""}</section>${kartu}
    <section class="card" id="cabang-baru"><h3>Cabang baru</h3>${CB.ubah==="baru"?vFormCabang(null):`<p class="small muted">Buat cabang, pindahkan HP, centang kru, lalu buka.</p><button type="button" class="btn" data-cb-ubah="baru">Tambah cabang</button>`}</section>`}
function isiFormCabang(k){const v=s=>nilai(k+"-"+s),p={},angka=s=>s===""?null:Number(s.replace(",","."));
  p.nama=v("nama");p.kode=v("kode").toUpperCase();p.nama_cetak=v("cetak");p.alamat=v("alamat");
  for(const [kunci,s] of [["jam_buka","buka"],["jam_tutup","tutup"],["radius_m","rad"]]){const x=v(s);p[kunci]=x===""?null:/^\d+$/.test(x)?Number(x):x}
  for(const [kunci,s] of [["lat","lat"],["lng","lng"]]){const x=v(s);p[kunci]=angka(x);if(x!==""&&!Number.isFinite(p[kunci]))return "Titik lokasi harus angka, mis. -0.4948"}
  if(!p.nama)return "Isi nama cabang.";
  if(!/^[A-Z0-9]{1,3}$/.test(p.kode))return "Kode cabang 1 sampai 3 huruf besar atau angka, mis. K2.";
  return p}
async function simpanCabang(id){const k=id?"cb-"+id:"cb-baru",p=isiFormCabang(k);
  if(typeof p==="string"){CB.galat=p;A.render();return}
  const lama=id?daftarCabang().find(c=>String(c.id)===String(id)):null;
  if(lama&&lama.aktif)delete p.kode; // kode cabang buka dikunci (awalan nota)
  if(id)p.id=Number(id);
  CB.sibuk=true;CB.galat="";A.render();
  try{await A.rpc("pos_cabang_save",{p});CB.ubah=null;await muatCabang();A.toast(id?"Cabang disimpan.":"Cabang dibuat dalam keadaan tutup.")}
  catch(e){CB.galat=A.errMsg(e)}
  CB.sibuk=false;A.render()}
async function nyalaCabang(id,nyala){CB.sibuk=true;CB.galat="";A.render();
  try{await A.rpc("pos_cabang_save",{p:{id:Number(id),aktif:nyala}});CB.yakin=null;await muatCabang();A.toast(nyala?"Cabang dibuka.":"Cabang ditutup.")}
  catch(e){CB.galat=A.errMsg(e);CB.yakin=null}
  CB.sibuk=false;A.render()}
function bindCabang(){const klik=(sel,fn)=>document.querySelectorAll(sel).forEach(b=>b.onclick=()=>fn(b));
  klik("[data-cb-ubah]",b=>{CB.ubah=b.dataset.cbUbah==="baru"?"baru":Number(b.dataset.cbUbah);CB.yakin=null;CB.galat="";A.render()});
  klik("[data-cb-batal]",()=>{CB.ubah=null;CB.galat="";A.render()});
  klik("[data-cb-simpan]",b=>{if(!CB.sibuk)simpanCabang(b.dataset.cbSimpan)});
  klik("[data-cb-aktif]",b=>{const id=Number(b.dataset.cbAktif);if(CB.yakin!==id){CB.yakin=id;A.render();return}if(!CB.sibuk)nyalaCabang(id,b.dataset.nyala==="1")});
  klik("[data-cb-lokasi]",b=>{const k=b.dataset.cbLokasi;if(!navigator.geolocation){CB.galat="HP ini tidak bisa membaca lokasi.";A.render();return}
    b.disabled=true;b.textContent="Membaca lokasi...";
    navigator.geolocation.getCurrentPosition(pos=>{const set=(s,x)=>{const e=$(k+"-"+s);if(e)e.value=x};
      set("lat",pos.coords.latitude.toFixed(6));set("lng",pos.coords.longitude.toFixed(6));if(!nilai(k+"-rad"))set("rad","100");
      b.disabled=false;b.textContent="Pakai lokasi HP ini"},
      ()=>{b.disabled=false;b.textContent="Pakai lokasi HP ini";CB.galat="Lokasi tidak terbaca. Izinkan akses lokasi, atau isi angkanya manual.";A.render()},{enableHighAccuracy:true,timeout:15000})})}
// Pilihan cabang per HP (Atur → Perangkat) dan per kru (Atur → Karyawan → nama → Jabatan); hanya tampil kalau cabang lebih dari satu.
const vCabangHp=d=>banyakCabang()&&d.status==="approved"?`<label class="small pilih-cabang">Cabang ${pilihCabang("hc-"+d.id,cabangHp(d.id),"Cabang untuk "+(d.label||devKode(d.id)))}</label>`:"";
function vCabangKru(s){if(!banyakCabang())return "";
  if(s.role==="pemilik")return baris("Cabang","semua cabang (pemilik)");
  const c=cakupanKru(s.user_id),u=esc(s.user_id);
  return `<fieldset class="cabang-kru"><legend>Cabang kerja</legend>
    ${c.ada?"":`<p class="small warn">Belum dicentang. Begitu dua cabang buka, ${esc(s.name||"kru ini")} ditolak di semua cabang.</p>`}
    <div class="ceklis">${daftarCabang().map(x=>`<label class="cek"><input type="checkbox" data-kc="${u}" value="${esc(x.id)}"${c.semua||c.ids.includes(x.id)?" checked":""}${c.semua?" disabled":""}> ${esc(namaCabang(x))}${x.aktif?"":" · tutup"}</label>`).join("")}
    <label class="cek"><input type="checkbox" data-kc-semua="${u}"${c.semua?" checked":""}> Semua cabang, termasuk yang dibuka nanti</label></div>
    <button type="button" class="btn sm" data-kc-simpan="${u}">Simpan cabang</button></fieldset>`}
async function simpanCabangKru(uid){const semua=!!document.querySelector(`[data-kc-semua="${CSS.escape(uid)}"]:checked`);
  const ids=[...document.querySelectorAll(`[data-kc="${CSS.escape(uid)}"]:checked`)].map(e=>Number(e.value));
  SF.sibuk=true;SF.galat="";A.render();
  try{await A.rpc("pos_staff_cabang_set",{p_user:uid,p_cabang:semua?[]:ids,p_semua:semua});await muatCabang();A.toast("Cabang kru disimpan.")}
  catch(e){const m=A.errMsg(e);SF.galat=m==="Khusus pemilik"?"Masukkan kode autentikator dulu (verifikasi 2 langkah), lalu ulangi.":m;A.toast(SF.galat)}
  SF.sibuk=false;A.render()}
function bindCabangPilih(){document.querySelectorAll("select[id^='sc-']").forEach(s=>s.onchange=()=>{SC[s.id.slice(3)]=Number(s.value)});
  document.querySelectorAll("select[id^='hc-']").forEach(s=>s.onchange=async()=>{const id=s.id.slice(3);s.disabled=true;
    try{await A.rpc("pos_device_cabang_set",{p_device:id,p_cabang:Number(s.value)});await muatCabang();A.toast("HP dipindah ke "+(daftarCabang().find(c=>String(c.id)===s.value)||{}).nama+".")}
    catch(e){P.atur.galat=A.errMsg(e)}A.render()});
  document.querySelectorAll("[data-kc-semua]").forEach(c=>c.onchange=()=>document.querySelectorAll(`[data-kc="${CSS.escape(c.dataset.kcSemua)}"]`).forEach(e=>{e.disabled=c.checked;if(c.checked)e.checked=true}));
  document.querySelectorAll("[data-kc-simpan]").forEach(b=>b.onclick=()=>{if(!SF.sibuk)simpanCabangKru(b.dataset.kcSimpan)})}
const isiGrup=()=>GRUP.map(([j,b],n)=>`<section class="card at-kl${n?"":" at-satu"}"><h2>${j}</h2>${n?"":`<button type="button" class="btn at-utama" data-ke="karyawan||baru">${ik("tambah")}Daftarkan karyawan baru</button>`}${b.map(x=>br(x.s==="karyawan"&&SF.data?{...x,n:daftarOrang().filter(o=>o.role!=="pemilik").length}:x)).join("")}</section>`).join("")
  +(S.me.shift?`<section class="card at-kl"><h2>Shift kamu</h2>${br({id:"ke-kas",i:"laci",j:"Kas shift saya",t:"Uang masuk dan keluar shift ini"})}${br({id:"ke-nota",i:"nota",j:"Nota shift ini",t:"Lihat dan cetak ulang nota"})}</section>`:"");
const isiCari=q=>{const h=cariAtur(q);return h.length?`<section class="card at-kl"><h2>${h.length} yang cocok</h2>${h.map(br).join("")}</section>`:`<section class="card"><p>Tidak ada yang cocok dengan "${esc(q)}". Coba kata lain, misalnya gaji, libur, atau struk.</p></section>`};
function vRumah(){const G=P.atur,w=KY.minggu&&KY.minggu.settings,ada=(KY.data?KY.data.staff:[]).filter(s=>keadaan(s)[0]==="Masuk").length,j=x=>`${String(x===0?24:x).padStart(2,"0")}.00`;
  const jam=w&&w.open_from!=null&&w.open_to!=null?`Jam buka ${String(w.open_from).padStart(2,"0")}.00 sampai ${j(w.open_to)}`:"";
  return `<section class="at-mlm"><div><h2>Mau mengatur apa?</h2><p>${jam?`${jam}<br>`:""}${KY.data?ada?`${ada} orang sedang masuk`:"Belum ada yang masuk":jam?"":"Pilih bagiannya di bawah"}</p></div><img src="../assets/adegan/karavan.svg" alt="" width="390" height="230"></section>
    ${G.galat?`<section class="card"><p class="err" role="alert">${esc(G.galat)}</p><button type="button" class="btn ghost" id="atur-muat"${G.memuat?" disabled":""}>Muat ulang</button></section>`:""}
    <label class="at-cr">${ik("cari")}<input id="cari-apa" type="search" autocomplete="off" enterkeyhint="search" placeholder="Cari: gaji, libur, struk..." aria-label="Cari pengaturan" value="${esc(G.q)}"></label><div id="atur-isi" class="at-daftar" aria-live="polite">${G.q.trim()?isiCari(G.q.trim()):isiGrup()}</div>`}
// Batal nota (kasir/uang-kembali.sql): sakelar, batas manajer, teks nota pembatalan, siapa manajer, riwayat.
const BN0=()=>({data:null,galat:"",isi:null,sibuk:false});let BN=BN0();
async function muatBatal(){BN.galat="";try{BN.data=await A.rpc("pos_batal_setelan");BN.isi=null}catch(e){BN.galat=/function|schema cache|PGRST202/i.test(e.message||"")?"Fitur ini belum dipasang di database.":A.errMsg(e)}segar("atur")}
async function kerjaBatal(fn,p,teks){if(BN.sibuk)return;BN.sibuk=true;BN.galat="";try{await A.rpc(fn,p);A.toast(teks);await muatBatal()}catch(e){BN.galat=A.errMsg(e)}BN.sibuk=false;A.render()}
function vBatalAtur(){const d=BN.data,galat=BN.galat?`<p class="err" role="alert">${esc(BN.galat)}</p>`:"";if(!d)return `<section class="card">${galat||A.kerangka(2)}</section>`;
  const x=BN.isi||{aktif:d.aktif,batas:d.batas==null?"":String(d.batas),teks:d.teks},jam=t=>`${tglPendek(String(t).slice(0,10))} ${esc(A.waktuHP(t))}`;
  return `<section class="card" id="batal-atur">${galat}<div class="uk-atas"><label class="cek"><input type="checkbox" id="bt-aktif"${x.aktif?" checked":""}> Catat uang kembali</label>${A.gbBatal("kembali")}</div>
    ${A.tanya("Kasir diingatkan terus sampai uangnya diserahkan.","Uangnya selalu tunai dari laci, juga untuk nota QRIS. Laci berkurang satu kali. Kalau minumannya sudah dibuat, bahannya dicatat terbuang. Mati: batal nota berjalan seperti dulu.")}
    <label for="bt-batas">Batas manajer per nota (Rp)<input id="bt-batas" inputmode="numeric" autocomplete="off" value="${esc(x.batas===""?"":ribuan(x.batas))}" placeholder="tanpa batas"></label>
    <label for="bt-teks">Kalimat di nota pembatalan<input id="bt-teks" maxlength="200" autocomplete="off" value="${esc(x.teks)}" placeholder="Maaf ya, nota ini dibatalkan."></label>
    <button type="button" class="btn" id="bt-simpan">Simpan</button>
    ${d.lama?`<button type="button" class="btn ghost" id="bt-balik">Kembalikan setelan sebelumnya</button>`:""}</section>
  <section class="card"><h3>Siapa manajer?</h3>${A.tanya("Boleh menyetujui batal, kecuali notanya sendiri.","Manajer masuk dengan akunnya sendiri dan wajib memasang kode 2 langkah. Laporan, omzet, dan Atur tetap hanya untukmu.")}
    ${d.staf.length?d.staf.map(o=>`<label class="cek"><input type="checkbox" data-manajer="${esc(o.id)}"${o.manajer?" checked":""}> ${esc(o.nama||"(tanpa nama)")}</label>`).join(""):`<p class="muted">Belum ada karyawan kasir.</p>`}</section>
  ${d.per_orang.length?`<section class="card"><h3>Batal per kasir, 30 hari</h3>${d.per_orang.map(o=>baris(`${esc(o.nama||"-")} · ${esc(o.n)} nota`,rp(o.total))).join("")}</section>`:""}
  <section class="card"><h3>Riwayat batal</h3>${d.riwayat.length?d.riwayat.map(r=>`<div class="bt-r"><div class="rg"><b>${esc(r.no)}</b><b>${rp(r.total)}</b></div>
    <p class="small">${esc(r.alasan)}${r.dibuat==null?"":r.dibuat?" · sudah dibuat":" · belum dibuat"} · ${esc(r.metode)}</p>
    <p class="small muted">Diajukan ${esc(r.mengajukan||"-")}, ${jam(r.diajukan)}${r.diputuskan?`<br>${r.setuju?"Disetujui":"Ditolak"} ${esc(r.memutuskan||"-")}, ${jam(r.diputuskan)}`:"<br>Belum diputuskan"}${r.jumlah?r.diserahkan?`<br>Uang diserahkan ${esc(r.menyerahkan||"-")}, ${jam(r.diserahkan)}`:`<br><b class="warn">Uang belum dikembalikan</b>`:""}</p></div>`).join(""):`<p class="muted">Belum ada nota yang dibatalkan.</p>`}</section>`}
function bindBatalAtur(){if(!$("bt-simpan"))return;const a=$("bt-aktif"),b=$("bt-batas"),t=$("bt-teks"),catat=()=>{BN.isi={aktif:a.checked,batas:digit(b.value),teks:t.value}};
  a.onchange=t.oninput=catat;b.oninput=()=>{const n=digit(b.value).slice(0,9);b.value=n===""?"":ribuan(n);catat()};
  $("bt-simpan").onclick=()=>{catat();const x=BN.isi;kerjaBatal("pos_batal_atur",{p_aktif:x.aktif,p_batas:x.batas===""?null:Number(x.batas),p_teks:x.teks.trim()},"Disimpan.")};
  const k=$("bt-balik");if(k)k.onclick=()=>kerjaBatal("pos_batal_kembalikan",{},"Kembali ke setelan sebelumnya.");
  document.querySelectorAll("[data-manajer]").forEach(c=>c.onchange=()=>kerjaBatal("kk_set_jabatan",{p_user:c.dataset.manajer,p_jabatan:c.checked?"manajer":"kasir_karavan"},c.checked?"Sekarang manajer.":"Bukan manajer lagi."))}
// Panduan karyawan (kasir/panduan.sql): sakelar, hanya saat masuk, batas per jam, siapa membaca. Isi diubah di halaman panduan/.
let PD={data:null,galat:"",isi:null,sibuk:false};
async function kerjaPanduan(fn,p,teks){if(PD.sibuk)return;PD.sibuk=true;PD.galat="";try{PD.data=await A.rpc(fn,p);PD.isi=null;if(teks)A.toast(teks)}catch(e){PD.galat=/function|schema cache|PGRST202/i.test(e.message||"")?"Fitur ini belum dipasang di database.":A.errMsg(e)}PD.sibuk=false;segar("atur")}
const muatPanduan=()=>kerjaPanduan("pos_panduan_atur",{});
function vPanduanAtur(){const d=PD.data,galat=PD.galat?`<p class="err" role="alert">${esc(PD.galat)}</p>`:"";if(!d)return `<section class="card">${galat||A.kerangka(2)}</section>`;
  const x=PD.isi||d;
  return `<section class="card">${galat}<label class="cek"><input type="checkbox" id="pd-nyala"${x.nyala?" checked":""}> Panduan bisa dibaca karyawan</label>
    ${A.tanya("Semua yang punya akun Kasir bisa membaca.","Karyawan yang dikeluarkan langsung tidak bisa membuka. Nama dan jam pembaca tertulis di layar. Tangkapan layar tidak bisa dicegah, tapi namanya ikut terfoto.")}
    <label class="cek"><input type="checkbox" id="pd-masuk"${x.saat_masuk?" checked":""}> Hanya saat sedang absen masuk</label>
    <label for="pd-batas">Paling banyak langkah per jam<input id="pd-batas" inputmode="numeric" autocomplete="off" maxlength="3" value="${esc(x.batas_jam)}"></label><p class="small muted">Antara 10 dan 300.</p>
    <button type="button" class="btn" id="pd-simpan"${PD.sibuk?" disabled":""}>Simpan</button>
    ${d.lama?`<button type="button" class="btn ghost" id="pd-balik"${PD.sibuk?" disabled":""}>Kembalikan setelan sebelumnya</button>`:""}</section>
  <section class="card"><h3>Isi panduan</h3>${d.ada_isi?`<p>Buka satu langkah, lalu ketuk "Ubah langkah ini".</p><a class="btn ghost" href="panduan/">Buka panduan</a>`:`<p class="muted">Isinya belum dimuat.</p>`}</section>
  <section class="card"><h3>Dibaca 7 hari ini</h3>${d.baca.length?d.baca.map(o=>baris(`${esc(o.nama||"-")} · ${esc(o.langkah)} langkah`,`${tglPendek(String(o.terakhir).slice(0,10))} ${esc(A.waktuHP(o.terakhir))}`)).join(""):`<p class="muted">Belum ada yang membaca.</p>`}</section>`}
function bindPanduanAtur(){if(!$("pd-simpan"))return;const n=$("pd-nyala"),m=$("pd-masuk"),b=$("pd-batas"),catat=()=>{PD.isi={nyala:n.checked,saat_masuk:m.checked,batas_jam:digit(b.value).slice(0,3)}};
  n.onchange=m.onchange=catat;b.oninput=()=>{b.value=digit(b.value).slice(0,3);catat()};
  $("pd-simpan").onclick=()=>{catat();const x=PD.isi,j=Number(x.batas_jam);if(j<10||j>300){PD.galat="Isi angka 10 sampai 300.";A.render();return}kerjaPanduan("pos_panduan_atur",{p_nyala:x.nyala,p_saat_masuk:x.saat_masuk,p_batas_jam:j},"Disimpan.")};
  const k=$("pd-balik");if(k)k.onclick=()=>kerjaPanduan("pos_panduan_kembalikan",{},"Kembali ke setelan sebelumnya.")}
// Nota lama dan layar (kasir/nota-lama.sql): dua sakelar, berapa hari ke belakang, siapa mencari nota apa.
let NL={data:null,galat:"",isi:null,sibuk:false};
async function kerjaNL(fn,p,teks){if(NL.sibuk)return;NL.sibuk=true;NL.galat="";try{const d=NL.data=await A.rpc(fn,p);NL.isi=null;A.pakaiSetelanLama({cari:d.cari,layar:d.layar,hari:d.hari});if(teks)A.toast(teks)}catch(e){NL.galat=/function|schema cache|PGRST202/i.test(e.message||"")?"Fitur ini belum dipasang di database.":A.errMsg(e)}NL.sibuk=false;segar("atur")}
const muatNL=()=>kerjaNL("pos_nota_lama_atur",{});
function vNL(){const d=NL.data,galat=NL.galat?`<p class="err" role="alert">${esc(NL.galat)}</p>`:"";if(!d)return `<section class="card">${galat||A.kerangka(2)}</section>`;
  const x=NL.isi||d;
  return `<section class="card nl-atur">${galat}<label class="cek"><input type="checkbox" id="nl-layar"${x.layar?" checked":""}> Layar tidak tidur selama toko buka</label>
    ${A.tanya("Berhenti sendiri saat toko tutup atau kasir keluar.","HP yang ditinggal 30 menit tetap keluar sendiri seperti biasa. Baterai lebih cepat habis, jadi HP sebaiknya dicas. Kalau HP sering ditinggal, nyalakan juga Kunci layar di tab Nota.")}
    <label class="cek"><input type="checkbox" id="nl-aktif"${x.cari?" checked":""}> Kru boleh mencari nota lama</label>
    ${A.tanya("Satu nota tiap kali, lewat nomornya.","Hanya saat kru itu sedang buka toko, cabangnya sendiri, dan paling banyak 20 kali per jam. Tidak ada daftar atau jumlah uang sehari. Nota lama tidak bisa dibatalkan dari sini.")}
    <label for="nl-hari">Berapa hari ke belakang<input id="nl-hari" inputmode="numeric" autocomplete="off" maxlength="2" value="${esc(x.hari)}"></label><p class="small muted">Antara 1 dan 31.</p>
    <button type="button" class="btn" id="nl-simpan"${NL.sibuk?" disabled":""}>Simpan</button>
    ${d.lama?`<button type="button" class="btn ghost" id="nl-balik"${NL.sibuk?" disabled":""}>Kembalikan setelan sebelumnya</button>`:""}</section>
  <section class="card"><h3>Dicari 7 hari ini</h3>${d.dicari.length?d.dicari.map(o=>baris(`${esc(o.nama||"-")} · ${esc(o.no||"-")}${o.ketemu?"":" (tidak ketemu)"}`,`${tglPendek(String(o.at).slice(0,10))} ${esc(A.waktuHP(o.at))}`)).join(""):`<p class="muted">Belum ada yang mencari.</p>`}</section>`}
function bindNL(){if(!$("nl-simpan"))return;const c=$("nl-aktif"),l=$("nl-layar"),h=$("nl-hari"),catat=()=>{NL.isi={cari:c.checked,layar:l.checked,hari:digit(h.value).slice(0,2)}};
  c.onchange=l.onchange=catat;h.oninput=()=>{h.value=digit(h.value).slice(0,2);catat()};
  $("nl-simpan").onclick=()=>{catat();const x=NL.isi,n=Number(x.hari);if(n<1||n>31){NL.galat="Isi angka 1 sampai 31.";A.render();return}kerjaNL("pos_nota_lama_atur",{p_cari:x.cari,p_layar:x.layar,p_hari:n},"Disimpan.")};
  const k=$("nl-balik");if(k)k.onclick=()=>kerjaNL("pos_nota_lama_kembalikan",{},"Kembali ke setelan sebelumnya.")}
// Nota member: dua sakelar, batas cari per jam, siapa mencari berapa kali hari ini.
let MB={data:null,isi:null,galat:"",sibuk:false};
async function kerjaMB(fn,p,teks){if(MB.sibuk)return;MB.sibuk=true;MB.galat="";try{MB.data=await A.rpc(fn,p);MB.isi=null;if(teks){A.muatMember();A.toast(teks)}}catch(e){MB.galat=/function|schema cache|PGRST202/i.test(e.message||"")?"Fitur ini belum dipasang di database.":A.errMsg(e)}MB.sibuk=false;segar("atur")}
const muatMB=()=>kerjaMB("pos_member_atur",{});
function vMB(){const d=MB.data,galat=MB.galat?`<p class="err" role="alert">${esc(MB.galat)}</p>`:"";if(!d)return `<section class="card">${galat||A.kerangka(2)}</section>`;const x=MB.isi||d;
  return `<section class="card nl-atur">${galat}<div class="mc-kabar"><img src="../assets/adegan/kucing-nota.svg" alt="" width="64" height="64"><div><b>Member yang datang lagi</b><p>Email tidak perlu dieja dari awal.</p></div></div>
    <label class="cek"><input type="checkbox" id="mb-sebut"${x.sebut?" checked":""}> Sebut 4 huruf email</label>
    ${A.tanya("Nama muncul, kasir tinggal memilih.","Kasir hanya melihat nama depan, inisial, dan email yang disamarkan. Nota dikirim ke emailnya, lalu member membukanya sendiri.")}
    <label class="cek"><input type="checkbox" id="mb-scan"${x.scan?" checked":""}> Scan kartu member</label>
    ${A.tanya("Pembeli menunjukkan kartunya di Kolam.","QR dan kodenya ganti tiap 2 menit dan hanya bisa dipakai sekali. Nota juga menunggu di Kolam miliknya. Kamera tidak mau? Ketik 6 huruf di bawah QR-nya.")}
    <label for="mb-maks">Paling banyak cari per jam, tiap karyawan<input id="mb-maks" inputmode="numeric" autocomplete="off" maxlength="3" value="${esc(x.maks_jam)}"></label><p class="small muted">Antara 10 dan 300. Supaya daftar member tidak bisa ditebak-tebak.</p>
    <button type="button" class="btn" id="mb-simpan"${MB.sibuk?" disabled":""}>Simpan</button>
    ${d.lama?`<button type="button" class="btn ghost" id="mb-balik"${MB.sibuk?" disabled":""}>Kembalikan setelan sebelumnya</button>`:""}</section>
  <section class="card"><h3>Mencari member hari ini</h3>${d.hari_ini.length?d.hari_ini.map(o=>baris(esc(o.nama),`${esc(o.cari)} kali`)).join(""):`<p class="muted">Belum ada yang mencari.</p>`}</section>`}
function bindMB(){if(!$("mb-simpan"))return;const a=$("mb-sebut"),b=$("mb-scan"),h=$("mb-maks"),catat=()=>{MB.isi={sebut:a.checked,scan:b.checked,maks_jam:digit(h.value).slice(0,3)}};
  a.onchange=b.onchange=catat;h.oninput=()=>{h.value=digit(h.value).slice(0,3);catat()};
  $("mb-simpan").onclick=()=>{catat();const x=MB.isi,n=Number(x.maks_jam);if(n<10||n>300){MB.galat="Isi 10 sampai 300.";A.render();return}kerjaMB("pos_member_atur",{p_sebut:x.sebut,p_scan:x.scan,p_maks:n},"Disimpan.")};
  const k=$("mb-balik");if(k)k.onclick=()=>kerjaMB("pos_member_kembalikan",{},"Kembali ke setelan sebelumnya.")}
// Persetujuan masuk: sakelar, batas jam, waktu beres-beres sesudah tutup.
async function kerjaSetelMasuk(fn,p,teks){if(MK.sibuk)return;MK.sibuk=true;MK.galat="";try{MK.setel=await A.rpc(fn,p);MK.isi=null;await muatMasuk();if(teks)A.toast(teks)}catch(e){MK.galat=/function|schema cache|PGRST202/i.test(e.message||"")?"Fitur ini belum dipasang di database.":A.errMsg(e)}MK.sibuk=false;segar("atur")}
const muatSetelMasuk=()=>kerjaSetelMasuk("pos_masuk_atur",{});
function vMasukAtur(){const d=MK.setel,galat=MK.galat?`<p class="err" role="alert">${esc(MK.galat)}</p>`:"";if(!d)return `<section class="card">${galat||A.kerangka(2)}</section>`;const x=MK.isi||d;
  return `<section class="card nl-atur" id="masuk-atur">${galat}<img class="masuk-pita" src="../assets/adegan/masuk-${x.nyala?"tunggu":"buka"}.svg?v=1" width="780" height="440" alt="">
    <label class="cek"><input type="checkbox" id="mk-nyala"${x.nyala?" checked":""}> Karyawan harus disetujui dulu</label>
    ${x.nyala?A.tanya("Berlaku satu hari, untuk satu orang di satu HP.","Sebelum disetujui, karyawan hanya melihat layar tunggu. Jualan, absen, panduan, dan Cek Barang tertutup. Akun pemilik tidak pernah ditahan. Toko yang sedang buka tidak terputus walau jamnya habis."):`<p class="warn">Mati: siapa pun yang punya akun karyawan bisa masuk kapan saja.</p>`}
    <label for="mk-jam">Paling lama berapa jam<input id="mk-jam" inputmode="numeric" autocomplete="off" maxlength="2" value="${esc(x.jam_maks)}"></label><p class="small muted">Antara 4 dan 20.</p>
    <label for="mk-beres">Menit beres-beres sesudah toko tutup<input id="mk-beres" inputmode="numeric" autocomplete="off" maxlength="3" value="${esc(x.beres_menit)}"></label><p class="small muted">Antara 15 dan 180. Untuk hitung stok dan absen pulang.</p>
    <button type="button" class="btn" id="mk-simpan"${MK.sibuk?" disabled":""}>Simpan</button>
    ${d.lama?`<button type="button" class="btn ghost" id="mk-balik"${MK.sibuk?" disabled":""}>Kembalikan setelan sebelumnya</button>`:""}</section>`}
function bindMasukAtur(){if(!$("mk-simpan"))return;const n=$("mk-nyala"),j=$("mk-jam"),b=$("mk-beres"),catat=()=>{MK.isi={nyala:n.checked,jam_maks:digit(j.value).slice(0,2),beres_menit:digit(b.value).slice(0,3)}};
  n.onchange=()=>{catat();A.render()};j.oninput=()=>{j.value=digit(j.value).slice(0,2);catat()};b.oninput=()=>{b.value=digit(b.value).slice(0,3);catat()};
  $("mk-simpan").onclick=()=>{catat();const x=MK.isi,h=Number(x.jam_maks),m=Number(x.beres_menit);if(h<4||h>20){MK.galat="Isi 4 sampai 20 jam.";A.render();return}if(m<15||m>180){MK.galat="Isi 15 sampai 180 menit.";A.render();return}
    kerjaSetelMasuk("pos_masuk_atur",{p_nyala:x.nyala,p_jam:h,p_beres:m},"Disimpan.")};
  const k=$("mk-balik");if(k)k.onclick=()=>kerjaSetelMasuk("pos_masuk_kembalikan",{},"Kembali ke setelan sebelumnya.")}
const BAG2={baru:"Daftarkan karyawan",minggu:"Jadwal minggu ini",libur:"Libur karyawan",catatan:"Catatan absen",rapor:"Bonus dan rapor",login:"Riwayat masuk"};
function judulAtur(){const G=P.atur;if(G.org){const s=daftarOrang().find(x=>x.user_id===G.org),n=s&&s.name||"Karyawan";return G.bag&&BAG[G.bag]?[BAG[G.bag],n]:[n]}return [G.sec==="menu"?MA.judul():G.bag&&BAG2[G.bag]||NAMA_SEKSI[G.sec]]}
function vAtur(){const G=P.atur,c=G.cat;if(!G.sec)return vRumah();
  const [j,n]=judulAtur(),sibuk=G.memuat||KY.sibuk&&!KY.latar||P.kas.memuat||SF.sibuk;
  const kepala=`<div class="at-bl"><button type="button" id="atur-balik" aria-label="Kembali">${ik("balik")}</button><h2 tabindex="-1">${esc(j)}${n?`<small>${esc(n)}</small>`:""}</h2><button type="button" id="atur-muat" aria-label="Muat ulang"${sibuk?" disabled":""}>${ik("ulang")}</button></div>
    ${G.galat?`<section class="card"><p class="err" role="alert">${esc(G.galat)}</p></section>`:""}`;
  const L={laci:vLaci,jam:vJam,antrean:MA.vAntrean,backup:vBackup,wa:vWaNota,karyawan:vKaryawan,umum:vPengumumanPemilik,gaji:vGaji,cabang:vCabangAtur,batal:vBatalAtur,panduan:vPanduanAtur,notalama:vNL,member:vMB,masuk:vMasukAtur,printer:()=>`<section class="card">${A.vAturCetak()}</section>`}[G.sec];
  if(L)return kepala+L();
  if(!c)return kepala+(G.memuat?A.kerangka(4):`<section class="card"><p>Belum termuat. Cek sinyal, lalu ketuk tombol muat ulang di kanan atas.</p></section>`);
  return kepala+({menu:MA.vMenu,metode:vMetodeAtur,diskon:vDiskonAtur,perangkat:vPerangkatAtur}[G.sec])(c)}
function bindAtur(){const G=P.atur;
  const klik=(sel,fn)=>document.querySelectorAll(sel).forEach(b=>b.onclick=()=>fn(b));
  const id=$;const tekan=(i,fn)=>{const b=id(i);if(b)b.onclick=fn};
  tekan("atur-muat",()=>{if(G.sec==="laci"||G.sec==="jam"){KD.data=null;muatKas();if(G.sec==="jam")MA.muat()}else if(G.sec==="antrean")MA.muat();else if(G.sec==="karyawan"||G.sec==="umum"){muatKaryawan();muatCabang()}else if(G.sec==="gaji")muatGaji();else if(G.sec==="batal")muatBatal();else if(G.sec==="panduan")muatPanduan();else if(G.sec==="notalama")muatNL();else if(G.sec==="member"){MB.isi=null;muatMB()}else if(G.sec==="masuk"){MK.isi=null;muatSetelMasuk()}else muatAtur()});
  tekan("atur-balik",mundur);
  const tujuan=()=>{klik("[data-ke]",b=>{const [a,o,u]=b.dataset.ke.split("|");if(u==="baru"){SF.kode=null;SF.nama=""}pergi(a,o,u,{tuju:b.dataset.tuju});if(b.dataset.lipat){const l=b.dataset.lipat;if(KY.data)bukaLipat(l);else muatTunggu().then(()=>bukaLipat(l))}});
    klik("[data-seksi]",b=>pergi(b.dataset.seksi));tekan("ke-kas",()=>A.pindahTab("kas"));tekan("ke-nota",()=>A.pindahTab("nota"))};tujuan();
  const cr=id("cari-apa");if(cr)cr.oninput=()=>{G.q=cr.value;id("atur-isi").innerHTML=G.q.trim()?isiCari(G.q.trim()):isiGrup();tujuan()};
  MA.bind();
  if(G.sec==="laci")bindLaci();
  if(G.sec==="printer")A.bindAturCetak();
  if(G.sec==="karyawan"||G.sec==="umum"){bindKaryawan();bindStaf()}
  if(G.sec==="jam"){bindOto();bindLibur()}
  if(G.sec==="gaji")bindGaji();
  if(G.sec==="batal")bindBatalAtur();
  if(G.sec==="panduan")bindPanduanAtur();
  if(G.sec==="notalama")bindNL();if(G.sec==="member")bindMB();
  if(G.sec==="masuk")bindMasukAtur();
  if(G.sec==="cabang")bindCabang();
  bindCabangPilih();
  if(G.sec==="wa")bindWaNota();
  const lg=$("lg-muat");if(lg)lg.onclick=muatLogin;
  if(G.sec==="backup"){const b=$("bk-unduh");if(b)b.onclick=unduhBackup;const c=$("fl-cek");if(c)c.onclick=cekFotoLama;
    const h=$("fl-hapus");if(h)h.onclick=()=>{if(!BK.yakin){BK.yakin=true;A.render();return}hapusFotoLama()}}
  klik("[data-opsi-aktif]",b=>simpan("pos_option_save",{id:Number(b.dataset.opsiAktif),active:b.dataset.aktif==="1"}));
  klik("[data-opsi-harga]",b=>{const v=digit(nilai("oh-"+b.dataset.opsiHarga));if(v===""){G.galat="Isi harga tambahan (0 boleh).";A.render();return}
    simpan("pos_option_save",{id:Number(b.dataset.opsiHarga),price:Number(v)},"Harga pilihan disimpan.")});
  tekan("op-tambah",()=>{const g=nilai("op-grp"),n=nilai("op-nama"),v=digit(nilai("op-harga"))||"0";
    if(!g||!n){G.galat="Isi grup dan nama pilihan.";A.render();return}
    simpan("pos_option_save",{grp:g,name:n,price:Number(v),single:!!($("op-satu")&&$("op-satu").checked)},"Pilihan ditambah.")});
  document.querySelectorAll("[data-aturan]").forEach(c=>c.onchange=()=>setAturan(c.dataset.aturan,c.checked,c));
  klik("[data-metode]",b=>simpan("pos_method_save",{id:Number(b.dataset.metode),active:b.dataset.aktif==="1"}));
  klik("[data-diskon]",b=>simpan("pos_discount_save",{id:Number(b.dataset.diskon),active:b.dataset.aktif==="1"}));
  tekan("mt-tambah",()=>{const n=nilai("mt-nama");if(!n){G.galat="Isi nama metode.";A.render();return}
    simpan("pos_method_save",{name:n,kind:nilai("mt-jenis")},"Metode ditambah.")});
  tekan("dk-tambah",()=>{const n=nilai("dk-nama"),v=digit(nilai("dk-nilai"));if(!n||v===""){G.galat="Isi nama dan nilai diskon.";A.render();return}
    if(nilai("dk-jenis")==="persen"&&Number(v)>100){G.galat="Diskon persen maksimal 100.";A.render();return}
    const hf=digit(nilai("dk-dari")),ht=digit(nilai("dk-sampai"));if((hf==="")!==(ht==="")||Number(hf)>23||Number(ht)>23){G.galat="Isi jam dari & sampai (0-23), atau kosongkan keduanya.";A.render();return}
    simpan("pos_discount_save",{name:n,kind:nilai("dk-jenis"),value:Number(v),hour_from:hf===""?null:Number(hf),hour_to:ht===""?null:Number(ht)},"Diskon ditambah.")});
  klik("[data-cabut]",b=>{if(G.yakin!==b.dataset.cabut){G.yakin=b.dataset.cabut;A.render();return}G.yakin=null;b.disabled=true;putusDev(b.dataset.cabut,false)});
  klik("[data-dev-atur]",b=>{b.disabled=true;putusDev(b.dataset.devAtur,true)});
  tekan("hu-cek",cekHapusUji);tekan("hu-hapus",hapusUji);tekan("hu-batal",()=>{HU.n=null;A.render()});
  klik("[data-uji]",async b=>{b.disabled=true;
    try{await A.rpc("pos_test_mode",{p_device:b.dataset.uji,p_minutes:Number(b.dataset.menit)});
      A.toast(b.dataset.menit==="0"?"Mode uji dimatikan.":"Mode uji menyala 2 jam di HP itu.");await A.muatMe();await muatAtur()}
    catch(e){G.galat=A.errMsg(e);A.render()}})}

/* ---------- Atur → Laci kas: ambil / tambah uang laci (pemilik) ---------- */
// Menempel ke shift yang memegang laci (shift berjalan kasir siapa pun, atau tutup toko terakhir). Semua lewat pos_cash_move.
const ALASAN_KAS=["Setor ke bank","Ambil pribadi","Tambah uang kecil"];
const ribuan=d=>String(d||"").replace(/\B(?=(\d{3})+(?!\d))/g,".");
const acakHex=()=>{const b=new Uint8Array(8);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,"0")).join("")};
async function muatKas(){const k=P.kas;k.memuat=true;k.galat="";segar("atur");
  try{k.st=await A.rpc("pos_cash_status")}catch(e){k.galat=A.errMsg(e)}
  try{k.aturan=await A.rpc("pos_aturan_tutup",{})}catch(e){} // Tahap 26; DB lama: dilewati
  try{k.setoran=await A.rpc("pos_setoran")}catch(e){k.setoran=null}
  k.memuat=false;segar("atur")}
const jumlahKas=()=>parseInt(digit(P.kas.jumlah)||"0",10);
const bisaKas=()=>{const k=P.kas;return !k.sibuk&&jumlahKas()>0&&k.alasan.trim().length>=3&&(k.mode!=="ambil"||!!k.foto)};
const teksYakin=()=>{const k=P.kas,ambil=k.mode==="ambil";
  return k.yakin?`Yakin ${ambil?"ambil":"tambah"} ${rp(jumlahKas())}? Ketuk lagi`:ambil?"Catat ambil kas":"Catat tambah kas"};
function vLaci(){const k=P.kas,st=k.st,t=st&&st.target;
  let keadaan;
  if(!st)keadaan=(k.memuat?A.kerangka(2):"");
  else if(!t)keadaan=`<p class="muted" id="kas-keadaan">${st.forced_waiting?"Shift ditutup paksa. Laci menunggu dihitung kasir berikutnya saat buka toko.":st.handover_waiting?"Laci sedang diserahterimakan. Catat setelah kasir berikutnya menerima laci.":"Belum ada laci yang bisa dicatat. Buka toko dulu."}</p>`;
  else keadaan=`<p class="small muted" id="kas-keadaan">${t.open?`Shift ${esc(t.cashier||"kasir")} sedang berjalan.`:`Toko sudah tutup (ditutup ${esc(t.cashier||"kasir")} ${esc(A.waktuHP(t.closed_at))}). Dicatat untuk modal saat toko dibuka lagi.`}</p>
    <div class="total"><span>Seharusnya di laci</span><b id="kas-seharusnya">${rp(t.expected)}</b></div>`;
  const kepala=`<section class="card"><h3>Uang di laci</h3>${keadaan}
    ${k.galat?`<p class="err" role="alert">${esc(k.galat)}</p>`:""}
    ${k.hasil?`<p class="hasil" role="status" id="kas-hasil"><b>${esc(k.hasil)}</b></p>`:""}
    <div class="aksi2"><button type="button" class="btn${k.mode==="ambil"?"":" ghost"}" data-kas-mode="ambil"${t?"":" disabled"}>Ambil kas</button>
    <button type="button" class="btn${k.mode==="tambah"?"":" ghost"}" data-kas-mode="tambah"${t?"":" disabled"}>Tambah kas</button></div></section>`;
  const form=!k.mode||!t?"":`<section class="card" id="kas-form"><h3>${k.mode==="ambil"?"Ambil uang dari laci":"Tambah uang ke laci"}</h3>
    <label for="kas-jumlah">Jumlah (Rp)<input id="kas-jumlah" inputmode="numeric" autocomplete="off" value="${esc(ribuan(digit(k.jumlah)))}"></label>
    <div class="small muted">Alasan</div>
    <div class="metode" role="group" aria-label="Alasan cepat">${ALASAN_KAS.map(a=>`<button type="button" data-kas-alasan="${esc(a)}" aria-pressed="${k.alasan===a}">${esc(a)}</button>`).join("")}</div>
    <label for="kas-alasan">Tulis alasan (minimal 3 huruf)<input id="kas-alasan" maxlength="200" autocomplete="off" value="${esc(k.alasan)}"></label>
    <div class="fotobox"><button type="button" class="btn ghost" id="kas-foto"${k.sibuk?" disabled":""}>${k.foto?"Ganti foto bukti kas":"Ambil foto bukti kas"}</button>
    ${k.fotoUrl?`<img class="prat" src="${esc(k.fotoUrl)}" alt="Pratinjau foto kas">`:`<span class="small muted">${k.mode==="ambil"?"Foto uang yang diambil wajib.":"Foto boleh dilewati."}</span>`}</div>
    <p class="err" id="kas-pesan" role="alert">${esc(k.pesan)}</p>
    <button type="button" class="btn${k.yakin?" lunas":""}" id="kas-kirim"${bisaKas()?"":" disabled"}>${esc(teksYakin())}</button>
    <button type="button" class="btn ghost" id="kas-batal">Tidak jadi</button></section>`;
  // Tutup paksa: kasir lupa tutup shift/keluar. Laci tidak dihitung di sini; kasir berikutnya menghitung buta.
  const paksa=!t||!t.open?"":`<section class="card" id="paksa">${!k.pk?`<button type="button" class="btn ghost" id="pk-buka">Tutup paksa shift ${esc(t.cashier||"kasir")}</button>`:
    `<h3>Tutup paksa shift ${esc(t.cashier||"kasir")}</h3>
    ${A.tanya(`Shift langsung ditutup. Uang laci belum dihitung.`,`HP kasir keluar sendiri saat online. Kasir berikutnya menghitung lacinya saat buka toko, dan selisihnya dicatat untuk shift ini. Hitung stok tutup toko dilewati.`)}
    <label for="pk-alasan">Alasan (minimal 3 huruf)<input id="pk-alasan" maxlength="200" autocomplete="off" value="${esc(k.pkAlasan)}" placeholder="mis. Kasir lupa tutup shift"></label>
    <p class="err" id="pk-pesan" role="alert">${esc(k.pkPesan)}</p>
    <button type="button" class="btn${k.pkYakin?" lunas":""}" id="pk-kirim"${k.pkSibuk||k.pkAlasan.trim().length<3?" disabled":""}>${k.pkYakin?"Yakin tutup paksa? Ketuk lagi":"Tutup paksa sekarang"}</button>
    <button type="button" class="btn ghost" id="pk-batal">Tidak jadi</button>`}</section>`;
  // Tutup otomatis: shift yang lupa ditutup ditutup sendiri jam sekian (seperti tutup paksa).
  const nilaiAtur=v=>v==null?"":esc(v);
  const oto=!st?"":`<section class="card" id="tutup-oto"><h3>Batas dan target</h3>
    <p class="small muted">Kosongkan untuk mematikan.</p>
    <label for="oto-jam">Tutup shift otomatis jam (WITA, 0-23)<input id="oto-jam" inputmode="numeric" maxlength="2" autocomplete="off" value="${nilaiAtur(st.auto_close_hour)}" placeholder="mati"></label>
    <label for="oto-target">Target omzet harian (Rp)<input id="oto-target" inputmode="numeric" autocomplete="off" value="${nilaiAtur(st.daily_target)}" placeholder="mati"></label>
    <label for="oto-batas">Batas uang di laci sebelum diingatkan setor (Rp)<input id="oto-batas" inputmode="numeric" autocomplete="off" value="${nilaiAtur(st.drawer_limit)}" placeholder="mati"></label>
    <label for="oto-tm">Boleh tutup berapa menit sebelum/sesudah akhir shift<input id="oto-tm" inputmode="numeric" maxlength="3" autocomplete="off" value="${nilaiAtur(k.aturan&&k.aturan.tutup_menit)}" placeholder="30"></label>
    ${A.tanya(`Jam akhir shift sudah termasuk beres-beres.`,`Contoh: toko tutup 24.00, shift di jadwal sampai 24.30, supaya beres-beres tidak jadi lembur.`)}
    ${k.aturan&&"member_di_kasir" in k.aturan?`<label class="cek"><input type="checkbox" id="oto-member"${k.aturan.member_di_kasir?" checked":""}> Isian member dan kode promo di layar Bayar</label>`:""}
    <button type="button" class="btn sm" id="oto-simpan">Simpan pengaturan</button></section>`;
  const tinggal=!k.setoran?"":`<section class="card" id="laci-tinggal"><h3>Uang yang ditinggal di laci</h3>
    <p class="small muted">Untuk kembalian dan belanja kecil besok. Sisanya diserahkan kru ke kamu saat tutup toko.</p>
    <label for="tinggal-isi">Ditinggal (Rp)<input id="tinggal-isi" inputmode="numeric" autocomplete="off" value="${k.setoran.tinggal==null?"":ribuan(String(k.setoran.tinggal))}" placeholder="belum diatur"></label>
    <button type="button" class="btn" id="tinggal-simpan">Simpan</button>
    <p class="small muted">Kosongkan untuk mematikan.</p></section>`;
  const gerak=st?`<section class="card" id="kas-hari-ini"><h3>Hari ini</h3>${daftarBaris(st.moves,barisGerak)}</section>`:"";
  return kepala+form+tinggal+paksa+oto+gerak}
function resetForm(){const k=P.kas;if(k.fotoUrl)URL.revokeObjectURL(k.fotoUrl);Object.assign(k,{mode:null,jumlah:"",alasan:"",foto:null,fotoUrl:null,fotoPath:null,yakin:false,pesan:""})}
// Satu tombol simpan untuk isian oto-* yang sedang tampil (Laci kas, atau Jam buka dan libur). Yang tidak tampil tidak ikut dikirim.
function bindOto(){const k=P.kas,os=$("oto-simpan");if(!os)return;
  os.onclick=async()=>{const ada=i=>!!$(i),v=i=>digit($(i).value),n=x=>x===""||Number(x)===0?null:Number(x),p={},q={};
    if(ada("oto-jam")){const j=v("oto-jam");if(j!==""&&Number(j)>23){A.toast("Jam 0 sampai 23.");return}
      p.auto_close_hour=j===""?null:Number(j);p.daily_target=n(v("oto-target"));p.drawer_limit=n(v("oto-batas"))}
    if(ada("oto-buka")){const b=v("oto-buka"),t=v("oto-tutup");if((b==="")!==(t==="")||Number(b)>23||Number(t)>23){A.toast("Isi jam buka dan jam tutup (0 sampai 23), atau kosongkan keduanya.");return}
      p.open_from=b===""?null:Number(b);p.open_to=t===""?null:Number(t)}
    if(ada("oto-tm")&&v("oto-tm")!=="")q.tutup_menit=Number(v("oto-tm"));if(ada("oto-pt")&&v("oto-pt")!=="")q.pesan_terakhir_menit=Number(v("oto-pt"));
    const om=$("oto-member");if(om&&om.checked!==!!k.aturan.member_di_kasir)q.member_di_kasir=om.checked;
    os.disabled=true;
    try{await A.rpc("pos_settings_save",{p});if(Object.keys(q).length)k.aturan=await A.rpc("pos_aturan_tutup",{p:q});A.toast("Pengaturan disimpan.");await muatKas()}
    catch(e){A.toast(A.errMsg(e),"galat")}os.disabled=false}}
// Saklar aturan yang langsung tersimpan begitu diketuk.
const aturanKini=()=>P.kas.aturan||S.aturan||{};
const NAMA_ATURAN={absen_hp_terdaftar:"Absen hanya dari HP kasir yang sudah disetujui (HP pribadi kru ditolak)",absen_offline:"Absen tetap bisa tanpa sinyal (terkirim saat ada sinyal, jam HP yang beda ditandai)",
  pengingat_pulang:"Ingatkan kru yang belum absen pulang saat serah terima dan tutup toko",
  foto_tunai:"Bayar tunai juga difoto"};
const saklarAturan=ks=>ks.filter(x=>x in aturanKini()).map(x=>`<label class="cek"><input type="checkbox" data-aturan="${x}"${aturanKini()[x]?" checked":""}> ${NAMA_ATURAN[x]}</label>`).join("");
async function setAturan(kunci,nilaiBaru,el){el.disabled=true;
  try{P.kas.aturan=S.aturan=await A.rpc("pos_aturan_tutup",{p:{[kunci]:nilaiBaru}});A.toast(nilaiBaru?"Dinyalakan.":"Dimatikan.");if(el.type!=="checkbox")A.render()}
  catch(e){if(el.type==="checkbox")el.checked=!nilaiBaru;A.toast(A.errMsg(e),"galat")}el.disabled=false}
// Jam buka dan libur: dulu tersebar di Laci kas dan Laporan.
function vJam(){const k=P.kas,st=k.st,isi=v=>v==null?"":esc(v);if(!KD.data)setTimeout(muatKd,0);
  const galat=k.galat?`<section class="card"><p class="err" role="alert">${esc(k.galat)}</p></section>`:"";if(!st)return galat||A.kerangka(3);
  const L=KD.data&&!KD.data.gagal?KD.data.closed_until||"":null;
  return MA.vOnline()+`<section class="card"><h3>Jam buka tiap hari</h3><div class="aksi2"><label for="oto-buka">Buka jam<input id="oto-buka" inputmode="numeric" maxlength="2" autocomplete="off" value="${isi(st.open_from)}" placeholder="mis. 15"></label>
      <label for="oto-tutup">Tutup jam<input id="oto-tutup" inputmode="numeric" maxlength="2" autocomplete="off" value="${isi(st.open_to)}" placeholder="mis. 23"></label></div>
    <p class="small muted">Tulis jamnya saja, 0 sampai 23. Tengah malam ditulis 0.</p>
    <label for="oto-pt">Pesanan online berhenti berapa menit sebelum tutup<input id="oto-pt" inputmode="numeric" maxlength="3" autocomplete="off" value="${isi(k.aturan&&k.aturan.pesan_terakhir_menit)}" placeholder="15"></label>
    <button type="button" class="btn" id="oto-simpan">Simpan jam</button></section>
  <section class="card"><h3>Libur sementara</h3>${L===null?KD.data?`<p class="err" role="alert">Tanggal libur belum bisa dibuka. Tekan tombol muat ulang di atas.</p>`:A.kerangka(1):`<p>${L?`Toko libur sampai <b>${esc(tglPendek(L))}</b>.`:"Toko buka seperti biasa."}</p>
    <label for="libur-tgl">Libur sampai tanggal<input id="libur-tgl" type="date" value="${esc(L)}"></label>
    <button type="button" class="btn" id="libur-simpan">Simpan libur</button><p class="small muted">Kosongkan tanggalnya lalu simpan untuk buka lagi.</p>`}</section>`}
function bindLaci(){const k=P.kas,ti=$("tinggal-isi"),ts=$("tinggal-simpan");
  if(ti)ti.oninput=()=>{ti.value=ribuan(digit(ti.value))};
  if(ts)ts.onclick=async()=>{const d=digit(ti.value);ts.disabled=true;
    try{k.setoran=await A.rpc("pos_setoran_atur",{p_tinggal:d===""?null:Number(d)});A.toast(d===""?"Dimatikan.":`Disimpan. Kru meninggalkan ${rp(Number(d))} di laci.`);segar("atur")}
    catch(e){A.toast(A.errMsg(e),"galat");ts.disabled=false}};
  // Ubah isian: tombol kembali ke ketukan pertama (tanpa render ulang supaya ketikan tidak hilang).
  const segarTombol=()=>{k.yakin=false;const b=$("kas-kirim");if(b){b.disabled=!bisaKas();b.textContent=teksYakin();b.classList.remove("lunas")}};
  document.querySelectorAll("[data-kas-mode]").forEach(b=>b.onclick=()=>{const m=b.dataset.kasMode;
    if(k.mode===m)return;resetForm();k.mode=m;k.hasil=null;A.render();const j=$("kas-jumlah");if(j)j.focus()});
  const j=$("kas-jumlah");if(j)j.oninput=()=>{k.jumlah=digit(j.value).replace(/^0+/,"").slice(0,9);j.value=ribuan(k.jumlah);segarTombol()};
  const a=$("kas-alasan");if(a)a.oninput=()=>{k.alasan=a.value;
    document.querySelectorAll("[data-kas-alasan]").forEach(c=>c.setAttribute("aria-pressed",String(c.dataset.kasAlasan===k.alasan)));segarTombol()};
  document.querySelectorAll("[data-kas-alasan]").forEach(c=>c.onclick=()=>{k.alasan=c.dataset.kasAlasan;k.yakin=false;A.render()});
  const f=$("kas-foto");if(f)f.onclick=async()=>{try{const x=await KasirFoto.ambil();const kc=await KasirFoto.kecilkan(x);
      if(k.fotoUrl)URL.revokeObjectURL(k.fotoUrl);k.foto=kc;k.fotoUrl=URL.createObjectURL(kc);k.fotoPath=null;k.pesan="";k.yakin=false;A.render()}
    catch(e){if(!/dibatalkan|Tidak ada foto/.test(e.message))A.toast(A.errMsg(e),"galat")}};
  const bt=$("kas-batal");if(bt)bt.onclick=()=>{resetForm();A.render()};
  const kr=$("kas-kirim");if(kr)kr.onclick=()=>{if(!bisaKas())return;if(!k.yakin){k.yakin=true;A.render();return}catatKas()};
  bindOto();
  const pb=$("pk-buka");if(pb)pb.onclick=()=>{k.pk=true;k.pkPesan="";A.render();const x=$("pk-alasan");if(x)x.focus()};
  const pa=$("pk-alasan");if(pa)pa.oninput=()=>{k.pkAlasan=pa.value;k.pkYakin=false;const b=$("pk-kirim");
    if(b){b.disabled=k.pkSibuk||k.pkAlasan.trim().length<3;b.textContent="Tutup paksa sekarang";b.classList.remove("lunas")}};
  const pt=$("pk-batal");if(pt)pt.onclick=()=>{Object.assign(k,{pk:false,pkAlasan:"",pkYakin:false,pkPesan:""});A.render()};
  const pkk=$("pk-kirim");if(pkk)pkk.onclick=()=>{if(k.pkSibuk||k.pkAlasan.trim().length<3)return;if(!k.pkYakin){k.pkYakin=true;A.render();return}tutupPaksa()}}
async function tutupPaksa(){const k=P.kas,t=k.st&&k.st.target;if(!t)return;k.pkSibuk=true;k.pkPesan="";A.render();
  try{const r=await A.rpc("pos_shift_force_close",{p_shift:t.shift_id,p_reason:k.pkAlasan.trim()});
    Object.assign(k,{pk:false,pkAlasan:"",pkYakin:false,pkSibuk:false,
      hasil:`Shift ${r.cashier||"kasir"} ditutup paksa. Seharusnya di laci: ${rp(r.expected)}. Kasir berikutnya menghitung laci saat buka toko.`});
    P.lap.data=null;P.lap.rg.data=null;await A.muatMe().catch(()=>{});await muatKas();return}
  catch(e){k.pkPesan=A.errMsg(e);k.pkYakin=false}
  k.pkSibuk=false;A.render()}
async function catatKas(){const k=P.kas;k.sibuk=true;k.pesan="";A.render();
  try{// Foto terunggah sekali; bila pencatatan gagal lalu diulang, foto yang sama dipakai lagi.
    if(k.foto&&!k.fotoPath){const path=`${S.user.id}/kas-${acakHex()}.jpg`;
      const {error}=await S.sb.storage.from("bukti").upload(path,k.foto,{contentType:"image/jpeg",upsert:false});
      if(error)throw error;k.fotoPath=path}
    const r=await A.rpc("pos_cash_move",{p_kind:k.mode,p_amount:jumlahKas(),p_reason:k.alasan.trim(),p_photo_path:k.fotoPath});
    k.hasil=`${r.kind==="ambil"?"Ambil":"Tambah"} kas ${rp(r.amount)} tercatat. Sekarang seharusnya di laci: ${rp(r.expected)}.`;
    resetForm();k.sibuk=false;P.lap.data=null;P.lap.rg.data=null;await muatKas();return}
  catch(e){k.pesan=A.errMsg(e);k.yakin=false}
  k.sibuk=false;A.render()}

/* ---------- Penghubung ke kasir.js ---------- */
const tahanHp=()=>S.me&&S.me.role==="pemilik"&&S.me.device!=="approved"&&["jual","nota","kas"].includes(S.tab);
function view(tab){
  if(manajer()&&tab==="setujui")return mfaOk()?vManajer():vMfa();
  if(!S.me||S.me.role!=="pemilik")return null;
  if(OWNER_TABS.includes(tab)){if(!mfaOk())return vMfa();
    // Pengingat keamanan di atas Laporan (dimuat diam-diam oleh sesudahMe); detailnya di Atur -> Karyawan.
    const n=tab==="laporan"&&SF.data?masalahKeamanan(SF.data).length:0;
    const ingat=n?`<p class="uji-banner" role="status" id="ingat-aman">${n} hal keamanan perlu dibereskan. Buka Atur → Karyawan → Keamanan.</p>`:"";
    return ingat+(tab==="laporan"?vLaporan():tab==="setujui"?vSetuju():tab==="stok"?ST().view():vAtur())}
  if(tahanHp())return `<section class="card"><h2>HP ini belum disetujui</h2>
    <p class="muted">${S.me.device==="revoked"?"HP ini pernah dicabut. ":""}Demi keamanan, HP pemilik juga harus disetujui sebelum bisa jualan.</p>
    ${P.set.galat?`<p class="err" role="alert">${esc(P.set.galat)}</p>`:""}
    <p class="small muted">${mfaOk()?"Ketuk tombol di bawah, selesai.":"Ketuk tombol di bawah, masukkan kode 6 angka dari aplikasi autentikator, lalu kembali ke Jual dan ketuk tombol ini lagi."}</p>
    <button type="button" class="btn" id="ke-setujui">Setujui HP ini</button>
    <button type="button" class="btn ghost" id="cek-hp">Cek lagi</button></section>`;
  return null}
function bind(tab){
  if(manajer()&&tab==="setujui"){if(mfaOk())bindSetuju();else bindMfa();return true}
  if(!S.me||S.me.role!=="pemilik")return false;
  if(OWNER_TABS.includes(tab)){if(!mfaOk())bindMfa();else if(tab==="laporan")bindLaporan();else if(tab==="setujui")bindSetuju();else if(tab==="stok")ST().bind();else bindAtur();return true}
  if(tahanHp()){$("ke-setujui").onclick=e=>{if(!mfaOk())return A.pindahTab("setujui");e.target.disabled=true;P.set.galat="";putusDev(S.device,true).then(()=>A.render())};$("cek-hp").onclick=async()=>{try{await A.muatMe()}catch(e){A.toast(A.errMsg(e),"galat")}A.render()};return true}
  return false}
function masuk(tab){if(!OWNER_TABS.includes(tab)||manajer()&&tab!=="setujui")return;
  if(!mfaOk()){muatMfa();return}
  if(tab==="laporan"){muatMode();return}
  if(tab==="stok"){ST().masuk();return}
  if(tab==="setujui")muatSetuju();else{pulang();if(!P.atur.cat)muatAtur();segarKaryawan()}}
// Angka badge Setujui: dimuat diam-diam setelah masuk dan tiap menit.
async function segarBadge(){if(!mfaOk()||!A.daring()||P.set.memuat)return;
  try{const [v,t,d,k,o,l]=await Promise.all([A.rpc("pos_void_pending"),A.rpc("pos_held_list"),A.rpc("pos_devices_list"),A.rpc("pos_cash_expense_pending"),
      A.rpc("pos_overtime_pending"),A.rpc("pos_leave_list")]);
    await muatMasuk();const minta=new Set(mintaMasuk().map(m=>m.kode)),dev=d.filter(x=>x.status==="pending"&&!minta.has(x.id.slice(0,8)));P.set.lembur=o;P.set.libur=l;P.set.tester=await A.rpc("pos_waste_request_list").catch(()=>[]);
    P.set.koreksi=((await A.rpc("pos_absen_koreksi_list").catch(()=>null))||{}).menunggu||[];
    P.set.setoran=await A.rpc("pos_setoran").catch(()=>null);
    const b=mintaMasuk().length+setoranMenunggu().length+v.length+t.length+dev.length+k.length+o.length+liburMenunggu().length+P.set.tester.length+P.set.koreksi.length;
    P.set.void=v;P.set.tahan=t;P.set.dev=dev;P.set.keluar=k;if(b!==P.badge){P.badge=b;A.renderTab()}if(S.tab==="setujui")fotoSemua()}catch(e){}}
function sesudahMe(){if(S.me&&S.me.role==="pemilik"&&mfaOk()){segarBadge();
  if(!SF.data&&!SF.lama&&!SF.sibuk&&A.daring())A.rpc("pos_security_status",{}).then(d=>{SF.data=d;segar("laporan")}).catch(()=>{SF.lama=true})}}
setInterval(()=>{if(S.me&&S.me.role==="pemilik"&&S.tab!=="setujui")segarBadge()},60*1000);
function tabs(){return [["jual","Jual",null,["antrean"]],["laporan","Laporan"],["setujui","Setujui",P.badge>0?String(P.badge):"" ],["stok","Stok"],["atur","Atur",null,["nota","kas"]]]}
simpanan();
window.KasirPemilik={segarManajer,tabManajer:()=>["setujui","Setujui",P.badge>0?String(P.badge):""],tabs,view,bind,masuk,sesudahMe,mundur,pulang,reset(){P=P0();BN=BN0();SF=SF0();MA.reset();Object.assign(KY,{data:null,minggu:null,libur:null,gj:null,cat:undefined,pg:undefined,at:0,galat:""});simpanan();if(ST())ST().reset()}};
})();
