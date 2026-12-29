# Uji layar Juragan Mahakam Klasik: satu permainan lawan komputer dari lobi sampai layar akhir, di dua ukuran HP.
# Dari akar repo: python _uji/uji_juragan_klasik_layar.py [folder potret]     (perlu playwright + Edge; Supabase dijawab tiruan)
# Lewat antrean laptop: python "C:/1.SEMUA YANG DIBUKA/ALAT/antri.py" python _uji/uji_juragan_klasik_layar.py
# Yang dicek: Klasik bawaan, Cepat masih bisa dimulai, satu berkas Klasik hilang jatuh ke Cepat, jatah terpakai satu, tamat, muat ulang di tengah lalu lanjut,
# 0 galat konsol, tidak melebar, teks >= 14 px (juga teks di dalam SVG sesudah skala), tombol >= 44 px, dua tampilan papan.
import functools, http.server, json, pathlib, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright
AKAR = pathlib.Path(__file__).resolve().parent.parent
POTRET = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Diam(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Diam, directory=str(AKAR))); threading.Thread(target=web.serve_forever, daemon=True).start()
gagal = []
def cek(ok, p):
    print("ok   " if ok else "GAGAL", p, flush=True)
    if not ok: gagal.append(p)
TEKS_KECIL = """() => {
  const tampak = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 2 && !e.closest('[hidden]');
  const html = [...document.querySelectorAll('#app *, dialog[open] *')].filter(e => !e.closest('svg') && tampak(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(e => e.className + ':' + e.textContent.trim().slice(0, 24) + ':' + getComputedStyle(e).fontSize);
  const svg = [...document.querySelectorAll('#app svg text')].filter(e => tampak(e) && parseFloat(getComputedStyle(e).fontSize) * e.getCTM().a < 13.95).map(e => e.textContent + ':' + (parseFloat(getComputedStyle(e).fontSize) * e.getCTM().a).toFixed(1));
  return html.concat(svg);
}"""
# 40 petak di seluruh papan memang kecil: keterangan yang sama ada di tampilan dekat dengan petak besar
TOMBOL_KECIL = """() => [...document.querySelectorAll('#app button, #app a.back, dialog[open] button')].filter(e => !e.closest('.jk-papan:not(.jk-dekat) .jk-ubin')).filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]')).filter(e => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map(e => (e.textContent.trim() || e.className || e.id).slice(0, 24) + ':' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))"""
MELEBAR = "() => document.documentElement.scrollWidth - innerWidth"
KELUAR = """() => [...document.querySelectorAll('#app .jk-kursi, #app .jk-papan, #app .jm-panel, #app .jm-panel .btn, #app .jk-alat .btn, #app .gm-pilih .btn')].filter(e => e.getClientRects().length).filter(e => { const r = e.getBoundingClientRect(); return r.left < -9 || r.right > innerWidth + 9 || e.scrollWidth > e.clientWidth + 1; }).map(e => (e.className + ':' + e.textContent.trim().slice(0, 20)))"""
def ukur(pg, apa):
    k, t, m, x = pg.evaluate(TEKS_KECIL), pg.evaluate(TOMBOL_KECIL), pg.evaluate(MELEBAR), pg.evaluate(KELUAR)
    cek(not k and not t and m <= 0 and not x, f"{apa}: teks >= 14, tombol >= 44, tidak melebar {'' if not k and not t and m <= 0 and not x else (k, t, m, x)}")
def tutup_dialog(pg):
    for _ in range(3):
        d = pg.locator("dialog[open]")
        if not d.count(): return
        pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
def status(pg):
    return pg.evaluate("""() => { const q = (s) => document.querySelector(s); if (q('#jk-hasil') && !q('#jk-hasil').hidden) return 'tamat'; if (q('#jk-kartu.jk-buka [data-kl=kartu]')) return 'kartu';
      const p = q('#jk-panel'); return p && !p.classList.contains('jm-diam') && p.querySelector('[data-kl-l]:not(:disabled)') ? 'giliran' : ''; }""")
