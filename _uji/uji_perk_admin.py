# Uji papan perk pemilik (kolam/admin/perk.js) dan panggung Putar ulang di Admin asli. Server tiruan yang mengingat; isi karangan.
# Dari akar repo: python _uji/uji_perk_admin.py [folder gambar]. BAGIAN=1,2,3,4 menjalankan bagian itu saja (bisa bersamaan)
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
JAHAT = '<img src=x onerror="window.jebol=1">'; SEMUA = [1, 2, 3, 4, 5, 6, 7]
def perk(i, judul, detail, jenis, hari, kuota=None, terpakai=0, aktif=True): return {"id": i, "judul": judul, "detail": detail, "jenis": jenis, "hari": hari, "mulai": None, "sampai": None, "kuota": kuota, "terpakai": terpakai, "aktif": aktif}
class Toko:
    def __init__(s, baru=True): s.baru = baru; s.aj = {"teman": "Es teh gratis", "pengajak": "Struk Kenangan (photo receipt) gratis", "jenis_teman": "minuman", "jenis_pengajak": "booth", "lama": None, "min": 20000, "maks": 15}; s.putus = False; s.mfa = True; s.lambat = False; s.tahan = []; s.log = []; s.p = [perk(1, "Gratis topping", "1 topping untuk 1 minuman. Tunjukkan Kolam Koi ke kasir.", "kasir", SEMUA, 30, 12), perk(2, "Poin ganda", "Nota pertama hari itu dapat poin dua kali.", "poin_ganda", [3]), perk(3, "Kopi untuk yang begadang", "Khusus malam Minggu.", "kasir", [6], 10, 10, False)]
    def rpc(s, n, a):
        s.log.append((n, a))
        if n == "kk_admin_summary": return {"role": "pemilik", "mfa": s.mfa, "kode": s.mfa, "receipts_today": 0, "claimed_today": 0, "members": 0, "members_today": 0, "nota_manual": False}
        if n == "kk_peran_saya": return {"role": "pemilik", "modules": ["kolam", "booth", "kasir", "cek", "mahjong"]}
        if n == "kk_todo_daftar" or n == "kk_ultah_minggu": return []
        if n == "kk_posting_status": return {"nickname": "Uji", "phone": "6281200000000", "min": 20000, "hari": 3, "booth_min": 0, "today": False, "nota": [{"nota": "K-0001", "total": 25000, "at": "2026-12-30T10:00:00Z"}]}
        if n == "kk_posting_bonus": return {"nickname": "Uji", "choice": a["p_choice"], "code": "TEH-UJI1", "booth_code": None} if a["p_choice"] == "esteh" else {"nickname": "Uji", "choice": "tarik", "code": None, "booth_code": None, "kuota_habis": True, "pesan": "Kuota habis."}
        if n == "kk_member_lookup": return {"nickname": "Uji", "phone": "6281200000000", "kunci": "6281200000000", "balance": 0, "total_pulls": 0, "claims": 0, "vouchers": []}
        if n == "kk_perk_status": return {"nickname": "Uji", "perk": None, "perks": [{"id": 1, "judul": "Gratis topping", "detail": "1 topping", "otomatis": False, "dipakai": any(x[0] == "kk_perk_pakai" for x in s.log), "dipakai_at": None, "habis": False}, {"id": 3, "judul": "Kopi", "detail": "", "otomatis": False, "dipakai": False, "habis": True}]}
        if n == "kk_ajak_publik": return {"teman": s.aj["teman"], "min": 25000} if s.baru else "TIDAK ADA"
        if n.startswith("kk_ajak_hadiah_"):
            if not s.baru: return "TIDAK ADA"
            if n.endswith("simpan"):
                t, p = a["p_teman"], a["p_pengajak"]
                if "gratis" not in t and t and not a["p_yakin"]: return {"tanya": [t]}
                s.aj = {**s.aj, "teman": t, "pengajak": p, "jenis_teman": "minuman" if "teh" in t else "bebas", "jenis_pengajak": "minuman" if "teh" in p else "booth", "lama": {"teman": s.aj["teman"], "pengajak": s.aj["pengajak"]}}
            return s.aj
        if n == "kk_perk_semua": return s.p if s.baru else "TIDAK ADA"
        if n == "kk_perk_simpan":
            x = perk(a["p_id"] or 50 + len(s.p), a["p_judul"], a["p_detail"], a["p_jenis"], a["p_hari"], a["p_kuota"], 0, a["p_aktif"]); s.p = [x if y["id"] == x["id"] else y for y in s.p] if a["p_id"] else s.p + [x]; return x["id"]
        if n == "kk_perk_hapus": s.p = [y for y in s.p if y["id"] != a["p_id"]]
        if n == "pos_report": return {"omzet": 90000, "notas": 6, "by_hour": [{"hour": 16, "count": 2, "total": 30000}, {"hour": 20, "count": 1, "total": 15000}, {"hour": 21, "count": 3, "total": 45000}], "top_items": [], "by_method": [], "shopping": []}
        return [] if n.startswith("pos_") else None
    def jawab(s, r):
        h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}; u = r.request.url
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=h, body="")
        if s.putus: return r.abort()
        if "/factors/f1/" in u:
            if u.endswith("verify"): s.mfa = True; s.lambat = True
            return r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(SESI if u.endswith("verify") else {"id": "c1", "type": "totp", "expires_at": KINI + 300}))
        if s.lambat and "/rpc/pos_" in u: s.tahan.append(r); return   # ringkasan pagi lambat, dijawab lewat lepas()
        if "/rpc/" in u:
            n = u.split("/rpc/")[1].split("?")[0]; o = s.rpc(n, json.loads(r.request.post_data or "{}"))
            if o == "TIDAK ADA": return r.fulfill(status=404, headers=h, content_type="application/json", body=json.dumps({"code": "PGRST202", "message": "Could not find the function"}))
            return r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(o))
        o = [{"key": k, "value": v} for k, v in (("sambutan_poin", 10), ("sambutan_tarikan", 1), ("sambutan_kartu", 1), ("sambutan_sampai", 20270131), ("ultah_tarikan", 0), ("ultah_voucher", 1))] if "/kk_program" in u else [{"hari": 1, "jenis": "upsize", "judul": "Upsize gratis", "detail": "x", "aktif": True}] if "/kk_perk" in u else {"ultah_hadiah": "Teh ulang tahun"} if "/kk_settings" in u else {**SESI["user"], "factors": [{"id": "f1", "factor_type": "totp", "status": "verified", "friendly_name": "x"}]} if "/auth/v1/user" in u else SESI if "/auth/v1/token" in u else []
        r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(o))
