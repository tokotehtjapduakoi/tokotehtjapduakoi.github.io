/* Layar pemilik Kasir Tjap Dua Koi: Laporan, Setujui (batal + nota ditahan + perangkat), Atur (menu, metode, diskon, laci kas, perangkat, staf),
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
  atur:{sec:"menu",cat:null,devs:[],cab:null,memuat:false,galat:"",yakin:null},
  kas:K0(),
  mfa:{tahap:null,faktor:null,enroll:null,kode:"",pesan:"",sibuk:false},
  badge:0});
let P=P0();
function K0(){return {st:null,memuat:false,galat:"",mode:null,jumlah:"",alasan:"",foto:null,fotoUrl:null,fotoPath:null,yakin:false,sibuk:false,pesan:"",hasil:null,pk:false,pkAlasan:"",pkYakin:false,pkSibuk:false,pkPesan:""}}
const mfaOk=()=>!!(S.me&&S.me.mfa);
const ini=()=>S.tab; // tab yang sedang tampil
const segar=tab=>{if(S.screen==="jual"&&S.tab===tab)A.render()};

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
    <p class="muted">Pindai gambar ini dengan aplikasi autentikator (Google Authenticator, Authy, dan sejenisnya), lalu ketik kode 6 angkanya.</p>
    <div class="qr"><img src="${esc(m.enroll.qr)}" alt="QR verifikasi 2 langkah" width="220" height="220"></div>
    <p class="small muted">Tidak bisa memindai? Ketik kode rahasia ini di aplikasi: <span class="kode" id="mfa-rahasia">${esc(m.enroll.secret)}</span></p>${kode}</section>`;
  if(m.tahap==="kode")return `<section class="card">${kepala}<p class="muted">Menu pemilik butuh kode dari aplikasi autentikator.</p>${kode}</section>`;
  if(m.tahap==="belum")return `<section class="card">${kepala}
    <p class="muted">Menu pemilik (Setujui dan Atur) wajib memakai verifikasi 2 langkah. Pasang sekali saja di HP ini.</p>${pesan}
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
    `<p class="small muted">SOP: tiap nota, kasir menunjukkan QR dan mengucapkan satu kalimat. Angka ini untuk melihat SOP jalan, bukan target.</p></section>`}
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
    `${d.struk_perkiraan?`<p class="small muted">Biaya per struk booth ${rp(d.struk_hpp)} masih <b>perkiraan</b>. Isi angka sebenarnya dari harga ÷ panjang gulungan kertas.</p>`:""}
    <details><summary class="small">Atur anggaran</summary><p class="small muted">Dasar: promo wajar untuk kedai minuman 3–5% omzet. Lebih dari itu, hadiah mulai memakan laba.</p>
      <div class="aksi2"><label for="pr-pct">Anggaran (% omzet)<input id="pr-pct" inputmode="decimal" value="${esc(d.budget_pct)}"></label>
      <label for="pr-struk">Biaya per struk booth (Rp)<input id="pr-struk" inputmode="numeric" value="${esc(d.struk_hpp)}"></label>
      <label for="pr-tester">Tester per shift tanpa persetujuan<input id="pr-tester" inputmode="numeric" value="${esc(d.tester_max_shift??5)}"></label></div>
      <button type="button" class="btn sm ghost" id="pr-simpan">Simpan</button></details>
    <p class="small muted">Biaya promo = HPP barang gratis. Terpisah dari penjualan dan dari waste biasa.</p></section>`}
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
  const kepala=`<section class="card"><div class="head"><h2>Laporan</h2><button type="button" class="btn sm ghost" id="lap-muat"${L.memuat?" disabled":""}>Muat ulang</button></div><p class="small muted bantu">Pilih tanggal. Paling atas: uang masuk dan hal yang perlu dicek. Bagian lain ada di Lihat lebih banyak. Satu hari = jam 06.00 sampai 06.00 besoknya.</p>${saklar()}${pilih}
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
async function muatKaryawan(){KY.sibuk=true;KY.galat="";A.render();
  try{[KY.data,KY.minggu]=await Promise.all([A.rpc("pos_payroll",{p_from:KY.dari,p_to:KY.sampai}),A.rpc("pos_schedule_week",{p_from:KY.mgDari})]);KY.libur=await A.rpc("pos_leave_rekap",{p_bulan:KY.lbBulan+"-01"});
    [KY.pc,KY.larang,KY.cat,KY.pg]=await Promise.all([A.rpc("pos_absen_pulang_cepat",{p_from:KY.dari,p_to:KY.sampai}).catch(()=>null),A.rpc("pos_libur_larang").catch(()=>[]),
      A.rpc("pos_absen_catatan",{p_from:KY.dari,p_to:KY.sampai}).catch(()=>undefined),A.rpc("pos_pengumuman").catch(()=>undefined)])}catch(e){KY.galat=A.errMsg(e)}
  KY.sibuk=false;A.render()}
async function muatRekapLibur(){try{KY.libur=await A.rpc("pos_leave_rekap",{p_bulan:KY.lbBulan+"-01"})}catch(e){A.toast(A.errMsg(e),"galat")}A.render()}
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
    ${kru||`<p class="muted">Belum ada staf.</p>`}
    <p class="small muted">Tanggal bertanda ? masih menunggu persetujuan dan sudah ikut dihitung. ${L.maks?`Jatah umum ${esc(L.maks)} libur per orang per bulan`:"Jatah umum tanpa batas"}; sakit/darurat ${L.sakit_dihitung?"ikut":"tidak"} dihitung; sisa ${L.bawa_sisa?"dibawa ke bulan berikutnya":"hangus di akhir bulan"}. Ubah di Setelan SDM.</p>
    ${atur?`<details><summary>Jatah khusus per orang</summary><p class="small muted">Kosongkan untuk memakai jatah umum. Isi 0 untuk tanpa batas.</p>${atur}</details>`:""}</section>`}
async function muatMinggu(){KY.mgSibuk=true;A.render();try{KY.minggu=await A.rpc("pos_schedule_week",{p_from:KY.mgDari})}catch(e){KY.galat=A.errMsg(e)}KY.mgSibuk=false;A.render()}
const jamTeks=h=>`${Number(h||0).toLocaleString("id-ID",{maximumFractionDigits:2})} jam`;
const pct=(c,i)=>i?Math.round(c*100/i)+"%":"-";
// Menit (dari 00:00) yang tidak tertutup jadwal kru di antara jam buka; jadwal lewat tengah malam dipotong di 24:00.
function jamKosong(rows,buka,tutup){if(buka==null||tutup==null)return [];
  const a=buka*60,b=(tutup>buka?tutup:24)*60,m=x=>{const [h,i]=x.split(":").map(Number);return h*60+i};
  const seg=rows.filter(r=>!r.off).map(r=>[m(r.start),m(r.end)<=m(r.start)?1440:m(r.end)]).sort((x,y)=>x[0]-y[0]);
  const gap=[];let t=a;for(const [s,e] of seg){if(s>t&&t<b)gap.push([t,Math.min(s,b)]);t=Math.max(t,e)}if(t<b)gap.push([t,b]);
  const f=x=>`${String(Math.floor(x/60)).padStart(2,"0")}.${String(x%60).padStart(2,"0")}`;return gap.map(([x,y])=>`${f(x)}–${f(y)}`)}
function vMinggu(){const w=KY.minggu;if(!w)return "";const nama={};for(const s of w.staff)nama[s.user_id]=s.name||"-";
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
    <p class="small muted">Merah = kurang dari ${esc(st.min_kru)} kru atau ada jam buka tanpa kru. ✎ = diubah manual (pola tidak menimpanya).</p>
    <div class="baris-atur"><input id="hk-tgl" type="date" value="${esc(KY.mgDari)}" aria-label="Tanggal hari khusus"><input id="hk-nama" maxlength="60" autocomplete="off" placeholder="mis. Konser, tanggal merah" aria-label="Nama hari khusus">
      <label class="cek"><input type="checkbox" id="hk-larang"> Tidak boleh libur</label><button type="button" class="btn sm ghost" id="hk-simpan">Tandai hari khusus</button><button type="button" class="btn sm ghost" id="hk-hapus">Hapus tanda</button></div>
    ${(KY.larang||[]).length?`<p class="small" id="hk-larang-daftar">Tidak boleh libur: ${KY.larang.map(x=>`${esc(tglPendek(x.day))}${x.note?` (${esc(x.note)})`:""}`).join(", ")}</p>`:""}
    <p class="small muted">Hari khusus & Sabtu/Minggu: libur harus diajukan H-${esc(st.libur_h_ramai)}; hari biasa H-${esc(st.libur_h_biasa)}.</p></section>`}
function vPola(s){const p={};for(const x of KY.pola&&KY.pola.u===s.user_id?KY.pola.rows:((KY.minggu&&KY.minggu.staff.find(z=>z.user_id===s.user_id)||{}).pattern||[]))p[x.dow]=x;
  return `<details class="pola" data-pola-staf="${esc(s.user_id)}"><summary class="small">Pola jadwal mingguan</summary>
    <p class="small muted">Kosongkan jam = libur rutin. Jadwal 4 minggu ke depan terisi otomatis; ubahan per hari di bawah tetap dipakai.</p>
    ${HARI.map((h,i)=>`<div class="baris-atur"><span class="pola-hari">${h}</span><input type="time" id="pl-m-${esc(s.user_id)}-${i+1}" value="${esc((p[i+1]||{}).start||"")}" aria-label="Mulai ${h} ${esc(s.name)}">
      <input type="time" id="pl-s-${esc(s.user_id)}-${i+1}" value="${esc((p[i+1]||{}).end||"")}" aria-label="Selesai ${h} ${esc(s.name)}"></div>`).join("")}
    <button type="button" class="btn sm" data-pola="${esc(s.user_id)}">Simpan pola</button></details>`}
function vKaryawan(){const d=KY.data;if(!d&&!KY.sibuk&&!KY.galat)setTimeout(muatKaryawan,0);
  const kepala=`<section class="card"><h3>Karyawan</h3><div class="aksi2"><label for="ky-dari">Dari<input id="ky-dari" type="date" value="${esc(KY.dari)}"></label>
    <label for="ky-sampai">Sampai<input id="ky-sampai" type="date" value="${esc(KY.sampai)}"></label></div>
    ${KY.galat?`<p class="err" role="alert">${esc(KY.galat)}</p>`:""}<p class="small muted">Kru bergaji bulanan dibayar penuh untuk sebulan penuh; rentang sebagian dibagi rata per hari. Kru lain dibayar = jam absen yang jatuh di dalam jadwal × upah per jam. Jam di luar jadwal baru dibayar kalau malam itu kamu perpanjang atau kamu setujui di tab Setujui (sampai ${d?esc(d.settings.lembur_jam_normal):8} jam/hari upah biasa, di atasnya ${d?rp(d.settings.lembur_rate):"Rp5.000"}/jam). Bonus omzet dibagi menurut jam kerja hari itu.</p></section>`;
  if(!d)return kepala+(KY.sibuk?A.kerangka(3):"");
  const st=d.settings,adaBonus=d.bonus_days.filter(b=>b.pool>0);
  const bonus=`<section class="card" id="bonus-hari"><h3>Bonus omzet</h3>${baris("Skema",st.bonus_on?(st.bonus_mode==="lompat"?`≥ ${rp(st.bonus_t1)} ${esc(st.bonus_p1)}%, ≥ ${rp(st.bonus_t2)} ${esc(st.bonus_p2)}% dari omzet`:`${esc(st.bonus_p1)}% dari kelebihan di atas ${rp(st.bonus_t1)}, ${esc(st.bonus_p2)}% di atas ${rp(st.bonus_t2)}`):"mati")}
    ${adaBonus.length?adaBonus.map(b=>baris(`${esc(tglPendek(b.day))} · omzet ${rp(b.omzet)}`,b.gugur?`<span class="warn">gugur (${esc(b.gugur)})</span>`:rp(b.paid))).join(""):`<p class="small muted">Belum ada hari yang mencapai ${rp(st.bonus_t1)}.</p>`}</section>`;
  const kartu=d.staff.map(s=>`<section class="card karyawan" data-staf="${esc(s.user_id)}"><div class="head"><h3>${esc(s.name||"-")}</h3><span class="small muted">${s.last?`${s.last.kind==="masuk"?"masuk":"pulang"} ${esc(A.waktuHP(s.last.at))}`:"belum absen"}</span></div>
    ${s.monthly?baris("Gaji per bulan",`${rp(s.monthly)} · rentang ini ${rp(s.base)}`):""}${baris("Jam di jadwal",jamTeks(s.hours))}${s.worked_hours!==s.hours?baris("Jam absen seluruhnya",jamTeks(s.worked_hours)):""}
    ${s.ot_hours?baris("Lembur disetujui",`${jamTeks(s.ot_hours)}${s.ot_pay?` · tarif lembur ${rp(s.ot_pay)}`:""}`):""}
    ${s.mangkir?`<p class="warn">${esc(s.mangkir)} hari berjadwal tanpa absen dan tanpa libur disetujui.</p>`:""}
    ${s.ot_pending?`<p class="warn">${esc(s.ot_pending)} hari ada jam di luar jadwal menunggu keputusanmu (tab Setujui).</p>`:""}
    ${s.bonus?baris("Bonus omzet",rp(s.bonus)):""}${s.potong_libur?baris(`Potongan libur lebih (${(s.libur_lebih||[]).map(d=>esc(tglPendek(d))).join(", ")})`,`-${rp(s.potong_libur)}`):""}${baris("<b>Gaji menurut absen</b>",`<b>${rp(s.gross)}</b>`)}
    <details><summary class="small">Ringkasan kerja</summary>${baris("Terlambat",`${esc(s.late)}×`)}${KY.pc?baris("Pulang cepat",(n=>n.length?`${n.length}× (${n.map(x=>`${esc(tglPendek(x.day))} ${esc(x.menit)} mnt`).join(", ")})`:"0×")(KY.pc.filter(x=>x.user_id===s.user_id))):""}${baris("QR diklaim",`${pct(s.claims.claimed,s.claims.issued)} (${esc(s.claims.claimed)}/${esc(s.claims.issued)})`)}
      ${baris("Kas kurang di shift-nya",s.kas_kurang?rp(s.kas_kurang):"tidak ada")}${baris("Waste dicatat",rp(s.waste))}</details>
    <div class="baris-atur"><input id="up-${esc(s.user_id)}" inputmode="numeric" autocomplete="off" value="${s.hourly==null?"":esc(s.hourly)}" placeholder="Upah per jam" aria-label="Upah per jam ${esc(s.name)}">
      <button type="button" class="btn sm" data-upah="${esc(s.user_id)}">Simpan upah</button></div>
    <div class="baris-atur"><input id="gb-${esc(s.user_id)}" inputmode="numeric" autocomplete="off" value="${s.monthly==null?"":esc(s.monthly)}" placeholder="Gaji per bulan (kosong = per jam)" aria-label="Gaji per bulan ${esc(s.name)}">
      <button type="button" class="btn sm" data-gaji-bulan="${esc(s.user_id)}">Simpan gaji bulanan</button></div>
    <button type="button" class="btn sm ghost" data-ke-gaji>Tip, uang muka, dan slip: buka Gaji</button>
    ${vPola(s)}
    <div class="small">Jadwal 7 hari: ${(s.schedule||[]).length?s.schedule.map(j=>`${esc(j.day.slice(5))} ${j.off?"libur":`${esc(j.start)}-${esc(j.end)}`}`).join(" · "):"belum ada"}</div>
    <div class="baris-atur"><input id="jd-h-${esc(s.user_id)}" type="date" value="${esc(hariIniWita())}" aria-label="Hari jadwal ${esc(s.name)}">
      <input id="jd-m-${esc(s.user_id)}" type="time" value="16:00" aria-label="Jam mulai ${esc(s.name)}"><input id="jd-s-${esc(s.user_id)}" type="time" value="23:00" aria-label="Jam selesai ${esc(s.name)}">
      <button type="button" class="btn sm ghost" data-jadwal="${esc(s.user_id)}">Ubah hari itu</button><button type="button" class="btn sm ghost" data-jadwal-hapus="${esc(s.user_id)}">Libur hari itu</button></div></section>`).join("");
  const n=(k,label,extra="")=>`<label for="sdm-${k}">${label}<input id="sdm-${k}" inputmode="decimal" autocomplete="off" value="${esc(st[k])}"${extra}></label>`;
  const atur=`<section class="card" id="sdm-atur"><details><summary><b>Setelan SDM</b></summary>
    <div class="aksi2">${n("lembur_rate","Tarif lembur (Rp/jam)")}${n("lembur_jam_normal","Jam normal per hari")}${n("telat_menit","Toleransi telat (menit)")}${n("min_kru","Minimal kru per hari")}</div>
    <label class="cek"><input type="checkbox" id="sdm-bonus_on"${st.bonus_on?" checked":""}> Bonus omzet aktif</label>
    <div class="aksi2">${n("bonus_t1","Batas 1 (Rp)")}${n("bonus_p1","Persen 1 (%)")}${n("bonus_t2","Batas 2 (Rp)")}${n("bonus_p2","Persen 2 (%)")}</div>
    <label for="sdm-bonus_mode">Cara hitung bonus<select id="sdm-bonus_mode"><option value="lompat"${st.bonus_mode==="lompat"?" selected":""}>Lompat: persen dari seluruh omzet (sekarang)</option>
      <option value="kelebihan"${st.bonus_mode==="kelebihan"?" selected":""}>Tanpa lompatan: persen hanya dari kelebihan di atas batas</option></select></label>
    <div class="aksi2">${n("libur_h_biasa","Libur hari biasa: minimal H-")}${n("libur_h_ramai","Libur Sabtu/Minggu & hari khusus: H-")}${n("libur_maks","Maks kru libur per hari")}${n("libur_bulan","Jatah libur per orang per bulan (0 = tanpa batas)")}</div>
    ${n("libur_potong","Potongan gaji per hari libur lebih dari jatah (Rp)")}
    <p class="small muted">Isi 0: libur lebih dari jatah tidak bisa diajukan. Isi angka: kru boleh mengajukan, dan bila disetujui gajinya dipotong sebesar itu per hari. Kru bergaji bulanan: potongannya otomatis gaji ÷ (hari bulan itu − jatah liburnya), dibulatkan ke ribuan. Kru melihat aturan ini di HP-nya sebelum mengajukan.</p>
    <label class="cek"><input type="checkbox" id="sdm-libur_bulan_sakit"${st.libur_bulan_sakit?" checked":""}> Sakit/darurat ikut dihitung dalam jatah libur</label>
    <label class="cek"><input type="checkbox" id="sdm-libur_bawa_sisa"${st.libur_bawa_sisa?" checked":""}> Sisa libur bulan lalu ditambahkan ke bulan ini (bila tidak dicentang, sisa hangus)</label>
    <button type="button" class="btn sm" id="sdm-simpan">Simpan setelan SDM</button></details></section>`;
  const lok=`<section class="card" id="lokasi"><h3>Lokasi caravan untuk absen</h3><p class="small muted">Tekan saat kamu berada di caravan. Absen lebih dari 200 m dari sini ditandai "jauh".</p>
    <button type="button" class="btn sm ghost" id="lok-simpan">Simpan lokasi caravan (di sini)</button></section>`;
  const R=KY.rapor;
  const rapor=`<section class="card" id="rapor"><h3>Rapor 7 hari</h3>${!R?`<button type="button" class="btn sm ghost" id="rapor-muat">Lihat rapor</button>`:R.map(x=>`<div class="spot-hasil"><b>${esc(x.name||"-")}</b>
    ${baris("Jam kerja · nota · omzet",`${esc(x.hours)} jam · ${esc(x.notas)} · ${rp(x.omzet)}`)}${x.kas_kurang?baris("Kas kurang",rp(x.kas_kurang)):""}
    ${x.spot_late?baris("Hitung mendadak terlambat",`${esc(x.spot_late)}×`):""}${Number(x.spot_minus)<0?baris("Selisih hitung mendadak",rp(x.spot_minus)):""}
    ${x.cart_removed?baris("Item dihapus sebelum Lunas",rp(x.cart_removed)):""}${x.far?baris("Absen jauh dari caravan",`${esc(x.far)}×`):""}</div>`).join("")}</section>`;
  const ringkas=d.staff.length?`<section class="card" id="ringkas-bulan"><h3>Ringkasan ${esc(tglPendek(KY.dari))} s/d ${esc(tglPendek(KY.sampai))}</h3>
    <div class="tabel-wrap"><table class="selisih-tabel"><thead><tr><th>Nama</th><th>Hadir</th><th>Telat</th><th>Libur</th><th>Sakit</th><th>Tidak masuk</th><th>Kas kurang</th></tr></thead><tbody>
    ${d.staff.map(s=>`<tr><td>${esc(s.name||"-")}</td><td>${esc(s.hadir??0)} hari</td><td>${esc(s.late)}×</td><td>${esc(s.libur??0)}${(s.libur_lebih||[]).length?` (${esc(s.libur_lebih.length)} lebih)`:""}</td><td>${esc(s.sakit??0)}</td><td>${s.mangkir?esc(s.mangkir):"-"}</td><td>${s.kas_kurang?rp(s.kas_kurang):"-"}</td></tr>`).join("")}</tbody></table></div>
    <p class="small muted">Hanya kamu yang bisa melihat ini (nanti juga manajer/admin bila kamu tetapkan).</p></section>`:"";
  return kepala+ringkas+vCatatanAbsen()+vIsiAbsen(d)+vPengumumanPemilik()+vMinggu()+vRekapLibur()+bonus+(kartu||`<p class="muted">Belum ada staf.</p>`)+atur+rapor+lok}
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
  GJ.sibuk=false;A.render()}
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
    k.ambil>0&&`Sudah diambil: -${rp(k.ambil)} (${tg(c("ambil"))})`,k.ambil>0&&`Sisa: ${rp(k.sisa)}`,`${k.dibayar_at?"Dibayar":"Akan dibayar"}: ${rp(k.bayar)}`,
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
    <p class="small muted">Libur ${esc(k.libur.length)}${k.jatah?` dari ${esc(k.jatah)}`:""} hari${k.libur.length?`: ${k.libur.map(x=>esc(tglPendek(x))).join(", ")}`:""}. Dibulatkan ke ribuan${k.bayar!==k.sisa?` dari ${rp(k.sisa)}`:""}.</p>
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
    <p class="small muted">${blm.length?"Angka sementara, dihitung sampai akhir bulan. ":""}Hanya pemilik yang bisa membuka ini. Tidak otomatis tercatat di Dompet Koi.</p>`:""}</section>`;
  if(!d)return kepala+(GJ.sibuk?A.kerangka(3):"");
  return kepala+(d.kru.length?"":`<section class="card"><p>Belum ada kru untuk bulan ini. Tambahkan dulu di bawah. Kru tidak perlu punya akun Kasir.</p></section>`)+vGajiForm(d)+d.kru.map(k=>vGajiKartu(k,d)).join("")
    +`<section class="card" id="gaji-tambah"><details data-gj-buka="baru"${GJ.buka.baru||!d.kru.length?" open":""}><summary>Tambah kru</summary><div class="gj-data">${vGajiOrang(null,d)}</div></details>
    ${d.berhenti.length?`<details data-gj-buka="henti"${GJ.buka.henti?" open":""}><summary>Sudah tidak bekerja (${d.berhenti.length})</summary>${d.berhenti.map(o=>`<div class="gj-cat"><span>${esc(o.nama)}</span></div>`).join("")}</details>`:""}</section>`}
function bindGaji(){const f=GJ.f,d=GJ.data,semua=(q,fn)=>document.querySelectorAll(q).forEach(b=>b.onclick=()=>fn(b)),kru=id=>d.kru.find(k=>k.orang===id);
  const kerja=async(fn,p,teks,sesudah)=>{if(GJ.sibuk)return;GJ.sibuk=true;A.render();
    try{await A.rpc(fn,p);A.toast(teks);if(sesudah)sesudah()}catch(e){A.toast(A.errMsg(e),"galat");GJ.sibuk=false;A.render();return}await muatGaji()};
  semua("[data-gj-bln]",b=>{GJ.bulan=geserBulan(GJ.bulan,Number(b.dataset.gjBln));GJ.data=null;GJ.f=gjForm(GJ.bulan);GJ.buka={};muatGaji()});
  const bo=$("gj-bonus");if(bo)bo.onclick=async()=>{P.atur.sec="karyawan";if(!KY.data)await muatKaryawan();else A.render();
    const e=document.querySelector("#sdm-atur details");if(e){e.open=true;e.scrollIntoView({block:"start"})}};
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
function vCatatanAbsen(){const c=KY.cat;if(c===undefined)return "";
  const tl=c.telat||[],of=c.offline||[],ip=c.diisi_pemilik||[],bp=c.belum_pulang||[];
  if(!tl.length&&!of.length&&!ip.length&&!bp.length)return `<section class="card" id="catatan-absen"><h3>Catatan absen</h3><p class="small muted">Tidak ada catatan di rentang ini.</p></section>`;
  return `<section class="card" id="catatan-absen"><h3>Catatan absen</h3>
    ${bp.length?`<p class="warn">Belum absen pulang: ${bp.map(x=>`${esc(x.name||"-")} (masuk ${esc(A.waktuHP(x.at))})`).join(", ")}. Isi jam pulangnya di bawah.</p>`:""}
    ${tl.length?`<details><summary>Telat (${tl.length})</summary>${tl.map(x=>baris(`${esc(x.name||"-")} · ${esc(A.waktuHP(x.at))}`,`${esc(x.menit)} mnt`)).join("")}</details>`:""}
    ${of.length?`<details${of.some(x=>x.jam_hp_beda||x.tunda_menit>60)?" open":""}><summary>Absen tanpa sinyal (${of.length})</summary>${of.map(x=>baris(`${esc(x.name||"-")} · ${esc(x.kind)} ${esc(A.waktuHP(x.at))}`,`${x.jam_hp_beda?`<span class="warn">jam HP beda ${esc(Math.abs(x.geser_menit))} mnt</span>`:"jam HP cocok"} · ${x.tunda_menit>60?`<span class="warn">dikirim ${esc(Math.round(x.tunda_menit/60))} jam kemudian, cek</span>`:`dikirim ${esc(x.tunda_menit)} mnt kemudian`}`)).join("")}</details>`:""}
    ${ip.length?`<details><summary>Diisi pemilik (${ip.length})</summary>${ip.map(x=>baris(esc(x.name||"-"),`${esc(x.kind)} ${esc(A.waktuHP(x.at))}`)).join("")}</details>`:""}</section>`}
function vIsiAbsen(d){if(KY.cat===undefined||!d.staff.length)return "";
  const now=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16);
  return `<section class="card" id="isi-absen"><details><summary>Isi absen kru yang lupa</summary>
    <label for="ia-kru">Kru<select id="ia-kru">${d.staff.map(s=>`<option value="${esc(s.user_id)}">${esc(s.name||"-")}</option>`).join("")}</select></label>
    <div class="metode" role="group" aria-label="Jenis absen"><button type="button" data-iajenis="masuk" aria-pressed="${KY.iaJenis==="masuk"}">Masuk</button><button type="button" data-iajenis="pulang" aria-pressed="${KY.iaJenis!=="masuk"}">Pulang</button></div>
    <label for="ia-jam">Jam sebenarnya<input id="ia-jam" type="datetime-local" max="${now}"></label>
    <label for="ia-ket">Keterangan<input id="ia-ket" maxlength="200" autocomplete="off" placeholder="mis. lupa absen, HP mati"></label>
    <p class="small muted">Paling lama 7 hari ke belakang. Tercatat sebagai "diisi pemilik", tanpa selfie.</p>
    <button type="button" class="btn sm" id="ia-simpan">Simpan absen</button></details></section>`}
function vPengumumanPemilik(){const p=KY.pg;if(p===undefined)return "";
  return `<section class="card" id="pengumuman-pemilik"><h3>Pengumuman ke kru</h3>
    ${p?`<p>${esc(p.isi)}</p><p class="small muted">Dikirim ${esc(A.waktuHP(p.at))}. Sudah dibaca: ${(p.baca||[]).length?p.baca.map(x=>esc(x.name||"-")).join(", "):"belum ada"}${(p.belum||[]).length?`. Belum: ${p.belum.map(x=>esc(x)).join(", ")}`:""}.</p>
      <button type="button" class="btn sm ghost" id="pg-cabut">Cabut pengumuman</button>`:`<p class="small muted">Tidak ada pengumuman aktif.</p>`}
    <label for="pg-isi">${p?"Ganti dengan pengumuman baru":"Tulis pengumuman"}<textarea id="pg-isi" maxlength="300" rows="2" placeholder="mis. Besok buka jam 10, bawa seragam baru"></textarea></label>
    <p class="small muted">Muncul sekali di HP kru saat buka toko, kru menekan "Sudah dibaca". Nyalakan dulu di Atur → Laci kas (bagian pengaturan otomatis).</p>
    <button type="button" class="btn sm" id="pg-kirim">Kirim ke kru</button></section>`}
function bindKaryawan(){const ul=()=>{KY.data=null;muatKaryawan()};
  document.querySelectorAll("[data-ke-gaji]").forEach(b=>b.onclick=()=>{P.atur.sec="gaji";GJ.data=null;A.render()});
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
    kerja("pos_pattern_save",{p_user:u,p_days:rows},"Pola jadwal disimpan. Jadwal 4 minggu diperbarui.")});
  const ss=$("sdm-simpan");if(ss)ss.onclick=()=>{const p={},v=k=>$("sdm-"+k).value.trim().replace(/\./g,"").replace(",",".");
    for(const k of ["lembur_rate","telat_menit","min_kru","bonus_t1","bonus_t2","libur_h_biasa","libur_h_ramai","libur_maks","libur_bulan","libur_potong"]){const x=v(k);if(!/^\d+$/.test(x)){A.toast("Isi angka bulat.");return}p[k]=Number(x)}
    for(const k of ["lembur_jam_normal","bonus_p1","bonus_p2"]){const x=v(k);if(!/^\d+(\.\d+)?$/.test(x)){A.toast("Isi angka.");return}p[k]=Number(x)}
    if(p.bonus_t1>=p.bonus_t2){A.toast("Batas 1 harus di bawah batas 2.");return}
    p.bonus_on=$("sdm-bonus_on").checked;p.libur_bulan_sakit=$("sdm-libur_bulan_sakit").checked;p.libur_bawa_sisa=$("sdm-libur_bawa_sisa").checked;p.bonus_mode=$("sdm-bonus_mode").value;kerja("pos_sdm_set",{p},"Setelan SDM disimpan.")};
  const rm=$("rapor-muat");if(rm)rm.onclick=async()=>{try{KY.rapor=await A.rpc("pos_weekly_report",{})}catch(e){A.toast(A.errMsg(e),"galat")}A.render()};
  const ls=$("lok-simpan");if(ls)ls.onclick=()=>{if(!navigator.geolocation){A.toast("HP ini tidak memberi lokasi.");return}ls.disabled=true;
    navigator.geolocation.getCurrentPosition(async p=>{try{await A.rpc("pos_site_set",{p_lat:Math.round(p.coords.latitude*1e5)/1e5,p_lng:Math.round(p.coords.longitude*1e5)/1e5,p_radius:200});A.toast("Lokasi caravan disimpan.")}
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
async function muatWa(){WA.sibuk=true;WA.galat="";A.render();
  try{WA.data=await A.rpc("pos_wa_laporan",{})}catch(e){WA.galat=A.errMsg(e)}WA.sibuk=false;A.render()}
async function simpanWa(p,pesan){WA.sibuk=true;WA.galat="";WA.hasil="";A.render();
  try{WA.data=await A.rpc("pos_wa_atur",{p});WA.hasil=pesan}catch(e){WA.galat=A.errMsg(e)}WA.sibuk=false;A.render()}
function vWaNota(){const d=WA.data;if(!d&&!WA.sibuk&&!WA.galat)setTimeout(muatWa,0);
  const kepala=`<section class="card" id="wa-nota"><h3>Nota otomatis ke WA</h3><p class="small muted">Setelah Lunas, nota dikirim dari nomor WA toko lewat layanan resmi Meta (bayar per pesan). Email pelanggan jadi jalur utama, WA cadangan. Selama mati, kasir diminta menekan tombol "Kirim nota ke WA" (dari HP kasir).</p>
    ${WA.galat?`<p class="err" role="alert">${esc(WA.galat)}</p>`:""}${WA.hasil?`<p class="hasil" role="status"><b>${esc(WA.hasil)}</b></p>`:""}`;
  if(!d)return kepala+(WA.sibuk?A.kerangka(2):"")+`</section>`;
  return kepala+`<div class="baris"><span>Kirim otomatis: <b>${d.aktif?"MENYALA":"MATI"}</b></span><button type="button" class="btn sm${d.aktif?" ghost":""}" id="wa-sakelar" data-aktif="${d.aktif?"0":"1"}"${WA.sibuk?" disabled":""}>${d.aktif?"Matikan":"Nyalakan"}</button></div>
  <label>Batas pesan per hari<input id="wa-hari" type="number" inputmode="numeric" min="1" max="1000" value="${esc(d.batas_harian)}"></label>
  <label>Batas biaya per bulan (Rp)<input id="wa-bulan" type="number" inputmode="numeric" min="0" step="1000" value="${esc(d.batas_bulan)}"></label>
  <button type="button" class="btn sm ghost" id="wa-simpan"${WA.sibuk?" disabled":""}>Simpan batas</button>
  <h3>Bulan ini</h3>${baris("Terkirim",esc(d.terkirim))}${baris("Sampai di HP pelanggan",esc(d.sampai))}${baris("Gagal",esc(d.gagal))}${baris("Menunggu dikirim",esc(d.antre))}
  ${baris("Perkiraan biaya",`${esc(rp(d.biaya))} dari batas ${esc(rp(d.batas_bulan))}`)}
  <p class="small muted">Dihitung ${esc(rp(d.biaya_per_pesan))} per pesan. Tagihan asli ada di Meta Business. Batas tercapai = pengiriman berhenti sampai besok/bulan depan.</p>
  ${d.gagal_terakhir?`<p class="small muted">Gagal terakhir: ${esc(d.gagal_terakhir)}</p>`:""}
  ${d.email?vEmailNota(d.email):""}
  ${d.lewat!=null?`<h3>Nota tanpa email/WA bulan ini: ${esc(d.lewat)}</h3><p class="small muted">Email (atau WA cadangan) wajib di layar Bayar. Tanpa keduanya hanya dengan alasan, tercatat atas nama kasir.</p>
    ${(d.lewat_kasir||[]).map(x=>baris(esc(x.name||"(tanpa nama)"),esc(x.n)+" nota")).join("")}
    ${(d.lewat_terakhir||[]).length?`<details><summary class="small">10 terakhir</summary>${d.lewat_terakhir.map(x=>`<p class="small">${esc(x.no)} · ${esc(x.name||"-")} · ${esc({menolak:"Tidak mau kasih email/WA",tidak_punya:"Tidak punya email & WA",lainnya:"Lainnya",kosong:"Tanpa alasan (aplikasi lama/offline)"}[x.alasan]||x.alasan)}${x.catatan?`: ${esc(x.catatan)}`:""}</p>`).join("")}</details>`:""}`:""}
  <button type="button" class="btn sm ghost" id="wa-muat"${WA.sibuk?" disabled":""}>Muat ulang</button></section>`}
// Tahap 34: nota ke email lewat Gmail khusus nota (±500/hari, batas aman 450). Sakelar mati bawaan sampai sandi aplikasi siap.
function vEmailNota(e){return `<h3>Nota ke email (jalur utama)</h3>
  <div class="baris"><span>Kirim email otomatis: <b>${e.aktif?"MENYALA":"MATI"}</b></span><button type="button" class="btn sm${e.aktif?" ghost":""}" id="email-sakelar" data-aktif="${e.aktif?"0":"1"}"${WA.sibuk?" disabled":""}>${e.aktif?"Matikan":"Nyalakan"}</button></div>
  <label>Batas email per hari<input id="email-hari" type="number" inputmode="numeric" min="1" max="550" value="${esc(e.batas_harian)}"></label>
  <button type="button" class="btn sm ghost" id="email-simpan"${WA.sibuk?" disabled":""}>Simpan batas email</button>
  ${baris("Hari ini",esc(e.hari_ini))}${baris("Terkirim bulan ini",esc(e.terkirim))}${baris("Gagal",esc(e.gagal))}${baris("Menunggu dikirim",esc(e.antre))}
  ${baris("Lewat Resend (cadangan)",esc(e.lewat_resend||0))}<p class="small muted">Dikirim dari Gmail khusus nota (gratis, ±500/hari). Gmail gagal = Resend (bila kuncinya diisi, 100/hari). Kuota penuh = layar kasir meminta kirim lewat WA. Isi lebih dari 450 hanya bila Resend sudah aktif.</p>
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
  <p class="small muted">Mengunduh semua data kasir & Kolam Koi (nota, shift, stok, member) sebagai satu file. Foto tidak ikut. Simpan file ini di Google Drive atau kirim ke WA sendiri, minimal seminggu sekali.</p>
  ${BK.galat?`<p class="err" role="alert">${esc(BK.galat)}</p>`:""}${BK.hasil?`<p class="hasil" role="status"><b>${esc(BK.hasil)}</b></p>`:""}
  <button type="button" class="btn" id="bk-unduh"${BK.sibuk?" disabled":""}>${BK.sibuk?"Menyiapkan...":"Unduh backup sekarang"}</button></section>
  <section class="card" id="foto-lama"><h3>Hapus foto lama</h3>
  <p class="small muted">Foto bukti lebih dari 3 bulan bisa dihapus supaya ruang Supabase gratis cukup. Data nota tetap ada, hanya fotonya hilang. <b>Tidak bisa dibatalkan</b>: unduh backup dulu.</p>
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
async function muatSpot(){try{SPP.data=await A.rpc("pos_spot_list",{})}catch(e){A.toast(A.errMsg(e),"galat")}A.render()}
function vSpotPemilik(){const L=SPP.data;
  return `<section class="card" id="lap-spot"><h3>Hitung stok mendadak</h3><p class="small muted">HP kasir yang memegang shift diminta menghitung 3 bahan acak + foto rak dalam 5 menit (hitungan buta).</p>
  <div class="aksi2"><button type="button" class="btn" id="spot-minta"${SPP.sibuk?" disabled":""}>Minta hitung sekarang</button><button type="button" class="btn ghost" id="foto-minta"${SPP.sibuk?" disabled":""}>Minta foto laci</button></div>
  <button type="button" class="btn ghost" id="spot-lihat">Lihat hasil</button>
  ${L?L.length?L.map(c=>`<div class="spot-hasil"><div class="small"><b>${esc(A.waktuHP(c.requested_at))}</b> · ${c.done_at?`${esc(c.by||"-")} ${esc(A.waktuHP(c.done_at).slice(-5))}`:"belum dijawab"}${c.late?` <span class="lencana merah">terlambat</span>`:""}</div>
    ${(c.results||[]).length?"":`<div class="small">${(c.names||[]).length?"":"Foto laci & caravan"}${c.photo_path?" · foto terkirim":""}</div>`}${(c.results||[]).map(x=>baris(`${esc(x.name)} <span class="small muted">hitung ${esc(x.counted)} / seharusnya ${esc(x.expected)} ${esc(x.unit)}</span>`,`${Number(x.selisih)<0?"−":"+"}${esc(Math.abs(Number(x.selisih)))} ${esc(x.unit)}${x.value?` (${rp(x.value)})`:""}`)).join("")||`<div class="small muted">${esc((c.names||[]).join(", "))}</div>`}</div>`).join(""):`<p class="muted">Belum ada.</p>`:""}</section>`}
// Kedaluwarsa bahan (<= 3 hari) + mode libur toko.
const KD={data:null,muat:false};
async function muatKd(){if(KD.muat)return;KD.muat=true;try{KD.data=await A.rpc("pos_expiry_status",{})}catch(e){KD.data={gagal:true}}KD.muat=false;A.render()}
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
      x.has_recipe?rp(x.untung):"–")).join("")+`<p class="small muted">Untung = (harga − HPP) × porsi terjual, tanpa biaya sewa/gaji. Saran harga = margin 65%.</p>`:`<p class="muted">Belum ada menu aktif.</p>`}</section>`}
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
  const lb=$("libur-simpan");if(lb)lb.onclick=async()=>{const t=$("libur-tgl").value;
    try{await A.rpc("pos_holiday_set",{p_until:t||null});A.toast(t?`Toko libur sampai ${t}.`:"Mode libur dimatikan.");KD.data=null;muatKd()}catch(e){A.toast(A.errMsg(e),"galat")}};const cs=$("cat-simpan");if(cs)cs.onclick=async()=>{cs.disabled=true;
    try{await A.rpc("pos_day_note_save",{p_day:P.lap.data.day,p_note:$("cat-hari").value});A.toast("Catatan disimpan.");P.lap.data.day_note=$("cat-hari").value}
    catch(e){A.toast(A.errMsg(e),"galat")}cs.disabled=false};const um=$("um-muat");if(um)um.onclick=muatUntung;const u=$("rg-unduh");if(u)u.onclick=unduhNota;document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{if(P.lap.mode===b.dataset.mode)return;
    P.lap.mode=b.dataset.mode;ingat();A.render();muatMode()});
  if(P.lap.mode==="rentang")bindRentang();else bindHarian()}

/* ---------- Setujui: pengajuan batal + perangkat menunggu ---------- */
const FOTO_UMUR=4*60*1000; // tautan foto berlaku 300 detik; muat ulang bila lebih tua dari ini
const bukaFoto=async n=>{const f=P.set.foto,e=f[n.nota_id];if(!n.photo_path||(e&&Date.now()-e.at<FOTO_UMUR))return;f[n.nota_id]={at:Date.now(),url:null};let url=false;
  try{const r=await S.sb.storage.from("bukti").createSignedUrl(n.photo_path,300);if(!r.error&&r.data)url=r.data.signedUrl}catch(x){}
  f[n.nota_id]={at:Date.now(),url};segar("setujui")};
