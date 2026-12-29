/* Keuangan pemilik (kolam/keuangan.sql) · tab "Keuangan" di Admin Kolam Koi, KHUSUS PEMILIK + 2 langkah (server menolak yang lain).
   Dimuat sebelum admin.js. admin.js terbungkus fungsi, jadi alatnya diserahkan lewat koiKeuangan({...}) dan dikembalikan {vKeu,bindKeu}. */
window.koiKeuangan=function({$,G,esc,rp,rpc,toast,errMsg,head,render,owner,mfaOk,terkunci,tglWita}){
let keu={sub:"dua",dua:null,duaBulan:"ini",usaha:null,hakSaya:null,lap:null,lapBulan:null,draf:null,pinjam:null,ren:null,ana:null,cocok:null,menu:null,sim:null,simVar:"",cocokTgl:null,skor:null,dok:null,awas:null,janji:null,papan:null,selisih:null,cepat:null,cepatTeks:"",samar:null,bulan:null,lr:null,kas:null,minggu:null,set:null,jenis:null,ket:"",galat:null};
const KEU_JENIS={setor:"Setor ke rekening",belanja_usaha:"Belanja usaha",balik_laci:"Balik ke laci",ambil_pribadi:"Ambil pribadi",
  belanja_kecil:"Belanja kecil",hitung:"Hasil hitung",ambil_laci:"Ambil dari laci",keluar_lain:"Untuk Kenari / rumah"};
const KEU_PISAH={koi:"Koi",kenari:"Kenari",rumah:"Rumah"};
const KEU_ALASAN=[["kembalian","Salah kembalian"],["lupa","Belanja kecil lupa dicatat"],["salah_hitung","Salah hitung"],["lain","Lainnya"]];
const KEU_DRAF={setor:"Setor ke rekening",belanja_usaha:"Belanja usaha",belanja_kecil:"Belanja kecil",balik_laci:"Balik ke laci",ambil_pribadi:"Ambil pribadi",biaya:"Biaya bulanan",cadangan_sisih:"Sisihkan cadangan",cadangan_pakai:"Pakai cadangan",pinjam_ke_pribadi:"Pinjam usaha → pribadi",pinjam_ke_usaha:"Pinjam pribadi → usaha"};
const KEU_POS={sewa:"Sewa tempat",listrik_air:"Listrik & air",internet:"Internet & aplikasi",gaji:"Gaji di luar Kasir",promo:"Promo di luar Kasir",lain:"Lain-lain"};
const KEU_ATUR=[["gaji_pemilik","Bagian pemilik tiap bulan (Rp)","Gaji pemilik: dipindah ke uang pribadi tiap bulan."],
  ["target_laba","Target untung bersih per bulan (Rp)",""],["cadangan_pct","Dana cadangan (% untung bersih)","0–50"],
  ["modal_kembalian","Modal kembalian di laci (Rp)","Jumlah tetap tiap buka toko."],["batas_kas","Batas kas di tangan (Rp)","Lewat batas → pengingat setor."],
  ["pbjt_pct","Pajak daerah PBJT (% omzet)","0 = tidak dihitung"],["qris_pct","Potongan QRIS (% dari uang QRIS)","0 = tidak dihitung"]];
const keuTgl=d=>d?new Date(d+"T00:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"short"}):"";
const keuBln=b=>b?new Date(b+"-01T00:00:00").toLocaleDateString("id-ID",{month:"long",year:"numeric"}):"";
const keuAngka=v=>{const d=String(v||"").replace(/\D/g,"");return d?Number(d):null};
const keuBulanIni=()=>tglWita().slice(0,7);
const keuPersen=(a,b)=>b?`${a>=b?"▲":"▼"} ${Math.abs(Math.round((a-b)*100/Math.abs(b)))}%`:"";
async function keuMuat(){keu.galat=null;
  try{if(!keu.set)keu.set=await rpc("keu_settings_get");if(keu.samar==null)keu.samar=!!keu.set.samar_nyala;
    if(keu.sub==="dua"){const t=keuBulanIni(),l=new Date(t+"-01T00:00:00");l.setMonth(l.getMonth()-1);
      keu.dua=await rpc("keu_dua_usaha",keu.duaBulan==="lalu"?{p_bulan:`${l.getFullYear()}-${String(l.getMonth()+1).padStart(2,"0")}-01`}:{})}
    else if(keu.sub==="laba"){const b=keu.bulan||keuBulanIni();[keu.lr,keu.minggu,keu.awas]=await Promise.all([rpc("keu_laba_rugi",{p_bulan:b+"-01"}),rpc("keu_mingguan"),rpc("keu_awas").catch(()=>null)])}
    else if(keu.sub==="kas")[keu.kas,keu.draf,keu.pinjam,keu.janji]=await Promise.all([rpc("keu_kas_status"),rpc("keu_draf_daftar").catch(()=>null),rpc("keu_pinjam_daftar").catch(()=>null),keu.set.janji_nyala?rpc("keu_janji_daftar").catch(()=>null):null]);else if(keu.sub==="rencana")[keu.ren,keu.skor]=await Promise.all([rpc("keu_rencana"),keu.set.skor_nyala?rpc("keu_skor").catch(()=>null):null]);else if(keu.sub==="usaha"){const [g,a,m,t,n,h]=await Promise.all(["keu_gabungan","keu_acara_daftar","keu_modal_daftar","keu_pajak","keu_neraca","keu_hak_daftar"].map(f=>rpc(f).catch(()=>null)));keu.usaha={g,a,m,t,n,h};keu.dok=keu.set.dokumen_nyala?await rpc("keu_dokumen_daftar").catch(()=>null):null;keu.papan=keu.set.papan_nyala?await rpc("keu_papan").catch(()=>null):null}else if(keu.sub==="analisa"){[keu.ana,keu.cocok,keu.menu]=await Promise.all([rpc("keu_analisa",{p_hari:30}),rpc("keu_cocok_hari",{p_tanggal:keu.cocokTgl||tglWita(-1)}),rpc("pos_menu_margin",{p_days:30}).catch(()=>null)]);if(!keu.sim)keu.sim=await rpc("keu_simulasi",{})}else keu.set=await rpc("keu_settings_get")}
  catch(e){if(KoiMfa.sesiHabis(e))throw e;keu.galat=errMsg(e)}}
const keuBaris=(l,n,cls="")=>`<div class="keu-baris${cls}"><span>${l}</span><b>${n}</b></div>`;
function vKeuLaba(){const r=keu.lr,m=keu.minggu;if(!r)return "";
  const B=r.biaya||{},kurang=(l,n)=>n?keuBaris(l,keuKurang(n)," kurang"):"";
  const lewat=r.bulan<keuBulanIni(),pct=r.hpp_pct!=null?` <span class="small muted">bahan ${r.hpp_pct}% omzet</span>`:"";
  return `${m?`<section class="card"><h2>Minggu ini</h2><div class="keu-3">
      <div><small>Omzet</small><b>${rp(m.omzet)}</b><small>${keuPersen(m.omzet,m.omzet_lalu)} dari minggu lalu</small></div>
      <div><small>Untung kotor</small><b>${rp(m.untung_kotor)}</b><small>${keuPersen(m.untung_kotor,m.untung_kotor_lalu)}</small></div>
      <div><small>Kas di tangan</small><b>${rp(m.kas_di_tangan)}</b><small>uang tunai yang kamu pegang</small></div></div></section>`:""}
    <section class="card"><div class="row"><h2>Laba rugi</h2><label class="keu-bulan"><input type="month" id="keu-bulan" class="txt" aria-label="Pilih bulan" value="${esc(r.bulan)}" max="${keuBulanIni()}"></label></div>
      ${r.ditutup?`<p class="small muted">Buku bulan ini sudah ditutup. Angkanya beku.</p>`:r.bulan===keuBulanIni()?`<p class="small muted">Bulan berjalan: ${r.hari_lewat} dari ${r.hari} hari.</p>`:""}
      <div>${keuBaris("Omzet (Kasir + pesan online)",rp(r.omzet))}${kurang("Bahan terjual (HPP)",r.hpp)}
        ${keuBaris("Untung kotor"+pct,rp(r.untung_kotor))}
        ${kurang("Gaji kru (dari Kasir)",r.gaji_kru)}${Object.keys(KEU_POS).map(k=>kurang(KEU_POS[k],B[k])).join("")}
        ${kurang("Hadiah & promo member",r.promo)}${kurang("Pengeluaran kasir dari laci",r.pengeluaran_kasir)}${kurang("Belanja dari kas di tangan",r.belanja_kas)}
        ${kurang("Pajak daerah (PBJT)",r.pbjt)}${kurang("Potongan QRIS",r.qris)}${kurang("PPh final 0,5% (perkiraan)",r.pph)}
        ${keuBaris("Untung bersih",(r.untung_bersih<0?"−":"")+rp(Math.abs(r.untung_bersih)),r.untung_bersih<0?" total kurang":" total")}
        ${keuBaris(`Bagian pemilik${r.sudah_diambil?` <span class="small muted">sudah diambil ${rp(r.sudah_diambil)}</span>`:""}`,keuKurang(r.bagian_pemilik))}
        ${keuBaris(`Dana cadangan (${r.cadangan_pct}%)`,keuKurang(r.cadangan))}${keuBaris("Tetap di usaha",(r.tetap_di_usaha<0?"−":"")+rp(Math.abs(r.tetap_di_usaha)))}</div>
      <div class="keu-3"><div><small>Untung ${esc(keuBln(r.lalu.bulan)||"bulan lalu")}</small><b>${rp(r.lalu.untung_bersih||0)}</b></div>
        <div><small>Target untung</small><b>${r.target_laba?rp(r.target_laba):"—"}</b><small>${r.target_laba?(r.untung_bersih>=r.target_laba?"tercapai":"belum"):"atur di tab Atur"}</small></div>
        <div><small>Impas harian</small><b>${r.impas_harian!=null?rp(r.impas_harian):"—"}</b><small>omzet minimal per hari</small></div></div>
      ${r.promo_anggaran&&r.promo>r.promo_anggaran?`<p class="keu-awas">Promo lewat anggaran ${rp(r.promo-r.promo_anggaran)}.</p>`:""}
      ${r.hpp_pct>35?`<p class="keu-awas">Bahan ${r.hpp_pct}% dari omzet, di atas patokan 35%.</p>`:""}</section>
    <section class="card"><h2>Biaya di luar Kasir</h2>
      ${(r.biaya_rinci||[]).map(b=>`<div class="keu-baris"><span>${esc(KEU_POS[b.pos]||b.pos)}${b.ket?` · <span class="small muted">${esc(b.ket)}</span>`:""}</span>
        <span class="row" style="gap:8px"><b>${rp(b.jumlah)}</b>${r.ditutup?"":`<button type="button" class="btn sm ghost" data-keu-biaya-hapus="${b.id}" aria-label="Hapus ${esc(KEU_POS[b.pos]||b.pos)} ${rp(b.jumlah)}">Hapus</button>`}</span></div>`).join("")||`<p class="small muted">Belum ada. Sewa, listrik, internet, dan gaji tunai di luar Kasir dicatat di sini.</p>`}
      ${r.ditutup?"":`<form id="keu-biaya" class="keu-form"><label>Pos<select id="kb-pos" class="txt">${Object.entries(KEU_POS).map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select></label>
        <label>Jumlah (Rp)<input id="kb-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <label>Keterangan (boleh kosong)<input id="kb-ket" class="txt" maxlength="120" autocomplete="off"></label>
        <button type="submit" class="btn">Tambah biaya</button></form>`}</section>
    ${lewat&&!r.ditutup?`<section class="card"><h2>Tutup buku ${esc(keuBln(r.bulan))}</h2><p class="small muted">Angka bulan ini dibekukan. Sesudahnya catatan bulan ini tidak bisa ditambah atau dihapus.</p>
      <button type="button" class="btn ghost" id="keu-tutup">Tutup buku bulan ini</button></section>`:""}`}
function vKeuKas(){const k=keu.kas;if(!k)return "";const j=keu.jenis;
  const tunaiPct=k.minggu_omzet?Math.round(k.minggu_tunai*100/k.minggu_omzet):null;
  return `<section class="keu-kantong"><span>Kas di tangan pemilik</span><b>${rp(k.saldo)}</b><span class="small">Uang tunai dari laci yang kamu pegang. Tidak wajib disetor.</span></section>
    ${keu.draf&&keu.draf.length?`<section class="card"><h2>Titipan catat dari Claude (${keu.draf.length})</h2><p class="small muted">Belum masuk buku sampai kamu setujui.</p>
      ${keu.draf.map(d=>`<div class="keu-baris"><span>${esc(KEU_DRAF[d.jenis]||d.jenis)}${d.pos?` · ${esc(KEU_POS[d.pos]||d.pos)}`:""}${d.ket?` · <span class="small muted">${esc(d.ket)}</span>`:""}<br><span class="small muted">${esc(keuTgl(d.tanggal))}${d.bukti?" · ada bukti":""}</span></span>
        <span class="row" style="gap:6px"><b>${rp(d.jumlah)}</b><button type="button" class="btn sm" data-keu-draf="${d.id}" data-ok="1">Setujui</button><button type="button" class="btn sm ghost" data-keu-draf="${d.id}" data-ok="0">Tolak</button></span></div>`).join("")}</section>`:""}
    ${k.lewat_batas?`<p class="keu-awas">Kas di tangan lewat batas ${rp(k.batas)}. Sebaiknya sebagian disetor, demi keamanan.</p>`:""}
    ${vKeuCepat()}${vKeuPisah()}
    <section class="card"><h2>Uangnya ke mana?</h2><p class="small muted">Cukup catat saat uang keluar. Pecahannya tidak perlu dihitung satu-satu.</p>
      <div class="keu-empat">${["setor","belanja_usaha","balik_laci","ambil_pribadi"].map(x=>`<button type="button" class="btn${x===j?"":" ghost"}" data-keu-jenis="${x}" aria-pressed="${x===j}">${KEU_JENIS[x]}</button>`).join("")}</div>
      <h3>Belanja kecil, sekali ketuk</h3>
      <div class="keu-cepat">${["Es batu","Gas","Parkir","Plastik","Lainnya"].map(x=>`<button type="button" class="btn sm${j==="belanja_kecil"&&keu.ket===x?"":" ghost"}" data-keu-kecil="${x}">${x}</button>`).join("")}</div>
      ${j?`<form id="keu-kas" class="keu-form"><p><b>${esc(KEU_JENIS[j])}</b>${j==="belanja_kecil"?` · ${esc(keu.ket)}`:""}</p>
        <label>Jumlah (Rp)<input id="kk-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        ${j==="belanja_kecil"?"":`<label>Keterangan (boleh kosong)<input id="kk-ket" class="txt" maxlength="120" autocomplete="off" value="${j==="balik_laci"?"modal kembalian":""}"></label>`}
        <div class="row"><button type="submit" class="btn">Catat</button><button type="button" class="btn ghost" id="kk-batal">Batal</button></div></form>`:""}</section>
    <section class="card"><h2>Modal kembalian</h2>${keuBaris("Jumlah tetap di laci tiap buka",rp(k.modal_kembalian))}
      <p class="small muted">Kalau laci kurang dari ini saat buka, isi dari kas di tangan lalu catat "Balik ke laci".</p></section>
    <section class="card"><h2>Sesekali hitung</h2>
      ${k.hitung_terakhir?keuBaris(`Terakhir dihitung ${esc(keuTgl(k.hitung_terakhir.tanggal))}`,`selisih ${k.hitung_terakhir.selisih<0?"−":"+"}${rp(Math.abs(k.hitung_terakhir.selisih))}`):`<p class="small muted">Belum pernah dihitung.</p>`}
      <form id="keu-hitung" class="keu-form"><label>Uang yang kamu pegang sekarang (Rp)<input id="kh-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <button type="submit" class="btn ghost">Simpan hasil hitung</button></form>
      ${keu.selisih!=null?`<div class="keu-form" aria-live="polite"><p><b>Selisih ${keu.selisih<0?"−":"+"}${rp(Math.abs(keu.selisih))}.</b> Kira-kira karena apa? (boleh dilewati)</p>
        <div class="keu-cepat">${KEU_ALASAN.map(([k,l])=>`<button type="button" class="btn sm ghost" data-keu-alasan="${k}">${l}</button>`).join("")}</div></div>`:""}
      ${tunaiPct!=null?keuBaris("Tunai vs non-tunai minggu ini",`${tunaiPct}% · ${100-tunaiPct}%`):""}</section>
    ${keu.pinjam?`<section class="card"><h2>Pinjam antar kantong</h2>
      ${keuBaris("Usaha dipinjam untuk pribadi",rp(keu.pinjam.usaha_ke_pribadi))}${keuBaris("Pribadi menalangi usaha",rp(keu.pinjam.pribadi_ke_usaha))}
      ${keu.pinjam.terbuka.map(x=>`<div class="keu-baris"><span>${x.arah==="ke_pribadi"?"Usaha → pribadi":"Pribadi → usaha"}${x.ket?` · <span class="small muted">${esc(x.ket)}</span>`:""}<br><span class="small muted">${esc(keuTgl(x.tanggal))}</span></span>
        <span class="row" style="gap:6px"><b>${rp(x.jumlah)}</b><button type="button" class="btn sm ghost" data-keu-pinjam="${x.id}" data-cara="kembali">Sudah kembali</button><button type="button" class="btn sm ghost" data-keu-pinjam="${x.id}" data-cara="diakui">${x.arah==="ke_pribadi"?"Jadi bagian pemilik":"Jadi modal"}</button></span></div>`).join("")}
      <form id="keu-pinjam" class="keu-form"><div class="dua lebar"><label>Arah<select id="kp-arah" class="txt"><option value="ke_pribadi">Usaha → pribadi</option><option value="ke_usaha">Pribadi → usaha</option></select></label>
        <label>Jumlah (Rp)<input id="kp-jml" class="txt" inputmode="numeric" autocomplete="off" required></label></div>
        <label>Keterangan (boleh kosong)<input id="kp-ket" class="txt" maxlength="120" autocomplete="off"></label>
        <button type="submit" class="btn ghost">Catat pinjaman</button></form></section>`:""}
    ${vKeuJanji()}
    <section class="card"><h2>Riwayat</h2>${(k.riwayat||[]).length?k.riwayat.map(x=>`<div class="keu-baris"><span>${esc(KEU_JENIS[x.jenis]||x.jenis)}${x.ket?` · <span class="small muted">${esc(x.ket)}</span>`:""}<br><span class="small muted">${esc(keuTgl(x.tanggal))}</span></span>
      <span class="row" style="gap:8px"><b>${x.jenis==="ambil_laci"?"+":x.jenis==="hitung"?(x.jumlah<0?"−":"+"):"−"}${rp(Math.abs(x.jumlah))}</b>${x.id?`<button type="button" class="btn sm ghost" data-keu-kas-hapus="${x.id}" aria-label="Hapus catatan ${esc(KEU_JENIS[x.jenis]||x.jenis)}">Hapus</button>`:""}</span></div>`).join(""):`<p class="small muted">Belum ada. Uang yang kamu ambil dari laci di Kasir otomatis masuk ke sini.</p>`}</section>`}
function vKeuAtur(){const s=keu.set;if(!s)return "";
  return `<section class="card"><h2>Atur keuangan</h2><form id="keu-atur" class="keu-form">
    ${KEU_ATUR.map(([k,l,ket])=>`<label>${l}<input data-keu-atur="${k}" class="txt" inputmode="decimal" autocomplete="off" value="${esc(String(s[k]))}">${ket?`<span class="small muted">${ket}</span>`:""}</label>`).join("")}
    <button type="submit" class="btn">Simpan pengaturan</button></form></section>
    <section class="card"><h2>Mulai hitung kas di tangan</h2><p class="small muted">Isi uang tunai yang kamu pegang sekarang. Ambil dari laci sebelum ini tidak dihitung lagi (catatan lama tetap tersimpan).</p>
      <form id="keu-mulai" class="keu-form"><label>Uang di tangan sekarang (Rp)<input id="km-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
      <button type="submit" class="btn ghost">Mulai dari jumlah ini</button></form></section>
    <section class="card"><h2>Fitur tambahan</h2><label class="cek"><input type="checkbox" id="keu-perkiraan" ${s.perkiraan_nyala!==false?"checked":""}><span><b>Perkiraan penjualan 7 hari</b><span class="small muted">Muncul sendiri setelah ada 28 hari data Kasir.</span></span></label>
      ${[["neraca","Neraca sederhana + bagan akun","Untuk dilihat akuntan/bank nanti."],["aset","Penyusutan aset","Nilai buku peralatan turun tiap bulan."],["api","Pintu sambungan untuk aplikasi lain","Belum ada kunci yang dibagikan; nyalakan nanti kalau perlu."],
        ["skor","Kartu kesehatan keuangan","Di Rencana: hijau/kuning/merah + berapa hari karavan bertahan tanpa penjualan."],["samar","Samarkan angka","Angka dikaburkan saat Keuangan dibuka; ketuk Tampilkan angka kalau aman."],
        ["cepat","Catat cepat satu baris","Di Kas: tulis \"es batu 20, gas 22\" sekaligus, dengan tanda kalau mungkin dobel."],["dokumen","Dokumen penting","Di Usaha: surat sewa, izin, kontrak + tanggal habisnya."],
        ["papan","Papan tagihan pemasok","Di Usaha: utang dikelompokkan Lewat tempo / Minggu ini / Nanti / Lunas."],["pisah","Pisah belanja","Di Kas: satu nota dibagi ke Koi, Kenari, dan rumah."],
        ["janji","Janji uang masuk","Di Kas: catat \"Bu X janji transfer Jumat\"; lewat tanggal muncul pengingat + teks WA siap salin."],["selisih","Penjelas selisih","Di Kas: selisih hitung sampai Rp20.000 bisa diberi alasan."]].map(([k,l,ket])=>`<label class="cek"><input type="checkbox" data-keu-sakelar="${k}" ${s[k+"_nyala"]?"checked":""}><span><b>${l}</b><span class="small muted">${ket}</span></span></label>`).join("")}</section>
    <p class="small muted">Halaman Keuangan hanya untuk akun pemilik dengan kode 2 langkah. Admin, manajer, dan kasir tidak bisa membukanya.</p>`}
const KEU_AGG={bahan:"Bahan",gaji:"Gaji",...KEU_POS};
const keuStatus={aman:"aman",dekat:"hampir habis",lewat:"lewat batas"};
function vKeuRencana(){const r=keu.ren;if(!r)return "";const c=r.cadangan,a=r.arus_kas;
  const cadPct=c.target>0?Math.min(100,Math.round(c.saldo*100/c.target)):0;
  return `<section class="card"><h2>Titik impas</h2>${keuBaris("Omzet minimal per hari",r.impas_harian?rp(r.impas_harian):"—")}
      ${keuBaris("Rata-rata omzet 14 hari terakhir",rp(r.omzet_hari))}${keuBaris("Biaya tetap sebulan",rp(r.biaya_tetap))}
      <p class="small muted">Dihitung dari tagihan rutin + gaji kru + bagian pemilik, dibagi sisa omzet setelah bahan (${esc(String(r.bahan_pct))}%) dan pajak.</p></section>
    <section class="card"><h2>Tagihan rutin</h2>
      ${r.tagihan.length?r.tagihan.map(t=>`<div class="keu-baris"><span>${esc(t.nama)}<br><span class="small muted">tiap tgl ${t.hari} · ${t.dibayar?"sudah dibayar bulan ini":t.sisa_hari<0?"lewat jatuh tempo":t.sisa_hari===0?"jatuh tempo hari ini":`${t.sisa_hari} hari lagi`}</span></span>
        <span class="row" style="gap:6px"><b>${rp(t.jumlah)}</b>${t.dibayar?"":`<button type="button" class="btn sm" data-keu-bayar="${t.id}">Dibayar</button>`}<button type="button" class="btn sm ghost" data-keu-rutin-hapus="${t.id}" aria-label="Hapus tagihan ${esc(t.nama)}">Hapus</button></span></div>`).join("")
        :`<p class="small muted">Belum ada. Contoh: sewa tempat tiap tgl 5, internet tiap tgl 10.</p>`}
      <form id="keu-rutin" class="keu-form"><label>Nama tagihan<input id="kr-nama" class="txt" maxlength="60" autocomplete="off" required></label>
        <label>Pos<select id="kr-pos" class="txt">${Object.entries(KEU_POS).map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select></label>
        <div class="dua"><label>Jumlah (Rp)<input id="kr-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <label>Tanggal tiap bulan (1–28)<input id="kr-hari" class="txt" inputmode="numeric" autocomplete="off" required></label></div>
        <button type="submit" class="btn">Tambah tagihan rutin</button></form>
      <p class="small muted">"Dibayar" langsung masuk ke biaya bulan ini di laba rugi.</p></section>
    <section class="card"><h2>Anggaran bulan ini</h2>
      ${r.anggaran.map(x=>{const pct=x.batas>0?Math.min(100,Math.round(x.pakai*100/x.batas)):100;return `<div class="keu-pos"><div class="keu-baris"><span>${esc(KEU_AGG[x.pos]||x.pos)} · <span class="small muted">batas ${x.batas_pct!=null?`${x.batas_pct}% omzet`:rp(x.batas_rp)}</span></span>
        <b class="${x.status==="aman"?"":"keu-merah"}">${rp(x.pakai)} / ${rp(x.batas)}</b></div>
        <div class="keu-bilah" role="img" aria-label="${esc(KEU_AGG[x.pos]||x.pos)} ${pct} persen terpakai, ${keuStatus[x.status]}"><i class="${x.status}" style="width:${pct}%"></i></div></div>`}).join("")||`<p class="small muted">Belum ada anggaran.</p>`}
      <form id="keu-agg" class="keu-form"><label>Pos<select id="ka-pos" class="txt">${Object.entries(KEU_AGG).map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select></label>
        <div class="dua"><label>Batas % omzet<input id="ka-pct" class="txt" inputmode="decimal" autocomplete="off"></label>
        <label>atau batas Rp<input id="ka-rp" class="txt" inputmode="numeric" autocomplete="off"></label></div>
        <p class="small muted">Isi salah satu. Kosongkan dua-duanya untuk menghapus anggaran pos itu.</p>
        <button type="submit" class="btn ghost">Simpan anggaran</button></form></section>
    <section class="card"><h2>Dana cadangan usaha</h2>${keuBaris("Terkumpul",rp(c.saldo))}${keuBaris(`Target (${c.target_bulan} bulan biaya tetap)`,rp(c.target))}
      <div class="keu-bilah" role="img" aria-label="Dana cadangan ${cadPct} persen dari target"><i class="aman" style="width:${cadPct}%"></i></div>
      ${c.saran_sisih>0?`<p class="small muted">Saran sisih bulan ini: ${rp(c.saran_sisih)} (dari untung bersih).</p>`:""}
      <form id="keu-cad" class="keu-form"><label>Jumlah (Rp)<input id="kc-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <label>Keterangan (boleh kosong)<input id="kc-ket" class="txt" maxlength="120" autocomplete="off"></label>
        <div class="keu-empat"><button type="submit" class="btn" data-keu-cad="sisih">Sisihkan</button><button type="submit" class="btn ghost" data-keu-cad="pakai">Pakai</button></div></form>
      ${(c.riwayat||[]).map(x=>keuBaris(`${x.jenis==="sisih"?"Disisihkan":"Dipakai"}${x.ket?` · <span class="small muted">${esc(x.ket)}</span>`:""} <span class="small muted">${esc(keuTgl(x.tanggal))}</span>`,(x.jenis==="sisih"?"+":"−")+rp(x.jumlah))).join("")}</section>
    <section class="card"><h2>Arus kas 30 hari</h2>
      ${a?`${keuBaris(`Saldo usaha (dicatat ${esc(keuTgl((a.per||"").slice(0,10)))})`,rp(a.saldo_awal))}${keuBaris("Perkiraan masuk bersih per hari",rp(a.masuk_hari))}
        ${keuBaris(`Saldo terendah (${esc(keuTgl(a.terendah_tgl))})`,(a.terendah<0?"−":"")+rp(Math.abs(a.terendah)),a.kurang?" kurang":"")}
        ${a.kurang?`<p class="keu-awas">Saldo usaha diperkirakan minus. Siapkan dana cadangan atau tunda tagihan yang bisa ditunda.</p>`:""}
        ${(a.seri||[]).map(x=>keuBaris(`${esc(keuTgl(x.tanggal))}${x.keluar?` · <span class="small muted">tagihan ${rp(x.keluar)}</span>`:""}`,(x.saldo<0?"−":"")+rp(Math.abs(x.saldo)))).join("")}`
        :`<p class="small muted">Isi saldo rekening usaha sekarang untuk melihat perkiraan 30 hari.</p>`}
      <form id="keu-saldo" class="keu-form"><label>Saldo rekening usaha sekarang (Rp)<input id="ks-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <label>Target cadangan (bulan biaya tetap)<input id="ks-bln" class="txt" inputmode="numeric" autocomplete="off" value="${c.target_bulan}"></label>
        <button type="submit" class="btn ghost">Simpan saldo</button></form>
      <p class="small muted">Perkiraan kasar: rata-rata omzet 14 hari × sisa setelah bahan & pajak, dikurangi tagihan rutin pada tanggalnya.</p></section>`}
const KEU_MET={tunai:"Tunai",qris:"QRIS",transfer:"Transfer",lain:"Lain"};
function vKeuAnalisa(){const a=keu.ana,c=keu.cocok;if(!a)return "";const P=a.promo,K=a.perkiraan;
  const maxJam=Math.max(1,...a.per_jam.map(x=>x.untung));
  const menu=keu.menu&&(keu.menu.items||keu.menu.menu||keu.menu.rows||(Array.isArray(keu.menu)?keu.menu:null));
  return `<section class="card"><h2>Cocokkan uang masuk</h2><label class="keu-bulan">Tanggal<input type="date" id="keu-cocok-tgl" class="txt" value="${esc(c.tanggal)}" max="${tglWita()}"></label>
      <p class="small muted">Isi uang yang benar-benar diterima (tunai di tangan/laci, QRIS yang cair, transfer). Selisih dengan catatan Kasir langsung terlihat.</p>
      ${c.baris.length?c.baris.map(b=>`<div class="keu-baris"><span>${KEU_MET[b.metode]}<br><span class="small muted">Kasir ${rp(b.kasir)}${b.masuk!=null?` · diterima ${rp(b.masuk)}`:""}</span></span>
        <b class="${b.selisih?"keu-merah":""}">${b.selisih==null?"—":b.selisih===0?"cocok":(b.selisih<0?"−":"+")+rp(Math.abs(b.selisih))}</b></div>`).join(""):`<p class="small muted">Tidak ada penjualan tercatat di tanggal ini.</p>`}
      <form id="keu-cocok" class="keu-form"><div class="dua"><label>Metode<select id="kco-met" class="txt">${Object.entries(KEU_MET).map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select></label>
        <label>Diterima (Rp)<input id="kco-jml" class="txt" inputmode="numeric" autocomplete="off" required></label></div>
        <button type="submit" class="btn ghost">Simpan uang diterima</button></form></section>
    <section class="card"><h2>Promo vs hasil (30 hari)</h2>
      ${keuBaris("Biaya hadiah & promo",rp(P.biaya))}${keuBaris("Belanja member (nota diklaim)",rp(P.omzet_member))}
      ${keuBaris("Member belanja",`${P.member_aktif} orang · ${P.member_ulang} datang lagi`)}
      ${keuBaris("Tiap Rp1 promo menghasilkan",P.rp_omzet_per_rp_promo!=null?`Rp${String(P.rp_omzet_per_rp_promo).replace(".",",")} belanja`:"—")}
      ${keuBaris("Biaya per member yang datang lagi",P.biaya_per_member_ulang!=null?rp(P.biaya_per_member_ulang):"—")}</section>
    <section class="card"><h2>Untung kotor per jam (30 hari)</h2>
      ${a.per_jam.length?a.per_jam.map(x=>`<div class="keu-pos"><div class="keu-baris"><span>${String(x.jam).padStart(2,"0")}.00 · <span class="small muted">${x.nota} nota</span></span><b>${rp(x.untung)}</b></div>
        <div class="keu-bilah" aria-hidden="true"><i class="aman" style="width:${Math.max(2,Math.round(Math.max(0,x.untung)*100/maxJam))}%"></i></div></div>`).join(""):`<p class="small muted">Belum ada penjualan 30 hari terakhir.</p>`}</section>
    ${menu&&menu.length?`<section class="card"><h2>Untung per menu (30 hari)</h2>${menu.slice(0,12).map(m=>keuBaris(`${esc(m.item||"")}${m.variant?` · ${esc(m.variant)}`:""} <span class="small muted">${m.sold||0} terjual${m.margin_pct!=null?` · margin ${m.margin_pct}%`:""}</span>`,rp(m.untung||0))).join("")}</section>`:""}
    <section class="card"><h2>Simulasi harga</h2><p class="small muted">Kalau harga jual atau harga bahan berubah, untung sebulan jadi berapa (pakai jumlah terjual 30 hari terakhir).</p>
      <form id="keu-sim" class="keu-form"><label>Menu<select id="ksi-var" class="txt"><option value="">Semua menu (hanya bahan naik)</option>${(keu.simAll||keu.sim||[]).map(x=>`<option value="${x.variant_id}"${String(x.variant_id)===keu.simVar?" selected":""}>${esc(x.menu)}</option>`).join("")}</select></label>
        <div class="dua"><label>Harga jual baru (Rp)<input id="ksi-harga" class="txt" inputmode="numeric" autocomplete="off"></label>
        <label>Bahan naik (%)<input id="ksi-naik" class="txt" inputmode="decimal" autocomplete="off" value="0"></label></div>
        <button type="submit" class="btn ghost">Hitung</button></form>
      ${(keu.sim||[]).slice(0,10).map(x=>keuBaris(`${esc(x.menu)} <span class="small muted">${rp(x.harga)}${x.harga_baru!==x.harga?` → ${rp(x.harga_baru)}`:""} · margin ${x.margin_pct??"—"}% → ${x.margin_baru_pct??"—"}%</span>`,
        `${rp(x.untung_bulan)} → ${(x.untung_bulan_baru<0?"−":"")+rp(Math.abs(x.untung_bulan_baru))}`,x.untung_bulan_baru<x.untung_bulan?" kurang":"")).join("")}
      ${(keu.sim||[]).length?keuBaris("Total untung sebulan",`${rp(keu.sim.reduce((t,x)=>t+x.untung_bulan,0))} → ${rp(keu.sim.reduce((t,x)=>t+x.untung_bulan_baru,0))}`," total"):""}</section>
    <section class="card"><h2>Perkiraan 7 hari ke depan</h2>
      ${K==null?`<p class="small muted">Perkiraan dimatikan. Nyalakan di tab Atur.</p>`:K.kurang_data?`<p class="small muted">Butuh minimal 28 hari penjualan tercatat di Kasir (sekarang ${K.hari_data} hari). Perkiraan muncul sendiri setelah itu.</p>`
        :`${K.hari.map(x=>keuBaris(esc(new Date(x.tanggal+"T00:00:00").toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"short"})),rp(x.omzet))).join("")}
        ${K.hari_sepi?`<p class="keu-awas">Hari paling sepi: ${esc(K.hari_sepi)}${K.jam_sepi!=null?`, jam paling sepi ${String(K.jam_sepi).padStart(2,"0")}.00`:""}. Saran: pasang promo atau story khusus di waktu itu.</p>`:""}`}</section>`}
const KEU_USAHA={koi:"Koi",kenari:"Kenari",printing:"Printing",dk:"DK & Co"};
const keuKurang=n=>n?"−"+rp(Math.abs(n)):rp(0);
const keuMinus=n=>(n<0?"−":"")+rp(Math.abs(n||0));
function vKeuUsaha(){const U=keu.usaha;if(!U)return "";const {g,a,m,t,n,h}=U;
  return `${g?`<section class="card"><h2>Gabungan DK &amp; Co · ${esc(keuBln(g.bulan))}</h2>
      ${keuBaris("Koi · omzet / untung bersih",`${rp(g.koi.omzet)} / ${keuMinus(g.koi.untung_bersih)}`)}
      ${keuBaris(`Kenari · ${g.kenari.acara} acara<br><span class="small muted">omzet dari Pesanan &amp; Uang Kenari${g.kenari.omzet_kosong?" · belum diisi":""}</span>`,`${g.kenari.omzet_kosong?"—":rp(g.kenari.omzet)} / ${keuMinus(g.kenari.untung)}`,g.kenari.omzet_kosong?" kurang":"")}
      ${keuBaris("Total untung",keuMinus(g.total_untung),g.total_untung<0?" total kurang":" total")}</section>`:""}
    ${a?`<section class="card"><h2>Kenari · ${a.tahun}</h2>
      <h3>Omzet per bulan</h3><p class="small muted">Pemasukan Kenari diambil dari Pesanan &amp; Uang Kenari. Saat tutup bulan, salin total bulan itu ke sini.</p>
      ${(a.omzet||[]).map(x=>keuBaris(esc(keuBln(x.bulan)),rp(x.jumlah))).join("")||`<p class="small muted">Belum ada omzet yang diisi.</p>`}
      <form id="keu-kenari" class="keu-form"><div class="dua"><label>Bulan<input id="kn-bln" type="month" class="txt" required value="${esc(keuBulanIni())}" max="${esc(keuBulanIni())}"></label>
        <label>Omzet (Rp)<input id="kn-jml" class="txt" inputmode="numeric" autocomplete="off" required></label></div>
        <button type="submit" class="btn ghost">Simpan omzet bulan ini</button></form>
      <h3>Biaya acara</h3>
      ${a.acara.map(x=>keuBaris(`${esc(x.nama)}<br><span class="small muted">${esc(keuTgl(x.tanggal))} · kru ${rp(x.honor_kru)} · bahan ${rp(x.bahan)} · transport ${rp(x.transport)}</span>`,rp(x.biaya))).join("")||`<p class="small muted">Belum ada acara.</p>`}
      <form id="keu-acara" class="keu-form"><label>Nama acara<input id="ka-nama" class="txt" maxlength="80" autocomplete="off" required></label>
        <div class="dua"><label>Tanggal<input id="ka-tgl" type="date" class="txt" required></label>
        <label>Honor kru (Rp)<input id="ka-kru" class="txt" inputmode="numeric" autocomplete="off"></label><label>Bahan (Rp)<input id="ka-bahan" class="txt" inputmode="numeric" autocomplete="off"></label>
        <label>Transport (Rp)<input id="ka-trans" class="txt" inputmode="numeric" autocomplete="off"></label></div>
        <button type="submit" class="btn ghost">Simpan biaya acara</button></form></section>`:""}
    ${m?`<section class="card"><h2>Modal &amp; balik modal</h2>${keuBaris("Total modal ditanam",rp(m.total_modal))}
      ${keuBaris("Rata-rata untung 3 bulan (tutup buku)",m.untung_rata!=null?keuMinus(m.untung_rata):"—")}
      ${keuBaris("Balik modal kira-kira",m.balik_modal_bulan?`${m.balik_modal_bulan} bulan lagi`:"—")}
      ${m.modal.map(x=>keuBaris(`${esc(x.nama)} <span class="small muted">${KEU_USAHA[x.usaha]||""} · ${esc(keuTgl(x.tanggal))}${x.susut_bulan?` · susut ${rp(x.susut_bulan)}/bln, nilai buku ${rp(x.nilai_buku)}`:""}</span>`,rp(x.nilai))).join("")}
      <form id="keu-modal" class="keu-form"><div class="dua"><label>Barang / modal<input id="km-nama" class="txt" maxlength="80" autocomplete="off" required></label>
        <label>Nilai (Rp)<input id="km-nilai" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <label>Usaha<select id="km-usaha" class="txt">${Object.entries(KEU_USAHA).map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select></label>
        <label>Umur pakai (bulan, boleh kosong)<input id="km-umur" class="txt" inputmode="numeric" autocomplete="off"></label></div>
        <button type="submit" class="btn ghost">Tambah modal</button></form></section>
    <section class="card"><h2>${keu.papan?"Papan tagihan pemasok":"Utang usaha"}</h2>${keuBaris("Sisa utang",rp(m.total_utang))}
      ${keu.papan?vKeuPapan():m.utang.map(x=>`<div class="keu-baris"><span>${esc(x.pihak)}<br><span class="small muted">${x.jatuh_tempo?`jatuh tempo ${esc(keuTgl(x.jatuh_tempo))} · `:""}dibayar ${rp(x.dibayar)} dari ${rp(x.jumlah)}</span></span>
        <span class="row" style="gap:6px"><b>${rp(x.sisa)}</b><button type="button" class="btn sm ghost" data-keu-utang="${x.id}">Bayar</button></span></div>`).join("")}
      <form id="keu-utang" class="keu-form"><div class="dua"><label>Kepada<input id="ku-pihak" class="txt" maxlength="80" autocomplete="off" required></label>
        <label>Jumlah (Rp)<input id="ku-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
        <label>Jatuh tempo<input id="ku-tgl" type="date" class="txt"></label></div>
        <button type="submit" class="btn ghost">Tambah utang</button></form>
      <p class="small muted">Cicilan bulanan tambahkan juga di Rencana → Tagihan rutin supaya masuk arus kas.</p></section>`:""}
    ${t?`<section class="card"><h2>Ringkasan pajak ${t.tahun}</h2>${keuBaris("Omzet setahun",rp(t.omzet_setahun))}
      ${t.bulan.map(x=>keuBaris(esc(keuBln(x.bulan)),`PBJT ${rp(x.pbjt)} · PPh ${rp(x.pph_05)}`)).join("")}<p class="small muted">${esc(t.catatan)}</p></section>`:""}
    ${n&&n.nyala?`<section class="card"><h2>Neraca sederhana</h2>${Object.entries(n.aset).map(([k,v])=>keuBaris(esc(k.replace(/_/g," ")),rp(v))).join("")}
      ${keuBaris("Total aset",rp(n.total_aset)," total")}${keuBaris("Utang usaha",keuKurang(n.kewajiban.utang_usaha))}${keuBaris("Ekuitas (milikmu)",keuMinus(n.ekuitas))}
      <p class="small muted">${esc(n.catatan)}</p></section>`:""}
    ${h?`<section class="card"><h2>Hak keuangan untuk admin</h2><p class="small muted">Admin hanya bisa MEMBACA laporan bulan yang sudah ditutup, sesuai tingkat. Tingkat 1: omzet sampai untung bersih. Tingkat 2: + bagian pemilik & kas di tangan. Tingkat 3: + modal & utang. Buku pribadi tidak pernah terbuka.</p>
      ${h.admin.length?h.admin.map(x=>`<div class="keu-baris"><span>${esc(x.nama||"Admin")}<br><span class="small muted">${x.aktif?`tingkat ${x.tingkat} sampai ${esc(keuTgl(String(x.sampai).slice(0,10)))}`:"tidak punya hak"}</span></span>
        <span class="row" style="gap:6px">${[1,2,3].map(t2=>`<button type="button" class="btn sm${x.aktif&&x.tingkat===t2?"":" ghost"}" data-keu-hak="${x.user_id}" data-t="${t2}">T${t2}</button>`).join("")}${x.aktif?`<button type="button" class="btn sm ghost" data-keu-hak="${x.user_id}" data-t="0">Cabut</button>`:""}</span></div>`).join("")
        :`<p class="small muted">Belum ada admin. Tambahkan di Karyawan &amp; peran admin.</p>`}
      <p class="small muted">Hak tertutup sendiri setelah 30 hari.</p>
      <h3>Siapa membaca laporan</h3>${h.log.length?h.log.map(x=>keuBaris(`${esc(x.nama||"Admin")} · ${esc(x.apa)}`,esc(new Date(x.at).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})))).join(""):`<p class="small muted">Belum ada.</p>`}</section>`:""}`}
