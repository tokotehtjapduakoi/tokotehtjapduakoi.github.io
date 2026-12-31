/* Service worker Kasir: halaman, skrip, dan font disimpan di HP supaya kasir tetap terbuka tanpa internet.
   - Berkas kasir/*, kolam/mfa.js, kolam/vendor/* : JARINGAN DULU (batas ~3 detik), cache sebagai cadangan.
     Setiap respons jaringan yang berhasil memperbarui cache; offline atau lambat -> salinan cache. Jadi setelah deploy, pembukaan berikutnya langsung memakai versi baru.
   - Font: dari cache dulu (nama berkas sudah berversi), jaringan hanya bila belum ada.
   - Lainnya (Supabase *.supabase.co, API di luar folder kasir/): tidak disentuh, selalu lewat jaringan.
   Ganti CACHE (kasir-v2, ...) bila daftar INTI berubah atau cache lama perlu dibuang. */
const CACHE="kasir-v123";
const INTI=["./","kasir.css","config.js","kode.js","cetak.js","foto.js","antrean.js","email-cepat.js","kasir.js","ultah.js","../kolam/mfa.js","../kolam/masuk-google.js","stok.js","menu-atur.js","pemilik.js","printer2.js","layar.js","tampilan.js","layar-pelanggan.html","layar-pelanggan.js","manifest.webmanifest","ikon.svg","ikon-180.png","ikon-192.png","nota-logo.png","../assets/adegan/bukti.svg?v=1","../assets/adegan/bukti-kecil.svg?v=1","../assets/adegan/bukti-kosong.svg?v=1","../assets/barang/stok.svg","../assets/adegan/b-input.svg?v=1","../assets/adegan/b-buat.svg?v=1","../assets/adegan/b-habis.svg?v=1","../assets/adegan/b-dobel.svg?v=1","../assets/adegan/b-lain.svg?v=1","../assets/adegan/b-sudah.svg?v=1","../assets/adegan/b-belum.svg?v=1","../assets/adegan/b-kembali.svg?v=1","../assets/adegan/b-beres.svg?v=1","../assets/adegan/masuk-tunggu.svg?v=1","../assets/adegan/masuk-tolak.svg?v=1","../assets/adegan/masuk-kunci.svg?v=1","../assets/adegan/masuk-selesai.svg?v=1","../assets/adegan/masuk-buka.svg?v=1","../assets/adegan/k-laci.svg?v=1","../assets/adegan/k-foto-laci.svg?v=1","../assets/adegan/k-foto-rak.svg?v=1","../assets/adegan/k-ganti.svg?v=1","../assets/adegan/k-tutup.svg?v=1","../assets/adegan/k-keluar.svg?v=1","../assets/adegan/k-buang.svg?v=1","../assets/adegan/k-timbang.svg?v=1","../assets/adegan/kucing-duduk.svg","../assets/adegan/kucing-nota.svg","../assets/koi/kolam/kohaku.webp","../assets/koi/kolam/tancho.webp","../assets/koi/kolam/ogon.webp","../assets/adegan/k-beres.svg?v=1","../assets/adegan/k-masuk.svg?v=1","../assets/adegan/k-produksi.svg?v=1","../assets/adegan/k-resep.svg?v=1","../assets/adegan/k-selisih.svg?v=1","qr-karavan.png",
  "../kolam/vendor/supabase-2.45.4.js","../kolam/vendor/qrcode-generator-1.4.4.js","../favicon.ico","../anti-bingkai.js","../booth/cetak.js","../booth/r2.js"];
const LINGKUP=new URL("./",self.registration.scope);
const VENDOR=new URL("../kolam/vendor/",LINGKUP).pathname;
const MFA=new URL("../kolam/mfa.js",LINGKUP).pathname;
const GOOGLE=new URL("../kolam/masuk-google.js",LINGKUP).pathname;
const FAVICON=new URL("../favicon.ico",LINGKUP).pathname;
const BINGKAI=new URL("../anti-bingkai.js",LINGKUP).pathname;
const CETAK_BOOTH=new URL("../booth/cetak.js",LINGKUP).pathname; // modul printer Bluetooth bersama
const R2_BOOTH=new URL("../booth/r2.js",LINGKUP).pathname; // foto booth di Cloudflare R2
const BATAS=3000; // ms menunggu jaringan sebelum memakai cache
const FONT=/^https:\/\/fonts\.(googleapis|gstatic)\.com$/;

self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(INTI)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys()
  .then(k=>Promise.all(k.filter(n=>n.startsWith("kasir-")&&n!==CACHE).map(n=>caches.delete(n))))
  .then(()=>self.clients.claim()))});

// "jaringan" = jaringan dulu, cache cadangan; "tetap" = cache dulu (font); null = tidak ditangani.
function jenis(url){
  if(url.origin===self.location.origin){
    if(url.pathname.startsWith(VENDOR)||url.pathname===FAVICON||url.pathname===BINGKAI||url.pathname===MFA||url.pathname===GOOGLE||url.pathname===CETAK_BOOTH||url.pathname===R2_BOOTH)return "jaringan";
    if(url.pathname.startsWith(LINGKUP.pathname)&&!url.pathname.endsWith("/sw.js"))return "jaringan";
    return null}
  return FONT.test(url.origin)?"tetap":null}

self.addEventListener("fetch",e=>{const q=e.request;if(q.method!=="GET")return;
  const url=new URL(q.url),j=jenis(url);if(!j)return;
  // Halaman kasir (/kasir/, /kasir/index.html, dengan atau tanpa ?query) disimpan dengan satu kunci.
  const halaman=q.mode==="navigate"&&(url.pathname===LINGKUP.pathname||url.pathname===LINGKUP.pathname+"index.html");
  e.respondWith(dariCache(e,halaman?LINGKUP.href:q,j))});

async function dariCache(e,kunci,j){const c=await caches.open(CACHE);
  const lama=await c.match(kunci,{ignoreSearch:true});
  if(lama&&j==="tetap")return lama;
  // no-cache: lewati cache HTTP browser supaya versi baru dari server benar-benar terambil.
  const baru=fetch(e.request,j==="jaringan"?{cache:"no-cache"}:undefined).then(r=>{
    if(r.ok||r.type==="opaque")return c.put(kunci,r.clone()).then(()=>r);
    if(lama)throw new Error("status "+r.status);return r});
  if(!lama)return baru;
  // Ada cadangan: tunggu jaringan paling lama BATAS; gagal atau lambat -> cache (permintaan yang lambat tetap menyegarkan cache).
  e.waitUntil(baru.catch(()=>{}));
  let t;const habis=new Promise(ok=>{t=setTimeout(()=>ok(lama),BATAS)});
  return Promise.race([baru.catch(()=>lama),habis]).finally(()=>clearTimeout(t))}
// Notifikasi pesanan online (kasir.js -> registration.showNotification): ketuk = buka/fokus layar kasir.
self.addEventListener("notificationclick",e=>{e.notification.close();
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(c=>c.length?c[0].focus():self.clients.openWindow(LINGKUP.href)))});