async function muatSetuju(){const T=P.set;T.memuat=true;T.galat="";
  try{[T.void,T.tahan,T.dev,T.keluar,T.lembur,T.libur]=await Promise.all([A.rpc("pos_void_pending"),A.rpc("pos_held_list"),A.rpc("pos_devices_list"),A.rpc("pos_cash_expense_pending"),
      A.rpc("pos_overtime_pending"),A.rpc("pos_leave_list")]);T.dev=T.dev.filter(d=>d.status==="pending");
    T.tester=await A.rpc("pos_waste_request_list").catch(()=>[]);
    P.mlm.data=await A.rpc("pos_malam_ini").catch(()=>null);
    if(T.dev.length)await muatCabang();
    T.koreksi=((await A.rpc("pos_absen_koreksi_list").catch(()=>null))||{}).menunggu||[];
    hitungBadge();fotoSemua()}
  catch(e){T.galat=A.errMsg(e)}
  T.memuat=false;segar("setujui");A.renderTab()}
const liburMenunggu=()=>(P.set.libur||[]).filter(l=>l.status==="menunggu");
function hitungBadge(){P.badge=P.set.void.length+P.set.tahan.length+P.set.dev.length+(P.set.keluar||[]).length+(P.set.lembur||[]).length+liburMenunggu().length+(P.set.tester||[]).length+(P.set.koreksi||[]).length}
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
  <p class="small muted">Jadwal ${esc(menitTeks(o.sched_min))} · absen ${esc(menitTeks(o.worked_min))}. Setujui hanya kalau memang diminta (bukan closing molor atau datang sendiri lebih cepat).</p>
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
  <p class="small muted">Dijual saat offline di HP yang sudah dicabut. Kode klaimnya belum bisa dipakai pelanggan.</p>
  ${f?`<img class="foto-nota" src="${esc(f)}" alt="Foto bukti nota ${esc(n.no)}">`:n.photo_path?`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`:""}
  <button type="button" class="btn${yakin?"":" ghost"}" data-lepas="${esc(n.id)}">${yakin?"Yakin lepas tahanan? Ketuk lagi":"Lepas tahanan"}</button></section>`}
async function lepasTahan(id){const T=P.set,n=T.tahan.find(x=>x.id===id);if(!n)return;
  try{await A.rpc("pos_hold_release",{p_nota:id});
    T.hasil.unshift({teks:`Tahanan nota ${n.no} dilepas. Kode klaimnya sudah bisa dipakai.`});
    T.hasil=T.hasil.slice(0,5);T.yakin=null;P.lap.data=null;await muatSetuju()}
  catch(e){T.galat=A.errMsg(e);T.yakin=null;A.render()}}
function vVoid(n){const T=P.set,k="v"+n.id,f=(T.foto[n.nota_id]||{}).url;
  const yakin=T.yakin&&T.yakin.k===k?T.yakin.setuju:null;
  return `<section class="card kartu-void" data-nota="${esc(n.no)}"><div class="head"><h3>Nota ${esc(n.no)}</h3><b>${rp(n.total)}</b></div>
  <p class="small muted">${esc(n.cashier||"Kasir")} · ${esc(A.waktuHP(n.client_at))} · ${esc(n.method)}</p>
  ${(n.lines||[]).map(l=>baris(`${esc(l.qty)}× ${esc(l.item)} ${esc(l.variant)}${l.free?" (gratis)":""}`,rp(l.price*l.qty))).join("")}
  <p><b>Alasan:</b> ${esc(n.reason)}</p>
  ${n.claimed?`<p class="warn">Kode klaim sudah dipakai member${n.pulls?` (${esc(n.pulls)} kartu ditarik)`:""}. Menyetujui akan menarik kartunya kembali.</p>`:""}
  ${f?`<img class="foto-nota" src="${esc(f)}" alt="Foto bukti nota ${esc(n.no)}">`:n.photo_path?`<p class="small muted">${f===false?"Foto tidak bisa dimuat.":"Memuat foto..."}</p>`:""}
  <div class="aksi2"><button type="button" class="btn${yakin===true?"":" ghost"}" data-void="${esc(n.id)}" data-setuju="1">${yakin===true?"Yakin setujui batal? Ketuk lagi":"Setujui"}</button>
  <button type="button" class="btn${yakin===false?" lunas":" ghost"}" data-void="${esc(n.id)}" data-setuju="0">${yakin===false?"Yakin tolak? Ketuk lagi":"Tolak"}</button></div></section>`}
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
  <p class="small muted">Lembur dibayar menurut absen pulang, paling lama sampai jam yang kamu pilih. Jadwal asli tidak berubah.</p>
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
  return `<section class="card"><div class="head"><h2>Setujui</h2><button type="button" class="btn sm ghost" id="set-muat"${T.memuat?" disabled":""}>Muat ulang</button></div><p class="small muted bantu">Hal yang menunggu keputusanmu: batal nota, pengeluaran kasir, lembur, libur, HP baru. Angka merah di tab = jumlah yang menunggu.</p>
  ${T.galat?`<p class="err" role="alert">${esc(T.galat)}</p>`:""}</section>
  ${vMalam()}
  ${T.hasil.map(h=>`<section class="card hasil" role="status"><p><b>${esc(h.teks)}</b></p>${h.hilang&&h.hilang.length?`<p class="warn" id="kartu-hilang">Kartu sudah tidak ada di inventori member: ${esc(h.hilang.join(", "))}. Periksa manual.</p>`:""}</section>`).join("")}
  <h3>Pengajuan batal (${T.void.length})</h3>${T.void.length?T.void.map(vVoid).join(""):(T.memuat?A.kerangka(2):`<p class="muted">Tidak ada pengajuan.</p>`)}
  ${T.tahan.length?`<h3>Nota ditahan (${T.tahan.length})</h3>${T.tahan.map(vTahan).join("")}`:""}
  ${(T.keluar||[]).length?`<h3>Pengeluaran kasir (${T.keluar.length})</h3>${T.keluar.map(vKeluarKasir).join("")}`:""}
  ${(T.lembur||[]).length?`<h3>Jam di luar jadwal (${T.lembur.length})</h3>${T.lembur.map(vLembur).join("")}`:""}
  ${(T.tester||[]).length?`<h3>Tester di atas batas (${T.tester.length})</h3>${T.tester.map(vTester).join("")}`:""}
  ${(T.koreksi||[]).length?`<h3>Koreksi absen (${T.koreksi.length})</h3>${T.koreksi.map(vKoreksi).join("")}`:""}
  ${liburMenunggu().length?`<h3>Pengajuan libur (${liburMenunggu().length})</h3>${liburMenunggu().map(vLibur).join("")}`:""}
  <h3>Perangkat menunggu (${T.dev.length})</h3>${T.dev.length?hpDulu(T.dev).map(d=>vDev(d,`<div class="dev-aksi"><button type="button" class="btn sm" data-dev="${esc(d.id)}" data-setuju="1" aria-label="Setujui perangkat ${esc(d.label||devKode(d.id))}">Setujui</button>
    ${banyakCabang()?`<label class="small pilih-cabang">untuk cabang ${pilihCabang("sc-"+d.id,SC[d.id]||1,"Cabang untuk "+(d.label||devKode(d.id)))}</label>`:""}<button type="button" class="btn sm ghost" data-dev="${esc(d.id)}" data-setuju="0" aria-label="Tolak perangkat ${esc(d.label||devKode(d.id))}">Tolak</button></div>`)).join(""):(T.memuat?A.kerangka(1):`<p class="muted">Tidak ada perangkat menunggu.</p>`)}`}
async function putusVoid(id,setuju){const T=P.set,n=T.void.find(x=>String(x.id)===String(id));if(!n)return;
  try{const r=await A.rpc("pos_void_decide",{p_req:Number(id),p_approve:setuju});
    T.hasil.unshift({teks:r.approved?`Nota ${n.no} dibatalkan.`:`Pengajuan batal nota ${n.no} ditolak.`,hilang:r.cards_missing||[]});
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
function bindSetuju(){const m=$("set-muat");if(m)m.onclick=()=>muatSetuju();bindCabangPilih();bindMalam();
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
const SEKSI=[["menu","Menu"],["metode","Metode bayar"],["diskon","Diskon"],["laci","Laci kas"],["cabang","Cabang"],["perangkat","Perangkat"],["staf","Staf"],["karyawan","Karyawan"],["gaji","Gaji"],["printer","Printer"],["wa","Nota WA & email"],["backup","Backup"]];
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
  return `<section class="card" id="opsi-atur"><h3>Pilihan pesanan</h3><p class="small muted">Muncul saat kasir memilih menu yang "Pakai pilihan". Grup bertanda "satu saja" hanya boleh dipilih satu (mis. Gula).</p>
  ${os.length?os.map(o=>`<div class="baris-atur"><span class="nama">${esc(o.grp)}: ${esc(o.name)}${o.single?"":` <span class="small muted">(boleh banyak)</span>`}${o.ingredient?` <span class="small muted">· ${esc(o.ingredient)} ${esc(o.ingredient_qty)}</span>`:""}${lencanaOff(o.active)}</span>
    <input id="oh-${esc(o.id)}" inputmode="numeric" autocomplete="off" value="${esc(o.price)}" aria-label="Harga tambahan ${esc(o.name)}">
    <button type="button" class="btn sm" data-opsi-harga="${esc(o.id)}" aria-label="Simpan harga ${esc(o.name)}">Simpan</button>
    ${toggle("data-opsi-aktif",o.id,o.active)}</div>`).join(""):`<p class="muted">Belum ada pilihan.</p>`}
  <label for="op-grp">Grup<input id="op-grp" autocomplete="off" placeholder="mis. Gula, Es, Extra, Topping"></label>
  <label for="op-nama">Nama pilihan<input id="op-nama" autocomplete="off" placeholder="mis. Extra shot"></label>
  <label for="op-harga">Harga tambahan (Rp)<input id="op-harga" inputmode="numeric" autocomplete="off" value="0"></label>
  <label class="cek"><input type="checkbox" id="op-satu" checked> Satu saja per grup</label>
  <button type="button" class="btn" id="op-tambah">Tambah pilihan</button></section>`}
// Harga yang berubah lebih dari 30% ditanya dulu: 28000 salah ketik jadi 2800 tidak langsung dipakai jualan.
const hargaJauh=(lama,baru)=>lama>0&&Math.abs(baru-lama)>lama*.3;
const tanyaHarga=v=>{const y=P.atur.yakin;return y&&y.harga===String(v.id)?y:null};
const vTanyaHarga=(i,v)=>{const y=tanyaHarga(v);return y?`<div class="tebak" id="tanya-harga" role="alert"><p>${esc(i.name)} ${esc(v.name)}: ganti dari <b>${rp(v.price)}</b> jadi <b>${rp(y.baru)}</b>?</p><div class="cepat"><button type="button" data-ganti-harga="ya">Ya, ganti</button><button type="button" data-ganti-harga="tidak">Tidak jadi</button></div></div>`:""};
const cocokCari=n=>n.toLowerCase().includes((P.atur.cari||"").trim().toLowerCase());
function saringMenu(){let ada=false;document.querySelectorAll("[data-nama-menu]").forEach(e=>{e.hidden=!cocokCari(e.dataset.namaMenu);ada=ada||!e.hidden});$("cari-kosong").hidden=ada}
function vMenuAtur(c){return (c.items.length>6?`<section class="card"><input id="cari-atur" type="search" autocomplete="off" placeholder="Cari menu..." aria-label="Cari menu untuk diubah" value="${esc(P.atur.cari||"")}"><p class="muted" id="cari-kosong" role="status"${c.items.some(i=>cocokCari(i.name))?" hidden":""}>Menu tidak ditemukan.</p></section>`:"")
  +c.items.map(i=>`<section class="card" data-nama-menu="${esc(i.name)}"${c.items.length>6&&!cocokCari(i.name)?" hidden":""}><div class="head"><h3>${esc(i.name)}${lencanaOff(i.active)}</h3>${toggle("data-item",i.id,i.active)}</div>
  ${i.category?`<p class="small muted">${esc(i.category)}</p>`:""}
  ${"description" in i?`<label for="ds-${esc(i.id)}" class="small">Deskripsi di menu online <span class="muted">(kosongkan bila tidak perlu)</span></label>
  <div class="baris-atur"><input id="ds-${esc(i.id)}" maxlength="120" autocomplete="off" value="${esc(i.description||"")}" placeholder="mis. Teh susu kental, dikocok berbusa">
    <button type="button" class="btn sm" data-deskripsi="${esc(i.id)}" aria-label="Simpan deskripsi ${esc(i.name)}">Simpan</button></div>`:""}
  <div class="baris"><span class="small">Pilihan pesanan: <b>${i.has_options?"dipakai":"tidak"}</b></span><button type="button" class="btn sm ghost" data-item-opsi="${esc(i.id)}" data-pakai="${i.has_options?"0":"1"}">${i.has_options?"Jangan pakai":"Pakai pilihan"}</button></div>
  ${i.variants.map(v=>`<div class="baris-atur var"><span class="nama">${esc(v.name)}${lencanaOff(v.active)}</span>
    <input id="hrg-${esc(v.id)}" inputmode="numeric" autocomplete="off" value="${esc((tanyaHarga(v)||{baru:v.price}).baru)}" aria-label="Harga ${esc(i.name)} ${esc(v.name)}">
    <button type="button" class="btn sm" data-harga="${esc(v.id)}" aria-label="Simpan harga ${esc(i.name)} ${esc(v.name)}">Simpan</button>
    ${toggle("data-var",v.id,v.active)}</div>${vTanyaHarga(i,v)}`).join("")||`<p class="small muted">Belum ada ukuran.</p>`}
  <div class="baris-atur"><input id="vn-${esc(i.id)}" autocomplete="off" placeholder="Ukuran baru" aria-label="Nama ukuran baru ${esc(i.name)}">
    <input id="vh-${esc(i.id)}" inputmode="numeric" autocomplete="off" placeholder="Harga" aria-label="Harga ukuran baru ${esc(i.name)}">
    <button type="button" class="btn sm ghost" data-tambah-var="${esc(i.id)}" aria-label="Tambah ukuran ${esc(i.name)}">Tambah</button></div></section>`).join("")
  +`<section class="card" id="qr-menu"><h3>QR menu untuk meja</h3><p class="small muted">Cetak dan tempel di meja: pelanggan melihat menu & harga terbaru.</p>
  <div class="qr">${KasirKode.qrSvg(new URL("../menu/",location.href).href)}</div><p class="small tengah-teks"><a href="../menu/" target="_blank" rel="noopener">${esc(new URL("../menu/",location.href).href)}</a></p></section>`
  +`<section class="card"><h3>Menu baru</h3><label for="im-nama">Nama menu<input id="im-nama" autocomplete="off"></label>
  <label for="im-kat">Kategori<input id="im-kat" autocomplete="off" placeholder="mis. Minuman"></label>
  <button type="button" class="btn" id="im-tambah">Tambah menu</button></section>`+vOpsiAtur(c)}
const jenisMetode=k=>({tunai:"Tunai",qris:"QRIS",transfer:"Transfer"}[k]||k);
function vMetodeAtur(c){return `<section class="card"><h3>Metode bayar</h3>${c.methods.map(m=>`<div class="baris"><span>${esc(m.name)} <span class="small muted">(${esc(jenisMetode(m.kind))})</span>${lencanaOff(m.active)}</span>${toggle("data-metode",m.id,m.active)}</div>`).join("")}</section>
  <section class="card"><h3>Metode baru</h3><label for="mt-nama">Nama<input id="mt-nama" autocomplete="off"></label>
  <label for="mt-jenis">Jenis<select id="mt-jenis"><option value="tunai">Tunai</option><option value="qris">QRIS</option><option value="transfer">Transfer</option></select></label>
  <button type="button" class="btn" id="mt-tambah">Tambah metode</button></section>`}
const teksDiskon=d=>d.kind==="persen"?esc(d.value)+"%":rp(d.value);
function vDiskonAtur(c){return `<section class="card"><h3>Diskon</h3>${c.discounts.length?c.discounts.map(d=>`<div class="baris"><span>${esc(d.name)} <span class="small muted">(${teksDiskon(d)}${d.hour_from!=null&&d.hour_to!=null?` · jam ${esc(d.hour_from)}.00-${esc(d.hour_to)}.00`:""})</span>${lencanaOff(d.active)}</span>${toggle("data-diskon",d.id,d.active)}</div>`).join(""):`<p class="muted">Belum ada diskon.</p>`}</section>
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
  return `<section class="card"><h3>Perangkat</h3><p class="small muted">Mode uji: HP itu membuat nota latihan (UJI) selama 2 jam. Nota UJI tidak masuk omzet, kas, stok, atau kartu.</p>${G.devs.length?hpDulu(G.devs).map(d=>{const yakin=G.yakin===d.id,nama=esc(d.label||devKode(d.id));
    return vDev(d,`<div class="qty"><span class="lencana ${d.status==="approved"?"":"kuning"}">${esc(statusDev[d.status]||d.status)}</span>${d.status==="approved"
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
async function muatLogin(){try{LG.data=await A.rpc("pos_login_log",{})}catch(e){LG.galat=A.errMsg(e)}A.render()}
const vLogin=()=>`<section class="card" id="log-masuk"><h3>Riwayat masuk (14 hari)</h3>${LG.galat?`<p class="err">${esc(LG.galat)}</p>`:""}
  ${!LG.data?`<button type="button" class="btn sm ghost" id="lg-muat">Lihat</button>`:LG.data.length?LG.data.map(x=>baris(`${esc(x.name||"-")}<div class="small muted">${esc(x.device)}</div>`,esc(A.waktuHP(x.at)))).join(""):`<p class="muted">Belum ada.</p>`}</section>`;
/* Staf (Tahap 14): yang perlu dibereskan, undang karyawan baru dengan kode 8 angka, keluarkan karyawan.
   Butuh fungsi pos_security_status dkk; bila database belum punya, layar lama ditampilkan. */
const SF0=()=>({data:null,galat:"",lama:false,kode:null,yakin:null,sibuk:false});
let SF=SF0();
async function muatStaf(){SF.sibuk=true;SF.galat="";A.render();
  try{SF.data=await A.rpc("pos_security_status",{});SF.lama=false}
  catch(e){const m=String((e&&(e.message||e.code))||e);
    if(/pos_security_status|schema cache|PGRST202|does not exist/i.test(m))SF.lama=true;else SF.galat=A.errMsg(e)}
  SF.sibuk=false;A.render()}
const KURANG={jam_buka:"Jam buka toko belum diisi (Atur → Laci kas). Tanpa ini nota di luar jam buka tidak ditandai.",
  lokasi:"Lokasi caravan belum disimpan (Atur → Karyawan). Tanpa ini absen dari tempat lain tidak ketahuan.",
  batas_laci:"Batas uang di laci belum diisi (Atur → Laci kas).",target:"Target omzet belum diisi (Atur → Laci kas)."};
function masalahKeamanan(d){const m=[];
  if(!d.kasir_count)m.push("Belum ada akun kasir. Karyawan jangan memakai akun pemilik: buat kode undangan di bawah, satu kode untuk satu karyawan.");
  if(d.owner_open_shift)m.push("Ada shift terbuka atas nama pemilik. Kalau yang berjualan karyawan, tutup shift itu dan minta dia masuk dengan akunnya sendiri.");
  if(d.owner_notas_7d>0)m.push(`${d.owner_notas_7d} nota dalam 7 hari terakhir dijual dengan akun pemilik, jadi tidak ketahuan siapa kasirnya.`);
  for(const x of d.staff||[])if(x.role==="kasir"&&!x.phone)m.push(`${x.name||"Kasir"} belum punya nomor HP. Isi di Admin Kolam Koi → Staf, supaya dia tidak bisa mengambil kartu koi dari nota buatannya sendiri.`);
  if(d.old_open_shift)m.push("Ada shift yang terbuka lebih dari 18 jam. Tutup dari Atur → Laci kas → Tutup paksa.");
  for(const s of d.staff||[])if(s.role==="pemilik"&&!s.mfa)m.push(`${s.name||"Pemilik"} belum memasang verifikasi 2 langkah.`);
  for(const k of d.missing||[])if(KURANG[k])m.push(KURANG[k]);
  return m}
function vStafAtur(){const u=(CFG.kolamUrl||"")+"admin/";
  const admin=`<section class="card"><h3>Admin Kolam Koi</h3><p class="small muted">Mengubah nama, nomor HP, atau menambah pemilik lain dilakukan di sana.</p>
  ${CFG.kolamUrl?`<a class="btn sm ghost" id="staf-link" href="${esc(u)}" target="_blank" rel="noopener">Buka Admin Kolam Koi</a>`:`<p class="small muted">Alamat Kolam Koi belum diatur.</p>`}</section>`;
  if(SF.lama)return `<section class="card"><h3>Staf</h3><p class="muted">Menambah atau mengubah kasir dilakukan di Admin Kolam Koi.</p>
    <p class="small muted">Undang dan keluarkan karyawan dari sini aktif setelah SQL Kasir Koi terbaru dijalankan.</p></section>`+admin+vLogin();
  const d=SF.data;if(!d){if(!SF.sibuk&&!SF.galat)setTimeout(muatStaf,0);
    return `<section class="card"><h3>Staf</h3>${SF.galat?`<p class="err" role="alert">${esc(SF.galat)}</p>`:A.kerangka(2)}</section>`+admin}
  const m=masalahKeamanan(d);
  const aman=`<section class="card" id="staf-aman"><h3>Keamanan</h3>${m.length?`<p class="err" role="alert">${m.length} hal perlu dibereskan:</p><ol class="small">${m.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>`
    :`<p>Tidak ada yang perlu dibereskan. ${esc(d.kasir_count)} kasir, ${esc(d.devices)} HP disetujui.</p>`}</section>`;
  const K=SF.kode,alamat=location.origin+location.pathname;
  const undang=`<section class="card" id="staf-undang"><h3>Karyawan baru</h3>
    <p class="small muted">Buat kode, kirim ke karyawan. Dia membuka Kasir, pilih "Karyawan baru", lalu mengisi nama, nomor HP, email, kata sandi, dan kode ini. Kode berlaku 24 jam dan hanya untuk satu orang. <a href="sop.html" target="_blank" rel="noopener">SOP kasir siap cetak</a>.</p>
    ${K?`<p class="kode" id="staf-kode" style="font-size:28px;letter-spacing:.12em">${esc(K.code.slice(0,4))} ${esc(K.code.slice(4))}</p>
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Kode undangan Kasir Tjap Dua Koi${K.name?" untuk "+K.name:""}: ${K.code}\nBuka ${alamat} lalu pilih "Karyawan baru". Isi nama, nomor HP, email, kata sandi, dan kode ini. Berlaku 24 jam.
SOP kasir: ${new URL("sop.html",location.href).href}`)}">Kirim kode lewat WhatsApp</a>`
    :`<div class="baris-atur"><input id="staf-nama" maxlength="60" autocomplete="off" placeholder="Nama karyawan" aria-label="Nama karyawan baru">
      <button type="button" class="btn sm" id="staf-buat">Buat kode undangan</button></div>`}
    ${(d.invites||[]).length?`<p class="small muted">Kode yang belum dipakai: ${d.invites.map(i=>`${esc(i.name||"tanpa nama")} (sampai ${esc(A.waktuHP(i.expires_at))})`).join(", ")}</p>`:""}</section>`;
  const orang=(d.staff||[]).map(s=>{const y=SF.yakin===s.user_id;
    return `<div class="spot-hasil" data-orang="${esc(s.user_id)}"><b>${esc(s.name||"-")}</b> <span class="lencana ${s.role==="pemilik"?"":"abu"}">${s.role==="pemilik"?"Pemilik":"Kasir"}</span>${s.me?" (kamu)":""}
      ${baris("Nomor HP",s.phone?esc(s.phone):"belum diisi")}${baris("Terakhir masuk",s.last_seen?esc(A.waktuHP(s.last_seen)):"belum pernah")}${s.open_shift?baris("Shift","sedang terbuka"):""}${vCabangKru(s)}
      ${s.role==="kasir"?(y?`<label class="small" for="kel-alasan">Alasan<input id="kel-alasan" maxlength="150" autocomplete="off" placeholder="mis. berhenti kerja"></label>
        <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="kel-hp" checked style="width:auto"> Blokir juga HP yang dia daftarkan (HP pribadi)</label>
        <div class="aksi2"><button type="button" class="btn" data-keluarkan="${esc(s.user_id)}">Ya, keluarkan ${esc(s.name||"")}</button><button type="button" class="btn ghost" id="kel-batal">Batal</button></div>
        <p class="small muted">Aksesnya langsung mati dan shiftnya ditutup paksa. Nota dan laporannya tetap tersimpan.</p>`
        :`<button type="button" class="btn sm ghost" data-kel-tanya="${esc(s.user_id)}">Keluarkan</button>`):""}</div>`}).join("");
  return aman+undang+`<section class="card" id="staf-daftar"><div class="head"><h3>Staf (${(d.staff||[]).length})</h3><button type="button" class="btn sm ghost" id="staf-muat">Muat ulang</button></div>
    ${SF.galat?`<p class="err" role="alert">${esc(SF.galat)}</p>`:""}${orang||`<p class="muted">Belum ada staf.</p>`}</section>`+admin+vLogin()}
function bindStaf(){const t=(i,fn)=>{const b=$(i);if(b)b.onclick=fn};
  t("staf-muat",()=>{SF.kode=null;SF.yakin=null;muatStaf()});
  t("staf-buat",async()=>{if(SF.sibuk)return;SF.sibuk=true;SF.galat="";const nama=$("staf-nama").value.trim();
    try{SF.kode=await A.rpc("pos_staff_invite_create",{p_name:nama});SF.data=await A.rpc("pos_security_status",{})}
    catch(e){const m=A.errMsg(e);SF.galat=m==="Khusus pemilik"?"Masukkan kode autentikator dulu (verifikasi 2 langkah), lalu ulangi.":m;A.toast(SF.galat)}
    SF.sibuk=false;A.render()});
  document.querySelectorAll("[data-kel-tanya]").forEach(b=>b.onclick=()=>{SF.yakin=b.dataset.kelTanya;A.render()});
  t("kel-batal",()=>{SF.yakin=null;A.render()});
  document.querySelectorAll("[data-keluarkan]").forEach(b=>b.onclick=async()=>{if(SF.sibuk)return;SF.sibuk=true;b.disabled=true;SF.galat="";
    try{const r=await A.rpc("pos_staff_remove",{p_user:b.dataset.keluarkan,p_reason:$("kel-alasan").value,p_block_devices:$("kel-hp").checked});
      A.toast(`${r.name||"Karyawan"} dikeluarkan.${r.shifts?" Shiftnya ditutup paksa.":""}${r.devices?` ${r.devices} HP diblokir.`:""}`);SF.yakin=null;SF.data=await A.rpc("pos_security_status",{})}
    catch(e){const m=A.errMsg(e);SF.galat=m==="Khusus pemilik"?"Masukkan kode autentikator dulu (verifikasi 2 langkah), lalu ulangi.":m;A.toast(SF.galat)}
    SF.sibuk=false;A.render()})}
/* Atur → Cabang (banyak cabang C1, RANCANGAN/koi/banyak-cabang/KONTRAK.md). Hanya memakai fungsi C1:
   pos_cabang_list, pos_cabang_save, pos_device_cabang_set, pos_staff_cabang_set (semua pemilik 2 langkah).
   Selama cabang hanya satu, pilihan cabang di Perangkat, Setujui, dan Staf tidak tampil. Saringan sebenarnya di database. */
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
  if(!(c.staf||[]).length)m.push("Belum ada kru yang dicentang untuk cabang ini. Centang di Atur → Staf.");
  const b=kruBelum();
  if(aktif>=1&&b&&b.length)m.push(`Begitu dua cabang buka, kru yang belum dicentang ditolak di semua cabang: ${b.map(s=>s.name||"tanpa nama").join(", ")}. Centang dulu di Atur → Staf.`);
  if(aktif>=1&&!b)m.push("Daftar kru belum termuat. Buka Atur → Staf sekali untuk memeriksa kru yang belum dicentang.");
  return m}
function vFormCabang(c){const baru=!c;c=c||{};const k=baru?"cb-baru":"cb-"+c.id;const kodeKunci=!baru&&c.aktif;
  return `<div class="form-cabang" id="${k}">
  <label for="${k}-nama">Nama cabang<input id="${k}-nama" maxlength="60" autocomplete="off" value="${esc(c.nama||"")}" placeholder="mis. Caravan Citra Niaga"></label>
  <label for="${k}-kode">Kode (1 sampai 3 huruf atau angka)<input id="${k}-kode" maxlength="3" autocomplete="off" autocapitalize="characters" value="${esc(c.kode||"")}"${kodeKunci?" readonly":""} placeholder="mis. K2"></label>
  <p class="small muted">${kodeKunci?"Kode cabang yang sedang buka dikunci, karena jadi awalan nomor nota.":"Kode jadi awalan nomor nota cabang ini. Setelah cabang mulai berjualan, jangan diganti lagi."}</p>
  <label for="${k}-cetak">Nama di cetakan booth dan nota <span class="muted">(boleh kosong)</span><input id="${k}-cetak" maxlength="80" autocomplete="off" value="${esc(c.nama_cetak||"")}" placeholder="mis. Caravan · Mahakam Lampion Garden"></label>
  <label for="${k}-alamat">Alamat <span class="muted">(tampil di beranda dan peta)</span><input id="${k}-alamat" maxlength="200" autocomplete="off" value="${esc(c.alamat||"")}"></label>
  ${!c.alamat||c.jam_buka==null||c.jam_tutup==null?`<p class="small warn">Isi alamat dan jam buka. Kalau kosong, beranda hanya menampilkan nama cabang dan peta mencari dari nama saja.</p>`:""}
  <div class="aksi2"><label for="${k}-buka">Jam buka<input id="${k}-buka" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(c.jam_buka??"")}" placeholder="mis. 15"></label>
  <label for="${k}-tutup">Jam tutup<input id="${k}-tutup" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(c.jam_tutup??"")}" placeholder="mis. 23"></label></div>
  <fieldset class="titik"><legend>Titik lokasi untuk absen kru <span class="muted">(boleh nanti)</span></legend>
  <div class="aksi2"><label for="${k}-lat">Lintang<input id="${k}-lat" inputmode="decimal" autocomplete="off" value="${esc(c.lat??"")}"></label>
  <label for="${k}-lng">Bujur<input id="${k}-lng" inputmode="decimal" autocomplete="off" value="${esc(c.lng??"")}"></label></div>
  <label for="${k}-rad">Jarak boleh absen (meter)<input id="${k}-rad" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(c.radius_m??"")}" placeholder="mis. 100"></label>
  <button type="button" class="btn sm ghost" data-cb-lokasi="${esc(k)}">Pakai lokasi HP ini</button></fieldset>
  <div class="aksi2"><button type="button" class="btn" data-cb-simpan="${baru?"":esc(c.id)}"${CB.sibuk?" disabled":""}>${baru?"Buat cabang (masih tutup)":"Simpan"}</button><button type="button" class="btn ghost" data-cb-batal="1">Batal</button></div></div>`}
function vCabangAtur(){const G=P.atur,L=G.cab;
  if(L==null)return `<section class="card"><h3>Cabang</h3>${G.memuat?A.kerangka(2):`<p class="muted">Pengaturan cabang belum bisa dibuka. Pastikan verifikasi 2 langkah sudah dimasukkan, lalu tekan Muat ulang.</p>`}</section>`;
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
  return `<section class="card"><h3>Cabang</h3><p class="small muted">Toko sekarang adalah cabang pertama. Selama hanya satu cabang yang buka, layar kasir dan halaman pelanggan tidak berubah. Cabang baru dibuat dalam keadaan tutup: siapkan HP dan kru dulu, baru buka. Cabang tidak bisa dihapus, hanya ditutup, supaya riwayatnya aman.</p>
    ${CB.galat?`<p class="err" role="alert">${esc(CB.galat)}</p>`:""}</section>${kartu}
    <section class="card" id="cabang-baru"><h3>Cabang baru</h3>${CB.ubah==="baru"?vFormCabang(null):`<p class="small muted">Urutannya: buat cabang, pindahkan HP-nya di Perangkat, centang kru di Staf, lalu buka.</p><button type="button" class="btn" data-cb-ubah="baru">Tambah cabang</button>`}</section>`}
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
// Pilihan cabang per HP (Atur → Perangkat) dan per kru (Atur → Staf); hanya tampil kalau cabang lebih dari satu.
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
function vAtur(){const G=P.atur,c=G.cat;
  const tabs=`<div class="metode seksi" role="group" aria-label="Bagian pengaturan">${SEKSI.map(s=>`<button type="button" data-seksi="${s[0]}" aria-pressed="${G.sec===s[0]}">${s[1]}</button>`).join("")}</div>`;
  const laci=S.me.shift?`<div class="aksi2"><button type="button" class="btn ghost" id="ke-kas">Kas shift saya</button><button type="button" class="btn ghost" id="ke-nota">Nota shift ini</button></div>`:"";
  const kepala=`<section class="card"><div class="head"><h2>Atur</h2><button type="button" class="btn sm ghost" id="atur-muat"${G.memuat?" disabled":""}>Muat ulang</button></div><p class="small muted bantu">Pengaturan toko. Pilih bagian yang mau diubah.</p>${tabs}${laci}
    ${G.galat?`<p class="err" role="alert">${esc(G.galat)}</p>`:""}</section>`;
  if(G.sec==="laci")return kepala+vLaci();
  if(G.sec==="backup")return kepala+vBackup();
  if(G.sec==="wa")return kepala+vWaNota();
  if(G.sec==="printer")return kepala+`<section class="card"><h2>Printer nota</h2>${A.vAturCetak()}</section>`;
  if(G.sec==="karyawan")return kepala+vKaryawan();
  if(G.sec==="gaji")return kepala+vGaji();
  if(G.sec==="cabang")return kepala+vCabangAtur();
  if(!c)return kepala+(G.memuat?A.kerangka(4):"");
  return kepala+({menu:vMenuAtur,metode:vMetodeAtur,diskon:vDiskonAtur,perangkat:vPerangkatAtur,staf:vStafAtur}[G.sec])(c)}
function bindAtur(){const G=P.atur;
  const klik=(sel,fn)=>document.querySelectorAll(sel).forEach(b=>b.onclick=()=>fn(b));
  const id=$;const tekan=(i,fn)=>{const b=id(i);if(b)b.onclick=fn};
  tekan("atur-muat",()=>{if(G.sec==="laci")muatKas();else muatAtur()});
  if(G.sec==="laci")bindLaci();
  if(G.sec==="printer")A.bindAturCetak();
  if(G.sec==="karyawan")bindKaryawan();
  if(G.sec==="gaji")bindGaji();
  if(G.sec==="staf")bindStaf();
  if(G.sec==="cabang")bindCabang();
  bindCabangPilih();
  if(G.sec==="wa")bindWaNota();
  const lg=$("lg-muat");if(lg)lg.onclick=muatLogin;
  if(G.sec==="backup"){const b=$("bk-unduh");if(b)b.onclick=unduhBackup;const c=$("fl-cek");if(c)c.onclick=cekFotoLama;
    const h=$("fl-hapus");if(h)h.onclick=()=>{if(!BK.yakin){BK.yakin=true;A.render();return}hapusFotoLama()}}
  tekan("ke-kas",()=>A.pindahTab("kas"));tekan("ke-nota",()=>A.pindahTab("nota"));
  klik("[data-seksi]",b=>{G.sec=b.dataset.seksi;G.yakin=null;if(G.sec==="gaji")GJ.data=null;A.render();if(G.sec==="laci")muatKas()});
  klik("[data-item]",b=>simpan("pos_item_save",{id:Number(b.dataset.item),active:b.dataset.aktif==="1"}));
  klik("[data-deskripsi]",b=>simpan("pos_item_save",{id:Number(b.dataset.deskripsi),description:nilai("ds-"+b.dataset.deskripsi)},"Deskripsi disimpan."));
  klik("[data-item-opsi]",b=>simpan("pos_item_save",{id:Number(b.dataset.itemOpsi),has_options:b.dataset.pakai==="1"}));
  klik("[data-opsi-aktif]",b=>simpan("pos_option_save",{id:Number(b.dataset.opsiAktif),active:b.dataset.aktif==="1"}));
  klik("[data-opsi-harga]",b=>{const v=digit(nilai("oh-"+b.dataset.opsiHarga));if(v===""){G.galat="Isi harga tambahan (0 boleh).";A.render();return}
    simpan("pos_option_save",{id:Number(b.dataset.opsiHarga),price:Number(v)},"Harga pilihan disimpan.")});
  tekan("op-tambah",()=>{const g=nilai("op-grp"),n=nilai("op-nama"),v=digit(nilai("op-harga"))||"0";
    if(!g||!n){G.galat="Isi grup dan nama pilihan.";A.render();return}
    simpan("pos_option_save",{grp:g,name:n,price:Number(v),single:!!($("op-satu")&&$("op-satu").checked)},"Pilihan ditambah.")});
  klik("[data-var]",b=>simpan("pos_variant_save",{id:Number(b.dataset.var),active:b.dataset.aktif==="1"}));
  klik("[data-metode]",b=>simpan("pos_method_save",{id:Number(b.dataset.metode),active:b.dataset.aktif==="1"}));
  klik("[data-diskon]",b=>simpan("pos_discount_save",{id:Number(b.dataset.diskon),active:b.dataset.aktif==="1"}));
  klik("[data-harga]",b=>{const v=nilai("hrg-"+b.dataset.harga);if(v===""||digit(v)===""){G.galat="Harga harus berupa angka.";A.render();return}
    const id=b.dataset.harga,baru=Number(digit(v)),lama=G.cat.items.flatMap(i=>i.variants).find(x=>String(x.id)===id);
    if(lama&&hargaJauh(lama.price,baru)){G.galat="";G.yakin={harga:id,baru};A.render();return}
    G.yakin=null;simpan("pos_variant_save",{id:Number(id),price:baru},"Harga tersimpan.")});
  const ca=$("cari-atur");if(ca)ca.oninput=()=>{G.cari=ca.value;saringMenu()};
  klik("[data-ganti-harga]",b=>{const y=G.yakin;G.yakin=null;if(b.dataset.gantiHarga!=="ya"||!y){A.render();return}
    b.disabled=true;simpan("pos_variant_save",{id:Number(y.harga),price:y.baru},"Harga tersimpan.")});
  klik("[data-tambah-var]",b=>{const n=nilai("vn-"+b.dataset.tambahVar),h=digit(nilai("vh-"+b.dataset.tambahVar));
    if(!n||h===""){G.galat="Isi nama ukuran dan harganya.";A.render();return}
    simpan("pos_variant_save",{item_id:Number(b.dataset.tambahVar),name:n,price:Number(h)},"Ukuran ditambah.")});
  tekan("im-tambah",()=>{const n=nilai("im-nama");if(!n){G.galat="Isi nama menu.";A.render();return}
    simpan("pos_item_save",{name:n,category:nilai("im-kat")},"Menu ditambah.")});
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
  const kepala=`<section class="card"><h3>Laci kas</h3>${keadaan}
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
    <p class="small muted">Shift langsung ditutup dan HP kasir keluar sendiri (saat online). Uang laci belum dihitung: kasir berikutnya menghitungnya saat buka toko, selisihnya dicatat untuk shift ini. Hitung stok tutup toko dilewati.</p>
    <label for="pk-alasan">Alasan (minimal 3 huruf)<input id="pk-alasan" maxlength="200" autocomplete="off" value="${esc(k.pkAlasan)}" placeholder="mis. Kasir lupa tutup shift"></label>
    <p class="err" id="pk-pesan" role="alert">${esc(k.pkPesan)}</p>
    <button type="button" class="btn${k.pkYakin?" lunas":""}" id="pk-kirim"${k.pkSibuk||k.pkAlasan.trim().length<3?" disabled":""}>${k.pkYakin?"Yakin tutup paksa? Ketuk lagi":"Tutup paksa sekarang"}</button>
    <button type="button" class="btn ghost" id="pk-batal">Tidak jadi</button>`}</section>`;
  // Tutup otomatis: shift yang lupa ditutup ditutup sendiri jam sekian (seperti tutup paksa).
  const nilaiAtur=v=>v==null?"":esc(v);
  const oto=!st?"":`<section class="card" id="tutup-oto"><h3>Pengaturan toko</h3>
    <p class="small muted">Kosongkan untuk mematikan.</p>
    <label for="oto-jam">Tutup shift otomatis jam (WITA, 0-23)<input id="oto-jam" inputmode="numeric" maxlength="2" autocomplete="off" value="${nilaiAtur(st.auto_close_hour)}" placeholder="mati"></label>
    <label for="oto-target">Target omzet harian (Rp)<input id="oto-target" inputmode="numeric" autocomplete="off" value="${nilaiAtur(st.daily_target)}" placeholder="mati"></label>
    <label for="oto-batas">Batas uang di laci sebelum diingatkan setor (Rp)<input id="oto-batas" inputmode="numeric" autocomplete="off" value="${nilaiAtur(st.drawer_limit)}" placeholder="mati"></label>
    <div class="aksi2"><label for="oto-buka">Jam buka dari<input id="oto-buka" inputmode="numeric" maxlength="2" autocomplete="off" value="${nilaiAtur(st.open_from)}" placeholder="mis. 15"></label>
    <label for="oto-tutup">sampai<input id="oto-tutup" inputmode="numeric" maxlength="2" autocomplete="off" value="${nilaiAtur(st.open_to)}" placeholder="mis. 24→0"></label></div>
    <div class="aksi2"><label for="oto-tm">Jendela tutup/serah terima (menit sebelum & sesudah akhir shift)<input id="oto-tm" inputmode="numeric" maxlength="3" autocomplete="off" value="${nilaiAtur(k.aturan&&k.aturan.tutup_menit)}" placeholder="30"></label>
    <label for="oto-pt">Pesanan online ditutup (menit sebelum toko tutup, 0 = mati)<input id="oto-pt" inputmode="numeric" maxlength="3" autocomplete="off" value="${nilaiAtur(k.aturan&&k.aturan.pesan_terakhir_menit)}" placeholder="15"></label></div>
    <p class="small muted">Atur jam akhir shift terakhir di jadwal sudah termasuk waktu beres-beres (mis. toko tutup 24.00, shift sampai 24.30), supaya tidak jadi lembur.</p>
    ${k.aturan&&"member_di_kasir" in k.aturan?`<label class="cek"><input type="checkbox" id="oto-member"${k.aturan.member_di_kasir?" checked":""}> Isian member & kode promo di layar bayar (promo Kolam Koi otomatis masuk nota)</label>`:""}
    ${k.aturan&&"absen_hp_terdaftar" in k.aturan?`<label class="cek"><input type="checkbox" id="oto-absen-hp"${k.aturan.absen_hp_terdaftar?" checked":""}> Absen hanya dari HP kasir yang sudah disetujui (HP pribadi kru ditolak)</label>`:""}
    ${k.aturan&&"absen_offline" in k.aturan?`<label class="cek"><input type="checkbox" id="oto-offline"${k.aturan.absen_offline?" checked":""}> Absen tetap bisa tanpa sinyal (disimpan di HP, terkirim saat ada sinyal; jam HP yang beda ditandai)</label>`:""}
    ${k.aturan&&"pengingat_pulang" in k.aturan?`<label class="cek"><input type="checkbox" id="oto-pulang"${k.aturan.pengingat_pulang?" checked":""}> Ingatkan kru yang belum absen pulang saat serah terima / tutup toko</label>`:""}
    ${k.aturan&&"pengumuman_on" in k.aturan?`<label class="cek"><input type="checkbox" id="oto-umum"${k.aturan.pengumuman_on?" checked":""}> Tampilkan pengumuman pemilik di HP kru saat buka toko</label>`:""}
    <button type="button" class="btn sm" id="oto-simpan">Simpan pengaturan</button></section>`;
  const gerak=st?`<section class="card" id="kas-hari-ini"><h3>Hari ini</h3>${daftarBaris(st.moves,barisGerak)}</section>`:"";
  return kepala+form+paksa+oto+gerak}