// Pemegang hak keuangan (admin): hanya laporan bulan yang sudah ditutup.
async function vKeuBaca(){let r;try{r=await rpc("keu_laporan_baca",{p_bulan:keu.lapBulan?keu.lapBulan+"-01":null})}catch(e){if(KoiMfa.sesiHabis(e))throw e;return head()+`<section class="card"><h2>Keuangan</h2><p class="muted">${esc(errMsg(e))}</p></section>`}
  const pil=(r.tersedia||[]).map(b=>`<option value="${b}"${b===r.bulan?" selected":""}>${esc(keuBln(b))}</option>`).join("");
  if(!r.bulan)return head()+`<section class="card"><h2>Keuangan</h2><p class="muted">Belum ada bulan yang ditutup pemilik.</p></section>`;
  const B=r.biaya||{},kurang=(l,n)=>n?keuBaris(l,keuKurang(n)," kurang"):"";
  return head()+`<section class="card"><div class="row"><h2>Laporan ${esc(keuBln(r.bulan))}</h2><label class="keu-bulan"><select id="keu-lap-bulan" class="txt" aria-label="Pilih bulan">${pil}</select></label></div>
    <p class="small muted">Hak keuangan tingkat ${r.tingkat}. Setiap kali dibuka, pemilik bisa melihatnya.</p>
    ${keuBaris("Omzet",rp(r.omzet))}${kurang("Bahan (HPP)",r.hpp)}${keuBaris("Untung kotor",rp(r.untung_kotor))}${kurang("Gaji kru",r.gaji_kru)}
    ${Object.keys(KEU_POS).map(k=>kurang(KEU_POS[k],B[k])).join("")}${kurang("Hadiah & promo",r.promo)}${kurang("Pengeluaran kasir",r.pengeluaran_kasir)}${kurang("Belanja kas",r.belanja_kas)}
    ${kurang("PBJT",r.pbjt)}${kurang("Potongan QRIS",r.qris)}${kurang("PPh 0,5%",r.pph)}${keuBaris("Untung bersih",keuMinus(r.untung_bersih),r.untung_bersih<0?" total kurang":" total")}
    ${r.bagian_pemilik!=null?keuBaris("Bagian pemilik",keuKurang(r.bagian_pemilik)):""}${r.kas_di_tangan!=null?keuBaris("Kas di tangan",rp(r.kas_di_tangan)):""}
    ${r.modal!=null?keuBaris("Modal ditanam",rp(r.modal)):""}${r.utang!=null?keuBaris("Sisa utang usaha",rp(r.utang)):""}</section>`}
