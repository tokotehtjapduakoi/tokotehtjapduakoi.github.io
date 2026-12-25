# Uji layar pendorong belanja: nota 24 jam, coba sekali, kabar dekat, Semeja. Halaman asli; Supabase ditiru di sini, Jendral online memakai aturan server asli di PGlite.
# Dari akar repo: python _uji/uji_pendorong.py <tampilan|semua|semeja> [folder gambar]     (perlu playwright, Edge, dan PGlite di _uji/node_modules)
import datetime, json, pathlib, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
BAGIAN = sys.argv[1] if len(sys.argv) > 1 else "tampilan"
GAMBAR = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
PORT, UID, gagal, lolos = 8841, "11111111-1111-4111-8111-111111111111", [], 0
UKURAN = """(akar)=>{const d=document.querySelector(akar);return {lebar:document.documentElement.scrollWidth-innerWidth,
  dalam:d.scrollWidth-d.clientWidth,
  tombol:[...d.querySelectorAll('button,a')].filter(b=>b.getClientRects().length&&!b.closest('.jd-tangan,.dm-papan,.es-papan,#ct-papan')).map(b=>[b.innerText.slice(0,24),Math.round(b.getBoundingClientRect().height*10)/10,b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
  teks:[...d.querySelectorAll('*')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,30))}}"""


def cek(ok, pesan):
    global lolos
    print(("ok   " if ok else "GAGAL ") + pesan, flush=True)
    if ok: lolos += 1
    else: gagal.append(pesan)


def rapi(pg, nama, akar="#app"):
    if akar.startswith("dialog"): pg.evaluate("a => Promise.all(document.querySelector(a).getAnimations().map(x => x.finished))", akar)  # dialog membesar saat dibuka: ukur sesudah diam
    u = pg.evaluate(UKURAN, akar)
    cek(u["lebar"] <= 0 and u["dalam"] <= 0 and not u["tombol"] and not u["teks"], f"{nama}: tidak melebar, tombol >= 44, teks >= 14 {'' if u['lebar'] <= 0 and u['dalam'] <= 0 and not u['tombol'] and not u['teks'] else u}")
    if GAMBAR: GAMBAR.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(GAMBAR / f"{nama}.png"))


def sesi(uid):
    s = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000,
         "user": {"id": uid, "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
    return f"localStorage.setItem('kolamkoi-auth', {json.dumps(json.dumps(s))});"


KEPALA = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range"}


# k = {cap, nota (jam lalu) atau None, tamu, rpc}: isi server tiruan, boleh diubah di tengah uji
def buka(br, game, lebar, tinggi, tema, k, alamat="", siap="", **lain):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain); k.setdefault("baca", 0)
    ctx.add_init_script("for(const x of ['dm','es','ct','jd','ld','bk','ll','psg','pk','sl','sd','ut','ck','cgk','gp','wk','jm','prk'])localStorage.getItem(x+'-tutor')||localStorage.setItem(x+'-tutor','1');" + ("" if k.get("tamu") else sesi(k.get("uid", UID))) + siap)

    tunda = k.setdefault("tunda", [])

    def jawab(r):
        u, m = r.request.url, re.search(r"/rest/v1/rpc/(\w+)", r.request.url)
        if k.get("putus"): return r.abort()
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=KEPALA)
        if "/kk_cap_log" in u:
            k["baca"] += 1
            if k.get("lambat"): return tunda.append((r, u))
            if r.request.method == "HEAD": return r.fulfill(status=200, headers={**KEPALA, "content-range": f"*/{k['cap']}"})
            at = k.get("nota") is not None and datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=k["nota"])
            return r.fulfill(status=200, content_type="application/json", headers=KEPALA, body=json.dumps([{"at": at.isoformat()}] if at else []))
        if m and k.get("rpc"):
            st, b = k["rpc"]("/rpc/" + m[1], r.request.post_data or "{}", k["uid"]); return r.fulfill(status=st, content_type="application/json", body=b, headers=KEPALA)
        r.fulfill(status=200, content_type="application/json", body='{"ok":false,"alasan":"nota"}' if m else "[]", headers=KEPALA)
    ctx.route("**/*supabase.co/**", jawab)
    ctx.route("**/fonts.g*/**", lambda r: r.continue_())
    pg = ctx.new_page(); pg.galat = []
    pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/{game}/{alamat}"); pg.wait_for_selector(".gm-lobi, .gm-hasil", state="attached"); pg.wait_for_timeout(700)
    return pg


