# Kasir: gambar ulang dari latar (pesanan online, antrean) tidak boleh menelan ketukan yang sedang berlangsung.
# Jalankan: python _uji/uji_kasir_ketukan.py
import base64, functools, http.server, json, pathlib, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{sv.server_port}/"
MENU = {"items": [{"id": 1, "name": "Teh Tarik", "category": "Minuman", "active": True, "has_options": False,
                   "variants": [{"id": 11, "name": "SIZE M", "price": 15000, "active": True}]}],
        "methods": [{"id": 1, "name": "Tunai", "kind": "tunai", "active": True}, {"id": 2, "name": "QRIS", "kind": "qris", "active": True}],
        "options": [], "discounts": [], "popular": [], "sold_out": []}
TIRUAN = """window.__po=[];window.__q=[];window.__n={};const sesi={user:{id:'u1',email:'kasir@uji.id'},access_token:'x'};
const jawab={pos_me:()=>({role:'kasir',name:'Uji',device:'approved',shift:{id:1,opened_at:new Date().toISOString()}}),pos_catalog:()=>(%s),
pos_preorder_list:()=>window.__po,pos_queue:()=>window.__q,pos_stok_buka_list:()=>({sudah:true,items:[]}),booth_qris_list:()=>[],booth_print_list:()=>[],pos_malam_ini:()=>({}),booth_tiket_nota:()=>[{code:'UJI123'}],
pos_checkout_kirim:()=>({no:'K271227-001',total:15000,change:0,code_status:'aktif'}),
pos_stok_untuk_kasir:()=>({low_stock:[],recipes:{}})};
window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),
getUser:async()=>({data:{user:sesi.user}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},
rpc:async f=>{window.__n[f]=(window.__n[f]||0)+1;if((window.__tunda||{})[f])await new Promise(ok=>window.__tunda[f]=ok);return {data:jawab[f]?structuredClone(jawab[f]()):null,error:null}},storage:{from:()=>({upload:async()=>({data:{},error:null})})},
channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};""" % json.dumps(MENU)
PESANAN = "[{id:%d,code:'AB2%d',name:'Rina',lines:[{variant_id:11,qty:1,options:[]}],created_at:new Date().toISOString(),paid_at:%s}]"
ANTRE = "[{id:'%s',no:'K-00%d',name:'Rina',at:new Date().toISOString(),state:'baru',lines:[]}]"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
gagal = []


def cek(ok, teks):
    print(("lolos  " if ok else "GAGAL  ") + teks, flush=True)
    if not ok: gagal.append(teks)