// ---------- Gelombang g: kartu skor (52 + U15), catat cepat (U1 + 48), dokumen (54), samarkan angka (U24) ----------
const KEU_WARNA={hijau:"Aman",kuning:"Perhatikan",merah:"Segera",abu:"Belum ada data"};
const KEU_DOK={sewa:"Sewa",izin:"Izin usaha",pajak:"Pajak",kontrak:"Kontrak",asuransi:"Asuransi",kendaraan:"Kendaraan",lain:"Lain-lain"};
const keuTglThn=d=>new Date(d+"T00:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"});
function vKeuAwas(){const a=keu.awas;if(!a||!a.length)return "";
  return `<section class="card" aria-live="polite"><h2>Perlu dilihat</h2><ul class="keu-skor">${a.map(x=>`<li class="keu-skor-${esc(x.warna)}"><span class="keu-titik" aria-hidden="true"></span><span class="small">${esc(x.teks)}</span></li>`).join("")}</ul></section>`}
// Layar "Dua usaha" (kolam/pantauan-pemilik.sql): total di atas, Koi & Kenari di bawah, bulan ini vs bulan lalu, maks 3 peringatan.
const KENARI_DASBOR="https://kenari.dkandco.id/produk/pemilik/";
const keuBanding=(a,b,lalu)=>{if(b==null||(!a&&!b))return "";if(!b)return `<span class="keu-banding">baru bulan ini</span>`;
  const p=Math.round((a-b)*100/Math.abs(b));return `<span class="keu-banding ${p>=0?"naik":"turun"}">${p>=0?"▲ naik":"▼ turun"} ${Math.abs(p)}% dari ${esc(lalu)}</span>`};