function resetForm(){const k=P.kas;if(k.fotoUrl)URL.revokeObjectURL(k.fotoUrl);Object.assign(k,{mode:null,jumlah:"",alasan:"",foto:null,fotoUrl:null,fotoPath:null,yakin:false,pesan:""})}
function bindLaci(){const k=P.kas;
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
  const os=$("oto-simpan");if(os)os.onclick=async()=>{const v=digit($("oto-jam").value),tg=digit($("oto-target").value),bt=digit($("oto-batas").value);
    if(v!==""&&Number(v)>23){A.toast("Jam 0 sampai 23.");return}os.disabled=true;
    const n=x=>x===""||Number(x)===0?null:Number(x);
    const ob=digit($("oto-buka").value),ot=digit($("oto-tutup").value);if((ob==="")!==(ot==="")||Number(ob)>23||Number(ot)>23){A.toast("Jam buka: isi dari & sampai (0-23), atau kosongkan keduanya.");os.disabled=false;return}
    try{await A.rpc("pos_settings_save",{p:{auto_close_hour:v===""?null:Number(v),daily_target:n(tg),drawer_limit:n(bt),open_from:ob===""?null:Number(ob),open_to:ot===""?null:Number(ot)}});
      const tm=digit($("oto-tm").value),pt=digit($("oto-pt").value),q={};if(tm!=="")q.tutup_menit=Number(tm);if(pt!=="")q.pesan_terakhir_menit=Number(pt);
      const om=$("oto-member");if(om&&om.checked!==!!k.aturan.member_di_kasir)q.member_di_kasir=om.checked;
      const oh=$("oto-absen-hp");if(oh&&oh.checked!==!!k.aturan.absen_hp_terdaftar)q.absen_hp_terdaftar=oh.checked;
      {const x=$("oto-offline");if(x&&x.checked!==!!k.aturan.absen_offline)q.absen_offline=x.checked}
      {const x=$("oto-pulang");if(x&&x.checked!==!!k.aturan.pengingat_pulang)q.pengingat_pulang=x.checked}
      {const x=$("oto-umum");if(x&&x.checked!==!!k.aturan.pengumuman_on)q.pengumuman_on=x.checked}
      if(Object.keys(q).length)k.aturan=await A.rpc("pos_aturan_tutup",{p:q});A.toast("Pengaturan disimpan.");await muatKas()}
    catch(e){A.toast(A.errMsg(e),"galat")}os.disabled=false};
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
  if(!S.me||S.me.role!=="pemilik")return null;
  if(OWNER_TABS.includes(tab)){if(!mfaOk())return vMfa();
    // Pengingat keamanan di atas Laporan (dimuat diam-diam oleh sesudahMe); detailnya di Atur -> Staf.
    const n=tab==="laporan"&&SF.data?masalahKeamanan(SF.data).length:0;
    const ingat=n?`<p class="uji-banner" role="status" id="ingat-aman">${n} hal keamanan perlu dibereskan. Buka Atur → Staf.</p>`:"";
    return ingat+(tab==="laporan"?vLaporan():tab==="setujui"?vSetuju():tab==="stok"?ST().view():vAtur())}
  if(tahanHp())return `<section class="card"><h2>HP ini belum disetujui</h2>
    <p class="muted">${S.me.device==="revoked"?"HP ini pernah dicabut. ":""}Demi keamanan, HP pemilik juga harus disetujui sebelum bisa jualan.</p>
    ${P.set.galat?`<p class="err" role="alert">${esc(P.set.galat)}</p>`:""}
    <p class="small muted">${mfaOk()?"Ketuk tombol di bawah, selesai.":"Ketuk tombol di bawah, masukkan kode 6 angka dari aplikasi autentikator, lalu kembali ke Jual dan ketuk tombol ini lagi."}</p>
    <button type="button" class="btn" id="ke-setujui">Setujui HP ini</button>
    <button type="button" class="btn ghost" id="cek-hp">Cek lagi</button></section>`;
  return null}
