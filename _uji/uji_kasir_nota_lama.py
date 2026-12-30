"""Kasir: cari nota lama lewat nomor, layar tidak tidur selama toko buka, Atur > Nota lama dan layar. Supabase ditiru, data karangan.
Pakai: python _uji/uji_kasir_nota_lama.py [folder gambar]"""
import functools, http.server, json, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{sv.server_port}/"
MENU = {"items": [{"id": 1, "name": "Teh Tarik", "category": "Minuman", "active": True, "has_options": False,
                   "variants": [{"id": 11, "name": "SIZE M", "price": 15000, "active": True}]}],
        "methods": [{"id": 1, "name": "Tunai", "kind": "tunai", "active": True}], "options": [], "discounts": [], "popular": [], "sold_out": []}
BARIS = [{"item": "Teh Tarik", "variant": "SIZE M", "qty": 2, "price": 15000, "free": False, "options": "", "note": ""}]
NOTA = [{"id": f"n{i}", "no": f"K270106-00{i}", "client_at": f"2027-01-06T1{i}:00:00Z", "received_at": f"2027-01-06T1{i}:00:00Z", "total": 30000, "method": "Tunai", "status": "lunas",
         "offline": False, "held": False, "photo_path": None, "lines": BARIS, "has_void_request": False} for i in (2, 1)]
LAMA = {"id": "x9", "no": "K270105-014", "client_at": "2027-01-05T12:40:00Z", "total": 30000, "method": "QRIS", "status": "lunas", "offline": False, "kasir": "Kru Dua", "lines": BARIS}
SETELAN = {"cari": True, "layar": True, "hari": 7}
JS = """window.__log=[];window.__set=__SET__;window.__me=__ME__;window.__galat='';
const sesi={user:{id:'u1',email:'kasir@uji.id'},access_token:'x'};
const jawab={pos_me:()=>window.__me,pos_catalog:()=>(__MENU__),pos_aturan_tutup:()=>({}),pos_preorder_list:()=>[],pos_queue:()=>[],pos_malam_ini:()=>({}),pos_libur_larang:()=>[],pos_absen_koreksi_list:()=>[],
pos_my_work:()=>({last:null,hours_month:0,schedule:[],leave:[],rules:{},special:[]}),pos_my_notas:()=>(__NOTA__),pos_stok_buka_list:()=>({sudah:true,items:[]}),pos_batal_data:()=>{throw 'function tidak ada'},
pos_nota_lama_data:()=>{if(!window.__set)throw 'function tidak ada';return window.__set},
pos_nota_lama_cari:p=>{if(window.__galat==='putus')throw new TypeError('Failed to fetch');if(window.__galat)throw window.__galat;return ["K270105-014","270105-014"].includes(p.p_no)?__LAMA__:null},
pos_nota_lama_atur:p=>{const s=window.__set,l={...s};delete l.lama;if(p.p_hari!=null)window.__set={cari:p.p_cari,layar:p.p_layar,hari:p.p_hari,lama:l};return {...window.__set,dicari:[{nama:'Kru Satu',no:'K270105-014',ketemu:true,at:'2027-01-06T12:00:00Z'}]}},
pos_nota_lama_kembalikan:()=>{window.__set={...window.__set.lama,lama:window.__set.lama};return {...window.__set,dicari:[]}}};
window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),signOut:async()=>({error:null}),
getUser:async()=>({data:{user:sesi.user}}),mfa:{listFactors:async()=>({data:{totp:[{id:'f1',status:'verified'}],all:[{id:'f1',status:'verified',factor_type:'totp'}]}}),getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},
rpc:async(f,p)=>{window.__log.push([f,p]);try{return {data:jawab[f]?structuredClone(jawab[f](p||{})??null):null,error:null}}catch(e){if(e instanceof TypeError)return {data:null,error:{message:'TypeError: Failed to fetch'}};return {data:null,error:{code:'P0001',message:String(e)}}}},
storage:{from:()=>({upload:async()=>({data:{},error:null}),createSignedUrl:async()=>({data:null,error:{}})})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};"""
# Kunci layar tiruan: menghitung yang sedang dipegang. __tidur = HP dikunci atau pindah aplikasi (browser melepas sendiri).
KUNCI = """window.__pegang=0;window.__minta=0;let semua=[];
if(__BISA__)Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{window.__minta++;if(window.__tolakKunci)throw new Error('baterai');window.__pegang++;let h=[],lepas=false;
const k={addEventListener:(e,f)=>h.push(f),release:async()=>{if(!lepas){lepas=true;window.__pegang--;h.forEach(f=>f())}}};semua.push(k);return k}}});else delete Navigator.prototype.wakeLock;
window.__tidur=v=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});if(v)semua.forEach(k=>k.release());document.dispatchEvent(new Event('visibilitychange'))};
window.print=()=>{window.__cetak=(document.getElementById('struk-cetak')||{}).innerText};localStorage.setItem('kasir.cetak',JSON.stringify({cara:'browser',mm:58}));"""
gagal = []


def cek(ok, teks):
    print(("lolos  " if ok else "GAGAL  ") + teks, flush=True)
    if not ok: gagal.append(teks)


