# Uji halaman Catatan pemilik (kolam/admin/catatan.js) di Admin asli. Server dijawab tiruan yang mengingat perubahan; isi catatan karangan.
# Dari akar repo: python _uji/uji_catatan.py [folder gambar]. BAGIAN=1,2,3 menjalankan bagian itu saja (bisa bersamaan)
import functools, http.server, json, os, pathlib, re, sys, threading, time, base64
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
GB = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
w = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=w.serve_forever, daemon=True).start()
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
UID = "00000000-0000-4000-8000-000000000009"; KINI = int(time.time())
TOKEN = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": UID, "role": "authenticated", "aud": "authenticated", "aal": "aal2", "exp": KINI + 86400}) + ".tiruan"
USER = {"id": UID, "aud": "authenticated", "role": "authenticated", "email": "pemilik@uji.id", "phone": "", "app_metadata": {}, "user_metadata": {}, "factors": []}
SESI = {"access_token": TOKEN, "refresh_token": "r", "token_type": "bearer", "expires_in": 86400, "expires_at": KINI + 86400, "user": USER}
JAHAT = '<img src=x onerror="window.jebol=1"> & "kutip"'
def lalu(h): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(KINI - h * 86400))
def isi_awal():
    L = [("giliran", "Pilih warna payung karavan: hijau tua atau marun", "dari chat", 1), ("giliran", "Lihat gambar menu hujan", "", 0), ("giliran", "Coba lagu baru di pengeras karavan", "", 2),
         ("todo", "Cari kursi lipat yang kuat", "", 1), ("todo", "Foto ulang papan nama waktu senja", "", 1), ("todo", "Rapikan rak gelas belakang", "", 3),
         ("ide", "Kartu pos kucing untuk tamu dari jauh", "", 4), ("ide", "Malam lampion, tamu menulis harapan", "", 5), ("ide", "Gantungan kunci bentuk ketel", "", 9)]
    return [{"id": i + 1, "jenis": j, "teks": t, "asal": a, "dibuat": lalu(h), "selesai": None, "dibuang": None} for i, (j, t, a, h) in enumerate(L)] + \
           [{"id": 20 + i, "jenis": "todo", "teks": t, "asal": "", "dibuat": lalu(9), "selesai": lalu(i + 1), "dibuang": None} for i, t in enumerate(["Ganti lampu depan", "Pilih stiker cup"])]
class Toko:
    def __init__(s, data=None, peran="pemilik"): s.d = isi_awal() if data is None else data; s.peran = peran; s.putus = False; s.pasang = True; s.log = []; s.orang = None; s.lain = {}; s.tahan = False; s.tertahan = []
    def rpc(s, n, a):
        if n == "kk_admin_summary": return {"role": s.peran, "mfa": True, "kode": True, "receipts_today": 0, "claimed_today": 0, "members": 0, "members_today": 0, "nota_manual": False}
        if n == "kk_peran_saya": return {"role": s.peran, "modules": ["kolam", "booth", "kasir", "cek", "mahjong"]}
        if not n.startswith("kk_todo_"): return None
        s.log.append((n, a)); x = next((y for y in s.d if y["id"] == a.get("p_id")), None)
        if n == "kk_todo_orang": return s.orang or {"orang": [], "pelihat": None}
        if a.get("p_siapa"): return s.lain[a["p_siapa"]]
        if n == "kk_todo_daftar": return [y for y in s.d if bool(y["dibuang"]) == a["p_dibuang"] and not y["selesai"]] + [y for y in s.d if bool(y["dibuang"]) == a["p_dibuang"] and y["selesai"]]
        if n == "kk_todo_simpan":
            if x: x.update(jenis=a["p_jenis"], teks=a["p_teks"], tanggal=a["p_tanggal"], jam=a["p_jam"] and a["p_jam"] + ":00"); return x["id"]
            k = next((y for y in s.d if y["jenis"] == a["p_jenis"] and y["teks"].lower() == a["p_teks"].lower() and not y["selesai"] and not y["dibuang"]), None)
            if k: return k["id"]
            s.d.append({"id": 100 + len(s.d), "jenis": a["p_jenis"], "teks": a["p_teks"], "asal": "", "dibuat": lalu(0), "selesai": None, "dibuang": None}); return s.d[-1]["id"]
        if n == "kk_todo_tandai":
            k = {"selesai": "selesai", "buka": "selesai", "buang": "dibuang", "kembalikan": "dibuang"}[a["p_aksi"]]; x[k] = lalu(0) if a["p_aksi"] in ("selesai", "buang") else None; return None
        if n == "kk_todo_urut": s.d.sort(key=lambda y: a["p_id"].index(y["id"]) if y["id"] in a["p_id"] else -1); return None
    def lepas(s): s.tahan = False; L, s.tertahan = s.tertahan, []; [s.jawab(r) for r in L]; return len(L)
    def jawab(s, r):
        u = r.request.url; h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=h)
        m = re.search(r"/rpc/(\w+)", u)
        if m and m[1].startswith("kk_todo_"):
            if s.putus: return r.abort()
            if s.tahan and "p_siapa" in (r.request.post_data or ""): s.tertahan.append(r); return   # sinyal lambat: dijawab belakangan lewat lepas()
            if not s.pasang: return r.fulfill(status=404, headers=h, content_type="application/json", body='{"code":"PGRST202","message":"Could not find the function"}')
        b = s.rpc(m[1], json.loads(r.request.post_data or "{}")) if m else USER if "/auth/v1/user" in u else SESI if "/auth/v1/token" in u else []
        r.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(b))
