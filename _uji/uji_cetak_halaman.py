# Halaman uji garis cetak dengan printer tiruan: 6 nomor, lalu nomor pilihan sepanjang struk asli. python _uji/uji_cetak_halaman.py [gambar.png]
import sys,threading,http.server,functools,pathlib
from playwright.sync_api import sync_playwright
A=pathlib.Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=str(A)));threading.Thread(target=sv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(channel="msedge");g=b.new_page(viewport={"width":390,"height":844});salah=[];g.on("pageerror",lambda e:salah.append(str(e)))
    g.add_init_script("Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>({}),getAvailability:async()=>true}})")
    g.goto(f"http://127.0.0.1:{sv.server_port}/booth/uji-cetak/");g.wait_for_selector("#mulai")
    g.evaluate("()=>{window.K=[];BoothCetak.mulai=async()=>{};BoothCetak.kirim=async(d,a)=>{K.push([d.length,a,[...d]])}}")
    g.get_by_text("58 mm",exact=True).click();g.click("#mulai");g.wait_for_selector("[data-n]",timeout=40000);k=g.evaluate("K")
    B=48*300;assert len(k)==6,len(k)
    for d,a,x in k:
        assert a["tanpaBalas"] and a["jedaTiap"]==0 and x[:2]==[27,64];i=x.index(29);assert x[i:i+8]==[29,118,48,0,48,0,0,1],x[i:i+8];assert B+18<=d<=B+32,d
    laju=[a["potong"]/a["jeda"] if "potong" in a else 100/a["jeda"] for _,a,_ in k];assert laju[0]<laju[1]<laju[2]==laju[3]<laju[4]<laju[5],laju
    if len(sys.argv)>1:g.screenshot(path=sys.argv[1],full_page=True)
    assert g.evaluate("document.documentElement.scrollWidth")<=390
    g.click('[data-n="3"]');g.wait_for_selector("text=No. 3 panjang",timeout=9000);d=g.evaluate("K[6][0]");assert d>8*B,d
    assert g.locator("tbody tr").count()==7 and not salah,salah
    b.close()
print("LOLOS: 6 nomor + versi panjang",d,"byte")
