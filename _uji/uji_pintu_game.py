"""Pintu masuk game (tamu, tanpa akun): Mahjong, Mahjong 4, Jendral online. Supabase ditiru. Pakai: python uji_pintu_game.py [folder gambar]"""
import functools, http.server, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
gagal = []
def cek(ok, teks):
    print("OK   " if ok else "GAGAL", teks)
    if not ok: gagal.append(teks)

with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge") if sys.platform == "win32" else p.chromium.launch()
    for game in ("mahjong", "mahjong4", "jendral"):
        for lebar, tinggi, tema in ((390, 844, "light"), (390, 844, "dark"), (320, 568, "light")):
            ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, device_scale_factor=2, color_scheme=tema, has_touch=True, is_mobile=True)
            ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
            ctx.add_init_script("localStorage.setItem('jd-tutor','1')")
            pg = ctx.new_page(); galat = []
            pg.on("pageerror", lambda e: galat.append(str(e))); pg.on("console", lambda m: galat.append(m.text) if "Content Security" in m.text else None)
            pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/kolam/{game}/", wait_until="networkidle")
            if game == "jendral": pg.click("#jd-online [data-ruang=pilih]")
            pg.wait_for_selector(".pg-adegan"); pg.wait_for_timeout(900)
            u = pg.evaluate("""()=>({lebih:document.documentElement.scrollWidth-innerWidth,
              tautan:[...document.querySelectorAll('.pg-aksi a')].map(a=>[a.textContent,a.getAttribute('href')]),
              kecil:[...document.querySelectorAll('.pg-aksi .btn')].filter(b=>b.getBoundingClientRect().height<44||b.scrollWidth>b.clientWidth+1).length,
              bawah:Math.round(document.querySelector('.pg-aksi a').getBoundingClientRect().bottom),benda:document.querySelectorAll('.pg-benda>*').length,pin:/\\bPIN\\b/.test(document.querySelector('#app').innerText)})""")
            cek(u["lebih"] <= 0 and not u["kecil"] and u["benda"] == 5 and not u["pin"] and not galat and u["bawah"] <= tinggi
                and u["tautan"] == [["Daftar gratis", "../?daftar=1"], ["Sudah punya akun? Masuk", "../?tab=game"]], f"{game} {lebar} {tema}: rapi, tombol daftar di layar pertama ({u['bawah']} px) {galat[:2]}")
            if GAMBAR: GAMBAR.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(GAMBAR / f"{game}-{lebar}-{tema}.png"))
            ctx.close()
    ctx = br.new_context(viewport={"width": 320, "height": 568}); ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="null", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
    pg = ctx.new_page()
    for w in (320, 360, 390, 412): pg.set_viewport_size({"width": w, "height": 700}); pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/kolam/poster.html"); cek(pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, f"poster {w} px tidak melebar")
    pg.emulate_media(media="print"); pg.set_viewport_size({"width": 397, "height": 560}); cek(abs(pg.evaluate("document.querySelector('.a6').getBoundingClientRect().width") - 396.85) < 1, "poster cetak tetap 105 mm")
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/kolam/?daftar=1"); br.close()
print("LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
