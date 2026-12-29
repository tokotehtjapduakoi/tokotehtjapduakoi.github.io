# Menu: titipan "Pesan ini lagi" dari nota (sessionStorage menu.lagi + /menu/?lagi=1) masuk keranjang memakai menu hari ini.
# Jalankan: python _uji/uji_menu_lagi.py
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding="utf-8")


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(AKAR)))
threading.Thread(target=sv.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{sv.server_port}/menu/"
uk = lambda i, n, p, habis=False: {"id": i, "name": n, "price": p, "sold_out": habis}
op = lambda i, n, p: {"id": i, "grp": "Tambahan", "name": n, "price": p, "single": False}
menu = lambda i, n, v, o=(): {"id": i, "name": n, "category": "Minuman", "description": None, "photo_url": None, "options": list(o), "variants": v}
MENU = [menu(1, "TEH TARIK TJAP DUA KOI", [uk(10, "SIZE M", 1500), uk(11, "SIZE L", 2200)]),
        menu(2, "MILO TEH TARIK", [uk(20, "SIZE M", 1800), uk(21, "SIZE L", 2500, True)]),
        menu(3, "Teh Pilihan", [uk(30, "SIZE M", 1000)], [op(301, "Kurang gula", 0), op(302, "Boba", 300)])]
BUKA, TUTUP = {"buka": True, "sebab": None}, {"buka": False, "sebab": "ditutup"}
brs = lambda item, variant="SIZE M", qty=1, options="": {"item": item, "variant": variant, "options": options, "qty": qty}
TEH, MILO = "TEH TARIK TJAP DUA KOI", "MILO TEH TARIK"
gagal = 0


def cek(nama, ok, ket=""):
    global gagal
    gagal += not ok
    print(("lolos  " if ok else "GAGAL  ") + nama + ("" if ok else f"  -> {ket}"), flush=True)


def buka(br, titipan, status=BUKA, draf=None, alamat="?lagi=1", tema="light"):
    c = br.new_context(viewport={"width": 393, "height": 852}, has_touch=True, service_workers="block", color_scheme=tema, device_scale_factor=2)
    c.set_default_timeout(8000)
    g = c.new_page(); g.galat = []; g.status = status
    g.on("pageerror", lambda e: g.galat.append(str(e)))
    # Titipan ditulis sekali saja, seperti nota yang diketuk sekali: muat ulang tidak menulisnya lagi.
    t = titipan if titipan is None or isinstance(titipan, str) else json.dumps(titipan)
    g.add_init_script("(([t,d])=>{if(sessionStorage.getItem('uji'))return;sessionStorage.setItem('uji','1');if(t!==null)sessionStorage.setItem('menu.lagi',t);"
                      "if(d)localStorage.setItem('menu.draf',JSON.stringify({L:d,nama:'Rina',kirimId:null,at:Date.now()}))})(%s)" % json.dumps([t, draf]))

    def server(r):
        n = r.request.url.split("?")[0].rsplit("/", 1)[-1]
        j = {"pos_public_order_menu": MENU, "pos_pesan_online": g.status}
        r.fulfill(status=200 if n in j else 404, content_type="application/json", body=json.dumps(j.get(n)),
                  headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
    c.route(lambda u: "127.0.0.1" not in u, lambda r: server(r) if "supabase.co" in r.request.url else r.abort())
    c.route("**/menu/qris.*", lambda r: r.fulfill(status=200, content_type="image/png", body=b""))
    g.goto(dasar + alamat); siap(g)
    return g


def siap(g):
    g.locator("#menu .item").first.wait_for(); g.wait_for_timeout(900)


def isi(g):  # isi keranjang seperti yang dilihat pembeli; kosong kalau bilahnya tersembunyi
    if not g.locator("#bar").is_visible(): return []
    return [" ".join(b.inner_text().split("−")[0].split()) + " =" + b.locator("output").inner_text() for b in g.locator("#keranjang .baris").all()]


def kartu(g):
    k = g.locator("#lagi")
    return " ".join(k.inner_text().split()) if k.count() and k.is_visible() else ""


def tekan(g, nama):
    g.locator("#lagi").get_by_role("button", name=nama).click(); g.wait_for_timeout(500)


T1, T2 = f"{TEH} SIZE M Rp1.500 × 2 =2", f"{MILO} SIZE M Rp1.800 × 1 =1"
with sync_playwright() as p:
    br = p.chromium.launch(**({"channel": "msedge"} if sys.platform == "win32" else {}))

    g = buka(br, [brs(TEH, qty=2), brs("milo  teh tarik", "size m")])
    cek("pesanan nota masuk keranjang dengan harga hari ini", isi(g) == [T1, T2], isi(g))
    cek("semua ada: tidak ada kartu tambahan", kartu(g) == "", kartu(g))
    g.reload(); siap(g)
    cek("muat ulang tidak menambah dua kali", isi(g) == [T1, T2], isi(g))
    cek("tanpa galat", not g.galat, g.galat)

    g = buka(br, [brs(TEH, qty=2), brs(MILO, "SIZE L"), brs("Kopi <img src=x onerror=window.__x=1>")])
    cek("yang habis dan yang tidak dijual tidak masuk", isi(g) == [T1], isi(g))
    k = kartu(g)
    cek("yang habis disebut", f"Habis: {MILO} SIZE L" in k, k)
    cek("yang tidak dijual disebut, isinya tidak dijalankan", "Tidak ada di menu: Kopi <img" in k and not g.evaluate("window.__x"), k)
    tekan(g, "Oke"); cek("kartu bisa ditutup, keranjang tetap", kartu(g) == "" and isi(g) == [T1], (kartu(g), isi(g)))

    g = buka(br, [brs(MILO, "SIZE L")])
    cek("tidak ada yang tersisa: keranjang kosong, sebabnya disebut", isi(g) == [] and "Habis" in kartu(g), (isi(g), kartu(g)))

    g = buka(br, [brs("Teh Pilihan", options="Kurang gula, Boba"), brs("Teh Pilihan", options="Keju")])
    cek("pilihan ikut, dengan harga pilihan hari ini", isi(g)[:1] == ["Teh Pilihan SIZE M · Kurang gula, Boba Rp1.300 × 1 =1"], isi(g))
    cek("pilihan yang tidak ada lagi disebut", "Tanpa Keju" in kartu(g) and len(isi(g)) == 2, (isi(g), kartu(g)))

    ada = [{"vid": 11, "opts": [], "qty": 1}]; LAMA = f"{TEH} SIZE L Rp2.200 × 1 =1"
    g = buka(br, [brs(TEH, qty=2)], draf=ada)
    cek("keranjang berisi: ditanya dulu, isinya tidak berubah", isi(g) == [LAMA] and "Tambahkan pesanan dari nota?" in kartu(g), (isi(g), kartu(g)))
    tekan(g, "Tambahkan"); cek("Tambahkan: isi lama tetap", isi(g) == [LAMA, T1] and kartu(g) == "", (isi(g), kartu(g)))
    g = buka(br, [brs(TEH, qty=2)], draf=ada); tekan(g, "Ganti isinya")
    cek("Ganti isinya: hanya pesanan nota", isi(g) == [T1], isi(g))
    g = buka(br, [brs(TEH, qty=2)], draf=ada); tekan(g, "Tidak jadi")
    cek("Tidak jadi: keranjang lama utuh", isi(g) == [LAMA] and kartu(g) == "", (isi(g), kartu(g)))

    g = buka(br, [brs(TEH, qty=2)], status=TUTUP)
    cek("tutup: hanya kartu tutup yang tampil", g.locator("#tutup-online").is_visible() and kartu(g) == "" and isi(g) == [], (kartu(g), isi(g)))
    g.status = BUKA; g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(900)
    cek("dibuka lagi: pesanan nota masuk", isi(g) == [T1], isi(g))

    g = buka(br, [brs(TEH, qty=15), brs(MILO, qty=15)])
    cek("batas 20 item dijaga dan disebut", [x[-3:] for x in isi(g)] == ["=15", " =5"] and "Maksimal 20 item" in kartu(g), (isi(g), kartu(g)))

    for nama, t in (("bukan JSON", "{rusak"), ("bukan daftar", "{}"), ("daftar kosong", "[]"), ("isi aneh", json.dumps([None, 5, {"item": TEH, "qty": -3}, {"item": {}, "qty": 1}, brs(TEH, qty=1.5)]))):
        g = buka(br, t); cek(f"titipan {nama}: menu biasa", isi(g) == [] and kartu(g) == "" and not g.galat, (isi(g), kartu(g), g.galat))
    g = buka(br, [brs(TEH)], alamat="")
    cek("tanpa ?lagi=1 titipan tidak dipakai", isi(g) == [], isi(g))
    if len(sys.argv) > 1:
        for tema in ("light", "dark"):
            buka(br, [brs(TEH, qty=2), brs(MILO, "SIZE L")], tema=tema).screenshot(path=f"{sys.argv[1]}/lagi-habis-{tema}.png")
            buka(br, [brs(TEH, qty=2), brs(MILO)], draf=ada, tema=tema).screenshot(path=f"{sys.argv[1]}/lagi-tanya-{tema}.png")
    br.close()
print("gagal:", gagal)
sys.exit(1 if gagal else 0)
