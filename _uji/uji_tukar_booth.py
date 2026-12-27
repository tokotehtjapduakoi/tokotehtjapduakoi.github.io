"""Tab Tukar: pilihan Tiket iPadBooth (jenis, ukuran, Jendela Tangan) selalu mengirim produk yang benar. Supabase ditiru.
Jalankan: python uji_tukar_booth.py   (POTRET=folder untuk menyimpan gambar)"""
import json, os, pathlib, socket, subprocess, sys
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(os.environ.get("AKAR") or pathlib.Path(__file__).parent.parent); POTRET = os.environ.get("POTRET"); LAMA = bool(os.environ.get("LAMA"))
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
gagal = []
def cek(ok, t):
    print("ok   " if ok else "GAGAL", t)
    if not ok: gagal.append(t)
J = " + Jendela Tangan"
NAMA = [("Struk Kenangan 58 mm", 10), ("Struk Kenangan 80 mm", 15), ("Struk Hidup 58 mm", 15), ("Struk Hidup 80 mm", 20), ("Struk Kenangan 58 mm" + J, 18), ("Struk Kenangan 80 mm" + J, 23),
        ("Struk Hidup 58 mm" + J, 23), ("Struk Hidup 80 mm" + J, 28), ("Strip Foto", 30), ("Strip Foto" + J, 38), ("Foto 4R", 45), ("Strip Foto Kembar", 45)]
PRODUK = [{"id": 100 + i, "name": n, "points": p, "price": p * 1000} for i, (n, p) in enumerate(NAMA)]
def data(bank, produk):
    return {"kk_me": {"nickname": "Rina", "phone": None, "show_on_board": True, "pity_sr": 0, "pity_ur": 0, "bank": bank, "trx": 3, "spent": 60000, "inv": {"kohaku": 14}, "ever": ["kohaku"], "exchanged": 0, "ex_month": 0, "skins": [], "vouchers": []},
        "booth_member": {"pay": {"enabled": True, "points": True, "qris": True, "price_points": 30}, "tickets": [], "photos": [], "produk": produk}, "booth_buy_points": {"code": "KOI7Q"}}
