# Uji hak papan Juragan Mahakam (kotak gratis, sungai terkunci) di halaman asli; Supabase ditiru di sini, database asli tidak tersentuh.
# Dari akar repo: python _uji/uji_juragan_papan.py [folder gambar]     (perlu playwright dan Edge)
import datetime, json, pathlib, re, subprocess, sys, time
from playwright.sync_api import sync_playwright

AKAR, PORT, gagal = pathlib.Path(__file__).resolve().parent.parent, 8960 + int(time.time()) % 30, []
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
KEPALA = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range"}
SESI = {"access_token": "uji", "refresh_token": "uji", "token_type": "bearer", "expires_in": 360000, "expires_at": int(time.time()) + 360000,
        "user": {"id": "11111111-1111-4111-8111-111111111111", "aud": "authenticated", "email": "uji@uji.id", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}


def cek(ok, pesan, ket=""):
    print(("ok   " if ok else "GAGAL ") + pesan + ("" if ok else f"  {ket}"), flush=True); ok or gagal.append(pesan)


# k = {tamu} atau {cap, nota (jam lalu)}: isi server tiruan, boleh diubah di tengah uji. simpan = isi localStorage awal.
def buka(br, k, lebar=390, tinggi=844, simpan={}, **lain):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, has_touch=True, **lain); k.setdefault("tunda", [])
    isi = {"jm-tutor": 1, **simpan, **({} if k.get("tamu") else {"kolamkoi-auth": SESI})}
    ctx.add_init_script("if(!localStorage.getItem('jm-tutor'))for(const [a,b] of Object.entries(%s))localStorage.setItem(a,JSON.stringify(b));" % json.dumps(isi))

    def jawab(r):
        if r.request.method != "OPTIONS" and "/kk_cap_log" in r.request.url:
            if k.get("lambat") and r.request.method == "HEAD": return k["tunda"].append(r)
            return cap(r)
        r.fulfill(status=200, content_type="application/json", headers=KEPALA, body="[]")

    def cap(r):
        if r.request.method == "HEAD": return r.fulfill(status=200, headers={**KEPALA, "content-range": f"*/{k['cap']}"})
        at = k.get("nota") is not None and datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=k["nota"])
        r.fulfill(status=200, content_type="application/json", headers=KEPALA, body=json.dumps([{"at": at.isoformat()}] if at else []))
    k["lepas"] = lambda: (k.update(lambat=False), [cap(r) for r in k["tunda"]])
    ctx.route("**/*supabase.co/**", jawab)
    # laptop yang sibuk bukan HP lemah: ukuran fps awal tidak boleh memicu mode ringan di sini
    ctx.route("**/assets/gerak.js*", lambda r: r.fulfill(status=200, content_type="text/javascript", body=(AKAR / "assets/gerak.js").read_text("utf8").replace("/ 1000) < 40)", "/ 1000) < -1)")))
    pg = ctx.new_page(); pg.galat = []
    pg.on("console", lambda m: m.type == "error" and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/juragan-mahakam/"); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(700)
    return pg


def dialog(pg): pg.click("[data-aksi=tampilan]"); pg.wait_for_selector("dialog.gm-kos[open]"); pg.wait_for_timeout(300)
def tutup(pg): pg.locator("dialog.gm-kos .gm-dialog-aksi .btn").click(); pg.wait_for_timeout(150)
def ket(pg, x="sungai"): return pg.inner_text(f"[data-kos={x}]")
def papan(pg):  # papan yang benar-benar terpasang sesudah gambarnya siap
    pg.wait_for_selector("#jm-papan")
    pg.wait_for_selector(".jm-maket .jm-papan:not(:has(.jm-tata)), body:not(.jm-maket) .jm-sungai", state="attached", timeout=30000)
    return pg.evaluate("document.body.classList.contains('jm-m-sungai')?'sungai':document.body.classList.contains('jm-m-kotak')?'kotak':'datar'")
def main(pg): pg.click("[data-level=mudah]"); pg.wait_for_timeout(200); b = pg.locator("dialog[open] >> text=Mulai baru"); b.count() and b.click(); return papan(pg)
def ganti(pg): pg.locator(".jm-lain summary").count() and pg.click(".jm-lain summary"); pg.click("[data-aksi=papan]"); pg.wait_for_timeout(200); return papan(pg)
def macet(br):  # keadaan layar saat sebuah langkah uji tidak bisa jalan
    pg = br.contexts[-1].pages[0]; print("MACET", pg.galat, pg.evaluate("[document.body.className,document.documentElement.className,(document.querySelector('#jm-panel')||document.querySelector('#app')).innerText.slice(0,300)]"), flush=True)
def usai(pg, nama): cek(not pg.galat, nama + ": 0 galat", pg.galat[:3]); pg.context.close()
def lobi(pg): pg.click("#kembali") if pg.locator("#kembali").count() else pg.go_back(); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(150)


def uji(br):
    for w, h in ((390, 844), (320, 568)):
        n = f"tamu {w}"; pg = buka(br, dict(tamu=True), w, h); dialog(pg)
        cek(pg.locator("[data-kos=sungai][aria-disabled]").count() == 1 and "Butuh 10 cap" in ket(pg) and "Sedang dipakai" in ket(pg, "kotak"), f"{n}: sungai terkunci, kotak dipakai", ket(pg))
        pg.dispatch_event("[data-kos=sungai]", "click"); cek("jm-b-sungai" not in pg.evaluate("document.body.className"), f"{n}: mengetuk yang terkunci tidak memasang apa pun")
        u = pg.evaluate("(()=>{const d=document.querySelector('dialog.gm-kos');return [d.scrollWidth-d.clientWidth,[...d.querySelectorAll('button')].filter(b=>b.offsetHeight<44||b.scrollWidth>b.clientWidth+1).length,[...d.querySelectorAll('[data-kos=kotak] img,[data-kos=sungai] img')].filter(i=>i.naturalWidth).length]})()"); cek(u == [0, 0, 2], f"{n}: dialog rapi, dua gambar contoh terbaca", u)
        pg.locator("[data-kos=sungai]").scroll_into_view_if_needed()
        if GAMBAR: GAMBAR.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(GAMBAR / f"dialog-{w}.png"))
        pg.click("[aria-label='Coba Papan Sungai untuk 1 permainan']"); cek("Dicoba untuk 1 permainan" in ket(pg), f"{n}: coba sekali", ket(pg)); tutup(pg)
        cek(main(pg) == "sungai", f"{n}: permainan percobaan memakai sungai"); cek(ganti(pg) == "datar" and ganti(pg) == "sungai", f"{n}: ke papan datar dan kembali, percobaan belum habis")
        pg.reload(); pg.wait_for_timeout(600); pg.click("[data-aksi=lanjut]"); cek(papan(pg) == "sungai", f"{n}: muat ulang lalu Lanjutkan, masih permainan yang sama")
        lobi(pg); cek(main(pg) == "kotak", f"{n}: permainan baru kembali ke kotak"); lobi(pg); dialog(pg)
        cek("Sudah pernah dicoba" in ket(pg) and pg.locator("[aria-label='Coba Papan Sungai untuk 1 permainan']").count() == 0, f"{n}: tidak bisa dicoba lagi", ket(pg)); usai(pg, n)

    pg = buka(br, dict(cap=9)); dialog(pg); cek("kurang 1" in ket(pg), "9 cap: masih terkunci, kurang 1", ket(pg)); usai(pg, "9 cap")
    pg = buka(br, dict(cap=10)); dialog(pg); pg.click("[data-kos=sungai]"); cek("Sedang dipakai" in ket(pg) and "Terbuka" not in ket(pg), "10 cap: terbuka permanen"); tutup(pg); cek(main(pg) == "sungai", "10 cap: main di sungai")
    pg.reload(); pg.wait_for_timeout(800); pg.click("[data-aksi=lanjut]"); cek(papan(pg) == "sungai", "10 cap: tetap sungai sesudah muat ulang"); cek(ganti(pg) == "datar", "10 cap: pindah ke datar")
    lobi(pg); dialog(pg); pg.click("[data-kos=kotak]"); tutup(pg); cek(main(pg) == "kotak", "memilih papan di Tampilan membatalkan papan datar")
    lobi(pg); dialog(pg); pg.click("[data-kos=kolam]"); tutup(pg); cek(main(pg) == "datar" and pg.locator(".jm-bingkai[data-dunia=kolam]").count() == 1, "memilih arena: papan datar dengan arenanya")
    cek(ganti(pg) == "kotak" and pg.locator("[data-dunia]").count() == 0, "papan maket tidak ditempeli arena"); usai(pg, "10 cap")

    for x in ("kotak", "sungai"):
        n = f"arena tersimpan, lalu {x}"; pg = buka(br, dict(cap=10), simpan={"jm-arena": "lampion"}); cek(main(pg) == "datar" and pg.locator(".jm-bingkai[data-dunia=lampion]").count() == 1, f"{n}: mulai di papan datar dengan arenanya")
        lobi(pg); dialog(pg); cek("papan datar" in ket(pg, "asli"), f"{n}: tertulis arena tampil di papan datar"); pg.click(f"[data-kos={x}]")
        cek("Sedang dipakai" in ket(pg, x) and "Sedang dipakai" in ket(pg, "asli") and "gm-a-asli" in pg.evaluate("document.body.className"), f"{n}: papan dipakai, arena kembali Bawaan"); tutup(pg); cek(main(pg) == x and pg.locator("[data-dunia]").count() == 0, f"{n}: main di {x}")
        pg.reload(); pg.wait_for_timeout(800); pg.click("[data-aksi=lanjut]"); cek(papan(pg) == x, f"{n}: tetap {x} sesudah muat ulang"); usai(pg, n)
    k = dict(cap=10, lambat=True); pg = buka(br, k, simpan={"jm-arena": "lampion"}); main(pg); k["lepas"](); pg.wait_for_selector(".jm-bingkai[data-dunia=lampion]", timeout=15000); cek(papan(pg) == "datar", "jumlah cap datang terlambat: arena tersimpan menyusul di papan datar"); usai(pg, "arena terlambat")
    pg = buka(br, dict(tamu=True)); dialog(pg); pg.click("[aria-label='Coba Arena Lampion Mahakam untuk 1 permainan']"); tutup(pg); cek(main(pg) == "datar" and pg.locator("[data-dunia=lampion]").count() == 1, "arena dicoba sekali: papan datar"); lobi(pg); cek(main(pg) == "kotak", "arena selesai dicoba: kembali ke kotak"); usai(pg, "coba arena")
    # notanya habis 40 detik lagi
    t = time.time(); k = dict(cap=0, nota=24 - 40 / 3600); pg = buka(br, k); dialog(pg); cek(bool(re.search(r"Terbuka sampai .*WITA", ket(pg))), "nota 24 jam: terbuka dengan batas waktu", ket(pg)); pg.click("[data-kos=sungai]"); tutup(pg); cek(main(pg) == "sungai", "nota 24 jam: main di sungai")
    pg.wait_for_timeout(max(0, 43 - (time.time() - t)) * 1000); k["nota"] = None; cek(ganti(pg) == "datar" and ganti(pg) == "sungai", "nota habis di tengah permainan: papan tidak berganti"); lobi(pg); cek(main(pg) == "kotak", "nota habis: permainan berikutnya kotak"); usai(pg, "nota")

    for nama, k in (("tamu", dict(tamu=True)), ("0 cap", dict(cap=0))):
        pg = buka(br, k, simpan={"jm-bentuk": "sungai", "jm-bentuk-24": "sungai"}); cek(main(pg) == "kotak", f"penyimpanan diubah tangan ({nama}): tetap kotak"); usai(pg, "diubah tangan " + nama)

    k = dict(cap=10, lambat=True); pg = buka(br, k, simpan={"jm-bentuk": "sungai"}); awal = main(pg); k["lepas"](); pg.wait_for_selector(".jm-m-sungai", timeout=15000); cek(awal == "kotak" and papan(pg) == "sungai", "jumlah cap datang terlambat: sungai menyusul"); usai(pg, "cap terlambat")

    pg = buka(br, dict(cap=10), simpan={"jm-bentuk": "sungai"}, reduced_motion="reduce"); dialog(pg); cek(pg.locator("[data-kos=sungai]").count() == 0, "kurangi gerakan: pilihan papan disembunyikan"); tutup(pg); cek(main(pg) == "datar", "kurangi gerakan: papan datar"); usai(pg, "kurangi gerakan")
    pg = buka(br, dict(cap=10), simpan={"jm-bentuk": "sungai"}); main(pg); pg.evaluate("Gerak.ringan=()=>true;dispatchEvent(new Event('gerak-ringan'))"); pg.wait_for_timeout(300); cek(papan(pg) == "datar", "mode ringan menyala di tengah permainan: papan datar"); lobi(pg); dialog(pg); cek(pg.locator("[data-kos=sungai]").count() == 0, "mode ringan: pilihan papan disembunyikan"); usai(pg, "mode ringan")


# antrean bawaan server Python cuma 5: saat laptop sibuk, berkas ditolak dan tercatat sebagai galat palsu
web = subprocess.Popen([sys.executable, "-c", f"import http.server as h; h.ThreadingHTTPServer.request_queue_size = 128; h.ThreadingHTTPServer(('127.0.0.1', {PORT}), h.SimpleHTTPRequestHandler).serve_forever()"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(1)
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        try: uji(br)
        except Exception: macet(br); raise
        br.close()
finally: web.kill()
print(f"GAGAL {len(gagal)}: {gagal}" if gagal else "SEMUA LOLOS"); sys.exit(bool(gagal))
