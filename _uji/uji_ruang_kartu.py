# Uji layar Gaple dan Cangkulan online: 3 HP, halaman asli, aturan server asli di PGlite. Tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_ruang_kartu.py gaple|cangkulan [folder gambar]     (perlu playwright, Edge, dan PGlite di _uji/node_modules atau di atasnya)
import json, pathlib, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAME = sys.argv[1]; GP = GAME == "gaple"; A = "gp" if GP else "ck"
GAMBAR = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
PORT = 8841 if GP else 8842
web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
srv = subprocess.Popen(["node", str(AKAR / "_uji" / "ruang_kartu_rpc.mjs")], stdout=subprocess.PIPE, encoding="utf8")
gagal = []; t0 = time.time()


def cek(ok, pesan):
    print(("ok   " if ok else "GAGAL ") + f"[{time.time() - t0:.0f}] " + pesan, flush=True)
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
        ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain); uid = info["id"][i]
        sesi = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000,
                "user": {"id": uid, "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
        ctx.add_init_script("localStorage.setItem('gp-tutor','1');localStorage.setItem('cgk-tutor','1');" + ("" if tamu else f"localStorage.setItem('kolamkoi-auth', {json.dumps(json.dumps(sesi))})"))
        ctx.mode = mode

        def jawab(r):
            m = re.search(r"/rest/v1/rpc/(\w+)", r.request.url); kepala = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
            if ctx.mode == "putus" and m: return r.abort()
            if not m or not m[1].startswith("mk_") or r.request.method == "OPTIONS": return r.fulfill(status=200, content_type="application/json", body="[]", headers=kepala)
            if ctx.mode == "belum": return r.fulfill(status=404, content_type="application/json", body='{"code":"PGRST202","message":"Could not find the function"}', headers=kepala)
            st, b = kirim("/rpc/" + m[1], r.request.post_data or "{}", uid); r.fulfill(status=st, content_type="application/json", body=b, headers=kepala)
        ctx.route("**/*supabase.co/**", jawab)
        pg = ctx.new_page(); pg.galat = []
        pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
        pg.goto(f"http://127.0.0.1:{PORT}/kolam/{GAME}/{alamat}"); pg.wait_for_selector("h1"); pg.wait_for_selector(f".gm-lobi, .{A}-meja")
        return pg

    def rapi(pg, nama):
        u = pg.evaluate("""(a)=>({lebar:document.documentElement.scrollWidth-innerWidth,
          tombol:[...document.querySelectorAll('#app button,#app a')].filter(b=>b.getClientRects().length&&!b.closest('.'+a+'-tangan,.'+a+'-meja')).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
          teks:[...document.querySelectorAll('#app *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,40)),
          suntik:document.querySelectorAll('.'+a+'-kursi b b,.mk-kursi-ruang b b,ol b b').length})""", A)
        cek(u["lebar"] <= 0 and not u["tombol"] and not u["teks"] and not u["suntik"], f"{nama}: tidak melebar, tombol >= 44, teks >= 14, nama tidak jadi HTML {u if u['lebar'] > 0 or u['tombol'] or u['teks'] else ''}")
        if GAMBAR: GAMBAR.mkdir(parents=True, exist_ok=True); pg.evaluate(f"document.querySelector('#{A}-mainan')?.scrollIntoView({{block:'start',behavior:'instant'}})"); pg.screenshot(path=str(GAMBAR / f"{GAME}-{nama}.png"))

    def usai(pg): return pg.locator(f"#{A}-hasil").is_visible()

    def jalan(pg):  # satu giliran lewat ketukan sungguhan
        pg.evaluate("""(gp)=>{const q=s=>document.querySelector(s);
          if(gp){const u=q('.gp-utama [data-aksi=sambung]');if(u)return u.click();const b=q('.gp-balok.gp-bisa');if(b)return b.click();const l=q('.gp-utama [data-aksi=lewat]');if(l&&!l.disabled)l.click();return}
          if(q('[data-aksi=petunjuk]').disabled)return;const b=q('.ck-kartu.ck-bisa');if(b)b.click();q('#ck-utama').click()}""", GP)

    def mainkan(hp, detik, henti=lambda: False):
        t = time.time()
        while time.time() - t < detik and not all(usai(p) for p in hp) and not henti():
            for p in hp: jalan(p)
            hp[0].wait_for_timeout(120)

    def keadaan(): return sql("select s, no from mk_hands")[0]
    def susun(**ubah):  # keadaan meja diganti, nomor melompat: HP harus langsung ke keadaan baru
        s = {**keadaan()["s"], **ubah}
        sql("update mk_hands set s = $j$" + json.dumps(s) + "$j$::jsonb, no = no + 20, catatan = '[]', batas = now() + interval '30 seconds'"); sql("update mk_rooms set versi = versi + 1")
    def samakan(hp, ket):  # yang tampil di tiap HP = keadaan server
        for _ in range(30):
            ok = banding(hp)
            if all(ok): break
            hp[0].wait_for_timeout(300)
        cek(all(ok), ket + ": tangan dan jumlah di tiap HP sama dengan server")
    def banding(hp):
        s = keadaan()["s"]; ok = []
        for i, pg in enumerate(hp):
            ada = pg.evaluate(f"()=>[...document.querySelectorAll('.{'gp-balok:not(.gp-hilang)' if GP else 'ck-kartu'}')].map(e=>+e.dataset.c).sort((a,b)=>a-b)"); ok.append(ada == sorted(s["tangan"][i]))
            jml = pg.evaluate(f"()=>[...document.querySelectorAll('.{A}-kursi')].map(e=>[+e.dataset.p,+e.querySelector('.{A}-jml span').textContent])"); ok += [x[1] == len(s["tangan"][(x[0] + i) % s["n"]]) for x in jml]
        return ok

    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        t = buka(br, 0, 390, 844, "dark", tamu=True); t.click("#mk-online [data-ruang=pilih]"); t.wait_for_selector("text=Masuk Kolam dulu"); rapi(t, "0-tamu"); cek(not t.galat, f"tamu: 0 galat {t.galat[:2]}"); t.context.close()
        t = buka(br, 0, 390, 844, "dark", mode="belum"); t.wait_for_timeout(500); cek(t.locator("#mk-online").count() == 0 and t.locator("[data-aksi=mulai]").count() == 3, "SQL belum dipasang: tombol online hilang, lawan komputer tetap ada"); t.context.close()
        t = buka(br, 0, 390, 844, "light", "?ruang=ZZZZZ"); t.wait_for_selector("text=Ruang tidak ditemukan"); rapi(t, "0-kode-salah"); t.context.close()

        a = buka(br, 0, 390, 844, "dark"); rapi(a, "1-lobi"); a.click("#mk-online [data-ruang=pilih]"); a.wait_for_selector("[data-ruang=buat]"); rapi(a, "1-buat"); a.click("[data-ruang=buat][data-n='4']"); a.wait_for_selector("#mk-kode-besar"); kode = a.inner_text("#mk-kode-besar").strip()
        cek(bool(re.fullmatch(r"[A-HJ-NP-Z2-9]{5}", kode)), "ruang dibuat, kode " + kode)
        b = buka(br, 1, 320, 568, "light", "?ruang=" + kode, reduced_motion="reduce"); b.wait_for_selector("#mk-kursi")
        c = buka(br, 2, 740, 360, "dark"); c.click("#mk-online [data-ruang=pilih]"); c.fill("#mk-kode", kode.lower()); c.click("#mk-masuk button"); c.wait_for_selector("#mk-kursi")
        hp = (a, b, c); a.wait_for_selector("#mk-kursi li:nth-child(3):not(.mk-kosong)"); a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); rapi(a, "2-ruang"); rapi(b, "2-ruang-320")
        a.click("[data-ruang=mulai]"); mulai = time.time()
        for x in hp: x.wait_for_selector(f".{A}-meja")
        cek([x.locator(".gp-balok" if GP else ".ck-kartu").count() for x in hp] == [7, 7, 7], "tiap HP memegang 7 miliknya sendiri")
        mainkan(hp, 40, lambda: keadaan()["no"] > 5); n1 = keadaan()["no"]; cek(n1 > 5, f"permainan maju lewat ketukan ({n1} langkah)")
        for x, nm in zip(hp, ("gelap-390", "terang-320", "putar-740")): rapi(x, "3-meja-" + nm)
        b.evaluate("document.querySelectorAll('[data-ruang=reaksi]')[1].click()"); a.wait_for_selector(".mk-balon", timeout=8000); cek(True, "reaksi sampai ke HP lain")
        if GAMBAR: a.screenshot(path=str(GAMBAR / f"{GAME}-4-reaksi.png"))

        c.context.mode = "putus"; c.wait_for_selector("#mk-putus:not([hidden])", timeout=15000); c.context.mode = ""; c.wait_for_selector("#mk-putus", state="hidden", timeout=15000); cek(True, "sinyal putus diberi tahu, lalu pulih sendiri")
        a.reload(); a.wait_for_selector(f".{A}-meja", timeout=9000); cek(True, "muat ulang kembali ke meja yang sama")

        # hampir selesai: kursi 0 tinggal satu langkah
        if GP: susun(batas=50, ronde=2, skor=[5, 5, 12, 9], tangan=[[8], [27, 26], [25], [24, 21]], rantai=[{"c": 1, "a": 0, "b": 1, "p": 1}], pertama=1, ujung=[0, 1], wajib=-1, giliran=0, keluar=[], kosong=[[], [], [], []], hasil=None, tamat=False)
        else: susun(tangan=[[14, 15], [16, 30], [2, 3], [17, 18]], tumpuk=[50, 4, 45], buang=[], meja=[], gambar=-1, awal=0, antre=[0, 1, 2, 3], giliran=0, lewat=[], selesai=[], tamat=False)
        a.wait_for_timeout(2600); samakan(hp, "sesudah melompat")
        if not GP:  # 0 memimpin hati, 1 ikut, 2 harus nyangkul
            a.evaluate("document.querySelector('.ck-kartu[data-c=\"14\"]').click();document.querySelector('#ck-utama').click()"); b.wait_for_selector("#ck-utama.ck-belum, .ck-bisa", timeout=9000); b.wait_for_selector("[data-aksi=petunjuk]:not([disabled])", timeout=9000); jalan(b)
            c.wait_for_selector("#ck-utama.ck-gali", timeout=9000); rapi(c, "5-cangkul-740"); c.click("#ck-utama"); a.wait_for_selector(".ck-tanda:has-text('Nyangkul')", timeout=9000); a.wait_for_timeout(500); rapi(a, "5-lawan-nyangkul"); a.wait_for_timeout(4500)
            s = keadaan()["s"]; cek(s["tumpuk"] == [] and 50 in s["tangan"][2] and 45 in s["tangan"][2], "kartu cangkulan masuk ke tangan yang benar")
            mainkan(hp, 6, lambda: False)
            susun(tangan=[[14], [16], [17], [18]], tumpuk=[], buang=[], meja=[], gambar=-1, awal=0, antre=[0, 1, 2, 3], giliran=0, lewat=[], selesai=[], tamat=False); a.wait_for_timeout(1500)
        mainkan(hp, 30); cek(all(usai(x) for x in hp), f"kartu hasil tampil di semua HP ({time.time() - mulai:.0f} dtk)"); a.wait_for_timeout(2500)
        for x, nm in zip(hp, ("gelap-390", "terang-320", "putar-740")): rapi(x, "6-hasil-" + nm)
        if GP:
            cek(a.locator("#mk-ronde").count() == 1 or keadaan()["s"]["tamat"], "antar ronde ada hitungan ke ronde berikutnya")
            if not keadaan()["s"]["tamat"]:
                a.wait_for_selector("#gp-hasil[hidden]", state="attached", timeout=20000); a.wait_for_timeout(2300); cek(keadaan()["s"]["ronde"] == 3, "ronde berikutnya dibagi sendiri"); samakan(hp, "ronde baru")
                susun(ronde=4, skor=[5, 49, 12, 9], tangan=[[8], [27, 26], [25], [24, 21]], rantai=[{"c": 1, "a": 0, "b": 1, "p": 1}], pertama=1, ujung=[0, 1], wajib=-1, giliran=0, keluar=[], kosong=[[], [], [], []], hasil=None, tamat=False)
                a.wait_for_timeout(2600); mainkan(hp, 20); a.wait_for_timeout(2500); rapi(a, "7-tamat"); cek(keadaan()["s"]["tamat"], "permainan tamat sesudah melewati batas titik")
        cek(b.locator("[data-ruang=lagi]").is_disabled(), "bukan tuan rumah: menunggu dulu")
        a.click("[data-ruang=lagi]")
        for x in hp: x.wait_for_selector(f"#{A}-hasil[hidden]", state="attached", timeout=9000)
        a.wait_for_timeout(3000); samakan(hp, "main lagi di ruang yang sama")

        # diam dua kali = dijalankan komputer, lalu kembali
        s = keadaan()["s"]; sql("update mk_seats set diam = 2 where seat = 1"); sql("update mk_rooms set versi = versi + 1"); b.wait_for_selector("#mk-hadir:not([hidden])", timeout=9000); a.wait_for_selector(".mk-pergi", timeout=9000); rapi(b, "8-kembali-320"); b.click("#mk-hadir"); b.wait_for_selector("#mk-hadir", state="hidden", timeout=9000); cek(True, "dijalankan komputer, lalu Aku kembali")
        c.click("[data-ruang=keluar]"); c.click(".gm-tanya .btn:not(.ghost)"); c.wait_for_selector("[data-aksi=mulai]", timeout=9000); a.wait_for_timeout(3000); cek(sql("select count(*)::int n from mk_seats where member_id is not null")[0]["n"] == 2, "keluar di tengah: kursinya diteruskan komputer")
        simpanan = a.evaluate("()=>Object.keys(localStorage).filter(k=>/simpan|rekor/.test(k))"); cek(not simpanan, f"online tidak menulis simpanan atau rekor {simpanan}")
        for x, nm in zip(hp, "abc"):
            g = [y for y in x.galat if "ERR_FAILED" not in y and "Failed to load resource" not in y]; cek(not g, f"HP {nm}: 0 galat {g[:3]}")
        # lawan komputer tetap jalan seperti biasa
        c.click("[data-aksi=mulai]"); c.wait_for_selector(f".{A}-meja"); mainkan([c], 5); cek(c.locator("[data-aksi=ulang]").count() == 1 and c.locator(".mk-reaksi").count() == 0, "lawan komputer tetap jalan tanpa bagian online"); br.close()
finally:
    web.kill(); srv.kill()
print("SEMUA LULUS" if not gagal else f"{len(gagal)} GAGAL: {gagal}"); sys.exit(bool(gagal))
