"""Panduan karyawan: halaman kasir/panduan/, tombol di Kasir, Atur > Panduan karyawan. Supabase ditiru, isi karangan.
Pakai: python _uji/uji_panduan.py [folder gambar] [isi.json asli, hanya untuk potret di laptop]"""
import base64, functools, http.server, io, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
ASLI = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding="utf-8")) if len(sys.argv) > 2 else None


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
D = f"http://127.0.0.1:{sv.server_port}/"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
langkah = lambda n: f'<div class="kepala"><span class="no">{n}</span><h3>Judul karangan {n}</h3></div><p>Kalimat karangan {n}.</p>'
ISI = {f'{x["hal"]}/{x["langkah"]}': x["isi"] for x in ASLI} if ASLI else {
    "depan/0": '<div data-hal="depan" class="buka"><main><p><a href="#contoh">Contoh</a></p></main></div>',
    "contoh/0": '<div data-hal="contoh" class="buka"><main><ol><li class="tiket" data-l="1"></li><li class="tiket" data-l="2"></li></ol><ul><li class="gagal" data-l="3" data-g="1"></li></ul></main></div>',
    **{f"contoh/{n}": langkah(n) for n in (1, 2, 3)}}
JS = """window.__log=[];window.__isi=__ISI__;window.__ubah={};window.__lama={};window.__galat=null;window.__me=__ME__;
window.__set={nyala:true,saat_masuk:false,batas_jam:40,lama:null,ada_isi:true,baca:[{nama:'<b>Rina</b>',langkah:12,terakhir:'2027-01-06T12:00:00Z'}]};
const sesi=__SESI__,bos=window.__me.role==='pemilik',k=p=>p.p_hal+'/'+p.p_langkah;
const jawab={pos_me:()=>window.__me,pos_catalog:()=>({items:[{id:1,name:'Teh Tarik',category:'Minuman',active:true,has_options:false,variants:[{id:11,name:'SIZE M',price:15000,active:true}]}],methods:[{id:1,name:'Tunai',kind:'tunai',active:true}],options:[],discounts:[],popular:[],sold_out:[]}),
pos_aturan_tutup:()=>({}),pos_preorder_list:()=>[],pos_queue:()=>[],pos_malam_ini:()=>({}),pos_stok_buka_list:()=>({sudah:true,items:[]}),pos_my_notas:()=>[],
pos_panduan_buka:p=>{if(!window.__isi[k(p)])throw 'Halaman tidak ada';return {isi:window.__isi[k(p)],ubah:window.__ubah[k(p)]||null,nama:'<b>Rina</b>',jam:'30/12 21.15',...(bos?{pemilik:true,ada_lama:k(p) in window.__ubah||k(p) in window.__lama}:{})}},
pos_panduan_ubah:p=>{window.__lama[k(p)]=window.__ubah[k(p)]||null;window.__ubah[k(p)]={judul:p.p_judul,teks:p.p_teks,...(p.p_gambar?{gambar:p.p_gambar}:{})}},
pos_panduan_balik:p=>{const a=window.__ubah[k(p)];window.__ubah[k(p)]=window.__lama[k(p)];window.__lama[k(p)]=a},
pos_panduan_atur:p=>{const s=window.__set;if(p.p_batas_jam!=null)window.__set={...s,nyala:p.p_nyala,saat_masuk:p.p_saat_masuk,batas_jam:p.p_batas_jam,lama:{nyala:s.nyala,saat_masuk:s.saat_masuk,batas_jam:s.batas_jam}};return window.__set},
pos_panduan_kembalikan:()=>{const {lama,...s}=window.__set;return window.__set={...s,...lama,lama:{nyala:s.nyala,saat_masuk:s.saat_masuk,batas_jam:s.batas_jam}}}};
window.supabase={createClient:(u,x,o)=>(window.__kunci=o.auth.storageKey,{auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),getUser:async()=>({data:{user:sesi&&sesi.user}}),
mfa:{listFactors:async()=>({data:{totp:[{id:'f1',status:'verified'}],all:[{id:'f1',status:'verified',factor_type:'totp'}]}}),getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2',nextLevel:'aal2'}})}},
rpc:async(f,p)=>{window.__log.push([f,p]);if(window.__galat&&f.startsWith('pos_panduan'))return {data:null,error:window.__galat};try{return {data:jawab[f]?structuredClone(jawab[f](p||{})??null):null,error:null}}catch(e){return {data:null,error:{code:'P0001',message:String(e)}}}},
storage:{from:()=>({upload:async()=>({data:{},error:null}),createSignedUrl:async()=>({data:null,error:{}})})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};"""
gagal = []


