# Uji Papan Juara game pindah dari tab Game ke tab Juara. Halaman asli, Supabase dijawab tiruan (akun dan papan palsu).
# Dari akar repo: python _uji/uji_juara_pindah.py [folder gambar] [akar lain untuk gambar "sebelum"]
import functools, http.server, json, pathlib, sys, threading, time
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LAMA = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def layani(akar):
    w = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(akar))); threading.Thread(target=w.serve_forever, daemon=True).start(); return w.server_port
ME = {"phone": "081200000001", "nickname": "Rina", "show_on_board": True, "inv": {}, "ever": [], "pity_sr": 0, "pity_ur": 0, "bank": 2, "trx": 3, "spent": 90000, "exchanged": 40, "ex_month": 40, "skins": [], "vouchers": []}
NAMA = ["Dewi", "Bang Udin", "Sari Mahakam", "Acil Ijah", "Rafi", "Nisa", "Om Budi", "Tika", "Yoga", "Lala", "Putri", "Rina"]
def papan(l, aku=12): return {"lingkup": l, "peserta": 12, "papan": [{"urut": i + 1, "nama": n, "skor": (90 if l == "bulan" else 30) - i * 5, "hari_main": 3, "aku": i + 1 == aku} for i, n in enumerate(NAMA)],
                              "aku": {"urut": aku, "skor": 35} if aku else None, "hadiah": [{"urut": 1, "hadiah": "2 minuman SIZE L"}, {"urut": 2, "hadiah": "1 minuman SIZE M"}]}
