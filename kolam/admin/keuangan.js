/* Keuangan pemilik (kolam/keuangan.sql) · tab "Keuangan" di Admin Kolam Koi, KHUSUS PEMILIK + 2 langkah (server menolak yang lain).
   Dimuat sebelum admin.js. admin.js terbungkus fungsi, jadi alatnya diserahkan lewat koiKeuangan({...}) dan dikembalikan {vKeu,bindKeu}. */
window.koiKeuangan=function({$,G,esc,rp,rpc,toast,errMsg,head,render,owner,mfaOk,terkunci,tglWita}){
let keu={sub:"laba",draf:null,pinjam:null,ren:null,ana:null,cocok:null,menu:null,sim:null,simVar:"",cocokTgl:null,bulan:null,lr:null,kas:null,minggu:null,set:null,jenis:null,ket:"",galat:null};
const KEU_JENIS={setor:"Setor ke rekening",belanja_usaha:"Belanja usaha",balik_laci:"Balik ke laci",ambil_pribadi:"Ambil pribadi",
  belanja_kecil:"Belanja kecil",hitung:"Hasil hitung",ambil_laci:"Ambil dari laci"};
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
  try{if(keu.sub==="laba"){const b=keu.bulan||keuBulanIni();[keu.lr,keu.minggu]=await Promise.all([rpc("keu_laba_rugi",{p_bulan:b+"-01"}),rpc("keu_mingguan")])}
    else if(keu.sub==="kas")[keu.kas,keu.draf,keu.pinjam]=await Promise.all([rpc("keu_kas_status"),rpc("keu_draf_daftar").catch(()=>null),rpc("keu_pinjam_daftar").catch(()=>null)]);else if(keu.sub==="rencana")keu.ren=await rpc("keu_rencana");else if(keu.sub==="analisa"){[keu.ana,keu.cocok,keu.menu]=await Promise.all([rpc("keu_analisa",{p_hari:30}),rpc("keu_cocok_hari",{p_tanggal:keu.cocokTgl||tglWita(-1)}),rpc("pos_menu_margin",{p_days:30}).catch(()=>null)]);if(!keu.sim)keu.sim=await rpc("keu_simulasi",{})}else keu.set=await rpc("keu_settings_get")}
  catch(e){if(KoiMfa.sesiHabis(e))throw e;keu.galat=errMsg(e)}}