def badan(pg): return pg.evaluate("document.body.className")
def tampilan(pg): pg.locator("[data-aksi=bidak]:visible,[data-aksi=arena]:visible,[data-aksi=tampilan]:visible").first.click(); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(350)
def tutup(pg): pg.locator("dialog[open] .gm-dialog-aksi .btn").last.click(); pg.wait_for_timeout(250)
def lawan(pg): pg.click("[data-aksi=komputer]"); pg.wait_for_selector(".gm-hasil", state="attached"); pg.wait_for_timeout(500)


# Empat Sejajar lawan komputer mudah sampai kartu hasil keluar, lewat ketukan sungguhan
def habiskan(pg):
    for i in range(160):
        if pg.locator(".gm-hasil").is_visible(): return
        b = pg.locator(".es-kol")
        if b.count(): b.nth(i * 3 % 7).dispatch_event("click")
        pg.wait_for_timeout(120)


def bagian_tampilan(br):
    for tema, w, h in (("dark", 390, 844), ("light", 320, 568)):
        n = f"{'gelap' if tema == 'dark' else 'terang'}-{w}"
        k = dict(cap=3, nota=2); pg = buka(br, "dam", w, h, tema, k); cek(k["baca"] == 3, f"dam {n}: 3 pembacaan saat dibuka (total cap, cap bulan ini, nota), dapat {k['baca']}")
        tampilan(pg); cek(pg.locator("[data-kos][aria-disabled]").count() == 0 and pg.locator(".gm-kos-coba").count() == 0, f"dam {n}: nota hari ini, tidak ada yang terkunci")
        cek(bool(re.search(r"Terbuka sampai (besok )?pukul \d\d\.\d\d WITA", pg.inner_text("[data-kos=emas]"))), f"dam {n}: tertulis batasnya"); rapi(pg, f"1-nota-dialog-{n}", "dialog[open]")
        pg.click("[data-kos=koi]"); pg.click("[data-kos=pernis]"); pg.click("[data-kos=emas]"); cek("gm-a-emas" in badan(pg) and "dm-b-pernis" in badan(pg) and "gm-ef-meriah" in badan(pg), f"dam {n}: arena, bidak, efek terpasang")
        cek(pg.evaluate("document.activeElement.dataset.kos") == "emas", f"dam {n}: fokus tetap di pilihan"); tutup(pg)
        rapi(pg, f"1-nota-lobi-{n}"); lawan(pg); rapi(pg, f"1-nota-papan-{n}")
        k["nota"] = None; pg.wait_for_timeout(200); cek("gm-a-emas" in badan(pg), f"dam {n}: di tengah permainan tidak berganti")
        pg.reload(); pg.wait_for_timeout(700); cek("gm-a-asli" in badan(pg) and "dm-b-koi" in badan(pg), f"dam {n}: sesudah habis kembali ke permanen terakhir"); cek(not pg.galat, f"dam {n}: 0 galat {pg.galat[:2]}"); pg.context.close()

        k = dict(cap=2, nota=None); pg = buka(br, "empat-sejajar", w, h, tema, k); tampilan(pg); pg.locator(".gm-kos-coba").first.scroll_into_view_if_needed(); rapi(pg, f"2-coba-dialog-{n}", "dialog[open]")
        pg.click("[aria-label='Coba Arena Aula Emas untuk 1 permainan']"); cek("Dicoba untuk 1 permainan" in pg.inner_text("[data-kos=emas]") and "gm-a-emas" in badan(pg), f"empat {n}: Emas Koi dicoba"); rapi(pg, f"2-coba-dipilih-{n}", "dialog[open]"); tutup(pg)
        jatah = pg.evaluate("localStorage.kk_game_jatah||''"); lawan(pg); rapi(pg, f"2-coba-papan-{n}"); cek(not jatah and '"empat-sejajar":1' in pg.evaluate("localStorage.kk_game_jatah"), f"empat {n}: jatah terpotong satu seperti biasa")
        pg.reload(); pg.wait_for_timeout(600); pg.click("[data-aksi=lanjut]"); pg.wait_for_timeout(400); cek("gm-a-emas" in badan(pg), f"empat {n}: muat ulang lalu Lanjutkan masih permainan yang sama")
        habiskan(pg); cek(pg.locator(".gm-hasil").is_visible(), f"empat {n}: permainan selesai"); pg.wait_for_timeout(500)
        d = pg.locator(".gm-dekat"); cek(d.count() == 1 and bool(re.match(r"Kurang 1 cap lagi untuk ", d.inner_text())), f"empat {n}: kabar dekat {d.all_inner_texts()}"); pg.locator(".gm-hasil").scroll_into_view_if_needed(); rapi(pg, f"3-dekat-{n}")
        pg.click("[data-aksi=lagi]"); pg.wait_for_timeout(500); cek("gm-a-emas" not in badan(pg), f"empat {n}: main lagi, tampilan kembali sendiri")
        habiskan(pg); pg.wait_for_timeout(300); cek(pg.locator(".gm-dekat").count() == 0, f"empat {n}: kabar dekat hanya sekali sehari")
        pg.goto(pg.url.split("#")[0]); pg.wait_for_timeout(600); tampilan(pg); cek(pg.locator("[aria-label='Coba Arena Aula Emas untuk 1 permainan']").count() == 0 and "Sudah pernah dicoba" in pg.inner_text("[data-kos=emas]"), f"empat {n}: tidak bisa dicoba lagi sesudah muat ulang")
        cek(not pg.galat, f"empat {n}: 0 galat {pg.galat[:2]}"); pg.context.close()

        k = dict(cap=0, nota=2); pg = buka(br, "catur", w, h, tema, k); tampilan(pg); rapi(pg, f"1-nota-catur-{n}", "dialog[open]"); pg.click("[data-kos=riak]"); pg.click("[data-kos=pernis]"); cek("ct-a-riak" in badan(pg) and "ct-b-pernis" in badan(pg) and "ct-ef-6" in badan(pg), f"catur {n}: nota membuka arena, bidak, efek"); tutup(pg)
        lawan(pg); pg.wait_for_timeout(1500); rapi(pg, f"1-nota-catur-papan-{n}"); cek(not pg.galat, f"catur {n}: 0 galat {pg.galat[:2]}"); pg.context.close()
        k = dict(cap=0, tamu=True); pg = buka(br, "catur", w, h, tema, k); tampilan(pg); pg.click("[aria-label='Coba Bidak Kopitiam untuk 1 permainan']"); cek("ct-b-kopitiam" in badan(pg) and k["baca"] == 0, f"catur {n}: tamu bisa mencoba, tanpa pembacaan"); rapi(pg, f"2-coba-catur-{n}", "dialog[open]"); tutup(pg)
        lawan(pg); pg.click("#kembali"); pg.wait_for_timeout(400); pg.click("[data-aksi=komputer]"); pg.click("text=Mulai baru"); pg.wait_for_timeout(500); cek("ct-b-polos" in badan(pg), f"catur {n}: mulai baru = kembali"); cek(not pg.galat, f"catur {n} tamu: 0 galat {pg.galat[:2]}"); pg.context.close()


