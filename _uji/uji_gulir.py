# Uji: papan terbuka dari atas walau lobi sedang tergulir (layar kecil 320x568), di semua game yang punya lobi.
# Dari akar repo: python _uji/uji_gulir.py [game ...]     (perlu playwright + Edge; Supabase dijawab tiruan)
import functools, http.server, pathlib, re, sys, threading
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
GAME = sys.argv[1:] or "balik-kartu cangkulan catur congklak dam empat-sejajar gaple jendral juragan-mahakam lima-lampion ludo pasangan perang-kapal petak-kolam solitaire sudoku ular-tangga warna-kedai".split()
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
MULAI = re.compile(r"^(Mudah|Mulai|Main)", re.I)
gagal = 0; lewat = []
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    for game in GAME:
        ctx = br.new_context(viewport={"width": 320, "height": 568}, has_touch=True); ctx.set_default_timeout(6000); ctx.add_init_script("localStorage.setItem('wk-tutor','1')")
        ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]"))
        pg = ctx.new_page(); galat = []; pg.on("pageerror", lambda e: galat.append(str(e)[:120]))
        pg.goto(f"http://127.0.0.1:{web.server_port}/kolam/{game}/"); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(500); pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        pg.evaluate("scrollTo(0, 99999)"); awal = pg.evaluate("Math.round(scrollY)"); t = pg.locator(".gm-lobi button:visible").filter(has_text=MULAI)
        if not t.count(): lewat.append(game); ctx.close(); continue
        t.first.click(); pg.wait_for_timeout(1800); pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        if pg.locator(".gm-lobi").count(): lewat.append(game); ctx.close(); continue
        y = pg.evaluate("Math.round(scrollY)")
        # Papan dari atas, ATAU game sengaja menggulir tepat ke mejanya supaya tombol main muat (R.paskan): meja tidak boleh tertinggal di atas layar dan tombol utama harus di dalam layar.
        pas = pg.evaluate("()=>{const m=document.querySelector('[id$=\"-mainan\"]');if(!m)return false;const t=m.getBoundingClientRect().top;return t>=-2&&t<=12}")
        ok = (y == 0 or pas) and not galat; gagal += not ok
        print("ok   " if ok else "GAGAL", game, f"lobi digulir {awal} px, papan terbuka di gulir {y}" + (" (pas di meja)" if y and pas else ""), galat[:1] or "", flush=True); ctx.close()
    br.close()
print("tidak diperiksa (tombol mulainya lain):", " ".join(lewat) or "-")
print("SEMUA LULUS" if not gagal else f"GAGAL {gagal}"); raise SystemExit(bool(gagal))
