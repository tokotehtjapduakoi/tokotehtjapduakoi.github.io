# Pustaka supabase-js gagal dimuat (server pustaka/sinyal putus) = pesan sinyal + "Coba lagi", bukan teks teknis.
# Jalankan: python _uji/uji_pustaka_gagal.py
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
HALAMAN = ["dompet/", "kasir/", "kasir/cek-barang/", "kasir/cek-barang/pemilik.html", "kasir/panduan/", "kolam/admin/", "kolam/", "siaran/"]
JUDUL = set()
TEKNIS = ("SUPABASE", "Supabase", "config.js", "PANDUAN", "database")


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def pustaka(req): return req.resource_type == "script" and "supabase" in req.url.rsplit("/", 1)[-1]


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{sv.server_port}/"
# Pustaka tiruan: cukup untuk membuktikan halaman jalan lagi sesudah pustaka termuat, tanpa menyentuh server asli.
TIRUAN = """window.supabase={createClient:()=>({auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},
getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}})},rpc:async()=>({data:null,error:null}),
from:()=>({select:()=>({})}),channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};"""

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    gagal = []
    for u in HALAMAN:
        c = b.new_context(viewport={"width": 360, "height": 740}, service_workers="block")
        mati = {"ya": True}

        def atur(r):
            if pustaka(r.request):
                return r.abort() if mati["ya"] else r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=TIRUAN)
            return r.continue_() if r.request.url.startswith(dasar) else r.abort()
        c.route("**/*", atur)
        # Isi tiruan berbeda dari berkas asli, jadi kunci integritas dilepas hanya di uji ini.
        c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true})")
        g = c.new_page()
        try:
            g.goto(dasar + u, wait_until="load")
            pesan = g.get_by_role("alertdialog")
            pesan.wait_for(timeout=3000)
            teks = pesan.inner_text()
            assert teks not in JUDUL or u.endswith("pemilik.html"), f"kalimat sama dengan halaman lain: {teks}"  # dua halaman Cek Barang memang berbagi
            JUDUL.add(teks)
            assert pesan.locator("svg").count() == 1 and not any(t in teks for t in TEKNIS), teks
            tombol = pesan.get_by_role("button", name="Coba lagi")
            assert tombol.evaluate("e=>e===document.activeElement"), "tombol belum terpilih"
            k = tombol.bounding_box()
            assert k["height"] >= 44, k
            # yang terlihat di tengah layar memang pesan ini, bukan teks teknis di bawahnya
            assert g.evaluate("()=>!!document.elementFromPoint(innerWidth/2,innerHeight-20).closest('[role=alertdialog]')"), "teks lama masih kelihatan"
            assert g.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "melebar"
            if os.environ.get("POTRET"): g.screenshot(path=os.path.join(os.environ["POTRET"], u.strip("/").replace("/", "-").replace(".html", "") + ".png"))
            with g.expect_navigation(wait_until="load"): tombol.click()  # masih putus: pesan yang sama lagi
            pesan.wait_for(timeout=3000)
            mati["ya"] = False
            with g.expect_navigation(wait_until="load"): tombol.click()  # bukan wait_for_function: ditolak CSP halaman di Playwright 1.49
            assert g.evaluate("!!window.supabase") and pesan.count() == 0, "belum pulih"
            print("ok", u)
        except Exception as e:
            gagal.append(u); print("GAGAL", u, str(e).split("\n")[0][:200])
        c.close()

    # Config kosong tetap memakai pesan lama, tanpa pesan sinyal.
    c = b.new_context(service_workers="block")
    c.route("**/*", lambda r: r.fulfill(content_type="text/javascript", body="window.DOMPET_CONFIG={}") if r.request.url.endswith("dompet/config.js")
            else r.fulfill(content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=TIRUAN) if pustaka(r.request)
            else r.continue_() if r.request.url.startswith(dasar) else r.abort())
    c.add_init_script("new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.tagName==='SCRIPT'&&n.removeAttribute('integrity')))).observe(document,{childList:true,subtree:true})")
    g = c.new_page(); g.goto(dasar + "dompet/", wait_until="load")
    g.get_by_text("belum disambungkan ke database").wait_for(timeout=3000)
    assert g.get_by_role("alertdialog").count() == 0
    print("ok config kosong")
    b.close()
sv.shutdown()
assert not gagal, "gagal: " + ", ".join(gagal)
print("SEMUA LULUS")