function vKeuDua(){const d=keu.dua;if(!d)return "";const K=d.koi,N=d.kenari,T=d.total;
  const bln=b=>keuBln(b).split(" ")[0],lalu=d.sampai_tgl?`${bln(d.lalu)} tgl 1–${d.sampai_tgl}`:bln(d.lalu);
  const angka=(l,v,b,cls="")=>`<div class="keu-dua-angka${cls}"><small>${l}</small><b>${v}</b>${b||""}</div>`;
  // batang pembanding: bulan ini (warna) vs bulan lalu (abu), panjang sebanding angka terbesar
  const batang=(ini,lal)=>{const m=Math.max(Math.abs(ini||0),Math.abs(lal||0))||1,w=v=>Math.round(Math.abs(v||0)*100/m);
    return `<div class="keu-batang" aria-hidden="true"><span class="${ini<0?"minus":""}" style="--w:${w(ini)}%"><i>${esc(bln(d.bulan))}</i></span><span class="lalu" style="--w:${w(lal)}%"><i>${esc(bln(d.lalu))}</i></span></div>`};
  const koiP=T.omzet>0?Math.round((K.omzet||0)*100/T.omzet):null;
  const sepi=!K.omzet&&!K.nota;   // Kasir belum dipakai (penjualan karavan masih di ESB)
  const ini=keu.duaBulan!=="lalu";
  return `<div class="keu-dua-periode" role="group" aria-label="Pilih bulan"><button type="button" class="btn sm${ini?"":" ghost"}" data-dua-bulan="ini" aria-pressed="${ini}">Bulan ini</button><button type="button" class="btn sm${ini?" ghost":""}" data-dua-bulan="lalu" aria-pressed="${!ini}">Bulan lalu</button></div>
    <section class="card keu-dua-total"><h2>DK &amp; Co · ${esc(keuBln(d.bulan))}</h2>
      ${angka("Untung dua usaha",keuMinus(T.untung),keuBanding(T.untung,T.untung_lalu,lalu),(T.untung<0?" kurang":"")+" besar")}
      ${batang(T.untung,T.untung_lalu)}
      <p class="small muted">Omzet gabungan <b>${rp(T.omzet)}</b>${d.sampai_tgl?` · bulan berjalan, dibanding ${esc(lalu)}`:""}</p>
      ${koiP!=null?`<div class="keu-porsi" role="img" aria-label="Porsi omzet: Koi ${koiP}%, Kenari ${100-koiP}%"><span style="--w:${koiP}%"></span></div>
        <div class="keu-porsi-ket small"><span><i class="koi"></i>Koi ${koiP}%</span><span><i class="kenari"></i>Kenari ${100-koiP}%</span></div>`:""}</section>
    ${d.awas&&d.awas.length?`<section class="card" aria-live="polite"><h2>Perlu dilihat</h2><ul class="keu-skor">${d.awas.map(x=>`<li class="keu-skor-${esc(x.warna)}"><span class="keu-titik" aria-hidden="true"></span><span class="small">${esc(x.teks)}</span></li>`).join("")}</ul>${d.awas_semua>d.awas.length?`<p class="small muted">+${d.awas_semua-d.awas.length} lagi di Laba rugi.</p>`:""}</section>`
      :`<section class="card keu-dua-aman"><p class="small"><span class="keu-titik" aria-hidden="true"></span> Tidak ada tagihan lewat atau bukti transfer yang menunggu.</p></section>`}
    <div class="keu-dua">
      <section class="card"><h2>Toko Teh Tjap Dua Koi</h2>
        ${angka("Omzet",rp(K.omzet),keuBanding(K.omzet,K.omzet_lalu,lalu))}
        ${angka("Untung bersih",keuMinus(K.untung),keuBanding(K.untung,K.untung_lalu,lalu),K.untung<0?" kurang":"")}
        <div class="keu-3"><div><small>Nota kasir</small><b>${K.nota}</b></div><div><small>Rata-rata nota</small><b>${K.nota?rp(Math.round(K.omzet/K.nota)):"—"}</b></div><div><small>Member baru</small><b>${K.member_baru}</b></div></div>
        ${sepi?`<p class="small muted keu-dua-cat">Penjualan karavan masih tercatat di ESB, jadi omzet di sini baru terisi setelah pindah ke Kasir Koi. Nota member terdaftar: ${K.nota_member}.</p>`:""}
        <button type="button" class="btn ghost keu-dua-buka" data-keu-buka="laba">Rincian Koi</button></section>
      <section class="card"><h2>Atelier Dua Kenari</h2>
        ${angka("Uang masuk",N.omzet_kosong?"belum ada":rp(N.omzet),(N.omzet_kosong?"":keuBanding(N.omzet,N.omzet_lalu,lalu))+`<span class="small muted">${N.sumber==="diketik"?`diketik pemilik (dari pesanan ${rp(N.masuk)})`:"dari Pesanan &amp; Uang Kenari"}${N.nilai_pesanan?` · nilai pesanan acara bulan ini ${rp(N.nilai_pesanan)}`:""}</span>`,N.omzet_kosong?" kurang":"")}
        ${angka("Untung (uang masuk − biaya acara)",keuMinus(N.untung),keuBanding(N.untung,N.untung_lalu,lalu)+(N.biaya?`<span class="small muted">biaya acara ${rp(N.biaya)}</span>`:""),N.untung<0?" kurang":"")}
        ${angka("Sisa tagihan klien (semua acara)",rp(N.piutang),N.lewat?`<span class="keu-banding turun">${N.lewat} lewat tempo · ${rp(N.lewat_rp)}</span>`:"",N.lewat?" kurang":"")}
        <div class="keu-3 keu-2"><div><small>Acara bulan ini</small><b>${N.acara}</b></div><div><small>Bukti transfer menunggu</small><b>${N.menunggu}</b></div></div>
        ${N.ada?"":`<p class="small muted keu-dua-cat">Data Pesanan &amp; Uang Kenari belum terbaca.</p>`}
        <a class="btn ghost keu-dua-buka" href="${KENARI_DASBOR}">${N.lewat||N.menunggu?"Tindak lanjut di dasbor Kenari":"Buka dasbor Kenari"}</a></section>
    </div>`}