JS = "(()=>{const D=%s,u={id:'1',email:'x@y.id'};window.KIRIM=[];const k={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:u}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async(n,b)=>{if(n==='booth_buy_points')KIRIM.push(b);return{data:n in D?D[n]:null,error:null}},from:()=>{const q=new Proxy(function(){},{get:(t,k)=>k==='then'?(r=>r({data:[],error:null})):()=>q});return q}})};Object.defineProperty(window,'supabase',{get:()=>k,set(){}})})()"
try:
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        def buka(bank=60, produk=PRODUK, lebar=390, tema="light", huruf=None):
            c = br.new_context(viewport={"width": lebar, "height": 1500 if POTRET else 844}, has_touch=True, reduced_motion="reduce", color_scheme=tema, service_workers="block", device_scale_factor=2 if POTRET else 1)
            c.route("**/*", lambda r: r.continue_() if "127.0.0.1" in r.request.url else r.abort()); c.add_init_script(JS % json.dumps(data(bank, produk)))
            g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
            g.goto(f"http://127.0.0.1:{port}/kolam/", wait_until="load"); g.wait_for_selector(".wallet")
            if huruf: g.add_style_tag(content=f"#app{{zoom:{huruf}}}")
            g.locator('nav.tabs [data-k="tukar"]').click(); g.locator("#booth-tukar [data-booth-produk]").first.wait_for(); return g
        def foto(g, n):
            if POTRET: g.add_style_tag(content="nav.tabs,body::before,body::after,.ch{display:none!important}"); g.locator("#booth-tukar").screenshot(path=str(pathlib.Path(POTRET) / f"{n}.png"))
        def rapi(g, t):
            r = g.evaluate("()=>{const k=document.querySelector('#booth-tukar'),b=[...k.querySelectorAll('button')].map(x=>x.getBoundingClientRect());return [document.documentElement.scrollWidth-innerWidth,Math.min(...b.map(x=>x.height)),[...k.querySelectorAll('small,b,p,.small')].filter(x=>parseFloat(getComputedStyle(x).fontSize)<14).length,[...k.querySelectorAll('button')].filter(x=>x.scrollWidth>x.clientWidth+1).length]}")
            cek(r[0] <= 0 and r[1] >= 43.5 and r[2] == 0 and r[3] == 0, f"{t}: tidak melebar, tombol >= 44, teks >= 14, isi tidak terpotong {r}")
        if LAMA:
            for tema in ("light", "dark"): foto(buka(bank=20, tema=tema), f"lama-{tema}")
        else:
            B = lambda g, k: g.locator(f'#booth-tukar [data-b="{k}"]')
            g = buka(); semua = {}
            for j in range(4):  # telusuri semua pilihan lewat layar, catat id yang akan dikirim
                for nyala in (False, True):
                    B(g, f"j{j}").click()
                    for u in range(g.locator(".b-ukuran button").count()):
                        B(g, f"u{u}").click()
                        if B(g, "jt").count() and (B(g, "jt").get_attribute("aria-checked") == "true") != nyala: B(g, "jt").click()
                        x = g.locator('.b-ukuran [aria-pressed="true"]')
                        if x.count() != 1: cek(False, f"jenis {j} ukuran {u}: harus tepat satu terpilih"); continue
                        semua[int(x.get_attribute("data-booth-produk"))] = (g.locator(".badge-poin b").inner_text(), g.locator('.b-jenis [aria-pressed="true"] b').inner_text(), x.inner_text(), B(g, "jt").count() and B(g, "jt").get_attribute("aria-checked"))
            cek(set(semua) == {x["id"] for x in PRODUK}, f"semua {len(PRODUK)} produk bisa dipilih, tidak ada yang lain")
            for x in PRODUK:
                poin, jenis, uk, jt = semua[x["id"]]
                cek(int(poin) == x["points"] and x["name"].startswith(jenis) and f'{x["points"]} poin' in uk and (jt == "true") == x["name"].endswith(J), f'{x["name"]}: poin, jenis, dan sakelar cocok')
            B(g, "j2").click(); B(g, "u1").click(); cek(B(g, "jt").count() == 0, "Strip Foto Kembar + Jendela Tangan tidak dijual: sakelarnya tidak ada")
            cek(g.evaluate("document.activeElement.dataset.b") == "u1", "fokus tetap di pilihan yang diketuk")
            B(g, "j1").click(); B(g, "u1").click(); B(g, "jt").click(); cek(B(g, "jt").inner_text().count("+8 poin") == 1, "tambahan Jendela Tangan dihitung dari data: +8")
            g.locator("#booth-tukar-btn").click(); g.locator("#booth-tukar-btn").click(); g.wait_for_timeout(500)
            cek([k["p_variant"] for k in g.evaluate("KIRIM")] == [107], f"tukar mengirim Struk Hidup 80 mm + Jendela Tangan {g.evaluate('KIRIM')}"); cek(not g.galat, f"tanpa galat {g.galat}")
            g = buka(produk=PRODUK + [{"id": 300, "name": "Paket <b>Baru</b>", "points": 9, "price": 1}]); B(g, "j-1").click(); cek("Paket <b>Baru</b>" in g.locator(".b-ukuran").inner_text() and g.locator(".badge-poin b").inner_text() == "9", "produk baru dari Kasir tetap tampil, namanya tidak jadi HTML")
            g = buka(bank=20); t = g.locator(".b-ukuran").inner_text(); cek("poin cukup" in t, "tanda poin cukup"); B(g, "j3").click(); cek("kurang 25" in g.locator(".b-ukuran").inner_text() and g.locator("#booth-tukar-btn").is_disabled(), "tanda kurang 25, tombol tukar mati")
            for a in ({"lebar": 390}, {"lebar": 390, "tema": "dark"}, {"lebar": 320}, {"lebar": 390, "huruf": 1.4}, {"lebar": 820}):
                g = buka(bank=20, **a); n = "-".join(str(v) for v in a.values()); rapi(g, n); foto(g, f"baru-{n}")
finally:
    srv.terminate()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
