"""Layar hasil kartu Kolam Koi: sesudah kartu dibuka, semua isi harus bisa dicapai dengan geser jari di HP pendek.
Database diblokir, kartu dan poin karangan. Jalankan: python _uji/uji_kartu_gulir.py [553|660|852] [folder gambar] [--safari]"""
import functools, http.server, pathlib, sys, threading
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding="utf-8")
AKAR = pathlib.Path(__file__).resolve().parent.parent
SAFARI = "--safari" in sys.argv; PILIH = [a for a in sys.argv[1:] if a.isdigit()]; GB = next((pathlib.Path(a) for a in sys.argv[1:] if not a.startswith("--") and not a.isdigit()), None)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
D = f"http://127.0.0.1:{sv.server_port}/kolam/"
SISIP = """window.__uji=(t,n)=>{everLama=new Set();S={ever:['kohaku','ogon'],bank:10,_seen:[]};const k=CARDS.filter(c=>c.t===t&&c.id!=='tjap');queue=Array.from({length:n},(_,i)=>k[i%k.length]);
  if(n>=3){const s=queue;queue=[];showRingkas(s)}else showReveal()};
function showReveal(){"""
JS = (AKAR / "kolam/app.js").read_text(encoding="utf-8"); assert JS.count("function showReveal(){") == 1
JS = JS.replace("function showReveal(){", SISIP)
def rute(r):
    u = r.request.url
    if not u.startswith(D[:-7]): return r.abort()
    r.fulfill(status=200, content_type="text/javascript", body=JS) if "/kolam/app.js" in u else r.continue_()
gagal = 0
def cek(ok, t):
    global gagal
    print(("lolos  " if ok else "GAGAL  ") + t, flush=True); gagal += not ok
KOTAK = """()=>{const o=[...document.querySelectorAll('.reveal:not(.keluar)')].pop(),k=s=>{const e=o.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]};
return {tinggi:innerHeight,atas:k('.flip')||k('h2'),bagikan:k('.shr')||k('.story-rv'),selesai:k('button.gold'),tutup:(()=>{const b=o.querySelector('button.gold').getBoundingClientRect(),e=document.elementFromPoint(b.left+b.width/2,Math.min(b.top+b.height/2,innerHeight-2));return !!(e&&e.closest('button.gold'))})(),lebar:document.documentElement.scrollWidth-innerWidth,geser:(()=>{o.scrollTo(90,90);const r=[o.scrollLeft,o.scrollTop];o.scrollTo(0,0);return r.join()})()}}"""
def geser(g, dy):
    if SAFARI: g.evaluate("dy=>{for(const e of document.querySelectorAll('.reveal:not(.keluar), .reveal:not(.keluar) *'))if(/auto|scroll/.test(getComputedStyle(e).overflowY))e.scrollBy(0,-dy)}", dy); g.wait_for_timeout(100); return
    # sentuhan jari asli per titik: Input.synthesizeScrollGesture tidak menggulir apa pun di Edge tanpa layar
    c = g.context.new_cdp_session(g); v = g.viewport_size; x = v["width"] // 2; y0, y1 = (v["height"] - 60, 60) if dy < 0 else (60, v["height"] - 60)
    kirim = lambda t, y=None: c.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [] if y is None else [{"x": x, "y": y}]})
    kirim("touchStart", y0)
    for i in range(1, 13): kirim("touchMove", y0 + (y1 - y0) * i / 12); g.wait_for_timeout(12)
    kirim("touchEnd"); c.detach(); g.wait_for_timeout(250)
with sync_playwright() as p:
    b = p.webkit.launch() if SAFARI else p.chromium.launch(channel="msedge")
    for l, t in [u for u in ((375, 553), (393, 660), (393, 852)) if not PILIH or str(u[1]) in PILIH]:
        for nama, tier, n in (("R", "R", 1), ("SR", "SR", 1), ("UR", "UR", 1), ("kartu terakhir dari 2", "R", 2), ("ringkasan 10", "R", 10)):
            c = b.new_context(viewport={"width": l, "height": t}, has_touch=True, is_mobile=True, service_workers="block"); g = c.new_page(); er = []; g.on("pageerror", lambda e: er.append(str(e)[:120])); g.route("**/*", rute)
            g.goto(D, wait_until="domcontentloaded"); g.wait_for_function("()=>!!window.__uji", timeout=15000); g.wait_for_timeout(500)
            g.evaluate("([a,b])=>{document.querySelectorAll('[role=alertdialog]').forEach(d=>{let x=d;while(x.parentElement&&x.parentElement!==document.body)x=x.parentElement;x.remove()});window.__uji(a,b)}", [tier, n]); g.wait_for_timeout(300)
            if n < 3:
                for i in range(n):
                    o = g.locator(".reveal:not(.keluar)").last; o.locator(".flip").click(); o.locator("button.gold").wait_for(); g.wait_for_timeout(900)
                    g.wait_for_timeout(300)
                    if g.locator(".pentas-ur").count(): g.locator(".pentas-ur").click()  # pertunjukan 4 detik, ketuk untuk lanjut; tidak ada di HP lambat
                    if i < n - 1: o.locator("button.gold").click(); g.wait_for_timeout(700)
            else:
                g.evaluate("document.querySelector('.reveal .lewati').click()"); g.locator(".story-rv").wait_for(); g.wait_for_timeout(500)
            a = g.evaluate(KOTAK)
            if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / f"{l}x{t}-{nama.replace(' ', '-')}.png"))
            for _ in range(3): geser(g, -t)
            w = g.evaluate(KOTAK)
            for _ in range(3): geser(g, t)
            z = g.evaluate(KOTAK)
            awal = n >= 3 or (a["atas"][0] >= 0 and a["selesai"][1] <= t and a["tutup"])
            cek(awal and w["bagikan"][1] <= t and z["atas"][0] >= 0 and a["lebar"] <= 0 and a["geser"] == "0,0" and not er, f"{l}x{t} {nama}: awal {a['atas']}, Selesai {a['selesai']}, digeser ke bawah Bagikan {w['bagikan']}, kembali ke atas {z['atas']} {er}")
            if l == 393 and n == 1 and tier == "R":
                g.locator(".reveal button.gold").click(); g.wait_for_timeout(900); cek(g.locator(".reveal:not(.keluar)").count() == 0, f"{l}x{t}: Selesai menutup layar kartu")
                s = g.evaluate("()=>{const s=getComputedStyle(document.body,'::before');return [s.position,s.height,s.backgroundColor]}"); cek(s[0] == "fixed" and s[1] != "auto" and float(s[1][:-2]) >= 6 and "rgba" not in s[2], f"alas di belakang jam HP {s}")
            c.close()
    b.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