const KEU_PAPAN=[["lewat","Lewat tempo"],["minggu","Minggu ini"],["nanti","Nanti"],["lunas","Lunas (60 hari)"]];
function vKeuPapan(){const b=keu.papan;
  return KEU_PAPAN.map(([k,l])=>`<h3>${l} (${b[k].length})</h3>${b[k].map(x=>`<div class="keu-baris${k==="lewat"?" kurang":""}"><span>${esc(x.pihak)}<br><span class="small muted">${x.jatuh_tempo?`jatuh tempo ${esc(keuTgl(x.jatuh_tempo))} · `:""}dibayar ${rp(x.dibayar)} dari ${rp(x.jumlah)}</span></span>
    <span class="row" style="gap:6px"><b>${rp(x.sisa)}</b>${k==="lunas"?"":`<button type="button" class="btn sm ghost" data-keu-papan-bayar="${x.id}">Bayar sebagian</button><button type="button" class="btn sm ghost" data-keu-lunas="${x.id}" aria-label="Tandai lunas ${esc(x.pihak)}">Lunas</button>`}</span></div>`).join("")||`<p class="small muted">Kosong.</p>`}`).join("")}
function vKeuPisah(){if(!keu.set||!keu.set.pisah_nyala)return "";
  return `<section class="card"><h2>Pisah belanja</h2><p class="small muted">Satu nota dibayar dari kas di tangan, isinya untuk beberapa keperluan. Bagian Koi jadi belanja usaha, Kenari jadi biaya Kenari, rumah jadi pinjaman usaha → pribadi.</p>
    <form id="keu-pisah" class="keu-form"><div class="dua"><label>Belanja apa<input id="kps-ket" class="txt" maxlength="80" autocomplete="off" required placeholder="Pasar pagi"></label>
      <label>Total nota (Rp)<input id="kps-total" class="txt" inputmode="numeric" autocomplete="off" required></label></div>
      ${[0,1,2].map(i=>`<div class="dua"><label>Untuk${i===2?" (boleh kosong)":""}<select class="txt" data-kps-ke>${Object.entries(KEU_PISAH).map(([k,l],j)=>`<option value="${k}"${j===i?" selected":""}>${l}</option>`).join("")}</select></label>
        <label>Jumlah (Rp)<input class="txt" data-kps-jml inputmode="numeric" autocomplete="off"${i<2?" required":""}></label></div>`).join("")}
      <p class="small muted" id="kps-sisa" aria-live="polite"></p>
      <button type="submit" class="btn">Simpan pisah belanja</button></form></section>`}