const keuBaris=(l,n,cls="")=>`<div class="keu-baris${cls}"><span>${l}</span><b>${n}</b></div>`;
function vKeuLaba(){const r=keu.lr,m=keu.minggu;if(!r)return "";
  const B=r.biaya||{},kurang=(l,n)=>n?keuBaris(l,"−"+rp(n)," kurang"):"";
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
        ${keuBaris("Untung bersih",(r.untung_bersih<0?"−":"")+rp(Math.abs(r.untung_bersih))," total")}
        ${keuBaris(`Bagian pemilik${r.sudah_diambil?` <span class="small muted">sudah diambil ${rp(r.sudah_diambil)}</span>`:""}`,"−"+rp(r.bagian_pemilik))}
        ${keuBaris(`Dana cadangan (${r.cadangan_pct}%)`,"−"+rp(r.cadangan))}${keuBaris("Tetap di usaha",(r.tetap_di_usaha<0?"−":"")+rp(Math.abs(r.tetap_di_usaha)))}</div>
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
      ${tunaiPct!=null?keuBaris("Tunai vs non-tunai minggu ini",`${tunaiPct}% · ${100-tunaiPct}%`):""}</section>
    ${keu.pinjam?`<section class="card"><h2>Pinjam antar kantong</h2>
      ${keuBaris("Usaha dipinjam untuk pribadi",rp(keu.pinjam.usaha_ke_pribadi))}${keuBaris("Pribadi menalangi usaha",rp(keu.pinjam.pribadi_ke_usaha))}
      ${keu.pinjam.terbuka.map(x=>`<div class="keu-baris"><span>${x.arah==="ke_pribadi"?"Usaha → pribadi":"Pribadi → usaha"}${x.ket?` · <span class="small muted">${esc(x.ket)}</span>`:""}<br><span class="small muted">${esc(keuTgl(x.tanggal))}</span></span>
        <span class="row" style="gap:6px"><b>${rp(x.jumlah)}</b><button type="button" class="btn sm ghost" data-keu-pinjam="${x.id}" data-cara="kembali">Sudah kembali</button><button type="button" class="btn sm ghost" data-keu-pinjam="${x.id}" data-cara="diakui">${x.arah==="ke_pribadi"?"Jadi bagian pemilik":"Jadi modal"}</button></span></div>`).join("")}
      <form id="keu-pinjam" class="keu-form"><div class="dua"><label>Arah<select id="kp-arah" class="txt"><option value="ke_pribadi">Usaha → pribadi</option><option value="ke_usaha">Pribadi → usaha</option></select></label>
        <label>Jumlah (Rp)<input id="kp-jml" class="txt" inputmode="numeric" autocomplete="off" required></label></div>
        <label>Keterangan (boleh kosong)<input id="kp-ket" class="txt" maxlength="120" autocomplete="off"></label>
        <button type="submit" class="btn ghost">Catat pinjaman</button></form></section>`:""}
    <section class="card"><h2>Riwayat</h2>${(k.riwayat||[]).length?k.riwayat.map(x=>`<div class="keu-baris"><span>${esc(KEU_JENIS[x.jenis]||x.jenis)}${x.ket?` · <span class="small muted">${esc(x.ket)}</span>`:""}<br><span class="small muted">${esc(keuTgl(x.tanggal))}</span></span>
      <span class="row" style="gap:8px"><b>${x.jenis==="ambil_laci"?"+":x.jenis==="hitung"?(x.jumlah<0?"−":"+"):"−"}${rp(Math.abs(x.jumlah))}</b>${x.id?`<button type="button" class="btn sm ghost" data-keu-kas-hapus="${x.id}" aria-label="Hapus catatan ${esc(KEU_JENIS[x.jenis]||x.jenis)}">Hapus</button>`:""}</span></div>`).join(""):`<p class="small muted">Belum ada. Uang yang kamu ambil dari laci di Kasir otomatis masuk ke sini.</p>`}</section>`}
function vKeuAtur(){const s=keu.set;if(!s)return "";
  return `<section class="card"><h2>Atur keuangan</h2><form id="keu-atur" class="keu-form">
    ${KEU_ATUR.map(([k,l,ket])=>`<label>${l}<input data-keu-atur="${k}" class="txt" inputmode="decimal" autocomplete="off" value="${esc(String(s[k]))}">${ket?`<span class="small muted">${ket}</span>`:""}</label>`).join("")}
    <button type="submit" class="btn">Simpan pengaturan</button></form></section>
    <section class="card"><h2>Mulai hitung kas di tangan</h2><p class="small muted">Isi uang tunai yang kamu pegang sekarang. Ambil dari laci sebelum ini tidak dihitung lagi (catatan lama tetap tersimpan).</p>
      <form id="keu-mulai" class="keu-form"><label>Uang di tangan sekarang (Rp)<input id="km-jml" class="txt" inputmode="numeric" autocomplete="off" required></label>
      <button type="submit" class="btn ghost">Mulai dari jumlah ini</button></form></section>
    <section class="card"><h2>Fitur tambahan</h2><label class="cek"><input type="checkbox" id="keu-perkiraan" ${s.perkiraan_nyala!==false?"checked":""}><span><b>Perkiraan penjualan 7 hari</b><span class="small muted">Muncul sendiri setelah ada 28 hari data Kasir.</span></span></label></section>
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
// Ringkasan pagi dengan saran tindakan (saran 73) untuk Beranda pemilik. Gagal/tanpa SQL → kosong, Beranda tetap jalan.
async function muatSaran(){if(!owner())return null;try{return await rpc("keu_pagi")}catch(e){if(KoiMfa.sesiHabis(e))throw e;return null}}
async function vKeu(){if(!owner())return head()+terkunci("Keuangan","laba rugi, kas di tangan");
  if(!mfaOk())return head()+`<section class="card"><h2>Keuangan</h2><p class="small muted">Masukkan kode 2 langkah di atas untuk membuka keuangan.</p></section>`;
  await keuMuat();
  const S=[["laba","Laba rugi"],["kas","Kas di tangan"],["rencana","Rencana"],["analisa","Analisa"],["atur","Atur"]];
  return head()+`<div class="keu-pilih" role="group" aria-label="Bagian keuangan">${S.map(([k,l])=>`<button type="button" data-keu-sub="${k}" aria-pressed="${k===keu.sub}" class="btn${k===keu.sub?"":" ghost"}">${l}</button>`).join("")}</div>
    ${keu.galat?`<section class="card"><h2>Belum termuat</h2><p class="muted">${esc(keu.galat)}</p></section>`:keu.sub==="laba"?vKeuLaba():keu.sub==="kas"?vKeuKas():keu.sub==="rencana"?vKeuRencana():keu.sub==="analisa"?vKeuAnalisa():vKeuAtur()}`}
async function keuJalan(btn,fn){return G.sibuk(btn,(async()=>{try{await fn()}catch(e){toast(errMsg(e))}})())}
function bindKeu(){
  document.querySelectorAll("[data-keu-sub]").forEach(b=>b.onclick=()=>keuJalan(b,async()=>{keu.sub=b.dataset.keuSub;keu.jenis=null;await render()}));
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
    keuJalan(e.submitter||e.target.querySelector('[type=submit]'),async()=>{const r=await rpc("keu_kas_hitung",{p_dihitung:n});toast(r.selisih_baru?`Selisih ${r.selisih_baru<0?"−":"+"}${rp(Math.abs(r.selisih_baru))} dicatat.`:"Cocok, tanpa selisih.");await render()})};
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
}
return {vKeu,bindKeu,muatSaran};
};
