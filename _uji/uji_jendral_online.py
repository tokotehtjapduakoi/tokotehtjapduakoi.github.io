# Uji layar Jendral online: 3 sampai 4 HP, halaman asli, aturan server asli di PGlite. Tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_jendral_online.py [folder gambar] [rekam]     (perlu playwright, Edge, dan PGlite di _uji/node_modules)
import json, pathlib, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
REKAM = "rekam" in sys.argv[2:]
PORT = 8825
web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
srv = subprocess.Popen(["node", str(AKAR / "_uji" / "jendral_rpc.mjs")], stdout=subprocess.PIPE, encoding="utf8")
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

    def buka(br, i, lebar, tinggi, tema, alamat="", tamu=False, mode="", **lain):
        ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain)
        uid = info["id"][i]
        sesi = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000,
                "user": {"id": uid, "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
        ctx.add_init_script("localStorage.setItem('jd-tutor','1');" + ("" if tamu else f"localStorage.setItem('kolamkoi-auth', {json.dumps(json.dumps(sesi))})"))
        ctx.mode = mode

        def jawab(r):
            m = re.search(r"/rest/v1/rpc/(\w+)", r.request.url); kepala = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
            if ctx.mode == "putus" and m: return r.abort()
            if not m or not m[1].startswith("jr_") or r.request.method == "OPTIONS": return r.fulfill(status=200, content_type="application/json", body="[]", headers=kepala)
            if ctx.mode == "belum": return r.fulfill(status=404, content_type="application/json", body='{"code":"PGRST202","message":"Could not find the function"}', headers=kepala)
            st, b = kirim("/rpc/" + m[1], r.request.post_data or "{}", uid)
            r.fulfill(status=st, content_type="application/json", body=b, headers=kepala)
        ctx.route("**/*supabase.co/**", jawab)
        pg = ctx.new_page(); pg.galat = []
        pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
        pg.goto(f"http://127.0.0.1:{PORT}/kolam/jendral/{alamat}"); pg.wait_for_selector("h1"); pg.wait_for_selector(".gm-lobi, .jd-meja")
        return pg

    def rapi(pg, nama):
        u = pg.evaluate("""()=>({lebar:document.documentElement.scrollWidth-innerWidth,
          tombol:[...document.querySelectorAll('#app button,#app a')].filter(b=>b.getClientRects().length&&!b.closest('.jd-tangan')).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
          teks:[...document.querySelectorAll('#app *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,40)),
          suntik:document.querySelectorAll('.jd-kursi b b,.jd-kursi-ruang b b,.jd-pangkat b b').length})""")
        cek(u["lebar"] <= 0 and not u["tombol"] and not u["teks"] and not u["suntik"], f"{nama}: tidak melebar, tombol >= 44, teks >= 14, nama tidak jadi HTML {u if u['lebar'] > 0 or u['tombol'] or u['teks'] else ''}")
        if GAMBAR and not REKAM: GAMBAR.mkdir(parents=True, exist_ok=True); pg.evaluate("document.querySelector('#jd-mainan')?.scrollIntoView({block:'start',behavior:'instant'})"); pg.screenshot(path=str(GAMBAR / f"{nama}.png"))

    def giliranku(pg): return pg.evaluate("()=>{const u=document.querySelector('.jd-utama'),h=document.querySelector('#jd-hasil');if(!u||!h||!h.hidden)return false;return !document.querySelector('[data-aksi=petunjuk]').disabled}")
    def usai(pg): return pg.locator("#jd-hasil").is_visible()

    def jalan(pg):  # satu giliran lewat ketukan sungguhan: Petunjuk memilihkan, lalu Keluarkan atau Lewat
        pg.dispatch_event("[data-aksi=petunjuk]", "click")
        naik = pg.locator(".jd-naik").count()
        pg.click("[data-aksi=keluarkan]" if naik else "[data-aksi=lewat]", force=True)

    def mainkan(hp, detik, henti=lambda: False):
        t = time.time()
        while time.time() - t < detik and not all(usai(p) for p in hp) and not henti():
            for p in hp:
                if giliranku(p): jalan(p)
            hp[0].wait_for_timeout(60)

    def susun(tangan, giliran=0):  # tangan per kursi, sisanya dianggap sudah keluar
        letak = [5] * 52
        for p, kk in enumerate(tangan):
            for c in kk: letak[c] = p
        n = len(tangan)
        sql(f"update jr_hands set letak='{{{','.join(map(str, letak))}}}', giliran={giliran}, wajib=null, meja=null, meja_dari=null, tembak=false, jawab=null, lewat=array_fill(false,array[{n}]), selesai='{{}}', korban=null, tamat=false, tumpukan='[]', catatan='[]', no=no+20, batas=now()+interval '30 seconds'")
        sql("update jr_rooms set versi=versi+1")

    def k(t): return [("shkw".index(x[-1])) * 13 + ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"].index(x[:-1]) for x in t.split()]

    def pilih(pg, t):
        for c in k(t): pg.locator(f'.jd-kartu[data-c="{c}"]').dispatch_event("click")

    def buat(hp0, n):
        hp0.wait_for_timeout(300); hp0.click("#jd-online [data-ruang=pilih]"); hp0.click(f"[data-ruang=buat][data-n='{n}']"); hp0.wait_for_selector("#jd-kode-besar")
        return hp0.inner_text("#jd-kode-besar").strip()

    with sync_playwright() as p:
        if REKAM:
            # dua jendela berdampingan: jendela yang tertutup diperlambat Windows dan jatuh ke mode ringan
            br, br2 = (p.chromium.launch(channel="msedge", headless=False, args=[f"--window-position={x},40", "--window-size=420,960", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"]) for x in (40, 640))
            vid = lambda i: dict(record_video_dir=str(GAMBAR / "vid" / str(i)), record_video_size={"width": 390, "height": 844})
            a = buka(br, 0, 390, 844, "dark", **vid(0)); mulai0 = time.time(); kode = buat(a, 3)
            b = buka(br2, 1, 390, 844, "dark", "?ruang=" + kode, **vid(1)); mulai1 = time.time(); b.wait_for_selector("#jd-kursi"); a.wait_for_timeout(2600)
            a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); a.wait_for_timeout(500); a.click("[data-ruang=mulai]")
            for x in (a, b): x.wait_for_selector(".jd-meja")
            a.wait_for_timeout(1500); mainkan([a, b], 22)
            b.click("[data-aksi=reaksi][data-n='0']"); a.wait_for_timeout(600); mainkan([a, b], 6)
            susun([k("4k 2k Kh"), k("7s 7h 7k 7w 5h"), k("8s 9h 8k 5w 6h Ks")]); a.wait_for_timeout(4400)
            pilih(a, "2k"); a.click("[data-aksi=keluarkan]"); b.wait_for_selector(".jd-k-bawah.jd-aktif", timeout=9000); b.wait_for_timeout(500); b.click("[data-aksi=lewat]")
            b.wait_for_selector(".jd-pesan[data-dtk]", timeout=9000); b.wait_for_timeout(1500); pilih(b, "7s 7h 7k 7w"); b.wait_for_timeout(500); b.click("[data-aksi=keluarkan]")
            for x in (a, b): x.wait_for_selector("#jd-hasil:not([hidden])", timeout=12000)
            print("ringan:", a.evaluate("document.documentElement.classList.contains('gm-ringan')"), b.evaluate("document.documentElement.classList.contains('gm-ringan')"), "| selisih mulai rekaman:", round(mulai1 - mulai0, 2))
            a.wait_for_timeout(3500)
            for x in (a, b): x.context.close()
            br.close(); br2.close(); raise SystemExit(0)

        br = p.chromium.launch(channel="msedge")
        t = buka(br, 0, 390, 844, "dark", tamu=True); t.click("#jd-online [data-ruang=pilih]"); t.wait_for_selector("text=Masuk Kolam dulu"); rapi(t, "0-tamu"); cek(not t.galat, f"tamu: 0 galat {t.galat[:2]}"); t.context.close()
        t = buka(br, 0, 390, 844, "dark", tamu=True, alamat="?ruang=abcde"); t.wait_for_selector("text=ABCDE"); t.context.close()
        t = buka(br, 0, 390, 844, "dark", mode="belum"); t.wait_for_timeout(700); cek(t.locator("#jd-online").count() == 0 and t.locator("[data-aksi=mulai]").count() == 3, "SQL belum dipasang: tombol online hilang, lawan komputer tetap ada"); t.context.close()
        t = buka(br, 0, 390, 844, "dark", "?ruang=ZZZZZ"); t.wait_for_selector("text=Ruang tidak ditemukan"); rapi(t, "0-kode-salah"); t.context.close()

        a = buka(br, 0, 390, 844, "dark"); kode = buat(a, 4); cek(bool(re.fullmatch(r"[A-HJ-NP-Z2-9]{5}", kode)), "ruang dibuat, kode " + kode); rapi(a, "1-ruang-gelap-390")
        b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); b.wait_for_selector("#jd-kursi")
        c = buka(br, 2, 740, 360, "dark"); c.wait_for_timeout(300); c.click("#jd-online [data-ruang=pilih]"); c.fill("#jd-kode", kode.lower()); c.click("#jd-masuk button"); c.wait_for_selector("#jd-kursi")
        a.wait_for_selector("#jd-kursi li:nth-child(3):not(.jd-kosong)"); a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])")
        rapi(a, "2-ruang-penuh-gelap-390"); b.wait_for_timeout(2700); rapi(b, "2-ruang-terang-320"); rapi(c, "2-ruang-putar-740")
        sql0 = json.loads(kirim("/hitung")[1]); a.click("[data-ruang=mulai]"); mulai = time.time()
        for x in (a, b, c): x.wait_for_selector(".jd-meja")
        a.wait_for_timeout(1700)
        cek([x.locator(".jd-kartu").count() for x in (a, b, c)] == [13, 13, 13], "tiap HP memegang 13 kartunya sendiri")
        cek(b.locator(".jd-k-bawah b").inner_text() == "Kamu" and b.locator(".jd-k-kiri b").inner_text() == "Rara", "kursi sendiri selalu di bawah")
        mainkan([a, b, c], 14)
        for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "3-meja-" + nm)
        b.locator("[data-aksi=reaksi]").nth(1).dispatch_event("click"); a.wait_for_selector(".jd-balon", timeout=8000); cek(True, "reaksi sampai ke HP lain")
        if GAMBAR: a.screenshot(path=str(GAMBAR / "4-reaksi-gelap-390.png"))
        mainkan([a, b, c], 150); cek(all(usai(x) for x in (a, b, c)), f"permainan 3 orang + 1 komputer tamat lewat ketukan ({time.time() - mulai:.0f} dtk)")
        h = json.loads(kirim("/hitung")[1]); beda = {f: {q: round(v[q] - sql0.get(f, {}).get(q, 0), 1) for q in ("n", "ms", "sama", "bait")} | {"maks": round(v["maks"])} for f, v in h.items()}; print("PANGGILAN satu permainan, 3 HP:", json.dumps(beda), f"{time.time() - mulai:.0f} dtk")
        for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "5-hasil-" + nm)
        cek(b.locator("#jd-hasil .btn").first.is_disabled(), "bukan tuan rumah: menunggu dulu")
        a.click("#jd-hasil [data-aksi=lagi]")
        for x in (a, b, c): x.wait_for_selector("#jd-hasil[hidden]", state="attached", timeout=9000)
        cek(True, "main lagi di ruang yang sama")
        a.wait_for_timeout(1500)
        # kesempatan nembak: a mengeluarkan 2, b (kursi 1) punya empat sama
        susun([k("4k 2k Kh 9s"), k("7s 7h 7k 7w 5h"), k("8s 9h 8k 5w Ks 10h"), k("5s 6s 9w 10w Jw")]); a.wait_for_timeout(4400)
        pilih(a, "2k"); a.click("[data-aksi=keluarkan]")
        b.wait_for_selector(".jd-k-bawah.jd-aktif", timeout=9000); b.wait_for_timeout(300); b.click("[data-aksi=lewat]")
        c.wait_for_selector(".jd-k-bawah.jd-aktif", timeout=9000); c.wait_for_timeout(300); c.click("[data-aksi=lewat]")
        for x in (a, b, c): x.wait_for_selector(".jd-pesan[data-dtk]", timeout=9000)
        ta, tb, tc = (x.inner_text("#jd-pesan") for x in (a, b, c)); cek(ta == tc == "Menunggu kesempatan nembak" and tb.startswith("Nembak = permainan selesai"), f"hanya pemegang empat sama yang ditanya: {ta!r} / {tb!r}")
        cek(a.locator(".jd-kursi.jd-aktif").count() == 0, "tidak ada kursi yang menyala selama menunggu"); rapi(a, "6-menunggu-nembak-gelap-390"); rapi(b, "6-ditanya-nembak-terang-320")
        pilih(b, "7s 7h 7k 7w"); b.click("[data-aksi=keluarkan]")
        for x in (a, b, c): x.wait_for_selector("#jd-hasil:not([hidden])", timeout=12000)
        cek("kamu jendral" in b.inner_text("#jd-hasil h2").lower() and "kopral" in a.inner_text("#jd-hasil h2").lower(), "tembakan: penembak menang, pemilik 2 paling bawah"); rapi(b, "7-nembak-menang-terang-320")
        # sinyal putus, diam, kembali, keluar
        a.click("#jd-hasil [data-aksi=lagi]"); a.wait_for_selector("#jd-hasil[hidden]", state="attached"); b.wait_for_selector("#jd-hasil[hidden]", state="attached", timeout=9000); a.wait_for_timeout(1500)
        b.context.mode = "putus"; b.wait_for_selector("#jd-putus:not([hidden])", timeout=20000); rapi(b, "8-putus-terang-320"); b.context.mode = ""; b.wait_for_selector("#jd-putus[hidden]", state="attached", timeout=20000); cek(True, "sinyal putus diberi tahu lalu pulih sendiri")
        sql("update jr_seats set diam=2 where seat=0"); sql("update jr_rooms set versi=versi+1"); a.wait_for_selector("#jd-hadir:not([hidden])", timeout=9000); rapi(a, "9-aku-kembali-gelap-390"); a.click("#jd-hadir"); a.wait_for_selector("#jd-hadir[hidden]", state="attached"); cek(True, "Aku kembali: kendali kembali ke pemain")
        b.reload(); b.wait_for_selector(".jd-meja", timeout=9000); cek(True, "muat ulang: langsung kembali ke kursi yang sama")
        b.click("#kembali"); b.wait_for_selector("[data-ruang=kembali]", timeout=9000); rapi(b, "10-lobi-kembali-terang-320"); b.click("[data-ruang=kembali]"); b.wait_for_selector(".jd-meja")
        b.click("[data-ruang=keluar]"); b.click(".gm-tanya .btn:not(.ghost)"); b.wait_for_selector(".gm-lobi:not(.jd-ruang)"); a.wait_for_timeout(5500)
        cek(sql("select count(*)::int n from jr_seats where member_id is null")[0]["n"] == 2 and "Cangkir" in a.inner_text(".jd-meja"), "keluar di tengah: kursinya jadi komputer di HP lain")
        for x, nm in ((a, "a"), (b, "b"), (c, "c")):
            g = [q for q in x.galat if "ERR_FAILED" not in q and "Failed to load resource" not in q and "navigator.vibrate" not in q]  # getar ditolak karena ketukan uji bukan ketukan jari; cek(not g, f"HP {nm}: 0 galat {g[:3]}")
        d = buka(br, 3, 390, 844, "light"); rapi(d, "11-lobi-terang-390"); d.click("[data-aksi=mulai][data-level=mudah]"); d.wait_for_selector(".jd-meja"); d.wait_for_timeout(2500); cek(d.locator(".jd-reaksi").count() == 0 and d.locator("[data-aksi=ulang]").count() == 1, "lawan komputer: tampilan lama"); rapi(d, "12-komputer-terang-390"); cek(not d.galat, f"lawan komputer: 0 galat {d.galat[:2]}")
        br.close()
finally:
    web.terminate(); srv.terminate()
print("GAGAL: " + "; ".join(gagal) if gagal else "SEMUA LULUS")
sys.exit(bool(gagal))
