# Admin Koi > Beranda: karyawan yang minta masuk disetujui, ditolak, atau dikeluarkan (kolam/admin/masuk.js). Admin asli, server tiruan, nama karangan.
# Dari akar repo: python _uji/uji_setujui_admin.py [folder gambar]
import base64, functools, http.server, json, pathlib, sys, threading, time
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent; GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
w = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=w.serve_forever, daemon=True).start(); U = f"http://127.0.0.1:{w.server_port}"
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
UID = "00000000-0000-4000-8000-000000000009"; KINI = int(time.time())
TOKEN = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": UID, "role": "authenticated", "aud": "authenticated", "aal": "aal2", "exp": KINI + 86400}) + ".tiruan"
SESI = {"access_token": TOKEN, "refresh_token": "r", "token_type": "bearer", "expires_in": 86400, "expires_at": KINI + 86400, "user": {"id": UID, "aud": "authenticated", "role": "authenticated", "email": "pemilik@uji.id", "app_metadata": {}, "user_metadata": {}, "factors": []}}
wita = lambda jam, menit=0: datetime(2027, 1, 8, jam - 8, menit, tzinfo=timezone.utc).isoformat()
def orang(i, nama, **k): return {"id": f"m{i}", "nama": nama, "hp": "HP Android", "kode": f"{i}{i}aa{i}{i}bb", "hp_baru": False, "diminta": wita(14, 50 + i), "diputus": None, "habis": (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat(), "jadwal": "15.00 sampai 23.00", "luar": False, "shift": False, **k}
JAHAT = '<img src=x onerror="window.jebol=1">'
class Toko:
    def __init__(s, tunggu=(), aktif=(), nyala=True, ada=True, mfa=True, peran="pemilik"): s.tunggu = list(tunggu); s.aktif = list(aktif); s.nyala = nyala; s.ada = ada; s.mfa = mfa; s.peran = peran; s.putus = s.hilang = False; s.tahan = None; s.log = []
    def rpc(s, n, a):
        s.log.append((n, a))
        if n == "kk_admin_summary": return {"role": s.peran, "mfa": s.mfa, "kode": s.mfa, "receipts_today": 0, "claimed_today": 0, "members": 0, "members_today": 0, "nota_manual": False}
        if n == "kk_peran_saya": return {"role": s.peran, "modules": ["kolam", "booth", "kasir", "cek", "mahjong"]}
        if n == "pos_masuk_daftar": return {"nyala": s.nyala, "menunggu": s.tunggu, "aktif": s.aktif}
        if n == "pos_masuk_putus":
            m = next((x for x in s.tunggu if x["id"] == a["p_id"]), None)
            if not m: return "SUDAH"
            s.tunggu = [x for x in s.tunggu if x is not m]; s.aktif += [m] if a["p_ok"] else []; return None
        if n == "pos_masuk_keluarkan": s.aktif = [x for x in s.aktif if x["id"] != a["p_id"]]; return {"shift_buka": False}
        if n == "pos_devices_list": return [{"id": x["kode"] + "0" * 24, "status": "pending", "label": x["hp"]} for x in s.tunggu]
        if n == "pos_report": return {"omzet": 90000, "avg": 15000, "notas": 6, "by_hour": [{"hour": 16, "count": 6, "total": 90000}], "top_items": [], "by_method": [], "shopping": []}
        return [] if n.startswith("pos_") or n in ("kk_todo_daftar", "kk_ultah_minggu") else None
    def jawab(s, r):
        h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}; u = r.request.url
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=h, body="")
        n = u.split("/rpc/")[1].split("?")[0] if "/rpc/" in u else ""
        if s.putus and n.startswith("pos_masuk"): return r.abort()
        if n:
            if n == "pos_masuk_daftar" and not s.ada: return r.fulfill(status=404, headers=h, content_type="application/json", body=json.dumps({"code": "PGRST202", "message": "Could not find the function"}))
            if n == "pos_masuk_putus" and s.tahan is not None: s.log.append((n, "ditahan")); s.tahan.append(r); return
            o = s.rpc(n, json.loads(r.request.post_data or "{}"))
            if n == "pos_masuk_putus" and s.hilang: return r.abort()   # server sudah mencatat, jawabannya hilang di jalan
            if o == "SUDAH": return r.fulfill(status=400, headers=h, content_type="application/json", body=json.dumps({"code": "P0001", "message": "Sudah diputuskan"}))
            return r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(o))
        o = {**SESI["user"], "factors": [{"id": "f1", "factor_type": "totp", "status": "verified", "friendly_name": "x"}]} if "/auth/v1/user" in u else SESI if "/auth/v1/token" in u else []
        r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(o))
    def putusan(s): return [a for n, a in s.log if n == "pos_masuk_putus" and a != "ditahan"]
