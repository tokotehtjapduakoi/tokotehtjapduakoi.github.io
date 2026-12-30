# Kasir: sesudah tutup toko atau serah laci, kru yang masih tercatat masuk bisa absen pulang di layar itu juga,
# tanpa membuka shift baru. Jalankan: python _uji/uji_kasir_absen_tutup.py [folder gambar]
import base64, functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{sv.server_port}/"
MENU = {"items": [{"id": 1, "name": "Teh Tarik", "category": "Minuman", "active": True, "has_options": False,
                   "variants": [{"id": 11, "name": "SIZE M", "price": 1000, "active": True}]}],
        "methods": [{"id": 1, "name": "Tunai", "kind": "tunai", "active": True}], "options": [], "discounts": [], "popular": [], "sold_out": []}
TIRUAN = """window.__log=[];window.__last=__LAST__;window.__tolak=null;window.__me={role:'kasir',name:'Uji',device:'approved',schema:99,shift:null,handover_waiting:__SERAH__};
const sesi={user:{id:'u1',email:'kasir@uji.id'},access_token:'x'};
const jawab={pos_me:()=>window.__me,pos_catalog:()=>(%s),pos_aturan_tutup:()=>({}),pos_preorder_list:()=>[],pos_queue:()=>[],pos_malam_ini:()=>({}),pos_libur_larang:()=>[],pos_absen_koreksi_list:()=>[],
pos_my_work:()=>({last:window.__last,hours_month:42,schedule:[],leave:[],rules:{},special:[]}),
pos_attend:a=>{if(window.__tolak)throw window.__tolak;window.__last={kind:a.p_kind,at:new Date().toISOString()};return {}}};
window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:sesi}}),
getUser:async()=>({data:{user:sesi.user}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},
rpc:async(f,p)=>{window.__log.push([f,p]);try{return {data:jawab[f]?structuredClone(jawab[f](p||{})):null,error:null}}catch(e){return {data:null,error:{code:'P0001',message:String(e)}}}},storage:{from:()=>({upload:async()=>({data:{},error:null})})},
channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};""" % json.dumps(MENU)
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
SERAH = "{handover:false,setoran:{tinggal:60000,serah:40000}}"
LAYAR = {"tutup": ("{handover:false}", "Toko ditutup"), "setoran": (SERAH, "Serahkan uangnya ke pemilik"), "serah": ("{handover:true}", "Laci diserahkan"), "menunggu": ("null", "Laci sudah diserahkan")}
gagal = []


def cek(ok, teks):
    print(("lolos  " if ok else "GAGAL  ") + teks, flush=True)
    if not ok: gagal.append(teks)


def buka(b, layar, last="masuk", lebar=390, tema="light"):
    js = TIRUAN.replace("__LAST__", "null" if last is None else "{kind:'%s',at:'2027-01-06T08:00:00Z'}" % last).replace("__SERAH__", "{is_mine:true,cashier_name:'Uji'}" if layar == "menunggu" else "null")
    c = b.new_context(viewport={"width": lebar, "height": 844}, device_scale_factor=2, color_scheme=tema, service_workers="block", reduced_motion="reduce", timezone_id="Asia/Makassar")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=js)
            if r.request.resource_type == "script" and "supabase" in r.request.url.rsplit("/", 1)[-1]
            else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true})")
    g = c.new_page(); g.set_default_timeout(8000); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    g.goto(dasar + "kasir/"); g.get_by_role("heading", name=LAYAR[layar][1] if layar == "menunggu" else "Buka toko", exact=True).wait_for()
    if layar != "menunggu": g.evaluate("()=>{KasirApp.S.tutup=" + LAYAR[layar][0] + ";KasirApp.render()}")
    g.get_by_role("heading", name=LAYAR[layar][1], exact=True).wait_for(); g.wait_for_timeout(500)
    return g


def foto(g, nama):
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / (nama + ".png")))


def selfie(g):
    with g.expect_file_chooser() as f: g.locator("#absen-btn").click()
    f.value.set_files({"name": "s.png", "mimeType": "image/png", "buffer": PNG})
    g.locator("#absen .err, #absen [role=status]").first.wait_for(timeout=12000); g.wait_for_timeout(150)  # lokasi HP bisa menunggu sampai 6 detik


panggil = lambda g, n: g.evaluate("n=>window.__log.filter(x=>x[0]===n).map(x=>x[1])", n)
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for layar in LAYAR:
        g = buka(b, layar); t = g.locator("#absen-btn")
        ada = t.count() == 1 and "Absen pulang" in t.inner_text(); cek(ada, f"{layar}: tombol Absen pulang ada tanpa Buka toko lagi"); foto(g, layar)
        if ada:
            cek(t.bounding_box()["height"] >= 44 and g.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{layar}: tombol cukup besar, layar tidak melebar")
            cek(not g.get_by_text("Kamu bisa keluar").count(), f"{layar}: belum disuruh keluar sebelum absen")
            bl = g.locator("#buka-lagi"); cek(not bl.count() or bl.bounding_box()["y"] > t.bounding_box()["y"], f"{layar}: Buka toko lagi di bawah tombol absen")
            selfie(g); a = panggil(g, "pos_attend")
            cek(len(a) == 1 and a[0]["p_kind"] == "pulang" and not panggil(g, "pos_shift_open"), f"{layar}: absen pulang terkirim sekali, tanpa shift baru")
            cek(g.locator("#absen-btn").count() == 0 and "Sudah absen pulang" in g.locator("#app").inner_text(), f"{layar}: sesudahnya tertulis sudah absen, tidak ditawari absen masuk"); foto(g, layar + "-sesudah")
            cek(g.get_by_role("heading", name=LAYAR[layar][1], exact=True).count() == 1, f"{layar}: tetap di layar yang sama")
        cek(not g.galat, f"{layar}: tanpa galat {g.galat[:1]}"); g.context.close()
    for last, siapa in (("pulang", "sudah absen pulang"), (None, "belum pernah absen (pemilik)")):
        g = buka(b, "tutup", last); cek(g.locator("#absen-btn").count() == 0, f"{siapa}: tidak ada tombol absen di layar tutup"); g.context.close()
    g = buka(b, "tutup")
    if g.locator("#absen-btn").count():
        g.evaluate("window.__tolak='Foto absen wajib'"); selfie(g)
        cek("Foto absen wajib" in g.locator("#app").inner_text() and g.locator("#absen-btn").is_enabled(), "ditolak server: sebabnya tampil, bisa dicoba lagi")
    g.get_by_role("button", name="Buka toko lagi").click(); g.get_by_role("heading", name="Buka toko").wait_for(); cek(g.locator("#absen").count() == 1, "Buka toko lagi tetap jalan"); g.context.close()
    g = buka(b, "setoran", lebar=320, tema="dark"); cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), "320 gelap: muat"); foto(g, "setoran-320-gelap"); g.context.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
