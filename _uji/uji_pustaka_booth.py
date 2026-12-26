# Pustaka supabase gagal dimuat: halaman booth harus menawarkan "Coba lagi", bukan berhenti di "Membuka…". Sesi biasa tidak berubah. Tanpa database: semua permintaan keluar diblokir.
# python _uji/uji_pustaka_booth.py [berkas pustaka-gagal.js cadangan bila belum ada di cabang]
import functools,http.server,pathlib,sys,threading
from playwright.sync_api import sync_playwright
A=pathlib.Path(__file__).resolve().parent.parent;C=pathlib.Path(sys.argv[1]).read_text(encoding="utf-8") if len(sys.argv)>1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=str(A)));threading.Thread(target=sv.serve_forever,daemon=True).start();U=f"http://127.0.0.1:{sv.server_port}";gagal=0
with sync_playwright() as p:
    b=p.chromium.launch(channel="msedge")
    for h in("booth/","booth/bayar/","booth/meja/","booth/pemilik/","booth/m/#0123456789abcdef0123456789abcdef"):
        for putus in(True,False):
            x=b.new_context(viewport={"width":820,"height":1180});g=x.new_page();blok=[putus]
            def rute(r):
                u=r.request.url
                if not u.startswith(U) or (blok[0] and "supabase-2" in u):return r.abort()
                if C and u.endswith("/assets/pustaka-gagal.js"):return r.fulfill(body=C,content_type="text/javascript")
                r.continue_()
            g.route("**/*",rute);g.goto(U+"/"+h);g.wait_for_timeout(600);m=h.startswith("booth/m/");tb=g.locator("#ulang" if m else "[aria-labelledby=pg-judul] button");ada=tb.count()==1 # halaman foto tamu punya tombol sendiri
            ok=ada if putus else m or not ada
            if putus and ada:
                blok[0]=False
                with g.expect_navigation():tb.click()
                g.wait_for_timeout(500);ok=g.evaluate("!!window.supabase") and g.locator("#pg-judul").count()==0
            gagal+=not ok;print("OK " if ok else "GAGAL",h.split("#")[0],"pustaka diblokir, lalu Coba lagi" if putus else "biasa");x.close()
    b.close()
print("gagal",gagal);sys.exit(bool(gagal))