def cek(ok, teks):
    print(("lolos  " if ok else "GAGAL  ") + teks, flush=True)
    if not ok: gagal.append(teks)


def buka(b, jalan, bos=False, masuk=True, lebar=390, besar=100, jam=False):
    me = {"role": "pemilik" if bos else "kasir", "name": "Rina", "device": "approved", "schema": 99, "mfa": bos, "handover_waiting": None,
          "shift": {"id": 5, "opened_at": "2027-01-06T12:00:00Z", "cash_start": 0, "stock_count": {"required": False, "done": True}}}
    js = JS.replace("__ISI__", json.dumps(ISI)).replace("__ME__", json.dumps(me)).replace("__SESI__", "{user:{id:'u1',email:'r@uji.id'},access_token:'x'}" if masuk else "null")
    c = b.new_context(viewport={"width": lebar, "height": 844}, device_scale_factor=2, service_workers="block", timezone_id="Asia/Makassar")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", body=js) if "supabase-2" in r.request.url
            else r.continue_() if r.request.url.startswith((D, "data:", "blob:")) else r.abort())
    g = c.new_page(); g.set_default_timeout(8000); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    g.on("console", lambda m: g.galat.append(m.text) if "Content Security Policy" in m.text else None)
    if jam: g.clock.install()
    if besar != 100: g.add_init_script(f"addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='{besar}%')")
    g.goto(D + jalan); return g


def foto(g, nama):
    cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), nama + ": layar tidak melebar"); cek(not g.galat, f"{nama}: tanpa galat {g.galat[:1]}")
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (nama + ".png")))


HAL = "#jualan" if ASLI else "#contoh"
terbuka = lambda g: g.evaluate("[...document.querySelectorAll('#panduan .isi')].filter(x=>x.innerHTML).length")
panggil = lambda g, n: g.evaluate("n=>window.__log.filter(x=>x[0]===n).map(x=>x[1])", n)


