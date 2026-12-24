# Uji layar Warna Kedai online: 3 HP, halaman asli, aturan server asli di PGlite. Tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_warna_kedai_online.py [folder gambar] [1..5 | 6 = server lama | rekam]     (perlu playwright, Edge, dan PGlite di _uji/node_modules)
import json, os, pathlib, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
REKAM = "rekam" in sys.argv[2:]
PORT = 8828
web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
srv = subprocess.Popen(["node", str(AKAR / "_uji" / "warna_kedai_rpc.mjs")], env={**os.environ, **({"SERVER_LAMA": "1"} if "6" in sys.argv[2:] else {})}, stdout=subprocess.PIPE, encoding="utf8")
gagal = []


def cek(ok, pesan):
    print(("ok   " if ok else "GAGAL ") + pesan, flush=True)
    if not ok: gagal.append(pesan)


try:
    info = json.loads(srv.stdout.readline())

    def kirim(jalur, isi="", siapa=""):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{info['port']}{jalur}", isi.encode(), {"x-uji": siapa}, method="POST")) as r: return r.status, r.read().decode()
        except urllib.error.HTTPError as e: return e.code, e.read().decode()

    def sql(q):
        st, b = kirim("/sql", q); assert st == 200, b
        return json.loads(b)

    def buka(br, i, lebar, tinggi, tema, alamat="", tamu=False, mode="", baru=False, **lain):
        ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain)
        uid = info["id"][i]
        sesi = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000,
                "user": {"id": uid, "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
        ctx.add_init_script("localStorage.setItem('wk-tutor','1');" + ("" if baru else "localStorage.getItem('wk-atur')||localStorage.setItem('wk-atur','{\"mode\":\"lengkap\"}');") + ("" if tamu else f"localStorage.setItem('kolamkoi-auth', {json.dumps(json.dumps(sesi))})"))
        ctx.mode = mode

        def jawab(r):
            m = re.search(r"/rest/v1/rpc/(\w+)", r.request.url); kepala = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
            if ctx.mode == "putus" and m: return r.abort()
            if not m or not m[1].startswith("wk_") or r.request.method == "OPTIONS": return r.fulfill(status=200, content_type="application/json", body="[]", headers=kepala)
            if ctx.mode == "belum": return r.fulfill(status=404, content_type="application/json", body='{"code":"PGRST202","message":"Could not find the function"}', headers=kepala)
            st, b = kirim("/rpc/" + m[1], r.request.post_data or "{}", uid)
            r.fulfill(status=st, content_type="application/json", body=b, headers=kepala)
        ctx.route("**/*supabase.co/**", jawab)
        pg = ctx.new_page(); pg.galat = []
        pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
        pg.goto(f"http://127.0.0.1:{PORT}/kolam/warna-kedai/{alamat}"); pg.wait_for_selector("h1"); pg.wait_for_selector(".gm-lobi, .wk-meja")
        return pg

    def rapi(pg, nama):
        u = pg.evaluate("""()=>({lebar:document.documentElement.scrollWidth-innerWidth,
          tombol:[...document.querySelectorAll('#app button,#app a')].filter(b=>b.getClientRects().length&&!b.closest('.wk-tangan')).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
          teks:[...document.querySelectorAll('#app *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,40)),
          suntik:document.querySelectorAll('.wk-kursi b b,.wk-kursi-ruang b b,.wk-pangkat b b').length})""")
        cek(u["lebar"] <= 0 and not u["tombol"] and not u["teks"] and not u["suntik"], f"{nama}: tidak melebar, tombol >= 44, teks >= 14, nama tidak jadi HTML {u if u['lebar'] > 0 or u['tombol'] or u['teks'] else ''}")
        if GAMBAR and not REKAM: GAMBAR.mkdir(parents=True, exist_ok=True); pg.evaluate("document.querySelector('#wk-mainan')?.scrollIntoView({block:'start',behavior:'instant'})"); pg.screenshot(path=str(GAMBAR / f"{nama}.png"))

    def giliranku(pg): return pg.evaluate("()=>{const u=document.querySelector('.wk-utama'),h=document.querySelector('#wk-hasil');if(!u||!h||!h.hidden||document.querySelector('dialog[open]'))return false;return !document.querySelector('[data-aksi=petunjuk]').disabled}")
    def usai(pg): return pg.locator("#wk-hasil").is_visible()

    def sampai(pg, js, detik=9):  # CSP halaman menolak wait_for_function
        t = time.time()
        while not pg.evaluate(js):
            assert time.time() - t < detik, "tidak tercapai: " + js
            pg.wait_for_timeout(80)

    def dialog(pg):  # isi pilihan Traktir, Tukar Meja, atau Racikan Koki lewat ketukan
        d = pg.locator("dialog.wk-dialog[open]")
        if d.count(): d.locator(".wk-orang button, .wk-pilihrasa").first.click(force=True, timeout=2000)

    def jalan(pg, bel=True):  # satu giliran lewat ketukan sungguhan: Petunjuk memilihkan, lalu Keluarkan atau Ambil
        pg.dispatch_event("[data-aksi=petunjuk]", "click")
        if pg.locator(".wk-naik").count():
            if bel and pg.locator("#wk-bel.wk-panggil").count(): pg.dispatch_event("#wk-bel", "click"); pg.wait_for_timeout(120)
            pg.click("[data-aksi=keluarkan]", force=True); pg.wait_for_timeout(60); dialog(pg)
        else: pg.click("[data-aksi=ambil]", force=True)

    def mainkan(hp, detik, henti=lambda: False):
        t = time.time()
        while time.time() - t < detik and not all(usai(p) for p in hp) and not henti():
            for p in hp:
                try:
                    if giliranku(p): jalan(p)
                except Exception as e: print("  lewati:", str(e).split("\n")[0][:90], flush=True)
            hp[0].wait_for_timeout(60)

    def k(t):  # m merah, h matcha, k jahe, b telang; angka, t Traktir, e Es, k Tukar; R Racikan; ' = set kedua
        hasil = []
        for x in t.split():
            set_ = 1 if x.endswith("'") else 0
            if x[0] == "R": hasil.append(120 + set_); continue
            r = "mhkb".index(x[0]); hasil.append(72 + r * 12 + "tek".index(x[1]) * 4 + set_ if x[1] in "tek" else r * 18 + (int(x[1]) - 1) * 2 + set_)
        return hasil

    DEK = [c for c in range(124) if c < 72 or c > 119 or c % 4 < 2]

    def susun(tangan, giliran=0, atas="m1", tumpukan="", tumpah=0):  # tangan per kursi, sisanya di tumpukan
        letak = [-1] * 128; a = k(atas)[0]; akhir = k(tumpukan)
        for c in DEK: letak[c] = 4
        letak[a] = 5
        for p, kk in enumerate(tangan):
            for c in kk: letak[c] = p
        tum = [c for c in DEK if letak[c] == 4 and c not in akhir] + akhir; arr = lambda x: "'{" + ",".join(map(str, x)) + "}'"
        sql(f"update wk_hands set letak={arr(letak)}, tumpukan={arr(tum)}, atas={a}, rasa=wk__r({a}), giliran={giliran}, tumpah={tumpah}, diambil=null, siap=false, lupa=null, tegur=null, jendela=null, tenggang=null, tamat=false, pemenang=null, catatan='[]', no=no+20, putar=putar+1, batas=now()+interval '30 seconds'")
        sql("update wk_rooms set versi=versi+1, status='main'"); sql("update wk_seats set diam=0")

    def pilih(pg, t):
        for c in k(t): pg.locator(f'.wk-kartu[data-c="{c}"]').dispatch_event("click")

    def buat(hp0, n):
        hp0.wait_for_timeout(300); hp0.click("#wk-online [data-ruang=pilih]"); hp0.click(f"[data-ruang=buat][data-n='{n}']"); hp0.wait_for_selector("#wk-kode-besar")
        return hp0.inner_text("#wk-kode-besar").strip()

    with sync_playwright() as p:
        if REKAM:
            # dua jendela berdampingan: jendela yang tertutup diperlambat Windows dan jatuh ke mode ringan
            br, br2 = (p.chromium.launch(channel="msedge", headless=False, args=[f"--window-position={x},40", "--window-size=420,960", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"]) for x in (40, 640))
            vid = lambda i: dict(record_video_dir=str(GAMBAR / "vid" / str(i)), record_video_size={"width": 390, "height": 844})
            a = buka(br, 0, 390, 844, "dark", **vid(0)); mulai0 = time.time(); kode = buat(a, 3)
            b = buka(br2, 1, 390, 844, "dark", "?ruang=" + kode, **vid(1)); mulai1 = time.time(); b.wait_for_selector("#wk-kursi"); a.wait_for_timeout(2600)
            a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); a.wait_for_timeout(500); a.click("[data-ruang=mulai]")
            for x in (a, b): x.wait_for_selector(".wk-meja")
            a.wait_for_timeout(1500); mainkan([a, b], 12)
            b.click("[data-aksi=reaksi][data-n='0']"); a.wait_for_timeout(700)
            susun([k("mt h5 h5' b8 k6 R"), k("me' b3 h7 k2 k3"), k("m4 h2 b9 k8 h8")]); a.wait_for_timeout(4300)
            pilih(a, "mt"); a.click("[data-aksi=keluarkan]"); a.wait_for_timeout(700); a.locator(f'dialog [data-beri="{k("b8")[0]}"]').click(); a.wait_for_timeout(500); a.locator("dialog .wk-orang button").first.click()
            b.wait_for_selector(".wk-k-bawah.wk-aktif", timeout=9000); b.wait_for_timeout(1200); pilih(b, "me'"); b.click("[data-aksi=keluarkan]"); a.wait_for_timeout(5500)
            susun([k("m2 h9"), k("mk b3 h7 k2"), k("m4 h2 b9 k8")]); a.wait_for_timeout(4300)
            pilih(a, "m2"); a.wait_for_timeout(500); a.click("[data-aksi=keluarkan]"); b.wait_for_selector("#wk-bel.wk-panggil", timeout=9000); b.wait_for_timeout(300); b.click("#wk-bel"); a.wait_for_timeout(4600)
            susun([k("m2 h9"), k("mk b3 h7 k2"), k("m4 h2 b9 k8")], giliran=1); a.wait_for_timeout(4300)
            pilih(b, "mk"); b.click("[data-aksi=keluarkan]"); b.wait_for_timeout(700); b.locator("dialog .wk-orang button").last.click(); a.wait_for_timeout(3200)
            susun([k("m2"), k("b3 h7 k2"), k("m4 h2 b9 k8")]); a.wait_for_timeout(4300); pilih(a, "m2"); a.click("[data-aksi=keluarkan]")
            for x in (a, b): x.wait_for_selector("#wk-hasil:not([hidden])", timeout=12000)
            print("ringan:", a.evaluate("document.documentElement.classList.contains('gm-ringan')"), b.evaluate("document.documentElement.classList.contains('gm-ringan')"), "| selisih mulai rekaman:", round(mulai1 - mulai0, 2))
            a.wait_for_timeout(3000)
            for x in (a, b): x.context.close()
            br.close(); br2.close(); raise SystemExit(0)

        br = p.chromium.launch(channel="msedge"); BAGIAN = sys.argv[2] if len(sys.argv) > 2 else "semua"

        def tiga(n=4):  # tiga HP duduk di satu ruang, kursi sisanya komputer
            a = buka(br, 0, 390, 844, "dark"); kode = buat(a, n); b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); b.wait_for_selector("#wk-kursi")
            c = buka(br, 2, 740, 360, "dark"); c.wait_for_timeout(300); c.click("#wk-online [data-ruang=pilih]"); c.fill("#wk-kode", kode.lower()); c.click("#wk-masuk button"); c.wait_for_selector("#wk-kursi")
            a.wait_for_selector("#wk-kursi li:nth-child(3):not(.wk-kosong)")
            if n > 3: a.click("[data-ruang=tambah]")
            a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); return a, b, c

        def bersih(hp):
            for x, nm in hp:
                g = [q for q in x.galat if "ERR_FAILED" not in q and "Failed to load resource" not in q and "navigator.vibrate" not in q]
                cek(not g, f"HP {nm}: 0 galat {g[:3]}")

        if BAGIAN in ("semua", "1"):
            t = buka(br, 0, 390, 844, "dark", tamu=True); t.click("#wk-online [data-ruang=pilih]"); t.wait_for_selector("text=Masuk Kolam dulu"); rapi(t, "0-tamu"); cek(not t.galat, f"tamu: 0 galat {t.galat[:2]}"); t.context.close()
            t = buka(br, 0, 390, 844, "dark", tamu=True, alamat="?ruang=abcde"); t.wait_for_selector("text=ABCDE"); t.context.close()
            t = buka(br, 0, 390, 844, "dark", mode="belum"); t.wait_for_timeout(700); cek(t.locator("#wk-online").count() == 0 and t.locator("[data-aksi=mulai]").count() == 3, "SQL belum dipasang: tombol online hilang, lawan komputer tetap ada"); t.context.close()
            t = buka(br, 0, 390, 844, "dark", mode="belum", alamat="?ruang=ABCDE"); t.wait_for_selector("text=Main online belum dibuka"); t.context.close()
            t = buka(br, 0, 390, 844, "dark", "?ruang=ZZZZZ"); t.wait_for_selector("text=Ruang tidak ditemukan"); rapi(t, "0-kode-salah"); t.context.close()
            d = buka(br, 3, 390, 844, "light"); d.wait_for_timeout(400); rapi(d, "11-lobi-terang-390"); d.click("[data-aksi=mulai][data-level=mudah]"); d.wait_for_selector(".wk-meja"); d.wait_for_timeout(2500)
            cek(d.locator(".wk-reaksi").count() == 0 and d.locator("[data-aksi=ulang]").count() == 1 and d.locator(".wk-k-kanan b").inner_text() == "Teko", "lawan komputer: tampilan lama"); rapi(d, "12-komputer-terang-390")
            t0 = time.time()
            while time.time() - t0 < 25: 
                if giliranku(d): jalan(d)
                d.wait_for_timeout(100)
            n = d.evaluate("JSON.parse(localStorage.getItem('wk-simpan')||'null')?.langkah.length || 0"); cek(n > 8, f"lawan komputer jalan dan tersimpan ({n} langkah)"); cek(not d.galat, f"lawan komputer: 0 galat {d.galat[:2]}"); d.context.close()

        if BAGIAN in ("semua", "2"):
            a, b, c = tiga(); rapi(a, "2-ruang-penuh-gelap-390"); b.wait_for_timeout(2700); rapi(b, "2-ruang-terang-320"); rapi(c, "2-ruang-putar-740")
            sql0 = json.loads(kirim("/hitung")[1]); a.click("[data-ruang=mulai]"); mulai = time.time()
            for x in (a, b, c): x.wait_for_selector(".wk-meja")
            a.wait_for_timeout(1700); cek([x.locator(".wk-kartu").count() for x in (a, b, c)] == [12, 12, 12], "tiap HP memegang 12 kartunya sendiri")
            cek(b.locator(".wk-k-bawah b").inner_text() == "Kamu" and b.locator(".wk-k-kiri b").inner_text() == "Rara", "kursi sendiri selalu di bawah")
            mainkan([a, b, c], 14)
            for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "3-meja-" + nm)
            b.locator("[data-aksi=reaksi]").nth(1).dispatch_event("click"); a.wait_for_selector(".wk-balon", timeout=8000); cek(True, "reaksi sampai ke HP lain")
            if GAMBAR: a.screenshot(path=str(GAMBAR / "4-reaksi-gelap-390.png"))
            mainkan([a, b, c], 420); cek(all(usai(x) for x in (a, b, c)), f"permainan 3 orang + 1 komputer tamat lewat ketukan ({time.time() - mulai:.0f} dtk)")
            h = json.loads(kirim("/hitung")[1]); beda = {f: {q: round(v[q] - sql0.get(f, {}).get(q, 0), 1) for q in ("n", "ms", "sama", "bait")} | {"maks": round(v["maks"])} for f, v in h.items()}; print("PANGGILAN satu permainan, 3 HP:", json.dumps(beda), f"{time.time() - mulai:.0f} dtk")
            for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "5-hasil-" + nm)
            cek(b.locator("#wk-hasil .btn").first.is_disabled(), "bukan tuan rumah: menunggu dulu"); a.click("#wk-hasil [data-aksi=lagi]")
            for x in (a, b, c): x.wait_for_selector("#wk-hasil[hidden]", state="attached", timeout=9000)
            cek(True, "main lagi di ruang yang sama"); bersih([(a, "a"), (b, "b"), (c, "c")])
            for x in (a, b, c): x.context.close()
            sql("delete from wk_rooms")

        if BAGIAN in ("semua", "3"):
            a, b, c = tiga(3); a.click("[data-ruang=mulai]")
            for x in (a, b, c): x.wait_for_selector(".wk-meja")
            a.wait_for_timeout(1500)
            # Traktir: hanya pemberi dan penerima yang diberi tahu kartunya
            susun([k("mt h9 b4 k6"), k("h3 b8 k5"), k("h6 b2 k1")]); a.wait_for_timeout(4400); pilih(a, "mt"); a.click("[data-aksi=keluarkan]"); a.wait_for_selector("dialog.wk-dialog[open]"); a.wait_for_timeout(300)
            if GAMBAR: a.screenshot(path=str(GAMBAR / "6-traktir-gelap-390.png"))
            a.locator(f'dialog [data-beri="{k("h9")[0]}"]').click(); a.locator("dialog .wk-orang button").first.click()
            b.wait_for_selector(f'.wk-kartu[data-c="{k("h9")[0]}"]', timeout=9000); sampai(c, "document.querySelector('.wk-k-kiri .wk-jml').textContent.includes('4')")
            cek("hijau 9" in b.inner_text("#wk-pesan") or b.locator(".wk-kartu").count() == 4, "Traktir: penerima mendapat kartunya"); cek("hijau 9" not in c.content(), "Traktir: orang ketiga tidak diberi tahu kartunya")
            # Tukar Meja
            susun([k("mk h9 b4"), k("h3 b8 k5 k7"), k("h6 b2 k1")]); a.wait_for_timeout(4400); pilih(a, "mk"); a.click("[data-aksi=keluarkan]"); a.locator("dialog .wk-orang button").first.click(); a.wait_for_selector(f'.wk-kartu[data-c="{k("k7")[0]}"]', timeout=9000); b.wait_for_selector(f'.wk-kartu[data-c="{k("h9")[0]}"]', timeout=9000); a.wait_for_timeout(1500)
            cek(a.locator(".wk-kartu").count() == 4 and b.locator(".wk-kartu").count() == 2, "Tukar Meja: tangan bertukar di kedua HP")
            # Bel: lupa, lalu dipergoki
            susun([k("m2 h9"), k("h3 b8 k5"), k("h6 b2 k1")]); a.wait_for_timeout(4400); pilih(a, "m2"); a.click("[data-aksi=keluarkan]"); b.wait_for_selector("#wk-bel.wk-panggil", timeout=9000)
            if GAMBAR: a.screenshot(path=str(GAMBAR / "7-lupa-bel-gelap-390.png")); b.screenshot(path=str(GAMBAR / "7-pergoki-terang-320.png"))
            b.dispatch_event("#wk-bel", "click"); sampai(a, "document.querySelector('.wk-k-bawah .wk-jml').textContent.includes('2')"); cek("memergoki" in a.inner_text("#wk-pesan") or a.locator(".wk-kartu").count() == 2, "lupa bel dan dipergoki: ambil satu"); 
            # Bel: menyelamatkan diri walau lawan sudah memencet
            susun([k("m2 h9"), k("h3 b8 k5"), k("h6 b2 k1")]); a.wait_for_timeout(4400); pilih(a, "m2"); a.click("[data-aksi=keluarkan]"); a.wait_for_timeout(250); st, _ = kirim("/rpc/wk_bel", json.dumps({"p_ruang": sql("select id from wk_rooms")[0]["id"]}), info["id"][1]); a.wait_for_timeout(500); a.dispatch_event("#wk-bel", "click"); a.wait_for_timeout(3500)
            cek(st == 200 and a.locator(".wk-kartu").count() == 1, "masa tenggang: pemilik kartu selamat walau lawan memencet lebih dulu"); cek(b.locator(".wk-k-bawah.wk-aktif").count() == 1, "sesudah bel, giliran lanjut")
            # Es Tumpah lalu diam: server yang mengambilkan
            susun([k("m2 h9 k3"), k("h3 b8 k5"), k("h6 b2 k1")], atas="me", tumpah=4); a.wait_for_timeout(4400); rapi(a, "8-es-gelap-390"); rapi(b, "8-es-terang-320"); sql("update wk_hands set batas=now()"); sampai(a, "document.querySelectorAll('.wk-kartu').length>=8"); cek(True, "diam saat ketumpahan: server mengambilkan")
            # dialog terbuka saat waktunya habis
            susun([k("R h9 k3"), k("h3 b8 k5"), k("h6 b2 k1")]); a.wait_for_timeout(4400); pilih(a, "R"); a.click("[data-aksi=keluarkan]"); a.wait_for_selector("dialog.wk-dialog[open]"); sql("update wk_hands set batas=now()"); a.wait_for_selector("dialog.wk-dialog", state="detached", timeout=9000); cek(True, "waktu habis saat memilih rasa: dialog menutup sendiri")
            # sinyal putus, diam, kembali, keluar
            b.context.mode = "putus"; b.wait_for_selector("#wk-putus:not([hidden])", timeout=20000); rapi(b, "9-putus-terang-320"); b.context.mode = ""; b.wait_for_selector("#wk-putus[hidden]", state="attached", timeout=20000); cek(True, "sinyal putus diberi tahu lalu pulih sendiri")
            sql("update wk_seats set diam=2 where seat=0"); sql("update wk_rooms set versi=versi+1"); a.wait_for_selector("#wk-hadir:not([hidden])", timeout=9000); rapi(a, "9-aku-kembali-gelap-390"); a.click("#wk-hadir"); a.wait_for_selector("#wk-hadir[hidden]", state="attached"); cek(True, "Aku kembali: kendali kembali ke pemain")
            b.reload(); b.wait_for_selector(".wk-meja", timeout=9000); cek(True, "muat ulang: langsung kembali ke kursi yang sama")
            b.click("#kembali"); b.wait_for_selector("[data-ruang=kembali]", timeout=9000); rapi(b, "10-lobi-kembali-terang-320"); b.click("[data-ruang=kembali]"); b.wait_for_selector(".wk-meja")
            b.click("[data-ruang=keluar]"); b.click(".gm-tanya .btn:not(.ghost)"); b.wait_for_selector(".gm-lobi:not(.wk-ruang)"); a.wait_for_timeout(4500)
            cek(sql("select count(*)::int n from wk_seats where member_id is null")[0]["n"] == 1 and "Cangkir" in a.inner_text(".wk-meja"), "keluar di tengah: kursinya jadi komputer di HP lain"); bersih([(a, "a"), (b, "b"), (c, "c")])
            for x in (a, b, c): x.context.close()
            sql("delete from wk_rooms")

        if BAGIAN in ("semua", "4"):  # berdua
            a = buka(br, 0, 390, 844, "dark"); kode = buat(a, 2); b = buka(br, 1, 390, 844, "light", "?ruang=" + kode); b.wait_for_selector("#wk-kursi"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); a.click("[data-ruang=mulai]")
            for x in (a, b): x.wait_for_selector(".wk-meja")
            mainkan([a, b], 10); rapi(a, "13-berdua-gelap-390"); rapi(b, "13-berdua-terang-390"); b.set_viewport_size({"width": 320, "height": 568}); sql("update kk_members set nickname='<b>Nama Panjang Sekali</b>' where nickname='Rara'"); susun([k("m2"), k("h3 b8 k5 bt bk R")]); b.wait_for_timeout(4400); pilih(a, "m2"); a.click("[data-aksi=keluarkan]"); b.wait_for_selector("#wk-hasil:not([hidden])", timeout=12000); b.wait_for_timeout(900); rapi(b, "14-hasil-nama-panjang-320"); bersih([(a, "a"), (b, "b")])

        if BAGIAN in ("semua", "5"):  # mode Santai: dipilih tuan rumah, terlihat semua, aturannya sama di semua HP
            a = buka(br, 0, 375, 812, "dark", baru=True); a.wait_for_timeout(300); a.click("#wk-online [data-ruang=pilih]"); a.wait_for_selector("[data-mode=santai][aria-pressed=true]"); a.click("[data-mode=lengkap]"); a.click("[data-mode=santai]"); rapi(a, "15-pilih-mode-gelap-375"); a.click("[data-ruang=buat][data-n='3']"); a.wait_for_selector("#wk-kode-besar"); kode = a.inner_text("#wk-kode-besar").strip()
            b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); b.wait_for_selector("#wk-kursi"); cek("Mode Santai" in b.inner_text("#wk-ruang-mode") and "Mode Santai" in a.inner_text("#wk-ruang-mode"), "mode terlihat tuan rumah dan yang masuk"); rapi(b, "15-ruang-santai-terang-320")
            a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); a.click("[data-ruang=mulai]")
            for x in (a, b): x.wait_for_selector(".wk-meja")
            a.wait_for_timeout(1700); cek([x.locator(".wk-kartu").count() for x in (a, b)] == [7, 7], "Santai: 7 kartu di tiap HP"); lihat = set(); t0 = time.time()
            while time.time() - t0 < 200 and not all(usai(x) for x in (a, b)):
                mainkan([a, b], 1.5); h = sql("select arah, giliran, tamat from wk_hands")[0]
                lihat |= set(sql("select coalesce(string_agg(distinct wk__k((e->'k'->>0)::int)::text, ','), '') j from wk_hands, jsonb_array_elements(catatan) e where e ? 'k'")[0]["j"].split(","))
                if h["arah"] < 0 and "balik" not in lihat:
                    a.wait_for_timeout(1500)
                    if sql("select arah from wk_hands")[0]["arah"] < 0: lihat.add("balik"); cek(a.locator(".wk-terbalik").count() == 1, "Aduk Balik: panah meja berbalik di layar"); rapi(a, "16-berbalik-gelap-375"); rapi(b, "16-berbalik-terang-320")
            cek(all(usai(x) for x in (a, b)), f"Santai online tamat lewat ketukan, {time.time() - t0:.0f} dtk, jenis kartu yang keluar {sorted(lihat - {''})}"); bersih([(a, "a"), (b, "b")])
            for x in (a, b): x.context.close()
            sql("delete from wk_rooms")
        if BAGIAN == "6":  # halaman baru bertemu server lama: hanya Lengkap, tetap jalan
            a = buka(br, 0, 375, 812, "dark", baru=True); a.wait_for_timeout(300); a.click("#wk-online [data-ruang=pilih]"); a.wait_for_selector("[data-ruang=buat]"); cek(a.locator("[data-mode]").count() == 0, "server lama: pilihan mode tidak ditawarkan"); a.click("[data-ruang=buat][data-n='2']"); a.wait_for_selector("#wk-kode-besar"); cek("Mode Lengkap" in a.inner_text("#wk-ruang-mode"), "server lama: ruang Lengkap")
            a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); a.click("[data-ruang=mulai]"); a.wait_for_selector(".wk-meja"); a.wait_for_timeout(1700); cek(a.locator(".wk-kartu").count() == 12, "server lama: 12 kartu"); mainkan([a], 100); cek(usai(a) or sql("select langkah from wk_hands")[0]["langkah"] > 20, "server lama: permainan jalan"); bersih([(a, "a")])
        br.close()
finally:
    web.terminate(); srv.terminate()
print("GAGAL: " + "; ".join(gagal) if gagal else "SEMUA LULUS")
sys.exit(bool(gagal))