def putaran(pg): return pg.evaluate("() => { const m = /Putaran (\\d+) dari (\\d+)/.exec(document.querySelector('#jk-panel header').textContent); return m ? [+m[1], +m[2]] : null; }")
def main(br, lebar, tinggi, skema, tenang, lawan, level, nama):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, has_touch=True, color_scheme=skema, reduced_motion="reduce" if tenang else "no-preference", device_scale_factor=2)
    ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*"}))
    pg = ctx.new_page(); galat = []
    pg.on("pageerror", lambda e: galat.append(str(e))); pg.on("console", lambda m: m.type == "error" and "vibrate" not in m.text and galat.append(m.text))
    pg.goto(f"http://127.0.0.1:{web.server_port}/kolam/juragan-mahakam/"); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(400); tutup_dialog(pg)
    cek(pg.get_attribute('[data-aksi="versi"][data-v="klasik"]', "aria-pressed") == "true" and pg.locator('[data-kl="mulai"][data-level]').count() == 3, f"{nama}: lobi terbuka di versi Klasik")
    pg.click('[data-aksi="versi"][data-v="klasik"]'); pg.wait_for_selector('[data-kl="mulai"]'); pg.wait_for_timeout(250); tutup_dialog(pg)
    cek(pg.locator('[data-aksi="tampilan"]').count() == 0 and "bangkrut" not in pg.inner_text(".gm-lobi").lower(), f"{nama}: lobi Klasik tanpa tombol Tampilan dan tanpa mode sampai bangkrut")
    ukur(pg, f"{nama} lobi Klasik")
    pg.click(f'[data-kl="lawan"][data-v="{lawan}"]'); pg.click(f'[data-kl="mulai"][data-level="{level}"]'); pg.wait_for_selector("#jk-panel [data-kl-l]", timeout=15000)
    jatah = pg.evaluate("JSON.parse(localStorage.getItem('kk_game_jatah') || '{}')")
    cek((jatah.get("n") or {}).get("juragan-mahakam") == 1 and pg.evaluate("localStorage.getItem('jm-simpan')") is None and pg.evaluate("!!localStorage.getItem('jm-klasik-simpan')"), f"{nama}: satu jatah terpakai, simpanan di kunci Klasik saja")
    cek(pg.locator(".jk-kursi").count() == lawan + 1 and pg.locator(".jk-papan.jk-dekat").count() == 1 and pg.locator(".jm-bingkai, .gm-arena-hias").count() == 0, f"{nama}: {lawan + 1} kartu juragan, tampilan mendekat jadi bawaan, arena versi Cepat tidak ikut")
    sudah_ukur = sudah_muat = False; klik = 0; sisi = set(); akhir = time.time() + 900; fase = set()
    while time.time() < akhir:
        st = status(pg)
        if st == "tamat": break
        if st == "kartu":
            if not sudah_ukur: ukur(pg, f"{nama} kartu terbuka")
            pg.click('#jk-kartu [data-kl="kartu"]'); pg.wait_for_timeout(120); continue
        if st != "giliran": pg.wait_for_timeout(70); continue
        pt = putaran(pg); pos = pg.evaluate("() => +document.querySelector('#jk-ubin button:last-child').dataset.klT"); sisi.add("sudut" if pos % 10 == 0 else pos // 10)
        tb = pg.locator("#jk-panel [data-kl-l]:not(:disabled)"); fase.add(pg.inner_text("#jk-panel .jm-teks")[:14])
        if pt and pt[0] >= 4 and not sudah_ukur and tb.count() == 3:
            sudah_ukur = True; ukur(pg, f"{nama} tampilan mendekat, memilih langkah")
            nm = pg.evaluate("() => [...document.querySelectorAll('#jk-gambar text')].map(t => t.textContent).join('|')")
            cek(pg.locator("#jk-ubin button").count() in (5, 6, 7) and pg.locator("#jk-gambar text").count() >= 10 and ("Beli" in nm or "Sewa" in nm or "Milikmu" in nm), f"{nama}: {pg.locator('#jk-ubin button').count()} petak besar dengan nama dan harga")
            cek(all(len(pg.inner_text(f"#jk-panel [data-kl-l] >> nth={i}").split("\n")) >= 2 for i in range(3)), f"{nama}: tiap pilihan langkah menulis akibatnya {[pg.inner_text(f'#jk-panel [data-kl-l] >> nth={i}') for i in range(3)]}")
            cek(pg.evaluate("() => { const r = document.querySelector('#jk-panel').getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 || r.height > innerHeight; }"), f"{nama}: panel giliran terlihat tanpa menggulir")
            if POTRET: pg.wait_for_timeout(1700); pg.screenshot(path=str(POTRET / f"main-{lebar}.png"))
            pg.click("#jk-ubin button >> nth=1"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(400); ukur(pg, f"{nama} keterangan petak"); tutup_dialog(pg)
            pg.click(".jk-kursi >> nth=1"); pg.wait_for_selector("dialog[open]"); tutup_dialog(pg)
            pg.click("#jk-peta"); pg.wait_for_timeout(200)
            cek(pg.locator(".jk-papan.jk-dekat").count() == 0 and pg.locator("#jk-ubin button").count() == 40 and pg.locator("#jk-gambar .jk-ket-petak").count() == 1, f"{nama}: pindah ke seluruh papan, 40 petak bisa diketuk + kartu petak tujuan")
            ukur(pg, f"{nama} seluruh papan")
            if POTRET: pg.screenshot(path=str(POTRET / f"main-seluruh-{lebar}.png"))
            pg.click("#jk-tampil"); pg.wait_for_timeout(200); cek(pg.locator(".jk-papan.jk-dekat").count() == 1, f"{nama}: kembali ke tampilan mendekat")
        if pt and pt[0] >= 6 and not sudah_muat:
            sudah_muat = True; sebelum = (pt, pg.evaluate("() => [...document.querySelectorAll('.jk-kursi strong')].map(e => e.textContent).join()"), pg.inner_text("#jk-panel .jm-teks"))
            pg.reload(); pg.wait_for_selector(".gm-lobi"); pg.wait_for_timeout(300); tutup_dialog(pg)
            cek(pg.get_attribute('[data-aksi="versi"][data-v="klasik"]', "aria-pressed") == "true" and pg.locator('[data-kl="lanjut"]').count() == 1, f"{nama}: sesudah muat ulang lobi menawarkan Lanjutkan ({pg.inner_text('[data-kl=lanjut]') if pg.locator('[data-kl=lanjut]').count() else ''})".replace("\n", " "))
            pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)", timeout=15000)
            sesudah = (putaran(pg), pg.evaluate("() => [...document.querySelectorAll('.jk-kursi strong')].map(e => e.textContent).join()"), pg.inner_text("#jk-panel .jm-teks"))
            cek(sebelum == sesudah and (pg.evaluate("JSON.parse(localStorage.getItem('kk_game_jatah'))")["n"]["juragan-mahakam"] == 1), f"{nama}: lanjut persis di tempat yang sama tanpa memakai jatah lagi {sebelum if sebelum == sesudah else (sebelum, sesudah)}")
            continue
        # beli dan bangun selalu diambil (tombol emas) supaya papan ramai; pilihan langkah bergantian
        n = tb.count(); tb.nth(0 if n < 3 else klik % n).click(timeout=5000); klik += 1; pg.wait_for_timeout(60)
    cek(status(pg) == "tamat", f"{nama}: permainan tamat sesudah {klik} ketukan; bidak pemain terlihat di {sorted(map(str, sisi))}")
    cek({0, 1, 2, 3, "sudut"} <= sisi, f"{nama}: tampilan mendekat dipakai di keempat sisi dan di sudut")
    pg.wait_for_timeout(600)
    cek(pg.locator("#jk-hasil .jk-peringkat li").count() == lawan + 1 and pg.evaluate("localStorage.getItem('jm-klasik-simpan')") is None and pg.locator("#jk-hasil [data-kl=lagi]").is_visible(), f"{nama}: layar akhir berisi peringkat harta {pg.inner_text('#jk-hasil h2')} | {pg.inner_text('#jk-hasil .jk-peringkat')}".replace("\n", " "))
    ukur(pg, f"{nama} layar akhir")
    if POTRET: pg.screenshot(path=str(POTRET / f"akhir-{lebar}.png"))
    # versi Cepat masih bisa dimulai dari lobi yang sama
    pg.click("#jk-hasil [data-kl=lobi]"); pg.wait_for_selector(".gm-lobi"); pg.click('[data-aksi="versi"][data-v="cepat"]'); pg.wait_for_selector('[data-aksi="mulai"][data-level="mudah"]'); pg.wait_for_timeout(300); tutup_dialog(pg); pg.click('[data-aksi="mulai"][data-level="mudah"]')
    pg.wait_for_selector("#jm-panel [data-l]", timeout=15000)
    cek(pg.locator(".jm-papan .jm-henti").count() == 24 and pg.locator(".jk-papan").count() == 0 and pg.evaluate("!!localStorage.getItem('jm-simpan')"), f"{nama}: versi Cepat masih bisa dimulai (24 perhentian)")
    pg.wait_for_timeout(500); cek(not galat, f"{nama}: 0 galat konsol {galat[:4] if galat else ''}"); print("     kalimat panel yang muncul:", sorted(fase), flush=True); ctx.close()
# Air Surut dan bangkrut jarang terjadi sendiri, jadi dua simpanan contoh dicari dulu oleh node (_uji/simpanan_juragan_klasik.mjs) lalu dilanjutkan di layar.
def khusus(br, simpanan):
    def buka(d):
        ctx = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, reduced_motion="reduce")
        ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*"}))
        ctx.add_init_script("localStorage.setItem('jm-tutor','1');localStorage.setItem('jm-klasik-tutor','1');localStorage.setItem('jm-atur','{\"versi\":\"klasik\"}');localStorage.setItem('jm-klasik-atur','{\"cepat\":1}');localStorage.setItem('jm-klasik-simpan'," + json.dumps(json.dumps(d)) + ")")
        pg = ctx.new_page(); pg.galat = []; pg.on("pageerror", lambda e: pg.galat.append(str(e))); pg.on("console", lambda m: m.type == "error" and "vibrate" not in m.text and pg.galat.append(m.text))
        pg.goto(f"http://127.0.0.1:{web.server_port}/kolam/juragan-mahakam/"); pg.click('[data-kl="lanjut"]'); pg.wait_for_selector("#jk-panel [data-kl-l]:not(:disabled)", timeout=15000); return ctx, pg
    def tunggu_giliran(pg, batas=60):
        akhir = time.time() + batas
        while time.time() < akhir:
            st = status(pg)
            if st == "kartu": pg.click('#jk-kartu [data-kl="kartu"]')
            elif st: return st
            pg.wait_for_timeout(70)
        return ""
    ctx, pg = buka(simpanan["tertahan"]); teks = pg.inner_text("#jk-panel .jm-teks"); tb = [x.replace("\n", " / ") for x in pg.locator("#jk-panel [data-kl-l]").all_inner_texts()]
    cek("kandas di Air Surut" in teks and pg.inner_text(".jk-kursi >> nth=0 >> small") == "Tertahan" and any("Bayar" in x for x in tb) and any("kembar" in x for x in tb), f"Air Surut: panel menawarkan cara keluar {teks} {tb}")
    ukur(pg, "Air Surut")
    if POTRET: pg.screenshot(path=str(POTRET / "air-surut-390.png"))
    pg.locator("#jk-panel [data-kl-l]").last.click(); st = tunggu_giliran(pg); teks2 = pg.inner_text("#jk-panel .jm-teks")
    cek(st == "giliran" and ("giliran ke-2" in teks2 or "Pilih langkahmu" in teks2 or "Lempar dua dadu" in teks2 or "belum ada yang punya" in teks2 or "Lapakmu" in teks2), f"Air Surut: sesudah mencoba kembar permainan jalan terus ({teks2})")
    if "giliran ke-2" in teks2:
        pg.locator("#jk-panel [data-kl-l]").first.click(); tunggu_giliran(pg)
        cek("Lempar dua dadu" in pg.inner_text("#jk-panel .jm-teks") and pg.inner_text(".jk-kursi >> nth=0 >> small") != "Tertahan", "Air Surut: bayar 15 langsung bebas dan giliran belum pindah")
    cek(not pg.galat, f"Air Surut: 0 galat konsol {pg.galat[:3] if pg.galat else ''}"); ctx.close()
    ctx, pg = buka(simpanan["bangkrut"]); kurang = False
    for _ in range(80):
        st = tunggu_giliran(pg)
        if st != "giliran": break
        k = pg.get_attribute("#jk-panel .jm-aksi", "class"); t = pg.inner_text("#jk-panel .jm-teks"); tb = pg.locator("#jk-panel [data-kl-l]:not(:disabled)")
        if "harus membayar" in t and not kurang:
            kurang = True; isi = [x.replace("\n", " / ") for x in tb.all_inner_texts()]; cek(all(" / " in x for x in isi), f"keping kurang: tiap cara menutup menulis akibatnya {isi}"); ukur(pg, "keping kurang")
        (tb.last if "jm-kolom" in k or "harus membayar" in t else tb.first).click()
    pg.wait_for_timeout(500)
    cek(status(pg) == "tamat" and kurang and pg.inner_text(".jk-kursi >> nth=0 >> small") == "Bangkrut" and "Bangkrut" in pg.inner_text("#jk-hasil .jk-peringkat"), f"bangkrut: pemain keluar, layar akhir menulisnya ({pg.inner_text('#jk-hasil').replace(chr(10), ' ') if status(pg) == 'tamat' else pg.inner_text('#jk-panel')})")
    cek(not pg.galat, f"bangkrut: 0 galat konsol {pg.galat[:3] if pg.galat else ''}"); ctx.close()
