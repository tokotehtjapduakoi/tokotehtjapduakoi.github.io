# Pengumuman pemilik dan game ditutup, di browser. Semua Supabase dijawab tiruan. python _uji/uji_isi_halaman.py [folder potret]
import functools, http.server, json, pathlib, sys, threading
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; POTRET = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start(); U = f"http://127.0.0.1:{web.server_port}"
gagal = []
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
def isi(jenis, judul, teks): return {"versi": 3, "isi": {"pengumuman": {"nyala": True, "judul": judul, "isi": teks, "jenis": jenis, "sampai": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(), "tempat": ["beranda", "menu", "kolam"]}}}
KEPALA = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
def buka(br, jalan, lebar=390, mode="dark", jawab=None, simpan=None):
    c = br.new_context(viewport={"width": lebar, "height": 760}, color_scheme=mode, service_workers="block", device_scale_factor=2); jawab = {} if jawab is None else jawab; galat = []
    tahan = []
    def sb(r):
        n = r.request.url.split("?")[0].rsplit("/", 1)[-1]
        if jawab.get(n) == "tahan": return tahan.append(r)
        if n in jawab: return r.abort() if jawab[n] == "putus" else r.fulfill(status=200, content_type="application/json", headers=KEPALA, body=json.dumps(jawab[n]))
        r.fulfill(status=404 if n in ("isi_baca", "game_tutup_baca") else 200, content_type="application/json", headers=KEPALA, body="[]")
    c.route("**/*supabase.co/**", sb); c.add_init_script("window.__lompat=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.sources.some(s=>s.node&&s.node.closest&&s.node.closest('.hero')))window.__lompat.push(e.value)}).observe({type:'layout-shift',buffered:true});" + "localStorage.setItem('jm-tutor','1');localStorage.setItem('jm-klasik-tutor','1');" + (f"localStorage.setItem('koi-isi',{json.dumps(json.dumps(simpan))})" if simpan else ""))
    g = c.new_page(); g.on("pageerror", lambda e: galat.append(str(e)[:160])); g.goto(U + jalan, wait_until="load"); g.wait_for_timeout(1300); g.galat = galat
    def lepas(x): [r.fulfill(status=200, content_type="application/json", headers=KEPALA, body=json.dumps(x)) for r in tahan]; g.wait_for_timeout(500)
    g.jawab = lepas; return c, g
