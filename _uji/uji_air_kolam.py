"""Air beriak di halaman pembuka Kolam (kolam/air.js). Supabase ditiru. Pakai: python uji_air_kolam.py"""
import functools, http.server, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=str(pathlib.Path(__file__).parent.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
gagal = []
def cek(ok, teks):
    print("OK   " if ok else "GAGAL", teks)
    if not ok: gagal.append(teks)
TANPA = "HTMLCanvasElement.prototype.getContext=(o=>function(t,...a){return /webgl/.test(t)?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext)"
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    def buka(skrip="", **kw):
        c = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, **kw)
        c.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="null", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
        if skrip: c.add_init_script(skrip)
        pg = c.new_page(); pg.galat = []; pg.on("pageerror", lambda e: pg.galat.append(str(e))); pg.on("console", lambda m: pg.galat.append(m.text) if m.type == "error" else None)
        pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/kolam/", wait_until="networkidle"); pg.wait_for_selector(".hero"); pg.wait_for_timeout(500); return pg
    n = lambda pg: pg.evaluate("document.querySelectorAll('.air-riak').length"); jalan = lambda pg: pg.evaluate("AirKolam.jalan()")
    def tunggu(pg, nilai):  # pengamat layar menjawab tidak seketika
        for _ in range(30):
            if jalan(pg) == nilai: return True
            pg.wait_for_timeout(100)
        return False
    a = buka()
    for _ in range(4):  # laptop sedang sibuk = halaman memilih mode ringan sendiri; ulangi sampai layarnya lancar
        if not a.evaluate("document.documentElement.classList.contains('ringan')"): break
        a.context.close(); a = buka()
    cek(n(a) == 1 and jalan(a) and not a.galat, f"air jalan tanpa galat dan CSP aman {a.galat[:2]}")
    cek(a.evaluate("(()=>{const k=document.querySelector('.air-riak');return k.width*k.height<=121000})()"), "titik gambar dibatasi")
    a.evaluate("scrollTo(0,document.body.scrollHeight)"); cek(tunggu(a, False), "berhenti saat di luar layar")
    a.evaluate("scrollTo(0,0)"); cek(tunggu(a, True), "jalan lagi saat terlihat")
    for i in range(3): a.click(".hero [data-m=daftar]"); a.click(".hero [data-m=masuk]")
    cek(tunggu(a, True) and n(a) == 1, "ganti tombol berkali-kali: tetap satu kanvas")
    a.evaluate("dispatchEvent(new Event('gerak-ringan'))"); cek(n(a) == 0 and not jalan(a), "mode ringan: kembali ke latar biasa")
    b = buka(reduced_motion="reduce"); cek(n(b) == 0 and not b.galat, "kurangi gerakan: latar biasa")
    c = buka(TANPA); cek(n(c) == 0 and not c.galat, "tanpa WebGL: latar biasa"); br.close()
print("LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