BOARD = {"total_cards": 12, "tukar": [{"n": "Dewi", "v": 120}, {"n": "Rina", "v": 40, "me": True}], "koleksi": [{"n": "Sari", "v": 9, "t": None}]}
def _b(o): import base64; return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
TOKEN = _b({"alg": "HS256", "typ": "JWT"}) + "." + _b({"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated", "aud": "authenticated", "exp": int(time.time()) + 86400}) + ".tiruan"  # bukan token asli
SESI = {"access_token": TOKEN, "refresh_token": "r", "token_type": "bearer", "expires_in": 86400, "expires_at": int(time.time()) + 86400, "user": {"id": "00000000-0000-4000-8000-000000000001", "aud": "authenticated", "role": "authenticated", "email": "081200000001@member.tjapduakoi.id", "phone": "", "app_metadata": {}, "user_metadata": {}}}
gagal = []
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
def buka(br, port, lebar, tinggi, tema="dark", mode="biasa", skala=None):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True); ctx.mode = mode; ctx.hitung = 0
    ctx.add_init_script("localStorage.setItem('kolamkoi-auth'," + json.dumps(json.dumps(SESI)) + ")")
    def jawab(r):
        u = r.request.url; b = "null"; st = 200
        if "/rpc/kk_me" in u: b = json.dumps(ME)
        elif "/rpc/kk_board" in u: b = json.dumps(BOARD)
        elif "/rpc/kk_juara_papan" in u:
            ctx.hitung += 1; l = "minggu" if "minggu" in (r.request.post_data or "") else "bulan"
            if ctx.mode == "putus" : st = 503; b = '{"message":"x"}'
            else: b = json.dumps(papan(l, None if ctx.mode == "tanpa-skor" else 12))
        elif "/auth/v1/user" in u: b = json.dumps(SESI["user"])
        r.fulfill(status=st, content_type="application/json", body=b, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
    ctx.route("**/*supabase.co/**", jawab)
    pg = ctx.new_page(); pg.galat = []
    pg.on("pageerror", lambda e: pg.galat.append(str(e)[:160])); pg.on("console", lambda m: m.type == "error" and "vibrate" not in m.text and not (ctx.mode == "putus" and "503" in m.text) and pg.galat.append(m.text[:160]))
    pg.goto(f"http://127.0.0.1:{port}/kolam/?tab=game"); pg.wait_for_selector("#rak-game .rak-kartu", timeout=15000)
    if skala: pg.add_style_tag(content=f"html{{font-size:{skala}%}}")
    pg.wait_for_timeout(700); return ctx, pg
def lebar(pg): return pg.evaluate("document.documentElement.scrollWidth-innerWidth")
def tab(pg, nama): pg.locator("#tabs button", has_text=nama).click(); pg.wait_for_timeout(500)
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge"); baru = layani(AKAR)
    if GAMBAR:
        GAMBAR.mkdir(parents=True, exist_ok=True)
        for nm, port in (("sebelum", layani(LAMA) if LAMA else None), ("sesudah", baru)):
            if not port: continue
            for w, h in ((375, 812), (430, 932)):
                ctx, pg = buka(br, port, w, h); pg.screenshot(path=str(GAMBAR / f"{nm}-game-{w}.png"))
                if nm == "sesudah": pg.locator("[data-ke-juara]").click(); pg.wait_for_selector(".pj-daftar"); pg.wait_for_timeout(400); pg.screenshot(path=str(GAMBAR / f"{nm}-juara-game-{w}.png")); pg.locator("[data-sisi=kolam]").click(); pg.wait_for_timeout(500)
                else: tab(pg, "Juara")
                pg.wait_for_selector(".lb"); pg.screenshot(path=str(GAMBAR / f"{nm}-juara-{w}.png")); ctx.close()
    for w, h, tema in ((375, 812, "dark"), (430, 932, "light"), (320, 568, "light")):
        ctx, pg = buka(br, baru, w, h, tema); u = pg.evaluate("()=>({pj:document.querySelectorAll('#rak-game .pj').length,baris:document.querySelector('[data-ke-juara]').innerText.replace(/\\n/g,' | '),tinggi:Math.round(document.querySelector('[data-ke-juara]').getBoundingClientRect().height),game:Math.round(document.querySelector('.rak-besar, .rak-kel .rak-kartu, .rak-kel a').getBoundingClientRect().top)})")
        cek(u["pj"] == 0 and "urutan ke-12 bulan ini" in u["baris"] and u["tinggi"] >= 44 and u["game"] < max(h, 700) and lebar(pg) <= 0, f"{w} tab Game: papan tidak ada, satu baris menuju Juara, game pertama di layar pertama ({u['game']} px), tidak melebar {u}")
        pg.locator("[data-ke-juara]").click(); pg.wait_for_selector(".pj-daftar")
        v = pg.evaluate("()=>({tab:document.querySelector('#tabs [aria-current]').innerText.trim(),sisi:document.querySelector('[data-sisi][aria-pressed=true]').dataset.sisi,li:document.querySelectorAll('.pj-daftar li').length,kolam:document.body.innerText.includes('KOLAM KEHORMATAN')||document.body.innerText.includes('Kolam Kehormatan'),atas:scrollY})")
        v["tab"] = v["tab"].title(); cek(v == {"tab": "Juara", "sisi": "game", "li": 10, "kolam": False, "atas": 0} and "Posisimu sekarang ke-12" in pg.inner_text(".pj") and lebar(pg) <= 0, f"{w} ketuk baris: tab Juara bagian Game, 10 teratas + posisiku, tidak melebar {v}")
        pg.locator("[data-pj=minggu]").click(); pg.wait_for_timeout(700)
        cek(pg.locator("[data-pj=minggu]").get_attribute("aria-pressed") == "true" and pg.locator(".pj-daftar .pj-skor").first.inner_text() == "30", f"{w} Minggu ini bisa dipilih di tab Juara")
        pg.locator("[data-sisi=kolam]").click(); pg.wait_for_selector(".lb"); pg.locator(".seg button[data-c=koleksi]").click(); pg.wait_for_timeout(300)
        cek(pg.locator(".pj").count() == 0 and pg.locator(".seg button[data-c=koleksi]").get_attribute("aria-pressed") == "true" and pg.locator("[data-sisi=kolam]").get_attribute("aria-pressed") == "true" and lebar(pg) <= 0, f"{w} bagian Kolam: Kolam Kehormatan, Penukar/Kolektor tetap jalan")
        pg.go_back(); pg.wait_for_timeout(600); cek(pg.locator("#tabs [aria-current]").inner_text().strip().lower() == "game" and pg.locator("#rak-game").count() == 1, f"{w} tombol kembali: balik ke tab Game")
        cek(not pg.galat, f"{w} tanpa galat {pg.galat[:2]}"); ctx.close()
    ctx, pg = buka(br, baru, 375, 812, mode="tanpa-skor"); cek("Lihat siapa yang memimpin" in pg.inner_text("[data-ke-juara]"), "member tanpa skor: baris mengajak melihat papan")
    pg.locator("[data-ke-juara]").click(); pg.wait_for_selector(".pj-daftar"); cek("Klaim nota belanja, lalu menang game" in pg.inner_text(".pj"), "member tanpa skor: papan menjelaskan cara masuk"); ctx.close()
    ctx, pg = buka(br, baru, 375, 812, mode="putus"); cek(pg.locator("#rak-game .rak-kel .rak-kartu").count() > 3 and pg.locator("[data-ke-juara]").count() == 1, "sinyal putus: daftar game tetap tampil")
    pg.locator("[data-ke-juara]").click(); pg.wait_for_selector(".pj button[data-pj]"); cek("belum bisa dimuat" in pg.inner_text(".pj"), "sinyal putus: tab Juara bilang belum bisa dimuat + tombol Coba lagi")
    ctx.mode = "biasa"; pg.locator(".pj button[data-pj]").click(); pg.wait_for_selector(".pj-daftar"); cek(pg.locator(".pj-daftar li").count() == 10, "sinyal kembali: Coba lagi memuat papan"); ctx.close()
    ctx, pg = buka(br, baru, 375, 812, skala=130); pg.locator("[data-ke-juara]").click(); pg.wait_for_selector(".pj-daftar"); cek(lebar(pg) <= 0, f"teks besar 130%: tidak melebar ({lebar(pg)})"); ctx.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}"); raise SystemExit(bool(gagal))