def bagian_semua(br):
    # Arena dipilih lewat namanya (daun): urutan kelompok di dialog berbeda per game.
    for g in ("balik-kartu cangkulan catur congklak dam empat-sejajar gaple jendral juragan-mahakam lima-lampion ludo pasangan perang-kapal petak-kolam solitaire sudoku ular-tangga warna-kedai").split():
        k = dict(cap=0, nota=2); pg = buka(br, g, 320, 568, "light", k); tampilan(pg); n = pg.locator("[data-kos]").count()
        pg.locator("[data-kos=daun]").click(); rapi(pg, f"4-{g}", "dialog[open]"); cek(n >= 6 and pg.locator("[data-kos][aria-disabled]").count() == 0 and re.search(r"(gm|ct)-a-daun", badan(pg)) and not pg.galat, f"{g}: semua terbuka, bisa dipilih, 0 galat {pg.galat[:2]}"); pg.context.close()
    for g in ("dam", "catur"):  # jawaban server datang sesudah dialog dibuka
        k = dict(cap=0, nota=2, lambat=True); pg = buka(br, g, 390, 844, "dark", k); tampilan(pg); awal = pg.locator("[data-kos][aria-disabled]").count(); pg.locator("[data-kos]").nth(2).focus(); k["lambat"] = False
        at = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=2)).isoformat()
        for r, u in k["tunda"]: r.fulfill(status=200, content_type="application/json", headers={**KEPALA, "content-range": "*/0"}, body="" if r.request.method == "HEAD" else json.dumps([{"at": at}]))
        pg.wait_for_timeout(3500); cek(awal > 0 and pg.locator("[data-kos][aria-disabled]").count() == 0 and pg.evaluate("[...document.querySelectorAll('[data-kos]')].indexOf(document.activeElement)") == 2 and not pg.galat, f"{g}: nota datang terlambat, dialog yang terbuka ikut terbuka, fokus tetap {awal, pg.galat[:2]}"); pg.context.close()
    k = dict(cap=0, putus=True); pg = buka(br, "dam", 390, 844, "dark", k); tampilan(pg); cek(pg.locator(".gm-kos-coba").count() > 0 and not [x for x in pg.galat if x.startswith("PAGE")], "sinyal putus: dialog tetap jalan, tidak ada galat halaman"); pg.context.close()


