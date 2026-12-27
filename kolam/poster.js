/* Poster QR A6 "Daftar Kolam Koi": QR menuju ./?daftar=1 (layar daftar langsung terbuka).
   Angka Paket Sambutan & perk dibaca dari kk_program / kk_perk (boleh dibaca tanpa login). Gagal dibaca = teks draf di HTML tetap. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const HARI=["","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
const tujuan=new URL("./?daftar=1",location.href).href;
$("qr").innerHTML=qrKoi(tujuan,"Kode QR menuju halaman daftar Kolam Koi");
$("alamat").textContent=tujuan.replace(/^https?:\/\//,"").replace(/\?daftar=1$/,"").replace(/\/$/,"");
$("cetak").onclick=()=>print();
const C=window.KOLAM_CONFIG||{};
if(!C.supabaseUrl||!window.supabase)return;
const sb=window.supabase.createClient(C.supabaseUrl,C.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false}});
Promise.all([sb.from("kk_program").select("key,value").in("key",["sambutan_poin","sambutan_tarikan","sambutan_kartu","sambutan_sampai"]),
  sb.from("kk_perk").select("hari,judul,aktif").order("hari")]).then(([g,p])=>{
  if(g.data&&g.data.length){const v=Object.fromEntries(g.data.map(x=>[x.key,x.value]));
    const isi=[v.sambutan_poin>0?v.sambutan_poin+" poin":"",v.sambutan_tarikan>0?v.sambutan_tarikan+" tarikan gacha":"",v.sambutan_kartu>0?"kartu Kohaku":""].filter(Boolean);
    const hariIni=Number(new Date(Date.now()+8*36e5).toISOString().slice(0,10).replace(/-/g,"")); // WITA
    if(!v.sambutan_sampai||hariIni>v.sambutan_sampai||!isi.length)$("sambut").hidden=true;
    else{$("sambut").hidden=false;$("sambut-isi").textContent=isi.join(" + ")+" · daftar sebelum "+new Date(String(v.sambutan_sampai).replace(/(\d{4})(\d\d)(\d\d)/,"$1-$2-$3")+"T00:00:00")
      .toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"})}}
  if(p.data){const a=p.data.filter(x=>x.aktif);$("perk").hidden=!a.length;const m=new Map();a.forEach(x=>m.set(x.judul,[...(m.get(x.judul)||[]),x.hari])); // satu perk bisa datang satu baris per hari
    $("perk").textContent=[...m].map(([j,h])=>(h.length===7?"Setiap hari":h.map(x=>HARI[x]).join(", "))+" "+j.toLowerCase()).join(" · ")}
}).catch(()=>{});
})();
