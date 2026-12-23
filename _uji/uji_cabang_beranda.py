import subprocess, sys, time, socket, json
from playwright.sync_api import sync_playwright
akar=sys.argv[1] if len(sys.argv)>1 else str(__import__("pathlib").Path(__file__).resolve().parent.parent)
with socket.socket() as s: s.bind(("127.0.0.1",0)); PORT=s.getsockname()[1]
srv=subprocess.Popen([sys.executable,"-m","http.server",str(PORT),"--bind","127.0.0.1"],cwd=akar,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
SATU=[{"id":1,"kode":"K","nama":"Caravan","nama_cetak":"Caravan Mahakam Lampion Garden","alamat":None,"jam_buka":None,"jam_tutup":None,"libur":False}]
DUA=SATU+[{"id":2,"kode":"K2","nama":"Uji 2","nama_cetak":"Uji cabang <b>2</b>","alamat":"Jl. Uji","jam_buka":15,"jam_tutup":0,"libur":True}]
def ambil(pg):
    return pg.evaluate("""()=>({cab:document.getElementById('daftar-cabang').innerHTML, pil:document.getElementById('l-maps-atas').outerHTML})""")
gagal=[]
try:
    time.sleep(1)
    with sync_playwright() as p:
        br=p.webkit.launch(); hasil={}
        for nama,data,q in [("tanpa",None,""),("satu",SATU,""),("dua",DUA,""),("galat","ERR",""),("palsu",None,"?cabang=palsu")]:
            ctx=br.new_context(**p.devices["iPhone 13"]); err=[]
            def rute(r,_q=None,data=data):
                if "pos_cabang_publik" in r.request.url:
                    if data=="ERR": return r.fulfill(status=500,body="x")
                    if data is None: return r.fulfill(status=404,body="[]")
                    return r.fulfill(status=200,content_type="application/json",body=json.dumps(data))
                return r.fulfill(status=200,content_type="application/json",body="null")
            ctx.route("**/*supabase.co/**",rute)
            pg=ctx.new_page(); pg.on("pageerror",lambda e:err.append(str(e)))
            pg.goto(f"http://127.0.0.1:{PORT}/{q}"); pg.wait_for_timeout(2000)
            hasil[nama]=ambil(pg); hasil[nama]["err"]=err
            if nama in("dua","palsu"):
                pg.locator("#cabang").scroll_into_view_if_needed(); pg.wait_for_timeout(900)
                pg.locator("#cabang").screenshot(path=f"_uji/hasil-cabang-{nama}.png")
                pg.evaluate("scrollTo(0,0)"); pg.wait_for_timeout(500)
                pg.locator("#l-maps-atas").screenshot(path=f"_uji/hasil-pil-{nama}.png")
            ctx.close()
        br.close()
    t=hasil["tanpa"]
    for n in ("satu","galat"):
        if hasil[n]["cab"]!=t["cab"] or hasil[n]["pil"]!=t["pil"]: gagal.append(n+": berubah padahal cabang satu/galat")
    d=hasil["dua"]
    if "<b>2</b>" in d["cab"] or "&lt;b&gt;" not in d["cab"]: gagal.append("dua: nama tidak di-escape")
    if "Libur hari ini" not in d["cab"] or "15.00–24.00" not in d["cab"]: gagal.append("dua: status/jam salah")
    if 'href="#cabang"' not in d["pil"] or "2 lokasi caravan" not in d["pil"]: gagal.append("dua: pil atas tidak berubah")
    if "Mahakam+Lampion+Garden+Samarinda" not in d["cab"]: gagal.append("dua: peta config cabang K tidak dipakai")
    for n,h in hasil.items():
        if h["err"]: gagal.append(n+": galat JS "+str(h["err"]))
    print("GAGAL:\n"+"\n".join(gagal) if gagal else "LULUS: beranda cabang (tanpa/satu/galat sama, dua & palsu tampil)")
finally: srv.terminate()
