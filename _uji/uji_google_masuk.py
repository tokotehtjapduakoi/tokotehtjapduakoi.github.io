# Uji masuk lewat Google di Kasir, iPad booth, meja cetak, dan Booth pemilik. Google dan server ditiru; tidak ada akun asli.
# Dari akar repo: python _uji/uji_google_masuk.py [folder gambar]
import functools, http.server, json, os, pathlib, sys, threading, time, base64
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def copyfile(self, a, b):
        try: super().copyfile(a, b)
        except ConnectionError: pass  # halaman berpindah sebelum berkasnya selesai
http.server.ThreadingHTTPServer.request_queue_size = 128  # antrean bawaan 5 menolak skrip booth yang diminta serentak
w = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=w.serve_forever, daemon=True).start(); U = f"http://127.0.0.1:{w.server_port}"
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
UID = "00000000-0000-4000-8000-000000000009"; KINI = int(time.time())
TOKEN = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": UID, "role": "authenticated", "aud": "authenticated", "aal": "aal2", "exp": KINI + 86400}) + ".tiruan"
SESI = {"access_token": TOKEN, "refresh_token": "r", "token_type": "bearer", "expires_in": 86400, "expires_at": KINI + 86400, "user": {"id": UID, "aud": "authenticated", "role": "authenticated", "email": "pemilik@uji.id", "phone": "", "app_metadata": {}, "user_metadata": {}, "factors": []}}
from urllib.parse import urlparse, parse_qs
gagal = 0
def cek(b, t):
    global gagal; gagal += not b; print(("ok    " if b else "GAGAL ") + t, flush=True)
TUNGGU = {"nyala": True, "status": "tunggu", "nama": "Sari", "diminta": "2027-01-06T07:58:00Z", "habis": None}
def buka(br, alamat, l=390, tema="dark", google="ok", gabung="ok", staf=True, peran="kasir", ident=None, isi=None):
    saya = SESI["user"]["email"]; pemakai = {**SESI["user"], "identities": [{"provider": q, "identity_data": {"email": e or saya}} for q, e in (ident or [("google", None)])]}
    c = br.new_context(viewport={"width": l, "height": 844}, device_scale_factor=2, color_scheme=tema, reduced_motion="reduce", service_workers="block"); g = c.new_page(); g.galat = []; g.log = []; g.minta = []; g.tukar = []; g.jalan = []; g.on("framenavigated", lambda f: g.jalan.append(f.url)); g.on("pageerror", lambda e: g.galat.append(str(e)))
    h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
    def ke_google(r):
        q = parse_qs(urlparse(r.request.url).query); g.minta.append(q); jawab = "error=access_denied" if google == "batal" else "id_token=BUKTI"
        r.fulfill(status=200, content_type="text/html", body="<script>location.replace(" + json.dumps(q["redirect_uri"][0] + "#state=" + q["state"][0] + "&" + jawab) + ")</script>")
    def jawab(r):
        x = r.request.url; tubuh = json.loads(r.request.post_data or "{}") if r.request.method == "POST" else {}
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=h, body="")
        kirim = lambda o, s=200: r.fulfill(status=s, headers=h, content_type="application/json", body=json.dumps(o))
        if "/auth/v1/token" in x: g.tukar.append(tubuh); return kirim({**SESI, "user": pemakai})
        if "/auth/v1/" in x: g.log.append(("logout-lain" if "scope=others" in x else "logout" if "logout" in x else "sandi" if r.request.method == "PUT" else "auth", json.loads(r.request.post_data or "{}"))); return kirim(pemakai)
        if "/rpc/" not in x: return kirim([])
        n = x.split("/rpc/")[1].split("?")[0]; g.log.append((n, tubuh))
        if n == "isi_baca": return kirim({"versi": 1, "isi": isi or {}})
        if n == "pos_masuk": return kirim(TUNGGU) if staf else kirim({"code": "P0001", "message": "Khusus kasir"}, 400)
        if n == "pos_staff_join": return kirim(gabung)
        if n == "booth_me": return kirim(("pemilik" if "/booth/pemilik/" in r.request.frame.url else peran) if staf else None)
        if n == "kk_sesi_catat": return kirim("ok")
        if n in ("booth_kiosk", "booth_antre_meja") and not staf: return kirim({"code": "P0001", "message": "Khusus staf"}, 400)
        return kirim(None)
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((U, "data:", "blob:")) or "fonts.g" in r.request.url else ke_google(r) if r.request.url.startswith("https://accounts.google.com/o/") else jawab(r) if ".supabase.co" in r.request.url else r.abort())
    putus = []; g.on("requestfailed", lambda r: putus.append(r.url[-60:] + " " + str(r.failure))); g.goto(U + alamat)
    if isi is not None: return c, g
    try: g.locator("#google").wait_for(timeout=15000)
    except Exception: print("GAGAL", alamat, "tombol tidak muncul:", g.locator("body").inner_text()[:160], g.galat, putus[:8], flush=True); raise
    return c, g