def berkas_hilang(br):
    # sinyal buruk: satu berkas Klasik tidak sampai. Lobi harus jatuh ke Cepat dan papannya tetap tampil.
    for blok in ("klasik.js", "inti-klasik.js", "gambar-klasik.js", "papan-kotak.js", "tempat.js"):
        ctx = br.new_context(viewport={"width": 390, "height": 844}, service_workers="block"); galat = []
        ctx.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*"}))
        ctx.route(f"**/juragan-mahakam/{blok}*", lambda r: r.abort()); ctx.add_init_script("localStorage.setItem('jm-tutor','1')")
        pg = ctx.new_page(); pg.on("pageerror", lambda e: galat.append(str(e)))
        pg.goto(f"http://127.0.0.1:{web.server_port}/kolam/juragan-mahakam/"); pg.wait_for_selector(".gm-lobi")
        cek(pg.locator('[data-aksi="versi"]').count() == 0, f"{blok} gagal: Klasik tidak ditawarkan")
        pg.click('[data-aksi="mulai"][data-level="mudah"]'); pg.wait_for_selector("#jm-papan"); pg.wait_for_timeout(900)
        cek(pg.locator("#jm-papan svg.jm-sungai:visible, #jm-papan svg.jk-kotak:visible").count() == 1 and not galat, f"{blok} gagal: versi Cepat tetap bisa dimainkan {galat[:2] if galat else ''}"); ctx.close()
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    berkas_hilang(br)
    khusus(br, json.loads(subprocess.run(["node", str(AKAR / "_uji" / "simpanan_juragan_klasik.mjs")], capture_output=True, text=True, check=True).stdout))
    main(br, 390, 844, "dark", False, 1, "sedang", "390x844 gelap")
    main(br, 320, 568, "light", True, 3, "mudah", "320x568 terang")
    br.close()
print("SEMUA LULUS" if not gagal else f"GAGAL {len(gagal)}"); raise SystemExit(bool(gagal))