def potret(g, n): POTRET and (POTRET.mkdir(parents=True, exist_ok=True), g.screenshot(path=str(POTRET / f"{n}.png")))
LEBIH = "document.documentElement.scrollWidth - innerWidth"
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    for jalan, jenis, judul, teks, lebar, mode in (("/", "libur", "Hari ini kami tutup", "Hujan deras di Lampion Garden. Besok buka lagi jam 16.00.", 390, "dark"), ("/menu/", "gangguan", "Pesan online sedang berhenti", "Silakan pesan langsung di karavan.", 390, "light"), ("/kolam/", "kabar", "W" * 40, "panjangtanpaspasi" * 9, 320, "dark")):
        c, g = buka(br, jalan, lebar, mode, {"isi_baca": isi(jenis, judul, teks)}); b = g.locator("#isi-pita")
        cek(b.count() == 1 and b.locator("b").inner_text() == judul and g.evaluate(LEBIH) <= 0 and b.bounding_box()["y"] < 2 and not g.galat, f"{jalan} {lebar}: pengumuman tampil, tidak melebar {g.galat}"); potret(g, "pita-" + (jalan.strip("/") or "beranda")); c.close()
    for apa, j in (("fungsi belum dipasang", {}), ("internet putus", {"isi_baca": "putus"}), ("isi kosong", {"isi_baca": {"versi": 0, "isi": {}}}), ("jawaban rusak", {"isi_baca": [1]})):
        c, g = buka(br, "/", jawab=j); cek(g.locator("#isi-pita").count() == 0 and g.locator("main").is_visible() and not g.galat, f"beranda biasa: {apa} {g.galat}"); c.close()
    c, g = buka(br, "/", jawab={"isi_baca": "putus"}, simpan=isi("kabar", "Dari simpanan", "")["isi"]); cek("Dari simpanan" in g.inner_text("#isi-pita"), "internet putus: pengumuman terakhir di HP tetap tampil"); c.close()
    c, g = buka(br, "/", jawab={"isi_baca": isi("kabar", "<img src=x onerror=alert(1)>", "")}); cek(g.locator("#isi-pita img").count() == 1, "kode di judul tampil sebagai tulisan"); c.close()
    ATAS = "Math.round(document.querySelector('.hero').getBoundingClientRect().top)"; LOMPAT = "window.__lompat.reduce((a, b) => a + b, 0)"; panjang = isi("libur", "Pesan online berhenti sebentar hari ini", "Silakan pesan langsung di karavan. " * 4)
    for lebar in (360, 390):
        c, g = buka(br, "/", lebar, jawab={"isi_baca": "tahan"}, simpan=panjang["isi"]); ada = g.evaluate(ATAS); g.jawab(panjang); lompat = g.evaluate(LOMPAT); b = g.locator(".isi-buka"); b.click(); penuh = g.evaluate(ATAS); b.click()
        cek(ada == 76 == g.evaluate(ATAS) and penuh > 76 and lompat < .01 and not g.galat, f"beranda {lebar}, pernah dibuka: pita sudah ada sejak halaman tampil, isi di bawahnya {ada} {penuh} {lompat:.3f} {g.galat}"); c.close()
        c, g = buka(br, "/", lebar, jawab={"isi_baca": "tahan"}, simpan=panjang["isi"]); g.jawab({"versi": 4, "isi": {}})
        cek("berhenti" not in g.inner_text("body") and g.evaluate(ATAS) == 76 and g.evaluate(LOMPAT) < .01 and not g.galat, f"beranda {lebar}, pengumuman baru dimatikan: teks hilang, isi tidak melompat {g.galat}"); c.close()
        c, g = buka(br, "/", lebar, jawab={"isi_baca": "tahan"}); g.jawab(panjang); b = g.locator(".isi-buka"); b.click(); penuh = g.locator("#isi-pita").bounding_box()["height"]
        cek(g.evaluate(ATAS) == 0 and penuh > 76 and g.evaluate(LOMPAT) < .01 and not g.galat, f"beranda {lebar}, data telat: pita muncul tanpa mendorong isi {g.galat}"); c.close()
    J = {"game_tutup_baca": [{"id": "juragan-mahakam", "pesan": ""}, {"id": "mahjong", "pesan": "Ubinnya lagi dicuci. Besok main lagi, ya."}]}
    for id in ("juragan-mahakam", "mahjong"):
        c, g = buka(br, f"/kolam/{id}/", 320 if id == "mahjong" else 390, jawab=J); t = g.locator("#isi-tutup"); g.keyboard.press("Tab")
        cek(t.is_visible() and g.locator("#app").evaluate("e => e.inert") and g.locator(".isi-tombol").bounding_box()["height"] >= 44 and g.evaluate(LEBIH) <= 0, f"{id} ditutup: layar istirahat, game di belakang tidak bisa disentuh"); potret(g, "tutup-" + id)
        g.evaluate("window.scrollTo(0,0)"); J2 = dict(J); c.close()
    c, g = buka(br, "/kolam/ludo/", jawab=J); cek(g.locator("#isi-tutup").count() == 0 and g.locator(".gm-lobi").is_visible() and not g.galat, "ludo tetap jalan saat Juragan dan Mahjong ditutup"); c.close()
    c, g = buka(br, "/kolam/juragan-mahakam/", jawab={"game_tutup_baca": "putus"}); cek(g.locator("#isi-tutup").count() == 0 and g.locator(".gm-lobi").is_visible(), "internet putus: game tetap terbuka"); c.close()
    S = {"game_tutup_baca": []}; c, g = buka(br, "/kolam/ludo/", jawab=S); S["game_tutup_baca"] = [{"id": "ludo", "pesan": ""}]; g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(600); a = g.locator("#isi-tutup").count()
    S["game_tutup_baca"] = []; g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(600); cek(a == 1 and g.locator("#isi-tutup").count() == 0 and not g.locator("#app").evaluate("e => e.inert"), "ditutup lalu dibuka lagi: game kembali tanpa muat ulang"); c.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}"); raise SystemExit(bool(gagal))
