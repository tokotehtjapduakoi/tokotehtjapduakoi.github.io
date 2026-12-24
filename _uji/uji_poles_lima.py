"""Papan kapur, Menu, Tiket booth, halaman masalah, air di kepala member. Supabase ditiru.
Pakai: python uji_poles_lima.py [edge|webkit]"""
import json, pathlib, subprocess, sys, socket, re
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).parent.parent; mesin = sys.argv[1] if len(sys.argv) > 1 else "edge"
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
K = f"http://127.0.0.1:{port}/"; gagal = []
def cek(ok, t):
    print("OK   " if ok else "GAGAL", t)
    if not ok: gagal.append(t)
H = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
v = lambda i, n, p: {"id": i, "name": n, "price": p}
MENU = [{"id": 1, "name": "TEH TARIK TJAP DUA KOI", "category": "Minuman", "variants": [v(1, "SIZE M", 15000), v(2, "SIZE L", 22000)]},
        {"id": 2, "name": "iPadBooth", "category": "Booth", "variants": [v(11, "Tambah cetak 58 mm", 3000), v(12, "Tambah cetak 80 mm", 4000), v(13, "Struk Kenangan 58 mm", 10000), v(14, "Struk Kenangan 80 mm", 12000), v(15, "Struk Hidup 58 mm", 13000), v(16, "Struk Hidup 80 mm", 15000)]}]
ME = {"nickname": "David", "bank": 10, "exchanged": 0, "spent": 0}
MASUK = """(()=>{const u={id:'1',email:'x@y.id'},v={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:u}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async n=>({data:n==='kk_me'?%s:n==='booth_member'?{galat:'uji'}:null,error:null}),from:()=>{const q=new Proxy(function(){},{get:(t,k)=>k==='then'?(r=>r({data:[],error:null})):()=>q});return q}})};Object.defineProperty(window,'supabase',{get:()=>v,set(){}})})()""" % json.dumps(ME)
try:
    with sync_playwright() as p:
        br = p.webkit.launch() if mesin == "webkit" else p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
        def buka(alamat, fav="[]", menu=MENU, skrip="", tunggu=None, **kw):
            c = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, **kw)
            def r(x):
                a = x.request.url; x.fulfill(status=200, content_type="application/json", headers=H, body=fav if "favorit" in a else json.dumps(menu) if "order_menu" in a else "null")
            c.route("**/*supabase.co/**", r)
            c.route("**/*open-meteo.com/**", lambda x: x.abort())  # cuaca tidak datang: papan tetap harus tampil
            if skrip: c.add_init_script(skrip)
            g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e))); g.on("console", lambda m: g.galat.append(m.text) if m.type == "error" else None)
            g.goto(K + alamat, wait_until="load"); g.wait_for_selector(tunggu, state="attached") if tunggu else None; g.wait_for_timeout(700); return g
        tampil = lambda g, q: g.locator(q).first.is_visible()
        a = buka("", tunggu=".papan__kata"); cek(not tampil(a, ".papan__judul") and tampil(a, ".papan__kata"), "papan tanpa data: kalimat hari ini, judul favorit benar-benar hilang")
        cek(not re.search(r"ditarik|\boz\b", a.inner_text(".papan__kata")), "kalimat papan aman"); a.context.close()
        a = buka("", fav='["MILO TEH TARIK"]', tunggu=".papan__daftar li"); cek(tampil(a, ".papan__judul") and not tampil(a, ".papan__kata"), "papan dengan data: daftar favorit"); a.context.close()
        m = buka("menu/", tunggu=".booth .rasa"); cek(m.locator(".booth .rasa").count() == 3 and m.locator("[data-p]").count() == 8, "Menu: booth jadi 3 pilihan, semua ukuran tetap bisa dipilih")
        cek(m.evaluate("(()=>{const a=document.querySelector('.kepala h1').getBoundingClientRect(),b=document.querySelector('.karavan').getBoundingClientRect();return a.bottom<=b.top+14||a.right<=b.left})()"), "judul Menu tidak menabrak karavan")
        m.click('[data-p="15"]'); cek("Struk Hidup 58 mm" in m.inner_text("#keranjang") and "13.000" in m.inner_text("#kirim"), "keranjang memakai nama dan harga asli"); cek(not m.galat, f"Menu tanpa galat {m.galat[:1]}"); m.context.close()
        lain = json.loads(json.dumps(MENU)); lain[1]["variants"].append(v(17, "Paket baru", 9000)); m = buka("menu/", menu=lain, tunggu='[data-p="17"]'); cek(m.locator(".booth").count() == 0 and m.locator("[data-p]").count() == 9, "nama booth baru dari Kasir tetap tampil (kartu biasa)"); m.context.close()
        t = buka("booth/bayar/", tunggu=".pintu"); L = t.locator(".pintu a").evaluate_all("a=>a.map(x=>x.getAttribute('href'))"); cek(len(L) == 2 and "daftar=1" in L[0] and all("kembali=%2Fbooth%2Fbayar%2F" in x for x in L) and not t.galat, f"Tiket booth: daftar dan masuk, lalu diantar balik {t.galat[:1]}"); t.context.close()
        for al, jd in (("nota/?kode=ABC", "belum terbaca"), ("nota/?kode=ABCDE-FGHJK", "tidak ketemu"), ("booth/m/#salah", "tidak ditemukan"), ("404.html", "nyasar")):
            g = buka(al, tunggu="h1"); ok = g.evaluate("[...document.images].filter(i=>i.src.includes('/adegan/')).every(i=>i.complete&&i.naturalWidth>0)&&document.images.length>0"); cek(ok and jd in g.inner_text("main").lower() and not g.galat, f"{al}: adegan tampil {g.galat[:1]}"); g.context.close()
        for _ in range(4):  # laptop sibuk = mode ringan sendiri; ulangi sampai layarnya lancar
            k = buka("kolam/", skrip=MASUK, tunggu=".top .wallet"); k.wait_for_timeout(1500); ringan = k.evaluate("Gerak.ringan()")
            if not ringan: break
            k.context.close() if _ < 3 else None
        if ringan: cek(k.locator(".air-riak").count() == 0, "member di mode ringan: tanpa air (gerak tidak teruji di mesin ini)")
        else:
            cek(k.evaluate("AirKolam.jalan()&&!!document.querySelector('.top .air-riak')"), "air bergerak di kepala member")
            for tab in ("tukar", "akun", "tarik"): k.click(f'#tabs [data-k="{tab}"]')
            k.wait_for_timeout(500); cek(k.locator(".air-riak").count() == 1 and k.evaluate("AirKolam.jalan()"), "ganti tab: tetap satu kanvas dan tetap jalan")
            k.screenshot(path=str(pathlib.Path(sys.argv[2]) / "member-air.png")) if len(sys.argv) > 2 else None
        cek(not k.galat, f"member tanpa galat {k.galat[:1]}"); br.close()
finally: srv.terminate()
print("LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
