"""Semua game saat pustaka supabase gagal dimuat: tidak boleh bilang "belum dibuka", main lawan komputer tetap jalan, bagian online minta cek sinyal.
Alamatnya https://koi.uji/ dilayani dari disk (bukan localhost, karena di localhost game papan memakai saluran pengembang). Pakai: python uji_game_pustaka_gagal.py"""
import mimetypes, pathlib, re, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAME = sorted(p.parent.name for p in (AKAR / "kolam").glob("*/index.html") if "game-bersama/rangka.js" in p.read_text(encoding="utf8"))
SERVER = ["mahjong", "mahjong4"]  # butuh akun, tidak bisa dimainkan tanpa server
KARTU = {"gaple", "cangkulan", "jendral", "warna-kedai", "penyusup"}
PAPAN = {"catur", "dam", "perang-kapal", "juragan-mahakam", "ludo"}
SALAH = re.compile("segera dibuka|belum dibuka|belum disambungkan|belum bisa dibuka", re.I)

def layani(r):
    u = urllib.parse.urlparse(r.request.url)
    if "/vendor/supabase" in u.path or u.hostname != "koi.uji": return r.abort()
    f = AKAR / u.path.lstrip("/"); f = f / "index.html" if u.path.endswith("/") else f
    if not f.is_file(): return r.fulfill(status=404, body="")
    r.fulfill(status=200, content_type=(mimetypes.guess_type(f.name)[0] or "application/octet-stream").replace("application/javascript", "text/javascript"), body=f.read_bytes())

def periksa(kelompok):
    hasil = []
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        for g in kelompok:
            c = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, reduced_motion="reduce"); c.route("**/*", layani); c.add_init_script("localStorage.setItem('wk-tutor','1')")
            pg = c.new_page(); pg.set_default_timeout(8000); galat = []; pg.on("pageerror", lambda e: galat.append(str(e)[:150]))
            catat = lambda ok, teks: hasil.append((ok, g, teks))
            def buka():
                pg.goto(f"https://koi.uji/kolam/{g}/", wait_until="load"); pg.wait_for_timeout(500)
                pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())"); pg.wait_for_timeout(150)
            try:
                # HP dimiringkan: gambar, kalimat, dan tombol Cara main terlihat bersamaan
                pg.set_viewport_size({"width": 844, "height": 340}); pg.goto(f"https://koi.uji/kolam/{g}/", wait_until="load"); pg.wait_for_timeout(500)
                if pg.locator("dialog.gm-tutor[open]").count():
                    lewat = pg.evaluate("[...document.querySelectorAll('.gm-tutor[open] :is(.gm-tutor-gambar,h2,.gm-tutor-teks,.gm-dialog-aksi .btn)')].filter(e=>e.offsetHeight).filter(e=>{const r=e.getBoundingClientRect();return r.top<0||r.bottom>innerHeight||e.matches('.btn')&&r.height>80}).map(e=>e.className)")
                    catat(not lewat, "HP miring: Cara main muat satu layar" + (f" {lewat}" if lewat else ""))
                pg.evaluate("localStorage.clear()"); pg.set_viewport_size({"width": 390, "height": 844})
                buka(); t = pg.inner_text("body"); m = SALAH.search(t); catat(not m, "tidak bilang belum dibuka" + (f" ({m[0]})" if m else ""))
                if g in SERVER: 
                    catat("sinyal lemah" in t.lower(), "ada pesan sinyal")
                    with pg.expect_navigation(): pg.locator("#ulang-muat").click()
                    catat(True, "Muat ulang memuat ulang halaman")
                else:
                    b = pg.locator("#app button:visible").filter(has_text=re.compile("mudah", re.I)).or_(pg.locator("#app [data-aksi=latihan]:visible")).or_(pg.locator("#app [data-aksi=mulai]:visible")).or_(pg.locator("#app [data-aksi=komputer]:visible"))
                    if g == "pasangan": b = pg.locator("[data-mode=komputer]")
                    if g in ("ludo", "ular-tangga"): b = pg.locator("[data-aksi=komputer]")
                    b.first.click(); pg.wait_for_timeout(500); catat(pg.evaluate("location.hash") == "#main", "main tanpa server jalan")
                if g in KARTU | PAPAN:
                    pg.evaluate("localStorage.clear()"); buka(); pg.locator("[data-ruang=pilih]" if g in KARTU else "[data-aksi=jauh], [data-aksi=online]").first.click()
                    if g in PAPAN: pg.locator("[data-aksi=buat]").first.click()
                    pg.get_by_text(re.compile("cek sinyal", re.I)).first.wait_for(); m = SALAH.search(pg.inner_text("body")); catat(not m, "online minta cek sinyal")
                    if g in KARTU:
                        with pg.expect_navigation(): pg.locator("[data-muat-ulang]").click()
                        catat(True, "Coba lagi memuat ulang halaman")
            except Exception as e: catat(False, str(e).split("\n")[0][:160])
            catat(not galat, "tanpa galat" + (f" {galat[:2]}" if galat else "")); c.close()
        br.close()
    return hasil

if __name__ == "__main__":
    n = 1 if sys.platform == "win32" else 3  # laptop: satu browser saja
    semua = GAME + [g for g in SERVER if g not in GAME]
    with ThreadPoolExecutor(n) as x: H = [h for k in x.map(periksa, [semua[i::n] for i in range(n)]) for h in k]
    for ok, g, teks in sorted(H, key=lambda h: h[1]): print("OK   " if ok else "GAGAL", g, "-", teks)
    assert len(semua) >= 21, semua
    print(len(semua), "game"); sys.exit(any(not h[0] for h in H))
