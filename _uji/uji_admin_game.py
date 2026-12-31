# Uji tab Game di Admin (Ramai, Buka tutup, Mahjong) dan tautan pemilik di layar masuk Kasir. Server tiruan, isi karangan.
# Dari akar repo: python _uji/uji_admin_game.py [folder gambar]
import functools, http.server, json, os, pathlib, sys, threading, time, base64
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
w = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=w.serve_forever, daemon=True).start(); U = f"http://127.0.0.1:{w.server_port}"
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
UID = "00000000-0000-4000-8000-000000000009"; KINI = int(time.time())
TOKEN = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": UID, "role": "authenticated", "aud": "authenticated", "aal": "aal2", "exp": KINI + 86400}) + ".tiruan"
SESI = {"access_token": TOKEN, "refresh_token": "r", "token_type": "bearer", "expires_in": 86400, "expires_at": KINI + 86400, "user": {"id": UID, "aud": "authenticated", "role": "authenticated", "email": "pemilik@uji.id", "phone": "", "app_metadata": {}, "user_metadata": {}, "factors": []}}
MJ = {"settings": {"enabled": True, "reward_on": False, "reward_item": "Es teh gratis", "ranked_per_day": 3, "reward_min_score": 500, "reward_quota_month": 0, "reward_per_member_month": 1, "min_seconds": 60, "max_seconds": 1800}, "today": {"games": 4, "players": 3, "cleared": 2},
      "month": {"games": 40, "harian": 25, "latihan": 15, "players": 12, "cleared": 18, "avg_seconds": 420, "rewards": 0, "expired": 1}, "flagged": [], "rewards": [], "blocked": [], "gates": [], "passes": {}, "codes": []}
RAMAI = {"sejak": "2026-12-20", "game": {"catur": {"hari_ini": 6, "minggu": 31, "bulan": 80, "online": 9}, "sudoku": {"hari_ini": 2, "minggu": 14, "bulan": 33}, "gaple": {"hari_ini": 4, "minggu": 20, "bulan": 51, "online": 12}}}
gagal = 0
def cek(b, t):
    global gagal; gagal += not b; print(("ok    " if b else "GAGAL ") + t, flush=True)
def buka(br, peran, alamat, l=390, tema="dark", mfa=True):
    c = br.new_context(viewport={"width": l, "height": 844}, device_scale_factor=2, color_scheme=tema, reduced_motion="reduce", service_workers="block"); g = c.new_page(); g.galat = []; g.log = []; g.tutup = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    modul = ["kolam", "booth", "kasir", "cek", "mahjong"] if peran == "pemilik" else ["mahjong"]
    def rpc(n, a):
        g.log.append(n)
        if n == "kk_admin_summary": return {"role": peran, "mfa": mfa, "kode": mfa, "receipts_today": 0, "claimed_today": 0, "members": 0, "members_today": 0, "nota_manual": False}
        if n == "kk_peran_saya": return {"role": peran, "modules": modul}
        if n == "kk_main_laporan": return RAMAI
        if n == "mj_admin": return MJ
        if n == "game_tutup_baca": return g.tutup
        if n == "game_tutup_atur": g.tutup = [{"id": a["p_game"], "pesan": a["p_pesan"]}] if a["p_tutup"] else []; return {"baru": True}
        if n == "isi_draf": return {"isi": {}, "no": 0, "versi_terbit": 0, "terbit": {}, "belum_terbit": [], "kolom": []}
        return [] if n in ("kk_todo_daftar", "kk_ultah_minggu") or n.startswith("pos_") else None
    def jawab(r):
        h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}; x = r.request.url
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=h, body="")
        r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(rpc(x.split("/rpc/")[1].split("?")[0], json.loads(r.request.post_data or "{}")) if "/rpc/" in x else []))
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((U, "data:", "blob:")) or "fonts.g" in r.request.url else jawab(r) if ".supabase.co" in r.request.url else r.abort())
    if alamat.startswith("/kolam"): c.add_init_script("localStorage.setItem('kolamkoi-admin-auth'," + json.dumps(json.dumps(SESI)) + ")")
    g.goto(U + alamat); return c, g