def bagian_semeja(br):
    srv = subprocess.Popen(["node", str(AKAR / "_uji" / "jendral_rpc.mjs")], stdout=subprocess.PIPE, encoding="utf8")
    try:
        info = json.loads(srv.stdout.readline())

        def kirim(jalur, isi="", siapa=""):
            try:
                with urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{info['port']}{jalur}", isi.encode(), {"x-uji": siapa}, method="POST")) as r: return r.status, r.read().decode()
            except urllib.error.HTTPError as e: return e.code, e.read().decode()

        def sql(q): st, b = kirim("/sql", q); assert st == 200, b
        def nota(i): sql(f"insert into kk_cap_log(member_id,hari,nota) values ('{info['id'][i]}',current_date,'N{i}')")

        def tamatkan():  # kursi 0 tinggal satu kartu 2: sekali keluar, dua yang lain dituntaskan server
            letak = [5] * 52; letak[12] = 0
            for c, p in ((0, 1), (1, 1), (13, 2), (14, 2)): letak[c] = p
            sql(f"update jr_hands set letak='{{{','.join(map(str, letak))}}}', giliran=null, wajib=null, meja=null, meja_dari=null, tembak=false, jawab=null, lewat=array_fill(false,array[3]), selesai='{{0,1,2}}', korban=null, tamat=true, tumpukan='[]', catatan='[]', no=no+20, batas=null")
            sql("update jr_rooms set versi=versi+1, status='selesai'")

        def belum(jalur, isi, siapa): return (404, '{"code":"PGRST202","message":"tidak ada"}') if "kk_semeja" in jalur else kirim(jalur, isi, siapa)
        orang = lambda i, w, h, tema, rpc=kirim, **l: (lambda k: buka(br, "jendral", w, h, tema, k, **l))(dict(cap=0, nota=None, uid=info["id"][i], rpc=rpc))

        def bersama(ada, nama, rpc=kirim):
            sql("delete from jr_rooms"); sql("delete from kk_cap_log"); [nota(i) for i in ada]
            a = orang(0, 390, 844, "dark", rpc); a.click("#jd-online [data-ruang=pilih]"); a.click("[data-ruang=buat][data-n='3']"); a.wait_for_selector("#jd-kode-besar"); kode = a.inner_text("#jd-kode-besar").strip()
            b = orang(1, 320, 568, "light", rpc, alamat="?ruang=" + kode); b.wait_for_selector("#jd-kursi"); a.wait_for_timeout(2700); ajak = [x.locator(".gm-semeja-ajak").count() for x in (a, b)]
            if nama == "ya": rapi(a, "5-semeja-ajakan-gelap-390"); b.locator(".gm-semeja-ajak").scroll_into_view_if_needed(); rapi(b, "5-semeja-ajakan-terang-320")
            a.click("[data-ruang=tambah]"); a.wait_for_selector("[data-ruang=mulai]:not([disabled])"); a.click("[data-ruang=mulai]")
            for x in (a, b): x.wait_for_selector(".jd-meja")
            a.wait_for_timeout(2600); meja = ["gm-semeja" in badan(x) for x in (a, b)]
            if nama == "ya": rapi(a, "6-semeja-meja-gelap-390"); rapi(b, "6-semeja-meja-terang-320")
            tamatkan()
            for x in (a, b): x.wait_for_selector("#jd-hasil:not([hidden])", timeout=15000)
            a.wait_for_timeout(1500)
            if nama == "ya": rapi(a, "7-semeja-pesta-gelap-390"); rapi(b, "7-semeja-pesta-terang-320")
            kabar = [x.locator(".gm-semeja-kabar").count() for x in (a, b)]; teks = a.inner_text("body") + b.inner_text("body"); galat = [g for x in (a, b) for g in x.galat if "404" not in g]
            return a, b, ajak, meja, kabar, teks, galat

        a, b, ajak, meja, kabar, teks, galat = bersama([0, 1], "ya"); cek(ajak == [1, 1] and meja == [True, True] and kabar == [1, 1] and not galat, f"semua punya nota: ajakan, arena, pesta di dua HP {ajak, meja, kabar, galat}")
        cek("gm-a-asli" not in badan(a).split(), "arena Semeja menggantikan arena sendiri"); a.click("#kembali"); a.wait_for_timeout(500); a.click("[data-aksi=mulai]"); a.wait_for_timeout(700); cek("gm-semeja" not in badan(a) and "gm-a-asli" in badan(a), "main lawan komputer sesudahnya: arena sendiri kembali"); a.context.close(); b.context.close()
        a, b, ajak, meja, kabar, teks, galat = bersama([0], "tidak"); cek(ajak == [1, 1] and meja == [False, False] and kabar == [0, 0] and not galat, f"satu orang tanpa nota: meja biasa di dua HP {ajak, meja, kabar, galat}")
        cek(not re.search(r"belum (klaim|belanja|punya nota)|semeja", teks, re.I), "satu orang tanpa nota: layar tidak menyebut apa pun"); a.context.close(); b.context.close()
        a, b, ajak, meja, kabar, teks, galat = bersama([0, 1], "belum", belum); cek(ajak == [0, 0] and meja == [False, False] and not galat, f"semeja.sql belum dipasang: jalan seperti biasa, tanpa ajakan {ajak, meja, galat}"); a.context.close(); b.context.close()
    finally: srv.kill()


web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(1)
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge"); {"tampilan": bagian_tampilan, "semua": bagian_semua, "semeja": bagian_semeja}[BAGIAN](br); br.close()
finally: web.kill()
print(f"{lolos} lolos, {len(gagal)} gagal"); sys.exit(bool(gagal))
