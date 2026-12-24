"""Judul & tombol pembuka Kolam dan Tiket booth harus terbaca di HP, iPad, laptop (terang & gelap).
Pakai: python _uji/uji_lebar_terbaca.py [folder situs]. Tidak menyentuh Supabase."""
import atexit, io, pathlib, socket, subprocess, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright

AKAR = sys.argv[1] if len(sys.argv) > 1 else str(pathlib.Path(__file__).parent.parent)
with socket.socket() as s: s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", AKAR], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
atexit.register(srv.kill); time.sleep(1.5)

def lum(c):
    f = lambda v: v/12.92 if v <= .03928 else ((v+.055)/1.055)**2.4
    r, g, b = (f(x/255) for x in c); return .2126*r + .7152*g + .0722*b

gagal = 0
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for tema in ("light", "dark"):
        for w, h in ((393, 852), (820, 1180), (1366, 768)):
            c = b.new_context(viewport={"width": w, "height": h}, color_scheme=tema, device_scale_factor=2, reduced_motion="reduce")
            c.route("**/*supabase.co/**", lambda r: r.abort())
            for u, induk, isi in (("kolam/", ".hero ", ("h1", ".tjap", ".janji", "[data-m=masuk]")), ("booth/bayar/", ".top ", ("h1", ".tjap"))):
                g = c.new_page(); g.goto(f"http://127.0.0.1:{PORT}/{u}", wait_until="load", timeout=20000); g.wait_for_selector(induk + "h1"); g.wait_for_timeout(900)
                for q in isi:
                    im = Image.open(io.BytesIO(g.locator(induk + q).first.screenshot())).convert("RGB"); W, H = im.size
                    # tepi dibuang supaya garis tombol tidak ikut terhitung sebagai huruf
                    px = sorted(lum(im.getpixel((x, y))) for x in range(16, W-16, 2) for y in range(H//5, H*4//5, 2))
                    n = max(1, len(px)//60); lo, hi, tengah = px[n], px[-n], px[len(px)//2]
                    k = max((hi+.05)/(tengah+.05), (tengah+.05)/(lo+.05)); ok = k >= 4.5; gagal += not ok
                    print("LULUS" if ok else "GAGAL", tema, w, u, q, round(k, 1))
                g.close()
            c.close()
    b.close()
sys.exit(1 if gagal else 0)