def buka(b, setelan=SETELAN, shift=True, peran="kasir", mfa=False, lebar=390, tema="light", bisa=True):
    me = {"role": peran, "name": "Kru Satu", "device": "approved", "schema": 99, "mfa": mfa, "handover_waiting": None,
          "shift": {"id": 5, "opened_at": "2027-01-06T10:00:00Z", "cash_start": 50000, "stock_count": {"required": False, "done": True}} if shift else None}
    js = JS
    for k, v in (("__SET__", setelan), ("__ME__", me), ("__NOTA__", NOTA), ("__LAMA__", LAMA), ("__MENU__", MENU)): js = js.replace(k, json.dumps(v))
    c = b.new_context(locale="id-ID", viewport={"width": lebar, "height": 844}, device_scale_factor=2, color_scheme=tema, service_workers="block", reduced_motion="reduce", timezone_id="Asia/Makassar")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=js)
            if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1]
            else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true});")
    c.add_init_script("{" + KUNCI.replace("__BISA__", json.dumps(bisa)) + "}")
    c.clock.install(time="2027-01-06T13:00:00Z"); g = c.new_page(); g.set_default_timeout(8000); g.set_default_navigation_timeout(30000); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    g.goto(dasar + "kasir/"); g.locator(".kru").wait_for(); g.wait_for_timeout(500); return g


def foto(g, nama):
    cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), nama + ": layar tidak melebar"); cek(not g.galat, f"{nama}: tanpa galat {g.galat[:1]}")
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (nama + ".png")), full_page=True)


tab = lambda g, n: g.locator(f'#tab [data-tab="{n}"]').click()
panggil = lambda g, n: g.evaluate("n=>window.__log.filter(x=>x[0]===n).map(x=>x[1])", n)
pegang = lambda g: g.evaluate("window.__pegang")


def cari(g, no):
    g.locator("#nl-no").fill(no); g.locator("#nl-cari").click(); g.wait_for_timeout(200)


