# Uji layar Penyusup di Kedai: 5 HP sungguhan + 10 pemain titipan (15 orang), lalu meja 5 orang, lalu latihan lawan bot, halaman asli, aturan server asli di PGlite. Tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_penyusup_online.py [folder gambar] [rekam | utama | lima | latihan]     (tanpa pilihan = semua bagian; perlu playwright, Edge, dan PGlite di _uji/node_modules)
import json, pathlib, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
REKAM = "rekam" in sys.argv[2:]
BAGIAN = [x for x in ("utama", "lima", "latihan") if x in sys.argv[2:]] or ["utama", "lima", "latihan"]
PORT = 8832 + ["utama", "lima", "latihan"].index(BAGIAN[0])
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
        r = "{" + ",".join(str(x) for x in daftar + ["null"] * (15 - len(daftar))) + "}"; sql(f"update py_games set peran = '{r}'"); sql("update py_rooms set versi = versi + 1")
    def bersih(g): return [q for q in g if "ERR_FAILED" not in q and "Failed to load resource" not in q and "navigator.vibrate" not in q]

    with sync_playwright() as p:
        if REKAM:  # dua jendela berdampingan: kiri Penyusup (tuan rumah), kanan Tukang Ronda; delapan pemain lain titipan
            brs = [p.chromium.launch(channel="msedge", headless=False, args=[f"--window-position={40 + k * 480},40", "--window-size=420,930", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"]) for k in range(2)]
            vid = lambda i: dict(record_video_dir=str(GAMBAR / "vid" / str(i)), record_video_size={"width": 390, "height": 844}); hp, mulai = [], []
            for i in range(2):  # laptop yang sibuk memicu mode ringan di 1,5 detik pertama: muat ulang sampai lolos
                hp.append(buka(brs[i], i, 390, 844, "dark", **vid(i))); mulai.append(time.time())
                for _ in range(6):
                    hp[i].wait_for_timeout(2200)
                    if not hp[i].evaluate("document.documentElement.classList.contains('gm-ringan')"): break
                    hp[i].reload()
            a, b = hp; jeda = lambda d: a.wait_for_timeout(d); lain = range(2, 10)
            def lama(d=90): sql(f"update py_games set batas = now() + interval '{d} seconds'")  # laptop sibuk: fase tidak boleh keburu habis
            def titipan(fn, pilihan=None):
                g = G(); [titip(i, fn, p_ruang=rid, p_nomor=g["no"], **({} if pilihan is None else {"p_kursi": pilihan[i]})) for i in lain if g["hidup"][i]]
            jeda(1500); kode = buat(a); print("MULAI", round(time.time() - mulai[0], 1), round(time.time() - mulai[1], 1)); jeda(800)
            b.click("#py-online [data-ruang=pilih]"); b.fill("#py-kode", kode); b.click("#py-masuk button"); b.wait_for_selector("#py-kursi")
            for i in lain: titip(i, "py_ruang_masuk", p_kode=kode); jeda(200)
            jeda(2600); a.click("[data-ruang=mulai]"); tunggu(hp, "peran"); rid = sql("select id from py_rooms")[0]["id"]; peran([1, 6, 2, 3, 4, 5, 7, 8, 9, 11]); lama(); jeda(4400)
            for x in hp: t = x.locator("#py-intip").bounding_box(); x.mouse.move(t["x"] + 150, t["y"] + 60); x.mouse.down()
            jeda(2800); [x.mouse.up() for x in hp]; jeda(600); [x.click("#py-paham") for x in hp]; titipan("py_siap")
            def intip(x, d): t = x.locator("#py-intip"); t.scroll_into_view_if_needed(); t = t.bounding_box(); x.mouse.move(t["x"] + 150, t["y"] + 25); x.mouse.down(); jeda(d); x.mouse.up()
            for malam in (1, 2):
                tunggu(hp, "malam"); lama(); jeda(5200 if malam == 1 else 2200); a.click(f".py-orang[data-k='{8 if malam == 1 else 2}']"); b.click(".py-orang[data-k='0']"); jeda(600); a.click("#py-kunci"); b.click("#py-kunci"); jeda(900)
                titipan("py_ketuk", {2: 0, 3: 9, 4: 8, 5: 8, 6: 7, 7: -1, 8: 4, 9: 5} if malam == 1 else {2: 5, 3: 2, 4: 2, 5: 2, 6: 9, 7: 5, 8: 0, 9: 0}); tunggu(hp, "pagi"); lama(20); jeda(3600)
                if malam == 1: intip(b, 2600); jeda(500)
                a.click("[data-aksi=lanjut]"); tunggu(hp, "debat"); lama(110); jeda(2200); b.click("[data-aksi=reaksi][data-n='0']"); jeda(1200); a.click("[data-aksi=reaksi][data-n='1']"); jeda(2300); a.click("[data-aksi=lanjut]"); tunggu(hp, "pilih"); lama(); jeda(2200)
                ke = 9 if malam == 1 else 0; a.click(".py-orang[data-k='9']"); b.click(f".py-orang[data-k='{ke}']"); jeda(500); a.click("#py-kunci"); b.click("#py-kunci"); jeda(700)
                titipan("py_ketuk", {2: ke, 3: ke, 4: ke, 5: ke, 6: ke, 7: 1, 8: -1, 9: 0})
                if malam == 1: tunggu(hp, "putusan"); jeda(5200); a.click("[data-aksi=lanjut]")
            tunggu(hp, "tamat"); jeda(4200); [x.mouse.wheel(0, 520) for x in hp]; jeda(2600)
            print("ringan:", [x.evaluate("document.documentElement.classList.contains('gm-ringan')") for x in hp])
            for i, x in enumerate(hp): f = x.video.path(); x.context.close(); print("VIDEO", i, f)
            [x.close() for x in brs]; raise SystemExit(0)

        br = p.chromium.launch(channel="msedge")
        hp = []
        if "utama" in BAGIAN:
            t = buka(br, 0, 390, 844, "dark", tamu=True); rapi(t, "0-lobi-gelap-390"); t.click("#py-online [data-ruang=pilih]"); t.wait_for_selector("text=Masuk Kolam dulu"); rapi(t, "0-tamu"); cek(not t.galat, f"tamu: 0 galat {t.galat[:2]}"); t.context.close()
            t = buka(br, 0, 390, 844, "dark", tamu=True, alamat="?ruang=abcde"); t.wait_for_selector("text=ABCDE"); t.context.close()
            t = buka(br, 0, 390, 844, "light", mode="belum"); t.wait_for_selector("text=Main bareng belum dibuka"); cek(t.locator("[data-aksi=latihan]").count() == 3, "SQL belum dipasang: diberi tahu, latihan tetap ada"); t.context.close()

            a = buka(br, 0, 390, 844, "dark"); kode = buat(a); cek(bool(re.fullmatch(r"[A-HJ-NP-Z2-9]{5}", kode)), "ruang dibuat, kode " + kode); cek(a.locator("[data-ruang=mulai]").is_disabled(), "kurang dari 5: Mulai belum bisa ditekan")
            b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); c = buka(br, 2, 740, 360, "dark", "?ruang=" + kode); d = buka(br, 3, 390, 844, "light", "?ruang=" + kode); e = buka(br, 4, 390, 844, "dark", "?ruang=" + kode); hp = [a, b, c, d, e]
            for i in range(5, 15): titip(i, "py_ruang_masuk", p_kode=kode)
            for x in hp: x.wait_for_selector('#py-kursi li:nth-child(15)')
            a.click(".py-susunan summary"); cek(a.locator(".py-susunan li").count() == 12, "daftar peran 15 orang: 12 jenis"); rapi(a, "1-ruang-gelap-390", True); b.click(".py-susunan summary"); rapi(b, "1-ruang-terang-320", True); rapi(c, "1-ruang-putar-740", True)
            a.click("[data-ruang=mulai]"); rid = sql("select id from py_rooms")[0]["id"]; tunggu(hp, "peran"); peran([1, 12, 2, 3, 4, 1, 1, 5, 6, 7, 8, 9, 11, 12, 13]); a.wait_for_timeout(4500); cek(a.locator("#py-paham").is_disabled(), "belum mengintip: belum bisa lanjut")
            ka, kb, kc = tahan(a, "2-intip-penyusup-gelap-390"), tahan(b, "2-intip-kembar-terang-320"), tahan(c, "2-intip-pencicip-putar-740"); tahan(d); tahan(e)
            cek("PENYUSUP" in ka and "Wati" in ka and "SI KEMBAR" in kb and "Koko Hendra" in kb and "PENCICIP" in kc, "tahan = kartu peran sendiri terbuka, penyusup melihat temannya"); cek(all(x.locator("#py-kartu").count() == 0 and "Lidahmu tajam" not in x.content() for x in hp), "lepas = kartu hilang dari halaman")
            mulai = time.time(); h0 = json.loads(kirim("/hitung")[1]); a.wait_for_timeout(20000); h1 = json.loads(kirim("/hitung")[1]); n = h1["py_keadaan"]["n"] - h0["py_keadaan"]["n"]; print(f"TANYA: {n} panggilan / 5 HP / {time.time() - mulai:.0f} dtk = {n / 5 / (time.time() - mulai) * 60:.1f} per HP per menit, {h1['py_keadaan']['sama']} dari {h1['py_keadaan']['n']} jawaban kosong")
            for x in hp:
                if fase(x) == "peran": x.click("#py-paham")
            no = G()["no"]; [titip(i, "py_siap", p_ruang=rid, p_nomor=no) for i in range(5, 15) if G()["fase"] == "peran"]
            tunggu(hp, "malam"); a.wait_for_timeout(2500)
            # layar penyusup dan kru di malam hari harus sama persis, kecuali letak "Kamu"
            def rupa(x): return x.evaluate("()=>{const k=document.querySelector('#py-isi').cloneNode(true);k.querySelector('#py-atur').remove();const n=[...k.querySelectorAll('.py-orang')];n.forEach(o=>o.remove());return k.innerHTML+n.length+document.documentElement.className}")
            cek(rupa(d) == rupa(e), "malam: layar Penjaga Teko dan Penyamar sama persis di luar kartu intip"); g0 = sum(v["n"] for v in json.loads(kirim("/hitung")[1]).values())
            for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "3-malam-15-orang-" + nm)
            a.click(".py-orang[data-k='4']"); a.click("#py-kunci"); a.wait_for_selector("text=tidak bisa dipilih kali ini"); cek("teman" not in a.inner_text("#py-isi").lower(), "menunjuk teman sendiri ditolak dengan kalimat yang netral")
            d.evaluate("document.documentElement.style.zoom='1.3'"); rapi(d, '3-malam-15-orang-teks-besar'); d.evaluate("document.documentElement.style.zoom=''"); pilih(a, 8); pilih(b, 0); pilih(c, 0); pilih(d, 9); a.wait_for_timeout(500); cek(fase(b) == "malam" and "Tunggu sampai pagi" in b.inner_text("#py-pesan"), "sudah mengetuk: menunggu, tidak ada tanda siapa yang belum"); cek(rupa(c) == rupa(d), "sesudah mengunci pun layarnya sama untuk semua peran")
            if GAMBAR: a.screenshot(path=str(GAMBAR / "4-malam-terkunci-gelap-390.png"))
            no = G()["no"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=no, p_kursi=k) for i, k in ((5, 8), (6, 8), (7, 10), (8, 0), (9, 14), (10, -1), (11, 13), (12, 1), (13, 1), (14, 1))]; pilih(e, 8); tunggu(hp, "pagi")
            cek("Semua sehat" in a.inner_text("h2:not(.gm-dialog h2)") or "sehat" in a.inner_text("#py-isi h2").lower(), "malam pertama 15 orang: belum ada yang sakit"); cek("Rara: PENYUSUP" in tahan(c, "4-pagi-hasil-cicip-putar-740"), "Pencicip membaca hasilnya lewat intip"); cek("PENYUSUP" not in tahan(b), "Si Kembar tidak mendapat hasil siapa pun")
            tunggu(hp, "debat", 14); a.wait_for_timeout(2000)
            for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "5-debat-" + nm)
            cek(a.locator("#py-tuan").is_visible() and not b.locator("#py-tuan").is_visible(), "alat tuan rumah hanya di HP tuan rumah"); a.click("[data-aksi=tambah]"); a.wait_for_timeout(500); cek(a.inner_text("#py-jam") >= "2:40", "tambah 1 menit: " + a.inner_text("#py-jam"))
            b.click("[data-aksi=reaksi][data-n='0']"); a.wait_for_selector(".py-gelembung", timeout=8000); cek(True, "reaksi sampai ke HP lain")
            for x in (a, b, c): x.click("#py-siap"); x.wait_for_timeout(250)
            cek("(3 dari 8)" in c.inner_text("#py-siap").lower(), "siap memilih dihitung: " + c.inner_text("#py-siap")); no = G()["no"]; [titip(i, "py_siap", p_ruang=rid, p_nomor=no) for i in range(5, 10)]; tunggu(hp, "pilih"); a.wait_for_timeout(2300)
            for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740")): rapi(x, "6-pilih-" + nm)
            pilih(a, None); [pilih(x, 0) for x in (b, c, d)]; pilih(e, 1); no = G()["no"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=no, p_kursi=k) for i, k in ((5, 1), (6, 0), (7, 0), (8, 0), (9, 0), (10, 0), (11, 0), (12, -1), (13, -1), (14, -1))]; tunggu(hp, "putusan"); a.wait_for_timeout(4200)
            cek("KAMU DISURUH PULANG" in a.inner_text("#py-isi h2").upper(), "suara dibuka bersamaan"); [rapi(x, "7-putusan-" + nm) for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740"))]
            cek("penyusup" not in b.inner_text("#py-isi").lower(), "peran yang pulang tidak dibuka"); tunggu(hp, "malam", 16); a.wait_for_timeout(2300); cek("TEBAK PENYUSUPNYA" in a.inner_text("#py-isi h2").upper(), "yang sudah pulang mendapat tebakan"); rapi(a, "8-malam-sudah-pulang-gelap-390"); pilih(a, 4)
            # sinyal putus, muat ulang, kembali dari lobi
            b.context.mode = "putus"; b.wait_for_selector("#py-putus:not([hidden])", timeout=25000); b.context.mode = ""; b.wait_for_selector("#py-putus[hidden]", state="attached", timeout=25000); cek(True, "sinyal putus diberi tahu lalu pulih sendiri")
            b.reload(); b.wait_for_selector(".py-isi", timeout=9000); cek(True, "muat ulang: kembali ke kursi yang sama"); b.click("#kembali"); b.click("[data-ruang=kembali]"); b.wait_for_selector(".py-isi", timeout=9000)
            no = G()["no"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=no, p_kursi=k) for i, k in ((5, 11), (10, 7))]
            sql("update py_seats set dilihat = now() - interval '1 minute' where seat = 9"); sql("update py_games set batas = now()"); tunggu(hp, "pagi"); sql("update py_games set batas = now() + interval '60 seconds'"); a.wait_for_timeout(300); b.wait_for_timeout(1800); t = b.inner_text('#py-isi h2').upper(); cek(all(x in t for x in ('YOHANES', 'UCUP', 'KOKO HENDRA')), 'pagi: serangan, teh pahit, dan cakaran dalam satu kabar tanpa sebabnya: ' + t); [rapi(x, '9-pagi-tiga-orang-' + n) for x, n in ((b, 'terang-320'), (c, 'putar-740'))]; a.click("#py-atur summary"); a.wait_for_timeout(200); rapi(a, "9-alat-tuan-rumah-gelap-390"); a.click("#py-atur [data-ruang=lepas][data-k='9']"); a.click(".gm-tanya .btn:not(.ghost)"); a.wait_for_timeout(700); cek(G()["hidup"][9] is False, "tuan rumah melepas kursi yang lama hilang")
            def memilih(hidup, ke, lain):  # langsung ke fase memilih dengan orang yang tersisa
                sql("update py_games set fase = 'pilih', pilih = array_fill(null::smallint, array[15]), hidup = '{" + ",".join("t" if k in hidup else "f" for k in range(15)) + "}', batas = now() + interval '30 seconds', no = no + 1"); sql("update py_rooms set versi = versi + 1"); tunggu([b, c, d, e], "pilih"); b.wait_for_timeout(700)
                for x in (b, c, d): pilih(x, ke)
                pilih(e, 1); titip(12, "py_ketuk", p_ruang=rid, p_nomor=G()["no"], p_kursi=lain)
            memilih((1, 2, 3, 4, 12), 12, 4); tunggu(hp, "putusan"); a.wait_for_timeout(3500); cek("BATAL PULANG" in b.inner_text("#py-isi h2").upper() and "Pemilik Kedai" in b.inner_text(".py-tugas"), "Pemilik Kedai batal pulang dan ketahuan"); [rapi(x, "9-pemilik-batal-pulang-" + n) for x, n in ((a, "gelap-390"), (b, "terang-320"))]
            memilih((1, 2, 3, 4, 12), 4, 4); tunggu(hp, "tamat"); a.wait_for_timeout(3500)
            cek("KEDAI MENANG" in b.inner_text("#py-isi h2").upper() and "Malam 1" in b.inner_text(".py-cerita").replace("MALAM", "Malam"), "tamat: pemenang, semua peran, dan ringkasan malam"); [rapi(x, "10-tamat-" + nm, True) for x, nm in ((a, "gelap-390"), (b, "terang-320"), (c, "putar-740"))]
            cek(b.locator("#py-akhir .btn").first.is_disabled(), "bukan tuan rumah: menunggu dulu"); a.click("#py-akhir [data-aksi=lagi]"); [x.wait_for_selector("#py-kursi", timeout=9000) for x in hp]; cek(True, "main lagi: semua kembali ke ruang yang sama")
        if "lima" in BAGIAN:  # meja 5 orang
            sql("delete from py_rooms"); a = buka(br, 0, 390, 844, "dark"); kode = buat(a); b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); c = buka(br, 2, 740, 360, "dark", "?ruang=" + kode); tiga = [a, b, c]; hp += tiga; [x.wait_for_selector("#py-kursi") for x in tiga]; [titip(i, "py_ruang_masuk", p_kode=kode) for i in (3, 4)]
            a.wait_for_selector("#py-kursi li:nth-child(5)"); a.click("[data-ruang=mulai]"); tunggu(tiga, "peran"); rid = sql("select id from py_rooms")[0]["id"]; peran([1, 2, 10, 3, 8]); a.wait_for_timeout(5000); a.click(".py-susunan summary"); cek(a.locator(".py-susunan li").count() == 5, "5 orang: 5 jenis peran"); rapi(a, "11-lima-orang-daftar-peran-390", True); a.click(".py-susunan summary")
            tahan(a, "11-lima-orang-kartu-penyusup-390"); tahan(b, "11-lima-orang-kartu-pencicip-320"); tahan(c, "11-lima-orang-kartu-kasir-740"); [x.click("#py-paham") for x in tiga]; no = G()["no"]; [titip(i, "py_siap", p_ruang=rid, p_nomor=no) for i in (3, 4)]; tunggu(tiga, "malam"); a.wait_for_timeout(2400)
            [rapi(x, "11-lima-orang-malam-" + n) for x, n in ((a, "390"), (b, "320"), (c, "740"))]; pilih(a, 4); pilih(b, 0); c.click("#py-lewati"); no = G()["no"]; [titip(i, "py_ketuk", p_ruang=rid, p_nomor=no, p_kursi=k) for i, k in ((3, 1), (4, 0))]; tunggu(tiga, "pagi"); tunggu(tiga, "debat", 14); a.wait_for_timeout(2200); [rapi(x, "11-lima-orang-debat-" + n) for x, n in ((a, "390"), (b, "320"), (c, "740"))]
            a.click("[data-aksi=lanjut]"); tunggu(tiga, "pilih"); pilih(a, 1); pilih(b, 0); pilih(c, 0); titip(3, "py_ketuk", p_ruang=rid, p_nomor=G()["no"], p_kursi=0); tunggu(tiga, "tamat"); a.wait_for_timeout(3500); [rapi(x, "11-lima-orang-tamat-" + n, True) for x, n in ((a, "390"), (b, "320"), (c, "740"))]
        if "latihan" in BAGIAN:  # lawan bot sampai tamat untuk tiap pilihan jumlah orang
            for jumlah, ukuran in ((6, (390, 844, "light")), (10, (390, 844, "dark")), (15, (320, 568, "light"))):
                x = buka(br, 3, *ukuran); hp.append(x); x.click(f"[data-aksi=latihan][data-n='{jumlah}']"); kartu, pulang = set(), False; x.wait_for_selector(".py-i-peran")
                for langkah in range(90):
                    f = fase(x); pulang = pulang or (f == "debat" and not x.locator("#py-siap").count())
                    if f == "tamat": break
                    if f == "peran": kartu.add(tahan(x).split("\n")[0]); x.click("#py-paham")
                    elif f in ("malam", "pilih"):
                        if x.locator("#py-lewati:enabled").count(): x.click("#py-lewati")
                    elif f == "debat": x.wait_for_timeout(5000 if langkah < 9 else 300); (rapi(x, f"12-latihan-{jumlah}-orang-debat", True) if langkah < 9 else None); x.click("#py-siap" if x.locator("#py-siap").count() else "[data-aksi=lanjut]")
                    else: x.click("[data-aksi=lanjut]")
                    x.wait_for_function("f => !document.querySelector('.py-i-' + f)", arg=f, timeout=9000)
                cek(fase(x) == "tamat", f"latihan {jumlah} orang sampai tamat, peranku {kartu}, {'sempat pulang' if pulang else 'tidak pulang'}"); x.wait_for_timeout(2500); rapi(x, f"12-latihan-{jumlah}-orang-tamat", True)
        for nm, x in enumerate(hp, 1): cek(not bersih(x.galat), f"HP {nm}: 0 galat {bersih(x.galat)[:3]}")
        h = json.loads(kirim("/hitung")[1]); print("JAWABAN:", json.dumps({f: {"n": v["n"], "ms": round(v["ms"] / v["n"], 1), "maks": round(v["maks"]), "bait": round(v["bait"] / v["n"])} for f, v in h.items()})); br.close()
finally:
    web.terminate(); srv.terminate()
print("GAGAL: " + "; ".join(gagal) if gagal else "SEMUA LULUS")
sys.exit(bool(gagal))
