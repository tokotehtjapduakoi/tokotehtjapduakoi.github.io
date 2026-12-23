# Pratinjau penanda cabang di header Kasir: layar Jual digambar dari keadaan palsu (window.KasirApp.S), tanpa login & database asli.
import subprocess, sys, time, socket, json
from playwright.sync_api import sync_playwright
akar=sys.argv[1] if len(sys.argv)>1 else str(__import__("pathlib").Path(__file__).resolve().parent.parent)
with socket.socket() as s: s.bind(("127.0.0.1",0)); PORT=s.getsockname()[1]
srv=subprocess.Popen([sys.executable,"-m","http.server",str(PORT),"--bind","127.0.0.1"],cwd=akar,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
gagal=[]
try:
    time.sleep(1)
    with sync_playwright() as p:
        br=p.webkit.launch()
        for nama,cab,tema in [("satu",None,"light"),("dua",{"id":2,"kode":"K2","nama":"Contoh cabang 2 (palsu)","banyak":True},"light"),
                              ("dua-gelap",{"id":2,"kode":"K2","nama":"Contoh cabang 2 (palsu)","banyak":True},"dark"),
                              ("panjang",{"id":3,"kode":"K3","nama":"Nama cabang yang sangat panjang sekali untuk uji (palsu)","banyak":True},"light")]:
            ctx=br.new_context(**p.devices["iPhone 13"],color_scheme=tema); err=[]
            ctx.route("**/*supabase.co/**",lambda r,_q=None:r.fulfill(status=200,content_type="application/json",body="null"))
            pg=ctx.new_page(); pg.on("pageerror",lambda e:err.append(str(e)))
            pg.goto(f"http://127.0.0.1:{PORT}/kasir/"); pg.wait_for_timeout(2500)
            pg.evaluate("""c=>{const A=window.KasirApp,S=A.S;Object.assign(S,{user:{id:'u',email:'kasir@contoh.id'},
               me:{device:'approved',role:'kasir',name:'Kasir contoh',shift:null},catalog:[],screen:'jual',tab:'jual',cabang:c});A.render()}""",cab)
            pg.wait_for_timeout(500)
            h=pg.evaluate("document.querySelector('.head h1').outerHTML")
            ada="cabang-tanda" in h
            lebar=pg.evaluate("document.documentElement.scrollWidth")
            print(nama,"tanda:",ada,"lebar:",lebar,"err:",err[:1])
            if ada!=(cab is not None): gagal.append(nama+": tanda salah")
            if lebar>390: gagal.append(nama+": geser ke samping")
            if err: gagal.append(nama+": galat JS")
            pg.locator(".head").first.screenshot(path=f"_uji/hasil-kasir-{nama}.png")
            ctx.close()
        br.close()
    print("GAGAL:\n"+"\n".join(gagal) if gagal else "LULUS: penanda Kasir")
finally: srv.terminate()
