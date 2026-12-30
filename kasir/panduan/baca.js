// Pembaca panduan terkunci. ambil(hal, langkah) => {isi, nama, jam, ubah}. buat(isi, r, hal, langkah) dipanggil sesudah satu langkah tampil.
// Isi hanya ada di layar selama dibaca: tidak disimpan di HP, dan langkah lain tidak ikut terkirim.
export function pembaca(wadah,ambil,{detik=20,buat}={}){
  let jam,urut=0,sunting=false,pakai={nama:"",jam:""};
  const pesan={"Absen masuk":["Absen masuk dulu","Panduan terbuka selama kamu bekerja."],"sedang ditutup":["Panduan sedang ditutup","Tanya pemilik."],"Terlalu banyak":["Istirahat sebentar","Terlalu banyak langkah dibuka. Coba lagi nanti."],"Khusus karyawan":["Khusus karyawan","Masuk di Kasir dulu. Panduan terbuka sesudah pemilik menyetujui."],"schema cache":["Panduan belum dipasang","Tanya pemilik."],"Halaman tidak ada":["Panduan belum diisi","Tanya pemilik."]};
  const cap=document.createElement("div");cap.className="cap";cap.setAttribute("aria-hidden","true");
  const tandai=r=>{if(r.nama===pakai.nama&&r.jam===pakai.jam)return;pakai=r;
    const s=document.createElementNS("http://www.w3.org/2000/svg","svg"),el=(n,a,t)=>{const e=document.createElementNS(s.namespaceURI,n);for(const k in a)e.setAttribute(k,a[k]);if(t)e.textContent=t;return e};  // textContent: nama tidak bisa menjadi kode
    s.setAttribute("width","100%");s.setAttribute("height","100%");const d=el("defs",{}),p=el("pattern",{id:"cap-pola",width:230,height:120,patternUnits:"userSpaceOnUse",patternTransform:"rotate(-20)"});
    p.append(el("text",{x:10,y:40},r.nama.slice(0,18)),el("text",{x:10,y:62},r.jam));d.append(p);s.append(d,el("rect",{width:"100%",height:"100%",fill:"url(#cap-pola)"}));cap.replaceChildren(s)};
  const tutup=()=>{clearTimeout(jam);sunting=false;wadah.querySelectorAll("li.lihat").forEach(x=>{x.classList.remove("lihat");x.querySelector(".isi").replaceChildren()})};
  const gagal=(e,di)=>{const k=Object.keys(pesan).find(x=>String(e.message).includes(x)),[j,t]=pesan[k]||["Belum bisa dibuka","Periksa internet, lalu coba lagi."],b=document.createElement("div");
    b.className="tertutup";b.setAttribute("role","alert");const h=document.createElement("h2"),p=document.createElement("p"),u=document.createElement("button");h.textContent=j;p.textContent=t;u.type="button";u.textContent="Coba lagi";u.onclick=()=>buka(di);b.append(h,p,u);wadah.replaceChildren(b)};
  // Tulisan dan gambar dari pemilik ditempel sebagai teks biasa, tidak pernah sebagai kode.
  const tempel=(i,u)=>{if(!u)return;const h=i.querySelector("h3");if(u.judul&&h)h.textContent=u.judul;let g=i.querySelector("img"),p=i.querySelector(":scope>p");
    if(u.gambar){if(!g){g=new Image();(i.querySelector(".kepala")||i.firstChild).after(g)}g.removeAttribute("width");g.removeAttribute("height");g.src=u.gambar}
    if(g)g.alt=h?h.textContent:"";if(u.teks){if(!p){p=document.createElement("p");i.append(p)}p.textContent=u.teks}};
  async function buka(hal){const n=++urut;tutup();wadah.setAttribute("aria-busy","true");
    try{const r=await ambil(hal,0);if(n!==urut)return;wadah.innerHTML=r.isi;tandai(r);wadah.querySelectorAll("li[data-l]").forEach(x=>langkah(x,hal));scrollTo(0,0)}
    catch(e){if(n===urut)gagal(e,hal)}finally{if(n===urut)wadah.removeAttribute("aria-busy")}}
  function langkah(x,hal){const l=+x.dataset.l,g=x.dataset.g==="1",b=document.createElement("button"),i=document.createElement("div");b.type="button";b.className="tirai";
    const c=document.createElement("b"),t=document.createElement("span");c.textContent=g?"!":l;t.textContent=g?"Kalau gagal: ketuk untuk lihat":"Ketuk untuk lihat langkah "+l;b.append(c,t);i.className="isi";x.append(b,i);
    b.onclick=async()=>{const n=urut;b.disabled=true;try{const r=await ambil(hal,l);if(n!==urut)return;tutup();tandai(r);i.innerHTML='<div class="sisa"></div>'+r.isi;i.firstChild.style.animationDuration=detik+"s";x.classList.add("lihat");tempel(i,r.ubah);x.scrollIntoView({block:"start"});jam=setTimeout(tutup,detik*1e3);if(buat)buat(i,r,hal,l,{diam:()=>{clearTimeout(jam);sunting=true;i.firstChild.remove()},ulang:()=>{sunting=false;b.click()}})}
      catch(e){if(n===urut)gagal(e,hal)}finally{b.disabled=false}}}
  wadah.addEventListener("click",e=>{const a=e.target.closest('a[href^="#"]');if(a){e.preventDefault();buka(a.hash.slice(1))}});
  document.addEventListener("visibilitychange",()=>{document.body.classList.toggle("gelap",document.hidden);if(document.hidden&&!sunting)tutup()});addEventListener("pagehide",tutup);
  wadah.after(cap);buka("depan")}
