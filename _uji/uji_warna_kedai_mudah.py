# Uji layar Warna Kedai untuk pemain baru: ronde belajar, mode Santai, kartu yang salah ketuk. Halaman asli, semua panggilan Supabase dijawab tiruan.
# Dari akar repo: python _uji/uji_warna_kedai_mudah.py [folder gambar] [1|2|3|4|5]     (perlu playwright + Edge)
import json, pathlib, socket, subprocess, sys, time
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
GAMBAR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else AKAR.parent / "gbr-mudah"
BAGIAN = sys.argv[2] if len(sys.argv) > 2 else "semua"
with socket.socket() as so: so.bind(("127.0.0.1", 0)); PORT = so.getsockname()[1]  # port kosong: uji lain di laptop yang sama tidak tertukar
GAMBAR.mkdir(parents=True, exist_ok=True)
web = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=AKAR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
gagal = []; lolos = 0


def cek(ok, pesan):
    global lolos
    print(("ok    " if ok else "GAGAL ") + pesan, flush=True); lolos += bool(ok)
    if not ok: gagal.append(pesan)


def buka(br, lebar=375, tinggi=812, tema="dark", simpan=None, alamat="", **lain):
    ctx = br.new_context(viewport={"width": lebar, "height": tinggi}, color_scheme=tema, has_touch=True, **lain); ctx.panggil = []
    # hanya sekali per tab: muat ulang tidak menimpa simpanan permainan
    ctx.add_init_script("if(!sessionStorage.uji){sessionStorage.uji=1;const d=" + json.dumps(simpan or {}) + ";for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}")
    ctx.route("**/*supabase.co/**", lambda r: (ctx.panggil.append(r.request.url), r.fulfill(status=200, content_type="application/json", body="[]", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})))
    pg = ctx.new_page(); pg.galat = []
    pg.on("console", lambda m: m.type == "error" and "navigator.vibrate" not in m.text and pg.galat.append(m.text)); pg.on("pageerror", lambda e: pg.galat.append("PAGE " + str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/kolam/warna-kedai/{alamat}"); pg.wait_for_selector(".gm-lobi, .wk-meja")
    return pg


def rapi(pg, nama, besar=False):
    u = pg.evaluate("""()=>({lebar:document.documentElement.scrollWidth-innerWidth,
      tombol:[...document.querySelectorAll('#app button,#app a,dialog[open] button')].filter(b=>b.getClientRects().length&&!b.closest('.wk-tangan,.wk-baki')).map(b=>[b.innerText,Math.round(b.getBoundingClientRect().height),b.scrollWidth-b.clientWidth]).filter(x=>x[1]<44||x[2]>1),
      teks:[...document.querySelectorAll('#app *,dialog[open] *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('svg')&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<14).map(e=>e.textContent.slice(0,40)),
      potong:[...document.querySelectorAll('.wk-kabar,.wk-nama')].filter(e=>(e.matches('.wk-kabar')&&e.scrollHeight>e.clientHeight+3)||e.scrollWidth>e.clientWidth+1).map(e=>e.innerText)})""")
    cek(u["lebar"] <= 0 and not u["tombol"] and not u["teks"] and not u["potong"], f"{nama}: tidak melebar, tombol >= 44, teks >= 14, tidak terpotong {'' if u['lebar'] <= 0 and not (u['tombol'] or u['teks'] or u['potong']) else u}")
    pg.screenshot(path=str(GAMBAR / f"{nama}.png"))


def simpanan(pg, x): return pg.evaluate("k=>JSON.parse(localStorage.getItem(k)||'null')", x)
def giliranku(pg): return pg.evaluate("()=>{const h=document.querySelector('#wk-hasil'),b=document.querySelector('[data-aksi=petunjuk]');return !!h&&h.hidden&&!document.querySelector('dialog[open]')&&!!b&&!b.disabled}")
def usai(pg): return pg.locator("#wk-hasil").is_visible()


def tunggu(pg, js, detik=12):  # CSP halaman menolak wait_for_function
    t = time.time()
    while not pg.evaluate(js):
        assert time.time() - t < detik, "tidak tercapai: " + js
        pg.wait_for_timeout(60)


def ikuti(pg, foto="", jeda=0):  # hanya mengetuk yang ditunjuk panah; tidak tahu aturan apa pun
    n = 0; t = time.time()
    while not usai(pg):
        assert time.time() - t < 90, "ronde belajar tidak selesai"
        e = pg.locator(".wk-tunjuk")
        if e.count() == 1:
            n += 1
            if foto: pg.wait_for_timeout(350); rapi(pg, f"{foto}-{n:02d}")
            if jeda: pg.wait_for_timeout(jeda)
            kotak = e.bounding_box(); pg.mouse.click(kotak["x"] + 12, kotak["y"] + kotak["height"] / 2)
        pg.wait_for_timeout(80)
    return n, time.time() - t


try:
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge")
        if BAGIAN in ("semua", "1"):
            for lebar, tinggi, tema, lain in ((375, 812, "dark", {}), (320, 568, "light", {"reduced_motion": "reduce"}), (740, 360, "dark", {})):
                nm = f"belajar-{lebar}"; pg = buka(br, lebar, tinggi, tema, **lain); pg.wait_for_timeout(200)
                cek(pg.locator("dialog[open]").count() == 0 and pg.locator(".wk-belajar").count() == 1, f"{nm}: pertama kali langsung di meja, tanpa layar teks")
                n, dtk = ikuti(pg, nm); cek(True, f"{nm}: selesai hanya mengikuti petunjuk, {n} ketukan, {dtk:.0f} dtk termasuk foto"); pg.wait_for_timeout(500); rapi(pg, nm + "-usai")
                cek("sudah bisa main" in pg.inner_text("#wk-hasil").lower(), f"{nm}: penutup ronde belajar")
                jejak = pg.evaluate("Object.keys(localStorage)"); cek(not [k for k in jejak if k in ("wk-simpan", "wk-rekor") or "jatah" in k], f"{nm}: tidak menyimpan permainan, menang, atau jatah {jejak}"); cek(not [u for u in pg.context.panggil if "rpc" in u], f"{nm}: tidak mengirim skor")
                if lebar == 375:
                    pg.click("#wk-hasil [data-aksi=mulai]"); tunggu(pg, "()=>document.querySelectorAll('.wk-kartu').length===7"); cek(simpanan(pg, "wk-simpan")["mode"] == "santai", "Main sungguhan: Santai, 7 kartu"); pg.go_back(); pg.wait_for_selector(".gm-lobi")
                    cek(pg.locator("[data-mode=santai][aria-pressed=true]").count() == 1 and pg.locator("dialog[open], .wk-meja").count() == 0, "kembali ke lobi: Santai terpilih, ronde belajar tidak muncul lagi")
                cek(not pg.galat, f"{nm}: 0 galat {pg.galat[:2]}"); pg.context.close()
            # salah ketuk, lewati, ulang dari Cara main tanpa menimpa simpanan
            pg = buka(br); pg.wait_for_selector(".wk-tunjuk"); pg.locator('.wk-kartu[data-c="36"]').dispatch_event("click"); cek("Belum cocok" in pg.inner_text("#wk-pesan") and pg.locator(".wk-geleng").count() == 1, "belajar: kartu salah bergoyang dan alasannya muncul: " + pg.inner_text("#wk-pesan"))
            pg.click(".wk-utama [data-aksi=ambil]"); cek("ditunjuk" in pg.inner_text("#wk-pesan") and pg.locator(".wk-kartu").count() == 5, "belajar: tombol lain tidak mengacaukan ronde"); pg.click("text=Lewati, aku sudah bisa"); pg.wait_for_selector(".gm-lobi"); rapi(pg, "lobi-baru-375")
            pg.click("[data-aksi=mulai][data-level=mudah]"); pg.wait_for_timeout(1700); awal = simpanan(pg, "wk-simpan"); pg.click(".wk-sisi [data-aksi=cara]"); pg.wait_for_timeout(200); rapi(pg, "cara-main-375"); pg.click("[data-cara=coba]"); pg.wait_for_selector(".wk-belajar"); ikuti(pg)
            cek(simpanan(pg, "wk-simpan")["benih"] == awal["benih"], "ulang dari Cara main: simpanan permainan tidak tertimpa"); cek(not pg.galat, f"0 galat {pg.galat[:2]}"); pg.context.close()
            pg = buka(br, alamat="?ruang=ABCDE"); pg.wait_for_timeout(900); cek(pg.locator(".wk-belajar").count() == 0 and "ABCDE" in pg.inner_text("#app"), "tamu ajakan: tidak dihalangi ronde belajar"); pg.goto(f"http://127.0.0.1:{PORT}/kolam/warna-kedai/"); pg.wait_for_timeout(500); cek(pg.locator(".wk-belajar").count() == 0, "ajakan yang masih tersimpan: juga tidak dihalangi"); pg.context.close()
        if BAGIAN in ("semua", "2"):
            node = lambda js: json.loads(subprocess.run(["node", "-e", "const W=require('./kolam/warna-kedai/inti.js');" + js], cwd=AKAR, capture_output=True, encoding="utf8", check=True).stdout)
            # Lengkap, giliranku: ada kartu sah c dan kartu d yang hanya bisa ikut lewat Pesanan Ganda
            g = node("for(let b=1;;b++){const s=W.bagi(b,4);if(s.giliran)continue;const t=s.tangan[0],o=t.filter(c=>W.sah(s,0,[c]).ok),d=W.bisa(s,0).filter(c=>!o.includes(c)),x=t.filter(c=>!W.bisa(s,0).includes(c));if(d.length&&x.length){console.log(JSON.stringify({d:{v:1,benih:b,n:4,langkah:[],level:'mudah'},o,ikut:d,x,buka:o.find(c=>W.angka(c)===W.angka(d[0]))}));break}}")
            for lebar, tinggi, tema, lain in ((375, 812, "dark", {}), (320, 568, "light", {"reduced_motion": "reduce"})):
                pg = buka(br, lebar, tinggi, tema, {"wk-tutor": 1, "wk-simpan": g["d"]}, **lain); cek(pg.locator("[data-mode=lengkap][aria-pressed=true]").count() == 1, f"{lebar}: pemain lama tetap di Lengkap"); pg.click("[data-aksi=lanjut]"); tunggu(pg, "()=>!document.querySelector('[data-aksi=petunjuk]').disabled")
                naik = lambda: sorted(pg.evaluate("[...document.querySelectorAll('.wk-bisa')].map(e=>+e.dataset.c)")); K = lambda c: pg.locator(f'.wk-kartu[data-c="{c}"]')
                cek(naik() == sorted(g["o"]), f"{lebar}: simpanan lama terbuka, yang terangkat hanya kartu yang sah sendiri"); rapi(pg, f"lengkap-{lebar}")
                K(g["ikut"][0]).dispatch_event("click"); ket = pg.inner_text("#wk-pesan"); cek("diketuk dulu" in ket and pg.locator(".wk-naik").count() == 0, f"{lebar}: kartu ikut-ikutan menjelaskan pembukanya: {ket}")
                K(g["buka"]).dispatch_event("click"); cek(g["ikut"][0] in naik(), f"{lebar}: pasangannya terangkat sesudah kartu sah diketuk"); K(g["ikut"][0]).dispatch_event("click"); cek(pg.locator(".wk-naik").count() == 2 and pg.inner_text("[data-aksi=keluarkan]").lower() == "keluarkan 2", f"{lebar}: Pesanan Ganda tetap jalan")
                K(g["buka"]).dispatch_event("click"); K(g["buka"]).dispatch_event("click"); cek(pg.locator(f'.wk-tutup[data-c="{g["buka"]}"]').count() == 1, f"{lebar}: urutan penentu warna tetap bisa diubah")
                K(g["x"][0]).dispatch_event("click"); ket = pg.inner_text("#wk-pesan"); goy = pg.evaluate("(()=>{const e=document.querySelector('.wk-geleng .wk-dalam');return !!e&&getComputedStyle(e).animationName!=='none'})()")
                cek("Belum cocok" in ket and goy == (not lain), f"{lebar}: kartu salah, alasan muncul, goyang={goy}: {ket}"); pg.wait_for_timeout(90); cek(ket in pg.evaluate("[...document.querySelectorAll('[aria-live]')].map(e=>e.textContent).join('|')"), f"{lebar}: alasan diumumkan ke pembaca layar"); cek(pg.locator(".wk-kartu").count() == 12, f"{lebar}: tanpa hukuman")
                cek(any(w in pg.inner_text("#wk-cocok") for w in ("merah", "hijau", "kuning", "biru")) and K(g["o"][0]).get_attribute("aria-label").split()[0] in ("merah", "hijau", "kuning", "biru", "Es", "Traktir", "Tukar", "Racikan"), f"{lebar}: warna disebut dulu, juga di label kartu"); cek(not pg.galat, f"{lebar}: 0 galat {pg.galat[:2]}"); pg.context.close()
        if BAGIAN in ("semua", "3"):
            # teks besar: HP 375 yang diperbesar 130% = ruang 288 px
            pg = buka(br, 288, 624, "light"); rapi(pg, "besar-belajar"); pg.click("text=Lewati, aku sudah bisa"); pg.wait_for_selector(".gm-lobi"); rapi(pg, "besar-lobi"); pg.click("[data-aksi=mulai][data-level=mudah]"); tunggu(pg, "()=>{const b=document.querySelector('[data-aksi=petunjuk]');return b&&!b.disabled}", 30); rapi(pg, "besar-santai"); pg.context.close()
            for lebar, tinggi, tema, lain in ((375, 812, "light", {}), (320, 568, "dark", {}), (740, 360, "light", {})):
                pg = buka(br, lebar, tinggi, tema, {"wk-tutor": 1}, **lain); rapi(pg, f"lobi-{lebar}"); pg.click("[data-aksi=mulai][data-level=sedang]"); pg.wait_for_selector(".wk-meja"); t = time.time(); foto = set(); kata = set(); n = 0
                while not usai(pg) and time.time() - t < 420:
                    k = pg.evaluate("document.querySelector('.wk-kenal')?.textContent||''")
                    if k and k not in kata: kata.add(k); rapi(pg, f"santai-{lebar}-kenal-{len(kata)}")
                    if giliranku(pg):
                        n += 1
                        if n in (1, 4, 8): rapi(pg, f"santai-{lebar}-giliran-{n}")
                        pg.dispatch_event("[data-aksi=petunjuk]", "click")
                        if pg.locator(".wk-naik").count():
                            if pg.locator("#wk-bel.wk-panggil").count(): pg.dispatch_event("#wk-bel", "click"); pg.wait_for_timeout(120)
                            pg.click("[data-aksi=keluarkan]", force=True); pg.wait_for_timeout(60); d = pg.locator("dialog.wk-dialog[open]")
                            if d.count(): rapi(pg, f"santai-{lebar}-warna"); d.locator(".wk-pilihrasa").first.click(force=True)
                        else: pg.click("[data-aksi=ambil]", force=True)
                    pg.wait_for_timeout(60)
                cek(usai(pg), f"santai {lebar}: tamat lewat ketukan, {time.time() - t:.0f} dtk, {n} giliranku"); print("   kenalan:", *sorted(kata), sep="\n     ")
                rapi(pg, f"santai-{lebar}-hasil"); cek("s-sedang" in (simpanan(pg, "wk-rekor") or {}), f"santai {lebar}: menang dihitung terpisah"); cek(not pg.galat, f"santai {lebar}: 0 galat {pg.galat[:2]}"); pg.context.close()
        if BAGIAN in ("semua", "4"):  # set kartu: hak dari cap, terbaca di semua layar
            node = lambda js: json.loads(subprocess.run(["node", "-e", "const W=require('./kolam/warna-kedai/inti.js');" + js], cwd=AKAR, capture_output=True, encoding="utf8", check=True).stdout)
            g = node("for(let b=1;;b++){const s=W.bagi(b,4,'santai');if(!s.giliran&&new Set(s.tangan[0].map(W.jenis)).size>4&&new Set(s.tangan[0].map(W.rasa)).size>4){console.log(JSON.stringify({v:1,mode:'santai',benih:b,n:4,langkah:[],level:'mudah'}));break}}")
            palsu = {"wk-tutor": 1, "wk-simpan": g, "wk-set": "pernis", "wk-arena": "emas", "cap": 999, "kk_cap": 999, "kk_game_cap": {"total": 999}, "gameCap": {"total": 999, "cap": 999}}; kelas = lambda pg: pg.evaluate("[...document.body.classList].filter(k=>/^(wk-s-|gm-ef|gm-a-)/.test(k)).join(' ')")
            pg = buka(br, simpan=palsu); pg.wait_for_timeout(700); cek(kelas(pg) == "gm-a-asli wk-s-asli", f"cap palsu di penyimpanan HP: set dan efek tetap terkunci ({kelas(pg)})")
            cek(pg.get_attribute("[data-mode=santai]", "aria-pressed") == "true", "pemain baru yang kembali dengan simpanan Santai tetap di Santai")
            for rek, m in (({"s-mudah": {"main": 1, "menang": 0}}, "santai"), ({"mudah": {"main": 1, "menang": 0}}, "lengkap")): p2 = buka(br, simpan={"wk-tutor": 1, "wk-rekor": rek}); cek(p2.get_attribute(f"[data-mode={m}]", "aria-pressed") == "true", f"rekor {list(rek)[0]}: bawaan {m}"); p2.context.close()
            pg.click("[data-aksi=tampilan]"); pg.wait_for_selector("[data-kos=ubin]"); cek(pg.locator("[data-kos=ubin][aria-disabled=true], [data-kos=pernis][aria-disabled=true]").count() == 2, "dialog Tampilan: dua set terkunci"); pg.locator("[data-kos=ubin]").click(force=True); cek("wk-s-asli" in kelas(pg) and simpanan(pg, "wk-set") == "pernis", "mengetuk set terkunci tidak memakainya"); pg.locator("[data-kos=ubin]").scroll_into_view_if_needed(); rapi(pg, "set-dialog"); pg.context.close()
            for cap, ada in ((2, "wk-s-asli"), (3, "wk-s-ubin"), (29, "wk-s-ubin"), (30, "wk-s-pernis")):
                pg = buka(br, simpan={"wk-tutor": 1, "wk-set": "pernis" if cap > 29 else "ubin"}, alamat=f"?capuji={cap}"); cek(ada in kelas(pg), f"{cap} cap: {kelas(pg)}"); pg.context.close()
            for s_ in ("asli", "ubin", "pernis"):
                for lebar, tinggi, tema in ((375, 812, "dark"), (320, 568, "light"), (740, 360, "dark"), (375, 812, "light")):
                    pg = buka(br, lebar, tinggi, tema, {"wk-tutor": 1, "wk-simpan": g, "wk-set": s_}, "?capuji=30"); pg.click("[data-aksi=lanjut]"); tunggu(pg, "()=>!document.querySelector('[data-aksi=petunjuk]').disabled"); pg.wait_for_timeout(300); rapi(pg, f"set-{s_}-{lebar}-{tema}")
                    sudut = pg.evaluate("[...document.querySelectorAll('.wk-kartu')].map(e=>{const s=e.querySelector('.wk-sudut').getBoundingClientRect(),k=e.getBoundingClientRect();return s.right-k.left})"); cek(max(sudut) <= 27, f"{s_} {lebar}: sudut kartu muat di 27 px yang terlihat saat bertumpuk ({max(sudut):.0f})"); cek(not pg.galat, f"{s_} {lebar}: 0 galat {pg.galat[:2]}"); pg.context.close()
        if BAGIAN in ("semua", "5"):  # gerak tiap kartu khusus: dasar gratis, meriah terkunci cap, mode ringan / kurangi gerakan tetap terbaca
            node = lambda js: json.loads(subprocess.run(["node", "-e", "const W=require('./kolam/warna-kedai/inti.js');" + js], cwd=AKAR, capture_output=True, encoding="utf8", check=True).stdout)
            KHAS = {"es": ("santai", "wk-hantam"), "hujan": ("santai", "wk-hantam"), "lewati": ("santai", "wk-loncat"), "balik": ("santai", "wk-putaran"), "racikan": ("santai", "wk-siram"), "traktir": ("lengkap", "wk-lempar"), "tukar": ("lengkap", "wk-kipas")}
            for j, (mode, kelas) in KHAS.items():
                d, c = node(f"for(let b=1;;b++){{const s=W.bagi(b,4,'{mode}');if(s.giliran)continue;const c=s.tangan[0].find(c=>W.jenis(c)==='{j}'&&W.sah(s,0,[c]).ok);if(c!=null){{console.log(JSON.stringify([{{v:1,mode:'{mode}',benih:b,n:4,langkah:[],level:'mudah'}},c]));break}}}}")
                for cara, cap, ringan, lain in (("dasar", 0, False, {}), ("meriah", 100, False, {}), ("sakelar mati", 100, False, {}), ("ringan", 100, True, {}), ("kurangi gerakan", 100, False, {"reduced_motion": "reduce"})):
                    if cara != "dasar" and j not in ("es", "balik", "lewati"): continue
                    pg = buka(br, simpan={"wk-tutor": 1, "wk-simpan": d}, alamat=f"?capuji={cap}", **lain); pg.evaluate("r=>{Gerak.ringan=()=>r;document.documentElement.classList.toggle('gm-ringan',r)}", ringan)
                    if cara == "sakelar mati": pg.click("[data-aksi=tampilan]"); pg.locator("dialog[open] button", has_text="Mati").click(); pg.keyboard.press("Escape")
                    pg.click("[data-aksi=lanjut]"); tunggu(pg, "()=>!document.querySelector('[data-aksi=petunjuk]').disabled")
                    pg.evaluate("()=>{window.K=[];new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(e=>{if(e.nodeType!==1||!/wk-(hantam|loncat|putaran|siram|lempar|kipas|kubus|percikan|tetes)/.test(e.className))return;const a=getComputedStyle(e),x=getComputedStyle(e,'::after');K.push({k:e.className,t:(parseFloat(a.animationDuration)+parseFloat(a.animationDelay))*1000,hias:x.animationName!=='none'})}))).observe(document.querySelector('.wk-meja'),{childList:true,subtree:true})}")
                    pg.locator(f'.wk-kartu[data-c="{c}"]').dispatch_event("click"); pg.click("[data-aksi=keluarkan]"); dl = pg.locator("dialog.wk-dialog[open]")
                    if j in ("hujan", "racikan"): dl.locator(".wk-pilihrasa").first.click()
                    if j in ("traktir", "tukar"): dl.locator(".wk-orang button").first.click()
                    pg.wait_for_timeout(350); hasil = pg.evaluate("K"); khas = [x for x in hasil if kelas in x["k"]]; teks = pg.inner_text("#wk-pesan"); gerak = cara not in ("ringan", "kurangi gerakan")
                    cek(bool(khas) == gerak and (gerak or not hasil), f"{j} {cara}: {'ada gerak ' + kelas if gerak else 'tanpa gerak'}"); cek(len(teks) > 12, f"{j} {cara}: artinya tertulis ({teks})")
                    if khas: cek(max(x["t"] for x in khas) <= 780, f"{j} {cara}: selesai dalam {max(x['t'] for x in khas):.0f} md"); cek(any(x["hias"] for x in khas) == (cara == "meriah") or j not in ("es", "balik", "lewati"), f"{j} {cara}: hiasan efek {'menyala' if cara == 'meriah' else 'mati'}")
                    if j == "lewati": cek(pg.locator(".wk-dilewati").count() == 1, f"lewati {cara}: kursi yang dilewati tertanda")
                    if j == "balik": cek(pg.locator(".wk-terbalik").count() == 1, f"balik {cara}: panah meja berbalik")
                    cek(not pg.galat, f"{j} {cara}: 0 galat {pg.galat[:2]}"); pg.context.close()
        br.close()
finally:
    web.terminate()
print(f"{lolos} lolos, {len(gagal)} gagal" + ("" if not gagal else ": " + "; ".join(gagal)))
sys.exit(bool(gagal))
