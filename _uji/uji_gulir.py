# Uji: papan terbuka dari atas walau lobi sedang tergulir (layar kecil 320x568). Dari akar repo: python _uji/uji_gulir.py
import functools, http.server, pathlib, threading
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
gagal = 0
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    for game, waktu in (("catur", "5 menit"), ("catur", "Santai"), ("dam", None)):
        ctx = br.new_context(viewport={"width": 320, "height": 568}, has_touch=True); ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]"))
        pg = ctx.new_page(); pg.goto(f"http://127.0.0.1:{web.server_port}/kolam/{game}/"); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(500); pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        if waktu: pg.get_by_role("button", name=waktu).click()
        pg.evaluate("scrollTo(0, 9999)"); pg.locator("button", has_text="Mudah").first.click(); pg.wait_for_timeout(1500)
        y = pg.evaluate("Math.round(scrollY)"); ok = y == 0; gagal += not ok; print("ok   " if ok else "GAGAL", game, waktu or "", "papan terbuka dari atas, gulir", y, flush=True); ctx.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {gagal}"); raise SystemExit(bool(gagal))