function vKeuJanji(){const d=keu.janji;if(!d)return "";
  return `<section class="card"><h2>Janji uang masuk</h2><p class="small muted">Cukup nama, jumlah, dan tanggal janji. Jangan tulis nomor HP atau rekening di sini.</p>
    ${d.map(x=>`<div class="keu-baris${x.lewat?" kurang":""}" style="flex-wrap:wrap"><span>${esc(x.nama)}${x.ket?` · <span class="small muted">${esc(x.ket)}</span>`:""}<br><span class="small${x.lewat?"":" muted"}">${x.lewat?"Lewat janji":"Janji"} ${esc(keuTgl(x.tanggal))}</span></span>
      <span class="row" style="gap:6px;flex-basis:100%;flex-wrap:wrap;justify-content:flex-end"><b>${rp(x.jumlah)}</b>${x.wa?`<button type="button" class="btn sm ghost" data-keu-wa="${x.id}">Salin teks WA</button>`:""}<button type="button" class="btn sm ghost" data-keu-janji="${x.id}" data-cara="masuk">Sudah masuk</button><button type="button" class="btn sm ghost" data-keu-janji="${x.id}" data-cara="batal">Batal</button></span></div>`).join("")||`<p class="small muted">Belum ada janji.</p>`}
    <form id="keu-janji" class="keu-form"><div class="dua"><label>Siapa<input id="kj-nama" class="txt" maxlength="60" autocomplete="off" required placeholder="Bu Sari"></label>
      <label>Jumlah (Rp)<input id="kj-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
      <label>Janji tanggal<input id="kj-tgl" type="date" class="txt" required></label>
      <label>Catatan (boleh kosong)<input id="kj-ket" class="txt" maxlength="120" autocomplete="off" placeholder="DP tenda"></label></div>
      <button type="submit" class="btn ghost">Catat janji</button></form></section>`}
function vKeuSkor(){const s=keu.skor;if(!s)return "";
  return `<section class="card"><h2>Kesehatan keuangan</h2><ul class="keu-skor">${s.indikator.map(x=>`<li class="keu-skor-${esc(x.warna)}"><span class="keu-titik" aria-hidden="true"></span>
    <span><span class="keu-skor-judul">${esc(x.judul)}</span><span class="small">${esc(KEU_WARNA[x.warna]||x.warna)} · ${esc(x.teks)}</span></span></li>`).join("")}</ul></section>`}
function vKeuCepat(){if(!keu.set||!keu.set.cepat_nyala)return "";const c=keu.cepat,dobel=c?c.baris.filter(x=>x.dobel).length:0;
  return `<section class="card"><h2>Catat cepat</h2><p class="small muted">Tulis beberapa belanja sekaligus, pisahkan dengan koma. Angka di bawah 1.000 dibaca ribuan: "es batu 20" berarti Rp20.000.</p>
    <form id="keu-cepat" class="keu-form"><label>Belanja yang dibayar dari kas di tangan<input id="kc-teks" class="txt" maxlength="600" autocomplete="off" placeholder="es batu 20, gas 22, parkir 2" value="${esc(keu.cepatTeks)}"></label>
      <button type="submit" class="btn ghost">Periksa dulu</button></form>
    ${c?`<div aria-live="polite">${c.baris.map(x=>x.galat?`<p class="keu-awas">"${esc(x.teks)}": ${esc(x.galat)}</p>`:keuBaris(`${esc(x.ket)}${x.dobel?` <span class="keu-tanda">mungkin sudah dicatat</span>`:""}`,rp(x.jumlah))).join("")}
      ${keuBaris("Total",rp(c.total)," total")}
      ${dobel?`<p class="keu-awas">${dobel} belanja sama persis sudah ada hari ini/kemarin. Hapus dari tulisan kalau memang sudah dicatat.</p>`:""}
      ${c.galat?"":`<button type="button" class="btn" id="keu-cepat-simpan">Catat ${c.baris.length} belanja kecil</button>`}</div>`:""}</section>`}
function vKeuDok(){const d=keu.dok;if(!d)return "";
  return `<section class="card"><h2>Dokumen penting</h2><p class="small muted">Cukup nama, tanggal habis, dan tempat simpannya. Jangan tulis nomor identitas, rekening, PIN, sandi, atau letak kunci di sini.</p>
    ${d.length?d.map(x=>`<div class="keu-baris${x.sisa_hari!=null&&x.sisa_hari<0?" kurang":""}"><span>${esc(x.nama)} · <span class="small muted">${esc(KEU_DOK[x.jenis]||x.jenis)}${x.disimpan_di?` · ${esc(x.disimpan_di)}`:""}</span><br>
      <span class="small${x.sisa_hari!=null&&x.sisa_hari<=30?"":" muted"}">${x.berlaku_sampai?`${x.sisa_hari<0?"Sudah habis":"Berlaku sampai"} ${esc(keuTglThn(x.berlaku_sampai))}${x.sisa_hari>=0&&x.sisa_hari<=30?` · ${x.sisa_hari} hari lagi`:""}`:"Tanpa tanggal habis"}</span></span>
      <button type="button" class="btn sm ghost" data-keu-dok-hapus="${x.id}" aria-label="Hapus dokumen ${esc(x.nama)}">Hapus</button></div>`).join(""):`<p class="small muted">Belum ada dokumen.</p>`}
    <form id="keu-dok" class="keu-form"><label>Nama dokumen<input id="kd-nama" class="txt" maxlength="80" autocomplete="off" required placeholder="Surat sewa Lampion Garden"></label>
      <div class="dua"><label>Jenis<select id="kd-jenis" class="txt">${Object.entries(KEU_DOK).map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select></label>
      <label>Berlaku sampai (boleh kosong)<input id="kd-tgl" class="txt" type="date"></label></div>
      <label>Disimpan di (boleh kosong)<input id="kd-simpan" class="txt" maxlength="120" autocomplete="off" placeholder="map merah di rumah / Google Drive"></label>
      <button type="submit" class="btn ghost">Simpan dokumen</button></form></section>`}
function keuSamar(on){keu.samar=on;const w=document.querySelector(".keu-isi"),b=$("keu-samar");if(w)w.classList.toggle("keu-samar",on);
  if(b){b.setAttribute("aria-pressed",String(on));b.textContent=on?"Tampilkan angka":"Samarkan angka"}}
// keluar dari aplikasi > 30 detik lalu kembali → angka disamarkan lagi
// (jeda 30 detik: pindah sebentar ke m-banking untuk menyalin angka tidak ikut tersamar)
let keuPergi=0;document.addEventListener("visibilitychange",()=>{if(document.hidden){keuPergi=Date.now();return}
  if(keuPergi&&Date.now()-keuPergi>30000&&keu.set&&keu.set.samar_nyala)keuSamar(true)});
