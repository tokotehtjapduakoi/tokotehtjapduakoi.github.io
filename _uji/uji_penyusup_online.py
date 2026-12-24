# Uji layar Penyusup di Kedai: 5 HP sungguhan + 5 pemain titipan, halaman asli, aturan server asli di PGlite. Tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_penyusup_online.py [folder gambar] [rekam]     (perlu playwright, Edge, dan PGlite di _uji/node_modules)
import json, pathlib, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
REKAM = "rekam" in sys.argv[2:]
PORT = 8832
web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
srv = subprocess.Popen(["node", str(AKAR / "_uji" / "penyusup_rpc.mjs")], stdout=subprocess.PIPE, encoding="utf8")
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

    def titip(i, fn, **a):  # pemain tanpa HP: langsung ke server
        st, b = kirim("/rpc/" + fn, json.dumps(a), info["id"][i]); assert st == 200, b
        return json.loads(b)

    def G(): return sql("select to_jsonb(g) g from py_games g")[0]["g"]

    def buka(br, i, lebar, tinggi, tema, alamat="", tamu=False, mode="", **lain):
        ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain); uid = info["id"][i]
        sesi = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000, "user": {"id": uid, "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
        ctx.add_init_script("localStorage.setItem('py-tutor','1');" + ("" if tamu else f"localStorage.setItem('kolamkoi-auth', {json.dumps(json.dumps(sesi))})")); ctx.mode = mode

        def jawab(r):
            m = re.search(r"/rest/v1/rpc/(\w+)", r.request.url); kepala = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
            if ctx.mode == "putus" and m: return r.abort()
            if not m or not m[1].startswith("py_") or r.request.method == "OPTIONS": return r.fulfill(status=200, content_type="application/json", body="[]", headers=kepala)
            if ctx.mode == "belum": return r.fulfill(status=404, content_type="application/json", body='{"code":"PGRST202","message":"Could not find the function"}', headers=kepala)
            st, b = kirim("/rpc/" + m[1], r.request.post_data or "{}", uid); r.fulfill(status=st, content_type="application/json", body=b, headers=kepala)
        ctx.route("**/*supabase.co/**", jawab)
        pg = ctx.new_page(); pg.galat = []; pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
        pg.goto(f"http://127.0.0.1:{PORT}/kolam/penyusup/{alamat}"); pg.wait_for_selector(".gm-lobi, .py-isi")
        return pg

    def rapi(pg, nama, penuh=False):
        u = pg.evaluate("""()=>({lebar:document.documentElement.scrollWidth-innerWidth,
          tombol:[...document.querySelectorAll('#app button,#app a,#app summary')].filter(b=>b.getClientRects().length).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
          teks:[...document.querySelectorAll('#app *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,40)),
          suntik:document.querySelectorAll('#app b b').length})""")
        cek(u["lebar"] <= 0 and not u["tombol"] and not u["teks"] and not u["suntik"], f"{nama}: tidak melebar, tombol >= 44, teks >= 14, nama tidak jadi HTML {u if u['lebar'] > 0 or u['tombol'] or u['teks'] or u['suntik'] else ''}")
        if GAMBAR and not REKAM: GAMBAR.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(GAMBAR / f"{nama}.png"), full_page=penuh)

    def fase(pg): return pg.evaluate("(document.querySelector('#py-isi')||{className:''}).className.split('py-i-')[1]||''")
    def tunggu(hp, f, detik=12): [x.wait_for_selector(".py-i-" + f, timeout=detik * 1000) for x in hp]
    def tahan(pg, nama=""):  # menahan tombol intip dengan jari, membaca kartunya, lalu lepas
        t = pg.locator("#py-intip"); t.scroll_into_view_if_needed(); b = t.bounding_box(); pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); pg.mouse.down(); isi = pg.inner_text("#py-kartu")
        if nama and GAMBAR and not REKAM: pg.wait_for_timeout(150); pg.screenshot(path=str(GAMBAR / f"{nama}.png"))
        pg.mouse.up(); return isi
    def pilih(pg, kursi):
        if kursi is None: pg.click("#py-lewati"); return
        pg.click(f".py-orang[data-k='{kursi}']"); pg.click("#py-kunci")
    def buat(a): a.wait_for_timeout(300); a.click("#py-online [data-ruang=pilih]"); a.click("[data-ruang=buat]"); a.wait_for_selector("#py-kode-besar"); return a.inner_text("#py-kode-besar").strip()
    def peran(daftar):  # susun peran sebelum siapa pun mengintip
        r = "{" + ",".join(str(x) for x in daftar + ["null"] * (10 - len(daftar))) + "}"; sql(f"update py_games set peran = '{r}'"); sql("update py_rooms set versi = versi + 1")
    def bersih(g): return [q for q in g if "ERR_FAILED" not in q and "Failed to load resource" not in q and "navigator.vibrate" not in q]

    with sync_playwright() as p:
        if REKAM:  # empat jendela berdampingan: 2 penyusup dan 2 kru, direkam bersamaan
            brs = [p.chromium.launch(channel="msedge", headless=False, args=[f"--window-position={20 + k * 330},40", "--window-size=420,930", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"]) for k in range(4)]
            vid = lambda i: dict(record_video_dir=str(GAMBAR / "vid" / str(i)), record_video_size={"width": 390, "height": 844}); hp, mulai = [], []
            hp.append(buka(brs[0], 0, 390, 844, "dark", **vid(0))); mulai.append(time.time()); kode = buat(hp[0])
            for i in (1, 2, 3): hp.append(buka(brs[i], i, 390, 844, "dark", "?ruang=" + kode, **vid(i))); mulai.append(time.time()); hp[i].wait_for_selector("#py-kursi")
            for i in (4, 5, 6): titip(i, "py_ruang_masuk", p_kode=kode)
            hp[0].wait_for_selector("[data-ruang=mulai]:not([disabled])"); hp[0].wait_for_timeout(2600); hp[0].click("[data-ruang=mulai]"); rid = sql("select id from py_rooms")[0]["id"]
            tunggu(hp, "peran"); peran([1, 1, 2, 0, 3, 0, 0]); hp[0].wait_for_timeout(4600)
            for x in hp:
                t = x.locator("#py-intip"); b = t.bounding_box(); x.mouse.move(b["x"] + 150, b["y"] + 60); x.mouse.down()
            hp[0].wait_for_timeout(2600); [x.mouse.up() for x in hp]; hp[0].wait_for_timeout(500); [x.click("#py-paham") for x in hp]
            no = lambda: G()["no"]
            for i in (4, 5, 6): titip(i, "py_siap", p_ruang=rid, p_nomor=no())
            sql("update py_games set hari = 1"); tunggu(hp, "malam"); hp[0].wait_for_timeout(7000)
            for x, k in zip(hp, (5, 5, 0, 1)): x.click(f".py-orang[data-k='{k}']"); x.wait_for_timeout(200)
            for x in hp: x.click("#py-kunci"); x.wait_for_timeout(250)
            hp[0].wait_for_timeout(600); n = no(); [titip(i, "py_ketuk", p_ruang=rid, p_nomor=n, p_kursi=k) for i, k in ((4, 2), (5, 0), (6, 1))]
            tunggu(hp, "pagi"); hp[0].wait_for_timeout(5200); t = hp[2].locator("#py-intip"); b = t.bounding_box(); hp[2].mouse.move(b["x"] + 150, b["y"] + 25); hp[2].mouse.down(); hp[0].wait_for_timeout(1800); hp[2].mouse.up()
            tunggu(hp, "debat"); hp[0].wait_for_timeout(2600); hp[2].click("[data-aksi=reaksi][data-n='0']"); hp[0].wait_for_timeout(700); hp[0].click("[data-aksi=reaksi][data-n='1']"); hp[0].wait_for_timeout(4200); hp[0].click("[data-aksi=lanjut]"); tunggu(hp, "pilih"); hp[0].wait_for_timeout(2600)
            sql("update py_games set hidup[7] = true"); [x.click(f".py-orang[data-k='{k}']") for x, k in zip(hp, (6, 0, 0, 0))]; hp[0].wait_for_timeout(500); [x.click("#py-kunci") for x in hp]
            n = no(); hidup = G()["hidup"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=n, p_kursi=0) for i in (4, 5, 6) if hidup[i]]
            tunggu(hp, "putusan"); hp[0].wait_for_timeout(5200); g = G()  # langsung ke akhir supaya videonya pendek
            sql("update py_games set fase = 'pilih', hari = 2, pilih = array_fill(null::smallint, array[10]), batas = now() + interval '30 seconds', no = no + 1"); sql("update py_rooms set versi = versi + 1"); tunggu(hp[1:], "pilih"); hp[1].wait_for_timeout(1800); n = no()
            pilih(hp[1], 2); pilih(hp[2], 1); pilih(hp[3], 1); hidup = G()["hidup"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=n, p_kursi=1) for i in (4, 5, 6) if hidup[i]]
            tunggu(hp, "tamat"); hp[0].wait_for_timeout(5000)
            print("ringan:", [x.evaluate("document.documentElement.classList.contains('gm-ringan')") for x in hp], "| selisih mulai:", [round(t - mulai[0], 2) for t in mulai])
            for i, x in enumerate(hp): f = x.video.path(); x.context.close(); print("VIDEO", i, f)
            [b.close() for b in brs]; raise SystemExit(0)

        br = p.chromium.launch(channel="msedge")
        t = buka(br, 0, 390, 844, "dark", tamu=True); rapi(t, "0-lobi-gelap-390"); t.click("#py-online [data-ruang=pilih]"); t.wait_for_selector("text=Masuk Kolam dulu"); rapi(t, "0-tamu"); cek(not t.galat, f"tamu: 0 galat {t.galat[:2]}"); t.context.close()
        t = buka(br, 0, 390, 844, "dark", tamu=True, alamat="?ruang=abcde"); t.wait_for_selector("text=ABCDE"); t.context.close()
        t = buka(br, 0, 390, 844, "light", mode="belum"); t.wait_for_selector("text=Main bareng belum dibuka"); cek(t.locator("[data-aksi=latihan]").count() == 1, "SQL belum dipasang: diberi tahu, latihan tetap ada"); t.context.close()

        a = buka(br, 0, 390, 844, "dark"); kode = buat(a); cek(bool(re.fullmatch(r"[A-HJ-NP-Z2-9]{5}", kode)), "ruang dibuat, kode " + kode); cek(a.locator("[data-ruang=mulai]").is_disabled(), "kurang dari 5: Mulai belum bisa ditekan")
        b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); c = buka(br, 2, 740, 360, "dark", "?ruang=" + kode); d = buka(br, 3, 390, 844, "light", "?ruang=" + kode); e = buka(br, 4, 390, 844, "dark", "?ruang=" + kode); hp = [a, b, c, d, e]
        for i in range(5, 10): titip(i, "py_ruang_masuk", p_kode=kode)
        for x in hp: x.wait_for_selector('#py-kursi li:nth-child(10)')
        rapi(a, "1-ruang-gelap-390", True); rapi(b, "1-ruang-terang-320", True); rapi(c, "1-ruang-putar-740", True)
        a.click("[data-ruang=mulai]"); rid = sql("select id from py_rooms")[0]["id"]; tunggu(hp, "peran"); peran([1, 0, 2, 3, 1, 1, 0, 0, 0, 0]); a.wait_for_timeout(4500); cek(a.locator("#py-paham").is_disabled(), "belum mengintip: belum bisa lanjut")
        ka, kb, kc = tahan(a, "2-intip-penyusup-gelap-390"), tahan(b, "2-intip-kru-terang-320"), tahan(c, "2-intip-pencicip-putar-740"); tahan(d); tahan(e)
        cek("PENYUSUP" in ka and "Wati" in ka and "KRU" in kb and "PENCICIP" in kc, "tahan = kartu peran sendiri terbuka, penyusup melihat temannya"); cek(all(x.locator("#py-kartu").count() == 0 and "Penyusup melihat" not in x.content() for x in hp), "lepas = kartu hilang dari halaman")
        mulai = time.time(); h0 = json.loads(kirim("/hitung")[1]); a.wait_for_timeout(20000); h1 = json.loads(kirim("/hitung")[1]); n = h1["py_keadaan"]["n"] - h0["py_keadaan"]["n"]; print(f"TANYA: {n} panggilan / 5 HP / {time.time() - mulai:.0f} dtk = {n / 5 / (time.time() - mulai) * 60:.1f} per HP per menit, {h1['py_keadaan']['sama']} dari {h1['py_keadaan']['n']} jawaban kosong")
        for x in hp:
            if fase(x) == "peran": x.click("#py-paham")
        no = G()["no"]; [titip(i, "py_siap", p_ruang=rid, p_nomor=no) for i in range(5, 10) if G()["fase"] == "peran"]
        tunggu(hp, "malam"); a.wait_for_timeout(2500)
        # layar penyusup dan kru di malam hari harus sama persis, kecuali letak "Kamu"
        def rupa(x): return x.evaluate("()=>{const k=document.querySelector('#py-isi').cloneNode(true);k.querySelector('#py-atur').remove();const n=[...k.querySelectorAll('.py-orang')];n.forEach(o=>o.remove());return k.innerHTML+n.length+document.documentElement.className}")
        cek(rupa(d) == rupa(e), "malam: layar Penjaga Teko dan Penyusup sama persis di luar kartu intip"); g0 = sum(v["n"] for v in json.loads(kirim("/hitung")[1]).values())
        for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "3-malam-10-orang-" + nm)
        a.click(".py-orang[data-k='4']"); a.click("#py-kunci"); a.wait_for_selector("text=tidak bisa dipilih kali ini"); cek("teman" not in a.inner_text("#py-isi").lower(), "menunjuk teman sendiri ditolak dengan kalimat yang netral")
        pilih(a, 6); pilih(b, 0); pilih(c, 0); pilih(d, 9); a.wait_for_timeout(500); cek(fase(b) == "malam" and "Tunggu sampai pagi" in b.inner_text("#py-pesan"), "sudah mengetuk: menunggu, tidak ada tanda siapa yang belum"); cek(rupa(c) == rupa(d), "sesudah mengunci pun layarnya sama untuk semua peran")
        if GAMBAR: a.screenshot(path=str(GAMBAR / "4-malam-terkunci-gelap-390.png"))
        no = G()["no"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=no, p_kursi=k) for i, k in ((5, 6), (6, 1), (7, 1), (8, 1), (9, 1))]; pilih(e, 6); tunggu(hp, "pagi")
        cek("Semua sehat" in a.inner_text("h2:not(.gm-dialog h2)") or "sehat" in a.inner_text("#py-isi h2").lower(), "malam pertama 10 orang: belum ada yang sakit"); cek("Rara: PENYUSUP" in tahan(c), "Pencicip membaca hasilnya lewat intip"); cek("PENYUSUP" not in tahan(b), "kru tidak mendapat apa-apa")
        tunggu(hp, "debat", 14); a.wait_for_timeout(2000)
        for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "5-debat-" + nm)
        cek(a.locator("#py-tuan").is_visible() and not b.locator("#py-tuan").is_visible(), "alat tuan rumah hanya di HP tuan rumah"); a.click("[data-aksi=tambah]"); a.wait_for_timeout(500); cek(a.inner_text("#py-jam") >= "2:40", "tambah 1 menit: " + a.inner_text("#py-jam"))
        b.click("[data-aksi=reaksi][data-n='0']"); a.wait_for_selector(".py-gelembung", timeout=8000); cek(True, "reaksi sampai ke HP lain")
        for x in (a, b, c): x.click("#py-siap"); x.wait_for_timeout(250)
        cek("(3 dari 6)" in c.inner_text("#py-siap").lower(), "siap memilih dihitung: " + c.inner_text("#py-siap")); no = G()["no"]; [titip(i, "py_siap", p_ruang=rid, p_nomor=no) for i in (5, 6, 7)]; tunggu(hp, "pilih"); a.wait_for_timeout(2300)
        for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "6-pilih-" + nm)
        pilih(a, None); [pilih(x, 0) for x in (b, c, d)]; pilih(e, 1); no = G()["no"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=no, p_kursi=k) for i, k in ((5, 1), (6, 0), (7, 0), (8, 0), (9, -1))]; tunggu(hp, "putusan"); a.wait_for_timeout(4200)
        cek("KAMU DISURUH PULANG" in a.inner_text("#py-isi h2").upper(), "suara dibuka bersamaan"); [rapi(x, "7-putusan-" + nm) for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740"))]
        cek("penyusup" not in b.inner_text("#py-isi").lower(), "peran yang pulang tidak dibuka"); tunggu(hp, "malam", 16); a.wait_for_timeout(2300); cek("TEBAK PENYUSUPNYA" in a.inner_text("#py-isi h2").upper(), "yang sudah pulang mendapat tebakan"); rapi(a, "8-malam-sudah-pulang-gelap-390"); pilih(a, 4)
        # sinyal putus, muat ulang, kembali dari lobi
        b.context.mode = "putus"; b.wait_for_selector("#py-putus:not([hidden])", timeout=25000); b.context.mode = ""; b.wait_for_selector("#py-putus[hidden]", state="attached", timeout=25000); cek(True, "sinyal putus diberi tahu lalu pulih sendiri")
        b.reload(); b.wait_for_selector(".py-isi", timeout=9000); cek(True, "muat ulang: kembali ke kursi yang sama"); b.click("#kembali"); b.click("[data-ruang=kembali]"); b.wait_for_selector(".py-isi", timeout=9000)
        sql("update py_seats set dilihat = now() - interval '1 minute' where seat = 9"); sql("update py_games set batas = now()"); tunggu(hp, "pagi"); a.wait_for_timeout(300); a.click("#py-atur summary"); a.wait_for_timeout(200); rapi(a, "9-alat-tuan-rumah-gelap-390"); a.click("#py-atur [data-ruang=lepas][data-k='9']"); a.click(".gm-tanya .btn:not(.ghost)"); a.wait_for_timeout(700); cek(G()["hidup"][9] is False, "tuan rumah melepas kursi yang lama hilang")
        sql("update py_games set fase = 'pilih', pilih = array_fill(null::smallint, array[10]), hidup = '{f,t,t,t,t,f,t,f,f,f}', batas = now() + interval '30 seconds', no = no + 1"); sql("update py_rooms set versi = versi + 1"); tunggu([b, c, d, e], "pilih")
        for x in (b, c, d): pilih(x, 4)
        pilih(e, 1); titip(6, "py_ketuk", p_ruang=rid, p_nomor=G()["no"], p_kursi=4); tunggu(hp, "tamat"); a.wait_for_timeout(3500)
        cek("KRU MENANG" in b.inner_text("#py-isi h2").upper() and "Malam 1" in b.inner_text(".py-cerita").replace("MALAM", "Malam"), "tamat: pemenang, semua peran, dan ringkasan malam"); [rapi(x, "10-tamat-" + nm, True) for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740"))]
        cek(b.locator("#py-akhir .btn").first.is_disabled(), "bukan tuan rumah: menunggu dulu"); a.click("#py-akhir [data-aksi=lagi]"); [x.wait_for_selector("#py-kursi", timeout=9000) for x in hp]; cek(True, "main lagi: semua kembali ke ruang yang sama")
        for x, nm in zip(hp, "abcde"): cek(not bersih(x.galat), f"HP {nm}: 0 galat {bersih(x.galat)[:3]}")
        h = json.loads(kirim("/hitung")[1]); print("JAWABAN:", json.dumps({f: {"n": v["n"], "ms": round(v["ms"] / v["n"], 1), "maks": round(v["maks"]), "bait": round(v["bait"] / v["n"])} for f, v in h.items()})); br.close()
finally:
    web.terminate(); srv.terminate()
print("GAGAL: " + "; ".join(gagal) if gagal else "SEMUA LULUS")
sys.exit(bool(gagal))
