"""Papan Karavan di beranda (assets/papan.js). Supabase ditiru. Pakai: python uji_papan_karavan.py [folder gambar]"""
import functools, http.server, json, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=str(pathlib.Path(__file__).parent.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
V = lambda m, l: [{"id": 1, "name": "SIZE M", "price": m, "sold_out": False}, {"id": 2, "name": "SIZE L", "price": l, "sold_out": False}]
MENU = [{"name": "TEH TARIK TJAP DUA KOI", "variants": V(15000, 22000)}, {"name": "MILO TEH TARIK", "variants": V(20000, 27000)}, {"name": "MATCHA TEH TARIK", "variants": V(25000, 32000)}, {"name": "HOUJICHA TEH TARIK", "variants": V(25000, 32000)}, {"name": "iPadBooth", "variants": [{"name": "<b>x</b>", "price": 1}]}]
gagal = []
def cek(ok, teks):
    print("OK   " if ok else "GAGAL", teks)
    if not ok: gagal.append(teks)
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge") if sys.platform == "win32" else p.chromium.launch()
    def buka(jam="2026-12-25T11:42:00Z", lebar=393, menu=MENU, segera=False, **kw):  # 11.42 UTC = 19.42 WITA
        c = br.new_context(viewport={"width": lebar, "height": 852}, device_scale_factor=2, has_touch=True, is_mobile=lebar < 700, **kw)
        c.route("**/*supabase.co/**", lambda r: r.fulfill(status=200 if menu is not None or "order_menu" not in r.request.url else 500, content_type="application/json", body=json.dumps(menu) if "order_menu" in r.request.url else json.dumps({"isi": {"toko": {"segera": segera}}}) if "isi_baca" in r.request.url and segera is not None else "{}" if "isi_baca" in r.request.url else "[]", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
        pg = c.new_page(); pg.galat = []; pg.on("pageerror", lambda e: pg.galat.append(str(e))); pg.on("console", lambda m: pg.galat.append(m.text) if "Content Security" in m.text else None)
        pg.clock.set_fixed_time(jam); pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/", wait_until="load"); pg.wait_for_selector("#papan-karavan .pk-toko", state="attached"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelector('#papan-karavan').scrollIntoView({block:'start',behavior:'instant'})"); pg.wait_for_timeout(1600); return pg
    def foto(pg, nama):
        if not GAMBAR: return
        pg.add_style_tag(content=".musik,.ch-mini{visibility:hidden!important}")
        pg.wait_for_timeout(300); GAMBAR.mkdir(parents=True, exist_ok=True); b = pg.evaluate("(()=>{const r=document.querySelector('#papan-karavan').getBoundingClientRect();return [r.top+scrollY,r.height]})()")
        pg.screenshot(path=str(GAMBAR / f"{nama}.png"), full_page=True, clip={"x": 0, "y": b[0] - 14, "width": pg.viewport_size["width"], "height": b[1] + 30})
    teks = lambda pg, s: pg.inner_text("#papan-karavan " + s)
    for lebar in (320, 393, 1024):
        a = buka(lebar=lebar)
        u = a.evaluate("""()=>({lebih:document.documentElement.scrollWidth-innerWidth,kecil:[...document.querySelectorAll('.pk button,.pk a')].filter(e=>e.getBoundingClientRect().height<43.5||e.scrollWidth>e.clientWidth+1).map(e=>e.textContent),
          keluar:[...document.querySelectorAll('.pk-k')].filter(e=>e.getBoundingClientRect().right+4>innerWidth||e.scrollHeight>e.clientHeight+1).map(e=>e.className)})""")
        cek(u["lebih"] <= 0 and not u["kecil"] and not u["keluar"] and not a.galat, f"{lebar} px: tidak melebar, bayangan utuh, tombol cukup besar {u} {a.galat[:1]}"); foto(a, f"buka-{lebar}")
        if lebar == 393:
            cek(teks(a, ".pk-status") == "Buka sampai 24.00", "saat buka"); cek("Rp15.000" in teks(a, ".pk-harga"), "awal: Original SIZE M")
            a.click(".pk-size [data-u=L]"); cek(teks(a, ".pk-harga") == "Rp22.000" and "SIZE L" in teks(a, ".pk-nama"), "SIZE L: struk ikut")
            a.click(".pk-rasa button:nth-child(3)"); cek(teks(a, ".pk-harga") == "Rp32.000" and "Matcha" in teks(a, ".pk-nama") and a.get_attribute(".pk-pesan", "href") == "menu/" and a.text_content(".pk-rasa-teks") == "matcha", "Matcha: gelas dan struk ikut")
            cek(a.locator(".pk [aria-pressed=true]").count() == 2, "pilihan terbaca pembaca layar"); a.wait_for_timeout(700); foto(a, "matcha-L")
        a.context.close()
    a = buka("2026-12-25T03:00:00Z"); a.wait_for_timeout(1000); cek(teks(a, ".pk-status") == "Buka lagi jam 16.00" and a.evaluate("getComputedStyle(document.querySelector('.pk-siang')).opacity") == "1", "saat tutup: siang"); foto(a, "tutup"); a.context.close()
    baca = lambda a: a.evaluate("['#jam-buka','.jam-hidup','.pk-status','.status','.sapa__yuk'].map(s => document.querySelector(s).textContent.trim())")
    for sg in (True, None):   # diterbitkan pemilik, atau sakelarnya belum dipasang di database
        a = buka(segera=sg); cek(baca(a) == ["Segera buka", "Sementara ini Tea.in tetap jualan di Lampion Garden", "Segera buka", "Segera", "Tanggal bukanya kami kabari di Instagram."] and "16.00" not in a.inner_text("body") and not a.galat, f"segera={sg}: tidak ada jam di mana pun {baca(a)}")
        cek(a.evaluate("getComputedStyle(document.querySelector('.pk-status i')).backgroundColor") == "rgb(201, 162, 75)", "segera: titik kuning, bukan hijau"); foto(a, f"segera-{sg}"); a.context.close()
    a = buka(); cek(baca(a)[:1] + baca(a)[2:] == ["Buka 16.00\u201324.00", "Buka sampai 24.00", "Buka", "Mampir dulu, yuk!"] and "Sedang buka" in baca(a)[1] and a.evaluate("getComputedStyle(document.querySelector('.pk-status i')).backgroundColor") == "rgb(30, 154, 90)", f"pemilik menyalakan Toko buka: semua tulisan jam kembali {baca(a)}")
    a.reload(); a.wait_for_timeout(300); cek(a.inner_text("#jam-buka").startswith("Buka 16"), "kunjungan berikutnya langsung benar"); a.context.close()
    a = buka(menu=None); cek(not a.is_visible(".pk-gelas") and not a.is_visible(".pk-struk") and a.is_visible(".pk-cap") and not a.galat, "menu gagal dimuat: tanpa harga tebakan"); a.context.close()
    a = buka(reduced_motion="reduce"); cek(a.evaluate("getComputedStyle(document.querySelector('.pk-ayun')).animationName") == "none", "kurangi gerakan: diam"); br.close()
print("LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
