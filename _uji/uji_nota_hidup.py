"""Isi nota hidup: tiap keadaan, satu ajakan utama, batas ulasan, pesan lagi, sinyal putus. Supabase ditiru, data karangan.
Pakai: python uji_nota_hidup.py [edge|webkit] [folder gambar]"""
import datetime as dt, json, pathlib, socket, subprocess, sys
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).parent.parent; mesin = sys.argv[1] if len(sys.argv) > 1 else "edge"
GBR = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
K = f"http://127.0.0.1:{port}/nota/?kode=ABCDE-23456"; gagal = []
def cek(ok, t):
    print("OK   " if ok else "GAGAL", t)
    if not ok: gagal.append(t)
H = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
KINI = dt.datetime(2027, 1, 6, 12, 0, tzinfo=dt.timezone.utc)  # 20.00 WITA, karavan buka
def nota(klaim="siap", menit=6, no="K270106-012", **k):
    return {"no": no, "at": (KINI - dt.timedelta(minutes=menit)).isoformat(), "subtotal": 37000, "diskon": 0, "total": 37000, "metode": "QRIS", "tunai": None, "kembali": None, "status": "lunas", "klaim": klaim,
            "lines": [{"item": "TEH TARIK TJAP DUA KOI", "variant": "SIZE M", "qty": 1, "price": 15000, "free": False, "options": ""}, {"item": "MATCHA TEH TARIK", "variant": "SIZE L", "qty": 1, "price": 22000, "free": False, "options": ""},
                      {"item": "ES TEH", "variant": "SIZE M", "qty": 1, "price": 0, "free": True, "options": ""}], **k}
uk = lambda i, n, p, h=False: {"id": i, "name": n, "price": p, "sold_out": h}
MENU = [{"id": i, "name": n, "category": k, "description": None, "photo_url": None, "options": [], "variants": v} for i, n, k, v in (
    (1, "TEH TARIK TJAP DUA KOI", "Minuman", [uk(10, "SIZE M", 16000)]), (2, "MATCHA TEH TARIK", "Minuman", [uk(20, "SIZE L", 22000, True)]), (3, "iPadBooth", "Booth", [uk(30, "Strip foto", 25000), uk(31, "Tambah cetak strip", 5000)]))]
def hidup(keadaan="dibuat", **k):
    return {"aktif": True, "keadaan": keadaan, "nomor": 12, "depan": 2, "lama": False, "booth": True, "ulasan": "https://g.page/r/contoh/review", "story": True, "story_min": 30000,
            "kartu": {"id": "sanke", "nama": "Koi Sanke"}, "lagi": True, "ramai": True, "salah": True, **k}