lebih = lambda g: g.evaluate("document.documentElement.scrollWidth-innerWidth")
def foto(g, n, penuh=False):
    if GB: GB.mkdir(parents=True, exist_ok=True); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(500); g.screenshot(path=str(GB / f"{n}.png"), full_page=penuh)
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    aktif = lambda g: (g.locator(".koi-bilah [aria-current]").inner_text(), g.locator(".pil-game [aria-current]").inner_text())
    for l, tm in ((390, "dark"), (390, "light"), (320, "dark")):
        n = f"{l}-{tm}"; c, g = buka(br, "pemilik", "/kolam/admin/#game", l, tm); g.get_by_role("heading", name="Game ramai").wait_for(timeout=15000)
        cek(aktif(g) == ("Game", "Ramai") and "Catur Kopitiam" in g.locator("tbody tr").first.inner_text() and lebih(g) <= 0, f"{n}: tab Game membuka angka semua game"); foto(g, f"ramai-{n}")
        g.locator(".pil-game").get_by_text("Buka tutup").click(); g.locator('[data-game="catur"]').wait_for(); cek(aktif(g) == ("Game", "Buka tutup") and g.locator("[data-game]").count() == 21 and not g.locator(".isw-balik").count() and lebih(g) <= 0, f"{n}: buka tutup 21 game"); foto(g, f"tutup-{n}")
        g.locator('[data-game="catur"]').click(); g.locator("dialog").get_by_role("button", name="Matikan").click(); g.locator('[data-game="catur"][aria-checked="false"]').wait_for(); cek(aktif(g)[1] == "Buka tutup" and g.tutup[0]["id"] == "catur", f"{n}: mematikan game tetap di tab Game")
        g.locator(".pil-game").get_by_text("Mahjong").click(); g.locator("#mj-on").wait_for(); cek(aktif(g) == ("Game", "Mahjong") and g.locator(".lompat").count() == 1 and lebih(g) <= 0, f"{n}: pengaturan Mahjong lama utuh"); foto(g, f"mahjong-{n}")
        g.go_back(); g.locator('[data-game="catur"]').wait_for(); cek(aktif(g)[1] == "Buka tutup", f"{n}: tombol kembali HP")
        cek(all(b["height"] >= 44 for b in (x.bounding_box() for x in g.locator(".pil-game a").all())) and not g.galat, f"{n}: tombol cukup besar, tanpa galat {g.galat[:1]}"); c.close()
    for a, h in (("mahjong", "#mj-on"), ("main", "tbody tr"), ("isi", "#isw-ke-game"), ("game-tutup", "[data-game]")):
        c, g = buka(br, "pemilik", "/kolam/admin/#" + a); g.locator(h).first.wait_for(timeout=15000); cek(not g.galat, f"alamat #{a} tetap bekerja"); c.close()
    c, g = buka(br, "pemilik", "/kolam/admin/#beranda"); d = g.locator('.pintu[data-modul="mahjong"]'); d.wait_for(timeout=15000); cek(d.locator("h3").inner_text().lower() == "game" and not g.locator('.pintu[data-modul="main"]').count(), "Beranda: satu pintu Game"); d.click(); g.locator("tbody tr").first.wait_for(); cek(aktif(g) == ("Game", "Ramai"), "pintu Game membuka tab Game"); c.close()
    for tm in ("dark", "light"):
        for a in ("game", "main", "game-tutup", "isi"):
            c, g = buka(br, "admin", "/kolam/admin/#" + a, 390, tm); g.locator("#out").wait_for(timeout=15000); g.wait_for_timeout(500); x = g.log
            cek(not {"kk_main_laporan", "game_tutup_baca", "isi_draf"} & set(x) and not g.locator(".pil-game, [data-game], .isw").count(), f"admin modul Mahjong {tm} #{a}: tidak melihat angka game atau buka tutup")
            if a == "game": cek("Main hari ini".lower() in g.locator("#app").inner_text().lower() and not g.locator("#mj-on").count(), f"admin modul Mahjong {tm}: hanya statistik Mahjong"); foto(g, f"admin-{tm}")
            c.close()
    c, g = buka(br, "pemilik", "/kolam/admin/#game", mfa=False); g.locator("#out").wait_for(timeout=15000); g.wait_for_timeout(500); cek(not {"kk_main_laporan", "game_tutup_baca", "mj_admin"} & set(g.log) and not g.locator(".pil-game").count(), "pemilik tanpa kode 2 langkah: belum melihat apa pun"); c.close()
    for l, tm in ((390, "dark"), (390, "light"), (320, "light")):
        c, g = buka(br, "pemilik", "/kasir/", l, tm); t = g.locator(".ke-admin"); t.wait_for(timeout=15000); foto(g, f"kasir-{l}-{tm}")
        cek(t.evaluate("a=>a.pathname") == "/kolam/admin/" and t.bounding_box()["height"] >= 44 and lebih(g) <= 0 and "google" not in g.locator("body").inner_text().lower(), f"Kasir {l} {tm}: tautan pemilik ke Admin, tanpa tombol Google")
        g.locator("#md-baru").click(); cek(not g.locator(".ke-admin").count() and not g.galat, f"Kasir {l} {tm}: tidak ada di Karyawan baru {g.galat[:1]}"); c.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