gagal = []
BON = '#app a[href="#catatan"]'  # pintu Bon masuk di Beranda: baris "Perlu kamu", kartu, atau satu baris saat kosong
ke = lambda n: str(n) in os.environ.get("BAGIAN", "1,2,3,4,5,6,7").split(",")
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
def buka(br, t, lebar=390, tinggi=844, tema="light", hash="#catatan", gerak="reduce", tunggu="#ctt-isi", skala=None):
    c = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, reduced_motion=gerak, service_workers="block", device_scale_factor=2 if GB else 1)
    c.add_init_script("localStorage.setItem('kolamkoi-admin-auth'," + json.dumps(json.dumps(SESI)) + ")"); c.route("**/*supabase.co/**", t.jawab)
    g = c.new_page(); g.galat = []; g.on("pageerror", lambda e: g.galat.append(str(e)[:200])); g.goto(f"http://127.0.0.1:{w.server_port}/kolam/admin/{hash}")
    if skala: g.add_style_tag(content=f".ctt{{font-size:{17*skala}px}}.ctt-teks,.besar .ctt-teks,.ctt-baris p{{font-size:{18*skala}px!important}}")
    if tunggu: g.wait_for_selector(tunggu, timeout=15000)
    g.wait_for_timeout(250); return c, g
lebih = lambda g: g.evaluate("document.documentElement.scrollWidth-innerWidth")
kabar = lambda g: g.locator("#ctt-kabar").inner_text()
def foto(g, n):
    if GB: GB.mkdir(parents=True, exist_ok=True); g.evaluate("document.fonts.ready"); g.wait_for_timeout(300); g.screenshot(path=str(GB / f"{n}.png"))