with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get("KANAL", "msedge"))
    # 1. layar tidak tidur
    g = buka(b); cek(pegang(g) == 1, "shift terbuka: layar dijaga"); tab(g, "nota"); tab(g, "jual"); cek(pegang(g) == 1 and g.evaluate("window.__minta") == 1, "pindah tab: tidak meminta berulang")
    g.evaluate("window.__tidur(true)"); cek(pegang(g) == 0, "aplikasi ditinggal: dilepas"); g.evaluate("window.__tidur(false)"); g.wait_for_timeout(100); cek(pegang(g) == 1, "dibuka lagi: dijaga lagi")
    g.evaluate("KasirApp.S.me.shift=null;KasirApp.render()"); g.wait_for_timeout(100); cek(pegang(g) == 0, "shift ditutup: layar boleh tidur")
    g.evaluate("KasirApp.S.me.shift={id:6,stock_count:{done:true}};KasirApp.render()"); g.wait_for_timeout(100); g.evaluate("KasirApp.S.user=null;KasirApp.S.screen='masuk';KasirApp.render()"); g.wait_for_timeout(300); cek(pegang(g) == 0 and not g.galat, "keluar akun: layar boleh tidur"); g.context.close()
    for n, k in (("belum buka toko", {"shift": False}), ("sakelar mati", {"setelan": {**SETELAN, "layar": False}}), ("database belum dipasang", {"setelan": None})):
        g = buka(b, **k); cek(pegang(g) == 0 and not g.galat, n + ": layar tidak dijaga"); g.context.close()
    g = buka(b, bisa=False); cek(not g.galat, "browser lama tanpa penjaga layar: tetap jalan"); g.context.close()
    # 2. cari nota lama
    g = buka(b); tab(g, "nota"); g.locator(".nl summary").wait_for(); foto(g, "0-nota"); cek(not g.locator("#nl-no").is_visible() and g.locator(".nl").bounding_box()["y"] < g.locator(".nota-baris[data-n]").first.bounding_box()["y"], "kotak cari terlipat di atas daftar nota")
    g.locator(".nl summary").click(); g.locator("#nl-no").wait_for(); foto(g, "1-nota"); cek(g.locator(".nota-baris[data-n]").count() == 2, "nota shift ini tetap tampil")
    cek(all(g.locator(x).bounding_box()["height"] >= 44 for x in ("#nl-hari-nota", "#nl-no", "#nl-cari")), "kotak dan tombol minimal 44 px")
    hari = g.locator("#nl-hari-nota option").all_inner_texts(); cek(len(hari) == 8 and hari[0].startswith("Hari ini") and hari[1].startswith("Kemarin") and "5 Jan" in hari[1] and g.locator("#nl-hari-nota").input_value() == "270105", f"pilihan hari sesuai setelan, bawaannya kemarin {hari[:2]}")
    muat = g.evaluate("()=>{const s=document.querySelector('#nl-hari-nota'),c=getComputedStyle(s),x=document.createElement('canvas').getContext('2d');x.font=c.font;return [...s.options].every(o=>x.measureText(o.text).width<=s.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)-20)}"); cek(muat, "nama hari tidak terpotong")
    cari(g, "14"); g.get_by_role("heading", name="Nota K270105-014").wait_for(); cek(panggil(g, "pos_nota_lama_cari") == [{"p_no": "270105-014"}], "cukup pilih hari dan ketik 14"); g.locator("#balik-nota").click()
    g.locator("#nl-hari-nota").select_option("270103"); cari(g, "7"); cek(panggil(g, "pos_nota_lama_cari")[-1] == {"p_no": "270103-007"} and g.locator("#nl-hari-nota").input_value() == "270103" and "3 Jan" in g.locator("#nl-pesan").inner_text(), "hari lain: pilihan tidak hilang, pesannya menyebut harinya")
    n0 = len(panggil(g, "pos_nota_lama_cari")); cari(g, ""); cek(len(panggil(g, "pos_nota_lama_cari")) == n0, "kosong: tidak dikirim")
    cari(g, "k270101-999"); cek("tidak ketemu" in g.locator("#nl-pesan").inner_text() and g.locator("#nl-no").input_value() == "k270101-999", "tidak ketemu: ada pesan, ketikan tidak hilang"); foto(g, "2-tidak-ketemu")
    g.evaluate("window.__galat='putus'"); cari(g, "K270105-014"); cek("internet" in g.locator("#nl-pesan").inner_text().lower(), "sinyal putus: pesannya jelas")
    g.evaluate("window.__galat='Terlalu banyak mencari, coba sebentar lagi'"); cari(g, "K270105-014"); cek("Terlalu banyak" in g.locator("#nl-pesan").inner_text(), "batas per jam: pesannya sampai"); g.evaluate("window.__galat=''")
    g.locator("#nl-no").fill("270105 014"); g.locator("#nl-no").press("Enter"); g.get_by_role("heading", name="Nota K270105-014").wait_for(); cek(panggil(g, "pos_nota_lama_cari")[-1] == {"p_no": "270105-014"}, "nomor lengkap tanpa K juga bisa, Enter bisa")
    isi = g.locator("#app").inner_text(); cek("Teh Tarik" in isi and "QRIS" in isi and "Kru Dua" in isi and "5 Jan" in isi, "isi nota lama tampil dengan tanggal dan nama kasirnya"); cek(g.locator("#ajukan").count() == 0, "nota lama: tanpa tombol batal"); foto(g, "3-ketemu")
    g.locator("#cetak-nota").click(); g.wait_for_timeout(300); s = g.evaluate("window.__cetak") or ""; cek("K270105-014" in s and "Kru Dua" in s, "cetak ulang memakai nama kasir aslinya")
    cek([x["p_nota"] for x in panggil(g, "pos_cetak_ulang_catat")] == ["x9"], "cetak ulang tercatat")
    g.locator("#balik-nota").click(); g.locator('[data-n="n1"]').click(); cek(g.locator("#ajukan").count() == 1, "nota shift ini: tombol batal tetap ada"); g.context.close()
    for n, s in (("sakelar mati", {**SETELAN, "cari": False}), ("database belum dipasang", None)):
        g = buka(b, setelan=s); tab(g, "nota"); g.locator("#muat-nota").wait_for(); cek(g.locator("#nl-no").count() == 0 and not g.galat, n + ": layar Nota seperti dulu"); g.context.close()
    g = buka(b, shift=False); cek(g.locator("#nl-no").count() == 0, "belum buka toko: tanpa kotak cari"); g.context.close()
    # 3. Atur pemilik
    g = buka(b, peran="pemilik", mfa=True); tab(g, "atur"); g.locator('[data-seksi="notalama"]').click(); g.locator("#nl-simpan").wait_for(); foto(g, "4-atur"); cek("K270105-014" in g.locator("#app").inner_text(), "pemilik melihat siapa mencari apa")
    g.locator("#nl-layar").uncheck(); g.locator("#nl-hari").fill("40"); g.locator("#nl-simpan").click(); cek("1 sampai 31" in g.locator("#app").inner_text() and len(panggil(g, "pos_nota_lama_atur")) == 1, "angka di luar batas ditolak")
    g.locator("#nl-hari").fill("3"); g.locator("#nl-simpan").click(); g.get_by_text("Disimpan").first.wait_for(); cek(panggil(g, "pos_nota_lama_atur")[-1] == {"p_cari": True, "p_layar": False, "p_hari": 3}, "setelan tersimpan"); cek(pegang(g) == 0, "dimatikan: langsung berlaku di HP ini")
    g.locator("#nl-balik").click(); g.wait_for_timeout(200); cek(len(panggil(g, "pos_nota_lama_kembalikan")) == 1 and g.locator("#nl-layar").is_checked(), "kembali ke setelan sebelumnya"); g.context.close()
    # 4. gelap dan layar kecil
    g = buka(b, tema="dark"); tab(g, "nota"); g.locator(".nl summary").click(); g.locator("#nl-no").wait_for(); foto(g, "5-gelap"); g.context.close()
    g = buka(b, lebar=320, tema="dark"); tab(g, "nota"); g.locator(".nl summary").click(); g.locator("#nl-no").wait_for(); foto(g, "6-kecil"); g.context.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