gagal = 0
def cek(b, t):
    global gagal; gagal += not b; print(("ok    " if b else "GAGAL ") + t, flush=True)
def buka(br, t, l=390, h=844, tema="light"):
    c = br.new_context(viewport={"width": l, "height": h}, device_scale_factor=2, color_scheme=tema, reduced_motion="reduce", service_workers="block", timezone_id="Asia/Jakarta"); g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((U, "data:", "blob:")) or "fonts.g" in r.request.url else t.jawab(r) if ".supabase.co" in r.request.url else r.abort())
    c.add_init_script("localStorage.setItem('kolamkoi-admin-auth'," + json.dumps(json.dumps(SESI)) + ")"); g.goto(f"{U}/kolam/admin/#beranda")
    g.wait_for_selector("#pagi-ulang" if t.mfa else "#mfa-kode", timeout=15000); g.wait_for_timeout(250); return c, g
def foto(g, n):
    if GB: GB.mkdir(parents=True, exist_ok=True); g.screenshot(path=str(GB / f"{n}.png"))
isi = lambda g: g.locator("#masuk-adm").text_content() if g.locator("#masuk-adm").count() else ""
KARYA = [orang(1, "Rani", hp_baru=True), orang(2, "Bagus", luar=True)]
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    for n, l, h, tm in (("hp", 390, 844, "light"), ("gelap", 390, 844, "dark"), ("320", 320, 640, "light")):
        t = Toko(KARYA[:1], [orang(3, "Dimas", shift=True)]); c, g = buka(br, t, l, h, tm); foto(g, f"minta-{n}"); s = isi(g)
        cek(all(x in s for x in ("Rani mau masuk", "14.51", "HP baru", "11AA-11BB", "15.00 sampai 23.00", "Dimas")) and "Di luar jadwal" not in s, f"{n}: nama, jam WITA, tanda, dan kode HP terbaca")
        cek(g.locator("[data-ma-ok]").bounding_box()["y"] + 48 < h, f"{n}: tombol Setujui terlihat tanpa menggulir")
        cek(g.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#masuk-adm button')].every(b=>b.getBoundingClientRect().height>=44)"), f"{n}: tidak melebar, tombol >= 44 px")
        cek("HP baru minta izin" not in g.locator("#app").text_content(), f"{n}: HP orang yang sama tidak disebut dua kali"); cek(g.galat == [], f"{n}: tanpa galat {g.galat}"); c.close()
    # satu ketuk Setujui; ketukan kedua di tempat yang sama tidak menyetujui orang berikutnya
    t = Toko(KARYA); c, g = buka(br, t); foto(g, "minta-dua"); cek("Di luar jadwal" in isi(g), "luar jadwal ditandai"); x = g.locator("[data-ma-ok]").first.bounding_box(); X, Y = x["x"] + 40, x["y"] + 20
    g.mouse.click(X, Y); g.locator('[data-ma-ok="m1"]').wait_for(state="detached"); g.mouse.click(X, Y); g.wait_for_timeout(300)
    cek(t.putusan() == [{"p_id": "m1", "p_ok": True}], f"ketuk dua kali = satu orang {t.putusan()}"); cek("Rani boleh masuk" in isi(g), "hasilnya disebut"); foto(g, "sesudah-setujui")
    g.wait_for_timeout(900); g.locator("[data-ma-tolak]").click(); g.wait_for_timeout(300); cek(t.putusan()[1:] == [{"p_id": "m2", "p_ok": False}] and "Bagus ditolak" in isi(g), "Tolak terkirim")
    g.wait_for_timeout(900); cek(not g.locator("#masuk-adm details[open]").count(), "daftar Karyawan masuk tetap terlipat sesudah Setujui dan Tolak"); g.locator("#masuk-adm details > summary").click(); g.locator("[data-ma-usir]").click(); cek("Yakin" in isi(g) and not [1 for a in t.log if a[0] == "pos_masuk_keluarkan"], "Keluarkan minta ketuk sekali lagi"); g.wait_for_timeout(900); g.locator("[data-ma-usir]").click(); g.wait_for_timeout(300)
    cek([a for n, a in t.log if n == "pos_masuk_keluarkan"] == [{"p_id": "m1"}] and "belum ada" in isi(g), "Keluarkan terkirim, layar kembali tenang"); cek(g.galat == [], f"alur tanpa galat {g.galat}"); c.close()
    # sinyal lambat: tombol terkunci selama menunggu
    t = Toko(KARYA); t.tahan = []; c, g = buka(br, t); g.locator("[data-ma-ok]").first.click(); g.wait_for_timeout(200); cek(g.locator("#masuk-adm button:not([disabled])").count() == 0 and "Mengirim" in isi(g), "sedang mengirim: semua tombol terkunci"); L, t.tahan = t.tahan, None; [t.jawab(r) for r in L]; g.wait_for_timeout(400); cek(len(t.putusan()) == 1 and "Rani boleh masuk" in isi(g), "jawaban lambat tetap satu kali"); c.close()
    # jawaban hilang di jalan padahal server sudah mencatat: dibaca ulang, bukan disuruh menekan lagi
    t = Toko(KARYA[:1]); t.hilang = True; c, g = buka(br, t); g.locator("[data-ma-ok]").click(); g.wait_for_timeout(600); cek("Rani boleh masuk" in isi(g) and "mau masuk" not in isi(g), "jawaban hilang: keadaan sebenarnya yang tampil"); c.close()
    # sudah diputuskan dari Kasir atau oleh pemilik lain
    t = Toko(KARYA[:1]); c, g = buka(br, t); t.tunggu = []; g.locator("[data-ma-ok]").click(); g.wait_for_timeout(400); cek("Sudah diputuskan" in isi(g) and "mau masuk" not in isi(g), "sudah diputuskan di tempat lain: dikatakan"); c.close()
    # sinyal putus sesudah termuat: permintaan tidak hilang; gagal dari awal: ada Coba lagi
    t = Toko(KARYA[:1]); c, g = buka(br, t); t.putus = True; g.locator("[data-ma-ok]").click(); g.wait_for_timeout(500); cek("Rani mau masuk" in isi(g) and "Belum terkirim" in isi(g), "putus: permintaan tetap ada, dikatakan belum terkirim"); foto(g, "putus"); c.close()
    t = Toko(KARYA[:1]); t.putus = True; c, g = buka(br, t); cek("belum termuat" in isi(g) and "Belum ada yang" not in isi(g), "gagal memuat: jujur, bukan kosong"); foto(g, "gagal-muat"); t.putus = False; g.locator("#ma-ulang").click(); g.locator("[data-ma-ok]").wait_for(); cek(True, "Coba lagi memuat permintaannya"); c.close()
    # datang selagi Admin terbuka
    t = Toko([]); c, g = buka(br, t); cek("belum ada" in isi(g), "kosong"); foto(g, "kosong"); t.tunggu = KARYA[:1]; g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.locator("[data-ma-ok]").wait_for(timeout=4000); cek("Rani mau masuk" in g.locator("#toast").inner_text(), "yang baru datang muncul sendiri dan diberi tahu"); c.close()
    t = Toko([orang(1, JAHAT, hp=JAHAT)], [orang(2, JAHAT)]); c, g = buka(br, t); cek(not g.evaluate("window.jebol") and g.locator("#masuk-adm img[src=x]").count() == 0, "nama jahat tidak dijalankan"); c.close()
    t = Toko([], nyala=False); c, g = buka(br, t); cek("mati" in isi(g).lower() and g.locator("#masuk-adm a").get_attribute("href") == "../../kasir/?dari=admin#atur", "sakelar mati dikatakan, ada jalan menyalakan"); c.close()
    for nama, t in (("fungsi belum dipasang", Toko(ada=False)), ("belum dua langkah", Toko(KARYA, mfa=False)), ("admin, bukan pemilik", Toko(KARYA, peran="admin"))):
        c, g = buka(br, t); cek(isi(g).strip() == "" and (t.ada is False or not [1 for n, _ in t.log if n == "pos_masuk_daftar"]), f"{nama}: kartu tidak ada"); cek(g.galat == [], f"{nama}: tanpa galat {g.galat}"); c.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