lebih = lambda g: g.evaluate("document.documentElement.scrollWidth-innerWidth")
nama = lambda g: [n for n, _ in g.log]
def foto(g, n):
    if GB: GB.mkdir(parents=True, exist_ok=True); g.wait_for_timeout(400); g.screenshot(path=str(GB / f"{n}.png"), full_page=True)
def tiba(g, jalur, rpc):
    for _ in range(100):
        if urlparse(g.url).path == jalur and rpc in nama(g): break
        g.wait_for_timeout(100)
    g.wait_for_timeout(300); return urlparse(g.url).path == jalur and "#" not in g.url and rpc in nama(g)
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    for l, tm in ((390, "dark"), (390, "light"), (320, "dark")):
        for a, n in (("/kasir/", "kasir"), ("/booth/", "booth"), ("/booth/meja/", "meja"), ("/booth/pemilik/", "pemilik")):
            c, g = buka(br, a, l, tm); b = g.locator("#google").bounding_box(); cek(b["height"] >= 44 and lebih(g) <= 0 and not g.locator("#lepas-google").count() and not g.galat, f"{n} {l} {tm}: tombol Google tampil {g.galat[:1]}"); foto(g, f"{n}-{l}-{tm}")
            if n == "kasir": g.locator("#md-baru").click(); cek("Daftar dengan Google" in g.locator("#google").inner_text() and lebih(g) <= 0, f"kasir baru {l} {tm}"); foto(g, f"baru-{l}-{tm}")
            c.close()
    for a, rpc, catat in (("/kasir/", "pos_masuk", False), ("/booth/", "pos_masuk", False), ("/booth/meja/", "booth_antre_meja", False), ("/booth/pemilik/", "kk_sesi_catat", True), ("/kasir/?dari=admin", "kk_sesi_catat", True)):
        c, g = buka(br, a); g.locator("#google").click(); ok = tiba(g, urlparse(a).path, rpc); q, t = g.minta[0], g.tukar
        cek(ok and q["redirect_uri"] == [U + "/kolam/"] and q["response_type"] == ["id_token"] and len(t) == 1 and t[0]["id_token"] == "BUKTI" and t[0]["nonce"] and ("kk_sesi_catat" in nama(g)) == catat and (not urlparse(a).query or "dari=admin" in g.url), f"{a}: masuk lewat Google sampai kembali ke halamannya, sesi pemilik {'dicatat' if catat else 'tidak dicatat'} {g.url[-40:]} {nama(g)[:6]}"); bocor = [x[:60] for x in g.jalan if x.startswith(U) and "id_token" in x and "/kolam/" not in x]; sisa = g.evaluate("[localStorage.getItem('kolamkoi-auth'),sessionStorage.getItem('kolam.google')].filter(Boolean)"); cek(not bocor and not sisa and any(x.startswith(U + "/kolam/") for x in g.jalan), f"{a}: bukti Google tidak ada di alamat halaman tujuan, tidak ada sesi member tertinggal {bocor} {sisa}"); cek(not g.galat, f"{a}: tanpa galat {g.galat[:1]}")
        if a == "/kasir/":
            cek("Tunggu pemilik menyetujui" in g.locator("#app").inner_text(), "Kasir: tetap menunggu persetujuan pemilik"); foto(g, "kasir-tunggu"); g.locator("#out").click(); g.locator("#lepas-google").wait_for(); cek(g.locator("#lepas-google").get_attribute("href") == "https://accounts.google.com/Logout" and lebih(g) <= 0, "Kasir: sesudah keluar ada tautan mengeluarkan akun Google"); foto(g, "kasir-lepas")
        c.close()
    for a in ("/kasir/", "/booth/", "/booth/meja/", "/booth/pemilik/"):
        c, g = buka(br, a, google="batal"); g.locator("#google").click(); g.locator(".err").first.wait_for(timeout=15000); cek(urlparse(g.url).path == a and not g.tukar and "Google" in g.locator(".err").first.inner_text(), f"{a}: batal di Google, kembali dengan pesan"); c.close()
    c, g = buka(br, "/kasir/", staf=False); g.locator("#google").click(); g.locator(".err").first.wait_for(timeout=15000); cek("bukan akun karyawan" in g.locator(".err").first.inner_text() and "logout" in nama(g) and "pos_me" not in nama(g), "Kasir: akun Google yang bukan karyawan ditolak dan dikeluarkan"); c.close()
    c, g = buka(br, "/booth/", staf=False); g.locator("#google").click(); g.locator(".err").first.wait_for(timeout=15000); cek("bukan akun kru" in g.locator(".err").first.inner_text() and "logout" in nama(g), "iPad booth: akun Google yang bukan karyawan ditolak dan dikeluarkan"); c.close()
    for a in ("/booth/", "/booth/meja/"):
        c, g = buka(br, a, peran="pemilik"); cek("jangan akun pemilik" in g.locator(".google-catatan").inner_text(), f"{a}: peringatan alat bersama tampil"); g.locator("#google").click(); g.locator(".err").first.wait_for(timeout=15000); g.wait_for_timeout(400)
        cek("Akun pemilik tidak dipakai" in g.locator(".err").first.inner_text() and "logout" in nama(g) and "pos_masuk" not in nama(g) and g.locator("#lepas-google").count() == 1 and not g.evaluate("localStorage.getItem('booth.auth')||localStorage.getItem('kasir-auth')"), f"{a}: akun pemilik dikeluarkan, sesinya tidak tertinggal {nama(g)}"); foto(g, "pemilik-ditolak" + a.replace("/", "-")); c.close()
    c, g = buka(br, "/kasir/", google="batal"); g.locator("#google").click(); g.locator(".err").first.wait_for(timeout=15000); l = g.locator("#lepas-google"); ada = l.count() == 1; g.evaluate("document.addEventListener('click',e=>e.preventDefault())"); l.click(); g.reload(); g.locator("#google").wait_for(); cek(ada and l.count() == 1, "Kasir: tautan keluarkan akun Google muncul walau masuknya batal, dan tetap ada sesudah diketuk"); c.close()
    c, g = buka(br, "/booth/meja/", staf=False); g.locator("#google").click(); g.locator(".err").first.wait_for(timeout=15000); cek("bukan akun kru" in g.locator(".err").first.inner_text() and "logout" in nama(g), "meja cetak: akun Google yang bukan karyawan dikeluarkan"); c.close()
    G, E = ("google", None), ("email", None); LAIN = ("google", "lain@contoh.test")
    for ident, staf, harap in (([G, E], False, "ganti"), ([G, ("email", "beda@contoh.test")], False, "ganti"), ([G], False, "lanjut"), ([G, E], True, "lanjut"), ([G, E, LAIN], False, "berhenti"), ([LAIN, E], False, "berhenti"), ([E], False, "berhenti")):
        c, g = buka(br, "/kasir/", staf=staf, ident=ident); g.locator("#md-baru").click(); g.locator("#kn").fill("Sari"); g.locator("#kh").fill("0812 3456 7890"); g.locator("#kd").fill("12345678"); g.locator("#google").click()
        if harap == "berhenti": g.locator(".err").first.wait_for(timeout=15000); g.wait_for_timeout(300)
        else: tiba(g, "/kasir/", "pos_staff_join")
        n = nama(g); sandi = [x["password"] for q, x in g.log if q == "sandi"]
        ok = "perlu diperiksa pemilik" in g.locator(".err").first.inner_text() and "logout" in n and not sandi and "pos_staff_join" not in n if harap == "berhenti" else bool(sandi) == (harap == "ganti") and "pos_staff_join" in n and (not sandi or len(sandi[0]) >= 32 and n.index("sandi") < n.index("logout-lain") < n.index("pos_staff_join"))
        cek(ok, f"karyawan baru, identitas {[(q, 'lain' if e else 'sama') for q, e in ident]}, sudah karyawan={staf}: {harap} {n[:6]}"); c.close()
    for hasil in ("ok", "salah"):
        c, g = buka(br, "/kasir/", gabung=hasil); g.locator("#md-baru").click(); g.locator("#google").click(); g.wait_for_timeout(300); cek(not g.minta, f"karyawan baru {hasil}: isian kosong belum dikirim ke Google")
        g.locator("#kn").fill("Sari"); g.locator("#kh").fill("0812 3456 7890"); g.locator("#kd").fill("12345678"); g.locator("#google").click(); ok = tiba(g, "/kasir/", "pos_staff_join"); j = [x for n, x in g.log if n == "pos_staff_join"]
        cek(ok and j == [{"p_code": "12345678", "p_name": "Sari", "p_phone": "0812 3456 7890"}] and "12345678" not in json.dumps(g.minta), f"karyawan baru {hasil}: kode undangan diperiksa server, tidak ikut ke Google")
        if hasil == "ok": cek("pos_masuk" in nama(g), "karyawan baru: lanjut menunggu persetujuan")
        else: cek("pos_masuk" not in nama(g) and "logout" in nama(g) and g.locator("#kn").input_value() == "Sari" and "Kode undangan salah" in g.locator(".err").inner_text(), "karyawan baru, kode salah: tidak masuk, isian tetap ada")
        c.close()
    # Sakelar pemilik: mati = tombol hilang di empat layar, kata sandi tetap ada; dibuka lagi langsung tanpa tombol; dinyalakan = kembali
    for a, sandi in (("/kasir/", "#em"), ("/booth/", "#em"), ("/booth/meja/", "#em"), ("/booth/pemilik/", "#em")):
        c, g = buka(br, a, isi={"masuk": {"google": False}}); g.locator(sandi).wait_for(timeout=15000); g.wait_for_function("(localStorage.getItem('koi-isi')||'').includes('google')", timeout=15000); g.wait_for_timeout(200)
        cek(not g.locator("#google, .atau, .google-catatan").count() and g.locator(sandi).is_visible() and lebih(g) <= 0 and not g.galat, f"{a}: Google dimatikan pemilik, tinggal email dan kata sandi {g.galat[:1]}"); foto(g, "mati" + a.replace("/", "-"))
        c.route("**/rpc/isi_baca", lambda r: r.abort()); g.reload(); g.locator(sandi).wait_for(timeout=15000); cek(not g.locator("#google").count(), f"{a}: tanpa sinyal, keadaan terakhir tetap dipakai"); c.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"{gagal} GAGAL"); sys.exit(bool(gagal))