def penuh(g, n):
    if not GB: return
    v = g.viewport_size; g.set_viewport_size({"width": v["width"], "height": max(v["height"], g.evaluate("document.documentElement.scrollHeight"))}); foto(g, n); g.set_viewport_size(v)
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    # 1. pemakaian biasa
    if ke(1):
        t = Toko(); c, g = buka(br, t)
        cek(g.locator(".ctt-bon").count() == 3 and "3 menunggu kamu" in g.inner_text("#ctt-jumlah") and not g.locator("#tabs").is_visible(), "tiga bon tergantung, bilah bawah admin tidak menutupi kotak tulis")
        penuh(g, "terang-nanti")
        kecil = g.evaluate("[...document.querySelectorAll('.ctt button:not(.ctt-tautan),.ctt a,.ctt-tulis button,.ctt-tulis input')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<44||r.width<44)}).map(e=>e.className+e.textContent)")
        cek(not kecil, f"semua tombol minimal 44 px {kecil[:3]}")
        g.locator("[data-ctt-beres='2']").dblclick(); g.wait_for_timeout(400)
        cek(sum(n == "kk_todo_tandai" for n, _ in t.log) == 1 and t.d[1]["selesai"] and g.locator(".ctt-bon").count() == 2, "Beres diketuk dua kali: tersimpan sekali, bon turun")
        foto(g, "kabar-urungkan")
        g.locator("#ctt-kabar button").click(); g.wait_for_timeout(500); cek(not t.d[1]["selesai"] and g.locator(".ctt-bon").count() == 3, "Urungkan mengembalikan bon")
        g.locator("[data-ctt-buku=ide]").click(); penuh(g, "terang-ide"); g.locator("[data-ctt-jadi='7']").click(); g.wait_for_timeout(300)
        cek(t.d[6]["jenis"] == "todo" and "Nanti 4" in g.inner_text(".ctt-pembatas"), "ide jadi to-do satu ketukan"); g.locator("#ctt-kabar button").click(); g.wait_for_timeout(300); cek(t.d[6]["jenis"] == "ide", "pindah ide bisa diurungkan")
        g.locator("[data-ctt-tulis=ide]").click(); g.fill("#ctt-teks", JAHAT); g.keyboard.press("Enter"); g.wait_for_timeout(500)
        cek(t.d[-1]["teks"] == JAHAT and g.input_value("#ctt-teks") == "" and JAHAT in g.inner_text(".ctt-hal") and not g.evaluate("window.jebol"), "tulis cepat tersimpan; kode jahat tampil sebagai tulisan")
        g.fill("#ctt-teks", "gantungan kunci bentuk ketel"); g.keyboard.press("Enter"); g.wait_for_timeout(500); cek("sudah ada" in kabar(g) and sum("ketel" in x["teks"] for x in t.d) == 1, "tulisan yang sama tidak jadi kembar")
        g.locator("[data-ctt-buku=todo]").click(); g.locator("[data-ctt-ubah='6']").click(); foto(g, "lembar-ubah")
        g.fill("#ctt-ubah", "  "); g.locator("[data-l=simpan]").click(); cek("masih kosong" in g.inner_text(".ctt-salah"), "catatan tidak bisa disimpan kosong")
        g.fill("#ctt-ubah", "Rapikan rak gelas"); g.locator("[data-l=simpan]").click(); g.wait_for_timeout(300); cek(t.d[5]["teks"] == "Rapikan rak gelas", "ubah tulisan")
        g.locator("[data-ctt-ubah='6']").click(); g.locator("[data-l=atas]").click(); g.wait_for_timeout(300); cek(g.locator(".ctt-baris li").first.get_attribute("data-ctt") == "6" and t.log[-1][1]["p_id"][0] == 6, "taruh paling atas")
        g.locator("[data-ctt-ubah='6']").click(); g.locator("[data-l=giliran]").click(); g.wait_for_timeout(300); cek(g.locator(".ctt-bon").count() == 4, "catatan naik ke rel bon")
        g.locator(".ctt-bon [data-ctt-ubah='6']").click(); g.locator("[data-l=buang]").click(); g.wait_for_timeout(300)
        g.locator("[data-ctt-buku=beres]").click(); penuh(g, "terang-beres"); g.locator("[data-ctt-sampah]").click(); g.wait_for_timeout(300); cek("Rapikan rak gelas" in g.inner_text(".ctt-hal"), "yang dibuang bisa dilihat")
        g.locator("[data-ctt-kembali]").click(); g.wait_for_timeout(500); cek(g.locator(".ctt-bon").count() == 4, "yang dibuang bisa dikembalikan")
        g.locator("[data-ctt-buka='20']").click(); g.wait_for_timeout(400); cek(not next(x for x in t.d if x["id"] == 20)["selesai"], "yang beres bisa dibuka lagi")
    # 2. sinyal putus, ketikan, kembali
    if ke(1):
        t.putus = True; g.fill("#ctt-teks", "Beli lakban bening"); g.keyboard.press("Enter"); g.wait_for_timeout(500); cek(g.input_value("#ctt-teks") == "Beli lakban bening" and "masih di kotak" in kabar(g), "sinyal putus saat mencatat: tulisan tidak hilang")
        n = g.locator(".ctt-bon").count(); g.locator("[data-ctt-beres='1']").click(); g.wait_for_timeout(500); cek(g.locator(".ctt-bon").count() == n and "Belum tersimpan" in kabar(g), "sinyal putus saat Beres: bon kembali tergantung"); foto(g, "sinyal-putus")
        g.locator(".ctt-bon [data-ctt-ubah='6']").click(); g.locator("[data-l=buang]").click(); g.wait_for_timeout(500); cek(g.locator(".ctt-bon").count() == n, "sinyal putus saat Buang: catatan tidak hilang")
        g.reload(); g.wait_for_selector("[data-ctt-ulang]"); cek(g.input_value("#ctt-teks") == "Beli lakban bening", "dimuat ulang tanpa sinyal: tulisan masih ada"); penuh(g, "belum-terbuka")
        t.putus = False; g.locator("[data-ctt-ulang]").click(); g.wait_for_timeout(500); cek(g.locator(".ctt-bon").count() == n, "sinyal kembali: Buka lagi menampilkan catatan")
        t.d.append({**t.d[1], "id": 77, "teks": "Titipan baru dari chat"}); g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(400); cek("Titipan baru" in g.inner_text(".ctt-rak"), "kembali dari chat: titipan baru langsung muncul")
        g.locator("#ctt-pulang").click(); g.wait_for_selector(BON); cek("5" in g.inner_text(BON) and "bon masuk" in g.inner_text(BON).lower(), "kartu ringkas di Beranda sesuai"); cek(g.locator("#tabs").is_visible(), "bilah bawah admin kembali di Beranda"); foto(g, "beranda-kartu")
        g.locator(BON).click(); g.wait_for_selector("#ctt-isi"); g.go_back(); g.wait_for_selector(BON); cek(True, "tombol kembali HP: pulang ke Beranda"); cek(not g.galat, f"tanpa galat {g.galat[:2]}"); c.close()
    # 3. siapa yang boleh, dan server belum dipasang
    if ke(3):
        for peran in ("admin", "kasir"):
            t = Toko(peran=peran); c, g = buka(br, t, tunggu=".kepala"); cek(not t.log and not g.locator(".ctt," + BON).count(), f"{peran}: tidak ada halaman, kartu, atau permintaan catatan"); c.close()
        t = Toko(); t.pasang = False; c, g = buka(br, t, hash="#beranda", tunggu=".kepala"); g.wait_for_timeout(500); cek(not g.locator(BON).count() and not g.galat, "database belum dipasang: Beranda tetap utuh tanpa kartu"); c.close()
    # 4. bentuk layar
    if ke(4):
        PANJANG = [{**x, "teks": ("Kalimat sangat panjang untuk menguji baris " * 12)[:500] if x["id"] in (1, 4, 7) else "Katayangsangatpanjangtanpaspasisamasekaliuntukmengujilebarlayar" if x["id"] in (2, 5) else x["teks"]} for x in isi_awal()] + [{**isi_awal()[0], "id": 40 + i, "teks": f"Bon tambahan {i}"} for i in range(6)]
        for n, l, h, tm, d, sk in (("gelap-ide", 390, 844, "dark", None, None), ("kecil-320", 320, 568, "light", None, None), ("panjang", 390, 844, "light", PANJANG, None), ("panjang-320", 320, 568, "dark", PANJANG, None), ("huruf-besar", 390, 844, "light", None, 1.5), ("kosong", 390, 844, "light", [], None), ("rebah", 844, 390, "light", None, None), ("tablet", 820, 1180, "light", None, None), ("laptop", 1440, 900, "light", None, None), ("laptop-gelap", 1440, 900, "dark", None, None)):
            t = Toko(d); c, g = buka(br, t, l, h, tm, skala=sk)
            if n == "gelap-ide": g.locator("[data-ctt-buku=ide]").click()
            lebar = [lebih(g)]
            for b in ("todo", "ide", "beres"): g.locator(f"[data-ctt-buku={b}]").click(); lebar.append(lebih(g))
            g.locator("[data-ctt-buku=ide]" if n == "gelap-ide" else "[data-ctt-buku=todo]").click(); g.evaluate("scrollTo(0,0)")
            cek(max(lebar) <= 0 and not g.galat, f"{n} {l}x{h}: tidak melebar {lebar}")
            if n == "panjang": cek(g.locator(".ctt-bon").count() == 5 and g.locator("[data-ctt-semua]").count() == 1, "bon banyak: lima dulu, sisanya satu ketukan")
            (foto if l > 700 else penuh)(g, n); c.close()
    # 5. tanggal dan kalender
    if ke(5):
        from urllib.parse import unquote
        wita = lambda h: time.strftime("%Y-%m-%d", time.gmtime(time.time() + 8 * 3600 + h * 86400))  # saat dipakai, bukan saat mulai: uji bisa melewati tengah malam
        t = Toko(); c, g = buka(br, t); g.locator("[data-ctt-ubah='1']").click(); cek(not g.locator(".ctt-kal").is_visible() and g.locator("#ctt-jam").is_disabled(), "tanpa tanggal: tombol kalender belum muncul")
        g.fill("#ctt-tanggal", "2027-01-05"); g.fill("#ctt-jam", "10:30"); u = unquote(g.get_attribute("[data-kal=google]", "href")); f = unquote(g.get_attribute("[data-kal=hp]", "href"))
        cek("dates=20270105T023000Z/20270105T033000Z" in u and "Pilih warna payung karavan" in u, "Google: jam Samarinda benar"); cek("DTSTART:20270105T023000Z" in f and "TRIGGER:-PT30M" in f and "UID:bon-1@" in f, "Kalender HP: jam dan pengingat benar"); foto(g, "lembar-kalender")
        c.route("https://calendar.google.com/**", lambda r: r.fulfill(body="ok"))
        with c.expect_page() as baru: g.locator("[data-kal=google]").click()
        g.wait_for_timeout(500); cek(baru.value.url.startswith("https://calendar.google.com/") and t.d[0]["tanggal"] == "2027-01-05" and "10.30" in g.inner_text(".ctt-bon .ctt-tgl"), "Google terbuka, tanggalnya tersimpan dan tampil di bon")
        g.locator("[data-ctt-ubah='1']").click()
        # Isinya diperiksa tanpa mengunduh: Playwright 1.49 di CI mati bila halaman ditutup sesudah ada unduhan, juga di halaman kosong.
        g.evaluate("document.addEventListener('click',e=>{const a=e.target.closest('[data-kal=hp]');if(a){window.unduh=[a.download,a.href,e.defaultPrevented];e.preventDefault()}})")
        g.locator("[data-kal=hp]").click(); nama, isi, dicegah = g.evaluate("window.unduh")
        cek(nama == "bon-masuk.ics" and not dicegah and unquote(isi).startswith("data:text/calendar;charset=utf-8,BEGIN:VCALENDAR\r\n"), "Kalender HP: berkasnya sah")
        g.wait_for_timeout(200); g.locator("[data-ctt-ubah='1']").click(); g.locator("[data-l=todo]").click(); g.wait_for_timeout(500); cek(t.d[0]["jenis"] == "todo" and t.d[0]["tanggal"] == "2027-01-05", "pindah halaman tidak menghapus tanggal")
        g.locator("[data-ctt-ubah='1']").click(); g.fill("#ctt-tanggal", ""); g.locator("[data-l=simpan]").click(); g.wait_for_timeout(500); cek(t.d[0]["tanggal"] is None and t.d[0]["jam"] is None, "tanggal bisa dihapus"); g.locator("#ctt-kabar button").click(); g.wait_for_timeout(500); cek(t.d[0]["tanggal"] == "2027-01-05", "hapus tanggal bisa diurungkan"); cek(not g.galat, f"kalender tanpa galat {g.galat[:2]}"); c.close()
        for n, l, tm in (("tanggal", 390, "light"), ("tanggal-gelap", 390, "dark"), ("tanggal-320", 320, "light")):
            d = isi_awal(); [d[i].update(tanggal=wita(h), jam=j) for i, h, j in ((0, 0, "16:00:00"), (1, 1, None), (2, -2, None), (3, 5, "09:00:00"), (4, 0, None), (6, 40, None))]
            t = Toko(d); c, g = buka(br, t, l, 844, tm); s = g.inner_text(".ctt-rak"); cek("Hari ini, 16.00" in s and "Besok" in s and "Lewat, " in s and lebih(g) <= 0, f"{n}: hari ini, besok, lewat terbaca"); penuh(g, n)
            g.locator("[data-ctt-ubah='1']").click(); cek(g.evaluate("(d=>d.scrollWidth-d.clientWidth)(document.querySelector('.ctt-lembar'))") <= 0, f"{n}: lembar tidak melebar"); foto(g, n + "-lembar"); c.close()
    # 7. daftar terpisah per orang
    if ke(7):
        LAIN = [{**x, "id": x["id"] + 500, "teks": "Lain: " + x["teks"], "selesai": x["selesai"]} for x in isi_awal() if x["id"] != 2]
        def berdua(): t = Toko(); t.orang = {"orang": [{"id": "b", "nama": "Orang Kedua", "saya": False, "menunggu": 2}, {"id": "a", "nama": "Orang Pertama", "saya": True, "menunggu": 3}], "pelihat": None}; t.lain = {"b": LAIN}; return t
        for n, l, h, tm in (("orang", 390, 844, "light"), ("orang-gelap", 390, 844, "dark"), ("orang-320", 320, 568, "light"), ("orang-laptop", 1440, 900, "light")):
            t = berdua(); c, g = buka(br, t, l, h, tm); cek("Punyaku" in g.locator("[data-ctt-orang]").first.inner_text() and "Lain:" not in g.inner_text("#ctt"), f"{n}: punya sendiri terbuka lebih dulu"); (foto if l > 700 else penuh)(g, n + "-saya")
            g.locator("[data-ctt-orang=b]").click(); g.wait_for_timeout(400); kosong = "#ctt-isi [data-ctt-beres],#ctt-isi [data-ctt-buka],#ctt-isi [data-ctt-ubah],#ctt-isi [data-ctt-jadi],#ctt-isi [data-ctt-sampah]"; sisa = 0
            for b in ("ide", "beres", "todo"): g.locator(f"[data-ctt-buku={b}]").click(); sisa += g.locator(kosong).count()
            cek("2 menunggu Orang" in g.inner_text("#ctt-jumlah") and "Lain: Pilih" in g.inner_text(".ctt-rak") and sisa == 0 and not g.locator("#ctt-form").is_visible() and lebih(g) <= 0, f"{n}: punya orang lain hanya bisa dibaca, tidak melebar"); (foto if l > 700 else penuh)(g, n + "-lain")
            if n == "orang":
                g.locator("#ctt-pulang").click(); g.wait_for_selector(BON); cek("Lain:" not in g.inner_text(BON), "kartu Beranda tetap punya sendiri sesudah melihat punya orang lain")
                g.locator(BON).click(); g.wait_for_selector("#ctt-isi .ctt-bon"); cek("Lain:" not in g.inner_text("#ctt") and g.locator("#ctt-form").is_visible(), "dibuka lagi: kembali ke punya sendiri")
                cek(not [x for x in t.log if x[0] in ("kk_todo_simpan", "kk_todo_tandai", "kk_todo_urut")], "melihat tidak pernah menulis apa pun")
            cek(not g.galat, f"{n}: tanpa galat {g.galat[:1]}"); c.close()
        t = berdua(); t.tahan = True; c, g = buka(br, t); g.locator("[data-ctt-orang=b]").click(); g.wait_for_timeout(150); cek("Mengambil buku Orang" in g.inner_text("#ctt-isi"), "sinyal lambat: ada tanda sedang mengambil")
        g.locator("[data-ctt-orang=a]").click(); g.wait_for_timeout(200); n = t.lepas(); g.wait_for_timeout(500); cek(n == 1 and "Lain:" not in g.inner_text("#ctt") and g.locator(".ctt-bon").count() == 3, "pindah balik sebelum jawaban datang: daftar tidak tertukar"); c.close()
        t = berdua(); c, g = buka(br, t); t.putus = True; g.locator("[data-ctt-orang=b]").click(); g.wait_for_timeout(500); cek("belum terbuka" in g.inner_text("#ctt-isi") and "Pilih warna" not in g.inner_text("#ctt-isi"), "sinyal putus: tidak memperlihatkan daftar yang salah"); t.putus = False; g.locator("[data-ctt-ulang]").click(); g.wait_for_timeout(400); cek("Lain: Pilih" in g.inner_text(".ctt-rak"), "Buka lagi menampilkan daftarnya"); c.close()
        t = Toko(); t.orang = {"orang": [], "pelihat": "Orang Pertama"}; c, g = buka(br, t); cek("Orang juga bisa membaca daftar ini." in g.inner_text("#ctt-siapa") and not g.locator("[data-ctt-orang]").count(), "akun lain: tanpa pemilih, dan diberi tahu siapa yang bisa membaca"); penuh(g, "orang-istri"); c.close()
    # 6. dengan gerak
    if ke(6):
        t = Toko(); c, g = buka(br, t, gerak="no-preference"); g.locator("[data-ctt-beres='1']").click(); g.wait_for_timeout(700); cek(t.d[0]["selesai"] and g.locator(".ctt-bon").count() == 2, "dengan animasi: bon jatuh lalu tersimpan"); c.close()
    br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}"); raise SystemExit(bool(gagal))