def tengah(pg, sel):
    k = pg.locator(sel).first
    k.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})"); pg.wait_for_timeout(100)
    b = k.bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def tunggu(pg, js, ms=15000):
    for _ in range(ms // 100):
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    return False


# Data server berubah saat jari menekan. Pesanan dicek juga saat halaman tampil lagi, jadi uji tidak menahan jari 8 detik;
# Antrean dicek tiap 5 detik, jadi jari baru menekan menjelang pengecekan berikutnya.
def ubah(pg, fungsi, isi):
    n = pg.evaluate("([f])=>window.__n[f]||0", [fungsi])
    pg.evaluate(isi)
    if fungsi == "pos_preorder_list": pg.evaluate("()=>{document.dispatchEvent(new Event('visibilitychange'))}")
    ok = tunggu(pg, f"(window.__n['{fungsi}']||0)>{n}")
    pg.wait_for_timeout(250)
    return ok


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=TIRUAN)
            if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1]
            else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true})")
    pg = c.new_page()
    pg.set_default_timeout(6000)
    galat = []
    pg.on("pageerror", lambda e: galat.append(str(e)))
    pg.goto(dasar + "kasir/", timeout=30000)
    pg.locator("[data-item]").first.wait_for()
    pg.locator("[data-item]").first.click()
    pg.locator(".sheet button", has_text="SIZE M").first.click()
    bayar = "#app button:text-is('Bayar')"
    pg.wait_for_timeout(500)
    # 0. Pembanding: tanpa gangguan, ketukan yang sama membuka layar bayar
    x, y = tengah(pg, bayar)
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.up(); pg.wait_for_timeout(400)
    cek(pg.locator("#balik").count() == 1, "pembanding: ketukan biasa membuka layar bayar")
    pg.locator("#balik").click(); pg.locator("[data-item]").first.wait_for()

    # 1. Pesanan online masuk saat "Bayar" sedang ditekan
    x, y = tengah(pg, bayar)
    pg.mouse.move(x, y); pg.mouse.down()
    cek(ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (1, 1, "null")), "pengecekan pesanan jalan saat jari menekan")
    pg.mouse.up(); pg.wait_for_timeout(400)
    cek(pg.locator("#balik").count() == 1, "ketukan Bayar tetap membuka layar bayar")

    # 2. Tanpa ketukan: pesanan baru tetap muncul sendiri
    if pg.locator("#balik").count(): pg.locator("#balik").click()
    pg.locator("#pesanan-meja").wait_for()
    ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (2, 2, "null"))
    cek(pg.locator(".po-kode", has_text="AB22").count() == 1, "pesanan baru muncul tanpa menunggu ketukan")

    # 3. Jari digeser keluar tombol (tidak jadi klik): gambar ulang tetap menyusul
    x, y = tengah(pg, "[data-item]")
    pg.mouse.move(x, y); pg.mouse.down()
    ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (3, 3, "null"))
    cek(pg.locator(".po-kode", has_text="AB23").count() == 0, "layar diam selama jari menekan")
    pg.mouse.move(2, 2); pg.mouse.up()
    cek(tunggu(pg, "document.querySelector('#app').innerText.includes('AB23')", 1500), "sesudah jari diangkat, pesanan baru muncul")

    # 4. Jari "hilang" (pindah aplikasi/layar mati): penundaan tidak tersangkut
    x, y = tengah(pg, "[data-item]")
    pg.mouse.move(x, y); pg.mouse.down()
    ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (4, 4, "null"))
    pg.evaluate("window.dispatchEvent(new Event('blur'))")
    cek(tunggu(pg, "document.querySelector('#app').innerText.includes('AB24')", 1500), "pindah aplikasi: tidak tersangkut")
    pg.mouse.move(2, 2); pg.mouse.up()

    # 5. Tanpa pointerup sama sekali: lepas sendiri
    pg.evaluate("document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:9}))")
    ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (5, 5, "null"))
    cek(tunggu(pg, "document.querySelector('#app').innerText.includes('AB25')", 12000), "pointerup tidak pernah datang: lepas sendiri")

    # 5b. Sentuhan dibatalkan sistem (pointercancel, mis. jari berubah jadi gulir)
    pg.evaluate("document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:8}))")
    ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (6, 6, "null"))
    cek(pg.locator(".po-kode", has_text="AB26").count() == 0, "sentuhan berjalan: layar diam")
    pg.evaluate("document.body.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:8}))")
    cek(tunggu(pg, "document.querySelector('#app').innerText.includes('AB26')", 1500), "pointercancel: layar menyegar lagi")

    # 6. Antrean: tombol SIAP
    pg.evaluate("window.__q=" + ANTRE % ("a", 1))
    pg.locator("#tab [data-tab=antrean]").click(); pg.locator("[data-q-siap]").wait_for()
    x, y = tengah(pg, "[data-q-siap]")
    n = pg.evaluate("window.__n.pos_queue")
    tunggu(pg, f"window.__n.pos_queue>{n}"); pg.wait_for_timeout(3500)
    pg.mouse.move(x, y); pg.mouse.down()
    ubah(pg, "pos_queue", "window.__q=" + (ANTRE % ("a", 1)).replace("Rina", "Rina S"))
    pg.mouse.up(); pg.wait_for_timeout(400)
    sesudah = pg.evaluate("window.__n")
    cek(any("queue" in k and k != "pos_queue" or "order_state" in k for k in sesudah), "ketukan SIAP terkirim")

    # 7. Lunas diketuk dua kali cepat selagi gambar ulang tertahan: nota hanya terkirim sekali
    pg.locator("#tab [data-tab=jual]").click()
    x, y = tengah(pg, bayar)
    pg.mouse.move(x, y); pg.mouse.down()
    ubah(pg, "pos_preorder_list", "window.__po=" + PESANAN % (7, 7, "null"))
    pg.mouse.up(); pg.mouse.down(); pg.mouse.up(); pg.wait_for_timeout(300)
    cek(pg.locator("#balik").count() == 1, "Bayar diketuk dua kali: tetap satu layar bayar")
    # 7a. Layar Bayar: status shift dan aturan toko tiba saat metode atau tombol foto sedang ditekan
    def tekan(sel, saat):
        x, y = tengah(pg, sel); pg.mouse.move(x, y); pg.mouse.down()
        pg.evaluate(saat); pg.wait_for_timeout(300); pg.mouse.up(); pg.wait_for_timeout(300)
    segar = "async()=>{const e=document.querySelector('#app').firstElementChild;await KasirApp.muatMe();window.__utuh=e.isConnected}"
    tekan("#app button:text-is('QRIS')", segar)
    cek(pg.evaluate("window.__utuh") and pg.locator("#app button:text-is('QRIS')").get_attribute("aria-pressed") == "true", "Bayar: ketukan QRIS sampai saat data tiba")
    with pg.expect_file_chooser() as fc: tekan("#foto", segar)
    fc.value.set_files({"name": "uji.png", "mimeType": "image/png", "buffer": PNG}); pg.get_by_alt_text("Pratinjau foto bukti").wait_for()
    cek(True, "QRIS: ketukan foto bukti sampai saat data tiba")
    pg.get_by_role("button", name="Tunai", exact=True).click()
    pg.get_by_role("button", name="Uang pas").click()
    pg.get_by_alt_text("Pratinjau foto bukti").wait_for()
    if pg.locator("#email-bayar").count(): pg.locator("#email-bayar").fill("pembeli@uji.id")
    cek(tunggu(pg, "!document.querySelector('#lunas').disabled", 5000), "Lunas bisa ditekan")
    pg.evaluate("window.__tunda={booth_tiket_nota:1,pos_queue:1}")
    x, y = tengah(pg, "#lunas")
    pg.mouse.dblclick(x, y); pg.wait_for_timeout(1500)
    n = pg.evaluate("Object.entries(window.__n).filter(([k])=>k.startsWith('pos_checkout')).reduce((a,[,v])=>a+v,0)")
    cek(n == 1, f"Lunas diketuk dua kali: nota terkirim {n} kali")
    # 7b. Lunas: tiket booth dan sisa antrean tiba saat "Nota baru" sedang ditekan
    pg.locator("#baru").wait_for()
    tekan("#baru", "()=>{const t=window.__tunda;window.__tunda={};t.booth_tiket_nota();t.pos_queue()}")
    cek(pg.locator("#baru").count() == 0 and pg.locator("[data-item]").count() > 0, "Lunas: ketukan Nota baru sampai saat tiket dan antrean tiba")
    if galat: print("galat halaman:", galat[:3])
    cek(not galat, "tanpa galat JavaScript")

    # 8. Layar lebar: tinggi panel keranjang diukur ulang sesudah halaman bergulir. Bila pengukuran itu datang di antara
    # tekan dan lepas, Bayar tidak boleh pindah dari bawah jari (27 Des: tombol pindah 98 px dalam 12 ms, ketukan hilang).
    banyak = json.dumps({**MENU, "items": [{**MENU["items"][0], "id": i, "name": f"Menu {i}", "variants": [{**MENU["items"][0]["variants"][0], "id": i * 10 + 1}]} for i in range(1, 31)]})
    c2 = b.new_context(viewport={"width": 1280, "height": 720}, service_workers="block")
    c2.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=TIRUAN.replace(json.dumps(MENU), banyak))
             if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1]
             else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c2.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true});"
                       "addEventListener('scroll',e=>{if(window.__tahan)e.stopImmediatePropagation()},true)")
    lb = c2.new_page(); lb.set_default_timeout(6000)
    lb.goto(dasar + "kasir/", timeout=30000)
    for i in (0, 1, 2):
        lb.locator("[data-item]").nth(i).click(); lb.locator(".sheet button", has_text="SIZE M").first.click()
    ubah(lb, "pos_preorder_list", "window.__po=[1,2,3,4].flatMap(i=>[{id:i,code:'AB2'+i,name:'Rina',lines:[{variant_id:11,qty:1,options:[]}],created_at:new Date().toISOString(),paid_at:null}])")
    atas = "(()=>{const j=document.querySelector('.jual');return [parseInt(j.style.getPropertyValue('--atas')),Math.max(12,Math.round(j.getBoundingClientRect().top))]})()"
    letak = "Math.round(document.querySelector('#bayar').getBoundingClientRect().top)"
    lb.evaluate("scrollTo(0,0)"); lb.wait_for_timeout(200)

    def gulir_saat_tekan(sel):  # halaman sudah bergulir, kabar gulirnya baru sampai saat jari menekan
        lb.evaluate("window.__tahan=true;scrollTo(0,document.querySelector('.jual').getBoundingClientRect().top+scrollY-150)"); lb.wait_for_timeout(150)
        k = lb.locator(sel).first.bounding_box(); awal = lb.evaluate(letak)
        lb.mouse.move(k["x"] + k["width"] / 2, k["y"] + k["height"] / 2); lb.mouse.down()
        lb.evaluate("window.__tahan=false;window.dispatchEvent(new Event('scroll'))")
        return lb.evaluate(letak) - awal
    geser = gulir_saat_tekan(".menu-atas h2")
    cek(geser == 0, f"jari menekan: Bayar tidak bergeser ({geser} px)")
    lb.mouse.up(); lb.wait_for_timeout(300)
    ukur = lb.evaluate(atas)
    cek(ukur[0] == ukur[1], f"jari diangkat: panel keranjang diukur ulang {ukur}")
    lb.evaluate("scrollTo(0,0)"); lb.wait_for_timeout(200)
    gulir_saat_tekan("#bayar")
    lb.mouse.up(); lb.wait_for_timeout(400)
    cek(lb.locator("#balik").count() == 1, "layar lebar: Bayar tetap terbuka walau halaman baru saja bergulir")

    # 9. Kartu pesanan online di HP dan iPad: tombol, nama panjang, dan lencana utuh (30 Des: Terima mulai di x=387 pada layar 390)
    lb.locator("#balik").click(); lb.locator("[data-item]").first.wait_for()
    dua = """window.__po=[['Rina','AB31',1],['Rina Ayu Kusumawardhani Prameswari Dewantari','WXYZ',1],['Namatanpaspasiyangpanjangsekalitigapuluh','AB33',0]].map(([name,code,lunas],i)=>({id:31+i,code,name,
      lines:[{variant_id:i==2?99:11,qty:12,options:[]}],created_at:new Date().toISOString(),paid_at:lunas?new Date().toISOString():null}))"""
    for w, h in ((360, 740), (390, 844), (430, 932), (820, 1180), (1180, 820)):
        lb.set_viewport_size({"width": w, "height": h}); ubah(lb, "pos_preorder_list", dua)
        lb.locator(".po-kode", has_text="WXYZ").wait_for(); lb.wait_for_timeout(200)
        x = lb.evaluate("""()=>({lebar:document.documentElement.scrollWidth-innerWidth,tombol:document.querySelectorAll('.po-aksi button').length,
          keluar:[...document.querySelectorAll('.po .btn,.po .lencana,.po-nama,.po-kode,.po .small')].filter(e=>{const r=e.getBoundingClientRect(),k=e.closest('.card').getBoundingClientRect();return r.left<k.left||r.right>k.right-8||r.right>innerWidth||e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'}).map(e=>e.textContent.slice(0,16)),
          tindih:[...document.querySelectorAll('.po')].filter(k=>k.querySelector('.baris>div').getBoundingClientRect().right>k.querySelector('.po-aksi').getBoundingClientRect().left||[...k.querySelectorAll('.lencana')].some(l=>l.getBoundingClientRect().right>k.querySelector('.po-aksi').getBoundingClientRect().left)).length})""")
        cek(x["lebar"] <= 0 and x["tombol"] == 5 and not x["keluar"] and not x["tindih"], f"pesanan online {w} px: Terima, Tolak, nama, dan lencana utuh {x}")

    # 10. Dimiringkan: menu di kiri, isi tidak tertutup menu, total dan Bayar langsung terlihat. Berdiri: menu tetap di bawah.
    lb.evaluate("window.__po=[]"); ubah(lb, "pos_preorder_list", "window.__po=[]")
    for w, h, miring in ((844, 340, True), (667, 320, True), (1180, 820, True), (390, 844, False), (820, 1180, False)):
        lb.set_viewport_size({"width": w, "height": h}); lb.evaluate("scrollTo(0,0)"); lb.wait_for_timeout(250)
        x = lb.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),t=r('#tab'),m=r('.jual'),b=r('#bayar'),kena=e=>{const q=e.getBoundingClientRect();return e.contains(document.elementFromPoint(q.left+q.width/2,q.top+q.height/2))};
          return {kiri:t.left===0&&t.width<innerWidth/3&&t.height===innerHeight,bawah:t.bottom===innerHeight&&t.width===innerWidth,isi:m.left>=(t.width<innerWidth?t.right:0),bayar:b.bottom<=innerHeight&&kena(document.querySelector('#bayar')),
            tab:[...document.querySelectorAll('#tab button')].every(e=>kena(e)&&e.offsetHeight>=44),lebih:document.documentElement.scrollWidth-innerWidth}}""")
        cek(x["kiri" if miring else "bawah"] and x["isi"] and x["tab"] and x["lebih"] <= 0 and x["bayar"], f"{'miring' if miring else 'berdiri'} {w}x{h}: menu {'kiri' if miring else 'bawah'}, Bayar terlihat {x}")

    # 11. Foto bukti menurut aturan pemilik (kasir/foto-tunai.sql): tunai tanpa foto, QRIS dan campur tetap wajib foto
    TIRUAN_FOTO = TIRUAN
    for dari, jadi in (('pos_checkout_kirim:()=>(', 'pos_aturan_tutup:()=>window.__atur||null,\npos_checkout_kirim:()=>('),
                       ('rpc:async f=>{window.__n[f]=(window.__n[f]||0)+1;', 'rpc:async(f,a)=>{window.__n[f]=(window.__n[f]||0)+1;(window.__isi=window.__isi||{})[f]=a;'),
                       ('upload:async()=>({data:{},error:null})', 'upload:async()=>{window.__unggah=(window.__unggah||0)+1;return {data:{},error:null}}')):
        assert dari in TIRUAN_FOTO, dari
        TIRUAN_FOTO = TIRUAN_FOTO.replace(dari, jadi)
    def bayar(atur):
        c3 = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        c3.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=TIRUAN_FOTO)
                 if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1] else r.continue_() if r.request.url.startswith(dasar) else r.abort())
        c3.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true})")
        g = c3.new_page(); g.set_default_timeout(6000); g.add_init_script(f"window.__atur={json.dumps(atur)}")
        g.goto(dasar + "kasir/", timeout=30000); g.locator("[data-item]").first.click(); g.locator(".sheet button", has_text="SIZE M").first.click()
        g.wait_for_timeout(300); g.locator("#bayar").click(); g.locator("#balik").wait_for()
        if g.locator("#email-bayar").count(): g.locator("#email-bayar").fill("pembeli@uji.id")
        return g
    siap = lambda g: (g.wait_for_timeout(300), g.locator("#lunas").is_enabled())[1]
    for atur, nama in ((None, "aturan belum ada di database"), ({"foto_tunai": True}, "sakelar foto tunai menyala")):
        g = bayar(atur); g.get_by_role("button", name="Tunai", exact=True).click(); g.get_by_role("button", name="Uang pas").click()
        cek(g.locator("#foto").count() == 1 and not siap(g), f"{nama}: tunai tetap minta foto"); g.close()
    g = bayar({"foto_tunai": False})
    g.get_by_role("button", name="QRIS", exact=True).click()
    cek(g.locator("#foto").count() == 1 and not siap(g), "QRIS tanpa foto: Lunas tertahan")
    g.locator("#campur").fill("5000"); cek(not siap(g), "campur tunai dan QRIS tanpa foto: Lunas tertahan")
    g.get_by_role("button", name="Tunai", exact=True).click(); g.get_by_role("button", name="Uang pas").click()
    cek(g.locator("#foto").count() == 0 and siap(g), "tunai: tanpa tombol foto, Lunas bisa ditekan")
    if g.locator("#lunas").is_enabled():
        g.locator("#lunas").click(); g.locator("#baru").wait_for()
        x = g.evaluate("({isi:window.__isi.pos_checkout_kirim.p.photo_path,unggah:window.__unggah||0,n:window.__n.pos_checkout_kirim})")
        cek(x == {"isi": None, "unggah": 0, "n": 1}, f"tunai: nota terkirim sekali tanpa foto, antrean tidak macet {x}")
    b.close()
print("SEMUA LOLOS" if not gagal else f"{len(gagal)} GAGAL")
raise SystemExit(bool(gagal))
