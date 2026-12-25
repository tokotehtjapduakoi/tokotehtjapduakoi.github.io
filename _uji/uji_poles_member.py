"""Isi Kolam sesudah masuk (25 Des 2026): bilah lagu kecil & menepi, cap bergambar, skin, rak hadiah, tab Foto, podium.
Jalankan: python uji_poles_member.py [edge|webkit]"""
import json, pathlib, socket, subprocess, sys
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).parent.parent; mesin = sys.argv[1] if len(sys.argv) > 1 else "edge"
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", str(AKAR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
gagal = []
def cek(ok, t):
    print("OK   " if ok else "GAGAL", t)
    if not ok: gagal.append(t)
INV = {"kohaku": 3, "api": 1, "bulan": 1}
V = [{"nm": "Upgrade ke SIZE L", "code": "KOI-7Q2M", "at": "2026-12-20T10:00:00Z", "used_at": None}]
def data(**ganti):
    me = {"nickname": "David", "phone": "6281234567890", "show_on_board": True, "pity_sr": 6, "pity_ur": 18, "bank": 10, "trx": 7, "spent": 240000, "inv": INV, "ever": list(INV), "exchanged": 12, "ex_month": 12, "skins": [], "vouchers": V}
    me.update(ganti)
    return {"kk_me": me, "kk_kabar_saya": {"aktif": True, "izin": True},
        "kk_cap_saya": {"aktif": True, "cap": 5, "target": 10, "kartu": 0, "hadiah": "1 minuman", "min": 15000, "awal": 5, "hari_ini": False, "putaran1": [{"cap": 6, "hadiah": "Es teh gratis"}, {"cap": 8, "hadiah": "Struk Kenangan"}, {"cap": 10, "hadiah": "Chinese meat bread"}]},
        "kk_board": {"total_cards": 12, "tukar": [{"n": "<img src=x onerror=window.jebol=1>", "v": 72}, {"n": "Bagas", "v": 30}, {"n": "David", "v": 12, "me": True}, {"n": "Sari", "v": 6}], "koleksi": []},
        "booth_member": {"galat": "uji"}}
JS = "(()=>{const D=%s,u={id:'1',email:'x@y.id'},k={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:u}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async n=>({data:n in D?D[n]:null,error:null}),from:()=>{const q=new Proxy(function(){},{get:(t,k)=>k==='then'?(r=>r({data:[],error:null})):()=>q});return q}})};Object.defineProperty(window,'supabase',{get:()=>k,set(){}})})()"
def tepi(g, mau):  # laptop sibuk: kabar gulir bisa telat hampir 1 detik, jadi tunggu keadaannya
    try: g.wait_for_function("m => document.querySelector('.ch').classList.contains('is-tepi') === m", arg=mau, timeout=8000); return True
    except Exception: return False
try:
    with sync_playwright() as p:
        br = p.webkit.launch() if mesin == "webkit" else p.chromium.launch(channel="msedge")
        def buka(d):
            c = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, reduced_motion="reduce")
            c.route("**/*", lambda r: r.continue_() if "127.0.0.1" in r.request.url else r.abort()); c.add_init_script(JS % json.dumps(d))
            g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
            g.goto(f"http://127.0.0.1:{port}/kolam/?channel=palsu", wait_until="load"); g.wait_for_selector(".wallet"); g.wait_for_selector(".ch:not([hidden])"); return g
        g = buka(data()); tab = lambda i: (g.locator("nav.tabs button").nth(i).click(), g.wait_for_timeout(500))
        cek(g.locator(".ch").bounding_box()["width"] < 200, "bilah lagu kecil"); cek(g.locator(".cap-baris li.hadiah .gbr").count() == 3, "3 cap berhadiah bergambar")
        g.evaluate("scrollTo(0,500)"); cek(tepi(g, True), "menggulir turun: bilah menepi")
        g.evaluate("scrollTo(0,200)"); cek(tepi(g, False), "menggulir naik: bilah kembali")
        tab(1); cek(g.locator("[data-skin]").count() == 7, "7 skin"); g.locator('[data-skin="teh"]').click(); g.wait_for_timeout(300)
        cek(g.locator('[data-skin="teh"]').get_attribute("aria-pressed") == "true", "skin terbuka bisa dipakai"); g.locator('[data-skin="bintang"]').click(); g.wait_for_timeout(300)
        cek(g.locator('[data-skin="teh"]').get_attribute("aria-pressed") == "true", "skin terkunci tidak terpasang")
        tab(2); h = g.locator("#app h2").all_inner_texts(); cek(h[0].lower() == "hadiahku" and [x.lower() for x in h].count("hadiahku") == 1, "voucher aktif di atas, tidak dobel")
        r = g.locator(".rel-hadiah li"); cek(r.count() == 5 and g.locator(".rel-hadiah .cukup").count() == 2, "rak hadiah: 43 poin = 2 hadiah cukup"); cek("17" in r.nth(2).inner_text(), "kurang 17 poin untuk 60")
        tab(4); g.locator("[data-ke-booth]").click(); g.wait_for_timeout(600); cek(g.locator("#booth-tukar").count() == 1, "tombol tab Foto membuka tiket booth")
        tab(5); cek(g.locator(".podium li").count() == 3 and g.locator(".lb").count() == 1, "podium 3 + sisanya daftar"); cek(not g.evaluate("window.jebol"), "nama berisi kode tidak jalan")
        tab(6); a, b = g.locator("#kabar-izin").bounding_box(), g.locator("label[for=kabar-izin] span").bounding_box(); cek(a["x"] + a["width"] <= b["x"] and abs(a["y"] - b["y"]) < 40, "centang di sebelah tulisan"); cek(g.locator("#sv").count() == 1, "blok Akunku satu")
        cek(not g.galat, f"tanpa galat {g.galat}")
        g = buka(data(vouchers=[], inv={}, ever=[], bank=0)); g.locator("nav.tabs button").nth(2).click(); g.wait_for_timeout(500)
        h = [x.lower() for x in g.locator("#app h2").all_inner_texts()]; cek(h[0] == "daftar hadiah" and h[-1] == "hadiahku" and not g.locator(".cukup").count(), f"member baru: tanpa hadiah cukup {h}"); cek(not g.galat, "member baru tanpa galat")
finally: srv.kill()
print("LULUS" if not gagal else f"{len(gagal)} GAGAL"); sys.exit(bool(gagal))
