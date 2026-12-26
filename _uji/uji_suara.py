# Uji suara asli di game Kolam: berkas terambil sesudah sentuhan pertama, potongan yang benar terputar, bisu tetap sunyi, dan tanpa berkas kembali ke nada.
# Dari akar repo: python _uji/uji_suara.py     (perlu playwright + Edge; Supabase dijawab tiruan)
import functools, http.server, pathlib, threading, time
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
INTIP = """window.main=[];const B=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(t,o,d){main.push([+o.toFixed(3),this.buffer.duration]);return B.apply(this,arguments)};
const O=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(){main.push('nada');return O.apply(this,arguments)};"""
LETAK = {"kartu": (.1, 1.6), "geser": (1.6, 2.7), "kocok": (2.7, 4), "keping": (4, 4.75), "aduk": (4.75, 5.4), "guncang": (5.4, 6.3), "lempar": (6.3, 7.65), "bagus": (7.65, 8.05), "salah": (8.05, 8.4)}
GAME = {"mahjong4": "keping", "cangkulan": "kartu", "jendral": "kartu", "solitaire": "kartu", "warna-kedai": "kartu", "pasangan": "kartu", "dam": "keping", "catur": "keping", "empat-sejajar": "keping", "balik-kartu": "keping", "lima-lampion": "keping", "gaple": "keping", "congklak": "keping", "ludo": "keping", "ular-tangga": "keping", "juragan-mahakam": "keping", "sudoku": None, "petak-kolam": None, "perang-kapal": None, "penyusup": None}
gagal = []
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
def nama(m): return "nada" if m == "nada" else next(k for k, (a, b) in LETAK.items() if a <= m[0] < b)
def panggil(pg, js):
    pg.evaluate("main.length=0"); pg.evaluate(js); pg.wait_for_timeout(120); return [nama(m) for m in pg.evaluate("main")]
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    def buka(g, blokir=False):
        ctx = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True); ctx.add_init_script(INTIP + "localStorage.setItem('wk-tutor','1');")  # Warna Kedai tidak membuka ronde belajar sendiri, supaya bunyinya tidak tercampur
        ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*"}))
        if blokir: ctx.route("**/suara.m4a*", lambda r: r.abort())
        pg = ctx.new_page(); pg.galat = []; pg.ambil = []
        pg.on("pageerror", lambda e: pg.galat.append(str(e))); pg.on("console", lambda m: m.type == "error" and "vibrate" not in m.text and not (blokir and "Failed to load" in m.text) and pg.galat.append(m.text)); pg.on("request", lambda r: "suara.m4a" in r.url and pg.ambil.append(1))
        pg.goto(f"http://127.0.0.1:{web.server_port}/kolam/{g}/"); pg.wait_for_selector(".gm-lobi, #app *", state="attached"); pg.wait_for_timeout(250); sebelum = len(pg.ambil)
        pg.mouse.click(4, 838); pg.wait_for_timeout(500); return ctx, pg, sebelum
    R = pg = None
    for g, b in GAME.items():
        ctx, pg, sebelum = buka(g); nm = pg.evaluate("Object.keys(window).find(k=>window[k]&&window[k].Bunyi&&window[k].rayakan)"); J = f"window['{nm}'].Bunyi"
        h = {k: panggil(pg, f"{J}.{k}") for k in ("taruh(3)", "bagus()", "salah()", "bagi(3,20)", "dadu(600)", "menang()")}
        ok = h["taruh(3)"] == [b or "nada"] and h["bagus()"] == ["bagus"] and h["salah()"] == ["salah"] and h["dadu(600)"] == ["lempar", "guncang"] and h["menang()"] == ["nada"] * 5
        ok = ok and h["bagi(3,20)"] == (["kocok"] + ["geser"] * 3 if b == "kartu" else ["aduk"] + ["keping"] * 3)
        cek(ok and not sebelum and len(pg.ambil) == 1 and not pg.galat, f"{g}: suara benar, diambil sekali sesudah sentuhan, lagu menang tetap {'' if ok and not pg.galat else (h, pg.ambil, pg.galat)}")
        if g == "ludo": pg.evaluate(f"{J}.setBisu(true)"); cek(sum((panggil(pg, f"{J}.{k}") for k in ("taruh(1)", "bagus()", "dadu(600)", "menang()")), []) == [], "bisu: tidak ada bunyi sama sekali")
        ctx.close()
    ctx, pg, _ = buka("ludo", True); h = panggil(pg, f"{J}.taruh(1)") + panggil(pg, f"{J}.dadu(600)") + panggil(pg, f"{J}.bagus()")
    for _ in range(6): pg.mouse.click(4, 838); pg.wait_for_timeout(60)
    cek(set(h) == {"nada"} and len(pg.ambil) == 3 and not pg.galat, f"berkas gagal diambil: kembali ke nada, berhenti mencoba sesudah 3 kali {pg.ambil} {pg.galat}"); br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}"); raise SystemExit(bool(gagal))