def lepas(t): t.lambat = False; L, t.tahan = t.tahan, []; [t.jawab(r) for r in L]
gagal = 0
def cek(b, t):
    global gagal; gagal += not b; print(("ok    " if b else "GAGAL ") + t, flush=True)
def buka(br, t, l=390, h=844, tema="light", tab="member"):
    c = br.new_context(viewport={"width": l, "height": h}, device_scale_factor=2, color_scheme=tema, reduced_motion="reduce", service_workers="block"); g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)))
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((U, "data:", "blob:")) or "fonts.g" in r.request.url else t.jawab(r) if ".supabase.co" in r.request.url else r.abort())
    c.add_init_script("localStorage.setItem('kolamkoi-admin-auth'," + json.dumps(json.dumps(SESI)) + ")"); g.goto(f"{U}/kolam/admin/#{tab}")
    g.wait_for_selector("#program" if tab == "member" else "#pf2" if tab == "posting" else "#bsl-putar" if t.mfa else "#mfa-kode", timeout=15000)
    g.wait_for_timeout(300); return c, g
lebih = lambda g: g.evaluate("document.documentElement.scrollWidth-innerWidth")
def foto(g, n, s=None):
    if GB: GB.mkdir(parents=True, exist_ok=True); (g.locator(s).first if s else g).screenshot(path=str(GB / f"{n}.png"))
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge"); ke = lambda n: str(n) in os.environ.get("BAGIAN", "1,2,3,4,5,6").split(",")
    for n, l, h, tm in (("hp", 390, 844, "light"), ("hp-gelap", 390, 844, "dark"), ("hp-320", 320, 640, "dark"), ("laptop", 1280, 900, "light")) if ke(1) else ():
        t = Toko(); c, g = buka(br, t, l, h, tm); K = g.locator(".pkm-kupon")
        cek(K.count() == 3 and "Dipakai 12 dari 30" in g.inner_text("#perk-papan") and "Dimatikan" in g.inner_text("#perk-papan") and not g.locator("#pk-j-1").count() and lebih(g) <= 0, f"{n}: tiga perk tampil dengan keadaannya, isian lama hilang, tidak melebar"); foto(g, n + "-papan", "#perk-papan"); foto(g, n + "-program", "#program")
        kecil = g.evaluate("[...document.querySelectorAll('.admin input,.admin select,.admin textarea')].filter(e=>!['checkbox','radio','range','file'].includes(e.type)&&e.offsetParent&&parseFloat(getComputedStyle(e).fontSize)<16).map(e=>e.id)"); cek(kecil == [], f"{n}: semua isian minimal 16px {kecil}")
        g.locator(".pkm-tambah").click(); f = g.locator(".pkm-lembar"); f.locator("[name=judul]").fill("Teh gratis hari hujan"); f.locator("[name=detail]").fill("Es teh untuk yang datang basah kuyup."); f.locator(".pkm-pilih label").nth(1).click(); f.locator(".pkm-pilih label").nth(4).click(); f.locator("[name=kuota]").fill("20")
        cek("Teh gratis hari hujan" in f.locator(".pkm-contoh").inner_text() and "Selasa, Jumat" in f.locator(".pkm-contoh").inner_text(), f"{n}: contoh untuk member ikut berubah"); foto(g, n + "-lembar"); f.locator("[type=submit]").click(); g.wait_for_selector(".pkm-kupon >> nth=3")
        q = [a for x, a in t.log if x == "kk_perk_simpan"]; cek(len(q) == 1 and q[0]["p_hari"] == [2, 5] and q[0]["p_kuota"] == 20 and q[0]["p_id"] is None and not g.locator(".pkm-dialog").count(), f"{n}: perk baru tersimpan sekali"); cek(not g.galat, f"{n}: tanpa galat {g.galat[:1]}"); c.close()
    if ke(2):
        t = Toko(); c, g = buka(br, t); g.locator(".pkm-tambah").click(); f = g.locator(".pkm-lembar"); kirim = f.locator("[type=submit]"); kirim.click(); cek("Isi nama" in f.locator(".pkm-galat").inner_text(), "nama kosong ditolak"); f.locator("[name=judul]").fill(JAHAT); kirim.click(); cek("minimal satu hari" in f.locator(".pkm-galat").inner_text(), "tanpa hari ditolak")
        f.locator(".pkm-pilih label").first.click(); f.locator("[name=jenis][value=poin_ganda]").check(); f.locator(".pkm-pilih label").nth(2).click(); cek("dua-duanya" in f.locator(".pkm-ingat").inner_text(), "dua poin ganda di hari sama: ada peringatan"); f.locator("[name=jenis][value=kasir]").check(); cek(not f.locator(".pkm-ingat").is_visible(), "bukan poin ganda: peringatan hilang"); f.locator("[name=kuota]").fill("0"); kirim.click(); cek("angka mulai dari 1" in f.locator(".pkm-galat").inner_text(), "batas 0 ditolak"); f.locator("[name=kuota]").fill(""); f.locator("[name=mulai]").fill("2027-02-02"); f.locator("[name=sampai]").fill("2027-01-01"); kirim.click(); cek("lebih awal" in f.locator(".pkm-galat").inner_text(), "tanggal terbalik ditolak"); f.locator("[name=sampai]").fill("")
        t.putus = True; kirim.click(); f.locator(".pkm-galat", has_text="Isianmu masih ada").wait_for(timeout=20000); cek(f.locator("[name=judul]").input_value() == JAHAT and kirim.is_enabled(), "sinyal putus: isian tidak hilang, bisa dicoba lagi"); t.putus = False
        g.evaluate("()=>{const b=document.querySelector('.pkm-lembar [type=submit]');b.click();b.click()}"); g.wait_for_selector(".pkm-kupon >> nth=3"); cek(sum(x == "kk_perk_simpan" for x, _ in t.log) == 1 and not g.evaluate("window.jebol"), "ketuk dua kali tersimpan sekali; tulisan jahat tidak jalan")
        g.locator(".pkm-kupon").nth(3).click(); h = g.locator("[data-hapus]"); h.click(); cek(not any(x == "kk_perk_hapus" for x, _ in t.log), "hapus minta kepastian dulu"); h.click(); g.wait_for_timeout(600); cek(g.locator(".pkm-kupon").count() == 3, "sesudah yakin, perk terhapus")
        g.locator("#mp").fill("081200000000"); g.locator("#mf [type=submit]").click(); g.wait_for_selector("[data-perk-pakai]"); cek("habis bulan ini" in g.inner_text(".perk-kasir").lower(), "kasir melihat perk yang habis"); b = g.locator("[data-perk-pakai]"); b.click(); b.click(); g.wait_for_timeout(600); q = [a for x, a in t.log if x == "kk_perk_pakai"]; cek(len(q) == 1 and q[0]["p_perk"] == 1 and "sudah dipakai" in g.inner_text(".perk-kasir").lower(), "kasir menandai perk yang benar, sekali"); cek(not g.galat, f"tanpa galat {g.galat[:1]}"); c.close()
        t = Toko(False); c, g = buka(br, t); cek(g.locator("#pk-j-1").count() == 1 and not g.locator("#perk-papan").count(), "database belum diperbarui: isian perk lama tetap ada"); g.locator("#pk-t-1").fill("Upsize Senin"); g.locator("#prog-simpan").click(); g.wait_for_timeout(500); cek(any(x == "kk_perk_set" for x, _ in t.log), "isian lama masih bisa disimpan"); c.close()
    # Putar ulang: karavan memakai gambar bersama dan benar-benar termuat, siang dan malam
    for n, tm in (("hp", "light"), ("hp-gelap", "dark")) if ke(3) else ():
        t = Toko(); c, g = buka(br, t, tema=tm, tab="beranda"); P = g.locator(".bsl-panggung"); P.scroll_into_view_if_needed()
        muat = g.evaluate("Promise.all([...document.querySelectorAll('.bsl-panggung image')].map(e=>new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth>0);i.onerror=()=>r(false);i.src=new URL(e.getAttribute('href'),location.href)})))")
        cek(len(muat) == 3 and all(muat) and "karavan.svg" in P.inner_html() and lebih(g) <= 0, f"{n}: karavan, tali lampu, dan kucing termuat {muat}")
        for m, w2 in ((20, "sore"), (300, "malam")):
            g.evaluate("m=>{const e=document.getElementById('bsl-geser');e.value=m;e.dispatchEvent(new Event('input'))}", m); g.wait_for_timeout(200); foto(g, f"{n}-putar-{w2}", "section:has(>#bsl-putar)")
        cek(not g.galat, f"{n}: tanpa galat {g.galat[:1]}"); c.close()
    # Kode 2 langkah benar tapi ringkasan lambat: kotak kode harus langsung diganti, bukan terlihat seperti kodenya ditolak
    if ke(4):
        t = Toko(); t.mfa = False; c, g = buka(br, t, tab="beranda"); g.locator("#mfa-kode").fill("123456"); g.locator("#mfa-kirim").click()
        for _ in range(60):
            if t.tahan: break
            g.wait_for_timeout(100)
        g.wait_for_timeout(300); cek(bool(t.tahan) and not g.locator("#mfa-kode").count() and "kode benar" in g.inner_text("#app").lower(), "kode benar, sinyal lambat: kotak kode langsung diganti kabar"); foto(g, "kode-benar")
        lepas(t); g.wait_for_selector("#bsl-putar", timeout=15000); cek("kode benar" not in g.inner_text("#app").lower() and not g.galat, f"ringkasan datang: Beranda terbuka {g.galat[:1]}"); c.close()
    # Bonus posting: hasilnya terbaca (dulu nama satu huruf per baris) dan kuota habis tidak mengaku memberi hadiah
    if ke(5):
        t = Toko(); c, g = buka(br, t, tab="posting"); g.locator("#pp").fill("081200000000"); g.locator("#pf2 [type=submit]").click(); g.wait_for_selector("[data-pc]")
        g.locator("#pl").fill("https://instagram.com/p/uji"); g.locator("[data-pc=esteh]").click(); g.wait_for_selector(".voucher.hasil code"); k = g.locator(".voucher.hasil b").first.bounding_box(); cek(k["width"] > 150 and k["height"] < 60, f"bonus terbit: nama terbaca {k}")
        g.locator("#pl").fill("https://instagram.com/p/uji2"); g.locator("[data-pc=tarik]").click(); g.locator(".voucher.hasil", has_text="tanpa hadiah").wait_for(); cek("muncul di tab Tarik" not in g.inner_text("#app") and not g.galat, "kuota habis: tidak mengaku memberi tarikan"); c.close()
    # Hadiah Ajak Teman: diisi pemilik, nama asing diperingatkan, bisa dikembalikan; halaman daftar teman memakai nama yang sama
    if ke(6):
        for n, l, h, tm in (("hp-gelap", 390, 844, "dark"), ("hp-320", 320, 640, "light")):
            t = Toko(); c, g = buka(br, t, l, h, tm); K = g.locator("#ajak-atur"); simpan = lambda: [a for x, a in t.log if x == "kk_ajak_hadiah_simpan"]
            cek("1 minuman SIZE M" in K.inner_text() and not g.locator("#aj-lama").count() and lebih(g) <= 0, f"{n}: hadiah yang berlaku dan cara Kasir membacanya tampil"); foto(g, n + "-ajak", "#ajak-atur")
            g.locator("#aj-pengajak").fill("ab"); g.locator("#aj-simpan").click(); g.wait_for_timeout(200); cek(not simpan(), f"{n}: nama terlalu pendek tidak terkirim"); g.locator("#aj-pengajak").fill("Es teh gratis")
            g.locator("#aj-teman").fill("Gantungan kunci"); pesan = []; g.once("dialog", lambda d: (pesan.append(d.message), d.dismiss())); g.locator("#aj-simpan").click(); g.wait_for_timeout(500)
            cek(len(pesan) == 1 and "apa pun" in pesan[0] and len(simpan()) == 1 and t.aj["teman"] == "Es teh gratis" and g.locator("#aj-teman").input_value() == "Gantungan kunci", f"{n}: nama asing diperingatkan, batal = tidak tersimpan, isian tetap ada")
            g.once("dialog", lambda d: d.accept()); g.locator("#aj-simpan").click(); g.locator("#aj-lama").wait_for(); cek(t.aj["teman"] == "Gantungan kunci" and simpan()[-1]["p_yakin"] is True and "barang pertama" in K.inner_text() and lebih(g) <= 0, f"{n}: tersimpan sesudah yakin"); g.wait_for_timeout(4500); foto(g, n + "-ajak-sesudah", "#ajak-atur")
            g.locator("#aj-lama").click(); g.wait_for_timeout(700); cek((t.aj["teman"], t.aj["pengajak"]) == ("Es teh gratis", "Struk Kenangan (photo receipt) gratis") and not g.galat, f"{n}: kembali ke yang sebelumnya {g.galat[:1]}"); c.close()
        t = Toko(False); c, g = buka(br, t); cek(not g.locator("#ajak-atur").count() and not g.galat, "database belum dipasang: kartunya tidak tampil"); c.close()
        for baru, teman, mau, jangan in ((True, "Roti beef gratis", ["Roti beef gratis", "5 cap gratis"], "es teh"), (True, "Mochi <b>hijau</b>", ["Mochi <b>hijau</b>", "Rp25.000"], "es teh"), (True, "", ["5 cap gratis", "Rp25.000"], "es teh"), (False, "", ["es teh gratis", "Rp20.000"], "Rp25.000")):
            t = Toko(baru); t.aj["teman"] = teman; c = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, reduced_motion="reduce", service_workers="block"); g = c.new_page(); c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((U, "data:", "blob:")) else t.jawab(r) if ".supabase.co" in r.request.url else r.abort())
            g.goto(f"{U}/kolam/?ref=RINA-7KQ"); p2 = g.locator("p", has_text="Kamu diajak teman"); p2.wait_for(timeout=15000); x = p2.inner_text(); cek(all(m in x for m in mau) and jangan not in x and lebih(g) <= 0, f"halaman daftar teman: {x!r}"); foto(g, "daftar-" + (teman[:5].strip() or ("kosong" if baru else "lama"))); c.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {gagal}"); sys.exit(bool(gagal))