// Ringkasan pagi dengan saran tindakan (saran 73) untuk Beranda pemilik. Gagal/tanpa SQL → kosong, Beranda tetap jalan.
async function muatSaran(){if(!owner())return null;try{return await rpc("keu_pagi")}catch(e){if(KoiMfa.sesiHabis(e))throw e;return null}}
async function vKeu(){if(!owner())return mfaOk()?vKeuBaca():head()+terkunci("Keuangan","laba rugi, kas di tangan");
  if(!mfaOk())return head()+`<section class="card"><h2>Keuangan</h2><p class="small muted">Masukkan kode 2 langkah di atas untuk membuka keuangan.</p></section>`;
  await keuMuat();
  const S=[["dua","Dua usaha"],["laba","Laba rugi"],["kas","Kas di tangan"],["rencana","Rencana"],["analisa","Analisa"],["usaha","Usaha"],["atur","Atur"]];
  return head()+`${keu.set&&keu.set.samar_nyala?`<div class="row keu-samar-bar"><button type="button" class="btn sm ghost" id="keu-samar" aria-pressed="${keu.samar}">${keu.samar?"Tampilkan angka":"Samarkan angka"}</button></div>`:""}<div class="keu-pilih" role="group" aria-label="Bagian keuangan">${S.map(([k,l])=>`<button type="button" data-keu-sub="${k}" aria-pressed="${k===keu.sub}" class="btn${k===keu.sub?"":" ghost"}">${l}</button>`).join("")}</div>
    <div class="keu-isi${keu.samar?" keu-samar":""}">${keu.galat?`<section class="card"><h2>Belum termuat</h2><p class="muted">${esc(keu.galat)}</p></section>`:keu.sub==="dua"?vKeuDua():keu.sub==="laba"?vKeuAwas()+vKeuLaba():keu.sub==="kas"?vKeuKas():keu.sub==="rencana"?vKeuSkor()+vKeuRencana():keu.sub==="analisa"?vKeuAnalisa():keu.sub==="usaha"?vKeuUsaha()+vKeuDok():vKeuAtur()}</div>`}
