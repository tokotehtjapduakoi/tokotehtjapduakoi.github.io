# QR tiap bingkai live dibaca pembaca sekelas kamera HP. python _uji/uji_qr_tema.py <bagian 0-8> [polos] [tema=kap,pos]  (polos = QR lama, pembanding)
import sys,io,json,base64,threading,functools,http.server,pathlib
import zxingcpp
from PIL import Image,ImageFilter
from playwright.sync_api import sync_playwright
A=pathlib.Path(__file__).resolve().parent.parent;B=int(sys.argv[1]);polos="polos" in sys.argv;TEMA=next((a[5:].split(",") for a in sys.argv if a.startswith("tema=")),None)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=str(A)));threading.Thread(target=sv.serve_forever,daemon=True).start();U=f"http://127.0.0.1:{sv.server_port}"
D=json.load(open(A/"booth/struk/daftar.json",encoding="utf-8"));K=sorted(k for k in D if k.endswith("-w") and k.split("-")[2] not in ("58","80") and (not TEMA or k[:3] in TEMA or k[:2] in TEMA))[B::9] # "58"/"80" tanpa p = struk pendek lama, tidak dipakai lagi
HTML='<!doctype html><meta charset=utf-8><script src="../kolam/vendor/qrcode-generator-1.4.4.js"></script><script src="inti.js"></script>'+("" if polos else '<script src="qr-tema.js"></script>')+'<script src="struk-bingkai.js"></script>'
JS='''async([k,url])=>{const [j,a,mm]=k.split("-"),M=/^\\d/.test(mm)&&mm!=="4r"?+mm.slice(0,2):mm;await StrukBingkai.pakai(j,a,M);const o=[],buat=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const d=(await (await fetch("struk/daftar.json")).json());for(const cetak of typeof M==="number"?[false,true]:[false]){const cv=StrukBingkai.rangkai({struk:{jenis:j,arah:a,mm:M,benih:"x"},shots:[],lang:"id",cetak,ringan:true,kolamUrl:url,ultah:{nama:"A"}},()=>{},buat),m=d[k.slice(0,-1)+(cetak?"c":"w")];
for(const z of [].concat(m.qr)){const p=14,S=Math.floor(z.s)+2*p,c=buat(S,S);c.getContext("2d").drawImage(cv,Math.ceil(z.x)-p,Math.ceil(z.y)-p,S,S,0,0,S,S);o.push([cetak,z.s,c.toDataURL()])}}return o}'''
FOTO="https://koi.dkandco.id/booth/m/?lang=en&tampil=1#0123456789abcdef0123456789abcdef";KOLAM="https://koi.dkandco.id/kolam/" # kertas foto: tautan kenangan terpanjang; struk: Kolam
n=0;gagal=[];kabur=[];abu=0
with sync_playwright() as p:
    b=p.chromium.launch(channel="msedge");g=b.new_page();g.route("**/booth/_qr.html",lambda r:r.fulfill(body=HTML,content_type="text/html"));g.goto(U+"/booth/_qr.html");g.evaluate("StrukBingkai.muatDaftar()")
    for i,k in enumerate(K):
        URL=KOLAM if k.split("-")[2][:2] in("58","80") else FOTO
        for cetak,s,u in g.evaluate(JS,[k,URL]):
            a=Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGB");n+=1;ok=lambda im:any(r.text==URL for r in zxingcpp.read_barcodes(im));nm=k+(":cetak" if cetak else "")
            if not ok(a):gagal.append(nm)
            if not ok(a.filter(ImageFilter.GaussianBlur(1.2))):kabur.append(nm)
            if cetak:
                t=a.crop((16,16,a.width-16,a.height-16)).convert("L").histogram();abu+=sum(t[1:255])
        if i%15==14:g.reload();g.evaluate("StrukBingkai.muatDaftar()")
    b.close()
print("polos" if polos else "tema","bagian",B,"QR",n,"gagal",len(gagal),gagal[:12],"gagal saat kabur",len(kabur),kabur[:6],"titik abu di termal",abu)