try:
    with sync_playwright() as p:
        br = p.webkit.launch() if mesin == "webkit" else p.chromium.launch(channel="msedge")
        def buka(n, h, ingat=None, lebar=390, gelap=False):
            c = br.new_context(viewport={"width": lebar, "height": 844}, has_touch=True, device_scale_factor=2, reduced_motion="reduce", color_scheme="dark" if gelap else "light")
            c.isi = {"n": n, "h": h, "putus": False, "kali": 0}
            def r(x):
                a = x.request.url
                if "pos_public_order_menu" in a: return x.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps(MENU))
                if "pos_pesan_online" in a: return x.fulfill(status=200, content_type="application/json", headers=H, body='{"buka":true,"sebab":null}')
                if "pos_nota_batal" in a: return x.fulfill(status=200 if c.isi["n"].get("uang") else 404, content_type="application/json", headers=H, body=json.dumps(c.isi["n"].get("uang") or {}))
                if "pos_nota_ulasan" in a: c.isi.setdefault("ulasan", []).append(x.request.post_data_json); return x.fulfill(status=204, headers=H)
                if "pos_nota_hidup" in a:
                    c.isi["kali"] += 1
                    if c.isi["putus"]: return x.abort()
                    if c.isi["h"] == 404: return x.fulfill(status=404, headers=H, body="{}")
                    return x.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps(c.isi["h"]))
                x.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps(c.isi["n"]))
            c.route("**/*supabase.co/**", r); c.route("**/*g.page/**", lambda x: x.fulfill(status=200, body="google"))
            g = c.new_page(); g.clock.install(time=KINI); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
            if ingat: c.add_init_script(f"if(!localStorage.getItem('nota.ingat'))localStorage.setItem('nota.ingat',{json.dumps(json.dumps(ingat))})")
            g.goto(K); g.wait_for_selector(".struk"); g.wait_for_selector(".app.hidup") if h != 404 and h["aktif"] and n["status"] == "lunas" else g.wait_for_timeout(300)
            if g.locator("#nh-story").count(): g.wait_for_selector("#nh-story[data-jadi]")
            g.wait_for_timeout(150); return g
        utama = lambda g: [t.strip() for t in g.locator(".btn:not(.ghost)").all_inner_texts()]
        ada = lambda g, t: g.get_by_text(t).count() > 0
        def foto(g, nama):
            cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), nama + ": tidak melebar keluar layar"); cek(not g.galat, nama + f": tanpa galat {g.galat}")
            if GBR: GBR.mkdir(exist_ok=True); g.screenshot(path=str(GBR / (nama + ".png")), full_page=True)
        tutup = lambda g: g.context.close()

        g = buka(nota(), 404); cek(utama(g) == ["Tarik kartu koi"] and g.locator(".karcis,#nh-salah a").count() == 0, "fungsi belum dipasang: halaman tetap seperti sekarang"); foto(g, "0-sebelum"); tutup(g)
        g = buka(nota(), {"aktif": False, "salah": False}); cek(g.locator(".karcis,#nh-salah a").count() == 0 and utama(g) == ["Tarik kartu koi"], "sakelar mati: halaman tetap seperti sekarang"); tutup(g)

        uang = {"at": KINI.isoformat(), "jumlah": 37000, "diserahkan": None, "teks": "Maaf ya, <b>kami</b> salah input."}
        for nm, u, isi in (("b1-batal-lama", None, None), ("b2-batal-belum-diserahkan", uang, "Ambil di kasir"), ("b3-batal-diserahkan", {**uang, "diserahkan": KINI.isoformat()}, "Diserahkan")):
            g = buka(nota("batal", status="batal", **({"uang": u} if u else {})), 404); g.wait_for_timeout(300)
            cek(ada(g, "kabari kami") and utama(g) == ["Tanya lewat WhatsApp"] and g.locator(".nb-uang").count() == bool(u), nm + ": satu tombol, uang kembali tampil bila dicatat")
            if u: cek("Rp37.000" in g.locator(".nb-uang").inner_text() and isi in g.locator(".nb-uang").inner_text() and g.locator("#nb-uang p b").count() == 0, nm + ": jumlah, keadaan, teks tidak menjadi HTML")
            foto(g, nm); tutup(g)

        g = buka(nota(), hidup()); cek(g.locator(".karcis b").inner_text() == "12" and ada(g, "Sedang dibuat, 2"), "menunggu: nomor 12 dan 2 pesanan lagi")
        cek(utama(g) == ["Tarik kartu koi"] and g.locator(".booth-baris").count() == 1, "menunggu: satu tombol utama + satu baris booth"); foto(g, "1-menunggu")
        g.context.isi["h"] = hidup("siap", depan=0); g.clock.run_for(16000); g.wait_for_selector(".antre.siap")
        cek(ada(g, "Sudah siap, ambil ya!") and g.locator(".booth-baris").count() == 0, "berubah sendiri jadi siap, baris booth hilang"); foto(g, "2-siap")
        g.context.isi["putus"] = True; g.clock.run_for(16000); g.wait_for_timeout(200); cek("Sinyal putus" in g.locator("#nh-putus").inner_text() and g.locator(".karcis b").inner_text() == "12", "sinyal putus: nomor tetap ada, jam terakhir dicek disebut"); g.context.isi["putus"] = False
        g.context.isi["h"] = hidup("diambil"); g.clock.run_for(16000); g.wait_for_selector(".antre", state="detached"); n = g.context.isi["kali"]; g.clock.run_for(60000); g.wait_for_timeout(100)
        cek(g.context.isi["kali"] == n and utama(g) == ["Tarik kartu koi"], "diambil: berhenti mengecek, tarik kartu jadi utama"); foto(g, "3-diambil"); tutup(g)

        g = buka(nota(), hidup(booth=False, lama=True)); cek(ada(g, "Tanya kasir ya, sebut nomor") and g.locator(".booth-baris,.barisan").count() == 0, "terlalu lama belum ditandai: suruh tanya kasir"); tutup(g)
        g = buka(nota(), hidup(depan=0)); cek(ada(g, "habis ini"), "tidak ada antrean di depan"); tutup(g)
        g = buka(nota(), hidup("siap")); g.click("#nh-ambil"); cek(g.locator(".antre").count() == 0, "Sudah kuambil: pindah tanpa menunggu kru"); g.reload(); g.wait_for_selector(".app.hidup"); cek(g.locator(".antre").count() == 0, "dibuka lagi: tetap sudah diambil"); tutup(g)
        g = buka(nota(no="K270106-012", menit=8), hidup("dibuat")); g.clock.set_system_time(KINI + dt.timedelta(hours=4, minutes=1)); g.reload(); g.wait_for_selector(".app.hidup"); cek(g.locator(".antre").count() == 0, "lewat 4 jam: nomor tidak ditampilkan"); tutup(g)

        g = buka(nota("dipakai", 25), hidup("diambil")); cek(utama(g) == ["Tulis di Google"] and ada(g, "Gimana minumannya?"), "sesudah kartu ditarik: ulasan jadi satu-satunya tombol utama")
        cek(g.locator("#nh-simpan").count() == 1 and ada(g, "es teh gratis atau 1 tarikan"), "kartu Story di bawahnya, bonus disebut karena belanja cukup"); foto(g, "4-ulasan")
        if GBR: import base64; (GBR / "story.png").write_bytes(base64.b64decode(g.evaluate("document.getElementById('nh-story').toDataURL('image/png').split(',')[1]")))
        with g.expect_popup(): g.click("#nh-ulasan")
        g.clock.run_for(1000); g.wait_for_timeout(200); cek([x["p_buka"] for x in g.context.isi["ulasan"]] == [False, True], "server diberi tahu: ajakan tampil, lalu dibuka")
        cek(utama(g) == ["Bagikan"], "ulasan sudah dibuka: tidak ditanya lagi, Story jadi utama"); tutup(g)
        g = buka(nota("dipakai", 25), hidup("diambil"), {"ulasan": "K270101-003"}); cek(not ada(g, "Gimana minumannya?"), "pernah diajak di nota lain: tidak diajak lagi"); tutup(g)
        for u in (None, "javascript:alert(1)", "https://google.com.jahat.id/x", "http://g.page/r/x"):
            g = buka(nota("dipakai", 25), hidup("diambil", ulasan=u)); cek(not ada(g, "Gimana minumannya?"), f"tautan ulasan {u}: tanpa tombol"); tutup(g)
        g = buka(nota("dipakai", 25, total=15000), hidup("diambil")); cek(not ada(g, "es teh gratis"), "belanja di bawah syarat: bonus tidak dijanjikan"); tutup(g)
        g = buka(nota("dipakai", 25), hidup("diambil", story=False, ulasan=None)); cek(utama(g) == [], "semua ajakan dimatikan: tidak ada tombol utama"); tutup(g)

        g = buka(nota("dipakai", 60 * 30, "K270105-012"), hidup("lewat")); cek(utama(g) == ["Pesan ini lagi"] and g.locator(".karcis").count() == 0 and not ada(g, "Gimana minumannya?"), "hari lain: pesan lagi utama, nomor dan ulasan tidak ada")
        cek("ES TEH" not in g.locator(".lagi").inner_text().upper().replace("TEH TARIK", ""), "barang gratis tidak ikut dipesan lagi"); foto(g, "5-hari-lain")
        g.evaluate("document.getElementById('nh-lagi').addEventListener('click',e=>e.preventDefault())"); g.click("#nh-lagi"); L = json.loads(g.evaluate("sessionStorage.getItem('menu.lagi')"))
        cek([x["item"] for x in L] == ["TEH TARIK TJAP DUA KOI", "MATCHA TEH TARIK"] and all("price" not in x for x in L), "titipan ke Menu: tanpa barang gratis dan tanpa harga lama"); tutup(g)
        n = nota("dipakai", 60 * 30, "K270105-012"); n["lines"].append({"item": "iPadBooth", "variant": "Tambah cetak strip", "qty": 1, "price": 5000, "free": False, "options": ""})
        g = buka(n, hidup("lewat")); cek("cetak" not in g.locator(".lagi").inner_text().lower(), "tambah cetak tidak ditawarkan lagi")
        g.click("#nh-lagi"); g.wait_for_url("**/menu/?lagi=1"); g.locator("#menu .item").first.wait_for(); g.clock.run_for(1500); g.wait_for_timeout(500); t = " ".join(g.locator("#keranjang").inner_text().split())
        cek("Rp16.000" in t and "MATCHA" not in t and "cetak" not in t.lower(), f"nota sampai Menu: harga hari ini, yang habis dan tambah cetak tidak masuk [{t[:90]}]"); cek("Habis: MATCHA TEH TARIK SIZE L" in g.locator("#lagi").inner_text(), "Menu menyebut yang habis"); foto(g, "8-menu-lagi"); tutup(g)
        n["lines"] = n["lines"][-1:]; g = buka(n, hidup("lewat")); cek(g.locator("#nh-lagi").count() == 0, "nota berisi tambah cetak saja: tidak ada pesan lagi"); tutup(g)
        g = buka(nota(menit=60 * 30, no="K270105-012"), hidup("lewat")); cek(utama(g) == ["Tarik kartu koi"], "hari lain, kartu belum ditarik: kartu tetap utama"); tutup(g)
        g = buka(nota(), hidup("tanpa_minum", nomor=None)); cek(g.locator(".antre").count() == 0 and utama(g) == ["Tarik kartu koi"], "nota tanpa minuman: tidak ada antrean"); tutup(g)
        g = buka(nota("batal", status="batal"), hidup()); cek(g.locator(".karcis,#nh-salah a").count() == 0, "nota batal: tidak ada antrean dan ajakan"); tutup(g)

        g = buka(nota(), hidup()); wa = g.locator("#nh-salah a").get_attribute("href"); cek("wa.me/" in wa and "K270106-012" in wa, "Pesanan salah: WA terisi nomor nota"); tutup(g)
        g = buka(nota(), {"aktif": False, "salah": True}); cek(g.locator("#nh-salah a").count() == 1, "Pesanan salah berdiri sendiri"); tutup(g)
        g = buka(nota(), hidup(salah=False)); cek(g.locator("#nh-salah a").count() == 0, "sakelar Pesanan salah mati"); tutup(g)
        for l, gl, nm, a in ((320, False, "kecil-menunggu", (nota(), hidup(depan=9))), (320, False, "kecil-ulasan", (nota("dipakai", 25), hidup("diambil"))), (390, True, "gelap-menunggu", (nota(), hidup())), (390, True, "gelap-ulasan", (nota("dipakai", 25), hidup("diambil")))):
            g = buka(*a, lebar=l, gelap=gl); foto(g, nm); tutup(g)
        br.close()
finally: srv.terminate()
print("\nSEMUA LOLOS" if not gagal else f"\n{len(gagal)} GAGAL: {gagal}"); sys.exit(bool(gagal))