async function keuJalan(btn,fn){return G.sibuk(btn,(async()=>{try{await fn()}catch(e){toast(errMsg(e))}})())}
function bindKeu(){
  const ak=document.querySelector('.keu-pilih [aria-pressed="true"]');if(ak&&ak.parentElement.scrollWidth>ak.parentElement.clientWidth)ak.parentElement.scrollLeft=ak.offsetLeft-(ak.parentElement.clientWidth-ak.offsetWidth)/2;
  document.querySelectorAll("[data-dua-bulan]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.duaBulan=b.dataset.duaBulan;await render()}));
  document.querySelectorAll("[data-keu-buka]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.sub=b.dataset.keuBuka;await render()}));
  document.querySelectorAll("[data-keu-sub]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.sub=b.dataset.keuSub;keu.jenis=null;keu.selisih=null;await render()}));
  const bl=$("keu-bulan");if(bl)bl.onchange=()=>{if(!/^\d{4}-\d{2}$/.test(bl.value))return;keu.bulan=bl.value;render()};
  const fb=$("keu-biaya");if(fb)fb.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kb-jml").value);if(!n)return toast("Isi jumlah biaya.");
    keuJalan(e.submitter||e.target.querySelector('[type=submit]'),async()=>{keu.lr=await rpc("keu_biaya_tambah",{p_bulan:keu.lr.bulan+"-01",p_pos:$("kb-pos").value,p_jumlah:n,p_ket:$("kb-ket").value});toast("Biaya dicatat.");await render()})};
  document.querySelectorAll("[data-keu-biaya-hapus]").forEach(b=>b.onclick=()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin?";return}
    keuJalan(b,async()=>{await rpc("keu_biaya_hapus",{p_id:Number(b.dataset.keuBiayaHapus)});toast("Biaya dihapus.");await render()})});
  const tt=$("keu-tutup");if(tt)tt.onclick=()=>{if(!tt.dataset.ok){tt.dataset.ok=1;tt.textContent="Yakin tutup buku? Ketuk lagi";return}
    keuJalan(tt,async()=>{await rpc("keu_tutup_buku",{p_bulan:keu.lr.bulan+"-01"});G.getar("sukses");toast("Buku ditutup.");await render()})};
  document.querySelectorAll("[data-keu-jenis]").forEach(b=>b.onclick=()=>{keu.jenis=b.dataset.keuJenis;keu.ket="";render().then(()=>{const i=$("kk-jml");if(i)i.focus()})});
  document.querySelectorAll("[data-keu-kecil]").forEach(b=>b.onclick=()=>{keu.jenis="belanja_kecil";keu.ket=b.dataset.keuKecil;render().then(()=>{const i=$("kk-jml");if(i)i.focus()})});
  const kb=$("kk-batal");if(kb)kb.onclick=()=>{keu.jenis=null;render()};
  const fk=$("keu-kas");if(fk)fk.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kk-jml").value);if(!n)return toast("Isi jumlah uang.");
    const ket=keu.jenis==="belanja_kecil"?keu.ket:($("kk-ket")||{}).value||"";
    keuJalan(e.submitter||e.target.querySelector('[type=submit]'),async()=>{keu.kas=await rpc("keu_kas_catat",{p_jenis:keu.jenis,p_jumlah:n,p_ket:ket});toast(`${KEU_JENIS[keu.jenis]} ${rp(n)} dicatat.`);keu.jenis=null;await render()})};
  const fh=$("keu-hitung");if(fh)fh.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kh-jml").value);if(n==null)return toast("Isi jumlah uang.");
    keuJalan(e.submitter||e.target.querySelector('[type=submit]'),async()=>{const r=await rpc("keu_kas_hitung",{p_dihitung:n});toast(r.selisih_baru?`Selisih ${r.selisih_baru<0?"−":"+"}${rp(Math.abs(r.selisih_baru))} dicatat.`:"Cocok, tanpa selisih.");
      keu.selisih=keu.set.selisih_nyala&&r.selisih_baru&&Math.abs(r.selisih_baru)<=20000?r.selisih_baru:null;await render()})};
  document.querySelectorAll("[data-keu-kas-hapus]").forEach(b=>b.onclick=()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin?";return}
    keuJalan(b,async()=>{await rpc("keu_kas_hapus",{p_id:Number(b.dataset.keuKasHapus)});toast("Catatan dihapus.");await render()})});
  const fa=$("keu-atur");if(fa)fa.onsubmit=e=>{e.preventDefault();const p={};
    for(const i of fa.querySelectorAll("[data-keu-atur]")){const v=String(i.value).replace(/\./g,"").replace(",",".").trim();
      if(v===""||isNaN(Number(v)))return toast("Isi semua pengaturan dengan angka.");p[i.dataset.keuAtur]=Number(v)}
    keuJalan(e.submitter||e.target.querySelector('[type=submit]'),async()=>{keu.set=await rpc("keu_settings_set",{p});toast("Pengaturan disimpan.");await render()})};
  const kp=$("keu-perkiraan");if(kp)kp.onchange=()=>keuJalan(kp,async()=>{keu.set=await rpc("keu_perkiraan_set",{p_nyala:kp.checked});toast(kp.checked?"Perkiraan dinyalakan.":"Perkiraan dimatikan.")});
  const fm=$("keu-mulai");if(fm)fm.onsubmit=e=>{e.preventDefault();const n=keuAngka($("km-jml").value);if(n==null)return toast("Isi jumlah uang.");
    keuJalan(e.submitter||e.target.querySelector('[type=submit]'),async()=>{keu.set=await rpc("keu_settings_set",{p:{kas_awal:n}});toast("Kas di tangan mulai dihitung dari "+rp(n)+".");await render()})};
  const fr=$("keu-rutin");if(fr)fr.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kr-jml").value),h=keuAngka($("kr-hari").value);
    if(!n||!h)return toast("Isi jumlah dan tanggal.");
    keuJalan(e.submitter||fr.querySelector("[type=submit]"),async()=>{keu.ren=await rpc("keu_rutin_simpan",{p:{nama:$("kr-nama").value,pos:$("kr-pos").value,jumlah:n,hari:h}});toast("Tagihan rutin ditambah.");await render()})};
  document.querySelectorAll("[data-keu-bayar]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.ren=await rpc("keu_rutin_bayar",{p_id:Number(b.dataset.keuBayar)});G.getar("sukses");toast("Ditandai dibayar, masuk laba rugi.");await render()}));
  document.querySelectorAll("[data-keu-rutin-hapus]").forEach(b=>b.onclick=()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin?";return}
    keuJalan(b,async()=>{keu.ren=await rpc("keu_rutin_hapus",{p_id:Number(b.dataset.keuRutinHapus)});toast("Tagihan dihapus.");await render()})});
  const fg=$("keu-agg");if(fg)fg.onsubmit=e=>{e.preventDefault();const pct=$("ka-pct").value.trim().replace(",","."),rpv=keuAngka($("ka-rp").value);
    if(pct&&isNaN(Number(pct)))return toast("Persen harus angka.");
    keuJalan(e.submitter||fg.querySelector("[type=submit]"),async()=>{keu.ren=await rpc("keu_anggaran_set",{p_pos:$("ka-pos").value,p_pct:pct?Number(pct):null,p_rp:pct?null:rpv});toast("Anggaran disimpan.");await render()})};
  const fc=$("keu-cad");if(fc)fc.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kc-jml").value);if(!n)return toast("Isi jumlah.");
    const jenis=(e.submitter&&e.submitter.dataset.keuCad)||"sisih";
    keuJalan(e.submitter||fc.querySelector("[type=submit]"),async()=>{keu.ren=await rpc("keu_cadangan_catat",{p_jenis:jenis,p_jumlah:n,p_ket:$("kc-ket").value});toast(jenis==="sisih"?"Dana cadangan disisihkan.":"Pemakaian dana cadangan dicatat.");await render()})};
  const fs=$("keu-saldo");if(fs)fs.onsubmit=e=>{e.preventDefault();const n=keuAngka($("ks-jml").value),b=keuAngka($("ks-bln").value);if(n==null)return toast("Isi saldo.");
    keuJalan(e.submitter||fs.querySelector("[type=submit]"),async()=>{keu.ren=await rpc("keu_saldo_usaha_set",{p_jumlah:n,p_target_bulan:b||null});toast("Saldo usaha disimpan.");await render()})};
  const ct=$("keu-cocok-tgl");if(ct)ct.onchange=()=>{if(!ct.value)return;keu.cocokTgl=ct.value;render()};
  const fco=$("keu-cocok");if(fco)fco.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kco-jml").value);if(n==null)return toast("Isi jumlah diterima.");
    keuJalan(e.submitter||fco.querySelector("[type=submit]"),async()=>{keu.cocok=await rpc("keu_cocok_catat",{p_tanggal:keu.cocok.tanggal,p_metode:$("kco-met").value,p_jumlah:n,p_ket:""});toast("Uang diterima dicatat.");await render()})};
  const fsi=$("keu-sim");if(fsi)fsi.onsubmit=e=>{e.preventDefault();const v=$("ksi-var").value,h=keuAngka($("ksi-harga").value),naik=Number(String($("ksi-naik").value||"0").replace(",","."));
    if(isNaN(naik))return toast("Persen kenaikan harus angka.");
    keuJalan(e.submitter||fsi.querySelector("[type=submit]"),async()=>{if(!keu.simAll)keu.simAll=keu.sim;keu.simVar=v;
      keu.sim=await rpc("keu_simulasi",{p_variant:v?Number(v):null,p_harga_baru:v&&h?h:null,p_bahan_naik_pct:naik});await render()})};
  document.querySelectorAll("[data-keu-draf]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{const ok=b.dataset.ok==="1";keu.draf=await rpc("keu_draf_putus",{p_id:Number(b.dataset.keuDraf),p_setuju:ok});toast(ok?"Disetujui, masuk buku.":"Ditolak.");await render()}));
  document.querySelectorAll("[data-keu-pinjam]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.pinjam=await rpc("keu_pinjam_selesai",{p_id:Number(b.dataset.keuPinjam),p_cara:b.dataset.cara});toast("Pinjaman diselesaikan.");await render()}));
  const fp=$("keu-pinjam");if(fp)fp.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kp-jml").value);if(!n)return toast("Isi jumlah.");
    keuJalan(e.submitter||fp.querySelector("[type=submit]"),async()=>{keu.pinjam=await rpc("keu_pinjam_catat",{p_arah:$("kp-arah").value,p_jumlah:n,p_ket:$("kp-ket").value});toast("Pinjaman dicatat.");await render()})};
  const fac=$("keu-acara");if(fac)fac.onsubmit=e=>{e.preventDefault();if(!$("ka-tgl").value)return toast("Isi tanggal acara.");
    const p={nama:$("ka-nama").value,tanggal:$("ka-tgl").value,honor_kru:keuAngka($("ka-kru").value)||0,bahan:keuAngka($("ka-bahan").value)||0,transport:keuAngka($("ka-trans").value)||0};
    keuJalan(e.submitter||fac.querySelector("[type=submit]"),async()=>{keu.usaha.a=await rpc("keu_acara_simpan",{p});toast("Biaya acara disimpan.");await render()})};
  const fkn=$("keu-kenari");if(fkn)fkn.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kn-jml").value),b=$("kn-bln").value;if(n==null||!/^\d{4}-\d{2}$/.test(b))return toast("Isi bulan dan omzet.");
    keuJalan(e.submitter||fkn.querySelector("[type=submit]"),async()=>{keu.usaha.a=await rpc("keu_kenari_omzet_set",{p_bulan:b+"-01",p_jumlah:n});keu.usaha.g=await rpc("keu_gabungan");toast(`Omzet Kenari ${keuBln(b)} disimpan.`);await render()})};
  document.querySelectorAll("[data-keu-papan-bayar]").forEach(b=>b.onclick=()=>{const n=keuAngka(prompt("Bayar berapa (Rp)?")||"");if(!n)return;
    keuJalan(b,async()=>{keu.papan=await rpc("keu_papan_bayar",{p_id:Number(b.dataset.keuPapanBayar),p_jumlah:n});keu.usaha.m=await rpc("keu_modal_daftar");toast("Pembayaran dicatat.");await render()})});
  document.querySelectorAll("[data-keu-lunas]").forEach(b=>b.onclick=()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin lunas?";b.removeAttribute("aria-label");return}
    keuJalan(b,async()=>{keu.papan=await rpc("keu_utang_lunas",{p_id:Number(b.dataset.keuLunas)});keu.usaha.m=await rpc("keu_modal_daftar");G.getar("sukses");toast("Ditandai lunas.");await render()})});
  document.querySelectorAll("[data-keu-alasan]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.kas=await rpc("keu_kas_alasan",{p_id:null,p_alasan:b.dataset.keuAlasan});keu.selisih=null;toast("Alasan dicatat.");await render()}));
  const fps=$("keu-pisah");if(fps){const hitungSisa=()=>{const t=keuAngka($("kps-total").value)||0,j=[...fps.querySelectorAll("[data-kps-jml]")].reduce((a,i)=>a+(keuAngka(i.value)||0),0),el=$("kps-sisa");
      if(el)el.textContent=t?(t===j?"Pas dengan total nota.":`${t>j?"Kurang":"Lebih"} ${rp(Math.abs(t-j))} dari total nota.`):"";return t===j&&t>0};
    fps.oninput=hitungSisa;
    fps.onsubmit=e=>{e.preventDefault();if(!hitungSisa())return toast("Jumlah bagian harus pas dengan total nota.");
      const jm=[...fps.querySelectorAll("[data-kps-jml]")].map(i=>keuAngka(i.value)),ke=[...fps.querySelectorAll("[data-kps-ke]")].map(x=>x.value).filter((_,i)=>jm[i]),
        jml=jm.filter(Boolean);
      if(new Set(ke).size!==ke.length)return toast("Tiap bagian harus untuk keperluan berbeda.");
      const p={total:keuAngka($("kps-total").value),ket:$("kps-ket").value,baris:ke.map((k,i)=>({ke:k,jumlah:jml[i]}))};
      keuJalan(e.submitter||fps.querySelector("[type=submit]"),async()=>{const r=await rpc("keu_pisah_simpan",{p});keu.kas=r;
        keu.pinjam=await rpc("keu_pinjam_daftar").catch(()=>keu.pinjam);G.getar("sukses");toast("Belanja dipisah dan dicatat.");await render()})}}
  const fj=$("keu-janji");if(fj)fj.onsubmit=e=>{e.preventDefault();const n=keuAngka($("kj-jml").value);if(!n||!$("kj-tgl").value)return toast("Isi jumlah dan tanggal janji.");
    keuJalan(e.submitter||fj.querySelector("[type=submit]"),async()=>{keu.janji=await rpc("keu_janji_simpan",{p_nama:$("kj-nama").value,p_jumlah:n,p_tanggal:$("kj-tgl").value,p_ket:$("kj-ket").value});toast("Janji dicatat.");await render()})};
  document.querySelectorAll("[data-keu-janji]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.janji=await rpc("keu_janji_selesai",{p_id:Number(b.dataset.keuJanji),p_cara:b.dataset.cara});toast(b.dataset.cara==="masuk"?"Ditandai sudah masuk. Catat uangnya di tempatnya.":"Janji dibatalkan.");await render()}));
  document.querySelectorAll("[data-keu-wa]").forEach(b=>b.onclick=async()=>{const x=(keu.janji||[]).find(y=>String(y.id)===b.dataset.keuWa);if(!x||!x.wa)return;
    try{await navigator.clipboard.writeText(x.wa);toast("Teks WA disalin. Tempel di chat, kirim sendiri.")}catch(_){prompt("Salin teks ini:",x.wa)}});
  const fmo=$("keu-modal");if(fmo)fmo.onsubmit=e=>{e.preventDefault();const nilai=keuAngka($("km-nilai").value);if(!nilai)return toast("Isi nilai.");
    keuJalan(e.submitter||fmo.querySelector("[type=submit]"),async()=>{keu.usaha.m=await rpc("keu_modal_tambah",{p_nama:$("km-nama").value,p_nilai:nilai,p_usaha:$("km-usaha").value,p_umur_bulan:keuAngka($("km-umur").value)});toast("Modal dicatat.");await render()})};
  const fu=$("keu-utang");if(fu)fu.onsubmit=e=>{e.preventDefault();const n=keuAngka($("ku-jml").value);if(!n)return toast("Isi jumlah.");
    keuJalan(e.submitter||fu.querySelector("[type=submit]"),async()=>{keu.usaha.m=await rpc("keu_utang_tambah",{p_pihak:$("ku-pihak").value,p_jumlah:n,p_jatuh_tempo:$("ku-tgl").value||null});toast("Utang dicatat.");await render()})};
  document.querySelectorAll("[data-keu-utang]").forEach(b=>b.onclick=()=>{const n=keuAngka(prompt("Bayar berapa (Rp)?")||"");if(!n)return;
    keuJalan(b,async()=>{keu.usaha.m=await rpc("keu_utang_bayar",{p_id:Number(b.dataset.keuUtang),p_jumlah:n});toast("Pembayaran utang dicatat.");await render()})});
  document.querySelectorAll("[data-keu-hak]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{const t=Number(b.dataset.t);
    keu.usaha.h=await rpc("keu_hak_set",{p_user:b.dataset.keuHak,p_tingkat:t||null,p_hari:30});toast(t?`Hak keuangan tingkat ${t} untuk 30 hari.`:"Hak keuangan dicabut.");await render()}));
  document.querySelectorAll("[data-keu-sakelar]").forEach(c=>c.onchange=()=>keuJalan(c,async()=>{keu.set=await rpc("keu_sakelar_set",{p_nama:c.dataset.keuSakelar,p_nyala:c.checked});if(c.dataset.keuSakelar==="samar")keu.samar=c.checked;toast("Pengaturan disimpan.");await render()}));
  const sm=$("keu-samar");if(sm)sm.onclick=()=>keuSamar(!keu.samar);
  const fcp=$("keu-cepat");if(fcp)fcp.onsubmit=e=>{e.preventDefault();const t=$("kc-teks").value.trim();if(!t)return toast("Tulis belanjanya dulu.");
    keuJalan(e.submitter||fcp.querySelector("[type=submit]"),async()=>{keu.cepatTeks=t;keu.cepat=await rpc("keu_kas_cepat",{p_teks:t,p_simpan:false});await render()})};
  const kcs=$("keu-cepat-simpan");if(kcs)kcs.onclick=()=>keuJalan(kcs,async()=>{const r=await rpc("keu_kas_cepat",{p_teks:keu.cepatTeks,p_simpan:true});
    keu.kas=r;keu.cepat=null;keu.cepatTeks="";G.getar("sukses");toast(`${r.dicatat} belanja kecil dicatat.`);await render()});
  const fd=$("keu-dok");if(fd)fd.onsubmit=e=>{e.preventDefault();
    keuJalan(e.submitter||fd.querySelector("[type=submit]"),async()=>{keu.dok=await rpc("keu_dokumen_simpan",{p:{nama:$("kd-nama").value,jenis:$("kd-jenis").value,berlaku_sampai:$("kd-tgl").value||null,disimpan_di:$("kd-simpan").value}});toast("Dokumen disimpan.");await render()})};
  document.querySelectorAll("[data-keu-dok-hapus]").forEach(b=>b.onclick=()=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Yakin?";return}
    keuJalan(b,async()=>{keu.dok=await rpc("keu_dokumen_hapus",{p_id:Number(b.dataset.keuDokHapus)});toast("Dokumen dihapus.");await render()})});
  const lb=$("keu-lap-bulan");if(lb)lb.onchange=()=>{keu.lapBulan=lb.value;render()};
}
return {vKeu,bindKeu,muatSaran};
};