def topik(g):
    g.locator("#panduan a").first.wait_for(); g.evaluate("h=>{const a=document.createElement('a');a.href=h;document.getElementById('panduan').append(a);a.click()}", HAL); g.locator(".tirai").first.wait_for()


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for lebar, besar in ((390, 100), (360, 160), (1024, 100)):
        n = f"{lebar}-{besar}"; g = buka(b, "kasir/panduan/", lebar=lebar, besar=besar, jam=True); g.locator("#panduan a").first.wait_for(); foto(g, "1-lemari-" + n)
        topik(g); cek(terbuka(g) == 0 and len(panggil(g, "pos_panduan_buka")) == 2, n + ": langkah belum dikirim sebelum diketuk"); foto(g, "2-tertutup-" + n)
        g.locator(".tirai").nth(1).click(); g.locator("li.lihat h3").wait_for(); cek(terbuka(g) == 1 and g.locator(".atur-p").count() == 0, n + ": satu langkah saja, karyawan tanpa tombol ubah"); foto(g, "3-langkah-" + n)
        cek("<b>Rina</b>" in g.locator(".cap").text_content() and g.locator(".cap b").count() == 0, n + ": nama tertulis, tidak dijalankan sebagai kode")
        g.clock.run_for(20500); cek(terbuka(g) == 0, n + ": menutup sendiri sesudah 20 detik")
        g.locator(".tirai").nth(0).click(); g.locator("li.lihat").wait_for(); g.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); cek(terbuka(g) == 0, n + ": pindah aplikasi langsung menutup")
        cek(not g.evaluate("Object.values(localStorage).concat(Object.values(sessionStorage)).join().includes('kepala')"), n + ": isi tidak disimpan di HP"); g.context.close()
    # ditolak
    g = buka(b, "kasir/panduan/", masuk=False); g.get_by_text("Khusus karyawan").wait_for(); cek(not panggil(g, "pos_panduan_buka"), "belum masuk: server tidak dipanggil"); foto(g, "4-belum-masuk"); g.context.close()
    g = buka(b, "kasir/panduan/"); g.locator("#panduan a").first.wait_for()
    for galat, tulis in (({"code": "P0001", "message": "Khusus karyawan"}, "Khusus karyawan"), ({"code": "P0001", "message": "Panduan sedang ditutup"}, "Panduan sedang ditutup"), ({"code": "PGRST202", "message": "x"}, "Panduan belum dipasang"), ({"message": "TypeError: Failed to fetch"}, "Belum bisa dibuka")):
        g.evaluate("x=>{window.__galat=x;const a=document.createElement('a');a.href='#depan';document.getElementById('panduan').append(a);a.click()}", galat); g.get_by_role("heading", name=tulis).wait_for(); cek(g.locator("#panduan .buka").count() == 0, "ditolak: " + tulis)
    g.evaluate("window.__galat=null"); g.get_by_role("button", name="Coba lagi").click(); g.locator("#panduan .buka").wait_for(); cek(True, "Coba lagi membuka kembali"); g.context.close()
    # pemilik mengubah isi
    g = buka(b, "kasir/panduan/", bos=True, jam=True); topik(g); g.locator(".tirai").first.click(); g.get_by_role("button", name="Ubah langkah ini").wait_for(); lama = g.locator("li.lihat h3").inner_text(); g.get_by_role("button", name="Ubah langkah ini").click()
    g.clock.run_for(60000); cek(g.locator(".atur-p textarea").count() == 1, "sedang mengubah: tidak menutup sendiri"); foto(g, "5-ubah")
    g.get_by_label("Judul").fill("<img src=x onerror=window.__jebol=1>Baru"); g.get_by_label("Penjelasan").fill("Kalimat baru."); g.locator(".atur-p input[type=file]").set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": PNG})
    g.get_by_role("button", name="Simpan").click(); g.locator("li.lihat h3", has_text="Baru").wait_for(); u = panggil(g, "pos_panduan_ubah")[0]
    cek(u["p_gambar"].startswith("data:image/jpeg;base64,") and g.locator("li.lihat p", has_text="Kalimat baru.").count() == 1 and g.locator("li.lihat img").get_attribute("src") == u["p_gambar"], "tulisan dan gambar baru tampil"); cek(not g.evaluate("window.__jebol"), "tulisan pemilik tidak dijalankan sebagai kode")
    foto(g, "6-sesudah-ubah"); g.get_by_role("button", name="Kembalikan sebelumnya").click(); g.locator("li.lihat h3").filter(has_text=lama).wait_for(); cek(True, "kembali ke versi sebelumnya"); g.context.close()
    # tombol di Kasir dan Atur
    g = buka(b, "kasir/"); g.locator("#alat summary").click(); t = g.locator("#alat a", has_text="Panduan"); cek(t.bounding_box()["height"] >= 44, "tombol Panduan minimal 44 px"); foto(g, "7-tombol"); t.click(); g.locator("#panduan a").first.wait_for(); cek(g.url.endswith("/kasir/panduan/") and g.evaluate("window.__kunci") == "kasir-auth", "tombol Panduan membuka lemari dengan akun yang sama")
    g.locator(".bilah-p a").click(); g.locator(".kru").wait_for(); cek(True, "kembali ke Kasir"); g.context.close()
    g = buka(b, "kasir/", bos=True); g.locator('#tab [data-tab="atur"]').click(); g.locator("#cari-apa").fill("sop"); g.locator('[data-seksi="panduan"]').click(); g.locator("#pd-nyala").wait_for(); cek(g.locator("#pd-nyala").is_checked() and g.get_by_text("<b>Rina</b>").count() == 1, "Atur: nyala, pembaca tampil"); foto(g, "8-atur")
    g.locator("#pd-nyala").uncheck(); g.locator("#pd-batas").fill("5"); g.locator("#pd-simpan").click(); g.get_by_text("Isi angka 10 sampai 300.").wait_for(); cek(not g.locator("#pd-nyala").is_checked(), "angka salah: isian tidak hilang")
    g.locator("#pd-batas").fill("60"); g.locator("#pd-simpan").click(); g.locator("#pd-balik").wait_for(); cek(panggil(g, "pos_panduan_atur")[-1] == {"p_nyala": False, "p_saat_masuk": False, "p_batas_jam": 60}, "setelan tersimpan")
    g.locator("#pd-balik").click(); g.wait_for_timeout(300); cek(g.locator("#pd-nyala").is_checked() and g.locator("#pd-batas").input_value() == "40", "kembali ke setelan sebelumnya"); foto(g, "9-atur-balik"); g.context.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
