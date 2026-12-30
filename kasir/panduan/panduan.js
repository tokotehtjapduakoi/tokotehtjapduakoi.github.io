// Halaman Panduan di Kasir: masuk dengan akun Kasir yang sama. Isi datang dari database (kasir/panduan.sql), tidak ada di berkas website.
import {pembaca} from "./baca.js";
const C=window.KASIR_CONFIG,wadah=document.getElementById("panduan"),el=(n,a={},t)=>{const e=Object.assign(document.createElement(n),a);if(t)e.textContent=t;return e};
const admin=(()=>{try{return sessionStorage.getItem("koi.dariAdmin")==="1"}catch(e){return false}})();
const sb=window.supabase&&window.supabase.createClient(C.supabaseUrl,C.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:admin?"kolamkoi-admin-auth":"kasir-auth"}});
async function rpc(fn,a){const {data,error}=await sb.rpc(fn,a);if(error)throw new Error(error.code==="PGRST202"?"schema cache":error.message);return data}
const ambil=async(hal,langkah)=>{const {data}=await sb.auth.getSession();if(!data.session)throw new Error("Khusus karyawan");return rpc("pos_panduan_buka",{p_hal:hal,p_langkah:langkah})};
// Foto pemilik diperkecil dulu di HP: lebar 760, JPEG.
async function kecil(f){const u=URL.createObjectURL(f);try{const i=new Image();i.src=u;await i.decode();const c=document.createElement("canvas"),s=Math.min(1,760/i.naturalWidth);c.width=i.naturalWidth*s;c.height=i.naturalHeight*s;
  const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);return c.toDataURL("image/jpeg",.8)}finally{URL.revokeObjectURL(u)}}
// Pemilik saja (server juga memeriksa): ganti tulisan atau gambar satu langkah, atau kembalikan.
function buat(isi,r,hal,l,{diam,ulang}){if(!r.pemilik)return;
  const k=el("div",{className:"atur-p"}),salah=el("p",{className:"err"}),tombol=el("div"),ubah=el("button",{type:"button"},"Ubah langkah ini"),balik=el("button",{type:"button"},"Kembalikan sebelumnya");salah.setAttribute("role","alert");
  const kirim=async f=>{k.querySelectorAll("button").forEach(b=>b.disabled=true);salah.textContent="";try{await f();ulang()}catch(e){salah.textContent=/Failed|fetch|network/i.test(e.message)?"Internet putus. Coba lagi.":e.message;k.querySelectorAll("button").forEach(b=>b.disabled=false)}};
  balik.onclick=()=>kirim(()=>rpc("pos_panduan_balik",{p_hal:hal,p_langkah:l}));tombol.append(ubah);if(r.ada_lama)tombol.append(balik);k.append(tombol,salah);isi.append(k);
  ubah.onclick=()=>{diam();const u=r.ubah||{},h=isi.querySelector("h3"),p=isi.querySelector(":scope>p"),kotak=(n,t,a)=>{const x=el("label",{},n);x.append(el(t,a));return x};
    const j=kotak("Judul","input",{maxLength:120,value:h?h.textContent:""}),t=kotak("Penjelasan","textarea",{maxLength:300,rows:3,value:p?p.textContent:""}),g=kotak("Ganti gambar (boleh kosong)","input",{type:"file",accept:"image/*"});
    const simpan=el("button",{type:"button",className:"utama"},"Simpan"),batal=el("button",{type:"button"},"Batal"),b=el("div");b.append(simpan,batal);k.replaceChildren(j,t,g,b,salah);batal.onclick=ulang;
    simpan.onclick=()=>kirim(async()=>{const f=g.lastChild.files[0];let foto=u.gambar||null;if(f)try{foto=await kecil(f)}catch(e){throw new Error("Gambarnya tidak bisa dibaca. Pilih foto lain.")}
      await rpc("pos_panduan_ubah",{p_hal:hal,p_langkah:l,p_judul:j.lastChild.value,p_teks:t.lastChild.value,p_gambar:foto})});j.lastChild.focus()}}
if(sb)pembaca(wadah,ambil,{buat});