function bind(tab){
  if(!S.me||S.me.role!=="pemilik")return false;
  if(OWNER_TABS.includes(tab)){if(!mfaOk())bindMfa();else if(tab==="laporan")bindLaporan();else if(tab==="setujui")bindSetuju();else if(tab==="stok")ST().bind();else bindAtur();return true}
  if(tahanHp()){$("ke-setujui").onclick=e=>{if(!mfaOk())return A.pindahTab("setujui");e.target.disabled=true;P.set.galat="";putusDev(S.device,true).then(()=>A.render())};$("cek-hp").onclick=async()=>{try{await A.muatMe()}catch(e){A.toast(A.errMsg(e),"galat")}A.render()};return true}
  return false}
function masuk(tab){if(!OWNER_TABS.includes(tab))return;
  if(!mfaOk()){muatMfa();return}
  if(tab==="laporan"){muatMode();return}
  if(tab==="stok"){ST().masuk();return}
  if(tab==="setujui")muatSetuju();else{if(!P.atur.cat)muatAtur();if(P.atur.sec==="laci")muatKas()}}
// Angka badge Setujui: dimuat diam-diam setelah masuk dan tiap menit.
async function segarBadge(){if(!mfaOk()||!A.daring()||P.set.memuat)return;
  try{const [v,t,d,k,o,l]=await Promise.all([A.rpc("pos_void_pending"),A.rpc("pos_held_list"),A.rpc("pos_devices_list"),A.rpc("pos_cash_expense_pending"),
      A.rpc("pos_overtime_pending"),A.rpc("pos_leave_list")]);
    const dev=d.filter(x=>x.status==="pending");P.set.lembur=o;P.set.libur=l;P.set.tester=await A.rpc("pos_waste_request_list").catch(()=>[]);
    P.set.koreksi=((await A.rpc("pos_absen_koreksi_list").catch(()=>null))||{}).menunggu||[];
    const b=v.length+t.length+dev.length+k.length+o.length+liburMenunggu().length+P.set.tester.length+P.set.koreksi.length;
    P.set.void=v;P.set.tahan=t;P.set.dev=dev;P.set.keluar=k;if(b!==P.badge){P.badge=b;A.renderTab()}if(S.tab==="setujui")fotoSemua()}catch(e){}}
function sesudahMe(){if(S.me&&S.me.role==="pemilik"&&mfaOk()){segarBadge();
  if(!SF.data&&!SF.lama&&!SF.sibuk&&A.daring())A.rpc("pos_security_status",{}).then(d=>{SF.data=d;if(S.tab==="laporan")A.render()}).catch(()=>{SF.lama=true})}}
setInterval(()=>{if(S.me&&S.me.role==="pemilik"&&S.tab!=="setujui")segarBadge()},60*1000);
function tabs(){return [["jual","Jual",null,["antrean"]],["laporan","Laporan"],["setujui","Setujui",P.badge>0?String(P.badge):"" ],["stok","Stok"],["atur","Atur",null,["nota","kas"]]]}
simpanan();
window.KasirPemilik={tabs,view,bind,masuk,sesudahMe,reset(){P=P0();SF=SF0();simpanan();if(ST())ST().reset()}};
})();
