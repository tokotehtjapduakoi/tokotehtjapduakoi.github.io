# Uji layar lawan komputer Mahjong 4 Pemain: halaman asli + aturan server asli di PGlite. Tidak menyentuh database asli.
# Dari akar repo: python _uji/uji_mahjong_komputer.py [folder gambar]     (perlu playwright, Edge, dan npm install di _uji)
import json, pathlib, re, socket, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
rpc = subprocess.Popen(["node", str(AKAR / "_uji" / "mahjong_rpc.mjs")], stdout=subprocess.PIPE, encoding="utf8")
gagal = []


def cek(ok, pesan):
    print(("ok   " if ok else "GAGAL ") + pesan)
    if not ok: gagal.append(pesan)


try:
    info = json.loads(rpc.stdout.readline())

    def kirim(jalur, isi):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{info['port']}{jalur}", isi.encode(), method="POST")) as r: return r.status, r.read().decode()
        except urllib.error.HTTPError as e: return e.code, e.read().decode()

    def sql(q):
        st, b = kirim("/sql", q); assert st == 200, b
        return json.loads(b)

    def buka(br, lebar, tinggi, tema, lama=False):
        ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, device_scale_factor=2, has_touch=True)
        sesi = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000,
                "user": {"id": info["id"], "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
        ctx.add_init_script(f"localStorage.setItem('kolamkoi-auth', {json.dumps(json.dumps(sesi))})")

        def jawab(r):
            m = re.search(r"/rest/v1/rpc/(\w+)", r.request.url)
            if not m or r.request.method == "OPTIONS": return r.fulfill(status=200, content_type="application/json", body="null", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
            if lama and m[1] == "mh_room_bot": st, b = 404, '{"code":"PGRST202","message":"Could not find the function"}'
            else: st, b = kirim("/rpc/" + m[1], r.request.post_data or "{}")
            if lama: b = re.sub(r',?"(bot|komputer)":(true|false)', "", b).replace("{,", "{")
            r.fulfill(status=st, content_type="application/json", body=b, headers={"access-control-allow-origin": "*"})
        ctx.route("**/*supabase.co/**", jawab)
        ctx.route(re.compile(r"https://fonts\."), lambda r: r.continue_())
        pg = ctx.new_page(); pg.galat = []
        pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append(str(e)))
        pg.on("dialog", lambda d: d.accept())
        pg.goto(f"http://127.0.0.1:{PORT}/kolam/mahjong4/"); pg.wait_for_selector("#buat, #mulai, .aku", timeout=15000)
        pg.evaluate("window.dengar=[];for(const k of ['tik','taruh','bagus','bagi','salah','menang','kalah']){const f=GameRangka.Bunyi[k];GameRangka.Bunyi[k]=function(){dengar.push(k);return f.apply(this,arguments)}};0")
        return ctx, pg

    def rapi(pg, nama):
        u = pg.evaluate("""()=>({lebar:Math.max(document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.tangan')].map(t=>t.scrollWidth-t.clientWidth)),
          tombol:[...document.querySelectorAll('#app button')].filter(b=>b.getClientRects().length).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
          teks:[...document.querySelectorAll('#app *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&/komputer/i.test(e.textContent)&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,40))})""")
        cek(u["lebar"] <= 0 and not u["tombol"] and not u["teks"], f"{nama}: tidak melebar, tombol >= 44 px, teks komputer >= 14 px {u if u['lebar'] > 0 or u['tombol'] or u['teks'] else ''}")
        if GAMBAR: GAMBAR.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(GAMBAR / f"{nama}.png"), full_page=True)

    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        for nama, l, t, tema in (("gelap-390", 390, 844, "dark"), ("terang-320", 320, 640, "light"), ("putar-740", 740, 360, "dark")):
            sql("delete from mh_rooms")
            ctx, pg = buka(br, l, t, tema)
            cek("Kursi kosong bisa diisi komputer" in pg.inner_text("#app"), f"{nama}: lobi memberi tahu ada komputer")
            pg.click("#buat"); pg.wait_for_selector("#mulai")
            cek(pg.is_disabled("#mulai") and pg.locator("#lepas-kom").count() == 0, f"{nama}: sendirian belum bisa mulai")
            rapi(pg, f"{nama}-1-room-kosong")
            for n in (2, 3, 4):
                pg.click("#tambah-kom"); pg.wait_for_selector(f"text=Pemain ({n}/4)")
            cek(pg.locator("#tambah-kom").count() == 0, f"{nama}: penuh, tombol tambah hilang")
            rapi(pg, f"{nama}-2-room-komputer")
            pg.click("#lepas-kom"); pg.wait_for_selector("text=Pemain (3/4)"); pg.click("#tambah-kom"); pg.wait_for_selector("text=Pemain (4/4)")
            pg.click("#mulai"); pg.wait_for_selector(".tangan.bisa")
            cek(pg.locator(".lawan", has_text="komputer").count() == 3, f"{nama}: tiga lawan ditandai komputer")
            pg.wait_for_timeout(700); pg.locator(".tangan.bisa .u4").first.click(force=True); pg.wait_for_timeout(300)   # gambar ulang: ubin baru harus tetap terlihat
            u = pg.evaluate("""()=>{const a=[...document.querySelectorAll('.tangan.bisa .u4')],r=a.map(e=>e.getBoundingClientRect()),n=r.length-1;return {n:n+1,kanan:r[n].left>r[n-1].right,sejajar:Math.abs(r[n].bottom-r[n-1].bottom)<2,terang:getComputedStyle(a[n]).opacity}}""")
            cek(u == {"n": 14, "kanan": True, "sejajar": True, "terang": "1"}, f"{nama}: ubin baru terlihat di ujung kanan tangan {u}")
            b = pg.evaluate("dengar"); cek(b[0] == "bagi" and "tik" in b and not {"kalah", "menang", "salah"} & set(b), f"{nama}: bunyi ubin dibagikan dan ubin dipilih {b}")
            rapi(pg, f"{nama}-3-meja-awal"); pg.evaluate("dengar.length=0")
            mulai, buang = time.time(), 0
            while time.time() - mulai < (20 if l == 390 else 10):   # main lewat ketukan sungguhan, komputer jalan sendiri
                if pg.locator(".hasil-tangan").count(): break
                if pg.locator("[data-a=lewat]").count(): pg.locator("[data-a=lewat]").click(force=True, timeout=2000)
                elif pg.locator(".tangan.bisa .u4").count():
                    u = pg.locator(".tangan.bisa .u4").last; u.click(force=True, timeout=2000)
                    if pg.locator("#buang").count(): pg.locator("#buang").click(force=True, timeout=2000); buang += 1
                pg.wait_for_timeout(250)
            n = sql("select coalesce(sum(cardinality(discards) + jsonb_array_length(melds)), 0)::int n from mh_hand_seats where seat > 0")[0]["n"]
            cek(n >= 3, f"{nama}: komputer jalan sendiri ({n} langkah, orang membuang {buang} kali dalam {time.time() - mulai:.0f} dtk)")
            b = pg.evaluate("dengar"); cek(b.count("taruh") > buang and "salah" not in b, f"{nama}: bunyi buanganku dan buangan komputer {b}")
            rapi(pg, f"{nama}-4-meja-jalan"); pg.evaluate("dengar.length=0")
            # komputer kursi 1 menang dari tembok
            sql("update mh_hand_seats set melds = '[]', concealed = array['k1','k2','k3','b4','b5','b6','d7','d8','d9','k5','k6','k7','w3','w3'] where seat = 1")
            sql("update mh_hands set phase = 'buang', turn = 1, last_draw = 'w3', kong_draw = false, claims = '{}', eligible = '{}', result = null, deadline = now() + interval '40 seconds'")
            sql("update mh_rooms set version = version + 1, updated_at = now()")
            pg.wait_for_selector(".hasil-tangan", timeout=8000); pg.wait_for_timeout(900)
            cek("si " in pg.inner_text(".hasil-tangan h2").lower(), f"{nama}: hasil menyebut komputer yang menang")
            b = pg.evaluate("dengar"); cek("kalah" in b and "menang" not in b, f"{nama}: bunyi kalah {b}")
            pg.click("#gm-bisu"); cek(pg.get_attribute("#gm-bisu", "aria-pressed") == "true" and pg.evaluate("GameRangka.Bunyi.bisu"), f"{nama}: tombol bisu jalan di meja")
            rapi(pg, f"{nama}-5-komputer-menang")
            pg.click("#keluar"); pg.wait_for_selector("#buat")
            cek(sql("select status from mh_rooms")[0]["status"] == "batal", f"{nama}: Akhiri room menutup room")
            cek(not pg.galat, f"{nama}: 0 galat {pg.galat[:3]}")
            ctx.close()
        sql("delete from mh_rooms")
        ctx, pg = buka(br, 390, 844, "light", lama=True)
        cek("komputer" not in pg.inner_text("#app").lower(), "SQL belum dipasang: lobi tidak menawarkan komputer")
        pg.click("#buat"); pg.wait_for_selector("#mulai")
        cek(pg.locator("#tambah-kom").count() == 0 and "tunggu minimal 1 teman" in pg.inner_text("#mulai").lower(), "SQL belum dipasang: tombol komputer tidak muncul")
        cek(not pg.galat, f"SQL belum dipasang: 0 galat {pg.galat[:3]}")
        ctx.close(); br.close()
finally:
    web.terminate(); rpc.terminate()
print("GAGAL: " + "; ".join(gagal) if gagal else "SEMUA LULUS")
sys.exit(bool(gagal))
